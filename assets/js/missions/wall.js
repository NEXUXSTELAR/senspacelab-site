/* SenSpaceLab v7 — GLMissionsWall: the wall of cards of the Salle des missions (lot E, agent E1). Plan §5.1 (Things 3, Linear).
 * One card per mission: status first, kind A/B/C, the problem in one sentence with its sourced figure, impact and
 * feasibility gauges (R4b §1), the AI image labelled for imagined projects only, « vérifié le ».
 *   GLMissionsWall.mount(el, ctx) -> { update(), destroy() }
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const KIND = { A: 'A · satellite national', B: 'B · sans satellite', C: 'C · réseau partagé' };
  const NN = ' ';
  function figure(m, ctx) {
    const facts = (m.steps && m.steps.need && m.steps.need.facts) || [];
    const f = facts.find(x => typeof x.value === 'number' && x.src);
    if (!f) return '';
    const S = ctx.sources && ctx.sources[f.src];
    const v = new Intl.NumberFormat('fr-FR').format(f.value).replace(/ /g, NN);
    const txt = `${v}${f.unit ? NN + f.unit : ''}`;
    const html = root.GLMarks ? root.GLMarks.html(txt, { mark: 'S', src: f.src, url: S && S.url, label: S && S.label, date: S && S.opened }) : esc(txt);
    return `<p class="mx-card-fig"><span class="mx-card-num">${html}</span><span>${esc(f.text.replace(/\s*:\s*[^:]*$/, '').replace(/^(.+?)( : .*)?$/, '$1'))}</span></p>`;
  }
  function gauge(label, v) {
    if (typeof v !== 'number') return '';
    let cells = '';
    for (let i = 1; i <= 5; i++) cells += `<i${i <= v ? ' class="on"' : ''}></i>`;
    return `<span class="mx-gauge" role="meter" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${v}" aria-label="${esc(label)} : ${v} sur 5"><span class="mx-gauge-l">${esc(label)}</span><span class="mx-gauge-c" aria-hidden="true">${cells}</span></span>`;
  }
  function card(m, ctx) {
    const glyph = root.GLMissionsRail ? root.GLMissionsRail.glyph(m.status) : '';
    const vis = (m.visuals || []).find(x => x.file);
    const img = vis && m.status === 'imagined' && vis.ai
      ? `<figure class="mx-card-img"><img src="${esc(ctx.url('assets/' + vis.file.replace(/^assets\//, '')))}" alt="${esc(vis.alt || vis.caption)}" loading="lazy" decoding="async" width="320" height="180"><figcaption>${esc(vis.caption)}</figcaption></figure>` : '';
    const text = m.lead || m.summary || m.subtitle || '';
    const cur = ctx.current() === m.id, picked = ctx.selection().has(m.id), pinned = ctx.pins().has(m.id);
    const checked = m.checked || (m.log && m.log[0] && m.log[0].date);
    return `<article class="mx-card${cur ? ' is-current' : ''}${picked ? ' is-picked' : ''}" data-mission="${esc(m.id)}" data-status="${esc(m.status)}">
      ${img}
      <div class="mx-card-body">
        <p class="mx-card-meta"><span class="status" data-status="${esc(m.status)}">${esc(m.label)}</span>${m.kind ? `<span class="mx-kind" title="${esc(KIND[m.kind] || '')}">${esc(m.kindNote ? 'A ou B' : m.kind)}</span>` : ''}${pinned ? '<svg class="mx-pin" width="14" height="14" role="img" aria-label="épinglée"><use href="#i-pin"/></svg>' : ''}${picked ? '<span class="mx-picked">sélectionnée</span>' : ''}</p>
        <h3 class="mx-card-t"><a href="?m=${esc(m.id)}" data-open="${esc(m.id)}">${glyph}<span>${esc(m.title)}</span></a></h3>
        <p class="mx-card-text">${esc(text)}</p>
        ${figure(m, ctx)}
        ${m.rank && (m.rank.impact != null || m.rank.feasibility != null) ? `<div class="mx-card-gauges">${gauge('Impact', m.rank.impact)}${gauge('Faisabilité', m.rank.feasibility)}</div>` : ''}
        ${m.statusLine && m.group === 'agency' ? `<p class="mx-card-line">${esc(m.statusLine)}</p>` : ''}
        <p class="mx-card-foot">${checked ? `vérifié le ${esc(ctx.fr(checked))}` : ''}${m.group === 'mine' ? 'Conçue sur cet appareil' : ''}</p>
      </div>
      <button class="gl-icon-btn mx-card-more" type="button" data-ctx-button aria-label="Actions pour ${esc(m.title)}"><svg width="18" height="18" aria-hidden="true"><use href="#i-more"/></svg></button>
    </article>`;
  }
  function mount(el, ctx) {
    el.innerHTML = '<div class="mx-wall" data-wall></div>';
    const wall = el.querySelector('[data-wall]');
    function update() {
      const ms = ctx.visible();
      const groups = [['agency', 'Agence', 'Information publique seulement, datée et sourcée.'], ['senspacelab', 'SenSpaceLab', 'Projets imaginés pour apprendre : aucun n’est un projet officiel.'], ['mine', 'Les miennes', 'Conçues sur cet appareil, dans l’Atelier.']];
      wall.innerHTML = groups.map(([g, t, sub]) => {
        const list = ms.filter(m => m.group === g);
        if (!list.length) return '';
        return `<section class="mx-wall-group" aria-labelledby="wg-${g}"><header><h2 id="wg-${g}">${t} <span class="mx-count">${list.length}</span></h2><p>${sub}</p></header><div class="mx-cards">${list.map(m => card(m, ctx)).join('')}</div></section>`;
      }).join('') || '<div class="gl-empty"><h3>Aucune mission pour ce filtre</h3><button class="btn btn-sm btn-line" type="button" data-wall-reset>Effacer le filtre</button></div>';
    }
    function onClick(e) {
      if (e.target.closest('.gl-mark') || e.target.closest('.gl-val')) return;
      if (e.target.closest('[data-wall-reset]')) { ctx.resetFilter(); return; }
      if (e.target.closest('[data-ctx-button]')) return;
      const c = e.target.closest('[data-mission]');
      if (!c) return;
      if (e.target.closest('a') && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
      e.preventDefault();
      ctx.open(c.dataset.mission, c);
    }
    function onFocus(e) { const c = e.target.closest && e.target.closest('[data-mission]'); if (c) ctx.focus(c.dataset.mission, { quiet: true }); }
    el.addEventListener('click', onClick);
    el.addEventListener('focusin', onFocus);
    let detach = null;
    if (root.GLContextMenu) detach = root.GLContextMenu.attach(wall, t => { const c = t.closest('[data-mission]'); return c ? ctx.menu(c.dataset.mission) : []; }, { selector: '[data-mission]' });
    update();
    return { update, destroy() { if (detach) detach(); el.removeEventListener('click', onClick); el.removeEventListener('focusin', onFocus); el.innerHTML = ''; } };
  }
  root.GLMissionsWall = { mount };
})(window);
