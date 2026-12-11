const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const h = require("./helpers.cjs");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

async function withApp(sandbox, run) {
  const session = await h.launch(sandbox);
  try {
    await run(session);
    assert.deepEqual(session.consoleErrors, []);
  } finally {
    await h.quit(session.app);
  }
}

function write(base, rel, content = rel) {
  fs.mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
  fs.writeFileSync(path.join(base, rel), content);
}

function has(base, rel) {
  return fs.existsSync(path.join(base, rel));
}

async function shiftClock(app, ms) {
  await app.evaluate((_, offset) => {
    globalThis.realNow = globalThis.realNow || Date.now.bind(Date);
    Date.now = () => globalThis.realNow() + offset;
  }, ms);
}

async function stubTrash(app) {
  await app.evaluate(({ shell }) => {
    const fsMain = process.mainModule.require("fs");
    globalThis.trashedPaths = [];
    shell.trashItem = async (target) => {
      globalThis.trashedPaths.push(target);
      fsMain.rmSync(target, { recursive: true });
    };
  });
}

function trashedNames(app) {
  return app.evaluate(() => globalThis.trashedPaths.map((p) => p.split("\\").pop()).sort());
}

function toast(page, text) {
  return page.locator(".notification__message, .dialog-message", { hasText: text });
}

function errorNote(page, text = "") {
  return page.locator(".notification--error, .dialog-message--error", { hasText: text });
}

const preview = (page) => page.locator("#previewModal");

async function openPreview(page) {
  await page.locator('[data-action="preview-instance"]').first().click();
  await preview(page).locator(".preview-lead").waitFor();
}

test("délai : fichiers récents annoncés « encore », rangés après le délai ; exclusion en un clic et liste éditable", async () => {
  const sb = h.makeSandbox();
  try {
    write(sb.work, "photo.jpg");
    write(sb.work, "garde.jpg");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images], { minAgeMs: HOUR_MS })] });

    await withApp(sb, async ({ app, page }) => {
      await page.locator(".instance-card__rules", { hasText: "Attend 1 h avant de ranger" }).waitFor();
      await openPreview(page);
      const waiting = preview(page).locator(".preview-unmatched", { hasText: "Attendent encore" });
      await waiting.waitFor();
      assert.equal(await waiting.locator(".counter").textContent(), "2");
      await waiting.locator("summary").click();
      assert.match(await waiting.locator(".preview-file").first().textContent(), /encore (1 h|\d+ min)/);
      assert.equal(await preview(page).locator('[data-action="confirm-preview"]').count(), 0);
      await preview(page).locator(".modal-close").click();

      await page.locator('[data-action="clean-instance"]').click();
      await toast(page, "2 fichiers attendent encore la fin du délai").waitFor();
      assert.ok(has(sb.work, "photo.jpg") && has(sb.work, "garde.jpg"));

      await shiftClock(app, 2 * HOUR_MS);
      await openPreview(page);
      const group = preview(page).locator(".preview-group", { hasText: "Images" });
      await group.locator("summary").click();
      await group.locator('[data-action="exclude-file"][data-file="garde.jpg"]').click();
      await toast(page, "« garde.jpg » ne sera plus rangé ici").waitFor();
      await preview(page).locator(".preview-unmatched", { hasText: "Jamais rangés" }).waitFor();
      assert.deepEqual(h.readData(sb).instances[0].exclusions, ["garde.jpg"]);
      assert.equal(await preview(page).locator(".preview-group .counter").textContent(), "1");

      await preview(page).locator('[data-action="confirm-preview"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Images/photo.jpg")));
      assert.ok(has(sb.work, "garde.jpg"));
      await page.locator(".instance-card__rules", { hasText: "1 fichier jamais rangé" }).waitFor();

      await page.locator('[data-action="instance-settings"]').click();
      const settings = page.locator("#instanceSettingsModal");
      assert.equal(await settings.locator("#settingsExclusions").inputValue(), "garde.jpg");
      await settings.locator("#settingsExclusions").fill("dossier/secret.txt");
      await settings.locator('button[type="submit"]').click();
      await errorNote(page).first().waitFor();
      assert.deepEqual(h.readData(sb).instances[0].exclusions, ["garde.jpg"]);

      await settings.locator("#settingsExclusions").fill("garde.jpg\n*.torrent\n\n");
      await settings.locator("#settingsMinAge").selectOption("0");
      await settings.locator('button[type="submit"]').click();
      await toast(page, "Réglages enregistrés").waitFor();
      const saved = h.readData(sb).instances[0];
      assert.deepEqual(saved.exclusions, ["garde.jpg", "*.torrent"]);
      assert.ok(saved.minAgeMs === 0 || saved.minAgeMs === undefined);

      const refused = await page.evaluate(async () => {
        const data = await window.electron.readAppData();
        data.instances[0].exclusions = ["..\\..\\x"];
        data.instances[0].minAgeMs = 5;
        try {
          const result = await window.electron.saveAppData(data);
          return result && result.success === false ? "refus" : "accepté";
        } catch {
          return "refus";
        }
      });
      assert.equal(refused, "refus");
      assert.deepEqual(h.readData(sb).instances[0].exclusions, ["garde.jpg", "*.torrent"]);
    });
  } finally {
    sb.cleanup();
  }
});

