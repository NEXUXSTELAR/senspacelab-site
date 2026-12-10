/* SenSpaceLab — Enseignants (enseignants.html).
 * « Imprimer cette fiche » prints only that sheet (one A4 page); « Imprimer les onze fiches » prints them one per page
 * (Ctrl P on the page gives the same eleven sheets). The anchors #fiche-<id> (11 sheets, linked from the simulations
 * and the lessons) stay stable; a sheet reached by its anchor is marked for a moment. The palette lists the sheets.
 * Pass S: the sections after the first one and the eleven sheets are folding rows (.gl-fold, closed by default). An
 * address aiming inside a closed one (#fiche-fusee, #programme…) opens it, then scrolls to the target, on load and on
 * hashchange. Printing opens the sheets first and closes them again afterwards.
 */
(function () {
  'use strict';
  const html = document.documentElement;
  const fiches = Array.from(document.querySelectorAll('.fiche'));
  if (!fiches.length) return;

  const foldOf = el => el && el.closest('details.en-fiche-fold');

  /* open every <details> around (or being) the target without remembering it as the reader's choice */
  function openAround(el) {
    let changed = false;
    for (let d = el && el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
      if (!d.open) { d.dataset.foldSilent = '1'; d.open = true; changed = true; }
    }
    return changed;
  }
  function reveal(scroll) {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    const t = id && document.getElementById(id);
    if (!t) return;
    const at = (t.matches('.fiche') && foldOf(t)) || t;   // a sheet: show its folding row too
    if (openAround(t) || scroll) at.scrollIntoView({ block: 'start' });
  }

  /* printing: the folded sheets are opened for the print, then put back as they were */
  let reclose = [];
  function unfoldForPrint() {
    if (reclose.length) return;
    fiches.forEach(f => { const d = foldOf(f); if (d && !d.open) { d.dataset.foldSilent = '1'; d.open = true; reclose.push(d); } });
  }
  function refold() {
    reclose.forEach(d => { d.dataset.foldSilent = '1'; d.open = false; });
    reclose = [];
  }
  function clear() {
    html.classList.remove('print-one');
    fiches.forEach(f => { f.classList.remove('is-printing'); const d = foldOf(f); if (d) d.classList.remove('is-printing'); });
  }
  function printOne(fiche) {
    clear();
    fiche.classList.add('is-printing');
    const d = foldOf(fiche); if (d) d.classList.add('is-printing');
    html.classList.add('print-one');
    unfoldForPrint();
    window.print();
    setTimeout(() => { clear(); refold(); }, 1500);   // some browsers never fire afterprint
  }
  function printAll() { clear(); unfoldForPrint(); window.print(); setTimeout(refold, 1500); }
  document.addEventListener('click', e => {
    const one = e.target.closest('[data-print]');
    if (one) { printOne(one.closest('.fiche')); return; }
    if (e.target.closest('[data-print-all]')) printAll();
  });
  window.addEventListener('beforeprint', unfoldForPrint);   // Ctrl P too
  window.addEventListener('afterprint', () => { clear(); refold(); });

  function mark() {
    const m = /^#(fiche-[\w-]+)$/.exec(location.hash);
    const f = m && document.getElementById(m[1]);
    if (!f) return;
    f.classList.add('is-target');
    setTimeout(() => f.classList.remove('is-target'), 1600);
  }
  window.addEventListener('hashchange', () => { reveal(true); mark(); });
  // after the shell has applied the remembered fold states (its DOMContentLoaded listener runs first)
  function onReady() { reveal(false); mark(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady); else onReady();
  window.addEventListener('load', () => { if (location.hash) reveal(true); });

  if (window.GLCommands) {
    const C = window.GLCommands;
    fiches.forEach(f => {
      const h = f.querySelector('h3');
      C.register({ id: 'enseignants.' + f.id, title: 'Fiche enseignant · ' + h.textContent.trim(), group: 'Leçons', keywords: 'fiche prof enseignant imprimer a4', hint: 'Enseignants', run: () => { location.hash = f.id; } });
    });
    C.register({ id: 'enseignants.print-fiches', title: 'Imprimer les onze fiches', group: 'Actions', keywords: 'imprimer fiches a4 enseignant', run: printAll });
  }
})();
