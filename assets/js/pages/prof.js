/* SenSpaceLab — Bureau du prof (prof.html), a small workspace in the v7 shell.
 * Rail: the 12 ready-made 55-minute lessons (one per défi) and resources. Canvas: the lesson as a list of cards
 * (question, instrument, discussion) that the teacher reorders façon Things 3: drag the grip, Ctrl ↑ ↓ on a card,
 * or the visible buttons; a card can be left out. Undo / redo (GLUndo, Ctrl Z). Inspector: objective, programme,
 * material, plan B. Every view prints on A4 in black and white (the printed lesson follows the teacher's order).
 * Order and left-out cards are kept on this device: localStorage 'senspacelab.enseignants.plans.v1' (declared in
 * docs/demandes/v7-I3.md). Pure helpers (order, times) in js/core/veillee.js, tested.
 * Needs: GLPhysics, GL_DEFIS, GLEtabli + GL_ETABLI, GL_SEANCES, GLAnnales, GLVeillee.
 */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const D = window.GL_DEFIS, S = window.GL_SEANCES, E = window.GL_ETABLI || { byId: {} }, A = window.GLAnnales, P = window.GLPhysics, V = window.GLVeillee;
  const app = $('[data-app="prof"]');
  if (!app || !D || !S || !A || !P || !V) return;
  const NB = ' ';
  const STORE = 'senspacelab.enseignants.plans.v1';

  /* ---------------------------------------------------------------- helpers */
  const fr = (x, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  function sci(x, d = 2) { const n = Math.floor(Math.log10(Math.abs(x))), m = x / 10 ** n; return `${fr(m, d)}${NB}×${NB}10<sup>${n}</sup>`; }
  // French typography on plain texts written with ordinary spaces: no-break space before : ; ? ! » and after «
  const typo = s => String(s).replace(/ ([:;?!»])/g, NB + '$1').replace(/« /g, '«' + NB);
  const strip = s => String(s).replace(/<[^>]+>/g, '');
  const ICON = (id, s = 16) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const LETTERS = ['A', 'B', 'C'];
  const etageOf = id => D.etages.find(e => e.id === id) || { nom: '', alt: '' };
  const progRef = p => { const c = /^P\d+/.exec(p.ref); return `${p.classe} · ${c ? c[0] : p.matiere.toLowerCase()}`; };
  const srcLink = key => { const s = S.PROG[key]; return `<a href="${s.url}" rel="noopener">${s.label}</a>`; };
  const toast = o => (window.GLToast ? window.GLToast.show(o) : null);
  const reduced = () => !!(window.GLMotion && window.GLMotion.reduced());

  const ORDER = D.list.slice().sort((a, b) => a.module - b.module);
  const num = d => String(ORDER.indexOf(d) + 1).padStart(2, '0');
  const KEYS = S.ETAPES.map(e => e[0]);
  const MIN = Object.fromEntries(S.ETAPES.map(e => [e[0], e[2]]));
  const STEP_TITLE = Object.fromEntries(S.ETAPES.map(e => [e[0], e[1]]));
  const KIND_LABEL = { question: 'Question', instrument: 'Instrument', discussion: 'Discussion' };
  const KIND_ICON = { question: 'bulb', instrument: 'sims', discussion: 'user' };

  /* ---------------------------------------------------------------- plans on this device */
  let saved = {};
  try { const j = JSON.parse(localStorage.getItem(STORE) || '{}'); saved = (j && j.plans) || {}; } catch (e) { saved = {}; }
  const plan = id => V.planNormalize(saved[id], KEYS);
  function setPlan(id, p) {
    if (V.samePlan(p, { order: KEYS, off: [] })) delete saved[id]; else saved[id] = { order: p.order.slice(), off: p.off.slice() };
    try { localStorage.setItem(STORE, JSON.stringify({ v: 1, plans: saved })); } catch (e) { /* private mode */ }
  }
  const undo = window.GLUndo ? window.GLUndo.create({ limit: 100 }) : null;
  function change(id, next, label, key) {
    const before = plan(id);
    if (V.samePlan(before, next)) return;
    const apply = p => { setPlan(id, p); if (view === 'seance' && current === id) paintSeance(true); paintRail(); };
    apply(next);
    if (undo) undo.push({ label, key, undo: () => { go('seance', id); apply(before); }, redo: () => { go('seance', id); apply(next); } });
  }

  /* ================================================================ lesson content (shared by screen and print) */
  const opts = (list, okI) => `<ol class="pf-opts">${list.map((o, i) => `<li${i === okI ? ' class="is-ok"' : ''}><span class="pf-letter">${LETTERS[i]}</span><span>${typo(Array.isArray(o) ? o[0] : o)}${i === okI ? ' <b>(juste)</b>' : ''}</span></li>`).join('')}</ol>`;
  function cardBody(d, s, k) {
    const ok = d.pari.options[d.pari.ok][0];
    switch (k) {
      case 'accroche': return `<p>${typo(s.accroche)}</p><p class="pf-q">${typo(d.accroche)}</p>`;
      case 'pari': return `<p>Lisez la question et les trois réponses. Chaque élève choisit en silence, puis vote à main levée. Notez le nombre de mains au tableau, sans donner la réponse.</p><p class="pf-q">${typo(d.pari.q)}</p>${opts(d.pari.options, d.pari.ok)}`;
      case 'essai': return `<p>${typo(s.essai)}</p><p>Simulation${NB}: <a href="${d.essai.src}?projector=1">${d.essai.src}</a> (mode projecteur). Consigne pour la classe${NB}: ${typo(d.essai.consigne)}</p>`;
      case 'confrontation': return `<p>Revenez aux votes du tableau. Faites dire ce qui a surpris. Puis lisez${NB}:</p><p class="pf-q">${typo(d.reel)}</p><p>La bonne réponse au pari était la réponse ${LETTERS[d.pari.ok]}${NB}: ${typo(ok)}.</p>`;
      case 'pourquoi': return `<p>Posez la question. Deux minutes de débat en binômes, puis second vote.</p><p class="pf-q">${typo(d.pourquoi.q)}</p>${opts(d.pourquoi.options, d.pourquoi.ok)}<p>À retenir${NB}: ${typo(d.pourquoi.explication)}</p><p class="pf-trace"><b>Trace écrite</b> (à recopier)${NB}: ${typo(s.trace)}</p>`;
      case 'chezNous': return `<p>${typo(d.chezNous.texte)}</p>`;
      case 'rappel': return `<p>À poser de préférence au début d'un cours, trois jours plus tard ou plus. Sinon, en fin de séance.</p><p class="pf-q">${typo(d.rappel.q)}</p>${opts(d.rappel.options, d.rappel.ok)}<p>${typo(d.rappel.explication)}</p>`;
      default: return '';
    }
  }
  const cardSummary = (d, s, k) => strip({ accroche: s.accroche, pari: d.pari.q, essai: d.essai.consigne, confrontation: d.reel, pourquoi: d.pourquoi.q, chezNous: d.chezNous.texte, rappel: d.rappel.q }[k] || '').replace(/&nbsp;/g, NB);

  /** Dimension line over the minutes of the plan (ligne de cote), one tick per kept card. */
  function cote(p) {
    const t = V.planTimes(p, MIN);
    const cells = t.steps.map(st => `<li style="flex:${st.min}"><span class="pf-cote-t">${st.start}</span><span class="pf-cote-l">${STEP_TITLE[st.key]}</span></li>`).join('');
    return `<div class="pf-cote" aria-hidden="true"><ol>${cells}</ol><span class="pf-cote-end">${t.total}${NB}min</span></div>`;
  }
  function durationLine(p) {
    const t = V.planTimes(p, MIN), off = p.off.length;
    const full = S.ETAPES.reduce((a, e) => a + e[2], 0);
    return off ? `${t.total}${NB}min sur ${full}, ${off} étape${off > 1 ? 's' : ''} laissée${off > 1 ? 's' : ''} de côté` : `${t.total}${NB}min, ${t.steps.length} étapes`;
  }

  function sideHtml(d, s, forPrint) {
    const x = d.experience ? E.byId[d.experience] : null;
    const college = d.niveaux.includes('college');
    const prog = s.programme.map(p => `<li><b>${p.classe}, ${p.matiere.toLowerCase()}</b>${NB}: ${typo(p.ref)}. ${p.cite ? `Le programme dit${NB}: «${NB}${typo(p.cite)}${NB}». ` : ''}${p.lien === 'propose' ? '<i>Lien proposé par SenSpaceLab, à vérifier par vos soins.</i>' : ''}<br><small>Source${NB}: ${srcLink(p.src)}</small></li>`).join('');
    const mat = S.BASE.concat(s.materiel).map(m => `<li>${m}</li>`).join('');
    // pass S: on screen, only « Objectif » is open; the other sections fold (remembered for every lesson). Printed: all open.
    const sec = (h, body, cls = '') => {
      if (forPrint || h === 'Objectif') return `<section class="gl-insp-section pf-side${cls}"><h2>${h}</h2>${body}</section>`;
      const key = { Programme: 'programme', 'Matériel': 'materiel', 'Aller plus loin': 'plus-loin', Sources: 'sources' }[h] || 'planb';
      return `<section class="gl-insp-section pf-side pf-side-fold${cls}"><details class="gl-fold" data-fold="prof.side.${key}"><summary>${h}</summary><div class="gl-fold-body">${body}</div></details></section>`;
    };
    return [
      sec('Objectif', `<p>${typo(s.objectif)}</p>`),
      sec('Programme', `<ul class="pf-list">${prog}</ul>${college ? `<p class="pf-small">Au collège${NB}: à relier au programme par vos soins (le texte officiel n'a pas été trouvé en ligne).</p>` : ''}`),
      sec('Matériel', `<ul class="pf-list">${mat}</ul>`),
      sec('Plan B à la craie, sans courant', `<p>${typo(s.planB)}</p>${x && x.planB ? `<p>Variante tirée de la fiche élève de l'Établi${NB}: ${typo(x.planB)}</p>` : ''}`, ' pf-planb'),
      forPrint ? '' : sec('Aller plus loin', `<ul class="pf-links">
        <li><a href="veillee.html?id=${d.id}&amp;new=1">${ICON('projector', 14)}Lancer en mode classe</a></li>
        ${x ? `<li><a href="experience.html?id=${x.id}">${ICON('flask', 14)}Expérience de l'Établi${NB}: ${typo(x.titre)}</a> <span class="pf-small">(${x.dureeTxt}, peut remplacer l'essai)</span></li>` : ''}
        <li><a href="defi.html?id=${d.id}">${ICON('target', 14)}Le défi, pour l'élève seul</a></li></ul>`),
      sec('Sources', `<p class="pf-small">Chiffres du défi${NB}: ${d.sources.map(([l, u]) => `${l}, <span class="pf-url">${u}</span>`).join(' ; ')}. Les autres valeurs sont calculées par le site (formules testées).</p><p class="pf-small">Séance écrite par SenSpaceLab, pas encore relue par un inspecteur${NB}: relisez-la avant usage.</p>`),
    ].join('');
  }

  /* ================================================================ views */
  const canvas = $('[data-canvas]'), insp = $('[data-insp]'), railSeances = $('[data-rail-seances]');
  const crumb = $('[data-crumb]'), classeLink = $('[data-classe]'), printLabel = $('[data-print-label]');
  let view = 'seance', current = ORDER[0].id;
  const open = new Set(['pari']);   // expanded cards (not stored)

  function paintRail() {
    railSeances.innerHTML = ORDER.map(d => {
      const on = view === 'seance' && current === d.id, edited = !!saved[d.id];
      return `<a class="gl-rail-item${on ? ' is-active' : ''}" href="#seance-${d.id}" data-pick="${d.id}"${on ? ' aria-current="true"' : ''}><span class="pf-rnum">${num(d)}</span><span class="pf-rtitle">${d.titre}</span>${edited ? '<span class="pf-redited" title="Ordre modifié sur cet appareil">modifiée</span>' : ''}</a>`;
    }).join('');
    $$('[data-view]', app).forEach(a => { const on = view === a.dataset.view; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }

  function paintSeance(keepFocus) {
    const d = D.byId[current], s = S.byId[current], p = plan(current);
    const focusKey = keepFocus && document.activeElement && document.activeElement.closest('[data-card]') ? { key: document.activeElement.closest('[data-card]').dataset.card, sel: document.activeElement.dataset.focus || 'card' } : null;
    const et = etageOf(d.etage);
    const cards = p.order.map((k, i) => {
      const kind = V.PLAN_KIND[k], isOff = p.off.includes(k), isOpen = open.has(k);
      return `<li class="pf-card${isOff ? ' is-off' : ''}${isOpen ? ' is-open' : ''}" data-card="${k}" tabindex="0" aria-label="${STEP_TITLE[k]}, ${KIND_LABEL[kind].toLowerCase()}, ${MIN[k]} minutes${isOff ? ', laissée de côté' : ''}. Ctrl flèche haut ou bas pour déplacer.">
        <div class="pf-card-head">
          <button class="pf-grip" type="button" data-grip aria-label="Glisser pour déplacer : ${STEP_TITLE[k]}" tabindex="-1">${ICON('menu', 14)}</button>
          <button class="pf-card-toggle" type="button" data-toggle aria-expanded="${isOpen}" data-focus="toggle">
            <span class="pf-kind" data-kind="${kind}">${ICON(KIND_ICON[kind], 14)}${KIND_LABEL[kind]}</span>
            <span class="pf-card-title">${STEP_TITLE[k]}</span>
            <span class="pf-card-sum">${cardSummary(d, s, k)}</span>
          </button>
          <span class="pf-card-min">${MIN[k]}${NB}min</span>
          <span class="pf-card-tools">
            <button class="gl-icon-btn" type="button" data-move="-1" data-focus="up" aria-label="Monter : ${STEP_TITLE[k]}" data-tip="Monter" data-keys="mod+arrowup"${i === 0 ? ' disabled' : ''}>${ICON('chevron')}</button>
            <button class="gl-icon-btn pf-down" type="button" data-move="1" data-focus="down" aria-label="Descendre : ${STEP_TITLE[k]}" data-tip="Descendre" data-keys="mod+arrowdown"${i === p.order.length - 1 ? ' disabled' : ''}>${ICON('chevron')}</button>
            <label class="pf-keep" data-tip="Garder dans la séance"><input type="checkbox" data-keep data-focus="keep"${isOff ? '' : ' checked'}><span class="sr-only">Garder « ${STEP_TITLE[k]} » dans la séance</span></label>
          </span>
        </div>
        <div class="pf-card-body"${isOpen ? '' : ' hidden'}>${cardBody(d, s, k)}</div>
      </li>`;
    }).join('');
    canvas.innerHTML = `<article class="pf-view pf-seance" data-seance="${d.id}" aria-labelledby="pf-t">
      <header class="pf-head">
        <p class="pf-meta"><span class="pf-num">Séance ${num(d)}</span> · ${et.nom}, <span class="nb">${et.alt}</span> · ${s.niveau}</p>
        <h2 class="pf-title" id="pf-t">${d.titre}</h2>
        <p class="pf-notion">${d.notion}</p>
      </header>
      <div class="pf-plan-head">
        <p class="pf-dur" data-dur>${durationLine(p)}</p>
        <span class="pf-plan-tools">
          <button class="btn btn-sm btn-ghost" type="button" data-expand-all>${open.size >= KEYS.length ? 'Tout replier' : 'Tout déplier'}</button>
          <button class="btn btn-sm btn-ghost" type="button" data-reset${saved[d.id] ? '' : ' disabled'}>Ordre d'origine</button>
          <button class="btn btn-sm btn-ghost" type="button" data-print-all>${ICON('print', 14)}Imprimer les douze</button>
        </span>
      </div>
      ${cote(p)}
      <ol class="pf-cards" data-cards aria-label="Étapes de la séance, dans l'ordre">${cards}</ol>
      <p class="pf-hint">Glissez une carte par sa poignée, ou sélectionnez-la et appuyez sur <kbd>Ctrl</kbd> <kbd>↑</kbd> <kbd>↓</kbd>. <kbd>Entrée</kbd> ouvre ou ferme une carte. L'ordre est gardé sur cet appareil et suivi à l'impression.</p>
    </article>`;
    insp.innerHTML = sideHtml(d, s, false);
    crumb.textContent = `Séance ${num(d)}`;
    classeLink.href = `veillee.html?id=${encodeURIComponent(d.id)}&new=1`;
    classeLink.lastElementChild.textContent = 'Lancer en mode classe';
    printLabel.textContent = 'Imprimer la séance';
    if (focusKey) {
      const c = $(`[data-card="${focusKey.key}"]`, canvas);
      const t = c && (focusKey.sel === 'card' ? c : $(`[data-focus="${focusKey.sel}"]`, c));
      (t && !t.disabled ? t : c) && (t && !t.disabled ? t : c).focus({ preventScroll: true });
    }
  }

  /* ---------------------------------------------------------------- misconceptions */
  function ideesHtml() {
    let n = 0;
    const body = D.etages.map(et => {
      const ds = ORDER.filter(d => d.etage === et.id); if (!ds.length) return '';
      return `<section class="pf-if-et" aria-labelledby="h-if-${et.id}">
        <h3 id="h-if-${et.id}"><span class="pf-alt">${et.alt}</span> ${et.nom}</h3>
        ${ds.map(d => {
          const wrong = d.pari.options.map((o, i) => [o, i]).filter(([, i]) => i !== d.pari.ok);
          n += wrong.length;
          const ok = d.pari.options[d.pari.ok][0];
          const later = d.pourquoi.options.map((o, i) => [o, i]).filter(([o, i]) => i !== d.pourquoi.ok && o[1]);
          return `<article class="pf-if-d">
            <h4><a href="#seance-${d.id}" data-pick="${d.id}">${d.titre}</a> <span class="pf-notion-s">${typo(d.pari.q)}</span></h4>
            <table class="pf-table pf-if-t"><thead><tr><th scope="col">Beaucoup pensent</th><th scope="col">Pourquoi c'est tentant</th><th scope="col">Quoi répondre</th></tr></thead><tbody>
              ${wrong.map(([o]) => `<tr><td>${typo(o[0])}</td><td>${typo(o[1] || '')}</td><td>${typo(ok)}. ${typo(d.reel)} Faites-le constater dans <a href="${d.essai.src}">la simulation</a>.</td></tr>`).join('')}
            </tbody></table>
            ${later.length ? `<p class="pf-if-later"><b>Au moment du pourquoi</b> (${typo(d.pourquoi.q)})${NB}: ${later.map(([o]) => `«${NB}${typo(o[0])}${NB}»${NB}: ${typo(o[1])}`).join(' ')}</p>` : ''}
          </article>`;
        }).join('')}
      </section>`;
    }).join('');
    return { n, html: `<article class="pf-view" id="v-idees-fausses" aria-labelledby="pf-t">
      <header class="pf-head"><h2 class="pf-title" id="pf-t">Carte des idées fausses</h2>
      <p class="pf-lead">Les mauvaises réponses de chaque pari sont de vraies idées fausses, fréquentes chez les élèves comme chez les adultes. Pour chacune${NB}: ce qui la rend tentante, et quoi répondre. Elles sont rangées par étage, du sol jusqu'à la Lune.</p></header>
      ${body}</article>` };
  }

  /* ---------------------------------------------------------------- Bac 2026 */
  function annalesHtml() {
    const s2 = A.solveS2(), st = A.solveSTIDD(), d2 = A.S2_DATA, dt = A.STIDD_DATA;
    const km = m => fr(m / 1000, 0);
    const sim = (href, label) => `<a href="${href}">${label}</a>`;
    const SIMS = {
      canon: sim('sims/canon-newton.html?projector=1', 'Canon de Newton'),
      kepler: sim('sims/kepler.html?projector=1', 'Plus haut, plus lent'),
      geo: sim('defi.html?id=geo', 'Défi : le satellite qui ne bouge pas'),
      grav: sim('defi.html?id=gravite', 'Défi : flotter dans l\'ISS'),
      vie: sim('sims/vie-1a.html?projector=1', 'La vie de GaindéSat-1A'),
      suivi: sim('sims/gaindesat.html?projector=1', 'Suivre GaindéSat-1A'),
    };
    const uniforme = 'La seule force est l\'attraction de la Terre, dirigée vers son centre O. La 2<sup>e</sup> loi de Newton donne une accélération dirigée vers O : sa composante tangentielle est nulle, donc dv/dt = 0. Le mouvement circulaire est uniforme.';
    const geoCond = 'Orbite circulaire dans le plan de l\'équateur, parcourue dans le sens de rotation de la Terre, avec une période égale à la période de rotation propre de la Terre (86 164 s).';
    const EXAMS = [
      {
        id: 'bac-s2', titre: 'Bac S2 2026, exercice 3 : « Gravitation universelle » (4 points)',
        serie: 'Séries S2, S2A, S4, S5 · premier groupe · durée de l\'épreuve 4 h',
        url: 'https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-S2-1ER-GR-26.pdf',
        resume: 'Des ingénieurs africains conçoivent un satellite d\'observation fictif, Sahel-Sat, pour suivre le couvert végétal et la sécheresse au Sahel. Il est placé sur une orbite basse à 600 km, puis transféré sur l\'orbite géostationnaire pour transmettre les données en continu.',
        data: `R<sub>T</sub> = ${km(d2.RT)} km ; M<sub>T</sub> = ${sci(d2.MT)} kg ; T = ${fr(d2.T0, 0)} s (rotation propre de la Terre) ; G = ${sci(d2.G)} SI ; g<sub>0</sub> = ${fr(d2.g0)} SI ; m = ${fr(d2.m, 0)} kg ; h = ${km(d2.h)} km.`,
        q: [
          ['3.1.1', 'Montrer que le mouvement du satellite est uniforme (2<sup>e</sup> loi de Newton).', '0,25', uniforme, SIMS.canon],
          ['3.1.2', 'Exprimer la vitesse v en fonction de g<sub>0</sub>, R<sub>T</sub> et h, puis la calculer pour h = 600 km.', '0,75', `g = g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h)² et v²/(R<sub>T</sub> + h) = g, donc v = R<sub>T</sub> √(g<sub>0</sub>/(R<sub>T</sub> + h)) = <b>${sci(s2.v, 2)} m/s</b> (${fr(s2.v / 1000, 2)} km/s).`, SIMS.canon],
          ['3.1.3', 'Définir la période T, montrer l\'expression donnée, énoncer et établir la 3<sup>e</sup> loi de Kepler.', '1', `T est la durée d'un tour. T = 2π(R<sub>T</sub> + h)/v = (2π(R<sub>T</sub> + h)/R<sub>T</sub>) √((R<sub>T</sub> + h)/g<sub>0</sub>) = <b>${sci(s2.T, 2)} s</b> (${fr(s2.T / 60)} min). En élevant au carré : T²/r³ = 4π²/(g<sub>0</sub> R<sub>T</sub>²) = ${sci(s2.k, 2)} s²/m³, la même valeur pour tous les satellites de la Terre.`, SIMS.kepler],
          ['3.2.1', 'Rappeler les conditions pour qu\'un satellite soit géostationnaire.', '0,5', geoCond, SIMS.geo],
          ['3.2.2', 'Déduire de la loi de Kepler l\'altitude H de l\'orbite géostationnaire et la calculer.', '0,5', `R<sub>T</sub> + H = (g<sub>0</sub> R<sub>T</sub>² T²/4π²)<sup>1/3</sup>, donc H = <b>${sci(s2.H, 2)} m</b> (${fr(s2.H / 1000, 0)} km).`, SIMS.kepler],
          ['3.3.1', 'Établir l\'énergie mécanique E<sub>m</sub> en fonction de G, M<sub>T</sub>, m et r.', '0,25', 'E<sub>m</sub> = ½ m v² − G M<sub>T</sub> m/r, avec v² = G M<sub>T</sub>/r, donc E<sub>m</sub> = −G M<sub>T</sub> m/(2r).', SIMS.canon],
          ['3.3.2', 'Calculer le travail des moteurs pour passer de l\'orbite basse à l\'orbite géostationnaire.', '0,75', `W = ΔE<sub>m</sub> = (G M<sub>T</sub> m/2)(1/r<sub>1</sub> − 1/r<sub>2</sub>), avec r<sub>1</sub> = ${fr(s2.r1 / 1000, 0)} km et r<sub>2</sub> = ${fr(s2.r2 / 1000, 0)} km : E<sub>m1</sub> = ${sci(s2.Em1, 2)} J, E<sub>m2</sub> = ${sci(s2.Em2, 2)} J, donc <b>W = ${sci(s2.W, 2)} J</b>.`, SIMS.kepler],
        ],
        notes: [
          `Avec les constantes de SenSpaceLab (rayon équatorial 6 378 km, GM = 398 600 km³/s²), le moteur du site donne à 600 km une période de ${fr(P.period(600) / 60)} min et une vitesse de ${fr(P.circularSpeed(600), 2)} km/s, et une altitude géostationnaire de ${fr(P.geoAltitude(), 0)} km. Les petits écarts viennent des données arrondies de l'énoncé.`,
          'Sahel-Sat est un satellite inventé par l\'énoncé.',
        ],
      },
      {
        id: 'bac-stidd', titre: 'Bac STIDD 2026, exercice 3 : GAINDESAT-1A (4,5 points)',
        serie: 'Série STIDD · premier groupe · durée de l\'épreuve 4 h',
        url: 'https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-1er-gr-2026_STIDD.pdf',
        resume: 'L\'énoncé part du premier nanosatellite du Sénégal, GAINDESAT-1A (masse 1 kg), lancé le 16 août 2024, et l\'étudie sur une orbite circulaire à 500 km : force de gravitation, vitesse, période, nombre de passages, énergies, puis conditions du géostationnaire.',
        data: `R<sub>T</sub> = ${km(dt.RT)} km ; g<sub>0</sub> = ${fr(dt.g0)} m/s² ; M<sub>T</sub> = ${sci(dt.MT)} kg ; K = ${sci(dt.K)} m³·kg⁻¹·s⁻² ; m = ${fr(dt.m, 0)} kg ; h = ${km(dt.h)} km.`,
        q: [
          ['3.1', 'Exprimer la force de gravitation F<sub>H</sub> en fonction de g<sub>0</sub>, h, R<sub>T</sub> et m.', '0,5', 'F<sub>H</sub> = m g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h)².', SIMS.grav],
          ['3.2', 'Calculer F<sub>H</sub> et le champ g<sub>H</sub> à 500 km.', '0,75', `g<sub>H</sub> = <b>${fr(st.gH, 2)} N/kg</b> et, pour m = 1 kg, F<sub>H</sub> = <b>${fr(st.F, 2)} N</b> : environ ${Math.round(st.gH / dt.g0 * 100)} % de la valeur au sol.`, SIMS.grav],
          ['3.3.1', 'Montrer que le mouvement est uniforme (référentiel géocentrique).', '0,25', uniforme, SIMS.canon],
          ['3.3.2', 'Exprimer la vitesse V et faire l\'application numérique.', '0,5', `V = R<sub>T</sub> √(g<sub>0</sub>/(R<sub>T</sub> + h)) = <b>${sci(st.V, 2)} m/s</b> (${fr(st.V / 1000, 2)} km/s).`, SIMS.canon],
          ['3.3.3', 'Calculer la période T.', '0,25', `T = 2π(R<sub>T</sub> + h)/V = <b>${sci(st.T, 2)} s</b> (${fr(st.T / 60)} min).`, SIMS.kepler],
          ['3.3.4', 'Le satellite s\'étant « désintégré au bout de trois ans environ », calculer le nombre approximatif N de passages au-dessus du Sénégal.', '0,5', `Réponse attendue par le calcul de l'énoncé : N = Δt/T, avec Δt = 3 ans (3 × 365,25 jours), soit <b>N ≈ ${sci(st.N, 2)}</b> tours. Voir les remarques ci-dessous.`, `${SIMS.vie}, ${SIMS.suivi}`],
          ['3.4', 'Exprimer l\'énergie cinétique en fonction de M<sub>T</sub>, m, K et r.', '0,25', `E<sub>c</sub> = ½ m V² = K M<sub>T</sub> m/(2r) = ${sci(st.Ek, 2)} J.`, SIMS.canon],
          ['3.5.1', 'Comment varie E<sub>p</sub> = −K M<sub>T</sub> m/r avec r ?', '0,25', 'E<sub>p</sub> est négative et augmente (se rapproche de 0) quand r augmente.', SIMS.canon],
          ['3.5.2', 'Exprimer E<sub>p</sub> en fonction de m, g<sub>0</sub>, R<sub>T</sub> et h.', '0,25', `K M<sub>T</sub> = g<sub>0</sub> R<sub>T</sub>², donc E<sub>p</sub> = −m g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h) = ${sci(st.Ep, 2)} J.`, SIMS.canon],
          ['3.5.3', 'Exprimer l\'énergie mécanique E et faire l\'application numérique.', '0,5', `E = E<sub>c</sub> + E<sub>p</sub> = −m g<sub>0</sub> R<sub>T</sub>²/(2(R<sub>T</sub> + h)) = <b>${sci(st.Em, 2)} J</b>.`, SIMS.canon],
          ['3.5.4', 'Quelles sont les conditions pour obtenir un satellite géostationnaire ?', '0,5', geoCond, SIMS.geo],
        ],
        notes: [
          'L\'énoncé dit que le satellite s\'est désintégré « au bout de trois ans environ ». En réalité, GaindéSat-1A est rentré dans l\'atmosphère en janvier 2026, environ 17 mois après son lancement (ses éléments orbitaux publiés, voir le défi « La vie de GaindéSat-1A »). La question reste un bon exercice de calcul ; signalez l\'écart aux élèves.',
          'Un tour n\'est pas un passage au-dessus du Sénégal : sur son orbite, le satellite ne survole un lieu donné que quelques fois par jour, et pas à chaque tour. La simulation « Suivre GaindéSat-1A » calcule les vrais passages au-dessus d\'une ville.',
          'Les messages de GaindéSat-1A étaient reçus directement par des stations au sol, dont des radioamateurs (base SatNOGS : https://db.satnogs.org/satellite/60529).',
          `Avec les constantes de SenSpaceLab, le moteur du site donne à 500 km une période de ${fr(P.period(500) / 60)} min, une vitesse de ${fr(P.circularSpeed(500), 2)} km/s et une pesanteur de ${fr(P.gravityAt(500), 2)} m/s².`,
        ],
      },
    ];
    return `<article class="pf-view" id="v-annales" aria-labelledby="pf-t">
      <header class="pf-head"><h2 class="pf-title" id="pf-t">Annales du Bac 2026</h2>
      <p class="pf-lead">Au premier groupe du Bac 2026, l'exercice 3 de sciences physiques portait sur un satellite en série S2 comme en série STIDD. Voici les deux sujets publiés par l'Office du Bac, question par question, avec un corrigé et la simulation qui fait voir chaque question.</p>
      <p class="pf-warn">Les corrigés sont écrits par SenSpaceLab, ce ne sont pas des corrigés officiels. Les calculs utilisent les données de chaque énoncé et sont faits par le site (formules testées).</p></header>
      ${EXAMS.map(x => `<section class="pf-ex" id="${x.id}" aria-labelledby="h-${x.id}">
        <h3 id="h-${x.id}">${typo(x.titre)}</h3>
        <p class="pf-small">${x.serie}. Sujet officiel, Office du Bac${NB}: <a href="${x.url}" rel="noopener" class="pf-url">${x.url}</a></p>
        <p><b>L'énoncé en bref.</b> ${typo(x.resume)}</p>
        <p class="pf-ex-data"><b>Données de l'énoncé.</b> ${x.data}</p>
        <p><a class="btn btn-sm btn-line" href="annales.html?sujet=${x.id}">Faire rejouer le sujet aux élèves, question par question</a></p>
        <div class="pf-scroll"><table class="pf-table pf-ex-t">
          <caption class="sr-only">Questions, barème, corrigé SenSpaceLab et simulation</caption>
          <thead><tr><th scope="col">N°</th><th scope="col">Ce qui est demandé</th><th scope="col">Corrigé SenSpaceLab</th><th scope="col">À voir dans</th></tr></thead>
          <tbody>${x.q.map(([n, ask, pts, ans, s]) => `<tr><th scope="row" class="pf-qn">${n}<small>${pts}${NB}pt</small></th><td>${typo(ask)}</td><td>${typo(ans)}</td><td>${s}</td></tr>`).join('')}</tbody>
        </table></div>
        <h4>Remarques</h4><ul class="pf-list">${x.notes.map(n => `<li>${typo(n)}</li>`).join('')}</ul>
      </section>`).join('')}
    </article>`;
  }

  function enClasseHtml() {
    return `<article class="pf-view" id="v-en-classe" aria-labelledby="pf-t">
      <header class="pf-head"><h2 class="pf-title" id="pf-t">En classe, sans internet</h2></header>
      <dl class="pf-how">
        <div><dt>Avec un seul vidéoprojecteur</dt><dd>Les élèves n'ont besoin d'aucun appareil. Vous menez la simulation au tableau${NB}; la classe vote, propose les réglages et vérifie. Ajoutez <code>?projector=1</code> à l'adresse d'une simulation pour agrandir textes et commandes, par exemple <code>sims/kepler.html?projector=1</code>.</dd></div>
        <div><dt>Le mode classe</dt><dd>Il déroule un défi étape par étape à l'écran${NB}: premier vote à main levée (touches <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>, puis le nombre de mains), deux minutes de débat en binômes (<kbd>T</kbd>), second vote, puis la réponse (<kbd>R</kbd>). Les touches marchent aussi sur un clavier AZERTY sans Maj. <a href="veillee.html">Ouvrir le mode classe</a>.</dd></div>
        <div><dt>Sans internet, sur une clé USB</dt><dd>Copiez le dossier du site sur une clé USB, puis ouvrez <code>index.html</code> dans Chrome, Firefox ou Edge. Tout fonctionne hors ligne${NB}: polices, données et calculs sont dans le dossier. <a href="enseignants.html#hors-ligne">Le paquet hors ligne</a>.</dd></div>
        <div><dt>Sans compte élève</dt><dd>Aucun compte n'est demandé et aucune donnée n'est envoyée. Le carnet de chaque élève reste dans son navigateur${NB}; il peut l'exporter pour vous le remettre (espace <a href="carnet.html">Moi</a>).</dd></div>
        <div><dt>Sans courant</dt><dd>Chaque séance a un plan B à la craie et au tableau. Imprimez les fiches à l'avance${NB}: elles sont pensées pour une imprimante noir et blanc.</dd></div>
      </dl>
      <p class="pf-small">Avant d'utiliser une séance, relisez-la${NB}: elle a été écrite par SenSpaceLab et n'a pas encore été relue par un inspecteur.</p>
    </article>`;
  }

  const IDEES = ideesHtml(), ANNALES = annalesHtml();
  function paintOther(v) {
    canvas.innerHTML = v === 'idees-fausses' ? IDEES.html : v === 'annales' ? ANNALES : enClasseHtml();
    crumb.textContent = { 'idees-fausses': 'Idées fausses', annales: 'Annales du Bac 2026', 'en-classe': 'En classe' }[v];
    classeLink.href = 'veillee.html';
    classeLink.lastElementChild.textContent = 'Mode classe';
    printLabel.textContent = v === 'en-classe' ? 'Imprimer' : 'Imprimer cette page';
    insp.innerHTML = v === 'idees-fausses'
      ? `<section class="gl-insp-section"><h2>La carte</h2><p class="pf-small">${IDEES.n} idées fausses, tirées des paris des douze défis. Chacune renvoie à sa séance et à sa simulation.</p></section>`
      : v === 'annales'
        ? `<section class="gl-insp-section"><h2>Les deux sujets</h2><ul class="pf-links"><li><a href="#bac-s2" data-jump="bac-s2">Bac S2, exercice 3</a></li><li><a href="#bac-stidd" data-jump="bac-stidd">Bac STIDD, exercice 3</a></li></ul><p class="pf-small">Corrigés calculés par <code>GLAnnales</code> (tests/unit/annales.test.js).</p></section><section class="gl-insp-section"><h2>Pour les élèves</h2><ul class="pf-links"><li><a href="annales.html?sujet=bac-s2">Rejouer le Bac S2 dans les Annales</a></li><li><a href="annales.html?sujet=bac-stidd">Rejouer le Bac STIDD dans les Annales</a></li></ul></section>`
        : `<section class="gl-insp-section"><h2>Préparer</h2><ul class="pf-links"><li><a href="enseignants.html#fiches">Fiches A4 par simulation</a></li><li><a href="enseignants.html#programme">Correspondance avec le programme</a></li></ul></section>`;
  }

  /* ---------------------------------------------------------------- routing (#seance-<id>, #idees-fausses, #annales, #en-classe) */
  function go(v, id, opts = {}) {
    view = v;
    if (v === 'seance' && id && S.byId[id]) current = id;
    if (view === 'seance') paintSeance(); else paintOther(view);
    paintRail();
    const hash = view === 'seance' ? '#seance-' + current : '#' + view;
    if (location.hash !== hash) history.replaceState(null, '', hash);
    if (opts.scroll !== false) canvas.scrollTop = 0;
    if (opts.focus) canvas.focus({ preventScroll: true });
    if (window.innerWidth < 1024 && window.GLInspector && opts.closeRail) window.GLInspector.rail('folded');
  }
  function fromHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    const m = /^seance-(.+)$/.exec(h);
    if (m && S.byId[m[1]]) return ['seance', m[1]];
    if (['idees-fausses', 'annales', 'en-classe'].includes(h)) return [h];
    if (h === 'bac-s2' || h === 'bac-stidd') return ['annales'];
    return ['seance', current];
  }
  window.addEventListener('hashchange', () => { const [v, id] = fromHash(); go(v, id); });

  /* ---------------------------------------------------------------- card actions */
  const cardKey = el => el && el.closest('[data-card]') && el.closest('[data-card]').dataset.card;
  function move(k, delta) {
    const p = plan(current);
    const next = { order: V.planMove(p.order, k, delta), off: p.off };
    if (next.order.join() === p.order.join()) return;
    // FLIP by key: the list is rebuilt, so measure before, then slide each new card from its old place
    const first = new Map($$('[data-card]', canvas).map(c => [c.dataset.card, c.getBoundingClientRect().top]));
    change(current, next, `Déplacer « ${STEP_TITLE[k]} »`);
    if (reduced()) return;
    $$('[data-card]', canvas).forEach(c => {
      const dy = (first.get(c.dataset.card) || 0) - c.getBoundingClientRect().top;
      if (dy && c.animate) c.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    });
  }
  function toggleKeep(k, keep) {
    const p = plan(current);
    const off = keep ? p.off.filter(x => x !== k) : p.off.concat(k);
    change(current, { order: p.order, off }, keep ? `Remettre « ${STEP_TITLE[k]} »` : `Laisser de côté « ${STEP_TITLE[k]} »`);
  }
  function toggleOpen(k) {
    if (open.has(k)) open.delete(k); else open.add(k);
    const c = $(`[data-card="${k}"]`, canvas); if (!c) return;
    const on = open.has(k);
    c.classList.toggle('is-open', on);
    $('[data-toggle]', c).setAttribute('aria-expanded', String(on));
    const b = $('.pf-card-body', c); b.hidden = !on;
    if (on && !reduced() && b.animate) b.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
    const all = $('[data-expand-all]', canvas); if (all) all.textContent = open.size >= KEYS.length ? 'Tout replier' : 'Tout déplier';
  }

  app.addEventListener('click', e => {
    const t = e.target;
    const pick = t.closest('[data-pick]');
    if (pick) { e.preventDefault(); go('seance', pick.dataset.pick, { focus: true, closeRail: true }); return; }
    const v = t.closest('[data-view]');
    if (v) { e.preventDefault(); go(v.dataset.view, null, { focus: true, closeRail: true }); return; }
    if (t.closest('[data-home]')) { e.preventDefault(); go('seance', ORDER[0].id); return; }
    const j = t.closest('[data-jump]');
    if (j) { e.preventDefault(); const el = document.getElementById(j.dataset.jump); if (el) el.scrollIntoView({ block: 'start' }); return; }
    if (t.closest('[data-print-current]')) { printCurrent(); return; }
    if (t.closest('[data-print-all]')) { printAll(); return; }
    if (t.closest('[data-undo]')) { doUndo(); return; }
    if (t.closest('[data-redo]')) { doRedo(); return; }
    if (t.closest('[data-expand-all]')) { const all = open.size < KEYS.length; open.clear(); if (all) KEYS.forEach(k => open.add(k)); paintSeance(); return; }
    if (t.closest('[data-reset]')) { change(current, { order: KEYS.slice(), off: [] }, 'Ordre d\'origine'); toast({ title: 'Ordre d\'origine rétabli', state: 'success', undo: doUndo }); return; }
    const k = cardKey(t);
    if (!k) return;
    const mv = t.closest('[data-move]');
    if (mv) { move(k, +mv.dataset.move); return; }
    if (t.closest('[data-toggle]')) { toggleOpen(k); }
  });
  canvas.addEventListener('change', e => { const cb = e.target.closest('[data-keep]'); if (cb) toggleKeep(cardKey(cb), cb.checked); });

  canvas.addEventListener('keydown', e => {
    const card = e.target.closest && e.target.closest('[data-card]');
    if (!card || (window.GLKeys && window.GLKeys.isTyping(e.target) && e.target.type !== 'checkbox')) return;
    const k = card.dataset.card;
    const vertical = e.key === 'ArrowUp' || e.key === 'ArrowDown';
    if (vertical && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      move(k, e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (e.target !== card) return;
    if ((vertical || e.key === 'j' || e.key === 'k') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const sib = (e.key === 'ArrowUp' || e.key === 'k') ? card.previousElementSibling : card.nextElementSibling;
      if (sib) sib.focus();
    } else if (e.key === 'Enter') { e.preventDefault(); toggleOpen(k); }
    else if (e.key === 'x' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); toggleKeep(k, plan(current).off.includes(k)); }
  });

  /* drag by the grip (pointer events: mouse, pen and touch); the list reorders live, neighbours slide (FLIP) */
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g || e.button > 0) return;
    const card = g.closest('[data-card]'); e.preventDefault();
    drag = { card, key: card.dataset.card, y0: e.clientY, before: plan(current) };
    card.classList.add('is-drag');
    g.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const { card } = drag;
    let dy = e.clientY - drag.y0;
    card.style.transform = `translateY(${dy}px)`;
    const r = card.getBoundingClientRect(), mid = r.top + r.height / 2;
    const swap = (sib, after) => {
      const top0 = card.offsetTop;
      const fl = window.GLFlip && !reduced() ? window.GLFlip.flip : (els, m) => m();
      fl([sib], () => { if (after) sib.after(card); else sib.before(card); }, { duration: 180 });
      drag.y0 += card.offsetTop - top0;
      card.style.transform = `translateY(${e.clientY - drag.y0}px)`;
    };
    const next = card.nextElementSibling, prev = card.previousElementSibling;
    if (next) { const n = next.getBoundingClientRect(); if (mid > n.top + n.height / 2) { swap(next, true); return; } }
    if (prev) { const p = prev.getBoundingClientRect(); if (mid < p.top + p.height / 2) swap(prev, false); }
  });
  function endDrag() {
    if (!drag) return;
    const { card, key, before } = drag; drag = null;
    card.classList.remove('is-drag'); card.style.transform = '';
    const order = $$('[data-card]', canvas).map(c => c.dataset.card);
    if (order.join() !== before.order.join()) change(current, { order, off: before.off }, `Déplacer « ${STEP_TITLE[key]} »`);
    const c = $(`[data-card="${key}"]`, canvas); if (c) c.focus({ preventScroll: true });
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  /* ---------------------------------------------------------------- undo / redo */
  const undoBtn = $('[data-undo]'), redoBtn = $('[data-redo]');
  function doUndo() { if (!undo) return; const l = undo.undo(); if (l) toast({ title: 'Annulé', body: typeof l === 'string' ? l : '', state: 'info', duration: 2000 }); }
  function doRedo() { if (!undo) return; const l = undo.redo(); if (l) toast({ title: 'Rétabli', body: typeof l === 'string' ? l : '', state: 'info', duration: 2000 }); }
  if (undo) undo.on(st => { undoBtn.disabled = !st.canUndo; redoBtn.disabled = !st.canRedo; undoBtn.dataset.tip = st.canUndo ? 'Annuler : ' + st.undoLabel : 'Annuler'; });

  /* ---------------------------------------------------------------- print (A4, black and white) */
  const printEl = $('[data-print]');
  function printSheet(d) {
    const s = S.byId[d.id], p = plan(d.id), t = V.planTimes(p, MIN);
    const steps = t.steps.map(st => `<li class="pp-step"><p class="pp-step-h"><span class="pp-t">${st.start}–${st.end}${NB}min</span> <b>${STEP_TITLE[st.key]}</b> <span class="pp-kind">${KIND_LABEL[V.PLAN_KIND[st.key]]}</span></p>${cardBody(d, s, st.key)}</li>`).join('');
    const et = etageOf(d.etage);
    return `<article class="pp-sheet">
      <header class="pp-head"><div><p class="pp-kicker">Séance ${num(d)} · ${et.nom}, ${et.alt}</p><h2>${d.titre}</h2><p>${d.notion}</p></div>
        <table class="pp-cart"><tr><th scope="row">Durée</th><td>${t.total}${NB}min</td></tr><tr><th scope="row">Niveau</th><td>${s.niveau}</td></tr><tr><th scope="row">Élèves</th><td>toute la classe, sans appareil</td></tr></table></header>
      ${cote(p)}
      <ol class="pp-steps">${steps}</ol>
      <div class="pp-side">${sideHtml(d, s, true)}</div>
      <p class="pp-foot">SenSpaceLab · Bureau du prof · séance ${num(d)}${saved[d.id] ? ' · ordre modifié par l\'enseignant' : ''} · fiche écrite par SenSpaceLab, à relire avant usage. Projet éducatif indépendant, sans lien officiel avec l'ASES ni le programme SENSAT.</p>
    </article>`;
  }
  function doPrint(htmlStr) {
    printEl.innerHTML = htmlStr;
    document.documentElement.classList.add('pf-printing');
    const done = () => { document.documentElement.classList.remove('pf-printing'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500);   // some browsers never fire afterprint
  }
  function printCurrent() {
    if (view === 'seance') doPrint(printSheet(D.byId[current]));
    else doPrint(canvas.innerHTML);
  }
  const printAll = () => doPrint(ORDER.map(printSheet).join(''));

  /* ---------------------------------------------------------------- commands (palette, "?" sheet) */
  if (window.GLCommands) {
    const C = window.GLCommands;
    C.register({ id: 'enseignants.undo', title: 'Annuler', group: 'Actions', shortcut: 'mod+z', run: doUndo, when: () => !!undo && undo.canUndo() });
    C.register({ id: 'enseignants.redo', title: 'Rétablir', group: 'Actions', shortcut: 'mod+shift+z', run: doRedo, when: () => !!undo && undo.canRedo() });
    C.register({ id: 'enseignants.move', title: 'Déplacer la carte choisie', group: 'Actions', hint: 'Ctrl ↑ ↓', shortcut: 'mod+arrowup', bindKey: false, run: () => {}, when: () => view === 'seance' });
    C.register({ id: 'enseignants.print', title: 'Imprimer la séance', group: 'Actions', keywords: 'imprimer fiche a4 séance', run: printCurrent, when: () => view === 'seance' });
    C.register({ id: 'enseignants.print-all', title: 'Imprimer les douze séances', group: 'Actions', keywords: 'imprimer fiches a4 toutes', run: printAll });
    C.register({ id: 'enseignants.classe', title: 'Lancer cette séance en mode classe', group: 'Actions', keywords: 'veillée projecteur vote', href: 'veillee.html', run: () => { location.href = classeLink.getAttribute('href'); }, when: () => view === 'seance' });
    ORDER.forEach(d => C.register({ id: 'enseignants.seance.' + d.id, title: `Séance ${num(d)} · ${strip(d.titre)}`, group: 'Leçons', keywords: 'séance prof enseignant ' + strip(d.notion), hint: 'Bureau du prof', run: () => go('seance', d.id, { focus: true }) }));
  }
  // Ctrl Y also redoes (bound without being listed twice)
  if (window.GLKeys) window.GLKeys.bind('mod+y', doRedo);

  /* ---------------------------------------------------------------- start */
  const [v0, id0] = fromHash();
  go(v0, id0, { scroll: true });
  const h = location.hash.slice(1);
  if (h === 'bac-s2' || h === 'bac-stidd') setTimeout(() => { const el = document.getElementById(h); if (el) el.scrollIntoView({ block: 'start' }); }, 0);
  window.GLProf = { printAll, plan, go };
})();
