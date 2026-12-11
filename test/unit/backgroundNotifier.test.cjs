const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createBackgroundNotifier,
  describeBackgroundRuns,
} = require("../../src/main/backgroundNotifier.cjs");

test("notification d'arrière-plan : texte court, singulier, pluriel, plusieurs emplacements", () => {
  assert.deepEqual(describeBackgroundRuns(new Map([["C:\\Users\\moi\\Downloads", 1]])), {
    title: "Rangement automatique",
    body: "1 fichier rangé dans Downloads",
  });
  assert.equal(
    describeBackgroundRuns(new Map([["C:\\Users\\moi\\Downloads", 12]])).body,
    "12 fichiers rangés dans Downloads"
  );
  assert.equal(
    describeBackgroundRuns(new Map([["C:\\a", 2], ["C:\\b", 3]])).body,
    "5 fichiers rangés dans 2 emplacements"
  );
});

test("notification d'arrière-plan : une seule notification par fenêtre, pas une par fichier", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const shown = [];
  const notify = createBackgroundNotifier((message) => shown.push(message), 1000);

  notify("C:\\a", 1);
  t.mock.timers.tick(600);
  notify("C:\\a", 1);
  notify("C:\\b", 4);
  notify("C:\\b", 0);
  assert.equal(shown.length, 0);

  t.mock.timers.tick(400);
  assert.deepEqual(shown.map((message) => message.body), ["6 fichiers rangés dans 2 emplacements"]);

  t.mock.timers.tick(5000);
  assert.equal(shown.length, 1);

  notify("C:\\a", 2);
  t.mock.timers.tick(1000);
  assert.equal(shown.at(-1).body, "2 fichiers rangés dans a");
  assert.equal(shown.length, 2);
});

test("notification d'arrière-plan : fichiers impossibles à déplacer annoncés, même sans fichier rangé", (t) => {
  assert.equal(
    describeBackgroundRuns(new Map([["C:\\Users\\moi\\Desktop", 3]]), 2).body,
    "3 fichiers rangés, 2 fichiers impossibles à déplacer dans Desktop. Clique sur Ranger dans FileOrganizer pour voir pourquoi."
  );

  t.mock.timers.enable({ apis: ["setTimeout"] });
  const shown = [];
  const notify = createBackgroundNotifier((message) => shown.push(message), 1000);
  notify("C:\\Users\\moi\\Desktop", 0, 1);
  notify("C:\\Users\\moi\\Desktop", 0, 0);
  t.mock.timers.tick(1000);
  assert.deepEqual(shown.map((message) => message.body), [
    "1 fichier impossible à déplacer dans Desktop. Clique sur Ranger dans FileOrganizer pour voir pourquoi.",
  ]);

  notify("C:\\a", 1);
  t.mock.timers.tick(1000);
  assert.equal(shown.at(-1).body, "1 fichier rangé dans a");
});
