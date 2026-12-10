/* SenSpaceLab v7 — the instrument bench (labo.html, plan §5.3). Gallery built from GLSim.CATALOG (simkit.js).
 * Each card has a live thumbnail: a short 2D loop on a canvas (~320 × 200), drawn only while the card is on screen and
 * the tab is visible (GLMotion.whenVisible); reduced motion = one still frame. The loops are illustrations: the only
 * figures drawn come from GLPhysics (circular speed, escape speed). Filters: theme (hides), level (dims, never hides),
 * search (type anywhere to start). Address: ?theme=…&niveau=…&q=… ; the level is shared with the site (GLPalette). */
(function () {
  'use strict';
  const S = window.GLSim, P = window.GLPhysics, Prog = window.GLProgress;
  if (!S) return;
  const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const TAU = Math.PI * 2;
  const LEVEL = { college: 'Collège', lycee: 'Lycée', terminale: 'Terminale', universite: 'Université' };
  const reduced = () => document.documentElement.dataset.motion === 'reduced';
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const done = id => (Prog ? Prog.doneFor(id).length : 0);

  /* ---------------------------------------------------------------- cards */
  const grid = $('[data-grid]');
  grid.innerHTML = S.CATALOG.map((c, i) => `
    <li class="lb-card" data-file="${c.file}" data-theme="${c.theme}" data-levels="${c.levels.join(' ')}" data-text="${norm(c.title + ' ' + c.see + ' ' + S.THEMES[c.theme])}">
      <a class="lb-link" href="sims/${c.file}.html">
        <span class="lb-thumb" data-surface="night"><canvas width="320" height="200" data-thumb="${c.file}" aria-hidden="true"></canvas></span>
        <span class="lb-body">
          <span class="lb-meta"><span class="lb-num">${String(i + 1).padStart(2, '0')}</span><span>${S.THEMES[c.theme]}</span></span>
          <span class="lb-title">${c.title}</span>
          <span class="lb-see"><span class="sr-only">Ce que tu vas voir : </span>${c.see}</span>
          <span class="lb-tags">${c.levels.map(l => `<span class="tag" data-level="${l}">${LEVEL[l]}</span>`).join('')}${c.real ? '<span class="tag lb-real">Vécu par GaindéSat-1A</span>' : ''}</span>
          <span class="lb-prog"><span class="ins-dots" data-dots="${c.id}"></span><span data-prog="${c.id}"></span></span>
        </span>
      </a>
    </li>`).join('');

  function paintProgress() {
    let total = 0;
    S.CATALOG.forEach(c => {
      const n = Math.min(3, done(c.id)); total += n;
      const d = grid.querySelector(`[data-dots="${c.id}"]`), t = grid.querySelector(`[data-prog="${c.id}"]`);
      d.innerHTML = [0, 1, 2].map(k => `<i class="${k < n ? 'on' : ''}"></i>`).join('');
      t.textContent = n ? `${n} défi${n > 1 ? 's' : ''} sur 3` : '3 défis';
    });
    $('[data-done-count]').textContent = total;
    $$('[data-plural]').forEach(s => { s.textContent = total > 1 ? 's' : ''; });
    $('[data-total]').textContent = S.CATALOG.length * 3;
  }
  paintProgress();
  if (Prog && Prog.on) Prog.on(paintProgress);

  /* ---------------------------------------------------------------- filters */
  const qs = new URLSearchParams(location.search);
  const G = window.GLPalette, toG = v => (v === 'all' ? 'tous' : v), fromG = v => (!v || v === 'tous' ? 'all' : v);
  const state = { theme: 'all', level: G ? fromG(G.level) : 'all', q: '' };
  if (S.THEMES[qs.get('theme')]) state.theme = qs.get('theme');
  if (LEVEL[qs.get('niveau')]) state.level = qs.get('niveau');
  if (qs.get('q')) state.q = qs.get('q').slice(0, 60);
  const search = $('[data-search]');
  search.value = state.q;

  function apply() {
    const q = norm(state.q.trim());
    let shown = 0, inLevel = 0;
    $$('.lb-card', grid).forEach(li => {
      const show = (state.theme === 'all' || li.dataset.theme === state.theme) && (!q || q.split(/\s+/).every(w => li.dataset.text.includes(w)));
      const dim = state.level !== 'all' && !li.dataset.levels.split(' ').includes(state.level);
      li.hidden = !show; li.classList.toggle('is-dim', dim);
      $$('.tag[data-level]', li).forEach(t => t.classList.toggle('is-on', t.dataset.level === state.level));
      if (show) { shown++; if (!dim) inLevel++; }
    });
    $$('[data-filter]').forEach(g => $$('button', g).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === state[g.dataset.filter]))));
    $('[data-empty]').hidden = shown > 0;
    $('[data-count]').textContent = shown === S.CATALOG.length && state.level === 'all' ? `${shown} instruments` :
      `${shown} instrument${shown > 1 ? 's' : ''}${state.level !== 'all' ? `, dont ${inLevel} pour le niveau ${LEVEL[state.level].toLowerCase()} (les autres restent en retrait)` : ''}`;
    const u = new URL(location.href);
    ['theme', 'niveau', 'q'].forEach(k => u.searchParams.delete(k));
    if (state.theme !== 'all') u.searchParams.set('theme', state.theme);
    if (state.level !== 'all') u.searchParams.set('niveau', state.level);
    if (state.q.trim()) u.searchParams.set('q', state.q.trim());
    try { history.replaceState(null, '', u.search ? u.pathname + u.search : u.pathname); } catch (e) { /* file:// in some browsers */ }
  }
  $$('[data-filter]').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    state[g.dataset.filter] = b.dataset.value;
    if (g.dataset.filter === 'level' && G && G.setLevel) G.setLevel(toG(b.dataset.value));
    apply();
  }));
  addEventListener('gl-level', e => { const v = fromG(e.detail); if (v !== state.level && (v === 'all' || LEVEL[v])) { state.level = v; apply(); } });
  search.addEventListener('input', () => { state.q = search.value.slice(0, 60); apply(); });
  search.addEventListener('keydown', e => {
    if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; state.q = ''; apply(); }
    if (e.key === 'Enter') { const first = $$('.lb-card', grid).find(li => !li.hidden); if (first) location.href = first.querySelector('a').href; }
  });
  $('[data-clear]').addEventListener('click', () => { state.theme = 'all'; state.q = ''; search.value = ''; apply(); search.focus(); });
  // type-to-search: a printable key outside a field starts the search here (the command palette keeps Ctrl K)
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || !/[\p{L}\p{N}]/u.test(e.key)) return;
    const t = e.target; if (t.closest && t.closest('input, textarea, select, [contenteditable], .gl-layer:not([hidden]), dialog[open]')) return;
    search.focus();
  }, true);
  apply();

  /* ---------------------------------------------------------------- live thumbnails */
  const css = getComputedStyle(document.documentElement), tok = (n, d) => css.getPropertyValue(n).trim() || d;
  const C = {
    night: tok('--night', '#0A0D14'), night2: tok('--night-2', '#121722'), line: tok('--night-line', '#2A3446'), text: tok('--n-text', '#ECEAE4'),
    text2: tok('--n-text-2', '#A7ADB8'), mine: tok('--n-mine', '#F4917A'), accent: tok('--n-accent', '#7FB2FF'), real: tok('--n-real', '#6FD3E8'),
    sun: tok('--sun', '#FFC629'), ok: tok('--d-green', '#6FD39A'), ko: tok('--d-red', '#FF8A7A'), earth: '#1E3B5E',
  };
  const W = 320, H = 200;
  function stars(x, seed) { let a = seed; const r = () => ((a = (a * 16807) % 2147483647) / 2147483647); x.fillStyle = C.text; for (let i = 0; i < 40; i++) { x.globalAlpha = 0.15 + r() * 0.4; x.fillRect(r() * W, r() * H, 1, 1); } x.globalAlpha = 1; }
  function earth(x, cx, cy, R) { x.fillStyle = C.earth; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill(); x.strokeStyle = C.real; x.globalAlpha = 0.35; x.lineWidth = 1; x.stroke(); x.globalAlpha = 1; }
  function dot(x, px, py, r, c) { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
  function ring(x, cx, cy, r, c, dash, a = 0.5) { x.strokeStyle = c; x.globalAlpha = a; x.lineWidth = 1; x.setLineDash(dash || []); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; }
  // each loop draws the frame at time t (seconds); figures: none, except where computed by GLPhysics
  const vc = P ? P.circularSpeed(300) : 7.73;
  const DRAW = {
    'canon-newton'(x, t) {
      const cx = 160, cy = 118, R = 58; earth(x, cx, cy, R);
      const shots = [[0.55, C.ko], [0.8, C.ko], [1, C.ok]];
      const k = (t % 6) / 6;
      shots.forEach(([f, c], i) => {
        x.strokeStyle = c; x.lineWidth = 1.5; x.beginPath();
        const end = i === 2 ? TAU * Math.min(1, k * 1.2) : (1.1 + f * 1.6) * Math.min(1, k * 2);
        for (let a = 0; a <= end; a += 0.05) { const r = i === 2 ? R + 10 : R + 10 - (R * 0.5) * (a / (1.1 + f * 1.6)) ** 2 * (1 - f * 0.6); x.lineTo(cx + r * Math.sin(a), cy - r * Math.cos(a)); }
        x.stroke();
      });
      x.fillStyle = C.text; x.fillRect(cx - 2, cy - R - 12, 6, 4);
      x.font = '400 11px "Plex Mono", monospace'; x.fillStyle = C.text2; x.fillText(`orbite : ${S.fmt(vc, 2)} km/s`, 12, 190);
    },
    kepler(x, t) {
      const cx = 160, cy = 100; earth(x, cx, cy, 22);
      [[40, 1, C.mine], [80, 0.35, C.accent]].forEach(([r, w, c]) => { ring(x, cx, cy, r, c, w < 1 ? [4, 4] : null); const a = t * w * 1.6; dot(x, cx + r * Math.cos(a), cy - r * Math.sin(a), 4, c); });
    },
    fusee(x, t) {
      const k = (t % 5) / 5, gy = 178; x.fillStyle = C.earth; x.beginPath(); x.ellipse(160, gy + 420, 520, 420, 0, 0, TAU); x.fill();
      ring(x, 160, gy + 420, 470, C.ok, [3, 5], 0.6);
      const y = gy - 8 - k * 140, xx = 80 + k * k * 120, ang = k * 1.1;
      x.save(); x.translate(xx, y); x.rotate(ang); x.fillStyle = C.text; x.fillRect(-4, -22, 8, 22); x.fillStyle = C.mine; x.fillRect(-4, -8, 8, 8 * (1 - Math.min(1, k * 2))); if (!reduced()) { x.fillStyle = C.sun; x.beginPath(); x.moveTo(-3, 0); x.lineTo(0, 8 + 4 * Math.sin(t * 30)); x.lineTo(3, 0); x.fill(); } x.restore();
      if (k > 0.5) { x.fillStyle = C.mine; x.globalAlpha = 1 - (k - 0.5) * 2; x.fillRect(xx - 30 - k * 20, y + 40 + k * 60, 8, 12); x.globalAlpha = 1; }
    },
    energie(x, t) {
      const cx = 180, cy = 100, R = 36; x.fillStyle = C.sun; x.beginPath(); x.arc(-10, cy, 40, 0, TAU); x.fill();
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(cx, cy - R, W - cx, 2 * R); earth(x, cx, cy, R);
      const a = t * 0.9, r = R + 22, px = cx + r * Math.cos(a), py = cy - r * Math.sin(a), dark = px > cx && Math.abs(py - cy) < R;
      ring(x, cx, cy, r, C.text2, [2, 4]); dot(x, px, py, 4, dark ? C.text2 : C.mine);
      const soc = 0.6 + 0.25 * Math.sin(a + 1.2); x.strokeStyle = C.text; x.strokeRect(258, 16, 46, 18); x.fillStyle = soc < 0.45 ? C.ko : C.ok; x.fillRect(260, 18, 42 * soc, 14);
    },
    gps(x, t) {
      const ph = [[70, 60, C.accent], [250, 70, tok('--n-imagined', '#C59BFF')], [150, 30, tok('--sp-sims-night', '#4FCBDB')]], tx = 160 + 30 * Math.sin(t * 0.5), ty = 130;
      ph.forEach(([sx, sy, c]) => { const d = Math.hypot(tx - sx, ty - sy); ring(x, sx, sy, d, c, null, 0.8); x.fillStyle = C.text; x.fillRect(sx - 3, sy - 3, 6, 6); });
      dot(x, tx, ty, 4, C.mine);
    },
    echelles(x, t) {
      x.fillStyle = tok('--surface', '#FBFAF7'); x.fillRect(0, 0, W, H); x.strokeStyle = tok('--line', '#DCD8CF'); x.lineWidth = 1;
      for (let y = 20; y < H; y += 30) { x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
      x.strokeStyle = tok('--ink', '#16181C'); x.beginPath(); x.arc(160, 170, 18, 0, TAU); x.stroke();
      x.setLineDash([2, 3]); x.beginPath(); x.moveTo(160, 152); x.lineTo(160, 10); x.stroke(); x.setLineDash([]);
      const h = 152 - (40 + 90 * (0.5 + 0.5 * Math.sin(t * 0.8))); dot(x, 160, h, 4, tok('--mine', '#C4573A'));
    },
    gnomon(x, t) {
      const gy = 160; x.fillStyle = C.night2; x.fillRect(0, gy, W, H - gy); x.strokeStyle = C.text; x.lineWidth = 2; x.beginPath(); x.moveTo(160, gy); x.lineTo(160, gy - 60); x.stroke();
      const a = -1.2 + ((t * 0.3) % 2.4), sx = 160 + 60 * Math.tan(Math.max(-1.3, Math.min(1.3, a)));
      x.strokeStyle = C.text2; x.lineWidth = 3; x.beginPath(); x.moveTo(160, gy); x.lineTo(320 - sx, gy); x.stroke();
      dot(x, 160 + 120 * Math.sin(a), 40 + 20 * Math.abs(a), 7, C.sun);
    },
    gaindesat(x, t) {
      const cx = 160, cy = 100; earth(x, cx, cy, 50);
      x.strokeStyle = C.real; x.lineWidth = 1.2; x.beginPath(); for (let k = 0; k <= 60; k++) { const u = k / 60 * TAU; x.lineTo(cx + 66 * Math.cos(u), cy + 22 * Math.sin(u + 0.3) - 10 * Math.cos(u)); } x.stroke();
      const u = t * 0.7; dot(x, cx + 66 * Math.cos(u), cy + 22 * Math.sin(u + 0.3) - 10 * Math.cos(u), 4, C.real);
    },
    'vie-1a'(x, t) {
      x.strokeStyle = C.line; x.lineWidth = 1; for (let y = 40; y <= 170; y += 26) { x.beginPath(); x.moveTo(24, y); x.lineTo(304, y); x.stroke(); }
      const k = Math.min(1, ((t % 7) / 6)); x.strokeStyle = C.real; x.lineWidth = 1.6; x.beginPath();
      for (let i = 0; i <= 100 * k; i++) { const u = i / 100; x.lineTo(24 + 280 * u, 50 + 120 * u ** 4); } x.stroke();
    },
    signal(x, t) {
      const gx = 40, gy = 170; x.fillStyle = C.text; x.fillRect(gx - 6, gy - 4, 12, 4); x.beginPath(); x.moveTo(gx, gy - 4); x.lineTo(gx - 8, gy - 18); x.lineTo(gx + 8, gy - 18); x.closePath(); x.strokeStyle = C.text; x.stroke();
      const sx = 60 + ((t * 30) % 220), sy = 40 + 0.004 * (sx - 170) ** 2; x.fillStyle = C.mine; x.fillRect(sx - 3, sy - 3, 6, 6);
      for (let k = 0; k < 4; k++) { const f = ((t * 0.8 + k / 4) % 1); x.globalAlpha = 1 - f; x.strokeStyle = C.accent; x.beginPath(); x.arc(sx, sy, 6 + f * 40, 1.6, 3.2); x.stroke(); }
      x.globalAlpha = 1;
    },
    decodeur(x, t) { // a frame of bytes read one after the other (no value shown: the real frame is in the instrument)
      const off = Math.floor(t * 3);
      for (let r = 0; r < 7; r++) for (let c = 0; c < 10; c++) { const i = r * 10 + c, on = (i + 70 - off % 70) % 70 < 3, seen = i < off % 70; x.fillStyle = on ? C.mine : seen ? C.text2 : C.line; x.globalAlpha = on ? 1 : 0.7; x.fillRect(36 + c * 25, 30 + r * 20, 20, 12); }
      x.globalAlpha = 1;
    },
  };
  /* One shared animation loop for every visible thumbnail (integration v8, docs/demandes/v8-sims.md n° 1): on a phone the
   * gallery shows 4 or 5 cards at once. Under 600 px or on 4 cores or fewer, one frame in three is drawn (about 20 fps);
   * nothing runs while the tab is hidden. */
  const live = new Set();
  const slow = () => innerWidth < 600 || (navigator.hardwareConcurrency || 8) <= 4;
  let raf = 0, tick = 0;
  const loop = now => {
    raf = 0;
    if (!live.size || document.hidden) return;
    if (!slow() || tick++ % 3 === 0) live.forEach(th => th.draw(now));
    raf = requestAnimationFrame(loop);
  };
  const wake = () => { if (!raf && live.size && !document.hidden) raf = requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else wake(); });
  $$('canvas[data-thumb]').forEach((cv, n) => {
    const f = DRAW[cv.dataset.thumb]; if (!f) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = W * dpr; cv.height = H * dpr;
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const frame = t => { x.clearRect(0, 0, W, H); x.fillStyle = C.night; x.fillRect(0, 0, W, H); stars(x, 7 + n * 13); f(x, t); };
    const th = { t0: 0, hover: false, draw(now) { if (!th.t0) th.t0 = now - 2000; frame((now - th.t0) / 1000 * (th.hover ? 1.6 : 1)); } };
    const start = () => { if (reduced()) { frame(4); return; } live.add(th); wake(); };
    const stop = () => { live.delete(th); };
    frame(4);
    const card = cv.closest('.lb-card');
    card.addEventListener('pointerenter', () => { th.hover = true; }); card.addEventListener('pointerleave', () => { th.hover = false; });
    if (window.GLMotion && GLMotion.whenVisible) GLMotion.whenVisible(cv, start, stop); else start();
  });
  window.GLLaboTest = { state, apply, DRAW };
})();
