/* SenSpaceLab — mission design engine (pure, no DOM). Used by missions.html and atelier.html.
 * Classic <script> (window.GLMission, needs window.GLPhysics loaded first) and CommonJS (tests/unit/mission.test.js).
 *
 * What it computes, and on what it rests:
 *  - orbit: circular Kepler orbit (physics.js) + J2 nodal regression (textbook formula) -> sun-synchronous inclination;
 *  - passes over Senegalese ground stations: brute-force propagation of the circular orbit over a rotating spherical Earth;
 *  - energy: 8x8 cm triple-junction cells, "30 % class" efficiency (AZUR SPACE 3G30-Advanced datasheet, 11/4/2025),
 *    one cell per 10 x 10 cm face of a U, solar constant and orbit-average balance from physics.energyBalance (beta = 0, worst case);
 *  - sizes and maximum masses: CubeSat Design Specification rev. 14.1 (Cal Poly, 2022), table 1;
 *  - radio: physics.linkBudget (GaindéSat-1A hypotheses, SunuGround section 19) with the student's power and bit rate;
 *  - orbital lifetime: qualitative only, anchored on the real decay of GaindéSat-1A (280 TLE, window.GL_TLES).
 * Every other number (consumption, image size, messages per day...) is an input chosen by the student, never a fact.
 * v7 additions (lot B, plan §7.2, R4b §0, §3.5, §3.7, §11.3; methode.html?m=mission):
 *  - revisitDays (mean revisit of an imager), elevationForSwath, circularPosition (the propagation of simulatePasses);
 *  - constellationGaps: longest and mean wait between two contacts of N satellites (one plane or several planes),
 *    optionally by day only (dayOnly, optical cameras; localSolarTimeH);
 *  - uplinkBudget: generic sensor-to-satellite link (FLEUVE: Eb/N0 17.4 dB at 10°);
 *  - templates fleuve, pikine, air, langue, feux (R4b hypotheses, all marked H on the pages), TARGETS and RIVER points.
 */
