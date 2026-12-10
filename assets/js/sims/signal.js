/* Simulation « Le signal arrive-t-il ? » (id: signal) — v7 instrument (agent G2).
 * Engines: GLPhysics.linkBudget / slantRange (tests/unit/physics.test.js), GLRadio pass geometry and Doppler
 * (tests/unit/radiolink.test.js). Data: GL_BEACON (a real frame of GaindéSat-1A, SatNOGS 12246473).
 * Address parameters (bounded, never complete a challenge): ?el=0..90 (simkit), ?h=300..800, ?ant=fixed|yagi,
 * ?env=quiet|city, ?rb=1200|2400|4800|9600.
 * The satellite is dragged along its orbit; the slider follows. */
(function () {
  'use strict';
  const P = window.GLPhysics, R = window.GLRadio, S = window.GLSim || {};
  const $ = s => document.querySelector(s);
  const html = document.documentElement;
  const RE = P.C.R_EARTH;
  const nbsp = s => String(s).replace(/ /g, ' ');
  const fmt = (x, d) => nbsp(S.fmt ? S.fmt(x, d) : new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x));
  const f0 = n => fmt(n, 0), f1 = n => fmt(n, 1);
  const sgn = (x, d = 1) => (x >= 0 ? '+' : '−') + fmt(Math.abs(x), d);
  const reduced = () => (window.GLMotion ? GLMotion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches);
  const q = new URLSearchParams(location.search);
  // an address parameter never completes a challenge: challenges count from the first gesture of the user
  let armed = false;
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { armed = true; }, { once: true, capture: true }));

  /* ------------------------------------------------------------ state and address parameters */
  const RBS = [1200, 2400, 4800, 9600];
  const state = { el: 30, ant: 'fixed', env: 'quiet', h: 500, rb: 2400, side: -1, lb: null, passing: false, passT: 0, trail: [], animS: 12, fromPass: false };
  const qh = parseFloat(q.get('h')); if (isFinite(qh) && qh >= 300 && qh <= 800) state.h = Math.round(qh / 10) * 10;
  if (['fixed', 'yagi'].includes(q.get('ant'))) state.ant = q.get('ant');
  if (['quiet', 'city'].includes(q.get('env'))) state.env = q.get('env');
  const qrb = parseInt(q.get('rb'), 10); if (RBS.includes(qrb)) state.rb = qrb;
  if (state.h !== 500 || state.rb !== 2400) html.classList.add('expert'); // show the controls that carry these values (not stored)
  const canon = () => state.h === 500 && state.rb === 2400; // the challenges are defined for the reference link
  const budget = (el, ant = state.ant, env = state.env) => P.linkBudget(el, state.h, ant, env, { rb: state.rb });
  const passS = () => R.passDuration(state.h);

  /* ------------------------------------------------------------ challenges (ids unchanged since v6) */
  const DOP_MAX = R.dopplerShift(0, 500, -1);
  const list = [
    { id: 'seuil', title: 'Trouve l’élévation minimale où le message passe', hint: 'Antenne fixe, coin calme : approche la limite au dixième de degré', points: 10 },
    { id: 'ville', title: 'Installe la station en ville : où est le nouveau seuil ?', hint: 'Même antenne fixe, mais beaucoup plus de bruit radio', points: 20 },
    { id: 'doppler', title: 'Suis l’effet Doppler pendant un passage complet', hint: `Mode expert : la fréquence glisse de ${sgn(DOP_MAX / 1000)} à ${sgn(-DOP_MAX / 1000)} kHz`, points: 20 },
  ];
  const ch = S.challenges ? S.challenges('signal', list, $('[data-challenges]')) : { complete() { return false; }, isDone: () => false };

  /* ------------------------------------------------------------ what the station decodes (real frame) */
  const RX = (window.GL_BEACON && window.GL_BEACON.hex) || '';
  const rxBytes = (RX.match(/../g) || []).slice(0, 40);
  const rxText = ' GAINDESAT';
  const rxHex = $('[data-rx-hex]'), rxTxt = $('[data-rx-txt]'), rxState = $('[data-rx-state]');
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // deterministic erasures
  function renderRx() {
    if (!state.lb) return;
    const v = state.lb.verdict, bad = v === 'clear' ? 0 : v === 'marginal' ? 0.3 : 1;
    const keep = () => rnd() >= bad;
    rxHex.innerHTML = rxBytes.map(b => keep() ? b : '<i>··</i>').join(' ');
    rxTxt.innerHTML = Array.from(rxText, c => c === ' ' ? '&nbsp;' : keep() ? c : '<i>·</i>').join('');
    rxState.textContent = v === 'clear' ? 'message complet' : v === 'marginal' ? 'des octets manquent' : 'rien que du bruit';
    rxState.className = 'sg-rx-' + v;
  }

  /* ------------------------------------------------------------ inspector */
  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), exp = $('[data-expert-box]'), live = $('[data-live]');
  let liveT = 0;
  function update() {
    const lb = state.lb = budget(state.el);
    const dop = R.dopplerShift(state.el, state.h, state.side);
    res.dataset.state = lb.verdict === 'clear' ? 'ok' : lb.verdict === 'marginal' ? 'warn' : 'ko';
    const md = Math.abs(lb.margin) < 0.1 ? 2 : 1;
    big.innerHTML = `${sgn(lb.margin, md)}<small>dB de marge</small>`;
    let t = lb.verdict === 'clear' ? 'Message reçu : le signal dépasse le seuil de lecture avec sa sécurité de 3 dB.'
      : lb.verdict === 'marginal' ? 'Limite : le signal dépasse à peine le bruit, des morceaux du message se perdent.'
        : `Perdu : le signal est noyé dans le bruit. Il manque ${fmt(-lb.margin, md)} dB.`;
    const near = state.ant === 'fixed' && lb.margin >= 0 && lb.margin <= 0.5;
    if (near) t = `Seuil trouvé : avec cette antenne, le message passe dès ${f1(state.el)}° ${state.env === 'quiet' ? 'dans un coin calme' : 'en ville'}.`;
    txt.textContent = t;
    $('[data-r-dist]').innerHTML = `${f0(lb.d)}<small>km</small>`;
    $('[data-r-loss]').innerHTML = `${f1(lb.fspl)}<small>dB</small>`;
    $('[data-r-ebn0]').innerHTML = `${f1(lb.ebn0)}<small>dB</small>`;
    $('[data-r-need]').innerHTML = `${f0(lb.need)}<small>dB</small>`;
    exp.innerHTML = [
      `<span class="k">d</span> = √((R+h)² − (R cos e)²) − R sin e = <span class="v">${f0(lb.d)} km</span>`,
      `<span class="k">FSPL</span> = 20 log d + 20 log 401,8 + 32,44 = <span class="v">${f1(lb.fspl)} dB</span>`,
      `<span class="k">G antenne</span> = ${sgn(lb.gr)} dBi · <span class="k">T</span> = ${f0(lb.tsys)} K`,
      `<span class="k">C</span> = PIRE − FSPL − pertes + G = <span class="v">${f1(lb.c)} dBW</span>`,
      `<span class="k">N₀</span> = −228,6 + 10 log ${f0(lb.tsys)} = <span class="v">${f1(lb.n0)} dBW/Hz</span>`,
      `<span class="k">Eb/N₀</span> = C − N₀ − 10 log ${f0(state.rb)} = <span class="v">${f1(lb.ebn0)} dB</span> (il faut ${f0(lb.need)})`,
      `<span class="k">Doppler</span> = <span class="v">${sgn(dop, 0)} Hz</span> (${state.el >= 89.95 ? 'au zénith' : state.side < 0 ? 'il s’approche' : 'il s’éloigne'})`,
    ].join('<br>');
    if (armed && canon() && near) ch.complete(state.env === 'quiet' ? 'seuil' : 'ville');
    status();
    clearTimeout(liveT);
    liveT = setTimeout(() => { live.textContent = `Élévation ${f1(state.el)}°, distance ${f0(lb.d)} km, marge ${sgn(lb.margin, 1)} dB : ${lb.verdict === 'clear' ? 'reçu' : lb.verdict === 'marginal' ? 'limite' : 'perdu'}.`; }, 500);
    draw(); renderRx();
  }
  function status() {
    if (!window.GLShell || !state.lb) return;
    const lb = state.lb;
    GLShell.status('main', `e ${f1(state.el)}° · d ${f0(lb.d)} km · FSPL ${f1(lb.fspl)} dB · Eb/N₀ ${f1(lb.ebn0)} dB · marge ${sgn(lb.margin, 1)} dB` + (state.passing || state.passT ? ` · passage ${f1(state.passT / 60)}/${f1(passS() / 60)} min` : ''));
    GLShell.status('end', `h ${f0(state.h)} km · ${f0(state.rb)} bit/s · calcul, pas une mesure`);
  }

  /* ------------------------------------------------------------ controls */
  function rangeOf(input, out, format, on) {
    if (S.range) return S.range(input, out, format, on);
    const sync = () => { const v = +input.value; input.style.setProperty('--p', ((v - input.min) / (input.max - input.min) * 100) + '%'); out.innerHTML = format(v); on(v); };
    input.addEventListener('input', sync); sync();
    return { set(v) { input.value = v; sync(); }, get value() { return +input.value; } };
  }
  function segOf(box, on) {
    if (S.seg) return S.seg(box, on);
    const btns = Array.from(box.querySelectorAll('button'));
    const pick = b => { btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); on(b.dataset.value); };
    btns.forEach(b => b.addEventListener('click', () => pick(b)));
    pick(btns.find(b => b.getAttribute('aria-pressed') === 'true') || btns[0]);
    return { set(v) { const b = btns.find(x => x.dataset.value === v); if (b) pick(b); } };
  }
  const press = (box, v) => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === String(v))));
  press($('[data-ant]'), state.ant); press($('[data-env]'), state.env); press($('[data-rb]'), state.rb);
  $('#h').value = state.h;
  let ready = false;
  const elR = rangeOf($('#el'), $('#el-out'), v => `${f1(v)}<small>°</small>`, v => { state.el = v; if (!state.fromPass) stopPass(); if (ready) update(); });
  rangeOf($('#h'), $('#h-out'), v => `${f0(v)}<small>km</small>`, v => { state.h = v; if (ready) { stopPass(); state.passT = 0; state.trail = []; update(); } });
  segOf($('[data-ant]'), v => { state.ant = v; if (ready) update(); });
  segOf($('[data-env]'), v => { state.env = v; if (ready) update(); });
  segOf($('[data-rb]'), v => { state.rb = +v; if (ready) update(); });

  /* ------------------------------------------------------------ pass */
  let last = 0, ctl = null;
  function setPlayUi() { if (ctl) ctl.refresh(); }
  function stopPass() { if (state.passing) { state.passing = false; setPlayUi(); status(); } }
  function startPass() {
    if (state.passT >= passS() || state.passT === 0) { state.passT = 0; state.trail = []; }
    state.passing = true; last = performance.now(); setPlayUi(); kick();
  }
  function stepPass(dtS) {
    const D = passS();
    state.passT = Math.min(state.passT + dtS * D / state.animS, D);
    const st = R.passState(state.passT, state.h);
    state.side = st.side;
    state.fromPass = true; elR.set(Math.round(st.el * 10) / 10); state.fromPass = false;
    state.trail.push({ u: st.u, dop: st.doppler, v: state.lb.verdict });
    if (state.passT >= D) {
      state.passing = false; setPlayUi();
      if (html.classList.contains('expert')) ch.complete('doppler');
      txt.textContent = `Passage terminé : ${f1(D / 60)} minutes de l’horizon ouest à l’horizon est. ` + txt.textContent;
    }
  }

  /* ------------------------------------------------------------ scene */
  const cv = $('[data-signal-canvas]');
  const ctx = cv.getContext('2d');
  const size = { w: 0, h: 0 };
  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
    size.w = r.width; size.h = r.height; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
  }
  new ResizeObserver(fit).observe(cv);
  const sceneEl = cv.closest('.ins-scene');
  let C = {};
  function colors() {
    const cs = getComputedStyle(sceneEl), g = n => cs.getPropertyValue(n).trim();
    C = { night: g('--night'), night2: g('--night-2'), line: g('--night-line'), text: g('--n-text'), text2: g('--n-text-2'), real: g('--n-real'), mine: g('--n-mine'), sun: g('--sun'),
      clear: g('--ins-clear'), marginal: g('--ins-marginal'), lost: g('--ins-lost') };
  }
  const SANS = '"Plex Sans", "Segoe UI", sans-serif', MONO = '"Plex Mono", Consolas, monospace';
  const PAT = { clear: [], marginal: [9, 6], lost: [2, 5] };
  let phase = 0;
  // deterministic stars
  const STARS = []; { let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 140; i++) STARS.push([r(), r(), r()]); }

  function layout() {
    const W = size.w, H = size.h, narrow = W < 640;
    const span = 2600 + (state.h - 500) * 2.6;
    const k = Math.min((W / 2 - (narrow ? 28 : 60)) / span, H * 0.5 / (state.h + 900));
    const sx = W / 2, sy = H * (narrow ? 0.62 : 0.8);
    return { W, H, narrow, k, sx, sy, cx: sx, cy: sy + RE * k };
  }
  function label(t, x, y, o = {}) {
    ctx.font = `${o.w || 500} ${o.s || 12}px ${o.mono ? MONO : SANS}`;
    ctx.fillStyle = o.c || C.text2; ctx.textAlign = o.a || 'left'; ctx.textBaseline = o.b || 'alphabetic'; ctx.fillText(t, x, y);
  }
  function tagBox(t, x, y, col) {
    ctx.font = `500 12px ${MONO}`;
    const w = ctx.measureText(t).width + 12;
    ctx.fillStyle = C.night2; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(Math.round(x - w / 2) + 0.5, Math.round(y - 10) + 0.5, Math.round(w), 20); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col || C.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, y + 1);
  }
  const surfY = (L, x) => L.cy - Math.sqrt(Math.max((RE * L.k) ** 2 - (x - L.cx) ** 2, 0));

  function draw() {
    if (!state.lb || !size.w) return;
    if (!C.text) colors();
    const L = layout(), lb = state.lb, col = C[lb.verdict];
    ctx.clearRect(0, 0, L.W, L.H);
    // stars, only above the limb
    ctx.fillStyle = C.text2;
    for (const [a, b, c] of STARS) { const x = a * L.W, y = b * L.H * 0.9; if (Math.hypot(x - L.cx, y - L.cy) < RE * L.k + 6) continue; ctx.globalAlpha = 0.15 + c * 0.35; ctx.fillRect(x, y, c > 0.85 ? 1.6 : 1, c > 0.85 ? 1.6 : 1); }
    ctx.globalAlpha = 1;
    const Rp = RE * L.k, Op = (RE + state.h) * L.k;
    // atmosphere (physical rendering: thin limb glow)
    const atm = ctx.createRadialGradient(L.cx, L.cy, Rp - 2, L.cx, L.cy, Rp + 26);
    atm.addColorStop(0, 'rgba(111,211,232,0.22)'); atm.addColorStop(1, 'rgba(111,211,232,0)');
    ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(L.cx, L.cy, Rp + 26, 0, 2 * Math.PI); ctx.fill();
    // Earth
    ctx.fillStyle = '#0F1B2C'; ctx.beginPath(); ctx.arc(L.cx, L.cy, Rp, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = C.real; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(L.cx, L.cy, Rp, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke(); ctx.globalAlpha = 1;
    // orbit
    ctx.save(); ctx.setLineDash([2, 6]); ctx.strokeStyle = C.text2; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(L.cx, L.cy, Op, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke(); ctx.restore();
    const th = -Math.PI / 2 - 0.34; if (!L.narrow) label(`orbite à ${f0(state.h)} km`, Math.max(140, L.cx + Op * Math.cos(th) - 8), L.cy + Op * Math.sin(th) - 8, { a: 'right', mono: true });
    // horizon (local tangent)
    ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = C.text2; ctx.globalAlpha = 0.45; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, L.sy); ctx.lineTo(L.W, L.sy); ctx.stroke(); ctx.restore();
    if (!L.narrow) label('horizon de la station', 16, L.sy - 6);
    // city skyline and radio noise
    if (state.env === 'city') {
      const bw = [14, 9, 18, 11, 16, 8, 13, 20, 10, 15, 12, 17];
      let x = L.sx - 150;
      ctx.fillStyle = '#1C2638';
      bw.forEach((w, i) => { const hh = 10 + ((i * 37) % 23); if (Math.abs(x + w / 2 - L.sx) > 16) { const y = surfY(L, x + w / 2); ctx.fillRect(x, y - hh, w, hh + 2); } x += w + 6; });
      ctx.strokeStyle = C.lost; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2;
      for (let i = 0; i < 10; i++) {
        const nx = L.sx - 140 + i * 28 + ((i * 13) % 9), ny = L.sy - 40 - ((i * 17) % 22);
        ctx.beginPath(); for (let j = 0; j <= 6; j++) { const px = nx + j * 3, py = ny + (j % 2 ? -3 : 3) * Math.sin(phase * 3 + i + j); j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (!L.narrow) label('bruit radio de la ville', L.sx - 170, L.sy - 56, { c: C.lost, a: 'right' });
    }
    // satellite
    const sp = R.satPosition(state.el, state.h, state.side);
    const X = L.cx + sp.x * L.k, Y = L.cy - sp.y * L.k;
    state.satXY = [X, Y];
    const ax = L.sx, ay = L.sy - 22;
    // line of sight, pattern = verdict
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(PAT[lb.verdict]);
    ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(ax, ay); ctx.stroke(); ctx.restore();
    // wave fronts travelling down the line
    const ang = Math.atan2(ay - Y, ax - X), len = Math.hypot(ax - X, ay - Y);
    if (!reduced()) for (let i = 0; i < 5; i++) {
      const u = (phase * 0.35 + i / 5) % 1;
      const fade = lb.verdict === 'lost' ? Math.max(0, 1 - u * 1.5) : lb.verdict === 'marginal' ? 1 - u * 0.6 : 1;
      if (u * len < 16 || fade <= 0) continue;
      const px = X + Math.cos(ang) * u * len, py = Y + Math.sin(ang) * u * len;
      ctx.strokeStyle = col; ctx.globalAlpha = 0.8 * fade; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(px - Math.cos(ang) * 9, py - Math.sin(ang) * 9, 9, ang - 0.7, ang + 0.7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // distance, as a dimension label on the line
    const losLen = Math.hypot(X - L.sx, Y - L.sy);
    if (losLen > 150) {
      const mx = (X + ax) / 2, my = (Y + ay) / 2, nx = -Math.sin(ang) * 18, ny = Math.cos(ang) * 18;
      tagBox(`${f0(lb.d)} km`, mx + (nx < 0 ? nx : -nx) * 1.4, my - Math.abs(ny) * 0.6, C.text);
    }
    // elevation angle at the station: the value the user drives (mine)
    const dir = state.side < 0 ? -1 : 1, a2 = Math.atan2(Y - L.sy, X - L.sx);
    ctx.strokeStyle = C.mine; ctx.lineWidth = 1.5; ctx.beginPath();
    if (dir < 0) ctx.arc(L.sx, L.sy, 46, -Math.PI, a2); else ctx.arc(L.sx, L.sy, 46, a2, 0);
    ctx.stroke();
    const mid = dir < 0 ? (-Math.PI + a2) / 2 : a2 / 2;
    if (losLen > 110) label(`${f1(state.el)}°`, L.sx + Math.cos(mid) * 66 + (state.el < 22 ? dir * 20 : 0), L.sy + Math.sin(mid) * 66, { mono: true, s: 13, c: C.mine, a: 'center', b: 'middle' });
    else label(`e = ${f1(state.el)}° · d = ${f0(lb.d)} km`, L.sx, L.sy + 52, { mono: true, s: 12, c: C.mine, a: 'center', b: 'middle' }); // short line of sight (phone): one tag under the station
    drawStation(L, ang);
    drawSat(X, Y);
    label('GaindéSat-1A', X, Y - 22, { a: 'center', c: C.text, w: 600 });
    label('Station au Sénégal', L.sx, L.sy + 22, { a: 'center', c: C.text, w: 600 });
    drawGauge(L);
    if (html.classList.contains('expert')) drawWaterfall(L);
  }
  function drawStation(L, losAng) {
    ctx.save(); ctx.translate(L.sx, L.sy);
    ctx.fillStyle = C.text2; ctx.fillRect(-9, -3, 18, 4);
    ctx.strokeStyle = C.text; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(0, -22); ctx.stroke();
    if (state.ant === 'fixed') {
      ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(10, -22); ctx.moveTo(-6, -27); ctx.lineTo(6, -17); ctx.stroke();
    } else {
      ctx.translate(0, -22); ctx.rotate(losAng + Math.PI);
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(28, 0); ctx.stroke();
      for (let i = 0; i < 5; i++) { const x = i * 6.5, h = 9 - i; ctx.beginPath(); ctx.moveTo(x, -h); ctx.lineTo(x, h); ctx.stroke(); }
    }
    ctx.restore();
  }
  function drawSat(x, y) {
    ctx.save(); ctx.translate(x, y);
    if (drag || hover) { ctx.strokeStyle = C.mine; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 20, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.fillStyle = '#2B4A73'; ctx.strokeStyle = C.text2; ctx.lineWidth = 1;
    ctx.fillRect(-19, -4, 11, 8); ctx.strokeRect(-19.5, -4.5, 11, 9); ctx.fillRect(8, -4, 11, 8); ctx.strokeRect(8.5, -4.5, 11, 9);
    ctx.fillStyle = '#D9DCE2'; ctx.fillRect(-7, -7, 14, 14);
    ctx.fillStyle = C.night; ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
  function drawGauge(L) {
    const lb = state.lb, x = L.W - (L.narrow ? 34 : 64), w = L.narrow ? 10 : 12;
    const rx = $('[data-rx]'), rr = rx && rx.getBoundingClientRect(), cr = cv.getBoundingClientRect();
    const top = Math.max(L.narrow ? 96 : 120, rr && rr.height && !L.narrow ? rr.bottom - cr.top + 40 : 0), bot = L.sy - (L.narrow ? 70 : 110);
    if (bot - top < 60) return;
    const max = 32, y = v => bot - (Math.max(0, Math.min(v, max)) / max) * (bot - top);
    label('Eb/N₀', x + w / 2, top - 10, { a: 'center', c: C.text });
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, top + 0.5, w, bot - top);
    for (let v = 0; v <= 30; v += 10) { ctx.fillStyle = C.text2; ctx.fillRect(x - 4, Math.round(y(v)), 4, 1); label(String(v), x - 6, y(v) + 4, { a: 'right', mono: true, s: 11 }); }
    const cy = y(lb.ebn0), c = C[lb.verdict];
    ctx.fillStyle = c; ctx.globalAlpha = 0.85; ctx.fillRect(x + 1, cy, w - 1, bot - cy); ctx.globalAlpha = 1;
    ctx.strokeStyle = C.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 3, y(lb.need)); ctx.lineTo(x + w + 3, y(lb.need)); ctx.stroke();
    if (!L.narrow) { label(`il faut ${f0(lb.need)} dB`, x - 26, y(lb.need) + 4, { a: 'right', c: C.text, s: 11 }); label(`reçu ${f1(lb.ebn0)} dB`, x - 26, cy + (Math.abs(cy - y(lb.need)) < 16 ? (cy < y(lb.need) ? -10 : 18) : 4), { a: 'right', mono: true, c, s: 12 }); }
  }
  function drawWaterfall(L) {
    const w = L.narrow ? 150 : 210, h = L.narrow ? 104 : 140;
    const x0 = L.narrow ? 12 : 16, y0 = L.narrow ? 62 : 44;
    ctx.fillStyle = C.night2; ctx.strokeStyle = C.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.rect(x0 + 0.5, y0 + 0.5, w, h); ctx.fill(); ctx.stroke();
    const px = x0 + 10, pw = w - 20, py = y0 + 26, ph = h - 46;
    const Xf = d => px + pw / 2 + (d / 10000) * (pw / 2);
    label('Fréquence reçue', x0 + 10, y0 + 17, { c: C.text, w: 600 });
    ctx.save(); ctx.strokeStyle = C.line; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(Xf(0), py); ctx.lineTo(Xf(0), py + ph); ctx.stroke(); ctx.restore();
    label('−10 kHz', Xf(-8000), py + ph + 14, { a: 'center', mono: true, s: 10 }); label('401,8 MHz', Xf(0), py + ph + 14, { a: 'center', mono: true, s: 10 }); label('+10 kHz', Xf(8000), py + ph + 14, { a: 'center', mono: true, s: 10 });
    for (let i = 1; i < state.trail.length; i++) {
      const a = state.trail[i - 1], b = state.trail[i];
      ctx.strokeStyle = C[b.v]; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(Xf(a.dop), py + a.u * ph); ctx.lineTo(Xf(b.dop), py + b.u * ph); ctx.stroke();
    }
    const dop = R.dopplerShift(state.el, state.h, state.side);
    const lam = R.centralAngleDeg(state.el, state.h) / R.centralAngleDeg(0, state.h);
    const u = state.trail.length ? state.trail[state.trail.length - 1].u : 0.5 * (1 + state.side * lam);
    ctx.fillStyle = C[state.lb.verdict]; ctx.beginPath(); ctx.arc(Xf(dop), py + u * ph, 3.5, 0, 2 * Math.PI); ctx.fill();
    label(`${sgn(dop / 1000, 1)} kHz`, Xf(dop) + (dop > 0 ? -8 : 8), py + u * ph + 4, { a: dop > 0 ? 'right' : 'left', mono: true, c: C.text, s: 11 });
  }

  /* ------------------------------------------------------------ drag the satellite along its orbit */
  let drag = false, hover = false;
  const ptr = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nearSat = (p, e) => state.satXY && Math.hypot(p[0] - state.satXY[0], p[1] - state.satXY[1]) < (e && S.grabRadius ? S.grabRadius(e, 28) : 28);
  function elFromPointer(p) {
    const L = layout();
    let lam = Math.atan2(p[0] - L.cx, L.cy - p[1]) * 180 / Math.PI; // central angle, sign = side
    const lamMax = R.centralAngleDeg(0, state.h);
    lam = Math.max(-lamMax, Math.min(lamMax, lam));
    state.side = lam < 0 ? -1 : 1;
    return Math.round(R.elevationFromCentralAngle(Math.abs(lam), state.h) * 10) / 10;
  }
  cv.addEventListener('pointerdown', e => {
    const p = ptr(e); if (!nearSat(p, e)) return;
    drag = true; cv.setPointerCapture(e.pointerId); stopPass(); cv.style.cursor = 'grabbing'; e.preventDefault();
  });
  cv.addEventListener('pointermove', e => {
    const p = ptr(e);
    if (drag) { elR.set(Math.max(0, Math.min(90, elFromPointer(p)))); return; }
    const h = nearSat(p); if (h !== hover) { hover = h; cv.style.cursor = h ? 'grab' : ''; draw(); }
  });
  const endDrag = () => { if (drag) { drag = false; cv.style.cursor = hover ? 'grab' : ''; draw(); } };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  /* ------------------------------------------------------------ loop: runs only when needed, paused off screen */
  let raf = 0, visible = true;
  function loop(t) {
    raf = 0;
    const dt = Math.min((t - last) / 1000, 0.1); last = t;
    if (state.passing) stepPass(dt);
    phase = t / 1000;
    if (state.passing || !reduced()) draw();
    if (visible && (state.passing || !reduced())) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(loop); } }
  if (window.GLMotion && GLMotion.whenVisible) GLMotion.whenVisible(sceneEl, () => { visible = true; kick(); }, () => { visible = false; if (raf) cancelAnimationFrame(raf); raf = 0; });
  if (window.GLMotion && GLMotion.onChange) GLMotion.onChange(() => { draw(); kick(); });

  /* ------------------------------------------------------------ toolbar, keys, palette and status bar (GLSim.mount, lot G) */
  const SPEEDS = [48, 24, 12, 6, 3]; // seconds of animation for one pass
  function send() {
    const yagi = state.ant === 'yagi';
    return { field: 'ground.ant', value: state.ant, label: yagi ? 'Antenne Yagi qui suit' : 'Antenne fixe', from: 'sims/signal.html', why: `Réglée dans la simulation du signal : marge ${sgn(state.lb.margin, 1)} dB à ${f1(state.el)}°, ${state.env === 'city' ? 'en ville' : 'au calme'}.` };
  }
  if (S.mount) ctl = S.mount({
    play: { toggle: () => { if (state.passing) stopPass(); else startPass(); }, playing: () => state.passing },
    reset: () => { stopPass(); state.passT = 0; state.trail = []; state.side = -1; elR.set(30); },
    step: d => { stopPass(); elR.set(Math.max(0, Math.min(90, Math.round((state.el + d) * 10) / 10))); },
    speed: { values: [1, 2, 4, 8, 16], index: 2, set: i => { state.animS = SPEEDS[i]; } },
    send,
  });
  document.querySelectorAll('[data-expert-toggle]').forEach(i => i.addEventListener('change', () => { draw(); }));

  ready = true;
  update();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw());
  setInterval(() => { if (visible) renderRx(); }, reduced() ? 1200 : 400);
  kick();
  window.GLSignalTest = { state, elR, startPass, ch, budget };

  /* ------------------------------------------------------------ ?demo=1 : short automatic sequence for screenshots */
  if (q.get('demo') === '1') {
    const steps = [() => elR.set(8), () => elR.set(11.8), () => $('[data-env] [data-value="city"]').click(), () => elR.set(19.1), () => startPass()];
    let i = 0; const next = () => { if (i < steps.length) { steps[i++](); setTimeout(next, 900); } };
    setTimeout(next, 300);
  }
})();
