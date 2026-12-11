const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("events");
const { resolveFeed, createUpdater } = require("../../src/main/updater.cjs");
const { buildTrayTemplate } = require("../../src/main/trayMenu.cjs");
const packageInfo = require("../../package.json");

function fakeAutoUpdater(checkImpl = async () => {}) {
  const updater = new EventEmitter();
  updater.checks = 0;
  updater.installs = [];
  updater.checkForUpdates = async () => {
    updater.checks++;
    return checkImpl(updater);
  };
  updater.quitAndInstall = (...args) => updater.installs.push(args);
  return updater;
}

const feed = { owner: "someone", repo: "file-organizer" };

test("dépôt : URL GitHub réelle reconnue, placeholder et autres hébergeurs refusés", () => {
  assert.deepEqual(resolveFeed({ repository: { url: "https://github.com/someone/file-organizer.git" } }), feed);
  assert.deepEqual(resolveFeed({ repository: "git@github.com:someone/file-organizer.git" }), feed);
  assert.equal(resolveFeed({ repository: { url: "https://github.com/username/file-organizer.git" } }), null);
  assert.equal(resolveFeed({ repository: { url: "https://github.com/USERNAME/x" } }), null);
  assert.equal(resolveFeed({ repository: { url: "https://gitlab.com/someone/x.git" } }), null);
  assert.equal(resolveFeed({}), null);
  assert.equal(resolveFeed(null), null);
});

test("package.json : fournisseur GitHub sans jeton ni propriétaire en dur, script de publication présent", () => {
  assert.deepEqual(packageInfo.build.publish, [{ provider: "github" }]);
  assert.match(packageInfo.scripts.release, /--publish always/);
  assert.match(packageInfo.scripts["package-win"], /--publish never/);
  assert.equal(/gh[pous]_|github_pat_/i.test(JSON.stringify(packageInfo)), false);
});

test("placeholder ou application non packagée : updater désactivé, electron-updater jamais chargé", async () => {
  let loaded = 0;
  const load = () => {
    loaded++;
    return fakeAutoUpdater();
  };
  for (const options of [
    { feed: null, isPackaged: true },
    { feed, isPackaged: false },
    { feed: resolveFeed({ repository: { url: "https://github.com/username/file-organizer.git" } }), isPackaged: true },
  ]) {
    const updater = createUpdater({ ...options, loadAutoUpdater: load });
    assert.equal(updater.getState().status, "disabled");
    assert.equal((await updater.check()).status, "disabled");
    assert.equal(updater.install(), false);
    updater.stop();
  }
  assert.equal(loaded, 0);
});

test("cycle complet : vérification au lancement, téléchargement en fond, prêt, installation seulement sur demande", async () => {
  const auto = fakeAutoUpdater();
  const states = [];
  const updater = createUpdater({
    feed,
    isPackaged: true,
    loadAutoUpdater: () => auto,
    onChange: (state) => states.push(state.status),
    intervalMs: 60 * 60 * 1000,
  });
  await Promise.resolve();
  assert.equal(auto.checks, 1);
  assert.equal(auto.autoDownload, true);
  assert.equal(auto.autoInstallOnAppQuit, false);

  assert.equal(updater.install(), false);
  auto.emit("checking-for-update");
  auto.emit("update-available", { version: "1.1.0" });
  assert.equal(updater.getState().status, "downloading");
  auto.emit("update-downloaded", { version: "1.1.0" });
  assert.deepEqual(updater.getState(), { status: "ready", version: "1.1.0" });
  assert.deepEqual(auto.installs, []);

  auto.emit("update-not-available");
  auto.emit("error", new Error("réseau"));
  assert.equal(updater.getState().status, "ready");
  await updater.check();
  assert.equal(auto.checks, 1);

  assert.equal(updater.install(), true);
  assert.equal(auto.installs.length, 1);
  assert.deepEqual(states, ["checking", "downloading", "ready"]);
  updater.stop();
});

test("hors ligne : erreur avalée, état error, nouvelle tentative possible, vérification périodique", async () => {
  let online = false;
  const auto = fakeAutoUpdater(async (self) => {
    if (!online) throw new Error("net::ERR_INTERNET_DISCONNECTED");
    self.emit("update-not-available");
  });
  const updater = createUpdater({ feed, isPackaged: true, loadAutoUpdater: () => auto, intervalMs: 20 });
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(updater.getState().status, "error");
  online = true;
  assert.equal((await updater.check()).status, "up-to-date");
  await new Promise((resolve) => setTimeout(resolve, 70));
  assert.ok(auto.checks >= 3);
  updater.stop();
});

test("menu de la zone de notification : ranger maintenant, pause 1 h puis reprise", () => {
  const calls = [];
  const handlers = {
    onOpen: () => calls.push("open"),
    onOrganize: () => calls.push("organize"),
    onTogglePause: () => calls.push("pause"),
    onQuit: () => calls.push("quit"),
  };
  const idle = buildTrayTemplate({ paused: false, until: null, ...handlers });
  const labels = idle.filter((item) => item.label).map((item) => item.label);
  assert.ok(labels.includes("Ranger maintenant"));
  assert.ok(labels.includes("Mettre en pause 1 h"));
  idle.find((item) => item.label === "Ranger maintenant").click();
  idle.find((item) => item.label === "Mettre en pause 1 h").click();
  assert.deepEqual(calls, ["organize", "pause"]);

  const paused = buildTrayTemplate({ paused: true, until: Date.now() + 60000, ...handlers });
  const pausedLabels = paused.filter((item) => item.label).map((item) => item.label);
  assert.ok(pausedLabels.some((label) => /^En pause jusqu'à \d\d:\d\d$/.test(label)));
  assert.ok(pausedLabels.includes("Reprendre les rangements automatiques"));
  assert.equal(pausedLabels.includes("Mettre en pause 1 h"), false);
});
