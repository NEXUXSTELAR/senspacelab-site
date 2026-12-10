/* SenSpaceLab v7 — GLMissionSheet: the mission sheet, from the need to the impact (lot E, agent E2 ; reworked by S3).
 * Plan docs/11_refonte_v7.md §5.1 and §6.3 ; docs/v7/simplification-S.md (one scroll, one step at a time, details folded).
 *   GLMissionSheet.mount(el, missionId, { reading: 'recit'|'dossier', step: 1..8, onClose, onStep(n),
 *                                         onReading?(r), onCompare?(id), headingLevel? = 2 })
 *     -> { setStep(n), setReading(r), destroy(), el, mission }
 * Layout (S3): a compact sticky header (status, name, Récit | Dossier, actions) and the 8 steps as tabs (keys 1 to 8 by
 * e.code, AZERTY-safe, through GLCommands/GLKeys). ONE step is shown at a time: its answer sentence and its key figure
 * first, then its visual (image, scene of lot E3 or the mission Player, mounted when first needed), then the details
 * folded (.gl-fold of the shell, closed by default), then « Étape suivante ». Mission-wide details (Ce qu’on ne sait pas,
 * Coût, Pour chaque public, Questions, Risques, Sources, Historique) are folded under the step. Dossier: the same tabs
 * filter a compact table (filter, marks, sort, copy, CSV ; « Toutes les étapes » shows every row).
 * Nothing computed is stored: rows are computed by the engines when the sheet opens (GLMissionDossier).
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const url = p => (root.GLShell && root.GLShell.url ? root.GLShell.url(p) : p);
  const D = () => root.GLMissionDossier, S = () => root.GLMissionSteps;
  const STEPS = ['need', 'users', 'requirements', 'architecture', 'orbitGround', 'budgets', 'operations', 'impact'];
  const LABELS = ['Besoin', 'Usagers', 'Exigences', 'Architecture', 'Orbite et sol', 'Budgets', 'Opérations', 'Impact'];
  const STATUS = { ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé', imagined: 'Projet imaginé' };
  const MARKS = ['S', 'C', 'H', 'R', 'NP'];
  const pad = n => String(n).padStart(2, '0');
  const fr = d => (D() ? D().isoToFr(d) : d);
  const reduced = () => (root.GLMotion && root.GLMotion.reduced ? root.GLMotion.reduced() : false);

  function find(id) { const L = root.GL_MISSIONS && root.GL_MISSIONS.missions; return (L && L.find(m => m.id === id)) || null; }
  function src(id) {
    const R = root.GL_SOURCES; if (!R || !id) return null;
    if (typeof R.get === 'function') { try { return R.get(id); } catch (e) { /* unknown */ } }
    const map = R.sources || R; return map[id] || map[String(id).replace(/^s-/, '')] || null;
  }
  function defaultReading() {
    const d = root.GLProfile && root.GLProfile.get ? root.GLProfile.get('depth') : document.documentElement.dataset.depth;
    return d === 'ingenieur' ? 'dossier' : 'recit';
  }
  function toast(title, state) { if (root.GLToast) root.GLToast.show({ title, state: state || 'success' }); }
  /** A folded section of the shell (.gl-fold): closed by default, its state remembered per key on the device. */
  function fold(f, attrs) {
    if (!f) return '';
    return `<details class="gl-fold" data-fold="missions.sheet.${esc(f.key)}"${attrs || ''}><summary>${esc(f.title)}${f.meta != null ? ` <span class="gl-fold-meta">${esc(f.meta)}</span>` : ''}${f.hint ? ` <span class="gl-fold-hint">${esc(f.hint)}</span>` : ''}</summary><div class="gl-fold-body">${f.html}</div></details>`;
  }

  /* ---------------------------------------------------------- commands (one active sheet at a time) */
  let active = null, registered = false;
  function registerCommands() {
    if (registered || !root.GLCommands) return;
    registered = true;
    const C = root.GLCommands, when = () => !!(active && active.el.isConnected && !active.el.closest('[hidden]'));
    for (let i = 1; i <= 8; i++) C.register({ id: 'missions.step' + i, title: 'Fiche : étape ' + pad(i) + ', ' + LABELS[i - 1], group: 'Missions', keywords: 'fiche étape ' + LABELS[i - 1].toLowerCase(),
      shortcut: 'digit' + i, when, run: () => active && active.setStep(i, { focus: true, user: true }) });
    C.register({ id: 'missions.reading', title: 'Fiche : basculer Récit / Dossier', group: 'Missions', keywords: 'lecture récit dossier tableau', shortcut: 'd', when,
      run: () => active && active.setReading(active.reading === 'recit' ? 'dossier' : 'recit', { user: true }) });
    C.register({ id: 'missions.dossier-csv', title: 'Fiche : télécharger le Dossier en CSV', group: 'Données', keywords: 'csv export dossier tableur', when, run: () => active && active.downloadCsv() });
  }

  /* ---------------------------------------------------------- header: one compact line */
  function header(m, o, hl) {
    const atelier = m.status === 'imagined' || m.id === 'gaindesat-1a' || m.id === 'gaindesat-1b'
      ? `<a class="btn btn-sm btn-line ms-act" href="${esc(url('atelier.html?t=' + encodeURIComponent(m.id)))}" data-tip="${m.status === 'announced' ? 'Hypothèse, marquée H' : 'Gabarit de cette mission'}">${m.status === 'announced' ? 'Jouer une hypothèse dans l’Atelier' : 'Ouvrir dans l’Atelier'}</a>` : '';
    // GaindéSat-1A has its own page, the story of the 523 days (gaindesat-1a.html, lot D2)
    const story1A = m.id === 'gaindesat-1a' ? `<a class="btn btn-sm btn-line ms-act" href="${esc(url('gaindesat-1a.html'))}" data-story-1a data-tip="La page « GaindéSat-1A, 523 jours »">Voir les 523 jours</a>` : '';
    return `<header class="ms-top">
        <span class="status" data-status="${esc(m.status)}">${esc(m.label || STATUS[m.status])}</span>
        <h${hl} class="ms-name" title="${esc(m.subtitle || m.title)}">${esc(m.title)}</h${hl}>
        <span class="ms-spacer"></span>
        <div class="gl-seg ms-reading" role="group" aria-label="Lecture"><button type="button" data-reading="recit" data-tip="Lecture Récit : une étape à la fois" data-keys="d">Récit</button><button type="button" data-reading="dossier" data-tip="Lecture Dossier : le tableau des grandeurs" data-keys="d">Dossier</button></div>
        ${o.onCompare ? `<button type="button" class="btn btn-sm btn-line ms-act" data-compare>Comparer</button>` : ''}
        ${story1A}${atelier}
        <button type="button" class="gl-icon-btn" data-copy-link aria-label="Copier le lien de la fiche" data-tip="Copier le lien"><svg width="18" height="18" aria-hidden="true"><use href="#i-copy"/></svg></button>
        ${o.onClose ? `<button type="button" class="gl-icon-btn" data-close aria-label="Fermer la fiche" data-tip="Fermer" data-keys="escape"><svg width="18" height="18" aria-hidden="true"><use href="#i-close"/></svg></button>` : ''}
      </header>`;
  }
  function tabs(m) {
    return `<nav class="ms-steps" aria-label="Les 8 étapes de la mission"><ol>${STEPS.map((k, i) => `<li><a href="#ms-${esc(m.id)}-${k}" data-step="${i + 1}" data-tip="Étape ${pad(i + 1)} : ${LABELS[i]}" data-keys="${i + 1}"${k === 'impact' ? ' data-sand' : ''}><span class="ms-step-n">${i + 1}</span><span class="ms-step-l">${LABELS[i]}</span></a></li>`).join('')}</ol></nav>`;
  }
  /** « Historique » fold: the main courante (3 latest dated entries) and « Depuis ta dernière visite ». */
  function history(m) {
    const J = (root.GL_JOURNAL && root.GL_JOURNAL.entries || []).filter(e => (e.ids || []).includes(m.id)).map(e => ({ date: e.date, text: e.text, href: e.href, site: true }));
    const own = (m.log || []).map(e => ({ date: e.date, text: e.text, src: e.src }));
    const all = own.concat(J.filter(j => !own.some(o => o.date === j.date && o.text === j.text))).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const prev = root.GLProfile && root.GLProfile.get ? root.GLProfile.get('prevVisit') : null;
    const fresh = prev ? all.filter(e => e.date > prev) : [];
    const top = all.slice(0, 3);
    let since;
    if (!prev) since = 'Première visite enregistrée sur cet appareil : la main courante commence ici.';
    else if (!fresh.length) since = `Rien de nouveau depuis ta dernière visite, le ${fr(prev)}.`;
    else since = `${fresh.length === 1 ? 'Une entrée nouvelle' : fresh.length + ' entrées nouvelles'} depuis ta dernière visite, le ${fr(prev)}.`;
    const html = `${top.length ? `<ol class="ms-log-list">${top.map(e => `<li${prev && e.date > prev ? ' data-new="true"' : ''}><time datetime="${esc(e.date)}">${esc(fr(e.date))}</time><span>${esc(e.text)}${e.src ? ` <a class="ms-src" href="${esc(url('sources.html#s-' + e.src))}">source</a>` : ''}${prev && e.date > prev ? ' <span class="ms-new">nouveau</span>' : ''}</span></li>`).join('')}</ol>` : '<p class="ms-note">Aucune entrée.</p>'}
      <p class="ms-since" data-since>${esc(since)}</p>`;
    return { key: 'history', title: 'Historique', meta: fresh.length ? fresh.length + ' nouveau' + (fresh.length > 1 ? 'x' : '') : top.length || null, hint: 'main courante datée', html };
  }
  function about(m) {
    const line = m.statusLine || '';
    const bits = [
      m.subtitle ? `<p>${esc(m.subtitle)}</p>` : '',
      m.lead ? `<p>${esc(m.lead)}</p>` : '',
      line ? `<p class="ms-note">${esc(line)}</p>` : '',
      m.kind ? `<p class="ms-note">Sorte ${esc(m.kind)}${m.kindNote ? ' (' + esc(m.kindNote) + ')' : ''}</p>` : '',
      m.disclaimer ? `<p class="ms-note">${esc(m.disclaimer)}</p>` : '',
    ].join('');
    return { key: 'about', title: 'À propos de cette fiche', hint: line ? line.replace(/^[^·]*·\s*/, '') : '', html: bits };
  }
  function footer(m) {
    const checked = m.checked || (root.GL_MISSIONS && root.GL_MISSIONS.checked);
    const pub = m.group === 'agency' ? 'Information publique seulement. ' : '';
    return `<p class="ms-foot"><span class="ms-checked">Vérifié le <time datetime="${esc(checked)}">${esc(fr(checked))}</time></span> · <span class="ms-indep">${pub}Projet indépendant, sans lien officiel avec l’ASES ni SENSAT. <a href="${esc(url('a-propos.html'))}">À propos</a></span></p>`;
  }

  /* ---------------------------------------------------------- Dossier */
  function dossierShell(m) {
    return `<div class="ms-dossier-tools" role="toolbar" aria-label="Outils du Dossier">
        <label class="ms-filter"><span class="ms-vh">Filtrer les lignes</span><input class="gl-input" type="search" placeholder="Filtrer : altitude, Bakel, énergie…" data-d-filter></label>
        <button type="button" class="btn btn-sm btn-line" aria-pressed="false" data-d-all data-tip="Afficher les lignes de toutes les étapes">Toutes les étapes</button>
        <div class="gl-seg" role="group" aria-label="Marques">${MARKS.map(k => `<button type="button" aria-pressed="true" data-d-mark="${k}" data-tip="${esc(D().MARK_NAMES[k])}">${k}</button>`).join('')}</div>
        <span class="ms-spacer"></span><span class="ms-count" data-d-count aria-live="polite"></span>
        <button type="button" class="btn btn-sm btn-line" data-d-copy>Copier</button>
        <button type="button" class="btn btn-sm" data-d-csv data-tip="Toutes les lignes, filtre et marques appliqués">CSV</button>
      </div>
      <div class="ms-table-wrap ms-dtable-wrap"><table class="ms-dtable"><caption class="ms-vh">Dossier de ${esc(m.title)} : une ligne par grandeur</caption>
        <thead><tr>${[['label', 'Grandeur'], ['value', 'Valeur'], ['mark', 'Marque'], ['method', 'Méthode'], ['src', 'Source'], ['checked', 'Vérifié le']].map(([k, t]) => `<th scope="col" aria-sort="none"><button type="button" data-d-sort="${k}">${t}</button></th>`).join('')}</tr></thead>
        <tbody data-d-body></tbody></table></div>
      <p class="ms-note ms-d-empty" data-d-empty hidden>Aucune ligne ne correspond. <button type="button" class="link" data-d-reset>Tout afficher</button></p>
      ${fold({ key: 'dossier-method', title: 'Méthode et marques', html: `${m.steps.orbitGround && m.steps.orbitGround.method ? `<p class="ms-method">Revisite : ${esc(m.steps.orbitGround.method)}</p>` : ''}<p class="ms-method">S sourcé, C calculé par un moteur testé au chargement de la page, H hypothèse de ce projet, R reconstitution à partir d’informations publiques, NP non publié (jamais remplacé par un nombre).</p>` })}`;
  }
  function dossierRow(r) {
    const M = S().mark;
    const val = r.mark === 'NP' ? '<span class="ms-np">non publié</span>' : typeof r.value === 'number' || r.mark === 'C' ? M(r) : esc(r.display);
    const s = r.src ? src(r.src) : null;
    const note = [r.minEl != null ? 'élévation minimale ' + r.minEl + '°' : '', r.note && r.mark !== 'H' ? r.note : ''].filter(Boolean).join(' ; ');
    return `<tr data-mark="${esc(r.mark)}"><th scope="row">${esc(r.label)}${note ? `<span class="ms-note ms-clip" title="${esc(note)}">${esc(note)}</span>` : ''}</th>
      <td class="ms-num" data-label="Valeur">${val}</td><td data-label="Marque"><span class="ms-mk" data-mk="${esc(r.mark)}" title="${esc(D().MARK_NAMES[r.mark] || r.mark)}">${esc(r.mark)}</span></td>
      <td data-label="Méthode">${r.method ? `<code class="ms-code ms-clip" title="${esc(r.method + (r.test ? ' · test ' + r.test.replace(/^tests\/unit\//, '') : ''))}">${esc(r.method)}</code>` : ''}</td>
      <td data-label="Source">${r.src ? `<a class="ms-src" href="${esc(url('sources.html#s-' + r.src))}">${esc(s ? s.publisher || s.label : r.src)}</a>` : r.mark === 'C' ? 'calcul' : ''}</td>
      <td data-label="Vérifié le" class="ms-num"><time datetime="${esc(r.checked)}">${esc(fr(r.checked))}</time></td></tr>`;
  }

  /* ---------------------------------------------------------- mount */
  function mount(host, missionId, options) {
    const o = Object.assign({ headingLevel: 2 }, options || {});
    const m = typeof missionId === 'object' ? missionId : find(missionId);
    const el = document.createElement('article');
    el.className = 'ms-sheet';
    host.appendChild(el);
    if (!m) {
      el.innerHTML = `<div class="gl-empty ms-empty"><p>Aucune mission ne s’appelle « ${esc(missionId)} ».</p><a class="btn btn-sm btn-line" href="${esc(url('missions.html'))}">Voir toutes les missions</a></div>`;
      return { el, mission: null, setStep() {}, setReading() {}, destroy() { el.remove(); } };
    }
    registerCommands();
    const hl = Math.min(6, Math.max(1, o.headingLevel | 0 || 2));
    el.dataset.mission = m.id; el.dataset.status = m.status; el.setAttribute('aria-label', 'Fiche de mission : ' + m.title);
    el.innerHTML = `<div class="ms-scroll" data-scroll>${header(m, o, hl)}${tabs(m)}
      <div class="ms-main"><div class="ms-recit" data-recit></div><div class="ms-dossier" data-dossier hidden></div>
      <p class="ms-loading" data-loading>Calcul des valeurs par les moteurs…</p>
      <section class="ms-more" data-more aria-label="Sur toute la mission"></section>${footer(m)}</div>
      <div class="ms-park" data-park hidden><div class="ms-player" data-player-host></div></div></div>`;
    const $ = s => el.querySelector(s), $$ = s => Array.from(el.querySelectorAll(s));
    const scroller = $('[data-scroll]'), top = $('.ms-top'), nav = $('.ms-steps');
    const state = { step: Math.min(8, Math.max(1, +o.step || 1)), reading: o.reading === 'dossier' || o.reading === 'recit' ? o.reading : defaultReading() };
    let rows = [], idx = {}, cons = [], scenario = null, player = null, playerTried = false, disposed = false, ready = false;
    const scenes = new Map();
    const dstate = { q: '', all: false, marks: new Set(MARKS), sort: null, dir: 1 };
    const offs = [];
    const on = (t, ev, fn) => { t.addEventListener(ev, fn); offs.push(() => t.removeEventListener(ev, fn)); };

    /* ---- sizes: the tabs stick under the header ; the visual fits the height left (one scroll, nothing cut) */
    function measure() {
      const th = top.offsetHeight, sticky = getComputedStyle(top).position === 'sticky';
      el.style.setProperty('--ms-top-h', (sticky ? th : 0) + 'px');
      el.style.setProperty('--ms-tabs-h', nav.offsetHeight + 'px');
      el.style.setProperty('--ms-avail', Math.max(240, scroller.clientHeight - (sticky ? th : 0) - nav.offsetHeight) + 'px');
    }
    let ro = null;
    if (root.ResizeObserver) { ro = new ResizeObserver(measure); ro.observe(scroller); ro.observe(top); }
    measure();

    /* ---- the Player: mounted the first time a step shows it, then moved between steps (one WebGL view) */
    const playerHost = $('[data-player-host]');
    function mountPlayer() {
      if (playerTried) return; playerTried = true;
      const ph = playerHost;
      if (m.infrastructure) { ph.innerHTML = `<div class="ms-noplay" data-surface="night"><p class="status" data-status="real">Réel</p><p>Infrastructure au sol : il n’y a pas d’orbite à rejouer.</p>${m.player && m.player.note ? `<p class="ms-note">${esc(m.player.note)}</p>` : ''}</div>`; return; }
      if (m.status === 'announced' && m.id !== 'gaindesat-1b') { ph.innerHTML = `<div class="ms-noplay" data-surface="night"><p class="status" data-status="announced">Annoncé</p><p>Orbite non publiée : rien n’est dessiné ni rejoué.</p></div>`; return; }
      if (!root.GLPlayer || !root.GLTelemetry || !root.GLReplayClock) { ph.innerHTML = `<div class="ms-noplay" data-surface="night"><p>Le Lecteur de mission n’est pas chargé sur cette page.</p></div>`; return; }
      ph.classList.add('is-live');
      try { player = root.GLPlayer.mount(ph, { density: 'full', mission: m, autoplay: !reduced() }); }
      catch (e) { ph.classList.remove('is-live'); ph.innerHTML = `<div class="ms-noplay" data-surface="night"><p>Le Lecteur n’a pas pu démarrer.</p></div>`; setTimeout(() => { throw e; }); }
    }

    /* ---- compute and render */
    function ctx() { return { m, rows, idx, checks: D().requirementChecks(m, scenario), cons, scenario, url, src }; }
    function stepHTML(c, k, i) {
      const p = S().parts(c, k) || { lede: '', rest: '', inline: '', media: null, folds: [], key: null };
      const n = i + 1, title = (m.steps[k] && m.steps[k].title) || LABELS[i];
      const media = p.media ? `<div class="ms-smedia" data-media="${esc(p.media.kind)}">${p.media.kind === 'player' ? '<div class="ms-player-slot" data-player-slot></div>' : p.media.html}</div>` : '';
      const prev = n > 1 ? `<button type="button" class="btn btn-sm btn-ghost ms-prev" data-step-go="${n - 1}"><span aria-hidden="true">←</span> ${pad(n - 1)} ${LABELS[n - 2]}</button>` : '<span></span>';
      const next = n < 8 ? `<button type="button" class="btn btn-sm ms-next" data-step-go="${n + 1}">Étape suivante : ${pad(n + 1)} ${LABELS[n]} <span aria-hidden="true">→</span></button>` : '';
      return `<section class="ms-step${k === 'impact' ? ' is-sand' : ''}" id="ms-${esc(m.id)}-${k}" data-step-section="${n}" aria-labelledby="ms-${esc(m.id)}-${k}-t" tabindex="-1"${n === state.step ? '' : ' hidden'}>
        <div class="ms-sgrid${media ? ' has-media' : ''}">
          <div class="ms-shead">
            <h${hl + 1} class="ms-step-title" id="ms-${esc(m.id)}-${k}-t"><span class="ms-step-n">${pad(n)}</span> ${esc(title)}</h${hl + 1}>
            ${p.lede ? `<p class="ms-lede">${p.lede}</p>` : ''}
            ${p.key ? `<p class="ms-kfig"><span class="ms-kfig-v">${p.key.html}</span><span class="ms-kfig-l">${esc(p.key.label)}</span></p>` : ''}
          </div>
          ${media}
          <div class="ms-step-body">${p.rest}${p.inline}
            ${p.folds.length ? `<div class="ms-folds">${p.folds.map(f => fold(f)).join('')}</div>` : ''}
            <nav class="ms-stepnav" aria-label="Étapes">${prev}${next}</nav>
          </div>
        </div></section>`;
    }
    function renderRecit() {
      const c = ctx();
      $('[data-recit]').innerHTML = STEPS.map((k, i) => stepHTML(c, k, i)).join('');
    }
    function renderMore() {
      const list = S().extras(ctx()).concat([history(m), about(m)]);
      $('[data-more]').innerHTML = `<h${hl + 1} class="ms-more-t">Sur toute la mission</h${hl + 1}>` + list.map(f => fold(f, ` data-box="${esc(f.key)}"`)).join('');
    }
    /** What a shown step needs: its scene (mounted once, when first visible) or the Player (moved into its slot). */
    function showMedia(n) {
      const sec = $(`.ms-step[data-step-section="${n}"]`); if (!sec) return;
      const slot = sec.querySelector('[data-player-slot]');
      if (slot) { if (playerHost.parentNode !== slot) slot.appendChild(playerHost); mountPlayer(); }
      else if (playerHost.parentNode !== $('[data-park]')) $('[data-park]').appendChild(playerHost);
      sec.querySelectorAll('[data-scene]').forEach(h => {
        if (scenes.has(h)) return;
        const id = h.dataset.scene, MS = root.GLMissionScenes;
        if (MS && MS.has && MS.has(id)) { h.hidden = false; try { scenes.set(h, MS.mount(h, id, { mission: m, density: 'full' })); } catch (e) { h.hidden = true; scenes.set(h, null); setTimeout(() => { throw e; }); } }
        else { scenes.set(h, null); const box = h.closest('.ms-smedia'); if (box) box.hidden = true; }
      });
    }
    function updateChecks() {
      // only the requirement table and the chooser change: no full re-render (one thing moves at a time)
      const c = ctx();
      const t = $('[data-step-section="3"] .ms-req');
      if (t) { const w = t.closest('.ms-table-wrap'); const p = S().parts(c, 'requirements'); const tmp = document.createElement('div'); tmp.innerHTML = p.inline; if (tmp.firstElementChild) w.replaceWith(tmp.firstElementChild); }
      $$('[data-cons-key]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.consKey === scenario)));
      const f = c.checks.find(x => x.check === 'maxGapH');
      if (f) { const row = $(`[data-req="${f.id}"]`); if (row && root.GLMotion && root.GLMotion.animate) root.GLMotion.animate(row, [{ opacity: 0.4 }, { opacity: 1 }], { duration: 'd3' }); }
    }

    /* ---- Dossier: the tab filters the table to its step ; a text filter searches every step */
    const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    function filtered(useStep) {
      let L = rows.filter(r => dstate.marks.has(r.mark));
      if (dstate.q) { const q = norm(dstate.q).split(/\s+/).filter(Boolean);
        L = L.filter(r => { const t = norm([r.group, r.label, r.display, r.method, r.src, r.note].join(' ')); return q.every(w => t.includes(w)); }); }
      else if (useStep && !dstate.all) L = L.filter(r => r.step === STEPS[state.step - 1]);
      if (dstate.sort) {
        const k = dstate.sort, val = r => (k === 'value' ? (typeof r.value === 'number' ? r.value : -Infinity) : String(r[k] || '').toLowerCase());
        L = L.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dstate.dir; });
      }
      return L;
    }
    const dossierList = () => filtered(true);
    function renderDossier() {
      const box = $('[data-dossier]');
      if (!box.firstChild) { box.innerHTML = dossierShell(m); wireDossier(box); }
      const L = dossierList(), body = box.querySelector('[data-d-body]');
      const grouped = !dstate.sort && (dstate.all || dstate.q);
      let html = '', last = null;
      for (const r of L) {
        if (grouped && r.step !== last) { last = r.step; const i = STEPS.indexOf(r.step);
          html += `<tr class="ms-dgroup" id="ms-${esc(m.id)}-d-${esc(r.step)}" data-step-section="${i >= 0 ? i + 1 : ''}"><th colspan="6" scope="colgroup">${i >= 0 ? `<span class="ms-step-n">${pad(i + 1)}</span> ` : ''}${esc(r.group)}</th></tr>`; }
        html += dossierRow(r);
      }
      body.innerHTML = html;
      const scope = dstate.q ? 'toutes étapes' : dstate.all ? 'toutes étapes' : 'étape ' + pad(state.step);
      box.querySelector('[data-d-count]').textContent = L.length + (L.length > 1 ? ' lignes' : ' ligne') + ' · ' + scope + ' · ' + rows.length + ' en tout';
      box.querySelector('[data-d-empty]').hidden = L.length > 0;
      box.querySelector('[data-d-all]').setAttribute('aria-pressed', String(dstate.all));
      box.querySelectorAll('[data-d-sort]').forEach(b => b.parentNode.setAttribute('aria-sort', dstate.sort === b.dataset.dSort ? (dstate.dir > 0 ? 'ascending' : 'descending') : 'none'));
      el.dataset.dossierAll = String(dstate.all || !!dstate.q);
    }
    function wireDossier(box) {
      const f = box.querySelector('[data-d-filter]');
      on(f, 'input', () => { dstate.q = f.value.trim(); renderDossier(); });
      on(f, 'keydown', e => { if (e.key === 'Escape' && f.value) { f.value = ''; dstate.q = ''; renderDossier(); e.stopPropagation(); } });
      on(box.querySelector('[data-d-all]'), 'click', () => { dstate.all = !dstate.all; renderDossier(); });
      box.querySelectorAll('[data-d-mark]').forEach(b => on(b, 'click', () => {
        const k = b.dataset.dMark; if (dstate.marks.has(k)) dstate.marks.delete(k); else dstate.marks.add(k);
        b.setAttribute('aria-pressed', String(dstate.marks.has(k))); renderDossier(); }));
      box.querySelectorAll('[data-d-sort]').forEach(b => on(b, 'click', () => {
        const k = b.dataset.dSort;
        if (dstate.sort !== k) { dstate.sort = k; dstate.dir = 1; } else if (dstate.dir > 0) dstate.dir = -1; else dstate.sort = null;
        renderDossier(); }));
      on(box.querySelector('[data-d-reset]'), 'click', () => { dstate.q = ''; dstate.all = true; dstate.marks = new Set(MARKS); f.value = ''; box.querySelectorAll('[data-d-mark]').forEach(b => b.setAttribute('aria-pressed', 'true')); renderDossier(); });
      on(box.querySelector('[data-d-csv]'), 'click', () => api.downloadCsv());
      on(box.querySelector('[data-d-copy]'), 'click', () => {
        const L = dossierList(), t = ['Étape\tGrandeur\tValeur\tMarque\tMéthode\tSource\tVérifié le'].concat(L.map(r => [r.group, r.label, r.display, r.mark, r.method, r.src || '', r.checked].join('\t'))).join('\n');
        const done = () => toast(L.length + ' lignes copiées (texte tabulé, à coller dans un tableur)');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done)); else fallbackCopy(t, done);
      });
    }
    function fallbackCopy(t, done) { const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Copie impossible dans ce navigateur', 'error'); } ta.remove(); }

    /* ---- steps and readings */
    function markStep(n) {
      $$('.ms-steps a').forEach(a => {
        const cur = +a.dataset.step === n;
        if (cur) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
        // narrow tabs scroll sideways: keep the current step in view (no vertical scroll)
        if (cur && nav.scrollWidth > nav.clientWidth + 1) { const l = a.offsetLeft - 16; if (l < nav.scrollLeft || a.offsetLeft + a.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = Math.max(0, l); }
      });
      el.dataset.step = n;
    }
    function show(n, focus) {
      if (state.reading === 'recit') {
        $$('.ms-step').forEach(s => { s.hidden = +s.dataset.stepSection !== n; });
        showMedia(n);
        const t = $(`.ms-step[data-step-section="${n}"]`);
        if (focus && t) t.focus({ preventScroll: true });
      } else renderDossier();
      scroller.scrollTop = 0;
    }
    function setStep(n, opt) {
      opt = opt || {};
      n = Math.min(8, Math.max(1, Math.round(+n) || 1));
      const changed = n !== state.step; state.step = n; markStep(n);
      if (ready && (changed || opt.user)) show(n, opt.focus);
      if ((changed || opt.user) && typeof o.onStep === 'function') o.onStep(n);
    }
    function setReading(r, opt) {
      if (r !== 'recit' && r !== 'dossier') return;
      const changed = r !== state.reading; state.reading = r;
      el.dataset.reading = r;
      $$('[data-reading]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.reading === r)));
      if (ready) {
        $('[data-recit]').hidden = r !== 'recit'; $('[data-dossier]').hidden = r !== 'dossier';
        if (r === 'dossier' && playerHost.parentNode !== $('[data-park]')) $('[data-park]').appendChild(playerHost);
        show(state.step, false);
      }
      if (changed && typeof o.onReading === 'function') o.onReading(r);
      if (changed && opt && opt.user) toast(r === 'recit' ? 'Lecture Récit : une étape à la fois' : 'Lecture Dossier : ' + rows.length + ' lignes', 'info');
    }

    /* ---- events */
    $$('[data-reading]').forEach(b => on(b, 'click', () => setReading(b.dataset.reading, { user: true })));
    $$('.ms-steps a').forEach(a => on(a, 'click', e => { e.preventDefault(); setStep(+a.dataset.step, { focus: true, user: true }); }));
    on(el, 'click', e => {
      const c = e.target.closest('[data-cons-key]');
      if (c) { scenario = c.dataset.consKey; updateChecks(); return; }
      const g = e.target.closest('[data-step-go]');
      if (g) { setStep(+g.dataset.stepGo, { focus: true, user: true }); return; }
      if (e.target.closest('[data-close]')) { if (o.onClose) o.onClose(); return; }
      if (e.target.closest('[data-compare]')) { if (o.onCompare) o.onCompare(m.id); return; }
      if (e.target.closest('[data-copy-link]')) {
        const href = location.href.split('#')[0];
        const done = () => toast('Lien de la fiche copié');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(href).then(done, () => fallbackCopy(href, done)); else fallbackCopy(href, done);
      }
    });
    on(el, 'keydown', e => { if (e.key === 'Escape' && o.onClose && !e.defaultPrevented && !(root.GLMarks && document.querySelector('.gl-pop'))) { o.onClose(); } });
    on(el, 'focusin', () => { active = api; });
    on(el, 'pointerdown', () => { active = api; });

    const api = {
      el, mission: m,
      get reading() { return state.reading; }, get step() { return state.step; },
      setStep, setReading,
      rows: () => rows.slice(),
      /** Opens a mission-wide fold (sources, questions…) and brings it into view. */
      reveal(key) {
        const d = $(`[data-more] [data-box="${CSS.escape(key)}"]`); if (!d) return false;
        d.open = true; d.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' });
        const s = d.querySelector('summary'); if (s) s.focus({ preventScroll: true });
        return true;
      },
      downloadCsv() {
        const L = filtered(false);
        const text = '﻿' + D().csv(L.length ? L : rows);
        const name = 'senspacelab-' + m.id + '-dossier.csv';
        try {
          const blob = new Blob([text], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        } catch (e) { const a = document.createElement('a'); a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(text); a.download = name; a.click(); }
        toast('Dossier de ' + m.title + ' téléchargé (' + name + ')');
      },
      destroy() {
        disposed = true; if (ro) ro.disconnect(); offs.forEach(f => f());
        scenes.forEach(s => { try { if (s) s.destroy(); } catch (e) { /* ignore */ } });
        if (player && player.dispose) player.dispose();
        if (active === api) active = null;
        el.remove();
      },
    };
    active = api;
    setReading(state.reading); markStep(state.step);

    // first paint: header and tabs; then the engines (FLEUVE: about half a second of computation)
    const start = () => {
      if (disposed) return;
      try {
        rows = D().rows(m); idx = D().index(rows); cons = D().constellations(m).filter(c => c.computable);
        const ret = cons.find(c => c.retained) || cons[cons.length - 1]; scenario = ret ? ret.key : null;
        renderRecit(); renderMore();
      } catch (e) { $('[data-recit]').innerHTML = `<p class="gl-empty">Le calcul de cette fiche a échoué : ${esc(e.message)}</p>`; setTimeout(() => { throw e; }); }
      $('[data-loading]').remove();
      ready = true; el.dataset.ready = 'true';
      setReading(state.reading, { initial: true });
      measure();
      if (o.onReady) o.onReady(api);
    };
    if (root.requestAnimationFrame) requestAnimationFrame(() => setTimeout(start, 0)); else setTimeout(start, 0);
    return api;
  }

  root.GLMissionSheet = { mount, find, STEPS, LABELS };
})(typeof self !== 'undefined' ? self : this);
