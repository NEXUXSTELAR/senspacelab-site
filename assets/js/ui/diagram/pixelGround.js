/* pixelGround — a camera in orbit, its lens and one sensor cell: change the focal length (or the altitude) and see
 * the size of ONE pixel on the ground; a 15 m pirogue appears or vanishes in the grid.
 * Engine: GLPhysics.gsd(h, pixelUm, focalMm) ; rule of GLMission.PIXELS_ON_TARGET (an object needs >= 3 pixels).
 * params: { h: 500, focal: 580, pixel: 5.5, cible: 15, commande: 'focal' | 'h' }
 * state:  { h, focal, pixel, gsd, pixelsOnTarget, seen }
 */
(function (D) {
  'use strict';
  D.register('pixelGround', (ctx, p) => {
    const P = window.GLPhysics, M = window.GLMission;
    const W = 760, H = 420;
    const svg = ctx.svgBox(W, H, 'Une caméra en orbite et la taille d’un pixel au sol, avec une pirogue sur la grille.');
    let h = p.h || 500, focal = p.focal || p.focalMm || 580;
    const pixel = p.pixel || p.pixelUm || 5.5, cible = p.cible || 15, need = M ? M.PIXELS_ON_TARGET : 3;
    // left: the cone from the satellite to the ground (not to scale: written on the drawing)
    const cone = D.h('g', {}, svg);
    D.h('text', { x: 20, y: 24, class: 'dg-caption' }, svg, 'Schéma, pas à l’échelle');
    const sat = D.h('rect', { x: 140, y: 40, width: 40, height: 28, class: 'dg-handle' }, cone);
    const lens = D.h('line', { class: 'dg-ink-strong' }, cone);
    const rays = D.h('path', { class: 'dg-thin' }, cone);
    D.h('line', { x1: 30, y1: 360, x2: 300, y2: 360, class: 'dg-ground-line' }, cone);
    const hT = D.h('text', { x: 196, y: 220, class: 'dg-label-mono' }, cone);
    const fT = D.h('text', { x: 196, y: 64, class: 'dg-label-mono' }, cone);
    // right: the ground grid at true scale, 60 m square, with a 15 m pirogue
    const GX = 360, GY = 40, GS = 360, AREA = 60;          // metres shown
    const grid = D.h('g', {}, svg);
    D.h('text', { x: GX, y: GY - 12, class: 'dg-caption' }, svg, 'Au sol, carré de ' + AREA + ' m de côté');
    const sl = p.commande === 'h'
      ? D.slider(ctx.controls, { label: 'Altitude', min: 200, max: 900, step: 10, value: h, digits: 0, unit: 'km' })
      : D.slider(ctx.controls, { label: 'Focale de l’objectif', min: 20, max: 1200, step: 10, value: focal, log: true, digits: 0, unit: 'mm' });
    sl.on(x => { if (p.commande === 'h') h = x; else focal = x; draw(); });
    function state() { const gsd = P.gsd(h, pixel, focal); const n = cible / gsd; return { h, focal, focalMm: focal, pixel, gsd, pixelsOnTarget: n, seen: n >= need }; }
    function draw() {
      const s = state();
      const lensY = 68 + Math.min(120, focal / 10);
      D.attr(lens, { x1: 136, y1: lensY, x2: 184, y2: lensY });
      D.attr(rays, { d: `M150,68 L60,360 M170,68 L270,360` });
      hT.textContent = 'h = ' + D.fmt(h, 0) + ' km'; fT.textContent = 'f = ' + D.fmt(focal, 0) + ' mm';
      while (grid.firstChild) grid.firstChild.remove();
      const px = s.gsd / AREA * GS;                             // one pixel on screen
      // pixels: the pirogue colours every pixel it touches (the image of the pirogue)
      const boat = { x: 22, y: 27, w: cible, hgt: 3 };       // metres, a 15 m x 3 m pirogue
      if (px >= 2) {
        const n = Math.ceil(AREA / s.gsd);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const x0 = i * s.gsd, y0 = j * s.gsd, x1 = x0 + s.gsd, y1 = y0 + s.gsd;
          const cover = Math.max(0, Math.min(x1, boat.x + boat.w) - Math.max(x0, boat.x)) * Math.max(0, Math.min(y1, boat.y + boat.hgt) - Math.max(y0, boat.y)) / (s.gsd * s.gsd);
          if (cover > 0) D.h('rect', { x: GX + x0 / AREA * GS, y: GY + y0 / AREA * GS, width: Math.min(px, GS - x0 / AREA * GS), height: Math.min(px, GS - y0 / AREA * GS), class: 'dg-pixel', style: `opacity:${(0.15 + 0.85 * Math.min(1, cover)).toFixed(2)}` }, grid);
        }
        for (let k = 0; k * px <= GS + 0.1; k++) {
          D.h('line', { x1: GX + k * px, y1: GY, x2: GX + k * px, y2: GY + GS, class: 'dg-grid' }, grid);
          D.h('line', { x1: GX, y1: GY + k * px, x2: GX + GS, y2: GY + k * px, class: 'dg-grid' }, grid);
        }
      } else {
        D.h('rect', { x: GX + boat.x / AREA * GS, y: GY + boat.y / AREA * GS, width: boat.w / AREA * GS, height: boat.hgt / AREA * GS, class: 'dg-pixel' }, grid);
      }
      D.h('rect', { x: GX + boat.x / AREA * GS, y: GY + boat.y / AREA * GS, width: boat.w / AREA * GS, height: boat.hgt / AREA * GS, class: 'dg-boat' }, grid);
      D.h('rect', { x: GX, y: GY, width: GS, height: GS, class: 'dg-ink-box' }, grid);
      ctx.readoutHtml(`<span>Un pixel couvre ${D.val(s.gsd, 1, 'm', 'GLPhysics.gsd', [h, pixel, focal], { note: 'altitude × taille de cellule ÷ focale' })} au sol</span><span>La pirogue de ${D.fmt(cible, 0)} m couvre ${D.val(s.pixelsOnTarget, 1, 'pixels', 'GLPhysics.gsd', [h, pixel, focal], { note: 'longueur de la cible ÷ pixel au sol' })} : ${s.seen ? 'on la reconnaît' : 'on ne la reconnaît pas (il en faut ' + need + ')'}</span>`);
      ctx.emit(s);
    }
    draw();
    return { state, set(q) { if (q.focal) { focal = q.focal; sl.set(focal, true); } if (q.h) h = q.h; draw(); }, reveal() { const to = p.commande === 'h' ? 300 : 580; return D.tween(p.commande === 'h' ? h : focal, to, 900, x => { if (p.commande === 'h') h = x; else focal = x; sl.set(x, true); draw(); }); } };
  });
})(window.GLDiagram);
