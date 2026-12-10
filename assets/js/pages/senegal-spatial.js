/* SenSpaceLab v7 — senegal-spatial.js : « Le Sénégal et l’espace » (lot E, agent E3).
 * Builds the « Réel et annoncé » list from GL_VEILLE (contract §9.3: status label, dates, source, verified) and the
 * small frieze above the chronology from the dated rows of the page. No number is computed here; every date and
 * every line comes with its source id from GL_SOURCES. An announcement without a date is written « ? ». */
(function () {
  'use strict';
  const V = window.GL_VEILLE, SRC = (window.GL_SOURCES && GL_SOURCES.sources) || {};
  const root = (window.GLShell && GLShell.root) || '';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  /** '2026-03-12' -> '12/03/2026' ; '2026-07' -> 'juillet 2026' ; '2028' -> '2028' ; '?' or empty -> '?' */
  function date(d) {
    const m = String(d || '').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
    if (!m) return '?';
    if (m[3]) return `${m[3]}/${m[2]}/${m[1]}`;
    if (m[2]) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
    return m[1];
  }
  const LABEL = { real: 'Réel', ended: 'Mission terminée', announced: 'Annoncé' };
  function src(id) {
    const s = SRC[id];
    if (!s) return '';
    return `<a href="${root}sources.html#s-${esc(id)}">${esc(s.publisher)}${s.date ? ', ' + esc(date(s.date)) : ''}</a>`;
  }
  const GROUPS = [
    { title: 'Satellites et programmes', kinds: ['satellite', 'programme'] },
    { title: 'Infrastructures', kinds: ['infrastructure'] },
  ];

  function statusLine(it) {
    if (it.status === 'ended' && it.real) return `${date(it.real.date)} → ${date(it.real.end)}`;
    if (it.status === 'real' && it.real) return date(it.real.date);
    const exp = it.expected ? `attendu : ${date(it.expected)}` : '';
    return [it.announced ? `annoncé le ${date(it.announced.date)}` : '', exp].filter(Boolean).join(' · ');
  }
  function row(it) {
    const href = it.mission ? `${root}missions.html?m=${encodeURIComponent(it.mission)}` : null;
    const title = href ? `<a href="${href}">${esc(it.subject)}</a>` : esc(it.subject);
    const hist = (it.history || []).map(h => `<li><time datetime="${esc(h.date)}">${esc(date(h.date))}</time> <span>${esc(h.text)}</span> <span class="ss-hsrc">${src(h.src)}</span></li>`).join('');
    const main = it.real ? it.real.src : it.announced && it.announced.src;
    return `<li class="ss-v" data-status="${esc(it.status)}" data-id="${esc(it.id)}">
      <div class="ss-v-head"><span class="status" data-status="${esc(it.status)}">${esc(it.label || LABEL[it.status] || it.status)}</span><span class="ss-v-date">${esc(statusLine(it))}</span></div>
      <h3>${title}</h3>
      <p>${esc(it.note || '')}</p>
      ${hist ? `<details class="ss-v-hist"><summary>Historique daté (${(it.history || []).length})</summary><ol>${hist}</ol></details>` : ''}
      <p class="ss-srcs">${main ? src(main) + ' · ' : ''}vérifié le ${esc(date(it.verified))}</p>
    </li>`;
  }
  function renderVeille() {
    const host = document.querySelector('[data-veille]');
    if (!host || !V || !V.items) return;
    host.innerHTML = GROUPS.map(g => {
      const items = V.items.filter(i => g.kinds.indexOf(i.kind) >= 0);
      if (!items.length) return '';
      return `<section class="ss-vgroup" aria-label="${esc(g.title)}"><h3 class="ss-vgroup-title">${esc(g.title)}</h3><ul class="ss-vlist">${items.map(row).join('')}</ul></section>`;
    }).join('') + `<p class="ss-note">Registre de veille du site, vérifié le ${esc(date(V.checked || (V.items[0] && V.items[0].verified)))}. Les champs techniques des missions annoncées ne sont pas publiés&nbsp;: la page Missions écrit «&nbsp;non publié&nbsp;».</p>`;
  }

  /* The frieze: one mark per dated row of the chronology, 2023 to 2028 (1986 written apart). */
  function renderFrise() {
    const host = document.querySelector('[data-frise]'), list = document.querySelector('[data-chrono]');
    if (!host || !list) return;
    const NS = 'http://www.w3.org/2000/svg', y0 = 2023, y1 = 2028.6, W = 1000, H = 64, x = y => 40 + (y - y0) / (y1 - y0) * (W - 60);
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('class', 'ss-frise-svg');
    const add = (tag, a, text) => { const e = document.createElementNS(NS, tag); Object.keys(a).forEach(k => e.setAttribute(k, a[k])); if (text) e.textContent = text; s.appendChild(e); return e; };
    add('line', { x1: 40, x2: W - 20, y1: 30, y2: 30, class: 'ss-f-axis' });
    for (let y = y0; y <= 2028; y++) { add('line', { x1: x(y), x2: x(y), y1: 26, y2: 34, class: 'ss-f-axis' }); add('text', { x: x(y), y: 56, class: 'ss-f-year', 'text-anchor': 'middle' }, String(y)); }
    const now = 2026 + (338 / 365);
    add('line', { x1: x(now), x2: x(now), y1: 8, y2: 40, class: 'ss-f-now' });
    add('text', { x: x(now) + 4, y: 14, class: 'ss-f-label' }, '4/12/2026');
    [...list.children].forEach(li => {
      const y = parseFloat(li.dataset.y);
      if (!(y >= y0)) return;
      const st = li.dataset.status;
      add('circle', { cx: x(y), cy: 30, r: 5, class: 'ss-f-dot is-' + st });
    });
    add('text', { x: 0, y: 34, class: 'ss-f-label' }, '1986 ·');
    host.appendChild(s);
    const cap = document.createElement('figcaption');
    cap.textContent = 'Points pleins : réel. Cercles en tirets : annoncé. Trait vertical : aujourd’hui.';
    host.appendChild(cap);
  }

  /* v8 phone pass: on a phone the page was 11 500 px long. Under 768 px of width the body of each section (everything
   * after its title and intro) folds under « Lire la section », closed; the summary at the top and any link to an
   * anchor open the section they point to. Back on a wide screen the folds are taken away again. Not remembered. */
  const COUNT = { besoins: ['.ss-needs > div', 'besoins'], acteurs: ['.ss-actor', 'acteurs'], missions: ['.ss-v', 'lignes'],
    formations: ['.ss-forms > li', 'formations'], chronologie: ['.ss-chrono > li', 'dates'], inconnu: ['.ss-unknowns > div', 'questions'] };
  const phone = window.matchMedia ? window.matchMedia('(max-width: 767px)') : null;
  function fold(on) {
    document.querySelectorAll('.ss-section').forEach(sec => {
      const grid = sec.querySelector(':scope > .ss-grid');
      if (!grid) return;
      const done = grid.querySelector(':scope > .ss-fold');
      if (on && !done) {
        const body = [...grid.children].filter(el => !el.classList.contains('ss-head'));
        if (!body.length) return;
        const c = COUNT[sec.id], n = c ? sec.querySelectorAll(c[0]).length : 0;
        const d = document.createElement('details');
        d.className = 'gl-fold is-boxed ss-fold';
        d.innerHTML = `<summary>Lire la section${n ? ` <span class="gl-fold-hint">${n} ${c[1]}</span>` : ''}</summary>`;
        const inner = document.createElement('div');
        inner.className = 'gl-fold-body';
        body.forEach(el => inner.appendChild(el));
        d.appendChild(inner);
        grid.appendChild(d);
      } else if (!on && done) {
        const inner = done.querySelector(':scope > .gl-fold-body');
        [...inner.children].forEach(el => grid.appendChild(el));
        done.remove();
      }
    });
  }
  function openTarget(hash) {
    if (!hash || hash.length < 2) return;
    let t = null;
    try { t = document.querySelector(decodeURIComponent(hash)); } catch (e) { return; }
    if (!t) return;
    const sec = t.closest('.ss-section'), d = sec && sec.querySelector('.ss-fold');
    if (d && !d.open) d.open = true;
    if (d && t !== sec) requestAnimationFrame(() => t.scrollIntoView());
  }
  renderVeille();
  renderFrise();
  if (phone) {
    fold(phone.matches);
    const onChange = () => fold(phone.matches);
    if (phone.addEventListener) phone.addEventListener('change', onChange); else if (phone.addListener) phone.addListener(onChange);
    openTarget(location.hash);
    window.addEventListener('hashchange', () => openTarget(location.hash));
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (a) openTarget(a.getAttribute('href'));
    });
  }

})();
