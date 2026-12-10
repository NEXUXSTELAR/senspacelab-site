/* SenSpaceLab — impact chain and indicators of the mission studio (window.GLImpact). Pure, no DOM, no random numbers.
 * Classic <script> and CommonJS (tests/unit/impact.test.js).
 *
 * Logic chain output -> outcome -> impact (logical framework / results chain, OECD-DAC "Glossary of key terms in
 * evaluation and results based management", 2002 ; R4b §3.11 and R5 §7). Each link has an indicator, a value computed by
 * an engine (C) or typed with a source (S) or a hypothesis (H), and the assumption that links it to the next one.
 * The last link (lives saved, harvests...) is never computed: it is "impact attendu, non mesuré".
 * Indicators come from a closed catalogue (R5 §7.2). Delays: a datum produced at time t waits for the next access of the
 * first link (sensor or station seen), then for the next access of the second one (ground station or zone); a datum
 * relayed while both are in view waits 0 (transparent relay). Times in seconds, access windows [{ start, end }].
 * Useful revisit with clouds: revisit / p_clear (p_clear typed by the user or sourced).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLImpact = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FINAL_TEXT = 'Impact attendu, non mesuré : il faudrait une étude de terrain.';
  // Closed catalogue: key -> label, unit, better ('lower' | 'higher'), engine that computes it.
  const CATALOG = Object.freeze({
    alertLatencyMeanMin: { label: 'Délai d’alerte moyen', unit: 'min', better: 'lower', engine: 'GLImpact.alertLatency' },
    alertLatencyMaxMin: { label: 'Délai d’alerte, pire cas', unit: 'min', better: 'lower', engine: 'GLImpact.alertLatency' },
    medianDelayH: { label: 'Délai médian entre la mesure et sa réception', unit: 'h', better: 'lower', engine: 'GLImpact.delays' },
    stationsReceivedPct: { label: 'Part des stations reçues chaque jour', unit: '%', better: 'higher', engine: 'GLImpact.stationsReceivedPct' },
    revisitUsefulH: { label: 'Revisite utile (avec nuages)', unit: 'h', better: 'lower', engine: 'GLImpact.usefulRevisit' },
    coverageSenegalPct: { label: 'Couverture du Sénégal', unit: '%', better: 'higher', engine: 'GLOrbitGeo.coverage' },
    deliveredRatio: { label: 'Volume livré / volume produit', unit: '', better: 'higher', engine: 'GLMissionSim' },
    latencySensorUserH: { label: 'Latence capteur → usager', unit: 'h', better: 'lower', engine: 'GLMissionSim' },
    availabilityPct: { label: 'Disponibilité du service', unit: '%', better: 'higher', engine: 'GLMissionSim' },
    usefulProductsPerDay: { label: 'Produits utiles par jour', unit: '/j', better: 'higher', engine: 'GLMissionSim' },
    costPerUseful: { label: 'Coût par produit utile', unit: 'FCFA', better: 'lower', engine: 'GLCost.perUseful' },
    usersReachable: { label: 'Usagers atteignables', unit: '', better: 'higher', engine: 'saisie sourcée' },
  });

  /* ---------------------------------------------------------- delays */
  /** First time >= t at which one of the windows is open (t itself if inside), or Infinity. Windows sorted or not. */
  function nextAccess(t, windows) {
    let best = Infinity;
    for (const w of windows || []) {
      if (t >= w.start && t <= w.end) return t;
      if (w.start > t && w.start < best) best = w.start;
    }
    return best;
  }
  /** Delay (s) of a datum produced at t: wait for the first link, then for the second one (if given). */
  function chainDelay(t, first, second) {
    const a = nextAccess(t, first);
    if (!second || a === Infinity) return a - t;
    return nextAccess(a, second) - t;
  }
  function stats(list) {
    const ok = list.filter(isFinite).sort((a, b) => a - b), n = ok.length;
    if (!n) return { n: 0, mean: null, median: null, max: null, unserved: list.length };
    const median = n % 2 ? ok[(n - 1) / 2] : (ok[n / 2 - 1] + ok[n / 2]) / 2;
    return { n, mean: ok.reduce((s, x) => s + x, 0) / n, median, max: ok[n - 1], unserved: list.length - n };
  }
  /** Delays (s) of data produced at `times` through windows `first` then `second`: { list, n, mean, median, max, unserved }. */
  function delays(times, first, second) {
    const list = (times || []).map(t => chainDelay(t, first, second));
    return Object.assign({ list }, stats(list));
  }
  /** Alert latency (min): bulletins published every stepS over [t0, t1) wait for the uplink station, then for the zone. */
  function alertLatency(accessStation, accessZone, opts) {
    const o = opts || {}, step = o.stepS || 60, t0 = o.t0 || 0;
    const all = (accessStation || []).concat(accessZone || []);
    const t1 = o.t1 != null ? o.t1 : (all.length ? Math.max(...all.map(w => w.end)) : 0);
    const times = []; for (let t = t0; t < t1; t += step) times.push(t);
    const d = delays(times, accessStation, accessZone);
    const m = x => x == null ? null : x / 60;
    return { meanMin: m(d.mean), medianMin: m(d.median), maxMin: m(d.max), n: d.n, unserved: d.unserved };
  }
  /** Share (%) of stations whose data were received. */
  function stationsReceivedPct(received, total) { return total > 0 ? 100 * received / total : null; }
  /** Useful revisit with clouds: revisit / p_clear (p_clear in (0, 1]). */
  function usefulRevisit(revisitH, clearSkyProb) {
    if (!(clearSkyProb > 0 && clearSkyProb <= 1)) return null;
    return revisitH / clearSkyProb;
  }

  /* ---------------------------------------------------------- chain */
  /**
   * Logic chain of a mission. Accepts a studio file (doc.variants[doc.active].impact.chain: [{ step, label, indicator,
   * value, unit, kind, src, assumption }]) or a mission sheet of GL_MISSIONS (impactChain or steps.impact rows:
   * [{ output, outcome, impact, indicators }]). Returns { label, links, final } ; the final link is never measured.
   */
  function chain(doc) {
    const d = doc || {};
    const links = [];
    const v = d.variants && d.variants[d.active || 'A'];
    const studio = v && v.impact && v.impact.chain;
    const rows = d.impactChain || (d.steps && d.steps.impact && (d.steps.impact.rows || d.steps.impact.chain)) || null;
    if (Array.isArray(studio)) {
      for (const l of studio) links.push({ step: l.step || 'output', label: l.label || '', indicator: l.indicator || null, value: l.value == null ? null : l.value, unit: l.unit || '', kind: l.kind || (l.src ? 'S' : 'H'), src: l.src || null, assumption: l.assumption || '' });
    } else if (Array.isArray(rows)) {
      for (const r of rows) {
        const ind = (r.indicators || []).map(i => typeof i === 'string' ? { name: i } : i);
        links.push({ step: 'output', label: r.output || '', indicators: ind, kind: 'H', assumption: '' });
        links.push({ step: 'outcome', label: r.outcome || '', indicators: [], kind: 'H', assumption: '' });
        links.push({ step: 'impact', label: r.impact || '', indicators: [], kind: 'H', assumption: '' });
      }
    }
    for (const l of links) if (l.step === 'impact') { l.measured = false; l.value = null; }
    const imagined = d.kind === 'imagined' || d.status === 'imagined' || d.kind === 'student';
    return { label: imagined ? 'Impact attendu' : 'Impact', imagined, links, final: { measured: false, text: FINAL_TEXT } };
  }

  /** Indicators of the catalogue found in a simulation summary (numbers only), with label, unit and origin C. */
  function indicators(summary, doc) {
    const out = [];
    for (const key of Object.keys(CATALOG)) {
      const v = summary && summary[key];
      if (typeof v === 'number' && isFinite(v)) out.push(Object.assign({ key, value: v, kind: 'C' }, CATALOG[key]));
    }
    const typed = doc && doc.usersReachable;
    if (typed && typed.src && typeof typed.value === 'number') out.push(Object.assign({ key: 'usersReachable', value: typed.value, kind: 'S', src: typed.src }, CATALOG.usersReachable));
    return out;
  }
  /** Compare indicators with a baseline [{ metric, value, unit, src }]: an unsourced baseline is not compared. */
  function compareBaseline(inds, baseline) {
    return (baseline || []).map(b => {
      const i = (inds || []).find(x => x.key === b.metric);
      const sourced = !!b.src;
      if (!i || !sourced || typeof b.value !== 'number') return { metric: b.metric, value: i ? i.value : null, baseline: b.value, src: b.src || null, sourced, delta: null, better: null };
      const delta = i.value - b.value;
      return { metric: b.metric, value: i.value, baseline: b.value, src: b.src, sourced, delta, better: i.better === 'lower' ? delta < 0 : delta > 0 };
    });
  }

  return { FINAL_TEXT, CATALOG, nextAccess, chainDelay, delays, alertLatency, stationsReceivedPct, usefulRevisit, chain, indicators, compareBaseline };
});
