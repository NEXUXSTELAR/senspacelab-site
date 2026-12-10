/* SenSpaceLab v7 — an enquête of Observer: enquete.html?id=<id> (data/enquetes.js). Restyled in the v7 shell (lot I).
 * The student measures on a real dated snapshot (GL_EO, equirectangular 1200 x 833 px):
 *   regle    two points -> great-circle distance (km), drawn as a dimension line ("cote");
 *   contour  polygon -> area (km²) and water pixels inside it on each date (mask from data/enquetes-pixels.js);
 *   lecteur  tap -> NDVI value (grid from data/enquetes-pixels.js).
 * All maths: js/core/geomesure.js (tested). The reference values stay hidden until the student has measured.
 * Measures are kept in localStorage 'senspacelab.carte' = { v: 1, enquetes: { <id>: { mesures: [], resume, vu } } }. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $('[data-eq]'), Q = window.GL_ENQUETES, E = window.GL_EO, M = window.GLMesure, PIX = window.GL_ENQ_PIX;
  if (!app || !Q || !E || !M) return;
  // French typography on everything this page writes: no-break space before : ; ? ! » and after «
  (function frenchSpaces(root) {
    const fix = t => { const v = t.nodeValue, w = v.replace(/[ \u00a0]([:;?!»])/g, '\u202f$1').replace(/« /g, '«\u202f').replace(/'/g, '\u2019'); if (w !== v) t.nodeValue = w; };
    const walk = n => { if (n.nodeType === 3) { fix(n); return; } if (n.nodeType !== 1 || n.nodeName === 'SCRIPT' || n.nodeName === 'STYLE') return; const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = tw.nextNode())) fix(t); };
    walk(root);
    new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(walk))).observe(root, { childList: true, subtree: true, characterData: true });
  })(app);
  const panel = $('[data-eq-panel]', app);
  const id = new URLSearchParams(location.search).get('id');
  const q = Q.byId[id];
  if (!q) {
    const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    $('[data-eq-title]', app).textContent = 'Enquête introuvable';
    const stage = $('.eq-stage', app), sb = $('[data-statusbar]', app);
    const list = `<ul class="eq-nf-list">${Q.list.map(e => `<li><a href="enquete.html?id=${encodeURIComponent(e.id)}"><b>${h(e.titre)}</b><span>${h(e.lieu)}</span></a></li>`).join('')}</ul>`;
    if (stage) {
      stage.classList.add('is-notfound');
      stage.innerHTML = `<div class="gl-empty eq-nf"><h2>Enquête introuvable</h2><p>${id ? `Aucune enquête ne porte l’identifiant «&nbsp;${h(id)}&nbsp;». Le lien est peut-être incomplet ou ancien.` : 'Ce lien ne dit pas quelle enquête ouvrir.'} Choisis-en une parmi les ${Q.list.length} enquêtes d’Observer&nbsp;:</p>${list}<p><a class="btn btn-sm" href="observer.html">Retour à Observer</a></p></div>`;
    }
    panel.innerHTML = `<section class="gl-insp-section"><h2>Les enquêtes</h2><p>Chaque enquête part d’une vraie image satellite datée du Sénégal.</p>${list}</section>`;
    if (sb) sb.querySelector('.gl-sb-main').textContent = 'Enquête introuvable';
    return;
  }
  const G = M.grid(E.bbox, E.width, E.height);
  const L = E.layers.find(l => l.id === q.layer);
  const fr = M.fr, f1 = v => (+v).toFixed(2);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MOIS_L = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const monthly = L.frequency && /mensuel/.test(L.frequency);
  const dLabel = (d, long) => { const [y, m, dd] = d.split('-').map(Number); return monthly ? (long ? MOIS_L[m - 1] : MOIS[m - 1]) + ' ' + y : (dd === 1 ? '1er' : dd) + ' ' + (long ? MOIS_L[m - 1] : MOIS[m - 1]) + ' ' + y; };
  const coord = (lon, lat) => `${fr(Math.abs(lat), 2)}° ${lat >= 0 ? 'N' : 'S'}, ${fr(Math.abs(lon), 2)}° ${lon < 0 ? 'O' : 'E'}`;
  const link = ([t, u]) => `<a href="${u}" rel="noopener" target="_blank">${t}</a>`;
  const stampReel = '<span class="status" data-status="real">Réel</span>';

  // ---------- storage
  const KEY = 'senspacelab.carte';
  function load() { try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } }
  const all = load(); all.v = 1; all.enquetes = all.enquetes || {};
  const mine = all.enquetes[q.id] = all.enquetes[q.id] || { mesures: [] };
  mine.mesures = Array.isArray(mine.mesures) ? mine.mesures : [];
  function save() { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* private mode: measures live for this visit only */ } }

  // ---------- view geometry (pixels of the full image)
  const [vx0, vy0] = G.toPx(q.view[0], q.view[3]), [vx1, vy1] = G.toPx(q.view[2], q.view[1]);
  const VB = { x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0 };
  const svg = $('[data-eq-map]', app);
  svg.setAttribute('viewBox', `${f1(VB.x)} ${f1(VB.y)} ${f1(VB.w)} ${f1(VB.h)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  let U = 1; // image pixels per screen pixel, to keep marks and text a constant size on screen
  function measureU() { const r = svg.getBoundingClientRect(); if (r.width) U = Math.max(VB.w / r.width, VB.h / r.height); }

  // ---------- page text
  document.title = `${q.titre} : enquête ${q.n} d’Observer · SenSpaceLab`;
  $('[data-eq-title]', app).textContent = q.titre;
  $('[data-eq-where]', app).innerHTML = `Enquête ${q.n} · ${esc(q.lieu)} ${stampReel}`;
  const cr = $('[data-eq-credit]', app); cr.textContent = 'Images : NASA GIBS'; cr.title = E.credit_fr;
  $$('.eq-back, .gl-crumb a', app).forEach(a => { a.href = 'observer.html?enquete=' + q.id; });

  // ---------- static layers
  const st = { date: q.date0, pts: [], closed: false, cur: [VB.x + VB.w / 2, VB.y + VB.h / 2], mask: false };
  let borders = '';
  if (window.d3 && window.topojson && window.WORLD50) {
    const proj = d3.geoTransform({ point(x, y) { const p = G.toPx(x, y); this.stream.point(p[0], p[1]); } });
    const path = d3.geoPath(proj);
    const feats = topojson.feature(WORLD50, WORLD50.objects.countries).features;
    const sn = feats.find(f => f.id === '686');
    borders = (sn ? `<path class="sn" d="${path(sn)}"/>` : '');
  }
  svg.innerHTML = `<g data-img></g><g data-mask></g><g aria-hidden="true">${borders}</g><g data-static aria-hidden="true"></g><g class="ref" data-ref aria-hidden="true"></g><g class="me" data-me aria-hidden="true"></g><g class="reads" data-reads aria-hidden="true"></g><g class="cursor" data-cursor aria-hidden="true"></g>`;
  const gImg = $('[data-img]', svg), gMask = $('[data-mask]', svg), gStatic = $('[data-static]', svg), gRef = $('[data-ref]', svg), gMe = $('[data-me]', svg), gReads = $('[data-reads]', svg), gCur = $('[data-cursor]', svg);

  function paintImage() {
    const over = L.kind === 'overlay';
    gImg.innerHTML = (over ? `<image href="${E.base.relief}" x="0" y="0" width="${E.width}" height="${E.height}" preserveAspectRatio="none"/>` : '') +
      `<image href="${L.files[st.date]}" x="0" y="0" width="${E.width}" height="${E.height}" preserveAspectRatio="none"${over ? ' opacity=".92"' : ''}/>`;
    svg.setAttribute('aria-label', `${L.title_fr}, image du ${dLabel(st.date, true)}. Touche l'image pour mesurer.`);
  }
  function paintStatic() {
    const fs = 13 * U, r = 4 * U;
    let s = '';
    for (const z of q.zones || []) {
      const Z = PIX && PIX.ndvi.zones[z]; if (!Z) continue;
      const [x0, y0] = G.toPx(Z.box[0], Z.box[3]), [x1, y1] = G.toPx(Z.box[2], Z.box[1]);
      s += `<g class="zone"><rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(x1 - x0)}" height="${f1(y1 - y0)}"/><text x="${f1(x0 + 4 * U)}" y="${f1(y0 - 5 * U)}" style="font-size:${f1(fs)}px">${z === 'bassin' ? 'Bassin arachidier' : 'Ferlo'}</text></g>`;
    }
    s += (q.reperes || []).map(([n, la, lo]) => { const [x, y] = G.toPx(lo, la); return `<g class="rep"><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}"/><text x="${f1(x + 7 * U)}" y="${f1(y - 6 * U)}" style="font-size:${f1(fs)}px">${n}</text></g>`; }).join('');
    gStatic.innerHTML = s;
  }

  // ---------- drawing helpers (sizes in screen pixels * U)
  function cote(a, b, label, cls) {
    const [x1, y1] = a, [x2, y2] = b, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux, h = 8 * U, w = 4 * U, t = 7 * U;
    const arrow = (x, y, s) => `M${f1(x + s * (ux * h) + nx * w)},${f1(y + s * (uy * h) + ny * w)}L${f1(x)},${f1(y)}L${f1(x + s * (ux * h) - nx * w)},${f1(y + s * (uy * h) - ny * w)}`;
    const mx = (x1 + x2) / 2 + nx * 14 * U, my = (y1 + y2) / 2 + ny * 14 * U;
    return `<g class="${cls || ''}"><line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>` +
      (len > 3 * h ? `<path d="${arrow(x1, y1, 1)}${arrow(x2, y2, -1)}"/>` : '') +
      `<line x1="${f1(x1 + nx * t)}" y1="${f1(y1 + ny * t)}" x2="${f1(x1 - nx * t)}" y2="${f1(y1 - ny * t)}"/><line x1="${f1(x2 + nx * t)}" y1="${f1(y2 + ny * t)}" x2="${f1(x2 - nx * t)}" y2="${f1(y2 - ny * t)}"/>` +
      (label ? `<text x="${f1(mx)}" y="${f1(my)}" text-anchor="middle" dominant-baseline="middle" style="font-size:${f1(14 * U)}px">${label}</text>` : '') + '</g>';
  }
  const dot = ([x, y], k = 3.5) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(k * U)}"/>`;

  // ---------- current gesture
  const readout = $('[data-eq-readout]', app);
  function paintMe() {
    const P = st.pts;
    let s = '';
    if (q.outil === 'regle') {
      if (P.length === 1) s = dot(P[0]);
      if (P.length === 2) { const km = kmOf(P[0], P[1]); s = cote(P[0], P[1], fr(km, 1) + ' km') + dot(P[0]) + dot(P[1]); }
    } else if (q.outil === 'contour') {
      if (P.length) s = (st.closed ? `<polygon points="${P.map(p => p.map(f1).join(',')).join(' ')}"/>` : `<polyline points="${P.map(p => p.map(f1).join(',')).join(' ')}"/>`) + P.map(p => dot(p, 3)).join('');
    }
    gMe.innerHTML = s;
  }
  function paintReads() {
    if (q.outil !== 'lecteur') return;
    gReads.innerHTML = mine.mesures.filter(m => m.date === st.date).map(m => {
      const [x, y] = G.toPx(m.lon, m.lat);
      return `${dot([x, y], 3.5)}<text x="${f1(x + 6 * U)}" y="${f1(y + 4 * U)}" style="font-size:${f1(12.5 * U)}px">${fr(m.v, 2)}</text>`;
    }).join('');
  }
  function paintCursor() {
    const [x, y] = st.cur, a = 9 * U;
    gCur.innerHTML = `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(a * .6)}"/><line x1="${f1(x - a)}" y1="${f1(y)}" x2="${f1(x + a)}" y2="${f1(y)}"/><line x1="${f1(x)}" y1="${f1(y - a)}" x2="${f1(x)}" y2="${f1(y + a)}"/>`;
  }
  const lonlat = p => G.toLonLat(p[0], p[1]);
  function kmOf(a, b) { const [lo1, la1] = lonlat(a), [lo2, la2] = lonlat(b); return M.distanceKm(la1, lo1, la2, lo2); }

  // ---------- data from the pixel file
  let masks = null, ndvi = null;
  function getMask(d) {
    if (!PIX || !PIX.flood || !PIX.flood.dates[d]) return null;
    masks = masks || {};
    return masks[d] = masks[d] || M.unpackBits(PIX.flood.dates[d], PIX.flood.crop.w * PIX.flood.crop.h);
  }
  function ndviAt(d, x, y) {
    const N = PIX && PIX.ndvi; if (!N || !N.grids[d]) return null;
    ndvi = ndvi || {};
    const g = ndvi[d] = ndvi[d] || M.unpackValues(N.grids[d], N.gw * N.gh);
    const i = Math.floor((x - N.crop.x0) / N.step), j = Math.floor((y - N.crop.y0) / N.step);
    if (i < 0 || j < 0 || i >= N.gw || j >= N.gh) return null;
    return g[j * N.gw + i];
  }
  function zoneOf(lon, lat) {
    for (const z of q.zones || []) { const b = PIX.ndvi.zones[z].box; if (lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3]) return z; }
    return null;
  }

  // ---------- placing points
  function clampPt([x, y]) { return [Math.max(VB.x, Math.min(VB.x + VB.w, x)), Math.max(VB.y, Math.min(VB.y + VB.h, y))]; }
  function place(p) {
    p = clampPt(p);
    if (q.outil === 'regle') {
      if (st.pts.length >= 2) st.pts = [];
      st.pts.push(p);
      if (st.pts.length === 2) {
        const km = kmOf(st.pts[0], st.pts[1]), [lo1, la1] = lonlat(st.pts[0]), [lo2, la2] = lonlat(st.pts[1]);
        mine.mesures.push({ date: st.date, a: [+la1.toFixed(4), +lo1.toFixed(4)], b: [+la2.toFixed(4), +lo2.toFixed(4)], km: +km.toFixed(2), t: Date.now() });
        mine.resume = fr(km, 1) + ' km';
        save();
        readout.innerHTML = `Distance : <b>${fr(km, 1)} km</b>, de ${coord(lo1, la1)} à ${coord(lo2, la2)}. Mesure enregistrée.`;
        renderPanel();
      } else readout.textContent = 'Premier point posé. Touche l\'image pour poser le second.';
    } else if (q.outil === 'contour') {
      if (st.closed) { st.pts = []; st.closed = false; }
      const f = st.pts[0];
      if (st.pts.length >= 3 && Math.hypot(p[0] - f[0], p[1] - f[1]) < 8 * U) { closeContour(); return; }
      st.pts.push(p);
      readout.textContent = st.pts.length < 3 ? `${st.pts.length} coin${st.pts.length > 1 ? 's' : ''} posé${st.pts.length > 1 ? 's' : ''}. Il en faut au moins 3.` : `${st.pts.length} coins. Touche le premier coin ou « Fermer le contour ».`;
      tools();
    } else if (q.outil === 'lecteur') {
      const [lon, lat] = lonlat(p), v = ndviAt(st.date, p[0], p[1]);
      if (v == null) { readout.textContent = 'Pas de valeur ici (mer, ou hors de la zone de l\'enquête).'; return; }
      const z = zoneOf(lon, lat);
      mine.mesures.push({ date: st.date, lon: +lon.toFixed(4), lat: +lat.toFixed(4), v, zone: z, t: Date.now() });
      mine.resume = mine.mesures.length + ' lectures';
      save();
      readout.innerHTML = `NDVI : <b>${fr(v, 2)}</b> à ${coord(lon, lat)}${z ? ` (${z === 'bassin' ? 'bassin arachidier' : 'Ferlo'})` : ' (hors des deux rectangles)'}.`;
      paintReads(); renderPanel();
    }
    paintMe();
  }
  function closeContour() {
    if (st.pts.length < 3) return;
    st.closed = true;
    const ll = st.pts.map(lonlat), km2 = M.polygonAreaKm2(ll), eau = {}, n = {};
    for (const d of q.dates) { const m = getMask(d); if (m) { const r = M.maskAreaInPolygon(m, PIX.flood.crop, G, st.pts); eau[d] = +r.km2.toFixed(1); n[d] = r.n; } }
    mine.mesures.push({ pts: ll.map(([lo, la]) => [+lo.toFixed(4), +la.toFixed(4)]), km2: +km2.toFixed(1), eau, n, t: Date.now() });
    mine.resume = fr(eau['2024-10-21'] || 0, 0) + ' km² d\'eau';
    save();
    readout.innerHTML = `Ton contour : <b>${fr(km2, 0)} km²</b>. Dedans : ${q.dates.map(d => `${fr(n[d], 0)} pixels d'eau le ${dLabel(d)}`).join(', ')}.`;
    paintMe(); tools(); renderPanel();
  }

  // pointer and keyboard
  function toImg(e) { const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const r = pt.matrixTransform(svg.getScreenCTM().inverse()); return [r.x, r.y]; }
  svg.addEventListener('pointermove', e => { st.cur = clampPt(toImg(e)); paintCursor(); });
  svg.addEventListener('click', e => { st.cur = clampPt(toImg(e)); paintCursor(); place(st.cur); });
  svg.addEventListener('keydown', e => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) { e.preventDefault(); const s = (e.shiftKey ? 10 : 2) * U; st.cur = clampPt([st.cur[0] + k[0] * s, st.cur[1] + k[1] * s]); paintCursor(); const [lo, la] = lonlat(st.cur); readout.textContent = `Croix : ${coord(lo, la)}`; return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); place(st.cur); }
  });

  // ---------- dates and tools
  const datesEl = $('[data-eq-dates]', app);
  datesEl.innerHTML = q.dates.map(d => `<button type="button" data-d="${d}" aria-pressed="false">${dLabel(d)}</button>`).join('');
  datesEl.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) setDate(b.dataset.d); });
  function setDate(d) {
    st.date = d;
    $$('[data-d]', datesEl).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.d === d)));
    paintImage(); paintReads(); paintMask();
    const note = (L.notes || {})[d];
    if (note) readout.textContent = note;
  }
  const toolsEl = $('[data-eq-tools]', app);
  function tools() {
    if (q.outil === 'regle') toolsEl.innerHTML = `<button type="button" data-act="clear">Effacer le tracé</button>`;
    else if (q.outil === 'contour') toolsEl.innerHTML = `<button type="button" class="eq-go" data-act="close"${st.pts.length >= 3 && !st.closed ? '' : ' disabled'}>Fermer le contour</button><button type="button" data-act="undo"${st.pts.length && !st.closed ? '' : ' disabled'}>Retirer le dernier coin</button><button type="button" data-act="clear">Effacer</button>`;
    else toolsEl.innerHTML = `<button type="button" data-act="wipe"${mine.mesures.length ? '' : ' disabled'}>Effacer mes lectures</button>`;
  }
  toolsEl.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'clear') { st.pts = []; st.closed = false; readout.textContent = ''; }
    if (act === 'undo') st.pts.pop();
    if (act === 'close') closeContour();
    if (act === 'wipe') { mine.mesures = []; delete mine.resume; mine.vu = false; save(); paintReads(); renderPanel(); }
    paintMe(); tools();
  });

  // ---------- machine mask overlay (floods, after the reveal)
  let inkRGB = null;
  function cssColor(v) { const el = document.createElement('i'); el.style.color = `var(${v})`; document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove(); const m = c.match(/\d+(\.\d+)?/g) || [0, 0, 0]; return m.slice(0, 3).map(Number); }
  function paintMask() {
    if (!st.mask || q.outil !== 'contour') { gMask.innerHTML = ''; return; }
    const m = getMask(st.date), C = PIX.flood.crop; if (!m) return;
    inkRGB = inkRGB || cssColor('--accent');
    const cv = document.createElement('canvas'); cv.width = C.w; cv.height = C.h;
    const g = cv.getContext('2d'), im = g.createImageData(C.w, C.h);
    for (let i = 0; i < m.length; i++) if (m[i]) { im.data[i * 4] = inkRGB[0]; im.data[i * 4 + 1] = inkRGB[1]; im.data[i * 4 + 2] = inkRGB[2]; im.data[i * 4 + 3] = 235; }
    g.putImageData(im, 0, 0);
    gMask.innerHTML = `<image class="mask" href="${cv.toDataURL()}" x="${C.x0}" y="${C.y0}" width="${C.w}" height="${C.h}" preserveAspectRatio="none"/>`;
  }

  // ---------- panel
  function measuresTable() {
    const ms = mine.mesures;
    if (!ms.length) return '<p class="eq-empty">Pas encore de mesure. Elles restent sur cet appareil.</p>';
    if (q.outil === 'regle') return `<table class="eq-table"><thead><tr><th>Image</th><th>Distance</th><th><span class="sr-only">Action</span></th></tr></thead><tbody>${ms.map((m, i) => `<tr><td>${dLabel(m.date)}</td><td class="n">${fr(m.km, 1)} km</td><td><button type="button" data-del="${i}" aria-label="Supprimer la mesure ${i + 1}">suppr.</button></td></tr>`).join('')}</tbody></table>`;
    if (q.outil === 'contour') return `<table class="eq-table"><thead><tr><th>Contour</th><th>Surface</th>${q.dates.map(d => `<th>Eau ${dLabel(d)}</th>`).join('')}<th><span class="sr-only">Action</span></th></tr></thead><tbody>${ms.map((m, i) => `<tr><td>n° ${i + 1}</td><td class="n">${fr(m.km2, 0)} km²</td>${q.dates.map(d => `<td class="n">${fr(m.eau[d], 0)} km²<br><small>${fr(m.n[d], 0)} px</small></td>`).join('')}<td><button type="button" data-del="${i}" aria-label="Supprimer le contour ${i + 1}">suppr.</button></td></tr>`).join('')}</tbody></table>`;
    // lecteur: mean per zone and date
    const rows = (q.zones || []).map(z => `<tr><td>${z === 'bassin' ? 'Bassin arachidier' : 'Ferlo'}</td>${q.dates.map(d => { const v = ms.filter(m => m.zone === z && m.date === d).map(m => m.v); return `<td class="n">${v.length ? fr(M.mean(v), 2) : '–'}<br><small>${v.length} lecture${v.length > 1 ? 's' : ''}</small></td>`; }).join('')}</tr>`).join('');
    const out = ms.filter(m => !m.zone).length;
    return `<table class="eq-table"><thead><tr><th>Ta moyenne</th>${q.dates.map(d => `<th>${dLabel(d)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>${out ? `<p class="eq-empty">${out} lecture${out > 1 ? 's' : ''} hors des rectangles (gardée${out > 1 ? 's' : ''}, pas comptée${out > 1 ? 's' : ''} dans les moyennes).</p>` : ''}`;
  }
  function ready() {
    const ms = mine.mesures;
    if (q.outil === 'regle') return ms.length >= 1;
    if (q.outil === 'contour') return ms.length >= 1;
    return (q.zones || []).every(z => q.dates.every(d => ms.filter(m => m.zone === z && m.date === d).length >= (q.minParCase || 2)));
  }
  function compare() {
    if (!ready()) {
      const need = q.outil === 'lecteur' ? `Elle s'ouvre quand tu as au moins ${q.minParCase || 2} lectures dans chaque rectangle, en mai et en septembre.` : 'Elle s\'ouvre après ta première mesure.';
      return `<section class="eq-cmp locked"><h2>Comparer avec la référence</h2><p>${need} Mesure d'abord, sans regarder la réponse.</p></section>`;
    }
    if (!mine.vu) { mine.vu = true; save(); }
    if (q.outil === 'regle') {
      const r = q.ref, km = M.distanceKm(r.a[0], r.a[1], r.b[0], r.b[1]);
      const last = mine.mesures[mine.mesures.length - 1], diff = last.km - km;
      return `<section class="eq-cmp"><h2>Comparer avec la référence</h2>
        <p>Ta dernière mesure : <span class="big me-v">${fr(last.km, 1)} km</span></p>
        <p>Saint-Louis → embouchure, référence : <span class="big">${fr(km, 1)} km</span> <small>(± ${fr(r.incertitude, 1)} km)</small></p>
        <p>${Math.abs(diff) <= r.incertitude ? 'Tu es dans la marge d\'erreur : ta mesure vaut la nôtre.' : `Écart : ${fr(Math.abs(diff), 1)} km. Vérifie que tes deux points sont bien sur Saint-Louis et au début du panache (image du 17 octobre 2025).`}</p>
        <p class="eq-empty">${r.texte} Le trait noir en pointillé, sur l'image, est notre mesure.</p></section>`;
    }
    if (q.outil === 'contour') {
      const V = PIX.flood.vallee, a = V.km2['2024-05-10'], b = V.km2['2024-10-21'];
      return `<section class="eq-cmp"><h2>Comparer avec la machine</h2>
        <p>La page a appliqué la règle «&nbsp;bleu = eau&nbsp;» à chaque pixel de la vallée, de Podor à Bakel (rectangle ${fr(V.box[0] * -1, 1)}° à ${fr(V.box[2] * -1, 1)}° O, ${fr(V.box[1], 1)}° à ${fr(V.box[3], 1)}° N) :</p>
        <p><span class="big">${fr(a, 0)} km²</span> d'eau le ${dLabel('2024-05-10')}, <span class="big">${fr(b, 0)} km²</span> le ${dLabel('2024-10-21')}, soit ${fr(b / a, 0)} fois plus.</p>
        <p><button type="button" class="btn btn-sm btn-line" data-showmask aria-pressed="${st.mask}">${st.mask ? 'Cacher' : 'Montrer'} les pixels comptés comme eau</button></p>
        <p>Pour comparer : le gouvernement a annoncé 1&nbsp;002 hectares de cultures inondés, soit ${fr(1002 / 100, 1)} km². C'est bien moins que l'eau vue par le satellite : la crue couvre aussi le lit du fleuve, les mares et des terres sans cultures, des deux côtés de la frontière.</p></section>`;
    }
    const Z = PIX.ndvi.zones, dm = q.dates;
    const rows = (q.zones || []).map(z => `<tr><td>${z === 'bassin' ? 'Bassin arachidier' : 'Ferlo'}</td>${dm.map(d => { const v = mine.mesures.filter(m => m.zone === z && m.date === d).map(m => m.v); return `<td class="n"><span class="me-v">${fr(M.mean(v), 2)}</span> / ${fr(Z[z].median[d], 2)}</td>`; }).join('')}</tr>`).join('');
    return `<section class="eq-cmp"><h2>Comparer avec la machine</h2>
      <p>Ta moyenne / la médiane de tous les pixels du rectangle (calculée par la page) :</p>
      <table class="eq-table"><thead><tr><th>Zone</th>${dm.map(d => `<th>${dLabel(d)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <p>Toute l'année 2025, médiane par mois :</p>${chart()}
      <p class="eq-empty">Le NDVI monte en août-septembre, après les pluies de l'hivernage, puis redescend. Les valeurs sont lues sur les couleurs de l'image : ce sont des ordres de grandeur.</p></section>`;
  }
  function chart() {
    const Z = PIX.ndvi.zones, W = 340, H = 150, l = 30, b = 22, t = 10, r = 64;
    const ds = Object.keys(Z.bassin.median).sort(), x = i => l + i * (W - l - r) / (ds.length - 1), y = v => t + (1 - v / 0.8) * (H - t - b);
    const line = (z, cls) => `<polyline class="${cls}" points="${ds.map((d, i) => `${f1(x(i))},${f1(y(Z[z].median[d]))}`).join(' ')}"/>`;
    const last = z => y(Z[z].median[ds[ds.length - 1]]);
    return `<svg class="eq-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="NDVI médian par mois en 2025 : bassin arachidier de ${fr(Z.bassin.median[ds[4]], 2)} en mai à ${fr(Z.bassin.median[ds[8]], 2)} en septembre ; Ferlo de ${fr(Z.ferlo.median[ds[4]], 2)} à ${fr(Z.ferlo.median[ds[8]], 2)}.">
      ${[0, 0.2, 0.4, 0.6, 0.8].map(v => `<line class="ax" x1="${l}" x2="${W - r}" y1="${f1(y(v))}" y2="${f1(y(v))}"/><text x="${l - 4}" y="${f1(y(v) + 4)}" text-anchor="end">${fr(v, 1)}</text>`).join('')}
      ${ds.map((d, i) => `<text x="${f1(x(i))}" y="${H - 6}" text-anchor="middle">${MOIS[+d.slice(5, 7) - 1][0].toUpperCase()}</text>`).join('')}
      ${line('bassin', 'l1')}${line('ferlo', 'l2')}
      <text class="lab" x="${W - r + 6}" y="${f1(Math.min(last('bassin'), last('ferlo') - 12) + 4)}">bassin</text><text class="lab" x="${W - r + 6}" y="${f1(Math.max(last('ferlo'), last('bassin') + 12) + 4)}">Ferlo</text></svg>`;
  }
  function legend() {
    if (!L.legend) return '';
    return `<p class="eq-legend">${fr(L.legend.min, 0)}<span class="ramp" aria-hidden="true">${L.legend.stops.map(s => `<i style="background:${s.c}"></i>`).join('')}</span>${fr(L.legend.max, 0)} <span>NDVI, légende de la couche</span></p>`;
  }
  /* pass S (docs/v7/simplification-S.md): in view, the problem, the steps, the student's measures and the comparison; the rest
   * sits in folding sections (.gl-fold of the shell, closed by default, remembered by GLShell; kept here while the panel redraws) */
  const foldOpen = {};
  panel.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details[data-fold]')) foldOpen[d.dataset.fold] = d.open; }, true);
  const fold = (key, title, body, meta) => `<details class="gl-fold" data-fold="enquete.${key}"${foldOpen['enquete.' + key] ? ' open' : ''}><summary>${title}${meta != null ? ` <span class="gl-fold-meta">${meta}</span>` : ''}</summary><div class="gl-fold-body">${body}</div></details>`;
  function renderPanel() {
    panel.innerHTML = `
      <section><h2>Le problème</h2><p>${q.probleme}</p></section>
      <section><h2>À toi de mesurer</h2><ol class="eq-steps">${q.consigne.map(c => `<li>${c}</li>`).join('')}</ol>${legend()}</section>
      <section><h2>Tes mesures</h2>${measuresTable()}</section>
      ${compare()}
      <section class="eq-folds">
        ${fold('image', 'Ce que montre l’image', `<p>${q.honnete}</p>`)}
        ${fold('etages', 'Pour comprendre', `<p>Monte à l'étage ${q.etages.map(([eid, nom, why]) => `<a href="cours.html?vue=ciel#${({ obs: 'leo', air: 'atmo', cour: 'sol', geo: 'geo', gps: 'meo', lune: 'lune' })[eid] || 'leo'}">${nom}</a>, ${why}`).join(' ; puis à l\'étage ')}.</p>`)}
        ${fold('qui', `Qui s'en sert ${stampReel}`, `<p>${q.qui}</p><p class="eq-empty">Sources : ${q.quiSrc.map(link).join(' · ')}</p>`)}
        ${fold('inconnu', `Ce qu'on ne sait pas encore`, `<ul class="eq-unk">${q.inconnu.map(t => `<li>${t}</li>`).join('')}</ul>`, q.inconnu.length)}
        ${fold('sources', 'Données, sources et calculs', `<div class="eq-src"><p><b>Données.</b> ${q.donnees} ${esc(E.credit_fr)}</p><p>Sources : ${q.sources.map(link).join(' · ')}</p><p>Calculs : distances sur une sphère de rayon 6&nbsp;371&nbsp;km, surfaces et pixels à partir du cadre de l'image (${fr(-E.bbox[0], 1)}° O à ${fr(-E.bbox[2], 0)}° O, ${fr(E.bbox[1], 0)}° N à ${fr(E.bbox[3], 0)}° N, ${fr(E.width, 0)} × ${E.height} pixels).</p></div>`, q.sources.length)}
      </section>`;
    paintRef();
  }
  panel.addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) { mine.mesures.splice(+del.dataset.del, 1); if (!mine.mesures.length) { delete mine.resume; mine.vu = false; } save(); paintReads(); renderPanel(); tools(); return; }
    if (e.target.closest("[data-showmask]")) { st.mask = !st.mask; paintMask(); renderPanel(); }
  });
  function paintRef() {
    if (q.outil !== 'regle' || !ready()) { gRef.innerHTML = ''; return; }
    const r = q.ref, a = G.toPx(r.a[1], r.a[0]), b = G.toPx(r.b[1], r.b[0]);
    gRef.innerHTML = cote(a, b, '') + dot(a) + dot(b);
  }

  // ---------- go
  function repaintAll() { measureU(); paintStatic(); paintMe(); paintReads(); paintCursor(); paintRef(); }
  // phones: keep the image ratio; a wide image gets twice the screen width and scrolls sideways inside its frame
  function fitPhone() {
    const phone = matchMedia('(max-width: 1020px)').matches, wide = phone && VB.w / VB.h > 1.6 && innerWidth < 700;
    svg.style.aspectRatio = phone ? `${VB.w} / ${VB.h}` : '';
    svg.style.width = wide ? '200%' : ''; svg.style.maxWidth = wide ? 'none' : '';
    svg.style.touchAction = wide ? 'pan-x pan-y' : '';
    svg.parentNode.classList.toggle('eq-scroll', wide);
  }
  fitPhone();
  setDate(st.date);
  tools(); renderPanel(); readout.textContent = (L.notes || {})[st.date] || 'Touche l\'image pour commencer.';
  new ResizeObserver(() => { fitPhone(); repaintAll(); }).observe(svg);
  repaintAll();
})();
