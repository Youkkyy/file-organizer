const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  organizeFiles,
  restoreMovements,
  matchesExclusion,
  toSortRules,
} = require("../../src/main/fileOperations.cjs");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

let dir;
let other;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fo-rules-"));
  other = fs.mkdtempSync(path.join(os.tmpdir(), "fo-rules-dest-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(other, { recursive: true, force: true });
});

function write(rel, content = rel, base = dir) {
  fs.mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
  fs.writeFileSync(path.join(base, rel), content);
}

function has(rel, base = dir) {
  return fs.existsSync(path.join(base, rel));
}

function fakeTrash() {
  const trashed = [];
  return {
    trashed,
    trashItem: async (target) => {
      trashed.push(path.basename(target));
      fs.rmSync(target);
    },
  };
}

const images = { name: "Images", extensions: [".jpg"], keywords: [], organizeByDate: false };

test("délai : fichier trop récent attend, aperçu l'annonce, rangé une fois le délai passé", async () => {
  write("photo.jpg");

  const preview = await organizeFiles({ sourcePath: dir, folders: [images], minAgeMs: HOUR_MS, dryRun: true });
  assert.equal(preview.result.plan.length, 0);
  assert.equal(preview.result.waiting.length, 1);
  assert.equal(preview.result.waiting[0].file, "photo.jpg");
  assert.ok(preview.result.waiting[0].remainingMs > 0 && preview.result.waiting[0].remainingMs <= HOUR_MS + 1000);

  const early = await organizeFiles({ sourcePath: dir, folders: [images], minAgeMs: HOUR_MS });
  assert.equal(early.result.processedFiles, 0);
  assert.equal(early.result.waiting.length, 1);
  assert.ok(has("photo.jpg"));

  const late = await organizeFiles({
    sourcePath: dir,
    folders: [images],
    minAgeMs: HOUR_MS,
    now: Date.now() + 2 * HOUR_MS,
  });
  assert.equal(late.result.processedFiles, 1);
  assert.equal(late.result.waiting.length, 0);
  assert.ok(has("Images/photo.jpg"));
});

test("délai : date de modification ancienne ne suffit pas, c'est l'arrivée qui compte", async () => {
  write("vieux.jpg");
  const longAgo = new Date(Date.now() - 30 * DAY_MS);
  fs.utimesSync(path.join(dir, "vieux.jpg"), longAgo, longAgo);

  const response = await organizeFiles({ sourcePath: dir, folders: [images], minAgeMs: DAY_MS });
  assert.equal(response.result.waiting.length, 1);
  assert.ok(has("vieux.jpg"));
});

test("exclusions : nom exact insensible à la casse, étoile, aucun caractère de regex interprété", async () => {
  assert.equal(matchesExclusion("Photo.JPG", ["photo.jpg"]), true);
  assert.equal(matchesExclusion("photo.jpg", ["photo"]), false);
  assert.equal(matchesExclusion("film.torrent", ["*.torrent"]), true);
  assert.equal(matchesExclusion("brouillon-v2.docx", ["brouillon*"]), true);
  assert.equal(matchesExclusion("a-b-c.txt", ["a*c.txt"]), true);
  assert.equal(matchesExclusion("ab.txt", ["ab*ab.txt"]), false);
  assert.equal(matchesExclusion("axb.txt", ["a.b.txt"]), false);
  assert.equal(matchesExclusion("a(b).txt", ["a(b).txt"]), true);
  assert.equal(matchesExclusion("abc", [".*"]), false);

  write("garde.jpg");
  write("range.jpg");
  write("x.torrent");
  const rules = [{ ...images, extensions: [".jpg", ".torrent"] }];
  const exclusions = ["GARDE.jpg", "*.torrent"];

  const preview = await organizeFiles({ sourcePath: dir, folders: rules, exclusions, dryRun: true });
  assert.deepEqual(preview.result.excluded.sort(), ["garde.jpg", "x.torrent"]);
  assert.deepEqual(preview.result.plan.map((p) => p.file), ["range.jpg"]);

  const response = await organizeFiles({ sourcePath: dir, folders: rules, exclusions });
  assert.equal(response.result.processedFiles, 1);
  assert.ok(has("garde.jpg") && has("x.torrent") && has("Images/range.jpg"));
});

