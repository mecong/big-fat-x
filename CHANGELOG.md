# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Added root `package.json`, ESLint, Prettier, `.editorconfig`, and GitHub Actions CI.
- Moved Playwright regression suite to `tests/regression.mjs` and expanded it to 29 cases (including synthetic 1500+ node SPA performance check, Shadow DOM, max z-index, `help`/`info` icon false-negative guard, and scroll-lock unlock).
- Optimized scan performance: smart `MutationObserver` filtering, `requestIdleCallback` scheduling, incremental Shadow DOM root cache, `WeakMap` container cache, narrower `OVERLAY_SELECTOR`, and an 8 ms scan time budget.
- Improved detector precision: word-boundary and camelCase/kebab-case matching in `CLOSE_KEYWORD_RE` / `MODAL_KEYWORD_RE` (removed noisy `cross`, `cancel`, `notify`, `push`; added German `schließen` and more locales), trimmed overly broad tokens from `NON_CLOSE_ICON_RE` with parent close-keyword precedence, restricted standalone `x`/`X` matching, hardened standalone fixed-button scoring, and centralized `CONFIG` thresholds.
- Improved `Escape` and click reliability: skip `Escape` interception in `<select>`, `combobox`, `listbox`, `menu`, and fullscreen mode; added `nonce`/`ts` and deduplicated `getIframeTargetOrigin` validation for iframe `postMessage`; added a fallback toast ("Hide popup" / "Report") that also unlocks `overflow: hidden` scroll locks on `html`/`body` when a site ignores synthetic `isTrusted: false` clicks.
- Added `npm run format:check` to GitHub Actions CI.
- Split `detector.js` into 5 focused modules (`constants`, `dom`, `containers`, `signals`, `scoring`) and replaced system `zip` in `tools/pack.mjs` with cross-platform `yazl`.
- Hardened boolean, preset, and hostname validation in `BFXSettings.normalize()`.

## [0.2.1] - 2026-12-22

- Fixed false positives on Google Vids (`docs.google.com`) color picker swatches (`role="gridcell"` + checkmark background image).
- Improved paywall iframe discovery and occlusion fallback for hidden/covered close buttons.
- Added Chrome Web Store assets (`store-assets/`, including localized `ru` screenshots).
- Regression suite expanded to 42 cases.

## [0.2.0]

- MV3 browser extension for Chrome, Edge, and Firefox (`manifest.json` + store packaging in `tools/pack.mjs`).
- Heuristic close-button detector (`extension/content/detector.js`) supporting modals, cookie banners, Shadow DOM, 0×0 dialog wrappers, backdrop unwrapping, and CSS `::before`/`::after` close icons, with false-positive exclusions for headers, search bars, account controls, and wide CTAs.
- Shadow DOM overlay (`extension/content/overlay.js`) with customizable size (32–64 px), shape (`keycap`, `loupe`, `frame`), color palettes, presets, pulse animation, and `Esc` shortcut (including iframe propagation).
- Per-site disable toggle, right-click context menu to hide a button or disable on host, and diagnostics export / issue reporting flow.
- English (`en`) and Russian (`ru`) localization.
