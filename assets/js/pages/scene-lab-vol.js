/* SenSpaceLab v7 — scene-lab-vol.js: test bench of « Faire voler », chronologie, console, Journal de bord, revue,
 * variants and sweep (agent F3). Internal page, not linked. Loaded FIRST on the page, before the studio modules.
 * When the Atelier shell of F1 is on the page (window.GLStudio with start), atelier.html is the real test and this bench
 * stays out of the way. Otherwise it poses a registry stand-in (GLStudio.registerPanel / registerAction), builds the
 * mission file with F1's GLStudioModel and GLStudioTemplates when they are loaded (GLMission preset otherwise), and
 * gives the panels a ctx that follows docs/v7/contrats-vague2.md « Atelier » to the letter.
 * Address: ?t=fleuve|gaal|lycees|gaindesat-1a &mode=guide|ingenieur &play=1 &panel=console|journal &speed=86400
 */
(function () {
  'use strict';
  if (window.GLStudio && typeof window.GLStudio.start === 'function') return; // the real shell is there
  const panels = new Map(), actions = new Map();
  window.GLStudio = {
    bench: true, panels, actions,
    registerPanel(id, def) { panels.set(id, Object.assign({ id, label: id, order: 50 }, def)); },
    registerAction(id, def) { actions.set(id, Object.assign({ id }, def)); },
    registerView() {},
  };
  const qs = new URLSearchParams(location.search);
  const clone = o => JSON.parse(JSON.stringify(o));
  const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
  function setP(o, p, v) { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
  const TEMPLATES = ['fleuve', 'gaal', 'lycees', 'pikine', 'gaindesat-1a'];

  function makeDoc(tpl) {
    const env = { GL_MISSIONS: window.GL_MISSIONS, GLMission: window.GLMission, GLStudioModel: window.GLStudioModel };
    let doc = null;
    if (window.GLStudioTemplates && window.GLStudioModel) { try { doc = window.GLStudioTemplates.build(tpl, env, { now: Date.UTC(2026, 11, 4) }); } catch (e) { doc = null; } }
    if (!doc) {
      const M = window.GLMission, p = M.fromPreset(tpl) || M.defaults();
      doc = { schema: 'senspacelab.mission/2', id: 'banc-' + tpl, name: p.name, kind: 'imagined', label: 'Projet imaginé', need: { text: p.goal || '' }, requirements: [],
        variants: { A: p }, active: 'A', sim: { seed: 42, days: 3, faults: [] } };
    }
    // a second variant, 100 km higher, for « Comparer »
    if (!doc.variants.B) { doc.variants.B = clone(doc.variants.A); setP(doc.variants.B, 'orbit.hKm', (getP(doc.variants.A, 'orbit.hKm') || 500) + 100); }
    return doc;
  }

  function start() {
    const $ = s => document.querySelector(s);
    const logEl = $('[data-log]');
    const log = t => { const li = document.createElement('li'); li.textContent = t; logEl.prepend(li); while (logEl.children.length > 20) logEl.lastChild.remove(); };
    let tpl = TEMPLATES.includes(qs.get('t')) ? qs.get('t') : 'fleuve';
    let doc = makeDoc(tpl), vk = 'A', mode = qs.get('mode') === 'guide' ? 'guide' : 'ingenieur', undo = [], evaluation = null;
    const listeners = {};
    const emit = (e, x) => (listeners[e] || []).slice().forEach(fn => { try { fn(x); } catch (err) { setTimeout(() => { throw err; }); } });
    function evaluate() {
      try {
        if (window.GLStudioModel && window.GLStudioModel.evaluate) evaluation = window.GLStudioModel.evaluate(doc, vk, { GLMission: window.GLMission, GLReq: window.GLReq, tles: window.GL_TLES });
        else { const e = window.GLMission.evaluate(doc.variants[vk], window.GL_TLES); evaluation = { checks: e.checks.map(c => ({ id: c.id, label: c.title, status: c.status, value: null, margin: null })), metrics: window.GLReq ? window.GLReq.metricsFrom({ evaluation: e }) : {}, mission: e }; }
      } catch (e) { evaluation = null; log('évaluation impossible : ' + e.message); }
      return evaluation;
    }
    const state = () => ({ doc, variant: vk, evaluation, mode, sim: ctx.sim });
    const ctx = {
      doc: () => doc,
      variant: () => vk,
      v: () => doc.variants[vk],
      set(path, value, label) {
        if (window.GLStudioModel && window.GLStudioModel.paramKey) {
          const key = window.GLStudioModel.paramKey(path);
          if (key) { try { value = window.GLStudioModel.check(key, value); } catch (e) { log('refusé : ' + e.message); return false; } }
        }
        const full = 'variants.' + vk + '.' + path;
        let next;
        if (window.GLStudioModel && window.GLStudioModel.change) { try { next = window.GLStudioModel.change(doc, vk, path, value).doc; } catch (e) { next = null; } }
        if (!next) { next = clone(doc); setP(next, full, value); }
        undo.push(doc); doc = next; evaluate();
        log((label || path) + ' → ' + JSON.stringify(value));
        emit('change', state()); renderState();
        return true;
      },
      evaluate: () => evaluation,
      on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); return () => ctx.off(evt, fn); },
      off(evt, fn) { listeners[evt] = (listeners[evt] || []).filter(f => f !== fn); },
      emit: (evt, x) => { emit(evt, x); if (evt === 'sim') { drawMap(); renderState(); } },
      select: path => log('sélection : ' + path),
      sim: null,
      mode: () => mode,
    };
    window.__benchCtx = ctx;
    evaluate();

    // toolbar
    const sel = $('[data-tpl]');
    sel.innerHTML = TEMPLATES.map(t => '<option value="' + t + '"' + (t === tpl ? ' selected' : '') + '>' + t + '</option>').join('');
    sel.addEventListener('change', () => { const u = new URL(location.href); u.searchParams.set('t', sel.value); location.href = u.toString(); });
    function paintVariants() {
      $('[data-variants]').innerHTML = Object.keys(doc.variants).map(k => '<button type="button" data-v="' + k + '" aria-pressed="' + (k === vk) + '">Variante ' + k + '</button>').join('');
    }
    $('[data-variants]').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b || b.dataset.v === vk) return; vk = b.dataset.v; evaluate(); paintVariants(); emit('variant', vk); emit('change', state()); log('variante ' + vk); });
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
      mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); emit('mode', mode); log('mode ' + mode);
    }));
    $('[data-undo]').addEventListener('click', () => { if (!undo.length) return; doc = undo.pop(); evaluate(); emit('change', state()); log('annulé'); renderState(); });
    const run = id => { const a = actions.get(id); if (a) a.run(ctx); };
    document.querySelectorAll('[data-action]').forEach(b => b.addEventListener('click', () => run(b.dataset.action)));
    if (window.GLCommands) {
      for (const [id, a] of actions) if (a.key) { try { window.GLCommands.register({ id: 'banc.' + id, title: a.label, group: 'Actions', shortcut: a.key, run: () => run(id) }); } catch (e) { log('raccourci refusé : ' + a.key); } }
    }
    paintVariants();

    // panels
    const insts = {};
    document.querySelectorAll('[data-panel-host]').forEach(host => {
      const def = panels.get(host.dataset.panelHost);
      if (!def) { host.innerHTML = '<p class="sp-empty">Panneau non enregistré.</p>'; return; }
      insts[def.id] = def.mount(host, ctx);
      if (insts[def.id] && insts[def.id].update) insts[def.id].update(state());
    });
    function showTab(id) {
      document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === id)));
      document.querySelectorAll('.lv-pane').forEach(p => { p.hidden = p.dataset.panelHost !== id; });
      if (insts[id] && insts[id].update) insts[id].update(state());
    }
    document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
    if (qs.get('panel') === 'journal') showTab('journal');

    // the map (2D, equirectangular) and the state
    const canvas = $('[data-map]');
    function drawMap() {
      const sim = ctx.sim, r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!r.width) return;
      if (canvas.width !== Math.round(r.width * dpr)) { canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); }
      const g = canvas.getContext('2d'), W = r.width, H = r.height; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cs = getComputedStyle(canvas.parentNode), col = n => cs.getPropertyValue(n).trim();
      g.fillStyle = col('--night') || '#0A0D14'; g.fillRect(0, 0, W, H);
      // the whole Earth, equirectangular, latitudes ±80°
      const lon0 = -180, lon1 = 180, lat0 = -80, lat1 = 80;
      const X = lon => (lon - lon0) / (lon1 - lon0) * W, Y = lat => (lat1 - lat) / (lat1 - lat0) * H;
      g.strokeStyle = col('--night-line') || '#2A3446'; g.lineWidth = 1;
      for (let lo = -150; lo <= 150; lo += 30) { g.beginPath(); g.moveTo(X(lo), 0); g.lineTo(X(lo), H); g.stroke(); }
      for (let la = -60; la <= 60; la += 30) { g.beginPath(); g.moveTo(0, Y(la)); g.lineTo(W, Y(la)); g.stroke(); }
      g.strokeStyle = col('--n-text-2') || '#A7ADB8'; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke(); g.globalAlpha = 1;
      const names = sim ? sim.names() : {}, eng = sim && sim.engine;
      const stations = eng ? eng.config.stations : [];
      if (!sim || !sim.frame) { renderCap('Calcul…'); return; }
      const f = sim.frame, ch = sim.channels();
      // the computed track, faint, then the last 100 minutes
      g.fillStyle = col('--n-text-2') || '#A7ADB8'; g.globalAlpha = 0.35;
      for (let k = 0; k < ch.n; k += 2) g.fillRect(X(ch.lon[k]) - 0.5, Y(ch.lat[k]) - 0.5, 1, 1);
      g.globalAlpha = 1;
      // Senegal (a frame around the country, 12-17° N, 11-18° W)
      g.strokeStyle = col('--n-text-2') || '#A7ADB8'; g.strokeRect(X(-17.6), Y(16.7), X(-11.3) - X(-17.6), Y(12.3) - Y(16.7));
      const k1 = f.k, k0 = Math.max(0, k1 - 100);
      for (let k = k0 + 1; k <= k1; k++) {
        const a = ch.lon[k - 1], b = ch.lon[k];
        if (Math.abs(a - b) > 180) continue;
        g.strokeStyle = ch.sunlit[k] ? (col('--n-text') || '#ECEAE4') : (col('--n-text-2') || '#A7ADB8');
        g.globalAlpha = 0.25 + 0.75 * (k - k0) / (k1 - k0 + 1); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(X(a), Y(ch.lat[k - 1])); g.lineTo(X(b), Y(ch.lat[k])); g.stroke();
      }
      g.globalAlpha = 1;
      for (const s of stations) {
        const up = f.stations.includes(s.id);
        g.fillStyle = up ? (col('--n-real') || '#6FD3E8') : (col('--n-text-2') || '#A7ADB8');
        g.beginPath(); g.arc(X(s.lon), Y(s.lat), 3, 0, Math.PI * 2); g.fill();
        if (up) { g.strokeStyle = col('--n-real') || '#6FD3E8'; g.beginPath(); g.moveTo(X(s.lon), Y(s.lat)); g.lineTo(X(f.lon), Y(f.lat)); g.stroke(); }
      }
      g.fillStyle = col('--n-mine') || '#F4917A'; g.beginPath(); g.arc(X(f.lon), Y(f.lat), 5, 0, Math.PI * 2); g.fill();
      renderCap(sim.fmtDate(f.t) + ' UTC (simulé) · ' + sim.phaseLabel + (f.contacts.length ? ' · contact ' + f.contacts.join(', ') : ''));
    }
    const cap = $('[data-map-cap]');
    let lastCap = '';
    function renderCap(t) { if (t !== lastCap) { cap.textContent = t; lastCap = t; } }
    let lastState = 0;
    let stateTimer = 0;
    function renderState() {
      const now = performance.now();
      clearTimeout(stateTimer); stateTimer = setTimeout(renderState, 200);
      if (now - lastState < 150) return; lastState = now; clearTimeout(stateTimer);
      const sim = ctx.sim, f = sim && sim.frame, ev = evaluation, F = window.GLStudioFlight;
      const rows = [['Gabarit', doc.name], ['Variante', vk + ' · ' + F.fr(getP(doc.variants[vk], 'orbit.hKm'), 0) + ' km'], ['Verdict statique', ev && ev.verdictLabel ? ev.verdictLabel : '–']];
      if (sim) rows.push(['Phase', sim.phaseLabel], ['Calcul', sim.computing ? Math.round(sim.progress * 100) + ' %' : 'fini' + (sim.perf.msPerDay ? ', ' + F.fr(sim.perf.msPerDay, 0) + ' ms par jour de vol' : '')], ['Graine', String(sim.seed)], ['Pannes', String(sim.faults.length)]);
      if (f) rows.push(['État de charge', F.fr(f.socPct, 1) + ' %'], ['Données à bord', F.fr(f.dataMB * 1000, 2) + ' ko'], ['Température (H)', f.tempC == null ? '–' : F.fr(f.tempC, 1) + ' °C'], ['Position', F.fr(f.lat, 1) + '°, ' + F.fr(f.lon, 1) + '°']);
      $('[data-state]').innerHTML = rows.map(r => '<dt>' + r[0] + '</dt><dd>' + String(r[1]).replace(/[&<>]/g, '') + '</dd>').join('');
    }
    const sim = window.GLStudioFlight.of(ctx);
    sim.on(() => { drawMap(); renderState(); });
    window.addEventListener('resize', () => { drawMap(); Object.values(insts).forEach(i => i && i.resize && i.resize()); });
    if (qs.get('speed')) sim.setSpeed(+qs.get('speed'));
    if (qs.get('play') === '1') sim.play();
    drawMap(); renderState();
    document.documentElement.dataset.benchReady = '1';
    log('banc prêt : ' + doc.name + ' (' + (window.GLStudioTemplates ? 'GLStudioTemplates' : 'GLMission.fromPreset') + ')');
  }
  document.addEventListener('DOMContentLoaded', start);
})();
