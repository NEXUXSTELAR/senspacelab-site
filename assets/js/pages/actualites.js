/* SenSpaceLab v7 — Actualités (actualites.html), lot I. Plan §5.6, contrats §6.3 (anchors #veille #calendrier #journal #defis)
 * and §9.3 to §9.5 (GL_VEILLE, GL_AGENDA, GL_JOURNAL, written by lot C). Raycast: list on the left, detail on the right.
 * Neutral wording (plan, rules of honesty): no date is crossed out, nothing is judged; « date annoncée la plus récente : … ;
 * aucun lancement constaté au <date> ». Every veille row shows « vérifié le ». Nothing is live: everything is dated.
 * Keys: 1 to 4 views (physical keys) · J K or arrows move · Entrée opens the detail · / or Ctrl K palette.
 */
(function () {
  'use strict';
  const app = document.querySelector('[data-app="actualites"]');
  if (!app) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ICON = (n, s = 16) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const VIEWS = ['veille', 'calendrier', 'journal', 'defis'];
  const TITLES = { veille: 'Annoncé / Réel', calendrier: 'Calendrier', journal: 'Journal du site', defis: 'Question et défi' };
  const DAY = 864e5;
  const buildISO = (document.querySelector('meta[name="gl-build-date"]') || {}).content || new Date().toISOString().slice(0, 10);


  /* ------------------------------------------------------------------ dates: 'AAAA', 'AAAA-MM', 'AAAA-MM-JJ' or '?' — never invented */
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MONTHS_S = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  function fdate(s, short) {
    if (s == null || s === '' || s === '?') return '?';
    const m = String(s).match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/);
    if (!m) return esc(s);
    const [, y, mo, d] = m, M = short ? MONTHS_S : MONTHS;
    if (d) return `${Number(d) === 1 ? '1er' : Number(d)} ${M[Number(mo) - 1]} ${y}`;
    if (mo) return `${M[Number(mo) - 1]} ${y}`;
    return y;
  }
  const dmy = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : fdate(s); };
  const toDay = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/); return m ? Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1) : null; };
  const todayUTC = (() => { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); })();
  const stale = v => { const t = toDay(v), b = toDay(buildISO); return t != null && b != null && b - t > 90 * DAY; };

  /* yearly: true (contract §9.5, lot C) = same dates every year: a past occurrence moves to the next year */
  function rollYearly(e) {
    if (!e.yearly || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return e;
    const shift = (d, n) => d ? String(Number(d.slice(0, 4)) + n) + d.slice(4) : d;
    let n = 0;
    while (toDay(shift(e.end || e.date, n)) < todayUTC && n < 200) n++;
    return n ? Object.assign({}, e, { date: shift(e.date, n), end: shift(e.end, n) }) : e;
  }

  /* ------------------------------------------------------------------ sources (GL_SOURCES, lot C) */
  const src = id => (window.GLMarks && GLMarks.sourceOf(id)) || null;
  function srcName(id) {
    if (!id) return 'source non indiquée';
    const s = src(id);
    return esc(s ? (s.publisher || s.label || id) : id);
  }
  function srcLink(id, withDate) {
    if (!id) return '<span class="ac-muted">source non indiquée</span>';
    const s = src(id);
    const label = s ? (s.publisher ? `${s.publisher}` : s.label || id) : id;
    return `<a class="ac-src" href="sources.html#s-${esc(id)}">${esc(label)}${withDate && s && s.date ? `, ${fdate(s.date, true)}` : ''}</a>`;
  }
  function srcBlock(id) {
    if (!id) return '';
    const s = src(id);
    if (!s) return `<li><a href="sources.html#s-${esc(id)}">${esc(id)}</a></li>`;
    return `<li><a href="sources.html#s-${esc(id)}">${esc(s.label || id)}</a><span>${esc(s.publisher || '')}${s.date ? (s.publisher ? ', ' : '') + fdate(s.date) : ''}${s.opened ? ` · consultée le ${dmy(s.opened)}` : ''}</span>${s.url ? `<a class="ac-ext" href="${esc(s.url)}" rel="noopener" target="_blank">${ICON('external', 14)}<span>Ouvrir l’original</span></a>` : ''}</li>`;
  }

  const V = (window.GL_VEILLE && Array.isArray(GL_VEILLE.items)) ? GL_VEILLE.items.filter(x => x && x.id) : [];
  const A = (window.GL_AGENDA && Array.isArray(GL_AGENDA.events)) ? GL_AGENDA.events.filter(x => x && x.date).map(rollYearly) : [];
  const J = (window.GL_JOURNAL && Array.isArray(GL_JOURNAL.entries)) ? GL_JOURNAL.entries.filter(x => x && x.date) : [];

  /* ------------------------------------------------------------------ veille (Annoncé / Réel) */
  const KIND_V = { satellite: 'Satellite', infrastructure: 'Infrastructure', programme: 'Programme', accord: 'Accord', formation: 'Formation' };
  const STATUS_LABEL = { announced: 'Annoncé', real: 'Réel', ended: 'Mission terminée' };
  const STATUS_ORDER = { announced: 0, real: 1, ended: 2 };
  const statusTag = it => `<span class="status" data-status="${esc(it.status)}">${esc(it.label || STATUS_LABEL[it.status] || it.status)}</span>`;
  function noRealYet(it) {
    const at = it.verified ? ` au ${dmy(it.verified)}` : '';
    if (it.kind === 'satellite') return `Aucun lancement constaté${at}`;
    if (it.kind === 'infrastructure') return `Aucune mise en service constatée${at}`;
    return `Aucune réalisation constatée${at}`;
  }
  const realText = it => (it.real && it.real.date ? `${fdate(it.real.date, true)}` : noRealYet(it));
  const vText = it => [it.subject, KIND_V[it.kind], it.label, it.note, it.mission, it.id].join(' ');

  /* ------------------------------------------------------------------ agenda */
  const KIND_A = { ciel: 'Ciel', lancement: 'Lancement', ecole: 'École', evenement: 'Événement' };
  const evStart = e => toDay(e.date);
  const evEnd = e => toDay(e.end || e.date);
  function evWhen(e) {
    const a = String(e.date), b = e.end ? String(e.end) : null;
    let s;
    if (b && a.slice(0, 7) === b.slice(0, 7) && a.length === 10 && b.length === 10) s = `du ${Number(a.slice(8))} au ${fdate(b)}`;
    else if (b) s = `du ${fdate(a)} au ${fdate(b)}`;
    else s = fdate(a);
    if (e.time) s += `, ${e.time.replace(':', ' h ')} ${e.tz || 'GMT'}`;
    return s;
  }
  function inDays(e) {
    const s = evStart(e), en = evEnd(e); if (s == null) return '';
    if (String(e.date).length < 10) return '';
    if (todayUTC >= s && todayUTC <= en) return 'en cours';
    const n = Math.round((s - todayUTC) / DAY);
    if (n === 0) return 'aujourd’hui';
    if (n === 1) return 'demain';
    if (n > 1) return `dans ${n} jours`;
    return '';
  }
  const upcoming = A.filter(e => (evEnd(e) || 0) >= todayUTC).sort((a, b) => evStart(a) - evStart(b));
  const past = A.filter(e => (evEnd(e) || 0) < todayUTC).sort((a, b) => evStart(b) - evStart(a));
  function ics(e) {
    const p = String(e.date).match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!p) return null;
    const pad = n => String(n).padStart(2, '0');
    const d0 = p[1] + p[2] + p[3];
    let dt;
    if (e.time) { const [h, m] = e.time.split(':'); dt = `DTSTART:${d0}T${pad(h)}${pad(m)}00Z`; }
    else { const endD = new Date((evEnd(e) || evStart(e)) + DAY); dt = `DTSTART;VALUE=DATE:${d0}\r\nDTEND;VALUE=DATE:${endD.getUTCFullYear()}${pad(endD.getUTCMonth() + 1)}${pad(endD.getUTCDate())}`; }
    const s = src(e.src);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SenSpaceLab//Actualites//FR', 'BEGIN:VEVENT', `UID:${e.id}@senspacelab`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`, dt,
      `SUMMARY:${String(e.title).replace(/[,;]/g, '\\$&')}`, e.place ? `LOCATION:${String(e.place).replace(/[,;]/g, '\\$&')}` : '', `DESCRIPTION:Source : ${(s && (s.label || s.publisher)) || e.src || ''}. Vérifié le ${e.verified || '?'}.`.replace(/[,;]/g, '\\$&'), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
  }

  /* ------------------------------------------------------------------ journal: « Depuis ta dernière visite » */
  const KIND_J = { mission: 'Mission', source: 'Source', lecon: 'Leçon', outil: 'Outil', correction: 'Correction', donnees: 'Données' };
  const prevVisit = window.GLProfile ? GLProfile.get('prevVisit') : null;
  const isNew = e => !!prevVisit && String(e.date) > prevVisit;
  const fresh = J.filter(isNew);

  /* ------------------------------------------------------------------ question of the month, design challenge of the quarter.
   * Every number comes from a tested engine (GLPhysics, tests/unit/physics.test.js) and carries the mark C. */
  const P = window.GLPhysics;
  const fr = (x, d) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const QUESTIONS = [{
    month: '2026-12', id: 'q-2026-12',
    q: 'Un satellite en orbite basse, à 500 km d’altitude : combien de fois fait-il le tour de la Terre en une journée ?',
    options: ['Une fois, comme la Terre sur elle-même', 'Environ 5 fois', 'Environ 15 fois'], ok: 2,
    answer() {
      if (!P) return '<p>La réponse se calcule avec le moteur de physique, qui n’est pas chargé.</p>';
      const T = P.period(500) / 60, n = P.revsPerDay(500);
      const mk = (t, o) => (window.GLMarks ? GLMarks.html(t, Object.assign({ mark: 'C', test: 'tests/unit/physics.test.js', domain: 'orbite circulaire, Terre sphérique, sans frottement' }, o)) : esc(t));
      return `<p>Un tour dure ${mk(fr(T, 1) + ' min', { fn: 'GLPhysics.period', args: [500] })} : en un jour, cela fait ${mk(fr(n, 1) + ' tours', { fn: 'GLPhysics.revsPerDay', args: [500] })}. Plus le satellite est bas, plus il va vite et plus le tour est court.</p>
        <p>GaindéSat-1A volait en orbite basse : il passait au-dessus du Sénégal plusieurs fois par jour, pas en permanence.</p>`;
    },
    links: [['Essayer dans la simulation Kepler', 'sims/kepler.html'], ['Les cours', 'cours.html']],
  }];
  const CHALLENGES = [{
    id: 'd-2026-t4', from: '2026-12', to: '2027-02', title: 'FLEUVE avec deux CubeSats au lieu de quatre',
    brief: 'La mission imaginée FLEUVE relaie les mesures des stations hydrométriques du fleuve Sénégal. Sa fiche montre qu’un seul satellite laisse un trou la nuit. Le défi : garder le relais avec deux CubeSats au lieu de quatre.',
    asks: ['Quels plans d’orbite et quelles heures de passage choisir ?', 'Quel écart maximal entre deux passages au-dessus de la station la plus à l’est, et quel écart moyen ?', 'Qu’est-ce qu’on perd, et pour quels usages c’est encore acceptable ?'],
    rules: 'Hypothèses écrites, calculs refaits dans l’Atelier (les valeurs y portent leur marque C). La solution de référence sera publiée ici à la fin du trimestre, avec ses hypothèses et la fonction qui la calcule.',
    links: [['Lire la fiche FLEUVE', 'missions.html?m=fleuve'], ['Ouvrir le gabarit dans l’Atelier', 'atelier.html?t=fleuve']],
  }];
  const ym = new Date().toISOString().slice(0, 7);
  const question = QUESTIONS.filter(q => q.month <= ym).pop() || QUESTIONS[0];
  const challenge = CHALLENGES.filter(c => c.from <= ym).pop() || CHALLENGES[0];

  /* ------------------------------------------------------------------ state */
  const state = { view: 'veille', filter: '', facet: { veille: 'all', calendrier: 'upcoming', journal: 'all' }, sel: { veille: null, calendrier: null, journal: null, defis: null } };
  let bet = null;

  /* ------------------------------------------------------------------ lists */
  const empty = (t, more) => `<div class="gl-empty ac-empty"><h3>${t}</h3>${more ? `<p>${more}</p>` : ''}</div>`;
  const match = text => !state.filter || norm(text).includes(norm(state.filter));
  const row = (view, id, inner, cls = '') => `<li><button class="ac-row ${cls}" type="button" data-row="${esc(id)}" data-row-view="${view}" aria-pressed="${state.sel[view] === id}">${inner}</button></li>`;

  function listVeille() {
    const f = state.facet.veille;
    const items = V.filter(it => (f === 'all' || it.kind === f) && match(vText(it)))
      .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || String(a.subject).localeCompare(String(b.subject), 'fr'));
    if (!V.length) return empty('La veille n’est pas encore chargée.', 'Le fichier des annonces (<code>data/veille.js</code>) n’est pas présent dans cette copie du site.');
    if (!items.length) return empty('Aucune ligne ne correspond.', 'Effacez le filtre pour tout revoir.');
    const groups = {};
    items.forEach(it => (groups[it.status] = groups[it.status] || []).push(it));
    return Object.keys(groups).sort((a, b) => (STATUS_ORDER[a] ?? 9) - (STATUS_ORDER[b] ?? 9)).map(st => `<div class="ac-group"><h3 class="ac-group-t">${esc(STATUS_LABEL[st] || st)} <span>${groups[st].length}</span></h3><ul class="ac-list">${groups[st].map(it => row('veille', it.id, `
      <span class="ac-c-obj"><b>${esc(it.subject)}</b><small>${esc(KIND_V[it.kind] || it.kind || '')}${it.expected && it.status === 'announced' ? ` · date annoncée la plus récente : ${fdate(it.expected, true)}` : ''}</small></span>
      <span class="ac-c-st">${statusTag(it)}</span>
      <span class="ac-c-ann"><span class="data">${it.announced ? fdate(it.announced.date, true) : '?'}</span><small>${it.announced ? srcName(it.announced.src) : ''}</small></span>
      <span class="ac-c-real">${it.real && it.real.date ? `<span class="data">${fdate(it.real.date, true)}</span><small>${srcName(it.real.src)}</small>` : `<small class="ac-none">${noRealYet(it)}</small>`}</span>
      <span class="ac-c-ver"><span class="data">${it.verified ? dmy(it.verified) : '?'}</span>${stale(it.verified) ? '<small class="ac-stale">à revérifier</small>' : ''}</span>`, 'ac-row-v')).join('')}</ul></div>`).join('');
  }
  function evRow(e) {
    const s = String(e.date), d = s.length === 10 ? Number(s.slice(8)) : '';
    const m = s.length >= 7 ? MONTHS_S[Number(s.slice(5, 7)) - 1] : '';
    const soon = inDays(e);
    return row('calendrier', e.id, `
      <span class="ac-date${d ? '' : ' is-month'}" aria-hidden="true"><b>${d || m}</b><span>${d ? m : s.slice(0, 4)}</span></span>
      <span class="ac-c-obj"><b>${esc(e.title)}</b><small>${evWhen(e)}${e.place ? ' · ' + esc(e.place) : ''}</small></span>
      <span class="ac-c-kind">${esc(KIND_A[e.kind] || e.kind || '')}</span>
      <span class="ac-c-ver">${soon ? `<span class="ac-soon">${soon}</span>` : ''}<small>vérifié le ${e.verified ? dmy(e.verified) : '?'}</small></span>`, 'ac-row-e');
  }
  function listAgenda() {
    if (!A.length) return empty('Le calendrier n’est pas encore chargé.', 'Le fichier des rendez-vous (<code>data/agenda.js</code>) n’est pas présent dans cette copie du site.');
    const f = state.facet.calendrier;
    const pick = (f === 'past' ? past : f === 'all' ? upcoming.concat(past) : upcoming).filter(e => match([e.title, e.place, KIND_A[e.kind]].join(' ')));
    if (!pick.length) return empty(f === 'upcoming' && !state.filter ? 'Aucun rendez-vous à venir n’est inscrit.' : 'Aucun rendez-vous ne correspond.');
    const byMonth = {};
    pick.forEach(e => { const k = String(e.date).slice(0, 7); (byMonth[k] = byMonth[k] || []).push(e); });
    return Object.keys(byMonth).map(k => `<div class="ac-group"><h3 class="ac-group-t">${fdate(k)}${(evEnd(byMonth[k][0]) || 0) < todayUTC ? ' <span>passé</span>' : ''}</h3><ul class="ac-list">${byMonth[k].map(evRow).join('')}</ul></div>`).join('');
  }
  function listJournal() {
    if (!J.length) return empty('Le journal n’est pas encore chargé.', 'Le fichier du journal (<code>data/journal.js</code>) n’est pas présent dans cette copie du site.');
    const f = state.facet.journal;
    const items = J.filter(e => (f === 'all' || (f === 'new' ? isNew(e) : e.kind === f)) && match([e.text, KIND_J[e.kind], (e.ids || []).join(' ')].join(' ')));
    if (!items.length) return empty('Aucune entrée ne correspond.');
    const byDay = {};
    items.forEach(e => (byDay[e.date] = byDay[e.date] || []).push(e));
    return Object.keys(byDay).sort().reverse().map(d => `<div class="ac-group"><h3 class="ac-group-t">${fdate(d)}${byDay[d].some(isNew) ? ' <span class="ac-new-t">depuis ta dernière visite</span>' : ''}</h3><ul class="ac-list">${byDay[d].map((e, i) => row('journal', e.date + ':' + J.indexOf(e), `
      <span class="ac-c-kind">${esc(KIND_J[e.kind] || e.kind || '')}</span>
      <span class="ac-c-obj"><span class="ac-jtext">${esc(e.text)}</span></span>
      <span class="ac-c-ver">${isNew(e) ? '<span class="ac-new" role="img" aria-label="nouveau"></span>' : ''}</span>`, 'ac-row-j')).join('')}</ul></div>`).join('');
  }
  function listDefis() {
    const q = question, c = challenge;
    const opts = q.options.map((o, i) => `<button type="button" class="ac-opt${bet != null ? (i === q.ok ? ' ok' : i === bet ? ' no' : '') : ''}" data-bet="${i}"${bet != null ? ' disabled' : ''}>${esc(o)}</button>`).join('');
    return `<article class="ac-q" data-question>
        <p class="ac-q-kicker">${ICON('idea')}Question de ${fdate(q.month)}</p>
        <h3 class="ac-q-q">${esc(q.q)}</h3>
        <p class="ac-q-hint">${bet == null ? 'Parie d’abord : rien n’est noté, rien n’est envoyé.' : bet === q.ok ? 'Ton pari était juste.' : 'Pas tout à fait : voici le calcul.'}</p>
        <div class="ac-opts">${opts}</div>
        <div class="ac-q-answer" data-answer ${bet == null ? 'hidden' : ''}>${bet == null ? '' : q.answer()}</div>
        <p class="ac-links">${bet == null ? '<button class="link-like" type="button" data-reveal>Voir la réponse sans parier</button>' : ''}${q.links.map(([t, h]) => `<a href="${h}">${esc(t)}</a>`).join('')}</p>
      </article>
      <article class="ac-d">
        <p class="ac-q-kicker">${ICON('atelier')}Défi du trimestre · ${fdate(c.from)} à ${fdate(c.to)}</p>
        <h3 class="ac-d-t">${esc(c.title)}</h3>
        <p>${esc(c.brief)}</p>
        <ol class="ac-asks">${c.asks.map(a => `<li>${esc(a)}</li>`).join('')}</ol>
        <p class="ac-rules">${esc(c.rules)}</p>
        <p class="ac-links">${c.links.map(([t, h], i) => `<a class="${i ? 'btn btn-line btn-sm' : 'btn btn-sm'}" href="${h}">${esc(t)}</a>`).join('')}</p>
      </article>`;
  }

  /* ------------------------------------------------------------------ detail (inspector) */
  function detailVeille(it) {
    const rows = [
      ['Statut', statusTag(it)],
      ['Nature', esc(KIND_V[it.kind] || it.kind || '?')],
      ['Annonce', it.announced ? `${fdate(it.announced.date)} · ${srcLink(it.announced.src, true)}` : '?'],
      ['Constaté', it.real && it.real.date ? `${fdate(it.real.date)} · ${srcLink(it.real.src, true)}` : noRealYet(it)],
      ['Fin de mission', it.real && it.real.end ? `${fdate(it.real.end)}${it.real.endSrc ? ' · ' + srcLink(it.real.endSrc, true) : ''}` : '—'],
      ['Date annoncée la plus récente', it.status === 'announced' ? fdate(it.expected) : '—'],
      ['Vérifié le', `${it.verified ? dmy(it.verified) : '?'}${stale(it.verified) ? ' <span class="ac-stale">plus de 90 jours : à revérifier</span>' : ''}`],
    ].filter(r => r[1] !== '—');
    const hist = Array.isArray(it.history) && it.history.length ? `<section class="gl-insp-section"><h3>Historique des annonces</h3><ol class="ac-hist">${it.history.map(h => `<li><span class="data">${fdate(h.date, true)}</span><span>${esc(h.text || '')}${h.src ? ' · ' + srcLink(h.src) : ''}</span></li>`).join('')}</ol></section>` : '';
    const ids = [it.announced && it.announced.src, it.real && it.real.src, it.real && it.real.endSrc].concat((it.history || []).map(h => h.src)).filter((x, i, a) => x && a.indexOf(x) === i);
    return `<section class="gl-insp-section"><p class="ac-insp-kicker">Annoncé / Réel</p><h2 class="ac-insp-t">${esc(it.subject)}</h2>
        <dl class="ac-dl">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>${it.note ? `<p class="ac-note">${esc(it.note)}</p>` : ''}
        ${it.mission ? `<p class="ac-insp-act"><a class="btn btn-sm" href="missions.html?m=${encodeURIComponent(it.mission)}">Ouvrir la fiche mission</a></p>` : ''}</section>
      ${hist}
      ${ids.length ? `<section class="gl-insp-section"><h3>Sources</h3><ul class="ac-srcs">${ids.map(srcBlock).join('')}</ul></section>` : ''}
      <section class="gl-insp-section"><p class="caption">SenSpaceLab documente et ne juge pas. Projet indépendant, sans lien officiel avec l’ASES ni le programme SENSAT.</p></section>`;
  }
  function detailEvent(e) {
    const soon = inDays(e);
    return `<section class="gl-insp-section"><p class="ac-insp-kicker">Calendrier · ${esc(KIND_A[e.kind] || e.kind || '')}</p><h2 class="ac-insp-t">${esc(e.title)}</h2>
        <dl class="ac-dl"><dt>Quand</dt><dd>${evWhen(e)}${soon ? ` <span class="ac-soon">${soon}</span>` : ''}</dd>${e.place ? `<dt>Où</dt><dd>${esc(e.place)}</dd>` : ''}<dt>Source</dt><dd>${srcLink(e.src, true)}</dd><dt>Vérifié le</dt><dd>${e.verified ? dmy(e.verified) : '?'}${stale(e.verified) ? ' <span class="ac-stale">à revérifier</span>' : ''}</dd>${e.yearly ? '<dt>Rythme</dt><dd>chaque année aux mêmes dates</dd>' : ''}</dl>${e.note ? `<p class="ac-note">${esc(e.note)}</p>` : ''}
        <p class="ac-insp-act">${ics(e) ? `<button class="btn btn-sm" type="button" data-ics="${esc(e.id)}">${ICON('news')}Ajouter à mon agenda (.ics)</button>` : ''}${e.href ? `<a class="btn btn-line btn-sm" href="${esc(e.href)}">Préparer</a>` : ''}</p></section>
      ${e.src ? `<section class="gl-insp-section"><h3>Source</h3><ul class="ac-srcs">${srcBlock(e.src)}</ul></section>` : ''}`;
  }
  function detailJournal(e) {
    return `<section class="gl-insp-section"><p class="ac-insp-kicker">Journal · ${esc(KIND_J[e.kind] || e.kind || '')}</p><h2 class="ac-insp-t ac-insp-t-sm">${esc(e.text)}</h2>
      <dl class="ac-dl"><dt>Date</dt><dd>${fdate(e.date)}${isNew(e) ? ' <span class="ac-soon">nouveau pour toi</span>' : ''}</dd></dl>
      ${e.href ? `<p class="ac-insp-act"><a class="btn btn-sm" href="${esc(e.href)}">Voir ce qui a changé</a></p>` : ''}</section>`;
  }
  function detailNone(view) {
    const t = { veille: ['Choisissez une ligne', 'Le détail donne l’annonce et sa source, ce qui est constaté, la date de vérification et l’historique.'], calendrier: ['Choisissez un rendez-vous', 'Le détail donne la source et permet d’ajouter le rendez-vous à votre agenda.'], journal: ['Choisissez une entrée', 'Chaque changement renvoie à la page concernée.'], defis: ['Comment ça marche', 'La question change chaque mois, le défi chaque trimestre. Les réponses sont calculées par les moteurs testés du site et portent la marque C : cliquez dessus pour voir la fonction et le test.'] }[view];
    return `<section class="gl-insp-section ac-insp-none"><h2 class="ac-insp-t ac-insp-t-sm">${t[0]}</h2><p>${t[1]}</p></section>`;
  }
  function renderDetail() {
    const v = state.view, id = state.sel[v];
    let html = '';
    if (v === 'veille') { const it = V.find(x => x.id === id); html = it ? detailVeille(it) : detailNone(v); }
    else if (v === 'calendrier') { const e = A.find(x => x.id === id); html = e ? detailEvent(e) : detailNone(v); }
    else if (v === 'journal') { const e = id ? J[Number(id.split(':')[1])] : null; html = e ? detailJournal(e) : detailNone(v); }
    else html = detailNone(v);
    const box = $('[data-detail]');
    box.innerHTML = html;
    if (window.GLMotion) GLMotion.animate(box, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 'd3', easing: 'enter' });
  }

  /* ------------------------------------------------------------------ rail: facets and next event, since-last-visit line */
  function facets() {
    const v = state.view, box = $('[data-facets]'), title = $('[data-facets-title]');
    let opts = [];
    if (v === 'veille') opts = [['all', 'Tout', V.length]].concat(Object.keys(KIND_V).map(k => [k, KIND_V[k] + 's', V.filter(x => x.kind === k).length]).filter(o => o[2]));
    if (v === 'calendrier') opts = [['upcoming', 'À venir', upcoming.length], ['past', 'Passés', past.length], ['all', 'Tout', A.length]];
    if (v === 'journal') opts = [['all', 'Tout', J.length]].concat(prevVisit ? [['new', 'Depuis ta dernière visite', fresh.length]] : []).concat(Object.keys(KIND_J).map(k => [k, KIND_J[k], J.filter(x => x.kind === k).length]).filter(o => o[2]));
    title.hidden = box.hidden = !opts.length;
    box.innerHTML = opts.map(([k, t, n]) => `<button class="gl-rail-item" type="button" data-facet="${k}" aria-pressed="${state.facet[v] === k}"><span class="ac-facet-t">${esc(t)}</span><span class="ac-n">${n}</span></button>`).join('');
  }
  function nextEvent() {
    const e = upcoming[0], box = $('[data-next-event]');
    box.innerHTML = e ? `<button class="ac-next-btn" type="button" data-go-event="${esc(e.id)}"><b>${esc(e.title)}</b><span>${evWhen(e)}</span>${inDays(e) ? `<span class="ac-soon">${inDays(e)}</span>` : ''}</button>` : '<p class="ac-muted">Aucun rendez-vous inscrit.</p>';
  }
  function since() {
    const el = $('[data-since]');
    if (!prevVisit || !J.length) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = fresh.length
      ? `<span class="ac-new" aria-hidden="true"></span><span>Depuis ta dernière visite (${dmy(prevVisit)}) : <b>${fresh.length} changement${fresh.length > 1 ? 's' : ''}</b>.</span><button type="button" data-show-new>Les voir</button>`
      : `<span>Depuis ta dernière visite (${dmy(prevVisit)}) : rien de nouveau dans le journal.</span>`;
  }
  function status() {
    if (!window.GLShell) return;
    const ver = V.map(x => x.verified).filter(Boolean).sort();
    const n = V.length;
    GLShell.status('main', `Contenu à jour au ${dmy(buildISO)} · ${n} annonce${n > 1 ? 's' : ''} suivie${n > 1 ? 's' : ''}${ver.length ? ` · vérifiées du ${dmy(ver[0])} au ${dmy(ver[ver.length - 1])}` : ''} · ${upcoming.length} rendez-vous à venir`);
  }

  /* ------------------------------------------------------------------ render, navigate */
  function renderList() {
    const v = state.view;
    const html = v === 'veille' ? listVeille() : v === 'calendrier' ? listAgenda() : v === 'journal' ? listJournal() : listDefis();
    $(`[data-list="${v}"]`).innerHTML = html;
    $('.ac-filter').hidden = v === 'defis';
  }
  function show(view, opts = {}) {
    if (!VIEWS.includes(view)) view = 'veille';
    const changed = view !== state.view;
    state.view = view;
    $$('[data-view]', app).forEach(s => { s.hidden = s.dataset.view !== view; });
    $$('[data-tab-view]', app).forEach(a => { if (a.dataset.tabView === view) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    renderList(); facets(); renderDetail();
    const sec = $(`[data-view="${view}"]`);
    if (changed && !opts.silent && window.GLMotion) GLMotion.animate(sec, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 'd3', easing: 'enter' });
    if (changed) $('.ac-canvas').scrollTop = 0;
    document.title = TITLES[view] + ' · Actualités · SenSpaceLab';
  }
  function select(view, id, opts = {}) {
    state.sel[view] = id;
    $$(`[data-row-view="${view}"]`, app).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.row === id)));
    renderDetail();
    if (window.GLInspector) {
      if (app.dataset.inspector === 'hidden') GLInspector.inspector('shown');
      if (opts.open && matchMedia('(max-width: 1023px)').matches) GLInspector.sheet('half');
    }
    if (history.replaceState) { const u = new URL(location.href); if (id && view !== 'journal') u.searchParams.set('i', id); else u.searchParams.delete('i'); history.replaceState(null, '', u.pathname + u.search + '#' + view); }
  }
  const go = view => { if (location.hash !== '#' + view) history.pushState(null, '', location.pathname + location.search.replace(/([?&])i=[^&]*&?/, '$1').replace(/[?&]$/, '') + '#' + view); show(view); };

  app.addEventListener('click', e => {
    const tab = e.target.closest('[data-tab-view]');
    if (tab) { e.preventDefault(); go(tab.dataset.tabView); return; }
    const r = e.target.closest('[data-row]');
    if (r && !e.target.closest('a')) { select(r.dataset.rowView, r.dataset.row, { open: true }); return; }
    const f = e.target.closest('[data-facet]');
    if (f) { state.facet[state.view] = f.dataset.facet; facets(); renderList(); return; }
    const ne = e.target.closest('[data-go-event]');
    if (ne) { state.facet.calendrier = 'upcoming'; go('calendrier'); select('calendrier', ne.dataset.goEvent, { open: true }); if (window.GLInspector && matchMedia('(max-width: 1023px)').matches) GLInspector.rail('closed'); return; }
    if (e.target.closest('[data-show-new]')) { state.facet.journal = 'new'; go('journal'); return; }
    const b = e.target.closest('[data-bet]');
    if (b && bet == null) { bet = Number(b.dataset.bet); renderList(); const a = $('[data-answer]'); if (a && window.GLMotion) GLMotion.animate(a, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 'd4', easing: 'enter' }); return; }
    if (e.target.closest('[data-reveal]')) { bet = -1; renderList(); return; }
    const ic = e.target.closest('[data-ics]');
    if (ic) {
      const ev = A.find(x => x.id === ic.dataset.ics), text = ev && ics(ev); if (!text) return;
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = `${ev.id}.ics`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (window.GLToast) GLToast.show({ title: 'Rendez-vous enregistré', body: a.download, state: 'success' });
    }
  });
  const filter = $('[data-filter]');
  filter.addEventListener('input', () => { state.filter = filter.value.trim(); renderList(); });
  filter.addEventListener('keydown', e => { if (e.key === 'Escape' && filter.value) { e.stopPropagation(); filter.value = ''; state.filter = ''; renderList(); } if (e.key === 'ArrowDown') { e.preventDefault(); move(1); } });

  /* ------------------------------------------------------------------ keyboard */
  function move(step) {
    const rows = $$(`[data-view="${state.view}"] [data-row]`, app);
    if (!rows.length) return;
    let i = rows.indexOf(document.activeElement);
    if (i < 0) i = rows.findIndex(r => r.getAttribute('aria-pressed') === 'true');
    const n = rows[i < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + step))];
    n.focus(); n.scrollIntoView({ block: 'nearest' });
    select(state.view, n.dataset.row);
  }
  app.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest('[data-row]')) { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); }
  });
  if (window.GLCommands) {
    VIEWS.forEach((v, i) => GLCommands.register({ id: 'actualites.view.' + v, title: 'Actualités : ' + TITLES[v], group: 'Aller à', shortcut: String(i + 1), keywords: 'actualités veille annoncé réel calendrier journal question défi', run: () => go(v) }));
    GLCommands.register({ id: 'actualites.next', title: 'Ligne suivante', group: 'Actions', shortcut: 'j', run: () => move(1) });
    GLCommands.register({ id: 'actualites.prev', title: 'Ligne précédente', group: 'Actions', shortcut: 'k', run: () => move(-1) });
    if (GLCommands.addProvider) GLCommands.addProvider(q => {
      const n = norm(q); if (n.length < 2) return [];
      return V.filter(it => norm(vText(it)).includes(n)).slice(0, 4).map(it => ({ group: 'Données', title: `${it.subject} · ${it.label || STATUS_LABEL[it.status] || ''}`, note: `vérifié le ${it.verified ? dmy(it.verified) : '?'}`, run: () => { go('veille'); select('veille', it.id, { open: true }); } }));
    });
  }

  /* ------------------------------------------------------------------ start */
  function fromLocation() {
    const h = decodeURIComponent(location.hash.slice(1));
    const view = VIEWS.includes(h) ? h : 'veille';
    const i = new URLSearchParams(location.search).get('i');
    if (i && (view === 'veille' ? V : A).some(x => x.id === i)) state.sel[view] = i;
    show(view, { silent: true });
  }
  window.addEventListener('popstate', fromLocation);
  window.addEventListener('hashchange', fromLocation);
  since(); nextEvent(); status();
  if (!state.sel.veille && V.length && matchMedia('(min-width: 1024px)').matches) { const first = V.slice().sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || String(a.subject).localeCompare(String(b.subject), 'fr'))[0]; state.sel.veille = first.id; }
  fromLocation();
})();
