/* SenSpaceLab — Impact: what space brings to Senegal, case by case.
 * Facts come from docs/06_impact_sources.md (every figure from a page that was actually opened, 3/12/2026)
 * and from the sourced page senegal-spatial.html. "idee" is always an imagined SenSpaceLab project, shown as such.
 * layer: an Observer snapshot (data/eo) shown under the map. swath: width seen in one pass (km).
 * radius: radio visibility circle (km). sim: revisit game, r1 = hours between two looks with ONE satellite,
 * need = hours wanted for this use (null when one geostationary satellite already does it). */
window.GL_IMPACT = {
  sectors: ['Côtes et mer', 'Eau', 'Agriculture', 'Villes', 'Climat et risques', 'Santé', 'Connectivité'],
  cases: [
    {
      id: 'erosion-saint-louis', sector: 'Côtes et mer', icon: 'wave', title: 'La mer avale la Langue', place: 'Langue de Barbarie, Saint-Louis', lat: 15.92, lon: -16.5,
      layer: ['vraie-couleur', '2025-04-04'], swath: ['Sentinel-2', 290],
      read: [['Côtes du pays', '718', 'km'], ['Brèche de 2003', '4 → 800', 'm'], ['Sentinel-2', '10', 'm/pixel']],
      pb: 'En octobre 2003, on a creusé une brèche de 4&nbsp;m dans la Langue de Barbarie pour éviter que Saint-Louis soit inondée. Elle s\'est élargie à environ 800&nbsp;m et des villages ont disparu.',
      sees: 'La position du trait de côte, image après image. Landsat (30&nbsp;m, tous les 16&nbsp;jours) et Sentinel-2 (10&nbsp;m, tous les 5&nbsp;jours avec deux satellites) gardent des dizaines d\'années d\'archives.',
      who: 'Le Centre de suivi écologique (CSE) coordonne depuis 2018 l\'Observatoire régional du littoral ouest-africain et travaille avec Digital Earth Africa. À Kafountine, certaines parties de la côte reculent de plus de 26&nbsp;m par an.',
      idee: 'Des élèves de Saint-Louis photographient la plage chaque mois au même point GPS et comparent leurs photos avec Sentinel-2.',
      classe: [['Géographie : le littoral', null], ['Maths : vitesse de recul = distance ÷ temps', null], ['Cours : la télédétection', 'cours.html#teledetection']],
      sim: { sensor: 'Sentinel-2', r1: 240, need: 72, needTxt: 'une image dans les 3 jours après chaque tempête' },
      src: [['Wikipédia, Langue de Barbarie', 'https://en.wikipedia.org/wiki/Langue_de_Barbarie'], ['Digital Earth Africa, 2026', 'https://digitalearthafrica.org/ar/?p=5416'], ['ESA SentiWiki, Sentinel-2', 'https://sentiwiki.copernicus.eu/web/s2-mission']]
    },
    {
      id: 'upwelling-peche', sector: 'Côtes et mer', icon: 'fish', title: 'Eau froide, poissons nombreux', place: 'Au large de Cayar et de la Grande Côte', lat: 14.9, lon: -17.5,
      layer: ['chlorophylle', '2025-03-01'], swath: ['Sentinel-3 OLCI', 1270],
      read: [['Emplois de la pêche', '≈ 600 000', ''], ['Protéines animales', '40 à 50', '%'], ['OLCI', '300', 'm/pixel']],
      pb: 'La pêche fait vivre environ 600&nbsp;000 personnes selon la FAO (chiffre qu\'elle dit non actualisé). Le poisson fournit 40 à 50&nbsp;% des protéines animales consommées au Sénégal.',
      sees: 'La couleur de la mer : plus il y a de plancton, plus l\'eau est verte. On en tire la chlorophylle. La température de surface montre la remontée d\'eau froide, l\'«&nbsp;upwelling&nbsp;», qui nourrit le plancton.',
      who: 'Une étude de 2016 avec des chercheurs sénégalais (Menna et al.) a montré, avec la température, la chlorophylle et les vents vus par satellite, qu\'au sud de 16°&nbsp;N l\'upwelling est le plus fort de décembre à juin.',
      idee: 'Une carte «&nbsp;mer verte, mer bleue&nbsp;» chaque semaine sur les quais de Cayar et de Joal.',
      classe: [['SVT : la chaîne alimentaire', null], ['Physique : couleur et absorption de la lumière', null], ['Observer : la couche Plancton', 'observer.html?couche=chlorophylle']],
      sim: { sensor: 'Sentinel-3 OLCI', r1: 48, need: 24, needTxt: 'une carte de la mer chaque jour' },
      src: [['IRD, Menna et al. 2016', 'https://www.documentation.ird.fr/hor/fdi:010068333'], ['FAO, profil pêche du Sénégal', 'https://fao.org/fishery/docs/DOCUMENT/fcp/fr/FI_CP_SN.pdf'], ['ESA SentiWiki, Sentinel-3', 'https://sentiwiki.copernicus.eu/web/s3-mission']]
    },
    {
      id: 'navires-invisibles', sector: 'Côtes et mer', icon: 'signal', title: 'Repérer les bateaux cachés', place: 'Zone de pêche au large de Dakar', lat: 14.6, lon: -17.9,
      layer: ['temperature-mer', '2025-03-15'], swath: ['Sentinel-1 (radar)', 250],
      read: [['Pêche illégale (Afrique de l\'Ouest)', '40', '%'], ['Navires non suivis (monde)', '≈ 75', '%'], ['Sentinel-1', '5 × 20', 'm']],
      pb: 'Selon Global Fishing Watch, 40&nbsp;% du poisson pêché en Afrique de l\'Ouest l\'est de façon illégale, le taux le plus élevé au monde.',
      sees: 'Deux choses. Les balises AIS : chaque grand navire envoie sa position par radio, et des satellites l\'entendent. Le radar de Sentinel-1 voit les coques en métal, de jour, de nuit et à travers les nuages, même quand la balise est coupée.',
      who: 'En comparant radar et balises, une étude publiée dans <i>Nature</i> (données 2017-2021) a montré qu\'environ 75&nbsp;% des navires de pêche industrielle du monde n\'apparaissaient pas dans les suivis publics. Global Fishing Watch a soutenu le Sénégal pour publier la liste de ses navires de pêche (mai 2024). L\'ASES prépare une constellation de surveillance maritime.',
      idee: 'Des CubeSats sénégalais qui captent les balises des pirogues : position en cas de naufrage, et suivi des zones de pêche.',
      classe: [['Physique : ondes radio et radar', null], ['Maths : repérage et coordonnées', null], ['Labo : le signal arrive-t-il ?', 'sims/signal.html']],
      sim: { sensor: 'Sentinel-1', r1: 288, need: 6, needTxt: 'revoir la zone toutes les 6 heures' },
      src: [['Global Fishing Watch, mai 2024', 'https://globalfishingwatch.org/statement/global-fishing-watch-commends-senegals-publication-of-fishing-vessel-list'], ['ESA, Sentinel-1 et IA', 'https://www.esa.int/Applications/Observing_the_Earth/Copernicus/Sentinel-1/Sentinel-1_and_AI_reveal_75_of_fishing_vessels_not_tracked'], ['Le Soleil, oct. 2026 (constellation)', 'sources.html#s-constellation']]
    },
    {
      id: 'mangroves', sector: 'Côtes et mer', icon: 'plant', title: 'La forêt qui pousse dans la mer', place: 'Delta du Saloum et Casamance', lat: 12.6, lon: -16.5,
      layer: ['vegetation-ndvi', '2025-10-01'], swath: ['Landsat 9', 185],
      read: [['Casamance, 2000 → 2016', '+48', 'km²'], ['Régénérée', '148', 'km²'], ['Landsat fusionné', '15', 'm/pixel']],
      pb: 'Les mangroves protègent la côte et servent de nurserie aux poissons. Leur surface a beaucoup varié depuis cinquante ans.',
      sees: 'Avec Landsat et le NDVI, on distingue la mangrove dense, la mangrove ouverte et les zones nues, sur plus de vingt ans d\'images.',
      who: 'La NASA a mesuré qu\'en Casamance, entre 2000 et 2016, la mangrove a gagné 48&nbsp;km² et s\'est régénérée sur 148&nbsp;km². Une étude de 2021 confirme la hausse au Sénégal et conseille de replanter surtout dans le Saloum.',
      idee: 'Un suivi par satellite des parcelles replantées par les écoles, avec un carnet de croissance partagé.',
      classe: [['SVT : écosystème et adaptation au sel', null], ['Géographie : estuaires et deltas', null], ['Observer : la couche Végétation', 'observer.html?couche=vegetation-ndvi']],
      sim: { sensor: 'Landsat 9', r1: 384, need: 2160, needTxt: 'une image nette par saison' },
      src: [['NASA Earth Observatory', 'https://science.nasa.gov/earth/earth-observatory/the-spread-of-mangroves-in-senegal-91867'], ['Lombard et Andrieu, 2021', 'https://www.ffem.fr/sites/ffem/files/2025-07/mangrove_senegal_landsatimagery_lombardandrieu_2021.pdf']]
    },
    {
      id: 'fleuve-lac-guiers', sector: 'Eau', icon: 'wave', title: 'Mesurer l\'eau depuis l\'orbite', place: 'Lac de Guiers et fleuve Sénégal', lat: 16.2, lon: -15.85,
      layer: ['eau-crues', '2024-10-21'], swath: ['SWOT', 120],
      read: [['Eau potable de Dakar', '65', '%'], ['SWOT, orbite répétée', '21', 'jours'], ['Bande SWOT', '120', 'km']],
      pb: 'Selon la presse (RFI, 2023), le lac de Guiers fournit 65&nbsp;% de l\'eau potable de Dakar. On ne peut pas poser des capteurs partout sur le fleuve.',
      sees: 'La hauteur de l\'eau. Le satellite SWOT (CNES et NASA, lancé le 16 décembre 2022) mesure lacs et rivières sur une bande de 120&nbsp;km. L\'altimètre de Sentinel-3 mesure lui aussi la hauteur des lacs.',
      who: 'L\'INRAE indique que ses premiers travaux SWOT ont commencé sur le bassin du fleuve Sénégal avec l\'OMVS. GaindéSat-1A a collecté des données environnementales au lac de Guiers.',
      idee: 'Des capteurs de niveau autour du lac qui envoient leurs mesures par radio au prochain satellite sénégalais.',
      classe: [['Physique : mesurer une distance par un aller-retour d\'onde', null], ['Géographie : partager l\'eau d\'un fleuve', null], ['Observer : la couche Crues', 'observer.html?couche=eau-crues']],
      sim: { sensor: 'SWOT', r1: 504, need: 168, needTxt: 'une mesure par semaine' },
      src: [['allAfrica / RFI, nov. 2023', 'https://fr.allafrica.com/stories/202311300264.html'], ['NASA JPL, mission SWOT', 'https://swot.jpl.nasa.gov/mission/overview/'], ['INRAE, SWOT', 'https://app.inrae.fr/en/breves/swot-surface-water-ocean-topography-spatial-hydrology-working-group/']]
    },
    {
      id: 'cultures', sector: 'Agriculture', icon: 'plant', title: 'Compter les champs d\'en haut', place: 'Bassin arachidier, autour de Kaolack', lat: 14.15, lon: -16.07,
      layer: ['vegetation-ndvi', '2025-09-01'], swath: ['Sentinel-2', 290],
      read: [['Champs', '< 2', 'ha souvent'], ['Bonnes réponses (ICRISAT)', '> 75', '%'], ['Sentinel-2', '5', 'jours']],
      pb: 'Les champs sont petits, souvent moins de 2&nbsp;hectares, et très variés : difficile de les recenser à pied pour prévoir les récoltes.',
      sees: 'Sentinel-2 voit 13 couleurs, dont le proche infrarouge. Avec le rouge et le proche infrarouge, on calcule le NDVI : plus il est élevé, plus la plante est verte et en bonne santé.',
      who: 'L\'ICRISAT a cartographié les cultures du Sénégal pour 2020 avec Sentinel-2 : plus de 75&nbsp;% de bonnes réponses. En février 2026, Digital Earth Africa et l\'ANSD ont signé un accord de 5 ans pour cartographier le riz, l\'arachide, le mil et le maïs.',
      idee: 'Un bulletin NDVI mensuel du champ du lycée agricole, comparé aux mesures des élèves sur le terrain.',
      classe: [['SVT : la photosynthèse', null], ['Maths : NDVI = (PIR − R) / (PIR + R)', null], ['Observer : la couche Végétation', 'observer.html?couche=vegetation-ndvi']],
      sim: { sensor: 'Sentinel-2', r1: 240, need: 120, needTxt: 'une image tous les 5 jours pendant l\'hivernage' },
      src: [['ICRISAT, 2024', 'https://oar.icrisat.org/12793/1/International%20Journal%20of%20Digital%20Earth_17_1_1-18_2024.pdf'], ['Digital Earth Africa, févr. 2026', 'https://digitalearthafrica.org/pt/?p=5410']]
    },
    {
      id: 'inondations', sector: 'Villes', icon: 'cloud', title: 'Banlieue sous les eaux', place: 'Pikine et Guédiawaye', lat: 14.75, lon: -17.39,
      layer: ['pluie', '2025-08-01'], swath: ['Sentinel-1 (radar)', 250],
      read: [['Touchés à Pikine (2009)', '360 000', 'pers.'], ['Concessions inondées', '28 053', ''], ['Radar', 'nuages', 'traversés']],
      pb: 'En 2009, les inondations ont touché 360&nbsp;000 personnes à Pikine et 22&nbsp;000 à Guédiawaye ; 28&nbsp;053 concessions ont été inondées à Pikine (ANSD).',
      sees: 'Le radar de Sentinel-1 voit à travers les nuages et la nuit. L\'eau calme renvoie peu d\'écho et apparaît sombre : on dessine les zones inondées même sous l\'orage.',
      who: 'Le 27 août 2012, la Charte internationale «&nbsp;Espace et catastrophes majeures&nbsp;» a été activée pour les inondations de Dakar, Touba, Fatick et Kaolack, à la demande de l\'UNOSAT et de la Protection civile du Sénégal.',
      idee: 'Une carte des quartiers inondables de Pikine faite par une classe, à partir d\'images radar gratuites.',
      classe: [['Physique : réflexion d\'une onde', null], ['Géographie : les risques en ville', null]],
      sim: { sensor: 'Sentinel-1', r1: 288, need: 24, needTxt: 'une carte dès le lendemain de la pluie' },
      src: [['ANSD, situation 2009', 'https://www.vie-publique.sn/documents/10139/assistance-sociale-situation-economique-et-sociale-senegal-2009-ansd'], ['Charte Espace et catastrophes majeures', 'https://disasterscharter.org/activations/flooding-in-senegal'], ['ESA SentiWiki, Sentinel-1', 'https://sentiwiki.copernicus.eu/web/s1-mission']]
    },
    {
      id: 'chaleur-dakar', sector: 'Villes', icon: 'sun', title: 'Dakar a chaud', place: 'Région de Dakar', lat: 14.72, lon: -17.4,
      layer: ['temperature-sol', '2025-04-01'], swath: ['Landsat 9', 185],
      read: [['Bâti en plus (1986 → 2023)', '+118', 'km²'], ['Eau plus fraîche de', '2 à 10', '°C'], ['Landsat thermique', '100', 'm']],
      pb: 'Entre 1986 et 2023, les surfaces bâties de la région de Dakar ont augmenté de 118&nbsp;km². Le béton et le sol nu sont les surfaces les plus chaudes.',
      sees: 'La température de la surface, calculée avec l\'infrarouge thermique de Landsat. On la compare à la végétation (NDVI) et au bâti.',
      who: 'Une étude de 2025 menée avec le CSE et l\'Université Cheikh Anta Diop montre que plus il y a de végétation, plus la surface est fraîche ; l\'eau est 2 à 10&nbsp;°C plus fraîche.',
      idee: 'La carte de chaleur de chaque cour d\'école, mesurée au thermomètre infrarouge et comparée à Landsat.',
      classe: [['Physique : rayonnement thermique, loi de Wien', null], ['Géographie : la croissance urbaine', null], ['Observer : la couche Chaleur du sol', 'observer.html?couche=temperature-sol']],
      sim: { sensor: 'Landsat 9', r1: 384, need: 384, needTxt: 'une image par mois de saison sèche' },
      src: [['Étude 2025 (CSE, UCAD)', 'https://pubs.sciepub.com/env/13/1/3/env-13-1-3.pdf'], ['NASA, Landsat 9', 'https://science.nasa.gov/mission/landsat-9']]
    },
    {
      id: 'feux', sector: 'Climat et risques', icon: 'flame', title: 'Le satellite qui voit le feu', place: 'Tambacounda, Kédougou, Kolda', lat: 13.4, lon: -13.2,
      layer: ['feux', '2025-12-01'], swath: ['MODIS', 2330],
      read: [['Brûlés en 2017-2018', '535 546', 'ha'], ['Dont Tambacounda', '46', '%'], ['MODIS', '1', 'km/pixel']],
      pb: 'Pendant la saison 2017-2018, 535&nbsp;546&nbsp;ha ont brûlé au Sénégal. Tambacounda arrive en tête (245&nbsp;554&nbsp;ha), devant Kédougou et Kolda.',
      sees: 'La chaleur des feux, dans l\'infrarouge : une «&nbsp;anomalie thermique&nbsp;». MODIS, à bord des satellites Terra et Aqua, la détecte à 1&nbsp;km près ; chaque satellite passe deux fois par jour.',
      who: 'Le CSE suit les feux par satellite depuis 1990 et publie un bilan chaque saison, du 15 octobre au 31 mai. Il distingue les feux précoces autorisés des feux tardifs.',
      idee: 'Une alerte par SMS, en langues nationales, aux villages proches d\'un feu détecté.',
      classe: [['Physique : rayonnement infrarouge des corps chauds', null], ['SVT : la savane', null], ['Observer : la couche Feux de brousse', 'observer.html?couche=feux']],
      sim: { sensor: 'MODIS', r1: 12, need: 3, needTxt: 'une alerte moins de 3 heures après le départ du feu' },
      src: [['CSE, suivi des feux 2017-2018', 'https://chm.cbd.int/api/v2013/documents/58DAD993-C79B-6275-8330-99B6F44BA483/attachments/Rapport_suivi_feux_2017-2018.pdf']]
    },
    {
      id: 'orages', sector: 'Climat et risques', icon: 'cloud', title: 'Voir l\'orage arriver', place: 'Touba', lat: 14.85, lon: -15.88,
      layer: ['pluie', '2025-09-01'], geo: true,
      read: [['Touba, 16-17 sept. 2024', '140', 'mm en 4 h'], ['Écoles fermées (Diourbel)', '130', ''], ['MTG : une image', '10', 'min']],
      pb: 'Dans la nuit du 16 au 17 septembre 2024, l\'ANACIM a mesuré 140&nbsp;mm de pluie en 4 heures à Touba. Plus de 11&nbsp;000 ménages ont été touchés et 130 écoles fermées dans la région de Diourbel.',
      sees: 'Météosat de troisième génération (MTG) reste au-dessus de l\'équateur, à 36&nbsp;000&nbsp;km : il photographie toute l\'Afrique toutes les 10 minutes et compte les éclairs.',
      who: 'L\'ANACIM utilise les images MTG pour repérer les nuages d\'orage. Elle est le centre régional pour l\'Afrique de l\'Ouest du réseau africain de prévision immédiate lancé le 18 mai 2026.',
      idee: 'Une station météo par lycée, dont les mesures sont comparées chaque jour aux images MTG.',
      classe: [['Physique : le cycle de l\'eau, l\'électricité des orages', null], ['Labo : plus haut, plus lent (orbite géostationnaire)', 'sims/kepler.html']],
      sim: { sensor: 'MTG (géostationnaire)', r1: 1 / 6, need: null, needTxt: 'suivre l\'orage minute par minute' },
      src: [['EUMETSAT, prévision des orages', 'https://www.eumetsat.int/features/forecasting-storm-speed-across-africa'], ['ESA, imageur MTG', 'https://www.esa.int/ESA_Multimedia/Images/2022/11/Meteosat_Third_Generation_Imager']]
    },
    {
      id: 'paludisme', sector: 'Santé', icon: 'target', title: 'Pluie et moustiques', place: 'Districts de Bambey et Fatick', lat: 14.5, lon: -16.4,
      layer: ['humidite-sol', '2025-08-15'],
      read: [['Villages étudiés', '575', ''], ['Habitants', '≈ 500 000', ''], ['Pluie par satellite', '≈ 25', 'km']],
      pb: 'Le paludisme ne frappe pas tous les villages de la même façon, et les «&nbsp;points chauds&nbsp;» changent d\'une année à l\'autre.',
      sees: 'La pluie estimée par satellite et le type de végétation. La pluie crée les flaques où pondent les moustiques.',
      who: 'Des chercheurs de l\'IRD ont étudié 575 villages (2008-2012) avec les données du Programme national de lutte contre le paludisme. Les villages qui recevaient la chimioprévention saisonnière avaient nettement moins de chances d\'être des points chauds.',
      idee: 'Une carte «&nbsp;risque moustiques&nbsp;» mise à jour après chaque grosse pluie, pour les postes de santé.',
      classe: [['SVT : le cycle du Plasmodium', null], ['Maths : statistiques et proportions', null], ['Observer : la couche Humidité du sol', 'observer.html?couche=humidite-sol']],
      sim: { sensor: 'pluie par satellite', r1: 24, need: 24, needTxt: 'une carte de pluie par jour' },
      src: [['BMC Infectious Diseases, 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7301493']]
    },
    {
      id: 'ecoles', sector: 'Connectivité', icon: 'school', title: 'Internet pour les écoles', place: 'Écoles loin de la fibre', lat: 13.2, lon: -12.4,
      layer: ['lumieres-nuit', '2016-01-01'], geo: true,
      read: [['Écoles à raccorder', '6 888', ''], ['Par satellite', '> 2 000', ''], ['Altitude géostationnaire', '35 786', 'km']],
      pb: 'Le gouvernement a programmé le raccordement de 6&nbsp;888 écoles et établissements à l\'internet haut débit. Plus de 2&nbsp;000 doivent l\'être par des solutions satellitaires : la fibre n\'arrive pas partout.',
      sees: 'Ici, le satellite ne regarde pas : il relaie. Une parabole sur l\'école parle à un satellite de télécommunication, qui renvoie le signal vers une station reliée à Internet.',
      who: 'Le programme de connectivité des écoles est annoncé par le gouvernement (Le Soleil, repris par Osiris, septembre 2026). L\'image montre les lumières la nuit : elles donnent une idée de l\'emplacement des villes et des réseaux.',
      idee: 'Un «&nbsp;club radio&nbsp;» par lycée qui mesure la qualité du signal satellite reçu et la compare au calcul du Labo.',
      classe: [['Physique : ondes et bilan de liaison', null], ['Labo : le signal arrive-t-il ?', 'sims/signal.html'], ['Labo : plus haut, plus lent', 'sims/kepler.html']],
      sim: { sensor: 'satellite géostationnaire', r1: 0, need: null, needTxt: 'une liaison permanente' },
      src: [['Le Soleil via Osiris, sept. 2026', 'sources.html#s-connectivite']]
    },
    {
      id: 'gaindesat', sector: 'Connectivité', icon: 'sat', title: 'Notre premier satellite', place: 'Station de Diamniadio, lac de Guiers', lat: 14.72, lon: -17.18,
      layer: ['vraie-couleur', '2025-09-17'], radius: 1410,
      read: [['En orbite', '17 mois 5 j', ''], ['Masse', '≈ 1', 'kg'], ['Coût annoncé', '≈ 700', 'M FCFA']],
      pb: 'Avant 2024, le Sénégal dépendait entièrement de satellites étrangers et formait peu d\'ingénieurs spatiaux sur place.',
      sees: 'GaindéSat-1A était un CubeSat de 10&nbsp;cm et environ 1&nbsp;kg, avec une petite caméra et une radio UHF pour relayer les données de stations au sol. Le cercle montre d\'où il était visible, à plus de 10° au-dessus de l\'horizon, quand il passait au-dessus de Dakar à 430&nbsp;km.',
      who: 'Lancé le 16 août 2024 depuis Vandenberg (Falcon 9), construit avec le Centre spatial universitaire de Montpellier, il est rentré dans l\'atmosphère le 21 janvier 2026, après 17 mois et 5 jours. GaindéSat-1B a été annoncé pour 2026.',
      idee: 'Les capteurs de pluie et de niveau d\'eau des lycées, relayés par la radio d\'un futur GaindéSat.',
      classe: [['Labo : suivre GaindéSat-1A', 'sims/gaindesat.html'], ['Labo : décode un vrai message', 'sims/decodeur.html'], ['Missions : GaindéSat-1A', 'missions.html?m=gaindesat-1a']],
      sim: { sensor: 'GaindéSat-1A', r1: 6, need: 1, needTxt: 'relever les capteurs toutes les heures' },
      src: [['allAfrica, mars 2026', 'https://fr.allafrica.com/stories/202603130295.html'], ['Space in Africa, août 2024', 'https://spaceinafrica.com/2024/08/17/senegal-launches-its-first-satellite-gaindesat-1a/'], ['Le Soleil, fin de mission', 'sources.html#s-fin-mission']]
    }
  ]
};

