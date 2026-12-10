/* SenSpaceLab v7 — the Salle des missions (missions.html), lot E, agent E1. Plan docs/11_refonte_v7.md §5.1 and §6.
 * Orchestrates: the rail (js/missions/rail.js), four views of the same data (globe, wall, table, registry ; V),
 * the mission sheet of E2 (GLMissionSheet, guarded), the comparison of E2 (GLMissionCompare, guarded, with a local
 * fallback), the inspector (main courante, « Depuis ta dernière visite », Ce qu’on ne sait pas, Questions ouvertes,
 * Sources, Ouvrir dans l’Atelier) and the replay clock of the status bar.
 * Address: ?m=<id>&v=globe|mur|tableau|registre&lecture=recit|dossier&etape=1..8&cmp=<id>,<id> ; v6 anchors
 * #gaindesat-1a|gaindesat-1b|constellation|ndox|gaal|lycees (constellation -> constellation-securite, ndox -> ndox-net).
 * Device storage: senspacelab.missions.pins.v1 (pinned ids), senspacelab.missions.filter.v1 ({ sector }).
 * Keys (GLCommands, AZERTY-safe): V view · X select · C compare · E pin · F filter · S sources · Q questions ·
 * ← → previous / next step of the open sheet · Échap close. Digits 1 to 8 and D are registered by the sheet (E2).
 */
