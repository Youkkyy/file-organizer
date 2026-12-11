const { app, ipcMain, dialog, nativeTheme, shell, Notification } = require("electron");
const fs = require("fs").promises;
const fsNative = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const store = require("./store.cjs");
const { isProtectedPath } = require("./pathUtils.cjs");
const { isValidAppData, isValidDestination, toBackup, parseBackup } = require("./validation.cjs");
const { getUpdater } = require("./updater.cjs");
const { createBackgroundNotifier } = require("./backgroundNotifier.cjs");
const {
  organizeFiles,
  findDesktopNotes,
  samePath,
  restoreMovements,
  countSortedFiles,
  toSortRules,
  exists,
  FRESH_NAME_GRACE_MS,
} = require("./fileOperations.cjs");

const INDEX_URL = pathToFileURL(path.join(__dirname, "../renderer/index.html")).href;
const WATCH_DELAY_MS = 5000;
const MAX_IMPORT_BYTES = 1024 * 1024;
const PAUSE_MS = 60 * 60 * 1000;
const MAX_TIMER_MS = 2 ** 31 - 1;
const MAX_JOURNAL_ENTRIES = 5000;
const KNOWN_FOLDERS = [
  "home",
  "desktop",
  "documents",
  "downloads",
  "music",
  "pictures",
  "videos",
  "appData",
  "userData",
  "exe",
];
const PROTECTED_PATH_ERROR =
  "Ce dossier appartient à Windows ou à tes programmes : y ranger des fichiers pourrait les casser. Choisis un dossier personnel (Bureau, Téléchargements, Documents…).";

const activeWatchers = new Map();
const watcherTimers = new Map();
const runningInstances = new Set();
const postponedTimers = new Map();
const lastBackgroundErrors = new Map();
const stopRequests = new Set();
const pausedPending = new Set();
let pausedUntil = 0;
let pauseTimer = null;
let pauseListener = () => {};
let getMainWindow = () => null;
let showMainWindow = () => {};
let shownNotification = null;

const notifyBackgroundRun = createBackgroundNotifier(({ title, body }) => {
  if (!Notification.isSupported()) return;
  const window = getMainWindow();
  if (window && !window.isDestroyed() && window.isVisible() && window.isFocused()) return;
  shownNotification = new Notification({ title, body });
  shownNotification.on("click", () => showMainWindow());
  shownNotification.show();
});

function assertId(id) {
  if (!Number.isSafeInteger(id)) throw new Error("Identifiant invalide");
  return id;
}

function isTrustedSender(event) {
  const url = event.senderFrame && event.senderFrame.url;
  return typeof url === "string" && url.split(/[?#]/)[0] === INDEX_URL;
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isTrustedSender(event)) throw new Error("Expéditeur IPC refusé");
    return fn(...args);
  });
}

function sendToWindow(channel, ...args) {
  const window = getMainWindow();
  if (window && !window.isDestroyed()) window.webContents.send(channel, ...args);
}

function knownPath(name) {
  try {
    return app.getPath(name);
  } catch {
    return null;
  }
}

function foldersToKeep(data) {
  const boxes = [data.folders, ...data.instances.map((i) => i.customFolders || [])].flat();
  return [
    ...KNOWN_FOLDERS.map(knownPath),
    ...data.instances.map((i) => i.path),
    ...boxes.map((box) => box.destination),
  ].filter((target) => typeof target === "string" && path.isAbsolute(target));
}

function pauseState() {
  const paused = Date.now() < pausedUntil;
  return { paused, until: paused ? pausedUntil : null };
}

function setPause(paused) {
  clearTimeout(pauseTimer);
  pausedUntil = paused ? Date.now() + PAUSE_MS : 0;
  if (paused) {
    pauseTimer = setTimeout(() => setPause(false), PAUSE_MS);
  } else {
    for (const instanceId of pausedPending) scheduleWatcherRun(instanceId);
    pausedPending.clear();
  }
  const state = pauseState();
  sendToWindow("pause-changed", state);
  pauseListener(state);
  return state;
}

async function findInstance(instanceId) {
  const data = await store.readAppData();
  const instance = data.instances.find((i) => i.id === instanceId);
  if (!instance) throw new Error("Emplacement introuvable");
  if (isProtectedPath(instance.path)) throw new Error(PROTECTED_PATH_ERROR);
  return { data, instance };
}

