/* SenSpaceLab v7 — GLMissionsRail: the left rail of the Salle des missions (lot E, agent E1). Plan §5.1.
 * Groups Épinglées · Agence · SenSpaceLab · Les miennes, each status drawn with its stroke pattern (solid, dashes, dots,
 * double) and written in full ; text filter (F), sector filter remembered on the device, pin (E), context menu
 * (right click, Shift F10, long press, or the « … » button), ↑ ↓ or J K to move, Enter to open, Space for a quick look.
 *   GLMissionsRail.mount(el, ctx) -> { update(), focusFilter(), focused() -> id | null, destroy() }
 *   GLMissionsRail.glyph(status) -> svg string (also used by the wall and the inspector)
 */
(function (root) {
  'use strict';
  const SECTORS = { eau: 'Eau', cote: 'Côte', agriculture: 'Agriculture', peche: 'Pêche', sante: 'Santé', formation: 'Formation', ville: 'Ville', climat: 'Climat', securite: 'Sécurité' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function glyph(status) {
    const L = (y, extra) => `<line x1="2" x2="18" y1="${y}" y2="${y}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"${extra || ''}/>`;
    const body = status === 'announced' ? L(10, ' stroke-dasharray="4 3" stroke-linecap="butt"')
      : status === 'imagined' ? L(10, ' stroke-dasharray="0.1 3.4"')
        : status === 'mine' ? L(7.5) + L(12.5)
          : status === 'ended' ? L(10, ' opacity=".6"') : L(10);
    return `<svg class="mx-glyph" data-status="${esc(status)}" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">${body}</svg>`;
  }
  function mount(el, ctx) {
    const box = document.createElement('div');
    box.className = 'mx-rail-in';
    box.innerHTML = `<label class="mx-filter"><svg width="16" height="16" aria-hidden="true"><use href="#i-search"/></svg><span class="sr-only">Filtrer les missions</span>
        <input class="gl-input" type="search" data-rail-q placeholder="Filtrer" autocomplete="off" spellcheck="false"><kbd aria-hidden="true">F</kbd></label>
      <div class="mx-sectors" role="group" aria-label="Secteur" data-rail-sectors></div>
      <nav class="mx-rail-list" data-rail-list aria-label="Missions par groupe"></nav>`;
    el.appendChild(box);
    const q = box.querySelector('[data-rail-q]'), list = box.querySelector('[data-rail-list]'), sectors = box.querySelector('[data-rail-sectors]');
    let focusedId = null;
    function visible(m) {
      const f = ctx.filter();
      if (f.sector && m.sector !== f.sector) return false;
      if (f.q) { const hay = norm([m.title, m.subtitle, m.label, m.id, SECTORS[m.sector]].join(' ')); if (!norm(f.q).split(/\s+/).every(w => hay.includes(w))) return false; }
      return true;
    }
    function item(m) {
      const cur = ctx.current() === m.id, pinned = ctx.pins().has(m.id), picked = ctx.selection().has(m.id);
      return `<a class="gl-rail-item mx-ri${cur ? ' is-active' : ''}${picked ? ' is-picked' : ''}" href="${esc(m.href || '?m=' + m.id)}" data-mission="${esc(m.id)}" data-status="${esc(m.status)}"${cur ? ' aria-current="true"' : ''} tabindex="${focusedId === m.id || (!focusedId && cur) ? 0 : -1}">
        ${glyph(m.status)}<span class="mx-ri-t">${esc(m.short || m.title)}</span>${pinned ? '<svg class="mx-pin" width="14" height="14" role="img" aria-label="épinglée"><use href="#i-pin"/></svg>' : ''}${picked ? '<svg class="mx-ri-x" width="14" height="14" role="img" aria-label="sélectionnée"><use href="#i-check"/></svg>' : ''}
        <span class="mx-ri-s">${esc(m.label)}</span></a>`;
    }
    function group(title, items, empty) {
      if (!items.length && !empty) return '';
      return `<section class="mx-rail-group"><h2 class="gl-rail-group">${esc(title)} <span class="mx-count">${items.length}</span></h2>${items.length ? items.map(item).join('') : `<p class="mx-rail-empty">${empty}</p>`}</section>`;
    }
    function update() {
      const all = ctx.missions(), f = ctx.filter();
      const present = [...new Set(all.map(m => m.sector).filter(s => SECTORS[s]))];
      sectors.innerHTML = `<button type="button" data-sector="" aria-pressed="${!f.sector}">Tous</button>` + present.map(s => `<button type="button" data-sector="${s}" aria-pressed="${f.sector === s}">${SECTORS[s]}</button>`).join('');
      if (document.activeElement !== q) q.value = f.q || '';
      const vis = all.filter(visible), pins = ctx.pins();
      const atelier = ctx.atelierHref ? ctx.atelierHref() : 'atelier.html';
      const had = document.activeElement && list.contains(document.activeElement) && document.activeElement.closest('[data-mission]');
      const hadId = had ? had.dataset.mission : null;
      list.innerHTML = group('Épinglées', vis.filter(m => pins.has(m.id)))
        + group('Agence', vis.filter(m => m.group === 'agency'), 'Aucune mission de l’agence pour ce filtre.')
        + group('SenSpaceLab', vis.filter(m => m.group === 'senspacelab'), 'Aucun projet imaginé pour ce filtre.')
        + group('Les miennes', vis.filter(m => m.group === 'mine'), `Aucune mission conçue sur cet appareil. <a href="${esc(atelier)}">En créer une dans l’Atelier</a>.`)
        + (vis.length ? '' : `<p class="mx-rail-empty">Rien pour « ${esc(f.q || '')} ». <button type="button" class="link" data-rail-reset>Effacer le filtre</button></p>`);
      if (hadId) { const a = list.querySelector(`[data-mission="${CSS.escape(hadId)}"]`); if (a) { a.tabIndex = 0; a.focus({ preventScroll: true }); } }
    }
    const items = () => Array.from(list.querySelectorAll('[data-mission]'));
    function moveFocus(d) {
      const its = items(); if (!its.length) return;
      let i = its.indexOf(document.activeElement);
      if (i < 0) i = Math.max(0, its.findIndex(a => a.dataset.mission === (focusedId || ctx.current())));
      else i = Math.min(its.length - 1, Math.max(0, i + d));
      its.forEach(a => a.tabIndex = -1);
      its[i].tabIndex = 0; its[i].focus(); focusedId = its[i].dataset.mission;
      ctx.focus(focusedId, { quiet: true });
    }
    function onClick(e) {
      const s = e.target.closest('[data-sector]');
      if (s) { ctx.setFilter({ sector: s.dataset.sector || null }); return; }
      if (e.target.closest('[data-rail-reset]')) { ctx.setFilter({ q: '', sector: null }); q.focus(); return; }
      const a = e.target.closest('[data-mission]');
      if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) { e.preventDefault(); focusedId = a.dataset.mission; ctx.open(a.dataset.mission, a); }
    }
    function onKey(e) {
      if (e.target === q) {
        if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(0); }
        else if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); ctx.setFilter({ q: '' }); }
        return;
      }
      const a = e.target.closest('[data-mission]'); if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      if (k === 'ArrowDown' || k === 'j') { e.preventDefault(); e.stopPropagation(); moveFocus(1); }
      else if (k === 'ArrowUp' || k === 'k') { e.preventDefault(); e.stopPropagation(); moveFocus(-1); }
      else if (k === ' ') { e.preventDefault(); e.stopPropagation(); ctx.peek(a.dataset.mission); }
    }
    function onFocusIn(e) { const a = e.target.closest && e.target.closest('[data-mission]'); if (a && focusedId !== a.dataset.mission) { focusedId = a.dataset.mission; ctx.focus(focusedId, { quiet: true }); } }
    q.addEventListener('input', () => ctx.setFilter({ q: q.value }));
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', onKey);
    box.addEventListener('focusin', onFocusIn);
    let detach = null;
    if (root.GLContextMenu) detach = root.GLContextMenu.attach(list, t => { const a = t.closest('[data-mission]'); return a ? ctx.menu(a.dataset.mission) : []; }, { selector: '[data-mission]' });
    update();
    return {
      update,
      focusFilter() { q.focus(); q.select(); },
      focused() { const a = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-mission]'); return a && el.contains(a) ? a.dataset.mission : null; },
      destroy() { if (detach) detach(); box.remove(); },
    };
  }
  root.GLMissionsRail = { mount, glyph, SECTORS };
})(window);
