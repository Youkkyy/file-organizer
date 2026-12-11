const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  organizeFiles,
  restoreMovements,
  countSortedFiles,
  toSortRules,
  isSafeFolderName,
} = require("../../src/main/fileOperations.cjs");
const { isProtectedPath } = require("../../src/main/pathUtils.cjs");

let dir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fo-ops-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function write(rel, content = rel) {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), content);
}

function read(rel) {
  return fs.readFileSync(path.join(dir, rel), "utf-8");
}

const rules = [
  { name: "Images", extensions: [".jpg"], keywords: [], organizeByDate: false },
  { name: "Factures", extensions: [], keywords: ["facture"], organizeByDate: false },
];

test("range par extension et mot-clé, mot-clé prioritaire", async () => {
  write("photo.JPG");
  write("facture-mars.jpg");
  write("notes.txt");
  write("desktop.ini");

  const response = await organizeFiles({ sourcePath: dir, folders: rules });

  assert.equal(response.success, true);
  assert.equal(response.result.processedFiles, 2);
  assert.equal(response.result.totalFiles, 3);
  assert.ok(fs.existsSync(path.join(dir, "Images", "photo.JPG")));
  assert.ok(fs.existsSync(path.join(dir, "Factures", "facture-mars.jpg")));
  assert.ok(fs.existsSync(path.join(dir, "notes.txt")));
  assert.ok(fs.existsSync(path.join(dir, "desktop.ini")));
  assert.equal(response.result.errors, undefined);
});

test("collision : ancien fichier renommé -old et mouvement enregistré, restauration complète", async () => {
  write("photo.jpg", "nouveau");
  write("Images/photo.jpg", "ancien");

  const response = await organizeFiles({ sourcePath: dir, folders: rules });
  const { movements } = response.result;

  assert.equal(read("Images/photo.jpg"), "nouveau");
  assert.equal(read("Images/photo-old.jpg"), "ancien");
  assert.equal(movements.length, 2);

  const { restored, failed } = await restoreMovements(movements);

  assert.equal(failed.length, 0);
  assert.equal(restored.length, 2);
  assert.equal(read("photo.jpg"), "nouveau");
  assert.equal(read("Images/photo.jpg"), "ancien");
  assert.equal(fs.existsSync(path.join(dir, "Images", "photo-old.jpg")), false);
});

test("restauration supprime les dossiers de boîte devenus vides, garde les autres", async () => {
  write("photo.jpg");
  write("facture.pdf");
  write("Factures/perso.txt");
  const byDate = [
    { name: "Images", extensions: [".jpg"], keywords: [], organizeByDate: true },
    { name: "Factures", extensions: [".pdf"], keywords: [], organizeByDate: false },
  ];

  const { movements } = (await organizeFiles({ sourcePath: dir, folders: byDate })).result;
  await restoreMovements(movements);

  assert.ok(fs.existsSync(path.join(dir, "photo.jpg")));
  assert.equal(fs.existsSync(path.join(dir, "Images")), false);
  assert.ok(fs.existsSync(path.join(dir, "Factures", "perso.txt")));
});

test("restauration refuse d'écraser un fichier recréé à la source", async () => {
  write("photo.jpg", "original");
  const { result } = await organizeFiles({ sourcePath: dir, folders: rules });
  write("photo.jpg", "recréé");

  const { restored, failed } = await restoreMovements(result.movements);

  assert.equal(restored.length, 0);
  assert.equal(failed.length, 1);
  assert.equal(read("photo.jpg"), "recréé");
  assert.equal(read("Images/photo.jpg"), "original");
});

test("nom de dossier dangereux refusé sans déplacement", async () => {
  write("photo.jpg");
  const evil = [{ name: "..\\..\\evil", extensions: [".jpg"], keywords: [], organizeByDate: false }];

  const response = await organizeFiles({ sourcePath: dir, folders: evil });

  assert.equal(response.result.processedFiles, 0);
  assert.equal(response.result.errors.length, 1);
  assert.ok(fs.existsSync(path.join(dir, "photo.jpg")));
});

