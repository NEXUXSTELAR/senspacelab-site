/* SenSpaceLab v7 — window.GL_MISSIONS (lot C, agent C1). Classic script, file:// friendly; CommonJS for node --test.
 * Schema: docs/11_refonte_v7.md §6.2, frozen in docs/v7/contrats.md §9.1. Rules: tests/unit/missions-data.test.js.
 *
 * This file holds the 8 agency and infrastructure sheets (public information only, no official link with the ASES
 * or SENSAT). The imagined projects and NDOX-NET live in missions-imagined.js (agent C2), which pushes its sheets
 * into GL_MISSIONS.missions; both load orders work (an earlier GL_MISSIONS is merged here).
 *
 * Two readings of the same 8 steps:
 *   step.story    Récit, for the student. Never a number with a unit typed by hand: a figure is a token {{key}}
 *                 that the page replaces by the row of the same key in the same mission (value, unit, mark).
 *   step.rows     Dossier, one row per quantity or fact (same row format as missions-imagined.js):
 *                 { key, label, value?|text?|calc?, unit?, digits?, mark, src?, method?, minEl?, what?, note? }
 *                 mark: 'S' sourced (src required) · 'C' calculated (calc required, nothing stored) ·
 *                       'R' reconstitution from public information (src required) · 'NP' not published (no value) ·
 *                       'H' hypothesis: never in an agency sheet's rows, only in mission.reconstruction.values.
 *   calc          { fn: 'GLPhysics.period', args: [...], pick?: 'key', post?: [['div', 60]], digits, test, domain }
 *                 value = fn(...args), then pick (dotted path), then post ops ('mul', 'div', 'inv', 'ceil', 'round').
 * Source ids are ids of the shared registry GL_SOURCES (data/sources.js), without the 's-' anchor prefix
 * (GL_SOURCES.get and GLMarks.sourceOf accept both forms). A row is verified on GL_MISSIONS.checked unless it says otherwise.
 * Extra fields for the agency sheets: statusLine, summary, infrastructure, choiceSpace (constellation), risksNote.
 */
