import { FolderManager } from "./folderManager.js";
import { UIController } from "./uiController.js";
import { setupThemeToggle } from "./theme.js";

document.addEventListener("DOMContentLoaded", () => {
  setupThemeToggle(document.getElementById("themeToggle"));
  new UIController(new FolderManager()).initialize();
});
