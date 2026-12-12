(function (global) {
  "use strict";

  const CLOSE_KEYWORD_RE =
    /close|dismiss|cancel|закрыть|fechar|cerrar|fermer|chiudi|btn-x|icon-x|modal-close|popup-close|fa-times|icon-times|times-circle|cross/i;
  const MODAL_KEYWORD_RE =
    /modal|popup|pop-up|dialog|cookie|consent|gdpr|banner|overlay|newsletter|subscribe|drawer|promo|popover|notify|notification|toast|push/i;
  const CLOSE_WORD_SET = new Set(["close", "закрыть"]);
  const CLOSE_TEXT_SET = new Set([
    "×",
    "✕",
    "✖",
    "╳",
    "✗",
    "✘",
    "⨉",
    "❌",
    "✖️",
    "x",
    "X",
    "⨯",
    "close",
    "закрыть"
  ]);

  function isOurHost(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute("data-bfx-host") === "true") return true;
    if (el.closest && el.closest("[data-bfx-host='true']")) return true;
    const root = el.getRootNode && el.getRootNode();
    if (root && root.host && root.host.getAttribute && root.host.getAttribute("data-bfx-host") === "true") {
      return true;
    }
    return false;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (isOurHost(el)) return false;
    const style = global.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function collectSearchRoots(root, maxDepth = 4) {
    const roots = [];
    const seen = new Set();

    function walk(node, depth) {
      if (!node || depth > maxDepth || seen.has(node)) return;
      if (node.nodeType === 1 && isOurHost(node)) return;
      if (typeof node.querySelectorAll !== "function") return;

      seen.add(node);
      roots.push(node);

      const all = node.querySelectorAll("*");
      for (let i = 0; i < all.length; i += 1) {
        const child = all[i];
        if (child.shadowRoot && !isOurHost(child)) {
          walk(child.shadowRoot, depth + 1);
        }
      }
    }

    walk(root, 0);
    return roots;
  }

  function querySelectorAllInRoots(roots, selector) {
    const out = [];
    const seen = new Set();

    for (let i = 0; i < roots.length; i += 1) {
      try {
        roots[i].querySelectorAll(selector).forEach((el) => {
          if (!seen.has(el) && !isOurHost(el)) {
            seen.add(el);
            out.push(el);
          }
        });
      } catch (_err) {}
    }

    return out;
  }

  function querySelectorAllDeep(root, selector, maxDepth = 4) {
    return querySelectorAllInRoots(collectSearchRoots(root, maxDepth), selector);
  }

  function hasScrollLock() {
    const bodyOverflow = global.getComputedStyle(document.body).overflow;
    const htmlOverflow = global.getComputedStyle(
      document.documentElement
    ).overflow;
    return bodyOverflow === "hidden" || htmlOverflow === "hidden";
  }

  function isLikelyBackdrop(el, rect) {
    if (
      rect.width < global.innerWidth * 0.85 ||
      rect.height < global.innerHeight * 0.85
    ) {
      return false;
    }
    const style = global.getComputedStyle(el);
    const bg = style.backgroundColor;
    if (!bg || bg === "transparent" || bg === "rgba(0, 0, 0, 0)") {
      return false;
    }
    return el.children.length <= 2;
  }

  function isTopNavHeader(el, rect) {
    const tag = el.tagName;
    const idClass = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
    if (MODAL_KEYWORD_RE.test(idClass)) return false;

    if (tag === "HEADER" || tag === "NAV") {
      return rect.top <= 10 && rect.height <= 140;
    }
    if (
      rect.top <= 4 &&
      rect.height <= 125 &&
      rect.width > global.innerWidth * 0.8
    ) {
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

  function unwrapBackdropContainer(el) {
    let current = el;
    for (let depth = 0; depth < 8; depth += 1) {
      const visibleChildren = Array.from(current.children).filter((child) => {
        const tag = child.tagName;
        if (
          tag === "STYLE" ||
          tag === "SCRIPT" ||
          tag === "LINK" ||
          tag === "NOSCRIPT"
        ) {
          return false;
        }
        if (child.getAttribute("data-bfx-host") === "true") return false;
        if (child.children.length === 0 && !(child.textContent || "").trim()) {
          return false;
        }
        return isElementVisible(child);
      });

      const modalCard = visibleChildren.find((child) => {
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
      if (modalCard) return modalCard;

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

  const OVERLAY_SELECTOR = [
    '[role="dialog"]',
    '[aria-modal="true"]',
    "dialog[open]",
    '[class*="modal" i]',
    '[id*="modal" i]',
    '[class*="popup" i]',
    '[id*="popup" i]',
    '[class*="cookie" i]',
    '[id*="cookie" i]',
    '[class*="consent" i]',
    '[id*="consent" i]',
    '[class*="banner" i]',
    '[id*="banner" i]',
    '[class*="overlay" i]',
    '[class*="newsletter" i]',
    '[class*="popover" i]',
    '[class*="notify" i]',
    '[class*="notification" i]',
    '[class*="toast" i]',
    '[class*="push" i]',
    '[id*="push" i]',
    '[style*="fixed" i]',
    '[style*="z-index" i]'
  ].join(",");

  function collectOverlayContainers(docRoots) {
    const roots = docRoots || collectSearchRoots(document);
    const candidates = new Set();
    const dialogSet = new Set();

    querySelectorAllInRoots(roots, OVERLAY_SELECTOR).forEach((el) => {
      candidates.add(el);
      if (el.matches('[role="dialog"], [aria-modal="true"], dialog[open]')) {
        dialogSet.add(el);
        const r = el.getBoundingClientRect();
        if (r.width < 120 || r.height < 36) {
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
      if (!isElementVisible(el)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 36) return;
      if (isTopNavHeader(el, rect)) return;

      const style = global.getComputedStyle(el);
      const isDialog =
        dialogSet.has(el) ||
        el.matches('[role="dialog"], [aria-modal="true"], dialog[open]');
      const pos = style.position;
      const zIndex = parseInt(style.zIndex, 10) || 0;
      const idClass = `${el.id || ""} ${typeof el.className === "string" ? el.className : ""}`;
      const hasKeyword = MODAL_KEYWORD_RE.test(idClass);

      const hasFloatingShadow =
        Boolean(style.boxShadow && style.boxShadow !== "none") &&
        rect.width <= 720 &&
        rect.height <= 640;
      const isFloatingAbsolute =
        pos === "absolute" &&
        (zIndex >= 500 ||
          (zIndex >= 50 && hasKeyword) ||
          (zIndex >= 10 && hasFloatingShadow));
      if (!isDialog && pos !== "fixed" && pos !== "sticky" && !isFloatingAbsolute) {
        return;
      }
      if (!isDialog && zIndex < 1 && !hasKeyword) return;

      // If this element is a full-screen backdrop wrapping an inner modal dialog,
      // unwrap to the inner dialog box for accurate corner geometry, while remembering backdrop exists.
      let container = el;
      let hasBackdrop = scrollLocked || isLikelyBackdrop(el, rect);

      if (
        rect.width >= global.innerWidth * 0.88 &&
        rect.height >= global.innerHeight * 0.88
      ) {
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
        isStrongModal: Boolean(isDialog || hasBackdrop || hasKeyword)
      });
    });

    // Deduplicate containers
    const uniqueMap = new Map();
    results.forEach((item) => {
      const existing = uniqueMap.get(item.container);
      if (!existing || (!existing.isStrongModal && item.isStrongModal)) {
        uniqueMap.set(item.container, item);
      }
    });

    return Array.from(uniqueMap.values());
  }

  function isInsideSearchControl(el) {
    const form = el.closest("form, [role='search']");
    if (form && form.querySelector('input[type="search"], input[name*="search" i], input[placeholder*="поиск" i], input[placeholder*="search" i]')) {
      return true;
    }
    const parent = el.parentElement;
    if (parent) {
      const siblingInput = parent.querySelector("input[type='search'], input[type='text']");
      if (siblingInput && siblingInput !== el) {
        const pRect = parent.getBoundingClientRect();
        if (pRect.height <= 64) return true;
      }
    }
    return false;
  }

  function isInsideWideActionControl(el, container) {
    const ancestor =
      el.parentElement &&
      el.parentElement.closest(
        'button, a, [role="button"], label, li, [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"]'
      );
    if (ancestor && ancestor !== container && container.contains(ancestor)) {
      const aRect = ancestor.getBoundingClientRect();
      if (aRect.width > 72 || aRect.height > 56) return true;
    }

    const tag = el.tagName.toLowerCase();
    if (
      (tag === "svg" || tag === "img" || tag === "i") &&
      !(el.textContent || "").trim()
    ) {
      const parent = el.parentElement;
      if (parent && parent !== container && container.contains(parent)) {
        const pRect = parent.getBoundingClientRect();
        if (pRect.width > 72 && (parent.textContent || "").trim().length > 0) {
          return true;
        }
      }
    }

    return false;
  }

  function stripQuotes(str) {
    if (!str || str === "none" || str === "normal") return "";
    return str.replace(/^['"]|['"]$/g, "").trim();
  }

  function hasPseudoOrBgCloseVisual(el, inTopCorner) {
    const before = global.getComputedStyle(el, "::before");
    const after = global.getComputedStyle(el, "::after");
    const beforeText = stripQuotes(before.content);
    const afterText = stripQuotes(after.content);

    if (
      CLOSE_TEXT_SET.has(beforeText) ||
      CLOSE_TEXT_SET.has(beforeText.toLowerCase()) ||
      CLOSE_TEXT_SET.has(afterText) ||
      CLOSE_TEXT_SET.has(afterText.toLowerCase())
    ) {
      return true;
    }

    const beforeActive = before.content && before.content !== "none";
    const afterActive = after.content && after.content !== "none";
    if (
      beforeActive &&
      afterActive &&
      before.transform &&
      before.transform !== "none" &&
      after.transform &&
      after.transform !== "none"
    ) {
      return true;
    }

    const rect = el.getBoundingClientRect();
    const hasNoText = !(el.textContent || "").trim();

    if (
      inTopCorner &&
      hasNoText &&
      rect.width <= 38 &&
      rect.height <= 38 &&
      (beforeText.length === 1 || afterText.length === 1)
    ) {
      return true;
    }

    if (el.children.length === 0 && hasNoText) {
      if (rect.width <= 36 && rect.height <= 36) {
        const bgImg = global.getComputedStyle(el).backgroundImage || "";
        if (bgImg.startsWith("url(")) {
          return true;
        }
      }
    }

    return false;
  }

  function hasCompactCloseSvg(el) {
    const svg = el.tagName.toLowerCase() === "svg" ? el : el.querySelector("svg");
    if (!svg) return false;
    const svgRect = svg.getBoundingClientRect();
    if (svgRect.width > 34 || svgRect.height > 34) return false;
    const shapes = svg.querySelectorAll("path, line, polyline, polygon, rect, circle");
    if (shapes.length >= 1 && shapes.length <= 6) return true;
    const cls = typeof svg.className === "object" ? svg.className.baseVal : svg.className;
    return CLOSE_KEYWORD_RE.test(cls || "");
  }

  function hasCompactCloseImg(el) {
    const img = el.tagName.toLowerCase() === "img" ? el : el.querySelector("img");
    if (!img) return false;
    if (el !== img && (el.textContent || "").trim()) return false;
    const imgRect = img.getBoundingClientRect();
    if (
      imgRect.width <= 0 ||
      imgRect.height <= 0 ||
      imgRect.width > 36 ||
      imgRect.height > 36
    ) {
      return false;
    }

    const imgAttrs = [
      img.getAttribute("alt") || "",
      img.getAttribute("aria-label") || "",
      img.getAttribute("title") || "",
      typeof img.className === "string" ? img.className : ""
    ].join(" ");
    const parentAction = img.closest("a, button, [role='button']");
    const parentAttrs = parentAction
      ? [
          parentAction.getAttribute("aria-label") || "",
          parentAction.getAttribute("title") || ""
        ].join(" ")
      : "";

    if (/account|profile|avatar|аккаунт|профиль/i.test(`${imgAttrs} ${parentAttrs}`)) {
      return false;
    }

    const imgStyle = global.getComputedStyle(img);
    const radiusPx = parseFloat(imgStyle.borderRadius) || 0;
    const isCircular =
      imgStyle.borderRadius === "50%" ||
      radiusPx >= Math.min(imgRect.width, imgRect.height) * 0.45;
    if (isCircular && !CLOSE_KEYWORD_RE.test(`${imgAttrs} ${parentAttrs}`)) {
      return false;
    }

    return true;
  }

  function getDirectText(el) {
    if (el.tagName === "INPUT") {
      return (el.value || "").trim();
    }
    let text = "";
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
      }
    });
    const trimmed = text.trim();
    if (trimmed) return trimmed;
    if (el.children.length === 0) return (el.textContent || "").trim();
    if (el.textContent && el.textContent.trim().length <= 12) {
      return el.textContent.trim();
    }
    return "";
  }

  function evaluateCandidate(el, containerRect, container, isStrongModal) {
    if (!isElementVisible(el)) {
      return { score: -1, signals: [], rejectedReason: "hidden" };
    }
    if (
      (el.closest && el.closest("[data-bfx-ignored='true']")) ||
      (el.querySelector && el.querySelector("[data-bfx-ignored='true']"))
    ) {
      return { score: -1, signals: [], rejectedReason: "ignored_by_user" };
    }

    const rect = el.getBoundingClientRect();
    const isTextClose = CLOSE_TEXT_SET.has((el.textContent || "").trim().toLowerCase());
    if (rect.width > 56 || rect.height > 56) {
      if (!(isTextClose && rect.width <= 100 && rect.height <= 44)) {
        return { score: -1, signals: [], rejectedReason: "too_large" };
      }
    }

    if (el.closest("header, nav") && !isStrongModal) {
      return { score: -1, signals: [], rejectedReason: "in_header_or_nav" };
    }
    if (isInsideSearchControl(el)) {
      return { score: -1, signals: [], rejectedReason: "in_search_control" };
    }
    if (isInsideWideActionControl(el, container)) {
      return { score: -1, signals: [], rejectedReason: "inside_wide_cta" };
    }

    // Corner placement inside container
    const relTop = (rect.top - containerRect.top) / containerRect.height;
    let inTopBand;
    let inRightCorner;
    let inLeftCorner;

    if (containerRect.height > 120) {
      const topDist = rect.top - containerRect.top;
      const rightDist = containerRect.right - rect.right;
      const leftDist = rect.left - containerRect.left;
      inTopBand =
        topDist >= -16 && topDist <= Math.min(containerRect.height * 0.24, 84);
      inRightCorner =
        rightDist >= -16 && rightDist <= Math.min(containerRect.width * 0.25, 110);
      inLeftCorner =
        leftDist >= -16 && leftDist <= Math.min(containerRect.width * 0.16, 64);
    } else {
      const relRight = (containerRect.right - rect.right) / containerRect.width;
      const relLeft = (rect.left - containerRect.left) / containerRect.width;
      const topBandLimit = containerRect.height <= 80 ? 0.55 : 0.38;
      inTopBand = relTop >= -0.08 && relTop <= topBandLimit;
      inRightCorner = relRight >= -0.08 && relRight <= 0.32;
      inLeftCorner = relLeft >= -0.08 && relLeft <= 0.25;
    }
    const inTopCorner = inTopBand && (inRightCorner || inLeftCorner);

    const attrs = [
      el.getAttribute("aria-label") || "",
      el.getAttribute("title") || "",
      el.id || "",
      typeof el.className === "string"
        ? el.className
        : (el.className && el.className.baseVal) || "",
      el.getAttribute("data-testid") || ""
    ].join(" ");

    const hasKeyword = CLOSE_KEYWORD_RE.test(attrs);
    const directText = getDirectText(el);
    const hasCloseText =
      CLOSE_TEXT_SET.has(directText) ||
      CLOSE_TEXT_SET.has(directText.toLowerCase());
    const isCloseWord = CLOSE_WORD_SET.has(directText.toLowerCase());
    const hasCloseSymbol = hasCloseText && !isCloseWord;

    if (
      /\bsearch\b|search-icon|search-btn|magnify|поиск/i.test(attrs) &&
      !hasKeyword &&
      !hasCloseText
    ) {
      return { score: -1, signals: [], rejectedReason: "search_icon" };
    }

    if (
      /account|profile|avatar|аккаунт|профиль|conta google|cuenta de google|google apps|settings|настройки|sign in|log in|войти/i.test(
        attrs
      ) &&
      !hasKeyword &&
      !hasCloseText
    ) {
      return { score: -1, signals: [], rejectedReason: "non_close_control" };
    }

    const style = global.getComputedStyle(el);
    const tag = el.tagName.toLowerCase();
    const isInteractive =
      tag === "button" ||
      tag === "a" ||
      tag === "input" ||
      el.getAttribute("role") === "button" ||
      el.hasAttribute("tabindex") ||
      el.hasAttribute("onclick") ||
      style.cursor === "pointer";

    const hasPseudoClose = hasPseudoOrBgCloseVisual(el, inTopCorner);
    const hasSvg = hasCompactCloseSvg(el);
    const hasImg = hasCompactCloseImg(el);

    if (
      !isInteractive &&
      !(inTopCorner && (hasCloseSymbol || hasKeyword)) &&
      !((hasImg || hasPseudoClose) && inTopBand && inRightCorner)
    ) {
      return { score: -1, signals: [], rejectedReason: "not_interactive" };
    }

    const inTopRight = inTopBand && inRightCorner;
    const hasCloseSignal =
      hasKeyword ||
      hasCloseText ||
      hasPseudoClose ||
      ((hasSvg || hasImg) && inTopRight);
    if (!hasCloseSignal) {
      return { score: -1, signals: [], rejectedReason: "no_close_signal" };
    }

    let score = 0;
    const signals = [];

    if (hasKeyword) {
      score += 4;
      signals.push("keyword(+4)");
    }
    if (hasCloseText) {
      score += 4;
      signals.push("text(+4)");
    }
    if (hasPseudoClose) {
      score += 4;
      signals.push("pseudo_or_bg(+4)");
    }
    if (hasSvg && (inTopRight || hasKeyword || hasCloseText)) {
      score += 3;
      signals.push("svg(+3)");
    }
    if (hasImg && (inTopRight || hasKeyword)) {
      score += 3;
      signals.push("img(+3)");
    }

    if (inTopBand && inRightCorner) {
      score += 4;
      signals.push("top_right(+4)");
    } else if (inTopBand && inLeftCorner) {
      score += 3;
      signals.push("top_left(+3)");
    }

    if (containerRect.height > 80 && relTop > 0.45 && !hasKeyword && !hasCloseText) {
      score -= 5;
      signals.push("lower_half(-5)");
    }

    if (rect.width <= 32 && rect.height <= 32) {
      score += 2;
      signals.push("small(+2)");
    }

    if (isInteractive) {
      score += 2;
      signals.push("interactive(+2)");
    }

    if (isStrongModal) {
      score += 3;
      signals.push("strong_modal(+3)");
    }

    return {
      score,
      signals,
      rejectedReason: score >= 7 ? null : "below_threshold"
    };
  }

  function scoreCandidate(el, containerRect, container, isStrongModal) {
    return evaluateCandidate(el, containerRect, container, isStrongModal).score;
  }

  function promoteClickableTarget(target, container) {
    if (!target) return target;
    const tag = target.tagName.toLowerCase();
    if (tag === "button" || tag === "a" || target.getAttribute("role") === "button") {
      return target;
    }
    const wrapper = target.closest('button, a, [role="button"]');
    if (!wrapper) return target;
    if (container.contains(wrapper) || wrapper.getRootNode() === target.getRootNode()) {
      const wRect = wrapper.getBoundingClientRect();
      if (wRect.width > 0 && wRect.height > 0 && wRect.width <= 60 && wRect.height <= 60) {
        return wrapper;
      }
    }
    return target;
  }

  function findCloseButtons(docRoots) {
    const roots = docRoots || collectSearchRoots(document);
    const containers = collectOverlayContainers(roots);
    const matches = [];
    const seenTargets = new Set();

    containers.forEach(({ container, isStrongModal }) => {
      const containerRect = container.getBoundingClientRect();
      const elements = querySelectorAllDeep(
        container,
        "button, [role='button'], a, input[type='button'], span, div, svg, i, img, b, label"
      );

      let best = null;
      elements.forEach((el) => {
        const score = scoreCandidate(el, containerRect, container, isStrongModal);
        if (score >= 7) {
          if (!best || score > best.score) {
            best = { target: el, container, score };
          } else if (score === best.score && el.contains(best.target)) {
            // Prefer outer interactive wrapper (e.g., <button> over inner <svg>)
            best = { target: el, container, score };
          }
        }
      });

      if (best) {
        best.target = promoteClickableTarget(best.target, container);
        if (!seenTargets.has(best.target)) {
          seenTargets.add(best.target);
          matches.push(best);
        }
      }
    });

    // Standalone pass: catch fixed close buttons mounted directly on body
    // (e.g., floating video player close buttons separate from the player container).
    const matchedContainers = matches.map((m) => m.container);
    const standaloneCandidates = querySelectorAllInRoots(
      roots,
      "button, [role='button'], a"
    );
    standaloneCandidates.forEach((el) => {
      if (seenTargets.has(el)) return;
      if (!isElementVisible(el)) return;
      if (
        (el.closest && el.closest("[data-bfx-ignored='true']")) ||
        (el.querySelector && el.querySelector("[data-bfx-ignored='true']"))
      ) {
        return;
      }
      if (matchedContainers.some((c) => c.contains(el))) return;

      const style = global.getComputedStyle(el);
      if (style.position !== "fixed") return;

      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10 || rect.width > 60 || rect.height > 60) {
        return;
      }

      const attrs = [
        el.getAttribute("aria-label") || "",
        el.getAttribute("title") || "",
        el.id || "",
        typeof el.className === "string"
          ? el.className
          : (el.className && el.className.baseVal) || ""
      ].join(" ");
      if (!CLOSE_KEYWORD_RE.test(attrs)) return;

      seenTargets.add(el);
      matches.push({ target: el, container: el, score: 12 });
    });

    return matches;
  }

  function summarizeRect(rect) {
    return {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      w: Math.round(rect.width),
      h: Math.round(rect.height)
    };
  }

  function summarizeClass(el) {
    const raw =
      typeof el.className === "string"
        ? el.className
        : (el.className && el.className.baseVal) || "";
    return raw.trim().slice(0, 80);
  }

  function getDiagnostics() {
    const roots = collectSearchRoots(document);
    const containers = collectOverlayContainers(roots);
    const matches = findCloseButtons(roots);
    const matchedByContainer = new Map(matches.map((m) => [m.container, m]));

    const containerReports = containers.map(({ container, isStrongModal }) => {
      const containerRect = container.getBoundingClientRect();
      const style = global.getComputedStyle(container);
      const elements = querySelectorAllDeep(
        container,
        "button, [role='button'], a, input[type='button'], span, div, svg, i, img, b, label"
      );

      const candidateReports = [];
      elements.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.width > 64 || r.height > 64) {
          return;
        }
        const ev = evaluateCandidate(el, containerRect, container, isStrongModal);
        if (ev.rejectedReason === "hidden") return;
        candidateReports.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || "",
          cls: summarizeClass(el),
          rect: summarizeRect(r),
          score: ev.score,
          signals: ev.signals,
          rejectedReason: ev.rejectedReason
        });
      });

      candidateReports.sort((a, b) => b.score - a.score);

      return {
        tag: container.tagName.toLowerCase(),
        id: container.id || "",
        cls: summarizeClass(container),
        role: container.getAttribute("role") || "",
        position: style.position,
        zIndex: parseInt(style.zIndex, 10) || 0,
        isStrongModal,
        inShadowDom: container.getRootNode() instanceof ShadowRoot,
        rect: summarizeRect(containerRect),
        matched: matchedByContainer.has(container),
        topCandidates: candidateReports.slice(0, 5)
      };
    });

    return {
      host: global.location ? global.location.hostname : "",
      viewport: { w: global.innerWidth, h: global.innerHeight },
      scrollLocked: hasScrollLock(),
      matchedCount: matches.length,
      containers: containerReports
    };
  }

  function debug() {
    return getDiagnostics();
  }

  global.BFXDetector = {
    findCloseButtons,
    getDiagnostics,
    debug
  };
})(window);
