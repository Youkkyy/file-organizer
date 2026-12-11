const fs = require("fs").promises;
const path = require("path");
const { getAppDataPath } = require("./pathUtils.cjs");

const APP_DATA_FILE = "appData.json";
const HISTORY_FILE = "fileHistory.json";
const writeQueues = new Map();

function filePath(name) {
  return path.join(getAppDataPath(), name);
}

const LOCKED_CODES = ["EPERM", "EBUSY", "EACCES"];

async function renameWithRetry(source, target, attempts = 8) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fs.rename(source, target);
    } catch (error) {
      if (!LOCKED_CODES.includes(error.code) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}

function writeJsonAtomic(name, data) {
  const target = filePath(name);
  const previous = writeQueues.get(target) || Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      await fs.mkdir(getAppDataPath(), { recursive: true });
      const tmp = `${target}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf-8");
      await renameWithRetry(tmp, target);
    });
  writeQueues.set(target, next);
  return next;
}

async function readJson(name, fallback) {
  const target = filePath(name);
  let raw;
  try {
    raw = await fs.readFile(target, "utf-8");
  } catch (err) {
    if (err.code === "ENOENT") return { data: fallback() };
    throw err;
  }
  try {
    return { data: JSON.parse(raw) };
  } catch {
    const corruptPath = `${target}.corrupt-${Date.now()}`;
    await fs.rename(target, corruptPath);
    return { data: fallback(), recoveredFrom: corruptPath };
  }
}

async function readAppData() {
  const { data, recoveredFrom } = await readJson(APP_DATA_FILE, () => ({
    folders: [],
    instances: [],
  }));
  if (recoveredFrom) pendingRecovery = recoveredFrom;
  return {
    folders: Array.isArray(data.folders) ? data.folders : [],
    instances: Array.isArray(data.instances) ? data.instances : [],
  };
}

let pendingRecovery = null;

function takeRecoveredFrom() {
  const recovered = pendingRecovery;
  pendingRecovery = null;
  return recovered;
}

function saveAppData({ folders, instances }) {
  return writeJsonAtomic(APP_DATA_FILE, { folders, instances });
}

async function readHistory() {
  const { data } = await readJson(HISTORY_FILE, () => ({}));
  return data && typeof data === "object" && !Array.isArray(data) ? data : {};
}

let historyChain = Promise.resolve();

function updateHistory(mutate) {
  const next = historyChain
    .catch(() => {})
    .then(async () => {
      const history = await readHistory();
      const updated = mutate(history) || history;
      await writeJsonAtomic(HISTORY_FILE, updated);
    });
  historyChain = next;
  return next;
}

const MAX_RUNS = 20;

function isMovement(movement) {
  return (
    Boolean(movement) &&
    typeof movement.source === "string" &&
    typeof movement.destination === "string"
  );
}

function toRun(candidate) {
  if (!candidate || !Array.isArray(candidate.movements)) return null;
  const movements = candidate.movements.filter(isMovement);
  return movements.length > 0 ? { timestamp: candidate.timestamp, movements } : null;
}

function runsOf(entry) {
  if (!entry || typeof entry !== "object") return [];
  const candidates = Array.isArray(entry.runs) ? entry.runs : [entry];
  return candidates.map(toRun).filter(Boolean);
}

function setRuns(history, instanceId, runs) {
  const kept = runs.slice(-MAX_RUNS);
  const last = kept.at(-1);
  if (last) history[instanceId] = { timestamp: last.timestamp, movements: last.movements, runs: kept };
  else delete history[instanceId];
}

async function readRuns(instanceId) {
  return runsOf((await readHistory())[instanceId]);
}

async function recordMovements(instanceId, movements) {
  if (!movements || movements.length === 0) return;
  await updateHistory((history) => {
    const run = { timestamp: new Date().toISOString(), movements };
    setRuns(history, instanceId, [...runsOf(history[instanceId]), run]);
  });
}

function replaceLastRun(instanceId, movements) {
  return updateHistory((history) => {
    const runs = runsOf(history[instanceId]);
    const last = runs.pop();
    if (last && movements.length > 0) runs.push({ timestamp: last.timestamp, movements });
    setRuns(history, instanceId, runs);
  });
}

function removeMovement(instanceId, runTimestamp, matches) {
  return updateHistory((history) => {
    const runs = runsOf(history[instanceId])
      .map((run) =>
        run.timestamp === runTimestamp
          ? { ...run, movements: run.movements.filter((m) => !matches(m)) }
          : run
      )
      .filter((run) => run.movements.length > 0);
    setRuns(history, instanceId, runs);
  });
}

function clearHistory(instanceId) {
  if (instanceId === undefined) return updateHistory(() => ({}));
  return updateHistory((history) => {
    delete history[instanceId];
  });
}

module.exports = {
  readAppData,
  takeRecoveredFrom,
  saveAppData,
  readHistory,
  readRuns,
  recordMovements,
  replaceLastRun,
  removeMovement,
  clearHistory,
};
