import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLAYGROUND_URL = `file://${path.resolve(__dirname, "../playground/index.html")}`;

async function getVisibleButtonCount(page) {
  return page.evaluate(() => {
    const host = document.querySelector('[data-bfx-host="true"]');
    if (!host || !host.shadowRoot) return 0;
    let count = 0;
    host.shadowRoot.querySelectorAll(".bfx-btn").forEach((el) => {
      const st = window.getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (st.display !== "none" && st.visibility !== "hidden" && r.width > 0 && r.height > 0) {
        count += 1;
      }
    });
    return count;
  });
}

async function waitForButtonCount(page, expected, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs;
  let count = await getVisibleButtonCount(page);
  while (count !== expected && Date.now() < deadline) {
    await page.waitForTimeout(50);
    count = await getVisibleButtonCount(page);
  }
  return count;
}

async function clickFirstBfxButton(page) {
  await page.locator('[data-bfx-host="true"] .bfx-btn').first().click({ timeout: 3000 });
}

async function runCase(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    return true;
  } catch (err) {
    console.error(`FAIL: ${name} -> ${err && err.message ? err.message : err}`);
    return false;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const browser = await chromium.launch({ channel: "chromium", headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await page.goto(PLAYGROUND_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(450);

  let allPassed = true;

  allPassed =
    (await runCase("1. Newsletter modal closes via Big Fat X", async () => {
      assert((await waitForButtonCount(page, 1)) === 1, "Expected 1 button on newsletter modal");
      await clickFirstBfxButton(page);
      await page.waitForTimeout(250);
      const hidden = await page
        .locator("#newsletterBackdrop")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(hidden, "Newsletter modal did not close");
    })) && allPassed;

  allPassed =
    (await runCase("2. Promo popup closes via Big Fat X", async () => {
      const hiddenBefore = await page
        .locator("#promoPopup")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(!hiddenBefore, "Promo popup should be visible");
      await clickFirstBfxButton(page);
      await page.waitForTimeout(250);
      const hiddenAfter = await page
        .locator("#promoPopup")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(hiddenAfter, "Promo popup did not close");
    })) && allPassed;

  allPassed =
    (await runCase("3. Slim cookie banner closes via Big Fat X", async () => {
      assert((await waitForButtonCount(page, 1)) === 1, "Expected 1 button on cookie banner");
      await clickFirstBfxButton(page);
      await page.waitForTimeout(250);
      const hidden = await page
        .locator("#cookieBanner")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(hidden, "Cookie banner did not close");
    })) && allPassed;

  allPassed =
    (await runCase("4. Sticky header & search clear X produce 0 false positives", async () => {
      await page.waitForTimeout(350);
      const count = await getVisibleButtonCount(page);
      assert(count === 0, `Expected 0 buttons, got ${count}`);
    })) && allPassed;

  allPassed =
    (await runCase(
      "5. Baeldung anti-adblock highlights ::before/::after X & skips CTA SVG",
      async () => {
        await page.click("#openAdblockBtn");
        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on anti-adblock, got ${count}`);
        await clickFirstBfxButton(page);
        await page.waitForTimeout(250);
        const hidden = await page
          .locator("#adblockBackdrop")
          .evaluate((el) => el.classList.contains("is-hidden"));
        assert(hidden, "Anti-adblock modal did not close (may have clicked wrong target)");
      }
    )) && allPassed;

  allPassed =
    (await runCase("6. Animal-ID <a class='b'> promo ribbon closes via Big Fat X", async () => {
      await page.click("#openRibbonBtn");
      const count = await waitForButtonCount(page, 1);
      assert(count === 1, `Expected 1 button on promo ribbon, got ${count}`);
      await clickFirstBfxButton(page);
      await page.waitForTimeout(250);
      const hidden = await page
        .locator("#ribbonBanner")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(hidden, "Promo ribbon did not close");
    })) && allPassed;

  allPassed =
    (await runCase(
      "7. Magnific #1 (ESC <span>Close</span> legend) produces 0 buttons",
      async () => {
        await page.click("#openRadixBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#closeRadixManualBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase("8. Magnific #2 (fixed dropdown leading SVG) produces 0 buttons", async () => {
      await page.click("#openDropdownBtn");
      await page.waitForTimeout(350);
      const count = await getVisibleButtonCount(page);
      await page.click("#closeDropdownManualBtn");
      await page.waitForTimeout(150);
      assert(count === 0, `Expected 0 buttons, got ${count}`);
    })) && allPassed;

  allPassed =
    (await runCase("9. RussianFood consent bullets (fc-stack-icon) produce 0 buttons", async () => {
      await page.click("#openConsentBtn");
      await page.waitForTimeout(350);
      const count = await getVisibleButtonCount(page);
      await page.click("#closeConsentManualBtn");
      await page.waitForTimeout(150);
      assert(count === 0, `Expected 0 buttons, got ${count}`);
    })) && allPassed;

  allPassed =
    (await runCase("10. Scan budget stays reasonable on 1500-node synthetic SPA", async () => {
      const timings = await page.evaluate(() => {
        const container = document.createElement("div");
        container.id = "perf-dummy-spa";
        for (let i = 0; i < 300; i += 1) {
          const card = document.createElement("div");
          card.className = "spa-card";
          card.innerHTML =
            '<span class="label">Item</span><a href="#item">Link</a><button type="button">Action</button><i>•</i>';
          container.appendChild(card);
        }
        document.body.appendChild(container);
        document.getElementById("openNewsletterBtn").click();

        window.BFXDetector.invalidateCache();
        const t0 = performance.now();
        const coldMatches = window.BFXDetector.findCloseButtons();
        const coldMs = performance.now() - t0;

        const t1 = performance.now();
        const warmMatches = window.BFXDetector.findCloseButtons();
        const warmMs = performance.now() - t1;

        document.getElementById("closeNewsletterBtn").click();
        container.remove();
        return {
          coldMs,
          warmMs,
          coldCount: coldMatches.length,
          warmCount: warmMatches.length
        };
      });

      console.log(
        `  -> Scan timings (1500+ nodes): cold=${timings.coldMs.toFixed(2)}ms, warm=${timings.warmMs.toFixed(2)}ms`
      );
      assert(timings.coldCount === 1 && timings.warmCount === 1, "Expected 1 match in perf test");
      assert(timings.coldMs < 20, `Cold scan too slow: ${timings.coldMs.toFixed(2)}ms`);
      assert(timings.warmMs < 8, `Warm scan too slow: ${timings.warmMs.toFixed(2)}ms`);
    })) && allPassed;

  allPassed =
    (await runCase(
      "11. Tricky keywords (cross-sell, Cancel, social X link) produce 0 buttons",
      async () => {
        await page.click("#openTrickyKeywordsBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#closeTrickyKeywordsManualBtn");
        await page.waitForTimeout(200);
        assert(count === 0, `Expected 0 buttons, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase("12. German Schließen modal closes via Big Fat X", async () => {
      await page.click("#openGermanModalBtn");
      const count = await waitForButtonCount(page, 1);
      assert(count === 1, `Expected 1 button on German modal, got ${count}`);
      await clickFirstBfxButton(page);
      await page.waitForTimeout(250);
      const hidden = await page
        .locator("#germanModalBackdrop")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(hidden, "German modal did not close");
    })) && allPassed;

  allPassed =
    (await runCase("13. Standalone fixed chat launcher produces 0 buttons", async () => {
      await page.click("#toggleStandaloneChatBtn");
      await page.waitForTimeout(350);
      const count = await getVisibleButtonCount(page);
      await page.click("#toggleStandaloneChatBtn");
      await page.waitForTimeout(200);
      assert(count === 0, `Expected 0 buttons on chat launcher, got ${count}`);
    })) && allPassed;

  allPassed =
    (await runCase("14. Escape is ignored when <select> is focused, works after blur", async () => {
      await page.click("#openNewsletterBtn");
      assert((await waitForButtonCount(page, 1)) === 1, "Expected 1 button on newsletter modal");

      await page.focus("#testSelect");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(200);
      const stillOpen = await page
        .locator("#newsletterBackdrop")
        .evaluate((el) => !el.classList.contains("is-hidden"));
      assert(stillOpen, "Newsletter modal should NOT close while <select> is focused");

      await page.evaluate(() => document.getElementById("testSelect").blur());
      await page.keyboard.press("Escape");
      await page.waitForTimeout(250);
      const closedAfterBlur = await page
        .locator("#newsletterBackdrop")
        .evaluate((el) => el.classList.contains("is-hidden"));
      assert(closedAfterBlur, "Newsletter modal should close on Escape after blur");
    })) && allPassed;

  allPassed =
    (await runCase(
      "15. Untrusted click fallback toast hides popup when site ignores click",
      async () => {
        await page.click("#openUntrustedClickBtn");
        assert((await waitForButtonCount(page, 1)) === 1, "Expected 1 button on untrusted modal");

        await clickFirstBfxButton(page);
        await page.waitForTimeout(450);

        const toastOpen = await page.evaluate(() => {
          const host = document.querySelector('[data-bfx-host="true"]');
          return Boolean(
            host && host.shadowRoot && host.shadowRoot.querySelector(".bfx-toast.is-open")
          );
        });
        assert(toastOpen, "Fallback toast did not appear after ignored click");

        await page
          .locator('[data-bfx-host="true"] .bfx-toast-btn')
          .first()
          .click({ timeout: 3000 });
        await page.waitForTimeout(200);

        const hiddenDisplay = await page
          .locator("#untrustedClickBackdrop")
          .evaluate((el) => window.getComputedStyle(el).display === "none");
        assert(hiddenDisplay, "Popup was not hidden after clicking fallback toast button");
      }
    )) && allPassed;

  allPassed =
    (await runCase("16. BFXSettings.normalize() sanitizes corrupted settings", async () => {
      const res = await page.evaluate(() => {
        const n = window.BFXSettings.normalize;
        return {
          clampedHigh: n({ size: 999 }).size,
          clampedLow: n({ size: 5 }).size,
          badSize: n({ size: "bad" }).size,
          badPalette: n({ palette: "evil; background:red" }).palette,
          badShape: n({ shape: "triangle" }).shape,
          badPreset: n({ preset: 123 }).preset,
          customPreset: n({ preset: "custom" }).preset,
          booleans: n({
            enabled: "false",
            pulse: null,
            escEnabled: 0,
            showEscBadge: {}
          }),
          hosts: n({
            disabledHosts: [" example.com ", "", null, 42, "example.com"]
          }).disabledHosts
        };
      });

      assert(res.clampedHigh === 64, `Expected size 64, got ${res.clampedHigh}`);
      assert(res.clampedLow === 32, `Expected size 32, got ${res.clampedLow}`);
      assert(res.badSize === 42, `Expected default size 42, got ${res.badSize}`);
      assert(res.badPalette === "amber", `Expected amber, got ${res.badPalette}`);
      assert(res.badShape === "loupe", `Expected loupe, got ${res.badShape}`);
      assert(res.badPreset === "balance", `Expected balance, got ${res.badPreset}`);
      assert(res.customPreset === "custom", `Expected custom, got ${res.customPreset}`);
      assert(
        res.booleans.enabled === true &&
          res.booleans.pulse === true &&
          res.booleans.escEnabled === true &&
          res.booleans.showEscBadge === true,
        "Corrupted boolean flags did not fall back to defaults"
      );
      assert(
        res.hosts.length === 1 && res.hosts[0] === "example.com",
        `Unexpected disabledHosts: ${JSON.stringify(res.hosts)}`
      );
    })) && allPassed;

  allPassed =
    (await runCase(
      "17. Habr-style close-icon inside tall button & promo card closes via Big Fat X",
      async () => {
        await page.click("#openHabrBannerBtn");
        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on Habr banner, got ${count}`);
        await clickFirstBfxButton(page);
        await page.waitForTimeout(250);
        const hidden = await page
          .locator("#habrBannerContainer")
          .evaluate((el) => el.classList.contains("is-hidden"));
        assert(hidden, "Habr banner did not close");
      }
    )) && allPassed;

  allPassed =
    (await runCase("18. Settings modal footer [Закрыть] button produces 0 buttons", async () => {
      await page.click("#openSettingsModalBtn");
      await page.waitForTimeout(350);
      const count = await getVisibleButtonCount(page);
      await page.click("#closeSettingsManualBtn");
      await page.waitForTimeout(150);
      assert(count === 0, `Expected 0 buttons on settings modal, got ${count}`);
    })) && allPassed;

  allPassed =
    (await runCase(
      "19. Slide-in drawer (OneTrust-style) repositions Big Fat X to final close button position",
      async () => {
        await page.click("#openSlideDrawerBtn");
        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on slide drawer, got ${count}`);
        await page.waitForTimeout(550);

        const coords = await page.evaluate(() => {
          const host = document.querySelector('[data-bfx-host="true"]');
          const bfxBtn = host && host.shadowRoot && host.shadowRoot.querySelector(".bfx-btn");
          const targetBtn = document.getElementById("closeSlideDrawerBtn");
          if (!bfxBtn || !targetBtn) return null;
          const bRect = bfxBtn.getBoundingClientRect();
          const tRect = targetBtn.getBoundingClientRect();
          return {
            bfxCx: bRect.left + bRect.width / 2,
            bfxCy: bRect.top + bRect.height / 2,
            targetCx: tRect.left + tRect.width / 2,
            targetCy: tRect.top + tRect.height / 2
          };
        });

        assert(coords, "Could not read overlay or target coordinates");
        assert(
          Math.abs(coords.bfxCx - coords.targetCx) <= 10 &&
            Math.abs(coords.bfxCy - coords.targetCy) <= 10,
          `Big Fat X stayed misaligned after slide-in: bfx=(${coords.bfxCx.toFixed(1)}, ${coords.bfxCy.toFixed(1)}) vs target=(${coords.targetCx.toFixed(1)}, ${coords.targetCy.toFixed(1)})`
        );

        await clickFirstBfxButton(page);
        await page.waitForTimeout(250);
        const hidden = await page
          .locator("#slideDrawer")
          .evaluate((el) => el.classList.contains("is-hidden"));
        assert(hidden, "Slide drawer did not close");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "20. Fixed overlay iframe (Yandex ID style) detects close button inside iframe and closes",
      async () => {
        await page.click("#openIframePopupBtn");
        const frame = page.frames().find((f) => f.url().includes("iframe-popup.html"));
        assert(frame, "Could not find iframe-popup.html frame");

        const count = await waitForButtonCount(frame, 1, 2000);
        assert(count === 1, `Expected 1 button inside overlay iframe, got ${count}`);

        await frame.locator('[data-bfx-host="true"] .bfx-btn').first().click({ timeout: 3000 });
        await page.waitForTimeout(250);
        const hidden = await page
          .locator("#yandexIdIframe")
          .evaluate((el) => el.classList.contains("is-hidden"));
        assert(hidden, "Overlay iframe did not close");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "21. Amazon-style cart sidebar sprite icons (trash/add) produce 0 buttons",
      async () => {
        await page.click("#toggleAmazonCartBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#toggleAmazonCartBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons on Amazon cart sidebar, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "22. SeekingAlpha-style fixed left navigation sidebar (group/aside) produces 0 buttons",
      async () => {
        await page.click("#toggleLeftNavSidebarBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#toggleLeftNavSidebarBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons on left navigation sidebar, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "23. VC.ru-style sticky bar search icon (icon--search_enhanced) produces 0 buttons",
      async () => {
        await page.click("#toggleStickySearchBarBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#toggleStickySearchBarBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons on sticky search bar, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "24. Shadow DOM cookie banner (WPConsent-style) removes Big Fat X immediately on click",
      async () => {
        await page.click("#openShadowConsentBtn");
        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on Shadow DOM cookie banner, got ${count}`);

        await clickFirstBfxButton(page);
        await page.waitForTimeout(150);

        const afterCount = await getVisibleButtonCount(page);
        assert(
          afterCount === 0,
          `Expected 0 buttons after closing Shadow DOM banner, got ${afterCount}`
        );
        const hidden = await page.evaluate(() => {
          const host = document.getElementById("shadowConsentHost");
          const banner =
            host && host.shadowRoot && host.shadowRoot.querySelector(".wpconsent-banner");
          return Boolean(banner && banner.classList.contains("is-hidden"));
        });
        assert(hidden, "Shadow DOM cookie banner did not close");
      }
    )) && allPassed;

  await browser.close();
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
