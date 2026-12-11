const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const h = require("./helpers.cjs");
const { SHORTCUT_FIXTURES, makeShortcuts, lockFile } = require("../fixtures/windowsFiles.cjs");

const programs = h.folder(1, "Programmes", [".lnk", ".exe"]);

async function withApp(sandbox, run) {
  const session = await h.launch(sandbox);
  try {
    await run(session);
    assert.deepEqual(session.consoleErrors, []);
  } finally {
    await h.quit(session.app);
  }
}

test("vrais raccourcis et exécutables rangés, fichier verrouillé annoncé avec sa raison", async () => {
  const sb = h.makeSandbox();
  let release = async () => {};
  try {
    makeShortcuts(sb.work);
    fs.writeFileSync(path.join(sb.work, "Occupe.lnk"), "L");
    h.seed(sb, { folders: [programs], instances: [h.instance(2, sb.work, [programs])] });
    release = await lockFile(path.join(sb.work, "Occupe.lnk"));

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="preview-instance"]').click();
      const preview = page.locator("#previewModal");
      await preview.locator(".preview-group", { hasText: "Programmes" }).waitFor();
      assert.equal(await preview.locator(".preview-group .counter").textContent(), String(SHORTCUT_FIXTURES.length + 1));
      assert.equal(await preview.locator(".preview-notes").count(), 0);
      await preview.locator('[data-action="confirm-preview"]').click();

      const toast = page.locator(".notification--error .notification__message", { hasText: "Occupe.lnk" });
      await toast.waitFor();
      const text = await toast.textContent();
      assert.match(text, new RegExp(`${SHORTCUT_FIXTURES.length} fichiers rangés`));
      assert.match(text, /1 fichier n'a pas pu être déplacé/);
      assert.match(text, /Occupe\.lnk : fichier en cours d'utilisation/);

      assert.deepEqual(
        fs.readdirSync(path.join(sb.work, "Programmes")).sort(),
        [...SHORTCUT_FIXTURES].sort()
      );
      assert.ok(fs.existsSync(path.join(sb.work, "Occupe.lnk")));

      await release();
      await page.locator('[data-action="clean-instance"]').click();
      await page.locator(".notification--success .notification__message", { hasText: "1 fichier rangé" }).waitFor();
      assert.ok(fs.existsSync(path.join(sb.work, "Programmes", "Occupe.lnk")));
    });
  } finally {
    await release();
    sb.cleanup();
  }
});

test("Bureau public : aperçu et rangement expliquent pourquoi ses raccourcis restent, sans y toucher", async () => {
  const sb = h.makeSandbox();
  try {
    const publicRoot = path.join(sb.base, "Public");
    const publicDesktop = path.join(publicRoot, "Desktop");
    fs.mkdirSync(publicDesktop, { recursive: true });
    fs.writeFileSync(path.join(publicDesktop, "Navigateur.lnk"), "L");
    fs.writeFileSync(path.join(publicDesktop, "Lecteur.lnk"), "L");
    fs.writeFileSync(path.join(sb.work, "Jeu.lnk"), "L");
    h.seed(sb, { folders: [programs], instances: [h.instance(2, sb.work, [programs])] });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(({ app: electronApp }, places) => {
        electronApp.setPath("desktop", places.desktop);
        process.env.PUBLIC = places.publicRoot;
      }, { desktop: sb.work, publicRoot });

      await page.locator('[data-action="preview-instance"]').click();
      const note = page.locator("#previewModal .preview-notes");
      await note.waitFor();
      const noteText = await note.textContent();
      assert.match(noteText, /2 fichiers affichés sur ton Bureau se trouvent en réalité dans le Bureau public/);
      assert.ok(noteText.includes(publicDesktop));
      await page.locator('#previewModal [data-action="confirm-preview"]').click();

      const toast = page.locator(".notification__message", { hasText: "Rangement terminé : 1 fichier rangé" });
      await toast.waitFor();
      assert.match(await toast.textContent(), /Bureau public/);
      assert.deepEqual(fs.readdirSync(publicDesktop).sort(), ["Lecteur.lnk", "Navigateur.lnk"]);
      assert.ok(fs.existsSync(path.join(sb.work, "Programmes", "Jeu.lnk")));
    });
  } finally {
    sb.cleanup();
  }
});

test("Sentinelle : raccourci écrit façon installeur rangé, échec en arrière-plan affiché avec sa raison", async () => {
  const sb = h.makeSandbox();
  let release = async () => {};
  try {
    h.seed(sb, {
      folders: [programs],
      instances: [h.instance(2, sb.work, [programs], { watchMode: true })],
    });

    await withApp(sb, async ({ page }) => {
      await page.locator(".instance-card").waitFor();
      fs.writeFileSync(path.join(sb.work, "Occupe.exe"), "MZ");
      release = await lockFile(path.join(sb.work, "Occupe.exe"));
      fs.writeFileSync(path.join(sb.work, "Installe.lnk.tmp"), "L");
      fs.renameSync(path.join(sb.work, "Installe.lnk.tmp"), path.join(sb.work, "Installe.lnk"));

      assert.ok(
        await h.waitFor(() => fs.existsSync(path.join(sb.work, "Programmes", "Installe.lnk")), 20000),
        "raccourci rangé par la Sentinelle"
      );
      const toast = page.locator(".notification--error .notification__message", {
        hasText: "Rangement automatique",
      });
      await toast.waitFor({ timeout: 20000 });
      assert.match(await toast.textContent(), /Occupe\.exe : fichier en cours d'utilisation/);
      assert.ok(fs.existsSync(path.join(sb.work, "Occupe.exe")));
    });
  } finally {
    await release();
    sb.cleanup();
  }
});
