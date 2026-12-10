/* SenSpaceLab v7 — the instrument kit shared by every simulation page (lot G). Plan §5.3, contrats §6.3.
 * Classic script (window.GLSim) and CommonJS (tests/unit/sim-params.test.js): the catalogue and the address
 * parameters are pure, the rest only runs in a browser.
 *
 * Page skeleton (full markup in docs/journal_v7-G1.md): .gl-app.ins-app[data-app="sim"][data-sim="<file>"]
 *   > .gl-toolbar, .gl-rail.ins-rail (h1, défis, « Pour aller plus loin », instruments), .gl-canvas.is-scene.ins-scene,
 *     .gl-inspector.ins-insp (réglages, résultat, expert), {{> statusbar}}
 *
 * v6 helpers, unchanged signatures:
 *   GLSim.fmt(x, decimals)                     French number
 *   GLSim.range(input, output, format, onInput) -> { set(v), value }   slider with live value and filled track
 *   GLSim.seg(container, onChange)             -> { set(v), value }   segmented buttons (aria-pressed), .gl-seg or .seg
 *   GLSim.challenges(simId, list, el)          -> { complete(id), isDone(id), render() }   the three défis (GLProgress)
 *   GLSim.fitCanvas(canvas, onResize)          -> { ctx, size }   canvas sized to its CSS box with the device pixel ratio
 *   GLSim.setExpert(on)                        mode expert (html.expert, key senspacelab.expert)
 * v7:
 *   GLSim.mount({ play, primary, reset, step, speed, send, view, status })  -> controller (keys, buttons, palette, status bar)
 *   GLSim.params(spec | file)                  -> { values, rejected }   bounded address parameters (PARAMS[file] by default)
 *   GLSim.parseParams(search, spec)            pure version (tested)
 *   GLSim.colors()                             night palette read from the CSS tokens, for canvas and WebGL drawing
 *   GLSim.status(main, end?)                   status bar text (Plex Mono)
 *   GLSim.setProjector(on), GLSim.CATALOG, GLSim.THEMES, GLSim.progressId(file), GLSim.PARAMS
 *   GLSim.grabRadius(pointerEvent, mousePx) -> px   hit radius of a dragged object, 32 px at least for a finger (v8)
 *   GLSim.sheet('peek' | 'half' | 'full')         phone sheet of the inspector (v8; tap / swipe on its head do the same)
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLSim = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  /* ======================================================================= pure part */
  const NF = {};
  const nf = d => NF[d] || (NF[d] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const fmt = (x, d = 0) => nf(d).format(x);

  /** The eleven instruments, in the recommended order. `id` is the progress id (GLProgress), never changed. */
  const CATALOG = [
    { file: 'echelles', id: 'echelles', title: 'Les échelles', theme: 'ciel', levels: ['college', 'lycee'], see: 'La Terre devient un ballon de 22 cm : où placer l’ISS, un géostationnaire et la Lune ?', lesson: null },
    { file: 'gnomon', id: 'gnomon', title: 'Le gnomon : l’ombre de midi', theme: 'ciel', levels: ['college', 'lycee'], see: 'L’ombre d’un bâton à midi, selon la ville et la date ; les jours sans ombre à Dakar.', lesson: null },
    { file: 'canon-newton', id: 'canon', title: 'Le canon de Newton', theme: 'orbites', levels: ['college', 'lycee', 'terminale'], see: 'Un boulet tiré de plus en plus vite : il retombe, fait le tour de la Terre, puis s’échappe.', lesson: 'gravitation' },
    { file: 'kepler', id: 'kepler', title: 'Plus haut, plus lent', theme: 'orbites', levels: ['terminale', 'universite'], see: 'L’altitude change la vitesse et la durée d’un tour ; l’orbite géostationnaire.', lesson: 'kepler' },
    { file: 'gaindesat', id: 'gaindesat', title: 'Suis GaindéSat-1A', theme: 'orbites', levels: ['lycee', 'terminale', 'universite'], see: 'Le vrai vol de GaindéSat-1A, rejoué à partir de ses 280 TLE publiés.', lesson: 'orbites-reelles', real: true },
    { file: 'vie-1a', id: 'vie1a', title: 'La vie de GaindéSat-1A', theme: 'orbites', levels: ['lycee', 'terminale', 'universite'], see: 'La descente réelle de 1A, de 2024 à sa rentrée, tirée de ses TLE.', lesson: null, real: true },
    { file: 'fusee', id: 'fusee', title: 'Construis ta fusée', theme: 'energie', levels: ['lycee', 'terminale', 'universite'], see: 'Carburant, moteur, étages : l’équation de Tsiolkovski dit si le satellite atteint l’orbite.', lesson: 'fusee' },
    { file: 'energie', id: 'energie', title: 'Soleil et batterie', theme: 'energie', levels: ['college', 'lycee', 'terminale'], see: 'Les panneaux ne produisent rien dans l’ombre de la Terre : la batterie tient-elle un tour ?', lesson: 'energie', real: true },
    { file: 'signal', id: 'signal', title: 'Le signal arrive-t-il ?', theme: 'signaux', levels: ['lycee', 'terminale', 'universite'], see: 'Antenne, lieu, élévation : la marge du bilan de liaison en décibels.', lesson: 'ondes', real: true },
    { file: 'decodeur', id: 'decodeur', title: 'Décode un vrai message', theme: 'signaux', levels: ['college', 'lycee', 'universite'], see: '158 octets reçus le 23 août 2025, déchiffrés octet par octet.', lesson: 'numerique', real: true },
    { file: 'gps', id: 'gps', title: 'Comment marche le GPS ?', theme: 'signaux', levels: ['college', 'lycee', 'terminale'], see: 'Trois distances donnent une position ; une microseconde d’erreur la décale de 300 m.', lesson: 'gps' },
  ];
  const THEMES = { orbites: 'Orbites et gravitation', energie: 'Énergie et fusées', signaux: 'Signaux et données', ciel: 'Le ciel et les échelles' };
  const progressId = file => { const c = CATALOG.find(x => x.file === file); return c ? c.id : file; };

  /** Address parameters, bounded (plan §5.3, R6 §6). None of them validates a défi.
   *  num: { type: 'num', min, max }   int: { type: 'int', min, max }   enum: { type: 'enum', values: [...] }
   *  date: { type: 'date', min: 'AAAA-MM-JJ', max }   The v6 parameter that sets a slider by its id (?v=7.9) also stays. */
  const VUE = { type: 'enum', values: ['3d', '2d'] };
  const PARAMS = {
    'canon-newton': { v: { type: 'num', min: 1, max: 12 }, vue: VUE },
    kepler: { altA: { type: 'num', min: 200, max: 40000 }, altB: { type: 'num', min: 200, max: 40000 }, inc: { type: 'num', min: 0, max: 180 }, vue: VUE },
    fusee: { ve: { type: 'num', min: 2, max: 4.5 }, stages: { type: 'int', min: 1, max: 3 }, prop: { type: 'num', min: 5, max: 300 }, vue: VUE },
    energie: { pw: { type: 'num', min: 1, max: 10 }, radio: { type: 'enum', values: ['on', 'off'] }, h: { type: 'num', min: 300, max: 2000 }, beta: { type: 'num', min: 0, max: 90 }, vue: VUE },
    gps: { clk: { type: 'num', min: 0, max: 1000 }, n: { type: 'int', min: 1, max: 3 }, vue: VUE },
    echelles: { obj: { type: 'enum', values: ['iss', 'geo', 'lune'] } },
  };

  /** parseParams('?h=500&ant=x', { h: { type: 'num', min, max } }) -> { values: { h: 500 }, rejected: [] }.
   *  Unknown names are ignored (other scripts may read them); known but invalid or out-of-range values are rejected. */
  function parseParams(search, spec) {
    const q = new URLSearchParams(String(search || '').replace(/^[?#]/, ''));
    const values = {}, rejected = [];
    for (const [name, rule] of Object.entries(spec || {})) {
      if (!q.has(name)) continue;
      const raw = String(q.get(name)).trim();
      let v = null;
      if (rule.type === 'num' || rule.type === 'int') {
        if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(raw)) { rejected.push(name); continue; }
        v = parseFloat(raw.replace(',', '.'));
        if (rule.type === 'int' && !Number.isInteger(v)) { rejected.push(name); continue; }
        if (!(v >= rule.min && v <= rule.max)) { rejected.push(name); continue; }
      } else if (rule.type === 'enum') {
        v = raw.toLowerCase();
        if (!rule.values.includes(v)) { rejected.push(name); continue; }
      } else if (rule.type === 'date') {
        const ok = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !isNaN(Date.parse(raw + 'T00:00:00Z')) && new Date(raw + 'T00:00:00Z').toISOString().slice(0, 10) === raw;
        if (!ok || (rule.min && raw < rule.min) || (rule.max && raw > rule.max)) { rejected.push(name); continue; }
        v = raw;
      } else { rejected.push(name); continue; }
      values[name] = v;
    }
    return { values, rejected };
  }

  const pure = { fmt, CATALOG, THEMES, PARAMS, parseParams, progressId };
  if (!root || !root.document) return pure;

  /* ======================================================================= browser part */
  const document = root.document, html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = () => $('.ins-app') || $('[data-app="sim"]');
  const here = (root.location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  const svg = (id, s = 16) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#${id}"/></svg>`;

  /* ---- expert mode (v6 key kept) */
  const EXP = 'senspacelab.expert';
  function setExpert(on) {
    html.classList.toggle('expert', on);
    try { localStorage.setItem(EXP, on ? '1' : '0'); } catch (e) { /* private mode */ }
    $$('[data-expert-toggle]').forEach(i => { i.checked = on; });
    root.dispatchEvent(new CustomEvent('gl-expert', { detail: on }));
  }
  let expert0 = false; try { expert0 = localStorage.getItem(EXP) === '1'; } catch (e) { /* */ }
  if (/[?&]expert=1/.test(root.location.search)) expert0 = true;
  const initExpert = () => setExpert(expert0);
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-expert-toggle]')) setExpert(e.target.checked); });

  /* ---- projector mode: ?projector=1, P, [data-projector] — scene and settings, big type, no bar */
  function setProjector(on) {
    html.classList.toggle('projector', on);
    $$('[data-projector]').forEach(b => b.setAttribute('aria-pressed', String(on)));
    root.dispatchEvent(new Event('resize'));
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-projector]')) setProjector(!html.classList.contains('projector')); });

  /* ---- phone sheet (pass v8): the shell (GLInspector) now makes « Réglages » open / close the sheet, puts aria-expanded on it
   *  and gives the grip its finger zone, tap and swipe (integration v8). Here only the current défi joins the sheet head:
   *  a tap cycles the detents, a swipe up / down moves one detent. Same media query as sim.css §6; landscape phones show
   *  the inspector beside the scene, where GLInspector keeps its desktop behaviour. */
  const sheetMq = root.matchMedia ? root.matchMedia('(max-width: 1023px) and (orientation: portrait), (max-width: 1023px) and (min-height: 541px)') : null;
  const sheetMode = () => !!(sheetMq && sheetMq.matches && app());
  const sheetNow = () => { const a = app(); return !a ? 'peek' : a.dataset.inspector === 'hidden' ? 'hidden' : (a.dataset.sheet || 'peek'); };
  function setSheet(d) {
    const a = app(); if (!a) return;
    if (root.GLInspector && root.GLInspector.moveSheet) root.GLInspector.moveSheet(d, a); else { delete a.dataset.inspector; a.dataset.sheet = d; }
  }
  const SHEET_HEAD = '[data-ch-now]';
  let swallowClick = false, swipe = null;
  root.addEventListener('click', e => {
    if (!sheetMode() || !e.target.closest) return;
    const t = e.target.closest(SHEET_HEAD);
    if (!t || !t.closest('.ins-app') || e.target.closest('a, button, input, select, summary')) return;
    if (swallowClick) { swallowClick = false; return; }
    const c = sheetNow();
    setSheet(c === 'half' ? 'full' : c === 'full' ? 'peek' : 'half');
  });
  document.addEventListener('pointerdown', e => {
    if (!sheetMode() || !e.target.closest || !e.target.closest(SHEET_HEAD) || !e.target.closest('.ins-app')) return;
    swipe = { id: e.pointerId, y: e.clientY };
  });
  document.addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dy = e.clientY - swipe.y; swipe = null;
    if (Math.abs(dy) < 24) return; // a tap: the click does it
    swallowClick = true; setTimeout(() => { swallowClick = false; }, 400);
    const c = sheetNow();
    setSheet(dy < 0 ? (c === 'half' || c === 'full' ? 'full' : 'half') : (c === 'full' ? 'half' : 'peek'));
  });
  document.addEventListener('pointercancel', () => { swipe = null; });
  if (sheetMq && root.GLInspector) { const f = () => root.GLInspector.syncExpanded && root.GLInspector.syncExpanded(); if (sheetMq.addEventListener) sheetMq.addEventListener('change', f); }

  /* ---- a scene note cut to one line opens with a tap as well as on hover (no information behind hover only) */
  document.addEventListener('click', e => {
    const n = e.target.closest && e.target.closest('.ins-scene-note');
    $$('.ins-scene-note.is-open').forEach(x => { if (x !== n) x.classList.remove('is-open'); });
    if (n) n.classList.toggle('is-open');
  });

  /** Grab radius around a draggable object of a scene: larger for a finger than for a mouse (pass v8). */
  const grabRadius = (e, mouse) => (e && e.pointerType && e.pointerType !== 'mouse' ? Math.max(mouse, 32) : mouse);

  /* ---- colours of the night scene, read from tokens.css (never copy hex values into a drawing) */
  function colors() {
    const cs = getComputedStyle(html), v = n => cs.getPropertyValue(n).trim();
    return {
      night: v('--night') || '#0A0D14', night2: v('--night-2') || '#121722', line: v('--night-line') || '#2A3446',
      text: v('--n-text') || '#ECEAE4', text2: v('--n-text-2') || '#A7ADB8', accent: v('--n-accent') || '#7FB2FF',
      real: v('--n-real') || '#6FD3E8', announced: v('--n-announced') || '#F0B54A', imagined: v('--n-imagined') || '#C59BFF',
      mine: v('--n-mine') || '#F4917A', sun: v('--sun') || '#FFC629', tint: v('--sp-sims-night') || '#4FCBDB',
      ok: v('--d-green') || '#6FD39A', ko: v('--d-red') || '#FF8A7A',
    };
  }

  /* ---- v6 helpers */
  function range(input, output, format, onInput) {
    const sync = () => {
      const v = +input.value;
      input.style.setProperty('--p', ((v - input.min) / (input.max - input.min) * 100) + '%');
      if (output) output.innerHTML = format(v);
      if (onInput) onInput(v);
    };
    input.addEventListener('input', sync); sync();
    return { set(v) { input.value = v; sync(); }, get value() { return +input.value; }, el: input };
  }
  function seg(container, onChange) {
    const btns = $$('button', container);
    const pick = (b, silent) => { btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); if (!silent) onChange(b.dataset.value); };
    btns.forEach(b => b.addEventListener('click', () => pick(b)));
    pick(btns.find(b => b.getAttribute('aria-pressed') === 'true') || btns[0]);
    return { set(v, silent) { const b = btns.find(x => x.dataset.value === String(v)); if (b) pick(b, silent); }, get value() { const b = btns.find(x => x.getAttribute('aria-pressed') === 'true'); return b && b.dataset.value; } };
  }
  function fitCanvas(cv, onResize) {
    const ctx = cv.getContext('2d');
    const size = { w: 0, h: 0, dpr: 1 };
    const doFit = () => {
      const dpr = Math.min(root.devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      size.w = r.width; size.h = r.height; size.dpr = dpr; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (onResize) onResize(size);
    };
    new ResizeObserver(doFit).observe(cv); doFit();
    return { ctx, size };
  }

  /* ---- the three défis. v7: the current one is mirrored at the top of the inspector ([data-ch-now], phone sheet). */
  function challenges(simId, list, el) {
    const P = root.GLProgress;
    const done = id => !!(P && P.isDone(simId, id));
    function render(justDone) {
      const firstOpen = list.findIndex(c => !done(c.id));
      if (el) el.innerHTML = list.map((c, i) => {
        const d = done(c.id), cls = d ? 'done' : (i === firstOpen ? 'current' : '');
        return `<li class="ch ${cls}${justDone === c.id ? ' just-done' : ''}" data-ch="${c.id}"${i === firstOpen ? ' aria-current="step"' : ''}><span class="dot" aria-hidden="true">${d ? svg('i-check', 12) : i + 1}</span><span><b>${c.title}</b>${c.hint ? `<small>${c.hint}</small>` : ''}</span><span class="pts">${d ? 'Réussi' : ''}</span></li>`;
      }).join('');
      const now = $('[data-ch-now]');
      if (now) { const c = list[firstOpen]; now.innerHTML = c ? `<span>Défi ${firstOpen + 1} sur ${list.length}</span><b>${c.title}</b>` : '<span>Défis</span><b>Les trois défis sont réussis.</b>'; }
      paintList();
    }
    render();
    return {
      complete(id) {
        const c = list.find(x => x.id === id); if (!c || !P) return false;
        const fresh = P.complete(simId, id, c.points, c.title);
        if (fresh) render(id);
        return fresh;
      },
      isDone: done,
      render,
    };
  }

  /* ---- instruments list of the rail ([data-sim-list]) and previous / next links ([data-sim-prev], [data-sim-next]) */
  const doneCount = id => (root.GLProgress ? Math.min(3, root.GLProgress.doneFor(id).length) : 0);
  function paintList() {
    const box = $('[data-sim-list]'); if (!box) return;
    box.innerHTML = CATALOG.map(c => {
      const n = doneCount(c.id), cur = c.file === here;
      return `<a class="gl-rail-item ins-sim${cur ? ' is-active' : ''}" href="${c.file}.html"${cur ? ' aria-current="true"' : ''}><span class="ins-sim-t">${c.title}</span><span class="ins-dots" role="img" aria-label="${n} défi${n > 1 ? 's' : ''} réussi${n > 1 ? 's' : ''} sur 3">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span></a>`;
    }).join('');
  }
  function paintPrevNext() {
    const i = CATALOG.findIndex(c => c.file === here); if (i < 0) return;
    const prev = CATALOG[(i - 1 + CATALOG.length) % CATALOG.length], next = CATALOG[(i + 1) % CATALOG.length];
    $$('[data-sim-prev]').forEach(a => { a.href = prev.file + '.html'; a.setAttribute('aria-label', 'Simulation précédente : ' + prev.title); a.dataset.tip = 'Précédente : ' + prev.title; });
    $$('[data-sim-next]').forEach(a => { a.href = next.file + '.html'; a.setAttribute('aria-label', 'Simulation suivante : ' + next.title); a.dataset.tip = 'Suivante : ' + next.title; });
  }

  /* ---- « Pour comprendre / En vrai / Méthode »: a click opens the same peek as Space (GLPeek handles Space) */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-peek-template]');
    if (!t || !root.GLPeek || t.tagName === 'A') return;
    const tpl = document.getElementById(t.dataset.peekTemplate);
    if (!tpl) return;
    e.preventDefault();
    root.GLPeek.open({ title: t.dataset.peekTitle || t.textContent.trim(), body: tpl.content.cloneNode(true) });
  });

  /* ---- status bar */
  function status(main, end) {
    if (!root.GLShell) return;
    root.GLShell.status('main', Array.isArray(main) ? main.filter(Boolean).join('  ·  ') : main);
    if (end !== undefined) root.GLShell.status('end', end);
  }

  /* ---- address parameters */
  function params(spec) {
    const s = typeof spec === 'string' ? PARAMS[spec] : (spec || PARAMS[here]);
    const r = parseParams(root.location.search, s || {});
    if (r.rejected.length && root.console) root.console.info('GLSim : paramètres d’adresse ignorés (hors bornes) : ' + r.rejected.join(', '));
    return r;
  }

  /* ---- mount: one call per page wires the toolbar, the keys of plan §3.4, the palette and the status bar.
   *  play:    { toggle(), playing() -> bool }          Espace, [data-play] (label [data-play-label] and icon [data-play-icon] follow)
   *  primary: { run(), label }                         Espace when there is nothing to play (Tirer, Lancer…), [data-play]
   *  reset()                                           R, [data-reset]
   *  step(dir)  dir = -1 | 1                           ← →, [data-step="-1|1"]
   *  speed:   { values: [1, 2, 5], index: 0, set(i) }  [ ], [data-speed="-1|1"], label [data-speed-label] « ×2 »
   *  send()  -> { field, value, unit, label, why } | null    Ctrl E, [data-send] -> GLOpenMission.send (toast with « Annuler »)
   *  view:    { set(mode) }  mode '3d' | '2d'          [data-view] segmented buttons (data-value="3d|2d")
   *  status() -> string | [strings]                    status bar, refreshed by ctl.refresh()
   * Returns { refresh(), sync(), view(mode), sendNow(), mode, dispose() }. */
  let mounted = false;
  function mount(o = {}) {
    mounted = true;
    const C = root.GLCommands, unreg = [];
    const reg = cmd => { if (C) unreg.push(C.register(Object.assign({ group: 'Actions' }, cmd))); };
    const noPeek = e => !(e && e.target && e.target.closest && (e.target.closest('[data-peek]') || e.target.closest('.gl-layer:not([hidden])') || e.target.closest('a, button:not([data-play])')));
    const playBtns = $$('[data-play]');
    function sync() {
      if (o.play) {
        const on = !!o.play.playing();
        playBtns.forEach(b => {
          b.setAttribute('aria-pressed', String(on));
          const ic = b.querySelector('[data-play-icon]'); if (ic) ic.setAttribute('href', on ? '#i-pause' : '#i-play');
          const lb = b.querySelector('[data-play-label]'); if (lb) lb.textContent = on ? (b.dataset.labelPause || 'Pause') : (b.dataset.labelPlay || 'Lecture');
        });
      }
      if (o.speed) $$('[data-speed-label]').forEach(l => { l.textContent = '×' + fmt(o.speed.values[o.speed.index], 0); });
    }
    function refresh() { sync(); if (o.status) status(o.status()); }
    const doPlay = () => { if (o.play) o.play.toggle(); else if (o.primary) o.primary.run(); refresh(); };
    if (o.play || o.primary) {
      playBtns.forEach(b => b.addEventListener('click', doPlay));
      reg({ id: 'sims.play', title: o.play ? 'Lecture ou pause' : (o.primary.label || 'Action principale'), shortcut: 'space', keywords: 'jouer pause lancer tirer', when: noPeek, run: doPlay });
    }
    if (o.reset) {
      $$('[data-reset]').forEach(b => b.addEventListener('click', () => { o.reset(); refresh(); }));
      reg({ id: 'sims.reset', title: 'Revenir au départ', shortcut: 'r', keywords: 'remettre zéro effacer recommencer', run: () => { o.reset(); refresh(); } });
    }
    if (o.step) {
      $$('[data-step]').forEach(b => b.addEventListener('click', () => { o.step(+b.dataset.step); refresh(); }));
      reg({ id: 'sims.step-back', title: 'Un pas en arrière', shortcut: 'arrowleft', keywords: 'pas reculer', run: () => { o.step(-1); refresh(); } });
      reg({ id: 'sims.step-forward', title: 'Un pas en avant', shortcut: 'arrowright', keywords: 'pas avancer', run: () => { o.step(1); refresh(); } });
    }
    if (o.speed) {
      const setI = i => { o.speed.index = Math.max(0, Math.min(o.speed.values.length - 1, i)); o.speed.set(o.speed.index); refresh(); };
      $$('[data-speed]').forEach(b => b.addEventListener('click', () => setI(b.dataset.speed === '-1' ? o.speed.index - 1 : b.dataset.speed === '1' ? o.speed.index + 1 : (o.speed.index + 1) % o.speed.values.length)));
      reg({ id: 'sims.slower', title: 'Ralentir le temps', shortcut: '[', keywords: 'vitesse lent', run: () => setI(o.speed.index - 1) });
      reg({ id: 'sims.faster', title: 'Accélérer le temps', shortcut: ']', keywords: 'vitesse rapide', run: () => setI(o.speed.index + 1) });
    }
    function sendNow(src) {
      if (!o.send) return null;
      const entry = o.send();
      if (!entry) { if (root.GLToast) root.GLToast.show({ title: 'Rien à envoyer pour l’instant', body: 'Règle d’abord la simulation.' }); return null; }
      entry.from = entry.from || 'sims/' + here + '.html';
      if (!root.GLOpenMission) return null;
      return root.GLOpenMission.send(entry, { sourceEl: src || $('[data-send]') });
    }
    if (o.send) {
      $$('[data-send]').forEach(b => b.addEventListener('click', () => sendNow(b)));
      reg({ id: 'sims.send', title: 'Envoyer la valeur réglée à la mission ouverte', shortcut: 'mod+e', allowInInput: true, keywords: 'mission envoyer valeur atelier', run: () => sendNow() });
    }
    reg({ id: 'sims.projector', title: 'Mode projecteur', shortcut: 'p', keywords: 'classe grand écran', run: () => setProjector(!html.classList.contains('projector')) });
    reg({ id: 'sims.expert', title: 'Mode expert : voir les calculs', keywords: 'calculs formules expert', run: () => setExpert(!html.classList.contains('expert')) });

    /* 3D / 2D view: [data-view] segmented control; ?vue=2d|3d; the page decides the default */
    let mode = null;
    function view(m) {
      if (!o.view) return null;
      mode = m === '2d' ? '2d' : '3d';
      $$('[data-view] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === mode)));
      const a = app(); if (a) a.dataset.view = mode;
      o.view.set(mode);
      refresh();
      return mode;
    }
    if (o.view) {
      $$('[data-view] button').forEach(b => b.addEventListener('click', () => view(b.dataset.value)));
      reg({ id: 'sims.view', title: 'Vue en relief ou à plat', keywords: 'vue 3d 2d plan relief', run: () => view(mode === '3d' ? '2d' : '3d') });
    }

    paintPrevNext(); paintList();
    if (root.GLProgress) root.GLProgress.on(() => paintList());
    refresh();
    return { refresh, sync, view, sendNow, get mode() { return mode; }, dispose: () => unreg.forEach(f => f()) };
  }

  function init() {
    initExpert();
    if (/[?&]projector=1/.test(root.location.search)) setProjector(true);
    if (C0()) { paintList(); paintPrevNext(); }
    // Palette: every instrument is reachable by name
    const C = root.GLCommands;
    if (C) CATALOG.forEach(c => { if (!C.get('sims.open.' + c.file)) C.register({ id: 'sims.open.' + c.file, title: c.title, group: 'Simulations et outils', keywords: 'simulation ' + c.theme, hint: 'Simulation', href: 'sims/' + c.file + '.html' }); });
  }
  const C0 = () => !!app();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  /* ---- pages that do not call mount() (G2, v6): Space and R still click [data-play] and [data-reset], P toggles the projector */
  root.addEventListener('load', () => {
    const C = root.GLCommands; if (mounted || !C) return;
    const click = sel => () => { const b = $(sel); if (b && !b.disabled) b.click(); };
    const noPeek = e => !(e && e.target && e.target.closest && (e.target.closest('[data-peek]') || e.target.closest('.gl-layer:not([hidden])') || e.target.closest('a, button:not([data-play])')));
    if ($('[data-play]') && !C.get('sims.play')) C.register({ id: 'sims.play', title: 'Lecture ou pause', group: 'Actions', shortcut: 'space', when: noPeek, run: click('[data-play]') });
    if ($('[data-reset]') && !C.get('sims.reset')) C.register({ id: 'sims.reset', title: 'Revenir au départ', group: 'Actions', shortcut: 'r', run: click('[data-reset]') });
    if ($('[data-projector]') && !C.get('sims.projector')) C.register({ id: 'sims.projector', title: 'Mode projecteur', group: 'Actions', shortcut: 'p', run: () => setProjector(!html.classList.contains('projector')) });
  });

  /* ---- v6 compatibility: a link that sets a slider by its id (?v=7.9) keeps working (bounded by the slider) */
  root.addEventListener('load', () => {
    const q = new URLSearchParams(root.location.search);
    q.forEach((val, id) => {
      if (PARAMS[here] && PARAMS[here][id]) return; // declared parameters are read by the page itself (bounded, never a défi)
      const el = /^[\w-]+$/.test(id) && document.getElementById(id);
      if (!el || el.type !== 'range') return;
      const v = parseFloat(val); if (!isFinite(v) || v < +el.min || v > +el.max) return;
      el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  /* ---- v6 pages not yet rebuilt (.sim-app + labo-dock): keep their slim dock usable until they move to the v7 skeleton */
  (function legacyDock() {
    const dock = $('[data-tooldock]'); if (!dock) return;
    const links = $$('[data-tool]', dock);
    const i = links.findIndex(a => a.dataset.tool === here);
    if (i >= 0) links[i].setAttribute('aria-current', 'page');
    const nextA = dock.querySelector('[data-tool-next]'), nextL = links[(i + 1) % links.length];
    if (nextA && nextL) nextA.href = nextL.href;
  })();

  return Object.assign(pure, { range, seg, challenges, fitCanvas, setExpert, setProjector, mount, params, colors, status, paintList, grabRadius, sheet: setSheet });
});
