/* SenSpaceLab v7 — variants side by side (lot F3). docs/11_refonte_v7.md §5.2 « Analyses », R5 §8.7.
 * Action 'compare' (Ctrl D): up to 4 variants of the open file (A to D), each flown one day with the same seed
 * (GLMissionSim), indicators side by side, the best value of each row named in words, and « qu’est-ce qui diffère ? »
 * (GLStudioModel.diff when present, otherwise a diff of the leaves). window.GLStudioCompare: { leafDiff, rows, open }.
 */
(function (root) {
  'use strict';
  const F = () => root.GLStudioFlight;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const IDS = ['A', 'B', 'C', 'D'];
  const ROWS = [
    { key: 'contactsPerDay', label: 'Contacts par jour', unit: '', dec: 1, better: 'high' },
    { key: 'contactMinPerDay', label: 'Minutes de contact par jour', unit: 'min', dec: 1, better: 'high' },
    { key: 'maxGapH', label: 'Attente maximale entre deux contacts', unit: 'h', dec: 1, better: 'low' },
    { key: 'socMinPct', label: 'État de charge minimal', unit: '%', dec: 0, better: 'high' },
    { key: 'energyMarginPct', label: 'Marge d’énergie', unit: '%', dec: 0, better: 'high' },
    { key: 'dataDownPerDayKB', label: 'Données descendues par jour', unit: 'ko', dec: 1, better: 'high' },
    { key: 'availabilityPct', label: 'Disponibilité', unit: '%', dec: 1, better: 'high' },
  ];

  /** Paths of the leaves that differ between two objects. */
  function leafDiff(a, b, base = '', out = []) {
    const isObj = x => x && typeof x === 'object';
    if (!isObj(a) || !isObj(b)) { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(base); return out; }
    if (Array.isArray(a) || Array.isArray(b)) { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(base); return out; }
    const keys = new Set(Object.keys(a).concat(Object.keys(b)));
    for (const k of keys) leafDiff(a[k], b[k], base ? base + '.' + k : k, out);
    return out;
  }
  function variantsOf(ctx) {
    const doc = ctx.doc() || {}, vs = doc.variants || {};
    const ids = IDS.filter(k => vs[k] && typeof vs[k] === 'object');
    if (!ids.length && ctx.v) return [{ id: ctx.variant ? ctx.variant() : 'A', v: ctx.v() }];
    return ids.map(id => ({ id, v: vs[id] }));
  }
  /** Fly each variant one day with the same seed; -> [{ id, v, summary, error }]. */
  function rows(ctx, opts = {}) {
    const seed = (F().of(ctx) || {}).seed || 42, t0 = (F().of(ctx) || {}).t0;
    return variantsOf(ctx).slice(0, 4).map(x => {
      try {
        const s = root.GLMissionSim.run(F().simInput(x.v), { days: opts.days || 1, seed, t0 }).summary();
        s.dataDownPerDayKB = s.dataDownPerDayMB * 1000;
        if (!isFinite(s.energyMarginPct)) s.energyMarginPct = null;
        return { id: x.id, v: x.v, summary: s };
      } catch (e) { return { id: x.id, v: x.v, summary: null, error: e.message }; }
    });
  }

  function open(ctx) {
    const d = F().dialog({ title: 'Variantes côte à côte', className: 'sp-compare' });
    d.body.innerHTML = '<p class="sp-note">Vol d’un jour pour chaque variante…</p>';
    F().later(() => {
      const list = rows(ctx), cur = ctx.variant ? ctx.variant() : 'A';
      if (list.length < 2) {
        d.body.innerHTML = '<p>Cette mission n’a qu’une variante (' + esc(list[0] ? list[0].id : 'A') + '). Duplique-la depuis le rail des variantes, change un réglage, puis reviens ici : les variantes s’affichent côte à côte, jusqu’à quatre.</p>'
          + (root.GLStudio && typeof root.GLStudio.duplicateVariant === 'function' ? '<p><button type="button" class="btn btn-sm" data-dup>Dupliquer en variante B</button></p>' : '')
          + (list[0] && list[0].summary ? table(list, cur) : '');
        const dup = d.body.querySelector('[data-dup]');
        if (dup) dup.addEventListener('click', () => { root.GLStudio.duplicateVariant(list[0].id, list[0].id === 'B' ? 'A' : 'B'); d.close(); open(ctx); });
        return;
      }
      const base = list[0];
      const diffs = list.slice(1).map(x => {
        let paths;
        try { paths = root.GLStudioModel && root.GLStudioModel.diff ? root.GLStudioModel.diff(base.v, x.v) : leafDiff(base.v, x.v); } catch (e) { paths = leafDiff(base.v, x.v); }
        return '<li><b>' + esc(x.id) + '</b> diffère de ' + esc(base.id) + ' par ' + (paths.length ? paths.slice(0, 8).map(p => '<code>' + esc(p) + '</code>').join(', ') + (paths.length > 8 ? ' et ' + (paths.length - 8) + ' autres' : '') : 'rien') + '.</li>';
      }).join('');
      d.body.innerHTML = table(list, cur) + '<h3 class="sp-h3">Qu’est-ce qui diffère ?</h3><ul class="sp-diff">' + diffs + '</ul>'
        + '<p class="sp-note">Chaque variante vole un jour depuis la même date, avec la même graine (GLMissionSim). La meilleure valeur de chaque ligne est écrite « meilleure ».</p>';
    });
    return d;
  }
  function table(list, cur) {
    const head = '<tr><th scope="col">Indicateur</th>' + list.map(x => '<th scope="col"' + (x.id === cur ? ' aria-current="true"' : '') + '>Variante ' + esc(x.id) + (x.id === cur ? ' <span class="sp-cur">ouverte</span>' : '') + '</th>').join('') + '</tr>';
    const params = [['Altitude', 'orbit.hKm', ' km', 0]].map(([l, p, u, dec]) => '<tr class="sp-param"><th scope="row">' + l + '</th>' + list.map(x => { const val = F().getPath(x.v, p); return '<td class="num">' + (val == null ? '–' : F().fr(val, dec) + u) + '</td>'; }).join('') + '</tr>').join('');
    const body = ROWS.map(r => {
      const vals = list.map(x => (x.summary ? x.summary[r.key] : null));
      const ok = vals.filter(v => v != null && isFinite(v));
      const best = ok.length > 1 ? (r.better === 'low' ? Math.min(...ok) : Math.max(...ok)) : null;
      const allSame = ok.length > 1 && ok.every(v => Math.abs(v - ok[0]) < 1e-9);
      return '<tr><th scope="row">' + r.label + '</th>' + vals.map(v => {
        const isBest = best != null && !allSame && v != null && Math.abs(v - best) < 1e-9;
        return '<td class="num' + (isBest ? ' is-best' : '') + '">' + (v == null || !isFinite(v) ? '–' : F().markC(F().fr(v, r.dec) + (r.unit ? ' ' + r.unit : ''), 'GLMissionSim.summary')) + (isBest ? ' <span class="sp-best">meilleure</span>' : '') + '</td>';
      }).join('') + '</tr>';
    }).join('');
    return '<div class="sp-table-wrap"><table class="sp-table"><thead>' + head + '</thead><tbody>' + params + body + '</tbody></table></div>';
  }

  root.GLStudioCompare = { leafDiff, rows, open };
  const ST = root.GLStudio;
  if (ST && typeof ST.registerAction === 'function') ST.registerAction('compare', { label: 'Comparer les variantes', key: 'mod+d', run(ctx) { open(ctx); } });
})(typeof self !== 'undefined' ? self : this);
