const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  isValidAppData,
  isValidDestination,
  toBackup,
  parseBackup,
  BACKUP_VERSION,
} = require("../../src/main/validation.cjs");

const HOUR_MS = 60 * 60 * 1000;

const box = { id: 1, name: "Images", icon: "folder", extensions: [".jpg"], keywords: [], organizeByDate: false };
const oldInstance = {
  id: 2,
  path: "C:\\Users\\Test\\Downloads",
  status: "active",
  customFolders: [box],
  autoClean: true,
  watchMode: false,
};

function withInstance(extra) {
  return { folders: [box], instances: [{ ...oldInstance, ...extra }] };
}

function withBox(extra) {
  return { folders: [{ ...box, ...extra }], instances: [] };
}

test("migration douce : ancienne configuration sans nouveaux champs toujours valide et inchangée", () => {
  const legacy = { folders: [box], instances: [oldInstance] };
  const copy = structuredClone(legacy);
  assert.equal(isValidAppData(legacy), true);
  assert.deepEqual(legacy, copy);
  assert.equal(isValidAppData({ folders: [], instances: [] }), true);
});

test("nouveaux champs d'emplacement : valeurs correctes acceptées, valeurs piégées refusées", () => {
  assert.equal(
    isValidAppData(
      withInstance({
        minAgeMs: HOUR_MS,
        exclusions: ["garde.txt", "*.torrent"],
        trash: { enabled: true, extensions: [".exe"], days: 30 },
        sortFolders: true,
        catchAll: true,
        needsPreview: true,
      })
    ),
    true
  );
  const refused = [
    { minAgeMs: 1234 },
    { minAgeMs: -1 },
    { minAgeMs: "3600000" },
    { exclusions: "garde.txt" },
    { exclusions: ["..\\..\\secret.txt"] },
    { exclusions: ["a/b"] },
    { exclusions: [""] },
    { exclusions: ["x".repeat(256)] },
    { exclusions: Array.from({ length: 501 }, (_, i) => `f${i}.txt`) },
    { exclusions: [42] },
    { trash: { enabled: true, extensions: [".exe"], days: 0 } },
    { trash: { enabled: true, extensions: [".exe"], days: 1.5 } },
    { trash: { enabled: true, extensions: ["exe"], days: 30 } },
    { trash: { enabled: "oui", extensions: [".exe"], days: 30 } },
    { trash: null },
    { sortFolders: "true" },
    { catchAll: 1 },
    { needsPreview: "non" },
  ];
  for (const extra of refused) {
    assert.equal(isValidAppData(withInstance(extra)), false, JSON.stringify(extra).slice(0, 80));
  }
});

test("options de boîte : destination absolue hors dossiers protégés, tailles bornées", () => {
  assert.equal(isValidAppData(withBox({ destination: "D:\\Photos", minSizeMb: 1, maxSizeMb: 500 })), true);
  assert.equal(isValidDestination("D:\\Photos"), true);
  const refused = [
    { destination: "Photos" },
    { destination: "..\\Photos" },
    { destination: "C:\\Windows\\System32" },
    { destination: "C:\\Program Files\\App" },
    { destination: "" },
    { destination: 42 },
    { minSizeMb: -1 },
    { minSizeMb: "10" },
    { maxSizeMb: 1024 * 1024 + 1 },
    { maxSizeMb: Number.NaN },
  ];
  for (const extra of refused) {
    assert.equal(isValidAppData(withBox(extra)), false, JSON.stringify(extra));
  }
});

test("sauvegarde complète : versionnée, emplacements et options inclus, rien d'autre", () => {
  const data = withInstance({
    minAgeMs: HOUR_MS,
    exclusions: ["garde.txt"],
    trash: { enabled: true, extensions: [".exe"], days: 30 },
    sortFolders: true,
    catchAll: true,
    includePublicDesktop: true,
    needsPreview: true,
    lastCleanup: "2026-01-01T00:00:00.000Z",
  });
  const backup = toBackup(data);
  assert.equal(backup.version, BACKUP_VERSION);
  assert.equal(backup.folders.length, 1);
  const saved = backup.instances[0];
  assert.equal(saved.path, oldInstance.path);
  assert.equal(saved.minAgeMs, HOUR_MS);
  assert.deepEqual(saved.exclusions, ["garde.txt"]);
  assert.equal(saved.trash.days, 30);
  assert.equal(saved.autoClean, true);
  for (const key of ["id", "status", "needsPreview", "lastCleanup"]) {
    assert.equal(key in saved, false, key);
  }
  assert.equal(JSON.stringify(backup).includes("movements"), false);

  const parsed = parseBackup(JSON.parse(JSON.stringify(backup)));
  assert.equal(parsed.folders.length, 1);
  assert.deepEqual(parsed.instances[0].exclusions, ["garde.txt"]);
});

test("import : ancien format boîtes seules accepté, formats piégés refusés", () => {
  const legacy = parseBackup({ version: "1.0", folders: [box] });
  assert.equal(legacy.instances, null);
  assert.equal(legacy.folders.length, 1);

  const invalid = [
    null,
    [],
    { folders: "x" },
    { version: "2.0", folders: [box], instances: "x" },
    { version: "2.0", folders: [box], instances: [{ path: "relatif" }] },
    { version: "2.0", folders: [box], instances: [{ path: "C:\\Users\\T\\D", minAgeMs: 5 }] },
    { version: "2.0", folders: [box], instances: [{ path: "C:\\Users\\T\\D", exclusions: ["a\\b"] }] },
    { version: "2.0", folders: [{ ...box, destination: "C:\\Windows" }], instances: [] },
  ];
  for (const settings of invalid) {
    assert.throws(() => parseBackup(settings), /Format invalide/, JSON.stringify(settings));
  }
});
