/* Simulation « La vie de GaindéSat-1A » (id: vie-1a, progress id vie1a) — v7 instrument (agent G2).
 * Orbital decay read from the 280 published TLEs. Two views ([data-view], GLSim.mount): « Courbe » (2d, SVG chart)
 * and « En orbite » (3d: GLScene replays the orbit with the TLE nearest to the cursor; without WebGL, a to-scale
 * drawing of the Earth and the mean orbit). Address parameters (bounded, never complete a challenge, used only after
 * the bet): ?from=AAAA-MM-JJ&to=AAAA-MM-JJ zoom the real curve (2024-08-16..2026-03-01, at least 20 days).
 * Prediction first: the student places a bet on the re-entry date, then the real curve is drawn.
 * Engine: GLDecay (core/decay.js, tests/unit/decay.test.js). Data: window.GL_TLES (data/mission_data.js).
 * Chart: inline SVG, colours only through CSS classes (sim-vie1a.css) that use the base.css tokens.
 */
(function () {
  'use strict';
  const D = window.GLDecay, S = window.GLSim;
  const $ = s => document.querySelector(s) || Array.from(document.querySelectorAll('template')).map(t => t.content.querySelector(s)).find(Boolean) || null;
  const app = $('.v1-app');
  const NS = 'http://www.w3.org/2000/svg';
  const DAY = D.DAY;
  const NBSP = String.fromCharCode(0xa0);
  const f0 = n => S.fmt(n, 0), f1 = n => S.fmt(n, 1), f2 = n => S.fmt(n, 2);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- data (everything below is computed from the TLEs)
  const SER = D.series(window.GL_TLES || []);
  if (SER.length < 2) return;
  const LAUNCH = Date.UTC(2024, 7, 16);              // 16/08/2024, UN-SPIDER (cited on the page)
  const T0 = SER[0].t, T1 = SER[SER.length - 1].t;   // first TLE, last published position
  const REVS_END = D.revsAt(SER, T1);
  const LIFE = D.durationParts(LAUNCH, T1);
  const THRESH = 1;                                  // km/day, 'chute' challenge
  const RATE_W = 7;                                  // days, window of the descent rate
  const T_CROSS = D.firstCrossing(SER, THRESH, RATE_W);
  const RATES = [];
  for (let t = T0; t < T1; t += DAY / 2) RATES.push({ t, v: D.descentRate(SER, t, RATE_W) });
  RATES.push({ t: T1, v: D.descentRate(SER, T1, RATE_W) });
  const RATE_MAX = Math.max(...RATES.map(r => r.v));
  const RATE_CLIP = 4;                               // km/day shown on the lower plot; above, an arrow gives the value

  // ---- dates in French (UTC)
  const pad = n => String(n).padStart(2, '0');
  const dmy = t => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  const hm = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const monthYear = t => { const d = new Date(t); return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  const fr = s => s.replace(/ ([:;!?])/g, NBSP + '$1');
  const plural = (n, w) => `${n}${NBSP}${w}${n > 1 && !w.endsWith('s') ? 's' : ''}`;
  const lifeTxt = p => p.months ? `${plural(p.months, 'mois')}${p.days ? ' et ' + plural(p.days, 'jour') : ''}` : plural(p.days, 'jour');

  // ---- static text filled from the data
  const srcCount = {};
  (window.GL_TLES || []).forEach(x => { const k = /space-track/i.test(x.src) ? 'Space-Track' : /satnogs/i.test(x.src) ? 'CelesTrak/SatNOGS' : 'CelesTrak'; srcCount[k] = (srcCount[k] || 0) + 1; });
  const setTxt = (sel, v) => { const e = $(sel); if (e) e.textContent = v; };
  setTxt('[data-n-tle]', String(SER.length));
  setTxt('[data-first-date]', dmy(T0));
  setTxt('[data-last-date]', dmy(T1));
  setTxt('[data-last-time]', hm(T1));
  setTxt('[data-rev0]', f0(SER[0].rev));
  setTxt('[data-rev-last]', f0(SER[SER.length - 1].rev));
  setTxt('[data-src-count]', Object.entries(srcCount).map(([k, n]) => `${n} via ${k}`).join(', '));
  setTxt('[data-t-first]', 'premier TLE, ' + dmy(T0));
  setTxt('[data-t-last]', 'dernière position, ' + dmy(T1));

  // ---- challenges
  const ch = S.challenges('vie1a', [
    { id: 'chute', title: 'Trouve quand la chute s\'emballe', hint: `Le moment où il perd plus de ${THRESH}${NBSP}km par jour pour la première fois`, points: 10 },
    { id: 'rentree', title: 'Va à sa dernière position connue', hint: 'Juste avant sa rentrée dans l\'atmosphère', points: 10 },
    { id: 'tours', title: 'Combien de tours a-t-il faits ?', hint: 'Lis le compteur de tours tout au bout', points: 20 },
  ], $('[data-challenges]'));

  // ---- state
  const st = { phase: 'pari', bet: null, t: T0, anim: 1 };

  // ---- SVG chart
  const svg = $('[data-chart]'), box = $('[data-chart-box]');
  let G = null; // geometry of the last layout
  const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const txt = (parent, x, y, s, cls, anchor) => { const e = el('text', { x, y, class: cls || 'v1-lab', 'text-anchor': anchor || 'start' }, parent); e.textContent = s; return e; };

  const qp = S.parseParams ? S.parseParams(location.search, { from: { type: 'date', min: '2024-08-16', max: '2026-03-01' }, to: { type: 'date', min: '2024-08-16', max: '2026-03-01' } }).values : {};
  const ZOOM = (() => {
    const a = qp.from ? Date.parse(qp.from + 'T00:00:00Z') : LAUNCH, b = qp.to ? Date.parse(qp.to + 'T00:00:00Z') : Date.UTC(2026, 2, 1);
    return (qp.from || qp.to) && b - a >= 20 * DAY ? [a, b] : null;
  })();
  function domain() {
    if (st.phase === 'pari') return [LAUNCH, Date.UTC(2034, 7, 16)];
    return ZOOM || [LAUNCH, Date.UTC(2026, 2, 1)];
  }

  function layout() {
    const r = box.getBoundingClientRect();
    const W = Math.max(280, r.width), H = Math.max(240, r.height);
    const phone = W < 560;
    const m = { l: phone ? 40 : 54, r: phone ? 12 : 22, t: 30, b: 28 };
    const showRate = st.phase !== 'pari';
    const gap = showRate ? 34 : 0;
    const inner = H - m.t - m.b - gap;
    const hA = showRate ? Math.round(inner * 0.7) : inner;
    const [d0, d1] = domain();
    const x = t => m.l + (t - d0) / (d1 - d0) * (W - m.l - m.r);
    const tOfX = px => d0 + (px - m.l) / (W - m.l - m.r) * (d1 - d0);
    const yA = h => m.t + (1 - h / 550) * hA;           // altitude 0 .. 550 km
    const rTop = m.t + hA + gap, rH = inner - hA;
    const rMax = RATE_CLIP;
    const yR = v => rTop + (1 - Math.min(v, rMax) / rMax) * rH;
    G = { W, H, m, x, tOfX, yA, yR, rTop, rH, rMax, hA, phone, d0, d1, showRate };
  }

  function axisMonths(g) {
    const { d0, d1 } = G;
    const years = (d1 - d0) / (365.25 * DAY);
    const d = new Date(d0);
    let y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1;
    const stepM = years > 4 ? (G.phone ? 24 : 12) : (G.phone ? 6 : 3);
    for (; ; mo++) {
      if (mo > 11) { mo = 0; y++; }
      const t = Date.UTC(y, mo, 1); if (t > d1) break;
      const major = stepM >= 12 ? mo === 0 && (y % (stepM / 12) === 0) : mo % stepM === 0;
      const xx = G.x(t);
      el('line', { x1: xx, x2: xx, y1: G.m.t, y2: G.m.t + G.hA, class: major ? 'v1-grid' : 'v1-grid v1-grid-minor' }, g);
      if (G.showRate) el('line', { x1: xx, x2: xx, y1: G.rTop, y2: G.rTop + G.rH, class: major ? 'v1-grid' : 'v1-grid v1-grid-minor' }, g);
      if (major) {
        const yb = (G.showRate ? G.rTop + G.rH : G.m.t + G.hA) + 18;
        txt(g, xx, yb, stepM >= 12 ? String(y) : (mo === 0 ? String(y) : MOIS_C[mo]), 'v1-lab v1-mono', 'middle');
      }
    }
  }

  function draw() {
    if (!G) layout();
    svg.setAttribute('viewBox', `0 0 ${G.W} ${G.H}`);
    svg.setAttribute('width', G.W); svg.setAttribute('height', G.H);
    svg.textContent = '';
    const defs = el('defs', {}, svg);
    const mk = (id, cls) => { const mm = el('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs); el('path', { d: 'M0,1 L9,5 L0,9 Z', class: cls }, mm); };
    mk('v1-arr', 'v1-arrhead'); mk('v1-arr-bet', 'v1-arrhead-bet');
    const clip = el('clipPath', { id: 'v1-clip' }, defs);
    el('rect', { x: G.m.l, y: 0, width: G.W - G.m.l - G.m.r, height: G.H }, clip);
    const g = el('g', { 'clip-path': ZOOM && st.phase !== 'pari' ? 'url(#v1-clip)' : null }, svg);
    if (!(ZOOM && st.phase !== 'pari')) g.removeAttribute('clip-path');
    const { m, W, x, yA, hA } = G;

    // contour-like altitude lines, labelled on the line
    for (let h = 0; h <= 550; h += 50) {
      const y = yA(h);
      el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: h % 100 ? 'v1-grid v1-grid-minor' : 'v1-grid' }, g);
      if (h % 100 === 0) txt(g, m.l - 6, y + 4, h ? String(h) : '0', 'v1-lab v1-mono', 'end');
    }
    txt(g, m.l, m.t - 12, 'altitude moyenne (km)', 'v1-lab');
    axisMonths(g);
    el('line', { x1: m.l, x2: W - m.r, y1: yA(0), y2: yA(0), class: 'v1-axis' }, g);

    // launch
    const xl = x(LAUNCH);
    el('line', { x1: xl, x2: xl, y1: m.t, y2: m.t + hA, class: 'v1-axis' }, g);

    if (st.phase === 'pari') drawBetPhase(g); else drawReal(g);
  }

  function drawBetPhase(g) {
    const { m, x, yA, hA, W } = G;
    // what is known before the bet: the first published orbit
    const x0 = x(T0), y0 = yA(SER[0].h);
    el('circle', { cx: x0, cy: y0, r: 4.5, class: 'v1-pt-start' }, g);
    txt(g, x0 + 10, y0 - 10, G.phone ? `premier TLE : ${f0(SER[0].h)}${NBSP}km` : `premier TLE : ${f0(SER[0].h)}${NBSP}km, ${dmy(T0)}`, 'v1-lab v1-lab-ink');
    txt(g, x(LAUNCH) + 6, m.t + hA - 8, 'lancement 16/08/2024', 'v1-lab');
    if (st.bet == null) {
      txt(g, (m.l + W - m.r) / 2, yA(275), 'Clique sur la date où tu penses qu\'il retombe', 'v1-lab v1-lab-big', 'middle');
      return;
    }
    const xb = x(st.bet);
    el('path', { d: `M${x0},${y0} C${x0 + (xb - x0) * 0.6},${y0} ${xb - 4},${yA(250)} ${xb},${yA(0)}`, class: 'v1-bet-curve' }, g);
    el('line', { x1: xb, x2: xb, y1: m.t, y2: yA(0), class: 'v1-bet-line' }, g);
    el('circle', { cx: xb, cy: yA(0), r: 6, class: 'v1-bet-dot' }, g);
    const right = xb < W - 150;
    txt(g, xb + (right ? 8 : -8), yA(300), `ton pari : ${monthYear(st.bet)}`, 'v1-lab v1-lab-bet', right ? 'start' : 'end');
    // dimension line: time in orbit according to the bet
    const yc = yA(0) - 34;
    el('line', { x1: x(LAUNCH) + 1, x2: xb - 1, y1: yc, y2: yc, class: 'v1-cote v1-cote-bet', 'marker-start': 'url(#v1-arr-bet)', 'marker-end': 'url(#v1-arr-bet)' }, g);
    const mo = Math.round((st.bet - LAUNCH) / (30.4375 * DAY));
    txt(g, (x(LAUNCH) + xb) / 2, yc - 6, mo >= 120 ? '10 ans ou plus' : plural(mo, 'mois'), 'v1-lab v1-lab-bet', 'middle');
  }

  function drawReal(g) {
    const { m, x, yA, yR, hA, W, rTop, rH, rMax } = G;
    const tEnd = T0 + (T1 - T0) * st.anim;

    // altitude curve (every TLE, linear between them)
    let d = '';
    for (const p of SER) { if (p.t > tEnd) break; d += (d ? 'L' : 'M') + x(p.t).toFixed(1) + ',' + yA(p.h).toFixed(1); }
    if (st.anim < 1) d += (d ? 'L' : 'M') + x(tEnd).toFixed(1) + ',' + yA(D.altitudeAt(SER, tEnd)).toFixed(1);
    el('path', { d, class: 'v1-curve' }, g);
    if (st.anim >= 1 && !G.phone) for (const p of SER) el('line', { x1: x(p.t), x2: x(p.t), y1: yA(0) - 4, y2: yA(0), class: 'v1-tick-tle' }, g);
    if (st.anim >= 1) txt(g, x(T0) + 4, yA(0) - 8, `${SER.length} TLE`, 'v1-lab');

    // last published position
    if (st.anim >= 1) {
      const xe = x(T1), ye = yA(SER[SER.length - 1].h), near = xe - x(st.t) < 40;
      el('circle', { cx: xe, cy: ye, r: 4, class: 'v1-pt-end' }, g);
      if (!near) txt(g, xe - 10, ye + 4, G.phone ? 'dernière position' : `dernière position publiée ${dmy(T1)}`, 'v1-lab v1-lab-ink', 'end');
    }

    // the bet
    if (st.bet != null) {
      const xb = x(Math.min(st.bet, G.d1));
      if (st.bet <= G.d1) {
        el('line', { x1: xb, x2: xb, y1: m.t, y2: yA(0), class: 'v1-bet-line' }, g);
        const right = xb < W - 150;
        txt(g, xb + (right ? 6 : -6), m.t + 14, `ton pari : ${monthYear(st.bet)}`, 'v1-lab v1-lab-bet', right ? 'start' : 'end');
      } else {
        const yb = m.t + 14;
        el('line', { x1: W - m.r - 70, x2: W - m.r - 1, y1: yb + 8, y2: yb + 8, class: 'v1-cote v1-cote-bet', 'marker-end': 'url(#v1-arr-bet)' }, g);
        txt(g, W - m.r, yb, `ton pari : ${monthYear(st.bet)}`, 'v1-lab v1-lab-bet', 'end');
      }
    }

    // descent rate plot
    txt(g, m.l, rTop - 8, 'descente (km par jour)', 'v1-lab');
    for (const v of [0, rMax / 2, rMax]) {
      el('line', { x1: m.l, x2: W - m.r, y1: yR(v), y2: yR(v), class: v ? 'v1-grid v1-grid-minor' : 'v1-axis' }, g);
      txt(g, m.l - 6, yR(v) + 4, f0(v), 'v1-lab v1-mono', 'end');
    }
    let dr = '';
    for (const r of RATES) { if (r.t > tEnd) break; dr += (dr ? 'L' : 'M') + x(r.t).toFixed(1) + ',' + yR(r.v).toFixed(1); }
    el('path', { d: dr, class: 'v1-rate' }, g);
    if (st.anim >= 1 && RATE_MAX > rMax) {
      const tOut = RATES.find(r => r.v > rMax).t, xo = x(tOut);
      el('line', { x1: xo, x2: xo, y1: rTop + 10, y2: rTop - 2, class: 'v1-cote', 'marker-end': 'url(#v1-arr)' }, g);
      if (st.t < tOut - 20 * DAY) txt(g, xo - 8, rTop + 10, G.phone ? `jusqu'à ${f0(RATE_MAX)} km/jour` : `sort du cadre, jusqu'à ${f0(RATE_MAX)} km/jour`, 'v1-lab v1-lab-ink', 'end');
    }
    el('line', { x1: m.l, x2: W - m.r, y1: yR(THRESH), y2: yR(THRESH), class: 'v1-thresh' }, g);
    txt(g, m.l + 6, yR(THRESH) - 5, `${THRESH} km/jour`, 'v1-lab v1-lab-ink');

    if (st.anim < 1) return;
    drawCursor(g);
  }

  function drawCursor(g) {
    const { m, x, yA, yR, hA, W, rTop, rH } = G;
    const t = st.t, h = D.altitudeAt(SER, t), xc = x(t), yc = yA(h);
    el('line', { x1: xc, x2: xc, y1: m.t, y2: rTop + rH, class: 'v1-cursor' }, g);
    // reference: first mean altitude
    const y0 = yA(SER[0].h);
    el('line', { x1: x(T0), x2: W - m.r, y1: y0, y2: y0, class: 'v1-ref' }, g);
    // vertical dimension line: altitude lost since the first TLE
    const lost = SER[0].h - h;
    const side = xc > W - 110 ? -1 : 1, xd = xc + side * 14;
    if (yc - y0 > 16) {
      el('line', { x1: xd, x2: xd, y1: y0 + 1, y2: yc - 1, class: 'v1-cote', 'marker-start': 'url(#v1-arr)', 'marker-end': 'url(#v1-arr)' }, g);
      el('line', { x1: xc, x2: xd + side * 4, y1: yc, y2: yc, class: 'v1-cote-ext' }, g);
      txt(g, xd + side * 6, (y0 + yc) / 2 + 4, `−${f0(lost)} km`, 'v1-lab v1-lab-ink v1-mono', side > 0 ? 'start' : 'end');
    }
    // horizontal dimension line: days since launch
    const yt = m.t + hA - 22, xl = x(LAUNCH);
    if (xc - xl > 30) {
      el('line', { x1: xl + 1, x2: xc - 1, y1: yt, y2: yt, class: 'v1-cote', 'marker-start': 'url(#v1-arr)', 'marker-end': 'url(#v1-arr)' }, g);
      txt(g, (xl + xc) / 2, yt - 6, `${f0(Math.floor((t - LAUNCH) / DAY))} jours`, 'v1-lab v1-lab-ink v1-mono', 'middle');
    }
    el('circle', { cx: xc, cy: yc, r: 6.5, class: 'v1-handle' }, g);
    const rv = D.descentRate(SER, t, RATE_W);
    el('circle', { cx: xc, cy: yR(rv), r: 4.5, class: 'v1-handle' }, g);
    const lab = `${rv < 1 ? f2(rv) : f1(rv)} km/jour`;
    txt(g, xc + side * 9, Math.max(rTop + 12, yR(rv) - 7), rv > G.rMax ? lab + ' (hors cadre)' : lab, 'v1-lab v1-lab-ink v1-mono', side > 0 ? 'start' : 'end');
  }

  // ---- readouts, accessible description, challenges
  const R = { date: $('[data-r-date]'), alt: $('[data-r-alt]'), n: $('[data-r-n]'), revs: $('[data-r-revs]') };
  const desc = $('[data-chart-desc]');
  function readouts() {
    const t = st.t, h = D.altitudeAt(SER, t), n = D.meanMotionAt(SER, t), rv = D.descentRate(SER, t, RATE_W), revs = D.revsAt(SER, t);
    R.date.textContent = dmy(t);
    R.alt.textContent = f0(h);
    R.n.textContent = f2(n);
    R.revs.textContent = f0(Math.floor(revs));
    $('[data-time-out]').textContent = dmy(t);
    timeIn.setAttribute('aria-valuetext', `${dmy(t)} : altitude ${f0(h)} km, ${f2(n)} tours par jour, ${f0(Math.floor(revs))} tours depuis le lancement, descente ${f2(rv)} km par jour`);
    desc.textContent = `Altitude moyenne de GaindéSat-1A : ${f0(SER[0].h)} km le ${dmy(T0)}, ${f0(SER[SER.length - 1].h)} km le ${dmy(T1)}, dernière position publiée. La descente passe de ${f2(RATES[0].v)} km par jour au début à ${f1(RATES[RATES.length - 1].v)} km par jour à la fin. Curseur : ${dmy(t)}, ${f0(h)} km.`;
    const xbox = $('[data-expert-box]');
    if (xbox) {
      const w = n * 2 * Math.PI / 86400, a = h + D.RE;
      xbox.innerHTML = `<span class="k">n</span> = ${f2(n)} tours/jour → ω = 2πn / 86 400 = <span class="v">${S.fmt(w * 1e3, 4)} × 10<sup>−3</sup> rad/s</span><br>` +
        `<span class="k">a</span> = (GM / ω²)<sup>1/3</sup> = <span class="v">${f1(a)} km</span><br>` +
        `<span class="k">altitude</span> = a − 6 378,1 = <span class="v">${f1(h)} km</span><br>` +
        `<span class="k">tours</span> = ${f0(SER[0].rev)} + Σ n × Δt = <span class="v">${f1(revs)}</span>`;
    }
    // challenges
    if (st.phase === 'reel' && st.anim >= 1) {
      if (T_CROSS != null && t >= T_CROSS - 4 * DAY && t <= T_CROSS + 21 * DAY) ch.complete('chute');
      if (t >= T1) ch.complete('rentree');
    }
    status(); sync3d();
  }
  function status() {
    if (!S.status) return;
    if (st.phase === 'pari') { S.status(['pari', st.bet == null ? 'à placer' : monthYear(st.bet)], `${SER.length} TLE publiés · GLDecay`); return; }
    const t = st.t;
    S.status([dmy(t), `h ${f0(D.altitudeAt(SER, t))} km`, `n ${f2(D.meanMotionAt(SER, t))} tours/j`, `${f0(Math.floor(D.revsAt(SER, t)))} tours`, `−${f2(D.descentRate(SER, t, RATE_W))} km/j`], `${SER.length} TLE publiés · GLDecay`);
  }

  // ---- bet controls
  const betIn = $('#pari'), betOut = $('[data-bet-out]'), betGo = $('[data-bet-go]'), betText = $('[data-bet-text]');
  const monthsToT = mo => LAUNCH + mo * 30.4375 * DAY;
  function setBet(mo, fromSlider) {
    mo = Math.max(1, Math.min(120, Math.round(mo)));
    if (!fromSlider) { betIn.value = mo; betIn.style.setProperty('--p', ((mo - 1) / 119 * 100) + '%'); }
    st.bet = monthsToT(mo);
    betOut.textContent = mo >= 120 ? '10 ans ou plus' : monthYear(st.bet);
    betIn.setAttribute('aria-valuetext', mo >= 120 ? '10 ans ou plus après le lancement' : `${monthYear(st.bet)}, ${plural(mo, 'mois')} après le lancement`);
    betGo.disabled = false;
    status();
    betText.innerHTML = fr(mo >= 120 ? 'Ton pari : il reste en orbite <b>10 ans ou plus</b>.' : `Ton pari : il retombe en <b>${monthYear(st.bet)}</b>, ${plural(mo, 'mois')} après son lancement.`);
    draw();
  }
  S.range(betIn, null, () => '', v => { if (st.phase === 'pari' && G) setBet(v, true); });
  betOut.textContent = 'à placer';

  // ---- time cursor
  const timeIn = $('#temps');
  const SPAN_D = Math.ceil((T1 - T0) / DAY);
  timeIn.max = SPAN_D;
  const valToT = v => Math.min(T1, T0 + v * DAY);
  S.range(timeIn, null, () => '', v => { st.t = valToT(v); if (st.phase === 'reel') { readouts(); draw(); } });
  function setTime(t) {
    st.t = Math.max(T0, Math.min(T1, t));
    timeIn.value = st.t >= T1 ? SPAN_D : Math.round((st.t - T0) / DAY);
    timeIn.style.setProperty('--p', (timeIn.value / SPAN_D * 100) + '%');
    readouts(); draw();
  }

  // ---- pointer on the chart: bet before, time cursor after
  let dragging = false;
  function pointer(e) {
    const r = svg.getBoundingClientRect();
    const t = G.tOfX(e.clientX - r.left);
    if (st.phase === 'pari') setBet((t - LAUNCH) / (30.4375 * DAY));
    else if (st.anim >= 1) setTime(t);
  }
  svg.addEventListener('pointerdown', e => { dragging = true; svg.setPointerCapture(e.pointerId); pointer(e); });
  svg.addEventListener('pointermove', e => { if (dragging) pointer(e); });
  const stop = () => { dragging = false; };
  svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop);

  // ---- phases
  const verdictText = $('[data-verdict-text]'), verdict = $('[data-verdict]');
  function reveal() {
    if (st.bet == null) return;
    st.phase = 'reel'; app.dataset.phase = 'reel';
    $('[data-bet-card]').hidden = true; $('[data-bet-ctrl]').hidden = true; $('[data-bet-strip]').hidden = true;
    $('[data-verdict-card]').hidden = false; $('[data-tours-card]').hidden = false;
    $('[data-reads]').hidden = false; $('[data-time-ctrl]').hidden = false;
    const betMo = Math.round((st.bet - LAUNCH) / (30.4375 * DAY));
    const realMo = LIFE.months + LIFE.days / 30.4375;
    const diff = betMo >= 120 ? null : Math.round(betMo - realMo);
    const realTxt = `Sa dernière position a été publiée le <b>${dmy(T1)}</b>, ${lifeTxt(LIFE)} après son lancement. Sa rentrée dans l'atmosphère est annoncée le même jour.`;
    let head, cls;
    if (diff === null) { head = 'Tu pensais qu\'il resterait 10 ans ou plus.'; cls = 'ko'; }
    else if (Math.abs(diff) <= 2) { head = `Bien vu : ton pari (${monthYear(st.bet)}) tombe à ${plural(Math.abs(diff), 'mois')} près.`; cls = 'ok'; }
    else if (diff > 0) { head = `Ton pari (${monthYear(st.bet)}) était ${plural(diff, 'mois')} trop tard : il est tombé plus vite que tu ne pensais.`; cls = 'warn'; }
    else { head = `Ton pari (${monthYear(st.bet)}) était ${plural(-diff, 'mois')} trop tôt : il a tenu plus longtemps que tu ne pensais.`; cls = 'warn'; }
    verdict.dataset.state = cls;
    verdictText.innerHTML = fr(`${head} ${realTxt}`);
    layout();
    st.t = T0; setTime(T0);
    if (reduce) { st.anim = 1; draw(); readouts(); return; }
    st.anim = 0;
    const start = performance.now(), DUR = 2200;
    (function step(now) {
      st.anim = Math.min(1, (now - start) / DUR);
      st.t = T0 + (T1 - T0) * st.anim;
      draw();
      if (st.anim < 1) requestAnimationFrame(step); else setTime(T0);
    })(start);
  }
  betGo.addEventListener('click', reveal);
  $('[data-bet-again]').addEventListener('click', () => {
    st.phase = 'pari'; app.dataset.phase = 'pari'; st.anim = 1;
    $('[data-bet-card]').hidden = false; $('[data-bet-ctrl]').hidden = false; $('[data-bet-strip]').hidden = false;
    $('[data-verdict-card]').hidden = true; $('[data-tours-card]').hidden = true;
    $('[data-reads]').hidden = true; $('[data-time-ctrl]').hidden = true;
    layout(); draw(); betIn.focus();
  });

  // ---- 'tours' answer
  const toursMsg = $('[data-tours-msg]');
  $('[data-tours-form]').addEventListener('submit', e => {
    e.preventDefault();
    const v = parseFloat(String($('#tours-in').value).replace(/\s/g, '').replace(',', '.'));
    toursMsg.className = 'ins-fb';
    if (!isFinite(v)) { toursMsg.textContent = 'Écris un nombre.'; return; }
    if (Math.abs(v - REVS_END) <= 10) {
      toursMsg.classList.add('ok');
      toursMsg.textContent = fr(`Oui : environ ${f0(Math.round(REVS_END))} tours de la Terre en ${lifeTxt(LIFE)}. Le compteur publié dans son dernier TLE indique ${f0(SER[SER.length - 1].rev)} : notre calcul tombe à quelques tours près.`);
      ch.complete('tours');
    } else if (st.t < T1 && Math.abs(v - D.revsAt(SER, st.t)) <= 10) {
      toursMsg.classList.add('ko');
      toursMsg.textContent = fr(`C'est le nombre au ${dmy(st.t)}. Amène d'abord le curseur tout au bout, sur la dernière position.`);
    } else {
      toursMsg.classList.add('ko');
      toursMsg.textContent = fr('Pas tout à fait : mets le curseur sur la dernière position et lis la case « Tours depuis le lancement ».');
    }
  });

  /* ---- « En orbite »: GLScene with the real TLEs (status « ended »), or a to-scale flat drawing */
  let view = '2d', scene = null, sceneTried = false, flown = false;
  const globeEl = $('[data-v1-globe]'), noteEl = $('[data-v1-globe-note]');
  function tryScene() {
    if (scene) return true;
    if (sceneTried) return false;
    sceneTried = true;
    try {
      if (!window.GLScene || !GLScene.create || (GLScene.supported && !GLScene.supported())) return false;
      scene = GLScene.create(globeEl, { quality: 'auto', label: 'L’orbite de GaindéSat-1A à la date du curseur', zoom: true });
      scene.setEarth({ night: true, clouds: false, terminator: true, senegal: true });
      scene.setOrbit('gaindesat-1a', { kind: 'tle', tles: window.GL_TLES }, { status: 'ended', track: true, label: 'GaindéSat-1A' });
      return true;
    } catch (e) { scene = null; return false; }
  }
  function setView(m) {
    view = m;
    const three = m === '3d' && tryScene();
    app.dataset.globe = m === '3d' ? (three ? '3d' : 'flat') : '';
    globeEl.hidden = m !== '3d';
    noteEl.hidden = m !== '3d';
    if (scene) { if (three) scene.resume(); else scene.pause(); }
    sync3d();
  }
  function sync3d() {
    if (view !== '3d') return;
    const t = st.phase === 'pari' ? T0 : st.t, h = D.altitudeAt(SER, t), n = D.meanMotionAt(SER, t);
    noteEl.textContent = fr(`${dmy(t)} : altitude moyenne ${f0(h)} km, ${f2(n)} tours par jour. ${st.phase === 'pari' ? 'Place ton pari pour faire avancer le temps.' : 'Rejeu à partir des TLE publiés, pas du direct.'}`);
    if (scene) {
      scene.setTime(t);
      if (!flown) { flown = true; const p = scene.flyTo({ lat: 12, lon: -16, altKm: 24000 }, { ms: 900 }); if (p && p.catch) p.catch(() => {}); }
      return;
    }
    // flat drawing to scale: Earth, 100 km line (Kármán), first orbit, orbit at the cursor
    const r = globeEl.getBoundingClientRect(), W = Math.max(200, r.width), H = Math.max(200, r.height);
    const R0 = 6378.1, k = Math.min(W, H - 60) / 2 / (R0 + 600) , cx = W / 2, cy = (H + 40) / 2;
    const ring = (rad, cls) => `<circle cx="${cx}" cy="${cy}" r="${(rad * k).toFixed(1)}" class="${cls}"/>`;
    const zoomR = 220; // magnifier: the last 600 km, 1 px = (600 / zoomR) km
    globeEl.innerHTML = `<svg class="v1-flat" viewBox="0 0 ${W} ${H}" role="img" aria-label="Dessin à l’échelle : la Terre et l’orbite moyenne de GaindéSat-1A le ${dmy(t)}, à ${f0(h)} km.">
      ${ring(R0, 'v1f-earth')}${ring(R0 + 100, 'v1f-karman')}${ring(R0 + SER[0].h, 'v1f-first')}${ring(R0 + h, 'v1f-now')}
      <g class="v1f-zoom" transform="translate(${W - 24 - zoomR},${48})">
        <rect width="${zoomR}" height="${zoomR * 0.62}" class="v1f-box"/>
        ${[0, 100, 200, 300, 400, 500].map(a => `<line x1="0" x2="${zoomR}" y1="${(zoomR * 0.62 - 12 - a / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" y2="${(zoomR * 0.62 - 12 - a / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" class="${a === 100 ? 'v1f-karman' : a ? 'v1f-grid' : 'v1f-ground'}"/><text x="6" y="${(zoomR * 0.62 - 16 - a / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" class="v1f-lab">${a} km</text>`).join('')}
        <line x1="60" x2="${zoomR - 8}" y1="${(zoomR * 0.62 - 12 - SER[0].h / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" y2="${(zoomR * 0.62 - 12 - SER[0].h / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" class="v1f-first"/>
        <line x1="60" x2="${zoomR - 8}" y1="${(zoomR * 0.62 - 12 - h / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" y2="${(zoomR * 0.62 - 12 - h / 600 * (zoomR * 0.62 - 24)).toFixed(1)}" class="v1f-now"/>
      </g>
      <text x="16" y="${H - 14}" class="v1f-lab">Dessin à l’échelle (WebGL indisponible) · trait plein : orbite au curseur · tirets : premier TLE · pointillés : 100 km</text>
    </svg>`;
  }

  // ---- toolbar (GLSim.mount): replay of the fall, steps, reset, views
  let playing = false, playRaf = 0, lastTs = 0;
  function playLoop(ts) {
    if (!playing) return;
    const dt = lastTs ? Math.min(100, ts - lastTs) : 16; lastTs = ts;
    const next = st.t + dt / 1000 * 40 * DAY; // 40 days per second
    setTime(next);
    if (st.t >= T1) { setPlaying(false); return; }
    playRaf = requestAnimationFrame(playLoop);
  }
  function setPlaying(on) {
    playing = on && st.phase === 'reel' && st.anim >= 1;
    cancelAnimationFrame(playRaf); lastTs = 0;
    if (playing) { if (st.t >= T1) setTime(T0); playRaf = requestAnimationFrame(playLoop); }
    if (ctl) ctl.refresh();
  }
  const ctl = S.mount ? S.mount({
    play: { toggle: () => setPlaying(!playing), playing: () => playing },
    reset: () => { setPlaying(false); if (st.phase === 'reel') setTime(T0); },
    step: d => {
      setPlaying(false);
      if (st.phase === 'pari') setBet((st.bet == null ? 60 : Math.round((st.bet - LAUNCH) / (30.4375 * DAY))) + d);
      else if (st.anim >= 1) setTime(st.t + d * DAY);
    },
    view: { set: setView },
  }) : null;

  // ---- start
  new ResizeObserver(() => { layout(); draw(); if (view === '3d' && !scene) sync3d(); }).observe(box);
  layout(); draw(); status();
  if (ctl) ctl.view(/[?&]vue=3d/.test(location.search) ? '3d' : '2d');
  window.GLVie1aTest = { setBet: mo => setBet(mo), reveal, setTime, st, T0, T1, T_CROSS, REVS_END, view: m => ctl && ctl.view(m), scene: () => scene };
})();
// ?demo=pari|reel|chute|fin : fixed states for screenshots and visual review.
(function () {
  const m = /[?&]demo=(\w+)/.exec(location.search); if (!m || !window.GLVie1aTest) return;
  const V = window.GLVie1aTest;
  V.setBet(31);
  if (m[1] === 'pari') return;
  V.reveal();
  const at = { chute: V.T_CROSS + 5 * 86400000, fin: V.T1, reel: V.T0 + (V.T1 - V.T0) * 0.6 }[m[1]];
  if (at) setTimeout(() => V.setTime(at), 2600);
})();