async function checkInstancePath(target) {
  if (typeof target !== "string" || !path.isAbsolute(target)) {
    return { ok: false, error: "Chemin de dossier invalide" };
  }
  const stats = await fs.stat(target).catch(() => null);
  if (!stats || !stats.isDirectory()) {
    return { ok: false, error: "Seul un dossier peut être ajouté comme emplacement" };
  }
  if (isProtectedPath(target)) return { ok: false, error: PROTECTED_PATH_ERROR };
  return { ok: true, path: path.resolve(target) };
}

function notifyOrganized(instanceId, errors = []) {
  sendToWindow("instance-organized", instanceId, errors);
}

function desktopLocations() {
  return {
    userDesktop: app.getPath("desktop"),
    publicDesktop: process.env.PUBLIC ? path.join(process.env.PUBLIC, "Desktop") : null,
    home: app.getPath("home"),
  };
}

async function publicDesktopSource(instance, instances) {
  const { userDesktop, publicDesktop } = desktopLocations();
  if (instance.includePublicDesktop !== true || !publicDesktop) return null;
  if (!samePath(instance.path, userDesktop) || samePath(publicDesktop, userDesktop)) return null;
  if (isProtectedPath(publicDesktop)) return null;
  if (instances.some((i) => samePath(i.path, publicDesktop))) return null;
  const stats = await fs.stat(publicDesktop).catch(() => null);
  return stats && stats.isDirectory() ? publicDesktop : null;
}

function mergeResults(own, shared) {
  if (!shared.success) {
    return { ...own, errors: [...(own.errors || []), `Bureau public : ${shared.error}`] };
  }
  const other = shared.result;
  const errors = [...(own.errors || []), ...(other.errors || [])];
  const merged = { ...own, errors: errors.length > 0 ? errors : undefined };
  for (const key of ["totalFiles", "processedFiles", "postponedFiles", "trashedFiles", "duplicateFiles"]) {
    merged[key] = own[key] + other[key];
  }
  for (const key of ["movements", "waiting", "plan", "unmatched", "excluded", "toTrash", "keptFolders"]) {
    if (own[key]) merged[key] = [...own[key], ...(other[key] || [])];
  }
  return merged;
}

function schedulePostponedRun(instanceId, delayMs) {
  clearTimeout(postponedTimers.get(instanceId));
  const timer = setTimeout(async () => {
    postponedTimers.delete(instanceId);
    const result = await organizeInstance(instanceId, { background: true });
    if (!result.success) console.error(`Rangement différé ${instanceId}: ${result.error}`);
  }, Math.min(delayMs, MAX_TIMER_MS));
  postponedTimers.set(instanceId, timer);
}

function reportBackgroundRun(
  instanceId,
  instance,
  { movements, errors = [], postponedFiles, waiting = [] }
) {
  const signature = errors.join("\n");
  const newErrors = signature !== (lastBackgroundErrors.get(instanceId) || "") ? errors : [];
  lastBackgroundErrors.set(instanceId, signature);
  if (movements.length > 0 || newErrors.length > 0) {
    notifyOrganized(instanceId, newErrors);
    notifyBackgroundRun(instance.path, countSortedFiles(movements), newErrors.length);
  }
  const delays = waiting.map((entry) => entry.remainingMs + WATCH_DELAY_MS);
  if (postponedFiles > 0) delays.push(FRESH_NAME_GRACE_MS + WATCH_DELAY_MS);
  if (delays.length > 0) schedulePostponedRun(instanceId, Math.min(...delays));
}

