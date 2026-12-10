/* bandMixer — the same field seen in the red band, in the near infrared, then as NDVI. A healthy leaf is dark in
 * red and bright in near infrared: the eye cannot see it, the sensor can.
 * Engine: GLPhysics.ndvi(nir, red). Reflectances: healthy and stressed vegetation from NASA Earth Observatory,
 * « Measuring Vegetation » (source ndvi-nasa, marked S) ; bare soil and water are typical values, marked H.
 * params: { mode: 'simple' | 'ndvi', bande: 'rouge' | 'pir' | 'ndvi', surface: 'feuille' }
 * state:  { bande, surface, red, nir, ndvi }
 */
(function (D) {
  'use strict';
  const SURF = {
    feuille: { label: 'Mil en bonne santé', red: 0.08, nir: 0.50, mark: 'S', src: 'ndvi-nasa' },
    seche: { label: 'Mil qui manque d’eau', red: 0.30, nir: 0.40, mark: 'S', src: 'ndvi-nasa' },
    sol: { label: 'Sol nu', red: 0.25, nir: 0.30, mark: 'H', note: 'valeur typique d’un sol sableux sec, hypothèse de SenSpaceLab' },
    eau: { label: 'Eau du fleuve', red: 0.05, nir: 0.02, mark: 'H', note: 'valeur typique d’une eau claire, hypothèse de SenSpaceLab' },
  };
  const BANDS = [['rouge', 'Rouge (visible)'], ['pir', 'Proche infrarouge'], ['ndvi', 'NDVI']];
  D.register('bandMixer', (ctx, p) => {
    const P = window.GLPhysics;
    const W = 760, H = 380;
    const svg = ctx.svgBox(W, H, 'Un champ de mil, un sol nu et un fleuve, vus dans une bande choisie.');
    let bande = p.bande || (p.mode === 'ndvi' ? 'ndvi' : 'rouge'), surface = p.surface || 'feuille';
    // scene: 4 zones laid out like a field map (schematic)
    const zones = {
      feuille: { x: 30, y: 40, w: 230, h: 150 }, seche: { x: 270, y: 40, w: 160, h: 150 },
      sol: { x: 30, y: 200, w: 400, h: 70 }, eau: { x: 30, y: 280, w: 400, h: 70 },
    };
    const rects = {}, tags = [];
    Object.keys(zones).forEach(id => {
      const z = zones[id];
      const r = D.h('rect', { x: z.x, y: z.y, width: z.w, height: z.h, class: 'dg-zone', tabindex: -1, 'data-zone': id }, svg);
      r.addEventListener('click', () => { surface = id; pickS.set(id); draw(); });
      tags.push(D.h('rect', { x: z.x + 6, y: z.y + 6, width: 8 + SURF[id].label.length * 6.6, height: 20, rx: 3, class: 'dg-zone-tag' }, svg));
      tags.push(D.h('text', { x: z.x + 10, y: z.y + 20, class: 'dg-zone-label' }, svg, SURF[id].label));
      rects[id] = r;
    });
    // right: bars of the selected surface
    const bars = D.h('g', { transform: 'translate(480,40)' }, svg);
    const pickB = D.choice(ctx.controls, 'Bande vue par le capteur', BANDS, bande, v => { bande = v; draw(); });
    const pickS = D.choice(ctx.controls, 'Surface', Object.keys(SURF).map(k => [k, SURF[k].label]), surface, v => { surface = v; draw(); });
    void pickB;
    /* narrow drawing (a phone): only the field is drawn, big enough to touch; the zone names are the « Surface » buttons
     * and the bars are the readout under the drawing, so they leave the SVG instead of covering each other (pass v8) */
    let narrow = false;
    const layout = () => {
      const w = svg.getBoundingClientRect().width; if (!w) return;
      const n = w < 520; if (n === narrow) return;
      narrow = n; svg.setAttribute('viewBox', n ? '20 30 420 330' : `0 0 ${W} ${H}`);
      bars.style.display = n ? 'none' : ''; tags.forEach(t => { t.style.display = n ? 'none' : ''; });
      draw();
    };
    svg.addEventListener('dg:scale', layout);
    const grey = v => { const c = Math.round(255 * Math.min(1, Math.max(0, v / 0.6))); return `rgb(${c},${c},${c})`; };
    const ndviFill = n => { const t = (n + 1) / 2; const c = Math.round(255 * (1 - t)); return `rgb(${c},${c},${c})`; };   // dark = high NDVI, still monochrome
    function state() { const s = SURF[surface]; return { bande, surface, red: s.red, nir: s.nir, ndvi: P.ndvi(s.nir, s.red) }; }
    function draw() {
      Object.keys(rects).forEach(id => {
        const s = SURF[id];
        const v = bande === 'rouge' ? grey(s.red) : bande === 'pir' ? grey(s.nir) : ndviFill(P.ndvi(s.nir, s.red));
        rects[id].setAttribute('style', 'fill:' + v);
        rects[id].classList.toggle('is-current', id === surface);
      });
      const st = state(), s = SURF[surface];
      while (bars.firstChild) bars.firstChild.remove();
      D.h('text', { x: 0, y: 0, class: 'dg-label' }, bars, s.label + ' : part de lumière renvoyée');
      [['Rouge', s.red], ['Proche infrarouge', s.nir]].forEach(([l, v], i) => {
        const y = 24 + i * 54;
        D.h('rect', { x: 0, y, width: 240, height: 22, class: 'dg-ink-box' }, bars);
        D.h('rect', { x: 0, y, width: 240 * v, height: 22, class: 'dg-bar-up' }, bars);
        D.h('text', { x: 0, y: y + 38, class: 'dg-caption' }, bars, l + ' : ' + D.fmt(100 * v, 0) + ' %');
      });
      D.h('text', { x: 0, y: 160, class: 'dg-label' }, bars, 'NDVI = (PIR − rouge) / (PIR + rouge)');
      D.h('text', { x: 0, y: 186, class: 'dg-label-mono' }, bars, 'NDVI = ' + D.fmt(st.ndvi, 2));
      D.h('text', { x: 0, y: 300, class: 'dg-caption' }, bars, bande === 'ndvi' ? 'Plus la zone est sombre,' : 'Plus la zone est claire,');
      D.h('text', { x: 0, y: 316, class: 'dg-caption' }, bars, bande === 'ndvi' ? 'plus le NDVI est élevé.' : 'plus elle renvoie cette lumière.');
      const ext = s.mark === 'S' ? { mark: 'S', src: s.src } : { mark: 'H', note: s.note };
      const valS = (x, l) => window.GLMarks ? window.GLMarks.html(D.fmt(100 * x, 0) + ' %', ext) : D.fmt(100 * x, 0) + ' %';
      ctx.readoutHtml(`<span>${s.label} : rouge ${valS(s.red)}, proche infrarouge ${valS(s.nir)}</span><span>NDVI : ${D.val(st.ndvi, 2, '', 'GLPhysics.ndvi', [s.nir, s.red])}</span>` + (narrow ? `<span>${bande === 'ndvi' ? 'Plus la zone est sombre, plus le NDVI est élevé.' : 'Plus la zone est claire, plus elle renvoie cette lumière.'}</span>` : ''));
      ctx.emit(st);
    }
    draw();
    return { state, set(q) { if (q.bande) { bande = q.bande; pickB.set(bande); } if (q.surface) { surface = q.surface; pickS.set(surface); } draw(); }, reveal() { bande = 'pir'; pickB.set('pir'); draw(); return Promise.resolve(); } };
  });
})(window.GLDiagram);
