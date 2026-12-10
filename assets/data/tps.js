/* SenSpaceLab — the guided practicals (TP guidés): six TP, three levels each, run inside the existing simulations.
 * UMD: window.GL_TPS in the browser, module.exports in Node (tests/unit/tp.test.js runs every expectation on the engines).
 *
 * Nothing here is a number typed by hand: every expected value is computed by the engines of the site, passed as E:
 *   E = { P: GLPhysics, K: GLKepler, Sky: GLSky, En: GLEnergie }   (a TP only uses the engines its simulation loads)
 * A TP:
 *   { id, sim (file in sims/), titre, resume, theme, cours, fiche, key (dedupe column), derive(E, raw) -> row,
 *     columns: { <key>: { label, unit, dec } }, variants: { college | lycee | terminale: VARIANT } }
 * VARIANT: { duree (min), programme, objectif, cols: [keys], graph: { x, y, fit, xLabel, yLabel, filter?, xRange?, yRange? },
 *   sample: [raw…] (the teacher's reference measurements, also used for the answer key), steps: [STEP…],
 *   deroule: [[min, titre, texte]…], erreurs: [texte…] }
 * STEP: { id, kind: 'intro' | 'measure' | 'question' | 'conclusion', titre, texte, faire?, action?: { target, label },
 *   observe?, measure?: { need, filter(row, rows)?, done(rows)?, hint }, question?: { type: 'number' | 'choice', prompt,
 *   unit?, expect(E, rows, ctx) -> { value, tol | rel }, dec?, options?, answer?, hint?, explain, corrige? } }
 * Texts may be functions (E, ctx) -> string; GL_TPS.text() resolves them and applies French spacing. {root} = path to the root.
 * Real figures carry their source (sources.html#s-…): GaindéSat-1A from its first TLE (s-celestrak), the 401,8 MHz downlink
 * frequency (s-sunuground, hypotheses §19), WGS-84 constants (s-wgs84), the solar declination model (s-noaa-solcalc).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GL_TPS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const NBSP = ' ';
  const NF = {};
  const fmt = (x, d = 0) => (x == null || !isFinite(x)) ? '—' : (NF[d] || (NF[d] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }))).format(x).replace(/ /g, NBSP).replace(/-/g, '−');
  /** French spacing: non-breaking space before : ; ? ! » and after «. */
  const fr = s => String(s).replace(/ ([:;?!»])/g, NBSP + '$1').replace(/« /g, '«' + NBSP).replace(/(\d) (km|min|h|s|W|Wh|dB|cm|m|µs|°|%|jours)\b/g, '$1' + NBSP + '$2');
  const src = (id, label) => `<a class="src" href="{root}sources.html#${id}">${label}</a>`;
  const R2D = 180 / Math.PI;

  /* ================================================================== 1. Kepler : la période d'un satellite */
  const periode = {
    id: 'periode', sim: 'kepler', titre: 'La période d’un satellite', theme: 'orbites',
    resume: 'Règle l’altitude d’un satellite, note la durée d’un tour et trace la courbe. Jusqu’à la troisième loi de Kepler.',
    cours: 'cours.html#kepler', fiche: 'enseignants.html#fiche-kepler', key: 'h',
    derive(E, raw) {
      const o = E.K.orbit(raw.h);
      return { h: raw.h, r: o.r, T: o.T / 60, n: o.revsPerDay, v: o.v, r3: o.r ** 3 / 1e12, T2: o.T * o.T / 1e8 };
    },
    columns: {
      h: { label: 'Altitude h', unit: 'km', dec: 0 }, r: { label: 'Rayon r = R + h', unit: 'km', dec: 0 },
      T: { label: 'Période T', unit: 'min', dec: 1 }, n: { label: 'Tours par jour', unit: '', dec: 2 },
      v: { label: 'Vitesse', unit: 'km/s', dec: 2 },
      r3: { label: 'r³', unit: '10¹² km³', dec: 2 }, T2: { label: 'T²', unit: '10⁸ s²', dec: 2 },
    },
    variants: {
      college: {
        duree: 30, programme: 'Collège : mouvement, vitesse, durée', objectif: 'Découvrir que plus un satellite est haut, plus il met de temps à faire le tour de la Terre.',
        cols: ['h', 'T', 'n'], graph: { x: 'h', y: 'T', fit: null, xLabel: 'altitude (km)', yLabel: 'période (min)' },
        sample: [{ h: 400 }, { h: 567 }, { h: 2000 }, { h: 8000 }, { h: 20000 }, { h: 35786 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas placer un satellite à différentes altitudes, noter la durée d’un tour de la Terre, puis tracer la courbe de tes mesures.', faire: ['Régler l’altitude avec le curseur.', 'Noter chaque mesure avec le bouton « Noter la mesure ».', 'Répondre aux questions, puis vérifier.'] },
          { id: 'm1', kind: 'measure', titre: 'Une orbite basse', texte: 'Règle le satellite A entre 300 et 800 km d’altitude, là où volait GaindéSat-1A. Puis note la mesure.', action: { target: '#ha', label: 'Altitude du satellite A' }, observe: 'Regarde la durée d’un tour dans le Résultat : environ une heure et demie.', measure: { need: 1, filter: r => r.h >= 300 && r.h <= 800, hint: 'Il faut une mesure entre 300 et 800 km.' } },
          { id: 'm2', kind: 'measure', titre: 'De plus en plus haut', texte: 'Note quatre autres altitudes de plus en plus grandes, jusqu’à 20 000 km au moins.', action: { target: '#ha', label: 'Altitude du satellite A' }, observe: 'Sur la scène, le satellite avance de plus en plus lentement.', measure: { need: 5, done: rows => ({ ok: Math.max(...rows.map(r => r.h)) >= 20000, msg: 'Il manque une mesure au-dessus de 20 000 km.' }), hint: 'Cinq mesures en tout, dont une au-dessus de 20 000 km.' } },
          { id: 'q1', kind: 'question', titre: 'Observe ta courbe', question: { type: 'choice', prompt: 'Quand l’altitude augmente, la durée d’un tour…', options: ['diminue', 'reste la même', 'augmente'], answer: 2, explain: 'Plus haut, la Terre attire moins fort le satellite : il lui suffit d’aller moins vite pour rester en orbite. Et le tour à faire est plus long. Les deux effets s’ajoutent.' } },
          { id: 'q2', kind: 'question', titre: 'Comme GaindéSat-1A', texte: () => `GaindéSat-1A faisait environ 15 tours de la Terre par jour (premier TLE, ${src('s-celestrak', 'CelesTrak')}).`, action: { target: '#ha', label: 'Altitude du satellite A' }, question: { type: 'number', prompt: 'Règle A pour qu’il fasse 15 tours par jour. À quelle altitude est-il ?', unit: 'km', dec: 0, expect: E => ({ value: E.K.altitudeForRevsPerDay(15), tol: 40 }), hint: 'Lis « Tours par jour » dans le Résultat et ajuste le curseur.', explain: E => `À ${fmt(E.K.altitudeForRevsPerDay(15), 0)} km, un tour dure ${fmt(86400 / 15 / 60, 0)} minutes : 24 heures divisées par 15.` } },
          { id: 'q3', kind: 'question', titre: 'Le satellite immobile', texte: 'Un satellite géostationnaire fait un tour pendant que la Terre fait un tour sur elle-même : 23 h 56 min. Vu du sol, il semble immobile.', action: { target: '#ha', label: 'Altitude du satellite A' }, question: { type: 'number', prompt: 'Trouve son altitude avec le curseur.', unit: 'km', dec: 0, expect: E => ({ value: E.P.geoAltitude(), rel: 0.01 }), hint: 'Le Résultat écrit « Géostationnaire » quand tu y es.', explain: E => `Le satellite géostationnaire est à ${fmt(E.P.geoAltitude(), 0)} km, au-dessus de l’équateur. C’est là que sont les satellites de télévision et de météo.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: E => `Plus un satellite est haut, plus sa période est longue. Près du sol, un tour dure environ une heure et demie. À ${fmt(E.P.geoAltitude(), 0)} km, il dure 23 h 56 min, comme la rotation de la Terre.` },
        ],
        deroule: [[5, 'Question', 'Demandez : « Un satellite plus haut tourne-t-il plus vite ou plus lentement ? » Notez les avis.'], [15, 'Mesures', 'Les élèves suivent les étapes 2 et 3, notent au moins cinq altitudes et regardent la courbe se dessiner.'], [10, 'Bilan', 'Corrigez les trois questions. Faites lire la phrase à retenir.']],
        erreurs: ['Croire qu’un satellite plus haut tourne plus vite, parce qu’il « va plus loin ».', 'Confondre période (durée d’un tour) et vitesse.', 'Prendre 24 h au lieu de 23 h 56 min pour la rotation de la Terre.'],
      },
      lycee: {
        duree: 40, programme: '2nde-1re : mouvement circulaire, proportionnalité', objectif: 'Montrer que la période n’est pas proportionnelle au rayon de l’orbite, et mesurer de combien elle grandit.',
        cols: ['h', 'r', 'T', 'v'], graph: { x: 'r', y: 'T', fit: null, xLabel: 'rayon r (km)', yLabel: 'période T (min)' },
        sample: [{ h: 500 }, { h: 2000 }, { h: 7378.137 }, { h: 15000 }, { h: 25000 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas mesurer la période T d’un satellite pour plusieurs rayons r, puis tester une idée : « deux fois plus loin, deux fois plus long ».', faire: ['Noter cinq mesures, dont une orbite basse.', 'Doubler le rayon et comparer les périodes.', 'Lire la forme de la courbe T = f(r).'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq orbites', texte: 'Note une orbite basse (moins de 1 000 km), puis quatre altitudes plus grandes, jusqu’à 20 000 km au moins.', action: { target: '#ha', label: 'Altitude du satellite A' }, observe: 'Le rayon r compte depuis le centre de la Terre : r = 6 378 km + h.', measure: { need: 5, done: rows => ({ ok: rows.some(r => r.h < 1000) && rows.some(r => r.h >= 20000), msg: 'Il faut une mesure sous 1 000 km et une au-dessus de 20 000 km.' }), hint: 'Cinq mesures, de moins de 1 000 km à plus de 20 000 km.' } },
          { id: 'q1', kind: 'question', titre: 'Le rayon, pas l’altitude', question: { type: 'number', prompt: 'Calcule le rayon r de l’orbite d’un satellite à 500 km d’altitude.', unit: 'km', dec: 0, expect: E => ({ value: E.P.C.R_EARTH + 500, tol: 10 }), hint: 'Le rayon de la Terre vaut 6 378 km.', explain: () => `r = R + h = 6 378 + 500 = 6 878 km. Le rayon de la Terre (6 378 km, ${src('s-wgs84', 'WGS-84')}) est bien plus grand que l’altitude : c’est l’erreur la plus fréquente.` } },
          { id: 'm2', kind: 'measure', titre: 'Double le rayon', texte: 'Règle A sur 500 km et note. Puis règle A pour que le rayon soit deux fois plus grand (r = 13 756 km, soit h ≈ 7 378 km) et note.', action: { target: '#ha', label: 'Altitude du satellite A' }, measure: { need: 2, filter: (r, rows) => Math.abs(r.h - 500) <= 30 || Math.abs(r.r - 2 * (6378.137 + 500)) <= 0.03 * 2 * (6378.137 + 500), done: rows => ({ ok: rows.some(r => Math.abs(r.h - 500) <= 30) && rows.some(r => Math.abs(r.r / (2 * 6878.137) - 1) <= 0.03), msg: 'Il faut une mesure vers 500 km et une vers 7 378 km.' }), hint: 'Une mesure vers 500 km (à 30 km près) et une vers 7 378 km (à 3 % près).' } },
          { id: 'q2', kind: 'question', titre: 'Deux fois plus loin…', question: { type: 'number', prompt: 'Le rayon a doublé. Par combien la période a-t-elle été multipliée ? Divise la grande période par la petite.', unit: '', dec: 2, expect: () => ({ value: Math.pow(2, 1.5), tol: 0.12 }), hint: 'Prends les deux périodes de ton tableau.', explain: 'On trouve 2,83, pas 2. La période grandit plus vite que le rayon : 2,83 = 2 × √2. C’est la troisième loi de Kepler, vue en Terminale : T² est proportionnel à r³.' } },
          { id: 'q3', kind: 'question', titre: 'La forme de la courbe', question: { type: 'choice', prompt: 'Les points de T en fonction de r…', options: ['sont sur une droite qui passe par l’origine', 'montent de plus en plus vite : la courbe se relève', 'montent de moins en moins vite : la courbe s’aplatit'], answer: 1, explain: 'T n’est pas proportionnelle à r : si elle l’était, les points seraient alignés avec l’origine. La courbe se relève, car T varie comme r à la puissance 3/2.' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Le rayon d’une orbite se mesure depuis le centre de la Terre. Quand le rayon double, la période est multipliée par 2,83 : la période n’est pas proportionnelle au rayon.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « Deux fois plus loin, deux fois plus de temps ? » Faites voter.'], [25, 'Mesures', 'Les élèves notent cinq orbites, puis l’orbite de rayon double. Vérifiez le calcul de r.'], [10, 'Bilan', 'Comparez les rapports trouvés au tableau : ils sont proches de 2,83. Annoncez la troisième loi de Kepler.']],
        erreurs: ['Utiliser l’altitude h à la place du rayon r = R + h.', 'Diviser la petite période par la grande et trouver 0,35.', 'Conclure à la proportionnalité parce que la courbe monte.'],
      },
      terminale: {
        duree: 50, programme: 'Tle S : P4, troisième loi de Kepler, courbe T² = f(r³), orbite géostationnaire', objectif: 'Vérifier que T²/r³ est constant, en déduire G·M de la Terre puis l’altitude du satellite géostationnaire.',
        cols: ['h', 'r', 'T', 'r3', 'T2'], graph: { x: 'r3', y: 'T2', fit: 'origin', xLabel: 'r³ (10¹² km³)', yLabel: 'T² (10⁸ s²)' },
        sample: [{ h: 500 }, { h: 5000 }, { h: 12000 }, { h: 20000 }, { h: 30000 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas vérifier la troisième loi de Kepler avec tes propres mesures : tracer T² en fonction de r³, lire la pente, puis en tirer G·M et l’orbite géostationnaire.', faire: ['Noter cinq orbites, de 500 à 30 000 km.', 'Lire la pente de la droite T² = k·r³.', 'Calculer G·M = 4π²/k, puis le rayon géostationnaire.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq orbites', texte: 'Note cinq altitudes bien réparties, d’environ 500 km à 30 000 km. Le tableau calcule r³ et T² pour toi.', action: { target: '#ha', label: 'Altitude du satellite A' }, observe: 'Regarde le graphique : les points s’alignent.', measure: { need: 5, done: rows => ({ ok: Math.min(...rows.map(r => r.h)) <= 1000 && Math.max(...rows.map(r => r.h)) >= 20000, msg: 'Étale tes mesures : une sous 1 000 km, une au-dessus de 20 000 km.' }), hint: 'Cinq orbites, de moins de 1 000 km à plus de 20 000 km.' } },
          { id: 'q1', kind: 'question', titre: 'La forme de la courbe', question: { type: 'choice', prompt: 'Les points de T² en fonction de r³ forment…', options: ['une droite qui passe par l’origine', 'une droite qui ne passe pas par l’origine', 'une courbe qui se relève'], answer: 0, explain: 'T² est proportionnel à r³ : c’est la troisième loi de Kepler. Le coefficient k = T²/r³ est le même pour tous les satellites de la Terre.' } },
          { id: 'q2', kind: 'question', titre: 'Lis la pente', texte: 'Sous le graphique, la pente est donnée en 10⁸ s² par 10¹² km³. Convertis-la en s²/km³ : multiplie par 10⁸ et divise par 10¹².', question: { type: 'number', prompt: 'Pente k = T²/r³ en s²/km³ (écris par exemple 9,9e-5).', unit: 's²/km³', dec: 7, expect: E => ({ value: E.K.keplerConstant(), rel: 0.02 }), hint: 'Pente affichée × 10⁻⁴.', explain: E => `k = 4π²/(G·M) = ${fmt(E.K.keplerConstant() * 1e5, 2)} × 10⁻⁵ s²/km³. La pente lue vaut environ ${fmt(E.K.keplerConstant() * 1e4, 3)} dans les unités du graphique.`, corrige: E => `${fmt(E.K.keplerConstant() * 1e5, 2)} × 10⁻⁵ s²/km³ (à 2 % près)` } },
          { id: 'q3', kind: 'question', titre: 'La masse de la Terre, en G·M', question: { type: 'number', prompt: 'Déduis G·M = 4π²/k, en km³/s².', unit: 'km³/s²', dec: 0, expect: E => ({ value: E.P.C.MU_EARTH, rel: 0.02 }), hint: '4π² vaut environ 39,48.', explain: () => `G·M = 4π²/k ≈ 398 600 km³/s², la valeur du système ${src('s-wgs84', 'WGS-84')}. En m³/s², c’est 3,986 × 10¹⁴.` } },
          { id: 'q4', kind: 'question', titre: 'L’orbite géostationnaire', texte: 'Un satellite géostationnaire a pour période le jour sidéral : T = 86 164 s.', question: { type: 'number', prompt: 'Calcule son altitude h = (G·M·T²/4π²)^(1/3) − 6 378 km.', unit: 'km', dec: 0, expect: E => ({ value: E.P.geoAltitude(), rel: 0.01 }), hint: 'Calcule d’abord r³ = G·M·T²/4π², puis sa racine cubique.', explain: E => `r = ${fmt(E.P.geoAltitude() + E.P.C.R_EARTH, 0)} km, donc h = ${fmt(E.P.geoAltitude(), 0)} km. Vérifie : règle A à cette altitude, le Résultat écrit « Géostationnaire ».` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: E => `T²/r³ = 4π²/(G·M) est le même pour tous les satellites de la Terre. Avec une seule mesure de T et de r, on connaît G·M ; avec G·M, on calcule toute orbite. Pour T = 86 164 s : h = ${fmt(E.P.geoAltitude(), 0)} km.` },
        ],
        deroule: [[5, 'Question', 'Rappelez v = √(G·M/r) et T = 2πr/v. Demandez la forme attendue de T² = f(r³).'], [25, 'Mesures et pente', 'Les élèves notent cinq orbites et lisent la pente. Vérifiez la conversion d’unités au tableau.'], [20, 'Exploitation', 'G·M, puis l’altitude géostationnaire, vérifiée dans la simulation.']],
        erreurs: ['Utiliser h au lieu de r = R + h.', 'Prendre 86 400 s (24 h) au lieu du jour sidéral 86 164 s : l’altitude trouvée est trop haute d’environ 80 km.', 'Oublier de convertir les unités du graphique (10⁸ s², 10¹² km³).'],
      },
    },
  };

  /* ================================================================== 2. Canon de Newton : la vitesse de satellisation */
  const H0 = 300; // km, height of the cannon's mountain in the simulation
  let thresholdMemo = null;
  const orbitThreshold = E => { if (thresholdMemo != null) return thresholdMemo; let lo = 6, hi = 8; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (E.P.newtonCannon(m, H0, { dt: 2, sampleEvery: 5, maxT: 4 * 3600 }).outcome === 'crash') lo = m; else hi = m; } return (thresholdMemo = hi); };
  const ISSUE = { crash: 'retombe', orbit: 'orbite', escape: 'libéré' };
  const satellisation = {
    id: 'satellisation', sim: 'canon-newton', titre: 'La vitesse de satellisation', theme: 'orbites',
    resume: 'Tire un boulet de plus en plus vite depuis une montagne de 300 km : mesure sa portée, puis la vitesse qui le met en orbite.',
    cours: 'cours.html#gravitation', fiche: 'enseignants.html#fiche-canon', key: 'v',
    derive(E, raw) { return { v: raw.v, issue: ISSUE[raw.outcome] || raw.outcome, outcome: raw.outcome, portee: raw.outcome === 'crash' ? raw.rangeKm : null }; },
    columns: { v: { label: 'Vitesse v', unit: 'km/s', dec: 2 }, issue: { label: 'Résultat', unit: '', text: true }, portee: { label: 'Portée', unit: 'km', dec: 0 } },
    variants: {
      college: {
        duree: 30, programme: 'Collège : la gravitation, la vitesse', objectif: 'Comprendre pourquoi un satellite ne retombe pas, et trouver la vitesse qu’il lui faut.',
        cols: ['v', 'issue', 'portee'], graph: { x: 'v', y: 'portee', fit: null, filter: r => r.portee != null, xLabel: 'vitesse (km/s)', yLabel: 'portée (km)' },
        sample: [{ v: 3 }, { v: 5 }, { v: 6 }, { v: 7 }, { v: 7.5 }, { v: 7.7 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Un canon posé sur une montagne de 300 km tire un boulet à l’horizontale. Tu vas augmenter la vitesse du tir et noter où le boulet retombe, jusqu’à ce qu’il ne retombe plus.', faire: ['Régler la vitesse, puis tirer.', 'Noter chaque tir.', 'Trouver la vitesse qui fait faire le tour de la Terre.'] },
          { id: 'm1', kind: 'measure', titre: 'Trois tirs lents', texte: 'Tire à trois vitesses différentes entre 2 et 6 km/s. Après chaque tir, note la mesure.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, observe: 'Plus le boulet va vite, plus il retombe loin du Sénégal.', measure: { need: 3, filter: r => r.outcome === 'crash' && r.v <= 6.05, hint: 'Trois tirs qui retombent, à 6 km/s au plus.' } },
          { id: 'm2', kind: 'measure', titre: 'Le tour de la Terre', texte: 'Augmente la vitesse petit à petit. Note le dernier tir qui retombe et le premier qui fait le tour complet.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, observe: 'Au-delà d’une certaine vitesse, le sol se dérobe sous le boulet : il ne touche plus jamais la Terre.', measure: { need: 2, filter: r => (r.outcome === 'crash' && r.v >= 7) || r.outcome === 'orbit', done: rows => ({ ok: rows.some(r => r.outcome === 'orbit') && rows.some(r => r.outcome === 'crash'), msg: 'Il faut un tir qui retombe (7 km/s ou plus) et un tir en orbite.' }), hint: 'Un tir qui retombe à 7 km/s ou plus, et un tir en orbite.' } },
          { id: 'q1', kind: 'question', titre: 'La vitesse limite', question: { type: 'number', prompt: 'Quelle est la plus petite vitesse qui fait faire le tour de la Terre ?', unit: 'km/s', dec: 2, expect: E => ({ value: orbitThreshold(E), tol: 0.15 }), hint: 'Resserre l’écart entre ton dernier tir qui retombe et ton premier tir en orbite.', explain: E => `Depuis 300 km, le boulet fait le tour dès ${fmt(orbitThreshold(E), 2)} km/s environ, soit plus de ${fmt(Math.floor(orbitThreshold(E) * 3600 / 1000) * 1000, 0)} km/h.` } },
          { id: 'q2', kind: 'question', titre: 'Pourquoi il ne retombe pas', question: { type: 'choice', prompt: 'Le boulet en orbite ne retombe pas parce que…', options: ['là-haut, il n’y a plus de gravité', 'il tombe sans arrêt, mais le sol s’éloigne sous lui aussi vite qu’il tombe', 'le canon continue de le pousser'], answer: 1, explain: E => `À 300 km, la pesanteur vaut encore ${fmt(E.P.gravityAt(H0) / E.P.C.G0 * 100, 0)} % de sa valeur au sol. Le boulet tombe tout le temps, mais la Terre est ronde : sa surface se courbe sous lui.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: E => `Un satellite est un objet qui tombe sans jamais toucher le sol. Depuis 300 km, il faut environ ${fmt(orbitThreshold(E), 1)} km/s pour être en orbite.` },
        ],
        deroule: [[5, 'Question', 'Demandez : « Si on tire de plus en plus vite, que se passe-t-il ? » Trois propositions au tableau.'], [15, 'Tirs', 'Les élèves suivent les étapes, notent leurs tirs et encadrent la vitesse limite.'], [10, 'Bilan', 'Comparez les encadrements de la classe. Lisez la phrase à retenir.']],
        erreurs: ['« Dans l’espace, il n’y a pas de gravité. »', 'Croire qu’un moteur est nécessaire pour rester en orbite.', 'Noter la portée d’un tir en orbite, qui n’a pas de sens.'],
      },
      lycee: {
        duree: 35, programme: '2nde-1re : relativité du mouvement, gravitation universelle', objectif: 'Tracer la portée en fonction de la vitesse, encadrer la vitesse de satellisation puis la vitesse de libération.',
        cols: ['v', 'issue', 'portee'], graph: { x: 'v', y: 'portee', fit: null, filter: r => r.portee != null, xLabel: 'vitesse (km/s)', yLabel: 'portée (km)' },
        sample: [{ v: 2 }, { v: 3 }, { v: 4 }, { v: 5 }, { v: 6 }, { v: 7 }, { v: 7.5 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas tracer la portée du boulet en fonction de sa vitesse, puis trouver deux vitesses remarquables : celle qui met en orbite et celle qui libère de la Terre.', faire: ['Cinq tirs qui retombent, de 2 à 7,5 km/s.', 'Encadrer la vitesse de satellisation.', 'Encadrer la vitesse de libération.'] },
          { id: 'm1', kind: 'measure', titre: 'La portée', texte: 'Fais cinq tirs entre 2 et 7,5 km/s, bien répartis. Note chacun.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, measure: { need: 5, filter: r => r.outcome === 'crash', hint: 'Cinq tirs qui retombent.' } },
          { id: 'q1', kind: 'question', titre: 'La forme de la courbe', question: { type: 'choice', prompt: 'La portée en fonction de la vitesse…', options: ['est proportionnelle à la vitesse', 'grandit de plus en plus vite', 'grandit de moins en moins vite'], answer: 1, explain: E => `De 2 à 4 km/s, la portée passe de ${fmt(E.P.newtonCannon(2, H0, { dt: 2, sampleEvery: 5, maxT: 4 * 3600 }).rangeKm, 0)} à ${fmt(E.P.newtonCannon(4, H0, { dt: 2, sampleEvery: 5, maxT: 4 * 3600 }).rangeKm, 0)} km ; à 7,5 km/s, elle dépasse ${fmt(Math.floor(E.P.newtonCannon(7.5, H0, { dt: 2, sampleEvery: 5, maxT: 4 * 3600 }).rangeKm / 1000) * 1000, 0)} km. Elle devient infinie quand le boulet fait le tour.` } },
          { id: 'm2', kind: 'measure', titre: 'En orbite', texte: 'Trouve un tir en orbite, le plus lent possible.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, measure: { need: 1, filter: r => r.outcome === 'orbit', hint: 'Un tir en orbite.' } },
          { id: 'q2', kind: 'question', titre: 'Vitesse de satellisation', question: { type: 'number', prompt: 'Plus petite vitesse qui met le boulet en orbite :', unit: 'km/s', dec: 2, expect: E => ({ value: orbitThreshold(E), tol: 0.1 }), hint: 'Resserre au dixième de km/s.', explain: E => `Le seuil est vers ${fmt(orbitThreshold(E), 2)} km/s. C’est un peu moins que la vitesse d’une orbite circulaire à 300 km (${fmt(E.P.circularSpeed(H0), 2)} km/s) : juste en dessous, l’orbite est une ellipse qui frôle le sol sans le toucher.` } },
          { id: 'm3', kind: 'measure', titre: 'Libéré', texte: 'Augmente encore : trouve le premier tir qui part pour toujours.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, measure: { need: 1, filter: r => r.outcome === 'escape', hint: 'Un tir « libéré ».' } },
          { id: 'q3', kind: 'question', titre: 'Vitesse de libération', question: { type: 'number', prompt: 'Plus petite vitesse qui libère le boulet de la Terre :', unit: 'km/s', dec: 2, expect: E => ({ value: E.P.escapeSpeed(H0), tol: 0.15 }), hint: 'Entre 10 et 12 km/s.', explain: E => `Depuis 300 km, il faut ${fmt(E.P.escapeSpeed(H0), 2)} km/s. Au-delà, le boulet ne revient jamais : il a assez d’énergie pour s’éloigner sans fin.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: E => `Sous ${fmt(orbitThreshold(E), 1)} km/s, le boulet retombe, de plus en plus loin. Entre ${fmt(orbitThreshold(E), 1)} et ${fmt(E.P.escapeSpeed(H0), 1)} km/s, il tourne autour de la Terre. Au-delà, il s’en va.` },
        ],
        deroule: [[5, 'Question', 'Faites prévoir la forme de la courbe portée = f(v).'], [20, 'Tirs', 'Cinq tirs, puis les deux encadrements. Les binômes comparent leurs valeurs.'], [10, 'Bilan', 'Placez les trois domaines (retombe, orbite, libéré) sur un axe des vitesses.']],
        erreurs: ['Penser que la portée est proportionnelle à la vitesse.', 'Croire que la vitesse de libération sert à « sortir de l’atmosphère ».', 'Oublier que la montagne est à 300 km : les vitesses dépendent de l’altitude du tir.'],
      },
      terminale: {
        duree: 40, programme: 'Tle S : P3 et P4, mouvement d’un satellite, vitesse de libération', objectif: 'Comparer la vitesse de satellisation mesurée à √(G·M/r), puis vérifier que la vitesse de libération vaut √2 fois la vitesse circulaire.',
        cols: ['v', 'issue', 'portee'], graph: { x: 'v', y: 'portee', fit: null, filter: r => r.portee != null, xLabel: 'vitesse (km/s)', yLabel: 'portée (km)' },
        sample: [{ v: 5 }, { v: 7 }, { v: 7.6 }, { v: 7.7 }, { v: 10.8 }, { v: 11 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas encadrer deux vitesses par l’expérience, puis les comparer aux formules du cours : v = √(G·M/r) et v_lib = √(2G·M/r).', faire: ['Encadrer le seuil de mise en orbite.', 'Le comparer au calcul.', 'Encadrer et calculer la vitesse de libération.'] },
          { id: 'm1', kind: 'measure', titre: 'Encadre le seuil', texte: 'Note un tir qui retombe à 7 km/s ou plus et un tir en orbite, les plus proches possible.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, measure: { need: 2, filter: r => (r.outcome === 'crash' && r.v >= 7) || r.outcome === 'orbit', done: rows => ({ ok: rows.some(r => r.outcome === 'orbit') && rows.some(r => r.outcome === 'crash'), msg: 'Il faut un tir qui retombe et un tir en orbite.' }), hint: 'Un tir qui retombe (7 km/s ou plus) et un tir en orbite.' } },
          { id: 'q1', kind: 'question', titre: 'Le calcul', question: { type: 'number', prompt: 'Calcule v = √(G·M/r) pour r = 6 378 + 300 km, avec G·M = 398 600 km³/s².', unit: 'km/s', dec: 3, expect: E => ({ value: E.P.circularSpeed(H0), tol: 0.02 }), hint: 'r = 6 678 km.', explain: E => `v = √(398 600 / 6 678) = ${fmt(E.P.circularSpeed(H0), 2)} km/s : la vitesse d’une orbite circulaire à 300 km.` } },
          { id: 'q2', kind: 'question', titre: 'Pourquoi un peu moins ?', question: { type: 'choice', prompt: E => `Le boulet fait déjà le tour vers ${fmt(orbitThreshold(E), 2)} km/s, un peu sous ${fmt(E.P.circularSpeed(H0), 2)} km/s. Pourquoi ?`, options: ['La simulation se trompe.', 'Un peu sous la vitesse circulaire, l’orbite est une ellipse dont le point le plus bas frôle le sol sans le toucher.', 'La Terre tourne sous le boulet.'], answer: 1, explain: E => `Tiré à l’horizontale, le boulet est à l’apogée d’une ellipse. Son périgée touche juste le sol (r = 6 378 km) pour v = √(2G·M·R / (r₀(r₀ + R))) = ${fmt(Math.sqrt(2 * E.P.C.MU_EARTH * E.P.C.R_EARTH / ((E.P.C.R_EARTH + H0) * (2 * E.P.C.R_EARTH + H0))), 2)} km/s. Sans atmosphère, il passe.` } },
          { id: 'm2', kind: 'measure', titre: 'Encadre la libération', texte: 'Note un tir en orbite au-dessus de 10 km/s et un tir libéré, les plus proches possible.', action: { target: '#v, [data-play]', label: 'Vitesse du tir, puis « Tirer »' }, measure: { need: 2, filter: r => (r.outcome === 'orbit' && r.v >= 10) || r.outcome === 'escape', done: rows => ({ ok: rows.some(r => r.outcome === 'escape') && rows.some(r => r.outcome === 'orbit'), msg: 'Il faut un tir en orbite (10 km/s ou plus) et un tir libéré.' }), hint: 'Un tir en orbite à 10 km/s ou plus, un tir libéré.' } },
          { id: 'q3', kind: 'question', titre: 'Vitesse de libération', question: { type: 'number', prompt: 'Calcule v_lib = √(2G·M/r) à 300 km.', unit: 'km/s', dec: 2, expect: E => ({ value: E.P.escapeSpeed(H0), tol: 0.03 }), hint: 'C’est √2 fois la vitesse circulaire.', explain: E => `v_lib = ${fmt(E.P.escapeSpeed(H0), 2)} km/s. L’énergie mécanique ½v² − G·M/r y devient nulle : le boulet peut s’éloigner à l’infini. Ton encadrement doit la contenir.` } },
          { id: 'q4', kind: 'question', titre: 'Le rapport', question: { type: 'number', prompt: 'Calcule v_lib / v_circulaire.', unit: '', dec: 3, expect: () => ({ value: Math.SQRT2, tol: 0.01 }), explain: 'Le rapport vaut √2 ≈ 1,414, quelle que soit l’altitude : v_lib² = 2G·M/r = 2 v².' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: E => `À 300 km : orbite circulaire à ${fmt(E.P.circularSpeed(H0), 2)} km/s, libération à ${fmt(E.P.escapeSpeed(H0), 2)} km/s, rapport √2. La masse du boulet n’intervient nulle part.` },
        ],
        deroule: [[5, 'Rappel', 'Deuxième loi de Newton dans le repère de Frenet : G·M·m/r² = m·v²/r.'], [20, 'Encadrements', 'Les élèves encadrent les deux seuils, puis calculent. Discutez l’écart du premier seuil.'], [15, 'Énergie', 'Écrivez l’énergie mécanique et retrouvez √2.']],
        erreurs: ['Prendre r = 300 km au lieu de 6 678 km.', 'Écrire que la masse du boulet compte.', 'Confondre vitesse de libération et vitesse pour atteindre l’orbite.'],
      },
    },
  };

  /* ================================================================== 3. Gnomon : l'ombre de midi et la latitude */
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const dayTxt = (Sky, year, d) => { const c = Sky.dateFromDay(year, d); return `${c.day === 1 ? '1er' : c.day} ${MONTHS[c.month - 1]}`; };
  const shadowAt = (E, lat, lon, day, year) => { const noon = E.Sky.solarNoonUTC(lon, day, year), decl = E.Sky.declination(day, noon / 60, year); return { decl, sh: E.Sky.noonShadow(1, lat, decl) }; };
  const SAMPLE_YEAR = 2027;
  // the towns of the gnomon simulation (its coordinates, rounded to 0.01°), for the teacher's reference measurements only
  const T_DAKAR = { town: 'dakar', name: 'Dakar', lat: 14.69, lon: -17.44 }, T_ZIG = { town: 'ziguinchor', name: 'Ziguinchor', lat: 12.58, lon: -16.27 }, T_STL = { town: 'saint-louis', name: 'Saint-Louis', lat: 16.02, lon: -16.49 }, T_PARIS = { town: 'paris', name: 'Paris', lat: 48.86, lon: 2.35 };
  const at = (t, day) => Object.assign({ day, year: SAMPLE_YEAR }, t);
  const ombre = {
    id: 'ombre', sim: 'gnomon', titre: 'L’ombre de midi et la latitude', theme: 'ciel',
    resume: 'Un bâton de 1 m dans la cour : mesure son ombre à midi selon la date et la ville, jusqu’à retrouver une latitude comme Ératosthène.',
    cours: 'cours.html#leo', fiche: 'enseignants.html#fiche-gnomon', key: 'id',
    derive(E, raw) {
      const s = shadowAt(E, raw.lat, raw.lon, raw.day, raw.year), sh = s.sh;
      const z = Math.atan(sh.length) * R2D;
      return { id: raw.town + ':' + raw.day, town: raw.town, ville: raw.name, lat: raw.lat, day: raw.day, date: dayTxt(E.Sky, raw.year, raw.day), decl: s.decl, ombre: sh.length * 100, signe: sh.signed * 100, dir: sh.direction === 'N' ? 'nord' : sh.direction === 'S' ? 'sud' : 'aucune', haut: sh.elevation, z, phi: E.Sky.latitudeFromShadow(1, sh.length, sh.direction === 'S' ? 'S' : 'N', s.decl) };
    },
    columns: {
      date: { label: 'Date', unit: '', text: true }, ville: { label: 'Ville', unit: '', text: true }, lat: { label: 'Latitude', unit: '°', dec: 2 },
      ombre: { label: 'Ombre', unit: 'cm', dec: 1 }, dir: { label: 'Vers', unit: '', text: true }, signe: { label: 'Ombre (+ vers le nord)', unit: 'cm', dec: 1 },
      haut: { label: 'Hauteur du Soleil', unit: '°', dec: 1 }, decl: { label: 'Déclinaison δ', unit: '°', dec: 2 }, z: { label: 'Angle z', unit: '°', dec: 2 }, phi: { label: 'Latitude calculée', unit: '°', dec: 2 }, day: { label: 'Jour de l’année', unit: '', dec: 0 },
    },
    variants: {
      college: {
        duree: 30, programme: 'Collège : la Terre, le Soleil et les saisons', objectif: 'Voir comment l’ombre de midi change au fil de l’année à Dakar, et trouver les jours sans ombre.',
        cols: ['date', 'ombre', 'dir'], graph: { x: 'day', y: 'signe', fit: null, filter: r => r.town === 'dakar', xLabel: 'jour de l’année', yLabel: 'ombre, + vers le nord (cm)' },
        sample: [at(T_DAKAR, 80), at(T_DAKAR, 172), at(T_DAKAR, 264), at(T_DAKAR, 355), at(T_DAKAR, 120)],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Un bâton de 1 m est planté dans une cour de Dakar. Tu vas mesurer son ombre à midi à plusieurs dates, puis chercher les jours où il n’a pas d’ombre du tout.', faire: ['Choisir Dakar.', 'Changer la date avec le curseur et noter l’ombre.', 'Chercher un jour sans ombre.'] },
          { id: 'm1', kind: 'measure', titre: 'Quatre saisons', texte: 'Dakar choisi, note l’ombre le 21 mars, le 21 juin, le 21 septembre et le 21 décembre.', action: { target: '#ville, #jour', label: 'Ville, puis le curseur de la date' }, observe: 'L’ombre change de longueur, et parfois de côté.', measure: { need: 4, filter: r => r.town === 'dakar', done: rows => { const d = rows.map(r => r.day); return { ok: Math.max(...d) - Math.min(...d) >= 250, msg: 'Étale tes dates sur toute l’année, de mars à décembre.' }; }, hint: 'Quatre dates à Dakar, de mars à décembre.' } },
          { id: 'q1', kind: 'question', titre: 'L’ombre la plus longue', question: { type: 'choice', prompt: 'À Dakar, l’ombre de midi est la plus longue…', options: ['le 21 mars', 'le 21 juin', 'le 21 décembre'], answer: 2, explain: 'En décembre, le Soleil de midi est bas, au sud du ciel : l’ombre est longue et pointe vers le nord. En juin, il est presque au-dessus de ta tête.' } },
          { id: 'q2', kind: 'question', titre: 'De quel côté ?', question: { type: 'choice', prompt: 'Le 21 juin, à midi à Dakar, l’ombre pointe vers…', options: ['le nord', 'le sud', 'nulle part : il n’y a pas d’ombre'], answer: 1, explain: 'Le 21 juin, le Soleil passe au-dessus du tropique du Cancer, plus au nord que Dakar. Il éclaire donc depuis le nord, et l’ombre part vers le sud. À Paris, cela n’arrive jamais.' } },
          { id: 'm2', kind: 'measure', titre: 'Un jour sans ombre', texte: 'Cherche une date où l’ombre de midi à Dakar mesure moins d’un centimètre. Note-la.', action: { target: '#jour', label: 'Curseur de la date' }, observe: 'Ce jour-là, le Soleil de midi est exactement au-dessus du bâton : au zénith.', measure: { need: 1, filter: r => r.town === 'dakar' && r.ombre < 1, hint: 'Une mesure à Dakar avec une ombre de moins de 1 cm.' } },
          { id: 'q3', kind: 'question', titre: 'Combien de jours ?', question: { type: 'number', prompt: 'Combien de jours sans ombre à midi y a-t-il chaque année à Dakar ?', unit: 'jours', dec: 0, expect: (E, rows, ctx) => ({ value: E.Sky.zenithDays(14.69, ctx && ctx.year).length, tol: 0 }), hint: 'Regarde la courbe de l’année sous la scène : combien de fois passe-t-elle par zéro ?', explain: (E, ctx) => { const z = E.Sky.zenithDays(14.69, ctx && ctx.year); return `Deux jours : le ${z.map(x => (x.date === 1 ? '1er' : x.date) + ' ' + MONTHS[x.month - 1]).join(' et le ')}. Partout entre les deux tropiques, le Soleil passe au zénith deux fois par an.`; } } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'À Dakar, l’ombre de midi est longue en décembre, courte en juin, et pointe vers le sud au cœur de l’été. Deux jours par an, elle disparaît : le Soleil est au zénith.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « L’ombre de midi a-t-elle toujours la même longueur ? Toujours vers le nord ? »'], [15, 'Mesures', 'Quatre saisons, puis la chasse au jour sans ombre.'], [10, 'Bilan', 'Si le temps le permet, faites la mesure pour de vrai dans la cour (Établi).']],
        erreurs: ['Croire que le Soleil est toujours au sud à midi, comme en Europe.', 'Croire que l’ombre disparaît le 21 juin à Dakar : il faut que le Soleil passe par la latitude de Dakar, pas par le tropique.', 'Mesurer à une autre heure que midi solaire.'],
      },
      lycee: {
        duree: 35, programme: '2nde-1re : la Terre, sphère éclairée ; angles et tangente', objectif: 'Montrer que, le même jour, l’ombre de midi dépend de la latitude, et retrouver une latitude à l’équinoxe.',
        cols: ['ville', 'lat', 'ombre', 'z'], graph: { x: 'lat', y: 'ombre', fit: null, xLabel: 'latitude (°)', yLabel: 'ombre (cm)' },
        sample: [at(T_ZIG, 80), at(T_DAKAR, 80), at(T_STL, 80), at(T_PARIS, 80)],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Le même jour, à midi, tu vas comparer l’ombre du bâton dans plusieurs villes, du sud au nord. Puis tu en tireras une latitude.', faire: ['Fixer la date au 21 mars.', 'Mesurer l’ombre dans quatre villes.', 'Calculer un angle avec la tangente.'] },
          { id: 'm1', kind: 'measure', titre: 'Quatre villes, un même jour', texte: 'Règle la date sur le 21 mars. Note l’ombre à Ziguinchor, Dakar, Saint-Louis et Paris.', action: { target: '#ville, #jour', label: 'Ville et date' }, measure: { need: 4, filter: r => r.day >= 79 && r.day <= 81, done: rows => ({ ok: new Set(rows.map(r => r.town)).size >= 4, msg: 'Il faut quatre villes différentes.' }), hint: 'Quatre villes différentes, le 21 mars (à un jour près).' } },
          { id: 'q1', kind: 'question', titre: 'Du sud au nord', question: { type: 'choice', prompt: 'Le 21 mars, plus la ville est au nord…', options: ['plus l’ombre de midi est courte', 'plus l’ombre de midi est longue', 'l’ombre ne change pas'], answer: 1, explain: 'Les rayons du Soleil arrivent parallèles, mais la Terre est ronde : plus on monte vers le nord, plus le sol est incliné par rapport aux rayons, et plus l’ombre s’allonge.' } },
          { id: 'q2', kind: 'question', titre: 'L’angle du Soleil', texte: 'L’angle z entre le Soleil et la verticale vérifie tan z = ombre / hauteur du bâton.', question: { type: 'number', prompt: 'À Dakar le 21 mars, calcule z (en degrés) avec ton ombre mesurée.', unit: '°', dec: 1, expect: (E, rows) => { const d = rows.find(r => r.town === 'dakar' && r.day >= 79 && r.day <= 81); return { value: d ? d.z : null, tol: 0.4 }; }, hint: 'z = arctan(ombre en m / 1 m). Calculatrice en degrés.', explain: (E, ctx) => { const s = shadowAt(E, 14.69, -17.44, 80, ctx && ctx.year); return `Le 21 mars, l’ombre mesure environ ${fmt(s.sh.length * 100, 0)} cm : z = arctan(${fmt(s.sh.length, 2)}) ≈ ${fmt(Math.atan(s.sh.length) * R2D, 1)}°. C’est presque la latitude de Dakar (14,69° N dans la simulation).`; }, corrige: E => { const s = shadowAt(E, 14.69, -17.44, 80, SAMPLE_YEAR); return `z = arctan(${fmt(s.sh.length, 3)}) = ${fmt(Math.atan(s.sh.length) * R2D, 1)}° (à 0,4° près ; dépend du jour exact)`; } } },
          { id: 'q3', kind: 'question', titre: 'Une latitude', texte: 'À l’équinoxe, le Soleil est au-dessus de l’équateur : l’angle z est presque égal à la latitude. La simulation donne la déclinaison δ du Soleil ce jour-là ; la latitude vaut z + δ.', question: { type: 'number', prompt: 'Avec ton ombre de Saint-Louis, calcule sa latitude (z + δ).', unit: '°', dec: 1, expect: (E, rows) => { const d = rows.find(r => r.town === 'saint-louis' && r.day >= 79 && r.day <= 81); return { value: d ? d.phi : 16.02, tol: 0.5 }; }, hint: 'Calcule z avec l’ombre de Saint-Louis, puis ajoute δ (en mode expert, la simulation l’affiche ; il est proche de 0).', explain: 'Tu retrouves environ 16°, la latitude que la simulation donne à Saint-Louis (16,02° N). Ératosthène a fait le même raisonnement, il y a plus de 2 000 ans.' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Le même jour, l’ombre de midi s’allonge quand on va vers le nord. À l’équinoxe, l’angle du Soleil avec la verticale donne presque directement la latitude.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « Le même jour, à midi, l’ombre est-elle la même à Ziguinchor et à Paris ? »'], [20, 'Mesures', 'Quatre villes, puis la tangente. Vérifiez le mode degrés des calculatrices.'], [10, 'Bilan', 'Racontez Ératosthène : Syène, Alexandrie, la circonférence de la Terre.']],
        erreurs: ['Calculatrice en radians.', 'Mélanger centimètres et mètres dans tan z = ombre / bâton.', 'Oublier que z est l’angle avec la verticale, pas avec le sol.'],
      },
      terminale: {
        duree: 45, programme: 'Tle S : prolongement géométrie et astronomie (méthode d’Ératosthène)', objectif: 'Calculer une latitude à partir de l’ombre et de la déclinaison, puis la distance nord-sud entre deux villes.',
        cols: ['ville', 'date', 'ombre', 'dir', 'decl', 'phi'], graph: { x: 'lat', y: 'phi', fit: 'linear', xLabel: 'latitude de la ville (°)', yLabel: 'latitude calculée (°)' },
        sample: [at(T_STL, 32), at(T_ZIG, 32), at(T_DAKAR, 32)],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Comme Ératosthène, tu vas calculer une latitude à partir d’une ombre de midi et de la déclinaison du Soleil, puis la distance nord-sud entre deux villes.', faire: ['Mesurer l’ombre dans une ville, un jour quelconque.', 'Calculer la latitude φ.', 'Recommencer dans une autre ville le même jour.'] },
          { id: 'm1', kind: 'measure', titre: 'Une première ville', texte: 'Coche le mode expert pour voir la déclinaison δ. Choisis Saint-Louis, une date quelconque, et note la mesure.', action: { target: '#ville, #jour, [data-expert-toggle]', label: 'Ville, date, mode expert' }, measure: { need: 1, filter: r => r.town === 'saint-louis', hint: 'Une mesure à Saint-Louis.' } },
          { id: 'q1', kind: 'question', titre: 'La latitude', texte: 'Si l’ombre pointe vers le nord, le Soleil est au sud du zénith : φ = δ + z. Si elle pointe vers le sud : φ = δ − z. Avec tan z = ombre / 1 m.', question: { type: 'number', prompt: 'Calcule la latitude de Saint-Louis avec ta mesure.', unit: '°', dec: 2, expect: (E, rows) => { const d = rows.find(r => r.town === 'saint-louis'); return { value: d ? d.phi : 16.02, tol: 0.3 }; }, hint: 'z = arctan(ombre en m), puis φ = δ ± z.', explain: 'Tu retrouves la latitude que la simulation donne à Saint-Louis, 16,02° N. La méthode ne demande qu’un bâton, une date et la table de déclinaison du Soleil.' } },
          { id: 'm2', kind: 'measure', titre: 'Une deuxième ville', texte: 'Sans changer la date, choisis Ziguinchor et note la mesure.', action: { target: '#ville', label: 'Ville' }, measure: { need: 1, filter: (r, rows) => { const s = rows.find(x => x.town === 'saint-louis'); return r.town === 'ziguinchor' && (!s || s.day === r.day); }, hint: 'Ziguinchor, à la même date que Saint-Louis.' } },
          { id: 'q2', kind: 'question', titre: 'L’écart de latitude', question: { type: 'number', prompt: 'Différence de latitude entre Saint-Louis et Ziguinchor (en degrés) :', unit: '°', dec: 2, expect: (E, rows) => { const a = rows.find(r => r.town === 'saint-louis'), b = rows.find(r => r.town === 'ziguinchor'); return { value: a && b ? a.phi - b.phi : 16.02 - 12.58, tol: 0.3 }; }, explain: 'L’écart vaut environ 3,4°. Le même jour, la déclinaison δ est la même dans les deux villes : elle disparaît de la différence, qui ne dépend que des deux ombres.' } },
          { id: 'q3', kind: 'question', titre: 'La distance nord-sud', texte: E => `Un degré de latitude mesure environ 2πR/360 ≈ ${fmt(2 * Math.PI * E.P.C.R_EARTH / 360, 1)} km, avec R = ${fmt(E.P.C.R_EARTH, 0)} km (${src('s-wgs84', 'WGS-84')}).`, question: { type: 'number', prompt: 'Distance nord-sud entre Saint-Louis et Ziguinchor :', unit: 'km', dec: 0, expect: (E, rows) => { const a = rows.find(r => r.town === 'saint-louis'), b = rows.find(r => r.town === 'ziguinchor'); const dphi = a && b ? a.phi - b.phi : 16.02 - 12.58; return { value: dphi * 2 * Math.PI * E.P.C.R_EARTH / 360, rel: 0.04 }; }, explain: E => `Environ ${fmt(Math.round((16.02 - 12.58) * 2 * Math.PI * E.P.C.R_EARTH / 360 / 10) * 10, 0)} km. Ératosthène a fait le calcul à l’envers : il connaissait la distance entre Syène et Alexandrie et en a tiré la taille de la Terre.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'φ = δ ± z, avec tan z = ombre / bâton. Deux ombres mesurées le même jour donnent l’écart de latitude entre deux villes ; un degré de latitude fait environ 111 km.' },
        ],
        deroule: [[5, 'Question', 'Posez le problème d’Ératosthène : mesurer la Terre avec deux bâtons.'], [25, 'Mesures et calculs', 'Les élèves calculent φ, puis l’écart et la distance. Vérifiez les signes de δ ± z.'], [15, 'Bilan', 'Inversez le raisonnement : avec la distance, retrouvez le rayon de la Terre.']],
        erreurs: ['Se tromper de signe entre δ + z et δ − z.', 'Calculatrice en radians.', 'Prendre la déclinaison d’un autre jour que celui de la mesure.'],
      },
    },
  };

  /* ================================================================== 4. Énergie : le bilan d'énergie du satellite */
  const energie = {
    id: 'energie', sim: 'energie', titre: 'Le bilan d’énergie du satellite', theme: 'energie',
    resume: 'Panneaux, radio, altitude : mesure ce que le satellite produit et consomme à chaque tour, et ce que l’ombre de la Terre lui coûte.',
    cours: 'cours.html#energie', fiche: 'enseignants.html#fiche-energie', key: 'id',
    derive(E, raw) {
      const load = E.En.BASE_W + (raw.radio ? E.En.RADIO_W : 0);
      const run = E.En.simulate({ h: raw.h, panelW: raw.panelW, loadW: load, beta: raw.beta || 0 });
      const o = run.orbit, v = E.En.verdict(run);
      return { id: `${raw.panelW}|${raw.radio ? 1 : 0}|${raw.h}`, w: raw.panelW, radio: raw.radio ? 'allumée' : 'éteinte', radioOn: !!raw.radio, h: raw.h, prod: o.producedWh, cons: o.consumedWh, net: o.netWh, soc: run.minSoc * 100, ok: v.ok, tient: v.ok ? 'oui' : 'non', T: run.T / 60, ombre: run.eclipseS / 60, f: run.f };
    },
    columns: {
      w: { label: 'Panneaux', unit: 'W', dec: 1 }, radio: { label: 'Radio', unit: '', text: true }, h: { label: 'Altitude', unit: 'km', dec: 0 },
      prod: { label: 'Produit par tour', unit: 'Wh', dec: 2 }, cons: { label: 'Consommé par tour', unit: 'Wh', dec: 2 }, net: { label: 'Bilan par tour', unit: 'Wh', dec: 2 },
      soc: { label: 'Batterie au plus bas', unit: '%', dec: 0 }, tient: { label: 'Tient ?', unit: '', text: true }, T: { label: 'Période', unit: 'min', dec: 1 }, ombre: { label: 'Durée d’ombre', unit: 'min', dec: 1 }, f: { label: 'Fraction à l’ombre', unit: '', dec: 3 },
    },
    variants: {
      college: {
        duree: 30, programme: 'Collège : l’énergie, ses formes et ses conversions', objectif: 'Comprendre pourquoi la batterie se vide dans l’ombre de la Terre, et choisir des panneaux assez puissants.',
        cols: ['w', 'radio', 'net', 'tient'], graph: { x: 'w', y: 'net', fit: null, filter: r => r.h === 500 && r.radioOn, xLabel: 'panneaux (W)', yLabel: 'bilan par tour (Wh)' },
        sample: [{ panelW: 2, radio: false, h: 500 }, { panelW: 3, radio: true, h: 500 }, { panelW: 5, radio: true, h: 500 }, { panelW: 7, radio: true, h: 500 }, { panelW: 9, radio: true, h: 500 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Ton satellite tourne à 500 km. Au soleil, ses panneaux produisent de l’électricité ; dans l’ombre de la Terre, plus rien. Tu vas chercher des panneaux assez puissants pour que sa batterie tienne.', faire: ['Régler la puissance des panneaux.', 'Allumer ou éteindre la radio.', 'Noter le bilan de chaque essai.'] },
          { id: 'q0', kind: 'question', titre: 'Dans l’ombre', question: { type: 'choice', prompt: 'Quand le satellite passe dans l’ombre de la Terre…', options: ['les panneaux produisent moins, mais un peu', 'les panneaux ne produisent plus rien : la batterie fournit tout', 'le satellite s’éteint'], answer: 1, explain: 'Sans lumière, une cellule solaire ne produit rien. Pendant l’ombre, toute l’énergie vient de la batterie, qui doit se recharger au soleil.' } },
          { id: 'm1', kind: 'measure', titre: 'Radio allumée', texte: 'Laisse l’altitude à 500 km. Allume la radio. Note le bilan pour trois puissances de panneaux : 3 W, 5 W et 9 W.', action: { target: '#pw, [data-radio]', label: 'Panneaux et radio' }, observe: 'Le bilan par tour est négatif quand la batterie perd plus qu’elle ne regagne.', measure: { need: 3, filter: r => r.radioOn && r.h === 500, hint: 'Trois puissances différentes, radio allumée, à 500 km.' } },
          { id: 'm2', kind: 'measure', titre: 'La batterie tient', texte: 'Cherche la plus petite puissance de panneaux pour laquelle la batterie tient, radio allumée. Note-la.', action: { target: '#pw', label: 'Panneaux' }, measure: { need: 1, filter: r => r.radioOn && r.h === 500 && r.ok, hint: 'Un essai radio allumée où la batterie tient.' } },
          { id: 'q1', kind: 'question', titre: 'La bonne puissance', question: { type: 'number', prompt: 'Puissance minimale des panneaux, radio allumée :', unit: 'W', dec: 1, expect: E => ({ value: Math.ceil(E.En.minPanelPower(500, E.En.BASE_W + E.En.RADIO_W) * 2) / 2, tol: 0.5 }), hint: 'Le curseur avance de 0,5 W.', explain: E => `Il faut au moins ${fmt(E.En.minPanelPower(500, E.En.BASE_W + E.En.RADIO_W), 1)} W, donc ${fmt(Math.ceil(E.En.minPanelPower(500, E.En.BASE_W + E.En.RADIO_W) * 2) / 2, 1)} W sur le curseur. La radio ajoute ${fmt(E.En.RADIO_W, 0)} W à l’ordinateur de bord (${fmt(E.En.BASE_W, 0)} W) : ce sont les hypothèses de la simulation.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Un satellite vit de la lumière du Soleil. Il doit produire au soleil assez d’énergie pour tout le tour, y compris l’ombre. C’est pourquoi les ingénieurs dimensionnent les panneaux et la batterie ensemble.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « D’où vient l’électricité d’un satellite ? Que se passe-t-il la nuit ? »'], [15, 'Essais', 'Les élèves notent trois essais, puis cherchent la puissance minimale.'], [10, 'Bilan', 'Comparez avec le vrai GaindéSat-1A dans « En vrai » de la simulation.']],
        erreurs: ['Croire qu’un satellite est toujours au soleil.', 'Confondre puissance (W) et énergie (Wh).', 'Penser que la batterie suffit sans panneaux.'],
      },
      lycee: {
        duree: 35, programme: '2nde-1re : énergie, puissance, conversion ; proportionnalité et fonction affine', objectif: 'Montrer que le bilan par tour est une fonction affine de la puissance des panneaux, et trouver la puissance qui l’annule.',
        cols: ['w', 'prod', 'cons', 'net'], graph: { x: 'w', y: 'net', fit: 'linear', filter: r => r.h === 500 && r.radioOn, xLabel: 'panneaux (W)', yLabel: 'bilan par tour (Wh)' },
        sample: [{ panelW: 2, radio: true, h: 500 }, { panelW: 4, radio: true, h: 500 }, { panelW: 6, radio: true, h: 500 }, { panelW: 8, radio: true, h: 500 }, { panelW: 10, radio: true, h: 500 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas mesurer l’énergie produite, consommée, et le bilan d’un tour pour plusieurs puissances de panneaux, puis modéliser le bilan par une droite.', faire: ['Cinq essais, radio allumée, à 500 km.', 'Lire la pente et l’ordonnée à l’origine.', 'Trouver la puissance d’équilibre.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq essais', texte: 'Altitude 500 km, radio allumée. Note cinq puissances de 2 à 10 W.', action: { target: '#pw, [data-radio]', label: 'Panneaux et radio' }, observe: 'L’énergie consommée ne change pas : seule la production suit les panneaux.', measure: { need: 5, filter: r => r.radioOn && r.h === 500, hint: 'Cinq puissances, radio allumée, à 500 km.' } },
          { id: 'q1', kind: 'question', titre: 'La forme', question: { type: 'choice', prompt: 'Le bilan en fonction de la puissance des panneaux…', options: ['forme une droite', 'forme une courbe qui se relève', 'ne dépend pas des panneaux'], answer: 0, explain: 'Produit = puissance × facteur d’orientation × durée au soleil : c’est proportionnel à la puissance. On retire une consommation fixe : le bilan est une fonction affine.' } },
          { id: 'q2', kind: 'question', titre: 'La pente', question: { type: 'number', prompt: 'Lis la pente de la droite (en Wh par W).', unit: 'Wh/W', dec: 3, expect: E => ({ value: E.En.COSINE_FACTOR * E.P.period(500) * (1 - E.P.eclipseFraction(500)) / 3600, rel: 0.03 }), hint: 'Elle est écrite sous le graphique.', explain: E => `Pente = ${fmt(E.En.COSINE_FACTOR, 2)} × durée au soleil = ${fmt(E.En.COSINE_FACTOR, 2)} × ${fmt(E.P.period(500) * (1 - E.P.eclipseFraction(500)) / 3600, 3)} h = ${fmt(E.En.COSINE_FACTOR * E.P.period(500) * (1 - E.P.eclipseFraction(500)) / 3600, 3)} Wh par watt de panneau. ${fmt(E.En.COSINE_FACTOR, 2)} est le facteur moyen d’orientation des panneaux, une hypothèse de la simulation.` } },
          { id: 'q3', kind: 'question', titre: 'L’équilibre', question: { type: 'number', prompt: 'Pour quelle puissance le bilan est-il nul ?', unit: 'W', dec: 2, expect: E => ({ value: (E.En.BASE_W + E.En.RADIO_W) / (E.En.COSINE_FACTOR * (1 - E.P.eclipseFraction(500))), tol: 0.3 }), hint: 'Là où la droite coupe l’axe horizontal : −b / a.', explain: E => `Bilan nul pour ${fmt((E.En.BASE_W + E.En.RADIO_W) / (E.En.COSINE_FACTOR * (1 - E.P.eclipseFraction(500))), 2)} W. La simulation dit déjà « tient » vers ${fmt(E.En.minPanelPower(500, E.En.BASE_W + E.En.RADIO_W), 1)} W : partie pleine, la batterie peut perdre un peu à chaque tour pendant une journée sans passer sous 30 %. Mais au bout de quelques jours, elle se viderait.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Bilan par tour = a × puissance − consommation : une fonction affine. La pente dit combien rapporte chaque watt de panneau ; l’équilibre, la puissance au-dessous de laquelle la batterie finit par se vider.' },
        ],
        deroule: [[5, 'Question', 'Rappelez E = P × t, et la différence entre W et Wh.'], [20, 'Mesures et modèle', 'Cinq essais, la droite, sa pente et son équilibre.'], [10, 'Bilan', 'Discutez l’écart entre bilan nul et « la batterie tient » sur une journée.']],
        erreurs: ['Confondre W et Wh.', 'Lire l’ordonnée à l’origine comme une production.', 'Croire que « tient sur une journée » veut dire « tient toujours ».'],
      },
      terminale: {
        duree: 40, programme: 'Tle S : P4 (période d’un satellite) et P13 (effet photoélectrique, prolongement cellules solaires)', objectif: 'Mesurer la durée de l’ombre de la Terre selon l’altitude et la retrouver par la géométrie.',
        cols: ['h', 'T', 'ombre', 'f'], graph: { x: 'h', y: 'ombre', fit: null, xLabel: 'altitude (km)', yLabel: 'durée d’ombre (min)' },
        sample: [{ panelW: 7, radio: true, h: 300 }, { panelW: 7, radio: true, h: 500 }, { panelW: 7, radio: true, h: 800 }, { panelW: 7, radio: true, h: 1200 }, { panelW: 7, radio: true, h: 2000 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas mesurer, pour plusieurs altitudes, la période et la durée passée dans l’ombre de la Terre, puis retrouver cette durée par un calcul de géométrie.', faire: ['Cinq altitudes de 300 à 2 000 km.', 'Calculer la fraction d’ombre.', 'La retrouver avec R / r.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq altitudes', texte: 'Panneaux et radio comme tu veux. Note cinq altitudes de 300 à 2 000 km. Le tableau donne la période et la durée d’ombre.', action: { target: '#alt', label: 'Altitude' }, observe: 'Le Soleil est dans le plan de l’orbite : c’est le cas où l’ombre dure le plus longtemps.', measure: { need: 5, done: rows => ({ ok: Math.min(...rows.map(r => r.h)) <= 400 && Math.max(...rows.map(r => r.h)) >= 1500, msg: 'Étale tes mesures de 300 km (ou presque) à 1 500 km au moins.' }), hint: 'Cinq altitudes, de 400 km au plus à 1 500 km au moins.' } },
          { id: 'q1', kind: 'question', titre: 'La fraction d’ombre', question: { type: 'number', prompt: 'À 500 km, quelle fraction du tour se passe à l’ombre ? (durée d’ombre / période)', unit: '', dec: 3, expect: E => ({ value: E.P.eclipseFraction(500), tol: 0.01 }), explain: E => `f = ${fmt(E.P.eclipseFraction(500) * E.P.period(500) / 60, 1)} / ${fmt(E.P.period(500) / 60, 1)} = ${fmt(E.P.eclipseFraction(500), 3)} : plus d’un tiers du tour dans le noir.` } },
          { id: 'q2', kind: 'question', titre: 'Par la géométrie', texte: 'L’ombre de la Terre est un cylindre de rayon R. Vu du centre, le satellite y est sur un angle 2α, avec sin α = R / r. Donc f = α / 180° (α en degrés).', question: { type: 'number', prompt: 'Calcule f à 800 km (R = 6 378 km).', unit: '', dec: 3, expect: E => ({ value: E.P.eclipseFraction(800), tol: 0.005 }), hint: 'α = arcsin(6 378 / 7 178).', explain: E => `α = arcsin(6 378 / 7 178) = ${fmt(Math.asin(E.P.C.R_EARTH / (E.P.C.R_EARTH + 800)) * R2D, 1)}°, f = ${fmt(E.P.eclipseFraction(800), 3)}. La simulation calcule la même chose.` } },
          { id: 'q3', kind: 'question', titre: 'Plus haut, moins d’ombre ?', question: { type: 'choice', prompt: 'De 300 à 2 000 km, la durée d’ombre en minutes…', options: ['diminue beaucoup', 'reste presque la même', 'double'], answer: 1, explain: E => `La fraction d’ombre baisse avec l’altitude, mais la période s’allonge : les deux effets se compensent presque. La durée reste entre ${fmt(E.P.eclipseFraction(1200) * E.P.period(1200) / 60, 0)} et ${fmt(E.P.eclipseFraction(300) * E.P.period(300) / 60, 0)} minutes.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'En orbite basse, un satellite passe environ 35 minutes dans l’ombre à chaque tour, le Soleil dans le plan de l’orbite. La batterie doit tenir ce temps-là, à chaque tour, des milliers de fois.' },
        ],
        deroule: [[5, 'Question', 'Faites dessiner la Terre, son ombre cylindrique et une orbite.'], [20, 'Mesures', 'Cinq altitudes ; fraction d’ombre à 500 km.'], [15, 'Géométrie', 'sin α = R / r, puis la compensation période / fraction.']],
        erreurs: ['Prendre l’altitude h à la place de r = R + h.', 'Oublier de diviser α par 180°, pas par 360° (l’ombre couvre 2α).', 'Croire que l’ombre disparaît en orbite haute : ce n’est vrai que lorsque le Soleil est loin du plan de l’orbite.'],
      },
    },
  };

  /* ================================================================== 5. Signal : décibels et distance */
  const F_MHZ = 401.8; // downlink frequency of GaindéSat-1A, hypotheses of the SunuGround study §19 (= GLPhysics.LINK.f)
  const signal = {
    id: 'signal', sim: 'signal', titre: 'Décibels et distance', theme: 'signaux',
    resume: 'Le signal de GaindéSat-1A arrive-t-il ? Mesure la distance et l’affaiblissement selon la hauteur du satellite dans le ciel, et apprends à compter en décibels.',
    cours: 'cours.html#ondes', fiche: 'enseignants.html#fiche-signal', key: 'id',
    derive(E, raw) {
      const lb = E.P.linkBudget(raw.el, raw.h, raw.ant, raw.env, { rb: raw.rb });
      return { id: `${raw.el}|${raw.ant}|${raw.env}|${raw.h}`, el: raw.el, ant: raw.ant, env: raw.env, quiet: raw.env === 'quiet' && raw.ant === 'fixed' && raw.h === 500 && raw.rb === 2400, d: lb.d, fspl: lb.fspl, marge: lb.margin, logd: Math.log10(lb.d), recu: lb.verdict === 'clear' ? 'oui' : lb.verdict === 'marginal' ? 'en partie' : 'non' };
    },
    columns: {
      el: { label: 'Élévation', unit: '°', dec: 1 }, d: { label: 'Distance', unit: 'km', dec: 0 }, fspl: { label: 'Affaiblissement', unit: 'dB', dec: 1 },
      marge: { label: 'Marge', unit: 'dB', dec: 1 }, recu: { label: 'Message reçu', unit: '', text: true }, logd: { label: 'log₁₀(d)', unit: '', dec: 3 },
    },
    variants: {
      college: {
        duree: 30, programme: 'Collège : signaux, émetteur et récepteur', objectif: 'Comprendre pourquoi le message passe mieux quand le satellite est haut dans le ciel.',
        cols: ['el', 'd', 'marge', 'recu'], graph: { x: 'el', y: 'marge', fit: null, filter: r => r.quiet, xLabel: 'élévation (°)', yLabel: 'marge (dB)' },
        sample: [{ el: 5, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 12, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 30, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 60, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 90, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: () => `Une station au sol écoute GaindéSat-1A, qui émet sur ${fmt(F_MHZ, 1)} MHz (hypothèse de l’${src('s-sunuground', 'étude SunuGround')}). Tu vas déplacer le satellite dans le ciel et noter si son message arrive.`, faire: ['Garder l’antenne fixe et le coin calme.', 'Changer l’élévation du satellite.', 'Noter distance et marge.'] },
          { id: 'm1', kind: 'measure', titre: 'Du bas au haut du ciel', texte: 'Antenne fixe, coin calme. Note quatre élévations : 5°, 20°, 45° et 90° (au-dessus de ta tête).', action: { target: '#el', label: 'Élévation du satellite' }, observe: 'Plus le satellite est bas sur l’horizon, plus il est loin.', measure: { need: 4, filter: r => r.quiet, done: rows => ({ ok: Math.min(...rows.map(r => r.el)) <= 10 && Math.max(...rows.map(r => r.el)) >= 60, msg: 'Il faut une élévation sous 10° et une au-dessus de 60°.' }), hint: 'Quatre élévations, de moins de 10° à plus de 60°.' } },
          { id: 'q1', kind: 'question', titre: 'Près ou loin', question: { type: 'choice', prompt: 'Quand le satellite est bas sur l’horizon, il est…', options: ['plus près de la station', 'plus loin de la station', 'à la même distance'], answer: 1, explain: E => `Au-dessus de la tête, il est à ${fmt(E.P.slantRange(90, 500), 0)} km. À 5° au-dessus de l’horizon, à ${fmt(E.P.slantRange(5, 500), 0)} km : le signal fait un chemin quatre fois plus long et arrive beaucoup plus faible.` } },
          { id: 'm2', kind: 'measure', titre: 'Le seuil', texte: 'Cherche l’élévation la plus basse où le message passe encore (marge positive, mais de moins de 1 dB). Note-la.', action: { target: '#el', label: 'Élévation du satellite' }, measure: { need: 1, filter: r => r.quiet && r.marge >= 0 && r.marge < 1, hint: 'Une mesure avec une marge entre 0 et 1 dB.' } },
          { id: 'q2', kind: 'question', titre: 'L’élévation minimale', question: { type: 'number', prompt: 'Élévation minimale où le message passe :', unit: '°', dec: 1, expect: E => ({ value: E.P.minElevationForLink(500, 'fixed', 'quiet'), tol: 0.6 }), explain: E => `Vers ${fmt(E.P.minElevationForLink(500, 'fixed', 'quiet'), 1)}°. En dessous, le satellite est trop loin et l’antenne fixe capte mal près de l’horizon.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Un satellite bas sur l’horizon est loin : son signal arrive affaibli. Une station ne reçoit qu’une partie de chaque passage, quand le satellite est assez haut dans le ciel.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « Le satellite est-il plus près quand il se lève ou quand il passe au-dessus de nous ? » Dessinez au tableau.'], [15, 'Mesures', 'Quatre élévations, puis le seuil.'], [10, 'Bilan', 'Lancez un passage complet dans la simulation : le message apparaît puis disparaît.']],
        erreurs: ['Croire que le satellite est à la même distance pendant tout le passage.', 'Croire qu’une marge négative veut dire « signal négatif ».', 'Confondre élévation (angle dans le ciel) et altitude (hauteur au-dessus du sol).'],
      },
      lycee: {
        duree: 35, programme: '2nde-1re : ondes et signaux ; logarithme décimal (calculatrice)', objectif: 'Comprendre les décibels : quand la distance double, l’affaiblissement augmente de 6 dB.',
        cols: ['el', 'd', 'fspl'], graph: { x: 'd', y: 'fspl', fit: null, xLabel: 'distance (km)', yLabel: 'affaiblissement (dB)' },
        sample: [{ el: 90, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 45, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 20, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 13.3, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 5, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas mesurer l’affaiblissement du signal (en décibels) selon la distance, et découvrir la règle qui fait l’intérêt des décibels.', faire: ['Cinq élévations, de 90° à 5°.', 'Comparer deux distances dans un rapport 2.', 'Traduire des dB en rapports de puissance.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq distances', texte: 'Note cinq élévations de 90° à 5°. Il te faut au moins une mesure à 90° (distance 500 km) et une vers 13° (distance proche de 1 000 km).', action: { target: '#el', label: 'Élévation du satellite' }, measure: { need: 5, done: rows => ({ ok: rows.some(r => Math.abs(r.d - 500) < 5) && rows.some(r => Math.abs(r.d / 1000 - 1) < 0.03), msg: 'Il faut une distance de 500 km et une proche de 1 000 km (à 3 % près).' }), hint: 'Cinq mesures, dont 500 km et environ 1 000 km.' } },
          { id: 'q1', kind: 'question', titre: 'Deux fois plus loin', question: { type: 'number', prompt: 'Entre 500 km et 1 000 km, de combien de dB l’affaiblissement augmente-t-il ?', unit: 'dB', dec: 1, expect: () => ({ value: 20 * Math.log10(2), tol: 0.4 }), hint: 'Soustrais les deux affaiblissements de ton tableau.', explain: 'Environ 6 dB : à chaque fois que la distance double, l’affaiblissement augmente de 6 dB. Le signal s’étale sur une sphère dont la surface est multipliée par 4.' } },
          { id: 'q2', kind: 'question', titre: 'Les décibels', texte: '+10 dB, c’est une puissance divisée par 10 ; +3 dB, divisée par 2 ; +6 dB, divisée par 4.', question: { type: 'number', prompt: 'Si l’affaiblissement augmente de 20 dB, la puissance reçue est divisée par…', unit: '', dec: 0, expect: () => ({ value: 100, tol: 0 }), explain: '20 dB = 10 dB + 10 dB : divisée par 10, puis encore par 10, soit par 100. Les décibels transforment les multiplications en additions.' } },
          { id: 'q3', kind: 'question', titre: 'Un affaiblissement énorme', question: { type: 'choice', prompt: E => `À 500 km, l’affaiblissement vaut environ ${fmt(E.P.fspl(500, F_MHZ), 0)} dB. La puissance reçue est donc environ…`, options: ['138 fois plus petite que la puissance émise', '10¹⁴ fois plus petite (cent mille milliards)', '13,8 fois plus petite'], answer: 1, explain: '138 dB = 13,8 fois 10 dB : la puissance est divisée par 10 treize fois et demie, soit environ 10¹⁴. C’est pour manier de tels nombres qu’on compte en décibels.' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Distance doublée : 6 dB d’affaiblissement en plus, soit une puissance divisée par 4. En décibels, on additionne au lieu de multiplier : c’est l’outil de tous les bilans de liaison radio.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « Deux fois plus loin, signal deux fois plus faible ? »'], [20, 'Mesures', 'Cinq distances, la comparaison 500 / 1 000 km.'], [10, 'Bilan', 'Table des dB au tableau : 3, 6, 10, 20.']],
        erreurs: ['Croire qu’un signal deux fois plus loin est deux fois plus faible (il est quatre fois plus faible).', 'Multiplier des décibels au lieu de les additionner.', 'Confondre affaiblissement et marge.'],
      },
      terminale: {
        duree: 40, programme: 'Tle S : P12, ondes électromagnétiques ; fonction logarithme', objectif: 'Vérifier la loi de l’affaiblissement en espace libre, 20·log₁₀(d) + 20·log₁₀(f) + 32,44, et calculer la longueur d’onde.',
        cols: ['el', 'd', 'logd', 'fspl'], graph: { x: 'logd', y: 'fspl', fit: 'linear', xLabel: 'log₁₀(d en km)', yLabel: 'affaiblissement (dB)' },
        sample: [{ el: 90, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 45, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 20, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 10, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }, { el: 3, h: 500, ant: 'fixed', env: 'quiet', rb: 2400 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas tracer l’affaiblissement en fonction de log₁₀(d), lire la pente et l’ordonnée à l’origine, et les relier à la fréquence de l’émetteur.', faire: ['Cinq élévations de 90° à 5° ou moins.', 'Modèle affine en log₁₀(d).', 'Fréquence et longueur d’onde.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq distances', texte: 'Note cinq élévations bien réparties, de 90° à 5° ou moins.', action: { target: '#el', label: 'Élévation du satellite' }, measure: { need: 5, done: rows => ({ ok: Math.min(...rows.map(r => r.el)) <= 5 && Math.max(...rows.map(r => r.el)) >= 80, msg: 'Étale tes mesures de 5° (ou moins) à 80° (ou plus).' }), hint: 'Cinq mesures, de 5° ou moins à 80° ou plus.' } },
          { id: 'q1', kind: 'question', titre: 'La pente', question: { type: 'number', prompt: 'Pente de la droite affaiblissement = a·log₁₀(d) + b :', unit: 'dB', dec: 2, expect: () => ({ value: 20, tol: 0.3 }), hint: 'Elle est écrite sous le graphique.', explain: 'a = 20 dB par décade : multiplier la distance par 10 ajoute 20 dB. La puissance décroît comme 1/d², et 10·log₁₀(d²) = 20·log₁₀(d).' } },
          { id: 'q2', kind: 'question', titre: 'L’ordonnée à l’origine', question: { type: 'number', prompt: () => `Calcule b = 20·log₁₀(f) + 32,44 avec f = ${fmt(F_MHZ, 1)} MHz.`, unit: 'dB', dec: 2, expect: () => ({ value: 20 * Math.log10(F_MHZ) + 32.44, tol: 0.2 }), explain: () => `b = 20 × ${fmt(Math.log10(F_MHZ), 3)} + 32,44 = ${fmt(20 * Math.log10(F_MHZ) + 32.44, 2)} dB. La constante 32,44 rassemble 4π, la vitesse de la lumière et les unités (km, MHz). Ton ajustement doit donner la même valeur.` } },
          { id: 'q3', kind: 'question', titre: 'La longueur d’onde', question: { type: 'number', prompt: () => `Calcule la longueur d’onde λ = c / f pour f = ${fmt(F_MHZ, 1)} MHz.`, unit: 'cm', dec: 1, expect: E => ({ value: E.P.C.C_LIGHT * 1000 / (F_MHZ * 1e6) * 100, tol: 0.5 }), hint: 'c = 3,00 × 10⁸ m/s.', explain: E => `λ = 3,00 × 10⁸ / ${fmt(F_MHZ * 1e6, 0)} ≈ ${fmt(E.P.C.C_LIGHT * 1000 / (F_MHZ * 1e6) * 100, 1)} cm. Une antenne de réception mesure souvent une demi-longueur d’onde : environ 37 cm.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'L’affaiblissement en espace libre vaut 20·log₁₀(d) + 20·log₁₀(f) + 32,44 (d en km, f en MHz). Il croît de 20 dB par décade de distance, et aussi avec la fréquence.' },
        ],
        deroule: [[5, 'Rappel', 'Onde sphérique : puissance par unité de surface en 1/(4πd²).'], [20, 'Mesures et modèle', 'Tracé en log₁₀(d), pente et ordonnée à l’origine.'], [15, 'Exploitation', 'Longueur d’onde et taille d’antenne.']],
        erreurs: ['Utiliser ln au lieu de log₁₀.', 'Garder d en mètres alors que la formule le veut en km.', 'Confondre fréquence en MHz et en Hz dans λ = c / f.'],
      },
    },
  };

  /* ================================================================== 6. GPS : une microseconde, combien de mètres ? */
  const horloge = {
    id: 'horloge', sim: 'gps', titre: 'Une microseconde, combien de mètres ?', theme: 'signaux',
    resume: 'Le GPS mesure des temps de trajet. Dérègle l’horloge, mesure l’erreur de distance qui en résulte, et retrouve la vitesse de la lumière.',
    cours: 'cours.html#gps', fiche: 'enseignants.html#fiche-gps', key: 'us',
    derive(E, raw) { const d = E.P.clockErrorToDistanceKm(raw.clkUs * 1e-6); return { us: raw.clkUs, dkm: d, dm: d * 1000, ecart: raw.ecart == null ? null : raw.ecart }; },
    columns: { us: { label: 'Erreur d’horloge δt', unit: 'µs', dec: 1 }, dm: { label: 'Erreur de distance c·δt', unit: 'm', dec: 0 }, dkm: { label: 'Erreur de distance c·δt', unit: 'km', dec: 3 }, ecart: { label: 'Écart de position', unit: 'km', dec: 2 } },
    variants: {
      college: {
        duree: 25, programme: 'Collège : vitesse, distance, durée ; la lumière', objectif: 'Comprendre que le GPS mesure des temps, et qu’une toute petite erreur d’horloge déplace beaucoup la position.',
        cols: ['us', 'dm'], graph: { x: 'us', y: 'dm', fit: null, filter: r => r.us <= 10, xLabel: 'erreur d’horloge (µs)', yLabel: 'erreur de distance (m)' },
        sample: [{ clkUs: 0 }, { clkUs: 0.5 }, { clkUs: 1 }, { clkUs: 2 }, { clkUs: 5 }, { clkUs: 10 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Un téléphone calcule sa distance à chaque satellite à partir du temps que met le signal pour arriver. Tu vas dérégler l’horloge et mesurer l’erreur de distance que cela donne.', faire: ['Garder trois satellites.', 'Changer l’erreur d’horloge.', 'Noter l’erreur de distance.'] },
          { id: 'm1', kind: 'measure', titre: 'Des erreurs minuscules', texte: 'Note quatre erreurs d’horloge entre 0 et 10 µs, dont 1 µs (une microseconde : un millionième de seconde).', action: { target: '#clk', label: 'Erreur d’horloge' }, observe: 'La barre d’état, en bas, donne c·δt : l’erreur de distance.', measure: { need: 4, filter: r => r.us <= 10, done: rows => ({ ok: rows.some(r => r.us === 1), msg: 'Il manque la mesure à 1 µs.' }), hint: 'Quatre valeurs entre 0 et 10 µs, dont 1 µs.' } },
          { id: 'q1', kind: 'question', titre: 'Une microseconde', question: { type: 'number', prompt: 'Avec 1 µs d’erreur, de combien de mètres la distance est-elle fausse ?', unit: 'm', dec: 0, expect: E => ({ value: E.P.clockErrorToDistanceKm(1e-6) * 1000, tol: 5 }), explain: E => `La lumière parcourt ${fmt(E.P.clockErrorToDistanceKm(1e-6) * 1000, 0)} m en une microseconde. Une horloge fausse d’un millionième de seconde décale la distance d’environ 300 m.` } },
          { id: 'q2', kind: 'question', titre: 'Dix fois plus', question: { type: 'choice', prompt: 'Si l’erreur d’horloge est dix fois plus grande, l’erreur de distance est…', options: ['la même', 'dix fois plus grande', 'cent fois plus grande'], answer: 1, explain: 'Distance = vitesse × durée. La vitesse de la lumière ne change pas : l’erreur de distance est proportionnelle à l’erreur d’horloge.' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Le GPS transforme des temps en distances avec la vitesse de la lumière, environ 300 000 km par seconde. Une microseconde d’erreur, c’est 300 m : c’est pourquoi les satellites portent des horloges atomiques.' },
        ],
        deroule: [[5, 'Question', 'Demandez : « Comment ton téléphone sait-il où il est ? »'], [12, 'Mesures', 'Quatre erreurs d’horloge, la mesure à 1 µs.'], [8, 'Bilan', 'Distance = vitesse × durée, au tableau.']],
        erreurs: ['Croire que le téléphone envoie un signal au satellite.', 'Confondre microseconde et milliseconde.', 'Croire qu’une si petite erreur ne compte pas.'],
      },
      lycee: {
        duree: 30, programme: '2nde-1re : signaux, vitesse de propagation ; proportionnalité', objectif: 'Montrer que l’erreur de distance est proportionnelle à l’erreur d’horloge, et en tirer la vitesse de la lumière.',
        cols: ['us', 'dkm'], graph: { x: 'us', y: 'dkm', fit: 'origin', filter: r => r.us <= 10, xLabel: 'erreur d’horloge (µs)', yLabel: 'erreur de distance (km)' },
        sample: [{ clkUs: 0 }, { clkUs: 1 }, { clkUs: 2 }, { clkUs: 5 }, { clkUs: 10 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas tracer l’erreur de distance en fonction de l’erreur d’horloge, vérifier la proportionnalité et lire le coefficient : la vitesse de la lumière.', faire: ['Cinq mesures de 0 à 10 µs.', 'Lire le coefficient de proportionnalité.', 'Le convertir en km/s.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq mesures', texte: 'Note cinq erreurs d’horloge entre 0 et 10 µs, dont 0 et 10 µs.', action: { target: '#clk', label: 'Erreur d’horloge' }, measure: { need: 5, filter: r => r.us <= 10, done: rows => ({ ok: rows.some(r => r.us === 0) && rows.some(r => r.us === 10), msg: 'Il faut les mesures à 0 et à 10 µs.' }), hint: 'Cinq valeurs de 0 à 10 µs, dont 0 et 10.' } },
          { id: 'q1', kind: 'question', titre: 'Proportionnalité', question: { type: 'choice', prompt: 'Les points sont…', options: ['alignés avec l’origine : proportionnalité', 'alignés, mais pas avec l’origine', 'sur une courbe'], answer: 0, explain: 'Sans erreur d’horloge, pas d’erreur de distance ; deux fois plus d’erreur d’horloge, deux fois plus d’erreur de distance : c’est une proportionnalité.' } },
          { id: 'q2', kind: 'question', titre: 'Le coefficient', question: { type: 'number', prompt: 'Coefficient de proportionnalité (km par µs) :', unit: 'km/µs', dec: 4, expect: E => ({ value: E.P.C.C_LIGHT * 1e-6, rel: 0.01 }), hint: 'Il est écrit sous le graphique.', explain: 'Environ 0,300 km par microseconde : 300 m par µs.' } },
          { id: 'q3', kind: 'question', titre: 'En km/s', question: { type: 'number', prompt: 'Convertis ce coefficient en km/s.', unit: 'km/s', dec: 0, expect: E => ({ value: E.P.C.C_LIGHT, rel: 0.01 }), hint: 'Une seconde = 1 000 000 µs.', explain: E => `0,2998 km/µs × 10⁶ = ${fmt(E.P.C.C_LIGHT, 0)} km/s : la vitesse de la lumière dans le vide, à laquelle voyagent les ondes radio du GPS.` } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'Erreur de distance = c × erreur d’horloge, avec c ≈ 300 000 km/s. Le coefficient de proportionnalité est une vitesse : celle des ondes radio.' },
        ],
        deroule: [[5, 'Question', 'Rappelez d = v × t.'], [15, 'Mesures', 'Cinq points, le coefficient, la conversion.'], [10, 'Bilan', 'Pourquoi des horloges atomiques à bord des satellites.']],
        erreurs: ['Oublier la conversion µs → s (facteur 10⁶).', 'Lire le coefficient en m/µs et le prendre pour des km.', 'Penser que l’erreur dépend du satellite.'],
      },
      terminale: {
        duree: 35, programme: 'Tle S : P12, ondes électromagnétiques ; mesure de durées', objectif: 'Relier erreur d’horloge, erreur de distance et erreur de position, et comprendre le rôle du quatrième satellite.',
        cols: ['us', 'dkm', 'ecart'], graph: { x: 'us', y: 'dkm', fit: 'origin', filter: r => r.us <= 10, xLabel: 'erreur d’horloge (µs)', yLabel: 'c·δt (km)' },
        sample: [{ clkUs: 0 }, { clkUs: 1 }, { clkUs: 2 }, { clkUs: 5 }, { clkUs: 10 }],
        steps: [
          { id: 'intro', kind: 'intro', titre: 'Ce que tu vas faire', texte: 'Tu vas mesurer comment une erreur d’horloge se transforme en erreur de distance puis de position, et pourquoi un vrai récepteur utilise au moins quatre satellites.', faire: ['Cinq mesures de 0 à 10 µs avec trois satellites.', 'La vitesse de la lumière.', 'Le temps de trajet d’un signal.'] },
          { id: 'm1', kind: 'measure', titre: 'Cinq mesures', texte: 'Trois satellites. Place d’abord le téléphone (clic sur la carte, sans erreur d’horloge) pour voir l’écart de position. Puis note cinq erreurs d’horloge de 0 à 10 µs.', action: { target: '#clk, [data-n]', label: 'Nombre de satellites, erreur d’horloge' }, observe: 'La barre d’état donne c·δt et l’écart entre la position calculée et la vraie.', measure: { need: 5, filter: r => r.us <= 10, done: rows => ({ ok: rows.some(r => r.us === 0) && rows.some(r => r.us === 10), msg: 'Il faut les mesures à 0 et à 10 µs.' }), hint: 'Cinq valeurs de 0 à 10 µs, dont 0 et 10.' } },
          { id: 'q1', kind: 'question', titre: 'La vitesse des ondes', question: { type: 'number', prompt: 'D’après la pente, vitesse des ondes en km/s :', unit: 'km/s', dec: 0, expect: E => ({ value: E.P.C.C_LIGHT, rel: 0.01 }), hint: 'Pente (km/µs) × 10⁶.', explain: E => `Pente ≈ 0,2998 km/µs, soit c = ${fmt(E.P.C.C_LIGHT, 0)} km/s : les ondes radio du GPS voyagent à la vitesse de la lumière.` } },
          { id: 'q2', kind: 'question', titre: 'Le temps de trajet', question: { type: 'number', prompt: 'Combien de temps met un signal pour parcourir 20 000 km ?', unit: 'ms', dec: 1, expect: E => ({ value: 20000 / E.P.C.C_LIGHT * 1000, tol: 0.3 }), explain: E => `t = d / c = 20 000 / ${fmt(E.P.C.C_LIGHT, 0)} = ${fmt(20000 / E.P.C.C_LIGHT * 1000, 1)} ms. Pour connaître la distance à 3 m près, il faut mesurer ce temps à 10 nanosecondes près.` } },
          { id: 'q3', kind: 'question', titre: 'Le quatrième satellite', question: { type: 'choice', prompt: 'Un vrai récepteur GPS utilise au moins quatre satellites, et non trois, parce que…', options: ['le quatrième donne l’altitude, rien d’autre', 'l’horloge du téléphone n’est pas atomique : son erreur est une inconnue de plus, avec les trois coordonnées', 'trois satellites ne sont jamais visibles en même temps'], answer: 1, explain: 'Quatre inconnues (x, y, z et l’erreur d’horloge du récepteur) demandent quatre mesures. Le récepteur calcule son erreur d’horloge en même temps que sa position : un simple quartz suffit dans le téléphone.' } },
          { id: 'fin', kind: 'conclusion', titre: 'Ce que tu retiens', texte: 'La distance au satellite vaut c × temps de trajet. Une erreur δt sur toutes les horloges du récepteur ajoute c·δt à toutes les distances ; avec quatre satellites, le récepteur calcule cette erreur comme une inconnue.' },
        ],
        deroule: [[5, 'Rappel', 'Propagation à la vitesse c ; ordres de grandeur.'], [15, 'Mesures', 'Cinq points, pente, temps de trajet.'], [15, 'Exploitation', 'Système à quatre inconnues ; pourquoi un quartz suffit au sol.']],
        erreurs: ['Confondre ms et µs.', 'Croire que le quatrième satellite sert seulement à l’altitude.', 'Penser que l’écart de position vaut exactement c·δt : il dépend aussi de la géométrie des satellites.'],
      },
    },
  };

  const list = [periode, satellisation, ombre, energie, signal, horloge];
  const byId = {}; list.forEach(t => { byId[t.id] = t; });
  const LEVEL_ORDER = ['college', 'lycee', 'terminale'];

  /** Resolves a text (string or function of (E, ctx)) and applies the French spacing. root: '' or '../' for {root}. */
  function text(v, E, ctx, rootPath) {
    const s = typeof v === 'function' ? v(E, ctx || {}) : v;
    if (s == null) return '';
    return fr(String(s)).replace(/\{root\}/g, rootPath == null ? '' : rootPath);
  }
  /** Rows for raw measurements (the teacher's reference sample, or the student's). */
  function rows(tp, E, raws) { return (raws || []).map(r => Object.assign({}, tp.derive(E, r))); }
  /** Variant with its TP (or null). */
  function variant(tpId, niv) { const t = byId[tpId]; return t && t.variants[niv] ? Object.assign({ tp: t, niv }, t.variants[niv]) : null; }
  /** Expected answer of a question, as text: « 7,64 km/s (à 0,15 km/s près) », or the right option. */
  function expectText(q, E, rowsIn, ctx) {
    if (q.type === 'choice') return text(q.options[q.answer], E, ctx);
    const e = q.expect(E, rowsIn || [], ctx || {});
    if (!e || e.value == null || !isFinite(e.value)) return '—';
    const d = q.dec == null ? 2 : q.dec, u = !q.unit ? '' : q.unit === '°' ? '°' : NBSP + q.unit;
    const ax = Math.abs(e.value), small = ax > 0 && ax < 1e-3;
    const ex = small ? Math.floor(Math.log10(ax)) : 0;
    const val = small ? `${fmt(e.value / Math.pow(10, ex), 2)}${NBSP}×${NBSP}10${String(ex).replace(/./g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || '⁻')}` : fmt(e.value, d);
    const tol = e.rel != null ? `à ${fmt(e.rel * 100, e.rel * 100 < 1 ? 1 : 0)}${NBSP}% près` : e.tol ? `à ${fmt(e.tol, Math.max(d, e.tol < 1 ? 2 : 0))}${u} près` : '';
    return `${val}${u}${tol ? ` (${tol})` : ''}`;
  }
  const SIM_TITLES = { kepler: 'Plus haut, plus lent', 'canon-newton': 'Le canon de Newton', gnomon: 'Le gnomon : l’ombre de midi', energie: 'Soleil et batterie', signal: 'Le signal arrive-t-il ?', gps: 'Comment marche le GPS ?' };

  return { list, byId, LEVEL_ORDER, SIM_TITLES, F_MHZ, H0, text, rows, variant, expectText, fmt, fr, orbitThreshold };
});
