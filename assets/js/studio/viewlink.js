/* SenSpaceLab v7 — studio/viewlink.js : the « Liaison » view of the Atelier (agent F2).
 * Contract: docs/v7/contrats-vague2.md « Atelier » (GLStudio.registerView, ctx). Plan: docs/11_refonte_v7.md §5.2.
 * Downlink budget line by line (GLLink.budget, Wertz et al., SMAD 2011 ; SunuGround § 19 hypotheses), drawn as a
 * waterfall on one dB axis. Rows that are choices of the mission file can be pulled along the axis (pointer or ←/→):
 * PIRE -> eirpW, débit -> rb (GLMission.BITRATES), antenne de réception -> ground.ant ; the elevation is local to the view.
 * Next to it: margin against elevation (GLLink.marginCurve), zero line, minimum elevation (GLLink.minElevation).
 * Every number comes from GLLink (tests/unit/linkbudget.test.js). Needs GLPhysics, GLRadio, GLLink, GLMission.
 * Hooks: [data-view="liaison"], .lk-row[data-line=<GLLink line id>], [data-handle="eirp"|"rb"] (role slider),
 *   [data-toggle="grx"], [data-ant], [data-env], [data-lk-elev] (range), [data-lk-chart] (role slider),
 *   [data-line="margin"][data-status=ok|warn|ko] > [data-lk-margin], [data-lk-verdict]. API: elevation(e?), budget().
 */
