import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";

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
  const browserName = (process.env.BFX_BROWSER || "chromium").toLowerCase();
  const browser =
    browserName === "webkit"
      ? await webkit.launch({ headless: true })
      : await chromium.launch({ channel: "chromium", headless: true });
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
      const coldLimitMs = process.env.CI ? 100 : 20;
      const warmLimitMs = process.env.CI ? 15 : 8;
      assert(timings.coldCount === 1 && timings.warmCount === 1, "Expected 1 match in perf test");
      assert(
        timings.coldMs < coldLimitMs,
        `Cold scan too slow: ${timings.coldMs.toFixed(2)}ms (limit ${coldLimitMs}ms)`
      );
      assert(
        timings.warmMs < warmLimitMs,
        `Warm scan too slow: ${timings.warmMs.toFixed(2)}ms (limit ${warmLimitMs}ms)`
      );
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

  allPassed =
    (await runCase(
      "25. ChatGPT-style fixed top header with Tailwind arbitrary/variant classes produces 0 buttons",
      async () => {
        await page.click("#toggleChatgptHeaderBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#toggleChatgptHeaderBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons on ChatGPT header, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "26. GitHub Primer user menu account-switcher icon (octicon-arrow-switch) produces 0 buttons",
      async () => {
        await page.click("#toggleGithubMenuBtn");
        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.click("#toggleGithubMenuBtn");
        await page.waitForTimeout(150);
        assert(count === 0, `Expected 0 buttons on GitHub user menu, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "27. Overlay host stacks above max z-index (2147483647) OneTrust-style modal",
      async () => {
        await page.evaluate(() => {
          const sdk = document.createElement("div");
          sdk.id = "onetrust-pc-sdk";
          sdk.style.cssText =
            "position:fixed;z-index:2147483647;top:40px;left:460px;width:575px;height:500px;background:#ffffff;border:1px solid #ccc;";
          const dialog = document.createElement("div");
          dialog.setAttribute("role", "dialog");
          dialog.style.cssText = "width:100%;height:100%;position:relative;";
          const btn = document.createElement("button");
          btn.id = "close-pc-btn-handler";
          btn.className = "ot-close-icon";
          btn.type = "button";
          btn.textContent = "×";
          btn.style.cssText =
            "position:absolute;top:10px;right:10px;width:44px;height:44px;cursor:pointer;";
          btn.addEventListener("click", () => {
            sdk.dataset.closed = "true";
            sdk.style.display = "none";
          });
          dialog.appendChild(btn);
          sdk.appendChild(dialog);
          document.documentElement.appendChild(sdk);
        });

        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on max z-index modal, got ${count}`);

        const isLast = await page.evaluate(() => {
          const host = document.querySelector('[data-bfx-host="true"]');
          return Boolean(host && document.documentElement.lastElementChild === host);
        });
        assert(isLast, "Overlay host was not moved to the end of documentElement");

        await clickFirstBfxButton(page);
        await page.waitForTimeout(200);

        const closed = await page.evaluate(() => {
          const sdk = document.getElementById("onetrust-pc-sdk");
          const result = Boolean(sdk && sdk.dataset.closed === "true");
          if (sdk) sdk.remove();
          return result;
        });
        assert(closed, "Max z-index modal close button was not clicked");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "28. Close buttons with help/info/delete in class or SVG still get Big Fat X",
      async () => {
        await page.evaluate(() => {
          const modal = document.createElement("div");
          modal.id = "helpModalTest";
          modal.setAttribute("role", "dialog");
          modal.style.cssText =
            "position:fixed;z-index:1200;top:120px;left:420px;width:360px;height:220px;background:#fff;border:1px solid #ccc;";
          const btn = document.createElement("button");
          btn.id = "helpModalCloseBtn";
          btn.className = "help-modal__close";
          btn.type = "button";
          btn.style.cssText =
            "position:absolute;top:10px;right:10px;width:24px;height:24px;cursor:pointer;";
          btn.innerHTML =
            '<svg class="icon-info" width="16" height="16" viewBox="0 0 16 16"><path d="M3 3 L13 13 M13 3 L3 13"/></svg>';
          btn.addEventListener("click", () => {
            modal.dataset.closed = "true";
            modal.style.display = "none";
          });
          modal.appendChild(btn);
          document.body.appendChild(modal);
        });

        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on help/info modal, got ${count}`);

        await clickFirstBfxButton(page);
        await page.waitForTimeout(200);

        const closed = await page.evaluate(() => {
          const modal = document.getElementById("helpModalTest");
          const result = Boolean(modal && modal.dataset.closed === "true");
          if (modal) modal.remove();
          return result;
        });
        assert(closed, "Help/info modal close button was not clicked");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "29. Hide popup fallback toast unlocks body overflow:hidden scroll lock",
      async () => {
        await page.evaluate(() => {
          document.body.style.overflow = "hidden";
        });
        await page.click("#openUntrustedClickBtn");
        assert((await waitForButtonCount(page, 1)) === 1, "Expected 1 button on untrusted modal");

        await clickFirstBfxButton(page);
        await page.waitForTimeout(450);

        await page
          .locator('[data-bfx-host="true"] .bfx-toast-btn')
          .first()
          .click({ timeout: 3000 });
        await page.waitForTimeout(200);

        const state = await page.evaluate(() => {
          const modal = document.getElementById("untrustedClickBackdrop");
          const hidden = modal ? window.getComputedStyle(modal).display === "none" : false;
          const bodyOverflow = window.getComputedStyle(document.body).overflow;
          document.body.style.removeProperty("overflow");
          document.body.style.removeProperty("overflow-y");
          return { hidden, bodyOverflow };
        });
        assert(state.hidden, "Popup was not hidden after clicking Hide popup");
        assert(
          state.bodyOverflow !== "hidden",
          `Expected body scroll to unlock, got overflow=${state.bodyOverflow}`
        );
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "30. Dialog modal is prioritized over preceding fixed banner under tight scan budget",
      async () => {
        const foundCount = await page.evaluate(() => {
          const banner = document.createElement("div");
          banner.id = "onetrust-banner-sdk";
          banner.style.cssText =
            "position:fixed;bottom:0;left:0;right:0;height:200px;z-index:2147483645;background:#222;";
          banner.innerHTML = '<a href="#more">More</a>';

          const sdk = document.createElement("div");
          sdk.id = "onetrust-pc-sdk";
          sdk.style.cssText =
            "position:fixed;z-index:2147483647;top:40px;left:460px;width:575px;height:500px;background:#fff;";
          const dialog = document.createElement("div");
          dialog.setAttribute("role", "dialog");
          dialog.style.cssText = "width:100%;height:100%;position:relative;";
          const btn = document.createElement("button");
          btn.id = "close-pc-btn-handler";
          btn.className = "ot-close-icon";
          btn.type = "button";
          btn.textContent = "×";
          btn.style.cssText = "position:absolute;top:10px;right:10px;width:44px;height:44px;";
          dialog.appendChild(btn);
          sdk.appendChild(dialog);

          document.body.appendChild(banner);
          document.body.appendChild(sdk);

          const matches = window.BFXDetector.findCloseButtons(undefined, {
            budgetMs: 0.001,
            bypassCache: true
          });
          banner.remove();
          sdk.remove();
          return matches.length;
        });

        assert(foundCount === 1, `Expected 1 match under tight budget, got ${foundCount}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "31. OneTrust-style fade-out on outer wrapper does not trigger false click-failed toast",
      async () => {
        await page.evaluate(() => {
          const sdk = document.createElement("div");
          sdk.id = "onetrust-pc-fade-test";
          sdk.style.cssText =
            "position:fixed;z-index:2147483647;top:40px;left:460px;width:575px;height:500px;background:#fff;transition:opacity 0.35s ease;";
          const dialog = document.createElement("div");
          dialog.setAttribute("role", "dialog");
          dialog.style.cssText = "width:100%;height:100%;position:relative;";
          const btn = document.createElement("button");
          btn.id = "close-pc-fade-handler";
          btn.className = "ot-close-icon";
          btn.type = "button";
          btn.textContent = "×";
          btn.style.cssText = "position:absolute;top:10px;right:10px;width:44px;height:44px;";
          btn.addEventListener("click", () => {
            sdk.style.opacity = "0";
            setTimeout(() => {
              sdk.style.visibility = "hidden";
            }, 350);
          });
          dialog.appendChild(btn);
          sdk.appendChild(dialog);
          document.body.appendChild(sdk);
        });

        assert(
          (await waitForButtonCount(page, 1)) === 1,
          "Expected 1 button on OneTrust fade modal"
        );
        await clickFirstBfxButton(page);
        await page.waitForTimeout(50);
        assert(
          (await getVisibleButtonCount(page)) === 0,
          "Big Fat X button should hide immediately on click before fade-out finishes"
        );
        await page.waitForTimeout(800);

        const state = await page.evaluate(() => {
          const host = document.querySelector('[data-bfx-host="true"]');
          const toastOpen = Boolean(
            host && host.shadowRoot && host.shadowRoot.querySelector(".bfx-toast.is-open")
          );
          const sdk = document.getElementById("onetrust-pc-fade-test");
          if (sdk) sdk.remove();
          return { toastOpen };
        });

        assert(
          (await getVisibleButtonCount(page)) === 0,
          "Expected 0 buttons after fade-out close"
        );
        assert(!state.toastOpen, "False click-failed toast appeared during OneTrust fade-out");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "32. Galp-style mid-modal CSS + quantity stepper produces 0 buttons",
      async () => {
        await page.evaluate(() => {
          const style = document.createElement("style");
          style.id = "galp-test-style";
          style.textContent = `
            #galpTestModal .quantity {
              position: relative;
              width: 32px;
              height: 32px;
              cursor: pointer;
              border-radius: 50%;
              background: #f97316;
            }
            #galpTestModal .quantity::before,
            #galpTestModal .quantity::after {
              content: "";
              position: absolute;
              inset: 50% auto auto 50%;
              width: 14px;
              height: 2px;
              background: #fff;
              transform: translate(-50%, -50%);
            }
            #galpTestModal .quantity::after {
              transform: translate(-50%, -50%) rotate(90deg);
            }
          `;
          document.head.appendChild(style);

          const modal = document.createElement("div");
          modal.id = "galpTestModal";
          modal.setAttribute("role", "dialog");
          modal.style.cssText =
            "position:fixed;top:150px;left:120px;width:791px;height:344px;background:#fff;z-index:1000;";
          modal.innerHTML =
            '<div style="padding:90px 40px 0;display:flex;justify-content:flex-end;">' +
            '<div class="background-primary quantity shape-galp more OSInline" tabindex="0"></div>' +
            "</div>";
          document.body.appendChild(modal);
        });

        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.evaluate(() => {
          const m = document.getElementById("galpTestModal");
          const s = document.getElementById("galp-test-style");
          if (m) m.remove();
          if (s) s.remove();
        });
        assert(count === 0, `Expected 0 buttons on Galp quantity stepper, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "33. Galp-style chat popup keeps top-right button and skips nested footer send button",
      async () => {
        await page.evaluate(() => {
          const style = document.createElement("style");
          style.id = "galp-chat-style";
          style.textContent = `
            #qnimateTest .fa-chevron-down::before {
              content: "⌄";
              font-size: 14px;
            }
          `;
          document.head.appendChild(style);

          const chat = document.createElement("div");
          chat.id = "qnimateTest";
          chat.className = "popup-box chat-popup popup-box-on";
          chat.style.cssText =
            "position:fixed;right:20px;bottom:20px;width:350px;height:472px;z-index:5000;background:#fff;";
          chat.innerHTML = `
            <div style="height:50px;display:flex;justify-content:flex-end;align-items:center;padding:0 12px;">
              <button type="button" id="minimizeChatWidget" style="width:29px;height:31px;cursor:pointer;">
                <i class="fa fa-chevron-down" style="display:inline-block;width:15px;height:15px;"></i>
              </button>
            </div>
            <div class="popup-footer" style="position:absolute;left:0;right:0;bottom:0;height:53px;z-index:4000;display:flex;justify-content:flex-end;align-items:center;padding:0 12px;">
              <button type="button" id="visorBtnWidgetMessage" class="bg_none pull-right" style="width:38px;height:37px;cursor:pointer;">
                <svg id="Layer_1_send" width="28" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M2 12l19-9-4 18-6-7-9-2z"></path>
                </svg>
              </button>
            </div>
          `;
          document.body.appendChild(chat);
        });

        const count = await waitForButtonCount(page, 1);
        assert(count === 1, `Expected 1 button on Galp chat popup, got ${count}`);

        const matchedSendBtn = await page.evaluate(() => {
          const matches = window.BFXDetector.findCloseButtons(undefined, { bypassCache: true });
          const hitSend = matches.some(
            (m) =>
              m.target.id === "visorBtnWidgetMessage" ||
              m.target.id === "Layer_1_send" ||
              (m.container && m.container.classList.contains("popup-footer"))
          );
          const chat = document.getElementById("qnimateTest");
          const st = document.getElementById("galp-chat-style");
          if (chat) chat.remove();
          if (st) st.remove();
          return hitSend;
        });

        assert(!matchedSendBtn, "Footer send button should not be matched as a close button");
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "34. X.com-style sticky column top bar (Grok/search icon) produces 0 buttons",
      async () => {
        await page.evaluate(() => {
          const col = document.createElement("div");
          col.id = "xColTest";
          col.style.cssText = "position:absolute;top:0;left:350px;width:598px;height:600px;";
          col.innerHTML = `
            <div class="bg-primary sticky top-0 z-30" style="position:sticky;top:0;width:598px;height:53px;z-index:30;display:flex;justify-content:flex-end;align-items:center;padding:0 12px;">
              <button type="button" class="group x-button" style="width:36px;height:36px;cursor:pointer;">
                <span class="x-button-slot">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="9"></circle>
                    <path d="M9 15l6-6"></path>
                  </svg>
                </span>
              </button>
            </div>
          `;
          document.body.appendChild(col);
        });

        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.evaluate(() => {
          const el = document.getElementById("xColTest");
          if (el) el.remove();
        });
        assert(count === 0, `Expected 0 buttons on X.com sticky column header, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "35. Notion-style expanded tree-list toggle inside dialog produces 0 buttons",
      async () => {
        await page.evaluate(() => {
          const dialog = document.createElement("div");
          dialog.id = "notionMoveDialogTest";
          dialog.setAttribute("role", "dialog");
          dialog.style.cssText =
            "position:fixed;top:39px;left:534px;width:330px;height:453px;z-index:999;background:#202020;color:#fff;";
          dialog.innerHTML = `
            <div style="padding:12px;">
              <input type="text" placeholder="Move page to..." style="width:100%;height:32px;" />
              <div style="margin-top:60px;">
                <div role="treeitem" style="display:flex;align-items:center;width:300px;height:30px;">
                  <div role="button" tabindex="0" aria-label="Close" aria-expanded="true" style="width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">
                    <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
                      <path d="M3 4l3 3 3-3"></path>
                    </svg>
                  </div>
                  <span>Incident Postmortem</span>
                </div>
              </div>
            </div>
          `;
          document.body.appendChild(dialog);
        });

        await page.waitForTimeout(350);
        const count = await getVisibleButtonCount(page);
        await page.evaluate(() => {
          const el = document.getElementById("notionMoveDialogTest");
          if (el) el.remove();
        });
        assert(count === 0, `Expected 0 buttons on Notion tree-list toggle, got ${count}`);
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "36. Full-viewport interstitial (ExoClick-style inset img close) closes via Big Fat X",
      async () => {
        try {
          await page.evaluate(() => {
            document.body.style.overflow = "hidden";
            const overlay = document.createElement("div");
            overlay.id = "ad_3959997";
            overlay.className = "ex-over-top ex-opened";
            overlay.style.cssText =
              "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.7);";

            const closeSvg =
              "data:image/svg+xml," +
              encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="#fff" stroke-width="2"/></svg>'
              );
            const infoSvg =
              "data:image/svg+xml," +
              encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5" fill="#fff"/></svg>'
              );

            const closeBtn = document.createElement("div");
            closeBtn.className = "ex-over-btn";
            closeBtn.style.cssText =
              "position:absolute;top:23px;right:140px;width:24px;height:26px;cursor:pointer;";
            const closeImg = document.createElement("img");
            closeImg.src = closeSvg;
            closeImg.width = 24;
            closeImg.height = 24;
            closeBtn.appendChild(closeImg);
            closeBtn.addEventListener("click", () => {
              overlay.remove();
              document.body.style.overflow = "";
            });

            const infoBtn = document.createElement("div");
            infoBtn.className = "msg-info-button exo-info-button";
            infoBtn.style.cssText =
              "position:absolute;top:60px;left:148px;width:13px;height:13px;cursor:pointer;";
            const infoImg = document.createElement("img");
            infoImg.src = infoSvg;
            infoImg.width = 13;
            infoImg.height = 13;
            infoBtn.appendChild(infoImg);

            overlay.appendChild(closeBtn);
            overlay.appendChild(infoBtn);
            document.body.appendChild(overlay);
          });

          const count = await waitForButtonCount(page, 1);
          assert(count === 1, `Expected 1 button on ExoClick interstitial, got ${count}`);

          const matchedClose = await page.evaluate(() => {
            const matches = window.BFXDetector.findCloseButtons(undefined, { bypassCache: true });
            return (
              matches.length === 1 &&
              matches[0].target.classList.contains("ex-over-btn") &&
              !matches[0].target.classList.contains("exo-info-button")
            );
          });
          assert(matchedClose, "Expected detector to match .ex-over-btn and skip .exo-info-button");

          await clickFirstBfxButton(page);
          await page.waitForTimeout(250);
          const stillPresent = await page.locator("#ad_3959997").count();
          assert(stillPresent === 0, "ExoClick interstitial did not close on Big Fat X click");
        } finally {
          await page.evaluate(() => {
            const overlay = document.getElementById("ad_3959997");
            if (overlay) overlay.remove();
            document.body.style.overflow = "";
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "37. Top-layer popover overlay (AI Studio CDK style) stacks behind Big Fat X and closes",
      async () => {
        try {
          await page.evaluate(() => {
            const style = document.createElement("style");
            style.id = "cdkTopLayerStyle";
            style.textContent = "::backdrop { background: rgba(255, 0, 0, 0.5); }";
            document.head.appendChild(style);

            const container = document.createElement("div");
            container.id = "cdkOverlayContainer";
            container.className = "cdk-overlay-container";
            container.setAttribute("popover", "manual");
            container.style.cssText =
              "position:fixed;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:transparent;pointer-events:none;z-index:1000;";

            const pane = document.createElement("div");
            pane.id = "cdk-overlay-16";
            pane.className = "cdk-overlay-pane";
            pane.style.cssText =
              "position:absolute;left:8px;top:339px;width:295px;height:382px;z-index:1000;background:#1e1e1e;pointer-events:auto;";

            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.setAttribute("aria-label", "Close");
            closeBtn.style.cssText =
              "position:absolute;top:12px;right:12px;width:32px;height:32px;cursor:pointer;";
            const icon = document.createElement("span");
            icon.textContent = "×";
            closeBtn.appendChild(icon);
            closeBtn.addEventListener("click", () => {
              container.remove();
            });

            pane.appendChild(closeBtn);
            container.appendChild(pane);
            document.body.appendChild(container);
            container.showPopover();
          });

          const count = await waitForButtonCount(page, 1);
          assert(count === 1, `Expected 1 button on top-layer CDK overlay, got ${count}`);

          const stacking = await page.evaluate(() => {
            const host = document.querySelector('[data-bfx-host="true"]');
            const btn = host && host.shadowRoot && host.shadowRoot.querySelector(".bfx-btn");
            if (!host || !btn) return { ok: false };
            const r = btn.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            return {
              ok: document.elementFromPoint(cx, cy) === host && host.matches(":popover-open"),
              inTopLayer: host.matches(":popover-open"),
              topTag: document.elementFromPoint(cx, cy)?.tagName || ""
            };
          });
          assert(
            stacking.ok,
            `Expected BFX host to stack above top-layer CDK overlay (inTopLayer=${stacking.inTopLayer}, topTag=${stacking.topTag})`
          );

          await clickFirstBfxButton(page);
          await page.waitForTimeout(250);
          const remaining = await page.locator("#cdkOverlayContainer").count();
          assert(remaining === 0, "Top-layer CDK overlay did not close on Big Fat X click");
        } finally {
          await page.evaluate(() => {
            const container = document.getElementById("cdkOverlayContainer");
            if (container) container.remove();
            const style = document.getElementById("cdkTopLayerStyle");
            if (style) style.remove();
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "38. Full-screen Substack-style welcome interstitial keeps top-right X and does not unwrap to <p>",
      async () => {
        try {
          await page.evaluate(() => {
            document.body.style.overflow = "hidden";
            const overlay = document.createElement("div");
            overlay.id = "substackWelcomeTest";
            overlay.style.cssText =
              "position:fixed;inset:0;z-index:2000;background:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;";

            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = "pencraft closeButton-test";
            closeBtn.setAttribute("aria-label", "Close");
            closeBtn.style.cssText =
              "position:absolute;top:20px;right:20px;width:32px;height:32px;cursor:pointer;";
            closeBtn.innerHTML =
              '<svg class="lucide lucide-x" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6L6 18"/></svg>';
            closeBtn.addEventListener("click", () => {
              overlay.remove();
              document.body.style.overflow = "";
            });

            const tagline = document.createElement("p");
            tagline.className = "publication-tagline with-cover verbose";
            tagline.style.cssText = "width:384px;height:69px;margin:12px 0;text-align:center;";
            tagline.textContent =
              "ML Engineer writing about GenAI | Open Sourcerer (BERTopic, PolyFuzz, KeyBERT)";

            const form = document.createElement("form");
            form.style.cssText = "width:384px;height:64px;display:flex;gap:8px;";
            form.innerHTML =
              '<input type="email" placeholder="Type your email..." style="flex:1;" /><button type="submit">Subscribe</button>';

            const noThanksBtn = document.createElement("button");
            noThanksBtn.type = "button";
            noThanksBtn.textContent = "No thanks ›";

            overlay.appendChild(closeBtn);
            overlay.appendChild(tagline);
            overlay.appendChild(form);
            overlay.appendChild(noThanksBtn);
            document.body.appendChild(overlay);
          });

          const count = await waitForButtonCount(page, 1);
          assert(count === 1, `Expected 1 button on Substack interstitial, got ${count}`);

          const matched = await page.evaluate(() => {
            const matches = window.BFXDetector.findCloseButtons(undefined, { bypassCache: true });
            return (
              matches.length === 1 &&
              matches[0].target.classList.contains("closeButton-test") &&
              matches[0].container.id === "substackWelcomeTest"
            );
          });
          assert(
            matched,
            "Expected detector to keep #substackWelcomeTest as container and match .closeButton-test"
          );

          await clickFirstBfxButton(page);
          await page.waitForTimeout(250);
          const remaining = await page.locator("#substackWelcomeTest").count();
          assert(remaining === 0, "Substack interstitial did not close on Big Fat X click");
        } finally {
          await page.evaluate(() => {
            const overlay = document.getElementById("substackWelcomeTest");
            if (overlay) overlay.remove();
            document.body.style.overflow = "";
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "39. Google Workspace app launcher (ogs.google.com) edit pencil button produces 0 buttons",
      async () => {
        try {
          await page.evaluate(() => {
            const launcher = document.createElement("div");
            launcher.id = "ogsLauncherTest";
            launcher.style.cssText =
              "position:fixed;top:54px;right:18px;width:370px;height:570px;z-index:2000;background:#fff;border-radius:16px;";
            launcher.innerHTML = `
              <div style="position:relative;padding:16px;">
                <span style="font-weight:600;">Your favorites</span>
                <button type="button" class="XOaCHd" aria-label="Edit" style="position:absolute;top:12px;right:16px;width:56px;height:40px;cursor:pointer;">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z"></path>
                  </svg>
                </button>
              </div>
            `;
            document.body.appendChild(launcher);
          });

          await page.waitForTimeout(350);
          const count = await getVisibleButtonCount(page);
          assert(count === 0, `Expected 0 buttons on ogs.google.com edit button, got ${count}`);
        } finally {
          await page.evaluate(() => {
            const el = document.getElementById("ogsLauncherTest");
            if (el) el.remove();
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "40. Occluded higher-scoring close wrapper falls back to visible sibling X",
      async () => {
        try {
          await page.evaluate(() => {
            const player = document.createElement("div");
            player.id = "hrFloatingPlayerTest";
            player.style.cssText =
              "position:fixed;right:10px;bottom:10px;width:400px;height:261px;z-index:5000009;background:#000;";
            player.innerHTML = `
              <div style="position:relative;width:100%;height:36px;background:#fff;">
                <span>Video title</span>
                <div class="floating-close-button-wrapper" style="position:absolute;top:-4px;right:-6px;width:40px;height:40px;z-index:1;">
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <line x1="6" y1="6" x2="18" y2="18" stroke="#000" stroke-width="2"></line>
                    <line x1="18" y1="6" x2="6" y2="18" stroke="#000" stroke-width="2"></line>
                  </svg>
                </div>
                <span id="hrTopCloseSpan" tabindex="0" style="position:absolute;top:0;right:0;width:36px;height:36px;z-index:2;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;">×</span>
              </div>
            `;
            document.body.appendChild(player);
            document.getElementById("hrTopCloseSpan").addEventListener("click", () => {
              player.remove();
            });
          });

          const count = await waitForButtonCount(page, 1);
          assert(count === 1, `Expected 1 visible button after occlusion fallback, got ${count}`);

          const targetId = await page.evaluate(() => {
            const matches = window.BFXDetector.findCloseButtons(undefined, { bypassCache: true });
            return matches.length > 0 && matches[0].target ? matches[0].target.id : "";
          });
          assert(
            targetId === "hrTopCloseSpan",
            `Expected fallback target hrTopCloseSpan, got "${targetId}"`
          );

          await clickFirstBfxButton(page);
          await page.waitForTimeout(250);
          const remaining = await page.locator("#hrFloatingPlayerTest").count();
          assert(remaining === 0, "Floating player did not close on Big Fat X click");
        } finally {
          await page.evaluate(() => {
            const el = document.getElementById("hrFloatingPlayerTest");
            if (el) el.remove();
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "41. Deeply nested Piano paywall (tp-container-inner) is discovered as overlay iframe",
      async () => {
        try {
          const result = await page.evaluate(() => {
            const parent = document.createElement("div");
            parent.id = "hrDeepArticleRoot";
            let cur = parent;
            // Nest 7 levels deep so collectShallowElements (depth=5) cannot reach it
            for (let i = 0; i < 7; i += 1) {
              const next = document.createElement("div");
              cur.appendChild(next);
              cur = next;
            }

            const paywall = document.createElement("div");
            paywall.id = "piano-paywall";
            paywall.style.position = "static";

            const inner = document.createElement("div");
            inner.className = "tp-container-inner";
            inner.style.cssText =
              "position: fixed; top: 100px; left: 200px; z-index: 1000; height: 377px; width: 776px;";

            const iframe = document.createElement("iframe");
            iframe.id = "offer_piano_test";
            iframe.style.cssText = "border: 0px; width: 776px; height: 377px;";
            inner.appendChild(iframe);
            paywall.appendChild(inner);
            cur.appendChild(paywall);
            document.body.appendChild(parent);

            const overlayIframes = window.BFXDetector.getOverlayIframes();
            const diag = window.BFXDetector.getDiagnostics();
            return {
              hasIframe: overlayIframes.some((f) => f && f.id === "offer_piano_test"),
              hasContainer: diag.containers.some(
                (c) => c.cls && c.cls.includes("tp-container-inner")
              )
            };
          });

          assert(
            result.hasContainer,
            "Expected deeply nested .tp-container-inner to appear in diagnostics containers"
          );
          assert(
            result.hasIframe,
            "Expected #offer_piano_test iframe to be returned by getOverlayIframes()"
          );
        } finally {
          await page.evaluate(() => {
            const el = document.getElementById("hrDeepArticleRoot");
            if (el) el.remove();
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "42. Google Vids color picker swatch (role=gridcell + checkmark bg-image) produces 0 buttons",
      async () => {
        try {
          await page.evaluate(() => {
            const style = document.createElement("style");
            style.id = "gVidsColorPickerStyle";
            style.textContent = `
              #gVidsColorPicker .swatch {
                display: inline-block;
                width: 20px;
                height: 20px;
                border-radius: 50%;
                cursor: pointer;
                position: relative;
              }
              #gVidsColorPicker .swatch-selected-check::before {
                content: "✓";
                position: absolute;
                inset: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
              }
              #gVidsColorPicker .swatch-selected-pua::before {
                content: "\\e5ca";
                position: absolute;
                inset: 0;
                display: flex;
                align-items: center;
                justify-content: center;
              }
            `;
            document.head.appendChild(style);

            const picker = document.createElement("div");
            picker.id = "gVidsColorPicker";
            picker.className = "goog-menu docs-material docs-colormenuitems";
            picker.setAttribute("role", "menu");
            picker.style.cssText =
              "position:absolute;top:100px;left:572px;width:243px;height:356px;z-index:1003;background:#fff;box-shadow:0 4px 16px rgba(0,0,0,0.2);padding:12px;box-sizing:border-box;";
            picker.innerHTML = `
              <div style="display:flex;gap:16px;height:32px;align-items:center;border-bottom:1px solid #ddd;">
                <span>Solid</span><span>Gradient</span>
              </div>
              <div style="font-size:11px;margin:10px 0 6px;">DEFAULT STYLES</div>
              <table class="docs-material-colorpalette-table" role="grid" cellspacing="0" cellpadding="0">
                <tbody class="docs-material-colorpalette-body">
                  <tr class="docs-material-colorpalette-row" role="row">
                    <td class="docs-material-colorpalette-cell" role="gridcell" aria-label="Theme Color black">
                      <div class="swatch" style="background-color:#000;"></div>
                    </td>
                    <td class="docs-material-colorpalette-cell docs-material-colorpalette-cell-selected" id="docs-material-colorpalette-cell-33" role="gridcell" aria-selected="true" aria-label="Theme Color white">
                      <div class="docs-material-colorpalette-colorswatch docs-material-colorpalette-colorswatch-border swatch" title="Theme Color white" style="background-color:rgb(255,255,255);background-image:url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiIgdmlld0JveD0iMCAwIDQ4IDQ4Ij48cGF0aCBmaWxsPSJub25lIiBkPSJNMSAwaDQ4djQ4SDF6Ii8+PHBhdGggZD0iTTE5IDMyLjM0IDEwLjY2IDI0bC0yLjgzIDIuODNMMTkgMzhsMjQtMjQtMi44My0yLjgzeiIvPjwvc3ZnPg==');"></div>
                    </td>
                    <td class="docs-material-colorpalette-cell" role="gridcell" aria-selected="false" aria-label="Theme Color gray">
                      <div class="swatch swatch-selected-check" style="background:#999;"></div>
                    </td>
                    <td class="docs-material-colorpalette-cell" id="docs-material-colorpalette-cell-37" role="gridcell" aria-selected="false" aria-label="Theme Color #ffab40, close to dark yellow 1">
                      <div class="docs-material-colorpalette-colorswatch swatch" title="Theme Color #ffab40, close to dark yellow 1" style="background-color:rgb(255,171,64);"></div>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div style="margin-top:8px;display:flex;gap:8px;">
                <div class="swatch swatch-selected-pua" tabindex="0" aria-label="Custom" style="background:#fff;border:1px solid #ccc;"></div>
              </div>
            `;
            document.body.appendChild(picker);
          });

          await page.waitForTimeout(350);
          const count = await getVisibleButtonCount(page);
          assert(count === 0, `Expected 0 buttons on Google Vids color picker, got ${count}`);
        } finally {
          await page.evaluate(() => {
            const el = document.getElementById("gVidsColorPicker");
            if (el) el.remove();
            const st = document.getElementById("gVidsColorPickerStyle");
            if (st) st.remove();
          });
        }
      }
    )) && allPassed;

  allPassed =
    (await runCase(
      "43. Google Drive PDF viewer Ask Gemini & Hide file header buttons produce 0 buttons",
      async () => {
        try {
          await page.evaluate(() => {
            document.body.style.overflow = "hidden";
            const viewer = document.createElement("div");
            viewer.id = "gDrivePdfViewerTest";
            viewer.className = "ndfHFb-c4YZDc-uoC0bf";
            viewer.style.cssText =
              "position:fixed;inset:0;width:100vw;height:100vh;z-index:100;background:#1a1a1a;";
            viewer.innerHTML = `
              <div style="position:absolute;top:64px;right:12px;display:flex;align-items:center;">
                <button type="button" aria-label="Hide file header" aria-pressed="false" style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;border:0;">
                  <span aria-hidden="true" class="material-icons-extended VYBDae-Bz112c-kBDsod-Rtc0Jf" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;">
                    <svg class="Q6yead QJZfhe mig17c" width="24" height="24" viewBox="0 -960 960 960" fill="#fff">
                      <path d="M480-528 296-344l-56-56 240-240 240 240-56 56-184-184Z"></path>
                    </svg>
                  </span>
                </button>
              </div>
              <div style="position:absolute;top:16px;right:100px;">
                <button type="button" aria-label="Ask Gemini" style="width:32px;height:32px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;border:0;">
                  <span aria-hidden="true" class="VYBDae-Bz112c-kBDsod-Rtc0Jf" style="width:22px;height:22px;display:inline-flex;">
                    <svg width="22" height="22" viewBox="0 -960 960 960" fill="#4285f4">
                      <path d="M480-80q-6,0-11-4t-7-10q-17-67-51-126T328-328T220-411T94-462q-6-2-10-7t-4-11t4-11t10-7q67-17 126-51t108-83t83-108t51-126q2-6 7-10t11-4t10.5,4t6.5,10q18,67 52,126t83,108t108,83t126,51q6,2 10,7t4,11t-4,11t-10,7q-67,17-126,51T632-328T549-220T498-94q-2,6-7,10t-11,4Z"></path>
                    </svg>
                  </span>
                </button>
              </div>
              <div style="position:absolute;top:120px;right:12px;">
                <button type="button" aria-label="More actions" aria-haspopup="menu" aria-expanded="false" style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;cursor:pointer;background:transparent;border:0;">
                  <span class="material-icons-extended" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff">
                      <circle cx="12" cy="5" r="2"></circle>
                      <circle cx="12" cy="12" r="2"></circle>
                      <circle cx="12" cy="19" r="2"></circle>
                    </svg>
                  </span>
                </button>
              </div>
            `;
            document.body.appendChild(viewer);
          });

          await page.waitForTimeout(350);
          const count = await getVisibleButtonCount(page);
          assert(
            count === 0,
            `Expected 0 buttons on Google Drive PDF viewer toolbar, got ${count}`
          );
        } finally {
          await page.evaluate(() => {
            const el = document.getElementById("gDrivePdfViewerTest");
            if (el) el.remove();
            document.body.style.overflow = "";
          });
        }
      }
    )) && allPassed;

  await browser.close();
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
