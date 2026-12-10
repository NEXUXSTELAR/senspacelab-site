/* SenSpaceLab — AIS heard from orbit: footprint, slot load and message collisions (GLAis, lesson E6). Pure, no DOM.
 * Classic <script> (window.GLAis, needs window.GLPhysics) and CommonJS (tests/unit/cours-e2.test.js).
 *
 * Sourced constants: Recommendation ITU-R M.1371-6 (02/2026), opened on 7/12/2026 (source id itu-m1371):
 *   « A frame equals one (1) min and is divided into 2 250 slots » ; « transmission bit rate 9 600 bit/s » ;
 *   AIS 1 = 161.975 MHz, AIS 2 = 162.025 MHz ; Table 1 (Class A): 0-14 knots 10 s, 14-23 knots 6 s, at anchor 3 min ;
 *   Table 2 (Class B "CS"): moving faster than 2 knots 30 s.
 * Model (written for the lesson, hypotheses H):
 *   - every ship in the footprint (minimum elevation minEl) is heard if its message is alone in its slot;
 *   - ships alternate AIS 1 and AIS 2, so each channel carries half of the messages;
 *   - seen from orbit, ships of different SOTDMA cells do not know each other: their slots are taken as independent
 *     and uniform over the frame. P(alone) = (1 - 1/S)^(M - 1), M messages per channel per frame, S slots;
 *   - not modelled: capture effect (the stronger message may win), propagation delays (they make overlaps worse),
 *     reuse of slots inside one cell (it makes collisions rarer), antenna pattern, link budget (assumed closed for all).
 *   - time in view of a ship under an overhead pass: period × 2λ / 360° (λ footprint half-angle), Earth rotation ignored.
 * Units: km, km², s, messages per frame (one frame = one minute).
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLAis = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const D2R = Math.PI / 180;
  const C = Object.freeze({
    FRAME_S: 60, SLOTS: 2250, CHANNELS: 2, BITRATE: 9600, FREQ_MHZ: Object.freeze([161.975, 162.025]),
    // nominal reporting intervals (s), ITU-R M.1371-6 tables 1 and 2
    REPORT_S: Object.freeze({ ancre: 180, a14: 10, a23: 6, bcs: 30 }),
  });
  const reportOf = r => (typeof r === 'number' ? r : C.REPORT_S[r] || C.REPORT_S.a14);

  /** Sourced constants as numbers (for lesson texts): { slots, frameS, bitrate, f1, f2, reportA, reportA23, reportAnchor, reportB }. */
  function frame() { return { slots: C.SLOTS, frameS: C.FRAME_S, bitrate: C.BITRATE, f1: C.FREQ_MHZ[0], f2: C.FREQ_MHZ[1], reportA: C.REPORT_S.a14, reportA23: C.REPORT_S.a23, reportAnchor: C.REPORT_S.ancre, reportB: C.REPORT_S.bcs }; }
  /** Slot length (ms): one frame divided by the number of slots. */
  function slotMs() { return C.FRAME_S * 1000 / C.SLOTS; }
  /** Bits that fit in one slot at the AIS bit rate. */
  function slotBits() { return C.BITRATE * slotMs() / 1000; }
  /** Area (km²) of the spherical cap seen from hKm above minEl: 2 π R² (1 − cos λ). */
  function footprintAreaKm2(hKm, minEl = 0) {
    const lam = P.footprintDeg(hKm, minEl) * D2R, R = P.C.R_EARTH;
    return 2 * Math.PI * R * R * (1 - Math.cos(lam));
  }
  /** Ships in view for a density given per 10 000 km² (hypothesis of the user). */
  function shipsInView(hKm, densityPer10k, minEl = 0) { return footprintAreaKm2(hKm, minEl) * densityPer10k / 1e4; }
  /** Messages sent per frame by `ships` ships (both channels). */
  function messagesPerFrame(ships, report) { return ships * C.FRAME_S / reportOf(report); }
  /** Offered load per slot and per channel: messages / (slots × channels). Above about 1, most messages collide. */
  function slotLoad(ships, report) { return messagesPerFrame(ships, report) / (C.SLOTS * C.CHANNELS); }
  /** Probability that one message is alone in its slot (no collision). */
  function pClear(ships, report) {
    const m = messagesPerFrame(ships, report) / C.CHANNELS;
    return Math.pow(1 - 1 / C.SLOTS, Math.max(0, m - 1));
  }
  /** Messages received without collision per frame (both channels). */
  function receivedPerFrame(ships, report) { return messagesPerFrame(ships, report) * pClear(ships, report); }
  /** Time (s) a ship stays in view under an overhead pass (Earth rotation ignored). */
  function visibleS(hKm, minEl = 0) { return P.period(hKm) * 2 * P.footprintDeg(hKm, minEl) / 360; }
  /** Probability that a given ship is heard at least once during windowS seconds. */
  function detectProb(ships, report, windowS) {
    const k = Math.max(0, windowS / reportOf(report));
    return 1 - Math.pow(1 - pClear(ships, report), k);
  }
  /** Number of ships that maximises the messages received per frame: M = −1 / ln(1 − 1/S) per channel. */
  function bestShips(report) {
    const m = -1 / Math.log(1 - 1 / C.SLOTS);
    return m * C.CHANNELS * reportOf(report) / C.FRAME_S;
  }
  /** One overhead pass: { ships, areaKm2, messages, load, pClear, received, visibleS, detect, detected }. */
  function pass(o) {
    const h = o.hKm, minEl = o.minEl || 0, r = reportOf(o.report);
    const ships = o.ships != null ? o.ships : shipsInView(h, o.density, minEl);
    const vis = visibleS(h, minEl), det = detectProb(ships, r, vis);
    return { hKm: h, report: r, ships, areaKm2: footprintAreaKm2(h, minEl), messages: messagesPerFrame(ships, r), load: slotLoad(ships, r), pClear: pClear(ships, r), received: receivedPerFrame(ships, r), visibleS: vis, detect: det, detected: ships * det };
  }
  /** Highest altitude (km, 1 km step) at which a ship is heard with probability >= target during an overhead pass. */
  function maxAltitudeFor(target, densityPer10k, report, minEl = 0, lo = 200, hi = 1200) {
    let best = null;
    for (let h = lo; h <= hi; h += 1) if (pass({ hKm: h, density: densityPer10k, report, minEl }).detect >= target) best = h;
    return best == null ? NaN : best;
  }
  /** Deterministic toy frame for drawings: k messages placed in n slots with a seeded generator (mulberry32).
   *  Returns an array of n counts (0, 1, 2…). Not a statistic: the numbers shown come from pClear. */
  function sampleSlots(k, n, seed = 1) {
    let a = seed >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const out = new Array(n).fill(0);
    for (let i = 0; i < k; i++) out[Math.floor(rnd() * n)] += 1;
    return out;
  }

  return { C, frame, slotMs, slotBits, footprintAreaKm2, shipsInView, messagesPerFrame, slotLoad, pClear, receivedPerFrame, visibleS, detectProb, bestShips, pass, maxAltitudeFor, sampleSlots };
});
