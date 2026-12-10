/* SenSpaceLab v7 — the nine imagined missions with real impact in Senegal, plus the NDOX-NET architecture (plan §6.1).
 * Owner: lot C, agent C2. Classic script (no modules, no fetch), loaded AFTER data/missions.js (agent C1).
 * It adds (or replaces, same id) its records in window.GL_MISSIONS.missions, schema of docs/v7/contrats.md §9.1.
 *
 * Every record is labelled "Projet imaginé". SenSpaceLab is independent, with no official link to ASES or SENSAT.
 * A named user appears only when an open source says it has this need (field src); otherwise it goes in `unsourced`.
 *
 * Rows (Dossier reading) follow the row format of data/missions.js (agent C1):
 *   steps.<step>.dossier = [{ id, k: label, value | calc, unit, mark, src?, note?, method?, minEl? }]
 *   mark 'S' sourced (src = id of window.GL_SOURCES) · 'H' hypothesis of this imagined project (note says why) ·
 *        'C' calculated: nothing is stored, the page replays the engine at load time (contract §10).
 *   calc = { fn, args, pick?, post?, digits, test, domain }
 *     fn     'GLMission.evaluate', 'GLPhysics.gsd'… (global name + function name);
 *     args   literal values, plus three extensions used here: a string '@path' is a path inside this mission
 *            record ('@design', '@steps.orbitGround.constellation.3'); '$GL_TLES' is the global window.GL_TLES;
 *            an object { calc } inside args is resolved first (nested call);
 *     pick   dotted path in the result; 'checks[id=energie].text.ratio' selects in an array by id;
 *     post   list of [op, operand] applied in order: ['mul', x], ['div', x], ['ceil'].
 *   tests/unit/missions-imagined.test.js contains a reference resolver and replays every calc of this file.
 * Story (Récit reading): {{id}} is replaced by the formatted value of the dossier row with this id (same record).
 * Atelier template: field `studio`, format 'senspacelab.mission/2' (contract §11, R5 §4); variant A is viable on opening.
 */
