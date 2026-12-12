# Big Fat X

![Big Fat X — Size Comparison](docs/hero-size-comparison.jpg)

Tired of hunting for microscopic, low-contrast `×` buttons hidden in the corners of newsletter popups, promo banners, and cookie overlays?

**Big Fat X** finds the real close button on a popup and renders a crisp, high-contrast branded button right on top of it. Clicking it triggers the website's own close action — so layouts don't break, scrollbars don't freeze, and dismissed popups stay dismissed.

## Key Features

- **Always-Familiar Exit:** Every popup gets the same recognizable button (*Loupe*, *Keycap*, or *Frame*) in your chosen color palette.
- **Esc Key Support:** Press `Esc` to close the topmost popup, even on sites that block keyboard closing or render banners inside an `<iframe>`.
- **Customizable:** 4 presets (*Balanced*, *Large*, *High Contrast*, *Frame*), size slider (`32–64 px`), 4 high-contrast palettes, and an optional appear pulse.
- **Full Control:** Right-click any Big Fat X button to hide it or disable the extension for the current site.
- **Privacy First:** 100% local DOM detection. Zero background telemetry — issue reports are only opened when you explicitly click *"Report an issue"*.

## Quick Install (Developer Mode)

1. Clone or download this repository.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `extension/` folder.

## Build Store Packages (Chrome / Edge / Firefox)

Generate clean ZIP archives in `dist/`:

```bash
node tools/pack.mjs
```

- `dist/big-fat-x-chrome-edge-v0.2.0.zip` — for Chrome Web Store & Microsoft Edge Add-ons
- `dist/big-fat-x-firefox-v0.2.0.zip` — for Firefox Add-ons (AMO), with `browser_specific_settings.gecko`

## Interactive Test Bench

Open `playground/index.html` in any browser to test 5 real-world popup traps (tiny grey `×`, bright gradient, SVG cookie bar, delayed popup, obfuscated CSS `::before`/`::after` anti-adblock modal) plus 2 false-positive traps (sticky header, search clear `×`).

## Privacy & License

- [Privacy Policy](PRIVACY.md)
- [MIT License](LICENSE)
