/* SenSpaceLab v7 — cours.html: the map of the lessons (levels × tracks), the sky by floors, and the printable v6
 * sheets kept in <template id="cours-fiches">. Lot H, agent H1. Plan §5.4 and §8, R6 §8 and §10.
 * Views: ?vue=carte (default) | ciel | fiches. Reserved v6 anchors (contrats §11): cours.html#kepler opens the lesson
 * C2 when it exists (lecon.html?l=kepler-geo), otherwise the printable sheet #kepler.
 * Progress is read from localStorage 'senspacelab.cours.v1' (written by js/ui/lesson.js) and from GLCarnet. */
(function () {
  'use strict';
  const C = window.GL_COURS, L = window.GLLesson;
  const app = document.querySelector('[data-app="cours"]');
  if (!C || !app) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const url = p => (window.GLShell ? GLShell.url(p) : p);
  const ANCHORS = C.ANCHORS || (L && L.ANCHORS) || {};

  /* ------------------------------------------------------------ anchors first: an old link opens the lesson */
  const hash = decodeURIComponent(location.hash.slice(1));
  const q = new URLSearchParams(location.search);
  if (hash && ANCHORS[hash]) {
    const lesson = C.cours.find(l => l.code === ANCHORS[hash]);
    if (lesson && q.get('vue') !== 'fiches') { location.replace(url('lecon.html?l=' + lesson.id)); return; }
  }

  /* ------------------------------------------------------------ data */
  const written = new Map(C.cours.map(l => [l.code, l]));
  const all = (C.catalogue || []).map(c => Object.assign({}, c, written.get(c.code) ? { lesson: written.get(c.code) } : {}));
  for (const l of C.cours) if (!all.some(c => c.code === l.code)) all.push({ code: l.code, titre: l.titre, palier: l.palier, filiere: l.filiere, dureeMin: l.dureeMin, etage: l.etage, lesson: l });
  const store = () => { try { return (JSON.parse(localStorage.getItem('senspacelab.cours.v1')) || {}).lecons || {}; } catch (e) { return {}; } };
  function stateOf(c) {
    if (!c.lesson) return 'soon';
    const s = store()[c.lesson.id];
    let k = null; try { k = window.GLCarnet ? GLCarnet.etat('cours:' + c.lesson.id) : null; } catch (e) { k = null; }
    if (k === 'couleur') return 'mastered';
    if (k === 'encre' || (s && s.decision)) return 'done';
    if (s && s.ecran != null) return 'started';
    return 'new';
  }
  const STATE_LABEL = { soon: 'en préparation', new: 'à découvrir', started: 'commencée', done: 'terminée', mastered: 'maîtrisée' };
  const palierOf = id => (C.paliers || []).find(p => p.id === id) || { id, nom: id };
  const filiereOf = id => (C.filieres || []).find(f => f.id === id) || { id, nom: id };

  /* ------------------------------------------------------------ filters */
  const filters = { palier: new Set(), filiere: new Set(), text: '' };
  function facet(name, items) {
    const box = $(`[data-facet="${name}"]`, app);
    box.innerHTML = items.map(it => `<button type="button" class="cs-chip" data-value="${esc(it.id)}" aria-pressed="false"><span class="cs-chip-id">${esc(it.id)}</span>${esc(it.nom)}</button>`).join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-value]'); if (!b) return;
      const set = filters[name], v = b.dataset.value;
      if (set.has(v)) set.delete(v); else set.add(v);
      b.setAttribute('aria-pressed', String(set.has(v)));
      render();
    });
  }
  facet('palier', C.paliers || []); facet('filiere', C.filieres || []);
  const norm = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const visible = c => (!filters.palier.size || filters.palier.has(c.palier)) && (!filters.filiere.size || filters.filiere.has(c.filiere))
    && (!filters.text || norm(c.code + ' ' + c.titre + ' ' + (c.lesson ? c.lesson.accroche || '' : '') + ' ' + filiereOf(c.filiere).nom).includes(norm(filters.text)));
  const search = $('[data-search]', app);
  search.addEventListener('input', () => { filters.text = search.value.trim(); render(); });

  /* ------------------------------------------------------------ a lesson card */
  function card(c) {
    const st = stateOf(c);
    const meta = `<span class="cs-card-meta"><span class="cs-dot" data-state="${st}" aria-hidden="true"></span>${c.dureeMin ? esc(c.dureeMin) + ' min · ' : ''}${esc(STATE_LABEL[st])}</span>`;
    const body = `<span class="cs-card-code">${esc(c.code)}</span><span class="cs-card-title">${esc(c.titre)}</span>${meta}`;
    if (!c.lesson) return `<div class="cs-card" data-state="soon" data-code="${esc(c.code)}">${body}</div>`;
    return `<a class="cs-card" data-state="${st}" data-code="${esc(c.code)}" href="${esc(url('lecon.html?l=' + c.lesson.id))}">${body}</a>`;
  }

  /* ------------------------------------------------------------ view: map */
  function renderMap() {
    const box = $('[data-map]', app);
    const cols = (C.filieres || []).filter(f => !filters.filiere.size || filters.filiere.has(f.id));
    const rows = (C.paliers || []).filter(p => !filters.palier.size || filters.palier.has(p.id));
    let html = `<div class="cs-grid" style="--cols:${cols.length}" role="table" aria-label="Leçons par palier et par filière">`;
    html += `<div class="cs-row cs-row-head" role="row"><span class="cs-corner" role="columnheader">Palier</span>${cols.map(f => `<span class="cs-colhead" role="columnheader">${esc(f.nom)}</span>`).join('')}</div>`;
    let shown = 0;
    for (const p of rows) {
      const cells = cols.map(f => {
        const items = all.filter(c => c.palier === p.id && c.filiere === f.id && visible(c));
        shown += items.length;
        return `<div class="cs-cell${items.length ? '' : ' is-empty'}" role="cell"><span class="cs-cell-label">${esc(f.nom)}</span>${items.map(card).join('')}</div>`;
      });
      html += `<div class="cs-row" role="row"><div class="cs-rowhead" role="rowheader"><b>${esc(p.id)}</b><span>${esc(p.nom)}</span><small>${esc(p.public || '')}</small></div>${cells.join('')}</div>`;
    }
    html += '</div>';
    box.innerHTML = shown ? html : '<p class="cs-empty">Aucune leçon ne correspond à ces filtres.</p>';
  }

  /* ------------------------------------------------------------ view: the sky by floors */
  function renderSky() {
    const box = $('[data-sky]', app);
    /* The six floors are static sections in cours.html (id = floor id, so cours.html?vue=ciel#leo resolves without
     * script); they are filled here, and created only if the page lacks one. */
    (C.etages || []).forEach(e => {
      const items = all.filter(c => c.etage === e.id && visible(c));
      let alt = '';
      if (e.calc && L) {
        try {
          const x = L.evalCalc(e.calc), txt = L.format(x, { unite: 'km', digits: 0 });
          alt = window.GLMarks ? GLMarks.html(txt, { mark: 'C', fn: e.calc.fn, args: e.calc.args, test: 'tests/unit/physics.test.js' }) : esc(txt);
        } catch (err) { alt = ''; }
      }
      let sec = box.querySelector(`.cs-floor[data-etage="${e.id}"]`);
      if (!sec) { sec = document.createElement('section'); sec.className = 'cs-floor'; sec.id = e.id; sec.dataset.etage = e.id; box.appendChild(sec); }
      sec.setAttribute('aria-labelledby', 'fl-' + e.id);
      sec.innerHTML = `<div class="cs-floor-name"><h3 id="fl-${esc(e.id)}">${esc(e.nom)}</h3>${alt ? `<p class="cs-floor-alt">${alt} d’altitude</p>` : ''}<p>${esc(e.texte)}</p></div>
        <div class="cs-floor-lessons">${items.length ? items.map(card).join('') : '<span class="cs-floor-none">Aucune leçon avec ces filtres.</span>'}</div>`;
    });
  }

  /* ------------------------------------------------------------ view: printable sheets (v6) */
  let fichesReady = false;
  function renderFiches() {
    if (fichesReady) return;
    const t = document.getElementById('cours-fiches');
    if (!t) return;
    $('[data-fiches]', app).appendChild(t.content.cloneNode(true));
    fichesReady = true;
  }

  /* ------------------------------------------------------------ inspector */
  const detail = $('[data-detail]', app);
  function showDetail(code) {
    const c = all.find(x => x.code === code);
    if (!c) return;
    const l = c.lesson;
    let html = `<section class="gl-insp-section"><p class="cs-insp-code">${esc(c.code)} · ${esc(palierOf(c.palier).nom)} · ${esc(filiereOf(c.filiere).nom)}</p><h2 class="cs-insp-title">${esc(c.titre)}</h2>`;
    if (!l) { detail.innerHTML = html + '<p>Cette leçon est en préparation.</p></section>'; return; }
    html += `<p>${esc(l.accroche || '')}</p><p class="caption">${esc(l.dureeMin)} min · ${esc(STATE_LABEL[stateOf(c)])}</p>`;
    html += `<p><a class="btn" href="${esc(url('lecon.html?l=' + l.id))}">${stateOf(c) === 'started' ? 'Reprendre' : 'Commencer'}</a></p></section>`;
    if (l.objectifs && l.objectifs.length) html += `<section class="gl-insp-section"><h3>Tu vas</h3><ul class="cs-list">${l.objectifs.map(o => `<li>${esc(typeof o === 'string' ? o : o.texte)}</li>`).join('')}</ul></section>`;
    const pre = (l.prerequis || []).map(p => C.cours.find(x => x.id === p.id)).filter(Boolean);
    if (pre.length) html += `<section class="gl-insp-section"><h3>Conseillé avant</h3><ul class="cs-list">${pre.map(x => `<li><a class="link" href="${esc(url('lecon.html?l=' + x.id))}">${esc(x.code)} · ${esc(x.titre)}</a></li>`).join('')}</ul></section>`;
    const dec = (l.decisions || [])[0];
    if (dec && L) html += `<section class="gl-insp-section"><h3>Ta décision dans l’Atelier</h3><p>${esc(L.pickDepth(dec.question).replace(/<[^>]+>/g, '').replace(/\{\w+\}/g, '…'))}</p></section>`;
    detail.innerHTML = html;
  }
  app.addEventListener('focusin', e => { const c = e.target.closest('.cs-card'); if (c) showDetail(c.dataset.code); });
  app.addEventListener('pointerover', e => { const c = e.target.closest('.cs-card'); if (c && window.matchMedia && matchMedia('(hover: hover)').matches) showDetail(c.dataset.code); });
  function defaultDetail() {
    const parcours = [['Collégien', ['A1', 'A2', 'A5', 'A6', 'A7', 'A8', 'A4', 'A3', 'A9']], ['Lycéen', ['A1', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7']], ['Révision Bac STIDD', ['B1', 'B2', 'C1', 'C4']], ['Juste curieux', ['A1', 'A5', 'B7', 'A9']]];
    const hover = window.matchMedia && matchMedia('(hover: hover)').matches;   // a touch screen has no hover: say what a tap does
    detail.innerHTML = '<section class="gl-insp-section"><h2 class="cs-insp-title">Par où commencer ?</h2><p>' + (hover ? 'Passe sur une leçon pour voir ce qu’elle contient, ou suis un parcours.' : 'Touche une leçon pour l’ouvrir, ou suis un parcours.') + '</p></section>'
      + parcours.map(([n, codes]) => `<section class="gl-insp-section"><h3>${esc(n)}</h3><p class="cs-path">${codes.map(k => { const c = all.find(x => x.code === k); return c && c.lesson ? `<a href="${esc(url('lecon.html?l=' + c.lesson.id))}" title="${esc(c.titre)}">${esc(k)}</a>` : `<span title="en préparation">${esc(k)}</span>`; }).join(' · ')}</p></section>`).join('')
      + `<section class="gl-insp-section"><h3>États d’une leçon</h3><ul class="cs-legend">${['new', 'started', 'done', 'mastered', 'soon'].map(s => `<li><span class="cs-dot" data-state="${s}" aria-hidden="true"></span>${STATE_LABEL[s]}</li>`).join('')}</ul></section>`;
  }

  /* ------------------------------------------------------------ views */
  const VIEWS = ['carte', 'ciel', 'fiches'];
  const FLOORS = (C.etages || []).map(e => e.id);
  let view = VIEWS.includes(q.get('vue')) ? q.get('vue') : (hash && ANCHORS[hash] ? 'fiches' : (FLOORS.includes(hash) ? 'ciel' : 'carte'));
  function setView(v, push) {
    view = v;
    $$('[data-view]', app).forEach(s => { s.hidden = s.dataset.view !== v; });
    $$('[data-vue]', app).forEach(a => { if (a.dataset.vue === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    app.dataset.vue = v;
    if (v === 'fiches') renderFiches();
    render();
    if (push) { try { const u = new URL(location.href); u.searchParams.set('vue', v); u.hash = ''; history.replaceState(null, '', u); } catch (e) { /* file:// may refuse */ } }
  }
  $$('[data-vue]', app).forEach(a => a.addEventListener('click', e => { e.preventDefault(); setView(a.dataset.vue, true); }));
  function render() {
    if (view === 'carte') renderMap(); else if (view === 'ciel') renderSky();
    const ready = all.filter(c => c.lesson), done = ready.filter(c => ['done', 'mastered'].includes(stateOf(c))).length;
    $('[data-progress]', app).textContent = `${done} leçon${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} sur ${ready.length} disponibles, ${all.length} prévues.`;
    if (window.GLShell) GLShell.status('main', `${ready.length} leçons disponibles sur ${all.length} prévues`);
  }
  defaultDetail();
  if (L && L.phoneSheet) L.phoneSheet(app);   // phone: the sheet stays closed until « i »
  setView(view, false);
  if (view === 'fiches' && hash) { const t = document.getElementById(hash); if (t) setTimeout(() => t.scrollIntoView(), 0); }
  /* cours.html?vue=ciel#leo (défis, old colonne.html links): show the floor and mark it */
  if (view === 'ciel' && FLOORS.includes(hash)) {
    const f = document.getElementById(hash);
    if (f) { f.classList.add('is-target'); setTimeout(() => f.scrollIntoView({ block: 'start' }), 0); }
  }

  if (window.GLKeys) VIEWS.forEach((v, i) => GLKeys.bind(String(i + 1), () => setView(v, true)));
  if (window.GLCommands) {
    const reg = c => { try { GLCommands.register(Object.assign({ group: 'Leçons', bindKey: false }, c)); } catch (e) { /* already there */ } };
    reg({ id: 'cours.vue.carte', title: 'Carte des leçons', shortcut: '1', run: () => setView('carte', true) });
    reg({ id: 'cours.vue.ciel', title: 'Le ciel par étages', shortcut: '2', run: () => setView('ciel', true) });
    reg({ id: 'cours.vue.fiches', title: 'Fiches imprimables', shortcut: '3', run: () => setView('fiches', true) });
    C.cours.forEach(l => reg({ id: 'cours.open.' + l.id, title: `${l.code} · ${l.titre}`, keywords: 'leçon cours ' + (l.accroche || ''), run: () => { location.href = url('lecon.html?l=' + l.id); } }));
  }
  window.addEventListener('beforeprint', () => { if (view !== 'fiches') setView('fiches', false); });
})();