async function organizeInstance(
  instanceId,
  { background = false, dryRun = false, force = false } = {}
) {
  if (background && !force && pauseState().paused) {
    pausedPending.add(instanceId);
    return { success: true, paused: true };
  }
  if (runningInstances.has(instanceId)) {
    return { success: false, error: "Un rangement est déjà en cours pour cet emplacement" };
  }
  runningInstances.add(instanceId);
  try {
    const { data, instance } = await findInstance(instanceId);
    if (!dryRun && instance.needsPreview === true) {
      if (background) return { success: true, skipped: true };
      return {
        success: false,
        error: "Regarde d'abord l'aperçu de cet emplacement : rien ne bouge avant ton accord.",
      };
    }
    const folders = toSortRules(instance, data.folders);
    const shared = {
      folders,
      skipFreshNames: background,
      dryRun,
      minAgeMs: instance.minAgeMs || 0,
      exclusions: Array.isArray(instance.exclusions) ? instance.exclusions : [],
      catchAll: instance.catchAll === true,
      trashItem: (target) => shell.trashItem(target),
      shouldStop: () => stopRequests.has(instanceId),
    };
    const result = await organizeFiles({
      ...shared,
      sourcePath: instance.path,
      trash: instance.trash || null,
      sortFolders: instance.sortFolders === true,
      keepFolders: foldersToKeep(data),
      onProgress:
        background || dryRun
          ? null
          : (done, total) => sendToWindow("organize-progress", instanceId, done, total),
    });
    if (!result.success) return result;
    const publicSource = await publicDesktopSource(instance, data.instances);
    if (publicSource && !result.result.stopped) {
      result.result = mergeResults(
        result.result,
        await organizeFiles({ ...shared, sourcePath: publicSource, targetPath: instance.path })
      );
    }
    if (result.result.movements.length > 0) {
      await store.recordMovements(instanceId, result.result.movements);
    }
    if (background) {
      reportBackgroundRun(instanceId, instance, result.result);
    } else {
      const places = desktopLocations();
      const handled =
        publicSource ||
        !places.publicDesktop ||
        data.instances.some((i) => samePath(i.path, places.publicDesktop));
      result.result.notes = await findDesktopNotes(instance.path, folders, {
        ...places,
        publicDesktop: handled ? null : places.publicDesktop,
      }).catch(() => []);
    }
    return result;
  } catch (error) {
    return { success: false, error: error.message };
  } finally {
    runningInstances.delete(instanceId);
    stopRequests.delete(instanceId);
  }
}

async function organizeAll() {
  const { instances } = await store.readAppData();
  let moved = 0;
  for (const instance of instances) {
    const result = await organizeInstance(instance.id, { background: true, force: true });
    if (!result.success) console.error(`Rangement ${instance.id}: ${result.error}`);
    else if (result.result) moved += result.result.movements.length;
  }
  if (moved === 0 && Notification.isSupported()) {
    shownNotification = new Notification({
      title: "FileOrganizer",
      body: "Rien à ranger pour l'instant.",
    });
    shownNotification.show();
  }
  return moved;
}

function stopWatcher(instanceId) {
  clearTimeout(watcherTimers.get(instanceId));
  watcherTimers.delete(instanceId);
  const watcher = activeWatchers.get(instanceId);
  if (watcher) {
    watcher.close();
    activeWatchers.delete(instanceId);
  }
}

function scheduleWatcherRun(instanceId) {
  clearTimeout(watcherTimers.get(instanceId));
  const timer = setTimeout(async () => {
    watcherTimers.delete(instanceId);
    if (runningInstances.has(instanceId)) {
      scheduleWatcherRun(instanceId);
      return;
    }
    const result = await organizeInstance(instanceId, { background: true });
    if (!result.success) console.error(`Sentinelle ${instanceId}: ${result.error}`);
  }, WATCH_DELAY_MS);
  watcherTimers.set(instanceId, timer);
}

async function startWatcher(instanceId) {
  const { data, instance } = await findInstance(instanceId);
  stopWatcher(instanceId);
  const stats = await fs.stat(instance.path).catch(() => null);
  if (!stats || !stats.isDirectory()) {
    throw new Error("Impossible de surveiller ce dossier (introuvable ?)");
  }
  const publicSource = await publicDesktopSource(instance, data.instances);
  const watchers = [];
  const closeAll = () => watchers.forEach((watcher) => watcher.close());
  try {
    for (const watched of [instance.path, publicSource].filter(Boolean)) {
      watchers.push(
        fsNative.watch(watched, { recursive: false }, (eventType, filename) => {
          if (filename && filename !== "desktop.ini" && !filename.endsWith(".tmp")) {
            scheduleWatcherRun(instanceId);
          }
        })
      );
    }
  } catch {
    closeAll();
    throw new Error("Impossible de surveiller ce dossier (accès refusé ?)");
  }
  for (const watcher of watchers) {
    watcher.on("error", (e) => {
      console.error(`Erreur Sentinelle ${instanceId}:`, e);
      stopWatcher(instanceId);
    });
  }
  activeWatchers.set(instanceId, { close: closeAll });
  scheduleWatcherRun(instanceId);
}

function syncWithAppData({ instances }) {
  const watched = new Set(instances.filter((i) => i.watchMode).map((i) => i.id));
  for (const id of [...activeWatchers.keys(), ...watcherTimers.keys()]) {
    if (!watched.has(id)) stopWatcher(id);
  }
  if (!app.isPackaged) return;
  const openAtLogin = instances.some((i) => i.watchMode || i.autoClean);
  app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: ["--hidden"] });
}

async function runAutoClean() {
  const { instances } = await store.readAppData();
  for (const instance of instances.filter((i) => i.autoClean)) {
    const result = await organizeInstance(instance.id, { background: true });
    if (!result.success) console.error(`Auto-clean ${instance.id}: ${result.error}`);
  }
}

