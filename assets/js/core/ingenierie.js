/* SenSpaceLab — engineering helpers of the engineer lessons E1 to E5 (window.GLIng). Pure, no DOM, no random numbers.
 * Classic <script> (needs window.GLPhysics and window.GLMission loaded first) and CommonJS (tests/unit/cours-e1.test.js).
 *
 * No new physics: every orbit, pass and link number comes from GLMission (simulatePasses, linkMinElevation, evaluate)
 * and GLPhysics. This file only combines them:
 *   E1  marginRel, verdict, designMetrics       requirement -> metric -> relative margin -> verdict (same rule as GLReq)
 *   E2  tleSummary, beaconSummary, daysBetween   reading the public data of GaindéSat-1A (GL_TLES, GL_BEACONS)
 *   E3  stationsCapacity, capacityCurve           download capacity of a set of ground stations, diminishing returns
 *   E4  constellationContacts, revisitTable,      waits between contacts of N satellites in one plane or in several
 *       satellitesFor                             planes (Walker « star » pattern: planes spread over 180° of node)
 *   E5  sensorBytesPerDay, storeForward          store and forward: ground sensors -> satellite memory -> station
 *
 * Hypotheses (written on the lesson screens): circular orbit, spherical Earth, J2 only (GLMission); an object is seen
 * above 10° of elevation (GLMission.MIN_EL_OBSTACLES), a station downloads only above the elevation where its link
 * closes with margin (GLMission.linkMinElevation, link hypotheses of physics.LINK); all the download time is useful
 * (no protocol overhead, no retransmission); in store and forward the sensors' uplink is not limited.
 * Units: km, h, bytes; Mo = 10^6 bytes, as GLReq (dataDownPerDayMB).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const P = node ? require('./physics.js') : root.GLPhysics;
  const M = node ? require('./mission.js') : root.GLMission;
  const api = factory(P, M);
  if (node) module.exports = api;
  else root.GLIng = api;
})(typeof self !== 'undefined' ? self : this, function (P, M) {
  'use strict';
  const D2R = Math.PI / 180;
  const LIMIT_PCT = 10;            // same « limite » threshold as GLReq.LIMIT_PCT (a choice of the site, shown as such)

  /* ================================================================== E1: requirements and margins */
  /** Signed relative margin of a value against a requirement threshold. better 'high' (value >= target wanted) or
   * 'low' (value <= target wanted). Positive = requirement met. Same definition as GLReq.check. */
  function marginRel(value, target, better = 'high') {
    const den = Math.abs(target) || 1;
    return (better === 'low' ? target - value : value - target) / den;
  }
  /** The « limite » threshold in % (for the lesson texts). */
  function limitPct() { return LIMIT_PCT; }
  /** 'ok' (met with at least limitPct % of margin), 'warn' (met, thinner margin), 'ko' (not met). */
  function verdict(value, target, better = 'high', limitPct = LIMIT_PCT) {
    const m = marginRel(value, target, better);
    return m < 0 ? 'ko' : m * 100 >= limitPct ? 'ok' : 'warn';
  }

  const cache = new Map();
  function memo(key, fn) {
    if (cache.has(key)) return cache.get(key);
    const v = fn();
    cache.set(key, v);
    if (cache.size > 200) cache.delete(cache.keys().next().value);
    return v;
  }
  function merge(base, over) {
    const out = JSON.parse(JSON.stringify(base));
    for (const k in over || {}) {
      const v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = Object.assign(out[k], v);
      else out[k] = v;
    }
    return out;
  }
  /**
   * The Atelier's own evaluation (GLMission.evaluate) of a design, reduced to the metrics the lessons read.
   * over: fields to change (deep merge, e.g. { radio: { rb: 4800 } }); preset: id of GLMission.PRESETS (else defaults()).
   * Returns { passesPerDay, minutesPerDay, maxGapH, downMBPerDay, needMBPerDay, dataRatio, energyRatio, linkMinElDeg, checks }.
   */
  function designMetrics(over = {}, preset = null, days = 4) {
    return memo('dm' + JSON.stringify([over, preset, days]), () => {
      const base = preset ? M.fromPreset(preset) : M.defaults();
      if (!base) throw new Error('designMetrics: unknown preset ' + preset);
      const d = merge(base, over);
      const e = M.evaluate(d, undefined, { days });
      const mins = e.perStation.map(s => s.minLink).filter(x => x != null);
      return {
        passesPerDay: e.link.passesPerDay, minutesPerDay: e.link.minutesPerDay, maxGapH: e.link.maxGapH,
        downMBPerDay: e.downBytes / 1e6, needMBPerDay: e.needBytes / 1e6, dataRatio: e.needBytes > 0 ? e.downBytes / e.needBytes : Infinity,
        energyRatio: e.energy.consumedWh > 0 ? e.energy.producedWh / e.energy.consumedWh : Infinity,
        linkMinElDeg: mins.length ? Math.min(...mins) : null,
        checks: e.checks.map(c => ({ id: c.id, status: c.status })),
      };
    });
  }

  /* ================================================================== E2: public data of GaindéSat-1A */
  /** Whole days between two ISO dates (UTC). */
  function daysBetween(a, b) { return (Date.parse(b) - Date.parse(a)) / 86400000; }
  /** Reading of the published TLEs ([{ epoch, l2, alt }], window.GL_TLES): first and last mean altitude (from the
   * mean motion, as GLDecay), span in days, and revolutions counted by the TLE counter (columns 64-68 of line 2,
   * modulo 100 000). */
  function tleSummary(tles) {
    const pts = tles.map(x => ({ t: Date.parse(x.epoch), n: +x.l2.slice(52, 63), rev: +x.l2.slice(63, 68) }))
      .filter(p => isFinite(p.t) && p.n > 0).sort((a, b) => a.t - b.t);
    if (!pts.length) throw new Error('tleSummary: no TLE');
    const alt = n => Math.cbrt(P.C.MU_EARTH / Math.pow(n * 2 * Math.PI / 86400, 2)) - P.C.R_EARTH;
    const first = pts[0], last = pts[pts.length - 1];
    let revs = last.rev - first.rev; if (revs < 0) revs += 100000;
    return { count: pts.length, firstAlt: alt(first.n), lastAlt: alt(last.n), days: (last.t - first.t) / 86400000, revs,
      firstEpoch: first.t, lastEpoch: last.t, firstRev: first.rev, lastRev: last.rev, firstRevsPerDay: first.n, lastRevsPerDay: last.n };
  }
  /** Reading of the published battery beacons ([[time, sunlit, volts, mA, altKm]], window.GL_BEACONS). */
  function beaconSummary(b) {
    const v = b.map(x => x[2]).filter(x => isFinite(x));
    if (!v.length) throw new Error('beaconSummary: no measure');
    const t = b.map(x => Date.parse(x[0])).filter(isFinite);
    return { count: b.length, vMin: Math.min(...v), vMax: Math.max(...v), vMean: v.reduce((s, x) => s + x, 0) / v.length,
      first: Math.min(...t), last: Math.max(...t), days: (Math.max(...t) - Math.min(...t)) / 86400000 };
  }

  /* ================================================================== E3: ground segment */
  const asList = s => (Array.isArray(s) ? s.slice() : String(s).split('|')).filter(id => M.PLACES[id]);
  /** Download capacity of a set of stations (ids of GLMission.PLACES, array or 'a|b'), for a design (defaults or preset)
   * with optional changes: o = { preset, hKm, rb, ant, env, days }. Same evaluation as the Atelier. */
  function stationsCapacity(stations, o = {}) {
    const over = { ground: { stations: asList(stations) } };
    if (o.ant) over.ground.ant = o.ant;
    if (o.env) over.ground.env = o.env;
    if (o.rb) over.radio = { rb: o.rb };
    if (o.hKm) over.orbit = { hKm: o.hKm };
    return designMetrics(over, o.preset || null, o.days || 4);
  }
  /** Capacity when the stations of `order` are added one by one: [{ n, ids, downMBPerDay, minutesPerDay, maxGapH, gainMB }]. */
  function capacityCurve(order, o = {}) {
    const ids = asList(order), out = [];
    for (let k = 1; k <= ids.length; k++) {
      const m = stationsCapacity(ids.slice(0, k), o);
      out.push({ n: k, ids: ids.slice(0, k), downMBPerDay: m.downMBPerDay, minutesPerDay: m.minutesPerDay, maxGapH: m.maxGapH,
        gainMB: m.downMBPerDay - (out.length ? out[out.length - 1].downMBPerDay : 0) });
    }
    return out;
  }
  /** Ratio of the capacity of `many` stations to the capacity of `few` stations (the lesson's « rendement décroissant »). */
  function capacityRatio(many, few, o = {}) { return stationsCapacity(many, o).downMBPerDay / stationsCapacity(few, o).downMBPerDay; }

  /* ================================================================== E4: constellations and revisit */
  function placeOf(t) { return typeof t === 'string' ? M.place(t) : t; }
  /**
   * Contacts of a constellation with targets: `planes` orbital planes whose ascending nodes are dRaanDeg apart
   * (default 180 / planes: Walker « star » pattern of near-polar orbits, a plane and the one 180° away are almost the
   * same circle), `perPlane` satellites evenly spaced in each plane, adjacent planes shifted by half a slot.
   * incDeg null = sun-synchronous. Overlapping contacts are merged. Returns { maxGapH, meanGapH, contactsPerDay,
   * minutesPerDay, contacts, n }.
   */
  function constellationContacts({ hKm = 500, incDeg = null, planes = 1, perPlane = 1, dRaanDeg, targets = ['dakar'], minEl = M.MIN_EL_OBSTACLES, days = 4, stepS = 30 } = {}) {
    const key = 'cc' + JSON.stringify([hKm, incDeg, planes, perPlane, dRaanDeg, targets, minEl, days, stepS]);
    return memo(key, () => {
      const list = [].concat(targets).map(placeOf).filter(Boolean);
      if (!list.length) throw new Error('constellationContacts: no known target');
      const inc = incDeg == null ? M.ssoInclination(hKm) : incDeg;
      const dR = dRaanDeg == null ? 180 / planes : dRaanDeg;
      const st = list.map(t => ({ lat: t.lat, lon: t.lon, minEl }));
      let all = [];
      for (let p = 0; p < planes; p++) for (let s = 0; s < perPlane; s++) {
        const u0 = 2 * Math.PI * (s + (p % 2) * 0.5) / perPlane;
        all = all.concat(M.simulatePasses({ hKm, incDeg: inc, stations: st, days, stepS, raan0: dR * p * D2R, u0 }).passes);
      }
      all.sort((a, b) => a.start - b.start);
      const m = [];
      for (const c of all) { const last = m[m.length - 1]; if (last && c.start <= last.end) last.end = Math.max(last.end, c.end); else m.push({ start: c.start, end: c.end }); }
      const total = days * 86400, gaps = [];
      for (let i = 1; i < m.length; i++) gaps.push(m[i].start - m[i - 1].end);
      const maxGap = gaps.length ? Math.max(...gaps) : total;
      const meanGap = gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : total;
      return { n: planes * perPlane, maxGapH: maxGap / 3600, meanGapH: meanGap / 3600, contactsPerDay: m.length / days,
        minutesPerDay: m.reduce((s, c) => s + c.end - c.start, 0) / 60 / days, contacts: m, incDeg: inc };
    });
  }
  /** layout 'plane': N satellites in one plane ; 'planes': N planes of one satellite each. */
  function layoutOf(N, layout) { return layout === 'plane' ? { planes: 1, perPlane: N } : { planes: N, perPlane: 1 }; }
  function walker(N, layout = 'planes', o = {}) { return constellationContacts(Object.assign({}, o, layoutOf(N, layout))); }
  /** Longest wait (h) for N satellites: shortcut for the lesson's calc. */
  function maxGapH(N, layout = 'planes', o = {}) { return walker(N, layout, o).maxGapH; }
  function meanGapH(N, layout = 'planes', o = {}) { return walker(N, layout, o).meanGapH; }
  /** The naive estimate « revisit of one satellite divided by N » (mean wait of one satellite / N). */
  function naiveGapH(N, o = {}) { return walker(1, 'planes', o).meanGapH / N; }
  /** One row per N from 1 to Nmax: { N, maxGapH, meanGapH, naiveH }. */
  function revisitTable(Nmax = 8, layout = 'planes', o = {}) {
    const out = [];
    for (let N = 1; N <= Nmax; N++) { const r = walker(N, layout, o); out.push({ N, maxGapH: r.maxGapH, meanGapH: r.meanGapH, naiveH: naiveGapH(N, o) }); }
    return out;
  }
  /** Smallest N (1..Nmax) whose longest wait is at most wantedH; NaN when none reaches it. */
  function satellitesFor(wantedH, layout = 'planes', o = {}, Nmax = 16) {
    for (let N = 1; N <= Nmax; N++) if (walker(N, layout, o).maxGapH <= wantedH) return N;
    return NaN;
  }

  /* ================================================================== E5: store and forward */
  /** Bytes produced per day by `sensors` sensors sending one message of bytesPerMsg every periodH hours. */
  function sensorBytesPerDay(sensors, bytesPerMsg, periodH) { return sensors * bytesPerMsg * 24 / periodH; }
  /**
   * Store and forward, stepped every stepS seconds over `days` days. The sensors (one place, `sensor`) produce a batch
   * every periodH hours; while the satellite is seen from the sensors (above minEl) everything waiting on the ground goes
   * on board; while a station sees it above the elevation where its downlink closes, the memory is emptied at rb bit/s,
   * first in, first out. Batches produced during the last day are not counted (they may still be waiting).
   * o = { hKm, sensor, stations, sensors, bytesPerMsg, periodH, rb, ant, env, days, stepS, minEl }.
   * Returns { producedBytesPerDay, deliveredRatio, meanLatencyH, maxLatencyH, maxOnboardBytes, collectsPerDay,
   * downContactsPerDay, downCapacityBytesPerDay, trace: { t[], onboard[] } (every 10 min), batches: [{ gen, coll, done }] }.
   */
  function storeForward(o = {}) {
    const c = Object.assign({ hKm: 500, sensor: 'podor', stations: ['dakar'], sensors: 50, bytesPerMsg: 32, periodH: 1, rb: 2400, ant: 'yagi', env: 'quiet', days: 4, stepS: 20, minEl: M.MIN_EL_OBSTACLES }, o);
    return memo('sf' + JSON.stringify(c), () => {
      const inc = M.ssoInclination(c.hKm), sp = placeOf(c.sensor);
      if (!sp) throw new Error('storeForward: unknown sensor place');
      const ids = asList(c.stations);
      const radio = { rb: c.rb, eirpW: M.defaults().radio.eirpW };
      const down = ids.map(id => M.PLACES[id]).map(s => { const e = M.linkMinElevation(c.hKm, radio, c.ant, s.sea ? 'quiet' : c.env); return e == null ? null : { lat: s.lat, lon: s.lon, minEl: Math.max(e, M.MIN_EL_OBSTACLES) }; }).filter(Boolean);
      const col = M.simulatePasses({ hKm: c.hKm, incDeg: inc, stations: [{ lat: sp.lat, lon: sp.lon, minEl: c.minEl }], days: c.days, stepS: c.stepS }).passes;
      const dl = down.length ? M.simulatePasses({ hKm: c.hKm, incDeg: inc, stations: down, days: c.days, stepS: c.stepS }).passes : [];
      const inP = (ps, t) => ps.some(p => t >= p.start && t < p.end);
      const total = c.days * 86400, period = c.periodH * 3600, batchBytes = c.sensors * c.bytesPerMsg, perStep = c.rb * c.stepS / 8;
      const lastGen = total - 86400;
      const batches = [], ground = [], board = [];
      let onboard = 0, maxOnboard = 0, nextGen = 0;
      const trace = { t: [], onboard: [] };
      for (let t = 0; t <= total; t += c.stepS) {
        while (nextGen <= t && nextGen <= lastGen) { const b = { gen: nextGen, coll: null, done: null, left: batchBytes }; batches.push(b); ground.push(b); nextGen += period; }
        if (ground.length && inP(col, t)) { for (const b of ground) { b.coll = t; board.push(b); onboard += b.left; } ground.length = 0; }
        maxOnboard = Math.max(maxOnboard, onboard);
        if (board.length && inP(dl, t)) {
          let cap = perStep;
          while (cap > 0 && board.length) {
            const b = board[0], x = Math.min(cap, b.left);
            b.left -= x; cap -= x; onboard -= x;
            if (b.left <= 1e-9) { b.done = t + c.stepS; board.shift(); }
          }
        }
        if (t % 600 === 0) { trace.t.push(t); trace.onboard.push(onboard); }
      }
      const done = batches.filter(b => b.done != null), lat = done.map(b => (b.done - b.gen) / 3600);
      const dlSecs = dl.reduce((s, p) => s + p.end - p.start, 0);
      return {
        producedBytesPerDay: sensorBytesPerDay(c.sensors, c.bytesPerMsg, c.periodH),
        deliveredRatio: batches.length ? done.length / batches.length : 0,
        meanLatencyH: lat.length ? lat.reduce((s, x) => s + x, 0) / lat.length : NaN,
        maxLatencyH: lat.length ? Math.max(...lat) : NaN,
        maxOnboardBytes: maxOnboard, collectsPerDay: col.length / c.days, downContactsPerDay: dl.length / c.days,
        downCapacityBytesPerDay: dlSecs * c.rb / 8 / c.days,
        collects: col, downs: dl, trace, batches: batches.map(b => ({ gen: b.gen, coll: b.coll, done: b.done })), days: c.days,
      };
    });
  }
  /** Shortcuts for the lessons' calc (one number each). */
  function sfLatencyH(o) { return storeForward(o).meanLatencyH; }
  function sfMaxLatencyH(o) { return storeForward(o).maxLatencyH; }
  function sfOnboardKB(o) { return storeForward(o).maxOnboardBytes / 1e3; }

  return {
    LIMIT_PCT, limitPct, marginRel, verdict, designMetrics,
    daysBetween, tleSummary, beaconSummary,
    stationsCapacity, capacityCurve, capacityRatio,
    constellationContacts, walker, maxGapH, meanGapH, naiveGapH, revisitTable, satellitesFor,
    sensorBytesPerDay, storeForward, sfLatencyH, sfMaxLatencyH, sfOnboardKB,
  };
});
