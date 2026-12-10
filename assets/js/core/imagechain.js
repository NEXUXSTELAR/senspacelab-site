/* SenSpaceLab — from an image product to a measured surface (window.GLImageChain), lesson D13. Pure, no DOM.
 * Classic <script> (needs GLMesure, core/geomesure.js) and CommonJS (tests/unit/cours-d2.test.js).
 *
 * Input: the water masks of data/enquetes-pixels.js (GL_ENQ_PIX.flood: one bit per pixel over a crop of the NASA GIBS
 * snapshot, VIIRS bands M11-I2-I1, threshold GLMesure.isWater) and the grid of data/eo/manifest.js (GL_EO: bbox,
 * width, height, equirectangular).
 * waterStats: pixels of a lon/lat box, grouped by blocks of f x f (a coarser sensor, majority rule: a block is water
 * when at least half of its pixels are), area = sum of the exact cell areas (GLMesure.cellAreaKm2), edge blocks = water
 * blocks with at least one of their four neighbours dry, uncertainty = half the area of the edge blocks (the shore
 * crosses an edge pixel, on average in its middle).
 * Domain: a threshold mask is a hypothesis, not the truth: it must be validated (field data, another image).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./geomesure.js') : root.GLMesure);
  if (node) module.exports = api;
  else root.GLImageChain = api;
})(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';
  /** Box [W, S, E, N] around the lac de Guiers on the 1200 x 833 snapshot grid (whole lake, no other water body). */
  const GUIERS = Object.freeze([-16.0, 15.85, -15.7, 16.42]);
  const cache = new Map();
  const bitsCache = new Map();

  function bitsOf(flood, date) {
    const key = date + ':' + flood.crop.w + 'x' + flood.crop.h;
    if (!bitsCache.has(key)) bitsCache.set(key, G.unpackBits(flood.dates[date], flood.crop.w * flood.crop.h));
    return bitsCache.get(key);
  }
  /** Pixel window (integers, full-image coordinates) whose centres fall in box [west, south, east, north]. */
  function windowOf(eo, box) {
    const g = G.grid(eo.bbox, eo.width, eo.height);
    const [x0, y0] = g.toPx(box[0], box[3]), [x1, y1] = g.toPx(box[2], box[1]);
    return { g, xa: Math.ceil(x0 - 0.5), xb: Math.floor(x1 - 0.5), ya: Math.ceil(y0 - 0.5), yb: Math.floor(y1 - 0.5) };
  }

  /**
   * Water statistics of a mask in a box, with blocks of f x f pixels.
   * flood: GL_ENQ_PIX.flood ; date: key of flood.dates ; eo: GL_EO ; box: [W, S, E, N] ; f: block size (1 = native).
   * Returns { n, edge, km2, errKm2, pixelKm2, pixelKm, cols, rows, water (0/1 per block, row-major), isEdge }.
   */
  function waterStats(flood, date, eo, box, f) {
    const k = Math.max(1, Math.round(f || 1));
    const key = [date, box.join(','), k].join('|');
    if (cache.has(key)) return cache.get(key);
    if (!flood || !flood.dates || !flood.dates[date]) throw new Error('GLImageChain.waterStats: date inconnue ' + date);
    const bits = bitsOf(flood, date), c = flood.crop;
    const { g, xa, xb, ya, yb } = windowOf(eo, box);
    const cols = Math.floor((xb - xa + 1) / k), rows = Math.floor((yb - ya + 1) / k);
    const water = new Uint8Array(cols * rows), area = new Float64Array(rows);
    const at = (x, y) => (x < c.x0 || y < c.y0 || x >= c.x0 + c.w || y >= c.y0 + c.h ? 0 : bits[(y - c.y0) * c.w + (x - c.x0)]);
    for (let r = 0; r < rows; r++) {
      let a = 0;
      for (let j = 0; j < k; j++) a += g.pixelKm(g.toLonLat(0, ya + r * k + j + 0.5)[1]).area;
      area[r] = a * k;                                   // k rows of k pixels: sum of the k row cells, times k columns
      for (let q = 0; q < cols; q++) {
        let s = 0;
        for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += at(xa + q * k + i, ya + r * k + j);
        water[r * cols + q] = 2 * s >= k * k ? 1 : 0;
      }
    }
    const isEdge = new Uint8Array(cols * rows);
    let n = 0, edge = 0, km2 = 0, edgeKm2 = 0;
    const w = (q, r) => (q < 0 || r < 0 || q >= cols || r >= rows ? 0 : water[r * cols + q]);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      if (!water[r * cols + q]) continue;
      n++; km2 += area[r];
      if (!w(q - 1, r) || !w(q + 1, r) || !w(q, r - 1) || !w(q, r + 1)) { isEdge[r * cols + q] = 1; edge++; edgeKm2 += area[r]; }
    }
    const out = { n, edge, km2, errKm2: edgeKm2 / 2, pixelKm2: n ? km2 / n : area[Math.floor(rows / 2)] || 0, cols, rows, water, isEdge, f: k, x0: xa, y0: ya };
    out.pixelKm = Math.sqrt(out.pixelKm2);
    out.relErrPct = n ? 100 * out.errKm2 / km2 : 0;
    cache.set(key, out);
    return out;
  }
  /** Size (MB) of one square image of px x px pixels, `bands` bands, `bits` bits per pixel (no compression). */
  function imageMB(px, bands, bits) { return px * px * bands * bits / 8 / 1e6; }

  return { GUIERS, waterStats, imageMB, windowOf };
});