test("fichiers système, temporaires et téléchargements en cours jamais rangés", async () => {
  const everything = [{ name: "Tout", extensions: [".db", ".docx", ".part", ".crdownload", ".iso", ".ini"], keywords: [], organizeByDate: false }];
  for (const name of ["Thumbs.db", "~$brouillon.docx", "film.iso.part", "film.iso", "setup.crdownload", "desktop.ini", ".cache.db"]) {
    write(name);
  }
  write("rapport.docx");

  const { result } = await organizeFiles({ sourcePath: dir, folders: everything });

  assert.equal(result.processedFiles, 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, "Tout")), ["rapport.docx"]);
});

test("fichiers « Nouveau… » rangés à la main, laissés par le rangement automatique", async () => {
  write("Nouveau plan.jpg");
  write("New York.jpg");

  const background = await organizeFiles({ sourcePath: dir, folders: rules, skipFreshNames: true });
  assert.equal(background.result.processedFiles, 0);

  const manual = await organizeFiles({ sourcePath: dir, folders: rules });
  assert.equal(manual.result.processedFiles, 2);
});

test("aperçu : plan et fichiers sans boîte, rien ne bouge", async () => {
  write("photo.jpg");
  write("facture.pdf");
  write("notes.txt");

  const { result } = await organizeFiles({ sourcePath: dir, folders: rules, dryRun: true });

  assert.deepEqual(result.plan.sort((a, b) => a.file.localeCompare(b.file)), [
    { file: "facture.pdf", folder: "Factures" },
    { file: "photo.jpg", folder: "Images" },
  ]);
  assert.deepEqual(result.unmatched, ["notes.txt"]);
  assert.deepEqual(result.movements, []);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["facture.pdf", "notes.txt", "photo.jpg"]);
});

test("restauration : fichier disparu signalé comme manquant, pas comme échec", async () => {
  write("a.jpg");
  write("b.jpg");
  const { result } = await organizeFiles({ sourcePath: dir, folders: rules });
  fs.rmSync(path.join(dir, "Images", "a.jpg"));

  const { restored, failed, missing } = await restoreMovements(result.movements);

  assert.equal(restored.length, 1);
  assert.equal(failed.length, 0);
  assert.equal(missing.length, 1);
  assert.ok(fs.existsSync(path.join(dir, "b.jpg")));
});

test("countSortedFiles ignore les renommages -old dans la boîte", async () => {
  write("photo.jpg", "nouveau");
  write("Images/photo.jpg", "ancien");
  const { result } = await organizeFiles({ sourcePath: dir, folders: rules });

  assert.equal(result.movements.length, 2);
  assert.equal(countSortedFiles(result.movements), 1);
});

test("isProtectedPath : racines, dossiers système et chemins relatifs refusés", { skip: process.platform !== "win32" }, () => {
  assert.equal(isProtectedPath(process.env.SystemRoot), true);
  assert.equal(isProtectedPath(path.join(process.env.SystemRoot, "System32")), true);
  assert.equal(isProtectedPath(process.env.ProgramFiles.toUpperCase()), true);
  assert.equal(isProtectedPath(path.parse(dir).root), true);
  assert.equal(isProtectedPath("relatif"), true);
  assert.equal(isProtectedPath(undefined), true);
  assert.equal(isProtectedPath(dir), false);
  assert.equal(isProtectedPath(`${process.env.SystemRoot}-perso`), false);
});

test("emplacement inexistant renvoie une erreur", async () => {
  const response = await organizeFiles({ sourcePath: path.join(dir, "absent"), folders: rules });
  assert.equal(response.success, false);
});

test("tri par date crée Année/Mois", async () => {
  write("photo.jpg");
  const when = new Date(2024, 11, 5);
  fs.utimesSync(path.join(dir, "photo.jpg"), when, when);

  await organizeFiles({
    sourcePath: dir,
    folders: [{ name: "Images", extensions: [".jpg"], keywords: [], organizeByDate: true }],
  });

  assert.ok(fs.existsSync(path.join(dir, "Images", "2024", "Décembre", "photo.jpg")));
});

test("isSafeFolderName et toSortRules", () => {
  assert.equal(isSafeFolderName("Images"), true);
  for (const bad of ["", " ", ".", "..", "a/b", "a\\b", "C:", "x?"]) {
    assert.equal(isSafeFolderName(bad), false, bad);
  }
  const instance = { customFolders: [{ name: "A", extensions: [".a"] }] };
  assert.deepEqual(toSortRules(instance, []), [
    { name: "A", extensions: [".a"], keywords: [], organizeByDate: false },
  ]);
  assert.equal(toSortRules({}, [{ name: "G" }])[0].name, "G");
});
