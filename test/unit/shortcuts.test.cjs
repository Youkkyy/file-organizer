const { test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const {
  organizeFiles,
  findDesktopNotes,
  restoreMovements,
} = require("../../src/main/fileOperations.cjs");
const { SHORTCUT_FIXTURES, makeShortcuts, lockFile } = require("../fixtures/windowsFiles.cjs");

const rules = [
  { name: "Programmes", extensions: [".lnk", ".exe"], keywords: [], organizeByDate: false },
];

let dir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fo-lnk-"));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function sorted(names) {
  return [...names].sort((a, b) => a.localeCompare(b));
}

test("vrais raccourcis et exécutables : majuscules, lecture seule, caché, cible dossier ou absente, tous rangés", async () => {
  makeShortcuts(dir);

  const preview = await organizeFiles({ sourcePath: dir, folders: rules, dryRun: true });
  assert.deepEqual(sorted(preview.result.plan.map((p) => p.file)), sorted(SHORTCUT_FIXTURES));
  assert.deepEqual(preview.result.unmatched, []);
  assert.equal(fs.existsSync(path.join(dir, "Programmes")), false);

  const { result } = await organizeFiles({ sourcePath: dir, folders: rules });

  assert.equal(result.errors, undefined);
  assert.equal(result.processedFiles, SHORTCUT_FIXTURES.length);
  assert.deepEqual(sorted(fs.readdirSync(path.join(dir, "Programmes"))), sorted(SHORTCUT_FIXTURES));
  assert.deepEqual(fs.readdirSync(dir).sort(), ["Cible dossier", "Programmes"]);
});

test("collision : le raccourci déjà rangé est gardé sous -old, rien n'est écrasé, tout est annulable", async () => {
  fs.mkdirSync(path.join(dir, "Programmes"));
  fs.writeFileSync(path.join(dir, "Programmes", "Jeu.lnk"), "ancien");
  fs.writeFileSync(path.join(dir, "Jeu.lnk"), "nouveau");

  const { result } = await organizeFiles({ sourcePath: dir, folders: rules });

  assert.equal(result.errors, undefined);
  assert.equal(fs.readFileSync(path.join(dir, "Programmes", "Jeu.lnk"), "utf-8"), "nouveau");
  assert.equal(fs.readFileSync(path.join(dir, "Programmes", "Jeu-old.lnk"), "utf-8"), "ancien");

  await restoreMovements(result.movements);
  assert.equal(fs.readFileSync(path.join(dir, "Jeu.lnk"), "utf-8"), "nouveau");
  assert.equal(fs.readFileSync(path.join(dir, "Programmes", "Jeu.lnk"), "utf-8"), "ancien");
});

