# Big Fat X — Project Guidelines

## Architecture (Zero-Build)
- Keep `extension/` as plain ES2022 scripts (`sourceType: "script"`, no `esbuild`, bundler, or minification).
- The detector lives in `extension/content/detector/` split into 5 ordered modules sharing `window.__BFX_DETECTOR_INTERNAL__` and exporting `window.BFXDetector`:
  1. `constants.js`
  2. `dom.js`
  3. `containers.js`
  4. `signals.js`
  5. `scoring.js`
- Whenever detector modules are added, renamed, or reordered, update the exact script list in both `extension/manifest.json` and `playground/index.html`.

## Runtime Invariants
- **Backdrop unwrapping:** `containers.js` unwraps full-screen backdrops to the inner modal card (`item.container`). Any feature that hides a popup must also walk up and hide wrapping full-screen backdrop ancestors.
- **Performance:** Never reintroduce full-document `querySelectorAll("*")` per scan. Run string/keyword checks before `getComputedStyle()` or `getBoundingClientRect()` in broad loops, and preserve `MutationObserver` filtering and the 8 ms scan budget.

## Localization
- Add any new UI or toast message keys in all three places:
  - `extension/_locales/en/messages.json`
  - `extension/_locales/ru/messages.json`
  - `extension/shared/i18n.js` (`FALLBACK.en` and `FALLBACK.ru`)

## Verification
- After code changes, run:
  - `npm run lint`
  - `npm test`
  - `npm run pack`
