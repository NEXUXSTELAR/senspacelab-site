/* SenSpaceLab v7 — scene3d/labels.js : accessible HTML labels for GLScene (lot A, agent A1 ; integration Z1).
 * Labels are real DOM text over the canvas: read by screen readers, selectable, never baked in pixels.
 * A pickable label is a <button>: Tab reaches it, Entrée or Espace emits the same 'pick' as a click in the scene,
 * focus or hover lights the object up (same 120 ms as a pointer hover). Hidden when the point is behind the Earth,
 * except labels marked keep (satellites): those stay, dimmed (is-behind).
 *
 *   const L = GLScene3D.labels.create(layer, { onPick(kind, id), onHover(kind, id | null) })
 *   L.set(key, { text, title, kind, id, status, pickable, world: () => [x, y, z] | null, offset: [dx, dy], cls,
 *                mode: 'always' | 'hover', priority })
 *   L.remove(key) ; L.update(project, avoid?, disk?) (disk { x, y, r }: the Earth on screen, kept clear of labels behind it ; project(world) -> { x, y, front } ; avoid: [{ x0, y0, x1, y1 }] in layer
 *   pixels, areas no label may cover) ; L.hover(kind, id | null)
 *   L.select(kind, id | null) ; L.dispose()
 *
 * Reading rules (Z1, 4/12/2026):
 *   - mode 'hover': the label is quiet (transparent, no pointer) until its object is hovered, focused or selected ;
 *     it stays in the tab order, and shows itself when it gets the keyboard focus ;
 *   - title: full name in the native tooltip and in the accessible name, the short text stays on screen ;
 *   - two visible labels never overlap: the one of lower priority (selected > hovered > satellite > station > place)
 *     steps back (is-crowded) until the other moves away or it is hovered.
 *
 * The scene breathes (S4, 4/12/2026, rule 3 of docs/v7/simplification-S.md):
 *   - only the MAIN object keeps its label on screen: the item set with main: true, else the first satellite in mode
 *     'always'. Every other engine label (other satellites, stations, places such as Dakar) is quiet until hovered,
 *     focused or selected. Labels of free items (kind 'free', the simulations' own captions) keep their mode ;
 *   - an object behind the Earth has no label at rest (only when hovered, focused or selected) ;
 *   - never more than MAX (3) engine labels at once: past that, the lowest priorities step back ;
 *   - never on the centre of the Earth's disk (CORE = 45 % of its radius): a label that would cover it is moved out
 *     along the line from the centre through its point.
 */
