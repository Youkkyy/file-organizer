const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const h = require("./helpers.cjs");
const { SHORTCUT_FIXTURES, makeShortcuts } = require("../fixtures/windowsFiles.cjs");

const programs = h.folder(1, "Programmes", [".lnk", ".exe"]);
const SWITCH = '[data-action="toggle-public-desktop"]';

function publicDesktopOf(sandbox) {
  const dir = path.join(sandbox.base, "Public", "Desktop");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

async function withDesktops(sandbox, run) {
  const session = await h.launch(sandbox);
  try {
    await session.app.evaluate(
      ({ app: electronApp }, places) => {
        electronApp.setPath("desktop", places.desktop);
        process.env.PUBLIC = places.publicRoot;
      },
      { desktop: sandbox.work, publicRoot: path.join(sandbox.base, "Public") }
    );
    await session.page.reload();
    await session.page.locator(".instance-card").first().waitFor();
    await run(session);
    assert.deepEqual(session.consoleErrors, []);
  } finally {
    await h.quit(session.app);
  }
}

test("Bureau public : option absente hors Bureau, inactive par défaut, puis rangement combiné, aperçu et annulation", async () => {
  const sb = h.makeSandbox();
  try {
    const publicDesktop = publicDesktopOf(sb);
    const other = path.join(sb.base, "other");
    fs.mkdirSync(other);
    makeShortcuts(publicDesktop);
    fs.writeFileSync(path.join(sb.work, "Jeu.lnk"), "L");
    h.seed(sb, {
      folders: [programs],
      instances: [h.instance(2, sb.work, [programs]), h.instance(3, other, [programs])],
    });

    await withDesktops(sb, async ({ page }) => {
      const desktopCard = page.locator('.instance-card[data-id="2"]');
      assert.equal(await page.locator(SWITCH).count(), 1);
      assert.equal(await page.locator(`.instance-card[data-id="3"] ${SWITCH}`).count(), 0);
      const toggle = desktopCard.locator(SWITCH);
      assert.equal(await toggle.isChecked(), false);
      assert.match(
        await desktopCard.locator(".instance-card__toggle-help").textContent(),
        /Retire ces raccourcis du Bureau de tous les comptes du PC/
      );
      assert.match(await desktopCard.locator("label", { has: page.locator(SWITCH) }).getAttribute("title"), /tous les comptes/);

      await desktopCard.locator('[data-action="clean-instance"]').click();
      const offToast = page.locator(".notification__message", { hasText: "Rangement terminé : 1 fichier rangé" });
      await offToast.waitFor();
      assert.match(await offToast.textContent(), /active « Ranger aussi les raccourcis communs \(Bureau public\) »/);
      assert.equal(fs.readdirSync(publicDesktop).length, SHORTCUT_FIXTURES.length + 1);

      await toggle.check();
      await page.locator(".notification__message", { hasText: "seront rangés avec ce Bureau" }).waitFor();
      assert.equal(h.readData(sb).instances[0].includePublicDesktop, true);
      assert.equal(h.readData(sb).instances[1].includePublicDesktop, undefined);

      await desktopCard.locator('[data-action="preview-instance"]').click();
      const preview = page.locator("#previewModal");
      await preview.locator(".preview-group", { hasText: "Programmes" }).waitFor();
      assert.equal(await preview.locator(".preview-group .counter").textContent(), String(SHORTCUT_FIXTURES.length));
      assert.equal(await preview.locator(".preview-notes").count(), 0);
      assert.equal(fs.readdirSync(publicDesktop).length, SHORTCUT_FIXTURES.length + 1);
      await preview.locator('[data-action="confirm-preview"]').click();

      const onToast = page.locator(".notification__message", {
        hasText: `Rangement terminé : ${SHORTCUT_FIXTURES.length} fichiers rangés`,
      });
      await onToast.waitFor();
      assert.doesNotMatch(await onToast.textContent(), /Bureau public/);
      assert.deepEqual(fs.readdirSync(publicDesktop), ["Cible dossier"]);
      assert.deepEqual(
        fs.readdirSync(path.join(sb.work, "Programmes")).sort(),
        [...SHORTCUT_FIXTURES, "Jeu.lnk"].sort()
      );

      await desktopCard.locator('[data-action="restore-instance"]').click();
      await h.confirmDialog(page);
      await page
        .locator(".notification__message", { hasText: `${SHORTCUT_FIXTURES.length} fichiers remis` })
        .waitFor();
      assert.deepEqual(fs.readdirSync(publicDesktop).sort(), [...SHORTCUT_FIXTURES, "Cible dossier"].sort());
      assert.deepEqual(fs.readdirSync(path.join(sb.work, "Programmes")), ["Jeu.lnk"]);
    });
  } finally {
    sb.cleanup();
  }
});

test("Bureau public : refus Windows annoncé avec sa raison, fichier laissé en place", async () => {
  const sb = h.makeSandbox();
  const user = os.userInfo().username;
  const publicDesktop = publicDesktopOf(sb);
  const denied = path.join(publicDesktop, "Protege.lnk");
  let aclSet = false;
  try {
    fs.writeFileSync(denied, "L");
    fs.writeFileSync(path.join(sb.work, "Jeu.lnk"), "L");
    h.seed(sb, {
      folders: [programs],
      instances: [h.instance(2, sb.work, [programs], { includePublicDesktop: true })],
    });
    execFileSync("icacls", [denied, "/deny", `${user}:(DE)`]);
    execFileSync("icacls", [publicDesktop, "/deny", `${user}:(DC)`]);
    aclSet = true;

    await withDesktops(sb, async ({ page }) => {
      assert.equal(await page.locator(SWITCH).isChecked(), true);
      await page.locator('[data-action="clean-instance"]').click();
      const toast = page.locator(".notification--error .notification__message", { hasText: "Protege.lnk" });
      await toast.waitFor();
      const text = await toast.textContent();
      assert.match(text, /1 fichier rangé\./);
      assert.match(text, /Protege\.lnk : accès refusé, ce fichier est protégé ou réservé à l'administrateur du PC/);
      assert.ok(fs.existsSync(denied));
      assert.ok(fs.existsSync(path.join(sb.work, "Programmes", "Jeu.lnk")));
    });
  } finally {
    if (aclSet) {
      execFileSync("icacls", [publicDesktop, "/remove:d", user]);
      execFileSync("icacls", [denied, "/remove:d", user]);
    }
    sb.cleanup();
  }
});

test("Bureau public : Sentinelle surveille aussi le Bureau public", async () => {
  const sb = h.makeSandbox();
  try {
    const publicDesktop = publicDesktopOf(sb);
    h.seed(sb, {
      folders: [programs],
      instances: [h.instance(2, sb.work, [programs], { includePublicDesktop: true, watchMode: true })],
    });

    await withDesktops(sb, async ({ page }) => {
      await new Promise((resolve) => setTimeout(resolve, 6500));
      fs.writeFileSync(path.join(publicDesktop, "Installe.lnk.tmp"), "L");
      fs.renameSync(path.join(publicDesktop, "Installe.lnk.tmp"), path.join(publicDesktop, "Installe.lnk"));
      assert.ok(
        await h.waitFor(() => fs.existsSync(path.join(sb.work, "Programmes", "Installe.lnk")), 20000),
        "raccourci du Bureau public rangé par la Sentinelle"
      );
      await page.locator(".instance-card__last-run", { hasText: "1 fichier" }).waitFor();
      assert.deepEqual(fs.readdirSync(publicDesktop), []);
    });
  } finally {
    sb.cleanup();
  }
});

test("Bureau public déjà emplacement ou option posée ailleurs : pas de double traitement, valeur invalide refusée", async () => {
  const sb = h.makeSandbox();
  try {
    const publicDesktop = publicDesktopOf(sb);
    const other = path.join(sb.base, "other");
    fs.mkdirSync(other);
    fs.writeFileSync(path.join(publicDesktop, "Commun.lnk"), "L");
    fs.writeFileSync(path.join(sb.work, "Jeu.lnk"), "L");
    fs.writeFileSync(path.join(other, "Autre.lnk"), "L");
    h.seed(sb, {
      folders: [programs],
      instances: [
        h.instance(2, sb.work, [programs], { includePublicDesktop: true }),
        h.instance(3, publicDesktop, [programs]),
        h.instance(4, other, [programs], { includePublicDesktop: true }),
      ],
    });

    await withDesktops(sb, async ({ page }) => {
      const toggle = page.locator(`.instance-card[data-id="2"] ${SWITCH}`);
      assert.equal(await page.locator(SWITCH).count(), 1);
      assert.equal(await toggle.isDisabled(), true);
      assert.equal(await toggle.isChecked(), false);
      assert.match(
        await page.locator('.instance-card[data-id="2"] .instance-card__toggle-help').textContent(),
        /déjà dans ta liste d'emplacements/
      );

      for (const id of [2, 4]) {
        await page.locator(`.instance-card[data-id="${id}"] [data-action="clean-instance"]`).click();
        await page.locator(`.instance-card[data-id="${id}"] .instance-card__last-run`).waitFor();
      }
      assert.ok(fs.existsSync(path.join(sb.work, "Programmes", "Jeu.lnk")));
      assert.ok(fs.existsSync(path.join(other, "Programmes", "Autre.lnk")));
      assert.deepEqual(fs.readdirSync(publicDesktop), ["Commun.lnk"]);
      assert.equal((await page.locator(".notification__message").allTextContents()).join(" ").includes("Bureau public"), false);

      const rejected = await page.evaluate(async () => {
        const data = await window.electron.readAppData();
        data.instances[0].includePublicDesktop = "oui";
        return window.electron.saveAppData(data).then(
          () => "accepté",
          (error) => error.message
        );
      });
      assert.match(rejected, /Données invalides/);
    });
  } finally {
    sb.cleanup();
  }
});
