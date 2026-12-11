const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const electronPath = require("electron");
const h = require("./helpers.cjs");

async function withApp(sandbox, args, run) {
  const session = await h.launch(sandbox, args);
  try {
    await run(session);
  } finally {
    await h.quit(session.app);
  }
}

function notificationTexts(page) {
  return page.locator(".notification__message").allTextContents();
}

test("parcours complet : créer boîte, ajouter emplacement, ranger, restaurer", async () => {
  const sb = h.makeSandbox();
  try {
    fs.writeFileSync(path.join(sb.work, "photo.jpg"), "img");
    fs.writeFileSync(path.join(sb.work, "notes.txt"), "txt");

    await withApp(sb, [], async ({ app, page, consoleErrors }) => {
      await page.locator('[data-action="new-folder"]').first().click();
      const modal = page.locator("#folderModal");
      assert.equal(await modal.evaluate((d) => d.open), true);

      await page.keyboard.press("Escape");
      await page.locator("#folderModal:not([open])").waitFor({ state: "attached", timeout: 5000 });

      await page.locator('[data-action="new-folder"]').first().click();
      const nameInput = page.locator('#folderForm input[name="folderName"]');
      await nameInput.fill("Mau:vais");
      await page.locator("#extensionSearch").click();
      assert.notEqual(await nameInput.evaluate((i) => i.validationMessage), "");
      await nameInput.fill("Images");
      assert.equal(await nameInput.evaluate((i) => i.validationMessage), "");

      await page.locator("#extensionSearch").fill(".jpg");
      assert.equal(await page.locator('#commonExtensions label[data-extension=".png"]').isHidden(), true);
      await page.locator('#commonExtensions input[value=".jpg"]').check();
      await page.locator('#folderForm button[type="submit"]').click();
      assert.equal(await modal.evaluate((d) => d.open), false);
      await page.locator(".folder-card", { hasText: "Images" }).waitFor();
      assert.equal(await page.locator("#foldersCounter").textContent(), "1/200");

      await h.stubDirectoryPicker(app, sb.work);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".instance-card").waitFor();
      assert.equal(await page.locator("#instancesCounter").textContent(), "1");

      assert.equal(h.readData(sb).instances[0].needsPreview, true);
      await page.locator('[data-action="clean-instance"]').click();
      await page.locator("#previewModal .preview-group", { hasText: "photo.jpg" }).waitFor();
      assert.ok(fs.existsSync(path.join(sb.work, "photo.jpg")));
      assert.equal(h.readData(sb).instances[0].needsPreview, undefined);
      await page.locator('#previewModal [data-action="confirm-preview"]').click();
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "Images", "photo.jpg"))));
      assert.ok(fs.existsSync(path.join(sb.work, "notes.txt")));
      await page.locator(".instance-card__status--active").waitFor();

      await page.locator('[data-action="restore-instance"]').click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "photo.jpg"))));
      await page.locator(".notification__message", { hasText: "1 fichier remis à sa place" }).waitFor();

      await page.locator(".instance-card__status--active").waitFor();
      assert.equal(await page.locator('[data-action="clean-instance"]').isEnabled(), true);
      assert.equal(await page.locator('[data-action="restore-instance"]').isDisabled(), true);
      assert.equal(await page.locator(".instance-card__last-run").count(), 0);

      const saved = h.readData(sb);
      assert.equal(saved.folders[0].name, "Images");
      assert.deepEqual(saved.instances[0].customFolders[0].extensions, [".jpg"]);

      assert.deepEqual(consoleErrors, []);
    });
  } finally {
    sb.cleanup();
  }
});

