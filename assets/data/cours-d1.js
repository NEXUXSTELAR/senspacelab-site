/* SenSpaceLab v8 — university lessons D1 D5 D7 D8 (lot cours-d1). Classic script: adds its lessons to window.GL_COURS
 * (contract docs/v7/contrats.md §12, schema docs/v7/R6_cours_enrichis.md §9.2, moment of plan §8.1), same pattern as
 * data/cours-b.js. Loaded after data/cours.js and data/cours-b.js.
 * No number with a unit is typed in a text: every value is { calc: { fn, args, pick?, scale? } } of a tested engine,
 * written {name} in a text (lesson.vals[name]), or the text carries its sources. New engines: js/core/tle.js (GLTle),
 * doppler.js (GLDoppler), battery.js (GLBattery), imaging.js (GLImaging), tested by tests/unit/cours-d1.test.js.
 * Real data: GL_TLES (CelesTrak) and GL_BEACONS (SatNOGS) of GaindéSat-1A. Widgets: js/ui/diagram-d1/diagrams.js.
 * Decisions write real fields of GLMission.defaults(). French typography is applied once at load by typo(). */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => (typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’'));
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'nom', 'public', 'date']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'questionsOuvertes' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'url') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }
  const DAKAR = { lat: 14.69, lon: -17.44, minEl: 10 };
  const NDOX = '$GLMission.PRESETS.ndox';

  const COURS = [
    /* ============================================================== D1 (université) */
    {
      id: 'elements-tle-sgp4', code: 'D1', palier: 'D', filiere: 'ORB', etage: 'leo',
      titre: 'Éléments orbitaux, TLE et SGP4',
      accroche: 'Deux lignes de texte suffisent à dire où se trouve un satellite. Encore faut-il savoir les lire, et savoir quand elles ne sont plus à jour.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'kepler-geostationnaire', force: 'conseille' }, { id: 'j2-heliosynchrone', force: 'conseille' }],
      objectifs: ['Nommer les six éléments képlériens et les retrouver dans un TLE', 'Tirer l’altitude moyenne du mouvement moyen', 'Dire ce que SGP4 modélise, et pourquoi un TLE vieillit'],
      programme: [], statut: 'reel',
      vals: {
        n0: { calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'n'] }, unite: 'tours par jour', digits: 3, label: 'Mouvement moyen du premier TLE de GaindéSat-1A' },
        err7: { calc: { fn: 'GLTle.propagationErrorKm', args: ['$GL_TLES', 0, 7] }, unite: 'km', digits: 0, label: 'Écart SGP4 d’un TLE vieux d’une semaine (début de mission)' },
        err30: { calc: { fn: 'GLTle.propagationErrorKm', args: ['$GL_TLES', 0, 30] }, unite: 'km', digits: 0, label: 'Écart SGP4 d’un TLE vieux d’un mois (début de mission)' },
        sun: { calc: { fn: 'GLDiagramB.nodalDriftDegPerDay', args: [{ calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'hMean'] } }, { calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'incl'] } }] }, unite: '°/jour', digits: 3, label: 'Dérive du plan prévue par J2 avec les éléments du premier TLE' },
      },
      moment: { date: '2024-08-29', texte: '29 août 2024, 16 h 11 UTC. C’est l’époque du premier jeu d’éléments orbitaux de GaindéSat-1A que le site rejoue. Deux lignes de soixante-neuf caractères : que disent-elles ?', src: ['celestrak', 'kelso-tle'] },
      ecrans: [
        { type: 'manip', widget: 'tleInspector', params: { i: 0, field: 'n' }, titre: 'Un vrai TLE de GaindéSat-1A',
          consigne: 'Choisis un champ, ou touche-le dans les deux lignes. Change de TLE pour voir les valeurs bouger.',
          texte: { decouverte: 'Chaque groupe de chiffres a une place fixe. Le mouvement moyen dit combien de tours le satellite fait par jour.', lycee: 'La ligne 2 porte les éléments de l’orbite : inclinaison, nœud, excentricité, périgée, position sur l’orbite et nombre de tours par jour.', ingenieur: 'Les éléments d’un TLE sont des éléments moyens au sens de SGP4, pas des éléments osculateurs : ils ne s’utilisent qu’avec ce modèle. B* résume la traînée, ṅ/2 sert au vieux modèle SGP.' } },
        { type: 'pari', q: 'Tu prends un TLE de GaindéSat-1A vieux d’une semaine et tu le propages avec SGP4. Comparé au TLE publié ce jour-là, il place le satellite…', ok: 1,
          options: [['à quelques mètres près : SGP4 est un modèle précis.', 'SGP4 est précis près de l’époque du TLE. Une semaine plus tard, la traînée réelle a changé : l’écart grandit vite.'],
            ['à quelques dizaines de kilomètres près.', ''],
            ['exactement au même endroit : c’est le même satellite.', 'Chaque TLE est une nouvelle estimation, ajustée sur de nouvelles mesures. Deux TLE ne donnent jamais exactement la même position.']] },
        { type: 'revele', widget: 'tleAge', params: { age: 7, maxAge: 45 },
          texte: { decouverte: 'Plus un TLE est vieux, plus la prédiction s’éloigne. Il faut en publier souvent.', lycee: 'Pour un TLE du début de la mission, l’écart vaut {err7} après une semaine et {err30} après un mois.', ingenieur: 'L’écart est surtout le long de la trace : une petite erreur sur la traînée décale l’heure de passage, et cette erreur s’accumule. Le TLE suivant n’est pas la vérité, c’est la meilleure estimation publiée ensuite.' } },
        { type: 'formule', tex: 'a = \\left(\\dfrac{\\mu}{n^2}\\right)^{1/3},\\quad h = a - R_T', affiche: 'a = (μ / n²)^(1/3), h = a − R_T',
          lie: { widget: 'orbitElements', var: 'n' }, params: { i: 0, field: 'h' }, moteur: 'GLTle.meanAltitude',
          texte: { decouverte: 'Plus le satellite fait de tours par jour, plus il vole bas.', lycee: 'C’est la troisième loi de Kepler : le nombre de tours par jour donne la taille de l’orbite.', ingenieur: 'n en radians par seconde, μ = GM de la Terre (WGS-84). Avec le n moyen de SGP4, a est un demi-grand axe moyen ; l’altitude tirée du rayon équatorial est une altitude moyenne au-dessus de l’équateur.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Le premier TLE de GaindéSat-1A, champ par champ.', etapes: [
          { label: 'Mouvement moyen n (colonnes 53 à 63, ligne 2)', calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'n'] }, unite: 'tours/jour', digits: 5 },
          { label: 'Durée d’un tour, 1 440 min / n', calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'periodMin'] }, unite: 'min', digits: 2 },
          { label: 'Inclinaison i (colonnes 9 à 16)', calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'incl'] }, unite: '°', digits: 4 },
          { label: 'Altitude moyenne, a − R_T', calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'hMean'] }, unite: 'km', digits: 1 }] },
        { type: 'exercice', id: 'altitude-tle', enonce: 'Le premier TLE de GaindéSat-1A donne un mouvement moyen de {n0}. Quelle altitude moyenne en tires-tu, avec le rayon équatorial ?',
          reponse: { calc: { fn: 'GLTle.element', args: ['$GL_TLES', 0, 'hMean'] }, unite: 'km', tol: { abs: 2 } },
          indices: [{ si: 'unite', texte: 'Passe n en radians par seconde : n × 2π / 86 400. Puis a = (μ / n²)^(1/3), en kilomètres si μ est en km³/s².' }, { si: 'faux', texte: 'N’oublie pas de retirer le rayon de la Terre : a est compté depuis le centre.' }] },
        { type: 'exercice', id: 'derive-noeud', enonce: 'Compare deux TLE de GaindéSat-1A publiés à trente jours d’écart : de combien de degrés par jour le nœud ascendant Ω a-t-il tourné ? J2 en prévoit {sun}.',
          reponse: { calc: { fn: 'GLTle.raanDriftDegPerDay', args: ['$GL_TLES', 0, 30] }, unite: '°/jour', tol: { abs: 0.01 } },
          indices: [{ si: 'faux', texte: 'Lis Ω (colonnes 18 à 25 de la ligne 2) sur le TLE n° 1, puis sur celui de fin septembre 2024 dans le schéma ; divise la différence par le nombre de jours entre les deux époques.' }],
          correction: 'La mesure et le calcul J2 sont très proches : le plan de GaindéSat-1A suivait le Soleil, comme une orbite héliosynchrone.' },
        { type: 'cheznous', texte: 'CelesTrak a publié les éléments orbitaux de GaindéSat-1A du lancement à la rentrée. Le site les rejoue avec satellite.js, une version libre de SGP4 : c’est ce calcul qui dessine sa trace au-dessus du Sénégal.', sources: ['celestrak', 'satellite-js', 'vallado-2006'],
          liens: [['Suivre GaindéSat-1A', 'sims/gaindesat.html']] },
        { type: 'studio', decision: 'inclinaison' },
      ],
      decisions: [{ id: 'inclinaison', champ: 'orbit.incDeg', etiquette: 'Inclinaison', type: 'range', valeurs: { min: 40, max: 100, step: 0.5 }, unite: '°', digits: 1, defaut: 97.5,
        question: 'Mode expert : décoche « héliosynchrone » dans l’Atelier et choisis toi-même l’inclinaison. Combien de passages au-dessus de Dakar ?',
        consequences: [{ label: 'Passages par jour au-dessus de Dakar, à 500 km', calc: { fn: 'GLMission.simulatePasses', args: [{ hKm: 500, incDeg: '$value', stations: [DAKAR], days: 2 }], pick: 'passesPerDay' }, unite: '', digits: 1 }],
        aussi: ['orbit.sso'], controles: ['donnees'], gabarit: 'Inclinaison {orbit.incDeg}°, parce que…' }],
      sims: [{ href: 'sims/gaindesat.html', label: 'Suivre GaindéSat-1A, rejoué depuis ses TLE' }],
      annales: [], donnees: ['GL_TLES'],
      glossaire: [['TLE', 'Two-Line Elements : deux lignes de texte qui décrivent l’orbite d’un objet à une date, l’époque.'], ['SGP4', 'Le modèle de calcul avec lequel les TLE sont produits ; il tient compte de l’aplatissement de la Terre et de la traînée.'], ['éléments osculateurs', 'Les six éléments de l’orbite à deux corps qui toucherait la trajectoire réelle à un instant.']],
      questionsOuvertes: ['Pourquoi l’altitude moyenne d’un TLE diffère-t-elle de l’altitude du satellite au-dessus de Dakar ? (aplatissement de la Terre, excentricité, éléments moyens)', 'À quelle fréquence faudrait-il publier des TLE pour garder l’écart sous un kilomètre, en début puis en fin de vie ?'],
      rappel: { q: 'Le mouvement moyen d’un TLE donne directement…', ok: 0, options: ['la taille de l’orbite, par la troisième loi de Kepler', 'la masse du satellite', 'l’heure de passage au-dessus de Dakar'] },
      sources: ['celestrak', 'kelso-tle', 'vallado-2006', 'satellite-js'],
    },

    /* ============================================================== D5 (université) */
    {
      id: 'doppler-passage', code: 'D5', palier: 'D', filiere: 'COM', etage: 'sol',
      titre: 'Doppler et suivi d’un passage',
      accroche: 'Pendant un passage, un satellite bas s’approche puis s’éloigne très vite. La fréquence que reçoit la station glisse : il faut la suivre.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 40,
      prerequis: [{ id: 'visibilite-passages', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Calculer la vitesse radiale pendant un passage', 'Calculer le décalage Doppler et sa vitesse de variation', 'Dire pourquoi une station corrige sa fréquence, et avec quelles données'],
      programme: [], statut: 'reel',
      vals: {
        bound: { calc: { fn: 'GLDoppler.boundHz', args: [401.8, 500], scale: 0.001 }, unite: 'kHz', digits: 1, label: 'Borne f v / c à 401,8 MHz, 500 km' },
        rate: { calc: { fn: 'GLDoppler.summary', args: [500, 401.8, 90, 0], pick: 'maxRateHzS' }, unite: 'Hz/s', digits: 0, label: 'Variation la plus rapide, passage au zénith' },
      },
      moment: { date: '2025-08-23', texte: '23 août 2025. Une station du réseau SatNOGS reçoit une trame de GaindéSat-1A, dont l’émetteur est déclaré sur une fréquence fixe. La fréquence reçue au sol était-elle exactement celle-là ?', src: ['satnogs', 'satnogs-tx-1a'] },
      ecrans: [
        { type: 'manip', widget: 'dopplerPass', params: { h: 500, f: 401.8, maxEl: 90, tune: 0, bw: 5000 }, titre: 'Suis le signal pendant le passage',
          consigne: 'Fais avancer le passage. Quand le signal sort de la bande, règle le récepteur pour le rattraper.',
          texte: { decouverte: 'Quand le satellite vient vers toi, la fréquence reçue est plus haute ; quand il s’éloigne, plus basse. Au plus haut, elle change très vite.', lycee: 'Le décalage dépend de la vitesse à laquelle la distance change. Elle est grande au lever et au coucher, nulle quand le satellite est au plus près.', ingenieur: 'Δf = −f ḋ / c. La bande du récepteur est une hypothèse du schéma ; un récepteur fixe ne capte qu’une partie du passage.' } },
        { type: 'pari', q: 'Au moment où le satellite passe au plus haut dans le ciel de la station, le décalage Doppler est…', ok: 2,
          options: [['le plus grand : le satellite est au plus près.', 'Au plus près, la distance cesse de diminuer et va se mettre à augmenter : sa variation est nulle à cet instant.'],
            ['le même qu’au lever.', 'Au lever, le satellite fonce vers la station : la distance diminue très vite. Regarde la courbe.'],
            ['nul, et il change de signe à cet instant.', '']] },
        { type: 'revele', widget: 'dopplerPass', params: { h: 500, f: 401.8, maxEl: 90, tune: 0, bw: 5000, track: true },
          texte: { decouverte: 'Une station qui corrige sa fréquence en continu garde le signal du lever au coucher.', lycee: 'Le décalage passe par zéro au plus haut du passage. C’est là qu’il varie le plus vite : jusqu’à {rate} au zénith.', ingenieur: 'Le suivi se calcule à l’avance à partir des éléments orbitaux (leçon D1) : la station connaît ḋ(t) seconde par seconde. La rotation de la Terre, ignorée ici, ajoute quelques pour cent.' } },
        { type: 'formule', tex: '\\Delta f = -f\\,\\dfrac{\\dot d}{c},\\qquad \\dot d = \\dfrac{R_T\\, v \\cos\\lambda_{min} \\sin u}{d}', affiche: 'Δf = −f ḋ / c, avec ḋ = R_T v cos λmin sin u / d',
          lie: { widget: 'dopplerPass', var: 'shiftKHz' }, params: { h: 500, f: 401.8, maxEl: 45, bw: 5000 }, moteur: 'GLDoppler.at',
          texte: { decouverte: 'Seule compte la partie de la vitesse qui rapproche ou éloigne le satellite.', lycee: 'v est la vitesse sur l’orbite, d la distance à la station. Le terme ḋ est la vitesse radiale.', ingenieur: 'u : angle parcouru sur l’orbite depuis le point le plus proche ; λmin : angle au centre de la Terre entre la station et ce point (nul pour un passage au zénith). Orbite circulaire, Terre sphérique qui ne tourne pas.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Émetteur déclaré de GaindéSat-1A, satellite à 500 km.', sources: ['satnogs-tx-1a'], etapes: [
          { label: 'Vitesse sur l’orbite', calc: { fn: 'GLPhysics.circularSpeed', args: [500] }, unite: 'km/s', digits: 3 },
          { label: 'Borne f v / c', calc: { fn: 'GLDoppler.boundHz', args: [401.8, 500], scale: 0.001 }, unite: 'kHz', digits: 2 },
          { label: 'Décalage au lever, passage au zénith', calc: { fn: 'GLDoppler.summary', args: [500, 401.8, 90, 0], pick: 'maxShiftHz', scale: 0.001 }, unite: 'kHz', digits: 2 },
          { label: 'Décalage au lever, passage culminant à 20°', calc: { fn: 'GLDoppler.summary', args: [500, 401.8, 20, 0], pick: 'maxShiftHz', scale: 0.001 }, unite: 'kHz', digits: 2 },
          { label: 'Variation la plus rapide, passage au zénith', calc: { fn: 'GLDoppler.summary', args: [500, 401.8, 90, 0], pick: 'maxRateHzS' }, unite: 'Hz/s', digits: 0 }] },
        { type: 'exercice', id: 'borne-doppler', enonce: 'Un émetteur à 401,8 MHz vole à 500 km. Quelle est la borne du décalage Doppler, si toute la vitesse sur l’orbite était dirigée vers la station ? Réponds en kHz.',
          reponse: { calc: { fn: 'GLDoppler.boundHz', args: [401.8, 500], scale: 0.001 }, unite: 'kHz', tol: { rel: 0.02 } },
          indices: [{ si: 'unite', texte: 'Δf = f v / c avec f en hertz, v et c en km/s : le résultat est en hertz, divise-le par 1 000.' }] },
        { type: 'exercice', id: 'doppler-lever', enonce: 'Même satellite, passage au zénith (90°). Quel est le décalage reçu quand il se lève à 10° au-dessus de l’horizon ? Réponds en kHz, avec son signe.',
          reponse: { calc: { fn: 'GLDoppler.shiftAtElevation', args: [500, 401.8, 90, 10, -1], scale: 0.001 }, unite: 'kHz', tol: { rel: 0.03 } },
          indices: [{ si: 'signe', texte: 'Au lever, le satellite s’approche : la distance diminue, la fréquence reçue est plus haute que la fréquence émise.' }, { si: 'ordre', texte: 'Seule la composante radiale compte : le décalage est un peu plus petit que la borne f v / c.' }],
          correction: 'Plus petit que la borne : à 10°, la vitesse n’est pas tout à fait dirigée vers la station.' },
        { type: 'cheznous', texte: 'La fiche publique de l’émetteur de GaindéSat-1A donne sa fréquence, 401,8 MHz, et son débit, 2 400 bauds. Pour corriger le Doppler seconde par seconde, une station a besoin de cette fiche et d’éléments orbitaux récents : les deux sont publics.', sources: ['satnogs-tx-1a', 'celestrak'] },
        { type: 'studio', decision: 'antenne-suivi' },
      ],
      decisions: [{ id: 'antenne-suivi', champ: 'ground.ant', etiquette: 'Antenne', type: 'choice', valeurs: [['fixed', 'Antenne fixe'], ['yagi', 'Yagi qui suit le satellite']], defaut: 'yagi',
        question: 'Une station qui suit le satellite avec une Yagi calcule déjà sa position à chaque seconde : elle peut aussi corriger le Doppler. Quelle antenne pour ta station ?',
        consequences: [{ label: 'Élévation minimale de liaison à 500 km, en ville', calc: { fn: 'GLPhysics.minElevationForLink', args: [500, '$value', 'city'] }, unite: '°', digits: 1 }],
        aussi: ['radio.rb'], controles: ['liaison', 'donnees'], gabarit: 'Antenne {ground.ant} avec correction du Doppler, parce que…' }],
      sims: [{ href: 'sims/signal.html?h=500&ant=yagi&env=city', label: 'Ouvrir Le signal arrive-t-il ? avec une Yagi' }],
      annales: [], donnees: [],
      questionsOuvertes: ['Quelle largeur de bande faut-il vraiment pour un signal à 2 400 bauds, et quelle part du passage une station sans correction perd-elle ? Il faut la fiche du récepteur pour le dire.'],
      rappel: { q: 'Au plus haut d’un passage, le décalage Doppler…', ok: 1, options: ['est le plus grand', 'passe par zéro et change de signe', 'ne dépend plus de la fréquence'] },
      sources: ['satnogs-tx-1a', 'satnogs', 'celestrak'],
    },

    /* ============================================================== D7 (université) */
    {
      id: 'batterie', code: 'D7', palier: 'D', filiere: 'NRJ', etage: 'leo',
      titre: 'Dimensionner la batterie',
      accroche: 'Dans l’ombre de la Terre, la batterie fait tout marcher. Trop petite, elle se vide trop à chaque tour et s’use vite ; trop grosse, elle pèse.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 40,
      prerequis: [{ id: 'energie-beta', force: 'conseille' }, { id: 'ombre-terre', force: 'conseille' }],
      objectifs: ['Calculer l’énergie à fournir dans l’ombre', 'Relier capacité, profondeur de décharge et rendement', 'Compter les cycles par an et lire de vraies tensions de batterie'],
      programme: [], statut: 'reel',
      vals: {
        vmin: { calc: { fn: 'GLBattery.beaconStat', args: ['$GL_BEACONS', 'min', 0] }, unite: 'V', digits: 2, label: 'Plus basse tension mesurée dans l’ombre (GaindéSat-1A)' },
        vsun: { calc: { fn: 'GLBattery.beaconStat', args: ['$GL_BEACONS', 'mean', 1] }, unite: 'V', digits: 2, label: 'Tension moyenne au soleil' },
        vdark: { calc: { fn: 'GLBattery.beaconStat', args: ['$GL_BEACONS', 'mean', 0] }, unite: 'V', digits: 2, label: 'Tension moyenne dans l’ombre' },
        nb: { calc: { fn: 'GLBattery.beaconStat', args: ['$GL_BEACONS', 'count', null] }, unite: '', digits: 0, label: 'Balises de tension publiées' },
        cyc17: { calc: { fn: 'GLBattery.cyclesOver', args: [500, 17] }, unite: 'cycles', digits: 0, label: 'Cycles en dix-sept mois à 500 km' },
      },
      moment: { date: '2025-09-20', texte: '20 septembre 2025, dans l’ombre de la Terre. Une balise de GaindéSat-1A donne la tension de sa batterie : {vmin}, la plus basse des mesures publiées. La batterie tenait-elle ?', src: ['satnogs', 'sunuground'] },
      ecrans: [
        { type: 'manip', widget: 'batteryOrbits', params: { h: 500, load: 2, cap: 4, dod: 0.2 }, titre: 'Une batterie, trois tours',
          consigne: 'Change la capacité de la batterie. Regarde jusqu’où elle descend à chaque ombre.',
          texte: { decouverte: 'Dans l’ombre, la batterie se vide ; au soleil, les panneaux la rechargent. Une petite batterie descend très bas à chaque tour.', lycee: 'L’énergie prise dans l’ombre ne dépend pas de la batterie : seule la part qu’elle représente change avec la capacité.', ingenieur: 'Profondeur de décharge DoD = énergie prise dans l’ombre / (capacité × rendement de décharge). Plus elle est grande, moins la batterie supporte de cycles.' } },
        { type: 'pari', q: 'Même consommation. Tu veux ne vider qu’un cinquième de la batterie à chaque ombre, au lieu de trois cinquièmes. La batterie doit être…', ok: 1,
          options: [['un peu plus grosse.', 'L’énergie prise dans l’ombre reste la même : pour qu’elle ne fasse plus qu’un cinquième, la capacité doit tripler.'],
            ['trois fois plus grosse.', ''],
            ['de la même taille : la consommation n’a pas changé.', 'La consommation est la même, mais la part de la batterie qu’elle représente doit baisser : il faut une batterie plus grosse.']] },
        { type: 'revele', widget: 'batteryOrbits', params: { h: 500, load: 2, cap: 2, dod: 0.2 },
          texte: { decouverte: 'Pour moins vider la batterie, on la prend plus grosse.', lycee: 'La capacité est inversement proportionnelle à la profondeur de décharge visée.', ingenieur: 'La DoD admissible se lit sur la fiche du fabricant des cellules, en fonction du nombre de cycles et de la température. Le site ne la fixe pas : c’est une hypothèse à justifier.' } },
        { type: 'formule', tex: 'C = \\dfrac{P\\,t_e}{\\mathrm{DoD}\\;\\eta_{dis}}', affiche: 'C = P × t_e / (DoD × η_dis)',
          lie: { widget: 'batteryOrbits', var: 'need' }, params: { h: 500, load: 2, cap: 6, dod: 0.2 }, moteur: 'GLBattery.capacityWh',
          texte: { decouverte: 'Plus la nuit est longue et la consommation forte, plus la batterie doit être grosse.', lycee: 'P : consommation dans l’ombre (W), t_e : durée de l’ombre (h), DoD : part de la batterie qu’on accepte de vider.', ingenieur: 'Formule de dimensionnement du manuel SMAD (même calcul que GLPower.batteryForEclipse). Pire cas β = 0 : l’ombre la plus longue. Le rendement de décharge η_dis est une hypothèse.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Un satellite en orbite basse et sa consommation moyenne : les hypothèses sont écrites sur chaque ligne.', etapes: [
          { label: 'Durée de l’ombre à chaque tour (β = 0°)', calc: { fn: 'GLBattery.eclipseMinutes', args: [500, 0] }, unite: 'min', digits: 1 },
          { label: 'Énergie prise dans l’ombre, 2 W', calc: { fn: 'GLBattery.eclipseDrawWh', args: [500, 2, 0] }, unite: 'Wh', digits: 2 },
          { label: 'Capacité pour une décharge d’un cinquième, rendement 0,9 (hypothèses)', calc: { fn: 'GLBattery.capacityWh', args: [500, 2, 0.2, 0.9, 0] }, unite: 'Wh', digits: 1 },
          { label: 'Cycles de charge et décharge par an', calc: { fn: 'GLBattery.cyclesPerYear', args: [500] }, unite: 'cycles', digits: 0 }] },
        { type: 'exercice', id: 'cycles-an', enonce: 'Un satellite à 500 km passe dans l’ombre à chaque tour (β = 0 toute l’année). Combien de cycles de charge et de décharge sa batterie fait-elle en un an ?',
          reponse: { calc: { fn: 'GLBattery.cyclesPerYear', args: [500] }, unite: 'cycles', tol: { rel: 0.01 } },
          indices: [{ si: 'faux', texte: 'Un cycle par tour : nombre de tours par jour × 365,25.' }] },
        { type: 'exercice', id: 'capacite', enonce: 'Ton satellite à 500 km consomme 2 W dans l’ombre. Tu ne veux pas vider plus d’un cinquième de la batterie à chaque ombre, et tu supposes un rendement parfait. Quelle capacité lui faut-il, en Wh ?',
          reponse: { calc: { fn: 'GLBattery.capacityWh', args: [500, 2, 0.2] }, unite: 'Wh', tol: { rel: 0.03 } },
          indices: [{ si: 'unite', texte: 'Mets la durée de l’ombre en heures : des minutes divisées par 60.' }, { si: 'faux', texte: 'Calcule d’abord l’énergie prise dans l’ombre (P × t_e), puis divise par la part de batterie autorisée.' }] },
        { type: 'cheznous', widget: 'beaconVolts', params: { which: 'all' }, titre: 'Les vraies tensions de GaindéSat-1A',
          texte: 'Le réseau SatNOGS a reçu {nb} balises de tension de la batterie de GaindéSat-1A. En moyenne {vsun} au soleil et {vdark} dans l’ombre, où le courant de charge mesuré est nul. En dix-sept mois de vol à 500 km, la batterie a fait de l’ordre de {cyc17}.',
          sources: ['satnogs', 'sunuground'] },
        { type: 'exercice', id: 'tension-min', enonce: 'Dans les balises de GaindéSat-1A reçues dans l’ombre, quelle est la plus basse tension de la batterie, en volts ?',
          reponse: { calc: { fn: 'GLBattery.beaconStat', args: ['$GL_BEACONS', 'min', 0] }, unite: 'V', tol: { abs: 0.005 } },
          indices: [{ si: 'faux', texte: 'Dans le schéma précédent, choisis « Dans l’ombre » : le minimum est entouré.' }],
          correction: 'Une tension n’est pas une énergie : pour en tirer l’état de charge, il faut la courbe de décharge de la cellule, qui n’est pas publiée.' },
        { type: 'studio', decision: 'cycle-charge' },
      ],
      decisions: [{ id: 'cycle-charge', champ: 'payload.dutyPct', etiquette: 'Charge utile allumée', type: 'range', valeurs: { min: 0, max: 100, step: 5 }, unite: '%', digits: 0, defaut: 10,
        question: 'Combien de temps ta charge utile reste-t-elle allumée ? Elle compte dans la consommation de l’ombre, donc dans la taille de la batterie.',
        consequences: [{ label: 'Capacité pour une décharge d’un cinquième (plateforme 1 W, charge utile 2 W de l’Atelier par défaut)', calc: { fn: 'GLBattery.capacityWh', args: [500, { calc: { fn: 'GLBattery.loadFromDuty', args: [1, 2, '$value'] } }, 0.2] }, unite: 'Wh', digits: 1 }],
        aussi: ['platformW', 'payload.powerW'], controles: ['energie'], gabarit: 'Charge utile allumée {payload.dutyPct} % du temps, parce que…' }],
      sims: [{ href: 'sims/energie.html?h=500', label: 'Ouvrir Soleil et batterie à 500 km' }],
      annales: [], donnees: ['GL_BEACONS'],
      questionsOuvertes: ['Quelle profondeur de décharge admettent les cellules lithium-ion d’un CubeSat pour quelques milliers de cycles ? Il faut ouvrir la fiche d’un fabricant pour répondre.', 'Les tensions de GaindéSat-1A baissent-elles au fil des mois ? Que faudrait-il savoir sur la cellule pour en tirer une usure ?'],
      rappel: { q: 'Pour vider moins profondément la batterie à chaque ombre, à consommation égale, il faut…', ok: 0, options: ['une batterie plus grosse', 'des panneaux plus petits', 'voler plus bas'] },
      sources: ['satnogs', 'sunuground'],
    },

    /* ============================================================== D8 (université) */
    {
      id: 'teledetection-quantitative', code: 'D8', palier: 'D', filiere: 'OBS', etage: 'leo',
      titre: 'Télédétection quantitative : résolution, fauchée, revisite',
      accroche: 'Un pixel plus fin, c’est une bande photographiée plus étroite. Combien de jours faut-il alors pour couvrir tout le bassin arachidier ?',
      niveaux: ['universite', 'ingenieur'], dureeMin: 50,
      prerequis: [{ id: 'pixel-sol', force: 'conseille' }, { id: 'j2-heliosynchrone', force: 'conseille' }],
      objectifs: ['Relier pixel au sol, fauchée et revisite', 'Estimer le volume de données par jour et le temps de descente', 'Distinguer luminance et réflectance, niveaux 1C et 2A'],
      programme: [], statut: 'reel',
      vals: {
        ndoxGsd: { calc: { fn: 'GLPhysics.gsd', args: [550, 5.5, 200] }, unite: 'm', digits: 1, label: 'Pixel au sol de Ndox (projet imaginé)' },
        ndoxSwath: { calc: { fn: 'GLImaging.swathKm', args: [550, 5.5, 200, 1024] }, unite: 'km', digits: 1, label: 'Fauchée de Ndox' },
        ndoxWorst: { calc: { fn: 'GLImaging.coverDays', args: [550, { calc: { fn: 'GLImaging.swathKm', args: [550, 5.5, 200, 1024] } }, 'arachide', 'worst', 400] }, unite: 'jours', digits: 0, label: 'Jours pour couvrir le bassin, au pire' },
        ndoxMo: { calc: { fn: 'GLImaging.bytesPerDay', args: [NDOX + '.payload'], scale: 1e-6 }, unite: 'Mo', digits: 1, label: 'Images brutes de Ndox par jour' },
        ndoxRb: { calc: { fn: 'GLImaging.presetRb', args: ['ndox'] }, unite: 'bit/s', digits: 0, label: 'Débit de descente de Ndox' },
      },
      moment: { date: '2024', texte: 'En 2024, une équipe de l’ICRISAT publie une carte des cultures du Sénégal tirée des images Sentinel-2. Il faut voir chaque champ, et le revoir souvent pendant la saison.', src: ['icrisat-2024', 'sentinel2'] },
      ecrans: [
        { type: 'manip', widget: 'swathSweep', params: { h: 550, pixelUm: 5.5, px: 1024, focalMm: 200 }, titre: 'Couvrir le bassin arachidier',
          consigne: 'Change la focale de la caméra. Chaque trait est une bande photographiée lors d’un passage.',
          texte: { decouverte: 'Une longue focale voit petit, mais sur une bande étroite : il faut beaucoup de passages pour tout photographier.', lycee: 'La fauchée est le nombre de pixels d’une ligne multiplié par la taille du pixel au sol. Les bandes se décalent vers l’ouest à chaque tour.', ingenieur: 'Le schéma garde une seule traversée de jour par tour, sans nuages ni dépointage. La zone est une boîte posée sur les capitales régionales, pas la limite du bassin.' } },
        { type: 'pari', q: 'Tu doubles la focale de la caméra : le pixel au sol devient deux fois plus fin. Le temps pour photographier tout le bassin…', ok: 0,
          options: [['augmente : la fauchée est deux fois plus étroite.', ''],
            ['ne change pas : le satellite passe toujours au même rythme.', 'Le rythme des passages ne change pas, mais chaque passage couvre une bande deux fois plus étroite.'],
            ['diminue : on voit mieux.', 'Voir plus fin ne fait pas voir plus large : c’est l’inverse.']] },
        { type: 'revele', widget: 'swathSweep', params: { h: 550, pixelUm: 5.5, px: 1024, focalMm: 400 },
          texte: { decouverte: 'Avec une longue focale, il faut des mois pour tout couvrir : un petit satellite choisit ses cibles.', lycee: 'Pour le projet imaginé Ndox, pixel de {ndoxGsd} et fauchée de {ndoxSwath} : il faut jusqu’à {ndoxWorst} pour couvrir tout le bassin.', ingenieur: 'La revisite moyenne d’un point (2π R cos φ / (N × fauchée)) est plus courte que le temps de couverture complète : chaque bande nouvelle recouvre en partie les anciennes. Les nuages de l’hivernage allongent encore les deux.' } },
        { type: 'formule', tex: 'L = N_{px}\\,\\dfrac{h\\,p}{f},\\qquad \\rho = \\dfrac{\\pi\\,L_\\lambda\\, d^2}{E_{s}\\cos\\theta_s}', affiche: 'fauchée = N_px × h × p / f ; réflectance ρ = π L d² / (E_s cos θs)',
          lie: { widget: 'swathSweep', var: 'swathKm' }, params: { h: 550, pixelUm: 5.5, px: 1024, focalMm: 200 }, moteur: 'GLImaging.swathKm',
          texte: { decouverte: 'Le capteur mesure de la lumière ; on la convertit en part de lumière renvoyée par le sol.', lycee: 'N_px : pixels par ligne, p : taille d’une cellule, f : focale. La réflectance ρ est la part de la lumière du Soleil renvoyée vers le capteur.', ingenieur: 'La luminance L_λ mesurée devient une réflectance au sommet de l’atmosphère (niveau 1C) avec l’éclairement solaire E_s, la distance Terre-Soleil d et l’angle zénithal θs. Le niveau 2A retire en plus l’effet de l’atmosphère : c’est lui qu’on compare d’une date à l’autre.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Le gabarit Ndox de l’Atelier (projet imaginé).', etapes: [
          { label: 'Pixel au sol', calc: { fn: 'GLPhysics.gsd', args: [550, 5.5, 200] }, unite: 'm', digits: 1 },
          { label: 'Fauchée', calc: { fn: 'GLImaging.swathKm', args: [550, 5.5, 200, 1024] }, unite: 'km', digits: 1 },
          { label: 'Revisite moyenne d’un point du bassin', calc: { fn: 'GLMission.revisitDays', args: [550, { calc: { fn: 'GLImaging.swathKm', args: [550, 5.5, 200, 1024] } }, { calc: { fn: 'GLImaging.region', args: ['arachide'], pick: 'lat' } }] }, unite: 'jours', digits: 0 },
          { label: 'Images brutes par jour', calc: { fn: 'GLImaging.bytesPerDay', args: [NDOX + '.payload'], scale: 1e-6 }, unite: 'Mo', digits: 1 },
          { label: 'Contact nécessaire pour les descendre', calc: { fn: 'GLImaging.downlinkMinutes', args: [{ calc: { fn: 'GLImaging.bytesPerDay', args: [NDOX + '.payload'] } }, NDOX + '.radio.rb'] }, unite: 'min/jour', digits: 1 }] },
        { type: 'exercice', id: 'gsd-ndox', enonce: 'La caméra du projet imaginé Ndox a des cellules de 5,5 µm et une focale de 200 mm, à 550 km d’altitude. Quel est le pixel au sol, en mètres ?',
          reponse: { calc: { fn: 'GLPhysics.gsd', args: [550, 5.5, 200] }, unite: 'm', tol: { rel: 0.02 } },
          indices: [{ si: 'unite', texte: 'Tout en mètres : GSD = h × p / f.' }] },
        { type: 'exercice', id: 'descente-ndox', enonce: 'Ndox produit chaque jour {ndoxMo} d’images brutes et les descend à {ndoxRb}. Combien de minutes de contact par jour lui faut-il, sans compter les en-têtes ni les répétitions ?',
          reponse: { calc: { fn: 'GLImaging.downlinkMinutes', args: [{ calc: { fn: 'GLImaging.bytesPerDay', args: [NDOX + '.payload'] } }, NDOX + '.radio.rb'] }, unite: 'min', tol: { rel: 0.03 } },
          indices: [{ si: 'unite', texte: 'Un octet fait huit bits ; un débit en bit/s donne des secondes, à diviser par 60.' }],
          correction: 'À comparer aux minutes de contact par jour de ses stations (leçon D3) : c’est le contrôle « Données » de l’Atelier.' },
        { type: 'cheznous', texte: 'Sentinel-2 photographie le Sénégal avec deux satellites, 13 bandes, des pixels de 10 m et une fauchée de 290 km : chaque lieu est survolé tous les 5 jours. Le projet imaginé Ndox, avec sa fauchée de {ndoxSwath}, ne le remplace pas : il viserait quelques parcelles, plus souvent ou à une autre heure.', sources: ['sentinel2', 'icrisat-2024'] },
        { type: 'studio', decision: 'images-jour' },
      ],
      decisions: [{ id: 'images-jour', champ: 'payload.imagesPerDay', etiquette: 'Images par jour', type: 'range', valeurs: { min: 1, max: 20, step: 1 }, digits: 0, defaut: 3, preset: 'ndox',
        question: 'Combien d’images par jour pour ta caméra ? Plus d’images, c’est plus de cibles revues, mais plus de données à descendre.',
        consequences: [{ label: 'Données par jour (caméra par défaut de l’Atelier)', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', px: 1024, bands: 3, bits: 8, imagesPerDay: '$value' }], scale: 1e-6 }, unite: 'Mo', digits: 1 },
          { label: 'Contact nécessaire à 2 400 bit/s', calc: { fn: 'GLImaging.downlinkMinutes', args: [{ calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', px: 1024, bands: 3, bits: 8, imagesPerDay: '$value' }] } }, 2400] }, unite: 'min/jour', digits: 0 }],
        aussi: ['payload.focalMm', 'payload.px', 'payload.bands'], controles: ['image', 'donnees'], gabarit: '{payload.imagesPerDay} images par jour, parce que…' }],
      sims: [{ href: 'observer.html?couche=vegetation-ndvi', label: 'Observer la végétation du Sénégal' }],
      annales: [], donnees: [],
      questionsOuvertes: ['Que la formule de revisite ignore-t-elle ? Nuages de l’hivernage, heure de passage, dépointage du satellite : lequel pèse le plus pour le bassin arachidier ?', 'Revisite moyenne ou plus longue attente : laquelle compte pour suivre la levée du mil après les premières pluies ?'],
      rappel: { q: 'À altitude et capteur égaux, une focale plus longue donne…', ok: 2, options: ['une fauchée plus large', 'une revisite plus courte', 'un pixel plus fin et une fauchée plus étroite'] },
      sources: ['sentinel2', 'icrisat-2024', 'sentiwiki-s2'],
    },
  ];

  typo(COURS);
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  for (const c of COURS) if (!G.cours.some(x => x.id === c.id)) G.cours.push(c);
  G.parts = Object.assign(G.parts || {}, { d1: COURS.map(c => c.id) });
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
