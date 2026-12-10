/* SenSpaceLab v7 — missions/scenes/common.js : small DOM helpers shared by the mission scenes (lot E, agent E3).
 * Needs missions/scenes.js first. Exposes GLMissionScenes.ui (internal to the scenes). */
(function () {
  'use strict';
  const S = window.GLMissionScenes;
  if (!S) return;
  const NS = 'http://www.w3.org/2000/svg';

  function h(tag, attrs, kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(c => { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function svg(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const k of Object.keys(attrs || {})) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
    return el;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduced = () => (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : document.documentElement.dataset.motion === 'reduced') || document.documentElement.classList.contains('static');

  /** A value with its S / C / H mark (GLMarks when the shell is there). */
  function mark(text, o) {
    if (window.GLMarks && GLMarks.html) return GLMarks.html(text, o);
    return `<span class="gl-val" data-mark="${esc(o.mark || 'C')}">${esc(text)}<sup class="gl-mark">${esc(o.mark || 'C')}</sup></span>`;
  }
  /** Mark of a source of GL_SOURCES (S). */
  function srcMark(text, id) {
    const s = window.GLMarks && GLMarks.sourceOf ? GLMarks.sourceOf(id) : (window.GL_SOURCES && GL_SOURCES.sources[id]);
    return mark(text, { mark: 'S', src: id, url: s && s.url, date: s && (s.date || s.opened), label: s && (s.publisher + ' : ' + s.label) });
  }
  const STATUS = { imagined: 'Projet imaginé', real: 'Réel', ended: 'Mission terminée', announced: 'Annoncé' };
  function status(mission) {
    const st = (mission && mission.status) || 'imagined';
    return h('span', { class: 'status', 'data-status': st, text: (mission && mission.label) || STATUS[st] || st });
  }
  function source(id) {
    const s = window.GL_SOURCES && GL_SOURCES.sources[id];
    if (!s) return '';
    const root = (window.GLShell && GLShell.root) || '';
    return `<a href="${root}sources.html#s-${esc(id)}">${esc(s.publisher)}${s.date ? ', ' + esc(fmtDate(s.date)) : ''}</a>${s.opened ? ', consulté le ' + esc(fmtDate(s.opened)) : ''}`;
  }
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function fmtDate(iso) {
    const m = String(iso || '').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
    if (!m) return String(iso || '');
    if (m[3]) return `${+m[3] === 1 ? '1er' : +m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
    if (m[2]) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
    return m[1];
  }

  /**
   * Time strip of the contacts: one tick per contact, the longest wait bracketed, optional night shading.
   * o: { days, contacts: [{ start, end }] (s), longest: { from, to } | null, shade: tS -> bool (night), label, dense }
   */
  function strip(host, o) {
    host.textContent = '';
    const W = 1000, H = o.dense ? 44 : 56, top = 8, bot = H - 18, total = o.days * 86400, x = t => (t / total) * W;
    const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'ms-strip-svg', role: 'img', 'aria-label': o.label || '' });
    if (o.shade) {
      const n = 288, dx = total / n;
      let from = null;
      for (let i = 0; i <= n; i++) {
        const night = i < n && o.shade(i * dx + dx / 2);
        if (night && from == null) from = i * dx;
        if ((!night || i === n) && from != null) { s.appendChild(svg('rect', { x: x(from), y: top, width: Math.max(1, x(i * dx) - x(from)), height: bot - top, class: 'ms-night' })); from = null; }
      }
    }
    s.appendChild(svg('line', { x1: 0, x2: W, y1: bot, y2: bot, class: 'ms-axis' }));
    const step = o.days <= 8 ? 1 : o.days <= 40 ? 5 : o.days <= 90 ? 10 : 20;
    for (let d = 0; d <= o.days; d += step) s.appendChild(svg('line', { x1: x(d * 86400), x2: x(d * 86400), y1: bot, y2: bot + 4, class: 'ms-axis' }));
    if (o.longest) {
      const a = x(o.longest.from), b = x(o.longest.to);
      s.appendChild(svg('rect', { x: a, y: top, width: Math.max(2, b - a), height: bot - top, class: 'ms-gap' }));
    }
    (o.contacts || []).forEach(c => s.appendChild(svg('rect', { x: x(c.start), y: top + 4, width: Math.max(2.5, x(c.end) - x(c.start)), height: bot - top - 4, class: 'ms-tick' })));
    host.appendChild(s);
    const axis = h('div', { class: 'ms-strip-axis' }, [h('span', { text: 'J 0' }), h('span', { text: `J ${o.days}` })]);
    host.appendChild(axis);
  }

  /** The shared 3D scene (GLScene, contract §8.1). Returns null without the engine (the panel still works). */
  function scene(host, label) {
    if (!window.GLScene) { host.appendChild(h('p', { class: 'ms-no3d', text: 'La scène 3D n’est pas chargée sur cette page ; les calculs ci-contre restent valables.' })); return null; }
    try {
      return GLScene.create(host, { quality: 'auto', label, rate: 0, zoom: true });
    } catch (e) {
      host.appendChild(h('p', { class: 'ms-no3d', text: 'La scène 3D n’a pas pu démarrer ; les calculs ci-contre restent valables.' }));
      return null;
    }
  }
  /** Run fn in a later task (keeps the page responsive between two engine calls). */
  const later = (fn, ms) => setTimeout(fn, ms || 0);

  /* ---------------------------------------------------------- pass S, rule 3 « la 3D respire » (agent S4b)
   * On the stage: at most one short pill (status + name), top left. Explanations, legends, counts and the method go in
   * a foldable « Données » section of the panel, beside the scene (or under it when the figure is narrow).
   * Closed by default under 760 px of window height and on a phone (width <= 600), open elsewhere ; the student's choice
   * is kept for the session: sessionStorage senspacelab.panels.mission-scene = 'open' | 'closed' (shared by all scenes). */
  const FOLD_KEY = 'senspacelab.panels.mission-scene';
  let foldSeq = 0;
  function foldDefault() {
    try { const v = sessionStorage.getItem(FOLD_KEY); if (v === 'open' || v === 'closed') return v === 'open'; } catch (e) { /* private mode */ }
    return !(window.innerHeight < 760 || window.innerWidth <= 600);
  }
  /** A real button (aria-expanded, aria-controls) and the section it opens. Returns the section, with .set(open). */
  function fold(label, kids, meta) {
    const id = 'ms-data-' + (++foldSeq);
    const btn = h('button', { type: 'button', class: 'ms-data-btn', 'aria-expanded': 'false', 'aria-controls': id, 'data-ms-data-btn': '' },
      [h('span', { class: 'ms-i', 'aria-hidden': 'true', text: 'i' }), h('span', { class: 'ms-data-label', text: label }), meta ? h('span', { class: 'ms-data-meta', text: meta }) : null]);
    const body = h('div', { class: 'ms-data-body', id, hidden: true }, kids);
    const box = h('section', { class: 'ms-data', 'data-ms-data': '' }, [btn, body]);
    function set(open, remember) {
      body.hidden = !open; btn.setAttribute('aria-expanded', String(!!open)); box.classList.toggle('is-open', !!open);
      if (remember) { try { sessionStorage.setItem(FOLD_KEY, open ? 'open' : 'closed'); } catch (e) { /* private mode */ } }
    }
    btn.addEventListener('click', () => set(body.hidden, true));
    set(foldDefault(), false);
    box.set = set;
    return box;
  }
  /** The short pill of the stage: status in words + short name of the mission. */
  function pill(mission, name) {
    const m = mission || {};
    const short = name || m.short || (m.studio && m.studio.name ? m.studio.name.replace(/\s*\(.*\)$/, '') : m.title) || '';
    return h('div', { class: 'ms-pill', 'data-scene-avoid': '' }, [status(m), h('b', { text: short })]);
  }

  S.ui = { h, svg, esc, reduced, mark, srcMark, status, source, fmtDate, strip, scene, later, fold, pill, FOLD_KEY };
})();
