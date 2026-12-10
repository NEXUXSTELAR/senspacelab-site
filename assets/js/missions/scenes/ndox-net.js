/* SenSpaceLab v7 — missions/scenes/ndox-net.js : NDOX-NET in « Architecture » view (zoom like Figma). Lot E, agent E3.
 * Satellites (4 sun-synchronous planes), ground stations, sensors and data flows, drawn in SVG from the NDOX-NET
 * sheet (steps.architecture.nodes / links, steps.orbitGround). Zoom reveals details (semantic zoom): groups first,
 * then every station and sensor, then the computed values. Numbers: GLMission.constellationGaps and
 * GLMission.uplinkBudget, computed when the scene is mounted ; inputs marked H. The 3D version is V2 (plan §9.3). */
(function () {
  'use strict';
  const S = window.GLMissionScenes;
  if (!S || !S.ui) return;
  const { h, svg, mark, status, source, later, reduced, fold } = S.ui;
  const M = S.model;
  const W = 1200, H = 760;
  // schematic ground panel: longitude -17.8..-11.2, latitude 12.0..17.0 (positions approximate, said on screen)
  const G = { x: 330, y: 330, w: 620, h: 380, lon0: -17.8, lon1: -11.2, lat0: 12.0, lat1: 17.0 };
  const gx = lon => G.x + (lon - G.lon0) / (G.lon1 - G.lon0) * G.w;
  const gy = lat => G.y + (G.lat1 - lat) / (G.lat1 - G.lat0) * G.h;
  const SENSORS = {
    fleuve: { label: 'Stations hydrométriques du fleuve', mission: 'fleuve' },
    pikine: { label: 'Capteurs de niveau des bassins de Pikine', mission: 'pikine', at: [{ name: 'Pikine', lat: 14.75, lon: -17.39 }] },
    air: { label: 'Capteurs de poussière des lycées', mission: 'air' },
  };

  function mount(el, ctx) {
    const mission = ctx.mission || {};
    const card = ctx.density === 'card';
    const GM = window.GLMission;
    const steps = mission.steps || {};
    const arch = steps.architecture || {}, og = steps.orbitGround || {};
    const nodes = arch.nodes || [];
    if (!nodes.length) { const p = h('p', { class: 'ms-empty', text: 'Cette scène a besoin de la fiche NDOX-NET.' }); el.appendChild(p); return { destroy() { p.remove(); } }; }
    const nodeBy = id => nodes.find(n => n.id === id) || { id, label: id };
    let alive = true, view = { x: 0, y: 0, k: 1 }, selected = null;
    const root = (window.GLShell && GLShell.root) || '';

    /* ------------------------------------------------ computed values (engine), filled after first paint */
    const vals = {};
    function computeAll() {
      const cs = og.constellation || [];
      cs.forEach(c => { try { vals[c.key] = M.nightCompute({ hKm: c.hKm, incDeg: c.incDeg, N: c.N, mode: c.mode, dRaanDeg: c.dRaanDeg, target: c.targets[0], minEl: c.minEl == null ? 10 : c.minEl }); } catch (e) { /* unknown target */ } });
      const up = steps.budgets && steps.budgets.uplink;
      if (up && up.inputs && GM.uplinkBudget) vals.uplink = { r: GM.uplinkBudget(up.inputs), inputs: up.inputs };
    }

    /* ------------------------------------------------ DOM */
    const canvas = h('div', { class: 'ms-arch-canvas', tabindex: '0', role: 'application', 'aria-roledescription': 'schéma zoomable', 'aria-label': 'Architecture de NDOX-NET. Plus et moins : zoom ; flèches : déplacer ; 0 : tout voir.' });
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ms-arch-svg', 'aria-hidden': 'true' });
    const world = svg('g', { class: 'ms-world' });
    s.appendChild(world); canvas.appendChild(s);
    const zoomOut = h('button', { type: 'button', class: 'gl-icon-btn', 'aria-label': 'Dézoomer', 'data-tip': 'Dézoomer', 'data-keys': '-', text: '−', onclick: () => zoomBy(1 / 1.4) });
    const zoomIn = h('button', { type: 'button', class: 'gl-icon-btn', 'aria-label': 'Zoomer', 'data-tip': 'Zoomer', 'data-keys': '+', text: '+', onclick: () => zoomBy(1.4) });
    const fit = h('button', { type: 'button', class: 'btn btn-line btn-sm', text: 'Tout voir', onclick: () => setView({ x: 0, y: 0, k: 1 }) });
    const zoomLabel = h('span', { class: 'ms-zoom-label', 'aria-live': 'polite' });
    const tools = h('div', { class: 'ms-arch-tools', role: 'toolbar', 'aria-label': 'Zoom du schéma' }, [zoomOut, zoomLabel, zoomIn, fit]);
    const inspector = h('div', { class: 'ms-arch-insp', 'aria-live': 'polite' });
    const legend = h('ul', { class: 'ms-arch-legend' }, [
      h('li', { html: '<i class="k-up"></i>Montée des capteurs (UHF)' }),
      h('li', { html: '<i class="k-down"></i>Descente vers les stations' }),
      h('li', { html: '<i class="k-ground"></i>Réseau au sol' }),
    ]);
    const quick = h('div', { class: 'ms-arch-nodes', role: 'list', 'aria-label': 'Éléments du schéma' });
    const panel = h('div', { class: 'ms-panel' }, [
      h('header', { class: 'ms-head' }, [h('h3', { class: 'ms-title', text: 'NDOX-NET, vue Architecture' }), status(mission)]),
      h('p', { class: 'ms-hyp', text: 'Un satellite, quatre usages : quatre CubeSats 1U sur quatre plans héliosynchrones relaient les capteurs de FLEUVE, PIKINE et AIR vers les stations des lycées et le centre de contrôle.' }),
      quick, inspector,
      // pass S: the legend and the note on positions are folded (« Légende »), like the data of the other scenes
      card ? null : fold('Légende', [legend, card ? null : h('p', { class: 'ms-note', text: 'Positions au sol approximatives (villes prises pour les stations, dont les positions exactes ne sont pas publiées). Schéma, pas une carte.' })]),
    ]);
    const fig = h('figure', { class: 'ms ms-arch', 'data-density': ctx.density, 'data-scene': 'ndox-net', 'data-mission': mission.id || 'ndox-net' }, [
      h('div', { class: 'ms-stage-wrap ms-arch-wrap', 'data-surface': 'night' }, [canvas, tools]), panel,
    ]);
    el.appendChild(fig);

    /* ------------------------------------------------ drawing */
    const T = (x, y, text, cls) => { const t = svg('text', { x, y, class: cls || 'ms-t' }); t.textContent = text; return t; };
    const layers = { base: svg('g'), flows: svg('g', { class: 'ms-flows' }), nodes: svg('g'), detail: svg('g', { class: 'ms-detail' }), values: svg('g', { class: 'ms-values' }) };
    Object.values(layers).forEach(g => world.appendChild(g));
    const hit = new Map();   // node id -> { g, cx, cy }
    function nodeG(id, cx, cy, title, kind) {
      const g = svg('g', { class: 'ms-node', 'data-node': id, 'data-kind': kind, transform: `translate(${cx} ${cy})` });
      hit.set(id, { g, cx, cy, title });
      g.addEventListener('click', e => { e.stopPropagation(); pick(id); });
      return g;
    }
    function flow(x1, y1, x2, y2, cls, bend, layer) {
      const mx = (x1 + x2) / 2 + (bend || 0), my = (y1 + y2) / 2 - Math.abs(bend || 0) * 0.3;
      (layer || layers.flows).appendChild(svg('path', { d: `M${x1},${y1} Q${mx},${my} ${x2},${y2}`, class: 'ms-flow ' + cls }));
    }

    // space: four planes (local time of the descending node), one satellite each
    const planes = 4, spaceY = 120;
    const sp = nodeBy('space');
    const gSpace = nodeG('space', W / 2, spaceY, sp.label, 'space');
    for (let k = 0; k < planes; k++) {
      const rx = 470 - k * 34, ry = 46 + k * 9;
      gSpace.appendChild(svg('ellipse', { cx: 0, cy: 0, rx, ry, class: 'ms-plane' }));
      const a = (-30 + k * 62) * Math.PI / 180, sx = Math.cos(a) * rx, sy = Math.sin(a) * ry;
      const sat = svg('g', { transform: `translate(${sx} ${sy})`, class: 'ms-sat' });
      sat.appendChild(svg('rect', { x: -7, y: -7, width: 14, height: 14 }));
      sat.appendChild(svg('line', { x1: -16, x2: 16, y1: 0, y2: 0 }));
      gSpace.appendChild(sat);
      const lt = (M.LTAN_H + k * 3 - 12 + 24) % 24, hh = Math.floor(lt), mm = Math.round((lt - hh) * 60);
      const t = T(sx + 18, sy - 10, `Plan ${k + 1} · ${hh} h ${String(mm).padStart(2, '0')}`, 'ms-t ms-t-detail');
      gSpace.appendChild(t);
    }
    gSpace.appendChild(T(-150, -78, '4 CubeSats 1U · 550 km · héliosynchrone', 'ms-t ms-t-group'));
    layers.nodes.appendChild(gSpace);

    // ground panel
    layers.base.appendChild(svg('rect', { x: G.x, y: G.y, width: G.w, height: G.h, class: 'ms-ground' }));
    for (let lon = -17; lon <= -12; lon += 1) layers.base.appendChild(svg('line', { x1: gx(lon), x2: gx(lon), y1: G.y, y2: G.y + G.h, class: 'ms-grid' }));
    for (let lat = 13; lat <= 16; lat += 1) layers.base.appendChild(svg('line', { x1: G.x, x2: G.x + G.w, y1: gy(lat), y2: gy(lat), class: 'ms-grid' }));
    layers.base.appendChild(T(G.x + 8, G.y + G.h - 10, 'Sénégal, schéma (longitude et latitude approximatives)', 'ms-t ms-t-small'));
    // the river: the five river towns joined
    const river = (og.targets || []).slice();
    if (river.length > 1) layers.base.appendChild(svg('polyline', { points: river.map(t => gx(t.lon) + ',' + gy(t.lat)).join(' '), class: 'ms-river' }));

    // receiving stations (lycées) + control centre
    const PL = GM.PLACES || {};
    const stations = (og.stations || []).map(id => Object.assign({ id }, PL[id] || {})).filter(p => p.lat != null);
    const gSt = nodeG('lycees', G.x + G.w + 40, G.y + 40, nodeBy('lycees').label, 'ground');
    gSt.appendChild(svg('rect', { x: -8, y: -8, width: 16, height: 16, class: 'ms-st-ico', transform: 'rotate(45)' }));
    gSt.appendChild(T(16, 5, 'Stations des lycées', 'ms-t ms-t-group'));
    layers.nodes.appendChild(gSt);
    flow(W / 2 + 140, spaceY + 46, G.x + G.w + 36, G.y + 30, 'k-down', 30);
    stations.forEach(p => {
      const x = gx(p.lon), y = gy(p.lat);
      layers.detail.appendChild(svg('rect', { x: x - 5, y: y - 5, width: 10, height: 10, transform: `rotate(45 ${x} ${y})`, class: 'ms-st' }));
      layers.detail.appendChild(T(x + 9, y - 7, p.name, 'ms-t ms-t-detail'));
      flow(W / 2 + (x - W / 2) * 0.35, spaceY + 50, x, y - 6, 'k-down is-faint', 0, layers.detail);
      flow(x, y, G.x + G.w + 40, G.y + 40, 'k-ground is-faint', 40, layers.detail);
    });
    const ctl = nodeBy('control');
    const dk = PL.dakar || { lat: 14.69, lon: -17.45 };
    const cx = gx(dk.lon) - 120, cy = gy(dk.lat) + 70;
    const gCtl = nodeG('control', cx, cy, ctl.label, 'ground');
    gCtl.appendChild(svg('rect', { x: -10, y: -10, width: 20, height: 20, class: 'ms-ctl' }));
    gCtl.appendChild(T(-30, 32, 'Centre de contrôle', 'ms-t ms-t-group'));
    layers.nodes.appendChild(gCtl);
    flow(G.x + G.w + 40, G.y + 48, cx + 12, cy, 'k-ground', -80);

    // sensors
    const sens = {
      fleuve: river.map(t => ({ name: t.name, lat: t.lat, lon: t.lon })),
      pikine: SENSORS.pikine.at,
      air: stations.filter(p => p.id !== 'saintlouis' && p.id !== 'matam').map(p => ({ name: 'Lycée de ' + p.name, lat: p.lat - 0.18, lon: p.lon + 0.12 })),
    };
    const groupPos = { fleuve: [G.x + G.w - 40, G.y - 34], pikine: [G.x - 150, gy(14.75) - 50], air: [G.x - 150, G.y + G.h - 50] };
    Object.keys(SENSORS).forEach(id => {
      const n = nodeBy(id), [x0, y0] = groupPos[id];
      const g = nodeG(id, x0, y0, n.label || SENSORS[id].label, 'sensor');
      g.appendChild(svg('circle', { r: 7, class: 'ms-sensor-ico' }));
      g.appendChild(T(12, 5, { fleuve: 'Capteurs FLEUVE', pikine: 'Capteurs PIKINE', air: 'Capteurs AIR' }[id], 'ms-t ms-t-group'));
      layers.nodes.appendChild(g);
      flow(x0, y0 - 8, W / 2 + (x0 - W / 2) * 0.4, spaceY + 46, 'k-up', 0);
      (sens[id] || []).forEach(p => {
        const x = gx(p.lon), y = gy(p.lat);
        layers.detail.appendChild(svg('circle', { cx: x, cy: y, r: 4, class: 'ms-sensor ms-s-' + id }));
        if (id !== 'air') layers.detail.appendChild(T(x + 7, y + 14, p.name, 'ms-t ms-t-detail'));
      });
    });

    /* ------------------------------------------------ computed values layer (zoom >= 1.8) */
    function drawValues() {
      layers.values.textContent = '';
      const lines = [];
      const v1 = vals['n4-plans'], v2 = vals['n4-plans-pikine'];
      if (v1) lines.push(`Bakel : attente max. ${M.fmtWait(v1.maxGapH)}, moy. ${M.fmtWait(v1.meanGapH)}`);
      if (v2) lines.push(`Pikine : attente max. ${M.fmtWait(v2.maxGapH)}, moy. ${M.fmtWait(v2.meanGapH)}`);
      if (vals.uplink) lines.push(`Montée à 10° : Eb/N0 ${M.num(vals.uplink.r.ebn0, 1)} dB, marge ${M.num(vals.uplink.r.margin, 1)} dB`);
      lines.forEach((l, i) => layers.values.appendChild(T(W / 2 - 170, spaceY + 86 + i * 18, l, 'ms-t ms-t-val')));
    }

    /* ------------------------------------------------ inspector */
    const DESC = {
      space: () => `Quatre CubeSats 1U identiques, un par plan. Les plans sont écartés de 45°, soit 3 h d’heure locale. ` + (vals['n4-plans'] ? `Attente maximale à Bakel ${val('n4-plans', 'max')}, moyenne ${val('n4-plans', 'mean')}. ` : '') + `Charge utile : la collecte de données héritée de GaindéSat-1A.`,
      control: () => `Le centre de contrôle reçoit les messages, les trie par réseau et les envoie au service de chaque mission. ${source(ctl.src || 'ndarinfo-2024')}.`,
      lycees: () => `Les stations de réception des lycées régionaux (mission LYCÉES) : ${stations.map(p => p.name).join(', ')}.`,
      fleuve: () => `Stations du fleuve, de Saint-Louis à Kédougou. Elles émettent des messages courts vers le satellite qui passe.` + (vals.uplink ? ` Liaison montante à 10° d’élévation : Eb/N0 ${valUp()}.` : ''),
      pikine: () => `Capteurs de niveau des bassins de rétention. ` + (vals['n4-plans-pikine'] ? `Attente maximale à Pikine ${val('n4-plans-pikine', 'max')}, moyenne ${val('n4-plans-pikine', 'mean')}.` : ''),
      air: () => 'Capteurs de particules posés dans les lycées. Leur justesse par forte poussière n’est pas connue : il faut les étalonner contre les stations de référence.',
    };
    const MISSION_OF = { fleuve: 'fleuve', pikine: 'pikine', air: 'air', lycees: 'lycees' };
    function val(key, pick) {
      const r = vals[key]; if (!r) return '—';
      return mark(M.fmtWait(pick === 'max' ? r.maxGapH : r.meanGapH), { mark: 'C', fn: 'GLMission.constellationGaps', args: [r.query], test: 'tests/unit/mission.test.js', domain: 'orbite circulaire, Terre sphérique, J2 seul ; élévation minimale de 10°' });
    }
    function valUp() {
      const u = vals.uplink;
      return mark(M.num(u.r.ebn0, 1) + ' dB', { mark: 'C', fn: 'GLMission.uplinkBudget', args: [u.inputs], test: 'tests/unit/mission.test.js', note: 'Entrées de la fiche (puissance, gains, température de bruit) : hypothèses H.' });
    }
    function pick(id) {
      selected = id;
      hit.forEach((o, k) => o.g.classList.toggle('is-sel', k === id));
      [...quick.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.node === id)));
      const n = nodeBy(id), o = hit.get(id);
      inspector.innerHTML = '';
      inspector.appendChild(h('h4', { text: n.label || (o && o.title) || id }));
      inspector.appendChild(h('p', { html: DESC[id] ? DESC[id]() : '' }));
      if (MISSION_OF[id]) inspector.appendChild(h('p', null, [h('a', { class: 'link', href: root + 'missions.html?m=' + MISSION_OF[id], text: 'Voir la fiche ' + MISSION_OF[id].toUpperCase().replace('LYCEES', 'LYCÉES') })]));
    }
    nodes.forEach(n => quick.appendChild(h('button', { type: 'button', role: 'listitem', class: 'ms-node-btn', 'data-node': n.id, 'data-kind': n.kind, 'aria-pressed': 'false', text: n.label, onclick: () => { pick(n.id); focusNode(n.id); } })));

    /* ------------------------------------------------ zoom and pan (Figma: Ctrl or ⌘ + molette, glisser, + − 0) */
    function apply() {
      world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.k})`);
      fig.dataset.zoom = view.k >= 1.8 ? 'values' : view.k >= 1.25 ? 'detail' : 'overview';
      zoomLabel.textContent = Math.round(view.k * 100) + ' %';
    }
    function setView(v, animate) {
      const from = Object.assign({}, view), to = { k: Math.max(0.8, Math.min(4, v.k)), x: v.x, y: v.y };
      if (!animate || reduced()) { view = to; apply(); return; }
      const t0 = performance.now(), dur = 240;
      const step = now => { if (!alive) return; const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        view = { k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e }; apply(); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
    function zoomAt(f, px, py) { const k = Math.max(0.8, Math.min(4, view.k * f)), r = k / view.k; setView({ k, x: px - (px - view.x) * r, y: py - (py - view.y) * r }, false); }
    function zoomBy(f) { const k = Math.max(0.8, Math.min(4, view.k * f)), r = k / view.k, px = W / 2, py = H / 2; setView({ k, x: px - (px - view.x) * r, y: py - (py - view.y) * r }, true); }
    function focusNode(id) { const o = hit.get(id); if (!o) return; const k = Math.max(view.k, 1.9); setView({ k, x: W / 2 - o.cx * k, y: H / 2 - o.cy * k }, true); }
    const toSvg = e => { const r = s.getBoundingClientRect(), sc = Math.min(r.width / W, r.height / H), ox = (r.width - W * sc) / 2, oy = (r.height - H * sc) / 2; return [(e.clientX - r.left - ox) / sc, (e.clientY - r.top - oy) / sc, sc]; };
    s.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const [x, y] = toSvg(e); zoomAt(Math.exp(-e.deltaY * 0.0025), x, y); }, { passive: false });
    const ptrs = new Map(); let drag = null, pinch = null;
    s.addEventListener('pointerdown', e => {
      ptrs.set(e.pointerId, e);
      if (ptrs.size === 1) { const [x, y] = toSvg(e); drag = { x, y, vx: view.x, vy: view.y, moved: false }; }
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: view.k }; drag = null; }
    });
    s.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, e);
      if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); const [x, y] = toSvg({ clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }); zoomAt(pinch.k * d / pinch.d / view.k, x, y); return; }
      if (!drag) return; const [x, y] = toSvg(e);
      if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) { drag.moved = true; s.setPointerCapture && s.setPointerCapture(e.pointerId); }
      if (drag.moved) { view.x = drag.vx + (x - drag.x); view.y = drag.vy + (y - drag.y); apply(); }
    });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) drag = null; };
    s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key, pan = 60;
      if (k === '+' || k === '=') zoomBy(1.4);
      else if (k === '-') zoomBy(1 / 1.4);
      else if (e.code === 'Digit0' || e.code === 'Numpad0') setView({ x: 0, y: 0, k: 1 }, true);
      else if (k === 'ArrowLeft') setView({ k: view.k, x: view.x + pan, y: view.y });
      else if (k === 'ArrowRight') setView({ k: view.k, x: view.x - pan, y: view.y });
      else if (k === 'ArrowUp') setView({ k: view.k, x: view.x, y: view.y + pan });
      else if (k === 'ArrowDown') setView({ k: view.k, x: view.x, y: view.y - pan });
      else return;
      e.preventDefault();
    });

    apply(); pick('space');
    const t = later(() => { if (!alive) return; computeAll(); drawValues(); if (selected) pick(selected); }, 30);
    return { destroy() { alive = false; clearTimeout(t); fig.remove(); }, _state: () => ({ view: Object.assign({}, view), selected, vals: Object.keys(vals) }), zoom: f => zoomBy(f) };
  }
  S.register('ndox-net', { mount });
})();
