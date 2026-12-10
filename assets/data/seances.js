/* SenSpaceLab — Le Bureau du prof: one ready-made 55-minute lesson per défi (prof.html).
 * The lesson content itself (bet, reality, why, "chez nous", recall) is read from data/defis.js; this file only adds
 * what the teacher needs around it. No dependency: loadable before or after defis.js, and from Node (tests/unit/annales.test.js).
 *
 * Curriculum links: ONLY chapters read in the official programmes published by the Office du Bac (texts checked on
 * 3/12/2026, see PROG). lien: 'direct' = the programme names the notion; 'propose' = a bridge suggested by SenSpaceLab.
 * No official text was found online for the collège and for 2nde-1re sciences physiques: the page then says
 * « à relier au programme par vos soins ».
 *
 * Schema: { id (défi id), niveau, objectif, programme: [{ classe, matiere, ref, cite?, lien, src }],
 *           materiel [text], accroche (how to stage it), essai (teacher guidance), planB (HTML), trace (one sentence to copy) }
 */
(function (root) {
  'use strict';
  const PROG = {
    pc: { label: 'Programmes de sciences physiques des Terminales S1 et S2 (Commission nationale, 2008), Office du Bac', url: 'https://officedubac.sn/wp-content/uploads/2026/01/Programme_Sciences-Physiques_Tle_LS.pdf' },
    geo: { label: 'Programme de géographie (Commission nationale, 2004), Office du Bac', url: 'https://officedubac.sn/wp-content/uploads/2026/01/Programme_Geographie_Tle.pdf' },
    maths: { label: 'Programmes de mathématiques des Terminales S1 et S3 (2006), Office du Bac', url: 'https://officedubac.sn/wp-content/uploads/2026/01/Programme_Maths-LS.pdf' },
  };

  // Durations of the loop, in minutes (55 in all). The recall is best asked at the start of a lesson 3 days later.
  const ETAPES = [
    ['accroche', 'Accroche', 5], ['pari', 'Le pari', 5], ['essai', 'L\'essai', 15], ['confrontation', 'La confrontation', 10],
    ['pourquoi', 'Le pourquoi', 10], ['chezNous', 'Chez nous', 5], ['rappel', 'Le rappel', 5],
  ];

  const BASE = ['Un ordinateur et un vidéoprojecteur (ou un téléphone de l\'enseignant, écran tourné vers la classe)', 'Le tableau et la craie'];

  const S = [
    {
      id: 'echelles', niveau: '6e à Terminale', objectif: 'Placer l\'ISS, le satellite de la télé et la Lune à l\'échelle d\'un ballon, et en conclure que l\'orbite basse est tout près de la Terre.',
      programme: [{ classe: '6e', matiere: 'Géographie', ref: 'Leçon 1 « Étude de situation (localisation-carte) »', cite: 'définir les notions suivantes : carte, échelle, légende, situation, latitude, longitude', lien: 'propose', src: 'geo' }],
      materiel: ['Un ballon de foot (ou une orange)', 'Une ficelle de 8 m'],
      accroche: 'Montrez le ballon à la classe : « Voici la Terre. » Faites passer le ballon de main en main.',
      essai: 'Au projecteur, laissez trois élèves placer l\'ISS, puis le satellite de la télé et la Lune. Faites dire la distance à voix haute avant chaque clic.',
      planB: 'Tracez au tableau un cercle de 22&nbsp;cm pour la Terre. L\'ISS est un trait de craie collé au cercle. Mesurez 62&nbsp;cm à la règle pour le satellite de la télé. Pour la Lune, comptez les pas jusqu\'au fond de la classe.',
      trace: 'À l\'échelle d\'un ballon de foot, l\'ISS vole à moins d\'un centimètre de la surface : l\'espace commence très près.',
    },
    {
      id: 'ombre', niveau: '4e à Terminale', objectif: 'Expliquer pourquoi, à Dakar, l\'ombre de midi ne disparaît que deux jours par an, par l\'inclinaison de l\'axe de la Terre.',
      programme: [{ classe: '2nde', matiere: 'Géographie', ref: 'Première partie « La Terre dans le système solaire », leçon 2 « Les mouvements de la Terre »', cite: 'comprendre les mouvements de la Terre', lien: 'direct', src: 'geo' }],
      materiel: ['Un bâton droit ou une règle posée debout', 'Une lampe torche (le Soleil)'],
      accroche: 'Demandez qui a déjà vu son ombre disparaître à midi. Laissez deux ou trois élèves raconter.',
      essai: 'Au projecteur, changez la date mois par mois. Arrêtez-vous quand l\'ombre de midi change de côté : faites noter les deux dates trouvées.',
      planB: 'Au tableau, dessinez la Terre penchée de 23,4&nbsp;° en quatre positions autour du Soleil. Un élève tient une règle debout devant la lampe torche et fait varier l\'angle : la classe observe la longueur de l\'ombre.',
      trace: 'Entre les deux tropiques, le Soleil de midi passe à la verticale deux fois par an ; l\'inclinaison de l\'axe de la Terre fait les saisons.',
    },
    {
      id: 'gravite', niveau: '4e à Terminale S', objectif: 'Établir qu\'à 400&nbsp;km la pesanteur vaut encore près de 90&nbsp;% de sa valeur au sol, et expliquer l\'impesanteur par la chute libre.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P4 Gravitation universelle', cite: 'les images rapportées de l\'espace montrent les astronautes et leur matériel qui flottent dans la cabine du satellite (activité préparatoire)', lien: 'direct', src: 'pc' }],
      materiel: ['Une bouteille plastique percée, de l\'eau, une bassine (dehors)'],
      accroche: 'Décrivez une vidéo de l\'ISS : les astronautes flottent, une goutte d\'eau reste en l\'air. Demandez : « Qu\'est-ce que ça veut dire ? »',
      essai: 'Au projecteur, tirez le boulet du canon de Newton à faible vitesse : il retombe toujours. Faites remarquer qu\'aucune vitesse ne l\'empêche d\'être attiré.',
      planB: 'Au tableau, dessinez la Terre et l\'ISS à 400&nbsp;km (un trait presque collé au cercle). Écrivez g = g<sub>0</sub>&nbsp;R²/(R+h)² et faites calculer g à 400&nbsp;km. Puis lâchez une craie et un livre en même temps : ils tombent ensemble.',
      trace: 'Dans l\'ISS, la pesanteur existe : les astronautes flottent parce qu\'ils tombent en même temps que la station.',
    },
    {
      id: 'orbite', niveau: '4e à Terminale S', objectif: 'Comprendre qu\'un satellite est un projectile qui tombe sans cesse en ratant la Terre, et trouver la vitesse de satellisation.',
      programme: [
        { classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P3 Applications des bases de la dynamique', cite: 'mouvements d\'un projectile dans le champ de pesanteur uniforme : chute parabolique', lien: 'direct', src: 'pc' },
        { classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P4 Gravitation universelle', cite: 'vitesse de satellisation', lien: 'direct', src: 'pc' }],
      materiel: ['Un écrou et une ficelle de 50&nbsp;cm à 1&nbsp;m (dans la cour)'],
      accroche: 'Racontez l\'idée de Newton : une montagne très haute au-dessus de Dakar, un canon à l\'horizontale. Que devient le boulet si on le tire de plus en plus vite ?',
      essai: 'Au projecteur, laissez la classe proposer des vitesses. Visez d\'abord Bamako, puis le tour complet de la Terre. Notez chaque vitesse au tableau.',
      planB: 'Au tableau, tracez la Terre et une montagne. Tracez trois trajectoires de plus en plus longues, puis une qui fait le tour. Un élève tourne une craie au bout d\'un fil et lâche : la craie part tout droit.',
      trace: 'Un satellite tombe tout le temps ; sa vitesse horizontale est assez grande pour que la Terre se courbe sous lui aussi vite qu\'il tombe.',
    },
    {
      id: 'plus-haut', niveau: '2nde à Terminale S, licence', objectif: 'Vérifier que la période augmente avec l\'altitude, utiliser T²/r³ = constante et trouver l\'altitude géostationnaire.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P4 Gravitation universelle', cite: 'troisième loi de Kepler : T²/r³ = constante ; représentation et exploitation de la courbe T² = f(r³)', lien: 'direct', src: 'pc' }],
      materiel: ['Une balle et deux ficelles (50&nbsp;cm et 1&nbsp;m)', 'Une calculatrice par binôme'],
      accroche: 'Écrivez au tableau : « GaindéSat-1A : environ 15 tours par jour. Satellite de la télé : 1 tour par jour. » Demandez lequel va le plus vite.',
      essai: 'Au projecteur, faites régler l\'altitude pour obtenir 15 tours par jour, puis l\'orbite géostationnaire. Relevez l\'altitude et la période à chaque fois dans un tableau.',
      planB: 'Au tableau, recopiez trois couples (altitude, période) calculés à l\'avance. Faites calculer r = R + h puis T²/r³ par chaque binôme : la classe constate que le rapport ne change pas.',
      trace: 'Plus un satellite est haut, plus il va lentement et plus son tour dure longtemps : T²/r³ est le même pour tous les satellites de la Terre.',
    },
    {
      id: 'ombre-terre', niveau: '3e à Terminale', objectif: 'Calculer la part d\'un tour passée dans l\'ombre de la Terre et justifier la batterie d\'un satellite.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P13 Effet photoélectrique : mise en évidence et interprétation', cite: 'cellule photoélectrique', lien: 'propose', src: 'pc' }],
      materiel: ['Une calculatrice solaire ou une petite cellule et une LED', 'Un ballon et une lampe torche'],
      accroche: 'Montrez une calculatrice solaire et couvrez sa cellule avec la main. Demandez ce que fait un satellite quand il passe derrière la Terre.',
      essai: 'Au projecteur, réglez panneaux et batterie pour que le satellite survive aux passages dans l\'ombre. Faites prévoir avant chaque réglage.',
      planB: 'Au tableau, dessinez la Terre, deux rayons de Soleil parallèles qui la frôlent et l\'orbite. Les élèves hachurent la part de l\'orbite dans l\'ombre et la mesurent au rapporteur.',
      trace: 'En orbite basse, un satellite passe environ un tiers de chaque tour dans l\'ombre de la Terre ; il vit alors sur sa batterie.',
    },
    {
      id: 'fusee', niveau: '4e à Terminale S', objectif: 'Expliquer la propulsion par action et réaction, y compris dans le vide, et l\'intérêt des étages.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P1 Cinématique du point', cite: 'loi de composition des vitesses : calculer la vitesse d\'éjection des gaz d\'une fusée par rapport à un référentiel autre que celui de la fusée', lien: 'direct', src: 'pc' }],
      materiel: ['Un ballon de baudruche', 'Une ficelle tendue et une paille (fusée-ballon)'],
      accroche: 'Gonflez un ballon de baudruche et lâchez-le. Demandez : « Sur quoi a-t-il poussé ? »',
      essai: 'Au projecteur, essayez d\'abord un seul étage, puis deux. Faites comparer la vitesse finale et le carburant restant.',
      planB: 'Au tableau, dessinez la fusée et deux flèches de même longueur : « la fusée pousse les gaz » et « les gaz poussent la fusée ». Puis dessinez la même fusée dans le vide : les flèches restent.',
      trace: 'Une fusée éjecte des gaz vers l\'arrière ; les gaz la poussent vers l\'avant, avec ou sans air autour.',
    },
    {
      id: 'signal', niveau: '1re à Terminale, licence', objectif: 'Relier la puissance reçue à la distance du satellite et trouver l\'élévation minimale pour recevoir un message.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P10 Oscillations électriques libres et oscillations électriques forcées', cite: 'l\'antenne d\'un récepteur radio reçoit des signaux de fréquences différentes (activité préparatoire)', lien: 'propose', src: 'pc' }],
      materiel: ['Une petite radio FM à piles', 'Du papier aluminium'],
      accroche: 'Allumez une radio FM puis enveloppez-la de papier aluminium. Demandez pourquoi le son s\'arrête.',
      essai: 'Au projecteur, baissez l\'élévation du satellite pas à pas. Arrêtez-vous quand le message ne passe plus : notez l\'angle.',
      planB: 'Au tableau, tracez la Terre, un point « Dakar » et l\'orbite à 500&nbsp;km. Tracez la distance au satellite quand il est au-dessus, puis quand il est à l\'horizon : mesurez les deux et comparez.',
      trace: 'À distance double, la puissance reçue est divisée par quatre : un satellite haut dans le ciel s\'entend mieux.',
    },
    {
      id: 'message', niveau: '4e à Terminale, licence', objectif: 'Lire une vraie trame : convertir des octets de l\'hexadécimal vers le binaire et le décimal, et comprendre le rôle d\'un format.',
      programme: [{ classe: 'Tle S1, S3', matiere: 'Mathématiques', ref: 'Arithmétique', cite: 'système de numération à base dix, à base deux, à base cinq, à base seize', lien: 'direct', src: 'maths' }],
      materiel: ['Une lampe torche (pour envoyer des 0 et des 1)'],
      accroche: 'Écrivez au tableau une ligne de la vraie trame en hexadécimal. Demandez : « Qu\'est-ce qui est écrit ? »',
      essai: 'Au projecteur, décodez ensemble les premiers octets jusqu\'au nom du satellite. Faites convertir un octet par les élèves avant chaque clic.',
      planB: 'Au tableau, écrivez quatre octets en hexadécimal. Chaque binôme convertit un octet en binaire puis en décimal, puis en lettre avec une table ASCII recopiée au tableau.',
      trace: 'Un octet, c\'est 8 bits et 256 valeurs possibles ; c\'est le format de trame qui dit ce que chaque octet veut dire.',
    },
    {
      id: 'vie-1a', niveau: '4e à Terminale, licence', objectif: 'Expliquer la rentrée de GaindéSat-1A par le freinage de l\'air résiduel, de plus en plus fort quand l\'altitude baisse.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P3 Applications des bases de la dynamique', cite: 'chute verticale dans un fluide', lien: 'propose', src: 'pc' }],
      materiel: ['Une feuille de papier et une feuille roulée en boule'],
      accroche: 'Lâchez une feuille à plat et une feuille en boule. Demandez pourquoi elles n\'arrivent pas ensemble.',
      essai: 'Au projecteur, parcourez la vie du satellite et faites repérer le moment où la courbe d\'altitude plonge.',
      planB: 'Au tableau, recopiez trois altitudes de GaindéSat-1A relevées dans la simulation (début, milieu, fin de vie). Faites calculer la perte d\'altitude par mois sur chaque période.',
      trace: 'À 500&nbsp;km il reste un peu d\'air ; il freine le satellite, qui descend dans un air plus dense : la chute s\'accélère jusqu\'à la rentrée.',
    },
    {
      id: 'gps', niveau: '6e à Terminale, licence', objectif: 'Retrouver une position à partir de trois distances et relier la précision du GPS à celle des horloges.',
      programme: [{ classe: '6e', matiere: 'Géographie', ref: 'Leçon 1 « Étude de situation (localisation-carte) »', cite: 'définir les notions suivantes : carte, échelle, légende, situation, latitude, longitude, orientation', lien: 'direct', src: 'geo' }],
      materiel: ['Trois ficelles et des craies (dans la cour)'],
      accroche: 'Demandez : « Au milieu du Ferlo, sans réseau, comment la carte de ton téléphone sait-elle où tu es ? »',
      essai: 'Au projecteur, tracez un cercle, puis deux, puis trois. Faites dire combien de points restent possibles après chaque cercle.',
      planB: 'Au tableau, placez trois points A, B et C. Avec un compas de tableau (ou une ficelle et une craie), tracez trois cercles de rayons donnés : leur point commun est la position cherchée.',
      trace: 'Le GPS mesure des temps de trajet ; avec trois distances, un seul point convient.',
    },
    {
      id: 'geo', niveau: '2nde à Terminale S, licence', objectif: 'Déterminer les caractéristiques de l\'orbite géostationnaire et expliquer pourquoi une parabole reste fixe.',
      programme: [{ classe: 'Tle S1, S2', matiere: 'Sciences physiques', ref: 'P4 Gravitation universelle', cite: 'déterminer les caractéristiques de l\'orbite d\'un satellite géostationnaire', lien: 'direct', src: 'pc' }],
      materiel: ['Une photo ou la vue d\'une parabole du quartier', 'Un rapporteur'],
      accroche: 'Montrez une parabole du quartier (par la fenêtre ou en photo). Demandez : « Pourquoi ne bouge-t-elle jamais ? »',
      essai: 'Au projecteur, placez le satellite à différentes altitudes jusqu\'à obtenir un tour en un jour. Faites relever l\'altitude trouvée.',
      planB: 'Au tableau, tracez la Terre vue du pôle Nord et un satellite sur une orbite plus grande. Faites tourner la Terre d\'un quart de tour et le satellite d\'un quart de tour : Dakar voit toujours le satellite au même endroit.',
      trace: 'Un satellite géostationnaire tourne au-dessus de l\'équateur en un jour sidéral, dans le même sens que la Terre : il paraît immobile.',
    },
  ];

  root.GL_SEANCES = { PROG, ETAPES, BASE, list: S, byId: Object.fromEntries(S.map(s => [s.id, s])) };
  if (typeof module === 'object' && module.exports) module.exports = root.GL_SEANCES;
})(typeof window !== 'undefined' ? window : globalThis);
