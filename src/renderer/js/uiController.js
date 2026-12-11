import { EXTENSION_FORMAT, extensionNotes } from "./commonExtensions.js";
import { MIN_AGE_CHOICES } from "./folderManager.js";

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

const STATUS_TEXT = {
  active: "Prêt",
  cleaning: "Rangement en cours…",
  restoring: "Restauration en cours…",
  error: "Erreur",
};

const BOX_HUES = 8;

const NOTIFICATION_ICONS = { success: "check", error: "alert", info: "info" };

const MAX_VISIBLE_NOTIFICATIONS = 2;
const IPC_ERROR_PREFIX = /^Error invoking remote method '[^']+': (Error: )?/;

const PREVIEW_SAMPLE_SIZE = 4;

const WHEN_FORMAT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

const PROGRESS_MIN_ENTRIES = 500;
const MAX_LISTED_ROWS = 200;
const MAX_EXTENSION_ROWS = 12;
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const TIME_FORMAT = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

const KNOWN_PLACE_LABELS = { desktop: "Bureau", downloads: "Téléchargements" };

const UPDATE_TEXT = {
  checking: "Recherche en cours…",
  downloading: "Téléchargement de la mise à jour en arrière-plan…",
  "up-to-date": "L'application est à jour.",
  ready: "Mise à jour prête : elle s'installera au redémarrage de l'application.",
};

function plural(count, one, many) {
  return `${count} ${count > 1 ? many : one}`;
}

function formatRemaining(ms) {
  if (ms < HOUR_MS) return plural(Math.max(1, Math.ceil(ms / MINUTE_MS)), "minute", "minutes");
  if (ms < DAY_MS) return plural(Math.ceil(ms / HOUR_MS), "heure", "heures");
  return plural(Math.ceil(ms / DAY_MS), "jour", "jours");
}

function baseName(target) {
  return String(target).split(/[\\/]/).pop();
}

function parentPath(target) {
  return String(target).replace(/[\\/][^\\/]*$/, "");
}

function fileExtension(fileName) {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(dot).toLowerCase() : "";
}

function formatWhen(isoDate) {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? "" : WHEN_FORMAT.format(date);
}

function sampleNames(names) {
  const shown = names.slice(0, PREVIEW_SAMPLE_SIZE).join(", ");
  const rest = names.length - PREVIEW_SAMPLE_SIZE;
  return rest > 0 ? `${shown} et ${plural(rest, "autre", "autres")}` : shown;
}

