/* SenSpaceLab v7 — annales.html: the two "satellite" exercises of the Senegalese Bac 2026 (S2 and STIDD), replayed
 * question by question. The student answers (a number, or on paper for a proof), the page compares with the value
 * computed by js/core/annales.js from the statement's own data (never a typed number), then opens the simulation and
 * the lesson that prepare the question. Corrections are SenSpaceLab's, not official ones.
 * Needs GLAnnales, GLPhysics (and the shell: GLCommands, GLShell). Progress on this device: senspacelab.cours.annales.v1.
 * Pure helpers are exported for tests/unit/pages-apprendre.test.js (module.exports when loaded by Node). */
(function (root) {
  'use strict';
  const KEY = 'senspacelab.cours.annales.v1';
  const NB = ' ';
  const fr = (x, d = 1) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  /** 7553.4 -> "7,55 × 10³" (scientific notation with French comma, digits after the comma). */
  function sci(x, d = 2) {
    if (x === 0) return '0';
    const e = Math.floor(Math.log10(Math.abs(x)));
    const m = x / 10 ** e;
    const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
    return `${fr(m, d)} × 10${String(e).split('').map(c => SUP[c]).join('')}`;
  }
  /** Reads what a student types: "7553", "7 553", "7,55e3", "7,55 × 10^3", "7,55x10³", "-2,9.10^7". NaN if not a number. */
  function parseAnswer(txt) {
    if (txt == null) return NaN;
    const SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
    let s = String(txt).trim().replace(/[\s  ]/g, '').replace(/[−–]/g, '-');
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, m => '^' + m.split('').map(c => SUP[c]).join(''));
    s = s.replace(/(?:[×x*]|\.(?=10\^))10\^?(-?\d+)/i, 'e$1').replace(/\^/g, '');
    s = s.replace(',', '.');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
    return Number(s);
  }
  /** Verdict of a numeric answer against the computed value: 'ok' (within tol), 'unit' (off by a power of 1000 or 60),
   * 'sign', 'order' (within a factor 2), 'no'. */
  function judge(value, expected, tol = 0.02) {
    if (!Number.isFinite(value)) return 'empty';
    const rel = Math.abs(value - expected) / Math.abs(expected);
    if (rel <= tol) return 'ok';
    if (Math.abs(value + expected) / Math.abs(expected) <= tol) return 'sign';
    for (const f of [1000, 1e-3, 60, 1 / 60, 3600, 1 / 3600, 1e6, 1e-6]) if (Math.abs(value * f - expected) / Math.abs(expected) <= tol) return 'unit';
    if (value / expected > 0.5 && value / expected < 2) return 'order';
    return 'no';
  }

  /** The two exams. Each question: n, ask (summary of the statement), pts, ans(s) -> HTML correction, optional num
   * { get(s) -> value, unit, tol }, sim [href, label], lesson [id, code, title]. */
  function exams(A, P) {
    const s2 = A.solveS2(), st = A.solveSTIDD();
    const d2 = A.S2_DATA, dt = A.STIDD_DATA;
    const km = m => fr(m / 1000, 0);
    const L = {
      C1: ['gravitation', 'C1', 'Gravitation universelle et vitesse de satellisation'],
      C2: ['kepler-geostationnaire', 'C2', 'Troisième loi de Kepler et orbite géostationnaire'],
      C3: ['energie-orbite', 'C3', 'Énergie d’un satellite et changement d’orbite'],
      C4: ['stidd-2026', 'C4', 'L’exercice STIDD 2026, lu par un ingénieur'],
    };
    const SIM = {
      canon: ['sims/canon-newton.html?v=7.55', 'Canon de Newton, tir à 7,55 km/s'],
      canon5: ['sims/canon-newton.html?v=7.6', 'Canon de Newton, tir à 7,6 km/s'],
      kepler600: ['sims/kepler.html?altA=600', 'Plus haut, plus lent, réglé à 600 km'],
      keplerGeo: ['sims/kepler.html?altA=35786', 'Plus haut, plus lent, réglé sur le géostationnaire'],
      kepler500: ['sims/kepler.html?altA=500', 'Plus haut, plus lent, réglé à 500 km'],
      vie: ['sims/vie-1a.html', 'La vie de GaindéSat-1A (vrais éléments orbitaux)'],
    };
    const uniforme = 'La seule force est l’attraction de la Terre, dirigée vers son centre O. La 2<sup>e</sup> loi de Newton donne une accélération dirigée vers O : sa composante tangentielle est nulle, donc dv/dt = 0. Le mouvement circulaire est uniforme.';
    const geoCond = `Orbite circulaire dans le plan de l’équateur, parcourue dans le sens de rotation de la Terre, avec une période égale à la période de rotation propre de la Terre (${fr(d2.T0, 0)}${NB}s).`;
    return [
      {
        id: 'bac-s2', short: 'Bac S2', titre: 'Bac S2 2026, exercice 3 : « Gravitation universelle »', bareme: '4 points',
        serie: 'Séries S2, S2A, S4, S5, premier groupe',
        url: 'https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-S2-1ER-GR-26.pdf',
        resume: 'Des ingénieurs africains conçoivent un satellite d’observation, Sahel-Sat, pour suivre le couvert végétal et la sécheresse au Sahel. Il est placé sur une orbite basse à 600 km, puis transféré sur l’orbite géostationnaire pour transmettre les données en continu. Sahel-Sat est un satellite inventé par l’énoncé.',
        data: [['R<sub>T</sub>', `${km(d2.RT)}${NB}km`], ['M<sub>T</sub>', `${sci(d2.MT)}${NB}kg`], ['T<sub>0</sub>', `${fr(d2.T0, 0)}${NB}s`], ['G', `${sci(d2.G)} SI`], ['g<sub>0</sub>', `${fr(d2.g0)} SI`], ['m', `${fr(d2.m, 0)}${NB}kg`], ['h', `${km(d2.h)}${NB}km`]],
        parts: [['3.1', 'L’orbite basse'], ['3.2', 'L’orbite géostationnaire'], ['3.3', 'Le transfert d’orbite']],
        q: [
          { n: '3.1.1', pts: '0,25', ask: 'Montrer que le mouvement du satellite est uniforme (2<sup>e</sup> loi de Newton).', ans: uniforme, sim: SIM.canon, lesson: L.C1 },
          { n: '3.1.2', pts: '0,75', ask: 'Exprimer la vitesse v en fonction de g<sub>0</sub>, R<sub>T</sub> et h, puis la calculer pour h = 600 km.',
            num: { get: s => s.v, unit: 'm/s', label: 'v' },
            ans: s => `g = g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h)² et v²/(R<sub>T</sub> + h) = g, donc v = R<sub>T</sub> √(g<sub>0</sub>/(R<sub>T</sub> + h)) = <b>${sci(s.v)}${NB}m/s</b> (${fr(s.v / 1000, 2)}${NB}km/s).`, sim: SIM.canon, lesson: L.C1 },
          { n: '3.1.3', pts: '1', ask: 'Définir la période T, établir son expression et la calculer ; énoncer et établir la 3<sup>e</sup> loi de Kepler.',
            num: { get: s => s.T, unit: 's', label: 'T' },
            ans: s => `T est la durée d’un tour. T = 2π(R<sub>T</sub> + h)/v = <b>${sci(s.T)}${NB}s</b> (${fr(s.T / 60)}${NB}min). En élevant au carré : T²/r³ = 4π²/(g<sub>0</sub> R<sub>T</sub>²) = ${sci(s.k)}${NB}s²/m³, la même valeur pour tous les satellites de la Terre.`, sim: SIM.kepler600, lesson: L.C2 },
          { n: '3.2.1', pts: '0,5', ask: 'Rappeler les conditions pour qu’un satellite soit géostationnaire.', ans: geoCond, sim: SIM.keplerGeo, lesson: L.C2 },
          { n: '3.2.2', pts: '0,5', ask: 'Déduire de la loi de Kepler l’altitude H de l’orbite géostationnaire et la calculer.',
            num: { get: s => s.H / 1000, unit: 'km', label: 'H' },
            ans: s => `R<sub>T</sub> + H = (g<sub>0</sub> R<sub>T</sub>² T<sub>0</sub>²/4π²)<sup>1/3</sup>, donc H = <b>${fr(s.H / 1000, 0)}${NB}km</b>.`,
            why: () => `Pourquoi le site trouve-t-il ${fr(P.geoAltitude(), 0)}${NB}km ailleurs ? L’énoncé prend R<sub>T</sub> = ${km(d2.RT)}${NB}km et g<sub>0</sub> = ${fr(d2.g0)} ; le moteur du site prend le rayon équatorial (6${NB}378${NB}km) et GM mesuré. Les deux réponses sont justes, chacune avec ses données.`,
            sim: SIM.keplerGeo, lesson: L.C2 },
          { n: '3.3.1', pts: '0,25', ask: 'Établir l’énergie mécanique E<sub>m</sub> en fonction de G, M<sub>T</sub>, m et r.', ans: 'E<sub>m</sub> = ½ m v² − G M<sub>T</sub> m/r, avec v² = G M<sub>T</sub>/r, donc E<sub>m</sub> = −G M<sub>T</sub> m/(2r).', sim: SIM.kepler600, lesson: L.C3 },
          { n: '3.3.2', pts: '0,75', ask: 'Calculer le travail des moteurs pour passer de l’orbite basse à l’orbite géostationnaire.',
            num: { get: s => s.W, unit: 'J', label: 'W', hint: 'Écris par exemple 1,2e10 ou 1,2 × 10^10.' },
            ans: s => `W = ΔE<sub>m</sub> = (G M<sub>T</sub> m/2)(1/r<sub>1</sub> − 1/r<sub>2</sub>), avec r<sub>1</sub> = ${fr(s.r1 / 1000, 0)}${NB}km et r<sub>2</sub> = ${fr(s.r2 / 1000, 0)}${NB}km : E<sub>m1</sub> = ${sci(s.Em1)}${NB}J, E<sub>m2</sub> = ${sci(s.Em2)}${NB}J, donc <b>W = ${sci(s.W)}${NB}J</b>.`, sim: SIM.keplerGeo, lesson: L.C3 },
        ],
        notes: () => [`Avec les constantes de SenSpaceLab, le moteur du site donne à 600${NB}km une période de ${fr(P.period(600) / 60)}${NB}min, une vitesse de ${fr(P.circularSpeed(600), 2)}${NB}km/s et une altitude géostationnaire de ${fr(P.geoAltitude(), 0)}${NB}km. Les écarts viennent des données arrondies de l’énoncé.`],
        solve: () => s2,
      },
      {
        id: 'bac-stidd', short: 'Bac STIDD', titre: 'Bac STIDD 2026, exercice 3 : GAINDESAT-1A', bareme: '4,5 points',
        serie: 'Série STIDD, premier groupe',
        url: 'https://officedubac.sn/wp-content/uploads/2026/06/SCIENCES-PHYSIQUES-1er-gr-2026_STIDD.pdf',
        resume: 'L’énoncé part du premier nanosatellite du Sénégal, GAINDESAT-1A (masse 1 kg), lancé le 16 août 2024, et l’étudie sur une orbite circulaire à 500 km : force de gravitation, vitesse, période, nombre de tours, énergies, puis conditions du géostationnaire.',
        data: [['R<sub>T</sub>', `${km(dt.RT)}${NB}km`], ['g<sub>0</sub>', `${fr(dt.g0)}${NB}m/s²`], ['M<sub>T</sub>', `${sci(dt.MT)}${NB}kg`], ['K', `${sci(dt.K)} SI`], ['m', `${fr(dt.m, 0)}${NB}kg`], ['h', `${km(dt.h)}${NB}km`]],
        parts: [['3.1', 'La force de gravitation'], ['3.3', 'Le mouvement'], ['3.4', 'Les énergies']],
        q: [
          { n: '3.1', pts: '0,5', ask: 'Exprimer la force de gravitation F<sub>H</sub> en fonction de g<sub>0</sub>, h, R<sub>T</sub> et m.', ans: 'F<sub>H</sub> = m g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h)².', sim: SIM.canon5, lesson: L.C1 },
          { n: '3.2', pts: '0,75', ask: 'Calculer le champ g<sub>H</sub> et la force F<sub>H</sub> à 500 km.',
            num: { get: s => s.gH, unit: 'N/kg', label: 'g<sub>H</sub>' },
            ans: s => `g<sub>H</sub> = <b>${fr(s.gH, 2)}${NB}N/kg</b> et, pour m = 1 kg, F<sub>H</sub> = <b>${fr(s.F, 2)}${NB}N</b> : environ ${Math.round(s.gH / dt.g0 * 100)}${NB}% de la valeur au sol.`, sim: SIM.canon5, lesson: L.C1 },
          { n: '3.3.1', pts: '0,25', ask: 'Montrer que le mouvement est uniforme (référentiel géocentrique).', ans: uniforme, sim: SIM.canon5, lesson: L.C1 },
          { n: '3.3.2', pts: '0,5', ask: 'Exprimer la vitesse V et faire l’application numérique.',
            num: { get: s => s.V, unit: 'm/s', label: 'V' },
            ans: s => `V = R<sub>T</sub> √(g<sub>0</sub>/(R<sub>T</sub> + h)) = <b>${sci(s.V)}${NB}m/s</b> (${fr(s.V / 1000, 2)}${NB}km/s).`, sim: SIM.canon5, lesson: L.C4 },
          { n: '3.3.3', pts: '0,25', ask: 'Calculer la période T.',
            num: { get: s => s.T, unit: 's', label: 'T' },
            ans: s => `T = 2π(R<sub>T</sub> + h)/V = <b>${sci(s.T)}${NB}s</b> (${fr(s.T / 60)}${NB}min).`, sim: SIM.kepler500, lesson: L.C4 },
          { n: '3.3.4', pts: '0,5', ask: 'L’énoncé indique une durée de vie de « trois ans environ ». Calculer le nombre approximatif N de tours effectués.',
            num: { get: s => s.N, unit: 'tours', label: 'N', tol: 0.03 },
            ans: s => `Avec les données de l’énoncé : N = Δt/T, avec Δt = 3 ans (3 × 365,25 jours), soit <b>N ≈ ${fr(Math.round(s.N / 10) * 10, 0)}</b> tours.`,
            why: s => `Une question sur l’énoncé : selon CelesTrak, GaindéSat-1A est rentré dans l’atmosphère le 21 janvier 2026, 523${NB}jours après son lancement. Avec la même période, cela fait environ ${fr(Math.round(523 * 86400 / s.T / 10) * 10, 0)} tours. Et un tour n’est pas un passage au-dessus du Sénégal : le satellite ne survole un lieu donné que quelques fois par jour.`,
            sim: SIM.vie, lesson: L.C4 },
          { n: '3.4', pts: '0,25', ask: 'Exprimer l’énergie cinétique en fonction de M<sub>T</sub>, m, K et r, et la calculer.',
            num: { get: s => s.Ek, unit: 'J', label: 'E<sub>c</sub>', hint: 'Écris par exemple 2,9e7.' },
            ans: s => `E<sub>c</sub> = ½ m V² = K M<sub>T</sub> m/(2r) = <b>${sci(s.Ek)}${NB}J</b>.`, sim: SIM.kepler500, lesson: L.C4 },
          { n: '3.5.1', pts: '0,25', ask: 'Comment varie E<sub>p</sub> = −K M<sub>T</sub> m/r avec r ?', ans: 'E<sub>p</sub> est négative et augmente (se rapproche de 0) quand r augmente.', sim: SIM.kepler500, lesson: L.C4 },
          { n: '3.5.2', pts: '0,25', ask: 'Exprimer E<sub>p</sub> en fonction de m, g<sub>0</sub>, R<sub>T</sub> et h.', ans: s => `K M<sub>T</sub> = g<sub>0</sub> R<sub>T</sub>², donc E<sub>p</sub> = −m g<sub>0</sub> R<sub>T</sub>²/(R<sub>T</sub> + h) = ${sci(s.Ep)}${NB}J.`, sim: SIM.kepler500, lesson: L.C4 },
          { n: '3.5.3', pts: '0,5', ask: 'Exprimer l’énergie mécanique E et faire l’application numérique.',
            num: { get: s => s.Em, unit: 'J', label: 'E', hint: 'Elle est négative : écris par exemple -2,9e7.' },
            ans: s => `E = E<sub>c</sub> + E<sub>p</sub> = −m g<sub>0</sub> R<sub>T</sub>²/(2(R<sub>T</sub> + h)) = <b>${sci(s.Em)}${NB}J</b>.`, sim: SIM.kepler500, lesson: L.C4 },
          { n: '3.5.4', pts: '0,5', ask: 'Quelles sont les conditions pour obtenir un satellite géostationnaire ?', ans: geoCond, sim: SIM.keplerGeo, lesson: L.C2 },
        ],
        notes: () => [
          'Les messages de GaindéSat-1A étaient reçus par des stations au sol ouvertes, dont celles de radioamateurs (réseau SatNOGS).',
          `Avec les constantes de SenSpaceLab, le moteur du site donne à 500${NB}km une période de ${fr(P.period(500) / 60)}${NB}min, une vitesse de ${fr(P.circularSpeed(500), 2)}${NB}km/s et une pesanteur de ${fr(P.gravityAt(500), 2)}${NB}m/s².`,
        ],
        solve: () => st,
      },
    ];
  }

  const api = { parseAnswer, judge, sci, exams, KEY };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.GLAnnalesPage = api;

  /* ================================================================ page */
  const app = document.querySelector('[data-annales]');
  const A = root.GLAnnales, P = root.GLPhysics;
  if (!app || !A || !P) return;
  const $ = (s, r = app) => r.querySelector(s);
  const LECON = app.dataset.lecon || 'cours.html';
  const EX = exams(A, P);
  const typo = s => String(s).replace(/ ([:;?!»])/g, NB + '$1').replace(/« /g, '«' + NB);
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const state = Object.assign({ exam: 'bac-s2', cur: {}, done: {} }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } };
  const params = new URLSearchParams(location.search);
  if (params.get('sujet') && EX.some(x => x.id === params.get('sujet'))) state.exam = params.get('sujet');

  const exam = () => EX.find(x => x.id === state.exam) || EX[0];
  const qIndex = () => Math.min(state.cur[state.exam] || 0, exam().q.length - 1);
  const keyOf = (x, q) => `${x.id}:${q.n}`;
  const html = (v, s) => typo(typeof v === 'function' ? v(s) : v);

  function paintList() {
    const x = exam(), i0 = qIndex();
    let part = '';
    $('[data-an-list]').innerHTML = x.q.map((q, i) => {
      const p = x.parts.filter(pp => q.n.startsWith(pp[0])).pop();
      const head = p && p[0] !== part ? (part = p[0], `<li class="an-part" aria-hidden="true">${typo(p[1])}</li>`) : '';
      const st = state.done[keyOf(x, q)] || '';
      return `${head}<li><button type="button" class="gl-rail-item an-qitem" data-q="${i}" ${i === i0 ? 'aria-current="true"' : ''}>
        <span class="an-n">${q.n}</span><span class="an-qtxt">${q.ask.replace(/<[^>]+>/g, '')}</span><span class="an-mark" data-st="${st}">${st === 'ok' ? 'juste' : st === 'seen' ? 'vu' : st === 'try' ? 'essayé' : ''}</span></button></li>`;
    }).join('');
    const n = x.q.filter(q => state.done[keyOf(x, q)] === 'ok' || (state.done[keyOf(x, q)] === 'seen' && !q.num)).length;
    $('[data-an-score]', document).textContent = `${n} sur ${x.q.length} faites`;
    app.querySelectorAll('[data-exam]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.exam === x.id)));
  }

  function paintInspector() {
    const x = exam(), s = x.solve();
    $('[data-an-insp]').innerHTML = `<div class="gl-sheet-grip" data-sheet-grip aria-hidden="true"></div>
      <section class="gl-insp-section"><h2>${typo(x.titre)}</h2><p class="an-meta">${x.serie} · ${x.bareme}</p><p class="an-resume">${typo(x.resume)}</p>
        <p class="an-src"><a href="${x.url}" rel="noopener">Le sujet officiel, Office du Bac (PDF)</a></p></section>
      <section class="gl-insp-section"><h2>Données de l’énoncé</h2><dl class="an-data">${x.data.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="an-small">Les réponses sont calculées avec ces données, pas avec les constantes du site (fonction <code>GLAnnales.${x.id === 'bac-s2' ? 'solveS2' : 'solveSTIDD'}</code>, testée).</p></section>
      <section class="gl-insp-section an-insp-folds"><details class="gl-fold is-last" data-fold="annales.remarques"><summary>Remarques <span class="gl-fold-meta">${x.notes(s).length}</span></summary><div class="gl-fold-body"><ul class="an-notes">${x.notes(s).map(t => `<li>${typo(t)}</li>`).join('')}</ul></div></details></section>`;
  }

  function paintQuestion(focus) {
    const x = exam(), i = qIndex(), q = x.q[i], s = x.solve();
    const k = keyOf(x, q), st = state.done[k];
    const shown = st === 'ok' || st === 'seen';
    const lessonHref = `${LECON}?l=${q.lesson[0]}`;
    $('[data-an-canvas]').innerHTML = `<article class="an-q" data-n="${q.n}">
      <p class="an-q-head"><span class="an-q-n">Question ${q.n}</span><span class="an-q-pts">${q.pts}${NB}pt</span><span class="an-q-of">${i + 1} sur ${x.q.length}</span></p>
      <h2 class="an-q-ask" tabindex="-1" data-an-ask>${typo(q.ask)}</h2>
      ${q.num ? `<form class="an-try" data-an-form autocomplete="off">
          <label class="an-try-l" for="an-input">${q.num.label} =</label>
          <input id="an-input" class="gl-input an-input" inputmode="decimal" data-an-input aria-describedby="an-fb an-hint" placeholder="ta réponse">
          <span class="an-unit">${q.num.unit}</span>
          <button class="btn" type="submit">Vérifier</button>
          <button class="btn btn-line" type="button" data-an-show>Voir le corrigé</button>
          <p class="an-hint" id="an-hint">${typo(q.num.hint || 'Calcule avec les données de l’énoncé (' + (narrow() ? 'bouton i, en haut' : 'panneau de droite') + ').')}</p>
        </form>
        <p class="an-fb" id="an-fb" data-an-fb aria-live="polite"></p>`
        : `<div class="an-try an-try-paper"><p>Une question de rédaction : écris ta réponse sur ton cahier, puis compare.</p><button class="btn" type="button" data-an-show>Voir le corrigé</button></div>`}
      <section class="an-sol" data-an-sol ${shown ? '' : 'hidden'} aria-label="Corrigé">
        <h3>Corrigé SenSpaceLab</h3>
        <p>${html(q.ans, s)}</p>
        ${q.why ? `<p class="an-why">${html(q.why, s)}</p>` : ''}
      </section>
      <nav class="an-go" aria-label="Pour aller plus loin">
        <a class="an-go-a" href="${q.sim[0]}"><svg width="18" height="18" aria-hidden="true"><use href="#i-sims"/></svg><span><b>Rejouer dans la simulation</b>${typo(q.sim[1])}</span></a>
        <a class="an-go-a" href="${lessonHref}"><svg width="18" height="18" aria-hidden="true"><use href="#i-cours"/></svg><span><b>La leçon qui prépare</b>${q.lesson[1]} · ${typo(q.lesson[2])}</span></a>
      </nav>
      <p class="an-next"><button class="btn ${shown ? '' : 'btn-line'}" type="button" data-an-step="1">${i + 1 < x.q.length ? 'Question suivante' : 'Revenir à la première question'} <svg width="16" height="16" aria-hidden="true"><use href="#i-arrow"/></svg></button></p>
    </article>`;
    if (focus) { const t = $('[data-an-input]') || $('[data-an-ask]'); if (t) t.focus({ preventScroll: true }); }
    if (window.GLShell && GLShell.status) GLShell.status('main', `${x.short} · question ${q.n} · corrigé SenSpaceLab, pas un corrigé officiel`);
  }

  function reveal() {
    const x = exam(), q = x.q[qIndex()], k = keyOf(x, q);
    if (state.done[k] !== 'ok') state.done[k] = 'seen';
    save();
    const sol = $('[data-an-sol]'); sol.hidden = false;
    if (window.GLMotion) GLMotion.animate(sol, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 'd4', easing: 'enter' });
    const nb = $('[data-an-step]'); if (nb) nb.classList.remove('btn-line');
    paintList();
  }

  function check() {
    const x = exam(), q = x.q[qIndex()], s = x.solve(), k = keyOf(x, q);
    const v = parseAnswer($('[data-an-input]').value);
    const verdict = judge(v, q.num.get(s), q.num.tol || 0.02);
    const fb = $('[data-an-fb]');
    const MSG = {
      empty: 'Écris un nombre (par exemple 7,5e3 ou 7 500).',
      ok: 'Juste, avec les données de l’énoncé.',
      unit: `Le bon nombre, mais pas dans la bonne unité : la réponse est demandée en ${q.num.unit}.`,
      sign: 'La bonne valeur, mais le signe est faux.',
      order: 'Le bon ordre de grandeur, mais pas encore la valeur : vérifie R<sub>T</sub> + h (en mètres) et tes arrondis.',
      no: 'Pas encore : vérifie la formule et que les distances sont en mètres.',
    };
    fb.innerHTML = typo(MSG[verdict]);
    fb.dataset.v = verdict;
    if (verdict === 'empty') return;
    if (verdict === 'ok') { state.done[k] = 'ok'; reveal(); }
    else if (!state.done[k]) { state.done[k] = 'try'; save(); paintList(); }
  }

  function narrow() { return !!(root.matchMedia && root.matchMedia('(max-width: 1023px)').matches); }
  function go(i, focus = true) {
    const n = exam().q.length;
    state.cur[state.exam] = (i + n) % n; save();
    paintList(); paintQuestion(focus);
  }
  function setExam(id) { state.exam = id; save(); paintList(); paintInspector(); paintQuestion(false); }

  app.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.q) { go(Number(b.dataset.q)); if (innerWidth < 1024) app.dataset.railOpen = 'false'; }
    else if (b.dataset.exam) setExam(b.dataset.exam);
    else if (b.hasAttribute('data-an-show')) reveal();
    else if (b.hasAttribute('data-an-step')) go(qIndex() + 1);
    else if (b.hasAttribute('data-an-prev')) go(qIndex() - 1);
    else if (b.hasAttribute('data-an-next')) go(qIndex() + 1);
  });
  /* phone and tablet: the statement sheet peeks at the bottom; a tap on the sheet opens it half way. « i » opens it half
   * way and lowers it again to its peek: GLInspector does it since the v8 integration. */
  app.addEventListener('click', e => {
    if (!narrow()) return;
    if (e.target.closest('[data-an-insp]') && !e.target.closest('a, button, summary, [data-sheet-grip]') && (app.dataset.sheet || 'peek') === 'peek') { if (window.GLInspector && GLInspector.moveSheet) GLInspector.moveSheet('half', app); else app.dataset.sheet = 'half'; }
  }, true);
  app.addEventListener('submit', e => { if (e.target.matches('[data-an-form]')) { e.preventDefault(); check(); } });

  if (window.GLCommands) {
    GLCommands.register({ id: 'cours.annales-next', title: 'Annales : question suivante', group: 'Actions', keywords: 'bac annales suivante', shortcut: 'j', run: () => go(qIndex() + 1) });
    GLCommands.register({ id: 'cours.annales-prev', title: 'Annales : question précédente', group: 'Actions', keywords: 'bac annales précédente', shortcut: 'k', run: () => go(qIndex() - 1) });
    GLCommands.register({ id: 'cours.annales-s2', title: 'Annales : Bac S2 2026, exercice 3', group: 'Leçons', keywords: 'bac s2 2026 sahel-sat gravitation annales', run: () => setExam('bac-s2') });
    GLCommands.register({ id: 'cours.annales-stidd', title: 'Annales : Bac STIDD 2026, exercice 3', group: 'Leçons', keywords: 'bac stidd 2026 gaindesat annales', run: () => setExam('bac-stidd') });
  }

  paintList(); paintInspector(); paintQuestion(false);
})(typeof self !== 'undefined' ? self : this);
