/* SenSpaceLab — L’Établi: hands-on experiments with cheap material (etabli.html, experience.html?id=…).
 * Load after js/core/physics.js and js/core/etabli.js: figures shown in texts are computed there (tested).
 *
 * Schema of an experiment:
 *  id, defi (id in data/defis.js), titre, question, duree (minutes), dureeTxt, lieu, format ('court'|'moyen'|'long'),
 *  materiel [text], securite [text] | null (shown first), etapes [{ t: HTML, fig?: SVG }], fig (main drawing, SVG),
 *  mesure { intro, fields [{ id, label, unit?, type: 'number'|'select'|'text'|'date'|'ville', min?, max?, step?, options? }] }
 *    -> compared in js/pages/etabli.js (function COMPARE[id]),
 *  passe (HTML, what happens), planB (HTML, the chalk-and-blackboard version), sources [[label, url]].
 * Prices: none is sourced yet, so the material only says "trouvable au marché" when relevant.
 */
(function (root) {
  'use strict';
  const P = root.GLPhysics, E = root.GLEtabli;
  const fr = (x, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

  /* ---------- line drawings: technical style, stroke = currentColor, dimension lines ("cotes") in ink-3 ---------- */
  const svg = (w, h, alt, body) => `<svg class="fig" viewBox="0 0 ${w} ${h}" role="img" aria-label="${alt}">${body}</svg>`;
  const ln = (x1, y1, x2, y2, c = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${c ? ` class="${c}"` : ''}/>`;
  const pa = (d, c = '') => `<path d="${d}"${c ? ` class="${c}"` : ''}/>`;
  const ci = (x, y, r, c = '') => `<circle cx="${x}" cy="${y}" r="${r}"${c ? ` class="${c}"` : ''}/>`;
  const re = (x, y, w, h, c = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${c ? ` class="${c}"` : ''}/>`;
  const tx = (x, y, t, a = 'start', c = '') => `<text x="${x}" y="${y}" text-anchor="${a}"${c ? ` class="${c}"` : ''}>${t}</text>`;
  function head(x1, y1, x2, y2, c = '') { // arrow head at (x2, y2)
    const a = Math.atan2(y2 - y1, x2 - x1), k = 7, s = 0.42;
    const p = t => `${(x2 - k * Math.cos(a + t)).toFixed(1)},${(y2 - k * Math.sin(a + t)).toFixed(1)}`;
    return `<polyline points="${p(s)} ${x2},${y2} ${p(-s)}"${c ? ` class="${c}"` : ''}/>`;
  }
  const arrow = (x1, y1, x2, y2, c = '') => ln(x1, y1, x2, y2, c) + head(x1, y1, x2, y2, c);
  // dimension line with two arrow heads, value written in the middle (offset dx, dy)
  const cote = (x1, y1, x2, y2, t, dx = 0, dy = -5, a = 'middle') => ln(x1, y1, x2, y2, 'k') + head(x2, y2, x1, y1, 'k') + head(x1, y1, x2, y2, 'k') + tx((x1 + x2) / 2 + dx, (y1 + y2) / 2 + dy, t, a, 'kt');
  // ground line with hatching (technical drawing symbol)
  function ground(x1, x2, y) { let h = ln(x1, y, x2, y); for (let x = x1 + 4; x < x2; x += 10) h += ln(x, y + 1, x - 6, y + 7, 'h'); return h; }
  // dashed arc of a circle (angles in degrees, SVG y axis pointing down)
  const arc = (cx, cy, r, a1, a2) => { const p = a => [(cx + r * Math.cos(a * Math.PI / 180)).toFixed(1), (cy + r * Math.sin(a * Math.PI / 180)).toFixed(1)]; const [x1, y1] = p(a1), [x2, y2] = p(a2); return pa(`M${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2}`, 'k d'); };
  const sun = (x, y) => ci(x, y, 9, 'sun') + [0, 45, 90, 135, 180, 225, 270, 315].map(d => { const r = d * Math.PI / 180; return ln((x + 13 * Math.cos(r)).toFixed(1), (y + 13 * Math.sin(r)).toFixed(1), (x + 18 * Math.cos(r)).toFixed(1), (y + 18 * Math.sin(r)).toFixed(1), 'sun'); }).join('');
  const person = (x, y, s = 1) => ci(x, y - 46 * s, 6 * s) + ln(x, y - 40 * s, x, y - 18 * s) + ln(x, y - 18 * s, x - 7 * s, y) + ln(x, y - 18 * s, x + 7 * s, y) + ln(x, y - 34 * s, x - 9 * s, y - 24 * s);
  const bottle = (x, y, h = 70, w = 26) => pa(`M${x - w / 2},${y} v${-h + 18} q0,-8 8,-12 v-6 h${w - 16} v6 q8,4 8,12 v${h - 18} z`);

  const ball = E.ballScale(22 * Math.PI);
  const g400 = P.gravityAt(400), v400 = P.circularSpeed(400);
  const f500 = P.eclipseFraction(500), t500 = P.period(500) / 60;
  const hGeo = P.geoAltitude();

  const VILLES = [ // latitude N, longitude (east positive). Source shown on the pages.
    ['dakar', 'Dakar', 14.69, -17.45], ['saint-louis', 'Saint-Louis', 16.02, -16.49], ['thies', 'Thiès', 14.79, -16.93],
    ['louga', 'Louga', 15.62, -16.22], ['touba', 'Touba', 14.85, -15.88], ['kaolack', 'Kaolack', 14.15, -16.07],
    ['podor', 'Podor', 16.65, -14.96], ['matam', 'Matam', 15.66, -13.26], ['tambacounda', 'Tambacounda', 13.77, -13.67],
    ['kolda', 'Kolda', 12.89, -14.94], ['ziguinchor', 'Ziguinchor', 12.58, -16.27], ['kedougou', 'Kédougou', 12.56, -12.18],
  ];
  const SRC_VILLES = ['Coordonnées des villes, Wikipédia (fiche de chaque ville)', 'https://fr.wikipedia.org/wiki/Liste_des_villes_du_S%C3%A9n%C3%A9gal'];

  const L = [
    /* ------------------------------------------------------------------ 1 */
    {
      id: 'ballon', defi: 'echelles', duree: 20, dureeTxt: '20 min', lieu: 'Dans la cour ou un couloir', format: 'long',
      titre: 'La Terre en ballon de foot', question: 'Si la Terre était un ballon, où faudrait-il mettre l’ISS, le satellite de la télé et la Lune&nbsp;?',
      materiel: ['Un ballon (de foot, de hand, ou une orange)', 'Une ficelle de 8&nbsp;m environ', 'Un mètre ruban ou une règle', 'Un petit caillou ou une boule de papier pour la Lune', 'De la craie'],
      securite: null,
      fig: svg(340, 150, 'Le ballon à gauche, l’ISS presque collée à sa surface, le satellite de la télé à 62 centimètres, la Lune à plus de 6 mètres.',
        ground(10, 330, 120) + ci(40, 98, 22) + cote(18, 136, 62, 136, 'Ø 22 cm', 0, 12) + ci(64, 80, 2) + tx(70, 66, `ISS ${fr(ball.issMm)} mm`) +
        ci(150, 98, 3) + cote(62, 98, 147, 98, `${fr(ball.geoCm, 0)} cm`, 0, -6) + tx(150, 84, 'télé', 'middle') +
        ln(200, 92, 208, 104) + ln(206, 92, 214, 104) + ci(300, 98, 6) + cote(214, 98, 293, 98, `${fr(ball.moonM)} m`, 0, -6) + tx(300, 84, 'Lune', 'middle')),
      etapes: [
        { t: 'Mesure le tour du ballon avec la ficelle (le plus grand tour), puis la longueur de ficelle avec le mètre. Note la valeur&nbsp;: c’est ta mesure.',
          fig: svg(200, 110, 'Une ficelle fait le tour du ballon à l’équateur.', ci(80, 55, 38) + pa('M42,55 q38,16 76,0', '') + pa('M42,55 q38,-10 76,0', 'k') + arrow(118, 55, 170, 55) + tx(172, 59, 'tour')) },
        { t: 'Avant de calculer, parie&nbsp;: à combien de centimètres du ballon placerais-tu l’ISS&nbsp;? Écris ton pari.' },
        { t: 'Tape ton tour de ballon ci-dessous&nbsp;: la page calcule les trois distances à l’échelle de <b>ton</b> ballon.' },
        { t: 'Place les trois objets dans la cour avec la ficelle et la craie&nbsp;: un trait pour le satellite de la télé, un caillou pour la Lune.',
          fig: svg(220, 80, 'Le ballon posé au sol, une ficelle tendue jusqu’au caillou qui figure la Lune.', ground(10, 210, 60) + ci(30, 46, 14) + ln(44, 46, 196, 46, 'k') + ci(200, 52, 4) + tx(200, 36, 'Lune', 'middle')) },
      ],
      mesure: { intro: 'Tape le tour de ton ballon et ton pari.', fields: [
        { id: 'tour', label: 'Tour du ballon', unit: 'cm', type: 'number', min: 10, max: 200, step: 0.5 },
        { id: 'pari', label: 'Ton pari pour l’ISS, avant de calculer', unit: 'cm', type: 'number', min: 0, max: 1000, step: 0.1 }] },
      passe: `La Terre a un rayon de 6&nbsp;371&nbsp;km&nbsp;; l’ISS vole à environ 400&nbsp;km. À l’échelle d’un ballon de 22&nbsp;cm, l’ISS est donc à ${fr(ball.issMm)}&nbsp;mm de la surface&nbsp;: l’épaisseur d’un ongle. L’espace commence tout près. Ce sont les satellites de la télé (${fr(hGeo, 0)}&nbsp;km) et surtout la Lune qui sont loin.`,
      planB: 'Au tableau, trace un cercle de 22&nbsp;cm de diamètre pour la Terre. L’ISS est un trait de craie collé au cercle (7&nbsp;mm). Pour la télé, mesure 62&nbsp;cm à la règle du tableau. Pour la Lune, compte les pas jusqu’au fond de la classe, puis au-delà de la porte&nbsp;: 6,6&nbsp;m.',
      sources: [['Altitude de l’ISS, NASA', 'https://www.nasa.gov/international-space-station/space-station-facts-and-figures/'], ['Distance Terre-Lune, NASA', 'https://science.nasa.gov/moon/facts/']],
    },
    /* ------------------------------------------------------------------ 2 */
    {
      id: 'gnomon', defi: 'ombre', duree: 150, dureeTxt: '2 h 30 autour de midi (un relevé toutes les 30 min, puis toutes les 10 min)', lieu: 'Dans la cour, au soleil', format: 'long',
      titre: 'Le bâton et la craie', question: 'Avec un bâton et son ombre, peux-tu trouver la latitude de ton école, comme Ératosthène il y a plus de 2&nbsp;000 ans&nbsp;?',
      materiel: ['Un bâton bien droit de 1&nbsp;m environ (manche à balai)', 'Un fil à plomb (une ficelle et un écrou)', 'De la craie', 'Un mètre ruban', 'Une montre ou un téléphone pour l’heure', 'Une boussole si possible (sinon, repère le nord avec l’ombre la plus courte)'],
      securite: ['Ne regarde jamais le Soleil, ni à l’œil nu ni avec des lunettes de soleil. On regarde seulement l’ombre, par terre.', 'Plante le bâton loin du passage des autres élèves.'],
      fig: svg(340, 170, 'Un bâton vertical sur un sol plat, le Soleil en haut à gauche, l’ombre au sol, la hauteur du bâton et la longueur de l’ombre cotées.',
        sun(60, 30) + ln(68, 38, 240, 130, 'k d') + ground(20, 330, 130) + ln(240, 130, 240, 40) + ln(240, 130, 300, 130, 'thick') +
        cote(256, 40, 256, 130, 'bâton h', 6, 0, 'start') + cote(240, 148, 300, 148, 'ombre s', 0, 14) + pa('M205,130 A35,35 0 0 1 209.1,113.6', 'k') + tx(194, 124, 'α', 'middle', 'kt')),
      etapes: [
        { t: 'Plante le bâton bien vertical&nbsp;: vérifie avec le fil à plomb, de deux côtés.',
          fig: svg(160, 120, 'Le fil à plomb pend à côté du bâton : les deux doivent être parallèles.', ground(10, 150, 105) + ln(70, 105, 70, 20) + ln(90, 22, 90, 90, 'k') + pa('M86,90 h8 l-4,8 z') + tx(98, 60, 'fil à plomb')) },
        { t: 'À partir de 11&nbsp;h 30 (heure de ta montre), marque le bout de l’ombre à la craie toutes les 30&nbsp;min, puis toutes les 10&nbsp;min autour de l’heure donnée par la page. Écris l’heure à côté de chaque marque.',
          fig: svg(220, 110, 'Vu de dessus : le pied du bâton et une série de marques de craie en arc, la plus proche est l’ombre de midi.', ci(110, 90, 3) + [[40, 40], [70, 28], [110, 24], [150, 28], [180, 40]].map(([x, y], i) => ln(110, 90, x, y, i === 2 ? '' : 'k d') + ci(x, y, 2.5)).join('') + tx(110, 16, 'la plus courte = midi', 'middle')) },
        { t: 'Repère la marque la plus proche du bâton&nbsp;: c’est l’ombre de midi solaire. Mesure sa longueur et la hauteur du bâton au-dessus du sol.' },
        { t: 'Regarde de quel côté pointe cette ombre&nbsp;: vers le nord ou vers le sud. Tape tout ci-dessous avec la date&nbsp;: la page calcule ta latitude.' },
      ],
      mesure: { intro: 'Tape la date, ta ville, puis la hauteur du bâton et l’ombre la plus courte.', fields: [
        { id: 'ville', label: 'Ta ville (pour comparer)', type: 'ville' },
        { id: 'date', label: 'Date de la mesure', type: 'date' },
        { id: 'baton', label: 'Hauteur du bâton', unit: 'cm', type: 'number', min: 10, max: 500, step: 0.5 },
        { id: 'ombre', label: 'Ombre la plus courte', unit: 'cm', type: 'number', min: 0, max: 2000, step: 0.5 },
        { id: 'dir', label: 'L’ombre pointe vers', type: 'select', options: [['nord', 'le nord'], ['sud', 'le sud']] }] },
      passe: 'L’angle entre le bâton et le rayon de Soleil, à midi, dépend de deux choses&nbsp;: ta latitude et la date (le Soleil de midi monte et descend au fil de l’année, car l’axe de la Terre est incliné de 23,4°). Connaissant la date, on retrouve la latitude. Ératosthène avait fait le même raisonnement entre Syène et Alexandrie pour mesurer la Terre.',
      planB: 'Au tableau&nbsp;: trace le sol, un bâton de 30&nbsp;cm et l’ombre de midi du jour (la page te donne sa longueur pour Dakar). Les élèves mesurent l’angle au rapporteur de tableau et retrouvent la latitude avec la déclinaison du jour, écrite au tableau.',
      sources: [['Équations de position du Soleil, NOAA', 'https://gml.noaa.gov/grad/solcalc/solareqns.PDF'], ['Inclinaison de l’axe terrestre, NASA', 'https://science.nasa.gov/earth/facts/'], SRC_VILLES],
    },
    /* ------------------------------------------------------------------ 3 */
    {
      id: 'bouteille', defi: 'gravite', duree: 10, dureeTxt: '10 min', lieu: 'Dehors (ça mouille)', format: 'court',
      titre: 'La bouteille percée qui tombe', question: 'Une bouteille percée laisse couler son eau. Et si on la lâche&nbsp;?',
      materiel: ['Une bouteille plastique de 1,5&nbsp;L', 'Un clou chauffé ou une pointe de compas pour percer', 'De l’eau', 'Une bassine ou un coin de terre pour la chute', 'Un camarade pour filmer au ralenti (si un téléphone est disponible)'],
      securite: ['Un adulte perce la bouteille (clou chaud ou pointe&nbsp;: risque de brûlure ou de piqûre).', 'Lâche-la dehors, sur un sol qui peut être mouillé, personne en dessous.'],
      fig: svg(260, 180, 'Une bouteille percée près du fond : à gauche, tenue, un jet d’eau sort ; à droite, en chute, plus de jet.',
        bottle(60, 120) + pa('M73,108 q22,4 34,40', 'w') + tx(60, 150, 'tenue', 'middle') + ground(10, 250, 168) +
        bottle(180, 110) + ln(193, 98, 197, 98) + arrow(220, 60, 220, 120) + tx(226, 92, 'chute') + tx(180, 140, 'lâchée', 'middle')),
      etapes: [
        { t: 'Fais percer un trou de 3 à 5&nbsp;mm près du fond. Bouche-le avec le doigt et remplis la bouteille, sans bouchon.' },
        { t: 'Tiens-la en l’air et retire le doigt&nbsp;: l’eau sort en jet.' },
        { t: 'Lâche-la d’au moins 2&nbsp;m (depuis un escalier ou bras tendus). Regarde le trou pendant la chute.' },
        { t: 'Note la hauteur de chute et ce que tu as vu.' },
      ],
      mesure: { intro: 'Tape la hauteur de chute et ce que tu as vu.', fields: [
        { id: 'h', label: 'Hauteur de chute', unit: 'm', type: 'number', min: 0.5, max: 20, step: 0.1 },
        { id: 'vu', label: 'Pendant la chute, l’eau…', type: 'select', options: [['coule', 'coule encore'], ['arrete', 's’arrête ou presque'], ['pasvu', 'je n’ai pas pu voir']] }] },
      passe: `Pendant la chute, l’eau et la bouteille tombent ensemble, à la même vitesse&nbsp;: l’eau ne « pèse » plus sur le fond, elle ne sort plus. C’est ce qui arrive dans l’ISS, qui tombe en permanence autour de la Terre. La gravité, elle, est toujours là&nbsp;: à 400&nbsp;km, elle vaut encore ${fr(g400)}&nbsp;m/s² (calcul).`,
      planB: 'Au tableau, dessine la bouteille en trois positions de chute, avec une flèche « poids » identique sur l’eau et sur la bouteille. Question à la classe&nbsp;: «&nbsp;si les deux tombent pareil, qu’est-ce qui pousse l’eau vers le trou&nbsp;?&nbsp;»',
      sources: [['Idées fausses des élèves sur la gravité, Harvard CfA', 'https://www.cfa.harvard.edu/news/what-do-students-know']],
    },
    /* ------------------------------------------------------------------ 4 */
    {
      id: 'ecrou', defi: 'orbite', duree: 10, dureeTxt: '10 min', lieu: 'Dans la cour, avec de la place', format: 'court',
      titre: 'L’écrou qu’on lâche', question: 'Tu fais tourner un écrou au bout d’une ficelle, puis tu lâches. Où part-il&nbsp;?',
      materiel: ['Un gros écrou ou une petite bouteille d’eau', 'Une ficelle de 50&nbsp;cm à 1&nbsp;m', 'De la craie pour marquer où il tombe'],
      securite: ['Tout le monde derrière toi, rien de fragile devant. On lâche vers un espace vide.', 'Fais tourner doucement, à hauteur de hanche, jamais au-dessus de la tête des autres.'],
      fig: svg(260, 170, 'Vu de dessus : l’écrou tourne en cercle autour de la main. Au moment où on lâche, il part en ligne droite, le long de la tangente.',
        ci(100, 90, 4) + ci(100, 90, 55, 'k d') + ln(100, 90, 155, 90) + ci(155, 90, 5) + arrow(155, 90, 155, 25) + tx(162, 40, 'il part tout droit') + pa('M145,40 a55,55 0 0 0 -45,-5', 'k d') + tx(100, 160, 'vu de dessus', 'middle', 'kt')),
      etapes: [
        { t: 'Avant de lâcher, parie&nbsp;: l’écrou partira-t-il tout droit, vers l’extérieur du cercle, ou en continuant à tourner&nbsp;?' },
        { t: 'Fais tourner l’écrou à plat, au-dessus du sol. Compte les tours en 10&nbsp;secondes.' },
        { t: 'Lâche la ficelle. Un camarade marque à la craie l’endroit du lâcher et l’endroit où l’écrou touche le sol.' },
      ],
      mesure: { intro: 'Ce que tu as vu, puis la longueur de ficelle et les tours.', fields: [
        { id: 'part', label: 'L’écrou est parti', type: 'select', options: [['droit', 'tout droit, dans la direction où il allait'], ['dehors', 'vers l’extérieur du cercle'], ['rond', 'en continuant à tourner']] },
        { id: 'r', label: 'Longueur de la ficelle', unit: 'm', type: 'number', min: 0.1, max: 3, step: 0.05 },
        { id: 'n', label: 'Tours en 10 secondes', unit: 'tours', type: 'number', min: 1, max: 60, step: 1 }] },
      passe: `Tant que tu tiens la ficelle, elle tire l’écrou vers ta main et le fait tourner. Quand tu lâches, plus rien ne le tire sur le côté&nbsp;: il continue tout droit, dans la direction qu’il avait à cet instant. Un satellite, c’est l’inverse&nbsp;: la gravité joue le rôle de la ficelle. Sans elle, il partirait tout droit, à ${fr(v400)}&nbsp;km/s pour l’orbite de l’ISS (calcul).`,
      planB: 'Au tableau, trace un cercle et un point dessus. Chaque élève vient tracer à la craie le chemin qu’il prédit pour l’écrou lâché à ce point. On compare avec la tangente tracée à la règle.',
      sources: [],
    },
    /* ------------------------------------------------------------------ 5 */
    {
      id: 'ficelle', defi: 'plus-haut', duree: 15, dureeTxt: '15 min', lieu: 'Dans la cour', format: 'moyen',
      titre: 'Deux ficelles, deux rythmes', question: 'Avec une ficelle plus longue, la balle fait-elle plus ou moins de tours en 10&nbsp;secondes&nbsp;?',
      materiel: ['Une balle de tennis ou une chaussette roulée', 'Deux ficelles&nbsp;: 50&nbsp;cm et 1&nbsp;m', 'Une montre ou un téléphone (chronomètre)'],
      securite: ['Fais tourner au-dessus de ta tête seulement si personne n’est à moins de 2&nbsp;m.'],
      fig: svg(280, 150, 'Deux cercles vus de dessus : petite ficelle de 50 cm, grande ficelle de 1 m.',
        ci(80, 75, 3) + ci(80, 75, 35, 'k d') + ln(80, 75, 115, 75) + ci(115, 75, 5) + cote(80, 120, 115, 120, 'L₁', 0, 14) +
        ci(200, 75, 3) + ci(200, 75, 62, 'k d') + ln(200, 75, 262, 75) + ci(262, 75, 5) + cote(200, 145, 262, 145, 'L₂', 0, -6)),
      etapes: [
        { t: 'Avec la ficelle courte, fais tourner la balle de façon régulière, en tirant toujours pareil. Un camarade compte les tours en 10&nbsp;s.' },
        { t: 'Recommence avec la ficelle longue, en essayant de tirer avec la même force.' },
        { t: 'Tape les deux longueurs et les deux comptes&nbsp;: la page compare avec les satellites.' },
      ],
      mesure: { intro: 'Tes deux essais.', fields: [
        { id: 'l1', label: 'Ficelle courte', unit: 'm', type: 'number', min: 0.1, max: 3, step: 0.05 },
        { id: 'n1', label: 'Tours en 10 s (courte)', unit: 'tours', type: 'number', min: 1, max: 60, step: 1 },
        { id: 'l2', label: 'Ficelle longue', unit: 'm', type: 'number', min: 0.1, max: 3, step: 0.05 },
        { id: 'n2', label: 'Tours en 10 s (longue)', unit: 'tours', type: 'number', min: 1, max: 60, step: 1 }] },
      passe: `Plus la ficelle est longue, plus le tour est long. Si ta main tire toujours pareil, la durée d’un tour croît comme la racine carrée de la longueur (exposant 0,5). Pour un satellite, c’est plus marqué (exposant 1,5, 3<sup>e</sup> loi de Kepler)&nbsp;: plus il est loin, moins la Terre le tire fort. Un tour dure ${fr(t500, 0)}&nbsp;min à 500&nbsp;km, un jour entier à ${fr(hGeo, 0)}&nbsp;km (calculs).`,
      planB: 'Au tableau&nbsp;: un tableau à deux colonnes «&nbsp;longueur&nbsp;» et «&nbsp;tours en 10 s&nbsp;». Deux élèves font tourner une craie attachée à un fil devant la classe, la classe compte à voix haute.',
      sources: [],
    },
    /* ------------------------------------------------------------------ 6 */
    {
      id: 'cellule', defi: 'ombre-terre', duree: 20, dureeTxt: '20 min', lieu: 'Au soleil (ou sous une lampe)', format: 'moyen',
      titre: 'La nuit du satellite en miniature', question: 'Combien de temps un satellite passe-t-il dans l’ombre de la Terre, à chaque tour&nbsp;?',
      materiel: ['Une vieille calculatrice solaire (sa cellule allume encore l’écran), ou une petite cellule solaire et une LED', 'Un ballon ou une boule (la Terre)', 'Une ficelle', 'Un chronomètre'],
      securite: ['Ne regarde pas le Soleil. On regarde l’écran de la calculatrice ou la LED.'],
      fig: svg(320, 170, 'Le Soleil à gauche envoie des rayons parallèles ; derrière le ballon, une bande d’ombre ; la cellule fait le tour du ballon et traverse l’ombre.',
        sun(30, 85) + ln(50, 55, 300, 55, 'k d') + ln(50, 115, 300, 115, 'k d') + ci(170, 85, 30) + re(170, 55, 130, 60, 'shade') + tx(250, 90, 'ombre', 'middle') +
        ci(170, 85, 52, 'k d') + re(214, 112, 10, 6) + cote(170, 150, 222, 150, 'r', 0, 14) + cote(140, 85, 200, 85, 'Ø', 0, -4)),
      etapes: [
        { t: 'Au soleil, vérifie que la calculatrice s’allume quand sa cellule est éclairée, et s’éteint quand tu la caches avec la main.' },
        { t: 'Tiens le ballon fixe. Un camarade fait faire à la calculatrice un tour complet autour du ballon, à vitesse régulière, la cellule toujours tournée vers le Soleil.' },
        { t: 'Chronomètre la durée du tour et le temps où l’écran est éteint. Mesure le diamètre du ballon et le rayon du tour.' },
      ],
      mesure: { intro: 'Tes mesures de ballon et de temps.', fields: [
        { id: 'd', label: 'Diamètre du ballon', unit: 'cm', type: 'number', min: 5, max: 100, step: 0.5 },
        { id: 'r', label: 'Rayon du tour (centre du ballon - cellule)', unit: 'cm', type: 'number', min: 5, max: 300, step: 0.5 },
        { id: 'tour', label: 'Durée d’un tour', unit: 's', type: 'number', min: 1, max: 600, step: 0.1 },
        { id: 'noir', label: 'Temps écran éteint', unit: 's', type: 'number', min: 0, max: 600, step: 0.1 }] },
      passe: `Derrière la Terre, il y a une ombre aussi large qu’elle. Un satellite bas la traverse à chaque tour&nbsp;: à 500&nbsp;km, il passe ${fr(f500 * 100, 0)}&nbsp;% de chaque tour dans l’ombre, soit ${fr(f500 * t500, 0)}&nbsp;min sur ${fr(t500, 0)}&nbsp;min (calcul). Sa batterie doit tenir pendant cette nuit, qui revient ${fr(P.revsPerDay(500), 0)} fois par jour (calcul).`,
      planB: 'Au tableau, trace la Terre, deux rayons de Soleil parallèles qui la frôlent, puis l’orbite. Les élèves colorient à la craie la part de l’orbite dans l’ombre et la mesurent au rapporteur.',
      sources: [],
    },
    /* ------------------------------------------------------------------ 7 */
    {
      id: 'fusee-eau', defi: 'fusee', duree: 60, dureeTxt: '1 h (fabrication et 3 lancers)', lieu: 'Terrain dégagé d’au moins 30 m', format: 'long',
      titre: 'La fusée à eau, avec un cahier des charges', question: 'Ta fusée peut-elle monter à 20&nbsp;m avec une charge utile (un bouchon de stylo&nbsp;: ton «&nbsp;satellite&nbsp;»)&nbsp;?',
      materiel: ['Deux bouteilles plastique de 1,5&nbsp;L (boisson gazeuse&nbsp;: elles résistent mieux)', 'Du carton pour les ailerons, du ruban adhésif', 'Un bouchon percé avec une valve de vélo, ou un lanceur', 'Une pompe à vélo avec manomètre', 'De l’eau', 'Des lunettes de protection'],
      securite: [
        `Un adulte est présent du début à la fin et c’est lui qui pompe. La NASA recommande de ne pas dépasser environ 50&nbsp;psi (${fr(E.psiToBar(50))}&nbsp;bar) et jamais 90&nbsp;psi (${fr(E.psiToBar(90))}&nbsp;bar).`,
        'Celui qui pompe porte des lunettes. Tout le monde recule de plusieurs mètres avant le compte à rebours. Ne te penche jamais au-dessus d’une fusée qui ne part pas.',
        'Ne vise personne, ni un animal, ni une maison. Jette une bouteille après 10 à 15 lancers, ou si elle est rayée ou cabossée. Ne la laisse pas chauffer au soleil.'],
      fig: svg(320, 204, 'La fusée sur son lanceur : bouteille retournée, un tiers d’eau, de l’air comprimé au-dessus ; flèche vers le bas pour l’eau éjectée, flèche vers le haut pour la poussée.',
        ground(10, 310, 170) + pa('M120,40 q20,-26 40,0 v86 h-40 z') + ln(120, 100, 160, 100, 'k') + re(121, 100, 38, 26, 'water') + tx(168, 113, 'eau (environ 1/3)') + tx(168, 70, 'air comprimé') +
        pa('M120,110 l-14,22 h14') + pa('M160,110 l14,22 h-14') + ln(140, 126, 140, 170) + arrow(140, 132, 140, 160, 'k') + arrow(100, 80, 100, 30) + tx(96, 60, 'poussée', 'end') + tx(140, 198, 'l’eau est poussée vers le bas', 'middle', 'kt')),
      etapes: [
        { t: 'Lis le cahier des charges avec ton équipe&nbsp;: monter le plus droit possible, avec la charge utile scotchée sous la coiffe, et la récupérer intacte.' },
        { t: 'Fixe trois ou quatre ailerons en bas de la bouteille, une coiffe en haut (la deuxième bouteille coupée). Vérifie qu’elle tient droite.' },
        { t: 'Remplis environ au tiers. L’adulte installe la fusée sur le lanceur et pompe, pendant que tout le monde recule.' },
        { t: 'Lance. Chronomètre le vol, du départ jusqu’au sol. La page en déduit la hauteur atteinte.',
          fig: svg(200, 110, 'Courbe de vol : montée puis descente, la hauteur maximale au milieu du temps de vol.', ground(10, 190, 95) + pa('M20,95 q80,-150 160,0', 'k d') + cote(100, 95, 100, 22, 'h', 6, 0, 'start') + cote(20, 104, 180, 104, 't', 0, -4)) },
      ],
      mesure: { intro: 'Ton temps de vol (et la pression lue, si tu l’as).', fields: [
        { id: 't', label: 'Temps de vol total', unit: 's', type: 'number', min: 0.2, max: 30, step: 0.1 },
        { id: 'p', label: 'Pression lue sur le manomètre (facultatif)', unit: 'bar', type: 'number', min: 0, max: 10, step: 0.1 }] },
      passe: 'La fusée pousse l’eau vers le bas, et l’eau pousse la fusée vers le haut&nbsp;: c’est l’action et la réaction. Elle ne prend pas appui sur l’air ni sur le sol (une vraie fusée marche encore mieux dans le vide). Attention au ballon de baudruche qui file le long d’un fil&nbsp;: beaucoup d’élèves en concluent que l’air sortant «&nbsp;pousse sur l’air de la pièce&nbsp;». C’est faux, et c’est l’idée fausse que ce défi combat.',
      planB: 'Au tableau, dessine la fusée et deux flèches de même longueur&nbsp;: «&nbsp;la fusée pousse l’eau&nbsp;» vers le bas, «&nbsp;l’eau pousse la fusée&nbsp;» vers le haut. Puis la même fusée dans le vide, sans air autour&nbsp;: les flèches restent. Question&nbsp;: «&nbsp;sur quoi s’appuie-t-elle&nbsp;?&nbsp;»',
      sources: [['Règles de sécurité des fusées à eau, NASA Glenn', 'https://www.grc.nasa.gov/WWW/K-12/rocket/BottleRocket/safety.htm'], ['Fusées et poussée : l’idée fausse « pousser sur l’air », Science Learning Hub', 'https://sciencelearn.org.nz/resources/390-rockets-and-thrust']],
    },
    /* ------------------------------------------------------------------ 8 */
    {
      id: 'radio-alu', defi: 'signal', duree: 10, dureeTxt: '10 min', lieu: 'En classe', format: 'court',
      titre: 'La radio dans le papier aluminium', question: 'Si tu enveloppes une radio dans du papier aluminium, entends-tu encore la musique&nbsp;?',
      materiel: ['Une petite radio FM à piles', 'Du papier aluminium de cuisine', 'Une boîte métallique avec couvercle (facultatif)'],
      securite: null,
      fig: svg(260, 150, 'Une radio enveloppée dans le papier aluminium ; les ondes arrivent de gauche et s’arrêtent sur la feuille.',
        [30, 46, 62].map(x => pa(`M${x},40 q8,35 0,70`, 'k')).join('') + arrow(80, 75, 110, 75, 'k') + re(120, 45, 100, 60) + re(114, 39, 112, 72, 'k d') + ci(150, 75, 12) + re(178, 62, 30, 6) + tx(170, 128, 'papier aluminium', 'middle')),
      etapes: [
        { t: 'Allume la radio sur une station que tu captes bien. Note sa fréquence (en MHz, sur le cadran).' },
        { t: 'Enveloppe la radio dans le papier aluminium, sans laisser de trou. Écoute.' },
        { t: 'Ouvre une fente de quelques centimètres, puis enroule la radio à moitié seulement. Note ce qui change.' },
      ],
      mesure: { intro: 'La fréquence de ta station et ce que tu as entendu.', fields: [
        { id: 'f', label: 'Fréquence de la station', unit: 'MHz', type: 'number', min: 87.5, max: 108, step: 0.1 },
        { id: 'son', label: 'Radio bien emballée, le son…', type: 'select', options: [['coupe', 's’arrête (grésillement)'], ['baisse', 'baisse beaucoup'], ['pareil', 'ne change pas']] }] },
      passe: 'Les ondes radio ne sont pas du son&nbsp;: ce sont des ondes électromagnétiques, comme la lumière. Une enveloppe de métal continue les arrête (c’est une cage de Faraday). C’est pour ça qu’on capte mal dans un ascenseur, et que l’antenne d’un satellite doit être dehors, jamais dans une boîte en métal.',
      planB: 'Au tableau, dessine une onde de 3&nbsp;m (le tableau entier) et une grille aux trous de 1&nbsp;cm&nbsp;: la longueur d’onde passe-t-elle par les trous&nbsp;? Puis compare avec la grille de la porte du four à micro-ondes, qui laisse passer la lumière mais pas les micro-ondes.',
      sources: [['Bande FM 87,5 à 108 MHz, Wikipédia', 'https://fr.wikipedia.org/wiki/Bande_FM'], ['Cage de Faraday, Wikipédia', 'https://fr.wikipedia.org/wiki/Cage_de_Faraday']],
    },
    /* ------------------------------------------------------------------ 9 */
    {
      id: 'lampe-binaire', defi: 'message', duree: 30, dureeTxt: '30 min', lieu: 'D’un bout à l’autre de la cour', format: 'moyen',
      titre: 'Un message binaire à la lampe torche', question: 'Combien de temps faut-il pour envoyer un mot, rien qu’avec des éclairs de lumière&nbsp;?',
      materiel: ['Une lampe torche (celle du téléphone suffit)', 'Un papier et un crayon de chaque côté', 'Un chronomètre'],
      securite: ['Ne braque jamais la lampe dans les yeux de quelqu’un de près.'],
      fig: svg(320, 142, 'Deux élèves aux deux bouts de la cour ; l’émetteur allume et éteint la lampe ; une suite de 0 et de 1 voyage entre eux.',
        ground(10, 310, 110) + person(40, 110) + person(280, 110) + ln(50, 75, 58, 72) + arrow(64, 70, 250, 70, 'k d') + tx(157, 60, '0 1 0 0 1 1 0 1', 'middle', 'data') + tx(40, 136, 'émetteur', 'middle', 'kt') + tx(280, 136, 'récepteur', 'middle', 'kt')),
      etapes: [
        { t: 'Choisis un mot court. Tape-le ci-dessous&nbsp;: la page l’écrit en binaire, 8 bits par lettre.' },
        { t: 'Mettez-vous d’accord sur un rythme&nbsp;: un battement par bit (par exemple une seconde), lampe allumée = 1, éteinte = 0.' },
        { t: 'Envoie le message, le récepteur écrit les 0 et les 1. Un troisième élève chronomètre du premier au dernier bit.' },
        { t: 'Le récepteur décode avec la table ASCII. Comptez les erreurs.' },
      ],
      mesure: { intro: 'Ton mot et le temps d’envoi.', fields: [
        { id: 'mot', label: 'Mot envoyé', type: 'text' },
        { id: 't', label: 'Durée de l’envoi', unit: 's', type: 'number', min: 1, max: 3600, step: 1 },
        { id: 'err', label: 'Bits reçus faux', unit: 'bits', type: 'number', min: 0, max: 1000, step: 1 }] },
      passe: 'Un satellite parle exactement comme ça&nbsp;: une suite de 0 et de 1, très vite, par ondes radio. Plus on va vite, plus les erreurs sont fréquentes&nbsp;: on ajoute donc des bits de contrôle. Une seule balise de GaindéSat-1A contenait 158&nbsp;octets, soit 1&nbsp;264&nbsp;bits.',
      planB: 'En classe, sans lampe&nbsp;: l’émetteur lève la main pour 1, la baisse pour 0, au rythme d’un claquement de doigts. Toute la classe écrit les bits au cahier, puis décode au tableau avec la table ASCII.',
      sources: [['Balise de 158 octets de GaindéSat-1A, observation SatNOGS 12246473', 'https://network.satnogs.org/observations/12246473/']],
    },
    /* ------------------------------------------------------------------ 10 */
    {
      id: 'feuille', defi: 'vie-1a', duree: 5, dureeTxt: '5 min', lieu: 'Partout', format: 'court',
      titre: 'La feuille et la boule', question: 'Une feuille à plat et la même feuille froissée en boule&nbsp;: laquelle touche le sol en premier&nbsp;?',
      materiel: ['Deux feuilles de papier identiques', 'Un chronomètre (facultatif)'],
      securite: null,
      fig: svg(240, 160, 'À gauche une feuille plate qui descend en se balançant, à droite une boule de papier qui tombe droit.',
        ground(10, 230, 140) + ln(40, 30, 90, 26) + pa('M65,40 q-20,25 0,50 q20,25 0,40', 'k d') + ci(170, 30, 10) + arrow(170, 44, 170, 128, 'k') + cote(214, 30, 214, 140, 'h', 4, 0, 'start')),
      etapes: [
        { t: 'Froisse une des deux feuilles en boule bien serrée. Elles ont la même masse.' },
        { t: 'Tiens-les à la même hauteur, lâche-les en même temps. Regarde laquelle arrive la première.' },
        { t: 'Si tu peux, chronomètre chaque chute depuis la même hauteur.' },
      ],
      mesure: { intro: 'La hauteur et ce que tu as observé.', fields: [
        { id: 'h', label: 'Hauteur de lâcher', unit: 'm', type: 'number', min: 0.3, max: 10, step: 0.05 },
        { id: 'premier', label: 'Arrivée la première', type: 'select', options: [['boule', 'la boule'], ['feuille', 'la feuille'], ['ensemble', 'ensemble']] },
        { id: 'tb', label: 'Temps de la boule (facultatif)', unit: 's', type: 'number', min: 0, max: 20, step: 0.01 },
        { id: 'tf', label: 'Temps de la feuille (facultatif)', unit: 's', type: 'number', min: 0, max: 20, step: 0.01 }] },
      passe: 'Les deux ont la même masse et sont attirées pareil. C’est l’air qui freine la feuille à plat, bien plus que la boule. Là-haut, l’air est extrêmement rare, mais un satellite va si vite qu’il finit par le sentir&nbsp;: il perd de l’altitude, petit à petit, puis rentre dans l’atmosphère. C’est ce qui est arrivé à GaindéSat-1A, rentré dans l’atmosphère en janvier 2026.',
      planB: 'Devant la classe, l’enseignant lâche une feuille et une boule de la même feuille, puis un livre avec une feuille posée dessus (elle ne s’envole plus&nbsp;: le livre lui coupe l’air). Vote à main levée avant chaque lâcher.',
      sources: [['Rentrée de GaindéSat-1A et annonce de 1B, Space in Africa', 'https://spaceinafrica.com/2026/02/02/senegal-to-expand-space-capabilities-with-gaindesat-1b-launch-in-2026/']],
    },
    /* ------------------------------------------------------------------ 11 */
    {
      id: 'ficelles', defi: 'gps', duree: 40, dureeTxt: '40 min', lieu: 'Dans la cour, sur 10 m environ', format: 'long',
      titre: 'Le GPS avec trois ficelles', question: 'Trois piquets, trois distances&nbsp;: peux-tu retrouver où se cache un objet sans le chercher&nbsp;?',
      materiel: ['Trois piquets ou trois bouteilles remplies de sable', 'Trois ficelles de 12&nbsp;m (ou une seule et un mètre ruban)', 'De la craie', 'Un petit objet à cacher (une capsule)'],
      securite: ['Les piquets pointus se plantent par un adulte. Marque-les bien&nbsp;: on trébuche sur les ficelles tendues.'],
      fig: svg(300, 200, 'Trois piquets A, B, C ; trois arcs de cercle de rayons dA, dB, dC se croisent en un point : l’objet caché.',
        ci(40, 170, 4) + tx(30, 188, 'A') + ci(240, 170, 4) + tx(246, 188, 'B') + ci(40, 30, 4) + tx(28, 26, 'C') +
        cote(40, 194, 240, 194, 'L', 0, -4) + cote(16, 170, 16, 30, 'L', -4, 0, 'end') +
        arc(40, 170, 84.85, -90, 0) + arc(240, 170, 152.3, -180, -120) + arc(40, 30, 100, 20, 85) +
        ci(100, 110, 5, 'target') + ln(40, 170, 100, 110) + ln(240, 170, 100, 110) + ln(40, 30, 100, 110) + tx(110, 104, 'objet')),
      etapes: [
        { t: 'Plante A. Plante B à <b>L</b> mètres de A (10&nbsp;m par exemple). Plante C à L mètres de A, en faisant un angle droit en A&nbsp;: la corde 3-4-5 (3&nbsp;m, 4&nbsp;m, 5&nbsp;m) te donne l’angle droit.',
          fig: svg(200, 120, 'La corde 3-4-5 forme un triangle rectangle.', pa('M30,100 h120 v-90 z') + tx(90, 114, '4 m', 'middle') + tx(158, 60, '3 m') + tx(80, 48, '5 m', 'end') + re(140, 90, 10, 10, 'k')) },
        { t: 'Pendant que tu as les yeux fermés, un camarade cache la capsule quelque part entre les piquets. Il mesure la distance de chaque piquet à la capsule et te la donne.' },
        { t: 'Tape L et les trois distances&nbsp;: la page calcule la position. Va la chercher&nbsp;!' },
        { t: 'Mesure ensuite la vraie position (distance le long de AB, puis le long de AC) et tape-la pour voir ton erreur.' },
      ],
      mesure: { intro: 'La taille du terrain et les trois distances.', fields: [
        { id: 'L', label: 'Distance AB = AC (L)', unit: 'm', type: 'number', min: 1, max: 100, step: 0.1 },
        { id: 'da', label: 'Distance A - objet', unit: 'm', type: 'number', min: 0, max: 200, step: 0.05 },
        { id: 'db', label: 'Distance B - objet', unit: 'm', type: 'number', min: 0, max: 200, step: 0.05 },
        { id: 'dc', label: 'Distance C - objet', unit: 'm', type: 'number', min: 0, max: 200, step: 0.05 },
        { id: 'x', label: 'Vraie position le long de AB (facultatif)', unit: 'm', type: 'number', min: -100, max: 200, step: 0.05 },
        { id: 'y', label: 'Vraie position le long de AC (facultatif)', unit: 'm', type: 'number', min: -100, max: 200, step: 0.05 }] },
      passe: 'Une seule distance te place sur un cercle, deux distances sur deux points possibles, trois sur un seul point. Ton téléphone fait pareil avec les satellites GPS&nbsp;: il mesure le temps que met leur signal pour arriver, en déduit les distances, puis sa position. Il n’envoie rien aux satellites&nbsp;: il écoute seulement.',
      planB: 'Au tableau, place trois points A, B, C et un compas de tableau (ou une ficelle et une craie). Trois élèves tracent chacun un cercle avec la distance donnée par l’enseignant. La classe lit le point commun.',
      sources: [['Le système GPS, gps.gov', 'https://www.gps.gov/systems/gps/space/']],
    },
    /* ------------------------------------------------------------------ 12 */
    {
      id: 'parabole', defi: 'geo', duree: 30, dureeTxt: '30 min', lieu: 'Devant une parabole du quartier, avec l’accord du propriétaire', format: 'moyen',
      titre: 'L’angle de la parabole du quartier', question: 'Vers quel point du ciel vise la parabole de ton quartier, et peux-tu retrouver ce point par le calcul&nbsp;?',
      materiel: ['Un rapporteur', 'Un fil à plomb (une ficelle et un écrou)', 'Une boussole (ou l’appli boussole d’un téléphone)', 'Une parabole de télévision, à hauteur d’homme'],
      securite: ['Ne monte jamais sur un toit ou un mur. Choisis une parabole accessible depuis le sol.', 'Demande la permission au propriétaire et ne touche pas au réglage&nbsp;: un millimètre de trop et la télé ne marche plus.'],
      fig: svg(300, 190, 'Profil d’une parabole : un fil à plomb pend du bord haut de l’assiette, le rapporteur mesure l’angle entre le fil et le bord de l’assiette ; la direction visée monte vers le ciel.',
        ground(10, 290, 175) + ln(100, 175, 100, 132) + pa('M70,50 Q66,124 110,150') + ln(70, 50, 110, 150, 'k d') + ln(70, 50, 70, 150, 'k') + pa('M67,150 h6 l-3,7 z') + pa('M70,80 A30,30 0 0 0 81.1,77.9', 'k') +
        tx(64, 96, 'angle', 'end', 'kt') + ln(84, 128, 150, 80) + re(148, 72, 12, 9) + arrow(90, 100, 240, 40, 'k d') + tx(246, 34, 'satellite', 'middle') + tx(76, 40, 'fil à plomb')),
      etapes: [
        { t: 'Laisse pendre le fil à plomb depuis le bord haut de l’assiette. Mesure au rapporteur l’angle entre le fil (vertical) et le plan du bord de l’assiette.' },
        { t: 'Avec la boussole, note la direction vers laquelle elle regarde (sud, sud-est&nbsp;…), loin des objets en métal.' },
        { t: 'Tape ta ville et ton angle&nbsp;: la page cherche les satellites géostationnaires vus sous cet angle depuis chez toi.' },
      ],
      mesure: { intro: 'Ta ville, l’angle mesuré et la direction.', fields: [
        { id: 'ville', label: 'Ta ville', type: 'ville' },
        { id: 'el', label: 'Angle mesuré (fil - bord de l’assiette)', unit: '°', type: 'number', min: 0, max: 90, step: 0.5 },
        { id: 'az', label: 'Direction à la boussole (facultatif, 180 = plein sud)', unit: '°', type: 'number', min: 0, max: 360, step: 1 },
        { id: 'sat', label: 'Longitude du satellite si l’installateur te l’a dite (facultatif, ouest = négatif)', unit: '°', type: 'number', min: -180, max: 180, step: 0.1 }] },
      passe: `Les satellites de télévision sont alignés au-dessus de l’équateur, à ${fr(hGeo, 0)}&nbsp;km&nbsp;: ils font un tour en un jour, en même temps que la Terre, et restent donc au même point de notre ciel. Depuis le Sénégal, ils sont tous vers le sud. Attention&nbsp;: beaucoup de paraboles sont décalées («&nbsp;offset&nbsp;»), la tête n’est pas au centre. L’assiette paraît alors plus verticale que la direction visée&nbsp;; l’écart entre ta mesure et le calcul, c’est l’angle de décalage de ce modèle.`,
      planB: 'Au tableau, dessine la Terre, l’équateur et un satellite très haut au-dessus. Place Dakar à 14,7°&nbsp;N et trace la ligne de visée&nbsp;: elle part vers le sud. Mesure l’angle avec l’horizon au rapporteur de tableau.',
      sources: [['Orbite géostationnaire, Wikipédia', 'https://en.wikipedia.org/wiki/Geostationary_orbit'], SRC_VILLES],
    },
  ];

  // display order = composition of the board in etabli.html (long 7 + medium 5 columns, then four short ones on a row)
  const ORDER = ['ballon', 'ficelle', 'bouteille', 'ecrou', 'feuille', 'radio-alu', 'cellule', 'gnomon', 'fusee-eau', 'lampe-binaire', 'parabole', 'ficelles'];
  L.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));

  root.GL_ETABLI = { list: L, byId: Object.fromEntries(L.map(x => [x.id, x])), villes: VILLES, KEY: 'senspacelab.etabli' };
  if (typeof module === 'object' && module.exports) module.exports = root.GL_ETABLI;
})(typeof window !== 'undefined' ? window : globalThis);
