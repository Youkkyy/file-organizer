const fs = require("fs").promises;
const fsNative = require("fs");
const crypto = require("crypto");
const path = require("path");
const { isValidDestination } = require("./validation.cjs");

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function safeMove(source, dest, maxRetries = 3) {
  for (let i = 0; i <= maxRetries; i++) {
    try {
      await fs.rename(source, dest);
      return;
    } catch (error) {
      if (error.code === "EXDEV") {
        try {
          await fs.copyFile(source, dest, fsNative.constants.COPYFILE_EXCL);
        } catch (copyError) {
          if (copyError.code !== "EEXIST") await fs.unlink(dest).catch(() => {});
          throw copyError;
        }
        await fs.unlink(source);
        return;
      }
      if (["EBUSY", "EPERM", "EACCES"].includes(error.code) && i < maxRetries) {
        await wait(500);
        continue;
      }
      throw error;
    }
  }
}

function isSafeFolderName(name) {
  return (
    typeof name === "string" &&
    name.trim().length > 0 &&
    name !== "." &&
    name !== ".." &&
    path.basename(name) === name &&
    !/[<>:"/\\|?*\x00-\x1F]/.test(name)
  );
}

function toSortRules(instance, globalFolders) {
  const source = Array.isArray(instance.customFolders)
    ? instance.customFolders
    : globalFolders || [];
  return source.map((folder) => ({
    name: folder.name,
    extensions: Array.isArray(folder.extensions) ? folder.extensions : [],
    keywords: Array.isArray(folder.keywords) ? folder.keywords : [],
    organizeByDate: Boolean(folder.organizeByDate),
    ...(folder.destination === undefined ? {} : { destination: folder.destination }),
    ...(folder.minSizeMb > 0 ? { minSizeMb: folder.minSizeMb } : {}),
    ...(folder.maxSizeMb > 0 ? { maxSizeMb: folder.maxSizeMb } : {}),
  }));
}

const MEGABYTE = 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

function acceptsSize(folder, size) {
  if (size === undefined) return true;
  if (folder.minSizeMb > 0 && size < folder.minSizeMb * MEGABYTE) return false;
  if (folder.maxSizeMb > 0 && size > folder.maxSizeMb * MEGABYTE) return false;
  return true;
}

function findTargetFolder(fileName, folders, size) {
  const fileNameLower = fileName.toLowerCase();
  const accepted = folders.filter((folder) => acceptsSize(folder, size));
  const sized = (folder) => folder.minSizeMb > 0 || folder.maxSizeMb > 0;
  const candidates = [...accepted.filter(sized), ...accepted.filter((folder) => !sized(folder))];
  const byKeyword = candidates.find((folder) =>
    (folder.keywords || []).some((keyword) => {
      const k = String(keyword).trim().toLowerCase();
      return k.length > 0 && fileNameLower.includes(k);
    })
  );
  if (byKeyword) return byKeyword;
  const ext = path.extname(fileName).toLowerCase();
  return candidates.find((folder) =>
    (folder.extensions || []).some((e) => String(e).toLowerCase() === ext)
  );
}

function matchesExclusion(fileName, exclusions) {
  const lowered = fileName.toLowerCase();
  return exclusions.some((entry) => {
    const pattern = String(entry).trim().toLowerCase();
    if (!pattern.includes("*")) return pattern === lowered;
    const pieces = pattern.split("*");
    if (!lowered.startsWith(pieces[0]) || !lowered.endsWith(pieces.at(-1))) return false;
    let cursor = pieces[0].length;
    const limit = lowered.length - pieces.at(-1).length;
    for (const piece of pieces.slice(1, -1)) {
      const found = lowered.indexOf(piece, cursor);
      if (found === -1 || found + piece.length > limit) return false;
      cursor = found + piece.length;
    }
    return cursor <= limit;
  });
}

function arrivalTime(stats) {
  return Math.max(stats.birthtimeMs, stats.mtimeMs, stats.ctimeMs);
}

function hashFile(target) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    fsNative
      .createReadStream(target)
      .on("error", reject)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")));
  });
}

async function isSameContent(first, firstSize, second) {
  const other = await fs.stat(second).catch(() => null);
  if (!other || !other.isFile() || other.size !== firstSize) return false;
  const [a, b] = await Promise.all([hashFile(first), hashFile(second)]);
  return a === b;
}

