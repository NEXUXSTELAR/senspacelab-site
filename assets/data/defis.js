/* SenSpaceLab v6 — the challenges ("défis"), single source of truth for the hub.
 * Every challenge follows the same loop: accroche -> je parie -> j’essaie -> je compare -> pourquoi -> chez nous.
 * Figures are computed by GLPhysics (load js/core/physics.js before this file) or carry a source URL.
 *
 * Schema of a défi:
 *  id, etage (id in ETAGES), module (number in the programme, docs/10_refonte_hub_brainstorm.md §4.5),
 *  titre, notion, niveaux ['college'|'lycee'|'terminale'|'universite'], duree (minutes),
 *  accroche (situation lived in Senegal),
 *  pari: { q, options: [[text, why-it-is-tempting]], ok }   the bet; options are built on real misconceptions
 *  essai: { src (page relative to site root), ch: [simId, challengeId] | null, consigne }
 *  reel: what really happens (HTML), shown next to the bet
 *  pourquoi: { q, options: [[text, feedback-if-wrong]], ok, explication (HTML) }
 *  chezNous: { texte (HTML), liens: [[label, href]] }
 *  experience: id of the hands-on experiment in data/etabli.js (or null)
 *  rappel: { q, options: [text], ok, explication }   new situation, asked again days later
 *  sources: [[label, url]]
 */
