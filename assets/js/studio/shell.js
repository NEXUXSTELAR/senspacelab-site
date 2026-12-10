/* SenSpaceLab v7 — the shell of the Atelier de mission (window.GLStudio). Lot F1.
 * Contract: docs/v7/contrats-vague2.md « Atelier » (registerView / registerPanel / registerAction and the ctx given to
 * every view, panel and action), docs/v7/contrats.md §6 (storage, address) and §11 (GLStudioModel). Plan §5.2.
 *
 *   GLStudio.registerView(id, { label, key, order, mount(el, ctx) -> { update(state), resize?(), destroy() } })
 *   GLStudio.registerPanel(id, { label, order, mount(el, ctx) -> { update(state), destroy() } })     // F1 gives 'verifs'
 *   GLStudio.registerAction(id, { label, key?, run(ctx) })
 *   GLStudio.start()                     called by js/pages/atelier.js
 *   ctx = { doc(), variant(), v(), set(path, value, label), evaluate(), on(evt, fn), off(evt, fn), emit(evt, data),
 *           select(path), sim (posed by F3, null otherwise), mode() }
 *   events: 'change' (state) · 'variant' · 'mode' ('guide'|'ingenieur') · 'select' (path) · 'sim' (frame) · 'doc' (doc opened)
 *   state = { doc, variant, evaluation, mode, sim }
 * The shell skips what is missing: a view that is not registered is not offered, an absent action greys its button.
 * It is the only writer of senspacelab.open.v1 (GLOpenMission.set) and of senspacelab.studio.v2, and it empties the inbox.
 */