/* v7 (lot I): the missions that answer each use (ids of window.GL_MISSIONS, plan docs/11_refonte_v7.md §6.1) and
 * the date the facts above were checked. Status labels are the fixed table of contrats.md §9.1. The page links to
 * missions.html?m=<id>; the mission sheets themselves (need, orbit, impact) live in Missions. */
(function (D) {
  D.checked = '2026-12-03';
  D.missions = {
    'gaindesat-1a': { title: 'GaindéSat-1A', status: 'ended', label: 'Mission terminée', what: 'Le premier satellite du Sénégal, du 16/08/2024 au 21/01/2026.' },
    'gaindesat-1b': { title: 'GaindéSat-1B', status: 'announced', label: 'Annoncé', what: 'Le jumeau annoncé de 1A ; aucun lancement constaté au 04/12/2026.' },
    'constellation-securite': { title: 'Constellation de sécurité', status: 'announced', label: 'Annoncé', what: 'Annoncée le 05/06/2025 (protocole ASES et état-major) ; sa conception n’est pas publiée.' },
    'fleuve': { title: 'FLEUVE', status: 'imagined', label: 'Projet imaginé', what: 'Relayer les stations hydrométriques du fleuve pour l’alerte aux crues.' },
    'gaal': { title: 'GAAL', status: 'imagined', label: 'Projet imaginé', what: 'Balises de pirogues et sécurité des pêcheurs de Saint-Louis.' },
    'tool': { title: 'TOOL', status: 'imagined', label: 'Projet imaginé', what: 'NDVI, pluie et vérité terrain des lycées agricoles pour l’assurance indicielle.' },
    'lycees': { title: 'LYCÉES', status: 'imagined', label: 'Projet imaginé', what: 'Quatorze stations sol dans les lycées régionaux.' },
    'pikine': { title: 'PIKINE', status: 'imagined', label: 'Projet imaginé', what: 'Capteurs de niveau d’eau et cartes radar des inondations.' },
    'feux': { title: 'FEUX', status: 'imagined', label: 'Projet imaginé', what: 'Alerter les villages à partir des feux détectés par VIIRS.' },
    'air': { title: 'AIR', status: 'imagined', label: 'Projet imaginé', what: 'Brume sèche et santé : capteurs de poussière dans les lycées.' },
    'langue': { title: 'LANGUE', status: 'imagined', label: 'Projet imaginé', what: 'Suivre le trait de côte de la Langue de Barbarie.' },
    'mangroves': { title: 'MANGROVES', status: 'imagined', label: 'Projet imaginé', what: 'Les écoles suivent les replantations du Saloum.' },
    'ndox-net': { title: 'NDOX-NET', status: 'imagined', label: 'Projet imaginé', what: 'Une petite constellation de collecte commune à FLEUVE, PIKINE, AIR et LYCÉES.' },
  };
  const answers = {
    'erosion-saint-louis': ['langue'], 'upwelling-peche': ['gaal'], 'navires-invisibles': ['constellation-securite', 'gaal'],
    'mangroves': ['mangroves'], 'fleuve-lac-guiers': ['fleuve', 'ndox-net'], 'cultures': ['tool'], 'inondations': ['pikine', 'ndox-net'],
    'chaleur-dakar': ['air'], 'feux': ['feux'], 'orages': [], 'paludisme': [], 'ecoles': ['lycees'], 'gaindesat': ['gaindesat-1a', 'gaindesat-1b'],
  };
  D.cases.forEach(c => { c.missions = answers[c.id] || []; });
})(window.GL_IMPACT);