test("vieux fichiers : Corbeille seulement après le seuil, aperçu sans rien toucher, jamais sans trashItem", async () => {
  write("setup.exe");
  write("photo.jpg");
  const trash = { enabled: true, extensions: [".exe"], days: 30 };
  const later = Date.now() + 31 * DAY_MS;
  const bin = fakeTrash();

  const young = await organizeFiles({ sourcePath: dir, folders: [images], trash, trashItem: bin.trashItem, dryRun: true });
  assert.deepEqual(young.result.toTrash, []);

  const preview = await organizeFiles({ sourcePath: dir, folders: [images], trash, dryRun: true, now: later });
  assert.deepEqual(preview.result.toTrash, ["setup.exe"]);
  assert.ok(has("setup.exe"));

  const noBin = await organizeFiles({ sourcePath: dir, folders: [], trash, now: later });
  assert.equal(noBin.result.trashedFiles, 0);
  assert.ok(has("setup.exe"));

  const off = await organizeFiles({
    sourcePath: dir,
    folders: [],
    trash: { ...trash, enabled: false },
    trashItem: bin.trashItem,
    now: later,
  });
  assert.equal(off.result.trashedFiles, 0);

  const response = await organizeFiles({ sourcePath: dir, folders: [images], trash, trashItem: bin.trashItem, now: later });
  assert.deepEqual(bin.trashed, ["setup.exe"]);
  assert.equal(response.result.trashedFiles, 1);
  assert.equal(response.result.processedFiles, 2);
  const trashedMove = response.result.movements.find((m) => m.trashed);
  assert.equal(trashedMove.destination, "");
  assert.ok(has("Images/photo.jpg"));

  const undo = await restoreMovements(response.result.movements);
  assert.equal(undo.trashed.length, 1);
  assert.equal(undo.restored.length, 1);
  assert.ok(has("photo.jpg"));
});

test("doublon identique : surplus à la Corbeille ; contenu différent : comportement -old conservé", async () => {
  write("same.jpg", "contenu");
  write("Images/same.jpg", "contenu");
  write("diff.jpg", "nouveau");
  write("Images/diff.jpg", "ancien!");
  const bin = fakeTrash();

  const preview = await organizeFiles({ sourcePath: dir, folders: [images], dryRun: true });
  assert.equal(preview.result.plan.find((p) => p.file === "same.jpg").duplicate, true);
  assert.equal(preview.result.plan.find((p) => p.file === "diff.jpg").duplicate, undefined);

  const response = await organizeFiles({ sourcePath: dir, folders: [images], trashItem: bin.trashItem });
  assert.deepEqual(bin.trashed, ["same.jpg"]);
  assert.equal(response.result.duplicateFiles, 1);
  assert.equal(fs.readFileSync(path.join(dir, "Images/same.jpg"), "utf8"), "contenu");
  assert.equal(fs.readFileSync(path.join(dir, "Images/diff.jpg"), "utf8"), "nouveau");
  assert.equal(fs.readFileSync(path.join(dir, "Images/diff-old.jpg"), "utf8"), "ancien!");
  assert.ok(response.result.movements.find((m) => m.trashed).duplicateOf.endsWith("same.jpg"));
});

test("doublon sans Corbeille disponible : rien n'est jeté", async () => {
  write("same.jpg", "contenu");
  write("Images/same.jpg", "contenu");
  const response = await organizeFiles({ sourcePath: dir, folders: [images] });
  assert.equal(response.result.duplicateFiles, 0);
  assert.ok(has("Images/same.jpg") && has("Images/same-old.jpg"));
});

test("dossiers en vrac : rangés dans Dossiers, boîtes, projets, dossiers gardés et $ jamais touchés, annulable", async () => {
  write("Vacances/a.txt");
  write("Projet/package.json");
  write("Code/.git/HEAD");
  write("Solution/app.sln");
  write("Images/deja.jpg");
  write("Garde/x.txt");
  write("Parent/Enfant/y.txt");
  write("$RECYCLE.BIN/z");
  const options = {
    sourcePath: dir,
    folders: [images],
    sortFolders: true,
    keepFolders: [path.join(dir, "Garde"), path.join(dir, "Parent", "Enfant")],
  };

  const idle = await organizeFiles({ sourcePath: dir, folders: [images] });
  assert.equal(idle.result.processedFiles, 0);

  const preview = await organizeFiles({ ...options, dryRun: true });
  assert.deepEqual(preview.result.plan, [{ file: "Vacances", folder: "Dossiers", isFolder: true }]);
  assert.deepEqual(preview.result.keptFolders.sort(), ["Code", "Projet", "Solution"]);

  const response = await organizeFiles(options);
  assert.equal(response.result.processedFiles, 1);
  assert.ok(has("Dossiers/Vacances/a.txt"));
  for (const kept of ["Projet", "Code", "Solution", "Images", "Garde", "Parent/Enfant", "$RECYCLE.BIN"]) {
    assert.ok(has(kept), kept);
  }
  assert.equal(response.result.movements[0].folder, true);

  const again = await organizeFiles(options);
  assert.equal(again.result.processedFiles, 0);

  const undo = await restoreMovements(response.result.movements);
  assert.equal(undo.restored.length, 1);
  assert.ok(has("Vacances/a.txt"));
  assert.equal(has("Dossiers"), false);
});

