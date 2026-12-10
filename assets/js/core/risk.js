/* SenSpaceLab — risk register and 5 x 5 matrix of the mission studio (window.GLRisk). Pure, no DOM, no random numbers.
 * Classic <script> and CommonJS (tests/unit/risk.test.js).
 *
 * Structure of the space risk-management standard ECSS-M-ST-80C (ESA-ESTEC, 31 July 2008): likelihood 1 to 5 and
 * severity (consequence) 1 to 5, risk index = the pair, ranked by a score; here score = L x C (1 to 25).
 * Classes: low <= 4, medium <= 12, high above. These thresholds are a choice of the site, shown as such (hypothesis H),
 * and can be replaced by the user (opts.thresholds). No failure rate is ever invented: L and C are judgements of the user.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLRisk = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const THRESHOLDS = Object.freeze({ low: 4, medium: 12 }); // H: choice of the site, displayed as such
  const CLASS_LABEL = Object.freeze({ low: 'faible', medium: 'moyen', high: 'fort' });

  const clamp15 = x => Math.min(5, Math.max(1, Math.round(+x || 1)));
  /** Is a risk well formed (L and C integers 1..5, text present)? Returns the list of problems (empty if valid). */
  function validate(r) {
    const out = [];
    if (!r || !r.text) out.push('texte manquant');
    for (const k of ['L', 'C']) if (!(Number.isInteger(r && r[k]) && r[k] >= 1 && r[k] <= 5)) out.push(k + ' doit être un entier de 1 à 5');
    return out;
  }
  /** Score L x C (L and C clamped to 1..5). */
  function score(r) { return clamp15(r.L) * clamp15(r.C); }
  /** Class of a score: 'low' | 'medium' | 'high'. */
  function classOf(s, thresholds) {
    const t = thresholds || THRESHOLDS;
    return s <= t.low ? 'low' : s <= t.medium ? 'medium' : 'high';
  }
  /** 5 x 5 matrix: cells[L - 1][C - 1] = { L, C, score, cls, ids: [] }. Every risk is counted once. */
  function matrix(risks, opts) {
    const t = (opts && opts.thresholds) || THRESHOLDS;
    const cells = [];
    for (let L = 1; L <= 5; L++) { const row = []; for (let C = 1; C <= 5; C++) row.push({ L, C, score: L * C, cls: classOf(L * C, t), ids: [] }); cells.push(row); }
    let n = 0;
    for (const r of risks || []) { cells[clamp15(r.L) - 1][clamp15(r.C) - 1].ids.push(r.id); n++; }
    return { cells, count: n };
  }
  /** The n highest risks (score, then severity, then id order). */
  function top(risks, n) {
    return (risks || []).map(r => Object.assign({}, r, { score: score(r), cls: classOf(score(r)) }))
      .sort((a, b) => b.score - a.score || clamp15(b.C) - clamp15(a.C) || String(a.id).localeCompare(String(b.id)))
      .slice(0, n == null ? 5 : n);
  }
  /** Summary: max score (metric riskMaxScore of the requirements), counts per class, risks linked to an injectable fault. */
  function summary(risks, opts) {
    const t = (opts && opts.thresholds) || THRESHOLDS, counts = { low: 0, medium: 0, high: 0 };
    let max = 0;
    for (const r of risks || []) { const s = score(r); counts[classOf(s, t)]++; if (s > max) max = s; }
    return { maxScore: max, counts, total: (risks || []).length, playable: (risks || []).filter(r => r.faultId).map(r => r.id) };
  }

  return { THRESHOLDS, CLASS_LABEL, validate, score, classOf, matrix, top, summary };
});
