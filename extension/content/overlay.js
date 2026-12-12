(function (global) {
  "use strict";

  const HOST_ATTR = "data-bfx-host";
  let hostEl = null;
  let shadowRoot = null;
  let styleEl = null;
  let layerEl = null;
  let menuEl = null;
  let toastEl = null;
  let toastTimer = null;
  let currentSettings = null;
  let lastSettingsSig = "";
  let activeItems = []; // { target, container, btn }
  let escBound = false;

  const BASE_CSS = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    .bfx-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
    }

    .bfx-btn {
      position: fixed;
      top: 0;
      left: 0;
      box-sizing: border-box;
      pointer-events: auto;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      margin: 0;
      outline: none;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
      transform-origin: center center;
      transition: transform 0.12s ease, filter 0.12s ease;
    }

    .bfx-btn:hover {
      filter: brightness(1.06);
      transform: scale(1.06);
    }

    .bfx-btn:active {
      transform: scale(0.95);
    }

    .bfx-btn--keycap {
      border-radius: 26%;
      border: 2.5px solid var(--bfx-ring);
      background: var(--bfx-bg);
      color: var(--bfx-fg);
      box-shadow:
        0 4px 0 0 var(--bfx-lip),
        0 6px 18px rgba(0, 0, 0, 0.36);
    }

    .bfx-btn--loupe {
      border-radius: 50%;
      border: 3px solid var(--bfx-ring);
      background: var(--bfx-bg);
      color: var(--bfx-fg);
      box-shadow:
        0 0 0 2px rgba(17, 24, 39, 0.25),
        0 6px 18px rgba(0, 0, 0, 0.35);
    }

    .bfx-btn--loupe::before {
      content: "";
      position: absolute;
      inset: 3px;
      border-radius: 50%;
      border: 1.5px dashed var(--bfx-fg);
      opacity: 0.35;
      pointer-events: none;
    }

    .bfx-btn--frame {
      border-radius: 24%;
      border: 3.5px solid var(--bfx-bg);
      background: rgba(255, 255, 255, 0.08);
      color: var(--bfx-fg);
      box-shadow:
        0 0 0 2px var(--bfx-ring),
        0 4px 14px rgba(0, 0, 0, 0.32);
    }

    .bfx-icon {
      width: 52%;
      height: 52%;
      display: block;
      pointer-events: none;
    }

    .bfx-esc-badge {
      position: absolute;
      right: -5px;
      bottom: -5px;
      background: #111827;
      color: #FFFFFF;
      border: 1.5px solid #FFFFFF;
      border-radius: 5px;
      font-size: 8px;
      font-weight: 800;
      line-height: 1;
      letter-spacing: 0.04em;
      padding: 2px 3px;
      pointer-events: none;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
    }

    .bfx-btn--pulse {
      animation: bfx-pop 0.22s ease-out;
    }

    .bfx-btn--pulse::after {
      content: "";
      position: absolute;
      inset: -4px;
      border-radius: inherit;
      border: 2.5px solid var(--bfx-bg);
      opacity: 0;
      pointer-events: none;
      animation: bfx-ring 0.55s ease-out;
    }

    @keyframes bfx-pop {
      0% {
        transform: scale(0.88);
        opacity: 0.2;
      }
      100% {
        transform: scale(1);
        opacity: 1;
      }
    }

    @keyframes bfx-ring {
      0% {
        transform: scale(0.95);
        opacity: 0.85;
      }
      100% {
        transform: scale(1.45);
        opacity: 0;
      }
    }

    .bfx-menu {
      position: fixed;
      pointer-events: auto;
      background: #111827;
      color: #F9FAFB;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 10px;
      padding: 4px;
      min-width: 196px;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
      display: none;
      flex-direction: column;
      gap: 2px;
      z-index: 2;
    }

    .bfx-menu.is-open {
      display: flex;
    }

    .bfx-menu.is-compact {
      flex-direction: row;
      min-width: auto;
      white-space: nowrap;
      padding: 3px;
    }

    .bfx-menu.is-compact .bfx-menu-item {
      padding: 5px 8px;
      font-size: 11.5px;
    }

    .bfx-menu-item {
      appearance: none;
      border: none;
      background: transparent;
      color: inherit;
      text-align: left;
      font-size: 12.5px;
      font-weight: 500;
      padding: 8px 10px;
      border-radius: 7px;
      cursor: pointer;
    }

    .bfx-menu-item:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .bfx-toast {
      position: fixed;
      right: 16px;
      bottom: 16px;
      pointer-events: auto;
      display: none;
      align-items: center;
      gap: 8px;
      background: #111827;
      color: #F9FAFB;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 10px;
      padding: 8px 10px 8px 12px;
      font-size: 12px;
      box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
      z-index: 3;
    }

    .bfx-toast.is-open {
      display: flex;
    }

    .bfx-toast-btn {
      appearance: none;
      border: none;
      background: #F59E0B;
      color: #111827;
      font-size: 11.5px;
      font-weight: 700;
      padding: 4px 9px;
      border-radius: 6px;
      cursor: pointer;
    }

    .bfx-toast-btn:hover {
      filter: brightness(1.06);
    }

    .bfx-toast-close {
      appearance: none;
      border: none;
      background: transparent;
      color: #9CA3AF;
      font-size: 14px;
      line-height: 1;
      padding: 2px 4px;
      cursor: pointer;
    }
  `;

  function ensureRoot() {
    if (hostEl && hostEl.isConnected) return;

    hostEl = document.createElement("div");
    hostEl.setAttribute(HOST_ATTR, "true");
    shadowRoot = hostEl.attachShadow({ mode: "open" });

    styleEl = document.createElement("style");
    styleEl.textContent = BASE_CSS;

    layerEl = document.createElement("div");
    layerEl.className = "bfx-layer";

    menuEl = document.createElement("div");
    menuEl.className = "bfx-menu";

    toastEl = document.createElement("div");
    toastEl.className = "bfx-toast";

    shadowRoot.appendChild(styleEl);
    shadowRoot.appendChild(layerEl);
    shadowRoot.appendChild(menuEl);
    shadowRoot.appendChild(toastEl);

    document.documentElement.appendChild(hostEl);

    document.addEventListener(
      "pointerdown",
      (event) => {
        if (
          menuEl &&
          typeof event.composedPath === "function" &&
          event.composedPath().includes(menuEl)
        ) {
          return;
        }
        hideMenu();
      },
      true
    );

    if (!escBound) {
      escBound = true;
      document.addEventListener("keydown", onKeyDown, true);
      global.addEventListener("message", onWindowMessage);
    }
  }

  function hideMenu() {
    if (menuEl) {
      menuEl.classList.remove("is-open");
      menuEl.innerHTML = "";
    }
  }

  function hideToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl) {
      toastEl.classList.remove("is-open");
      toastEl.innerHTML = "";
    }
  }

  function t(key, subs) {
    if (global.BFXI18n && typeof global.BFXI18n.t === "function") {
      return global.BFXI18n.t(key, subs);
    }
    return key;
  }

  function showHideToast() {
    if (global.innerHeight < 120) return;
    ensureRoot();
    hideToast();

    const text = document.createElement("span");
    text.textContent = t("toastHiddenText");

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "bfx-toast-btn";
    reportBtn.textContent = t("toastReportBtn");
    reportBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const diag =
        global.BFXDetector && typeof global.BFXDetector.getDiagnostics === "function"
          ? global.BFXDetector.getDiagnostics()
          : { host: global.location ? global.location.hostname : "" };
      if (global.BFXSettings && typeof global.BFXSettings.buildReportUrl === "function") {
        const url = global.BFXSettings.buildReportUrl(
          diag,
          t("reportReasonFalsePositive")
        );
        global.open(url, "_blank", "noopener");
      }
      hideToast();
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "bfx-toast-close";
    closeBtn.setAttribute("aria-label", t("toastDismissAria"));
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      hideToast();
    });

    toastEl.appendChild(text);
    toastEl.appendChild(reportBtn);
    toastEl.appendChild(closeBtn);
    toastEl.classList.add("is-open");

    toastTimer = setTimeout(hideToast, 4500);
  }

  function broadcastEscToFrames() {
    for (let i = 0; i < global.frames.length; i += 1) {
      try {
        global.frames[i].postMessage({ type: "BFX_TRIGGER_ESC" }, "*");
      } catch (_err) {}
    }
  }

  function triggerTopmostActiveButton() {
    for (let i = activeItems.length - 1; i >= 0; i -= 1) {
      const item = activeItems[i];
      if (
        item &&
        item.target &&
        item.target.isConnected &&
        item.btn &&
        item.btn.style.display !== "none"
      ) {
        triggerTargetClick(item.target);
        return true;
      }
    }
    return false;
  }

  function onWindowMessage(event) {
    if (event.source !== global.parent) return;
    if (!event.data || event.data.type !== "BFX_TRIGGER_ESC") return;
    if (!currentSettings || !currentSettings.enabled || !currentSettings.escEnabled) {
      return;
    }
    if (!triggerTopmostActiveButton()) {
      broadcastEscToFrames();
    }
  }

  function onKeyDown(event) {
    if (event.key !== "Escape") return;
    if (!currentSettings || !currentSettings.enabled || !currentSettings.escEnabled) {
      return;
    }

    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === "INPUT" ||
        activeEl.tagName === "TEXTAREA" ||
        activeEl.isContentEditable)
    ) {
      return;
    }

    if (triggerTopmostActiveButton()) {
      event.preventDefault();
      event.stopPropagation();
    } else {
      broadcastEscToFrames();
    }
  }

  function triggerTargetClick(target) {
    if (!target || !target.isConnected) return;
    hideMenu();

    const rect = target.getBoundingClientRect();
    const clientX = rect.left + rect.width / 2;
    const clientY = rect.top + rect.height / 2;
    const eventOpts = {
      bubbles: true,
      cancelable: true,
      view: global,
      clientX,
      clientY
    };

    try {
      target.dispatchEvent(new PointerEvent("pointerdown", eventOpts));
    } catch (_err) {}
    target.dispatchEvent(new MouseEvent("mousedown", eventOpts));
    try {
      target.dispatchEvent(new PointerEvent("pointerup", eventOpts));
    } catch (_err) {}
    target.dispatchEvent(new MouseEvent("mouseup", eventOpts));

    if (typeof target.click === "function") {
      target.click();
    } else {
      target.dispatchEvent(new MouseEvent("click", eventOpts));
    }
  }

  function openContextMenu(event, item) {
    event.preventDefault();
    event.stopPropagation();
    ensureRoot();

    menuEl.innerHTML = "";

    const hideBtn = document.createElement("button");
    hideBtn.type = "button";
    hideBtn.className = "bfx-menu-item";
    hideBtn.textContent = t("menuHideBtn");
    hideBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (item.target && item.target.setAttribute) {
        item.target.setAttribute("data-bfx-ignored", "true");
      }
      activeItems = activeItems.filter((x) => x !== item);
      if (item.btn && item.btn.parentNode) {
        item.btn.parentNode.removeChild(item.btn);
      }
      hideMenu();
      showHideToast();
    });

    const disableSiteBtn = document.createElement("button");
    disableSiteBtn.type = "button";
    disableSiteBtn.className = "bfx-menu-item";
    disableSiteBtn.textContent = t("menuDisableSite");
    disableSiteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const host = global.location && global.location.hostname;
      if (host && global.BFXSettings) {
        global.BFXSettings.load().then((s) => {
          const nextHosts = Array.from(new Set([...(s.disabledHosts || []), host]));
          return global.BFXSettings.save({ disabledHosts: nextHosts });
        });
      }
      hideMenu();
      showHideToast();
    });

    menuEl.appendChild(hideBtn);
    menuEl.appendChild(disableSiteBtn);
    menuEl.classList.toggle("is-compact", global.innerHeight < 100);
    menuEl.classList.add("is-open");

    const vw = global.innerWidth;
    const vh = global.innerHeight;
    const menuW = menuEl.offsetWidth || 200;
    const menuH = menuEl.offsetHeight || 76;
    const left = Math.max(4, Math.min(vw - menuW - 4, event.clientX));
    const top = Math.max(4, Math.min(vh - menuH - 4, event.clientY));
    menuEl.style.left = `${left}px`;
    menuEl.style.top = `${top}px`;
  }

  function createButtonElement(item, settings, withPulse) {
    const palette =
      (global.BFXSettings && global.BFXSettings.PALETTES[settings.palette]) || {
        bg: "#F59E0B",
        fg: "#111827",
        ring: "#FFFFFF",
        lip: "#B45309"
      };

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `bfx-btn bfx-btn--${settings.shape}${
      withPulse && settings.pulse ? " bfx-btn--pulse" : ""
    }`;
    btn.setAttribute("aria-label", t("btnAriaLabel"));
    btn.title = t("btnTitle");

    btn.style.width = `${settings.size}px`;
    btn.style.height = `${settings.size}px`;
    btn.style.setProperty("--bfx-bg", palette.bg);
    btn.style.setProperty("--bfx-fg", palette.fg);
    btn.style.setProperty("--bfx-ring", palette.ring);
    btn.style.setProperty("--bfx-lip", palette.lip);

    if (settings.shape !== "frame") {
      btn.innerHTML = `
        <svg class="bfx-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round">
          <line x1="6" y1="6" x2="18" y2="18"></line>
          <line x1="18" y1="6" x2="6" y2="18"></line>
        </svg>
      `;
    }

    if (settings.showEscBadge && settings.escEnabled && settings.shape !== "frame") {
      const badge = document.createElement("span");
      badge.className = "bfx-esc-badge";
      badge.textContent = "ESC";
      btn.appendChild(badge);
    }

    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      triggerTargetClick(item.target);
    });

    btn.addEventListener("contextmenu", (event) => {
      openContextMenu(event, item);
    });

    return btn;
  }

  function isTargetOccluded(target, x, y) {
    if (
      x < 0 ||
      y < 0 ||
      x > global.innerWidth ||
      y > global.innerHeight
    ) {
      return true;
    }

    const root = target.getRootNode && target.getRootNode();
    let stack = [];
    if (root && typeof root.elementsFromPoint === "function" && root instanceof ShadowRoot) {
      stack = root.elementsFromPoint(x, y);
    } else if (typeof document.elementsFromPoint === "function") {
      stack = document.elementsFromPoint(x, y);
    }

    if (!stack || stack.length === 0) return false;

    const topEl = stack.find((el) => {
      if (!el) return false;
      if (el === hostEl) return false;
      if (el.closest && el.closest(`[${HOST_ATTR}="true"]`)) return false;
      return true;
    });

    if (!topEl) return false;
    if (topEl === target || target.contains(topEl) || topEl.contains(target)) {
      return false;
    }
    if (topEl.shadowRoot && topEl.shadowRoot.contains(target)) {
      return false;
    }

    // Walk up shadow hosts of target to see if topEl is an ancestor host
    let cur = target;
    while (cur) {
      const r = cur.getRootNode && cur.getRootNode();
      if (r && r.host) {
        if (r.host === topEl || topEl.contains(r.host)) return false;
        cur = r.host;
      } else {
        break;
      }
    }

    return true;
  }

  function positionButton(btn, target, size) {
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      btn.style.display = "none";
      return;
    }

    const vv = global.visualViewport;
    const minX = (vv ? vv.offsetLeft : 0) + size / 2 + 10;
    const maxX =
      (vv ? vv.offsetLeft + vv.width : global.innerWidth) - size / 2 - 10;
    const minY = (vv ? vv.offsetTop : 0) + size / 2 + 10;
    const maxY =
      (vv ? vv.offsetTop + vv.height : global.innerHeight) - size / 2 - 10;

    const rawCx = rect.left + rect.width / 2;
    const rawCy = rect.top + rect.height / 2;

    if (isTargetOccluded(target, rawCx, rawCy)) {
      btn.style.display = "none";
      return;
    }

    const cx = Math.max(minX, Math.min(maxX, rawCx));
    const cy = Math.max(minY, Math.min(maxY, rawCy));

    btn.style.display = "flex";
    btn.style.left = `${Math.round(cx - size / 2)}px`;
    btn.style.top = `${Math.round(cy - size / 2)}px`;
  }

  function getSettingsSignature(s) {
    return [
      s.size,
      s.shape,
      s.palette,
      Boolean(s.pulse),
      Boolean(s.escEnabled),
      Boolean(s.showEscBadge)
    ].join("|");
  }

  function render(matches, settings) {
    currentSettings = settings;

    if (!settings || !settings.enabled) {
      clear();
      return;
    }

    ensureRoot();

    const sig = getSettingsSignature(settings);
    const sameSig = sig === lastSettingsSig;
    const prevByTarget = new Map(activeItems.map((i) => [i.target, i]));
    const nextItems = [];
    const nextTargets = new Set();

    matches.forEach((match) => {
      nextTargets.add(match.target);
      const existing = prevByTarget.get(match.target);

      if (sameSig && existing && existing.btn && existing.btn.isConnected) {
        positionButton(existing.btn, match.target, settings.size);
        nextItems.push(existing);
        return;
      }

      const isNew = !existing;
      const item = {
        target: match.target,
        container: match.container,
        btn: null
      };
      const btn = createButtonElement(item, settings, isNew);
      item.btn = btn;
      positionButton(btn, match.target, settings.size);
      layerEl.appendChild(btn);
      nextItems.push(item);
    });

    activeItems.forEach((oldItem) => {
      if (!sameSig || !nextTargets.has(oldItem.target)) {
        if (oldItem.btn && oldItem.btn.parentNode) {
          oldItem.btn.parentNode.removeChild(oldItem.btn);
        }
      }
    });

    activeItems = nextItems;
    lastSettingsSig = sig;
  }

  function reposition() {
    if (!currentSettings || activeItems.length === 0) return;
    activeItems.forEach((item) => {
      if (!item.target || !item.target.isConnected) {
        item.btn.style.display = "none";
        return;
      }
      positionButton(item.btn, item.target, currentSettings.size);
    });
  }

  function clear() {
    activeItems = [];
    lastSettingsSig = "";
    if (layerEl) layerEl.innerHTML = "";
    hideMenu();
  }

  global.BFXOverlay = {
    render,
    reposition,
    clear
  };
})(window);
