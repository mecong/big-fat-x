(function (global) {
  "use strict";

  if (global.__BIG_FAT_X_INITIALIZED__) return;
  global.__BIG_FAT_X_INITIALIZED__ = true;

  let settings = null;
  let scanTimer = null;
  let rafPending = false;
  let observer = null;

  function isHostEnabled(s) {
    if (!s || !s.enabled) return false;
    const host = global.location && global.location.hostname;
    if (host && Array.isArray(s.disabledHosts) && s.disabledHosts.includes(host)) {
      return false;
    }
    return true;
  }

  function runScan() {
    if (!settings || !global.BFXDetector || !global.BFXOverlay) return;
    if (!isHostEnabled(settings)) {
      global.BFXOverlay.clear();
      return;
    }
    const matches = global.BFXDetector.findCloseButtons();
    global.BFXOverlay.render(matches, settings);
  }

  function scheduleScan(delayMs) {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(runScan, typeof delayMs === "number" ? delayMs : 120);
  }

  function scheduleReposition() {
    if (rafPending) return;
    rafPending = true;
    global.requestAnimationFrame(() => {
      rafPending = false;
      if (global.BFXOverlay) {
        global.BFXOverlay.reposition();
      }
    });
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      const relevant = mutations.some((m) => {
        if (m.target && m.target.closest && m.target.closest("[data-bfx-host='true']")) {
          return false;
        }
        return true;
      });
      if (relevant) scheduleScan(120);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class", "open", "aria-hidden"]
    });
  }

  function init() {
    if (!global.BFXSettings) return;

    global.BFXSettings.load().then((loaded) => {
      settings = loaded;
      runScan();
      setTimeout(runScan, 500);
      setTimeout(runScan, 1600);
      startObserver();
    });

    global.BFXSettings.subscribe((next) => {
      settings = next;
      runScan();
    });

    global.addEventListener("scroll", scheduleReposition, {
      capture: true,
      passive: true
    });
    global.addEventListener("resize", scheduleReposition, { passive: true });
    if (global.visualViewport) {
      global.visualViewport.addEventListener("resize", scheduleReposition, {
        passive: true
      });
      global.visualViewport.addEventListener("scroll", scheduleReposition, {
        passive: true
      });
    }
  }

  if (
    typeof chrome !== "undefined" &&
    chrome.runtime &&
    chrome.runtime.onMessage
  ) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "BFX_GET_DIAGNOSTICS") {
        if (global === global.top && global.BFXDetector) {
          sendResponse(global.BFXDetector.getDiagnostics());
          return true;
        }
      }
      return false;
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window);
