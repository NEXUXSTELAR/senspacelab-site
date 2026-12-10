/* SenSpaceLab — measuring on georeferenced satellite snapshots (La Carte, enquêtes).
 * No DOM. Classic <script> (window.GLMesure, file:// friendly) and CommonJS for the Node tests
 * (tests/unit/geomesure.test.js) and for tools/carte-extract.js, which builds data/enquetes-pixels.js.
 *
 * Images are equirectangular (EPSG:4326): pixel x is linear in longitude, pixel y linear in latitude,
 * over bbox [west, south, east, north]. Distances on a sphere of mean radius 6371.0 km.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMesure = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const D2R = Math.PI / 180;
  const R = 6371.0; // km, mean Earth radius (same value as GLPhysics.C.R_EARTH_MEAN)

  /** Great-circle distance in km (haversine). */
  function distanceKm(lat1, lon1, lat2, lon2) {
    const p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = (lon2 - lon1) * D2R;
    const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  /** Pixel grid of an equirectangular image. x, y in pixels (0,0 = top-left corner of the image). */
  function grid(bbox, width, height) {
    const [W, S, E, N] = bbox;
    const dLon = (E - W) / width, dLat = (N - S) / height;
    return {
      bbox, width, height, dLon, dLat,
      toLonLat: (x, y) => [W + x * dLon, N - y * dLat],
      toPx: (lon, lat) => [(lon - W) / dLon, (N - lat) / dLat],
      /** Size of one pixel centred on latitude lat: dx (east-west) and dy (north-south) in km, area in km². */
      pixelKm(lat) {
        const dy = R * dLat * D2R;
        const dx = R * Math.cos(lat * D2R) * dLon * D2R;
        return { dx, dy, area: cellAreaKm2(lat - dLat / 2, lat + dLat / 2, dLon) };
      },
    };
  }

  /** Exact area (km²) of a lat/lon cell on the sphere: R² · Δλ · (sin φ2 − sin φ1). */
  function cellAreaKm2(lat1, lat2, dLonDeg) {
    return R * R * dLonDeg * D2R * Math.abs(Math.sin(lat2 * D2R) - Math.sin(lat1 * D2R));
  }

  /** Area (km²) of a polygon given as [[lon, lat], ...] (closed or not), with edges following
   *  lines of constant slope in lon/lat (as drawn on the equirectangular image).
   *  Integrates R² · sin φ dλ along the boundary (exact for meridians and parallels). */
  function polygonAreaKm2(pts) {
    const n = pts.length;
    if (n < 3) return 0;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const [l1, f1] = pts[i], [l2, f2] = pts[(i + 1) % n];
      if (l1 === l2) continue;
      // ∫ sin φ dλ along a straight segment in (λ, φ): φ linear in λ
      const a = f1 * D2R, b = f2 * D2R, dl = (l2 - l1) * D2R;
      const integ = Math.abs(b - a) < 1e-12 ? Math.sin(a) * dl : dl * (Math.cos(a) - Math.cos(b)) / (b - a);
      s += integ;
    }
    return Math.abs(s) * R * R;
  }

  /** Ray casting: is (x, y) inside polygon [[x, y], ...] ? */
  function inPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  /** Water test for the VIIRS M11-I2-I1 false-colour composite (red = short-wave infrared, green = near
   *  infrared, blue = red light). Water absorbs both infrared bands: low red, blue clearly above red.
   *  Bright green (vegetation) and tan (bare soil) fail. Thresholds checked on the 2024 snapshots. */
  function isWater(r, g, b) {
    return r < 80 && b >= 60 && b > r + 35 && b > 0.75 * g;
  }

  /** Inverse colour map: the value whose colour on the legend ramp (piecewise linear between stops
   *  [{v, c:'#rrggbb'}]) is the nearest to (r, g, b). Returns { v, dist } (dist in RGB units). */
  function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function valueFromColor(r, g, b, stops) {
    let best = { v: NaN, dist: Infinity };
    for (let i = 0; i < stops.length - 1; i++) {
      const A = hexRgb(stops[i].c), B = hexRgb(stops[i + 1].c);
      const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], p = [r - A[0], g - A[1], b - A[2]];
      const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      let t = dd ? (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / dd : 0;
      t = Math.max(0, Math.min(1, t));
      const e = [p[0] - t * d[0], p[1] - t * d[1], p[2] - t * d[2]];
      const dist = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
      if (dist < best.dist) best = { v: stops[i].v + t * (stops[i + 1].v - stops[i].v), dist };
    }
    return best;
  }

  /* ---------- compact storage of pixel data inside .js files (base64, no fetch needed) */
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function bytesToB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const n = (a << 16) | (b << 8) | c;
      s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < bytes.length ? B64[n >> 6 & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
    }
    return s;
  }
  function b64ToBytes(s) {
    const clean = s.replace(/=+$/, ''), out = new Uint8Array(Math.floor(clean.length * 3 / 4));
    let o = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((i + 2 < clean.length ? B64.indexOf(clean[i + 2]) : 0) << 6) | (i + 3 < clean.length ? B64.indexOf(clean[i + 3]) : 0);
      if (o < out.length) out[o++] = n >> 16 & 255;
      if (o < out.length) out[o++] = n >> 8 & 255;
      if (o < out.length) out[o++] = n & 255;
    }
    return out;
  }
  /** Bit mask (array of 0/1, row-major) -> base64, and back (length = w * h). */
  function packBits(bits) {
    const bytes = new Uint8Array(Math.ceil(bits.length / 8));
    for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >> 3] |= 1 << (7 - (i & 7));
    return bytesToB64(bytes);
  }
  function unpackBits(s, n) {
    const bytes = b64ToBytes(s), bits = new Uint8Array(n);
    for (let i = 0; i < n; i++) bits[i] = bytes[i >> 3] >> (7 - (i & 7)) & 1;
    return bits;
  }
  /** NDVI grid: value in [0, 1] stored as a byte round(v * 200); 255 = no data. */
  const NODATA = 255;
  function packValues(vals) { return bytesToB64(vals.map(v => (v == null || Number.isNaN(v)) ? NODATA : Math.max(0, Math.min(200, Math.round(v * 200))))); }
  function unpackValues(s, n) { const b = b64ToBytes(s); return Array.from({ length: n }, (_, i) => b[i] === NODATA ? null : b[i] / 200); }

  /** Water area (km²) inside a pixel polygon, from a mask that covers crop {x0, y0, w, h} of grid g.
   *  poly is in full-image pixel coordinates; a pixel counts when its centre is inside. */
  function maskAreaInPolygon(bits, crop, g, poly) {
    let n = 0, km2 = 0;
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const xa = Math.max(crop.x0, Math.floor(Math.min(...xs))), xb = Math.min(crop.x0 + crop.w - 1, Math.ceil(Math.max(...xs)));
    const ya = Math.max(crop.y0, Math.floor(Math.min(...ys))), yb = Math.min(crop.y0 + crop.h - 1, Math.ceil(Math.max(...ys)));
    for (let y = ya; y <= yb; y++) {
      const area = g.pixelKm(g.toLonLat(0, y + 0.5)[1]).area;
      for (let x = xa; x <= xb; x++) {
        if (!bits[(y - crop.y0) * crop.w + (x - crop.x0)]) continue;
        if (!inPolygon(x + 0.5, y + 0.5, poly)) continue;
        n++; km2 += area;
      }
    }
    return { n, km2 };
  }

  function median(a) {
    const v = a.filter(x => x != null && !Number.isNaN(x)).sort((p, q) => p - q);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  function mean(a) { const v = a.filter(x => x != null && !Number.isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; }

  /** French number formatting: comma decimal, narrow no-break space for thousands. */
  function fr(x, digits = 1) {
    if (x == null || Number.isNaN(x)) return '–';
    const s = Math.abs(x).toFixed(digits).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (x < 0 ? '−' : '') + s.join(',');
  }

  return {
    R, distanceKm, grid, cellAreaKm2, polygonAreaKm2, inPolygon, isWater, valueFromColor, hexRgb,
    bytesToB64, b64ToBytes, packBits, unpackBits, packValues, unpackValues, NODATA, maskAreaInPolygon, median, mean, fr,
  };
});
