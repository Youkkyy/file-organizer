const path = require("path");

const NOTIFY_WINDOW_MS = 15000;

function describeBackgroundRuns(filesByFolder, failedCount = 0) {
  const total = [...filesByFolder.values()].reduce((sum, count) => sum + count, 0);
  const [firstFolder] = filesByFolder.keys();
  const where =
    filesByFolder.size > 1
      ? `${filesByFolder.size} emplacements`
      : path.basename(firstFolder) || firstFolder;
  const parts = [];
  if (total > 0) parts.push(total > 1 ? `${total} fichiers rangés` : "1 fichier rangé");
  if (failedCount > 0) {
    parts.push(
      failedCount > 1
        ? `${failedCount} fichiers impossibles à déplacer`
        : "1 fichier impossible à déplacer"
    );
  }
  const hint = failedCount > 0 ? ". Clique sur Ranger dans FileOrganizer pour voir pourquoi." : "";
  return { title: "Rangement automatique", body: `${parts.join(", ")} dans ${where}${hint}` };
}

function createBackgroundNotifier(show, windowMs = NOTIFY_WINDOW_MS) {
  const pending = new Map();
  let failed = 0;
  let timer = null;
  return (folderPath, fileCount, failedCount = 0) => {
    if (!Number.isInteger(fileCount) || !Number.isInteger(failedCount)) return;
    if (fileCount < 0 || failedCount < 0 || fileCount + failedCount === 0) return;
    pending.set(folderPath, (pending.get(folderPath) || 0) + fileCount);
    failed += failedCount;
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      const message = describeBackgroundRuns(pending, failed);
      pending.clear();
      failed = 0;
      show(message);
    }, windowMs);
  };
}

module.exports = { createBackgroundNotifier, describeBackgroundRuns };
