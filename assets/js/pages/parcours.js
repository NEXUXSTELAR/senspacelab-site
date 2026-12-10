/* SenSpaceLab v7 — parcours.html (lot H, Cours): the 8 paths plus « Juste curieux » (plan §8.2, R6 §10), each an
 * ordered list of lessons drawn from the catalogue below, and the personal logbook (#carnet) built on GLProgress.
 * A lesson of the V1 set opens in the lesson reader (lecon.html?l=<id or code>); the others are written « en préparation »
 * without a link. Durations are those of the programme (R6 §8). Reset asks for confirmation inside the page.
 * Pure parts (CATALOGUE, PATHS, pathInfo) are exported for tests/unit/pages-apprendre.test.js. */
(function (root) {
  'use strict';
  // code: [title, minutes, id (stable lesson id when known, else the code)]
  const CATALOGUE = {
    A1: ['L’espace est tout près', 10], A2: ['Le jour sans ombre', 12], A3: ['Pourquoi l’hivernage ?', 12],
    A4: ['Les couleurs que l’œil ne voit pas', 12], A5: ['Flotter, ce n’est pas l’absence de poids', 10],
    A6: ['La fusée pousse sur ses gaz, pas sur l’air', 12], A7: ['Trois cercles pour te trouver', 10],
    A8: ['Lire un vrai message de satellite', 12], A9: ['Phases, croissant et éclipse du 6 février 2027', 12],
    B1: ['Orbiter, c’est tomber en ratant la Terre', 15], B2: ['Plus haut, plus lent', 15, 'plus-haut-plus-lent'],
    B3: ['Trente-six minutes de nuit à chaque tour', 15, 'ombre-terre'], B4: ['Ondes radio : fréquence, longueur d’onde, antenne', 15, 'ondes-antenne'],
    B5: ['Un pixel, c’est combien de mètres au sol ?', 15, 'pixel-sol'], B6: ['Le NDVI : voir pousser le mil depuis l’espace', 15, 'ndvi'],
    B7: ['Vie et mort de GaindéSat-1A', 15, 'vie-1a'],
    C1: ['Gravitation universelle et vitesse de satellisation', 30, 'gravitation'], C2: ['Troisième loi de Kepler et orbite géostationnaire', 30, 'kepler-geostationnaire'],
    C3: ['Énergie d’un satellite et changement d’orbite', 30, 'energie-orbite'], C4: ['L’exercice STIDD 2026, lu par un ingénieur', 35, 'stidd-2026'],
    C5: ['Fusée : composition des vitesses et Tsiolkovski', 30, 'fusee-tsiolkovski'], C6: ['De la cellule photoélectrique au panneau solaire', 25, 'cellule-panneau'],
    C7: ['Circuits oscillants et réception radio', 25, 'circuit-oscillant'], C8: ['Bases deux et seize, et le vrai message de 1A', 25, 'bases-message'],
    D1: ['Éléments orbitaux, TLE et SGP4', 45, 'elements-tle-sgp4'], D2: ['J2 et orbite héliosynchrone', 45, 'j2-heliosynchrone'],
    D3: ['Géométrie de visibilité et passages', 40, 'visibilite-passages'], D4: ['Le bilan de liaison, ligne par ligne', 60, 'bilan-liaison'],
    D5: ['Doppler et suivi d’un passage', 40, 'doppler-passage'], D6: ['Bilan d’énergie et angle β', 45, 'energie-beta'], D7: ['Dimensionner la batterie', 40, 'batterie'],
    D8: ['Télédétection quantitative', 50, 'teledetection-quantitative'], D9: ['Trames réelles de GaindéSat-1A', 60, 'trames-reelles-1a'], D10: ['Thermique d’un CubeSat', 45, 'thermique-cubesat'],
    D11: ['ADCS : savoir où l’on pointe', 60, 'adcs-pointage'], D12: ['Décroissance orbitale et activité solaire', 45, 'decroissance'],
    D13: ['Chaîne de traitement d’une image', 45, 'chaine-image'],
    E1: ['Ingénierie système : exigences, budgets, marges, revues', 60, 'ingenierie-systeme'], E2: ['GaindéSat-1A de bout en bout', 60, 'gaindesat-1a-bout-en-bout'],
    E3: ['Segment sol : stations, réseau, capacité', 45, 'segment-sol'], E4: ['Constellations et revisite', 60, 'constellations-revisite'], E5: ['Collecte de données au sol', 45, 'stocker-retransmettre'],
    E6: ['AIS spatial et pêches', 45, 'ais-peche'], E7: ['Du besoin à l’impact mesuré', 60, 'besoin-impact'], E8: ['Fin de vie, débris et règles', 30, 'fin-de-vie'],
    E9: ['Atelier de recherche : données, méthodes, sujets', 60, 'atelier-recherche'],
  };
  /** Lessons written in this version: all 46 (cours.js, cours-b.js, then cours-c, -d1, -d2, -e1, -e2 added on 7/12/2026). */
  const AVAILABLE = new Set(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7',
    'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13',
    'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9']);
  const ANNALES = { 'bac-s2': ['Annale : Bac S2 2026, exercice 3, question par question', 40], 'bac-stidd': ['Annale : Bac STIDD 2026, exercice 3, question par question', 40] };
  const PATHS = {
    college: 'A1,A2,A5,A6,A7,A8,A4,A3,A9', lycee: 'A1,B1,B2,B3,B4,B5,B6,B7', terminale: 'C1,C2,C3,C5,C6,C7,C8,annale:bac-s2',
    stidd: 'B1,B2,C1,C4,annale:bac-stidd', universite: 'D1,D2,D3,D4,D6,D8,D9,D12', agence: 'D4,D9,D11,E1,E2,E3,E4,E7',
    chercheur: 'D1,D2,D8,D12,D13,E9', curieux: 'A1,A5,B7,A9',
  };
  /** steps of a path string -> [{ code, title, min, ready, href }] ; lecon = base URL of the lesson reader. */
  function pathInfo(path, lecon = 'lecon.html', available = AVAILABLE) {
    return path.split(',').map(s => s.trim()).filter(Boolean).map(code => {
      if (code.startsWith('annale:')) {
        const id = code.slice(7), a = ANNALES[id];
        return { code: 'Bac', title: a[0], min: a[1], ready: true, href: `annales.html?sujet=${id}`, kind: 'annale' };
      }
      const c = CATALOGUE[code];
      if (!c) throw new Error('parcours: unknown lesson ' + code);
      return { code, title: c[0], min: c[1], ready: available.has(code), href: available.has(code) ? `${lecon}?l=${c[2] || code}` : null, kind: 'lecon' };
    });
  }
  const minutes = steps => steps.reduce((t, s) => t + s.min, 0);
  const api = { CATALOGUE, AVAILABLE, ANNALES, PATHS, pathInfo, minutes };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.GLParcours = api;

  /* ================================================================ page */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const NB = ' ';
  const typo = s => String(s).replace(/ ([:;?!])/g, NB + '$1');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const head = $('[data-lecon]');
  const LECON = (head && head.dataset.lecon) || 'lecon.html';
  const dur = m => m < 60 ? `${m}${NB}min` : `${Math.floor(m / 60)}${NB}h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;

  $$('[data-pc-path]').forEach(ol => {
    const steps = pathInfo(ol.dataset.pcPath, LECON);
    ol.innerHTML = steps.map((s, i) => `<li class="pc-step${s.ready ? '' : ' is-later'}"><span class="pc-n">${String(i + 1).padStart(2, '0')}</span>
      <span class="pc-code">${s.code}</span>
      ${s.href ? `<a class="pc-step-t" href="${s.href}">${esc(typo(s.title))}</a>` : `<span class="pc-step-t">${esc(typo(s.title))}</span>`}
      <span class="pc-min">${s.ready ? dur(s.min) : 'en préparation'}</span></li>`).join('');
    const ready = steps.filter(s => s.ready);
    const sum = document.createElement('p'); sum.className = 'pc-sum';
    sum.textContent = `${steps.length} étapes · ${ready.length} prêtes · environ ${dur(minutes(ready))} pour les étapes prêtes`;
    ol.before(sum);
  });

  /* ---------------------------------------------------------------- carnet (GLProgress, format v6 unchanged) */
  const P = root.GLProgress;
  if (!P || !$('[data-carnet]')) return;
  const fr = new Intl.NumberFormat('fr-FR');
  const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  // Challenge ids and names copied from the source of each page (src/assets/js/sims/*.js, src/assets/js/pages/atelier.js).
  const SIMS = [
    { id: 'canon', name: 'Le canon de Newton', href: 'sims/canon-newton.html', ch: { bamako: 'Bamako', orbit: 'tour de la Terre', escape: 'libération' } },
    { id: 'kepler', name: 'Plus haut, plus lent', href: 'sims/kepler.html', ch: { quinze: '15 tours par jour', geo: 'géostationnaire', loi: '3e loi de Kepler' } },
    { id: 'gaindesat', name: 'Suis GaindéSat-1A', href: 'sims/gaindesat.html', ch: { pass: 'passage au-dessus de ta ville', signal: 'signal en ville', fall: 'chute mesurée' } },
    { id: 'energie', name: 'Soleil et batterie', href: 'sims/energie.html', ch: { eclipse: 'éclipses', radio: 'radio en continu', sobre: 'sobriété' } },
    { id: 'fusee', name: 'Construis ta fusée', href: 'sims/fusee.html', ch: { un: 'un étage', deux: 'deux étages', leger: 'fusée légère' } },
    { id: 'signal', name: 'Le signal arrive-t-il ?', href: 'sims/signal.html', ch: { seuil: 'seuil au calme', ville: 'seuil en ville', doppler: 'effet Doppler' } },
    { id: 'gps', name: 'Comment marche le GPS', href: 'sims/gps.html', ch: { trois: '3 cercles', deux: '2 satellites', horloge: 'erreur d’horloge' } },
    { id: 'decodeur', name: 'Décode un vrai message', href: 'sims/decodeur.html', ch: { tension: 'tension', nom: 'nom caché', ax25: 'indicatif AX.25' } },
    { id: 'atelier', name: 'Atelier : ton satellite', href: 'atelier.html', total: 4, ch: { premiere: 'première mission', parfaite: 'tout au vert', 'camera-1u': 'caméra en 1U', fiche: 'fiche de mission' } },
  ];
  const totalOf = s => s.total || 3;
  const stored = () => { try { return JSON.parse(P.export()); } catch (e) { return { done: {}, xp: 0 }; } };

  function paintCarnet() {
    const dates = stored().done || {};
    let total = 0, finished = 0;
    $('[data-c-rows]').innerHTML = SIMS.map(s => {
      const ids = P.doneFor(s.id), max = totalOf(s), n = Math.min(max, ids.length);
      total += n; if (n === max && s.id !== 'atelier') finished++;
      const last = ids.map(id => dates[`${s.id}:${id}`]).filter(Boolean).sort().pop();
      const names = ids.map(id => s.ch[id] || `défi « ${id} »`);
      const dots = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
      return `<tr><td><a href="${s.href}">${esc(typo(s.name))}</a></td><td><span class="sim-progress" role="img" aria-label="${n} sur ${max}">${dots}</span></td><td class="ch-list">${names.length ? esc(names.join(', ')) : '—'}</td><td class="n">${last ? day.format(new Date(last)) : '—'}</td></tr>`;
    }).join('');
    $('[data-c-xp]').textContent = fr.format(P.xp);
    $('[data-c-done]').textContent = total;
    $('[data-c-sims]').textContent = finished;
    $('[data-c-confirm-n]').textContent = P.count();
    $('[data-c-reset]').disabled = P.count() === 0 && P.xp === 0;
  }
  const say = t => { $('[data-c-msg]').textContent = t; };
  $('[data-c-export]').addEventListener('click', () => {
    const blob = new Blob([P.export()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `senspacelab-carnet-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('Carnet téléchargé : garde ce fichier pour le montrer à ton professeur.');
  });
  const box = $('[data-c-confirm]'), resetBtn = $('[data-c-reset]');
  const openConfirm = open => { box.hidden = !open; resetBtn.setAttribute('aria-expanded', String(open)); if (open) $('[data-c-no]').focus(); };
  resetBtn.addEventListener('click', () => { say(''); openConfirm(box.hidden); });
  $('[data-c-no]').addEventListener('click', () => { openConfirm(false); resetBtn.focus(); });
  $('[data-c-yes]').addEventListener('click', () => { P.reset(); openConfirm(false); say('Carnet effacé : tu repars de zéro.'); });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { openConfirm(false); resetBtn.focus(); } });
  paintCarnet();
  P.on(paintCarnet);
})(typeof self !== 'undefined' ? self : this);
