const path = require("path");
const { execFileSync, spawn } = require("child_process");

const POWERSHELL = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"];

const SHORTCUT_FIXTURES = [
  "Vers fichier.lnk",
  "Vers dossier.lnk",
  "Cible absente.lnk",
  "Lecture seule.lnk",
  "Nom.avec.points v1.2.lnk",
  "Cache.lnk",
  "MAJUSCULES.LNK",
  "outil.exe",
  "SETUP.EXE",
  "lecture-seule.exe",
];

function makeShortcuts(dir) {
  execFileSync("powershell", [...POWERSHELL, path.join(__dirname, "make-shortcuts.ps1"), "-Dir", dir]);
}

function lockFile(file) {
  const child = spawn("powershell", [...POWERSHELL, path.join(__dirname, "lock-file.ps1"), "-File", file], {
    stdio: ["pipe", "pipe", "ignore"],
  });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const locked = new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", () => reject(new Error("verrou impossible")));
  });
  const release = async () => {
    child.stdin.end("\n");
    await exited;
  };
  return locked.then(() => release);
}

module.exports = { SHORTCUT_FIXTURES, makeShortcuts, lockFile };