test("Sentinelle : fichier trop récent replanifié puis rangé une fois le délai passé, exclusion respectée", async () => {
  const sb = h.makeSandbox();
  try {
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, {
      folders: [images],
      instances: [
        h.instance(10, sb.work, [images], { watchMode: true, minAgeMs: HOUR_MS, exclusions: ["garde.jpg"] }),
      ],
    });

    await withApp(sb, async ({ app, page }) => {
      await page.locator(".instance-card").waitFor();
      await app.evaluate(() => {
        const realSetTimeout = globalThis.setTimeout;
        globalThis.setTimeout = (fn, ms, ...args) => realSetTimeout(fn, Math.min(ms, 1500), ...args);
      });
      write(sb.work, "photo.jpg");
      write(sb.work, "garde.jpg");
      await new Promise((resolve) => setTimeout(resolve, 5000));
      assert.ok(has(sb.work, "photo.jpg"));
      assert.equal(has(sb.work, "Images"), false);

      await shiftClock(app, 2 * HOUR_MS);
      assert.ok(await h.waitFor(() => has(sb.work, "Images/photo.jpg")));
      assert.ok(has(sb.work, "garde.jpg"));
    });
  } finally {
    sb.cleanup();
  }
});

test("journal : tous les rangements, recherche, ouverture du dossier depuis l'historique seulement, retour d'un seul fichier", async () => {
  const sb = h.makeSandbox();
  try {
    write(sb.work, "alpha.jpg");
    write(sb.work, "beta.jpg");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(({ shell }) => {
        globalThis.revealed = [];
        shell.showItemInFolder = (target) => globalThis.revealed.push(target);
      });
      await page.locator('[data-action="clean-instance"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Images/beta.jpg")));
      write(sb.work, "gamma.jpg");
      await toast(page, "Rangement terminé").waitFor();
      await page.locator('[data-action="clean-instance"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Images/gamma.jpg")));

      await page.locator('[data-action="journal"]').click();
      const journal = page.locator("#journalModal");
      await journal.locator(".journal-item").first().waitFor();
      assert.equal(await journal.locator(".journal-item").count(), 3);
      assert.match(await journal.locator("#journalCount").textContent(), /^3 fichiers déplacés/);
      assert.match(await journal.locator(".journal-item").first().textContent(), /gamma\.jpg/);

      await journal.locator("#journalSearch").fill("ALPH");
      assert.equal(await journal.locator(".journal-item").count(), 1);
      await journal.locator('[data-action="journal-reveal"]').click();
      assert.ok(await h.waitFor(async () => (await app.evaluate(() => globalThis.revealed.length)) === 1));
      assert.equal(await app.evaluate(() => globalThis.revealed[0]), path.join(sb.work, "Images", "alpha.jpg"));

      const forged = await page.evaluate(async () => {
        try {
          const result = await window.electron.revealJournalItem({
            instanceId: 10,
            run: "2000-01-01T00:00:00.000Z",
            source: "C:\\Windows\\notepad.exe",
            destination: "C:\\Windows\\System32\\cmd.exe",
          });
          return result.success;
        } catch {
          return false;
        }
      });
      assert.equal(forged, false);
      assert.equal(await app.evaluate(() => globalThis.revealed.length), 1);

      await journal.locator('[data-action="journal-restore"]').click();
      await toast(page, "« alpha.jpg » est revenu à sa place").waitFor();
      assert.ok(has(sb.work, "alpha.jpg"));
      assert.ok(has(sb.work, "Images/beta.jpg") && has(sb.work, "Images/gamma.jpg"));
      await page.locator("#journalModal #journalCount", { hasText: "Aucun fichier déplacé ne porte ce nom" }).waitFor();
      await page.locator("#journalModal #journalSearch").fill("");
      assert.equal(await page.locator("#journalModal .journal-item").count(), 2);
      await page.locator("#journalModal #journalSearch").fill("zzz");
      assert.equal(await page.locator("#journalModal .journal-item").count(), 0);
    });
  } finally {
    sb.cleanup();
  }
});

