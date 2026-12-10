/* SenSpaceLab v7 — GLMissionsSince: « Depuis ta dernière visite » in the Salle des missions (lot E, agent E1).
 * Contract §9.4: entries of GL_JOURNAL whose date > GLProfile.get('prevVisit'), plus the dated main courante (log) of the
 * missions. Pure part (node --test):
 *   since({ journal, missions, prevVisit, mission?, limit? }) -> { first: bool, prevVisit, items: [{ date, text, href, ids, src, kind, from }] }
 *     first = no previous visit on this device: nothing to compare, items are then the most recent entries (limit, default 3).
 *     mission = an id: only what concerns that mission (journal entries whose ids contain it, and its own log).
 *   render(el, result, { sourceHref, missionTitle }) (page only).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLMissionsSince = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  function since(o) {
    const prev = o.prevVisit && ISO.test(o.prevVisit) ? o.prevVisit : null;
    const limit = o.limit || 3;
    const all = [];
    for (const e of (o.journal && o.journal.entries) || []) {
      if (o.mission && !(e.ids || []).includes(o.mission)) continue;
      all.push({ date: e.date, text: e.text, href: e.href, ids: e.ids || [], kind: e.kind, from: 'journal' });
    }
    for (const m of o.missions || []) {
      if (o.mission && m.id !== o.mission) continue;
      for (const l of m.log || []) all.push({ date: l.date, text: l.text, src: l.src, ids: [m.id], kind: 'log', from: 'log', mission: m.id, title: m.title });
    }
    // the same fact may be in the journal and in a log: keep one (same date and text)
    const seen = new Set();
    const uniq = all.filter(x => ISO.test(x.date || '')).filter(x => { const k = x.date + '|' + x.text; if (seen.has(k)) return false; seen.add(k); return true; });
    uniq.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.from === 'journal' ? -1 : 1)));
    if (!prev) return { first: true, prevVisit: null, items: uniq.slice(0, limit), total: uniq.length };
    const items = uniq.filter(x => x.date > prev);
    return { first: false, prevVisit: prev, items, total: items.length };
  }
  const fr = iso => { const m = ISO.exec(iso || '') && iso.split('-'); return m ? `${m[2]}/${m[1]}/${m[0]}` : iso || ''; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  function render(el, r, o = {}) {
    const max = o.max || 5;
    const head = r.first
      ? '<p class="mx-since-note">Première visite sur cet appareil : rien à comparer. Les dernières entrées :</p>'
      : r.items.length ? `<p class="mx-since-note">Depuis le ${fr(r.prevVisit)} : ${r.items.length} nouveauté${r.items.length > 1 ? 's' : ''}.</p>`
        : `<p class="mx-since-note">Rien de nouveau depuis le ${fr(r.prevVisit)}.</p>`;
    const list = r.items.slice(0, max).map(x => {
      const src = x.src && o.sourceHref ? ` <a class="mx-src" href="${esc(o.sourceHref(x.src))}">source</a>` : '';
      const who = !o.mission && x.title ? `<b>${esc(x.title)}</b> · ` : '';
      const text = x.href ? `<a href="${esc(x.href)}">${esc(x.text)}</a>` : esc(x.text);
      return `<li><time datetime="${esc(x.date)}">${fr(x.date)}</time><span>${who}${text}${src}</span></li>`;
    }).join('');
    el.innerHTML = head + (list ? `<ul class="mx-log">${list}</ul>` : '');
    return el;
  }
  return { since, render, fr };
});
