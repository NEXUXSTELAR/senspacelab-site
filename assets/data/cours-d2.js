/* SenSpaceLab v7 — lessons D9 D10 D11 D13 (university palier). Classic script: adds its lessons to window.GL_COURS
 * (contract docs/v7/contrats.md §12, schema of docs/v7/R6_cours_enrichis.md §9.2, moment of plan §8.1), loaded after
 * data/cours.js and data/cours-b.js. Journal and integration: docs/journal_cours-d2.md.
 * No number with a unit is typed in a text: every value is {name} of lesson.vals = { calc } of a tested engine
 * (GLAx25, GLNoeud, GLPointage, GLImageChain written for these lessons, and GLBeacon, GLThermal, GLAdcs, GLPhysics,
 * GLMission), or the text carries its sources. Data: GL_BEACON (real frame of 23/08/2025), GL_ENQ_PIX and GL_EO
 * (NASA GIBS snapshots of 2024). Widgets: GLDiagram (js/ui/diagram/, js/ui/diagram-b/, js/ui/diagram-d2/).
 * Decisions write real fields of GLMission.defaults(). French typography is applied once at load by typo(). */
(function (root) {
  'use strict';
  const NNBSP = ' ';
  const fixTypo = s => (typeof s !== 'string' ? s : s
    .replace(/ ([:;?!»])/g, NNBSP + '$1').replace(/« /g, '«' + NNBSP).replace(/'/g, '’'));
  const TEXT_KEYS = new Set(['titre', 'accroche', 'texte', 'q', 'enonce', 'question', 'consigne', 'gabarit', 'label', 'explication', 'correction', 'decouverte', 'lycee', 'ingenieur', 'etiquette']);
  function typo(o, key) {
    if (Array.isArray(o)) return o.map(x => typo(x, key === 'options' || key === 'objectifs' || key === 'questionsOuvertes' || key === 'glossaire' ? 'texte' : key));
    if (o && typeof o === 'object') { for (const k in o) if (k !== 'calc' && k !== 'params' && k !== 'href' && k !== 'url' && k !== 'liens') o[k] = typo(o[k], k); return o; }
    return TEXT_KEYS.has(key) ? fixTypo(o) : o;
  }

  const BYTES = { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'] } };
  const FRAME = pick => ({ calc: { fn: 'GLAx25.frameStats', args: ['$GL_BEACON.hex', 2400], pick } });
  const FIELD = (i, mul) => ({ calc: Object.assign({ fn: 'GLBeacon.value', args: [BYTES, '$GLBeacon.FIELDS.' + i] }, mul ? { mul } : {}) });
  const NODE = (alpha, eps, q, kase) => ({ calc: { fn: 'GLNoeud.equilibriumC', args: [500, alpha, eps, q, kase] } });
  const ORBIT = pick => ({ calc: { fn: 'GLNoeud.orbitC', args: [500, 0.9, 0.85, 1, 0, 4], pick } });
  const WS = (date, f, pick) => ({ calc: { fn: 'GLImageChain.waterStats', args: ['$GL_ENQ_PIX.flood', date, '$GL_EO', '$GLImageChain.GUIERS', f], pick } });
  const OCT = '2024-10-21', MAI = '2024-05-10';

  const COURS = [
    /* ============================================================== D9 */
    {
      id: 'trames-reelles-1a', code: 'D9', palier: 'D', filiere: 'BRD', etage: 'sol',
      titre: 'Traitement de trames réelles de GaindéSat-1A',
      accroche: 'Entre l’antenne d’une station et la trame que l’on décode, le signal passe par une chaîne précise : bits, drapeaux, bourrage, contrôle d’erreur. Refais-la sur une vraie trame de GaindéSat-1A.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'vrai-message', force: 'conseille' }, { id: 'bilan-liaison', force: 'conseille' }],
      objectifs: ['Suivre la chaîne de réception : NRZI, bourrage de bits, drapeaux HDLC, en-tête AX.25, FCS', 'Vérifier une trame avec son contrôle de redondance (CRC)', 'Valider des champs de télémesure réels par leur cohérence'],
      programme: [], statut: 'reel',
      vals: {
        nOct: { calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: 'length' }, unite: 'octets', fmt: 'int', label: 'Taille de la trame publiée' },
        ctrl: { calc: { fn: 'GLBeacon.ax25Header', args: [BYTES], pick: 'control' }, fmt: 'int', label: 'Octet de contrôle de l’en-tête' },
        pid: { calc: { fn: 'GLBeacon.ax25Header', args: [BYTES], pick: 'pid' }, fmt: 'int', label: 'Octet de protocole (PID)' },
        stuffed: Object.assign(FRAME('stuffed'), { unite: 'bits', fmt: 'int', label: 'Bits de bourrage insérés dans la trame' }),
        txBits: Object.assign(FRAME('txBits'), { unite: 'bits', fmt: 'int', label: 'Bits émis, drapeaux et FCS compris' }),
        airtime: Object.assign(FRAME('airtimeS'), { unite: 's', digits: 2, label: 'Durée d’émission à 2 400 bit/s' }),
        info: Object.assign(FRAME('infoSharePct'), { unite: '%', digits: 0, label: 'Part du champ d’information dans les bits émis' }),
        batt: Object.assign(FIELD(4, 0.001), { unite: 'V', digits: 2, label: 'Tension de la batterie' }),
        bmin: Object.assign(FIELD(5, 0.001), { unite: 'V', digits: 2, label: 'Tension minimale' }),
        bmax: Object.assign(FIELD(6, 0.001), { unite: 'V', digits: 2, label: 'Tension maximale' }),
      },
      moment: { date: '2025-08-23', texte: 'Une station du réseau SatNOGS enregistre un passage de GaindéSat-1A. Son logiciel transforme un signal radio en une trame de {nOct}, qu’il publie.', question: 'Que fait le récepteur, bit après bit, avant de publier ces octets ?', src: ['satnogs'] },
      ecrans: [
        { type: 'manip', widget: 'bitStream', params: { index: 0 }, titre: 'Les bits tels qu’ils passent dans l’air',
          consigne: 'Choisis un octet de la vraie trame, puis touche des bits pour les inverser. Cherche cinq 1 de suite.',
          but: { quand: { stuffedHere: true }, texte: 'Cinq 1 de suite : l’émetteur insère un 0, le récepteur le retire.' },
          texte: { decouverte: 'Les bits partent un par un, le bit de poids faible de chaque octet en premier. Après cinq 1 de suite, l’émetteur glisse un 0 en plus.', lycee: 'Le signal ne code pas un bit par un niveau : un 0 fait changer le niveau, un 1 le garde. C’est le codage NRZI. Après cinq 1 de suite, un 0 est inséré.', ingenieur: 'NRZI : 0 = transition, 1 = pas de transition. Bourrage HDLC : un 0 après cinq 1, pour que le drapeau 01111110 n’apparaisse jamais dans les données, et pour garder des transitions à la récupération d’horloge.' } },
        { type: 'pari', q: 'Le drapeau qui ouvre et ferme chaque trame s’écrit 01111110. Pourquoi l’émetteur insère-t-il un 0 après cinq 1 dans les données ?', ok: 1,
          options: [['Pour chiffrer le message.', 'Le bourrage est une règle publique : n’importe quelle station le retire.'],
            ['Pour qu’aucune suite de six 1 n’apparaisse ailleurs que dans un drapeau.', ''],
            ['Pour augmenter le débit.', 'Chaque bit ajouté prend du temps d’antenne : le débit utile baisse un peu.']] },
        { type: 'revele', widget: 'bitStream', params: { index: 0 }, titre: 'Le bourrage dans la vraie trame',
          texte: { decouverte: 'Dans la trame reçue, l’émetteur a inséré {stuffed} en tout. Le récepteur les a retirés avant de publier les octets.', lycee: 'Dans la trame reçue, l’émetteur a inséré {stuffed}. Avec les deux drapeaux et le FCS, il a émis {txBits}, soit {airtime} d’antenne.', ingenieur: '{stuffed} insérés, {txBits} émis au total. La trame publiée s’arrête au champ d’information : le FCS a été retiré par le décodeur de la station ; le schéma le recalcule.' } },
        { type: 'formule', widget: 'bitStream', params: { index: 14 }, titre: 'Ce que coûte l’emballage',
          f: ['N_émis = 8 × (n + 2) + n_bourrage + 16', '<span class="ls-sep">avec</span>', 'n = ', { v: 'nBytes', digits: 0 }, ', n_bourrage = ', { v: 'stuffedTotal', digits: 0 }, ' : N_émis = ', { v: 'txBits', digits: 0 }],
          moteur: 'GLAx25.frameStats',
          texte: { decouverte: 'Deux octets de contrôle et deux drapeaux s’ajoutent aux données.', lycee: 'Le « + 2 » est le FCS, un contrôle calculé sur toute la trame ; le « + 16 », les deux drapeaux. L’en-tête des adresses compte {ctrl} pour le contrôle et {pid} pour le protocole : une trame sans connexion, sans protocole au-dessus.', ingenieur: 'FCS : CRC-16 de polynôme x¹⁶ + x¹² + x⁵ + 1, registre initialisé à 1, complément envoyé (HDLC, ISO 3309). Le récepteur le recalcule et jette la trame s’il diffère. Contrôle {ctrl} : trame UI ; PID {pid} : pas de couche 3.' } },
        { type: 'exemple', fade: [0, 2, 3], etapes: [
          { label: 'Octets de la trame publiée', calc: { fn: 'GLBeacon.parseHex', args: ['$GL_BEACON.hex'], pick: 'length' }, digits: 0 },
          { label: 'Bits de bourrage insérés', calc: FRAME('stuffed').calc, digits: 0 },
          { label: 'Bits émis, drapeaux et FCS compris', calc: FRAME('txBits').calc, digits: 0 },
          { label: 'Durée d’émission à 2 400 bit/s', calc: FRAME('airtimeS').calc, unite: 's', digits: 3, tol: { rel: 0.01 } },
          { label: 'Part du champ d’information dans les bits émis', calc: FRAME('infoSharePct').calc, unite: '%', digits: 1, tol: { abs: 0.5 } }] },
        { type: 'exercice', id: 'debourrage', enonce: 'Après un drapeau, le récepteur lit, dans l’ordre d’arrivée (bit de poids faible d’abord) : 1 1 1 1 1 0 0 1 1. Retire le bit de bourrage et donne la valeur décimale de l’octet.',
          reponse: { calc: { fn: 'GLAx25.unstuffByte', args: ['111110011'] }, unite: '', digits: 0, tol: { abs: 0 } },
          indices: [{ si: 'faux', texte: 'Le 0 qui suit cinq 1 est retiré. Il reste huit bits : le premier vaut 1, le deuxième 2, puis 4, 8, 16, 32, 64, 128.' }, { si: 'ordre', texte: 'Le premier bit reçu est celui de poids faible : ne lis pas l’octet à l’envers.' }],
          correction: 'Le récepteur a retiré le 0 inséré après les cinq 1 : il reste 11111011 dans l’ordre d’arrivée, soit 0xDF.' },
        { type: 'exercice', id: 'fcs-faux', enonce: 'Pendant la réception, un seul bit du champ d’information est inversé par un parasite. Que fait la station ?',
          options: ['Elle publie la trame : un seul bit ne change presque rien.', 'Elle recalcule le FCS, trouve une valeur différente et rejette la trame.', 'Elle corrige le bit grâce au FCS.'], ok: 1,
          explication: 'Le FCS détecte l’erreur mais ne dit pas où elle est : la trame est perdue. Touche un bit dans le schéma : le FCS recalculé change. C’est une raison pour laquelle un satellite répète sa balise.' },
        { type: 'exercice', id: 'coherence', enonce: 'La même trame donne une tension de batterie de {batt}, un minimum de {bmin} et un maximum de {bmax}. Que conclure ?',
          options: ['Les trois champs sont cohérents : le minimum est sous la valeur, la valeur ne dépasse pas le maximum.', 'Le capteur est en panne : la valeur est égale au maximum.', 'On ne peut rien vérifier sans une deuxième station.'], ok: 0,
          explication: 'Une valeur égale au maximum en plein soleil, batterie chargée, n’a rien d’anormal. Un contrôle de cohérence ne prouve pas qu’un capteur est juste : il repère seulement des valeurs impossibles (hors plage physique, minimum au-dessus du maximum, valeur figée).' },
        { type: 'cheznous', widget: 'frameInspector', params: { index: 14 },
          texte: 'Cette trame est publique : n’importe qui peut la retrouver sur SatNOGS. Une station ne la décode que si elle connaît la fréquence, la modulation, le débit et le format de trame : c’est ce que publie la fiche de l’émetteur. Le sens de chaque champ vient de l’étude SunuGround.',
          sources: ['satnogs', 'satnogs-tx-1a', 'ax25-v22', 'sunuground'], liens: [['Ouvrir le décodeur sur l’octet de contrôle', 'sims/decodeur.html?byte=14']] },
        { type: 'studio', decision: 'taille-message' },
      ],
      decisions: [{ id: 'taille-message', champ: 'payload.bytesPerMsg', etiquette: 'Taille d’un message', type: 'range', valeurs: { min: 10, max: 250, step: 10 }, unite: 'octets', defaut: 40,
        question: 'Quelle taille de message pour ta balise ? Chaque trame ajoute un en-tête, un FCS et deux drapeaux : un message trop court gaspille du temps d’antenne.',
        consequences: [{ label: 'Part utile de la trame (sans compter le bourrage)', calc: { fn: 'GLAx25.efficiency', args: ['$value'] }, unite: '%', digits: 0 },
          { label: 'Durée d’émission d’une trame à 2 400 bit/s', calc: { fn: 'GLAx25.airtimeS', args: ['$value', 2400] }, unite: 's', digits: 2 }],
        aussi: ['payload.messagesPerDay'], controles: ['donnees'], gabarit: 'Messages de {value}, parce que…' }],
      sims: [{ href: 'sims/decodeur.html?byte=14', label: 'Le décodeur' }],
      annales: [], donnees: ['GL_BEACON'],
      glossaire: [['NRZI', 'Codage où un 0 change le niveau du signal et un 1 le garde.'], ['bourrage de bits', 'Un 0 inséré après cinq 1 de suite, retiré à la réception.'], ['drapeau', 'L’octet 01111110 qui ouvre et ferme une trame HDLC ou AX.25.'], ['FCS', 'Les deux octets de contrôle (CRC) calculés sur toute la trame.'], ['AX.25', 'Protocole de liaison des radioamateurs, dérivé de HDLC.']],
      questionsOuvertes: ['Comment une fiche d’émetteur inexacte réduit-elle le nombre de trames décodées par un réseau mondial de stations ?', 'Quels champs de la trame faudrait-il recouper avec une autre mesure pour valider un capteur ?'],
      rappel: { q: 'Après cinq 1 consécutifs dans les données, un émetteur AX.25…', ok: 0, options: ['insère un 0', 'insère un 1', 'coupe la trame'] },
      sources: ['satnogs', 'satnogs-tx-1a', 'ax25-v22', 'sunuground'],
    },

    /* ============================================================== D10 */
    {
      id: 'thermique-cubesat', code: 'D10', palier: 'D', filiere: 'NRJ', etage: 'leo',
      titre: 'Thermique d’un CubeSat : un nœud, deux faces',
      accroche: 'Dans le vide, pas d’air pour emporter la chaleur : un satellite ne s’en débarrasse qu’en rayonnant. Au soleil puis dans l’ombre, à chaque tour, sa température dépend de la couleur de sa peau.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'ombre-terre', force: 'conseille' }, { id: 'energie-beta', force: 'conseille' }],
      objectifs: ['Écrire l’équilibre radiatif d’un nœud : Soleil, albédo, infrarouge terrestre, dissipation interne', 'Relier absorptivité α et émissivité ε à la température', 'Comparer le modèle aux températures de faces mesurées sur GaindéSat-1A'],
      programme: [], statut: 'reel',
      vals: {
        tHot: Object.assign(NODE(0.9, 0.85, 1, 'hot'), { unite: '°C', digits: 0, label: 'Équilibre au soleil (α 0,9 ; ε 0,85 ; 1 W)' }),
        tCold: Object.assign(NODE(0.9, 0.85, 1, 'cold'), { unite: '°C', digits: 0, label: 'Équilibre dans l’ombre' }),
        tMin: Object.assign(ORBIT('minC'), { unite: '°C', digits: 0, label: 'Minimum sur un tour (hypothèses H)' }),
        tMax: Object.assign(ORBIT('maxC'), { unite: '°C', digits: 0, label: 'Maximum sur un tour (hypothèses H)' }),
        tMean: Object.assign(ORBIT('meanC'), { unite: '°C', digits: 0, label: 'Moyenne sur un tour (hypothèses H)' }),
        fMin: { calc: { fn: 'GLNoeud.faceRange', args: ['$GL_BEACON.hex'], pick: 'min' }, unite: '°C', fmt: 'int', label: 'Face la plus froide, 23/08/2025' },
        fMax: { calc: { fn: 'GLNoeud.faceRange', args: ['$GL_BEACON.hex'], pick: 'max' }, unite: '°C', fmt: 'int', label: 'Face la plus chaude, 23/08/2025' },
        fMean: { calc: { fn: 'GLNoeud.faceRange', args: ['$GL_BEACON.hex'], pick: 'mean' }, unite: '°C', digits: 0, label: 'Moyenne des six faces, 23/08/2025' },
        tau: { calc: { fn: 'GLNoeud.timeConstantMin', args: [500, 0.9, 0.85, 1] }, unite: 'min', digits: 0, label: 'Constante de temps (hypothèses H)' },
        per: { calc: { fn: 'GLPhysics.period', args: [500], mul: 1 / 60 }, unite: 'min', digits: 0, label: 'Durée d’un tour à 500 km' },
        S: { calc: { fn: 'GLNoeud.constant', args: ['S'] }, unite: 'W/m²', digits: 0, label: 'Flux solaire S' },
        alb: { calc: { fn: 'GLNoeud.constant', args: ['albedo'] }, digits: 3, label: 'Albédo de la Terre a' },
        qir: { calc: { fn: 'GLNoeud.constant', args: ['qIR'] }, unite: 'W/m²', digits: 0, label: 'Infrarouge de la Terre q_IR' },
        F: { calc: { fn: 'GLNoeud.constant', args: ['F', 500] }, digits: 3, label: 'Facteur de vue de la Terre F à 500 km' },
        A: { calc: { fn: 'GLNoeud.constant', args: ['area'] }, unite: 'm²', digits: 2, label: 'Surface rayonnante A d’un 1U' },
      },
      moment: { date: '2025-08-23', texte: 'Ce jour-là, GaindéSat-1A est en plein soleil quand une station reçoit sa balise. Ses six faces ne sont pas à la même température : de {fMin} à {fMax}.', question: 'Que dit un modèle qui ne donne qu’une seule température au satellite ?', src: ['satnogs', 'sunuground'] },
      ecrans: [
        { type: 'manip', widget: 'thermalNode', params: { alpha: 0.9, eps: 0.85 },
          texte: { decouverte: 'Change la peau du satellite : une peau sombre absorbe plus de soleil, une peau qui rayonne bien se refroidit mieux.', lycee: 'Règle l’absorptivité α (part du soleil absorbée) et l’émissivité ε (capacité à rayonner). Regarde les deux équilibres, au soleil et dans l’ombre, et la courbe d’un tour.', ingenieur: 'Nœud isotherme : α S A_s (1 + a F) + ε q_IR F A_s + Q_int = ε σ A T⁴, avec A_s = A/4. Au soleil, c’est surtout le rapport α/ε qui compte ; dans l’ombre, ε et Q_int.' } },
        { type: 'pari', q: 'Tu peins le satellite en blanc : α baisse beaucoup, ε reste presque le même. Au soleil, sa température…', ok: 0,
          options: [['baisse.', ''], ['monte : le blanc garde la chaleur.', 'Le blanc renvoie la lumière du Soleil : il en absorbe moins. Baisse α dans le schéma.'], ['ne change pas : seul le Soleil compte.', 'Le Soleil fournit le flux, la peau décide de la part absorbée : bouge α.']] },
        { type: 'revele', widget: 'thermalNode', params: { alpha: 0.9, eps: 0.85 }, titre: 'Un tour d’orbite',
          texte: { decouverte: 'Sur un tour, la température monte au soleil et descend dans l’ombre, sans atteindre les deux équilibres : le satellite n’en a pas le temps.', lycee: 'Sur un tour, la température va de {tMin} à {tMax}, loin des équilibres ({tHot} au soleil, {tCold} dans l’ombre) : le satellite met du temps à chauffer et à refroidir.', ingenieur: 'Constante de temps m c / (4 ε σ A T³) : {tau} avec les hypothèses H (un 1U en aluminium), pour un tour de {per}. La température oscille entre {tMin} et {tMax}.' } },
        { type: 'formule', widget: 'thermalNode', params: { alpha: 0.9, eps: 0.85 }, titre: 'L’équilibre d’un nœud',
          f: ['T = [(α S A_s (1 + a F) + ε q_IR F A_s + Q_int) / (ε σ A)]^¼', '<span class="ls-sep">avec</span>', 'α = ', { v: 'alpha', digits: 2 }, ', ε = ', { v: 'eps', digits: 2 }, ' : T soleil = ', { v: 'hotC', digits: 1, unite: '°C' }, ', T ombre = ', { v: 'coldC', digits: 1, unite: '°C' }],
          moteur: 'GLThermal.steady',
          texte: { decouverte: 'Ce qui entre (Soleil, Terre, électronique) égale ce qui sort (rayonnement) : c’est l’équilibre.', lycee: 'Le rayonnement émis croît comme T⁴ : doubler la chaleur reçue ne double pas la température, il la multiplie par environ 1,19 en kelvins.', ingenieur: 'Constantes : S = {S}, a = {alb}, q_IR = {qir}, F = {F} à cette altitude (approximation (R/(R+h))²), A = {A}. Domaine : un seul nœud, sans gradient interne, albédo au point subsolaire.' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Équilibre au soleil, α 0,9, ε 0,85, 1 W dissipé', calc: NODE(0.9, 0.85, 1, 'hot').calc, unite: '°C', digits: 1, tol: { abs: 1 } },
          { label: 'Équilibre dans l’ombre, mêmes valeurs', calc: NODE(0.9, 0.85, 1, 'cold').calc, unite: '°C', digits: 1, tol: { abs: 1 } },
          { label: 'Équilibre au soleil, peinture blanche α 0,2', calc: NODE(0.2, 0.85, 1, 'hot').calc, unite: '°C', digits: 1, tol: { abs: 1 } }] },
        { type: 'exercice', id: 'equilibre-soleil', enonce: 'Un CubeSat 1U à 500 km a une peau d’absorptivité 0,6 et d’émissivité 0,8, et dissipe 1 W. Avec le modèle à un nœud du site, quelle est sa température d’équilibre en plein soleil, en °C ?',
          reponse: { calc: { fn: 'GLNoeud.equilibriumC', args: [500, 0.6, 0.8, 1, 'hot'] }, unite: '°C', digits: 1, tol: { abs: 1.5 } },
          indices: [{ si: 'faux', texte: 'Additionne les puissances absorbées (Soleil, albédo, infrarouge de la Terre, dissipation), divise par ε σ A, prends la racine quatrième. Les constantes sont dans « D’où viennent les chiffres ? ». Si tu trouves près de 288, c’est une température en kelvins : retire 273,15.' }, { si: 'ordre', texte: 'Presque : as-tu oublié l’albédo, l’infrarouge de la Terre ou la dissipation interne ?' }] },
        { type: 'exercice', id: 'faces', enonce: 'Le modèle donne {tHot} en plein soleil et, sur un tour, de {tMin} à {tMax} (moyenne {tMean}). Les six faces mesurées vont de {fMin} à {fMax} (moyenne {fMean}). Quelle lecture tient ?',
          options: ['Le modèle à un nœud donne un ordre de grandeur : la moyenne sur un tour est proche de celle des faces, mais chaque face voit des flux différents.', 'Les capteurs de GaindéSat-1A sont faux, puisqu’ils ne donnent pas la valeur au soleil.', 'Le modèle oublie la chaleur de l’air autour du satellite.'], ok: 0,
          explication: 'À ces altitudes, l’air est bien trop rare pour échanger de la chaleur. L’équilibre au soleil suppose un soleil permanent ; sur une orbite, la température oscille plus bas. Un seul nœud ne peut pas dire pourquoi la face tournée vers le Soleil est plus chaude que celle tournée vers l’espace : il faut un modèle à plusieurs nœuds.' },
        { type: 'cheznous', texte: 'La balise de GaindéSat-1A du 23 août 2025 donne la température de ses six faces. Ce jour-là, en plein soleil, la face la plus chaude était à {fMax} et la plus froide à {fMin} : un écart que le modèle à un nœud ne peut pas donner. Les absorptivités et émissivités de ses faces ne sont pas publiées.',
          sources: ['satnogs', 'sunuground', 'nasa-earthfact', 'codata-sigma'], liens: [['Ouvrir le décodeur sur la température de la face +Z', 'sims/decodeur.html?byte=58']] },
        { type: 'studio', decision: 'dissipation' },
      ],
      decisions: [{ id: 'dissipation', champ: 'platformW', etiquette: 'Consommation de la plateforme', type: 'range', valeurs: { min: 0.2, max: 5, step: 0.1 }, unite: 'W', digits: 1, defaut: 1,
        question: 'Quelle consommation pour la plateforme ? Chaque watt consommé finit en chaleur : il réchauffe le satellite dans l’ombre, mais il faut le produire au soleil.',
        consequences: [{ label: 'Équilibre dans l’ombre d’un 1U (α 0,9 ; ε 0,85)', calc: { fn: 'GLNoeud.equilibriumC', args: [500, 0.9, 0.85, '$value', 'cold'] }, unite: '°C', digits: 0 },
          { label: 'Équilibre au soleil', calc: { fn: 'GLNoeud.equilibriumC', args: [500, 0.9, 0.85, '$value', 'hot'] }, unite: '°C', digits: 0 }],
        aussi: ['wings'], controles: ['energie'], gabarit: 'Plateforme à {value}, parce que…' }],
      sims: [{ href: 'sims/energie.html?h=500', label: 'Ouvrir Soleil et batterie à 500 km' }],
      annales: [], donnees: ['GL_BEACON'],
      glossaire: [['absorptivité α', 'Part de la lumière solaire qu’une surface absorbe, entre 0 et 1.'], ['émissivité ε', 'Capacité d’une surface à rayonner dans l’infrarouge, entre 0 et 1.'], ['albédo', 'Part de la lumière du Soleil renvoyée par la Terre.'], ['nœud', 'Un morceau du satellite supposé à une seule température.']],
      questionsOuvertes: ['Quelles absorptivités et émissivités pour les cellules solaires et les faces de GaindéSat-1A ? Elles ne sont pas publiées : il faudrait les fiches des fournisseurs.', 'Une batterie lithium-ion supporte mal le froid : quelle puissance de chauffage faudrait-il dans l’ombre, et pendant combien de minutes ?'],
      rappel: { q: 'Dans le vide, un satellite perd sa chaleur…', ok: 1, options: ['par l’air qui l’entoure', 'en rayonnant dans l’infrarouge', 'il ne la perd jamais'] },
      sources: ['satnogs', 'sunuground', 'nasa-earthfact', 'codata-sigma', 'tsi', 'cds'],
    },

    /* ============================================================== D11 */
    {
      id: 'adcs-pointage', code: 'D11', palier: 'D', filiere: 'BRD', etage: 'leo',
      titre: 'ADCS : savoir où l’on pointe',
      accroche: 'Un CubeSat sort de son déployeur en tournant sur lui-même. Avant de photographier le Sénégal, il doit s’arrêter, savoir où il regarde, puis viser.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 60,
      prerequis: [{ id: 'pixel-sol', force: 'conseille' }, { id: 'plus-haut-plus-lent', force: 'conseille' }],
      objectifs: ['Distinguer détermination et contrôle d’attitude, capteurs et actionneurs', 'Décrire l’amortissement de la rotation par la loi B-dot', 'Traduire une erreur de pointage en écart au sol et la comparer à la fauchée'],
      programme: [], statut: 'reel',
      vals: {
        geo1: { calc: { fn: 'GLAdcs.geolocationErrorKm', args: [500, 1] }, unite: 'km', digits: 1, label: 'Écart au sol pour 1° à 500 km' },
        swath: { calc: { fn: 'GLPointage.swathKm', args: [500, 5.5, 120, 1024] }, unite: 'km', digits: 1, label: 'Fauchée de la caméra par défaut de l’Atelier' },
        gsd: { calc: { fn: 'GLPhysics.gsd', args: [500, 5.5, 120] }, unite: 'm', digits: 1, label: 'Pixel au sol de cette caméra' },
        errMax: { calc: { fn: 'GLPointage.maxPointingErrDeg', args: [500, 5.5, 120, 1024] }, unite: '°', digits: 2, label: 'Erreur maximale pour garder la cible dans l’image' },
        tau: { calc: { fn: 'GLPointage.bdotTauS', args: [500], mul: 1 / 3600 }, unite: 'h', digits: 1, label: 'Constante de temps du B-dot (hypothèses H)' },
        t10: { calc: { fn: 'GLPointage.detumbleHours', args: [500] }, unite: 'h', digits: 1, label: 'Durée pour diviser la rotation par dix (H)' },
        o10: { calc: { fn: 'GLPointage.detumbleOrbits', args: [500] }, unite: 'tours', digits: 1, label: 'La même durée, en tours d’orbite' },
        bmu: { calc: { fn: 'GLPointage.fieldMicroT', args: [500, 15] }, unite: 'µT', digits: 0, label: 'Champ magnétique à 500 km, latitude de Dakar' },
      },
      moment: { date: '2024-08-16', texte: 'GaindéSat-1A est lâché sur son orbite avec d’autres petits satellites. Les sources publiques que nous avons ouvertes ne disent pas comment il contrôlait son orientation.', question: 'Comment un si petit satellite sait-il où il regarde ?', src: ['lancement'] },
      ecrans: [
        { type: 'manip', widget: 'tumble', params: { on: false, t: 0 },
          texte: { decouverte: 'Le satellite tourne en sortant de la fusée. Active le freinage magnétique et avance le temps.', lycee: 'Le B-dot mesure comment le champ magnétique de la Terre change vu du satellite, et fabrique un aimant qui s’oppose à la rotation. Avec les hypothèses du schéma, la rotation est divisée par dix en {t10}.', ingenieur: 'Loi B-dot : m = −k dB/dt, dipôle des magnétocoupleurs. Le couple m × B freine la rotation ; ordre de grandeur ω(t) = ω₀ exp(−t/τ), τ = I/(k B²) = {tau} avec un champ de {bmu}.' } },
        { type: 'pari', q: 'Le B-dot freine la rotation avec des magnétocoupleurs. Peut-il, à lui seul, pointer une caméra vers Dakar ?', ok: 2,
          options: [['Oui, il suffit de le laisser agir plus longtemps.', 'Le B-dot ne connaît que le champ magnétique : il arrête la rotation, il ne sait pas où est Dakar.'], ['Oui, si le satellite est assez bas.', 'L’altitude change la force du champ, pas ce que le B-dot sait.'], ['Non : il faut savoir où l’on pointe (capteurs) et un contrôle qui vise.', '']] },
        { type: 'revele', widget: 'pointingGround', params: { err: 0 }, titre: 'Une petite erreur là-haut, des kilomètres en bas',
          texte: { decouverte: 'Une petite erreur d’angle là-haut devient des kilomètres au sol. Trop grande, la cible sort de la photo.', lycee: 'Écart au sol ≈ altitude × tan(erreur). À l’altitude de l’Atelier, un degré donne déjà {geo1}, pour une fauchée de {swath}.', ingenieur: 'Budget de pointage : erreurs de détermination (capteurs solaires, magnétomètre, gyromètres), de contrôle (roues, magnétocoupleurs) et d’alignement de la caméra s’additionnent. Ici, leur somme doit rester sous {errMax}.' } },
        { type: 'formule', widget: 'pointingGround', params: { err: 1 }, titre: 'De l’angle à l’écart au sol',
          f: ['Δx = h × tan ε', '<span class="ls-sep">avec</span>', 'ε = ', { v: 'err', digits: 2, unite: '°' }, ' : Δx = ', { v: 'geolocKm', digits: 1, unite: 'km' }, ' ; fauchée ', { v: 'swathKm', digits: 1, unite: 'km' }],
          moteur: 'GLAdcs.geolocationErrorKm',
          texte: { decouverte: 'Plus le satellite est haut, plus la même erreur d’angle s’étale au sol.', lycee: 'La cible visée au centre reste dans l’image tant que Δx ne dépasse pas la moitié de la fauchée.', ingenieur: 'ε_max = arctan(fauchée / (2 × altitude)) = {errMax}. Domaine : visée proche de la verticale, sol plat sous le satellite.' } },
        { type: 'exemple', fade: [0, 1, 2], etapes: [
          { label: 'Écart au sol pour 1° à 500 km', calc: { fn: 'GLAdcs.geolocationErrorKm', args: [500, 1] }, unite: 'km', digits: 2, tol: { rel: 0.02 } },
          { label: 'Pixel au sol (5,5 µm, focale 120 mm)', calc: { fn: 'GLPhysics.gsd', args: [500, 5.5, 120] }, unite: 'm', digits: 1, tol: { rel: 0.02 } },
          { label: 'Fauchée avec 1 024 pixels par ligne', calc: { fn: 'GLPointage.swathKm', args: [500, 5.5, 120, 1024] }, unite: 'km', digits: 1, tol: { rel: 0.02 } },
          { label: 'Erreur de pointage maximale', calc: { fn: 'GLPointage.maxPointingErrDeg', args: [500, 5.5, 120, 1024] }, unite: '°', digits: 2, tol: { abs: 0.03 } }] },
        { type: 'exercice', id: 'ecart1', enonce: 'Un satellite à 500 km vise avec une erreur de 1°. À quelle distance de sa cible tombe le centre de l’image, en kilomètres ?',
          reponse: { calc: { fn: 'GLAdcs.geolocationErrorKm', args: [500, 1] }, unite: 'km', digits: 2, tol: { rel: 0.02 } },
          indices: [{ si: 'faux', texte: 'Δx = h × tan ε. Vérifie que ta calculatrice est en degrés.' }] },
        { type: 'exercice', id: 'errmax', enonce: 'Une caméra a des cellules de 5,5 µm, une focale de 120 mm et 1024 pixels par ligne. À 500 km, quelle erreur de pointage maximale, en degrés, garde dans l’image une cible visée au centre ?',
          reponse: { calc: { fn: 'GLPointage.maxPointingErrDeg', args: [500, 5.5, 120, 1024] }, unite: '°', digits: 2, tol: { abs: 0.05 } },
          indices: [{ si: 'faux', texte: 'Fauchée = nombre de pixels × pixel au sol. La cible reste dans l’image tant que l’écart au sol ne dépasse pas la moitié de la fauchée : ε = arctan(fauchée / (2 × altitude)). Une réponse deux fois trop grande vient de la fauchée entière.' }, { si: 'ordre', texte: 'Presque : refais le pixel au sol, altitude × taille de cellule ÷ focale, en mètres.' }] },
        { type: 'cheznous', texte: 'Le contrôle d’attitude de GaindéSat-1A n’est pas décrit dans les sources publiques que nous avons ouvertes : on ne sait pas s’il pointait ou s’il tournait librement. Pour une mission qui photographie le Sénégal, ce choix décide de la caméra, de l’énergie et de la masse.',
          sources: ['lancement', 'igrf-13'] },
        { type: 'studio', decision: 'fauchee' },
      ],
      decisions: [{ id: 'fauchee', champ: 'payload.px', etiquette: 'Pixels par ligne', type: 'choice', valeurs: [512, 1024, 2048, 4096], unite: 'pixels', defaut: 1024,
        question: 'Combien de pixels par ligne pour ta caméra ? Une fauchée plus large pardonne une plus grande erreur de pointage, mais chaque image pèse plus lourd.',
        consequences: [{ label: 'Fauchée à 500 km (5,5 µm, focale 120 mm)', calc: { fn: 'GLPointage.swathKm', args: [500, 5.5, 120, '$value'] }, unite: 'km', digits: 1 },
          { label: 'Erreur de pointage maximale', calc: { fn: 'GLPointage.maxPointingErrDeg', args: [500, 5.5, 120, '$value'] }, unite: '°', digits: 2 }],
        aussi: ['payload.focalMm'], controles: ['image', 'donnees'], gabarit: '{value} par ligne, parce que…' }],
      sims: [{ href: 'atelier.html', label: 'Ouvrir l’Atelier à côté' }],
      annales: [], donnees: [],
      glossaire: [['attitude', 'L’orientation du satellite dans l’espace.'], ['détermination', 'Mesurer l’attitude avec des capteurs : Soleil, champ magnétique, étoiles, gyromètres.'], ['magnétocoupleur', 'Bobine qui fait un aimant ; avec le champ terrestre, elle crée un couple.'], ['roue de réaction', 'Volant qu’on accélère ou freine pour faire tourner le satellite dans l’autre sens.'], ['fauchée', 'Largeur au sol couverte par une ligne d’image.']],
      questionsOuvertes: ['Quel système de contrôle d’attitude avait GaindéSat-1A ? Aucune source publique ouverte ne le dit.', 'Un satellite de collecte de données, sans caméra, a-t-il besoin de pointer ? Que demande son antenne ?'],
      rappel: { q: 'La loi B-dot sert d’abord à…', ok: 1, options: ['viser une ville précise', 'arrêter la rotation du satellite', 'monter en altitude'] },
      sources: ['lancement', 'igrf-13'],
    },

    /* ============================================================== D13 */
    {
      id: 'chaine-image', code: 'D13', palier: 'D', filiere: 'OBS', etage: 'sol',
      titre: 'Chaîne de traitement d’une image : du capteur au produit',
      accroche: 'Un satellite ne livre pas une carte : il livre des nombres. Entre le capteur et la surface d’un lac mesurée en kilomètres carrés, chaque étape ajoute une hypothèse.',
      niveaux: ['universite', 'ingenieur'], dureeMin: 45,
      prerequis: [{ id: 'pixel-sol', force: 'conseille' }, { id: 'ndvi', force: 'conseille' }],
      objectifs: ['Nommer les niveaux de produit : brut, étalonné, géoréférencé, réflectance au sommet de l’atmosphère, réflectance de surface, produit dérivé', 'Construire un masque d’eau par seuil et en voir les limites', 'Mesurer une surface avec son incertitude de bord'],
      programme: [], statut: 'reel',
      vals: {
        n: Object.assign(WS(OCT, 1, 'n'), { fmt: 'int', label: 'Pixels d’eau, lac de Guiers, 21/10/2024' }),
        edge: Object.assign(WS(OCT, 1, 'edge'), { fmt: 'int', label: 'Pixels d’eau au bord' }),
        km2: Object.assign(WS(OCT, 1, 'km2'), { unite: 'km²', digits: 0, label: 'Surface d’eau mesurée' }),
        err: Object.assign(WS(OCT, 1, 'errKm2'), { unite: 'km²', digits: 0, label: 'Incertitude (moitié des pixels de bord)' }),
        pxKm2: Object.assign(WS(OCT, 1, 'pixelKm2'), { unite: 'km²', digits: 3, label: 'Surface moyenne d’un pixel' }),
        pxKm: Object.assign(WS(OCT, 1, 'pixelKm'), { unite: 'km', digits: 2, label: 'Côté moyen d’un pixel' }),
        km2May: Object.assign(WS(MAI, 1, 'km2'), { unite: 'km²', digits: 0, label: 'Surface d’eau trouvée le 10/05/2024' }),
        km2x3: Object.assign(WS(OCT, 3, 'km2'), { unite: 'km²', digits: 0, label: 'Surface avec des pixels trois fois plus grands' }),
        err3: Object.assign(WS(OCT, 3, 'errKm2'), { unite: 'km²', digits: 0, label: 'Incertitude avec ces gros pixels' }),
      },
      moment: { date: '2024-10-21', texte: 'Pendant la crue du fleuve Sénégal, le radiomètre VIIRS photographie le nord du pays. Sur l’image en fausses couleurs publiée par la NASA, le lac de Guiers est d’un bleu franc.', question: 'Combien de kilomètres carrés d’eau, et à combien près ?', src: ['gibs', 'crue-2024'], scene: { widget: 'waterMask', params: { date: '2024-10-21', level: 'image' } } },
      ecrans: [
        { type: 'manip', widget: 'waterMask', params: { date: OCT, level: 'image' }, titre: 'De l’image à la mesure',
          consigne: 'Passe de l’image au masque d’eau, puis à la surface. Regarde où tu es dans la chaîne de traitement.',
          texte: { decouverte: 'Le satellite donne une image. Un programme décide, pixel par pixel : eau ou pas eau. On compte ensuite les pixels.', lycee: 'L’image est déjà un produit : une réflectance corrigée, posée sur une grille de longitudes et de latitudes. Le masque vient d’un seuil sur les couleurs ; la surface, de la somme des pixels d’eau.', ingenieur: 'Chaîne : comptes bruts, étalonnage radiométrique, géoréférencement, réflectance au sommet de l’atmosphère, correction atmosphérique, produit dérivé. On part ici d’une réflectance corrigée de VIIRS (bandes M11, I2, I1), réduite pour l’affichage à des pixels de {pxKm} de côté.' } },
        { type: 'pari', q: 'Le même seuil, appliqué à l’image du 10 mai 2024, en saison sèche, trouve dans le cadre du lac…', ok: 2,
          options: [['une surface un peu plus petite.', 'Regarde l’écran suivant : en mai, le seuil ne reconnaît pas l’eau du lac.'], ['la même surface : un lac ne bouge pas.', 'Le niveau d’un lac change avec les saisons ; mais ici, c’est surtout le seuil qui se trompe.'], ['aucun pixel d’eau.', '']] },
        { type: 'revele', widget: 'waterMask', params: { date: MAI, level: 'image', dates: [MAI, OCT], revealTo: 'mask' }, titre: 'Un seuil n’est pas la vérité',
          sources: ['guiers-rfi-2023'],
          texte: { decouverte: 'Le 10 mai, le programme ne trouve aucun pixel d’eau. Le lac n’a pas disparu : c’est une réserve d’eau de Dakar. C’est le programme qui se trompe.', lycee: 'Le 10 mai, le seuil compte {km2May} d’eau dans le cadre. Le lac n’a pas disparu : il fournit une grande part de l’eau potable de Dakar. Ses pixels, plus sombres et moins bleus en saison sèche, ne passent pas le seuil réglé pour l’eau libre.', ingenieur: 'Erreur d’omission totale le 10 mai ({km2May}) avec le même seuil. Causes possibles, non vérifiées : eau peu profonde ou couverte de plantes, autre éclairage. Un masque se valide : mesures de terrain, autre capteur, ou seuil réglé par date.' } },
        { type: 'formule', widget: 'waterMask', params: { date: OCT, level: 'surface', agg: true }, titre: 'Compter les pixels, et le bord',
          f: ['S = N × a ± N_bord × a / 2', '<span class="ls-sep">avec</span>', 'N = ', { v: 'n', digits: 0 }, ', a = ', { v: 'pixelKm2', digits: 3, unite: 'km²' }, ' : S = ', { v: 'km2', digits: 0, unite: 'km²' }, ' ± ', { v: 'errKm2', digits: 0, unite: 'km²' }],
          moteur: 'GLImageChain.waterStats',
          texte: { decouverte: 'Au bord du lac, un pixel est à moitié dans l’eau : on ne sait pas s’il compte.', lycee: 'Les pixels du bord sont en partie dans l’eau, en partie sur la rive : on compte la moitié de leur surface comme incertitude. Regroupe les pixels : la surface bouge peu, l’incertitude grandit.', ingenieur: 'δS ≈ N_bord × a / 2 : borne simple, rive supposée en moyenne au milieu du pixel. Avec des pixels trois fois plus grands : {km2x3} ± {err3}. L’incertitude de bord croît comme la taille du pixel.' } },
        { type: 'exemple', fade: [0, 2, 3], etapes: [
          { label: 'Pixels d’eau dans le cadre, 21/10/2024', calc: WS(OCT, 1, 'n').calc, digits: 0 },
          { label: 'Surface moyenne d’un pixel', calc: WS(OCT, 1, 'pixelKm2').calc, unite: 'km²', digits: 3 },
          { label: 'Surface d’eau', calc: WS(OCT, 1, 'km2').calc, unite: 'km²', digits: 0, tol: { rel: 0.02 } },
          { label: 'Pixels de bord', calc: WS(OCT, 1, 'edge').calc, digits: 0 },
          { label: 'Incertitude', calc: WS(OCT, 1, 'errKm2').calc, unite: 'km²', digits: 0, tol: { rel: 0.05 } }] },
        { type: 'exercice', id: 'surface-guiers', enonce: 'Le masque du 21 octobre 2024 compte {n} pixels d’eau dans le cadre du lac de Guiers, chacun de {pxKm2} en moyenne. Quelle surface d’eau mesure-t-il, en km² ?',
          reponse: { calc: WS(OCT, 1, 'km2').calc, unite: 'km²', digits: 0, tol: { rel: 0.02 } },
          indices: [{ si: 'faux', texte: 'Surface = nombre de pixels × surface d’un pixel.' }] },
        { type: 'exercice', id: 'incertitude-guiers', enonce: 'Parmi ces pixels, {edge} touchent la rive. En comptant la moitié de leur surface comme incertitude, quelle est l’incertitude sur la surface, en km² ?',
          reponse: { calc: WS(OCT, 1, 'errKm2').calc, unite: 'km²', digits: 0, tol: { rel: 0.05 } },
          indices: [{ si: 'faux', texte: 'Incertitude = pixels de bord × surface d’un pixel ÷ 2. Une réponse deux fois trop grande : tu n’as pas divisé par deux.' }, { si: 'ordre', texte: 'Presque : prends la surface moyenne d’un pixel donnée dans l’énoncé précédent.' }] },
        { type: 'exercice', id: 'produit', enonce: 'Tu veux comparer la surface du lac entre mai et octobre. De quoi as-tu besoin ?',
          options: ['De deux images en réflectance de surface et d’un même masque, validé sur les deux dates.', 'Des comptes bruts du capteur, sans correction : ce sont les vraies données.', 'D’une seule image, la plus nette.'], ok: 0,
          explication: 'Les comptes bruts dépendent du capteur et de l’atmosphère du jour : on ne compare pas deux dates avec eux. Un produit de niveau supérieur (réflectance de surface) rend les dates comparables ; le masque doit encore être validé sur chacune, comme le montre l’échec de mai.' },
        { type: 'cheznous', texte: 'Le lac de Guiers fournit une grande part de l’eau potable de Dakar, et GaindéSat-1A y a recueilli des données environnementales. Des mesures prises au sol sont ce qui permet de valider un produit vu de l’espace. Les images Sentinel-2 sont publiées par niveaux : 1C en réflectance au sommet de l’atmosphère avec masque de nuages, 2A en réflectance de surface.',
          sources: ['guiers-rfi-2023', 'fin-mission', 's2-processing', 'gibs'], liens: [['Ouvrir la Carte du Sénégal', 'carte.html']] },
        { type: 'studio', decision: 'images-jour' },
      ],
      decisions: [{ id: 'images-jour', champ: 'payload.imagesPerDay', etiquette: 'Images par jour', type: 'range', valeurs: { min: 1, max: 20, step: 1 }, unite: 'images', defaut: 4,
        question: 'Combien d’images par jour ta caméra doit-elle descendre ? Un masque d’eau calculé à bord pèse bien moins que l’image, mais personne ne peut plus le vérifier au sol.',
        consequences: [{ label: 'Images brutes par jour (1 024 × 1 024 pixels, 3 bandes, 8 bits)', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', imagesPerDay: '$value', px: 1024, bands: 3, bits: 8 }] }, mul: 1e-6, unite: 'Mo', digits: 1 },
          { label: 'Masques d’eau seuls (1 bit par pixel)', calc: { fn: 'GLMission.payloadBytesPerDay', args: [{ type: 'camera', imagesPerDay: '$value', px: 1024, bands: 1, bits: 1 }] }, mul: 1e-6, unite: 'Mo', digits: 2 }],
        aussi: ['payload.bands', 'payload.bits'], controles: ['donnees'], gabarit: '{value} par jour, parce que…' }],
      sims: [{ href: 'carte.html', label: 'Ouvrir la Carte du Sénégal' }],
      annales: [], donnees: ['GL_ENQ_PIX', 'GL_EO'],
      glossaire: [['niveau de produit', 'Étape de traitement d’une image, du brut (0) au produit dérivé.'], ['réflectance', 'Part de la lumière reçue qu’une surface renvoie, entre 0 et 1.'], ['masque', 'Image de 0 et de 1 : par exemple, eau ou pas eau.'], ['validation', 'Comparer un produit à une mesure indépendante, souvent prise au sol.']],
      questionsOuvertes: ['Pourquoi le seuil ne reconnaît-il pas le lac de Guiers le 10 mai 2024 ? Il faudrait une image Sentinel-2 du même jour et une visite au lac.', 'Que doit livrer un satellite sénégalais à la DGPRE : des images, des masques, ou des surfaces avec leur incertitude ?'],
      rappel: { q: 'Pour comparer deux dates, on préfère…', ok: 2, options: ['les comptes bruts du capteur', 'l’image la plus nette', 'des réflectances de surface traitées de la même façon'] },
      sources: ['gibs', 'crue-2024', 'guiers-rfi-2023', 'fin-mission', 's2-processing'],
    },
  ];

  typo(COURS);
  // consequences carry mul at their own level (lesson.js multiplies only inside calc): move it into the calc
  for (const c of COURS) for (const d of c.decisions || []) for (const q of d.consequences || []) if (q.mul) { q.calc = Object.assign({}, q.calc, { mul: q.mul }); delete q.mul; }
  const G = root.GL_COURS || (root.GL_COURS = { version: 7, paliers: [], filieres: [], cours: [] });
  for (const c of COURS) if (!G.cours.some(x => x.id === c.id)) G.cours.push(c);
  G.parts = Object.assign(G.parts || {}, { d2: COURS.map(c => c.id) });
  if (typeof module === 'object' && module.exports) module.exports = { cours: COURS, fixTypo };
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