test("sauvegarde complète : export versionné sans historique, import avec options, dossier absent signalé, ancien format accepté", async () => {
  const sb = h.makeSandbox();
  try {
    const exportFile = path.join(sb.base, "sauvegarde.json");
    const legacyFile = path.join(sb.base, "ancien.json");
    const absent = path.join(sb.base, "absent");
    write(sb.work, "a.jpg");
    const images = h.folder(1, "Images", [".jpg"], { minSizeMb: 0, maxSizeMb: 50 });
    h.seed(sb, {
      folders: [images],
      instances: [
        h.instance(10, sb.work, [images], {
          minAgeMs: DAY_MS,
          exclusions: ["garde.jpg"],
          catchAll: true,
          trash: { enabled: true, extensions: [".exe"], days: 45 },
        }),
      ],
    });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(({ dialog }, p) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath: p });
      }, exportFile);
      await page.locator('[data-action="export"]').click();
      await toast(page, "Réglages exportés").waitFor();
      const exported = JSON.parse(fs.readFileSync(exportFile, "utf-8"));
      assert.equal(exported.version, "2.0");
      assert.equal(exported.instances.length, 1);
      assert.equal(exported.instances[0].path, sb.work);
      assert.equal(exported.instances[0].minAgeMs, DAY_MS);
      assert.deepEqual(exported.instances[0].exclusions, ["garde.jpg"]);
      assert.equal(exported.instances[0].trash.days, 45);
      assert.equal(JSON.stringify(exported).includes("movements"), false);

      exported.instances.push({ path: absent, autoClean: true, watchMode: true });
      fs.writeFileSync(exportFile, JSON.stringify(exported));

      await page.locator('[data-action="reset"]').click();
      await h.confirmDialog(page);
      await toast(page, "Application réinitialisée").waitFor();

      await h.stubDirectoryPicker(app, exportFile);
      await page.locator('[data-action="import"]').click();
      await h.confirmDialog(page);
      const report = page.locator(".notification__message", { hasText: "Réglages importés" });
      await report.waitFor();
      const text = await report.textContent();
      assert.match(text, /1 emplacement repris/);
      assert.match(text, /introuvables sur ce PC/);
      assert.ok(text.includes(absent));
      assert.equal(fs.existsSync(absent), false);

      const saved = h.readData(sb);
      assert.equal(saved.instances.length, 1);
      assert.equal(saved.instances[0].path, sb.work);
      assert.equal(saved.instances[0].needsPreview, true);
      assert.equal(saved.instances[0].minAgeMs, DAY_MS);
      assert.deepEqual(saved.instances[0].exclusions, ["garde.jpg"]);
      assert.equal(saved.instances[0].catchAll, true);
      assert.equal(saved.instances[0].trash.days, 45);
      assert.equal(saved.folders[0].maxSizeMb, 50);
      assert.ok(has(sb.work, "a.jpg"));

      fs.writeFileSync(
        legacyFile,
        JSON.stringify({ version: "1.0", folders: [h.folder(5, "Docs", [".pdf"])] })
      );
      await h.stubDirectoryPicker(app, legacyFile);
      await page.locator('[data-action="import"]').click();
      await h.confirmDialog(page);
      await page.locator(".folder-card", { hasText: "Docs" }).waitFor();
      const after = h.readData(sb);
      assert.deepEqual(after.folders.map((f) => f.name), ["Docs"]);
      assert.equal(after.instances.length, 1);
      assert.deepEqual(after.instances[0].exclusions, ["garde.jpg"]);
    });
  } finally {
    sb.cleanup();
  }
});

