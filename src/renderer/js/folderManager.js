import { commonExtensions, starterBoxes, EXTENSION_FORMAT } from "./commonExtensions.js";

const BUSY_STATUSES = ["cleaning", "restoring"];
const HUE_COUNT = 8;
const MAX_SIZE_MB = 1024 * 1024;
const MAX_EXCLUSIONS = 500;
const HOUR_MS = 60 * 60 * 1000;

export const MIN_AGE_CHOICES = [
  { value: 0, label: "Aucun délai", short: "" },
  { value: HOUR_MS, label: "1 heure", short: "1 h" },
  { value: 24 * HOUR_MS, label: "1 jour", short: "1 jour" },
  { value: 7 * 24 * HOUR_MS, label: "1 semaine", short: "1 semaine" },
];

export const DEFAULT_TRASH = { enabled: false, extensions: [".exe", ".msi", ".zip", ".rar", ".7z"], days: 30 };

function boxOptions(source) {
  const options = {};
  if (typeof source.destination === "string" && source.destination.trim() !== "") {
    options.destination = source.destination.trim();
  }
  for (const key of ["minSizeMb", "maxSizeMb"]) {
    const size = Number(source[key]);
    if (Number.isFinite(size) && size > 0 && size <= MAX_SIZE_MB) options[key] = size;
  }
  return options;
}

function setBoxOptions(folder, source) {
  for (const key of ["destination", "minSizeMb", "maxSizeMb"]) delete folder[key];
  return Object.assign(folder, boxOptions(source));
}

function isSized(folder) {
  return folder.minSizeMb > 0 || folder.maxSizeMb > 0;
}

function copyFolder(folder) {
  return {
    id: folder.id,
    name: folder.name,
    icon: folder.icon,
    extensions: [...(folder.extensions || [])],
    keywords: [...(folder.keywords || [])],
    organizeByDate: Boolean(folder.organizeByDate),
    ...boxOptions(folder),
  };
}

function pathKey(target) {
  const trimmed = String(target).replace(/[\\/]+$/, "");
  return trimmed.replaceAll("/", "\\").toLowerCase();
}

function withArrays(folder) {
  folder.extensions = (Array.isArray(folder.extensions) ? folder.extensions : [])
    .map((ext) => String(ext).toLowerCase())
    .filter((ext) => EXTENSION_FORMAT.test(ext));
  folder.keywords = Array.isArray(folder.keywords) ? folder.keywords : [];
  return folder;
}

export class FolderManager {
  constructor() {
    this.folders = [];
    this.instances = [];
    this.history = {};
    this.desktop = {};
    this.maxFolders = 200;
    this.lastId = 0;
  }

  nextId() {
    this.lastId = Math.max(Date.now(), this.lastId + 1);
    return this.lastId;
  }

  isBusy(instance) {
    return BUSY_STATUSES.includes(instance.status);
  }

  async loadFromFile() {
    const data = await window.electron.readAppData();
    this.desktop = await window.electron.readDesktopPaths().catch(() => ({}));
    this.folders = (Array.isArray(data.folders) ? data.folders : []).map(withArrays);
    this.instances = Array.isArray(data.instances) ? data.instances : [];
    this.instances.forEach((instance) => {
      instance.status = "active";
      if (Array.isArray(instance.customFolders)) instance.customFolders.forEach(withArrays);
    });

    const watcherErrors = [];
    for (const instance of this.instances.filter((i) => i.watchMode)) {
      const result = await window.electron.toggleWatcher(instance.id, true);
      if (!result.success) {
        instance.watchMode = false;
        watcherErrors.push(`${instance.path} : ${result.error}`);
      }
    }
    if (watcherErrors.length > 0) await this.saveToFile();
    await this.refreshHistory();

    return { recoveredFrom: data.recoveredFrom, watcherErrors };
  }

  async refreshHistory() {
    try {
      this.history = await window.electron.readHistorySummary();
    } catch {
      this.history = {};
    }
  }

