/* SenSpaceLab — Terminale lessons C3, C6, C7, C8 (lot « cours C », 7/12/2026). Classic script: adds its lessons to
 * window.GL_COURS, loaded after data/cours.js and data/cours-b.js (same pattern as cours-b.js).
 * Contract docs/v7/contrats.md §12, schema docs/v7/R6_cours_enrichis.md §9.2, plan of each lesson R6 §8 (palier C).
 * No number with a unit is typed in a text: it is written {name} and computed from lesson.vals[name] (a call of a tested
 * engine: GLOrbitEnergy, GLPhoton, GLOscillant, GLBases, plus GLPhysics, GLMission, GLAnnales, GLBeacon, GLDecay), or
 * the number is a datum of an exercise and an argument of the calc of its answer, or the object carries its sources.
 * Widgets: energyWell, photoEffect, cellTilt, lcTuner, byteJoin (js/ui/diagram-c/diagrams.js) ; orbitRadius and
 * frameInspector (js/ui/diagram/). Decisions write real fields of GLMission.defaults().
 * French typography (narrow no-break space before : ; ? ! and inside « ») is applied once at load by fixTypo(). */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’');
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'nom', 'public']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'questionsOuvertes' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'f') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }
  const PROG = (ref, lien, cite) => ({ classe: 'Tle S1 et S2', matiere: 'Sciences physiques', ref, lien, cite, src: 'programme' });

  const GEO = { calc: { fn: 'GLPhysics.geoAltitude', args: [] } };
  const ALT1A = { calc: { fn: 'GLDecay.series', args: ['$GL_TLES'], pick: '0.h' } };      // first published TLE of 1A
  const ALTLAST = { calc: { fn: 'GLDecay.series', args: ['$GL_TLES'], pick: '279.h' } };  // last TLE (21/01/2026)
  const BYTES = { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'] } };
  const BYTE = i => ({ calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: String(i) } });

  const COURS = [
    /* ============================================================== C3 */
    {
      id: 'energie-orbite', code: 'C3', palier: 'C', filiere: 'ORB', etage: 'geo',
      titre: 'Énergie d’un satellite et changement d’orbite',
      accroche: 'Pour monter vers une orbite plus haute, il faut pousser le satellite. Il arrive pourtant plus lent qu’au départ.',
      niveaux: ['terminale', 'universite'], dureeMin: 30,
      prerequis: [{ id: 'gravitation', force: 'conseille' }, { id: 'kepler-geostationnaire', force: 'conseille' }],
      objectifs: ['Établir Em = −GMm/(2r) sur une orbite circulaire', 'Calculer le travail à fournir pour changer d’orbite', 'Comprendre pourquoi un satellite freiné par l’air accélère'],
      programme: [PROG('P4', 'direct', 'Gravitation universelle : satellites, vitesse de libération ; énergie mécanique demandée au Bac S2 2026')],
      statut: 'reel',
      vals: {
        em600: { calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [600] }, unite: 'MJ/kg', digits: 2, label: 'Énergie mécanique par kilogramme, orbite de Sahel-Sat' },
        emGeo: { calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [GEO] }, unite: 'MJ/kg', digits: 2, label: 'Énergie mécanique par kilogramme, géostationnaire' },
        dvGeo: { calc: { fn: 'GLOrbitEnergy.hohmannDv', args: [600, GEO] }, unite: 'km/s', digits: 2, label: 'Δv du transfert de Hohmann vers le géostationnaire' },
        tGeo: { calc: { fn: 'GLOrbitEnergy.hohmannHours', args: [600, GEO] }, unite: 'h', digits: 1, label: 'Durée du transfert de Hohmann' },
        hFirst: { calc: ALT1A.calc, unite: 'km', digits: 0, label: 'Altitude de GaindéSat-1A au premier TLE' },
        hLast: { calc: ALTLAST.calc, unite: 'km', digits: 0, label: 'Altitude de GaindéSat-1A au dernier TLE' },
        emFirst: { calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [ALT1A] }, unite: 'MJ/kg', digits: 2, label: 'Em par kilogramme au premier TLE' },
        emLast: { calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [ALTLAST] }, unite: 'MJ/kg', digits: 2, label: 'Em par kilogramme au dernier TLE' },
        vFirst: { calc: { fn: 'GLPhysics.circularSpeed', args: [ALT1A] }, unite: 'km/s', digits: 2, label: 'Vitesse au premier TLE' },
        vLast: { calc: { fn: 'GLPhysics.circularSpeed', args: [ALTLAST] }, unite: 'km/s', digits: 2, label: 'Vitesse au dernier TLE' },
      },
      moment: { date: '2026-06', texte: 'Juin 2026. La dernière partie de l’exercice du Bac S2 fait monter Sahel-Sat, un satellite imaginé par l’énoncé, de son orbite basse jusqu’à l’orbite géostationnaire.', question: 'Combien d’énergie les moteurs doivent-ils fournir ?', src: ['bac-s2-2026'], scene: { widget: 'orbitRadius', params: { h: 600 } } },
      ecrans: [
        { type: 'manip', widget: 'energyWell', params: { h1: 600, h2: 600 }, titre: 'Monter d’une orbite',
          consigne: 'Tire l’orbite d’arrivée vers le haut. Regarde l’énergie mécanique, puis la vitesse à l’arrivée.',
          texte: { decouverte: 'Plus l’orbite est haute, plus l’énergie du satellite se rapproche de zéro : il faut lui en donner pour monter.', lycee: 'Trois courbes : Ec, Ep et leur somme Em, rapportées à un kilogramme de satellite. Le point plein est l’orbite de départ, le point creux l’orbite d’arrivée.', ingenieur: 'Énergies spécifiques, en mégajoules par kilogramme ; origine de Ep à l’infini. Orbites circulaires et coplanaires, poussées instantanées.' } },
        { type: 'pari', q: 'Ton satellite passe sur une orbite plus haute. Une fois arrivé, il va…', ok: 1,
          options: [['plus vite, puisque ses moteurs l’ont poussé.', 'Monte l’orbite dans le schéma et lis la vitesse à l’arrivée : elle baisse.'], ['moins vite, et pourtant son énergie a augmenté.', ''], ['à la même vitesse : seule l’altitude change.', 'La vitesse d’une orbite circulaire dépend de son rayon : regarde le schéma.']] },
        { type: 'revele', widget: 'energyWell', params: { h1: 600, h2: 600 },
          texte: { decouverte: 'En montant, le satellite gagne beaucoup d’énergie de position et perd un peu de vitesse. Au total, son énergie augmente : ce sont les moteurs qui la donnent.', lycee: 'Sur une orbite circulaire, Ec = −Em et Ep = 2 Em. En montant, Em augmente vers zéro, Ep augmente deux fois plus, et Ec diminue : le satellite arrive plus lent. Les moteurs fournissent W = Em2 − Em1.', ingenieur: 'Transfert de Hohmann : une poussée au périgée de l’ellipse de transfert, une autre à l’apogée, en {tGeo} jusqu’au géostationnaire. Le Δv total, {dvGeo}, ne se déduit pas de ΔEm seul : il dépend de l’endroit où l’on pousse.' } },
        { type: 'formule', widget: 'energyWell', params: { h1: 600, h2: 35786 },
          affiche: 'Em = Ec + Ep = −GMm / (2r)',
          f: ['E<sub>m</sub> = E<sub>c</sub> + E<sub>p</sub> = −GMm / (2r) ; par kilogramme, à l’arrivée : ', { v: 'em2', digits: 2, unite: 'MJ/kg' }], moteur: 'GLOrbitEnergy.specificEnergy',
          texte: { decouverte: 'Le signe moins veut dire que le satellite est lié à la Terre. À zéro, il s’en libère.', lycee: 'Avec v² = GM/r (leçon C1) : Ec = ½mv² = GMm/(2r) et Ep = −GMm/r, donc Em = −GMm/(2r). Le travail des moteurs vaut W = (GMm/2)(1/r₁ − 1/r₂).', ingenieur: 'GM et rayon équatorial WGS-84 de physics.js. Énergie spécifique : −μ/(2a), valable aussi pour une ellipse de demi-grand axe a.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Sahel-Sat monte de l’orbite basse de l’énoncé à l’orbite géostationnaire, avec les constantes du site.', etapes: [
          { label: 'Énergie mécanique par kilogramme au départ', calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [600] }, unite: 'MJ/kg', digits: 2 },
          { label: 'Énergie mécanique par kilogramme en orbite géostationnaire', calc: { fn: 'GLOrbitEnergy.specificEnergy', args: [GEO] }, unite: 'MJ/kg', digits: 2 },
          { label: 'Travail à fournir par kilogramme', calc: { fn: 'GLOrbitEnergy.workToRaise', args: [600, GEO, 1], mul: 1e-6 }, unite: 'MJ', digits: 2 },
          { label: 'Δv total du transfert de Hohmann', calc: { fn: 'GLOrbitEnergy.hohmannDv', args: [600, GEO] }, unite: 'km/s', digits: 2 }] },
        { type: 'exercice', id: 'w-s2', enonce: 'Avec les données du Bac S2 2026 (masse de Sahel-Sat, G, M_T, R_T, rappelées dans les Annales, et l’altitude H trouvée à la question 3.2.2), calcule le travail W des moteurs pour passer de l’orbite basse à l’orbite géostationnaire. Donne-le en gigajoules (1 GJ = 10⁹ J).',
          reponse: { calc: { fn: 'GLAnnales.solveS2', args: [], pick: 'W', mul: 1e-9 }, unite: 'GJ', digits: 2, tol: { rel: 0.02 } },
          indices: [{ si: 'signe', texte: 'Le satellite monte : son énergie mécanique augmente, W est positif.' }, { si: 'ordre', texte: 'W = (G M_T m / 2)(1/r₁ − 1/r₂), avec r₁ = R_T + h et r₂ = R_T + H, tout en mètres.' }, { si: 'faux', texte: 'As-tu converti en gigajoules ? Divise ton résultat en joules par 10⁹. Sinon, vérifie que r₁ et r₂ sont des distances au centre de la Terre, en mètres.' }],
          correction: 'Le corrigé détaillé, question 3.3.2, est dans les Annales.' },
        { type: 'cheznous',
          texte: { decouverte: 'GaindéSat-1A n’est jamais remonté. L’air très rare de l’orbite basse l’a freiné, il est descendu… et il est allé de plus en plus vite.', lycee: 'Les TLE publiés de GaindéSat-1A montrent une altitude qui baisse du premier au dernier : de {hFirst} à {hLast}. L’air très rare lui a pris de l’énergie mécanique, de {emFirst} à {emLast} par kilogramme. Sa vitesse a pourtant augmenté, de {vFirst} à {vLast} : un satellite qui perd de l’énergie descend et accélère.', ingenieur: 'Paradoxe de la traînée : la force de frottement est opposée à la vitesse, mais Ec = −Em augmente quand Em diminue. De {hFirst} à {hLast}, la vitesse circulaire passe de {vFirst} à {vLast}.' },
          src: ['celestrak', 'fin-mission'], liens: [['Ouvrir Plus haut, plus lent, deux orbites', 'sims/kepler.html?altA=600&altB=35786']] },
        { type: 'studio', decision: 'injection' },
      ],
      decisions: [{ id: 'injection', champ: 'orbit.hKm', etiquette: 'Altitude', type: 'range', valeurs: { min: 300, max: 800, step: 10 }, unite: 'km', defaut: 500,
        question: 'Sans moteur, un CubeSat reste sur l’orbite où la fusée le dépose : elle devient son orbite de mission. Choisis-la.',
        consequences: [{ label: 'Énergie mécanique par kilogramme', calc: { fn: 'GLOrbitEnergy.specificEnergy', args: ['$value'] }, unite: 'MJ/kg', digits: 2 },
          { label: 'Vitesse sur cette orbite', calc: { fn: 'GLPhysics.circularSpeed', args: ['$value'] }, unite: 'km/s', digits: 2 }],
        aussi: [], controles: ['vie', 'image'], gabarit: 'Orbite d’injection à {value}, parce que…' }],
      sims: [{ href: 'sims/kepler.html?altA=600&altB=35786', label: 'Ouvrir Plus haut, plus lent : orbite basse et géostationnaire' }],
      annales: [{ ref: 'bac-s2', q: '3.3.1' }, { ref: 'bac-s2', q: '3.3.2' }], donnees: ['GL_TLES'],
      questionsOuvertes: ['Un CubeSat de la taille de GaindéSat-1A pourrait-il emporter un petit moteur pour compenser la traînée ? Que faudrait-il savoir pour répondre ?'],
      glossaire: [['énergie mécanique', 'Somme de l’énergie cinétique et de l’énergie potentielle de gravitation.'], ['transfert de Hohmann', 'Passage d’une orbite circulaire à une autre par une demi-ellipse, avec deux poussées.'], ['Δv', 'Changement de vitesse que les moteurs doivent produire.']],
      rappel: { q: 'Quand un satellite passe sur une orbite plus haute, son énergie mécanique…', ok: 0, options: ['augmente (elle se rapproche de zéro)', 'diminue', 'ne change pas'] },
      sources: ['programme', 'bac-s2-2026', 'celestrak', 'fin-mission'],
    },

    /* ============================================================== C6 */
    {
      id: 'cellule-panneau', code: 'C6', palier: 'C', filiere: 'NRJ', etage: 'leo',
      titre: 'De la cellule photoélectrique au panneau solaire',
      accroche: 'Une lumière rouge très forte peut ne rien faire, une lumière bleue faible arracher des électrons. Cette expérience explique les panneaux solaires.',
      niveaux: ['terminale', 'universite'], dureeMin: 25,
      prerequis: [{ id: 'ombre-terre', force: 'conseille' }],
      objectifs: ['Interpréter l’effet photoélectrique avec les photons', 'Calculer E = hc/λ et un seuil', 'Calculer la puissance d’une cellule et son rendement'],
      programme: [PROG('P13', 'propose', 'Effet photoélectrique : mise en évidence et interprétation')],
      statut: 'reel',
      vals: {
        batt: { calc: { fn: 'GLBeacon.value', args: [BYTES, '$GLBeacon.FIELDS.4'], mul: 0.001 }, unite: 'V', digits: 2, label: 'Tension de la batterie le 23/08/2025' },
        aire: { calc: { fn: 'GLPhoton.cell', args: [], pick: 'areaCm2' }, unite: 'cm²', digits: 2, label: 'Surface d’une cellule du site' },
        eta: { calc: { fn: 'GLPhoton.cell', args: [], pick: 'effPct' }, unite: '%', digits: 0, label: 'Rendement d’une cellule du site' },
        tsi: { calc: { fn: 'GLPhoton.cell', args: [], pick: 'solar' }, unite: 'W/m²', digits: 0, label: 'Éclairement solaire au-dessus de l’atmosphère' },
        siGap: { calc: { fn: 'GLPhoton.cell', args: [], pick: 'siGap' }, unite: 'eV', digits: 2, label: 'Bande interdite du silicium, 300 K' },
        siSeuil: { calc: { fn: 'GLPhoton.thresholdNm', args: [{ calc: { fn: 'GLPhoton.cell', args: [], pick: 'siGap' } }] }, unite: 'nm', digits: 0, label: 'Seuil du silicium' },
        p1U: { calc: { fn: 'GLMission.panelPeakW', args: ['1U', false] }, unite: 'W', digits: 1, label: 'Puissance en plein jour d’un 1U sans panneaux déployés' },
      },
      moment: { date: '2025-08-23', texte: 'Le 23 août 2025, la trame de GaindéSat-1A reçue par SatNOGS indique une batterie à {batt}. En orbite, cette énergie vient de la lumière du Soleil, captée par des cellules solaires.', question: 'Comment la lumière devient-elle un courant électrique ?', src: ['satnogs', 'sunuground'] },
      ecrans: [
        { type: 'manip', widget: 'photoEffect', params: { w0: 2.3, lambda: 650, n: 4 }, titre: 'Des photons sur un métal',
          consigne: 'Change la longueur d’onde, puis l’intensité. Cherche quand des électrons sortent du métal.',
          but: { quand: { emits: 1 }, texte: 'Des électrons sortent : chaque photon a assez d’énergie pour en arracher un.' },
          texte: { decouverte: 'La plaque est en métal. La lumière tombe dessus, avec une seule couleur à la fois.', lycee: 'Le métal de l’exemple a un travail d’extraction W₀ : l’énergie minimale pour arracher un électron.', ingenieur: 'Seuil photoélectrique d’un métal fictif de travail d’extraction donné, sans effet de température.' } },
        { type: 'pari', q: 'Une lumière rouge très intense éclaire ce métal, qui ne réagit pas au rouge faible. Que se passe-t-il ?', ok: 2,
          options: [['Des électrons sortent : la lumière forte apporte beaucoup d’énergie.', 'L’énergie arrive par paquets, les photons. Un photon rouge reste trop faible, même s’ils sont très nombreux.'], ['Des électrons sortent, mais plus lentement.', 'Pousse l’intensité au maximum dans le schéma, en rouge : rien ne sort.'], ['Aucun électron ne sort.', '']] },
        { type: 'revele', widget: 'photoEffect', params: { w0: 2.3, lambda: 650, n: 6 },
          texte: { decouverte: 'La lumière arrive en petits grains d’énergie, les photons. Un photon rouge est trop faible pour arracher un électron ; un photon bleu ou violet y arrive.', lycee: 'Un photon donne toute son énergie à un seul électron. Si elle est plus petite que W₀, l’électron reste dans le métal. Augmenter l’intensité ajoute des photons, pas d’énergie à chacun : c’est l’interprétation d’Einstein.', ingenieur: 'Le nombre d’électrons émis suit le flux de photons ; leur énergie cinétique maximale ne dépend que de la fréquence : E_c,max = hν − W₀.' } },
        { type: 'formule', widget: 'photoEffect', params: { w0: 2.3, lambda: 400, n: 4 },
          affiche: 'E = h c / λ ; Ec,max = E − W₀',
          f: ['E = h c / λ = ', { v: 'eph', digits: 2, unite: 'eV' }, ' ; E<sub>c,max</sub> = E − W₀ = ', { v: 'ek', digits: 2, unite: 'eV' }], moteur: 'GLPhoton.photonEnergyEv',
          texte: { decouverte: 'Plus la longueur d’onde est courte, plus chaque photon porte d’énergie.', lycee: 'h est la constante de Planck et c la vitesse de la lumière. Un électronvolt est l’énergie d’un électron accéléré sous un volt. Le seuil vaut λ₀ = h c / W₀ : au-delà, plus aucun électron ne sort.', ingenieur: 'Constantes exactes du SI (CODATA 2022) : h, e et c sont fixées par définition depuis 2019.' },
          src: ['codata-2022'] },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Dans une cellule solaire, l’électron ne quitte pas le matériau. Le photon le fait passer au-dessus de la bande interdite, et le champ électrique de la jonction l’envoie dans le circuit. La bande interdite joue le rôle de W₀.', etapes: [
          { label: 'Énergie d’un photon de longueur d’onde 500 nm', calc: { fn: 'GLPhoton.photonEnergyEv', args: [500] }, unite: 'eV', digits: 2 },
          { label: 'Seuil d’une cellule au silicium', calc: { fn: 'GLPhoton.thresholdNm', args: [1.12] }, unite: 'nm', digits: 0 },
          { label: 'Lumière reçue par une cellule du site, face au Soleil', calc: { fn: 'GLPhoton.cellLightW', args: [1, 0] }, unite: 'W', digits: 2 },
          { label: 'Puissance électrique de cette cellule', calc: { fn: 'GLPhoton.cellPowerW', args: [1, 0] }, unite: 'W', digits: 2 }],
          src: ['ioffe-si', 'azur-cellule', 'tsi'] },
        { type: 'exercice', id: 'p-cellule', enonce: 'Une cellule de {aire}, de rendement {eta}, est face au Soleil, au-dessus de l’atmosphère, où l’éclairement vaut {tsi}. Quelle puissance électrique donne-t-elle, en watts ?',
          reponse: { calc: { fn: 'GLPhoton.cellPowerW', args: [1, 0] }, unite: 'W', digits: 2, tol: { rel: 0.03 } },
          indices: [{ si: 'faux', texte: 'P = η × E × S, avec la surface en mètres carrés : divise les centimètres carrés par 10 000, et le rendement en pour cent par 100.' }],
          correction: 'Le reste de la lumière est réfléchi, ou chauffe la cellule.' },
        { type: 'cheznous', widget: 'cellTilt', params: { angle: 50 },
          texte: { decouverte: 'GaindéSat-1A est un petit cube. Ses faces ne regardent pas toujours le Soleil, et une face de biais reçoit moins de lumière. Incline la cellule pour le voir.', lycee: 'GaindéSat-1A est un CubeSat 1U. Une face inclinée d’un angle θ intercepte la lumière en cos θ. Pour un cube qui tourne sur lui-même, l’Atelier compte en moyenne l’équivalent d’une face et demie tournée vers le Soleil, soit {p1U} en plein jour avec la cellule du site.', ingenieur: 'Moyenne sur toutes les attitudes : la surface projetée moyenne d’un corps convexe vaut le quart de sa surface (théorème de Cauchy). Avec la cellule du site : {p1U} en plein jour pour un 1U, avant les pertes de conversion et de vieillissement.' },
          src: ['cds', 'azur-cellule', 'tsi'], liens: [['Ouvrir Soleil et batterie', 'sims/energie.html?pw=3.7']] },
        { type: 'studio', decision: 'panneaux' },
      ],
      decisions: [{ id: 'panneaux', champ: 'wings', etiquette: 'Panneaux', type: 'choice', valeurs: [[false, 'Cellules sur le corps'], [true, 'Panneaux déployables']], defaut: false,
        question: 'Des cellules collées sur les faces, ou des panneaux déployables qui restent tournés vers le Soleil ?',
        consequences: [{ label: 'Puissance en plein jour, 1U', calc: { fn: 'GLMission.panelPeakW', args: ['1U', '$value'] }, unite: 'W', digits: 1 },
          { label: 'Puissance en plein jour, 3U', calc: { fn: 'GLMission.panelPeakW', args: ['3U', '$value'] }, unite: 'W', digits: 1 }],
        aussi: ['size'], controles: ['energie'], gabarit: 'Panneaux : {value}, parce que…' }],
      sims: [{ href: 'sims/energie.html?pw=3.7', label: 'Ouvrir Soleil et batterie avec un 1U' }],
      annales: [], donnees: ['GL_BEACON'],
      questionsOuvertes: ['Les cellules spatiales perdent du rendement avec les radiations. Comment le mesurer sur un CubeSat en orbite ?'],
      glossaire: [['photon', 'Grain d’énergie de la lumière, E = hc/λ.'], ['travail d’extraction', 'Énergie minimale pour arracher un électron à un métal, notée W₀.'], ['électronvolt', 'Unité d’énergie : 1 eV = 1,602 176 634 × 10⁻¹⁹ J.'], ['bande interdite', 'Dans un semi-conducteur, l’énergie qu’un photon doit apporter pour libérer un électron dans le matériau.'], ['rendement', 'Part de la puissance lumineuse reçue qui devient puissance électrique.']],
      rappel: { q: 'Augmenter l’intensité d’une lumière sous le seuil…', ok: 1, options: ['fait sortir des électrons', 'ne fait sortir aucun électron', 'fait sortir des électrons plus rapides'] },
      sources: ['programme', 'codata-2022', 'ioffe-si', 'azur-cellule', 'tsi', 'cds', 'satnogs'],
    },

    /* ============================================================== C7 */
    {
      id: 'circuit-oscillant', code: 'C7', palier: 'C', filiere: 'COM', etage: 'sol',
      titre: 'Circuits oscillants et réception radio',
      accroche: 'L’antenne d’une station capte des centaines d’émetteurs à la fois. Un condensateur et une bobine suffisent à n’en garder qu’un.',
      niveaux: ['terminale', 'universite'], dureeMin: 25,
      prerequis: [{ id: 'ondes-antenne', force: 'conseille' }],
      objectifs: ['Établir f₀ = 1/(2π√(LC))', 'Accorder un récepteur sur la fréquence de GaindéSat-1A', 'Relier résistance, facteur de qualité et bande passante'],
      programme: [PROG('P10', 'propose', 'Oscillations électriques libres et oscillations électriques forcées ; « L’auditeur règle son poste en ajustant le condensateur d’accord »')],
      statut: 'reel',
      vals: {
        bw100: { calc: { fn: 'GLOscillant.bandwidthFromQ', args: [401.8, 100] }, unite: 'MHz', digits: 1, label: 'Bande passante d’un circuit accordé sur 1A, facteur de qualité 100' },
        cTune: { calc: { fn: 'GLOscillant.tuneCapPf', args: [401.8, 10] }, unite: 'pF', digits: 1, label: 'Capacité d’accord, bobine de 10 nH' },
      },
      moment: { date: '2026-01-26', texte: 'Le 26 janvier 2026, la fiche publique de GaindéSat-1A sur SatNOGS passe son émetteur en « inactif ». Jusque-là, des stations du monde entier réglaient leur récepteur sur sa fréquence avant chaque passage.', question: 'Que veut dire « régler » un récepteur ?', src: ['satnogs-tx-1a'] },
      ecrans: [
        { type: 'manip', widget: 'lcTuner', params: { L: 10, C: 25, Q: 100 }, titre: 'Accorder le récepteur',
          consigne: 'Tourne le condensateur d’accord jusqu’à ce que la fréquence de GaindéSat-1A tombe dans le pic.',
          but: { quand: { tuned: 1 }, texte: 'Accordé : le courant est fort à la fréquence du satellite, faible ailleurs.' },
          texte: { decouverte: 'La bobine et le condensateur forment un circuit qui « vibre » à une seule fréquence.', lycee: 'Bobine d’inductance L et condensateur de capacité C en parallèle sur l’antenne : le circuit oscille à sa fréquence propre f₀.', ingenieur: 'Composants idéaux ; la résistance représente toutes les pertes du circuit et de l’antenne.' } },
        { type: 'pari', q: 'Pour accorder le circuit sur une fréquence plus haute, la capacité doit…', ok: 1,
          options: [['augmenter.', 'Bouge le curseur : quand C augmente, le pic part vers les basses fréquences.'], ['diminuer.', ''], ['rester la même : seule la bobine compte.', 'La bobine et le condensateur comptent tous les deux : bouge le curseur.']] },
        { type: 'revele', widget: 'lcTuner', params: { L: 10, C: 25, Q: 100 },
          texte: { decouverte: 'Le circuit ne répond fort qu’à une fréquence : celle de son accord. Les autres émetteurs passent presque sans effet.', lycee: 'Dans le circuit, l’énergie passe du condensateur (champ électrique) à la bobine (champ magnétique), puis revient, à la fréquence propre. L’antenne force le circuit avec toutes les fréquences à la fois ; seules celles proches de f₀ le font osciller fort : c’est la résonance.', ingenieur: 'Oscillations forcées : l’amplitude du courant suit 1/√(1 + Q²(f/f₀ − f₀/f)²), maximale à f₀ quelle que soit la résistance.' } },
        { type: 'formule', widget: 'lcTuner', params: { L: 10, C: 15.7, Q: 100 },
          affiche: 'f₀ = 1 / (2π √(LC)) ; Δf = f₀ / Q',
          f: ['f₀ = 1 / (2π √(LC)) = ', { v: 'f0', digits: 1, unite: 'MHz' }, ' ; bande passante Δf = f₀ / Q = ', { v: 'bw', digits: 1, unite: 'MHz' }], moteur: 'GLOscillant.resonanceMHz',
          texte: { decouverte: 'Plus la bobine et le condensateur sont petits, plus la fréquence propre est haute.', lycee: 'L’équation du circuit LC est q″ + q/(LC) = 0 : q oscille à ω₀ = 1/√(LC). Le facteur de qualité Q = (1/R)√(L/C) dit l’étroitesse du pic : moins le circuit perd d’énergie, plus le pic est étroit.', ingenieur: 'Δf = R/(2πL) pour un RLC série ; bande où l’amplitude reste au moins 1/√2 de son maximum (la puissance, au moins la moitié).' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Fréquence propre, bobine de 10 nH et condensateur de 15 pF', calc: { fn: 'GLOscillant.resonanceMHz', args: [10, 15] }, unite: 'MHz', digits: 1 },
          { label: 'Capacité qui accorde cette bobine sur 401,8 MHz', calc: { fn: 'GLOscillant.tuneCapPf', args: [401.8, 10] }, unite: 'pF', digits: 1 },
          { label: 'Bande passante à 401,8 MHz, facteur de qualité 100', calc: { fn: 'GLOscillant.bandwidthFromQ', args: [401.8, 100] }, unite: 'MHz', digits: 2 }] },
        { type: 'exercice', id: 'c-accord', enonce: 'Ta station au sol utilise une bobine de 10 nH. Quelle capacité, en picofarads, accorde le circuit sur 401,8 MHz, la fréquence déclarée de GaindéSat-1A ?',
          reponse: { calc: { fn: 'GLOscillant.tuneCapPf', args: [401.8, 10] }, unite: 'pF', digits: 1, tol: { rel: 0.03 } },
          indices: [{ si: 'faux', texte: 'C = 1 / (4π² f² L), avec f en hertz et L en henrys. Le résultat est en farads : un picofarad vaut 10⁻¹² F.' }, { si: 'ordre', texte: 'Vérifie le carré de la fréquence et le 4π².' }],
          sources: ['satnogs-tx-1a'] },
        { type: 'cheznous',
          texte: { decouverte: 'La fiche publique de GaindéSat-1A donne la fréquence de son émetteur. Toutes les stations du réseau SatNOGS s’accordaient dessus.', lycee: 'La fiche SatNOGS de GaindéSat-1A donne sa fréquence et son débit. Les stations du réseau s’y accordaient avant chaque passage. L’accord ne suffit pas : le pic doit aussi être assez étroit pour séparer deux émetteurs voisins.', ingenieur: 'Un seul circuit accordé sur cette fréquence, avec un facteur de qualité de cent, laisse passer {bw100} : bien plus que ce que demande un message à quelques milliers de bauds. Les récepteurs ramènent donc le signal à une fréquence intermédiaire plus basse (montage superhétérodyne), ou le numérisent (radio logicielle), avant de le filtrer.' },
          src: ['satnogs-tx-1a', 'satnogs'], liens: [['Ouvrir Le signal arrive-t-il ?', 'sims/signal.html?h=500&ant=fixed&env=city']] },
        { type: 'studio', decision: 'debit' },
      ],
      decisions: [{ id: 'debit', champ: 'radio.rb', etiquette: 'Débit', type: 'choice', valeurs: 'GLMission.BITRATES', unite: 'bit/s', defaut: 2400,
        question: 'Plus le débit est élevé, plus le récepteur doit laisser passer une bande large, et plus il reçoit de bruit avec. Quel débit pour la radio de ton satellite ?',
        consequences: [{ label: 'Bruit reçu en plus, comparé au débit le plus lent', calc: { fn: 'GLOscillant.noiseRiseDb', args: ['$value', 1200] }, unite: 'dB', digits: 1 }],
        aussi: ['ground.ant'], controles: ['liaison', 'donnees'], gabarit: 'Débit {value}, parce que…' }],
      sims: [{ href: 'sims/signal.html?h=500&ant=fixed&env=city', label: 'Ouvrir Le signal arrive-t-il ? en ville' }],
      annales: [], donnees: [], questionsOuvertes: ['Quel circuit d’accord pour une station de lycée qui écoute les CubeSats ? Combien coûterait-il ?'],
      glossaire: [['circuit oscillant', 'Bobine et condensateur reliés : l’énergie y passe de l’un à l’autre à la fréquence propre.'], ['résonance', 'Réponse maximale d’un circuit forcé à sa fréquence propre.'], ['bande passante', 'Plage de fréquences où la réponse reste au moins 1/√2 de son maximum.'], ['facteur de qualité', 'Rapport f₀/Δf : plus il est grand, plus le pic est étroit.']],
      rappel: { q: 'Pour capter une fréquence plus haute avec la même bobine, la capacité doit…', ok: 1, options: ['augmenter', 'diminuer', 'rester la même'] },
      sources: ['programme', 'satnogs-tx-1a', 'satnogs'],
    },

    /* ============================================================== C8 */
    {
      id: 'bases-message', code: 'C8', palier: 'C', filiere: 'BRD', etage: 'sol',
      titre: 'Bases deux et seize, et le vrai message de 1A',
      accroche: 'Deux octets de la trame de GaindéSat-1A forment un compteur. Lus dans le mauvais ordre, ils donnent un nombre faux.',
      niveaux: ['terminale', 'universite'], dureeMin: 25,
      prerequis: [{ id: 'vrai-message', force: 'conseille' }],
      objectifs: ['Écrire un entier en base deux et en base seize', 'Assembler plusieurs octets en petit-boutiste', 'Lire un entier signé en complément à deux'],
      programme: [{ classe: 'Tle S1 et S3', matiere: 'Mathématiques', ref: 'Arithmétique', lien: 'direct', cite: 'Système de numération à base dix, à base deux, à base cinq, à base seize', src: 'prog-maths' }],
      statut: 'reel',
      vals: {
        nOct: { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: 'length' }, unite: 'octets', fmt: 'int', label: 'Taille de la trame' },
        resets: { calc: { fn: 'GLBases.uintLE', args: [BYTES, 71, 2] }, fmt: 'int', label: 'Redémarrages de la radio (petit-boutiste)' },
        wrongBE: { calc: { fn: 'GLBases.uintBE', args: [BYTES, 71, 2] }, fmt: 'int', label: 'Les mêmes octets lus en gros-boutiste' },
        max16: { calc: { fn: 'GLBases.maxUnsigned', args: [16] }, fmt: 'int', label: 'Plus grand entier sur deux octets' },
        date: { calc: { fn: 'GLBases.uintLE', args: [BYTES, 18, 4], mul: 1000 }, fmt: 'date', label: 'Horodatage de la trame (petit-boutiste)' },
        dateBE: { calc: { fn: 'GLBases.uintBE', args: [BYTES, 18, 4], mul: 1000 }, fmt: 'date', label: 'Horodatage lu en gros-boutiste' },
      },
      moment: { date: '2025-08-23', texte: 'Le 23 août 2025, une station SatNOGS reçoit une trame de GaindéSat-1A. Quelque part dans ses {nOct}, la radio du satellite a écrit combien de fois elle avait redémarré, sur deux octets.', question: 'Dans quel ordre faut-il lire ces deux octets ?', src: ['satnogs', 'sunuground'], scene: { widget: 'frameInspector', params: { index: 71 } } },
      ecrans: [
        { type: 'manip', widget: 'byteJoin', params: { field: 'ttc_resets', order: 'be' }, titre: 'Deux octets, un nombre',
          consigne: 'Lis le compteur dans un ordre, puis dans l’autre. Choisis ensuite l’horodatage : quel ordre donne une date possible ?',
          but: { quand: { key: 'timestamp', order: 'le' }, texte: 'Lus en petit-boutiste, les quatre octets donnent le jour même de la réception.' },
          texte: { decouverte: 'Chaque case est un octet de la vraie trame : en base seize en haut, en base deux au milieu, en base dix en bas.', lycee: 'Chaque octet s’écrit avec deux chiffres en base seize ou huit en base deux. Le nombre du champ dépend de l’ordre dans lequel on assemble ses octets.', ingenieur: 'Champs de la trame d’après le format repris par beacon.js ; entiers non signés, sauf les températures (complément à deux).' } },
        { type: 'pari', q: 'Un compteur écrit sur deux octets peut monter jusqu’à…', ok: 1,
          options: [['255.', 'C’est le maximum d’un seul octet.'], ['65 535.', ''], ['510.', 'Les deux octets ne s’additionnent pas : le second compte des paquets de 256.']] },
        { type: 'revele', widget: 'byteJoin', params: { field: 'ttc_resets', order: 'be' },
          texte: { decouverte: 'Un octet compte de 0 à 255. Avec deux octets, l’un compte les unités, l’autre les paquets de 256. Le satellite range les unités en premier.', lycee: 'Avec deux octets, N = faible + 256 × fort, jusqu’à {max16}. Le format de GaindéSat-1A range l’octet de poids faible en premier : c’est l’ordre petit-boutiste. Lus dans l’autre sens, les mêmes octets donnent {wrongBE}, un nombre faux.', ingenieur: 'Petit-boutiste (little-endian) : octet de poids faible en premier. Lus en gros-boutiste, les quatre octets d’horodatage donneraient le {dateBE}, avant le lancement : l’erreur se voit.' } },
        { type: 'formule', widget: 'byteJoin', params: { field: 'ttc_resets', order: 'le' },
          affiche: 'N = octet₀ + 256 × octet₁ + 256² × octet₂ + …',
          f: ['N = octet₀ + 256 × octet₁ + 256² × octet₂ + … = ', { v: 'raw', digits: 0 }], moteur: 'GLBases.uintLE',
          texte: { decouverte: 'En base dix, chaque chiffre vaut dix fois plus que celui de droite. En base seize, seize fois plus : un octet s’écrit de 00 à FF.', lycee: 'En base b, N = Σ dₖ bᵏ, chaque chiffre dₖ entre 0 et b − 1. Un octet, c’est deux chiffres en base seize (16 × 16 = 256 valeurs) ou huit en base deux. Plusieurs octets se lisent comme les chiffres d’un nombre en base 256.', ingenieur: 'Passage direct entre base deux et base seize : un chiffre hexadécimal pour quatre bits. L’ordre petit-boutiste est celui de nombreux processeurs ; beaucoup de protocoles réseau utilisent l’ordre inverse.' } },
        { type: 'exemple', fade: [0, 1, 2], texte: 'Le compteur de redémarrages de la radio : octets n° 71 et 72 de la trame.', etapes: [
          { label: 'Octet n° 71 (poids faible), en décimal', calc: BYTE(71).calc, digits: 0 },
          { label: 'Octet n° 72 (poids fort), en décimal', calc: BYTE(72).calc, digits: 0 },
          { label: '256 × octet n° 72', calc: { fn: 'GLBases.uintLE', args: [BYTES, 72, 1], mul: 256 }, digits: 0 },
          { label: 'Compteur, lu en petit-boutiste', calc: { fn: 'GLBases.uintLE', args: [BYTES, 71, 2] }, digits: 0 }] },
        { type: 'exercice', id: 'temp-signee', enonce: 'L’octet n° 46 de la trame vaut FD en base seize. Le format dit : température de la face −Z, entier signé sur un octet, en complément à deux, en degrés Celsius. Quelle température lis-tu ?',
          reponse: { calc: { fn: 'GLBases.toSigned', args: [BYTE(46), 8] }, unite: '°C', digits: 0, tol: { abs: 0.5 } },
          indices: [{ si: 'signe', texte: 'Au-dessus de 127, un octet signé est négatif : retire 256.' }, { si: 'faux', texte: 'FD = 15 × 16 + 13 = 253 en base dix. Un octet signé qui dépasse 127 est négatif : retire 256.' }],
          correction: 'En complément à deux, les octets de 128 à 255 codent les entiers de −128 à −1.', sources: ['sunuground'] },
        { type: 'cheznous',
          texte: { decouverte: 'La trame du 23 août 2025 est publique. Ses quatre octets d’horodatage, lus dans le bon ordre, donnent le {date} : le jour même où elle a été reçue.', lycee: 'La trame du 23 août 2025 est publique sur SatNOGS. Ses quatre octets d’horodatage comptent les secondes depuis le 1er janvier 1970 ; lus en petit-boutiste, ils donnent le {date}, le jour même de la réception. Le compteur de la radio indique {resets} redémarrages.', ingenieur: 'Horodatage Unix sur quatre octets, petit-boutiste : le {date}. Compteur de redémarrages de la radio : {resets}. Le sens de chaque champ vient du format de trame de l’étude SunuGround, repris par beacon.js et vérifié par ses tests.' },
          src: ['satnogs', 'sunuground'], liens: [['Ouvrir le décodeur en binaire', 'sims/decodeur.html?view=bits&byte=71']] },
        { type: 'studio', decision: 'bits-pixel' },
      ],
      decisions: [{ id: 'bits-pixel', champ: 'payload.bits', etiquette: 'Bits par pixel', type: 'choice', valeurs: [[8, '8 bits'], [10, '10 bits'], [12, '12 bits']], defaut: 8,
        question: 'Ta caméra code chaque pixel sur un nombre de bits. Plus de bits, plus de nuances, mais plus d’octets à descendre vers le sol. Combien de bits par pixel ?',
        consequences: [{ label: 'Nuances par pixel et par bande', calc: { fn: 'GLBases.levels', args: ['$value'] }, fmt: 'int' },
          { label: 'Données par jour, quatre images de 1 024 × 1 024 pixels en trois bandes', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', imagesPerDay: 4, px: 1024, bands: 3, bits: '$value' }], mul: 1e-6 }, unite: 'Mo', digits: 1 }],
        aussi: [], controles: ['donnees'], gabarit: 'Pixels codés sur {value}, parce que…' }],
      sims: [{ href: 'sims/decodeur.html?view=bits&byte=71', label: 'Ouvrir le décodeur, vue binaire' }],
      annales: [], donnees: ['GL_BEACON'], questionsOuvertes: ['Pourquoi un satellite compte-t-il ses redémarrages ? Que dit ce compteur à l’équipe au sol ?'],
      glossaire: [['base', 'Nombre de chiffres d’un système d’écriture : deux pour le binaire, seize pour l’hexadécimal.'], ['poids fort, poids faible', 'L’octet qui compte le plus, et celui qui compte les unités.'], ['petit-boutiste', 'Ordre où l’octet de poids faible vient en premier.'], ['complément à deux', 'Écriture des entiers négatifs : sur un octet, 255 code −1 et 128 code −128.']],
      rappel: { q: 'Dans la trame de GaindéSat-1A, le premier octet d’un compteur est…', ok: 0, options: ['l’octet de poids faible', 'l’octet de poids fort', 'un octet de contrôle'] },
      sources: ['prog-maths', 'satnogs', 'sunuground'],
    },
  ];

  typo(COURS);
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  for (const c of COURS) if (!G.cours.some(x => x.id === c.id)) G.cours.push(c);
  G.parts = Object.assign(G.parts || {}, { c: COURS.map(c => c.id) });
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
