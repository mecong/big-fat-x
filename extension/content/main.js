(function (global) {
  "use strict";

  if (global.__BIG_FAT_X_INITIALIZED__) return;
  global.__BIG_FAT_X_INITIALIZED__ = true;

  let settings = null;
  let scanTimer = null;
  let idleId = null;
  let rafPending = false;
  let observer = null;
  const observedShadowRoots = new WeakSet();

  const IGNORED_TAGS = new Set(["SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT"]);
  const STYLE_VISIBILITY_RE = /(?:display|visibility|opacity|position|z-index)/i;
  const CLASS_POPUP_RE =
    /(?:hidden|hide|show|open|close|active|visible|modal|popup|dialog|banner|overlay|consent|cookie|drawer|toast|backdrop|fade)/i;

  function isHostEnabled(s) {
    if (!s || !s.enabled) return false;
    const host = global.location && global.location.hostname;
    if (host && Array.isArray(s.disabledHosts) && s.disabledHosts.includes(host)) {
      return false;
    }
    return true;
  }

  function postOverlayHintToIframe(iframe) {
    if (!iframe || !iframe.contentWindow) return;
    const targetOrigin =
      global.BFXDetector && typeof global.BFXDetector.getIframeTargetOrigin === "function"
        ? global.BFXDetector.getIframeTargetOrigin(iframe)
        : "*";
    try {
      iframe.contentWindow.postMessage({ type: "BFX_IFRAME_OVERLAY_HINT" }, targetOrigin);
    } catch (_err) {}
  }

  function runScan() {
    if (!settings || !global.BFXDetector || !global.BFXOverlay) return;
    if (!isHostEnabled(settings)) {
      global.BFXOverlay.clear();
      return;
    }
    const matches = global.BFXDetector.findCloseButtons();
    global.BFXOverlay.render(matches, settings);
    if (observer) {
      for (let i = 0; i < matches.length; i += 1) {
        const target = matches[i] && matches[i].target;
        const root = target && target.getRootNode && target.getRootNode();
        if (root instanceof ShadowRoot && !observedShadowRoots.has(root)) {
          observedShadowRoots.add(root);
          observer.observe(root, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeOldValue: true,
            attributeFilter: ["style", "class", "open", "aria-hidden"]
          });
        }
      }
    }
    if (typeof global.BFXDetector.getLastOverlayIframes === "function") {
      const iframes = global.BFXDetector.getLastOverlayIframes();
      for (let i = 0; i < iframes.length; i += 1) {
        postOverlayHintToIframe(iframes[i]);
      }
    }
  }

  function scheduleScan(delayMs) {
    if (scanTimer) clearTimeout(scanTimer);
    if (idleId !== null && typeof global.cancelIdleCallback === "function") {
      global.cancelIdleCallback(idleId);
      idleId = null;
    }
    const waitMs = typeof delayMs === "number" ? delayMs : 180;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (typeof global.requestIdleCallback === "function") {
        idleId = global.requestIdleCallback(
          () => {
            idleId = null;
            runScan();
          },
          { timeout: 120 }
        );
      } else {
        runScan();
      }
    }, waitMs);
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

  function isMeaningfulElement(node) {
    if (!node || node.nodeType !== 1) return false;
    if (IGNORED_TAGS.has(node.tagName)) return false;
    if (node.closest && node.closest("[data-bfx-host='true']")) return false;
    return true;
  }

  function isRelevantMutation(m) {
    const target = m.target;
    if (target && target.closest && target.closest("[data-bfx-host='true']")) {
      return false;
    }

    if (m.type === "childList") {
      const addedElements = [];
      for (let i = 0; i < m.addedNodes.length; i += 1) {
        const node = m.addedNodes[i];
        if (isMeaningfulElement(node)) {
          addedElements.push(node);
        }
      }
      if (
        addedElements.length > 0 &&
        global.BFXDetector &&
        typeof global.BFXDetector.registerAddedNodes === "function"
      ) {
        global.BFXDetector.registerAddedNodes(addedElements);
      }
      if (addedElements.length > 0) return true;

      for (let i = 0; i < m.removedNodes.length; i += 1) {
        if (isMeaningfulElement(m.removedNodes[i])) return true;
      }
      return false;
    }

    if (m.type === "attributes" && target && target.nodeType === 1) {
      const attr = m.attributeName;
      if (attr === "open" || attr === "aria-hidden") return true;

      if (attr === "style") {
        const oldVal = m.oldValue || "";
        const newVal = target.getAttribute("style") || "";
        if (oldVal === newVal) return false;
        return STYLE_VISIBILITY_RE.test(oldVal) || STYLE_VISIBILITY_RE.test(newVal);
      }

      if (attr === "class") {
        const oldVal = m.oldValue || "";
        const newVal = target.getAttribute("class") || "";
        if (oldVal === newVal) return false;
        if (
          target.parentElement === document.body ||
          (target.matches && target.matches('[role="dialog"], [aria-modal="true"], dialog'))
        ) {
          return true;
        }
        return CLASS_POPUP_RE.test(oldVal) || CLASS_POPUP_RE.test(newVal);
      }
    }

    return false;
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      let relevant = false;
      for (let i = 0; i < mutations.length; i += 1) {
        if (isRelevantMutation(mutations[i])) {
          relevant = true;
        }
      }
      if (relevant) {
        if (global.BFXDetector && typeof global.BFXDetector.invalidateCache === "function") {
          global.BFXDetector.invalidateCache();
        }
        scheduleScan(180);
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeOldValue: true,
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
    document.addEventListener("transitionend", scheduleReposition, {
      capture: true,
      passive: true
    });
    document.addEventListener("animationend", scheduleReposition, {
      capture: true,
      passive: true
    });

    global.addEventListener("message", (event) => {
      const data = event && event.data;
      if (!data || typeof data !== "object") return;
      if (data.type === "BFX_IFRAME_OVERLAY_HINT") {
        if (event.source !== global.parent) return;
        if (
          global.BFXDetector &&
          typeof global.BFXDetector.markAsOverlayFrame === "function" &&
          global.BFXDetector.markAsOverlayFrame()
        ) {
          scheduleScan(50);
        }
        return;
      }
      if (data.type === "BFX_IFRAME_READY") {
        if (!event.source || event.source === global) return;
        if (global.BFXDetector && typeof global.BFXDetector.getOverlayIframes === "function") {
          const iframes = global.BFXDetector.getOverlayIframes();
          for (let i = 0; i < iframes.length; i += 1) {
            if (iframes[i].contentWindow === event.source) {
              postOverlayHintToIframe(iframes[i]);
              break;
            }
          }
        }
      }
    });

    if (global !== global.top && global.parent) {
      try {
        global.parent.postMessage({ type: "BFX_IFRAME_READY" }, "*");
      } catch (_err) {}
    }
    if (global.visualViewport) {
      global.visualViewport.addEventListener("resize", scheduleReposition, {
        passive: true
      });
      global.visualViewport.addEventListener("scroll", scheduleReposition, {
        passive: true
      });
    }
  }

  try {
    if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg && msg.type === "BFX_GET_DIAGNOSTICS") {
          if (global === global.top && global.BFXDetector) {
            try {
              sendResponse(global.BFXDetector.getDiagnostics());
            } catch (err) {
              sendResponse({
                host: global.location ? global.location.hostname : "",
                error: String(err && err.message ? err.message : err)
              });
            }
            return true;
          }
        }
        return false;
      });
    }
  } catch (_err) {}

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window);
