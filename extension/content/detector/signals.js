(function (global) {
  "use strict";

  const NS = global.__BFX_DETECTOR_INTERNAL__;
  const { CONFIG, NON_CLOSE_ICON_RE, CLOSE_SYMBOL_SET, AMBIGUOUS_X_SET, CLOSE_WORD_SET } =
    NS.constants;
  const { normalizeTokenText, hasCloseKeyword, getElementAttrs } = NS.dom;

  const NON_CLOSE_PSEUDO_CHAR_SET = new Set([
    "✓",
    "✔",
    "☑",
    "•",
    "·",
    "+",
    "−",
    "-",
    "▾",
    "▴",
    "▸",
    "◂",
    "▼",
    "▲",
    "▶",
    "◀",
    "›",
    "‹"
  ]);

  function isInsideSearchControl(el) {
    const form = el.closest("form, [role='search']");
    if (
      form &&
      form.querySelector(
        'input[type="search"], input[name*="search" i], input[placeholder*="поиск" i], input[placeholder*="search" i]'
      )
    ) {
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
        'button, a, [role="button"], label, li, [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], [role="treeitem"]'
      );
    if (ancestor && ancestor !== container && container.contains(ancestor)) {
      const aRect = ancestor.getBoundingClientRect();
      if (
        aRect.width > CONFIG.WIDE_CONTROL_MAX_WIDTH ||
        aRect.height > CONFIG.WIDE_CONTROL_MAX_HEIGHT
      ) {
        const isListOrMenuRow = ancestor.matches(
          'li, [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="option"], [role="treeitem"]'
        );
        if (
          !isListOrMenuRow &&
          (hasCloseKeyword(getElementAttrs(el, true)) || CLOSE_SYMBOL_SET.has(getDirectText(el)))
        ) {
          return false;
        }
        return true;
      }
    }

    const tag = el.tagName.toLowerCase();
    if ((tag === "svg" || tag === "img" || tag === "i") && !(el.textContent || "").trim()) {
      const parent = el.parentElement;
      if (parent && parent !== container && container.contains(parent)) {
        const pRect = parent.getBoundingClientRect();
        if (
          pRect.width > CONFIG.WIDE_CONTROL_MAX_WIDTH &&
          (parent.textContent || "").trim().length > 0
        ) {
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

  function hasPseudoOrBgCloseVisual(
    el,
    inTopCorner,
    precomputedStyle,
    precomputedRect,
    inTopRight
  ) {
    const before = global.getComputedStyle(el, "::before");
    const after = global.getComputedStyle(el, "::after");
    const beforeText = stripQuotes(before.content);
    const afterText = stripQuotes(after.content);

    if (
      CLOSE_SYMBOL_SET.has(beforeText) ||
      CLOSE_WORD_SET.has(beforeText.toLowerCase()) ||
      AMBIGUOUS_X_SET.has(beforeText) ||
      CLOSE_SYMBOL_SET.has(afterText) ||
      CLOSE_WORD_SET.has(afterText.toLowerCase()) ||
      AMBIGUOUS_X_SET.has(afterText)
    ) {
      return true;
    }

    const beforeActive = before.content && before.content !== "none";
    const afterActive = after.content && after.content !== "none";
    if (
      inTopCorner &&
      beforeActive &&
      afterActive &&
      before.transform &&
      before.transform !== "none" &&
      after.transform &&
      after.transform !== "none"
    ) {
      return true;
    }

    const rect = precomputedRect || el.getBoundingClientRect();
    const hasNoText = !(el.textContent || "").trim();

    const allowSingleChar = typeof inTopRight === "boolean" ? inTopRight : inTopCorner;
    if (
      allowSingleChar &&
      hasNoText &&
      rect.width <= 38 &&
      rect.height <= 38 &&
      ((beforeText.length === 1 && !NON_CLOSE_PSEUDO_CHAR_SET.has(beforeText)) ||
        (afterText.length === 1 && !NON_CLOSE_PSEUDO_CHAR_SET.has(afterText)))
    ) {
      return true;
    }

    if (allowSingleChar && el.children.length === 0 && hasNoText) {
      if (rect.width <= 36 && rect.height <= 36) {
        const bgImg = (precomputedStyle || global.getComputedStyle(el)).backgroundImage || "";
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

    const cls = typeof svg.className === "object" ? svg.className.baseVal : svg.className;
    const useEl = svg.querySelector("use");
    const useHref = useEl
      ? useEl.getAttribute("href") || useEl.getAttribute("xlink:href") || ""
      : "";
    const svgAttrs = [
      svg.getAttribute("aria-label") || "",
      svg.getAttribute("title") || "",
      svg.id || "",
      cls || "",
      svg.getAttribute("data-icon") || "",
      svg.getAttribute("data-testid") || "",
      useHref
    ].join(" ");
    if (hasCloseKeyword(svgAttrs)) return true;
    const parentHasCloseKeyword = el !== svg && hasCloseKeyword(getElementAttrs(el, true));
    if (!parentHasCloseKeyword && NON_CLOSE_ICON_RE.test(normalizeTokenText(svgAttrs))) {
      return false;
    }

    const shapes = svg.querySelectorAll("path, line, polyline, polygon, rect, circle, use");
    return shapes.length >= 1 && shapes.length <= 6;
  }

  function hasCompactCloseImg(el) {
    const img = el.tagName.toLowerCase() === "img" ? el : el.querySelector("img");
    if (!img) return false;
    if (el !== img && (el.textContent || "").trim()) return false;
    const imgRect = img.getBoundingClientRect();
    if (imgRect.width <= 0 || imgRect.height <= 0 || imgRect.width > 36 || imgRect.height > 36) {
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
      imgStyle.borderRadius === "50%" || radiusPx >= Math.min(imgRect.width, imgRect.height) * 0.45;
    if (isCircular && !hasCloseKeyword(`${imgAttrs} ${parentAttrs}`)) {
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
      if (
        wRect.width > 0 &&
        wRect.height > 0 &&
        wRect.width <= CONFIG.WRAPPER_MAX_SIZE &&
        wRect.height <= CONFIG.WRAPPER_MAX_SIZE
      ) {
        return wrapper;
      }
    }
    return target;
  }

  NS.signals = {
    isInsideSearchControl,
    isInsideWideActionControl,
    hasPseudoOrBgCloseVisual,
    hasCompactCloseSvg,
    hasCompactCloseImg,
    getDirectText,
    promoteClickableTarget
  };
})(window);
