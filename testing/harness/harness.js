const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const EXT_DIR = require('path').join(__dirname, '..', '..' , 'extension');
const RUNS_ROOT = require('path').join(__dirname, '..', 'runs');

function getRunMeta(runName) {
  let gitInfo = {};
  try {
    const sha = execSync('git -C /Users/mecong/Documents/big-fat-x rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    const branch = execSync('git -C /Users/mecong/Documents/big-fat-x branch --show-current', { encoding: 'utf8' }).trim();
    gitInfo = { commit: sha, branch };
  } catch(e) {}

  let extVersion = '?';
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
    extVersion = manifest.version;
  } catch(e) {}

  return { runName, ...gitInfo, extVersion, startedAt: new Date().toISOString() };
}

function captureStateScript() {
  const host = document.querySelector('[data-bfx-host="true"]');
  let sr = null;
  try { sr = host && host.shadowRoot; } catch(e) {}

  const allBtns = sr ? Array.from(sr.querySelectorAll('.bfx-btn')) : [];
  const visibleBtns = allBtns.filter(b => getComputedStyle(b).display !== 'none');

  const containers = [];
  for (const child of document.body ? Array.from(document.body.children) : []) {
    if (child.hasAttribute && child.hasAttribute('data-bfx-host')) continue;
    try {
      const check = (el) => {
        const cs = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return cs.position === 'fixed' && rect.width > 120 && rect.height > 36
          && cs.display !== 'none' && parseFloat(cs.opacity) > 0.1;
      };
      if (check(child)) {
        containers.push({ tag: child.tagName, id: (child.id||'').slice(0,50),
          cls: (typeof child.className==='string'?child.className:'').split(' ').slice(0,3).join(' ').slice(0,60),
          z: parseInt(getComputedStyle(child).zIndex)||0,
          rect: { w: Math.round(child.getBoundingClientRect().width), h: Math.round(child.getBoundingClientRect().height) } });
      }
      for (const gc of child.children || []) {
        if (check(gc)) {
          containers.push({ tag: gc.tagName, id: (gc.id||'').slice(0,50),
            cls: (typeof gc.className==='string'?gc.className:'').split(' ').slice(0,3).join(' ').slice(0,60),
            z: parseInt(getComputedStyle(gc).zIndex)||0,
            rect: { w: Math.round(gc.getBoundingClientRect().width), h: Math.round(gc.getBoundingClientRect().height) } });
        }
      }
    } catch(e) {}
  }

  const seen = new Set();
  const uniqContainers = containers.filter(c => {
    const k = c.id + '_' + c.rect.w + 'x' + c.rect.h;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });

  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [aria-modal="true"]'))
    .filter(d => { try { const r=d.getBoundingClientRect(); return r.width>120 && r.height>36; } catch(e){ return false; } })
    .map(d => ({ tag: d.tagName, id: (d.id||'').slice(0,40), cls: (typeof d.className==='string'?d.className:'').split(' ').slice(0,2).join(' ').slice(0,50) }));

  const closeLike = [];
  for (const el of document.querySelectorAll('button, [role="button"], a, span')) {
    try {
      if (el.closest('[data-bfx-host]')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.width > 64 || rect.height > 64) continue;
      const text = (el.textContent||'').trim().toLowerCase();
      const aria = (el.getAttribute('aria-label')||'').toLowerCase();
      const title = (el.getAttribute('title')||'').toLowerCase();
      if ((/^[\s×✕✖╳x]+$/i.test(text) && text.length <= 4) || /close|dismiss|закрыть/.test(aria + ' ' + title)) {
        closeLike.push({ tag: el.tagName, id: (el.id||'').slice(0,30),
          text: (el.textContent||'').trim().slice(0,12), aria: aria.slice(0,35),
          rect: Math.round(rect.width)+'x'+Math.round(rect.height),
          pos: '('+Math.round(rect.left)+','+Math.round(rect.top)+')' });
      }
    } catch(e) {}
  }

  const iframes = Array.from(document.querySelectorAll('iframe')).map(f => {
    try {
      const r = f.getBoundingClientRect();
      return { src: (f.src||'').slice(0,90), w: Math.round(r.width), h: Math.round(r.height) };
    } catch(e) { return null; }
  }).filter(Boolean);

  const btnDetails = visibleBtns.map(btn => ({
    left: parseInt(btn.style.left)||0, top: parseInt(btn.style.top)||0,
    size: parseInt(btn.style.width)||42,
    shape: (btn.className.match(/--(\w+)/)||[])[1] || '?'
  }));

  return {
    capturedAt: Date.now(),
    scrollY: Math.round(window.scrollY || document.documentElement.scrollTop),
    viewport: { w: window.innerWidth, h: window.innerHeight },
    bfx: { hostFound: !!host, shadowAccessible: !!sr, totalBtns: allBtns.length, visibleCount: visibleBtns.length, hiddenCount: allBtns.filter(b => getComputedStyle(b).display === 'none').length, btnDetails },
    containers: uniqContainers.slice(0, 8),
    dialogs: dialogs.slice(0, 6),
    closeLikeElements: closeLike.slice(0, 15),
    iframes: iframes.slice(0, 8)
  };
}