function icon(name, extraClass = "") {
  return `<svg class="icon${extraClass ? ` ${extraClass}` : ""}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

export class UIController {
  constructor(folderManager) {
    this.folderManager = folderManager;
    this.dragCounter = 0;
    this.nameEdited = false;
    this.progress = new Map();
    this.journal = [];
    this.paused = false;
    this.updateAnnounced = false;
  }

  async initialize() {
    this.setupEventListeners();
    this.setupDragAndDrop();
    try {
      const { recoveredFrom, watcherErrors } = await this.folderManager.loadFromFile();
      if (recoveredFrom) {
        this.showNotification(
          `Configuration illisible : une copie a été sauvegardée dans\n${recoveredFrom}`,
          "error"
        );
      }
      if (watcherErrors.length > 0) {
        this.showNotification(`Sentinelle désactivée :\n${watcherErrors.join("\n")}`, "error");
      }
    } catch (error) {
      this.showNotification(`Impossible de charger la configuration : ${error.message}`, "error");
    }
    this.renderFolders();
    this.renderInstances();
    this.updateStats();

    window.electron.onInstanceOrganized(async (instanceId, errors) => {
      await this.folderManager.refreshHistory();
      this.renderInstances();
      if (!Array.isArray(errors) || errors.length === 0) return;
      const instance = this.folderManager.instances.find((i) => i.id === instanceId);
      this.showNotification(
        `Rangement automatique${instance ? ` de ${instance.path}` : ""} : ${this.describeFailures(errors)}`,
        "error"
      );
    });
    window.electron.onOrganizeProgress((instanceId, done, total) =>
      this.showProgress(instanceId, done, total)
    );
    window.electron.onPauseChanged((state) => this.renderPause(state));
    window.electron.onUpdateState((state) => this.renderUpdate(state));
    try {
      this.renderPause(await window.electron.readPauseState());
      this.renderUpdate(await window.electron.readUpdateState());
    } catch (error) {
      this.showNotification(`État de l'application illisible : ${error.message}`, "error");
    }
  }

  showProgress(instanceId, done, total) {
    if (total < PROGRESS_MIN_ENTRIES) return;
    this.progress.set(instanceId, { done, total });
    const block = document.querySelector(
      `.instance-card[data-id="${Number(instanceId)}"] .instance-card__progress`
    );
    if (!block) return;
    block.hidden = false;
    const bar = block.querySelector("progress");
    bar.max = total;
    bar.value = done;
    block.querySelector(".instance-card__progress-text").textContent =
      `${done} / ${total} éléments examinés`;
  }

  renderPause(state) {
    this.paused = Boolean(state && state.paused);
    document.getElementById("pauseBanner").hidden = !this.paused;
    document.getElementById("pauseBannerText").textContent = this.paused
      ? `Rangements automatiques en pause jusqu'à ${TIME_FORMAT.format(new Date(state.until))}. Le bouton Ranger fonctionne toujours.`
      : "";
    document.getElementById("pauseLabel").textContent = this.paused
      ? "Reprendre les rangements automatiques"
      : "Mettre en pause 1 h les rangements automatiques";
    document.getElementById("pauseIcon").setAttribute("href", this.paused ? "#i-play" : "#i-pause");
  }

  async togglePause() {
    try {
      this.renderPause(await window.electron.setPause(!this.paused));
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  renderUpdate(state, manual = false) {
    const status = state ? state.status : "";
    let text = UPDATE_TEXT[status] || "";
    if (manual && status === "disabled") {
      text = "Mises à jour automatiques indisponibles sur cette version.";
    }
    if (manual && status === "error") {
      text = "Vérification impossible (hors ligne ?). Nouvel essai automatique plus tard.";
    }
    document.getElementById("updateStatus").textContent = text;
    if (status !== "ready" || this.updateAnnounced) return;
    this.updateAnnounced = true;
    this.showNotification(
      `Mise à jour prête${state.version ? ` (version ${state.version})` : ""}. Elle s'installe au redémarrage, quand tu veux. Windows te demandera d'autoriser l'installation.`,
      "info",
      { label: "Redémarrer maintenant", action: "install-update" }
    );
  }

  async checkUpdate() {
    document.getElementById("updateStatus").textContent = UPDATE_TEXT.checking;
    try {
      this.renderUpdate(await window.electron.checkForUpdates(), true);
    } catch {
      this.renderUpdate({ status: "error" }, true);
    }
  }

  async installUpdate() {
    try {
      await window.electron.installUpdate();
    } catch (error) {
      this.showNotification(`Installation impossible : ${error.message}`, "error");
    }
  }

  setupEventListeners() {
    document.addEventListener("click", (event) => this.handleAction(event));
    document.addEventListener("change", (event) => this.handleToggle(event));

    const syncInvalid = (event) => {
      const field = event.target;
      if (!field.matches?.("input[required], input[pattern]")) return;
      field.setAttribute("aria-invalid", String(field.matches(":user-invalid")));
    };
    for (const type of ["blur", "change", "invalid"]) document.addEventListener(type, syncInvalid, true);
    document.addEventListener("input", (event) => {
      if (event.target.getAttribute?.("aria-invalid") === "true") syncInvalid(event);
    });

    document.getElementById("chooseDirectoryBtn").addEventListener("click", async () => {
      try {
        const result = await window.electron.showDirectoryPicker();
        if (!result.canceled && result.filePath) await this.addInstance(result.filePath);
      } catch {
        this.showNotification("Erreur lors de la sélection du dossier", "error");
      }
    });

    document.getElementById("folderForm").addEventListener("submit", (event) => this.handleFolderSubmit(event));

    document.getElementById("folderSearch").addEventListener("input", (event) => {
      this.renderFolders(event.target.value);
    });

    document.getElementById("extensionSearch").addEventListener("input", (event) => {
      this.filterExtensions(event.target.value);
    });

    for (const id of ["folderSearch", "extensionSearch"]) {
      document.getElementById(id).addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || event.target.value === "") return;
        event.preventDefault();
        event.target.value = "";
        event.target.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }

    const nameInput = document.querySelector('#folderForm input[name="folderName"]');
    nameInput.addEventListener("input", () => {
      this.nameEdited = true;
      nameInput.setCustomValidity("");
    });
    nameInput.addEventListener("blur", () => {
      if (this.nameEdited) this.validateNameInput(nameInput);
    });
  }

  validateNameInput(nameInput) {
    try {
      this.folderManager.validateFolderName(nameInput.value);
      nameInput.setCustomValidity("");
      return true;
    } catch (error) {
      nameInput.setCustomValidity(error.message);
      nameInput.reportValidity();
      return false;
    }
  }

  async handleAction(event) {
    const target = event.target.closest("[data-action]");
    if (!target || target.tagName === "INPUT") return;
    const id = Number(target.dataset.id);
    const instanceId = Number(target.dataset.instance);
    const folderId = Number(target.dataset.folder);

    switch (target.dataset.action) {
      case "new-folder":
        return this.showFolderModal();
      case "edit-folder":
        return this.showFolderModal(this.folderManager.folders.find((f) => f.id === id));
      case "delete-folder":
        return this.deleteFolder(id);
      case "customize-instance":
        return this.showInstanceFoldersModal(id);
      case "clean-instance":
        return this.cleanInstance(id);
      case "restore-instance":
        return this.restoreInstance(id);
      case "delete-instance":
        return this.deleteInstance(id);
      case "remove-extension":
        return this.removeInstanceExtension(instanceId, folderId, target.dataset.ext);
      case "add-extension":
        return this.showAddExtensionDialog(instanceId, folderId);
      case "starter-boxes":
        return this.createStarterFolders();
      case "preview-instance":
        return this.showPreviewModal(id);
      case "confirm-preview":
        target.closest("dialog").close();
        return this.cleanInstance(id);
      case "open-instance":
        return this.openInstanceFolder(id);
      case "add-typed-extension":
        return this.addTypedExtension();
      case "close-dialog":
        return target.closest("dialog").close();
      case "close-notification":
        return this.removeNotification(target.closest(".notification"));
      case "clean-all":
        return this.cleanAllInstances();
      case "toggle-all-autoclean":
        return this.toggleAllInstancesAutoClean();
      case "remove-all":
        return this.removeAllInstances();
      case "export":
        return this.exportSettings();
      case "import":
        return this.importSettings();
      case "reset":
        return this.resetApplication();
      case "instance-settings":
        return this.showInstanceSettingsModal(id);
      case "stop-clean":
        return window.electron.stopOrganize(id);
      case "exclude-file":
        return this.previewAction(
          id,
          () => this.folderManager.addExclusion(id, target.dataset.file),
          `« ${target.dataset.file} » ne sera plus rangé ici. Liste modifiable dans les réglages de l'emplacement.`
        );
      case "create-box-for":
        return this.createBoxFor(id, target.dataset.ext);
      case "add-to-box":
        return this.addExtensionToBox(
          id,
          target.dataset.ext,
          Number(target.closest(".preview-ext").querySelector("select").value)
        );
      case "add-known-place": {
        const place = this.folderManager.knownPlaces().find((p) => p.key === target.dataset.place);
        return place ? this.addInstance(place.path) : undefined;
      }
      case "journal":
        return this.showJournalModal();
      case "journal-reveal":
        return this.revealJournalItem(this.journal[Number(target.dataset.index)]);
      case "journal-restore":
        return this.restoreJournalItem(this.journal[Number(target.dataset.index)]);
      case "toggle-pause":
        return this.togglePause();
      case "check-update":
        return this.checkUpdate();
      case "install-update":
        return this.installUpdate();
      case "pick-destination":
        return this.pickDestination();
    }
  }

  async handleToggle(event) {
    const input = event.target;
    const id = Number(input.dataset.id);
    const automatic = ["toggle-autoclean", "toggle-sentinel"].includes(input.dataset.action);
    if (automatic && input.checked && this.folderManager.instances.find((i) => i.id === id)?.needsPreview) {
      input.checked = false;
      await this.showPreviewModal(id);
      this.showNotification(
        "Voici d'abord l'aperçu de cet emplacement. Ferme-le puis active le rangement automatique.",
        "info"
      );
      return;
    }
    if (input.closest?.("#commonExtensions")) {
      this.handleExtensionChange(input);
    } else if (input.dataset.action === "toggle-autoclean") {
      try {
        await this.folderManager.setInstanceAutoClean(id, input.checked);
        this.showNotification(
          `Rangement au démarrage ${input.checked ? "activé" : "désactivé"}`,
          "success"
        );
      } catch (error) {
        this.showNotification(error.message, "error");
      }
      this.renderInstances();
    } else if (input.dataset.action === "toggle-public-desktop") {
      try {
        await this.folderManager.setInstancePublicDesktop(id, input.checked);
        this.showNotification(
          input.checked
            ? "Les raccourcis du Bureau public seront rangés avec ce Bureau"
            : "Les raccourcis du Bureau public ne seront plus rangés",
          "success"
        );
      } catch (error) {
        this.showNotification(error.message, "error");
      }
      this.renderInstances();
    } else if (input.dataset.action === "toggle-sentinel") {
      try {
        await this.folderManager.toggleInstanceWatcher(id, input.checked);
        this.showNotification(`Mode Sentinelle ${input.checked ? "activé" : "désactivé"}`, "success");
      } catch (error) {
        this.showNotification(error.message, "error");
      }
      this.renderInstances();
    }
  }

  handleExtensionChange(input) {
    const category = input.closest(".extension-category");
    if (input.matches("[data-category-toggle]")) {
      category
        .querySelectorAll(".extension-checkbox:not([hidden]) input:not(:disabled)")
        .forEach((checkbox) => {
          checkbox.checked = input.checked;
        });
      const form = document.getElementById("folderForm");
      const nameInput = form.querySelector('input[name="folderName"]');
      if (input.checked && !form.dataset.folderId && !nameInput.value.trim()) {
        nameInput.value = category.dataset.category;
      }
    }
    this.syncCategory(category);
    this.syncExtensionCount();
  }

  syncCategory(category) {
    const checkboxes = Array.from(category.querySelectorAll(".category-extensions input"));
    const enabled = checkboxes.filter((checkbox) => !checkbox.disabled);
    const checked = checkboxes.filter((checkbox) => checkbox.checked).length;
    const toggle = category.querySelector("[data-category-toggle]");
    toggle.disabled = enabled.length === 0;
    toggle.checked = enabled.length > 0 && enabled.every((checkbox) => checkbox.checked);
    toggle.indeterminate = checked > 0 && !toggle.checked;
    category.querySelector(".category-count").textContent = `${checked}/${checkboxes.length}`;
    return checked;
  }

  syncExtensionCount() {
    const checked = document.querySelectorAll("#commonExtensions .category-extensions :checked").length;
    document.getElementById("extensionCount").textContent =
      checked === 0 ? "Aucune extension cochée" : plural(checked, "extension cochée", "extensions cochées");
  }

  filterExtensions(rawTerm) {
    const term = rawTerm.trim().toLowerCase();
    let matches = 0;
    for (const category of document.querySelectorAll("#commonExtensions .extension-category")) {
      const nameMatches = term !== "" && category.dataset.category.toLowerCase().includes(term);
      let visible = 0;
      category.querySelectorAll(".extension-checkbox").forEach((label) => {
        const shown = term === "" || nameMatches || label.dataset.extension.includes(term);
        label.hidden = !shown;
        if (shown) visible++;
      });
      category.hidden = visible === 0;
      category.querySelector("details").open =
        term === "" ? category.querySelector(".category-extensions :checked") !== null : visible > 0;
      matches += visible;
    }

    const typed = term.startsWith(".") ? term : `.${term}`;
    const addButton = document.getElementById("addTypedExtension");
    document.getElementById("extensionNoResult").hidden = matches > 0;
    addButton.hidden = !EXTENSION_FORMAT.test(typed);
    addButton.dataset.ext = typed;
    addButton.textContent = `Ajouter « ${typed} » aux autres extensions`;
  }

  addTypedExtension() {
    const customInput = document.getElementById("folderCustomExtensions");
    const search = document.getElementById("extensionSearch");
    const extension = document.getElementById("addTypedExtension").dataset.ext;
    customInput.value = customInput.value.trim() ? `${customInput.value.trim()}, ${extension}` : extension;
    search.value = "";
    this.filterExtensions("");
    customInput.focus();
  }

  hueClass(folderId) {
    const folder = this.folderManager.folders.find((f) => f.id === folderId);
    const slot = Number.isInteger(folder?.hue) ? folder.hue : Math.abs(Number(folderId) || 0);
    return `hue-${slot % BOX_HUES}`;
  }

  extensionCategory(data, selected, owners) {
    return `<div class="extension-category" data-category="${esc(data.name)}">
        <input type="checkbox" class="category-toggle" data-category-toggle aria-label="Tout cocher dans ${esc(data.name)}" title="Tout cocher dans ${esc(data.name)}">
        <details class="category-details">
          <summary class="category-summary">
            <span class="category-name">${esc(data.name)}</span>
            <span class="category-count"></span>
          </summary>
          <div class="category-extensions">
            ${data.extensions.map((ext) => this.extensionLabel(ext, selected.has(ext), owners.get(ext))).join("")}
          </div>
        </details>
      </div>`;
  }

  extensionLabel(ext, checked, owner = "") {
    const taken = owner && !checked;
    const note = taken ? `Déjà dans « ${owner} »` : extensionNotes[ext] || "";
    return `<label class="extension-checkbox${note && !taken ? " extension-checkbox--noted" : ""}" data-extension="${esc(ext.toLowerCase())}"${
      note ? ` title="${esc(note)}"` : ""
    }>
        <input type="checkbox" value="${esc(ext)}"${checked ? " checked" : ""}${taken ? " disabled" : ""}>
        <span class="extension-checkbox__text">${esc(ext)}</span>${note ? `<span class="visually-hidden">, ${esc(note)}</span>` : ""}
      </label>`;
  }

  extensionOwners(exceptFolderId) {
    const owners = new Map();
    for (const folder of this.folderManager.folders) {
      if (folder.id === exceptFolderId) continue;
      for (const ext of folder.extensions || []) owners.set(ext.toLowerCase(), folder.name);
    }
    return owners;
  }

  showFolderModal(folder = null) {
    const modal = document.getElementById("folderModal");
    const form = document.getElementById("folderForm");
    const nameInput = form.querySelector('input[name="folderName"]');
    const dateCheckbox = form.querySelector('input[name="organizeByDate"]');
    const keywordsInput = form.querySelector('input[name="keywords"]');
    const commonExtensionsDiv = document.getElementById("commonExtensions");
    const submitBtn = form.querySelector('button[type="submit"]');
    const modalTitle = document.getElementById("folderModalTitle");
    const commonExts = this.folderManager.getCommonExtensions();
    const owners = this.extensionOwners(folder?.id);

    form.reset();
    form.dataset.folderId = folder ? folder.id : "";
    nameInput.setCustomValidity("");
    nameInput.setAttribute("aria-invalid", "false");
    this.nameEdited = false;

    const selected = new Set(folder ? folder.extensions : []);
    const listed = new Set(Object.values(commonExts).flatMap((data) => data.extensions));

    if (folder) {
      modalTitle.textContent = "Modifier la boîte de rangement";
      submitBtn.textContent = "Enregistrer";
      nameInput.value = folder.name;
      dateCheckbox.checked = Boolean(folder.organizeByDate);
      keywordsInput.value = (folder.keywords || []).join(", ");
      form.querySelector("#folderCustomExtensions").value = folder.extensions
        .filter((ext) => !listed.has(ext))
        .join(", ");
      form.elements.destination.value = folder.destination || "";
      form.elements.minSizeMb.value = folder.minSizeMb || "";
      form.elements.maxSizeMb.value = folder.maxSizeMb || "";
    } else {
      modalTitle.textContent = "Nouvelle boîte de rangement";
      submitBtn.textContent = "Créer la boîte";
    }
    document.getElementById("folderAdvanced").open = Boolean(
      folder && (folder.destination || folder.minSizeMb || folder.maxSizeMb)
    );

    commonExtensionsDiv.innerHTML = Object.values(commonExts)
      .map((data) => this.extensionCategory(data, selected, owners))
      .join("");
    commonExtensionsDiv.querySelectorAll(".extension-category").forEach((category) => {
      this.syncCategory(category);
    });
    this.filterExtensions("");
    this.syncExtensionCount();

    modal.showModal();
  }

  closeFolderModal() {
    document.getElementById("folderModal").close();
  }

  async pickDestination() {
    try {
      const result = await window.electron.showDirectoryPicker();
      if (!result.canceled && result.filePath) {
        document.getElementById("folderDestination").value = result.filePath;
      }
    } catch {
      this.showNotification("Erreur lors de la sélection du dossier", "error");
    }
  }

  createDialog(id, labelId) {
    document.getElementById(id)?.remove();
    const dialog = document.createElement("dialog");
    dialog.className = "modal";
    dialog.id = id;
    dialog.setAttribute("aria-labelledby", labelId);
    dialog.addEventListener("close", () => dialog.remove());
    document.body.appendChild(dialog);
    return dialog;
  }

  confirmAction({ title, message, confirmLabel, danger = false }) {
    const dialog = this.createDialog("confirmDialog", "confirmDialogTitle");
    dialog.setAttribute("aria-describedby", "confirmDialogMessage");
    dialog.innerHTML = `
      <div class="modal-content modal-content--narrow">
        <div class="modal-header">
          <h3 class="modal-title" id="confirmDialogTitle"></h3>
        </div>
        <p class="confirm-message" id="confirmDialogMessage"></p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-dialog" autofocus>Annuler</button>
          <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"}" data-confirm></button>
        </div>
      </div>`;
    dialog.querySelector(".modal-title").textContent = title;
    dialog.querySelector(".confirm-message").textContent = message;
    dialog.querySelector("[data-confirm]").textContent = confirmLabel;

    return new Promise((resolve) => {
      dialog.querySelector("[data-confirm]").addEventListener("click", () => dialog.close("confirm"));
      dialog.addEventListener("close", () => resolve(dialog.returnValue === "confirm"));
      dialog.showModal();
    });
  }

  showDialogMessage(dialog, message, type) {
    dialog.querySelector(".dialog-message")?.remove();
    const note = document.createElement("p");
    note.className = `dialog-message dialog-message--${type}`;
    note.setAttribute("role", type === "error" ? "alert" : "status");
    note.innerHTML = icon(NOTIFICATION_ICONS[type] || "info");
    note.append(message);
    dialog.querySelector(".modal-actions").before(note);
    dialog.addEventListener("close", () => note.remove(), { once: true });
  }

  instanceFoldersContent(instance) {
    return `
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title-group">
            <h3 class="modal-title" id="instanceFoldersTitle">Boîtes de cet emplacement</h3>
            <p class="modal-subtitle path-text">${esc(instance.path)}</p>
          </div>
          <button type="button" class="modal-close" data-action="close-dialog" aria-label="Fermer">${icon("x")}</button>
        </div>
        <div class="instance-folders-list">
          ${instance.customFolders
            .map(
              (folder) => `
            <div class="instance-folder-item ${this.hueClass(folder.id)}" data-folder-id="${esc(folder.id)}">
              <div class="instance-folder-header">
                <span class="box-swatch box-swatch--sm">${icon("box")}</span>
                <span class="folder-name">${esc(folder.name)}</span>
              </div>
              <div class="instance-folder-extensions">
                ${folder.extensions
                  .map(
                    (ext) => `
                  <span class="extension-tag extension-tag--removable">
                    ${esc(ext)}
                    <button type="button" class="remove-extension" data-action="remove-extension" data-instance="${esc(instance.id)}" data-folder="${esc(folder.id)}" data-ext="${esc(ext)}" aria-label="Retirer ${esc(ext)}">${icon("x")}</button>
                  </span>`
                  )
                  .join("")}
                <button type="button" class="btn btn-sm btn-ghost add-extension" data-action="add-extension" data-instance="${esc(instance.id)}" data-folder="${esc(folder.id)}" aria-label="Ajouter une extension à ${esc(folder.name)}">
                  ${icon("plus")}
                  Ajouter
                </button>
              </div>
            </div>`
            )
            .join("")}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-dialog" autofocus>Fermer</button>
        </div>
      </div>`;
  }

  showInstanceFoldersModal(instanceId) {
    let instance;
    try {
      instance = this.folderManager.findInstance(instanceId);
    } catch (error) {
      this.showNotification(error.message, "error");
      return;
    }
    this.folderManager.ensureCustomFolders(instance);

    const existing = document.getElementById("instanceFoldersModal");
    if (existing && existing.open) {
      existing.innerHTML = this.instanceFoldersContent(instance);
      return;
    }
    const dialog = this.createDialog("instanceFoldersModal", "instanceFoldersTitle");
    dialog.innerHTML = this.instanceFoldersContent(instance);
    dialog.showModal();
  }

  showAddExtensionDialog(instanceId, folderId) {
    const dialog = this.createDialog("addExtensionModal", "addExtensionTitle");
    dialog.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h3 class="modal-title" id="addExtensionTitle">Ajouter une extension</h3>
          <button type="button" class="modal-close" data-action="close-dialog" aria-label="Fermer">${icon("x")}</button>
        </div>
        <form id="addExtensionForm">
          <div class="form-scrollable-content">
            <div class="form-group">
              <label class="form-label" for="newExtension">Extension</label>
              <input type="text" class="form-input" id="newExtension" name="newExtension"
                     placeholder="Ex : .png" pattern="\\.[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,23}" required autofocus aria-invalid="false" aria-describedby="newExtensionHelp">
              <small class="form-help" id="newExtensionHelp">Commence par un point, par exemple .png ou .pdf</small>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-action="close-dialog">Annuler</button>
            <button type="submit" class="btn btn-primary">Ajouter</button>
          </div>
        </form>
      </div>`;

    dialog.querySelector("form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const extension = dialog.querySelector("#newExtension").value.toLowerCase();
      try {
        const instance = this.folderManager.findInstance(instanceId);
        const folder = instance.customFolders.find((f) => f.id === folderId);
        await this.folderManager.updateInstanceFolderExtensions(instanceId, folderId, [
          ...folder.extensions,
          extension,
        ]);
        dialog.close();
        this.renderInstances();
        this.showInstanceFoldersModal(instanceId);
      } catch (error) {
        this.showNotification(error.message, "error");
      }
    });

    dialog.showModal();
  }

  async removeInstanceExtension(instanceId, folderId, extension) {
    try {
      const instance = this.folderManager.findInstance(instanceId);
      const folder = instance.customFolders.find((f) => f.id === folderId);
      const newExtensions = folder.extensions.filter((ext) => ext !== extension);
      if (newExtensions.length === 0 && (folder.keywords || []).length === 0) {
        this.showNotification("Une boîte doit garder au moins une extension.", "error");
        return;
      }
      await this.folderManager.updateInstanceFolderExtensions(instanceId, folderId, newExtensions);
      this.renderInstances();
      this.showInstanceFoldersModal(instanceId);
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  async deleteFolder(folderId) {
    if (
      !(await this.confirmAction({
        title: "Supprimer cette boîte ?",
        message: "Les fichiers déjà rangés restent à leur place. La boîte ne recevra plus rien.",
        confirmLabel: "Supprimer la boîte",
        danger: true,
      }))
    )
      return;
    try {
      await this.folderManager.deleteFolder(folderId);
      this.renderFolders();
      this.updateStats();
      this.showNotification("Boîte supprimée", "success");
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  hasBoxes(instanceId) {
    const instance = this.folderManager.instances.find((i) => i.id === instanceId);
    if (!instance || this.folderManager.instanceRules(instance).length > 0) return true;
    if (instance.catchAll || instance.sortFolders || instance.trash?.enabled) return true;
    this.showNotification("Crée d'abord une boîte : sans boîte, aucun fichier ne peut être rangé.", "error");
    return false;
  }

  describeFailures(errors) {
    const more = errors.length > 3 ? `\n… et ${plural(errors.length - 3, "autre", "autres")}` : "";
    return `${plural(
      errors.length,
      "fichier n'a pas pu être déplacé",
      "fichiers n'ont pas pu être déplacés"
    )} :\n${errors.slice(0, 3).join("\n")}${more}`;
  }

  describeCleanResult(result) {
    const errors = result.errors || [];
    const trashed = result.trashedFiles || 0;
    const duplicates = result.duplicateFiles || 0;
    const waiting = (result.waiting || []).length;
    const sorted = plural(result.processedFiles - trashed, "fichier rangé", "fichiers rangés");
    const left = result.totalFiles - result.processedFiles - errors.length;
    const extras = [];
    if (trashed > 0) {
      extras.push(
        `${plural(trashed, "fichier envoyé", "fichiers envoyés")} à la Corbeille Windows${
          duplicates > 0 ? ` (dont ${plural(duplicates, "doublon identique", "doublons identiques")})` : ""
        }. Pour en récupérer un, ouvre la Corbeille.`
      );
    }
    if (waiting > 0) {
      extras.push(`${plural(waiting, "fichier attend", "fichiers attendent")} encore la fin du délai.`);
    }
    if (result.stopped) extras.push("Rangement arrêté : le reste n'a pas bougé.");
    const notes = [...extras, ...(result.notes || [])].map((note) => `\n${note}`).join("");

    if (errors.length > 0) {
      return { type: "error", message: `${sorted}. ${this.describeFailures(errors)}${notes}` };
    }
    if (result.processedFiles === 0) {
      let message = "Rien à ranger : ce dossier est déjà en ordre.";
      if (result.stopped || waiting > 0) message = "Aucun fichier rangé.";
      else if (left > 0) {
        message = `Rien à ranger : aucune boîte ne prend ${left > 1 ? `les ${left} fichiers présents` : "le fichier présent"}.`;
      }
      return { type: "info", message: message + notes };
    }
    return {
      type: "success",
      message:
        `Rangement terminé : ${sorted}` +
        (left > 0 ? `, ${plural(left, "laissé", "laissés")} sur place (aucune boîte ne correspond)` : "") +
        notes,
    };
  }

  async cleanInstance(instanceId) {
    if (!this.hasBoxes(instanceId)) return;
    if (this.folderManager.instances.find((i) => i.id === instanceId)?.needsPreview) {
      return this.showPreviewModal(instanceId);
    }
    const pending = this.folderManager.cleanInstance(instanceId);
    this.renderInstances();
    try {
      const response = await pending;
      const { message, type } = this.describeCleanResult(response.result);
      this.showNotification(message, type);
    } catch (error) {
      this.showNotification("Rangement impossible : " + error.message, "error");
    }
    this.progress.delete(instanceId);
    this.renderInstances();
  }

  async previewAction(instanceId, work, message) {
    try {
      await work();
    } catch (error) {
      this.showNotification(error.message, "error");
      return;
    }
    this.renderFolders();
    this.updateStats();
    await this.showPreviewModal(instanceId);
    this.showNotification(message, "success");
  }

  createBoxFor(instanceId, extension) {
    const name = `Fichiers ${extension.slice(1).toUpperCase()}`;
    return this.previewAction(
      instanceId,
      () => this.folderManager.addFolder(name, [extension]),
      `Boîte « ${name} » créée pour ${extension}. Renomme-la quand tu veux depuis tes boîtes.`
    );
  }

  addExtensionToBox(instanceId, extension, folderId) {
    const instance = this.folderManager.instances.find((i) => i.id === instanceId);
    const folder = (instance?.customFolders || []).find((f) => f.id === folderId);
    if (!folder) {
      this.showNotification("Boîte introuvable dans cet emplacement !", "error");
      return undefined;
    }
    return this.previewAction(
      instanceId,
      () =>
        this.folderManager.updateInstanceFolderExtensions(instanceId, folderId, [
          ...folder.extensions,
          extension,
        ]),
      `${extension} ajoutée à la boîte « ${folder.name} » pour cet emplacement.`
    );
  }

  previewNames(names, row = (name) => `<span class="preview-file__name path-text">${esc(name)}</span>`) {
    const rest = names.length - MAX_LISTED_ROWS;
    return `<details class="preview-files">
        <summary class="preview-group__files path-text">${esc(sampleNames(names.map((n) => n.file ?? n)))}</summary>
        <ul class="preview-files__list">
          ${names
            .slice(0, MAX_LISTED_ROWS)
            .map((name) => `<li class="preview-file">${row(name)}</li>`)
            .join("")}
          ${rest > 0 ? `<li class="preview-file form-help">… et ${plural(rest, "autre", "autres")}</li>` : ""}
        </ul>
      </details>`;
  }

  previewSection(title, count, body, help = "") {
    return `<div class="preview-unmatched">
        <p class="preview-group__title"><span class="folder-name">${title}</span><span class="counter">${count}</span></p>
        ${body}
        ${help ? `<p class="form-help">${help}</p>` : ""}
      </div>`;
  }

  unmatchedSection(instance, unmatched) {
    const byExtension = new Map();
    for (const file of unmatched) {
      const extension = fileExtension(file);
      if (!EXTENSION_FORMAT.test(extension)) continue;
      byExtension.set(extension, (byExtension.get(extension) || 0) + 1);
    }
    const boxes = instance.customFolders || [];
    const rows = Array.from(byExtension)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_EXTENSION_ROWS)
      .map(
        ([extension, count]) => `
        <li class="preview-ext">
          <span class="extension-tag">${esc(extension)}</span>
          <span class="form-help preview-ext__count">${plural(count, "fichier", "fichiers")}</span>
          <button type="button" class="btn btn-sm btn-secondary" data-action="create-box-for" data-id="${esc(instance.id)}" data-ext="${esc(extension)}">Créer une boîte pour ${esc(extension)}</button>
          ${
            boxes.length > 0
              ? `<span class="preview-ext__add">
                  <span class="form-help">ou l'ajouter à</span>
                  <select class="form-input" aria-label="Boîte existante pour ${esc(extension)}">
                    ${boxes.map((box) => `<option value="${esc(box.id)}">${esc(box.name)}</option>`).join("")}
                  </select>
                  <button type="button" class="btn btn-sm btn-secondary" data-action="add-to-box" data-id="${esc(instance.id)}" data-ext="${esc(extension)}" aria-label="Ajouter ${esc(extension)} à la boîte choisie">Ajouter</button>
                </span>`
              : ""
          }
        </li>`
      )
      .join("");
    return this.previewSection(
      "Restent sur place",
      unmatched.length,
      `${this.previewNames(unmatched)}${rows ? `<ul class="preview-ext-list">${rows}</ul>` : ""}`,
      "Aucune boîte ne prend ces fichiers. Crée une boîte pour leur extension, ou ajoute-la à une boîte que tu as déjà."
    );
  }

  async showPreviewModal(instanceId) {
    if (!this.hasBoxes(instanceId)) return;
    let instance;
    let preview;
    try {
      instance = this.folderManager.findInstance(instanceId);
      this.folderManager.ensureCustomFolders(instance);
      preview = await this.folderManager.previewInstance(instanceId);
      if (instance.needsPreview) {
        await this.folderManager.markPreviewed(instanceId);
        this.renderInstances();
      }
    } catch (error) {
      this.showNotification("Aperçu impossible : " + error.message, "error");
      return;
    }

    const groups = new Map();
    for (const item of preview.plan) {
      if (!groups.has(item.folder)) groups.set(item.folder, []);
      groups.get(item.folder).push(item);
    }
    const excludeButton = (file) =>
      `<button type="button" class="btn btn-sm btn-ghost" data-action="exclude-file" data-id="${esc(instance.id)}" data-file="${esc(file)}">Ne jamais ranger</button>`;
    const planRow = (item) =>
      `<span class="preview-file__name path-text">${esc(item.file)}${
        item.duplicate ? ` <span class="badge">Doublon identique : ira à la Corbeille</span>` : ""
      }</span>${excludeButton(item.file)}`;
    const rules = this.folderManager.instanceRules(instance);
    const groupItems = Array.from(groups, ([name, items]) => {
      const rule = rules.find((f) => f.name === name);
      const destination = items.find((item) => item.destination)?.destination;
      const duplicates = items.filter((item) => item.duplicate).length;
      return `
        <li class="preview-group ${this.hueClass(rule?.id)}">
          <span class="box-swatch box-swatch--sm">${icon("box")}</span>
          <div class="preview-group__body">
            <p class="preview-group__title"><span class="folder-name">${esc(name)}</span><span class="counter">${items.length}</span></p>
            ${destination ? `<p class="form-help path-text">Vers ${esc(destination)}</p>` : ""}
            ${duplicates > 0 ? `<p class="form-help">Dont ${plural(duplicates, "doublon identique qui ira", "doublons identiques qui iront")} à la Corbeille Windows.</p>` : ""}
            ${this.previewNames(items, planRow)}
          </div>
        </li>`;
    }).join("");

    const unmatched = preview.unmatched || [];
    const toTrash = preview.toTrash || [];
    const waiting = preview.waiting || [];
    const excluded = preview.excluded || [];
    const keptFolders = preview.keptFolders || [];
    const canRun = groups.size > 0 || toTrash.length > 0;
    let lead = "Rien à ranger ici pour l'instant.";
    if (groups.size > 0) {
      lead = `${plural(preview.plan.length, "fichier ira", "fichiers iront")} dans ${plural(groups.size, "boîte", "boîtes")}. Rien n'a encore bougé.`;
    } else if (toTrash.length > 0) {
      lead = "Aucun fichier à mettre en boîte. Rien n'a encore bougé.";
    }

    const dialog = this.createDialog("previewModal", "previewTitle");
    dialog.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title-group">
            <h3 class="modal-title" id="previewTitle">Aperçu du rangement</h3>
            <p class="modal-subtitle path-text">${esc(instance.path)}</p>
          </div>
          <button type="button" class="modal-close" data-action="close-dialog" aria-label="Fermer">${icon("x")}</button>
        </div>
        <div class="form-scrollable-content">
          <p class="preview-lead">${lead}</p>
          ${groups.size > 0 ? `<ul class="preview-list">${groupItems}</ul>` : ""}
          ${
            toTrash.length > 0
              ? this.previewSection(
                  "Iront à la Corbeille",
                  toTrash.length,
                  this.previewNames(toTrash, (name) => `<span class="preview-file__name path-text">${esc(name)}</span>${excludeButton(name)}`),
                  "Vieux fichiers, selon les réglages de cet emplacement. Corbeille Windows uniquement : tu peux les y récupérer, mais « Annuler le rangement » ne les en sort pas."
                )
              : ""
          }
          ${
            waiting.length > 0
              ? this.previewSection(
                  "Attendent encore",
                  waiting.length,
                  this.previewNames(
                    waiting,
                    (entry) =>
                      `<span class="preview-file__name path-text">${esc(entry.file)}</span><span class="form-help">encore ${formatRemaining(entry.remainingMs)}</span>`
                  ),
                  "Arrivés trop récemment : ils seront rangés une fois le délai passé."
                )
              : ""
          }
          ${unmatched.length > 0 ? this.unmatchedSection(instance, unmatched) : ""}
          ${
            excluded.length > 0
              ? this.previewSection(
                  "Jamais rangés",
                  excluded.length,
                  this.previewNames(excluded),
                  "Tu as demandé de ne pas y toucher. Liste modifiable dans les réglages de l'emplacement."
                )
              : ""
          }
          ${
            keptFolders.length > 0
              ? this.previewSection(
                  "Dossiers de projet laissés en place",
                  keptFolders.length,
                  this.previewNames(keptFolders),
                  "Ils contiennent du code ou un projet : les déplacer pourrait le casser."
                )
              : ""
          }
          ${
            preview.notes?.length
              ? `<div class="preview-unmatched preview-notes">
                  <p class="preview-group__title"><span class="folder-name">Hors de ce dossier</span></p>
                  ${preview.notes.map((note) => `<p class="form-help">${esc(note)}</p>`).join("")}
                </div>`
              : ""
          }
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-dialog" autofocus>Fermer</button>
          ${
            canRun
              ? `<button type="button" class="btn btn-primary" data-action="confirm-preview" data-id="${esc(instance.id)}">${icon("sort")}Ranger maintenant</button>`
              : ""
          }
        </div>
      </div>`;
    dialog.showModal();
  }

  ruleSummary(instance) {
    const settings = this.folderManager.instanceSettings(instance);
    const parts = [];
    const delay = MIN_AGE_CHOICES.find((choice) => choice.value === settings.minAgeMs);
    if (delay?.short) parts.push(`Attend ${delay.short} avant de ranger`);
    if (settings.exclusions.length > 0) {
      parts.push(plural(settings.exclusions.length, "fichier jamais rangé", "fichiers jamais rangés"));
    }
    if (settings.catchAll) parts.push("Boîte Divers");
    if (settings.sortFolders) parts.push("Dossiers rangés");
    if (settings.trash.enabled) {
      parts.push(`Corbeille après ${plural(settings.trash.days, "jour", "jours")}`);
    }
    return parts;
  }

  showInstanceSettingsModal(instanceId) {
    let instance;
    try {
      instance = this.folderManager.findInstance(instanceId);
    } catch (error) {
      this.showNotification(error.message, "error");
      return;
    }
    const settings = this.folderManager.instanceSettings(instance);
    const dialog = this.createDialog("instanceSettingsModal", "instanceSettingsTitle");
    dialog.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title-group">
            <h3 class="modal-title" id="instanceSettingsTitle">Réglages de l'emplacement</h3>
            <p class="modal-subtitle path-text">${esc(instance.path)}</p>
          </div>
          <button type="button" class="modal-close" data-action="close-dialog" aria-label="Fermer">${icon("x")}</button>
        </div>
        <form id="instanceSettingsForm">
          <div class="form-scrollable-content">
            <div class="form-group">
              <label class="form-label" for="settingsMinAge">Attendre avant de ranger</label>
              <select class="form-input" id="settingsMinAge" name="minAgeMs" aria-describedby="settingsMinAgeHelp">
                ${MIN_AGE_CHOICES.map(
                  (choice) =>
                    `<option value="${choice.value}"${choice.value === settings.minAgeMs ? " selected" : ""}>${esc(choice.label)}</option>`
                ).join("")}
              </select>
              <small class="form-help" id="settingsMinAgeHelp">Un fichier arrivé depuis moins longtemps reste sur place, le temps que tu t'en serves. Il est rangé plus tard, sans être oublié.</small>
            </div>
            <div class="form-group">
              <label class="form-label" for="settingsExclusions">Fichiers à ne jamais ranger</label>
              <textarea class="form-input" id="settingsExclusions" name="exclusions" rows="4" spellcheck="false" aria-describedby="settingsExclusionsHelp">${esc(settings.exclusions.join("\n"))}</textarea>
              <small class="form-help" id="settingsExclusionsHelp">Un nom par ligne, extension comprise. L'étoile remplace n'importe quel texte : *.torrent ou brouillon*</small>
            </div>
            <div class="form-group">
              <label class="auto-clean-toggle">
                <input type="checkbox" class="switch" name="catchAll"${settings.catchAll ? " checked" : ""}>
                Ranger dans une boîte « Divers » les fichiers qu'aucune boîte ne prend
              </label>
            </div>
            <div class="form-group">
              <label class="auto-clean-toggle">
                <input type="checkbox" class="switch" name="sortFolders" aria-describedby="settingsFoldersHelp"${settings.sortFolders ? " checked" : ""}>
                Ranger aussi les dossiers en vrac dans une boîte « Dossiers »
              </label>
              <small class="form-help" id="settingsFoldersHelp">Tes boîtes, les dossiers de projet (code, .git…) et les dossiers de Windows ne bougent jamais.</small>
            </div>
            <fieldset class="form-group form-fieldset">
              <legend class="form-label">Vieux fichiers</legend>
              <label class="auto-clean-toggle">
                <input type="checkbox" class="switch" name="trashEnabled" aria-describedby="settingsTrashHelp"${settings.trash.enabled ? " checked" : ""}>
                Envoyer les vieux fichiers à la Corbeille
              </label>
              <div class="input-row">
                <div class="form-group">
                  <label class="form-label" for="settingsTrashDays">Après combien de jours</label>
                  <input type="number" class="form-input" id="settingsTrashDays" name="trashDays" min="1" max="3650" step="1" required aria-invalid="false" value="${esc(settings.trash.days)}">
                </div>
                <div class="form-group">
                  <label class="form-label" for="settingsTrashExtensions">Extensions concernées</label>
                  <input type="text" class="form-input" id="settingsTrashExtensions" name="trashExtensions" value="${esc(settings.trash.extensions.join(", "))}">
                </div>
              </div>
              <small class="form-help" id="settingsTrashHelp">Corbeille Windows uniquement, jamais de suppression définitive. Un aperçu t'est montré avant la première fois. Pour récupérer un fichier, ouvre la Corbeille : « Annuler le rangement » ne l'en sort pas.</small>
            </fieldset>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-action="close-dialog">Annuler</button>
            <button type="submit" class="btn btn-primary">Enregistrer</button>
          </div>
        </form>
      </div>`;

    dialog.querySelector("form").addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      const wasPending = instance.needsPreview === true;
      try {
        await this.folderManager.updateInstanceSettings(instanceId, {
          minAgeMs: Number(data.get("minAgeMs")),
          exclusions: String(data.get("exclusions") || "").split(/\r?\n/),
          catchAll: data.get("catchAll") === "on",
          sortFolders: data.get("sortFolders") === "on",
          trash: {
            enabled: data.get("trashEnabled") === "on",
            days: Number(data.get("trashDays")),
            extensions: String(data.get("trashExtensions") || "")
              .split(/[\s,;]+/)
              .filter((ext) => ext.length > 0),
          },
        });
      } catch (error) {
        this.showNotification(error.message, "error");
        return;
      }
      dialog.close();
      this.renderInstances();
      this.showNotification(
        instance.needsPreview && !wasPending
          ? "Réglages enregistrés. La Corbeille vient d'être activée : regarde l'aperçu avant le prochain rangement."
          : "Réglages enregistrés",
        "success"
      );
    });

    dialog.showModal();
  }

  journalRef(entry) {
    return {
      instanceId: entry.instanceId,
      run: entry.run,
      source: entry.source,
      destination: entry.destination,
    };
  }

  async showJournalModal(term = "") {
    try {
      const entries = await window.electron.readJournal();
      this.journal = entries.filter(
        (entry) => entry.trashed || parentPath(entry.source) !== parentPath(entry.destination)
      );
    } catch (error) {
      this.showNotification("Journal illisible : " + error.message, "error");
      return;
    }
    const dialog = this.createDialog("journalModal", "journalTitle");
    dialog.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <div class="modal-title-group">
            <h3 class="modal-title" id="journalTitle">Où est passé mon fichier ?</h3>
            <p class="modal-subtitle">Tout ce que l'application a déplacé, du plus récent au plus ancien.</p>
          </div>
          <button type="button" class="modal-close" data-action="close-dialog" aria-label="Fermer">${icon("x")}</button>
        </div>
        <div class="form-scrollable-content">
          <div class="quick-search">
            ${icon("search")}
            <input type="search" id="journalSearch" class="search-input" placeholder="Nom du fichier" aria-label="Rechercher un fichier déplacé" autofocus>
          </div>
          <p class="form-help" id="journalCount" role="status"></p>
          <ul class="journal-list" id="journalList"></ul>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-dialog">Fermer</button>
        </div>
      </div>`;
    const search = dialog.querySelector("#journalSearch");
    search.value = term;
    search.addEventListener("input", () => this.renderJournal(search.value));
    this.renderJournal(term);
    dialog.showModal();
  }

  renderJournal(term) {
    const needle = term.trim().toLowerCase();
    const matches = this.journal
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => baseName(entry.source).toLowerCase().includes(needle));
    let summary = plural(matches.length, "fichier déplacé", "fichiers déplacés");
    if (this.journal.length === 0) summary = "Aucun fichier déplacé pour l'instant.";
    else if (matches.length === 0) summary = "Aucun fichier déplacé ne porte ce nom.";
    else if (matches.length > MAX_LISTED_ROWS) {
      summary += ` : les ${MAX_LISTED_ROWS} plus récents sont affichés, précise ta recherche pour voir les autres.`;
    }
    document.getElementById("journalCount").textContent = summary;
    document.getElementById("journalList").innerHTML = matches
      .slice(0, MAX_LISTED_ROWS)
      .map(({ entry, index }) => {
        const name = baseName(entry.source);
        const when = formatWhen(entry.timestamp);
        const where = entry.trashed
          ? "Envoyé à la Corbeille Windows : ouvre la Corbeille pour le récupérer"
          : `Rangé dans ${parentPath(entry.destination)}`;
        return `
        <li class="journal-item">
          <div class="journal-item__body">
            <p class="journal-item__name path-text">${esc(name)}${entry.folder ? ` <span class="badge">Dossier</span>` : ""}</p>
            <p class="form-help path-text">${esc(where)}${when ? `, le ${esc(when)}` : ""}</p>
          </div>
          ${
            entry.trashed
              ? ""
              : `<div class="journal-item__actions">
                  <button type="button" class="btn btn-icon" data-action="journal-reveal" data-index="${index}" title="Ouvrir le dossier" aria-label="Ouvrir le dossier qui contient ${esc(name)}">${icon("folder-open")}</button>
                  <button type="button" class="btn btn-icon" data-action="journal-restore" data-index="${index}" title="Remettre à sa place" aria-label="Remettre ${esc(name)} à sa place">${icon("undo")}</button>
                </div>`
          }
        </li>`;
      })
      .join("");
  }

  async revealJournalItem(entry) {
    if (!entry) return;
    try {
      const result = await window.electron.revealJournalItem(this.journalRef(entry));
      if (!result.success) this.showNotification(result.error, "error");
    } catch (error) {
      this.showNotification("Ouverture impossible : " + error.message, "error");
    }
  }

  async restoreJournalItem(entry) {
    if (!entry) return;
    const term = document.getElementById("journalSearch")?.value || "";
    try {
      const { excluded } = await this.folderManager.restoreJournalItem(entry);
      await this.showJournalModal(term);
      this.renderInstances();
      this.showNotification(
        `« ${baseName(entry.source)} » est revenu à sa place.${
          excluded ? " Ajouté aux fichiers à ne jamais ranger, pour que la Sentinelle ne le reprenne pas." : ""
        }`,
        "success"
      );
    } catch (error) {
      this.showNotification("Annulation impossible : " + error.message, "error");
    }
  }

  async openInstanceFolder(instanceId) {
    try {
      await this.folderManager.openInstanceFolder(instanceId);
    } catch (error) {
      this.showNotification("Ouverture impossible : " + error.message, "error");
    }
  }

  async createStarterFolders() {
    try {
      const created = await this.folderManager.createStarterFolders();
      this.renderFolders();
      this.updateStats();
      this.showNotification(
        created.length > 0
          ? `${plural(created.length, "boîte créée", "boîtes créées")} : ${created.map((f) => f.name).join(", ")}. Modifie-les à ta guise.`
          : "Les boîtes classiques existent déjà.",
        created.length > 0 ? "success" : "info"
      );
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  async restoreInstance(instanceId) {
    const run = this.folderManager.lastRun(instanceId);
    if (!run) {
      this.showNotification("Aucun rangement à annuler pour cet emplacement", "info");
      return;
    }
    const when = run.timestamp ? ` du ${formatWhen(run.timestamp)}` : "";
    if (
      !(await this.confirmAction({
        title: "Annuler le dernier rangement ?",
        message: `${plural(run.files, "fichier rangé", "fichiers rangés")} lors du rangement${when} ${
          run.files > 1 ? "retournent" : "retourne"
        } à ${run.files > 1 ? "leur" : "sa"} place d'origine.`,
        confirmLabel: "Annuler le rangement",
      }))
    )
      return;
    const pending = this.folderManager.restoreInstance(instanceId);
    this.renderInstances();
    try {
      const { restored, missing, trashed, failed, sentinelDisabled } = await pending;
      let message = `Rangement annulé : ${plural(restored, "fichier remis à sa place", "fichiers remis à leur place")}`;
      if (missing > 0) {
        message += `\n${plural(missing, "fichier introuvable", "fichiers introuvables")} (déplacé ou supprimé depuis), ignoré.`;
      }
      if (failed.length > 0) {
        message += `\n${plural(failed.length, "fichier non remis", "fichiers non remis")}, encore annulable plus tard :\n${failed
          .slice(0, 3)
          .map((f) => `${f.file} : ${f.error}`)
          .join("\n")}`;
      }
      if (trashed > 0) {
        message += `\n${plural(trashed, "fichier reste", "fichiers restent")} dans la Corbeille Windows : ouvre la Corbeille pour ${trashed > 1 ? "les" : "le"} restaurer.`;
      }
      if (sentinelDisabled) message += "\nMode Sentinelle désactivé pour cet emplacement.";
      this.showNotification(message, failed.length > 0 ? "error" : "success");
    } catch (error) {
      this.showNotification("Annulation impossible : " + error.message, "error");
    }
    this.renderInstances();
  }

  async deleteInstance(instanceId) {
    if (
      !(await this.confirmAction({
        title: "Supprimer cet emplacement ?",
        message: "Le dossier et ses fichiers ne sont pas touchés. L'application arrête simplement de le ranger.",
        confirmLabel: "Supprimer l'emplacement",
        danger: true,
      }))
    )
      return;
    try {
      await this.folderManager.deleteInstance(instanceId);
      this.renderInstances();
      this.updateStats();
      this.showNotification("Emplacement supprimé", "success");
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  async cleanAllInstances() {
    const idle = this.folderManager.instances.filter((i) => !this.folderManager.isBusy(i));
    const ready = idle.filter((i) => !i.needsPreview);
    const unseen = idle.length - ready.length;
    if (ready.length === 0) {
      this.showNotification(
        unseen > 0
          ? "Regarde d'abord l'aperçu de tes emplacements (bouton Ranger) : rien ne bouge avant ton accord."
          : "Aucun emplacement prêt à être rangé",
        "error"
      );
      return;
    }
    if (
      !(await this.confirmAction({
        title: "Ranger tous les emplacements ?",
        message: `Les fichiers de ${plural(ready.length, "emplacement", "emplacements")} vont être rangés dans leurs boîtes.`,
        confirmLabel: "Tout ranger",
      }))
    ) {
      return;
    }

    let success = 0;
    let files = 0;
    const failures = [];
    for (const instance of ready) {
      const pending = this.folderManager.cleanInstance(instance.id);
      this.renderInstances();
      try {
        const response = await pending;
        files += response.result.processedFiles;
        if (response.result.errors?.length) {
          failures.push(`${instance.path} : ${plural(response.result.errors.length, "fichier non déplacé", "fichiers non déplacés")}`);
        } else success++;
      } catch (error) {
        failures.push(`${instance.path} : ${error.message.replace(IPC_ERROR_PREFIX, "")}`);
      }
      this.progress.delete(instance.id);
    }
    this.renderInstances();
    let message = `Rangement terminé : ${plural(success, "emplacement rangé", "emplacements rangés")}, ${plural(files, "fichier déplacé", "fichiers déplacés")}`;
    if (unseen > 0) {
      message += `\n${plural(unseen, "emplacement attend", "emplacements attendent")} encore ton aperçu : rien n'y a bougé.`;
    }
    if (failures.length > 0) message += `\nProblème sur :\n${failures.join("\n")}`;
    this.showNotification(message, failures.length === 0 ? "success" : "error");
  }

  async removeAllInstances() {
    const count = this.folderManager.instances.length;
    if (count === 0) {
      this.showNotification("Aucun emplacement à supprimer", "error");
      return;
    }
    if (
      !(await this.confirmAction({
        title: "Supprimer tous les emplacements ?",
        message: `${plural(count, "emplacement va être retiré", "emplacements vont être retirés")}. Tes boîtes de rangement et tes fichiers sont conservés.`,
        confirmLabel: "Tout supprimer",
        danger: true,
      }))
    ) {
      return;
    }
    try {
      await this.folderManager.removeAllInstances();
      this.renderInstances();
      this.updateStats();
      this.showNotification("Tous les emplacements ont été supprimés", "success");
    } catch (error) {
      this.showNotification("Suppression impossible : " + error.message, "error");
    }
  }

  async resetApplication() {
    if (
      !(await this.confirmAction({
        title: "Réinitialiser l'application ?",
        message:
          "Tes boîtes, tes emplacements et l'historique des déplacements seront effacés. Tes fichiers restent où ils sont.\n\nImpossible de revenir en arrière.",
        confirmLabel: "Tout réinitialiser",
        danger: true,
      }))
    ) {
      return;
    }
    try {
      await this.folderManager.resetApplication();
      this.renderFolders();
      this.renderInstances();
      this.updateStats();
      this.showNotification("Application réinitialisée", "success");
    } catch (error) {
      this.showNotification("Réinitialisation impossible : " + error.message, "error");
    }
  }

  async exportSettings() {
    try {
      const result = await this.folderManager.exportSettings();
      if (result.success) this.showNotification("Réglages exportés", "success");
      else this.showNotification("Export annulé", "info");
    } catch (error) {
      this.showNotification("Export impossible : " + error.message, "error");
    }
  }

  async importSettings() {
    if (
      !(await this.confirmAction({
        title: "Importer des réglages ?",
        message:
          "Les réglages importés remplacent toutes tes boîtes actuelles. Les emplacements du fichier sont ajoutés avec leurs options ; ceux que tu as déjà sont mis à jour.",
        confirmLabel: "Choisir le fichier",
      }))
    ) {
      return;
    }
    try {
      const result = await this.folderManager.importSettings();
      if (!result.success) {
        this.showNotification("Import annulé", "info");
        return;
      }
      this.renderFolders();
      this.renderInstances();
      this.updateStats();
      let message = "Réglages importés";
      if (result.instances !== null) {
        message += ` : ${plural(result.instances, "emplacement repris", "emplacements repris")}`;
        if (result.added > 0) {
          message += `, dont ${plural(result.added, "nouveau", "nouveaux")} (aperçu demandé avant le premier rangement)`;
        }
      }
      if (result.missing.length > 0) {
        message += `\nDossiers introuvables sur ce PC, non ajoutés :\n${result.missing.join("\n")}`;
      }
      if (result.watcherErrors.length > 0) {
        message += `\nSentinelle désactivée :\n${result.watcherErrors.join("\n")}`;
      }
      this.showNotification(
        message,
        result.missing.length > 0 || result.watcherErrors.length > 0 ? "error" : "success"
      );
    } catch (error) {
      this.showNotification("Import impossible : " + error.message, "error");
    }
  }

  async toggleAllInstancesAutoClean() {
    if (this.folderManager.instances.length === 0) {
      this.showNotification("Aucun emplacement : ajoute d'abord un dossier à ranger", "error");
      return;
    }
    const enable = !this.folderManager.instances.every((i) => i.autoClean);
    try {
      await this.folderManager.setAllInstancesAutoClean(enable);
      this.renderInstances();
      this.showNotification(
        `Rangement au démarrage ${enable ? "activé" : "désactivé"} pour tous les emplacements`,
        "success"
      );
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  setupDragAndDrop() {
    const dropZone = document.getElementById("dragDropZone");

    dropZone.addEventListener("dragenter", (e) => {
      e.preventDefault();
      this.dragCounter++;
      dropZone.classList.add("drag-active");
    });
    dropZone.addEventListener("dragleave", (e) => {
      e.preventDefault();
      this.dragCounter--;
      if (this.dragCounter <= 0) {
        this.dragCounter = 0;
        dropZone.classList.remove("drag-active");
      }
    });
    dropZone.addEventListener("dragover", (e) => e.preventDefault());
    dropZone.addEventListener("drop", async (e) => {
      e.preventDefault();
      this.dragCounter = 0;
      dropZone.classList.remove("drag-active");
      const file = e.dataTransfer.files[0];
      if (file) await this.addInstance(window.electron.getPathForFile(file));
    });
  }

  async addInstance(path) {
    if (!path) return;
    try {
      await this.folderManager.addInstance(path);
      this.renderInstances();
      this.updateStats();
      this.showNotification(
        "Emplacement ajouté. Clique sur Ranger pour voir l'aperçu : rien ne bouge avant ton accord.",
        "success"
      );
    } catch (error) {
      this.showNotification(error.message, "error");
    }
  }

  renderFolders(searchQuery = "") {
    const foldersList = document.getElementById("foldersList");
    const folders = searchQuery
      ? this.folderManager.searchFolders(searchQuery)
      : this.folderManager.folders;

    if (folders.length === 0) {
      foldersList.innerHTML = `
        <div class="empty-state">
          ${icon("box", "empty-state__icon")}
          <p class="empty-state__text">${
            searchQuery
              ? "Aucune boîte ne correspond à ta recherche."
              : "Aucune boîte pour l'instant. Démarre avec les boîtes classiques (Images, Documents, Vidéos, Musique, Archives, Programmes) ou crée la tienne."
          }</p>
          ${
            searchQuery
              ? ""
              : `<div class="empty-state__actions">
                  <button type="button" class="btn btn-primary" data-action="starter-boxes">${icon("box")}Créer les boîtes classiques</button>
                  <button type="button" class="btn btn-secondary" data-action="new-folder">${icon("plus")}Créer une boîte</button>
                </div>`
          }
        </div>`;
      return;
    }

    foldersList.innerHTML =
      `<button type="button" class="folder-card folder-card--new" data-action="new-folder">
        ${icon("plus", "folder-card__new-icon")}
        <span class="folder-card__name">Nouvelle boîte</span>
      </button>` +
      folders
        .map(
          (folder) => `
      <div class="folder-card ${this.hueClass(folder.id)}" data-id="${esc(folder.id)}">
        <div class="folder-card__header">
          <span class="box-swatch">${icon("box")}</span>
          <div class="folder-card__info">
            <h3 class="folder-card__name">${esc(folder.name)}</h3>
            ${
              folder.organizeByDate ||
              (folder.keywords || []).length > 0 ||
              folder.destination ||
              folder.minSizeMb ||
              folder.maxSizeMb
                ? `<div class="folder-card__badges">
                    ${folder.organizeByDate ? `<span class="badge">${icon("calendar")}Par date</span>` : ""}
                    ${(folder.keywords || []).length > 0 ? `<span class="badge">${icon("tag")}Mots-clés</span>` : ""}
                    ${folder.destination ? `<span class="badge" title="${esc(folder.destination)}">${icon("folder-open")}Autre dossier</span>` : ""}
                    ${folder.minSizeMb || folder.maxSizeMb ? `<span class="badge">${icon("sliders")}Selon la taille</span>` : ""}
                  </div>`
                : ""
            }
          </div>
        </div>
        <div class="folder-card__extensions">
          ${folder.extensions
            .slice(0, 5)
            .map((ext) => `<span class="extension-tag">${esc(ext)}</span>`)
            .join("")}
          ${
            folder.extensions.length > 5
              ? `<span class="extension-tag extension-tag--more">+${folder.extensions.length - 5}</span>`
              : ""
          }
        </div>
        <div class="folder-card__actions">
          <button type="button" class="btn btn-icon" data-action="edit-folder" data-id="${esc(folder.id)}" title="Modifier" aria-label="Modifier ${esc(folder.name)}">
            ${icon("pencil")}
          </button>
          <button type="button" class="btn btn-icon btn-icon--danger" data-action="delete-folder" data-id="${esc(folder.id)}" title="Supprimer" aria-label="Supprimer ${esc(folder.name)}">
            ${icon("trash")}
          </button>
        </div>
      </div>`
        )
        .join("");
  }

  renderInstances() {
    const instancesList = document.getElementById("instancesList");
    const instances = this.folderManager.instances;
    const allAutoClean = instances.length > 0 && instances.every((i) => i.autoClean);
    document.getElementById("toggleAllAutocleanLabel").textContent = allAutoClean
      ? "Couper le rangement au démarrage du PC partout"
      : "Activer le rangement au démarrage du PC partout";

    if (instances.length === 0) {
      const places = this.folderManager.knownPlaces();
      instancesList.innerHTML = `
        <div class="empty-state empty-state--compact">
          <p class="empty-state__text">Aucun emplacement. Commence par un dossier courant, ou choisis-en un autre plus bas. Rien ne bouge avant que tu aies vu l'aperçu.</p>
          ${
            places.length > 0
              ? `<div class="empty-state__actions">
                  ${places
                    .map(
                      (place) =>
                        `<button type="button" class="btn btn-secondary" data-action="add-known-place" data-place="${esc(place.key)}" title="${esc(place.path)}">${icon("folder-plus")}${esc(KNOWN_PLACE_LABELS[place.key])}</button>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>`;
      return;
    }

    instancesList.innerHTML = instances
      .map((instance) => {
        const busy = this.folderManager.isBusy(instance) ? " disabled" : "";
        const status = STATUS_TEXT[instance.status] ? instance.status : "active";
        const run = this.folderManager.lastRun(instance.id);
        const when = run?.timestamp ? formatWhen(run.timestamp) : "";
        const lastRun = run
          ? `<p class="instance-card__last-run">Dernier rangement : ${plural(run.files, "fichier", "fichiers")}${
              when ? `, le ${esc(when)}` : ""
            }${run.runs > 1 ? ` (${run.runs} rangements annulables)` : ""}</p>`
          : "";
        const shared = this.folderManager.publicDesktopOption(instance);
        const sharedHelp = shared?.listed
          ? "Le Bureau public est déjà dans ta liste d'emplacements : il est rangé à part."
          : "Retire ces raccourcis du Bureau de tous les comptes du PC.";
        const sharedToggle = shared
          ? `<label class="auto-clean-toggle" title="${esc(sharedHelp)}">
            <input type="checkbox" class="switch" data-action="toggle-public-desktop" data-id="${esc(instance.id)}" aria-describedby="publicDesktopHelp${esc(instance.id)}"${
              shared.enabled ? " checked" : ""
            }${shared.listed ? " disabled" : ""}>
            Ranger aussi les raccourcis communs (Bureau public)
          </label>
          <p class="form-help instance-card__toggle-help" id="publicDesktopHelp${esc(instance.id)}">${esc(sharedHelp)}</p>`
          : "";
        const rules = this.ruleSummary(instance);
        const progress = this.progress.get(instance.id);
        return `
      <div class="instance-card" data-id="${esc(instance.id)}">
        <div class="instance-card__header">
          ${icon("folder", "instance-card__path-icon")}
          <p class="instance-card__path path-text">${esc(instance.path)}</p>
          <span class="instance-card__status instance-card__status--${status}">${STATUS_TEXT[status]}</span>
        </div>
        <div class="instance-card__toggles">
          <label class="auto-clean-toggle">
            <input type="checkbox" class="switch" data-action="toggle-autoclean" data-id="${esc(instance.id)}"${
              instance.autoClean ? " checked" : ""
            }>
            Ranger au démarrage du PC
          </label>
          <label class="auto-clean-toggle">
            <input type="checkbox" class="switch" data-action="toggle-sentinel" data-id="${esc(instance.id)}"${
              instance.watchMode ? " checked" : ""
            }>
            Sentinelle (en temps réel)
          </label>
          ${sharedToggle}
        </div>
        ${
          rules.length > 0
            ? `<div class="instance-card__rules">${rules.map((rule) => `<span class="badge">${esc(rule)}</span>`).join("")}</div>`
            : ""
        }
        ${
          instance.needsPreview
            ? `<p class="instance-card__hint">${icon("eye")}Aperçu à regarder avant le premier rangement : clique sur Ranger.</p>`
            : ""
        }
        ${lastRun}
        <div class="instance-card__progress"${progress ? "" : " hidden"}>
          <progress aria-label="Progression du rangement" max="${progress ? progress.total : 1}" value="${progress ? progress.done : 0}"></progress>
          <span class="instance-card__progress-text">${progress ? `${progress.done} / ${progress.total} éléments examinés` : ""}</span>
          <button type="button" class="btn btn-sm btn-secondary" data-action="stop-clean" data-id="${esc(instance.id)}">Arrêter</button>
        </div>
        <div class="instance-card__actions">
          <button type="button" class="btn btn-primary" data-action="clean-instance" data-id="${esc(instance.id)}"${busy}>
            ${icon("sort")}
            Ranger
          </button>
          <button type="button" class="btn btn-secondary" data-action="restore-instance" data-id="${esc(instance.id)}"${
            busy || (run ? "" : " disabled")
          } title="${run ? "Remettre les fichiers du dernier rangement à leur place" : "Aucun rangement à annuler"}">
            ${icon("undo")}
            Annuler le rangement
          </button>
          <div class="instance-card__tools">
          <button type="button" class="btn btn-icon" data-action="preview-instance" data-id="${esc(instance.id)}"${busy} title="Aperçu : voir ce qui serait rangé, sans rien déplacer" aria-label="Aperçu du rangement de ${esc(instance.path)}">
            ${icon("eye")}
          </button>
          <button type="button" class="btn btn-icon" data-action="open-instance" data-id="${esc(instance.id)}" title="Ouvrir le dossier" aria-label="Ouvrir le dossier ${esc(instance.path)}">
            ${icon("folder-open")}
          </button>
          <button type="button" class="btn btn-icon" data-action="customize-instance" data-id="${esc(instance.id)}" title="Personnaliser les boîtes" aria-label="Personnaliser les boîtes de ${esc(instance.path)}">
            ${icon("sliders")}
          </button>
          <button type="button" class="btn btn-icon" data-action="instance-settings" data-id="${esc(instance.id)}" title="Réglages de l'emplacement : délai, exclusions, Corbeille, dossiers" aria-label="Réglages de l'emplacement ${esc(instance.path)}">
            ${icon("gear")}
          </button>
          <button type="button" class="btn btn-icon btn-icon--danger" data-action="delete-instance" data-id="${esc(instance.id)}" title="Supprimer l'emplacement" aria-label="Supprimer l'emplacement ${esc(instance.path)}">
            ${icon("trash")}
          </button>
          </div>
        </div>
      </div>`;
      })
      .join("");
  }

  async handleFolderSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const nameInput = form.querySelector('input[name="folderName"]');
    if (!this.validateNameInput(nameInput)) {
      nameInput.focus();
      return;
    }

    const formData = new FormData(form);
    const name = formData.get("folderName");
    const organizeByDate = formData.get("organizeByDate") === "on";
    const keywords = String(formData.get("keywords") || "")
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter((k) => k.length > 0);
    const checked = Array.from(
      form.querySelectorAll('#commonExtensions input[type="checkbox"]:checked')
    ).map((cb) => cb.value);
    const typed = String(formData.get("customExtensions") || "")
      .split(/[\s,;]+/)
      .filter((ext) => ext.length > 0);
    let extensions;
    try {
      extensions = [...new Set([...checked, ...typed].map((ext) => this.folderManager.validateExtension(ext)))];
    } catch {
      this.showNotification("Extension invalide dans « Autres extensions ». Exemple : .xyz", "error");
      form.querySelector("#folderCustomExtensions").focus();
      return;
    }
    const folderId = form.dataset.folderId;

    if (extensions.length === 0 && keywords.length === 0) {
      this.showNotification("Choisis au moins une extension ou un mot-clé", "error");
      return;
    }

    const options = {
      destination: String(formData.get("destination") || "").trim(),
      minSizeMb: Number(formData.get("minSizeMb")) || 0,
      maxSizeMb: Number(formData.get("maxSizeMb")) || 0,
    };
    if (options.maxSizeMb > 0 && options.minSizeMb > options.maxSizeMb) {
      this.showNotification("La taille minimale dépasse la taille maximale", "error");
      form.elements.minSizeMb.focus();
      return;
    }
    if (options.destination) {
      const check = await window.electron
        .checkDestination(options.destination)
        .catch(() => ({ ok: false, error: "Dossier de destination invalide" }));
      if (!check.ok) {
        document.getElementById("folderAdvanced").open = true;
        this.showNotification(check.error, "error");
        form.elements.destination.focus();
        return;
      }
      options.destination = check.path;
    }

    const action = folderId
      ? this.folderManager.updateFolder(Number(folderId), { name, extensions, organizeByDate, keywords, options })
      : this.folderManager.addFolder(name, extensions, "folder", organizeByDate, keywords, options);

    action
      .then(() => {
        this.renderFolders();
        this.updateStats();
        this.closeFolderModal();
        this.showNotification(
          folderId ? "Boîte enregistrée" : "Boîte créée",
          "success"
        );
      })
      .catch((error) => {
        this.showNotification(error.message, "error");
        if (error.message.includes("nom")) nameInput.focus();
      });
  }

  updateStats() {
    document.getElementById("foldersCounter").textContent =
      `${this.folderManager.folders.length}/${this.folderManager.maxFolders}`;
    document.getElementById("instancesCounter").textContent = String(this.folderManager.instances.length);
  }

  showNotification(rawMessage, type = "info", action = null) {
    const message = String(rawMessage).replace(IPC_ERROR_PREFIX, "");
    const openDialog = Array.from(document.querySelectorAll("dialog[open]")).at(-1);
    if (!action && openDialog?.querySelector(".modal-actions")) {
      this.showDialogMessage(openDialog, message, type);
      return;
    }

    const notification = document.createElement("div");
    notification.className = `notification notification--${type}${action ? " notification--sticky" : ""}`;
    notification.innerHTML = `
      ${icon(NOTIFICATION_ICONS[type] || "info", "notification__icon")}
      <div class="notification__body">
        <span class="notification__message"></span>
        ${action ? `<button type="button" class="btn btn-sm btn-primary" data-action="${esc(action.action)}">${esc(action.label)}</button>` : ""}
      </div>
      <button type="button" class="notification__close" data-action="close-notification" aria-label="Fermer la notification">${icon("x")}</button>`;
    notification.querySelector(".notification__message").textContent = message;

    const stack = this.notificationStack();
    if (typeof document.ariaNotify === "function") {
      document.ariaNotify(message, { priority: type === "error" ? "high" : "normal" });
    } else {
      notification.setAttribute("role", type === "error" ? "alert" : "status");
    }
    stack.appendChild(notification);
    if (!stack.matches(":popover-open")) stack.showPopover();
    this.trimNotifications(stack, notification);
    if (action) return;

    const dismissLater = (delay) =>
      setTimeout(() => {
        if (notification.matches(":focus-within")) return dismissLater(2000);
        notification.classList.add("is-leaving");
        setTimeout(() => this.removeNotification(notification), 300);
      }, delay);
    dismissLater(type === "error" ? 10000 : 5000);
  }

  trimNotifications(stack, newest) {
    const transient = Array.from(stack.children).filter(
      (note) => !note.classList.contains("notification--sticky")
    );
    const overflow = transient.length - MAX_VISIBLE_NOTIFICATIONS;
    if (overflow <= 0) return;
    transient
      .filter((note) => note !== newest && !note.matches(":focus-within"))
      .sort((a, b) => a.classList.contains("notification--error") - b.classList.contains("notification--error"))
      .slice(0, overflow)
      .forEach((note) => this.removeNotification(note));
  }

  removeNotification(notification) {
    const stack = notification.parentElement;
    if (!stack) return;
    const hadFocus = notification.matches(":focus-within");
    const next = notification.nextElementSibling || notification.previousElementSibling;
    notification.remove();
    if (hadFocus) next?.querySelector(".notification__close").focus();
    if (stack.children.length === 0 && stack.matches(":popover-open")) stack.hidePopover();
  }

  notificationStack() {
    let stack = document.getElementById("notificationStack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "notificationStack";
      stack.className = "notification-stack";
      stack.setAttribute("popover", "manual");
      stack.setAttribute("role", "region");
      stack.setAttribute("aria-label", "Notifications");
      document.body.appendChild(stack);
      new ResizeObserver(() => {
        const height = stack.offsetHeight;
        document.documentElement.style.setProperty("--toast-reserve", `${height > 0 ? height + 8 : 0}px`);
      }).observe(stack);
    }
    return stack;
  }
}
