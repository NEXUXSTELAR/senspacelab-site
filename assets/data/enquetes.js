/* SenSpaceLab — La Carte: the 14 regions and the V1 enquêtes (investigations where the student measures).
 * Images: the GL_EO snapshots (data/eo/manifest.js, NASA GIBS, 1200 x 833 px over [-18.2, 12, -11, 17]).
 * Pixel values the pages cannot read over file:// come from data/enquetes-pixels.js (tools/carte-extract.js).
 * Facts: docs/06_impact_sources.md and docs/02_observation_terre.md (pages actually opened). Every number shown
 * by the pages is either written here with its source, or computed by js/core/geomesure.js.
 * view: [west, south, east, north] shown on screen. outil: 'regle' (two points -> km), 'contour' (polygon ->
 * km² and water pixels), 'lecteur' (tap -> NDVI value). ref: SenSpaceLab's own reference measure, shown after. */
window.GL_ENQUETES = (function () {
  // regional capitals (the 14 regions of Senegal); points only, we do not draw region boundaries
  const regions = [
    { id: 'dakar', nom: 'Dakar', lat: 14.69, lon: -17.45, side: 'l' },
    { id: 'thies', nom: 'Thiès', lat: 14.79, lon: -16.93, side: 'r', dy: -6 },
    { id: 'diourbel', nom: 'Diourbel', lat: 14.65, lon: -16.23, side: 'r', dy: -6 },
    { id: 'fatick', nom: 'Fatick', lat: 14.34, lon: -16.41, side: 'l' },
    { id: 'kaolack', nom: 'Kaolack', lat: 14.15, lon: -16.07, side: 'r', dy: 22 },
    { id: 'kaffrine', nom: 'Kaffrine', lat: 14.11, lon: -15.55, side: 'r' },
    { id: 'louga', nom: 'Louga', lat: 15.62, lon: -16.22, side: 'r' },
    { id: 'saint-louis', nom: 'Saint-Louis', lat: 16.03, lon: -16.49, side: 'r' },
    { id: 'matam', nom: 'Matam', lat: 15.66, lon: -13.26, side: 'r' },
    { id: 'tambacounda', nom: 'Tambacounda', lat: 13.77, lon: -13.67, side: 'r' },
    { id: 'kedougou', nom: 'Kédougou', lat: 12.56, lon: -12.18, side: 'l' },
    { id: 'kolda', nom: 'Kolda', lat: 12.89, lon: -14.94, side: 'r' },
    { id: 'sedhiou', nom: 'Sédhiou', lat: 12.71, lon: -15.56, side: 'l', dy: -8 },
    { id: 'ziguinchor', nom: 'Ziguinchor', lat: 12.56, lon: -16.27, side: 'l', dy: 10 },
  ];

  // Impact cases (data/impact.js) -> regions, and their status: 'reel' (done, with a source) or 'annonce'
  // (announced, not done yet). Every case also carries an idea imagined by SenSpaceLab ('imagine').
  const impact = {
    'erosion-saint-louis': { regions: ['saint-louis'], statut: 'reel' },
    'upwelling-peche': { regions: ['thies'], statut: 'reel' },
    'navires-invisibles': { regions: ['dakar'], statut: 'reel' },
    'mangroves': { regions: ['fatick', 'ziguinchor', 'sedhiou'], statut: 'reel' },
    'fleuve-lac-guiers': { regions: ['saint-louis', 'louga'], statut: 'reel' },
    'cultures': { regions: ['kaolack', 'kaffrine', 'fatick', 'diourbel'], statut: 'reel' },
    'inondations': { regions: ['dakar'], statut: 'reel' },
    'chaleur-dakar': { regions: ['dakar'], statut: 'reel' },
    'feux': { regions: ['tambacounda', 'kedougou', 'kolda'], statut: 'reel' },
    'orages': { regions: ['diourbel'], statut: 'reel' },
    'paludisme': { regions: ['diourbel', 'fatick'], statut: 'reel' },
    'ecoles': { regions: [], statut: 'annonce' },
    'gaindesat': { regions: ['dakar', 'saint-louis', 'louga'], statut: 'reel' },
  };

  const GIBS = ['NASA GIBS, documentation', 'https://nasa-gibs.github.io/gibs-api-docs/'];
  const VIIRS = ['NASA Earthdata, VIIRS', 'https://www.earthdata.nasa.gov/data/instruments/viirs'];

  const list = [
    {
      id: 'embouchure', n: 1, titre: 'Où le fleuve entre dans la mer', lieu: 'Saint-Louis, Langue de Barbarie',
      theme: 'Côtes et mer', regions: ['saint-louis'], lat: 15.9, lon: -16.53, statut: 'reel',
      verbe: 'Mesure avec la règle',
      resume: 'Mesure la distance entre Saint-Louis et l\'endroit où l\'eau boueuse du fleuve sort dans l\'océan.',
      probleme: 'En octobre 2003, on a creusé une brèche de 4&nbsp;m dans la Langue de Barbarie, la bande de sable qui sépare le fleuve de la mer, pour éviter que Saint-Louis soit inondée. La brèche s\'est beaucoup élargie depuis et des villages ont disparu. La brèche est devenue la nouvelle embouchure du fleuve.',
      honnete: 'On voulait mesurer la largeur de la brèche année après année. Nos images n\'ont que des pixels d\'environ 600&nbsp;m : la langue de sable, large de quelques centaines de mètres, y est à peine visible, et nous n\'avons que des images de 2025. On mesure donc ce que l\'image montre bien : après la saison des pluies, le fleuve apporte de la boue claire qui dessine un panache dans la mer sombre. Là où le panache commence, c\'est l\'embouchure.',
      layer: 'vraie-couleur', dates: ['2025-04-04', '2025-09-17', '2025-10-17', '2025-11-14'], date0: '2025-10-17',
      view: [-17.3, 15.3, -16.0, 16.6], outil: 'regle',
      reperes: [['Saint-Louis', 16.026, -16.504]],
      consigne: [
        'Choisis l\'image du 17 octobre 2025.',
        'Place le premier point sur le repère Saint-Louis, le second là où l\'eau claire et boueuse touche la côte.',
        'Lis la distance sur la cote. Recommence sur les images de septembre et de novembre : l\'embouchure bouge-t-elle ?',
        'Bonus : mesure la longueur du panache, de l\'embouchure jusqu\'à l\'eau boueuse la plus lointaine.',
      ],
      // SenSpaceLab reference: two points placed by hand on the 17 Oct. 2025 image (same place in Sept. and Nov.)
      ref: { a: [16.026, -16.504], b: [15.9, -16.525], incertitude: 1.2, texte: 'Notre mesure de référence : deux points placés à la main par SenSpaceLab sur l\'image du 17 octobre 2025. À cette résolution, on peut se tromper de deux pixels, soit environ 1,2&nbsp;km.' },
      etages: [['obs', 'Les satellites qui observent', 'pour comprendre la taille d\'un pixel et pourquoi la brèche est trop petite ici']],
      qui: 'Le Centre de suivi écologique (CSE) coordonne depuis 2018 l\'Observatoire régional du littoral ouest-africain et travaille avec Digital Earth Africa, qui mesure le recul des côtes avec Landsat (30&nbsp;m) et Sentinel-2 (10&nbsp;m).',
      quiSrc: [['Digital Earth Africa, 2026', 'https://digitalearthafrica.org/ar/?p=5416']],
      inconnu: [
        'La largeur actuelle de la brèche : nous n\'avons pas trouvé de chiffre récent vérifié.',
        'Où sera l\'embouchure dans dix ans. Il faudrait des images plus fines (Landsat, Sentinel-2) sur plusieurs années.',
        'Le bord du panache est flou : deux élèves ne trouveront pas la même longueur, et c\'est normal.',
      ],
      sources: [['Wikipédia, Langue de Barbarie', 'https://en.wikipedia.org/wiki/Langue_de_Barbarie'], GIBS, VIIRS],
      donnees: 'Images VIIRS (satellite NOAA-20) en couleurs naturelles, NASA GIBS, du 4 avril au 14 novembre 2025. Pixel d\'environ 600&nbsp;m.',
    },
    {
      id: 'crue', n: 2, titre: 'La crue du fleuve Sénégal', lieu: 'Vallée du fleuve, de Saint-Louis à Bakel',
      theme: 'Climat et risques', regions: ['saint-louis', 'matam', 'tambacounda'], lat: 15.95, lon: -13.95, statut: 'reel',
      verbe: 'Entoure et compte les pixels',
      resume: 'Entoure la zone inondée en octobre 2024, puis compte les pixels d\'eau et convertis-les en km².',
      probleme: 'En octobre 2024, le fleuve Sénégal a débordé. Le gouvernement a annoncé près de 55&nbsp;600 personnes touchées le long du fleuve et 1&nbsp;002 hectares de cultures inondés.',
      honnete: 'Sur ces images en fausses couleurs, l\'eau paraît bleue, les plantes vert vif et le sol nu beige. Un pixel couvre environ 0,64&nbsp;km sur 0,67&nbsp;km : le calcul exact est fait à partir du cadre de l\'image (7,2° de longitude sur 1&nbsp;200 pixels, 5° de latitude sur 833 pixels).',
      layer: 'eau-crues', dates: ['2024-05-10', '2024-10-21'], date0: '2024-10-21',
      view: [-16.6, 14.6, -12.0, 16.8], outil: 'contour',
      reperes: [['Saint-Louis', 16.026, -16.504], ['Podor', 16.65, -14.96], ['Matam', 15.66, -13.26], ['Bakel', 14.9, -12.46]],
      consigne: [
        'Sur l\'image du 21 octobre 2024, touche la carte pour poser les coins d\'un contour autour d\'une partie inondée (en bleu).',
        'Ferme le contour. La page calcule sa surface et compte les pixels d\'eau à l\'intérieur, à chaque date.',
        'Compare avec le 10 mai 2024, en saison sèche : combien de fois plus d\'eau ?',
      ],
      etages: [['obs', 'Les satellites qui observent', 'pour comprendre les fausses couleurs et la taille d\'un pixel'], ['air', 'L\'air et les nuages', 'pour savoir pourquoi un nuage peut cacher la crue']],
      qui: 'Les cartes d\'inondation tirées de VIIRS servent aux secours dans le monde entier. Pour le Sénégal, la Charte internationale «&nbsp;Espace et catastrophes majeures&nbsp;» a été activée le 27 août 2012, lors des inondations de Dakar, Touba, Fatick et Kaolack.',
      quiSrc: [['NOAA NESDIS, VIIRS et inondations', 'https://www.nesdis.noaa.gov/news/rising-waters-leveraging-viirs-enhanced-global-flood-preparedness-and-response'], ['Charte Espace et catastrophes majeures', 'https://disasterscharter.org/activations/flooding-in-senegal']],
      inconnu: [
        'Quelle part de cette eau est la crue normale de chaque année, et quelle part est exceptionnelle : il faudrait comparer avec plusieurs années.',
        'Combien de maisons et de champs étaient sous l\'eau : à 600&nbsp;m par pixel, on ne voit ni les maisons ni les petits champs.',
        'La règle «&nbsp;bleu = eau&nbsp;» se trompe parfois : ombre de nuage, sol très humide, rizière.',
      ],
      sources: [['Xinhua via Arab Times, 20 oct. 2024', 'https://www.arabtimesonline.com/news/flooding-in-senegal-affects-55600-people'], GIBS, VIIRS],
      donnees: 'Images VIIRS (NOAA-20), bandes M11-I2-I1 en fausses couleurs, NASA GIBS, du 10 mai et du 21 octobre 2024. Pixel d\'environ 600&nbsp;m.',
    },
    {
      id: 'ndvi', n: 3, titre: 'Les champs verdissent-ils ?', lieu: 'Bassin arachidier et Ferlo',
      theme: 'Agriculture', regions: ['kaolack', 'kaffrine', 'fatick', 'diourbel', 'louga', 'matam'], lat: 14.5, lon: -15.4, statut: 'reel',
      verbe: 'Lis la valeur du NDVI',
      resume: 'Lis le NDVI en mai puis en septembre, dans le bassin arachidier et dans le Ferlo.',
      probleme: 'Le mil, l\'arachide et l\'herbe des pâturages dépendent des pluies de l\'hivernage. Si la végétation verdit mal, la récolte et le fourrage des troupeaux manquent. Le satellite permet de le voir partout à la fois.',
      honnete: 'Le NDVI compare la lumière rouge, que les feuilles absorbent, et le proche infrarouge, qu\'elles renvoient : NDVI = (PIR − R) / (PIR + R). Proche de 0,1 pour le sable, 0,2 à 0,3 pour une steppe, 0,6 à 0,8 pour une forêt tropicale. Ici, la valeur est retrouvée à partir de la couleur de l\'image et de sa légende : c\'est une lecture approchée.',
      layer: 'vegetation-ndvi', dates: ['2025-05-01', '2025-09-01'], date0: '2025-05-01',
      view: [-16.9, 13.5, -13.3, 16.3], outil: 'lecteur', zones: ['bassin', 'ferlo'], minParCase: 2,
      reperes: [['Kaolack', 14.15, -16.07], ['Kaffrine', 14.11, -15.55], ['Louga', 15.62, -16.22], ['Linguère', 15.39, -15.12]],
      consigne: [
        'Sur l\'image de mai 2025, touche au moins 2 points dans chaque rectangle : le bassin arachidier et le Ferlo.',
        'Passe à septembre 2025 et refais la même chose.',
        'Regarde ton tableau : de combien le NDVI monte-t-il ? Dans quelle zone monte-t-il le plus ?',
      ],
      etages: [['cour', 'La cour de l\'école', 'pour comprendre la lumière, les couleurs et le NDVI'], ['obs', 'Les satellites qui observent', 'pour savoir comment on fait une moyenne par mois']],
      qui: 'Le Centre de suivi écologique (CSE) estime chaque année le fourrage des pâturages du Sénégal à partir du NDVI et de mesures sur le terrain. La FAO suit les campagnes agricoles du pays avec des indicateurs de végétation vus par satellite. En février 2026, Digital Earth Africa et l\'ANSD ont signé un accord pour cartographier le riz, l\'arachide, le mil et le maïs.',
      quiSrc: [['Diouf et al. (CSE), 2014', 'https://orbi.uliege.be/bitstream/2268/203858/1/042-DIOUF-A.A.pdf'], ['FAO SMIAR/GIEWS, Sénégal', 'https://www.fao.org/giews/countrybrief/country.jsp?code=SEN&lang=fr'], ['Digital Earth Africa, févr. 2026', 'https://digitalearthafrica.org/pt/?p=5410']],
      inconnu: [
        'Un pixel vert ne dit pas si c\'est de l\'arachide, du mil ou de l\'herbe : il faut des images plus fines et des relevés au champ.',
        'La récolte de 2025 : un bon NDVI en septembre ne garantit pas une bonne récolte (ravageurs, fin des pluies trop tôt).',
        'Nos valeurs sont lues sur les couleurs d\'une image réduite : ce ne sont pas des données officielles.',
      ],
      sources: [['NASA Earth Observatory, mesurer la végétation', 'https://science.nasa.gov/earth/earth-observatory/measuring-vegetation-ndvi-evi'], GIBS, VIIRS],
      donnees: 'NDVI mensuel VIIRS (NOAA-20), NASA GIBS, moyennes de mai et de septembre 2025. Résolution 1&nbsp;km.',
    },
  ];
  return { regions, impact, list, byId: Object.fromEntries(list.map(e => [e.id, e])) };
})();
