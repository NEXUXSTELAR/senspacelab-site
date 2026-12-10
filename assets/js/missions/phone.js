/* SenSpaceLab v8 — Missions on a phone or a narrow window (≤ 1023 px), pass v8-missions (docs/journal_v8-missions.md).
 * While a sheet or the comparison fills the canvas, missions.css keeps the inspector sheet out of the way at its « peek »
 * detent, so the toolbar button « Inspecteur » (Ctrl .) toggled an invisible panel: main courante, Ce qu'on ne sait pas,
 * Questions ouvertes and Sources were out of reach. Here that button opens the inspector at its « full » detent (above
 * the bottom bar, its own scroll) and closes it again; a tap on the sheet or Échap closes it too.
 * Wide screens keep the drawers of pages/missions.js; nothing changes there. */
(function (root) {
  'use strict';
  const narrow = () => root.matchMedia && root.matchMedia('(max-width: 1023px)').matches;
  const app = () => document.querySelector('.mx-app');
  const focusMode = a => a && (a.dataset.mode === 'sheet' || a.dataset.mode === 'compare');
  const isOpen = a => a.dataset.inspector !== 'hidden' && (a.dataset.sheet === 'half' || a.dataset.sheet === 'full');
  function set(open) {
    const a = app(); if (!a) return;
    if (open) { delete a.dataset.inspector; a.dataset.sheet = 'full'; } else a.dataset.sheet = 'peek';
    document.querySelectorAll('.mx-app [data-inspector-toggle]').forEach(b => b.setAttribute('aria-expanded', String(open)));
    if (open) { const f = document.querySelector('.mx-insp summary, .mx-insp button, .mx-insp a'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30); }
  }
  document.addEventListener('click', e => {
    const a = app();
    if (!narrow() || !focusMode(a)) return;
    if (e.target.closest('[data-inspector-toggle]')) { e.stopImmediatePropagation(); e.preventDefault(); set(!isOpen(a)); return; }
    if (isOpen(a) && e.target.closest('[data-canvas]')) set(false);
  }, true);
  document.addEventListener('keydown', e => {
    const a = app();
    if (e.key !== 'Escape' || !narrow() || !focusMode(a) || !isOpen(a)) return;
    e.stopImmediatePropagation(); set(false);
    const b = document.querySelector('.mx-app [data-inspector-toggle]'); if (b) b.focus();
  }, true);
  root.GLMissionsPhone = { open: () => set(true), close: () => set(false) };
})(window);
