/* SenSpaceLab — GLFullscreen : give a scene, a simulation, a map, a diagram or a figure the whole screen
 * (pass « téléphone », 10/12/2026 ; docs/DESIGN.md §6 « Plein écran »).
 *
 * Two modes, one bar on top with « Retour » (arrow, top left) :
 *  - live : the element itself (canvas, 3D scene, interactive diagram, map) is pinned over the whole screen. It keeps
 *           its listeners and its WebGL context : nothing is cloned. Inside, the finger never scrolls the page
 *           (touch-action: none, fullscreen.css). Option zoom: a selector inside the element that two fingers can
 *           pinch and move (one finger still drives the diagram ; once zoomed, one finger on an empty spot moves it).
 *  - zoom : a copy of a still figure (svg, img, table) fitted to the screen ; pinch, one-finger drag, double tap,
 *           mouse wheel, + / − / « Ajuster » (and the keys + − 0) zoom and move it.
 * It closes with « Retour », Escape, or the phone's back button (history.pushState / popstate).
 *
 * Markup : data-fs="live|zoom" on an element gives it a button (data-fs-title, data-fs-zoom="selector",
 * data-fs-pos="tr|tl|br|bl"). GLFullscreen.AUTO lists the places of the site handled without markup. The button is
 * shown on phones and touch screens only (fullscreen.css) ; GLFullscreen.open() works everywhere.
 * The pure helpers (bound, zoomAt, pinch) are exported for tests/unit/fullscreen.test.js. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLFullscreen = api;
})(typeof window !== 'undefined' ? window : globalThis, function (W) {
  'use strict';

  /* ------------------------------------------------------------------ pure geometry (tested) */
  const K_MIN = 1, K_MAX = 6;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /** One axis : content spans [pos + a·k, pos + (a + len)·k] in a window of size v. Centred when smaller than the
   *  window, otherwise kept so that it always covers the window (no empty band on a side). */
  function axis(pos, k, v, a, len) {
    const size = len * k;
    if (size <= v) return (v - size) / 2 - a * k;
    return Math.min(-a * k, Math.max(v - (a + len) * k, pos));
  }
  /** t = { k, x, y } : scale and translation of a layer whose origin is the window's top left corner.
   *  r = { l, t, w, h } : the content's box in the layer at k = 1. vw, vh : window size. */
  function bound(t, vw, vh, r, kMin = K_MIN, kMax = K_MAX) {
    const k = clamp(t.k, kMin, kMax);
    return { k, x: axis(t.x, k, vw, r.l, r.w), y: axis(t.y, k, vh, r.t, r.h) };
  }
  /** Scale to k2 keeping the window point (cx, cy) still. */
  function zoomAt(t, k2, cx, cy) {
    return { k: k2, x: cx - (cx - t.x) * k2 / t.k, y: cy - (cy - t.y) * k2 / t.k };
  }
  /** Two fingers moved from (a0, b0) to (a1, b1) : scale by the change of their distance around their old middle,
   *  then follow the middle. */
  function pinch(t, a0, b0, a1, b1, kMin = K_MIN, kMax = K_MAX) {
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y) || 1;
    const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }, m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
    const z = zoomAt(t, clamp(t.k * d1 / d0, kMin, kMax), m0.x, m0.y);
    return { k: z.k, x: z.x + m1.x - m0.x, y: z.y + m1.y - m0.y };
  }
  const pure = { bound, zoomAt, pinch, K_MIN, K_MAX };
  if (typeof document === 'undefined') return pure;

  /* ------------------------------------------------------------------ DOM */
  const D = document, html = D.documentElement;
  const BACK = '<svg width="20" height="20" aria-hidden="true" focusable="false"><use href="#i-back"/></svg>';
  const EXPAND = '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4"/></svg>';
  const reduced = () => html.dataset.motion === 'reduced';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const text = el => (el && el.textContent || '').replace(/\s+/g, ' ').trim();

  /** Places handled without markup, outermost first (an element inside one already handled gets no second button). */
  const AUTO = [
    { sel: '.ins-app > .gl-canvas', mode: 'live', title: () => text(D.querySelector('.ins-app h1, .gl-toolbar h1')) || 'Simulation', tools: '.gl-toolbar [data-play], .gl-toolbar [data-reset]' },
    { sel: '.mx-view-globe', mode: 'live', title: 'Globe des missions', pos: 'tl' },
    { sel: '.ob-canvas', mode: 'live', title: 'Observer : la carte et le globe' },
    { sel: '.hm-frame', mode: 'live', title: 'La Terre et GaindéSat-1A', pos: 'tr',
      before: el => { const t = el.querySelector('[data-hero-touch]'); if (t && !el.querySelector('.gl-scene')) t.click(); } },
    { sel: '.hm-cube-frame', mode: 'live', title: 'Maquette du CubeSat' },
    { sel: '.dg', mode: 'live', zoom: '.dg-svg', host: '.dg-figure', title: el => text((el.closest('.ls-screen') || D).querySelector('.ls-h, h2')) || 'Schéma' },
    { sel: '.gl-scene', mode: 'live', title: el => el.getAttribute('aria-label') || 'Scène 3D' },
    { sel: '.prose figure:not(.lesson-video):not(.photo-real)', mode: 'zoom', pick: 'svg, img, table', title: el => text(el.querySelector('figcaption')) || (el.querySelector('svg[aria-label]') || {}).ariaLabel || 'Figure' },
    { sel: 'figure.photo-real', mode: 'zoom', pick: 'img', title: el => text(el.querySelector('figcaption span, figcaption')) || 'Photo' },
    { sel: '.prose table', mode: 'zoom', wrap: true, title: el => text(el.querySelector('caption')) || 'Tableau' },
  ];

  let cur = null, seq = 0;

  /* ------------------------------------------------------------------ the button */
  function button(el, o = {}) {
    if (!el || el.hasAttribute('data-fs-ready')) return null;
    let host = o.host ? (typeof o.host === 'string' ? el.querySelector(o.host) : o.host) : el;
    if (o.wrap) { // a table : wrap it so that the button has a box to sit in
      const w = D.createElement('div'); w.className = 'gl-fs-wrap'; el.before(w); w.appendChild(el); host = w;
    }
    if (!host || host instanceof SVGElement) host = el.parentElement;
    el.setAttribute('data-fs-ready', '');
    if (getComputedStyle(host).position === 'static') host.classList.add('gl-fs-host');
    const b = D.createElement('button');
    b.type = 'button'; b.className = 'gl-fs-btn'; b.dataset.pos = o.pos || el.dataset.fsPos || 'tr';
    b.setAttribute('aria-label', 'Plein écran'); b.dataset.tip = 'Plein écran'; b.innerHTML = EXPAND;
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); open(el, Object.assign({}, o, { opener: b })); });
    host.appendChild(b);
    return b;
  }
  const resolve = (v, el) => (typeof v === 'function' ? v(el) : v);
  function enhance(scope) {
    const rootEl = scope || D;
    const list = AUTO.concat([{ sel: '[data-fs]', declared: true }]);
    for (const a of list) {
      rootEl.querySelectorAll(a.sel).forEach(el => {
        if (el.hasAttribute('data-fs-ready') || el.closest('.gl-fs, [data-fs-off]')) return;
        const up = el.parentElement && el.parentElement.closest('[data-fs-ready]');
        if (up || el.querySelector('[data-fs-ready]')) return;
        if (a.declared) {
          button(el, { mode: el.dataset.fs === 'zoom' ? 'zoom' : 'live', zoom: el.dataset.fsZoom, title: el.dataset.fsTitle });
        } else {
          button(el, { mode: a.mode, zoom: a.zoom, host: a.host, pick: a.pick, wrap: a.wrap, pos: a.pos, before: a.before, tools: a.tools, title: () => resolve(a.title, el) });
        }
      });
    }
  }

  /* ------------------------------------------------------------------ open / close */
  // an ancestor that becomes the containing block of position: fixed (the pinned element would not cover the screen)
  function trapsFixed(el) {
    for (let a = el.parentElement; a && a !== D.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.transform !== 'none' || s.perspective !== 'none' || (s.filter && s.filter !== 'none') || /paint|layout|strict|content/.test(s.contain || '') ||
        (s.containerType && s.containerType !== 'normal') || /transform|perspective|filter/.test(s.willChange || '')) return true;
    }
    return false;
  }
  function scrollers(el) {
    const out = [];
    for (let a = el.parentElement; a; a = a.parentElement) if (a.scrollTop || a.scrollLeft) out.push([a, a.scrollTop, a.scrollLeft]);
    return out;
  }

  function open(el, o = {}) {
    if (!el) return;
    if (cur) finish();
    const mode = o.mode === 'zoom' ? 'zoom' : 'live';
    if (o.before) try { o.before(el); } catch (e) { /* the page's own preparation */ }
    const title = resolve(o.title, el) || el.dataset.fsTitle || el.getAttribute('aria-label') || D.title.split(' · ')[0];
    const ov = D.createElement('div');
    ov.className = 'gl-fs'; ov.dataset.mode = mode;
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title + ', plein écran');
    ov.innerHTML = `<div class="gl-fs-bar"><button type="button" class="gl-fs-back" data-fs-back aria-label="Retour, quitter le plein écran">${BACK}<span>Retour</span></button>` +
      `<p class="gl-fs-title">${esc(title)}</p>` +
      (mode === 'zoom' || o.zoom ? `<div class="gl-fs-tools"><button type="button" data-fs-k="out" aria-label="Dézoomer">−</button><button type="button" data-fs-k="in" aria-label="Zoomer">+</button><button type="button" data-fs-k="fit" class="gl-fs-fit">Ajuster</button></div>` : '') +
      `<div class="gl-fs-tools" data-fs-proxies hidden></div></div><div class="gl-fs-stage"></div>`;
    const c = cur = { el, mode, ov, o, token: 'fs' + (++seq), prevFocus: D.activeElement, scroll: [W.scrollX, W.scrollY], scrollers: scrollers(el), ph: null, moved: false, zoom: null, bg: null };
    D.body.appendChild(ov);
    const stage = ov.querySelector('.gl-fs-stage');

    if (mode === 'live') {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (!/absolute|fixed/.test(cs.position)) {
        const ph = c.ph = D.createElement('div'); ph.className = 'gl-fs-ph'; ph.setAttribute('aria-hidden', 'true');
        ph.style.cssText = `width:${r.width}px;height:${r.height}px;margin:${cs.margin};grid-area:${cs.gridArea};flex:${cs.flex};align-self:${cs.alignSelf};justify-self:${cs.justifySelf};order:${cs.order}`;
        el.before(ph);
      }
      if (trapsFixed(el)) { c.moved = true; if (!c.ph) { c.ph = D.createElement('span'); c.ph.hidden = true; el.before(c.ph); } stage.appendChild(el); }
      if (/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) && !el.closest('[data-surface="night"]')) { c.bg = el.style.backgroundColor; el.style.backgroundColor = 'var(--bg)'; }
      el.classList.add('gl-fs-live');
      if (o.zoom) { const z = el.querySelector(o.zoom); if (z) c.zoom = liveZoom(z); }
    } else {
      c.zoom = stillZoom(el, o, stage);
    }
    if (o.tools) c.proxies = proxies(el, o.tools, ov.querySelector('[data-fs-proxies]'));
    html.classList.add('gl-fs-open');
    ov.addEventListener('click', onBarClick);
    try { W.history.pushState(Object.assign({}, W.history.state, { glFs: c.token }), ''); c.pushed = true; c.len = W.history.length; } catch (e) { c.pushed = false; }
    const back = ov.querySelector('[data-fs-back]');
    requestAnimationFrame(() => { back.focus({ preventScroll: true }); W.dispatchEvent(new Event('resize')); if (c.zoom) c.zoom.fit(); });
    el.dispatchEvent(new CustomEvent('gl:fullscreen', { bubbles: true, detail: { open: true, mode } }));
  }

  /** The page's main actions (« Tirer », « Effacer ») repeated in the bar : each proxy clicks its original and copies
   *  its look (icon, label, pressed, disabled) while the view is open. */
  function proxies(el, sel, box) {
    const scope = el.closest('.gl-app') || D;
    const list = [...scope.querySelectorAll(sel)].filter(b => b.offsetParent !== null || b.getClientRects().length);
    const mo = 'MutationObserver' in W ? new MutationObserver(() => list.forEach(sync)) : null;
    const pairs = new Map();
    function sync(orig) {
      const p = pairs.get(orig); if (!p) return;
      p.innerHTML = orig.innerHTML; p.disabled = !!orig.disabled;
      ['aria-label', 'aria-pressed', 'data-tip'].forEach(a => { if (orig.hasAttribute(a)) p.setAttribute(a, orig.getAttribute(a)); else p.removeAttribute(a); });
      if (!p.hasAttribute('aria-label') && !text(orig)) p.setAttribute('aria-label', orig.dataset.tip || '');
    }
    list.forEach(orig => {
      const p = D.createElement('button'); p.type = 'button'; p.className = 'gl-fs-proxy' + (orig.classList.contains('ins-play') ? ' is-main' : '');
      p.addEventListener('click', e => { e.stopPropagation(); orig.click(); });
      pairs.set(orig, p); sync(orig); box.appendChild(p);
      if (mo) mo.observe(orig, { attributes: true, childList: true, subtree: true, characterData: true });
    });
    box.hidden = !list.length;
    return { disconnect: () => { if (mo) mo.disconnect(); } };
  }

  function onBarClick(e) {
    const b = e.target.closest('button'); if (!b || !cur) return;
    if (b.hasAttribute('data-fs-back')) { close(); return; }
    const k = b.dataset.fsK; if (!k || !cur.zoom) return;
    if (k === 'fit') cur.zoom.fit(); else cur.zoom.step(k === 'in' ? 1.6 : 1 / 1.6);
  }

  /** Close : through history when our entry is on top, so that the phone's back button and « Retour » agree.
   *  o.now : at once, without going back (the page is about to push its own step, a mission sheet for instance). */
  function close(o) {
    const c = cur; if (!c) return;
    if (o && o.now) {
      if (c.pushed && W.history.state && W.history.state.glFs === c.token) try { const s = Object.assign({}, W.history.state); delete s.glFs; W.history.replaceState(Object.keys(s).length ? s : null, ''); } catch (e) { /* file:// */ }
      finish(); return;
    }
    if (c.pushed && W.history.state && W.history.state.glFs === c.token) {
      W.history.back();
      setTimeout(() => { if (cur === c) finish(); }, 600);
    } else finish();
  }

  function finish() {
    const c = cur; if (!c) return;
    cur = null;
    if (c.zoom) c.zoom.destroy();
    if (c.proxies) c.proxies.disconnect();
    const el = c.el;
    if (c.mode === 'live') {
      el.classList.remove('gl-fs-live');
      if (c.bg !== null) el.style.backgroundColor = c.bg;
      if (c.moved && c.ph) c.ph.before(el);
      if (c.ph) c.ph.remove();
    }
    c.ov.remove();
    html.classList.remove('gl-fs-open');
    W.scrollTo(c.scroll[0], c.scroll[1]);
    c.scrollers.forEach(([a, t, l]) => { a.scrollTop = t; a.scrollLeft = l; });
    const f = c.o.opener && c.o.opener.isConnected ? c.o.opener : c.prevFocus;
    if (f && f.focus) try { f.focus({ preventScroll: true }); } catch (e) { /* gone */ }
    requestAnimationFrame(() => W.dispatchEvent(new Event('resize')));
    el.dispatchEvent(new CustomEvent('gl:fullscreen', { bubbles: true, detail: { open: false, mode: c.mode } }));
  }

  /* ------------------------------------------------------------------ zoom : a copy of a still figure */
  function stillZoom(el, o, stage) {
    const src = o.pick ? (el.matches(o.pick) ? el : el.querySelector(o.pick)) : el;
    const layer = D.createElement('div'); layer.className = 'gl-fs-pan';
    let content;
    if (src && src.tagName === 'IMG') {
      content = D.createElement('img'); content.alt = src.alt || ''; content.decoding = 'async';
      if (src.srcset) { content.srcset = src.srcset; content.sizes = '100vw'; }
      content.src = src.currentSrc || src.src;
    } else {
      content = (src || el).cloneNode(true);
      content.removeAttribute('id'); content.querySelectorAll('.gl-fs-btn').forEach(b => b.remove());
      if (content.tagName === 'TABLE') { const box = D.createElement('div'); box.className = 'gl-fs-table'; box.appendChild(content); content = box; }
    }
    content.classList.add('gl-fs-content');
    layer.appendChild(content); stage.appendChild(layer);
    return panZoom(stage, layer, t => {
      const s = stage.getBoundingClientRect(), r = content.getBoundingClientRect();
      return { vw: s.width, vh: s.height, r: { l: (r.left - s.left - t.x) / t.k, t: (r.top - s.top - t.y) / t.k, w: r.width / t.k, h: r.height / t.k } };
    }, { oneFinger: true });
  }

  /* ------------------------------------------------------------------ zoom : a part of a live element (two fingers) */
  function liveZoom(z) {
    const box = z.parentElement; box.classList.add('gl-fs-clip'); z.classList.add('gl-fs-zoomable');
    const api = panZoom(box, z, t => { const r = z.getBoundingClientRect(), w = r.width / t.k, h = r.height / t.k; return { vw: w, vh: h, r: { l: 0, t: 0, w, h } }; }, { oneFinger: false, live: true });
    const destroy = api.destroy;
    api.destroy = () => { destroy(); z.style.transform = ''; z.style.transformOrigin = ''; box.classList.remove('gl-fs-clip'); z.classList.remove('gl-fs-zoomable'); };
    return api;
  }

  /** Pointer pan and zoom of `layer` inside `area`. geo(applied transform) -> { vw, vh, r } measured in the layer at k = 1.
   *  oneFinger : one finger moves the figure (still figures) ; otherwise only once zoomed and on a spot that is not a
   *  handle of the diagram (.dg-grab, a, button, input). */
  function panZoom(area, layer, geo, opt) {
    const api = { t: { k: 1, x: 0, y: 0 } };
    const pts = new Map(); let lastTap = null, tapStart = null, applied = api.t;
    const apply = () => {
      const g = geo(applied); api.t = bound(api.t, g.vw, g.vh, g.r);
      layer.style.transformOrigin = '0 0';
      layer.style.transform = api.t.k === 1 && !api.t.x && !api.t.y && opt.live ? '' : `translate(${api.t.x}px, ${api.t.y}px) scale(${api.t.k})`;
      applied = api.t;
      const ov = cur && cur.ov; if (ov) { const f = ov.querySelector('.gl-fs-fit'); if (f) f.disabled = api.t.k <= 1.001; }
    };
    // in the layer's own frame before the transform (its top left corner is the transform origin)
    const local = e => { const r = layer.getBoundingClientRect(); return { x: e.clientX - (r.left - applied.x), y: e.clientY - (r.top - applied.y) }; };
    api.fit = () => { api.t = { k: 1, x: 0, y: 0 }; apply(); };
    api.step = f => { const g = geo(applied); api.t = zoomAt(api.t, clamp(api.t.k * f, K_MIN, K_MAX), g.vw / 2, g.vh / 2); apply(); };
    const isHandle = e => !!(e.target.closest && e.target.closest('.dg-grab, a, button, input, select, textarea, [role="slider"]'));
    // owned: the gesture is ours (zoom, move) ; otherwise, in a live element, the finger goes on to the diagram
    let owned = false;
    const take = e => { owned = true; if (opt.live) { e.stopPropagation(); e.preventDefault(); } try { area.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ } };
    const down = e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts.set(e.pointerId, local(e));
      if (!opt.live || pts.size >= 2 || (api.t.k > 1.001 && !isHandle(e))) take(e);
      tapStart = pts.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    };
    const move = e => {
      if (!pts.has(e.pointerId)) return;
      const p = local(e), prev = pts.get(e.pointerId);
      pts.set(e.pointerId, p);
      if (!owned) return;
      if (opt.live) { e.stopPropagation(); e.preventDefault(); }
      if (pts.size >= 2) {
        const ids = [...pts.keys()].slice(0, 2);
        if (ids.includes(e.pointerId)) { const o = pts.get(ids[0] === e.pointerId ? ids[1] : ids[0]); api.t = pinch(api.t, prev, o, p, o); }
      } else if (opt.oneFinger || api.t.k > 1.001) {
        api.t = { k: api.t.k, x: api.t.x + p.x - prev.x, y: api.t.y + p.y - prev.y };
      }
      apply();
    };
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (owned && opt.live) e.stopPropagation();
      if (tapStart && e.type === 'pointerup' && !opt.live) {
        const now = performance.now(), moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
        if (moved < 10 && now - tapStart.t < 300) {
          if (lastTap && now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
            const p = local(e); api.t = api.t.k > 1.4 ? { k: 1, x: 0, y: 0 } : zoomAt(api.t, 2.5, p.x, p.y); apply(); lastTap = null;
          } else lastTap = { x: e.clientX, y: e.clientY, t: now };
        }
      }
      if (!pts.size) { owned = false; tapStart = null; }
    };
    const wheel = e => { e.preventDefault(); const p = local(e); api.t = zoomAt(api.t, clamp(api.t.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018)), K_MIN, K_MAX), p.x, p.y); apply(); };
    const target = opt.live ? layer : area;
    target.addEventListener('pointerdown', down, true);
    W.addEventListener('pointermove', move, true);
    W.addEventListener('pointerup', up, true);
    W.addEventListener('pointercancel', up, true);
    target.addEventListener('wheel', wheel, { passive: false });
    api.destroy = () => {
      target.removeEventListener('pointerdown', down, true);
      W.removeEventListener('pointermove', move, true); W.removeEventListener('pointerup', up, true); W.removeEventListener('pointercancel', up, true);
      target.removeEventListener('wheel', wheel);
    };
    apply();
    return api;
  }

  /* ------------------------------------------------------------------ keys, back button, focus, new content */
  W.addEventListener('keydown', e => {
    if (!cur) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); return; }
    if (cur.zoom && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); cur.zoom.step(1.4); }
      else if (e.key === '-') { e.preventDefault(); cur.zoom.step(1 / 1.4); }
      else if (e.key === '0') { e.preventDefault(); cur.zoom.fit(); }
    }
  }, true);
  // the page's own popstate listeners (missions, carnet, actualités) must not see the step that only closes this view
  W.addEventListener('popstate', e => {
    const c = cur; if (!c) return;
    if (W.history.state && W.history.state.glFs === c.token) return; // a page step above ours was undone : stay open
    if (c.pushed && W.history.length === c.len) e.stopImmediatePropagation();
    finish();
  }, true);
  // keep the focus inside the view : the rest of the page is visibility: hidden (fullscreen.css), so not focusable
  D.addEventListener('focusin', e => {
    if (!cur || cur.ov.contains(e.target) || cur.el.contains(e.target)) return;
    const b = cur.ov.querySelector('[data-fs-back]'); if (b) b.focus({ preventScroll: true });
  });

  let pending = 0;
  function schedule() { if (pending) return; pending = setTimeout(() => { pending = 0; enhance(); }, 250); }
  function start() {
    enhance();
    if ('MutationObserver' in W) new MutationObserver(muts => { if (muts.some(m => m.addedNodes.length)) schedule(); }).observe(D.body, { childList: true, subtree: true });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();

  return Object.assign({ open, close, isOpen: () => !!cur, enhance, button, AUTO }, pure);
});
