/* moonPhases — the Sun on the left, the Earth in the middle, the Moon you turn around it. Half of the Moon is
 * always lit; from Dakar we see more or less of that half: the phases. Not the shadow of the Earth.
 * Geometry only (drawing, no printed number) ; the one number written, how far above or below the Sun–Earth line
 * the new Moon can pass, comes from GLEclipse.moonMaxOffsetKm (inclination 5,145°, NASA).
 * params: { angle: 90 }   (0 = new Moon, between the Earth and the Sun ; 180 = full Moon)
 * state:  { angle, phase }
 */
(function (D) {
  'use strict';
  const NAMES = [[22.5, 'Nouvelle lune'], [67.5, 'Premier croissant'], [112.5, 'Premier quartier'], [157.5, 'Lune gibbeuse croissante'], [202.5, 'Pleine lune'], [247.5, 'Lune gibbeuse décroissante'], [292.5, 'Dernier quartier'], [337.5, 'Dernier croissant'], [360, 'Nouvelle lune']];
  D.register('moonPhases', (ctx, p) => {
    const W = 720, H = 400, CX = 260, CY = 200, R = 140;
    const svg = ctx.svgBox(W, H, 'Le Soleil à gauche, la Terre au centre, la Lune sur son orbite, et la Lune vue depuis la Terre.');
    for (let k = -3; k <= 3; k++) D.h('line', { x1: 10, y1: CY + k * 50, x2: 70, y2: CY + k * 50, class: 'dg-ray' }, svg);
    D.h('text', { x: 12, y: 24, class: 'dg-label' }, svg, 'Lumière du Soleil');
    D.h('circle', { cx: CX, cy: CY, r: R, class: 'dg-orbit' }, svg);
    D.h('circle', { cx: CX, cy: CY, r: 26, class: 'dg-earth' }, svg);
    D.h('path', { d: `M${CX},${CY - 26} A26,26 0 0 1 ${CX},${CY + 26} Z`, class: 'dg-earth-night' }, svg);
    D.h('text', { x: CX, y: CY + 46, class: 'dg-label', 'text-anchor': 'middle' }, svg, 'Terre');
    const moon = D.h('g', { class: 'dg-obj is-current' }, svg);
    D.h('circle', { cx: 0, cy: 0, r: 14, class: 'dg-moon' }, moon);
    D.h('path', { d: 'M0,-14 A14,14 0 0 1 0,14 Z', class: 'dg-moon-night' }, moon);   // the half turned away from the Sun (right)
    D.h('circle', { cx: 0, cy: 0, r: 16, class: 'dg-handle-ring' }, moon);
    // seen from the Earth
    const VX = 590, VY = 170, VR = 70;
    D.h('text', { x: VX, y: 40, class: 'dg-label', 'text-anchor': 'middle' }, svg, 'Vue depuis Dakar');
    D.h('circle', { cx: VX, cy: VY, r: VR, class: 'dg-moon-dark' }, svg);
    const lit = D.h('path', { class: 'dg-moon-lit' }, svg);
    D.h('circle', { cx: VX, cy: VY, r: VR, class: 'dg-ink' }, svg);
    const nameT = D.h('text', { x: VX, y: VY + VR + 34, class: 'dg-label', 'text-anchor': 'middle' }, svg);
    let angle = p.angle == null ? 90 : p.angle;
    const sl = D.slider(ctx.controls, { label: 'Position de la Lune sur son orbite', min: 0, max: 359, step: 1, value: angle, digits: 0, unit: '°' });
    sl.on(v => { angle = v; draw(); });
    D.drag(svg, moon, q => { let a = Math.atan2(q.y - CY, CX - q.x) * 180 / Math.PI; if (a < 0) a += 360; angle = Math.round(a) % 360; sl.set(angle, true); draw(); });
    const name = a => NAMES.find(([lim]) => a < lim)[1];
    function state() { return { angle, phase: name(angle) }; }
    function draw() {
      // angle 0: Moon toward the Sun (left of the Earth), counter-clockwise seen from the north
      const a = angle * Math.PI / 180, mx = CX - R * Math.cos(a), my = CY + R * Math.sin(a);
      D.attr(moon, { transform: `translate(${mx.toFixed(1)},${my.toFixed(1)})` });
      // apparent disc: lit fraction drawn with the terminator ellipse; waxing = lit on the right (northern view)
      const k = Math.cos(a);                                // 1 new, -1 full
      const waxing = angle <= 180, rx = Math.abs(k) * VR;
      const side = waxing ? 1 : 0;                          // which limb is lit
      const limb = `M${VX},${VY - VR} A${VR},${VR} 0 0 ${side} ${VX},${VY + VR}`;
      const term = `A${rx.toFixed(2)},${VR} 0 0 ${(k > 0) === waxing ? 0 : 1} ${VX},${VY - VR}`;
      D.attr(lit, { d: angle % 360 === 0 ? '' : limb + term + 'Z' });
      nameT.textContent = name(angle);
      let html = `<span>${name(angle)}</span><span>La moitié de la Lune tournée vers le Soleil est toujours éclairée ; depuis la Terre, on en voit plus ou moins.</span>`;
      if (name(angle) === 'Nouvelle lune' && window.GLEclipse) html += `<span>Pas d’éclipse chaque mois : l’orbite de la Lune est inclinée, elle passe jusqu’à ${D.val(window.GLEclipse.moonMaxOffsetKm(), 0, 'km', 'GLEclipse.moonMaxOffsetKm', [], { note: 'distance Terre-Lune × tan(5,145°), NASA' })} au-dessus ou au-dessous de la ligne Soleil-Terre.</span>`;
      ctx.readoutHtml(html);
      ctx.emit(state());
    }
    draw();
    return { state, set(q) { if (q.angle != null) { angle = q.angle; sl.set(angle, true); draw(); } }, reveal() { return D.tween(angle, angle + 360, 3000, v => { angle = Math.round(v) % 360; sl.set(angle, true); draw(); }, u => u); } };
  });
})(window.GLDiagram);
