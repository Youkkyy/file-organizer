const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("electron", {
  readAppData: () => ipcRenderer.invoke("read-app-data"),
  saveAppData: (data) => ipcRenderer.invoke("save-app-data", data),
  organizeInstance: (instanceId) => ipcRenderer.invoke("organize-instance", instanceId),
  previewInstance: (instanceId) => ipcRenderer.invoke("preview-instance", instanceId),
  restoreInstance: (instanceId) => ipcRenderer.invoke("restore-instance", instanceId),
  readHistorySummary: () => ipcRenderer.invoke("read-history-summary"),
  clearHistory: (instanceId) => ipcRenderer.invoke("clear-history", instanceId),
  toggleWatcher: (instanceId, enabled) => ipcRenderer.invoke("toggle-watcher", instanceId, enabled),
  openInstanceFolder: (instanceId) => ipcRenderer.invoke("open-instance-folder", instanceId),
  showDirectoryPicker: () => ipcRenderer.invoke("show-directory-picker"),
  checkInstancePath: (target) => ipcRenderer.invoke("check-instance-path", target),
  readDesktopPaths: () => ipcRenderer.invoke("read-desktop-paths"),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  exportSettings: () => ipcRenderer.invoke("export-settings"),
  stopOrganize: (instanceId) => ipcRenderer.invoke("stop-organize", instanceId),
  readJournal: () => ipcRenderer.invoke("read-journal"),
  revealJournalItem: (ref) => ipcRenderer.invoke("reveal-journal-item", ref),
  restoreJournalItem: (ref) => ipcRenderer.invoke("restore-journal-item", ref),
  readPauseState: () => ipcRenderer.invoke("read-pause-state"),
  setPause: (paused) => ipcRenderer.invoke("set-pause", paused),
  readUpdateState: () => ipcRenderer.invoke("read-update-state"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  installUpdate: () => ipcRenderer.invoke("install-update"),
  checkDestination: (target) => ipcRenderer.invoke("check-destination", target),
  onOrganizeProgress: (listener) => {
    ipcRenderer.on("organize-progress", (_event, instanceId, done, total) =>
      listener(instanceId, done, total)
    );
  },
  onPauseChanged: (listener) => {
    ipcRenderer.on("pause-changed", (_event, state) => listener(state));
  },
  onUpdateState: (listener) => {
    ipcRenderer.on("update-state", (_event, state) => listener(state));
  },
  importSettings: () => ipcRenderer.invoke("import-settings"),
  setThemeSource: (source) => ipcRenderer.invoke("set-theme-source", source),
  onInstanceOrganized: (listener) => {
    ipcRenderer.on("instance-organized", (_event, instanceId, errors) => listener(instanceId, errors));
  },
});
