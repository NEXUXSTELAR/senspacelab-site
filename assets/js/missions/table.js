/* SenSpaceLab v7 — GLMissionsTable: the engineers' table of the Salle des missions (lot E, agent E1). Plan §5.1.
 * Pure part (node --test, tests/unit/missions-view.test.js):
 *   GLMissionsTable.COLUMNS, STATUS_ORDER, LABELS
 *   GLMissionsTable.facts(mission, env) -> { id, title, status, label, cells: { alt, inc, … } }
 *     env = { GLPhysics, GLMission, GLOrbitGeo, GLDecay, GLRadio, GL_TLES } (window in the page).
 *     A cell is { text, value?, unit?, mark: 'S'|'C'|'H'|'NP'|'NA'|null, src?, fn?, args?, note?, sort }.
 *     Agency missions: only what a source publishes (S) or what a tested engine computes from it (C) ; everything else
 *     is « non publié » (NP), never a number. Imagined missions: design choices (H) and engine results (C).
 *   GLMissionsTable.sortRows(rows, key, dir) ; GLMissionsTable.csvRows(rows) -> { columns, rows } for GLMissionsCSV.
 *   GLMissionsTable.run(calc, mission, env) : resolver of the calc format of data/missions*.js (same as the tests).
 * DOM part: GLMissionsTable.mount(el, ctx) -> { update(), destroy() } (page only).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMissionsTable = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const NN = ' ';
  const LABELS = { ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé', imagined: 'Projet imaginé', mine: 'Conçue sur cet appareil' };
  const STATUS_ORDER = { ended: 0, real: 1, announced: 2, imagined: 3, mine: 4 };
  const COLUMNS = [
    { key: 'title', label: 'Mission', text: true },
    { key: 'status', label: 'Statut', text: true },
    { key: 'alt', label: 'Altitude', unit: 'km' },
    { key: 'inc', label: 'Inclinaison', unit: '°' },
    { key: 'ltan', label: 'Heure locale du nœud', text: true },
    { key: 'size', label: 'Format', text: true },
    { key: 'payload', label: 'Charge utile', text: true },
    { key: 'power', label: 'Puissance crête', unit: 'W' },
    { key: 'rate', label: 'Débit descendant', unit: 'bit/s' },
    { key: 'revisit', label: 'Revisite', text: true },
    { key: 'life', label: 'Durée de vie', text: true },
    { key: 'checked', label: 'Vérifié le', text: true },
  ];
  const PAYLOAD = { relay: 'Relais de collecte', ais: 'Récepteur AIS', camera: 'Caméra', beacon: 'Balise', none: 'Aucune', imager: 'Imageur' };

  /* ---------------------------------------------------------- formatting */
  function num(v, d) {
    if (typeof v !== 'number' || !isFinite(v)) return '';
    const s = v.toFixed(d), [i, f] = s.split('.');
    return i.replace('-', '−').replace(/\B(?=(\d{3})+(?!\d))/g, NN) + (f ? ',' + f : '');
  }
  const frDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
  const np = note => ({ text: 'non publié', mark: 'NP', sort: null, note });
  const na = () => ({ text: 'sans objet', mark: 'NA', sort: null });
  const none = (text, note) => ({ text: text || '—', mark: null, sort: null, note });
  const val = (v, d, unit, mark, extra) => Object.assign({ value: v, text: num(v, d) + (unit ? (unit === '°' ? '' : NN) + unit : ''), unit, mark, sort: v }, extra || {});
  const word = (text, mark, extra) => Object.assign({ text, mark, sort: text }, extra || {});

  /* ---------------------------------------------------------- calc resolver (C1 / C2 convention) */
  function getPath(o, p) {
    return String(p).split('.').reduce((a, k) => {
      if (a == null) return undefined;
      const sel = /^(\w+)\[(\w+)=([\w-]+)\]$/.exec(k);
      if (sel) { const arr = a[sel[1]]; return Array.isArray(arr) ? arr.find(x => String(x[sel[2]]) === sel[3]) : undefined; }
      return a[k];
    }, o);
  }
  function resolveArg(a, m, env, depth = 0) {
    if (depth > 8) return a;
    if (typeof a === 'string' && a[0] === '@') return resolveArg(getPath(m, a.slice(1)), m, env, depth + 1);
    if (typeof a === 'string' && a[0] === '$') return env[a.slice(1)];
    if (Array.isArray(a)) return a.map(x => resolveArg(x, m, env, depth + 1));
    if (a && typeof a === 'object') {
      if (a.calc) return run(a.calc, m, env);
      const o = {}; for (const k of Object.keys(a)) o[k] = resolveArg(a[k], m, env, depth + 1); return o;
    }
    return a;
  }
  function run(c, m, env) {
    const [g, fn] = String(c.fn).split('.');
    const f = env[g] && env[g][fn];
    if (typeof f !== 'function') return undefined;
    let v = f.apply(null, resolveArg(c.args || [], m, env));
    if (c.pick) v = getPath(v, c.pick);
    for (const [op, x] of c.post || []) { if (op === 'mul') v *= x; else if (op === 'div') v /= x; else if (op === 'ceil') v = Math.ceil(v); }
    return v;
  }
  function allRows(m) { return Object.values(m.steps || {}).flatMap(s => [].concat(s.rows || [], s.dossier || [])); }
  function rowOf(m, key) { return allRows(m).find(r => r.key === key || r.id === key) || null; }
  function rowValue(m, key, env) {
    const r = rowOf(m, key); if (!r) return null;
    if (r.mark === 'NP') return null;
    const v = r.calc ? run(r.calc, m, env) : r.value;
    return typeof v === 'number' && isFinite(v) ? { v, r } : null;
  }

  /* ---------------------------------------------------------- one mission -> cells */
  const memo = new Map();
  function facts(m, env) {
    env = env || root;
    const key = m.id + '|' + (m.updated || '') + '|' + (m.status || '');
    if (memo.has(key)) return memo.get(key);
    const status = m.status || 'imagined';
    const out = { id: m.id, short: m.short || m.title || m.id, title: m.title || m.name || m.id, status, label: m.label || LABELS[status] || status, group: m.group, cells: {} };
    const c = out.cells;
    c.title = word(out.title, null);
    c.status = word(out.label, null, { sort: STATUS_ORDER[status] != null ? STATUS_ORDER[status] : 9 });
    const chk = m.checked || (Array.isArray(m.log) && m.log[0] && m.log[0].date) || null;
    c.checked = chk ? word(frDate(chk), null, { sort: chk, iso: chk }) : none('—');
    out.checked = chk;
    try {
      if (status === 'mine') mine(m, c);
      else if (m.group === 'agency' && m.id === 'gaindesat-1a') agency1A(m, c, env);
      else if (m.group === 'agency' || status === 'announced' || status === 'real' || status === 'ended') agency(m, c);
      else imagined(m, c, env);
    } catch (e) { /* an engine missing in the page: cells stay empty, never invented */ }
    for (const col of COLUMNS) if (!c[col.key]) c[col.key] = none('—', 'non calculé dans cette page');
    memo.set(key, out);
    return out;
  }
  function agency(m, c) {
    const infra = !!m.infrastructure;
    for (const k of ['alt', 'inc', 'ltan', 'size', 'payload', 'power', 'rate', 'revisit', 'life']) c[k] = infra && k !== 'payload' ? na() : np();
    if (infra) c.payload = na();
  }
  function agency1A(m, c, env) {
    const s = (key, unit, d) => { const x = rowValue(m, key, env); return x ? val(x.v, d, unit, x.r.calc ? 'C' : 'S', { src: x.r.src, fn: x.r.calc && x.r.calc.fn, args: x.r.calc && x.r.calc.args, note: x.r.note || x.r.method }) : np(); };
    c.alt = s('alt-tle', 'km', 0); c.alt.note = 'altitude moyenne au premier TLE (29/08/2024)';
    c.inc = s('i-tle', '°', 2); c.inc.note = 'au premier TLE (29/08/2024)';
    const tle = (env.GL_TLES || [])[0];
    if (tle && env.GLOrbitGeo && env.GLOrbitGeo.ltanFromRaan) {
      const raan = parseFloat(tle.l2.substr(17, 8)), t = Date.parse(tle.epoch);
      const h = env.GLOrbitGeo.ltanFromRaan(raan, t), hh = Math.floor(h), mm = Math.round((h - hh) * 60) % 60;
      c.ltan = { text: `${String(hh).padStart(2, '0')}${NN}h${NN}${String(mm).padStart(2, '0')}`, value: h, mark: 'C', sort: h, fn: 'GLOrbitGeo.ltanFromRaan', args: [raan, tle.epoch], note: 'nœud ascendant, au premier TLE ; dérive ensuite' };
    } else c.ltan = none('—', 'moteur GLOrbitGeo non chargé');
    const plat = rowOf(m, 'plateforme');
    c.size = word('1U', 'S', { src: plat ? plat.src : 'gunter', note: 'plateforme CSUM 1U v3.5' });
    const pl = rowOf(m, 'pl-collecte');
    c.payload = word('Relais de collecte', 'S', { src: pl ? pl.src : null, note: 'récepteur UHF des balises au sol ; caméra de démonstration' });
    c.power = np();
    const deb = rowOf(m, 'debit');
    c.rate = deb && typeof deb.value === 'number' ? val(deb.value, 0, 'Bd', 'S', { src: deb.src, note: 'fiche d’émetteur SatNOGS DB' }) : np();
    const gap = rowValue(m, 'attente', env);
    c.revisit = gap ? { text: `${num(gap.v, 1)}${NN}h max. à Dakar (10°)`, value: gap.v, mark: 'C', sort: gap.v, fn: gap.r.calc.fn, args: gap.r.calc.args, note: 'attente maximale entre deux passages au-dessus de 10° d’élévation, orbite circulaire, J2 seul' } : np();
    const life = rowValue(m, 'duree-mission', env);
    c.life = life ? val(life.v, 0, 'jours', 'C', { fn: life.r.calc.fn, args: life.r.calc.args, note: 'du lancement (16/08/2024) à la rentrée (21/01/2026)', sort: life.v }) : np();
  }
  const evalMemo = new Map();
  function evaluate(m, env) {
    if (evalMemo.has(m.id)) return evalMemo.get(m.id);
    const M = env.GLMission; let r = null;
    if (M && m.design) r = M.evaluate(M.normalize(m.design), env.GL_TLES || []);
    evalMemo.set(m.id, r); return r;
  }
  function imagined(m, c, env) {
    const d = m.design; if (!d) return;
    const M = env.GLMission, o = d.orbit || {};
    const H = 'choix de conception de la fiche';
    c.alt = val(o.hKm, 0, 'km', 'H', { note: H });
    if (o.incDeg != null) c.inc = val(o.incDeg, 1, '°', 'H', { note: H });
    else if (M && M.ssoInclination) c.inc = val(M.ssoInclination(o.hKm), 2, '°', 'C', { fn: 'GLMission.ssoInclination', args: [o.hKm], note: 'héliosynchrone, J2 seul' });
    c.ltan = o.ltanH != null ? val(o.ltanH, 1, 'h', 'H', { note: H }) : none('non choisie', 'heure locale non fixée dans la fiche');
    c.size = word(d.size || '—', 'H', { note: H });
    const pt = d.payload && d.payload.type;
    c.payload = word(PAYLOAD[pt] || pt || '—', 'H', { note: H });
    const ev = evaluate(m, env);
    if (ev && typeof ev.peakW === 'number') c.power = val(ev.peakW, 1, 'W', 'C', { fn: 'GLMission.evaluate', args: ['design de la fiche'], note: 'puissance crête des panneaux (GLMission.panelPeakW)' });
    if (d.radio && d.radio.rb) c.rate = val(d.radio.rb, 0, 'bit/s', 'H', { note: H });
    const cons = (m.steps && m.steps.orbitGround && m.steps.orbitGround.constellation) || [];
    const ret = cons.find(x => x.retained && x.N) || cons.find(x => x.N && x.targets);
    if (ret && M && M.constellationGaps) {
      const g = M.constellationGaps(ret);
      const place = ret.targets && ret.targets.length === 1 ? ' à ' + ret.targets[0].name : '';
      c.revisit = { text: `${num(g.maxGapH, 1)}${NN}h max. · ${num(g.meanGapH, 1)}${NN}h moy.${place}`, value: g.maxGapH, mark: 'C', sort: g.maxGapH, fn: 'GLMission.constellationGaps', args: [ret.label], note: `${ret.label} ; élévation minimale ${ret.minEl || 10}° ; orbite circulaire, J2 seul` };
    } else {
      const r = rowValue(m, 'revisit1', env);
      if (r) c.revisit = { text: `${num(r.v, 1)}${NN}j en moyenne`, value: r.v * 24, mark: 'C', sort: r.v * 24, fn: r.r.calc.fn, args: r.r.calc.args, note: (r.r.k || '') + ' ; sans nuage' };
      else c.revisit = none('—', 'la fiche ne chiffre pas de revisite');
    }
    if (ev && ev.life) {
      const L = ev.life, days = L.days;
      const t = L.kind === 'above' ? `plus de ${num(days, 0)}${NN}jours` : `≈ ${num(days, 0)}${NN}jours`;
      c.life = { text: t, value: days, mark: 'C', sort: days, fn: 'GLMission.lifetimeAnchor', args: [o.hKm], note: 'ancrage sur la chute réelle de GaindéSat-1A (activité solaire 2024-2025)' + (L.kind === 'above' ? ' ; au-dessus de 504 km, borne basse seulement' : '') };
    }
  }
  function mine(m, c) {
    const v = m.variant || {};
    const H = 'valeur de ta mission (Atelier)';
    const o = v.orbit || {};
    if (typeof o.hKm === 'number') c.alt = val(o.hKm, 0, 'km', 'H', { note: H });
    if (typeof o.incDeg === 'number') c.inc = val(o.incDeg, 1, '°', 'H', { note: H });
    const size = (v.platform && v.platform.size) || v.size;
    if (size) c.size = word(size, 'H', { note: H });
    const pt = v.payload && v.payload.type;
    if (pt) c.payload = word(PAYLOAD[pt] || pt, 'H', { note: H });
    const rb = (v.comm && v.comm.down && v.comm.down.rb) || (v.radio && v.radio.rb);
    if (rb) c.rate = val(rb, 0, 'bit/s', 'H', { note: H });
  }

  /* ---------------------------------------------------------- sort and CSV */
  function sortRows(rows, key, dir = 1) {
    const coll = typeof Intl !== 'undefined' ? new Intl.Collator('fr', { sensitivity: 'base', numeric: true }) : null;
    return rows.slice().sort((a, b) => {
      const x = a.cells[key] ? a.cells[key].sort : null, y = b.cells[key] ? b.cells[key].sort : null;
      if (x == null && y == null) return (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) || 0;
      if (x == null) return 1;            // « non publié » always last, whatever the direction
      if (y == null) return -1;
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return (coll ? coll.compare(String(x), String(y)) : String(x).localeCompare(String(y))) * dir;
    });
  }
  const MARK_WORD = { S: 'sourcé', C: 'calculé', H: 'hypothèse', NP: 'non publié', NA: 'sans objet' };
  function provenance(cell, sources) {
    if (!cell || !cell.mark) return '';
    const S = cell.src && sources ? (sources[cell.src] || null) : null;
    const bits = [MARK_WORD[cell.mark] || cell.mark];
    if (cell.fn) bits.push(cell.fn);
    if (cell.src) bits.push('source ' + cell.src + (S && S.opened ? ' (ouverte le ' + frDate(S.opened) + ')' : ''));
    if (cell.note) bits.push(cell.note);
    return bits.join(' ; ');
  }
  function csvRows(rows, sources) {
    const columns = [{ key: 'id', label: 'id' }];
    for (const col of COLUMNS) {
      columns.push({ key: col.key, label: col.label + (col.unit ? ' (' + col.unit + ')' : '') });
      if (!['title', 'status', 'checked'].includes(col.key)) columns.push({ key: col.key + '__p', label: col.label + ' : provenance' });
    }
    const out = rows.map(r => {
      const o = { id: r.id };
      for (const col of COLUMNS) {
        const cell = r.cells[col.key] || {};
        o[col.key] = col.unit && cell.unit === col.unit && typeof cell.value === 'number' ? Number(cell.value.toFixed(col.key === 'inc' ? 2 : 1)) : (cell.text || '');
        o[col.key + '__p'] = provenance(cell, sources);
      }
      return o;
    });
    return { columns, rows: out };
  }

  /* ---------------------------------------------------------- DOM */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]); }
  function cellHTML(cell, sources) {
    if (!cell) return '';
    if (cell.mark === 'NP') return '<span class="mx-np">non publié</span>';
    if (cell.mark === 'NA') return '<span class="mx-na">sans objet</span>';
    if ((cell.mark === 'S' || cell.mark === 'C' || cell.mark === 'H') && root.GLMarks) {
      const S = cell.src && sources ? sources[cell.src] : null;
      return root.GLMarks.html(cell.text, { mark: cell.mark, fn: cell.fn, args: cell.args, src: cell.src, url: S && S.url, label: S && S.label, date: S && S.opened, note: cell.note, domain: cell.mark === 'C' ? cell.note : undefined });
    }
    return cell.note ? `<span title="${esc(cell.note)}">${esc(cell.text)}</span>` : esc(cell.text);
  }
  function mount(el, ctx) {
    let sortKey = ctx.sortKey || 'status', dir = 1;
    el.innerHTML = `<div class="mx-table-bar">
        <p class="mx-table-count" data-tb-count aria-live="polite"></p>
        <span class="gl-spacer"></span>
        <button class="btn btn-sm btn-line" type="button" data-tb-compare data-tip="Comparer la sélection" data-keys="c">Comparer</button>
        <button class="btn btn-sm" type="button" data-tb-csv><svg width="16" height="16" aria-hidden="true"><use href="#i-download"/></svg>Exporter en CSV</button>
      </div>
      <div class="mx-table-wrap"><table class="mx-table" aria-label="Les missions, grandeur par grandeur">
        <thead><tr><th scope="col" class="mx-tb-sel"><span class="sr-only">Sélection</span></th>${COLUMNS.map(cl => `<th scope="col" data-col="${cl.key}"${cl.unit ? ' class="is-num"' : ''}><button type="button" data-sort="${cl.key}">${esc(cl.label)}${cl.unit ? ` <span class="mx-unit">${esc(cl.unit)}</span>` : ''}</button></th>`).join('')}</tr></thead>
        <tbody data-tb-body></tbody></table></div>
      <p class="mx-table-legend">« non publié » : l’information n’existe dans aucune source ouverte au ${esc(ctx.checkedFr || '')} ; aucun nombre n’est mis à sa place. Marques : S sourcé, C calculé par un moteur testé, H hypothèse de conception. Clique sur une marque pour sa source ou son calcul.</p>`;
    const body = el.querySelector('[data-tb-body]');
    function update() {
      const rows = sortRows(ctx.rows(), sortKey, dir);
      const sel = ctx.selection();
      body.innerHTML = rows.map(r => `<tr data-mission="${esc(r.id)}" data-status="${esc(r.status)}" tabindex="-1" aria-selected="${sel.has(r.id)}"${ctx.current() === r.id ? ' class="is-current"' : ''}>
          <td class="mx-tb-sel"><label class="mx-tb-hit"><input type="checkbox" data-tb-check aria-label="Sélectionner ${esc(r.title)}"${sel.has(r.id) ? ' checked' : ''}></label></td>
          ${COLUMNS.map(cl => cl.key === 'title'
            ? `<th scope="row"><button type="button" class="mx-tb-open" data-open="${esc(r.id)}" title="${esc(r.title)}">${esc(r.short)}</button></th>`
            : cl.key === 'status' ? `<td><span class="status" data-status="${esc(r.status)}">${esc(r.label)}</span></td>`
            : `<td class="${cl.unit ? 'is-num' : ''}">${cellHTML(r.cells[cl.key], ctx.sources)}</td>`).join('')}</tr>`).join('');
      el.querySelectorAll('th[data-col]').forEach(th => th.setAttribute('aria-sort', th.dataset.col === sortKey ? (dir > 0 ? 'ascending' : 'descending') : 'none'));
      el.querySelector('[data-tb-count]').textContent = `${rows.length} missions · ${sel.size} sélectionnée${sel.size > 1 ? 's' : ''}`;
      el.querySelector('[data-tb-compare]').disabled = sel.size < 2;
    }
    function onClick(e) {
      const s = e.target.closest('[data-sort]');
      if (s) { const k = s.dataset.sort; if (k === sortKey) dir = -dir; else { sortKey = k; dir = 1; } update(); return; }
      const o = e.target.closest('[data-open]'); if (o) { ctx.open(o.dataset.open, o); return; }
      if (e.target.closest('[data-tb-csv]')) { ctx.exportCSV(sortRows(ctx.rows(), sortKey, dir)); return; }
      if (e.target.closest('[data-tb-compare]')) { ctx.compare(); return; }
      // the selection cell only selects (change event): focusing the row here re-renders it before the label can tick its box
      if (e.target.closest('.mx-tb-hit')) return;
      const tr = e.target.closest('tr[data-mission]'); if (tr && !e.target.closest('.gl-mark')) ctx.focus(tr.dataset.mission);
    }
    function onChange(e) { const c = e.target.closest('[data-tb-check]'); if (c) ctx.toggleSelect(c.closest('tr').dataset.mission, c.checked); }
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    update();
    return { update, sorted: () => sortRows(ctx.rows(), sortKey, dir), destroy() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); el.innerHTML = ''; } };
  }

  return { COLUMNS, LABELS, STATUS_ORDER, PAYLOAD, facts, sortRows, csvRows, provenance, run, getPath, rowOf, num, frDate, mount, cellHTML, _clear() { memo.clear(); evalMemo.clear(); } };
});
