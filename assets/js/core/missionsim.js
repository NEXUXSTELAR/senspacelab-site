/* SenSpaceLab v7 — time simulation of a mission, "Vol" and "Vie" scales (GLMissionSim, lot B). Pure: no DOM, no unseeded randomness.
 * Classic <script> (window.GLMissionSim; needs GLPhysics, GLMission, GLOrbitGeo, GLLifetime; uses GLPower and GLLink
 * when they are loaded) and CommonJS (tests/unit/missionsim.test.js).
 *
 * Vol (flight) scale, fixed step (10 s by default), 1 to 14 days:
 *  - position: circular orbit + J2 drift of the node over a rotating Earth at a real date (GLOrbitGeo.stateAt);
 *  - light: cylindrical Earth shadow with the apparent Sun of the date (GLOrbitGeo.sun, sunlit); beta of the day;
 *  - contacts: elevation of each station above max(link threshold, station minimum), the link threshold coming from
 *    GLLink.minElevation (or GLMission.linkMinElevation, same physics.linkBudget chain) ;
 *  - energy: sunlit generation of the arrays averaged over attitude (GLPower.orbitAverageGeneration(...).sunlitAvgW, or
 *    GLMission.panelPeakW), loads by mode, battery with charge / discharge efficiencies, clamped to [0, capacity];
 *  - data: payload production (GLMission.payloadBytesPerDay) into the on-board memory, downlink at the bit rate during
 *    usable contacts, overflow lost and counted;
 *  - modes (FDIR rule of the mission file): deploy -> nominal <-> eclipse -> safe (state of charge under the safe
 *    threshold: payload and downlink off) -> back to nominal above the recovery threshold;
 *  - 8 injectable faults (R5 §6.4), at a given hour or drawn with the seed; station availability drawn with the seed.
 *  - v7 integration: constellation (orbit.nSat + orbit.walker { planes, perPlane, dRaanDeg } of a v2 variant, or
 *    opts.nSat / opts.walker): every satellite is propagated and its contacts enter contactsLog (field sat) and the
 *    waits of summary(); energy, data, modes, faults and the event log stay those of satellite 1 (sat 0);
 *  - temperature: one isothermal node (GLThermal.heatIn, R5 §9.3 hypotheses listed in assumptions) when GLThermal is
 *    loaded, state.tempC and channel temp; null otherwise;
 *  - summary(): safeModeH counts the safe mode only, deployH the deployment (availabilityPct excludes both);
 *  - sun-synchronous orbit without ltanH: local time of the ascending node GLOrbitGeo.DEFAULT_SSO_LTAN_H (10.5 h, H).
 * Determinism: the only random source is mulberry32(seed): same file + same seed = same log.
 * Vie (life) scale, one step a day until re-entry: GLLifetime.decay + beta of the day + contacts recomputed every 10 km.
 * Every value the mission file does not give (battery capacity, thresholds, efficiencies) takes a default listed in
 * sim.assumptions, to be shown as a hypothesis (H).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const opt = n => { try { return require('./' + n + '.js'); } catch (e) { return null; } };
  const api = node
    ? factory(require('./physics.js'), require('./mission.js'), require('./orbitgeo.js'), require('./lifetime.js'), () => opt('power'), () => opt('linkbudget'), () => opt('thermal'))
    : factory(root.GLPhysics, root.GLMission, root.GLOrbitGeo, root.GLLifetime, () => root.GLPower || null, () => root.GLLink || null, () => root.GLThermal || null);
  if (node) module.exports = api;
  else root.GLMissionSim = api;
})(typeof self !== 'undefined' ? self : this, function (P, M, G, L, getPower, getLink, getThermal) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = P.C.R_EARTH, MU = P.C.MU_EARTH, DAY = 86400000;

  /* ---------------------------------------------------------- deterministic random numbers */
  /** mulberry32 (Tommy Ettinger, public domain): 32-bit state, uniform floats in [0, 1). */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------------------------------------------------------- façade over the power and link engines */
  const facade = {
    /** In-sunlight generation (W), averaged over attitude. */
    sunlitW(c) {
      const PW = getPower();
      if (PW && typeof PW.orbitAverageGeneration === 'function') {
        try {
          const r = PW.orbitAverageGeneration({ hKm: c.hKm, size: c.size, wings: c.wings, attitude: c.wings ? 'sun' : 'tumble' }, 0);
          if (r && isFinite(r.sunlitAvgW)) return { w: r.sunlitAvgW, fn: 'GLPower.orbitAverageGeneration' };
        } catch (e) { /* fall back */ }
      }
      return { w: M.panelPeakW(c.size, c.wings), fn: 'GLMission.panelPeakW' };
    },
    /** Lowest elevation (deg) where the downlink closes, or null. */
    linkMinEl(hKm, radio, ant, env) {
      const LK = getLink();
      if (LK && typeof LK.minElevation === 'function' && LK.PRESETS && LK.PRESETS.uhf1A) {
        try {
          const p = Object.assign({}, LK.PRESETS.uhf1A, { eirpDbw: 10 * Math.log10(radio.eirpW), rb: radio.rb, rxAnt: ant, env });
          const e = LK.minElevation(p, hKm);
          if (e === null || isFinite(e)) return { el: e, fn: 'GLLink.minElevation' };
        } catch (e) { /* fall back */ }
      }
      return { el: M.linkMinElevation(hKm, radio, ant, env), fn: 'GLMission.linkMinElevation' };
    },
  };

  /* ---------------------------------------------------------- reading a mission (v1 design or v2 variant) */
  const DEFAULTS = Object.freeze({ capacityWh: 10, socStartPct: 100, safeSocPct: 30, recoverSocPct: 60, etaCh: 1, etaDis: 1, availability: 1 });
  const FAULTS = Object.freeze({
    'array-string': 'perte d’une chaîne de cellules', 'battery-fade': 'perte de capacité de la batterie', 'tx-off': 'émetteur en panne',
    'obc-reset': 'redémarrage de l’ordinateur de bord', 'adcs-loss': 'perte du contrôle d’attitude', 'station-down': 'station sol indisponible',
    'solar-storm': 'tempête géomagnétique', 'payload-off': 'charge utile en panne',
  });
  const MODES = Object.freeze(['deploy', 'nominal', 'eclipse', 'safe']);
  /** Thermal hypotheses (H) of R5 §9.3, the same as the Atelier timeline: absorptivity, emissivity, heat capacity,
   * mass per U when the file gives none, outer area of the box (m²). */
  const THERMAL_H = Object.freeze({ alpha: 0.9, eps: 0.85, cJkgK: 900, kgPerU: 1.33, areaM2: Object.freeze({ '1U': 0.06, '3U': 0.14, '6U': 0.22, '12U': 0.34 }) });

  function readMission(v) {
    v = v || {};
    const assumptions = [];
    const take = (val, key, label) => { if (val != null) return val; assumptions.push({ key, value: DEFAULTS[key], label }); return DEFAULTS[key]; };
    const isV2 = !!(v.platform || v.comm);
    const d = isV2 ? null : M.normalize(v);
    const orbit = isV2 ? Object.assign({ hKm: 500, sso: true }, v.orbit) : { hKm: d.orbit.hKm, sso: d.orbit.sso, incDeg: d.orbit.incDeg };
    const pf = (isV2 ? v.platform : {}) || {};
    const size = isV2 ? (pf.size || '1U') : d.size;
    const wings = isV2 ? !!(pf.arrays || []).some(a => a.kind === 'wing') || !!pf.wings : !!d.wings;
    const payload = isV2 ? (v.payload || { type: 'beacon' }) : d.payload;
    const down = isV2 ? ((v.comm || {}).down || {}) : d.radio;
    const radio = { eirpW: down.eirpW != null ? down.eirpW : 0.8, rb: down.rb || 2400, txW: down.txW != null ? down.txW : 2 };
    const g = isV2 ? (v.ground || {}) : d.ground;
    const stIds = (g.stations || []).map(s => (typeof s === 'string' ? { id: s } : s));
    const stations = stIds.map(s => {
      const p = M.place(s.id) || s;
      if (p == null || p.lat == null) return null;
      const ant = s.ant || g.ant || 'fixed', env = p.sea ? 'quiet' : (s.env || g.env || 'city');
      const link = facade.linkMinEl(orbit.hKm, radio, ant, env);
      const minEl = link.el == null ? null : Math.max(link.el, s.minEl != null ? s.minEl : M.MIN_EL_OBSTACLES);
      return { id: s.id, name: p.name || s.id, lat: p.lat, lon: p.lon, ant, env, minEl, linkFn: link.fn, availability: s.availability != null ? s.availability : 1 };
    }).filter(Boolean);
    const bat = pf.battery || v.battery || {};
    const fdir = (v.ops && v.ops.fdir) || {};
    const loads = isV2 ? (pf.loads || null) : null;
    const platformW = isV2 ? (pf.platformW != null ? pf.platformW : loads ? loads.filter(l => l.id !== 'payload' && l.id !== 'tx').reduce((s, l) => s + (l.w || 0) * ((l.modes || {}).nominal != null ? l.modes.nominal : 1), 0) : 0.6) : d.platformW;
    const payloadW = (payload.powerW || 0) * ((payload.dutyPct == null ? 100 : payload.dutyPct) / 100);
    const sun = facade.sunlitW({ hKm: orbit.hKm, size, wings });
    // node: ltanH, else raanDeg, else (sun-synchronous) the default local time. A v2 variant stores raanDeg 0 as a
    // placeholder: for a sun-synchronous v2 orbit, raanDeg 0 with ltanH null takes the default local time too.
    const sso = orbit.sso !== false && (orbit.sso || orbit.incDeg == null);
    let raanDeg = orbit.raanDeg, ltanH = orbit.ltanH != null ? orbit.ltanH : null;
    if (ltanH == null && sso && (raanDeg == null || (isV2 && raanDeg === 0))) {
      ltanH = G.DEFAULT_SSO_LTAN_H; raanDeg = null;
      assumptions.push({ key: 'ltanH', value: ltanH, label: 'heure locale du nœud ascendant (h)' });
    } else if (ltanH == null && raanDeg == null && orbit.sso !== false) ltanH = G.DEFAULT_SSO_LTAN_H;
    if (isV2 && ltanH != null && raanDeg === 0) raanDeg = null;   // the v2 placeholder never hides a chosen local time
    const nSat = Math.max(1, Math.round(+orbit.nSat || 1));
    return {
      hKm: orbit.hKm, incDeg: orbit.sso || orbit.incDeg == null ? M.ssoInclination(orbit.hKm) : orbit.incDeg,
      raanDeg, ltanH, nSat, walker: orbit.walker || null,
      size, wings, payload, payloadW, platformW, radio, stations,
      bytesPerDay: M.payloadBytesPerDay(payload), camera: payload.type === 'camera',
      sunW: sun.w, sunFn: sun.fn, tumbleW: (M.SIZES[size] || M.SIZES['1U']).bodyCells / 4 * M.CELL.areaM2 * P.C.SOLAR_CONSTANT * M.CELL.efficiency
        + (wings ? 2 * (M.SIZES[size] || M.SIZES['1U']).bigFace / 4 * M.CELL.areaM2 * P.C.SOLAR_CONSTANT * M.CELL.efficiency : 0),
      capacityWh: take(bat.capacityWh, 'capacityWh', 'capacité de la batterie (Wh)'),
      etaCh: take(bat.etaCh, 'etaCh', 'rendement de charge'), etaDis: take(bat.etaDis, 'etaDis', 'rendement de décharge'),
      socStartPct: take(bat.socStartPct, 'socStartPct', 'état de charge au départ (%)'),
      safeSocPct: take(fdir.safeSocPct, 'safeSocPct', 'seuil du mode survie (%)'), recoverSocPct: take(fdir.recoverSocPct, 'recoverSocPct', 'seuil de reprise (%)'),
      storageMB: (pf.obc && pf.obc.storageMB) || v.storageMB || null,
      assumptions,
    };
  }

  /* ---------------------------------------------------------- the flight simulation */
  /**
   * create(variant, { t0 (ms UTC, default 2027-01-01), seed = 42, dtS = 10, days = 1, sampleS = 60, deployMin = 0,
   *   faults: [{ id, atH | random: true, withinH, durH, params }], targets? })
   */
  function create(variant, opts = {}) {
    const c = readMission(variant);
    const dtS = opts.dtS || 10, days = opts.days || 1, t0 = opts.t0 == null ? Date.UTC(2027, 0, 1) : +opts.t0;
    const seed = opts.seed == null ? 42 : opts.seed, rng = mulberry32(seed);
    const orbit = { hKm: c.hKm, incDeg: c.incDeg, epochMs: t0, raanDeg: c.raanDeg, ltanH: c.ltanH, u0Deg: 0 };
    if (orbit.raanDeg == null) orbit.raanDeg = c.ltanH != null ? G.raanForLtan(c.ltanH, t0) : 0;
    // constellation: satellite k in plane floor(k / perPlane), evenly phased in its plane; sat 0 = the simulated platform
    const nSat = Math.max(1, Math.round(+(opts.nSat || c.nSat) || 1)), wk = opts.walker || c.walker || null;
    const planes = nSat > 1 ? Math.max(1, Math.min(nSat, Math.round((wk && wk.planes) || 1))) : 1;
    const perPlane = Math.ceil(nSat / planes);
    const dRaan = wk && wk.dRaanDeg != null ? +wk.dRaanDeg : (planes > 1 ? 360 / planes : 0);
    const fleet = [];
    for (let k = 1; k < nSat; k++) {
      const pl = Math.floor(k / perPlane), j = k % perPlane;
      fleet.push({ sat: k, orbit: Object.assign({}, orbit, { raanDeg: orbit.raanDeg + pl * dRaan, u0Deg: 360 * j / perPlane }),
        stations: c.stations.map(() => ({ inView: false, up: true, start: 0, maxEl: -90 })), view: { sat: k, lat: 0, lon: 0, contacts: [] } });
    }
    // temperature: one isothermal node (GLThermal), R5 §9.3 hypotheses (H), only when the engine is loaded
    const TH = getThermal();
    let therm = null;
    if (TH && typeof TH.heatIn === 'function') {
      const pf = (variant && variant.platform) || {}, units = parseInt(c.size, 10) || 1;
      const tp = { alpha: THERMAL_H.alpha, eps: THERMAL_H.eps, areaM2: THERMAL_H.areaM2[c.size] || THERMAL_H.areaM2['1U'], hKm: c.hKm,
        massKg: pf.massKg || THERMAL_H.kgPerU * units, cJkgK: THERMAL_H.cJkgK, qIntW: 0 };
      const mc = tp.massKg * tp.cJkgK;
      const litMean = 1 - P.eclipseFraction(c.hKm, 0);
      const q0 = TH.heatIn(Object.assign({}, tp, { qIntW: c.platformW + c.payloadW }), litMean).total;
      therm = { p: tp, mc, K: TH.equilibriumK(q0, tp.eps, tp.areaM2), loss: tp.eps * TH.SIGMA * tp.areaM2 };
      // one row (the review prints every assumption; five rows pushed it to a 4th A4 page), the numbers kept in .parts
      const fr = (x, d) => (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toString().replace('.', ',');
      c.assumptions.push({ key: 'thermal', label: 'modèle thermique (nœud isotherme, R5 §9.3)',
        value: 'α ' + fr(tp.alpha, 2) + ', ε ' + fr(tp.eps, 2) + ', ' + fr(tp.massKg, 1) + ' kg, ' + fr(tp.cJkgK, 0) + ' J/kg/K, ' + fr(tp.areaM2, 3) + ' m²',
        parts: { alpha: tp.alpha, eps: tp.eps, cJkgK: tp.cJkgK, massKg: tp.massKg, areaM2: tp.areaM2 } });
    }
    const faults = (opts.faults || []).map(f => {
      if (!FAULTS[f.id]) throw new Error('unknown fault ' + f.id);
      const atH = f.random ? rng() * (f.withinH || days * 24) : (f.atH || 0);
      return Object.assign({}, f, { atH, params: Object.assign({}, f.params) });
    }).sort((a, b) => a.atH - b.atH);
    const endMs = t0 + days * DAY;
    const sampleS = opts.sampleS || 60, nSamples = Math.floor(days * 86400 / sampleS) + 1;
    const ch = { t: new Float64Array(nSamples), soc: new Float32Array(nSamples), data: new Float32Array(nSamples), sunlit: new Uint8Array(nSamples),
      contact: new Uint8Array(nSamples), mode: new Uint8Array(nSamples), lat: new Float32Array(nSamples), lon: new Float32Array(nSamples),
      temp: therm ? new Float32Array(nSamples) : null, fleetContact: nSat > 1 ? new Uint8Array(nSamples) : null, n: 0, sampleS };
    const events = [];
    const health = { arrayLoss: 0, capacityLoss: 0, txOff: false, txOffUntil: null, payloadOff: false, adcs: true, stationsDown: {}, storm: null, safeUntil: null };
    const cap0 = c.capacityWh;
    const st = { t: t0, lat: 0, lon: 0, altKm: c.hKm, sunlit: true, betaDeg: 0, eWh: cap0 * c.socStartPct / 100, socPct: c.socStartPct, dataMB: 0, mode: opts.deployMin ? 'deploy' : 'nominal', contacts: [], tempC: therm ? therm.K - 273.15 : null, fleet: fleet.map(f => f.view), health };
    const acc = { inWh: 0, outWh: 0, prodMB: 0, downMB: 0, lostMB: 0, maxDataMB: 0, socMin: st.socPct, safeS: 0, deployS: 0, eclipses: 0, contactS: 0, sunS: 0, steps: 0 };
    const stationState = c.stations.map(() => ({ inView: false, up: true, start: 0, maxEl: -90 }));
    const contactsLog = [];
    let fi = 0, sunCache = null, sunAt = -Infinity, memFull = false, deployEnd = t0 + (opts.deployMin || 0) * 60000, lastSample = -Infinity;

    const log = (type, msg, data) => { const e = { t: st.t, type, msg, data: data || null }; events.push(e); return e; };
    const fmtH = h => (Math.round(h * 10) / 10).toString().replace('.', ',');

    function applyFault(f) {
      const p = f.params || {};
      switch (f.id) {
        case 'array-string': health.arrayLoss = Math.min(1, health.arrayLoss + (p.fraction == null ? 1 / 3 : p.fraction)); break;
        case 'battery-fade': health.capacityLoss = Math.min(1, health.capacityLoss + (p.fraction == null ? 0.3 : p.fraction)); break;
        case 'tx-off': health.txOff = true; health.txOffUntil = f.durH ? st.t + f.durH * 3600000 : null; break;
        case 'obc-reset': {
          health.safeUntil = st.t + (p.durMin == null ? 30 : p.durMin) * 60000;
          acc.lostMB += st.dataMB; st.dataMB = 0; break;
        }
        case 'adcs-loss': health.adcs = false; break;
        case 'station-down': for (const s of c.stations) if (!p.station || p.station === s.id) health.stationsDown[s.id] = f.durH ? st.t + f.durH * 3600000 : Infinity; break;
        case 'solar-storm': health.storm = { ap: p.ap == null ? 150 : p.ap, days: p.days == null ? 2 : p.days }; break;
        case 'payload-off': health.payloadOff = true; break;
      }
      log('fault', 'Panne injectée : ' + FAULTS[f.id] + '.', { id: f.id, atH: f.atH, params: p });
    }
    function capacity() { return cap0 * (1 - health.capacityLoss); }

    function stepOnce() {
      const t = st.t, dt = dtS;
      while (fi < faults.length && t >= t0 + faults[fi].atH * 3600000) applyFault(faults[fi++]);
      if (health.txOff && health.txOffUntil && t >= health.txOffUntil) { health.txOff = false; health.txOffUntil = null; log('recovery', 'Émetteur rétabli.', { id: 'tx-off' }); }
      // Sun: recomputed every 10 minutes (it moves 0.04° an hour)
      if (t - sunAt >= 600000) { sunCache = G.sun(t); sunAt = t; }
      const pos = G.stateAt(orbit, t);
      st.lat = pos.lat; st.lon = pos.lon;
      const sv = sunCache.vec;
      const O = pos.raanDeg * D2R, i = c.incDeg * D2R;
      st.betaDeg = Math.asin(Math.max(-1, Math.min(1, Math.sin(i) * Math.sin(O) * sv[0] - Math.sin(i) * Math.cos(O) * sv[1] + Math.cos(i) * sv[2]))) * R2D;
      const lit = G.sunlit(pos.eci, sv);
      if (lit !== st.sunlit) { if (!lit) { acc.eclipses++; log('eclipse-in', 'Entrée dans l’ombre de la Terre.'); } else log('eclipse-out', 'Sortie de l’ombre.'); }
      st.sunlit = lit;
      // contacts
      st.contacts = [];
      for (let k = 0; k < c.stations.length; k++) {
        const s = c.stations[k], ss = stationState[k];
        if (s.minEl == null) continue;
        const el = G.elevation(pos.ecef, s.lat, s.lon), inView = el >= s.minEl;
        if (inView && !ss.inView) {
          ss.inView = true; ss.start = t; ss.maxEl = el;
          const down = health.stationsDown[s.id];
          ss.up = !(down && t < down) && (s.availability >= 1 || rng() < s.availability);
          log('contact-start', (ss.up ? 'Contact ' : 'Passage sans écoute ') + s.name + '.', { station: s.id, up: ss.up });
        } else if (inView) ss.maxEl = Math.max(ss.maxEl, el);
        else if (!inView && ss.inView) {
          ss.inView = false;
          const durMin = (t - ss.start) / 60000;
          contactsLog.push({ station: s.id, start: ss.start, end: t, maxEl: ss.maxEl, up: ss.up, sat: 0 });
          log('contact-end', 'Fin du contact ' + s.name + ', élévation maximale ' + Math.round(ss.maxEl) + '°.', { station: s.id, durMin, maxEl: ss.maxEl, up: ss.up });
        }
        if (ss.inView && ss.up) st.contacts.push(s.id);
      }
      // the other satellites of the constellation: contacts only (no events: the log is the one of satellite 1)
      let fleetIn = st.contacts.length > 0;
      for (const f of fleet) {
        const fp = G.stateAt(f.orbit, t);
        f.view.lat = fp.lat; f.view.lon = fp.lon; f.view.contacts = [];
        for (let k = 0; k < c.stations.length; k++) {
          const s = c.stations[k], ss = f.stations[k];
          if (s.minEl == null) continue;
          const el = G.elevation(fp.ecef, s.lat, s.lon), inView = el >= s.minEl;
          if (inView && !ss.inView) {
            ss.inView = true; ss.start = t; ss.maxEl = el;
            const down = health.stationsDown[s.id];
            ss.up = !(down && t < down) && (s.availability >= 1 || rng() < s.availability);
          } else if (inView) ss.maxEl = Math.max(ss.maxEl, el);
          else if (ss.inView) { ss.inView = false; contactsLog.push({ station: s.id, start: ss.start, end: t, maxEl: ss.maxEl, up: ss.up, sat: f.sat }); }
          if (ss.inView && ss.up) { f.view.contacts.push(s.id); fleetIn = true; }
        }
      }
      // mode
      const prev = st.mode;
      const safeTimer = health.safeUntil && t < health.safeUntil;
      if (st.mode === 'deploy' && t >= deployEnd) st.mode = lit ? 'nominal' : 'eclipse';
      if (st.mode !== 'deploy') {
        if (st.mode === 'safe') {
          if (!safeTimer && st.socPct >= c.recoverSocPct) st.mode = lit ? 'nominal' : 'eclipse';
        } else if (safeTimer || st.socPct < c.safeSocPct) st.mode = 'safe';
        else st.mode = lit ? 'nominal' : 'eclipse';
      }
      if (st.mode !== prev) {
        if (st.mode === 'safe') log('safe-in', safeTimer ? 'Mode survie après le redémarrage de l’ordinateur.' : 'Mode survie : batterie sous ' + c.safeSocPct + ' %.', { socPct: st.socPct });
        else if (prev === 'safe') log('safe-out', 'Reprise du mode nominal.', { socPct: st.socPct });
        else if (prev === 'deploy') log('deploy-end', 'Déploiement terminé.');
      }
      const safe = st.mode === 'safe' || st.mode === 'deploy';
      // energy
      const genW = lit ? (health.adcs ? c.sunW : c.tumbleW) * (1 - health.arrayLoss) : 0;
      const txOn = !safe && !health.txOff && st.contacts.length > 0;
      const payloadOn = !safe && !health.payloadOff && !(c.camera && !health.adcs);
      const loadW = c.platformW + (payloadOn ? c.payloadW : 0) + (txOn ? c.radio.txW : 0);
      const netW = genW - loadW;
      const cap = capacity();
      let e = st.eWh + (netW >= 0 ? netW * c.etaCh : netW / c.etaDis) * dt / 3600;
      if (e <= 0 && st.eWh > 0) log('battery-empty', 'Batterie vide.');
      e = Math.max(0, Math.min(cap, e));
      acc.inWh += genW * dt / 3600; acc.outWh += loadW * dt / 3600;
      st.eWh = e; st.socPct = cap > 0 ? 100 * e / cap : 0;
      acc.socMin = Math.min(acc.socMin, st.socPct);
      // temperature (explicit step; the time constant m c / (4 eps sigma A T^3) is hours, the step 10 s)
      if (therm) {
        therm.p.qIntW = loadW;
        const qIn = TH.heatIn(therm.p, lit ? 1 : 0).total;
        therm.K += (qIn - therm.loss * Math.pow(therm.K, 4)) * dt / therm.mc;
        st.tempC = therm.K - 273.15;
      }
      // data
      if (payloadOn) { const mb = c.bytesPerDay / 1e6 * dt / 86400; st.dataMB += mb; acc.prodMB += mb; }
      if (txOn) { const mb = Math.min(st.dataMB, c.radio.rb / 8 / 1e6 * dt); st.dataMB -= mb; acc.downMB += mb; acc.contactS += dt; }
      if (c.storageMB != null && st.dataMB > c.storageMB) {
        acc.lostMB += st.dataMB - c.storageMB; st.dataMB = c.storageMB;
        if (!memFull) { memFull = true; log('memory-full', 'Mémoire de bord pleine : les nouvelles données sont perdues.', { storageMB: c.storageMB }); }
      } else if (memFull && c.storageMB != null && st.dataMB < c.storageMB * 0.9) memFull = false;
      acc.maxDataMB = Math.max(acc.maxDataMB, st.dataMB);
      if (st.mode === 'deploy') acc.deployS += dt; else if (st.mode === 'safe') acc.safeS += dt;
      if (lit) acc.sunS += dt;
      acc.steps++;
      // channels
      if (t - lastSample >= sampleS * 1000 && ch.n < nSamples) {
        const k = ch.n++;
        ch.t[k] = t; ch.soc[k] = st.socPct; ch.data[k] = st.dataMB; ch.sunlit[k] = lit ? 1 : 0; ch.contact[k] = st.contacts.length ? 1 : 0;
        ch.mode[k] = MODES.indexOf(st.mode); ch.lat[k] = st.lat; ch.lon[k] = st.lon; lastSample = t;
        if (ch.temp) ch.temp[k] = st.tempC;
        if (ch.fleetContact) ch.fleetContact[k] = fleetIn ? 1 : 0;
      }
      st.t = t + dt * 1000;
    }

    const sim = {
      config: c, assumptions: c.assumptions, orbit, fleet: fleet.map(f => f.orbit), nSat, seed, t0, endMs, dtS, events, channels: ch, contactsLog,
      get state() { return st; },
      /** Advance n steps; returns the events produced. */
      step(n = 1) { const from = events.length; for (let k = 0; k < n && st.t < endMs; k++) stepOnce(); return events.slice(from); },
      /** Advance until tMs (or the end of the simulation); returns the events produced. */
      runUntil(tMs) { const from = events.length, stop = Math.min(tMs, endMs); while (st.t < stop) stepOnce(); return events.slice(from); },
      done() { return st.t >= endMs; },
      summary() {
        const simDays = Math.max(1e-9, (st.t - t0) / DAY);
        const ups = contactsLog.filter(x => x.up);
        const gaps = []; for (let k = 1; k < ups.length; k++) gaps.push((ups[k].start - ups[k - 1].end) / 3600000);
        const merged = [];
        for (const x of ups.slice().sort((a, b) => a.start - b.start)) { const l = merged[merged.length - 1]; if (l && x.start <= l.end) l.end = Math.max(l.end, x.end); else merged.push({ start: x.start, end: x.end }); }
        const mg = []; for (let k = 1; k < merged.length; k++) mg.push((merged[k].start - merged[k - 1].end) / 3600000);
        return {
          days: simDays, contacts: ups.length, contactWindows: merged.length, contactsPerDay: ups.length / simDays, missedContacts: contactsLog.length - ups.length,
          contactMinPerDay: acc.contactS / 60 / simDays,
          maxGapH: mg.length ? Math.max(...mg) : simDays * 24, meanGapH: mg.length ? mg.reduce((a, b) => a + b, 0) / mg.length : simDays * 24,
          eclipses: acc.eclipses, sunlitPct: 100 * acc.sunS / (acc.steps * dtS || 1),
          energyInWh: acc.inWh, energyOutWh: acc.outWh, energyMarginPct: acc.outWh > 0 ? 100 * (acc.inWh / acc.outWh - 1) : Infinity,
          socMinPct: acc.socMin, socEndPct: st.socPct,
          dataProducedMB: acc.prodMB, dataDownMB: acc.downMB, dataDownPerDayMB: acc.downMB / simDays, dataLostMB: acc.lostMB, dataMaxMB: acc.maxDataMB,
          safeModeH: acc.safeS / 3600, deployH: acc.deployS / 3600, availabilityPct: 100 * (1 - (acc.safeS + acc.deployS) / (acc.steps * dtS || 1)),
          nSat, perSat: Array.from({ length: nSat }, (_, k) => {
            const w = []; for (const x of ups.filter(y => (y.sat || 0) === k).sort((a, b) => a.start - b.start)) { const l = w[w.length - 1]; if (l && x.start <= l.end) l.end = Math.max(l.end, x.end); else w.push({ start: x.start, end: x.end }); }
            const g = []; for (let i = 1; i < w.length; i++) g.push((w[i].start - w[i - 1].end) / 3600000);
            return { sat: k, contacts: ups.filter(y => (y.sat || 0) === k).length, maxGapH: g.length ? Math.max(...g) : simDays * 24 };
          }),
          tempMinC: ch.temp && ch.n ? Math.min(...ch.temp.subarray(0, ch.n)) : null, tempMaxC: ch.temp && ch.n ? Math.max(...ch.temp.subarray(0, ch.n)) : null,
          faults: faults.map(f => ({ id: f.id, atH: f.atH })), storm: health.storm, sources: { sunlit: c.sunFn, link: c.stations.map(s => s.linkFn)[0] || null },
          seed, assumptions: c.assumptions,
        };
      },
    };
    return sim;
  }

  /** Run a whole simulation at once (tests, exports). */
  function run(variant, opts) { const s = create(variant, opts); s.runUntil(s.endMs); return s; }

  /* ---------------------------------------------------------- the life scale */
  /**
   * life(variant, { t0, solar: { f107, ap } | fn(day), B = GLLifetime.DEFAULT_B, maxDays = 3650, faults (solar-storm used) })
   * Returns { days: [{ day, altKm, betaDeg, eclipseMin, contactsPerDay, contactMinPerDay }], reentryDay, outOfDomain }.
   */
  function life(variant, opts = {}) {
    const c = readMission(variant), t0 = opts.t0 == null ? Date.UTC(2027, 0, 1) : +opts.t0;
    const storms = (opts.faults || []).filter(f => f.id === 'solar-storm').map(f => ({ fromDay: (f.atH || 0) / 24, toDay: (f.atH || 0) / 24 + ((f.params || {}).days || 2), ap: (f.params || {}).ap || 150 }));
    const dec = L.decay({ h0Km: c.hKm, B: opts.B, solar: opts.solar || { f107: 150, ap: 15 }, maxDays: opts.maxDays || 3650, storms, t0Ms: t0 });
    const raan0 = c.raanDeg != null ? c.raanDeg : c.ltanH != null ? G.raanForLtan(c.ltanH, t0) : 0;
    const usable = c.stations.filter(s => s.minEl != null);
    let lastH = Infinity, passes = { passesPerDay: 0, minutesPerDay: 0 };
    const out = [];
    for (const p of dec.series) {
      if (lastH - p.hKm >= 10 && p.hKm > L.REENTRY_KM) {
        passes = usable.length ? M.simulatePasses({ hKm: p.hKm, incDeg: c.incDeg, stations: usable.map(s => ({ lat: s.lat, lon: s.lon, minEl: s.minEl })), days: 1, stepS: 30 }) : passes;
        lastH = p.hKm;
      }
      const t = t0 + p.day * DAY, raan = raan0 + M.nodalRate(c.hKm, c.incDeg) * R2D * p.day * 86400;
      const b = G.betaAngle(raan, c.incDeg, t);
      out.push({ day: p.day, altKm: p.hKm, betaDeg: b, eclipseMin: p.hKm > 0 ? G.eclipseMinutes(Math.max(p.hKm, 100), b) : 0, contactsPerDay: passes.passesPerDay, contactMinPerDay: passes.minutesPerDay });
    }
    return { days: out, reentryDay: dec.reentryDay, outOfDomain: dec.outOfDomain, B: dec.B, uncertaintyDays: dec.uncertaintyDays };
  }

  return { mulberry32, create, run, life, readMission, facade, FAULTS, MODES, DEFAULTS, THERMAL_H };
});