test("mise à jour : désactivée hors version installée, toast persistant « prête » avec redémarrage au choix", async () => {
  const sb = h.makeSandbox();
  try {
    h.seed(sb, { folders: [], instances: [] });
    await withApp(sb, async ({ app, page }) => {
      assert.equal((await page.evaluate(() => window.electron.readUpdateState())).status, "disabled");
      await page.locator('[data-action="check-update"]').click();
      await page
        .locator("#updateStatus", { hasText: "Mises à jour automatiques indisponibles sur cette version." })
        .waitFor();
      assert.equal(await page.locator(".notification").count(), 0);

      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0].webContents.send("update-state", { status: "ready", version: "9.9.9" });
      });
      const ready = page.locator(".notification--sticky", { hasText: "Mise à jour prête (version 9.9.9)" });
      await ready.waitFor();
      const restart = ready.locator('[data-action="install-update"]');
      assert.equal((await restart.textContent()).trim(), "Redémarrer maintenant");
      await new Promise((resolve) => setTimeout(resolve, 7000));
      assert.equal(await ready.isVisible(), true);

      await restart.click();
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.equal(await page.evaluate(() => document.readyState), "complete");
      assert.equal(await page.evaluate(() => window.electron.installUpdate()), false);
    });
  } finally {
    sb.cleanup();
  }
});

test("boîte vers un autre dossier avec condition de taille : validation, aperçu, rangement, annulation", async () => {
  const sb = h.makeSandbox();
  try {
    const elsewhere = path.join(sb.base, "ailleurs", "Archives");
    write(sb.work, "petit.zip", "x");
    write(sb.work, "gros.zip", Buffer.alloc(2 * 1024 * 1024));
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="new-folder"]').first().click();
      await page.locator("#folderName").fill("Archives");
      await page.locator("#extensionSearch").fill(".zip");
      await page.locator('#commonExtensions input[value=".zip"]').check();
      await page.locator("#folderAdvanced summary").click();

      await page.locator("#folderDestination").fill("C:\\Windows\\System32");
      await page.locator('#folderModal button[type="submit"]').click();
      await errorNote(page).first().waitFor();
      assert.equal(h.readData(sb).folders.length, 1);

      await page.locator("#folderDestination").fill("dossier-relatif");
      await page.locator('#folderModal button[type="submit"]').click();
      await errorNote(page, "chemin complet").waitFor();
      assert.equal(h.readData(sb).folders.length, 1);

      await page.locator("#folderDestination").fill(elsewhere);
      await page.locator("#folderMinSize").fill("1");
      await page.locator('#folderModal button[type="submit"]').click();
      const card = page.locator(".folder-card", { hasText: "Archives" });
      await card.waitFor();
      await card.locator(".badge", { hasText: "Autre dossier" }).waitFor();
      await card.locator(".badge", { hasText: "Selon la taille" }).waitFor();
      const box = h.readData(sb).folders.find((f) => f.name === "Archives");
      assert.equal(box.destination, elsewhere);
      assert.equal(box.minSizeMb, 1);
      assert.equal(box.maxSizeMb, undefined);

      await openPreview(page);
      const group = preview(page).locator(".preview-group", { hasText: "Archives" });
      await group.waitFor();
      assert.ok((await group.textContent()).includes(`Vers ${elsewhere}`));
      assert.equal(await group.locator(".counter").textContent(), "1");
      assert.equal(fs.existsSync(elsewhere), false);
      await preview(page).locator('[data-action="confirm-preview"]').click();
      assert.ok(await h.waitFor(() => has(elsewhere, "gros.zip")));
      assert.ok(has(sb.work, "petit.zip"));
      assert.equal(has(sb.work, "Archives"), false);

      await page.locator('[data-action="restore-instance"]').click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => has(sb.work, "gros.zip")));
      assert.equal(has(elsewhere, "gros.zip"), false);
      assert.ok(fs.existsSync(path.join(sb.base, "ailleurs")));
    });
  } finally {
    sb.cleanup();
  }
});

