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

async function resize(app, page, width, height) {
  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.unmaximize();
      win.setContentSize(size.width, size.height);
    },
    { width, height }
  );
  assert.ok(await h.waitFor(() => page.evaluate((w) => window.innerWidth === w, width), 5000, 100), `largeur ${width}`);
}

function actionsUnderToasts(page) {
  return page.evaluate(() => {
    const covered = new Set();
    for (const toast of document.querySelectorAll(".notification")) {
      const box = toast.getBoundingClientRect();
      for (let x = box.left + 2; x < box.right; x += 12) {
        for (let y = box.top + 2; y < box.bottom; y += 8) {
          for (const element of document.elementsFromPoint(x, y)) {
            const control = element.closest("button, input, summary, label");
            if (control && !control.closest(".notification-stack")) {
              covered.add(control.textContent.trim().slice(0, 40) || control.getAttribute("aria-label"));
            }
          }
        }
      }
    }
    return [...covered];
  });
}

test("extensions à tiret ou underscore, note sur .ts, Échap dans les filtres, refus côté main", async () => {
  const sb = h.makeSandbox();
  try {
    h.seed(sb, { folders: [h.folder(1, "Images", [".jpg"])], instances: [] });

    await withApp(sb, async ({ page }) => {
      const boxSearch = page.locator("#folderSearch");
      await boxSearch.fill("zzz");
      assert.equal(await page.locator(".folder-card[data-id]").count(), 0);
      await boxSearch.press("Escape");
      assert.equal(await boxSearch.inputValue(), "");
      assert.equal(await page.locator(".folder-card[data-id]").count(), 1);

      await page.locator('[data-action="new-folder"]').click();
      const filter = page.locator("#extensionSearch");

      await filter.fill("ts");
      const ts = page.locator('.extension-checkbox[data-extension=".ts"]');
      assert.match(await ts.getAttribute("title"), /MPEG-TS/);
      assert.match(await ts.textContent(), /TypeScript/);

      await filter.fill("dvr");
      await page.locator('#commonExtensions input[value=".dvr-ms"]').check();

      await filter.fill("x_t");
      assert.equal(await page.locator('.extension-checkbox[data-extension=".x_t"]').isVisible(), true);

      await filter.press("Escape");
      assert.equal(await filter.inputValue(), "");
      assert.equal(await page.locator("#folderModal[open]").count(), 1);
      assert.equal(await page.locator("#commonExtensions .extension-category:not([hidden])").count(), 17);

      await filter.press("Escape");
      await page.locator("#folderModal:not([open])").waitFor({ state: "attached" });

      await page.locator('[data-action="new-folder"]').click();
      await filter.fill("dvr");
      await page.locator('#commonExtensions input[value=".dvr-ms"]').check();
      await filter.fill("my_ext-1");
      assert.match(await page.locator("#addTypedExtension").textContent(), /\.my_ext-1/);
      await page.locator("#addTypedExtension").click();
      await page.locator('#folderForm input[name="folderName"]').fill("Divers");

      const custom = page.locator("#folderCustomExtensions");
      await custom.fill(".my_ext-1, ../etc");
      await page.locator('#folderModal button[type="submit"]').click();
      await page.locator("#folderModal .dialog-message--error", { hasText: "Extension invalide" }).waitFor();

      await custom.fill(".my_ext-1, appref-ms");
      await page.locator('#folderModal button[type="submit"]').click();
      await page.locator("#folderModal:not([open])").waitFor({ state: "attached" });

      const saved = h.readData(sb).folders.find((folder) => folder.name === "Divers");
      assert.deepEqual([...saved.extensions].sort(), [".appref-ms", ".dvr-ms", ".my_ext-1"]);

      const refusal = await page.evaluate(async () => {
        try {
          await window.electron.saveAppData({
            folders: [{ id: 99, name: "Piège", extensions: ["..\\\\..\\\\x"] }],
            instances: [],
          });
          return "accepté";
        } catch (error) {
          return error.message;
        }
      });
      assert.match(refusal, /Données invalides/);
      assert.equal(h.readData(sb).folders.some((folder) => folder.id === 99), false);
    });
  } finally {
    sb.cleanup();
  }
});

