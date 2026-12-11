const fs = require("fs");
const os = require("os");
const path = require("path");
const { _electron: electron } = require("playwright");

const ROOT = path.join(__dirname, "..", "..");
const PRELOAD = path.join(ROOT, "src", "main", "preload.cjs");

function makeSandbox() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "fo-e2e-"));
  const appData = path.join(base, "AppData");
  const work = path.join(base, "work");
  fs.mkdirSync(path.join(appData, "FileOrganizer"), { recursive: true });
  fs.mkdirSync(work, { recursive: true });
  return {
    base,
    appData,
    work,
    dataFile: path.join(appData, "FileOrganizer", "appData.json"),
    historyFile: path.join(appData, "FileOrganizer", "fileHistory.json"),
    cleanup: () => fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }),
  };
}

function seed(sandbox, data) {
  fs.writeFileSync(sandbox.dataFile, JSON.stringify(data, null, 2));
}

function readData(sandbox) {
  return JSON.parse(fs.readFileSync(sandbox.dataFile, "utf-8"));
}

function env(sandbox) {
  return {
    ...process.env,
    APPDATA: sandbox.appData,
    HOME: sandbox.base,
    NODE_ENV: "test",
    ELECTRON_ENABLE_LOGGING: "1",
  };
}

async function launch(sandbox, extraArgs = []) {
  const app = await electron.launch({
    args: [ROOT, ...extraArgs],
    cwd: ROOT,
    env: env(sandbox),
  });
  const page = await app.firstWindow();
  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  page.on("dialog", (dialog) => dialog.accept());
  await page.waitForLoadState("domcontentloaded");
  return { app, page, consoleErrors };
}

async function quit(app) {
  const closed = new Promise((resolve) => app.once("close", resolve));
  await app.evaluate(({ app: electronApp }) => electronApp.quit()).catch(() => {});
  await closed;
}

async function stubDirectoryPicker(app, filePath) {
  await app.evaluate(({ dialog }, p) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, filePath);
}

async function waitFor(predicate, timeoutMs = 15000, stepMs = 200) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await predicate()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return false;
}

async function confirmDialog(page) {
  await page.locator("#confirmDialog [data-confirm]").click();
  await page.locator("#confirmDialog").waitFor({ state: "detached", timeout: 5000 });
}

function folder(id, name, extensions, extra = {}) {
  return { id, name, icon: "folder", extensions, keywords: [], organizeByDate: false, ...extra };
}

function instance(id, instancePath, folders, extra = {}) {
  return {
    id,
    path: instancePath,
    status: "active",
    customFolders: folders.map((f) => ({ ...f })),
    autoClean: false,
    watchMode: false,
    ...extra,
  };
}

module.exports = {
  ROOT,
  PRELOAD,
  makeSandbox,
  seed,
  readData,
  env,
  launch,
  quit,
  stubDirectoryPicker,
  waitFor,
  confirmDialog,
  folder,
  instance,
};
