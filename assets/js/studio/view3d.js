/* SenSpaceLab v7 — studio/view3d.js : the « 3D » view of the Atelier (agent F2), client of the shared scene GLScene (§8.1).
 * Plan §5.2, R5 §8.4, R0 (the 3D is the signature of the site).
 *
 * Two framings, one scene (one WebGLRenderer for the page, shared by GLScene ; dispose() on destroy):
 *   « Satellite » : the generic CubeSat of the variant (1U, 3U, 6U) alone in space. It is rebuilt folded when the size
 *                   changes, then its antennas and wings open on the 'object' spring (sat.js) ; exploded view on demand ;
 *                   a click on a part puts its parameter forward in the inspector (ctx.select).
 *   « Orbite »    : the Earth lit for the simulated date, the circular orbit of the variant (J2), the satellite on it,
 *                   the Earth's shadow cylinder, the stations with their visibility caps and the contact line.
 *                   Follows ctx.sim when the F3 simulation runs ; otherwise it opens on the best pass of the day.
 * Quality: GLScene adapts (pixel ratio, clouds, 30 i/s) and falls back to 2D (fallback2d.js) ; in 2D the « Satellite »
 * framing is replaced by the orbit (the CubeSat model needs WebGL). Reduced motion: no clock, springs jump (sat.js).
 * Public extensions of GLScene used here (core.js header, integration Z1): scene.satellite() (springs of wings, antennas,
 * explode and highlight without a rebuild), scene.elevation(station, orbit) for the caption, scene.info().size.
 * The core keeps rendering while a spring moves: no frame pumping here.
 * Pass S, rule 3 « la 3D respire » (agent S4b): on the scene, only a short pill (status + model) top left. The caption
 * (values, date, contact, elevation), the orbit details and the card of a picked part live in the « Données » drawer of
 * S1 (details.gl-drawer data-fold="atelier.3d.legend", bottom-right corner ; remembered in senspacelab.folds.v1, always
 * closed at first in compact mode and on a phone, open the first time on a tall screen). Its panel sits beside the scene
 * when there is room (data-pos br), else under it (data-pos bottom) ; the scene frame shrinks so the Earth is never covered.
 * The « Orbite » framing shows the whole Earth (no forced distance), centred between the satellite and the station.
 */
