/* SenSpaceLab v7 — lessons, first half (lot H, agent H1). Classic script: defines window.GL_COURS
 * (contract docs/v7/contrats.md §12, schema docs/v7/R6_cours_enrichis.md §9.2, format docs/journal_v7-H1.md).
 * data/cours-b.js (agent H2) is loaded after this file and pushes its lessons into GL_COURS.cours.
 *
 * No number with a unit is typed in a text: it is written {name} and computed at load time from lesson.vals[name]
 * (a call of a tested engine, marked C), or the text object carries its sources (src / sources).
 * French typography (narrow no-break space before : ; ? ! and inside « ») is applied once at load by typo().
 */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => (typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’'));
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'nom', 'public', 'date']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'libelles' || key === 'questionsOuvertes' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'url') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }

  const PALIERS = [
    { id: 'A', nom: 'Découvrir', public: '6e à 3e, curieux' },
    { id: 'B', nom: 'Lycée', public: '2nde, 1re, STIDD' },
    { id: 'C', nom: 'Terminale et Bac', public: 'Tle S1, S2, STIDD' },
    { id: 'D', nom: 'Université', public: 'Licence, master, écoles d’ingénieurs' },
    { id: 'E', nom: 'Ingénieur et agence', public: 'Ingénieurs, chercheurs, doctorants' },
  ];
  const FILIERES = [
    { id: 'CIE', nom: 'Échelles et ciel' }, { id: 'ORB', nom: 'Orbites' }, { id: 'LAN', nom: 'Lancement' },
    { id: 'NRJ', nom: 'Énergie et thermique' }, { id: 'COM', nom: 'Communications' }, { id: 'BRD', nom: 'Bord et données' },
    { id: 'OBS', nom: 'Observation de la Terre' }, { id: 'SYS', nom: 'Système et opérations' },
  ];
  /* The sky by floors (view « Ciel par étages » of cours.html): where each lesson happens, from the ground up.
   * Altitudes are not typed: the GEO floor is computed (GLPhysics.geoAltitude), the others are named only. */
  const ETAGES = [
    { id: 'lune', nom: 'Jusqu’à la Lune', texte: 'La Lune, ses phases et les éclipses.' },
    { id: 'geo', nom: 'Orbite géostationnaire', texte: 'Un tour par jour : le satellite semble immobile au-dessus de l’équateur.', calc: { fn: 'GLPhysics.geoAltitude', args: [] } },
    { id: 'meo', nom: 'Orbite moyenne', texte: 'Les satellites de navigation : GPS, Galileo.' },
    { id: 'leo', nom: 'Orbite basse', texte: 'GaindéSat-1A, la Station spatiale, les satellites d’observation.' },
    { id: 'atmo', nom: 'Traverser l’atmosphère', texte: 'Le lancement, la fusée, la rentrée.' },
    { id: 'sol', nom: 'Au sol', texte: 'Le Soleil vu de Dakar, les stations et les antennes.' },
  ];
  /* Catalogue of the 46 lessons of R6 §8 (code, title, level, track, minutes, floor). A lesson that is not written
   * yet is shown « en préparation » on the map and has no link. */
  const CATALOGUE = [
    ['A1', 'L’espace est tout près', 'A', 'CIE', 10, 'leo'], ['A2', 'Le jour sans ombre', 'A', 'CIE', 12, 'sol'],
    ['A3', 'Pourquoi l’hivernage ?', 'A', 'CIE', 12, 'sol'], ['A4', 'Les couleurs que l’œil ne voit pas', 'A', 'OBS', 12, 'leo'],
    ['A5', 'Flotter, ce n’est pas l’absence de poids', 'A', 'ORB', 10, 'leo'], ['A6', 'La fusée pousse sur ses gaz, pas sur l’air', 'A', 'LAN', 12, 'atmo'],
    ['A7', 'Trois cercles pour te trouver', 'A', 'ORB', 10, 'meo'], ['A8', 'Lire un vrai message de satellite', 'A', 'BRD', 12, 'sol'],
    ['A9', 'Phases, croissant et éclipse du 6 février 2027', 'A', 'CIE', 12, 'lune'],
    ['B1', 'Orbiter, c’est tomber en ratant la Terre', 'B', 'ORB', 15, 'leo'], ['B2', 'Plus haut, plus lent', 'B', 'ORB', 15, 'geo'],
    ['B3', 'Trente-six minutes de nuit à chaque tour', 'B', 'NRJ', 15, 'leo'], ['B4', 'Ondes radio : fréquence, longueur d’onde, antenne', 'B', 'COM', 15, 'sol'],
    ['B5', 'Un pixel, c’est combien de mètres au sol ?', 'B', 'OBS', 15, 'leo'], ['B6', 'Le NDVI : voir pousser le mil depuis l’espace', 'B', 'OBS', 15, 'leo'],
    ['B7', 'Vie et mort de GaindéSat-1A', 'B', 'SYS', 15, 'atmo'],
    ['C1', 'Gravitation universelle et vitesse de satellisation', 'C', 'ORB', 30, 'leo'], ['C2', 'Troisième loi de Kepler et orbite géostationnaire', 'C', 'ORB', 30, 'geo'],
    ['C3', 'Énergie d’un satellite et changement d’orbite', 'C', 'ORB', 30, 'geo'], ['C4', 'L’exercice STIDD 2026, lu par un ingénieur', 'C', 'SYS', 35, 'leo'],
    ['C5', 'Fusée : composition des vitesses et équation de Tsiolkovski', 'C', 'LAN', 30, 'atmo'], ['C6', 'De la cellule photoélectrique au panneau solaire', 'C', 'NRJ', 25, 'leo'],
    ['C7', 'Circuits oscillants et réception radio', 'C', 'COM', 25, 'sol'], ['C8', 'Bases deux et seize, et le vrai message de 1A', 'C', 'BRD', 25, 'sol'],
    ['D1', 'Éléments orbitaux, TLE et SGP4', 'D', 'ORB', 45, 'leo'], ['D2', 'J2 et orbite héliosynchrone', 'D', 'ORB', 45, 'leo'],
    ['D3', 'Géométrie de visibilité et passages', 'D', 'ORB', 40, 'sol'], ['D4', 'Le bilan de liaison, ligne par ligne', 'D', 'COM', 60, 'sol'],
    ['D5', 'Doppler et suivi d’un passage', 'D', 'COM', 40, 'sol'], ['D6', 'Bilan d’énergie et angle β', 'D', 'NRJ', 45, 'leo'],
    ['D7', 'Dimensionner la batterie', 'D', 'NRJ', 40, 'leo'], ['D8', 'Télédétection quantitative : résolution, fauchée, revisite', 'D', 'OBS', 50, 'leo'],
    ['D9', 'Traitement de trames réelles de GaindéSat-1A', 'D', 'BRD', 60, 'sol'], ['D10', 'Thermique d’un CubeSat : un nœud, deux faces', 'D', 'NRJ', 45, 'leo'],
    ['D11', 'ADCS : savoir où l’on pointe', 'D', 'BRD', 60, 'leo'], ['D12', 'Décroissance orbitale et activité solaire', 'D', 'SYS', 45, 'atmo'],
    ['D13', 'Chaîne de traitement d’une image : du capteur au produit', 'D', 'OBS', 45, 'sol'],
    ['E1', 'Ingénierie système : exigences, budgets, marges, revues', 'E', 'SYS', 60, 'sol'], ['E2', 'GaindéSat-1A de bout en bout : retour d’expérience', 'E', 'SYS', 60, 'leo'],
    ['E3', 'Segment sol : stations, réseau, capacité de vidage', 'E', 'COM', 45, 'sol'], ['E4', 'Constellations : combien de satellites pour quelle revisite ?', 'E', 'ORB', 60, 'leo'],
    ['E5', 'Collecte de données de capteurs au sol (stocker et retransmettre)', 'E', 'BRD', 45, 'leo'], ['E6', 'AIS spatial et surveillance des pêches', 'E', 'OBS', 45, 'leo'],
    ['E7', 'Du besoin à l’impact mesuré', 'E', 'SYS', 60, 'sol'], ['E8', 'Fin de vie, débris et règles', 'E', 'SYS', 30, 'atmo'],
    ['E9', 'Atelier de recherche : données, méthodes, sujets', 'E', 'SYS', 0, 'sol'],
  ].map(([code, titre, palier, filiere, dureeMin, etage]) => ({ code, titre, palier, filiere, dureeMin, etage }));

  /* Sources cited by these lessons that are not (yet) in data/sources.js. Same shape as GL_SOURCES entries.
   * opened: null = URL cited by the engine (echelles.js, sky.js, eclipse.js) and not reopened by H1: listed in
   * docs/sources_a_ajouter/v7-H1.md for the lot C registry. */
  const SOURCES = {
    'nasa-iss': { id: 'nasa-iss', label: 'Space Station Facts and Figures', publisher: 'NASA', url: 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/', opened: null },
    'nasa-moon': { id: 'nasa-moon', label: 'Moon Facts', publisher: 'NASA Science', url: 'https://science.nasa.gov/moon/facts/', opened: null },
    'nasa-moon-orbit': { id: 'nasa-moon-orbit', label: 'Eclipses and the Moon’s Orbit', publisher: 'NASA Goddard (Fred Espenak)', url: 'https://eclipse.gsfc.nasa.gov/SEhelp/moonorbit.html', opened: null },
    'noaa-solcalc': { id: 'noaa-solcalc', label: 'Solar Calculation Details', publisher: 'NOAA Global Monitoring Laboratory', url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html', opened: null },
  };

  const ALT1A = { calc: { fn: 'GLDecay.series', args: ['$GL_TLES'], pick: '0.h' } };     // first published TLE of 1A
  const DECL = doy => ({ calc: { fn: 'GLSky.declination', args: [doy, 12, 2025] } });
  const BYTES = { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'] } };
  const SAT_SIZES = [['1U', '1U, un cube de la taille d’une brique de lait'], ['3U', '3U, trois cubes à la suite'], ['6U', '6U, six cubes']];

  const COURS = [
    /* ================================================================== A1 */
    {
      id: 'espace-tout-pres', code: 'A1', palier: 'A', filiere: 'CIE', etage: 'leo',
      titre: 'L’espace est tout près',
      accroche: 'Si la Terre avait la taille d’un ballon de football, où volerait la Station spatiale ?',
      niveaux: ['college', 'curieux'], dureeMin: 10, prerequis: [], statut: 'reel',
      objectifs: ['Placer la Station spatiale, un satellite géostationnaire et la Lune à l’échelle d’un ballon', 'Comprendre que l’orbite basse frôle la Terre', 'Choisir l’altitude de ton satellite dans ce mince ruban'],
      vals: {
        issMm: { calc: { fn: 'GLEchelles.scaled', args: ['iss'], mul: 1000 }, unite: 'mm', digits: 0, label: 'Station spatiale, sur le ballon' },
        geoCm: { calc: { fn: 'GLEchelles.scaled', args: ['geo'], mul: 100 }, unite: 'cm', digits: 0, label: 'Géostationnaire, sur le ballon' },
        luneM: { calc: { fn: 'GLEchelles.scaled', args: ['lune'] }, unite: 'm', digits: 1, label: 'Lune, depuis le centre du ballon' },
        geoKm: { calc: { fn: 'GLPhysics.geoAltitude', args: [] }, unite: 'km', fmt: 'int', label: 'Altitude géostationnaire' },
        alt1a: { calc: ALT1A.calc, unite: 'km', digits: 0, label: 'Altitude de GaindéSat-1A au premier TLE' },
      },
      moment: { date: '2024-08-16', texte: 'GaindéSat-1A, le premier satellite du Sénégal, part vers l’espace à bord d’une fusée. Ce jour-là, à Dakar, on se demande : l’espace, c’est loin comment ?', question: 'Si la Terre était un ballon de football, à quelle distance du ballon tournerait le satellite ?', src: ['lancement'], scene: { widget: 'orbitRadius', params: { h: 500, max: 1200 } } },
      ecrans: [
        { type: 'manip', widget: 'scaleBall', params: { obj: 'iss' }, titre: 'La Terre réduite à un ballon',
          consigne: 'Choisis un objet, puis tire son repère sur la ficelle jusqu’à l’endroit où tu le crois.',
          texte: { decouverte: 'Le ballon, c’est la Terre. La ficelle part de sa surface.', lycee: 'L’échelle de la ficelle est logarithmique : chaque graduation est dix fois plus loin que la précédente.', ingenieur: 'Échelle logarithmique ; le rapport de réduction est le rayon du ballon divisé par le rayon moyen de la Terre.' } },
        { type: 'pari', q: 'Avec une Terre grosse comme un ballon de football, la Station spatiale vole…', ok: 0,
          options: [['à moins de l’épaisseur d’un doigt du ballon.', ''], ['à peu près à un pas du ballon.', 'Bien plus près : regarde l’écran suivant.'], ['au bout de la cour de l’école.', 'C’est presque la place de la Lune à cette échelle.']] },
        { type: 'revele', widget: 'scaleBall', params: { obj: 'iss' },
          texte: 'À cette échelle, la Station vole à {issMm} du ballon : moins que l’épaisseur d’un doigt. Le satellite géostationnaire est à {geoCm}, et la Lune à {luneM} du centre du ballon.' },
        { type: 'formule', widget: 'scaleBall', params: { obj: 'geo' },
          f: ['distance sur le ballon = distance réelle × rayon du ballon ÷ rayon de la Terre = ', { v: 'truthM', mul: 100, digits: 1, unite: 'cm' }],
          moteur: 'GLEchelles.toBall', texte: 'Une seule division suffit : tout est réduit dans le même rapport.' },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Où placer GaindéSat-1A sur la ficelle ?', etapes: [
          { label: 'Altitude de GaindéSat-1A au premier TLE publié', calc: ALT1A.calc, unite: 'km', digits: 0 },
          { label: 'Un kilomètre réel devient, sur le ballon', calc: { fn: 'GLEchelles.toBall', args: [1], mul: 1000 }, unite: 'mm', digits: 4 },
          { label: 'GaindéSat-1A sur le ballon', calc: { fn: 'GLEchelles.toBall', args: [ALT1A], mul: 1000 }, unite: 'mm', digits: 1 }] },
        { type: 'exercice', enonce: 'Le satellite géostationnaire tourne à {geoKm} d’altitude. À combien de centimètres du ballon faut-il le placer ?',
          reponse: { calc: { fn: 'GLEchelles.toBall', args: [{ calc: { fn: 'GLPhysics.geoAltitude', args: [] } }], mul: 100 }, unite: 'cm', digits: 0, tol: { rel: 0.08 } },
          indices: [{ si: 'x1000', texte: 'Regarde les unités : la réponse est demandée en centimètres.' }, { si: 'faux', texte: 'Multiplie l’altitude par ce que devient un kilomètre sur le ballon (étape 2 de l’exemple).' }] },
        { type: 'cheznous', texte: 'GaindéSat-1A a volé dans ce mince ruban, de son lancement en août 2024 à sa rentrée dans l’atmosphère en janvier 2026. Presque tous les satellites d’observation de la Terre y sont : à l’échelle du ballon, à moins de l’épaisseur d’un doigt.',
          src: ['celestrak', 'fin-mission'], liens: [['Ouvrir la simulation Les échelles', 'sims/echelles.html?obj=iss']] },
        { type: 'studio', decision: 'altitude-ruban' },
      ],
      decisions: [{ id: 'altitude-ruban', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'choice', valeurs: [300, 400, 500, 600], unite: 'km', defaut: 500,
        question: 'Ton satellite volera dans ce mince ruban. Choisis son altitude : plus bas, il voit plus net ; plus haut, il reste plus longtemps en orbite.',
        consequences: [{ label: 'Place sur le ballon', calc: { fn: 'GLEchelles.toBall', args: ['$value'], mul: 1000 }, unite: 'mm', digits: 1 },
          { label: 'Durée d’un tour de la Terre', calc: { fn: 'GLPhysics.period', args: ['$value'], mul: 1 / 60 }, unite: 'min', digits: 0 }],
        controles: ['vie', 'image'], gabarit: 'Altitude {value}, parce que…' }],
      sims: [{ href: 'sims/echelles.html?obj=iss', label: 'Les échelles' }],
      annales: [], donnees: ['GL_TLES'],
      glossaire: [['orbite basse', 'Les orbites les plus proches de la Terre, où volent la Station spatiale et la plupart des satellites d’observation.'], ['géostationnaire', 'Orbite où un tour dure un jour : le satellite semble immobile dans le ciel.']],
      rappel: { q: 'À l’échelle d’un ballon de football, la Station spatiale vole…', ok: 0, options: ['à moins d’un doigt du ballon', 'à un pas du ballon', 'au bout de la cour'] },
      sources: ['nasa-iss', 'nasa-moon', 'celestrak', 'lancement'],
    },

    /* ================================================================== A2 */
    {
      id: 'jour-sans-ombre', code: 'A2', palier: 'A', filiere: 'CIE', etage: 'sol',
      titre: 'Le jour sans ombre',
      accroche: 'Deux jours par an, à midi, un bâton planté à Dakar n’a plus d’ombre. Lesquels, et pourquoi ?',
      niveaux: ['college', 'curieux'], dureeMin: 12, prerequis: [], statut: 'reel',
      objectifs: ['Expliquer pourquoi l’ombre de midi disparaît deux fois par an à Dakar', 'Relier la hauteur du Soleil à la latitude et à la date', 'Retrouver une latitude à partir d’une ombre, comme Ératosthène'],
      vals: {
        zen1: { calc: { fn: 'GLSky.zenithDays', args: [14.69, 2025], pick: '0.day' }, fmt: 'doy', annee: 2025, label: 'Premier jour sans ombre à Dakar (2025)' },
        zen2: { calc: { fn: 'GLSky.zenithDays', args: [14.69, 2025], pick: '1.day' }, fmt: 'doy', annee: 2025, label: 'Second jour sans ombre à Dakar (2025)' },
        eJun: { calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(172)] }, unite: '°', digits: 0, label: 'Hauteur du Soleil à midi, 21 juin' },
        eDec: { calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(355)] }, unite: '°', digits: 0, label: 'Hauteur du Soleil à midi, 21 décembre' },
        declJun: { calc: DECL(172).calc, unite: '°', digits: 1, label: 'Déclinaison du Soleil le 21 juin' },
        ombreSL: { calc: { fn: 'GLSky.noonShadow', args: [1, '$GLMission.PLACES.saintlouis.lat', DECL(79)], pick: 'length' }, unite: 'm', digits: 2, label: 'Ombre d’un bâton d’un mètre à Saint-Louis, 20 mars' },
      },
      moment: { date: '{zen1}', texte: 'Midi solaire, dans la cour d’une école de Dakar. Un bâton bien droit est planté dans le sable… et il n’a pas d’ombre. Ce jour-là, le Soleil passe exactement au-dessus de nos têtes.', question: 'Pourquoi ce jour-là, et pas un autre ?', scene: { widget: 'gnomon', params: { jour: 119 } } },
      ecrans: [
        { type: 'manip', widget: 'gnomon', params: { jour: 32 }, titre: 'Un bâton, une ombre, une année',
          consigne: 'Tire la date le long de l’année et regarde où pointe l’ombre de midi.',
          but: { quand: { ratio: [0, 0.03] }, texte: 'Là : plus d’ombre. Le Soleil est au zénith de Dakar.' } },
        { type: 'pari', q: 'À Dakar, combien de jours par an le bâton n’a-t-il pas d’ombre à midi ?', ok: 1,
          options: [['Jamais : il y a toujours une ombre.', 'Tire la date vers fin avril, ou vers la mi-août : l’ombre disparaît.'], ['Deux jours par an.', ''], ['Tous les jours de l’été.', 'En juin, l’ombre de midi existe : elle pointe vers le sud.']] },
        { type: 'revele', widget: 'gnomon', params: { jour: 60 },
          texte: 'En 2025, le Soleil est passé au zénith de Dakar le {zen1} et le {zen2}. Entre ces deux dates, l’ombre de midi pointe vers le sud ; le reste de l’année, vers le nord. Ces deux dates sont calculées pour la latitude de Dakar.' },
        { type: 'formule', widget: 'gnomon', params: { jour: 172 },
          f: ['hauteur du Soleil à midi = 90° − |latitude − déclinaison| = ', { v: 'elevation', digits: 1, unite: '°' }],
          moteur: 'GLSky.noonElevation', texte: { decouverte: 'La déclinaison, c’est la latitude où le Soleil est au zénith ce jour-là. Elle va et vient entre les deux tropiques au fil de l’année.', lycee: 'La déclinaison du Soleil oscille au fil de l’année entre −{declJun} et +{declJun}, les latitudes des deux tropiques. Quand elle est égale à la latitude, le Soleil est au zénith.', ingenieur: 'Déclinaison calculée par les formules de la NOAA (Meeus) ; midi solaire vrai, réfraction négligée.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Le 21 juin à Dakar.', etapes: [
          { label: 'Déclinaison du Soleil le 21 juin', calc: DECL(172).calc, unite: '°', digits: 2 },
          { label: 'Hauteur du Soleil à midi à Dakar', calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(172)] }, unite: '°', digits: 1 },
          { label: 'Ombre d’un bâton d’un mètre', calc: { fn: 'GLSky.noonShadow', args: [1, 14.69, DECL(172)], pick: 'length' }, unite: 'm', digits: 2 }] },
        { type: 'exercice', enonce: 'Le 20 mars, à midi solaire, un bâton d’un mètre planté dans la cour d’un lycée de Saint-Louis donne une ombre de {ombreSL}, qui pointe vers le nord. Ce jour-là, la déclinaison du Soleil est presque nulle. Quelle est la latitude du lycée, en degrés ?',
          reponse: { calc: { fn: 'GLSky.latitudeFromShadow', args: [1, { calc: { fn: 'GLSky.noonShadow', args: [1, '$GLMission.PLACES.saintlouis.lat', DECL(79)], pick: 'length' } }, 'N', DECL(79)] }, unite: '°', digits: 1, tol: { abs: 0.5 } },
          indices: [{ si: 'faux', texte: 'L’angle entre le Soleil et la verticale se lit avec la tangente : ombre ÷ hauteur du bâton. Ajoute la déclinaison.' }, { si: 'ordre', texte: 'Tu es proche. Vérifie que ta calculatrice est en degrés.' }],
          correction: 'C’est la méthode d’Ératosthène : une ombre et une date donnent la latitude.' },
        { type: 'cheznous', texte: 'Les satellites d’observation comme Sentinel-2 passent au-dessus du Sénégal toujours à la même heure locale, en fin de matinée. Les ombres y ont toujours la même longueur : deux images de deux dates se comparent sans se tromper.',
          src: ['sentinel2'], liens: [['Ouvrir le gnomon de Dakar', 'sims/gnomon.html?ville=dakar']] },
        { type: 'studio', decision: 'heure-passage' },
      ],
      decisions: [{ id: 'heure-passage', champ: 'orbit.sso', etiquette: 'Orbite héliosynchrone', type: 'choice', valeurs: [[true, 'Toujours à la même heure locale (héliosynchrone)'], [false, 'À une heure qui change chaque jour']], defaut: true,
        question: 'Pour comparer des photos de champs d’une semaine à l’autre, ton satellite doit-il passer toujours à la même heure ?',
        consequences: [{ label: 'Inclinaison d’une orbite héliosynchrone à cette altitude', calc: { fn: 'GLMission.ssoInclination', args: [500] }, unite: '°', digits: 1 }],
        controles: ['image'], gabarit: 'Passage {value}, parce que…' }],
      sims: [{ href: 'sims/gnomon.html?ville=dakar', label: 'Le gnomon' }],
      annales: [], donnees: [],
      glossaire: [['zénith', 'Le point du ciel juste au-dessus de ta tête.'], ['déclinaison', 'La latitude où le Soleil est au zénith à midi, ce jour-là.'], ['midi solaire', 'L’instant où le Soleil est au plus haut : il ne tombe pas à midi pile à la montre.']],
      rappel: { q: 'À Dakar, l’ombre de midi disparaît…', ok: 1, options: ['jamais', 'deux jours par an', 'tout l’été'] },
      sources: ['noaa-solcalc', 'sentinel2'],
    },

    /* ================================================================== A3 */
    {
      id: 'hivernage', code: 'A3', palier: 'A', filiere: 'CIE', etage: 'sol',
      titre: 'Pourquoi l’hivernage ?',
      accroche: 'La saison des pluies ne vient pas de la distance au Soleil. D’où vient-elle ?',
      niveaux: ['college', 'curieux'], dureeMin: 12, prerequis: [{ id: 'jour-sans-ombre', force: 'conseille' }], statut: 'reel',
      objectifs: ['Réfuter l’idée que les saisons viennent de la distance au Soleil', 'Relier la hauteur du Soleil à l’éclairement du sol', 'Comparer Dakar, Paris et Le Cap à la même date'],
      vals: {
        eJun: { calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(172)] }, unite: '°', digits: 0, label: 'Dakar, 21 juin' },
        eDec: { calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(355)] }, unite: '°', digits: 0, label: 'Dakar, 21 décembre' },
        pDec: { calc: { fn: 'GLSky.noonElevation', args: [48.86, DECL(355)] }, unite: '°', digits: 0, label: 'Paris, 21 décembre' },
      },
      moment: { date: '2026-05-07', texte: 'L’Anacim publie sa prévision pour l’hivernage 2026 : une saison globalement déficitaire. Les paysans, les assureurs agricoles et les ingénieurs qui préparent des images satellite la lisent tous.', question: 'Mais au fait, pourquoi y a-t-il un hivernage ?', src: ['hivernage2026'], scene: { widget: 'seasons', params: { jour: 172 } } },
      ecrans: [
        { type: 'manip', widget: 'seasons', params: { jour: 172 }, titre: 'Le même faisceau, trois villes',
          consigne: 'Tire la date. Compare la tache de lumière à Dakar, à Paris et au Cap.' },
        { type: 'pari', q: 'Pourquoi fait-il plus chaud et plus humide à Dakar en août qu’en janvier ?', ok: 1,
          options: [['La Terre est plus près du Soleil en août.', 'C’est l’inverse : la Terre passe au plus près du Soleil début janvier. La distance ne fait pas les saisons.'],
            ['Le Soleil monte plus haut à midi, sa lumière tombe plus droit.', ''],
            ['Les nuits sont plus longues en août.', 'En août, les journées de Dakar sont un peu plus longues qu’en janvier.']] },
        { type: 'revele', widget: 'seasons', params: { jour: 172 },
          texte: { decouverte: 'En décembre, le Soleil de midi est bas à Dakar ; en juin, il est presque au-dessus de nos têtes. Plus le Soleil est bas, plus le même faisceau s’étale sur le sol : chaque carreau reçoit moins de lumière. Quand le Soleil chauffe fort au nord de l’équateur, la mousson et ses pluies remontent jusqu’au Sénégal : c’est l’hivernage.', lycee: 'À Dakar, le Soleil de midi est à {eDec} au-dessus de l’horizon le 21 décembre, et à {eJun} le 21 juin. Le même faisceau s’étale d’autant plus que le Soleil est bas : l’éclairement du sol varie comme le sinus de la hauteur du Soleil. La zone des pluies, la mousson, suit ce Soleil haut vers le nord en été.', ingenieur: 'Éclairement au sol proportionnel à sin(hauteur) ; le déplacement saisonnier de la zone de convergence intertropicale, qui apporte la mousson, suit ce forçage avec un retard de quelques semaines.' } },
        { type: 'formule', widget: 'seasons', params: { jour: 355 },
          f: ['largeur de la tache au sol = largeur du faisceau ÷ sin(hauteur du Soleil)'], moteur: 'GLSky.noonElevation',
          texte: 'Quand le Soleil est au zénith, sin(hauteur) vaut 1 : la tache est la plus petite, la lumière la plus concentrée.' },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Le 21 décembre à Dakar.', etapes: [
          { label: 'Déclinaison du Soleil le 21 décembre', calc: DECL(355).calc, unite: '°', digits: 2 },
          { label: 'Hauteur du Soleil à midi à Dakar', calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(355)] }, unite: '°', digits: 1 },
          { label: 'Hauteur du Soleil à midi à Dakar le 21 juin', calc: { fn: 'GLSky.noonElevation', args: [14.69, DECL(172)] }, unite: '°', digits: 1 }] },
        { type: 'exercice', enonce: 'Quelle est la hauteur du Soleil à midi à Paris le 21 décembre, en degrés ?',
          reponse: { calc: { fn: 'GLSky.noonElevation', args: [48.86, DECL(355)] }, unite: '°', digits: 0, tol: { abs: 1 } },
          indices: [{ si: 'faux', texte: 'Pars d’un angle droit et retire l’écart entre la latitude de Paris et la déclinaison de ce jour-là, qui est négative.' }],
          correction: 'Si bas : c’est l’hiver à Paris pendant que Dakar est en saison sèche.' },
        { type: 'cheznous', texte: 'Au Sénégal, l’hivernage décide des récoltes. L’Anacim, l’agence de la météorologie, publie chaque année une prévision de la saison des pluies, et les images satellite servent à suivre la pousse des champs.',
          src: ['hivernage2026'] },
        { type: 'studio', decision: 'saison' },
      ],
      decisions: [{ id: 'saison', champ: 'monthsWanted', etiquette: 'Durée de mission', type: 'choice', valeurs: [[6, 'Six mois : une seule saison'], [12, 'Un an : une saison des pluies et une saison sèche'], [24, 'Deux ans : deux hivernages à comparer']], unite: 'mois', defaut: 12,
        question: 'Ta mission doit suivre les champs de mil. Combien de temps doit-elle durer pour comparer deux hivernages ?',
        controles: ['vie'], gabarit: 'Mission de {value}, parce que…' }],
      sims: [{ href: 'sims/gnomon.html?ville=dakar', label: 'Le gnomon' }],
      annales: [], donnees: [],
      glossaire: [['mousson', 'Vent humide venu de l’océan qui apporte les pluies d’été en Afrique de l’Ouest.'], ['éclairement', 'Quantité de lumière reçue par une surface donnée.']],
      rappel: { q: 'Les saisons viennent surtout…', ok: 1, options: ['de la distance au Soleil', 'de la hauteur du Soleil dans le ciel', 'de la vitesse de la Terre'] },
      sources: ['hivernage2026', 'noaa-solcalc'],
    },

    /* ================================================================== A4 */
    {
      id: 'couleurs-invisibles', code: 'A4', palier: 'A', filiere: 'OBS', etage: 'leo',
      titre: 'Les couleurs que l’œil ne voit pas',
      accroche: 'Deux champs de mil ont le même vert. L’un manque d’eau. Un satellite le voit avant le paysan.',
      niveaux: ['college', 'curieux'], dureeMin: 12, prerequis: [], statut: 'reel',
      objectifs: ['Savoir que la lumière contient des bandes invisibles, comme le proche infrarouge', 'Savoir qu’une plante saine renvoie beaucoup de proche infrarouge', 'Choisir le nombre de bandes d’une caméra'],
      vals: {
        nFeuille: { calc: { fn: 'GLPhysics.ndvi', args: [0.5, 0.08] }, digits: 2, label: 'NDVI, mil en bonne santé' },
        nSeche: { calc: { fn: 'GLPhysics.ndvi', args: [0.4, 0.3] }, digits: 2, label: 'NDVI, mil qui manque d’eau' },
        nSol: { calc: { fn: 'GLPhysics.ndvi', args: [0.3, 0.25] }, digits: 2, label: 'NDVI, sol nu' },
      },
      moment: { date: 'Hivernage, région de Kaffrine', texte: 'Vus de la route, deux champs de mil voisins ont exactement le même vert. Pourtant, dans l’un, les plantes commencent à manquer d’eau. Vu de l’espace, avec la bonne caméra, la différence saute aux yeux.', question: 'Que voit le satellite que nos yeux ne voient pas ?', src: ['ndvi-nasa'], scene: { widget: 'bandMixer', params: { bande: 'pir' } } },
      ecrans: [
        { type: 'manip', widget: 'bandMixer', params: { bande: 'rouge' }, titre: 'Un champ vu dans plusieurs bandes',
          consigne: 'Change de bande. Clique sur chaque zone : mil sain, mil qui manque d’eau, sol nu, eau du fleuve.' },
        { type: 'pari', q: 'Dans le proche infrarouge, que l’œil ne voit pas, une feuille de mil en bonne santé paraît…', ok: 1,
          options: [['sombre, comme dans le rouge.', 'Essaie la bande « proche infrarouge » : la feuille devient très claire.'], ['très claire : elle renvoie beaucoup de cette lumière.', ''], ['transparente : l’infrarouge traverse les feuilles.', 'Une part traverse, mais une grande part est renvoyée : c’est elle que voit le capteur.']] },
        { type: 'revele', widget: 'bandMixer', params: { bande: 'rouge' },
          texte: 'Une feuille saine absorbe la lumière rouge pour faire sa photosynthèse, et renvoie le proche infrarouge. Une feuille qui manque d’eau renvoie plus de rouge et moins d’infrarouge. Comparer les deux bandes, c’est mesurer la santé des plantes.' },
        { type: 'formule', widget: 'bandMixer', params: { bande: 'ndvi' },
          f: ['NDVI = (PIR − rouge) ÷ (PIR + rouge) = ', { v: 'ndvi', digits: 2 }], moteur: 'GLPhysics.ndvi',
          texte: { decouverte: 'Plus le nombre est proche de 1, plus la végétation est dense et en bonne santé.', lycee: 'Le NDVI va de −1 à 1 : négatif pour l’eau, proche de zéro pour un sol nu, élevé pour une végétation dense.', ingenieur: 'Indice normalisé : insensible à un facteur d’éclairement commun aux deux bandes, sensible à l’atmosphère et au sol sous un couvert clairsemé.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Les réflectances du mil viennent de la NASA (Earth Observatory).', src: ['ndvi-nasa'], etapes: [
          { label: 'Mil en bonne santé : rouge 8 %, PIR 50 %', calc: { fn: 'GLPhysics.ndvi', args: [0.5, 0.08] }, digits: 2 },
          { label: 'Mil qui manque d’eau : rouge 30 %, PIR 40 %', calc: { fn: 'GLPhysics.ndvi', args: [0.4, 0.3] }, digits: 2 },
          { label: 'Sol nu : rouge 25 %, PIR 30 %', calc: { fn: 'GLPhysics.ndvi', args: [0.3, 0.25] }, digits: 2 }] },
        { type: 'exercice', enonce: 'Trois pixels d’une image ont ces NDVI : {nSol}, {nFeuille} et {nSeche}. Lequel est un champ de mil en bonne santé ?',
          options: ['Le premier', 'Le deuxième', 'Le troisième'], ok: 1,
          explication: 'Le NDVI le plus élevé, {nFeuille}, est celui d’une végétation dense et saine. Le premier est un sol nu, le troisième un mil qui souffre.' },
        { type: 'cheznous', texte: 'Sentinel-2, dont les images sont gratuites, observe le Sénégal dans 13 bandes, dont plusieurs dans le proche infrarouge. Le Centre de suivi écologique, à Dakar, s’en sert pour suivre la végétation et les feux de brousse.',
          src: ['sentiwiki-s2', 'cse-ndvi'] },
        { type: 'studio', decision: 'bandes' },
      ],
      decisions: [{ id: 'bandes', champ: 'payload.bands', etiquette: 'Bandes', type: 'choice', valeurs: [[1, 'Une bande : noir et blanc'], [3, 'Trois bandes : les couleurs visibles'], [4, 'Quatre bandes, avec le proche infrarouge']], defaut: 4,
        question: 'Combien de bandes ta caméra doit-elle voir ? Plus de bandes, c’est plus d’information, mais aussi plus de données à descendre au sol.',
        consequences: [{ label: 'Données d’images par jour', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', imagesPerDay: 4, px: 1024, bands: '$value', bits: 8 }], mul: 1e-6 }, unite: 'Mo', digits: 1 }],
        controles: ['donnees', 'image'], gabarit: 'Caméra à {value}, parce que…' }],
      sims: [], annales: [], donnees: [],
      glossaire: [['proche infrarouge', 'Lumière un peu au-delà du rouge, invisible pour l’œil, que les capteurs voient.'], ['réflectance', 'Part de la lumière reçue qu’une surface renvoie.'], ['bande', 'Une plage de couleurs (de longueurs d’onde) que le capteur mesure à part.']],
      rappel: { q: 'Une plante en bonne santé, dans le proche infrarouge, paraît…', ok: 0, options: ['claire', 'sombre', 'invisible'] },
      sources: ['ndvi-nasa', 'sentiwiki-s2', 'cse-ndvi'],
    },

    /* ================================================================== A5 */
    {
      id: 'flotter', code: 'A5', palier: 'A', filiere: 'ORB', etage: 'leo',
      titre: 'Flotter, ce n’est pas l’absence de poids',
      accroche: 'Dans la Station spatiale, les astronautes flottent. Pourtant la Terre les attire presque autant qu’au sol.',
      niveaux: ['college', 'curieux'], dureeMin: 10, prerequis: [{ id: 'espace-tout-pres', force: 'conseille' }], statut: 'reel',
      objectifs: ['Savoir qu’en orbite basse la pesanteur est presque celle du sol', 'Expliquer l’impesanteur par la chute libre', 'Calculer la pesanteur à une altitude'],
      vals: {
        g0: { calc: { fn: 'GLPhysics.gravityAt', args: [0] }, unite: 'm/s²', digits: 2, label: 'Pesanteur au sol' },
        g400: { calc: { fn: 'GLPhysics.gravityAt', args: [400] }, unite: 'm/s²', digits: 2, label: 'Pesanteur à l’altitude de la Station' },
        alt1a: { calc: ALT1A.calc, unite: 'km', digits: 0, label: 'Altitude de GaindéSat-1A au premier TLE' },
      },
      moment: { date: '2024-08-16', texte: 'GaindéSat-1A est lâché sur son orbite. À bord de la Station spatiale, au même moment, des astronautes flottent dans leur cabine.', question: 'Là-haut, n’y a-t-il vraiment plus de pesanteur ?', src: ['lancement'], scene: { widget: 'cannon', params: { mode: 'poids', h: 400 } } },
      ecrans: [
        { type: 'manip', widget: 'cannon', params: { mode: 'poids', h: 0 }, titre: 'Le poids en altitude',
          consigne: 'Monte l’astronaute en altitude et regarde la flèche de son poids.' },
        { type: 'pari', q: 'À l’altitude de la Station spatiale, la pesanteur vaut, par rapport au sol…', ok: 1,
          options: [['zéro : il n’y a plus de gravité dans l’espace.', 'Sans pesanteur, la Station partirait tout droit dans l’espace au lieu de tourner autour de la Terre.'], ['presque autant qu’au sol.', ''], ['à peu près la moitié.', 'Elle baisse bien moins vite : monte l’astronaute jusqu’à la Station dans le schéma.']] },
        { type: 'revele', widget: 'cannon', params: { mode: 'poids', h: 0 },
          texte: 'À l’altitude de la Station, la pesanteur vaut {g400}, contre {g0} au sol. Les astronautes flottent parce que la Station et eux tombent ensemble, sans arrêt, autour de la Terre : c’est la chute libre. Rien ne les retient contre le plancher.' },
        { type: 'formule', widget: 'cannon', params: { mode: 'poids', h: 400 },
          f: ['g(h) = g₀ × (R ÷ (R + h))² = ', { v: 'g', digits: 2, unite: 'm/s²' }], moteur: 'GLPhysics.gravityAt',
          texte: { decouverte: 'Plus on s’éloigne du centre de la Terre, plus la pesanteur baisse, mais lentement.', lycee: 'R est le rayon de la Terre, h l’altitude : la pesanteur baisse comme l’inverse du carré de la distance au centre.', ingenieur: 'Terre sphérique homogène ; l’aplatissement (J2) et la rotation sont négligés ici.' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Pesanteur au sol', calc: { fn: 'GLPhysics.gravityAt', args: [0] }, unite: 'm/s²', digits: 2 },
          { label: 'À l’altitude de la Station', calc: { fn: 'GLPhysics.gravityAt', args: [400] }, unite: 'm/s²', digits: 2 },
          { label: 'À l’altitude géostationnaire', calc: { fn: 'GLPhysics.gravityAt', args: [{ calc: { fn: 'GLPhysics.geoAltitude', args: [] } }] }, unite: 'm/s²', digits: 2 }] },
        { type: 'exercice', enonce: 'Calcule la pesanteur à l’altitude de GaindéSat-1A au premier TLE publié, {alt1a}.',
          reponse: { calc: { fn: 'GLPhysics.gravityAt', args: [ALT1A] }, unite: 'm/s²', digits: 2, tol: { rel: 0.02 } },
          indices: [{ si: 'ordre', texte: 'Compte la distance depuis le centre de la Terre (rayon plus altitude), et n’oublie pas le carré.' }, { si: 'faux', texte: 'Reprends la formule : g₀ multiplié par le carré du rapport R ÷ (R + h).' }] },
        { type: 'cheznous', texte: 'Un CubeSat comme GaindéSat-1A n’a pas besoin de moteur pour rester en orbite : une fois lancé assez vite, il tombe autour de la Terre sans s’arrêter. Seul le peu d’air qui reste à cette altitude l’a freiné, jusqu’à sa rentrée dans l’atmosphère en janvier 2026.',
          src: ['fin-mission', 'celestrak'], liens: [['Ouvrir le canon de Newton', 'sims/canon-newton.html?v=7.7']] },
        { type: 'studio', decision: 'altitude-pesanteur' },
      ],
      decisions: [{ id: 'altitude-pesanteur', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'range', valeurs: { min: 300, max: 600, step: 10 }, unite: 'km', defaut: 500,
        question: 'Ton satellite n’aura pas de moteur. À quelle altitude le places-tu ?',
        consequences: [{ label: 'Pesanteur à cette altitude', calc: { fn: 'GLPhysics.gravityAt', args: ['$value'] }, unite: 'm/s²', digits: 2 },
          { label: 'Vitesse en orbite', calc: { fn: 'GLPhysics.circularSpeed', args: ['$value'] }, unite: 'km/s', digits: 2 }],
        controles: ['vie'], gabarit: 'Altitude {value}, parce que…' }],
      sims: [{ href: 'sims/canon-newton.html?v=7.7', label: 'Le canon de Newton' }],
      annales: [], donnees: ['GL_TLES'],
      glossaire: [['impesanteur', 'Sensation de flotter quand tout ce qui nous entoure tombe en même temps que nous.'], ['chute libre', 'Mouvement d’un objet soumis à son seul poids.']],
      rappel: { q: 'Les astronautes flottent dans la Station parce que…', ok: 2, options: ['il n’y a plus de pesanteur', 'il n’y a plus d’air', 'ils tombent en même temps que la Station'] },
      sources: ['nasa-iss', 'fin-mission', 'lancement'],
    },

    /* ================================================================== A6 */
    {
      id: 'fusee-gaz', code: 'A6', palier: 'A', filiere: 'LAN', etage: 'atmo',
      titre: 'La fusée pousse sur ses gaz, pas sur l’air',
      accroche: 'Au-dessus de l’atmosphère, il n’y a plus d’air. Sur quoi la fusée pousse-t-elle ?',
      niveaux: ['college', 'curieux'], dureeMin: 12, prerequis: [], statut: 'reel',
      objectifs: ['Comprendre l’action et la réaction dans le vide', 'Voir pourquoi une fusée est surtout du carburant', 'Comprendre à quoi servent les étages'],
      vals: {
        isp: { calc: { fn: 'GLFusee.ispFromVe', args: [3] }, unite: 's', digits: 0, label: 'Impulsion spécifique, gaz éjectés à 3 km/s' },
        dv3: { calc: { fn: 'GLPhysics.deltaV', args: [{ calc: { fn: 'GLFusee.ispFromVe', args: [3] } }, 3, 1] }, unite: 'km/s', digits: 2, label: 'Vitesse gagnée, rapport de masse 3' },
        need: { calc: { fn: 'GLFusee.need', args: [500] }, unite: 'km/s', digits: 1, label: 'Vitesse nécessaire pour 500 km, avec les pertes' },
      },
      moment: { date: '2024-08-16', texte: 'La fusée qui emporte GaindéSat-1A décolle. Quelques minutes plus tard, elle a quitté l’atmosphère : autour d’elle, il n’y a plus d’air du tout. Et pourtant, elle accélère encore.', question: 'Sur quoi pousse-t-elle ?', src: ['lancement'], scene: { widget: 'rocketPush', params: { air: false } } },
      ecrans: [
        { type: 'manip', widget: 'rocketPush', params: { air: true, prop: 50000 }, titre: 'Ta fusée',
          consigne: 'Ajoute du carburant, puis un étage. Coupe l’air autour de la fusée.' },
        { type: 'pari', q: 'Dans le vide, sans air autour d’elle, une fusée…', ok: 1,
          options: [['ne peut plus accélérer : elle n’a rien sur quoi pousser.', 'Coupe l’air dans le schéma : la vitesse gagnée ne change pas.'], ['accélère quand même : elle pousse sur ses propres gaz.', ''], ['accélère seulement si elle a des ailes.', 'Sans air, des ailes ne servent à rien.']] },
        { type: 'revele', widget: 'rocketPush', params: { air: false, prop: 50000 },
          texte: 'La fusée lance ses gaz vers l’arrière à grande vitesse ; en retour, les gaz poussent la fusée vers l’avant. C’est l’action et la réaction : pas besoin d’air. Pour aller assez vite, il faut surtout beaucoup de carburant, et se débarrasser des réservoirs vides : ce sont les étages.' },
        { type: 'formule', widget: 'rocketPush', params: { prop: 150000, etages: 2 },
          f: ['Δv = vₑ × ln(m₀ ÷ m_f) ; ta fusée gagne ', { v: 'dv', digits: 2, unite: 'km/s' }], moteur: 'GLFusee.launch',
          texte: { decouverte: 'La vitesse gagnée dépend de la vitesse des gaz et de la part de carburant dans la fusée.', lycee: 'vₑ est la vitesse d’éjection des gaz, m₀ la masse au départ, m_f la masse une fois le carburant brûlé. Le logarithme rend chaque kilo de carburant de moins en moins utile : d’où les étages.', ingenieur: 'Équation de Tsiolkovski par étage ; le moteur du site répartit le carburant entre étages identiques, avec une part de structure et une charge utile fixées dans fusee.js.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Des gaz éjectés à trois kilomètres par seconde.', etapes: [
          { label: 'Impulsion spécifique correspondante', calc: { fn: 'GLFusee.ispFromVe', args: [3] }, unite: 's', digits: 0 },
          { label: 'Vitesse gagnée si la fusée pèse trois fois sa masse à vide', calc: { fn: 'GLPhysics.deltaV', args: [{ calc: { fn: 'GLFusee.ispFromVe', args: [3] } }, 3, 1] }, unite: 'km/s', digits: 2 },
          { label: 'Vitesse nécessaire pour une orbite à 500 km, pertes comprises', calc: { fn: 'GLFusee.need', args: [500] }, unite: 'km/s', digits: 1 }] },
        { type: 'exercice', enonce: 'Les moteurs d’une fusée à un étage ont une impulsion spécifique de {isp}. Au départ, la fusée pèse dix fois sa masse à vide. Quelle vitesse gagne-t-elle, en km/s ? Est-ce assez pour l’orbite ({need}) ?',
          reponse: { calc: { fn: 'GLPhysics.deltaV', args: [{ calc: { fn: 'GLFusee.ispFromVe', args: [3] } }, 10, 1] }, unite: 'km/s', digits: 2, tol: { rel: 0.03 } },
          indices: [{ si: 'x1000', texte: 'Ton résultat est en m/s : divise par mille pour l’avoir en km/s.' }, { si: 'faux', texte: 'Δv = Isp × g₀ × ln(rapport de masse), avec g₀ la pesanteur au sol.' }],
          correction: 'Pas assez avec un seul étage : c’est pourquoi les fusées en ont deux ou trois.' },
        { type: 'cheznous', texte: 'Un CubeSat ne prend pas une fusée à lui seul : il partage la place avec d’autres satellites. C’est pour cela que ses dimensions sont normalisées par la spécification CubeSat : un cube de dix centimètres de côté s’appelle 1U.',
          src: ['cds', 'lancement'], liens: [['Ouvrir la simulation Fusée', 'sims/fusee.html?ve=3']] },
        { type: 'studio', decision: 'gabarit' },
      ],
      decisions: [{ id: 'gabarit', champ: 'size', etiquette: 'Gabarit', type: 'choice', valeurs: SAT_SIZES, defaut: '1U',
        question: 'Chaque kilo coûte cher au lancement. Quel volume te faut-il vraiment ?',
        consequences: [{ label: 'Puissance crête des panneaux sur le corps', calc: { fn: 'GLMission.panelPeakW', args: ['$value', false] }, unite: 'W', digits: 1 }],
        controles: ['energie', 'image'], gabarit: 'Gabarit {value}, parce que…' }],
      sims: [{ href: 'sims/fusee.html?ve=3', label: 'Fusée' }],
      annales: [], donnees: [],
      glossaire: [['action et réaction', 'Quand un objet pousse sur un autre, l’autre pousse sur lui avec la même force, en sens inverse.'], ['étage', 'Partie de la fusée avec ses réservoirs et son moteur, larguée une fois vide.'], ['1U', 'L’unité des CubeSats : un cube de dix centimètres de côté.']],
      rappel: { q: 'Dans le vide, la fusée avance parce qu’elle…', ok: 1, options: ['pousse sur l’air', 'pousse sur ses gaz éjectés', 'est attirée par la Lune'] },
      sources: ['cds', 'lancement'],
    },

    /* ================================================================== A7 */
    {
      id: 'trois-cercles', code: 'A7', palier: 'A', filiere: 'ORB', etage: 'meo',
      titre: 'Trois cercles pour te trouver',
      accroche: 'Ton téléphone sait où il est sans rien envoyer vers l’espace. Comment ?',
      niveaux: ['college', 'curieux'], dureeMin: 10, prerequis: [], statut: 'reel',
      objectifs: ['Retrouver une position avec trois distances', 'Comprendre qu’un téléphone reçoit seulement', 'Voir pourquoi l’horloge doit être si précise'],
      vals: {
        e1us: { calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-6], mul: 1000 }, unite: 'm', digits: 0, label: 'Erreur de distance pour une microseconde' },
        e10ns: { calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-8], mul: 1000 }, unite: 'm', digits: 1, label: 'Erreur de distance pour dix nanosecondes' },
      },
      moment: { date: 'Un jour de marché à Kaolack', texte: 'Un commerçant partage sa position par téléphone pour une livraison. Son téléphone n’envoie rien vers l’espace : il écoute seulement des satellites, très loin au-dessus de lui.', question: 'Comment sait-il où il est ?', src: ['esa-navigation'], scene: { widget: 'trilateration', params: {} } },
      ecrans: [
        { type: 'manip', widget: 'trilateration', params: {}, titre: 'Trois distances, un point',
          consigne: 'Tire ton pari là où tu crois que se trouve le téléphone : là où les trois cercles se croisent.' },
        { type: 'pari', q: 'Pour se situer, le téléphone…', ok: 1,
          options: [['envoie un signal au satellite, qui lui renvoie sa position.', 'Le téléphone ne fait qu’écouter : c’est pour cela que des millions de téléphones s’en servent en même temps.'], ['écoute plusieurs satellites et mesure le temps que met chaque signal.', ''], ['utilise seulement les antennes de téléphonie.', 'Le GPS marche aussi en plein désert, loin de toute antenne.']] },
        { type: 'revele', widget: 'trilateration', params: {},
          texte: 'Chaque satellite émet « je suis ici, il est telle heure ». Le téléphone mesure le retard du signal et en déduit sa distance : il est quelque part sur un cercle. Deux cercles se croisent en deux points ; le troisième choisit le bon.' },
        { type: 'formule', widget: 'trilateration', params: { horloge: 1 },
          f: ['distance = vitesse de la lumière × durée du trajet ; erreur due à l’horloge : ', { v: 'biasKm', mul: 1000, digits: 0, unite: 'm' }], moteur: 'GLPhysics.clockErrorToDistanceKm',
          texte: { decouverte: 'La lumière va si vite qu’une toute petite erreur d’horloge déplace beaucoup le point.', lycee: 'Une erreur d’horloge s’ajoute à toutes les distances : les cercles ne se croisent plus en un point. Un quatrième satellite permet de calculer cette erreur et de la retirer.', ingenieur: 'Quatre inconnues (x, y, z, biais d’horloge) : il faut quatre pseudo-distances. Le modèle ici est plan, à deux dimensions.' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Erreur d’horloge d’une milliseconde', calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-3] }, unite: 'km', digits: 0 },
          { label: 'Erreur d’horloge d’une microseconde', calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-6], mul: 1000 }, unite: 'm', digits: 0 },
          { label: 'Erreur d’horloge de dix nanosecondes', calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-8], mul: 1000 }, unite: 'm', digits: 1 }] },
        { type: 'exercice', enonce: 'L’horloge d’un récepteur est en avance d’une microseconde, un millionième de seconde. Quelle erreur de distance cela donne-t-il, en mètres ?',
          reponse: { calc: { fn: 'GLPhysics.clockErrorToDistanceKm', args: [1e-6], mul: 1000 }, unite: 'm', digits: 0, tol: { rel: 0.05 } },
          indices: [{ si: 'x1000', texte: 'Regarde les unités : la réponse est en mètres.' }, { si: 'faux', texte: 'Multiplie la vitesse de la lumière par la durée de l’erreur.' }],
          correction: 'C’est pourquoi les satellites de navigation portent des horloges atomiques.' },
        { type: 'cheznous', texte: 'Les satellites GPS tournent en orbite moyenne, bien plus haut que GaindéSat-1A. Galileo, le système européen, fonctionne de la même façon. Au Sénégal, ces signaux servent à la navigation, à la pêche et au relevé des parcelles.',
          src: ['gps', 'esa-navigation'], liens: [['Ouvrir la simulation GPS', 'sims/gps.html?clk=3']] },
        { type: 'studio', decision: 'position-message' },
      ],
      decisions: [{ id: 'position-message', champ: 'payload.bytesPerMsg', etiquette: 'Taille d’un message', type: 'choice', valeurs: [[40, 'La mesure seule'], [52, 'La mesure et la position du capteur (trois nombres de quatre octets)']], unite: 'octets', defaut: 40,
        question: 'Tes capteurs au sol ont un récepteur GNSS. Ajoutes-tu leur position dans chaque message ?',
        consequences: [{ label: 'Données par jour pour 200 messages', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'collecte', messagesPerDay: 200, bytesPerMsg: '$value' }] }, unite: 'octets', digits: 0 }],
        controles: ['donnees'], gabarit: 'Messages de {value}, parce que…' }],
      sims: [{ href: 'sims/gps.html?clk=3', label: 'GPS' }],
      annales: [], donnees: [],
      glossaire: [['GNSS', 'Les systèmes de navigation par satellite : GPS, Galileo, GLONASS, BeiDou.'], ['trilatération', 'Trouver une position à partir de distances à des points connus.']],
      rappel: { q: 'Pour se situer, un téléphone…', ok: 1, options: ['envoie un signal au satellite', 'écoute plusieurs satellites', 'interroge une antenne'] },
      sources: ['gps', 'esa-navigation'],
    },

    /* ================================================================== A8 */
    {
      id: 'vrai-message', code: 'A8', palier: 'A', filiere: 'BRD', etage: 'sol',
      titre: 'Lire un vrai message de satellite',
      accroche: 'Une suite de chiffres et de lettres reçue de GaindéSat-1A. Que dit-elle ?',
      niveaux: ['college', 'lycee'], dureeMin: 12, prerequis: [], statut: 'reel',
      objectifs: ['Passer de l’hexadécimal au binaire et au décimal', 'Comprendre qu’un format donne un sens aux octets', 'Décoder la tension de la batterie de GaindéSat-1A'],
      vals: {
        nOct: { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: 'length' }, unite: 'octets', fmt: 'int', label: 'Taille de la trame' },
        byte39: { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: '39' }, fmt: 'int', label: 'Octet n° 39' },
        pas: { calc: { fn: 'GLPhysics.decodeBatteryVoltage', args: [1], mul: 1000 }, unite: 'mV', digits: 0, label: 'Pas de mesure de la tension' },
        batt: { calc: { fn: 'GLBeacon.value', args: [BYTES, '$GLBeacon.FIELDS.4'], mul: 0.001 }, unite: 'V', digits: 2, label: 'Tension de la batterie le 23/08/2025' },
      },
      moment: { date: '2025-08-23', texte: 'Une station de radioamateurs du réseau ouvert SatNOGS capte un message de GaindéSat-1A. À l’écran, une longue suite de chiffres et de lettres.', question: 'Que dit le satellite ?', src: ['satnogs'], scene: { widget: 'frameInspector', params: { index: 135 } } },
      ecrans: [
        { type: 'manip', widget: 'frameInspector', params: { index: 0 }, titre: 'La vraie trame, octet par octet',
          consigne: 'Touche les octets (ou passe dessus avec la souris). Cherche le nom du satellite, écrit en lettres quelque part dans la trame.',
          but: { quand: { char: 'G' }, texte: 'Une lettre ! Regarde les octets voisins.' } },
        { type: 'pari', q: 'Pour écrire la lettre G, l’ordinateur du satellite range…', ok: 1,
          options: [['un petit dessin de la lettre.', 'Un dessin prendrait bien plus de place : un seul octet suffit.'], ['un nombre, que tout le monde fait correspondre à G grâce au code ASCII.', ''], ['rien : les lettres ne passent pas par radio.', 'Le nom GAINDESAT est bien dans la trame : cherche-le.']] },
        { type: 'revele', widget: 'frameInspector', params: { index: 120 },
          texte: 'Chaque octet est un nombre, de 0 à 255. Selon sa place dans la trame, il veut dire une lettre, une adresse ou une mesure : c’est le format de la trame qui le dit. La trame reçue ce jour-là compte {nOct}.' },
        { type: 'formule', widget: 'frameInspector', params: { index: 39 },
          f: ['octet n° ', { v: 'index', digits: 0 }, ' = ', { v: 'byte', digits: 0 }, ' ; tension de la batterie = octet × pas de mesure'], moteur: 'GLBeacon.value',
          texte: { decouverte: 'Le format dit : à cette place, l’octet donne la tension de la batterie.', lycee: 'L’octet 39 est le 24e octet du champ d’information ; le format de la trame indique un pas de {pas}.', ingenieur: 'Champ non signé sur un octet, échelle de {pas} par unité (format de trame de GaindéSat-1A repris par beacon.js).' } },
        { type: 'exemple', fade: [0, 1], etapes: [
          { label: 'Valeur de l’octet n° 39', calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: '39' }, digits: 0 },
          { label: 'Tension de la batterie', calc: { fn: 'GLBeacon.value', args: [BYTES, '$GLBeacon.FIELDS.4'], mul: 0.001 }, unite: 'V', digits: 2 }] },
        { type: 'exercice', enonce: 'L’octet n° 39 de la trame vaut {byte39}. Le format dit : tension de la batterie = octet × {pas}. Quelle est la tension, en volts ?',
          reponse: { calc: { fn: 'GLPhysics.decodeBatteryVoltage', args: [{ calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: '39' } }] }, unite: 'V', digits: 2, tol: { abs: 0.02 } },
          indices: [{ si: 'x1000', texte: 'Ton résultat est en millivolts : divise par mille.' }, { si: 'faux', texte: 'Multiplie la valeur de l’octet par le pas, puis convertis en volts.' }],
          correction: 'Une tension normale pour une batterie lithium-ion chargée.' },
        { type: 'cheznous', texte: 'Cette trame a vraiment été reçue le 23 août 2025, et elle est publique : n’importe qui peut la retrouver sur SatNOGS. Le sens de chaque octet vient de l’étude SunuGround.',
          src: ['satnogs', 'sunuground'], liens: [['Ouvrir le décodeur', 'sims/decodeur.html?byte=39']] },
        { type: 'studio', decision: 'messages' },
      ],
      decisions: [{ id: 'messages', champ: 'payload.messagesPerDay', etiquette: 'Messages par jour', type: 'choice', valeurs: [50, 200, 1000], unite: 'messages', defaut: 200,
        question: 'Combien de messages par jour ta balise doit-elle transmettre ?',
        consequences: [{ label: 'Données par jour, messages de 40 octets', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'collecte', messagesPerDay: '$value', bytesPerMsg: 40 }] }, unite: 'octets', digits: 0 }],
        controles: ['donnees'], gabarit: '{value} par jour, parce que…' }],
      sims: [{ href: 'sims/decodeur.html?byte=39', label: 'Le décodeur' }],
      annales: [], donnees: ['GL_BEACON'],
      glossaire: [['octet', 'Un groupe de huit bits : un nombre de 0 à 255.'], ['hexadécimal', 'Écriture en base seize : chaque octet s’écrit avec deux symboles, de 00 à FF.'], ['ASCII', 'Le code commun qui fait correspondre un nombre à chaque lettre.']],
      rappel: { q: 'Un octet peut valoir…', ok: 0, options: ['de 0 à 255', 'de 0 à 9', 'de 0 à 1 000'] },
      sources: ['satnogs', 'sunuground'],
    },

    /* ================================================================== A9 */
    {
      id: 'phases-eclipse', code: 'A9', palier: 'A', filiere: 'CIE', etage: 'lune',
      titre: 'Phases, croissant et éclipse du 6 février 2027',
      accroche: 'Le croissant de Lune n’est pas l’ombre de la Terre. Et l’éclipse de 2027 se prépare dès aujourd’hui.',
      niveaux: ['college', 'curieux'], dureeMin: 12, prerequis: [], statut: 'reel',
      objectifs: ['Expliquer les phases par l’éclairage de la Lune', 'Comprendre pourquoi il n’y a pas d’éclipse chaque mois', 'Préparer l’observation de l’éclipse sans danger'],
      vals: {
        pin1: { calc: { fn: 'GLEclipse.pinholeImageMm', args: [1] }, unite: 'mm', digits: 1, label: 'Image du Soleil à un mètre du trou' },
        off: { calc: { fn: 'GLEclipse.moonMaxOffsetKm', args: [] }, unite: 'km', digits: 0, label: 'Écart maximal de la Lune à la ligne Soleil-Terre' },
      },
      moment: { date: '2027-02-06', texte: 'Une éclipse de Soleil traversera l’Afrique de l’Ouest. Depuis Dakar, la Lune cachera une partie du Soleil. Pour s’y préparer, il faut d’abord comprendre la Lune de tous les jours.', question: 'Pourquoi la Lune change-t-elle de forme chaque soir ?', src: ['eclipse-2027-nasa'], scene: { widget: 'moonPhases', params: { angle: 60 } } },
      ecrans: [
        { type: 'manip', widget: 'moonPhases', params: { angle: 0 }, titre: 'La Lune autour de la Terre',
          consigne: 'Fais tourner la Lune autour de la Terre. Regarde, à droite, ce qu’on en voit depuis Dakar.',
          but: { quand: { phase: 'Pleine lune' }, texte: 'Pleine lune : la Lune est de l’autre côté de la Terre par rapport au Soleil.' } },
        { type: 'pari', q: 'Les phases de la Lune viennent…', ok: 1,
          options: [['de l’ombre de la Terre posée sur la Lune.', 'L’ombre de la Terre ne touche la Lune que pendant les éclipses de Lune, rarement.'], ['de la part de sa moitié éclairée que l’on voit depuis la Terre.', ''], ['des nuages qui passent devant la Lune.', 'Les phases reviennent chaque mois, avec ou sans nuages.']] },
        { type: 'revele', widget: 'moonPhases', params: { angle: 0 },
          texte: 'La moitié de la Lune tournée vers le Soleil est toujours éclairée. En un mois, la Lune fait le tour de la Terre et nous montre une part plus ou moins grande de cette moitié : nouvelle lune, croissant, quartier, pleine lune, puis le retour.' },
        { type: 'formule', widget: 'moonPhases', params: { angle: 0 },
          f: ['éclipse de Soleil = nouvelle lune ET Lune sur la ligne Soleil-Terre'], moteur: 'GLEclipse.moonMaxOffsetKm',
          texte: 'L’orbite de la Lune est inclinée sur celle de la Terre : à la plupart des nouvelles lunes, elle passe au-dessus ou au-dessous du Soleil, jusqu’à {off} de la ligne. L’éclipse n’arrive que lorsque la nouvelle lune tombe près du croisement des deux orbites.' },
        { type: 'exemple', fade: [0, 1], texte: 'Un sténopé : un petit trou dans un carton, un écran derrière.', etapes: [
          { label: 'Image du Soleil, écran à un mètre', calc: { fn: 'GLEclipse.pinholeImageMm', args: [1] }, unite: 'mm', digits: 1 },
          { label: 'Image du Soleil, écran à deux mètres', calc: { fn: 'GLEclipse.pinholeImageMm', args: [2] }, unite: 'mm', digits: 1 }] },
        { type: 'exercice', enonce: 'Tu places l’écran de ton sténopé à cinquante centimètres du trou. Quelle sera la taille de l’image du Soleil, en millimètres ?',
          reponse: { calc: { fn: 'GLEclipse.pinholeImageMm', args: [0.5] }, unite: 'mm', digits: 1, tol: { rel: 0.05 } },
          indices: [{ si: 'faux', texte: 'La taille de l’image est proportionnelle à la distance de l’écran : moitié moins loin, image moitié plus petite.' }, { si: 'x1000', texte: 'Regarde les unités : la réponse est en millimètres.' }] },
        { type: 'cheznous', texte: 'Ne regarde jamais le Soleil en face, même pendant une éclipse : utilise un sténopé ou des lunettes d’éclipse certifiées. Le 6 février 2027, la carte de la NASA montre l’éclipse en Afrique de l’Ouest ; l’Escale du site détaille ce qu’on verra depuis Dakar.',
          src: ['eclipse-2027-nasa'], liens: [['Ouvrir l’Escale de l’éclipse', 'escale.html']] },
        { type: 'studio', decision: 'ailes' },
      ],
      decisions: [{ id: 'ailes', champ: 'wings', etiquette: 'Panneaux', type: 'choice', valeurs: [[false, 'Panneaux sur le corps'], [true, 'Panneaux déployables']], defaut: false,
        question: 'Comme la Lune, ton satellite n’est éclairé que d’un côté, et il passe dans l’ombre de la Terre à chaque tour. Ajoutes-tu des panneaux déployables pour récolter plus de lumière ?',
        consequences: [{ label: 'Puissance crête d’un 3U', calc: { fn: 'GLMission.panelPeakW', args: ['3U', '$value'] }, unite: 'W', digits: 1 }],
        controles: ['energie'], gabarit: 'Panneaux : {value}, parce que…' }],
      sims: [], annales: [], donnees: [],
      glossaire: [['phase', 'La forme sous laquelle on voit la partie éclairée de la Lune.'], ['sténopé', 'Un petit trou qui forme une image, sans lentille.'], ['éclipse annulaire', 'La Lune passe devant le Soleil sans le couvrir entièrement : il reste un anneau.']],
      rappel: { q: 'Le croissant de Lune vient…', ok: 1, options: ['de l’ombre de la Terre', 'de la part éclairée que l’on voit', 'des nuages'] },
      sources: ['eclipse-2027-nasa', 'nasa-moon', 'nasa-moon-orbit'],
    },

    /* ================================================================== B1 */
    {
      id: 'tomber-en-ratant', code: 'B1', palier: 'B', filiere: 'ORB', etage: 'leo',
      titre: 'Orbiter, c’est tomber en ratant la Terre',
      accroche: 'Un satellite ne flotte pas : il tombe sans arrêt. Mais il va si vite qu’il rate la Terre.',
      niveaux: ['college', 'lycee'], dureeMin: 15, prerequis: [{ id: 'flotter', force: 'conseille' }], statut: 'reel',
      objectifs: ['Voir le satellite comme un projectile', 'Trouver la vitesse de satellisation par l’essai', 'Choisir l’altitude de ton satellite et lire sa vitesse'],
      vals: {
        v0: { calc: { fn: 'GLPhysics.circularSpeed', args: [0] }, unite: 'km/s', digits: 1, label: 'Vitesse d’orbite au ras du sol' },
        v1a: { calc: { fn: 'GLPhysics.circularSpeed', args: [ALT1A] }, unite: 'km/s', digits: 2, label: 'Vitesse de GaindéSat-1A au premier TLE' },
        v100: { calc: { fn: 'GLPhysics.circularSpeed', args: [100] }, unite: 'km/s', digits: 2, label: 'Vitesse d’orbite au sommet de la montagne' },
        r7: { calc: { fn: 'GLPhysics.newtonCannon', args: [7, 100], pick: 'rangeKm' }, unite: 'km', fmt: 'int', label: 'Portée d’un tir à 7 km/s depuis la montagne' },
      },
      moment: { date: '2024-08-16', texte: 'GaindéSat-1A est lâché sur son orbite. Plus aucun moteur ne le pousse, et la Terre l’attire toujours.', question: 'Pourquoi ne retombe-t-il pas ?', src: ['lancement'], scene: { widget: 'cannon', params: { v: 7.9 } } },
      ecrans: [
        { type: 'manip', widget: 'cannon', params: { v: 5 }, titre: 'Le canon de Newton, au-dessus de Dakar',
          consigne: 'Tire depuis la montagne. Augmente la vitesse jusqu’à ce que le boulet ne retombe plus.',
          but: { quand: { outcome: 'orbit' }, texte: 'Le boulet ne retombe plus : il fait le tour de la Terre. Il est en orbite.' } },
        { type: 'pari', q: 'Si on tire de plus en plus fort, le boulet…', ok: 1,
          options: [['retombe toujours, juste plus loin.', 'Monte la vitesse jusqu’à huit kilomètres par seconde : il ne retombe plus.'], ['finit par tomber sans jamais toucher le sol, car la Terre est ronde.', ''], ['part tout droit dans l’espace dès qu’il va assez vite.', 'Il faut aller bien plus vite pour s’échapper ; avant cela, il tourne autour de la Terre.']] },
        { type: 'revele', widget: 'cannon', params: { v: 5 },
          texte: 'À {v100}, le boulet tiré du sommet de la montagne tombe exactement aussi vite que le sol se dérobe sous lui, à cause de la rondeur de la Terre. Il tombe toujours… et rate toujours la Terre : c’est une orbite.' },
        { type: 'formule', widget: 'cannon', params: { v: 7.9 },
          f: ['vitesse d’orbite = √(GM ÷ r) = ', { v: 'vOrbit', digits: 2, unite: 'km/s' }], moteur: 'GLPhysics.circularSpeed',
          texte: { decouverte: 'Plus le satellite est haut, moins il a besoin d’aller vite.', lycee: 'G est la constante de gravitation, M la masse de la Terre et r la distance au centre de la Terre. On la retrouve en écrivant que le poids fournit exactement la force centripète.', ingenieur: 'Orbite circulaire, Terre sphérique, sans traînée ; GM terrestre de physics.js.' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Vitesse d’orbite au ras du sol', calc: { fn: 'GLPhysics.circularSpeed', args: [0] }, unite: 'km/s', digits: 2 },
          { label: 'À l’altitude de la Station spatiale', calc: { fn: 'GLPhysics.circularSpeed', args: [400] }, unite: 'km/s', digits: 2 },
          { label: 'À l’altitude de GaindéSat-1A au premier TLE', calc: { fn: 'GLPhysics.circularSpeed', args: [ALT1A] }, unite: 'km/s', digits: 2 }] },
        { type: 'exercice', enonce: 'Tiré depuis le sommet de la montagne, ton boulet retombe à {r7} de Dakar. Ta vitesse de tir était…',
          options: ['trop faible pour l’orbite', 'trop forte pour l’orbite', 'exactement la vitesse d’orbite'], ok: 0,
          explication: 'S’il retombe, il n’allait pas assez vite : à {v100}, il ferait le tour de la Terre sans toucher le sol.' },
        { type: 'cheznous', texte: 'GaindéSat-1A tournait autour de la Terre à {v1a} environ, sans moteur. Il a fait le tour de la Terre plusieurs milliers de fois avant que l’air, si rare soit-il, ne le freine assez pour le faire rentrer dans l’atmosphère.',
          src: ['celestrak', 'fin-mission'], liens: [['Ouvrir le canon de Newton', 'sims/canon-newton.html?v=7.9']] },
        { type: 'studio', decision: 'altitude-vitesse' },
      ],
      decisions: [{ id: 'altitude-vitesse', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'range', valeurs: { min: 300, max: 600, step: 10 }, unite: 'km', defaut: 500,
        question: 'Première décision chiffrée de ta mission : à quelle altitude places-tu ton satellite ?',
        consequences: [{ label: 'Vitesse en orbite', calc: { fn: 'GLPhysics.circularSpeed', args: ['$value'] }, unite: 'km/s', digits: 2 },
          { label: 'Durée d’un tour', calc: { fn: 'GLPhysics.period', args: ['$value'], mul: 1 / 60 }, unite: 'min', digits: 1 }],
        controles: ['vie', 'liaison'], gabarit: 'Altitude {value}, parce que…' }],
      sims: [{ href: 'sims/canon-newton.html?v=7.9', label: 'Le canon de Newton' }],
      annales: [], donnees: ['GL_TLES'],
      glossaire: [['orbite', 'Trajectoire d’un objet qui tombe autour d’un astre sans jamais le toucher.'], ['vitesse de satellisation', 'La vitesse qu’il faut pour tourner en rond autour de la Terre à une altitude donnée.']],
      agence: { texte: 'Une agence choisit l’altitude d’un CubeSat en pesant trois choses : la netteté des images (plus bas), la durée de vie (plus haut) et ce que propose la fusée qui l’emporte.', src: ['lancement'] },
      rappel: { q: 'Un satellite en orbite…', ok: 2, options: ['flotte sans poids', 'est poussé par un moteur', 'tombe sans arrêt en ratant la Terre'] },
      sources: ['celestrak', 'fin-mission', 'lancement'],
    },
  ];

  typo(PALIERS); typo(FILIERES); typo(ETAGES); typo(CATALOGUE); typo(COURS);
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  G.version = 7;
  for (const p of PALIERS) if (!G.paliers.some(x => x.id === p.id)) G.paliers.push(p);
  for (const f of FILIERES) if (!G.filieres.some(x => x.id === f.id)) G.filieres.push(f);
  G.etages = ETAGES; G.catalogue = CATALOGUE;
  G.sources = Object.assign(G.sources || {}, SOURCES);
  for (const c of COURS.slice().reverse()) if (!G.cours.some(x => x.id === c.id)) G.cours.unshift(c);
  G.parts = Object.assign(G.parts || {}, { a: COURS.map(c => c.id) });
  G.ANCHORS = { gravitation: 'C1', kepler: 'C2', ondes: 'B4', fusee: 'C5', energie: 'B3', gps: 'A7', numerique: 'A8', 'orbites-reelles': 'B7', teledetection: 'B5' };
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, paliers: PALIERS, filieres: FILIERES, etages: ETAGES, catalogue: CATALOGUE, sources: SOURCES, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
