/* SenSpaceLab — quantitative remote sensing: pixel, swath, time to cover a region, data volume, reflectance
 * (pure, testable). Lesson D8 « Télédétection quantitative : résolution, fauchée, revisite » (lot cours-d1). No DOM.
 * UMD: window.GLImaging in the browser (needs GLPhysics and GLMission first), module.exports in Node.
 *
 *   swathKm(hKm, pixelUm, focalMm, px)       swath of a push-broom or frame camera: px × GSD (same as GLMission.cameraInfo)
 *   ewWidthFactor(incDeg, latDeg)            1 / cos β: east-west width of a swath crossing latitude φ, β = track azimuth
 *                                             from the meridian, sin β = cos i / cos φ (spherical Earth)
 *   shiftDeg(hKm, incDeg)                    westward shift (deg of longitude) of the track between two consecutive
 *                                             orbits: (ω_E − dΩ/dt) T (GLMission.OMEGA_E, nodalRate)
 *   REGIONS.arachide                         a box drawn on the regional capitals of Thiès, Diourbel, Fatick, Kaolack and
 *                                             Kaffrine (GLMission.PLACES): a stand-in for the groundnut basin, not its border
 *   region(id) -> { lonW, lonE, lat, name }
 *   cover({ hKm, swathKm, region, lon0, maxDays })  -> { days, orbits, strips: [{ k, day, lon }] }
 *       one descending (daylight) crossing per orbit; each covers ±swath/2 (east-west, with ewWidthFactor) around its
 *       longitude; days = time of the first orbit after which the region's longitudes are all covered (Infinity if not
 *       within maxDays). lon0: longitude of the first crossing (default: the west edge of the region).
 *   coverDays(hKm, swathKm, regionId, stat)  stat 'phase0' (lon0 = west edge), 'worst' or 'mean' over 48 starting phases
 *   downlinkMinutes(bytes, rbBps)            minutes of contact needed to bring bytes down at rb bit/s (no overhead)
 *   presetRb(id)                             downlink bit rate of an Atelier template (bit/s)
 *   bytesPerDay(payload)                     GLMission.payloadBytesPerDay (raw: no compression)
 *   toaReflectance(L, eSun, szaDeg, dAU)     ρ = π L d² / (E_sun cos θs): radiance (W m⁻² sr⁻¹ µm⁻¹) -> top-of-atmosphere
 *                                             reflectance (level 1C); level 2A also removes the atmosphere (not modelled)
 * Hypotheses (H): circular sun-synchronous orbit, no clouds, nadir pointing, no off-nadir tilt, swath flat on the ground.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const P = node ? require('./physics.js') : root.GLPhysics;
  const M = node ? require('./mission.js') : root.GLMission;
  const api = factory(P, M);
  if (node) module.exports = api; else root.GLImaging = api;
})(typeof self !== 'undefined' ? self : this, function (P, M) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, RE = P.C.R_EARTH;

  function swathKm(hKm, pixelUm, focalMm, px) { return P.gsd(hKm, pixelUm, focalMm) * px / 1000; }
  function ewWidthFactor(incDeg, latDeg) {
    const s = Math.cos(incDeg * D2R) / Math.cos(latDeg * D2R);
    return 1 / Math.sqrt(Math.max(1e-6, 1 - s * s));
  }
  function shiftDeg(hKm, incDeg) { return (M.OMEGA_E - M.nodalRate(hKm, incDeg)) * P.period(hKm) * R2D; }

  const REGIONS = { arachide: { name: 'Bassin arachidier (capitales régionales de Thiès à Kaffrine)', ids: ['thies', 'diourbel', 'fatick', 'kaolack', 'kaffrine'] } };
  function region(id) {
    const r = typeof id === 'object' && id ? id : REGIONS[id || 'arachide'];
    if (r.lonW != null) return r;
    const p = r.ids.map(k => M.PLACES[k]);
    return { name: r.name, lonW: Math.min(...p.map(x => x.lon)), lonE: Math.max(...p.map(x => x.lon)), lat: p.reduce((s, x) => s + x.lat, 0) / p.length };
  }

  function cover(o) {
    const reg = region(o.region), h = o.hKm, inc = o.incDeg || M.ssoInclination(h);
    const T = P.period(h), dl = shiftDeg(h, inc);
    const half = (o.swathKm / 2) / (RE * Math.cos(reg.lat * D2R)) * R2D * ewWidthFactor(inc, reg.lat);
    const maxOrbits = Math.ceil((o.maxDays || 60) * 86400 / T);
    const lon0 = o.lon0 == null ? reg.lonW : o.lon0;
    // the region's width is cut in NB bins (degrees east of lonW); a bin is covered when a swath spans its centre
    const W = reg.lonE - reg.lonW, NB = 1000, bins = new Uint8Array(NB), strips = [];
    let left = NB;
    const wrap = x => ((x - reg.lonW + 180) % 360 + 360) % 360 - 180;   // longitude relative to the west edge, in [-180, 180)
    for (let k = 0; k < maxOrbits; k++) {
      const lon = lon0 - k * dl, c = wrap(lon);
      const a = Math.max(0, c - half), b = Math.min(W, c + half);
      if (b > a) {
        strips.push({ k, day: k * T / 86400, lon: reg.lonW + c, a, b });
        for (let j = Math.max(0, Math.ceil(a / W * NB - 0.5)); j < NB && (j + 0.5) / NB * W <= b; j++) if (!bins[j]) { bins[j] = 1; left--; }
        if (!left) return { days: (k + 1) * T / 86400, orbits: k + 1, strips, half, shift: dl, region: reg };
      }
    }
    return { days: Infinity, orbits: maxOrbits, strips, half, shift: dl, region: reg };
  }
  function coverDays(hKm, swathKm, regionId = 'arachide', stat = 'phase0', maxDays = 60) {
    if (stat === 'phase0') return cover({ hKm, swathKm, region: regionId, maxDays }).days;
    const reg = region(regionId), dl = shiftDeg(hKm, M.ssoInclination(hKm)), N = 48, d = [];
    for (let k = 0; k < N; k++) d.push(cover({ hKm, swathKm, region: regionId, maxDays, lon0: reg.lonW - dl * k / N }).days);
    return stat === 'worst' ? Math.max(...d) : d.reduce((s, x) => s + x, 0) / N;
  }
  function downlinkMinutes(bytes, rbBps) { return bytes * 8 / rbBps / 60; }
  function bytesPerDay(payload) { return M.payloadBytesPerDay(payload); }
  /** Downlink bit rate of an Atelier template (GLMission.PRESETS[id].radio.rb), for a lesson that quotes it. */
  function presetRb(id) { const p = M.PRESETS[id]; return p && p.radio ? p.radio.rb : NaN; }
  function toaReflectance(L, eSun, szaDeg, dAU = 1) { return Math.PI * L * dAU * dAU / (eSun * Math.cos(szaDeg * D2R)); }

  return { swathKm, ewWidthFactor, shiftDeg, REGIONS, region, cover, coverDays, downlinkMinutes, bytesPerDay, presetRb, toaReflectance };
});
