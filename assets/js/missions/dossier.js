/* SenSpaceLab v7 — GLMissionDossier: the Dossier reading of a mission sheet (lot E, agent E2).
 * Contract (docs/v7/contrats-vague2.md):
 *   GLMissionDossier.rows(mission) -> [{ group, label, value, unit, mark: 'S'|'C'|'H'|'R'|'NP', method, src, checked, ... }]
 *   GLMissionDossier.csv(rows)     -> string (semicolon separated, decimal comma, RFC 4180 quoting)
 * Nothing computed is stored: every row marked C calls its engine at load time (calc format of data/missions.js and
 * data/missions-imagined.js: '@path' in the mission, '$GLOBAL', nested { calc }, pick with [key=value], post ops).
 * Results are memoised per mission and per raw call, so GLMission.evaluate(design) runs once per sheet.
 * Marks R (« Reconstitution à partir d’informations publiques ») and NP (« non publié », never a number) come from
 * the agency sheets (agent C1); they are kept as they are.
 * Pure helpers (no DOM): usable under node --test (module.exports) and in the page (window.GLMissionDossier).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMissionDossier = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const STEPS = ['need', 'users', 'requirements', 'architecture', 'orbitGround', 'budgets', 'operations', 'impact'];
  const STEP_LABELS = { need: 'Besoin', users: 'Usagers', requirements: 'Exigences', architecture: 'Architecture', orbitGround: 'Orbite et sol',
    budgets: 'Budgets', operations: 'Opérations et produits', impact: 'Impact' };
  const MARK_NAMES = { S: 'Sourcé', C: 'Calculé', H: 'Hypothèse', R: 'Reconstitution à partir d’informations publiques', NP: 'Non publié' };
  const NNBSP = ' ', NBSP = ' ';
  const env = { globals: root };   // where '$GLOBAL' and engine names are looked up (tests may replace it)

  /* ---------------------------------------------------------- calc resolver (shared convention of C1 and C2) */
  function getPath(o, p) {
    return String(p).split('.').reduce((a, k) => {
      if (a == null) return undefined;
      const sel = /^(\w+)\[(\w+)=([\w-]+)\]$/.exec(k);
      if (sel) { const arr = a[sel[1]]; return Array.isArray(arr) ? arr.find(x => String(x[sel[2]]) === sel[3]) : undefined; }
      return a[k];
    }, o);
  }
  function resolveArg(a, m, depth) {
    if (depth > 8) return a;
    if (typeof a === 'string' && a[0] === '@') return resolveArg(getPath(m, a.slice(1)), m, depth + 1);
    if (typeof a === 'string' && a[0] === '$') return env.globals[a.slice(1)];
    if (Array.isArray(a)) return a.map(x => resolveArg(x, m, depth + 1));
    if (a && typeof a === 'object') {
      if (a.calc && Object.keys(a).length === 1) return run(a.calc, m);
      const o = {}; for (const k of Object.keys(a)) o[k] = resolveArg(a[k], m, depth + 1); return o;
    }
    return a;
  }
  const memo = new Map();   // mission id -> Map(raw key -> raw result)
  function rawCall(c, m) {
    const id = (m && m.id) || '?';
    if (!memo.has(id)) memo.set(id, new Map());
    const box = memo.get(id), key = c.fn + '|' + JSON.stringify(c.args || []);
    if (box.has(key)) return box.get(key);
    const parts = String(c.fn).split('.'), g = env.globals[parts[0]];
    const f = g ? getPath(g, parts.slice(1).join('.')) : undefined;
    let out;
    if (typeof f !== 'function') out = { error: 'moteur absent : ' + c.fn };
    else {
      try { out = { v: f.apply(g, resolveArg(c.args || [], m, 0)) }; } catch (e) { out = { error: String(e && e.message || e) }; }
    }
    box.set(key, out);
    return out;
  }
  /** Value of a calc (number, string or object), or undefined when the engine is missing or fails. */
  function run(c, m) {
    const r = rawCall(c, m);
    if (r.error) return undefined;
    let v = r.v;
    if (c.pick) v = getPath(v, c.pick);
    for (const [op, x] of c.post || []) {
      if (op === 'mul') v *= x; else if (op === 'div') v /= x; else if (op === 'inv') v = 1 / v;
      else if (op === 'ceil') v = Math.ceil(v); else if (op === 'round') v = Math.round(v);
    }
    if (c.mul) v *= c.mul; if (c.div) v /= c.div;
    return v;
  }
  function clear(id) { if (id) memo.delete(id); else memo.clear(); }

  /* ---------------------------------------------------------- French formatting */
  function group3(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP); }
  /** 11.8 -> "11,8" ; 55600 -> "55 600" (narrow no-break space) ; digits fixed when given. */
  function num(v, digits) {
    if (typeof v !== 'number' || !isFinite(v)) return v === Infinity ? '∞' : String(v);
    let d = digits;
    if (d == null) d = Number.isInteger(v) ? 0 : Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2;
    const s = Math.abs(v).toFixed(d), [i, f] = s.split('.');
    return (v < 0 && +s !== 0 ? '−' : '') + (i.length > 3 ? group3(i) : i) + (f ? ',' + f : '');
  }
  function withUnit(text, unit) {
    if (!unit) return text;
    if (unit === '°' || unit === '%') return text + (unit === '%' ? NNBSP + '%' : unit);
    if (unit === '×') return text + NNBSP + '×';
    return text + NBSP + unit;
  }
  const isoToFr = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : (d || ''));
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function money(value, currency) {
    if (typeof value !== 'number') return String(value);
    const big = Math.abs(value) >= 1e6 && value % 1e5 === 0;
    const body = big ? num(value / 1e6, value % 1e6 ? 1 : 0) + ' millions' : num(value, 0);
    if (currency === 'XOF') return body + (big ? ' de' : '') + NBSP + 'FCFA';
    if (currency === 'EUR') return body + (big ? ' d’euros' : NBSP + '€');
    if (currency === 'USD') return body + (big ? ' de dollars' : NBSP + '$');
    return body + NBSP + (currency || '');
  }

  /* ---------------------------------------------------------- rows */
  const rowsOf = step => [].concat(step && step.rows || [], step && step.dossier || []);
  const keyOf = r => r.key || r.id;
  const labelOf = r => r.label || r.k || r.text || '';
  const checkedOf = m => m.checked || (env.globals.GL_MISSIONS && env.globals.GL_MISSIONS.checked) || '';

  /** One normalised row. `value` stays raw (number, string or null); `display` is the formatted text with its unit. */
  function makeRow(m, step, r, extra) {
    const mark = r.mark || (r.calc ? 'C' : r.src ? 'S' : 'H');
    let value = r.value != null ? r.value : null, display = '', error = null;
    const digits = r.digits != null ? r.digits : r.calc && r.calc.digits;
    if (mark === 'NP') { value = null; display = 'non publié'; }
    else if (r.calc) {
      value = run(r.calc, m);
      if (typeof value === 'number' && isFinite(value)) display = withUnit(num(value, digits), r.unit);
      else if (value === Infinity) display = withUnit('∞', r.unit);
      else if (value == null) { error = (rawCall(r.calc, m).error) || 'calcul indisponible'; display = 'calcul indisponible'; }
      else display = withUnit(String(value), r.unit);
    } else if (typeof value === 'number') display = withUnit(num(value, digits), r.unit);
    else if (value != null) display = withUnit(String(value), r.unit);
    else if (r.text) { value = r.text; display = r.text; }
    const c = r.calc || null;
    return Object.assign({
      key: keyOf(r) || null, step, group: STEP_LABELS[step] || step, label: labelOf(r), value, unit: r.unit || '', display, mark,
      method: r.method || (c ? c.fn + (c.pick ? ' → ' + c.pick : '') : r.note && mark === 'H' ? r.note : ''),
      src: r.src || null, checked: mark === 'C' ? todayISO() : (r.checked || checkedOf(m)),
      note: r.note || '', minEl: r.minEl != null ? r.minEl : null, what: r.what || '',
      fn: c ? c.fn : null, args: c ? c.args : null, test: c ? c.test || null : null, domain: c ? c.domain || null : null, error,
      text: r.text && r.value == null && !r.calc ? r.text : '',
    }, extra || {});
  }

  /** All rows of a mission, in step order. Agency hypotheses (reconstruction) are NOT rows: they are shown apart. */
  function rows(m) {
    if (!m || !m.steps) return [];
    const out = [];
    for (const s of STEPS) {
      const st = m.steps[s]; if (!st) continue;
      const own = rowsOf(st), keys = new Set(own.map(keyOf));
      if (s === 'need') for (const f of st.facts || []) if (f.id && typeof f.value === 'number' && !keys.has(f.id))
        out.push(makeRow(m, s, { id: f.id, k: f.text, value: f.value, unit: f.unit, src: f.src, mark: 'S' }));
      for (const r of own) out.push(makeRow(m, s, r));
      if (s === 'requirements') for (const q of st.list || []) {
        if (q.target == null) continue;
        out.push(makeRow(m, s, { id: 'req-' + q.id, k: q.id + ' : ' + q.text + (q.goal != null ? ' (objectif ' + num(q.goal) + (q.unit ? NBSP + q.unit : '') + ')' : ''),
          value: q.target, unit: q.unit, src: q.src, mark: q.mark || (q.src ? 'S' : 'H'), note: q.why,
          method: q.check ? 'vérifiée par la métrique « ' + q.check + ' »' + (q.what ? ' : ' + q.what : '') : 'non vérifiable par un moteur' }, { requirement: q.id }));
      }
      if (s === 'operations') (st.alertDelay || []).forEach((d, i) => {
        const r = d.calc ? { id: 'delay-' + i, k: 'Délai d’alerte, ' + d.part + ' (' + d.controlledBy + ')', calc: d.calc, unit: d.unit, mark: 'C', what: d.what, minEl: 10 }
          : { id: 'delay-' + i, k: 'Délai d’alerte, ' + d.part + ' (' + d.controlledBy + ')', text: d.note || '', mark: /hypothèse/.test(d.note || '') ? 'H' : 'H', note: d.note };
        out.push(makeRow(m, s, r));
      });
    }
    for (const c of m.cost || []) {
      if (c.value == null) { out.push(Object.assign(makeRow(m, 'cost', { id: 'cost-' + out.length, k: c.item, mark: 'NP', note: c.note }), { group: 'Coût' })); continue; }
      out.push(Object.assign(makeRow(m, 'cost', { id: 'cost-' + out.length, k: c.item, value: c.value, unit: c.currency, src: c.src, mark: c.src ? 'S' : 'H', note: c.includes }),
        { group: 'Coût', display: money(c.value, c.currency) }));
    }
    return out;
  }

  /** CSV of rows: one header line, semicolons, decimal comma, quoted text. Engine errors are written as such. */
  function csv(list) {
    const q = x => { const s = String(x == null ? '' : x); return /[;"\n\r]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const val = r => (typeof r.value === 'number' && isFinite(r.value) ? String(+r.value.toPrecision(12)).replace('.', ',') : r.mark === 'NP' ? 'non publié' : r.value == null ? '' : r.value);
    const head = ['étape', 'grandeur', 'valeur', 'unité', 'marque', 'méthode', 'source', 'vérifié le', 'élévation minimale (°)', 'note'];
    return [head.join(';')].concat((list || []).map(r => [r.group, r.label, val(r), r.unit, r.mark, r.method, r.src || '', r.checked, r.minEl == null ? '' : r.minEl, r.note]
      .map(q).join(';'))).join('\r\n') + '\r\n';
  }

  /** Map key -> row (for the {{key}} tokens of the stories). Needs the rows of `rows(m)`. */
  function index(list) { const o = {}; for (const r of list || []) if (r.key && !(r.key in o)) o[r.key] = r; return o; }
  /** Tokens {{key}} found in a story. */
  function tokens(story) { return Array.from(String(story || '').matchAll(/\{\{([\w-]+)\}\}/g), x => x[1]); }

  /* ---------------------------------------------------------- engine-backed summary (sheet, compare) */
  /** Requirement checks of a mission's step 3, against the engines. scenarioKey picks the constellation (step 5). */
  function requirementChecks(m, scenarioKey) {
    const st = m && m.steps && m.steps.requirements, list = (st && st.list) || [];
    if (!list.length || m.status !== 'imagined') return [];
    const G = env.globals, out = [];
    const og = m.steps.orbitGround || {}, cons = og.constellation || [];
    const pickCons = key => cons.find(c => c.key === key) || cons.find(c => c.retained) || cons[0];
    const ev = m.design ? run({ fn: 'GLMission.evaluate', args: ['@design', '$GL_TLES'] }, m) : undefined;
    const evCheck = id => ev && ev.checks && ev.checks.find(c => c.id === id);
    for (const q of list) {
      const r = { id: q.id, text: q.text, target: q.target, goal: q.goal, unit: q.unit, check: q.check || null, status: 'na', label: 'non vérifiable', value: null, how: '' };
      if (q.check === 'maxGapH' && cons.length) {
        const c = pickCons(scenarioKey || q.scenario);
        const idx = cons.indexOf(c);
        const v = run({ fn: 'GLMission.constellationGaps', args: ['@steps.orbitGround.constellation.' + idx] }, m);
        const g = v && v.maxGapH;
        if (typeof g === 'number' && G.GLReq) Object.assign(r, G.GLReq.check({ id: q.id, check: 'maxGapH', target: q.target, goal: q.goal }, { maxGapH: g }), { text: q.text, check: q.check });
        else if (typeof g === 'number') Object.assign(r, { value: g, status: g <= q.target ? 'ok' : 'ko', label: g <= q.target ? 'tient' : 'échec' });
        r.how = 'GLMission.constellationGaps, ' + c.label + ', élévation minimale ' + (c.minEl || 10) + '°';
        r.scenario = c.key;
      } else if (q.check === 'energie' && ev) {
        const ratio = evCheck('energie') && evCheck('energie').text.ratio;
        if (G.GLReq) Object.assign(r, G.GLReq.check({ id: q.id, metric: 'energyRatio', op: '>=', value: q.target }, { energyRatio: ratio }), { text: q.text, check: q.check });
        r.how = 'GLMission.evaluate, rapport production / consommation';
      } else if ((q.check === 'donnees' || q.check === 'vie' || q.check === 'liaison') && evCheck(q.check)) {
        const c = evCheck(q.check);
        r.status = c.status === 'ok' ? 'ok' : c.status === 'warn' ? 'warn' : 'ko';
        r.label = { ok: 'tient', warn: 'limite', ko: 'échec' }[r.status];
        r.how = 'GLMission.evaluate, contrôle « ' + c.title + ' »';
      } else if (q.check === 'uplink' && m.steps.budgets && m.steps.budgets.uplink && m.steps.budgets.uplink.inputs) {
        const u = run({ fn: 'GLMission.uplinkBudget', args: ['@steps.budgets.uplink.inputs'] }, m);
        if (u && typeof u.margin === 'number') { r.value = u.margin; r.status = u.margin >= 0 ? 'ok' : 'ko'; r.label = u.margin >= 0 ? 'tient' : 'échec'; r.how = 'GLMission.uplinkBudget, marge à 10° d’élévation'; r.valueUnit = 'dB'; }
      }
      out.push(r);
    }
    return out;
  }

  /** Gaps of each constellation option of step 5 (both quantities, J2 T2). */
  function constellations(m) {
    const cons = (m && m.steps && m.steps.orbitGround && m.steps.orbitGround.constellation) || [];
    return cons.map((c, i) => {
      if (!c.hKm || !c.targets) return { key: c.key || 'c' + i, label: c.label, computable: false };
      const g = run({ fn: 'GLMission.constellationGaps', args: ['@steps.orbitGround.constellation.' + i] }, m) || {};
      return { key: c.key || 'c' + i, label: c.label, N: c.N, mode: c.mode, retained: !!c.retained, minEl: c.minEl || 10, maxGapH: g.maxGapH, meanGapH: g.meanGapH,
        contactsPerDay: g.contactsPerDay, computable: typeof g.maxGapH === 'number', args: ['@steps.orbitGround.constellation.' + i], targets: (c.targets || []).map(t => t.name) };
    });
  }

  return { STEPS, STEP_LABELS, MARK_NAMES, rows, csv, index, tokens, run, clear, getPath, num, withUnit, money, isoToFr, requirementChecks, constellations, env };
});