(function (root) {
  'use strict';
  const S = () => root.GLStudioModel, T = () => root.GLStudioTemplates;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const views = new Map(), panels = new Map(), actions = new Map(), listeners = {};
  const VIEW_ORDER = ['plan', '3d', 'carte', 'liaison'];
  const PREF = 'senspacelab.atelier.prefs';   // sessionStorage: view, panel, mode of this tab
  let started = false, app = null;
  let store = null, doc = null, vk = 'A', hist = null, evaluation = null, prevEval = null, lastChange = null, mode = 'ingenieur';
  let firstComputed = 0;   // time of the first full evaluation of the page (also prepares the code of the engines)
  let ephemeral = false, embed = false, params = {};
  let viewId = null, viewInst = null, panelId = 'verifs', panelInsts = new Map(), selection = { module: null, path: null };
  let saveTimer = 0, renderTimer = 0;

  /* ------------------------------------------------------------ ctx */
  const ctx = {
    doc: () => doc,
    variant: () => vk,
    v: () => (doc ? doc.variants[vk] : null),
    set: (path, value, label) => set(path, value, label),
    setDoc: (path, value, label) => setDoc(path, value, label),
    evaluate: () => evaluation,
    on(evt, fn) { (listeners[evt] = listeners[evt] || new Set()).add(fn); return () => ctx.off(evt, fn); },
    off(evt, fn) { if (listeners[evt]) listeners[evt].delete(fn); },
    emit: (evt, data) => emit(evt, data),
    select: path => select(path),
    sim: null,
    mode: () => mode,
  };
  function emit(evt, data) {
    if (evt === 'sim') { paintClock(data); paintFly(); }
    (listeners[evt] || []).forEach(fn => { try { fn(data); } catch (e) { setTimeout(() => { throw e; }); } });
  }
  const state = () => ({ doc, variant: vk, evaluation, mode, sim: ctx.sim });

  /* ------------------------------------------------------------ registries */
  function registerView(id, def) { views.set(id, Object.assign({ id, label: id, order: VIEW_ORDER.indexOf(id) < 0 ? 9 : VIEW_ORDER.indexOf(id) }, def)); if (started) { paintViewTabs(); if (!viewId || viewId === 'apercu') showView(pickView()); } }
  function registerPanel(id, def) { panels.set(id, Object.assign({ id, label: id, order: 50 }, def)); if (started) paintPanelTabs(); }
  function registerAction(id, def) {
    actions.set(id, Object.assign({ id }, def));
    if (root.GLCommands && def.key) {
      try { root.GLCommands.register({ id: 'atelier.' + id, title: def.label, group: 'Actions', shortcut: def.key, when: () => !!doc, run: () => runAction(id) }); } catch (e) { /* reserved key */ }
    }
    if (started) paintToolbar();
  }
  function runAction(id) { const a = actions.get(id); if (a && doc) { try { a.run(ctx); } catch (e) { toast({ title: 'Action impossible', body: e.message, state: 'error' }); } } }

  /* ------------------------------------------------------------ storage (senspacelab.studio.v2) */
  const readJSON = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  function loadStore() {
    let s = readJSON(S().KEY);
    if (!s || typeof s !== 'object' || typeof s.docs !== 'object' || !s.docs) s = { v: 2, current: null, docs: {} };
    if (!s.migratedV1) {
      const v1 = readJSON(S().V1_KEY);   // senspacelab.atelier.v1 is read, never erased
      if (v1 && v1.projects) {
        for (const d of S().migrateV1(v1, { now: Date.now() })) if (!s.docs[d.id]) s.docs[d.id] = d;
        if (!s.current && v1.current && s.docs[v1.current]) s.current = v1.current;
      }
      s.migratedV1 = new Date().toISOString().slice(0, 10);
      if (!ephemeral) writeStore(s);
    }
    for (const id of Object.keys(s.docs)) s.docs[id] = S().normalize(s.docs[id]);
    return s;
  }
  function writeStore(s) { try { localStorage.setItem(S().KEY, JSON.stringify(s)); return true; } catch (e) { toast({ title: 'Enregistrement impossible sur cet appareil', body: 'Exporte ta mission en fichier pour la garder.', state: 'error' }); return false; } }
  function save(now) {
    if (ephemeral || !doc) return;
    clearTimeout(saveTimer);
    const go = () => { store.docs[doc.id] = doc; store.current = doc.id; writeStore(store); };
    if (now) go(); else saveTimer = setTimeout(go, 250);
  }
  const docsList = () => Object.values(store ? store.docs : {}).sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));

  /* ------------------------------------------------------------ evaluation and open mission */
  function evaluate() {
    if (!doc || !root.GLMission) { evaluation = null; return; }
    try { evaluation = S().evaluate(doc, vk, { GLMission: root.GLMission, GLReq: root.GLReq, GLPhysics: root.GLPhysics, tles: root.GL_TLES }); if (!evaluation.cached && !firstComputed) firstComputed = evaluation.computeMs; }
    catch (e) { evaluation = null; setTimeout(() => { throw e; }); }
  }
  function publish() {
    if (ephemeral || !doc || !root.GLOpenMission) return;
    const href = 'atelier.html?m=' + encodeURIComponent(doc.id) + '&v=' + vk;
    const s = { id: doc.id, name: doc.name, variant: vk, verdict: evaluation ? evaluation.verdict : null, verdictLabel: evaluation ? evaluation.verdictLabel : '', kind: doc.kind, href };
    const cur = root.GLOpenMission.get();
    if (cur && ['id', 'name', 'variant', 'verdict', 'verdictLabel', 'kind', 'href'].every(k => cur[k] === s[k])) return;
    root.GLOpenMission.set(s);
  }

  /* ------------------------------------------------------------ edits */
  function set(path, value, label) {
    if (!doc) return false;
    if (DOC_PATH.test(String(path))) return setDoc(path, value, label);   // sim.faults, sim.seed… belong to the mission, not the variant
    const M = S(), key = M.paramKey(path);
    if (key) {
      try { value = M.check(key, value); }
      catch (e) { toast({ title: 'Réglage refusé', body: e.message, state: 'error' }); return false; }
    }
    const r = M.change(doc, vk, path, value);
    if (JSON.stringify(r.before) === JSON.stringify(r.after)) return false;
    const def = key && M.PARAMS[key];
    hist.apply({ path: r.path, before: r.before, after: r.after, extra: r.extra, label: label || (def ? def.label + ' ' + fmtParam(key, value) : path) });
    lastChange = { key: key || path, label: label || (def ? def.label : path), at: Date.now() };
    doc = hist.doc();
    changed();
    return true;
  }
  /** A path of the mission itself (R5 §4: sim.faults, sim.seed, sim.days…), through the history (undoable). */
  const DOC_PATH = /^sim\.[\w.]+$/;
  function setDoc(path, value, label) {
    if (!doc) return false;
    path = String(path);
    if (!DOC_PATH.test(path)) { toast({ title: 'Réglage refusé', body: 'Chemin du dossier inconnu : « ' + path + ' ».', state: 'error' }); return false; }
    const before = S().get(doc, path);
    if (JSON.stringify(before) === JSON.stringify(value)) return false;
    hist.apply({ path, before, after: value, label: label || path });
    lastChange = { key: path, label: label || path, at: Date.now() };
    doc = hist.doc();
    changed();
    return true;
  }
  function changed(opts = {}) {
    prevEval = evaluation;
    doc = Object.assign({}, doc, { updated: new Date().toISOString() });
    hist.replace(doc);
    evaluate();
    if (!opts.noSave) save();
    publish();
    emit('change', state());
    scheduleRender();
  }
  function undo() { if (!hist || !hist.canUndo()) return; const lbl = hist.state().undoLabel; doc = hist.undo(); lastChange = { key: null, label: 'Annulé : ' + lbl, at: Date.now() }; changed(); status('Annulé : ' + lbl); }
  function redo() { if (!hist || !hist.canRedo()) return; const lbl = hist.state().redoLabel; doc = hist.redo(); lastChange = { key: null, label: 'Rétabli : ' + lbl, at: Date.now() }; changed(); status('Rétabli : ' + lbl); }
  function fmtParam(key, v) {
    const d = S().PARAMS[key]; if (!d) return String(v);
    if (d.type === 'bool') return v ? 'oui' : 'non';
    if (d.type === 'list') return (v || []).length + ' station' + ((v || []).length > 1 ? 's' : '');
    if (d.type === 'enum') return d.labels && d.labels[v] ? d.labels[v] : fr(v) + (d.unit ? ' ' + d.unit : '');
    return fr(v, d.dp || 0) + (d.unit ? ' ' + d.unit : '');
  }
  function fr(x, dp) {
    if (typeof x !== 'number' || !isFinite(x)) return String(x);
    return x.toLocaleString('fr-FR', { maximumFractionDigits: dp == null ? 2 : dp, minimumFractionDigits: 0 }).replace(/ /g, ' ');
  }

  /* ------------------------------------------------------------ open a mission */
  function openDoc(d, opts = {}) {
    doc = S().normalize(d);
    vk = opts.variant && doc.variants[opts.variant] ? opts.variant : (doc.variants[doc.active] ? doc.active : 'A');
    hist = S().history(doc);
    prevEval = null; lastChange = null; selection = { module: null, path: null };
    evaluate();
    if (!opts.noSave) save(true);
    publish();
    if (app) app.dataset.empty = 'false';
    emit('doc', doc);
    emit('variant', vk);
    emit('change', state());
    if (started) { closeGallery(); if (!viewInst) showView(pickView()); renderAll(); }
  }
  function openTemplate(id, opts = {}) {
    const env = { GL_MISSIONS: root.GL_MISSIONS, GLMission: root.GLMission, GLStudioModel: S() };
    const tid = T().resolve(id);
    if (tid === 'blank') {
      const d = T().build('blank', env, { now: Date.now(), id: 'm-' + Date.now().toString(36) });
      let n = 1; while (docsList().some(x => x.name === (n === 1 ? 'Ma mission' : 'Ma mission ' + n))) n++;
      d.name = n === 1 ? 'Ma mission' : 'Ma mission ' + n;
      openDoc(d, opts); return true;
    }
    if (!opts.fresh && store.docs[tid] && !ephemeral) { openDoc(store.docs[tid], opts); if (!opts.quiet) toast({ title: 'Ta copie de ' + store.docs[tid].name + ' est déjà sur cet appareil', body: 'Elle s’ouvre dans l’état où tu l’as laissée.', action: { label: 'Repartir du gabarit', run: () => openTemplate(tid, { fresh: true }) } }); return true; }
    const d = T().build(tid, env, { now: Date.now() });
    if (!d) return false;
    openDoc(d, opts);
    return true;
  }
  function switchVariant(k) {
    if (!doc || !doc.variants[k] || k === vk) return;
    vk = k;
    doc = Object.assign({}, doc, { active: k }); hist.replace(doc);
    prevEval = null; lastChange = null;
    evaluate(); save(); publish();
    const fade = $('[data-st-view]');
    if (fade && root.GLMotion && fade.animate) fade.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    emit('variant', vk); emit('change', state());
    renderAll();
  }
  function duplicateVariant(from, to) {
    if (!doc || !doc.variants[from] || doc.variants[to]) return;
    const copy = JSON.parse(JSON.stringify(doc.variants[from]));
    copy.label = 'Copie de la variante ' + from;
    hist.apply({ path: 'variants.' + to, before: undefined, after: copy, label: 'Nouvelle variante ' + to });
    doc = hist.doc();
    changed();
    switchVariant(to);
    toast({ title: 'Variante ' + to + ' créée', body: 'Copie de la variante ' + from + '.', state: 'success', undo: () => { if (vk === to) switchVariant(from); undo(); } });
  }

  /* ------------------------------------------------------------ selection and mode */
  function moduleOfPath(path) {
    const M = S(), key = M.paramKey(path);
    if (key) return M.PARAMS[key].module;
    const p = String(path || '');
    const first = p.replace(/^variants\.[A-D]\./, '').split('.')[0];
    const map = { orbit: 'orbit', payload: 'payload', comm: 'radio', radio: 'radio', ground: 'ground', platform: 'power', launch: 'life', ops: 'life', cost: 'cost', risks: 'risks', impact: 'impact', need: 'need', requirements: 'req' };
    return map[first] || (M.MODULES.some(m => m.id === first) ? first : null);
  }
  function select(path) {
    const m = moduleOfPath(path) || (S().MODULES.some(x => x.id === path) ? path : null);
    selection = { module: m, path: path ? S().paramKey(path) || null : null };
    if (path) emit('select', path);
    if (mode === 'ingenieur' && root.GLInspector && innerWidth < 1024 && app && app.dataset.sheet !== 'full') root.GLInspector.sheet('half');
    renderRail(); renderInspector();
    if (selection.path) { const f = $(`[data-param="${CSS.escape(selection.path)}"]`); if (f) { f.scrollIntoView({ block: 'nearest' }); f.classList.add('is-lit'); setTimeout(() => f.classList.remove('is-lit'), 900); } }
  }
  function setMode(m) {
    if (m !== 'guide' && m !== 'ingenieur') return;
    mode = m; if (app) app.dataset.mode = m;
    pref('mode', m);
    emit('mode', m);
    renderAll();
    phoneSheet();
  }
  /* phone or narrow window (pass v8): the guided scene lives in the inspector sheet, so Guidé opens it in full (the
   * question, its choices and « Suivant » on the first screen) ; in a phone held sideways (≤ 500 px high) the Ingénieur mode keeps
   * the room for the view, the inspector waits behind its toolbar button. */
  function phoneSheet() {
    const I = root.GLInspector; if (!I || !app || embed || !root.matchMedia || !matchMedia('(max-width: 1023px)').matches) return;
    if (mode === 'guide') { I.inspector('shown', app); I.sheet('full', app); }
    else if (matchMedia('(max-height: 500px)').matches) I.inspector('hidden', app);
    else if (app.dataset.sheet === 'full') I.sheet('peek', app);
  }

  /* ------------------------------------------------------------ views and panels */
  function sortedViews() { return Array.from(views.values()).sort((a, b) => a.order - b.order); }
  function pickView(want) {
    const list = sortedViews();
    if (want && views.has(want)) return want;
    const p = pref('view');
    if (p && views.has(p)) return p;
    return list.length ? list[0].id : 'apercu';
  }
  function showView(id) {
    const host = $('[data-st-view]'); if (!host || !doc) return;
    if (viewInst && viewId === id) return;
    if (viewInst && viewInst.destroy) { try { viewInst.destroy(); } catch (e) { /* */ } }
    viewInst = null; host.textContent = '';
    viewId = id;
    const def = views.get(id) || (id === 'apercu' ? APERCU : null);
    if (!def) return;
    host.dataset.view = id;
    const el = document.createElement('div'); el.className = 'st-view-in'; host.appendChild(el);
    try { viewInst = def.mount(el, ctx) || null; if (viewInst && viewInst.update) viewInst.update(state()); }
    catch (e) { el.innerHTML = '<div class="gl-empty"><h3>Cette vue n’a pas pu s’ouvrir</h3><p>' + esc(e.message) + '</p></div>'; setTimeout(() => { throw e; }); }
    if (id !== 'apercu') pref('view', id);
    paintViewTabs();
  }
  function nextView() { const l = sortedViews().map(v => v.id); if (!l.length) return; showView(l[(l.indexOf(viewId) + 1) % l.length]); toast({ title: 'Vue : ' + (views.get(viewId) || {}).label, duration: 1200 }); }
  function sortedPanels() { return Array.from(panels.values()).sort((a, b) => a.order - b.order); }
  function showPanel(id, o = {}) {
    const host = $('[data-st-panel]'); if (!host || !panels.has(id)) return;
    panelId = id; pref('panel', id);
    $$('.st-panel-pane', host).forEach(p => { p.hidden = p.dataset.pane !== id; });
    let pane = $(`.st-panel-pane[data-pane="${CSS.escape(id)}"]`, host);
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'st-panel-pane'; pane.dataset.pane = id; pane.setAttribute('role', 'tabpanel'); pane.id = 'st-pane-' + id;
      host.appendChild(pane);
      if (doc) { try { const inst = panels.get(id).mount(pane, ctx); panelInsts.set(id, inst); if (inst && inst.update) inst.update(state()); } catch (e) { pane.textContent = 'Ce panneau n’a pas pu s’ouvrir.'; setTimeout(() => { throw e; }); } }
    }
    paintPanelTabs();
    const tl = $('.st-panels'); if (tl && tl.dataset.folded === 'true' && !o.keepFold) { tl.dataset.folded = 'false'; const f = $('[data-panels-fold]'); if (f) f.setAttribute('aria-expanded', 'true'); }
    if (started && app) fitPanelTo(id);
  }
  function paintPanelTabs() {
    const bar = $('[data-st-panel-tabs]'); if (!bar) return;
    bar.innerHTML = sortedPanels().map(p => `<button type="button" role="tab" id="st-tab-${esc(p.id)}" aria-controls="st-pane-${esc(p.id)}" aria-selected="${p.id === panelId}" data-panel-tab="${esc(p.id)}">${esc(p.label)}${p.id === 'verifs' && evaluation ? ` <span class="st-count" data-verdict="${evaluation.verdict}">${evaluation.counts.ko + evaluation.counts.warn || ''}</span>` : ''}</button>`).join('');
  }
  function paintViewTabs() {
    const seg = $('[data-st-views]'); if (!seg) return;
    const list = sortedViews();
    seg.hidden = !list.length || !doc;
    seg.innerHTML = list.map(v => `<button type="button" aria-pressed="${v.id === viewId}" data-view-tab="${esc(v.id)}" data-tip="Vue ${esc(v.label)}" data-keys="v">${esc(v.label)}</button>`).join('');
  }

  /* built-in fallback view (when lot F2 is absent): the variant at a glance, every number computed or marked */
  const APERCU = { id: 'apercu', label: 'Aperçu', mount(el) {
    el.classList.add('st-apercu');
    return { update() {
      const e = evaluation; if (!e || !doc) { el.textContent = ''; return; }
      const m = e.mission, d = e.design, mk = (t, o) => (root.GLMarks ? root.GLMarks.html(t, o) : esc(t));
      const C = (fn, args) => ({ mark: 'C', fn, args, test: 'tests/unit/mission.test.js', domain: 'orbite circulaire, Terre sphérique, J2 seul' });
      const rows = [
        ['Période', mk(fr(m.periodMin, 1) + ' min', C('GLPhysics.period', [d.orbit.hKm]))],
        ['Tours par jour', mk(fr(m.revsPerDay, 2), C('GLPhysics.revsPerDay', [d.orbit.hKm]))],
        ['Ombre par orbite (β = 0)', mk(fr(m.shadowMin, 1) + ' min', C('GLPhysics.eclipseFraction', [d.orbit.hKm, 0]))],
        ['Énergie produite / consommée', mk(fr(m.energy.producedWh / m.energy.consumedWh, 2), C('GLMission.evaluate', ['…']))],
        ['Contact par jour', mk(fr(m.link.minutesPerDay, 1) + ' min', C('GLMission.simulatePasses', ['…']))],
      ];
      if (m.cam) rows.push(['Pixel au sol', mk(fr(m.cam.gsdM, 1) + ' m', C('GLMission.cameraInfo', [d.payload.pixelUm, d.payload.focalMm, d.orbit.hKm]))]);
      if (e.gaps) rows.push(['Attente maximale entre deux contacts', mk(fr(e.gaps.maxGapH, 1) + ' h', C('GLMission.constellationGaps', [d.orbit.hKm, doc.variants[vk].orbit.nSat]))]);
      el.innerHTML = '<div class="st-apercu-in"><p class="st-apercu-k">Variante ' + vk + (doc.variants[vk].label ? ' · ' + esc(doc.variants[vk].label) : '') + '</p><h2 class="st-apercu-t">' + esc(doc.name) + '</h2><dl class="st-apercu-dl">' + rows.map(r => '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>').join('') + '</dl><p class="caption">Les vues Plan, 3D, Carte et Liaison s’ajoutent ici quand elles sont chargées.</p></div>';
    }, destroy() { el.textContent = ''; } };
  } };

  /* ------------------------------------------------------------ the « Vérifications » panel (F1) */
  const LESSON = { energie: ['ombre-terre', 'B3', 'L’ombre de la Terre'], liaison: ['bilan-liaison', 'D4', 'Le bilan de liaison'], donnees: ['vrai-message', 'A8', 'Un vrai message'],
    image: ['pixel-sol', 'B5', 'Un pixel au sol'], vie: ['plus-haut-plus-lent', 'B2', 'Plus haut, plus lent'], delai: ['visibilite-passages', 'D3', 'Visibilité et passages'],
    maxGapH: ['visibilite-passages', 'D3', 'Visibilité et passages'], energyRatio: ['ombre-terre', 'B3', 'L’ombre de la Terre'], gsdM: ['pixel-sol', 'B5', 'Un pixel au sol'],
    dataRatio: ['vrai-message', 'A8', 'Un vrai message'], linkMinElDeg: ['bilan-liaison', 'D4', 'Le bilan de liaison'] };
  const lessonFor = c => LESSON[c.id] || LESSON[c.metric] || null;
  const ICON = { ok: '✓', warn: '⚠', ko: '✗', na: '·' };
  const STATUS = { ok: 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' };
  function valueText(c) {
    if (c.valueText) return c.valueText;
    if (c.value == null || !isFinite(c.value)) return c.value === Infinity ? 'sans limite' : '—';
    const u = c.unit === '×' ? '' : c.unit;
    const dp = Math.abs(c.value) >= 100 ? 0 : Math.abs(c.value) >= 10 ? 1 : 2;
    return (c.unit === '×' ? '× ' : '') + fr(c.value, dp) + (u ? ' ' + u : '');
  }
  function registerVerifs() {
    registerPanel('verifs', { label: 'Vérifications', order: 0, mount(el) {
      el.classList.add('st-verifs');
      el.addEventListener('click', e => {
        const row = e.target.closest('[data-check-module]');
        if (row && !e.target.closest('a')) select(row.dataset.checkModule);
      });
      return { update() {
        const ev = evaluation;
        if (!ev) { el.innerHTML = '<p class="st-muted">Aucune évaluation.</p>'; return; }
        const href = root.GLShell ? root.GLShell.url : (x => x);
        const rows = ev.checks.map(c => {
          const L = (c.status === 'ko' || c.status === 'warn') ? lessonFor(c) : null;
          const margin = c.marginText ? esc(c.marginText) : c.margin != null && isFinite(c.margin) ? (c.margin >= 0 ? '+' : '−') + fr(Math.abs(c.margin * 100), 0) + ' %' : '';
          return `<tr data-status="${c.status}" data-check-module="${esc(c.module || '')}" data-check="${esc(c.id)}" tabindex="0"${c.tip ? ` title="${esc(c.tip)}"` : ''}>
            <td class="st-v-ic"><span class="st-dot" data-status="${c.status}" aria-hidden="true">${ICON[c.status]}</span><span class="st-sr">${STATUS[c.status]}</span></td>
            <td class="st-v-l">${esc(c.label)}</td><td class="st-v-n">${esc(valueText(c))}</td><td class="st-v-m">${margin}</td>
            <td class="st-v-a">${L ? `<a class="link" href="${href('lecon.html?l=' + L[0])}" data-tip="Leçon ${L[1]} · ${esc(L[2])}">Comprendre pourquoi</a>` : ''}</td></tr>`;
        }).join('');
        el.innerHTML = `<table class="st-v-table"><caption class="st-sr">Vérifications de la variante ${vk}</caption><thead><tr><th scope="col"><span class="st-sr">Statut</span></th><th scope="col">Contrôle ou exigence</th><th scope="col">Valeur</th><th scope="col">Marge</th><th scope="col"><span class="st-sr">Leçon</span></th></tr></thead><tbody>${rows}</tbody></table>`;
      }, destroy() { el.textContent = ''; } };
    } });
  }

  /* ------------------------------------------------------------ rendering */
  function scheduleRender() { cancelAnimationFrame(renderTimer); renderTimer = requestAnimationFrame(renderAll); }
  function renderAll() {
    if (!started) return;
    paintToolbar(); renderRail(); renderInspector(); paintViewTabs(); paintPanelTabs(); paintClock();
    const st = state();
    if (viewInst && viewInst.update) { try { viewInst.update(st); } catch (e) { setTimeout(() => { throw e; }); } }
    panelInsts.forEach(p => { if (p && p.update) { try { p.update(st); } catch (e) { setTimeout(() => { throw e; }); } } });
  }
  const renderRail = () => { if (root.GLStudioRail && started) root.GLStudioRail.render($('[data-st-rail]'), api); };
  const renderInspector = () => {
    if (!started) return;
    const el = $('[data-st-inspector]'); if (!el) return;
    if (mode === 'guide' && root.GLStudioGuided && doc) root.GLStudioGuided.render(el, api);
    else if (root.GLStudioInspector) root.GLStudioInspector.render(el, api);
  };
  function paintToolbar() {
    const tb = $('[data-st-toolbar]'); if (!tb) return;
    const name = $('[data-st-name]', tb), vb = $('[data-st-variant]', tb);
    if (name) name.textContent = doc ? doc.name : 'Nouvelle mission';
    if (vb) { vb.hidden = !doc; vb.querySelector('span').textContent = 'variante ' + vk; }
    const kind = $('[data-st-kind]', tb);
    if (kind) { kind.hidden = !doc; if (doc) { kind.dataset.status = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' }[doc.kind]; kind.textContent = doc.label; } }
    $$('[data-st-mode]', tb).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.stMode === mode)));
    const u = $('[data-st-undo]', tb), r = $('[data-st-redo]', tb), hs = hist ? hist.state() : { canUndo: false, canRedo: false };
    if (u) { u.disabled = !hs.canUndo; u.dataset.tip = hs.canUndo ? 'Annuler : ' + hs.undoLabel : 'Rien à annuler'; }
    if (r) { r.disabled = !hs.canRedo; r.dataset.tip = hs.canRedo ? 'Rétablir : ' + hs.redoLabel : 'Rien à rétablir'; }
    $$('[data-st-action]', tb).forEach(b => {
      const a = actions.get(b.dataset.stAction);
      b.disabled = !a || !doc;
      if (!a) b.dataset.tip = b.dataset.tipMissing || 'Pas encore disponible';
      else { b.dataset.tip = a.label; if (a.key) b.dataset.keys = a.key; }
    });
    flyOn = null; paintFly();
    tb.querySelectorAll('[data-needs-doc]').forEach(b => { b.disabled = !doc; });
  }
  /** The « Faire voler » button follows the flight (event 'sim', about 30 a second: repainted only when running changes). */
  let flyOn = null;
  function paintFly() {
    const fly = started && $('[data-st-toolbar] [data-st-action="fly"]');
    if (!fly || !ctx.sim) return;
    const on = !!ctx.sim.running;
    if (on === flyOn) return;
    flyOn = on;
    fly.setAttribute('aria-pressed', String(on));
    fly.setAttribute('aria-label', on ? 'Mettre le vol en pause' : 'Faire voler');
    const use = fly.querySelector('use'); if (use) use.setAttribute('href', on ? '#i-pause' : '#i-play');
    const lbl = fly.querySelector('.st-fly-l'); if (lbl) lbl.textContent = on ? 'Pause' : 'Faire voler';
  }
  // time of the last full computation of the static evaluation (a result taken from the cache keeps it); the first
  // computation of the page also prepares the code of the engines, and is the longest
  function evalTime() {
    if (!evaluation) return '';
    const ms = evaluation.computeMs != null ? evaluation.computeMs : evaluation.ms;
    const tip = 'Durée du dernier calcul complet : passages sur 4 jours' + (evaluation.gaps ? ', attente entre deux contacts sur 6 jours' : '')
      + ', bilans d’énergie et de liaison. Le premier calcul de la page est le plus long : le navigateur prépare le code.';
    const first = firstComputed === evaluation.computeMs;
    return `<span data-sb-ms title="${esc(tip)}">${first ? 'premier calcul' : 'calculée'} en ${fr(ms, 0)}&nbsp;ms</span>`;
  }
  function paintClock(frame) {
    if (!started || !root.GLShell) return;
    const main = $('[data-sb="main"]'), end = $('[data-sb="end"]');
    if (!main) return;
    const sim = ctx.sim;
    let t = null;
    if (frame && frame.t != null) t = frame.t; else if (sim && sim.t != null) t = sim.t;
    let left;
    if (t != null && isFinite(t) && t > 1e11) {
      const d = new Date(t);
      left = `<span class="st-clock">${d.toISOString().slice(0, 19).replace('T', ' ')} UTC</span><span>simulé</span>`;
      const f = frame || (sim && sim.frame);
      if (f && f.contacts && f.contacts.length) left += `<span>contact ${esc(f.contacts.join(', '))}</span>`;
      else if (f && f.sunlit != null) left += `<span>${f.sunlit ? 'au soleil' : 'dans l’ombre'}</span>`;
    } else if (doc) left = `<span>Évaluation statique</span>${evalTime()}<span>Variante ${vk}</span>`;
    else left = '<span>Aucune mission ouverte</span>';
    main.innerHTML = left;
    if (end) end.innerHTML = evaluation ? `<span class="st-verdict" data-verdict="${evaluation.verdict}"><span aria-hidden="true">${ICON[evaluation.verdict]}</span> ${esc(evaluation.verdictLabel)}</span>` : '';
  }
  function status(text) { const end = $('[data-st-live]'); if (end) end.textContent = text; }
  function toast(o) { return root.GLToast ? root.GLToast.show(o) : null; }

  /* ------------------------------------------------------------ gallery (new mission) */
  function openGallery() {
    const g = $('[data-st-gallery]'); if (!g) return;
    const env = { GL_MISSIONS: root.GL_MISSIONS, GLMission: root.GLMission, GLStudioModel: S() };
    const list = T().list(env);
    const statusOf = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' };
    g.innerHTML = `<div class="st-gal-in"><div class="st-gal-head"><h2 class="st-gal-t">Choisir un point de départ</h2>${doc ? '<button class="gl-icon-btn" type="button" data-gal-close aria-label="Fermer" data-tip="Fermer" data-keys="escape"><svg width="18" height="18" aria-hidden="true"><use href="#i-close"/></svg></button>' : ''}</div>
      <p class="st-gal-lead">Chaque gabarit s’ouvre viable : le calcul juge, pas le gabarit. Tu peux tout changer ensuite.</p>
      <ul class="st-gal-list">${list.map((t, i) => `<li><button type="button" class="st-gal-card${i === 0 ? ' is-first' : ''}" data-template="${esc(t.id)}">
        <span class="st-gal-title">${esc(t.title)}</span><span class="status" data-status="${statusOf[t.kind]}">${esc(t.label)}</span>
        <span class="st-gal-sub">${esc(t.subtitle)}</span><span class="st-gal-line">${esc(t.line)}</span></button></li>`).join('')}</ul></div>`;
    g.hidden = false;
    if (app) app.dataset.gallery = 'true';
    const first = $('[data-template]', g); if (first && !document.activeElement.closest('.gl-bar')) first.focus({ preventScroll: true });
  }
  function closeGallery() { const g = $('[data-st-gallery]'); if (g) { g.hidden = true; g.textContent = ''; } if (app) app.dataset.gallery = 'false'; }

  /* ------------------------------------------------------------ menus, export, import */
  function menuAt(btn, items) {
    if (!root.GLContextMenu) return;
    const r = btn.getBoundingClientRect();
    root.GLContextMenu.open(r.left, r.bottom + 4, items);
  }
  function missionMenu(btn) {
    const items = docsList().slice(0, 12).map(d => ({ label: (d.id === (doc && doc.id) ? '● ' : '') + d.name + ' · ' + d.label, run: () => { if (!doc || d.id !== doc.id) openDoc(store.docs[d.id]); } }));
    items.push({ sep: true }, { label: 'Nouvelle mission…', run: openGallery });
    if (doc && !ephemeral) {
      items.push({ label: 'Renommer…', run: renameDoc });
      items.push({ label: 'Retirer de cet appareil', run: removeDoc });
    }
    menuAt(btn, items);
  }
  function variantMenu(btn) {
    if (!doc) return;
    const items = S().VARIANTS.map(k => doc.variants[k]
      ? { label: (k === vk ? '● ' : '') + 'Variante ' + k + (doc.variants[k].label ? ' · ' + doc.variants[k].label : ''), run: () => switchVariant(k) }
      : { label: 'Créer la variante ' + k + ' (copie de ' + vk + ')', run: () => duplicateVariant(vk, k) });
    menuAt(btn, items);
  }
  function exportMenu(btn) {
    if (!doc) return;
    menuAt(btn, [
      { label: 'Télécharger le fichier de mission (.json)', run: exportJSON },
      { label: 'Copier le code de la mission', run: exportCode },
      { sep: true },
      { label: 'Importer un fichier…', run: importFile },
      { label: 'Coller un code…', run: importCode },
    ]);
  }
  const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mission';
  function exportJSON() {
    const blob = new Blob([S().toJSON(doc)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = slug(doc.name) + '.senspacelab.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast({ title: 'Fichier de mission téléchargé', body: a.download, state: 'success' });
  }
  function exportCode() {
    const code = S().toCode(doc);
    const done = () => toast({ title: 'Code copié', body: code.length + ' caractères à coller où tu veux (message, courriel).', state: 'success' });
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => dialog('Code de la mission', code, true));
    else dialog('Code de la mission', code, true);
  }
  function adopt(res) {
    if (!res.ok) { toast({ title: 'Import refusé', body: res.error, state: 'error' }); return; }
    let d = S().normalize(res.doc);
    if (store.docs[d.id]) d = Object.assign(d, { id: d.id + '-' + Date.now().toString(36), name: d.name + ' (importée)' });
    const prev = doc;
    openDoc(d);
    toast({ title: d.name + ' importée', state: 'success', undo: () => { delete store.docs[d.id]; writeStore(store); if (prev) openDoc(store.docs[prev.id] || prev); } });
  }
  function importFile() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.addEventListener('change', () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => adopt(S().fromJSON(String(r.result))); r.readAsText(f); });
    inp.click();
  }
  function importCode() { dialog('Coller un code de mission', '', false, text => adopt(S().fromCode(text))); }
  function renameDoc() {
    dialog('Renommer la mission', doc.name, false, text => {
      const name = String(text).trim().slice(0, 60); if (!name || name === doc.name) return;
      const before = doc.name;
      hist.apply({ path: 'name', before, after: name, label: 'Nom : ' + name }); doc = hist.doc(); lastChange = { key: 'name', label: 'Nom', at: Date.now() }; changed();
    }, true);
  }
  function removeDoc() {
    const d = doc;
    delete store.docs[d.id];
    const next = docsList()[0];
    store.current = next ? next.id : null; writeStore(store);
    if (root.GLOpenMission && root.GLOpenMission.get() && root.GLOpenMission.get().id === d.id) root.GLOpenMission.clear();
    if (next) openDoc(next); else { doc = null; hist = null; evaluation = null; if (viewInst && viewInst.destroy) viewInst.destroy(); viewInst = null; viewId = null; $('[data-st-view]').textContent = ''; app.dataset.empty = 'true'; renderAll(); openGallery(); }
    toast({ title: d.name + ' retirée de cet appareil', state: 'info', undo: () => { store.docs[d.id] = d; writeStore(store); openDoc(d); } });
  }
  function dialog(title, value, readOnly, onOk, singleLine) {
    const layer = document.createElement('div'); layer.className = 'gl-layer st-dialog';
    const field = singleLine ? `<input class="gl-input st-dlg-input" type="text" value="${esc(value)}" maxlength="60">` : `<textarea class="gl-input st-dlg-text" rows="6" ${readOnly ? 'readonly' : ''} spellcheck="false">${esc(value)}</textarea>`;
    layer.innerHTML = `<div class="gl-backdrop" data-close></div><div class="gl-dialog" role="dialog" aria-modal="true" aria-labelledby="st-dlg-t" tabindex="-1"><div class="gl-dialog-head"><h2 id="st-dlg-t">${esc(title)}</h2><button class="gl-x" type="button" data-close aria-label="Fermer"><svg width="16" height="16" aria-hidden="true"><use href="#i-close"/></svg></button></div><div class="gl-dialog-body"><label class="st-sr" for="st-dlg-f">${esc(title)}</label>${field}<div class="st-dlg-foot">${onOk ? '<button class="btn btn-sm" type="button" data-ok>Valider</button>' : ''}<button class="btn btn-line btn-sm" type="button" data-close>${onOk ? 'Annuler' : 'Fermer'}</button></div></div></div>`;
    document.body.appendChild(layer);
    const f = $('input,textarea', layer); f.id = 'st-dlg-f';
    const close = () => layer.remove();
    layer.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); if (e.target.closest('[data-ok]')) { close(); onOk(f.value); } });
    layer.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Enter' && singleLine) { e.preventDefault(); close(); onOk(f.value); } });
    f.focus(); if (readOnly) f.select();
  }

  /* ------------------------------------------------------------ inbox (values sent by the lessons and simulations) */
  function takeInbox() {
    if (!root.GLOpenMission || ephemeral || !doc) return;
    const open = root.GLOpenMission.get();
    if (open && open.id !== doc.id) return;   // values were sent to another mission: the Atelier that has it open takes them
    const list = root.GLOpenMission.take();
    for (const e of list) receive(e.field, e.value, { lesson: e.lesson, why: e.why, from: e.from, label: e.label, date: e.date });
  }
  function receive(field, value, o = {}) {
    const M = S(), key = M.paramKey(field);
    if (!key) { toast({ title: 'Valeur refusée', body: 'Chemin inconnu : « ' + field + ' ».', state: 'error' }); return false; }
    let v;
    try { v = M.check(key, value); } catch (e) { toast({ title: 'Valeur refusée', body: e.message, state: 'error' }); return false; }
    const ok = set(key, v, (o.label || M.PARAMS[key].label + ' ' + fmtParam(key, v)) + (o.lesson ? ' (leçon ' + o.lesson + ')' : ''));
    const dec = { lesson: o.lesson || null, field: key, value: v, why: o.why || null, from: o.from || null, variant: vk, date: o.date || new Date().toISOString() };
    doc = Object.assign({}, doc, { decisions: (doc.decisions || []).concat([dec]) }); hist.replace(doc); save();
    toast({ title: (o.lesson ? 'Reçu de la leçon ' + o.lesson : 'Valeur reçue') + ' : ' + M.PARAMS[key].label.toLowerCase() + ' ' + fmtParam(key, v), body: 'Variante ' + vk + (ok ? '' : ' (valeur déjà en place)'), state: 'success', undo: ok ? undo : undefined });
    renderAll();
    return true;
  }

  /* ------------------------------------------------------------ demo for the home page (?embed=1&demo=altitude), demand D1
   * Handshake with the parent page: { type: 'gl-embed-ready', demo } once the Atelier is drawn; the demo (altitude from
   * 500 to 550 km, once, nothing saved) stops at the first gesture inside the frame or at { type: 'gl-demo-stop' } from
   * the parent, and answers { type: 'gl-demo-stopped' }. It never restarts. Reduced motion or ?static=1: no demo. */
  const toParent = m => { try { if (root.parent && root.parent !== root) root.parent.postMessage(m, '*'); } catch (e) { /* cross-origin */ } };
  let demo = { state: 'off', timer: 0 };
  function startDemo() {
    if (!doc || params.demo !== 'altitude') return false;
    if (/[?&]static=1/.test(location.search) || (root.GLMotion && root.GLMotion.reduced && root.GLMotion.reduced())) return false;
    const steps = [500, 510, 520, 530, 540, 550];
    let i = 0;
    demo.state = 'running'; if (app) app.dataset.demo = 'running';
    set('orbit.hKm', steps[i++], 'Altitude (démonstration)');
    demo.timer = setInterval(() => {
      if (document.hidden) return;
      set('orbit.hKm', steps[i++], 'Altitude (démonstration)');
      if (i >= steps.length) { clearInterval(demo.timer); demo.state = 'done'; if (app) app.dataset.demo = 'done'; }
    }, 900);
    return true;
  }
  function stopDemo() {
    if (demo.state === 'stopped') return;
    clearInterval(demo.timer);
    const was = demo.state;
    demo.state = 'stopped'; if (app) app.dataset.demo = 'stopped';
    ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(ev => removeEventListener(ev, stopDemo, true));
    if (was !== 'off') toParent({ type: 'gl-demo-stopped' });
  }
  function embedHandshake() {
    if (!embed) return;
    const on = startDemo();
    if (on) ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, stopDemo, { capture: true, passive: true }));
    addEventListener('message', e => { if (e.source === root.parent && e.data && e.data.type === 'gl-demo-stop') stopDemo(); });
    // ready once the view and the panels are painted (two frames)
    requestAnimationFrame(() => requestAnimationFrame(() => toParent({ type: 'gl-embed-ready', demo: on })));
  }

  /* ------------------------------------------------------------ bottom panels: height (grip, keyboard), demand F3 n° 1 */
  const PANEL_MIN = 96, CHRONO_MIN = 248, STAGE_MIN = 200;
  let panelH = null, panelAuto = null;
  function panelBounds() {
    const tb = $('[data-st-toolbar]'), sb = $('.gl-statusbar', app) || $('[data-statusbar]', app);
    const pad = parseFloat(getComputedStyle(app).paddingBottom) || 0;
    const room = app.clientHeight - pad - (tb ? tb.offsetHeight : 44) - (sb ? sb.offsetHeight : 28) - (innerWidth < 1024 ? 140 : STAGE_MIN);
    return { min: PANEL_MIN, max: Math.max(PANEL_MIN + 40, Math.round(room)) };
  }
  const panelsEl = () => $('.st-panels', app);
  function currentPanelH() { const p = panelsEl(); return panelH != null ? panelH : (p ? Math.round(p.getBoundingClientRect().height) : 160); }
  function setPanelH(h, o = {}) {
    const p = panelsEl(); if (!p || !app) return;
    const b = panelBounds();
    h = Math.round(Math.max(b.min, Math.min(b.max, h)));
    panelH = h;
    app.style.setProperty('--st-ph', h + 'px');
    if (p.dataset.folded === 'true' && o.unfold !== false) { p.dataset.folded = 'false'; const f = $('[data-panels-fold]'); if (f) f.setAttribute('aria-expanded', 'true'); pref('folded', 'false'); }
    if (o.save) { pref('panelH', h); panelAuto = null; }
    const g = $('[data-panels-grip]');
    if (g) { g.setAttribute('aria-valuemin', b.min); g.setAttribute('aria-valuemax', b.max); g.setAttribute('aria-valuenow', h); g.setAttribute('aria-valuetext', h + ' pixels'); }
    resizeInside();
  }
  function resizeInside() {
    cancelAnimationFrame(resizeInside.raf);
    resizeInside.raf = requestAnimationFrame(() => {
      if (viewInst && viewInst.resize) { try { viewInst.resize(); } catch (e) { /* */ } }
      panelInsts.forEach(p => { if (p && p.resize) { try { p.resize(); } catch (e) { /* */ } } });
    });
  }
  /** The Chronologie needs room for its six tracks: it grows the panel while it is shown, unless the pupil chose a height. */
  function fitPanelTo(id) {
    if (pref('panelH') != null) return;
    if (id === 'chrono') { if (currentPanelH() < CHRONO_MIN) { panelAuto = currentPanelH(); setPanelH(CHRONO_MIN, { unfold: false }); } }
    else if (panelAuto != null) { const back = panelAuto; panelAuto = null; panelH = null; app.style.removeProperty('--st-ph'); if (back) resizeInside(); }
  }
  function wireGrip() {
    const g = $('[data-panels-grip]'); if (!g) return;
    const b0 = panelBounds(), h00 = currentPanelH();
    g.setAttribute('aria-valuemin', b0.min); g.setAttribute('aria-valuemax', b0.max); g.setAttribute('aria-valuenow', h00); g.setAttribute('aria-valuetext', h00 + ' pixels');
    let y0 = 0, h0 = 0, id = null;
    g.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      id = e.pointerId; y0 = e.clientY; h0 = currentPanelH();
      if ($('.st-panels').dataset.folded === 'true') h0 = 36;
      g.setPointerCapture(id); app.dataset.resizing = 'true'; e.preventDefault();
    });
    g.addEventListener('pointermove', e => { if (e.pointerId !== id) return; setPanelH(h0 + (y0 - e.clientY)); });
    const end = e => { if (e.pointerId !== id) return; id = null; delete app.dataset.resizing; pref('panelH', currentPanelH()); panelAuto = null; };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('dblclick', () => { pref('panelH', null); panelH = null; panelAuto = null; app.style.removeProperty('--st-ph'); resizeInside(); });
    g.addEventListener('keydown', e => {
      const b = panelBounds(), h = currentPanelH();
      const to = { ArrowUp: h + 16, ArrowDown: h - 16, PageUp: h + 80, PageDown: h - 80, Home: b.min, End: b.max }[e.key];
      if (to == null) return;
      e.preventDefault(); setPanelH(to, { save: true });
      status('Panneaux du bas : ' + currentPanelH() + ' px');
    });
    addEventListener('resize', () => { if (panelH != null) setPanelH(panelH, { unfold: false }); });
  }

  /* ------------------------------------------------------------ toolbar overflow (narrow screens): views, review, export */
  function moreMenu(btn) {
    const items = sortedViews().map(v => ({ label: (v.id === viewId ? '● ' : '') + 'Vue ' + v.label, run: () => showView(v.id) }));
    if (items.length) items.push({ sep: true });
    const hs = hist ? hist.state() : { canUndo: false, canRedo: false };
    items.push({ label: hs.canUndo ? 'Annuler : ' + hs.undoLabel : 'Annuler', disabled: !hs.canUndo, run: undo });
    items.push({ label: hs.canRedo ? 'Rétablir : ' + hs.redoLabel : 'Rétablir', disabled: !hs.canRedo, run: redo });
    items.push({ sep: true });
    for (const id of ['review', 'compare', 'sweep']) { const a = actions.get(id); if (a) items.push({ label: a.label, run: () => runAction(id) }); }
    items.push({ label: 'Télécharger le fichier de mission (.json)', run: exportJSON }, { label: 'Copier le code de la mission', run: exportCode });
    items.push({ sep: true }, { label: 'Nouvelle mission…', run: openGallery });
    if (!root.GLContextMenu) return;
    const r = btn.getBoundingClientRect();
    root.GLContextMenu.open(Math.max(8, r.right - 260), r.bottom + 4, items);
  }

  /* ------------------------------------------------------------ exercises (?ex=<id>), demand F3 n° 4 */
  let exercise = null, exState = null;
  function openExercise(ex) {
    const X = root.GLStudioExercises, M = S();
    const id = 'ex-' + ex.id;
    if (store.docs[id] && !ephemeral) { openDoc(store.docs[id], { variant: ex.variant }); return true; }
    const env = { GL_MISSIONS: root.GL_MISSIONS, GLMission: root.GLMission, GLStudioModel: M };
    let d = T().build(T().resolve(ex.template || 'blank'), env, { now: Date.now(), id });
    if (!d) return false;
    d.id = id; d.name = (ex.template === 'blank' || !ex.template ? 'Exercice' : d.name) + ' · ' + ex.title;
    const vk0 = ex.variant && d.variants[ex.variant] ? ex.variant : (d.active || 'A');
    for (const [k, val] of Object.entries(ex.set || {})) { try { d = M.change(d, vk0, k, M.check(k, val)).doc; } catch (e) { /* bad data: keep the template */ } }
    d.active = vk0;
    openDoc(d, { variant: vk0 });
    return !!X;
  }
  function paintExercise() {
    const box = $('[data-st-ex]'); if (!box) return;
    if (!exercise) { box.hidden = true; box.textContent = ''; return; }
    const ex = exercise, L = ex.lesson, href = root.GLShell ? root.GLShell.url : (x => x);
    box.hidden = false;
    box.innerHTML = `<div class="st-ex-in">
      <p class="st-ex-k">Exercice${L ? ` · <a class="link" href="${esc(href('lecon.html?l=' + L.id))}">leçon ${esc(L.code)}</a>` : ''}</p>
      <h2 class="st-ex-t">${esc(ex.title)}</h2>
      <p class="st-ex-q">${esc(ex.question)}</p>
      <div class="st-ex-acts"><button class="btn btn-sm" type="button" data-ex-check>Vérifier</button>
        <button class="btn btn-line btn-sm" type="button" data-ex-hint aria-expanded="false" aria-controls="st-ex-hint">Indice</button></div>
      <p class="st-ex-hint" id="st-ex-hint" hidden>${esc(ex.hint || '')}</p>
      <p class="st-ex-res" data-ex-res aria-live="polite"></p></div>
      <button class="gl-icon-btn st-ex-x" type="button" data-ex-close aria-label="Fermer l’exercice" data-tip="Fermer l’exercice"><svg width="16" height="16" aria-hidden="true"><use href="#i-close"/></svg></button>`;
    paintExResult();
  }
  function paintExResult() {
    const box = $('[data-st-ex]'), out = box && $('[data-ex-res]', box); if (!out) return;
    box.dataset.state = exState ? (exState.ok ? 'ok' : 'ko') : '';
    out.innerHTML = exState ? `<span class="st-ex-mark" aria-hidden="true">${exState.ok ? '✓' : '✗'}</span> ${exState.ok ? '<b>Réussi.</b> ' : ''}${esc(exState.text)}` : '';
  }
  function checkExercise(quiet) {
    const X = root.GLStudioExercises; if (!X || !exercise || !doc) return;
    try { exState = X.check(exercise, ctx); } catch (e) { exState = { ok: false, text: 'Vérification impossible : ' + e.message }; }
    paintExResult();
    if (!quiet && exState.ok) toast({ title: 'Exercice réussi : ' + exercise.title, body: 'Vérifié par le calcul, pas par une réponse tapée.', state: 'success' });
  }

  /* ------------------------------------------------------------ preferences of this tab */
  function pref(k, v) {
    let p = {};
    try { p = JSON.parse(sessionStorage.getItem(PREF) || '{}') || {}; } catch (e) { /* */ }
    if (v === undefined) return p[k];
    p[k] = v; try { sessionStorage.setItem(PREF, JSON.stringify(p)); } catch (e) { /* */ }
    return v;
  }

  /* ------------------------------------------------------------ wiring */
  function wire() {
    app.addEventListener('click', e => {
      const t = e.target;
      let b;
      if ((b = t.closest('[data-st-mission]'))) missionMenu(b);
      else if ((b = t.closest('[data-st-variant]'))) variantMenu(b);
      else if ((b = t.closest('[data-st-mode]'))) setMode(b.dataset.stMode);
      else if (t.closest('[data-st-undo]')) undo();
      else if (t.closest('[data-st-redo]')) redo();
      else if ((b = t.closest('[data-st-more]'))) moreMenu(b);
      else if (t.closest('[data-ex-check]')) checkExercise();
      else if ((b = t.closest('[data-ex-hint]'))) { const h = $('#st-ex-hint'); h.hidden = !h.hidden; b.setAttribute('aria-expanded', String(!h.hidden)); }
      else if (t.closest('[data-ex-close]')) { exercise = null; exState = null; paintExercise(); }
      else if ((b = t.closest('[data-st-action]'))) { runAction(b.dataset.stAction); setTimeout(paintToolbar, 50); }
      else if ((b = t.closest('[data-st-export]'))) exportMenu(b);
      else if ((b = t.closest('[data-view-tab]'))) showView(b.dataset.viewTab);
      else if ((b = t.closest('[data-panel-tab]'))) showPanel(b.dataset.panelTab);
      else if ((b = t.closest('[data-panels-fold]'))) { const p = $('.st-panels'); p.dataset.folded = String(p.dataset.folded !== 'true'); b.setAttribute('aria-expanded', String(p.dataset.folded !== 'true')); pref('folded', p.dataset.folded); if (viewInst && viewInst.resize) viewInst.resize(); }
      else if ((b = t.closest('[data-template]'))) openTemplate(b.dataset.template);
      else if (t.closest('[data-gal-close]')) closeGallery();
    });
    app.addEventListener('keydown', e => {
      const tabs = e.target.closest('[data-st-panel-tabs]');
      if (tabs && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        const l = sortedPanels().map(p => p.id), i = l.indexOf(panelId);
        showPanel(l[(i + (e.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length]);
        const nb = $(`[data-panel-tab="${CSS.escape(panelId)}"]`); if (nb) nb.focus();
        e.preventDefault();
      }
      if (e.key === 'Escape' && app.dataset.gallery === 'true' && doc) { closeGallery(); e.preventDefault(); }
      if (e.key === 'Enter' && e.target.matches('tr[data-check-module]')) select(e.target.dataset.checkModule);
    });
    const C = root.GLCommands;
    if (C) {
      C.register({ id: 'atelier.undo', title: 'Annuler', group: 'Actions', shortcut: 'mod+z', when: () => !!(hist && hist.canUndo()), run: undo });
      C.register({ id: 'atelier.redo', title: 'Rétablir', group: 'Actions', shortcut: 'mod+shift+z', when: () => !!(hist && hist.canRedo()), run: redo });
      C.register({ id: 'atelier.redo-y', title: 'Rétablir', group: 'Actions', shortcut: 'mod+y', bindKey: true, when: () => !!(hist && hist.canRedo()), run: redo });
      C.register({ id: 'atelier.view', title: 'Vue suivante (Plan, 3D, Carte, Liaison)', group: 'Actions', shortcut: 'v', when: () => !!doc && views.size > 1, run: nextView });
      C.register({ id: 'atelier.new', title: 'Nouvelle mission dans l’Atelier', group: 'Actions', keywords: 'gabarit créer page blanche', run: openGallery });
      C.register({ id: 'atelier.mode.guide', title: 'Atelier : mode Guidé', group: 'Actions', keywords: 'guidé scènes débutant', when: () => !!doc, run: () => setMode('guide') });
      C.register({ id: 'atelier.mode.ingenieur', title: 'Atelier : mode Ingénieur', group: 'Actions', keywords: 'ingénieur paramètres', when: () => !!doc, run: () => setMode('ingenieur') });
      C.register({ id: 'atelier.export', title: 'Exporter la mission (fichier .json)', group: 'Actions', keywords: 'télécharger sauvegarder json', when: () => !!doc, run: exportJSON });
      C.register({ id: 'atelier.code', title: 'Copier le code de la mission', group: 'Actions', keywords: 'partager whatsapp code', when: () => !!doc, run: exportCode });
      C.register({ id: 'atelier.import', title: 'Importer une mission (fichier ou code)', group: 'Actions', keywords: 'ouvrir charger', run: importFile });
      S().MODULES.forEach((m, i) => { if (i < 9) C.register({ id: 'atelier.module.' + m.id, title: 'Module ' + m.label, group: 'Actions', shortcut: String(i + 1), when: () => !!doc && mode === 'ingenieur', run: () => select(m.id) }); });
      const env = () => ({ GL_MISSIONS: root.GL_MISSIONS, GLMission: root.GLMission, GLStudioModel: S() });
      T().list(env()).forEach(t => C.register({ id: 'atelier.template.' + t.id, title: 'Gabarit : ' + t.title + (t.subtitle ? ' · ' + t.subtitle : ''), group: 'Missions', keywords: 'gabarit atelier ' + t.id + ' ' + t.label, run: () => openTemplate(t.id) }));
    }
    root.addEventListener('storage', e => {
      if (e.key === (root.GLOpenMission && root.GLOpenMission.INBOX)) takeInbox();
      if (e.key === S().KEY && !ephemeral) {
        const s = readJSON(S().KEY); if (!s || !s.docs) return;
        store = Object.assign(store, { docs: Object.fromEntries(Object.entries(s.docs).map(([k, d]) => [k, S().normalize(d)])) });
        const other = doc && store.docs[doc.id];
        // another tab edited this mission: take its version if ours has no edit of its own since
        if (other && hist && !hist.canUndo() && String(other.updated) > String(doc.updated)) { doc = other; hist.reset(doc); evaluate(); emit('change', state()); }
        renderAll();
      }
    });
    // the view follows its box (rail, inspector or bottom panels folded, window resized), at most once per frame
    let rq = 0; const resized = () => { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; if (viewInst && viewInst.resize) viewInst.resize(); }); };
    if (root.ResizeObserver && $('[data-st-view]')) new ResizeObserver(resized).observe($('[data-st-view]')); else addEventListener('resize', resized);
  }

  /* ------------------------------------------------------------ start */
  function start() {
    if (started) return api;
    app = $('[data-st-app]'); if (!app || !S() || !T()) return null;
    params = root.GLStudioApply ? root.GLStudioApply.parse(location.search, S()) : { apply: [] };
    embed = !!params.embed; ephemeral = !!params.demo;
    if (embed) app.dataset.embed = 'true';
    if (embed && root.parent === root) document.documentElement.classList.add('st-embed-top');
    store = loadStore();
    registerVerifs();
    started = true;
    wire();
    const prof = root.GLProfile ? root.GLProfile.get() : {};
    mode = params.mode || pref('mode') || (prof.depth === 'decouverte' ? 'guide' : 'ingenieur');
    app.dataset.mode = mode;
    panelId = pref('panel') || 'verifs';
    // compact (window under 760 px high, or a phone): the bottom panels start folded, the view keeps the room
    const compact = !!(root.matchMedia && matchMedia('(max-height: 760px), (max-width: 767px)').matches);
    const fp = pref('folded');
    if (fp === 'true' || (fp == null && compact && !embed)) { const p = $('.st-panels'); if (p) { p.dataset.folded = 'true'; const f = $('[data-panels-fold]'); if (f) f.setAttribute('aria-expanded', 'false'); } }
    wireGrip();
    if (pref('panelH') != null) setPanelH(+pref('panelH'), { unfold: false });
    if (params.ex && root.GLStudioExercises) {
      exercise = root.GLStudioExercises.get(params.ex);
      if (!exercise) toast({ title: 'Exercice inconnu : « ' + params.ex + ' »', state: 'error' });
    }
    // which mission?
    let opened = false;
    if (params.demo) opened = openTemplate(params.t && T().resolve(params.t) !== 'blank' ? params.t : 'fleuve', { noSave: true, quiet: true });
    else if (exercise && !params.m && !params.t) opened = openExercise(exercise);
    else if (params.m && store.docs[params.m]) { openDoc(store.docs[params.m], { variant: params.v }); opened = true; }
    else if (params.m && T().list({ GL_MISSIONS: root.GL_MISSIONS, GLMission: root.GLMission, GLStudioModel: S() }).some(t => t.id === T().resolve(params.m))) opened = openTemplate(params.m, { variant: params.v, quiet: true });
    else if (params.t) { opened = openTemplate(params.t, { variant: params.v, quiet: !!params.apply.length }); if (!opened) toast({ title: 'Gabarit inconnu : « ' + params.t + ' »', body: 'Choisis un point de départ dans la liste.', state: 'error' }); }
    else if (params.m) toast({ title: 'Mission introuvable sur cet appareil', body: 'Elle a peut-être été créée sur un autre appareil : importe son fichier ou son code.', state: 'error' });
    if (!opened && !params.t && !params.m && store.current && store.docs[store.current]) { openDoc(store.docs[store.current], { variant: params.v }); opened = true; }
    if (opened && params.v && doc.variants[params.v] && params.v !== vk) switchVariant(params.v);
    // values from the address
    if (params.error) toast({ title: 'Réglage refusé', body: params.error + ' Aucune valeur de l’adresse n’a été appliquée.', state: 'error' });
    else if (params.apply.length && doc) for (const a of params.apply) receive(a.path, a.value, { lesson: params.lesson, why: params.why, from: params.from });
    if (doc) takeInbox();
    if (params.inbox && doc) select('need');
    if (params.from && !embed) paintFrom(params.from);
    paintToolbar(); paintPanelTabs();
    if (doc) { showView(pickView(params.vue)); showPanel(panels.has(panelId) ? panelId : 'verifs', { keepFold: true }); renderAll(); phoneSheet(); }
    else { app.dataset.empty = 'true'; renderAll(); showPanel('verifs', { keepFold: true }); openGallery(); }
    if (exercise) {
      paintExercise();
      // once checked, the verdict follows the edits (cheap checks only; a flight is checked on demand)
      let t = 0;
      ctx.on('change', () => { if (!exState || !exercise || !exercise.check || exercise.check.kind === 'sim') return; clearTimeout(t); t = setTimeout(() => checkExercise(true), 120); });
    }
    embedHandshake();
    return api;
  }
  function paintFrom(from) {
    const bar = $('[data-st-from]'); if (!bar || !/^[\w./-]+\.html([?#][\w=&.%-]*)?$/.test(from)) return;
    const href = root.GLShell ? root.GLShell.url(from) : from;
    bar.hidden = false;
    bar.innerHTML = `<a class="st-from-link" href="${esc(href)}"><svg width="14" height="14" aria-hidden="true"><use href="#i-back"/></svg>Revenir à la page précédente</a>`;
  }

  const api = {
    registerView, registerPanel, registerAction, start, ctx,
    // internal API for rail.js, inspector-studio.js and guided.js
    get doc() { return doc; }, get variant() { return vk; }, get evaluation() { return evaluation; }, get prevEvaluation() { return prevEval; },
    get lastChange() { return lastChange; }, get mode() { return mode; }, get selection() { return selection; }, get ephemeral() { return ephemeral; },
    docs: docsList, openDoc: id => { if (store.docs[id]) openDoc(store.docs[id]); }, openTemplate, openGallery, switchVariant, duplicateVariant,
    select, setMode, set, undo, redo, fmtParam, fr, toast, runAction, hasAction: id => actions.has(id), views: () => sortedViews(),
  };
  root.GLStudio = api;
})(window);
