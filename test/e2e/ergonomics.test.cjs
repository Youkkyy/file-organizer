const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const h = require("./helpers.cjs");

async function withApp(sandbox, run) {
  const session = await h.launch(sandbox);
  try {
    await run(session);
    assert.deepEqual(session.consoleErrors, []);
  } finally {
    await h.quit(session.app);
  }
}

async function submitFolderForm(page) {
  await page.locator('#folderModal button[type="submit"]').click();
  await page.locator("#folderModal:not([open])").waitFor({ state: "attached" });
}

function category(page, name) {
  return page.locator(`.extension-category[data-category="${name}"]`);
}

test("boîtes classiques en un clic, famille entière cochée d'un coup, extension absente ajoutée", async () => {
  const sb = h.makeSandbox();
  try {
    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="starter-boxes"]').click();
      await page.locator(".notification__message", { hasText: "6 boîtes créées" }).waitFor();
      let saved = h.readData(sb);
      assert.deepEqual(
        saved.folders.map((f) => f.name),
        ["Images", "Documents", "Vidéos", "Musique", "Archives", "Programmes"]
      );
      const all = saved.folders.flatMap((f) => f.extensions);
      assert.equal(new Set(all).size, all.length);
      assert.equal(new Set(saved.folders.map((f) => f.id)).size, 6);
      assert.equal(await page.locator('[data-action="starter-boxes"]').count(), 0);

      await page.locator('[data-action="new-folder"]').first().click();
      assert.equal(await page.locator("#commonExtensions details[open]").count(), 0);
      assert.equal(await page.locator("#extensionCount").textContent(), "Aucune extension cochée");
      assert.equal(await category(page, "Images").locator("[data-category-toggle]").isDisabled(), true);

      const fonts = category(page, "Polices");
      await fonts.locator("[data-category-toggle]").check();
      assert.equal(await page.locator("#folderName").inputValue(), "Polices");
      const fontCount = await fonts.locator(".category-extensions input").count();
      assert.equal(await fonts.locator(".category-count").textContent(), `${fontCount}/${fontCount}`);
      assert.equal(await page.locator("#extensionCount").textContent(), `${fontCount} extensions cochées`);

      await fonts.locator(".category-summary").click();
      await fonts.locator('input[value=".ttf"]').uncheck();
      assert.equal(await fonts.locator("[data-category-toggle]").evaluate((t) => t.indeterminate), true);
      assert.equal(await fonts.locator(".category-count").textContent(), `${fontCount - 1}/${fontCount}`);

      await page.locator("#extensionSearch").fill("zzz9");
      await page.locator("#extensionNoResult").waitFor();
      assert.equal(await page.locator(".extension-category:not([hidden])").count(), 0);
      await page.locator("#addTypedExtension").click();
      assert.equal(await page.locator("#folderCustomExtensions").inputValue(), ".zzz9");
      assert.equal(await page.locator("#extensionSearch").inputValue(), "");
      assert.equal(await page.locator("#extensionNoResult").isHidden(), true);

      await page.locator("#extensionSearch").fill("polices");
      assert.equal(await fonts.locator('label[data-extension=".otf"]').isVisible(), true);
      assert.equal(await category(page, "Audio").isHidden(), true);

      await submitFolderForm(page);
      saved = h.readData(sb);
      const created = saved.folders.find((f) => f.name === "Polices");
      assert.equal(created.extensions.length, fontCount);
      assert.ok(created.extensions.includes(".zzz9"));
      assert.equal(created.extensions.includes(".ttf"), false);

      await page.locator('[data-action="new-folder"]').first().click();
      await page.locator("#folderName").fill("polices");
      await page.locator("#folderKeywords").fill("typo");
      await page.locator('#folderModal button[type="submit"]').click();
      await page.locator("#folderModal .dialog-message--error", { hasText: "porte déjà le nom" }).waitFor();
    });
  } finally {
    sb.cleanup();
  }
});

