(function (global) {
  "use strict";

  const NS = global.__BFX_DETECTOR_INTERNAL__;
  const {
    CONFIG,
    CANDIDATE_SELECTOR,
    NON_CLOSE_WIDGET_RE,
    CLOSE_SYMBOL_SET,
    AMBIGUOUS_X_SET,
    CLOSE_WORD_SET
  } = NS.constants;
  const {
    normalizeTokenText,
    hasCloseKeyword,
    isOurHost,
    isIgnoredByUser,
    getElementAttrs,
    isSocialXLink,
    isElementVisible,
    registerAddedNodes,
    collectSearchRoots,
    querySelectorAllInRoots,
    querySelectorAllDeep,
    getIframeTargetOrigin,
    getOccludingElement,
    isElementOccludedAt
  } = NS.dom;
  const {
    hasScrollLock,
    collectOverlayContainers,
    markAsOverlayFrame,
    extractOverlayIframes,
    getOverlayIframes
  } = NS.containers;
  const {
    isInsideSearchControl,
    isInsideWideActionControl,
    hasPseudoOrBgCloseVisual,
    hasCompactCloseSvg,
    hasCompactCloseImg,
    getDirectText,
    promoteClickableTarget
  } = NS.signals;

  let containerCache = new WeakMap();
  let lastOverlayIframes = [];

  function invalidateCache() {
    containerCache = new WeakMap();
  }

  function evaluateCandidate(el, containerRect, container, isStrongModal) {
    if (!el || !el.isConnected || isOurHost(el)) {
      return { score: -1, signals: [], rejectedReason: "hidden" };
    }
    const style = global.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!isElementVisible(el, style, rect)) {
      return { score: -1, signals: [], rejectedReason: "hidden" };
    }
    if (isIgnoredByUser(el)) {
      return { score: -1, signals: [], rejectedReason: "ignored_by_user" };
    }
    if (el.hasAttribute("aria-expanded")) {
      return { score: -1, signals: [], rejectedReason: "disclosure_toggle" };
    }
    if (el.hasAttribute("aria-expanded")) {
      return { score: -1, signals: [], rejectedReason: "disclosure_toggle" };
    }

    const fullTextLower = (el.textContent || "").trim().toLowerCase();
    const isTextClose = CLOSE_SYMBOL_SET.has(fullTextLower) || CLOSE_WORD_SET.has(fullTextLower);
    if (rect.width > CONFIG.CANDIDATE_MAX_SIZE || rect.height > CONFIG.CANDIDATE_MAX_SIZE) {
      if (!(
        isTextClose &&
        rect.width <= CONFIG.TEXT_CLOSE_MAX_WIDTH &&
        rect.height <= CONFIG.TEXT_CLOSE_MAX_HEIGHT
      )) {
        return { score: -1, signals: [], rejectedReason: "too_large" };
      }
    }

    if (el.closest("header, nav") && !isStrongModal) {
      return { score: -1, signals: [], rejectedReason: "in_header_or_nav" };
    }
    if (el.hasAttribute("aria-expanded")) {
      return { score: -1, signals: [], rejectedReason: "toggle_control" };
    }
    if (isInsideSearchControl(el)) {
      return { score: -1, signals: [], rejectedReason: "in_search_control" };
    }
    if (isInsideWideActionControl(el, container)) {
      return { score: -1, signals: [], rejectedReason: "inside_wide_cta" };
    }

    const relTop = (rect.top - containerRect.top) / containerRect.height;
    let inTopBand;
    let inRightCorner;
    let inLeftCorner;

    if (containerRect.height > CONFIG.LARGE_CONTAINER_HEIGHT) {
      const topDist = rect.top - containerRect.top;
      const rightDist = containerRect.right - rect.right;
      const leftDist = rect.left - containerRect.left;
      const isFullViewportStrongModal =
        isStrongModal &&
        containerRect.width >= global.innerWidth * 0.88 &&
        containerRect.height >= global.innerHeight * 0.88;
      const rightCornerMaxPx = isFullViewportStrongModal
        ? CONFIG.FULLSCREEN_RIGHT_CORNER_MAX_PX
        : CONFIG.RIGHT_CORNER_MAX_PX;
      inTopBand =
        topDist >= -16 &&
        topDist <= Math.min(containerRect.height * CONFIG.TOP_BAND_RATIO, CONFIG.TOP_BAND_MAX_PX);
      inRightCorner =
        rightDist >= -16 &&
        rightDist <= Math.min(containerRect.width * CONFIG.RIGHT_CORNER_RATIO, rightCornerMaxPx);
      inLeftCorner =
        leftDist >= -16 &&
        leftDist <=
          Math.min(containerRect.width * CONFIG.LEFT_CORNER_RATIO, CONFIG.LEFT_CORNER_MAX_PX);
    } else {
      const relRight = (containerRect.right - rect.right) / containerRect.width;
      const relLeft = (rect.left - containerRect.left) / containerRect.width;
      const topBandLimit = containerRect.height <= CONFIG.SLIM_BANNER_MAX_HEIGHT ? 0.55 : 0.38;
      inTopBand = relTop >= -0.08 && relTop <= topBandLimit;
      inRightCorner = relRight >= -0.08 && relRight <= 0.32;
      inLeftCorner = relLeft >= -0.08 && relLeft <= 0.25;
    }
    const inTopCorner = inTopBand && (inRightCorner || inLeftCorner);

    const attrs = getElementAttrs(el, true);
    const normalizedAttrs = normalizeTokenText(attrs);
    const hasKeyword = hasCloseKeyword(attrs);
    const directText = getDirectText(el);
    const directTextLower = directText.toLowerCase();
    const isSymbolClose = CLOSE_SYMBOL_SET.has(directText);
    const isCloseWord = CLOSE_WORD_SET.has(directTextLower);
    if (isCloseWord && !inTopBand && containerRect.height > CONFIG.SLIM_BANNER_MAX_HEIGHT) {
      return { score: -1, signals: [], rejectedReason: "footer_text_button" };
    }
    const isAmbiguousX = AMBIGUOUS_X_SET.has(directText) && inTopCorner && !isSocialXLink(el);
    const hasCloseText = isSymbolClose || isCloseWord || isAmbiguousX;
    const hasCloseSymbol = isSymbolClose || isAmbiguousX;

    if (!inTopCorner && !hasCloseSymbol) {
      const svgEl = el.tagName.toLowerCase() === "svg" ? el : el.querySelector("svg");
      if (svgEl) {
        const svgCls =
          typeof svgEl.className === "object" ? svgEl.className.baseVal : svgEl.className;
        const svgIdClass = `${svgEl.id || ""} ${svgCls || ""}`;
        if (
          /(?<![\p{L}\p{N}])(?:arrow|chevron|caret|triangle)(?![\p{L}\p{N}])/iu.test(
            normalizeTokenText(svgIdClass)
          )
        ) {
          return { score: -1, signals: [], rejectedReason: "non_close_control" };
        }
      }
    }

    if (!inTopCorner && !hasCloseSymbol) {
      const svgEl = el.tagName.toLowerCase() === "svg" ? el : el.querySelector("svg");
      if (svgEl) {
        const svgCls =
          (typeof svgEl.className === "string"
            ? svgEl.className
            : (svgEl.className && svgEl.className.baseVal) || "") +
          " " +
          (svgEl.id || "");
        if (
          /(?<![\p{L}\p{N}])(?:arrow|chevron|caret|triangle)(?![\p{L}\p{N}])/iu.test(
            normalizeTokenText(svgCls)
          )
        ) {
          return { score: -1, signals: [], rejectedReason: "non_close_control" };
        }
      }
    }

    const parentControl =
      el.parentElement && el.parentElement.closest('button, a, [role="button"]');
    const parentControlAttrs =
      parentControl && parentControl !== container && container.contains(parentControl)
        ? getElementAttrs(parentControl, true)
        : "";
    const combinedControlAttrs = parentControlAttrs ? `${attrs} ${parentControlAttrs}` : attrs;
    const normalizedCombinedAttrs = parentControlAttrs
      ? normalizeTokenText(combinedControlAttrs)
      : normalizedAttrs;
    const hasCombinedKeyword =
      hasKeyword || (parentControlAttrs && hasCloseKeyword(parentControlAttrs));

    const parentIsDisclosure =
      parentControl &&
      parentControl !== container &&
      container.contains(parentControl) &&
      (parentControl.hasAttribute("aria-expanded") ||
        parentControl.hasAttribute("aria-pressed") ||
        (parentControl.hasAttribute("aria-haspopup") &&
          parentControl.getAttribute("aria-haspopup") !== "false"));
    const elHasPopup =
      el.hasAttribute("aria-pressed") ||
      (el.hasAttribute("aria-haspopup") && el.getAttribute("aria-haspopup") !== "false");
    if ((elHasPopup || parentIsDisclosure) && !hasCombinedKeyword && !hasCloseText) {
      return { score: -1, signals: [], rejectedReason: "disclosure_toggle" };
    }

    const isFullViewportContainer =
      containerRect.width >= global.innerWidth * 0.88 &&
      containerRect.height >= global.innerHeight * 0.88;
    const inHeaderOrToolbar = Boolean(
      el.closest && el.closest('header, nav, [role="banner"], [role="toolbar"]')
    );
    if (isFullViewportContainer && inHeaderOrToolbar && !hasCombinedKeyword && !hasCloseText) {
      return { score: -1, signals: [], rejectedReason: "in_header_or_toolbar" };
    }

    if (
      /(?<![\p{L}\p{N}])(?:search|magnify|поиск)(?![\p{L}\p{N}])/iu.test(normalizedCombinedAttrs) &&
      !hasCombinedKeyword &&
      !hasCloseText
    ) {
      return { score: -1, signals: [], rejectedReason: "search_icon" };
    }

    if (
      (/account|profile|avatar|аккаунт|профиль|conta google|cuenta de google|google apps|settings|настройки|sign in|log in|войти|редактировать|изменить|настроить|more actions|more options|show more|ещё|еще|ask gemini|hide file header|show file header/i.test(
        combinedControlAttrs
      ) ||
        /(?<![\p{L}\p{N}])(?:trash|delete|plus|minus|increment|decrement|add|switch|swap|quantity|qty|stepper|increase|decrease|edit|pencil|customize|personalize)(?![\p{L}\p{N}])/iu.test(
          normalizedCombinedAttrs
        )) &&
      !hasCombinedKeyword &&
      !hasCloseText
    ) {
      return { score: -1, signals: [], rejectedReason: "non_close_control" };
    }

    const role = (el.getAttribute("role") || "").toLowerCase();
    const selectableAncestor =
      el.closest &&
      el.closest(
        '[role="option"], [role="gridcell"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="radio"], [aria-selected], [aria-checked]'
      );
    const isSelectableOption =
      role === "option" ||
      role === "gridcell" ||
      role === "menuitemradio" ||
      role === "menuitemcheckbox" ||
      role === "radio" ||
      el.hasAttribute("aria-selected") ||
      el.hasAttribute("aria-checked") ||
      Boolean(
        selectableAncestor &&
        selectableAncestor !== container &&
        container.contains(selectableAncestor)
      );
    if (isSelectableOption && !hasCombinedKeyword && !hasCloseText) {
      return { score: -1, signals: [], rejectedReason: "selectable_option" };
    }

    const tag = el.tagName.toLowerCase();
    const isInteractive =
      tag === "button" ||
      tag === "a" ||
      tag === "input" ||
      role === "button" ||
      el.hasAttribute("tabindex") ||
      el.hasAttribute("onclick") ||
      style.cursor === "pointer";

    const inTopRight = inTopBand && inRightCorner;
    const hasPseudoClose = hasPseudoOrBgCloseVisual(el, inTopCorner, style, rect, inTopRight);
    const hasSvg = hasCompactCloseSvg(el);
    const hasImg = hasCompactCloseImg(el);

    if (
      !isInteractive &&
      !(inTopCorner && (hasCloseSymbol || hasKeyword)) &&
      !((hasImg || hasPseudoClose) && inTopBand && inRightCorner)
    ) {
      return { score: -1, signals: [], rejectedReason: "not_interactive" };
    }

    const hasCloseSignal =
      hasKeyword || hasCloseText || hasPseudoClose || ((hasSvg || hasImg) && inTopRight);
    if (!hasCloseSignal) {
      return { score: -1, signals: [], rejectedReason: "no_close_signal" };
    }

    let score = 0;
    const signals = [];

    if (hasKeyword) {
      score += CONFIG.SCORES.KEYWORD;
      signals.push(`keyword(+${CONFIG.SCORES.KEYWORD})`);
    }
    if (hasCloseText) {
      score += CONFIG.SCORES.TEXT;
      signals.push(`text(+${CONFIG.SCORES.TEXT})`);
    }
    if (hasPseudoClose) {
      score += CONFIG.SCORES.PSEUDO;
      signals.push(`pseudo_or_bg(+${CONFIG.SCORES.PSEUDO})`);
    }
    if (hasSvg && (inTopRight || hasKeyword || hasCloseText)) {
      score += CONFIG.SCORES.SVG;
      signals.push(`svg(+${CONFIG.SCORES.SVG})`);
    }
    if (hasImg && (inTopRight || hasKeyword)) {
      score += CONFIG.SCORES.IMG;
      signals.push(`img(+${CONFIG.SCORES.IMG})`);
    }

    if (inTopBand && inRightCorner) {
      score += CONFIG.SCORES.TOP_RIGHT;
      signals.push(`top_right(+${CONFIG.SCORES.TOP_RIGHT})`);
    } else if (inTopBand && inLeftCorner) {
      score += CONFIG.SCORES.TOP_LEFT;
      signals.push(`top_left(+${CONFIG.SCORES.TOP_LEFT})`);
    }

    if (
      containerRect.height > CONFIG.SLIM_BANNER_MAX_HEIGHT &&
      relTop > 0.45 &&
      !hasKeyword &&
      !hasCloseText
    ) {
      score += CONFIG.SCORES.LOWER_HALF_PENALTY;
      signals.push(`lower_half(${CONFIG.SCORES.LOWER_HALF_PENALTY})`);
    }

    if (rect.width <= CONFIG.SMALL_BUTTON_MAX_SIZE && rect.height <= CONFIG.SMALL_BUTTON_MAX_SIZE) {
      score += CONFIG.SCORES.SMALL;
      signals.push(`small(+${CONFIG.SCORES.SMALL})`);
    }

    if (isInteractive) {
      score += CONFIG.SCORES.INTERACTIVE;
      signals.push(`interactive(+${CONFIG.SCORES.INTERACTIVE})`);
    }

    if (isStrongModal) {
      score += CONFIG.SCORES.STRONG_MODAL;
      signals.push(`strong_modal(+${CONFIG.SCORES.STRONG_MODAL})`);
    }

    return {
      score,
      signals,
      rejectedReason: score >= CONFIG.SCORE_THRESHOLD ? null : "below_threshold"
    };
  }

  function findCloseButtons(docRoots, options) {
    const budgetMs =
      options && typeof options.budgetMs === "number" ? options.budgetMs : CONFIG.SCAN_BUDGET_MS;
    const useCache = !(options && options.bypassCache);

    const roots = docRoots || collectSearchRoots(document);
    const containers = collectOverlayContainers(roots);
    lastOverlayIframes = extractOverlayIframes(containers);
    containers.sort((a, b) => {
      const dialogDiff = Number(Boolean(b.isDialog)) - Number(Boolean(a.isDialog));
      if (dialogDiff !== 0) return dialogDiff;
      const strongDiff = Number(Boolean(b.isStrongModal)) - Number(Boolean(a.isStrongModal));
      if (strongDiff !== 0) return strongDiff;
      return (b.zIndex || 0) - (a.zIndex || 0);
    });

    const matches = [];
    const seenTargets = new Set();
    const now = Date.now();
    const loopStart = performance.now();

    for (let i = 0; i < containers.length; i += 1) {
      if (i > 0 && performance.now() - loopStart > budgetMs) {
        break;
      }

      const { container, isDialog, isStrongModal } = containers[i];
      if (
        !isDialog &&
        matches.some((m) => m.container !== container && m.container.contains(container))
      ) {
        continue;
      }
      const containerRect = container.getBoundingClientRect();
      const childCount = container.childElementCount;
      const rectKey = `${Math.round(containerRect.left)},${Math.round(containerRect.top)},${Math.round(containerRect.width)},${Math.round(containerRect.height)}`;

      let best = null;
      let cacheHit = false;
      if (useCache) {
        const cached = containerCache.get(container);
        if (
          cached &&
          now - cached.ts < CONFIG.CONTAINER_CACHE_TTL_MS &&
          cached.childCount === childCount &&
          cached.rectKey === rectKey &&
          cached.isStrongModal === isStrongModal
        ) {
          const cachedTarget = cached.best && cached.best.target;
          const targetValid =
            !cachedTarget || (cachedTarget.isConnected && !isIgnoredByUser(cachedTarget));
          if (targetValid) {
            best = cached.best;
            cacheHit = true;
          }
        }
      }

      if (!cacheHit) {
        const elements = querySelectorAllDeep(container, CANDIDATE_SELECTOR);
        const passing = [];

        elements.forEach((el) => {
          const score = evaluateCandidate(el, containerRect, container, isStrongModal).score;
          if (score >= CONFIG.SCORE_THRESHOLD) {
            passing.push({ target: el, container, score });
          }
        });

        passing.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (a.target.contains(b.target)) return -1;
          if (b.target.contains(a.target)) return 1;
          return b.target.getBoundingClientRect().right - a.target.getBoundingClientRect().right;
        });

        if (passing.length > 0) {
          const triedTargets = new Set();
          let fallback = null;
          for (let j = 0; j < passing.length; j += 1) {
            const promoted = promoteClickableTarget(passing[j].target, container);
            if (!promoted || triedTargets.has(promoted)) continue;
            triedTargets.add(promoted);
            const candidate = { target: promoted, container, score: passing[j].score };
            if (!fallback) fallback = candidate;
            const r = promoted.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            if (!isElementOccludedAt(promoted, cx, cy)) {
              best = candidate;
              break;
            }
          }
          if (!best) best = fallback;
        }
        containerCache.set(container, {
          ts: now,
          childCount,
          rectKey,
          isStrongModal,
          best
        });
      }

      if (best && best.target && !seenTargets.has(best.target)) {
        seenTargets.add(best.target);
        matches.push(best);
      }
    }

    if (performance.now() - loopStart > budgetMs) {
      return matches;
    }

    const matchedContainers = matches.map((m) => m.container);
    const standaloneCandidates = querySelectorAllInRoots(roots, "button, [role='button'], a");
    for (let i = 0; i < standaloneCandidates.length; i += 1) {
      if ((i & 31) === 31 && performance.now() - loopStart > budgetMs) {
        break;
      }
      const el = standaloneCandidates[i];
      if (seenTargets.has(el)) continue;

      const attrs = getElementAttrs(el, true);
      if (!hasCloseKeyword(attrs)) continue;
      if (NON_CLOSE_WIDGET_RE.test(normalizeTokenText(attrs))) continue;
      if (isIgnoredByUser(el)) continue;
      if (el.closest && el.closest("header, nav")) continue;
      if (isInsideSearchControl(el) || isSocialXLink(el)) continue;
      if (matchedContainers.some((c) => c.contains(el))) continue;

      if (el.tagName === "A") {
        const href = (el.getAttribute("href") || "").trim();
        if (href && href !== "#" && !/^javascript:/i.test(href) && /^https?:/i.test(href)) {
          continue;
        }
      }

      const style = global.getComputedStyle(el);
      if (style.position !== "fixed") continue;
      const rect = el.getBoundingClientRect();
      if (!isElementVisible(el, style, rect)) continue;
      if (
        rect.width < CONFIG.STANDALONE_MIN_SIZE ||
        rect.height < CONFIG.STANDALONE_MIN_SIZE ||
        rect.width > CONFIG.STANDALONE_MAX_SIZE ||
        rect.height > CONFIG.STANDALONE_MAX_SIZE
      ) {
        continue;
      }

      const directText = getDirectText(el);
      const hasTextVisual = CLOSE_SYMBOL_SET.has(directText) || AMBIGUOUS_X_SET.has(directText);
      const hasPseudoVisual = hasPseudoOrBgCloseVisual(el, true, style, rect);
      const hasSvgVisual = hasCompactCloseSvg(el);
      const hasImgVisual = hasCompactCloseImg(el);

      if (!hasTextVisual && !hasPseudoVisual && !hasSvgVisual && !hasImgVisual) {
        continue;
      }

      let standaloneScore = CONFIG.SCORES.KEYWORD + CONFIG.SCORES.INTERACTIVE;
      if (hasTextVisual) standaloneScore += CONFIG.SCORES.TEXT;
      if (hasPseudoVisual) standaloneScore += CONFIG.SCORES.PSEUDO;
      if (hasSvgVisual) standaloneScore += CONFIG.SCORES.SVG;
      if (hasImgVisual) standaloneScore += CONFIG.SCORES.IMG;
      if (
        rect.width <= CONFIG.SMALL_BUTTON_MAX_SIZE &&
        rect.height <= CONFIG.SMALL_BUTTON_MAX_SIZE
      ) {
        standaloneScore += CONFIG.SCORES.SMALL;
      }

      if (standaloneScore >= CONFIG.SCORE_THRESHOLD) {
        seenTargets.add(el);
        matches.push({ target: el, container: el, score: standaloneScore });
      }
    }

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
    const matches = findCloseButtons(roots, { budgetMs: Infinity, bypassCache: true });
    const matchedByContainer = new Map(matches.map((m) => [m.container, m]));

    const containerReports = containers.map(({ container, isStrongModal }) => {
      const containerRect = container.getBoundingClientRect();
      const style = global.getComputedStyle(container);
      const elements = querySelectorAllDeep(container, CANDIDATE_SELECTOR);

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
      overlay:
        global.BFXOverlay && typeof global.BFXOverlay.getDebugInfo === "function"
          ? global.BFXOverlay.getDebugInfo()
          : null,
      containers: containerReports
    };
  }

  function debug() {
    return getDiagnostics();
  }

  function markFrameAsOverlay() {
    const changed = markAsOverlayFrame();
    if (changed) invalidateCache();
    return changed;
  }

  function getLastOverlayIframes() {
    return lastOverlayIframes;
  }

  global.BFXDetector = {
    findCloseButtons,
    getDiagnostics,
    debug,
    registerAddedNodes,
    invalidateCache,
    markAsOverlayFrame: markFrameAsOverlay,
    getOverlayIframes,
    getLastOverlayIframes,
    getIframeTargetOrigin,
    getOccludingElement,
    isElementOccludedAt
  };
})(window);
