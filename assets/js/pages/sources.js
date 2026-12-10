/* SenSpaceLab v7 — Sources page (sources.html). Owner: lot C (C3).
 * The page is generated from the shared registry window.GL_SOURCES (src/assets/data/sources.js) so that every
 * #s-<id> anchor exists in the static HTML (links.spec.js, offline, no JS needed to read it):
 *   node src/assets/js/pages/sources.js --write     regenerates src/pages/sources.html
 * tests/unit/sources.test.js fails when the page and the registry drift apart.
 * In the browser the script only adds search, topic and state filters (?q=, ?theme=, ?etat=), copy-link buttons,
 * and keeps the #s-<id> target visible whatever the filters.
 * Pass S: each theme is a folding section (.gl-fold, the first one open). A search or a filter opens the themes it
 * keeps and puts them back as they were once cleared; an address aiming at a theme or a source opens its theme.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLSourcesPage = api; api.mount(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** '2023-03-22' -> '22 mars 2023' ; '2025-11' -> 'novembre 2025' ; '2026' -> '2026' ; null -> '' */
  function frDate(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).split('-');
    if (d) return `${+d === 1 ? '1er' : +d} ${MONTHS[+m - 1]} ${y}`;
    if (m) return `${MONTHS[+m - 1]} ${y}`;
    return y;
  }
  function stateOf(s) { return s.internal ? 'internal' : s.opened ? 'opened' : 'unopened'; }
  /** Short visible form of a URL: host + path, without protocol and www. */
  function shortUrl(u) {
    try { const x = new URL(u); let p = decodeURIComponent(x.pathname + x.search); if (p.length > 58) p = p.slice(0, 56) + '…'; return x.host.replace(/^www\./, '') + (p === '/' ? '' : p); }
    catch (e) { return u; }
  }
  function item(s, aliases) {
    const st = stateOf(s);
    const alias = (aliases || []).map(a => `<span class="src-alias" id="s-${esc(a)}"></span>`).join('');
    const opened = st === 'internal' ? 'Document interne, pas d’adresse en ligne'
      : st === 'opened' ? `Ouverte le ${frDate(s.opened)}` : 'Non rouverte (voir la remarque)';
    const meta = [esc(s.publisher), s.date ? `<time datetime="${esc(s.date)}">${esc(frDate(s.date))}</time>` : '<span>non daté</span>'];
    return `<article class="src-item" id="s-${esc(s.id)}" data-topic="${esc(s.topic)}" data-state="${st}">${alias}
<div class="src-item-head"><h3 class="src-title">${esc(s.label)}</h3><a class="src-anchor" href="#s-${esc(s.id)}" data-copy-link aria-label="Lien vers la source ${esc(s.id)}" data-tip="Copier le lien">#</a></div>
<p class="src-meta">${meta.join(' · ')} · <span class="src-id">s-${esc(s.id)}</span></p>
<p class="src-quote">${esc(s.quote)}</p>${s.note ? `\n<p class="src-note">${esc(s.note)}</p>` : ''}
<p class="src-foot">${s.url ? `<a class="src-url" href="${esc(s.url)}" rel="noopener">${esc(shortUrl(s.url))}</a>` : ''}<span class="src-state" data-state="${st}">${opened}</span></p>
</article>`;
  }
  function groups(R) {
    const list = Object.values(R.sources);
    return R.topics.map(t => ({ topic: t, items: list.filter(s => s.topic === t.id) })).filter(g => g.items.length);
  }
  /** Full content of src/pages/sources.html. */
  function page(R) {
    const all = Object.values(R.sources);
    const nOpen = all.filter(s => stateOf(s) === 'opened').length;
    const G = groups(R);
    const al = {};
    for (const [a, id] of Object.entries(R.aliases || {})) (al[id] = al[id] || []).push(a);
    const toc = G.map(g => `<li><a href="#${g.topic.anchor}" data-topic-link="${g.topic.id}"><span>${esc(g.topic.label)}</span><span class="src-count" data-count-for="${g.topic.id}">${g.items.length}</span></a></li>`).join('\n');
    const opts = G.map(g => `<option value="${g.topic.id}">${esc(g.topic.label)}</option>`).join('');
    // pass S: one folding section per theme, only the first one open (search and filters open the others)
    const body = G.map((g, i) => `<section class="src-group" id="${g.topic.anchor}" data-topic="${g.topic.id}" aria-labelledby="${g.topic.anchor}-t">
<details class="gl-fold src-fold" data-fold="sources.${g.topic.id}"${i === 0 ? ' open' : ''}>
<summary><h2 class="src-group-title" id="${g.topic.anchor}-t">${esc(g.topic.label)} <span class="src-count">${g.items.length}</span></h2></summary>
<div class="gl-fold-body">
${g.items.map(s => item(s, al[s.id])).join('\n')}
</div>
</details>
</section>`).join('\n');
    return `<!--page title="Sources" description="Le registre des sources de SenSpaceLab : pour chaque fait, date ou chiffre, l’éditeur, la date, l’adresse, le jour où la page a été ouverte et ce qu’elle justifie." nav="sources" body="page" css="sources" js="data/sources.js,js/pages/sources.js"-->
<!-- Generated from src/assets/data/sources.js by: node src/assets/js/pages/sources.js --write (do not edit by hand) -->
<div class="src-page">
<header class="src-head">
<h1 class="ed-title">Sources</h1>
<p class="src-lead">Chaque date, chiffre ou nom cité sur SenSpaceLab renvoie à l’une de ces ${all.length} sources. Pour chacune : l’éditeur, la date de publication, l’adresse, le jour où la page a été ouverte et ce qu’elle justifie sur le site.</p>
<p class="src-facts"><span>Registre vérifié le ${frDate(R.checked)}</span><span>${nOpen} pages ouvertes et lues</span><span>${all.length - nOpen} non rouvertes ou internes, signalées</span><a href="donnees.html#sources">Télécharger le registre (CSV, JSON)</a></p>
</header>
<div class="src-tools" role="search" aria-label="Filtrer les sources">
<label class="src-search"><svg width="16" height="16" aria-hidden="true"><use href="#i-search"/></svg><span class="sr-only">Chercher une source</span><input class="gl-input" type="search" data-src-q placeholder="Chercher : titre, éditeur, phrase, id…" autocomplete="off" spellcheck="false"></label>
<label class="src-select"><span class="sr-only">Thème</span><select class="gl-select" data-src-topic><option value="">Tous les thèmes</option>${opts}</select></label>
<div class="gl-seg" role="group" aria-label="État de la source" data-src-state><button type="button" aria-pressed="true" data-state="">Toutes</button><button type="button" aria-pressed="false" data-state="opened">Ouvertes</button><button type="button" aria-pressed="false" data-state="unopened">Non rouvertes</button><button type="button" aria-pressed="false" data-state="internal">Internes</button></div>
<output class="src-result" data-src-count aria-live="polite">${all.length} sources</output>
</div>
<div class="src-layout">
<nav class="src-toc" aria-label="Thèmes"><ul>
${toc}
</ul></nav>
<div class="src-body">
${body}
<div class="gl-empty src-empty" data-src-empty hidden><h3>Aucune source ne correspond</h3><p>Essaie un autre mot, ou retire les filtres.</p><button class="btn btn-line btn-sm" type="button" data-src-reset>Retirer les filtres</button></div>
</div>
</div>
</div>
`;
  }

  /* ------------------------------------------------------------------ browser */
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[  ]/g, ' ');
  function mount() {
    if (typeof document === 'undefined') return;
    const q = document.querySelector('[data-src-q]');
    if (!q) return;
    const topicSel = document.querySelector('[data-src-topic]');
    const seg = document.querySelector('[data-src-state]');
    const out = document.querySelector('[data-src-count]');
    const empty = document.querySelector('[data-src-empty]');
    const items = [...document.querySelectorAll('.src-item')].map(el => ({ el, text: norm(el.textContent + ' ' + el.id), topic: el.dataset.topic, state: el.dataset.state }));
    const groupsEl = [...document.querySelectorAll('.src-group')];
    const foldOf = g => g && g.querySelector(':scope > details.src-fold');
    // set a theme open or closed without recording it as the reader's choice
    const setFold = (d, open) => { if (d && d.open !== open) { d.dataset.foldSilent = '1'; d.open = open; } };
    let before = null;   // open state of each theme before a search or a filter
    let state = '';
    const params = new URLSearchParams(location.search);
    q.value = params.get('q') || '';
    if (params.get('theme')) topicSel.value = params.get('theme');
    if (params.get('etat')) state = params.get('etat');

    function setSeg() { for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.state === state)); }
    function apply(push) {
      const words = norm(q.value).split(/\s+/).filter(Boolean), topic = topicSel.value;
      let n = 0;
      const per = {};
      for (const it of items) {
        const ok = (!topic || it.topic === topic) && (!state || it.state === state) && words.every(w => it.text.includes(w));
        it.el.hidden = !ok;
        if (ok) { n++; per[it.topic] = (per[it.topic] || 0) + 1; }
      }
      for (const g of groupsEl) g.hidden = !per[g.dataset.topic];
      if (words.length || topic || state) {
        if (!before) before = groupsEl.map(g => { const d = foldOf(g); return d ? d.open : true; });
        for (const g of groupsEl) if (!g.hidden) setFold(foldOf(g), true);
      } else if (before) {
        groupsEl.forEach((g, i) => setFold(foldOf(g), before[i]));
        before = null;
      }
      for (const c of document.querySelectorAll('[data-count-for]')) {
        c.textContent = per[c.dataset.countFor] || 0;
        c.closest('a').classList.toggle('is-empty', !per[c.dataset.countFor]);
      }
      out.textContent = n === items.length ? `${n} sources` : `${n} sur ${items.length} sources`;
      empty.hidden = n > 0;
      setSeg();
      if (push) {
        const p = new URLSearchParams();
        if (q.value.trim()) p.set('q', q.value.trim());
        if (topic) p.set('theme', topic);
        if (state) p.set('etat', state);
        const s = p.toString();
        history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
      }
    }
    function reset() { q.value = ''; topicSel.value = ''; state = ''; apply(true); }
    q.addEventListener('input', () => apply(true));
    q.addEventListener('keydown', e => { if (e.key === 'Escape' && q.value) { e.stopPropagation(); q.value = ''; apply(true); } });
    topicSel.addEventListener('change', () => apply(true));
    seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; state = b.dataset.state; apply(true); });
    document.querySelector('[data-src-reset]').addEventListener('click', () => { reset(); q.focus(); });

    // a #s-<id> target is always shown, whatever the filters
    function reveal() {
      let id = '';
      try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
      const t = id && document.getElementById(id);
      if (!t) return;
      const group = t.closest('.src-group'), d = foldOf(group);
      if (!/^s-/.test(id)) {   // a theme: open it
        if (d && !d.open) { setFold(d, true); group.scrollIntoView({ block: 'start' }); }
        return;
      }
      const el = t.closest('.src-item');
      if (!el) return;
      for (const x of document.querySelectorAll('.src-item.is-target')) x.classList.remove('is-target');
      el.classList.add('is-target');
      const folded = !!(d && !d.open);
      if (el.hidden || t !== el || folded) {
        if (el.hidden) reset();
        setFold(d, true);
        el.scrollIntoView({ block: 'start' });
      }
    }
    window.addEventListener('hashchange', reveal);

    // copy the link of a source (the anchor still navigates)
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-copy-link]');
      if (!a) return;
      const url = location.href.split('#')[0].replace(/\?.*$/, '') + a.getAttribute('href');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          if (window.GLToast) GLToast.show({ title: 'Lien copié', body: a.getAttribute('href'), state: 'success', duration: 2400 });
        }, () => {});
      }
    });

    // palette entries: every source can be found with Ctrl K
    if (window.GLCommands && window.GL_SOURCES) {
      GLCommands.addProvider(text => {
        const w = norm(text).split(/\s+/).filter(Boolean);
        if (!w.length) return [];
        return items.filter(it => w.every(x => it.text.includes(x))).slice(0, 6).map(it => ({
          group: 'Données', title: it.el.querySelector('.src-title').textContent, note: it.el.id, href: 'sources.html#' + it.el.id,
        }));
      });
    }
    apply(false);
    // after the shell has applied the remembered fold states (its DOMContentLoaded listener runs first)
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reveal); else reveal();
  }

  /* ------------------------------------------------------------------ node: --write */
  if (typeof require === 'function' && typeof module === 'object' && require.main === module && process.argv.includes('--write')) {
    const path = require('path'), fs = require('fs');
    const R = require(path.join(__dirname, '..', '..', 'data', 'sources.js'));
    const file = path.join(__dirname, '..', '..', '..', 'pages', 'sources.html');
    fs.writeFileSync(file, page(R));
    console.log('sources.html written:', Object.keys(R.sources).length, 'sources');
  }
  return { page, item, frDate, shortUrl, stateOf, mount };
});