(function (root) {
  'use strict';
  const CHECKED = '2026-12-04';
  const LABELS = Object.freeze({ ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé', imagined: 'Projet imaginé' });

  // Row helpers: plain objects out, nothing computed here.
  const S = (id, k, value, unit, src, o) => Object.assign({ key: id, label: k, value, unit, mark: 'S', src }, o);
  const T = (id, k, text, src, o) => Object.assign({ key: id, label: k, text, mark: 'S', src }, o);
  const C = (id, k, calc, unit, o) => Object.assign({ key: id, label: k, calc, unit, digits: calc.digits, mark: 'C' }, o);
  const R = (id, k, text, src, o) => Object.assign({ key: id, label: k, text, mark: 'R', src }, o);
  const NP = (id, k, o) => Object.assign({ key: id, label: k, mark: 'NP', text: 'non publié' }, o);

  const PHYS = 'tests/unit/physics.test.js', MIS = 'tests/unit/mission.test.js', DEC = 'tests/unit/decay.test.js';
  const CIRC = 'orbite circulaire, Terre sphérique';
  const DAKAR10 = { lat: 14.69, lon: -17.45, minEl: 10 };   // = GLMission.PLACES.dakar, minimum elevation 10°
  // waits between two passes over Dakar: maximum AND mean from the same engine and the same 4 simulated days (with one
  // satellite, constellationGaps gives exactly the maximum of simulatePasses ; it also gives the mean)
  const gaps1A = (pick, digits) => ({ fn: 'GLMission.constellationGaps', args: [{ hKm: 504, incDeg: 97.45, N: 1, target: 'dakar', minEl: 10, days: 4 }],
    pick, digits, test: MIS, domain: CIRC + ', J2 seul, élévation minimale 10°, 4 jours simulés, pas de 20 s' });
  const passes1A = (pick, digits) => ({ fn: 'GLMission.simulatePasses', args: [{ hKm: 504, incDeg: 97.45, stations: [DAKAR10], days: 4 }],
    pick, digits, test: MIS, domain: CIRC + ', J2 seul, élévation minimale 10°, 4 jours simulés, pas de 20 s' });

  const missions = [];
  const add = m => { missions.push(m); return m; };

  /* =================================================================== GaindéSat-1A */
  add({
    id: 'gaindesat-1a', group: 'agency', status: 'ended', label: LABELS.ended, kind: null,
    title: 'GaindéSat-1A', subtitle: 'Premier satellite du Sénégal',
    statusLine: 'Mission terminée · 16/08/2024 → 21/01/2026',
    summary: 'Un CubeSat 1U lancé le 16 août 2024 pour relever les stations de mesure de l’eau et former une équipe nationale ; rentré dans l’atmosphère le 21 janvier 2026.',
    sector: 'eau', checked: CHECKED, rank: null,
    dates: [
      { what: 'Création de l’ASES annoncée en Conseil des ministres', date: '2023-03-22', src: 'ases-creation', verified: CHECKED },
      { what: 'Réception du satellite par le ministre au CSUM (Montpellier)', date: '2023-12-18', src: 'csum', verified: CHECKED },
      { what: 'Lancement annoncé pour juillet 2024', date: '2024-05-23', expected: '2024-07', src: 'ndarinfo-2024', verified: CHECKED },
      { what: 'Lancement (Falcon 9, Transporter-11, Vandenberg)', date: '2024-08-16', src: 'lancement', verified: CHECKED },
      { what: 'Premier TLE publié', date: '2024-08-29', src: 'celestrak', verified: CHECKED },
      { what: 'Rentrée dans l’atmosphère', date: '2026-01-21', src: 'celestrak-gainde', verified: CHECKED },
      { what: 'Bilan public de fin de mission', date: '2026-03-12', src: 'fin-mission', verified: CHECKED },
    ],
    log: [
      { date: '2026-12-04', text: 'Vérifié : le catalogue CelesTrak ne renvoie que GAINDESAT-1A (NORAD 60529), rentré le 21/01/2026.', src: 'celestrak-gainde' },
      { date: '2026-12-04', text: 'Vérifié : la fiche d’émetteur SatNOGS DB (401,8 MHz, 2 400 Bd) est marquée inactive depuis sa mise à jour du 26/01/2026.', src: 'satnogs-tx-1a' },
      { date: '2026-03-12', text: 'Le Soleil publie le bilan de fin de mission : collecte au lac de Guiers et à Diamniadio, coût d’environ 700 millions de FCFA.', src: 'fin-mission' },
    ],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Pour suivre les fleuves, les lacs et la pluie, la Direction de la gestion et de la planification des ressources en eau (DGPRE) relève des stations de mesure dispersées dans le pays. En 2024, il fallait se rendre à chaque station et y brancher un ordinateur, ou passer par les réseaux des opérateurs de téléphonie, une solution décrite comme coûteuse. GaindéSat-1A devait se connecter à ces stations à chaque passage et en recueillir les relevés. Le programme avait un second but, que ses responsables placent au premier rang : former une équipe d’ingénieurs sénégalais au cycle complet d’un satellite.',
        facts: [
          { text: 'Relever les stations de la DGPRE sans s’y déplacer ni payer les réseaux téléphoniques', src: 'ndarinfo-2024' },
          { text: 'Grandeurs visées : pluviométrie, climatologie, crues, évapotranspiration, niveau des fleuves', src: 'csum' },
          { text: 'Plus de 60 structures de l’État consultées sur leurs besoins en données', value: 60, unit: 'structures', src: 'competences' },
          { text: '« La vraie réussite de GaindéSat, ce sont les compétences et l’écosystème créé » (Pr Gayane Faye, coordonnateur de SENSAT)', src: 'competences' },
        ],
        rows: [
          T('besoin', 'Besoin opérationnel', 'Relevé à distance des stations hydrologiques et météorologiques de la DGPRE ; le satellite « aspire » les données à chaque passage.', 'ndarinfo-2024'),
          T('grandeurs', 'Grandeurs mesurées au sol', 'Pluviométrie, climatologie, crues, évapotranspiration, niveau des fleuves.', 'csum'),
          T('alternative', 'Solution existante', 'Déplacement d’un agent avec un ordinateur, ou réseaux des opérateurs téléphoniques (« ce qui est coûteux »).', 'ndarinfo-2024'),
          S('structures', 'Structures de l’État consultées sur leurs besoins', 60, 'structures', 'competences', { note: '« plus de 60 »' }),
          T('formation', 'Besoin de formation', 'Maîtriser le cycle de conception, d’intégration et d’exploitation d’un satellite au sein d’une équipe nationale.', 'competences'),
          T('nom', 'Nom', '« Gestion automatisée d’informations de données environnementales par satellite » ; « gaïndé » désigne le lion, emblème du Sénégal.', 'ndarinfo-2024'),
          T('financement', 'Financement', '« Financé à 100 % par l’État du Sénégal » (avant le lancement).', 'ndarinfo-2024'),
        ],
      },
      users: {
        title: 'Les usagers',
        story: 'Trois services publics sont cités comme destinataires des données : la DGPRE pour les ressources en eau, l’Office des lacs et cours d’eau (OLAC) pour le lac de Guiers, et l’ANACIM pour la météorologie. Le programme SENSAT, coordonné à l’UCAD et rattaché au ministère de l’Enseignement supérieur, est le premier bénéficiaire de la formation. Les sources ne disent ni combien de stations ont été équipées, ni comment les relevés parvenaient ensuite à leurs utilisateurs.',
        list: [
          { name: 'DGPRE', need: 'Relevés automatiques des stations hydrologiques', src: 'ndarinfo-2024' },
          { name: 'OLAC', need: 'Suivi des lacs et cours d’eau, dont le lac de Guiers', src: 'ndarinfo-2024' },
          { name: 'ANACIM', need: 'Données météorologiques', src: 'ndarinfo-2024' },
          { name: 'SENSAT et universités', need: 'Formation, maîtrise du cycle complet', src: 'csum' },
        ],
        unsourced: 'Le nombre de stations de la DGPRE équipées et le circuit des relevés jusqu’à leurs usagers ne sont pas publiés.',
        rows: [
          T('u-dgpre', 'DGPRE', 'Utilisateur annoncé : relevés des stations hydrologiques.', 'ndarinfo-2024'),
          T('u-olac', 'OLAC', 'Bénéficiaire cité : lacs et cours d’eau.', 'ndarinfo-2024'),
          T('u-anacim', 'ANACIM', 'Bénéficiaire cité : météorologie.', 'ndarinfo-2024'),
          T('u-sites', 'Sites de collecte cités après la mission', 'Lac de Guiers et Diamniadio.', 'fin-mission'),
          T('u-sensat', 'Maîtrise d’œuvre', 'Programme SENSAT, coordonné par le Pr Gayane Faye (UCAD), sous la tutelle du ministère de l’Enseignement supérieur, de la Recherche et de l’Innovation.', '1b-serie1'),
          T('u-csum', 'Partenaire technique', 'Centre spatial universitaire de Montpellier (CSUM) : plateforme, formation, intégration.', 'csum'),
          T('u-equipe-2024', 'Équipe SENSAT (2024)', '« Une douzaine d’ingénieurs et techniciens », dont une bonne moitié issue de l’École supérieure polytechnique de Dakar.', 'esp-sensat'),
          NP('u-stations', 'Nombre de stations de la DGPRE équipées'),
          NP('u-circuit', 'Circuit des relevés jusqu’aux usagers'),
        ],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Aucun document d’exigences de GaindéSat-1A n’est public. Le tableau ci-dessous est une reconstitution à partir de ce qui a volé et de ce qu’ont décrit les responsables du programme : il dit ce que la mission devait faire, pas ce que l’agence a écrit. Pour chaque ligne, la colonne de vérification dit seulement ce qu’une source publique permet de constater.',
        reconstructed: true,
        list: [
          { id: 'R-1', text: 'Recevoir les messages des stations au sol de la DGPRE et les redescendre en différé', mark: 'R', src: 'ndarinfo-2024', verification: 'Aucun volume relayé n’est publié.' },
          { id: 'R-2', text: 'Prendre des images du Sénégal à basse résolution avec la caméra embarquée', mark: 'R', src: 'gunter', verification: 'Aucune image n’est publiée.' },
          { id: 'R-3', text: 'Survoler le Sénégal chaque jour', mark: 'R', src: '1b-serie1', verification: 'Orbite héliosynchrone : passages quotidiens, calculés à l’étape Orbite et sol.', check: 'passesPerDay' },
          { id: 'R-4', text: 'Former une équipe nationale au cycle complet d’un satellite', mark: 'R', src: 'csum', verification: 'Équipe formée, cycle mené jusqu’à la rentrée.' },
        ],
        rows: [
          R('r1', 'R-1 Collecte', 'Relais en différé des messages des stations de la DGPRE. Vérification publique : aucune.', 'ndarinfo-2024'),
          R('r2', 'R-2 Imagerie', 'Images de démonstration à basse résolution (caméra UCAM-3). Vérification publique : aucune image publiée.', 'gunter'),
          R('r3', 'R-3 Survol', 'Survols quotidiens du Sénégal ; déduit du choix d’une orbite héliosynchrone.', '1b-serie1'),
          R('r4', 'R-4 Formation', 'Équipe nationale formée au cycle complet. Vérification publique : équipe et centre de contrôle cités au bilan.', 'fin-mission'),
        ],
      },
      architecture: {
        title: 'L’architecture',
        story: 'GaindéSat-1A est un CubeSat d’une unité : un cube de {{cote}} de côté pour {{masse}} environ. Il repose sur la plateforme « 1U v3.5 » du CSUM, la même que plusieurs satellites universitaires lancés avant lui. Il emporte deux charges utiles : un récepteur qui écoute les balises des stations au sol, et une petite caméra dont la résolution au sol est de l’ordre de {{camera}}. Il n’a pas de propulsion. Sa radio émet sur {{frequence}}.',
        size: '1U',
        payload: { type: 'relay', reference: { name: 'Collecte de données UHF et caméra UCAM-3', specs: { collecteMHz: '400-450', cameraGsdKm: 10 }, src: 'gunter' } },
        rows: [
          T('plateforme', 'Plateforme', 'CSUM « 1U v3.5 », partagée avec CELESTA, ENSO et Djibouti-1A.', 'gunter'),
          S('cote', 'Côté du cube', 10, 'cm', 'gunter', { note: 'format CubeSat 1U' }),
          S('masse', 'Masse', 1, 'kg', 'gunter', { note: '« environ 1 kg » ; répartition non publiée' }),
          T('pl-collecte', 'Charge utile 1 : collecte', 'Récepteur UHF (400 à 450 MHz) qui relève les balises des stations au sol.', 'gunter'),
          S('camera', 'Charge utile 2 : caméra UCAM-3, résolution au sol', 10, 'km', 'gunter', { note: 'ordre de grandeur publié' }),
          T('propulsion', 'Propulsion', 'Aucune.', 'gunter'),
          S('frequence', 'Fréquence de l’émetteur', 401.8, 'MHz', 'satnogs-tx-1a'),
          S('debit', 'Débit de l’émetteur', 2400, 'Bd', 'satnogs-tx-1a', { note: 'fiche SatNOGS DB « Mode U - FSK2k4 - Downlink », consultée le 04/12/2026' }),
          T('itu', 'Déclaration à l’UIT', 'Réseau « GAINDESAT-1 » (renvoi depuis la fiche SatNOGS DB ; page de l’UIT non ouverte).', 'satnogs-tx-1a'),
          R('modules', 'Modules (d’après ceux cités pour 1B, son jumeau)', 'Ordinateur de bord, panneaux solaires, modules radio, caméras, alimentation.', '1b-serie2'),
          NP('attitude', 'Contrôle d’attitude'),
          NP('batterie', 'Capacité de la batterie'),
          NP('puissance-tx', 'Puissance d’émission et diagramme d’antenne'),
          NP('icd', 'Document d’interface de la balise'),
        ],
      },
      orbitGround: {
        title: 'L’orbite et le sol',
        story: 'Lancé le 16 août 2024 par une fusée Falcon 9 depuis la Californie, GaindéSat-1A a été placé sur une orbite héliosynchrone, à environ {{alt-tle}} d’altitude : il repassait au-dessus d’un même lieu à peu près à la même heure solaire. Il faisait le tour de la Terre en {{periode}}, à {{vitesse}}. Au-dessus de Dakar, le calcul donne {{passages}} au-dessus de 10° d’élévation, de {{duree-passage}} chacun en moyenne. Le freinage de la haute atmosphère l’a fait descendre jusqu’à sa rentrée, le 21 janvier 2026, après {{duree-mission}}. Les données descendaient vers le centre de contrôle de Diamniadio, près de Dakar.',
        constellation: [{ label: '1 satellite', N: 1, mode: 'single' }],
        stations: ['dakar'],
        rows: [
          T('lancement', 'Lancement', '16/08/2024, base de Vandenberg (Californie).', 'lancement'),
          T('lanceur', 'Lanceur', 'Falcon 9, mission de covoiturage Transporter-11.', 'gunter', { note: 'le déployeur n’est pas nommé ici : deux noms circulent, aucun n’est confirmé' }),
          T('designation', 'Désignations', 'NORAD 60529, COSPAR 2024-149BP.', 'celestrak-gainde'),
          S('n-tle', 'Moyen mouvement au premier TLE (29/08/2024)', 15.195, 'tours/j', 'celestrak'),
          S('i-tle', 'Inclinaison au premier TLE', 97.45, '°', 'celestrak'),
          S('e-tle', 'Excentricité au premier TLE', 0.0010, '', 'celestrak'),
          S('alt-tle', 'Altitude moyenne au premier TLE', 504, 'km', 'celestrak', { method: 'propagation SGP4 du premier TLE (fichier GL_TLES)' }),
          C('alt-a', 'Altitude déduite du demi-grand axe', { fn: 'GLDecay.meanAltitude', args: [15.19529438], digits: 0, test: DEC, domain: 'troisième loi de Kepler, rayon équatorial WGS-84' }, 'km',
            { note: 'quelques kilomètres au-dessus de l’altitude SGP4 : le rayon équatorial sert de référence, pas la Terre aplatie sous la trace' }),
          C('periode', 'Période', { fn: 'GLPhysics.period', args: [504], post: [['div', 60]], digits: 1, test: PHYS, domain: CIRC }, 'min'),
          C('tours', 'Tours par jour', { fn: 'GLPhysics.revsPerDay', args: [504], digits: 2, test: PHYS, domain: CIRC }, 'tours/j'),
          C('vitesse', 'Vitesse orbitale', { fn: 'GLPhysics.circularSpeed', args: [504], digits: 2, test: PHYS, domain: CIRC }, 'km/s'),
          C('i-sso', 'Inclinaison héliosynchrone théorique à 504 km', { fn: 'GLMission.ssoInclination', args: [504], digits: 2, test: MIS, domain: CIRC + ', J2 seul' }, '°',
            { note: 'à comparer à l’inclinaison du premier TLE' }),
          C('ombre', 'Part du tour dans l’ombre de la Terre, au plus (β = 0)', { fn: 'GLPhysics.eclipseFraction', args: [504, 0], post: [['mul', 100]], digits: 1, test: PHYS, domain: 'ombre cylindrique, ' + CIRC }, '% du tour'),
          C('visibilite', 'Rayon du cercle de visibilité au sol', { fn: 'GLPhysics.footprintRadiusKm', args: [504, 10], digits: 0, test: PHYS, domain: CIRC }, 'km', { minEl: 10 }),
          C('oblique', 'Distance oblique au bord de ce cercle', { fn: 'GLPhysics.slantRange', args: [10, 504], digits: 0, test: PHYS, domain: CIRC }, 'km', { minEl: 10 }),
          C('passages', 'Passages par jour au-dessus de Dakar', passes1A('passesPerDay', 1), 'passages/j', { minEl: 10 }),
          C('duree-passage', 'Durée moyenne d’un passage', passes1A('meanPassMin', 1), 'min', { minEl: 10 }),
          C('contact', 'Temps de contact par jour avec une station à Dakar', passes1A('minutesPerDay', 0), 'min/j', { minEl: 10 }),
          C('attente', 'Attente maximale entre deux passages au-dessus de Dakar', gaps1A('maxGapH', 1), 'h', { minEl: 10, what: 'intervalle le plus long entre la fin d’un passage et le début du suivant' }),
          C('attente-moy', 'Attente moyenne entre deux passages au-dessus de Dakar', gaps1A('meanGapH', 1), 'h', { minEl: 10, what: 'moyenne des intervalles entre la fin d’un passage et le début du suivant' }),
          T('presse-passages', 'Passages cités par la presse', '« Seize rotations terrestres quotidiennes dont deux au-dessus du Sénégal », « fenêtre de sept minutes ».', '1b-serie1', { note: 'élévation minimale non précisée par la source' }),
          T('sol', 'Segment sol', 'Les données descendent au centre de contrôle de Diamniadio, près de Dakar ; aucun détail technique publié.', 'ndarinfo-2024'),
          S('sat-apogee', 'Dernier état catalogué : apogée', 171, 'km', 'celestrak-gainde'),
          S('sat-perigee', 'Dernier état catalogué : périgée', 158, 'km', 'celestrak-gainde'),
          S('sat-inc', 'Dernier état catalogué : inclinaison', 97.37, '°', 'celestrak-gainde'),
          S('sat-periode', 'Dernier état catalogué : période', 87.78, 'min', 'celestrak-gainde'),
          T('rentree', 'Rentrée', '21/01/2026.', 'celestrak-gainde', { note: 'l’heure de 4 h 56 UTC citée par la presse est l’époque du dernier TLE publié, pas une heure de rentrée observée' }),
          C('duree-mission', 'Durée en orbite', { fn: 'GLDecay.durationParts', args: [1723766400000, 1768953600000], pick: 'totalDays', digits: 0, test: DEC, domain: 'différence calendaire UTC entre les dates publiées de lancement et de rentrée' }, 'jours',
            { note: 'le bilan public dit « 17 mois et 5 jours »' }),
        ],
      },
      budgets: {
        title: 'Les budgets',
        story: 'Aucun budget de GaindéSat-1A n’est publié : ni puissance produite et consommée, ni bilan de liaison, ni volume de données, ni répartition de la masse. SenSpaceLab n’en invente pas. Les hypothèses avec lesquelles l’Atelier rejoue la mission sont rangées à part, chacune marquée H, et l’Atelier les recalcule devant toi.',
        power: { unpublished: true },
        uplink: { unpublished: true },
        downlink: { unpublished: true },
        data: { unpublished: true },
        mass: { unpublished: true, note: 'masse totale publiée (étape Architecture), répartition non publiée' },
        rows: [
          NP('b-puissance', 'Bilan d’énergie (production, consommation, batterie)'),
          NP('b-liaison', 'Bilan de liaison (puissance rayonnée, gains d’antenne, marges)'),
          NP('b-donnees', 'Budget de données (messages relayés, volume descendu)'),
          NP('b-masse', 'Répartition de la masse'),
          T('b-atelier', 'Rejouer avec des hypothèses', 'Gabarit « Rejouer la vraie mission » de l’Atelier : valeurs marquées H, listées dans la reconstitution.', 'celestrak'),
        ],
      },
      operations: {
        title: 'Les opérations et les produits',
        story: 'Le déroulé public tient en quelques dates : le lancement le 16 août 2024, le premier jeu d’éléments orbitaux publié le 29 août, une collecte de données environnementales au lac de Guiers et à Diamniadio, puis la rentrée le 21 janvier 2026. Les procédures d’exploitation ne sont pas publiques. Le rejeu ci-dessous refait voler le satellite à partir des éléments orbitaux réellement publiés : à chaque date, la Terre, la trace et l’altitude suivent le curseur.',
        conops: [
          'Lancement et largage (16/08/2024)',
          'Mise en service : procédure non publiée',
          'Mission : collecte de données environnementales au lac de Guiers et à Diamniadio',
          'Descente naturelle par le freinage atmosphérique',
          'Rentrée (21/01/2026) et bilan public (12/03/2026)',
        ],
        products: [{ name: 'Relevés des stations de la DGPRE', format: 'non publié', users: ['DGPRE'] }],
        alertDelay: null,
        replay: { tles: 'GL_TLES', from: '2024-08-29T16:11:44Z', to: '2026-01-21T04:56:42Z', marks: ['lancement', 'premier TLE', 'dernier TLE', 'rentrée'] },
        rows: [
          T('o-lancement', '16/08/2024', 'Lancement depuis Vandenberg.', 'lancement'),
          T('o-tle', '29/08/2024', 'Premier TLE publié ; début du rejeu.', 'celestrak'),
          T('o-collecte', 'Pendant la mission', 'Collecte de données environnementales au lac de Guiers et à Diamniadio.', 'fin-mission'),
          T('o-rentree', '21/01/2026', 'Rentrée dans l’atmosphère.', 'celestrak-gainde'),
          T('o-bilan', '12/03/2026', 'Bilan public : « tout était prévisible, il n’y a eu aucune surprise » (Pr Gayane Faye).', 'fin-mission'),
          S('o-tles', 'Éléments orbitaux rejoués', 280, 'TLE', 'celestrak', { method: 'fichier GL_TLES, du 29/08/2024 au 21/01/2026' }),
          NP('o-procedures', 'Procédures d’exploitation et journal de bord'),
          NP('o-produits', 'Format et volume des produits de données'),
        ],
      },
      impact: {
        title: 'L’impact',
        story: 'Ce qu’on peut dire honnêtement tient en deux parties. Ce qui est sourcé : une équipe formée, un centre de contrôle, un cycle complet de conception mené jusqu’à la rentrée. Ce qui est annoncé sans être mesuré publiquement : la collecte des relevés de la DGPRE, dont ni le volume, ni le nombre de stations, ni le gain de coût n’ont été publiés. Les cases vides du tableau ne sont pas un reproche : ce sont les indicateurs qu’une étude de terrain ou une publication de l’agence permettrait de remplir.',
        chain: [
          { output: 'Relevés des stations transmis par satellite', outcome: 'Relevés disponibles sans déplacement', impact: 'Meilleure connaissance des ressources en eau',
            indicators: [
              { name: 'Messages relayés par jour', baseline: 'non publié' },
              { name: 'Part des stations entendues', baseline: 'non publié' },
              { name: 'Délai entre la mesure et sa réception à Diamniadio', baseline: 'non publié' },
              { name: 'Coût évité par relevé', baseline: 'non publié' },
            ] },
          { output: 'Une équipe formée au cycle complet', outcome: 'Un satellite conçu, exploité et suivi jusqu’à sa rentrée', impact: 'Une filière spatiale nationale',
            indicators: [
              { name: 'Étudiants sénégalais formés au CSUM', value: 10, unit: 'étudiants', src: 'csum' },
              { name: 'Ingénieurs et techniciens de SENSAT', baseline: 'une douzaine (2024)', src: 'esp-sensat' },
            ] },
        ],
        measured: false,
        rows: [
          S('i-etudiants', 'Étudiants formés au CSUM', 10, 'étudiants', 'csum', { note: 'cinq en licence professionnelle à l’IUT de Nîmes, cinq en mastère spécialisé à Polytech Montpellier' }),
          T('i-centre', 'Infrastructure', 'Centre de contrôle cité dans le coût global de la mission.', 'fin-mission'),
          T('i-collecte', 'Collecte annoncée', 'Données environnementales au lac de Guiers et à Diamniadio.', 'fin-mission'),
          NP('i-messages', 'Messages relayés par jour'),
          NP('i-stations', 'Part des stations entendues'),
          NP('i-delai', 'Délai entre la mesure et sa réception'),
          NP('i-cout', 'Coût évité par relevé'),
        ],
      },
    },
    design: null,
    reconstruction: {
      note: 'Hypothèses de l’Atelier pour rejouer la mission (gabarit « Rejouer la vraie mission ») ; aucune n’est une donnée publiée.',
      template: 'gaindesat-1a',
      values: [
        { path: 'radio.eirpW', value: 0.8, mark: 'H', why: 'puissance rayonnée non publiée ; ordre de grandeur d’un émetteur UHF de CubeSat 1U' },
        { path: 'radio.txW', value: 2, mark: 'H', why: 'consommation de l’émetteur non publiée' },
        { path: 'platformW', value: 0.6, mark: 'H', why: 'consommation de la plateforme non publiée' },
        { path: 'payload.powerW', value: 0.2, mark: 'H', why: 'consommation du récepteur de collecte non publiée' },
        { path: 'ground.ant', value: 'fixed', mark: 'H', why: 'antenne de station non publiée ; cas d’une antenne fixe' },
        { path: 'ground.env', value: 'city', mark: 'H', why: 'bruit radio d’une station en ville' },
      ],
    },
    player: { source: 'tle', start: '2024-08-29T16:11:44Z', end: '2026-01-21T04:56:42Z' },
    unknowns: [
      'Le document d’interface de la balise.',
      'Les caractéristiques de la caméra (champ, bande) et ses images.',
      'Le protocole radio des balises au sol.',
      'Le nombre de stations de la DGPRE équipées et leurs positions.',
      'Les volumes de données relayés.',
      'L’attitude du satellite en vol.',
      'La puissance d’émission et le diagramme d’antenne.',
      'La capacité de la batterie.',
      'Les procédures et le journal d’exploitation.',
      'Le budget détaillé du coût global.',
      'L’opérateur du largage (deux noms circulent, aucun n’est confirmé).',
    ],
    questions: [
      { id: 'q-1a-stations', text: 'Combien de stations au sol faut-il au Sénégal pour qu’un satellite comme GaindéSat-1A soit écouté à chaque passage au-dessus du pays ?',
        scenario: { template: 'gaindesat-1a', set: { 'variants.A.ground.stations': ['dakar', 'saintlouis', 'tambacounda', 'ziguinchor'] }, watch: 'minutesPerDay' } },
      { id: 'q-1a-altitude', text: 'À quelle altitude faut-il larguer un CubeSat 1U pour qu’il vole trois ans, selon l’activité du Soleil ?',
        scenario: { template: 'gaindesat-1a', set: { 'variants.A.orbit.hKm': 550 }, watch: 'lifeDays' } },
      { id: 'q-1a-releves', text: 'Combien de minutes de contact par jour faut-il pour redescendre les relevés de cinquante stations ?',
        scenario: { template: 'gaindesat-1a', set: { 'variants.A.payload.messagesPerDay': 1200 }, watch: 'downBytes' } },
    ],
    cost: [
      { item: 'GaindéSat-1A, coût global annoncé', value: 700e6, currency: 'XOF', includes: 'centre de contrôle et transfert de technologie compris', src: 'fin-mission' },
    ],
    risks: [],
    risksNote: 'Aucun registre des risques n’est publié.',
    audiences: {
      eleve: ['Le rejeu des 523 jours et la courbe de descente', 'Le CubeSat éclaté', 'Leçon « Orbiter, c’est tomber »'],
      etudiant: ['Les valeurs calculées de l’orbite et leurs fonctions', 'Le gabarit « Rejouer la vraie mission » de l’Atelier'],
      ingenieur: ['Lecture Dossier exportable', 'Éléments orbitaux réels et écarts entre altitudes SGP4 et Kepler', 'Outils Durée de vie et Stations sol'],
    },
    visuals: [],
  });

  /* =================================================================== GaindéSat-1B */
  add({
    id: 'gaindesat-1b', group: 'agency', status: 'announced', label: LABELS.announced, kind: null,
    title: 'GaindéSat-1B', subtitle: 'Le « parfait jumeau » de 1A',
    statusLine: 'Annoncé · date annoncée la plus récente : été 2026 (Le Soleil, 12/03/2026) ; aucun lancement constaté au 04/12/2026 (CelesTrak)',
    summary: 'Le jumeau de GaindéSat-1A, intégré et assemblé par des ingénieurs sénégalais au CSUM ; lancement annoncé, non constaté au 4 décembre 2026.',
    sector: 'eau', checked: CHECKED, rank: null,
    dates: [
      { what: 'Annonce : réception fin janvier et lancement en mars 2026', date: '2025-11-26', expected: '2026-03', src: '1b-serie1', verified: CHECKED },
      { what: 'Annonce au CHEDS : lancement en 2026', date: '2026-01-15', expected: '2026', src: '1b-annonce', verified: CHECKED },
      { what: 'Annonce : lancement à l’été 2026', date: '2026-03-12', expected: '2026-06', src: 'fin-mission', verified: CHECKED },
      { what: 'Montage au CSUM décrit par une ingénieure de SENSAT', date: '2026-04-17', src: 'oumy-thiam', verified: CHECKED },
      { what: 'Constat : aucun objet « GAINDE » autre que 60529 au catalogue', date: '2026-12-04', src: 'celestrak-gainde', verified: CHECKED },
    ],
    log: [
      { date: '2026-12-04', text: 'Vérifié : le catalogue CelesTrak ne contient que GAINDESAT-1A ; aucun lancement de 1B constaté.', src: 'celestrak-gainde' },
      { date: '2026-04-17', text: 'Portrait d’Oumy Thiam, ingénieure de SENSAT, au montage de 1B au CSUM.', src: 'oumy-thiam' },
      { date: '2026-03-12', text: 'Date annoncée la plus récente : été 2026.', src: 'fin-mission' },
    ],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'GaindéSat-1B est présenté comme le « parfait jumeau » de 1A : même plateforme, même charge utile. Il doit prendre le relais de la collecte de données pour l’environnement, la gestion des ressources et la sécurité nationale. La différence tient à qui le fabrique : là où 1A a été construit avec l’accompagnement du CSUM, 1B est intégré et assemblé par les ingénieurs sénégalais eux-mêmes.',
        facts: [
          { text: '« Le 1B est le parfait jumeau du 1A » ; « la plateforme et la charge utile sont intégrées »', src: '1b-serie1' },
          { text: 'Consolider la collecte de données pour l’environnement, la gestion des ressources et la sécurité nationale', src: '1b-spaceinafrica' },
          { text: 'Entièrement intégré et assemblé par des ingénieurs sénégalais', src: '1b-spaceinafrica' },
        ],
        rows: [
          T('b1-jumeau', 'Nature', '« Parfait jumeau » de 1A ; plateforme et charge utile intégrées.', '1b-serie1'),
          T('b1-mission', 'Mission annoncée', 'Relève de 1A ; collecte de données pour l’environnement, les ressources et la sécurité nationale.', '1b-spaceinafrica'),
          T('b1-fabrication', 'Ce qui change', '« Nos ingénieurs fabriquent intégralement le satellite », au lieu de l’accompagnement technique de Montpellier pour 1A.', '1b-serie1'),
        ],
      },
      users: {
        title: 'Les usagers',
        story: 'Les annonces décrivent des domaines (environnement, ressources, sécurité nationale) sans nommer de service utilisateur. Par continuité avec 1A, on peut penser aux mêmes services de l’eau, mais aucune source ne le dit pour 1B.',
        list: [],
        unsourced: 'Aucun usager de 1B n’est nommé dans les sources publiques.',
        rows: [
          T('b1-domaines', 'Domaines annoncés', 'Environnement, gestion des ressources, sécurité nationale.', '1b-spaceinafrica'),
          NP('b1-usagers', 'Services utilisateurs nommés'),
        ],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Aucune exigence de 1B n’est publiée. La seule indication chiffrée est une promesse de couverture formulée en novembre 2025 : avec 1A encore en orbite, les deux satellites devaient doubler les passages au-dessus du pays. 1A est rentré dans l’atmosphère le 21 janvier 2026.',
        reconstructed: false,
        list: [],
        rows: [
          T('b1-couverture', 'Couverture annoncée (26/11/2025)', 'Avec 1A en orbite, couverture doublée : « quatre par jour ».', '1b-serie1', { note: 'annonce faite quand 1A était en orbite ; 1A est rentré le 21/01/2026 ; élévation minimale non précisée par la source' }),
          NP('b1-exigences', 'Document d’exigences'),
        ],
      },
      architecture: {
        title: 'L’architecture',
        story: 'Les articles qui décrivent le montage citent les mêmes briques que pour 1A : ordinateur de bord, panneaux solaires, modules radio, caméras, alimentation. Le satellite a passé des essais en vibrations, en chaleur, sous vide et en radiofréquence, dans une salle propre ISO 8 du CSUM, avec un pot vibrant. Sa taille exacte, sa masse et ses fréquences ne sont pas publiées.',
        size: null,
        payload: { type: null, reference: null },
        rows: [
          T('b1-modules', 'Modules cités', 'Ordinateur de bord, panneaux solaires, modules radio, caméras, alimentation.', '1b-serie2'),
          T('b1-essais', 'Essais cités', 'Vibrations, chaleur, vide, radiofréquence, charge utile, autonomie ; compatibilité mécanique, électrique et logicielle.', '1b-serie2'),
          T('b1-salle', 'Moyens d’intégration', 'Salle propre ISO 8 et pot vibrant du CSUM (Montpellier).', 'oumy-thiam'),
          T('b1-ait', 'Durée d’une intégration (ordres de grandeur génériques)', '« 12 à 24 mois » selon Ousmane Diop, « 18 à 36 mois » selon Ismaïla Sall, dans le même article.', '1b-serie2'),
          NP('b1-taille', 'Taille et masse'),
          NP('b1-freq', 'Fréquences et format radio'),
          NP('b1-charge', 'Caractéristiques de la charge utile'),
        ],
      },
      orbitGround: {
        title: 'L’orbite et le sol',
        story: 'Ni le lanceur, ni la date, ni l’orbite de 1B ne sont publiés. Le globe ne dessine donc aucune orbite : « orbite non publiée ». L’Atelier permet de jouer une hypothèse, celle d’un jumeau de 1A sur une orbite héliosynchrone voisine, à condition de la lire comme une projection.',
        constellation: [],
        stations: [],
        rows: [
          NP('b1-orbite', 'Orbite'),
          NP('b1-lanceur', 'Lanceur'),
          NP('b1-date', 'Date de lancement'),
          T('b1-catalogue', 'Catalogue au 04/12/2026', 'Aucun objet « GAINDE » autre que NORAD 60529 (GaindéSat-1A).', 'celestrak-gainde'),
          T('b1-sol', 'Segment sol', 'Centre de contrôle de Diamniadio (celui de 1A) ; rien de publié pour 1B.', 'ndarinfo-2024'),
        ],
      },
      budgets: {
        title: 'Les budgets',
        story: 'Aucun budget de 1B n’est publié. SenSpaceLab n’en affiche aucun. Les valeurs d’un « jumeau de 1A » joué dans l’Atelier sont toutes des hypothèses, marquées H.',
        power: { unpublished: true }, uplink: { unpublished: true }, downlink: { unpublished: true }, data: { unpublished: true }, mass: { unpublished: true },
        rows: [
          NP('b1-b-puissance', 'Bilan d’énergie'),
          NP('b1-b-liaison', 'Bilan de liaison'),
          NP('b1-b-donnees', 'Budget de données'),
          NP('b1-b-masse', 'Budget de masse'),
        ],
      },
      operations: {
        title: 'Les opérations et les produits',
        story: 'Ce qu’on peut suivre de 1B, ce sont ses annonces. En novembre 2025, le lancement était prévu pour mars 2026. En janvier 2026, il était annoncé « en 2026 ». En mars 2026, la date annoncée la plus récente est devenue l’été 2026. Au 4 décembre 2026, aucun lancement n’est constaté dans le catalogue public des objets en orbite.',
        conops: [],
        products: [],
        alertDelay: null,
        rows: [
          T('b1-a1', 'Annonce du 26/11/2025', 'Réception fin janvier, lancement en mars 2026.', '1b-serie1'),
          T('b1-a2', 'Annonce du 15/01/2026 (CHEDS)', 'Lancement « en 2026 » (Pr Gayane Faye).', '1b-annonce'),
          T('b1-a3', 'Annonce du 12/03/2026', 'Lancement à l’été 2026.', 'fin-mission'),
          T('b1-etat', 'État au 04/12/2026', 'Aucun lancement constaté.', 'celestrak-gainde'),
        ],
      },
      impact: {
        title: 'L’impact',
        story: 'L’impact que l’on peut déjà décrire est celui de la fabrication : un satellite intégré par une équipe nationale, avec ses procédures et ses essais. L’impact des données dépendra de l’orbite, des stations au sol et des usagers, qui ne sont pas publiés. Impact attendu, non mesuré.',
        chain: [
          { output: 'Satellite intégré et assemblé par des ingénieurs sénégalais', outcome: 'Savoir-faire d’intégration et d’essais acquis', impact: 'Capacité à construire 1D au Sénégal',
            indicators: [{ name: 'Ingénieurs ayant mené l’intégration', baseline: 'non publié' }] },
          { output: 'Données collectées après le lancement', outcome: 'non publié', impact: 'non publié', indicators: [{ name: 'Données relayées', baseline: 'non publié' }] },
        ],
        measured: false,
        rows: [
          T('b1-i-equipe', 'Compétence acquise', 'Montage et essais menés par l’équipe de SENSAT au CSUM.', 'oumy-thiam'),
          NP('b1-i-donnees', 'Données attendues'),
        ],
      },
    },
    design: null,
    reconstruction: {
      note: 'Pour « Jouer une hypothèse dans l’Atelier » : un jumeau de 1A. Toutes les valeurs sont des hypothèses.',
      template: 'gaindesat-1b',
      values: [
        { path: 'size', value: '1U', mark: 'H', why: '« parfait jumeau » de 1A' },
        { path: 'orbit.hKm', value: 500, mark: 'H', why: 'orbite non publiée ; altitude typique d’un covoiturage héliosynchrone' },
        { path: 'orbit.sso', value: true, mark: 'H', why: 'orbite de 1A' },
        { path: 'radio.rb', value: 2400, mark: 'H', why: 'débit de l’émetteur de 1A' },
        { path: 'ground.ant', value: 'yagi', mark: 'H', why: 'station avec antenne orientable' },
      ],
    },
    player: { source: 'none', note: 'orbite non publiée', hypothesis: 'atelier.html?t=gaindesat-1b' },
    unknowns: [
      'La date de lancement, le lanceur et l’orbite.',
      'Les fréquences et le format radio.',
      'La taille, la masse et la charge utile exacte.',
      'Les usagers des données.',
      'Le coût.',
    ],
    questions: [
      { id: 'q-1b-altitude', text: 'À quelle altitude faudrait-il larguer un jumeau de 1A pour qu’il reste en orbite plus longtemps ?',
        scenario: { template: 'gaindesat-1b', set: { 'variants.A.orbit.hKm': 550 }, watch: 'lifeDays' } },
      { id: 'q-1b-stations', text: 'Combien de stations au sol faut-il pour suivre un nouveau satellite dès son premier jour en orbite ?',
        scenario: { template: 'gaindesat-1b', set: { 'variants.A.ground.stations': ['dakar', 'saintlouis', 'ziguinchor'] }, watch: 'minutesPerDay' } },
    ],
    cost: [{ item: 'GaindéSat-1B', value: null, unpublished: true }],
    risks: [],
    risksNote: 'Aucun registre des risques n’est publié.',
    audiences: {
      eleve: ['Ce qu’est l’intégration d’un satellite : essais, salle propre, pot vibrant'],
      etudiant: ['Jouer l’hypothèse d’un jumeau de 1A dans l’Atelier'],
      ingenieur: ['Historique daté des annonces', 'Outil Durée de vie pour choisir une altitude de largage'],
    },
    visuals: [],
  });

  /* =================================================================== GaindéSat-1C et 1D */
  // Shared shape of the eight steps for sheets where almost nothing technical is published.
  const npBudgets = (p, story) => ({ title: 'Les budgets', story: story + ' SenSpaceLab n’en invente aucun : chaque ligne du Dossier dit « non publié ».', power: { unpublished: true }, uplink: { unpublished: true }, downlink: { unpublished: true }, data: { unpublished: true }, mass: { unpublished: true },
    rows: [NP(p + '-b-puissance', 'Bilan d’énergie'), NP(p + '-b-liaison', 'Bilan de liaison'), NP(p + '-b-donnees', 'Budget de données'), NP(p + '-b-masse', 'Budget de masse')] });

  add({
    id: 'gaindesat-1c-1d', group: 'agency', status: 'announced', label: LABELS.announced, kind: null,
    title: 'GaindéSat-1C et 1D', subtitle: 'Une charge utile nationale, puis un satellite assemblé au Sénégal',
    statusLine: 'Annoncé · sans date (Le Soleil, 12/03/2026) ; aucun lancement constaté au 04/12/2026',
    summary: 'Deux satellites cités comme les jalons suivants du programme : une charge utile conçue au Sénégal est en développement, et 1D doit être assemblé au Sénégal. Aucune date n’est annoncée.',
    sector: 'formation', checked: CHECKED, rank: null,
    dates: [
      { what: 'Charge utile « 100 % nationale » en développement', date: '2025-11-26', expected: '?', src: '1b-serie1', verified: CHECKED },
      { what: '1C et 1D cités comme jalons suivants', date: '2026-03-12', expected: '?', src: 'fin-mission', verified: CHECKED },
      { what: '1D à assembler au Sénégal', date: '2026-03-12', expected: '?', src: 'competences', verified: CHECKED },
    ],
    log: [
      { date: '2026-12-04', text: 'Vérifié : aucun objet « GAINDE » autre que GaindéSat-1A au catalogue CelesTrak.', src: 'celestrak-gainde' },
      { date: '2026-03-12', text: 'Bilan de fin de mission de 1A : 1C et 1D cités comme jalons suivants.', src: 'fin-mission' },
    ],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Après deux satellites construits sur une plateforme française, le programme annonce une étape de plus : une charge utile conçue au Sénégal, puis un satellite assemblé au Sénégal. Le besoin exprimé est d’abord celui d’une maîtrise nationale, de l’instrument à l’intégration. Les sources ne disent pas encore ce que la charge utile mesurera.',
        facts: [
          { text: 'Une charge utile « 100 % nationale » est en développement dans les projets du laboratoire', src: '1b-serie1' },
          { text: 'GaindéSat-1D doit être assemblé au Sénégal', src: 'competences' },
        ],
        rows: [
          T('cd-charge', 'Charge utile nationale', 'En développement (« 100 % nationale ») ; son rattachement à 1C n’est pas confirmé par la source.', '1b-serie1'),
          T('cd-1d', 'GaindéSat-1D', 'À assembler au Sénégal.', 'competences'),
          T('cd-jalons', 'Place dans le programme', '1C puis 1D, cités après 1B.', 'fin-mission'),
          NP('cd-mesure', 'Grandeur mesurée par la charge utile'),
        ],
      },
      users: {
        title: 'Les usagers',
        story: 'Aucun usager n’est nommé pour 1C ou 1D. Le premier bénéficiaire annoncé est l’équipe elle-même : concevoir un instrument et assembler un satellite au pays sont des compétences que le programme veut acquérir.',
        list: [],
        unsourced: 'Aucun usager de 1C ni de 1D n’est nommé dans les sources publiques.',
        rows: [NP('cd-usagers', 'Services utilisateurs')],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Aucune exigence n’est publiée. Une conséquence technique se lit toutefois dans l’annonce : assembler 1D au Sénégal suppose une salle propre, des moyens d’essai et un circuit logistique nationaux. Au 4 décembre 2026, aucune installation de ce type n’est documentée publiquement ; 1B a été intégré au CSUM de Montpellier.',
        reconstructed: true,
        list: [
          { id: 'R-1', text: 'Disposer au Sénégal d’une salle propre et de moyens d’essai pour assembler et qualifier 1D', mark: 'R', src: 'competences', verification: 'Aucune installation de ce type documentée publiquement au 04/12/2026.' },
          { id: 'R-2', text: 'Qualifier une charge utile conçue au Sénégal', mark: 'R', src: '1b-serie1', verification: 'Aucun résultat d’essai publié.' },
        ],
        rows: [
          R('cd-r1', 'R-1 Moyens d’intégration nationaux', 'Déduit de l’annonce d’un assemblage au Sénégal.', 'competences'),
          R('cd-r2', 'R-2 Qualification de la charge utile', 'Déduit de l’annonce d’une charge utile nationale.', '1b-serie1'),
          T('cd-1b-csum', 'Point de comparaison', '1B a été intégré dans la salle propre ISO 8 du CSUM.', 'oumy-thiam'),
        ],
      },
      architecture: {
        title: 'L’architecture',
        story: 'Ni la taille, ni la plateforme, ni la charge utile de 1C et 1D ne sont publiées. Le CubeSat affiché reste générique.',
        size: null, payload: { type: null, reference: null },
        rows: [NP('cd-taille', 'Taille et plateforme'), NP('cd-pl', 'Charge utile'), NP('cd-radio', 'Radio')],
      },
      orbitGround: {
        title: 'L’orbite et le sol',
        story: 'Aucune orbite n’est publiée : le globe n’en dessine pas.',
        constellation: [], stations: [],
        rows: [NP('cd-orbite', 'Orbite'), NP('cd-lanceur', 'Lanceur et date')],
      },
      budgets: npBudgets('cd', 'Aucun budget n’est publié pour 1C et 1D.'),
      operations: {
        title: 'Les opérations et les produits',
        story: 'Rien n’est publié sur l’exploitation. La fiche suit les annonces, datées, et sera complétée quand une source le permettra.',
        conops: [], products: [], alertDelay: null,
        rows: [T('cd-etat', 'État au 04/12/2026', 'Aucun lancement constaté.', 'celestrak-gainde')],
      },
      impact: {
        title: 'L’impact',
        story: 'L’impact attendu est celui d’une filière : un instrument et un assemblage maîtrisés au Sénégal. Impact attendu, non mesuré.',
        chain: [{ output: 'Charge utile et satellite faits au Sénégal', outcome: 'Moyens d’essai et compétences nationales', impact: 'Moins de dépendance aux centres étrangers',
          indicators: [{ name: 'Installations d’intégration au Sénégal', baseline: 'aucune documentée au 04/12/2026' }] }],
        measured: false,
        rows: [NP('cd-i', 'Indicateurs publiés')],
      },
    },
    design: null, reconstruction: null,
    player: { source: 'none', note: 'orbite non publiée' },
    unknowns: ['Les dates.', 'La grandeur mesurée par la charge utile nationale.', 'Le lieu et les moyens d’assemblage de 1D.', 'La taille, l’orbite et le coût.'],
    questions: [
      { id: 'q-1cd-mait', text: 'Que faut-il dans une salle d’intégration pour assembler et tester un CubeSat : propreté, vibrations, vide thermique ?', scenario: null },
      { id: 'q-1cd-charge', text: 'Quelle charge utile de moins d’un kilogramme répondrait à un besoin national sans doubler un satellite gratuit existant ?', scenario: { template: 'blank', set: {}, watch: 'viable' } },
    ],
    cost: [{ item: 'GaindéSat-1C et 1D', value: null, unpublished: true }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Ce qu’est une charge utile'], etudiant: ['Concevoir une charge utile dans l’Atelier'], ingenieur: ['Ce que suppose un centre d’intégration national'] },
    visuals: [],
  });

  /* =================================================================== Constellation de sécurité */
  add({
    id: 'constellation-securite', group: 'agency', status: 'announced', label: LABELS.announced, kind: null,
    title: 'Constellation de sécurité', subtitle: 'Protocole ASES et état-major général des armées du 5 juin 2025',
    statusLine: 'Annoncé · protocole signé le 05/06/2025 ; « deux premiers satellites d’une constellation qui en comptera sept » (APS, 18/02/2026) ; aucun lancement constaté au 04/12/2026',
    summary: 'Une constellation de nanosatellites pour la surveillance des frontières et de la mer, annoncée dans un protocole de cinq ans entre l’ASES et l’état-major général des armées.',
    sector: 'securite', checked: CHECKED, rank: null,
    dates: [
      { what: 'Constellation « en train de finaliser » (surveillance des frontières)', date: '2025-04-04', expected: '?', src: 'frontieres', verified: CHECKED },
      { what: 'Protocole d’accord de cinq ans ASES et état-major général des armées', date: '2025-06-05', src: 'memo-constellation', verified: CHECKED },
      { what: '« Deux premiers satellites d’une constellation qui en comptera sept »', date: '2026-02-18', expected: '?', src: 'ases-strategie', verified: CHECKED },
      { what: 'Atelier de Toubab Dialaw : souveraineté, surveillance maritime, frontières, pêche illicite', date: '2026-10-28', expected: '?', src: 'constellation', verified: CHECKED },
    ],
    log: [
      { date: '2026-12-04', text: 'Vérifié : aucun satellite de la constellation au catalogue CelesTrak sous le nom « GAINDE » ; le nom des satellites n’est pas publié.', src: 'celestrak-gainde' },
      { date: '2026-10-28', text: 'Le Soleil rend compte de l’atelier de Toubab Dialaw sur les usages de la constellation.', src: 'constellation' },
    ],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Le besoin exprimé est celui de la sécurité : surveiller les frontières terrestres et l’espace maritime, repérer les passages clandestins, la contrebande et la pêche illicite. D’autres usages sont cités dans le même protocole, comme l’environnement, les ressources ou l’agriculture de précision. Les sources décrivent des missions, pas des grandeurs à mesurer.',
        facts: [
          { text: 'Surveillance des frontières (« passages clandestins », « contrebande ») et communications des forces', src: 'frontieres' },
          { text: 'Sécurité, environnement, ressources, agriculture de précision, aménagement du territoire', src: 'memo-constellation' },
          { text: 'Souveraineté, surveillance maritime, contrôle des frontières, lutte contre la pêche illicite', src: 'constellation' },
        ],
        rows: [
          T('cs-frontieres', 'Missions citées (04/04/2025)', 'Surveillance des frontières, communications des forces.', 'frontieres'),
          T('cs-protocole', 'Missions citées (10/06/2025)', 'Sécurité, environnement, ressources, agriculture de précision, aménagement.', 'memo-constellation'),
          T('cs-mer', 'Missions citées (28/10/2026)', 'Souveraineté, surveillance maritime, frontières, pêche illicite.', 'constellation'),
        ],
      },
      users: {
        title: 'Les usagers',
        story: 'L’usager nommé est l’état-major général des armées, signataire du protocole avec l’ASES. Prométhée Earth Intelligence, partenaire de l’ASES depuis janvier 2024, apporte un appui technique.',
        list: [
          { name: 'État-major général des armées', need: 'Surveillance des frontières et de la mer', src: 'memo-constellation' },
          { name: 'Prométhée Earth Intelligence (appui technique)', need: '—', src: 'memo-constellation' },
        ],
        unsourced: 'Les services civils destinataires des données ne sont pas nommés.',
        rows: [
          T('cs-emga', 'Usager', 'État-major général des armées (protocole de cinq ans).', 'memo-constellation'),
          T('cs-promethee', 'Appui technique', 'Prométhée Earth Intelligence.', 'memo-constellation'),
          T('cs-accord', 'Accord ASES et Prométhée', 'Janvier 2024.', 'ases-decret'),
        ],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Aucune exigence n’est publiée : ni résolution, ni revisite, ni type de capteur. Le seul nombre cité est celui des satellites, sept, dans une dépêche de février 2026. Une autre annonce, Ninki Nanka, vise l’observation de la Terre vers 2028 ; qu’il s’agisse ou non du même projet n’est pas confirmé, et les deux fiches restent séparées.',
        reconstructed: false, list: [],
        rows: [
          S('cs-n', 'Nombre de satellites annoncé', 7, 'satellites', 'ases-strategie', { note: '« deux premiers satellites d’une constellation qui en comptera sept »' }),
          NP('cs-capteur', 'Type de capteur (optique, radar, récepteur de messages de navires)'),
          NP('cs-resolution', 'Résolution'),
          NP('cs-revisite', 'Revisite visée'),
        ],
      },
      architecture: {
        title: 'L’architecture',
        story: 'Les sources parlent de « nanosatellites » sans préciser leur taille, leur charge utile ni leur fournisseur.',
        size: null, payload: { type: null, reference: null },
        rows: [T('cs-nano', 'Classe', 'Nanosatellites.', 'memo-constellation'), NP('cs-taille', 'Taille et masse'), NP('cs-charge', 'Charge utile')],
      },
      orbitGround: {
        title: 'L’orbite et le sol',
        story: 'Aucune orbite n’est publiée, et le globe n’en dessine pas. Pour comprendre les choix qu’une telle constellation impose, SenSpaceLab propose un espace des choix calculé : pour un nombre de satellites et une largeur de fauchée donnés, le moteur donne l’ordre de grandeur de la revisite au-dessus du Sénégal. Ce calcul ne prétend pas décrire leur conception.',
        constellation: [], stations: [],
        rows: [NP('cs-orbite', 'Orbite'), NP('cs-lanceur', 'Lanceur et date'), NP('cs-sol', 'Segment sol')],
      },
      budgets: npBudgets('cs', 'Aucun budget n’est publié.'),
      operations: {
        title: 'Les opérations et les produits',
        story: 'Rien n’est publié sur l’exploitation. La fiche suit les annonces datées : finalisation annoncée en avril 2025, protocole en juin 2025, nombre de satellites en février 2026, usages débattus en octobre 2026.',
        conops: [], products: [], alertDelay: null,
        rows: [
          T('cs-a1', '04/04/2025', 'Constellation « en train de finaliser ».', 'frontieres'),
          T('cs-a2', '05/06/2025', 'Protocole d’accord de cinq ans.', 'memo-constellation'),
          T('cs-a3', '18/02/2026', 'Sept satellites, deux premiers.', 'ases-strategie'),
          T('cs-a4', '28/10/2026', 'Atelier de Toubab Dialaw.', 'constellation'),
        ],
      },
      impact: {
        title: 'L’impact',
        story: 'Aucun indicateur n’est publié. Impact attendu, non mesuré.',
        chain: [{ output: 'Images ou signaux des zones frontalières et maritimes', outcome: 'non publié', impact: 'non publié', indicators: [{ name: 'Revisite effective', baseline: 'non publié' }] }],
        measured: false,
        rows: [NP('cs-i', 'Indicateurs publiés')],
      },
    },
    design: null, reconstruction: null,
    choiceSpace: {
      note: 'Espace des choix calculé par le moteur, pour comprendre le compromis entre nombre de satellites, fauchée et revisite. Ce n’est pas la conception de l’agence.',
      engine: 'GLMission.revisitDays', formula: 'GLMission.revisitDays(hKm, swathKm, latDeg) / nSat (satellites répartis régulièrement)',
      fixed: { hKm: 500, latDeg: 14, mark: 'H', why: 'altitude héliosynchrone typique ; latitude du Sénégal' },
      grid: { nSat: [2, 5, 7], swathKm: [20, 40, 100] },
      limits: 'visée au nadir seulement, sans dépointage ni nuages',
    },
    player: { source: 'none', note: 'orbite non publiée' },
    unknowns: ['Le type de capteur.', 'La taille des satellites et leur fournisseur.', 'L’orbite et les dates.', 'Le budget.', 'Le lien éventuel avec Ninki Nanka.'],
    questions: [
      { id: 'q-cs-fauchee', text: 'Avec sept satellites, quelle fauchée faut-il pour revoir chaque point du pays tous les jours ?', scenario: { template: 'constellation', set: { 'variants.A.orbit.nSat': 7 }, watch: 'revisitDays' } },
      { id: 'q-cs-capteur', text: 'Pour la pêche illicite, vaut-il mieux une caméra, un radar ou un récepteur des messages des navires ?', scenario: null },
    ],
    cost: [{ item: 'Constellation', value: null, unpublished: true }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Pourquoi plusieurs satellites voient plus souvent'], etudiant: ['Espace des choix : nombre, fauchée, revisite'], ingenieur: ['Outil Espace des choix d’une constellation'] },
    visuals: [],
  });

  /* =================================================================== Ninki Nanka */
  add({
    id: 'ninki-nanka', group: 'agency', status: 'announced', label: LABELS.announced, kind: null,
    title: 'Ninki Nanka', subtitle: 'Constellation d’observation de la Terre',
    statusLine: 'Annoncé · vers 2028 (Le Soleil, 12/03/2026)',
    summary: 'Une constellation d’observation de la Terre pour l’agriculture, l’environnement et l’urbanisme, « en phase d’étude » en novembre 2025, annoncée pour 2028.',
    sector: 'agriculture', checked: CHECKED, rank: null,
    dates: [
      { what: 'Ninki-Nanka « en phase d’étude »', date: '2025-11-26', expected: '?', src: '1b-serie1', verified: CHECKED },
      { what: 'Annonce : Ninki Nanka en 2028', date: '2026-03-12', expected: '2028', src: 'fin-mission', verified: CHECKED },
      { what: 'Premiers lancements de la constellation vers 2028', date: '2026-03-12', expected: '2028', src: 'competences', verified: CHECKED },
    ],
    log: [{ date: '2026-03-12', text: 'Date annoncée la plus récente : 2028.', src: 'fin-mission' }],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Ninki Nanka, du nom d’un dragon des légendes d’Afrique de l’Ouest, est annoncée comme une constellation d’observation de la Terre à haute résolution, au service de l’agriculture, de l’environnement et de l’urbanisme. Les sources n’en disent pas plus sur les grandeurs à mesurer.',
        facts: [{ text: 'Observation de la Terre à haute résolution : agriculture, environnement, urbanisme', src: 'fin-mission' }],
        rows: [T('nn-usages', 'Usages annoncés', 'Agriculture, environnement, urbanisme ; haute résolution.', 'fin-mission'), NP('nn-grandeurs', 'Grandeurs mesurées')],
      },
      users: {
        title: 'Les usagers', story: 'Aucun usager n’est nommé. Les domaines annoncés, agriculture, environnement et urbanisme, laissent penser à des services publics de ces secteurs, mais aucune source ne les cite.', list: [],
        unsourced: 'Aucun service utilisateur n’est nommé dans les sources publiques.',
        rows: [NP('nn-usagers', 'Services utilisateurs')],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Aucune exigence n’est publiée. Le lien avec la constellation de sécurité annoncée avec l’état-major général des armées n’est pas confirmé : les deux fiches restent séparées.',
        reconstructed: false, list: [],
        rows: [NP('nn-resolution', 'Résolution'), NP('nn-revisite', 'Revisite'), NP('nn-n', 'Nombre de satellites')],
      },
      architecture: { title: 'L’architecture', story: 'Rien n’est publié sur les satellites : ni taille, ni charge utile, ni fournisseur. Le CubeSat affiché reste générique.', size: null, payload: { type: null, reference: null }, rows: [NP('nn-sat', 'Satellites et charge utile')] },
      orbitGround: { title: 'L’orbite et le sol', story: 'Aucune orbite n’est publiée : le globe n’en dessine pas.', constellation: [], stations: [], rows: [NP('nn-orbite', 'Orbite')] },
      budgets: npBudgets('nn', 'Aucun budget n’est publié.'),
      operations: {
        title: 'Les opérations et les produits', story: 'Le projet était « en phase d’étude » en novembre 2025 ; l’annonce la plus récente le situe en 2028.',
        conops: [], products: [], alertDelay: null,
        rows: [T('nn-a1', '26/11/2025', '« En phase d’étude ».', '1b-serie1'), T('nn-a2', '12/03/2026', 'Annoncée pour 2028.', 'fin-mission')],
      },
      impact: {
        title: 'L’impact', story: 'Aucun indicateur n’est publié. Impact attendu, non mesuré.',
        chain: [{ output: 'Images à haute résolution', outcome: 'non publié', impact: 'non publié', indicators: [{ name: 'Usages servis', baseline: 'non publié' }] }],
        measured: false, rows: [NP('nn-i', 'Indicateurs publiés')],
      },
    },
    design: null, reconstruction: null,
    player: { source: 'none', note: 'orbite non publiée' },
    unknowns: ['Le nombre de satellites, la résolution et l’orbite.', 'Les usagers.', 'Le budget.', 'Le lien avec la constellation de sécurité.'],
    questions: [{ id: 'q-nn-gratuit', text: 'Qu’apporterait une constellation nationale que les images gratuites de Sentinel-2 n’apportent pas déjà ?', scenario: null }],
    cost: [{ item: 'Ninki Nanka', value: null, unpublished: true }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Ce que « haute résolution » veut dire'], etudiant: ['Comparer avec Sentinel-2'], ingenieur: ['Espace des choix d’une constellation'] },
    visuals: [],
  });

  /* =================================================================== Observatoire de Khombole */
  add({
    id: 'khombole', group: 'agency', status: 'real', label: LABELS.real, kind: null, infrastructure: true,
    title: 'Observatoire de Khombole', subtitle: 'Premier observatoire astronomique du Sénégal',
    statusLine: 'Réel · première pierre le 13/11/2025 ; avancement des travaux non publié',
    summary: 'Un observatoire astronomique pilotable à distance, dans la région de Thiès, dont la première pierre a été posée le 13 novembre 2025.',
    sector: 'formation', checked: CHECKED, rank: null,
    dates: [{ what: 'Pose de la première pierre', date: '2025-11-13', src: 'khombole-seneweb', verified: CHECKED }],
    log: [{ date: '2025-11-13', text: 'Première pierre de l’observatoire de Khombole.', src: 'khombole-seneweb' }],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'L’observatoire doit réunir un centre de recherche, un institut de formation en astronomie et astrophysique et un espace de vulgarisation. Les recherches prévues portent sur le système solaire, les étoiles variables et les exoplanètes, l’astronomie galactique et extragalactique.',
        facts: [{ text: 'Centre de recherche, institut de formation en astronomie et astrophysique, espace de vulgarisation', src: 'khombole-seneweb' }],
        rows: [
          T('kh-fonctions', 'Fonctions', 'Recherche, formation en astronomie et astrophysique, vulgarisation.', 'khombole-seneweb'),
          T('kh-themes', 'Recherches prévues', 'Système solaire, étoiles variables et exoplanètes, astronomie galactique et extragalactique.', 'khombole-seneweb'),
        ],
      },
      users: {
        title: 'Les usagers', story: 'Chercheurs, étudiants et public sont les usagers cités, sans établissement partenaire nommé.',
        list: [{ name: 'Chercheurs, étudiants, grand public', need: 'Recherche, formation, vulgarisation', src: 'khombole-seneweb' }],
        unsourced: 'Les établissements partenaires ne sont pas nommés.',
        rows: [T('kh-usagers', 'Usagers cités', 'Chercheurs, étudiants, grand public.', 'khombole-seneweb')],
      },
      requirements: {
        title: 'Les exigences',
        story: 'Pour une infrastructure, les exigences publiées sont celles de l’équipement : des télescopes entièrement pilotables à distance, sur un site de deux hectares, construits par phases.',
        reconstructed: false, list: [],
        rows: [
          T('kh-distance', 'Pilotage', 'Télescopes « entièrement pilotables à distance ».', 'khombole-seneweb'),
          S('kh-site', 'Surface du site', 2, 'ha', 'khombole-seneweb'),
          T('kh-phases', 'Construction', 'Par phases.', 'khombole-seneweb'),
        ],
      },
      architecture: {
        title: 'L’architecture',
        story: 'L’équipement annoncé comprend un télescope principal de {{kh-principal}} de diamètre et des télescopes C14 de {{kh-c14}}. Les deux articles ouverts ne donnent pas le même détail sur le nombre de télescopes secondaires.',
        size: null, payload: { type: 'telescope', reference: null },
        rows: [
          S('kh-principal', 'Télescope principal, diamètre', 600, 'mm', 'khombole-seneweb'),
          S('kh-c14', 'Télescopes C14, diamètre', 300, 'mm', 'khombole-seneweb'),
          S('kh-n-c14', 'Nombre de télescopes C14', 4, 'télescopes', 'khombole', { note: 'Le Soleil écrit « quatre » ; Seneweb ne donne pas de nombre' }),
        ],
      },
      orbitGround: {
        title: 'L’orbite et le sol',
        story: 'Pour une infrastructure, cette étape décrit le site : Khombole, dans la région de Thiès.',
        constellation: [], stations: [],
        rows: [T('kh-lieu', 'Lieu', 'Khombole, région de Thiès.', 'khombole-seneweb')],
      },
      budgets: npBudgets('kh', 'Ni le coût de l’observatoire ni son calendrier de travaux ne sont publiés.'),
      operations: {
        title: 'Les opérations et les produits', story: 'La première pierre a été posée le 13 novembre 2025. L’avancement des travaux depuis n’est pas publié.',
        conops: [], products: [], alertDelay: null,
        rows: [T('kh-pierre', '13/11/2025', 'Première pierre.', 'khombole-seneweb'), NP('kh-avancement', 'Avancement des travaux')],
      },
      impact: {
        title: 'L’impact', story: 'L’impact attendu est la formation de chercheurs et la diffusion de l’astronomie. Impact attendu, non mesuré.',
        chain: [{ output: 'Observations et formations', outcome: 'Chercheurs et étudiants formés', impact: 'Une communauté astronomique nationale', indicators: [{ name: 'Étudiants accueillis', baseline: 'non publié' }] }],
        measured: false, rows: [NP('kh-i', 'Indicateurs publiés')],
      },
    },
    design: null, reconstruction: null,
    player: { source: 'none', note: 'infrastructure au sol' },
    unknowns: ['L’avancement des travaux.', 'Le coût.', 'La date de mise en service.', 'Le nombre exact de télescopes secondaires.'],
    questions: [{ id: 'q-kh-ciel', text: 'Quels objets du ciel un télescope de cette taille permet-il d’observer depuis le Sénégal ?', scenario: null }],
    cost: [{ item: 'Observatoire de Khombole', value: null, unpublished: true }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Observer le ciel du Sénégal'], etudiant: ['Formations en astronomie'], ingenieur: ['Pilotage à distance d’un télescope'] },
    visuals: [],
  });

  /* =================================================================== Centre de contrôle de Diamniadio */
  add({
    id: 'diamniadio', group: 'agency', status: 'real', label: LABELS.real, kind: null, infrastructure: true,
    title: 'Centre de contrôle de Diamniadio', subtitle: 'Où descendaient les données de GaindéSat-1A',
    statusLine: 'Réel · cité depuis 2024 ; aucun détail technique publié',
    summary: 'Le centre de contrôle près de Dakar qui recevait les données de GaindéSat-1A ; cité comme modèle pour une station universitaire.',
    sector: 'formation', checked: CHECKED, rank: null,
    dates: [
      { what: 'Centre de contrôle cité comme destination des données', date: '2024-05-23', src: 'ndarinfo-2024', verified: CHECKED },
      { what: 'Station de Diamniadio citée comme référence pour une station à l’UCAD', date: '2024-08-26', src: 'esp-sensat', verified: CHECKED },
    ],
    log: [{ date: '2026-03-12', text: 'Le centre de contrôle figure dans le coût global annoncé de GaindéSat-1A.', src: 'fin-mission' }],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Un satellite ne sert que si quelqu’un l’écoute. Le centre de contrôle de Diamniadio, près de Dakar, recevait les données de GaindéSat-1A et en assurait le suivi.',
        facts: [{ text: 'Les données descendent au centre de contrôle de Diamniadio, près de Dakar', src: 'ndarinfo-2024' }],
        rows: [T('dm-role', 'Rôle', 'Réception des données de GaindéSat-1A.', 'ndarinfo-2024')],
      },
      users: {
        title: 'Les usagers', story: 'L’équipe de SENSAT exploite le centre ; les universités y voient un modèle.',
        list: [{ name: 'SENSAT', need: 'Suivi et réception des satellites', src: 'ndarinfo-2024' }, { name: 'UCAD', need: 'Modèle pour une station universitaire', src: 'esp-sensat' }],
        unsourced: '',
        rows: [T('dm-ucad', 'Station universitaire proposée', 'La station de Diamniadio sert de référence pour en construire une à l’UCAD.', 'esp-sensat')],
      },
      requirements: { title: 'Les exigences', story: 'Aucune exigence technique n’est publiée : ni bandes de fréquences, ni nombre d’antennes, ni disponibilité visée.', reconstructed: false, list: [], rows: [NP('dm-exig', 'Exigences techniques')] },
      architecture: {
        title: 'L’architecture', story: 'Aucun détail technique n’est publié : ni antennes, ni bandes, ni logiciels.',
        size: null, payload: { type: 'ground', reference: null },
        rows: [NP('dm-antennes', 'Antennes et bandes'), NP('dm-logiciel', 'Logiciels de contrôle')],
      },
      orbitGround: {
        title: 'L’orbite et le sol', story: 'Le centre est à Diamniadio, à l’est de Dakar. Les passages de GaindéSat-1A au-dessus de la région sont calculés sur la fiche de 1A.',
        constellation: [], stations: ['dakar'],
        rows: [T('dm-lieu', 'Lieu', 'Diamniadio, près de Dakar.', 'ndarinfo-2024')],
      },
      budgets: npBudgets('dm', 'Aucun budget propre n’est publié ; le centre est inclus dans le coût global annoncé de GaindéSat-1A.'),
      operations: {
        title: 'Les opérations et les produits', story: 'Les procédures d’exploitation ne sont pas publiques.',
        conops: [], products: [], alertDelay: null,
        rows: [NP('dm-procedures', 'Procédures d’exploitation')],
      },
      impact: {
        title: 'L’impact', story: 'Le centre fait partie de ce que le bilan de 1A retient : une infrastructure et une équipe. Impact attendu, non mesuré.',
        chain: [{ output: 'Un centre de contrôle national', outcome: 'Satellites suivis depuis le Sénégal', impact: 'Autonomie d’exploitation', indicators: [{ name: 'Satellites suivis', baseline: 'non publié' }] }],
        measured: false, rows: [T('dm-i', 'Bilan', 'Centre de contrôle compris dans le coût global de 1A.', 'fin-mission')],
      },
    },
    design: null, reconstruction: null,
    player: { source: 'none', note: 'infrastructure au sol' },
    unknowns: ['Les antennes, les bandes et les logiciels.', 'Les procédures d’exploitation.', 'Le rôle prévu pour 1B.'],
    questions: [{ id: 'q-dm-antenne', text: 'Quelle antenne faut-il pour recevoir un CubeSat sur tout un passage, de l’horizon au zénith ?', scenario: { template: 'gaindesat-1a', set: { 'variants.A.ground.ant': 'yagi' }, watch: 'minutesPerDay' } }],
    cost: [{ item: 'Centre de contrôle', value: null, unpublished: true, note: 'inclus dans le coût global de GaindéSat-1A' }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Comment on parle à un satellite'], etudiant: ['Outil Stations sol et passages'], ingenieur: ['Bilan de liaison'] },
    visuals: [],
  });

  /* =================================================================== Centre de traitement des données spatiales */
  add({
    id: 'centre-donnees', group: 'agency', status: 'announced', label: LABELS.announced, kind: null, infrastructure: true,
    title: 'Centre de traitement des données spatiales', subtitle: 'Annoncé à la Senegal Space Week 2026',
    statusLine: 'Annoncé · mai 2026 (Seneweb, 20/05/2026), sans lieu ni date',
    summary: 'Un centre de traitement des données spatiales annoncé par le directeur général de l’ASES en mai 2026, sans lieu ni date.',
    sector: 'formation', checked: CHECKED, rank: null,
    dates: [{ what: 'Annonce du centre par le directeur général de l’ASES', date: '2026-05-20', expected: '?', src: 'ssw2026', verified: CHECKED }],
    log: [{ date: '2026-05-20', text: 'Annonce à la Senegal Space Week 2026.', src: 'ssw2026' }],
    steps: {
      need: {
        title: 'Le besoin',
        story: 'Recevoir des images et des mesures ne suffit pas : il faut les traiter, les archiver et les transformer en produits utiles. Le directeur général de l’ASES reconnaît aussi un manque : « les ingénieurs, spécialistes des données et experts en intelligence artificielle font encore défaut ».',
        facts: [{ text: '« Les ingénieurs, spécialistes des données et experts en intelligence artificielle font encore défaut » (Maram Kairé)', src: 'ssw2026' }],
        rows: [T('cd-annonce', 'Annonce', 'Centre de traitement des données spatiales.', 'ssw2026'), T('cd-manque', 'Manque reconnu', 'Ingénieurs, spécialistes des données, experts en intelligence artificielle.', 'ssw2026')],
      },
      users: { title: 'Les usagers', story: 'Aucun usager n’est nommé dans l’annonce. Les services qui reçoivent déjà des données satellitaires en seraient les destinataires naturels, mais aucune source ne le dit.', list: [], unsourced: 'Aucun usager n’est nommé.', rows: [NP('cdo-usagers', 'Usagers')] },
      requirements: { title: 'Les exigences', story: 'Aucune exigence n’est publiée : ni volume de données à traiter, ni délai de production, ni capacité d’archivage.', reconstructed: false, list: [], rows: [NP('cdo-exig', 'Exigences')] },
      architecture: { title: 'L’architecture', story: 'Rien n’est publié sur les moyens de calcul ou de stockage.', size: null, payload: { type: 'ground', reference: null }, rows: [NP('cdo-moyens', 'Moyens de calcul et de stockage')] },
      orbitGround: { title: 'L’orbite et le sol', story: 'Pour une infrastructure, cette étape décrit le site. Le lieu du centre n’est pas publié.', constellation: [], stations: [], rows: [NP('cdo-lieu', 'Lieu')] },
      budgets: npBudgets('cdo', 'Aucun budget n’est publié.'),
      operations: { title: 'Les opérations et les produits', story: 'Les produits envisagés ne sont pas décrits.', conops: [], products: [], alertDelay: null, rows: [NP('cdo-produits', 'Produits de données')] },
      impact: {
        title: 'L’impact', story: 'Un centre de traitement transforme des données en produits utiles et forme des spécialistes des données, ceux dont l’agence dit manquer. Impact attendu, non mesuré.',
        chain: [{ output: 'Données traitées et archivées', outcome: 'non publié', impact: 'non publié', indicators: [{ name: 'Produits diffusés', baseline: 'non publié' }] }],
        measured: false, rows: [NP('cdo-i', 'Indicateurs publiés')],
      },
    },
    design: null, reconstruction: null,
    player: { source: 'none', note: 'infrastructure au sol' },
    unknowns: ['Le lieu et la date.', 'Les produits et les usagers.', 'Le budget.'],
    questions: [{ id: 'q-cdo-produit', text: 'Quel produit de données servirait le plus vite un service public : une carte, une alerte, une série chronologique ?', scenario: null }],
    cost: [{ item: 'Centre de traitement des données', value: null, unpublished: true }],
    risks: [], risksNote: 'Aucun registre des risques n’est publié.',
    audiences: { eleve: ['Ce qu’on fait d’une image satellite'], etudiant: ['Pages Données'], ingenieur: ['Données ouvertes et formats'] },
    visuals: [],
  });

  /* =================================================================== export (merge with an earlier missions-imagined.js) */
  const prev = root.GL_MISSIONS;
  if (prev && Array.isArray(prev.missions)) for (const m of prev.missions) if (!missions.some(x => x.id === m.id)) missions.push(m);
  const GL_MISSIONS = {
    version: 7,
    checked: CHECKED,
    sources: 'GL_SOURCES',
    labels: LABELS,
    notice: 'SenSpaceLab est un projet indépendant, sans lien officiel avec l’ASES ni avec le programme SENSAT. Les fiches de l’agence ne reprennent que des informations publiques, datées et sourcées.',
    missions,
  };
  root.GL_MISSIONS = GL_MISSIONS;
  if (typeof module === 'object' && module.exports) module.exports = GL_MISSIONS;
})(typeof self !== 'undefined' ? self : this);
