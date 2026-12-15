#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { captureStateScript, generateReport, getRunMeta, RUNS_ROOT, EXT_DIR, slugify } = require('./harness.js');

const sitesFile = process.argv[2];
const runName = process.argv[3] || 'run';
if (!sitesFile) { console.error('Usage: node runner.js <sites.json> [runName]'); process.exit(1); }

const SITES = JSON.parse(fs.readFileSync(sitesFile, 'utf8'));

async function getDiagJson(page) {
  try {
    const cdp = await page.context().newCDPSession(page);
    const contexts = [];
    cdp.on('Runtime.executionContextCreated', (e) => contexts.push(e.context));
    await cdp.send('Runtime.enable');
    await new Promise(r => setTimeout(r, 600));

    for (const ctx of contexts) {
      try {
        const check = await cdp.send('Runtime.evaluate', { expression: 'typeof window.BFXDetector', contextId: ctx.id });
        if (check.result && check.result.value === 'object') {
          const res = await cdp.send('Runtime.evaluate', {
            expression: 'JSON.stringify(window.BFXDetector.getDiagnostics())',
            contextId: ctx.id, returnByValue: true
          });
          const val = res.result && res.result.value;
          await cdp.detach();
          if (val) return JSON.parse(val);
        }
      } catch(e) {}
    }

    const res2 = await cdp.send('Runtime.evaluate', {
      expression: 'JSON.stringify(window.BFXDetector ? window.BFXDetector.getDiagnostics() : null)',
      returnByValue: true
    });
    await cdp.detach();
    const val2 = res2.result && res2.result.value;
    if (val2 && val2 !== 'null') return JSON.parse(val2);

    return { error: 'no context with BFXDetector' };
  } catch(e) { return { error: e.message }; }
}

