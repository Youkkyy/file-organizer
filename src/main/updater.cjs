const PLACEHOLDER_OWNERS = new Set(["username", "user", "owner", "your-username", "example"]);
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const BUSY_STATUSES = ["checking", "downloading", "ready"];

function resolveFeed(pkg) {
  const repository = pkg && pkg.repository;
  const url = typeof repository === "string" ? repository : repository && repository.url;
  if (typeof url !== "string") return null;
  const match = url.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  if (!match || PLACEHOLDER_OWNERS.has(match[1].toLowerCase())) return null;
  return { owner: match[1], repo: match[2] };
}

function createUpdater({
  feed,
  isPackaged,
  loadAutoUpdater,
  onChange = () => {},
  intervalMs = CHECK_INTERVAL_MS,
}) {
  const state = { status: feed && isPackaged ? "idle" : "disabled", version: null };
  const getState = () => ({ ...state });
  if (state.status === "disabled") {
    return { getState, check: async () => getState(), install: () => false, stop: () => {} };
  }

  const autoUpdater = loadAutoUpdater();
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.crossOriginHeaders = () => [];
  autoUpdater.logger = null;

  const set = (status, version = state.version) => {
    if (state.status === "ready" && status !== "ready") return;
    state.status = status;
    state.version = version;
    onChange(getState());
  };
  autoUpdater.on("error", () => set("error"));
  autoUpdater.on("checking-for-update", () => set("checking"));
  autoUpdater.on("update-available", (info) => set("downloading", info && info.version));
  autoUpdater.on("update-not-available", () => set("up-to-date"));
  autoUpdater.on("update-downloaded", (info) => set("ready", info && info.version));

  const check = async () => {
    if (BUSY_STATUSES.includes(state.status)) return getState();
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      set("error");
    }
    return getState();
  };

  const timer = setInterval(check, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  check();

  return {
    getState,
    check,
    install: () => {
      if (state.status !== "ready") return false;
      autoUpdater.quitAndInstall(true, true);
      return true;
    },
    stop: () => clearInterval(timer),
  };
}

let current = createUpdater({ feed: null, isPackaged: false });

function startUpdater(options) {
  current.stop();
  current = createUpdater(options);
  return current;
}

module.exports = { resolveFeed, createUpdater, startUpdater, getUpdater: () => current };
