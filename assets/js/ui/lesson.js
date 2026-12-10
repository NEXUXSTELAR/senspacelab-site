/* SenSpaceLab v7 — the lesson reader (GLLesson), lot H. docs/v7/R6_cours_enrichis.md §4 and §9, plan §5.4 and §8,
 * contrats §12. Format of window.GL_COURS: docs/journal_v7-H1.md (« Format GL_COURS et API »).
 *
 * One screen = one idea. Fixed order: a dated mission moment, then manipulate -> bet -> see -> the formula arrives,
 * plugged on the diagram -> worked example that fades -> exercise -> « Chez nous » -> « Applique dans l'Atelier ».
 * No number is typed in a text: `{name}` refers to lesson.vals[name] = { calc: { fn, args, pick?, mul? }, unite, digits }.
 *
 * Pure part (also loaded by tests/unit/cours.test.js through module.exports):
 *   GLLesson.evalCalc(calc, root, vars) -> number ; resolveRef('$GL_TLES.0.alt', root) ; format(x, spec)
 *   GLLesson.pickDepth(text, depth) ; fill(text, lesson, { root, depth, marks }) -> html ; applyHref(decision, value, openMission)
 *   GLLesson.ANCHORS (v6 anchors of cours.html -> lesson code) ; findLesson(cours, idOrCode) ; sourceOf(id, root)
 * Browser part:
 *   GLLesson.mount(element, { id, screen }) -> { go(i), next(), prev(), index, lesson, dispose() }
 *   Auto-mount on [data-lesson-root] (lecon.html?l=<id or code>&e=<screen>).
 * Keys (GLKeys, digits by e.code so AZERTY works): Entrée / J / ↓ continue, K / ↑ back, 1 to 4 answer, S Atelier on the
 * side, E the tuned simulation, Ctrl Maj \ split view.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLLesson = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  /* ================================================================== pure helpers */
  const ANCHORS = { gravitation: 'C1', kepler: 'C2', ondes: 'B4', fusee: 'C5', energie: 'B3', gps: 'A7', numerique: 'A8', 'orbites-reelles': 'B7', teledetection: 'B5' };
  const DEPTHS = ['decouverte', 'lycee', 'ingenieur'];
  const STORE = 'senspacelab.cours.v1';

  function resolveRef(ref, r) {
    const path = String(ref).slice(1).split('.');
    let v = r;
    for (const k of path) { if (v == null) return undefined; v = v[k]; }
    return v;
  }
  function resolveFn(name, r) {
    const parts = String(name).split('.');
    let obj = r;
    for (let i = 0; i < parts.length - 1; i++) { obj = obj ? obj[parts[i]] : undefined; }
    const f = obj ? obj[parts[parts.length - 1]] : undefined;
    return typeof f === 'function' ? f.bind(obj) : null;
  }
  /** Evaluates { fn, args, pick, mul } (args may hold nested { calc }, '$global.path' or '$value'). */
  function evalCalc(calc, r = root, vars = {}) {
    const c = calc && calc.calc ? calc.calc : calc;
    if (!c || !c.fn) throw new Error('calc without fn');
    const f = resolveFn(c.fn, r);
    if (!f) throw new Error('unknown engine function ' + c.fn);
    const arg = a => {
      if (a && typeof a === 'object' && a.calc) return evalCalc(a.calc, r, vars);
      if (typeof a === 'string' && a === '$value') return vars.value;
      if (typeof a === 'string' && a[0] === '$') return resolveRef(a, r);
      if (Array.isArray(a)) return a.map(arg);
      if (a && typeof a === 'object') { const o = {}; for (const k in a) o[k] = arg(a[k]); return o; }
      return a;
    };
    const args = (c.args || []).map(arg);
    let v = f(...args);
    if (c.pick) for (const k of String(c.pick).split('.')) v = v == null ? v : v[k];
    if (typeof v === 'number' && (c.mul || c.scale)) v *= (c.mul || c.scale);
    return v;
  }
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function format(x, spec = {}) {
    if (spec.fmt === 'date') { const d = new Date(x); return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
    if (spec.fmt === 'doy') { const d = new Date(Date.UTC(spec.annee || 2025, 0, Math.round(x))); return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getUTCMonth()] + (spec.annee ? ' ' + spec.annee : ''); }
    if (spec.fmt === 'jour') { const d = new Date(x); return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + MOIS[d.getUTCMonth()]; }
    if (typeof x !== 'number' || !isFinite(x)) return '—';
    let v = x, unit = spec.unite || '';
    if (spec.fmt === 'pct') { v = x * 100; unit = '%'; }
    const digits = spec.fmt === 'int' ? 0 : (spec.digits == null ? 1 : spec.digits);
    const s = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v).replace('-', '−').replace(/ /g, ' ');
    return unit ? s + (unit === '°' ? '°' : ' ' + unit) : s;
  }
  function pickDepth(t, depth) {
    if (t == null) return '';
    if (typeof t === 'string') return t;
    return t[depth] || t.lycee || t.decouverte || t.ingenieur || '';
  }
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Value of lesson.vals[name] as marked HTML (C, with function, arguments and the test that checks it). */
  function valueHtml(lesson, name, r = root, marks = true) {
    const spec = lesson.vals && lesson.vals[name];
    if (!spec) return '{' + esc(name) + '}';
    let x; try { x = evalCalc(spec.calc, r); } catch (e) { return '—'; }
    const text = format(x, spec);
    const G = r.GLMarks;
    if (!marks || !G) return `<span class="gl-val">${esc(text)}</span>`;
    const c = spec.calc.calc || spec.calc;
    return G.html(text, { mark: 'C', fn: c.fn, args: (c.args || []).map(a => (a && a.calc ? a.calc.fn + '(…)' : a)), test: 'tests/unit/cours.test.js', domain: spec.domaine, note: spec.note || (c.pick ? 'champ ' + c.pick : undefined) });
  }
  /** Text with {name} placeholders filled (and the depth variant picked). Texts are trusted HTML from GL_COURS. */
  function fill(t, lesson, opts = {}) {
    const s = pickDepth(t, opts.depth || 'lycee');
    return s.replace(/\{([a-zA-Z][\w]*)\}/g, (m, k) => (lesson.vals && lesson.vals[k] ? valueHtml(lesson, k, opts.root || root, opts.marks !== false) : m));
  }
  function findLesson(C, idOrCode) {
    if (!C || !idOrCode) return null;
    const k = String(idOrCode);
    return C.cours.find(l => l.id === k) || C.cours.find(l => l.code.toLowerCase() === k.toLowerCase()) || null;
  }
  function sourceOf(id, r = root) {
    const G = r.GL_SOURCES;
    let s = null;
    if (G) s = typeof G.get === 'function' ? G.get(id) : (G.sources && (G.sources[id] || G.sources[String(id).replace(/^s-/, '')]));
    if (!s && G && G.aliases && G.sources) s = G.sources[G.aliases[id]] || null;
    if (!s && r.GL_COURS && r.GL_COURS.sources) s = r.GL_COURS.sources[id] || null;
    if (!s) return null;
    return { id, label: s.label || s.title, url: s.url, opened: s.opened || s.ouvert || null, publisher: s.publisher || s.editeur || '', internal: !!(s.internal || s.interne) };
  }
  /** Options of a decision as [{ value, label }] (null for a range). Accepts plain values, [value, label] pairs,
   *  or the path of a global ('GLMission.BITRATES' array, 'GLMission.PLACES' object of { name }). */
  function decisionValues(dec, r = root) {
    let v = dec.valeurs;
    if (typeof v === 'string') { v = resolveRef('$' + v, r); if (v && !Array.isArray(v)) v = Object.keys(v).map(k => [k, v[k].name || v[k].label || k]); }
    if (!Array.isArray(v)) return null;
    return v.map((x, k) => (Array.isArray(x) ? { value: x[0], label: x[1] } : { value: x, label: dec.libelles ? dec.libelles[k] : null }));
  }
  function applyHref(dec, value, open) {
    const q = 'apply=' + dec.champ + ':' + encodeURIComponent(Array.isArray(value) ? value.join('|') : String(value));
    if (open && open.href) return open.href + (open.href.includes('?') ? '&' : '?') + q;
    /* `preset` (H2): the decision is meant for an Atelier template (B7: the reconstruction of GaindéSat-1A) */
    const t = dec.preset && /^[a-z0-9-]+$/.test(dec.preset) ? dec.preset : 'blank';
    return 'atelier.html?t=' + t + '&' + q;
  }
  /** Feedback category of a numeric answer: ok | ordre | x1000 | signe | faux. */
  function judge(answer, truth, tol = {}) {
    if (!isFinite(answer)) return 'vide';
    const within = (a, b) => (tol.abs != null ? Math.abs(a - b) <= tol.abs : Math.abs(a - b) <= Math.abs(b) * (tol.rel != null ? tol.rel : 0.03) + 1e-12);
    if (within(answer, truth)) return 'ok';
    if (truth !== 0 && (within(answer / 1000, truth) || within(answer * 1000, truth) || within(answer / 60, truth) || within(answer * 60, truth))) return 'x1000';
    if (within(-answer, truth)) return 'signe';
    if (truth !== 0 && answer / truth > 0.5 && answer / truth < 2) return 'ordre';
    return 'faux';
  }
  function parseNumber(s) { const t = String(s).replace(/\s| | /g, '').replace(',', '.').replace('−', '-'); return t === '' ? NaN : Number(t); }

  const pure = { ANCHORS, DEPTHS, STORE, resolveRef, resolveFn, evalCalc, format, pickDepth, fill, valueHtml, findLesson, sourceOf, decisionValues, applyHref, judge, parseNumber, esc };
  if (!root.document) return pure;

  /* ================================================================== browser part */
  const doc = root.document;
  const $ = (s, r = doc) => r.querySelector(s);
  function el(tag, attrs, parent, html) {
    const e = doc.createElement(tag);
    for (const k in attrs || {}) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); }
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  const depth = () => (DEPTHS.includes(doc.documentElement.dataset.depth) ? doc.documentElement.dataset.depth : 'lycee');
  const url = p => (root.GLShell ? root.GLShell.url(p) : p);
  const store = {
    read() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; } },
    write(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) { /* private mode */ } },
    patch(id, fn) { const s = store.read(); s.lecons = s.lecons || {}; s.lecons[id] = fn(s.lecons[id] || {}); store.write(s); return s.lecons[id]; },
  };
  const LABEL = { moment: 'Moment de mission', manip: 'Manipuler', pari: 'Parier', revele: 'Voir', formule: 'La formule', exemple: 'Exemple', exercice: 'À toi', cheznous: 'Chez nous', studio: 'Applique dans l’Atelier', fin: 'Bilan' };
  const KEYHINT = n => `<kbd>${n}</kbd>`;

  function mount(host, opts = {}) {
    const C = root.GL_COURS;
    const lesson = findLesson(C, opts.id);
    if (!lesson) return notFound(host, opts.id);
    const carnetId = 'cours:' + lesson.id;
    const screens = [{ type: 'moment' }].concat(lesson.ecrans || [], [{ type: 'fin' }]);
    const saved = store.read().lecons || {};
    const st = { i: 0, bet: null, decision: null, widgets: [], offs: [], seen: new Set(), lastState: null };
    const app = host.closest('.gl-app') || host;
    const canvas = $('[data-lesson-canvas]', app), rail = $('[data-lesson-plan]', app), insp = $('[data-lesson-inspector]', app);
    const titleEl = $('[data-lesson-title]', app), metaEl = $('[data-lesson-meta]', app), crumb = $('[data-lesson-crumb]', app);
    titleEl.textContent = lesson.titre;
    doc.title = lesson.code + ' · ' + lesson.titre + ' · SenSpaceLab';
    const pal = (C.paliers || []).find(p => p.id === lesson.palier), fil = (C.filieres || []).find(f => f.id === lesson.filiere);
    metaEl.textContent = [lesson.code, pal && pal.nom, fil && fil.nom, lesson.dureeMin + ' min'].filter(Boolean).join(' · ');
    if (crumb) crumb.textContent = lesson.code + ' · ' + lesson.titre;
    const screenEl = el('section', { class: 'ls-screen', 'aria-live': 'polite', tabindex: '-1' }, canvas);
    const nav = el('div', { class: 'ls-nav' }, canvas);
    const back = el('button', { type: 'button', class: 'btn btn-line', 'data-lesson-prev': '' }, nav, 'Revenir');
    const prog = el('div', { class: 'ls-progress', 'aria-hidden': 'true' }, nav);
    const segs = screens.map(() => el('span', {}, prog));
    const cont = el('button', { type: 'button', class: 'btn', 'data-lesson-next': '' }, nav, 'Continuer <kbd>Entrée</kbd>');
    back.addEventListener('click', () => go(st.i - 1));
    cont.addEventListener('click', () => next());
    buildPlan(); buildInspector();
    phoneSheet(app);
    if (root.GLCarnet && root.GLCarnet.etat(carnetId) === 'vierge') root.GLCarnet.etape(carnetId, 0);

    function buildPlan() {
      rail.innerHTML = '';
      const ol = el('ol', { class: 'ls-plan' }, rail);
      screens.forEach((s, i) => {
        const li = el('li', {}, ol);
        const b = el('button', { type: 'button', class: 'gl-rail-item ls-plan-item', 'data-screen': i }, li, `<span class="ls-plan-no">${String(i + 1).padStart(2, '0')}</span><span>${esc(s.titre || LABEL[s.type] || s.type)}</span><span class="ls-plan-state" aria-hidden="true"></span>`);
        b.addEventListener('click', () => go(i));
      });
    }
    function paintPlan() {
      rail.querySelectorAll('[data-screen]').forEach(b => {
        const i = +b.dataset.screen, done = st.seen.has(i) && i !== st.i;
        b.classList.toggle('is-active', i === st.i); b.classList.toggle('is-done', done);
        if (i === st.i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
        b.querySelector('.ls-plan-state').textContent = i === st.i ? 'en cours' : done ? 'fait' : '';
      });
      segs.forEach((s, i) => { s.className = i === st.i ? 'is-current' : st.seen.has(i) ? 'is-done' : ''; });
    }
    /* the inspector: folding sections (pass S, .gl-fold of the shell), only « Dans cette leçon » open at first */
    function fold(key, title, meta, body, o = {}) {
      return `<details class="gl-fold" data-fold="lecon.${key}"${o.open ? ' data-default="open"' : ''}><summary>${title}${meta != null ? ` <span class="gl-fold-meta">${meta}</span>` : ''}</summary><div class="gl-fold-body">${body}</div></details>`;
    }
    function buildInspector() {
      if (!insp) return;
      const d = depth();
      let html = '';
      const obj = lesson.objectifs || [];
      if (obj.length) html += fold('objectifs', 'Dans cette leçon', null, `<ul class="ls-list">${obj.map(o => `<li>${esc(o)}</li>`).join('')}</ul>`, { open: true });
      const vk = Object.keys(lesson.vals || {});
      if (vk.length) html += fold('chiffres', 'D’où viennent les chiffres ?', vk.length, `<p class="caption">Chaque nombre est calculé au chargement par un moteur testé du site. Clique sur la marque C pour voir la fonction.</p><dl class="ls-vals">${vk.map(k => `<dt>${esc(lesson.vals[k].label || k)}</dt><dd>${valueHtml(lesson, k)}</dd>`).join('')}</dl>`);
      if (lesson.glossaire && lesson.glossaire.length) html += fold('glossaire', 'Glossaire', lesson.glossaire.length, `<dl class="ls-gloss">${lesson.glossaire.map(([w, t]) => `<dt>${esc(w)}</dt><dd>${esc(t)}</dd>`).join('')}</dl>`);
      if (lesson.agence) html += fold('agence', 'Ce que l’agence en fait', null, `<p>${fill(lesson.agence.texte, lesson, { depth: d })}</p>${srcList(lesson.agence.src)}`);
      if (lesson.sims && lesson.sims.length) html += fold('simulation', 'Simulation réglée', null, `${lesson.sims.map(s => `<p><a class="link" href="${esc(url(s.href))}">${esc(s.label)}</a></p>`).join('')}<p class="caption">Touche <kbd>E</kbd> : l’ouvrir à côté de la leçon.</p>`);
      if (lesson.annales && lesson.annales.length) {
        /* annales[] = [{ ref: 'bac-s2' | 'bac-stidd', q: '3.1.2', calc? }] (H2): the Bac question, replayed in annales.html.
         * `calc` (GLAnnales) is checked by tests/unit/cours.test.js rule 8; its value is shown in annales.html, with its unit. */
        const EXAM = { 'bac-s2': 'Bac S2 2026', 'bac-stidd': 'Bac STIDD 2026' };
        html += fold('bac', 'Au Bac', lesson.annales.length, `<ul class="ls-list">${lesson.annales.map(a => `<li><a class="link" href="${esc(url('annales.html?sujet=' + encodeURIComponent(a.ref)))}">${esc(EXAM[a.ref] || a.ref)}, question ${esc(a.q || '')}</a></li>`).join('')}</ul>`);
      }
      const srcs = lesson.sources || [];
      html += fold('sources', 'Sources', srcs.length, srcList(srcs) || '<p class="caption">Aucune source externe : tout vient des moteurs du site.</p>');
      insp.innerHTML = `<section class="gl-insp-section ls-insp-folds"><h2 class="sr-only">Autour de la leçon</h2>${html}</section>`;
    }
    function srcList(ids) {
      if (!ids || !ids.length) return '';
      return '<ul class="ls-src">' + ids.map(id => {
        const s = sourceOf(id);
        if (!s) return `<li>${esc(id)}</li>`;
        const lab = esc(s.label || id) + (s.publisher ? ', ' + esc(s.publisher) : '');
        const when = s.opened ? ` <span class="caption">consultée le ${esc(s.opened.split('-').reverse().join('/'))}</span>` : '';
        return `<li>${s.url ? `<a href="${esc(s.url)}" rel="noopener" target="_blank">${lab}</a>` : lab + (s.internal ? ' (étude interne)' : '')}${when}</li>`;
      }).join('') + '</ul>';
    }

    function clearWidgets() { st.offs.forEach(f => f()); st.offs = []; st.widgets.forEach(w => w.dispose()); st.widgets = []; }
    function diagram(parent, name, params, o = {}) {
      if (!root.GLDiagram || !root.GLDiagram.has(name)) { el('p', { class: 'caption' }, parent, 'Schéma indisponible.'); return null; }
      const w = root.GLDiagram.create(name, parent, params || {}, o);
      st.widgets.push(w);
      st.offs.push(w.on('change', s => { st.lastState = s; statusLine(); }));
      return w;
    }
    function statusLine() {
      if (!root.GLShell) return;
      root.GLShell.status('main', `Écran ${st.i + 1} sur ${screens.length} · ${LABEL[screens[st.i].type] || ''}`);
    }
    const T = t => fill(t, lesson, { depth: depth() });

    function go(i) {
      if (i < 0 || i >= screens.length) return;
      clearWidgets();
      st.seen.add(st.i); st.i = i; st.seen.add(i);
      const s = screens[i];
      screenEl.innerHTML = '';
      screenEl.dataset.type = s.type;
      app.classList.toggle('is-moment', s.type === 'moment');
      (RENDER[s.type] || RENDER.unknown)(s, screenEl);
      fit(); requestAnimationFrame(fit); clearTimeout(fitLate); fitLate = setTimeout(() => { fit(); fitLate = setTimeout(fit, 700); }, 300);   // again once the diagram has drawn and the text marks are in
      back.disabled = i === 0;
      cont.hidden = s.type === 'fin';
      cont.innerHTML = (s.type === 'studio' ? 'Terminer la leçon' : i === 0 ? 'Commencer' : 'Continuer') + ' <kbd>Entrée</kbd>';
      paintPlan(); statusLine();
      store.patch(lesson.id, o => Object.assign(o, { ecran: i, vu: new Date().toISOString().slice(0, 10) }));
      try { const u = new URL(location.href); u.searchParams.set('e', String(i + 1)); history.replaceState(null, '', u); } catch (e) { /* file:// may refuse */ }
      if (opts.focus !== false) screenEl.focus({ preventScroll: true });
      canvas.scrollTop = 0;
    }
    function next() {
      const s = screens[st.i];
      if (s.type === 'pari' && st.bet == null) record(null);
      go(st.i + 1);
    }

    /* ---------------------------------------------------------- screens */
    function head(parent, kicker, title) {
      if (kicker) el('p', { class: 'ls-kicker' }, parent, esc(kicker));
      if (title) el('h2', { class: 'ls-h' }, parent, title);
    }
    function choices(parent, options, onPick, chosen) {
      const list = el('div', { class: 'ls-choices', role: 'group' }, parent);
      const btns = options.map((o, k) => {
        const b = el('button', { type: 'button', class: 'ls-choice', 'data-choice': k, 'aria-pressed': String(chosen === k) }, list, `<span class="ls-choice-key">${KEYHINT(k + 1)}</span><span>${o}</span>`);
        b.addEventListener('click', () => { btns.forEach(x => x.setAttribute('aria-pressed', String(x === b))); onPick(k, b); });
        return b;
      });
      return btns;
    }
    function record(k) {
      st.bet = k;
      const s = screens[st.i];
      if (root.GLCarnet && s.type === 'pari') root.GLCarnet.pari(carnetId, k == null ? 'nsp' : k, k != null && k === s.ok);
      store.patch(lesson.id, o => Object.assign(o, { pari: k }));
    }
    /* A long explanation under a figure folds (one screen = one idea): « Explication » + its first sentence as a hint.
     * Closed on arrival on every screen; the reader's choice is not carried to the next screen. */
    function prose(p, html) {
      const plain = String(html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (plain.length <= 170) return el('div', { class: 'ls-text' }, p, html);
      const d = el('details', { class: 'gl-fold is-quiet ls-prose' }, p);   // not remembered: every screen arrives with it closed
      const first = (plain.match(/^.*?[.!?…](?=\s|$)/) || [plain])[0];
      el('summary', {}, d, `Explication <span class="gl-fold-hint">${esc(first)}</span>`);
      el('div', { class: 'gl-fold-body ls-text' }, d, html);
      return d;
    }
    /* The figure shrinks until it, its controls and the title of the folded text sit above the « Revenir / Continuer »
     * bar without scrolling (1280 × 650 is a 1920 × 1080 screen at 150 %). Never below 130 px. */
    function fit() {
      screenEl.style.removeProperty('--ls-fig-h');
      const figs = [...screenEl.querySelectorAll('.dg-svg, .dg-3d')].filter(x => x.getBoundingClientRect().height > 0);
      if (!figs.length || !canvas) return;
      const main = figs.reduce((a, b) => (b.getBoundingClientRect().height > a.getBoundingClientRect().height ? b : a));
      // everything on the screen counts, but an open fold only by its title (its text may scroll)
      const ends = [...screenEl.children].filter(x => !x.hidden && x.getBoundingClientRect().height > 0).map(x => (x.matches('details') ? x.querySelector('summary') || x : x));
      const bottom = Math.max(...ends.map(x => x.getBoundingClientRect().bottom)) + canvas.scrollTop;
      // the canvas may keep a bottom padding (room for the phone sheet's peek): the sticky bar sits above it, so does the limit
    const padB = parseFloat(getComputedStyle(canvas).paddingBottom) || 0;
    const limit = canvas.getBoundingClientRect().top + canvas.clientHeight - padB - nav.offsetHeight - 6;
      const over = bottom - limit;
      if (over <= 0) return;
      const hNow = main.getBoundingClientRect().height;
      screenEl.style.setProperty('--ls-fig-h', Math.max(130, Math.floor(hNow - over)) + 'px');
    }
    let fitT = 0, fitLate = 0;
    const refit = () => { clearTimeout(fitT); fitT = setTimeout(fit, 60); };
    root.addEventListener('resize', refit);
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(refit);
    const RENDER = {
      moment(s, p) {
        const m = lesson.moment || {};
        p.classList.add('ls-moment');
        // no scene for this moment: the story alone, on one readable column (no empty night box)
        const grid = el('div', { class: 'ls-moment-grid' + (m.scene ? '' : ' is-text') }, p);
        const txt = el('div', { class: 'ls-moment-text' }, grid);
        el('p', { class: 'ls-moment-date' }, txt, /^\d{4}-\d{2}-\d{2}$/.test(m.date || '') ? esc(format(Date.parse(m.date), { fmt: 'date' })) : T(m.date || ''));
        el('p', { class: 'ls-moment-story' }, txt, T(m.texte || lesson.accroche));
        if (m.question) el('p', { class: 'ls-moment-q' }, txt, T(m.question));
        // the source stays one click away: a quiet fold whose title names the publisher (the objectives live in the inspector)
        if (m.src) {
          const ids = [].concat(m.src), first = sourceOf(ids[0]);
          const hint = first ? (first.publisher || first.label || '') : '';
          const d = el('details', { class: 'gl-fold is-quiet ls-moment-src', 'data-fold': 'lecon.moment.source' }, txt);
          el('summary', {}, d, (ids.length > 1 ? 'Sources' : 'Source') + (hint ? ` <span class="gl-fold-hint">${esc(hint)}</span>` : ''));
          el('div', { class: 'gl-fold-body caption' }, d, srcList(ids));
        }
        if (m.scene) {
          const fig = el('figure', { class: 'ls-moment-scene scene-frame', 'data-surface': 'night' }, grid);
          diagram(fig, m.scene.widget, m.scene.params, { compact: true });
          if (m.legende) el('figcaption', { class: 'caption' }, fig, esc(m.legende));
        }
      },
      manip(s, p) {
        head(p, s.consigne ? null : LABEL.manip, T(s.titre || s.consigne || ''));
        if (s.titre && s.consigne) el('p', { class: 'ls-consigne' }, p, T(s.consigne));
        const box = el('div', { class: 'ls-figure' }, p);
        const w = diagram(box, s.widget, s.params);
        const goal = el('p', { class: 'ls-goal', 'aria-live': 'polite', hidden: true }, p);
        if (w && s.but) {
          const check = state => { if (matchState(state, s.but.quand)) { goal.hidden = false; goal.innerHTML = T(s.but.texte); } };
          st.offs.push(w.on('change', check)); check(w.state());
        }
        if (s.texte) prose(p, T(s.texte));
      },
      pari(s, p) {
        head(p, LABEL.pari, T(s.q));
        el('p', { class: 'ls-consigne' }, p, 'Pas de note : choisis ce que tu crois, puis on vérifie ensemble.');
        const opts = s.options.map(o => T(o[0])).concat(['Je ne sais pas']);
        const fb = el('p', { class: 'ls-feedback', 'aria-live': 'polite' }, p);
        const prev = st.bet;
        choices(p, opts, k => {
          record(k === opts.length - 1 ? null : k);
          fb.innerHTML = k === opts.length - 1 ? 'D’accord. Regarde bien l’écran suivant.' : 'Pari noté. L’écran suivant montre ce qui se passe vraiment.';
        }, prev == null ? undefined : prev);
      },
      revele(s, p) {
        const bet = findPrev('pari');
        head(p, LABEL.revele, T(s.titre || 'Ce qui se passe vraiment'));
        if (bet) {
          const k = st.bet;
          const said = k == null ? 'Tu n’as pas parié : c’est le moment de regarder.' : `Tu avais parié : « ${T(bet.options[k][0])} ».`;
          el('p', { class: 'ls-bet' }, p, said + (k != null && k !== bet.ok && bet.options[k][1] ? ' ' + T(bet.options[k][1]) : ''));
        }
        const box = el('div', { class: 'ls-figure' }, p);
        const w = diagram(box, s.widget, s.params);
        // « Rejouer » sits with the diagram's own controls (one row less under the drawing)
        const replay = el('button', { type: 'button', class: 'btn btn-line btn-sm ls-replay' }, (w && w.el.querySelector('.dg-controls')) || p, 'Rejouer');
        replay.addEventListener('click', () => w && w.reveal());
        if (w) setTimeout(() => w.reveal().then(refit), 250);
        if (s.texte) prose(p, T(s.texte));
      },
      formule(s, p) {
        head(p, LABEL.formule, T(s.titre || ''));
        // the formula box carries its engine on the right (one line less than a caption under the drawing)
        const fbox = el('div', { class: 'ls-formula' }, p);
        const f = el('div', Object.assign({ class: 'ls-formula-expr', role: 'math', 'aria-live': 'off' }, s.affiche ? { 'aria-label': s.affiche } : {}), fbox);
        if (s.moteur) el('p', { class: 'caption ls-engine' }, fbox, `Calculé par <code>${esc(s.moteur)}</code>, fonction testée du site`);
        const box = el('div', { class: 'ls-figure is-small' }, p);
        const wName = s.widget || (s.lie && s.lie.widget);
        const w = wName ? diagram(box, wName, s.params || {}, { compact: true }) : null;
        const parts = s.f || [esc(s.affiche || '')].concat(s.lie && s.lie.var ? ['<span class="ls-sep">avec</span>', s.lie.var + ' = ', { v: s.lie.var, digits: 2 }] : []);
        const paint = state => {
          f.innerHTML = parts.map(t => {
            if (typeof t === 'string') return `<span>${t}</span>`;
            const v = state ? state[t.v] : null;
            if (typeof v !== 'number') return '';
            return `<b class="ls-live">${esc(format(typeof v === 'number' && t.mul ? v * t.mul : v, t))}</b>`;
          }).join('');
        };
        paint(w ? w.state() : null);
        if (w) st.offs.push(w.on('change', paint));
        if (s.texte) prose(p, T(s.texte));
      },
      exemple(s, p) {
        head(p, LABEL.exemple, T(s.titre || 'Exemple travaillé'));
        if (s.texte) el('div', { class: 'ls-text' }, p, T(s.texte));
        const fades = s.fade || [0];
        const seg = el('div', { class: 'gl-seg ls-fade', role: 'group', 'aria-label': 'Étapes masquées' }, p);
        const table = el('ol', { class: 'ls-steps' }, p);
        let cur = 0;
        const buttons = fades.map((n, k) => {
          const b = el('button', { type: 'button', 'aria-pressed': String(k === 0) }, seg, n === 0 ? 'Exemple complet' : `À toi : ${n} étape${n > 1 ? 's' : ''}`);
          b.addEventListener('click', () => { cur = k; buttons.forEach((x, j) => x.setAttribute('aria-pressed', String(j === k))); paint(); });
          return b;
        });
        function paint() {
          table.innerHTML = '';
          const hide = fades[cur];
          s.etapes.forEach((e, j) => {
            const li = el('li', {}, table);
            el('span', { class: 'ls-step-label' }, li, T(e.label));
            const masked = j >= s.etapes.length - hide;
            let x; try { x = evalCalc(e.calc); } catch (err) { x = NaN; }
            if (!masked) { el('span', { class: 'ls-step-value' }, li, root.GLMarks ? root.GLMarks.html(format(x, e), { mark: 'C', fn: (e.calc.calc || e.calc).fn, args: (e.calc.calc || e.calc).args, test: 'tests/unit/cours.test.js' }) : esc(format(x, e))); return; }
            const id = 'ls-in-' + Math.random().toString(36).slice(2, 8);
            const lab = el('label', { class: 'ls-step-input', for: id }, li, '<span class="sr-only">Ta valeur</span>');
            const inp = el('input', { id, class: 'gl-input', inputmode: 'decimal', autocomplete: 'off' }, lab);
            el('span', { class: 'ls-unit' }, lab, esc(e.unite || ''));
            const out = el('span', { class: 'ls-step-check', 'aria-live': 'polite' }, li);
            const check = () => { const j2 = judge(parseNumber(inp.value), x, e.tol || { rel: 0.02 }); out.textContent = j2 === 'ok' ? 'Juste.' : j2 === 'vide' ? '' : 'Pas encore : refais le calcul de l’étape au-dessus.'; li.classList.toggle('is-ok', j2 === 'ok'); };
            inp.addEventListener('change', check);
            inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); check(); } });
          });
        }
        paint();
      },
      exercice(s, p) {
        head(p, LABEL.exercice, T(s.enonce));
        const fb = el('div', { class: 'ls-feedback', 'aria-live': 'polite' }, p);
        if (s.options) {
          choices(p, s.options.map(T), k => {
            fb.innerHTML = (k === s.ok ? '<b>Juste.</b> ' : '<b>Pas tout à fait.</b> ') + T(s.explication || '');
            fb.dataset.ok = String(k === s.ok);
          });
          return;
        }
        const truth = evalCalc(s.reponse.calc);
        const form = el('form', { class: 'ls-answer', novalidate: true }, p);
        const id = 'ls-ans-' + lesson.id;
        el('label', { for: id, class: 'sr-only' }, form, 'Ta réponse');
        const inp = el('input', { id, class: 'gl-input ls-answer-input', inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': id + '-u' }, form);
        el('span', { id: id + '-u', class: 'ls-unit' }, form, esc(s.reponse.unite || ''));
        el('button', { type: 'submit', class: 'btn btn-line' }, form, 'Vérifier');
        const show = el('button', { type: 'button', class: 'btn btn-line btn-sm', hidden: true }, p, 'Voir la correction');
        let tries = 0;
        form.addEventListener('submit', ev => {
          ev.preventDefault();
          const j = judge(parseNumber(inp.value), truth, s.reponse.tol || {});
          if (j === 'vide') { fb.textContent = 'Écris un nombre.'; return; }
          tries++;
          const ALIAS = { x1000: ['x1000', 'unite'], signe: ['signe', 'sens'], ordre: ['ordre', 'rayon'], faux: ['faux'] };
          const ind = s.indices || [];
          const hint = ind.find(x => (ALIAS[j] || [j]).includes(x.si)) || ind.find(x => x.si === 'faux') || (j !== 'ok' && tries >= 2 ? ind[0] : null);
          const MSG = { ok: '<b>Juste.</b>', ordre: '<b>Le bon ordre de grandeur</b>, mais pas encore la bonne valeur.', x1000: '<b>Regarde les unités</b> : ton résultat est juste à un facteur près (1 000 ou 60).', signe: '<b>Regarde le signe.</b>', faux: '<b>Pas encore.</b>' };
          fb.innerHTML = MSG[j] + (j !== 'ok' && hint ? ' ' + T(hint.texte) : '');
          fb.dataset.ok = String(j === 'ok');
          if (j === 'ok' || tries >= 2) show.hidden = false;
        });
        show.addEventListener('click', () => {
          const c = s.reponse.calc.calc || s.reponse.calc;
          el('p', { class: 'ls-correction' }, p, 'Correction : ' + (root.GLMarks ? root.GLMarks.html(format(truth, s.reponse), { mark: 'C', fn: c.fn, args: c.args, test: 'tests/unit/cours.test.js' }) : esc(format(truth, s.reponse))) + (s.correction ? ' ' + T(s.correction) : ''));
          show.hidden = true;
        });
      },
      cheznous(s, p) {
        head(p, LABEL.cheznous, T(s.titre || ''));
        if (s.widget) { const box = el('div', { class: 'ls-figure' }, p); diagram(box, s.widget, s.params); prose(p, T(s.texte)); }
        else el('div', { class: 'ls-text' }, p, T(s.texte));
        if (s.liens) el('p', { class: 'ls-links' }, p, s.liens.map(([l, h]) => `<a class="link" href="${esc(url(h))}">${esc(l)}</a>`).join(' · '));
        const ids = [].concat(s.src || s.sources || []);
        if (ids.length) el('div', { class: 'ls-src-inline caption' }, p, 'Sources : ' + srcList(ids));
      },
      studio(s, p) { renderStudio(s, p); },
      fin(s, p) {
        head(p, LABEL.fin, 'Leçon terminée');
        const d = (store.read().lecons || {})[lesson.id] || {};
        if (d.decision) el('p', { class: 'ls-text' }, p, `Ta décision : <b>${esc(d.decision.phrase || '')}</b>`);
        if (root.GLCarnet) el('p', { class: 'ls-text' }, p, 'Ton carnet garde cette leçon. Une question de rappel te sera proposée dans quelques jours, pour vérifier que l’idée est restée.');
        const nexts = (C.cours || []).filter(l => l.id !== lesson.id && ((l.prerequis || []).some(q => q.id === lesson.id) || (l.filiere === lesson.filiere && l.code > lesson.code))).slice(0, 3);
        if (nexts.length) el('div', { class: 'ls-next' }, p, '<p class="ls-kicker">Ensuite</p>' + nexts.map(l => `<a class="ls-next-item" href="${esc(url('lecon.html?l=' + l.id))}"><span class="ls-plan-no">${esc(l.code)}</span> ${esc(l.titre)}</a>`).join(''));
        el('p', {}, p, `<a class="link" href="${esc(url('cours.html'))}">Revenir à la carte des leçons</a>`);
        if (root.GLCarnet) root.GLCarnet.encre(carnetId);
      },
      unknown(s, p) { el('p', {}, p, esc(s.type)); },
    };
    function findPrev(type) { for (let k = st.i - 1; k >= 0; k--) if (screens[k].type === type) return screens[k]; return null; }

    function renderStudio(s, p) {
      const dec = (lesson.decisions || []).find(d => d.id === s.decision);
      head(p, LABEL.studio, dec ? T(dec.question) : '');
      if (!dec) return;
      const values = decisionValues(dec);
      const prev = ((store.read().lecons || {})[lesson.id] || {}).decision;
      const multi = dec.type === 'multi';
      let value = prev && prev.champ === dec.champ ? prev.value : (dec.defaut != null ? dec.defaut : (values ? values[0].value : dec.valeurs.min));
      if (multi && !Array.isArray(value)) value = [value];
      const pick = el('div', { class: 'ls-decide' }, p);
      const conseq = el('div', { class: 'ls-conseq', 'aria-live': 'polite' }, p);
      if (values) {
        const seg = el('div', { class: 'gl-seg ls-decide-seg', role: 'group', 'aria-label': dec.question ? pickDepth(dec.question).replace(/<[^>]+>/g, '') : 'Choix' }, pick);
        const isOn = v => (multi ? value.includes(v) : v === value);
        const bs = values.map((o, k) => {
          const b = el('button', { type: 'button', 'aria-pressed': String(isOn(o.value)), 'data-value': String(o.value), 'data-choice': k < 4 ? k : null }, seg, `${k < 4 ? KEYHINT(k + 1) + ' ' : ''}${esc(labelOf(o.value))}`);
          b.addEventListener('click', () => {
            if (multi) { value = isOn(o.value) ? value.filter(x => x !== o.value) : value.concat([o.value]); if (!value.length) value = [o.value]; }
            else value = o.value;
            bs.forEach((x, j) => x.setAttribute('aria-pressed', String(isOn(values[j].value)))); update();
          });
          return b;
        });
      } else {
        const sl = root.GLDiagram.slider(pick, { label: pickDepth(dec.etiquette) || 'Valeur', min: dec.valeurs.min, max: dec.valeurs.max, step: dec.valeurs.step || 1, value, unit: dec.unite, digits: dec.digits || 0 });
        sl.on(v => { value = v; update(); });
      }
      const why = el('label', { class: 'ls-why' }, p, '<span>Ta justification, en une phrase</span>');
      const ta = el('textarea', { class: 'gl-input', rows: 2 }, why);
      ta.value = prev && prev.why ? prev.why : '';
      const actions = el('div', { class: 'ls-actions' }, p);
      const open = root.GLOpenMission ? root.GLOpenMission.get() : null;
      let sendBtn = null;
      if (open) { sendBtn = el('button', { type: 'button', class: 'btn', 'data-send': '' }, actions, `Envoyer à ${esc(open.name)}${open.variant ? ' · variante ' + esc(open.variant) : ''}`); }
      const link = el('a', { class: open ? 'btn btn-line' : 'btn', 'data-apply': '' }, actions, open ? 'Ouvrir dans l’Atelier' : 'Appliquer dans l’Atelier');
      const note = el('p', { class: 'caption' }, p, (dec.controles && dec.controles.length ? 'Contrôles de l’Atelier concernés : ' + dec.controles.map(c => esc(CHECKS[c] || c)).join(', ') + '. ' : '') + 'C’est le calcul de l’Atelier qui juge ta mission, pas la leçon.');
      void note;
      function phrase() { return (dec.gabarit ? pickDepth(dec.gabarit).replace('{value}', labelOf(value)).replace(/\{[^}]+\}/g, labelOf(value)).replace(/,? ?parce que…$/, '') : labelOf(value)) + (ta.value.trim() ? ', parce que ' + ta.value.trim().replace(/^parce que\s*/i, '') : ''); }
      function labelOf(v) {
        if (Array.isArray(v)) return v.map(labelOf).join(', ');
        const o = values ? values.find(x => x.value === v) : null;
        if (o && o.label) return pickDepth(o.label);
        if (typeof v === 'boolean') return v ? 'oui' : 'non';
        return typeof v === 'number' ? format(v, { digits: dec.digits || 0, unite: dec.unite }) : String(v);
      }
      function save() { store.patch(lesson.id, o => Object.assign(o, { decision: { champ: dec.champ, value, why: ta.value.trim(), phrase: phrase(), date: new Date().toISOString() } })); }
      function update() {
        link.href = url(applyHref(dec, value, root.GLOpenMission ? root.GLOpenMission.get() : null));
        conseq.innerHTML = (dec.consequences || []).map(c => { let x; try { x = evalCalc(c.calc, root, { value }); } catch (e) { x = NaN; } const cc = c.calc.calc || c.calc; return `<p>${esc(pickDepth(c.label))} : ${root.GLMarks ? root.GLMarks.html(format(x, c), { mark: 'C', fn: cc.fn, args: cc.args.map(a => (a === '$value' ? value : a)), test: 'tests/unit/cours.test.js' }) : esc(format(x, c))}</p>`; }).join('');
        save();
      }
      ta.addEventListener('input', save);
      link.addEventListener('click', save);
      if (sendBtn) sendBtn.addEventListener('click', () => {
        save();
        root.GLOpenMission.send({ field: dec.champ, value, unit: dec.unite || '', label: (pickDepth(dec.etiquette) || dec.champ) + ' ' + labelOf(value) + (dec.unite ? ' ' + dec.unite : ''), lesson: lesson.code, why: ta.value.trim() || null, from: 'lecon.html?l=' + lesson.id }, { sourceEl: sendBtn });
      });
      update();
    }
    const CHECKS = { energie: 'énergie', liaison: 'liaison radio', donnees: 'données', image: 'image', delai: 'délai', vie: 'durée de vie' };

    /* ---------------------------------------------------------- keyboard */
    const unbind = [];
    const K = root.GLKeys, CMD = root.GLCommands;
    const notOn = e => { const t = e.target; if (!t || !t.tagName) return true; const tag = t.tagName.toLowerCase(); if (tag === 'button' || tag === 'a' || tag === 'textarea' || tag === 'select' || tag === 'summary') return false; if (tag === 'input' && t.type !== 'range') return false; return !(t.closest && t.closest('.gl-palette, .gl-menu, .gl-dialog, .gl-peek')); };
    if (K) {
      unbind.push(K.bind('enter', () => next(), { allowInInput: true, when: notOn }));
      unbind.push(K.bind('j', () => next()));
      unbind.push(K.bind('arrowdown', () => next(), { when: notOn }));
      unbind.push(K.bind('k', () => go(st.i - 1)));
      unbind.push(K.bind('arrowup', () => go(st.i - 1), { when: notOn }));
      [1, 2, 3, 4].forEach(n => unbind.push(K.bind(String(n), () => { const b = screenEl.querySelector(`[data-choice="${n - 1}"]`); if (b) { b.click(); b.focus(); } })));
    }
    if (CMD) {
      const reg = c => { try { unbind.push(CMD.register(Object.assign({ group: 'Leçons' }, c))); } catch (e) { /* already registered */ } };
      reg({ id: 'cours.continue', title: 'Continuer la leçon', shortcut: 'enter', bindKey: false, hint: 'Entrée, J ou ↓', keywords: 'suivant écran', run: () => next() });
      reg({ id: 'cours.back', title: 'Revenir à l’écran précédent', shortcut: 'k', bindKey: false, hint: 'K ou ↑', run: () => go(st.i - 1) });
      reg({ id: 'cours.answer', title: 'Répondre (1 à 4)', shortcut: '1', bindKey: false, hint: '1 à 4', run: () => {} });
      reg({ id: 'cours.atelier', title: 'Ouvrir l’Atelier à côté de la leçon', shortcut: 's', keywords: 'atelier mission côté', run: () => split('atelier') });
      if (lesson.sims && lesson.sims.length) reg({ id: 'cours.sim', title: 'Ouvrir la simulation réglée', shortcut: 'e', keywords: 'simulation', run: () => split('sim') });
      reg({ id: 'cours.split', title: 'Vue partagée : leçon et Atelier', shortcut: 'mod+shift+\\', keywords: 'partager côte à côte', run: () => split() });
      reg({ id: 'cours.map', title: 'Carte des leçons', href: 'cours.html', keywords: 'cours leçons carte' });
    }

    /* ---------------------------------------------------------- split view (Arc split): lesson left, Atelier or sim right */
    let pane = null, paneKind = null;
    function split(kind) {
      const want = kind || (paneKind ? null : 'atelier');
      if (!want || (pane && paneKind === want)) { if (pane) { pane.remove(); pane = null; paneKind = null; app.classList.remove('is-split'); } return; }
      const href = want === 'sim' && lesson.sims && lesson.sims[0] ? lesson.sims[0].href : 'atelier.html';
      const full = url(href) + (href.includes('?') ? '&' : '?') + 'embed=1';
      if (root.innerWidth < 1024) { root.open(url(href), '_blank', 'noopener'); return; }
      if (!pane) { pane = el('div', { class: 'ls-split' }, app); }
      pane.innerHTML = '';
      const bar = el('div', { class: 'ls-split-bar' }, pane, `<span>${want === 'sim' ? esc(lesson.sims[0].label) : 'Atelier'}</span>`);
      const x = el('button', { type: 'button', class: 'gl-icon-btn', 'aria-label': 'Fermer la vue partagée' }, bar, '<svg width="18" height="18" aria-hidden="true"><use href="#i-close"/></svg>');
      x.addEventListener('click', () => split(paneKind));
      el('iframe', { src: full, title: want === 'sim' ? 'Simulation' : 'Atelier', loading: 'lazy' }, pane);
      paneKind = want; app.classList.add('is-split');
    }
    // decisions also travel to an Atelier opened on the side (file://: origin null, checked by event.source)
    root.addEventListener('message', e => { if (pane && e.source === (pane.querySelector('iframe') || {}).contentWindow && e.data && e.data.type === 'gl-atelier-ready') { /* the Atelier listens to gl-apply */ } });
    app.addEventListener('click', e => { const b = e.target.closest('[data-split]'); if (b) split(b.dataset.split || undefined); });

    const onDepth = () => { buildInspector(); go(st.i); };
    const offDepth = root.GLProfile ? root.GLProfile.on(k => { if (k === 'depth' || k === '*') onDepth(); }) : null;
    app.querySelectorAll('[data-depth-pick]').forEach(b => b.addEventListener('click', () => { if (root.GLProfile) root.GLProfile.set('depth', b.dataset.depthPick); else { doc.documentElement.dataset.depth = b.dataset.depthPick; onDepth(); } paintDepth(); }));
    // narrow screens: depth and « Atelier à côté » move into a « … » menu (same pattern as the Atelier)
    const DEPTH_LABELS = { decouverte: 'Découverte', lycee: 'Lycée', ingenieur: 'Ingénieur' };
    app.addEventListener('click', e => {
      const b = e.target.closest('[data-ls-more]'); if (!b || !root.GLContextMenu) return;
      const items = [{ label: 'Profondeur du texte', disabled: true }];
      DEPTHS.forEach(d => items.push({ label: (d === depth() ? '● ' : '') + DEPTH_LABELS[d], run: () => { const p = app.querySelector(`[data-depth-pick="${d}"]`); if (p) p.click(); } }));
      items.push({ sep: true }, { label: paneKind === 'atelier' ? 'Fermer l’Atelier à côté' : (root.innerWidth < 1024 ? 'Ouvrir l’Atelier dans un nouvel onglet' : 'Ouvrir l’Atelier à côté'), shortcut: 'S', run: () => split('atelier') });
      const r = b.getBoundingClientRect();
      root.GLContextMenu.open(Math.max(8, Math.min(r.right - 240, innerWidth - 248)), r.bottom + 4, items);
    });
    function paintDepth() { app.querySelectorAll('[data-depth-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.depthPick === depth()))); }
    paintDepth();

    const start = Math.max(0, Math.min(screens.length - 1, (opts.screen || 1) - 1));
    for (let k = 0; k < start; k++) st.seen.add(k);
    st.i = start;
    go(start);
    if (saved[lesson.id] && saved[lesson.id].pari !== undefined) st.bet = saved[lesson.id].pari;
    return {
      lesson, get index() { return st.i; }, screens, go, next, prev: () => go(st.i - 1), split,
      sendDecision() { const b = screenEl.querySelector('[data-send]'); if (b) b.click(); },
      dispose() { clearWidgets(); unbind.forEach(f => f && f()); if (offDepth) offDepth(); },
    };
  }
  /* Phone and tablet (< 1024 px): the inspector sheet starts closed, so the screen and its « Revenir / Continuer » bar
   * get the whole height; « i » opens it half way and closes it again (GLInspector does it since the v8 integration:
   * a 64 px peek only shows a title). Also used by cours.html. */
  function phoneSheet(app) {
    if (!app || !root.matchMedia || !root.matchMedia('(max-width: 1023px)').matches) return;
    app.dataset.inspector = 'hidden';
    if (root.GLInspector && root.GLInspector.syncExpanded) root.GLInspector.syncExpanded(app);
  }
  function matchState(state, when) {
    if (!state || !when) return false;
    return Object.keys(when).every(k => { const w = when[k], v = state[k]; return Array.isArray(w) ? v >= w[0] && v <= w[1] : v === w; });
  }
  function notFound(host, id) {
    const app = host.closest('.gl-app') || host;
    const c = $('[data-lesson-canvas]', app) || host;
    c.innerHTML = `<div class="gl-empty"><h2>Leçon introuvable</h2><p>Aucune leçon ne porte l’identifiant « ${esc(id || '')} ». Elle est peut-être encore en préparation.</p><a class="btn" href="${esc(url('cours.html'))}">Voir la carte des leçons</a></div>`;
    return null;
  }

  function auto() {
    const host = doc.querySelector('[data-lesson-root]');
    if (!host) return;
    const q = new URLSearchParams(location.search);
    const id = q.get('l') || (location.hash ? (ANCHORS[location.hash.slice(1)] || location.hash.slice(1)) : '') || (root.GL_COURS && root.GL_COURS.cours[0] && root.GL_COURS.cours[0].id);
    root.GLLesson.current = mount(host, { id, screen: parseInt(q.get('e'), 10) || 1, focus: false });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', auto); else setTimeout(auto, 0);

  return Object.assign(pure, { mount, matchState, phoneSheet });
});