(async () => {
  const ts = new Date().toISOString().slice(0,16).replace(/[T:]/g, '-');
  const runDir = path.join(RUNS_ROOT, ts + '_' + slugify(runName));
  fs.mkdirSync(runDir, { recursive: true });

  const meta = getRunMeta(runName);
  meta.sitesCount = SITES.length;
  fs.writeFileSync(path.join(runDir, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log('📁 Run:', runDir);
  console.log('   ext v' + meta.extVersion + ', commit', meta.commit || '?', '| sites:', SITES.length);

  const context = await chromium.launchPersistentContext(require('path').join(__dirname, '..', '.pw-profile'), {
    headless: false, viewport: null,
    args: ['--disable-extensions-except=' + EXT_DIR, '--load-extension=' + EXT_DIR, '--no-first-run']
  });

  await new Promise(r => setTimeout(r, 2500));
  const page = context.pages()[0];

  // Warmup
  await page.goto('file:///Users/mecong/Documents/big-fat-x/playground/index.html', { waitUntil: 'domcontentloaded' });
  await new Promise(r => setTimeout(r, 3500));
  const warmup = await page.evaluate(() => !!document.querySelector('[data-bfx-host="true"]'));
  console.log('   Warmup:', warmup ? '✅ extension active' : '❌ NOT ACTIVE');
  if (!warmup) { await context.close(); process.exit(2); }

  const results = [];

  for (const site of SITES) {
    const slug = slugify(site.name);
    const siteDir = path.join(runDir, 'sites', slug);
    fs.mkdirSync(siteDir, { recursive: true });
    console.log('\n🌐 [' + (results.length+1)+'/'+SITES.length + '] ' + site.name + (site.expect ? ' — ' + site.expect : ''));

    const phases = [];
    try {
      await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 30000 });

      // Clear storage for deterministic consent
      try {
        await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch(e) {} });
        await context.clearCookies();
        await page.reload({ waitUntil: 'domcontentloaded' });
      } catch(e) {}

      // Phase 1: load + dwell
      await new Promise(r => setTimeout(r, site.waitMs || 3500));
      let state = await page.evaluate(captureStateScript);
      await page.screenshot({ path: path.join(siteDir, 'p1.png') });
      phases.push({ phase: 1, label: 'load', scrollY: state.scrollY, state });

      // Cookie dismiss v2
      let cookieDismissed = false;
      try {
        cookieDismissed = await page.evaluate(() => {
          function clickIfMatch(el) {
            if (!el || el.closest('[data-bfx-host]')) return null;
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return null;
            const text = (el.textContent||'').trim().toLowerCase();
            const aria = (el.getAttribute('aria-label')||'').toLowerCase();
            const title = (el.getAttribute('title')||'').toLowerCase();
            const cls = (typeof el.className==='string'?el.className:'').toLowerCase();
            const combined = text + ' ' + aria + ' ' + title;

            const REJECT_PATTERNS = [/^reject/i, /отклонить/, /decline/i, /no[\s,-]*thanks/i, /^only.necessary/i, /^manage/i, /настроить/i, /^more.options/i, /^reject.all/i, /refuse/i, /deny/i];
            const ACCEPT_PATTERNS = [/^accept/i, /^agree/i, /^consent/i, /принять/i, /согласен/i, /^allow.all/i, /^got.it/i, /^ok$/i, /^continue/i];
            function matchesAny(str, patterns) { return patterns.some(p => p.test(str)); }

            if (matchesAny(combined, REJECT_PATTERNS)) { el.click(); return 'reject:'+text.slice(0,25); }
            const isCross = /^[\s×✕✖╳x]+$/i.test(text) && text.length <= 4;
            const hasCloseAria = /close|dismiss/i.test(aria + ' ' + title);
            if (isCross || hasCloseAria) { el.click(); return 'close:'+text.slice(0,15); }
            if (matchesAny(combined, ACCEPT_PATTERNS)) { el.click(); return 'accept:'+text.slice(0,25); }
            return null;
          }

          // Strategy 1: Known CMP containers
          const CMP_SELECTORS = ['#onetrust-banner-sdk','#onetrust-pc-sdk','.ot-sdk-container','[class*="fides"]','[id*="fides"]','[class*="consent"]','[id*="consent"]','[id*="sp_message"]','[class*="sourcepoint"]','[class*="cookie-banner"]','[class*="cookieConsent"]','[class*="uc-main-dialog"]','[class*="ketch"]','.qc-cmp2-ui','[class*="cmpbox"]','[id*="cmpbox"]','[class*="gravitoCMP"]','[class*="sd-cmp"]','#cookiePrompt','#cookie-banner','#cookieBanner'];
          for (const sel of CMP_SELECTORS) {
            try {
              const container = document.querySelector(sel);
              if (!container) continue;
              const cr = container.getBoundingClientRect();
              if (cr.width < 80 || cr.height < 25) continue;
              const cs = getComputedStyle(container);
              if (cs.display === 'none' || parseFloat(cs.opacity) < 0.15) continue;
              for (const el of container.querySelectorAll('button, [role="button"], a')) {
                const result = clickIfMatch(el);
                if (result) return sel + '|' + result;
              }
            } catch(e) {}
          }

          // Strategy 2: "cookie" keyword scope
          for (const el of document.querySelectorAll('div, section, aside')) {
            try {
              if (el.closest('[data-bfx-host]')) continue;
              const tc = (el.textContent||'').slice(0,500);
              if (!/cookie|куки/i.test(tc)) continue;
              const rect = el.getBoundingClientRect();
              if (rect.width < 100 || rect.height < 30) continue;
              let inOv = false, chk = el;
              for (let d=0;d<8&&chk;d++){const cs=getComputedStyle(chk);if((cs.position==='fixed'||cs.position==='absolute')&&rect.width>100){inOv=true;break;}chk=chk.parentElement;}
              if (!inOv) continue;
              for (const btn of el.querySelectorAll('button, [role="button"], a')) { const r2=clickIfMatch(btn); if(r2) return 'cookie-scope|'+r2; }
            } catch(e) {}
          }

          // Strategy 3: Broad fallback
          for (const el of document.querySelectorAll('button, [role="button"], a')) {
            try {
              if (el.closest('[data-bfx-host]')) continue;
              const rect = el.getBoundingClientRect();
              if (!rect.width || !rect.height) continue;
              if (rect.top < -300 || rect.bottom > window.innerHeight + 300) continue;
              const r2 = clickIfMatch(el);
              if (r2) return 'broad|'+r2;
            } catch(e) {}
          }
          return false;
        });
      } catch(e) {}

      await new Promise(r => setTimeout(r, 1500));
      state = await page.evaluate(captureStateScript);
      await page.screenshot({ path: path.join(siteDir, 'p2.png') });
      phases.push({ phase: 2, label: cookieDismissed ? 'after-cookie-dismiss' : 'post-load', scrollY: state.scrollY, state, cookieDismissed });

      // Scroll down 3 screens
      for (let screen = 1; screen <= 3; screen++) {
        await page.evaluate(() => window.scrollBy(0, window.innerHeight));
        await new Promise(r => setTimeout(r, 2500));
        state = await page.evaluate(captureStateScript);
        await page.screenshot({ path: path.join(siteDir, 'p' + (2 + screen) + '.png') });
        phases.push({ phase: 2 + screen, label: 'scroll-screen-' + screen, scrollY: state.scrollY, state });
      }

      // Back to top
      await page.evaluate(() => window.scrollTo(0, 0));
      await new Promise(r => setTimeout(r, 3000));
      state = await page.evaluate(captureStateScript);
      await page.screenshot({ path: path.join(siteDir, 'p6.png') });
      phases.push({ phase: 6, label: 'back-to-top', scrollY: state.scrollY, state });

    } catch(err) {
      console.log('   💥 ERROR:', String(err && err.message || err).slice(0,100));
      phases.push({ phase: 'error', label: 'failed', error: String(err&&err.message||err).slice(0,200), state: null });
    }

    // Diagnostics + artifacts
    let diag = null;
    try { diag = await getDiagJson(page); } catch(e) {}
    if (diag && !diag.error) console.log('   📋 diag: matched=' + diag.matchedCount + ' containers=' + ((diag.containers||[]).length));
    fs.writeFileSync(path.join(siteDir, 'meta.json'), JSON.stringify({ ...site, slug }, null, 2));
    fs.writeFileSync(path.join(siteDir, 'state.json'), JSON.stringify({ phases }, null, 2));
    if (diag) fs.writeFileSync(path.join(siteDir, 'diag.json'), JSON.stringify(diag, null, 2));

    const bestVisible = Math.max(...phases.filter(p=>p.state).map(p => p.state.bfx.visibleCount || 0));
    console.log('   P1-P6 visible:', phases.map(p => p.state ? p.state.bfx.visibleCount : 'x').join('/'));
    results.push({ ...site, slug, phases });
  }

  // Summary + report
  const verdictOf = (r) => {
    const ps = r.phases.filter(p=>p.state);
    if (!ps.length) return '💥';
    const bv = Math.max(...ps.map(p => p.state.bfx.visibleCount || 0));
    const bt = Math.max(...ps.map(p => p.state.bfx.totalBtns || 0));
    if (bv > 0 && !r.expectFalsePositive) return r.expectNonClient ? '✅ hit*' : '✅ hit';
    if (bt > 0 && !r.expectFalsePositive) return '🔶 hidden';
    if (r.expectPopup && bt === 0) return r.expectNonClient ? '⚪ no-cross?' : '❌ miss';
    if (r.expectFalsePositive && bv > 0) return '🐛 false-positive!';
    return '⚪ clean';
  };

  const summary = { run: meta, totals: {}, sites: results.map(r => ({ name:r.name, url:r.url, slug:r.slug, expect:r.expect||'', verdict:verdictOf(r) })) };
  fs.writeFileSync(path.join(runDir, 'summary.json'), JSON.stringify(summary, null, 2));
  generateReport(runDir, meta, results);

  console.log('\n' + '═'.repeat(58));
  console.log('📊 RUN COMPLETE — ' + runName);
  for (const r of results) { const v=verdictOf(r); if(!v.startsWith('⚪')) console.log('   '+v.padEnd(16)+r.name); }
  console.log('\n📦 Open: ' + runDir + '/report.html');

  await context.close();
})().catch(e => { console.error('FATAL:', e.message || e); process.exit(1); });
