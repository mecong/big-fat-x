(function () {
  "use strict";

  const { LINKS, PALETTES, PRESETS, load, save, buildReportUrl } = window.BFXSettings;
  const { t, applyToDocument } = window.BFXI18n;

  const els = {
    enabledToggle: document.getElementById("enabledToggle"),
    siteBar: document.getElementById("siteBar"),
    siteHost: document.getElementById("siteHost"),
    siteToggleBtn: document.getElementById("siteToggleBtn"),
    previewBtn: document.getElementById("previewBtn"),
    previewCaption: document.getElementById("previewCaption"),
    presetGrid: document.getElementById("presetGrid"),
    sizeRange: document.getElementById("sizeRange"),
    sizeValue: document.getElementById("sizeValue"),
    shapeGroup: document.getElementById("shapeGroup"),
    paletteGroup: document.getElementById("paletteGroup"),
    pulseToggle: document.getElementById("pulseToggle"),
    escToggle: document.getElementById("escToggle"),
    escBadgeToggle: document.getElementById("escBadgeToggle"),
    reportBtn: document.getElementById("reportBtn"),
    copyDiagBtn: document.getElementById("copyDiagBtn"),
    donateLink: document.getElementById("donateLink"),
    diagStatus: document.getElementById("diagStatus")
  };

  let currentHost = null;
  let currentSettings = null;
  let cachedDiagnostics = null;

  const SHAPE_LABELS = {
    keycap: t("shapeKeycap"),
    loupe: t("shapeLoupe"),
    frame: t("shapeFrame")
  };

  function renderPreview(s) {
    const palette = PALETTES[s.palette] || PALETTES.amber;
    const btn = els.previewBtn;
    btn.className = `preview-btn preview-btn--${s.shape}`;
    btn.style.width = `${s.size}px`;
    btn.style.height = `${s.size}px`;
    btn.style.setProperty("--bfx-bg", palette.bg);
    btn.style.setProperty("--bfx-fg", palette.fg);
    btn.style.setProperty("--bfx-ring", palette.ring);
    btn.style.setProperty("--bfx-lip", palette.lip);
    btn.innerHTML = "";

    if (s.shape !== "frame") {
      btn.innerHTML = `
        <svg width="52%" height="52%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
          <line x1="6" y1="6" x2="18" y2="18"></line>
          <line x1="18" y1="6" x2="6" y2="18"></line>
        </svg>
      `;
    }

    if (s.showEscBadge && s.escEnabled && s.shape !== "frame") {
      const badge = document.createElement("span");
      badge.className = "preview-esc";
      badge.textContent = "ESC";
      btn.appendChild(badge);
    }

    els.previewCaption.textContent = `${s.size} px · ${SHAPE_LABELS[s.shape] || s.shape}`;
  }

  function renderUI(s) {
    currentSettings = s;
    els.enabledToggle.checked = Boolean(s.enabled);
    els.sizeRange.value = String(s.size);
    els.sizeValue.textContent = `${s.size} px`;
    els.pulseToggle.checked = Boolean(s.pulse);
    els.escToggle.checked = Boolean(s.escEnabled);
    els.escBadgeToggle.checked = Boolean(s.showEscBadge);
    els.escBadgeToggle.disabled = !s.escEnabled;

    els.presetGrid.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.preset === s.preset);
    });

    els.shapeGroup.querySelectorAll("[data-shape]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.shape === s.shape);
    });

    els.paletteGroup.querySelectorAll("[data-palette]").forEach((btn) => {
      const p = PALETTES[btn.dataset.palette];
      if (p) btn.style.background = p.bg;
      btn.classList.toggle("is-active", btn.dataset.palette === s.palette);
    });

    if (currentHost) {
      const isOff = (s.disabledHosts || []).includes(currentHost);
      els.siteHost.textContent = currentHost;
      els.siteToggleBtn.textContent = isOff ? t("statusOff") : t("statusOn");
      els.siteToggleBtn.classList.toggle("is-off", isOff);
    }

    renderPreview(s);
  }

  function updateSetting(patch) {
    save(patch).then(renderUI);
  }

  function detectActiveHost() {
    if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.url) {
          els.siteBar.style.display = "none";
          return;
        }
        try {
          const url = new URL(tab.url);
          if (url.protocol === "http:" || url.protocol === "https:") {
            currentHost = url.hostname;
            if (currentSettings) renderUI(currentSettings);
          } else {
            els.siteBar.style.display = "none";
          }
        } catch (_err) {
          els.siteBar.style.display = "none";
        }
      });
    } else {
      els.siteBar.style.display = "none";
    }
  }

  els.enabledToggle.addEventListener("change", () => {
    updateSetting({ enabled: els.enabledToggle.checked });
  });

  els.siteToggleBtn.addEventListener("click", () => {
    if (!currentHost || !currentSettings) return;
    const list = new Set(currentSettings.disabledHosts || []);
    if (list.has(currentHost)) {
      list.delete(currentHost);
    } else {
      list.add(currentHost);
    }
    updateSetting({ disabledHosts: Array.from(list) });
  });

  els.presetGrid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-preset]");
    if (!btn) return;
    const presetKey = btn.dataset.preset;
    const preset = PRESETS[presetKey];
    if (!preset) return;
    updateSetting({
      preset: presetKey,
      size: preset.size,
      shape: preset.shape,
      palette: preset.palette,
      pulse: preset.pulse,
      escEnabled: preset.escEnabled,
      showEscBadge: preset.showEscBadge
    });
  });

  els.sizeRange.addEventListener("input", () => {
    updateSetting({ preset: "custom", size: Number(els.sizeRange.value) });
  });

  els.shapeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-shape]");
    if (!btn) return;
    updateSetting({ preset: "custom", shape: btn.dataset.shape });
  });

  els.paletteGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-palette]");
    if (!btn) return;
    updateSetting({ preset: "custom", palette: btn.dataset.palette });
  });

  els.pulseToggle.addEventListener("change", () => {
    updateSetting({ preset: "custom", pulse: els.pulseToggle.checked });
  });

  els.escToggle.addEventListener("change", () => {
    updateSetting({ preset: "custom", escEnabled: els.escToggle.checked });
  });

  els.escBadgeToggle.addEventListener("change", () => {
    updateSetting({ preset: "custom", showEscBadge: els.escBadgeToggle.checked });
  });

  function requestDiagnostics(callback, silent = false) {
    if (typeof chrome === "undefined" || !chrome.tabs || !chrome.tabs.query) {
      if (!silent) els.diagStatus.textContent = t("statusOnlyExtension");
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id) {
        if (!silent) els.diagStatus.textContent = t("statusNoTab");
        return;
      }
      chrome.tabs.sendMessage(
        tab.id,
        { type: "BFX_GET_DIAGNOSTICS" },
        { frameId: 0 },
        (response) => {
          const lastErr = chrome.runtime && chrome.runtime.lastError;
          if (!lastErr && response) {
            cachedDiagnostics = response;
            callback(response, tab);
            return;
          }
          chrome.tabs.sendMessage(tab.id, { type: "BFX_GET_DIAGNOSTICS" }, (fallbackResponse) => {
            const fallbackErr = chrome.runtime && chrome.runtime.lastError;
            if (fallbackErr || !fallbackResponse) {
              callback(null, tab);
              return;
            }
            cachedDiagnostics = fallbackResponse;
            callback(fallbackResponse, tab);
          });
        }
      );
    });
  }

  function prefetchDiagnostics() {
    requestDiagnostics(() => {}, true);
  }

  function copyWithTextareaFallback(text) {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      textarea.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error("execCommand copy failed"));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).catch(() => copyWithTextareaFallback(text));
    }
    return copyWithTextareaFallback(text);
  }

  function copyDiagnosticsResponse(response) {
    const json = JSON.stringify(response, null, 2);
    copyTextToClipboard(json)
      .then(() => {
        const cCount = (response.containers || []).length;
        const mCount = response.matchedCount || 0;
        els.diagStatus.textContent = t("statusCopied", [cCount, mCount]);
      })
      .catch(() => {
        els.diagStatus.textContent = t("statusCopyFailed");
      });
  }

  if (els.reportBtn) {
    els.reportBtn.addEventListener("click", () => {
      requestDiagnostics((response, tab) => {
        const diag = response || {
          host: currentHost || (tab && tab.url) || "unknown",
          note: t("reportUnavailableNote")
        };
        const url = buildReportUrl(diag, t("reportReasonDefault"));
        if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
          chrome.tabs.create({ url });
        } else {
          window.open(url, "_blank", "noopener");
        }
      });
    });
  }

  if (els.copyDiagBtn) {
    els.copyDiagBtn.addEventListener("click", () => {
      if (cachedDiagnostics) {
        copyDiagnosticsResponse(cachedDiagnostics);
        return;
      }
      requestDiagnostics((response) => {
        if (!response) {
          els.diagStatus.textContent = t("statusScriptsUnavailable");
          return;
        }
        copyDiagnosticsResponse(response);
      });
    });
  }

  if (els.donateLink) {
    els.donateLink.addEventListener("click", () => {
      const url = LINKS && LINKS.donate;
      if (!url) return;
      if (typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.create) {
        chrome.tabs.create({ url });
      } else {
        window.open(url, "_blank", "noopener");
      }
    });
  }

  applyToDocument();
  load().then((s) => {
    renderUI(s);
    detectActiveHost();
    prefetchDiagnostics();
  });
})();
