/* SenSpaceLab v7 — Observer, « le Sénégal vu d’en haut » (fusion of Observer, Carte and Impact v6; plan §5.5).
 * A software space (contrats §3.1): rail = calques (Figma), canvas = map or globe, inspector = fiche, timeline = frise de
 * dates, status bar = cursor coordinates and pixel size.
 * Data (read only): GL_EO (11 real NASA GIBS layers, 1200 × 833 px over [-18.2, 12, -11, 17]), GL_IMPACT (13 sourced uses
 * and the missions that answer them), GL_ENQUETES (14 regional capitals, 3 enquêtes), GL_ENQ_PIX (water masks and NDVI
 * grids extracted from the images by tools/carte-extract.js).
 * Every number: GLMesure (tests/unit/geomesure.test.js), GLPhysics (tests/unit/physics.test.js), or a dated source.
 * Globe: GLScene (lot A, contrats §8) when it is loaded and WebGL works; otherwise a 2D orthographic globe drawn here
 * with d3 (Natural Earth 1:50 M), the « repli 2D ».
 * URL: ?couche=<id>&date=AAAA-MM-JJ · ?usage=<id> · ?enquete=<id> · ?mission=<id> · ?r=<région> · #<couche|usage|enquête>.
 * Keys (GLCommands): H hide the layer · M ruler · ← → date · Espace play · Maj 1 the whole of Senegal · Échap cancel.
 * Map keyboard (focus on the map, with a measuring tool): arrows move the cross, Espace places a point, Entrée places a
 * point or closes a contour of 3 corners or more.
 * The student's measures go to localStorage 'senspacelab.carte' (.observer list, newest first), read by the Carnet. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $('[data-ob]');
  const E = window.GL_EO, D = window.GL_IMPACT, Q = window.GL_ENQUETES, M = window.GLMesure, PIX = window.GL_ENQ_PIX, P = window.GLPhysics;
  if (!app || !E || !D || !Q || !M) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fr = M.fr;
  const f1 = v => (+v).toFixed(1);
  const reduced = () => (window.GLMotion ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced') || document.documentElement.classList.contains('static');
  const mark = (t, o) => (window.GLMarks ? GLMarks.html(t, o) : esc(t));
  const TEST_GEO = 'tests/unit/geomesure.test.js', TEST_PHY = 'tests/unit/physics.test.js';
  const ASSETS = (document.currentScript && document.currentScript.src || '').replace(/js\/pages\/observer\.js.*$/, '') || './assets/';

  // French typography on what this page writes from the data: narrow no-break space before : ; ? ! » and after «
  (function frenchSpaces(root) {
    const fix = t => { const v = t.nodeValue, w = v.replace(/[  ]([:;?!»])/g, ' $1').replace(/« /g, '« ').replace(/'/g, '’'); if (w !== v) t.nodeValue = w; };
    const walk = n => { if (n.nodeType === 3) { fix(n); return; } if (n.nodeType !== 1 || /^(SCRIPT|STYLE|CODE)$/.test(n.nodeName)) return; const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) fix(t); };
    new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(walk))).observe(root, { childList: true, subtree: true, characterData: true });
  })(app);

  /* ======================================================================== data */
  const W = E.width, H = E.height, G = M.grid(E.bbox, W, H);
  const LAYERS = Object.fromEntries(E.layers.map(l => [l.id, l]));
  // rail order, short names and icons (the v6 Observer rail)
  const LAYER_UI = [
    ['La terre', [['vraie-couleur', 'Vraies couleurs', 'eye'], ['vegetation-ndvi', 'Végétation (NDVI)', 'plant'], ['feux', 'Feux de brousse', 'flame'], ['temperature-sol', 'Chaleur du sol', 'sun'], ['humidite-sol', 'Humidité du sol', 'target']]],
    ['L’eau et la mer', [['pluie', 'Pluie', 'cloud'], ['eau-crues', 'Crues du fleuve', 'wave'], ['temperature-mer', 'Température de la mer', 'chart'], ['chlorophylle', 'Plancton', 'fish']]],
    ['L’air et la nuit', [['poussiere', 'Poussière du désert', 'sparkle'], ['lumieres-nuit', 'Lumières la nuit', 'bulb']]],
  ];
  const NAME = {}, ICON = {}, ORDER = [];
  LAYER_UI.forEach(([, ls]) => ls.forEach(([id, n, ic]) => { if (LAYERS[id]) { NAME[id] = n; ICON[id] = ic; ORDER.push(id); } }));
  // a striking pair of dates for the comparison (v6)
  const PAIRS = { 'vraie-couleur': ['2025-04-04', '2025-09-17'], 'eau-crues': ['2024-05-10', '2024-10-21'], 'vegetation-ndvi': ['2025-05-01', '2025-09-01'],
    'temperature-sol': ['2025-04-01', '2025-08-01'], 'pluie': ['2025-03-01', '2025-08-01'], 'poussiere': ['2025-05-01', '2025-08-01'], 'temperature-mer': ['2025-03-15', '2025-10-15'],
    'chlorophylle': ['2025-03-01', '2025-07-01'], 'humidite-sol': ['2025-04-15', '2025-08-15'], 'feux': ['2025-08-01', '2025-11-01'], 'lumieres-nuit': ['2012-01-01', '2016-01-01'] };
  const MONTHLY = new Set(['vegetation-ndvi', 'temperature-sol', 'pluie', 'poussiere', 'chlorophylle', 'feux']);
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function dateLabel(id, d, long) {
    const [y, m, dd] = d.split('-').map(Number);
    if (id === 'lumieres-nuit' && m === 1 && dd === 1) return long ? 'moyenne de l’année ' + y : String(y);
    if (MONTHLY.has(id)) return long ? MOIS_L[m - 1] + ' ' + y : MOIS[m - 1];
    return long ? (dd === 1 ? '1er' : dd) + ' ' + MOIS_L[m - 1] + ' ' + y : dd + ' ' + MOIS[m - 1];
  }
  const dmy = d => d.split('-').reverse().join('/');

  const CASES = D.cases, BY_CASE = Object.fromEntries(CASES.map(c => [c.id, c]));
  const CASE_META = Q.impact || {};
  const ENQ = Q.list, BY_ENQ = Object.fromEntries(ENQ.map(e => [e.id, e]));
  const REG = Object.fromEntries(Q.regions.map(r => [r.id, r]));
  const MIS = D.missions || {};
  const STATUS_OF = { reel: ['real', 'Réel'], annonce: ['announced', 'Annoncé'] };
  const statusTag = (s, label, date) => `<span class="status" data-status="${s}">${esc(label)}${date ? ` <span class="status-date">${esc(date)}</span>` : ''}</span>`;
  const caseStatus = c => { const k = (CASE_META[c.id] || {}).statut || 'reel'; const [s, l] = STATUS_OF[k] || STATUS_OF.reel; return statusTag(s, l); };
  const missionTag = id => { const m = MIS[id]; return m ? statusTag(m.status, m.label) : ''; };
  const extLink = ([t, u]) => /^https?:/.test(u) ? `<a href="${esc(u)}" rel="noopener" target="_blank">${esc(t)}</a>` : `<a href="${esc(u)}">${esc(t)}</a>`;
  // missions -> places on the map (the uses they answer)
  const MIS_PLACES = {};
  CASES.forEach(c => (c.missions || []).forEach(id => { (MIS_PLACES[id] = MIS_PLACES[id] || []).push(c); }));

  /* ======================================================================== state */
  const st = {
    view: 'map', tool: 'pan', layer: 'vraie-couleur', sel: { kind: 'layer', id: 'vraie-couleur' },
    vis: {}, date: {}, op: {}, relief: true,
    vec: { geo: true, usages: true, enquetes: true, missions: false, regions: false },
    compare: false, cmpA: {}, cmpSet: 'B', curtain: 50,
    region: null, pts: [], closed: false, result: null, cur: null, hover: null, timer: 0,
  };
  ORDER.forEach(id => { const L = LAYERS[id]; st.vis[id] = id === 'vraie-couleur'; st.date[id] = (PAIRS[id] || [])[1] || L.dates[L.dates.length - 1]; st.op[id] = 1; st.cmpA[id] = (PAIRS[id] || [])[0] || L.dates[0]; });

  // pins (Épinglés), kept on this device
  const PIN_KEY = 'senspacelab.observer.pins.v1';
  let pins = [];
  try { pins = JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); if (!Array.isArray(pins)) pins = []; } catch (e) { pins = []; }
  const savePins = () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(pins)); } catch (e) { /* private mode */ } };

  /* ======================================================================== elements */
  const mapEl = $('[data-ob-map]', app), world = $('[data-ob-world]', app), stack = $('[data-ob-stack]', app), vec = $('[data-ob-vec]', app);
  const relief = $('[data-ob-relief]', app), curtain = $('[data-ob-curtain]', app), curtainImg = $('[data-ob-curtain-img]', app);
  const handle = $('[data-ob-handle]', app), curtainRange = $('[data-ob-curtain-range]', app), curtainInput = $('[data-ob-curtain-input]', app);
  const hud = $('[data-ob-hud]', app), hudT = $('[data-ob-hud-t]', app), scaleEl = $('[data-ob-scale]', app), hint = $('[data-ob-hint]', app);
  const railEl = $('[data-ob-rail]', app), insp = $('[data-ob-insp]', app), inspBody = $('[data-ob-insp-body]', app);
  const track = $('[data-ob-track]', app), globeEl = $('[data-ob-globe]', app);
  world.style.width = W + 'px'; world.style.height = H + 'px';
  relief.src = E.base.relief;

  /* ======================================================================== the vector calques (SVG in image pixels) */
  const px = (lon, lat) => G.toPx(lon, lat);
  let geoSvg = '';
  // the flat map draws Senegal and its five neighbours: data/eo/borders-sn.js (11 Kio, tools/borders-extract.js) instead of the
  // whole world (vendor/world-50m.js, 756 Ko), which only the 2D globe of secours needs (loaded on demand, makeScene)
  const TOPO = window.WORLD50 || window.GL_BORDERS_SN;
  let feats = (window.d3 && window.topojson && TOPO) ? topojson.feature(TOPO, TOPO.objects.countries).features : [];
  const SN = feats.find(f => f.id === '686');
  if (feats.length) {
    const proj = d3.geoTransform({ point(x, y) { const p = px(x, y); this.stream.point(p[0], p[1]); } });
    const path = d3.geoPath(proj);
    const others = feats.filter(f => ['270', '478', '466', '324', '624'].includes(f.id));
    geoSvg = others.map(f => `<path class="nb" d="${path(f)}"/>`).join('') + (SN ? `<path class="sn" d="${path(SN)}"/>` : '');
  }
  const TOWNS = [['Dakar', 14.69, -17.45, 'l'], ['Saint-Louis', 16.03, -16.49, 'r'], ['Touba', 14.85, -15.88, 'r'], ['Kaolack', 14.15, -16.07, 'r', -6], ['Ziguinchor', 12.56, -16.27, 'r'],
    ['Tambacounda', 13.77, -13.67, 'r'], ['Matam', 15.66, -13.26, 'r'], ['Kédougou', 12.56, -12.18, 'r'], ['Podor', 16.65, -14.96, 'r'], ['Bakel', 14.9, -12.46, 'r']];
  const at = (lon, lat, inner, cls = '', attrs = '') => { const [x, y] = px(lon, lat); return `<g class="${cls}" transform="translate(${f1(x)} ${f1(y)})" ${attrs}><g class="s">${inner}</g></g>`; };
  const label = (t, side = 'r', dy = 4) => `<text x="${side === 'l' ? -8 : 8}" y="${dy}" text-anchor="${side === 'l' ? 'end' : 'start'}">${esc(t)}</text>`;
  // Kaolack's label sits a little higher: the square of the Kaffrine chef-lieu is just east of it
  geoSvg += TOWNS.map(([n, la, lo, side, dy]) => at(lo, la, `<circle r="3"/>${label(n, side, dy == null ? 4 : dy)}`, 'town')).join('');
  const isSel = (k, id) => st.sel.kind === k && st.sel.id === id;

  function vecRegions() {
    // a chef-lieu that is already a town of the map keeps the town's label (no second label beside it)
    // (its square sits on the town's dot, so nothing touches the town's label)
    const towns = new Map(st.vec.geo ? TOWNS.map(t => [t[0], t]) : []);
    return Q.regions.map(r => { const t = towns.get(r.nom); return at(t ? t[2] : r.lon, t ? t[1] : r.lat, `<title>Région de ${esc(r.nom)}</title><circle class="hit" r="12"/><rect x="-4" y="-4" width="8" height="8"/>${t ? '' : label(r.nom, r.side, 4 + (r.dy || 0))}`, 'reg' + (st.region === r.id ? ' is-sel' : ''), `data-hit="region:${r.id}"`); }).join('');
  }
  function vecUsages() {
    return CASES.map(c => at(c.lon, c.lat, `<title>${esc(c.title)}</title><circle class="hit" r="14"/><rect x="-6" y="-6" width="12" height="12" transform="rotate(45)"/>`, 'pin' + (isSel('usage', c.id) ? ' is-sel' : ''), `data-hit="usage:${c.id}"`)).join('');
  }
  function vecEnq() {
    return ENQ.map(e => at(e.lon, e.lat, `<title>Enquête ${e.n} : ${esc(e.titre)}</title><circle class="hit" r="16"/><rect x="-11" y="-11" width="22" height="22"/><text y="5" text-anchor="middle">${e.n}</text>`, 'enq' + (isSel('enquete', e.id) ? ' is-sel' : ''), `data-hit="enquete:${e.id}"`)).join('');
  }
  function vecMissions() {
    let s = '';
    Object.keys(MIS_PLACES).forEach(id => {
      const m = MIS[id]; if (!m) return;
      const seen = new Set();
      MIS_PLACES[id].forEach(c => {
        const k = c.lat.toFixed(1) + c.lon.toFixed(1); if (seen.has(k)) return; seen.add(k);
        // several missions on one use: stacked above the use pin
        const j = Object.keys(MIS_PLACES).filter(o => MIS[o] && MIS_PLACES[o].includes(c)).indexOf(id);
        s += at(c.lon, c.lat, `<g transform="translate(14 ${-16 - j * 20})"><title>${esc(m.title)} · ${esc(m.label)}</title><circle class="hit" r="10"/><circle class="mk" r="6.5"/>${label(m.title, 'r', 4)}</g>`, `mis is-${m.status}` + (isSel('mission', id) ? ' is-sel' : ''), `data-hit="mission:${id}"`);
      });
    });
    return s;
  }
  // GaindéSat-1A over Dakar: visibility radius at 10° of elevation, from 430 km (GLPhysics, tested)
  const radiusKm = c => (P && P.footprintRadiusKm ? P.footprintRadiusKm(430, 10) : c.radius);
  function swath(c) {
    // what one pass sees (sun-synchronous descending pass, i ≈ 98.6°) or where the satellite can be heard
    const D2R = Math.PI / 180, kmTo = (dx, dy) => px(c.lon + dx / (111.32 * Math.cos(c.lat * D2R)), c.lat + dy / 110.57);
    if (c.swath) {
      const h = Math.PI + Math.asin(Math.cos(98.6 * D2R) / Math.cos(c.lat * D2R)), ux = Math.sin(h), uy = Math.cos(h), vx = uy, vy = -ux, L = 900, w = c.swath[1] / 2;
      const pts = [[L, w], [L, -w], [-L, -w], [-L, w]].map(([a, b]) => kmTo(a * ux + b * vx, a * uy + b * vy));
      return `<polygon class="swath" points="${pts.map(p => p.map(f1).join(',')).join(' ')}"/>`;
    }
    if (c.radius) {
      const r = radiusKm(c);
      let d = '';
      for (let k = 0; k <= 96; k++) { const a = k / 96 * 2 * Math.PI, p = kmTo(r * Math.cos(a), r * Math.sin(a)); d += (k ? 'L' : 'M') + f1(p[0]) + ',' + f1(p[1]); }
      return `<path class="reach" d="${d}Z"/>`;
    }
    return '';
  }
  function drawVec() {
    const u = st.sel.kind === 'usage' ? BY_CASE[st.sel.id] : null;
    vec.innerHTML =
      `<g data-g="usage">${u ? swath(u) : ''}</g>` +
      (st.vec.geo ? `<g data-g="geo">${geoSvg}</g>` : '') +
      (st.vec.regions ? `<g data-g="regions">${vecRegions()}</g>` : '') +
      (st.vec.usages ? `<g data-g="usages">${vecUsages()}</g>` : '') +
      (st.vec.enquetes ? `<g data-g="enquetes">${vecEnq()}</g>` : '') +
      (st.vec.missions ? `<g data-g="missions">${vecMissions()}</g>` : '') +
      `<g data-g="measure"></g><g data-g="cursor"></g>`;
    drawMeasure(); declutterSoon();
  }

  /* ======================================================================== image stack */
  function drawStack() {
    relief.hidden = !st.relief;
    const want = ORDER.filter(id => st.vis[id]);
    $$('img', stack).forEach(img => { if (!want.includes(img.dataset.layer)) img.remove(); });
    want.forEach(id => {
      let img = $(`img[data-layer="${id}"]`, stack);
      if (!img) { img = document.createElement('img'); img.dataset.layer = id; img.draggable = false; stack.appendChild(img); }
      const L = LAYERS[id], src = L.files[st.date[id]];
      if (img.getAttribute('src') !== src) img.src = src;
      img.alt = `${NAME[id]}, ${dateLabel(id, st.date[id], true)}`;
      img.style.zIndex = ORDER.length - ORDER.indexOf(id);   // the top of the rail list is drawn on top
      img.style.opacity = (L.kind === 'overlay' ? 0.92 : 1) * st.op[id];
      img.className = 'is-' + L.kind;
    });
    // comparison curtain: the active layer at date A, left of the handle
    const on = st.compare && st.view === 'map';
    curtain.hidden = handle.hidden = curtainRange.hidden = !on;
    if (on) {
      const L = LAYERS[st.layer], a = st.cmpA[st.layer];
      if (curtainImg.getAttribute('src') !== L.files[a]) curtainImg.src = L.files[a];
      curtainImg.alt = `${NAME[st.layer]}, ${dateLabel(st.layer, a, true)} (date A)`;
      curtainImg.style.opacity = L.kind === 'overlay' ? 0.92 : 1;
      curtain.style.clipPath = `inset(0 ${100 - st.curtain}% 0 0)`;
      curtainInput.value = st.curtain; curtainInput.style.setProperty('--p', st.curtain + '%');
      $('[data-ob-tag-a]', app).textContent = 'A · ' + dateLabel(st.layer, a, true);
      $('[data-ob-tag-b]', app).textContent = 'B · ' + dateLabel(st.layer, st.date[st.layer], true);
      placeHandle();
    }
    const L = LAYERS[st.layer], note = (L.notes || {})[st.date[st.layer]];
    hudT.innerHTML = `<b>${esc(NAME[st.layer])}</b> · ${esc(dateLabel(st.layer, st.date[st.layer], true))}${st.vis[st.layer] ? '' : ' · <i>masqué</i>'}`;
    hud.innerHTML = `<p>${statusTag('real', 'Réel', dmy(st.date[st.layer]))}</p>${note ? `<p>${esc(note)}</p>` : ''}<p>Image : ${esc(L.source.replace(/^NASA EOSDIS GIBS \/ Worldview — /, '').replace(/\.\s*$/, ''))}, via NASA GIBS. Détail : ${esc(L.resolution)}.</p>`;
    $('[data-ob-crumb]', app).textContent = crumb();
    const hb = $('[data-ob-hide]', app);
    hb.setAttribute('aria-pressed', String(!st.vis[st.layer]));
    hb.setAttribute('aria-label', st.vis[st.layer] ? 'Masquer le calque' : 'Afficher le calque');
    hb.dataset.tip = st.vis[st.layer] ? 'Masquer le calque' : 'Afficher le calque';
  }
  function crumb() {
    const s = st.sel;
    if (s.kind === 'usage') return BY_CASE[s.id].title;
    if (s.kind === 'enquete') return 'Enquête ' + BY_ENQ[s.id].n;
    if (s.kind === 'region') return 'Région de ' + REG[s.id].nom;
    if (s.kind === 'mission') return MIS[s.id].title;
    return NAME[st.layer];
  }

  /* ======================================================================== pan and zoom */
  const z = { k: 1, x: 0, y: 0, min: 0.2, max: 12, fit: 0, userMoved: false };
  const box = () => mapEl.getBoundingClientRect();
  function applyZ() {
    world.style.transform = `translate(${z.x.toFixed(2)}px, ${z.y.toFixed(2)}px) scale(${z.k.toFixed(5)})`;
    world.style.setProperty('--ik', String(1 / z.k));
    world.classList.toggle('is-pixelated', z.k > 3);
    placeHandle(); drawScale(); declutterSoon();
  }
  /* a town label never sits under an enquête square (at small scales, e.g. the phone): flip it to the other side, else hide it */
  var declutterRaf = 0;
  function declutterSoon() { cancelAnimationFrame(declutterRaf); declutterRaf = requestAnimationFrame(declutter); }
  function declutter() {
    const boxes = [...vec.querySelectorAll('.enq rect')].map(r => r.getBoundingClientRect());
    const hit = b => boxes.some(q => b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top);
    vec.querySelectorAll('.town text').forEach(t => {
      if (!t.dataset.x) { t.dataset.x = t.getAttribute('x'); t.dataset.anchor = t.getAttribute('text-anchor'); }
      t.setAttribute('x', t.dataset.x); t.setAttribute('text-anchor', t.dataset.anchor); t.style.visibility = '';
      if (!boxes.length || !hit(t.getBoundingClientRect())) return;
      t.setAttribute('x', String(-Number(t.dataset.x))); t.setAttribute('text-anchor', t.dataset.anchor === 'end' ? 'start' : 'end');
      if (hit(t.getBoundingClientRect())) t.style.visibility = 'hidden';
    });
  }
  function fitPx(x0, y0, x1, y1, margin = 28) {
    const r = box(); if (!r.width || !r.height) return;
    const k = Math.min((r.width - 2 * margin) / (x1 - x0), (r.height - 2 * margin) / (y1 - y0));
    z.k = Math.max(z.min, Math.min(z.max, k));
    z.x = (r.width - (x1 - x0) * z.k) / 2 - x0 * z.k; z.y = (r.height - (y1 - y0) * z.k) / 2 - y0 * z.k;
    applyZ();
  }
  function fitLonLat(b, margin) { const [x0, y0] = px(b[0], b[3]), [x1, y1] = px(b[2], b[1]); fitPx(x0, y0, x1, y1, margin); }
  const SENEGAL = [-17.6, 12.25, -11.3, 16.75];
  function fitSenegal() { fitLonLat(SENEGAL, 20); z.fit = z.k; status(); }
  function zoomAt(k, cx, cy) {
    const r = box(); if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
    const nk = Math.max(z.min, Math.min(z.max, k));
    z.x = cx - (cx - z.x) * nk / z.k; z.y = cy - (cy - z.y) * nk / z.k; z.k = nk; z.userMoved = true; applyZ(); status();
  }
  function toWorld(e) { const r = box(); return [(e.clientX - r.left - z.x) / z.k, (e.clientY - r.top - z.y) / z.k]; }
  const inImage = ([x, y]) => x >= 0 && y >= 0 && x <= W && y <= H;
  const clampImg = ([x, y]) => [Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y))];

  // scale bar: a round number of km measured on the parallel at the centre of the view (GLMesure grid.pixelKm, tested)
  function drawScale() {
    const r = box(); if (!r.width) return;
    const cy = (r.height / 2 - z.y) / z.k, lat = G.toLonLat(0, Math.max(0, Math.min(H, cy)))[1];
    const kmPerScreenPx = G.pixelKm(lat).dx / z.k;
    const target = 110 * kmPerScreenPx, steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
    const km = steps.reduce((b, s) => (s <= target ? s : b), steps[0]);
    scaleEl.querySelector('span').style.width = (km / kmPerScreenPx).toFixed(1) + 'px';
    scaleEl.querySelector('b').textContent = fr(km, 0) + ' km';
  }

  /* ======================================================================== comparison curtain */
  function placeHandle() {
    if (handle.hidden) return;
    const x = z.x + st.curtain / 100 * W * z.k, r = box();
    handle.style.transform = `translateX(${Math.max(0, Math.min(r.width, x)).toFixed(1)}px)`;
  }
  function setCurtain(p) { st.curtain = Math.max(0, Math.min(100, p)); curtain.style.clipPath = `inset(0 ${100 - st.curtain}% 0 0)`; curtainInput.value = st.curtain; curtainInput.style.setProperty('--p', st.curtain + '%'); placeHandle(); }
  curtainInput.addEventListener('input', () => setCurtain(+curtainInput.value));
  let hDrag = false;
  handle.addEventListener('pointerdown', e => { hDrag = true; handle.setPointerCapture(e.pointerId); e.stopPropagation(); });
  handle.addEventListener('pointermove', e => { if (!hDrag) return; const r = box(); setCurtain((e.clientX - r.left - z.x) / (W * z.k) * 100); });
  handle.addEventListener('pointerup', () => { hDrag = false; });
  function setCompare(on) {
    st.compare = on;
    $('[data-ob-compare]', app).setAttribute('aria-pressed', String(on));
    if (on) { st.vis[st.layer] = true; st.cmpSet = 'B'; if (st.date[st.layer] === st.cmpA[st.layer]) { const ds = LAYERS[st.layer].dates; st.date[st.layer] = ds[ds.length - 1]; } setCurtain(50); }
    drawStack(); drawTimeline(); renderRail();
  }

  /* ======================================================================== timeline (frise) */
  function drawTimeline() {
    const L = LAYERS[st.layer], ds = L.dates, cur = st.date[st.layer], A = st.cmpA[st.layer];
    const t = d => Date.parse(d), t0 = t(ds[0]), t1 = t(ds[ds.length - 1]);
    const pos = (d, i) => ds.length < 2 ? 50 : (ds.length <= 3 ? i / (ds.length - 1) : (t(d) - t0) / (t1 - t0)) * 100;
    track.innerHTML = `<span class="ob-axis" aria-hidden="true"></span>` + ds.map((d, i) => {
      const lab = dateLabel(st.layer, d), y = d.slice(0, 4);
      const showY = (i === 0 || y !== ds[i - 1].slice(0, 4)) && !lab.includes(y), isA = st.compare && d === A;
      return `<button type="button" class="ob-tick${isA ? ' is-a' : ''}" style="left:${pos(d, i).toFixed(2)}%" data-d="${d}" aria-pressed="${d === cur}" aria-label="${esc(dateLabel(st.layer, d, true))}${isA ? ', date A de la comparaison' : ''}"><i aria-hidden="true"></i><span aria-hidden="true">${esc(lab)}${showY ? ` <small>${y}</small>` : ''}</span>${isA ? '<em aria-hidden="true">A</em>' : ''}</button>`;
    }).join('');
    layoutTicks();
    $('[data-ob-date]', app).textContent = dateLabel(st.layer, cur, true);
    $('[data-ob-date-sub]', app).innerHTML = st.compare
      ? `· A : ${esc(dateLabel(st.layer, A, true))} <span class="ob-ab gl-seg" role="group" aria-label="Date réglée par la frise"><button type="button" data-ab="A" aria-pressed="${st.cmpSet === 'A'}">Régler A</button><button type="button" data-ab="B" aria-pressed="${st.cmpSet === 'B'}">Régler B</button></span>`
      : `· ${esc(NAME[st.layer])} · ${ds.length} date${ds.length > 1 ? 's' : ''}`;
  }
  /* only the labels that fit are written (the chosen date and date A first, then the ends, then the others from the left);
   * the others appear on hover or keyboard focus. Nothing overlaps at any width. */
  function layoutTicks() {
    const w = track.clientWidth; if (!w) return;
    const items = $$('.ob-tick', track).map((t, i) => {
      t.classList.remove('is-hid'); const s = t.querySelector('span'); s.style.removeProperty('--dx');
      return { t, s, i, w: s.offsetWidth, x: parseFloat(t.style.left) / 100 * w };
    });
    const n = items.length, edge = Math.max(0, (parseFloat(getComputedStyle(track).marginLeft) || 26) - 2), gap = 10;
    const prio = it => it.t.getAttribute('aria-pressed') === 'true' ? 0 : it.t.classList.contains('is-a') ? 1 : (it.i === 0 || it.i === n - 1) ? 2 : 3;
    const taken = [];
    items.slice().sort((a, b) => prio(a) - prio(b) || a.i - b.i).forEach(it => {
      let l = it.x - it.w / 2, r = it.x + it.w / 2, dx = 0;
      if (l < -edge) dx = -edge - l; else if (r > w + edge) dx = w + edge - r;
      l += dx; r += dx;
      if (taken.some(([a, b]) => l < b + gap && r > a - gap)) { it.t.classList.add('is-hid'); return; }
      taken.push([l, r]); if (dx) it.s.style.setProperty('--dx', dx.toFixed(1) + 'px');
    });
  }
  new ResizeObserver(() => layoutTicks()).observe(track);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutTicks);
  track.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) { stop(); setDate(b.dataset.d, st.compare ? st.cmpSet : 'B'); } });
  $('[data-ob-time]', app).addEventListener('click', e => { const b = e.target.closest('[data-ab]'); if (b) { st.cmpSet = b.dataset.ab; drawTimeline(); } });
  function setDate(d, which = 'B') {
    if (!LAYERS[st.layer].files[d]) return;
    if (which === 'A') st.cmpA[st.layer] = d; else st.date[st.layer] = d;
    st.vis[st.layer] = true;
    drawStack(); drawTimeline(); refreshCard(); syncUrl(); status();
  }
  function step(dir) {
    const ds = LAYERS[st.layer].dates, which = st.compare ? st.cmpSet : 'B';
    const cur = which === 'A' ? st.cmpA[st.layer] : st.date[st.layer], i = ds.indexOf(cur);
    setDate(ds[(i + dir + ds.length) % ds.length], which);
  }
  const playBtn = $('[data-ob-play]', app);
  function stop() { if (!st.timer) return; clearInterval(st.timer); st.timer = 0; playBtn.innerHTML = '<svg width="18" height="18" aria-hidden="true"><use href="#i-play"/></svg>'; playBtn.setAttribute('aria-label', 'Faire défiler les dates'); }
  function play() {
    if (st.timer) { stop(); return; }
    playBtn.innerHTML = '<svg width="18" height="18" aria-hidden="true"><use href="#i-pause"/></svg>'; playBtn.setAttribute('aria-label', 'Arrêter le défilement');
    step(1); st.timer = setInterval(() => step(1), 1100);
  }
  playBtn.addEventListener('click', play);
  $('[data-ob-prev]', app).addEventListener('click', () => { stop(); step(-1); });
  $('[data-ob-next]', app).addEventListener('click', () => { stop(); step(1); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

  /* ======================================================================== rail (calques) */
  const eyeBtn = (key, on, name) => `<button class="ob-eye" type="button" data-eye="${key}" aria-pressed="${on}" aria-label="${on ? 'Masquer' : 'Afficher'} ${esc(name)}"><svg width="16" height="16" aria-hidden="true"><use href="#i-eye"/></svg></button>`;
  const pinBtn = (key, name) => { const on = pins.includes(key); return `<button class="ob-pinb" type="button" data-pinb="${key}" aria-pressed="${on}" aria-label="${on ? 'Désépingler' : 'Épingler'} ${esc(name)}"><svg width="14" height="14" aria-hidden="true"><use href="#i-pin"/></svg></button>`; };
  function itemOf(key) {
    const [k, id] = key.split(':');
    if (k === 'layer' && LAYERS[id]) return { name: NAME[id], icon: ICON[id], sub: LAYERS[id].dates.length + ' dates', n: LAYERS[id].dates.length };
    if (k === 'usage' && BY_CASE[id]) return { name: BY_CASE[id].title, icon: BY_CASE[id].icon, sub: BY_CASE[id].place };
    if (k === 'enquete' && BY_ENQ[id]) return { name: BY_ENQ[id].titre, icon: 'target', sub: 'Enquête ' + BY_ENQ[id].n + ' · ' + BY_ENQ[id].verbe };
    if (k === 'mission' && MIS[id]) return { name: MIS[id].title, icon: 'missions', sub: MIS[id].label };
    return null;
  }
  function row(key, { eye, after = '' } = {}) {
    const it = itemOf(key); if (!it) return '';
    const [k, id] = key.split(':');
    const active = (k === 'layer' && st.sel.kind === 'layer' && st.layer === id) || (st.sel.kind === k && st.sel.id === id);
    return `<div class="ob-row${active ? ' is-active' : ''}" data-row="${key}">${eye != null ? eyeBtn(key, eye, it.name) : '<span class="ob-eye-sp" aria-hidden="true"></span>'}<button class="gl-rail-item ob-item" type="button" data-pick="${key}"${active ? ' aria-current="true"' : ''}><svg width="16" height="16" aria-hidden="true"><use href="#i-${it.icon}"/></svg><span class="ob-item-t" title="${esc(it.name)} · ${esc(it.sub)}"><span>${esc(it.name)}</span>${it.n ? `<small class="ob-item-n">${it.n}<span class="sr-only"> dates</span></small>` : `<small><span class="sr-only">, </span>${esc(it.sub)}</small>`}</span>${after}</button>${pinBtn(key, it.name)}</div>`;
  }
  // pass S: only the real images are open at first; the group of what is selected opens by itself (done())
  const openGroups = { pins: true, layers: true, ref: false, usages: false, enquetes: false, missions: false };
  const GROUP_OF = { layer: 'layers', usage: 'usages', enquete: 'enquetes', mission: 'missions', region: 'ref' };
  function group(id, title, body, head = '', n = '') {
    return `<section class="ob-grp" data-grp="${id}"><div class="ob-grp-h"><button class="ob-grp-t" type="button" data-grp-t="${id}" aria-expanded="${openGroups[id]}"><svg class="ob-caret" width="12" height="12" aria-hidden="true"><use href="#i-chevron"/></svg><span>${title}</span>${n !== '' ? `<span class="ob-grp-n">${n}</span>` : ''}</button>${head}</div><div class="ob-grp-body"${openGroups[id] ? '' : ' hidden'}>${body}</div></section>`;
  }
  function renderRail() {
    const keep = railEl.parentNode.scrollTop;
    let h = '';
    if (pins.length) h += group('pins', 'Épinglés', pins.map(k => row(k, { eye: k.startsWith('layer:') ? !!st.vis[k.slice(6)] : null })).join(''), '', pins.length);
    h += group('layers', 'Images réelles <small>NASA GIBS</small>', LAYER_UI.map(([g, ls]) => `<p class="ob-sub">${g}</p>` + ls.filter(([id]) => LAYERS[id]).map(([id]) => row('layer:' + id, { eye: !!st.vis[id] })).join('')).join(''), '', ORDER.length);
    h += group('ref', 'Repères', [['geo', 'Frontières et villes', 'map', st.vec.geo], ['relief', 'Relief (fond)', 'earth', st.relief], ['regions', 'Chefs-lieux des 14 régions', 'pin', st.vec.regions]]
      .map(([k, n, ic, on]) => `<div class="ob-row" data-row="ref:${k}">${eyeBtn('ref:' + k, on, n)}<span class="gl-rail-item ob-item is-static"><svg width="16" height="16" aria-hidden="true"><use href="#i-${ic}"/></svg><span class="ob-item-t"><span>${n}</span></span></span></div>`).join(''));
    h += group('usages', 'Usages <small>sourcés</small>', D.sectors.map(s => { const cs = CASES.filter(c => c.sector === s); return cs.length ? `<p class="ob-sub">${esc(s)}</p>` + cs.map(c => row('usage:' + c.id)).join('') : ''; }).join(''), eyeBtn('vec:usages', st.vec.usages, 'les usages sur la carte'), CASES.length);
    h += group('enquetes', 'Enquêtes <small>à toi de mesurer</small>', ENQ.map(e => row('enquete:' + e.id)).join(''), eyeBtn('vec:enquetes', st.vec.enquetes, 'les enquêtes sur la carte'), ENQ.length);
    const misIds = Object.keys(MIS).filter(id => MIS_PLACES[id]);
    h += group('missions', 'Missions <small>qui y répondent</small>', misIds.map(id => row('mission:' + id, { after: `<i class="ob-mk is-${MIS[id].status}" aria-hidden="true"></i>` })).join(''), eyeBtn('vec:missions', st.vec.missions, 'les missions sur la carte'), misIds.length);
    railEl.innerHTML = h;
    railEl.parentNode.scrollTop = keep;
  }
  railEl.addEventListener('click', e => {
    const gt = e.target.closest('[data-grp-t]');
    if (gt) { const id = gt.dataset.grpT; openGroups[id] = !openGroups[id]; gt.setAttribute('aria-expanded', String(openGroups[id])); gt.closest('.ob-grp').querySelector('.ob-grp-body').hidden = !openGroups[id]; return; }
    const eye = e.target.closest('[data-eye]');
    if (eye) {
      const [k, id] = eye.dataset.eye.split(':');
      if (k === 'layer') { st.vis[id] = !st.vis[id]; drawStack(); refreshCard(); }
      else if (k === 'ref') { if (id === 'relief') st.relief = !st.relief; else st.vec[id] = !st.vec[id]; drawStack(); drawVec(); }
      else if (k === 'vec') { st.vec[id] = !st.vec[id]; drawVec(); }
      renderRail(); refocus(`[data-eye="${eye.dataset.eye}"]`);
      return;
    }
    const pb = e.target.closest('[data-pinb]');
    if (pb) { const k = pb.dataset.pinb, i = pins.indexOf(k); if (i >= 0) pins.splice(i, 1); else pins.unshift(k); savePins(); renderRail(); refocus(`[data-pinb="${k}"]`); return; }
    const pk = e.target.closest('[data-pick]');
    if (pk) { pick(pk.dataset.pick, { solo: true }); if (matchMedia('(max-width: 1023px)').matches && window.GLInspector) GLInspector.rail('closed'); else refocus(`[data-pick="${pk.dataset.pick}"]`); }
  });
  // ↑ ↓ (or J K) walk the rail items, as in every list of the site
  railEl.addEventListener('keydown', e => {
    if (!['ArrowDown', 'ArrowUp'].includes(e.key) && !(['j', 'k'].includes(e.key) && !e.ctrlKey && !e.metaKey)) return;
    const items = $$('[data-pick]', railEl).filter(b => b.offsetParent), i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = items[Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' || e.key === 'j' ? 1 : -1)))];
    n.focus();
  });
  function refocus(sel) { const el = $(sel, railEl); if (el) el.focus({ preventScroll: true }); }

  /* ======================================================================== selection */
  function pick(key, opts = {}) {
    const [k, id] = String(key).split(':');
    if (k === 'layer') selectLayer(id, opts);
    else if (k === 'usage') selectUsage(id, opts);
    else if (k === 'enquete') selectEnquete(id, opts);
    else if (k === 'mission') selectMission(id, opts);
    else if (k === 'region') selectRegion(id, opts);
  }
  function activateLayer(id, date, solo) {
    if (!LAYERS[id]) id = 'vraie-couleur';
    if (st.layer !== id) stop();
    st.layer = id;
    if (solo) ORDER.forEach(o => { st.vis[o] = o === id; });
    st.vis[id] = true;
    if (date && LAYERS[id].files[date]) st.date[id] = date;
  }
  function selectLayer(id, opts = {}) { activateLayer(id, opts.date, opts.solo !== false); st.sel = { kind: 'layer', id: st.layer }; done(opts); }
  function selectUsage(id, opts = {}) {
    const c = BY_CASE[id]; if (!c) return;
    if (c.layer && LAYERS[c.layer[0]]) activateLayer(c.layer[0], c.layer[1], true);
    st.sel = { kind: 'usage', id }; st.vec.usages = true; done(opts);
  }
  function selectEnquete(id, opts = {}) {
    const q = BY_ENQ[id]; if (!q) return;
    activateLayer(q.layer, q.date0, true);
    st.sel = { kind: 'enquete', id }; st.vec.enquetes = true; done(opts);
    if (st.view === 'map' && !opts.noFit) { fitLonLat(q.view, 24); z.userMoved = true; }
  }
  function selectMission(id, opts = {}) { if (!MIS[id]) return; st.sel = { kind: 'mission', id }; st.vec.missions = true; done(opts); }
  function selectRegion(id, opts = {}) { if (!REG[id]) return; st.region = id; st.sel = { kind: 'region', id }; st.vec.regions = true; done(opts); }
  function done(opts) {
    if (st.view !== 'map') setView('map', { instant: true });
    if (GROUP_OF[st.sel.kind]) openGroups[GROUP_OF[st.sel.kind]] = true;
    drawStack(); drawVec(); drawTimeline(); renderRail(); renderCard(); syncUrl(); status();
    const row = $('.ob-row.is-active', railEl); if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    if (opts.reveal !== false && window.GLInspector && app.dataset.inspector === 'hidden') GLInspector.inspector('shown');
  }

  /* ======================================================================== inspector cards */
  const sec = (h, body, cls = '') => `<section class="gl-insp-section${cls ? ' ' + cls : ''}">${h ? `<h3>${h}</h3>` : ''}${body}</section>`;
  /* pass S (docs/v7/simplification-S.md): a card shows its title, status, main sentence and main control; the rest sits in
   * folding sections (.gl-fold of the shell, closed by default). GLShell remembers them per key; this page also keeps their
   * state while it redraws a card (a new date redraws the card of a calque). */
  const foldOpen = {};
  app.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details[data-fold]')) foldOpen[d.dataset.fold] = d.open; }, true);
  function fold(key, title, body, o = {}) {
    const k = 'observer.' + key;
    return `<details class="gl-fold${o.cls ? ' ' + o.cls : ''}" data-fold="${k}"${foldOpen[k] ? ' open' : ''}><summary>${title}${o.meta != null && o.meta !== '' ? ` <span class="gl-fold-meta">${o.meta}</span>` : ''}</summary><div class="gl-fold-body">${body}</div></details>`;
  }
  const folds = (...fs) => { const h = fs.filter(Boolean).join(''); return h ? `<section class="gl-insp-section ob-folds">${h}</section>` : ''; };
  // open a fold from a script (a toolbar button): ahead of GLShell, so its first pass keeps it open
  function openFold(d) { if (!d) return; d.dataset.foldReady = '1'; if (window.GLShell && GLShell.fold) GLShell.fold(d, true); else d.open = true; }
  function legendHtml(L) {
    if (!L.legend) return `<p class="ob-muted">${esc(L.short_fr)}</p>`;
    const g = L.legend;
    if (g.stops.length === 1) return `<p class="ob-leg-dot"><i style="background:${g.stops[0].c}"></i>${esc(L.short_fr)} <small>(${esc(L.unit)})</small></p>`;
    const pos = v => g.scale === 'log' ? (Math.log10(v) - Math.log10(g.min)) / (Math.log10(g.max) - Math.log10(g.min)) : (v - g.min) / (g.max - g.min);
    let lo = g.min, hi = g.max, k0 = 0, k1 = 1;
    if (L.id === 'temperature-sol') { lo = 0; hi = 70; k0 = pos(0); k1 = pos(70); }
    // a colour scale is data: drawn as hard-edged cells, never an interface gradient
    const N = 40, col = t => { const v = k0 + t * (k1 - k0); let c = g.stops[0].c; for (const s of g.stops) if (pos(s.v) <= v + 1e-9) c = s.c; return c; };
    const cells = Array.from({ length: N }, (_, i) => `<i style="background:${col((i + 0.5) / N)}"></i>`).join('');
    const ticks = g.scale === 'log' ? [0.01, 0.1, 1, 10].map(v => [pos(v), String(v).replace('.', ',')]) : [0, 0.5, 1].map(t => [k0 + t * (k1 - k0), fr(lo + (hi - lo) * t, hi - lo < 2 ? 2 : 0)]);
    return `<div class="ob-leg"><div class="ob-leg-bar" aria-hidden="true">${cells}</div><div class="ob-leg-ticks">${ticks.map(([t, s]) => `<span style="left:${(((t - k0) / (k1 - k0)) * 100).toFixed(1)}%">${s}</span>`).join('')}</div><p class="ob-leg-unit">${esc(L.short_fr)} · ${esc(L.unit)}</p></div>`;
  }
  // the v6 texts of a calque (templates in observer.html): the first sentence stays in view, the rest folds
  function layerInfo(id) {
    const tpl = document.getElementById('ob-info-' + id); if (!tpl) return null;
    const box = document.createElement('div'); box.innerHTML = tpl.innerHTML;
    const what = box.querySelector('.ob-what'), h3 = box.querySelector('.ob-h3');
    const title = h3 ? h3.textContent.trim() : 'Ce que le Sénégal peut en tirer';
    if (what) what.remove(); if (h3) h3.remove();
    return { what: what ? what.outerHTML : '', title, rest: box.innerHTML.trim(), n: box.querySelectorAll('.ob-uses li').length };
  }
  function cardLayer() {
    const id = st.layer, L = LAYERS[id], d = st.date[id], note = (L.notes || {})[d], info = layerInfo(id);
    const live = L.gibs_layer && !L.composite ? `<a href="https://worldview.earthdata.nasa.gov/?v=${E.bbox.join(',')}&amp;l=${L.gibs_layer},Coastlines_15m&amp;t=${d}" target="_blank" rel="noopener">La même couche dans NASA Worldview, en ligne <svg width="14" height="14" aria-hidden="true"><use href="#i-external"/></svg></a>` : '';
    return sec('', `<p class="ob-kicker">Calque · image réelle</p><h2 class="ob-h">${esc(NAME[id])}</h2>
        <p class="ob-tags">${statusTag('real', 'Réel', dmy(d))}</p>
        ${note ? `<p class="ob-note">${esc(note)}</p>` : ''}${info ? info.what : ''}
        <div class="ob-ctl"><label class="gl-field"><span>Opacité <output data-op-out>${Math.round(st.op[id] * 100)} %</output></span><input class="range" type="range" min="0" max="100" value="${Math.round(st.op[id] * 100)}" style="--p:${Math.round(st.op[id] * 100)}%" data-op></label>
        <button class="btn btn-sm btn-line" type="button" data-act="hide">${st.vis[id] ? 'Masquer' : 'Afficher'} <kbd>H</kbd></button></div>`) +
      folds(
        fold('layer.legend', 'Légende', legendHtml(L)),
        info && info.rest ? fold('layer.uses', esc(info.title), info.rest, { cls: 'ob-info', meta: info.n || '' }) : '',
        usagesOfLayer(id),
        fold('layer.source', 'D’où vient l’image', `<dl class="ob-dl"><dt>Satellite et produit</dt><dd>${esc(L.source)}</dd><dt>Détail</dt><dd>${esc(L.resolution)}</dd><dt>Fréquence</dt><dd>${esc(L.frequency)}</dd><dt>Date</dt><dd>${esc(dateLabel(id, d, true))}</dd></dl>
          <p class="ob-muted ob-small">Image enregistrée dans le site le ${dmy(E.generated)} : elle s’affiche sans connexion. ${live}</p><p class="ob-credit">${esc(E.credit_fr)}${L.credit_extra ? ' ' + esc(L.credit_extra) : ''}</p>`));
  }
  function usagesOfLayer(id) {
    const cs = CASES.filter(c => c.layer && c.layer[0] === id);
    return cs.length ? fold('layer.linked', 'Usages qui se lisent sur ce calque', `<ul class="ob-links">${cs.map(c => `<li><button type="button" class="ob-link" data-go="usage:${c.id}">${esc(c.title)}</button> <small>${esc(c.place)}</small></li>`).join('')}</ul>`, { meta: cs.length }) : '';
  }
  function fmtH(h) {
    if (h < 1) return Math.round(h * 60) + ' min';
    if (h < 48) return fr(h, Math.abs(h - Math.round(h)) > 0.05 ? 1 : 0) + ' h';
    const d = h / 24; return fr(d, d < 10 && Math.abs(d - Math.round(d)) > 0.05 ? 1 : 0) + ' jours';
  }
  function howMany(c) {
    const s = c.sim; if (!s) return '';
    if (s.need == null) return fold('usage.howmany', 'Combien de satellites ?', `<p class="ob-muted">Besoin : ${esc(s.needTxt)}.</p><p class="ob-verdict is-ok"><b>Un seul suffit.</b> Un satellite géostationnaire reste au-dessus de la même région${s.r1 ? `, avec une nouvelle image toutes les ${fmtH(s.r1)}` : ''} : rien à faire tourner.</p>`, { cls: 'ob-howmany' });
    return fold('usage.howmany', 'Combien de satellites ?', `<p class="ob-muted">Besoin : ${esc(s.needTxt)}.</p>
      <label class="gl-field ob-n"><span>Satellites comme ${esc(s.sensor)} <output data-hm-out>1</output></span><input class="range" type="range" min="1" max="48" value="1" data-hm></label>
      <p class="ob-verdict" data-hm-res aria-live="polite"></p>
      <p class="ob-muted ob-small">Un seul satellite revoit le lieu environ toutes les ${mark(fmtH(s.r1), { mark: 'H', note: 'Ordre de grandeur de la revisite d’un seul satellite de ce type, repris des fiches des capteurs (docs/06_impact_sources.md).' })}. Avec n satellites bien répartis, on divise par n. Les nuages ne sont pas comptés.</p>`, { cls: 'ob-howmany' });
  }
  function updateHowMany() {
    const inp = $('[data-hm]', inspBody), out = $('[data-hm-res]', inspBody); if (!inp || st.sel.kind !== 'usage') return;
    const s = BY_CASE[st.sel.id].sim, n = +inp.value, r = s.r1 / n, ok = r <= s.need, needN = Math.ceil(s.r1 / s.need);
    $('[data-hm-out]', inspBody).textContent = n;
    inp.setAttribute('aria-valuetext', n + ' satellite' + (n > 1 ? 's' : ''));
    inp.style.setProperty('--p', ((n - 1) / 47 * 100) + '%');
    out.className = 'ob-verdict ' + (ok ? 'is-ok' : 'is-ko');
    out.innerHTML = `<b>${ok ? 'Tient' : 'Ne tient pas'}</b> Avec ${n} satellite${n > 1 ? 's' : ''}, une image environ toutes les ${mark(fmtH(r), { mark: 'H', note: 'Revisite d’un satellite divisée par ' + n + ' ; satellites bien répartis, nuages non comptés.' })}. ${ok ? (n === needN ? `Il en faut au moins ${needN}.` : '') : `Il en faudrait au moins ${needN}.`}`;
  }
  function cardUsage(c) {
    const L = c.layer && LAYERS[c.layer[0]];
    const cap = c.swath ? `Bande bleue : ce que ${esc(c.swath[0])} voit en un seul passage, ${fr(c.swath[1], 0)} km de large.`
      : c.radius ? `Cercle : d’où l’on pouvait capter GaindéSat-1A passant au-dessus de Dakar à 430 km d’altitude, à plus de 10° au-dessus de l’horizon : ${mark(fr(radiusKm(c), 0) + ' km', { mark: 'C', fn: 'GLPhysics.footprintRadiusKm', args: [430, 10], test: TEST_PHY, domain: 'Terre sphérique' })} de rayon.`
        : c.geo ? 'Un satellite géostationnaire voit tout le pays en permanence : pas de bande à dessiner.' : '';
    const ms = (c.missions || []).filter(id => MIS[id]);
    return sec('', `<p class="ob-kicker">Usage · ${esc(c.sector)}</p><h2 class="ob-h">${esc(c.title)}</h2><p class="ob-place">${esc(c.place)}</p>
        <p class="ob-tags">${caseStatus(c)} <span class="ob-muted ob-small">sources vérifiées le ${dmy(D.checked || '2026-12-03')}</span></p>
        <p class="ob-what">${c.pb}</p>
        <dl class="ob-read">${c.read.map(([k, v, u]) => `<div><dt>${k}</dt><dd>${mark(v + (u ? ' ' + u : ''), { mark: 'S', note: 'Voir les sources de cet usage, en bas de la fiche.' })}</dd></div>`).join('')}</dl>
        ${cap ? `<p class="ob-muted ob-small ob-cap">${cap}</p>` : ''}`) +
      folds(
        fold('usage.sees', 'Ce que voit le satellite', `<p>${c.sees}</p>${L ? `<p class="ob-muted ob-small">Sur la carte : ${esc(NAME[L.id])}, ${esc(dateLabel(L.id, c.layer[1], true))}.</p>` : ''}`),
        fold('usage.who', 'Qui s’en sert', `<p>${c.who}</p>`),
        ms.length ? fold('usage.missions', 'Les missions qui y répondent', `<ul class="ob-mis">${ms.map(id => `<li><a href="missions.html?m=${id}">${esc(MIS[id].title)}</a> ${missionTag(id)}<br><small>${esc(MIS[id].what)}</small></li>`).join('')}</ul>`, { meta: ms.length }) : '',
        // the status stays in view in the title of the fold: an idea of SenSpaceLab, written « Projet imaginé »
        fold('usage.idea', `Et demain ? ${statusTag('imagined', 'Projet imaginé')}`, `<p>${c.idee}</p><p class="ob-muted ob-small">Idée de SenSpaceLab, pas un projet réel.</p>`),
        howMany(c),
        fold('usage.class', 'En classe', `<ul class="ob-links">${c.classe.map(([t, h]) => h ? `<li><a href="${esc(h)}">${esc(t)}</a></li>` : `<li>${esc(t)}</li>`).join('')}</ul>`, { meta: c.classe.length }),
        fold('usage.sources', 'Sources', `<p class="ob-src">${c.src.map(extLink).join(' · ')}${L ? ` · ${esc(E.credit_fr)}` : ''}</p>`, { meta: c.src.length + (L ? 1 : 0) }));
  }
  let store = {};
  const KEY = 'senspacelab.carte';
  function loadStore() { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); store = s && typeof s === 'object' ? s : {}; } catch (e) { store = {}; } return store; }
  function saveStore() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
  function cardEnquete(q) {
    loadStore();
    const mine = store.enquetes && store.enquetes[q.id] && store.enquetes[q.id].resume;
    return sec('', `<p class="ob-kicker">Enquête ${q.n} · ${esc(q.lieu)}</p><h2 class="ob-h">${esc(q.titre)}</h2><p class="ob-tags">${statusTag('real', 'Réel')} <span class="ob-muted ob-small">images NASA GIBS datées</span></p>
        <p class="ob-what">${q.resume}</p>${mine ? `<p class="ob-mine">Ta dernière mesure : <b class="ob-mono">${esc(mine)}</b></p>` : ''}
        <p><a class="btn btn-sm" href="enquete.html?id=${q.id}">${mine ? 'Reprendre l’enquête' : 'Commencer l’enquête'} <svg width="16" height="16" aria-hidden="true"><use href="#i-arrow"/></svg></a></p>`) +
      folds(
        fold('enquete.problem', 'Le problème', `<p>${q.probleme}</p>`),
        fold('enquete.what', 'Ce qu’on mesure', `<p>${esc(q.verbe)}, sur le calque ${esc(NAME[q.layer] || q.layer)} : ${q.dates.map(d => esc(dateLabel(q.layer, d, true))).join(', ')}.</p><p class="ob-muted ob-small">${q.donnees}</p>`));
  }
  function cardRegion(r) {
    const items = [...ENQ.filter(e => (e.regions || []).includes(r.id)).map(e => ['enquete:' + e.id, 'Enquête ' + e.n + ' : ' + e.titre]),
      ...CASES.filter(c => ((CASE_META[c.id] || {}).regions || []).includes(r.id)).map(c => ['usage:' + c.id, c.title])];
    return sec('', `<p class="ob-kicker">Région</p><h2 class="ob-h">${esc(r.nom)}</h2><p class="ob-muted ob-small">Chef-lieu : ${fr(Math.abs(r.lat), 2)}° N, ${fr(Math.abs(r.lon), 2)}° O.</p>`) +
      sec('Ce qui la concerne', items.length ? `<ul class="ob-links">${items.map(([k, t]) => `<li><button type="button" class="ob-link" data-go="${k}">${esc(t)}</button></li>`).join('')}</ul>` : '<p class="ob-muted">Pas encore d’enquête ni d’usage sourcé pour cette région.</p>') +
      folds(fold('region.limits', 'Limites des régions', '<p class="ob-muted ob-small">Nous n’avons pas de fichier de limites des régions vérifié. Seules les frontières du pays sont tracées (Natural Earth, 1:50 M, donc approximatives).</p>', { cls: 'is-quiet' }));
  }
  function cardMission(id) {
    const m = MIS[id], cs = MIS_PLACES[id] || [];
    return sec('', `<p class="ob-kicker">Mission</p><h2 class="ob-h">${esc(m.title)}</h2><p class="ob-tags">${missionTag(id)}</p><p class="ob-what">${esc(m.what)}</p>
        <p><a class="btn btn-sm btn-line" href="missions.html?m=${id}">Ouvrir la fiche de la mission <svg width="16" height="16" aria-hidden="true"><use href="#i-arrow"/></svg></a></p>
        <p class="ob-muted ob-small ob-honest">${m.status === 'imagined' ? 'Projet imaginé par SenSpaceLab, sans lien avec un projet réel.' : 'SenSpaceLab est indépendant, sans lien officiel avec l’ASES ni SENSAT. <a href="a-propos.html">En savoir plus</a>'}</p>`) +
      folds(fold('mission.uses', 'Les usages auxquels elle répond', `<ul class="ob-links">${cs.map(c => `<li><button type="button" class="ob-link" data-go="usage:${c.id}">${esc(c.title)}</button> <small>${esc(c.place)}</small></li>`).join('')}</ul>`, { meta: cs.length }));
  }
  function renderCard() {
    const s = st.sel;
    let h;
    if (s.kind === 'usage') h = cardUsage(BY_CASE[s.id]);
    else if (s.kind === 'enquete') h = cardEnquete(BY_ENQ[s.id]);
    else if (s.kind === 'region') h = cardRegion(REG[s.id]);
    else if (s.kind === 'mission') h = cardMission(s.id);
    else h = cardLayer();
    insp.classList.toggle('is-sand', s.kind === 'usage');
    inspBody.innerHTML = `<div data-ob-measure>${measureCard()}</div>` + h;
    inspBody.parentNode.scrollTop = 0;
    updateHowMany(); ndviCalc();
  }
  function refreshCard() { if (st.sel.kind === 'layer') { const sc = insp.scrollTop; renderCard(); insp.scrollTop = sc; } }
  inspBody.addEventListener('input', e => {
    if (e.target.matches('[data-op]')) { st.op[st.layer] = +e.target.value / 100; $('[data-op-out]', inspBody).textContent = e.target.value + ' %'; e.target.style.setProperty('--p', e.target.value + '%'); drawStack(); }
    if (e.target.matches('[data-hm]')) updateHowMany();
    if (e.target.matches('[data-nd]')) ndviCalc();
  });
  inspBody.addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (go) { pick(go.dataset.go, { solo: true }); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'hide') toggleHide();
    else if (act === 'clear') clearMeasure();
    else if (act === 'close') closePoly();
    else if (act === 'undo-pt') { st.pts.pop(); st.closed = false; st.result = null; drawMeasure(); renderMeasure(); }
    else if (act === 'keep') keepMeasure();
  });
  // links of the data to observer.html?… change the view without reloading the page
  app.addEventListener('click', e => {
    const a = e.target.closest('a[href^="observer.html?"]'); if (!a) return;
    const q = new URLSearchParams(a.getAttribute('href').split('?')[1]);
    if (q.get('couche') && LAYERS[q.get('couche')]) { e.preventDefault(); selectLayer(q.get('couche'), { date: q.get('date') }); }
    else if (q.get('usage') && BY_CASE[q.get('usage')]) { e.preventDefault(); selectUsage(q.get('usage')); }
  });

  /* ======================================================================== measuring */
  const TOOL_NAME = { pan: 'Déplacer', regle: 'Règle', surface: 'Surface', pixels: 'Pixels', ndvi: 'NDVI' };
  const HINT = {
    regle: 'Règle : touche deux points sur l’image.',
    surface: 'Surface : pose les coins, puis touche le premier coin ou appuie sur Entrée.',
    pixels: 'Pixels : entoure une zone, puis ferme le contour.',
    ndvi: 'NDVI : touche un champ sur le calque Végétation (mai ou septembre 2025).',
  };
  function setTool(t) {
    if (!TOOL_NAME[t]) t = 'pan';
    st.tool = t; app.dataset.tool = t;
    $$('[data-tool-btn]', app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.toolBtn === t)));
    st.pts = []; st.closed = false; st.result = null;
    if (t === 'ndvi' && st.layer !== 'vegetation-ndvi') { activateLayer('vegetation-ndvi', st.date['vegetation-ndvi'] === '2025-05-01' ? '2025-05-01' : '2025-09-01', true); if (st.sel.kind === 'layer') st.sel.id = st.layer; drawStack(); drawTimeline(); renderRail(); syncUrl(); }
    hint.hidden = t === 'pan'; hint.textContent = HINT[t] || '';
    if (st.view !== 'map') setView('map', { instant: true });
    if (t !== 'pan' && !st.cur) { const r = box(); st.cur = clampImg([(r.width / 2 - z.x) / z.k, (r.height / 2 - z.y) / z.k]); }
    renderCard(); drawMeasure(); status();
    if (t !== 'pan' && window.GLInspector && app.dataset.inspector === 'hidden') GLInspector.inspector('shown');
  }
  $$('[data-tool-btn]', app).forEach(b => b.addEventListener('click', () => setTool(b.dataset.toolBtn)));
  function clearMeasure() { st.pts = []; st.closed = false; st.result = null; drawMeasure(); renderMeasure(); }
  const lonlat = p => G.toLonLat(p[0], p[1]);
  const kmOf = (a, b) => { const [lo1, la1] = lonlat(a), [lo2, la2] = lonlat(b); return M.distanceKm(la1, lo1, la2, lo2); };
  const coord = ([x, y]) => { const [lon, lat] = G.toLonLat(x, y); return `${fr(Math.abs(lat), 2)}° ${lat >= 0 ? 'N' : 'S'}, ${fr(Math.abs(lon), 2)}° ${lon < 0 ? 'O' : 'E'}`; };

  let closeR = 9;   // screen px around the first corner that closes a contour: 22 for a finger (set on pointerdown)
  function place(p) {
    p = clampImg(p);
    const t = st.tool;
    if (t === 'regle') {
      if (st.pts.length >= 2) { st.pts = []; st.result = null; }
      st.pts.push(p);
      if (st.pts.length === 2) st.result = { kind: 'regle', km: kmOf(st.pts[0], st.pts[1]), a: st.pts[0], b: st.pts[1] };
    } else if (t === 'surface' || t === 'pixels') {
      if (st.closed) { st.pts = []; st.closed = false; st.result = null; }
      const f = st.pts[0];
      if (st.pts.length >= 3 && Math.hypot(p[0] - f[0], p[1] - f[1]) < closeR / z.k) { closePoly(); return; }
      st.pts.push(p);
    } else if (t === 'ndvi') { st.pts = [p]; st.result = ndviAt(p); }
    drawMeasure(); renderMeasure();
  }
  function closePoly() {
    if (st.pts.length < 3 || st.closed) return;
    st.closed = true;
    const res = { kind: st.tool, km2: M.polygonAreaKm2(st.pts.map(lonlat)), n: st.pts.length };
    if (st.tool === 'pixels') {
      // pixels of the image whose centre is inside the contour, and their true area on the sphere
      const xs = st.pts.map(q => q[0]), ys = st.pts.map(q => q[1]);
      let n = 0, area = 0;
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(H - 1, Math.ceil(Math.max(...ys))); y++) {
        const a = G.pixelKm(G.toLonLat(0, y + 0.5)[1]).area;
        for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(W - 1, Math.ceil(Math.max(...xs))); x++) if (M.inPolygon(x + 0.5, y + 0.5, st.pts)) { n++; area += a; }
      }
      res.pix = n; res.pixKm2 = area;
      const d = st.date['eau-crues'];
      if (st.layer === 'eau-crues' && PIX && PIX.flood && PIX.flood.dates[d]) {
        const bits = M.unpackBits(PIX.flood.dates[d], PIX.flood.crop.w * PIX.flood.crop.h);
        const w = M.maskAreaInPolygon(bits, PIX.flood.crop, G, st.pts);
        res.water = { n: w.n, km2: w.km2, date: d };
      }
    }
    st.result = res;
    drawMeasure(); renderMeasure();
  }
  const ndviCache = {};
  function ndviAt(p) {
    const [lon, lat] = lonlat(p), N = PIX && PIX.ndvi, d = st.date['vegetation-ndvi'];
    const base = { kind: 'ndvi', lon, lat, date: d };
    if (st.layer !== 'vegetation-ndvi') return Object.assign(base, { msg: 'Choisis d’abord le calque Végétation (NDVI).' });
    if (!N || !N.grids[d]) return Object.assign(base, { msg: 'La page n’a extrait les valeurs que pour mai et septembre 2025. Choisis l’une de ces deux dates dans la frise.' });
    const g = ndviCache[d] = ndviCache[d] || M.unpackValues(N.grids[d], N.gw * N.gh);
    const i = Math.floor((p[0] - N.crop.x0) / N.step), j = Math.floor((p[1] - N.crop.y0) / N.step);
    if (i < 0 || j < 0 || i >= N.gw || j >= N.gh) return Object.assign(base, { msg: 'Hors de la zone extraite : le centre et l’ouest du pays.' });
    const v = g[j * N.gw + i];
    if (v == null) return Object.assign(base, { msg: 'Pas de valeur ici (mer ou nuage).' });
    const zone = Object.keys(N.zones).find(k => { const b = N.zones[k].box; return lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]; });
    return Object.assign(base, { v, zone });
  }
  function ndviCalc() {
    const a = $('[data-nd="pir"]', inspBody), b = $('[data-nd="red"]', inspBody), out = $('[data-nd-out]', inspBody); if (!a || !b || !out || !P) return;
    const pir = +a.value / 100, red = +b.value / 100;
    a.style.setProperty('--p', a.value + '%'); b.style.setProperty('--p', b.value + '%');
    $('[data-nd-pir]', inspBody).textContent = a.value + ' %'; $('[data-nd-red]', inspBody).textContent = b.value + ' %';
    out.innerHTML = 'NDVI = ' + mark(fr(P.ndvi(pir, red), 2), { mark: 'C', fn: 'GLPhysics.ndvi', args: [pir, red], test: TEST_PHY, domain: 'réflectances entre 0 et 1' });
  }
  function measureCard() {
    if (st.tool === 'pan') return '';
    const r = st.result, t = st.tool;
    let body = '';
    if (t === 'regle') {
      body = r ? `<p class="ob-big">${mark(fr(r.km, r.km < 10 ? 2 : 1) + ' km', { mark: 'C', fn: 'GLMesure.distanceKm', args: [+lonlat(r.a)[1].toFixed(4), +lonlat(r.a)[0].toFixed(4), +lonlat(r.b)[1].toFixed(4), +lonlat(r.b)[0].toFixed(4)], test: TEST_GEO, domain: 'sphère de rayon 6 371 km' })}</p><p class="ob-muted ob-small">De ${coord(r.a)} à ${coord(r.b)}. Un pixel fait environ ${fr(G.pixelKm(lonlat(r.a)[1]).dx, 2)} km de large : compte deux pixels d’erreur.</p>`
        : `<p class="ob-muted">${st.pts.length ? 'Premier point posé. Touche le second.' : 'Touche deux points sur l’image.'}</p>`;
    } else if (t === 'surface' || t === 'pixels') {
      if (r) {
        body = `<p class="ob-big">${mark(fr(r.km2, r.km2 < 100 ? 1 : 0) + ' km²', { mark: 'C', fn: 'GLMesure.polygonAreaKm2', args: [r.n + ' coins'], test: TEST_GEO, domain: 'sphère de rayon 6 371 km' })}</p>`;
        if (t === 'pixels') {
          body += `<dl class="ob-dl"><dt>Pixels dedans</dt><dd>${mark(fr(r.pix, 0), { mark: 'C', fn: 'GLMesure.inPolygon', args: ['centre de chaque pixel'], test: TEST_GEO })}</dd><dt>Surface de ces pixels</dt><dd>${mark(fr(r.pixKm2, 0) + ' km²', { mark: 'C', fn: 'GLMesure.grid().pixelKm', test: TEST_GEO, domain: 'image équirectangulaire de 1 200 × 833 pixels' })}</dd>${r.water ? `<dt>Pixels d’eau, ${esc(dateLabel('eau-crues', r.water.date, true))}</dt><dd>${mark(fr(r.water.n, 0) + ' px, ' + fr(r.water.km2, 0) + ' km²', { mark: 'C', fn: 'GLMesure.maskAreaInPolygon', test: TEST_GEO, domain: 'masque d’eau extrait de l’image par tools/carte-extract.js' })}</dd>` : ''}</dl>
            <p class="ob-muted ob-small">${r.water ? 'Change de date dans la frise et refais le contour pour comparer.' : (st.layer === 'eau-crues' ? 'Le masque d’eau ne couvre que la vallée du fleuve.' : 'Sur le calque Crues du fleuve, le compteur trouve aussi les pixels d’eau.')}</p>`;
        }
      } else body = `<p class="ob-muted">${st.pts.length ? `${st.pts.length} coin${st.pts.length > 1 ? 's' : ''} posé${st.pts.length > 1 ? 's' : ''}.${st.pts.length >= 3 ? ' Touche le premier coin pour fermer.' : ' Il en faut au moins 3.'}` : 'Pose les coins de la zone sur l’image.'}</p>
        <p class="ob-btns"><button class="btn btn-sm" type="button" data-act="close"${st.pts.length >= 3 ? '' : ' disabled'}>Fermer le contour</button><button class="btn btn-sm btn-line" type="button" data-act="undo-pt"${st.pts.length ? '' : ' disabled'}>Retirer le dernier coin</button></p>`;
    } else if (t === 'ndvi') {
      body = r ? (r.msg ? `<p class="ob-muted">${esc(r.msg)}</p>` : `<p class="ob-big">NDVI ${mark(fr(r.v, 2), { mark: 'C', fn: 'GLMesure.valueFromColor', args: ['couleur du pixel', 'légende du calque'], test: TEST_GEO, domain: 'lu sur les couleurs de l’image : un ordre de grandeur' })}</p><p class="ob-muted ob-small">À ${coord(st.pts[0])}, ${esc(dateLabel('vegetation-ndvi', r.date, true))}${r.zone ? ', ' + esc(PIX.ndvi.zones[r.zone].nom) : ''}.</p>`) : '<p class="ob-muted">Touche un champ sur l’image.</p>';
      body += fold('measure.ndvi', 'Calcule-le à la main', `<p class="ob-muted ob-small">NDVI = (PIR − R) / (PIR + R). Une plante en bonne santé renvoie beaucoup de proche infrarouge (PIR) et peu de rouge (R).</p>
        <label class="gl-field"><span>Proche infrarouge renvoyé <output data-nd-pir>50 %</output></span><input class="range" type="range" min="0" max="100" value="50" data-nd="pir"></label>
        <label class="gl-field"><span>Rouge renvoyé <output data-nd-red>8 %</output></span><input class="range" type="range" min="0" max="100" value="8" data-nd="red"></label>
        <p class="ob-big" data-nd-out></p>`);
    }
    const can = r && !r.msg;
    return sec(`Mesure · ${TOOL_NAME[t]}`, body + (can || st.pts.length ? `<p class="ob-btns">${can ? '<button class="btn btn-sm" type="button" data-act="keep">Garder dans mon carnet</button>' : ''}${st.pts.length ? '<button class="btn btn-sm btn-line" type="button" data-act="clear">Effacer <kbd>Échap</kbd></button>' : ''}</p>` : ''), 'ob-measure');
  }
  function renderMeasure() {
    const b = $('[data-ob-measure]', inspBody);
    if (!b) { renderCard(); return; }
    b.innerHTML = measureCard(); ndviCalc(); status();
  }
  function keepMeasure() {
    const r = st.result; if (!r) return;
    loadStore(); store.v = 1; store.observer = Array.isArray(store.observer) ? store.observer : [];
    const e = { t: Date.now(), tool: r.kind, layer: st.layer, date: st.date[st.layer] };
    if (r.kind === 'regle') { e.km = +r.km.toFixed(2); e.text = fr(r.km, 1) + ' km'; e.pts = [r.a, r.b].map(p => lonlat(p).map(v => +v.toFixed(4))); }
    else if (r.kind === 'ndvi') { e.ndvi = r.v; e.text = 'NDVI ' + fr(r.v, 2); e.pts = [[+r.lon.toFixed(4), +r.lat.toFixed(4)]]; }
    else { e.km2 = +r.km2.toFixed(1); e.text = fr(r.km2, 0) + ' km²' + (r.pix != null ? ', ' + fr(r.pix, 0) + ' pixels' : ''); e.pts = st.pts.map(p => lonlat(p).map(v => +v.toFixed(4))); if (r.water) e.water = { n: r.water.n, km2: +r.water.km2.toFixed(1) }; }
    store.observer.unshift(e); store.observer = store.observer.slice(0, 50);
    const ok = saveStore();
    if (window.GLToast) GLToast.show({ title: ok ? 'Mesure gardée dans ton carnet' : 'Mesure non gardée', body: ok ? e.text + ' · ' + NAME[e.layer] : 'Le stockage de cet appareil est bloqué.', state: ok ? 'success' : 'error', undo: ok ? () => { loadStore(); store.observer = (store.observer || []).filter(x => x.t !== e.t); saveStore(); } : undefined });
  }
  function drawMeasure() {
    const g = $('[data-g="measure"]', vec), gc = $('[data-g="cursor"]', vec); if (!g) return;
    const Ps = st.pts, k = st.tool;
    const pt = p => `<g transform="translate(${f1(p[0])} ${f1(p[1])})"><g class="s"><circle r="4"/></g></g>`;
    const tag = (p, t, dy = -10) => `<g transform="translate(${f1(p[0])} ${f1(p[1])})"><g class="s"><text y="${dy}" text-anchor="middle">${t}</text></g></g>`;
    let s = '';
    if (k === 'regle' && Ps.length) {
      if (Ps.length === 2) s += `<line x1="${f1(Ps[0][0])}" y1="${f1(Ps[0][1])}" x2="${f1(Ps[1][0])}" y2="${f1(Ps[1][1])}"/>`;
      if (Ps.length === 2 && st.result) s += tag([(Ps[0][0] + Ps[1][0]) / 2, (Ps[0][1] + Ps[1][1]) / 2], fr(st.result.km, 1) + ' km');
      s += Ps.map(pt).join('');
    } else if ((k === 'surface' || k === 'pixels') && Ps.length) {
      const pts = Ps.map(p => p.map(f1).join(',')).join(' ');
      s += st.closed ? `<polygon points="${pts}"/>` : `<polyline points="${pts}"/>`;
      s += Ps.map(pt).join('');
      if (st.closed && st.result) s += tag(Ps.reduce((a, p) => [a[0] + p[0] / Ps.length, a[1] + p[1] / Ps.length], [0, 0]), fr(st.result.km2, 0) + ' km²', 4);
    } else if (k === 'ndvi' && Ps.length) {
      s += pt(Ps[0]);
      if (st.result && st.result.v != null) s += tag(Ps[0], fr(st.result.v, 2));
    }
    g.innerHTML = s;
    let c = '';
    if (k !== 'pan' && st.cur) {
      const last = Ps[Ps.length - 1];
      if (last && !st.closed && !(k === 'regle' && Ps.length === 2) && k !== 'ndvi') c += `<line class="band" x1="${f1(last[0])}" y1="${f1(last[1])}" x2="${f1(st.cur[0])}" y2="${f1(st.cur[1])}"/>`;
      c += `<g transform="translate(${f1(st.cur[0])} ${f1(st.cur[1])})"><g class="s"><circle r="6"/><line x1="-12" x2="-7"/><line x1="7" x2="12"/><line y1="-12" y2="-7"/><line y1="7" y2="12"/></g></g>`;
    }
    gc.innerHTML = c;
  }

  /* ======================================================================== pointer and keyboard on the map */
  /* one finger (or the mouse) drags, two fingers pinch to zoom around their middle (pass v8: phones). A finger that
   * wobbles less than 10 px still counts as a tap (4 px for the mouse); after a pinch, lifting the last finger places nothing. */
  let drag = null, downAt = null, pinch = null;
  const fingers = new Map();
  const midDist = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  function startPinch() {
    const m = midDist(), r = box();
    pinch = { d: m.d, k: z.k, wx: (m.x - r.left - z.x) / z.k, wy: (m.y - r.top - z.y) / z.k };
    drag = null; mapEl.classList.remove('is-dragging');
  }
  function endFinger(e) {
    fingers.delete(e.pointerId);
    if (pinch && fingers.size < 2) { pinch = null; drag = null; z.userMoved = true; status(); }
  }
  mapEl.addEventListener('pointerdown', e => {
    if (e.button > 1 || st.view !== 'map' || e.target.closest('.ob-zoom, .ob-handle, .ob-hud')) return;
    if (e.pointerType === 'touch') {
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { mapEl.setPointerCapture(e.pointerId); } catch (err) { /* already released */ }
      if (fingers.size === 2) { startPinch(); return; }
      if (fingers.size > 2 || pinch) return;
    }
    downAt = { x: e.clientX, y: e.clientY, slop: e.pointerType === 'mouse' ? 4 : 10 };
    closeR = e.pointerType === 'touch' ? 22 : 9;
    drag = { x: e.clientX - z.x, y: e.clientY - z.y, moved: false };
    mapEl.setPointerCapture(e.pointerId);
  });
  mapEl.addEventListener('pointercancel', e => { endFinger(e); drag = null; mapEl.classList.remove('is-dragging'); });
  mapEl.addEventListener('pointermove', e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (fingers.size < 2) return;
      const m = midDist(), r = box(), nk = Math.max(z.min, Math.min(z.max, pinch.k * m.d / pinch.d));
      z.k = nk; z.x = m.x - r.left - pinch.wx * nk; z.y = m.y - r.top - pinch.wy * nk; z.userMoved = true; applyZ();
      return;
    }
    const w = toWorld(e);
    st.hover = inImage(w) ? w : null;
    if (drag) {
      if (!drag.moved && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > downAt.slop) { drag.moved = true; mapEl.classList.add('is-dragging'); }
      if (drag.moved) { z.x = e.clientX - drag.x; z.y = e.clientY - drag.y; z.userMoved = true; applyZ(); }
    }
    if (st.tool !== 'pan') { st.cur = clampImg(w); drawMeasure(); }
    status();
  });
  mapEl.addEventListener('pointerup', e => {
    const wasPinch = !!pinch || (fingers.size > 1);
    endFinger(e);
    if (wasPinch) { drag = null; return; }
    const d = drag; drag = null; mapEl.classList.remove('is-dragging');
    if (!d || d.moved) return;
    if (st.tool === 'pan') {
      const el = document.elementFromPoint(e.clientX, e.clientY), hit = el && el.closest && el.closest('[data-hit]');
      if (hit) pick(hit.dataset.hit, { solo: true, noFit: true });
      return;
    }
    const w = toWorld(e); if (!inImage(w)) return;
    st.cur = w; place(w);
  });
  mapEl.addEventListener('pointerleave', () => { st.hover = null; status(); });
  mapEl.addEventListener('dblclick', e => {
    if (e.target.closest('.ob-hud')) return;
    if (st.tool === 'surface' || st.tool === 'pixels') { e.preventDefault(); if (st.pts.length > 3) st.pts.pop(); closePoly(); return; }
    if (st.tool === 'pan') { const r = box(); zoomAt(z.k * 2, e.clientX - r.left, e.clientY - r.top); }
  });
  mapEl.addEventListener('wheel', e => { if (st.view !== 'map' || e.target.closest('.ob-hud')) return; e.preventDefault(); const r = box(); zoomAt(z.k * Math.pow(1.0015, -e.deltaY * (e.deltaMode ? 30 : 1)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $$('[data-zoom]', app).forEach(b => b.addEventListener('click', () => zoomAt(z.k * (+b.dataset.zoom > 0 ? 1.5 : 1 / 1.5))));
  mapEl.addEventListener('keydown', e => {
    if (e.target !== mapEl || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(z.k * 1.5); return; }
    if (e.key === '-') { e.preventDefault(); zoomAt(z.k / 1.5); return; }
    if (st.tool === 'pan') return;
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) {
      e.preventDefault(); e.stopPropagation();
      const s = (e.shiftKey ? 24 : 4) / z.k, c = st.cur || [W / 2, H / 2];
      st.cur = clampImg([c[0] + k[0] * s, c[1] + k[1] * s]); st.hover = st.cur; drawMeasure(); status();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Enter' && (st.tool === 'surface' || st.tool === 'pixels') && st.pts.length >= 3 && !st.closed) { closePoly(); return; }
      place(st.cur || [W / 2, H / 2]);
    }
  }, true);

  /* ======================================================================== status bar */
  function status() {
    if (!window.GLShell || !GLShell.status) return;
    const p = st.hover || (st.tool !== 'pan' ? st.cur : null);
    let t;
    if (st.view === 'globe') t = 'Globe · glisser pour le faire tourner · Maj 1 : plonger sur le Sénégal';
    else {
      if (p) { const pk = G.pixelKm(lonlat(p)[1]); t = `${coord(p)} · 1 pixel ≈ ${fr(pk.dx, 2)} × ${fr(pk.dy, 2)} km`; }
      else t = `${NAME[st.layer]} · ${dateLabel(st.layer, st.date[st.layer], true)}`;
      t += ` · zoom ×${fr(z.k / (z.fit || z.k || 1), 1)} · outil : ${TOOL_NAME[st.tool]}`;
    }
    GLShell.status('main', t);
  }

  /* ======================================================================== globe -> map */
  let scene = null, globe = null, worldLoad = null;
  function makeScene() {
    if (scene || globe) return;
    // lot A: GLScene keeps one WebGL renderer per page and falls back to 2D by itself
    // (it draws its own 2D fallback when WebGL is missing or too slow)
    if (window.GLScene && GLScene.create) {
      try {
        const host = document.createElement('div');
        host.className = 'ob-globe-3d';
        globeEl.insertBefore(host, globeEl.firstChild);
        scene = GLScene.create(host, { quality: 'auto', label: 'La Terre et le Sénégal', time: Date.now(), view: { lat: 12, lon: -5 } });
        if (scene.setEarth) scene.setEarth({ night: true, clouds: false, terminator: true, senegal: true, dakar: true });
        $('[data-ob-globe-cv]', app).hidden = true;
        $('[data-ob-globe-cap]', app).textContent = 'La Terre éclairée par le Soleil à l’heure de ton appareil (scène commune de SenSpaceLab). Glisse pour la faire tourner.';
        return;
      } catch (err) { scene = null; }
    }
    if (!window.WORLD50) {
      if (!worldLoad) worldLoad = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = ASSETS + 'vendor/world-50m.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); })
        .then(() => { if (window.topojson && window.WORLD50) feats = topojson.feature(WORLD50, WORLD50.objects.countries).features; }, () => { /* keeps the six countries */ })
        .then(() => { if (!scene && !globe) { makeGlobe(); if (globe && st.view === 'globe') { globe.reset(); globe.spin(true); } } });
      return;
    }
    makeGlobe();
  }
  function makeGlobe() {
    globe = makeGlobe2D($('[data-ob-globe-cv]', app));
    $('[data-ob-globe-cap]', app).textContent = 'Globe dessiné en 2D : projection orthographique, frontières Natural Earth au 1:50 M. Glisse pour le faire tourner.';
  }
  function makeGlobe2D(cv) {
    if (!window.d3 || !feats.length || !SN) return null;
    const ctx = cv.getContext('2d');
    const proj = d3.geoOrthographic().clipAngle(90).precision(0.5), path = d3.geoPath(proj, ctx), grat = d3.geoGraticule10();
    const css = n => getComputedStyle(globeEl).getPropertyValue(n).trim();
    const C = { night: css('--night') || '#0A0D14', night2: css('--night-2') || '#121722', line: css('--night-line') || '#2A3446', real: css('--n-real') || '#6FD3E8', text: css('--n-text') || '#ECEAE4', text2: css('--n-text-2') || '#A7ADB8' };
    // deterministic stars (mulberry32, seed 686)
    let seed = 686; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const stars = Array.from({ length: 320 }, () => [rnd(), rnd(), 0.25 + rnd() * 0.6, rnd() < 0.1 ? 1.4 : 0.9]);
    const center = d3.geoCentroid(SN);
    const S = { rot: [-5, -12, 0], scale: 1, w: 0, h: 0, dpr: 1, raf: 0, spin: false, anim: false };
    const R0 = () => Math.min(S.w, S.h) * 0.4;
    function size() {
      const r = globeEl.getBoundingClientRect(); S.dpr = Math.min(1.5, window.devicePixelRatio || 1);
      S.w = r.width; S.h = r.height; cv.width = Math.max(1, Math.round(r.width * S.dpr)); cv.height = Math.max(1, Math.round(r.height * S.dpr));
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    }
    function draw() {
      if (!S.w) size(); if (!S.w) return;
      ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      ctx.fillStyle = C.night; ctx.fillRect(0, 0, S.w, S.h);
      const r = R0() * S.scale, fade = Math.max(0, 1 - (S.scale - 1) / 3);
      ctx.fillStyle = C.text;
      for (const [x, y, a, s] of stars) { ctx.globalAlpha = a * fade; ctx.fillRect(x * S.w, y * S.h, s, s); }
      ctx.globalAlpha = 1;
      proj.translate([S.w / 2, S.h / 2]).scale(r).rotate(S.rot);
      // the limb of the atmosphere (physical rendering: the only place where a gradient is allowed)
      if (r < Math.max(S.w, S.h)) {
        const gr = ctx.createRadialGradient(S.w / 2, S.h / 2, r * 0.985, S.w / 2, S.h / 2, r * 1.07);
        gr.addColorStop(0, 'rgba(111,211,232,0.30)'); gr.addColorStop(1, 'rgba(111,211,232,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(S.w / 2, S.h / 2, r * 1.07, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = C.night2; ctx.fill();
      ctx.beginPath(); path(grat); ctx.strokeStyle = C.line; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); feats.forEach(f => path(f)); ctx.fillStyle = '#1D2636'; ctx.fill(); ctx.strokeStyle = '#3A465B'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.beginPath(); path(SN); ctx.fillStyle = 'rgba(111,211,232,0.20)'; ctx.fill(); ctx.strokeStyle = C.real; ctx.lineWidth = 1.5; ctx.stroke();
      if (d3.geoDistance([-17.45, 14.69], [-S.rot[0], -S.rot[1]]) < Math.PI / 2) {
        const dk = proj([-17.45, 14.69]);
        ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(dk[0], dk[1], 3, 0, 2 * Math.PI); ctx.fill();
        ctx.font = '12px "IBM Plex Sans", system-ui, sans-serif'; ctx.fillStyle = C.text2; ctx.textAlign = 'right'; ctx.fillText('Dakar', dk[0] - 7, dk[1] + 4);
        if (S.scale > 2) { const c = proj(center); ctx.font = '500 15px "IBM Plex Sans", system-ui, sans-serif'; ctx.fillStyle = C.text; ctx.textAlign = 'center'; ctx.fillText('Sénégal', c[0], c[1] + 5); }
      }
    }
    // the Earth turns at a constant rate (physical time is linear): 6° per second
    let last = 0;
    function tick(t) {
      S.raf = 0;
      if (!S.spin || S.anim) return;
      if (last) S.rot = [S.rot[0] + (t - last) / 1000 * 6, S.rot[1], 0];
      last = t; draw(); S.raf = requestAnimationFrame(tick);
    }
    function spin(on) { S.spin = on && !reduced(); last = 0; if (S.spin && !S.raf) S.raf = requestAnimationFrame(tick); if (!S.spin) draw(); }
    function dive(ms = 1200) {
      return new Promise(res => {
        spin(false);
        const from = S.rot.slice(), to = [-center[0], -center[1], 0], s0 = S.scale;
        const s1 = Math.min(S.w * 0.8 / (7.2 * Math.PI / 180), S.h * 0.8 / (5 * Math.PI / 180)) / (R0() || 1);
        const ip = d3.geoInterpolate([-from[0], -from[1]], [-to[0], -to[1]]);
        if (reduced() || ms <= 0) { S.rot = to; S.scale = s1; draw(); res(); return; }
        const ease = t => 1 - Math.pow(1 - t, 3);   // a decelerating camera flight
        const t0 = performance.now();
        S.anim = true;
        const frame = now => {
          if (!S.anim) { res(); return; }
          const t = Math.min(1, (now - t0) / ms), e = ease(t), c = ip(Math.min(1, e * 1.15));
          S.rot = [-c[0], -c[1], 0]; S.scale = Math.exp(Math.log(s0) + (Math.log(s1) - Math.log(s0)) * e);
          draw();
          if (t < 1) requestAnimationFrame(frame); else { S.anim = false; res(); }
        };
        requestAnimationFrame(frame);
      });
    }
    function reset() { S.anim = false; S.scale = 1; S.rot = [-5, -12, 0]; size(); draw(); }
    let dg = null;
    cv.addEventListener('pointerdown', e => { dg = { x: e.clientX, y: e.clientY, r: S.rot.slice() }; cv.setPointerCapture(e.pointerId); S.anim = false; spin(false); });
    cv.addEventListener('pointermove', e => { if (!dg) return; const k = 90 / (R0() * S.scale); S.rot = [dg.r[0] + (e.clientX - dg.x) * k, Math.max(-80, Math.min(80, dg.r[1] - (e.clientY - dg.y) * k)), 0]; draw(); });
    cv.addEventListener('pointerup', () => { dg = null; });
    new ResizeObserver(() => { if (!globeEl.hidden) { size(); draw(); } }).observe(globeEl);
    return { draw, spin, dive, reset, stop: () => { S.anim = false; spin(false); } };
  }
  function setView(v, opts = {}) {
    if (v === st.view) return;
    st.view = v; app.dataset.view = v;
    $$('[data-view-btn]', app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.viewBtn === v)));
    if (v === 'globe') {
      const had = !!scene;
      stop(); globeEl.hidden = false; makeScene();
      if (globe) { globe.reset(); globe.spin(true); }
      if (scene && scene.resume) scene.resume();
      // back from the map (after a dive the camera sits over Senegal): show the whole Earth again
      if (had && scene && scene.flyTo) { try { scene.flyTo('earth', { ms: opts.instant || reduced() ? 0 : 700 }); } catch (e) { /* older engine */ } }
      if (window.GLMotion && !opts.instant) GLMotion.animate(globeEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 'd4' });
    } else {
      if (globe) globe.stop();
      if (scene && scene.pause) scene.pause();
      const a = !opts.instant && window.GLMotion ? GLMotion.animate(globeEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 'enter', easing: 'standard' }) : null;
      const hide = () => { if (st.view === 'map') globeEl.hidden = true; };
      if (a) a.onfinish = hide; else hide();
    }
    status(); drawStack();
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // the transition of plan §5.5: the globe dives on Senegal, then the flat map takes over (600 ms)
  let diving = false;
  async function diveToMap() {
    if (diving) return; diving = true;
    try {
      if (st.view !== 'globe') { setView('globe'); await wait(reduced() ? 0 : 450); }
      // the flight never blocks the page: if the engine does not report its end, the map takes over after 2 s
      if (scene && scene.flyTo) { try { await scene.flyTo('senegal', { ms: 1200 }); } catch (e) { /* interrupted */ } }
      else if (globe) await globe.dive(1200);
      if (st.view === 'globe') { z.userMoved = false; fitSenegal(); setView('map'); }
    } finally { diving = false; }
  }
  $$('[data-view-btn]', app).forEach(b => b.addEventListener('click', () => setView(b.dataset.viewBtn)));
  $('[data-ob-dive]', app).addEventListener('click', diveToMap);

  /* ======================================================================== toolbar */
  function toggleHide() { st.vis[st.layer] = !st.vis[st.layer]; drawStack(); renderRail(); refreshCard(); }
  function fitCmd() { if (st.view !== 'map') diveToMap(); else { z.userMoved = false; fitSenegal(); } }
  $('[data-ob-hide]', app).addEventListener('click', toggleHide);
  $('[data-ob-fit]', app).addEventListener('click', fitCmd);
  $('[data-ob-compare]', app).addEventListener('click', () => setCompare(!st.compare));
  $('[data-ob-howmany]', app).addEventListener('click', () => {
    if (st.sel.kind !== 'usage') { const c = CASES.find(x => x.layer && x.layer[0] === st.layer && x.sim && x.sim.need != null) || BY_CASE.cultures || CASES[0]; selectUsage(c.id); }
    if (window.GLInspector) GLInspector.inspector('shown');
    const s = $('.ob-howmany', inspBody); if (s) { openFold(s); s.scrollIntoView({ block: 'start' }); const i = $('input', s); if (i) i.focus({ preventScroll: true }); }
  });

  /* ======================================================================== commands (palette and shortcuts) */
  if (window.GLCommands) {
    const C = GLCommands, onMap = () => st.view === 'map';
    const notOnControl = e => !(e && e.target && e.target.closest && e.target.closest('button, a, input, select, textarea, summary, [data-peek], [role="application"]'));
    const reg = c => { try { C.register(c); } catch (err) { /* a key already taken stays with its owner */ } };
    reg({ id: 'observer.hide', title: 'Masquer ou afficher le calque', group: 'Observer', keywords: 'calque masquer afficher oeil', shortcut: 'h', run: toggleHide });
    reg({ id: 'observer.measure', title: 'Mesurer une distance (règle)', group: 'Observer', keywords: 'mesure regle distance km', shortcut: 'm', run: () => setTool(st.tool === 'pan' ? 'regle' : 'pan') });
    reg({ id: 'observer.prev', title: 'Date précédente', group: 'Observer', keywords: 'date frise avant', shortcut: 'arrowleft', when: e => onMap() && !(e && e.target === mapEl && st.tool !== 'pan'), run: () => { stop(); step(-1); } });
    reg({ id: 'observer.next', title: 'Date suivante', group: 'Observer', keywords: 'date frise apres', shortcut: 'arrowright', when: e => onMap() && !(e && e.target === mapEl && st.tool !== 'pan'), run: () => { stop(); step(1); } });
    reg({ id: 'observer.play', title: 'Faire défiler les dates', group: 'Observer', keywords: 'lecture frise dates defiler', shortcut: 'space', when: e => onMap() && notOnControl(e), run: play });
    reg({ id: 'observer.fit', title: 'Le Sénégal entier', group: 'Observer', keywords: 'senegal entier cadrer zoom', shortcut: 'shift+digit1', run: fitCmd });
    reg({ id: 'observer.cancel', title: 'Effacer la mesure en cours', group: 'Observer', keywords: 'effacer mesure', shortcut: 'escape', when: () => st.pts.length > 0, run: clearMeasure });
    reg({ id: 'observer.compare', title: 'Comparer deux dates (rideau)', group: 'Observer', keywords: 'comparer avant apres rideau', run: () => setCompare(!st.compare) });
    reg({ id: 'observer.globe', title: 'Le globe, puis la plongée sur le Sénégal', group: 'Observer', keywords: 'globe terre 3d plonger', run: diveToMap });
    ['surface', 'pixels', 'ndvi'].forEach(t => reg({ id: 'observer.tool.' + t, title: 'Outil : ' + TOOL_NAME[t], group: 'Observer', keywords: 'mesure outil compteur ' + t, run: () => setTool(t) }));
    ORDER.forEach(id => reg({ id: 'observer.couche.' + id, title: 'Calque : ' + NAME[id], group: 'Observer', keywords: 'observer image satellite ' + LAYERS[id].title_fr, run: () => selectLayer(id) }));
    CASES.forEach(c => reg({ id: 'observer.usage.' + c.id, title: 'Usage : ' + c.title, group: 'Observer', keywords: 'usage impact ' + c.sector + ' ' + c.place, run: () => selectUsage(c.id) }));
  }

  /* ======================================================================== URL */
  function syncUrl() {
    const q = new URLSearchParams(location.search);
    ['couche', 'date', 'usage', 'enquete', 'mission', 'r', 'layer', 'id'].forEach(k => q.delete(k));
    const s = st.sel;
    if (s.kind === 'usage') q.set('usage', s.id);
    else if (s.kind === 'enquete') q.set('enquete', s.id);
    else if (s.kind === 'mission') q.set('mission', s.id);
    else if (s.kind === 'region') q.set('r', s.id);
    else { q.set('couche', st.layer); q.set('date', st.date[st.layer]); }
    try { history.replaceState(null, '', location.pathname.split('/').pop() + '?' + q.toString()); } catch (e) { /* some file:// contexts */ }
  }

  /* ======================================================================== start */
  new ResizeObserver(() => { if (st.view === 'map' && !z.userMoved) fitSenegal(); else { placeHandle(); drawScale(); } }).observe(mapEl);
  const q = new URLSearchParams(location.search), h = decodeURIComponent(location.hash.slice(1));
  const cq = q.get('couche') || q.get('layer'), eq = q.get('enquete') || q.get('id');
  let explicit = true;
  if (q.get('usage') && BY_CASE[q.get('usage')]) selectUsage(q.get('usage'), { reveal: false });
  else if (eq && BY_ENQ[eq]) selectEnquete(eq, { reveal: false, noFit: true });
  else if (q.get('mission') && MIS[q.get('mission')]) selectMission(q.get('mission'), { reveal: false });
  else if (cq && LAYERS[cq]) selectLayer(cq, { date: q.get('date'), reveal: false });
  else if (LAYERS[h]) selectLayer(h, { reveal: false });
  else if (BY_CASE[h]) selectUsage(h, { reveal: false });
  else if (BY_ENQ[h]) selectEnquete(h, { reveal: false, noFit: true });
  else if (q.get('r') && REG[q.get('r')]) selectRegion(q.get('r'), { reveal: false });
  else { explicit = false; selectLayer('vraie-couleur', { reveal: false }); }
  if (q.get('r') && REG[q.get('r')] && st.sel.kind !== 'region') { st.region = q.get('r'); st.vec.regions = true; drawVec(); renderRail(); }
  fitSenegal();
  if (st.sel.kind === 'enquete') { fitLonLat(BY_ENQ[st.sel.id].view, 24); z.userMoved = true; }

  // first visit of the session with no target in the address: the globe turns, dives on Senegal, then the map
  let seen = true;
  try { seen = sessionStorage.getItem('senspacelab.observer.intro') === '1'; sessionStorage.setItem('senspacelab.observer.intro', '1'); } catch (e) { seen = true; }
  // phones and data saver: no globe at the first visit, three.js and its textures load only when « Globe » is chosen
  const light = (() => { try { return matchMedia('(max-width: 767px), (max-height: 500px)').matches || !!(navigator.connection && navigator.connection.saveData); } catch (e) { return false; } })();
  if (!explicit && !seen && !reduced() && !light) {
    setView('globe', { instant: true });
    setTimeout(() => { if (st.view === 'globe') diveToMap(); }, 700);
  }
  /* ======================================================================== phone: « Autres outils » menu
   * Under 768 px the toolbar keeps the view switch, Déplacer and Règle; the other tools are reached from this menu,
   * whose items click the (hidden) toolbar buttons, so the behaviour stays in one place. */
  const moreBtn = $('[data-ob-more]', app), moreMenu = $('[data-ob-more-menu]', app);
  if (moreBtn && moreMenu) {
    const ITEMS = [['[data-tool-btn="surface"]', 'Mesurer une surface', 'radio'], ['[data-tool-btn="pixels"]', 'Compter les pixels', 'radio'], ['[data-tool-btn="ndvi"]', 'Lire le NDVI', 'radio'], null,
      ['[data-ob-compare]', 'Comparer deux dates', 'check'], ['[data-ob-hide]', 'Masquer le calque', 'check'], ['[data-ob-fit]', 'Le Sénégal entier', ''], null,
      ['[data-ob-howmany]', 'Combien de satellites ?', '']];
    const fill = menu => {
      menu.innerHTML = ITEMS.map((it, i) => {
        if (!it) return '<div class="ob-more-sep" role="separator"></div>';
        const b = $(it[0], app); if (!b) return '';
        const on = b.getAttribute('aria-pressed') === 'true';
        const role = it[2] === 'radio' ? 'menuitemradio' : it[2] === 'check' ? 'menuitemcheckbox' : 'menuitem';
        return `<button type="button" role="${role}"${it[2] ? ` aria-checked="${on}"` : ''} data-more-item="${i}"${b.disabled ? ' aria-disabled="true"' : ''}>${esc(it[1])}</button>`;
      }).join('');
      const r = moreBtn.getBoundingClientRect();
      menu.style.top = Math.round(r.bottom + 6) + 'px';
      menu.style.right = Math.max(8, Math.round(innerWidth - r.right)) + 'px';
    };
    moreBtn.addEventListener('click', e => { e.stopPropagation(); if (window.GLShell && GLShell.toggleMenu) GLShell.toggleMenu(moreBtn, moreMenu, fill); else { fill(moreMenu); moreMenu.hidden = !moreMenu.hidden; } });
    moreMenu.addEventListener('click', e => {
      const it = e.target.closest('[data-more-item]'); if (!it || it.getAttribute('aria-disabled') === 'true') return;
      const def = ITEMS[Number(it.dataset.moreItem)];
      if (window.GLShell && GLShell.closeMenus) GLShell.closeMenus(); else moreMenu.hidden = true;
      const b = def && $(def[0], app); if (b) b.click();
    });
  }
  window.GLObserver = { st, pick, setTool, setView, setDate, step, fitSenegal, zoom: () => z.k };
})();