test("doublons identiques, vieux fichiers à la Corbeille, dossiers en vrac, boîte Divers : aperçu, rangement, journal, annulation", async () => {
  const sb = h.makeSandbox();
  try {
    write(sb.work, "same.jpg", "identique");
    write(sb.work, "Images/same.jpg", "identique");
    write(sb.work, "autre.jpg", "nouveau");
    write(sb.work, "Images/autre.jpg", "ancien contenu");
    write(sb.work, "setup.exe");
    write(sb.work, "inconnu.xyz");
    write(sb.work, "Vacances/a.txt");
    write(sb.work, "Projet/package.json", "{}");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, {
      folders: [images],
      instances: [
        h.instance(10, sb.work, [images], {
          sortFolders: true,
          catchAll: true,
          trash: { enabled: true, extensions: [".exe"], days: 30 },
        }),
      ],
    });

    await withApp(sb, async ({ app, page }) => {
      await stubTrash(app);
      const rules = page.locator(".instance-card__rules");
      await rules.waitFor();
      const ruleText = await rules.textContent();
      for (const label of ["Boîte Divers", "Dossiers rangés", "Corbeille après 30 jours"]) {
        assert.ok(ruleText.includes(label), label);
      }

      await openPreview(page);
      assert.equal(await preview(page).locator(".preview-unmatched", { hasText: "Iront à la Corbeille" }).count(), 0);
      await preview(page).locator(".modal-close").click();

      await shiftClock(app, 31 * DAY_MS);
      await openPreview(page);
      const trashSection = preview(page).locator(".preview-unmatched", { hasText: "Iront à la Corbeille" });
      await trashSection.waitFor();
      assert.ok((await trashSection.textContent()).includes("setup.exe"));
      await preview(page).locator(".preview-group", { hasText: "Doublon identique : ira à la Corbeille" }).waitFor();
      await preview(page).locator(".preview-group", { hasText: "Vacances" }).waitFor();
      await preview(page).locator(".preview-group", { hasText: "inconnu.xyz" }).waitFor();
      const kept = preview(page).locator(".preview-unmatched", { hasText: "Dossiers de projet laissés en place" });
      assert.ok((await kept.textContent()).includes("Projet"));
      assert.ok(has(sb.work, "setup.exe") && has(sb.work, "Vacances/a.txt"));
      assert.deepEqual(await trashedNames(app), []);

      await preview(page).locator('[data-action="confirm-preview"]').click();
      await toast(page, "2 fichiers envoyés à la Corbeille Windows (dont 1 doublon identique)").waitFor();
      assert.deepEqual(await trashedNames(app), ["same.jpg", "setup.exe"]);
      assert.equal(fs.readFileSync(path.join(sb.work, "Images/same.jpg"), "utf-8"), "identique");
      assert.equal(fs.readFileSync(path.join(sb.work, "Images/autre.jpg"), "utf-8"), "nouveau");
      assert.equal(fs.readFileSync(path.join(sb.work, "Images/autre-old.jpg"), "utf-8"), "ancien contenu");
      assert.ok(has(sb.work, "Dossiers/Vacances/a.txt"));
      assert.ok(has(sb.work, "Divers/inconnu.xyz"));
      assert.ok(has(sb.work, "Projet/package.json"));
      assert.ok(has(sb.work, "Images"));

      await page.locator('[data-action="journal"]').click();
      const journal = page.locator("#journalModal");
      await journal.locator(".journal-item").first().waitFor();
      const binRow = journal.locator(".journal-item", { hasText: "setup.exe" });
      assert.ok((await binRow.textContent()).includes("Envoyé à la Corbeille Windows"));
      assert.equal(await binRow.locator("button").count(), 0);
      assert.equal(await journal.locator(".journal-item", { hasText: "Vacances" }).locator(".badge").textContent(), "Dossier");
      await journal.locator(".modal-close").click();

      await page.locator('[data-action="restore-instance"]').click();
      await h.confirmDialog(page);
      assert.ok(await h.waitFor(() => has(sb.work, "Vacances/a.txt") && has(sb.work, "inconnu.xyz")));
      assert.match(await toast(page, "Rangement annulé").textContent(), /Corbeille/);
      assert.equal(has(sb.work, "setup.exe"), false);
      assert.equal(has(sb.work, "Dossiers"), false, fs.readdirSync(sb.work).join(" | "));
    });
  } finally {
    sb.cleanup();
  }
});

