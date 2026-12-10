/* SenSpaceLab v8 — lessons E6 to E9 (palier E, « Ingénieur et agence »), lot cours-e2. Classic script: adds its lessons
 * to window.GL_COURS after data/cours.js and data/cours-b.js (contract docs/v7/contrats.md §12, schema of
 * docs/v7/R6_cours_enrichis.md §9.2, moment of plan §8.1), same pattern as cours-b.js.
 *   E6 ais-peche           AIS heard from orbit: footprint, slots, collisions (engine js/core/ais.js, GLAis)
 *   E7 besoin-impact       output, outcome, impact; useful revisit with clouds (GLImpact)
 *   E8 fin-de-vie          years in orbit without propulsion, 5- and 25-year rules (engine js/core/finvie.js, GLFinVie)
 *   E9 atelier-recherche   open data, a result that depends on its method, research subjects (GLDecay, GL_TLES)
 * No number with a unit is typed in a text: every value is { calc: { fn, args, pick?, scale? } } of a tested engine,
 * or {name} of lesson.vals, or the text object carries its sources (ids of GL_SOURCES, new ones in data/sources-e2.js).
 * Widgets: js/ui/diagram-e2/diagrams.js. Decisions write real fields of GLMission.defaults().
 * French typography (narrow no-break space before : ; ? ! and inside « ») is applied once at load by typo(). */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => (typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’'));
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'nom', 'public', 'date', 'etiquette']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'libelles' || key === 'questionsOuvertes' || key === 'glossaire' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'url' && k !== 'liens' && k !== 'f') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }

  const TLES = { calc: { fn: 'GLDecay.series', args: ['$GL_TLES'] } };          // the 280 public TLE of 1A, as a series
  const DEC15 = Date.UTC(2025, 11, 15), OCT1 = Date.UTC(2025, 9, 1);
  const SHIPS = (h, d) => ({ calc: { fn: 'GLAis.shipsInView', args: [h, d] } });   // d: ships per 10 000 km² (hypothesis)

  const COURS = [
    /* ============================================================== E6 */
    {
      id: 'ais-peche', code: 'E6', palier: 'E', filiere: 'OBS',
      titre: 'AIS spatial et surveillance des pêches',
      accroche: 'Chaque grand navire annonce sa position par radio, plusieurs fois par minute. Un satellite les entend tous à la fois : c’est justement le problème.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'visibilite-passages', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Expliquer comment les navires se partagent la voie radio AIS', 'Calculer la part des messages qui arrivent sans collision, vue de l’orbite', 'Dire ce que l’AIS ne voit pas, et ce que l’image radar ajoute', 'Choisir une altitude en pesant la zone vue et les collisions'],
      programme: [], statut: 'reel',
      moment: { date: '2026-10-28', texte: 'Atelier de Toubab Dialaw. Une constellation nationale est annoncée pour la surveillance maritime et la lutte contre la pêche illicite. Un satellite qui écoute les navires les entend-il tous ?', src: ['constellation'] },
      vals: {
        slots: { calc: { fn: 'GLAis.frame', args: [], pick: 'slots' }, unite: 'intervalles', digits: 0, label: 'Intervalles par trame d’une minute (UIT-R M.1371)' },
        slotMs: { calc: { fn: 'GLAis.slotMs', args: [] }, unite: 'ms', digits: 1, label: 'Durée d’un intervalle' },
        repA: { calc: { fn: 'GLAis.frame', args: [], pick: 'reportA' }, unite: 's', digits: 0, label: 'Classe A entre 0 et 14 nœuds : un message toutes les' },
        best: { calc: { fn: 'GLAis.bestShips', args: ['a14'] }, unite: 'navires', digits: 0, label: 'Navires de classe A en vue qui donnent le plus de messages reçus' },
      },
      ecrans: [
        { type: 'manip', widget: 'aisFootprint', params: { h: 600, density: 1, report: 'a14' },
          texte: { lycee: 'Monte le satellite : la zone qu’il voit grandit, et avec elle le nombre de navires qui parlent en même temps. Dans la bande du bas, les cases rouges sont des messages perdus.', ingenieur: 'Chaque voie AIS est découpée en trames d’une minute de {slots} de {slotMs}. Les navires d’une même zone se répartissent les intervalles en s’écoutant ; vus de l’orbite, des centaines de zones qui ne s’entendent pas se superposent.' } },
        { type: 'pari', q: 'Un satellite plus haut voit une zone plus grande. Pour un navire donné, la chance d’être entendu…', ok: 1,
          options: [['augmente : il reste plus longtemps en vue, donc plus de messages sont captés.', 'Il reste plus longtemps en vue, oui, mais chacun de ses messages a bien plus de chances d’être écrasé par un autre. Regarde la bande rouge grandir.'],
            ['finit par baisser : les messages se chevauchent de plus en plus.', ''],
            ['ne change pas : la radio porte assez loin dans tous les cas.', 'La portée n’est pas la limite ici : c’est le nombre de messages par intervalle.']] },
        { type: 'revele', widget: 'aisFootprint', params: { h: 300, density: 1, report: 'a14', sweep: [300, 900] },
          texte: { lycee: 'Au-delà d’un certain nombre de navires en vue, chaque message ajouté en détruit d’autres. Avec une densité moyenne, à haute altitude, la plupart des messages deviennent illisibles.', ingenieur: 'Le nombre de messages reçus, M (1 − 1/S)^(M − 1) par voie, passe par un maximum quand M vaut environ S, soit {best} de classe A en vue. Au-delà, il baisse.' } },
        { type: 'formule', tex: 'P_{seul} = \\left(1 - \\dfrac{1}{S}\\right)^{M-1}', affiche: 'P(seul) = (1 − 1/S)^(M − 1)',
          f: ['P(seul) = (1 − 1/S)^(M − 1)', '<span class="ls-sep">ici</span>', { v: 'pct', digits: 1, unite: '%' }],
          lie: { widget: 'aisFootprint', var: 'pct' }, moteur: 'GLAis.pClear',
          texte: { lycee: 'S est le nombre d’intervalles d’une trame, M le nombre de messages envoyés sur une voie pendant cette trame. Un message passe s’il est seul dans son intervalle.', ingenieur: 'Hypothèses : intervalles indépendants d’une zone à l’autre, pas d’effet de capture, pas de retard de propagation, liaison fermée pour tous les navires. La méthode du moteur les écrit ; changer l’une d’elles est un sujet de travail.' } },
        { type: 'exemple', fade: [0, 2, 4], titre: 'Un satellite à 600 km, densité moyenne (hypothèse)', etapes: [
          { label: 'Surface vue au-dessus de l’horizon', calc: { fn: 'GLAis.footprintAreaKm2', args: [600] }, unite: 'km²', digits: 0 },
          { label: 'Navires en vue (un navire par carré de cent kilomètres de côté)', calc: { fn: 'GLAis.shipsInView', args: [600, 1] }, unite: 'navires', digits: 0 },
          { label: 'Messages par minute, deux voies', calc: { fn: 'GLAis.messagesPerFrame', args: [SHIPS(600, 1), 'a14'] }, unite: 'messages', digits: 0 },
          { label: 'Messages par intervalle et par voie', calc: { fn: 'GLAis.slotLoad', args: [SHIPS(600, 1), 'a14'] }, digits: 2 },
          { label: 'Part des messages sans collision', calc: { fn: 'GLAis.pClear', args: [SHIPS(600, 1), 'a14'], scale: 100 }, unite: '%', digits: 1 }] },
        { type: 'exercice', id: 'ais500', enonce: 'Même hypothèse de densité (un navire par carré de cent kilomètres de côté), navires de classe A qui émettent toutes les 10 s, satellite à 500 km. Quelle part des messages (en %) arrive sans collision ?',
          reponse: { calc: { fn: 'GLAis.pClear', args: [SHIPS(500, 1), 10], scale: 100 }, unite: '%', tol: { abs: 0.5 } },
          indices: [{ si: 'ordre', texte: 'Compte d’abord les messages d’une voie pendant une minute : chaque navire en envoie six, partagés entre les deux voies.' },
            { si: 'faux', texte: 'P = (1 − 1/S)^(M − 1), avec S intervalles par trame et M messages par voie et par trame.' }] },
        { type: 'cheznous', texte: 'L’AIS ne montre que les navires qui l’allument. En comparant radar et AIS sur le monde entier, une étude relayée par l’ESA trouve qu’environ 75 % des navires de pêche industrielle n’apparaissent pas dans les systèmes de suivi publics. Le Sénégal a publié en mai 2024 la liste de ses navires de pêche, avec l’appui de Global Fishing Watch. Croiser cette liste, les messages AIS et les images radar de Sentinel-1 est un vrai travail d’ingénieur, pour un secteur qui compte environ 600 000 emplois selon la FAO (chiffre non actualisé).',
          sources: ['esa-s1-ia', 'gfw-2024', 'sentiwiki-s1', 'fao-peche-2008'],
          liens: [['Observer : repérer les bateaux cachés', 'observer.html?usage=navires-invisibles'], ['La constellation annoncée', 'missions.html#constellation']] },
        { type: 'studio', decision: 'altitude-ais' },
      ],
      decisions: [{ id: 'altitude-ais', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'range', valeurs: { min: 400, max: 800, step: 10 }, unite: 'km', defaut: 550,
        question: 'Ton satellite écoute l’AIS. À quelle altitude ? Plus haut, il voit plus de mer ; plus bas, moins de messages se chevauchent.',
        consequences: [{ label: 'Navires en vue (densité moyenne, hypothèse)', calc: { fn: 'GLAis.shipsInView', args: ['$value', 1] }, digits: 0 },
          { label: 'Messages sans collision', calc: { fn: 'GLAis.pClear', args: [{ calc: { fn: 'GLAis.shipsInView', args: ['$value', 1] } }, 'a14'], scale: 100 }, unite: '%', digits: 1 },
          { label: 'Un navire donné entendu pendant un passage', calc: { fn: 'GLAis.pass', args: [{ hKm: '$value', density: 1, report: 'a14' }], pick: 'detect', scale: 100 }, unite: '%', digits: 0 }],
        aussi: ['payload.type'], controles: ['liaison', 'donnees', 'vie'], gabarit: 'Satellite AIS à {value}, parce que…' }],
      sims: [{ href: 'observer.html?usage=navires-invisibles', label: 'Ouvrir Observer : repérer les bateaux cachés' }],
      annales: [], donnees: [],
      questionsOuvertes: ['Combien de navires émettent réellement l’AIS au large du Sénégal ? Les jeux de Global Fishing Watch permettent de le mesurer (inscription gratuite).',
        'Un récepteur qui découpe sa zone en plusieurs faisceaux d’antenne réduit-il assez les collisions ? Chiffrer le gain avec le moteur, puis le comparer à une source.',
        'L’effet de capture (le message le plus fort l’emporte) change-t-il la conclusion ? Proposer un modèle et le tester contre celui de la leçon.'],
      glossaire: [['AIS', 'Système d’identification automatique : chaque navire équipé diffuse par radio sa position, sa vitesse et son identité.'],
        ['trame', 'Une minute de temps radio, découpée en intervalles égaux.'],
        ['intervalle', 'Une case de temps où un seul navire doit parler. Deux messages dans la même case se brouillent.'],
        ['SOTDMA', 'Accès multiple à répartition dans le temps auto-organisé : chaque navire réserve ses intervalles en écoutant ses voisins.']],
      agence: { texte: 'Une agence qui veut surveiller sa zone de pêche n’a pas forcément besoin de son propre récepteur : elle peut utiliser les jeux de Global Fishing Watch et les images radar Sentinel-1, puis construire au sol le croisement avec la liste des navires autorisés. Un satellite national se justifie par la souveraineté et la formation, pas par ce seul calcul.', src: ['gfw-data', 'copernicus-dataspace', 'esa-s1-ia'] },
      rappel: { q: 'Vu de l’orbite, la principale limite de l’AIS est…', ok: 1, options: ['la portée de la radio', 'les collisions entre messages de navires de zones différentes', 'la couleur de la mer'] },
      sources: ['itu-m1371', 'itu-m2084', 'constellation', 'esa-s1-ia', 'gfw-2024', 'gfw-data', 'sentiwiki-s1', 'fao-peche-2008'],
    },

    /* ============================================================== E7 */
    {
      id: 'besoin-impact', code: 'E7', palier: 'E', filiere: 'SYS',
      titre: 'Du besoin à l’impact mesuré',
      accroche: 'Un satellite peut livrer des milliers d’images sans rien changer pour personne. Entre l’image et le champ, il y a des gens, des décisions et des mesures.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'ndvi', force: 'conseille' }],
      objectifs: ['Distinguer réalisation, effet et impact', 'Écrire un indicateur mesurable, avec qui le mesure et sa situation de référence', 'Calculer une revisite utile quand les nuages s’en mêlent', 'Transformer un indicateur en exigence pour la mission'],
      programme: [], statut: 'reel',
      moment: { date: 'Février 2026', texte: 'Digital Earth Africa et l’Agence nationale de la statistique et de la démographie signent un accord de cinq ans pour cartographier le riz, l’arachide, le mil et le maïs. Dans cinq ans, comment saura-t-on si ces cartes ont servi ?', src: ['deafrica-ansd'] },
      vals: {
        rev: { calc: { fn: 'GLImpact.usefulRevisit', args: [120, 1], scale: 1 / 24 }, unite: 'jours', digits: 0, label: 'Revisite de Sentinel-2 (source ESA), sans nuages' },
        half: { calc: { fn: 'GLImpact.usefulRevisit', args: [120, 0.5], scale: 1 / 24 }, unite: 'jours', digits: 0, label: 'Revisite utile, ciel clair une fois sur deux' },
      },
      ecrans: [
        { type: 'manip', widget: 'impactChain', params: {},
          but: { quand: { correct: 6 }, texte: 'Tout est en place. Aucun indicateur d’impact ne se lit sur une image : il faut aller voir les gens.' },
          texte: { lycee: 'Place chaque indicateur : ce que le projet produit (réalisation), ce que les gens en font (effet), ce qui change pour eux à long terme (impact).', ingenieur: 'Ce sont les trois étages de la chaîne de résultats du glossaire de l’OCDE. Les deux premiers se mesurent pendant la mission ; le troisième demande une étude de terrain et une situation de référence relevée avant le projet.' } },
        { type: 'pari', q: 'Sentinel-2 repasse au-dessus d’un champ tous les {rev}. En saison des pluies, l’attente moyenne d’une image utile est…', ok: 1,
          options: [['la même, la revisite ne dépend pas de la météo.', 'Une image prise sous les nuages ne sert pas à un indice de végétation : il faut attendre le passage suivant.'],
            ['plus longue : il faut diviser la revisite par la probabilité de ciel clair.', ''],
            ['plus courte : deux satellites se relaient.', 'Les deux satellites sont déjà comptés dans la revisite annoncée.']] },
        { type: 'revele', widget: 'cloudRevisit', params: { revisitH: 120, p: 1 },
          texte: { lycee: 'Chaque passage nuageux est perdu. Avec un ciel clair une fois sur deux, l’attente moyenne passe à {half}.', ingenieur: 'Revisite utile = revisite ÷ p_clair, pour des passages indépendants. En vrai, les nuages durent plusieurs jours : l’attente la plus longue dépasse de loin la moyenne, et c’est elle qui compte pour une alerte.' } },
        { type: 'formule', tex: 'R_{utile} = \\dfrac{R}{p_{clair}}', affiche: 'R_utile = R / p_clair',
          f: ['R_utile = R / p_clair', '<span class="ls-sep">ici</span>', { v: 'usefulDays', digits: 1, unite: 'jours' }],
          lie: { widget: 'cloudRevisit', var: 'usefulDays' }, moteur: 'GLImpact.usefulRevisit',
          texte: 'p_clair se mesure : sur les archives d’une saison, on compte la part des passages sans nuage au-dessus de la zone. Sans cette mesure, l’indicateur « une carte par semaine » n’est qu’une promesse.' },
        { type: 'exemple', fade: [0, 1, 2], titre: 'Revisite utile d’un satellite qui repasse tous les cinq jours', etapes: [
          { label: 'Sans aucun nuage', calc: { fn: 'GLImpact.usefulRevisit', args: [120, 1], scale: 1 / 24 }, unite: 'jours', digits: 1 },
          { label: 'Ciel clair une fois sur deux', calc: { fn: 'GLImpact.usefulRevisit', args: [120, 0.5], scale: 1 / 24 }, unite: 'jours', digits: 1 },
          { label: 'Ciel clair une fois sur quatre', calc: { fn: 'GLImpact.usefulRevisit', args: [120, 0.25], scale: 1 / 24 }, unite: 'jours', digits: 1 }] },
        { type: 'exercice', id: 'utile30', enonce: 'Un satellite repasse toutes les 120 h. Sur les archives de la saison, 30 passages sur 100 sont sans nuage au-dessus de ta zone. Quelle est la revisite utile, en jours ?',
          reponse: { calc: { fn: 'GLImpact.usefulRevisit', args: [120, 0.3], scale: 1 / 24 }, unite: 'jours', tol: { abs: 0.2 } },
          indices: [{ si: 'ordre', texte: 'Le moteur travaille en heures : divise par vingt-quatre pour obtenir des jours.' },
            { si: 'faux', texte: 'p_clair = 30 / 100. Divise la revisite par p_clair.' }] },
        { type: 'cheznous', texte: 'Pour l’accord entre Digital Earth Africa et l’ANSD, la réalisation se compte (cartes livrées), l’effet se constate (qui s’en sert, pour quelle décision), l’impact demande une enquête. Une étude de l’ICRISAT a cartographié les cultures du Sénégal pour 2020 avec Sentinel-2 : plus de 75 % de bonnes réponses avec la meilleure méthode. C’est une mesure de la qualité du produit, pas encore un effet ni un impact.',
          sources: ['deafrica-ansd', 'icrisat-2024', 'ocde-glossaire-jica'],
          liens: [['Observer le Sénégal depuis l’espace', 'observer.html'], ['Méthode du moteur d’impact', 'methode.html?m=impact']] },
        { type: 'studio', decision: 'delai-usager' },
      ],
      decisions: [{ id: 'delai-usager', champ: 'latencyH', etiquette: 'Délai maximal', type: 'range', valeurs: { min: 6, max: 72, step: 6 }, unite: 'h', defaut: 48,
        question: 'Ton indicateur devient une exigence. Au plus combien d’heures entre la mesure et le produit remis à l’usager ?',
        aussi: ['goal'], controles: [], gabarit: 'Au plus {value} entre la mesure et l’usager, parce que…' }],
      sims: [{ href: 'methode.html?m=impact', label: 'Lire la méthode du moteur d’impact' }],
      annales: [], donnees: [],
      questionsOuvertes: ['Pour Ndox (Projet imaginé), quels trois indicateurs mesurables, qui les mesure, et à partir de quelle situation de référence ?',
        'Quelle part des passages de Sentinel-2 est sans nuage au-dessus du bassin arachidier en août ? La mesurer sur les archives, puis refaire le calcul de la revisite utile.',
        'Combien coûte une enquête d’impact sérieuse, comparée au coût d’un CubeSat ? Chercher des chiffres sourcés.'],
      glossaire: [['réalisation', 'Ce que le projet produit et livre : des images, des cartes, un service.'],
        ['effet', 'Ce que les usagers font des réalisations, à court et moyen terme : une décision, un changement de pratique.'],
        ['impact', 'Le changement à long terme pour les gens, voulu ou non. Il se mesure par une étude de terrain.'],
        ['situation de référence', 'La valeur d’un indicateur avant le projet, mesurée de la même façon qu’après.']],
      agence: { texte: 'Une agence qui rend compte de ses missions publie des réalisations et des effets mesurés, et ne parle d’impact que s’il a été étudié sur le terrain. Le moteur d’impact du site écrit toujours la dernière case « impact attendu, non mesuré ».', src: ['ocde-glossaire-jica'] },
      rappel: { q: 'Le nombre d’images livrées est un indicateur…', ok: 0, options: ['de réalisation', 'd’effet', 'd’impact'] },
      sources: ['deafrica-ansd', 'sentiwiki-s2', 'icrisat-2024', 'ocde-glossaire-jica', 'ocde-cad-glossaire'],
    },

    /* ============================================================== E8 */
    {
      id: 'fin-de-vie', code: 'E8', palier: 'E', filiere: 'SYS',
      titre: 'Fin de vie, débris et règles',
      accroche: 'Un CubeSat sans moteur ne choisit pas sa fin : l’altitude de départ et le Soleil décident combien d’années il restera là-haut.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 30,
      prerequis: [{ id: 'decroissance', force: 'conseille' }],
      objectifs: ['Estimer le temps en orbite d’un satellite sans propulsion', 'Vérifier une mission contre les règles des 5 et des 25 ans', 'Dire les limites du modèle au-dessus de 500 km', 'Savoir qui coordonne les fréquences d’un satellite amateur'],
      programme: [], statut: 'reel',
      moment: { date: '2026-01-21', texte: 'Dernier jeu d’éléments orbitaux publié de GaindéSat-1A : le satellite est rentré dans l’atmosphère. S’il avait été lâché plus haut, combien de temps serait-il resté en orbite ?', src: ['celestrak', 'fin-mission'] },
      vals: {
        y5: { calc: { fn: 'GLFinVie.ruleYears', args: ['fcc'] }, unite: 'ans', digits: 0, label: 'Règle de la FCC et de l’ESA (source)' },
        y25: { calc: { fn: 'GLFinVie.ruleYears', args: ['iso'] }, unite: 'ans', digits: 0, label: 'Règle ISO 24113 issue de l’IADC (source)' },
        h5: { calc: { fn: 'GLFinVie.maxAltitude', args: [5, 'moyen'] }, unite: 'km', digits: 0, label: 'Altitude maximale pour rentrer en 5 ans, Soleil moyen' },
        h25: { calc: { fn: 'GLFinVie.maxAltitude', args: [25, 'moyen'] }, unite: 'km', digits: 0, label: 'Altitude maximale pour rentrer en 25 ans, Soleil moyen' },
      },
      ecrans: [
        { type: 'manip', widget: 'deorbitRule', params: { h: 500, solar: 'moyen' }, sources: ['sws-decay'],
          texte: { lycee: 'Choisis l’altitude de départ et l’activité du Soleil. La courbe descend jusqu’à la rentrée ; les deux traits verticaux sont les règles de fin de vie.', ingenieur: 'Modèle SWS : densité exponentielle dont l’échelle de hauteur suit le flux solaire F10.7, coefficient balistique ajusté sur la vraie descente de GaindéSat-1A. Au-dessus de 500 km, la loi de densité est extrapolée.' } },
        { type: 'pari', q: 'Un CubeSat sans propulsion lâché à 550 km, avec un Soleil d’activité moyenne, rentre…', ok: 1,
          options: [['en moins de {y5}.', 'À cette altitude l’air est déjà très rare : la descente est lente au début. Essaie dans le schéma.'],
            ['entre {y5} et {y25}.', ''],
            ['après plus de {y25}.', 'C’est le cas une centaine de kilomètres plus haut. Regarde où la courbe touche le bas.']] },
        { type: 'revele', widget: 'deorbitRule', params: { h: 400, solar: 'moyen', sweep: [400, 650] }, sources: ['sws-decay'],
          texte: { lycee: 'Quelques dizaines de kilomètres de plus multiplient le temps en orbite. Avec un Soleil moyen, la règle des {y5} est tenue sous environ {h5}, celle des {y25} sous environ {h25}.', ingenieur: 'Ces deux altitudes sont au-dessus de 500 km : ce sont des extrapolations du modèle. Refais le calcul avec un Soleil calme, le cas le plus lent, avant de t’engager sur une règle.' } },
        { type: 'formule', tex: '\\dfrac{dP}{dt} = -3\\pi\\, a\\, \\rho\\, B', affiche: 'dP/dt = −3π a ρ B',
          f: ['dP/dt = −3π a ρ B', '<span class="ls-sep">temps en orbite</span>', { v: 'years', digits: 1, unite: 'ans' }],
          lie: { widget: 'deorbitRule', var: 'years' }, moteur: 'GLLifetime.decay', sources: ['sws-decay'],
          texte: { lycee: 'La période P raccourcit un peu à chaque tour à cause du frottement de l’air : ρ est la densité de l’air, B = C_D A / m le coefficient balistique du satellite.', ingenieur: 'B est ajusté pour que le modèle relie le premier et le dernier TLE publiés de GaindéSat-1A. Le document SWS annonce une incertitude d’environ 10 % du temps restant.' } },
        { type: 'exemple', fade: [0, 1, 2], titre: 'Temps en orbite, Soleil d’activité moyenne', etapes: [
          { label: 'Départ à 450 km', calc: { fn: 'GLFinVie.lifetimeYears', args: [450, 'moyen'] }, unite: 'ans', digits: 1 },
          { label: 'Départ à 500 km', calc: { fn: 'GLFinVie.lifetimeYears', args: [500, 'moyen'] }, unite: 'ans', digits: 1 },
          { label: 'Départ à 550 km (extrapolé)', calc: { fn: 'GLFinVie.lifetimeYears', args: [550, 'moyen'] }, unite: 'ans', digits: 1 },
          { label: 'Départ à 550 km, Soleil calme (extrapolé)', calc: { fn: 'GLFinVie.lifetimeYears', args: [550, 'calme'] }, unite: 'ans', digits: 1 }] },
        { type: 'exercice', id: 'apres3ans', enonce: 'Ton CubeSat sans propulsion est lâché à 550 km, avec un Soleil d’activité moyenne, pour une mission de 3 ans. Combien d’années restera-t-il en orbite après la fin de la mission ?',
          reponse: { calc: { fn: 'GLFinVie.yearsAfterMission', args: [550, 3, 'moyen'] }, unite: 'ans', tol: { abs: 0.3 } },
          correction: 'Un peu plus de cinq ans : la règle ISO est tenue, pas celle de la FCC.',
          indices: [{ si: 'faux', texte: 'Calcule le temps total en orbite depuis l’altitude de départ, puis retire la durée de la mission : l’orbite descend aussi pendant la mission.' }] },
        { type: 'cheznous', texte: 'Les règles de fin de vie viennent de l’IADC, le comité de coordination des agences spatiales sur les débris : ses lignes directrices de 2002 ont servi de base à celles des Nations unies en 2007. La norme ISO 24113 limite à 25 ans la présence en orbite basse après la mission ; la FCC aux États-Unis et l’ESA pour ses nouvelles missions sont passées à 5 ans. Les fréquences d’un satellite qui utilise les bandes amateurs sont coordonnées avant le lancement par l’IARU, en accord avec le Règlement des radiocommunications de l’UIT.',
          sources: ['nasa-odpo-mitigation', 'esa-zero-debris', 'iso-24113-stokes', 'fcc-5ans', 'iaru-coord'],
          liens: [['Méthode du moteur de durée de vie', 'methode.html?m=lifetime'], ['La vie de GaindéSat-1A', 'sims/vie-1a.html']] },
        { type: 'studio', decision: 'altitude-fin-de-vie' },
      ],
      decisions: [{ id: 'altitude-fin-de-vie', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'range', valeurs: { min: 300, max: 650, step: 10 }, unite: 'km', defaut: 500,
        question: 'À quelle altitude places-tu ta mission, sachant qu’elle doit rentrer dans les délais après sa fin ?',
        consequences: [{ label: 'Temps en orbite, Soleil moyen', calc: { fn: 'GLFinVie.lifetimeYears', args: ['$value', 'moyen'] }, unite: 'ans', digits: 1 },
          { label: 'Temps en orbite, Soleil calme', calc: { fn: 'GLFinVie.lifetimeYears', args: ['$value', 'calme'] }, unite: 'ans', digits: 1 }],
        aussi: ['monthsWanted'], controles: ['vie'], gabarit: 'Altitude {value}, parce que…' }],
      sims: [{ href: 'sims/vie-1a.html', label: 'Ouvrir La vie de GaindéSat-1A' }],
      annales: [], donnees: ['GL_TLES'],
      questionsOuvertes: ['Une voile de freinage sur un 3U : de combien raccourcit-elle la descente ? Le moteur répond si l’on change B ; trouver une source pour la surface d’une voile réelle.',
        'Quelle règle de fin de vie s’applique à une mission sénégalaise ? Chercher les textes nationaux et ceux du pays qui autorise le lancement.',
        'Que reste-t-il d’un CubeSat à la rentrée ? Chercher une étude sourcée sur la tenue des matériaux.'],
      glossaire: [['débris spatial', 'Tout objet humain en orbite qui ne sert plus : satellite éteint, étage de fusée, fragment.'],
        ['IADC', 'Comité de coordination inter-agences sur les débris spatiaux, qui réunit des agences spatiales.'],
        ['coefficient balistique', 'B = C_D A / m : plus il est grand, plus l’air freine le satellite.']],
      agence: { texte: 'Une agence qui fait voler un CubeSat sans propulsion choisit une altitude qui tient la règle de fin de vie même avec un Soleil calme, le cas où la descente est la plus lente.', src: ['iso-24113-stokes', 'esa-zero-debris'] },
      rappel: { q: 'Sans propulsion, pour rentrer plus vite après la mission, il faut surtout…', ok: 0, options: ['partir plus bas', 'partir plus haut', 'émettre moins souvent'] },
      sources: ['iso-24113-stokes', 'fcc-5ans', 'esa-zero-debris', 'nasa-odpo-mitigation', 'iaru-coord', 'sws-decay', 'celestrak', 'fin-mission'],
    },

    /* ============================================================== E9 */
    {
      id: 'atelier-recherche', code: 'E9', palier: 'E', filiere: 'SYS',
      titre: 'Atelier de recherche : données, méthodes, sujets',
      accroche: 'Les données publiques de GaindéSat-1A, les archives des satellites d’observation et les moteurs du site suffisent pour un vrai travail de recherche. À une condition : écrire sa méthode.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'decroissance', force: 'conseille' }],
      objectifs: ['Trouver les jeux de données ouverts utiles à un sujet', 'Montrer qu’un résultat dépend de sa méthode, et l’écrire', 'Rédiger une note technique qu’un autre peut refaire', 'Choisir un sujet et la question qu’il pose'],
      programme: [], statut: 'reel',
      moment: { date: '2025-08-23', texte: 'Une station au sol ouverte reçoit une trame de GaindéSat-1A. Elle est publique, comme les éléments orbitaux du satellite. Que peut-on en tirer qui n’a pas encore été écrit ?', src: ['satnogs', 'celestrak'] },
      vals: {
        ntle: { calc: { fn: 'GLDecay.series', args: ['$GL_TLES'], pick: 'length' }, unite: 'TLE', digits: 0, label: 'Jeux d’éléments orbitaux publiés de 1A' },
      },
      ecrans: [
        { type: 'manip', widget: 'methodWindow', params: { date: '2025-12-15', w: 7 },
          texte: { lycee: 'Déplace la date et élargis la fenêtre de calcul. La vitesse de descente annoncée change, alors que les données sont les mêmes.', ingenieur: 'Différence centrée sur la fenêtre, calculée sur les {ntle} publiés. Une fenêtre courte suit les variations mais amplifie le bruit des TLE ; une longue lisse et retarde. Ce choix fait partie de la méthode : il s’écrit.' } },
        { type: 'pari', q: 'Mi-décembre 2025, tu mesures la descente de 1A avec une fenêtre courte, puis avec une fenêtre de deux mois. Les deux résultats…', ok: 2,
          options: [['sont égaux : ce sont les mêmes données.', 'Les données sont les mêmes, pas la question posée : sur deux mois, tu fais la moyenne d’une descente qui accélère.'],
            ['diffèrent à peine.', 'En fin de vie l’écart est grand. Élargis la fenêtre dans le schéma.'],
            ['diffèrent nettement : la descente accélère à l’intérieur de la fenêtre longue.', '']] },
        { type: 'revele', widget: 'methodWindow', params: { date: '2025-12-15', w: 1 },
          texte: { lycee: 'Plus la fenêtre est large, plus la vitesse mesurée mélange des moments différents de la vie du satellite.', ingenieur: 'Donne toujours la fenêtre, le nombre de points utilisés et la source des données, avec la date du téléchargement. Sinon personne ne peut refaire ton calcul.' } },
        { type: 'formule', tex: 'v = \\dfrac{h(t - w/2) - h(t + w/2)}{w}', affiche: 'v = (h(t − w/2) − h(t + w/2)) / w',
          f: ['v = (h(t − w/2) − h(t + w/2)) / w', '<span class="ls-sep">ici</span>', { v: 'rate', digits: 3, unite: 'km/jour' }],
          lie: { widget: 'methodWindow', var: 'rate' }, moteur: 'GLDecay.descentRate',
          texte: 'h vient du mouvement moyen de chaque TLE (troisième loi de Kepler), interpolé linéairement entre deux TLE. w est la fenêtre, coupée aux deux bouts des données.' },
        { type: 'exemple', fade: [0, 2, 3], titre: 'Le 15 décembre 2025, mêmes données, deux fenêtres', etapes: [
          { label: 'Jeux d’éléments orbitaux publiés', calc: { fn: 'GLDecay.series', args: ['$GL_TLES'], pick: 'length' }, digits: 0 },
          { label: 'Altitude moyenne ce jour-là', calc: { fn: 'GLDecay.altitudeAt', args: [TLES, DEC15] }, unite: 'km', digits: 1 },
          { label: 'Descente, fenêtre de 7 jours', calc: { fn: 'GLDecay.descentRate', args: [TLES, DEC15, 7] }, unite: 'km/jour', digits: 3 },
          { label: 'Descente, fenêtre de 60 jours', calc: { fn: 'GLDecay.descentRate', args: [TLES, DEC15, 60] }, unite: 'km/jour', digits: 3 }] },
        { type: 'exercice', id: 'descente30', enonce: 'Avec les TLE publiés de GaindéSat-1A, quelle est sa vitesse de descente le 1er octobre 2025, mesurée sur une fenêtre de 30 jours ?',
          reponse: { calc: { fn: 'GLDecay.descentRate', args: [TLES, OCT1, 30] }, unite: 'km/jour', tol: { abs: 0.02 } },
          indices: [{ si: 'faux', texte: 'Prends l’altitude au début et à la fin de la fenêtre, centrée sur la date, puis divise l’écart par la durée de la fenêtre.' }] },
        { type: 'cheznous', texte: '<p>Données ouvertes pour commencer : les éléments orbitaux de CelesTrak ; les trames et les émetteurs de SatNOGS ; les images Sentinel du Copernicus Data Space Ecosystem ; les données de la NASA (Earthdata) ; les produits de Digital Earth Africa ; les jeux de Global Fishing Watch sur l’activité de pêche. Chacun a ses conditions : citer la source, parfois s’inscrire.</p><p>Gabarit de note technique : la question ; les données (source, date du téléchargement) ; la méthode (moteur, paramètres, hypothèses) ; le résultat avec son incertitude ; les limites ; ce qu’il faudrait pour aller plus loin.</p>',
          sources: ['celestrak', 'satnogs-tx-1a', 'copernicus-dataspace', 'copernicus-legal', 'earthdata-policy', 'deafrica-cotes', 'gfw-data'],
          liens: [['Données ouvertes du site (CSV)', 'donnees.html'], ['Méthode des moteurs', 'methode.html'], ['Registre des sources', 'sources.html']] },
        { type: 'studio', decision: 'donnees-mission' },
      ],
      decisions: [{ id: 'donnees-mission', champ: 'payload.type', etiquette: 'Charge utile', type: 'choice', valeurs: 'GLMission.PAYLOADS', defaut: 'camera',
        question: 'Quelles données ta mission produira-t-elle, et comment les ouvriras-tu aux chercheurs ?',
        aussi: ['payload.messagesPerDay'], controles: ['donnees'], gabarit: 'Charge utile : {value}, parce que…' }],
      sims: [{ href: 'donnees.html', label: 'Ouvrir les données ouvertes du site' }],
      annales: [], donnees: ['GL_TLES', 'GL_BEACONS', 'GL_BEACON'],
      questionsOuvertes: ['Comparer la descente réelle de GaindéSat-1A au moteur de durée de vie nourri du flux solaire F10.7 observé jour par jour (données à trouver et citer).',
        'Mesurer, avec les jeux de Global Fishing Watch, l’activité de pêche visible par AIS dans les eaux du Sénégal, puis la comparer à des détections radar Sentinel-1.',
        'Estimer mois par mois la part des passages de Sentinel-2 sans nuage au-dessus du bassin arachidier, puis la revisite utile (leçon E7).',
        'Modéliser les collisions AIS avec effet de capture et comparer le résultat au moteur de la leçon E6.',
        'Quelle station au sol de lycée, pour quel coût, pour écouter les satellites amateurs ? Chiffrer avec des sources.'],
      glossaire: [['TLE', 'Two-Line Elements : deux lignes de texte qui décrivent l’orbite d’un objet à une date, son époque.'],
        ['reproductible', 'Qu’une autre personne peut refaire avec les mêmes données et la même méthode, en retrouvant le même résultat.'],
        ['fenêtre de calcul', 'L’intervalle de temps sur lequel on mesure une pente ou une moyenne.']],
      agence: { texte: 'Une agence qui ouvre ses données (format, date, conditions de réutilisation) reçoit en retour des analyses qu’elle n’aurait pas eu le temps de faire. Le site le fait pour les données publiques de GaindéSat-1A, sur la page Données.', src: ['celestrak', 'satnogs-tx-1a'] },
      rappel: { q: 'Deux équipes trouvent deux vitesses de descente différentes avec les mêmes TLE. Le plus probable :', ok: 1, options: ['l’une s’est trompée de satellite', 'elles n’ont pas pris la même fenêtre de calcul', 'les TLE ont changé entre-temps'] },
      sources: ['celestrak', 'satnogs', 'satnogs-tx-1a', 'copernicus-dataspace', 'copernicus-legal', 'earthdata-policy', 'deafrica-cotes', 'gfw-data'],
    },
  ];

  typo(COURS);
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  for (const c of COURS) if (!G.cours.some(x => x.id === c.id)) G.cours.push(c);
  G.parts = Object.assign(G.parts || {}, { e2: COURS.map(c => c.id) });
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
