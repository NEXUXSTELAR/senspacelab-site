/* SenSpaceLab v7 — window.GL_METHODES : the "Méthode" sheets of the pure engines (page methode.html?m=<id>, lot B).
 * Owner: lot B1 (this file). Lot B2 adds its engines in data/methodes-b2.js with GL_METHODES.add({ … }) (or by
 * writing GL_METHODES.engines[id] directly), loaded after this file.
 *
 * SCHEMA of one engine sheet (every field optional except id, title, global, file):
 * {
 *   id: 'orbitgeo',                      // value of ?m=
 *   title: 'Géométrie d’orbite',         // page title (French)
 *   global: 'GLOrbitGeo', file: 'src/assets/js/core/orbitgeo.js', test: 'tests/unit/orbitgeo.test.js',
 *   wave: 'V1' | 'V2', status: 'livré' | 'en cours',
 *   lead: 'One or two sentences: what the engine computes, for whom.',
 *   api: [{ sig: 'betaAngle(raanDeg, incDeg, tMs)', ret: 'degrés', what: '…' }],
 *   formulas: [{ title: '…', lines: ['β = asin(…)'], where: [['β', 'angle entre le plan de l’orbite et la direction du Soleil']], note: '…', ref: 'meeus' }],
 *   domain: ['orbite circulaire', …], outside: 'What the engine says or does out of its domain.',
 *   constants: [{ name: 'μ⊕', value: '398 600,4418 km³/s²', ref: 'wgs84' }],   // sourced constants only, value as text
 *   live: [{ label: 'Période à 504 km', fn: 'GLPhysics.period', args: [504], scale: 1/60, unit: 'min', digits: 2, pick: 'key.path' }],
 *        // computed IN THE BROWSER by the engine when the page opens: the page never shows a hand-written result
 *   tests: [{ name: 'Sentinel-2 à 14° N', fn: 'GLMission.revisitDays', args: [786, 290, 14.15, 1], pick: null, scale: 1,
 *             expect: { min: 9, max: 10.5 } | { value: 94.70, tol: 0.01 } | { equals: true }, unit: 'j', digits: 2, why: '…' }],
 *        // the page re-runs each test with the engine loaded in the page and shows "attendu / obtenu / tient"
 *   limits: ['…'], refs: { meeus: { label, publisher, date, url, opened, note } }, related: ['mission', 'missionsim']
 * }
 * fn is a dotted path from window ('GLMission.constellationGaps'). args are passed as written, except objects with one of the keys
 * $fn ({ $fn: 'GLDecay.series', args: […] }: nested call), $global ({ $global: 'GL_TLES' }: a global) or $place ({ $place: 'bakel' }:
 * GLMission.place). pick is a dotted path in the result; a segment ending with () calls a method ('summary().maxGapH'),
 * 'last' is the last item of an array; sci: true writes the value in scientific notation.
 */
(function (root) {
  'use strict';
  const M = root.GL_METHODES || { version: 7, engines: {}, order: [] };
  M.add = function (sheet) {
    if (!sheet || !sheet.id) return;
    M.engines[sheet.id] = sheet;
    if (M.order.indexOf(sheet.id) < 0) M.order.push(sheet.id);
  };
  root.GL_METHODES = M;
})(typeof self !== 'undefined' ? self : this);

