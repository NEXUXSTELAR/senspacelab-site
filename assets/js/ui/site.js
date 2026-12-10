/* SenSpaceLab — site-wide behaviour kept from v6, lightened for v7 (lot F).
 * v7 rules: no text appears on scroll (.reveal elements are shown at once), no animated counters
 * ([data-count] shows its final value), challenge toasts go through GLToast.
 * window.GLSite = { toast(title, sub), $, $$, fr } (v6 API, kept for the pages not yet rebuilt).
 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const fr = new Intl.NumberFormat('fr-FR');

  $$('.reveal').forEach(el => el.classList.add('in'));
  $$('[data-count]').forEach(el => {
    const dec = +(el.dataset.decimals || 0);
    el.textContent = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(+el.dataset.count);
  });
  $$('[data-xp]').forEach(el => { el.textContent = fr.format(window.GLProgress ? GLProgress.xp : 0); });

  function toast(title, sub) {
    if (window.GLToast) return GLToast.show({ title, body: sub || '', state: 'success' });
    return null;
  }
  if (window.GLProgress) GLProgress.on((s, d) => {
    $$('[data-xp]').forEach(el => { el.textContent = fr.format(GLProgress.xp); });
    if (d && d.points) toast(`Défi réussi : ${d.label || ''}`, `${GLProgress.count()} défi${GLProgress.count() > 1 ? 's' : ''} réussi${GLProgress.count() > 1 ? 's' : ''} sur cet appareil`);
  });

  /* embedded tools: links leave the frame and open in the whole window */
  if (document.documentElement.classList.contains('embed')) {
    document.addEventListener('click', e => { const a = e.target.closest('a[href]'); if (a && !a.getAttribute('href').startsWith('#')) a.target = '_top'; }, true);
  }

  /* "Reprendre": remember the last tool page (title + url) in the profile */
  (function resume() {
    if (document.documentElement.classList.contains('embed') || document.body.classList.contains('body-home') || !window.GLProfile) return;
    // pages that are not a tool or a lesson never become « Reprendre » (demande I2 n° 1); a page can also opt out by data-no-resume
    const NOT_TOOLS = ['index.html', 'carnet.html', 'actualites.html', 'a-propos.html', 'sources.html', 'donnees.html', 'methode.html'];
    const file = location.pathname.split('/').pop() || 'index.html';
    if (document.body.hasAttribute('data-no-resume') || NOT_TOOLS.includes(file)) return;
    const t = $('.sim-title') || $('#main h1');
    if (!t) return;
    const path = location.pathname.split('/').slice(document.body.classList.contains('body-sim') ? -2 : -1).join('/');
    if (!/^[\w/.-]+\.html$/.test(path)) return;
    GLProfile.set('resume', { title: t.textContent.trim().replace(/\s+/g, ' ').slice(0, 120), url: path + location.search + location.hash });
  })();

  window.GLSite = { toast, $, $$, fr };
})();
