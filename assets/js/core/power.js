/* SenSpaceLab — power engine of the mission studio (window.GLPower). Pure, no DOM, no random numbers.
 * Classic <script> (needs GLPhysics, GLMission, GLEnergie loaded first) and CommonJS (tests/unit/power.test.js).
 *
 * What it computes, and on what it rests:
 *  - shadow per orbit as a function of the beta angle: physics.eclipseFraction (cylindrical Earth shadow);
 *  - generation: sum over the arrays of eta * A * S * max(0, n.s) (cells of mission.CELL, AZUR SPACE 3G30-Advanced,
 *    S = 1 361 W/m2, Kopp & Lean 2011); a tumbling satellite gets the Cauchy mean (projected area = surface / 4),
 *    exactly like mission.litCells;
 *  - battery sized for the eclipse: E = P * te / (DoD * eta) (Wertz, Everett, Puschell, "Space Mission Engineering:
 *    The New SMAD", 2011, power chapter) ; array sized for one orbit: P_sa = (Pe Te / Xe + Pd Td / Xd) / Td (same chapter);
 *  - battery timeline: same stepping as energie.simulate (which it reproduces exactly with unit efficiencies),
 *    plus charge / discharge efficiencies, load modes and a safe mode (FDIR rule chosen by the user).
 * Domain: circular orbit, cylindrical shadow (no penumbra), no albedo input on the arrays, no temperature effect on the
 * cells, no self-shadowing by wings or antennas. Every consumption, efficiency, depth of discharge and degradation
 * rate is an input of the mission file (hypothesis H), never a constant of this engine.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node
    ? factory(require('./physics.js'), require('./mission.js'), require('./energie.js'), function () { try { return require('./orbitgeo.js'); } catch (e) { return null; } })
    : factory(root.GLPhysics, root.GLMission, root.GLEnergie, function () { return root.GLOrbitGeo || null; });
  if (node) module.exports = api;
  else root.GLPower = api;
})(typeof self !== 'undefined' ? self : this, function (P, M, E, orbitGeo) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, TWO_PI = 2 * Math.PI;

  /* ---------------------------------------------------------- shadow */
  /** Shadow minutes per orbit at altitude hKm for beta angle betaDeg (cylindrical shadow). */
  function eclipseMinutes(hKm, betaDeg) { return P.eclipseFraction(hKm, betaDeg || 0) * P.period(hKm) / 60; }
  /** Beta angle (deg) above which a circular orbit at hKm never enters the shadow: asin(R / (R + h)). */
  function betaStarDeg(hKm) { return Math.asin(P.C.R_EARTH / (P.C.R_EARTH + hKm)) * R2D; }

  /* ---------------------------------------------------------- arrays */
  // Body faces of each CubeSat size (cells per face: one 8 x 8 cm cell per 10 x 10 cm square, as in mission.SIZES).
  // Body frame: +X is the largest face (it carries the wings when deployed), Z the long axis.
  const FACES = Object.freeze({
    '1U': { x: 1, y: 1, z: 1 },
    '3U': { x: 3, y: 3, z: 1 },
    '6U': { x: 6, y: 3, z: 2 },
  });
  /** Arrays of a standard CubeSat: six body faces, and two wings as large as the biggest face, facing +X. */
  function arraysFor(size, wings) {
    const f = FACES[size] || FACES['1U'];
    const out = [
      { id: '+X', kind: 'body', normal: [1, 0, 0], cells: f.x }, { id: '-X', kind: 'body', normal: [-1, 0, 0], cells: f.x },
      { id: '+Y', kind: 'body', normal: [0, 1, 0], cells: f.y }, { id: '-Y', kind: 'body', normal: [0, -1, 0], cells: f.y },
      { id: '+Z', kind: 'body', normal: [0, 0, 1], cells: f.z }, { id: '-Z', kind: 'body', normal: [0, 0, -1], cells: f.z },
    ];
    if (wings) {
      out.push({ id: 'aile-1', kind: 'wing', normal: [1, 0, 0], cells: f.x });
      out.push({ id: 'aile-2', kind: 'wing', normal: [1, 0, 0], cells: f.x });
    }
    return out;
  }

  /** Sun direction in the body frame for an attitude at orbital phase uRad (u = 0 under the Sun), or null when tumbling.
   * 'sun': +X kept on the Sun. 'nadir' and 'target' (approximated by nadir): +X to the zenith, +Y along track,
   * +Z along the orbit normal; the Sun is at beta above the orbit plane. */
  function sunVector(attitude, uRad, betaDeg) {
    if (attitude === 'sun') return [1, 0, 0];
    if (attitude === 'nadir' || attitude === 'target') {
      const b = (betaDeg || 0) * D2R;
      return [Math.cos(b) * Math.cos(uRad), -Math.cos(b) * Math.sin(uRad), Math.sin(b)];
    }
    return null;
  }

  /**
   * Electrical power (W) of the arrays in sunlight.
   * arrays: [{ normal: [x, y, z], cells, cellAreaM2?, efficiency? }]; attitude 'tumble' (or no sun vector): Cauchy mean;
   * sunVecBody: Sun direction in the body frame. opts: { solarWm2, degradationPerYear, years, lostFraction }.
   */
  function generationW(arrays, attitude, sunVecBody, opts) {
    const o = opts || {};
    const S = o.solarWm2 == null ? P.C.SOLAR_CONSTANT : o.solarWm2;
    let s = sunVecBody;
    if (s) { const n = Math.hypot(s[0], s[1], s[2]) || 1; s = [s[0] / n, s[1] / n, s[2] / n]; }
    let w = 0;
    for (const a of arrays || []) {
      const area = a.cellAreaM2 == null ? M.CELL.areaM2 : a.cellAreaM2;
      const eta = a.efficiency == null ? M.CELL.efficiency : a.efficiency;
      const full = (a.cells || 0) * area * eta * S;
      if (attitude === 'tumble' || !s) { w += full / 4; continue; }
      const nn = Math.hypot(a.normal[0], a.normal[1], a.normal[2]) || 1;
      const c = (a.normal[0] * s[0] + a.normal[1] * s[1] + a.normal[2] * s[2]) / nn;
      w += full * Math.max(0, c);
    }
    const ageing = Math.pow(1 - (o.degradationPerYear || 0), o.years || 0);
    return w * ageing * (1 - (o.lostFraction || 0));
  }

  /* ---------------------------------------------------------- reading a variant (flat object or studio variant) */
  function readVariant(v) {
    v = v || {};
    const pf = v.platform || {}, orbit = v.orbit || {};
    const size = v.size || pf.size || '1U';
    let wings = v.wings != null ? !!v.wings : null;
    let arrays = v.arrays || pf.arrays || null;
    if (arrays && !(arrays[0] && arrays[0].normal)) { // studio form [{ kind: 'body'|'wing' }]
      if (wings == null) wings = arrays.some(a => a.kind === 'wing');
      arrays = null;
    }
    if (wings == null) wings = false;
    const bat = Object.assign({}, v.battery || pf.battery || {});
    const fdir = (v.ops && v.ops.fdir) || v.fdir || null;
    return {
      hKm: v.hKm != null ? v.hKm : orbit.hKm,
      size, wings,
      attitude: v.attitude || pf.attitude || 'tumble',
      arrays: arrays || arraysFor(size, wings),
      panelW: v.panelW, cosineFactor: v.cosineFactor,
      loadW: v.loadW, loads: v.loads || pf.loads || null,
      battery: bat, fdir,
      genOpts: { degradationPerYear: v.degradationPerYear || pf.degradationPerYear || 0, years: v.years || 0, lostFraction: v.lostFraction || 0, solarWm2: v.solarWm2 },
    };
  }
  /** Generation (W) of a read variant at orbital phase u, when in sunlight. */
  function genAt(r, uRad, betaDeg) {
    if (r.panelW != null) return r.panelW * (r.cosineFactor == null ? 1 : r.cosineFactor);
    return generationW(r.arrays, r.attitude, sunVector(r.attitude, uRad, betaDeg), r.genOpts);
  }
  /** Load (W) of a read variant in a mode: sum of w * duty over the loads, or the constant loadW. */
  function loadFor(r, mode) {
    if (!r.loads) return r.loadW || 0;
    let w = 0;
    for (const l of r.loads) {
      const m = l.modes || {};
      const duty = m[mode] != null ? m[mode] : (m.nominal != null ? m.nominal : 1);
      w += (l.w || 0) * duty;
    }
    return w;
  }

  /**
   * Orbit-average generation. variant: { hKm, size, wings, attitude, arrays?, panelW?, cosineFactor? } or a studio
   * variant ({ orbit: { hKm }, platform: { size, attitude, arrays } }). Numerical mean over the orbit (steps samples).
   */
  function orbitAverageGeneration(variant, betaDeg, steps) {
    const r = readVariant(variant), n = steps || 720, b = betaDeg || 0;
    const T = P.period(r.hKm), f = P.eclipseFraction(r.hKm, b);
    if (r.panelW != null || r.attitude === 'tumble' || r.attitude === 'sun') { // constant in sunlight: exact mean
      const w = genAt(r, 0, b);
      return { periodS: T, eclipseFraction: f, eclipseMin: f * T / 60, sunlitAvgW: w, orbitAvgW: w * (1 - f), producedWh: w * (1 - f) * T / 3600 };
    }
    let sum = 0, sunSum = 0, sunN = 0;
    for (let i = 0; i < n; i++) {
      const p = (i + 0.5) / n;
      if (E.inShadow(p, f)) continue;
      const w = genAt(r, p * TWO_PI, b);
      sum += w; sunSum += w; sunN++;
    }
    const orbitAvgW = sum / n;
    return { periodS: T, eclipseFraction: f, eclipseMin: f * T / 60, sunlitAvgW: sunN ? sunSum / sunN : 0, orbitAvgW, producedWh: orbitAvgW * T / 3600 };
  }

  /* ---------------------------------------------------------- sizing (SMAD) */
  /** Battery capacity (Wh) needed to carry loadW through an eclipse of eclipseMin minutes: P * te / (DoD * eta). */
  function batteryForEclipse(loadW, eclipseMin, dodMax, etaDis) {
    return loadW * eclipseMin / 60 / (dodMax * (etaDis == null ? 1 : etaDis));
  }
  /** Array power (W, in sunlight) needed over one orbit: (Pe Te / Xe + Pd Td / Xd) / Td.
   * Pe, Pd: loads in eclipse and daylight (W); Te, Td: durations (any same unit); Xe, Xd: path efficiencies (inputs). */
  function arrayForOrbit(Pe, Te, Pd, Td, Xe, Xd) { return (Pe * Te / Xe + Pd * Td / Xd) / Td; }

  /* ---------------------------------------------------------- orbit budget and margin */
  /**
   * Energy budget over one orbit. opts: { betaDeg = 0, mode = 'nominal', dodMax?, etaDis? }.
   * Returns produced and consumed Wh per orbit, ratio, margin in %, shadow, energy drawn in shadow, and the battery
   * needed for the eclipse when dodMax is given.
   */
  function budget(variant, opts) {
    const o = opts || {}, r = readVariant(variant), b = o.betaDeg || 0;
    const g = orbitAverageGeneration(variant, b);
    const loadW = loadFor(r, o.mode || 'nominal');
    const consumedWh = loadW * g.periodS / 3600;
    const ratio = consumedWh > 0 ? g.producedWh / consumedWh : Infinity;
    const eclipseDrawWh = loadW * g.eclipseMin / 60;
    const bat = r.battery || {};
    const dod = o.dodMax != null ? o.dodMax : bat.dodMax;
    const etaDis = o.etaDis != null ? o.etaDis : (bat.etaDis == null ? 1 : bat.etaDis);
    return {
      betaDeg: b, periodMin: g.periodS / 60, eclipseMin: g.eclipseMin, eclipseFraction: g.eclipseFraction,
      sunlitAvgW: g.sunlitAvgW, orbitAvgW: g.orbitAvgW, loadW,
      producedWh: g.producedWh, consumedWh, netWh: g.producedWh - consumedWh, ratio, marginPct: (ratio - 1) * 100,
      eclipseDrawWh,
      batteryNeededWh: dod ? batteryForEclipse(loadW, g.eclipseMin, dod, etaDis) : null,
      dodPerEclipse: bat.capacityWh ? eclipseDrawWh / etaDis / bat.capacityWh : null,
    };
  }

  /* ---------------------------------------------------------- battery timeline */
  /**
   * Battery timeline over one or more orbits, same stepping as energie.simulate.
   * variant: see readVariant; battery { capacityWh, soc0, etaCh, etaDis, dodMax }; loads [{ w, modes: { nominal, safe, … } }]
   * or loadW; fdir { safeSocPct, recoverSocPct } (rule: below safe -> 'safe', back to 'nominal' above recover).
   * opts: { betaDeg = 0, days, durationS = 86400, dtS = 20, soc0, modeAt(t) -> mode name (optional) }.
   */
  function simulateOrbit(variant, opts) {
    const o = opts || {}, r = readVariant(variant), b = o.betaDeg || 0;
    const h = r.hKm, T = P.period(h), f = P.eclipseFraction(h, b);
    const dur = o.durationS || (o.days ? o.days * 86400 : 86400), dt = o.dtS || o.dt || 20;
    const bat = r.battery, cap = bat.capacityWh || E.CAPACITY_WH;
    const etaCh = bat.etaCh == null ? 1 : bat.etaCh, etaDis = bat.etaDis == null ? 1 : bat.etaDis;
    const soc0 = o.soc0 != null ? o.soc0 : (bat.soc0 != null ? bat.soc0 : E.SOC0);
    let e = soc0 * cap, minSoc = e / cap, tEmpty = null, clippedWh = 0, inWh = 0, outWh = 0, eclipses = 0;
    let mode = 'nominal', prevSun = !E.inShadow(0, f);
    const events = [];
    const samples = [{ t: 0, sun: prevSun, soc: e / cap, genW: 0, loadW: loadFor(r, mode), mode }];
    for (let t = dt; t <= dur + 1e-9; t += dt) {
      const p = (t - dt / 2) / T;
      const sun = !E.inShadow(p, f);
      if (!sun && prevSun) eclipses++;
      prevSun = sun;
      if (mode !== 'safe' && o.modeAt) mode = o.modeAt(t) || 'nominal';
      const g = sun ? genAt(r, (p % 1) * TWO_PI, b) : 0;
      const l = loadFor(r, mode);
      const net = g - l;
      const de = (net >= 0 ? net * etaCh : net / etaDis) * dt / 3600;
      if (de >= 0) inWh += de; else outWh -= de;
      e += de;
      if (e <= 0 && tEmpty === null) tEmpty = t;
      if (e > cap) clippedWh += e - cap;
      e = Math.min(cap, Math.max(0, e));
      const soc = e / cap; if (soc < minSoc) minSoc = soc;
      if (r.fdir) {
        if (mode !== 'safe' && soc * 100 < r.fdir.safeSocPct) { mode = 'safe'; events.push({ t, type: 'safe', soc }); }
        else if (mode === 'safe' && soc * 100 >= r.fdir.recoverSocPct) { mode = 'nominal'; events.push({ t, type: 'recover', soc }); }
      }
      samples.push({ t, sun, soc, genW: g, loadW: l, mode });
    }
    const orbit = budget(variant, { betaDeg: b });
    return { T, f, eclipseS: f * T, samples, minSoc, endSoc: e / cap, maxDod: soc0 - minSoc, tEmpty, clippedWh, chargedWh: inWh, drawnWh: outWh, eclipses, events, orbit };
  }

  /* ---------------------------------------------------------- the year */
  /** Normalise a beta series: [number] or [{ day, betaDeg }] -> [{ day, betaDeg }]. */
  function seriesOf(s) { return (s || []).map((x, i) => typeof x === 'number' ? { day: i, betaDeg: x } : { day: x.day == null ? i : x.day, betaDeg: x.betaDeg }); }
  /**
   * Worst case of the year: day of smallest |beta| (longest shadow), then the battery timeline on that day.
   * The beta series comes from GLOrbitGeo.betaSeries(orbit, t0, 365) when that engine is loaded, or from
   * opts.betaSeries; otherwise beta = 0 is assumed (the worst case possible) and said in `source`.
   */
  function worstCaseYear(variant, t0, opts) {
    const o = opts || {}, r = readVariant(variant);
    let series = o.betaSeries ? seriesOf(o.betaSeries) : null, source = series ? 'opts' : null;
    const G = orbitGeo();
    if (!series && G && typeof G.betaSeries === 'function') {
      try { series = seriesOf(G.betaSeries(variant.orbit || variant, t0, 365)); source = 'GLOrbitGeo.betaSeries'; } catch (e) { series = null; }
    }
    if (!series || !series.length) { series = [{ day: 0, betaDeg: 0 }]; source = 'beta-zero'; }
    let worst = series[0];
    for (const x of series) if (Math.abs(x.betaDeg) < Math.abs(worst.betaDeg)) worst = x;
    const run = simulateOrbit(variant, Object.assign({}, o.sim, { betaDeg: worst.betaDeg }));
    return { day: worst.day, betaDeg: worst.betaDeg, eclipseMin: eclipseMinutes(r.hKm, worst.betaDeg), source, run };
  }
  /** Eclipses per year (one battery discharge per shadow): revolutions of the days that have a shadow.
   * betaSeries: 365 daily values; without it, beta = 0 all year (every orbit has a shadow). */
  function cyclesPerYear(hKm, betaSeries) {
    const rpd = P.revsPerDay(hKm);
    if (!betaSeries || !betaSeries.length) return rpd * 365.25;
    const s = seriesOf(betaSeries);
    let n = 0;
    for (const x of s) if (P.eclipseFraction(hKm, x.betaDeg) > 0) n += rpd;
    return n * 365.25 / s.length;
  }

  return {
    FACES, eclipseMinutes, betaStarDeg, arraysFor, sunVector, generationW, orbitAverageGeneration,
    batteryForEclipse, arrayForOrbit, budget, simulateOrbit, worstCaseYear, cyclesPerYear, loadFor: (v, mode) => loadFor(readVariant(v), mode),
  };
});