(function () {
  'use strict';
  const NS = window.GLStudioViews || {};
  const kit = NS.kit;
  if (!kit) return;
  const { fr, h } = kit;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs || {}).forEach(k => e.setAttribute(k, attrs[k])); return e; };
  const VERDICT = { clear: 'ok', marginal: 'warn', lost: 'ko' };
  const LEVELS = { eirp: 1, cn0: 1, ebn0: 1, margin: 1 };          // rows that are a level, not a step
  const PARTS = { grx: 1, tsys: 1 };                                // parts of G/T, shown without a bar
  const INFO = { d: 1 };                                            // not in dB
  const MARK_TITLE = { C: 'Calculé par GLLink.budget (tests/unit/linkbudget.test.js)', S: 'Constante physique (CODATA)', H: 'Hypothèse du dossier de mission' };
  const markOf = src => (src === 'C' ? 'C' : src === 'CODATA' ? 'S' : 'H');
  const signed = (x, d = 1) => { const k = Math.pow(10, d); const r = Math.round(x * k) / k; return (r > 0 ? '+' : '') + fr(r === 0 ? 0 : r, d); };

  function params(ctx, d) {
    const v = kit.variant(ctx), L = (window.GLPhysics && GLPhysics.LINK) || {};
    const f = kit.get(v, 'comm.down.fMHz');
    return {
      fMHz: f || L.f || 401.8, eirpW: d.radio.eirpW, rb: d.radio.rb, rxAnt: d.ground.ant === 'yagi' ? 'yagi' : 'fixed', env: d.ground.env === 'quiet' ? 'quiet' : 'city',
      latmDb: L.latm, lpolDb: L.lpol, lpointDb: 0, reqEbN0Db: L.threshold, sysMarginDb: L.margin,
    };
  }

  function mount(el, ctx) {
    const reduced = kit.reduced();
    let elev = 10, data = null, drag = null, rowsKey = '';
    const root = h('div.sv.lk' + (reduced ? '.is-reduced' : ''), { 'data-view': 'liaison' });
    // toolbar
    const elIn = h('input.range', { type: 'range', min: '0', max: '90', step: '1', value: String(elev), 'aria-label': 'Élévation du satellite vue de la station, en degrés', 'data-lk-elev': '' });
    const elOut = h('output.sv-num.lk-elout', { 'data-lk-elev-out': '' });
    const antSeg = h('div.gl-seg', { role: 'group', 'aria-label': 'Antenne de réception' },
      h('button', { type: 'button', 'data-ant': 'fixed', 'aria-pressed': 'false' }, 'Antenne fixe'),
      h('button', { type: 'button', 'data-ant': 'yagi', 'aria-pressed': 'false' }, 'Yagi pointée'));
    const envSeg = h('div.gl-seg', { role: 'group', 'aria-label': 'Bruit autour de la station' },
      h('button', { type: 'button', 'data-env': 'city', 'aria-pressed': 'false' }, 'En ville'),
      h('button', { type: 'button', 'data-env': 'quiet', 'aria-pressed': 'false' }, 'Site calme'));
    const sum = h('span.sv-note.lk-sum', { 'data-lk-summary': '', 'aria-live': 'polite' });
    const bar = h('div.sv-bar.lk-bar', null,
      h('span.lk-title', null, 'Bilan de liaison descendante'),
      h('label.lk-elev', null, h('span', null, 'Élévation'), elIn, elOut), antSeg, envSeg, h('span.sv-spacer'), sum);
    // ladder
    const axis = h('div.lk-axis', { 'aria-hidden': 'true' });
    const rowsEl = h('div.lk-rows', { role: 'list', 'aria-label': 'Lignes du bilan de liaison' });
    const marginBox = h('div.lk-margin', { 'data-line': 'margin' },
      h('span.lk-margin-label', null, 'Marge'),
      h('span.lk-margin-val.sv-num', { 'data-lk-margin': '' }),
      h('span.lk-verdict', { 'data-lk-verdict': '' }));
    const ladder = h('section.lk-ladder', { 'aria-label': 'Échelle des décibels' },
      h('div.lk-head', null, h('span', null, 'Ligne'), h('span.lk-head-axis', null, 'Niveau sur l’échelle des décibels'), h('span.lk-head-val', null, 'Valeur')),
      axis, rowsEl);
    // chart
    const svg = s('svg', { class: 'lk-chart', role: 'slider', tabindex: '0', 'aria-label': 'Marge selon l’élévation ; flèches : changer l’élévation', 'aria-valuemin': '0', 'aria-valuemax': '90', 'data-lk-chart': '' });
    const chartBox = h('section.lk-side', { 'aria-label': 'Marge selon l’élévation' },
      h('h3.lk-side-title', null, 'Marge selon l’élévation'), svg,
      h('p.lk-side-note', { 'data-lk-min': '' }));
    const foot = h('p.sv-src.lk-foot', { 'data-lk-src': '' });
    const body = h('div.sv-body.lk-body', null, h('div.lk-grid', null, h('div.lk-main', null, marginBox, ladder), chartBox), foot);
    root.append(bar, body);
    el.appendChild(root);

    /* ------------------------------------------------------------ computing */
    function compute() {
      const d = kit.design(ctx), p = params(ctx, d), hKm = d.orbit.hKm;
      const b = GLLink.budget(p, elev, hKm);
      return { d, p, hKm, b, curve: GLLink.marginCurve(p, hKm, 1), minEl: GLLink.minElevation(p, hKm),
        at: [10, 30, 90].map(e => ({ e, m: GLLink.budget(p, e, hKm).margin })) };
    }
    /** Running level of each row (start, end) along the chain, in dB. */
    function chain(lines) {
      let level = 0; const out = {};
      lines.forEach(l => {
        if (INFO[l.id] || PARTS[l.id]) { out[l.id] = null; return; }
        if (LEVELS[l.id]) { level = l.value; out[l.id] = { from: l.id === 'eirp' ? 0 : l.value, to: l.value, level: true }; return; }
        out[l.id] = { from: level, to: level + l.value }; level += l.value;
      });
      return out;
    }

    /* ------------------------------------------------------------ ladder rows */
    let rowMap = {};
    const EDIT = {
      eirp: { label: 'Tirer pour changer la PIRE', kind: 'drag' },
      rb: { label: 'Tirer pour changer le débit', kind: 'drag' },
      grx: { label: 'Changer d’antenne', kind: 'toggle' },
    };
    function buildRows(lines) {
      rowsEl.textContent = ''; rowMap = {};
      lines.forEach(l => {
        const ed = EDIT[l.id];
        const track = h('div.lk-track', null, h('i.lk-seg'), h('i.lk-dot'));
        const handle = ed && ed.kind === 'drag' ? h('span.lk-handle', { role: 'slider', tabindex: '0', 'aria-label': l.line + ' : ' + ed.label.toLowerCase() + ' (flèches)', 'data-handle': l.id }) : null;
        if (handle) track.appendChild(handle);
        const label = ed && ed.kind === 'toggle'
          ? h('button.lk-label.lk-toggle', { type: 'button', 'data-toggle': l.id, 'aria-label': l.line + ' : ' + ed.label.toLowerCase() }, l.line)
          : h('span.lk-label', null, l.line);
        const val = h('span.lk-val.sv-num', { 'data-mark': markOf(l.src), title: MARK_TITLE[markOf(l.src)] });
        const row = h('div.lk-row', { role: 'listitem', 'data-line': l.id }, label, track, val);
        if (PARTS[l.id]) row.classList.add('is-part');
        if (INFO[l.id]) row.classList.add('is-info');
        if (LEVELS[l.id]) row.classList.add('is-level');
        if (ed) row.classList.add('is-editable', ed.kind === 'drag' ? 'is-drag' : 'is-toggle');
        rowsEl.appendChild(row);
        rowMap[l.id] = { row, track, handle, val, seg: track.querySelector('.lk-seg'), dot: track.querySelector('.lk-dot') };
      });
      rowsKey = lines.map(l => l.id).join(',');
    }
    let scale = { lo: -200, hi: 60 };
    const pct = x => ((x - scale.lo) / (scale.hi - scale.lo)) * 100;
    function drawAxis() {
      axis.textContent = '';
      const wpx = axis.clientWidth || 400, perDb = wpx / (scale.hi - scale.lo), step = [25, 50, 100].find(st => st * perDb >= 38) || 100, start = Math.ceil(scale.lo / step) * step;
      for (let x = start; x <= scale.hi; x += step) {
        axis.appendChild(h('span.lk-tick' + (x === 0 ? '.is-zero' : ''), { style: 'left:' + pct(x) + '%' }, h('b', null, fr(x, 0))));
      }
      root.style.setProperty('--lk-zero', pct(0) + '%');
    }
    function render() {
      const { b } = data, lines = b.lines;
      if (lines.map(l => l.id).join(',') !== rowsKey) buildRows(lines);
      const ch = chain(lines);
      const lv = Object.values(ch).filter(Boolean).flatMap(c => [c.from, c.to]);
      const lo = Math.min(...lv), hi = Math.max(...lv);
      scale = { lo: Math.floor((lo - 15) / 10) * 10, hi: Math.ceil((hi + 15) / 10) * 10 };
      drawAxis();
      lines.forEach(l => {
        const r = rowMap[l.id]; if (!r) return;
        let txt;
        if (l.id === 'd') txt = fr(l.value, 0) + kit.NBSP + 'km';
        else if (LEVELS[l.id] || PARTS[l.id]) txt = fr(Math.abs(l.value) < 0.05 ? 0 : l.value, 1) + kit.NBSP + l.unit;
        else txt = signed(l.value) + kit.NBSP + l.unit;
        r.val.textContent = txt;
        const c = ch[l.id];
        if (c) {
          const a = pct(Math.min(c.from, c.to)), z = pct(Math.max(c.from, c.to));
          r.seg.style.left = a + '%'; r.seg.style.width = Math.max(0.35, z - a) + '%';
          r.seg.hidden = !!c.level && l.id !== 'eirp';
          r.dot.style.left = pct(c.to) + '%'; r.dot.hidden = false;
          r.row.dataset.dir = c.level ? 'level' : (l.value >= 0 ? 'gain' : 'loss');
          if (r.handle) r.handle.style.left = pct(c.to) + '%';
        } else { r.seg.hidden = true; r.dot.hidden = true; }
      });
      const p = data.p;
      if (rowMap.eirp && rowMap.eirp.handle) {
        const hd = rowMap.eirp.handle;
        hd.setAttribute('aria-valuemin', '-13'); hd.setAttribute('aria-valuemax', '10'); hd.setAttribute('aria-valuenow', b.eirpDbw.toFixed(1));
        hd.setAttribute('aria-valuetext', 'PIRE ' + fr(b.eirpDbw, 1) + ' dBW, soit ' + fr(p.eirpW, 2) + ' W');
      }
      if (rowMap.rb && rowMap.rb.handle) {
        const hd = rowMap.rb.handle, R = GLMission.BITRATES;
        hd.setAttribute('aria-valuemin', String(R[0])); hd.setAttribute('aria-valuemax', String(R[R.length - 1])); hd.setAttribute('aria-valuenow', String(p.rb));
        hd.setAttribute('aria-valuetext', fr(p.rb, 0) + ' bit/s');
      }
      if (rowMap.grx) rowMap.grx.row.querySelector('.lk-label').setAttribute('aria-pressed', String(p.rxAnt === 'yagi'));
      const st = VERDICT[b.verdict] || 'ko', w = kit.status(st);
      marginBox.dataset.status = st;
      marginBox.querySelector('[data-lk-margin]').textContent = signed(b.margin) + kit.NBSP + 'dB';
      marginBox.querySelector('[data-lk-verdict]').textContent = w.icon + ' ' + w.word + ' à ' + fr(elev, 0) + '°';
      elIn.value = String(elev); elOut.textContent = fr(elev, 0) + '°';
      antSeg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.ant === p.rxAnt)));
      envSeg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.env === p.env)));
      sum.textContent = data.minEl == null ? 'La liaison ne ferme à aucune élévation' : data.minEl === 0 ? 'La liaison ferme dès l’horizon' : 'La liaison ferme au-dessus de ' + fr(data.minEl, 1) + '°';
      chartBox.querySelector('[data-lk-min]').textContent = data.at.map(a => 'Marge à ' + fr(a.e, 0) + '° : ' + signed(a.m) + kit.NBSP + 'dB').join(' · ');
      foot.textContent = 'Méthode : Wertz et al., « Space Mission Engineering » (SMAD), 2011 ; hypothèses SunuGround § 19 · GLLink.budget, orbite circulaire à '
        + fr(data.hKm, 0) + kit.NBSP + 'km, Terre sphérique, ' + fr(p.fMHz, 1) + kit.NBSP + 'MHz. Marques : C calculé, S constante, H hypothèse.';
      drawChart();
    }

    /* ------------------------------------------------------------ chart */
    function drawChart() {
      const W = Math.max(220, Math.round(chartBox.clientWidth || 320)), H = Math.round(Math.min(220, Math.max(160, W * 0.62)));
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.textContent = '';
      const m = { l: 34, r: 10, t: 12, b: 26 }, cw = W - m.l - m.r, chh = H - m.t - m.b;
      const ms = data.curve.map(c => c.margin);
      let lo = Math.min(-5, ...ms), hi = Math.max(5, ...ms);
      lo = Math.floor(lo / 5) * 5; hi = Math.ceil(hi / 5) * 5;
      const X = e => m.l + (e / 90) * cw, Y = v => m.t + (1 - (v - lo) / (hi - lo)) * chh;
      svg.__map = { m, cw, W };
      const stepY = hi - lo > 40 ? 10 : 5;
      for (let v = lo; v <= hi; v += stepY) {
        svg.appendChild(s('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === 0 ? 'lk-c-zero' : 'lk-c-grid' }));
        const t = s('text', { x: m.l - 6, y: Y(v) + 4, class: 'lk-c-tick', 'text-anchor': 'end' }); t.textContent = fr(v, 0); svg.appendChild(t);
      }
      [0, 30, 60, 90].forEach(e => { const t = s('text', { x: X(e), y: H - 8, class: 'lk-c-tick', 'text-anchor': e === 0 ? 'start' : e === 90 ? 'end' : 'middle' }); t.textContent = e + '°'; svg.appendChild(t); });
      const dpath = data.curve.map((c, i) => (i ? 'L' : 'M') + X(c.el).toFixed(1) + ' ' + Y(c.margin).toFixed(1)).join(' ');
      svg.appendChild(s('path', { d: dpath, class: 'lk-c-curve' }));
      if (data.minEl != null && data.minEl > 0) {
        svg.appendChild(s('line', { x1: X(data.minEl), x2: X(data.minEl), y1: m.t, y2: H - m.b, class: 'lk-c-min' }));
        const right = data.minEl > 55;
        const t = s('text', { x: X(data.minEl) + (right ? -4 : 4), y: H - m.b - 6, class: 'lk-c-label', 'text-anchor': right ? 'end' : 'start' }); t.textContent = 'ferme dès ' + fr(data.minEl, 1) + '°'; svg.appendChild(t);
      }
      const cy = Y(data.b.margin);
      svg.appendChild(s('line', { x1: X(elev), x2: X(elev), y1: m.t, y2: H - m.b, class: 'lk-c-cursor' }));
      svg.appendChild(s('circle', { cx: X(elev), cy, r: 4.5, class: 'lk-c-dot' }));
      const lab = s('text', { x: X(elev) + (elev > 60 ? -6 : 6), y: m.t + 10, class: 'lk-c-now', 'text-anchor': elev > 60 ? 'end' : 'start' });
      lab.textContent = signed(data.b.margin) + ' dB'; svg.appendChild(lab);
      svg.setAttribute('aria-valuenow', String(elev)); svg.setAttribute('aria-valuetext', fr(elev, 0) + '°, marge ' + signed(data.b.margin) + ' dB');
    }

    /* ------------------------------------------------------------ interactions */
    function refresh() { data = compute(); render(); }
    function setElev(e) { const v = Math.max(0, Math.min(90, Math.round(e))); if (v === elev) return; elev = v; refresh(); }
    elIn.addEventListener('input', () => setElev(+elIn.value));
    antSeg.addEventListener('click', e => { const b = e.target.closest('[data-ant]'); if (b && b.dataset.ant !== data.p.rxAnt) kit.set(ctx, 'ant', b.dataset.ant, b.dataset.ant === 'yagi' ? 'Antenne Yagi' : 'Antenne fixe'); });
    envSeg.addEventListener('click', e => { const b = e.target.closest('[data-env]'); if (b && b.dataset.env !== data.p.env) kit.set(ctx, 'env', b.dataset.env, b.dataset.env === 'quiet' ? 'Site calme' : 'En ville'); });
    rowsEl.addEventListener('click', e => {
      const t = e.target.closest('[data-toggle]');
      if (t) { const next = data.p.rxAnt === 'yagi' ? 'fixed' : 'yagi'; kit.set(ctx, 'ant', next, next === 'yagi' ? 'Antenne Yagi' : 'Antenne fixe'); return; }
      const row = e.target.closest('.lk-row');
      if (row && ctx.select) { const key = { eirp: 'eirpW', rb: 'rb', grx: 'ant' }[row.dataset.line]; if (key) ctx.select(kit.path(ctx, key)); }
    });
    const dbAt = (track, x) => { const r = track.getBoundingClientRect(); return scale.lo + ((x - r.left) / r.width) * (scale.hi - scale.lo); };
    function applyEirp(dbw) {
      const v = Math.max(-13, Math.min(10, dbw)), w = Math.pow(10, v / 10), wr = w >= 1 ? Math.round(w * 10) / 10 : Math.round(w * 100) / 100;
      const next = Math.max(0.05, wr);
      if (Math.abs(next - data.p.eirpW) > 1e-9) ctx.set(kit.path(ctx, 'eirpW'), next, 'PIRE');
    }
    function applyRb(rb) { if (rb !== data.p.rb) ctx.set(kit.path(ctx, 'rb'), rb, 'Débit'); }
    function nearestRate(contribDb) {
      const R = GLMission.BITRATES; let best = R[0], bd = Infinity;
      R.forEach(r => { const d = Math.abs(-10 * Math.log10(r) - contribDb); if (d < bd) { bd = d; best = r; } });
      return best;
    }
    rowsEl.addEventListener('pointerdown', e => {
      const row = e.target.closest('.lk-row.is-editable');
      if (!row || !e.target.closest('.lk-track')) return;
      const id = row.dataset.line;
      if (id !== 'eirp' && id !== 'rb') return;
      e.preventDefault();
      const track = rowMap[id].track;
      drag = { id, track, pid: e.pointerId, x0: e.clientX, v0: id === 'eirp' ? data.b.eirpDbw : -10 * Math.log10(data.p.rb), onHandle: !!e.target.closest('[data-handle]') };
      try { track.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      root.classList.add('is-dragging');
      if (rowMap[id].handle) rowMap[id].handle.focus({ preventScroll: true });
      move(e);
    });
    function move(e) {
      if (!drag || e.pointerId !== drag.pid) return;
      // scrub: 0,2 dB per pixel from where the row was taken (a click on the track jumps to the pointer first)
      if (!drag.onHandle && e.type === 'pointerdown') { const x = dbAt(drag.track, e.clientX); drag.v0 = drag.id === 'eirp' ? x : x - data.b.cn0; }
      const v = drag.v0 + (e.clientX - drag.x0) * 0.2;
      if (drag.id === 'eirp') applyEirp(v); else applyRb(nearestRate(v));
    }
    rowsEl.addEventListener('pointermove', move);
    const end = e => { if (!drag || (e && e.pointerId !== drag.pid)) return; try { drag.track.releasePointerCapture(drag.pid); } catch (err) { /* ignore */ } drag = null; root.classList.remove('is-dragging'); };
    rowsEl.addEventListener('pointerup', end); rowsEl.addEventListener('pointercancel', end);
    rowsEl.addEventListener('keydown', e => {
      const hd = e.target.closest('[data-handle]'); if (!hd) return;
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      if (hd.dataset.handle === 'eirp') applyEirp(data.b.eirpDbw + dir * (e.shiftKey ? 3 : 0.5));
      else { const R = GLMission.BITRATES, i = R.indexOf(data.p.rb); applyRb(R[Math.max(0, Math.min(R.length - 1, (i < 0 ? 1 : i) + dir))]); }
    });
    // chart cursor
    let cdrag = null;
    const elevAt = x => { const r = svg.getBoundingClientRect(), mp = svg.__map; if (!mp || !r.width) return elev; const vx = (x - r.left) * (mp.W / r.width); return ((vx - mp.m.l) / mp.cw) * 90; };
    svg.addEventListener('pointerdown', e => { cdrag = e.pointerId; try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } setElev(elevAt(e.clientX)); });
    svg.addEventListener('pointermove', e => { if (cdrag === e.pointerId) setElev(elevAt(e.clientX)); });
    const cend = () => { cdrag = null; };
    svg.addEventListener('pointerup', cend); svg.addEventListener('pointercancel', cend);
    svg.addEventListener('keydown', e => {
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (e.key === 'Home') { e.preventDefault(); setElev(0); } else if (e.key === 'End') { e.preventDefault(); setElev(90); }
      else if (dir) { e.preventDefault(); setElev(elev + dir * (e.shiftKey ? 10 : 1)); }
    });
    // layout
    // under 1 100 px (laptop at 125 to 150 %, side columns open) the chart goes under the ladder; under 760 px, narrow ladder
    const narrow = () => { const w = root.clientWidth; root.classList.toggle('is-narrow', w > 0 && w < 760); root.classList.toggle('is-stack', w > 0 && w < 1100); };
    let lastW = 0;
    const ro = 'ResizeObserver' in window ? new ResizeObserver(() => { narrow(); const w = chartBox.clientWidth; if (data && w !== lastW) { lastW = w; render(); } }) : null;
    if (ro) ro.observe(root);
    narrow();
    refresh();

    return {
      update() { refresh(); },
      resize() { narrow(); if (data) render(); },
      destroy() { if (ro) ro.disconnect(); root.remove(); },
      elevation(e) { if (e == null) return elev; setElev(e); return elev; },
      budget: () => data && data.b,
    };
  }

  kit.register('liaison', { label: 'Liaison', key: '4', order: 4, mount });
})();
