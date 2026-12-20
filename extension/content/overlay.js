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
  let failedToastTarget = null;
  let currentSettings = null;
  let lastSettingsSig = "";
  let activeItems = []; // { target, container, btn }
  let escBound = false;
  let lastEscMsgAt = 0;
  let settleRafId = null;
  let settleUntil = 0;

  const BASE_CSS = `
    :host {
      all: initial;
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      overflow: visible;
      pointer-events: none;
      z-index: 2147483647;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }

    :host::backdrop {
      display: none !important;
      background: transparent !important;
      pointer-events: none !important;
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

    .bfx-toast-btn--secondary {
      background: rgba(255, 255, 255, 0.14);
      color: #F9FAFB;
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

  function supportsPopoverApi(el) {
    return Boolean(
      el && typeof el.showPopover === "function" && typeof el.hidePopover === "function"
    );
  }

  function isHostInTopLayer() {
    if (!hostEl || !hostEl.isConnected) return false;
    try {
      return hostEl.matches(":popover-open");
    } catch (_err) {
      return false;
    }
  }

  function promoteHostToTopLayer(forceReopen) {
    if (!hostEl || !hostEl.isConnected || !supportsPopoverApi(hostEl)) return;
    try {
      const open = isHostInTopLayer();
      if (open) {
        if (!forceReopen) return;
        hostEl.hidePopover();
      }
      hostEl.showPopover();
    } catch (_err) {}
  }

  function bringHostToFront(forceTopLayer) {
    if (!hostEl) return;
    if (hostEl.parentNode !== document.documentElement || hostEl.nextSibling) {
      document.documentElement.appendChild(hostEl);
    }
    promoteHostToTopLayer(Boolean(forceTopLayer));
  }

  function ensureRoot(forceTopLayer) {
    if (hostEl && hostEl.isConnected) {
      bringHostToFront(forceTopLayer);
      return;
    }

    hostEl = document.createElement("div");
    hostEl.setAttribute(HOST_ATTR, "true");
    if (supportsPopoverApi(hostEl)) {
      hostEl.setAttribute("popover", "manual");
    }
    hostEl.style.setProperty("all", "initial", "important");
    hostEl.style.setProperty("position", "fixed", "important");
    hostEl.style.setProperty("inset", "0", "important");
    hostEl.style.setProperty("width", "100%", "important");
    hostEl.style.setProperty("height", "100%", "important");
    hostEl.style.setProperty("margin", "0", "important");
    hostEl.style.setProperty("padding", "0", "important");
    hostEl.style.setProperty("border", "0", "important");
    hostEl.style.setProperty("background", "transparent", "important");
    hostEl.style.setProperty("overflow", "visible", "important");
    hostEl.style.setProperty("pointer-events", "none", "important");
    hostEl.style.setProperty("z-index", "2147483647", "important");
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
    promoteHostToTopLayer(true);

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
    failedToastTarget = null;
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
    ensureRoot(true);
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
        const url = global.BFXSettings.buildReportUrl(diag, t("reportReasonFalsePositive"));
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

  function isElementStillVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = global.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (
      rect.width <= 0 ||
      rect.height <= 0 ||
      rect.right <= 0 ||
      rect.bottom <= 0 ||
      rect.left >= global.innerWidth ||
      rect.top >= global.innerHeight
    ) {
      return false;
    }

    let cur = el.parentElement;
    if (!cur) {
      const root = el.getRootNode && el.getRootNode();
      if (root && root.host) cur = root.host;
    }
    while (cur && cur !== document.documentElement) {
      const curStyle = global.getComputedStyle(cur);
      if (
        curStyle.display === "none" ||
        curStyle.visibility === "hidden" ||
        parseFloat(curStyle.opacity) === 0
      ) {
        return false;
      }
      if (cur.parentElement) {
        cur = cur.parentElement;
      } else {
        const root = cur.getRootNode && cur.getRootNode();
        cur = root && root.host ? root.host : null;
      }
    }
    return true;
  }

  function isItemClosed(item) {
    if (!item || !item.target) return true;
    return (
      !isElementStillVisible(item.target) ||
      (item.container && item.container !== item.target && !isElementStillVisible(item.container))
    );
  }

  function isElementAnimatingOut(el, initialRect) {
    if (!el || !el.isConnected) return true;
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const st = global.getComputedStyle(cur);
      if (parseFloat(st.opacity) < 0.99) {
        return true;
      }
      if (cur.parentElement) {
        cur = cur.parentElement;
      } else {
        const root = cur.getRootNode && cur.getRootNode();
        cur = root && root.host ? root.host : null;
      }
    }
    if (initialRect) {
      const rect = el.getBoundingClientRect();
      if (
        Math.abs(rect.left - initialRect.left) > 8 ||
        Math.abs(rect.top - initialRect.top) > 8 ||
        rect.width < initialRect.width * 0.8 ||
        rect.height < initialRect.height * 0.8
      ) {
        return true;
      }
    }
    return false;
  }

  function generateNonce() {
    if (global.crypto && typeof global.crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(12);
      global.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
  }

  function unlockPageScroll() {
    if (activeItems.length > 0) return;
    const targets = [document.documentElement, document.body];
    for (let i = 0; i < targets.length; i += 1) {
      const el = targets[i];
      if (!el || !el.style) continue;
      const st = global.getComputedStyle(el);
      if (st.overflow === "hidden" || st.overflowY === "hidden") {
        el.style.setProperty("overflow", "auto", "important");
        el.style.setProperty("overflow-y", "auto", "important");
      }
    }
  }

  function showClickFailedToast(item) {
    if (global.innerHeight < 120 || !item) return;
    ensureRoot(true);
    hideToast();
    failedToastTarget = item.target || null;

    const text = document.createElement("span");
    text.textContent = t("toastClickFailedText");

    const hidePopupBtn = document.createElement("button");
    hidePopupBtn.type = "button";
    hidePopupBtn.className = "bfx-toast-btn";
    hidePopupBtn.textContent = t("toastHidePopupBtn");
    hidePopupBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isItemClosed(item)) {
        removeItem(item);
        hideToast();
        return;
      }
      let hideEl =
        item.container &&
        item.container !== document.body &&
        item.container !== document.documentElement
          ? item.container
          : item.target;
      let parent = hideEl && hideEl.parentElement;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        const pStyle = global.getComputedStyle(parent);
        const pRect = parent.getBoundingClientRect();
        const isBackdropWrapper =
          parent.children.length <= 2 &&
          pRect.width >= global.innerWidth * 0.85 &&
          pRect.height >= global.innerHeight * 0.85 &&
          (pStyle.position === "fixed" ||
            parent.matches('[role="dialog"], [aria-modal="true"], dialog'));
        if (!isBackdropWrapper) break;
        hideEl = parent;
        parent = hideEl.parentElement;
      }
      if (hideEl && hideEl.style && typeof hideEl.style.setProperty === "function") {
        hideEl.style.setProperty("display", "none", "important");
      }
      removeItem(item);
      unlockPageScroll();
      hideToast();
    });

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "bfx-toast-btn bfx-toast-btn--secondary";
    reportBtn.textContent = t("toastReportBtn");
    reportBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const diag =
        global.BFXDetector && typeof global.BFXDetector.getDiagnostics === "function"
          ? global.BFXDetector.getDiagnostics()
          : { host: global.location ? global.location.hostname : "" };
      if (global.BFXSettings && typeof global.BFXSettings.buildReportUrl === "function") {
        const url = global.BFXSettings.buildReportUrl(diag, t("reportReasonClickIgnored"));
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
    toastEl.appendChild(hidePopupBtn);
    toastEl.appendChild(reportBtn);
    toastEl.appendChild(closeBtn);
    toastEl.classList.add("is-open");

    toastTimer = setTimeout(hideToast, 6000);
  }

  function broadcastEscToFrames() {
    const payload = {
      type: "BFX_TRIGGER_ESC",
      nonce: generateNonce(),
      ts: Date.now()
    };
    const postedWindows = new Set();
    const iframes = document.querySelectorAll("iframe");

    for (let i = 0; i < iframes.length; i += 1) {
      const iframe = iframes[i];
      try {
        const win = iframe.contentWindow;
        if (!win || postedWindows.has(win)) continue;
        postedWindows.add(win);
        const targetOrigin =
          global.BFXDetector && typeof global.BFXDetector.getIframeTargetOrigin === "function"
            ? global.BFXDetector.getIframeTargetOrigin(iframe)
            : "*";
        win.postMessage(payload, targetOrigin);
      } catch (_err) {}
    }

    for (let i = 0; i < global.frames.length; i += 1) {
      try {
        const win = global.frames[i];
        if (!win || postedWindows.has(win)) continue;
        postedWindows.add(win);
        win.postMessage(payload, "*");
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
        const closedSync = triggerTargetClick(item);
        return { triggered: true, closedSync };
      }
    }
    return { triggered: false, closedSync: false };
  }

  function onWindowMessage(event) {
    if (event.source !== global.parent) return;
    const data = event.data;
    if (!data || data.type !== "BFX_TRIGGER_ESC") return;
    if (typeof data.nonce !== "string" || data.nonce.length < 16) return;
    const now = Date.now();
    if (typeof data.ts !== "number" || Math.abs(now - data.ts) > 2000) return;
    if (now - lastEscMsgAt < 400) return;
    lastEscMsgAt = now;

    if (!currentSettings || !currentSettings.enabled || !currentSettings.escEnabled) {
      return;
    }
    const res = triggerTopmostActiveButton();
    if (!res.triggered) {
      broadcastEscToFrames();
    }
  }

  function shouldIgnoreEscapeTarget(activeEl) {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      return true;
    }
    if (!activeEl) return false;
    const tag = activeEl.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || activeEl.isContentEditable) {
      return true;
    }
    const role = activeEl.getAttribute && activeEl.getAttribute("role");
    if (
      role === "combobox" ||
      role === "listbox" ||
      role === "menu" ||
      role === "menubar" ||
      role === "textbox" ||
      role === "searchbox"
    ) {
      return true;
    }
    if (activeEl.getAttribute && activeEl.getAttribute("aria-expanded") === "true") {
      return true;
    }
    if (
      activeEl.closest &&
      activeEl.closest(
        '[role="combobox"], [role="listbox"], [role="menu"], [contenteditable="true"]'
      )
    ) {
      return true;
    }
    return false;
  }

  function onKeyDown(event) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!currentSettings || !currentSettings.enabled || !currentSettings.escEnabled) {
      return;
    }
    if (shouldIgnoreEscapeTarget(document.activeElement)) {
      return;
    }

    const result = triggerTopmostActiveButton();
    if (result.triggered && result.closedSync) {
      event.preventDefault();
      event.stopPropagation();
    } else if (!result.triggered) {
      broadcastEscToFrames();
    }
  }

  function triggerTargetClick(itemOrTarget) {
    const item =
      itemOrTarget && itemOrTarget.target
        ? itemOrTarget
        : { target: itemOrTarget, container: itemOrTarget, btn: null };
    const target = item.target;
    if (!target || !target.isConnected) return false;
    hideMenu();

    item.closing = true;
    if (item.btn) {
      item.btn.style.display = "none";
    }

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

    const onClickFailed = () => {
      item.closing = false;
      if (item.btn && item.btn.isConnected && currentSettings) {
        positionButton(item.btn, target, currentSettings.size);
      }
      showClickFailedToast(item);
    };

    const closedSync = isItemClosed(item);
    if (closedSync) {
      removeItem(item);
    } else {
      setTimeout(() => {
        if (isItemClosed(item)) {
          removeItem(item);
          return;
        }
        const animatingOut =
          isElementAnimatingOut(target, rect) ||
          (item.container && item.container !== target && isElementAnimatingOut(item.container));
        if (animatingOut) {
          setTimeout(() => {
            if (isItemClosed(item)) {
              removeItem(item);
              return;
            }
            onClickFailed();
          }, 450);
          return;
        }
        onClickFailed();
      }, 300);
    }
    return closedSync;
  }

  function removeItem(item) {
    activeItems = activeItems.filter((x) => x !== item);
    if (item.btn && item.btn.parentNode) {
      item.btn.parentNode.removeChild(item.btn);
    }
    if (activeItems.length === 0) {
      stopSettleLoop();
    }
  }

  function openContextMenu(event, item) {
    event.preventDefault();
    event.stopPropagation();
    ensureRoot(true);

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
      removeItem(item);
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
    const palette = (global.BFXSettings && global.BFXSettings.PALETTES[settings.palette]) || {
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
      triggerTargetClick(item);
    });

    btn.addEventListener("contextmenu", (event) => {
      openContextMenu(event, item);
    });

    return btn;
  }

  function getOccludingElement(target, x, y) {
    if (
      global.BFXDetector &&
      typeof global.BFXDetector.getOccludingElement === "function"
    ) {
      return global.BFXDetector.getOccludingElement(target, x, y);
    }
    if (x < 0 || y < 0 || x > global.innerWidth || y > global.innerHeight) {
      return null;
    }

    const root = target.getRootNode && target.getRootNode();
    let stack = [];
    if (root && typeof root.elementsFromPoint === "function" && root instanceof ShadowRoot) {
      stack = root.elementsFromPoint(x, y);
    } else if (typeof document.elementsFromPoint === "function") {
      stack = document.elementsFromPoint(x, y);
    }

    if (!stack || stack.length === 0) return null;

    const topEl = stack.find((el) => {
      if (!el) return false;
      if (el === hostEl) return false;
      if (el.closest && el.closest(`[${HOST_ATTR}="true"]`)) return false;
      return true;
    });

    if (!topEl) return null;
    if (topEl === target || target.contains(topEl) || topEl.contains(target)) {
      return null;
    }
    if (topEl.shadowRoot && topEl.shadowRoot.contains(target)) {
      return null;
    }

    // Walk up shadow hosts of target to see if topEl is an ancestor host
    let cur = target;
    while (cur) {
      const r = cur.getRootNode && cur.getRootNode();
      if (r && r.host) {
        if (r.host === topEl || topEl.contains(r.host)) return null;
        cur = r.host;
      } else {
        break;
      }
    }

    return topEl;
  }

  function isTargetOccluded(target, x, y) {
    if (x < 0 || y < 0 || x > global.innerWidth || y > global.innerHeight) {
      return true;
    }
    return Boolean(getOccludingElement(target, x, y));
  }

  function positionButton(btn, target, size) {
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      btn.style.display = "none";
      return;
    }

    const vv = global.visualViewport;
    const minX = (vv ? vv.offsetLeft : 0) + size / 2 + 10;
    const maxX = (vv ? vv.offsetLeft + vv.width : global.innerWidth) - size / 2 - 10;
    const minY = (vv ? vv.offsetTop : 0) + size / 2 + 10;
    const maxY = (vv ? vv.offsetTop + vv.height : global.innerHeight) - size / 2 - 10;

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

  function ensureHostAboveVisibleButtons() {
    if (
      !hostEl ||
      !hostEl.isConnected ||
      !supportsPopoverApi(hostEl) ||
      typeof document.elementFromPoint !== "function"
    ) {
      return;
    }
    for (let i = 0; i < activeItems.length; i += 1) {
      const btn = activeItems[i] && activeItems[i].btn;
      if (!btn || !btn.isConnected || btn.style.display === "none") continue;
      const r = btn.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx >= global.innerWidth || cy >= global.innerHeight) continue;
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && topEl !== hostEl && !(hostEl.contains && hostEl.contains(topEl))) {
        bringHostToFront(true);
      }
      return;
    }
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

    let hasNewItem = false;
    matches.forEach((match) => {
      nextTargets.add(match.target);
      const existing = prevByTarget.get(match.target);

      if (sameSig && existing && existing.btn && existing.btn.isConnected) {
        if (existing.closing) {
          existing.btn.style.display = "none";
        } else {
          positionButton(existing.btn, match.target, settings.size);
        }
        nextItems.push(existing);
        return;
      }

      const isNew = !existing;
      if (isNew) hasNewItem = true;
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
    if (
      failedToastTarget &&
      !nextTargets.has(failedToastTarget) &&
      !isElementStillVisible(failedToastTarget)
    ) {
      hideToast();
    }
    if (activeItems.length === 0) {
      stopSettleLoop();
    } else if (hasNewItem) {
      bringHostToFront(true);
      startSettleLoop();
    } else {
      ensureHostAboveVisibleButtons();
    }
  }

  function stopSettleLoop() {
    if (settleRafId !== null) {
      global.cancelAnimationFrame(settleRafId);
      settleRafId = null;
    }
    settleUntil = 0;
  }

  function startSettleLoop(durationMs = 750) {
    settleUntil = Math.max(settleUntil, global.performance.now() + durationMs);
    if (settleRafId !== null) return;
    const tick = () => {
      settleRafId = null;
      if (!currentSettings || activeItems.length === 0) {
        settleUntil = 0;
        return;
      }
      reposition();
      if (global.performance.now() < settleUntil) {
        settleRafId = global.requestAnimationFrame(tick);
      } else {
        settleUntil = 0;
      }
    };
    settleRafId = global.requestAnimationFrame(tick);
  }

  function reposition() {
    if (!currentSettings || activeItems.length === 0) return;
    activeItems.forEach((item) => {
      if (item.closing) {
        if (item.btn) item.btn.style.display = "none";
        return;
      }
      if (!item.target || !item.target.isConnected) {
        item.btn.style.display = "none";
        return;
      }
      positionButton(item.btn, item.target, currentSettings.size);
    });
    ensureHostAboveVisibleButtons();
  }

  function clear() {
    stopSettleLoop();
    activeItems = [];
    lastSettingsSig = "";
    if (layerEl) layerEl.innerHTML = "";
    hideMenu();
    if (isHostInTopLayer()) {
      try {
        hostEl.hidePopover();
      } catch (_err) {}
    }
  }

  function describeEl(el) {
    if (!el || !el.tagName) return "";
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : "";
    const rawCls =
      typeof el.className === "string"
        ? el.className
        : (el.className && el.className.baseVal) || "";
    const cls = rawCls.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    return `${tag}${id}${cls ? `.${cls}` : ""}`.slice(0, 80);
  }

  function getDebugInfo() {
    let visibleButtons = 0;
    const hidden = [];
    for (let i = 0; i < activeItems.length; i += 1) {
      const item = activeItems[i];
      const btn = item && item.btn;
      if (btn && btn.isConnected && btn.style.display !== "none") {
        visibleButtons += 1;
        continue;
      }
      const target = item && item.target;
      if (item && item.closing) {
        hidden.push({ target: describeEl(target), reason: "closing" });
      } else if (!target || !target.isConnected) {
        hidden.push({ target: describeEl(target), reason: "disconnected" });
      } else {
        const rect = target.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          hidden.push({ target: describeEl(target), reason: "zero_rect" });
        } else {
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          if (cx < 0 || cy < 0 || cx > global.innerWidth || cy > global.innerHeight) {
            hidden.push({ target: describeEl(target), reason: "offscreen" });
          } else {
            const blocker = getOccludingElement(target, cx, cy);
            hidden.push({
              target: describeEl(target),
              reason: blocker ? "occluded" : "hidden",
              by: blocker ? describeEl(blocker) : null
            });
          }
        }
      }
    }
    const info = {
      hostConnected: Boolean(hostEl && hostEl.isConnected),
      hostIsLast: Boolean(hostEl && !hostEl.nextSibling),
      inTopLayer: isHostInTopLayer(),
      totalButtons: activeItems.length,
      visibleButtons
    };
    if (hidden.length > 0) {
      info.hidden = hidden;
    }
    return info;
  }

  global.BFXOverlay = {
    render,
    reposition,
    clear,
    getDebugInfo
  };
})(window);
