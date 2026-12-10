/* SenSpaceLab — cost in order of magnitude, without invented prices (window.GLCost). Pure, no DOM, no random numbers.
 * Classic <script> and CommonJS (tests/unit/cost.test.js).
 *
 * Rules: a line has a price only if the user typed it or a source gives it; otherwise it is "à chiffrer" and every total
 * says it is partial. Work breakdown (WBS) of a small satellite mission after the cost chapter of Wertz, Everett,
 * Puschell, "Space Mission Engineering: The New SMAD" (2011): platform, payload, integration and tests, launch,
 * ground segment, operations, training, reserve.
 * Fixed parity of the CFA franc: 1 EUR = 655.957 XOF (EU Council decision 98/683/EC of 23 November 1998; BCEAO).
 * Any other rate (USD...) is an input of the user, dated.
 * Anchors (sourced, ids of window.GL_SOURCES): GaindéSat-1A complete mission about 700 million FCFA, training and ground
 * station included (Le Soleil, 12/03/2026); SpaceX rideshare to SSO: 350 000 USD up to 50 kg then 7 000 USD per kg
 * (NewSpace Economy, 27/02/2026, after the SpaceX page, not checked at the source). A CubeSat usually flies through an
 * integrator who resells the place: the price of a 1U place is not published, so it is not computed here.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLCost = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const XOF_PER_EUR = 655.957;
  const WBS = Object.freeze([
    { id: 'plateforme', label: 'Plateforme' }, { id: 'charge-utile', label: 'Charge utile' },
    { id: 'integration', label: 'Intégration et essais' }, { id: 'lancement', label: 'Lancement' },
    { id: 'sol', label: 'Segment sol' }, { id: 'operations', label: 'Opérations' },
    { id: 'formation', label: 'Formation' }, { id: 'reserve', label: 'Réserve' },
  ]);
  const ANCHORS = Object.freeze({
    'gaindesat-1a': { label: 'GaindéSat-1A, mission complète (formation et station sol comprises)', value: 700e6, currency: 'XOF', approx: true, src: 'fin-mission' },
    'spacex-sso': { label: 'Covoiturage SpaceX vers l’orbite héliosynchrone (prix d’entrée)', baseUsd: 350000, baseKg: 50, perKgUsd: 7000, src: 'newspace-rideshare-2026', note: 'source secondaire, prix non vérifié sur la page de SpaceX' },
  });

  /** Convert an amount between XOF and EUR (fixed parity), or with rates { USD: XOF per USD } given by the user. */
  function convert(amount, from, to, rates) {
    if (from === to) return amount;
    const toXof = c => c === 'XOF' ? 1 : c === 'EUR' ? XOF_PER_EUR : (rates && rates[c]);
    const a = toXof(from), b = toXof(to);
    if (!a || !b) return null;
    return amount * a / b;
  }
  /** Is a line priced? A finite unitPrice (typed by the user, or with a src). */
  const priced = l => typeof l.unitPrice === 'number' && isFinite(l.unitPrice);

  /**
   * Total of lines [{ wbs, label, qty = 1, unitPrice, currency = 'XOF', src }] in opts.currency (default XOF).
   * Returns { total, currency, partial, missing: [labels], unconverted: [labels], byWbs: { id: amount }, sourced, typed }.
   */
  function total(lines, opts) {
    const o = opts || {}, cur = o.currency || 'XOF';
    let sum = 0, sourced = 0, typed = 0;
    const missing = [], unconverted = [], byWbs = {};
    for (const l of lines || []) {
      if (!priced(l)) { missing.push(l.label || l.wbs || '?'); continue; }
      const v = convert(l.unitPrice * (l.qty == null ? 1 : l.qty), l.currency || 'XOF', cur, o.rates);
      if (v == null) { unconverted.push(l.label || l.wbs || '?'); continue; }
      sum += v; byWbs[l.wbs || 'autre'] = (byWbs[l.wbs || 'autre'] || 0) + v;
      if (l.src && l.src !== 'user') sourced++; else typed++;
    }
    return { total: sum, currency: cur, partial: missing.length > 0 || unconverted.length > 0, missing, unconverted, byWbs, sourced, typed };
  }
  /** Cost per useful product (alert delivered, clear image...): total / (usefulPerYear * years); null if the cost is partial. */
  function perUseful(t, usefulPerYear, years) {
    const value = typeof t === 'object' ? (t.partial ? null : t.total) : t;
    if (value == null || !(usefulPerYear > 0) || !(years > 0)) return null;
    return value / (usefulPerYear * years);
  }
  /** Rideshare price (USD) to SSO from the sourced SpaceX anchor: base up to 50 kg, then per kg. */
  function rideshareUsd(massKg) {
    const a = ANCHORS['spacex-sso'];
    return a.baseUsd + Math.max(0, massKg - a.baseKg) * a.perKgUsd;
  }
  /** Order of magnitude: rounded to one significant figure, with its power of ten. */
  function orderOfMagnitude(x) {
    if (!(x > 0)) return { value: 0, exp: 0 };
    const exp = Math.floor(Math.log10(x)), m = Math.round(x / Math.pow(10, exp));
    return { value: m * Math.pow(10, exp), exp };
  }

  return { XOF_PER_EUR, WBS, ANCHORS, convert, total, perUseful, rideshareUsd, orderOfMagnitude };
});
