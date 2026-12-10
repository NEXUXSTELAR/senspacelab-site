/* SenSpaceLab — "software" layout for reading pages (parcours, enseignants, métiers, Sénégal spatial, à propos).
 * The page stays one plain HTML document (without JS, and in print, everything is there). With JS:
 * the page header goes into a left rail with one button per <section id aria-labelledby>, and only the chosen
 * section is shown on the right, scrolling inside its own panel. #anchors inside a section open that section. */
(function () {
  'use strict';
  const main = document.getElementById('main'); if (!main) return;
  const sections = Array.from(main.children).filter(el => el.tagName === 'SECTION' && el.id && el.getAttribute('aria-labelledby'));
  if (sections.length < 2) return;
  const header = Array.from(main.children).find(el => el.tagName === 'HEADER');
  document.documentElement.classList.add('pager-js');

  const app = document.createElement('div'); app.className = 'pg-app';
  const rail = document.createElement('nav'); rail.className = 'pg-rail'; rail.setAttribute('aria-label', 'Parties de la page');
  const view = document.createElement('div'); view.className = 'pg-view'; view.tabIndex = 0; view.setAttribute('role', 'region'); view.setAttribute('aria-label', 'Contenu');
  if (header) rail.append(header);
  const list = document.createElement('ol'); list.className = 'pg-list';
  const btns = sections.map((s, i) => {
    const h = document.getElementById(s.getAttribute('aria-labelledby'));
    const li = document.createElement('li'); const a = document.createElement('a');
    a.href = '#' + s.id; a.dataset.pg = s.id;
    a.innerHTML = `<span>${i + 1}</span>${(s.dataset.short || (h ? h.textContent : s.id)).trim()}`;
    a.addEventListener('click', e => { e.preventDefault(); show(s.id, true); });
    li.append(a); list.append(li); return a;
  });
  rail.append(list);
  main.insertBefore(app, sections[0]);
  sections.forEach(s => view.append(s));
  // anything left between/after sections (rare) follows the sections
  Array.from(main.children).forEach(el => { if (el !== app && el.tagName !== 'HEADER') view.append(el); });
  app.append(rail, view);

  function sectionOf(id) {
    if (!id) return sections[0];
    const el = document.getElementById(id);
    return (el && sections.find(s => s === el || s.contains(el))) || sections[0];
  }
  function show(id, push) {
    const s = sectionOf(id);
    sections.forEach(x => { x.hidden = x !== s; });
    btns.forEach(b => { const on = b.dataset.pg === s.id; b.classList.toggle('is-current', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    view.scrollTop = 0;
    const el = id && document.getElementById(id);
    if (el && el !== s) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
    if (push && history.replaceState) history.replaceState(null, '', location.search + '#' + s.id);
    if (innerWidth <= 1020 && push) view.scrollIntoView({ block: 'start' });
  }
  addEventListener('hashchange', () => show(location.hash.slice(1), false));
  show(location.hash.slice(1), false);
  addEventListener('load', () => { if (innerWidth > 1020) scrollTo(0, 0); });

  addEventListener('beforeprint', () => sections.forEach(s => { s.dataset.pgHidden = s.hidden ? '1' : ''; s.hidden = false; }));
  addEventListener('afterprint', () => sections.forEach(s => { s.hidden = s.dataset.pgHidden === '1'; }));
  window.GLPager = { show };
})();