  lastRun(instanceId) {
    return this.history[instanceId] || null;
  }

  async saveToFile() {
    await window.electron.saveAppData({
      folders: this.folders,
      instances: this.instances,
    });
  }

  async exportSettings() {
    const result = await window.electron.exportSettings();
    return { success: !result.canceled };
  }

  importedFolder(raw, index, id) {
    if (!raw || typeof raw !== "object") throw new Error("Format invalide");
    const name = String(raw.name ?? "");
    this.validateFolderName(name);
    const extensions = (Array.isArray(raw.extensions) ? raw.extensions : []).map((ext) =>
      this.validateExtension(String(ext))
    );
    const keywords = (Array.isArray(raw.keywords) ? raw.keywords : [])
      .map((k) => String(k).trim().toLowerCase())
      .filter((k) => k.length > 0);
    const icon = typeof raw.icon === "string" && raw.icon.length <= 8 ? raw.icon : "folder";
    return {
      id,
      name,
      icon,
      hue: index % HUE_COUNT,
      extensions,
      keywords,
      organizeByDate: Boolean(raw.organizeByDate),
      createdAt: new Date().toISOString(),
      ...boxOptions(raw),
    };
  }

  async importSettings() {
    const result = await window.electron.importSettings();
    if (result.canceled) return { success: false };

    const newIds = new Map();
    const folders = result.folders.map((raw, index) => {
      const folder = this.importedFolder(raw, index, this.nextId());
      if (raw && Number.isSafeInteger(raw.id)) newIds.set(raw.id, folder.id);
      return folder;
    });

    if (folders.length > this.maxFolders) {
      throw new Error(`Limite de ${this.maxFolders} boîtes atteinte`);
    }
    folders.forEach((folder, index) => {
      this.assertNoExtensionConflict(folder.extensions, folders.slice(0, index), "", isSized(folder));
    });

    const imported = (result.instances || []).map((raw) => ({
      raw,
      customFolders: Array.isArray(raw.customFolders)
        ? raw.customFolders.map((box, index) =>
            copyFolder(this.importedFolder(box, index, newIds.get(box.id) ?? this.nextId()))
          )
        : folders.map(copyFolder),
    }));

    this.folders = folders;
    this.instances.forEach((instance) => {
      instance.customFolders = folders.map(copyFolder);
    });
    let added = 0;
    for (const { raw, customFolders } of imported) {
      let instance = this.instances.find((i) => pathKey(i.path) === pathKey(raw.path));
      if (!instance) {
        instance = {
          id: this.nextId(),
          path: raw.path,
          status: "active",
          lastCleanup: null,
          createdAt: new Date().toISOString(),
          needsPreview: true,
        };
        this.instances.push(instance);
        added++;
      }
      const { path: ignoredPath, customFolders: ignoredFolders, ...options } = raw;
      Object.assign(instance, { autoClean: false, watchMode: false }, options, { customFolders });
    }
    await this.saveToFile();

    const watcherErrors = [];
    for (const instance of this.instances.filter((i) => i.watchMode)) {
      const started = await window.electron.toggleWatcher(instance.id, true);
      if (!started.success) {
        instance.watchMode = false;
        watcherErrors.push(`${instance.path} : ${started.error}`);
      }
    }
    if (watcherErrors.length > 0) await this.saveToFile();
    return {
      success: true,
      instances: result.instances ? imported.length : null,
      added,
      missing: result.missing || [],
      watcherErrors,
    };
  }

  validateExtension(extension) {
    const normalized = extension.startsWith(".")
      ? extension.toLowerCase()
      : `.${extension.toLowerCase()}`;
    if (!EXTENSION_FORMAT.test(normalized)) throw new Error("Format d'extension invalide");
    return normalized;
  }