(function (root, factory) {
  const P = (typeof module === 'object' && module.exports) ? require('./physics.js') : root.GLPhysics;
  const api = factory(P);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMission = api;
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const { MU_EARTH: MU, R_EARTH: RE, SOLAR_CONSTANT } = P.C;
  const J2 = 1.08262668e-3;               // Earth oblateness (EGM96)
  const OMEGA_E = 7.2921159e-5;           // rad/s, Earth rotation
  const SSO_RATE = 2 * Math.PI / (365.2422 * 86400); // rad/s, node must follow the Sun

  /* ---------------------------------------------------------- hardware references (sourced) */
  // CubeSat Design Specification rev. 14.1, table 1 (max mass) ; "a 1U CubeSat is a 10 cm cube".
  // Length: 1U 113.5 mm, 3U 340.5 mm (CDS change log). A 6U is two 3U side by side: same length.
  // Cells: one 8 x 8 cm cell per 10 x 10 cm square of outer surface. bodyCells = all faces, bigFace = largest face.
  const SIZES = Object.freeze({
    '1U': { u: 1, maxMassKg: 2, lengthMm: 113.5, bodyCells: 6, bigFace: 1, label: '1U (10 × 10 × 11 cm)' },
    '3U': { u: 3, maxMassKg: 6, lengthMm: 340.5, bodyCells: 14, bigFace: 3, label: '3U (10 × 10 × 34 cm)' },
    // 6U: envelope 100 x 226.3 x 366 mm of the 6U CubeSat Design Specification (Cal Poly, rev. 1.0), not two 3U side by side
    '6U': { u: 6, maxMassKg: 12, lengthMm: 366, bodyCells: 22, bigFace: 6, label: '6U (23 × 10 × 37 cm)' },
  });
  // AZUR SPACE TJ 3G30-Advanced (8x8): 60.35 cm2 per cell, "30% class" BOL efficiency.
  const CELL = Object.freeze({ areaM2: 60.35e-4, efficiency: 0.30 });
  const MIN_EL_OBSTACLES = 10;            // deg: passes lower than this are ignored (buildings, trees), as in SunuGround
  const ENERGY_MARGIN = 1.2;              // atelier rule: production >= 1.2 x consumption
  const PIXELS_ON_TARGET = 3;             // atelier rule: an object must cover >= 3 pixels to be recognised

  /* ---------------------------------------------------------- orbit */
  /** Nodal regression rate (rad/s) of a circular orbit, J2 only. */
  function nodalRate(hKm, incDeg) {
    const a = RE + hKm, n = Math.sqrt(MU / a ** 3);
    return -1.5 * n * J2 * (RE / a) ** 2 * Math.cos(incDeg * D2R);
  }
  /** Sun-synchronous inclination (deg) for a circular orbit at hKm. */
  function ssoInclination(hKm) {
    const a = RE + hKm, n = Math.sqrt(MU / a ** 3);
    const c = -SSO_RATE / (1.5 * n * J2 * (RE / a) ** 2);
    return Math.acos(Math.max(-1, Math.min(1, c))) * R2D;
  }
  /** Ground track shift between two consecutive passes, km at the equator. */
  function trackShiftKm(hKm) { return P.period(hKm) * OMEGA_E * RE; }

  /* ---------------------------------------------------------- passes over stations */
  function stationVec(lat, lon) {
    const p = lat * D2R, l = lon * D2R;
    return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
  }
  /** Earth-fixed position (km) of a circular orbit at t seconds: the propagation used by simulatePasses, exported
   * (v7, added without changing its behaviour). raan0, u0 in radians at t = 0, node longitude measured in the
   * Earth-fixed frame at t = 0. Returns { x, y, z, lat, lon } (deg). */
  function circularPosition({ hKm, incDeg, raan0 = 0, u0 = 0 }, t) {
    const a = RE + hKm, n = Math.sqrt(MU / a ** 3), dO = nodalRate(hKm, incDeg), ci = Math.cos(incDeg * D2R), si = Math.sin(incDeg * D2R);
    const O = raan0 + dO * t - OMEGA_E * t;
    const u = u0 + n * t, cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(O), sO = Math.sin(O);
    const x = a * (cO * cu - sO * su * ci), y = a * (sO * cu + cO * su * ci), z = a * su * si;
    return { x, y, z, lat: Math.asin(z / a) * R2D, lon: Math.atan2(y, x) * R2D };
  }
  /**
   * Propagate a circular orbit (with J2 regression) over a rotating spherical Earth and list when at least
   * one station sees the satellite above its own minimum elevation.
   * stations: [{ lat, lon, minEl }]. Returns per-day averages and the longest wait between two contacts.
   */
  function simulatePasses({ hKm, incDeg, stations, days = 4, stepS = 20, raan0 = 0, u0 = 0 }) {
    const a = RE + hKm, n = Math.sqrt(MU / a ** 3), dO = nodalRate(hKm, incDeg), ci = Math.cos(incDeg * D2R), si = Math.sin(incDeg * D2R);
    const st = stations.map(s => ({ v: stationVec(s.lat, s.lon), sinMin: Math.sin(Math.max(0, s.minEl == null ? MIN_EL_OBSTACLES : s.minEl) * D2R) }));
    const total = days * 86400;
    const passes = []; let cur = null, maxEl = 0;
    for (let t = 0; t <= total; t += stepS) {
      const O = raan0 + dO * t - OMEGA_E * t;  // node longitude in the Earth-fixed frame
      const u = u0 + n * t, cu = Math.cos(u), su = Math.sin(u), cO = Math.cos(O), sO = Math.sin(O);
      const x = a * (cO * cu - sO * su * ci), y = a * (sO * cu + cO * su * ci), z = a * su * si;
      let seen = false, best = -1;
      for (const s of st) {
        // below the station's horizon (central angle beyond acos(R / a)): cannot be seen nor be the best elevation of a pass
        if (x * s.v[0] + y * s.v[1] + z * s.v[2] < RE) continue;
        const dx = x - RE * s.v[0], dy = y - RE * s.v[1], dz = z - RE * s.v[2];
        const sinEl = (dx * s.v[0] + dy * s.v[1] + dz * s.v[2]) / Math.hypot(dx, dy, dz);
        if (sinEl >= s.sinMin) seen = true;
        if (sinEl > best) best = sinEl;
      }
      if (seen) { if (!cur) { cur = { start: t, end: t }; maxEl = best; } cur.end = t; maxEl = Math.max(maxEl, best); }
      else if (cur) { passes.push({ start: cur.start, end: cur.end + stepS, maxEl: Math.asin(maxEl) * R2D }); cur = null; }
    }
    if (cur) passes.push({ start: cur.start, end: cur.end + stepS, maxEl: Math.asin(maxEl) * R2D });
    const secs = passes.reduce((s, p) => s + (p.end - p.start), 0);
    let maxGap = 0;
    for (let i = 1; i < passes.length; i++) maxGap = Math.max(maxGap, passes[i].start - passes[i - 1].end);
    if (passes.length < 2) maxGap = total;
    return {
      passes, passesPerDay: passes.length / days, minutesPerDay: secs / 60 / days,
      meanPassMin: passes.length ? secs / 60 / passes.length : 0, maxGapH: maxGap / 3600,
    };
  }

  /* ---------------------------------------------------------- v7: revisit, swath, constellations (R4b §0 and §11.3) */
  /** Elevation (deg) seen from a target lying on the edge of a nadir-centred swath of swathKm: the target is inside
   * the swath when the satellite is above this elevation (spherical Earth; same formula as GLRadio.elevationFromCentralAngle). */
  function elevationForSwath(hKm, swathKm) {
    const lam = (swathKm / 2) / RE;
    return Math.atan2(Math.cos(lam) - RE / (RE + hKm), Math.sin(lam)) * R2D;
  }
  /** Mean revisit (days) of one satellite over a latitude: T = 2 pi R cos(lat) / (revs per day x swath x dirs).
   * dirs = 1 for an optical camera (only the daylight passes count), 2 for a thermal or radio sensor (day and night).
   * Mean value only: no clouds, no orbit phasing, swath much smaller than the circumference (R4b §0). */
  function revisitDays(hKm, swathKm, latDeg, dirs = 1) {
    if (!(swathKm > 0)) return Infinity;
    return 2 * Math.PI * RE * Math.cos(latDeg * D2R) / (P.revsPerDay(hKm) * swathKm * (dirs || 1));
  }

  /** Points used as targets (towns as proxies of river gauges or sea areas: their exact positions are not published). */
  const TARGETS = Object.freeze({
    podor: { name: 'Podor', lat: 16.65, lon: -14.96 },
    bakel: { name: 'Bakel', lat: 14.90, lon: -12.46 },
    langue: { name: 'Langue de Barbarie', lat: 15.92, lon: -16.50 },
    pikine: { name: 'Pikine', lat: 14.75, lon: -17.39 },
  });
  /** River points of FLEUVE (R4b §3.5): Saint-Louis, Podor, Matam, Bakel, Kédougou. */
  const RIVER = Object.freeze(['saintlouis', 'podor', 'matam', 'bakel', 'kedougou']);
  function place(t) { return typeof t === 'string' ? (PLACES[t] || TARGETS[t] || null) : t; }

  /**
   * Waits between contacts of N satellites with a set of targets (any target in view counts).
   * mode 'plane': N satellites phased evenly in one plane; mode 'raan': N planes whose nodes are dRaanDeg apart
   * (for a sun-synchronous orbit: different local times). targets: place ids or { lat, lon }. incDeg null = sun-synchronous.
   * Returns { maxGapH, meanGapH, contactsPerDay, minutesPerDay, contacts } (overlapping passes merged).
   * dayOnly (v7, optional, for an optical camera): true or { ltanH = 22.5, fromH = 6, toH = 18 }. A contact is kept when the
   * local mean solar time at the target, at the middle of the contact, lies in [fromH, toH). The Sun is placed from the
   * local time of the ascending node ltanH of the first plane (node longitude 0 at t = 0; 22.5 h = descending node at
   * 10:30, hypothesis H) and moves at the mean solar rate. Without dayOnly the result is unchanged; with it the result
   * also carries dayOnly: { ltanH, fromH, toH, removed }.
   */
  /** Local mean solar time (h, 0-24) at lonDeg, tS seconds after t = 0, when the ascending node of longitude 0 at t = 0
   * has the local time ltanH (same frame as simulatePasses: node longitude in the Earth-fixed frame). */
  function localSolarTimeH(lonDeg, tS, ltanH) {
    const lonSun = -(ltanH - 12) * 15 - (OMEGA_E - SSO_RATE) * tS * R2D;
    const h = 12 + (lonDeg - lonSun) / 15;
    return ((h % 24) + 24) % 24;
  }
  function constellationGaps({ hKm, incDeg = null, N = 1, mode = 'plane', dRaanDeg, targets, target, minEl = MIN_EL_OBSTACLES, days = 6, stepS = 20, dayOnly = null }) {
    const list = (targets || (target ? [target] : [])).map(place).filter(Boolean);
    if (!list.length) throw new Error('constellationGaps: no known target');
    const inc = incDeg == null ? ssoInclination(hKm) : incDeg;
    const dR = dRaanDeg == null ? 360 / N : dRaanDeg;
    let all = [];
    for (let k = 0; k < N; k++) {
      const o = { hKm, incDeg: inc, stations: list.map(t => ({ lat: t.lat, lon: t.lon, minEl })), days, stepS };
      if (mode === 'raan') o.raan0 = dR * k * D2R; else o.u0 = 2 * Math.PI * k / N;
      all = all.concat(simulatePasses(o).passes);
    }
    all.sort((a, b) => a.start - b.start);
    let m = [];
    for (const p of all) { const last = m[m.length - 1]; if (last && p.start <= last.end) last.end = Math.max(last.end, p.end); else m.push({ start: p.start, end: p.end }); }
    let day = null;
    if (dayOnly) {
      const o = dayOnly === true ? {} : dayOnly;
      day = { ltanH: o.ltanH == null ? 22.5 : o.ltanH, fromH: o.fromH == null ? 6 : o.fromH, toH: o.toH == null ? 18 : o.toH, removed: 0 };
      const lon = list.reduce((s, t) => s + t.lon, 0) / list.length;   // one target in practice; mean longitude otherwise
      const kept = m.filter(c => { const h = localSolarTimeH(lon, (c.start + c.end) / 2, day.ltanH); return h >= day.fromH && h < day.toH; });
      day.removed = m.length - kept.length; m = kept;
    }
    const gaps = [];
    for (let i = 1; i < m.length; i++) gaps.push(m[i].start - m[i - 1].end);
    const total = days * 86400;
    const maxGap = gaps.length ? Math.max(...gaps) : total;
    const meanGap = gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : total;
    return { maxGapH: maxGap / 3600, meanGapH: meanGap / 3600, contactsPerDay: m.length / days,
      minutesPerDay: m.reduce((s, p) => s + p.end - p.start, 0) / 60 / days, contacts: m, incDeg: inc, ...(day ? { dayOnly: day } : {}) };
  }

  /**
   * Generic one-way radio link (e.g. ground sensor -> satellite uplink), free space + fixed losses.
   * Eb/N0 = P_tx + G_tx + G_rx - L_fs - L - 10 log(k T) - 10 log(Rb). Required: threshold + margin of physics.LINK (12 + 3 dB).
   * { el (deg), hKm, txW, gtx = 0, grx = 0 (dBi), fMHz, tsysK, rb (bit/s), lossDb = 3.5 (polarisation 3 + atmosphere 0.5) }.
   */
  function uplinkBudget({ el, hKm, txW, gtx = 0, grx = 0, fMHz, tsysK, rb, lossDb = P.LINK.lpol + P.LINK.latm, thresholdDb = P.LINK.threshold, marginDb = P.LINK.margin }) {
    const dKm = P.slantRange(el, hKm), fsplDb = P.fspl(dKm, fMHz);
    const prxDbw = 10 * Math.log10(txW) + gtx + grx - fsplDb - lossDb;
    const cn0 = prxDbw - (P.C.BOLTZMANN_DBW + 10 * Math.log10(tsysK));
    const ebn0 = cn0 - 10 * Math.log10(rb);
    const need = thresholdDb + marginDb;
    return { dKm, fsplDb, prxDbm: prxDbw + 30, cn0, ebn0, need, margin: ebn0 - need };
  }

  /* ---------------------------------------------------------- energy */
  /** Number of cells lit as if facing the Sun, averaged over attitude.
   * No pointing (tumbling or random attitude): Cauchy's theorem, the mean projected area of a convex body is
   * its surface / 4, so body-mounted cells count for bodyCells / 4.
   * Wings: two deployed panels as large as the biggest face, and the satellite keeps them facing the Sun:
   * big face + 2 wings fully lit. */
  function litCells(size, wings) {
    const s = SIZES[size] || SIZES['1U'];
    return wings ? 3 * s.bigFace : s.bodyCells / 4;
  }
  /** Electrical power (W) while in sunlight, orbit-average over attitude. */
  function panelPeakW(size, wings) { return litCells(size, wings) * CELL.areaM2 * SOLAR_CONSTANT * CELL.efficiency; }

  /* ---------------------------------------------------------- radio */
  const BITRATES = [1200, 2400, 4800, 9600, 19200, 38400];
  function eirpDbw(eirpW) { return 10 * Math.log10(eirpW); }
  /** Lowest elevation (deg) where the downlink closes with margin, or null if never. */
  function linkMinElevation(hKm, radio, ant = 'fixed', env = 'quiet') {
    const over = { rb: radio.rb, eirp: eirpDbw(radio.eirpW) };
    const m = el => P.linkBudget(el, hKm, ant, env, over).margin;
    if (m(90) < 0) return null;
    if (m(0) >= 0) return 0;
    let lo = 0, hi = 90;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (m(mid) >= 0) hi = mid; else lo = mid; }
    return hi;
  }

  /* ---------------------------------------------------------- payloads */
  const PAYLOADS = Object.freeze({
    camera: { label: 'Caméra (images de la Terre)', short: 'Caméra' },
    relay: { label: 'Relais de données de capteurs au sol', short: 'Relais de capteurs' },
    ais: { label: 'Récepteur AIS (messages des navires)', short: 'Récepteur AIS' },
    broadcast: { label: 'Diffusion d\'alertes vers des récepteurs', short: 'Diffusion d\'alertes' },
    beacon: { label: 'Balise de télémesure (comme GaindéSat-1A)', short: 'Balise' },
  });
  /** Bytes produced per day by the payload (what must come down to the ground). */
  function payloadBytesPerDay(pl) {
    if (pl.type === 'camera') return pl.imagesPerDay * pl.px * pl.px * pl.bands * (pl.bits || 8) / 8;
    return (pl.messagesPerDay || 0) * (pl.bytesPerMsg || 0);
  }
  function cameraInfo(pl, hKm) {
    const gsd = P.gsd(hKm, pl.pixelUm, pl.focalMm);
    return { gsdM: gsd, swathKm: gsd * pl.px / 1000 };
  }

  /* ---------------------------------------------------------- lifetime, anchored on GaindéSat-1A */
  /** track: [{ epoch, alt }] in time order (window.GL_TLES). */
  function lifetimeAnchor(track, hKm) {
    if (!track || !track.length) return null;
    const t = s => Date.parse(s);
    const first = track[0], last = track[track.length - 1];
    const totalDays = (t(last.epoch) - t(first.epoch)) / 86400000;
    if (hKm >= first.alt) return { kind: 'above', startAlt: first.alt, days: totalDays, reentry: last.epoch };
    const hit = track.find(p => p.alt <= hKm);
    if (!hit) return { kind: 'below', days: 0, at: last.epoch, reentry: last.epoch };
    return { kind: 'inside', at: hit.epoch, alt: hit.alt, days: (t(last.epoch) - t(hit.epoch)) / 86400000, reentry: last.epoch };
  }

  /* ---------------------------------------------------------- stations (approximate coordinates of the 14 regional capitals) */
  const PLACES = Object.freeze({
    dakar: { name: 'Dakar', lat: 14.69, lon: -17.45 }, thies: { name: 'Thiès', lat: 14.79, lon: -16.93 },
    diourbel: { name: 'Diourbel', lat: 14.65, lon: -16.23 }, fatick: { name: 'Fatick', lat: 14.34, lon: -16.41 },
    kaolack: { name: 'Kaolack', lat: 14.15, lon: -16.07 }, kaffrine: { name: 'Kaffrine', lat: 14.11, lon: -15.55 },
    kolda: { name: 'Kolda', lat: 12.89, lon: -14.94 }, kedougou: { name: 'Kédougou', lat: 12.56, lon: -12.18 },
    louga: { name: 'Louga', lat: 15.62, lon: -16.22 }, matam: { name: 'Matam', lat: 15.66, lon: -13.26 },
    saintlouis: { name: 'Saint-Louis', lat: 16.03, lon: -16.49 }, sedhiou: { name: 'Sédhiou', lat: 12.71, lon: -15.56 },
    tambacounda: { name: 'Tambacounda', lat: 13.77, lon: -13.67 }, ziguinchor: { name: 'Ziguinchor', lat: 12.56, lon: -16.27 },
    merkayar: { name: 'En mer, au large de Kayar', lat: 15.10, lon: -17.40, sea: true },
    merjoal: { name: 'En mer, au large de Joal', lat: 14.10, lon: -17.10, sea: true },
  });

  /* ---------------------------------------------------------- full evaluation */
  function defaults() {
    return {
      name: 'Mon satellite', need: 'libre', needText: '', goal: '',
      payload: { type: 'camera', pixelUm: 5.5, focalMm: 120, px: 1024, bands: 3, bits: 8, imagesPerDay: 4, powerW: 2, dutyPct: 10, targetM: 100, messagesPerDay: 200, bytesPerMsg: 40 },
      orbit: { hKm: 500, sso: true, incDeg: 97.4 },
      size: '3U', wings: false, platformW: 1, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 4 },
      ground: { stations: ['dakar'], ant: 'fixed', env: 'city' },
      latencyH: 0,
    };
  }
  /** Fill missing fields so old saved projects keep working. */
  function normalize(d) {
    const base = defaults(), out = Object.assign({}, base, d || {});
    for (const k of ['payload', 'orbit', 'radio', 'ground']) out[k] = Object.assign({}, base[k], (d || {})[k]);
    if (!SIZES[out.size]) out.size = '3U';
    if (!PAYLOADS[out.payload.type]) out.payload.type = 'camera';
    if (!Array.isArray(out.ground.stations)) out.ground.stations = ['dakar'];
    out.ground.stations = out.ground.stations.filter(s => PLACES[s]);
    return out;
  }

  function evaluate(design, track, opts = {}) {
    const d = normalize(design);
    const h = d.orbit.hKm, inc = d.orbit.sso ? ssoInclination(h) : d.orbit.incDeg;
    const periodMin = P.period(h) / 60;
    const eclipse = P.eclipseFraction(h, 0);
    const shadowMin = eclipse * periodMin;
    const size = SIZES[d.size];
    const pl = d.payload;

    // radio and passes
    const stationsAll = d.ground.stations.map(id => PLACES[id]);
    const perStation = stationsAll.map(s => {
      const env = s.sea ? 'quiet' : d.ground.env;
      const minLink = linkMinElevation(h, d.radio, d.ground.ant, env);
      return { name: s.name, lat: s.lat, lon: s.lon, sea: !!s.sea, minLink, minEl: minLink == null ? null : Math.max(minLink, MIN_EL_OBSTACLES) };
    });
    const usable = perStation.filter(s => s.minEl != null && s.minEl < 90);
    const geo = simulatePasses({ hKm: h, incDeg: inc, stations: stationsAll.map(s => ({ lat: s.lat, lon: s.lon, minEl: MIN_EL_OBSTACLES })), days: opts.days || 4 });
    const link = usable.length ? simulatePasses({ hKm: h, incDeg: inc, stations: usable, days: opts.days || 4 }) : { passes: [], passesPerDay: 0, minutesPerDay: 0, meanPassMin: 0, maxGapH: (opts.days || 4) * 24 };
    const downBytes = link.minutesPerDay * 60 * d.radio.rb / 8;
    const needBytes = payloadBytesPerDay(pl);

    // energy
    const txFrac = Math.min(1, link.minutesPerDay / 1440);
    const loadW = d.platformW + pl.powerW * (pl.dutyPct / 100) + d.radio.txW * txFrac;
    const peakW = panelPeakW(d.size, d.wings);
    const eb = P.energyBalance(h, peakW, loadW, 0, 1); // attitude already averaged in panelPeakW
    const ratio = eb.consumedWh > 0 ? eb.producedWh / eb.consumedWh : Infinity;

    // camera
    const cam = pl.type === 'camera' ? cameraInfo(pl, h) : null;
    const life = lifetimeAnchor(track, h);

    const checks = [];
    const add = (id, status, title, text) => checks.push({ id, status, title, text });
    add('energie', ratio >= ENERGY_MARGIN ? 'ok' : ratio >= 1 ? 'warn' : 'ko', 'Énergie', { ratio, producedWh: eb.producedWh, consumedWh: eb.consumedWh, loadW, peakW });
    add('liaison', usable.length ? 'ok' : 'ko', 'Liaison radio', { best: usable.length ? Math.min(...usable.map(s => s.minLink)) : null });
    const dataRatio = needBytes > 0 ? downBytes / needBytes : Infinity;
    add('donnees', !usable.length ? 'ko' : dataRatio >= 1 ? 'ok' : dataRatio >= 0.5 ? 'warn' : 'ko', 'Données par jour', { downBytes, needBytes, ratio: dataRatio });
    if (cam) {
      const fits = pl.focalMm <= size.lengthMm;
      const st = !fits ? 'ko' : cam.gsdM * PIXELS_ON_TARGET <= pl.targetM ? 'ok' : cam.gsdM <= pl.targetM ? 'warn' : 'ko';
      add('image', st, 'Résolution de l\'image', { gsdM: cam.gsdM, swathKm: cam.swathKm, fits, lengthMm: size.lengthMm, targetM: pl.targetM });
    }
    if (d.latencyH > 0) add('delai', link.maxGapH <= d.latencyH ? 'ok' : link.maxGapH <= d.latencyH * 1.5 ? 'warn' : 'ko', 'Attente entre deux contacts', { maxGapH: link.maxGapH, wantedH: d.latencyH });
    let lifeSt = 'ok';
    if (life && life.kind !== 'above' && life.days < d.monthsWanted * 30.44) lifeSt = life.days < d.monthsWanted * 30.44 * 0.5 ? 'ko' : 'warn';
    add('vie', lifeSt, 'Durée de vie en orbite', { life, monthsWanted: d.monthsWanted });

    return {
      design: d, inc, periodMin, revsPerDay: P.revsPerDay(h), speed: P.circularSpeed(h), eclipse, shadowMin, size, peakW, loadW, energy: eb,
      perStation, geo, link, downBytes, needBytes, cam, life, checks,
      viable: checks.every(c => c.status !== 'ko'), perfect: checks.every(c => c.status === 'ok'),
    };
  }

  /* ---------------------------------------------------------- example projects (missions.html -> atelier.html?from=…) */
  // Real missions: only sourced values (1A orbit from its first TLE, radio from SunuGround) ; every other value is an
  // atelier hypothesis and is labelled as such on the pages.
  const PRESETS = {
    'gaindesat-1a': { name: 'GaindéSat-1A (reconstitution)', need: 'formation', goal: 'Collecter des données environnementales et former des ingénieurs.',
      payload: { type: 'beacon', messagesPerDay: 300, bytesPerMsg: 158, powerW: 0.2, dutyPct: 100 },
      orbit: { hKm: 504, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 }, ground: { stations: ['dakar'], ant: 'fixed', env: 'city' } },
    'gaindesat-1b': { name: 'GaindéSat-1B (hypothèses)', need: 'formation', goal: 'Prendre le relais de 1A, assemblé au Sénégal.',
      payload: { type: 'beacon', messagesPerDay: 300, bytesPerMsg: 158, powerW: 0.2, dutyPct: 100 },
      orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 }, ground: { stations: ['dakar'], ant: 'yagi', env: 'city' } },
    constellation: { name: 'Un satellite de la constellation (hypothèses)', need: 'peche', goal: 'Repérer les navires au large et vérifier leurs messages AIS.',
      payload: { type: 'ais', messagesPerDay: 20000, bytesPerMsg: 32, powerW: 2, dutyPct: 100 },
      orbit: { hKm: 550, sso: true }, size: '6U', wings: true, platformW: 3, monthsWanted: 36,
      radio: { eirpW: 2, rb: 38400, txW: 8 }, ground: { stations: ['dakar', 'saintlouis', 'ziguinchor'], ant: 'yagi', env: 'quiet' } },
    ndox: { name: 'Ndox, pluie et cultures', need: 'agriculture', goal: 'Suivre la levée du mil après les premières pluies.',
      payload: { type: 'camera', pixelUm: 5.5, focalMm: 200, px: 1024, bands: 1, bits: 8, imagesPerDay: 3, powerW: 4, dutyPct: 5, targetM: 100 },
      orbit: { hKm: 550, sso: true }, size: '3U', wings: true, platformW: 1.5, monthsWanted: 24,
      radio: { eirpW: 2, rb: 38400, txW: 8 }, ground: { stations: ['dakar', 'kaolack', 'tambacounda'], ant: 'yagi', env: 'quiet' } },
    gaal: { name: 'Gaal, alertes pour pirogues', need: 'mer', goal: 'Porter le bulletin météo du jour jusqu\'aux pirogues hors de portée du téléphone.',
      payload: { type: 'broadcast', messagesPerDay: 8, bytesPerMsg: 200, powerW: 0.5, dutyPct: 100 },
      orbit: { hKm: 600, sso: false, incDeg: 20 }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 24,
      radio: { eirpW: 0.8, rb: 1200, txW: 2 }, ground: { stations: ['merkayar', 'merjoal'], ant: 'fixed', env: 'quiet' }, latencyH: 14 },
    lycees: { name: 'Réseau des lycées', need: 'education', goal: 'Que chaque région écoute et décode elle-même les satellites.',
      payload: { type: 'beacon', messagesPerDay: 1000, bytesPerMsg: 158, powerW: 0.2, dutyPct: 100 },
      orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 },
      ground: { stations: ['dakar', 'thies', 'diourbel', 'fatick', 'kaolack', 'kaffrine', 'kolda', 'kedougou', 'louga', 'matam', 'saintlouis', 'sedhiou', 'tambacounda', 'ziguinchor'], ant: 'fixed', env: 'city' } },

    // v7 imagined missions of R4b (« Projet imaginé »). Values are R4b hypotheses; the wait between contacts is judged
    // by GLReq on the mission's requirements (one satellite alone fails it: that is the lesson), not here (latencyH: 0),
    // so that every template opens viable.
    fleuve: { name: 'FLEUVE, alerte crues du fleuve Sénégal', need: 'eau', goal: 'Relayer les relevés des stations hydrométriques du fleuve sans déplacer de lecteur.',
      payload: { type: 'relay', messagesPerDay: 56 * 24, bytesPerMsg: 32, powerW: 0.5, dutyPct: 100 },
      orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 24,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 }, ground: { stations: ['dakar', 'saintlouis', 'matam'], ant: 'yagi', env: 'quiet' } },
    pikine: { name: 'PIKINE, niveau d\'eau des bassins', need: 'eau', goal: 'Relayer des capteurs de niveau d\'eau posés dans les bassins de rétention.',
      payload: { type: 'relay', messagesPerDay: 40 * 96, bytesPerMsg: 24, powerW: 0.5, dutyPct: 100 },
      orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 }, ground: { stations: ['dakar'], ant: 'yagi', env: 'city' } },
    air: { name: 'AIR, brume sèche et santé', need: 'sante', goal: 'Relayer les capteurs de poussière de 30 lycées.',
      payload: { type: 'relay', messagesPerDay: 30 * 48, bytesPerMsg: 24, powerW: 0.5, dutyPct: 100 },
      orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
      radio: { eirpW: 0.8, rb: 2400, txW: 2 }, ground: { stations: ['dakar'], ant: 'yagi', env: 'city' } },
    // LANGUE: sober variant that fits a UHF downlink (one panchromatic image a day); the 4-band 4 096 px imager of
    // R4b §9.2 needs an S-band downlink, which the atelier does not model yet.
    langue: { name: 'LANGUE, trait de côte de Saint-Louis', need: 'cote', goal: 'Suivre le recul du trait de côte de la Langue de Barbarie.',
      payload: { type: 'camera', pixelUm: 3.45, focalMm: 330, px: 2048, bands: 1, bits: 8, imagesPerDay: 1, powerW: 5.8, dutyPct: 3, targetM: 26 },
      orbit: { hKm: 550, sso: true }, size: '6U', wings: true, platformW: 4, monthsWanted: 36,
      radio: { eirpW: 2, rb: 38400, txW: 8 }, ground: { stations: ['dakar', 'saintlouis', 'ziguinchor'], ant: 'yagi', env: 'quiet' } },
    // FEUX: thermal imager of the CIRiS class (R4b §8); the atelier shows why one satellite is far from a 6 h revisit.
    feux: { name: 'FEUX, imageur thermique', need: 'feux', goal: 'Voir les feux de brousse de Tambacounda, Kédougou et Kolda.',
      payload: { type: 'camera', pixelUm: 17, focalMm: 51, px: 640, bands: 1, bits: 14, imagesPerDay: 8, powerW: 10, dutyPct: 8, targetM: 600 },
      orbit: { hKm: 550, sso: true }, size: '6U', wings: true, platformW: 4, monthsWanted: 36,
      radio: { eirpW: 2, rb: 38400, txW: 8 }, ground: { stations: ['dakar', 'tambacounda', 'kedougou'], ant: 'yagi', env: 'quiet' } },
  };
  function fromPreset(id) { return PRESETS[id] ? normalize(JSON.parse(JSON.stringify(PRESETS[id]))) : null; }

  return {
    J2, OMEGA_E, SIZES, CELL, BITRATES, PAYLOADS, PLACES, PRESETS, MIN_EL_OBSTACLES, ENERGY_MARGIN, PIXELS_ON_TARGET,
    nodalRate, ssoInclination, trackShiftKm, simulatePasses, litCells, panelPeakW, eirpDbw, linkMinElevation,
    payloadBytesPerDay, cameraInfo, lifetimeAnchor, defaults, normalize, evaluate, fromPreset,
    // v7 (lot B)
    circularPosition, elevationForSwath, revisitDays, constellationGaps, localSolarTimeH, uplinkBudget, TARGETS, RIVER, place,
  };
});