test("fichier verrouillé : raison « en cours d'utilisation », fichier intact, rangé une fois libéré", async () => {
  fs.writeFileSync(path.join(dir, "Verrou.lnk"), "L");
  fs.writeFileSync(path.join(dir, "verrou.exe"), "MZ");
  fs.writeFileSync(path.join(dir, "libre.exe"), "MZ");
  const releases = [
    await lockFile(path.join(dir, "Verrou.lnk")),
    await lockFile(path.join(dir, "verrou.exe")),
  ];
  let blocked;
  try {
    blocked = await organizeFiles({ sourcePath: dir, folders: rules });
  } finally {
    for (const release of releases) await release();
  }

  assert.equal(blocked.result.processedFiles, 1);
  assert.equal(blocked.result.totalFiles, 3);
  assert.equal(blocked.result.errors.length, 2);
  for (const error of blocked.result.errors) assert.match(error, /errou\.(lnk|exe) : fichier en cours d'utilisation/);
  assert.equal(fs.readFileSync(path.join(dir, "Verrou.lnk"), "utf-8"), "L");
  assert.equal(fs.existsSync(path.join(dir, "Programmes", "Verrou.lnk")), false);

  const retry = await organizeFiles({ sourcePath: dir, folders: rules });
  assert.equal(retry.result.errors, undefined);
  assert.equal(retry.result.processedFiles, 2);
});

test("verrou bref : le raccourci est rangé grâce aux nouvelles tentatives", async () => {
  fs.writeFileSync(path.join(dir, "Bref.lnk"), "L");
  const release = await lockFile(path.join(dir, "Bref.lnk"));
  const pending = organizeFiles({ sourcePath: dir, folders: rules });
  await new Promise((resolve) => setTimeout(resolve, 300));
  await release();

  const { result } = await pending;
  assert.equal(result.errors, undefined);
  assert.equal(fs.existsSync(path.join(dir, "Programmes", "Bref.lnk")), true);
});

test("accès refusé par Windows : raison « accès refusé », rien de perdu", async () => {
  const user = os.userInfo().username;
  const file = path.join(dir, "Protege.lnk");
  fs.writeFileSync(file, "L");
  execFileSync("icacls", [file, "/deny", `${user}:(DE)`]);
  execFileSync("icacls", [dir, "/deny", `${user}:(DC)`]);
  let outcome;
  try {
    outcome = await organizeFiles({ sourcePath: dir, folders: rules });
  } finally {
    execFileSync("icacls", [dir, "/remove:d", user]);
    execFileSync("icacls", [file, "/remove:d", user]);
  }

  assert.deepEqual(outcome.result.errors, [
    "Protege.lnk : accès refusé, ce fichier est protégé ou réservé à l'administrateur du PC",
  ]);
  assert.equal(fs.readFileSync(file, "utf-8"), "L");
  assert.equal(fs.existsSync(path.join(dir, "Programmes", "Protege.lnk")), false);
});

test("« New … » en arrière-plan : reporté seulement tant que le fichier vient d'être créé", async () => {
  fs.writeFileSync(path.join(dir, "New Jeu.lnk"), "L");
  fs.writeFileSync(path.join(dir, "Nouveau raccourci.lnk"), "L");

  const fresh = await organizeFiles({ sourcePath: dir, folders: rules, skipFreshNames: true });
  assert.equal(fresh.result.processedFiles, 0);
  assert.equal(fresh.result.postponedFiles, 2);

  const later = await organizeFiles({
    sourcePath: dir,
    folders: rules,
    skipFreshNames: true,
    freshGraceMs: 0,
  });
  assert.equal(later.result.postponedFiles, 0);
  assert.deepEqual(fs.readdirSync(path.join(dir, "Programmes")).sort(), [
    "New Jeu.lnk",
    "Nouveau raccourci.lnk",
  ]);
});

test("Bureau public : note explicite avec le nombre de fichiers, rien n'y est touché", async () => {
  const userDesktop = path.join(dir, "Desktop");
  const publicDesktop = path.join(dir, "Public", "Desktop");
  const home = path.join(dir, "home");
  fs.mkdirSync(userDesktop);
  fs.mkdirSync(publicDesktop, { recursive: true });
  fs.writeFileSync(path.join(publicDesktop, "Navigateur.lnk"), "L");
  fs.writeFileSync(path.join(publicDesktop, "Jeu.LNK"), "L");
  fs.writeFileSync(path.join(publicDesktop, "desktop.ini"), "x");
  fs.writeFileSync(path.join(publicDesktop, "notes.txt"), "x");
  const places = { userDesktop, publicDesktop, home };

  const notes = await findDesktopNotes(userDesktop.toUpperCase(), rules, places);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /^2 fichiers affichés sur ton Bureau se trouvent en réalité dans le Bureau public/);
  assert.ok(notes[0].includes(publicDesktop));
  assert.match(notes[0], /droits administrateur/);
  assert.deepEqual(fs.readdirSync(publicDesktop).sort(), ["Jeu.LNK", "Navigateur.lnk", "desktop.ini", "notes.txt"]);

  assert.deepEqual(await findDesktopNotes(path.join(dir, "Ailleurs"), rules, places), []);
  assert.deepEqual(await findDesktopNotes(publicDesktop, rules, places), []);
  fs.rmSync(path.join(publicDesktop, "Navigateur.lnk"));
  fs.rmSync(path.join(publicDesktop, "Jeu.LNK"));
  assert.deepEqual(await findDesktopNotes(userDesktop, rules, places), []);
  assert.deepEqual(await findDesktopNotes(userDesktop, rules, { ...places, publicDesktop: null }), []);
});

