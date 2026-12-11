const path = require("path");

function getAppDataPath() {
  switch (process.platform) {
    case "win32":
      return path.join(process.env.APPDATA, "FileOrganizer");
    case "darwin":
      return path.join(process.env.HOME, "Library", "Application Support", "FileOrganizer");
    case "linux":
      return path.join(process.env.HOME, ".config", "FileOrganizer");
    default:
      return path.join(process.env.HOME, ".FileOrganizer");
  }
}

const EXTENSION_FORMAT = /^\.[a-z0-9][a-z0-9_-]{0,23}$/;

function isValidExtensionList(extensions) {
  return (
    extensions === undefined ||
    (Array.isArray(extensions) &&
      extensions.every((ext) => typeof ext === "string" && EXTENSION_FORMAT.test(ext)))
  );
}

function isProtectedPath(target) {
  if (typeof target !== "string" || !path.isAbsolute(target)) return true;
  const resolved = path.resolve(target);
  if (path.parse(resolved).root === resolved) return true;
  if (process.platform !== "win32") return false;
  const candidate = resolved.toLowerCase() + path.sep;
  return [
    process.env.SystemRoot,
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
    process.env.ProgramData,
  ]
    .filter(Boolean)
    .some((dir) => candidate.startsWith(path.resolve(dir).toLowerCase() + path.sep));
}

module.exports = { getAppDataPath, isProtectedPath, isValidExtensionList, EXTENSION_FORMAT };