test("Corbeille tout juste activée : aperçu exigé avant tout rangement, automatique compris", async () => {
  const sb = h.makeSandbox();
  try {
    write(sb.work, "photo.jpg");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="instance-settings"]').click();
      const settings = page.locator("#instanceSettingsModal");
      assert.equal(await settings.locator('input[name="trashEnabled"]').isChecked(), false);
      assert.equal(await settings.locator('input[name="sortFolders"]').isChecked(), false);
      assert.equal(await settings.locator('input[name="catchAll"]').isChecked(), false);
      assert.equal(await settings.locator("#settingsTrashExtensions").inputValue(), ".exe, .msi, .zip, .rar, .7z");
      await settings.locator('input[name="trashEnabled"]').check();
      await settings.locator("#settingsTrashDays").fill("60");
      await settings.locator('button[type="submit"]').click();
      await toast(page, "La Corbeille vient d'être activée").waitFor();
      const saved = h.readData(sb).instances[0];
      assert.equal(saved.needsPreview, true);
      assert.deepEqual(saved.trash, { enabled: true, extensions: [".exe", ".msi", ".zip", ".rar", ".7z"], days: 60 });
      await page.locator(".instance-card__hint").waitFor();

      const direct = await page.evaluate(async () => {
        try {
          return JSON.stringify(await window.electron.organizeInstance(10));
        } catch (error) {
          return error.message;
        }
      });
      assert.match(direct, /aperçu/);
      assert.ok(has(sb.work, "photo.jpg"));

      const sentinel = page.locator('[data-action="toggle-sentinel"]');
      await sentinel.check().catch(() => {});
      await preview(page).locator(".preview-lead").waitFor();
      assert.equal(await sentinel.isChecked(), false);
      assert.equal(h.readData(sb).instances[0].watchMode, false);
      assert.equal(h.readData(sb).instances[0].needsPreview, undefined);
      assert.ok(has(sb.work, "photo.jpg"));
      await preview(page).locator(".modal-close").click();
      assert.equal(await page.locator(".instance-card__hint").count(), 0);

      await page.locator('[data-action="toggle-autoclean"]').check();
      assert.ok(await h.waitFor(() => h.readData(sb).instances[0].autoClean === true));
    });
  } finally {
    sb.cleanup();
  }
});

test("restent sur place : créer une boîte pour l'extension ou l'ajouter à une boîte existante depuis l'aperçu", async () => {
  const sb = h.makeSandbox();
  try {
    write(sb.work, "plan.xyz");
    write(sb.work, "note.abc");
    write(sb.work, "photo.jpg");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await openPreview(page);
      const left = preview(page).locator(".preview-unmatched", { hasText: "Restent sur place" });
      assert.equal(await left.locator(".preview-ext").count(), 2);
      assert.equal(await preview(page).locator(".preview-group", { hasText: "Divers" }).count(), 0);

      await left.locator('[data-action="create-box-for"][data-ext=".xyz"]').click();
      await toast(page, "Boîte « Fichiers XYZ » créée pour .xyz").waitFor();
      await preview(page).locator(".preview-group", { hasText: "Fichiers XYZ" }).waitFor();
      assert.ok(h.readData(sb).folders.some((f) => f.name === "Fichiers XYZ" && f.extensions.includes(".xyz")));

      const row = preview(page).locator(".preview-ext", { hasText: ".abc" });
      await row.locator("select").selectOption({ label: "Images" });
      await row.locator('[data-action="add-to-box"]').click();
      await toast(page, ".abc ajoutée à la boîte « Images »").waitFor();
      assert.ok(h.readData(sb).instances[0].customFolders.find((f) => f.name === "Images").extensions.includes(".abc"));
      assert.equal(await preview(page).locator(".preview-unmatched", { hasText: "Restent sur place" }).count(), 0);

      await preview(page).locator('[data-action="confirm-preview"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Fichiers XYZ/plan.xyz") && has(sb.work, "Images/note.abc")));
    });
  } finally {
    sb.cleanup();
  }
});

