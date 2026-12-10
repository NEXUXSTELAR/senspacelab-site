/* SenSpaceLab — "Escales": dated sky events seen from Senegal.
 * Every figure here was copied from the source given next to it and checked on 2026-12-03.
 * Times are GMT, which is the legal time in Senegal (Africa/Dakar, UTC+0, no summer time).
 * Per city: c1 = first contact, max = maximum, c4 = last contact, alt = Sun altitude (deg, geometric),
 * mag = magnitude (fraction of the Sun's diameter covered), k = Moon/Sun apparent size ratio.
 * Obscuration (fraction of the area covered) is not stored: js/core/eclipse.js computes it from mag and k
 * (tests/unit/eclipse.test.js checks it against the published values below, in `check`).
 */
(function () {
  'use strict';
  const SEI = id => 'https://www.solar-eclipse.info/en/eclipse/location/2027-02-06/' + id;
  const TAD = slug => 'https://www.timeanddate.com/eclipse/in/senegal/' + slug + '?iso=20270206';
  const TNOW = slug => 'https://time.now/' + slug + '/eclipses/2027-02-06/';

  const E1 = {
    id: 'eclipse-2027-02-06',
    titre: 'Éclipse partielle du Soleil',
    date: '2027-02-06',
    dateTexte: 'samedi 6 février 2027',
    fuseau: 'GMT, l\'heure légale du Sénégal',
    verifieLe: '3 décembre 2026',
    global: {
      texte: 'Ailleurs dans le monde, c\'est une éclipse annulaire : au centre d\'une bande étroite, la Lune cache le milieu du Soleil et laisse un anneau. Cette bande passe par le Chili, l\'Argentine, l\'Uruguay, le Brésil, puis la Côte d\'Ivoire, le Ghana, le Togo, le Bénin et le Nigeria. Le Sénégal est en dehors de la bande : chez nous, la Lune ne mord qu\'une partie du Soleil.',
      sources: [['Liste des pays et bande annulaire, solar-eclipse.info', 'https://www.solar-eclipse.info/en/eclipse/detail/2027-02-06/'],
                ['Carte de la bande annulaire, NASA', 'https://eclipse.gsfc.nasa.gov/SEpath/SEpath2001/SE2027Feb06Apath.html']],
    },
    direction: { azimut: 249, texte: 'ouest-sud-ouest', source: ['Orbital Radar, Dakar', 'https://orbitalradar.com/eclipse/2027-february-6/dakar'] },
    villeParDefaut: 'dakar',
    villes: [
      { id: 'dakar', nom: 'Dakar',
        c1: '16:48:38', c1Alt: 31.1, max: '17:58:56', maxAlt: 15.6, c4: '19:01:06', c4Alt: 1.4, mag: 0.5415, k: 0.9186,
        source: ['solar-eclipse.info, Dakar', SEI('37225-Dakar')],
        check: [
          { qui: 'timeanddate', url: TAD('dakar'), texte: 'début 16 h 48, maximum 17 h 59, fin 19 h 01, magnitude 0,543', mag: 0.543 },
          { qui: 'Orbital Radar', url: 'https://orbitalradar.com/eclipse/2027-february-6/dakar', texte: 'début 16 h 48, maximum 17 h 58, fin 19 h 01, 42 % du Soleil caché', obsc: 0.42 },
          { qui: 'time.now', url: TNOW('dakar'), texte: 'magnitude 0,541, 42,5 % du Soleil caché', obsc: 0.425 },
          { qui: 'timeanddate (coucher du Soleil)', url: 'https://www.timeanddate.com/sun/senegal/dakar?month=2&year=2027', texte: 'coucher du Soleil à 19 h 10', sunset: '19:10' },
        ] },
      { id: 'saint-louis', nom: 'Saint-Louis',
        c1: '16:51:28', c1Alt: 29, max: '17:59:58', maxAlt: 14.1, c4: '19:00:47', c4Alt: 0.2, mag: 0.5185, k: 0.9182,
        source: ['solar-eclipse.info, Saint-Louis', SEI('37187-Saint-Louis')],
        note: 'timeanddate donne une fin à 19 h 05, l\'heure du coucher du Soleil ; les deux autres sources donnent 19 h 01 et 19 h 02. De toute façon, la fin se joue au ras de l\'horizon.',
        check: [
          { qui: 'timeanddate', url: TAD('saint-louis'), texte: 'début 16 h 51, maximum 18 h 00, fin 19 h 05, magnitude 0,518', mag: 0.518 },
          { qui: 'time.now', url: TNOW('saint-louis'), texte: 'magnitude 0,519, 40,1 % du Soleil caché', obsc: 0.401 },
          { qui: 'timeanddate (coucher du Soleil)', url: 'https://www.timeanddate.com/sun/senegal/saint-louis?month=2&year=2027', texte: 'coucher du Soleil à 19 h 05', sunset: '19:05' },
        ] },
      { id: 'thies', nom: 'Thiès',
        c1: '16:49:00', c1Alt: 30.6, max: '17:59:05', maxAlt: 15.2, c4: '19:01:06', c4Alt: 1, mag: 0.5419, k: 0.9185,
        source: ['solar-eclipse.info, Thiès', SEI('37182-Thi%C3%A8s')],
        check: [
          { qui: 'timeanddate', url: TAD('thies'), texte: 'début 16 h 49, maximum 17 h 59, fin 19 h 01, magnitude 0,545', mag: 0.545 },
          { qui: 'time.now', url: TNOW('thies'), texte: 'magnitude 0,545, 43,0 % du Soleil caché', obsc: 0.43 },
        ] },
      { id: 'kaolack', nom: 'Kaolack',
        c1: '16:47:57', c1Alt: 30.4, max: '17:58:47', maxAlt: 14.8, c4: '19:01:21', c4Alt: 0.4, mag: 0.5684, k: 0.9183,
        source: ['solar-eclipse.info, Kaolack', SEI('37211-Kaolack')],
        check: [
          { qui: 'time.now', url: TNOW('kaolack'), texte: 'début 16 h 48, fin 19 h 02, magnitude 0,571, 45,8 % du Soleil caché', mag: 0.571, obsc: 0.458 },
        ] },
      { id: 'ziguinchor', nom: 'Ziguinchor',
        c1: '16:44:54', c1Alt: 31.8, max: '17:57:35', maxAlt: 15.6, c4: '19:01:32', c4Alt: 0.8, mag: 0.6089, k: 0.9185,
        source: ['solar-eclipse.info, Ziguinchor', SEI('37175-Ziguinchor')],
        check: [
          { qui: 'timeanddate', url: TAD('ziguinchor'), texte: 'début 16 h 44, maximum 17 h 57, fin 19 h 01, magnitude 0,610', mag: 0.61 },
          { qui: 'time.now', url: TNOW('ziguinchor'), texte: 'magnitude 0,608, 50,0 % du Soleil caché', obsc: 0.5 },
        ] },
      { id: 'tambacounda', nom: 'Tambacounda',
        c1: '16:47:56', c1Alt: 28.4, max: '17:58:49', maxAlt: 12.5, c4: '19:01:28', c4Alt: -2, mag: 0.6078, k: 0.9178,
        source: ['solar-eclipse.info, Tambacounda', SEI('37183-Tambacounda')],
        check: [
          { qui: 'timeanddate', url: TAD('tambacounda'), texte: 'début 16 h 48, maximum 17 h 58, fin visible 18 h 56 (coucher du Soleil), magnitude 0,608', mag: 0.608 },
          { qui: 'time.now', url: TNOW('tambacounda'), texte: 'magnitude 0,608, 49,9 % du Soleil caché', obsc: 0.499 },
          { qui: 'timeanddate (coucher du Soleil)', url: 'https://www.timeanddate.com/sun/senegal/tambacounda?month=2&year=2027', texte: 'coucher du Soleil à 18 h 56', sunset: '18:56' },
        ] },
      { id: 'kedougou', nom: 'Kédougou',
        c1: '16:46:20', c1Alt: 28, max: '17:58:06', maxAlt: 11.7, c4: '19:01:25', c4Alt: -3, mag: 0.6549, k: 0.9176,
        source: ['solar-eclipse.info, Kédougou', SEI('37209-K%C3%A9dougou')],
        note: 'time.now annonce 51,1 % du Soleil caché pour une magnitude de 0,654 ; le calcul à partir de cette magnitude donne plutôt 55 %. Les deux sources s\'accordent sur la magnitude.',
        check: [
          { qui: 'time.now', url: 'https://time.now/kedougou/eclipses/', texte: 'début 16 h 46, fin 19 h 02, magnitude 0,654, 51,1 % du Soleil caché', mag: 0.654 },
        ] },
      { id: 'matam', nom: 'Matam',
        c1: '16:51:23', c1Alt: 26.4, max: '18:00:04', maxAlt: 11.2, c4: '19:01:05', c4Alt: -2.8, mag: 0.5633, k: 0.9175,
        source: ['solar-eclipse.info, Matam', SEI('37203-Matam')],
        note: 'Une seule source trouvée pour Matam.',
        check: [] },
    ],
    defis: ['echelles', 'ombre'],
    securite: {
      sources: [
        ['NASA, observer une éclipse sans danger (en anglais)', 'https://science.nasa.gov/eclipses/safety/'],
        ['Le Soleil (quotidien sénégalais), 12 août 2026', 'https://lesoleil.sn/actualites/sciences/eclipse-il-ne-faut-jamais-regarder-directement-le-soleil-alerte-maram-kaire/'],
      ],
    },
    suivante: {
      date: '2027-08-02', texte: 'lundi 2 août 2027, le matin',
      dakar: { c1: '07 h 41', max: '08 h 30', c4: '09 h 24', obsc: '26 %', mag: '0,371' },
      sources: [['Orbital Radar, Dakar, 2 août 2027', 'https://orbitalradar.com/eclipse/2027-august-2/dakar'],
                ['timeanddate, Dakar, 2 août 2027', 'https://www.timeanddate.com/eclipse/in/senegal/dakar?iso=20270802']],
    },
  };

  const list = [E1];
  window.GL_ESCALES = { list, byId: Object.fromEntries(list.map(e => [e.id, e])) };
})();
