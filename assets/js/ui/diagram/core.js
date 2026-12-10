/* SenSpaceLab v7 — interactive course diagrams (GLDiagram). Lot H, docs/v7/R6_cours_enrichis.md §4.3.
 * A diagram is an exact line drawing (SVG) with ONE visible control (a range input or buttons) that the hand
 * can also drive by dragging the object itself. It reads a pure engine (js/core/*.js) and computes nothing on
 * its own: every number it prints comes from an engine call and carries the mark C (GLMarks).
 *
 *   GLDiagram.register(name, factory)       factory(api, params) -> { state(), set(params), reveal(), dispose() }
 *   const d = GLDiagram.create(name, container, params, { onChange, compact })
 *   d.el, d.state(), d.set(params), d.reveal() -> Promise, d.on('change', fn) -> off, d.dispose()
 *
 * 3D: when the scene engine of lot A exists (window.GLScene, contrats §8) a diagram may offer a « Plan / 3D »
 * switch through api.scene3d(...). Without it, the 2D drawing is the only view (no fake 3D, no second renderer).
 * Classic script, no module, works in file://.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const registry = {};
  const D2R = Math.PI / 180;

  /* ------------------------------------------------------------ number formatting (French) */
  function fmt(x, digits = 1) {
    if (x == null || !isFinite(x)) return '—';
    return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x).replace('-', '−');
  }
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Value with its C mark: text + engine function + arguments (GLMarks when the shell is loaded). */
  /** French typography: the degree sign sticks to the number, every other unit after a no-break space. */
  const withUnit = u => (!u ? '' : u === '°' ? '°' : ' ' + u);
  function val(x, digits, unit, fn, args, extra = {}) {
    const text = fmt(x, digits) + (unit ? ' ' + unit : '');
    if (root.GLMarks && fn) return root.GLMarks.html(text, Object.assign({ mark: 'C', fn, args }, extra));
    return `<span class="gl-val">${esc(text)}</span>`;
  }

  /* ------------------------------------------------------------ DOM and SVG helpers */
  function h(tag, attrs, parent, text) {
    const svg = /^(svg|g|path|circle|ellipse|line|polyline|polygon|rect|text|tspan|defs|marker|clipPath|pattern|title|desc|use)$/.test(tag);
    const e = svg ? document.createElementNS(NS, tag) : document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.setAttribute('class', v);
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function attr(e, attrs) { for (const k in attrs) { const v = attrs[k]; if (v == null) e.removeAttribute(k); else e.setAttribute(k, v); } return e; }
  const pt = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
  function arcPath(cx, cy, r, a0, a1) {   // angles in degrees, 0 = up, clockwise
    const p = a => [cx + r * Math.sin(a * D2R), cy - r * Math.cos(a * D2R)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0, sweep = a1 > a0 ? 1 : 0;
    return `M${pt(x0, y0)}A${r},${r} 0 ${large} ${sweep} ${pt(x1, y1)}`;
  }

  /** Pointer position in SVG user units. */
  function svgPoint(svg, e) {
    const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 };
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const q = p.matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  }
  /** Drag an SVG element; onMove({ x, y }) in SVG units. The element gets a grab cursor and a touch-action. */
  function drag(svg, target, onMove, onEnd) {
    target.classList.add('dg-grab');
    let on = false;
    const move = e => { if (!on) return; e.preventDefault(); onMove(svgPoint(svg, e)); };
    const up = e => { if (!on) return; on = false; target.classList.remove('is-dragging'); try { target.releasePointerCapture(e.pointerId); } catch (x) { /* */ } if (onEnd) onEnd(); };
    target.addEventListener('pointerdown', e => { on = true; target.classList.add('is-dragging'); try { target.setPointerCapture(e.pointerId); } catch (x) { /* */ } e.preventDefault(); onMove(svgPoint(svg, e)); });
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  }

  /* ------------------------------------------------------------ controls (the one visible command) */
  let uid = 0;
  /**
   * A labelled range input. opts: { label, min, max, step, value, unit, digits, log, format(v) -> text }.
   * With log: true the input runs on 0..1000 and maps to min..max on a logarithmic scale (altitudes).
   */
  function slider(parent, opts) {
    const id = 'dg-r-' + (++uid);
    const wrap = h('div', { class: 'dg-control' }, parent);
    const lab = h('label', { for: id, class: 'dg-control-label' }, wrap, opts.label);
    const out = h('output', { for: id, class: 'dg-control-value', 'aria-live': 'off' }, wrap);
    const log = !!opts.log;
    const input = h('input', { type: 'range', id, class: 'range dg-range', min: log ? 0 : opts.min, max: log ? 1000 : opts.max, step: log ? 1 : (opts.step || 1) }, wrap);
    const toPos = v => log ? Math.round(1000 * Math.log(v / opts.min) / Math.log(opts.max / opts.min)) : v;
    const fromPos = p => {
      if (!log) return +p;
      let v = opts.min * Math.pow(opts.max / opts.min, p / 1000);
      const s = opts.step || 1; v = Math.round(v / s) * s;
      return Math.min(opts.max, Math.max(opts.min, v));
    };
    const text = v => opts.format ? opts.format(v) : fmt(v, opts.digits || 0) + (opts.unit ? ' ' + opts.unit : '');
    let value = opts.value;
    const paint = () => {
      out.textContent = text(value); input.setAttribute('aria-valuetext', text(value));
      const p = (toPos(value) - +input.min) / (+input.max - +input.min);
      input.style.setProperty('--p', (100 * Math.min(1, Math.max(0, p))).toFixed(1) + '%');
    };
    input.value = toPos(value); paint();
    const listeners = [];
    input.addEventListener('input', () => { value = fromPos(input.value); paint(); listeners.forEach(fn => fn(value)); });
    return {
      el: wrap, input, label: lab,
      get value() { return value; },
      set(v, silent) { value = Math.min(opts.max, Math.max(opts.min, v)); input.value = toPos(value); paint(); if (!silent) listeners.forEach(fn => fn(value)); },
      on(fn) { listeners.push(fn); },
    };
  }
  /** A segmented choice (aria-pressed buttons). items: [[value, label]]. */
  function choice(parent, label, items, value, onPick) {
    const wrap = h('div', { class: 'dg-control dg-control-choice' }, parent);
    h('span', { class: 'dg-control-label', id: 'dg-c-' + (++uid) }, wrap, label);
    const seg = h('div', { class: 'gl-seg dg-seg', role: 'group', 'aria-labelledby': 'dg-c-' + uid }, wrap);
    const btns = items.map(([v, l]) => {
      const b = h('button', { type: 'button', 'aria-pressed': String(v === value) }, seg, l);
      b.addEventListener('click', () => { set(v); onPick(v); });
      return [v, b];
    });
    function set(v) { value = v; btns.forEach(([x, b]) => b.setAttribute('aria-pressed', String(x === v))); }
    return { el: wrap, set, get value() { return value; } };
  }

  /* ------------------------------------------------------------ motion */
  const reduced = () => (root.GLMotion ? root.GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced');
  /** Tween a number from a to b over ms (linear for physical time). Reduced motion: jumps to b. -> Promise */
  function tween(a, b, ms, step, ease) {
    return new Promise(res => {
      if (reduced() || ms <= 0) { step(b); res(); return; }
      const t0 = performance.now();
      const e = ease || (u => 1 - Math.pow(1 - u, 3));
      const tick = now => {
        const u = Math.min(1, Math.max(0, (now - t0) / ms));   // the frame time can precede t0
        step(a + (b - a) * e(u));
        if (u < 1) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
  }

  /* ------------------------------------------------------------ optional 3D (lot A scene engine) */
  function has3d() { try { return !!(root.GLScene && root.GLScene.supported && root.GLScene.supported()); } catch (e) { return false; } }
  /**
   * Adds a « Plan / 3D » switch to a diagram when GLScene exists. configure(scene, state) maps the diagram state
   * to the scene (setOrbit, setStations…). Returns { update(state), dispose() } or null.
   */
  function scene3d(ctx, label, configure) {
    if (!has3d()) return null;
    let scene = null, mode = 'plan';
    const holder = h('div', { class: 'dg-3d scene-frame', 'data-surface': 'night', hidden: true }, ctx.figure);
    const sw = choice(ctx.controls, 'Vue', [['plan', 'Plan'], ['3d', '3D']], 'plan', v => {
      mode = v;
      holder.hidden = v !== '3d'; ctx.svg.style.display = v === '3d' ? 'none' : '';
      if (v === '3d' && !scene) { scene = root.GLScene.create(holder, { quality: 'auto', label }); }
      if (scene) { if (v === '3d') { scene.resume(); configure(scene, ctx.state()); } else scene.pause(); }
    });
    sw.el.classList.add('dg-view-switch');
    return {
      update(state) { if (scene && mode === '3d') configure(scene, state); },
      dispose() { if (scene) scene.dispose(); scene = null; },
    };
  }

  /* ------------------------------------------------------------ labels stay readable on a phone (pass v8)
   * Labels keep ~11 px on screen, so they grow (in drawing units) when the drawing shrinks. A label pushed past the
   * edge of the drawing slides back inside; a line wider than the whole drawing (a caption) leaves the SVG and is
   * written under it as HTML (.dg-svgnote), in the same words. Runs after each resize and each change of state. */
  function keepInside(s) {
    const sr = s.getBoundingClientRect();
    if (!sr.width || !sr.height || s.style.display === 'none') return;
    const texts = [...s.querySelectorAll('text')];
    texts.forEach(t => { t.style.translate = ''; if (t.dataset.dgOut) { t.style.display = ''; delete t.dataset.dgOut; } if (t.dataset.dgHide) { t.style.visibility = ''; delete t.dataset.dgHide; } });
    const out = [];
    texts.forEach(t => {
      const r = t.getBoundingClientRect(); if (!r.width || !t.textContent.trim()) return;
      const m = t.getScreenCTM(); if (!m || Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6) return;   // rotated labels are left alone
      if (r.width > sr.width - 4) { out.push(t); return; }
      let dx = 0, dy = 0;
      if (r.left < sr.left + 2) dx = sr.left + 2 - r.left; else if (r.right > sr.right - 2) dx = sr.right - 2 - r.right;
      if (r.top < sr.top) dy = sr.top - r.top; else if (r.bottom > sr.bottom) dy = sr.bottom - r.bottom;
      if (dx || dy) t.style.translate = `${(dx / m.a).toFixed(2)}px ${(dy / m.d).toFixed(2)}px`;
    });
    out.forEach(t => { t.dataset.dgOut = '1'; t.style.display = 'none'; });
    declutter(texts.filter(t => !t.dataset.dgOut));
    let note = s.nextElementSibling && s.nextElementSibling.classList.contains('dg-svgnote') ? s.nextElementSibling : null;
    const text = out.map(t => t.textContent.trim()).join(' ');
    if (!text) { if (note) note.remove(); return; }
    if (!note) { note = h('p', { class: 'dg-svgnote caption' }); s.after(note); }
    if (note.textContent !== text) note.textContent = text;
  }

  /* Two labels that cover each other: the secondary one is hidden (a tick, a town name), never the label of the object
   * the hand moves, a verdict, a zone or a byte. Where nothing overlaps (the usual case on a computer), nothing is hidden. */
  const KEEP = '.dg-obj text, .dg-label, .dg-verdict-text, .dg-zone-label, .dg-byte-t, .dg-bit-t';
  function declutter(texts) {
    const boxes = texts.map(t => ({ t, r: t.getBoundingClientRect(), keep: t.matches(KEEP) })).filter(b => b.r.width && b.t.textContent.trim() && getComputedStyle(b.t).visibility !== 'hidden');
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i]; if (a.hidden) continue;
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j]; if (b.hidden) continue;
        const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (ox <= 3 || oy <= 0.35 * Math.min(a.r.height, b.r.height)) continue;
        const lose = a.keep && !b.keep ? b : (!a.keep && b.keep ? a : (a.keep && b.keep ? null : b));
        if (!lose) continue;
        lose.hidden = true; lose.t.dataset.dgHide = '1'; lose.t.style.visibility = 'hidden';
        if (lose === a) break;
      }
    }
  }

  /* ------------------------------------------------------------ registry */
  function register(name, factory) { registry[name] = factory; }
  function names() { return Object.keys(registry); }
  function create(name, container, params = {}, opts = {}) {
    const factory = registry[name];
    if (!factory) throw new Error('GLDiagram: unknown diagram ' + name);
    const el = h('div', { class: 'dg dg-' + name + (opts.compact ? ' is-compact' : ''), 'data-diagram': name }, container);
    const figure = h('div', { class: 'dg-figure' }, el);
    const listeners = new Set(), observers = [];
    const ctx = {
      el, figure, params: Object.assign({}, params), compact: !!opts.compact,
      controls: null, readout: null, svg: null,
      /** creates the SVG drawing with a viewBox and an accessible name */
      svgBox(w, hgt, label) {
        const s = h('svg', { viewBox: `0 0 ${w} ${hgt}`, class: 'dg-svg', role: 'img', 'aria-label': label, preserveAspectRatio: 'xMidYMid meet' }, figure);
        /* the drawing is scaled to its box: labels get a minimum size in user units so that they stay ~11 px on screen */
        const upd = () => { const r = s.getBoundingClientRect(); if (!r.width || !r.height) return; const k = Math.min(r.width / w, r.height / hgt); s.style.setProperty('--dg-min', (11.5 / k).toFixed(2) + 'px'); s.dispatchEvent(new CustomEvent('dg:scale')); keepInside(s); };
        if (root.ResizeObserver) { const ro = new ResizeObserver(upd); ro.observe(s); observers.push(ro); } else upd();
        ctx.svg = s; return s;
      },
      emit(state) { listeners.forEach(fn => { try { fn(state); } catch (e) { setTimeout(() => { throw e; }); } }); if (opts.onChange) opts.onChange(state); if (ctx.svg) keepInside(ctx.svg); },
      readoutHtml(html) { if (ctx.readout) ctx.readout.innerHTML = html; },
      state: () => ({}),
    };
    ctx.controls = h('div', { class: 'dg-controls' }, el);
    ctx.readout = h('div', { class: 'dg-readout', 'aria-live': 'polite' }, el);
    const inst = factory(ctx, ctx.params) || {};
    ctx.state = inst.state || ctx.state;
    const api = {
      el, name,
      state: () => ctx.state(),
      set(p) { Object.assign(ctx.params, p); if (inst.set) inst.set(p); },
      reveal() { return inst.reveal ? Promise.resolve(inst.reveal()) : Promise.resolve(); },
      on(ev, fn) { if (ev !== 'change') return () => {}; listeners.add(fn); return () => listeners.delete(fn); },
      focus() { const i = el.querySelector('input, button'); if (i) i.focus(); },
      dispose() { listeners.clear(); observers.forEach(o => o.disconnect()); if (inst.dispose) inst.dispose(); el.remove(); },
    };
    return api;
  }

  root.GLDiagram = { register, create, names, has: n => !!registry[n], fmt, val, esc, h, attr, pt, arcPath, svgPoint, drag, slider, choice, tween, reduced, has3d, scene3d, D2R };
})(window);