function generateReport(runDir, meta, results) {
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

  const diagOf = (r) => {
    try {
      const d = JSON.parse(fs.readFileSync(path.join(runDir, 'sites', r.slug, 'diag.json'), 'utf8'));
      if (!d || !d.containers) return '';
      const parts = ['matched=' + (d.matchedCount||0)];
      for (const c of (d.containers||[]).slice(0,3)) {
        const tc = (c.topCandidates||[])[0];
        parts.push('<code>&lt;'+c.tag+'&gt;#'+((c.id||'').slice(0,20))+' m='+(c.matched?'Y':'n')+(tc?' top:'+tc.score:'')+'</code>');
      }
      return parts.join('<br>');
    } catch(e) { return '<em>no diag</em>'; }
  };

  const rows = results.map(r => {
    const dir = 'sites/' + r.slug;
    const phaseCols = r.phases.map((p, i) => {
      if (!p.state) return '<td class="c">💥</td><td></td>';
      const s = p.state.bfx;
      const icon = s.visibleCount > 0 ? '✅' : (s.totalBtns > 0 ? '🔶' : '⚪');
      return '<td class="c">'+icon+' '+s.visibleCount+'/'+s.totalBtns+'</td><td><img src="'+dir+'/p'+(i+1)+'.png" loading="lazy"></td>';
    }).join('');

    return '<tr>' +
      '<td><strong>'+r.name+'</strong><br><a href="'+r.url+'">'+(r.url||'').slice(0,45)+'</a></td>' +
      '<td class="expect">'+(r.expect||'')+(r.phases.some(p=>p.cookieDismissed)?'<br>🍪 cookie dismissed':'')+'<br><em>auto: '+verdictOf(r)+'</em></td>' +
      phaseCols +
      '<td>'+diagOf(r)+'</td>' +
      '<td class="grade" data-site="'+r.slug+'" contenteditable="true"></td>' +
    '</tr>';
  }).join('\n');

  const totals = { sites: results.length, hits: results.filter(r => verdictOf(r).includes('hit')).length };

  const maxP = Math.max(...results.map(r => r.phases.length));
  let hdr = '<table><tr><th>Site</th><th>Expectation</th>';
  for (let i=1;i<=maxP;i++) hdr += '<th>P'+i+'</th><th>Screenshot</th>';
  hdr += '<th>Diag (Copy JSON)</th><th>Visual grade ✏️</th></tr>';

  const html = '<!doctype html><html lang="ru"><head><meta charset="utf-8">' +
'<title>BFX Test Run — '+meta.runName+'</title><style>' +
'body{font-family:-apple-system,sans-serif;background:#0f172a;color:#e2e8f0;margin:24px}' +
'h1{font-size:20px}.totals{display:flex;gap:16px;margin:16px 0;flex-wrap:wrap}' +
'.tot{background:#1e293b;border-radius:8px;padding:10px 16px;font-size:14px}' +
'table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #334155;padding:8px;vertical-align:top;font-size:12.5px;text-align:left}' +
'td.c{white-space:nowrap;font-size:16px}img{width:220px;border-radius:6px;border:1px solid #334155;display:block;margin-bottom:4px;cursor:pointer}' +
'code{background:#1e293b;padding:1px 4px;border-radius:4px;font-size:11px;color:#94a3b8}.expect em{color:#f59e0b;font-style:normal}a{color:#60a5fa}' +
'td.grade{min-width:120px;background:#1e293b;border-radius:6px;font-size:12px;color:#94a3b8;outline:none}' +
'#lightbox{display:none;position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:99;cursor:zoom-out;align-items:center;justify-content:center}' +
'#lightbox img{width:auto;max-width:95vw;max-height:95vh;border-radius:8px}' +
'</style></head><body>' +
'<h1>🧪 Big Fat X — Test Run: '+meta.runName+'</h1>' +
'<p>ext v'+meta.extVersion+' · commit '+(meta.commit||'?')+' ('+(meta.branch||'?')+') · '+meta.startedAt+'</p>' +
'<div class="totals"><div class="tot">🌐 Sites: <strong>'+totals.sites+'</strong></div><div class="tot">✅ Hits: <strong>'+totals.hits+'</strong></div></div>' +
hdr + rows + '</table>' +
'<div id="lightbox" onclick="this.style.display=\'none\'"><img src=""></div>' +
'<script>document.querySelectorAll("td img").forEach(img=>{img.onclick=()=>{const lb=document.getElementById("lightbox");lb.querySelector("img").src=img.src;lb.style.display="flex";}});</script>' +
'</body></html>';

  fs.writeFileSync(path.join(runDir, 'report.html'), html);
}

function slugify(name) { return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

module.exports = { captureStateScript, generateReport, getRunMeta, RUNS_ROOT, EXT_DIR, slugify };