test("destination libre : fichiers envoyés ailleurs, annulation, nettoyage borné au dossier de destination", async () => {
  write("photo.jpg");
  const dest = path.join(other, "Photos");
  const rules = toSortRules({ customFolders: [{ ...images, destination: dest, organizeByDate: true }] }, []);
  assert.equal(rules[0].destination, dest);

  const preview = await organizeFiles({ sourcePath: dir, folders: rules, dryRun: true });
  assert.equal(preview.result.plan[0].destination, dest);
  assert.equal(fs.existsSync(dest), false);

  const response = await organizeFiles({ sourcePath: dir, folders: rules });
  assert.equal(response.result.processedFiles, 1);
  const move = response.result.movements[0];
  assert.ok(move.destination.startsWith(dest + path.sep));
  assert.equal(move.root, dest);
  assert.equal(has("Images"), false);

  const undo = await restoreMovements(response.result.movements);
  assert.equal(undo.restored.length, 1);
  assert.ok(has("photo.jpg"));
  assert.ok(fs.existsSync(dest));
  assert.deepEqual(fs.readdirSync(dest), []);
  assert.ok(fs.existsSync(other));
});

test("destination libre refusée : chemin protégé, relatif ou identique à la source", async () => {
  write("photo.jpg");
  for (const destination of ["C:\\Windows\\System32", "relatif\\dossier", dir]) {
    const response = await organizeFiles({ sourcePath: dir, folders: [{ ...images, destination }] });
    assert.equal(response.result.processedFiles, 0, destination);
    assert.match(response.result.errors[0], /destination refusée/);
  }
  assert.ok(has("photo.jpg"));
});

test("taille : min et max respectés, boîte avec taille prioritaire, aperçu identique", async () => {
  write("petit.jpg", Buffer.alloc(1024));
  write("gros.jpg", Buffer.alloc(2 * 1024 * 1024));
  const rules = [
    images,
    { name: "Gros", extensions: [".jpg"], keywords: [], organizeByDate: false, minSizeMb: 1 },
  ];

  const preview = await organizeFiles({ sourcePath: dir, folders: rules, dryRun: true });
  assert.equal(preview.result.plan.find((p) => p.file === "gros.jpg").folder, "Gros");
  assert.equal(preview.result.plan.find((p) => p.file === "petit.jpg").folder, "Images");

  await organizeFiles({ sourcePath: dir, folders: rules });
  assert.ok(has("Gros/gros.jpg") && has("Images/petit.jpg"));

  write("moyen.png", Buffer.alloc(2 * 1024 * 1024));
  const capped = [{ name: "Petits", extensions: [".png"], keywords: [], organizeByDate: false, maxSizeMb: 1 }];
  const response = await organizeFiles({ sourcePath: dir, folders: capped });
  assert.equal(response.result.processedFiles, 0);
  assert.ok(has("moyen.png"));
});

test("boîte Divers : éteinte par défaut, ramasse les fichiers sans boîte une fois activée", async () => {
  write("photo.jpg");
  write("inconnu.xyz");
  const off = await organizeFiles({ sourcePath: dir, folders: [images], dryRun: true });
  assert.deepEqual(off.result.unmatched, ["inconnu.xyz"]);

  const response = await organizeFiles({ sourcePath: dir, folders: [images], catchAll: true });
  assert.equal(response.result.processedFiles, 2);
  assert.ok(has("Divers/inconnu.xyz") && has("Images/photo.jpg"));
});

test("progression signalée et arrêt demandé : le reste ne bouge pas", async () => {
  for (let i = 0; i < 120; i++) write(`f${String(i).padStart(3, "0")}.jpg`);
  const seen = [];
  let stop = false;
  const response = await organizeFiles({
    sourcePath: dir,
    folders: [images],
    onProgress: (done, total) => {
      seen.push([done, total]);
      if (done >= 50) stop = true;
    },
    shouldStop: () => stop,
  });
  assert.equal(response.result.stopped, true);
  assert.deepEqual(seen[0], [0, 120]);
  assert.ok(response.result.processedFiles >= 50 && response.result.processedFiles < 120);
  assert.equal(fs.readdirSync(path.join(dir, "Images")).length, response.result.processedFiles);
  assert.equal(
    fs.readdirSync(dir).filter((name) => name.endsWith(".jpg")).length,
    120 - response.result.processedFiles
  );

  const full = await organizeFiles({ sourcePath: dir, folders: [images], onProgress: (d, t) => seen.push([d, t]) });
  assert.equal(full.result.stopped, undefined);
  assert.equal(seen.at(-1)[0], seen.at(-1)[1]);
});

test("délai : seuls les fichiers qu'une boîte prendrait sont annoncés en attente", async () => {
  write("photo.jpg");
  write("inconnu.xyz");
  write("Projet/package.json");
  write("Vrac/a.txt");
  const preview = await organizeFiles({
    sourcePath: dir,
    folders: [images],
    minAgeMs: HOUR_MS,
    sortFolders: true,
    dryRun: true,
  });
  assert.deepEqual(preview.result.waiting.map((entry) => entry.file).sort(), ["Vrac", "photo.jpg"]);
  assert.deepEqual(preview.result.unmatched, ["inconnu.xyz"]);
  assert.deepEqual(preview.result.keptFolders, ["Projet"]);
  assert.equal(preview.result.totalFiles, 1);
});