test("Bureau public comme seconde source : rangé dans les boîtes du Bureau, annulation vers le Bureau public", async () => {
  const userDesktop = path.join(dir, "Desktop");
  const publicDesktop = path.join(dir, "Public", "Desktop");
  fs.mkdirSync(userDesktop);
  makeShortcuts(publicDesktop);

  const preview = await organizeFiles({
    sourcePath: publicDesktop,
    targetPath: userDesktop,
    folders: rules,
    dryRun: true,
  });
  assert.equal(preview.result.plan.length, SHORTCUT_FIXTURES.length);
  assert.deepEqual(fs.readdirSync(userDesktop), []);

  const { result } = await organizeFiles({ sourcePath: publicDesktop, targetPath: userDesktop, folders: rules });

  assert.equal(result.errors, undefined);
  assert.deepEqual(sorted(fs.readdirSync(path.join(userDesktop, "Programmes"))), sorted(SHORTCUT_FIXTURES));
  assert.deepEqual(fs.readdirSync(publicDesktop), ["Cible dossier"]);
  assert.ok(result.movements.every((m) => m.root === userDesktop));

  const { restored, failed } = await restoreMovements(result.movements);
  assert.equal(restored.length, SHORTCUT_FIXTURES.length);
  assert.deepEqual(failed, []);
  assert.deepEqual(sorted(fs.readdirSync(publicDesktop)), sorted([...SHORTCUT_FIXTURES, "Cible dossier"]));
  assert.deepEqual(fs.readdirSync(userDesktop), []);
  assert.ok(fs.existsSync(publicDesktop));
});

test("annulation : jamais de dossier supprimé hors de la racine des boîtes", async () => {
  const userDesktop = path.join(dir, "Desktop");
  const publicDesktop = path.join(dir, "Public", "Desktop");
  const outside = path.join(dir, "Ailleurs", "Vide");
  fs.mkdirSync(path.join(userDesktop, "Programmes"), { recursive: true });
  fs.mkdirSync(publicDesktop, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(userDesktop, "Programmes", "Jeu.lnk"), "L");
  fs.writeFileSync(path.join(outside, "Autre.lnk"), "L");

  await restoreMovements([
    {
      source: path.join(publicDesktop, "Jeu.lnk"),
      destination: path.join(userDesktop, "Programmes", "Jeu.lnk"),
      root: userDesktop,
    },
    {
      source: path.join(publicDesktop, "Autre.lnk"),
      destination: path.join(outside, "Autre.lnk"),
      root: userDesktop,
    },
  ]);

  assert.deepEqual(fs.readdirSync(publicDesktop).sort(), ["Autre.lnk", "Jeu.lnk"]);
  assert.deepEqual(fs.readdirSync(userDesktop), []);
  assert.ok(fs.existsSync(outside), "dossier hors racine conservé même vide");
  assert.ok(fs.existsSync(path.join(dir, "Public")));
});

test("Bureau déplacé (OneDrive) : note quand l'emplacement pointe sur l'ancien dossier Desktop", async () => {
  const home = path.join(dir, "home");
  const userDesktop = path.join(home, "OneDrive", "Bureau");
  const notes = await findDesktopNotes(path.join(home, "Desktop"), rules, {
    userDesktop,
    publicDesktop: null,
    home,
  });
  assert.equal(notes.length, 1);
  assert.ok(notes[0].includes(userDesktop));
});