(function (root) {
  'use strict';
  const P = root.GLPhysics;
  const fr = (x, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

  // computed once, shown in texts
  const g400 = P.gravityAt(400), g400p = Math.round(g400 / P.C.G0 * 100);
  const v400 = P.circularSpeed(400);
  const ecl500 = P.eclipseFraction(500), t500 = P.period(500) / 60;
  const hGeo = P.geoAltitude(), vGeo = P.circularSpeed(hGeo);
  const ball = { r: 11, iss: 400 / 6371 * 110, geo: 35786 / 6371 * 11, lune: 384400 / 6371 * 0.11 }; // ball of 22 cm: mm, cm, m
  const t600 = P.period(600) / 60;

  /* The sky above you, from the schoolyard to the Moon (the Colonne). Altitudes: sources in docs/10 §4.5. */
  const ETAGES = [
    { id: 'cour', alt: '0 m', nom: 'La cour de l’école', idee: 'Le Soleil, l’ombre, la lumière et les échelles : tout commence au sol.' },
    { id: 'air', alt: '10 km', nom: 'L’air et les nuages', idee: 'Ce que l’atmosphère laisse passer, et ce qu’elle cache aux satellites.' },
    { id: 'karman', alt: '100 km', nom: 'La limite de l’espace', idee: 'La ligne de Kármán : au-dessus, plus d’air pour voler. Il faut une fusée.' },
    { id: 'leo', alt: '400 km', nom: 'L’orbite basse', idee: 'L’ISS, GaindéSat-1A : on tombe sans arrêt autour de la Terre.' },
    { id: 'obs', alt: '700 à 800 km', nom: 'Les satellites qui observent', idee: 'Images du Sénégal : résolution, revisite, mesure sur image.' },
    { id: 'gnss', alt: '20 200 km', nom: 'Les satellites GPS', idee: 'Des horloges en orbite qui permettent à ton téléphone de se situer.' },
    { id: 'geo', alt: '35 786 km', nom: 'L’orbite géostationnaire', idee: 'Un tour en un jour : la télé, la météo, le satellite qui ne bouge pas.' },
    { id: 'lune', alt: '384 400 km', nom: 'La Lune', idee: 'Phases, croissant, éclipses : ce qu’on voit depuis le Sénégal.' },
  ];

  const D = [
    {
      id: 'echelles', etage: 'cour', module: 1, duree: 3, niveaux: ['college', 'lycee', 'terminale', 'universite'],
      titre: 'L’espace est-il loin ?', notion: 'Les échelles : Terre, ISS, satellites, Lune',
      accroche: 'Prends un ballon de foot de 22&nbsp;cm : c’est la Terre. La Station spatiale internationale tourne autour, à 400&nbsp;km d’altitude.',
      pari: { q: 'Sur ce ballon, à quelle distance de la surface faut-il placer l’ISS ?', ok: 0, options: [
        ['À moins d’un centimètre', ''],
        ['À une trentaine de centimètres', 'Beaucoup de gens imaginent l’espace très loin, bien au-dessus de nous.'],
        ['À trois mètres', 'On confond souvent l’ISS avec la Lune, qui est bien plus loin.']] },
      essai: { src: 'sims/echelles.html', ch: ['echelles', 'iss'], consigne: 'Place l’ISS au-dessus du ballon, puis le satellite de la télé et la Lune.' },
      reel: `À l’échelle du ballon, l’ISS vole à <b>${fr(ball.iss)}&nbsp;mm</b> de la surface, l’épaisseur d’un ongle. Le satellite de la télé est à <b>${fr(ball.geo, 0)}&nbsp;cm</b>, la Lune à <b>${fr(ball.lune)}&nbsp;m</b>.`,
      pourquoi: { q: 'Alors, si l’ISS est si proche, pourquoi les astronautes flottent-ils ?', ok: 2, options: [
        ['Parce qu’il n’y a plus de gravité là-haut', 'À 400 km, la Terre attire encore presque autant qu’au sol. Le défi « Flotter dans l’ISS » le montre.'],
        ['Parce qu’ils sont trop loin pour être attirés', 'À l’échelle du ballon, ils sont à 7 mm : la Terre les attire très fort.'],
        ['Parce que l’ISS et eux tombent ensemble, sans arrêt, autour de la Terre', '']],
        explication: 'Ils sont attirés presque autant qu’au sol, mais ils tombent en même temps que la station : rien ne les plaque contre le plancher. C’est la chute libre.' },
      chezNous: { texte: 'Les satellites qui photographient le Sénégal volent entre 500 et 800&nbsp;km : à peine plus d’un centimètre au-dessus du ballon. C’est pour ça qu’ils voient si bien les champs, les côtes et les villes.', liens: [['Voir le Sénégal d’en haut', 'observer.html'], ['Monter à l’orbite basse', 'cours.html?vue=ciel#leo']] },
      experience: 'ballon',
      rappel: { q: 'À l’échelle d’un ballon de 22 cm, où se trouve la Lune ?', ok: 1, options: ['À 30 cm', 'À plus de 6 m', 'À 100 m'], explication: `Environ ${fr(ball.lune)} m : 384 400 km rapportés au rayon de la Terre (6 371 km).` },
      sources: [['Altitude de l’ISS, NASA', 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/'], ['Distance Terre-Lune, NASA', 'https://science.nasa.gov/moon/facts/']],
    },
    {
      id: 'ombre', etage: 'cour', module: 2, duree: 6, niveaux: ['college', 'lycee', 'terminale'],
      titre: 'Le jour sans ombre', notion: 'Le Soleil à midi, la latitude, les saisons',
      accroche: 'Plante un bâton bien droit dans la cour, à Dakar, et regarde son ombre à midi (au midi du Soleil, pas forcément à 12 h à la montre).',
      pari: { q: 'À Dakar, l’ombre du bâton disparaît-elle à midi ?', ok: 2, options: [
        ['Oui, chaque jour à midi', 'On dit souvent que « le Soleil est au-dessus de la tête à midi ».'],
        ['Jamais, il y a toujours une ombre', 'C’est vrai en Europe, où le Soleil n’est jamais au zénith.'],
        ['Seulement quelques jours dans l’année', '']] },
      essai: { src: 'sims/gnomon.html', ch: ['gnomon', 'zenith'], consigne: 'Change la date et trouve un jour où l’ombre de midi disparaît à Dakar.' },
      reel: 'À Dakar, le Soleil ne passe exactement au-dessus de la tête que <b>deux jours par an</b>, un au printemps et un en été (la simulation calcule les dates). Le reste de l’année, l’ombre de midi pointe vers le nord ou vers le sud.',
      pourquoi: { q: 'Pourquoi le Soleil de midi n’est-il pas toujours à la verticale ?', ok: 1, options: [
        ['Parce que la Terre se rapproche et s’éloigne du Soleil', 'La distance au Soleil change très peu et ne fait pas les saisons.'],
        ['Parce que l’axe de la Terre est incliné : au fil de l’année, le Soleil de midi monte et descend dans le ciel', ''],
        ['Parce que les nuages dévient la lumière', 'Les nuages cachent le Soleil, ils ne déplacent pas l’ombre.']],
        explication: 'L’axe de la Terre est incliné de 23,4°. Le Soleil de midi est à la verticale d’une latitude qui va et vient entre les deux tropiques. Dakar (14,7° N) est entre les tropiques : le Soleil y passe au zénith deux fois par an.' },
      chezNous: { texte: 'La hauteur du Soleil règle la chaleur et la saison des pluies. Les satellites mesurent ensuite la pluie et la végétation de chaque hivernage.', liens: [['La pluie vue d’en haut', 'observer.html#pluie'], ['Mesurer la latitude de ton école', 'etabli.html#gnomon']] },
      experience: 'gnomon',
      rappel: { q: 'À Paris (48,9° N), l’ombre de midi disparaît-elle un jour de l’année ?', ok: 0, options: ['Jamais', 'Deux fois par an', 'Chaque été'], explication: 'Paris est au nord du tropique du Cancer (23,4° N) : le Soleil n’y est jamais à la verticale.' },
      sources: [['Inclinaison de l’axe terrestre, NASA', 'https://science.nasa.gov/earth/facts/']],
    },
    {
      id: 'gravite', etage: 'leo', module: 7, duree: 5, niveaux: ['college', 'lycee', 'terminale'],
      titre: 'Flotter dans l’ISS', notion: 'La gravité existe en orbite',
      accroche: 'Dans les vidéos de la Station spatiale, les astronautes flottent et les gouttes d’eau restent en l’air.',
      pari: { q: 'À 400 km d’altitude, la Terre attire-t-elle encore les astronautes ?', ok: 1, options: [
        ['Non, il n’y a plus de gravité dans l’espace', 'C’est l’idée la plus répandue, même chez les adultes : on voit flotter, on en conclut qu’il n’y a plus de poids.'],
        ['Oui, presque autant qu’au sol', ''],
        ['Un peu, environ dix fois moins qu’au sol', 'On imagine que la gravité diminue très vite avec l’altitude.']] },
      essai: { src: 'sims/canon-newton.html', ch: ['canon', 'bamako'], consigne: 'Tire le boulet et regarde : il retombe toujours, attiré par la Terre.' },
      reel: `À 400 km, la pesanteur vaut <b>${fr(g400)}&nbsp;m/s²</b>, soit <b>${g400p}&nbsp;%</b> de celle du sol (calcul avec la loi de Newton). Un astronaute de 60&nbsp;kg y est attiré presque autant qu’à Dakar.`,
      pourquoi: { q: 'Si la gravité est là, pourquoi flottent-ils ?', ok: 0, options: [
        ['Parce que la station et eux tombent ensemble : rien ne les retient, ils sont en chute libre', ''],
        ['Parce que la station les protège de la gravité', 'Aucune paroi n’arrête la gravité.'],
        ['Parce qu’ils sont trop légers', 'Un astronaute pèse autant qu’au sol ; c’est la chute commune qui le fait flotter.']],
        explication: 'Dans un ascenseur dont le câble casse, tu flotterais aussi par rapport à la cabine. L’ISS est un ascenseur qui tombe en permanence, mais qui va si vite à l’horizontale qu’il rate toujours la Terre.' },
      chezNous: { texte: 'GaindéSat-1A, le premier satellite du Sénégal, tombait de la même façon autour de la Terre, à environ 500&nbsp;km.', liens: [['Défi : faire le tour de la Terre', 'defi.html?id=orbite'], ['Mission GaindéSat-1A', 'missions.html?m=gaindesat-1a']] },
      experience: 'bouteille',
      rappel: { q: 'Un satellite à 800 km est-il encore attiré par la Terre ?', ok: 2, options: ['Non, il est trop haut', 'Seulement s’il est lourd', 'Oui, encore à près de 80 % de la pesanteur au sol'], explication: `À 800 km, la pesanteur vaut ${fr(P.gravityAt(800))} m/s² (calcul).` },
      sources: [['Idées fausses des élèves sur la gravité, Harvard CfA', 'https://www.cfa.harvard.edu/news/what-do-students-know']],
    },
    {
      id: 'orbite', etage: 'leo', module: 8, duree: 6, niveaux: ['college', 'lycee', 'terminale'],
      titre: 'Le boulet qui fait le tour de la Terre', notion: 'Orbiter, c’est tomber en ratant la Terre',
      accroche: 'En 1687, Newton imagine un canon au sommet d’une très haute montagne. Mettons-la au-dessus de Dakar.',
      pari: { q: 'Que faut-il pour que le boulet fasse le tour complet de la Terre ?', ok: 1, options: [
        ['Le tirer vers le haut, plus haut que l’air', 'On pense qu’il faut monter « au-dessus de la gravité ». Mais la gravité n’a pas de plafond.'],
        ['Le tirer à l’horizontale, assez vite', ''],
        ['C’est impossible, il retombe toujours', 'Il retombe bien toujours… mais s’il va assez vite, le sol se courbe sous lui aussi vite qu’il tombe.']] },
      essai: { src: 'sims/canon-newton.html', ch: ['canon', 'orbit'], consigne: 'Trouve la vitesse qui fait faire au boulet le tour complet de la Terre.' },
      reel: `Vers <b>${fr(P.circularSpeed(0))}&nbsp;km/s</b> à l’horizontale (près de 28&nbsp;000&nbsp;km/h), le boulet tombe autant que la Terre se courbe sous lui : il ne touche plus jamais le sol. À 400&nbsp;km d’altitude, il suffit de ${fr(v400)}&nbsp;km/s.`,
      pourquoi: { q: 'Pourquoi un satellite ne tombe-t-il pas ?', ok: 2, options: [
        ['Parce qu’il est au-dessus de la gravité', 'La gravité ne s’arrête pas : à 400 km, elle vaut encore 88 % de celle du sol.'],
        ['Parce que ses moteurs le maintiennent en l’air', 'Un satellite en orbite n’a pas besoin de moteur pour rester en orbite.'],
        ['Il tombe en permanence, mais il va si vite à l’horizontale qu’il rate toujours la Terre', '']],
        explication: 'Un satellite tombe tout le temps. Sa vitesse horizontale fait que la Terre se dérobe sous lui à chaque instant. C’est ce qu’on appelle une orbite.' },
      chezNous: { texte: 'GaindéSat-1A a été mis sur une orbite basse en août 2024 par une fusée partagée. Il a fait environ 15 tours de la Terre par jour.', liens: [['Défi : la vie de GaindéSat-1A', 'defi.html?id=vie-1a'], ['Défi : plus haut, plus lent', 'defi.html?id=plus-haut']] },
      experience: 'ecrou',
      rappel: { q: 'Un boulet tiré à 3 km/s à l’horizontale depuis la montagne…', ok: 0, options: ['retombe sur la Terre, plus loin', 'fait le tour de la Terre', 's’échappe dans l’espace'], explication: 'Trop lent : il faut environ 8 km/s pour l’orbite, 11 km/s pour s’échapper.' },
      sources: [['Lancement de GaindéSat-1A, UN-SPIDER', 'https://un-spider.org/news-and-events/news/senegal-successfully-launches-first-satellite-gaindesat-1a']],
    },
    {
      id: 'plus-haut', etage: 'leo', module: 9, duree: 6, niveaux: ['lycee', 'terminale', 'universite'],
      titre: 'Plus haut, plus lent', notion: 'La troisième loi de Kepler',
      accroche: 'GaindéSat-1A faisait environ 15 tours de la Terre par jour. Le satellite qui diffuse la télé n’en fait qu’un.',
      pari: { q: 'Plus un satellite est haut, plus il va…', ok: 1, options: [
        ['vite : il a plus de chemin à faire', 'Il a bien plus de chemin à faire, mais il va moins vite : ses tours durent beaucoup plus longtemps.'],
        ['lentement', ''],
        ['à la même vitesse, quelle que soit l’altitude', 'La vitesse dépend de l’attraction de la Terre, qui diminue avec la distance.']] },
      essai: { src: 'sims/kepler.html', ch: ['kepler', 'quinze'], consigne: 'Règle l’altitude pour que le satellite A fasse 15 tours par jour.' },
      reel: `À 600&nbsp;km, un tour dure <b>${fr(t600)}&nbsp;min</b>. À ${fr(hGeo, 0)}&nbsp;km, il dure un jour entier, à seulement ${fr(vGeo)}&nbsp;km/s (calculs par la 3<sup>e</sup> loi de Kepler).`,
      pourquoi: { q: 'Pourquoi un satellite plus haut va-t-il moins vite ?', ok: 0, options: [
        ['La Terre l’attire moins fort : une vitesse plus faible suffit pour ne pas tomber vers elle', ''],
        ['L’air le freine davantage en haut', 'C’est l’inverse : il y a moins d’air en haut.'],
        ['Ses moteurs sont réglés pour', 'Aucun moteur : la vitesse est imposée par l’altitude.']],
        explication: 'Plus loin, la gravité est plus faible : il faut moins de vitesse pour « rater la Terre ». Et le tour est plus long. Kepler : T² / r³ est le même pour tous les satellites de la Terre.' },
      chezNous: { texte: 'Les satellites d’observation passent au-dessus du Sénégal à heure fixe, plusieurs fois par semaine. Pour en voir le pays tout le temps, il en faut plusieurs.', liens: [['Combien de satellites pour surveiller la pêche ?', 'observer.html?usage=navires-invisibles'], ['Défi : le satellite qui ne bouge pas', 'defi.html?id=geo']] },
      experience: 'ficelle',
      rappel: { q: 'Deux satellites : A à 500 km, B à 2 000 km. Lequel fait le plus de tours par jour ?', ok: 0, options: ['A', 'B', 'Autant l’un que l’autre'], explication: `A : ${fr(P.revsPerDay(500))} tours par jour ; B : ${fr(P.revsPerDay(2000))} (calcul).` },
      sources: [['Programme de sciences physiques de Terminale S, Office du Bac', 'https://officedubac.sn/wp-content/uploads/2026/01/Programme_Sciences-Physiques_Tle_LS.pdf']],
    },
    {
      id: 'ombre-terre', etage: 'leo', module: 10, duree: 8, niveaux: ['college', 'lycee', 'terminale', 'universite'],
      titre: 'La nuit du satellite', notion: 'L’énergie à bord, les éclipses',
      accroche: 'Un petit satellite comme GaindéSat-1A vit grâce à ses panneaux solaires et à une batterie.',
      pari: { q: 'Un satellite à 500 km d’altitude est-il toujours au soleil ?', ok: 1, options: [
        ['Oui, dans l’espace il fait toujours jour', 'L’espace est noir mais on imagine le satellite toujours éclairé.'],
        ['Non, il passe un bon tiers de chaque tour dans l’ombre de la Terre', ''],
        ['Non, il est dans le noir la moitié de la journée, comme nous', 'Il ne suit pas notre jour : il fait un tour en une heure et demie.']] },
      essai: { src: 'sims/energie.html', ch: ['energie', 'eclipse'], consigne: 'Règle panneaux et batterie pour que le satellite survive aux passages dans l’ombre.' },
      reel: `À 500&nbsp;km, un tour dure ${fr(t500, 0)}&nbsp;min, dont jusqu’à <b>${fr(ecl500 * t500, 0)}&nbsp;min dans l’ombre</b> de la Terre (${Math.round(ecl500 * 100)}&nbsp;%, calcul). Cela fait une quinzaine de « nuits » par jour.`,
      pourquoi: { q: 'Que fait le satellite pendant ces nuits ?', ok: 2, options: [
        ['Il s’éteint et se rallume au soleil', 'S’il s’éteignait, il perdrait le contrôle et risquerait de geler.'],
        ['Il reçoit de l’énergie depuis le sol', 'Aucune station ne lui envoie d’énergie.'],
        ['Il vit sur sa batterie, rechargée au soleil pendant le reste du tour', '']],
        explication: 'La batterie stocke l’énergie des panneaux pendant la partie éclairée et la rend dans l’ombre. Les ingénieurs dimensionnent panneaux et batterie pour tenir chaque nuit, pendant des années.' },
      chezNous: { texte: 'GaindéSat-1A envoyait la tension de sa batterie dans ses messages radio : on peut la lire dans une vraie trame reçue.', liens: [['Défi : décoder un vrai message', 'defi.html?id=message'], ['Le CubeSat démonté', 'missions.html?m=gaindesat-1a']] },
      experience: 'cellule',
      rappel: { q: 'Un satellite géostationnaire (36 000 km) passe-t-il souvent dans l’ombre de la Terre ?', ok: 1, options: ['À chaque tour, comme en orbite basse', 'Rarement : seulement autour des équinoxes, et peu de temps', 'Jamais'], explication: 'Très loin, l’ombre de la Terre est petite vue du satellite : il n’y entre qu’autour des équinoxes, au plus un peu plus d’une heure par jour.' },
      sources: [['Télémesures de GaindéSat-1A, SatNOGS', 'https://db.satnogs.org/satellite/60529']],
    },
    {
      id: 'fusee', etage: 'karman', module: 6, duree: 8, niveaux: ['college', 'lycee', 'terminale'],
      titre: 'Pousser sur rien', notion: 'Action et réaction, les étages d’une fusée',
      accroche: 'Au-dessus de 100 km, il n’y a presque plus d’air. Pourtant, les fusées continuent d’accélérer.',
      pari: { q: 'Comment une fusée avance-t-elle dans le vide ?', ok: 1, options: [
        ['Elle pousse sur l’air ; dans le vide, elle ne peut plus accélérer', 'On imagine les gaz qui « s’appuient » sur l’air derrière.'],
        ['Elle éjecte des gaz très vite vers l’arrière, et les gaz la poussent vers l’avant', ''],
        ['Elle profite de l’attraction de la Lune', 'La Lune est bien trop loin pour aider au décollage.']] },
      essai: { src: 'sims/fusee.html', ch: ['fusee', 'deux'], consigne: 'Mets le satellite en orbite avec deux étages.' },
      reel: 'Dans le vide, la fusée accélère <b>mieux</b> qu’au sol : rien ne la freine. Pour atteindre l’orbite, il faut environ 9&nbsp;km/s de vitesse au total, d’où des étages qu’on lâche quand ils sont vides.',
      pourquoi: { q: 'Pourquoi lâche-t-on des étages en route ?', ok: 0, options: [
        ['Pour ne plus porter le poids des réservoirs vides', ''],
        ['Parce qu’ils risqueraient d’exploser', 'On les sépare pour gagner en masse, pas par sécurité.'],
        ['Pour faire tomber la fusée moins vite', 'C’est pour aller plus vite, pas moins.']],
        explication: 'Chaque kilo de réservoir vide qu’on garde mange du carburant. En se séparant des étages vides, la fusée garde son énergie pour la charge utile : le satellite.' },
      chezNous: { texte: 'GaindéSat-1A est parti en août 2024 sur une fusée qui emportait des dizaines de petits satellites à la fois : un lancement partagé, bien moins cher pour un petit pays.', liens: [['Le lancement de GaindéSat-1A', 'missions.html?m=gaindesat-1a']] },
      experience: 'fusee-eau',
      rappel: { q: 'Un astronaute qui lance une clé à molette devant lui, dans l’espace…', ok: 2, options: ['ne bouge pas', 'avance avec la clé', 'recule'], explication: 'Action et réaction : il pousse la clé vers l’avant, la clé le pousse vers l’arrière. C’est le principe de la fusée.' },
      sources: [['Idée fausse : la fusée pousse sur l’air, Science Learning Hub', 'https://sciencelearn.org.nz/resources/390-rockets-and-thrust']],
    },
    {
      id: 'signal', etage: 'leo', module: 11, duree: 8, niveaux: ['lycee', 'terminale', 'universite'],
      titre: 'L’antenne sur le toit', notion: 'Ondes radio, liaison, effet Doppler',
      accroche: 'Un satellite comme GaindéSat-1A émet avec à peine la puissance d’un téléphone, depuis plus de 500 km.',
      pari: { q: 'Avec une petite antenne fixe sur un toit, quand l’entend-on le mieux ?', ok: 2, options: [
        ['Tout le temps, de partout', 'Il faut que le satellite soit au-dessus de l’horizon : il n’est visible que quelques minutes par passage.'],
        ['Quand il est juste au-dessus de l’horizon', 'Au ras de l’horizon, il est le plus loin et le signal traverse plus d’obstacles.'],
        ['Quand il est assez haut dans le ciel, donc plus proche', '']] },
      essai: { src: 'sims/signal.html', ch: ['signal', 'seuil'], consigne: 'Trouve l’élévation minimale où le message passe.' },
      reel: 'Le signal s’affaiblit avec le carré de la distance. Quand le satellite est haut dans le ciel, il est 3 à 4 fois plus proche qu’à l’horizon : le message passe à partir d’une certaine élévation, que la simulation calcule.',
      pourquoi: { q: 'Pourquoi le signal est-il plus fort quand le satellite est haut ?', ok: 1, options: [
        ['Parce que le satellite émet plus fort quand il nous voit', 'Il émet toujours pareil.'],
        ['Parce qu’il est plus proche : l’onde s’étale sur une surface plus petite', ''],
        ['Parce que l’air est plus chaud', 'L’air joue peu à ces fréquences.']],
        explication: 'Une onde s’étale dans toutes les directions : à distance double, sa puissance reçue est divisée par quatre. Les ingénieurs font un « bilan de liaison » pour savoir si le message passera.' },
      chezNous: { texte: 'Des radioamateurs du monde entier ont capté GaindéSat-1A et partagé ses messages en ligne. Une simple antenne sur un toit de Dakar suffisait.', liens: [['Défi : décoder un vrai message', 'defi.html?id=message']] },
      experience: 'radio-alu',
      rappel: { q: 'Le satellite passe deux fois plus loin. La puissance reçue est…', ok: 1, options: ['divisée par 2', 'divisée par 4', 'la même'], explication: 'Loi en carré de la distance : 2 × plus loin, 4 × moins de puissance.' },
      sources: [['Observations de GaindéSat-1A, SatNOGS', 'https://db.satnogs.org/satellite/60529']],
    },
    {
      id: 'message', etage: 'leo', module: 12, duree: 8, niveaux: ['college', 'lycee', 'terminale', 'universite'],
      titre: 'Le vrai message de GaindéSat-1A', notion: 'Information numérique : bits, octets, trame',
      accroche: 'Un radioamateur a reçu ce message de GaindéSat-1A : une suite de 158 octets. Rien d’autre que des 0 et des 1.',
      pari: { q: 'Comment un satellite envoie-t-il une information ?', ok: 0, options: [
        ['En suite de 0 et de 1, codés dans une onde radio', ''],
        ['En photos, comme sur WhatsApp', 'Une photo, c’est aussi des 0 et des 1, transmis sur une onde radio.'],
        ['En lumière, avec un laser', 'Ça existe pour quelques satellites, mais GaindéSat-1A utilisait la radio.']] },
      essai: { src: 'sims/decodeur.html', ch: ['decodeur', 'nom'], consigne: 'Décode la trame et trouve le nom caché du satellite.' },
      reel: 'Chaque octet (8 bits) code un nombre de 0 à 255. Selon la règle choisie, ce nombre devient une lettre, une tension de batterie ou une température. Le nom du satellite est caché dans les premiers octets.',
      pourquoi: { q: 'Pourquoi a-t-on besoin d’un « format de trame » ?', ok: 1, options: [
        ['Pour rendre le message plus joli', 'Le format sert à comprendre, pas à décorer.'],
        ['Pour savoir quel octet veut dire quoi : sans cette règle, ce ne sont que des nombres', ''],
        ['Pour le chiffrer', 'Les messages amateurs ne sont pas chiffrés ; le format est public.']],
        explication: 'L’émetteur et le récepteur partagent une convention : tel octet est l’indicatif, tel autre la tension. C’est la même idée qu’un alphabet partagé.' },
      chezNous: { texte: 'GaindéSat-1A devait aussi relever des données de capteurs au sol, comme le niveau d’eau du lac de Guiers, et les renvoyer en messages.', liens: [['La mission GaindéSat-1A', 'missions.html?m=gaindesat-1a']] },
      experience: 'lampe-binaire',
      rappel: { q: 'Combien de valeurs différentes peut coder un octet ?', ok: 2, options: ['8', '100', '256'], explication: '8 bits : 2⁸ = 256 valeurs, de 0 à 255.' },
      sources: [['Trames de GaindéSat-1A, SatNOGS', 'https://db.satnogs.org/satellite/60529']],
    },
    {
      id: 'vie-1a', etage: 'leo', module: 13, duree: 6, niveaux: ['college', 'lycee', 'terminale', 'universite'],
      titre: 'La vie de GaindéSat-1A', notion: 'Le frottement de l’air, la chute, la rentrée',
      accroche: 'GaindéSat-1A, premier satellite du Sénégal, a été lancé le 16 août 2024 à environ 500&nbsp;km d’altitude.',
      pari: { q: 'Combien de temps est-il resté en orbite ?', ok: 1, options: [
        ['Il y est toujours : un satellite reste là-haut pour toujours', 'Très haut, c’est presque vrai. Mais à 500 km, il reste un peu d’air.'],
        ['Un peu moins d’un an et demi', ''],
        ['Une dizaine d’années', 'C’est l’ordre de grandeur pour un satellite plus haut, ou plus lourd et moins large.']] },
      essai: { src: 'sims/vie-1a.html', ch: ['vie1a', 'chute'], consigne: 'Parcours la vie du satellite et repère quand sa chute s’accélère.' },
      reel: 'Son altitude, mesurée par ses positions publiées, a baissé de plus en plus vite. Il est rentré dans l’atmosphère et s’est consumé en <b>janvier 2026</b>, environ 17 mois après son lancement.',
      pourquoi: { q: 'Pourquoi sa chute s’accélère-t-elle à la fin ?', ok: 0, options: [
        ['Plus il descend, plus l’air est dense et le freine fort', ''],
        ['Parce que sa batterie se vide', 'La batterie ne le fait pas voler : il n’a pas de moteur.'],
        ['Parce que la Lune l’attire', 'La Lune ne joue presque pas sur un satellite aussi proche de la Terre.']],
        explication: 'À 500 km, il reste un tout petit peu d’air. Il freine le satellite, qui descend ; plus bas l’air est plus dense, donc il freine plus : la chute s’emballe. C’est aussi ce qui évite que l’orbite basse se remplisse de débris.' },
      chezNous: { texte: 'Le Sénégal a annoncé d’autres satellites après GaindéSat-1A (annonce, à suivre).', liens: [['Le Sénégal et l’espace', 'senegal-spatial.html'], ['Défi : la nuit du satellite', 'defi.html?id=ombre-terre']] },
      experience: 'feuille',
      rappel: { q: 'Deux satellites identiques : un à 400 km, un à 700 km. Lequel rentrera le premier ?', ok: 0, options: ['Celui à 400 km', 'Celui à 700 km', 'En même temps'], explication: 'Plus bas, l’air est plus dense : le freinage est plus fort.' },
      sources: [['Éléments orbitaux publiés de GaindéSat-1A (NORAD 60529), CelesTrak et SatNOGS', 'https://db.satnogs.org/satellite/60529'], ['Lancement, UN-SPIDER', 'https://un-spider.org/news-and-events/news/senegal-successfully-launches-first-satellite-gaindesat-1a']],
    },
    {
      id: 'gps', etage: 'gnss', module: 15, duree: 6, niveaux: ['college', 'lycee', 'terminale', 'universite'],
      titre: 'Où suis-je ?', notion: 'Le GPS : trilatération et horloges',
      accroche: 'Au milieu du Ferlo, sans réseau, la carte de ton téléphone sait encore où tu es.',
      pari: { q: 'Comment ton téléphone connaît-il sa position ?', ok: 1, options: [
        ['Il envoie sa position au satellite, qui la lui renvoie', 'Le téléphone n’émet rien vers les satellites GPS.'],
        ['Il écoute les signaux de plusieurs satellites et calcule lui-même sa distance à chacun', ''],
        ['Il demande à l’antenne téléphonique la plus proche', 'Ça aide en ville, mais le GPS marche sans réseau.']] },
      essai: { src: 'sims/gps.html', ch: ['gps', 'trois'], consigne: 'Retrouve le téléphone avec trois cercles.' },
      reel: 'Chaque satellite envoie l’heure exacte de son émission. Le téléphone en déduit la distance (temps × vitesse de la lumière). Avec trois distances, un seul point convient ; un quatrième satellite corrige l’horloge du téléphone.',
      pourquoi: { q: 'Pourquoi les horloges doivent-elles être si précises ?', ok: 2, options: [
        ['Pour afficher la bonne heure', 'C’est un bonus ; le vrai enjeu est la distance.'],
        ['Parce que les satellites bougent', 'Ils bougent, mais ce n’est pas la raison principale.'],
        ['Parce que la lumière parcourt 300 m en une microseconde : une petite erreur d’heure devient une grosse erreur de position', '']],
        explication: 'La lumière va à 300 000 km/s. Une erreur d’horloge d’un millionième de seconde déplace ta position de 300 m. Les satellites GPS embarquent des horloges atomiques.' },
      chezNous: { texte: 'Au Sénégal, le GNSS sert au cadastre et à la sécurisation des terres : des stations de référence permettent des mesures au centimètre.', liens: [['Les usages au Sénégal', 'observer.html']] },
      experience: 'ficelles',
      rappel: { q: 'Avec seulement deux distances à deux satellites, ta position est…', ok: 1, options: ['connue exactement', 'l’un de deux points possibles', 'impossible à approcher'], explication: 'Deux cercles se coupent en deux points : il en faut un troisième.' },
      sources: [['Le système GPS, gps.gov', 'https://www.gps.gov/systems/gps/space/'], ['Stations GNSS au Sénégal (PROCASEF), AllAfrica', 'https://fr.allafrica.com/stories/202504010585.html']],
    },
    {
      id: 'geo', etage: 'geo', module: 16, duree: 6, niveaux: ['lycee', 'terminale', 'universite'],
      titre: 'Le satellite qui ne bouge pas', notion: 'L’orbite géostationnaire',
      accroche: 'Une parabole de télé reste pointée au même endroit du ciel, jour et nuit, pendant des années.',
      pari: { q: 'Le satellite visé par la parabole est-il immobile dans l’espace ?', ok: 1, options: [
        ['Oui, il est arrêté au-dessus de nous', 'S’il était arrêté, il tomberait.'],
        ['Non, il tourne autour de la Terre en exactement un jour, au même rythme qu’elle', ''],
        ['Non, il tourne très lentement, un tour par an', 'Un tour par an, ce serait la Terre autour du Soleil.']] },
      essai: { src: 'sims/kepler.html', ch: ['kepler', 'geo'], consigne: 'Place le satellite A en orbite géostationnaire.' },
      reel: `À <b>${fr(hGeo, 0)}&nbsp;km</b> au-dessus de l’équateur, un tour dure un jour : le satellite file à <b>${fr(vGeo)}&nbsp;km/s</b>, mais il garde la même place dans notre ciel car la Terre tourne avec lui.`,
      pourquoi: { q: 'Pourquoi faut-il qu’il soit au-dessus de l’équateur ?', ok: 0, options: [
        ['Pour tourner dans le même sens et le même plan que la Terre', ''],
        ['Parce que la gravité y est plus forte', 'Elle est presque la même partout à cette altitude.'],
        ['Parce que c’est plus près du Soleil', 'Rien à voir avec le Soleil.']],
        explication: 'Toutes les orbites ont leur centre au centre de la Terre. Seule une orbite dans le plan de l’équateur peut suivre la rotation de la Terre point par point. Vue de Dakar (14,7° N), elle est donc vers le sud.' },
      chezNous: { texte: 'Les satellites météo géostationnaires photographient l’Afrique de l’Ouest toutes les 15 minutes, ce qui aide à suivre les orages.', liens: [['Les orages vus d’en haut', 'observer.html?usage=orages']] },
      experience: 'parabole',
      rappel: { q: 'Depuis Dakar, une parabole qui vise un satellite géostationnaire pointe plutôt…', ok: 2, options: ['vers le nord', 'à la verticale', 'vers le sud'], explication: 'L’orbite géostationnaire est au-dessus de l’équateur, au sud de Dakar.' },
      sources: [['Orbite géostationnaire', 'https://en.wikipedia.org/wiki/Geostationary_orbit'], ['Suivi des orages, EUMETSAT', 'https://www.eumetsat.int/features/forecasting-storm-speed-across-africa']],
    },
  ];

  root.GL_DEFIS = { etages: ETAGES, list: D, byId: Object.fromEntries(D.map(d => [d.id, d])) };
  if (typeof module === 'object' && module.exports) module.exports = root.GL_DEFIS;
})(typeof window !== 'undefined' ? window : globalThis);
