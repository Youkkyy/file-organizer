const STORAGE_KEY = "color-scheme";
const SYSTEM = "light dark";

const meta = document.querySelector('meta[name="color-scheme"]');
const prefersDark = matchMedia("(prefers-color-scheme: dark)");

function readStored() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function writeStored(value) {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

function renderedScheme() {
  if (meta.content !== SYSTEM) return meta.content;
  return prefersDark.matches ? "dark" : "light";
}

function applyScheme(stored) {
  meta.content = stored ?? SYSTEM;
  return window.electron.setThemeSource(stored ?? "system");
}

export function setupThemeToggle(button) {
  applyScheme(readStored()).catch(() => {});

  button.addEventListener("click", async () => {
    const target = renderedScheme() === "dark" ? "light" : "dark";
    try {
      const systemScheme = await window.electron.setThemeSource(target);
      const stored = target === systemScheme ? null : target;
      writeStored(stored);
      await applyScheme(stored);
    } catch {
      meta.content = target;
    }
  });

  addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) applyScheme(readStored()).catch(() => {});
  });
}
