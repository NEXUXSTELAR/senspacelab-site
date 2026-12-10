/* SenSpaceLab — the real Earth (NASA Blue Marble, window.GL_TEX.earthDay) as a 2D disc for canvas scenes.
 * GLEarthDisc.disc(sizePx, lat0, lon0, onReady, flat) -> canvas (orthographic view centred on lat0/lon0, lit from the upper left)
 * or null while the texture loads (onReady is then called once it can be drawn). Results are cached per size and centre.
 * Works over file:// because the texture is a data URI (no cross-origin taint). */
(function () {
  'use strict';
  const D2R = Math.PI / 180;
  const cache = new Map();
  let img = null, src = null;
  const L = (() => { const v = [-0.5, 0.55, 0.67], n = Math.hypot(...v); return v.map(x => x / n); })();

  function source(onReady) {
    if (src) return src;
    if (!window.GL_TEX || !window.GL_TEX.earthDay) return null;
    if (!img) { img = new Image(); img.src = window.GL_TEX.earthDay; }
    if (!img.complete || !img.naturalWidth) { if (onReady) img.addEventListener('load', () => onReady(), { once: true }); return null; }
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    src = x.getImageData(0, 0, c.width, c.height);
    return src;
  }

  function disc(size, lat0, lon0, onReady, flat) {
    size = Math.max(16, Math.round(size));
    const key = size + '|' + lat0 + '|' + lon0 + (flat ? '|f' : '');
    if (cache.has(key)) return cache.get(key);
    const S = source(onReady); if (!S) return null;
    const sw = S.width, sh = S.height, sd = S.data;
    const out = document.createElement('canvas'); out.width = out.height = size;
    const o = out.getContext('2d'), id = o.createImageData(size, size), d = id.data;
    const sp = Math.sin(lat0 * D2R), cp = Math.cos(lat0 * D2R), l0 = lon0 * D2R;
    for (let y = 0; y < size; y++) {
      const ny = 1 - (y + 0.5) / size * 2;
      for (let x = 0; x < size; x++) {
        const nx = (x + 0.5) / size * 2 - 1, r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const z = Math.sqrt(1 - r2);
        const lat = Math.asin(Math.max(-1, Math.min(1, z * sp + ny * cp)));
        let lon = l0 + Math.atan2(nx, z * cp - ny * sp);
        lon = ((lon + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
        const u = Math.min(sw - 1, Math.floor((lon / (2 * Math.PI) + 0.5) * sw));
        const v = Math.min(sh - 1, Math.floor((0.5 - lat / Math.PI) * sh));
        const si = (v * sw + u) * 4, di = (y * size + x) * 4;
        const lam = Math.max(0, nx * L[0] + ny * L[1] + z * L[2]);
        const k = flat ? 1.05 : 0.22 + 0.95 * lam, edge = 1 - Math.pow(1 - z, 3) * 0.5;
        d[di] = sd[si] * k * edge; d[di + 1] = sd[si + 1] * k * edge; d[di + 2] = Math.min(255, sd[si + 2] * k * edge + 8 * (1 - z)); d[di + 3] = 255;
      }
    }
    o.putImageData(id, 0, 0);
    // antialiased rim
    o.globalCompositeOperation = 'destination-in'; o.beginPath(); o.arc(size / 2, size / 2, size / 2 - 0.5, 0, 6.2832); o.fill();
    cache.set(key, out);
    return out;
  }

  window.GLEarthDisc = { disc };
})();