(function () {
  'use strict';
  const app = document.querySelector('[data-mx]');
  if (!app) return;
  const W = window;
  const $ = (s, r = app) => r.querySelector(s);
  const $$ = (s, r = app) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const url = p => (W.GLShell && W.GLShell.url ? W.GLShell.url(p) : p);
  const DATA = W.GL_MISSIONS || { missions: [] };
  const SOURCES = (W.GL_SOURCES && W.GL_SOURCES.sources) || {};
  const T = W.GLMissionsTable, CSV = W.GLMissionsCSV;
  const fr = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
  const sourceHref = id => url('sources.html#s-' + id);
  const reduced = () => (W.GLMotion ? W.GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced') || document.documentElement.classList.contains('static');
  const narrow = () => W.matchMedia('(max-width: 1023px)').matches;
  const toast = (title, state, extra) => (W.GLToast ? W.GLToast.show(Object.assign({ title, state: state || 'success' }, extra || {})) : null);
  const VIEWS = ['globe', 'mur', 'tableau', 'registre'];
  const VIEW_LABEL = { globe: 'Globe', mur: 'Mur', tableau: 'Tableau', registre: 'Registre' };
  const ALIASES = { constellation: 'constellation-securite', ndox: 'ndox-net' };
  const LESSON = 'Un CubeSat national sert surtout à collecter des données au sol, à recevoir des balises et à former une équipe ; pour l’imagerie, des satellites gratuits font déjà mieux.';
  const BUILD = (document.querySelector('meta[name="gl-build-date"]') || {}).content || DATA.checked;
  const K_PINS = 'senspacelab.missions.pins.v1', K_FILTER = 'senspacelab.missions.filter.v1';
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };

  /* ------------------------------------------------------------------ the missions */
  function shortName(m) { return m.studio && m.studio.name ? m.studio.name.replace(/\s*\(.*\)$/, '') : m.title; }
  function readMine() {
    let v2 = null;
    try { v2 = JSON.parse(localStorage.getItem('senspacelab.studio.v2') || 'null'); } catch (e) { v2 = null; }
    const docs = v2 && typeof v2 === 'object' ? (Array.isArray(v2) ? v2 : Array.isArray(v2.missions) ? v2.missions : Array.isArray(v2.docs) ? v2.docs : Object.values(v2.missions || v2.docs || {})) : [];
    return docs.filter(d => d && typeof d === 'object' && d.id).map(d => {
      const variant = (d.variants && (d.variants[d.active] || d.variants.A)) || null;
      return { id: 'mine-' + d.id, docId: String(d.id), group: 'mine', status: 'mine', label: 'Conçue sur cet appareil', title: d.name || 'Mission sans nom', short: d.name || 'Mission sans nom',
        sector: d.need && d.need.sector, variant, checked: (d.updated || d.created || '').slice(0, 10) || null, href: 'atelier.html?m=' + encodeURIComponent(d.id), log: [], steps: {}, mine: true };
    });
  }
  let ALL = [];
  function loadMissions() {
    ALL = (DATA.missions || []).map(m => Object.assign(m, { short: m.short || shortName(m) })).concat(readMine());
  }
  loadMissions();
  const byId = id => ALL.find(m => m.id === id) || null;
  const env = W;
  const factsOf = m => T.facts(m, env);

  /* ------------------------------------------------------------------ state */
  const st = { view: 'globe', open: null, reading: null, step: null, cmp: [], focus: null, sel: new Set(), pins: new Set(store.get(K_PINS, [])), filter: Object.assign({ sector: null, q: '' }, { sector: (store.get(K_FILTER, {}) || {}).sector || null }) };
  const visible = () => ALL.filter(m => (!st.filter.sector || m.sector === st.filter.sector) && (!st.filter.q || norm([m.title, m.subtitle, m.label, m.id].join(' ')).includes(norm(st.filter.q))));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function readURL() {
    const p = new URLSearchParams(location.search);
    let m = p.get('m');
    const h = decodeURIComponent(location.hash.slice(1));
    if (!m && h) { const id = ALIASES[h] || h; if (byId(id)) m = id; }
    if (m) m = ALIASES[m] || m;
    const v = p.get('v');
    return {
      open: m && byId(m) ? m : null,
      view: VIEWS.includes(v) ? v : (narrow() ? 'mur' : 'globe'),
      reading: ['recit', 'dossier'].includes(p.get('lecture')) ? p.get('lecture') : null,
      step: /^[1-8]$/.test(p.get('etape') || '') ? +p.get('etape') : null,
      cmp: (p.get('cmp') || '').split(',').map(x => ALIASES[x] || x).filter(byId),
      hadHash: !!h,
    };
  }
  function query() {
    const p = new URLSearchParams();
    if (st.open) p.set('m', st.open);
    if (st.view !== (narrow() ? 'mur' : 'globe') || !st.open) p.set('v', st.view);
    if (st.open && st.reading) p.set('lecture', st.reading);
    if (st.open && st.step) p.set('etape', String(st.step));
    if (st.cmp.length) p.set('cmp', st.cmp.join(','));
    return '?' + p.toString().replace(/%2C/g, ',');
  }
  function writeURL(push) {
    const q = query();
    if (q === location.search && !location.hash) return;
    try { history[push ? 'pushState' : 'replaceState'](null, '', q); } catch (e) { /* file:// in some browsers */ }
  }

  /* ------------------------------------------------------------------ shared context for the modules */
  const canvas = $('[data-canvas]'), sheetHost = $('[data-sheet-host]'), cmpHost = $('[data-compare-host]');
  const inspBody = $('[data-insp-body]');
  const ctx = {
    missions: () => ALL, visible,
    current: () => st.open || st.focus,
    selection: () => st.sel, pins: () => st.pins, sources: SOURCES, sourceHref, fr, url, lesson: LESSON,
    filter: () => st.filter,
    setFilter(f) { Object.assign(st.filter, f); store.set(K_FILTER, { sector: st.filter.sector }); refresh(); },
    resetFilter() { ctx.setFilter({ q: '', sector: null }); },
    open: (id, src) => openMission(id, { src }),
    pick: id => openMission(id, { fly: true }),
    focus: (id, o) => setFocus(id, o),
    peek, menu: menuFor,
    atelierHref: () => url('atelier.html'),
    rows: () => visible().map(factsOf),
    toggleSelect: (id, on) => toggleSel(id, on),
    compare: () => compareSelection(),
    exportCSV: rows => exportCSV(rows),
    checkedFr: fr(DATA.checked), today: BUILD, todayLabel: 'aujourd’hui (' + fr(BUILD) + ')',
  };

  /* ------------------------------------------------------------------ replay clock (status bar « horloge de mission ») */
  let clock = null, clockTimer = null;
  const RATES = [60, 600, 3600, 21600];
  if (W.GLReplayClock) {
    try {
      const TL = W.GL_TLES || [];
      const start = Date.UTC(2025, 0, 1), end = Date.UTC(2025, 11, 31, 23, 59);
      clock = W.GLReplayClock.create({ start, end, rate: 600, loop: true });
      clock.set(W.GLReplayClock.sameDayIn2025(Date.parse(BUILD + 'T12:00:00Z') || Date.now()));
      if (!TL.length) clock = null;
    } catch (e) { clock = null; }
  }
  ctx.clock = clock;
  function clockText() {
    if (!clock) return '';
    const d = new Date(clock.now());
    const p = n => String(n).padStart(2, '0');
    return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
  }
  function buildStatus() {
    if (!W.GLShell || !W.GLShell.status) return;
    const main = document.createElement('span');
    main.className = 'mx-sb';
    main.innerHTML = clock ? `<span class="mx-sb-clock" data-tip="Horloge unique du globe : le même jour de 2025, TLE publiés"><span class="mx-sb-long">Rejeu </span><time data-clock>${clockText()}</time></span>
      <button class="gl-sb-btn" type="button" data-clock-play aria-pressed="false"><svg width="14" height="14" aria-hidden="true"><use href="#i-play"/></svg><span>Lire</span></button>
      <button class="gl-sb-btn" type="button" data-clock-rate aria-label="Vitesse du rejeu">×${clock.rate || 600}</button>
      <button class="gl-sb-btn" type="button" data-clock-today aria-label="Ce jour-là, en 2025"><span>Ce jour-là<span class="mx-sb-long">, en 2025</span></span></button>` : '<span>Rejeu indisponible</span>';
    W.GLShell.status('main', main);
    const end = document.createElement('span');
    end.className = 'mx-sb-end';
    end.innerHTML = `<span data-sb-count></span> · vérifié le ${esc(fr(DATA.checked))}`;
    W.GLShell.status('end', end);
    app.addEventListener('click', e => {
      if (!clock) return;
      if (e.target.closest('[data-clock-play]')) { if (clock.playing) clock.pause(); else clock.play(); syncClock(); }
      else if (e.target.closest('[data-clock-rate]')) { const i = (RATES.indexOf(clock.rate) + 1) % RATES.length; clock.setRate(RATES[i]); syncClock(); }
      else if (e.target.closest('[data-clock-today]')) { clock.set(W.GLReplayClock.sameDayIn2025(Date.now())); syncClock(); }
    });
  }
  function syncClock() {
    if (!clock) return;
    const t = $('[data-clock]'), b = $('[data-clock-play]'), r = $('[data-clock-rate]');
    if (t) t.textContent = clockText();
    if (b) { b.setAttribute('aria-pressed', String(!!clock.playing)); b.innerHTML = `<svg width="14" height="14" aria-hidden="true"><use href="#i-${clock.playing ? 'pause' : 'play'}"/></svg><span>${clock.playing ? 'Pause' : 'Lire'}</span>`; }
    if (r) r.textContent = '×' + clock.rate;
    clearInterval(clockTimer);
    if (clock.playing) clockTimer = setInterval(() => { if (!document.hidden) { const x = $('[data-clock]'); if (x) x.textContent = clockText(); } }, 1000);
  }

  /* ------------------------------------------------------------------ views */
  const views = {};
  function ensureView(v) {
    if (views[v]) return views[v];
    const host = $(`[data-view-host="${v}"]`);
    try {
      if (v === 'globe' && W.GLMissionsGlobe) views[v] = W.GLMissionsGlobe.mount(host, ctx);
      else if (v === 'mur' && W.GLMissionsWall) views[v] = W.GLMissionsWall.mount(host, ctx);
      else if (v === 'tableau' && T) views[v] = T.mount(host, ctx);
      else if (v === 'registre' && W.GLMissionsRegistry) views[v] = W.GLMissionsRegistry.mount(host, ctx);
    } catch (e) { host.innerHTML = `<div class="gl-empty"><h3>Cette vue n’a pas pu s’afficher</h3><p>${esc(e.message)}</p></div>`; setTimeout(() => { throw e; }); }
    return views[v] || null;
  }
  function showCanvas() {
    const sheet = !!st.open, cmp = !sheet && st.cmp.length > 0;
    VIEWS.forEach(v => { $(`[data-view-host="${v}"]`).hidden = sheet || cmp || v !== st.view; });
    sheetHost.hidden = !sheet;
    cmpHost.hidden = !cmp;
    app.dataset.view = st.view;
    app.dataset.mode = sheet ? 'sheet' : cmp ? 'compare' : 'view';
    if (!sheet && !cmp) drawer(null);
    $$('[data-view-btn]').forEach(b => b.setAttribute('aria-pressed', String(!sheet && !cmp && b.dataset.viewBtn === st.view)));
    if (!sheet && !cmp) ensureView(st.view);
    if (views.globe) { if (!sheet && !cmp && st.view === 'globe') views.globe.resume(); else views.globe.pause(); }
  }
  function setView(v) {
    if (!VIEWS.includes(v)) return;
    if (st.open) closeSheet({ silent: true });
    if (st.cmp.length) closeCompare({ silent: true });
    st.view = v;
    showCanvas();
    refresh();
    writeURL(false);
  }
  $('[data-views]').addEventListener('click', e => { const b = e.target.closest('[data-view-btn]'); if (b) setView(b.dataset.viewBtn); });

  /* ------------------------------------------------------------------ rail */
  const railEl = $('[data-rail]');
  const rail = W.GLMissionsRail ? W.GLMissionsRail.mount(railEl, ctx) : null;

  /* ------------------------------------------------------------------ a mission takes the room (S3)
   * While a sheet or the comparison is open (wide screens), the rail and the inspector step aside: the sheet gets the
   * width and ONE scroll. The toolbar buttons (and Ctrl \ / Ctrl .) then open them as drawers over the sheet, on demand;
   * the remembered layout of the room (GLInspector, sessionStorage) is not touched. */
  const focusMode = () => !narrow() && (app.dataset.mode === 'sheet' || app.dataset.mode === 'compare');
  function drawer(which) {
    if (which === 'rail' || which === 'insp') {
      const k = which === 'rail' ? 'railDrawer' : 'inspDrawer', open = app.dataset[k] !== 'open';
      delete app.dataset.railDrawer; delete app.dataset.inspDrawer;
      if (open) app.dataset[k] = 'open';
      const panel = which === 'rail' ? railEl : $('[data-insp]');
      if (open) { const f = panel.querySelector(which === 'rail' ? '[data-mission][aria-current="true"], [data-mission]' : 'summary, button, a'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); }
      return open;
    }
    delete app.dataset.railDrawer; delete app.dataset.inspDrawer;
    return false;
  }
  app.addEventListener('click', e => {
    if (!focusMode()) return;
    const t = e.target.closest('[data-rail-toggle], [data-inspector-toggle]');
    if (t) { e.stopPropagation(); drawer(t.matches('[data-rail-toggle]') ? 'rail' : 'insp'); return; }
    // a click on the sheet closes an open drawer
    if ((app.dataset.railDrawer || app.dataset.inspDrawer) && e.target.closest('[data-canvas]')) drawer(null);
  }, true);
  W.addEventListener('keydown', e => {
    if (!focusMode()) return;
    if (e.key === 'Escape' && (app.dataset.railDrawer || app.dataset.inspDrawer) && !layerOpen()) { e.stopImmediatePropagation(); e.preventDefault(); drawer(null); return; }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const which = e.code === 'Backslash' || e.key === '\\' ? 'rail' : e.code === 'Period' || e.key === '.' ? 'insp' : null;
    if (!which) return;
    e.preventDefault(); e.stopImmediatePropagation(); drawer(which);
  }, true);

  /* ------------------------------------------------------------------ focus, selection, pins */
  function setFocus(id, o = {}) {
    if (!byId(id)) return;
    if (st.focus === id && o.quiet) return;
    st.focus = id;
    renderInspector();
    if (!o.quiet) refresh();
  }
  function targetId() {
    const a = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-mission]');
    return (a && byId(a.dataset.mission) && a.dataset.mission) || st.open || st.focus;
  }
  function toggleSel(id, on) {
    if (!byId(id)) return;
    const want = on == null ? !st.sel.has(id) : on;
    if (want) st.sel.add(id); else st.sel.delete(id);
    refresh();
  }
  function togglePin(id) {
    const m = byId(id); if (!m) return;
    const was = st.pins.has(id);
    if (was) st.pins.delete(id); else st.pins.add(id);
    store.set(K_PINS, [...st.pins]);
    refresh();
    toast(was ? `${m.short} n’est plus épinglée` : `${m.short} épinglée en haut de la liste`, 'success', { undo: () => togglePin(id) });
  }
  function syncSelbar() {
    const n = st.sel.size, bar = $('[data-selbar]');
    bar.hidden = !n;
    $('[data-sel-count]').textContent = `${n} sélectionnée${n > 1 ? 's' : ''}`;
    $('[data-compare]').disabled = n < 2;
  }
  $('[data-sel-clear]').addEventListener('click', () => { st.sel.clear(); refresh(); });
  $('[data-compare]').addEventListener('click', () => compareSelection());

  /* ------------------------------------------------------------------ opening a mission */
  let sheet = null, flying = 0;
  function crumb() {
    const m = st.open ? byId(st.open) : null, c = $('[data-crumb]');
    const label = m ? m.short : st.cmp.length ? 'Comparaison' : VIEW_LABEL[st.view];
    c.textContent = label;
    $('[data-crumb-sep]').hidden = false;
  }
  function openMission(id, o = {}) {
    const m = byId(id); if (!m) return;
    if (narrow()) app.dataset.railOpen = 'false';
    drawer(null);
    if ((o.fly || (st.view === 'globe' && !st.open)) && views.globe && views.globe.has(id) && !reduced() && !o.noFly) {
      const my = ++flying;
      st.focus = id; renderInspector(); refresh();
      views.globe.flyTo(id).then(ok => { if (my === flying && ok !== false) openSheet(id, o); });
      return;
    }
    openSheet(id, o);
  }
  function openSheet(id, o = {}) {
    if (W.GLFullscreen && W.GLFullscreen.isOpen()) W.GLFullscreen.close({ now: true }); // a mission picked on the full-screen globe: show its sheet
    const m = byId(id); if (!m) return;
    const prev = st.open;
    if (sheet) { try { sheet.destroy(); } catch (e) { /* */ } sheet = null; }
    st.open = id; st.focus = id;
    if (o.reading !== undefined) st.reading = o.reading;
    if (o.step !== undefined) st.step = o.step;
    if (!o.keepStep && prev !== id && o.step === undefined) st.step = null;
    if (st.cmp.length && !o.fromCompare) st.cmp = [];
    sheetHost.innerHTML = '';
    showCanvas();
    const inner = document.createElement('div');
    inner.className = 'mx-sheet-in';
    sheetHost.appendChild(inner);
    if (W.GLMissionSheet && !m.mine) {
      try {
        sheet = W.GLMissionSheet.mount(inner, id, {
          reading: st.reading || undefined, step: st.step || undefined,
          onClose: () => closeSheet(),
          onStep: n => { st.step = n; writeURL(false); },
          onReading: r => { st.reading = r; writeURL(false); },
          onCompare: cid => { st.sel.add(cid); compareSelection(); },
          headingLevel: 2,
        });
      } catch (e) { sheet = null; fallbackSheet(inner, m); setTimeout(() => { throw e; }); }
    } else fallbackSheet(inner, m);
    sheetHost.scrollTop = 0;
    animateOpen(o.src, sheetHost);
    crumb(); renderInspector(); refresh();
    writeURL(!o.noPush && prev !== id);
    const h = sheetHost.querySelector('h2, h1');
    if (h && !o.keepFocus) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function closeSheet(o = {}) {
    if (!st.open) return;
    flying++;
    const id = st.open;
    if (sheet) { try { sheet.destroy(); } catch (e) { /* */ } sheet = null; }
    sheetHost.innerHTML = '';
    st.open = null; st.step = null;
    showCanvas(); crumb(); renderInspector(); refresh();
    if (o.silent) return;
    writeURL(true);
    const back = app.querySelector(`.mx-rail [data-mission="${CSS.escape(id)}"]`) || app.querySelector(`[data-view-host="${st.view}"] [data-mission="${CSS.escape(id)}"]`);
    if (back) back.focus({ preventScroll: false });
    if (views.globe && st.view === 'globe') views.globe.home();
  }
  function animateOpen(src, host) {
    if (!host.animate) return;
    if (reduced() || !src || !src.getBoundingClientRect || !src.isConnected) { host.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 }); return; }
    const a = src.getBoundingClientRect(), b = host.getBoundingClientRect();
    if (!a.width || !b.width) return;
    host.animate([
      { transformOrigin: 'top left', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${Math.max(0.05, a.height / b.height)})`, opacity: 0.5 },
      { transformOrigin: 'top left', transform: 'none', opacity: 1 },
    ], { duration: 320, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
  }

  /* a sheet without E2's module (or one of your missions): what the data says, nothing invented */
  const STEP_NAMES = { need: 'Besoin', users: 'Usagers', requirements: 'Exigences', architecture: 'Architecture', orbitGround: 'Orbite et sol', budgets: 'Budgets', operations: 'Opérations et produits', impact: 'Impact' };
  function storyText(m, s) {
    return String(s || '').replace(/\{\{([\w-]+)\}\}/g, (all, k) => {
      const r = T.rowOf(m, k) || ((m.steps.need && m.steps.need.facts) || []).find(f => f.id === k);
      if (!r) return '…';
      let v = r.calc ? T.run(r.calc, m, env) : r.value;
      if (typeof v !== 'number') return r.text || '…';
      const d = r.digits != null ? r.digits : (r.calc && r.calc.digits != null ? r.calc.digits : (Number.isInteger(v) ? 0 : 1));
      return T.num(v, d) + (r.unit ? ' ' + r.unit : '');
    });
  }
  function fallbackSheet(el, m) {
    const steps = Object.keys(STEP_NAMES).filter(k => m.steps && m.steps[k]);
    el.innerHTML = `<header class="mx-fs-head">
        <p class="mx-fs-meta"><span class="status" data-status="${esc(m.status)}">${esc(m.label)}</span>${m.checked ? ` <span class="mx-checked">vérifié le ${esc(fr(m.checked))}</span>` : ''}</p>
        <h2 class="mx-fs-title">${esc(m.title)}</h2>
        ${m.lead || m.summary ? `<p class="mx-fs-lead">${esc(m.lead || m.summary)}</p>` : ''}
        ${m.statusLine ? `<p class="mx-fs-line">${esc(m.statusLine)}</p>` : ''}
        <p class="mx-fs-actions"><button class="btn btn-sm btn-line" type="button" data-fs-close>Fermer</button>${atelierLink(m) ? ` <a class="btn btn-sm" href="${esc(atelierLink(m).href)}">${esc(atelierLink(m).label)}</a>` : ''}</p>
      </header>
      ${m.mine ? '<p class="mx-fs-story">Cette mission vit dans l’Atelier de cet appareil : ses grandeurs, ses vérifications et son vol s’y trouvent.</p>' : ''}
      <ol class="mx-fs-steps">${steps.map((k, i) => `<li><h3><span class="mx-fs-n">${String(i + 1).padStart(2, '0')}</span> ${STEP_NAMES[k]}</h3><p class="mx-fs-story">${esc(storyText(m, m.steps[k].story))}</p></li>`).join('')}</ol>`;
    el.querySelector('[data-fs-close]').addEventListener('click', () => closeSheet());
  }

  /* ------------------------------------------------------------------ comparison */
  function compareSelection() {
    let ids = [...st.sel];
    if (ids.length < 2 && st.open && !ids.includes(st.open)) ids = [st.open].concat(ids);
    if (ids.length < 2) { toast('Sélectionne au moins deux missions (touche X), puis Comparer (C).', 'info'); return; }
    openCompare(ids.slice(0, 4));
  }
  let cmpInst = null;
  function openCompare(ids, o = {}) {
    if (st.open) closeSheet({ silent: true });
    if (cmpInst) { try { cmpInst.destroy(); } catch (e) { /* */ } cmpInst = null; }
    st.cmp = ids;
    cmpHost.innerHTML = '';
    showCanvas(); crumb();
    const inner = document.createElement('div'); inner.className = 'mx-compare-in'; cmpHost.appendChild(inner);
    if (W.GLMissionCompare) {
      try { cmpInst = W.GLMissionCompare.mount(inner, ids, { onClose: () => closeCompare() }); }
      catch (e) { cmpInst = null; fallbackCompare(inner, ids); setTimeout(() => { throw e; }); }
    } else fallbackCompare(inner, ids);
    animateOpen(null, cmpHost);
    refresh(); writeURL(!o.noPush);
    const h = cmpHost.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function closeCompare(o = {}) {
    if (!st.cmp.length) return;
    if (cmpInst) { try { cmpInst.destroy(); } catch (e) { /* */ } cmpInst = null; }
    st.cmp = []; cmpHost.innerHTML = '';
    showCanvas(); crumb(); refresh();
    if (!o.silent) writeURL(true);
  }
  function fallbackCompare(el, ids) {
    const fs = ids.map(id => factsOf(byId(id)));
    const cols = T.COLUMNS.filter(c => c.key !== 'title');
    el.innerHTML = `<header class="mx-cmp-head"><h2>Comparer ${fs.length} missions</h2><p>Mêmes grandeurs, mêmes moteurs. « non publié » reste « non publié ».</p>
        <button class="btn btn-sm btn-line" type="button" data-cmp-close>Fermer</button></header>
      <div class="mx-table-wrap"><table class="mx-table mx-cmp-table"><thead><tr><th scope="col">Grandeur</th>${fs.map(f => `<th scope="col"><button type="button" class="mx-tb-open" data-open="${esc(f.id)}">${esc(f.title)}</button></th>`).join('')}</tr></thead>
      <tbody>${cols.map(c => `<tr><th scope="row">${esc(c.label)}${c.unit ? ` <span class="mx-unit">${esc(c.unit)}</span>` : ''}</th>${fs.map(f => `<td>${c.key === 'status' ? `<span class="status" data-status="${esc(f.status)}">${esc(f.label)}</span>` : T.cellHTML(f.cells[c.key], SOURCES)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    el.querySelector('[data-cmp-close]').addEventListener('click', () => closeCompare());
    el.addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) openSheet(b.dataset.open, { src: b }); });
  }

  /* ------------------------------------------------------------------ inspector */
  function atelierLink(m) {
    if (!m) return null;
    if (m.mine) return { href: url(m.href), label: 'Ouvrir dans l’Atelier' };
    if (m.status === 'imagined') return { href: url('atelier.html?t=' + encodeURIComponent(m.id)), label: 'Ouvrir dans l’Atelier' };
    if (m.id === 'gaindesat-1a') return { href: url('atelier.html?t=gaindesat-1a'), label: 'Rejouer la vraie mission dans l’Atelier' };
    if (m.id === 'gaindesat-1b') return { href: url('atelier.html?t=gaindesat-1b'), label: 'Jouer une hypothèse dans l’Atelier', note: 'Hypothèse marquée H : rien n’est publié.' };
    return null;
  }
  function scenarioHref(m, q) {
    const s = q && q.scenario; if (!s) return null;
    const p = new URLSearchParams();
    p.set('t', s.template || m.id);
    if (s.variant) p.set('v', s.variant);
    const ap = [];
    for (const [k, v] of Object.entries(s.set || {})) if (v !== null && typeof v !== 'object') ap.push(k.replace(/^variants\.[A-D]\./, '') + ':' + v);
    if (ap.length) p.set('apply', ap.join(','));
    return url('atelier.html?' + p.toString().replace(/%3A/g, ':').replace(/%2C/g, ','));
  }
  function sourcesOf(m) {
    const ids = [];
    (function walk(o) {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === 'object') for (const k of Object.keys(o)) { if ((k === 'src' || k === 'endSrc') && typeof o[k] === 'string') { if (!ids.includes(o[k])) ids.push(o[k]); } else if (k !== 'studio') walk(o[k]); }
    })(m);
    return ids.filter(id => SOURCES[id]);
  }
  function sinceHTML(missionId) {
    if (!W.GLMissionsSince) return '';
    const prev = W.GLProfile ? W.GLProfile.get('prevVisit') : null;
    const r = W.GLMissionsSince.since({ journal: W.GL_JOURNAL, missions: DATA.missions, prevVisit: prev, mission: missionId || null, limit: 3 });
    const div = document.createElement('div');
    W.GLMissionsSince.render(div, r, { sourceHref, mission: missionId, max: missionId ? 5 : 6 });
    return div.innerHTML;
  }
  function renderInspector() {
    const id = st.open || st.focus, m = id ? byId(id) : null;
    // phone: the inspector sheet only shows up for a mission (the overview stays in the wall)
    if (narrow() && W.GLInspector) { if (m && app.dataset.inspector === 'hidden') { W.GLInspector.inspector('shown'); W.GLInspector.sheet('peek'); } else if (!m) W.GLInspector.inspector('hidden'); }
    if (!m) { inspBody.innerHTML = overviewHTML(); return; }
    const log = (m.log || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
    const al = atelierLink(m);
    const srcs = sourcesOf(m);
    inspBody.innerHTML = `
      <section class="gl-insp-section mx-insp-head">
        <p class="mx-insp-kicker"><span class="status" data-status="${esc(m.status)}">${esc(m.label)}</span></p>
        <h2 class="mx-insp-title">${esc(m.title)}</h2>
        ${m.statusLine ? `<p class="mx-insp-line">${esc(m.statusLine)}</p>` : ''}
        ${m.checked ? `<p class="mx-insp-line">Vérifié le <time datetime="${esc(m.checked)}">${esc(fr(m.checked))}</time></p>` : ''}
        <div class="mx-insp-actions">
          ${st.open === m.id ? '' : `<button class="btn btn-sm" type="button" data-insp-open="${esc(m.id)}">Ouvrir la fiche</button>`}
          ${al ? `<a class="btn btn-sm btn-line" href="${esc(al.href)}">${esc(al.label)}<svg width="14" height="14" aria-hidden="true"><use href="#i-external"/></svg></a>` : ''}
        </div>
        ${al && al.note ? `<p class="mx-insp-note">${esc(al.note)}</p>` : ''}
      </section>
      <section class="gl-insp-section mx-insp-folds">
      ${log.length ? fold('history', 'Main courante', log.length, `<ul class="mx-log">${log.map(l => `<li><time datetime="${esc(l.date)}">${esc(fr(l.date))}</time><span>${esc(l.text)}${l.src && SOURCES[l.src] ? ` <a class="mx-src" href="${esc(sourceHref(l.src))}">source</a>` : ''}</span></li>`).join('')}</ul>`, 'insp-log') : ''}
      ${m.mine ? '' : fold('since', 'Depuis ta dernière visite', null, sinceHTML(m.id), 'insp-since')}
      ${(m.unknowns || []).length ? fold('unknowns', 'Ce qu’on ne sait pas', m.unknowns.length, `<ul class="mx-list">${m.unknowns.map(u => `<li>${esc(u)}</li>`).join('')}</ul>`, 'insp-unknowns') : ''}
      ${(m.questions || []).length ? fold('questions', 'Questions ouvertes', m.questions.length, `<ul class="mx-q">${m.questions.map(q => { const h = scenarioHref(m, q); return `<li><p>${esc(q.text)}</p>${h ? `<a class="link" href="${esc(h)}">Essayer dans l’Atelier</a>` : '<span class="mx-insp-note">Pas de scénario chiffré : question de choix.</span>'}</li>`; }).join('')}</ul>`, 'insp-questions') : ''}
      ${srcs.length ? fold('sources', 'Sources', srcs.length, `<ol class="mx-srcs">${srcs.map(sid => { const S = SOURCES[sid]; return `<li><a href="${esc(sourceHref(sid))}">${esc(S.label)}</a><span>${esc(S.publisher || '')}${S.date ? ', ' + esc(fr(S.date)) : ''}${S.opened ? ` · ouverte le ${esc(fr(S.opened))}` : ' · non rouverte'}</span></li>`; }).join('')}</ol>`, 'insp-sources') : ''}
      </section>
      ${indepLine(m.group === 'agency')}`;
  }
  /** A folded section of the shell (.gl-fold, closed by default, remembered per key). */
  function fold(key, title, meta, html, id) {
    return `<details class="gl-fold is-flush" data-fold="missions.insp.${key}"${id ? ` id="${id}" tabindex="-1"` : ''}><summary>${esc(title)}${meta != null ? ` <span class="gl-fold-meta">${esc(meta)}</span>` : ''}</summary><div class="gl-fold-body">${html}</div></details>`;
  }
  /** The independence notice, once, in one short line with a link (simplification-S, rule 2). */
  function indepLine(pub) {
    return `<p class="mx-insp-indep">${pub ? 'Information publique seulement. ' : ''}Projet indépendant, sans lien officiel avec l’ASES ni SENSAT. <a href="${esc(url('a-propos.html'))}">À propos</a></p>`;
  }
  function overviewHTML() {
    const n = s => ALL.filter(m => m.status === s).length;
    return `<section class="gl-insp-section mx-insp-head">
        <h2 class="mx-insp-title">La salle des missions</h2>
        <p class="mx-insp-lesson">${esc(LESSON)}</p>
        <p class="mx-insp-line">Vérifié le ${esc(fr(DATA.checked))}. Choisis une mission dans la liste, sur le globe, le mur, le tableau ou le registre.</p>
      </section>
      <section class="gl-insp-section mx-insp-folds">${fold('statuses', 'Statuts', ALL.length, `<ul class="mx-legend">
        <li>${W.GLMissionsRail ? W.GLMissionsRail.glyph('ended') : ''}<span class="status" data-status="ended">Mission terminée</span><span class="mx-count">${n('ended')}</span></li>
        <li>${W.GLMissionsRail ? W.GLMissionsRail.glyph('real') : ''}<span class="status" data-status="real">Réel</span><span class="mx-count">${n('real')}</span></li>
        <li>${W.GLMissionsRail ? W.GLMissionsRail.glyph('announced') : ''}<span class="status" data-status="announced">Annoncé</span><span class="mx-count">${n('announced')}</span></li>
        <li>${W.GLMissionsRail ? W.GLMissionsRail.glyph('imagined') : ''}<span class="status" data-status="imagined">Projet imaginé</span><span class="mx-count">${n('imagined')}</span></li>
        <li>${W.GLMissionsRail ? W.GLMissionsRail.glyph('mine') : ''}<span class="status" data-status="mine">Conçue sur cet appareil</span><span class="mx-count">${n('mine')}</span></li>
      </ul>`)}
      ${fold('since', 'Depuis ta dernière visite', null, sinceHTML(null), 'insp-since')}
      ${fold('engineers', 'Pour les ingénieurs', null, `<p class="mx-insp-note">Tableau : chaque grandeur avec sa marque (S sourcé, C calculé, H hypothèse) et sa provenance dans l’export CSV. Fiche, lecture Dossier : environ soixante lignes par projet imaginé, formules et domaines de validité. <a href="${esc(url('donnees.html'))}">Données ouvertes</a> · <a href="${esc(url('methode.html'))}">Méthode</a>.</p>`)}
      </section>
      ${indepLine(false)}`;
  }
  inspBody.addEventListener('click', e => { const b = e.target.closest('[data-insp-open]'); if (b) openMission(b.dataset.inspOpen, { src: b, noFly: true }); });
  function focusSection(id) {
    // an open sheet has its own folded sources and questions: open them there (no drawer needed)
    if (st.open && st.focus === st.open && sheet && sheet.reveal && sheet.reveal(id === 'insp-sources' ? 'sources' : 'questions')) return;
    if (focusMode()) { app.dataset.inspDrawer = 'open'; }
    else if (narrow() && W.GLInspector) W.GLInspector.sheet('full');
    else if (app.dataset.inspector === 'hidden' && W.GLInspector) W.GLInspector.inspector('shown');
    const s = document.getElementById(id);
    if (!s) { toast(id === 'insp-sources' ? 'Choisis d’abord une mission pour voir ses sources.' : 'Pas de question ouverte pour cette mission.', 'info'); return; }
    s.setAttribute('tabindex', '-1');
    if (s.matches('details')) s.open = true;
    s.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
    s.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------ peek and context menu */
  function peek(id) {
    const m = byId(id); if (!m || !W.GLPeek) return;
    const f = factsOf(m);
    const body = document.createElement('div');
    body.className = 'mx-peek';
    body.innerHTML = `<p><span class="status" data-status="${esc(m.status)}">${esc(m.label)}</span></p><p>${esc(m.lead || m.summary || m.subtitle || '')}</p>
      <dl class="mx-peek-dl">${['alt', 'inc', 'size', 'revisit'].map(k => `<div><dt>${esc(T.COLUMNS.find(c => c.key === k).label)}</dt><dd>${esc(f.cells[k].text)}</dd></div>`).join('')}</dl>`;
    const al = atelierLink(m);
    W.GLPeek.open({ title: m.title, body, href: '?m=' + m.id, actions: [{ label: 'Ouvrir la fiche', run: () => { W.GLPeek.close(); openMission(id, { noFly: true }); } }].concat(al ? [{ label: al.label, href: al.href }] : []) });
  }
  function linkTo(id) { const u = new URL(location.href); u.search = '?m=' + id; u.hash = ''; return u.href; }
  function copy(text, what) {
    const done = () => toast(what + ' copié', 'success');
    const fail = () => toast('Copie impossible ici : ' + text, 'info', { duration: 8000 });
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fail); else fail(); } catch (e) { fail(); }
  }
  function menuFor(id) {
    const m = byId(id); if (!m) return [];
    const al = atelierLink(m);
    return [
      { label: 'Ouvrir', shortcut: 'enter', run: () => openMission(id, { noFly: true }) },
      { label: 'Aperçu', shortcut: 'space', run: () => peek(id) },
      al ? { label: al.label, href: al.href } : { label: 'Ouvrir dans l’Atelier', disabled: true },
      { sep: true },
      { label: st.sel.has(id) ? 'Retirer de la sélection' : 'Comparer avec…', shortcut: 'x', run: () => { toggleSel(id); if (st.sel.size >= 2) toast(`${st.sel.size} missions sélectionnées : Comparer (C).`, 'info'); } },
      { label: st.pins.has(id) ? 'Désépingler' : 'Épingler', shortcut: 'e', run: () => togglePin(id) },
      { label: 'Copier le lien', run: () => copy(linkTo(id), 'Lien') },
      { label: 'Voir les sources', run: () => { setFocus(id); setTimeout(() => focusSection('insp-sources')); } },
    ];
  }

  /* ------------------------------------------------------------------ CSV */
  function exportCSV(rows) {
    if (!CSV || !T) return;
    const x = T.csvRows(rows || visible().map(factsOf), SOURCES);
    const text = CSV.toCSV(x.rows, x.columns);
    const name = `senspacelab-missions-${BUILD}.csv`;
    CSV.download(name, text);
    toast(`${name} téléchargé`, 'success', { body: `${x.rows.length} missions, ${x.columns.length} colonnes, séparateur point-virgule, UTF-8.` });
  }

  /* ------------------------------------------------------------------ refresh everything that shows the state */
  function refresh() {
    if (rail) rail.update();
    // keep the keyboard focus on the same mission when a view re-renders
    const ae = document.activeElement, host = ae && ae.closest && ae.closest('[data-view-host]');
    const mk = host && ae.closest('[data-mission]') ? ae.closest('[data-mission]').dataset.mission : null;
    const what = ae && ae.matches ? (ae.matches('[data-open]') ? '[data-open]' : ae.matches('[data-tb-check]') ? '[data-tb-check]' : ae.matches('.mx-tb-open') ? '.mx-tb-open' : null) : null;
    VIEWS.forEach(v => { if (views[v] && v !== 'globe' && !$(`[data-view-host="${v}"]`).hidden) views[v].update(); });
    if (mk && what && !host.contains(ae)) { const el = host.querySelector(`[data-mission="${CSS.escape(mk)}"] ${what}`); if (el) el.focus({ preventScroll: true }); }
    if (views.globe && st.view === 'globe') views.globe.update();
    syncSelbar();
    const c = $('[data-sb-count]'); if (c) { const n = visible().length; c.textContent = `${n} mission${n > 1 ? 's' : ''}${st.filter.sector || st.filter.q ? ' (filtre)' : ''}`; }
  }

  /* ------------------------------------------------------------------ commands and keys */
  const C = W.GLCommands;
  const layerOpen = () => !!document.querySelector('.gl-palette:not([hidden]), .gl-layer:not([hidden]), .gl-ctx, .gl-pop');
  if (C) {
    const reg = o => { try { C.register(o); } catch (e) { setTimeout(() => { throw e; }); } };
    reg({ id: 'missions.view', title: 'Changer de vue (Globe, Mur, Tableau, Registre)', group: 'Actions', keywords: 'vue globe mur tableau registre', shortcut: 'v', run: () => setView(VIEWS[(VIEWS.indexOf(st.view) + 1) % VIEWS.length]) });
    VIEWS.forEach(v => reg({ id: 'missions.view.' + v, title: 'Missions : vue ' + VIEW_LABEL[v], group: 'Actions', keywords: 'vue ' + v, run: () => setView(v) }));
    reg({ id: 'missions.select', title: 'Sélectionner la mission (pour comparer)', group: 'Actions', keywords: 'sélection multiple comparer', shortcut: 'x', when: () => !!targetId(), run: () => toggleSel(targetId()) });
    reg({ id: 'missions.compare', title: 'Comparer les missions sélectionnées', group: 'Actions', keywords: 'comparer comparaison', shortcut: 'c', run: () => compareSelection() });
    reg({ id: 'missions.pin', title: 'Épingler la mission', group: 'Actions', keywords: 'épingler favori', shortcut: 'e', when: () => !!targetId(), run: () => togglePin(targetId()) });
    reg({ id: 'missions.filter', title: 'Filtrer la liste des missions', group: 'Actions', keywords: 'filtre chercher', shortcut: 'f', run: () => { if (narrow()) app.dataset.railOpen = 'true'; else if (app.dataset.rail && W.GLInspector) W.GLInspector.rail('open'); if (rail) rail.focusFilter(); } });
    reg({ id: 'missions.sources', title: 'Sources de la mission', group: 'Actions', keywords: 'sources références', shortcut: 's', run: () => focusSection('insp-sources') });
    reg({ id: 'missions.questions', title: 'Questions ouvertes de la mission', group: 'Actions', keywords: 'questions ouvertes atelier', shortcut: 'q', run: () => focusSection('insp-questions') });
    reg({ id: 'missions.step-prev', title: 'Fiche : étape précédente', group: 'Missions', shortcut: 'arrowleft', when: () => !!(st.open && sheet && sheet.setStep), run: () => sheet.setStep(Math.max(1, (st.step || 1) - 1), { focus: true, user: true }) });
    reg({ id: 'missions.step-next', title: 'Fiche : étape suivante', group: 'Missions', shortcut: 'arrowright', when: () => !!(st.open && sheet && sheet.setStep), run: () => sheet.setStep(Math.min(8, (st.step || 1) + 1), { focus: true, user: true }) });
    reg({ id: 'missions.close', title: 'Fermer la fiche', group: 'Actions', shortcut: 'escape', preventDefault: false, when: () => (!!st.open || st.cmp.length > 0) && !layerOpen(), run: () => (st.open ? closeSheet() : closeCompare()) });
    reg({ id: 'missions.csv', title: 'Télécharger le tableau des missions (CSV)', group: 'Données', keywords: 'csv export tableau tableur ingénieurs', run: () => exportCSV() });
    reg({ id: 'missions.copy-link', title: 'Copier le lien de cette vue', group: 'Actions', keywords: 'lien partager url', run: () => copy(location.href, 'Lien') });
    DATA.missions.forEach(m => reg({ id: 'missions.open.' + m.id, title: 'Fiche : ' + m.title, group: 'Missions', keywords: [m.id, m.short, m.subtitle, m.label].join(' '), hint: m.label, run: () => openMission(m.id, { noFly: true }) }));
  }
  $('[data-copy-link]').addEventListener('click', () => copy(location.href, 'Lien'));
  // Enter on a focused card or table row opens it (links and buttons already do)
  canvas.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.closest('a, button, input')) return;
    const t = e.target.closest('[data-mission]'); if (t) { e.preventDefault(); openMission(t.dataset.mission, { src: t, noFly: true }); }
  });
  // list keys inside the wall and the table: ↑ ↓ / J K move between missions
  canvas.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || !['ArrowDown', 'ArrowUp', 'j', 'k'].includes(e.key)) return;
    const host = e.target.closest('[data-view-host="mur"], [data-view-host="tableau"]'); if (!host || e.target.closest('input')) return;
    const items = Array.from(host.querySelectorAll('[data-mission] [data-open], [data-mission] .mx-tb-open'));
    const i = items.indexOf(e.target.closest('[data-open], .mx-tb-open')); if (i < 0) return;
    e.preventDefault();
    const n = items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' || e.key === 'j' ? 1 : -1)))];
    n.focus(); setFocus(n.closest('[data-mission]').dataset.mission, { quiet: true });
  });

  /* ------------------------------------------------------------------ start */
  function apply(u, o = {}) {
    st.view = u.view;
    if (u.cmp.length >= 2 && !u.open) { st.reading = u.reading; openCompare(u.cmp, { noPush: true }); return; }
    if (u.open) { st.reading = u.reading; st.step = u.step; showCanvas(); openSheet(u.open, { noPush: true, keepStep: true, keepFocus: o.initial }); }
    else { if (st.open) closeSheet({ silent: true }); if (st.cmp.length) closeCompare({ silent: true }); showCanvas(); crumb(); renderInspector(); refresh(); }
  }
  buildStatus();
  const first = readURL();
  apply(first, { initial: true });
  if (first.hadHash) writeURL(false);   // #gaindesat-1b -> ?m=gaindesat-1b
  if (clock && !reduced()) { clock.play(); }
  syncClock();
  W.addEventListener('popstate', () => apply(readURL()));
  W.addEventListener('storage', e => { if (e.key === 'senspacelab.studio.v2') { loadMissions(); refresh(); } });
  W.GLMissionsRoom = { state: st, open: openMission, close: closeSheet, setView, compare: openCompare, exportCSV, views, get sheet() { return sheet; }, clock };
})();