test("premier lancement : Bureau et Téléchargements en un clic, aperçu obligatoire avant le premier rangement", async () => {
  const sb = h.makeSandbox();
  try {
    const downloads = path.join(sb.base, "Downloads");
    write(downloads, "photo.jpg");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [] });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(
        ({ app: electronApp }, places) => {
          electronApp.setPath("desktop", places.desktop);
          electronApp.setPath("downloads", places.downloads);
          process.env.PUBLIC = places.publicRoot;
        },
        { desktop: sb.work, downloads, publicRoot: path.join(sb.base, "Public") }
      );
      await page.reload();
      const desktopButton = page.locator('[data-action="add-known-place"][data-place="desktop"]');
      const downloadsButton = page.locator('[data-action="add-known-place"][data-place="downloads"]');
      await desktopButton.waitFor();
      assert.equal((await desktopButton.textContent()).trim(), "Bureau");
      assert.equal((await downloadsButton.textContent()).trim(), "Téléchargements");

      await downloadsButton.click();
      await page.locator(".instance-card").waitFor();
      await page.locator(".instance-card__hint", { hasText: "Aperçu à regarder avant le premier rangement" }).waitFor();
      const added = h.readData(sb).instances[0];
      assert.equal(added.path, downloads);
      assert.equal(added.needsPreview, true);

      const direct = await page.evaluate(async (id) => {
        try {
          return JSON.stringify(await window.electron.organizeInstance(id));
        } catch (error) {
          return error.message;
        }
      }, added.id);
      assert.match(direct, /aperçu/);
      assert.ok(has(downloads, "photo.jpg"));

      await page.locator('[data-action="toggle-autoclean"]').check().catch(() => {});
      await preview(page).locator(".preview-group", { hasText: "photo.jpg" }).waitFor();
      assert.equal(await page.locator('[data-action="toggle-autoclean"]').isChecked(), false);
      assert.ok(has(downloads, "photo.jpg"));
      await preview(page).locator('[data-action="confirm-preview"]').click();
      assert.ok(await h.waitFor(() => has(downloads, "Images/photo.jpg")));
      assert.equal(await page.locator(".instance-card__hint").count(), 0);
    });
  } finally {
    sb.cleanup();
  }
});

test("pause : rangements automatiques suspendus, état visible, reprise qui rattrape les fichiers arrivés", async () => {
  const sb = h.makeSandbox();
  try {
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images], { watchMode: true })] });

    await withApp(sb, async ({ app, page }) => {
      await page.locator(".instance-card").waitFor();
      assert.equal(await page.locator("#pauseBanner").isHidden(), true);
      await page.locator('.quick-actions [data-action="toggle-pause"], [data-action="toggle-pause"]:not(#pauseBanner *)').first().click();
      await page.locator("#pauseBanner", { hasText: "Rangements automatiques en pause jusqu'à" }).waitFor();
      assert.equal(await page.locator("#pauseLabel").textContent(), "Reprendre les rangements automatiques");
      assert.equal((await app.evaluate(() => globalThis.realNow === undefined)), true);
      assert.equal((await page.evaluate(() => window.electron.readPauseState())).paused, true);

      write(sb.work, "photo.jpg");
      await new Promise((resolve) => setTimeout(resolve, 6000));
      assert.ok(has(sb.work, "photo.jpg"));

      write(sb.work, "manuel.jpg");
      await page.locator('[data-action="clean-instance"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Images/manuel.jpg")));
    });

    fs.rmSync(path.join(sb.work, "Images"), { recursive: true, force: true });
    await withApp(sb, async ({ page }) => {
      await page.locator(".instance-card").waitFor();
      assert.equal(await page.locator("#pauseBanner").isHidden(), true);
      await page.evaluate(() => window.electron.setPause(true));
      await page.locator("#pauseBanner").waitFor();
      write(sb.work, "tard.jpg");
      await new Promise((resolve) => setTimeout(resolve, 5000));
      assert.ok(has(sb.work, "tard.jpg"));
      await page.locator('#pauseBanner [data-action="toggle-pause"]').click();
      await page.locator("#pauseBanner").waitFor({ state: "hidden" });
      assert.equal(await page.locator("#pauseLabel").textContent(), "Mettre en pause 1 h les rangements automatiques");
      assert.ok(await h.waitFor(() => has(sb.work, "Images/tard.jpg")));
    });
  } finally {
    sb.cleanup();
  }
});