  validateFolderName(name) {
    const invalidChars = /[<>:"/\\|?*\x00-\x1F]/;
    const reservedNames = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;

    if (!name || name.trim().length === 0) {
      throw new Error("Le nom de la boîte ne peut pas être vide");
    }
    if (name.length > 255) {
      throw new Error("Le nom de la boîte est trop long (maximum 255 caractères)");
    }
    if (invalidChars.test(name)) {
      throw new Error('Le nom contient des caractères non autorisés (< > : " / \\ | ? *)');
    }
    if (reservedNames.test(name)) {
      throw new Error("Ce nom est réservé par Windows et ne peut pas être utilisé");
    }
    if (name.endsWith(".") || name.endsWith(" ")) {
      throw new Error("Le nom ne peut pas se terminer par un point ou un espace");
    }
    return true;
  }

  assertNoExtensionConflict(extensions, otherFolders, scope, sized = false) {
    const conflicts = new Map();
    for (const ext of extensions) {
      const normalized = this.validateExtension(ext);
      const users = otherFolders.filter(
        (f) =>
          !sized &&
          !isSized(f) &&
          (f.extensions || []).some((e) => this.validateExtension(e) === normalized)
      );
      if (users.length > 0) conflicts.set(normalized, users.map((f) => f.name));
    }
    if (conflicts.size === 0) return;
    let message = `Ces types de fichiers sont déjà utilisés dans d'autres boîtes${scope} :\n`;
    for (const [ext, names] of conflicts) {
      message += `- ${ext} : déjà dans « ${names.join(" », « ")} »\n`;
    }
    throw new Error(message);
  }

  getCommonExtensions() {
    return commonExtensions;
  }

  leastUsedHue() {
    const counts = new Array(HUE_COUNT).fill(0);
    this.folders.forEach((folder) => {
      if (Number.isInteger(folder.hue)) counts[folder.hue % HUE_COUNT]++;
    });
    return counts.indexOf(Math.min(...counts));
  }

  freeExtensions(extensions, otherFolders) {
    const taken = new Set(otherFolders.flatMap((f) => f.extensions || []));
    return extensions.filter((ext) => !taken.has(ext));
  }

  insertFolder(name, selectedExtensions, icon, organizeByDate, keywords, options = {}) {
    if (this.folders.length >= this.maxFolders) {
      throw new Error(`Limite de ${this.maxFolders} boîtes atteinte`);
    }
    this.validateFolderName(name);
    if (this.folders.some((f) => f.name.toLowerCase() === name.toLowerCase())) {
      throw new Error(`Une boîte porte déjà le nom « ${name} »`);
    }
    this.assertNoExtensionConflict(selectedExtensions, this.folders, "", isSized(boxOptions(options)));

    const newFolder = {
      id: this.nextId(),
      name,
      icon,
      hue: this.leastUsedHue(),
      extensions: selectedExtensions.map((ext) => this.validateExtension(ext)),
      organizeByDate,
      keywords,
      createdAt: new Date().toISOString(),
      ...boxOptions(options),
    };
    this.folders.push(newFolder);
    this.instances.forEach((instance) => {
      if (!Array.isArray(instance.customFolders)) return;
      const copy = copyFolder(newFolder);
      if (!isSized(copy)) copy.extensions = this.freeExtensions(copy.extensions, instance.customFolders);
      instance.customFolders.push(copy);
    });
    return newFolder;
  }

  async addFolder(
    name,
    selectedExtensions,
    icon = "folder",
    organizeByDate = false,
    keywords = [],
    options = {}
  ) {
    const newFolder = this.insertFolder(name, selectedExtensions, icon, organizeByDate, keywords, options);
    await this.saveToFile();
    return newFolder;
  }

  async createStarterFolders() {
    const usedNames = new Set(this.folders.map((f) => f.name.toLowerCase()));
    const created = [];
    for (const box of starterBoxes) {
      if (usedNames.has(box.name.toLowerCase())) continue;
      const extensions = this.freeExtensions(box.extensions, this.folders);
      if (extensions.length === 0) continue;
      created.push(this.insertFolder(box.name, extensions, "folder", false, []));
    }
    if (created.length > 0) await this.saveToFile();
    return created;
  }

  async updateFolder(folderId, { options, ...updates }) {
    const folder = this.folders.find((f) => f.id === folderId);
    if (!folder) throw new Error("Boîte introuvable !");
    const sized = isSized(boxOptions(options || folder));
    if (updates.name !== undefined) {
      this.validateFolderName(updates.name);
      const lowered = updates.name.toLowerCase();
      if (this.folders.some((f) => f.id !== folderId && f.name.toLowerCase() === lowered)) {
        throw new Error(`Une boîte porte déjà le nom « ${updates.name} »`);
      }
    }

    let added = [];
    let removed = [];
    if (updates.extensions) {
      this.assertNoExtensionConflict(
        updates.extensions,
        this.folders.filter((f) => f.id !== folderId),
        "",
        sized
      );
      updates.extensions = updates.extensions.map((ext) => this.validateExtension(ext));
      const before = folder.extensions || [];
      added = updates.extensions.filter((ext) => !before.includes(ext));
      removed = before.filter((ext) => !updates.extensions.includes(ext));
    }

    Object.assign(folder, updates);
    if (options) setBoxOptions(folder, options);

    this.instances.forEach((instance) => {
      const customFolders = instance.customFolders || [];
      const instanceFolder = customFolders.find((f) => f.id === folderId);
      if (!instanceFolder) return;
      if (options) setBoxOptions(instanceFolder, options);
      if (updates.name) instanceFolder.name = updates.name;
      if (updates.icon) instanceFolder.icon = updates.icon;
      if (updates.extensions) {
        const kept = (instanceFolder.extensions || []).filter((ext) => !removed.includes(ext));
        const fresh = (sized ? added : this.freeExtensions(added, customFolders)).filter(
          (ext) => !kept.includes(ext)
        );
        instanceFolder.extensions = [...kept, ...fresh];
      }
      if (updates.keywords) instanceFolder.keywords = [...updates.keywords];
      if (updates.organizeByDate !== undefined) instanceFolder.organizeByDate = updates.organizeByDate;
    });

    await this.saveToFile();
    return folder;
  }

  async deleteFolder(folderId) {
    const index = this.folders.findIndex((f) => f.id === folderId);
    if (index === -1) throw new Error("Boîte introuvable");
    this.folders.splice(index, 1);
    this.instances.forEach((instance) => {
      if (Array.isArray(instance.customFolders)) {
        instance.customFolders = instance.customFolders.filter((f) => f.id !== folderId);
      }
    });
    await this.saveToFile();
  }

  searchFolders(query) {
    if (!query.trim()) return this.folders;
    const searchTerms = query.toLowerCase().split(" ");
    return this.folders.filter((folder) => {
      const keywordsStr = (folder.keywords || []).join(" ");
      const folderText = `${folder.name} ${folder.extensions.join(" ")} ${keywordsStr}`.toLowerCase();
      return searchTerms.every((term) => folderText.includes(term));
    });
  }

  findInstance(instanceId) {
    const instance = this.instances.find((i) => i.id === instanceId);
    if (!instance) throw new Error("Emplacement introuvable !");
    return instance;
  }

  ensureCustomFolders(instance) {
    if (!Array.isArray(instance.customFolders)) {
      instance.customFolders = this.folders.map(copyFolder);
    }
    return instance.customFolders;
  }

  instanceRules(instance) {
    return Array.isArray(instance.customFolders) ? instance.customFolders : this.folders;
  }

  async addInstance(path) {
    const check = await window.electron.checkInstancePath(path);
    if (!check.ok) throw new Error(check.error);
    const key = pathKey(check.path);
    if (this.instances.some((i) => pathKey(i.path) === key)) {
      throw new Error("Déjà configuré : ce dossier est dans ta liste d'emplacements");
    }
    const newInstance = {
      id: this.nextId(),
      path: check.path,
      status: "active",
      lastCleanup: null,
      createdAt: new Date().toISOString(),
      customFolders: this.folders.map(copyFolder),
      autoClean: false,
      watchMode: false,
      needsPreview: true,
    };
    this.instances.push(newInstance);
    await this.saveToFile();
    return newInstance;
  }

  knownPlaces() {
    return [
      { key: "desktop", label: "Bureau", path: this.desktop.userDesktop },
      { key: "downloads", label: "Téléchargements", path: this.desktop.downloads },
    ].filter(
      (place) => place.path && !this.instances.some((i) => pathKey(i.path) === pathKey(place.path))
    );
  }

  async markPreviewed(instanceId) {
    const instance = this.findInstance(instanceId);
    if (!instance.needsPreview) return;
    delete instance.needsPreview;
    await this.saveToFile();
  }

  instanceSettings(instance) {
    return {
      minAgeMs: instance.minAgeMs || 0,
      exclusions: Array.isArray(instance.exclusions) ? instance.exclusions : [],
      catchAll: instance.catchAll === true,
      sortFolders: instance.sortFolders === true,
      trash: instance.trash || DEFAULT_TRASH,
    };
  }

  validateExclusions(entries) {
    const cleaned = [...new Set(entries.map((entry) => String(entry).trim()).filter(Boolean))];
    if (cleaned.length > MAX_EXCLUSIONS) {
      throw new Error(`Trop de fichiers à ne jamais ranger (maximum ${MAX_EXCLUSIONS})`);
    }
    const invalid = cleaned.find((entry) => entry.length > 255 || /[<>:"/\\|?\x00-\x1F]/.test(entry));
    if (invalid) {
      throw new Error(`« ${invalid} » n'est pas un nom de fichier : écris le nom seul, sans chemin`);
    }
    return cleaned;
  }

  async updateInstanceSettings(instanceId, settings) {
    const instance = this.findInstance(instanceId);
    if (!MIN_AGE_CHOICES.some((choice) => choice.value === settings.minAgeMs)) {
      throw new Error("Délai invalide");
    }
    const exclusions = this.validateExclusions(settings.exclusions);
    const days = Number(settings.trash.days);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      throw new Error("L'âge avant la Corbeille doit être un nombre de jours entre 1 et 3650");
    }
    let extensions;
    try {
      extensions = [...new Set(settings.trash.extensions.map((ext) => this.validateExtension(ext)))];
    } catch {
      throw new Error("Extension invalide dans la liste de la Corbeille. Exemple : .exe, .zip");
    }
    if (settings.trash.enabled && extensions.length === 0) {
      throw new Error("Indique au moins une extension à envoyer à la Corbeille");
    }
    const trashStarted = settings.trash.enabled && !(instance.trash && instance.trash.enabled);
    Object.assign(instance, {
      minAgeMs: settings.minAgeMs,
      exclusions,
      catchAll: Boolean(settings.catchAll),
      sortFolders: Boolean(settings.sortFolders),
      trash: { enabled: Boolean(settings.trash.enabled), extensions, days },
    });
    if (trashStarted) instance.needsPreview = true;
    await this.saveToFile();
    return instance;
  }

  async addExclusion(instanceId, fileName) {
    const instance = this.findInstance(instanceId);
    instance.exclusions = this.validateExclusions([...(instance.exclusions || []), fileName]);
    await this.saveToFile();
  }

  async restoreJournalItem(entry) {
    const result = await window.electron.restoreJournalItem({
      instanceId: entry.instanceId,
      run: entry.run,
      source: entry.source,
      destination: entry.destination,
    });
    if (!result.success) throw new Error(result.error || "Annulation impossible");
    const instance = this.instances.find((i) => i.id === entry.instanceId);
    const excluded = Boolean(instance && instance.watchMode);
    if (excluded) await this.addExclusion(instance.id, entry.source.split(/[\\/]/).pop());
    await this.refreshHistory();
    return { excluded };
  }

  async toggleInstanceWatcher(instanceId, enabled) {
    const instance = this.findInstance(instanceId);
    const result = await window.electron.toggleWatcher(instanceId, enabled);
    if (!result.success) throw new Error(result.error || "Erreur activation sentinelle");
    instance.watchMode = enabled;
    await this.saveToFile();
    return instance;
  }

  publicDesktopOption(instance) {
    const { userDesktop, publicDesktop } = this.desktop;
    if (!userDesktop || !publicDesktop || pathKey(instance.path) !== pathKey(userDesktop)) return null;
    const listed = this.instances.some((i) => pathKey(i.path) === pathKey(publicDesktop));
    return { listed, enabled: !listed && instance.includePublicDesktop === true };
  }

  async setInstancePublicDesktop(instanceId, enabled) {
    const instance = this.findInstance(instanceId);
    instance.includePublicDesktop = enabled;
    await this.saveToFile();
    if (instance.watchMode) await this.toggleInstanceWatcher(instanceId, true);
  }

  async setInstanceAutoClean(instanceId, enabled) {
    const instance = this.findInstance(instanceId);
    instance.autoClean = enabled;
    await this.saveToFile();
    return instance;
  }

  async setAllInstancesAutoClean(enabled) {
    this.instances.forEach((instance) => {
      instance.autoClean = enabled;
    });
    await this.saveToFile();
  }

  async updateInstanceFolderExtensions(instanceId, folderId, newExtensions) {
    const instance = this.findInstance(instanceId);
    const customFolders = this.ensureCustomFolders(instance);
    const customFolder = customFolders.find((f) => f.id === folderId);
    if (!customFolder) throw new Error("Boîte introuvable dans cet emplacement !");

    this.assertNoExtensionConflict(
      newExtensions,
      customFolders.filter((f) => f.id !== folderId),
      " de cet emplacement",
      isSized(customFolder)
    );

    customFolder.extensions = newExtensions.map((ext) => this.validateExtension(ext));
    await this.saveToFile();
    return instance;
  }

  async previewInstance(instanceId) {
    this.findInstance(instanceId);
    const response = await window.electron.previewInstance(instanceId);
    if (!response.success) throw new Error(response.error || "Aperçu impossible");
    return response.result;
  }

  async openInstanceFolder(instanceId) {
    const result = await window.electron.openInstanceFolder(instanceId);
    if (!result.success) throw new Error(result.error || "Ouverture impossible");
  }

  async cleanInstance(instanceId) {
    const instance = this.findInstance(instanceId);
    instance.status = "cleaning";
    try {
      const response = await window.electron.organizeInstance(instanceId);
      if (!response.success) throw new Error(response.error || "Échec du rangement");
      instance.status = "active";
      instance.lastCleanup = new Date().toISOString();
      await this.saveToFile();
      await this.refreshHistory();
      return response;
    } catch (error) {
      instance.status = "error";
      throw error;
    }
  }

  async restoreInstance(instanceId) {
    const instance = this.findInstance(instanceId);
    let sentinelDisabled = false;
    if (instance.watchMode) {
      await this.toggleInstanceWatcher(instanceId, false);
      sentinelDisabled = true;
    }
    instance.status = "restoring";
    try {
      const result = await window.electron.restoreInstance(instanceId);
      if (!result.success) throw new Error(result.error || "Échec de la restauration des fichiers");
      return {
        restored: result.restored,
        missing: result.missing,
        trashed: result.trashed || 0,
        failed: result.failed,
        sentinelDisabled,
      };
    } finally {
      instance.status = "active";
      await this.refreshHistory();
    }
  }

  async deleteInstance(instanceId) {
    const index = this.instances.findIndex((i) => i.id === instanceId);
    if (index === -1) throw new Error("Emplacement introuvable");
    this.instances.splice(index, 1);
    await this.saveToFile();
    await window.electron.clearHistory(instanceId);
    await this.refreshHistory();
  }

  async removeAllInstances() {
    this.instances = [];
    await this.saveToFile();
    await window.electron.clearHistory();
    this.history = {};
  }

  async resetApplication() {
    this.folders = [];
    this.instances = [];
    await this.saveToFile();
    await window.electron.clearHistory();
    this.history = {};
  }
}
