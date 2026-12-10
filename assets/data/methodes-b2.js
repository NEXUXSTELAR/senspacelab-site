/* SenSpaceLab v7 — "Méthode" sheets of the engines of lot B2 (power, linkbudget, thermal, adcs, risk, cost, impact).
 * Owner: lot B2. Schema: see data/methodes.js (lot B1). Loaded after methodes.js; creates GL_METHODES if it is missing.
 * Every number of a test is recomputed in the browser by the engine (fn + args); nothing here is a displayed result.
 */
(function (root) {
  'use strict';
  const M = root.GL_METHODES || (root.GL_METHODES = { version: 7, engines: {}, order: [] });
  if (!M.engines) M.engines = {};
  if (!M.order) M.order = [];
  const add = M.add || function (sheet) { M.engines[sheet.id] = sheet; if (M.order.indexOf(sheet.id) < 0) M.order.push(sheet.id); };

  // Shared references. "opened" only when the page was really opened; otherwise the note says so.
  const REFS = {
    smad: { label: 'Space Mission Engineering: The New SMAD', publisher: 'J. R. Wertz, D. F. Everett, J. J. Puschell (Microcosm Press)', date: '2011', url: '', opened: '', note: 'Manuel de référence (chapitres énergie, communications, attitude, thermique, coût). Non ouvert dans cette session : formules classiques, à recouper.' },
    smad3: { label: 'Space Mission Analysis and Design, 3e édition, § 11.1 (couples de perturbation)', publisher: 'W. J. Larson, J. R. Wertz (Microcosm Press, Kluwer)', date: '1999', url: '', opened: '', note: 'Non ouvert dans cette session, à recouper.' },
    nasasoa: { label: 'State-of-the-Art of Small Spacecraft Technology (chapitres Power, Communications, GNC, Thermal)', publisher: 'NASA Ames, Small Spacecraft Systems Virtual Institute', date: '2024', url: 'https://www.nasa.gov/smallsat-institute/sst-soa/', opened: '', note: 'Ordres de grandeur des sous-systèmes de petits satellites. Non ouvert dans cette session.' },
    gilmore: { label: 'Spacecraft Thermal Control Handbook, vol. 1, 2e édition', publisher: 'D. G. Gilmore (The Aerospace Press)', date: '2002', url: '', opened: '', note: 'Bilan radiatif d’un nœud. Non ouvert dans cette session, à recouper.' },
    earthfact: { label: 'Earth Fact Sheet', publisher: 'NASA, NSSDCA', date: '', url: 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html', opened: '2026-12-04', note: 'Albédo de Bond 0,294 ; température de corps noir 254,0 K ; éclairement 1 361 W/m² (ouvert par le rapport R5).' },
    codata: { label: 'CODATA 2018, constante de Stefan-Boltzmann', publisher: 'NIST', date: '2019', url: 'https://physics.nist.gov/cgi-bin/cuu/Value?sigma', opened: '', note: 'Valeur exacte depuis la redéfinition du SI de 2019. Page non ouverte dans cette session.' },
    kopp: { label: 'A new, lower value of total solar irradiance', publisher: 'G. Kopp, J. L. Lean, Geophysical Research Letters 38', date: '2011', url: 'https://doi.org/10.1029/2010GL045777', opened: '', note: 'S = 1 361 W/m², déjà utilisé par physics.js.' },
    azur: { label: 'Fiche technique de la cellule 3G30-Advanced', publisher: 'AZUR SPACE Solar Power', date: '2025-04-11', url: '', opened: '', note: 'Cellule 8 × 8 cm de 60,35 cm², rendement « classe 30 % » : constantes de mission.js (lot v6).' },
    sunuground: { label: 'Étude SunuGround, § 19 (hypothèses de la liaison descendante de GaindéSat-1A)', publisher: 'SenSpaceLab, étude interne', date: '2026', url: '', opened: '', note: 'Hypothèses publiques du site : 401,8 MHz, 2 400 bit/s, PIRE −1 dBW, pertes 3,5 dB, 410 K au calme, 950 K en ville, seuil 12 dB + 3 dB.' },
    r4b: { label: 'Rapport R4b, neuf missions à vrai impact (§ 3.7 budgets de FLEUVE, § 3.11 chaîne d’impact)', publisher: 'SenSpaceLab, docs/v7/R4b_missions_impact.md', date: '2026-12-04', url: '', opened: '', note: 'Valeurs calculées hors moteur, devenues les valeurs attendues des tests.' },
    r5: { label: 'Rapport R5, le Studio de mission (§ 9, moteurs purs)', publisher: 'SenSpaceLab, docs/v7/R5_studio_conception.md', date: '2026-12-04', url: '', opened: '', note: 'Valeurs de référence vérifiées en exécutant par R5 (script r5calc.js).' },
    igrf: { label: 'International Geomagnetic Reference Field: the thirteenth generation', publisher: 'P. Alken et al., Earth, Planets and Space 73:49', date: '2021', url: 'https://doi.org/10.1186/s40623-020-01288-x', opened: '', note: 'Coefficients de 2020 : g10 = −29 404,8 nT, g11 = −1 450,9 nT, h11 = 4 652,5 nT. Non ouvert dans cette session, à recouper.' },
    ecss80: { label: 'ECSS-M-ST-80C, Space project management, Risk management', publisher: 'ECSS, ESA-ESTEC', date: '2008-07-31', url: 'https://ecss.nl/standard/ecss-m-st-80c-risk-management/', opened: '', note: 'Indice de risque = vraisemblance × gravité sur 5 × 5. Non ouvert dans cette session.' },
    parite: { label: 'Décision 98/683/CE du Conseil (parité du franc CFA et de l’euro)', publisher: 'Conseil de l’Union européenne ; BCEAO', date: '1998-11-23', url: 'https://www.bceao.int/', opened: '', note: '1 € = 655,957 FCFA. À recouper sur le site de la BCEAO avant affichage.' },
    finmission: { label: 'Fin de mission de GaindéSat-1A (environ 700 millions de FCFA, formation et station sol comprises)', publisher: 'Le Soleil', date: '2026-03-12', url: '', opened: '', note: 'Id du registre commun : fin-mission (sources.html#s-fin-mission).' },
    rideshare: { label: 'SpaceX rideshare pricing as of February 2026', publisher: 'NewSpace Economy', date: '2026-02-27', url: 'https://newspaceeconomy.ca/2026/02/27/spacex-rideshare-pricing-as-of-february-2026-what-it-costs-whats-included-and-how-buyers-budget-a-mission/', opened: '2026-12-04', note: 'Ouvert par le rapport R4b. Source secondaire : le prix n’a pas été vérifié sur la page de SpaceX.' },
    oecd: { label: 'Glossaire des principaux termes relatifs à l’évaluation et la gestion axée sur les résultats', publisher: 'OCDE, Comité d’aide au développement', date: '2002', url: 'https://www.oecd.org/fr/cad/evaluation/', opened: '', note: 'Chaîne réalisations → effets → impacts. Non ouvert dans cette session.' },
    omvs: { label: 'Webinaire sur le suivi satellitaire (56 stations, 3 envois par jour en crue)', publisher: 'OMVS', date: '2025-04-22', url: 'https://www.inbo-news.org/wp-content/uploads/2025/04/2025_Webinaire_Satellitaire_OMVS.pptx.pdf', opened: '2026-12-04', note: 'Ouvert par le rapport R4b.' },
  };
  const refs = keys => keys.reduce((o, k) => { o[k] = REFS[k]; return o; }, {});

  // 1A downlink hypotheses (same values as GLLink.PRESETS.uhf1A), written out so that the page can call the engine.
  const UHF1A = { fMHz: 401.8, eirpDbw: -1, rb: 2400, latmDb: 0.5, lpolDb: 3, lpointDb: 0, rxAnt: 'fixed', env: 'city', reqEbN0Db: 12, sysMarginDb: 3 };
  const UPFLEUVE = { fMHz: 401.8, txW: 0.25, txGainDbi: 0, txLossDb: 0, rxGainDbi: 0, tsysK: 600, rb: 300, latmDb: 0.5, lpolDb: 3, lpointDb: 0, reqEbN0Db: 12, sysMarginDb: 3 };
  const ONE_U_THERMAL = { alpha: 0.9, eps: 0.85, areaM2: 0.06, qIntW: 0.6, hKm: 500 };
  const FLEUVE_POWER = { hKm: 500, size: '1U', attitude: 'tumble', loadW: 0.6 + 0.5 + 2 * 17.2 / 1440 };

  add({
    id: 'power', title: 'Énergie avec éclipses', global: 'GLPower', file: 'src/assets/js/core/power.js', test: 'tests/unit/power.test.js',
    wave: 'V1', status: 'livré',
    lead: 'Ce que les panneaux produisent selon l’angle β et l’attitude, ce que la batterie doit tenir pendant l’ombre, et la marge d’énergie sur une orbite ou une journée.',
    api: [
      { sig: 'eclipseMinutes(hKm, betaDeg)', ret: 'minutes', what: 'durée d’ombre par orbite' },
      { sig: 'betaStarDeg(hKm)', ret: 'degrés', what: 'angle β au-delà duquel il n’y a plus d’ombre' },
      { sig: 'generationW(arrays, attitude, sunVecBody, opts)', ret: 'W', what: 'puissance des panneaux au soleil' },
      { sig: 'orbitAverageGeneration(variant, betaDeg)', ret: '{ sunlitAvgW, orbitAvgW, producedWh, eclipseMin }', what: 'production moyenne sur une orbite' },
      { sig: 'budget(variant, { betaDeg, mode, dodMax })', ret: '{ producedWh, consumedWh, ratio, marginPct, eclipseDrawWh, batteryNeededWh }', what: 'bilan et marge par orbite' },
      { sig: 'batteryForEclipse(loadW, eclipseMin, dodMax, etaDis)', ret: 'Wh', what: 'batterie minimale pour l’ombre' },
      { sig: 'arrayForOrbit(Pe, Te, Pd, Td, Xe, Xd)', ret: 'W', what: 'puissance de panneau nécessaire' },
      { sig: 'simulateOrbit(variant, { betaDeg, durationS, dtS, modeAt })', ret: '{ samples, minSoc, maxDod, events, orbit }', what: 'état de charge pas à pas, modes, mode survie' },
      { sig: 'worstCaseYear(variant, t0, opts)', ret: '{ day, betaDeg, eclipseMin, source, run }', what: 'pire jour de l’année (β minimal, par GLOrbitGeo.betaSeries)' },
      { sig: 'cyclesPerYear(hKm, betaSeries)', ret: 'nombre', what: 'décharges de batterie par an' },
    ],
    formulas: [
      { title: 'Ombre selon β', lines: ['f = acos( √(h² + 2Rh) / ((R + h) cos β) ) / π', 'β* = asin( R / (R + h) )'], where: [['f', 'part de l’orbite dans l’ombre cylindrique de la Terre'], ['β', 'angle entre le plan de l’orbite et la direction du Soleil']], ref: 'smad' },
      { title: 'Production', lines: ['P = Σ η A S max(0, n̂·ŝ) × (1 − d)^années', 'culbute : P = Σ η A S / 4 (théorème de Cauchy)'], where: [['η A', 'rendement et surface des cellules'], ['S', 'éclairement solaire, 1 361 W/m²'], ['d', 'dégradation annuelle, saisie']], ref: 'smad' },
      { title: 'Batterie pour l’ombre', lines: ['E = P · tₑ / (DoD · η)'], where: [['DoD', 'profondeur de décharge maximale, saisie'], ['η', 'rendement de décharge, saisi']], ref: 'smad' },
      { title: 'Panneaux pour une orbite', lines: ['P_sa = (Pₑ Tₑ / Xₑ + P_d T_d / X_d) / T_d'], where: [['Xₑ, X_d', 'rendements des chaînes ombre et jour, saisis']], ref: 'smad' },
    ],
    domain: ['orbite circulaire', 'ombre cylindrique, sans pénombre', 'pas d’albédo sur les panneaux, pas d’effet de la température sur les cellules', 'pas d’ombre portée des ailes ou des antennes', 'pointage « cible » approché par un pointage nadir'],
    outside: 'Consommations, rendements, profondeur de décharge et dégradation sont des hypothèses du dossier de mission : le moteur n’en invente aucune.',
    constants: [{ name: 'S', value: '1 361 W/m²', ref: 'kopp' }, { name: 'cellule', value: '60,35 cm², rendement 30 %', ref: 'azur' }],
    live: [
      { label: 'Ombre à 500 km, β = 0', fn: 'GLPower.eclipseMinutes', args: [500, 0], unit: 'min', digits: 1 },
      { label: 'Plus d’ombre au-delà de', fn: 'GLPower.betaStarDeg', args: [500], unit: '°', digits: 1 },
    ],
    tests: [
      { name: 'Ombre à 500 km pour β = 0', fn: 'GLPower.eclipseMinutes', args: [500, 0], expect: { value: 35.8, tol: 0.05 }, unit: 'min', digits: 2, why: 'plan § 7.2, R5 § 5.6' },
      { name: 'Ombre à 500 km pour β = 30°', fn: 'GLPower.eclipseMinutes', args: [500, 30], expect: { value: 33.8, tol: 0.05 }, unit: 'min', digits: 2, why: 'R5 § 5.6' },
      { name: 'Ombre à 500 km pour β = 60°', fn: 'GLPower.eclipseMinutes', args: [500, 60], expect: { value: 21.8, tol: 0.05 }, unit: 'min', digits: 2, why: 'R5 § 5.6' },
      { name: 'Aucune ombre au-delà de β = 68,0°', fn: 'GLPower.betaStarDeg', args: [500], expect: { value: 68.0, tol: 0.05 }, unit: '°', digits: 2, why: 'plan § 7.2' },
      { name: 'Batterie pour 36 min d’ombre à 2 W, DoD 20 %', fn: 'GLPower.batteryForEclipse', args: [2, 36, 0.2, 1], expect: { value: 6.0, tol: 1e-9 }, unit: 'Wh', digits: 2, why: 'R5 § 9.2' },
      { name: 'FLEUVE 1U : production par orbite', fn: 'GLPower.budget', args: [FLEUVE_POWER], pick: 'producedWh', expect: { value: 3.63, tol: 0.01 }, unit: 'Wh', digits: 2, why: 'R4b § 3.7' },
      { name: 'FLEUVE 1U : rapport production / consommation', fn: 'GLPower.budget', args: [FLEUVE_POWER], pick: 'ratio', expect: { value: 2.05, tol: 0.02 }, unit: '', digits: 2, why: 'R4b § 3.7' },
      { name: 'FLEUVE 1U : énergie tirée pendant une ombre', fn: 'GLPower.budget', args: [FLEUVE_POWER], pick: 'eclipseDrawWh', expect: { value: 0.67, tol: 0.01 }, unit: 'Wh', digits: 2, why: 'R4b § 3.7' },
    ],
    limits: ['Non-régression : en culbute, β = 0 et rendements de 1, la chronologie est celle de GLEnergie.simulate à 10⁻⁹ près (test unitaire).', 'Sans série β (GLOrbitGeo absent), le pire cas de l’année est β = 0 et la fiche le dit.'],
    refs: refs(['smad', 'nasasoa', 'kopp', 'azur', 'r4b', 'r5']), related: ['orbitgeo', 'thermal', 'missionsim'],
  });

  add({
    id: 'linkbudget', title: 'Bilan de liaison', global: 'GLLink', file: 'src/assets/js/core/linkbudget.js', test: 'tests/unit/linkbudget.test.js',
    wave: 'V1', status: 'livré',
    lead: 'Le bilan ligne par ligne d’une liaison radio, descente ou montée : PIRE, pertes, G/T, Eb/N0 et marge, l’élévation où la liaison se ferme et le volume de données reçu pendant un passage.',
    api: [
      { sig: 'budget(params, elDeg, hKm)', ret: '{ lines, eirpDbw, dKm, fsplDb, gtDbK, cn0, ebn0, margin, verdict }', what: 'bilan ligne par ligne' },
      { sig: 'marginCurve(params, hKm, stepDeg)', ret: '[{ el, margin }]', what: 'marge de 0 à 90°' },
      { sig: 'minElevation(params, hKm)', ret: 'degrés ou null', what: 'élévation minimale où la marge est positive' },
      { sig: 'volumePerPass(params, pass, hKm)', ret: '{ bytes, seconds, durationS }', what: 'octets reçus pendant un passage' },
      { sig: 'volumePerDay(params, passes, hKm, days, minElDeg)', ret: 'octets par jour', what: 'somme sur les passages simulés' },
      { sig: 'PRESETS.uhf1A, PRESETS.uplinkFleuve', ret: 'paramètres', what: 'hypothèses de 1A (SunuGround § 19) et de la montée de FLEUVE (R4b § 3.7)' },
    ],
    formulas: [
      { title: 'Chaîne du bilan', lines: ['PIRE = P_tx + G_tx − L_tx', 'L_fs = 20 log d(km) + 20 log f(MHz) + 32,44', 'G/T = G_rx − 10 log T_sys', 'C/N0 = PIRE − L_fs − L_atm − L_pol − L_point + G/T + 228,6', 'Eb/N0 = C/N0 − 10 log R_b', 'marge = Eb/N0 − Eb/N0 requis − marge système'], ref: 'smad' },
      { title: 'Géométrie d’un passage', lines: ['cos λ = cos λ_min · cos(ω t), ω = v / (R + h)'], where: [['λ', 'angle au centre de la Terre entre la station et le satellite']], note: 'Rotation de la Terre négligée pendant le passage.', ref: 'smad' },
      { title: 'Volume par passage', lines: ['V = ∫ R_b · [marge(el(t)) ≥ 0] dt'] },
    ],
    domain: ['liaisons en visibilité directe, d’environ 100 MHz à quelques GHz, en orbite basse', 'pertes atmosphériques, de polarisation et de pointage saisies, pas modélisées (ni pluie, ni scintillation)', 'Terre sphérique, orbite circulaire'],
    outside: 'Les puissances, gains et températures de bruit sont des hypothèses écrites dans le dossier ou dans les préréglages, jamais des faits.',
    constants: [{ name: 'k', value: '−228,6 dBW/K/Hz', ref: 'codata' }],
    live: [{ label: 'Élévation minimale de 1A, antenne fixe en ville, 500 km', fn: 'GLLink.minElevation', args: [UHF1A, 500], unit: '°', digits: 1 }],
    tests: [
      { name: 'Marge de 1A à 10°, antenne fixe en ville', fn: 'GLLink.budget', args: [UHF1A, 10, 500], pick: 'margin', expect: { value: -4.6, tol: 0.05 }, unit: 'dB', digits: 2, why: 'plan § 7.2' },
      { name: 'Marge de 1A à 30°', fn: 'GLLink.budget', args: [UHF1A, 30, 500], pick: 'margin', expect: { value: 4.3, tol: 0.05 }, unit: 'dB', digits: 2, why: 'plan § 7.2' },
      { name: 'Marge de 1A à 90°', fn: 'GLLink.budget', args: [UHF1A, 90, 500], pick: 'margin', expect: { value: 11.0, tol: 0.05 }, unit: 'dB', digits: 2, why: 'plan § 7.2' },
      { name: 'Élévation minimale, antenne fixe en ville (figée sur physics.minElevationForLink)', fn: 'GLLink.minElevation', args: [UHF1A, 500], expect: { value: 19.01, tol: 0.01 }, unit: '°', digits: 2, why: 'plan § 7.2 : une seule valeur affichée, celle du moteur' },
      { name: 'Montée de FLEUVE : Eb/N0 à 10°', fn: 'GLLink.budget', args: [UPFLEUVE, 10, 500], pick: 'ebn0', expect: { value: 17.4, tol: 0.05 }, unit: 'dB', digits: 2, why: 'R4b § 3.7' },
      { name: 'Montée de FLEUVE : marge', fn: 'GLLink.budget', args: [UPFLEUVE, 10, 500], pick: 'margin', expect: { value: 2.4, tol: 0.05 }, unit: 'dB', digits: 2, why: 'R4b § 3.7' },
      { name: 'Passage zénithal au-dessus de 10°, liaison toujours fermée, 2 400 bit/s', fn: 'GLLink.volumePerPass', args: [Object.assign({}, UHF1A, { rxAnt: 'yagi', env: 'quiet' }), { maxElDeg: 90, minElDeg: 10 }, 500], pick: 'bytes', scale: 0.001, expect: { value: 133, tol: 0.5 }, unit: 'ko', digits: 1, why: 'R4b § 3.15' },
    ],
    limits: ['Avec les hypothèses de 1A, le moteur redonne physics.linkBudget à 10⁻⁹ près à toutes les élévations (test unitaire).', 'Les seuils de 1A à 504 km (11,8° au calme, 19,1° en ville) sont aussi rejoués par le test.'],
    refs: refs(['smad', 'nasasoa', 'sunuground', 'codata', 'r4b', 'r5']), related: ['mission', 'missionsim'],
  });

  add({
    id: 'thermal', title: 'Thermique simplifiée', global: 'GLThermal', file: 'src/assets/js/core/thermal.js', test: 'tests/unit/thermal.test.js',
    wave: 'V2', status: 'livré',
    lead: 'La température d’un petit satellite vu comme un ou deux blocs : équilibre au soleil et à l’ombre, puis l’oscillation réelle sur une orbite, que la capacité thermique amortit.',
    api: [
      { sig: 'steady(params, "hot" | "cold")', ret: '{ K, C, q }', what: 'équilibre au soleil ou à l’ombre' },
      { sig: 'transient(params, sunlitFn, durationS, dtS)', ret: '{ samples, minC, maxC, endC }', what: 'température au fil du temps (Runge-Kutta 4)' },
      { sig: 'twoNode(params, G, sunlitFn?, durationS?, dtS?)', ret: 'équilibres ou chronologie corps + batterie', what: 'deux nœuds reliés par une conductance' },
      { sig: 'timeConstantS(params, TK)', ret: 's', what: 'constante de temps' },
      { sig: 'orbitSunlitFn(hKm, betaDeg)', ret: 'fonction t → 0 ou 1', what: 'lumière et ombre sur l’orbite' },
    ],
    formulas: [
      { title: 'Bilan d’un nœud', lines: ['m c dT/dt = α S A_s · lumière + α a S F A_s cos z · lumière + ε q_IR F A_s + Q_int − ε σ A T⁴', 'F = (R / (R + h))²', 'q_IR = σ · 254⁴ = 236 W/m²'], where: [['α, ε', 'absorptivité solaire et émissivité infrarouge, saisies'], ['A_s', 'surface tournée vers chaque source (A / 4 par défaut, théorème de Cauchy)'], ['a', 'albédo de Bond de la Terre'], ['F', 'facteur de vue simplifié de la Terre']], ref: 'gilmore' },
      { title: 'Constante de temps', lines: ['τ = m c / (4 ε σ A T³)'], ref: 'gilmore' },
    ],
    domain: ['ordre de grandeur pour un petit satellite à une (ou deux) températures', 'aucun gradient interne, aucune orientation face par face', 'albédo pris sous le point subsolaire (cos z = 1) sauf saisie', 'ombre cylindrique'],
    outside: 'L’équilibre à l’ombre (−91 °C pour un 1U) n’est jamais atteint en vrai, parce que l’ombre ne dure que 36 min : c’est le transitoire qui compte.',
    constants: [{ name: 'σ', value: '5,670 374 419 × 10⁻⁸ W m⁻² K⁻⁴', ref: 'codata' }, { name: 'albédo de Bond', value: '0,294', ref: 'earthfact' }, { name: 'corps noir de la Terre', value: '254,0 K', ref: 'earthfact' }],
    live: [{ label: 'Facteur de vue à 500 km', fn: 'GLThermal.viewFactor', args: [500], digits: 3 }],
    tests: [
      { name: '1U au soleil à 500 km (α 0,9, ε 0,85, 0,6 W)', fn: 'GLThermal.steady', args: [ONE_U_THERMAL, 'hot'], pick: 'C', expect: { value: 35.4, tol: 0.5 }, unit: '°C', digits: 1, why: 'R5 § 9.3, valeur de non-régression (hypothèses H)' },
      { name: 'Même 1U à l’équilibre dans l’ombre', fn: 'GLThermal.steady', args: [ONE_U_THERMAL, 'cold'], pick: 'C', expect: { value: -91, tol: 0.5 }, unit: '°C', digits: 1, why: 'R5 § 5.7' },
      { name: 'Facteur de vue à 500 km', fn: 'GLThermal.viewFactor', args: [500], expect: { value: 0.860, tol: 0.0005 }, digits: 3, why: 'R5 § 9.3' },
    ],
    limits: ['Les tests vérifient aussi : équilibre sans Soleil ni Terre = (Q_int / ε σ A)^¼ ; convergence du transitoire ; amplitude qui diminue quand m c augmente.'],
    refs: refs(['gilmore', 'smad', 'nasasoa', 'earthfact', 'codata', 'r5']), related: ['power', 'missionsim'],
  });

  add({
    id: 'adcs', title: 'Contrôle d’attitude', global: 'GLAdcs', file: 'src/assets/js/core/adcs.js', test: 'tests/unit/adcs.test.js',
    wave: 'V2', status: 'livré',
    lead: 'Les couples qui font tourner un satellite malgré lui, ce qu’une roue ou un magnéto-coupleur doit compenser, le temps pour arrêter une culbute, et ce que le pointage coûte en erreur au sol et en flou d’image.',
    api: [
      { sig: 'gravityGradientTorque(hKm, Imax, Imin, thetaDeg)', ret: 'N m', what: 'gradient de gravité' },
      { sig: 'aeroTorque(rho, vKms, Cd, A, armM)', ret: 'N m', what: 'traînée' },
      { sig: 'solarTorque(A, q, phiDeg, armM)', ret: 'N m', what: 'pression de radiation solaire' },
      { sig: 'magneticTorque(dipoleAm2, hKm, latDeg)', ret: 'N m', what: 'dipôle résiduel' },
      { sig: 'wheelMomentum(T, periodS)', ret: 'N m s', what: 'moment cinétique à stocker par orbite' },
      { sig: 'detumbleTimeS(omega0, k, B, { inertiaKgM2, omegaEnd })', ret: 's', what: 'B-dot, ordre de grandeur' },
      { sig: 'geolocationErrorKm(hKm, errDeg)', ret: 'km', what: 'erreur au sol' },
      { sig: 'smearPx(hKm, exposureMs, gsdM)', ret: 'pixels', what: 'flou de bougé' },
      { sig: 'disturbances(s), pointingCheck(s)', ret: 'bilan', what: 'somme des couples, roue, dipôle ; vérification du pointage' },
    ],
    formulas: [
      { title: 'Couples de perturbation (pire cas)', lines: ['T_g = 3 μ / (2 r³) · |I_z − I_y| · sin 2θ', 'T_a = ½ ρ v² C_d A · bras', 'T_s = (S / c) A (1 + q) cos φ · bras', 'T_m = D · B, B = B₀ (R / r)³ √(1 + 3 sin² λ)'], ref: 'smad3' },
      { title: 'Dimensionnement', lines: ['h = T · (P / 4) · 0,707', 'D = T / B'], ref: 'smad3' },
      { title: 'B-dot simplifié', lines: ['ω(t) = ω₀ e^(−t/τ), τ = I / (k B²)'], note: 'Ordre de grandeur seulement.', ref: 'smad' },
      { title: 'Pointage', lines: ['erreur au sol = h · tan e', 'flou = v_sol · t / GSD, v_sol = v R / (R + h)'] },
    ],
    domain: ['dimensionnement préliminaire, pire cas (couples alignés)', 'Terre dipolaire, latitude magnétique approchée par la latitude', 'orbite circulaire', 'densité de l’air fournie en entrée (par exemple GLLifetime.density)'],
    outside: 'GaindéSat-1A n’avait pas de contrôle d’attitude : sa caméra servait de démonstration. Une caméra fine sans contrôle d’attitude déclenche une alerte dans l’Atelier.',
    constants: [{ name: 'B₀', value: '29 806 nT (IGRF-13, 2020)', ref: 'igrf' }, { name: 'S', value: '1 361 W/m²', ref: 'kopp' }],
    live: [{ label: 'Vitesse du point sous le satellite à 500 km', fn: 'GLAdcs.groundSpeedKms', args: [500], unit: 'km/s', digits: 2 }],
    tests: [
      { name: 'Erreur au sol pour 1° de pointage à 500 km', fn: 'GLAdcs.geolocationErrorKm', args: [500, 1], expect: { value: 8.7, tol: 0.05 }, unit: 'km', digits: 2, why: 'R5 § 5.8' },
      { name: 'Vitesse au sol à 500 km', fn: 'GLAdcs.groundSpeedKms', args: [500], expect: { value: 7.06, tol: 0.05 }, unit: 'km/s', digits: 2, why: 'R5 § 9.4' },
      { name: 'Gradient de gravité nul à θ = 0', fn: 'GLAdcs.gravityGradientTorque', args: [500, 0.02, 0.01, 0], expect: { value: 0, tol: 1e-20 }, unit: 'N m', why: 'R5 § 9.4' },
      { name: 'Flou nul à pose nulle', fn: 'GLAdcs.smearPx', args: [500, 0, 20], expect: { value: 0, tol: 1e-12 }, unit: 'px', why: 'R5 § 9.4' },
      { name: 'Champ du dipôle au sol, à l’équateur', fn: 'GLAdcs.fieldT', args: [0, 0], scale: 1e9, expect: { value: 29806, tol: 1 }, unit: 'nT', digits: 0, why: 'IGRF-13' },
    ],
    limits: ['Les tests vérifient aussi la décroissance en 1/r³ et le facteur 2 entre le pôle et l’équateur.'],
    refs: refs(['smad3', 'smad', 'nasasoa', 'igrf', 'kopp', 'r5']), related: ['power'],
  });

  add({
    id: 'risk', title: 'Matrice de risques', global: 'GLRisk', file: 'src/assets/js/core/risk.js', test: 'tests/unit/risk.test.js',
    wave: 'V2', status: 'livré',
    lead: 'Le registre des risques d’une mission : vraisemblance et gravité de 1 à 5, score, matrice 5 × 5, risques les plus forts et lien vers une panne qu’on peut jouer dans la simulation.',
    api: [
      { sig: 'score(risk)', ret: '1 à 25', what: 'L × C' }, { sig: 'classOf(score, thresholds?)', ret: 'low | medium | high', what: 'classe' },
      { sig: 'matrix(risks)', ret: '{ cells[L-1][C-1], count }', what: 'matrice 5 × 5' }, { sig: 'top(risks, n)', ret: 'liste', what: 'risques les plus forts' },
      { sig: 'summary(risks)', ret: '{ maxScore, counts, playable }', what: 'métrique riskMaxScore des exigences' }, { sig: 'validate(risk)', ret: 'liste de problèmes', what: 'contrôle de saisie' },
    ],
    formulas: [{ title: 'Score', lines: ['score = L × C', 'faible ≤ 4 < moyen ≤ 12 < fort'], note: 'Les seuils sont un choix du site (hypothèse), modifiables.', ref: 'ecss80' }],
    domain: ['jugements de l’utilisateur : aucun taux de défaillance n’est inventé'],
    outside: 'Un risque hors simulation (récepteurs non distribués, chaîne d’alerte humaine) reste dans le registre sans panne associée.',
    tests: [
      { name: 'Score maximal', fn: 'GLRisk.score', args: [{ L: 5, C: 5 }], expect: { value: 25, tol: 0 }, why: 'R5 § 9.8 : bornes 1 à 25' },
      { name: 'Score minimal', fn: 'GLRisk.score', args: [{ L: 1, C: 1 }], expect: { value: 1, tol: 0 }, why: 'R5 § 9.8' },
      { name: 'Classe d’un score de 12', fn: 'GLRisk.classOf', args: [12], expect: { equals: 'medium' }, why: 'seuils du site' },
    ],
    refs: refs(['ecss80', 'r4b', 'r5']), related: ['missionsim', 'cost'],
  });

  add({
    id: 'cost', title: 'Coût en ordre de grandeur', global: 'GLCost', file: 'src/assets/js/core/cost.js', test: 'tests/unit/cost.test.js',
    wave: 'V2', status: 'livré',
    lead: 'Le total d’une mission ligne par ligne, sans aucun prix inventé : une ligne sans prix saisi ni source reste « à chiffrer » et le total le dit.',
    api: [
      { sig: 'total(lines, { currency, rates })', ret: '{ total, partial, missing, unconverted, byWbs }', what: 'total et lignes à chiffrer' },
      { sig: 'convert(amount, from, to, rates?)', ret: 'montant ou null', what: 'FCFA ↔ euro à parité fixe ; autre devise seulement avec un taux saisi' },
      { sig: 'perUseful(total, usefulPerYear, years)', ret: 'coût par produit utile ou null', what: 'seulement si le coût est complet' },
      { sig: 'rideshareUsd(massKg)', ret: 'USD', what: 'prix d’entrée du covoiturage SpaceX vers l’orbite héliosynchrone' },
      { sig: 'ANCHORS, WBS, orderOfMagnitude(x)', ret: '', what: 'points d’ancrage sourcés, découpage, arrondi' },
    ],
    formulas: [
      { title: 'Total', lines: ['total = Σ quantité × prix unitaire × taux', 'partiel si une ligne n’a pas de prix ou pas de taux'] },
      { title: 'Efficacité', lines: ['coût par produit utile = total / (produits par an × années)'] },
    ],
    domain: ['ordre de grandeur', 'découpage d’une mission de petit satellite : plateforme, charge utile, intégration et essais, lancement, sol, opérations, formation, réserve'],
    outside: 'Quatre satellites ne coûtent pas quatre fois GaindéSat-1A (formation et centre de contrôle déjà payés), mais le rapport exact n’est pas connu : le moteur ne l’extrapole pas. Le prix d’une place de 1U n’est pas publié.',
    constants: [{ name: '1 €', value: '655,957 FCFA', ref: 'parite' }, { name: 'GaindéSat-1A', value: 'environ 700 millions de FCFA', ref: 'finmission' }, { name: 'covoiturage SpaceX (SSO)', value: '350 000 $ jusqu’à 50 kg, puis 7 000 $/kg', ref: 'rideshare' }],
    tests: [
      { name: '1 € en FCFA', fn: 'GLCost.convert', args: [1, 'EUR', 'XOF'], expect: { value: 655.957, tol: 1e-9 }, unit: 'FCFA', digits: 3, why: 'parité fixe' },
      { name: 'Une ligne sans prix rend le total partiel', fn: 'GLCost.total', args: [[{ label: 'Plateforme' }, { label: 'Station', unitPrice: 1, src: 'user' }]], pick: 'partial', expect: { equals: true }, why: 'R5 § 9.8' },
      { name: 'Covoiturage d’un CubeSat de 2 kg (prix d’entrée)', fn: 'GLCost.rideshareUsd', args: [2], expect: { value: 350000, tol: 0 }, unit: '$', digits: 0, why: 'R4b § 3.12' },
    ],
    refs: refs(['smad', 'parite', 'finmission', 'rideshare', 'r4b', 'r5']), related: ['impact', 'risk'],
  });

  add({
    id: 'impact', title: 'Chaîne d’impact', global: 'GLImpact', file: 'src/assets/js/core/impact.js', test: 'tests/unit/impact.test.js',
    wave: 'V2', status: 'livré',
    lead: 'De la donnée produite au résultat attendu : chaque maillon a un indicateur calculé ou sourcé, et le dernier maillon, l’impact, n’est jamais calculé : il est attendu, pas mesuré.',
    api: [
      { sig: 'chain(doc)', ret: '{ label, links, final }', what: 'maillons sortie → résultat → impact' },
      { sig: 'delays(times, first, second)', ret: '{ mean, median, max, unserved }', what: 'attente d’une donnée : premier contact puis second' },
      { sig: 'alertLatency(accessStation, accessZone, opts)', ret: '{ meanMin, medianMin, maxMin }', what: 'délai d’alerte' },
      { sig: 'stationsReceivedPct(received, total)', ret: '%', what: 'part des stations reçues' },
      { sig: 'usefulRevisit(revisitH, clearSkyProb)', ret: 'h', what: 'revisite utile avec les nuages' },
      { sig: 'indicators(summary, doc), compareBaseline(indicators, baseline)', ret: 'listes', what: 'catalogue fermé ; comparaison à une référence sourcée seulement' },
    ],
    formulas: [
      { title: 'Délai d’une donnée', lines: ['délai = (prochain contact du 1er maillon) puis (prochain contact du 2e) − instant de la mesure', 'délai = 0 si les deux sont en vue en même temps (relais transparent)'] },
      { title: 'Revisite utile', lines: ['revisite utile = revisite / p(ciel clair)'], where: [['p', 'probabilité de ciel clair, saisie ou sourcée']] },
    ],
    domain: ['fenêtres de contact fournies par la simulation (GLMissionSim, GLOrbitGeo)', 'le dernier maillon (vies sauvées, récoltes) n’est jamais calculé'],
    outside: 'Pour un projet imaginé, la chaîne porte toujours « Impact attendu » ; il faudrait une étude de terrain pour mesurer l’impact.',
    tests: [
      { name: 'Relevés horaires envoyés à 8 h, 12 h et 18 h : délai médian', fn: 'GLImpact.delays', args: [[0, 3600, 7200, 10800, 14400, 18000, 21600, 25200, 28800, 32400, 36000, 39600, 43200, 46800, 50400, 54000, 57600, 61200, 64800, 68400, 72000, 75600, 79200, 82800], [{ start: 28800, end: 28800 }, { start: 43200, end: 43200 }, { start: 64800, end: 64800 }, { start: 115200, end: 115200 }]], pick: 'median', scale: 1 / 3600, expect: { value: 3.5, tol: 1e-9 }, unit: 'h', digits: 2, why: 'référence FLEUVE, R4b § 3.11 (3 envois par jour en crue, OMVS)' },
      { name: 'Part des stations reçues, 42 sur 56', fn: 'GLImpact.stationsReceivedPct', args: [42, 56], expect: { value: 75, tol: 1e-9 }, unit: '%', digits: 0, why: 'plan § 7.2' },
      { name: 'Revisite utile de 24 h avec une chance sur deux de ciel clair', fn: 'GLImpact.usefulRevisit', args: [24, 0.5], expect: { value: 48, tol: 1e-9 }, unit: 'h', digits: 0, why: 'R5 § 9.10' },
    ],
    refs: refs(['oecd', 'omvs', 'r4b', 'r5']), related: ['missionsim', 'cost', 'requirements'],
  });
})(typeof self !== 'undefined' ? self : this);
