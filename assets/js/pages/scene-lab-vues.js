/* SenSpaceLab v7 — scene-lab-vues.js : test bench of the four Atelier views (agent F2). Internal page, not linked.
 * Address: scene-lab-vues.html?vue=plan|3d|carte|liaison&t=gaindesat-1a|fleuve|ndox|langue&size=1U|3U|6U&wings=0|1
 *          &cadrage=satellite|orbite (3D) &explode=1 &h=500 &sim=1 &coque=1
 * The views receive a ctx that follows docs/v7/contrats-vague2.md « Atelier » to the letter. When the F1 shell exists
 * (window.GLStudio with start/registerView), atelier.html is the real test; this bench keeps a stand-in ctx so that
 * the views can be checked alone. ?coque=1 builds the mission file with F1's GLStudioModel when it can be loaded.
 * Loaded FIRST on the page (before the views): it waits for DOMContentLoaded to mount.
 */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  const VIEWS = [['plan', 'Plan'], ['3d', '3D'], ['carte', 'Carte'], ['liaison', 'Liaison']];
  const clone = o => JSON.parse(JSON.stringify(o));
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  function setP(o, p, v) { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }

  /** A senspacelab.mission/2 file (R5 §4 shape) built from a GLMission preset. */
  function makeDoc(tpl) {
    const M = window.GLMission, p = M.fromPreset(tpl) || M.defaults();
    const kind = tpl === 'gaindesat-1a' ? 'reconstruction' : 'imagined';
    const A = {
      payload: Object.assign({}, p.payload),
      orbit: { hKm: p.orbit.hKm, sso: !!p.orbit.sso, incDeg: p.orbit.sso ? +M.ssoInclination(p.orbit.hKm).toFixed(2) : p.orbit.incDeg, ltanH: 10.5 },
      platform: { size: p.size, wings: !!p.wings, platformW: p.platformW, battery: { capacityWh: 20 } },
      comm: { down: { fMHz: 401.8, eirpW: p.radio.eirpW, rb: p.radio.rb, txW: p.radio.txW } },
      ground: { stations: p.ground.stations.map(id => ({ id })), ant: p.ground.ant, env: p.ground.env },
      launch: { vehicle: '', dateISO: '2027-03-21T00:00:00Z' }, ops: { monthsWanted: p.monthsWanted, latencyH: p.latencyH || 0 },
    };
    return {
      schema: 'senspacelab.mission/2', id: 'banc-' + tpl, name: p.name, kind, label: kind === 'reconstruction' ? 'Reconstitution à partir d’informations publiques' : 'Projet imaginé',
      created: '2026-12-04', updated: '2026-12-04', need: { text: p.goal || '' }, requirements: [],
      variants: { A, B: clone(A) }, active: 'A', sim: { seed: 42, days: 3 }, notes: [], decisions: [], provenance: {},
    };
  }

  function start() {
    const $ = s => document.querySelector(s);
    const host = $('[data-host]'), logEl = $('[data-log]');
    const log = t => { const li = document.createElement('li'); li.textContent = t; logEl.prepend(li); while (logEl.children.length > 30) logEl.lastChild.remove(); };
    let tpl = qs.get('t') || 'fleuve';
    const listeners = {};
    const emit = (e, x) => (listeners[e] || []).slice().forEach(fn => { try { fn(x); } catch (err) { setTimeout(() => { throw err; }); } });
    let doc = null, variantKey = 'A', mode = 'ingenieur', undo = [], lastSet = { path: '', t: 0 };
    const M = () => window.GLMission;
    function evaluate() {
      const v = doc.variants[variantKey], ev = M().evaluate(window.GLStudioViews.kit.design(v), null, { days: 2 });
      const checks = ev.checks.map(c => ({ id: c.id, label: c.title, status: c.status, value: c.text, margin: null }));
      return { checks, metrics: { periodMin: ev.periodMin, shadowMin: ev.shadowMin, peakW: ev.peakW, loadW: ev.loadW }, mission: ev };
    }
    const state = () => ({ doc, variant: variantKey, evaluation: evaluate(), mode, sim: ctx.sim });
    const ctx = {
      doc: () => doc,
      variant: () => variantKey,
      v: () => doc.variants[variantKey],
      set(path, value, label) {
        const full = 'variants.' + variantKey + '.' + path, before = getP(doc, full);
        const next = clone(doc); setP(next, full, value); next.updated = new Date().toISOString();
        const now = Date.now();
        if (!(lastSet.path === full && now - lastSet.t < 400)) undo.push(doc);
        lastSet = { path: full, t: now };
        doc = next;
        log('set ' + path + ' = ' + JSON.stringify(value) + (label ? ' (' + label + ')' : ''));
        syncInspector(); emit('change', state()); mounted && mounted.update(state());
        return { before, after: value };
      },
      evaluate,
      on(e, fn) { (listeners[e] = listeners[e] || []).push(fn); },
      off(e, fn) { listeners[e] = (listeners[e] || []).filter(f => f !== fn); },
      select(path) { $('[data-selected]').textContent = path; log('select ' + path); emit('select', path); },
      sim: null,
      mode: () => mode,
    };
    window.__ctx = ctx;

    // views
    const seg = $('[data-viewseg]');
    const defs = () => VIEWS.filter(([id]) => window.GLStudioViews && GLStudioViews[id] && GLStudioViews[id].mount);
    let current = null, mounted = null;
    function show(id) {
      if (mounted) { try { mounted.destroy(); } catch (e) { setTimeout(() => { throw e; }); } mounted = null; }
      host.textContent = '';
      current = id;
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vue === id)));
      host.setAttribute('aria-label', 'Vue ' + (VIEWS.find(v => v[0] === id) || [id, id])[1]);
      host.classList.toggle('is-scene', id === '3d');
      const def = GLStudioViews[id];
      if (!def) { host.textContent = 'Vue non chargée.'; return; }
      const el = document.createElement('div'); el.className = 'lv-view'; el.style.cssText = 'position:absolute;inset:0';
      host.appendChild(el);
      mounted = def.mount(el, ctx);
      mounted.update(state());
      window.__view = mounted;
      const u = new URL(location.href); u.searchParams.set('vue', id); history.replaceState(null, '', u);
    }
    defs().forEach(([id, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.vue = id; b.textContent = (GLStudioViews[id].label || label); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => show(id)); seg.appendChild(b);
    });

    // fake inspector
    function syncInspector() {
      const v = doc.variants[variantKey];
      document.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === v.platform.size)));
      $('[data-wings]').checked = !!v.platform.wings;
      $('[data-h]').value = v.orbit.hKm; $('[data-hout]').textContent = v.orbit.hKm + ' km';
      document.querySelectorAll('[data-tpl]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tpl === tpl)));
    }
    document.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => ctx.set('platform.size', b.dataset.size, 'Taille ' + b.dataset.size)));
    $('[data-wings]').addEventListener('change', e => ctx.set('platform.wings', e.target.checked, e.target.checked ? 'Ailes déployables' : 'Sans ailes'));
    $('[data-h]').addEventListener('input', e => ctx.set('orbit.hKm', +e.target.value, 'Altitude'));
    $('[data-undo]').addEventListener('click', () => { if (!undo.length) return; doc = undo.pop(); lastSet = { path: '', t: 0 }; syncInspector(); emit('change', state()); mounted && mounted.update(state()); log('undo'); });
    document.querySelectorAll('[data-tpl]').forEach(b => b.addEventListener('click', () => { tpl = b.dataset.tpl; load(); }));

    // fake simulation (F3 stand-in): t in ms since 1970, 600 s of mission per second
    let simRaf = 0;
    function simOn(on) {
      cancelAnimationFrame(simRaf);
      $('[data-sim]').setAttribute('aria-pressed', String(on));
      if (!on) { ctx.sim = null; emit('sim', null); mounted && mounted.update(state()); return; }
      const t0 = Date.parse(doc.variants[variantKey].launch.dateISO) + 6 * 3600e3;
      const sim = ctx.sim = { running: true, t: t0, frame: 0, scale: 600, play() { sim.running = true; }, pause() { sim.running = false; }, seek(t) { sim.t = t; emit('sim', { t: sim.t, frame: sim.frame }); } };
      let last = performance.now();
      const step = now => {
        if (ctx.sim !== sim) return;
        if (sim.running) { sim.t += (now - last) * sim.scale; sim.frame++; emit('sim', { t: sim.t, frame: sim.frame }); }
        last = now; simRaf = requestAnimationFrame(step);
      };
      simRaf = requestAnimationFrame(step);
      mounted && mounted.update(state());
    }
    $('[data-sim]').addEventListener('click', () => simOn(!ctx.sim));

    function load() {
      doc = makeDoc(tpl);
      const v = doc.variants.A;
      if (qs.get('size')) v.platform.size = qs.get('size');
      if (qs.get('wings')) v.platform.wings = qs.get('wings') === '1';
      if (qs.get('h')) v.orbit.hKm = +qs.get('h');
      undo = [];
      syncInspector();
      emit('change', state());
      if (mounted) mounted.update(state());
    }
    function boot() {
      load();
      const want = qs.get('vue') || 'plan';
      show(defs().some(d => d[0] === want) ? want : (defs()[0] || ['plan'])[0]);
      if (qs.get('sim') === '1') simOn(true);
      document.documentElement.dataset.benchReady = '1';
    }
    if (qs.get('coque') === '1') {
      // build the file with F1's model when it exists (no error when it does not: the stand-in file is used)
      const s = document.createElement('script');
      s.src = window.GLStudioViews.kit.ASSETS + 'js/studio/model.js';
      s.onload = () => {
        const real = makeDoc;
        if (window.GLStudioModel && GLStudioModel.create) {
          makeDoc = t => { try { const d = GLStudioModel.normalize(GLStudioModel.create(t === 'gaindesat-1a' ? 'reconstruction' : 'imagined', t)); return d && d.variants && d.variants.A ? d : real(t); } catch (e) { return real(t); } };
          log('dossier construit par GLStudioModel (F1)');
        }
        boot();
      };
      s.onerror = boot;
      document.head.appendChild(s);
    } else boot();
  }
  // makeDoc may be swapped by ?coque=1
  // eslint-disable-next-line no-func-assign
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
