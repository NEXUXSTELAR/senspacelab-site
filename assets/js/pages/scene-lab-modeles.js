/* SenSpaceLab v7 — test bench of the 3D models (lot A, agent A2). Internal page, not linked from the site.
 * Query: ?m=1U|3U|6U|yagi|dish|launcher &explode=0..1 &wings=0..1 &antennas=0..1 &part=<part or section id>
 *        &az=<rad> &el=<rad> &zoom=<factor> &pass=0..1 &minEl=<deg> &stage=0..1 &fairing=0..1 &card=0
 * window.__ml exposes { viewer, model, kind } to the e2e tests.
 */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const stage = $('[data-stage]');
  if (!stage) return;
  const q = new URLSearchParams(location.search);
  const num = (k, d) => (q.has(k) && isFinite(+q.get(k)) ? +q.get(k) : d);
  const fr = (v, d) => v.toLocaleString('fr-FR', { maximumFractionDigits: d === undefined ? 1 : d });
  const isStatic = document.documentElement.classList.contains('static');
  const reduced = () => isStatic || (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced');

  const noGL = () => { $('[data-tag]').textContent = 'WebGL indisponible : modèles non affichés'; };
  if (!window.THREE || !window.GLSatModel || !window.GLCubeSat || !window.WebGLRenderingContext) { noGL(); return; }

  let viewer;
  try { viewer = GLCubeSat.viewer(stage, { env: 'studio', reduced: reduced(), preserve: q.has('shot') }); } catch (e) { noGL(); return; } // one context, no probe canvas
  stage.insertBefore(viewer.canvas, stage.firstChild);
  const state = { kind: null, model: null, selected: null, hot: null };
  window.__ml = state;
  state.viewer = viewer;

  /* ------------------------------------------------------------------ helpers */
  function mark(text, o) { return window.GLMarks && GLMarks.html ? GLMarks.html(text, o) : text; }
  const card = $('[data-card]');
  function hideCard() { card.hidden = true; state.selected = null; if (state.model && state.model.focus) state.model.focus(null); syncToc(); viewer.kick(); }
  $('[data-card-close]').addEventListener('click', hideCard);

  function showPart(id, focusId) {
    const m = state.model; if (!m || !m.parts) return;
    const p = m.parts.find(x => x.id === id); if (!p) return;
    state.selected = id;
    const sec = m.sections.find(s => s.parts.includes(id));
    $('[data-card-sec]').textContent = `${sec.num} · ${sec.title}`;
    $('[data-card-title]').textContent = p.name;
    $('[data-card-desc]').textContent = p.desc;
    const rows = [];
    const H = { mark: 'H', note: 'Ordre de grandeur générique choisi par SenSpaceLab pour cette maquette, pas une mesure d’un satellite réel.' };
    if (p.massG) rows.push(['Masse', mark(`${fr(p.massG, 0)} g`, H)]);
    if (p.powerW !== null && p.powerW !== undefined) rows.push([id === 'radio' ? 'En émission' : 'Consommation', mark(`${fr(p.powerW, 2)} W`, H)]);
    if ((id === 'panels' || id === 'wings') && window.GLMission && GLMission.panelPeakW) {
      const w = id === 'wings';
      const v = GLMission.panelPeakW(m.size, w);
      rows.push([w ? 'Au soleil, ailes ouvertes' : 'Au soleil, sans ailes', mark(`${fr(v, 1)} W`, { mark: 'C', fn: 'GLMission.panelPeakW', args: [m.size, w], test: 'tests/unit/mission.test.js', domain: 'moyenne sur l’orientation, début de vie, cellules à 30 %' })]);
    }
    $('[data-card-data]').innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
    if (q.get('card') !== '0') card.hidden = false;
    m.focus(focusId || id); // a section of the table brings out all its parts
    syncToc();
    viewer.kick();
  }

  /* ------------------------------------------------------------------ table of contents I to V (linked to the parts) */
  const toc = $('[data-toc]');
  function buildToc() {
    const m = state.model;
    toc.innerHTML = '';
    if (!m || !m.sections) return;
    m.sections.forEach(s => {
      if (!s.parts.length) return;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.section = s.id; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `<span class="n">${s.num}</span><span>${s.title}</span><span class="sub">${s.parts.map(id => m.parts.find(p => p.id === id).name).join(', ')}</span>`;
      b.addEventListener('mouseenter', () => hover(s.id));
      b.addEventListener('mouseleave', () => hover(null));
      b.addEventListener('focus', () => hover(s.id));
      b.addEventListener('blur', () => hover(null));
      b.addEventListener('click', () => {
        const cur = state.selected && m.sections.find(x => x.parts.includes(state.selected));
        if (cur && cur.id === s.id) hideCard(); else showPart(s.parts[0], s.id);
      });
      li.appendChild(b); toc.appendChild(li);
    });
  }
  function syncToc() {
    const m = state.model; if (!m || !m.sections) return;
    const selSec = state.selected && m.sections.find(s => s.parts.includes(state.selected));
    $$('button', toc).forEach(b => {
      b.setAttribute('aria-pressed', selSec && selSec.id === b.dataset.section ? 'true' : 'false');
      b.classList.toggle('is-hot', state.hot === b.dataset.section);
    });
    $$('.ml-dot').forEach(d => d.classList.toggle('is-hot', state.hot === d.dataset.section || (selSec && selSec.id === d.dataset.section)));
  }
  function hover(sectionId) {
    state.hot = sectionId;
    if (state.model && state.model.highlight && !state.selected) state.model.highlight(sectionId);
    syncToc(); viewer.kick();
  }

  /* ------------------------------------------------------------------ hotspots (one numbered point per section) */
  const dotsLayer = $('[data-dots]');
  const REP = { structure: 'frame', energie: 'panels', bord: 'obc', 'radio-antennes': 'antennas', 'charge-utile': 'camera' };
  let dots = [];
  function buildDots() {
    dotsLayer.innerHTML = ''; dots = [];
    const m = state.model; if (!m || !m.sections) return;
    m.sections.forEach(s => {
      if (!s.parts.length) return;
      const d = document.createElement('button');
      d.type = 'button'; d.className = 'ml-dot'; d.dataset.section = s.id; d.textContent = s.num;
      d.setAttribute('aria-label', `${s.num}, ${s.title}`);
      d.addEventListener('mouseenter', () => hover(s.id)); d.addEventListener('mouseleave', () => hover(null));
      d.addEventListener('click', () => showPart(s.parts[0], s.id));
      dotsLayer.appendChild(d); dots.push({ el: d, part: REP[s.id] || s.parts[0] });
    });
  }
  const tmp = new THREE.Vector3();
  function placeDots() {
    const m = state.model; if (!m || !m.anchor) return;
    dots.forEach(d => {
      const a = m.anchor(d.part, tmp, viewer.camera.position); if (!a) return;
      const p = viewer.project(a);
      d.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      d.el.style.opacity = p.behind ? 0 : 1;
    });
  }
  viewer.on('frame', () => { placeDots(); });

  /* ------------------------------------------------------------------ picking */
  viewer.canvas.addEventListener('pointermove', e => {
    if (e.buttons || !state.model || !state.model.pick) return;
    const hit = state.model.pick(viewer.raycast(e.clientX, e.clientY));
    viewer.canvas.style.cursor = hit ? 'pointer' : 'grab';
    const sec = hit && hit.section;
    if (sec !== state.hot) hover(sec || null);
  });
  viewer.canvas.addEventListener('pointerleave', () => { if (state.hot) hover(null); });
  viewer.canvas.addEventListener('click', e => {
    if (viewer.lastDragMoved || !state.model || !state.model.pick) return;
    const hit = state.model.pick(viewer.raycast(e.clientX, e.clientY));
    if (hit && hit.kind === 'part') showPart(hit.id); else if (state.selected) hideCard();
  });

  /* ------------------------------------------------------------------ ranges */
  const ranges = {};
  $$('[data-range]').forEach(r => {
    ranges[r.dataset.range] = r;
    r.addEventListener('input', () => onRange(r.dataset.range, +r.value / (r.dataset.range === 'minEl' ? 1 : 100), true));
  });
  function setOut(k, v) {
    const o = $(`[data-out="${k}"]`); const r = ranges[k];
    if (r) r.style.setProperty('--p', ((+r.value - +r.min) / (+r.max - +r.min) * 100) + '%');
    if (!o) return;
    o.textContent = k === 'minEl' ? `${fr(v, 0)}°` : `${fr(Math.round(v * 100), 0)} %`;
  }
  function onRange(k, v, user) {
    setOut(k, v);
    const m = state.model; if (!m) return;
    if (k === 'explode') { m.setExplode(v); if (user) viewer.frame(predictBox(), { pad: padOf(v) }); }
    if (k === 'wings') m.setWings(v);
    if (k === 'antennas') m.setAntennas(v);
    if (k === 'pass' && m.setPass) m.setPass(v);
    if (k === 'minEl' && m.setMinElevation) m.setMinElevation(v);
    if (k === 'stage' && m.setStage) m.setStage(v);
    if (k === 'fairing' && m.setFairing) m.setFairing(v);
    viewer.kick();
  }
  function setRange(k, v) { const r = ranges[k]; if (!r) return; r.value = Math.round(k === 'minEl' ? v : v * 100); setOut(k, v); }
  // camera box of the model once its springs have settled (used to frame before the motion ends)
  function padOf(ex) { const m = state.model, p = (m && m.view && m.view.pad) || 1.02; const w = m && m.state && m.state.wings > 0.5 && state.kind !== '1U'; return (ex > 0.3 ? p * 0.8 : p) * (w && ex <= 0.3 ? 0.74 : 1); }
  function frameOpt() { return q.get('frame') === 'station' ? { core: true, stationOnly: true } : { core: true }; }
  function predictBox() {
    const m = state.model;
    if (!m.bounds) return null;
    return m.bounds(null, true, frameOpt());
  }

  /* ------------------------------------------------------------------ models */
  const SAT = ['1U', '3U', '6U'];
  function load(kind) {
    if (state.model) { viewer.remove(state.model); state.model.dispose(); state.model = null; }
    card.hidden = true; state.selected = null; state.hot = null;
    state.kind = kind;
    $$('[data-model]').forEach(b => b.setAttribute('aria-pressed', b.dataset.model === kind ? 'true' : 'false'));
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== (SAT.includes(kind) ? 'sat' : kind === 'launcher' ? 'launcher' : 'ground'); });
    const red = reduced();
    let m, tag, scale;
    if (SAT.includes(kind)) {
      viewer.setEnv('studio', 0x0A0D14);
      const wingsDefault = kind === '1U' ? 0 : 1;
      const ex = num('explode', 0), wi = GLSatModel.hasWings(kind) ? num('wings', wingsDefault) : 0, an = num('antennas', 1);
      m = GLSatModel.create(THREE, { size: kind, explode: ex, wings: wi, antennas: an, reduced: red });
      setRange('explode', ex); setRange('wings', wi); setRange('antennas', an);
      $('[data-wings-field]').hidden = !GLSatModel.hasWings(kind);
      tag = 'Maquette générique'; scale = `CubeSat ${m.dims.label}`;
    } else if (kind === 'yagi' || kind === 'dish') {
      viewer.setEnv('dusk', 0x0A0D14);
      if (!window.GLGroundModel) return;
      m = GLGroundModel.create(THREE, { kind, minElDeg: num('minEl', 10), reduced: red, sky: true });
      setRange('pass', num('pass', 0.35)); setRange('minEl', num('minEl', 10));
      m.setPass(num('pass', 0.35), { instant: true });
      tag = kind === 'yagi' ? 'Station générique : antennes Yagi croisées sur rotateur' : 'Station générique : parabole';
      scale = m.label || '';
    } else {
      viewer.setEnv('space', 0x0A0D14);
      if (!window.GLLauncherModel) return;
      m = GLLauncherModel.create(THREE, { reduced: red, stage: num('stage', 0), fairing: num('fairing', 0) });
      setRange('stage', num('stage', 0)); setRange('fairing', num('fairing', 0));
      tag = 'Lanceur générique'; scale = m.label || '';
    }
    state.model = m;
    viewer.add(m);
    $('[data-tag]').textContent = tag;
    $('[data-scale]').textContent = scale;
    buildToc(); buildDots();
    const view = m.view || {};
    viewer.frame(m.bounds ? m.bounds(null, true, frameOpt()) : null, { instant: true, az: num('az', view.az ?? 0.7), el: num('el', view.el ?? 0.34), pad: padOf(state.kind && m.state ? m.state.explode : 0), offset: view.offset });
    if (q.has('zoom')) viewer.orbit({ dist: viewer.view.dist / num('zoom', 1), instant: true });
    if (q.get('part') && m.parts) {
      const id = q.get('part'), s = m.sections.find(x => x.id === id || x.num === id);
      showPart(s ? s.parts[0] : id, s ? s.id : id);
    }
    viewer.kick();
  }
  $$('[data-model]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.model === state.kind) return;
    ['explode', 'wings', 'antennas', 'part', 'az', 'el', 'zoom'].forEach(k => q.delete(k));
    load(b.dataset.model);
  }));
  if (window.GLMotion && GLMotion.onChange) GLMotion.onChange(r => viewer.setReduced(r || isStatic));

  load(['1U', '3U', '6U', 'yagi', 'dish', 'launcher'].includes(q.get('m')) ? q.get('m') : '1U');
})();
