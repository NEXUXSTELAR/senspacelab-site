/* SenSpaceLab v7 — studio/canvas.js : shared kit of the Atelier views (F2) and the « Plan » view (canvas of blocks).
 * Contract: docs/v7/contrats-vague2.md « Atelier » (GLStudio.registerView, ctx). Plan: docs/11_refonte_v7.md §5.2.
 *
 * window.GLStudioViews = { kit, plan, '3d', carte, liaison }   (each view: { label, key, order, mount(el, ctx) })
 * The kit is loaded first (canvas.js comes first in atelier.html) and is used by view3d.js, viewmap.js, viewlink.js.
 *   kit.register(id, def)       stores the view and calls GLStudio.registerView when the shell is there
 *   kit.variant(ctx)            the current variant object (ctx.v(), or doc.variants[variant])
 *   kit.design(ctx | variant)   GLMission design (v1 shape) read from a senspacelab.mission/2 variant (nested or flat)
 *   kit.evaluation(ctx)         GLMission.evaluate result (taken from ctx.evaluate().mission when it is one, else computed, cached)
 *   kit.path(ctx, key)          path of a parameter in the variant, for ctx.set / ctx.select ('size', 'wings', 'hKm', 'rb'…)
 *   kit.set(ctx, key, value, label)  ctx.set on that path, converting the value to the variant's shape (wings, ant, env, platformW)
 *   kit.stations(design)        [{ id, name, lat, lon, sea }]
 *   kit.epoch(ctx)              reference date (ms) of the orbit: launch date or orbit epoch of the variant, else 21/03/2027
 *   kit.simTime(ctx, frame?)    simulated date (ms) from ctx.sim, or null
 *   kit.fr(x, digits), kit.bytes(b) (« 48 Mo »), kit.watts(w) (« 1,8 W »), kit.status(st) -> { word, icon }
 *   kit.reduced()               reduced motion (site setting or system)
 */
