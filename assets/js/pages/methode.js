/* SenSpaceLab v7 — "Méthode" page (methode.html?m=<engine>), lot B1.
 * Renders one sheet of window.GL_METHODES (data/methodes.js, data/methodes-b2.js): what the engine computes, formulas,
 * domain of validity, constants, sources, and its reference tests RE-RUN in the page with the engine loaded here.
 * No result is written by hand: every number shown under "Valeurs" and "Tests" is computed when the page opens.
 * The pure helpers (resolve, call, pick, judge, format) are exported for Node (module.exports) so they can be checked.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMethodePage = api;
  if (typeof document !== 'undefined' && document.querySelector('[data-mt-main]')) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => api.mount(document));
    else api.mount(document);
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  /* ------------------------------------------------------------ pure helpers */
  function getPath(path) {
    return String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), root);
  }
  /** Resolve the special objects of an args list ($fn, $global, $place), recursively. */
  function resolve(v) {
    if (Array.isArray(v)) return v.map(resolve);
    if (v && typeof v === 'object') {
      if (typeof v.$fn === 'string') return call(v.$fn, v.args || []);
      if (typeof v.$global === 'string') { const g = getPath(v.$global); if (g === undefined) throw new Error(v.$global + ' absent'); return g; }
      if (typeof v.$place === 'string') return root.GLMission.place(v.$place);
      const o = {};
      for (const k of Object.keys(v)) o[k] = resolve(v[k]);
      return o;
    }
    return v;
  }
  /** Call a dotted function path ('GLMission.revisitDays') with resolved args, with `this` bound to its owner. */
  function call(fnPath, args) {
    const parts = String(fnPath).split('.'), name = parts.pop();
    const owner = parts.length ? getPath(parts.join('.')) : root;
    if (!owner || typeof owner[name] !== 'function') throw new Error(fnPath + ' n’est pas chargé dans cette page');
    return owner[name].apply(owner, resolve(args || []));
  }
  /** Dotted pick in a result: 'energy.producedWh', 'summary().maxGapH', 'last.altKm', '9.altKm'. */
  function pick(value, path) {
    if (path == null || path === '') return value;
    return String(path).split('.').reduce((o, k) => {
      if (o == null) return undefined;
      if (k === 'last' && Array.isArray(o)) return o[o.length - 1];
      if (k.endsWith('()')) return typeof o[k.slice(0, -2)] === 'function' ? o[k.slice(0, -2)]() : undefined;
      return o[k];
    }, value);
  }
  /** Run one item (live or test): { value } or { error }. */
  function evaluate(item) {
    try {
      let v = pick(call(item.fn, item.args), item.pick);
      if (typeof v === 'number' && item.scale != null) v *= item.scale;
      return { value: v };
    } catch (e) { return { error: e && e.message ? e.message : String(e) }; }
  }
  /** Does a value meet the expectation? */
  function judge(value, expect) {
    if (!expect) return null;
    if ('equals' in expect) return value === expect.equals;
    if (typeof value !== 'number' || !isFinite(value)) return false;
    if ('value' in expect) return Math.abs(value - expect.value) <= (expect.tol || 0) + 1e-12;
    return (expect.min == null || value >= expect.min) && (expect.max == null || value <= expect.max);
  }
  const NB = ' ', NNB = ' ';
  /** French number: decimal comma, thin space for thousands. */
  function num(x, digits) {
    if (typeof x !== 'number' || !isFinite(x)) return String(x);
    const d = digits == null ? (Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 1 ? 2 : 3) : digits;
    const s = x.toFixed(d), neg = s[0] === '-', body = neg ? s.slice(1) : s, [ip, fp] = body.split('.');
    const grouped = ip.length > 3 ? ip.replace(/\B(?=(\d{3})+(?!\d))/g, NNB) : ip;
    return (neg ? '−' : '') + grouped + (fp ? ',' + fp : '');
  }
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(x, digits) {
    if (!x) return '0';
    const e = Math.floor(Math.log10(Math.abs(x))), m = x / Math.pow(10, e);
    return num(m, digits == null ? 2 : digits) + NB + '×' + NB + '10' + String(e).split('').map(c => SUP[c]).join('');
  }
  /** Format a value with its unit. */
  function format(v, o = {}) {
    if (v === true) return 'vrai';
    if (v === false) return 'faux';
    if (v === null || v === undefined) return '—';
    if (typeof v === 'string') return ({ ok: 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' })[v] || v;
    const s = o.sci ? sci(v, o.digits) : num(v, o.digits);
    return o.unit ? (o.unit === '°' ? s + o.unit : s + NB + o.unit) : s;
  }
  function expectText(x, o) {
    if (!x) return '—';
    if ('equals' in x) return format(x.equals, o);
    if ('value' in x) { const d = decimals(x.value, x.tol), v = num(x.value, d) + (x.tol ? NB + '±' + NB + num(x.tol, decimals(x.tol)) : ''); return o.unit ? (o.unit === '°' && !x.tol ? v + '°' : v + NB + o.unit) : v; }
    if (x.min != null && x.max != null) return 'entre ' + num(x.min, decimals(x.min)) + ' et ' + format(x.max, { digits: decimals(x.max), unit: o.unit });
    return x.min != null ? 'au moins ' + format(x.min, { digits: decimals(x.min), unit: o.unit }) : 'au plus ' + format(x.max, { digits: decimals(x.max), unit: o.unit });
  }
  function decimals(x, tol) {
    const f = n => { const s = String(n); return s.includes('e-') ? +s.split('e-')[1] : (s.split('.')[1] || '').length; };
    return Math.max(f(x), tol ? Math.min(f(tol), 4) : 0);
  }
  /** Run every test of a sheet: [{ test, value, error, ok }]. */
  function runTests(sheet) {
    return (sheet.tests || []).map(t => { const r = evaluate(t); return Object.assign({ test: t, ok: r.error ? false : judge(r.value, t.expect) }, r); });
  }

  /* ------------------------------------------------------------ rendering */
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DATE_FMT = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return esc(d); const mo = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][+m[2] - 1]; return `<time datetime="${d}">${+m[3]} ${mo} ${m[1]}</time>`; };
  function marked(text, item, sheet) {
    const M = root.GLMarks;
    const args = item.args && JSON.stringify(item.args).length < 200 ? item.args : undefined;
    if (M && M.html) return M.html(text, { mark: 'C', fn: item.fn, args, test: sheet.test, domain: (sheet.domain || []).join(', ') });
    return esc(text);
  }
  function refsUsed(sheet) {
    const refs = sheet.refs || {}, ids = new Set();
    for (const f of sheet.formulas || []) if (f.ref) ids.add(f.ref);
    for (const c of sheet.constants || []) if (c.ref) ids.add(c.ref);
    const whys = (sheet.tests || []).map(t => t.why || '').join(' ');
    if (/R4b/.test(whys) && refs.r4b) ids.add('r4b');
    if (/R5/.test(whys) && refs.r5) ids.add('r5');
    if (/plan/.test(whys) && refs.plan) ids.add('plan');
    if (/ESA/.test(whys) && refs.sentiwiki) ids.add('sentiwiki');
    const list = [...ids].filter(id => refs[id]);
    return list.length ? list : Object.keys(refs);
  }
  function refLink(sheet, id) {
    const order = refsUsed(sheet), k = order.indexOf(id);
    return k < 0 ? '' : ` <a class="mt-ref" href="#ref-${esc(id)}" aria-label="Source ${k + 1}">[${k + 1}]</a>`;
  }
  // pass S: every section of a sheet folds (.gl-fold); only « Ce que calcule le moteur » is open at first
  const section = (id, title, inner, extra = '') => `<details class="gl-fold mt-sec mt-fold" id="${id}" data-fold="methode.${id}"${id === 'api' ? ' open' : ''}${extra}><summary><h2 class="mt-sec-title" id="${id}-t">${title}</h2></summary><div class="gl-fold-body">${inner}</div></details>`;
  const tableWrap = (label, inner, cls = '') => `<div class="mt-table-wrap" role="region" aria-label="${esc(label)}" tabindex="0"><table class="mt-table${cls ? ' ' + cls : ''}">${inner}</table></div>`;
  const path = p => esc(p).split('/').join('/<wbr>');

  function renderSheet(s) {
    const out = [];
    out.push(`<dl class="mt-facts"><div><dt>Objet</dt><dd><code>window.${esc(s.global)}</code></dd></div><div><dt>Fichier</dt><dd><code>${path(s.file)}</code></dd></div><div><dt>Tests</dt><dd><code>${path(s.test)}</code></dd></div><div><dt>Vague</dt><dd>${esc(s.wave)}, ${esc(s.status)}</dd></div></dl>`);
    out.push(`<nav class="mt-toc" aria-label="Dans cette fiche"><a href="#api">Ce qu’il calcule</a><a href="#formules">Formules</a><a href="#domaine">Domaine</a>${(s.live || []).length ? '<a href="#valeurs">Valeurs</a>' : ''}<a href="#tests">Tests</a><a href="#sources">Sources</a></nav>`);
    out.push(section('api', 'Ce que calcule le moteur', tableWrap('Fonctions du moteur', '<thead><tr><th scope="col">Fonction</th><th scope="col">Renvoie</th><th scope="col">Rôle</th></tr></thead><tbody>' +
      (s.api || []).map(a => `<tr><td><code>${esc(a.sig)}</code></td><td class="mt-ret" data-label="Renvoie">${esc(a.ret)}</td><td data-label="Rôle">${esc(a.what)}</td></tr>`).join('') + '</tbody>', 'mt-stack')));
    out.push(section('formules', 'Formules', (s.formulas || []).map(f => `<div class="mt-formula"><h3 class="mt-f-title">${esc(f.title)}${f.ref ? refLink(s, f.ref) : ''}</h3><pre class="formula">${(f.lines || []).map(esc).join('\n')}</pre>` +
      ((f.where || []).length ? `<dl class="mt-where">${f.where.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '') + (f.note ? `<p class="mt-f-note">${esc(f.note)}</p>` : '') + '</div>').join('')));
    out.push(section('domaine', 'Domaine de validité', `<ul class="mt-list">${(s.domain || []).map(d => `<li>${esc(d)}</li>`).join('')}</ul>` + (s.outside ? `<p class="note mt-outside"><strong>Hors du domaine.</strong> ${esc(s.outside)}</p>` : '') +
      ((s.constants || []).length ? '<h3 class="mt-sub">Constantes</h3>' + tableWrap('Constantes', '<thead><tr><th scope="col">Grandeur</th><th scope="col">Valeur</th><th scope="col">Source</th></tr></thead><tbody>' +
        s.constants.map(c => `<tr><td>${esc(c.name)}</td><td class="mt-num">${esc(c.value)}</td><td>${c.ref ? refLink(s, c.ref).trim() : '—'}</td></tr>`).join('') + '</tbody>') : '')));
    if ((s.live || []).length) out.push(section('valeurs', 'Valeurs calculées dans cette page', `<p class="mt-intro">Ces valeurs viennent du moteur chargé dans cette page, au moment où vous l’ouvrez. Le C renvoie à la fonction et à ses entrées.</p><dl class="mt-live">${s.live.map((l, k) => `<div><dt>${esc(l.label)}</dt><dd class="mt-num" data-live="${k}"><span class="mt-wait">calcul…</span></dd></div>`).join('')}</dl>`));
    out.push(section('tests', 'Tests rejoués dans cette page', `<p class="mt-intro" data-mt-tests-sum>Chaque test est le même que dans <code>${esc(s.test)}</code> : le moteur le refait ici, avec vos yeux comme témoin.</p>` +
      tableWrap('Tests de référence', '<thead><tr><th scope="col">Cas</th><th scope="col">Attendu</th><th scope="col">Obtenu</th><th scope="col">Verdict</th><th scope="col">Référence</th></tr></thead><tbody>' +
        (s.tests || []).map((t, k) => `<tr data-test-row="${k}"><td>${esc(t.name)}</td><td class="mt-num" data-label="Attendu">${esc(expectText(t.expect, t))}</td><td class="mt-num" data-label="Obtenu" data-obt><span class="mt-wait">calcul…</span></td><td data-label="Verdict" data-verdict>—</td><td class="mt-why" data-label="Référence">${esc(t.why || '')}</td></tr>`).join('') + '</tbody>', 'mt-stack') +
      ((s.limits || []).length ? `<h3 class="mt-sub">Ce que vérifient aussi les tests unitaires</h3><ul class="mt-list">${s.limits.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '')));
    const refs = refsUsed(s);
    out.push(section('sources', 'Sources', `<ol class="mt-refs">${refs.map(id => { const r = s.refs[id]; return `<li id="ref-${esc(id)}"><p class="mt-ref-label">${r.url ? `<a href="${esc(r.url)}" rel="noopener">${esc(r.label)}</a>` : esc(r.label)}</p><p class="src">${esc(r.publisher)}${r.date ? ' · ' + DATE_FMT(r.date) : ''}${r.opened ? ' · ouvert le ' + DATE_FMT(r.opened) : /^SenSpaceLab/.test(r.publisher || '') ? ' · document du projet' : ' · non rouvert pour cette fiche'}</p>${r.note ? `<p class="mt-ref-note">${esc(r.note)}</p>` : ''}</li>`; }).join('')}</ol>`));
    const rel = (s.related || []).filter(id => root.GL_METHODES.engines[id]);
    if (rel.length) out.push(`<p class="mt-related">Voir aussi : ${rel.map(id => `<a href="methode.html?m=${esc(id)}">${esc(root.GL_METHODES.engines[id].title)}</a>`).join(' · ')}</p>`);
    return out.join('');
  }
  function renderIndex(G) {
    return `<p class="mt-intro">Un moteur est un fichier de calcul pur : il ne touche pas à la page, ne tire jamais de hasard sans graine, et chacune de ses valeurs de référence est vérifiée par un test. Choisissez un moteur pour voir ses formules, son domaine de validité, ses sources et ses tests rejoués en direct.</p>` +
      `<ul class="mt-index">${G.order.map(id => { const s = G.engines[id]; return `<li><a class="mt-card" href="methode.html?m=${esc(id)}"><span class="mt-card-title">${esc(s.title)}</span><span class="mt-card-meta"><code>${esc(s.global)}</code> · ${esc(s.wave)} · ${(s.tests || []).length} tests</span><span class="mt-card-lead">${esc(s.lead)}</span></a></li>`; }).join('')}</ul>`;
  }

  function mount(doc) {
    const G = root.GL_METHODES;
    const body = doc.querySelector('[data-mt-body]'), nav = doc.querySelector('[data-mt-nav]');
    if (!G || !body) return;
    const id = new URLSearchParams(root.location ? root.location.search : '').get('m');
    const s = id && G.engines[id];
    nav.innerHTML = G.order.map(k => `<li><a href="methode.html?m=${esc(k)}"${k === id ? ' aria-current="page"' : ''}>${esc(G.engines[k].title)}</a></li>`).join('');
    if (!s) {
      if (id) body.innerHTML = `<p class="note">Aucun moteur ne s’appelle « ${esc(id)} ». Voici la liste.</p>`;
      body.insertAdjacentHTML('beforeend', renderIndex(G));
      return;
    }
    doc.title = 'Méthode : ' + s.title + ' · SenSpaceLab';
    doc.querySelector('[data-mt-category]').textContent = 'Méthode · moteur ' + s.global;
    doc.querySelector('[data-mt-title]').textContent = s.title;
    doc.querySelector('[data-mt-lead]').textContent = s.lead;
    body.innerHTML = renderSheet(s);
    // compute after the first paint, one item per task so the page stays responsive
    const jobs = [];
    (s.live || []).forEach((l, k) => jobs.push(() => {
      const cell = body.querySelector(`[data-live="${k}"]`), r = evaluate(l);
      cell.innerHTML = r.error ? `<span class="mt-err">indisponible : ${esc(r.error)}</span>` : marked(format(r.value, l), l, s);
    }));
    let pass = 0, done = 0;
    (s.tests || []).forEach((t, k) => jobs.push(() => {
      const row = body.querySelector(`[data-test-row="${k}"]`), r = evaluate(t), ok = !r.error && judge(r.value, t.expect);
      row.querySelector('[data-obt]').innerHTML = r.error ? `<span class="mt-err">${esc(r.error)}</span>` : marked(format(r.value, t), t, s);
      const v = row.querySelector('[data-verdict]');
      v.innerHTML = `<span class="mt-verdict" data-ok="${ok}">${ok ? 'tient' : 'ne tient pas'}</span>`;
      done++; if (ok) pass++;
      if (done === s.tests.length) {
        const sum = body.querySelector('[data-mt-tests-sum]');
        sum.insertAdjacentHTML('beforeend', ` <strong class="mt-score" data-ok="${pass === done}">${pass} sur ${done} tiennent dans ce navigateur.</strong>`);
      }
    }));
    const next = () => { const j = jobs.shift(); if (!j) return; j(); setTimeout(next, 0); };
    setTimeout(next, 30);
    // an address aiming inside a folded section (#tests, #ref-…) opens it, then scrolls to the target
    const reveal = scroll => {
      let hid = '';
      try { hid = decodeURIComponent((root.location.hash || '').slice(1)); } catch (e) { return; }
      const t = hid && doc.getElementById(hid);
      if (!t) return;
      let changed = false;
      for (let d = t.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (!d.open) { d.dataset.foldSilent = '1'; d.open = true; changed = true; }
      }
      if (changed || scroll) t.scrollIntoView({ block: 'start' });
    };
    root.addEventListener('hashchange', () => reveal(true));
    // after the shell has applied the remembered fold states
    setTimeout(() => reveal(false), 0);
  }

  return { resolve, call, pick, evaluate, judge, format, num, sci, runTests, mount };
});
