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
}

test("boîtes : extension perso, extension prise grisée, modification, recherche, suppression", async () => {
  const sb = h.makeSandbox();
  try {
    const images = h.folder(1, "Images", [".jpg", ".png"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="new-folder"]').first().click();
      const taken = page.locator('#commonExtensions input[value=".jpg"]');
      assert.equal(await taken.isDisabled(), true);
      assert.match(await page.locator('#commonExtensions label[data-extension=".jpg"]').getAttribute("title"), /Images/);

      await page.locator("#folderName").fill("Projets");
      await page.locator("#folderCustomExtensions").fill(".qqq, XYZ");
      await page.locator("#folderKeywords").fill("Devis, contrat");
      await page.locator('#folderForm input[name="organizeByDate"]').check();
      assert.equal(await page.locator('#commonExtensions input[value=".pdf"]').isVisible(), false);
      await page.locator("#extensionSearch").fill("pdf");
      await page.locator('#commonExtensions input[value=".pdf"]').check();
      assert.equal(await page.locator("#extensionCount").textContent(), "1 extension cochée");
      await submitFolderForm(page);
      await page.locator("#folderModal:not([open])").waitFor({ state: "attached" });

      let saved = h.readData(sb);
      const projets = saved.folders.find((f) => f.name === "Projets");
      assert.deepEqual(projets.extensions.sort(), [".pdf", ".qqq", ".xyz"]);
      assert.deepEqual(projets.keywords, ["devis", "contrat"]);
      assert.equal(projets.organizeByDate, true);
      assert.ok(Number.isInteger(projets.hue));
      assert.ok(saved.instances[0].customFolders.some((f) => f.name === "Projets"));
      assert.equal(await page.locator("#foldersCounter").textContent(), "2/200");

      await page.locator('[data-action="new-folder"]').first().click();
      await page.locator("#folderName").fill("Mauvais");
      await page.locator("#folderCustomExtensions").fill(".a$b");
      await submitFolderForm(page);
      await page.locator("#folderModal .dialog-message--error").waitFor();
      await page.keyboard.press("Escape");

      await page.locator(`[data-action="edit-folder"][data-id="${projets.id}"]`).click();
      assert.equal(await page.locator("#folderName").inputValue(), "Projets");
      assert.equal(await page.locator("#folderCustomExtensions").inputValue(), ".qqq, .xyz");
      assert.equal(await page.locator('#commonExtensions input[value=".pdf"]').isVisible(), true);
      assert.equal(await page.locator('#commonExtensions input[value=".pdf"]').isChecked(), true);
      assert.equal(
        await page.locator('.extension-category[data-category="Documents"] [data-category-toggle]').evaluate((t) => t.indeterminate),
        true
      );
      await page.locator("#folderName").fill("Projets pro");
      await page.locator("#folderCustomExtensions").fill(".xyz");
      await submitFolderForm(page);
      await page.locator("#folderModal:not([open])").waitFor({ state: "attached" });
      saved = h.readData(sb);
      const edited = saved.folders.find((f) => f.id === projets.id);
      assert.equal(edited.name, "Projets pro");
      assert.deepEqual(edited.extensions.sort(), [".pdf", ".xyz"]);
      assert.equal(saved.instances[0].customFolders.find((f) => f.id === projets.id).name, "Projets pro");

      await page.locator("#folderSearch").fill("xyz");
      assert.equal(await page.locator(".folder-card:not(.folder-card--new)").count(), 1);
      await page.locator("#folderSearch").fill("introuvable");
      await page.locator(".empty-state", { hasText: "Aucune boîte ne correspond" }).waitFor();
      await page.locator("#folderSearch").fill("");

      await page.locator(`[data-action="delete-folder"][data-id="${projets.id}"]`).click();
      await page.locator("#confirmDialog").waitFor();
      await page.keyboard.press("Escape");
      assert.equal(h.readData(sb).folders.length, 2);
      await page.locator(`[data-action="delete-folder"][data-id="${projets.id}"]`).click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Boîte supprimée" }).waitFor();
      saved = h.readData(sb);
      assert.equal(saved.folders.length, 1);
      assert.equal(saved.instances[0].customFolders.length, 1);
    });
  } finally {
    sb.cleanup();
  }
});