(function () {
  'use strict';
  const NS = window.GLStudioViews = window.GLStudioViews || {};
  const D2R = Math.PI / 180;

  /* ---------------------------------------------------------------- registration */
  function register(id, def) {
    NS[id] = def;
    if (window.GLStudio && typeof GLStudio.registerView === 'function') {
      try { GLStudio.registerView(id, def); } catch (e) { setTimeout(() => { throw e; }); }
    }
    return def;
  }

  /* ---------------------------------------------------------------- reading the mission file */
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  function variant(ctx) {
    if (!ctx) return {};
    if (!ctx.doc && !ctx.v) return ctx;                 // a variant object given directly
    try { const v = ctx.v && ctx.v(); if (v) return v; } catch (e) { /* fall through */ }
    const d = ctx.doc && ctx.doc(), k = ctx.variant ? ctx.variant() : 'A';
    return (d && d.variants && (d.variants[k] || d.variants.A)) || {};
  }
  const first = (...xs) => xs.find(x => x !== undefined && x !== null);
  const CAND = {
    size: ['platform.size', 'size'], wings: ['platform.wings', 'platform.arrays', 'wings'], platformW: ['platform.platformW', 'platform.busW', 'platform.loads', 'platformW'],
    hKm: ['orbit.hKm'], incDeg: ['orbit.incDeg'], sso: ['orbit.sso'], ltanH: ['orbit.ltanH'], raanDeg: ['orbit.raanDeg'],
    eirpW: ['comm.down.eirpW', 'radio.eirpW'], rb: ['comm.down.rb', 'radio.rb'], txW: ['comm.down.txW', 'radio.txW'], fMHz: ['comm.down.fMHz', 'radio.fMHz'],
    ant: ['ground.ant', 'ground.stations'], env: ['ground.env', 'ground.stations'], stations: ['ground.stations'],
    payload: ['payload.type'], payloadW: ['payload.powerW'], duty: ['payload.dutyPct'], imagesPerDay: ['payload.imagesPerDay'], messagesPerDay: ['payload.messagesPerDay'],
    focalMm: ['payload.focalMm'], months: ['ops.monthsWanted', 'monthsWanted'], latencyH: ['ops.latencyH', 'latencyH'],
    battery: ['platform.battery.capacityWh'], need: ['need'],
  };
  function path(ctx, key) {
    const v = variant(ctx), c = CAND[key] || [key];
    return c.find(p => get(v, p) !== undefined) || c[0];
  }
  /** ctx.set for a parameter named by key, whatever the shape of the variant (F1's model: wings in platform.arrays,
   *  antenna and noise per station, platform power in platform.loads). Returns the path written. */
  function setParam(ctx, key, value, label) {
    const v = variant(ctx), p = path(ctx, key), clone = x => JSON.parse(JSON.stringify(x));
    let val = value;
    if (p === 'platform.arrays') { const arr = clone(get(v, p) || []); const rest = arr.filter(a => a && a.kind !== 'wing' && a.kind !== 'body'); val = [{ kind: value ? 'wing' : 'body' }].concat(rest); }
    else if (p === 'ground.stations' && (key === 'ant' || key === 'env')) val = (get(v, p) || []).map(s => (typeof s === 'string' ? { id: s, [key]: value } : Object.assign({}, s, { [key]: value })));
    else if (p === 'platform.loads') val = (get(v, p) || []).map(l => (l && l.id === 'platform' ? Object.assign({}, l, { w: value }) : l));
    ctx.set(p, val, label);
    return p;
  }
  function wingsOf(v) {
    const p = v.platform || {};
    let w = first(p.wings, v.wings);
    if (w === undefined && Array.isArray(p.arrays)) w = p.arrays.some(a => a && a.kind === 'wing');
    return typeof w === 'number' ? w > 0 : !!w;
  }
  function stationIds(list) {
    return (Array.isArray(list) ? list : []).map(s => (typeof s === 'string' ? s : s && s.id)).filter(Boolean);
  }
  /** GLMission design (v1 shape) read from a v2 variant; unknown fields keep GLMission defaults. */
  function design(src) {
    const v = src && (src.doc || src.v) ? variant(src) : (src || {});
    const p = v.platform || {}, down = (v.comm && v.comm.down) || {}, r = v.radio || {}, g = v.ground || {}, o = v.orbit || {};
    const st0 = Array.isArray(g.stations) && g.stations[0] && typeof g.stations[0] === 'object' ? g.stations[0] : {};
    const loadW = Array.isArray(p.loads) ? (p.loads.find(l => l && l.id === 'platform') || {}).w : undefined;
    const d = {
      name: v.name, payload: Object.assign({}, v.payload || {}),
      orbit: { hKm: first(o.hKm, 500), sso: o.sso !== undefined ? !!o.sso : o.incDeg == null, incDeg: first(o.incDeg, 97.4) },
      size: first(p.size, v.size, '1U'), wings: wingsOf(v), platformW: first(p.platformW, p.busW, loadW, v.platformW, 0.6),
      monthsWanted: first(v.ops && v.ops.monthsWanted, v.monthsWanted, 12), latencyH: first(v.ops && v.ops.latencyH, v.latencyH, 0),
      radio: { eirpW: first(down.eirpW, r.eirpW, 0.8), rb: first(down.rb, r.rb, 2400), txW: first(down.txW, r.txW, 2) },
      ground: { stations: stationIds(g.stations), ant: first(g.ant, st0.ant, 'fixed'), env: first(g.env, st0.env, 'city') },
    };
    if (!d.ground.stations.length) d.ground.stations = ['dakar'];
    if (String(d.size).toUpperCase() === '12U') d.size = '6U';
    return window.GLMission ? GLMission.normalize(d) : d;
  }
  let cacheKey = '', cacheVal = null;
  function evaluation(ctx) {
    try {
      const e = ctx && ctx.evaluate && ctx.evaluate();
      const m = e && e.mission;
      if (m && m.link && m.energy && m.design) return m;
    } catch (err) { /* compute below */ }
    if (!window.GLMission) return null;
    const d = design(ctx), key = JSON.stringify(d);
    if (key !== cacheKey) { cacheKey = key; cacheVal = GLMission.evaluate(d, null, { days: 2 }); }
    return cacheVal;
  }
  function stations(d) {
    const P = (window.GLMission && GLMission.PLACES) || {};
    return (d.ground.stations || []).map(id => P[id] ? { id, name: P[id].name, lat: P[id].lat, lon: P[id].lon, sea: !!P[id].sea } : null).filter(Boolean);
  }
  const DEFAULT_EPOCH = Date.parse('2027-03-21T00:00:00Z');
  function epoch(ctx) {
    const v = variant(ctx), d = ctx && ctx.doc ? (ctx.doc() || {}) : {};
    const s = first(v.orbit && v.orbit.epoch, v.launch && v.launch.dateISO, d.sim && d.sim.start);
    const t = s != null ? (typeof s === 'number' ? s : Date.parse(s)) : NaN;
    return isFinite(t) ? t : DEFAULT_EPOCH;
  }
  /** Simulated date (ms) from ctx.sim (t in ms since 1970, or in seconds from the epoch), or from a 'sim' frame. */
  function simTime(ctx, frame) {
    const f = frame || (ctx && ctx.sim) || null;
    if (!f) return null;
    const t = first(f.date, f.t, f.time, f.frame && f.frame.t);
    if (t instanceof Date) return +t;
    if (typeof t === 'string') { const x = Date.parse(t); return isFinite(x) ? x : null; }
    if (typeof t !== 'number' || !isFinite(t)) return null;
    return t > 1e11 ? t : epoch(ctx) + t * 1000;
  }

  /* ---------------------------------------------------------------- formatting (French typography) */
  const NNBSP = ' ', NBSP = ' ';
  function fr(x, digits = 0) {
    if (x == null || !isFinite(x)) return '–';
    const s = Number(x).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return s.replace(/ /g, NNBSP).replace('-', '−');
  }
  const bytes = b => (b == null || !isFinite(b) ? '–' : b >= 1e9 ? fr(b / 1e9, 1) + NBSP + 'Go' : b >= 1e6 ? fr(b / 1e6, b >= 1e8 ? 0 : 1) + NBSP + 'Mo' : b >= 1e3 ? fr(b / 1e3, 0) + NBSP + 'ko' : fr(b, 0) + NBSP + 'o');
  const watts = w => (w == null || !isFinite(w) ? '–' : fr(w, w < 10 ? 1 : 0) + NBSP + 'W');
  const STATUS = { ok: { word: 'tient', icon: '✓' }, warn: { word: 'limite', icon: '!' }, ko: { word: 'échec', icon: '✕' } };
  const status = s => STATUS[s] || { word: 'non vérifié', icon: '·' };
  const reduced = () => (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('static');
  /** Loads a classic script from the assets folder once (works over file://). */
  const loads = {};
  const ASSETS = (() => { const c = document.currentScript; return c && /js\/studio\/canvas\.js/.test(c.src || '') ? c.src.replace(/js\/studio\/canvas\.js.*$/, '') : ((window.GLShell && GLShell.root) || './') + 'assets/'; })();
  function load(rel) {
    if (loads[rel]) return loads[rel];
    loads[rel] = new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = ASSETS + rel; s.async = false;
      s.onload = () => resolve(); s.onerror = () => { delete loads[rel]; reject(new Error('cannot load ' + rel)); };
      document.head.appendChild(s);
    });
    return loads[rel];
  }
  /** Small DOM helper: h('div.cls', { attr }, children...). */
  function h(tag, attrs, ...kids) {
    const m = tag.split('.'), el = document.createElement(m[0] || 'div');
    if (m.length > 1) el.className = m.slice(1).join(' ');
    if (attrs) Object.keys(attrs).forEach(k => { const v = attrs[k]; if (v == null || v === false) return; if (k === 'text') el.textContent = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v); });
    kids.flat().forEach(c => { if (c != null && c !== false) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  NS.kit = { register, variant, design, evaluation, path, set: setParam, stations, epoch, simTime, fr, bytes, watts, status, reduced, load, h, get, D2R, ASSETS, NNBSP, NBSP };
})();

/* ==================================================================== Plan view (canvas of blocks) ==================== */
(function () {
  'use strict';
  // PLAN-VIEW: the canvas of the 14 fixed blocks of R5 §8.3, links that carry engine values (GLMission.evaluate).
  const NS = window.GLStudioViews, K = NS.kit, h = K.h;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k])); return e; };

  // id, module number, title, path prefixes owned (for ctx.select highlighting), main path key (kit.path) or literal path
  const BLOCKS = [
    { id: 'besoin', n: '01', title: 'Besoin', own: ['need'], main: '=need' },
    { id: 'exigences', n: '02', title: 'Exigences', own: ['requirements'], main: '=requirements' },
    { id: 'charge', n: '03', title: 'Charge utile', own: ['payload'], main: 'payload' },
    { id: 'orbite', n: '04', title: 'Orbite', own: ['orbit'], main: 'hKm' },
    { id: 'energie', n: '05', title: 'Énergie', own: ['platform.wings', 'platform.arrays', 'platform.battery', 'wings'], main: 'wings' },
    { id: 'thermique', n: '06', title: 'Thermique', own: ['platform.thermal'], main: '=platform.thermal' },
    { id: 'attitude', n: '07', title: 'Attitude', own: ['platform.adcs', 'platform.attitude'], main: '=platform.attitude' },
    { id: 'ordinateur', n: '08', title: 'Ordinateur', own: ['platform.obc', 'platform.platformW', 'platformW'], main: 'platformW' },
    { id: 'radio', n: '09', title: 'Radio', own: ['comm', 'radio'], main: 'rb' },
    { id: 'sol', n: '10', title: 'Segment sol', own: ['ground'], main: 'stations' },
    { id: 'vie', n: '11', title: 'Durée de vie', own: ['ops.monthsWanted', 'monthsWanted', 'lifetime'], main: 'months' },
    { id: 'cout', n: '12', title: 'Coût', own: ['cost'], main: '=cost' },
    { id: 'risques', n: '13', title: 'Risques', own: ['risks'], main: '=risks' },
    { id: 'impact', n: '14', title: 'Impact', own: ['impact'], main: '=impact' },
  ];
  // checks of GLMission.evaluate -> blocks
  const CHECKS = { charge: ['image'], energie: ['energie'], radio: ['liaison'], ordinateur: ['donnees'], sol: ['donnees', 'delai'], vie: ['vie'] };
  // links: from, to, flow kind, source parameter (kit.path key or '=literal')
  const LINKS = [
    { id: 'besoin-exigences', from: 'besoin', to: 'exigences', kind: 'req', src: '=need' },
    { id: 'exigences-charge', from: 'exigences', to: 'charge', kind: 'req', src: '=requirements' },
    { id: 'exigences-radio', from: 'exigences', to: 'radio', kind: 'req', src: '=requirements', wide: true },
    { id: 'charge-ordinateur', from: 'charge', to: 'ordinateur', kind: 'data', src: 'messagesPerDay' },
    { id: 'ordinateur-radio', from: 'ordinateur', to: 'radio', kind: 'data', src: 'messagesPerDay' },
    { id: 'radio-sol', from: 'radio', to: 'sol', kind: 'data', src: 'rb' },
    { id: 'sol-impact', from: 'sol', to: 'impact', kind: 'data', src: 'stations' },
    { id: 'orbite-energie', from: 'orbite', to: 'energie', kind: 'orbit', src: 'hKm' },
    { id: 'orbite-sol', from: 'orbite', to: 'sol', kind: 'orbit', src: 'hKm' },
    { id: 'orbite-vie', from: 'orbite', to: 'vie', kind: 'orbit', src: 'hKm' },
    { id: 'energie-charge', from: 'energie', to: 'charge', kind: 'power', src: 'payloadW' },
    { id: 'energie-ordinateur', from: 'energie', to: 'ordinateur', kind: 'power', src: 'platformW' },
    { id: 'energie-radio', from: 'energie', to: 'radio', kind: 'power', src: 'txW' },
    { id: 'energie-thermique', from: 'energie', to: 'thermique', kind: 'power', src: 'platformW' },
  ];
  const KIND_LABEL = { power: 'énergie', data: 'données', orbit: 'orbite', req: 'exigence' };

  /* ------------------------------------------------------------ layouts (world coordinates, px at 100 %) */
  const LAYOUTS = {
    wide: { M: 24, BW: 196, BH: 120, GX: 100, GY: 64, cols: 4,
      at: { besoin: [0, 0], exigences: [1, 0], risques: [2, 0], cout: [3, 0], charge: [0, 1], ordinateur: [1, 1], radio: [2, 1], sol: [3, 1],
        orbite: [0, 2], energie: [1, 2], thermique: [2, 2], impact: [3, 2], vie: [0, 3], attitude: [1, 3] } },
    narrow: { M: 18, BW: 160, BH: 116, GX: 56, GY: 60, cols: 2,
      at: { besoin: [0, 0], exigences: [1, 0], charge: [0, 1], orbite: [1, 1], ordinateur: [0, 2], energie: [1, 2], radio: [0, 3], thermique: [1, 3],
        sol: [0, 4], attitude: [1, 4], impact: [0, 5], vie: [1, 5], cout: [0, 6], risques: [1, 6] } },
  };
  function geometry(name) {
    const L = LAYOUTS[name], R = {};
    let maxC = 0, maxR = 0;
    Object.keys(L.at).forEach(id => {
      const [c, r] = L.at[id]; maxC = Math.max(maxC, c); maxR = Math.max(maxR, r);
      const x = L.M + c * (L.BW + L.GX), y = L.M + r * (L.BH + L.GY);
      R[id] = { x, y, w: L.BW, h: L.BH, cx: x + L.BW / 2, cy: y + L.BH / 2, r: x + L.BW, b: y + L.BH };
    });
    const W = 2 * L.M + (maxC + 1) * L.BW + maxC * L.GX, H = 2 * L.M + (maxR + 1) * L.BH + maxR * L.GY;
    // route helpers
    const Hz = (a, b, dy = 0) => { const A = R[a], B = R[b]; return B.x > A.x ? [[A.r, A.cy + dy], [B.x, B.cy + dy]] : [[A.x, A.cy + dy], [B.r, B.cy + dy]]; };
    const Vt = (a, b, dx = 0) => { const A = R[a], B = R[b]; return B.y > A.y ? [[A.cx + dx, A.b], [B.cx + dx, B.y]] : [[A.cx + dx, A.y], [B.cx + dx, B.b]]; };
    const Zz = (a, b, ox = 0, ix = 0) => {
      const A = R[a], B = R[b], down = B.y > A.y, ch = down ? B.y - L.GY / 2 : B.b + L.GY / 2;
      return [[A.cx + ox, down ? A.b : A.y], [A.cx + ox, ch], [B.cx + ix, ch], [B.cx + ix, down ? B.y : B.b]];
    };
    const routes = {};
    if (name === 'wide') {
      const O = R.orbite, S = R.sol, gx23 = R.thermique.r + L.GX / 2, ch23 = O.b + L.GY / 2, ch12 = S.b + L.GY / 2;
      Object.assign(routes, {
        'besoin-exigences': Hz('besoin', 'exigences'),
        'exigences-charge': Zz('exigences', 'charge', -40, 40),
        'exigences-radio': Zz('exigences', 'radio', 40, -40),
        'charge-ordinateur': Hz('charge', 'ordinateur'), 'ordinateur-radio': Hz('ordinateur', 'radio'), 'radio-sol': Hz('radio', 'sol'),
        'sol-impact': Vt('sol', 'impact'),
        'orbite-energie': Hz('orbite', 'energie'), 'energie-thermique': Hz('energie', 'thermique'),
        'orbite-vie': Vt('orbite', 'vie', -40),
        'orbite-sol': [[O.cx + 40, O.b], [O.cx + 40, ch23], [gx23, ch23], [gx23, ch12], [S.cx - 56, ch12], [S.cx - 56, S.b]],
        'energie-ordinateur': Vt('energie', 'ordinateur'),
        'energie-charge': Zz('energie', 'charge', -56, 0),
        'energie-radio': Zz('energie', 'radio', 56, 0),
      });
    } else {
      const O = R.orbite, S = R.sol, V = R.vie, mx1 = O.r + 7, mx2 = O.r + 13, chS = S.y - L.GY / 2;
      Object.assign(routes, {
        'besoin-exigences': Hz('besoin', 'exigences'),
        'exigences-charge': Zz('exigences', 'charge', -44, 40),
        'charge-ordinateur': Vt('charge', 'ordinateur'), 'ordinateur-radio': Vt('ordinateur', 'radio'), 'radio-sol': Vt('radio', 'sol'), 'sol-impact': Vt('sol', 'impact'),
        'orbite-energie': Vt('orbite', 'energie', 30), 'energie-thermique': Vt('energie', 'thermique'),
        'energie-ordinateur': Hz('energie', 'ordinateur'),
        'energie-charge': Zz('energie', 'charge', -44, 44),
        'energie-radio': Zz('energie', 'radio', -44, 44),
        'orbite-sol': [[O.r, O.cy + 16], [mx1, O.cy + 16], [mx1, chS], [S.cx + 44, chS], [S.cx + 44, S.y]],
        'orbite-vie': [[O.r, O.cy - 16], [mx2, O.cy - 16], [mx2, V.cy], [V.r, V.cy]],
      });
    }
    return { name, L, R, W, H, routes };
  }
  /** SVG path of a polyline with rounded corners (radius 8). */
  function roundPath(pts) {
    let d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (i < pts.length - 1) {
        const a = pts[i - 1], n = pts[i + 1];
        const l1 = Math.hypot(p[0] - a[0], p[1] - a[1]), l2 = Math.hypot(n[0] - p[0], n[1] - p[1]), r = Math.min(8, l1 / 2, l2 / 2);
        const s = [p[0] - (p[0] - a[0]) / l1 * r, p[1] - (p[1] - a[1]) / l1 * r], e = [p[0] + (n[0] - p[0]) / l2 * r, p[1] + (n[1] - p[1]) / l2 * r];
        d += ' L' + s[0] + ' ' + s[1] + ' Q' + p[0] + ' ' + p[1] + ' ' + e[0] + ' ' + e[1];
      } else d += ' L' + p[0] + ' ' + p[1];
    }
    return d;
  }
  function arrowHead(pts) {
    const p = pts[pts.length - 1], a = pts[pts.length - 2], l = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, ux = (p[0] - a[0]) / l, uy = (p[1] - a[1]) / l;
    const bx = p[0] - ux * 7, by = p[1] - uy * 7;
    return 'M' + p[0] + ' ' + p[1] + ' L' + (bx - uy * 4) + ' ' + (by + ux * 4) + ' L' + (bx + uy * 4) + ' ' + (by - ux * 4) + ' Z';
  }
  /** Middle of the longest segment (horizontal only when asked: narrow layout, lines along the margin). */
  function labelPoint(pts, horizontalOnly) {
    let best = 0, bl = -1;
    for (let i = 1; i < pts.length; i++) {
      if (horizontalOnly && pts[i][1] !== pts[i - 1][1]) continue;
      const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l > bl) { bl = l; best = i; }
    }
    if (!best || bl < 40) return null;
    return [(pts[best][0] + pts[best - 1][0]) / 2, (pts[best][1] + pts[best - 1][1]) / 2];
  }

  /* ------------------------------------------------------------ values (engine) */
  const ATT = { tumble: 'Libre, sans pointage', sun: 'Pointage Soleil', nadir: 'Pointage Terre', target: 'Pointage cible' };
  const ANT = { fixed: 'antenne fixe', yagi: 'Yagi', dish: 'parabole' };
  const C = (fn) => ({ mark: 'C', fn });
  function compute(ctx, narrow) {
    const ev = K.evaluation(ctx);
    if (!ev) return null;
    const d = ev.design, pl = d.payload, doc = (ctx.doc && ctx.doc()) || {}, v = K.variant(ctx), fr = K.fr, by = b => K.bytes(b) + '/j';
    const chk = {}; (ev.checks || []).forEach(c => { chk[c.id] = c; });
    const statusOf = id => {
      const ids = CHECKS[id] || []; let st = null;
      ids.forEach(cid => { const c = chk[cid]; if (!c) return; if (cid === 'vie' && !ev.life) return; const r = { ok: 1, warn: 2, ko: 3 }[c.status] || 0; if (r > ({ ok: 1, warn: 2, ko: 3 }[st] || 0)) st = c.status; });
      return st;
    };
    const ratio = chk.energie && chk.energie.text ? chk.energie.text.ratio : null;
    const linkEl = chk.liaison && chk.liaison.text && chk.liaison.text.best != null ? Math.max(chk.liaison.text.best, GLMission.MIN_EL_OBSTACLES != null ? GLMission.MIN_EL_OBSTACLES : 10) : null;   // passes count from 10° (obstacles), as in the Vérifications panel
    const payAvgW = (pl.powerW || 0) * (pl.dutyPct || 0) / 100;
    const W = w => (w > 0 && w < 0.1 ? fr(w, 2) + K.NBSP + 'W' : K.watts(w));
    const radioAvgW = d.radio.txW * Math.min(1, (ev.link.minutesPerDay || 0) / 1440);
    const delivered = Math.min(ev.downBytes || 0, ev.needBytes || 0);
    const counts = ev.checks.reduce((a, c) => { a[c.status] = (a[c.status] || 0) + 1; return a; }, {});
    const verdict = [counts.ok ? fr(counts.ok) + (counts.ok > 1 ? ' tiennent' : ' tient') : '', counts.warn ? fr(counts.warn) + ' limite' + (counts.warn > 1 ? 's' : '') : '', counts.ko ? fr(counts.ko) + ' échec' + (counts.ko > 1 ? 's' : '') : ''].filter(Boolean).join(', ');
    const needText = typeof doc.need === 'string' ? doc.need : (doc.need && (doc.need.text || doc.need.problemId)) || '';
    const nList = x => (Array.isArray(x) ? x.length : 0);
    const P = (window.GLMission && GLMission.PAYLOADS) || {};
    const stations = d.ground.stations.length;
    const att = (v.platform && v.platform.attitude) || (d.wings ? 'sun' : 'tumble');
    const blocks = {
      besoin: { rows: [[null, needText || 'À écrire']], text: true },
      exigences: { rows: [['Vérifications', verdict || '–', C('GLMission.evaluate')], ['Exigences écrites', nList(doc.requirements) ? fr(nList(doc.requirements)) : 'aucune']] },
      charge: { rows: [['Type', (P[pl.type] && P[pl.type].short) || pl.type || '–'],
        ev.cam ? ['Pixel au sol', fr(ev.cam.gsdM, ev.cam.gsdM < 10 ? 1 : 0) + K.NBSP + 'm', C('GLMission.cameraInfo')] : ['Produit', by(ev.needBytes), C('GLMission.payloadBytesPerDay')]] },
      orbite: { rows: narrow ? [['Altitude', fr(d.orbit.hKm) + K.NBSP + 'km · ' + fr(ev.inc, 1) + '°', C('GLMission.ssoInclination')], ['Période', fr(ev.periodMin, 1) + K.NBSP + 'min', C('GLPhysics.period')]]
        : [['Altitude', fr(d.orbit.hKm) + K.NBSP + 'km'], ['Inclinaison', fr(ev.inc, 1) + '°', C('GLMission.ssoInclination')], ['Période', fr(ev.periodMin, 1) + K.NBSP + 'min', C('GLPhysics.period')]] },
      energie: { rows: [['Panneaux', K.watts(ev.peakW), C('GLMission.panelPeakW')], ['Bilan', ratio == null || !isFinite(ratio) ? '–' : '×' + fr(ratio, 2), C('GLPhysics.energyBalance')]] },
      thermique: { rows: [['Dissipée', K.watts(ev.loadW), C('GLMission.evaluate')], ['Ombre', fr(ev.shadowMin, 1) + K.NBSP + 'min', C('GLPhysics.eclipseFraction')]] },
      attitude: { rows: [['Pointage', ATT[att] || att], ['Ailes', d.wings ? 'déployées' : 'aucune']] },
      ordinateur: { rows: [['À stocker', by(ev.needBytes), C('GLMission.payloadBytesPerDay')], ['Plateforme', K.watts(d.platformW)]] },
      radio: { rows: [['Débit', fr(d.radio.rb) + K.NBSP + 'bit/s'], ['Liaison dès', linkEl == null ? 'jamais' : fr(linkEl, 1) + '°', C('GLMission.linkMinElevation')]] },
      sol: { rows: [['Stations', fr(stations) + ' · ' + (ANT[d.ground.ant] || d.ground.ant)], ['Contact', fr(ev.link.minutesPerDay, 0) + K.NBSP + 'min/j', C('GLMission.simulatePasses')]] },
      vie: { rows: [['Visée', fr(d.monthsWanted) + K.NBSP + 'mois'], ev.life && ev.life.days != null ? ['Repère 1A', fr(ev.life.days, 0) + K.NBSP + 'j', C('GLMission.lifetimeAnchor')] : ['Repère 1A', 'non chargé']] },
      cout: { rows: [['Lignes de coût', nList(v.cost) ? fr(nList(v.cost)) : 'aucune'], [null, 'Aucun prix inventé']], text: false },
      risques: { rows: [['Risques notés', nList(v.risks) ? fr(nList(v.risks)) : 'aucun']] },
      impact: { rows: [['Livrées', by(delivered), C('GLMission.evaluate')], ['Indicateurs', nList(v.impact && v.impact.indicators) ? fr(nList(v.impact.indicators)) : 'à définir']] },
    };
    Object.keys(blocks).forEach(id => { blocks[id].st = statusOf(id); });
    const links = {
      'charge-ordinateur': [by(ev.needBytes), C('GLMission.payloadBytesPerDay')],
      'ordinateur-radio': [by(ev.needBytes), C('GLMission.payloadBytesPerDay')],
      'radio-sol': [by(ev.downBytes), C('GLMission.evaluate : minutes de contact × débit')],
      'sol-impact': [by(delivered), C('GLMission.evaluate : données livrées')],
      'orbite-energie': ['ombre ' + fr(ev.shadowMin, 0) + K.NBSP + 'min', C('GLPhysics.eclipseFraction')],
      'orbite-sol': [fr(ev.link.passesPerDay, 1) + ' passages/j', C('GLMission.simulatePasses')],
      'orbite-vie': [fr(d.orbit.hKm) + K.NBSP + 'km', null],
      'energie-charge': [W(payAvgW), C('GLMission.evaluate : puissance moyenne de la charge utile')],
      'energie-ordinateur': [K.watts(d.platformW), null],
      'energie-radio': [W(radioAvgW), C('GLMission.evaluate : émetteur × part du temps en contact')],
      'energie-thermique': [K.watts(ev.loadW), C('GLMission.evaluate : consommation moyenne')],
    };
    return { blocks, links };
  }

  /* ------------------------------------------------------------ the view */
  function mount(el, ctx) {
    const reducedCls = () => root.classList.toggle('is-reduced', K.reduced());
    const root = h('div.sv.sv-plan', { 'data-view': 'plan' });
    const zOut = h('button.sv-btn.svp-z', { type: 'button', 'aria-label': 'Dézoomer', 'data-zoom': 'out', text: '−' });
    const zPct = h('button.sv-btn.svp-pct.sv-num', { type: 'button', 'aria-label': 'Zoom à 100 %', 'data-zoom': 'reset', 'data-zoom-out': '' });
    const zIn = h('button.sv-btn.svp-z', { type: 'button', 'aria-label': 'Zoomer', 'data-zoom': 'in', text: '+' });
    const zFit = h('button.sv-btn', { type: 'button', 'data-zoom': 'fit', text: 'Ajuster' });
    const legend = h('span.svp-legend', { 'aria-hidden': 'true' },
      h('span', null, h('i.is-power'), 'énergie'), h('span', null, h('i.is-data'), 'données'), h('span', null, h('i.is-orbit'), 'orbite'), h('span', null, h('i.is-req'), 'exigence'));
    const bar = h('div.sv-bar', { role: 'toolbar', 'aria-label': 'Plan : zoom' }, zOut, zPct, zIn, zFit, h('span.sv-spacer'), legend,
      h('span.sv-note', { text: 'Calculé par GLMission.evaluate' }));
    const body = h('div.sv-body.svp-body', { tabindex: '-1' });
    const dots = svg('svg', { class: 'svp-dots', 'aria-hidden': 'true' });
    const pat = svg('pattern', { id: 'svp-dot-' + Math.random().toString(36).slice(2, 8), width: 20, height: 20, patternUnits: 'userSpaceOnUse' });
    pat.appendChild(svg('circle', { cx: 1, cy: 1, r: 1, class: 'svp-dot' }));
    const defs = svg('defs'); defs.appendChild(pat); dots.appendChild(defs);
    dots.appendChild(svg('rect', { width: '100%', height: '100%', fill: 'url(#' + pat.id + ')' }));
    const world = h('div.svp-world');
    const lines = svg('svg', { class: 'svp-links', 'aria-hidden': 'true' });
    const desc = h('p.sr-only', { text: 'Plan de la mission : 14 blocs reliés par des liens qui portent leurs valeurs. Tab passe de bloc en bloc, Entrée met en avant le paramètre principal dans l’inspecteur.' });
    world.appendChild(lines);
    body.append(dots, world, desc);
    root.append(bar, body);
    el.appendChild(root);
    reducedCls();

    let geo = null, layout = '', view = { k: 1, x: 0, y: 0 }, userMoved = false, data = null, lit = null, selected = null, hoverBlock = null;
    const blockEls = {}, linkEls = {};
    const pathOf = key => (key[0] === '=' ? key.slice(1) : K.path(ctx, key));

    function build() {
      const W = body.clientWidth || el.clientWidth || 800;
      const want = W < 640 ? 'narrow' : 'wide';
      if (want === layout && geo) return false;
      layout = want; geo = geometry(want);
      root.dataset.layout = want;
      world.querySelectorAll('.svp-block, .svp-tag').forEach(n => n.remove());
      while (lines.firstChild) lines.removeChild(lines.firstChild);
      world.style.width = geo.W + 'px'; world.style.height = geo.H + 'px';
      lines.setAttribute('width', geo.W); lines.setAttribute('height', geo.H); lines.setAttribute('viewBox', '0 0 ' + geo.W + ' ' + geo.H);
      // links first (under the blocks)
      LINKS.forEach(L => {
        const pts = geo.routes[L.id]; if (!pts) { delete linkEls[L.id]; return; }
        const g = svg('g', { class: 'svp-link is-' + L.kind, 'data-link': L.id, 'data-kind': L.kind });
        const d = roundPath(pts);
        g.appendChild(svg('path', { d, class: 'svp-line' }));
        g.appendChild(svg('path', { d: arrowHead(pts), class: 'svp-head' }));
        const hit = svg('path', { d, class: 'svp-hit' });
        g.appendChild(hit);
        lines.appendChild(g);
        const rec = { g, hit, tag: null, def: L };
        const lp = L.kind === 'req' ? null : labelPoint(pts, layout === 'narrow' && /^orbite-(sol|vie)$/.test(L.id));
        if (lp) {
          const [lx, ly] = lp;
          const valEl = h('span.svp-val');
          const tag = h('button.svp-tag.is-' + L.kind, { type: 'button', 'data-link': L.id, style: 'left:' + lx + 'px;top:' + ly + 'px' }, valEl);
          rec.tag = tag; rec.val = valEl;
          world.appendChild(tag);
          tag.addEventListener('mouseenter', () => setLit(L.id));
          tag.addEventListener('mouseleave', () => setLit(null));
          tag.addEventListener('focus', () => { setLit(L.id); reveal(tag); });
          tag.addEventListener('blur', () => setLit(null));
          tag.addEventListener('click', () => selectPath(pathOf(L.src), null));
        }
        hit.addEventListener('mouseenter', () => setLit(L.id));
        hit.addEventListener('mouseleave', () => setLit(null));
        hit.addEventListener('click', () => selectPath(pathOf(L.src), null));
        linkEls[L.id] = rec;
      });
      // blocks in reading order (row, then column) so Tab follows the drawing
      const order = BLOCKS.slice().sort((a, b) => (geo.R[a.id].y - geo.R[b.id].y) || (geo.R[a.id].x - geo.R[b.id].x));
      order.forEach(B => {
        const r = geo.R[B.id];
        const st = h('span.svp-st', { 'data-st': '' });
        const rows = h('span.svp-rows');
        const btn = h('button.svp-block', { type: 'button', 'data-block': B.id, style: 'left:' + r.x + 'px;top:' + r.y + 'px;width:' + r.w + 'px;height:' + r.h + 'px' },
          h('span.svp-head', null, h('span.svp-n.sv-num', { text: B.n }), h('span.svp-title', { text: B.title }), st), rows);
        btn.addEventListener('click', () => selectPath(pathOf(B.main), B.id));
        btn.addEventListener('focus', () => reveal(btn));
        btn.addEventListener('mouseenter', () => { hoverBlock = B.id; paintLit(); });
        btn.addEventListener('mouseleave', () => { hoverBlock = null; paintLit(); });
        world.appendChild(btn);
        blockEls[B.id] = { btn, st, rows, def: B };
      });
      if (data) { data = compute(ctx, layout === 'narrow'); paintValues(); }
      paintSelected();
      return true;
    }

    /* values */
    function paintValues() {
      if (!data) return;
      BLOCKS.forEach(B => {
        const be = blockEls[B.id]; if (!be) return;
        const v = data.blocks[B.id], s = K.status(v.st);
        be.btn.dataset.status = v.st || 'none';
        be.st.textContent = v.st ? s.icon + ' ' + s.word : '';
        be.st.hidden = !v.st;
        const html = v.rows.map(([k, val, m]) => {
          const vEl = h('span.svp-v' + (k == null ? '.is-text' : '') + (/^[\d−–×]/.test(val) ? '' : '.is-word'), m ? { 'data-mark': 'C', title: 'Calculé par ' + m.fn } : null, val);
          return h('span.svp-row' + (k == null ? '.is-text' : ''), null, k == null ? null : h('span.svp-k', { text: k }), vEl);
        });
        be.rows.replaceChildren(...html);
        const label = B.title + (v.st ? ', ' + s.word : '') + '. ' + v.rows.map(([k, val]) => (k ? k + ' : ' : '') + val).join(' ; ') + '. Entrée : mettre en avant dans l’inspecteur.';
        be.btn.setAttribute('aria-label', label);
      });
      Object.keys(linkEls).forEach(id => {
        const rec = linkEls[id]; if (!rec.tag) return;
        const v = data.links[id]; if (!v) { rec.tag.hidden = true; return; }
        rec.tag.hidden = false;
        rec.val.textContent = v[0];
        if (v[1]) { rec.val.dataset.mark = 'C'; rec.tag.title = 'Calculé par ' + v[1].fn; } else { delete rec.val.dataset.mark; rec.tag.title = 'Valeur du dossier'; }
        const L = rec.def, A = BLOCKS.find(b => b.id === L.from).title, Bt = BLOCKS.find(b => b.id === L.to).title;
        rec.tag.setAttribute('aria-label', 'Lien ' + KIND_LABEL[L.kind] + ', ' + A + ' vers ' + Bt + ' : ' + v[0] + '. Entrée : mettre en avant le paramètre source.');
      });
    }

    /* lit path: the hovered link, its upstream chain and its downstream chain */
    function chain(id) {
      const L = LINKS.find(l => l.id === id); if (!L) return new Set();
      const on = new Set([id]), have = l => !!linkEls[l.id];
      const back = [L.from], fwd = [L.to];
      const upOk = l => l.kind === L.kind || (L.kind === 'power' && l.kind === 'orbit' && l.to === 'energie') || (L.kind === 'data' && false);
      const downOk = l => l.kind === L.kind || (L.kind === 'orbit' && l.kind === 'data');
      while (back.length) { const b = back.pop(); LINKS.forEach(l => { if (have(l) && l.to === b && upOk(l) && !on.has(l.id)) { on.add(l.id); back.push(l.from); } }); }
      while (fwd.length) { const f = fwd.pop(); LINKS.forEach(l => { if (have(l) && l.from === f && downOk(l) && !on.has(l.id)) { on.add(l.id); fwd.push(l.to); } }); }
      return on;
    }
    function setLit(id) { lit = id; paintLit(); }
    function paintLit() {
      let on = null;
      if (lit) on = chain(lit);
      else if (hoverBlock) on = new Set(LINKS.filter(l => linkEls[l.id] && (l.from === hoverBlock || l.to === hoverBlock)).map(l => l.id));
      const blocksOn = new Set();
      if (on) { on.forEach(id => { const l = LINKS.find(x => x.id === id); blocksOn.add(l.from); blocksOn.add(l.to); }); if (hoverBlock) blocksOn.add(hoverBlock); }
      root.classList.toggle('is-tracing', !!on);
      root.dataset.lit = lit || '';
      Object.keys(linkEls).forEach(id => { const r = linkEls[id], s = on && on.has(id); r.g.classList.toggle('is-lit', !!s); if (r.tag) r.tag.classList.toggle('is-lit', !!s); });
      Object.keys(blockEls).forEach(id => blockEls[id].btn.classList.toggle('is-lit', !!(on && blocksOn.has(id))));
    }

    /* selection */
    function owner(path) {
      if (!path) return null;
      const p = String(path).replace(/^variants\.[A-D]\./, '');
      let best = null, bl = -1;
      BLOCKS.forEach(B => B.own.forEach(o => { if ((p === o || p.startsWith(o + '.')) && o.length > bl) { best = B.id; bl = o.length; } }));
      return best;
    }
    function selectPath(path, blockId) {
      selected = blockId || owner(path);
      paintSelected();
      if (ctx.select) ctx.select(path);
    }
    function paintSelected() { Object.keys(blockEls).forEach(id => { const s = id === selected; blockEls[id].btn.classList.toggle('is-selected', s); blockEls[id].btn.setAttribute('aria-pressed', String(s)); }); }
    const onSelect = path => { const b = owner(path); if (b) { selected = b; paintSelected(); } };
    if (ctx.on) ctx.on('select', onSelect);

    /* zoom and pan */
    const MIN = 0.25, MAX = 4;
    function apply() {
      world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')';
      const pct = Math.round(view.k * 100);
      zPct.textContent = pct + K.NBSP + '%'; zPct.dataset.zoomOut = String(pct);
      root.dataset.zoom = String(pct);
      const step = 20 * view.k;
      pat.setAttribute('width', step); pat.setAttribute('height', step);
      pat.setAttribute('x', ((view.x % step) + step) % step); pat.setAttribute('y', ((view.y % step) + step) % step);
      dots.style.opacity = view.k < 0.45 ? '0' : '1';
      zOut.disabled = view.k <= MIN + 1e-6; zIn.disabled = view.k >= MAX - 1e-6;
    }
    function fit() {
      const W = body.clientWidth, H = body.clientHeight;
      if (!W || !H || !geo) return;
      if (layout === 'narrow') {
        const k = Math.max(MIN, Math.min(1.1, (W - 8) / geo.W));
        view = { k, x: (W - geo.W * k) / 2, y: 4 };
      } else {
        const k = Math.max(MIN, Math.min(1.15, Math.min((W - 32) / geo.W, (H - 32) / geo.H)));
        view = { k, x: (W - geo.W * k) / 2, y: Math.max(8, (H - geo.H * k) / 2) };
      }
      userMoved = false; apply();
    }
    function zoomAt(f, px, py) {
      const k = Math.max(MIN, Math.min(MAX, view.k * f));
      if (px == null) { px = body.clientWidth / 2; py = body.clientHeight / 2; }
      view.x = px - (px - view.x) * k / view.k; view.y = py - (py - view.y) * k / view.k; view.k = k;
      userMoved = true; apply();
    }
    function reveal(node) {
      const r = node.getBoundingClientRect(), b = body.getBoundingClientRect(), pad = 16;
      let dx = 0, dy = 0;
      if (r.left < b.left + pad) dx = b.left + pad - r.left; else if (r.right > b.right - pad) dx = b.right - pad - r.right;
      if (r.top < b.top + pad) dy = b.top + pad - r.top; else if (r.bottom > b.bottom - pad) dy = b.bottom - pad - r.bottom;
      if (dx || dy) { view.x += dx; view.y += dy; userMoved = true; apply(); }
    }
    zOut.addEventListener('click', () => zoomAt(1 / 1.25));
    zIn.addEventListener('click', () => zoomAt(1.25));
    zPct.addEventListener('click', () => zoomAt(1 / view.k));
    zFit.addEventListener('click', fit);

    const onWheel = e => {
      e.preventDefault();
      const b = body.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0022)), e.clientX - b.left, e.clientY - b.top);
      else { const m = e.deltaMode ? 16 : 1; view.x -= (e.shiftKey ? e.deltaY : e.deltaX) * m; view.y -= (e.shiftKey ? 0 : e.deltaY) * m; userMoved = true; apply(); }
    };
    body.addEventListener('wheel', onWheel, { passive: false });
    let space = false;
    const ptrs = new Map(); let pan = null, pinch = null;
    const onDown = e => {
      const onItem = e.target.closest && e.target.closest('.svp-block, .svp-tag, .svp-hit');
      if (onItem && !space && e.pointerType !== 'touch') return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, c] = [...ptrs.values()];
        pinch = { d: Math.hypot(a.x - c.x, a.y - c.y), k: view.k }; pan = null;
      } else if (ptrs.size === 1) {
        pan = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, item: onItem };
      }
    };
    const onMove = e => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && ptrs.size === 2) {
        const [a, c] = [...ptrs.values()], d = Math.hypot(a.x - c.x, a.y - c.y), b = body.getBoundingClientRect();
        zoomAt(pinch.k * d / pinch.d / view.k, (a.x + c.x) / 2 - b.left, (a.y + c.y) / 2 - b.top);
      } else if (pan) {
        const dx = e.clientX - pan.x, dy = e.clientY - pan.y;
        if (!pan.moved && Math.hypot(dx, dy) < 4) return;
        if (!pan.moved) { pan.moved = true; try { body.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } root.classList.add('is-panning'); }
        view.x = pan.vx + dx; view.y = pan.vy + dy; userMoved = true; apply();
      }
    };
    const onUp = e => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) pinch = null;
      if (pan && pan.moved && pan.item) { const stop = ev => { ev.stopPropagation(); ev.preventDefault(); }; pan.item.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => pan && pan.item && pan.item.removeEventListener('click', stop, { capture: true }), 0); }
      if (!ptrs.size) { pan = null; root.classList.remove('is-panning'); }
    };
    body.addEventListener('pointerdown', onDown);
    body.addEventListener('pointermove', onMove);
    body.addEventListener('pointerup', onUp);
    body.addEventListener('pointercancel', onUp);
    const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const onKeyDown = e => {
      // Space pans while the pointer is over the canvas; a focused button keeps Space for activation
      if (e.code !== 'Space' || typing(e.target) || !root.matches(':hover') || (e.target.closest && e.target.closest('button'))) return;
      e.preventDefault(); if (!space) { space = true; root.classList.add('is-grab'); }
    };
    const onKeyUp = e => { if (e.code === 'Space' && space) { space = false; root.classList.remove('is-grab'); } };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function resize() { const rebuilt = build(); if (rebuilt || !userMoved) fit(); }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => resize()) : null;
    if (ro) ro.observe(body);
    const offMotion = window.GLMotion && GLMotion.onChange ? GLMotion.onChange(reducedCls) : null;

    build(); fit();
    return {
      update(state) {
        const rebuilt = build();
        data = compute(ctx, layout === 'narrow'); paintValues(); paintLit();
        if (rebuilt || !userMoved) fit();
      },
      resize,
      destroy() {
        if (ro) ro.disconnect();
        if (offMotion) offMotion();
        window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
        if (ctx.off) ctx.off('select', onSelect);
        root.remove();
      },
      // test hooks
      _zoom: () => view.k, _zoomAt: zoomAt, _fit: fit,
    };
  }

  K.register('plan', { label: 'Plan', key: '1', order: 1, mount });
})();
