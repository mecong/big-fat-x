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

  function hasChromeStorage() {
    return (
      typeof chrome !== "undefined" &&
      chrome.storage &&
      chrome.storage.sync
    );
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
    return new Promise((resolve) => {
      if (hasChromeStorage()) {
        chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
          resolve(normalize(items));
        });
        return;
      }

      try {
        const raw = global.localStorage
          ? global.localStorage.getItem(STORAGE_KEY)
          : null;
        resolve(normalize(raw ? JSON.parse(raw) : null));
      } catch (_err) {
        resolve(normalize(null));
      }
    });
  }

  function save(partial) {
    return load().then((current) => {
      const next = normalize(Object.assign({}, current, partial || {}));
      if (hasChromeStorage()) {
        return new Promise((resolve) => {
          chrome.storage.sync.set(next, () => resolve(next));
        });
      }

      try {
        if (global.localStorage) {
          global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch (_err) {
        // Ignore storage errors in restricted contexts
      }
      global.dispatchEvent(
        new CustomEvent("bfx-settings-changed", { detail: next })
      );
      return next;
    });
  }

  function subscribe(callback) {
    if (typeof callback !== "function") return function () {};

    if (hasChromeStorage() && chrome.storage.onChanged) {
      const listener = (changes, areaName) => {
        if (areaName !== "sync") return;
        load().then(callback);
      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }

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
      global.BFXI18n && typeof global.BFXI18n.t === "function"
        ? global.BFXI18n.t
        : (k) => k;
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
