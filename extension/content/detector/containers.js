(function (global) {
  "use strict";

  const NS = global.__BFX_DETECTOR_INTERNAL__;
  const { CONFIG, OVERLAY_SELECTOR } = NS.constants;
  const {
    normalizeTokenText,
    hasModalKeyword,
    isOurHost,
    isElementVisible,
    collectSearchRoots,
    querySelectorAllInRoots
  } = NS.dom;

  const SIDE_NAV_RE =
    /(?<![\p{L}\p{N}])(?:aside|sidebar|sidenav|side nav|left nav|nav rail)(?![\p{L}\p{N}])/iu;

  const NON_CARD_TAGS = new Set([
    "P",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "SPAN",
    "A",
    "BUTTON",
    "LABEL",
    "IMG",
    "SVG",
    "UL",
    "OL",
    "LI",
    "PRE",
    "CODE",
    "BLOCKQUOTE"
  ]);

  let overlayFrameFlag = false;

  function markAsOverlayFrame() {
    if (overlayFrameFlag) return false;
    overlayFrameFlag = true;
    return true;
  }

  function extractOverlayIframes(containers) {
    const out = [];
    const seen = new Set();
    for (let i = 0; i < containers.length; i += 1) {
      const container = containers[i] && containers[i].container;
      if (!container || !container.isConnected) continue;
      if (container.tagName === "IFRAME") {
        if (!seen.has(container)) {
          seen.add(container);
          out.push(container);
        }
        continue;
      }
      if (typeof container.querySelectorAll === "function") {
        container.querySelectorAll("iframe").forEach((frame) => {
          if (seen.has(frame) || !frame.isConnected) return;
          const r = frame.getBoundingClientRect();
          if (r.width >= CONFIG.CONTAINER_MIN_WIDTH && r.height >= CONFIG.CONTAINER_MIN_HEIGHT) {
            seen.add(frame);
            out.push(frame);
          }
        });
      }
    }
    return out;
  }

  function getOverlayIframes(docRoots) {
    return extractOverlayIframes(collectOverlayContainers(docRoots));
  }

  function hasScrollLock() {
    const bodyOverflow = global.getComputedStyle(document.body).overflow;
    const htmlOverflow = global.getComputedStyle(document.documentElement).overflow;
    return bodyOverflow === "hidden" || htmlOverflow === "hidden";
  }

  function isLikelyBackdrop(el, rect) {
    if (rect.width < global.innerWidth * 0.85 || rect.height < global.innerHeight * 0.85) {
      return false;
    }
    const style = global.getComputedStyle(el);
    const bg = style.backgroundColor;
    if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") {
      return false;
    }
    return el.children.length <= 2;
  }

  function isTopNavHeader(el, rect, style) {
    const tag = el.tagName;
    if (
      (tag === "HEADER" || tag === "NAV" || el.getAttribute("role") === "banner") &&
      !el.matches('[role="dialog"], [aria-modal="true"]') &&
      rect.top <= 10 &&
      rect.height <= 140
    ) {
      return true;
    }
    const idClass = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
    if (hasModalKeyword(idClass)) return false;

    if (
      style &&
      style.position === "sticky" &&
      !el.matches('[role="dialog"], [aria-modal="true"], dialog[open]') &&
      rect.top <= 10 &&
      rect.height <= 125
    ) {
      return true;
    }

    if (rect.top <= 4 && rect.height <= 125 && rect.width > global.innerWidth * 0.8) {
      return true;
    }
    if (
      !el.matches('[role="dialog"], [aria-modal="true"], dialog[open]') &&
      rect.top <= 16 &&
      rect.height <= 64 &&
      rect.width <= 220 &&
      global.innerWidth - rect.right <= 24
    ) {
      return true;
    }
    return false;
  }

  function isSideNavRail(el, rect) {
    if (el.matches('[role="dialog"], [aria-modal="true"], dialog[open]')) {
      return false;
    }
    if (
      rect.top > 16 ||
      rect.height < global.innerHeight * 0.85 ||
      rect.width > 320 ||
      (rect.left > 16 && global.innerWidth - rect.right > 16)
    ) {
      return false;
    }
    const tag = el.tagName;
    if (tag === "ASIDE" || tag === "NAV") return true;
    const role = el.getAttribute("role");
    if (role === "navigation" || role === "complementary") return true;
    const idClass = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
    if (SIDE_NAV_RE.test(normalizeTokenText(idClass))) return true;
    return Boolean(el.querySelector && el.querySelector('nav, [role="navigation"]'));
  }

  function hasInteractiveControl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.matches("button, a, [role='button'], input, [onclick], [tabindex]")) return true;
    if (el.querySelector("button, a, [role='button'], input, [onclick], [tabindex]")) {
      return true;
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.width <= 64 && r.height <= 64) {
      return global.getComputedStyle(el).cursor === "pointer";
    }
    return false;
  }

  function unwrapBackdropContainer(el) {
    let current = el;
    for (let depth = 0; depth < 8; depth += 1) {
      const visibleChildren = Array.from(current.children).filter((child) => {
        const tag = child.tagName;
        if (tag === "STYLE" || tag === "SCRIPT" || tag === "LINK" || tag === "NOSCRIPT") {
          return false;
        }
        if (child.getAttribute("data-bfx-host") === "true") return false;
        if (child.children.length === 0 && !(child.textContent || "").trim()) {
          return false;
        }
        return isElementVisible(child);
      });

      const modalCard = visibleChildren.find((child) => {
        if (NON_CARD_TAGS.has(child.tagName)) return false;
        const r = child.getBoundingClientRect();
        if (
          r.width < 160 ||
          r.width >= global.innerWidth * 0.88 ||
          r.height < 60 ||
          r.height >= global.innerHeight * 0.94
        ) {
          return false;
        }
        return Boolean(
          child.querySelector("button, a, [role='button'], input") ||
          (child.textContent || "").trim().length > 0
        );
      });
      if (modalCard) {
        const hasInteractiveSibling = visibleChildren.some(
          (sibling) => sibling !== modalCard && hasInteractiveControl(sibling)
        );
        if (hasInteractiveSibling) {
          return el;
        }
        return modalCard;
      }

      if (visibleChildren.length === 1) {
        current = visibleChildren[0];
        continue;
      }
      break;
    }
    return el;
  }

  function collectShallowElements(root, outSet, maxDepth = 5, maxNodes = 250) {
    if (!root) return;
    const queue = [{ node: root, depth: 0 }];
    let visited = 0;

    while (queue.length > 0 && visited < maxNodes) {
      const { node, depth } = queue.shift();
      if (!node || depth > maxDepth) continue;

      const children = node.children || [];
      for (let i = 0; i < children.length && visited < maxNodes; i += 1) {
        const child = children[i];
        const tag = child.tagName;
        if (
          tag === "SCRIPT" ||
          tag === "STYLE" ||
          tag === "SVG" ||
          tag === "LINK" ||
          tag === "META" ||
          isOurHost(child)
        ) {
          continue;
        }
        outSet.add(child);
        visited += 1;

        if (depth < maxDepth) {
          queue.push({ node: child, depth: depth + 1 });
          if (child.shadowRoot && !isOurHost(child)) {
            queue.push({ node: child.shadowRoot, depth: depth + 1 });
          }
        }
      }
    }
  }

  function collectOverlayContainers(docRoots) {
    const roots = docRoots || collectSearchRoots(document);
    const candidates = new Set();
    const dialogSet = new Set();

    querySelectorAllInRoots(roots, OVERLAY_SELECTOR).forEach((el) => {
      candidates.add(el);
      if (el.matches('[role="dialog"], [aria-modal="true"], dialog[open]')) {
        dialogSet.add(el);
        const r = el.getBoundingClientRect();
        if (r.width < CONFIG.CONTAINER_MIN_WIDTH || r.height < CONFIG.CONTAINER_MIN_HEIGHT) {
          // 0x0 dialog wrapper whose children are position: fixed/absolute
          Array.from(el.children).forEach((child) => {
            if (isOurHost(child)) return;
            candidates.add(child);
            dialogSet.add(child);
            Array.from(child.children).forEach((grandChild) => {
              if (!isOurHost(grandChild)) {
                candidates.add(grandChild);
                dialogSet.add(grandChild);
              }
            });
          });
        }
      }
    });

    if (document.body) {
      Array.from(document.body.children).forEach((bodyChild) => {
        if (isOurHost(bodyChild)) return;
        candidates.add(bodyChild);
        Array.from(bodyChild.children).forEach((grandChild) => {
          if (!isOurHost(grandChild)) candidates.add(grandChild);
        });
        if (bodyChild.shadowRoot) {
          Array.from(bodyChild.shadowRoot.children).forEach((shadowChild) => {
            if (shadowChild.nodeType === 1) candidates.add(shadowChild);
          });
        }
      });
      collectShallowElements(document.body, candidates, 5, 250);
    }

    const scrollLocked = hasScrollLock();
    const results = [];

    candidates.forEach((el) => {
      if (!el || !el.isConnected || isOurHost(el)) return;
      const style = global.getComputedStyle(el);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        parseFloat(style.opacity) === 0
      ) {
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < CONFIG.CONTAINER_MIN_WIDTH || rect.height < CONFIG.CONTAINER_MIN_HEIGHT) {
        return;
      }
      if (isTopNavHeader(el, rect, style)) return;
      if (isSideNavRail(el, rect)) return;

      const isDialog =
        dialogSet.has(el) || el.matches('[role="dialog"], [aria-modal="true"], dialog[open]');
      const pos = style.position;
      const zIndex = parseInt(style.zIndex, 10) || 0;
      const idClass = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
      const hasKeyword = hasModalKeyword(idClass);

      const hasFloatingShadow =
        Boolean(style.boxShadow && style.boxShadow !== "none") &&
        rect.width <= 720 &&
        rect.height <= 640;
      const isFloatingAbsolute =
        pos === "absolute" &&
        (zIndex >= 500 || (zIndex >= 50 && hasKeyword) || (zIndex >= 10 && hasFloatingShadow));
      if (!isDialog && pos !== "fixed" && pos !== "sticky" && !isFloatingAbsolute) {
        return;
      }
      if (!isDialog && zIndex < 1 && !hasKeyword) return;

      let container = el;
      let hasBackdrop = (pos !== "sticky" && scrollLocked) || isLikelyBackdrop(el, rect);

      if (rect.width >= global.innerWidth * 0.88 && rect.height >= global.innerHeight * 0.88) {
        const unwrapped = unwrapBackdropContainer(el);
        if (
          unwrapped !== el &&
          (!isDialog || unwrapped.querySelector("button, a, [role='button'], input"))
        ) {
          container = unwrapped;
          hasBackdrop = true;
        }
      }

      results.push({
        container,
        isDialog: Boolean(isDialog),
        isStrongModal: Boolean(isDialog || hasBackdrop || hasKeyword),
        zIndex
      });
    });

    if (overlayFrameFlag && global !== global.top) {
      let frameContainer = document.body;
      if (frameContainer) {
        const bRect = frameContainer.getBoundingClientRect();
        if (
          bRect.width < CONFIG.CONTAINER_MIN_WIDTH ||
          bRect.height < CONFIG.CONTAINER_MIN_HEIGHT
        ) {
          frameContainer = document.documentElement;
        }
      } else {
        frameContainer = document.documentElement;
      }
      if (frameContainer && frameContainer.isConnected) {
        results.push({
          container: frameContainer,
          isDialog: false,
          isStrongModal: false,
          zIndex: 0
        });
      }
    }

    const uniqueMap = new Map();
    results.forEach((item) => {
      const existing = uniqueMap.get(item.container);
      if (!existing) {
        uniqueMap.set(item.container, item);
        return;
      }
      uniqueMap.set(item.container, {
        container: item.container,
        isDialog: existing.isDialog || item.isDialog,
        isStrongModal: existing.isStrongModal || item.isStrongModal,
        zIndex: Math.max(existing.zIndex || 0, item.zIndex || 0)
      });
    });

    return Array.from(uniqueMap.values());
  }

  NS.containers = {
    hasScrollLock,
    collectOverlayContainers,
    markAsOverlayFrame,
    extractOverlayIframes,
    getOverlayIframes
  };
})(window);