test("aperçu sans déplacement, dernier rangement affiché, annulations successives, ouverture du dossier", async () => {
  const sb = h.makeSandbox();
  try {
    fs.writeFileSync(path.join(sb.work, "a.jpg"), "a");
    fs.writeFileSync(path.join(sb.work, "notes.txt"), "n");
    fs.writeFileSync(path.join(sb.work, "Thumbs.db"), "t");
    const images = h.folder(1, "Images", [".jpg", ".db"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ app, page }) => {
      const undo = page.locator('[data-action="restore-instance"]');
      assert.equal(await undo.isDisabled(), true);

      await page.locator('[data-action="preview-instance"]').click();
      const preview = page.locator("#previewModal");
      await preview.locator(".preview-group", { hasText: "a.jpg" }).waitFor();
      assert.equal(await preview.locator(".preview-group").count(), 1);
      assert.match(await preview.locator(".preview-unmatched").textContent(), /notes\.txt/);
      assert.doesNotMatch(await preview.textContent(), /Thumbs\.db/);
      assert.ok(fs.existsSync(path.join(sb.work, "a.jpg")));
      assert.equal(fs.existsSync(sb.historyFile), false);

      await preview.locator('[data-action="confirm-preview"]').click();
      await page.locator(".notification__message", { hasText: "1 fichier rangé, 1 laissé sur place" }).waitFor();
      assert.ok(fs.existsSync(path.join(sb.work, "Images", "a.jpg")));
      assert.ok(fs.existsSync(path.join(sb.work, "Thumbs.db")));
      await page.locator(".instance-card__last-run", { hasText: "Dernier rangement : 1 fichier" }).waitFor();

      fs.writeFileSync(path.join(sb.work, "b.jpg"), "b");
      await page.locator('[data-action="clean-instance"]').click();
      await page.locator(".instance-card__last-run", { hasText: "2 rangements annulables" }).waitFor();

      await page.locator('[data-action="clean-instance"]').click();
      await page.locator(".notification--info", { hasText: "Rien à ranger" }).first().waitFor();
      await page.locator(".instance-card__last-run", { hasText: "2 rangements annulables" }).waitFor();

      await undo.click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "b.jpg"))));
      assert.ok(fs.existsSync(path.join(sb.work, "Images", "a.jpg")));

      fs.rmSync(path.join(sb.work, "Images", "a.jpg"));
      await page.locator(".instance-card__status--active").waitFor();
      await undo.click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "1 fichier introuvable" }).waitFor();
      await page.locator(".instance-card__status--active").waitFor();
      assert.equal(await undo.isDisabled(), true);
      assert.deepEqual(JSON.parse(fs.readFileSync(sb.historyFile, "utf-8")), {});

      await app.evaluate(({ shell }) => {
        shell.openPath = async (target) => {
          globalThis.openedPath = target;
          return "";
        };
      });
      await page.locator('[data-action="open-instance"]').click();
      assert.ok(await h.waitFor(() => app.evaluate(() => Boolean(globalThis.openedPath)), 5000, 100));
      assert.equal(await app.evaluate(() => globalThis.openedPath), sb.work);
    });
  } finally {
    sb.cleanup();
  }
});

test("personnalisation d'un emplacement conservée quand la boîte est modifiée", async () => {
  const sb = h.makeSandbox();
  try {
    const images = h.folder(1, "Images", [".jpg", ".gif"]);
    const videos = h.folder(2, "Vidéos", [".mp4"]);
    const customImages = h.folder(1, "Images", [".jpg", ".avi"]);
    const customVideos = h.folder(2, "Vidéos", [".mp4", ".png"]);
    h.seed(sb, {
      folders: [images, videos],
      instances: [h.instance(10, sb.work, [customImages, customVideos])],
    });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="edit-folder"][data-id="1"]').click();
      await page.locator("#folderKeywords").fill("photo");
      await submitFolderForm(page);
      let custom = h.readData(sb).instances[0].customFolders[0];
      assert.deepEqual(custom.extensions, [".jpg", ".avi"]);
      assert.deepEqual(custom.keywords, ["photo"]);

      await page.locator('[data-action="edit-folder"][data-id="1"]').click();
      await page.locator("#extensionSearch").fill("png");
      await page.locator('#commonExtensions input[value=".png"]').check();
      await page.locator("#extensionSearch").fill("webp");
      await page.locator('#commonExtensions input[value=".webp"]').check();
      await page.locator("#extensionSearch").fill("jpg");
      await page.locator('#commonExtensions input[value=".jpg"]').uncheck();
      await submitFolderForm(page);

      const saved = h.readData(sb);
      assert.deepEqual(saved.folders[0].extensions.sort(), [".gif", ".png", ".webp"]);
      custom = saved.instances[0].customFolders[0];
      assert.deepEqual(custom.extensions, [".avi", ".webp"]);
      assert.deepEqual(saved.instances[0].customFolders[1].extensions, [".mp4", ".png"]);
    });
  } finally {
    sb.cleanup();
  }
});

test("fenêtre étroite : actions rapides toujours accessibles, rangement sans boîte expliqué", async () => {
  const sb = h.makeSandbox();
  try {
    h.seed(sb, { folders: [], instances: [h.instance(10, sb.work, [])] });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(({ BrowserWindow }) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.unmaximize();
        win.setContentSize(1000, 700);
      });
      assert.ok(await h.waitFor(() => page.evaluate(() => window.innerWidth <= 1200), 5000, 100));
      for (const action of ["clean-all", "toggle-all-autoclean", "export", "import", "remove-all", "reset"]) {
        assert.equal(await page.locator(`[data-action="${action}"]`).isVisible(), true, action);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      assert.equal(overflow, false);

      assert.match(await page.locator("#toggleAllAutocleanLabel").textContent(), /^Activer/);
      await page.locator('[data-action="toggle-all-autoclean"]').click();
      assert.ok(await h.waitFor(async () => /^Couper/.test(await page.locator("#toggleAllAutocleanLabel").textContent()), 5000, 100));

      await page.locator('[data-action="clean-instance"]').click();
      await page.locator(".notification--error", { hasText: "Crée d'abord une boîte" }).waitFor();
    });
  } finally {
    sb.cleanup();
  }
});
