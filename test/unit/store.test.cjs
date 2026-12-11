const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");

const tempAppData = fs.mkdtempSync(path.join(os.tmpdir(), "fo-store-"));
const originalAppData = process.env.APPDATA;
const originalHome = process.env.HOME;
process.env.APPDATA = tempAppData;
process.env.HOME = tempAppData;

const store = require("../../src/main/store.cjs");
const { getAppDataPath } = require("../../src/main/pathUtils.cjs");

const dataDir = getAppDataPath();

before(() => {
  fs.mkdirSync(dataDir, { recursive: true });
});

after(() => {
  process.env.APPDATA = originalAppData;
  process.env.HOME = originalHome;
  fs.rmSync(tempAppData, { recursive: true, force: true });
});

test("fichier absent renvoie valeurs par défaut", async () => {
  assert.deepEqual(await store.readAppData(), { folders: [], instances: [] });
  assert.deepEqual(await store.readHistory(), {});
});

test("écritures concurrentes : dernier état gagne, JSON valide, pas de .tmp", async () => {
  await Promise.all(
    Array.from({ length: 20 }, (_, i) => store.saveAppData({ folders: [{ id: i }], instances: [] }))
  );
  const data = await store.readAppData();
  assert.deepEqual(data.folders, [{ id: 19 }]);
  assert.equal(fs.existsSync(path.join(dataDir, "appData.json.tmp")), false);
});

test("JSON corrompu mis de côté et récupéré", async () => {
  fs.writeFileSync(path.join(dataDir, "appData.json"), "{ cassé");
  const data = await store.readAppData();
  assert.deepEqual(data.folders, []);
  const recoveredFrom = store.takeRecoveredFrom();
  assert.ok(recoveredFrom);
  assert.equal(store.takeRecoveredFrom(), null);
  assert.equal(fs.readFileSync(recoveredFrom, "utf-8"), "{ cassé");
});

test("historique : run vide ne remplace pas, clear par instance et global", async () => {
  const move = [{ source: "a", destination: "b" }];
  await Promise.all([store.recordMovements(1, move), store.recordMovements(2, move)]);
  await store.recordMovements(1, []);

  let history = await store.readHistory();
  assert.deepEqual(Object.keys(history).sort(), ["1", "2"]);
  assert.equal(history[1].runs.length, 1);
  assert.deepEqual(history[1].runs[0].movements, move);

  await store.clearHistory(1);
  history = await store.readHistory();
  assert.deepEqual(Object.keys(history), ["2"]);

  await store.clearHistory();
  assert.deepEqual(await store.readHistory(), {});
});

test("historique multi-rangements : empilé, annulé du plus récent au plus ancien, plafonné", async () => {
  const first = [{ source: "a", destination: "b" }];
  const second = [{ source: "c", destination: "d" }, { source: "e", destination: "f" }];
  await store.recordMovements(7, first);
  await store.recordMovements(7, second);
  assert.deepEqual((await store.readRuns(7)).map((run) => run.movements), [first, second]);

  await store.replaceLastRun(7, [second[1]]);
  assert.deepEqual((await store.readRuns(7)).map((run) => run.movements), [first, [second[1]]]);

  await store.replaceLastRun(7, []);
  assert.deepEqual((await store.readRuns(7)).map((run) => run.movements), [first]);

  await store.replaceLastRun(7, []);
  assert.deepEqual(await store.readRuns(7), []);
  assert.equal((await store.readHistory())[7], undefined);

  for (let i = 0; i < 25; i++) await store.recordMovements(8, [{ source: `s${i}`, destination: `d${i}` }]);
  const runs = await store.readRuns(8);
  assert.equal(runs.length, 20);
  assert.equal(runs.at(-1).movements[0].source, "s24");
  await store.clearHistory();
});

test("historique : dernier rangement recopié à l'ancien emplacement pour une version antérieure", async () => {
  const first = [{ source: "a", destination: "b" }];
  const second = [{ source: "c", destination: "d" }];
  await store.recordMovements(9, first);
  await store.recordMovements(9, second);
  let entry = (await store.readHistory())[9];
  assert.deepEqual(entry.movements, second);
  assert.equal(entry.timestamp, entry.runs.at(-1).timestamp);
  assert.equal(entry.runs.length, 2);

  await store.replaceLastRun(9, []);
  entry = (await store.readHistory())[9];
  assert.deepEqual(entry.movements, first);
  await store.clearHistory();
});

test("historique abîmé ou inattendu : lecture sans plantage, entrées valides conservées", async () => {
  const good = { source: "a", destination: "b" };
  const damaged = {
    1: { runs: "pas une liste", movements: [good] },
    2: { runs: [null, { movements: "non" }, { timestamp: 5, movements: [good, null, { source: 1 }] }] },
    3: "texte",
    4: { runs: [{ timestamp: "t", movements: [] }] },
    5: [],
  };
  fs.writeFileSync(path.join(dataDir, "fileHistory.json"), JSON.stringify(damaged));
  assert.deepEqual((await store.readRuns(1)).map((run) => run.movements), [[good]]);
  assert.deepEqual((await store.readRuns(2)).map((run) => run.movements), [[good]]);
  assert.deepEqual(await store.readRuns(3), []);
  assert.deepEqual(await store.readRuns(4), []);
  assert.deepEqual(await store.readRuns(5), []);
  assert.deepEqual(await store.readRuns(6), []);

  await store.recordMovements(2, [good]);
  assert.equal((await store.readRuns(2)).length, 2);
  await store.clearHistory();
});

test("historique ancien format (un seul rangement) toujours lisible", async () => {
  const legacy = { 5: { timestamp: "2025-01-01T00:00:00.000Z", movements: [{ source: "a", destination: "b" }] } };
  fs.writeFileSync(path.join(dataDir, "fileHistory.json"), JSON.stringify(legacy));
  const runs = await store.readRuns(5);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].timestamp, "2025-01-01T00:00:00.000Z");
  await store.clearHistory();
});

test("journal : retrait d'un seul mouvement, rangement vidé supprimé, autres rangements intacts", async () => {
  await store.clearHistory();
  const a = { source: "a", destination: "box/a" };
  const b = { source: "b", destination: "box/b" };
  const c = { source: "c", destination: "box/c" };
  await store.recordMovements(7, [a, b]);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await store.recordMovements(7, [c]);
  const [first, second] = await store.readRuns(7);
  assert.notEqual(first.timestamp, second.timestamp);

  await store.removeMovement(7, first.timestamp, (m) => m.source === "a");
  assert.deepEqual((await store.readRuns(7)).map((run) => run.movements), [[b], [c]]);

  await store.removeMovement(7, "inconnu", () => true);
  assert.equal((await store.readRuns(7)).length, 2);

  await store.removeMovement(7, second.timestamp, (m) => m.source === "c");
  assert.deepEqual((await store.readRuns(7)).map((run) => run.movements), [[b]]);
  await store.clearHistory();
});