test("données piégées échappées et import malveillant refusé", async () => {
  const sb = h.makeSandbox();
  try {
    const payload = '<img src=x onerror="window.__pwned=1">';
    const evil = h.folder(1, payload, [".jpg"], { icon: '<b onmouseover="x">' });
    h.seed(sb, { folders: [evil], instances: [h.instance(2, sb.work, [evil])] });

    const importFile = path.join(sb.base, "import.json");
    fs.writeFileSync(importFile, JSON.stringify({ folders: [{ name: payload, extensions: [".png"] }] }));

    await withApp(sb, [], async ({ app, page }) => {
      await page.locator(".folder-card", { hasText: payload }).waitFor();
      assert.equal(await page.locator("#foldersList img").count(), 0);

      await page.locator('[data-action="customize-instance"]').click();
      await page.locator("#instanceFoldersModal").waitFor();
      assert.equal(await page.locator("#instanceFoldersModal img").count(), 0);
      await page.keyboard.press("Escape");
      await page.locator("#instanceFoldersModal").waitFor({ state: "detached", timeout: 5000 });

      await h.stubDirectoryPicker(app, importFile);
      await page.locator('[data-action="import"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification--error").first().waitFor();

      assert.equal(await page.evaluate(() => window.__pwned), undefined);
      assert.equal(await page.evaluate(() => typeof window.uiController), "undefined");
      assert.equal(h.readData(sb).folders[0].name, payload);
    });
  } finally {
    sb.cleanup();
  }
});

test("personnalisation emplacement : ajout et retrait d'extension", async () => {
  const sb = h.makeSandbox();
  try {
    const f = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [f], instances: [h.instance(2, sb.work, [f])] });

    await withApp(sb, [], async ({ page }) => {
      await page.locator('[data-action="customize-instance"]').click();
      await page.locator('[data-action="add-extension"]').click();
      await page.locator("#newExtension").fill(".PNG");
      await page.locator('#addExtensionForm button[type="submit"]').click();
      await page.locator('#instanceFoldersModal [data-ext=".png"]').waitFor();
      assert.deepEqual(h.readData(sb).instances[0].customFolders[0].extensions, [".jpg", ".png"]);

      await page.locator('#instanceFoldersModal [data-ext=".jpg"]').click();
      await page.locator('#instanceFoldersModal [data-ext=".jpg"]').waitFor({ state: "detached" });
      assert.deepEqual(h.readData(sb).instances[0].customFolders[0].extensions, [".png"]);
      assert.deepEqual(h.readData(sb).folders[0].extensions, [".jpg"]);
    });
  } finally {
    sb.cleanup();
  }
});

test("mode Sentinelle range les nouveaux fichiers puis se désactive", async () => {
  const sb = h.makeSandbox();
  try {
    const f = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [f], instances: [h.instance(2, sb.work, [f], { watchMode: true })] });

    await withApp(sb, [], async ({ page }) => {
      await page.locator(".instance-card").waitFor();
      fs.writeFileSync(path.join(sb.work, "live.jpg"), "x");
      assert.ok(
        await h.waitFor(() => fs.existsSync(path.join(sb.work, "Images", "live.jpg")), 15000),
        "fichier rangé par la Sentinelle"
      );
      await page.locator(".instance-card__last-run", { hasText: "1 fichier" }).waitFor();
      assert.equal(await page.locator('[data-action="restore-instance"]').isEnabled(), true);

      await page.locator('[data-action="toggle-sentinel"]').uncheck();
      await page.locator(".notification__message", { hasText: "Sentinelle désactivé" }).waitFor();
      assert.equal(h.readData(sb).instances[0].watchMode, false);

      fs.writeFileSync(path.join(sb.work, "after.jpg"), "x");
      await new Promise((r) => setTimeout(r, 7000));
      assert.ok(fs.existsSync(path.join(sb.work, "after.jpg")), "plus rien rangé après désactivation");
    });
  } finally {
    sb.cleanup();
  }
});

test("démarrage --hidden range les emplacements autoClean", async () => {
  const sb = h.makeSandbox();
  try {
    const other = path.join(sb.base, "other");
    fs.mkdirSync(other);
    fs.writeFileSync(path.join(sb.work, "a.jpg"), "x");
    fs.writeFileSync(path.join(other, "b.jpg"), "x");
    const f = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, {
      folders: [f],
      instances: [h.instance(2, sb.work, [f], { autoClean: true }), h.instance(3, other, [f])],
    });

    await withApp(sb, ["--hidden"], async ({ app }) => {
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "Images", "a.jpg"))));
      assert.ok(fs.existsSync(path.join(other, "b.jpg")));
      const visible = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible());
      assert.equal(visible, false);
      const history = JSON.parse(fs.readFileSync(sb.historyFile, "utf-8"));
      assert.equal(history["2"].runs.length, 1);
      assert.equal(history["2"].runs[0].movements.length, 1);
    });
  } finally {
    sb.cleanup();
  }
});