test("emplacements : doublon et fichier refusés, réglages, tout ranger, suppression, réinitialisation", async () => {
  const sb = h.makeSandbox();
  try {
    const second = path.join(sb.base, "second");
    fs.mkdirSync(second);
    fs.writeFileSync(path.join(sb.work, "a.jpg"), "a");
    fs.writeFileSync(path.join(second, "b.jpg"), "b");
    const notADir = path.join(sb.base, "fichier.txt");
    fs.writeFileSync(notADir, "x");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ app, page }) => {
      await h.stubDirectoryPicker(app, sb.work);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".notification--error", { hasText: "Déjà configuré" }).waitFor();
      await page.locator('[data-action="close-notification"]').first().click();

      await h.stubDirectoryPicker(app, sb.work.toUpperCase() + path.sep);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".notification--error", { hasText: "Déjà configuré" }).waitFor();

      await h.stubDirectoryPicker(app, process.env.SystemRoot);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".notification--error", { hasText: "appartient à Windows" }).waitFor();
      assert.equal(h.readData(sb).instances.length, 1);

      await h.stubDirectoryPicker(app, notADir);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".notification--error", { hasText: "Seul un dossier" }).waitFor();

      await h.stubDirectoryPicker(app, second);
      await page.locator("#chooseDirectoryBtn").click();
      await page.locator(".notification__message", { hasText: "Emplacement ajouté" }).waitFor();
      assert.equal(await page.locator("#instancesCounter").textContent(), "2");

      await page.locator('[data-action="toggle-autoclean"]').first().check();
      assert.ok(await h.waitFor(() => h.readData(sb).instances[0].autoClean === true));

      await page.locator('[data-action="toggle-all-autoclean"]').click();
      assert.ok(await h.waitFor(() => h.readData(sb).instances.every((i) => i.autoClean)));
      await page.locator('[data-action="toggle-all-autoclean"]').click();
      assert.ok(await h.waitFor(() => h.readData(sb).instances.every((i) => !i.autoClean)));

      await page.locator('[data-action="clean-all"]').click();
      await h.confirmDialog(page);
      await page
        .locator(".notification__message", { hasText: "1 emplacement attend encore ton aperçu" })
        .waitFor();
      assert.ok(fs.existsSync(path.join(sb.work, "Images", "a.jpg")));
      assert.ok(fs.existsSync(path.join(second, "b.jpg")));
      await page.locator('[data-action="restore-instance"]').first().click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "a.jpg"))));

      await page.locator('[data-action="clean-instance"]').nth(1).click();
      await page.locator("#previewModal .preview-group", { hasText: "b.jpg" }).waitFor();
      await page.locator("#previewModal .modal-close").click();

      await page.locator('[data-action="clean-all"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "2 emplacements rangés, 2 fichiers déplacés" }).waitFor();
      assert.ok(fs.existsSync(path.join(sb.work, "Images", "a.jpg")));
      assert.ok(fs.existsSync(path.join(second, "Images", "b.jpg")));

      await page.locator('[data-action="restore-instance"]').first().click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => fs.existsSync(path.join(sb.work, "a.jpg"))));
      assert.equal(fs.existsSync(path.join(sb.work, "Images")), false);

      const secondId = h.readData(sb).instances[1].id;
      await page.locator(`[data-action="delete-instance"][data-id="${secondId}"]`).click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Emplacement supprimé" }).waitFor();
      assert.equal(h.readData(sb).instances.length, 1);
      const history = JSON.parse(fs.readFileSync(sb.historyFile, "utf-8"));
      assert.equal(history[secondId], undefined);

      await page.locator('[data-action="remove-all"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Tous les emplacements ont été supprimés" }).waitFor();
      assert.equal(h.readData(sb).instances.length, 0);
      assert.equal(h.readData(sb).folders.length, 1);

      await page.locator('[data-action="reset"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Application réinitialisée" }).waitFor();
      assert.deepEqual(h.readData(sb), { folders: [], instances: [] });
      await page.locator(".empty-state", { hasText: "Aucune boîte pour l'instant" }).waitFor();
    });
  } finally {
    sb.cleanup();
  }
});

test("export puis import de réglages", async () => {
  const sb = h.makeSandbox();
  try {
    const exportFile = path.join(sb.base, "reglages.json");
    const folders = [h.folder(1, "Images", [".jpg"]), h.folder(2, "Docs", [".pdf"], { keywords: ["facture"] })];
    h.seed(sb, { folders, instances: [h.instance(10, sb.work, folders)] });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(({ dialog }, p) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
      }, exportFile);
      await page.locator('[data-action="export"]').click();
      await page.locator(".notification__message", { hasText: "Réglages exportés" }).waitFor();
      const exported = JSON.parse(fs.readFileSync(exportFile, "utf-8"));
      assert.deepEqual(exported.folders.map((f) => f.name), ["Images", "Docs"]);

      await page.locator('[data-action="reset"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Application réinitialisée" }).waitFor();

      await h.stubDirectoryPicker(app, exportFile);
      await page.locator('[data-action="import"]').click();
      await h.confirmDialog(page);
      await page.locator(".notification__message", { hasText: "Réglages importés" }).waitFor();
      const saved = h.readData(sb);
      assert.deepEqual(saved.folders.map((f) => f.name), ["Images", "Docs"]);
      assert.deepEqual(saved.folders[1].keywords, ["facture"]);
      assert.equal(await page.locator(".folder-card:not(.folder-card--new)").count(), 2);
    });
  } finally {
    sb.cleanup();
  }
});

test("notifications en popover, fermeture, aria-invalid synchronisé", async () => {
  const sb = h.makeSandbox();
  try {
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="toggle-autoclean"]').first().check();
      const stack = page.locator("#notificationStack");
      await stack.locator(".notification").first().waitFor();
      assert.equal(await stack.evaluate((s) => s.matches(":popover-open")), true);
      assert.equal(await stack.getAttribute("role"), "region");

      await stack.locator('[data-action="close-notification"]').first().click();
      assert.ok(await h.waitFor(() => stack.evaluate((s) => !s.matches(":popover-open")), 3000, 100));

      await page.locator('[data-action="new-folder"]').first().click();
      const name = page.locator("#folderName");
      assert.equal(await name.getAttribute("aria-invalid"), "false");
      await name.fill("CON");
      await page.locator("#folderKeywords").click();
      assert.equal(await name.getAttribute("aria-invalid"), "true");
      await name.fill("Valide");
      await page.locator("#folderKeywords").click();
      assert.equal(await name.getAttribute("aria-invalid"), "false");
    });
  } finally {
    sb.cleanup();
  }
});