(function (root) {
  'use strict';
  const PRIO = { sat: 50, orbit: 50, station: 30, place: 10 };
  const MAX = 3, CORE = 0.45;
  function create(layer, cb = {}) {
    const items = new Map();
    let sel = { kind: null, id: null }, hov = { kind: null, id: null };
    function set(key, o) {
      let it = items.get(key);
      if (!it) {
        const el = document.createElement(o.pickable ? 'button' : 'span');
        el.className = 'gl-scene-label' + (o.cls ? ' ' + o.cls : '');
        if (o.pickable) {
          el.type = 'button';
          el.addEventListener('click', e => { e.stopPropagation(); cb.onPick && cb.onPick(it.o.kind, it.o.id); });
          el.addEventListener('pointerenter', () => cb.onHover && cb.onHover(it.o.kind, it.o.id));
          el.addEventListener('pointerleave', () => cb.onHover && cb.onHover(null, null));
          el.addEventListener('focus', () => { it.focused = true; cb.onHover && cb.onHover(it.o.kind, it.o.id); });
          el.addEventListener('blur', () => { it.focused = false; cb.onHover && cb.onHover(null, null); });
        } else el.setAttribute('aria-hidden', o.decorative ? 'true' : 'false');
        const dot = document.createElement('i'); dot.setAttribute('aria-hidden', 'true');
        const txt = document.createElement('span'); txt.className = 'gl-scene-label-text';
        el.append(dot, txt);
        layer.appendChild(el);
        it = { el, txt, o: {}, x: -1, y: -1, shown: null, w: 0, h: 0, focused: false };
        items.set(key, it);
      }
      it.o = Object.assign(it.o, o);
      if (o.text != null && it.txt.textContent !== o.text) { it.txt.textContent = o.text; it.w = 0; }
      if ('title' in o) { if (o.title && o.title !== it.o.text) it.el.title = o.title; else it.el.removeAttribute('title'); }
      if (o.status) it.el.dataset.status = o.status;
      if (o.kind) it.el.dataset.kind = o.kind;
      return it.el;
    }
    function remove(key) { const it = items.get(key); if (it) { it.el.remove(); items.delete(key); } }
    const same = (a, b) => a === b || (a === 'orbit' && b === 'sat') || (a === 'sat' && b === 'orbit');
    const isSel = it => !!sel.kind && String(it.o.id) === sel.id && same(sel.kind, it.o.kind);
    const isHov = it => !!hov.kind && String(it.o.id) === hov.id && same(hov.kind, it.o.kind);
    // a rectangle and a disk overlap
    const hitsDisk = (x0, y0, x1, y1, d) => { const cx = Math.max(x0, Math.min(d.x, x1)), cy = Math.max(y0, Math.min(d.y, y1)); return Math.hypot(cx - d.x, cy - d.y) < d.r; };
    // the main object: marked main, else the first satellite whose label is always shown
    function mainItem() {
      let first = null;
      for (const it of items.values()) {
        if (it.o.main) return it;
        if (!first && (it.o.kind === 'sat' || it.o.kind === 'orbit') && it.o.mode !== 'hover') first = it;
      }
      return first;
    }
    // moves a label (x, y, w, h) out of the core of the disk along the line from the centre through (px, py)
    function clearCore(x, y, w, h, px, py, d) {
      const core = { x: d.x, y: d.y, r: d.r * CORE };
      if (!hitsDisk(x, y, x + w, y + h, core)) return [x, y];
      let dx = px - d.x, dy = py - d.y; const l = Math.hypot(dx, dy);
      if (l < 1) { dx = 0.7; dy = -0.7; } else { dx /= l; dy /= l; }
      for (let k = 1; k <= 60; k++) {
        const nx = Math.round(x + dx * k * 6), ny = Math.round(y + dy * k * 6);
        if (!hitsDisk(nx, ny, nx + w, ny + h, core)) return [nx, ny];
      }
      return [x, y];
    }
    function update(project, avoid, disk) {
      const live = [], W = layer.clientWidth || 0, H = layer.clientHeight || 0, main = mainItem(), now = (root.performance || Date).now();
      items.forEach(it => {
        const w = it.o.world && it.o.world();
        const p = w ? project(w) : null;
        const s = isSel(it), lit = s || isHov(it) || it.focused;
        const engine = it.o.kind !== 'free';
        // behind the Earth: at rest the label of a hidden object is quiet (no label floating over the globe, S2, 4/12/2026),
        // still in the tab order ; hovered, focused or selected it shows, dimmed and off the disk
        // near the limb a moving point can flip front / behind from one frame to the next: the state changes only once
        // it has held 250 ms, and the label never cross-fades on that change (no half-faded label on the edge, S6)
        const awayNow = !!(p && !p.front && it.o.keep && (p.inView != null ? p.inView : false));
        if (it.away == null) it.away = awayNow;
        else if (awayNow !== it.away) { if (!it.awaySince) it.awaySince = now; else if (now - it.awaySince > 250) { it.away = awayNow; it.awaySince = 0; } }
        else it.awaySince = 0;
        const away = it.away;
        if (away !== it.awayCls) { it.el.classList.toggle('is-away', away); it.awayCls = away; }
        const quiet = !lit && (it.o.mode === 'hover' || (engine && it !== main) || away);
        const behind = away && !quiet;
        const show = !!(p && (away ? !p.front : p.front) && it.o.visible !== false);
        if (show !== it.shown) { it.el.hidden = !show; it.shown = show; }
        if (behind !== it.behind) { it.el.classList.toggle('is-behind', behind); it.behind = behind; it.w = 0; }
        if (quiet !== it.quiet) { it.el.classList.toggle('is-quiet', quiet); it.quiet = quiet; }
        if (s !== it.sel) { it.el.classList.toggle('is-selected', s); it.sel = s; }
        if (!show) return;
        const off = it.o.offset || [0, 0];
        let x = Math.round(p.x + off[0]), y = Math.round(p.y + off[1]);
        // near the right edge the label goes to the left of its point, never cut by the frame
        if (W && !it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }   // measured now: a still scene may draw no second frame
        if (W && it.w && x + it.w > W - 4) x = Math.max(4, Math.round(p.x - Math.abs(off[0]) - it.w));
        // behind the Earth (P1): never laid on the globe ; moved out past the limb on the satellite's side, else hidden
        if (behind && disk) {
          if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
          if (hitsDisk(x, y, x + it.w, y + it.h, disk)) {
            const H = layer.clientHeight || 0;
            let dx = p.x - disk.x, dy = p.y - disk.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; if (l < 1) { dx = 1; dy = 0; }
            const ax = disk.x + dx * (disk.r + 10), ay = disk.y + dy * (disk.r + 10);
            x = Math.round(dx >= 0 ? ax + 4 : ax - it.w - 4); y = Math.round(dy >= 0 ? ay : ay - it.h);
            if (Math.abs(dy) < 0.35) y = Math.round(ay - it.h / 2);
            if (W) x = Math.max(4, Math.min(W - it.w - 4, x)); if (H) y = Math.max(4, Math.min(H - it.h - 4, y));
            if (hitsDisk(x, y, x + it.w, y + it.h, disk)) { if (it.shown) { it.el.hidden = true; it.shown = false; } return; }
          }
        }
        // never on the centre of the disk (front labels: those behind are handled above)
        if (!behind && disk && !quiet && it.o.kind !== 'free') {
          if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
          [x, y] = clearCore(x, y, it.w, it.h, p.x, p.y, disk);
          if (W) x = Math.max(4, Math.min(W - it.w - 4, x)); if (H) y = Math.max(4, Math.min(H - it.h - 4, y));
        }
        if (x !== it.x || y !== it.y) { it.el.style.transform = `translate(${x}px, ${y}px)`; it.x = x; it.y = y; }
        if (!quiet) live.push({ it, prio: (s ? 100 : 0) + (lit ? 90 : 0) + (it.o.priority != null ? it.o.priority : (PRIO[it.o.kind] || 20)) + (behind ? -15 : 0) });
      });
      // overlaps: the lower priority steps back
      live.sort((a, b) => b.prio - a.prio);
      const kept = (avoid || []).slice();   // page overlays laid on the scene (titles, panels): labels keep clear of them
      let shown = 0;
      live.forEach(({ it }) => {
        if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
        const r = { x0: it.x - 2, y0: it.y - 2, x1: it.x + it.w + 2, y1: it.y + it.h + 2 };
        const engine = it.o.kind !== 'free';
        const hit = (it.w > 0 && kept.some(k => r.x0 < k.x1 && r.x1 > k.x0 && r.y0 < k.y1 && r.y1 > k.y0)) || (engine && shown >= MAX);
        if (!hit && engine) shown++;
        if (hit !== !!it.crowded) { it.el.classList.toggle('is-crowded', hit); it.crowded = hit; }
        if (!hit) kept.push(r);
      });
      items.forEach(it => { if ((it.quiet || !it.shown) && it.crowded) { it.el.classList.remove('is-crowded'); it.crowded = false; } });
    }
    function hover(kind, id) {
      hov = { kind: kind || null, id: kind ? String(id) : null };
      items.forEach(it => it.el.classList.toggle('is-hover', isHov(it)));
    }
    function select(kind, id) { sel = { kind: kind && id != null ? kind : null, id: kind && id != null ? String(id) : null }; }
    function dispose() { items.forEach(it => it.el.remove()); items.clear(); }
    return { set, remove, update, hover, select, dispose, items };
  }
  root.GLScene3D = root.GLScene3D || {};
  root.GLScene3D.labels = { create };
})(window);
