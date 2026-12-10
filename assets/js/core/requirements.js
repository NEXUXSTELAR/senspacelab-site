/* SenSpaceLab v7 — requirements and traceability engine (GLReq, lot B). Pure: no DOM, no unseeded randomness.
 * Classic <script> (window.GLReq) and CommonJS (tests/unit/requirements.test.js).
 *
 * A requirement (two accepted forms):
 *   studio (R5 §5.2):     { id: 'EX-MIS-01', parent: 'BES-01', text, metric: 'maxGapH', op: '<=', value: 6, unit: 'h', method: 'A'|'S'|'I'|'D', priority: 'doit'|'devrait' }
 *   GL_MISSIONS (§6.2):   { id: 'F-1', text, target: 6, goal: 3, unit: 'h', what, why, src, check: 'maxGapH' }   (op taken from the metric's sense)
 * Status of a requirement against computed metrics:
 *   'ok'    met with a relative margin of at least `limitPct` (10 % by default);
 *   'warn'  met, with a thinner margin (« limite »);
 *   'ko'    not met (« échec »);
 *   'na'    not verifiable: no metric, unknown metric, or metric not computed (« non vérifiable »).
 * Relative margin, signed (positive = met): (target - value) / |target| for '<=', (value - target) / |target| for '>='.
 * Metrics are produced by the engines (metricsFrom): GLMission.evaluate, GLMission.constellationGaps, GLMissionSim.summary.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLReq = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // closed catalogue (R5 §5.2): unit, sense ('low' = smaller is better), label, engine that computes it
  const METRICS = Object.freeze({
    gsdM: { unit: 'm', better: 'low', label: 'taille du pixel au sol', engine: 'GLMission.cameraInfo' },
    swathKm: { unit: 'km', better: 'high', label: 'fauchée', engine: 'GLMission.cameraInfo' },
    revisitMeanH: { unit: 'h', better: 'low', label: 'revisite moyenne', engine: 'GLMission.revisitDays' },
    revisitMaxH: { unit: 'h', better: 'low', label: 'revisite, pire attente', engine: 'GLOrbitGeo.access' },
    coverageTargetPct: { unit: '%', better: 'high', label: 'couverture de la cible', engine: 'GLOrbitGeo.access' },
    contactMinPerDay: { unit: 'min/j', better: 'high', label: 'minutes de contact par jour', engine: 'GLMission.evaluate' },
    contactsPerDay: { unit: '/j', better: 'high', label: 'contacts par jour', engine: 'GLMission.evaluate' },
    maxGapH: { unit: 'h', better: 'low', label: 'attente maximale entre deux contacts', engine: 'GLMission.constellationGaps' },
    meanGapH: { unit: 'h', better: 'low', label: 'attente moyenne entre deux contacts', engine: 'GLMission.constellationGaps' },
    dataDownPerDayMB: { unit: 'Mo/j', better: 'high', label: 'données descendues par jour', engine: 'GLMission.evaluate' },
    dataRatio: { unit: '×', better: 'high', label: 'données descendues / produites', engine: 'GLMission.evaluate' },
    dataLatencyH: { unit: 'h', better: 'low', label: 'latence des données', engine: 'GLMissionSim.summary' },
    alertLatencyMin: { unit: 'min', better: 'low', label: 'délai d’alerte', engine: 'GLImpact (V2)' },
    energyRatio: { unit: '×', better: 'high', label: 'énergie produite / consommée', engine: 'GLMission.evaluate' },
    energyMarginPct: { unit: '%', better: 'high', label: 'marge d’énergie', engine: 'GLMission.evaluate' },
    socMinPct: { unit: '%', better: 'high', label: 'état de charge minimal', engine: 'GLMissionSim.summary' },
    tempMinC: { unit: '°C', better: 'high', label: 'température minimale', engine: 'GLThermal (V2)' },
    tempMaxC: { unit: '°C', better: 'low', label: 'température maximale', engine: 'GLThermal (V2)' },
    pointingErrDeg: { unit: '°', better: 'low', label: 'erreur de pointage', engine: 'GLAdcs (V2)' },
    geolocErrKm: { unit: 'km', better: 'low', label: 'erreur de géolocalisation', engine: 'GLAdcs (V2)' },
    lifetimeDays: { unit: 'j', better: 'high', label: 'durée de vie en orbite', engine: 'GLLifetime.decay' },
    reentryYears: { unit: 'ans', better: 'low', label: 'rentrée en moins de', engine: 'GLLifetime.decay' },
    linkMinElDeg: { unit: '°', better: 'low', label: 'élévation minimale de la liaison', engine: 'GLMission.linkMinElevation' },
    linkMarginDb: { unit: 'dB', better: 'high', label: 'marge de liaison', engine: 'GLLink.budget' },
    uplinkMarginDb: { unit: 'dB', better: 'high', label: 'marge de la liaison montante', engine: 'GLMission.uplinkBudget' },
    massKg: { unit: 'kg', better: 'low', label: 'masse', engine: 'saisie' },
    costTotal: { unit: 'FCFA', better: 'low', label: 'coût total', engine: 'GLCost (V2)' },
    riskMaxScore: { unit: '', better: 'low', label: 'risque le plus fort', engine: 'GLRisk (V2)' },
  });
  const LIMIT_PCT = 10;
  const STATUS_LABEL = Object.freeze({ ok: 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' });
  const METHODS = Object.freeze({ A: 'analyse', S: 'simulation', I: 'inspection', D: 'démonstration' });

  /** Normalised view of a requirement: { id, parent, text, metric, op, value, goal, unit, method, priority }. */
  function read(r) {
    const metric = r.metric || r.check || null, M = metric ? METRICS[metric] : null;
    const value = r.value != null ? r.value : r.target;
    const op = r.op || (M ? (M.better === 'low' ? '<=' : '>=') : null);
    return { id: r.id, parent: r.parent || null, text: r.text || '', metric, op, value, goal: r.goal != null ? r.goal : null,
      unit: r.unit || (M && M.unit) || '', method: r.method || 'A', priority: r.priority || 'doit', tol: r.tol };
  }
  /** Check one requirement against a metrics object. */
  function check(req, metrics, opts = {}) {
    const q = read(req), limit = opts.limitPct == null ? LIMIT_PCT : opts.limitPct;
    const base = { id: q.id, text: q.text, metric: q.metric, op: q.op, target: q.value, goal: q.goal, unit: q.unit, method: q.method, priority: q.priority };
    if (!q.metric || !METRICS[q.metric] || q.value == null || !metrics || metrics[q.metric] == null || !isFinite(+metrics[q.metric]) && metrics[q.metric] !== Infinity) {
      return Object.assign(base, { value: metrics && q.metric ? metrics[q.metric] : null, status: 'na', label: STATUS_LABEL.na, margin: null, marginAbs: null, goalMet: null,
        why: !q.metric ? 'aucune métrique' : !METRICS[q.metric] ? 'métrique inconnue' : 'métrique non calculée' });
    }
    const v = +metrics[q.metric], t = +q.value, den = Math.abs(t) || 1;
    let marginAbs, met;
    if (q.op === '<=') { marginAbs = t - v; met = v <= t; }
    else if (q.op === '>=') { marginAbs = v - t; met = v >= t; }
    else { const tol = q.tol != null ? q.tol : Math.abs(t) * 0.01; marginAbs = tol - Math.abs(v - t); met = Math.abs(v - t) <= tol; }
    const margin = marginAbs / den;
    const status = !met ? 'ko' : (q.op === '=' || margin * 100 >= limit) ? 'ok' : 'warn';
    const goalMet = q.goal == null ? null : (q.op === '<=' ? v <= q.goal : q.op === '>=' ? v >= q.goal : null);
    return Object.assign(base, { value: v, status, label: STATUS_LABEL[status], margin, marginAbs, goalMet });
  }
  /** Check a list; returns { rows, counts: { ok, warn, ko, na }, verdict: 'ok'|'warn'|'ko' } (a « doit » in ko fails the mission). */
  function evaluate(reqs, metrics, opts) {
    const rows = (reqs || []).map(r => check(r, metrics, opts));
    const counts = { ok: 0, warn: 0, ko: 0, na: 0 };
    for (const r of rows) counts[r.status]++;
    const mustKo = rows.some(r => r.status === 'ko' && r.priority !== 'devrait');
    return { rows, counts, verdict: mustKo ? 'ko' : (counts.ko || counts.warn) ? 'warn' : 'ok' };
  }

  /* ---------------------------------------------------------- traceability */
  /** Tree need -> requirements (children by parent). need: { id, text } or an id. Unattached requirements are listed apart. */
  function tree(need, reqs) {
    const needId = need && typeof need === 'object' ? need.id : need;
    const byParent = {};
    for (const r of reqs || []) (byParent[r.parent || ''] = byParent[r.parent || ''] || []).push(r);
    const build = (id, seen) => (byParent[id] || []).filter(r => !seen.has(r.id)).map(r => { const s = new Set(seen); s.add(r.id); return { req: r, children: build(r.id, s) }; });
    return { need: needId, children: build(needId, new Set()), orphans: orphans(reqs, needId ? [needId] : []) };
  }
  /** Requirements whose parent is neither a need nor another requirement. */
  function orphans(reqs, needIds = []) {
    const ids = new Set((reqs || []).map(r => r.id).concat(needIds));
    return (reqs || []).filter(r => !r.parent || !ids.has(r.parent)).map(r => r.id);
  }
  /** Would attaching `id` under `parentId` create a cycle? */
  function wouldCycle(reqs, id, parentId) {
    const byId = {}; for (const r of reqs || []) byId[r.id] = r;
    let p = parentId, guard = 0;
    while (p && guard++ < 1000) { if (p === id) return true; p = byId[p] ? byId[p].parent : null; }
    return false;
  }
  /** Attach a requirement to a parent; returns a new list, or throws when it would create a cycle. */
  function attach(reqs, id, parentId) {
    if (wouldCycle(reqs, id, parentId)) throw new Error('attach: ' + id + ' ne peut pas dépendre de ' + parentId + ' (cycle)');
    return (reqs || []).map(r => (r.id === id ? Object.assign({}, r, { parent: parentId }) : r));
  }
  /** Traceability warnings: orphan requirements, a need without requirement, requirements without a verifiable metric. */
  function warnings(need, reqs) {
    const out = [];
    const needId = need && typeof need === 'object' ? need.id : need;
    for (const id of orphans(reqs, needId ? [needId] : [])) out.push({ kind: 'orphan', id, text: 'Exigence sans parent' });
    if (needId && !(reqs || []).some(r => r.parent === needId)) out.push({ kind: 'need-alone', id: needId, text: 'Besoin sans exigence' });
    for (const r of reqs || []) { const q = read(r); if (!q.metric || !METRICS[q.metric]) out.push({ kind: 'unverifiable', id: r.id, text: 'Exigence sans métrique vérifiable' }); }
    return out;
  }
  /** Verification matrix (VCRM): one row per requirement: id, text, method, target, value, margin, status, proof (engine). */
  function vcrm(reqs, metrics, opts) {
    return evaluate(reqs, metrics, opts).rows.map(r => ({
      id: r.id, text: r.text, method: METHODS[r.method] || r.method, target: r.target, goal: r.goal, unit: r.unit, op: r.op,
      value: r.value, margin: r.margin, status: r.status, label: r.label, proof: r.metric && METRICS[r.metric] ? METRICS[r.metric].engine : null,
    }));
  }
  /** Matrix as CSV (semicolon separated, French decimal comma). */
  function toCSV(rows) {
    const f = x => x == null ? '' : typeof x === 'number' ? String(Math.round(x * 1000) / 1000).replace('.', ',') : '"' + String(x).replace(/"/g, '""') + '"';
    return ['id;exigence;méthode;opérateur;cible;unité;valeur;marge relative;statut;preuve']
      .concat(rows.map(r => [r.id, r.text, r.method, r.op, r.target, r.unit, r.value, r.margin, r.label, r.proof].map(f).join(';'))).join('\n');
  }

  /* ---------------------------------------------------------- metrics from the engines */
  /**
   * Gather metrics from engine outputs: { evaluation: GLMission.evaluate(...), gaps: GLMission.constellationGaps(...),
   * sim: GLMissionSim summary, life: { lifetimeDays }, uplink: GLMission.uplinkBudget(...), extra: { massKg… } }.
   * A metric absent from the inputs stays absent (the requirement is then « non vérifiable »).
   */
  function metricsFrom(src = {}) {
    const m = {}, e = src.evaluation;
    if (e) {
      const ratio = e.energy && e.energy.consumedWh > 0 ? e.energy.producedWh / e.energy.consumedWh : null;
      if (ratio != null) { m.energyRatio = ratio; m.energyMarginPct = (ratio - 1) * 100; }
      if (e.link) { m.contactMinPerDay = e.link.minutesPerDay; m.contactsPerDay = e.link.passesPerDay; m.maxGapH = e.link.maxGapH; }
      if (e.downBytes != null) m.dataDownPerDayMB = e.downBytes / 1e6;
      if (e.needBytes > 0) m.dataRatio = e.downBytes / e.needBytes;
      if (e.cam) { m.gsdM = e.cam.gsdM; m.swathKm = e.cam.swathKm; }
      const mins = (e.perStation || []).map(s => s.minLink).filter(x => x != null);
      if (mins.length) m.linkMinElDeg = Math.min(...mins);
    }
    if (src.gaps) { m.maxGapH = src.gaps.maxGapH; m.meanGapH = src.gaps.meanGapH; m.contactsPerDay = src.gaps.contactsPerDay; }
    if (src.sim) {
      const s = src.sim;
      for (const k of ['socMinPct', 'dataDownPerDayMB', 'contactMinPerDay', 'maxGapH', 'meanGapH']) if (s[k] != null) m[k] = s[k];
      if (s.energyMarginPct != null && isFinite(s.energyMarginPct)) m.energyMarginPct = s.energyMarginPct;
    }
    if (src.uplink) m.uplinkMarginDb = src.uplink.margin;
    if (src.life && src.life.lifetimeDays != null) m.lifetimeDays = src.life.lifetimeDays;
    return Object.assign(m, src.extra || {});
  }

  return { METRICS, METHODS, LIMIT_PCT, STATUS_LABEL, read, check, evaluate, tree, orphans, wouldCycle, attach, warnings, vcrm, toCSV, metricsFrom };
});
