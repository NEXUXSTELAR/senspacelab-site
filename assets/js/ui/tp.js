/* SenSpaceLab — the guided mode (TP guidé) inside an existing simulation. Classic script, browser only.
 * Opened by sims/<file>.html?tp=<id>&niv=college|lycee|terminale (data/tps.js, logic in core/tp.js, styles in css/tp.css).
 * The step panel takes the place of the défis in the rail on a large screen, and sits at the top of the settings sheet
 * below 1 024 px (the scene stays visible). It never changes the simulation: it reads it through the read-only hooks that
 * each simulation already exposes (window.GLKeplerTest, GLCanonTest, GLGnomonTest, GLEnergieTest, GLSignalTest, GLGpsTest),
 * and computes every value with the same engines as the page (E below).
 * Progress: localStorage senspacelab.tp.v1 (GLTP.parseStore / putRun), resumed at the same step on the next visit.
 */
(function () {
  'use strict';
  const T = window.GLTP, D = window.GL_TPS;
  const app = document.querySelector('.ins-app[data-sim]');
  if (!T || !D || !app) return;
  const q = new URLSearchParams(location.search);
  const file = app.dataset.sim;
  const tpId = q.get('tp');
  const tp = tpId && D.byId[tpId];
  if (!tp || tp.sim !== file) {
    if (tpId && window.console) console.info('TP guidé : « ' + tpId + ' » n’existe pas pour cette simulation.');
    return;
  }
  const readStore = () => { try { return T.parseStore(localStorage.getItem(T.KEY)); } catch (e) { return T.parseStore(null); } };
  let store = readStore();
  let niv = q.get('niv');
  if (!tp.variants[niv]) { const k = Object.keys(store.runs).find(x => x.startsWith(tp.id + ':')); niv = k ? k.split(':')[1] : 'college'; }
  const V = tp.variants[niv];
  const LEVEL = T.LEVELS.find(l => l.id === niv);
  const E = { P: window.GLPhysics, K: window.GLKepler, Sky: window.GLSky, En: window.GLEnergie };
  const CTX = { year: new Date().getFullYear() };
  const ROOT = (window.GLShell && GLShell.root) || '../';
  const txt = v => D.text(v, E, CTX, ROOT);
  const esc = T.esc, fmt = T.fmt;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ICON = (id, s = 16) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#${id}"/></svg>`;
  const reduced = () => document.documentElement.dataset.motion === 'reduced';

  /* ------------------------------------------------------------------ reading the simulation */
  const PROBES = {
    kepler: () => { const t = window.GLKeplerTest; return t ? { raw: { h: t.state.hA } } : null; },
    'canon-newton': () => {
      const t = window.GLCanonTest; if (!t) return null;
      if (t.cannon.busy) return { wait: 'Le boulet vole encore : attends qu’il arrive.' };
      const s = t.cannon.shots[t.cannon.shots.length - 1];
      if (!s) return { wait: 'Tire d’abord un boulet.' };
      return { raw: { v: Math.round(s.v * 100) / 100, outcome: s.outcome, rangeKm: s.rangeKm }, token: s };
    },
    gnomon: () => {
      const t = window.GLGnomonTest; if (!t || !t.towns) return null;
      const w = t.towns[t.state.town];
      return { raw: { town: t.state.town, name: w.name, lat: w.lat, lon: w.lon, day: t.state.day, year: t.year } };
    },
    energie: () => { const t = window.GLEnergieTest; if (!t) return null; const s = t.state; return { raw: { panelW: s.panelW, radio: !!s.radio, h: s.h, beta: s.beta || 0 } }; },
    signal: () => { const t = window.GLSignalTest; if (!t) return null; const s = t.state; return { raw: { el: Math.round(s.el * 10) / 10, h: s.h, ant: s.ant, env: s.env, rb: s.rb } }; },
    gps: () => {
      const t = window.GLGpsTest; if (!t) return null; const s = t.state; let ecart = null;
      if (s.n === 3) { try { const f = t.G.fix(t.measures()); if (f) ecart = t.G.dist(f, t.truthKm()); } catch (e) { ecart = null; } }
      return { raw: { clkUs: s.clkUs, n: s.n, ecart } };
    },
  };
  const AUTO = { 'canon-newton': true };   // a shot is recorded as soon as it lands
  function probe() { const p = PROBES[file] && PROBES[file](); if (!p) return { wait: 'La simulation se prépare…' }; if (p.raw) { try { p.row = tp.derive(E, p.raw); } catch (e) { return { wait: 'Mesure impossible pour l’instant.' }; } } return p; }

  /* ------------------------------------------------------------------ the run */
  let run = store.runs[T.runKey(tp.id, niv)] || T.newRun(tp.id, niv, Date.now());
  run.step = Math.min(run.step, V.steps.length - 1);
  const resumed = run.step > 0 || run.rows.length > 0;
  function save() {
    try { if (window.GLProfile && GLProfile.get('name')) run.name = GLProfile.get('name'); } catch (e) { /* */ }
    store = T.putRun(readStore(), run, Date.now());
    try { localStorage.setItem(T.KEY, JSON.stringify(store)); } catch (e) { /* private mode: the run lives in the page */ }
  }
  const step = () => V.steps[run.step];

  /* ------------------------------------------------------------------ the panel */
  app.dataset.tp = tp.id;
  document.documentElement.classList.add('tp-on');
  const panel = document.createElement('section');
  panel.className = 'tp-panel';
  panel.setAttribute('aria-label', 'TP guidé : ' + tp.titre);
  panel.innerHTML = `
    <button class="tp-now" type="button" data-tp-now aria-label="Ouvrir ou replier le TP"><span data-tp-now-k></span><b data-tp-now-t></b></button>
    <header class="tp-head">
      <p class="tp-kicker"><span class="tp-tag">TP guidé</span><span>${esc(LEVEL.long)} · ${V.duree} min</span></p>
      <h2 class="tp-title">${esc(tp.titre)}</h2>
      <ol class="tp-dots" aria-label="Étapes" data-tp-dots></ol>
    </header>
    <div class="tp-step" data-tp-step tabindex="-1"></div>
    <div class="tp-nav">
      <button class="btn btn-line btn-sm" type="button" data-tp-prev>${ICON('i-arrow', 14).replace('<svg', '<svg style="transform:scaleX(-1)"')}Précédent</button>
      <span class="tp-count" data-tp-count aria-live="polite"></span>
      <button class="btn btn-sm" type="button" data-tp-next>Suivant${ICON('i-arrow', 14)}</button>
    </div>
    <details class="gl-fold is-quiet tp-results" data-fold="tp.results" data-default="open">
      <summary>Mes mesures <span class="gl-fold-meta" data-tp-n></span></summary>
      <div class="gl-fold-body"><div class="tp-table-wrap" data-tp-table></div><div class="tp-graph" data-tp-graph></div><p class="tp-fit" data-tp-fit></p></div>
    </details>
    <div class="tp-foot">
      <label class="tp-level"><span>Niveau</span><select class="gl-select" data-tp-level>${T.LEVELS.map(l => `<option value="${l.id}"${l.id === niv ? ' selected' : ''}>${esc(l.long)}</option>`).join('')}</select></label>
      <a class="tp-link" href="${ROOT}tp-fiche.html?tp=${tp.id}&amp;niv=${niv}">Fiche à imprimer</a>
      <a class="tp-link" href="${file}.html" data-tp-quit>Quitter le TP</a>
    </div>`;
  const wide = window.matchMedia('(min-width: 1024px)');
  const rail = $('.ins-rail', app), insp = $('.ins-insp', app);
  function place() {
    if (wide.matches) { const h1 = $('h1', rail); if (h1 && h1.nextSibling !== panel) h1.after(panel); }
    else { const head = $('[data-ch-now]', insp) || $('.gl-sheet-grip', insp); if (head && head.nextSibling !== panel) head.after(panel); }
  }
  place();
  if (wide.addEventListener) wide.addEventListener('change', () => { place(); paint(); });

  /* ---- highlight of the control the step talks about */
  let targets = [];
  function highlight(sel) {
    targets.forEach(t => t.classList.remove('tp-target'));
    targets = [];
    if (!sel) return;
    $$(sel, app).forEach(el => {
      const box = el.closest('.ins-ctrl, .ins-switch, .gl-toolbar .btn, .gl-toolbar .gl-seg') || (el.matches('.gl-seg, .ins-seg, select, input, button') ? el : null) || el;
      if (!targets.includes(box)) { box.classList.add('tp-target'); targets.push(box); }
    });
  }
  function showTarget() {
    const t = targets.find(x => x.closest('.ins-insp')) || targets[0];
    if (!t) return;
    if (!wide.matches && window.GLSim && GLSim.sheet) { const s = app.dataset.sheet; if (app.dataset.inspector === 'hidden' || !s || s === 'peek') GLSim.sheet('half'); }
    t.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
    t.classList.remove('tp-flash'); void t.offsetWidth; t.classList.add('tp-flash');
    const f = t.matches('input, select, button') ? t : t.querySelector('input, select, button');
    if (f) f.focus({ preventScroll: true });
  }

  /* ---- results table and graph */
  const col = k => tp.columns[k];
  const cell = (r, k) => { const c = col(k), v = r[k]; return c.text ? esc(v == null ? '—' : v) : (v == null ? '—' : fmt(v, c.dec)); };
  const head = k => { const c = col(k); return `${esc(c.label)}${c.unit ? ` <small>(${esc(c.unit)})</small>` : ''}`; };
  let lastIndex = -1;
  function paintResults() {
    const rows = run.rows;
    $('[data-tp-n]', panel).textContent = rows.length ? String(rows.length) : '';
    $('[data-tp-table]', panel).innerHTML = rows.length
      ? `<table class="tp-table"><thead><tr><th scope="col">n°</th>${V.cols.map(k => `<th scope="col">${head(k)}</th>`).join('')}<th scope="col"><span class="sr-only">Retirer</span></th></tr></thead><tbody>${rows.map((r, i) => `<tr${i === lastIndex ? ' class="is-new"' : ''}><td class="tp-num">${i + 1}</td>${V.cols.map(k => `<td>${cell(r, k)}</td>`).join('')}<td><button class="tp-del" type="button" data-tp-del="${i}" aria-label="Retirer la mesure ${i + 1}">×</button></td></tr>`).join('')}</tbody></table>`
      : '<p class="tp-empty">Aucune mesure pour l’instant. Elles s’ajoutent ici quand tu cliques sur « Noter la mesure ».</p>';
    const g = V.graph, pts = rows.filter(r => (!g.filter || g.filter(r)) && r[g.x] != null && r[g.y] != null).map((r, i, a) => ({ x: r[g.x], y: r[g.y], hl: r === rows[lastIndex], label: `${col(g.x).label} ${fmt(r[g.x], col(g.x).dec)} ; ${col(g.y).label} ${fmt(r[g.y], col(g.y).dec)}` }));
    const out = T.graphSVG({ points: pts, xLabel: g.xLabel, yLabel: g.yLabel, fit: pts.length >= 2 ? g.fit : null, w: 300, h: 210, title: `Graphique de tes mesures : ${g.yLabel} en fonction de ${g.xLabel}` });
    $('[data-tp-graph]', panel).innerHTML = pts.length ? out.svg : '<p class="tp-empty">Le graphique se trace avec tes mesures.</p>';
    const fit = out.fit;
    $('[data-tp-fit]', panel).innerHTML = fit ? (g.fit === 'origin' ? `Droite passant par l’origine : pente <b>${fmt(fit.a, fit.a < 1 ? 4 : 3)}</b>` : `Droite : pente <b>${fmt(fit.a, Math.abs(fit.a) < 1 ? 4 : 3)}</b>, ordonnée à l’origine <b>${fmt(fit.b, 2)}</b>`) : '';
  }

  /* ---- one step */
  const KIND = { intro: 'Objectif', measure: 'Mesure', question: 'Question', conclusion: 'Conclusion' };
  let liveTimer = 0, autoToken = null;
  function stepHTML(s) {
    const n = run.step + 1, N = V.steps.length;
    let h = `<p class="tp-step-k">Étape ${n} sur ${N} · ${KIND[s.kind]}</p><h3 class="tp-step-t">${txt(s.titre)}</h3>`;
    if (s.kind === 'intro') {
      h += `<div class="tp-box tp-goal"><b>Objectif</b><p>${txt(V.objectif)}</p></div>`;
      h += `<p>${txt(s.texte)}</p>`;
      if (s.faire) h += `<p class="tp-sub">Ce que tu vas faire</p><ol class="tp-list">${s.faire.map(f => `<li>${txt(f)}</li>`).join('')}</ol>`;
      h += `<p class="tp-note">Programme : ${txt(V.programme)}. Tes mesures restent sur cet appareil ; tu peux t’arrêter et reprendre plus tard.</p>`;
    }
    if (s.texte && s.kind !== 'intro') h += `<p>${txt(s.texte)}</p>`;
    if (s.action) h += `<div class="tp-box tp-do"><b>À toi</b><p>${txt(s.action.label)}</p><button class="btn btn-line btn-sm" type="button" data-tp-show>Montrer le réglage</button></div>`;
    if (s.kind === 'measure') {
      if (s.observe) h += `<div class="tp-box tp-obs"><b>Observe</b><p>${txt(s.observe)}</p></div>`;
      h += `<div class="tp-live" data-tp-live aria-live="off"></div>`;
      h += `<div class="tp-rec"><button class="btn btn-sm" type="button" data-tp-record>${ICON('i-plus', 14)}Noter la mesure</button><span class="tp-mstat" data-tp-mstat aria-live="polite"></span></div>`;
      if (AUTO[file]) h += '<p class="tp-note">Chaque tir est noté tout seul quand le boulet arrive.</p>';
    }
    if (s.kind === 'question') {
      const Q = s.question, a = run.answers[s.id] || {};
      h += `<form class="tp-q" data-tp-form novalidate><fieldset><legend class="tp-prompt">${txt(Q.prompt)}</legend>`;
      if (Q.type === 'choice') h += `<div class="tp-choices">${Q.options.map((o, i) => `<label class="tp-choice"><input type="radio" name="c" value="${i}"${a.value === i ? ' checked' : ''}${a.ok ? ' disabled' : ''}><span>${txt(o)}</span></label>`).join('')}</div>`;
      else h += `<div class="tp-answer"><input class="gl-input" name="v" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="Ta réponse${Q.unit ? ' en ' + esc(Q.unit) : ''}" value="${a.value != null ? esc(shown(a.value, Q)) : ''}"${a.ok ? ' disabled' : ''}>${Q.unit ? `<span class="tp-unit">${esc(Q.unit)}</span>` : ''}</div>`;
      h += `</fieldset><div class="tp-rec"><button class="btn btn-sm" type="submit"${a.ok ? ' disabled' : ''}>Vérifier</button><button class="btn btn-line btn-sm" type="button" data-tp-reveal${(a.tries || 0) >= (Q.type === 'choice' ? 1 : 2) && !a.ok && !a.shown ? '' : ' hidden'}>Voir la réponse</button></div></form>`;
      h += `<div class="tp-feedback" data-tp-feedback aria-live="polite">${feedbackHTML(s)}</div>`;
    }
    if (s.kind === 'conclusion') {
      h += `<div class="tp-box tp-goal"><b>Ce que tu retiens</b><p>${txt(s.texte)}</p></div>`;
      const sc = T.score(V, run);
      h += `<p class="tp-score">Questions : <b>${sc.right} sur ${sc.questions}</b> trouvées${sc.note20 != null ? ` · note indicative <b>${fmt(sc.note20, sc.note20 % 1 ? 1 : 0)} / 20</b>` : ''}</p>`;
      h += `<p class="tp-note">2 points par question trouvée du premier coup, 1 point après plusieurs essais, 0 si la réponse a été montrée. Ton TP est enregistré dans ton carnet.</p>`;
      h += `<div class="tp-end"><button class="btn btn-sm" type="button" data-tp-print>${ICON('i-print', 14)}Imprimer mon compte rendu</button><a class="btn btn-line btn-sm" href="${ROOT}carnet.html#mesures">Mon carnet</a><a class="btn btn-line btn-sm" href="${ROOT}tp.html">Autres TP</a></div>`;
    }
    return h;
  }
  /** A number typed by the student, shown back: 9,9e-5 stays in that form, 35786 becomes 35 786. */
  const shown = (v, Q) => (Math.abs(v) > 0 && Math.abs(v) < 1e-3) ? v.toExponential(2).replace('.', ',') : fmt(v, Math.min(6, Q.dec == null ? 2 : Q.dec)).replace(/ /g, ' ');
  function feedbackHTML(s) {
    const Q = s.question, a = run.answers[s.id];
    if (!a) return '';
    const exp = `<div class="tp-box tp-why"><b>Pourquoi</b><p>${txt(Q.explain)}</p></div>`;
    if (a.ok) return `<p class="tp-verdict" data-state="ok">${ICON('i-check', 14)}Juste${a.tries > 1 ? ` après ${a.tries} essais` : ' du premier coup'}.</p>${exp}`;
    if (a.shown) return `<p class="tp-verdict" data-state="shown">Réponse attendue : <b>${expectedText(s)}</b>.</p>${exp}`;
    return '';
  }
  const expectedText = s => D.expectText(s.question, E, run.rows, CTX);

  function paintNow() {
    const s = step();
    $('[data-tp-now-k]', panel).textContent = `TP · étape ${run.step + 1} sur ${V.steps.length}`;
    $('[data-tp-now-t]', panel).textContent = D.text(s.titre, E, CTX).replace(/<[^>]+>/g, '');
    $('[data-tp-count]', panel).textContent = `${run.step + 1} / ${V.steps.length}`;
    $('[data-tp-dots]', panel).innerHTML = V.steps.map((x, i) => `<li class="${i < run.step ? 'is-done' : i === run.step ? 'is-now' : ''}"${i === run.step ? ' aria-current="step"' : ''}><span class="sr-only">Étape ${i + 1} : ${esc(KIND[x.kind])}${i < run.step ? ', faite' : ''}</span></li>`).join('');
    const can = T.canAdvance(s, run), last = run.step === V.steps.length - 1;
    const next = $('[data-tp-next]', panel);
    next.disabled = !can || last;
    next.hidden = last;
    $('[data-tp-prev]', panel).disabled = run.step === 0;
  }
  function paintMeasureState() {
    const s = step(); if (s.kind !== 'measure') return;
    const st = T.measureStatus(s.measure, run.rows), el = $('[data-tp-mstat]', panel);
    if (!el) return;
    el.dataset.state = st.ok ? 'ok' : '';
    el.textContent = st.ok ? 'C’est bon : passe à la suite.' : st.count >= st.need && st.msg ? st.msg : `${st.count} mesure${st.count > 1 ? 's' : ''} valable${st.count > 1 ? 's' : ''} sur ${st.need}. ${s.measure.hint || ''}`;
  }
  function paintLive() {
    const el = $('[data-tp-live]', panel); if (!el) return;
    const p = probe();
    if (p.wait) { el.textContent = p.wait; return; }
    el.innerHTML = 'Ce que la simulation affiche maintenant :<dl>' + V.cols.map(k => `<dt>${esc(col(k).label)}</dt><dd>${cell(p.row, k)}${col(k).unit && p.row[k] != null && !col(k).text ? ' ' + esc(col(k).unit) : ''}</dd>`).join('') + '</dl>';
  }
  function paint(focus) {
    const s = step();
    $('[data-tp-step]', panel).innerHTML = stepHTML(s);
    highlight(s.action ? s.action.target : null);
    paintNow(); paintResults(); paintMeasureState(); paintLive();
    if (focus) $('[data-tp-step]', panel).focus({ preventScroll: false });
    if (s.kind === 'conclusion' && !run.finished && V.steps.every((x, i) => i >= run.step || T.canAdvance(x, run))) { run.finished = new Date().toISOString(); save(); }
  }

  /* ---- actions */
  function record(auto) {
    const p = probe(), msg = $('[data-tp-mstat]', panel);
    if (p.wait) { if (msg && !auto) { msg.dataset.state = 'warn'; msg.textContent = p.wait; } return false; }
    const r = T.recordRow(run.rows, p.row, tp.key);
    run.rows = r.rows; lastIndex = r.index;
    if (p.token) autoToken = p.token;
    save(); paintResults(); paintMeasureState(); paintNow();
    if (msg && !T.measureStatus(step().measure, run.rows).ok) { msg.dataset.state = ''; msg.textContent = (r.replaced ? 'Mesure remplacée (même réglage). ' : auto ? 'Tir noté. ' : 'Mesure notée. ') + msg.textContent; }
    return true;
  }
  function go(i) {
    const before = run.step;
    T.goTo(V, run, i);
    if (run.step !== before) { lastIndex = -1; save(); paint(true); }
  }
  panel.addEventListener('click', e => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.matches('[data-tp-next]')) go(run.step + 1);
    else if (b.matches('[data-tp-prev]')) go(run.step - 1);
    else if (b.matches('[data-tp-record]')) record(false);
    else if (b.matches('[data-tp-show]')) showTarget();
    else if (b.matches('[data-tp-del]')) { run.rows = T.removeRow(run.rows, +b.dataset.tpDel); lastIndex = -1; save(); paintResults(); paintMeasureState(); paintNow(); }
    else if (b.matches('[data-tp-reveal]')) { T.reveal(run, step().id); save(); paint(); }
    else if (b.matches('[data-tp-print]')) printReport();
    else if (b.matches('[data-tp-now]')) { if (window.GLSim && GLSim.sheet) { const c = app.dataset.inspector === 'hidden' ? 'hidden' : (app.dataset.sheet || 'peek'); GLSim.sheet(c === 'half' ? 'full' : c === 'full' ? 'peek' : 'half'); } }
  });
  panel.addEventListener('submit', e => {
    const f = e.target.closest('[data-tp-form]'); if (!f) return;
    e.preventDefault();
    const s = step(), Q = s.question, fb = $('[data-tp-feedback]', panel);
    let res;
    if (Q.type === 'choice') { const c = f.querySelector('input[name="c"]:checked'); res = T.checkChoice(c ? c.value : null, Q.answer); }
    else {
      const ex = Q.expect(E, run.rows, CTX);
      if (!ex || ex.value == null || !isFinite(ex.value)) { fb.innerHTML = '<p class="tp-verdict" data-state="warn">Il te manque une mesure pour cette question : reviens à l’étape précédente.</p>'; return; }
      res = T.checkNumber(f.v.value, ex);
    }
    if (res.reason === 'empty') { fb.innerHTML = `<p class="tp-verdict" data-state="warn">${Q.type === 'choice' ? 'Choisis une réponse.' : 'Écris un nombre.'}</p>`; return; }
    if (res.reason === 'unreadable') { fb.innerHTML = '<p class="tp-verdict" data-state="warn">Je ne lis pas ce nombre. Écris par exemple 7,7 ou 9,9e-5.</p>'; return; }
    T.answer(run, s.id, res); save();
    if (res.ok) { paint(); const v = $('.tp-verdict', panel); if (v) v.scrollIntoView({ block: 'nearest' }); return; }
    const a = run.answers[s.id];
    const why = res.reason === 'low' ? 'Trop petit.' : res.reason === 'high' ? 'Trop grand.' : 'Ce n’est pas ça.';
    fb.innerHTML = `<p class="tp-verdict" data-state="ko">${why} ${Q.hint ? txt(Q.hint) : 'Relis ton tableau et ta courbe.'} <span class="tp-tries">Essai ${a.tries}.</span></p>`;
    const rv = $('[data-tp-reveal]', panel); if (rv && a.tries >= (Q.type === 'choice' ? 1 : 2)) rv.hidden = false;
    paintNow();
  });
  $('[data-tp-level]', panel).addEventListener('change', e => { location.href = `${file}.html?tp=${tp.id}&niv=${e.target.value}`; });

  /* ---- live values, automatic records (a canon shot) */
  const schedule = () => { clearTimeout(liveTimer); liveTimer = setTimeout(() => { if (step().kind === 'measure') paintLive(); }, 120); };
  document.addEventListener('input', schedule, true);
  document.addEventListener('change', schedule, true);
  document.addEventListener('click', e => { if (!panel.contains(e.target)) schedule(); }, true);
  setInterval(() => {
    if (document.hidden || step().kind !== 'measure') return;
    paintLive();
    if (AUTO[file]) { const p = probe(); if (p.row && p.token && p.token !== autoToken) record(true); }
  }, 500);
  if (AUTO[file]) { const p = probe(); if (p.token) autoToken = p.token; }   // a shot fired before the TP is not recorded

  /* ---- printed report: title, student, table, graph, answers */
  function printReport() {
    let box = $('[data-tp-print-box]');
    if (!box) { box = document.createElement('div'); box.className = 'tp-print'; box.setAttribute('data-tp-print-box', ''); document.body.appendChild(box); }
    const sc = T.score(V, run), name = (window.GLProfile && GLProfile.get('name')) || '';
    const qs = V.steps.filter(s => s.kind === 'question').map(s => { const a = run.answers[s.id] || {}; return `<tr><td>${txt(s.question.prompt)}</td><td>${a.ok ? (s.question.type === 'choice' ? txt(s.question.options[s.question.answer]) : fmt(a.value, s.question.dec == null ? 2 : s.question.dec)) : a.shown ? 'réponse montrée' : '—'}</td><td>${a.ok ? (a.tries > 1 ? 'juste, ' + a.tries + ' essais' : 'juste') : a.shown ? 'non trouvée' : '—'}</td></tr>`; }).join('');
    box.innerHTML = `<p class="gl-print-brand">${($('.gl-brand .brand-mark') || { outerHTML: '' }).outerHTML}<span class="gl-wordmark">SenSpace<span class="gl-wordmark-lab">Lab</span></span> · compte rendu de TP</p>
      <h2>${esc(tp.titre)}</h2><p>${esc(LEVEL.long)} · simulation « ${esc(D.SIM_TITLES[file] || file)} » · ${name ? 'élève : ' + esc(name) + ' · ' : 'élève : ……………………… · '}${new Date().toLocaleDateString('fr-FR')}</p>
      <h3>Mes mesures</h3>${$('[data-tp-table]', panel).innerHTML.replace(/<button[^>]*>×<\/button>/g, '')}
      <div class="tp-print-graph">${$('[data-tp-graph]', panel).innerHTML}</div><p>${$('[data-tp-fit]', panel).innerHTML}</p>
      <h3>Mes réponses</h3><table class="tp-table"><thead><tr><th scope="col">Question</th><th scope="col">Réponse</th><th scope="col">Résultat</th></tr></thead><tbody>${qs}</tbody></table>
      <p>Questions trouvées : ${sc.right} sur ${sc.questions}${sc.note20 != null ? ` · note indicative ${fmt(sc.note20, sc.note20 % 1 ? 1 : 0)} / 20` : ''}.</p>
      <p class="tp-print-foot">SenSpaceLab · Projet éducatif indépendant, sans lien officiel avec l’ASES ni le programme SENSAT.</p>`;
    document.documentElement.classList.add('tp-printing');
    const done = () => document.documentElement.classList.remove('tp-printing');
    window.addEventListener('afterprint', done, { once: true });
    window.print();
    setTimeout(done, 1500);
  }

  /* ---- palette */
  if (window.GLCommands) {
    GLCommands.register({ id: 'tp.next', title: 'TP : étape suivante', group: 'Actions', keywords: 'tp guidé suivant étape', run: () => go(run.step + 1) });
    GLCommands.register({ id: 'tp.prev', title: 'TP : étape précédente', group: 'Actions', keywords: 'tp guidé précédent étape', run: () => go(run.step - 1) });
    GLCommands.register({ id: 'tp.record', title: 'TP : noter la mesure', group: 'Actions', keywords: 'tp mesure noter', when: () => step().kind === 'measure', run: () => record(false) });
  }

  paint(false);
  if (resumed && window.GLToast) GLToast.show({ title: 'TP repris', body: `Étape ${run.step + 1} sur ${V.steps.length}, ${run.rows.length} mesure${run.rows.length > 1 ? 's' : ''} gardée${run.rows.length > 1 ? 's' : ''}.`, state: 'info', action: { label: 'Recommencer', run: () => { run = T.newRun(tp.id, niv, Date.now()); lastIndex = -1; save(); paint(true); } } });
  if (!wide.matches && window.GLSim && GLSim.sheet) setTimeout(() => GLSim.sheet('half'), 60);
  window.GLTPRun = { get run() { return run; }, go, record, probe, step: () => step(), variant: V, tp };
})();
