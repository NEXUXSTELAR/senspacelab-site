/* SenSpaceLab v7 — GLMissionsRegistry: the dated register of the missions, horizontal zoom (lot E, agent E1). Plan §5.1, §4.6.
 * Pure part (node --test):
 *   parseDate('2024-08-16' | '2026-03' | '2026' | '?') -> { t, t1, prec: 'day'|'month'|'year' } | null (unknown: never placed on a date)
 *   lanes(missions, { imaginedLane = true }) -> [{ id, title, status, events: [{ t, t1, prec, kind: 'fact'|'expected'|'unknown'|'log', label, date, src, verified }], span }]
 *   layout(lanes, { from, to, width }) -> { x(t), width, ticks: [{ t, x, label, major }], lanes (events with x, w) }
 * DOM part: GLMissionsRegistry.mount(el, ctx) -> { update(), zoom(f), destroy() }.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMissionsRegistry = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  function parseDate(s) {
    s = String(s == null ? '' : s).trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) { const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); return { t, t1: t + 864e5, prec: 'day' }; }
    m = /^(\d{4})-(\d{2})$/.exec(s);
    if (m) return { t: Date.UTC(+m[1], +m[2] - 1, 1), t1: Date.UTC(+m[1], +m[2], 1), prec: 'month' };
    m = /^(\d{4})$/.exec(s);
    if (m) return { t: Date.UTC(+m[1], 0, 1), t1: Date.UTC(+m[1] + 1, 0, 1), prec: 'year' };
    return null;
  }
  function dateLabel(s) {
    const p = parseDate(s); if (!p) return 'date non annoncée (?)';
    const d = new Date(p.t);
    if (p.prec === 'day') return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
    if (p.prec === 'month') return `${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    return String(d.getUTCFullYear());
  }

  function lanes(missions, o = {}) {
    const out = [];
    const imagined = [];
    for (const m of missions || []) {
      if (m.group !== 'agency') { if (m.status === 'imagined') imagined.push(m); continue; }
      const ev = [];
      for (const d of m.dates || []) {
        const p = parseDate(d.date);
        if (p) ev.push(Object.assign({ kind: 'fact', label: d.what, date: d.date, src: d.src, verified: d.verified, mission: m.id }, p));
        if (d.expected != null && d.expected !== '') {
          const q = parseDate(d.expected);
          if (q) ev.push(Object.assign({ kind: 'expected', label: 'Annoncé pour ' + dateLabel(d.expected) + ' : ' + d.what, date: d.expected, src: d.src, verified: d.verified, mission: m.id, from: d.date }, q));
          else ev.push({ kind: 'unknown', label: 'Annoncé, sans date : ' + d.what, date: '?', src: d.src, verified: d.verified, mission: m.id, t: null, t1: null, prec: null });
        }
      }
      let span = null;
      if (m.status === 'ended') {
        const a = ev.find(e => e.kind === 'fact' && /^Lancement\b(?! annoncé)/.test(e.label)), b = ev.find(e => e.kind === 'fact' && /^Rentrée/.test(e.label));
        if (a && b) span = { t0: a.t, t1: b.t, label: 'En orbite' };
      }
      ev.sort((x, y) => (x.t == null) - (y.t == null) || (x.t - y.t));
      out.push({ id: m.id, title: m.title, status: m.status, label: m.label, events: ev, span });
    }
    if (o.imaginedLane !== false && imagined.length) {
      const byDate = new Map();
      for (const m of imagined) for (const l of (m.log || []).slice(0, 1)) { const k = l.date; if (!byDate.has(k)) byDate.set(k, []); byDate.get(k).push(m); }
      const ev = [...byDate.entries()].map(([date, ms]) => Object.assign({ kind: 'log', label: `${ms.length} fiche${ms.length > 1 ? 's' : ''} de projet imaginé rédigée${ms.length > 1 ? 's' : ''} : ${ms.map(m => m.title.split(/[,:]/)[0]).join(', ')}`, date, mission: ms[0].id, ids: ms.map(m => m.id) }, parseDate(date))).filter(e => e.t != null);
      out.push({ id: 'senspacelab', title: 'Projets imaginés (SenSpaceLab)', status: 'imagined', label: 'Projet imaginé', events: ev, span: null });
    }
    return out;
  }

  function layout(ls, o) {
    const from = o.from, to = o.to, width = Math.max(1, o.width);
    const x = t => (t - from) / (to - from) * width;
    const pxPerYear = width / ((to - from) / (365.25 * 864e5));
    const ticks = [];
    const d0 = new Date(from), y0 = d0.getUTCFullYear();
    const monthly = pxPerYear >= 360, quarterly = pxPerYear >= 160;
    for (let y = y0; y <= new Date(to).getUTCFullYear(); y++) {
      for (let mo = 0; mo < 12; mo++) {
        const t = Date.UTC(y, mo, 1); if (t < from || t > to) continue;
        const major = mo === 0;
        if (!major && !(monthly || (quarterly && mo % 3 === 0))) continue;
        ticks.push({ t, x: x(t), major, label: major ? String(y) : MONTHS[mo] });
      }
    }
    const laid = ls.map(l => Object.assign({}, l, {
      span: l.span ? Object.assign({}, l.span, { x: x(l.span.t0), w: Math.max(1, x(l.span.t1) - x(l.span.t0)) }) : null,
      events: l.events.map(e => Object.assign({}, e, e.t == null ? { x: width, w: 0, outside: 'unknown' } : { x: x(e.t), w: e.prec === 'day' ? 0 : Math.max(2, x(e.t1) - x(e.t)), outside: e.t < from ? 'before' : e.t > to ? 'after' : null })),
    }));
    return { x, width, pxPerYear, ticks, lanes: laid };
  }

  /* ---------------------------------------------------------- DOM */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  function mount(el, ctx) {
    const FROM = Date.UTC(2023, 0, 1), TO = Date.UTC(2029, 0, 1);
    let pxYear = ctx.pxPerYear || 0;
    el.innerHTML = `<div class="mx-reg-bar">
        <p class="mx-reg-note">Dates publiques seulement, chacune avec sa source. Une annonce sans date finit par « ? ».</p>
        <span class="gl-spacer"></span>
        <div class="gl-seg" role="group" aria-label="Zoom de la frise">
          <button type="button" data-reg-zoom="0.66" aria-label="Dézoomer" data-tip="Dézoomer" data-keys="-">−</button>
          <button type="button" data-reg-zoom="fit">Tout</button>
          <button type="button" data-reg-zoom="1.5" aria-label="Zoomer" data-tip="Zoomer" data-keys="+">+</button>
        </div>
      </div>
      <div class="mx-reg-scroll" data-reg-scroll tabindex="0" aria-label="Frise datée, défilement horizontal"><div class="mx-reg" data-reg></div></div>
      <p class="mx-reg-detail" data-reg-detail aria-live="polite">Choisis un repère pour lire sa date, sa source et le jour où elle a été vérifiée.</p>`;
    const scroller = el.querySelector('[data-reg-scroll]'), host = el.querySelector('[data-reg]'), detail = el.querySelector('[data-reg-detail]');
    const LABEL_W = 220;
    let data = lanes(ctx.missions());
    const today = ctx.today ? Date.parse(ctx.today) : Date.now();
    function draw() {
      const avail = Math.max(320, scroller.clientWidth - LABEL_W - 32);
      const years = (TO - FROM) / (365.25 * 864e5);
      if (!pxYear) pxYear = avail / years;
      const L = layout(data, { from: FROM, to: TO, width: Math.round(pxYear * years) });
      const cur = ctx.current();
      host.style.width = (L.width + LABEL_W + 32) + 'px';
      host.innerHTML = `<div class="mx-reg-axis" style="--w:${L.width}px">${L.ticks.map(t => `<span class="${t.major ? 'is-major' : ''}" style="left:${t.x.toFixed(1)}px">${t.label}</span>`).join('')}
          <i class="mx-reg-today" style="left:${L.x(today).toFixed(1)}px"><span>${esc(ctx.todayLabel || 'aujourd’hui')}</span></i></div>
        ${L.lanes.map(l => `<div class="mx-reg-lane${cur === l.id ? ' is-current' : ''}" data-lane="${esc(l.id)}" data-status="${esc(l.status)}">
          <div class="mx-reg-name"><button type="button" data-open="${esc(l.id === 'senspacelab' ? '' : l.id)}"${l.id === 'senspacelab' ? ' disabled' : ''}>${esc(l.title)}</button><span class="status" data-status="${esc(l.status)}">${esc(l.label)}</span></div>
          <div class="mx-reg-track" style="width:${L.width}px">
            ${L.ticks.filter(t => t.major).map(t => `<i class="mx-reg-grid" style="left:${t.x.toFixed(1)}px"></i>`).join('')}
            ${l.span ? `<i class="mx-reg-span" style="left:${l.span.x.toFixed(1)}px;width:${l.span.w.toFixed(1)}px" title="${esc(l.span.label)}"></i>` : ''}
            ${l.events.map((e, i) => `<button type="button" class="mx-reg-ev" data-kind="${e.kind}" data-ev="${i}" style="left:${e.x.toFixed(1)}px${e.w ? `;--w:${e.w.toFixed(1)}px` : ''}" aria-label="${esc(dateLabel(e.date) + ' : ' + e.label)}">${e.kind === 'unknown' ? '?' : ''}</button>`).join('')}
          </div></div>`).join('')}`;
      host._layout = L;
    }
    function onClick(e) {
      const z = e.target.closest('[data-reg-zoom]');
      if (z) { zoom(z.dataset.regZoom === 'fit' ? 'fit' : parseFloat(z.dataset.regZoom)); return; }
      const o = e.target.closest('[data-open]'); if (o && o.dataset.open) { ctx.open(o.dataset.open, o); return; }
      const b = e.target.closest('.mx-reg-ev');
      if (b) {
        const lane = host._layout.lanes.find(l => l.id === b.closest('[data-lane]').dataset.lane), ev = lane.events[+b.dataset.ev];
        const S = ev.src && ctx.sources ? ctx.sources[ev.src] : null;
        detail.innerHTML = `<b>${esc(dateLabel(ev.date))}</b> · ${esc(ev.label)}${S ? ` · source : <a href="${esc(ctx.sourceHref(ev.src))}">${esc(S.publisher || S.label)}</a>` : ''}${ev.verified ? ` · vérifié le ${esc(dateLabel(ev.verified))}` : ''}`;
        el.querySelectorAll('.mx-reg-ev[aria-pressed]').forEach(x => x.removeAttribute('aria-pressed'));
        b.setAttribute('aria-pressed', 'true');
        if (lane.id !== 'senspacelab') ctx.focus(lane.id);
      }
    }
    function zoom(f) {
      const years = (TO - FROM) / (365.25 * 864e5), avail = Math.max(320, scroller.clientWidth - LABEL_W - 32);
      const centre = (scroller.scrollLeft + scroller.clientWidth / 2 - LABEL_W) / Math.max(1, pxYear * years);
      pxYear = f === 'fit' ? avail / years : Math.min(2400, Math.max(avail / years, pxYear * f));
      draw();
      scroller.scrollLeft = Math.max(0, centre * pxYear * years + LABEL_W - scroller.clientWidth / 2);
    }
    function onWheel(e) { if (!e.ctrlKey) return; e.preventDefault(); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }
    function onKey(e) { if (e.key === '+' || e.key === '=') { e.preventDefault(); zoom(1.5); } else if (e.key === '-') { e.preventDefault(); zoom(0.66); } }
    el.addEventListener('click', onClick);
    scroller.addEventListener('wheel', onWheel, { passive: false });
    scroller.addEventListener('keydown', onKey);
    draw();
    return {
      update() { data = lanes(ctx.missions()); draw(); },
      zoom, pxPerYear: () => pxYear,
      destroy() { el.removeEventListener('click', onClick); el.innerHTML = ''; },
    };
  }
  return { parseDate, dateLabel, lanes, layout, mount };
});
