/* GaindéLab — panels of a software space (GLInspector). docs/v7/contrats.md §3.
 * Works on the first .gl-app of the page (or the one passed in):
 *   Ctrl \  folds / unfolds the rail (240 <-> 56 px ; drawer on a phone)      [data-rail-toggle] buttons do the same
 *   Ctrl .  shows / hides the inspector (sheet on a phone)                    [data-inspector-toggle]
 *   a phone sheet has three detents: data-sheet="peek" | "half" | "full"     [data-sheet-grip] cycles them
 * State is remembered per page in sessionStorage.
 *   GLInspector.rail('folded' | 'open' | 'hidden' | 'toggle') ; GLInspector.inspector('shown' | 'hidden' | 'toggle') ; GLInspector.sheet('half')
 */
(function (root) {
  'use strict';
  const app = () => document.querySelector('.gl-app');
  const narrow = () => root.matchMedia && root.matchMedia('(max-width: 1023px)').matches;
  const KEY = 'gaindelab.panels.' + location.pathname.split('/').pop();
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
  function init() {
    const a = app(); if (!a) return;
    try { const s = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (s && !narrow()) { if (s.rail && s.rail !== 'open') a.dataset.rail = s.rail; if (s.inspector === 'hidden') a.dataset.inspector = 'hidden'; } } catch (e) { /* */ }
    document.addEventListener('click', e => {
      if (e.target.closest('[data-rail-toggle]')) rail('toggle');
      else if (e.target.closest('[data-inspector-toggle]')) inspector('toggle');
      else if (e.target.closest('[data-sheet-grip]')) sheet();
    });
    if (root.GLCommands) {
      root.GLCommands.register({ id: 'shell.rail', title: 'Replier ou déplier le panneau de gauche', group: 'Actions', shortcut: 'ctrl+\\', run: () => rail('toggle'), when: () => !!app() });
      root.GLCommands.register({ id: 'shell.inspector', title: 'Afficher ou masquer l’inspecteur', group: 'Actions', shortcut: 'ctrl+.', run: () => inspector('toggle'), when: () => !!app() });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  root.GLInspector = { rail, inspector, sheet };
})(window);
