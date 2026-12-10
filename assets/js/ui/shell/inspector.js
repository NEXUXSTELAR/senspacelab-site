/* SenSpaceLab — panels of a software space (GLInspector). docs/v7/contrats.md §3.
 * Works on the first .gl-app of the page (or the one passed in):
 *   Ctrl \  folds / unfolds the rail (240 <-> 56 px ; drawer on a phone)      [data-rail-toggle] buttons do the same
 *   Ctrl .  shows / hides the inspector (sheet on a phone)                    [data-inspector-toggle]
 *   a phone sheet has three detents: data-sheet="peek" | "half" | "full"     [data-sheet-grip] cycles them (tap), or moves one up / down (swipe)
 *   sheet mode (< 1024 px and the inspector really is a fixed sheet): [data-inspector-toggle] opens the sheet half way, and a second
 *   press brings it back to where it was (its peek, or hidden when the page starts it hidden); aria-expanded follows. Pass v8.
 * State is remembered per page in sessionStorage.
 *   GLInspector.rail('folded' | 'open' | 'hidden' | 'toggle') ; GLInspector.inspector('shown' | 'hidden' | 'toggle') ; GLInspector.sheet('half')
 */
(function (root) {
  'use strict';
  const app = () => document.querySelector('.gl-app');
  const narrow = () => root.matchMedia && root.matchMedia('(max-width: 1023px)').matches;
  const KEY = 'senspacelab.panels.' + location.pathname.split('/').pop();
  const remember = a => { try { sessionStorage.setItem(KEY, JSON.stringify({ rail: a.dataset.rail || 'open', inspector: a.dataset.inspector || 'shown' })); } catch (e) { /* */ } };
  function rail(mode = 'toggle', a = app()) {
    if (!a) return null;
    if (narrow()) { const open = mode === 'toggle' ? a.dataset.railOpen !== 'true' : mode === 'open'; a.dataset.railOpen = String(open); return open ? 'open' : 'closed'; }
    const cur = a.dataset.rail || 'open';
    const next = mode === 'toggle' ? (cur === 'open' ? 'folded' : 'open') : mode;
    if (next === 'open') delete a.dataset.rail; else a.dataset.rail = next;
    remember(a); return next;
  }
  function inspector(mode = 'toggle', a = app()) {
    if (!a) return null;
    const cur = a.dataset.inspector || 'shown';
    const next = mode === 'toggle' ? (cur === 'shown' ? 'hidden' : 'shown') : mode;
    if (next === 'shown') delete a.dataset.inspector; else a.dataset.inspector = next;
    remember(a); return next;
  }
  function sheet(detent, a = app()) {
    if (!a) return null;
    const order = ['peek', 'half', 'full'];
    const next = detent || order[(order.indexOf(a.dataset.sheet || 'peek') + 1) % 3];
    a.dataset.sheet = next; return next;
  }
  /* phone sheet (integration v8, docs/demandes/v8-cours.md n° 2, v8-sims.md n° 2) */
  function sheetMode(a = app()) {
    if (!a || !narrow()) return false;
    const i = a.querySelector('.gl-inspector');
    return !!i && root.getComputedStyle(i).position === 'fixed';
  }
  const isOpen = a => a.dataset.inspector !== 'hidden' && (a.dataset.sheet === 'half' || a.dataset.sheet === 'full');
  function syncExpanded(a = app()) {
    if (!a) return;
    const on = sheetMode(a);
    a.querySelectorAll('[data-inspector-toggle]').forEach(b => { if (on) b.setAttribute('aria-expanded', String(isOpen(a))); else b.removeAttribute('aria-expanded'); });
  }
  function toggleSheet(a = app()) {
    if (!a) return null;
    if (isOpen(a)) {
      a.dataset.sheet = 'peek';
      if (a.dataset.sheetRest === 'hidden') a.dataset.inspector = 'hidden';
    } else {
      a.dataset.sheetRest = a.dataset.inspector === 'hidden' ? 'hidden' : 'peek';
      delete a.dataset.inspector; a.dataset.sheet = 'half';
    }
    syncExpanded(a); return a.dataset.sheet;
  }
  function moveSheet(detent, a = app()) {
    if (!a) return null;
    if (a.dataset.inspector === 'hidden') { a.dataset.sheetRest = 'hidden'; delete a.dataset.inspector; }
    const d = sheet(detent, a);
    if (d === 'peek' && a.dataset.sheetRest === 'hidden') a.dataset.inspector = 'hidden';
    syncExpanded(a); return d;
  }
  function init() {
    const a = app(); if (!a) return;
    try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s && !narrow()) { if (s.rail && s.rail !== 'open') a.dataset.rail = s.rail; if (s.inspector === 'hidden') a.dataset.inspector = 'hidden'; } } catch (e) { /* */ }
    document.addEventListener('click', e => {
      if (e.target.closest('[data-rail-toggle]')) rail('toggle');
      else if (e.target.closest('[data-inspector-toggle]')) { if (sheetMode()) toggleSheet(); else inspector('toggle'); }
      else if (e.target.closest('[data-sheet-grip]')) { if (swallow) { swallow = false; return; } moveSheet(); }
    });
    /* a swipe on the grip moves the sheet one detent up or down (the click that follows is swallowed) */
    let swipe = null, swallow = false;
    document.addEventListener('pointerdown', e => { const g = e.target.closest && e.target.closest('[data-sheet-grip]'); swipe = g && sheetMode() ? { id: e.pointerId, y: e.clientY } : null; });
    document.addEventListener('pointerup', e => {
      if (!swipe || swipe.id !== e.pointerId) return;
      const dy = e.clientY - swipe.y; swipe = null;
      if (Math.abs(dy) < 24) return;
      const a = app(); if (!a) return;
      swallow = true; setTimeout(() => { swallow = false; }, 400);
      const c = a.dataset.inspector === 'hidden' ? 'peek' : (a.dataset.sheet || 'peek');
      moveSheet(dy < 0 ? (c === 'peek' ? 'half' : 'full') : (c === 'full' ? 'half' : 'peek'), a);
    });
    document.addEventListener('pointercancel', () => { swipe = null; });
    syncExpanded(a);
    if (root.matchMedia) { const mq = root.matchMedia('(max-width: 1023px)'); const f = () => syncExpanded(); if (mq.addEventListener) mq.addEventListener('change', f); }
    if (root.GLCommands) {
      root.GLCommands.register({ id: 'shell.rail', title: 'Replier ou déplier le panneau de gauche', group: 'Actions', shortcut: 'ctrl+\\', run: () => rail('toggle'), when: () => !!app() });
      root.GLCommands.register({ id: 'shell.inspector', title: 'Afficher ou masquer l’inspecteur', group: 'Actions', shortcut: 'ctrl+.', run: () => inspector('toggle'), when: () => !!app() });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  root.GLInspector = { rail, inspector, sheet, toggleSheet, moveSheet, sheetMode, syncExpanded };
})(window);