test("gros volume : progression affichée, arrêt possible, le reste ne bouge pas", async () => {
  const sb = h.makeSandbox();
  try {
    const total = 6000;
    for (let i = 0; i < total; i++) fs.writeFileSync(path.join(sb.work, `f${i}.jpg`), "");
    const images = h.folder(1, "Images", [".jpg"]);
    h.seed(sb, { folders: [images], instances: [h.instance(10, sb.work, [images])] });

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="clean-instance"]').click();
      const block = page.locator(".instance-card__progress");
      await block.waitFor({ state: "visible" });
      assert.equal(await block.locator("progress").getAttribute("aria-label"), "Progression du rangement");
      assert.match(await block.locator(".instance-card__progress-text").textContent(), /\d+ \/ 6000 éléments examinés/);
      await block.locator('[data-action="stop-clean"]').click();
      await toast(page, "Rangement arrêté : le reste n'a pas bougé.").waitFor();
      const moved = fs.readdirSync(path.join(sb.work, "Images")).length;
      const left = fs.readdirSync(sb.work).filter((name) => name.endsWith(".jpg")).length;
      assert.ok(moved > 0 && moved < total, `déplacés : ${moved}`);
      assert.equal(moved + left, total);
      await page.locator(".instance-card__progress").waitFor({ state: "hidden" });

      await page.locator('[data-action="clean-instance"]').click();
      assert.ok(
        await h.waitFor(() => fs.readdirSync(sb.work).filter((name) => name.endsWith(".jpg")).length === 0, 60000)
      );
      await toast(page, "Rangement terminé").last().waitFor();
    });
  } finally {
    sb.cleanup();
  }
});

test("Bureau public : exclusions et délai respectés aussi pour les raccourcis communs", async () => {
  const sb = h.makeSandbox();
  try {
    const publicDesktop = path.join(sb.base, "Public", "Desktop");
    write(publicDesktop, "Jeu.lnk", "L");
    write(publicDesktop, "Garde.lnk", "L");
    const programs = h.folder(1, "Programmes", [".lnk"]);
    h.seed(sb, {
      folders: [programs],
      instances: [
        h.instance(2, sb.work, [programs], {
          includePublicDesktop: true,
          exclusions: ["garde.lnk"],
          minAgeMs: HOUR_MS,
        }),
      ],
    });

    await withApp(sb, async ({ app, page }) => {
      await app.evaluate(
        ({ app: electronApp }, places) => {
          electronApp.setPath("desktop", places.desktop);
          process.env.PUBLIC = places.publicRoot;
        },
        { desktop: sb.work, publicRoot: path.join(sb.base, "Public") }
      );
      await page.reload();
      await page.locator(".instance-card").waitFor();

      await openPreview(page);
      await preview(page).locator(".preview-unmatched", { hasText: "Attendent encore" }).waitFor();
      assert.equal(await preview(page).locator(".preview-group").count(), 0);
      await preview(page).locator(".modal-close").click();

      await shiftClock(app, 2 * HOUR_MS);
      await page.locator('[data-action="clean-instance"]').click();
      assert.ok(await h.waitFor(() => has(sb.work, "Programmes/Jeu.lnk")));
      await toast(page, "Rangement terminé").waitFor();
      assert.ok(has(publicDesktop, "Garde.lnk"));
      assert.equal(has(sb.work, "Programmes/Garde.lnk"), false);
    });
  } finally {
    sb.cleanup();
  }
});
