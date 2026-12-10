/* SenSpaceLab v7 — page script of atelier.html (lot F1). Everything lives in js/studio/ (shell, model, rail, inspector,
 * templates, apply, guided; views by F2; flight, panels and review by F3). This file only starts the shell once every
 * script of the page has registered its views, panels and actions. Plan §5.2, contrats-vague2.md « Atelier ».
 */
(function () {
  'use strict';
  const go = () => { if (window.GLStudio && window.GLStudio.start) window.GLStudio.start(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
