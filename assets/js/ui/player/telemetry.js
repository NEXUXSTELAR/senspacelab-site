/* SenSpaceLab — GLTelemetry: the replayed telemetry of a mission (plan v7 §4.1, §9.2 A14; contract §8.3).
 * Rebuilt from the v4 home panel (docs/v7/archives/brouillon-3-12/home-v4.js, function telem) and the A8 replay
 * (sims/gaindesat.js): SGP4 (satellite.js 5.0.0) on the real TLE history of GaindéSat-1A (data/mission_data.js),
 * always the latest TLE that is not after the displayed date (GLReplayClock.tleAt), sunlight from GLReplayClock
 * (same Sun as the scene). It is ALWAYS a replay, never presented as live.
 *
 *   GLTelemetry.create({ source: 'tle'|'design'|'none', tles?, beacons?, design?, stations? })
 *     -> { at(date) -> state, channels(), source, replay: true, span: { start, end }, nextChange(t, dir) }
 *     state: { date, available, ageDays, tleEpoch, lat, lon, altKm, speedKms, sunlit, contacts: [ids], elevations,
 *              batteryV?: { value, mark: 'S', date }, method, mark: 'C'|'H', reason? }
 *   GLTelemetry.format : French formatting at the precision of the plan (§4.1, jury J2 T4):
 *     lat/lon to 0.1°, altitude to the km, time to the minute, TLE age to 0.1 day.
 *   GLTelemetry.panel(host, opts) -> { el, update(state), setPlaying(bool), dispose() }   (browser only)
 *
 * Pure parts (create, format) run under Node for tests/unit/replayclock.test.js.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLTelemetry = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, DAY = 86400000, MU = 398600.4418, RE = 6378.137, J2 = 1.08262668e-3;
  const NB = ' ', NNB = ' ';
  const toMs = d => (d instanceof Date ? d.getTime() : typeof d === 'string' ? Date.parse(d) : +d);

  function lib(name, path) {
    if (root && root[name]) return root[name];
    if (typeof module === 'object' && module.exports && typeof require === 'function') return require(path);
    return null;
  }
  const clock = () => lib('GLReplayClock', '../../core/replayclock.js');
  const sgp4 = () => (root && root.satellite) || (typeof module === 'object' && typeof require === 'function' ? require('../../../vendor/satellite.min.js') : null);

  /* ---------------------------------------------------------- stations seen from the satellite */
  function elevation(st, lat, lon, altKm) {
    const RC = clock();
    const s = RC.ecef(st.lat, st.lon, 0.02), p = RC.ecef(lat, lon, altKm);
    const dx = p.x - s.x, dy = p.y - s.y, dz = p.z - s.z, d = Math.hypot(dx, dy, dz);
    const la = st.lat * D2R, lo = st.lon * D2R;
    const up = { x: Math.cos(la) * Math.cos(lo), y: Math.cos(la) * Math.sin(lo), z: Math.sin(la) };
    return Math.asin((dx * up.x + dy * up.y + dz * up.z) / d) * R2D;
  }
  const DEFAULT_STATIONS = [{ id: 'dakar', label: 'Dakar', lat: 14.69, lon: -17.45, minElDeg: 10 }];

  /* ---------------------------------------------------------- circular orbit with J2 (design source) */
  function gmstDeg(t) {
    const jd = t / DAY + 2440587.5, d = jd - 2451545.0, T = d / 36525;
    return ((280.46061837 + 360.98564736629 * d + 0.000387933 * T * T) % 360 + 360) % 360;
  }
  function designOrbit(design, RC) {
    const o = (design && design.orbit) || design || {};
    const hKm = +o.hKm || 500;
    const a = RE + hKm, n = Math.sqrt(MU / (a * a * a));                       // rad/s
    let inc = o.incDeg;
    if (o.sso !== false && (inc == null || o.sso === true)) {
      const target = 360 / 365.2422 / 86400 * D2R;                             // rad/s, Sun-synchronous drift
      inc = Math.acos(Math.max(-1, Math.min(1, -target / (1.5 * J2 * (RE / a) ** 2 * n)))) * R2D;
    }
    const epoch = o.epoch != null ? toMs(o.epoch) : Date.UTC(2025, 0, 1);
    let raan = o.raanDeg;
    if (raan == null) {                                                         // from the local time of the ascending node
      const ltan = o.ltanH != null ? +o.ltanH : 10.5;
      const sun = RC.sunAt(epoch);
      raan = gmstDeg(epoch) + sun.lon + (ltan - 12) * 15;
    }
    const raanDot = -1.5 * n * J2 * (RE / a) ** 2 * Math.cos(inc * D2R);        // rad/s
    const u0 = (o.argLatDeg || 0) * D2R;
    return { hKm, a, n, inc, raan: raan * D2R, raanDot, epoch, u0, assumed: { ltanH: o.ltanH == null && o.raanDeg == null } };
  }
  function designState(O, t) {
    const dt = (t - O.epoch) / 1000;
    const u = O.u0 + O.n * dt, W = O.raan + O.raanDot * dt, i = O.inc * D2R;
    const x = O.a * (Math.cos(W) * Math.cos(u) - Math.sin(W) * Math.sin(u) * Math.cos(i));
    const y = O.a * (Math.sin(W) * Math.cos(u) + Math.cos(W) * Math.sin(u) * Math.cos(i));
    const z = O.a * Math.sin(u) * Math.sin(i);
    const g = gmstDeg(t) * D2R;
    const xe = x * Math.cos(g) + y * Math.sin(g), ye = -x * Math.sin(g) + y * Math.cos(g);
    const lat = Math.atan2(z, Math.hypot(xe, ye)) * R2D;
    let lon = Math.atan2(ye, xe) * R2D; lon = ((lon + 540) % 360) - 180;
    return { lat, lon, altKm: O.hKm, speedKms: Math.sqrt(MU / O.a) };
  }

  /* ---------------------------------------------------------- the telemetry object */
  function create(opts) {
    const o = Object.assign({ source: 'tle' }, opts || {});
    const RC = clock();
    if (!RC) throw new Error('GLTelemetry needs GLReplayClock (assets/js/core/replayclock.js)');
    const stations = (o.stations || DEFAULT_STATIONS).map(s => Object.assign({ minElDeg: 10 }, s));
    const source = o.source;
    let tles = null, span = { start: null, end: null }, sat = null, recs = new Map(), O = null;
    let beacons = Array.isArray(o.beacons) ? o.beacons.map(b => ({ t: Date.parse(b[0]), v: b[2] })).filter(b => isFinite(b.t) && isFinite(b.v)).sort((a, b) => a.t - b.t) : null;

    if (source === 'tle') {
      tles = o.tles || (root && root.GL_TLES);
      sat = sgp4();
      if (!tles || !tles.length) throw new Error('GLTelemetry: source "tle" needs tles (GL_TLES)');
      if (!sat) throw new Error('GLTelemetry: source "tle" needs satellite.js (assets/vendor/satellite.min.js)');
      span = { start: Date.parse(tles[0].epoch), end: Date.parse(tles[tles.length - 1].epoch) };
    } else if (source === 'design') {
      O = designOrbit(o.design, RC);
      span = { start: o.start != null ? toMs(o.start) : O.epoch, end: o.end != null ? toMs(o.end) : O.epoch + 3 * DAY };
    }
    // A TLE is used for at most this long after its epoch; past the last TLE the satellite has re-entered (1A: 21/01/2026).
    const maxAfterLast = (o.maxAfterLastDays != null ? o.maxAfterLastDays : 0.25) * DAY;

    function rec(i) {
      if (!recs.has(i)) recs.set(i, sat.twoline2satrec(tles[i].l1, tles[i].l2));
      return recs.get(i);
    }
    function contactsAt(lat, lon, altKm) {
      const els = {}, ids = [];
      for (const s of stations) { const e = elevation(s, lat, lon, altKm); els[s.id] = e; if (e >= s.minElDeg) ids.push(s.id); }
      return { ids, els };
    }
    function battery(t) {
      if (!beacons || !beacons.length || t < beacons[0].t) return undefined;
      let lo = 0, hi = beacons.length - 1;
      if (t >= beacons[hi].t) lo = hi; else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (beacons[m].t <= t) lo = m; else hi = m; }
      const b = beacons[lo];
      return t - b.t <= DAY ? { value: b.v, mark: 'S', date: b.t } : undefined;
    }

    function at(date) {
      const t = toMs(date);
      const base = { date: t, replay: true, source, available: false };
      if (source === 'none') return Object.assign(base, { reason: 'unpublished' });
      if (source === 'design') {
        const p = designState(O, t);
        const c = contactsAt(p.lat, p.lon, p.altKm);
        return Object.assign(base, p, { available: true, ageDays: null, sunlit: RC.sunlit(p.lat, p.lon, p.altKm, t), contacts: c.ids, elevations: c.els, method: 'circular-j2', mark: 'H' });
      }
      const pick = RC.tleAt(tles, t);
      if (!pick) return Object.assign(base, { reason: 'before' });
      if (pick.index === tles.length - 1 && t - pick.epoch > maxAfterLast) return Object.assign(base, { reason: 'after', ageDays: pick.ageDays, tleEpoch: pick.epoch });
      let pv;
      try { pv = sat.propagate(rec(pick.index), new Date(t)); } catch (e) { pv = null; }
      if (!pv || !pv.position || typeof pv.position === 'boolean') return Object.assign(base, { reason: 'sgp4', ageDays: pick.ageDays, tleEpoch: pick.epoch });
      const gd = sat.eciToGeodetic(pv.position, sat.gstime(new Date(t)));
      const lat = gd.latitude * R2D, lon = sat.degreesLong(gd.longitude), altKm = gd.height;
      if (!isFinite(altKm) || altKm < 80) return Object.assign(base, { reason: 'sgp4', ageDays: pick.ageDays, tleEpoch: pick.epoch });
      const v = pv.velocity, c = contactsAt(lat, lon, altKm);
      const out = Object.assign(base, {
        available: true, ageDays: pick.ageDays, tleEpoch: pick.epoch, tleIndex: pick.index,
        lat, lon, altKm, speedKms: Math.hypot(v.x, v.y, v.z),
        sunlit: RC.sunlit(lat, lon, altKm, t), contacts: c.ids, elevations: c.els, method: 'SGP4', mark: 'C',
      });
      const b = battery(t); if (b) out.batteryV = b;
      return out;
    }

    /* next (dir = 1) or previous (dir = -1) change of sunlight or of contact, scanned on a 30 s grid then refined to 1 s */
    function nextChange(t0, dir, maxH) {
      const d = dir < 0 ? -1 : 1, step = 30000, lim = (maxH || 36) * 3600000;
      const key = s => (s.available ? (s.sunlit ? 'L' : 'D') + '|' + s.contacts.join(',') : 'X');
      let t = toMs(t0) + d * 1000, k0 = key(at(t));
      for (let k = step; k <= lim; k += step) {
        const tt = t + d * k, s = at(tt);
        if (key(s) !== k0) {
          let a = tt - d * step, b = tt;                       // a: old state, b: new state
          while (Math.abs(b - a) > 1000) { const m = Math.round((a + b) / 2); if (key(at(m)) === k0) a = m; else b = m; }
          const before = at(a), after = at(b);
          return { t: b, before, after, kind: describe(before, after, d) };
        }
      }
      return null;
    }
    function describe(before, after, d) {
      const prev = d > 0 ? before : after, next = d > 0 ? after : before;
      if (prev.available && next.available && prev.sunlit !== next.sunlit) return next.sunlit ? 'sun-out' : 'sun-in';
      const a = new Set(prev.contacts || []), b = new Set(next.contacts || []);
      for (const id of b) if (!a.has(id)) return 'aos:' + id;
      for (const id of a) if (!b.has(id)) return 'los:' + id;
      return 'change';
    }

    function channels() {
      const m = source === 'design' ? 'H' : 'C';
      return [
        { id: 'lat', label: 'Latitude', unit: '°', digits: 1, mark: m },
        { id: 'lon', label: 'Longitude', unit: '°', digits: 1, mark: m },
        { id: 'altKm', label: 'Altitude', unit: 'km', digits: 0, mark: m },
        { id: 'speedKms', label: 'Vitesse', unit: 'km/s', digits: 2, mark: m },
        { id: 'sunlit', label: 'Éclairement', unit: '', mark: 'C' },
        { id: 'contacts', label: 'Stations en vue', unit: '', mark: 'C' },
      ].concat(source === 'tle' ? [{ id: 'ageDays', label: 'Âge du TLE', unit: 'j', digits: 1, mark: 'C' }] : [])
       .concat(beacons ? [{ id: 'batteryV', label: 'Tension mesurée', unit: 'V', digits: 2, mark: 'S' }] : []);
    }

    return { at, channels, nextChange, source, replay: true, span, stations, tles, orbit: O };
  }

  /* ---------------------------------------------------------- French formatting (plan §4.1, J2 T4) */
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const pad = n => String(n).padStart(2, '0');
  const dec = (x, n) => x.toFixed(n).replace('.', ',').replace('-', '−');
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NNB); }
  const format = {
    num(x, n) { const s = dec(Math.abs(x), n || 0).split(','); return (x < 0 ? '−' : '') + group(s[0]) + (s[1] ? ',' + s[1] : ''); },
    day(t) { const d = new Date(toMs(t)); return d.getUTCDate() + NB + MONTHS[d.getUTCMonth()] + NB + d.getUTCFullYear(); },
    time(t) { const d = new Date(toMs(t)); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + NB + 'UTC'; },
    date(t) { return format.day(t) + ' · ' + format.time(t); },
    short(t) { const d = new Date(toMs(t)); return pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear(); },
    lat(x) { return dec(Math.abs(x), 1) + '°' + NB + (x >= 0 ? 'N' : 'S'); },
    lon(x) { return dec(Math.abs(x), 1) + '°' + NB + (x >= 0 ? 'E' : 'O'); },
    alt(x) { return format.num(Math.round(x)) + NB + 'km'; },
    speed(x) { return dec(x, 2) + NB + 'km/s'; },
    light(s) { return s ? 'au soleil' : 'à l’ombre'; },
    age(d) {
      const r = Math.round(d * 10) / 10;
      return 'TLE de' + NB + dec(r, 1) + NB + (r < 2 ? 'jour' : 'jours');
    },
    rate(r) { const a = Math.abs(r); return (r < 0 ? '−' : '') + '×' + format.num(a); },
  };

  /** The panel lines of the plan (§4.1), as plain text: used by the panel, the alt text of the stills and the tests. */
  function lines(state, opts) {
    const o = opts || {}, out = [];
    out.push('Rejeu · ' + format.date(state.date));
    if (state.available) {
      out.push(['lat ' + format.lat(state.lat), 'lon ' + format.lon(state.lon), 'alt ' + format.alt(state.altKm), format.speed(state.speedKms), format.light(state.sunlit)].join(' · '));
      if (state.method === 'SGP4') out.push(format.age(state.ageDays) + ' · position recalculée (SGP4) · ce n’est pas du direct');
      else out.push('orbite simulée (hypothèses) · ce n’est pas du direct');
    } else if (state.reason === 'unpublished') out.push('orbite non publiée');
    else if (state.reason === 'after') out.push('après la rentrée dans l’atmosphère : plus de position');
    else if (state.reason === 'before') out.push('avant le premier TLE publié : pas de position');
    else out.push('position indisponible');
    for (const x of o.others || []) out.push(x);
    return out;
  }

  /* ---------------------------------------------------------- the panel (browser) */
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  function panel(host, opts) {
    const o = Object.assign({ title: 'GaindéSat-1A', others: [], link: null, compact: false }, opts || {});
    const p = el('section', 'gl-telem' + (o.compact ? ' is-compact' : ''));
    p.setAttribute('aria-label', 'Télémétrie rejouée de ' + o.title);
    p.innerHTML =
      '<p class="gl-telem-head"><span class="gl-telem-tag">Rejeu</span><time class="gl-telem-date" data-t-date></time><span class="gl-telem-shift" data-t-shift hidden></span></p>' +
      '<dl class="gl-telem-grid" data-t-grid>' +
        '<div><dt>latitude</dt><dd data-t-lat>—</dd></div>' +
        '<div><dt>longitude</dt><dd data-t-lon>—</dd></div>' +
        '<div><dt>altitude</dt><dd data-t-alt>—</dd></div>' +
        '<div><dt>vitesse</dt><dd data-t-v>—</dd></div>' +
        '<div class="gl-telem-light"><dt>éclairement</dt><dd data-t-light><i class="gl-telem-sun" aria-hidden="true"></i><span>—</span></dd></div>' +
        '<div class="gl-telem-contact"><dt>Dakar</dt><dd data-t-contact>—</dd></div>' +
      '</dl>' +
      '<p class="gl-telem-empty" data-t-empty hidden></p>' +
      '<p class="gl-telem-meta" data-t-meta></p>' +
      (o.others || []).map(x => '<p class="gl-telem-other"><span class="gl-telem-dash" aria-hidden="true"></span>' + esc(x) + '</p>').join('') +
      '<div class="gl-telem-foot" data-t-foot></div>';
    host.appendChild(p);
    const q = s => p.querySelector(s);
    const f = { date: q('[data-t-date]'), shift: q('[data-t-shift]'), grid: q('[data-t-grid]'), lat: q('[data-t-lat]'), lon: q('[data-t-lon]'), alt: q('[data-t-alt]'), v: q('[data-t-v]'), light: q('[data-t-light]'), contact: q('[data-t-contact]'), meta: q('[data-t-meta]'), empty: q('[data-t-empty]'), foot: q('[data-t-foot]') };
    const contactBox = q('.gl-telem-contact');
    const firstStation = o.station || null;
    if (!firstStation) contactBox.hidden = true; else contactBox.querySelector('dt').textContent = firstStation.label;
    let last = {};
    const put = (node, key, text) => { if (last[key] !== text) { node.textContent = text; last[key] = text; } };

    function update(s) {
      if (!s) return;
      const d = new Date(s.date);
      if (last.dateIso !== d.toISOString().slice(0, 16)) { f.date.dateTime = d.toISOString().slice(0, 16) + 'Z'; last.dateIso = d.toISOString().slice(0, 16); }
      put(f.date, 'date', format.date(s.date));
      if (s.available) {
        f.grid.hidden = false; f.empty.hidden = true;
        put(f.lat, 'lat', format.lat(s.lat)); put(f.lon, 'lon', format.lon(s.lon));
        put(f.alt, 'alt', format.alt(s.altKm)); put(f.v, 'v', format.speed(s.speedKms));
        put(f.light.lastChild, 'light', format.light(s.sunlit));
        f.light.classList.toggle('is-shadow', !s.sunlit);
        if (firstStation) {
          const e = s.elevations && s.elevations[firstStation.id];
          put(f.contact, 'contact', s.contacts.indexOf(firstStation.id) >= 0 ? 'en vue · ' + dec(e, 0) + '°' : 'hors de vue');
          contactBox.classList.toggle('is-on', s.contacts.indexOf(firstStation.id) >= 0);
        }
        put(f.meta, 'meta', s.method === 'SGP4' ? format.age(s.ageDays) + ' · position recalculée (SGP4) · ce n’est pas du direct' : 'orbite simulée, hypothèses marquées H · ce n’est pas du direct');
      } else {
        f.grid.hidden = true; f.empty.hidden = false;
        put(f.empty, 'empty', s.reason === 'unpublished' ? 'Orbite non publiée : aucune position à rejouer.' : s.reason === 'after' ? (o.afterText || 'Après le dernier TLE publié : plus de position.') : s.reason === 'before' ? 'Avant le premier TLE publié : pas encore de position.' : 'Position indisponible à cette date.');
        put(f.meta, 'meta', s.reason === 'unpublished' ? 'rien n’est inventé · ce n’est pas du direct' : 'rejeu des TLE publiés · ce n’est pas du direct');
      }
    }
    function setShift(note) { f.shift.hidden = !note; f.shift.textContent = note ? '28 février' : ''; if (note) f.shift.title = note; }
    return { el: p, foot: f.foot, update, setShift, dispose() { p.remove(); } };
  }

  return { create, format, lines, panel, elevation, designOrbit, gmstDeg, DEFAULT_STATIONS };
});
