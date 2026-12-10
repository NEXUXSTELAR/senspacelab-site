/* SenSpaceLab v7 — Newton's cannon, 2D renderer (night scene of the simulation and of its live thumbnail).
 * GLCannon.mount(canvas, { h0, earthScale, cy, onShot(result, label), onProgress(shot, index), onDragSpeed(v), vMin, vMax })
 *   -> { fire(v), clear(), redraw(), setSpeed(v), shots, exaggeration }
 * GLCannon.describe(result) -> { text, win, place } ; GLCannon.PLACES ; GLCannon.COLORS(colors)
 * Physics: GLPhysics.newtonCannon (velocity-Verlet, tests/unit/physics.test.js). Altitudes are drawn 4 times larger
 * than they are (display only, the computation is exact). The speed arrow of the cannon can be dragged (the slider follows).
 */
(function () {
  'use strict';
  const P = window.GLPhysics, TAU = Math.PI * 2;
  // Great-circle distances from Dakar (km), computed with GLPhysics.greatCircleKm.
  const PLACES = [
    ['Thiès', 57], ['Touba', 170], ['Tambacounda', 420], ['Kédougou', 617], ['Bamako', 1046], ['Ouagadougou', 1740],
    ['Niamey', 2113], ['Kano', 2824], ['N’Djamena', 3525], ['Khartoum', 5357], ['Djibouti', 6552], ['Bombay', 9512], ['Bangkok', 12492],
  ];
  const fr0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  const palette = c => ({ crash: c.ko || '#FF8A7A', orbit: c.ok || '#6FD39A', escape: c.accent || '#7FB2FF' });
  const colors = () => (window.GLSim && window.GLSim.colors ? window.GLSim.colors() : { night: '#0A0D14', night2: '#121722', text: '#ECEAE4', text2: '#A7ADB8', mine: '#F4917A', accent: '#7FB2FF', ok: '#6FD39A', ko: '#FF8A7A' });

  function placeFor(km) {
    let best = null;
    for (const [n, d] of PLACES) if (Math.abs(d - km) / d < 0.2 && (!best || Math.abs(d - km) < Math.abs(best[1] - km))) best = [n, d];
    return best;
  }
  function describe(r) {
    if (r.outcome === 'orbit') return { text: 'En orbite : il tombe sans arrêt, mais rate toujours le sol.', win: true };
    if (r.outcome === 'escape') return { text: 'Libéré : il échappe à la Terre pour toujours.', win: true };
    const km = r.rangeKm, p = placeFor(km);
    return { text: `Retombé à ${fr0.format(km)} km de Dakar${p ? `, à peu près à ${p[0]}.` : '.'}`, win: false, place: p && p[0] };
  }

  function mount(cv, opts = {}) {
    const h0 = opts.h0 || 300, vMin = opts.vMin || 1, vMax = opts.vMax || 12;
    const ctx = cv.getContext('2d');
    const reduced = () => document.documentElement.dataset.motion === 'reduced';
    let W = 0, H = 0, cx = 0, cy = 0, Rpx = 0, k = 1, speed = opts.v || 5;
    const shots = []; let anim = null;
    const EX = opts.exaggerate || 4;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      Rpx = Math.min(W, H) * (opts.earthScale || 0.27); cx = W / 2; cy = H * (opts.cy || 0.58); k = Rpx / P.C.R_EARTH;
      draw();
    }
    const toPx = ([x, y]) => { const r = Math.hypot(x, y), R = P.C.R_EARTH, f = r > 0 ? (R + (r - R) * EX) / r : 1; return [cx + x * f * k, cy - y * f * k]; };
    const muzzle = () => { const top = cy - Rpx, hp = Math.max(10, h0 * k * EX); return [cx + 8, top - hp - 3.5]; };
    const arrowLen = v => Math.min(W * 0.4, Rpx * 1.25) * (v - vMin) / (vMax - vMin) + 14;

    function drawEarth(c) {
      if (window.GLOrbScene) window.GLOrbScene.earth(ctx, cx, cy, Rpx, { view: 'side', lat0: 14.69 - 90, lon0: -17.45 } /* Dakar on the top edge, under the cannon */);
      else { ctx.fillStyle = '#1B3557'; ctx.beginPath(); ctx.arc(cx, cy, Rpx, 0, TAU); ctx.fill(); }
      const top = cy - Rpx, hp = Math.max(10, h0 * k * EX);
      ctx.fillStyle = '#6E5A44'; ctx.strokeStyle = '#A88B6A'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - hp * 1.1, top + 3); ctx.lineTo(cx - 3, top - hp); ctx.lineTo(cx + 3, top - hp); ctx.lineTo(cx + hp * 1.1, top + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.text; ctx.fillRect(cx - 3, top - hp - 6, 12, 5);
      ctx.font = '500 12px "Plex Sans", sans-serif'; ctx.fillStyle = c.text2; ctx.textAlign = 'right';
      ctx.fillText('Montagne de 300 km au Sénégal', cx - hp * 1.1 - 8, top - 4);
    }
    function drawArrow(c) {
      if (opts.noArrow) return;
      const [mx, my] = muzzle(), L = arrowLen(speed);
      ctx.strokeStyle = c.mine; ctx.fillStyle = c.mine; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + L, my); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx + L + 7, my); ctx.lineTo(mx + L - 2, my - 5); ctx.lineTo(mx + L - 2, my + 5); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + L, my, 9, 0, TAU); ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1;
      ctx.font = '500 12px "Plex Mono", monospace'; ctx.fillStyle = c.text; ctx.textAlign = 'left';
      ctx.fillText(new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(speed) + ' km/s', mx + L + 14, my + 4);
    }
    function trail(pts, color, alpha, upTo, dashed) {
      ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      const n = Math.min(pts.length, upTo == null ? pts.length : upTo);
      for (let i = 0; i < n; i++) { const [x, y] = toPx(pts[i]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke(); ctx.restore();
    }
    function draw() {
      if (!W) return;
      const c = colors(), COL = palette(c);
      ctx.clearRect(0, 0, W, H);
      if (window.GLOrbScene) window.GLOrbScene.stars(ctx, W, H, 5);
      drawEarth(c);
      shots.forEach((s, i) => { const cur = anim && anim.shot === s; trail(s.points, COL[s.outcome], cur ? 1 : Math.max(0.35, 0.8 - (shots.length - 1 - i) * 0.12), cur ? anim.i : null, s.outcome === 'escape'); });
      const s = anim ? anim.shot : null;
      if (s) {
        const [x, y] = toPx(s.points[Math.max(0, Math.min(anim.i, s.points.length) - 1)]);
        ctx.fillStyle = c.mine; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
        ctx.strokeStyle = c.night; ctx.lineWidth = 1.5; ctx.stroke();
      } else drawArrow(c);
    }
    function fire(v) {
      if (v != null) speed = v;
      const r = P.newtonCannon(speed, h0, { dt: 2, sampleEvery: 5, maxT: 4 * 3600 });
      const shot = Object.assign({}, r, { v: speed });
      shots.push(shot); if (shots.length > 6) shots.shift();
      const done = () => { if (opts.onProgress) opts.onProgress(shot, shot.points.length); if (opts.onShot) opts.onShot(shot, describe(shot)); };
      if (anim) cancelAnimationFrame(anim.raf);
      if (reduced()) { anim = null; draw(); done(); return r; }
      const dur = r.outcome === 'crash' ? Math.min(2600, Math.max(900, r.points.length * 22)) : 3200, t0 = performance.now();
      anim = { shot, i: 1 };
      const step = now => {
        const kk = Math.min(1, (now - t0) / dur);
        anim.i = Math.max(2, Math.ceil(kk * shot.points.length));
        if (opts.onProgress) opts.onProgress(shot, anim.i);
        draw();
        if (kk < 1) anim.raf = requestAnimationFrame(step); else { anim = null; draw(); done(); }
      };
      anim.raf = requestAnimationFrame(step);
      return r;
    }
    function clear() { if (anim) cancelAnimationFrame(anim.raf); anim = null; shots.length = 0; draw(); }

    // drag the tip of the speed arrow
    let dragging = false;
    const hit = e => { const r = cv.getBoundingClientRect(), [mx, my] = muzzle(), L = arrowLen(speed); return Math.hypot(e.clientX - r.left - (mx + L), e.clientY - r.top - my) < 22; };
    cv.addEventListener('pointermove', e => {
      if (opts.noArrow) return;
      if (!dragging) { cv.style.cursor = !anim && hit(e) ? 'ew-resize' : ''; return; }
      const r = cv.getBoundingClientRect(), [mx] = muzzle(), full = arrowLen(vMax) - 14;
      const v = Math.max(vMin, Math.min(vMax, vMin + (e.clientX - r.left - mx - 14) / full * (vMax - vMin)));
      speed = Math.round(v * 20) / 20; draw(); if (opts.onDragSpeed) opts.onDragSpeed(speed);
    });
    cv.addEventListener('pointerdown', e => { if (!opts.noArrow && !anim && hit(e)) { dragging = true; cv.setPointerCapture(e.pointerId); } });
    const stop = () => { dragging = false; };
    cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);

    new ResizeObserver(resize).observe(cv);
    if (window.GLOrbScene) window.GLOrbScene.onReady(() => draw());
    resize();
    return { fire, clear, redraw: draw, shots, exaggeration: EX, setSpeed(v) { speed = v; if (!anim) draw(); }, get busy() { return !!anim; } };
  }
  window.GLCannon = { mount, describe, PLACES, colors: c => palette(c || colors()) };
})();
