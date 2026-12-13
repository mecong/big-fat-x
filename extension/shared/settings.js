(function (global) {
  "use strict";

  const STORAGE_KEY = "bfx_settings";

  const LINKS = {
    reportIssueBase: "https://github.com/mecong/big-fat-x/issues/new",
    donate: "https://github.com/sponsors/mecong"
  };

  const PALETTES = {
    amber: {
      name: "Янтарь",
      bg: "#F59E0B",
      fg: "#111827",
      ring: "#FFFFFF",
      lip: "#B45309"
    },
    coral: {
      name: "Коралл",
      bg: "#F97316",
      fg: "#FFFFFF",
      ring: "#FFFFFF",
      lip: "#C2410C"
    },
    indigo: {
      name: "Индиго",
      bg: "#4F46E5",
      fg: "#FFFFFF",
      ring: "#FFFFFF",
      lip: "#3730A3"
    },
    "high-contrast": {
      name: "Контраст AAA",
      bg: "#FACC15",
      fg: "#000000",
      ring: "#000000",
      lip: "#000000"
    }
  };

  const PRESETS = {
    balance: {
      label: "Баланс",
      size: 42,
      shape: "loupe",
      palette: "amber",
      pulse: true,
      escEnabled: true,
      showEscBadge: true
    },
    finger: {
      label: "Крупный",
      size: 54,
      shape: "loupe",
      palette: "coral",
      pulse: true,
      escEnabled: true,
      showEscBadge: false
    },
    contrast: {
      label: "Контраст AAA",
      size: 58,
      shape: "keycap",
      palette: "high-contrast",
      pulse: true,
      escEnabled: true,
      showEscBadge: true
    },
    minimal: {
      label: "Рамка",
      size: 42,
      shape: "frame",
      palette: "indigo",
      pulse: false,
      escEnabled: true,
      showEscBadge: false
    }
  };

  const DEFAULT_SETTINGS = {
    enabled: true,
    preset: "balance",
    size: 42,
    shape: "loupe",
    palette: "amber",
    pulse: true,
    escEnabled: true,
    showEscBadge: true,
    disabledHosts: []
  };

  function hasSyncStorage() {
    try {
      return typeof chrome !== "undefined" && Boolean(chrome.storage && chrome.storage.sync);
    } catch (_err) {
      return false;
    }
  }

  function hasLocalStorageArea() {
    try {
      return typeof chrome !== "undefined" && Boolean(chrome.storage && chrome.storage.local);
    } catch (_err) {
      return false;
    }
  }

  function getRuntimeError() {
    try {
      return typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.lastError
        ? chrome.runtime.lastError
        : null;
    } catch (_err) {
      return null;
    }
  }

  let activeArea = hasSyncStorage() ? "sync" : hasLocalStorageArea() ? "local" : null;

  function getFromArea(area) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage[area].get(DEFAULT_SETTINGS, (items) => {
          const err = getRuntimeError();
          if (err) {
            reject(err);
            return;
          }
          resolve(normalize(items));
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  function setInArea(area, value) {
    return new Promise((resolve, reject) => {
      try {
        chrome.storage[area].set(value, () => {
          const err = getRuntimeError();
          if (err) {
            reject(err);
            return;
          }
          resolve(value);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  function loadFromWebStorage() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(STORAGE_KEY) : null;
      return normalize(raw ? JSON.parse(raw) : null);
    } catch (_err) {
      return normalize(null);
    }
  }

  function saveToWebStorage(next) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch (_err) {
      // Ignore storage errors in restricted contexts
    }
    global.dispatchEvent(new CustomEvent("bfx-settings-changed", { detail: next }));
    return next;
  }

  function normalize(raw) {
    const merged = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    if (!PALETTES[merged.palette]) merged.palette = DEFAULT_SETTINGS.palette;
    if (!["keycap", "loupe", "frame"].includes(merged.shape)) {
      merged.shape = DEFAULT_SETTINGS.shape;
    }
    if (!PRESETS[merged.preset] && merged.preset !== "custom") {
      merged.preset = DEFAULT_SETTINGS.preset;
    }
    const sizeNum = Number(merged.size);
    merged.size = Number.isFinite(sizeNum)
      ? Math.min(64, Math.max(32, Math.round(sizeNum)))
      : DEFAULT_SETTINGS.size;

    const boolKeys = ["enabled", "pulse", "escEnabled", "showEscBadge"];
    for (let i = 0; i < boolKeys.length; i += 1) {
      const k = boolKeys[i];
      if (typeof merged[k] !== "boolean") {
        merged[k] = DEFAULT_SETTINGS[k];
      }
    }

    merged.disabledHosts = Array.isArray(merged.disabledHosts)
      ? Array.from(
          new Set(
            merged.disabledHosts
              .filter((h) => typeof h === "string")
              .map((h) => h.trim())
              .filter(Boolean)
          )
        )
      : [];
    return merged;
  }

  function load() {
    if (activeArea === "sync") {
      return getFromArea("sync").catch(() => {
        if (hasLocalStorageArea()) {
          activeArea = "local";
          return getFromArea("local").catch(() => loadFromWebStorage());
        }
        return loadFromWebStorage();
      });
    }
    if (activeArea === "local") {
      return getFromArea("local").catch(() => loadFromWebStorage());
    }
    return Promise.resolve(loadFromWebStorage());
  }

  function save(partial) {
    return load().then((current) => {
      const next = normalize(Object.assign({}, current, partial || {}));
      if (activeArea === "sync") {
        return setInArea("sync", next).catch(() => {
          if (hasLocalStorageArea()) {
            activeArea = "local";
            return setInArea("local", next).catch(() => saveToWebStorage(next));
          }
          return saveToWebStorage(next);
        });
      }
      if (activeArea === "local") {
        return setInArea("local", next).catch(() => saveToWebStorage(next));
      }
      return saveToWebStorage(next);
    });
  }

  function subscribe(callback) {
    if (typeof callback !== "function") return function () {};

    try {
      if ((hasSyncStorage() || hasLocalStorageArea()) && chrome.storage.onChanged) {
        const listener = (_changes, areaName) => {
          if (areaName !== "sync" && areaName !== "local") return;
          getFromArea(areaName)
            .catch(() => load())
            .then(callback);
        };
        chrome.storage.onChanged.addListener(listener);
        return () => {
          try {
            chrome.storage.onChanged.removeListener(listener);
          } catch (_err) {}
        };
      }
    } catch (_err) {}

    const customListener = (event) => {
      callback(normalize(event.detail));
    };
    const storageListener = (event) => {
      if (event.key !== STORAGE_KEY) return;
      load().then(callback);
    };
    global.addEventListener("bfx-settings-changed", customListener);
    global.addEventListener("storage", storageListener);
    return () => {
      global.removeEventListener("bfx-settings-changed", customListener);
      global.removeEventListener("storage", storageListener);
    };
  }

  function buildReportUrl(diagnostics, reason) {
    const t =
      global.BFXI18n && typeof global.BFXI18n.t === "function" ? global.BFXI18n.t : (k) => k;
    const resolvedReason = reason || t("reportReasonDefault");
    const host = (diagnostics && diagnostics.host) || "unknown";
    const title = `[Big Fat X] ${resolvedReason}: ${host}`;
    let json = "";
    try {
      json = JSON.stringify(diagnostics || {}, null, 2);
    } catch (_err) {
      json = "{}";
    }
    if (json.length > 1400) {
      json = `${json.slice(0, 1400)}\n... (truncated)`;
    }
    const body = [
      `**${t("reportLabelSite")}:** ${host}`,
      `**${t("reportLabelReason")}:** ${resolvedReason}`,
      "",
      `**${t("reportLabelDiag")}:**`,
      "```json",
      json,
      "```"
    ].join("\n");

    const params = new URLSearchParams({ title, body });
    return `${LINKS.reportIssueBase}?${params.toString()}`;
  }

  global.BFXSettings = {
    LINKS,
    PALETTES,
    PRESETS,
    DEFAULT_SETTINGS,
    normalize,
    load,
    save,
    subscribe,
    buildReportUrl
  };
})(window);