async function readHistorySummary() {
  const history = await store.readHistory();
  const summary = {};
  for (const instanceId of Object.keys(history)) {
    const runs = await store.readRuns(instanceId);
    const last = runs.at(-1);
    if (!last) continue;
    summary[instanceId] = {
      runs: runs.length,
      timestamp: typeof last.timestamp === "string" ? last.timestamp : null,
      files: countSortedFiles(last.movements),
    };
  }
  return summary;
}

async function withInstanceLock(instanceId, task) {
  if (runningInstances.has(instanceId)) {
    return { success: false, error: "Un rangement est en cours pour cet emplacement" };
  }
  runningInstances.add(instanceId);
  try {
    return await task();
  } finally {
    runningInstances.delete(instanceId);
  }
}

function restoreInstance(instanceId) {
  stopWatcher(instanceId);
  clearTimeout(postponedTimers.get(instanceId));
  postponedTimers.delete(instanceId);
  return withInstanceLock(instanceId, async () => {
    const runs = await store.readRuns(instanceId);
    const last = runs.at(-1);
    if (!last) {
      return { success: false, error: "Aucun rangement à annuler pour cet emplacement" };
    }
    const { restored, failed, missing, trashed } = await restoreMovements(last.movements);
    await store.replaceLastRun(
      instanceId,
      failed.map(({ error, ...m }) => m)
    );
    return {
      success: true,
      restored: countSortedFiles(restored),
      missing: countSortedFiles(missing),
      trashed: trashed.length,
      failed: failed.map((f) => ({ file: path.basename(f.destination), error: f.error })),
    };
  });
}

async function readJournal() {
  const [history, data] = await Promise.all([store.readHistory(), store.readAppData()]);
  const entries = [];
  for (const key of Object.keys(history)) {
    const instance = data.instances.find((i) => String(i.id) === key);
    for (const run of await store.readRuns(key)) {
      for (const m of run.movements) {
        entries.push({
          instanceId: Number(key),
          instancePath: instance ? instance.path : null,
          run: run.timestamp,
          source: m.source,
          destination: m.destination,
          trashed: m.trashed === true,
          folder: m.folder === true,
          timestamp: typeof m.timestamp === "string" ? m.timestamp : run.timestamp,
        });
      }
    }
  }
  entries.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  return entries.slice(0, MAX_JOURNAL_ENTRIES);
}

async function findJournalMovement(ref) {
  const valid =
    Boolean(ref) &&
    Number.isSafeInteger(ref.instanceId) &&
    [ref.run, ref.source, ref.destination].every((value) => typeof value === "string");
  if (!valid) throw new Error("Entrée du journal invalide");
  const matches = (m) => m.source === ref.source && m.destination === ref.destination;
  const run = (await store.readRuns(ref.instanceId)).find((r) => r.timestamp === ref.run);
  const movement = run && run.movements.find(matches);
  if (!movement) throw new Error("Entrée introuvable dans le journal");
  return { movement, matches };
}

