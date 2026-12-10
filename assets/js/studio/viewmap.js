/* SenSpaceLab v7 — studio/viewmap.js : the « Carte » view of the Atelier (agent F2). Plan: docs/11_refonte_v7.md §5.2.
 * Light equirectangular map on two canvases (base layer redrawn on change, top layer for the satellite at the time):
 * land (Natural Earth 50 m through WORLD50, loaded on demand), Senegal outlined, 24 h ground track of the variant's
 * circular orbit (GLOrbitGeo.stateAt: circular, J2, spherical Earth), contact segments, station visibility circles at the
 * link's minimum elevation (GLMission.evaluate perStation), targets, swath of a camera. Framings « Sénégal » and « Monde »,
 * drag to pan, Ctrl + wheel to zoom. Follows ctx.sim when it exists, else a local time slider (not a mission parameter).
 * Debug handle: el.__map = { state(), hit(x, y), px(lon, lat) } ; hooks: [data-map-frame], [data-map-time], [data-map-stations].
 */
(function () {
  'use strict';
  const NS = window.GLStudioViews || {};
  const kit = NS.kit;
  if (!kit) return;
  const DAY = 86400000, STEP_S = 30;
  const FRAMES = { senegal: { lon0: -26, lon1: -6, lat0: 7, lat1: 21.5 }, monde: { lon0: -180, lon1: 180, lat0: -66, lat1: 78 } };
  let land = null, landPromise = null;
  function loadLand() {
    if (land) return Promise.resolve(land);
    if (landPromise) return landPromise;
    landPromise = (window.topojson ? Promise.resolve() : kit.load('vendor/topojson-client.min.js'))
      .then(() => (window.WORLD50 ? null : kit.load('vendor/world-50m.js')))
      .then(() => {
        const feats = topojson.feature(WORLD50, WORLD50.objects.countries).features;
        const rings = [];
        feats.forEach(f => {
          const g = f.geometry; if (!g) return;
          const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
          polys.forEach(poly => poly.forEach(r => {
            let x0 = 180, x1 = -180, y0 = 90, y1 = -90;
            r.forEach(p => { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
            rings.push({ r, x0, x1, y0, y1 });
          }));
        });
        land = { all: rings, sn: (feats.find(f => String(f.id) === '686') || {}).geometry || null };
        return land;
      })
      .catch(() => { land = { all: [], sn: null, failed: true }; return land; });
    return landPromise;
  }
  function senegalRing() {
    const E = window.GLScene3D && GLScene3D.earth;
    return E && E.SENEGAL_RING ? E.SENEGAL_RING() : null; // [[lon, lat]]
  }
  const pad2 = n => String(n).padStart(2, '0');

  function mount(el, ctx) {
    const h = kit.h, fr = kit.fr;
    const css = n => getComputedStyle(el).getPropertyValue(n).trim();
    const col = {};
    const readColors = () => Object.assign(col, {
      bg: css('--bg') || '#F3F2EE', surface: css('--surface') || '#FFFFFF', s2: css('--surface-2') || '#EAE8E2', line: css('--line') || '#DAD7CF',
      ink: css('--ink') || '#111418', ink2: css('--ink-2') || '#454A52', ink3: css('--ink-3') || '#5E636B',
      accent: css('--accent') || '#1D377B', mine: css('--mine') || '#8F410E', sans: css('--f-sans') || 'sans-serif', mono: css('--f-mono') || 'monospace',
    });

    // DOM
    const seg = h('div.gl-seg', { role: 'group', 'aria-label': 'Cadrage de la carte', 'data-map-frame': '' },
      h('button', { type: 'button', 'data-frame': 'senegal', 'aria-pressed': 'true', text: 'Sénégal' }),
      h('button', { type: 'button', 'data-frame': 'monde', 'aria-pressed': 'false', text: 'Monde' }));
    const range = h('input.range', { type: 'range', min: '0', max: '1435', step: '5', value: '0', 'aria-label': 'Heure dans la journée simulée, en minutes', 'data-map-time': '' });
    const timeOut = h('output.sv-num.svm-time');
    const timeBox = h('label.svm-timebox', null, h('span.sv-note', { text: 'Heure' }), range);
    const simNote = h('span.sv-note.svm-simnote', { hidden: true, text: 'Suit la simulation' });
    const bar = h('div.sv-bar', null, seg, h('span.sv-spacer'), timeBox, simNote, timeOut);
    const base = h('canvas.svm-base', { role: 'img', 'aria-label': 'Carte' });
    const top = h('canvas.svm-top', { 'aria-hidden': 'true' });
    const tip = h('div.svm-tip', { role: 'status', hidden: true });
    const table = h('table.sr-only', { 'data-map-stations': '' });
    const body = h('div.sv-body.svm-body', null, base, top, tip, table);
    const srcLine = h('span.sv-src.svm-src');
    const swathKey = h('span.svm-key', { hidden: true }, h('i.k-swath'), 'Fauchée');
    const legend = h('div.svm-legend', null,
      h('span.svm-key', null, h('i.k-track'), 'Trace sur 24 h'),
      h('span.svm-key', null, h('i.k-contact'), 'Contact'),
      h('span.svm-key', null, h('i.k-circle'), 'Visibilité d’une station'),
      swathKey,
      h('span.svm-key', null, h('i.k-target'), 'Cible'),
      h('span.sv-spacer'), srcLine);
    const root = h('div.sv.svm', null, bar, body, legend);
    el.appendChild(root);
    readColors();

    // address hooks for captures (bench and atelier.html): &carte=monde, &heure=<minutes in the day>
    const qs = new URLSearchParams(location.search);
    const S = { frame: qs.get('carte') === 'monde' ? 'monde' : 'senegal', view: null, model: null, key: '', minute: 0, simT: null, hover: null, w: 0, h: 0, dpr: 1, fitted: true, sat: null };
    const bctx = base.getContext('2d'), tctx = top.getContext('2d');

    /** « Sénégal » frames the country and the visibility circles of its stations ; « Monde » the whole map. */
    function frameBox(name) {
      if (name !== 'senegal' || !S.model || !S.model.circles.length) return FRAMES[name];
      const b = { lon0: -17.8, lon1: -11.2, lat0: 12.2, lat1: 16.8 };
      S.model.circles.forEach(r => r.forEach(p => { b.lon0 = Math.min(b.lon0, p[1]); b.lon1 = Math.max(b.lon1, p[1]); b.lat0 = Math.min(b.lat0, p[0]); b.lat1 = Math.max(b.lat1, p[0]); }));
      const mx = (b.lon1 - b.lon0) * 0.05, my = (b.lat1 - b.lat0) * 0.06;
      return { lon0: b.lon0 - mx, lon1: b.lon1 + mx, lat0: b.lat0 - my, lat1: b.lat1 + my };
    }
    function fitView(name) {
      const f = frameBox(name), k = Math.min(S.w / (f.lon1 - f.lon0), S.h / (f.lat1 - f.lat0));
      S.view = { cx: (f.lon0 + f.lon1) / 2, cy: (f.lat0 + f.lat1) / 2, k };
      S.fitKey = S.key;
    }
    const px = (lon, lat) => [S.w / 2 + (lon - S.view.cx) * S.view.k, S.h / 2 - (lat - S.view.cy) * S.view.k];
    const unpx = (x, y) => [S.view.cx + (x - S.w / 2) / S.view.k, S.view.cy - (y - S.h / 2) / S.view.k];

    /* ---------------------------------------------------------------- model (engines) */
    function build() {
      const d = kit.design(ctx), ev = kit.evaluation(ctx), G = window.GLOrbitGeo;
      const epoch = kit.epoch(ctx), simT = S.simT;
      const dayStart = simT != null ? epoch + Math.floor((simT - epoch) / DAY) * DAY : epoch;
      const v = kit.variant(ctx), o = v.orbit || {};
      const orbit = { hKm: d.orbit.hKm, sso: d.orbit.sso, incDeg: d.orbit.incDeg, epochMs: epoch };
      if (o.raanDeg != null) orbit.raanDeg = o.raanDeg; else orbit.ltanH = o.ltanH != null ? o.ltanH : 10.5;
      const stations = kit.stations(d).map((s, i) => {
        const ps = ev && ev.perStation && (ev.perStation.find(p => p.name === s.name) || ev.perStation[i]);
        return Object.assign({}, s, { minEl: ps && ps.minEl != null ? ps.minEl : 10, closes: !ps || ps.minEl != null });
      });
      const swathKm = d.payload.type === 'camera' && ev && ev.cam ? ev.cam.swathKm : 0;
      const key = JSON.stringify([orbit, stations.map(s => [s.id, s.minEl]), dayStart, d.payload.type, swathKm]);
      if (key === S.key && S.model) return S.model;
      S.key = key;
      const pts = [];
      if (G) {
        for (let s = 0; s <= 86400; s += STEP_S) {
          const st = G.stateAt(orbit, dayStart + s * 1000);
          let contact = false;
          for (const g of stations) if (g.closes && G.elevation(st.ecef, g.lat, g.lon) >= g.minEl) { contact = true; break; }
          pts.push({ t: s, lat: st.lat, lon: st.lon, contact });
        }
      }
      const circles = G ? stations.map(s => G.visibilityCircle(s.lat, s.lon, d.orbit.hKm, s.minEl, 120)) : [];
      let perDay = [];
      try { perDay = G ? G.stationPasses({ orbit: Object.assign({}, orbit), stations: stations.filter(s => s.closes), t0Ms: dayStart, days: 1, stepS: 30 }).targets : []; } catch (e) { perDay = []; }
      const radiusKm = window.GLPhysics ? stations.map(s => GLPhysics.footprintRadiusKm(d.orbit.hKm, s.minEl)) : [];
      const M = window.GLMission || {};
      const targets = [], seen = new Set(stations.map(s => s.id));
      const addT = id => { const p = M.place ? M.place(id) : null; if (p && !seen.has(id)) { seen.add(id); targets.push({ id, name: p.name, lat: p.lat, lon: p.lon }); } };
      Object.keys(M.TARGETS || {}).forEach(addT);
      if (d.payload.type === 'relay') (M.RIVER || []).forEach(addT);
      S.model = { d, ev, orbit, stations, pts, circles, perDay, radiusKm, targets, swathKm, dayStart, epoch };
      writeTable();
      return S.model;
    }
    function passesOf(s) {
      const p = S.model && S.model.perDay.find(x => x.id === s.id || x.name === s.name);
      return p ? p.passesPerDay : 0;
    }
    function writeTable() {
      const m = S.model;
      table.textContent = '';
      table.appendChild(h('caption', { text: 'Stations sol : élévation minimale de la liaison et passages sur la journée simulée' }));
      table.appendChild(h('tr', null, h('th', { scope: 'col', text: 'Station' }), h('th', { scope: 'col', text: 'Élévation minimale' }), h('th', { scope: 'col', text: 'Passages ce jour' })));
      m.stations.forEach(s => table.appendChild(h('tr', null, h('th', { scope: 'row', text: s.name }), h('td', { text: s.closes ? fr(s.minEl, 1) + kit.NBSP + '°' : 'liaison impossible' }), h('td', { text: fr(passesOf(s), 0) }))));
      const ppd = m.ev && m.ev.link ? m.ev.link.passesPerDay : null;
      base.setAttribute('aria-label', 'Carte : trace au sol sur 24 heures d’une orbite circulaire à ' + fr(m.d.orbit.hKm, 0) + kit.NBSP + 'km, ' + m.stations.length + ' station' + (m.stations.length > 1 ? 's' : '') + ' sol avec leur cercle de visibilité'
        + (ppd != null ? ', ' + fr(ppd, 1) + ' passages utiles par jour' : '') + (m.swathKm ? ', fauchée de ' + fr(m.swathKm, 0) + kit.NBSP + 'km' : '') + '.');
      srcLine.textContent = '';
      srcLine.appendChild(h('span', { 'data-mark': 'C', title: 'Calculé par GLOrbitGeo.stateAt, visibilityCircle et stationPasses ; élévation minimale de la liaison par GLMission.evaluate (tests/unit/orbitgeo.test.js, mission.test.js)', text: 'Orbite circulaire, J2, Terre sphérique · GLOrbitGeo' }));
      srcLine.appendChild(document.createTextNode(' · fond : Natural Earth'));
      swathKey.hidden = !m.swathKm;
      swathKey.lastChild.textContent = 'Fauchée de ' + fr(m.swathKm, m.swathKm < 20 ? 1 : 0) + kit.NBSP + 'km';
    }

    /* ---------------------------------------------------------------- drawing */
    function geomPath(c, g) {
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const poly of polys) for (const ring of poly) {
        for (let i = 0; i < ring.length; i++) { const p = ring[i]; if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }
        c.closePath();
      }
    }
    // land layer: rings outside the view are skipped, points closer than about half a pixel are merged, and the
    // result is kept in an offscreen canvas until the view changes (sim frames and hovers do not redraw it)
    const landCache = document.createElement('canvas');
    let landKey = '';
    function drawLand(c, lonA, lonB, latA, latB) {
      const key = [S.view.cx, S.view.cy, S.view.k, S.w, S.h, S.dpr, col.surface].join(',');
      if (key !== landKey) {
        landKey = key;
        landCache.width = Math.round(S.w * S.dpr); landCache.height = Math.round(S.h * S.dpr);
        const l = landCache.getContext('2d'), tol = 0.6 / S.view.k;
        l.clearRect(0, 0, landCache.width, landCache.height);
        degTransform(l); l.beginPath();
        for (const ring of land.all) {
          if (ring.x1 < lonA || ring.x0 > lonB || ring.y1 < latA || ring.y0 > latB) continue;
          if (ring.x1 - ring.x0 < tol && ring.y1 - ring.y0 < tol) continue;
          const r = ring.r; let lx = r[0][0], ly = r[0][1];
          l.moveTo(lx, ly);
          for (let i = 1; i < r.length; i++) { const p = r[i]; if (Math.abs(p[0] - lx) + Math.abs(p[1] - ly) < tol && i < r.length - 1) continue; l.lineTo(p[0], p[1]); lx = p[0]; ly = p[1]; }
          l.closePath();
        }
        screen(l); l.fillStyle = col.surface; l.fill(); l.strokeStyle = col.line; l.lineWidth = 0.75; l.stroke();
      }
      c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(landCache, 0, 0); screen(c);
    }
    function degTransform(c) { c.setTransform(S.dpr * S.view.k, 0, 0, -S.dpr * S.view.k, S.dpr * (S.w / 2 - S.view.cx * S.view.k), S.dpr * (S.h / 2 + S.view.cy * S.view.k)); }
    const screen = c => c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    /** Path along [lat, lon] points, broken at the antimeridian. */
    function trace(c, list, keep) {
      c.beginPath(); let prev = null;
      for (const p of list) {
        const q = px(p[1], p[0]);
        if (prev && Math.abs(p[1] - prev[1]) < 180 && (!keep || keep(p, prev))) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]);
        prev = p;
      }
    }
    function textHalo(c, s, x, y, font, color, align) {
      c.font = font; c.textAlign = align || 'left'; c.textBaseline = 'middle';
      c.lineWidth = 3.5; c.strokeStyle = col.surface; c.lineJoin = 'round'; c.strokeText(s, x, y);
      c.fillStyle = color; c.fillText(s, x, y);
    }
    function drawBase() {
      const c = bctx, m = S.model;
      screen(c);
      c.fillStyle = col.bg; c.fillRect(0, 0, S.w, S.h);
      const [lonA, latA] = unpx(0, S.h), [lonB, latB] = unpx(S.w, 0);
      if (land && land.all.length) drawLand(c, lonA, lonB, latA, latB);
      const span = Math.max(lonB - lonA, latB - latA), stepG = span > 120 ? 30 : span > 40 ? 10 : 5;
      c.strokeStyle = col.line; c.lineWidth = 0.6; c.setLineDash([2, 3]); c.beginPath();
      for (let lo = Math.ceil(lonA / stepG) * stepG; lo <= lonB; lo += stepG) { const x = Math.round(px(lo, 0)[0]) + 0.5; c.moveTo(x, 0); c.lineTo(x, S.h); }
      for (let la = Math.ceil(latA / stepG) * stepG; la <= latB; la += stepG) { const y = Math.round(px(0, la)[1]) + 0.5; c.moveTo(0, y); c.lineTo(S.w, y); }
      c.stroke(); c.setLineDash([]);
      // graticule labels (left and top edges)
      c.font = '400 11px ' + col.mono; c.fillStyle = col.ink3; c.textBaseline = 'top'; c.textAlign = 'left';
      for (let la = Math.ceil(latA / stepG) * stepG; la <= latB; la += stepG) { const y = px(0, la)[1]; if (y > 14 && y < S.h - 14) c.fillText(fr(Math.abs(la), 0) + '°' + (la > 0 ? 'N' : la < 0 ? 'S' : ''), 6, y + 3); }
      for (let lo = Math.ceil(lonA / stepG) * stepG; lo <= lonB; lo += stepG) { const x = px(lo, 0)[0]; if (x > 40 && x < S.w - 30) c.fillText(fr(Math.abs(lo), 0) + '°' + (lo > 0 ? 'E' : lo < 0 ? 'O' : ''), x + 4, 6); }
      // Senegal
      c.beginPath();
      if (land && land.sn) { degTransform(c); geomPath(c, land.sn); screen(c); }
      else { const r = senegalRing(); if (r) r.forEach((p, i) => { const q = px(p[0], p[1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); }
      c.fillStyle = col.s2; c.fill('evenodd'); c.strokeStyle = col.ink; c.lineWidth = 1.25; c.stroke();
      if (!m) return;
      const track = m.pts.map(p => [p.lat, p.lon]);
      if (m.swathKm > 0) {
        c.strokeStyle = 'rgba(29, 55, 123, 0.14)'; c.lineWidth = Math.max(2, m.swathKm * S.view.k / 111.32); c.lineCap = 'butt'; c.lineJoin = 'round';
        trace(c, track); c.stroke();
      }
      c.beginPath();
      m.circles.forEach(ring => { let prev = null; ring.forEach(p => { const q = px(p[1], p[0]); if (prev && Math.abs(p[1] - prev[1]) < 180) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); prev = p; }); c.closePath(); });
      c.fillStyle = 'rgba(29, 55, 123, 0.05)'; c.fill('nonzero');
      m.circles.forEach((ring, i) => {
        const s = m.stations[i], hot = S.hover && S.hover.kind === 'station' && S.hover.i === i;
        trace(c, ring);
        if (hot) { c.fillStyle = 'rgba(29, 55, 123, 0.07)'; c.fill(); }
        c.strokeStyle = hot ? col.accent : col.ink2; c.lineWidth = hot ? 1.6 : 1;
        c.setLineDash(s.closes ? [] : [4, 3]); c.stroke(); c.setLineDash([]);
      });
      const trackHot = S.hover && S.hover.kind === 'track';
      const wide = S.view.k < 6; // whole world: 15 revolutions, lighter line
      c.strokeStyle = trackHot ? col.ink : wide ? col.ink3 : col.ink2; c.lineWidth = trackHot ? 1.8 : wide ? 0.8 : 1.2; c.lineJoin = 'round'; c.lineCap = 'round';
      trace(c, track); c.stroke();
      c.strokeStyle = col.accent; c.lineWidth = 3.4;
      c.beginPath(); let prev = null;
      for (const p of m.pts) {
        const q = px(p.lon, p.lat);
        if (p.contact && prev && prev.contact && Math.abs(p.lon - prev.lon) < 180) c.lineTo(q[0], q[1]); else if (p.contact) c.moveTo(q[0], q[1]);
        prev = p;
      }
      c.stroke();
      c.fillStyle = col.ink2;
      for (let i = 40; i < m.pts.length - 1; i += 60) {
        const a = m.pts[i], b = m.pts[i + 1];
        if (Math.abs(b.lon - a.lon) > 180) continue;
        const qa = px(a.lon, a.lat), qb = px(b.lon, b.lat);
        if (qa[0] < 12 || qa[0] > S.w - 12 || qa[1] < 12 || qa[1] > S.h - 12) continue;
        c.save(); c.translate(qa[0], qa[1]); c.rotate(Math.atan2(qb[1] - qa[1], qb[0] - qa[0]));
        c.beginPath(); c.moveTo(5.5, 0); c.lineTo(-3.5, -4); c.lineTo(-3.5, 4); c.closePath(); c.fill(); c.restore();
      }
      const small = S.w < 560, labels = S.frame === 'senegal' || S.view.k > 12;
      // markers first, then labels placed without overlap (right, left, above, below ; skipped when nothing fits)
      const boxes = [];
      const free = r => r.x0 >= 2 && r.x1 <= S.w - 2 && r.y0 >= 2 && r.y1 <= S.h - 2 && !boxes.some(b => r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0);
      function place(text, q, font, color, prefer) {
        c.font = font; const w = c.measureText(text).width, hh = 16;
        const cand = { r: [q[0] + 9, q[1] - hh / 2], l: [q[0] - 9 - w, q[1] - hh / 2], a: [q[0] - w / 2, q[1] - 8 - hh], b: [q[0] - w / 2, q[1] + 8] };
        for (const k of (prefer || 'rlab')) {
          const [x, y] = cand[k], r = { x0: x - 2, y0: y, x1: x + w + 2, y1: y + hh };
          if (free(r)) { boxes.push(r); textHalo(c, text, x, y + hh / 2 + 0.5, font, color, 'left'); return true; }
        }
        return false;
      }
      c.strokeStyle = col.ink3; c.lineWidth = 1.3;
      const tq = m.targets.map(t => {
        const q = px(t.lon, t.lat); if (q[0] < -20 || q[0] > S.w + 20 || q[1] < -20 || q[1] > S.h + 20) return null;
        c.beginPath(); c.moveTo(q[0] - 4, q[1] - 4); c.lineTo(q[0] + 4, q[1] + 4); c.moveTo(q[0] + 4, q[1] - 4); c.lineTo(q[0] - 4, q[1] + 4); c.stroke();
        boxes.push({ x0: q[0] - 5, y0: q[1] - 5, x1: q[0] + 5, y1: q[1] + 5 });
        return q;
      });
      const sq = m.stations.map((s, i) => {
        const q = px(s.lon, s.lat), hot = S.hover && S.hover.kind === 'station' && S.hover.i === i;
        c.save(); c.translate(q[0], q[1]); c.rotate(Math.PI / 4);
        c.fillStyle = hot ? col.accent : col.ink; c.fillRect(-4, -4, 8, 8); c.strokeStyle = col.surface; c.lineWidth = 1.5; c.strokeRect(-4, -4, 8, 8);
        c.restore();
        boxes.push({ x0: q[0] - 6, y0: q[1] - 6, x1: q[0] + 6, y1: q[1] + 6 });
        return q;
      });
      if (labels || m.stations.length <= 3) m.stations.forEach((s, i) => place(s.name, sq[i], '500 ' + (small ? 12 : 13) + 'px ' + col.sans, col.ink, s.lon < -16.8 ? 'lrab' : 'rlab'));
      if (labels && !small) m.targets.forEach((t, i) => { if (tq[i]) place(t.name, tq[i], '400 12px ' + col.sans, col.ink3, 'rbla'); });
    }
    function satAt() {
      const m = S.model; if (!m || !window.GLOrbitGeo) return null;
      const t = S.simT != null ? S.simT : m.dayStart + S.minute * 60000;
      const st = GLOrbitGeo.stateAt(m.orbit, t);
      let contact = null;
      m.stations.forEach(g => { if (g.closes) { const e = GLOrbitGeo.elevation(st.ecef, g.lat, g.lon); if (e >= g.minEl && (!contact || e > contact.el)) contact = { name: g.name, el: e }; } });
      return { t, lat: st.lat, lon: st.lon, contact };
    }
    function drawTop() {
      const c = tctx; screen(c); c.clearRect(0, 0, S.w, S.h);
      const s = satAt(); S.sat = s; if (!s) return;
      const q = px(s.lon, s.lat), d = new Date(s.t);
      const hm = pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
      timeOut.textContent = (S.w < 560 ? '' : pad2(d.getUTCDate()) + '/' + pad2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' ') + hm + ' UTC';
      top.dataset.contact = s.contact ? s.contact.name : '';
      if (q[0] < -10 || q[0] > S.w + 10 || q[1] < -10 || q[1] > S.h + 10) {
        // off the frame: a small arrow on the edge points to the satellite
        const cx = S.w / 2, cy = S.h / 2, dx = q[0] - cx, dy = q[1] - cy, kk = Math.min((S.w / 2 - 16) / Math.abs(dx || 1e-9), (S.h / 2 - 16) / Math.abs(dy || 1e-9));
        const ex = cx + dx * kk, ey = cy + dy * kk;
        c.save(); c.translate(ex, ey); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(8, 0); c.lineTo(-5, -6); c.lineTo(-5, 6); c.closePath(); c.fillStyle = col.mine; c.fill(); c.restore();
        const lab = (S.w < 560 ? '' : 'Satellite · ') + hm + ' UTC', rgt = ex < S.w / 2;
        textHalo(c, lab, ex + (rgt ? 12 : -12), ey + (ey < 30 ? 14 : -14), '500 12px ' + col.mono, col.mine, rgt ? 'left' : 'right');
        return;
      }
      c.beginPath(); c.arc(q[0], q[1], 7, 0, 2 * Math.PI); c.fillStyle = col.surface; c.fill();
      c.lineWidth = 2; c.strokeStyle = col.mine; c.stroke();
      c.beginPath(); c.arc(q[0], q[1], 3, 0, 2 * Math.PI); c.fillStyle = col.mine; c.fill();
      const label = s.contact ? 'Contact ' + s.contact.name : hm + ' UTC';
      const right = q[0] < S.w - 150;
      textHalo(c, label, q[0] + (right ? 12 : -12), q[1] - 13, '500 12px ' + col.mono, s.contact ? col.accent : col.mine, right ? 'left' : 'right');
    }
    function draw() { if (!S.view || !S.w) return; build(); if (S.fitted && S.fitKey !== S.key) fitView(S.frame); drawBase(); drawTop(); }

    /* ---------------------------------------------------------------- size, interaction */
    function resize() {
      const r = body.getBoundingClientRect(), w = Math.max(1, Math.round(r.width)), hh = Math.max(1, Math.round(r.height)), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (w === S.w && hh === S.h && dpr === S.dpr && S.view) return;
      S.w = w; S.h = hh; S.dpr = dpr;
      [base, top].forEach(cv => { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); });
      if (!S.view || S.fitted) fitView(S.frame);
      draw();
    }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null; if (ro) ro.observe(body);
    function setFrame(name) {
      S.frame = name; fitView(name); S.fitted = true;
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.frame === name)));
      draw();
    }
    seg.addEventListener('click', e => { const b = e.target.closest('[data-frame]'); if (b) setFrame(b.dataset.frame); });
    range.addEventListener('input', () => { S.minute = +range.value; drawTop(); });

    function hit(x, y) {
      const m = S.model; if (!m) return null;
      for (let i = 0; i < m.stations.length; i++) { const q = px(m.stations[i].lon, m.stations[i].lat); if (Math.hypot(q[0] - x, q[1] - y) < 11) return { kind: 'station', i }; }
      for (let i = 0; i < m.targets.length; i++) { const q = px(m.targets[i].lon, m.targets[i].lat); if (Math.hypot(q[0] - x, q[1] - y) < 8) return { kind: 'target', i }; }
      let best = 7, found = null;
      for (let i = 0; i < m.pts.length; i++) { const q = px(m.pts[i].lon, m.pts[i].lat), dd = Math.hypot(q[0] - x, q[1] - y); if (dd < best) { best = dd; found = { kind: 'track', i }; } }
      return found;
    }
    function showTip(hv, x, y) {
      if (!hv) { tip.hidden = true; return; }
      const m = S.model;
      if (hv.kind === 'station') {
        const s = m.stations[hv.i], n = passesOf(s);
        tip.textContent = s.name + ' · ' + (s.closes ? 'liaison au-dessus de ' + fr(s.minEl, 1) + kit.NBSP + '° · cercle de ' + fr(m.radiusKm[hv.i], 0) + kit.NBSP + 'km · ' + fr(n, 0) + ' passage' + (n >= 2 ? 's' : '') + ' ce jour' : 'la liaison ne ferme pas ; cercle tracé à 10' + kit.NBSP + '°');
      } else if (hv.kind === 'target') {
        tip.textContent = 'Cible · ' + m.targets[hv.i].name;
      } else {
        const p = m.pts[hv.i], d = new Date(m.dayStart + p.t * 1000);
        tip.textContent = 'Trace au sol · ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ' UTC · ' + fr(Math.abs(p.lat), 1) + kit.NBSP + '°' + (p.lat >= 0 ? 'N' : 'S') + ', ' + fr(Math.abs(p.lon), 1) + kit.NBSP + '°' + (p.lon >= 0 ? 'E' : 'O') + (p.contact ? ' · contact' : '');
      }
      tip.hidden = false;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.transform = 'translate(' + Math.round(Math.min(S.w - tw - 6, Math.max(6, x + 12))) + 'px,' + Math.round(y - th - 10 < 6 ? y + 16 : y - th - 10) + 'px)';
    }
    let drag = null;
    const pos = e => { const r = body.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    body.addEventListener('pointerdown', e => { if (e.button !== 0) return; const [x, y] = pos(e); drag = { x, y, cx: S.view.cx, cy: S.view.cy, moved: false, id: e.pointerId }; });
    body.addEventListener('pointermove', e => {
      const [x, y] = pos(e);
      if (drag) {
        if (!drag.moved && Math.hypot(x - drag.x, y - drag.y) > 4) { drag.moved = true; try { body.setPointerCapture(drag.id); } catch (er) { /* ignore */ } body.classList.add('is-panning'); tip.hidden = true; }
        if (drag.moved) { S.view.cx = drag.cx - (x - drag.x) / S.view.k; S.view.cy = Math.max(-80, Math.min(80, drag.cy + (y - drag.y) / S.view.k)); S.fitted = false; draw(); }
        return;
      }
      const hv = hit(x, y), was = S.hover;
      S.hover = hv;
      if ((hv && hv.kind) !== (was && was.kind) || (hv && was && hv.kind === 'station' && hv.i !== was.i)) drawBase();
      body.style.cursor = hv ? 'pointer' : '';
      showTip(hv, x, y);
    });
    body.addEventListener('pointerleave', () => { if (!drag && S.hover) { S.hover = null; drawBase(); } tip.hidden = true; });
    body.addEventListener('pointerup', e => {
      const d0 = drag; drag = null; body.classList.remove('is-panning');
      if (!d0 || d0.moved) return;
      const [x, y] = pos(e), hv = hit(x, y);
      if (hv && hv.kind === 'station') ctx.select(kit.path(ctx, 'stations'));
      else if (hv && hv.kind === 'track') ctx.select(kit.path(ctx, 'hKm'));
    });
    body.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const [x, y] = pos(e), [lo, la] = unpx(x, y), f = Math.exp(-e.deltaY * 0.0015);
      const kMin = Math.min(S.w / 360, S.h / 160) * 0.9, kMax = Math.max(S.w, S.h) / 4;
      S.view.k = Math.max(kMin, Math.min(kMax, S.view.k * f));
      S.view.cx = lo - (x - S.w / 2) / S.view.k; S.view.cy = la + (y - S.h / 2) / S.view.k; S.fitted = false;
      draw();
    }, { passive: false });

    // simulation (ctx.sim, F3): the map follows its time ; the day shown is the one that holds it
    function syncSim() { S.simT = kit.simTime(ctx); timeBox.hidden = S.simT != null; simNote.hidden = S.simT == null; }
    let simRaf = 0;
    const onSim = frame => {
      const had = S.simT != null;
      S.simT = frame ? kit.simTime(ctx, frame) : kit.simTime(ctx);
      if ((S.simT != null) !== had) { syncSim(); draw(); return; }
      if (simRaf) return;
      simRaf = requestAnimationFrame(() => {
        simRaf = 0;
        const m = S.model;
        if (m && S.simT != null && (S.simT < m.dayStart || S.simT >= m.dayStart + DAY)) draw(); else drawTop();
      });
    };
    if (ctx.on) ctx.on('sim', onSim);

    loadLand().then(() => { if (root.isConnected) draw(); });
    if (qs.get('heure') != null) { S.minute = Math.max(0, Math.min(1435, +qs.get('heure') || 0)); range.value = String(S.minute); }
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.frame === S.frame)));
    syncSim();
    resize();
    el.__map = {
      state: () => ({ frame: S.frame, view: Object.assign({}, S.view), land: !!(land && land.all.length), points: S.model ? S.model.pts.length : 0,
        contacts: S.model ? S.model.pts.filter(p => p.contact).length : 0, swathKm: S.model ? S.model.swathKm : 0, sat: S.sat,
        stations: S.model ? S.model.stations.map(s => ({ id: s.id, minEl: s.minEl, passes: passesOf(s) })) : [] }),
      hit, px: (lon, lat) => px(lon, lat),
    };
    return {
      update() { readColors(); syncSim(); draw(); },
      resize,
      destroy() { if (ro) ro.disconnect(); if (ctx.off) ctx.off('sim', onSim); cancelAnimationFrame(simRaf); root.remove(); delete el.__map; },
    };
  }

  kit.register('carte', { label: 'Carte', key: '3', order: 3, mount });
})();
