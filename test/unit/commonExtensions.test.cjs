const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { pathToFileURL } = require("url");

const MODULE_URL = pathToFileURL(path.join(__dirname, "..", "..", "src", "renderer", "js", "commonExtensions.js")).href;

test("extensions courantes : format valide, minuscules, aucun doublon entre catégories", async () => {
  const { commonExtensions, EXTENSION_FORMAT, extensionNotes } = await import(MODULE_URL);
  const mainFormat = require("../../src/main/pathUtils.cjs").EXTENSION_FORMAT;
  assert.equal(String(EXTENSION_FORMAT), String(mainFormat));
  const seen = new Map();
  for (const [category, data] of Object.entries(commonExtensions)) {
    assert.equal(data.name, category);
    for (const ext of data.extensions) {
      assert.match(ext, EXTENSION_FORMAT, `${ext} (${category})`);
      assert.equal(seen.has(ext), false, `${ext} dans ${category} et ${seen.get(ext)}`);
      seen.set(ext, category);
    }
  }
  for (const ext of [".tif", ".mpg", ".yml", ".avif", ".md", ".jfif", ".m4b", ".tsx", ".apk", ".eml", ".stl", ".url"]) {
    assert.ok(seen.has(ext), `${ext} manquante`);
  }
  for (const fake of [".fcpx", ".dotlottie", ".xt"]) {
    assert.equal(seen.has(fake), false, `${fake} n'existe pas`);
  }
  assert.equal(seen.get(".dvr-ms"), "Vidéo");
  assert.equal(seen.get(".appref-ms"), "Raccourcis et liens");
  assert.equal(seen.get(".x_t"), "3D et plans");
  assert.equal(seen.get(".x_b"), "3D et plans");
  assert.equal(seen.get(".ts"), "Code");
  for (const noted of Object.keys(extensionNotes)) assert.ok(seen.has(noted), noted);
});

test("format d'extension : tiret et underscore admis, rien qui ressemble à un chemin", async () => {
  const { EXTENSION_FORMAT } = await import(MODULE_URL);
  const { isValidExtensionList } = require("../../src/main/pathUtils.cjs");
  for (const ok of [".a", ".7z", ".dvr-ms", ".x_t", ".code-workspace", `.${"a".repeat(24)}`]) {
    assert.match(ok, EXTENSION_FORMAT);
    assert.equal(isValidExtensionList([ok]), true, ok);
  }
  const refused = [
    "", ".", "pdf", "..", "..pdf", ".a/b", ".a\\b", ".a b", ".-a", "._a", ".PDF", ".é", ".a.b", ".a:b",
    `.${"a".repeat(25)}`,
  ];
  for (const bad of refused) {
    assert.doesNotMatch(bad, EXTENSION_FORMAT);
    assert.equal(isValidExtensionList([bad]), false, bad);
  }
  assert.equal(isValidExtensionList(undefined), true);
  assert.equal(isValidExtensionList(".pdf"), false);
  assert.equal(isValidExtensionList([".pdf", 3]), false);
});

test("boîtes classiques : noms uniques, extensions connues, aucune extension partagée", async () => {
  const { commonExtensions, starterBoxes } = await import(MODULE_URL);
  const known = new Set(Object.values(commonExtensions).flatMap((data) => data.extensions));
  const used = new Set();
  assert.equal(new Set(starterBoxes.map((box) => box.name)).size, starterBoxes.length);
  for (const box of starterBoxes) {
    assert.ok(box.extensions.length > 0, box.name);
    for (const ext of box.extensions) {
      assert.ok(known.has(ext), `${ext} inconnue (${box.name})`);
      assert.equal(used.has(ext), false, `${ext} partagée (${box.name})`);
      used.add(ext);
    }
  }
});