(function () {
  'use strict';
  const NS = window.GLStudioViews = window.GLStudioViews || {};
  const STATE_OF = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' };
  // part of the CubeSat -> parameter of the variant
  const PART_KEY = { frame: 'size', panels: 'size', wings: 'wings', eps: 'platformW', battery: 'battery', obc: 'platformW', adcs: 'platformW', radio: 'txW', antennas: 'eirpW', camera: 'payload' };
  const PART_NAME = { frame: 'Structure', panels: 'Panneaux solaires', wings: 'Ailes déployables', eps: 'Carte d’énergie', battery: 'Batterie', obc: 'Ordinateur de bord', adcs: 'Contrôle d’attitude', radio: 'Radio', antennas: 'Antennes', camera: 'Charge utile' };
  // satellite framing: camera distance (scene units, 1 = 0.1 m) per size, folded / open
  const DIST = { '1U': [5.4, 5.4], '3U': [7.6, 10.2], '6U': [8.4, 11.4] };
  // the « Données » drawer of S1 (.gl-drawer, docs/demandes/v7-S1.md §2): beside the scene when there is room, else under
  const PANEL_W = 320;
  const panelLayout = (w, h) => (w >= 640 && (w - PANEL_W) > 0.75 * h ? 'side' : 'under');
  // minimal styles, injected once (css/studio-*.css belongs to another lot)
  const CSS = `.sv-3d-drawer { z-index: 7; }
.sv-3d-drawer > .gl-drawer-panel { display: flex; flex-direction: column; gap: 10px; font: 400 13px/18px var(--f-sans); }
.sv-3d-drawer[data-pos="bottom"] > .gl-drawer-panel { height: min(200px, 34dvh); max-height: none; }
.sv-3d-drawer [hidden] { display: none !important; }
.sv-3d-drawer .sv-3d-cap, .sv-3d-drawer .sv-3d-card { position: static; inset: auto; width: auto; max-width: none; margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; color: var(--n-text-2); }
.sv-3d-drawer .sv-3d-card { padding-top: 10px; border-top: 1px solid var(--night-line); color: var(--n-text); }
.sv-3d-drawer .sv-3d-orbit { margin: 0; font: 12px/17px var(--f-mono); color: var(--n-text-2); font-variant-numeric: tabular-nums; }`;
  function injectCss() {
    if (document.getElementById('gl-view3d-css')) return;
    const st = document.createElement('style'); st.id = 'gl-view3d-css'; st.textContent = CSS;
    document.head.appendChild(st);
  }

  function mount(el, ctx) {
    const K = NS.kit, h = K.h;
    const root = h('div.sv.sv-3d', { 'data-view3d': '' });
    const seg = h('div.gl-seg', { role: 'group', 'aria-label': 'Cadrage de la scène' },
      h('button', { type: 'button', 'data-frame': 'satellite', 'aria-pressed': 'true' }, 'Satellite'),
      h('button', { type: 'button', 'data-frame': 'orbite', 'aria-pressed': 'false' }, 'Orbite'));
    const exSeg = h('div.gl-seg', { role: 'group', 'aria-label': 'Vue du satellite', 'data-only': 'satellite' },
      h('button', { type: 'button', 'data-explode': '0', 'aria-pressed': 'true' }, 'Assemblé'),
      h('button', { type: 'button', 'data-explode': '1', 'aria-pressed': 'false' }, 'Éclaté'));
    const playBtn = h('button.sv-btn', { type: 'button', 'data-play': '', 'aria-pressed': 'false', 'data-only': 'orbite' }, 'Lire ×60');
    const note = h('span.sv-note', { 'data-note': '' });
    injectCss();
    const bar = h('div.sv-bar', null, seg, exSeg, playBtn, h('span.sv-spacer'), note);
    const frameEl = h('div.sv-3d-frame.scene-frame', { 'data-surface': 'night', 'data-scene3d': '' });
    const tag = h('div.sv-3d-tag', { 'data-tag': '' });
    const cap = h('p.sv-3d-cap', { 'data-cap': '', 'aria-live': 'polite' });
    const orbitLine = h('p.sv-3d-orbit', { 'data-orbit-line': '', hidden: true });
    const card = h('div.sv-3d-card', { 'data-card': '', hidden: true });
    const panel = h('div.gl-drawer-panel', { 'data-scene-avoid': '' }, cap, orbitLine, card);
    const drawer = h('details.gl-drawer.sv-3d-drawer', { 'data-fold': 'atelier.3d.legend', 'data-pos': 'br', 'data-default': 'open-tall', 'data-surface': 'night' },
      h('summary', { 'data-data-btn': '' }, 'Données'), panel);
    const body = h('div.sv-body', null, frameEl, tag, drawer);
    root.append(bar, body);
    el.appendChild(root);

    /* ---------------------------------------------------------- « Données » drawer: the scene frame shrinks so it never covers the Earth */
    const isOpen = () => drawer.open;
    function fitFrame() {
      frameEl.style.right = ''; frameEl.style.bottom = '';
      const b = body.getBoundingClientRect(); if (!b.width) return;
      drawer.dataset.pos = panelLayout(b.width, b.height) === 'side' ? 'br' : 'bottom';
      if (!drawer.open) return;
      const p = panel.getBoundingClientRect(); if (!p.width) return;
      if (drawer.dataset.pos === 'br') frameEl.style.right = Math.max(0, Math.round(b.right - p.left + 12)) + 'px';
      else frameEl.style.bottom = Math.max(0, Math.round(b.bottom - p.top + 8)) + 'px';
    }
    function setData(open) { if (drawer.open !== !!open) drawer.open = !!open; }
    drawer.addEventListener('toggle', () => {
      fitFrame();
      requestAnimationFrame(() => { if (!disposed && scene && scene.kind && framing === 'satellite') frameSatellite(last.wings, true); poke(); });
    });
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { setData(false); drawer.querySelector('summary').focus(); } });
    const ro = window.ResizeObserver ? new ResizeObserver(fitFrame) : null;
    if (ro) ro.observe(body);

    const qs = new URLSearchParams(location.search);
    let framing = qs.get('cadrage') === 'orbite' ? 'orbite' : 'satellite';
    let explode = qs.get('explode') === '1' ? 1 : 0;
    let scene = null, disposed = false, simT = null, playing = false, bestT = null;
    const last = { key: '', size: '', wings: null, explode: null }, offs = [];
    requestAnimationFrame(fitFrame);

    if (!window.GLScene) frameEl.appendChild(h('p.sv-3d-empty', { text: 'La scène 3D n’est pas chargée sur cette page.' }));
    else {
      scene = GLScene.create(frameEl, { quality: 'auto', zoom: true, label: 'Le satellite de la mission en 3D', minDist: 1.5, maxDist: 24, touch: 'none' });
      offs.push(scene.on('pick', onPick));
      scene.defineState('f2-sat', { satScale: 1, others: 1, wings: 1, swath: 0 });
      scene.defineState('f2-orbite', { satScale: 1.4, cones: 1, shadow: 1, footprint: 0.35, others: 1 });
      scene.ready.then(() => {
        if (disposed) return;
        if (scene.kind === '2d') { framing = 'orbite'; seg.querySelector('[data-frame="satellite"]').disabled = true; root.dataset.kind = '2d'; }
        else root.dataset.kind = '3d';
        apply(true); root.dataset.ready = '1';
      });
    }

    const sat = () => (scene && scene.satellite ? scene.satellite() : null);
    const poke = () => { if (scene && scene.invalidate) scene.invalidate(); };
    const size = () => { const i = scene && scene.info ? scene.info() : null; return i && i.size ? i.size : [1, 1]; };
    const design = () => K.design(ctx);
    const reduced = () => K.reduced();

    /* ---------------------------------------------------------- framing */
    function setFraming(f) {
      if (f === framing) return;
      framing = f; card.hidden = true; last.key = '';
      apply(true);
    }
    function apply(fly) {
      if (!scene || disposed || !scene.kind) return;
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.frame === framing)));
      root.querySelectorAll('[data-only]').forEach(n => { n.hidden = n.dataset.only !== framing; });
      root.dataset.framing = framing;
      if (framing === 'satellite') applySatellite(fly); else applyOrbit(fly);
    }
    function applySatellite(fly) {
      const d = design(), size = d.size, wings = d.wings ? 1 : 0;
      const key = 'sat|' + size;
      if (key !== last.key) {
        last.key = key;
        scene.removeOrbit('mine');
        scene.setStations([]);
        scene.setEarth({ visible: false, senegal: false, dakar: false, clouds: false });
        scene.setTime(K.epoch(ctx)); scene.rate(0); playing = false;
        scene.state('f2-sat');
        // rebuilt folded, then the springs open antennas and wings: the satellite « se construit »
        scene.setSatellite('sat', { size, wings: 0, explode: 0, antennas: reduced() ? 1 : 0, generic: true });
        last.size = size; last.wings = null; last.explode = null;
        deployLater(wings);
        frameSatellite(wings, !fly || reduced());
      } else if (last.wings !== wings && last.wings !== null) { deploy(wings); frameSatellite(wings, false); }
      setExplode(explode);
      tag.textContent = '';
      tag.append(h('span.sv-3d-chip', { text: 'Maquette générique' }), h('span', { text: sizeLabel(size) + (size === '1U' ? '' : wings ? ' · ailes ouvertes' : ' · sans ailes') }));
      orbitLine.hidden = true;
      const peak = window.GLMission ? GLMission.panelPeakW(d.size, d.wings) : null;
      cap.textContent = '';
      cap.append(h('span', { text: 'Panneaux au soleil : ' }), h('b.sv-num', { 'data-mark': 'C', title: 'GLMission.panelPeakW(' + d.size + ', ' + (d.wings ? 'ailes' : 'corps') + ')', text: K.watts(peak) }),
        h('span', { text: ' · charge utile : ' + payloadName(d) + '. Clic sur une pièce : son réglage dans l’inspecteur.' }));
      note.textContent = 'L’intérieur d’un satellite réel n’est pas publié : maquette générique.';
    }
    let deployTimer = 0;
    function deployLater(w) {
      // built folded, then the springs open the antennas and the wings: the satellite « se construit »
      clearTimeout(deployTimer);
      deployTimer = setTimeout(() => {
        if (disposed || framing !== 'satellite') return;
        const s = sat(); if (s) s.setAntennas(1);
        deploy(design().wings ? 1 : 0);
      }, reduced() ? 0 : 420);
    }
    function deploy(w) {
      last.wings = w;
      const s = sat();
      if (s && s.model) s.setWings(w);
      else scene.setSatellite('sat', { size: last.size, wings: w, explode, antennas: 1, generic: true });
    }
    function setExplode(k) {
      exSeg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.explode === k)));
      if (last.explode === k) return;
      const was = last.explode; last.explode = k;
      const s = sat();
      if (s && s.model) s.setExplode(k); else if (was !== null) scene.setSatellite('sat', { size: last.size, wings: last.wings || 0, explode: k, antennas: 1, generic: true });
      if (was !== null && framing === 'satellite') frameSatellite(last.wings, false);
    }
    function frameSatellite(wings, jump) {
      const d = DIST[last.size] || DIST['1U'];
      const [vw, vh] = size(), asp = vw / Math.max(1, vh);
      const dist = (wings ? d[1] : d[0]) * (explode ? 1.5 : 1) * Math.max(1, 1.3 / asp);
      const ss = window.GLScene3D && GLScene3D.orbit ? GLScene3D.orbit.subSolar(K.epoch(ctx)) : { lon: 0 };
      scene.flyTo({ lat: 22, lon: ss.lon + 40, dist, shiftX: 0, shiftY: 0 }, { ms: jump ? 0 : 900 });
    }

    function applyOrbit(fly) {
      const d = design(), ev = K.evaluation(ctx), doc = (ctx.doc && ctx.doc()) || {};
      const inc = d.orbit.sso && window.GLMission ? GLMission.ssoInclination(d.orbit.hKm) : d.orbit.incDeg;
      const v = K.variant(ctx), o = v.orbit || {}, t0 = K.epoch(ctx);
      const spec = { kind: 'circular', hKm: d.orbit.hKm, incDeg: inc, epoch: t0 };
      if (o.raanDeg != null) spec.raanDeg = o.raanDeg; else spec.ltanH = o.ltanH != null ? o.ltanH : 10.5;
      const st = K.stations(d).map((s, i, all) => {
        const p = ev && ev.perStation ? ev.perStation.find(x => x.name === s.name) : null;
        return { id: s.id, lat: s.lat, lon: s.lon, label: i === 0 && all.length > 1 ? s.name + ' + ' + (all.length - 1) + ' station' + (all.length > 2 ? 's' : '') : s.name, kind: 'yagi', minElDeg: p && p.minEl != null ? Math.round(p.minEl * 10) / 10 : 10 };
      });
      const status = STATE_OF[doc.kind] || 'imagined';
      const key = 'orb|' + JSON.stringify([spec, st, d.size, d.wings, status, doc.name]);
      if (key === last.key && !fly) { syncTime(); return; }
      const first = !last.key.startsWith('orb|');
      last.key = key; last.explode = null; last.wings = null;
      scene.setEarth({ visible: true, night: true, clouds: true, terminator: true, senegal: true, dakar: false, atmosphere: true });
      scene.setOrbit('mine', spec, { status, track: true, trail: 1, shadow: true, label: (doc.name || 'Ma mission').split(',')[0], minElDeg: st.length ? st[0].minElDeg : 10 });
      scene.setSatellite('mine', { size: d.size, wings: d.wings ? 1 : 0, explode: 0, antennas: 1, generic: true });
      scene.setStations(st);
      scene.state('f2-orbite');
      bestT = bestPass(spec, st, t0);
      syncTime();
      if (fly || first) frameOrbit(spec, st);
      tag.textContent = '';
      tag.append(h('span.sv-3d-chip', { text: doc.label || 'Projet imaginé' }), h('span', { text: sizeLabel(d.size) }));
      orbitLine.textContent = 'Orbite circulaire ' + K.fr(d.orbit.hKm) + ' km · ' + K.fr(inc, 1) + '°' + (d.orbit.sso ? ' (héliosynchrone)' : '');
      orbitLine.hidden = false;
      note.textContent = 'Orbite circulaire avec J2 · ombre cylindrique de la Terre';
    }
    /** Contact framing: centred between the satellite at the best pass and the first station. No distance is passed:
     * the engine frames the whole Earth and its low orbits (contract §8.1, pass S), the contact line faces the camera. */
    function frameOrbit(spec, st) {
      const O = window.GLScene3D && GLScene3D.orbit, ms = reduced() ? 0 : 1100;
      if (!O || !st.length || simT != null) { scene.flyTo({ orbit: 'mine' }, { ms }); return; }
      const s = O.stateAt(O.define(spec), bestT, 0);
      if (!s) { scene.flyTo({ orbit: 'mine' }, { ms }); return; }
      const r = Math.hypot(s.ecef[0], s.ecef[1], s.ecef[2]), lat = Math.asin(s.ecef[2] / r) * 180 / Math.PI, lon = Math.atan2(s.ecef[1], s.ecef[0]) * 180 / Math.PI;
      scene.flyTo({ lat: (lat + st[0].lat) / 2, lon: (lon + st[0].lon) / 2 }, { ms });
    }
    /** Highest pass over the first station in the day after t0 (the scene's own propagation, so the line shows). */
    function bestPass(spec, st, t0) {
      const O = window.GLScene3D && GLScene3D.orbit;
      if (!O || !st.length) return t0;
      const def = O.define(spec), s0 = st[0];
      let best = null;
      for (let t = t0; t < t0 + 86400000; t += 20000) {
        const s = O.stateAt(def, t, 0); if (!s) continue;
        const e = O.elevationDeg(s.ecef, s0.lat, s0.lon);
        if (e >= s0.minElDeg && (!best || e > best.el)) best = { t, el: e };
      }
      return best ? best.t : t0;
    }
    function syncTime() {
      if (!scene || framing !== 'orbite') return;
      if (simT != null) { scene.rate(0); scene.setTime(simT); }
      else if (!playing) { scene.rate(0); scene.setTime(bestT || K.epoch(ctx)); }
      updateCaption();
    }
    function updateCaption() {
      if (framing !== 'orbite' || !scene) return;
      const t = scene.time ? scene.time() : (simT || bestT), info = scene.info ? scene.info() : { contacts: [] };
      const st = K.stations(design());
      const el = st[0] && scene.elevation ? scene.elevation(st[0].id, 'mine') : null;
      const when = new Date(t).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
      const contact = (info.contacts || []).map(id => (st.find(s => s.id === id) || { name: id }).name);
      cap.textContent = '';
      cap.append(h('span.sv-num', { text: when }), h('span', { text: simT != null ? ' simulé · ' : playing ? ' · ' : ' · meilleur passage du jour · ' }),
        contact.length ? h('b', { 'data-contact': '', text: 'contact ' + contact.join(', ') }) : h('span', { text: 'pas de contact' }),
        el != null && el > -5 ? h('span', null, ' · élévation vue de ' + st[0].name + ' ', h('b.sv-num', { 'data-mark': 'C', title: 'GLScene3D.orbit.elevationDeg', text: K.fr(el, 0) + '°' })) : null);
      root.dataset.contact = contact.length ? '1' : '0';
    }

    /* ---------------------------------------------------------- events */
    function onPick(p) {
      if (!p) return;
      let key = null;
      if (p.kind === 'part') { key = PART_KEY[p.id] || 'size'; showPart(p.id); }
      else if (p.kind === 'orbit' || p.kind === 'sat') key = 'hKm';
      else if (p.kind === 'station') key = 'stations';
      if (key) { ctx.select(K.path(ctx, key)); root.dataset.picked = p.kind + ':' + p.id; }
    }
    function showPart(id) {
      const s = sat(), parts = s ? s.parts : null;
      const info = parts ? (Array.isArray(parts) ? parts.find(x => x.id === id) : parts[id]) : null;
      card.textContent = '';
      card.append(h('b', { text: PART_NAME[id] || (info && info.name) || id }),
        h('p', { text: info && info.text ? info.text : 'Pièce de la maquette générique.' }),
        h('p.sv-src', { text: 'Réglage mis en avant : ' + K.path(ctx, PART_KEY[id] || 'size') }));
      card.hidden = false;
      if (!isOpen()) setData(true);   // the card of the part lives in the drawer
      if (s) s.highlight(id);
    }
    seg.addEventListener('click', e => { const b = e.target.closest('[data-frame]'); if (b && !b.disabled) setFraming(b.dataset.frame); });
    exSeg.addEventListener('click', e => { const b = e.target.closest('[data-explode]'); if (!b) return; explode = +b.dataset.explode; setExplode(explode); });
    playBtn.addEventListener('click', () => {
      if (!scene || reduced() || simT != null) return;
      playing = !playing; playBtn.setAttribute('aria-pressed', String(playing)); playBtn.textContent = playing ? 'Pause' : 'Lire ×60';
      scene.rate(playing ? 60 : 0);
    });
    let capT = 0;
    if (scene) offs.push(scene.on('frame', () => { if (framing === 'orbite' && performance.now() - capT > 500) { capT = performance.now(); updateCaption(); } }));
    const onSim = f => { simT = f ? K.simTime(ctx, f) : null; if (framing === 'orbite') syncTime(); };
    const onSelect = p => {
      const s = sat(); if (!s || !s.model || framing !== 'satellite' || typeof p !== 'string') return;
      const part = /wings/.test(p) ? 'wings' : /battery/.test(p) ? 'battery' : /comm|radio/.test(p) ? 'antennas' : /payload/.test(p) ? 'camera' : /size/.test(p) ? 'frame' : null;
      s.highlight(part);
    };
    ctx.on('sim', onSim); ctx.on('select', onSelect);

    return {
      update(s) {
        simT = K.simTime(ctx, s && s.sim !== undefined ? s.sim : ctx.sim);
        if (scene && scene.kind) apply(false);
      },
      resize() { if (scene && scene.kind && framing === 'satellite') frameSatellite(last.wings, true); poke(); },
      destroy() {
        disposed = true; clearTimeout(deployTimer); if (ro) ro.disconnect();
        ctx.off('sim', onSim); ctx.off('select', onSelect);
        offs.forEach(f => { try { f(); } catch (e) { /* already off */ } });
        if (scene) scene.dispose();
        scene = null; root.remove();
      },
      get scene() { return scene; },
      data(open) { if (open !== undefined) setData(open); return isOpen(); },
    };
  }
  function sizeLabel(s) { return 'CubeSat ' + (s || '1U'); }
  function payloadName(d) { const P = window.GLMission && GLMission.PAYLOADS; return P && P[d.payload.type] ? P[d.payload.type].short.toLowerCase() : 'non choisie'; }

  const def = { label: '3D', key: '2', order: 2, mount };
  if (NS.kit) NS.kit.register('3d', def); else NS['3d'] = def;
})();
