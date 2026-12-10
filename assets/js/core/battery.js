/* SenSpaceLab — sizing the battery of a small satellite, and reading the real battery voltages of GaindéSat-1A
 * (pure, testable). Lesson D7 « Dimensionner la batterie » (lot cours-d1). No DOM.
 * UMD: window.GLBattery in the browser (needs GLPhysics first), module.exports in Node.
 *
 * Model (same as GLPower.batteryForEclipse, Wertz, Everett, Puschell, « Space Mission Engineering: The New SMAD », 2011,
 * power chapter): the battery alone carries the load through the eclipse, C = P te / (DoD η_dis).
 * Circular orbit, cylindrical shadow (GLPhysics.eclipseFraction), one charge and one discharge per orbit that has a shadow.
 * The depth of discharge (DoD) and the efficiencies are inputs (hypotheses H): the admissible DoD comes from the cell
 * maker's data sheet and from the number of cycles wanted, this engine never fixes it.
 *
 *   eclipseMinutes(hKm, betaDeg)                     minutes of shadow per orbit
 *   eclipseDrawWh(hKm, loadW, betaDeg)               energy taken from the battery during one shadow (Wh)
 *   capacityWh(hKm, loadW, dod, etaDis, betaDeg)     capacity needed so that one shadow uses only dod of it
 *   depthPerEclipse(hKm, loadW, capWh, etaDis, betaDeg)  fraction of the capacity used by one shadow
 *   loadFromDuty(platformW, payloadW, dutyPct)       platform + payload × duty cycle (W)
 *   cyclesPerYear(hKm), cyclesOver(hKm, months)      one cycle per orbit (β = 0 all year: every orbit has a shadow)
 *   orbits({ hKm, loadW, panelW, capWh, n, cosine, etaCh, etaDis, betaDeg, soc0, dtS })
 *       -> { samples: [{ t, sun, soc }], minSoc, endSoc, depth }   state of charge, orbit after orbit
 *   GL_BEACONS rows: [time ISO, sunlit 1/0, battery V, charge current mA, altitude km] (SatNOGS, via SunuGround)
 *   beaconStat(rows, stat, sunlit)                   'min' | 'max' | 'mean' | 'count' of the voltage (sunlit: 1, 0 or null = all)
 *   beaconAt(rows, stat, sunlit)                     the row of that minimum or maximum
 *
 * Units: km, W, Wh, minutes, V.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./physics.js') : root.GLPhysics);
  if (node) module.exports = api; else root.GLBattery = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  function eclipseMinutes(hKm, betaDeg = 0) { return P.eclipseFraction(hKm, betaDeg) * P.period(hKm) / 60; }
  function eclipseDrawWh(hKm, loadW, betaDeg = 0) { return loadW * eclipseMinutes(hKm, betaDeg) / 60; }
  function capacityWh(hKm, loadW, dod, etaDis = 1, betaDeg = 0) { return eclipseDrawWh(hKm, loadW, betaDeg) / (dod * etaDis); }
  function depthPerEclipse(hKm, loadW, capWh, etaDis = 1, betaDeg = 0) { return eclipseDrawWh(hKm, loadW, betaDeg) / etaDis / capWh; }
  /** Average load (W): platform plus a payload of payloadW switched on dutyPct % of the time (as GLMission.evaluate, radio aside). */
  function loadFromDuty(platformW, payloadW, dutyPct) { return platformW + payloadW * dutyPct / 100; }
  function cyclesPerYear(hKm) { return P.revsPerDay(hKm) * 365.25; }
  function cyclesOver(hKm, months) { return P.revsPerDay(hKm) * months * 365.25 / 12; }

  /** State of charge orbit after orbit. Starts full at the exit of the shadow (the sunlit arc comes first). */
  function orbits(o) {
    const h = o.hKm, T = P.period(h), f = P.eclipseFraction(h, o.betaDeg || 0);
    const n = o.n || 3, dt = o.dtS || 20, cap = o.capWh, cos = o.cosine == null ? 0.64 : o.cosine;
    const etaCh = o.etaCh == null ? 1 : o.etaCh, etaDis = o.etaDis == null ? 1 : o.etaDis;
    let e = (o.soc0 == null ? 1 : o.soc0) * cap, minSoc = e / cap, depth = 0, entry = null, wasSun = true;
    const samples = [{ t: 0, sun: true, soc: e / cap }];
    for (let t = dt; t <= n * T + 1e-9; t += dt) {
      const ph = ((t - dt / 2) / T) % 1, sun = ph < 1 - f;
      const net = (sun ? o.panelW * cos : 0) - o.loadW;
      if (!sun && wasSun) entry = e;                 // energy stored when the shadow begins
      e += (net >= 0 ? net * etaCh : net / etaDis) * dt / 3600;
      e = Math.min(cap, Math.max(0, e));
      if (!sun && entry != null) depth = Math.max(depth, (entry - e) / cap);
      wasSun = sun;
      const soc = e / cap; if (soc < minSoc) minSoc = soc;
      samples.push({ t, sun, soc });
    }
    return { periodS: T, eclipseFraction: f, samples, minSoc, endSoc: e / cap, depth };
  }

  const pickRows = (rows, sunlit) => (rows || []).filter(r => sunlit == null || r[1] === sunlit);
  function beaconStat(rows, stat, sunlit = null) {
    const v = pickRows(rows, sunlit).map(r => r[2]);
    if (stat === 'count') return v.length;
    if (!v.length) return NaN;
    if (stat === 'min') return Math.min(...v);
    if (stat === 'max') return Math.max(...v);
    return v.reduce((s, x) => s + x, 0) / v.length;
  }
  function beaconAt(rows, stat, sunlit = null) {
    const r = pickRows(rows, sunlit);
    if (!r.length) return null;
    return r.reduce((a, b) => (stat === 'max' ? (b[2] > a[2] ? b : a) : (b[2] < a[2] ? b : a)));
  }
  /** Time (ms since 1970) of the lowest (or highest) voltage, for a calc that wants a date. */
  function beaconTime(rows, stat, sunlit = null) { const r = beaconAt(rows, stat, sunlit); return r ? Date.parse(r[0]) : NaN; }

  return { eclipseMinutes, eclipseDrawWh, capacityWh, depthPerEclipse, loadFromDuty, cyclesPerYear, cyclesOver, orbits, beaconStat, beaconAt, beaconTime };
});
