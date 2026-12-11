const { app, BrowserWindow, Tray, Menu, Notification, nativeTheme } = require("electron");
const path = require("path");
const fsNative = require("fs");
const { execFile } = require("child_process");
const {
  setupIpcHandlers,
  runAutoClean,
  syncWithAppData,
  organizeAll,
  setPause,
  pauseState,
  sendToWindow,
  onPauseChange,
} = require("./ipc.cjs");
const store = require("./store.cjs");
const { buildTrayTemplate } = require("./trayMenu.cjs");
const { resolveFeed, startUpdater } = require("./updater.cjs");
const packageInfo = require("../../package.json");

let mainWindow = null;
let tray = null;
let isQuitting = false;
let updateNotification = null;

function refreshTrayMenu(state = pauseState()) {
  if (!tray) return;
  tray.setToolTip(state.paused ? "File Organizer (en pause)" : "File Organizer");
  tray.setContextMenu(
    Menu.buildFromTemplate(
      buildTrayTemplate({
        ...state,
        onOpen: showWindow,
        onOrganize: () => organizeAll().catch((error) => console.error("Erreur rangement:", error)),
        onTogglePause: () => setPause(!pauseState().paused),
        onQuit: () => {
          isQuitting = true;
          app.quit();
        },
      })
    )
  );
}

function reportUpdate(state) {
  sendToWindow("update-state", state);
  if (state.status !== "ready" || !Notification.isSupported()) return;
  if (mainWindow && mainWindow.isVisible() && mainWindow.isFocused()) return;
  updateNotification = new Notification({
    title: "Mise à jour prête",
    body: "Ouvre FileOrganizer et clique sur « Redémarrer maintenant » pour l'installer.",
  });
  updateNotification.on("click", showWindow);
  updateNotification.show();
}

function showWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.maximize();
  mainWindow.show();
  mainWindow.focus();
}

function removeLegacyScheduledTasks(instances) {
  if (process.platform !== "win32" || !app.isPackaged) return;
  for (const instance of instances) {
    if (!Number.isSafeInteger(instance.id)) continue;
    execFile(
      "schtasks",
      ["/delete", "/tn", `FileOrganizer_AutoClean_${instance.id}`, "/f"],
      { windowsHide: true },
      () => {}
    );
  }
}

function createWindow() {
  const isHidden = process.argv.includes("--hidden");
  const iconPath = path.join(__dirname, "../../assets/favicon.ico");
  const icon = fsNative.existsSync(iconPath) ? iconPath : null;

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    autoHideMenuBar: true,
    icon,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#181613" : "#f7f4ee",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());

  if (!isHidden) {
    mainWindow.once("ready-to-show", () => {
      mainWindow.maximize();
      mainWindow.show();
    });
  }

  mainWindow
    .loadFile(path.join(__dirname, "../renderer/index.html"))
    .then(() => {
      if (process.env.NODE_ENV === "development") mainWindow.webContents.openDevTools();
    })
    .catch((err) => console.error("Erreur lors du chargement de la page:", err));

  if (icon) {
    try {
      tray = new Tray(icon);
      refreshTrayMenu();
      onPauseChange(refreshTrayMenu);
      tray.on("double-click", showWindow);
    } catch (e) {
      console.error("Erreur création Tray:", e);
    }
  }

  mainWindow.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
}

async function start() {
  createWindow();
  const data = await store.readAppData().catch(() => ({ folders: [], instances: [] }));
  syncWithAppData(data);
  removeLegacyScheduledTasks(data.instances);
  startUpdater({
    feed: resolveFeed(packageInfo),
    isPackaged: app.isPackaged,
    loadAutoUpdater: () => require("electron-updater").autoUpdater,
    onChange: reportUpdate,
  });
  if (process.argv.includes("--hidden")) {
    runAutoClean().catch((error) => console.error("Erreur auto-clean:", error));
  }
}

process.on("uncaughtException", (error) => {
  console.error("ERREUR CRITIQUE NON GÉRÉE :", error);
});

if (process.argv.some((arg) => arg.startsWith("--auto-clean="))) {
  app.quit();
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  if (process.platform === "win32") app.setAppUserModelId(process.execPath);
  app.on("second-instance", showWindow);
  app.on("before-quit", () => {
    isQuitting = true;
  });
  app.on("window-all-closed", () => {});
  setupIpcHandlers(() => mainWindow, showWindow);
  app.whenReady().then(start);
}
