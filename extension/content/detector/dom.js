(function (global) {
  "use strict";

  const NS = global.__BFX_DETECTOR_INTERNAL__;
  const { CLOSE_KEYWORD_RE, MODAL_KEYWORD_RE, SHADOW_SKIP_TAGS } = NS.constants;

  const shadowHostCache = new Set();
  let shadowCacheInitialized = false;

  function normalizeTokenText(str) {
    if (!str) return "";
    return str.replace(/([a-z\p{Ll}])([A-Z\p{Lu}])/gu, "$1 $2").replace(/[_-]+/g, " ");
  }

  function hasCloseKeyword(str) {
    return CLOSE_KEYWORD_RE.test(normalizeTokenText(str));
  }

  function stripTailwindVariants(str) {
    if (!str) return "";
    return str
      .split(/\s+/)
      .filter((token) => token && !/[:[\]]/.test(token))
      .join(" ");
  }

  function hasModalKeyword(str) {
    return MODAL_KEYWORD_RE.test(normalizeTokenText(stripTailwindVariants(str)));
  }

  function isOurHost(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute("data-bfx-host") === "true") return true;
    if (el.closest && el.closest("[data-bfx-host='true']")) return true;
    const root = el.getRootNode && el.getRootNode();
    if (
      root &&
      root.host &&
      root.host.getAttribute &&
      root.host.getAttribute("data-bfx-host") === "true"
    ) {
      return true;
    }
    return false;
  }

  function isIgnoredByUser(el) {
    if (!el) return false;
    return Boolean(
      (el.closest && el.closest("[data-bfx-ignored='true']")) ||
      (el.querySelector && el.querySelector("[data-bfx-ignored='true']"))
    );
  }

  function getLabelledByText(el) {
    const raw = el.getAttribute && el.getAttribute("aria-labelledby");
    if (!raw) return "";
    const root = (el.getRootNode && el.getRootNode()) || document;
    const ids = raw.trim().split(/\s+/);
    const parts = [];
    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      if (!id) continue;
      const ref =
        typeof root.getElementById === "function"
          ? root.getElementById(id)
          : document.getElementById(id);
      if (ref && ref !== el) {
        const text = (ref.textContent || "").trim();
        if (text && text.length <= 80) {
          parts.push(text);
        }
      }
    }
    return parts.join(" ");
  }

  function getElementAttrs(el, includeTestId) {
    const parts = [
      el.getAttribute("aria-label") || "",
      el.getAttribute("title") || "",
      el.getAttribute("data-tooltip") || "",
      el.id || "",
      typeof el.className === "string" ? el.className : (el.className && el.className.baseVal) || ""
    ];
    const labelledBy = getLabelledByText(el);
    if (labelledBy) {
      parts.push(labelledBy);
    }
    if (includeTestId) {
      parts.push(el.getAttribute("data-testid") || "");
    }
    return parts.join(" ");
  }

  function isSocialXLink(el) {
    const link = el && el.tagName === "A" ? el : el && el.closest && el.closest("a");
    if (!link) return false;
    const href = link.getAttribute("href") || "";
    return /(?:^|\/\/)(?:www\.)?(?:x\.com|twitter\.com)\b/i.test(href);
  }

  function isElementVisible(el, precomputedStyle, precomputedRect) {
    if (!el || !el.isConnected) return false;
    if (isOurHost(el)) return false;
    const style = precomputedStyle || global.getComputedStyle(el);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      parseFloat(style.opacity) === 0
    ) {
      return false;
    }
    const rect = precomputedRect || el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function discoverShadowHostsInSubtree(root, maxDepth = 4, maxNodes = 600) {
    if (!root) return;
    const queue = [{ node: root, depth: 0 }];
    let visited = 0;

    while (queue.length > 0 && visited < maxNodes) {
      const { node, depth } = queue.shift();
      if (!node || depth > maxDepth) continue;

      if (node.nodeType === 1) {
        if (SHADOW_SKIP_TAGS.has(node.tagName) || isOurHost(node)) continue;
        if (node.shadowRoot) {
          shadowHostCache.add(node);
          if (depth < maxDepth) {
            queue.push({ node: node.shadowRoot, depth: depth + 1 });
          }
        }
      }

      if (depth >= maxDepth) continue;
      const children = node.children || [];
      for (let i = 0; i < children.length && visited < maxNodes; i += 1) {
        const child = children[i];
        if (SHADOW_SKIP_TAGS.has(child.tagName) || isOurHost(child)) continue;
        visited += 1;
        queue.push({ node: child, depth: depth + 1 });
      }
    }
  }

  function registerAddedNodes(nodes) {
    if (!nodes || !nodes.length) return;
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i];
      if (!el || el.nodeType !== 1 || isOurHost(el) || SHADOW_SKIP_TAGS.has(el.tagName)) {
        continue;
      }
      if (el.shadowRoot) {
        shadowHostCache.add(el);
      }
      discoverShadowHostsInSubtree(el, 3, 120);
    }
  }

  function appendNestedShadowRoots(shadowRoot, outRoots, seen, depth, maxDepth) {
    if (!shadowRoot || depth > maxDepth || seen.has(shadowRoot)) return;
    seen.add(shadowRoot);
    outRoots.push(shadowRoot);

    if (depth >= maxDepth) return;
    shadowHostCache.forEach((host) => {
      if (
        host &&
        host.isConnected &&
        host.shadowRoot &&
        !isOurHost(host) &&
        shadowRoot.contains(host)
      ) {
        appendNestedShadowRoots(host.shadowRoot, outRoots, seen, depth + 1, maxDepth);
      }
    });
  }

  function collectSearchRoots(root, maxDepth = 4) {
    const roots = [];
    const seen = new Set();
    if (!root || typeof root.querySelectorAll !== "function") return roots;

    if (root === document) {
      if (!shadowCacheInitialized) {
        discoverShadowHostsInSubtree(document.body || document.documentElement, 5, 800);
        shadowCacheInitialized = true;
      }
      const topParents = [document.documentElement, document.body];
      for (let p = 0; p < topParents.length; p += 1) {
        const parent = topParents[p];
        if (!parent || !parent.children) continue;
        for (let i = 0; i < parent.children.length; i += 1) {
          const ch = parent.children[i];
          if (ch.shadowRoot && !isOurHost(ch)) {
            shadowHostCache.add(ch);
          }
        }
      }

      seen.add(document);
      roots.push(document);

      shadowHostCache.forEach((host) => {
        if (!host || !host.isConnected || !host.shadowRoot || isOurHost(host)) {
          shadowHostCache.delete(host);
          return;
        }
        appendNestedShadowRoots(host.shadowRoot, roots, seen, 1, maxDepth);
      });
      return roots;
    }

    seen.add(root);
    roots.push(root);

    shadowHostCache.forEach((host) => {
      if (!host || !host.isConnected || !host.shadowRoot || isOurHost(host)) {
        shadowHostCache.delete(host);
        return;
      }
      if (host === root || (typeof root.contains === "function" && root.contains(host))) {
        appendNestedShadowRoots(host.shadowRoot, roots, seen, 1, maxDepth);
      }
    });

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

  function getIframeTargetOrigin(iframe) {
    if (!iframe) return "*";
    try {
      const src = iframe.getAttribute && iframe.getAttribute("src");
      if (src) {
        const parsed = new URL(src, global.location ? global.location.href : undefined);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          return parsed.origin;
        }
      }
    } catch (_err) {}
    return "*";
  }

  function getOccludingElement(target, x, y) {
    if (!target || x < 0 || y < 0 || x > global.innerWidth || y > global.innerHeight) {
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

    const topEl = stack.find((el) => el && !isOurHost(el));
    if (!topEl) return null;
    if (topEl === target || target.contains(topEl) || topEl.contains(target)) {
      return null;
    }
    if (topEl.shadowRoot && topEl.shadowRoot.contains(target)) {
      return null;
    }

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

  function isElementOccludedAt(target, x, y) {
    if (x < 0 || y < 0 || x > global.innerWidth || y > global.innerHeight) {
      return true;
    }
    return Boolean(getOccludingElement(target, x, y));
  }

  NS.dom = {
    normalizeTokenText,
    hasCloseKeyword,
    hasModalKeyword,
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
  };
})(window);