const FOLDERS_BOX = "Dossiers";
const CATCH_ALL_BOX = "Divers";
const PROGRESS_STEP = 50;
const PROJECT_MARKERS = [
  ".git",
  ".svn",
  ".hg",
  ".vscode",
  ".idea",
  "node_modules",
  "package.json",
  "cargo.toml",
  "pom.xml",
  "go.mod",
  "pyproject.toml",
  "requirements.txt",
  "makefile",
  "cmakelists.txt",
  "build.gradle",
  "composer.json",
  "gemfile",
];
const PROJECT_EXTENSIONS = [".sln", ".csproj", ".vcxproj", ".xcodeproj", ".uproject", ".godot"];

async function isProjectFolder(target) {
  const names = await fs.readdir(target);
  return names.some((name) => {
    const lowered = name.toLowerCase();
    return PROJECT_MARKERS.includes(lowered) || PROJECT_EXTENSIONS.includes(path.extname(lowered));
  });
}

function samePath(a, b) {
  return path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

function containsPath(parent, child) {
  const base = path.resolve(parent).toLowerCase() + path.sep;
  return (path.resolve(child).toLowerCase() + path.sep).startsWith(base);
}

function boxDirectory(folder, targetPath, sourcePath) {
  if (folder.destination === undefined) {
    if (!isSafeFolderName(folder.name)) return null;
    return {
      dir: path.join(targetPath, folder.name),
      root: targetPath === sourcePath ? undefined : targetPath,
    };
  }
  if (!isValidDestination(folder.destination) || samePath(folder.destination, sourcePath)) return null;
  const dir = path.resolve(folder.destination);
  return { dir, root: dir };
}

async function freeOldName(destPath) {
  const parsed = path.parse(destPath);
  let candidate = path.join(parsed.dir, `${parsed.name}-old${parsed.ext}`);
  let counter = 1;
  while (await exists(candidate)) {
    candidate = path.join(parsed.dir, `${parsed.name}-old${counter}${parsed.ext}`);
    counter++;
  }
  return candidate;
}

const IN_PROGRESS_EXTENSIONS = [".crdownload", ".part", ".partial", ".download", ".opdownload", ".tmp"];
const FRESH_NAME_PREFIXES = ["nouveau ", "nouvelle ", "new "];
const FRESH_NAME_GRACE_MS = 2 * 60 * 1000;

function isIgnoredFile(fileNameLower, siblingNames) {
  return (
    fileNameLower.startsWith(".") ||
    fileNameLower.startsWith("~$") ||
    fileNameLower === "desktop.ini" ||
    fileNameLower === "thumbs.db" ||
    IN_PROGRESS_EXTENSIONS.includes(path.extname(fileNameLower)) ||
    siblingNames.has(`${fileNameLower}.part`)
  );
}

function describeMoveError(error) {
  if (error.code === "EBUSY") {
    return "fichier en cours d'utilisation, ferme le programme qui l'utilise puis relance le rangement";
  }
  if (["EPERM", "EACCES"].includes(error.code)) {
    return "accès refusé, ce fichier est protégé ou réservé à l'administrateur du PC";
  }
  if (error.code === "ENOSPC") return "plus assez de place sur le disque";
  if (error.code === "EXDEV") return "impossible de déplacer un dossier entier vers un autre disque";
  return error.message;
}

async function organizeFiles({
  sourcePath,
  targetPath = sourcePath,
  folders,
  dryRun = false,
  skipFreshNames = false,
  freshGraceMs = FRESH_NAME_GRACE_MS,
  minAgeMs = 0,
  exclusions = [],
  trash = null,
  sortFolders = false,
  keepFolders = [],
  catchAll = false,
  trashItem = null,
  onProgress = null,
  shouldStop = null,
  now = Date.now(),
}) {
  try {
    await fs.access(sourcePath);
    const sourceStats = await fs.stat(sourcePath);
    if (!sourceStats.isDirectory()) {
      return { success: false, error: "L'emplacement n'est pas un dossier" };
    }

    const files = await fs.readdir(sourcePath);
    const siblingNames = new Set(files.map((name) => name.toLowerCase()));
    const boxNames = new Set(
      [...folders.map((folder) => String(folder.name)), FOLDERS_BOX, CATCH_ALL_BOX].map((name) =>
        name.toLowerCase()
      )
    );
    const trashRule = trash && trash.enabled && (dryRun || trashItem) ? trash : null;
    const detectDuplicates = dryRun || Boolean(trashItem);
    const madeDirs = new Set();
    const errors = [];
    const movements = [];
    const plan = [];
    const unmatched = [];
    const waiting = [];
    const excluded = [];
    const toTrash = [];
    const keptFolders = [];
    let processedFiles = 0;
    let totalFiles = 0;
    let postponedFiles = 0;
    let trashedFiles = 0;
    let duplicateFiles = 0;
    let stopped = false;
    let index = 0;

    const sendToTrash = async (file, filePath, extra = {}) => {
      try {
        await trashItem(filePath);
        movements.push({
          source: filePath,
          destination: "",
          trashed: true,
          ...extra,
          timestamp: new Date().toISOString(),
        });
        processedFiles++;
        trashedFiles++;
        return true;
      } catch {
        errors.push(`${file} : envoi à la Corbeille impossible`);
        return false;
      }
    };

    for (const file of files) {
      if (shouldStop && shouldStop()) {
        stopped = true;
        break;
      }
      if (onProgress && index % PROGRESS_STEP === 0) onProgress(index, files.length);
      index++;

      const filePath = path.join(sourcePath, file);
      const fileNameLower = file.toLowerCase();

      if (isIgnoredFile(fileNameLower, siblingNames)) continue;

      let stats;
      try {
        stats = await fs.stat(filePath);
      } catch (error) {
        if (error.code === "ENOENT") continue;
        totalFiles++;
        errors.push(`${file} : ${describeMoveError(error)}`);
        continue;
      }

      const isFolder = stats.isDirectory();
      if (isFolder) {
        if (!sortFolders || boxNames.has(fileNameLower) || fileNameLower.startsWith("$")) continue;
        if (keepFolders.some((kept) => containsPath(filePath, kept))) continue;
        const link = await fs.lstat(filePath).catch(() => null);
        if (!link || link.isSymbolicLink()) continue;
      } else if (!stats.isFile()) continue;

      if (matchesExclusion(file, exclusions)) {
        excluded.push(file);
        continue;
      }
      if (
        !isFolder &&
        skipFreshNames &&
        FRESH_NAME_PREFIXES.some((prefix) => fileNameLower.startsWith(prefix)) &&
        Date.now() - stats.birthtimeMs < freshGraceMs
      ) {
        postponedFiles++;
        continue;
      }
      const age = now - arrivalTime(stats);
      const young = minAgeMs > 0 && age < minAgeMs;

      if (isFolder) {
        if (await isProjectFolder(filePath).catch(() => true)) {
          keptFolders.push(file);
          continue;
        }
        if (young) {
          waiting.push({ file, remainingMs: minAgeMs - age });
          continue;
        }
        totalFiles++;
        if (dryRun) {
          plan.push({ file, folder: FOLDERS_BOX, isFolder: true });
          continue;
        }
        const folderDest = path.join(targetPath, FOLDERS_BOX, file);
        try {
          if (await exists(folderDest)) {
            throw new Error("un dossier du même nom existe déjà dans la boîte Dossiers");
          }
          await fs.mkdir(path.dirname(folderDest), { recursive: true });
          await fs.rename(filePath, folderDest);
          movements.push({
            source: filePath,
            destination: folderDest,
            folder: true,
            timestamp: new Date().toISOString(),
          });
          processedFiles++;
        } catch (error) {
          errors.push(`${file} : ${describeMoveError(error)}`);
        }
        continue;
      }

      totalFiles++;

      if (
        !young &&
        trashRule &&
        trashRule.extensions.includes(path.extname(fileNameLower)) &&
        age >= trashRule.days * DAY_MS
      ) {
        if (dryRun) toTrash.push(file);
        else await sendToTrash(file, filePath);
        continue;
      }

      const targetFolder =
        findTargetFolder(file, folders, stats.size) || (catchAll ? { name: CATCH_ALL_BOX } : null);
      if (!targetFolder) {
        unmatched.push(file);
        continue;
      }
      if (young) {
        totalFiles--;
        waiting.push({ file, remainingMs: minAgeMs - age });
        continue;
      }

      const box = boxDirectory(targetFolder, targetPath, sourcePath);
      if (!box) {
        errors.push(
          targetFolder.destination === undefined
            ? `${file} : nom de boîte refusé « ${targetFolder.name} »`
            : `${file} : destination refusée pour la boîte « ${targetFolder.name} »`
        );
        continue;
      }

      let targetDir = box.dir;
      if (targetFolder.organizeByDate) {
        const month = stats.mtime.toLocaleString("fr-FR", { month: "long" });
        targetDir = path.join(targetDir, stats.mtime.getFullYear().toString(), capitalize(month));
      }

      const destPath = path.join(targetDir, file);
      const collision = await exists(destPath);
      const duplicate =
        collision &&
        detectDuplicates &&
        (await isSameContent(filePath, stats.size, destPath).catch(() => false));

      if (dryRun) {
        plan.push({
          file,
          folder: targetFolder.name,
          ...(duplicate ? { duplicate: true } : {}),
          ...(targetFolder.destination === undefined ? {} : { destination: box.dir }),
        });
        continue;
      }

      if (duplicate) {
        if (await sendToTrash(file, filePath, { duplicateOf: destPath })) duplicateFiles++;
        continue;
      }

      const fileMovements = [];
      try {
        if (!madeDirs.has(targetDir)) {
          await fs.mkdir(targetDir, { recursive: true });
          madeDirs.add(targetDir);
        }

        if (collision) {
          const oldPath = await freeOldName(destPath);
          await safeMove(destPath, oldPath);
          fileMovements.push({ source: destPath, destination: oldPath });
        }

        try {
          await safeMove(filePath, destPath);
        } catch (moveError) {
          for (const m of fileMovements) {
            await fs.rename(m.destination, m.source).catch(() => {});
          }
          throw moveError;
        }

        fileMovements.push({
          source: filePath,
          destination: destPath,
          ...(box.root === undefined ? {} : { root: box.root }),
        });
        const timestamp = new Date().toISOString();
        movements.push(...fileMovements.map((m) => ({ ...m, timestamp })));
        processedFiles++;
      } catch (error) {
        errors.push(`${file} : ${describeMoveError(error)}`);
      }
    }

    if (onProgress) onProgress(index, files.length);

    return {
      success: true,
      result: {
        totalFiles,
        processedFiles,
        postponedFiles,
        trashedFiles,
        duplicateFiles,
        waiting,
        movements,
        errors: errors.length > 0 ? errors : undefined,
        ...(stopped ? { stopped: true } : {}),
        ...(dryRun ? { plan, unmatched, excluded, toTrash, keptFolders } : {}),
      },
    };
  } catch (error) {
    return { success: false, error: `Erreur organisation: ${error.message}` };
  }
}

async function findDesktopNotes(instancePath, folders, { userDesktop, publicDesktop, home }) {
  if (!userDesktop) return [];
  if (!samePath(instancePath, userDesktop)) {
    return home && samePath(instancePath, path.join(home, "Desktop"))
      ? [
          `Ton Bureau Windows se trouve maintenant dans ${userDesktop} (sauvegarde OneDrive). Ajoute ce dossier comme emplacement pour ranger ce que tu vois sur le Bureau.`,
        ]
      : [];
  }
  if (!publicDesktop || samePath(publicDesktop, userDesktop)) return [];
  const preview = await organizeFiles({ sourcePath: publicDesktop, folders, dryRun: true });
  const count = preview.success ? preview.result.plan.length : 0;
  if (count === 0) return [];
  const files =
    count > 1
      ? `${count} fichiers affichés sur ton Bureau se trouvent`
      : "1 fichier affiché sur ton Bureau se trouve";
  return [
    `${files} en réalité dans le Bureau public (${publicDesktop}), commun à tous les comptes du PC : ce rangement n'y touche pas. Pour les ranger aussi, active « Ranger aussi les raccourcis communs (Bureau public) » sur cet emplacement. Windows peut y refuser le déplacement sans droits administrateur.`,
  ];
}

async function restoreMovements(movements) {
  const restored = [];
  const failed = [];
  const missing = [];
  const trashed = movements.filter((m) => m.trashed);
  for (const m of movements.filter((candidate) => !candidate.trashed).reverse()) {
    if (!(await exists(m.destination))) {
      missing.push(m);
      continue;
    }
    try {
      if (await exists(m.source)) {
        throw new Error("un fichier du même nom existe déjà à l'emplacement d'origine");
      }
      await fs.mkdir(path.dirname(m.source), { recursive: true });
      if (m.folder) await fs.rename(m.destination, m.source);
      else await safeMove(m.destination, m.source, 0);
      restored.push(m);
    } catch (error) {
      failed.push({ ...m, error: describeMoveError(error) });
    }
  }
  await removeEmptyBoxFolders(restored);
  return { restored, failed: failed.reverse(), missing: missing.reverse(), trashed };
}

function countSortedFiles(movements) {
  return movements.filter((m) => m.trashed || path.dirname(m.source) !== path.dirname(m.destination))
    .length;
}

async function removeEmptyBoxFolders(movements) {
  const dirs = new Set();
  for (const m of movements) {
    const root = typeof m.root === "string" ? m.root : path.dirname(m.source);
    let dir = path.dirname(m.destination);
    while (dir !== root && dir.startsWith(root + path.sep)) {
      dirs.add(dir);
      dir = path.dirname(dir);
    }
  }
  const deepestFirst = [...dirs].sort((a, b) => b.length - a.length);
  for (const dir of deepestFirst) {
    await fs.rmdir(dir).catch(() => {});
  }
}

module.exports = {
  organizeFiles,
  findDesktopNotes,
  samePath,
  restoreMovements,
  countSortedFiles,
  toSortRules,
  isSafeFolderName,
  matchesExclusion,
  exists,
  FRESH_NAME_GRACE_MS,
};
