/* SenSpaceLab v8 — engineer lessons E1 to E5 (palier E « Ingénieur et agence »). Classic script: adds its lessons to
 * window.GL_COURS (contract docs/v7/contrats.md §12, schema docs/v7/R6_cours_enrichis.md §9.2, same pattern as
 * data/cours-b.js). Loaded after data/cours.js and data/cours-b.js. Journal: docs/journal_cours-e1.md.
 *   E1 ingenierie-systeme         exigences, marges, vérification, revues          widget reqMargin
 *   E2 gaindesat-1a-bout-en-bout  retour d'expérience, faits publics seulement      widget frise1a
 *   E3 segment-sol                stations, capacité de descente, rendement         widget reseauSol
 *   E4 constellations-revisite    un plan ou plusieurs plans, attente maximale      widget walker
 *   E5 stocker-retransmettre      capteurs au sol, mémoire de bord, latence         widget stockage
 * No number with a unit is typed in a text: every value is { calc } of a tested engine (GLIng of js/core/ingenierie.js,
 * GLMission, GLPhysics, GLDecay) or the text carries its sources (ids of GL_SOURCES, two added by data/sources-e1.js).
 * Decisions write real fields of GLMission.defaults(). French typography is applied once at load by typo(). */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => (typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’'));
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'nom', 'public']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'libelles' || key === 'questionsOuvertes' || key === 'glossaire' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'url') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }

  const PALIERS = [{ id: 'E', nom: 'Ingénieur et agence', public: 'Ingénieurs, chercheurs, doctorants' }];
  const FILIERES = [
    { id: 'ORB', nom: 'Orbites' }, { id: 'COM', nom: 'Communications' }, { id: 'BRD', nom: 'Bord et données' }, { id: 'SYS', nom: 'Système et opérations' },
  ];
  const REGIONS = 'dakar|thies|diourbel|fatick|kaolack|kaffrine|kolda|kedougou|louga|matam|saintlouis|sedhiou|tambacounda|ziguinchor';
  const DM = (pick, over = {}, preset = null) => ({ fn: 'GLIng.designMetrics', args: preset ? [over, preset] : [over], pick });
  const SF = (pick, o, mul) => Object.assign({ fn: 'GLIng.storeForward', args: [Object.assign({ sensor: 'bakel', stations: ['dakar'], sensors: 200, bytesPerMsg: 40, periodH: 1, ant: 'fixed', env: 'city' }, o || {})], pick }, mul ? { mul } : {});

  const COURS = [
    /* ============================================================== E1 */
    {
      id: 'ingenierie-systeme', code: 'E1', palier: 'E', filiere: 'SYS', etage: 'sol',
      titre: 'Ingénierie système : exigences, budgets, marges, revues',
      accroche: 'Une mission se juge sur des phrases écrites avant le premier boulon : les exigences. Comment écrire une exigence qu’un calcul ou un essai peut vérifier ?',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'visibilite-passages', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Passer d’un besoin flou à une exigence mesurable', 'Calculer une marge relative et lire un verdict « tient, limite, échec »', 'Dire quelle méthode vérifie une exigence et à quelle revue on la présente'],
      programme: [], statut: 'reel',
      vals: {
        rb: { calc: { fn: 'GLMission.defaults', args: [], pick: 'radio.rb' }, unite: 'bit/s', fmt: 'int', label: 'Débit de descente du satellite par défaut de l’Atelier' },
        down: { calc: DM('downMBPerDay'), unite: 'Mo par jour', digits: 3, label: 'Données descendues par jour, satellite par défaut' },
        down48: { calc: DM('downMBPerDay', { radio: { rb: 4800 } }), unite: 'Mo par jour', digits: 3, label: 'Même satellite, débit doublé' },
        minEl: { calc: DM('linkMinElDeg'), unite: '°', digits: 0, label: 'Élévation où la liaison commence à passer' },
        minEl48: { calc: DM('linkMinElDeg', { radio: { rb: 4800 } }), unite: '°', digits: 0, label: 'Même élévation, débit doublé' },
        seuil: { calc: { fn: 'GLIng.limitPct', args: [] }, unite: '%', digits: 0, label: 'Marge minimale pour « tient » (choix du site, comme l’Atelier)' },
      },
      moment: { date: '2025-11-26', texte: 'Le Soleil décrit les essais d’un CubeSat sénégalais : vibrations, chaleur, vide, radiofréquence. Chaque essai répond à une exigence écrite des mois plus tôt.', question: 'Qui a décidé de ce qu’il fallait vérifier, et comment ?', src: ['1b-serie2'] },
      ecrans: [
        { type: 'manip', widget: 'reqMargin', params: { target: 0.15, rb: 2400 }, titre: 'Une exigence, une métrique, un verdict',
          consigne: 'Règle le seuil de l’exigence, puis change le débit : le calcul de l’Atelier juge.',
          texte: { decouverte: 'Une exigence dit ce que le satellite doit faire, avec un nombre. Le calcul dit s’il le fait.', lycee: 'La barre est la valeur calculée par l’Atelier ; le trait est le seuil de l’exigence. L’écart entre les deux, rapporté au seuil, est la marge.', ingenieur: 'Métrique dataDownPerDayMB de GLReq, calculée par GLMission.evaluate (passages simulés sur quatre jours, liaison au-dessus de l’élévation où la marge radio est positive). Verdict : échec si la marge est négative, limite sous {seuil}, tient au-delà.' } },
        { type: 'pari', q: 'Tu doubles le débit de descente du satellite. La quantité de données descendue chaque jour…', ok: 2,
          options: [['double aussi.', 'Le débit double, mais chaque bit reçoit moitié moins d’énergie : la liaison ne passe plus qu’assez haut dans le ciel, et les passages utiles raccourcissent.'], ['ne change pas.', 'Elle change un peu : regarde la barre quand tu passes d’un débit à l’autre.'], ['augmente, mais bien moins que le double.', '']] },
        { type: 'revele', widget: 'reqMargin', params: { target: 0.15, rb: 2400, sweep: [2400, 4800] },
          texte: 'À {rb}, la liaison passe au-dessus de {minEl} d’élévation et le satellite descend {down}. Avec un débit doublé, il faut monter au-dessus de {minEl48} : il descend {down48}. Une exigence de débit ne suffit pas, il faut écrire l’exigence sur ce que l’utilisateur reçoit.' },
        { type: 'formule', widget: 'reqMargin', params: { target: 0.15, rb: 2400 },
          f: ['marge relative = (valeur calculée − seuil) ÷ seuil = ', { v: 'marginPct', digits: 0, unite: '%' }],
          moteur: 'GLIng.marginRel',
          texte: { decouverte: 'Une marge positive : l’exigence tient. Négative : elle échoue.', lycee: 'Pour une exigence « au plus » (une attente, une masse), on inverse : (seuil − valeur) ÷ seuil.', ingenieur: 'Même définition que GLReq.check, qui juge les exigences du Studio et des fiches de missions. Le seuil de « limite » est un choix du site, affiché comme tel.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Budget de données du satellite par défaut de l’Atelier : ce qu’il produit contre ce qu’il descend.', etapes: [
          { label: 'Minutes de liaison utile par jour', calc: DM('minutesPerDay'), unite: 'min', digits: 1 },
          { label: 'Données descendues par jour', calc: DM('downMBPerDay'), unite: 'Mo', digits: 3 },
          { label: 'Données produites par la caméra par jour', calc: DM('needMBPerDay'), unite: 'Mo', digits: 2 },
          { label: 'Rapport descendu ÷ produit', calc: DM('dataRatio'), unite: '', digits: 3 }] },
        { type: 'exercice', enonce: 'Parmi ces phrases, laquelle est une exigence vérifiable ?',
          options: ['« Le satellite doit être performant pour les agriculteurs. »', '« Le satellite doit descendre au moins 0,15 Mo de données par jour vers la station de Dakar. »', '« Le satellite doit utiliser la meilleure antenne possible. »'], ok: 1,
          explication: 'Elle porte une grandeur, un seuil et un lieu : un calcul ou un essai peut dire oui ou non. « Performant » et « la meilleure » ne se mesurent pas ; elles décrivent un besoin, pas une exigence.' },
        { type: 'exercice', id: 'marge015', enonce: 'Exigence : « descendre au moins 0,15 Mo par jour vers Dakar ». Le satellite par défaut de l’Atelier descend {down}. Quelle est la marge relative, en % ?',
          reponse: { calc: { fn: 'GLIng.marginRel', args: [{ calc: DM('downMBPerDay') }, 0.15, 'high'], mul: 100 }, unite: '%', digits: 1, tol: { abs: 1 } },
          indices: [{ si: 'signe', texte: 'La valeur calculée est sous le seuil : la marge est négative.' }, { si: 'faux', texte: 'Fais (valeur − seuil) ÷ seuil, puis multiplie par 100.' }],
          correction: 'La marge est négative : l’exigence échoue. Pour la tenir, il faut une meilleure antenne au sol, une autre station ou une autre orbite, pas forcément un débit plus haut.' },
        { type: 'cheznous', titre: 'Vérifier, et présenter en revue',
          texte: 'Le manuel d’ingénierie système de la NASA retient quatre méthodes pour vérifier une exigence : l’analyse, la démonstration, l’inspection et l’essai. Il place les revues de conception préliminaire (PDR) à la fin de la phase B et les revues de conception détaillée (CDR) dans la phase C. Les essais en vibrations, en chaleur et sous vide décrits pour un CubeSat sénégalais sont des vérifications par essai.',
          sources: ['nasa-seh-verif', 'nasa-seh-cycle', '1b-serie2'], liens: [['Ouvrir l’Atelier, onglet Revue', 'atelier.html?t=blank']] },
        { type: 'studio', decision: 'delai' },
      ],
      decisions: [{ id: 'delai', champ: 'latencyH', etiquette: 'Attente maximale', type: 'choice', valeurs: [6, 12, 18, 24], unite: 'h', defaut: 12,
        question: 'Écris ta première exigence chiffrée : l’attente maximale entre deux contacts avec ta station. L’Atelier ajoute alors le contrôle « Délai » et la juge.',
        consequences: [{ label: 'Plus longue attente calculée, satellite par défaut', calc: DM('maxGapH'), unite: 'h', digits: 1 },
          { label: 'Marge relative de ton exigence', calc: { fn: 'GLIng.marginRel', args: [{ calc: DM('maxGapH') }, '$value', 'low'], mul: 100 }, unite: '%', digits: 0 }],
        aussi: ['ground.stations'], controles: ['liaison', 'donnees'], gabarit: 'Attente maximale {value}, parce que…' }],
      sims: [{ href: 'atelier.html?t=blank', label: 'Ouvrir l’Atelier' }],
      annales: [], donnees: [],
      glossaire: [['exigence', 'Phrase qui dit ce que le système doit faire, avec une grandeur et un seuil vérifiables.'], ['marge', 'Écart entre ce que le système fait et ce que l’exigence demande, rapporté au seuil.'], ['PDR, CDR', 'Revues de conception préliminaire et détaillée : on y montre que les exigences seront tenues.']],
      questionsOuvertes: ['Quelle marge garder sur le budget de données d’un CubeSat dont la station est en ville, quand le bruit radio n’a jamais été mesuré sur place ?'],
      rappel: { q: 'Une exigence vérifiable contient…', ok: 0, options: ['une grandeur, un seuil et une méthode pour le vérifier', 'un adjectif qui décrit la qualité voulue', 'le nom du fournisseur'] },
      sources: ['nasa-seh-verif', 'nasa-seh-cycle', '1b-serie2'],
    },

    /* ============================================================== E2 */
    {
      id: 'gaindesat-1a-bout-en-bout', code: 'E2', palier: 'E', filiere: 'SYS', etage: 'leo',
      titre: 'GaindéSat-1A de bout en bout : retour d’expérience',
      accroche: 'Relire une vraie mission comme une revue après vol : ce qui est publié, ce qu’on peut recalculer, et ce qu’on ne sait pas.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'vie-1a', force: 'conseille' }, { id: 'decroissance', force: 'conseille' }],
      objectifs: ['Séparer les faits publiés, les recalculs et les inconnues d’une mission réelle', 'Lire les éléments orbitaux et les mesures publiques de GaindéSat-1A', 'Comparer la reconstitution de l’Atelier à une variante améliorée'],
      programme: [], statut: 'reel',
      vals: {
        jours: { calc: { fn: 'GLIng.daysBetween', args: ['2024-08-16', '2026-01-21'] }, unite: 'jours', fmt: 'int', label: 'Du lancement à la fin de mission' },
        nTle: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'count' }, unite: 'TLE', fmt: 'int', label: 'Éléments orbitaux du jeu de données' },
        alt0: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'firstAlt' }, unite: 'km', digits: 0, label: 'Altitude moyenne au premier TLE' },
        alt1: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'lastAlt' }, unite: 'km', digits: 0, label: 'Altitude moyenne au dernier TLE' },
        rev0: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'firstRev' }, unite: '', fmt: 'int', label: 'Compteur de révolutions, premier TLE' },
        rev1: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'lastRev' }, unite: '', fmt: 'int', label: 'Compteur de révolutions, dernier TLE' },
        nBal: { calc: { fn: 'GLIng.beaconSummary', args: ['$GL_BEACONS'], pick: 'count' }, unite: 'mesures', fmt: 'int', label: 'Mesures de tension publiées' },
        vMin: { calc: { fn: 'GLIng.beaconSummary', args: ['$GL_BEACONS'], pick: 'vMin' }, unite: 'V', digits: 2, label: 'Tension de batterie la plus basse publiée' },
        vMax: { calc: { fn: 'GLIng.beaconSummary', args: ['$GL_BEACONS'], pick: 'vMax' }, unite: 'V', digits: 2, label: 'Tension de batterie la plus haute publiée' },
      },
      moment: { date: '2026-01-21', texte: 'GaindéSat-1A, premier satellite du Sénégal, rentre dans l’atmosphère. Sa mission s’achève après dix-sept mois de vol.', question: 'Que peut-on apprendre de cette mission avec les seules données publiques ?', src: ['fin-mission', 'celestrak'] },
      ecrans: [
        { type: 'manip', widget: 'frise1a', params: {}, titre: 'La mission sur une frise',
          consigne: 'Fais glisser la date du lancement à la rentrée. Lis l’altitude et les mesures de batterie publiées.',
          texte: { decouverte: 'La courbe montre l’altitude du satellite. Les points sont des mesures envoyées par le satellite et captées par des stations ouvertes.', lycee: 'L’altitude vient des éléments orbitaux publiés ; les points sont des tensions de batterie décodées par des stations du réseau ouvert SatNOGS.', ingenieur: 'Altitude moyenne tirée du mouvement moyen de chaque TLE (GLDecay.series) ; tensions décodées des balises publiques. Aucun budget de bord n’est publié : la frise ne montre que des mesures.' } },
        { type: 'pari', q: 'Parmi ces informations sur GaindéSat-1A, laquelle a été publiée ?', ok: 0,
          options: [['La date de fin de mission et l’ordre de grandeur du coût.', ''], ['Le nombre de passages utiles par jour au-dessus de la station de Diamniadio.', 'Aucune source publique ne le donne : on peut seulement le recalculer avec des hypothèses.'], ['Le volume de données descendu chaque jour.', 'Ce chiffre n’est pas publié. Le site le recalcule avec des hypothèses, et le dit.']] },
        { type: 'revele', widget: 'frise1a', params: { sweep: true },
          texte: 'Publié : le lancement, la rentrée, l’objectif (eau, météo, sécurité aérienne), les balises posées à Diamniadio puis au lac de Guiers, l’ordre de grandeur du coût. Mesuré par des réseaux ouverts : {nTle} éléments orbitaux, de {alt0} à {alt1}, et {nBal} tensions de batterie, entre {vMin} et {vMax}. Non publié : le bilan d’énergie, le bilan de liaison réel, le volume de données reçu, les anomalies.' },
        { type: 'formule', widget: 'frise1a', params: {},
          f: ['h = (GM ÷ n²)^(1/3) − R_T = ', { v: 'alt', digits: 0, unite: 'km' }],
          moteur: 'GLDecay.meanAltitude',
          texte: { decouverte: 'Plus le satellite fait de tours par jour, plus il est bas.', lycee: 'n est le nombre de tours par jour lu dans le TLE, converti en radians par seconde.', ingenieur: 'Altitude moyenne au-dessus du rayon équatorial, orbite supposée circulaire : un écart de quelques kilomètres avec une altitude publiée vient de ce choix de rayon.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Reconstitution dans l’Atelier, avec les hypothèses écrites du gabarit GaindéSat-1A (station de Dakar, antenne fixe, en ville).', etapes: [
          { label: 'Passages exploitables par jour', calc: DM('passesPerDay', {}, 'gaindesat-1a'), unite: 'passages', digits: 1 },
          { label: 'Minutes de liaison par jour', calc: DM('minutesPerDay', {}, 'gaindesat-1a'), unite: 'min', digits: 1 },
          { label: 'Capacité de descente par jour', calc: { fn: 'GLIng.designMetrics', args: [{}, 'gaindesat-1a'], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko', digits: 0 },
          { label: 'Plus longue attente entre deux contacts', calc: DM('maxGapH', {}, 'gaindesat-1a'), unite: 'h', digits: 1 }] },
        { type: 'exercice', id: 'tours1a', enonce: 'Le premier TLE du jeu porte le compteur de révolutions {rev0}, le dernier {rev1}. Combien de tours de la Terre GaindéSat-1A a-t-il faits entre les deux ?',
          reponse: { calc: { fn: 'GLIng.tleSummary', args: ['$GL_TLES'], pick: 'revs' }, unite: 'tours', fmt: 'int', tol: { abs: 2 } },
          indices: [{ si: 'faux', texte: 'Soustrais les deux compteurs. Le compteur de la ligne 2 repart à zéro après 99 999 : ici il ne l’a pas fait.' }],
          correction: 'Le compteur est publié avec chaque TLE : c’est un fait mesuré, pas un calcul du site.' },
        { type: 'exercice', enonce: 'Pour la revue, lequel de ces énoncés est un recalcul et non un fait publié ?',
          options: ['GaindéSat-1A a été lancé le 16 août 2024.', 'GaindéSat-1A passait environ deux fois par jour au-dessus de Dakar avec une antenne fixe.', 'Une balise de collecte a été posée au lac de Guiers.'], ok: 1,
          explication: 'Ce nombre de passages sort de la simulation de l’Atelier, avec ses hypothèses (orbite circulaire, élévation minimale, antenne). Dans un retour d’expérience, il s’écrit « recalculé », avec la liste des hypothèses.', sources: ['lancement', 'sensat-balise-2025'] },
        { type: 'cheznous', titre: 'Ce que disent les sources',
          texte: 'GaindéSat-1A est un CubeSat 1U conçu avec le Centre spatial universitaire de Montpellier, lancé le 16 août 2024 depuis Vandenberg. Il devait relever les stations de mesure de la DGPRE et renvoyer les données au centre de contrôle de Diamniadio. Des balises de collecte ont été posées à Diamniadio, puis au lac de Guiers. La mission s’est achevée le 21 janvier 2026 ; son coût est donné autour de 700 millions de FCFA, formation et station comprises. Son système d’attitude, son bilan d’énergie et le volume de données reçu ne sont pas publiés.',
          sources: ['lancement', 'gunter', 'ndarinfo-2024', 'sensat-balise-2025', 'esp-sensat', 'fin-mission'], liens: [['Rejouer la vie de GaindéSat-1A', 'sims/vie-1a.html'], ['Le récit de la mission', 'gaindesat-1a.html']] },
        { type: 'studio', decision: 'stations-1a' },
      ],
      decisions: [{ id: 'stations-1a', champ: 'ground.stations', etiquette: 'Stations', type: 'multi', valeurs: 'GLMission.PLACES', defaut: ['dakar'], preset: 'gaindesat-1a',
        question: 'Version améliorée : ouvre la reconstitution de GaindéSat-1A et choisis ses stations. Une station par région aurait-elle changé quelque chose ?',
        consequences: [{ label: 'Capacité de descente par jour', calc: { fn: 'GLIng.stationsCapacity', args: ['$value', { preset: 'gaindesat-1a' }], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko', digits: 0 },
          { label: 'Plus longue attente entre deux contacts', calc: { fn: 'GLIng.stationsCapacity', args: ['$value', { preset: 'gaindesat-1a' }], pick: 'maxGapH' }, unite: 'h', digits: 1 }],
        aussi: ['ground.ant'], controles: ['donnees', 'liaison'], gabarit: 'Stations {value}, parce que…' }],
      sims: [{ href: 'sims/vie-1a.html', label: 'Ouvrir La vie de GaindéSat-1A' }],
      annales: [], donnees: ['GL_TLES', 'GL_BEACONS'],
      glossaire: [['retour d’expérience', 'Relecture d’une mission terminée : ce qui a marché, ce qui a manqué, ce qu’on ferait autrement.'], ['TLE', 'Deux lignes de texte publiées qui décrivent l’orbite d’un objet à une date.']],
      questionsOuvertes: ['Une station par région aurait-elle changé le volume de données reçu ? Il faudrait connaître le volume réellement reçu à Diamniadio pour le dire.', 'Que faire d’une mémoire de bord pleine quand la station ne voit pas le satellite pendant une demi-journée ?', 'Quel essai au sol aurait montré qu’un capteur renvoyait une valeur hors plage ?'],
      rappel: { q: 'Dans un retour d’expérience, un nombre recalculé par un modèle…', ok: 1, options: ['vaut un fait publié', 's’écrit avec ses hypothèses, à part des faits', 'ne doit jamais apparaître'] },
      sources: ['lancement', 'fin-mission', 'celestrak', 'satnogs', 'gunter', 'ndarinfo-2024', 'sensat-balise-2025', 'esp-sensat'],
    },

    /* ============================================================== E3 */
    {
      id: 'segment-sol', code: 'E3', palier: 'E', filiere: 'COM', etage: 'sol',
      titre: 'Segment sol : stations, réseau, capacité de vidage',
      accroche: 'Une station de plus, c’est des données en plus. Combien, exactement, quand le pays tient presque entier dans le cercle de visibilité d’une seule station ?',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'visibilite-passages', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Décrire la chaîne d’une station : antenne, préamplificateur, récepteur, logiciel', 'Calculer la capacité de descente d’un réseau de stations', 'Expliquer le rendement décroissant des stations proches'],
      programme: [], statut: 'reel',
      vals: {
        r10: { calc: { fn: 'GLPhysics.footprintRadiusKm', args: [500, 10] }, unite: 'km', digits: 0, label: 'Rayon de visibilité au sol à 10°, 500 km' },
        rLink: { calc: { fn: 'GLPhysics.footprintRadiusKm', args: [500, { calc: DM('linkMinElDeg') }] }, unite: 'km', digits: 0, label: 'Rayon où la liaison passe, antenne fixe en ville' },
        c1: { calc: { fn: 'GLIng.stationsCapacity', args: ['dakar'], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0, label: 'Capacité, Dakar seule' },
        c14: { calc: { fn: 'GLIng.stationsCapacity', args: [REGIONS], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0, label: 'Capacité, quatorze capitales régionales' },
      },
      moment: { date: '2024-08-26', texte: 'Seneweb présente l’équipe du programme spatial : la station de réception de GaindéSat-1A est au centre de contrôle de Diamniadio.', question: 'Une seule station suffit-elle pour un satellite qui ne passe que quelques minutes ?', src: ['esp-sensat'] },
      ecrans: [
        { type: 'manip', widget: 'reseauSol', params: { stations: ['dakar'] }, titre: 'Un réseau de stations sur la carte',
          consigne: 'Touche les capitales régionales pour y poser une station. Regarde la capacité et la plus longue attente.',
          texte: { decouverte: 'Chaque point rempli est une station qui écoute le satellite.', lycee: 'La zone teintée montre où le satellite doit être pour que la station reçoive son message ; elle déborde largement du pays.', ingenieur: 'Capacité = minutes de liaison utile par jour × débit ÷ 8, calculée par GLMission.evaluate. Hypothèses : orbite héliosynchrone circulaire, bilan de liaison du site, tout le temps de liaison est utile.' } },
        { type: 'pari', q: 'On passe d’une station à Dakar à une station dans chacune des quatorze capitales régionales. La capacité de descente…', ok: 1,
          options: [['est multipliée par quatorze.', 'Les cercles de visibilité des stations se recouvrent presque tous : un même passage est entendu par plusieurs stations à la fois.'], ['augmente, mais de bien moins que le double.', ''], ['ne change pas du tout.', 'Elle change un peu : les stations du sud et de l’est entendent quelques passages que Dakar rate.']] },
        { type: 'revele', widget: 'reseauSol', params: { stations: REGIONS.split('|') },
          texte: 'Avec Dakar seule : {c1}. Avec les quatorze capitales : {c14}. Le rayon de visibilité à {r10} dépasse la taille du pays : les stations écoutent presque toutes les mêmes passages. Pour gagner vraiment, il faut une meilleure antenne, ou des stations très loin, sur un autre continent.' },
        { type: 'formule', widget: 'reseauSol', params: { stations: ['dakar'] },
          f: ['capacité = minutes de contact × débit ÷ 8 = ', { v: 'kB', digits: 0, unite: 'ko par jour' }],
          moteur: 'GLMission.evaluate',
          texte: { decouverte: 'Plus la station écoute longtemps, plus elle reçoit.', lycee: 'Le débit est en bits par seconde : on divise par huit pour avoir des octets.', ingenieur: 'Les minutes de contact sont l’union des passages vus par au moins une station au-dessus de l’élévation où sa liaison passe ; une station qui entend le même passage qu’une autre n’ajoute rien.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Antenne fixe en ville, satellite par défaut de l’Atelier.', etapes: [
          { label: 'Dakar seule', calc: { fn: 'GLIng.stationsCapacity', args: ['dakar'], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0 },
          { label: 'Dakar, Saint-Louis, Ziguinchor', calc: { fn: 'GLIng.stationsCapacity', args: ['dakar|saintlouis|ziguinchor'], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0 },
          { label: 'Dakar seule avec une Yagi qui suit le satellite', calc: { fn: 'GLIng.stationsCapacity', args: ['dakar', { ant: 'yagi' }], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0 }] },
        { type: 'exercice', id: 'rendement', enonce: 'Par combien la capacité de descente est-elle multipliée quand on passe de Dakar seule aux quatorze capitales régionales, antenne fixe en ville ?',
          reponse: { calc: { fn: 'GLIng.capacityRatio', args: [REGIONS, 'dakar'] }, unite: '', digits: 2, tol: { rel: 0.04 } },
          indices: [{ si: 'faux', texte: 'Divise la capacité des quatorze stations par celle de Dakar seule : lis-les sur la carte, réseau « Les quatorze capitales ».' }],
          correction: 'Bien moins que quatorze : c’est le rendement décroissant de stations proches les unes des autres.' },
        { type: 'cheznous', titre: 'Le réseau ouvert',
          texte: 'Le réseau SatNOGS réunit des stations ouvertes dans le monde entier : chacune ajoute ses passages à ceux des autres, et les trames reçues sont publiques. C’est par ce réseau que des trames et des tensions de batterie de GaindéSat-1A sont aujourd’hui consultables. La station du programme sénégalais est au centre de contrôle de Diamniadio.',
          sources: ['satnogs', 'satnogs-tx-1a', 'esp-sensat'], liens: [['Le signal arrive-t-il ? avec une Yagi', 'sims/signal.html?h=500&ant=yagi&env=city&rb=4800']] },
        { type: 'studio', decision: 'antenne' },
      ],
      decisions: [{ id: 'antenne', champ: 'ground.ant', etiquette: 'Antenne', type: 'choice', valeurs: [['fixed', 'Antenne fixe'], ['yagi', 'Yagi qui suit le satellite']], defaut: 'fixed',
        question: 'Une station de plus ou une meilleure antenne ? Choisis l’antenne de tes stations, puis ajoute des stations dans l’Atelier.',
        consequences: [{ label: 'Capacité de Dakar seule', calc: { fn: 'GLIng.stationsCapacity', args: ['dakar', { ant: '$value' }], pick: 'downMBPerDay', mul: 1000 }, unite: 'ko par jour', digits: 0 },
          { label: 'Élévation où la liaison commence à passer', calc: { fn: 'GLIng.stationsCapacity', args: ['dakar', { ant: '$value' }], pick: 'linkMinElDeg' }, unite: '°', digits: 0 }],
        aussi: ['ground.stations', 'ground.env'], controles: ['liaison', 'donnees'], gabarit: 'Antenne {value}, parce que…' }],
      sims: [{ href: 'sims/gaindesat.html', label: 'Suivre GaindéSat-1A au-dessus de ta ville' }],
      annales: [], donnees: [],
      glossaire: [['segment sol', 'Tout ce qui, au sol, commande le satellite et reçoit ses données : stations, réseau, centre de contrôle.'], ['LNA', 'Préamplificateur à faible bruit, placé au pied de l’antenne.'], ['SDR', 'Récepteur radio logiciel : la démodulation se fait par programme.']],
      questionsOuvertes: ['Une station partenaire hors d’Afrique de l’Ouest doublerait-elle la capacité ? À simuler avec une station lointaine, et à chiffrer en accords et en coût.'],
      rappel: { q: 'Deux stations proches l’une de l’autre…', ok: 2, options: ['doublent la capacité de descente', 'divisent l’attente par deux', 'entendent surtout les mêmes passages'] },
      sources: ['satnogs', 'satnogs-tx-1a', 'esp-sensat'],
    },

    /* ============================================================== E4 */
    {
      id: 'constellations-revisite', code: 'E4', palier: 'E', filiere: 'ORB', etage: 'leo',
      titre: 'Constellations : combien de satellites pour quelle revisite ?',
      accroche: 'Deux satellites ne font pas forcément attendre deux fois moins. Tout dépend de la façon de les placer.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'visibilite-passages', force: 'conseille' }, { id: 'j2-heliosynchrone', force: 'conseille' }],
      objectifs: ['Distinguer attente moyenne et attente maximale', 'Comparer des satellites dans un même plan et dans des plans répartis', 'Estimer le nombre de satellites pour une attente voulue'],
      programme: [], statut: 'reel',
      vals: {
        g1: { calc: { fn: 'GLIng.maxGapH', args: [1] }, unite: 'h', digits: 1, label: 'Plus longue attente, un satellite' },
        g4p: { calc: { fn: 'GLIng.maxGapH', args: [4, 'plane'] }, unite: 'h', digits: 1, label: 'Quatre satellites dans un seul plan' },
        g4: { calc: { fn: 'GLIng.maxGapH', args: [4, 'planes'] }, unite: 'h', digits: 1, label: 'Quatre satellites, un par plan' },
        m4p: { calc: { fn: 'GLIng.meanGapH', args: [4, 'plane'] }, unite: 'h', digits: 1, label: 'Attente moyenne, quatre satellites dans un plan' },
      },
      moment: { date: '2026-02-18', texte: 'L’Agence de presse sénégalaise rapporte que l’ASES prépare les deux premiers satellites d’une constellation qui en comptera sept. Constellation annoncée, paramètres non publiés.', question: 'Combien de satellites faut-il pour ne jamais attendre longtemps au-dessus du Sénégal ?', src: ['ases-strategie'] },
      ecrans: [
        { type: 'manip', widget: 'walker', params: { n: 2, layout: 'planes' }, titre: 'Placer des satellites',
          consigne: 'Ajoute des satellites, puis choisis : tous dans le même plan, ou un plan chacun.',
          texte: { decouverte: 'Chaque trait noir est un moment où un satellite voit Dakar. La bande colorée est la plus longue attente.', lycee: 'À gauche, la Terre vue du pôle Nord et les plans d’orbite. À droite, quatre jours de contacts au-dessus de Dakar.', ingenieur: 'Orbites héliosynchrones circulaires, propagation de GLMission.simulatePasses ; plans répartis sur la moitié d’un tour de nœud (motif « étoile » de Walker, car un plan et celui décalé d’un demi-tour sont presque le même cercle).' } },
        { type: 'pari', q: 'Tu mets quatre satellites dans le même plan d’orbite, bien espacés. La plus longue attente au-dessus de Dakar…', ok: 2,
          options: [['est divisée par quatre.', 'C’est l’attente moyenne qui baisse. La plus longue reste celle de la Terre qui tourne sous le plan.'], ['est divisée par deux.', 'Regarde la bande colorée : elle ne raccourcit presque pas.'], ['ne baisse presque pas.', '']] },
        { type: 'revele', widget: 'walker', params: { n: 4, layout: 'plane', sweep: true },
          texte: 'Un satellite seul fait attendre jusqu’à {g1}. Quatre satellites dans un seul plan : l’attente moyenne tombe à {m4p}, mais la plus longue reste {g4p}, car le plan ne passe au-dessus de Dakar que deux fois par jour quand la Terre tourne dessous. Quatre satellites dans quatre plans : {g4}.' },
        { type: 'formule', widget: 'walker', params: { n: 4, layout: 'planes' },
          f: ['estimation naïve = attente moyenne d’un satellite ÷ N = ', { v: 'naiveH', digits: 1, unite: 'h' }, ' ; simulation : ', { v: 'meanGapH', digits: 1, unite: 'h' }],
          moteur: 'GLIng.naiveGapH',
          texte: { decouverte: 'Diviser par le nombre de satellites marche pour la moyenne, pas pour la pire attente.', lycee: 'L’estimation suppose des contacts bien répartis dans la journée : c’est vrai seulement si les plans sont répartis.', ingenieur: 'L’estimation ignore la géométrie des plans, l’heure locale (une caméra ne voit que de jour), les nuages et le recouvrement des contacts ; elle ne dit rien de l’attente maximale.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Contacts avec Dakar, élévation minimale des passages de l’Atelier, orbites héliosynchrones circulaires.', etapes: [
          { label: 'Plus longue attente, un satellite', calc: { fn: 'GLIng.maxGapH', args: [1] }, unite: 'h', digits: 1 },
          { label: 'Deux satellites, deux plans', calc: { fn: 'GLIng.maxGapH', args: [2, 'planes'] }, unite: 'h', digits: 1 },
          { label: 'Six satellites, six plans', calc: { fn: 'GLIng.maxGapH', args: [6, 'planes'] }, unite: 'h', digits: 1 }] },
        { type: 'exercice', id: 'walker4', enonce: 'Quatre satellites, chacun dans son plan, répartis comme dans le schéma. Quelle est la plus longue attente au-dessus de Dakar, en heures ?',
          reponse: { calc: { fn: 'GLIng.maxGapH', args: [4, 'planes'] }, unite: 'h', digits: 1, tol: { rel: 0.06 } },
          indices: [{ si: 'faux', texte: 'Règle le schéma sur quatre satellites, un plan chacun, et lis la plus longue attente.' }, { si: 'ordre', texte: 'L’estimation naïve donne une moyenne ; ici on demande la pire attente.' }] },
        { type: 'cheznous', titre: 'Les constellations annoncées',
          texte: 'Une constellation de nanosatellites d’observation est annoncée par l’ASES et l’état-major général des armées, pour la surveillance maritime et des frontières ; une dépêche parle de sept satellites. La constellation Ninki Nanka est présentée « en phase d’étude », avec de premiers lancements annoncés vers 2028. Ni les orbites ni la répartition en plans ne sont publiées : tout ce que montre cette leçon est un calcul du site, pas leur conception.',
          sources: ['ases-strategie', 'memo-constellation', '1b-serie1', 'competences'], liens: [['Les missions annoncées', 'missions.html#constellation']] },
        { type: 'studio', decision: 'revisite' },
      ],
      decisions: [{ id: 'revisite', champ: 'latencyH', etiquette: 'Attente maximale', type: 'choice', valeurs: [3, 4, 6, 12], unite: 'h', defaut: 6,
        question: 'Quelle attente maximale exiges-tu au-dessus de ta zone ? L’Atelier règle aussi le nombre de satellites, dans le module Orbite.',
        consequences: [{ label: 'Satellites nécessaires, un par plan (au-dessus de Dakar)', calc: { fn: 'GLIng.satellitesFor', args: ['$value', 'planes'] }, unite: '', digits: 0 }],
        aussi: ['orbit.hKm'], controles: ['liaison'], gabarit: 'Attente maximale {value}, parce que…' }],
      sims: [{ href: 'missions.html#constellation', label: 'Voir les missions annoncées' }],
      annales: [], donnees: [],
      glossaire: [['revisite', 'Temps entre deux passages au-dessus d’un même lieu.'], ['plan d’orbite', 'Le plan qui contient l’orbite ; il tourne lentement sous l’effet de l’aplatissement de la Terre.'], ['Walker', 'Famille de constellations où les satellites sont répartis régulièrement entre plusieurs plans.']],
      questionsOuvertes: ['Pour une caméra qui ne voit que de jour, combien de plans faut-il pour une image par jour du bassin arachidier ? La réponse dépend de l’heure de passage choisie.'],
      rappel: { q: 'Pour réduire la plus longue attente au-dessus d’un lieu, il vaut mieux…', ok: 1, options: ['ajouter des satellites dans le même plan', 'répartir les satellites entre plusieurs plans', 'monter tous les satellites plus haut'] },
      sources: ['ases-strategie', 'memo-constellation', '1b-serie1', 'competences'],
    },

    /* ============================================================== E5 */
    {
      id: 'stocker-retransmettre', code: 'E5', palier: 'E', filiere: 'BRD', etage: 'leo',
      titre: 'Collecte de données de capteurs au sol (stocker et retransmettre)',
      accroche: 'Un capteur au bord du fleuve n’a ni téléphone ni câble. Un satellite passe, prend son message, le garde en mémoire et le redonne au-dessus de la station.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'segment-sol', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Expliquer le principe stocker et retransmettre', 'Comparer données produites et capacité de descente', 'Lire la latence et la mémoire de bord nécessaires'],
      programme: [], statut: 'reel',
      vals: {
        lat: { calc: SF('meanLatencyH', { sensors: 50 }), unite: 'h', digits: 1, label: 'Latence moyenne, cinquante capteurs à Bakel' },
        latMax: { calc: SF('maxLatencyH', { sensors: 50 }), unite: 'h', digits: 1, label: 'Latence maximale, cinquante capteurs à Bakel' },
        lat200: { calc: SF('meanLatencyH'), unite: 'h', digits: 1, label: 'Latence moyenne, deux cents capteurs, antenne fixe' },
        cap: { calc: SF('downCapacityBytesPerDay', {}, 1e-3), unite: 'ko par jour', digits: 0, label: 'Capacité de Dakar, antenne fixe en ville' },
        prod: { calc: { fn: 'GLIng.sensorBytesPerDay', args: [200, 40, 1], mul: 1e-3 }, unite: 'ko par jour', digits: 0, label: 'Produit par deux cents capteurs' },
      },
      moment: { date: '2025-08-30', texte: 'Une balise de collecte de données est posée au lac de Guiers, après une première à Diamniadio. Elle transmet à GaindéSat-1A quand il passe.', question: 'Combien de temps un relevé attend-il avant d’arriver au centre de contrôle ?', src: ['sensat-balise-2025'] },
      ecrans: [
        { type: 'manip', widget: 'stockage', params: { sensors: 50, ant: 'fixed' }, titre: 'Du capteur à la station',
          consigne: 'Augmente le nombre de capteurs au bord du fleuve. Regarde la mémoire de bord et le temps d’attente des messages.',
          texte: { decouverte: 'Le satellite ramasse les messages quand il passe au-dessus des capteurs, puis les donne à la station.', lycee: 'Ligne du haut : passages au-dessus des capteurs de Bakel. Ligne du milieu : passages où la station de Dakar reçoit. En bas : la mémoire de bord.', ingenieur: 'Simulation pas à pas (GLIng.storeForward) : un lot de messages par heure, montée vers le satellite non limitée, descente au débit du satellite au-dessus de l’élévation où la liaison passe, premier entré premier sorti.' } },
        { type: 'pari', q: 'Les capteurs produisent un peu plus que ce que la station peut descendre chaque jour. Le temps d’attente des messages…', ok: 2,
          options: [['ne change pas : le satellite les garde en mémoire.', 'La mémoire garde tout, mais la file d’attente s’allonge chaque jour.'], ['augmente un peu, puis se stabilise.', 'Elle ne se stabilise que si la capacité dépasse la production.'], ['grandit de jour en jour tant que la production dépasse la capacité.', '']] },
        { type: 'revele', widget: 'stockage', params: { sensors: 200, ant: 'fixed', sweep: true },
          texte: 'Avec cinquante capteurs, un message attend en moyenne {lat}, au plus {latMax} : surtout le temps que le satellite revienne au-dessus de Bakel. Avec deux cents capteurs, ils produisent {prod} alors que Dakar, antenne fixe en ville, peut en descendre {cap} : l’attente moyenne monte à {lat200} et la file s’allonge.' },
        { type: 'formule', widget: 'stockage', params: { sensors: 200, ant: 'fixed' },
          f: ['production = capteurs × octets × messages par jour = ', { v: 'needKB', digits: 0, unite: 'ko par jour' }, ' ; capacité = ', { v: 'capKB', digits: 0, unite: 'ko par jour' }],
          moteur: 'GLIng.sensorBytesPerDay',
          texte: { decouverte: 'Si on produit plus qu’on ne peut descendre, les messages s’entassent.', lycee: 'Le rapport capacité ÷ production doit rester au-dessus de un, avec une marge.', ingenieur: 'Latence = attente du passage au-dessus des capteurs + attente d’une liaison avec la station + file d’attente ; seule la dernière dépend de la capacité.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Deux cents capteurs à Bakel, un message par heure chacun.', etapes: [
          { label: 'Données produites par jour', calc: { fn: 'GLIng.sensorBytesPerDay', args: [200, 40, 1], mul: 1e-3 }, unite: 'ko', digits: 0 },
          { label: 'Capacité de Dakar, antenne fixe en ville', calc: SF('downCapacityBytesPerDay', {}, 1e-3), unite: 'ko', digits: 0 },
          { label: 'Capacité de Dakar, Yagi à la campagne', calc: SF('downCapacityBytesPerDay', { ant: 'yagi', env: 'quiet' }, 1e-3), unite: 'ko', digits: 0 },
          { label: 'Latence moyenne avec la Yagi', calc: SF('meanLatencyH', { ant: 'yagi', env: 'quiet' }), unite: 'h', digits: 1 }] },
        { type: 'exercice', id: 'capteurs200', enonce: 'Deux cents capteurs envoient chacun un message de 40 octets toutes les heures. Combien de kilo-octets faut-il descendre par jour ?',
          reponse: { calc: { fn: 'GLIng.sensorBytesPerDay', args: [200, 40, 1], mul: 1e-3 }, unite: 'ko', digits: 0, tol: { rel: 0.02 } },
          indices: [{ si: 'unite', texte: 'Un kilo-octet vaut mille octets ; une journée compte vingt-quatre envois.' }, { si: 'faux', texte: 'Multiplie capteurs × octets × messages par jour, puis divise par mille.' }] },
        { type: 'cheznous', titre: 'Le fleuve et la DGPRE',
          texte: 'GaindéSat-1A devait relever les stations de mesure de la DGPRE, dont les données étaient collectées à la main, et les renvoyer au centre de contrôle de Diamniadio. Sur le fleuve Sénégal, l’OMVS compte 56 stations hydrométriques, dont 26 transmettent seules ; les autres passent par la radio ou le téléphone. Des réseaux commerciaux font le même métier : le terminal Kinéis envoie des messages de quelques octets à une constellation de nanosatellites.',
          sources: ['ndarinfo-2024', 'omvs-2025', 'dgpre-2026', 'eduscol-kineis'], liens: [['Ouvrir FLEUVE (Projet imaginé) dans l’Atelier', 'atelier.html?t=fleuve']] },
        { type: 'studio', decision: 'messages' },
      ],
      decisions: [{ id: 'messages', champ: 'payload.messagesPerDay', etiquette: 'Messages par jour', type: 'choice', valeurs: [1344, 2688, 5376, 10752], defaut: 1344, preset: 'fleuve',
        question: 'Dans FLEUVE (Projet imaginé), combien de messages de capteurs par jour ton satellite doit-il relayer ? Le contrôle « Données » compare production et capacité.',
        consequences: [{ label: 'Données à descendre par jour', calc: { fn: 'GLIng.designMetrics', args: [{ payload: { messagesPerDay: '$value' } }, 'fleuve'], pick: 'needMBPerDay', mul: 1000 }, unite: 'ko', digits: 0 },
          { label: 'Capacité ÷ production', calc: { fn: 'GLIng.designMetrics', args: [{ payload: { messagesPerDay: '$value' } }, 'fleuve'], pick: 'dataRatio' }, unite: '', digits: 2 }],
        aussi: ['payload.bytesPerMsg', 'ground.stations', 'latencyH'], controles: ['donnees', 'energie'], gabarit: '{value} messages par jour, parce que…' }],
      sims: [{ href: 'atelier.html?t=fleuve', label: 'Ouvrir FLEUVE (Projet imaginé) dans l’Atelier' }],
      annales: [], donnees: [],
      glossaire: [['stocker et retransmettre', 'Le satellite reçoit un message, le garde en mémoire et le renvoie plus tard, au-dessus d’une station.'], ['latence', 'Temps entre la mesure au sol et son arrivée au centre de contrôle.'], ['station hydrométrique', 'Station qui mesure la hauteur d’eau d’un fleuve.']],
      questionsOuvertes: ['En crue, l’OMVS demande trois envois par jour : une latence de plusieurs heures suffit-elle pour une alerte ? Il faut le temps de propagation de la crue entre deux stations pour répondre.'],
      rappel: { q: 'Avec un seul satellite, la latence d’un message de capteur vient surtout…', ok: 0, options: ['de l’attente du prochain passage au-dessus du capteur', 'du temps de trajet du signal radio', 'de la vitesse du processeur de bord'] },
      sources: ['sensat-balise-2025', 'ndarinfo-2024', 'omvs-2025', 'dgpre-2026', 'eduscol-kineis'],
    },
  ];

  typo(PALIERS); typo(FILIERES); typo(COURS);
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  for (const p of PALIERS) if (!G.paliers.some(x => x.id === p.id)) G.paliers.push(p);
  for (const f of FILIERES) if (!G.filieres.some(x => x.id === f.id)) G.filieres.push(f);
  for (const c of COURS) if (!G.cours.some(x => x.id === c.id)) G.cours.push(c);
  G.parts = Object.assign(G.parts || {}, { e1: COURS.map(c => c.id) });
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