test("instance unique : un second lancement quitte aussitôt", async () => {
  const sb = h.makeSandbox();
  try {
    await withApp(sb, [], async () => {
      const second = spawn(electronPath, [h.ROOT], { env: h.env(sb), stdio: "ignore" });
      const code = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          second.kill();
          resolve("timeout");
        }, 15000);
        second.on("exit", (c) => {
          clearTimeout(timer);
          resolve(c);
        });
      });
      assert.equal(code, 0);
    });
  } finally {
    sb.cleanup();
  }
});

test("lancement hérité --auto-clean= quitte sans rien ranger", async () => {
  const sb = h.makeSandbox();
  try {
    const child = spawn(electronPath, [h.ROOT, "--auto-clean=123"], { env: h.env(sb), stdio: "ignore" });
    const code = await new Promise((resolve) => child.on("exit", resolve));
    assert.equal(code, 0);
  } finally {
    sb.cleanup();
  }
});

test("configuration corrompue mise de côté et signalée", async () => {
  const sb = h.makeSandbox();
  try {
    fs.writeFileSync(sb.dataFile, "{ pas du json");
    await withApp(sb, [], async ({ page }) => {
      await page.locator(".notification__message", { hasText: "Configuration illisible" }).waitFor();
      const dir = path.dirname(sb.dataFile);
      const corrupt = fs.readdirSync(dir).filter((n) => n.startsWith("appData.json.corrupt-"));
      assert.equal(corrupt.length, 1);
      assert.equal(fs.readFileSync(path.join(dir, corrupt[0]), "utf-8"), "{ pas du json");
      assert.equal(await page.locator("#foldersCounter").textContent(), "0/200");
    });
  } finally {
    sb.cleanup();
  }
});

test("bouton thème : force l'inverse du système, mémorise, revient au système", async () => {
  const sb = h.makeSandbox();
  try {
    await withApp(sb, [], async ({ page }) => {
      const state = () =>
        page.evaluate(() => ({
          meta: document.querySelector('meta[name="color-scheme"]').content,
          stored: localStorage.getItem("color-scheme"),
          scheme: getComputedStyle(document.documentElement).colorScheme,
        }));

      assert.deepEqual(await state(), { meta: "light dark", stored: null, scheme: "light dark" });
      await page.emulateMedia({ colorScheme: null });
      const system = await page.evaluate(() => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
      const target = system === "dark" ? "light" : "dark";

      await page.locator("#themeToggle").click();
      assert.ok(await h.waitFor(async () => (await state()).stored === target, 5000, 100));
      assert.deepEqual(await state(), { meta: target, stored: target, scheme: target });

      await page.reload();
      await page.locator("#themeToggle").waitFor();
      assert.equal((await state()).meta, target);

      await page.locator("#themeToggle").click();
      assert.ok(await h.waitFor(async () => (await state()).stored === null, 5000, 100));
      assert.deepEqual(await state(), { meta: "light dark", stored: null, scheme: "light dark" });
    });
  } finally {
    sb.cleanup();
  }
});

test("IPC refusé depuis une page non fiable", async () => {
  const sb = h.makeSandbox();
  try {
    await withApp(sb, [], async ({ app }) => {
      const outcome = await app.evaluate(async ({ BrowserWindow }, preload) => {
        const win = new BrowserWindow({
          show: false,
          webPreferences: { preload, sandbox: true, contextIsolation: true },
        });
        await win.loadURL("data:text/html,<p>x</p>");
        const result = await win.webContents.executeJavaScript(
          "window.electron.readAppData().then(() => 'accepted', () => 'rejected')"
        );
        win.destroy();
        return result;
      }, h.PRELOAD);
      assert.equal(outcome, "rejected");
    });
  } finally {
    sb.cleanup();
  }
});

test("navigation et ouverture de fenêtre bloquées", async () => {
  const sb = h.makeSandbox();
  try {
    await withApp(sb, [], async ({ app, page }) => {
      const before = page.url();
      await page.evaluate(() => {
        window.open("https://example.com");
        window.location.href = "https://example.com";
      });
      await new Promise((r) => setTimeout(r, 1000));
      assert.equal(page.url(), before);
      const count = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);
      assert.equal(count, 1);
    });
  } finally {
    sb.cleanup();
  }
});
