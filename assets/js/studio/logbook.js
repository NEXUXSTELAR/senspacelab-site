/* SenSpaceLab v7 — Journal de bord of the Atelier (lot F3). docs/11_refonte_v7.md §5.2, docs/v7/C2_concept.md §8.2.
 * Pure part (window.GLLogbook + module.exports): turns GLMissionSim events into French sentences written by hand
 * (data/logbook-fr.js), with repeated events of one day grouped (« 6 contacts dans la journée, 14,2 min au total »).
 * Deterministic: the same events give the same text (same mission + same seed = same logbook).
 * Browser part: the panel 'journal' registered with GLStudio.registerPanel (contrats-vague2.md, Atelier).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('../../data/logbook-fr.js') : null, root);
  if (node) module.exports = api;
  else root.GLLogbook = api;
})(typeof self !== 'undefined' ? self : this, function (FR_NODE, root) {
  'use strict';
  const DAY = 86400000;
  const tpl = () => FR_NODE || (root && root.GL_LOGBOOK_FR) || null;

  /* ------------------------------------------------------------ formatting */
  const pad = n => (n < 10 ? '0' : '') + n;
  const hm = t => { const d = new Date(t); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };
  /** French decimal: one decimal by default, comma, no trailing ",0" when whole is asked. */
  function num(x, dec = 1) {
    if (x == null || !isFinite(x)) return '?';
    const s = (Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec);
    const [i, f] = s.split('.');
    const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return f ? int + ',' + f : int;
  }
  /** French typography: no-break space before « : » and « % », narrow no-break space before « ; ». */
  const typo = s => s.replace(/ :/g, ' :').replace(/ %/g, ' %').replace(/ ;/g, ' ;').replace(/(\d) (min|Mo|h|jours)\b/g, '$1 $2');
  function fill(s, vars) { return typo(String(s).replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k])))); }
  function longDate(t, T) {
    const d = new Date(t);
    return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + T.months[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }

  /* ------------------------------------------------------------ the logbook */
  /**
   * write(events, { t0, names: { stationId: 'Dakar' }, summary?: GLMissionSim summary, faults?: { id: label }, templates? })
   * -> { days: [{ n, d, date, title, entries: [{ t, kind, text, count? }] }], text (plain text, one line per entry) }
   */
  function write(events, opts = {}) {
    const T = opts.templates || tpl();
    if (!T) throw new Error('GLLogbook: GL_LOGBOOK_FR manquant');
    const t0 = opts.t0 != null ? +opts.t0 : (events[0] ? events[0].t : 0);
    const names = opts.names || {}, faults = opts.faults || {};
    const nameOf = id => names[id] || id;
    const dayOf = t => Math.floor((t - t0) / DAY);
    const groupFrom = T.groupFrom || 3;
    const byDay = new Map();
    const bucket = d => { if (!byDay.has(d)) byDay.set(d, { contacts: [], missed: [], eclipses: [], singles: [] }); return byDay.get(d); };

    // pair contacts and eclipses, keep the other events as single lines
    let firstContact = true, firstEclipse = true, eclipseIn = null;
    const open = {};
    for (const e of events) {
      const d = dayOf(e.t), b = bucket(d), data = e.data || {};
      switch (e.type) {
        case 'contact-start': open[data.station] = e.t; break;
        case 'contact-end': {
          const start = open[data.station] != null ? open[data.station] : e.t - (data.durMin || 0) * 60000;
          delete open[data.station];
          const c = { t: start, station: data.station, el: data.maxEl, dur: data.durMin };
          const bd = bucket(dayOf(start));
          if (data.up === false) { bd.missed.push(c); break; }
          if (firstContact) { firstContact = false; bd.singles.push({ t: start, kind: 'contact-first', text: fill(T.contactFirst, { d: dayOf(start), hm: hm(start), station: nameOf(c.station), el: Math.round(c.el), dur: num(c.dur) }) }); c.first = true; }
          bd.contacts.push(c);
          break;
        }
        case 'eclipse-in':
          eclipseIn = e.t;
          if (firstEclipse) { firstEclipse = false; b.singles.push({ t: e.t, kind: 'eclipse-first', text: fill(T.eclipseFirst, { d, hm: hm(e.t) }) }); }
          break;
        case 'eclipse-out':
          if (eclipseIn != null) { bucket(dayOf(eclipseIn)).eclipses.push({ t: eclipseIn, dur: (e.t - eclipseIn) / 60000 }); eclipseIn = null; }
          break;
        case 'deploy-end': b.singles.push({ t: e.t, kind: 'deploy', text: fill(T.deployEnd, { d, hm: hm(e.t) }) }); break;
        case 'safe-in': {
          const reset = /redémarrage/.test(e.msg || '');
          b.singles.push({ t: e.t, kind: 'safe', text: fill(reset ? T.safeInReset : T.safeIn, { d, hm: hm(e.t), soc: num(data.socPct, 0) }) });
          break;
        }
        case 'safe-out': b.singles.push({ t: e.t, kind: 'safe', text: fill(T.safeOut, { d, hm: hm(e.t), soc: num(data.socPct, 0) }) }); break;
        case 'battery-empty': b.singles.push({ t: e.t, kind: 'energy', text: fill(T.batteryEmpty, { d, hm: hm(e.t) }) }); break;
        case 'memory-full': b.singles.push({ t: e.t, kind: 'data', text: fill(T.memoryFull, { d, hm: hm(e.t) }) }); break;
        case 'fault': b.singles.push({ t: e.t, kind: 'fault', text: fill(T.fault, { d, hm: hm(e.t), fault: faults[data.id] || (e.msg || '').replace(/^Panne injectée : /, '').replace(/\.$/, '') || data.id }) }); break;
        case 'recovery': b.singles.push({ t: e.t, kind: 'fault', text: fill(T.recovery, { d, hm: hm(e.t) }) }); break;
        default: break;
      }
    }

    const lastDay = opts.days ? opts.days - 1 : Math.max(-1, ...byDay.keys());
    const days = [];
    for (let d = 0; d <= lastDay; d++) {
      const b = byDay.get(d) || { contacts: [], missed: [], eclipses: [], singles: [] };
      const entries = b.singles.slice();
      // contacts: one line each, or one line for the day
      if (b.contacts.length >= groupFrom) {
        const best = b.contacts.reduce((a, c) => (c.el > a.el ? c : a));
        entries.push({ t: b.contacts[0].t, kind: 'contacts', count: b.contacts.length,
          text: fill(T.contactsGroup, { d, n: b.contacts.length, min: num(b.contacts.reduce((s, c) => s + c.dur, 0)), station: nameOf(best.station), el: Math.round(best.el) }) });
      } else {
        for (const c of b.contacts) if (!c.first) entries.push({ t: c.t, kind: 'contact', text: fill(T.contact, { d, hm: hm(c.t), station: nameOf(c.station), el: Math.round(c.el), dur: num(c.dur) }) });
        if (!b.contacts.length && opts.days) entries.push({ t: t0 + d * DAY, kind: 'contacts', count: 0, text: fill(T.contactsNone, { d }) });
      }
      if (b.missed.length >= groupFrom) entries.push({ t: b.missed[0].t, kind: 'missed', count: b.missed.length, text: fill(T.missedGroup, { d, n: b.missed.length }) });
      else for (const c of b.missed) entries.push({ t: c.t, kind: 'missed', text: fill(T.missed, { d, hm: hm(c.t), station: nameOf(c.station) }) });
      if (b.eclipses.length) {
        const mean = b.eclipses.reduce((s, x) => s + x.dur, 0) / b.eclipses.length;
        entries.push({ t: b.eclipses[0].t, kind: 'eclipses', count: b.eclipses.length,
          text: fill(b.eclipses.length === 1 ? T.eclipseGroupOne : T.eclipseGroup, { d, n: b.eclipses.length, min: num(mean) }) });
      }
      const G = { contacts: 1, missed: 1, eclipses: 1 }; // single events first, in time order, then the summaries of the day
      entries.sort((a, b2) => (G[a.kind] || 0) - (G[b2.kind] || 0) || a.t - b2.t || a.kind.localeCompare(b2.kind));
      const date = longDate(t0 + d * DAY, T);
      days.push({ n: d + 1, d, date, title: fill(T.day, { n: d + 1, date }), entries });
    }
    const closing = [];
    const s = opts.summary;
    if (s) {
      closing.push(fill(T.end, { n: num(s.days, s.days % 1 ? 1 : 0), mb: num(s.dataDownMB, 2), soc: num(s.socMinPct, 0) }));
      // hours in safe mode, from the safe-in / safe-out events (the summary also counts the deployment)
      let safeMs = 0, from = null;
      for (const e of events) { if (e.type === 'safe-in') from = e.t; else if (e.type === 'safe-out' && from != null) { safeMs += e.t - from; from = null; } }
      if (from != null) safeMs += t0 + s.days * DAY - from;
      if (s.deployH != null && isFinite(s.safeModeH)) safeMs = s.safeModeH * 3600000;   // the engine now counts the deployment apart
      if (safeMs > 36000) closing.push(fill(T.endSafe, { h: num(safeMs / 3600000) }));
      if (s.dataLostMB > 0.0005) closing.push(fill(T.endLost, { mb: num(s.dataLostMB, 3) }));
    }
    const text = days.map(x => [x.title].concat(x.entries.map(e => e.text)).join('\n')).concat(closing.length ? [closing.join('\n')] : []).join('\n\n');
    return { days, closing, text };
  }

  const api = { write, fill, num, hm, typo };

  /* ------------------------------------------------------------ the panel (browser only) */
  if (root && root.document && root.GLStudio && typeof root.GLStudio.registerPanel === 'function') {
    root.GLStudio.registerPanel('journal', {
      label: 'Journal de bord', order: 30,
      mount(el, ctx) {
        const F = root.GLStudioFlight;
        el.classList.add('sp-journal');
        el.innerHTML = '<div class="sp-journal-head"><p class="sp-note">Écrit à partir des événements de la simulation, avec des phrases rédigées à l’avance. Même mission, même graine : même journal.</p>'
          + '<button class="btn btn-line btn-sm" type="button" data-lb-copy>Copier le journal</button></div><div class="sp-journal-body" data-lb-body aria-live="off"></div>';
        const body = el.querySelector('[data-lb-body]');
        let sim = F ? F.of(ctx) : null, lastKey = '', book = null;
        function render() {
          if (!sim) { body.innerHTML = '<p class="sp-empty">' + (tpl() ? tpl().empty : '') + '</p>'; return; }
          const evs = sim.events(), key = sim.id + ':' + evs.length + ':' + sim.done;
          if (key === lastKey) return highlight();
          lastKey = key;
          if (!evs.length) { body.innerHTML = '<p class="sp-empty">' + tpl().empty + '</p>'; return; }
          book = write(evs, { t0: sim.t0, names: sim.names(), days: sim.done ? sim.days : null, summary: sim.done ? sim.summary() : null });
          const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
          body.innerHTML = book.days.map(d => '<section class="sp-lb-day"><h3>' + esc(d.title) + '</h3><ol>'
            + d.entries.map(e => '<li><button type="button" class="sp-lb-line" data-kind="' + e.kind + '" data-t="' + e.t + '">' + esc(e.text) + '</button></li>').join('')
            + '</ol></section>').join('') + (book.closing.length ? '<p class="sp-lb-end">' + book.closing.map(esc).join('<br>') + '</p>' : '');
          highlight();
        }
        function highlight() {
          if (!sim) return;
          let cur = null;
          body.querySelectorAll('.sp-lb-line').forEach(b => { b.classList.remove('is-now'); if (+b.dataset.t <= sim.t) cur = b; });
          if (cur) cur.classList.add('is-now');
        }
        body.addEventListener('click', e => { const b = e.target.closest('.sp-lb-line'); if (b && sim) sim.seek(+b.dataset.t); });
        el.querySelector('[data-lb-copy]').addEventListener('click', () => {
          if (!book) return;
          const done = () => root.GLToast && root.GLToast.show({ title: 'Journal copié', state: 'success' });
          if (navigator.clipboard) navigator.clipboard.writeText(book.text).then(done, () => {}); else done();
        });
        const off = sim ? sim.on(render) : null;
        render();
        return {
          update() { if (!sim && F) { sim = F.of(ctx); if (sim) sim.on(render); } render(); },
          destroy() { if (off) off(); el.innerHTML = ''; },
        };
      },
    });
  }
  return api;
});