(function (root) {
  'use strict';

  var LABEL = "Projet imaginé";
  var AI_CAPTION = "Image générée par IA — projet imaginé";
  var CHECKED = "2026-12-04";
  var DISCLAIMER = "Projet éducatif indépendant, sans lien officiel avec l’ASES ni le programme SENSAT. Les organismes nommés le sont parce qu’une source ouverte dit qu’ils ont ce besoin ; cela ne veut pas dire qu’ils soutiennent ce projet.";
  var MODEL_LIMITS = "Orbite circulaire, Terre sphérique, J2 seul ; angle β nul pour l’énergie (cas le plus défavorable) ; aucun nuage compté dans les revisites ; durée de vie qualitative, calée sur la chute réelle de GaindéSat-1A (280 TLE).";
  var IMPACT_NOTE = "Impact attendu, non mesuré ; il faudrait une étude de terrain.";

  var DOMAIN = "orbite circulaire, Terre sphérique, J2 seul";
  var TESTS = { GLMission: 'tests/unit/mission.test.js', GLPhysics: 'tests/unit/physics.test.js', GLRadio: 'tests/unit/radiolink.test.js' };

  /* ------------------------------------------------------------------ helpers (build plain data) */
  function calc(fn, args, pick, post) {
    var c = { fn: fn, args: args };
    if (pick) c.pick = pick;
    if (post) c.post = post;
    return c;
  }
  function rowC(id, label, c, unit, digits, extra) {
    c.digits = digits;
    c.test = TESTS[c.fn.split('.')[0]] || null;
    c.domain = c.domain || DOMAIN;
    return assign({ id: id, k: label, calc: c, unit: unit, mark: 'C' }, extra);
  }
  function rowS(id, label, value, unit, src, extra) {
    return assign({ id: id, k: label, value: value, unit: unit, mark: 'S', src: src }, extra);
  }
  function rowH(id, label, value, unit, note, extra) {
    return assign({ id: id, k: label, value: value, unit: unit, mark: 'H', note: note }, extra);
  }
  function assign(a, b) { if (b) for (var k in b) if (Object.prototype.hasOwnProperty.call(b, k)) a[k] = b[k]; return a; }
  function sso(hKm) { return { calc: calc('GLMission.ssoInclination', [hKm]) }; }
  function evalPick(pick, post) { return calc('GLMission.evaluate', ['@design', '$GL_TLES'], pick, post); }
  function visual(id, alt) {
    return [{ file: 'img/missions/' + id + '.webp', ai: true, caption: AI_CAPTION, alt: AI_CAPTION + ". " + alt }];
  }

  /* Atelier template (senspacelab.mission/2). `d` is an object accepted by GLMission.normalize; the variant keeps the
   * same values in the v2 layout so that GLStudioModel can map it back (platformW = loads[platform].w,
   * radio = comm.down, ground.stations[].id/ant/env). */
  function variant(d, o) {
    o = o || {};
    var ant = d.ground.ant, env = d.ground.env;
    return {
      label: o.label || '',
      payload: JSON.parse(JSON.stringify(d.payload)),
      orbit: { hKm: d.orbit.hKm, sso: d.orbit.sso !== false, incDeg: d.orbit.sso === false ? d.orbit.incDeg : null,
               ltanH: o.ltanH == null ? null : o.ltanH, raanDeg: 0, nSat: o.nSat || 1, walker: o.walker || null, epoch: null },
      platform: {
        size: d.size, massKg: null, attitude: 'tumble',
        arrays: [{ kind: d.wings ? 'wing' : 'body' }],
        battery: o.battery || null,
        loads: [
          { id: 'platform', label: "Plateforme (ordinateur, récepteur de commande, chauffage)", w: d.platformW },
          { id: 'payload', label: "Charge utile", w: d.payload.powerW, duty: d.payload.dutyPct },
          { id: 'tx', label: "Émetteur de descente (au prorata des contacts)", w: d.radio.txW }
        ],
        obc: { storageMB: o.storageMB == null ? null : o.storageMB, compression: false }
      },
      comm: {
        down: { band: 'UHF', fMHz: 401.8, txW: d.radio.txW, eirpW: d.radio.eirpW, rb: d.radio.rb, modulation: 'FSK' },
        up: o.up || null
      },
      ground: { stations: d.ground.stations.map(function (id) { return { id: id, ant: ant, env: env, minEl: 10 }; }) },
      launch: { vehicle: '', dateISO: '', injectionKm: d.orbit.hKm },
      ops: { plan: o.ops || [], fdir: { safeSocPct: null, recoverSocPct: null } },
      cost: [], risks: o.risks || [], impact: { chain: [], indicators: [] },
      monthsWanted: d.monthsWanted, latencyH: d.latencyH || 0
    };
  }
  function studio(id, name, need, requirements, variants, provenance) {
    return {
      schema: 'senspacelab.mission/2', id: 'tpl-' + id, name: name, kind: 'imagined', label: LABEL,
      created: CHECKED, updated: CHECKED, author: '',
      need: need, requirements: requirements, variants: variants, active: 'A',
      sim: { seed: 42, days: 3, lifeYears: 'auto', faults: [], solar: { scenario: 'moyen' } },
      notes: [], decisions: [], provenance: provenance || {}
    };
  }

  /* ------------------------------------------------------------------ shared places (approximate town coordinates) */
  // Towns stand in for the real stations, whose positions are not published (R4b §3.5).
  var RIVER = [
    { id: 'saintlouis', name: "Saint-Louis", lat: 16.03, lon: -16.49 },
    { id: 'podor', name: "Podor", lat: 16.65, lon: -14.96 },
    { id: 'matam', name: "Matam", lat: 15.66, lon: -13.26 },
    { id: 'bakel', name: "Bakel", lat: 14.90, lon: -12.46 },
    { id: 'kedougou', name: "Kédougou", lat: 12.56, lon: -12.18 }
  ];
  var BAKEL = [RIVER[3]];
  var SEA = [
    { id: 'mer-saintlouis', name: "Au large de Saint-Louis", lat: 16.03, lon: -16.60 },
    { id: 'mer-lompoul', name: "Au large de Lompoul", lat: 15.90, lon: -17.00 },
    { id: 'mer-kayar', name: "Au large de Kayar", lat: 15.50, lon: -17.30 },
    { id: 'mer-dakar', name: "Au large de Dakar", lat: 14.60, lon: -17.60 },
    { id: 'mer-joal', name: "Au large de Joal", lat: 14.10, lon: -17.20 }
  ];
  var KAOLACK = { id: 'kaolack', name: "Kaolack (bassin arachidier)", lat: 14.15, lon: -16.07 };
  var TAMBA = { id: 'tambacounda', name: "Tambacounda", lat: 13.77, lon: -13.67 };
  var LANGUE_PT = { id: 'langue', name: "Langue de Barbarie", lat: 15.92, lon: -16.50 };

  /* ================================================================== 1. FLEUVE */
  var FLEUVE_DESIGN = {
    name: "FLEUVE (un satellite de la constellation)", need: 'eau',
    goal: "Relayer les relevés des stations hydrométriques du fleuve Sénégal plusieurs fois par jour.",
    payload: { type: 'relay', messagesPerDay: 1344, bytesPerMsg: 32, powerW: 0.5, dutyPct: 100 },
    orbit: { hKm: 550, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 36,
    radio: { eirpW: 0.8, rb: 2400, txW: 2 },
    ground: { stations: ['dakar', 'saintlouis', 'matam'], ant: 'yagi', env: 'quiet' }
  };
  var FLEUVE_UPLINK = { el: 10, hKm: 550, txW: 0.25, gtx: 0, grx: 0, fMHz: 401.8, tsysK: 600, rb: 300, lossDb: 3.5 };
  var FLEUVE_UPLINK_1W = { el: 10, hKm: 550, txW: 1, gtx: 0, grx: 0, fMHz: 401.8, tsysK: 600, rb: 1200, lossDb: 3.5 };

  var FLEUVE = {
    id: 'fleuve', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'A',
    title: "Alerte crues du fleuve Sénégal",
    subtitle: "Relais par satellite des stations hydrométriques, successeur opérationnel de la collecte de GaindéSat-1A",
    sector: 'eau',
    lead: "Un satellite seul laisse un trou d’une demi-journée entre deux relevés. Quatre satellites sur quatre plans d’heures locales différentes le comblent.",
    rank: { order: 1, impact: 5, feasibility: 5, score: 25, nationalSatValue: 'oui',
            why: "C’est la mission de collecte de GaindéSat-1A, à rendre opérationnelle : l’héritage technique existe, les stations existent, et une crue récente a montré le besoin." },
    disclaimer: DISCLAIMER,
    dates: [],
    log: [
      { date: CHECKED, text: "Fiche rédigée à partir des sources ouvertes le 4/12/2026 ; tous les calculs sont rejoués par les moteurs au chargement." }
    ],
    steps: {
      need: {
        title: "Besoin",
        story: "En octobre 2024, la crue du fleuve Sénégal a touché près de {{f-personnes}} et inondé {{f-ha}} de cultures. Le réseau de l’OMVS compte {{f-stations}} hydrométriques. Seules {{f-auto}} transmettent seules leurs mesures. Les autres sont lues sur une échelle, puis la valeur part par radio ou par téléphone, trois fois par jour en période de crue. Il faut voir la crue monter plus tôt, et sans envoyer quelqu’un lire l’échelle.",
        facts: [
          { id: 'f-personnes', text: "Crue d’octobre 2024 : près de 55 600 personnes touchées", value: 55600, unit: "personnes", src: 'crue-2024' },
          { id: 'f-menages', text: "Crue d’octobre 2024 : 774 ménages touchés", value: 774, unit: "ménages", src: 'crue-2024' },
          { id: 'f-ha', text: "Crue d’octobre 2024 : cultures inondées", value: 1002, unit: "ha", src: 'crue-2024' },
          { id: 'f-stations', text: "Stations hydrométriques du réseau de l’OMVS", value: 56, unit: "stations", src: 'omvs-2025' },
          { id: 'f-auto', text: "Dont stations à transmission automatique", value: 26, unit: "stations", src: 'omvs-2025' },
          { id: 'f-envois', text: "Transmissions par jour en période de crue (8 h, 12 h, 18 h), par radio BLU ou téléphone", value: 3, unit: "par jour", src: 'omvs-2025' },
          { text: "La DGPRE dispose de stations de mesure dans tout le pays ; les données sont collectées manuellement", src: 'ndarinfo-2024' },
          { text: "GaindéSat-1A devait se connecter aux stations de mesure à chaque passage et renvoyer les données au centre de contrôle de Diamniadio", src: 'ndarinfo-2024' },
          { text: "Une balise de collecte posée au lac de Guiers avec l’OLAC transmet à GaindéSat-1A", src: 'sensat-balise-2025' },
          { text: "La DGPRE modernise son réseau et pose des stations automatiques (nombre non publié)", src: 'dgpre-2026' }
        ],
        image: { layer: 'eau-crues', date: '2024-10-21', src: 'viirs-crues', caption: "Image VIIRS du 21/10/2024 : la vallée du fleuve en eau, de l’aval de Podor jusqu’à Matam." }
      },
      users: {
        title: "Usagers",
        story: "Trois organismes ont ce besoin, d’après leurs propres documents ou la presse. La DGPRE relève des stations dans tout le pays, souvent à la main. L’OMVS gère le réseau du fleuve et veut plus de stations automatiques. L’OLAC suit le lac de Guiers avec une balise déjà reliée à GaindéSat-1A. Qui prévient qui quand l’eau monte n’est écrit nulle part dans les sources ouvertes.",
        list: [
          { name: "DGPRE (Direction de la gestion et de la planification des ressources en eau)", need: "Relever ses stations de mesure sans s’y déplacer ; modernisation en cours.", src: 'ndarinfo-2024' },
          { name: "OMVS et services hydrologiques des États du bassin", need: "Recevoir plus souvent les mesures de 56 stations ; acquérir des stations à transmission automatique ; lutter contre le vandalisme et les difficultés d’accès.", src: 'omvs-2025' },
          { name: "OLAC (Office des lacs et cours d’eau)", need: "Suivre le lac de Guiers ; une balise de collecte y transmet déjà à GaindéSat-1A.", src: 'sensat-balise-2025' }
        ],
        unsourced: "Le circuit de l’alerte (qui prévient les communes de Bakel, Matam et Podor, et comment) n’est pas documenté dans les sources ouvertes."
      },
      requirements: {
        title: "Exigences",
        story: "La première exigence vient de l’OMVS : faire au moins aussi bien que trois envois par jour, donc moins de {{f1-target}} entre deux relevés reçus d’une même station, et viser {{f1-goal}}. Le reste découle du réseau ({{f-stations}}), de stations autonomes sur un petit panneau solaire, et d’un service qui doit durer plusieurs saisons des pluies.",
        dossier: [
          rowS('f1-target', "F-1 : attente maximale exigée entre deux relevés reçus", 6, 'h', 'omvs-2025', { note: "au moins aussi bien que trois envois par jour", minEl: 10 }),
          rowH('f1-goal', "F-1 : objectif", 3, 'h', "objectif de conception", { minEl: 10 }),
          rowH('rule', "Règle de marge d’énergie de l’Atelier (production / consommation)", 1.2, '', "règle de conception de l’Atelier")
        ],
        list: [
          { id: 'F-1', text: "Attente maximale entre deux relevés reçus d’une même station, en crue", target: 6, goal: 3, unit: 'h', op: '<=',
            what: "attente maximale entre deux contacts du satellite avec la station la plus défavorisée (Bakel), élévation minimale de 10°", why: "Faire au moins aussi bien que les trois transmissions par jour de l’OMVS (8 h, 12 h, 18 h).",
            src: 'omvs-2025', check: 'maxGapH', scenario: 'n4-plans' },
          { id: 'F-2', text: "Nombre de stations servies", target: 56, unit: 'stations', op: '>=', why: "Réseau de l’OMVS.", src: 'omvs-2025', check: 'stations' },
          { id: 'F-3', text: "Volume produit par station", target: 24, unit: 'relevés de 32 octets par jour', op: '=', mark: 'H',
            why: "Hauteur, débit, tension de batterie, horodatage : un relevé par heure.", check: 'donnees' },
          { id: 'F-4', text: "Puissance d’émission d’une station au sol", target: 1, unit: 'W', op: '<=', mark: 'H',
            why: "Station autonome sur un petit panneau ; un terminal commercial de référence émet 250 mW, réglable jusqu’à 1 W.", src: 'eduscol-kineis', check: 'uplink' },
          { id: 'F-5', text: "Durée du service", target: 36, unit: 'mois', op: '>=', mark: 'H', why: "Couvrir au moins trois saisons des pluies.", check: 'vie' },
          { id: 'F-6', text: "Traçabilité des valeurs", target: 100, unit: '% des valeurs reliées à leur trame brute', op: '=', mark: 'H',
            why: "Pouvoir vérifier chaque hauteur d’eau publiée, et corriger une erreur de décodage après coup.", check: null },
          { id: 'F-7', text: "Bilan d’énergie à bord (production / consommation, par orbite)", target: 1.2, unit: '', op: '>=', why: "Règle de l’Atelier : 20 % de marge.", check: 'energie' }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Chaque satellite est un CubeSat 1U, comme GaindéSat-1A. Il écoute les stations en UHF, garde leurs messages et les redescend vers Dakar, Saint-Louis ou Matam. Au sol, la station hydrométrique reçoit un petit émetteur, du même genre que les terminaux des constellations commerciales de collecte. On s’en sert comme d’un point de comparaison, pas comme d’un fournisseur choisi.",
        size: '1U',
        subsystems: [
          { name: "Structure et panneaux sur les faces", note: "1U, masse maximale 2 kg.", src: 'cds' },
          { name: "Cellules solaires triple jonction (classe 30 %)", note: "Une cellule de 8 × 8 cm par face.", src: 'azur-cellule' },
          { name: "Ordinateur de bord et mémoire des messages", note: "Masse et consommation non publiées pour la plateforme de 1A : hypothèses." },
          { name: "Récepteur de collecte UHF (montée des stations)", note: "Doit suivre le décalage Doppler." },
          { name: "Émetteur UHF de descente, 401,8 MHz, FSK", note: "Héritage de 1A." },
          { name: "Antenne UHF déployable", note: "Un 2U donnerait plus de place pour la batterie et l’antenne." }
        ],
        payload: {
          type: 'relay',
          heritage: { name: "Collecte de données de GaindéSat-1A", specs: { bandMHz: '400-450', massKg: 1, size: '1U' }, src: 'gunter' },
          reference: { name: "Terminal de station du type Kinéis (comparaison)", specs: { txW: 0.25, txWmax: 1, rbUp: 300, msgBytes: 16, dailyBytes: 2000 }, src: 'eduscol-kineis',
                       note: "Constellation commerciale de 25 nanosatellites de 30 kg à 650 km, déployée de juin 2024 à mars 2025, avec 20 stations sol." }
        },
        dossier: [
          rowS('size', "Format", '1U', '', 'cds'),
          rowS('maxMass', "Masse maximale d’un 1U", 2, 'kg', 'cds'),
          rowS('mass1A', "Masse de GaindéSat-1A (référence)", 1, 'kg', 'gunter', { note: "environ" }),
          rowC('peakW', "Puissance solaire moyenne au soleil (1U, faces seules, attitude libre)", calc('GLMission.panelPeakW', ['1U', false]), 'W', 2, { method: "Théorème de Cauchy : surface éclairée moyenne = surface / 4" }),
          rowS('refTx', "Terminal de référence : puissance d’émission typique", 0.25, 'W', 'eduscol-kineis'),
          rowS('refRb', "Terminal de référence : débit montant", 300, 'bit/s', 'eduscol-kineis'),
          rowS('refMsg', "Terminal de référence : taille maximale d’un message", 16, 'octets', 'eduscol-kineis'),
          rowH('rxW', "Récepteur de collecte : consommation", 0.5, 'W', "hypothèse, à remplacer par une fiche technique"),
          rowH('platW', "Plateforme : consommation moyenne", 0.6, 'W', "hypothèse, comme le gabarit GaindéSat-1A de l’Atelier")
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Le Sénégal tient dans un seul cercle de visibilité : un satellite qui entend Bakel voit presque toujours Dakar en même temps. Le relais peut donc être immédiat. Mais une orbite héliosynchrone repasse toujours aux mêmes heures locales. Avec un satellite, Bakel attend jusqu’à {{gap1}} entre deux contacts. Quatre satellites dans le même plan n’y changent presque rien ({{gap4plane}}). Quatre plans d’heures locales différentes font tomber l’attente à {{gap4raan}}.",
        orbit: { hKm: 550, sso: true, incDeg: null, why: "Plus haut que la tranche où GaindéSat-1A a fini sa vie : une fois passé sous 500 km, il est rentré bien avant la durée de service demandée par l’exigence F-5, pendant le maximum solaire (ligne « Référence » du Dossier, calculée sur ses TLE). La variante B du gabarit de l’Atelier le vérifie : à 500 km, la durée de vie est en échec." },
        constellation: [
          { key: 'n1', label: "1 satellite", hKm: 550, incDeg: null, N: 1, mode: 'plane', targets: BAKEL, minEl: 10 },
          { key: 'n4-plane', label: "4 satellites dans le même plan", hKm: 550, incDeg: null, N: 4, mode: 'plane', targets: BAKEL, minEl: 10 },
          { key: 'n2-plans', label: "2 satellites sur 2 plans écartés de 90°", hKm: 550, incDeg: null, N: 2, mode: 'raan', dRaanDeg: 90, targets: BAKEL, minEl: 10 },
          { key: 'n4-plans', label: "4 satellites sur 4 plans écartés de 45°", hKm: 550, incDeg: null, N: 4, mode: 'raan', dRaanDeg: 45, targets: BAKEL, minEl: 10, retained: true },
          { key: 'n4-plans-river', label: "4 plans, cinq villes du fleuve (Saint-Louis à Kédougou)", hKm: 550, incDeg: null, N: 4, mode: 'raan', dRaanDeg: 45, targets: RIVER, minEl: 10 }
        ],
        stations: ['dakar', 'saintlouis', 'matam'],
        targets: RIVER,
        dossier: [
          rowC('period', "Période orbitale à 550 km", calc('GLPhysics.period', [550], null, [['div', 60]]), 'min', 2),
          rowC('inc', "Inclinaison héliosynchrone à 550 km", calc('GLMission.ssoInclination', [550]), '°', 2),
          rowC('foot10', "Rayon du cercle de visibilité au sol", calc('GLPhysics.footprintRadiusKm', [550, 10]), 'km', 0, { minEl: 10 }),
          rowC('dakarBakel', "Distance Dakar – Bakel", calc('GLPhysics.greatCircleKm', [14.69, -17.45, 14.90, -12.46]), 'km', 0),
          rowC('gap1', "Attente maximale à Bakel, 1 satellite", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('mean1', "Attente moyenne à Bakel, 1 satellite", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'meanGapH'), 'h', 1, { minEl: 10 }),
          rowC('gap4plane', "Attente maximale à Bakel, 4 satellites dans un plan", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.1'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('gap2raan', "Attente maximale à Bakel, 2 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.2'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('gap4raan', "Attente maximale à Bakel, 4 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.3'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('mean4raan', "Attente moyenne à Bakel, 4 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.3'], 'meanGapH'), 'h', 1, { minEl: 10 }),
          rowC('passes', "Contacts par jour avec Dakar, Saint-Louis ou Matam (1 satellite)", evalPick('link.passesPerDay'), 'par jour', 2, { minEl: 10 }),
          rowC('contactMin', "Minutes de contact par jour (1 satellite)", evalPick('link.minutesPerDay'), 'min', 1, { minEl: 10 }),
          rowC('life500', "Référence : jours entre le passage de 1A sous 500 km et sa rentrée", calc('GLMission.lifetimeAnchor', ['$GL_TLES', 500], 'days'), 'jours', 0)
        ],
        method: "Fusion des passages de N satellites au-dessus de la cible, avec régression des nœuds par J2 ; attente maximale et moyenne entre deux contacts. Limites : " + MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Énergie : un 1U produit {{prodWh}} par orbite pour {{consWh}} consommés, soit un rapport de {{ratio}}, au-dessus de la règle de {{rule}}. Liaison montante : à {{refTx}} et {{refRb}}, une station à 10° d’élévation arrive avec un Eb/N0 de {{ebn0}}. La liaison se ferme, avec peu de marge. Données : le réseau produit {{needKB}} par jour, et le satellite peut en descendre {{downKB}}. Le débit n’est pas la contrainte. La contrainte, c’est l’attente entre deux contacts.",
        power: { engine: 'GLMission.evaluate', note: "β = 0, attitude moyennée, émetteur au prorata des minutes de contact" },
        uplink: { engine: 'GLMission.uplinkBudget', inputs: FLEUVE_UPLINK, assumptions: ['tsysK', 'gtx', 'grx'], note: "Pertes de 3,5 dB : polarisation 3 dB et atmosphère 0,5 dB, comme les hypothèses de liaison du site." },
        data: { formula: "stations × relevés par jour × octets par relevé", inputs: { stations: 56, perDay: 24, bytes: 32 } },
        mass: { capKg: 2, srcCap: 'cds', items: [{ name: "Satellite complet (GaindéSat-1A, référence)", kg: 1, src: 'gunter' }], note: "Masses des sous-systèmes de la plateforme non publiées." },
        dossier: [
          rowC('prodWh', "Énergie produite par orbite", evalPick('energy.producedWh'), 'Wh', 2),
          rowC('consWh', "Énergie consommée par orbite", evalPick('energy.consumedWh'), 'Wh', 2),
          rowC('ratio', "Rapport production / consommation", evalPick('checks[id=energie].text.ratio'), '', 2, { method: "Exigence F-7 : au moins 1,2" }),
          rowC('shadowMin', "Durée de l’ombre par orbite (β = 0)", evalPick('shadowMin'), 'min', 1),
          rowC('slant10', "Distance station – satellite à 10° d’élévation", calc('GLPhysics.slantRange', [10, 550]), 'km', 0, { minEl: 10 }),
          rowC('fspl10', "Affaiblissement en espace libre à 401,8 MHz", calc('GLPhysics.fspl', [{ calc: calc('GLPhysics.slantRange', [10, 550]) }, 401.8]), 'dB', 1, { minEl: 10 }),
          rowH('tsys', "Température de bruit du récepteur de bord", 600, 'K', "hypothèse"),
          rowH('gains', "Gains d’antenne (station et satellite)", 0, 'dBi', "hypothèse : antennes omnidirectionnelles"),
          rowC('ebn0', "Eb/N0 de la liaison montante (250 mW, 300 bit/s)", calc('GLMission.uplinkBudget', [FLEUVE_UPLINK], 'ebn0'), 'dB', 1, { minEl: 10, method: "Seuil : 12 dB plus 3 dB de marge" }),
          rowC('ebn0-1W', "Eb/N0 de la liaison montante (1 W, 1 200 bit/s)", calc('GLMission.uplinkBudget', [FLEUVE_UPLINK_1W], 'ebn0'), 'dB', 1, { minEl: 10, note: "Quatre fois plus de puissance permet quatre fois plus de débit." }),
          rowC('doppler', "Décalage Doppler à 10° d’élévation, 401,8 MHz", calc('GLRadio.dopplerShift', [10, 550, -1, 401.8e6], null, [['div', 1000]]), 'kHz', 1, { minEl: 10 }),
          rowC('minElDown', "Élévation minimale de la descente (Yagi, site calme)", calc('GLMission.linkMinElevation', [550, { eirpW: 0.8, rb: 2400 }, 'yagi', 'quiet']), '°', 1),
          rowC('needKB', "Données produites par jour (56 × 24 × 32 octets)", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('downKB', "Données descendues par jour vers 3 stations", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('dataRatio', "Marge sur les données", evalPick('checks[id=donnees].text.ratio'), '×', 1),
          rowS('massCap', "Plafond de masse d’un 1U", 2, 'kg', 'cds'),
          rowS('massRef', "Masse de GaindéSat-1A", 1, 'kg', 'gunter')
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Hors crue, chaque station garde un relevé par heure et l’envoie au passage suivant. Quand l’eau dépasse le seuil de vigilance, la station passe en mode crue : elle émet à chaque passage, et le satellite retransmet tout de suite si Dakar est en vue. Au sol, chaque valeur est comparée aux seuils et à la station amont. Le délai d’alerte se décompose en cinq morceaux ; le satellite n’en contrôle que deux.",
        conops: [
          "Hors crue : un relevé par heure, gardé à la station et envoyé au passage suivant.",
          "Seuil de vigilance franchi à une station : passage en mode crue ; la station émet à chaque passage.",
          "Relais immédiat quand une station de réception (Dakar, Saint-Louis ou Matam) est en vue ; sinon, stockage à bord jusqu’au contact suivant.",
          "Au sol : contrôle qualité, comparaison aux seuils et à la station amont ; l’onde de crue qui descend le fleuve sert à prévenir les communes en aval.",
          "Les satellites sont pilotés depuis Diamniadio ; une mise à jour du logiciel de bord par saison."
        ],
        modes: [
          { mode: 'nominal', rule: "Un relevé par heure, envoyé au passage suivant." },
          { mode: 'crue', rule: "Seuil franchi : émission à chaque passage, relais immédiat." },
          { mode: 'survie', rule: "Batterie basse : réception seule, pas de descente." }
        ],
        products: [
          { name: "Séries de hauteur et de débit par station (heure par heure en crue)", format: 'CSV', users: ['DGPRE', 'OMVS'] },
          { name: "Carte de vigilance par tronçon du fleuve", format: 'PNG et GeoJSON', users: ['OMVS'] },
          { name: "Bulletin de crue", format: 'PDF et SMS', users: ['DGPRE'] },
          { name: "Archive ouverte des trames brutes et des valeurs décodées, avec un code qualité par valeur", format: 'CSV', users: [] }
        ],
        alertDelay: [
          { part: "attente du passage", controlledBy: "constellation", calc: calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.3'], 'maxGapH'), unit: 'h', what: "pire cas à Bakel, 4 plans, élévation minimale de 10°" },
          { part: "stockage à bord", controlledBy: "constellation", note: "nul quand une station de réception est en vue en même temps que la station hydrométrique ; sinon jusqu’au contact suivant" },
          { part: "réception et décodage", controlledBy: "segment sol", note: "quelques minutes (hypothèse)" },
          { part: "traitement et comparaison aux seuils", controlledBy: "segment sol", note: "automatique (hypothèse)" },
          { part: "diffusion aux communes", controlledBy: "personnes", note: "non documenté : c’est le maillon le plus incertain" }
        ],
        ground: { control: "Centre de contrôle de Diamniadio (existant)", controlSrc: 'ndarinfo-2024',
                  stations: "Stations de réception secondaires à Saint-Louis et Matam, qui peuvent être celles du réseau LYCÉES.",
                  chain: "Trames → contrôle qualité → séries temporelles → export, avec un code qualité par valeur." },
        player: { days: 3, mode: 'crue', note: "Le Lecteur rejoue trois jours simulés : contacts, relais et attente à Bakel." },
        dossier: [
          rowS('omvsTx', "Référence : envois par jour en crue (réseau actuel)", 3, 'par jour', 'omvs-2025'),
          rowC('gapAlert', "Attente du passage, pire cas (4 plans)", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.3'], 'maxGapH'), 'h', 1, { minEl: 10 })
        ]
      },
      impact: {
        title: "Impact",
        story: "Un relevé reçu en quelques heures, sans qu’un lecteur se déplace, permet aux services hydrologiques de voir la crue monter plus tôt. Moins de ménages et d’hectares touchés pour une crue de même hauteur : c’est l’impact espéré. Le satellite ne mesure que la première étape. L’alerte dépend des personnes qui la transmettent.",
        chain: [
          { output: "Relevé de hauteur d’eau reçu à terre en moins de 6 h, sans déplacement d’un lecteur",
            outcome: "Les services hydrologiques voient la crue monter plus tôt et préviennent l’aval",
            impact: "Moins de ménages et d’hectares touchés pour une crue de même hauteur",
            indicators: [
              { name: "Délai entre la mesure et sa réception", baseline: "au mieux trois envois par jour en crue", src: 'omvs-2025' },
              { name: "Part des 56 stations reçues chaque jour", baseline: "26 stations à transmission automatique", src: 'omvs-2025' },
              { name: "Ménages touchés pour une crue comparable", baseline: "774 ménages et près de 55 600 personnes en octobre 2024", src: 'crue-2024' },
              { name: "Hectares de cultures inondés pour une crue comparable", baseline: "1 002 ha en octobre 2024", src: 'crue-2024' }
            ] }
        ],
        note: IMPACT_NOTE,
        measured: false
      }
    },
    design: FLEUVE_DESIGN,
    reconstruction: null,
    player: { source: 'design', constellation: 'n4-plans' },
    unknowns: [
      "Positions et nombre exact des stations de la DGPRE.",
      "Accès aux données de la DGPRE et de l’OMVS, et format de leurs messages.",
      "Moyen de transmission des 26 stations automatiques de l’OMVS (GSM, satellite ou autre).",
      "Temps de propagation de l’onde de crue entre Bakel et Matam : à mesurer dans les archives.",
      "Coût de quatre satellites : la formation et le centre de contrôle sont déjà payés, mais le rapport exact n’est pas connu.",
      "Procédure de coordination des fréquences de la montée UHF avec l’ARTP et l’UIT.",
      "Prix d’une place de lancement pour un 1U chez un intégrateur."
    ],
    questions: [
      { id: 'q-fleuve-plans', text: "Quatre heures locales différentes : quatre lancements en covoiturage, ou une propulsion à bord ?",
        scenario: { template: 'fleuve', set: { 'variants.A.orbit.nSat': 4 }, watch: 'maxGapH' } },
      { id: 'q-fleuve-plan-unique', text: "Pourquoi ajouter des satellites dans le même plan ne supprime-t-il pas l’attente de la nuit ?",
        scenario: { template: 'fleuve', variant: 'C', watch: 'maxGapH' } },
      { id: 'q-fleuve-acheter', text: "Quatre CubeSats nationaux ou un abonnement à un service de collecte commercial : coût, souveraineté, délai ?",
        scenario: null },
      { id: 'q-fleuve-altitude', text: "À 500 km, combien de saisons des pluies le service tiendrait-il ?",
        scenario: { template: 'fleuve', variant: 'B', watch: 'vie' } }
    ],
    cost: [
      { item: "Mission GaindéSat-1A complète (référence)", value: 700e6, currency: 'XOF', includes: "formation et station sol comprises", src: 'fin-mission' },
      { item: "Lancement en orbite héliosynchrone, prix d’entrée affiché", value: 350000, currency: 'USD', includes: "jusqu’à 50 kg, puis 7 000 $ par kg ; un CubeSat passe en général par un intégrateur", src: 'spacex-rideshare' },
      { item: "Comparaison : levée de fonds d’une constellation commerciale de collecte (25 nanosatellites, stations sol, infrastructure)", value: 100e6, currency: 'EUR', includes: "constellation complète", src: 'eduscol-kineis' }
    ],
    risks: [
      { risk: "Vandalisme et accès difficile aux stations", effect: "Trous dans les séries", mitigation: "Boîtier robuste, alimentation solaire, alarme de batterie", src: 'omvs-2025', L: 4, C: 3 },
      { risk: "Fréquences de la montée UHF non coordonnées", effect: "Service interdit", mitigation: "Coordination avec l’ARTP et l’UIT dès le début (procédure à documenter)", L: 2, C: 5 },
      { risk: "Rentrée précoce, comme GaindéSat-1A pendant le maximum solaire", effect: "Service plus court", mitigation: "550 km au moins ; lancements échelonnés", src: 'fin-mission', L: 3, C: 4 },
      { risk: "Une seule station de réception", effect: "Point de panne unique", mitigation: "Stations du réseau LYCÉES à Saint-Louis et Matam", L: 3, C: 3 },
      { risk: "Chaîne d’alerte humaine absente", effect: "Aucun impact malgré la donnée", mitigation: "Construire le service avec la DGPRE et l’OMVS dès le début", L: 3, C: 5 },
      { risk: "Marge faible de la liaison montante", effect: "Messages perdus aux basses élévations", mitigation: "Antenne de station à gain, ou 1 W au lieu de 250 mW", L: 3, C: 2 }
    ],
    audiences: {
      eleve: [
        "Calcule 56 × 24 × 32 octets, puis compare avec ce qu’un satellite descend en un passage.",
        "Dans l’Atelier, ajoute des satellites dans le même plan : pourquoi l’attente de la nuit ne baisse-t-elle pas ?"
      ],
      etudiant: [
        "Refaire le bilan de liaison montante avec tes propres hypothèses de gain et de température de bruit.",
        "Écrire un détecteur de montée de crue sur des séries hydrologiques publiques.",
        "Trouver combien de plans il faut pour 3 h d’attente maximale."
      ],
      ingenieur: [
        "Comparer « 4 CubeSats nationaux » et « abonnement à un service de collecte commercial » sur le coût, la souveraineté et le délai.",
        "Chiffrer le coût de quatre heures locales différentes : lancements séparés ou propulsion.",
        "Spécifier le format de message commun avec la DGPRE, avec un code qualité par valeur."
      ]
    },
    visuals: visual('fleuve', "Vue d’artiste : un petit satellite cubique au-dessus d’un fleuve sahélien en crue, une station hydrométrique sur la berge."),
    studio: studio('fleuve', "FLEUVE",
      { problemId: 'fleuve', region: "Vallée du fleuve Sénégal", text: "Recevoir les relevés des stations hydrométriques plusieurs fois par jour en crue, sans déplacer de lecteur.",
        who: "DGPRE, OMVS, OLAC",
        baseline: [
          { metric: "Envois par jour en crue", value: 3, unit: 'par jour', src: 'omvs-2025' },
          { metric: "Stations du réseau", value: 56, unit: 'stations', src: 'omvs-2025' },
          { metric: "Personnes touchées par la crue d’octobre 2024", value: 55600, unit: 'personnes', src: 'crue-2024' }
        ] },
      [
        { id: 'F-1', text: "Attente maximale entre deux relevés reçus, en crue", metric: 'maxGapH', op: '<=', value: 6, goal: 3, unit: 'h', src: 'omvs-2025' },
        { id: 'F-5', text: "Durée du service", metric: 'lifeMonths', op: '>=', value: 36, unit: 'mois', mark: 'H' },
        { id: 'F-7', text: "Rapport d’énergie", metric: 'energyRatio', op: '>=', value: 1.2, unit: '' }
      ],
      {
        A: variant(FLEUVE_DESIGN, { label: "4 satellites, 4 plans héliosynchrones, 550 km (choix retenu)", nSat: 4,
          walker: { planes: 4, perPlane: 1, dRaanDeg: 45 }, up: { fMHz: 401.8, txW: 0.25, rb: 300, tsysK: 600, gtxDbi: 0, grxDbi: 0, lossDb: 3.5 },
          ops: [{ mode: 'nominal', rule: "un relevé par heure" }, { mode: 'crue', rule: "émission à chaque passage, relais immédiat" }] }),
        B: variant(assign(JSON.parse(JSON.stringify(FLEUVE_DESIGN)), { orbit: { hKm: 500, sso: true } }), { label: "Même constellation à 500 km, l’altitude de 1A", nSat: 4,
          walker: { planes: 4, perPlane: 1, dRaanDeg: 45 } }),
        C: variant(FLEUVE_DESIGN, { label: "4 satellites dans un seul plan", nSat: 4, walker: { planes: 1, perPlane: 4, dRaanDeg: 0 } }),
        D: variant(FLEUVE_DESIGN, { label: "1 satellite", nSat: 1 })
      },
      {
        'variants.A.orbit.hKm': { kind: 'H', note: "choix de durée de vie, calé sur la chute de 1A" },
        'variants.A.size': { kind: 'S', src: 'gunter' },
        'variants.A.comm.down.fMHz': { kind: 'S', src: 'gunter' },
        'variants.A.comm.up.txW': { kind: 'S', src: 'eduscol-kineis' },
        'variants.A.comm.up.rb': { kind: 'S', src: 'eduscol-kineis' },
        'variants.A.comm.up.tsysK': { kind: 'H' },
        'variants.A.payload.messagesPerDay': { kind: 'H', note: "56 stations × 24 relevés" },
        'variants.A.payload.bytesPerMsg': { kind: 'H' },
        'variants.A.payload.powerW': { kind: 'H' },
        'variants.A.platform.loads.0.w': { kind: 'H' }
      })
  };

  /* ================================================================== 2. GAAL */
  var GAAL_DESIGN = {
    name: "GAAL (démonstrateur AIS)", need: 'mer',
    goal: "Former une équipe et repérer les navires industriels au large ; la détresse passe par un service existant.",
    payload: { type: 'ais', messagesPerDay: 50000, bytesPerMsg: 32, powerW: 0.65, dutyPct: 100 },
    orbit: { hKm: 550, sso: true }, size: '3U', wings: false, platformW: 1.5, monthsWanted: 36,
    radio: { eirpW: 2, rb: 38400, txW: 6 },
    ground: { stations: ['dakar', 'saintlouis'], ant: 'yagi', env: 'quiet' }
  };
  var GAAL = {
    id: 'gaal', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'A',
    title: "Sécurité des pêcheurs de Saint-Louis",
    subtitle: "Balises de pirogues par un service existant, chaîne d’alerte construite au Sénégal, démonstrateur AIS 3U pour la formation",
    sector: 'peche',
    lead: "Même six CubeSats nationaux laissent des heures d’attente. Pour la détresse, on achète d’abord un service qui existe, et on construit ici la chaîne au sol.",
    rank: { order: 2, impact: 5, feasibility: 3, score: 15, nationalSatValue: 'en partie',
            why: "Classé avant TOOL (16) par choix éditorial : on ne fait pas passer une mission sans satellite avant une mission qui sauve des vies. Le satellite national devient un démonstrateur AIS ; la détresse passe par un service existant." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée ; la scène « Qui est entendu ? » (AIS) est prévue pour la V2." }],
    steps: {
      need: {
        title: "Besoin",
        story: "Dans la région de Saint-Louis, de 2018 à mars 2026, {{f-accidents}} en mer ont fait {{f-morts}} et {{f-disparus}}. Pour l’année 2017, les bilans publiés ne concordent pas : {{f-bilan-greenpeace}} ou {{f-bilan-dpsp}} morts et disparus selon la source. On l’écrit tel quel. Un disparu, c’est souvent une pirogue que personne n’a pu localiser.",
        facts: [
          { id: 'f-accidents', text: "Région de Saint-Louis, 2018 à mars 2026 : accidents en mer", value: 359, unit: "accidents", src: 'peche-stlouis' },
          { id: 'f-morts', text: "Région de Saint-Louis, 2018 à mars 2026 : pêcheurs morts", value: 218, unit: "morts", src: 'peche-stlouis' },
          { id: 'f-disparus', text: "Région de Saint-Louis, 2018 à mars 2026 : pêcheurs disparus", value: 79, unit: "disparus", src: 'peche-stlouis' },
          { id: 'f-accidents-2017', text: "Accidents en mer recensés par la DPSP en 2017", value: 92, unit: "accidents", src: 'ndarinfo-peche-2018' },
          { id: 'f-bilan-dpsp', text: "Morts ou disparus en 2017, d’après le chef de la DPSP", value: 181, unit: "personnes", src: 'ndarinfo-peche-2018' },
          { id: 'f-bilan-greenpeace', text: "Morts ou disparus en 2017, d’après Greenpeace citant la DPSP", value: 141, unit: "personnes", src: 'greenpeace-2019', note: "Les deux sources ne concordent pas ; les deux sont affichées." },
          { id: 'f-illegal', text: "Part du poisson pêché illégalement en Afrique de l’Ouest (Global Fishing Watch)", value: 40, unit: "%", src: 'gfw-2024' },
          { id: 'f-invisibles', text: "Navires de pêche industrielle absents des suivis publics, dans le monde (2017-2021)", value: 75, unit: "%", note: "environ", src: 'esa-s1-ia' }
        ]
      },
      users: {
        title: "Usagers",
        story: "La DPSP compte les accidents en mer. Les pêcheurs de Saint-Louis, par la voix de l’association Agire pour la plateforme PAPAS, dénoncent l’absence de réponse publique. Le gouvernement a publié la liste de ses navires de pêche autorisés avec l’appui de Global Fishing Watch : c’est la référence pour repérer les autres.",
        list: [
          { name: "DPSP (Direction de la protection et de la surveillance des pêches)", need: "Recenser les accidents en mer et contrôler les navires.", src: 'ndarinfo-peche-2018' },
          { name: "Pêcheurs artisans de la région de Saint-Louis, plateforme PAPAS et association Agire", need: "Réduire les disparitions en mer.", src: 'peche-stlouis' },
          { name: "Gouvernement du Sénégal (liste publique des navires de pêche)", need: "Savoir quels navires sont autorisés.", src: 'gfw-2024' }
        ],
        unsourced: "Le besoin du service de sauvetage en mer n’est pas documenté dans les sources ouvertes retenues ici."
      },
      requirements: {
        title: "Exigences",
        story: "Pour une alerte de détresse, le temps compte en minutes. Un service commercial de collecte annonce déjà une revisite de moins d’un quart d’heure. Pour la surveillance des navires, il faut entendre les grands navires dans un large cercle sous le satellite. Et aucune position de pirogue ne doit être diffusée hors détresse.",
        list: [
          { id: 'G-1', text: "Position d’une pirogue en détresse connue à terre", target: 1, goal: 0.25, unit: 'h', op: '<=', what: "délai entre l’émission de la balise et la réception à terre", why: "Un service commercial de collecte annonce moins de 15 min.", src: 'eduscol-kineis', check: 'maxGapH', scenario: 'n6-plans' },
          { id: 'G-2', text: "Puissance d’émission de la balise", target: 0.25, unit: 'W', op: '<=', why: "Terminal commercial de référence.", src: 'eduscol-kineis', check: null },
          { id: 'G-3', text: "Taille d’un message (position, identifiant, état)", target: 16, unit: 'octets', op: '<=', src: 'eduscol-kineis', check: null },
          { id: 'G-4', text: "Navires AIS de classe A détectés sous le satellite", target: 500, unit: 'km de rayon', op: '>=', mark: 'H', why: "Couvrir le plateau sénégalais en un passage ; calcul de portée prévu en V2.", check: null },
          { id: 'G-5', text: "Positions de pirogues diffusées hors détresse", target: 0, unit: '', op: '=', mark: 'H', why: "Éviter le détournement des positions (surveillance des départs).", check: null }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Deux charges utiles, deux décisions. Pour la détresse, une balise du commerce sur chaque pirogue, reçue par une constellation qui existe. Pour la surveillance des navires et la formation, un CubeSat 3U national avec un récepteur AIS de série, qui pèse {{aisMass}}.",
        size: '3U',
        payload: {
          type: 'ais',
          reference: { name: "Récepteur AIS SpaceQuest STS-300 (AAC Clyde Space)", specs: { fMHz: '156-162', receivers: 6, powerW: '0,4 à 0,65', massG: 180, sensitivityDbm: -95, dims: '95,9 × 90,2 × 20 mm' }, src: 'aac-sts300' },
          beacon: { name: "Balise de pirogue, terminal du type Kinéis", specs: { txW: 0.25, rbUp: 300, msgBytes: 16 }, src: 'eduscol-kineis' }
        },
        dossier: [
          rowS('aisMass', "Récepteur AIS : masse", 180, 'g', 'aac-sts300'),
          rowS('aisPow', "Récepteur AIS : consommation maximale", 0.65, 'W', 'aac-sts300'),
          rowS('aisSens', "Récepteur AIS : sensibilité (90 % de messages utiles)", -95, 'dBm', 'aac-sts300'),
          rowS('aisRx', "Récepteur AIS : récepteurs indépendants", 6, '', 'aac-sts300'),
          rowS('massCap3U', "Masse maximale d’un 3U", 6, 'kg', 'cds'),
          rowC('peak3U', "Puissance solaire moyenne au soleil (3U, faces seules)", calc('GLMission.panelPeakW', ['3U', false]), 'W', 2),
          rowH('platW', "Plateforme : consommation moyenne", 1.5, 'W', "hypothèse")
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Pour cinq points en mer, de Saint-Louis à Joal, un satellite héliosynchrone laisse jusqu’à {{gap1}} sans contact. Trois plans descendent à {{gap3}}, six plans à {{gap6}}. Une constellation commerciale de {{kineisN}} fait beaucoup mieux. Le verdict suit le calcul.",
        orbit: { hKm: 550, sso: true, incDeg: null },
        constellation: [
          { key: 'n1', label: "1 satellite", hKm: 550, incDeg: null, N: 1, mode: 'plane', targets: SEA, minEl: 10 },
          { key: 'n3-plans', label: "3 satellites, 3 plans écartés de 60°", hKm: 550, incDeg: null, N: 3, mode: 'raan', dRaanDeg: 60, targets: SEA, minEl: 10 },
          { key: 'n6-plans', label: "6 satellites, 6 plans écartés de 30°", hKm: 550, incDeg: null, N: 6, mode: 'raan', dRaanDeg: 30, targets: SEA, minEl: 10 }
        ],
        stations: ['dakar', 'saintlouis'], targets: SEA,
        dossier: [
          rowC('gap1', "Attente maximale en mer, 1 satellite", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('gap3', "Attente maximale en mer, 3 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.1'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('gap6', "Attente maximale en mer, 6 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.2'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowS('kineisN', "Constellation commerciale de référence", 25, 'satellites', 'eduscol-kineis')
        ],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Le démonstrateur 3U produit {{prodWh}} par orbite pour {{consWh}} consommés. Il reçoit beaucoup de messages AIS, mais avec une radio à {{rb}} et deux Yagi, la descente suit : {{downKB}} par jour pour {{needKB}} produits.",
        power: { engine: 'GLMission.evaluate' },
        data: { formula: "messages AIS par jour × octets", inputs: { messagesPerDay: 50000, bytes: 32 }, assumptions: ['messagesPerDay'] },
        mass: { capKg: 6, srcCap: 'cds', items: [{ name: "Récepteur AIS STS-300", kg: 0.18, src: 'aac-sts300' }] },
        dossier: [
          rowC('prodWh', "Énergie produite par orbite", evalPick('energy.producedWh'), 'Wh', 2),
          rowC('consWh', "Énergie consommée par orbite", evalPick('energy.consumedWh'), 'Wh', 2),
          rowC('ratio', "Rapport production / consommation", evalPick('checks[id=energie].text.ratio'), '', 2),
          rowH('aisMsg', "Messages AIS reçus par jour", 50000, 'messages', "hypothèse"),
          rowH('rb', "Débit de la descente UHF", 38400, 'bit/s', "hypothèse, débit le plus haut de l’Atelier"),
          rowC('needKB', "Données produites par jour", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('downKB', "Données descendues par jour (Dakar et Saint-Louis)", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('minElDown', "Élévation minimale de la descente (2 W de PIRE, 38,4 kbit/s, Yagi)", calc('GLMission.linkMinElevation', [550, { eirpW: 2, rb: 38400 }, 'yagi', 'quiet']), '°', 1)
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Une pirogue en détresse déclenche sa balise. Le message passe par la constellation commerciale et arrive au centre d’alerte, qui le transmet aux secours. Le démonstrateur national, lui, dresse chaque jour la carte des navires AIS au large et la compare à la liste publique des navires autorisés.",
        conops: [
          "Détresse : balise déclenchée → constellation commerciale → centre d’alerte au Sénégal → service de secours.",
          "Hors détresse : aucune position de pirogue n’est transmise ni gardée.",
          "Démonstrateur AIS : enregistrement continu au-dessus de la zone, descente à Dakar et Saint-Louis.",
          "Au sol : comparaison des navires entendus avec la liste publique des navires autorisés."
        ],
        products: [
          { name: "Alerte de détresse avec position", format: 'message au service de secours', users: [] },
          { name: "Carte quotidienne des navires AIS au large", format: 'GeoJSON', users: ['DPSP'] },
          { name: "Liste des navires entendus mais absents de la liste publique", format: 'CSV', users: ['DPSP'] }
        ],
        alertDelay: [
          { part: "attente d’un satellite en vue", controlledBy: "constellation", note: "fixée par le service choisi : moins de 15 min annoncées par le service de référence", src: 'eduscol-kineis' },
          { part: "relais vers une station sol du service", controlledBy: "fournisseur du service" },
          { part: "transmission au centre d’alerte", controlledBy: "segment sol national" },
          { part: "décision et départ des secours", controlledBy: "personnes", note: "non documenté" }
        ],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Une position reçue vite raccourcit les recherches. Moins de disparus, c’est l’impact espéré. Pour les navires, des inspections mieux ciblées. Rien de cela n’est mesuré aujourd’hui ; il faudrait connaître les causes des décès, que les registres publics ne détaillent pas.",
        chain: [
          { output: "Position de détresse reçue rapidement", outcome: "Recherches plus courtes et mieux ciblées", impact: "Moins de pêcheurs disparus",
            indicators: [
              { name: "Pêcheurs disparus par an, région de Saint-Louis", baseline: "79 disparus de 2018 à mars 2026", src: 'peche-stlouis' },
              { name: "Délai entre l’alerte et l’arrivée des secours", baseline: "non publié" },
              { name: "Pirogues équipées d’une balise", baseline: "non sourcé" }
            ] },
          { output: "Navires AIS listés chaque jour", outcome: "Inspections ciblées", impact: "Moins de pêche illégale",
            indicators: [{ name: "Navires non autorisés repérés par mois", baseline: "aucune référence nationale publiée" }] }
        ],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: GAAL_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: [
      "Causes des décès en mer et part due à l’absence de localisation (registres de la DPSP non publiés).",
      "Conditions d’accès et prix d’un abonnement à un service de collecte commercial.",
      "Prix d’une balise de pirogue.",
      "Puissance réelle des émetteurs AIS de classe B à bord des pirogues : le calcul de portée est prévu en V2.",
      "Collisions de messages AIS quand beaucoup de navires sont en vue : non modélisées."
    ],
    questions: [
      { id: 'q-gaal-construire', text: "Construire ou acheter pour la détresse : que garde-t-on au Sénégal dans chaque cas ?", scenario: null },
      { id: 'q-gaal-plans', text: "Combien de plans faudrait-il pour descendre sous 1 h d’attente en mer ?", scenario: { template: 'gaal', set: { 'variants.A.orbit.nSat': 6 }, watch: 'maxGapH' } }
    ],
    cost: [
      { item: "Mission GaindéSat-1A complète (ordre de grandeur pour un petit satellite)", value: 700e6, currency: 'XOF', includes: "formation et station sol", src: 'fin-mission' }
    ],
    risks: [
      { risk: "Un bulletin ou une alerte erronés", effect: "Une sortie par mauvais temps, des vies en jeu", mitigation: "Valider le service avec les pêcheurs et les secours avant toute diffusion", L: 2, C: 5 },
      { risk: "Détournement des positions de pirogues", effect: "Surveillance des départs", mitigation: "Aucune position hors détresse (exigence G-5)", L: 3, C: 4 },
      { risk: "Balises non adoptées par les pêcheurs", effect: "Aucun effet", mitigation: "Concevoir la distribution avec les associations de pêcheurs", src: 'peche-stlouis', L: 3, C: 4 },
      { risk: "Réglementation de l’émission en mer", effect: "Retard", mitigation: "Instruction avec l’ARTP", L: 2, C: 3 }
    ],
    audiences: {
      eleve: ["Calcule l’affaiblissement d’un signal radio sur 1 000 km avec la formule de l’espace libre.", "Compare : combien de satellites pour moins d’une heure d’attente en mer ?"],
      etudiant: ["Modéliser les collisions de messages AIS dans une zone dense.", "Comparer 406 MHz, collecte commerciale et AIS sur des critères chiffrés."],
      ingenieur: ["Décider entre construire et acheter pour la détresse.", "Dimensionner un démonstrateur AIS national et dire ce qu’il apporte à la souveraineté."]
    },
    visuals: visual('gaal', "Vue d’artiste : une pirogue de pêche au large, une petite balise fixée au bordé, un satellite au loin."),
    studio: studio('gaal', "GAAL",
      { problemId: 'gaal', region: "Côte nord, Saint-Louis", text: "Localiser une pirogue en détresse et repérer les navires industriels au large.", who: "DPSP, pêcheurs de Saint-Louis",
        baseline: [{ metric: "Disparus, région de Saint-Louis, 2018 à mars 2026", value: 79, unit: 'disparus', src: 'peche-stlouis' }] },
      [{ id: 'G-1', text: "Attente maximale en mer", metric: 'maxGapH', op: '<=', value: 1, goal: 0.25, unit: 'h', src: 'eduscol-kineis' },
       { id: 'F-energie', text: "Rapport d’énergie", metric: 'energyRatio', op: '>=', value: 1.2, unit: '' }],
      { A: variant(GAAL_DESIGN, { label: "Démonstrateur AIS 3U, 550 km", nSat: 1 }),
        B: variant(GAAL_DESIGN, { label: "6 satellites, 6 plans", nSat: 6, walker: { planes: 6, perPlane: 1, dRaanDeg: 30 } }) },
      { 'variants.A.payload.powerW': { kind: 'S', src: 'aac-sts300' }, 'variants.A.payload.messagesPerDay': { kind: 'H' }, 'variants.A.platform.loads.0.w': { kind: 'H' } })
  };

  /* ================================================================== 3. TOOL */
  var TOOL_CAM = { type: 'camera', pixelUm: 5.5, focalMm: 150, px: 2048, bands: 2, bits: 12, imagesPerDay: 1, powerW: 4, dutyPct: 3, targetM: 71 };
  var TOOL_CAM_4K = { pixelUm: 5.5, focalMm: 150, px: 4096 };
  var TOOL_DESIGN = {
    name: "TOOL (contre-épreuve : un imageur national)", need: 'agriculture',
    goal: "Vérifier par le calcul qu’un imageur national ne battrait pas Sentinel-2 sur les champs du bassin arachidier.",
    payload: TOOL_CAM,
    orbit: { hKm: 550, sso: true }, size: '3U', wings: true, platformW: 2, monthsWanted: 36,
    radio: { eirpW: 2, rb: 38400, txW: 8 },
    ground: { stations: ['dakar', 'kaolack', 'tambacounda', 'saintlouis', 'ziguinchor', 'matam'], ant: 'yagi', env: 'quiet' }
  };
  var TOOL = {
    id: 'tool', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'B',
    title: "NDVI, pluie et assurance indicielle dans le bassin arachidier",
    subtitle: "Mission sans satellite : Sentinel-2, pluie satellitaire et vérité terrain par les lycées agricoles",
    sector: 'agriculture',
    lead: "Sentinel-2 fait déjà ce travail, gratuitement. La valeur est dans la vérité terrain.",
    rank: { order: 3, impact: 4, feasibility: 4, score: 16, nationalSatValue: 'non',
            why: "Un imageur national devrait être une constellation pour revoir un champ tous les deux jours ; Sentinel-2 le fait déjà à 10 m. La mission, c’est la chaîne de données et la vérité terrain." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée ; test « faut-il un satellite ? » rejoué par les moteurs." }],
    steps: {
      need: {
        title: "Besoin",
        story: "La CNAAS assure les agriculteurs contre la sécheresse avec un indice calculé par satellite : si la pluie estimée manque, l’assurance paie, sans expert dans le champ. En 2019, {{f-assures}} étaient assurés, dont {{f-indice}} par un indice. Le point faible connu de ces assurances, c’est l’écart entre ce que dit l’indice et ce que l’agriculteur a vraiment perdu.",
        facts: [
          { id: 'f-lancement', text: "Lancement de l’assurance indicielle de la CNAAS, avec l’arachide", value: 2012, unit: "année", src: 'giif-senegal' },
          { id: 'f-assures', text: "Agriculteurs assurés par la CNAAS en 2019", value: 269000, unit: "agriculteurs", src: 'giif-senegal' },
          { id: 'f-indice', text: "Part des assurés couverts par un indice", value: 81, unit: "%", src: 'giif-senegal' },
          { id: 'f-sinistres', text: "Rapport des sinistres aux primes, 2012-2019", value: 46, unit: "%", src: 'giif-senegal' },
          { id: 'f-carto', text: "Cartographie des cultures de 2020 par Sentinel-2 : plus de 75 % de bonnes réponses", value: 75, unit: "%", src: 'icrisat-2024' },
          { text: "Accord de 5 ans entre Digital Earth Africa et l’ANSD pour cartographier riz, arachide, mil et maïs (février 2026)", src: 'deafrica-ansd' }
        ]
      },
      users: {
        title: "Usagers",
        story: "La CNAAS calcule ses indices à partir de la pluie et de l’évapotranspiration estimées par satellite. L’ANSD cartographie les cultures avec Digital Earth Africa. Les lycées agricoles sont l’idée de SenSpaceLab : leur besoin n’est pas documenté.",
        list: [
          { name: "CNAAS (Compagnie nationale d’assurance agricole du Sénégal)", need: "Indices de pluie et d’évapotranspiration par satellite pour l’assurance indicielle.", src: 'giif-senegal' },
          { name: "ANSD, avec Digital Earth Africa", need: "Cartographier les cultures du pays.", src: 'deafrica-ansd' }
        ],
        unsourced: "Les lycées agricoles comme observateurs de terrain : idée de SenSpaceLab, non sourcée. La CNAAS utilise-t-elle le NDVI ? Les sources trouvées ne parlent que de pluie et d’évapotranspiration."
      },
      requirements: {
        title: "Exigences",
        story: "Un champ de {{field}} doit couvrir au moins trois pixels de côté, et il faut le revoir tous les deux jours en saison des pluies. Un imageur 3U fait {{gsd}} au sol : la résolution suffit. Mais sa fauchée de {{swath}} ne revoit le même champ que tous les {{revisit1}}. Il faudrait {{nSat2d}}, avec un capteur deux fois plus large, pour revenir tous les deux jours.",
        list: [
          { id: 'T-1', text: "Taille d’un pixel au sol", target: 23, unit: 'm', op: '<=', why: "Un champ de 0,5 ha (environ 71 m de côté) couvre au moins 3 pixels de côté.", check: 'gsdM' },
          { id: 'T-2', text: "Revisite d’un champ en saison des pluies", target: 2, unit: 'jours', op: '<=', what: "revisite moyenne géométrique, sans nuage, un satellite", why: "Suivre la levée et le stress hydrique.", check: 'revisitDays' },
          { id: 'T-3', text: "Données descendues", target: 1, unit: 'image par jour au moins', op: '>=', mark: 'H', check: 'donnees' }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Pas de satellite à construire. Images Sentinel-2 gratuites, masque de nuages, NDVI par parcelle témoin, comparaison avec les relevés des élèves, puis une courbe de saison par commune. Le seul « matériel », c’est un poste de calcul et des carnets de terrain.",
        size: null,
        payload: { type: 'none', reference: { name: "Sentinel-2 (Copernicus)", specs: { gsdM: 10, swathKm: 290, revisitDays: 5, sats: 2 }, src: 'sentinel2' } },
        chain: [
          "Images Sentinel-2 (compte Copernicus gratuit).",
          "Masque de nuages.",
          "NDVI par parcelle témoin : (PIR − R) / (PIR + R).",
          "Comparaison avec les relevés des élèves (stade de la culture, levée, photos géolocalisées).",
          "Courbe NDVI de la saison par commune.",
          "Note de lecture « indice et réalité » pour la classe et pour l’assureur."
        ],
        dossier: [
          rowS('s2gsd', "Sentinel-2 : résolution", 10, 'm', 'sentinel2'),
          rowS('s2swath', "Sentinel-2 : fauchée", 290, 'km', 'sentinel2'),
          rowS('s2rev', "Sentinel-2 : revisite avec deux satellites", 5, 'jours', 'sentinel2'),
          rowC('s2formula', "Contrôle de la formule : revisite d’un seul Sentinel-2 à 14° N", calc('GLMission.revisitDays', [786, 290, 14.15, 1]), 'jours', 1, { method: "Formule de revisite moyenne ; l’ESA annonce 10 jours à l’équateur pour un satellite." })
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Le calcul « faut-il un satellite ? » se fait sur un imageur 3U héliosynchrone à {{h}}. Un satellite optique ne voit le champ que de jour, une fois par passage montant ou descendant.",
        orbit: { hKm: 550, sso: true, incDeg: null },
        constellation: [],
        stations: [], targets: [KAOLACK],
        dossier: [
          rowH('h', "Altitude de l’imageur étudié", 550, 'km', "hypothèse, au-dessus de la courbe de chute de 1A"),
          rowC('gsd', "Pixel au sol de l’imageur 3U (5,5 µm, focale 150 mm, 550 km)", calc('GLPhysics.gsd', [550, 5.5, 150]), 'm', 1),
          rowC('swath', "Fauchée avec 2 048 pixels", calc('GLMission.cameraInfo', [TOOL_CAM, 550], 'swathKm'), 'km', 1),
          rowC('revisit1', "Revisite moyenne, 1 satellite, 2 048 pixels", calc('GLMission.revisitDays', [550, { calc: calc('GLMission.cameraInfo', [TOOL_CAM, 550], 'swathKm') }, 14.15, 1]), 'jours', 1),
          rowC('revisit4k', "Revisite moyenne, 1 satellite, 4 096 pixels", calc('GLMission.revisitDays', [550, { calc: calc('GLMission.cameraInfo', [TOOL_CAM_4K, 550], 'swathKm') }, 14.15, 1]), 'jours', 1),
          rowC('nSat2d', "Satellites nécessaires pour 2 jours (4 096 pixels)", calc('GLMission.revisitDays', [550, { calc: calc('GLMission.cameraInfo', [TOOL_CAM_4K, 550], 'swathKm') }, 14.15, 1], null, [['div', 2], ['ceil']]), 'satellites', 0)
        ],
        method: "Revisite moyenne T = 2π R cos(latitude) / (révolutions par jour × fauchée × k), k = 1 pour un capteur optique. Limites : " + MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Même si on le construisait, l’imageur buterait sur la radio. Une image de {{px}} de côté en deux bandes pèse {{imgMB}}, et une radio UHF à {{rb}} n’en descend que {{downMB}} par jour, même avec six stations.",
        power: { engine: 'GLMission.evaluate' },
        data: { formula: "pixels² × bandes × bits / 8", inputs: { px: 2048, bands: 2, bits: 12 } },
        dossier: [
          rowH('field', "Champ de référence", 0.5, 'ha', "hypothèse : petit champ du bassin arachidier"),
          rowH('px', "Pixels du détecteur, par côté", 2048, 'px', "hypothèse"),
          rowH('rb', "Débit de la descente UHF", 38400, 'bit/s', "hypothèse, débit le plus haut de l’Atelier"),
          rowC('imgMB', "Taille d’une image (2 048², 2 bandes, 12 bits)", calc('GLMission.payloadBytesPerDay', [TOOL_CAM], null, [['div', 1e6]]), 'Mo', 1),
          rowC('downMB', "Données descendues par jour (6 stations, UHF 38,4 kbit/s)", evalPick('downBytes', [['div', 1e6]]), 'Mo', 1, { minEl: 10 }),
          rowC('ratio', "Rapport d’énergie (3U avec ailes)", evalPick('checks[id=energie].text.ratio'), '', 2)
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Chaque semaine de la saison des pluies, la classe relève ses parcelles témoins : stade, levée, photo géolocalisée. Le même jour, elle télécharge la dernière image sans nuages et calcule le NDVI des mêmes parcelles. En fin de saison, elle compare la courbe à la récolte.",
        conops: [
          "Juin : choix des parcelles témoins avec les agriculteurs, position GPS de chaque coin.",
          "Juillet à octobre : relevé hebdomadaire au champ et NDVI de la dernière image claire.",
          "Fin de saison : rendement constaté, comparé à la courbe NDVI et à l’indice de pluie."
        ],
        products: [
          { name: "Courbe NDVI de saison par parcelle témoin", format: 'CSV', users: [] },
          { name: "Note « indice et réalité » par commune", format: 'PDF', users: [] }
        ],
        attribution: "Contains modified Copernicus Sentinel data",
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Des courbes vérifiées sur le terrain permettent de mieux régler l’indice. Moins d’agriculteurs sinistrés mais non indemnisés : c’est l’impact espéré. L’écart entre indice et perte réelle n’est chiffré dans aucune source ouverte trouvée.",
        chain: [
          { output: "Courbes NDVI vérifiées sur le terrain", outcome: "Indice mieux réglé", impact: "Moins d’agriculteurs sinistrés mais non indemnisés",
            indicators: [
              { name: "Parcelles témoins suivies par saison", baseline: "0" },
              { name: "Écart entre l’indice et la perte constatée sur les parcelles témoins", baseline: "non chiffré dans les sources ouvertes" },
              { name: "Part des assurés couverts par un indice", baseline: "81 % en 2019", src: 'giif-senegal' }
            ] }
        ],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: TOOL_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: [
      "La CNAAS utilise-t-elle le NDVI, ou seulement la pluie et l’évapotranspiration ?",
      "Les données de sinistres de la CNAAS sont-elles accessibles ?",
      "Écart entre l’indice et la perte réelle (risque de base) : non chiffré dans les sources ouvertes.",
      "Nuages de juillet et d’août : combien d’images claires par saison sur le bassin ?"
    ],
    questions: [
      { id: 'q-tool-constellation', text: "Combien de satellites battraient Sentinel-2 en saison des pluies, nuages compris ?", scenario: { template: 'tool', watch: 'revisitDays' } }
    ],
    cost: [{ item: "Images Sentinel-2", value: 0, currency: 'XOF', includes: "données gratuites, mention de la source obligatoire", src: 'sentinel2' }],
    risks: [
      { risk: "Nuages en juillet et en août", effect: "Trous dans la courbe", mitigation: "Compléter par le radar Sentinel-1", L: 4, C: 3 },
      { risk: "Confusion entre végétation naturelle et culture", effect: "NDVI faussé", mitigation: "Parcelles témoins délimitées au GPS", L: 3, C: 3 }
    ],
    audiences: {
      eleve: ["Calcule le NDVI à la main : (PIR − R) / (PIR + R).", "Compte combien de pixels de 10 m couvrent le champ du lycée."],
      etudiant: ["Comparer l’indice de pluie et le NDVI sur une saison.", "Estimer l’écart entre indice et perte sur les parcelles témoins."],
      ingenieur: ["Chiffrer la constellation qui battrait Sentinel-2 en saison des pluies, et conclure."]
    },
    visuals: visual('tool', "Vue d’artiste : des élèves relèvent une parcelle d’arachide, une tablette affiche une carte de végétation."),
    studio: studio('tool', "TOOL (contre-épreuve)",
      { problemId: 'tool', region: "Bassin arachidier", text: "Revoir un petit champ tous les deux jours en saison des pluies.", who: "CNAAS",
        baseline: [{ metric: "Assurés en indice", value: 81, unit: '%', src: 'giif-senegal' }] },
      [{ id: 'T-1', text: "Pixel au sol", metric: 'gsdM', op: '<=', value: 23, unit: 'm' },
       { id: 'T-2', text: "Revisite d’un champ", metric: 'revisitDays', op: '<=', value: 2, unit: 'jours' }],
      { A: variant(TOOL_DESIGN, { label: "Imageur 3U national (contre-épreuve)", nSat: 1 }) },
      { 'variants.A.payload.pixelUm': { kind: 'H' }, 'variants.A.payload.focalMm': { kind: 'H' } })
  };

  /* ================================================================== 4. LYCÉES */
  var LYCEES_STATIONS = ['dakar', 'thies', 'diourbel', 'fatick', 'kaolack', 'kaffrine', 'kolda', 'kedougou', 'louga', 'matam', 'saintlouis', 'sedhiou', 'tambacounda', 'ziguinchor'];
  var LYCEES_DESIGN = {
    name: "Réseau des lycées", need: 'education', goal: "Que chaque région écoute et décode elle-même les satellites.",
    payload: { type: 'beacon', messagesPerDay: 1000, bytesPerMsg: 158, powerW: 0.2, dutyPct: 100 },
    orbit: { hKm: 500, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 12,
    radio: { eirpW: 0.8, rb: 2400, txW: 2 },
    ground: { stations: LYCEES_STATIONS, ant: 'fixed', env: 'city' }
  };
  var LYCEES = {
    id: 'lycees', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'C',
    title: "14 stations sol dans les lycées régionaux",
    subtitle: "Un segment sol national ouvert, qui sert toutes les autres missions",
    sector: 'formation',
    lead: "Un satellite n’est utile que si quelqu’un l’écoute. Une antenne fixe sur le toit d’un lycée par capitale régionale suffit à entendre les CubeSats UHF.",
    rank: { order: 4, impact: 3, feasibility: 5, score: 15, nationalSatValue: 'sert toutes les autres',
            why: "Peu coûteux, faisable par des élèves, et c’est le segment sol de FLEUVE, GAAL, PIKINE et AIR." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée ; gabarit identique au préréglage « lycees » de l’Atelier." }],
    steps: {
      need: {
        title: "Besoin",
        story: "GaindéSat-1A devait renvoyer ses données vers le centre de contrôle de Diamniadio. Le réseau ouvert SatNOGS, où n’importe qui peut écouter un satellite, publie la fiche de son émetteur. Une station par région élargirait l’écoute et formerait des élèves. Mais il faut le dire nettement : un CubeSat ne connecte pas une école à internet.",
        facts: [
          { text: "GaindéSat-1A renvoyait ses données au centre de contrôle de Diamniadio", src: 'ndarinfo-2024' },
          { text: "Le réseau ouvert SatNOGS publie la fiche de l’émetteur de GaindéSat-1A (401,8 MHz, 2 400 bauds)", src: 'satnogs-tx-1a' },
          { id: 'f-ecoles', text: "Écoles et établissements à raccorder à l’internet haut débit", value: 6888, unit: "établissements", src: 'connectivite' },
          { id: 'f-ecoles-sat', text: "Dont raccordés par des solutions satellitaires", value: 2000, unit: "établissements", note: "plus de", src: 'connectivite' }
        ]
      },
      users: {
        title: "Usagers",
        story: "Aucune source ne dit que les lycées demandent une station sol. C’est une idée de SenSpaceLab, à construire avec les établissements. Les missions FLEUVE, GAAL, PIKINE et AIR en ont besoin comme stations de réception.",
        list: [],
        unsourced: "Besoin des lycées non sourcé : projet imaginé."
      },
      requirements: {
        title: "Exigences",
        story: "Chaque région reçoit elle-même les satellites, avec une antenne fixe sur un toit de ville. La liaison descendante doit se fermer assez bas sur l’horizon, et le réseau doit descendre plus que ce que le satellite produit.",
        list: [
          { id: 'L-1', text: "Stations, une par capitale régionale", target: 14, unit: 'stations', op: '=', check: 'stations' },
          { id: 'L-2', text: "Élévation minimale de la liaison descendante, antenne fixe en ville", target: 30, unit: '°', op: '<=', mark: 'H', check: 'liaison' },
          { id: 'L-3', text: "Données descendues / produites", target: 1, unit: '', op: '>=', check: 'donnees' },
          { id: 'L-4', text: "Coût d’une station (objectif)", target: 300, unit: 'EUR', op: '<=', mark: 'H', why: "Objectif d’un kit à monter par des élèves, pas un prix constaté.", check: null }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Une antenne UHF fixe, un récepteur radio logiciel, un petit ordinateur et le logiciel libre de SatNOGS. Les trames reçues partent dans une archive ouverte.",
        size: null,
        payload: { type: 'ground', reference: { name: "Station du réseau ouvert SatNOGS", src: 'satnogs-tx-1a' } },
        dossier: [
          rowC('minEl', "Élévation minimale de la descente (antenne fixe, ville)", calc('GLMission.linkMinElevation', [500, { eirpW: 0.8, rb: 2400 }, 'fixed', 'city']), '°', 1)
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Avec un satellite comme GaindéSat-1A, à {{h}}, l’ensemble des {{nst}} entend {{passes}}.",
        orbit: { hKm: 500, sso: true, incDeg: null },
        constellation: [], stations: LYCEES_STATIONS, targets: [],
        dossier: [
          rowH('h', "Altitude du satellite écouté (comme GaindéSat-1A)", 500, 'km', "hypothèse"),
          rowH('nst', "Stations de lycée", 14, 'stations', "une par capitale régionale"),
          rowC('passes', "Passages par jour entendus par au moins une station", evalPick('link.passesPerDay'), 'passages par jour', 2, { minEl: 10 }),
          rowC('minutes', "Minutes de contact par jour", evalPick('link.minutesPerDay'), 'min', 1, { minEl: 10 }),
          rowC('passMin', "Durée d’un passage zénithal", calc('GLRadio.passDuration', [500, 10], null, [['div', 60]]), 'min', 1, { minEl: 10 }),
          rowC('mbPass9k6', "Volume d’un passage zénithal à 9,6 kbit/s", calc('GLRadio.passDuration', [500, 10], null, [['mul', 1200], ['div', 1e6]]), 'Mo', 2, { minEl: 10 }),
          rowC('mbPass38k4', "Volume d’un passage zénithal à 38,4 kbit/s", calc('GLRadio.passDuration', [500, 10], null, [['mul', 4800], ['div', 1e6]]), 'Mo', 2, { minEl: 10 })
        ],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Le réseau peut descendre {{downKB}} par jour pour {{needKB}} produits. Un passage zénithal porte {{mbPass38k4}} au mieux : c’est une boîte aux lettres, pas un accès à internet.",
        power: { engine: 'GLMission.evaluate' },
        dossier: [
          rowC('downKB', "Données descendues par jour (14 stations)", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('needKB', "Données produites par jour", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('ratio', "Rapport d’énergie du satellite", evalPick('checks[id=energie].text.ratio'), '', 2),
          rowH('kit', "Kit de station (objectif)", 300, 'EUR', "objectif d’un projet de station à bas coût, pas un prix constaté")
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "La station écoute seule, à chaque passage prévu. Les élèves vérifient l’antenne, lisent les trames et les déposent dans l’archive ouverte. Pour FLEUVE, la station de Matam ou de Saint-Louis devient une station de réception de secours.",
        conops: [
          "Calcul automatique des passages à partir des éléments orbitaux publics.",
          "Enregistrement à chaque passage, décodage, dépôt dans l’archive ouverte.",
          "Contrôle hebdomadaire par la classe : antenne, câbles, journal de la station."
        ],
        products: [
          { name: "Archive ouverte des trames reçues, par station", format: 'CSV', users: [] },
          { name: "Carte des passages entendus", format: 'PNG', users: [] }
        ],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Des élèves qui reçoivent eux-mêmes un satellite, et un réseau national qui allonge les heures de contact des missions sénégalaises. C’est l’impact espéré.",
        chain: [
          { output: "Stations en ligne dans les lycées", outcome: "Passages écoutés depuis le Sénégal, élèves formés", impact: "Un segment sol national ouvert et une filière de techniciens",
            indicators: [
              { name: "Stations de lycée en ligne", baseline: "0" },
              { name: "Passages reçus par jour depuis le Sénégal", baseline: "non publié" },
              { name: "Trames déposées dans l’archive ouverte", baseline: "0" },
              { name: "Élèves formés par station", baseline: "0" }
            ] }
        ],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: LYCEES_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: ["Nombre de stations de réception en service au Sénégal : non publié.", "Accès aux toits et à l’électricité des lycées.", "Prix réel d’un kit monté au Sénégal."],
    questions: [{ id: 'q-lycees-yagi', text: "Que gagne une région qui remplace l’antenne fixe par une Yagi orientable ?", scenario: { template: 'lycees', set: { 'variants.A.ground.stations.0.ant': 'yagi' }, watch: 'liaison' } }],
    cost: [],
    risks: [
      { risk: "Station abandonnée après le départ de l’enseignant moteur", effect: "Trous dans la couverture", mitigation: "Deux enseignants référents par station, journal partagé", L: 4, C: 2 },
      { risk: "Parasites radio en ville", effect: "Élévation minimale plus haute", mitigation: "Filtre, antenne sur le point le plus haut", L: 3, C: 2 }
    ],
    audiences: {
      eleve: ["Monte l’antenne et décode une vraie trame de GaindéSat-1A.", "Calcule combien de mégaoctets passent pendant un passage."],
      etudiant: ["Maintenir la station et le décodeur ; publier les trames."],
      ingenieur: ["S’appuyer sur un réseau national de réception qui allonge les heures de contact."]
    },
    visuals: visual('lycees', "Vue d’artiste : une antenne de station sol sur le toit d’un lycée, des élèves autour d’un ordinateur."),
    studio: studio('lycees', "Réseau des lycées",
      { problemId: 'lycees', region: "14 régions", text: "Écouter les satellites depuis chaque région.", who: "", baseline: [] },
      [{ id: 'L-3', text: "Données descendues / produites", metric: 'dataRatio', op: '>=', value: 1, unit: '' }],
      { A: variant(LYCEES_DESIGN, { label: "14 stations à antenne fixe", nSat: 1 }) },
      { 'variants.A.payload.messagesPerDay': { kind: 'H' } })
  };

  /* ================================================================== 5. PIKINE */
  var PIKINE_DESIGN = {
    name: "PIKINE (relais des capteurs de niveau)", need: 'ville',
    goal: "Relayer les niveaux d’eau des bassins de rétention de la banlieue.",
    payload: { type: 'relay', messagesPerDay: 3840, bytesPerMsg: 24, powerW: 0.5, dutyPct: 100 },
    orbit: { hKm: 550, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 36,
    radio: { eirpW: 0.8, rb: 2400, txW: 2 },
    ground: { stations: ['dakar', 'thies'], ant: 'yagi', env: 'city' }
  };
  var PIKINE = {
    id: 'pikine', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'C',
    title: "Capteurs de niveau et cartes radar des inondations de la banlieue",
    subtitle: "Relais par NDOX-NET ; les cartes viennent de Sentinel-1",
    sector: 'ville',
    lead: "Un imageur optique est aveugle sous les nuages de la saison des pluies. Le radar Sentinel-1 voit l’eau à travers ; le satellite national ne fait que relayer les capteurs au sol.",
    rank: { order: 5, impact: 4, feasibility: 3, score: 12, nationalSatValue: 'relais',
            why: "Les cartes d’inondation viennent déjà de Sentinel-1 ; un petit satellite national n’apporte que le relais des capteurs, quand le réseau GSM tombe." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée." }],
    steps: {
      need: {
        title: "Besoin",
        story: "En 2009, les inondations ont touché {{f-pikine}} à Pikine et {{f-guediawaye}} à Guédiawaye ; {{f-concessions}} ont été inondées à Pikine. En 2012, la Charte internationale « Espace et catastrophes majeures » a été activée pour Dakar, Touba, Fatick et Kaolack, à la demande de la Protection civile.",
        facts: [
          { id: 'f-pikine', text: "Personnes touchées par les inondations de 2009 à Pikine", value: 360000, unit: "personnes", src: 'ansd-2009' },
          { id: 'f-guediawaye', text: "Personnes touchées à Guédiawaye", value: 22000, unit: "personnes", src: 'ansd-2009' },
          { id: 'f-concessions', text: "Concessions inondées à Pikine en 2009", value: 28053, unit: "concessions", src: 'ansd-2009' },
          { text: "Activation de la Charte « Espace et catastrophes majeures » pour les inondations au Sénégal, le 27/08/2012", src: 'charte-2012' }
        ]
      },
      users: {
        title: "Usagers",
        story: "La Protection civile a demandé l’activation de la Charte en 2012 : elle a besoin de cartes des zones inondées. Le besoin des communes de Pikine et de ceux qui exploitent les bassins de rétention est probable, mais aucune source ouverte ne le dit.",
        list: [{ name: "Protection civile du Sénégal", need: "Cartes des zones inondées pour orienter les secours (activation de la Charte en 2012).", src: 'charte-2012' }],
        unsourced: "Communes de Pikine et exploitants des bassins de rétention : besoin probable, non sourcé."
      },
      requirements: {
        title: "Exigences",
        story: "Connaître le niveau de chaque bassin plusieurs fois par jour pendant l’hivernage, même quand le réseau téléphonique est saturé ou coupé, et disposer d’une carte d’eau après chaque grosse pluie.",
        list: [
          { id: 'P-1', text: "Capteurs de niveau relayés", target: 40, unit: 'capteurs', op: '>=', mark: 'H', check: 'donnees' },
          { id: 'P-2', text: "Relevés par capteur et par jour", target: 96, unit: 'relevés de 24 octets', op: '=', mark: 'H', check: 'donnees' },
          { id: 'P-3', text: "Attente maximale entre deux relevés reçus par satellite", target: 6, unit: 'h', op: '<=', mark: 'H', what: "attente maximale entre deux contacts avec Pikine, élévation minimale de 10°, réseau NDOX-NET", check: 'maxGapH' }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Des capteurs de niveau dans les bassins et les points bas, qui envoient par le GSM quand il marche et par NDOX-NET sinon ; des cartes d’eau Sentinel-1 après chaque grosse pluie ; une comparaison entre les deux.",
        size: '1U',
        payload: { type: 'relay', shared: 'ndox-net', reference: { name: "Sentinel-1 (radar en bande C)", specs: { swathKm: 250, revisitDays: 6, sats: 2 }, src: 'sentiwiki-s1' } },
        dossier: [
          rowS('s1swath', "Sentinel-1 : fauchée du mode IW", 250, 'km', 'sentiwiki-s1'),
          rowS('s1rev', "Sentinel-1 : revisite avec deux satellites", 6, 'jours', 'sentiwiki-s1')
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Les capteurs partagent la constellation NDOX-NET : quatre satellites sur quatre plans. Pikine attend au plus {{gap4}} entre deux contacts.",
        orbit: { hKm: 550, sso: true, incDeg: null },
        constellation: [
          { key: 'ndox', label: "NDOX-NET : 4 satellites, 4 plans", hKm: 550, incDeg: null, N: 4, mode: 'raan', dRaanDeg: 45, targets: [{ id: 'pikine', name: "Pikine", lat: 14.75, lon: -17.39 }], minEl: 10 }
        ],
        stations: ['dakar', 'thies'], targets: [{ id: 'pikine', name: "Pikine", lat: 14.75, lon: -17.39 }],
        dossier: [rowC('gap4', "Attente maximale à Pikine, 4 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), 'h', 1, { minEl: 10 })],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Quarante capteurs produisent {{needKB}} par jour ; un seul satellite en descend {{downKB}} vers Dakar et Thiès. Le relais tient.",
        power: { engine: 'GLMission.evaluate' },
        data: { formula: "capteurs × relevés × octets", inputs: { sensors: 40, perDay: 96, bytes: 24 } },
        dossier: [
          rowC('needKB', "Données produites par jour", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('downKB', "Données descendues par jour (1 satellite)", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('ratio', "Rapport d’énergie", evalPick('checks[id=energie].text.ratio'), '', 2)
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Pendant l’hivernage, les capteurs relèvent le niveau toutes les quinze minutes. Après une grosse pluie, la carte d’eau Sentinel-1 la plus proche est comparée aux niveaux mesurés.",
        conops: ["Relevé toutes les 15 minutes, envoi GSM ou NDOX-NET.", "Seuil de débordement franchi : message prioritaire.", "Carte Sentinel-1 après chaque grosse pluie, recoupée avec les capteurs."],
        products: [
          { name: "Niveaux d’eau par bassin", format: 'CSV', users: [] },
          { name: "Carte des zones en eau (Sentinel-1)", format: 'GeoTIFF', users: ['Protection civile'] }
        ],
        alertDelay: [
          { part: "attente du passage (si le GSM est coupé)", controlledBy: "constellation", calc: calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), unit: 'h', what: "pire cas à Pikine, 4 plans, élévation minimale de 10°" },
          { part: "réception et traitement", controlledBy: "segment sol" },
          { part: "décision de pompage ou d’évacuation", controlledBy: "personnes", note: "circuit non documenté" }
        ],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Le niveau d’eau connu quartier par quartier permet de cibler le pompage et l’évacuation. Moins de concessions inondées, et moins longtemps : c’est l’impact espéré.",
        chain: [
          { output: "Niveau d’eau connu par bassin", outcome: "Pompage et évacuation ciblés", impact: "Moins de concessions inondées, et moins longtemps",
            indicators: [
              { name: "Concessions inondées", baseline: "28 053 à Pikine en 2009", src: 'ansd-2009' },
              { name: "Jours où un bassin déborde", baseline: "non publié" },
              { name: "Délai entre la pluie et la carte", baseline: "non publié" }
            ] }
        ],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: PIKINE_DESIGN, reconstruction: null, player: { source: 'design', architecture: 'ndox-net' },
    unknowns: ["Qui exploite les bassins de rétention aujourd’hui, et avec quels seuils.", "Couverture GSM pendant les fortes pluies.", "Coût et robustesse d’un capteur de niveau en milieu urbain."],
    questions: [{ id: 'q-pikine-gsm', text: "Le satellite sert-il encore si le GSM tient pendant les pluies ?", scenario: null }],
    cost: [],
    risks: [
      { risk: "Vol et vandalisme des capteurs", effect: "Trous dans les séries", mitigation: "Capteurs scellés, posés avec les comités de quartier", L: 4, C: 3 },
      { risk: "Données sans circuit de décision", effect: "Aucun impact", mitigation: "Construire le service avec la Protection civile", L: 3, C: 5 }
    ],
    audiences: {
      eleve: ["Pourquoi l’eau calme est-elle sombre sur une image radar ?"],
      etudiant: ["Seuiller une image Sentinel-1 pour extraire l’eau libre."],
      ingenieur: ["Fusionner capteurs au sol et radar pour une carte de crue urbaine."]
    },
    visuals: visual('pikine', "Vue d’artiste : un capteur de niveau sur un poteau au bord d’un bassin de rétention, dans une banlieue."),
    studio: studio('pikine', "PIKINE",
      { problemId: 'pikine', region: "Pikine et Guédiawaye", text: "Relayer les niveaux d’eau des bassins pendant l’hivernage.", who: "Protection civile",
        baseline: [{ metric: "Concessions inondées à Pikine en 2009", value: 28053, unit: 'concessions', src: 'ansd-2009' }] },
      [{ id: 'P-3', text: "Attente maximale", metric: 'maxGapH', op: '<=', value: 6, unit: 'h', mark: 'H' }],
      { A: variant(PIKINE_DESIGN, { label: "Un satellite de NDOX-NET", nSat: 4, walker: { planes: 4, perPlane: 1, dRaanDeg: 45 } }) },
      { 'variants.A.payload.messagesPerDay': { kind: 'H', note: "40 capteurs × 96 relevés" } })
  };

  /* ================================================================== 6. FEUX */
  var FEUX_CAM = { type: 'camera', pixelUm: 17, focalMm: 51, px: 640, bands: 1, bits: 14, imagesPerDay: 8, powerW: 10, dutyPct: 8, targetM: 550 };
  var FEUX_DESIGN = {
    name: "FEUX (contre-épreuve : un imageur thermique national)", need: 'climat',
    goal: "Vérifier par le calcul combien d’imageurs thermiques il faudrait pour voir un feu toutes les 6 heures.",
    payload: FEUX_CAM,
    orbit: { hKm: 550, sso: true }, size: '6U', wings: true, platformW: 4, monthsWanted: 36,
    radio: { eirpW: 2, rb: 38400, txW: 8 },
    ground: { stations: ['dakar', 'tambacounda', 'kedougou'], ant: 'yagi', env: 'quiet' }
  };
  var FEUX = {
    id: 'feux', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'B',
    title: "Alerte aux villages à partir des feux détectés par satellite",
    subtitle: "Mission sans satellite : points chauds VIIRS et MODIS, villages et couloirs de transhumance, message en langues nationales",
    sector: 'climat',
    lead: "Pour voir un feu à Tambacounda toutes les six heures, il faudrait des dizaines d’imageurs thermiques. Les satellites qui le font déjà sont gratuits ; on construit l’alerte.",
    rank: { order: 6, impact: 3, feasibility: 4, score: 12, nationalSatValue: 'non',
            why: "Le calcul par plans donne des dizaines de satellites pour 6 h de revisite ; VIIRS et MODIS font déjà la détection, et le CSE les utilise." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée ; test « faut-il un satellite ? » rejoué par les moteurs." }],
    steps: {
      need: {
        title: "Besoin",
        story: "Pendant la saison 2017-2018, {{f-brule}} ont brûlé au Sénégal, dont {{f-tamba}} dans la région de Tambacounda. Les feux vont d’octobre à mai. Un feu tardif réduit en cendres en quelques heures les pâturages dont dépendent les éleveurs.",
        facts: [
          { id: 'f-brule', text: "Surface brûlée, saison 2017-2018", value: 535546, unit: "ha", src: 'cse-feux' },
          { id: 'f-tamba', text: "Part de la région de Tambacounda", value: 46, unit: "%", src: 'cse-feux' },
          { text: "MODIS, sur Terra et Aqua : 1 km de résolution, deux passages par jour et par satellite ; suivi des feux par le CSE depuis 1990", src: 'cse-feux' }
        ]
      },
      users: {
        title: "Usagers",
        story: "Le Centre de suivi écologique publie chaque saison le bilan des feux à partir des satellites. Les villages et les éleveurs transhumants sont ceux que l’alerte doit atteindre ; leur demande d’alerte n’est pas documentée.",
        list: [{ name: "CSE (Centre de suivi écologique)", need: "Suivi des feux de brousse par satellite, bilan de chaque saison.", src: 'cse-feux' }],
        unsourced: "Direction des Eaux et Forêts et villages : besoin d’alerte non documenté dans les sources retenues."
      },
      requirements: {
        title: "Exigences",
        story: "Prévenir les villages dans l’heure qui suit la détection, et revoir la zone toutes les six heures. Un imageur thermique 6U de référence voit {{gsd}} au sol sur une fauchée de {{swath}}. Seul, il ne revoit Tambacounda que tous les {{revisit1}}. Il en faudrait {{nSat6h}} pour six heures.",
        list: [
          { id: 'X-1', text: "Revisite de la zone", target: 6, unit: 'h', op: '<=', what: "revisite moyenne géométrique à Tambacounda, sans nuage, capteur thermique jour et nuit", mark: 'H', check: 'revisitDays' },
          { id: 'X-2', text: "Délai entre la détection et le message au village", target: 1, unit: 'h', op: '<=', what: "délai entre la publication du point chaud et l’envoi du message", mark: 'H', check: null }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Pas de satellite à construire : une chaîne logicielle qui lit chaque jour les points chauds publiés, les recoupe avec les villages et les couloirs de transhumance, et envoie un message court en langues nationales aux relais villageois.",
        size: null,
        payload: { type: 'none', reference: { name: "Imageur thermique CIRiS (6U, comparaison)", specs: { px: '640 × 480', gsdM500: 166, fovDeg: '12,2 × 9,2' }, src: 'eoportal-ciris' } },
        chain: ["Points chauds du jour (GIBS sans compte).", "Recoupement avec les villages et les couloirs de transhumance.", "Filtre des fausses alertes (sites industriels).", "Message en langues nationales aux relais villageois."],
        dossier: [
          rowS('cirisPx', "CIRiS : pixels du détecteur (largeur)", 640, 'px', 'eoportal-ciris'),
          rowS('cirisGsd', "CIRiS : pixel au sol publié à 500 km", 166, 'm', 'eoportal-ciris'),
          rowH('pitch', "Pas du détecteur", 17, 'µm', "hypothèse courante pour un microbolomètre 640 × 480 ; avec la focale ci-dessous, elle redonne les 166 m publiés"),
          rowH('focal', "Focale", 51, 'mm', "déduite du champ publié de 12,2° et du pas supposé")
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Un capteur thermique voit de jour comme de nuit : chaque passage compte, montant et descendant.",
        orbit: { hKm: 500, sso: true, incDeg: null },
        constellation: [], stations: [], targets: [TAMBA],
        dossier: [
          rowC('gsd', "Pixel au sol à 500 km (17 µm, 51 mm)", calc('GLPhysics.gsd', [500, 17, 51]), 'm', 0),
          rowC('swath', "Fauchée (640 pixels)", calc('GLMission.cameraInfo', [FEUX_CAM, 500], 'swathKm'), 'km', 0),
          rowC('revisit1', "Revisite moyenne à Tambacounda, 1 satellite", calc('GLMission.revisitDays', [500, { calc: calc('GLMission.cameraInfo', [FEUX_CAM, 500], 'swathKm') }, 13.77, 2]), 'jours', 1),
          rowC('nSat6h', "Satellites nécessaires pour 6 h", calc('GLMission.revisitDays', [500, { calc: calc('GLMission.cameraInfo', [FEUX_CAM, 500], 'swathKm') }, 13.77, 2], null, [['mul', 4], ['ceil']]), 'satellites', 0)
        ],
        method: "Revisite moyenne avec k = 2 (capteur thermique, jour et nuit). Limites : " + MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Les budgets d’un imageur thermique ne servent ici qu’à la contre-épreuve de l’Atelier : énergie {{ratio}}, et une radio UHF qui ne descend que {{downMB}} par jour.",
        power: { engine: 'GLMission.evaluate' },
        dossier: [
          rowC('ratio', "Rapport d’énergie (6U avec ailes)", evalPick('checks[id=energie].text.ratio'), '', 2),
          rowC('downMB', "Données descendues par jour", evalPick('downBytes', [['div', 1e6]]), 'Mo', 1, { minEl: 10 })
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Chaque jour de la saison des feux, la chaîne lit les nouveaux points chauds et prévient les villages proches. Un passage de l’après-midi ne voit pas un feu qui démarre juste après : la limite s’affiche avec chaque alerte.",
        conops: ["Lecture des points chauds dès leur publication.", "Recoupement avec les villages à moins de quelques kilomètres (seuil à fixer avec les usagers).", "Message court en langues nationales aux relais villageois."],
        products: [{ name: "Alerte feu par village", format: 'SMS ou message vocal', users: [] }, { name: "Bilan de saison par commune", format: 'CSV', users: ['CSE'] }],
        alertDelay: [
          { part: "attente du passage d’un satellite", controlledBy: "satellites existants", note: "heures de passage fixées par les orbites de VIIRS et MODIS" },
          { part: "publication du point chaud", controlledBy: "fournisseur des données" },
          { part: "recoupement et envoi du message", controlledBy: "chaîne SenSpaceLab", note: "objectif : moins d’une heure (hypothèse)" },
          { part: "lutte au village", controlledBy: "personnes", note: "non documenté" }
        ],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Une alerte dans l’heure qui suit le passage permet une lutte précoce. Moins de feux tardifs, ceux qui détruisent les pâturages de fin de saison : c’est l’impact espéré.",
        chain: [
          { output: "Alerte dans l’heure qui suit la détection", outcome: "Lutte précoce", impact: "Moins de surface brûlée et moins de feux tardifs",
            indicators: [
              { name: "Surface brûlée par saison", baseline: "535 546 ha en 2017-2018", src: 'cse-feux' },
              { name: "Part des feux tardifs", baseline: "publiée dans les bilans du CSE" },
              { name: "Délai entre la détection et l’alerte", baseline: "aucune alerte aux villages aujourd’hui (non documenté)" }
            ] }
        ],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: FEUX_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: ["Heure de passage exacte des satellites qui portent VIIRS : à vérifier.", "Part des points chauds dus à des sites industriels.", "Fauchée de la mission FOREST-2 : non publiée sur la page ouverte."],
    questions: [{ id: 'q-feux-fauchee', text: "Avec une fauchée de 400 km, combien de satellites faudrait-il pour 6 h ?", scenario: { template: 'feux', watch: 'revisitDays' } }],
    cost: [],
    risks: [
      { risk: "Fausses alertes répétées", effect: "Les villages n’écoutent plus", mitigation: "Filtre des sites fixes, validation par les relais", L: 3, C: 4 },
      { risk: "Feu démarré après le passage", effect: "Alerte tardive", mitigation: "Afficher l’heure du dernier passage avec chaque alerte", L: 4, C: 2 }
    ],
    audiences: {
      eleve: ["Loi de Wien : pourquoi un feu se voit-il dans l’infrarouge ?"],
      etudiant: ["Écrire un filtre des fausses alertes sur une saison de points chauds."],
      ingenieur: ["Refaire le calcul du nombre de satellites avec une fauchée de 400 km."]
    },
    visuals: visual('feux', "Vue d’artiste : une savane sahélienne en fin de saison sèche, une fumée au loin, un téléphone affiche une alerte."),
    studio: studio('feux', "FEUX (contre-épreuve)",
      { problemId: 'feux', region: "Tambacounda, Kédougou, Kolda", text: "Revoir la zone toutes les 6 heures.", who: "CSE",
        baseline: [{ metric: "Surface brûlée 2017-2018", value: 535546, unit: 'ha', src: 'cse-feux' }] },
      [{ id: 'X-1', text: "Revisite", metric: 'revisitH', op: '<=', value: 6, unit: 'h', mark: 'H' }],
      { A: variant(FEUX_DESIGN, { label: "Imageur thermique 6U (contre-épreuve)", nSat: 1 }) },
      { 'variants.A.payload.pixelUm': { kind: 'H' }, 'variants.A.payload.focalMm': { kind: 'H' }, 'variants.A.payload.px': { kind: 'S', src: 'eoportal-ciris' } })
  };

  /* ================================================================== 7. AIR */
  var AIR_DESIGN = {
    name: "AIR (relais des capteurs de poussière)", need: 'sante',
    goal: "Relayer les mesures de particules de 30 lycées.",
    payload: { type: 'relay', messagesPerDay: 1440, bytesPerMsg: 24, powerW: 0.5, dutyPct: 100 },
    orbit: { hKm: 550, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 36,
    radio: { eirpW: 0.8, rb: 2400, txW: 2 },
    ground: { stations: ['dakar'], ant: 'yagi', env: 'city' }
  };
  var AIR = {
    id: 'air', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'C',
    title: "Brume sèche et santé : capteurs de poussière dans les lycées",
    subtitle: "Relais par NDOX-NET, étalonnage contre les stations de référence",
    sector: 'sante',
    lead: "Le satellite ne mesure pas la poussière ici : il relaie des capteurs posés dans les lycées. La vraie difficulté, c’est la justesse des capteurs bon marché.",
    rank: { order: 7, impact: 3, feasibility: 3, score: 9, nationalSatValue: 'relais',
            why: "Le relais est simple ; la valeur dépend de l’étalonnage des capteurs, qui n’est pas documenté par forte poussière." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée." }],
    steps: {
      need: {
        title: "Besoin",
        story: "Une étude de 2019 a trouvé des niveaux de poussière dangereux à Dakar, liés aux tempêtes venues du Sahara, surtout en saison sèche. Elle recommande des prévisions de qualité de l’air et des alertes au public.",
        facts: [{ text: "Niveaux dangereux de particules à Dakar, liés à la poussière saharienne ; alertes recommandées", src: 'poussiere' }]
      },
      users: {
        title: "Usagers",
        story: "Le Centre de gestion de la qualité de l’air a participé à l’étude qui recommande des alertes. Les lycées sont l’idée de SenSpaceLab.",
        list: [{ name: "Centre de gestion de la qualité de l’air", need: "Prévisions et alertes de qualité de l’air (recommandation de l’étude de 2019).", src: 'poussiere' }],
        unsourced: "Besoin des lycées non sourcé : projet imaginé."
      },
      requirements: {
        title: "Exigences",
        story: "Trente lycées, une mesure toutes les demi-heures, et des capteurs étalonnés contre les stations de référence de Dakar.",
        list: [
          { id: 'A-1', text: "Lycées équipés", target: 30, unit: 'lycées', op: '>=', mark: 'H', check: 'donnees' },
          { id: 'A-2', text: "Mesures par lycée et par jour", target: 48, unit: 'mesures de 24 octets', op: '=', mark: 'H', check: 'donnees' },
          { id: 'A-3', text: "Écart moyen avec une station de référence voisine", target: null, unit: '', op: '<=', mark: 'H', why: "Seuil à fixer avec le Centre de gestion de la qualité de l’air.", check: null }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Un capteur optique de particules, un petit émetteur UHF et un panneau solaire par lycée, relayés par NDOX-NET.",
        size: '1U', payload: { type: 'relay', shared: 'ndox-net' }, dossier: []
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Les capteurs partagent les quatre satellites de NDOX-NET. Une seule station à Dakar suffit pour descendre les données.",
        orbit: { hKm: 550, sso: true, incDeg: null }, constellation: [], stations: ['dakar'], targets: [],
        dossier: [rowC('passes', "Contacts par jour avec Dakar (1 satellite)", evalPick('link.passesPerDay'), 'par jour', 2, { minEl: 10 })],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Trente lycées produisent {{needKB}} par jour ; un seul satellite en descend {{downKB}} vers Dakar.",
        power: { engine: 'GLMission.evaluate' },
        data: { formula: "lycées × mesures × octets", inputs: { schools: 30, perDay: 48, bytes: 24 } },
        dossier: [
          rowC('needKB', "Données produites par jour", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('downKB', "Données descendues par jour (Dakar)", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('ratio', "Rapport d’énergie", evalPick('checks[id=energie].text.ratio'), '', 2)
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Les mesures arrivent plusieurs fois par jour. Quand plusieurs lycées dépassent le seuil en même temps, un avis est publié pour les écoles.",
        conops: ["Mesure toutes les 30 minutes.", "Relais par NDOX-NET.", "Comparaison mensuelle avec les stations de référence."],
        products: [{ name: "Carte quotidienne des particules par lycée", format: 'PNG et CSV', users: [] }],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Des alertes publiées à l’avance permettent de protéger les plus fragiles. C’est l’impact espéré.",
        chain: [{ output: "Mesures de particules dans 30 lycées", outcome: "Alertes publiées à l’avance", impact: "Moins d’exposition des personnes fragiles",
          indicators: [{ name: "Jours d’alerte publiés à l’avance", baseline: "non publié" }, { name: "Corrélation entre capteurs et stations de référence", baseline: "à mesurer" }] }],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: AIR_DESIGN, reconstruction: null, player: { source: 'design', architecture: 'ndox-net' },
    unknowns: ["Justesse des capteurs bon marché par forte poussière : non documentée, à étalonner.", "Accès aux données des stations de référence."],
    questions: [{ id: 'q-air-etalon', text: "Comment étalonner un capteur bon marché pendant une tempête de poussière ?", scenario: null }],
    cost: [],
    risks: [{ risk: "Capteurs faux par forte poussière", effect: "Alertes erronées", mitigation: "Étalonnage contre les stations de référence", L: 4, C: 4 }],
    audiences: {
      eleve: ["Que veut dire PM2,5 ? Compare la taille d’une particule à celle d’un cheveu."],
      etudiant: ["Étalonner un capteur contre une station de référence."],
      ingenieur: ["Dimensionner un réseau de capteurs relayé par satellite."]
    },
    visuals: visual('air', "Vue d’artiste : un petit boîtier de mesure de l’air fixé au mur d’une cour d’école, ciel brumeux de poussière."),
    studio: studio('air', "AIR",
      { problemId: 'air', region: "Dakar et régions", text: "Relayer les mesures de particules de 30 lycées.", who: "Centre de gestion de la qualité de l’air", baseline: [] },
      [{ id: 'A-data', text: "Données descendues / produites", metric: 'dataRatio', op: '>=', value: 1, unit: '' }],
      { A: variant(AIR_DESIGN, { label: "Un satellite de NDOX-NET", nSat: 4, walker: { planes: 4, perPlane: 1, dRaanDeg: 45 } }) },
      { 'variants.A.payload.messagesPerDay': { kind: 'H', note: "30 lycées × 48 mesures" } })
  };

  /* ================================================================== 8. LANGUE */
  var LANGUE_CAM_4K = { type: 'camera', pixelUm: 3.45, focalMm: 330, px: 4096, bands: 4, bits: 12, imagesPerDay: 1 };
  var LANGUE_DESIGN = {
    name: "LANGUE (démonstrateur d’image fine)", need: 'cote',
    goal: "Une image fine de la Langue de Barbarie juste après une tempête.",
    payload: { type: 'camera', pixelUm: 3.45, focalMm: 330, px: 1024, bands: 4, bits: 12, imagesPerDay: 1, powerW: 5.8, dutyPct: 3, targetM: 26 },
    orbit: { hKm: 550, sso: true }, size: '6U', wings: true, platformW: 4, monthsWanted: 36,
    radio: { eirpW: 2, rb: 38400, txW: 8 },
    ground: { stations: ['dakar', 'saintlouis', 'ziguinchor'], ant: 'yagi', env: 'quiet' }
  };
  var LANGUE = {
    id: 'langue', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'A',
    kindNote: "A ou B : version recommandée en V1 sans satellite",
    title: "Trait de côte de la Langue de Barbarie",
    subtitle: "Après chaque tempête : Sentinel-2 et Landsat, et les photos des élèves au même point GPS",
    sector: 'cote',
    lead: "Discutable. Un satellite national verrait plus fin que Sentinel-2, mais il faudrait une petite constellation et une radio en bande S.",
    rank: { order: 8, impact: 4, feasibility: 2, score: 8, nationalSatValue: 'discutable',
            why: "La valeur ajoutée face à Sentinel-2 se limite à l’image juste après une tempête, pour le prix d’une petite constellation." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée ; verdict « discutable » écrit tel quel." }],
    steps: {
      need: {
        title: "Besoin",
        story: "En 2003, on a creusé une brèche de {{f-breche-2003}} dans la Langue de Barbarie pour éviter que Saint-Louis soit inondée. Elle s’est élargie à environ {{f-breche}}, et des villages ont disparu. Plus au sud, à Kafountine, certaines parties de la côte reculent de plus de {{f-recul}}.",
        facts: [
          { id: 'f-breche-2003', text: "Largeur de la brèche creusée en octobre 2003", value: 4, unit: "m", src: 'langue-barbarie' },
          { id: 'f-breche', text: "Largeur atteinte ensuite", value: 800, unit: "m", note: "environ", src: 'langue-barbarie' },
          { id: 'f-recul', text: "Recul de certaines parties de la côte de Kafountine", value: 26, unit: "m par an", note: "plus de", src: 'deafrica-cotes' }
        ]
      },
      users: {
        title: "Usagers",
        story: "Le CSE coordonne depuis 2018 l’Observatoire régional du littoral ouest-africain et travaille avec Digital Earth Africa, qui mesure déjà le trait de côte avec Landsat et Sentinel-2.",
        list: [{ name: "CSE, Observatoire régional du littoral ouest-africain", need: "Mesurer où la côte recule et où il faut protéger ou déplacer les habitants.", src: 'deafrica-cotes' }],
        unsourced: ""
      },
      requirements: {
        title: "Exigences",
        story: "Voir un recul de {{f-recul}} demande plusieurs pixels : un imageur 6U fait {{gsd}} au sol, assez fin pour ce recul. Mais une image complète pèse {{imgMB}}, quand la radio UHF ne descend que {{downMB}} par jour.",
        list: [
          { id: 'C-1', text: "Pixel au sol", target: 8.7, unit: 'm', op: '<=', mark: 'H', why: "Voir 26 m de recul annuel sur au moins 3 pixels.", src: 'deafrica-cotes', check: 'gsdM' },
          { id: 'C-2', text: "Image après une tempête", target: 2, unit: 'jours', op: '<=', mark: 'H', what: "revisite moyenne géométrique, sans nuage", check: 'revisitDays' },
          { id: 'C-3', text: "Images complètes descendues", target: 1, unit: 'par jour', op: '>=', mark: 'H', check: 'donnees' }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Version satellite : un 6U avec un imageur multispectral de série et une radio en bande S. Version recommandée : Sentinel-2 et Landsat, plus les photos mensuelles des élèves au même point GPS.",
        size: '6U',
        payload: { type: 'camera', reference: { name: "Simera Sense MultiScape100", specs: { massKg: 1.2, powerW: 5.8, bands: 'visible et proche infrarouge' }, src: 'satcatalog-multiscape', note: "Résolution non publiée sur la page ouverte." } },
        dossier: [
          rowS('msMass', "Imageur de référence : masse", 1.2, 'kg', 'satcatalog-multiscape'),
          rowS('msPow', "Imageur de référence : consommation moyenne", 5.8, 'W', 'satcatalog-multiscape'),
          rowH('pitch', "Pas du détecteur", 3.45, 'µm', "hypothèse"),
          rowH('focal', "Focale", 330, 'mm', "hypothèse ; tient dans la longueur de 340,5 mm d’un 6U"),
          rowS('len6U', "Longueur d’un 6U", 340.5, 'mm', 'cds')
        ]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Sans dépointage, un satellite ne repasse au-dessus de la brèche que tous les {{revisit1}}. Le dépointage réduit fortement l’attente ; ce calcul entre dans le moteur avec l’élévation pour une fauchée donnée.",
        orbit: { hKm: 550, sso: true, incDeg: null }, constellation: [], stations: ['dakar', 'saintlouis', 'ziguinchor'], targets: [LANGUE_PT],
        dossier: [
          rowC('gsd', "Pixel au sol à 550 km", calc('GLPhysics.gsd', [550, 3.45, 330]), 'm', 2),
          rowC('swath4k', "Fauchée avec 4 096 pixels", calc('GLMission.cameraInfo', [LANGUE_CAM_4K, 550], 'swathKm'), 'km', 1),
          rowC('revisit1', "Revisite moyenne sans dépointage, 1 satellite", calc('GLMission.revisitDays', [550, { calc: calc('GLMission.cameraInfo', [LANGUE_CAM_4K, 550], 'swathKm') }, 15.92, 1]), 'jours', 0)
        ],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Le démonstrateur de l’Atelier se contente d’images de {{px1k}} de côté pour tenir dans la radio UHF ; une image complète demande une bande S.",
        power: { engine: 'GLMission.evaluate' },
        dossier: [
          rowH('px1k', "Pixels par côté des images du démonstrateur", 1024, 'px', "hypothèse, pour tenir dans la radio UHF"),
          rowC('imgMB', "Taille d’une image complète (4 096², 4 bandes, 12 bits)", calc('GLMission.payloadBytesPerDay', [LANGUE_CAM_4K], null, [['div', 1e6]]), 'Mo', 1),
          rowC('downMB', "Données descendues par jour en UHF", evalPick('downBytes', [['div', 1e6]]), 'Mo', 1, { minEl: 10 }),
          rowC('ratio', "Rapport d’énergie (6U avec ailes)", evalPick('checks[id=energie].text.ratio'), '', 2)
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Chaque mois, des élèves de Saint-Louis photographient la plage au même point GPS. Après une tempête, la classe compare ses photos à la dernière image Sentinel-2.",
        conops: ["Photo mensuelle au même point GPS, même cadrage.", "Après une tempête : image Sentinel-2 la plus proche et photo du jour.", "Mesure du trait de côte sur les deux."],
        products: [{ name: "Série de photos géolocalisées de la plage", format: 'JPEG et CSV', users: [] }, { name: "Trait de côte mesuré par saison", format: 'GeoJSON', users: [] }],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Savoir où la côte recule, et à quelle vitesse, aide à décider où protéger et où déplacer. C’est l’impact espéré.",
        chain: [{ output: "Trait de côte mesuré après chaque tempête", outcome: "Zones en recul repérées plus tôt", impact: "Habitants protégés ou déplacés à temps",
          indicators: [{ name: "Recul annuel mesuré au point GPS", baseline: "plus de 26 m par an à Kafountine (autre site)", src: 'deafrica-cotes' }] }],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: LANGUE_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: ["Largeur actuelle de la brèche : les sources ouvertes ne la donnent pas clairement.", "Résolution de l’imageur de référence : non publiée sur la page ouverte.", "Débit d’une radio en bande S sur un 6U : hypothèse à sourcer."],
    questions: [{ id: 'q-langue-bande-s', text: "Quelle radio faut-il pour descendre une image complète par jour ?", scenario: { template: 'langue', watch: 'donnees' } }],
    cost: [],
    risks: [
      { risk: "Nuages après la tempête", effect: "Pas d’image utile", mitigation: "Radar Sentinel-1 en complément", L: 3, C: 3 },
      { risk: "Coût d’une constellation 6U", effect: "Projet hors de portée", mitigation: "Version sans satellite en V1", L: 4, C: 4 }
    ],
    audiences: {
      eleve: ["Vitesse de recul = distance ÷ temps : calcule-la sur tes photos."],
      etudiant: ["Extraire le trait de côte d’une image Sentinel-2."],
      ingenieur: ["Chiffrer une constellation 6U avec bande S, et la comparer à Sentinel-2."]
    },
    visuals: visual('langue', "Vue d’artiste : une flèche de sable étroite entre fleuve et océan, des vagues qui attaquent le rivage."),
    studio: studio('langue', "LANGUE",
      { problemId: 'langue', region: "Saint-Louis", text: "Mesurer le trait de côte après une tempête.", who: "CSE",
        baseline: [{ metric: "Recul à Kafountine", value: 26, unit: 'm par an', src: 'deafrica-cotes' }] },
      [{ id: 'C-1', text: "Pixel au sol", metric: 'gsdM', op: '<=', value: 8.7, unit: 'm', mark: 'H' }],
      { A: variant(LANGUE_DESIGN, { label: "Démonstrateur 6U, images de 1 024 pixels", nSat: 1 }) },
      { 'variants.A.payload.powerW': { kind: 'S', src: 'satcatalog-multiscape' }, 'variants.A.payload.pixelUm': { kind: 'H' }, 'variants.A.payload.focalMm': { kind: 'H' } })
  };

  /* ================================================================== 9. MANGROVES */
  var MANG_CAM = { type: 'camera', pixelUm: 5.5, focalMm: 150, px: 2048, bands: 2, bits: 12, imagesPerDay: 1, powerW: 4, dutyPct: 3, targetM: 90 };
  var MANG_DESIGN = {
    name: "MANGROVES (contre-épreuve : un imageur national)", need: 'cote',
    goal: "Vérifier qu’un imageur national n’apporte rien de plus que Sentinel-2 sur les parcelles replantées.",
    payload: MANG_CAM,
    orbit: { hKm: 550, sso: true }, size: '3U', wings: true, platformW: 2, monthsWanted: 36,
    radio: { eirpW: 2, rb: 38400, txW: 8 },
    ground: { stations: ['dakar', 'kaolack', 'tambacounda', 'saintlouis', 'ziguinchor', 'matam'], ant: 'yagi', env: 'quiet' }
  };
  var MANGROVES = {
    id: 'mangroves', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'B',
    title: "Suivi des replantations du Saloum par les écoles",
    subtitle: "Mission sans satellite : NDVI Sentinel-2 et carnet de croissance mesuré à la main",
    sector: 'cote',
    lead: "Les écoles sont la vérité terrain. Sentinel-2 voit la parcelle ; les élèves comptent les plants vivants.",
    rank: { order: 9, impact: 2, feasibility: 4, score: 8, nationalSatValue: 'non',
            why: "Sentinel-2 suffit à 10 m ; la valeur est dans le suivi au sol par les écoles." },
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche rédigée." }],
    steps: {
      need: {
        title: "Besoin",
        story: "En Casamance, de 2000 à 2016, la mangrove a gagné {{f-gain}} et s’est régénérée sur {{f-regen}}. Une étude de 2021 conseille de replanter surtout dans le Saloum. Savoir quels plants survivent demande d’aller voir.",
        facts: [
          { id: 'f-gain', text: "Gain de mangrove en Casamance, 2000-2016", value: 48, unit: "km²", src: 'nasa-mangroves' },
          { id: 'f-regen', text: "Surface régénérée en Casamance, 2000-2016", value: 148, unit: "km²", src: 'nasa-mangroves' },
          { text: "Étude de 2021 : replanter en priorité dans le Saloum", src: 'lombard-andrieu-2021' }
        ]
      },
      users: {
        title: "Usagers",
        story: "Les chercheurs suivent déjà la mangrove par satellite, et leur étude de 2021 dit où replanter. Aucune source ouverte retenue ici ne nomme un organisme qui demande ce suivi parcelle par parcelle. Les écoles qui replantent sont l’idée de SenSpaceLab.",
        list: [],
        unsourced: "Aucun usager nommé n’est sourcé. Écoles du Saloum et services qui replantent : besoin probable, non sourcé ; projet imaginé."
      },
      requirements: {
        title: "Exigences",
        story: "Une parcelle replantée doit couvrir plusieurs pixels, et le carnet des élèves doit dire combien de plants survivent.",
        list: [
          { id: 'M-1', text: "Côté d’une parcelle replantée", target: 30, unit: 'm', op: '>=', mark: 'H', why: "Plusieurs pixels Sentinel-2 de 10 m.", check: null },
          { id: 'M-2', text: "Relevé de survie par les élèves", target: 1, unit: 'par mois', op: '>=', mark: 'H', check: null }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Pas de satellite à construire : images Sentinel-2, NDVI par parcelle, carnet de croissance mesuré à la main.",
        size: null,
        payload: { type: 'none', reference: { name: "Sentinel-2", specs: { gsdM: 10, revisitDays: 5 }, src: 'sentinel2' } },
        dossier: [rowS('s2gsd', "Sentinel-2 : résolution", 10, 'm', 'sentinel2'), rowS('s2rev', "Sentinel-2 : revisite", 5, 'jours', 'sentinel2')]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Un imageur 3U national ferait {{gsd}} au sol : moins fin que Sentinel-2.",
        orbit: { hKm: 550, sso: true, incDeg: null }, constellation: [], stations: [], targets: [{ id: 'saloum', name: "Delta du Saloum", lat: 13.85, lon: -16.60 }],
        dossier: [rowC('gsd', "Pixel au sol d’un imageur 3U (550 km)", calc('GLPhysics.gsd', [550, 5.5, 150]), 'm', 1)],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Aucun budget de satellite : les images sont gratuites. Le coût est le temps des classes.",
        dossier: [rowC('ratio', "Contre-épreuve : rapport d’énergie de l’imageur 3U", evalPick('checks[id=energie].text.ratio'), '', 2)]
      },
      operations: {
        title: "Opérations et produits",
        story: "Chaque mois, la classe compte les plants vivants de sa parcelle et calcule le NDVI de la dernière image claire.",
        conops: ["Délimitation de la parcelle au GPS.", "Comptage mensuel des plants vivants.", "NDVI de la parcelle sur la dernière image claire."],
        products: [{ name: "Carnet de croissance partagé", format: 'CSV', users: [] }],
        attribution: "Contains modified Copernicus Sentinel data",
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "Des replantations suivies, c’est savoir ce qui marche et replanter mieux. C’est l’impact espéré.",
        chain: [{ output: "Survie des plants mesurée et NDVI de parcelle", outcome: "Replantations ajustées", impact: "Plus de mangrove qui tient",
          indicators: [{ name: "Survie des plants mesurée par les élèves", baseline: "0 parcelle suivie" }] }],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: MANG_DESIGN, reconstruction: null, player: { source: 'design' },
    unknowns: ["Taille réelle des parcelles replantées par les écoles.", "Délai avant qu’une jeune plantation se voie au NDVI."],
    questions: [{ id: 'q-mangroves-ndvi', text: "À partir de quel âge une plantation se voit-elle sur une image de 10 m ?", scenario: null }],
    cost: [{ item: "Images Sentinel-2", value: 0, currency: 'XOF', includes: "données gratuites", src: 'sentinel2' }],
    risks: [{ risk: "Parcelle plus petite qu’un pixel", effect: "NDVI illisible", mitigation: "Parcelles de 30 m de côté au moins", L: 3, C: 3 }],
    audiences: {
      eleve: ["Mesure la hauteur de tes plants chaque mois et trace la courbe."],
      etudiant: ["Relier la survie mesurée au NDVI de la parcelle."],
      ingenieur: ["Concevoir le protocole de vérité terrain d’un suivi par satellite."]
    },
    visuals: visual('mangroves', "Vue d’artiste : de jeunes palétuviers plantés en rangs dans la vase, des élèves en bottes."),
    studio: studio('mangroves', "MANGROVES (contre-épreuve)",
      { problemId: 'mangroves', region: "Delta du Saloum", text: "Suivre des parcelles replantées.", who: "", baseline: [] },
      [{ id: 'M-gsd', text: "Pixel au sol", metric: 'gsdM', op: '<=', value: 10, unit: 'm', mark: 'H' }],
      { A: variant(MANG_DESIGN, { label: "Imageur 3U national (contre-épreuve)", nSat: 1 }) },
      { 'variants.A.payload.pixelUm': { kind: 'H' } })
  };

  /* ================================================================== NDOX-NET (shared architecture) */
  var NDOX_STATIONS = ['dakar', 'saintlouis', 'matam', 'thies', 'kaolack', 'tambacounda', 'ziguinchor'];
  var NDOX_DESIGN = {
    name: "NDOX-NET (un satellite de la constellation)", need: 'eau',
    goal: "Un satellite, quatre usages : relayer les capteurs de FLEUVE, PIKINE et AIR vers les stations des lycées.",
    payload: { type: 'relay', messagesPerDay: 6624, bytesPerMsg: 32, powerW: 0.5, dutyPct: 100 },
    orbit: { hKm: 550, sso: true }, size: '1U', wings: false, platformW: 0.6, monthsWanted: 36,
    radio: { eirpW: 0.8, rb: 2400, txW: 2 },
    ground: { stations: NDOX_STATIONS, ant: 'yagi', env: 'quiet' }
  };
  var NDOX = {
    id: 'ndox-net', group: 'senspacelab', status: 'imagined', label: LABEL, kind: 'C',
    title: "NDOX-NET, une petite constellation de collecte partagée",
    subtitle: "4 CubeSats sur 4 plans héliosynchrones d’heures locales différentes, au service de FLEUVE, PIKINE, AIR et LYCÉES",
    sector: 'eau',
    lead: "Un satellite, quatre usages. Mutualiser la constellation est un vrai choix d’architecture : un seul segment spatial, un seul centre de contrôle, plusieurs services.",
    rank: { order: 10, impact: null, feasibility: null, score: null, nationalSatValue: 'oui',
            why: "C’est l’architecture commune des missions de collecte ; elle n’a pas de rang propre." },
    serves: ['fleuve', 'pikine', 'air', 'lycees'],
    disclaimer: DISCLAIMER, dates: [],
    log: [{ date: CHECKED, text: "Fiche d’architecture rédigée." }],
    steps: {
      need: {
        title: "Besoin",
        story: "Trois missions ont besoin du même service : relayer des petits messages de capteurs au sol plusieurs fois par jour. Les stations du fleuve, les bassins de Pikine, les capteurs de poussière des lycées. GaindéSat-1A faisait déjà ce travail de collecte.",
        facts: [
          { text: "GaindéSat-1A devait se connecter aux stations de mesure à chaque passage", src: 'ndarinfo-2024' },
          { id: 'f-stations', text: "Stations hydrométriques du réseau de l’OMVS", value: 56, unit: "stations", src: 'omvs-2025' }
        ]
      },
      users: {
        title: "Usagers",
        story: "Les usagers sont ceux des missions servies, chacun avec sa source : DGPRE, OMVS et OLAC pour FLEUVE ; Protection civile pour PIKINE ; Centre de gestion de la qualité de l’air pour AIR.",
        list: [
          { name: "DGPRE", need: "Relever ses stations sans s’y déplacer.", src: 'ndarinfo-2024', via: 'fleuve' },
          { name: "OMVS", need: "Recevoir plus souvent les mesures de 56 stations.", src: 'omvs-2025', via: 'fleuve' },
          { name: "Protection civile", need: "Cartes des zones inondées.", src: 'charte-2012', via: 'pikine' },
          { name: "Centre de gestion de la qualité de l’air", need: "Prévisions et alertes de qualité de l’air.", src: 'poussiere', via: 'air' }
        ],
        unsourced: ""
      },
      requirements: {
        title: "Exigences",
        story: "L’exigence la plus dure vient de FLEUVE : moins de {{n1-target}} entre deux relevés, en visant {{n1-goal}}. Le volume vient de la somme des trois réseaux de capteurs.",
        dossier: [
          rowS('n1-target', "N-1 : attente maximale exigée", 6, 'h', 'omvs-2025', { minEl: 10 }),
          rowH('n1-goal', "N-1 : objectif", 3, 'h', "objectif de conception", { minEl: 10 })
        ],
        list: [
          { id: 'N-1', text: "Attente maximale entre deux contacts, pour toute cible du pays", target: 6, goal: 3, unit: 'h', op: '<=', what: "attente maximale entre deux contacts avec la cible la plus défavorisée, élévation minimale de 10°", src: 'omvs-2025', check: 'maxGapH', scenario: 'n4-plans' },
          { id: 'N-2', text: "Messages relayés par jour (FLEUVE + PIKINE + AIR)", target: 6624, unit: 'messages', op: '>=', mark: 'H', why: "1 344 + 3 840 + 1 440, à 32 octets au plus.", check: 'donnees' },
          { id: 'N-3', text: "Durée du service", target: 36, unit: 'mois', op: '>=', mark: 'H', check: 'vie' }
        ]
      },
      architecture: {
        title: "Architecture",
        story: "Quatre CubeSats 1U identiques, chacun sur son plan. Au sol, le centre de contrôle de Diamniadio et les stations des lycées. Côté usagers, trois réseaux de capteurs qui parlent le même format de message.",
        size: '1U',
        view: 'architecture',
        nodes: [
          { id: 'space', label: "4 CubeSats 1U, 4 plans héliosynchrones, 550 km", kind: 'space' },
          { id: 'control', label: "Centre de contrôle de Diamniadio", kind: 'ground', src: 'ndarinfo-2024' },
          { id: 'lycees', label: "Stations de réception des lycées", kind: 'ground', mission: 'lycees' },
          { id: 'fleuve', label: "Stations hydrométriques du fleuve", kind: 'sensor', mission: 'fleuve' },
          { id: 'pikine', label: "Capteurs de niveau des bassins de Pikine", kind: 'sensor', mission: 'pikine' },
          { id: 'air', label: "Capteurs de poussière des lycées", kind: 'sensor', mission: 'air' }
        ],
        links: [['fleuve', 'space'], ['pikine', 'space'], ['air', 'space'], ['space', 'lycees'], ['space', 'control'], ['lycees', 'control']],
        payload: { type: 'relay', heritage: { name: "Collecte de données de GaindéSat-1A", src: 'gunter' }, reference: { name: "Terminal de station du type Kinéis (comparaison)", specs: { txW: 0.25, rbUp: 300, msgBytes: 16 }, src: 'eduscol-kineis' } },
        dossier: [rowC('peakW', "Puissance solaire moyenne au soleil (1U)", calc('GLMission.panelPeakW', ['1U', false]), 'W', 2)]
      },
      orbitGround: {
        title: "Orbite et sol",
        story: "Quatre plans écartés de 45° font tomber l’attente maximale à Bakel à {{gap4raan}}, et à Pikine à {{gapPikine}}.",
        orbit: { hKm: 550, sso: true, incDeg: null },
        constellation: [
          { key: 'n4-plans', label: "4 plans écartés de 45°, Bakel", hKm: 550, incDeg: null, N: 4, mode: 'raan', dRaanDeg: 45, targets: BAKEL, minEl: 10, retained: true },
          { key: 'n4-plans-pikine', label: "4 plans écartés de 45°, Pikine", hKm: 550, incDeg: null, N: 4, mode: 'raan', dRaanDeg: 45, targets: [{ id: 'pikine', name: "Pikine", lat: 14.75, lon: -17.39 }], minEl: 10 }
        ],
        stations: NDOX_STATIONS, targets: RIVER,
        dossier: [
          rowC('gap4raan', "Attente maximale à Bakel, 4 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('gapPikine', "Attente maximale à Pikine, 4 plans", calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.1'], 'maxGapH'), 'h', 1, { minEl: 10 }),
          rowC('passes', "Contacts par jour avec les 7 stations (1 satellite)", evalPick('link.passesPerDay'), 'par jour', 2, { minEl: 10 })
        ],
        method: MODEL_LIMITS
      },
      budgets: {
        title: "Budgets",
        story: "Les trois réseaux produisent {{needKB}} par jour ; un satellite en descend {{downKB}} vers sept stations. L’énergie tient avec un rapport de {{ratio}}.",
        power: { engine: 'GLMission.evaluate' },
        uplink: { engine: 'GLMission.uplinkBudget', inputs: FLEUVE_UPLINK, assumptions: ['tsysK', 'gtx', 'grx'] },
        dossier: [
          rowC('needKB', "Données produites par jour (3 réseaux)", evalPick('needBytes', [['div', 1000]]), 'ko', 0),
          rowC('downKB', "Données descendues par jour (1 satellite, 7 stations)", evalPick('downBytes', [['div', 1000]]), 'ko', 0, { minEl: 10 }),
          rowC('ratio', "Rapport d’énergie", evalPick('checks[id=energie].text.ratio'), '', 2),
          rowC('ebn0', "Eb/N0 de la liaison montante d’un capteur (250 mW, 300 bit/s)", calc('GLMission.uplinkBudget', [FLEUVE_UPLINK], 'ebn0'), 'dB', 1, { minEl: 10 })
        ]
      },
      operations: {
        title: "Opérations et produits",
        story: "Un seul format de message pour tous les capteurs, avec un identifiant de réseau. Le centre de contrôle trie les messages et les envoie au service de chaque mission.",
        conops: ["Réception de tous les capteurs, sans priorité hors alerte.", "Message d’alerte (crue, débordement) : priorité et relais immédiat.", "Tri par réseau au centre de contrôle, puis envoi au service de chaque mission."],
        products: [{ name: "Flux de messages par réseau", format: 'CSV', users: [] }],
        alertDelay: [
          { part: "attente du passage", controlledBy: "constellation", calc: calc('GLMission.constellationGaps', ['@steps.orbitGround.constellation.0'], 'maxGapH'), unit: 'h', what: "pire cas à Bakel, élévation minimale de 10°" },
          { part: "stockage à bord", controlledBy: "constellation" },
          { part: "réception et tri", controlledBy: "segment sol" },
          { part: "service de chaque mission", controlledBy: "personnes" }
        ],
        dossier: []
      },
      impact: {
        title: "Impact",
        story: "L’impact de NDOX-NET est celui des missions qu’il sert. Mutualiser coûte moins cher que trois constellations, mais une panne touche trois services.",
        chain: [{ output: "Messages de trois réseaux relayés", outcome: "Trois services alimentés par un seul segment spatial", impact: "Voir les impacts de FLEUVE, PIKINE et AIR",
          indicators: [{ name: "Part des messages reçus par réseau", baseline: "0" }] }],
        note: IMPACT_NOTE, measured: false
      }
    },
    design: NDOX_DESIGN, reconstruction: null, player: { source: 'design', constellation: 'n4-plans' },
    unknowns: ["Coût de quatre lancements sur quatre heures locales différentes.", "Règles de priorité entre réseaux en cas de saturation.", "Gouvernance d’un segment spatial partagé entre plusieurs services de l’État."],
    questions: [{ id: 'q-ndox-mutualiser', text: "Mutualiser : une panne touche trois services. Faut-il un satellite de réserve ?", scenario: { template: 'ndox-net', set: { 'variants.A.orbit.nSat': 3 }, watch: 'maxGapH' } }],
    cost: [{ item: "Mission GaindéSat-1A complète (référence)", value: 700e6, currency: 'XOF', includes: "formation et station sol comprises", src: 'fin-mission' }],
    risks: [
      { risk: "Panne d’un satellite", effect: "Attente maximale qui remonte pour trois services", mitigation: "Satellite de réserve ou lancement de remplacement", L: 3, C: 4 },
      { risk: "Saturation par un réseau", effect: "Messages perdus pour les autres", mitigation: "Quotas par réseau, priorité aux alertes", L: 2, C: 3 }
    ],
    audiences: {
      eleve: ["Suis un seul satellite : combien de capteurs différents entend-il en un passage ?"],
      etudiant: ["Concevoir un format de message commun à trois réseaux."],
      ingenieur: ["Comparer mutualisation et constellations dédiées : coût, risque, gouvernance."]
    },
    visuals: visual('ndox-net', "Vue d’artiste : quatre petits satellites sur des orbites différentes au-dessus de l’Afrique de l’Ouest, reliés à des capteurs au sol."),
    studio: studio('ndox-net', "NDOX-NET",
      { problemId: 'ndox-net', region: "Sénégal", text: "Relayer trois réseaux de capteurs avec une seule constellation.", who: "DGPRE, OMVS, Protection civile",
        baseline: [{ metric: "Stations du réseau de l’OMVS", value: 56, unit: 'stations', src: 'omvs-2025' }] },
      [{ id: 'N-1', text: "Attente maximale", metric: 'maxGapH', op: '<=', value: 6, goal: 3, unit: 'h', src: 'omvs-2025' }],
      { A: variant(NDOX_DESIGN, { label: "4 satellites, 4 plans, 550 km", nSat: 4, walker: { planes: 4, perPlane: 1, dRaanDeg: 45 } }) },
      { 'variants.A.payload.messagesPerDay': { kind: 'H' } })
  };

  /* Need step: every numeric fact also becomes a sourced dossier row (same id), so that {{f-…}} tokens resolve. */
  function factsToDossier(m) {
    var need = m.steps.need, rows = [];
    (need.facts || []).forEach(function (x) {
      if (x.id && x.value != null) rows.push(rowS(x.id, x.text, x.value, x.unit, x.src, x.note ? { note: x.note } : null));
    });
    need.dossier = rows.concat(need.dossier || []);
  }

  /* Users and Impact steps: the Dossier reading (and its CSV) lists each named user with its sourced need, and each
   * impact indicator with its reference value (sourced, or written as not published: never a typed number). */
  function usersToDossier(m) {
    var st = m.steps.users, rows = [];
    (st.list || []).forEach(function (u, i) {
      rows.push({ id: 'usager-' + (i + 1), k: "Usager : " + u.name, text: u.need, mark: 'S', src: u.src });
    });
    if (st.unsourced) rows.push({ id: 'usager-non-source', k: "Ce que les sources ouvertes ne disent pas", text: st.unsourced, mark: 'H',
      note: "absent des sources ouvertes\u202F: à établir avec les usagers" });
    st.dossier = (st.dossier || []).concat(rows);
  }
  function impactToDossier(m) {
    var st = m.steps.impact, rows = [], n = 0;
    (st.chain || []).forEach(function (c) {
      (c.indicators || []).forEach(function (x) {
        n += 1;
        var base = String(x.baseline == null ? '' : x.baseline);
        if (x.src) rows.push({ id: 'indic-' + n, k: "Indicateur : " + x.name, text: "Référence : " + base, mark: 'S', src: x.src,
          note: IMPACT_NOTE });
        else rows.push({ id: 'indic-' + n, k: "Indicateur : " + x.name,
          text: base === '0' ? "Référence : rien encore, le projet est imaginé" : "Référence : " + base, mark: 'H',
          note: "pas de valeur de référence sourcée dans le registre du site\u202F; " + IMPACT_NOTE.charAt(0).toLowerCase() + IMPACT_NOTE.slice(1) });
      });
    });
    st.dossier = (st.dossier || []).concat(rows);
  }

  /* ------------------------------------------------------------------ register (FLEUVE first) */
  var LIST = [FLEUVE, GAAL, TOOL, LYCEES, PIKINE, FEUX, AIR, LANGUE, MANGROVES, NDOX];
  LIST.forEach(factsToDossier);
  LIST.forEach(usersToDossier);
  LIST.forEach(impactToDossier);
  var G = root.GL_MISSIONS;
  if (!G || typeof G !== 'object') G = root.GL_MISSIONS = { version: 7, checked: CHECKED, sources: 'GL_SOURCES', missions: [] };
  if (!Array.isArray(G.missions)) G.missions = [];
  for (var i = 0; i < LIST.length; i++) {
    var m = LIST[i], at = -1;
    for (var j = 0; j < G.missions.length; j++) if (G.missions[j] && G.missions[j].id === m.id) { at = j; break; }
    if (at >= 0) G.missions[at] = m; else G.missions.push(m);
  }
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : this));