/* ---------------------------------------------------------------- the sheets of lot B1 */
(function (root) {
  'use strict';
  const M = root.GL_METHODES;
  const RIVER = ['saintlouis', 'podor', 'matam', 'bakel', 'kedougou'];
  const TLE_SERIES = { $fn: 'GLDecay.series', args: [{ $global: 'GL_TLES' }] };
  const FLEUVE = { $fn: 'GLMission.fromPreset', args: ['fleuve'] };
  const REFS = {
    wgs84: { label: 'World Geodetic System 1984 (GM et rayon équatorial)', publisher: 'NGA, NGA.STND.0036', date: '2014', url: 'https://earth-info.nga.mil/', opened: '', note: 'Constantes déjà utilisées par physics.js depuis la v1 du site.' },
    egm96: { label: 'Modèle de gravité EGM96 (coefficient J2)', publisher: 'NASA GSFC et NIMA', date: '1998', url: 'https://cddis.nasa.gov/926/egm96/', opened: '', note: 'J2 = 1,08262668 × 10⁻³, constante de mission.js depuis la v6.' },
    meeus: { label: 'Astronomical Algorithms, 2e édition (chap. 12, 25 et 28)', publisher: 'J. Meeus, Willmann-Bell', date: '1998', url: '', opened: '', note: 'Manuel. Temps sidéral (éq. 12.4), position du Soleil, équation du temps. Non ouvert dans cette session.' },
    noaa: { label: 'NOAA Solar Calculator, détail des calculs', publisher: 'NOAA Global Monitoring Laboratory', date: '', url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html', opened: '', note: 'Algorithme déjà repris par sky.js, puis par orbitgeo.js ; un test vérifie que les deux donnent le même Soleil.' },
    vallado: { label: 'Fundamentals of Astrodynamics and Applications, 4e édition', publisher: 'D. A. Vallado, Microcosm Press', date: '2013', url: '', opened: '', note: 'Manuel. Angle β, dérive J2 du nœud et taux séculaires (période nodale). Non ouvert dans cette session, à recouper.' },
    walker: { label: 'Satellite constellations', publisher: 'J. G. Walker, Journal of the British Interplanetary Society 37', date: '1984', url: '', opened: '', note: 'Motif delta t/p/f. Non ouvert dans cette session.' },
    sws: { label: 'Satellite Orbital Decay Calculations (mise à jour R. Panwar)', publisher: 'IPS Radio and Space Services, Australian Space Weather Services', date: '', url: 'https://www.sws.bom.gov.au/Category/Educational/Space%20Weather/Space%20Weather%20Effects/SatelliteOrbitalDecayCalculations.pdf', opened: '2026-12-04', note: 'Formules de densité et de dP/dt, domaine 180-500 km, rentrée à 180 km, incertitude d’environ 10 % (ouvert par le rapport R5).' },
    celestrak: { label: 'Éléments orbitaux (TLE) publics de GaindéSat-1A, NORAD 60529', publisher: 'CelesTrak', date: '2024-08-29 → 2026-01-21', url: 'https://celestrak.org/', opened: '', note: '280 TLE embarqués dans data/mission_data.js (window.GL_TLES).' },
    sentiwiki: { label: 'Sentinel-2, orbite et revisite', publisher: 'ESA, SentiWiki', date: '', url: 'https://sentiwiki.copernicus.eu/web/s2-mission', opened: '', note: 'Revisite de 10 jours à l’équateur avec un satellite ; cycle de 143 orbites en 10 jours. Cité par le rapport R4b, non rouvert dans cette session.' },
    cds: { label: 'CubeSat Design Specification, rév. 14.1', publisher: 'Cal Poly', date: '2022', url: 'https://www.cubesat.org/cubesatinfo', opened: '', note: 'Masses maximales 1U, 3U, 6U (déjà sur sources.html).' },
    r4b: { label: 'Rapport R4b, neuf missions à vrai impact (§ 3.5, § 3.7, § 11.3)', publisher: 'SenSpaceLab, docs/v7/R4b_missions_impact.md', date: '2026-12-04', url: '', opened: '', note: 'Calculs faits hors moteur, devenus les valeurs attendues des tests.' },
    r5: { label: 'Rapport R5, le Studio de mission (§ 5, § 6, § 9)', publisher: 'SenSpaceLab, docs/v7/R5_studio_conception.md', date: '2026-12-04', url: '', opened: '', note: 'Spécification des moteurs et valeurs vérifiées en exécutant (r5calc.js).' },
    plan: { label: 'Plan de refonte v7, § 7.2 (valeurs de référence des moteurs)', publisher: 'SenSpaceLab, docs/11_refonte_v7.md', date: '2026-12-04', url: '', opened: '', note: 'Liste des valeurs que les tests doivent rejouer.' },
    mulberry: { label: 'mulberry32, générateur pseudo-aléatoire à 32 bits', publisher: 'T. Ettinger (domaine public)', date: '2017', url: 'https://gist.github.com/tommyettinger/46a874533244883189143505d203312c', opened: '', note: 'Seule source de hasard des moteurs : même graine, même journal. Page non ouverte dans cette session.' },
  };

  M.add({
    id: 'mission', title: 'Conception de mission', global: 'GLMission', file: 'src/assets/js/core/mission.js', test: 'tests/unit/mission.test.js', wave: 'V1', status: 'livré',
    lead: 'Le moteur de l’Atelier : orbite héliosynchrone, passages au-dessus des stations, énergie, liaison, données, image et durée de vie qualitative d’un projet ; en v7, la revisite d’un imageur, l’attente entre deux contacts d’une constellation et la liaison montante d’un capteur au sol.',
    api: [
      { sig: 'evaluate(design, tles, { days })', ret: '{ checks, energy, link, cam, life… }', what: 'évaluation statique d’un projet (vérifications ok, limite, échec)' },
      { sig: 'ssoInclination(hKm)', ret: 'degrés', what: 'inclinaison héliosynchrone d’une orbite circulaire' },
      { sig: 'simulatePasses({ hKm, incDeg, stations, days, stepS })', ret: '{ passes, passesPerDay, minutesPerDay, maxGapH }', what: 'passages au-dessus des stations, Terre qui tourne' },
      { sig: 'revisitDays(hKm, swathKm, latDeg, dirs)', ret: 'jours', what: 'revisite moyenne d’un imageur (v7)' },
      { sig: 'elevationForSwath(hKm, swathKm)', ret: 'degrés', what: 'élévation au bord d’une fauchée centrée sur le nadir (v7)' },
      { sig: 'constellationGaps({ hKm, incDeg, N, mode, dRaanDeg, targets, minEl, dayOnly })', ret: '{ maxGapH, meanGapH, contactsPerDay, minutesPerDay, dayOnly? }', what: 'attente maximale et moyenne entre deux contacts de N satellites (v7) ; dayOnly : true ou { ltanH, fromH, toH }, contacts de jour seulement (caméra optique, heure solaire locale de 6 h à 18 h, nœud descendant à 10 h 30 par défaut, hypothèse H)' },
      { sig: 'localSolarTimeH(lonDeg, tS, ltanH)', ret: 'heures (0 à 24)', what: 'heure solaire locale moyenne dans le repère de simulatePasses' },
      { sig: 'uplinkBudget({ el, hKm, txW, gtx, grx, fMHz, tsysK, rb, lossDb })', ret: '{ dKm, fsplDb, prxDbm, cn0, ebn0, need, margin }', what: 'liaison montante générique, capteur vers satellite (v7)' },
      { sig: 'circularPosition({ hKm, incDeg, raan0, u0 }, t)', ret: '{ x, y, z, lat, lon }', what: 'la propagation de simulatePasses, exportée (v7)' },
      { sig: 'PRESETS, fromPreset(id)', ret: 'projet', what: 'gabarits : 6 de la v6, plus fleuve, pikine, air, langue, feux' },
    ],
    formulas: [
      { title: 'Inclinaison héliosynchrone', lines: ['dΩ/dt = −(3/2) n J₂ (R/a)² cos i', 'cos i = −(2π / 365,2422 j) / ((3/2) n J₂ (R/a)²)'], where: [['n', 'mouvement moyen √(μ/a³)'], ['a', 'R + h, rayon de l’orbite'], ['J₂', 'aplatissement de la Terre']], ref: 'egm96' },
      { title: 'Revisite moyenne d’un imageur', lines: ['T_rev = 2π R cos φ / (n_rév · L · k)'], where: [['φ', 'latitude de la cible'], ['n_rév', 'tours par jour'], ['L', 'largeur de la fauchée (km)'], ['k', '1 pour une caméra (passages de jour), 2 pour un capteur thermique ou radio']], note: 'Moyenne géométrique : ni nuages, ni phasage de l’orbite.', ref: 'r4b' },
      { title: 'Élévation au bord d’une fauchée', lines: ['λ = (L/2) / R', 'tan e = (cos λ − R/(R + h)) / sin λ'], where: [['λ', 'angle au centre de la Terre'], ['e', 'élévation vue depuis la cible']] },
      { title: 'Attente entre deux contacts', lines: ['contacts = ∪ passages(satellite k, cibles), k = 1…N', 'attente maximale = max(début du contact suivant − fin du précédent)'], where: [['mode « plane »', 'N satellites déphasés de 360°/N dans un même plan'], ['mode « raan »', 'N plans dont les nœuds sont écartés de ΔΩ']], note: 'Un plan héliosynchrone repasse aux mêmes heures locales : seuls des plans d’heures différentes comblent le trou de la nuit.', ref: 'r4b' },
      { title: 'Liaison montante', lines: ['L_fs = 20 log d + 20 log f + 32,44', 'Eb/N0 = P + G_tx + G_rx − L_fs − L − 10 log(k T) − 10 log R_b', 'marge = Eb/N0 − (seuil + marge système)'], where: [['d', 'distance oblique (km)'], ['f', 'fréquence (MHz)'], ['k', 'constante de Boltzmann (−228,6 dBW/K/Hz)']], ref: 'r4b' },
    ],
    domain: ['orbite circulaire', 'Terre sphérique qui tourne', 'J₂ seul (dérive du nœud), pas de traînée', 'pas d’éclairement solaire dans simulatePasses : les passages de nuit comptent', 'énergie au pire cas β = 0, attitude moyennée', 'revisite moyenne sans nuages'],
    outside: 'La durée de vie n’est que qualitative ici (calée sur la chute réelle de 1A) ; au-dessus de la courbe de 1A, le moteur répond « au-dessus » sans chiffrer. Le chiffrage physique est celui de GLLifetime.',
    constants: [
      { name: 'μ⊕', value: '398 600,4418 km³/s²', ref: 'wgs84' }, { name: 'R⊕', value: '6 378,137 km', ref: 'wgs84' },
      { name: 'J₂', value: '1,08262668 × 10⁻³', ref: 'egm96' }, { name: 'ω⊕', value: '7,2921159 × 10⁻⁵ rad/s', ref: 'wgs84' },
      { name: 'Masse maximale 1U / 3U / 6U', value: '2 / 6 / 12 kg', ref: 'cds' },
    ],
    live: [
      { label: 'Inclinaison héliosynchrone à 550 km', fn: 'GLMission.ssoInclination', args: [550], unit: '°', digits: 2 },
      { label: 'Revisite moyenne de Sentinel-2 à 14° N, un satellite', fn: 'GLMission.revisitDays', args: [786, 290, 14, 1], unit: 'j', digits: 1 },
      { label: 'FLEUVE, attente maximale avec 4 plans écartés de 45° (Bakel)', fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 4, mode: 'raan', dRaanDeg: 45, target: 'bakel' }], pick: 'maxGapH', unit: 'h', digits: 1 },
      { label: 'FLEUVE, Eb/N0 de la liaison montante (250 mW, 300 bit/s, 10°)', fn: 'GLMission.uplinkBudget', args: [{ el: 10, hKm: 500, txW: 0.25, fMHz: 401.8, tsysK: 600, rb: 300 }], pick: 'ebn0', unit: 'dB', digits: 1 },
    ],
    tests: [
      { name: 'Sentinel-2 (786 km, fauchée de 290 km) à 14° N', fn: 'GLMission.revisitDays', args: [786, 290, 14, 1], expect: { min: 9, max: 10.5 }, unit: 'j', digits: 2, why: 'l’ESA annonce 10 jours à l’équateur avec un satellite' },
      { name: 'FLEUVE, un satellite, 5 points du fleuve', fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 1, targets: RIVER }], pick: 'maxGapH', expect: { value: 11.8, tol: 0.1 }, unit: 'h', digits: 2, why: 'R4b § 3.5' },
      { name: 'FLEUVE, 4 satellites dans un même plan', fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 4, mode: 'plane', targets: RIVER }], pick: 'maxGapH', expect: { value: 10.4, tol: 0.1 }, unit: 'h', digits: 2, why: 'R4b § 3.5 : le trou de la nuit demeure' },
      { name: 'FLEUVE, 4 plans écartés de 45°, Bakel', fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 4, mode: 'raan', dRaanDeg: 45, target: 'bakel' }], pick: 'maxGapH', expect: { value: 3.7, tol: 0.3 }, unit: 'h', digits: 2, why: 'R4b § 3.5' },
      { name: 'FLEUVE, Eb/N0 de la liaison montante', fn: 'GLMission.uplinkBudget', args: [{ el: 10, hKm: 500, txW: 0.25, fMHz: 401.8, tsysK: 600, rb: 300 }], pick: 'ebn0', expect: { value: 17.4, tol: 0.05 }, unit: 'dB', digits: 2, why: 'R4b § 3.7' },
      { name: 'FLEUVE, marge de la liaison montante', fn: 'GLMission.uplinkBudget', args: [{ el: 10, hKm: 500, txW: 0.25, fMHz: 401.8, tsysK: 600, rb: 300 }], pick: 'margin', expect: { value: 2.4, tol: 0.05 }, unit: 'dB', digits: 2, why: 'R4b § 3.7' },
      { name: 'FLEUVE, énergie produite par orbite (rapport 2,05)', fn: 'GLMission.evaluate', args: [FLEUVE, { $global: 'GL_TLES' }], pick: 'energy.producedWh', expect: { value: 3.63, tol: 0.01 }, unit: 'Wh', digits: 2, why: 'R4b § 3.7' },
    ],
    limits: ['Les 14 tests de la v6 restent verts : les fonctions existantes n’ont pas changé de comportement.', 'Les gabarits FLEUVE, PIKINE, AIR, LANGUE et FEUX s’ouvrent viables ; l’attente entre deux contacts y est jugée par GLReq sur les exigences de la mission, pas par evaluate.', 'LANGUE est la variante sobre (une image panchromatique par jour) : l’imageur à 4 bandes de R4b demande une liaison en bande S, que l’Atelier ne modélise pas encore.'],
    refs: REFS, related: ['orbitgeo', 'requirements', 'missionsim', 'linkbudget'],
  });

  M.add({
    id: 'orbitgeo', title: 'Géométrie d’orbite', global: 'GLOrbitGeo', file: 'src/assets/js/core/orbitgeo.js', test: 'tests/unit/orbitgeo.test.js', wave: 'V1', status: 'livré',
    lead: 'Où est le satellite à une date donnée, quand il voit une station ou une cible, sous quel angle il reçoit le Soleil au fil de l’année, et comment répartir une constellation : la géométrie dont partent l’énergie, la liaison et la simulation.',
    api: [
      { sig: 'facts(hKm, minEl)', ret: '{ periodMin, revsPerDay, speedKms, ssoIncDeg, eclipseMinBeta0, visibilityRadiusKm, slantRangeKm… }', what: 'les grandeurs d’une altitude, en un appel' },
      { sig: 'sun(tMs)', ret: '{ lambda, ra, dec, eot, vec }', what: 'Soleil apparent à une date' },
      { sig: 'gmst(tMs)', ret: 'degrés', what: 'temps sidéral de Greenwich' },
      { sig: 'betaAngle(raanDeg, incDeg, tMs)', ret: 'degrés', what: 'angle entre le plan de l’orbite et le Soleil' },
      { sig: 'raanForLtan(ltanH, tMs), ltanFromRaan(raanDeg, tMs)', ret: 'degrés, heures', what: 'heure locale du nœud ascendant' },
      { sig: 'betaSeries(orbit, t0Ms, days), betaRange(series)', ret: '[{ day, betaDeg, eclipseMin }]', what: 'β jour par jour avec la dérive J₂ du nœud' },
      { sig: 'stateAt(orbit, tMs), sunlit(eci, sunVec)', ret: '{ eci, ecef, lat, lon }, booléen', what: 'position datée, lumière ou ombre' },
      { sig: 'access({ orbit, targets, minEl | swathKm | maxOffNadirDeg, sunElMinDeg, days })', ret: '{ targets: [{ passes, passesPerDay, minutesPerDay, maxGapH }] }', what: 'passages au-dessus des stations et des cibles' },
      { sig: 'visibilityCircle(lat, lon, hKm, minEl)', ret: '[[lat, lon]]', what: 'cercle de visibilité d’une station' },
      { sig: 'swathFromOffNadir(hKm, offDeg)', ret: 'km', what: 'fauchée accessible en dépointant' },
      { sig: 'walker(t, p, f, base)', ret: '[{ plane, raanDeg, uDeg }]', what: 'motif de Walker t/p/f' },
      { sig: 'repeatTrack(hKm, incDeg, maxDays)', ret: '[{ days, revs, altKm }]', what: 'orbites à trace répétée proches' },
      { sig: 'constellationGaps(opts)', ret: '{ maxGapH, meanGapH }', what: 'le même moteur que GLMission.constellationGaps' },
    ],
    formulas: [
      { title: 'Période et vitesse', lines: ['T = 2π √(a³ / μ)', 'v = √(μ / a),  a = R + h'], where: [['μ', 'paramètre gravitationnel de la Terre'], ['h', 'altitude']], ref: 'wgs84' },
      { title: 'Rayon de visibilité et distance oblique', lines: ['λ = acos(R cos e / (R + h)) − e', 'rayon au sol = λ R', 'd = √((R + h)² − R² cos² e) − R sin e'], where: [['e', 'élévation minimale vue depuis le sol'], ['λ', 'demi-angle au centre de la Terre']] },
      { title: 'Angle β', lines: ['n̂ = (sin i sin Ω, −sin i cos Ω, cos i)', 'ŝ = (cos Γ, cos ε sin Γ, sin ε sin Γ)', 'β = asin(n̂ · ŝ)'], where: [['Ω', 'ascension droite du nœud ascendant'], ['Γ', 'longitude écliptique apparente du Soleil'], ['ε', 'obliquité de l’écliptique']], ref: 'vallado' },
      { title: 'Ombre selon β', lines: ['f = acos(√(h² + 2Rh) / ((R + h) cos β)) / π', 'pas d’ombre si β ≥ asin(R / (R + h))'], where: [['f', 'part de l’orbite dans l’ombre cylindrique']], ref: 'vallado' },
      { title: 'Heure locale du nœud', lines: ['Ω = α☉ + 15° × (LTAN − 12 h)'], where: [['α☉', 'ascension droite du Soleil vrai']], ref: 'noaa' },
      { title: 'Temps sidéral', lines: ['θ = 280,46061837° + 360,98564736629° × (JD − 2451545)'], where: [['JD', 'jour julien']], ref: 'meeus' },
      { title: 'Walker t/p/f', lines: ['Ω_k = Ω₀ + 360° k / p', 'u_kj = 360° j / s + 360° f k / t,  s = t / p'], where: [['t, p, f', 'satellites, plans, phasage']], ref: 'walker' },
      { title: 'Trace répétée', lines: ['k tours nodaux = d jours nodaux', 'jour nodal = 2π / (ω⊕ − dΩ/dt)'], where: [['k, d', 'tours et jours du cycle'], ['tour nodal', 'période corrigée des taux séculaires J₂']], ref: 'vallado' },
    ],
    domain: ['orbite circulaire', 'Terre sphérique', 'J₂ seul : dérive du nœud, pas de traînée ni d’autres harmoniques', 'ombre cylindrique, sans pénombre', 'Soleil apparent à environ 0,01° près'],
    outside: 'Une orbite elliptique, une altitude qui baisse ou une manœuvre sortent du modèle : la position dérive alors de la réalité au fil des jours. Pour GaindéSat-1A, le site utilise SGP4 sur les vrais TLE.',
    constants: [
      { name: 'μ⊕', value: '398 600,4418 km³/s²', ref: 'wgs84' }, { name: 'R⊕', value: '6 378,137 km', ref: 'wgs84' },
      { name: 'J₂', value: '1,08262668 × 10⁻³', ref: 'egm96' }, { name: 'Soleil', value: 'algorithme NOAA / Meeus', ref: 'noaa' },
    ],
    live: [
      { label: 'Période à 504 km', fn: 'GLOrbitGeo.facts', args: [504], pick: 'periodMin', unit: 'min', digits: 2 },
      { label: 'Tours par jour à 504 km', fn: 'GLOrbitGeo.facts', args: [504], pick: 'revsPerDay', unit: '', digits: 2 },
      { label: 'Rayon de visibilité à 10° depuis 500 km', fn: 'GLOrbitGeo.facts', args: [500], pick: 'visibilityRadiusKm', unit: 'km', digits: 0 },
      { label: 'Plus d’ombre au-delà de β =', fn: 'GLOrbitGeo.noShadowBeta', args: [500], unit: '°', digits: 1 },
    ],
    tests: [
      { name: 'Période à 504 km (GaindéSat-1A)', fn: 'GLOrbitGeo.facts', args: [504], pick: 'periodMin', expect: { value: 94.70, tol: 0.005 }, unit: 'min', digits: 3, why: 'plan § 7.2' },
      { name: 'Tours par jour à 504 km', fn: 'GLOrbitGeo.facts', args: [504], pick: 'revsPerDay', expect: { value: 15.21, tol: 0.005 }, unit: '', digits: 3, why: 'plan § 7.2' },
      { name: 'Héliosynchrone à 500 km', fn: 'GLOrbitGeo.facts', args: [500], pick: 'ssoIncDeg', expect: { value: 97.40, tol: 0.005 }, unit: '°', digits: 3, why: 'plan § 7.2' },
      { name: 'Héliosynchrone à 504 km', fn: 'GLOrbitGeo.facts', args: [504], pick: 'ssoIncDeg', expect: { value: 97.42, tol: 0.005 }, unit: '°', digits: 3, why: 'plan § 7.2' },
      { name: 'Héliosynchrone à 786 km (l’ESA publie 98,62° pour Sentinel-2)', fn: 'GLOrbitGeo.facts', args: [786], pick: 'ssoIncDeg', expect: { value: 98.54, tol: 0.005 }, unit: '°', digits: 3, why: 'plan § 7.2' },
      { name: 'Rayon de visibilité à 10° depuis 500 km', fn: 'GLOrbitGeo.facts', args: [500], pick: 'visibilityRadiusKm', expect: { value: 1564, tol: 0.5 }, unit: 'km', digits: 1, why: 'plan § 7.2' },
      { name: 'Rayon de visibilité à 10° depuis 504 km', fn: 'GLOrbitGeo.facts', args: [504], pick: 'visibilityRadiusKm', expect: { value: 1572, tol: 0.5 }, unit: 'km', digits: 1, why: 'plan § 7.2' },
      { name: 'Distance oblique à 10° depuis 500 km', fn: 'GLOrbitGeo.facts', args: [500], pick: 'slantRangeKm', expect: { value: 1695, tol: 0.5 }, unit: 'km', digits: 1, why: 'R4b § 3.7' },
      { name: 'Ombre à 500 km, β = 0', fn: 'GLOrbitGeo.eclipseMinutes', args: [500, 0], expect: { value: 35.8, tol: 0.1 }, unit: 'min', digits: 2, why: 'R5 § 9.1' },
      { name: 'β d’une orbite équatoriale le 21 juin 2027 = déclinaison du Soleil', fn: 'GLOrbitGeo.betaAngle', args: [123, 0, 1813579200000], expect: { value: 23.44, tol: 0.01 }, unit: '°', digits: 3, why: 'R5 § 9.1' },
      { name: 'Cycle de Sentinel-2 : 143 tours en 10 jours, altitude exacte', fn: 'GLOrbitGeo.repeatTrack', args: [786, null, 10], pick: 'last.altKm', expect: { value: 786, tol: 2 }, unit: 'km', digits: 1, why: 'cycle publié par l’ESA' },
    ],
    limits: ['access et simulatePasses donnent le même nombre de passages au-dessus de Dakar à un près sur 4 jours (test unitaire) : la seule différence est l’origine des longitudes (date réelle ou Terre figée).', 'L’inclinaison héliosynchrone calculée (98,54° à 786 km) s’écarte de la valeur publiée pour Sentinel-2 (98,62°) : J₂ seul et altitude moyenne ; c’est un exercice proposé, pas une erreur cachée.'],
    refs: REFS, related: ['mission', 'power', 'missionsim'],
  });

  M.add({
    id: 'lifetime', title: 'Durée de vie et rentrée', global: 'GLLifetime', file: 'src/assets/js/core/lifetime.js', test: 'tests/unit/lifetime.test.js', wave: 'V1', status: 'livré (affichage pour 1B en V2)',
    lead: 'Combien de temps un petit satellite reste en orbite avant de rentrer dans l’atmosphère, selon son altitude, sa surface rapportée à sa masse et l’activité du Soleil ; calé sur la vraie chute de GaindéSat-1A.',
    api: [
      { sig: 'density(hKm, f107, ap)', ret: 'kg/m³', what: 'densité de l’atmosphère' },
      { sig: 'decay({ h0Km, B, solar, dtS, maxDays, storms })', ret: '{ series, reentryDay, outOfDomain, uncertaintyDays }', what: 'courbe d’altitude jour par jour jusqu’à 180 km' },
      { sig: 'lifetimeDays(h0Km, B, f107, ap)', ret: 'jours', what: 'raccourci' },
      { sig: 'calibrateB(series, solar)', ret: '{ B, days }', what: 'coefficient balistique qui fait passer le modèle par les TLE réels' },
      { sig: 'compare(series, B, solar)', ret: '[{ day, realKm, modelKm }]', what: 'superposition réel / modèle' },
      { sig: 'SCENARIOS', ret: 'calme 70, moyen 110, fort 150, maximum 200', what: 'repères d’activité solaire (hypothèses)' },
    ],
    formulas: [
      { title: 'Densité (service australien de météo de l’espace)', lines: ['T = 900 + 2,5 (F10.7 − 70) + 1,5 Ap', 'm = 27 − 0,012 (h − 200)', 'H = T / m', 'ρ = 6 × 10⁻¹⁰ exp(−(h − 175) / H)'], where: [['F10.7', 'flux solaire à 10,7 cm (sfu)'], ['Ap', 'indice géomagnétique planétaire'], ['H', 'hauteur d’échelle (km)'], ['ρ', 'densité (kg/m³)']], ref: 'sws' },
      { title: 'Chute de la période', lines: ['dP/dt = −3π a ρ B,  B = C_d A / m', 'P² μ = 4π² a³'], where: [['B', 'coefficient balistique (m²/kg)'], ['a', 'demi-grand axe (m)']], note: 'Intégration pas à pas, une heure par pas ; rentrée considérée à 180 km.', ref: 'sws' },
      { title: 'Calage sur GaindéSat-1A', lines: ['B tel que le modèle parti du premier TLE atteigne l’altitude du dernier TLE au-dessus de 200 km à la même date'], where: [['TLE', 'éléments orbitaux publics, 280 entre août 2024 et janvier 2026']], ref: 'celestrak' },
    ],
    domain: ['orbite circulaire', 'altitude entre 180 et 500 km', 'F10.7 et Ap constants ou donnés jour par jour', 'satellite sans propulsion, B constant (attitude moyenne)'],
    outside: 'Au-dessus de 500 km, la loi de densité est extrapolée : outOfDomain vaut vrai et la page écrit « ordre de grandeur seulement ». L’incertitude irréductible est d’environ 10 % de la durée restante. Les durées de vie de GaindéSat-1B ne s’affichent qu’avec une prévision du flux solaire sourcée et datée (V2).',
    constants: [{ name: 'Rentrée', value: '180 km', ref: 'sws' }, { name: 'Incertitude', value: 'environ 10 % de la durée restante', ref: 'sws' }, { name: 'B par défaut', value: '0,028 m²/kg, dans la fourchette calée sur les TLE de 1A', ref: 'plan' }],
    live: [
      { label: 'Densité à 400 km, F10.7 = 150, Ap = 15', fn: 'GLLifetime.density', args: [400, 150, 15], unit: 'kg/m³', sci: true, digits: 2 },
      { label: '1U depuis 507 km, F10.7 = 170, B = 0,028', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 170, 15], unit: 'jours', digits: 0 },
      { label: 'B calé sur les TLE de 1A, F10.7 = 170', fn: 'GLLifetime.calibrateB', args: [TLE_SERIES, { f107: 170, ap: 15 }], pick: 'B', unit: 'm²/kg', digits: 4 },
    ],
    tests: [
      { name: 'Densité à 400 km, F10.7 = 150, Ap = 15', fn: 'GLLifetime.density', args: [400, 150, 15], scale: 1e12, expect: { value: 4.33, tol: 0.005 }, unit: '× 10⁻¹² kg/m³', digits: 3, why: 'R5 § 9.6' },
      { name: '1U depuis 507 km, F10.7 = 70', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 70, 15], expect: { value: 2633, tol: 1 }, unit: 'j', digits: 0, why: 'R5 § 9.6' },
      { name: '1U depuis 507 km, F10.7 = 110', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 110, 15], expect: { value: 1278, tol: 1 }, unit: 'j', digits: 0, why: 'R5 § 9.6' },
      { name: '1U depuis 507 km, F10.7 = 150', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 150, 15], expect: { value: 711, tol: 1 }, unit: 'j', digits: 0, why: 'R5 § 9.6' },
      { name: '1U depuis 507 km, F10.7 = 170', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 170, 15], expect: { value: 552, tol: 1 }, unit: 'j', digits: 0, why: 'plan § 7.2' },
      { name: '1U depuis 507 km, F10.7 = 200', fn: 'GLLifetime.lifetimeDays', args: [507, 0.028, 200, 15], expect: { value: 394, tol: 1 }, unit: 'j', digits: 0, why: 'R5 § 9.6' },
      { name: 'Hors domaine depuis 550 km', fn: 'GLLifetime.decay', args: [{ h0Km: 550, solar: { f107: 150, ap: 15 } }], pick: 'outOfDomain', expect: { equals: true }, unit: '', why: 'R5 § 9.6' },
    ],
    limits: ['Un test unitaire vérifie que la chute réelle de 1A, du premier au dernier TLE (509,5 jours), tombe entre le modèle à F10.7 = 150 et à 200.', 'Le flux solaire réel a varié pendant la vie de 1A ; le calage avec un flux constant donne un B effectif, pas une mesure de la surface ou de la masse.'],
    refs: REFS, related: ['missionsim', 'mission'],
  });

  M.add({
    id: 'missionsim', title: 'Simulation d’une mission', global: 'GLMissionSim', file: 'src/assets/js/core/missionsim.js', test: 'tests/unit/missionsim.test.js', wave: 'V1 (Vol), V2 (Vie complète)', status: 'livré',
    lead: 'Fait voler une mission dans le temps, pas à pas : position, lumière, contacts, batterie, données à bord et modes de bord, avec pannes injectables et une graine fixe. Deux personnes qui jouent le même fichier voient la même mission.',
    api: [
      { sig: 'create(variant, { t0, seed, dtS, days, faults, deployMin, nSat, walker })', ret: 'sim', what: 'prépare une simulation (projet v1 ou variante v2) ; une constellation se lit dans orbit.nSat et orbit.walker' },
      { sig: 'sim.step(n), sim.runUntil(tMs)', ret: 'événements produits', what: 'avance de n pas ou jusqu’à une date' },
      { sig: 'sim.state', ret: '{ t, lat, lon, sunlit, betaDeg, socPct, dataMB, mode, tempC, fleet, health }', what: 'état courant ; tempC est une hypothèse (H), null sans GLThermal ; fleet : position et contacts des autres satellites' },
      { sig: 'sim.channels', ret: '{ t, soc, data, sunlit, contact, mode, lat, lon, temp, fleetContact, n }', what: 'pistes échantillonnées pour la chronologie' },
      { sig: 'sim.events', ret: '[{ t, type, msg, data }]', what: 'journal : contacts, ombre, mode survie, pannes, mémoire pleine' },
      { sig: 'sim.summary()', ret: '{ contactsPerDay, maxGapH, socMinPct, dataDownPerDayMB, energyMarginPct, safeModeH, deployH, nSat, perSat, tempMinC, tempMaxC… }', what: 'indicateurs (alimentent GLReq et GLImpact) ; safeModeH compte le mode survie seul, deployH le déploiement ; contacts et attentes portent sur toute la constellation' },
      { sig: 'life(variant, { solar, B, faults })', ret: '{ days: [{ day, altKm, betaDeg, contactsPerDay }], reentryDay }', what: 'échelle Vie, un pas par jour' },
      { sig: 'FAULTS', ret: '8 pannes', what: 'array-string, battery-fade, tx-off, obc-reset, adcs-loss, station-down, solar-storm, payload-off' },
    ],
    formulas: [
      { title: 'Batterie', lines: ['E ← E + (P_gén − P_charge) Δt × η_ch   en charge', 'E ← E + (P_gén − P_charge) Δt / η_déch   en décharge', '0 ≤ E ≤ capacité × (1 − perte)'], where: [['P_gén', 'production au soleil moyennée sur l’attitude (GLPower), 0 dans l’ombre'], ['P_charge', 'plateforme + charge utile + émetteur pendant les contacts']] },
      { title: 'Données à bord', lines: ['D ← D + production × Δt − R_b × Δt (pendant un contact)', 'au-delà de la mémoire : données perdues, comptées'], where: [['R_b', 'débit de la liaison descendante']] },
      { title: 'Modes de bord', lines: ['nominal ⇄ ombre', 'état de charge < seuil de survie ⇒ survie', 'survie et état de charge > seuil de reprise ⇒ nominal'], where: [['survie', 'charge utile et émission coupées']] },
      { title: 'Température (hypothèses H)', lines: ['m c dT/dt = α S A/4 · lumière + α a S F A/4 · lumière + ε q_IR F A/4 + P_charge − ε σ A T⁴', 'un seul nœud ; α 0,9, ε 0,85, c 900 J/kg/K, 1,33 kg par U si le dossier ne donne pas la masse'], where: [['P_charge', 'puissance consommée, dissipée en chaleur'], ['F', 'facteur de vue de la Terre (R / (R + h))²']] },
      { title: 'Constellation', lines: ['satellite k : plan ⌊k / n_plan⌋ (nœud décalé de ΔΩ), phase 360° × (k mod n_plan) / n_plan', 'énergie, données, modes et pannes : ceux du satellite 1 ; contacts et attentes : tous les satellites'], where: [['ΔΩ', 'orbit.walker.dRaanDeg (360° / nombre de plans par défaut)']] },
      { title: 'Hasard', lines: ['mulberry32(graine) : seule source de hasard (heure d’une panne tirée, disponibilité d’une station)'], where: [], ref: 'mulberry' },
    ],
    domain: ['orbite circulaire datée, J₂ seul (GLOrbitGeo)', 'ombre cylindrique', 'génération moyennée sur l’attitude, sans température des cellules', 'contact dès que l’élévation dépasse le seuil de liaison et le minimum de la station', 'température d’un seul nœud isotherme (GLThermal), hypothèses H', 'héliosynchrone sans heure locale du nœud : 10 h 30 (hypothèse H)'],
    outside: 'Les valeurs que le dossier de mission ne donne pas (capacité de batterie, seuils, rendements) prennent une valeur par défaut listée dans sim.assumptions et affichée comme hypothèse (H).',
    constants: [],
    live: [
      { label: 'FLEUVE, une journée : contacts', fn: 'GLMissionSim.run', args: [FLEUVE, { days: 1, seed: 42 }], pick: 'summary().contacts', unit: '', digits: 0 },
      { label: 'FLEUVE, une journée : état de charge minimal', fn: 'GLMissionSim.run', args: [FLEUVE, { days: 1, seed: 42 }], pick: 'summary().socMinPct', unit: '%', digits: 1 },
    ],
    tests: [
      { name: 'FLEUVE sur 4 jours : attente maximale entre deux contacts', fn: 'GLMissionSim.run', args: [FLEUVE, { days: 4 }], pick: 'summary().maxGapH', expect: { value: 11.8, tol: 0.3 }, unit: 'h', digits: 2, why: 'même résultat que constellationGaps' },
      { name: 'Émetteur en panne dès le départ : données descendues', fn: 'GLMissionSim.run', args: [FLEUVE, { days: 1, faults: [{ id: 'tx-off', atH: 0 }] }], pick: 'summary().dataDownMB', expect: { value: 0, tol: 0 }, unit: 'Mo', digits: 3, why: 'R5 § 9.9' },
      { name: 'Redémarrage de l’ordinateur à 3 h : heures en mode survie', fn: 'GLMissionSim.run', args: [FLEUVE, { days: 1, faults: [{ id: 'obc-reset', atH: 3, params: { durMin: 30 } }] }], pick: 'summary().safeModeH', expect: { value: 0.5, tol: 0.01 }, unit: 'h', digits: 2, why: 'R5 § 6.4' },
      { name: 'Pannes injectables', fn: 'Object.keys', args: [{ $global: 'GLMissionSim.FAULTS' }], pick: 'length', expect: { value: 8, tol: 0 }, unit: '', digits: 0, why: 'plan § 5.2' },
    ],
    limits: ['Garde-fous mesurés par le test unitaire sous Node (meilleur de 7 essais, temps processeur) : un jour de vol au pas de 10 s en moins de 300 ms, avec un satellite comme avec quatre ; evaluate de chaque gabarit en moins de 50 ms ; même graine, même journal.', 'Sans panne, le nombre de fenêtres de contact sur 4 jours égale celui de simulatePasses à un près.', 'La lumière suit le β du jour : la part d’ombre simulée égale physics.eclipseFraction à 1,5 point près.'],
    refs: REFS, related: ['orbitgeo', 'power', 'linkbudget', 'lifetime', 'requirements'],
  });

  M.add({
    id: 'requirements', title: 'Exigences et traçabilité', global: 'GLReq', file: 'src/assets/js/core/requirements.js', test: 'tests/unit/requirements.test.js', wave: 'V1', status: 'livré',
    lead: 'Relie le besoin aux exigences, chaque exigence à une métrique calculée par un moteur, et dit pour chacune si elle tient, est limite, échoue ou n’est pas vérifiable : la matrice de vérification d’une revue de mission.',
    api: [
      { sig: 'evaluate(reqs, metrics, { limitPct })', ret: '{ rows, counts, verdict }', what: 'statut et marge de chaque exigence' },
      { sig: 'check(req, metrics)', ret: '{ status, margin, marginAbs, goalMet }', what: 'une exigence' },
      { sig: 'metricsFrom({ evaluation, gaps, sim, uplink, life })', ret: 'métriques', what: 'rassemble les sorties des moteurs' },
      { sig: 'tree(need, reqs), orphans(reqs), warnings(need, reqs)', ret: 'arbre, alertes', what: 'traçabilité besoin → exigences' },
      { sig: 'attach(reqs, id, parentId)', ret: 'liste', what: 'rattache, refuse un cycle' },
      { sig: 'vcrm(reqs, metrics), toCSV(rows)', ret: 'matrice, CSV', what: 'matrice de vérification exportable' },
      { sig: 'METRICS', ret: 'catalogue fermé', what: 'unité, sens et moteur de chaque métrique' },
    ],
    formulas: [
      { title: 'Marge relative signée', lines: ['exigence ≤ : m = (cible − valeur) / |cible|', 'exigence ≥ : m = (valeur − cible) / |cible|'], where: [['m > 0', 'exigence tenue']], ref: 'r5' },
      { title: 'Statut', lines: ['tient : m ≥ 10 %', 'limite : 0 ≤ m < 10 %', 'échec : m < 0', 'non vérifiable : pas de métrique, ou métrique non calculée'], where: [], ref: 'r5' },
    ],
    domain: ['catalogue fermé de métriques, chacune calculée par un moteur', 'une exigence « doit » en échec fait échouer la mission ; une « devrait » la rend limite'],
    outside: 'Une exigence sans métrique n’est jamais déclarée tenue : elle reste « non vérifiable » et la page le dit.',
    constants: [{ name: 'Seuil de « limite »', value: '10 % de marge relative (réglable)', ref: 'r5' }],
    live: [],
    tests: [
      { name: 'FLEUVE à un satellite : attente maximale ≤ 6 h', fn: 'GLReq.check', args: [{ id: 'F-1', target: 6, unit: 'h', check: 'maxGapH' }, { $fn: 'GLReq.metricsFrom', args: [{ gaps: { $fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 1, targets: RIVER }] } }] }], pick: 'status', expect: { equals: 'ko' }, unit: '', why: 'R4b § 3.7 : délai invalide' },
      { name: 'FLEUVE à un satellite : énergie produite ≥ 1,2 × consommée', fn: 'GLReq.check', args: [{ id: 'F-E', target: 1.2, check: 'energyRatio' }, { $fn: 'GLReq.metricsFrom', args: [{ evaluation: { $fn: 'GLMission.evaluate', args: [FLEUVE, { $global: 'GL_TLES' }] } }] }], pick: 'status', expect: { equals: 'ok' }, unit: '', why: 'R4b § 3.7' },
      { name: 'FLEUVE à un satellite : données descendues ≥ produites', fn: 'GLReq.check', args: [{ id: 'F-D', target: 1, check: 'dataRatio' }, { $fn: 'GLReq.metricsFrom', args: [{ evaluation: { $fn: 'GLMission.evaluate', args: [FLEUVE, { $global: 'GL_TLES' }] } }] }], pick: 'status', expect: { equals: 'ok' }, unit: '', why: 'R4b § 3.7' },
      { name: 'FLEUVE, 4 plans écartés de 45° : attente maximale ≤ 6 h', fn: 'GLReq.check', args: [{ id: 'F-1', target: 6, unit: 'h', check: 'maxGapH' }, { $fn: 'GLReq.metricsFrom', args: [{ gaps: { $fn: 'GLMission.constellationGaps', args: [{ hKm: 500, N: 4, mode: 'raan', dRaanDeg: 45, target: 'bakel' }] } }] }], pick: 'status', expect: { equals: 'ok' }, unit: '', why: 'R4b § 3.5' },
      { name: 'Exigence sans métrique', fn: 'GLReq.check', args: [{ id: 'X', text: 'Être utile' }, {}], pick: 'status', expect: { equals: 'na' }, unit: '', why: 'R5 § 9.7' },
    ],
    limits: ['Les exigences des fiches de GL_MISSIONS (champ check) et celles de l’Atelier (metric, op, value) sont lues de la même façon.', 'Rattacher une exigence sous l’une de ses descendantes est refusé (pas de cycle).'],
    refs: REFS, related: ['mission', 'missionsim', 'impact'],
  });
})(typeof self !== 'undefined' ? self : this);