async function revealJournalItem(ref) {
  try {
    const { movement } = await findJournalMovement(ref);
    if (movement.trashed) {
      return { success: false, error: "Ce fichier est dans la Corbeille Windows." };
    }
    if (!(await exists(movement.destination))) {
      return { success: false, error: "Fichier introuvable : il a été déplacé ou supprimé depuis." };
    }
    shell.showItemInFolder(movement.destination);
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function restoreJournalItem(ref) {
  try {
    const { movement, matches } = await findJournalMovement(ref);
    if (movement.trashed) {
      return {
        success: false,
        error: "Ce fichier est dans la Corbeille Windows : ouvre la Corbeille pour le restaurer.",
      };
    }
    return await withInstanceLock(ref.instanceId, async () => {
      const { failed, missing } = await restoreMovements([movement]);
      if (failed.length > 0) return { success: false, error: failed[0].error };
      await store.removeMovement(ref.instanceId, ref.run, matches);
      if (missing.length > 0) {
        return { success: false, error: "Fichier introuvable : il a été déplacé ou supprimé depuis." };
      }
      return { success: true, source: movement.source };
    });
  } catch (error) {
    return { success: false, error: error.message };
  }
}

function setupIpcHandlers(getWindow, showWindow) {
  getMainWindow = getWindow;
  showMainWindow = showWindow;

  handle("read-app-data", async () => {
    const data = await store.readAppData();
    const recoveredFrom = store.takeRecoveredFrom();
    return recoveredFrom ? { ...data, recoveredFrom } : data;
  });

  handle("save-app-data", async (data) => {
    if (!isValidAppData(data)) throw new Error("Données invalides");
    await store.saveAppData(data);
    syncWithAppData(data);
    return { success: true };
  });

  handle("set-theme-source", (source) => {
    if (!["system", "light", "dark"].includes(source)) throw new Error("Thème invalide");
    nativeTheme.themeSource = "system";
    const systemScheme = nativeTheme.shouldUseDarkColors ? "dark" : "light";
    nativeTheme.themeSource = source;
    return systemScheme;
  });

  handle("organize-instance", (instanceId) => organizeInstance(assertId(instanceId)));

  handle("stop-organize", (instanceId) => {
    if (runningInstances.has(assertId(instanceId))) stopRequests.add(instanceId);
    return { success: true };
  });

  handle("read-journal", readJournal);
  handle("reveal-journal-item", revealJournalItem);
  handle("restore-journal-item", restoreJournalItem);

  handle("read-pause-state", pauseState);
  handle("set-pause", (paused) => setPause(paused === true));

  handle("read-update-state", () => getUpdater().getState());
  handle("check-for-updates", () => getUpdater().check());
  handle("install-update", () => getUpdater().install());

  handle("check-destination", (target) => {
    if (typeof target !== "string" || !path.isAbsolute(target)) {
      return { ok: false, error: "Indique le chemin complet du dossier, lettre du disque comprise." };
    }
    return isValidDestination(target)
      ? { ok: true, path: path.resolve(target) }
      : { ok: false, error: PROTECTED_PATH_ERROR };
  });

  handle("preview-instance", (instanceId) => organizeInstance(assertId(instanceId), { dryRun: true }));

  handle("restore-instance", (instanceId) => restoreInstance(assertId(instanceId)));

  handle("read-history-summary", readHistorySummary);

  handle("clear-history", (instanceId) =>
    store.clearHistory(instanceId === undefined ? undefined : assertId(instanceId))
  );

  handle("toggle-watcher", async (instanceId, enabled) => {
    assertId(instanceId);
    try {
      if (enabled) await startWatcher(instanceId);
      else stopWatcher(instanceId);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  handle("open-instance-folder", async (instanceId) => {
    try {
      const { instance } = await findInstance(assertId(instanceId));
      const check = await checkInstancePath(instance.path);
      if (!check.ok) return { success: false, error: "Dossier introuvable" };
      const failure = await shell.openPath(check.path);
      return failure ? { success: false, error: failure } : { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  handle("show-directory-picker", async () => {
    const result = await dialog.showOpenDialog(getWindow(), { properties: ["openDirectory"] });
    return { canceled: result.canceled, filePath: result.filePaths[0] };
  });

  handle("check-instance-path", checkInstancePath);

  handle("read-desktop-paths", () => {
    const { userDesktop, publicDesktop } = desktopLocations();
    return { userDesktop, publicDesktop, downloads: knownPath("downloads") };
  });

  handle("export-settings", async () => {
    const result = await dialog.showSaveDialog(getWindow(), {
      defaultPath: `file-organizer-settings-${new Date().toISOString().split("T")[0]}.json`,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    const backup = toBackup(await store.readAppData());
    await fs.writeFile(result.filePath, JSON.stringify(backup, null, 2), "utf8");
    return { canceled: false };
  });

  handle("import-settings", async () => {
    const result = await dialog.showOpenDialog(getWindow(), {
      filters: [{ name: "JSON", extensions: ["json"] }],
      properties: ["openFile"],
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const stats = await fs.stat(result.filePaths[0]);
    if (stats.size > MAX_IMPORT_BYTES) throw new Error("Fichier trop volumineux");
    let settings;
    try {
      settings = JSON.parse(await fs.readFile(result.filePaths[0], "utf8"));
    } catch {
      throw new Error("Format invalide");
    }
    const backup = parseBackup(settings);
    const instances = [];
    const missing = [];
    for (const candidate of backup.instances || []) {
      const check = await checkInstancePath(candidate.path);
      if (check.ok) instances.push({ ...candidate, path: check.path });
      else missing.push(candidate.path);
    }
    return {
      canceled: false,
      folders: backup.folders,
      instances: backup.instances ? instances : null,
      missing,
    };
  });
}

module.exports = {
  setupIpcHandlers,
  runAutoClean,
  syncWithAppData,
  organizeAll,
  setPause,
  pauseState,
  sendToWindow,
  onPauseChange: (listener) => {
    pauseListener = listener;
  },
};
