/* SenSpaceLab v7 — parameter sweep of the Atelier (lot F3). docs/11_refonte_v7.md §5.2 « Analyses », R5 §8.7.
 * Action 'sweep': one parameter of the open variant across a range (altitude, battery, bit rate); each point is flown
 * one day (GLMissionSim, same seed), one point per slice so the page never freezes; three indicators drawn as curves
 * (and the lifetime, GLLifetime, for the altitude). A point can be applied to the variant (ctx.set, undoable).
 * window.GLStudioSweep: { PARAMS, points(variant, param, opts), open(ctx) }.
 */
(function (root) {
  'use strict';
  const F = () => root.GLStudioFlight;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PARAMS = {
    alt: { label: 'Altitude', paths: ['orbit.hKm'], unit: 'km', values: [300, 350, 400, 450, 500, 550, 600, 650, 700], dec: 0 },
    battery: { label: 'Capacité de la batterie', paths: ['platform.battery.capacityWh', 'battery.capacityWh'], unit: 'Wh', values: [2, 4, 6, 8, 10, 14, 20], dec: 0 },
    rb: { label: 'Débit descendant', paths: ['comm.down.rb', 'radio.rb'], unit: 'bit/s', values: [1200, 2400, 4800, 9600, 19200], dec: 0 },
  };
  const INDIC = [
    { key: 'contactMinPerDay', label: 'Minutes de contact par jour', unit: 'min', dec: 1, color: '#1D377B' },
    { key: 'socMinPct', label: 'État de charge minimal', unit: '%', dec: 0, color: '#2F6B3A' },
    { key: 'dataDownPerDayKB', label: 'Données descendues par jour', unit: 'ko', dec: 1, color: '#8F410E' },
  ];
  function pathFor(v, param) {
    const p = PARAMS[param];
    const isV2 = !!(v.platform || v.comm);
    return p.paths.find(x => F().getPath(v, x) !== undefined) || (isV2 ? p.paths[0] : p.paths[p.paths.length - 1]);
  }
  /** Synchronous evaluation of one point (tests and slices). */
  function point(v, param, value, opts = {}) {
    const path = pathFor(v, param), w = F().setPath(F().clone(v), path, value);
    const s = root.GLMissionSim.run(F().simInput(w), { days: 1, seed: opts.seed || 42, t0: opts.t0 }).summary();
    const out = { value, path, contactMinPerDay: s.contactMinPerDay, socMinPct: s.socMinPct, dataDownPerDayKB: s.dataDownPerDayMB * 1000 };
    if (param === 'alt' && root.GLLifetime) { const d = root.GLLifetime.decay({ h0Km: value, solar: root.GLLifetime.SCENARIOS.fort, maxDays: 36500 }); out.lifeDays = d.reentryDay; out.outOfDomain = d.outOfDomain; }
    return out;
  }
  function chart(pts, ind, param) {
    const W = 260, H = 120, P = PARAMS[param];
    const xs = pts.map(p => p.value), ys = pts.map(p => p[ind.key]).filter(y => y != null && isFinite(y));
    if (!ys.length) return '';
    let lo = Math.min(...ys), hi = Math.max(...ys); if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const x0 = Math.min(...P.values), x1 = Math.max(...P.values);
    const X = x => 30 + (x - x0) / (x1 - x0) * (W - 40), Y = y => H - 22 - (y - lo) / (hi - lo) * (H - 34);
    const d = pts.filter(p => p[ind.key] != null && isFinite(p[ind.key])).map((p, k) => (k ? 'L' : 'M') + X(p.value).toFixed(1) + ' ' + Y(p[ind.key]).toFixed(1)).join('');
    const dots = pts.filter(p => p[ind.key] != null && isFinite(p[ind.key])).map(p => '<circle cx="' + X(p.value).toFixed(1) + '" cy="' + Y(p[ind.key]).toFixed(1) + '" r="2.5" fill="' + ind.color + '"/>').join('');
    return '<figure class="sp-sweep-fig"><figcaption>' + esc(ind.label) + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(ind.label + ' selon ' + P.label.toLowerCase()) + '">'
      + '<line x1="30" x2="' + (W - 10) + '" y1="' + (H - 22) + '" y2="' + (H - 22) + '" stroke="#8F8B80"/>'
      + '<text x="30" y="' + (H - 6) + '" font-size="10" fill="#5E636B">' + F().fr(x0, 0) + '</text><text x="' + (W - 10) + '" y="' + (H - 6) + '" font-size="10" fill="#5E636B" text-anchor="end">' + F().fr(x1, 0) + ' ' + esc(P.unit) + '</text>'
      + '<text x="2" y="' + (Y(hi) + 4) + '" font-size="10" fill="#5E636B">' + F().fr(hi, ind.dec) + '</text><text x="2" y="' + (Y(lo) + 4) + '" font-size="10" fill="#5E636B">' + F().fr(lo, ind.dec) + '</text>'
      + '<path d="' + d + '" fill="none" stroke="' + ind.color + '" stroke-width="1.5"/>' + dots + '</svg></figure>';
  }

  function open(ctx, param = 'alt') {
    const d = F().dialog({ title: 'Balayage d’un paramètre', className: 'sp-sweep' });
    let run = 0;
    function start(p) {
      const my = ++run, v = ctx.v(), sim = F().of(ctx), P = PARAMS[p], pts = [];
      const cur = F().getPath(v, pathFor(v, p));
      d.body.innerHTML = '<div class="sp-bar"><div class="gl-seg" role="group" aria-label="Paramètre balayé">'
        + Object.keys(PARAMS).map(k => '<button type="button" data-param="' + k + '" aria-pressed="' + (k === p) + '">' + PARAMS[k].label + '</button>').join('')
        + '</div><span class="gl-spacer"></span><span class="sp-count" data-prog></span></div>'
        + '<p class="sp-note">Valeur actuelle de la variante : ' + (cur == null ? 'non renseignée (valeur par défaut de la simulation)' : F().fr(cur, P.dec) + ' ' + esc(P.unit)) + '. Chaque point vole un jour avec la graine ' + sim.seed + ' (GLMissionSim). Le reste de la variante ne change pas.</p>'
        + '<div class="sp-sweep-charts" data-charts></div><div class="sp-table-wrap"><table class="sp-table" data-table></table></div>';
      d.body.querySelectorAll('[data-param]').forEach(b => b.addEventListener('click', () => start(b.dataset.param)));
      const draw = () => {
        d.body.querySelector('[data-prog]').textContent = pts.length < P.values.length ? 'calcul ' + pts.length + ' sur ' + P.values.length : P.values.length + ' points';
        d.body.querySelector('[data-charts]').innerHTML = INDIC.map(i => chart(pts, i, p)).join('')
          + (p === 'alt' ? chart(pts, { key: 'lifeDays', label: 'Durée de vie, activité solaire forte (jours)', dec: 0, color: '#111418' }, p) : '');
        d.body.querySelector('[data-table]').innerHTML = '<thead><tr><th scope="col">' + esc(P.label) + '</th>' + INDIC.map(i => '<th scope="col">' + esc(i.label) + '</th>').join('') + (p === 'alt' ? '<th scope="col">Durée de vie</th>' : '') + '<th scope="col"><span class="sp-sr">Action</span></th></tr></thead><tbody>'
          + pts.map(x => '<tr' + (cur === x.value ? ' aria-current="true"' : '') + '><th scope="row" class="num">' + F().fr(x.value, P.dec) + ' ' + esc(P.unit) + '</th>'
            + INDIC.map(i => '<td class="num">' + F().markC(F().fr(x[i.key], i.dec) + ' ' + i.unit, 'GLMissionSim.summary') + '</td>').join('')
            + (p === 'alt' ? '<td class="num">' + (x.lifeDays == null ? '–' : F().markC(F().fr(x.lifeDays, 0) + ' j', 'GLLifetime.decay', { test: 'tests/unit/lifetime.test.js' }) + (x.outOfDomain ? ' <span class="sp-small">extrapolé</span>' : '')) + '</td>' : '')
            + '<td><button type="button" class="btn btn-line btn-sm" data-apply="' + x.value + '"' + (cur === x.value ? ' disabled' : '') + '>Appliquer</button></td></tr>').join('') + '</tbody>';
      };
      d.body.querySelector('[data-table]').addEventListener('click', e => {
        const b = e.target.closest('[data-apply]'); if (!b) return;
        const val = +b.dataset.apply, path = pathFor(ctx.v(), p);
        ctx.set(path, val, P.label + ' ' + val + ' ' + P.unit + ' (balayage)');
        if (root.GLToast) root.GLToast.show({ title: P.label + ' réglée à ' + F().fr(val, P.dec) + ' ' + P.unit, state: 'success' });
        d.close();
      });
      draw();
      let k = 0;
      const next = () => {
        if (my !== run || !d.layer.isConnected) return;
        try { pts.push(point(v, p, P.values[k], { seed: sim.seed, t0: sim.t0 })); } catch (e) { pts.push({ value: P.values[k] }); }
        k++; draw();
        if (k < P.values.length) setTimeout(next, 0);
      };
      setTimeout(next, 0);
    }
    start(param);
    return d;
  }

  root.GLStudioSweep = { PARAMS, point, open, pathFor };
  const ST = root.GLStudio;
  if (ST && typeof ST.registerAction === 'function') ST.registerAction('sweep', { label: 'Balayer un paramètre', run(ctx) { open(ctx); } });
})(typeof self !== 'undefined' ? self : this);
