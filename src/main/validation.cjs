const path = require("path");
const { isProtectedPath, isValidExtensionList } = require("./pathUtils.cjs");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MIN_AGE_CHOICES = [0, HOUR_MS, DAY_MS, 7 * DAY_MS];
const MAX_EXCLUSIONS = 500;
const MAX_EXCLUSION_LENGTH = 255;
const MAX_SIZE_MB = 1024 * 1024;
const MAX_TRASH_DAYS = 3650;
const DEFAULT_TRASH = { enabled: false, extensions: [".exe", ".msi", ".zip", ".rar", ".7z"], days: 30 };
const BACKUP_VERSION = "2.0";

function optional(value, test) {
  return value === undefined || test(value);
}

function isFlag(value) {
  return typeof value === "boolean";
}

function isValidExclusion(entry) {
  return (
    typeof entry === "string" &&
    entry.trim().length > 0 &&
    entry.length <= MAX_EXCLUSION_LENGTH &&
    !/[<>:"/\\|?\x00-\x1F]/.test(entry)
  );
}

function isValidExclusionList(list) {
  return Array.isArray(list) && list.length <= MAX_EXCLUSIONS && list.every(isValidExclusion);
}

function isValidSize(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_SIZE_MB;
}

function isValidDestination(target) {
  return typeof target === "string" && path.isAbsolute(target) && !isProtectedPath(target);
}

function isValidTrash(trash) {
  return (
    Boolean(trash) &&
    typeof trash === "object" &&
    isFlag(trash.enabled) &&
    Array.isArray(trash.extensions) &&
    isValidExtensionList(trash.extensions) &&
    Number.isInteger(trash.days) &&
    trash.days >= 1 &&
    trash.days <= MAX_TRASH_DAYS
  );
}

function isValidFolder(folder) {
  return (
    Boolean(folder) &&
    Number.isSafeInteger(folder.id) &&
    typeof folder.name === "string" &&
    isValidExtensionList(folder.extensions) &&
    optional(folder.destination, isValidDestination) &&
    optional(folder.minSizeMb, isValidSize) &&
    optional(folder.maxSizeMb, isValidSize)
  );
}

function hasValidOptions(instance) {
  return (
    optional(instance.includePublicDesktop, isFlag) &&
    optional(instance.minAgeMs, (value) => MIN_AGE_CHOICES.includes(value)) &&
    optional(instance.exclusions, isValidExclusionList) &&
    optional(instance.trash, isValidTrash) &&
    optional(instance.sortFolders, isFlag) &&
    optional(instance.catchAll, isFlag) &&
    optional(instance.needsPreview, isFlag) &&
    optional(
      instance.customFolders,
      (folders) => Array.isArray(folders) && folders.every(isValidFolder)
    )
  );
}

function isValidInstance(instance) {
  return (
    Boolean(instance) &&
    Number.isSafeInteger(instance.id) &&
    typeof instance.path === "string" &&
    hasValidOptions(instance)
  );
}

function isValidAppData(data) {
  return (
    Boolean(data) &&
    Array.isArray(data.folders) &&
    Array.isArray(data.instances) &&
    data.folders.every(isValidFolder) &&
    data.instances.every(isValidInstance)
  );
}

const BACKUP_INSTANCE_KEYS = [
  "path",
  "autoClean",
  "watchMode",
  "includePublicDesktop",
  "minAgeMs",
  "exclusions",
  "trash",
  "sortFolders",
  "catchAll",
  "customFolders",
];

function toBackup({ folders, instances }) {
  return {
    version: BACKUP_VERSION,
    folders,
    instances: instances.map((instance) =>
      Object.fromEntries(
        BACKUP_INSTANCE_KEYS.filter((key) => instance[key] !== undefined).map((key) => [key, instance[key]])
      )
    ),
  };
}

function parseBackup(settings) {
  if (!settings || typeof settings !== "object" || !Array.isArray(settings.folders)) {
    throw new Error("Format invalide");
  }
  const foldersValid = settings.folders.every(
    (folder) =>
      Boolean(folder) &&
      typeof folder === "object" &&
      optional(folder.destination, isValidDestination) &&
      optional(folder.minSizeMb, isValidSize) &&
      optional(folder.maxSizeMb, isValidSize)
  );
  if (!foldersValid) throw new Error("Format invalide : boîtes illisibles");
  if (settings.instances === undefined) return { folders: settings.folders, instances: null };
  const valid =
    Array.isArray(settings.instances) &&
    settings.instances.every(
      (instance) =>
        Boolean(instance) &&
        typeof instance.path === "string" &&
        path.isAbsolute(instance.path) &&
        optional(instance.autoClean, isFlag) &&
        optional(instance.watchMode, isFlag) &&
        hasValidOptions(instance)
    );
  if (!valid) throw new Error("Format invalide : emplacements illisibles");
  return {
    folders: settings.folders,
    instances: settings.instances.map((instance) => toBackup({ folders: [], instances: [instance] }).instances[0]),
  };
}

module.exports = {
  MIN_AGE_CHOICES,
  DEFAULT_TRASH,
  BACKUP_VERSION,
  isValidFolder,
  isValidInstance,
  isValidAppData,
  isValidDestination,
  toBackup,
  parseBackup,
};
