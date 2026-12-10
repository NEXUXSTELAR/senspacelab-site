/* SenSpaceLab — tp.html: the list of TP guidés. The list itself is static HTML (one item per TP of data/tps.js, three
 * levels each; tests/unit/tp.test.js checks it lists them all). Here: the state of each level from localStorage
 * (senspacelab.tp.v1), and the filters by level, duration and simulation (kept in the URL: ?niv=lycee&duree=30&sim=gps).
 */
(function () {
  'use strict';
  const T = window.GLTP;
  const list = document.querySelector('[data-tp-list]');
  if (!T || !list) return;
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  let store; try { store = T.parseStore(localStorage.getItem(T.KEY)); } catch (e) { store = T.parseStore(null); }

  /* ---- state of each level */
  let done = 0;
  $$('[data-tp-status]').forEach(el => {
    const run = store.runs[el.dataset.tpStatus];
    const st = T.statusOf(run);
    const go = el.parentNode.querySelector('[data-tp-go]');
    if (st === 'nouveau') return;
    el.dataset.state = st;
    if (st === 'termine') {
      done++;
      const s = window.GL_TPS ? scoreOf(run) : null;
      el.textContent = 'Terminé' + (run.finished ? ' le ' + new Date(run.finished).toLocaleDateString('fr-FR') : '') + (s && s.note20 != null ? ' · ' + T.fmt(s.note20, s.note20 % 1 ? 1 : 0) + ' / 20' : '');
      if (go) go.firstChild.textContent = 'Revoir';
    } else {
      el.textContent = `En cours : étape ${run.step + 1}, ${run.rows.length} mesure${run.rows.length > 1 ? 's' : ''}`;
      if (go) go.firstChild.textContent = 'Reprendre';
    }
  });
  function scoreOf(run) { const v = window.GL_TPS.variant(run.tp, run.niv); return v ? T.score(v, run) : null; }
  const doneEl = document.querySelector('[data-tp-done]');
  if (doneEl) { doneEl.textContent = String(done); const pl = document.querySelector('[data-tp-plural]'); if (pl) pl.hidden = done < 2; }

  /* ---- filters */
  const q = new URLSearchParams(location.search);
  const f = { niv: q.get('niv') || 'all', duree: q.get('duree') || 'all', sim: q.get('sim') || 'all' };
  const simSel = document.querySelector('[data-filter-sim]');
  function apply() {
    let shown = 0, levels = 0;
    $$('.tp-item', list).forEach(item => {
      let any = 0;
      $$('.tp-lv', item).forEach(lv => {
        const ok = (f.niv === 'all' || lv.dataset.niv === f.niv) && (f.duree === 'all' || +lv.dataset.duree <= +f.duree);
        lv.hidden = !ok; if (ok) any++;
      });
      const ok = any > 0 && (f.sim === 'all' || item.dataset.sim === f.sim);
      item.hidden = !ok; if (ok) { shown++; levels += any; }
    });
    $$('[data-filter]').forEach(g => $$('button', g).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === f[g.dataset.filter]))));
    if (simSel) simSel.value = f.sim;
    const c = document.querySelector('[data-tp-count]');
    if (c) c.textContent = `${shown} TP · ${levels} fiche${levels > 1 ? 's' : ''} de niveau`;
    const e = document.querySelector('[data-tp-empty]'); if (e) e.hidden = shown > 0;
    const u = new URLSearchParams(); Object.keys(f).forEach(k => { if (f[k] !== 'all') u.set(k, f[k]); });
    try { history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '') + location.hash); } catch (err) { /* file:// in some browsers */ }
  }
  $$('[data-filter]').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('button[data-value]'); if (!b) return; f[g.dataset.filter] = b.dataset.value; apply(); }));
  if (simSel) simSel.addEventListener('change', () => { f.sim = simSel.value; apply(); });
  const clear = document.querySelector('[data-tp-clear]');
  if (clear) clear.addEventListener('click', () => { f.niv = f.duree = f.sim = 'all'; apply(); });
  apply();
})();