test("fichier .dvr-ms rangé dans sa boîte", async () => {
  const sb = h.makeSandbox();
  try {
    const boxes = [h.folder(1, "Enregistrements", [".dvr-ms"])];
    h.seed(sb, { folders: boxes, instances: [h.instance(10, sb.work, boxes)] });
    fs.writeFileSync(path.join(sb.work, "emission.dvr-ms"), "x");

    await withApp(sb, async ({ page }) => {
      await page.locator('[data-action="clean-instance"]').click();
      await page.locator(".notification--success", { hasText: "1 fichier rangé" }).waitFor();
      assert.equal(fs.existsSync(path.join(sb.work, "Enregistrements", "emission.dvr-ms")), true);
    });
  } finally {
    sb.cleanup();
  }
});

test("à toutes largeurs : outils d'emplacement groupés sur une ligne, aucun toast sur une action", async () => {
  const sb = h.makeSandbox();
  try {
    const boxes = [h.folder(1, "Images", [".jpg"])];
    const deep = path.join(sb.base, "Un dossier avec un nom vraiment long pour forcer le retour", "Téléchargements");
    fs.mkdirSync(deep, { recursive: true });
    h.seed(sb, {
      folders: boxes,
      instances: [h.instance(10, sb.work, boxes), h.instance(11, deep, boxes)],
    });

    await withApp(sb, async ({ app, page }) => {
      for (const [width, height] of [[1400, 850], [1000, 700], [700, 600]]) {
        await resize(app, page, width, height);

        for (const card of await page.locator(".instance-card").all()) {
          const tops = await card
            .locator(".instance-card__tools .btn")
            .evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
          assert.equal(tops.length, 5);
          assert.equal(new Set(tops).size, 1, `outils sur une ligne à ${width}px`);
        }
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        assert.equal(overflow, false, `pas de débordement horizontal à ${width}px`);

        await page.locator('[data-action="clean-instance"]').first().click();
        await page.locator(".notification").first().waitFor();
        await page.locator('[data-action="clean-instance"]').nth(1).click();
        await page.locator(".notification").nth(1).waitFor();
        await page.waitForTimeout(500);
        assert.deepEqual(await actionsUnderToasts(page), [], `toast sur une action à ${width}x${height}`);

        while (await page.locator(".notification__close").count()) {
          await page.locator(".notification__close").first().click();
          await page.waitForTimeout(250);
        }
        await page.locator(".notification").first().waitFor({ state: "detached" });
        assert.ok(
          await h.waitFor(
            () => page.evaluate(() => getComputedStyle(document.querySelector(".container")).paddingBottom === "0px"),
            5000,
            100
          ),
          "espace réservé rendu"
        );
      }
    });
  } finally {
    sb.cleanup();
  }
});

test("au plus deux toasts visibles, erreur gardée en priorité", async () => {
  const sb = h.makeSandbox();
  try {
    const boxes = [h.folder(1, "Images", [".jpg"])];
    const missing = path.join(sb.base, "Disparu");
    fs.mkdirSync(missing, { recursive: true });
    h.seed(sb, {
      folders: boxes,
      instances: [h.instance(10, missing, boxes), h.instance(11, sb.work, boxes)],
    });

    await withApp(sb, async ({ page }) => {
      fs.rmSync(missing, { recursive: true, force: true });
      await page.locator('[data-action="clean-instance"]').first().click();
      await page.locator(".notification--error").waitFor();
      for (let i = 0; i < 3; i++) {
        await page.locator('[data-action="clean-instance"]').nth(1).click();
        await page.waitForTimeout(300);
      }
      assert.ok(await h.waitFor(() => page.locator(".notification").count().then((n) => n === 2), 5000, 100));
      assert.equal(await page.locator(".notification--error").count(), 1);
    });
  } finally {
    sb.cleanup();
  }
});
