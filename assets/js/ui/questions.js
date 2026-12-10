/* SenSpaceLab — home: "one question, you play". Twelve questions; each opens a real tool of the site inside the page
 * (?embed=1), gives one goal, then one check question (the answer shows the consequence, not just "wrong"),
 * then a two-line explanation. A sim challenge done in the frame is reported by progress.js (postMessage).
 * Progress on this device: localStorage 'senspacelab.q' = { cur, got: { id: 1 } }. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('[data-qx]'); if (!app) return;

  const Q = [
    { id: 'tombe', q: 'Pourquoi un satellite ne tombe-t-il pas ?', src: 'sims/canon-newton.html', ch: ['canon', 'orbit'],
      goal: 'Tire le boulet depuis la montagne, au-dessus de Dakar. Trouve la vitesse qui lui fait faire <b>le tour complet de la Terre</b>.',
      ask: 'Ton boulet fait le tour de la Terre. Que se passe-t-il vraiment ?',
      opts: [['La Terre ne l’attire plus, il est trop haut.', 'Non : à 500 km, la Terre l’attire encore avec 86 % de la force qu’au sol. Sans attraction, il partirait tout droit dans l’espace.'],
        ['Il tombe sans arrêt, mais il va si vite à l’horizontale que le sol courbe s’éloigne sous lui.', ''],
        ['Il flotte parce qu’il n’y a plus d’air.', 'Non : sans air, il tomberait quand même. Essaie une vitesse plus faible : le boulet retombe, avec ou sans air.']], ok: 1,
      why: 'Un satellite est un objet qui <b>tombe en permanence</b>. Vers 7,9 km/s à l’horizontale, la Terre se courbe sous lui aussi vite qu’il tombe : il ne touche jamais le sol. C’est une orbite.',
      more: ['Cours : la gravitation', 'cours.html#gravitation'] },
    { id: 'immobile', q: 'Pourquoi le satellite de la télé reste-t-il au même endroit dans le ciel ?', src: 'sims/kepler.html', ch: ['kepler', 'geo'],
      goal: 'Monte le satellite A jusqu’à ce qu’il fasse <b>un tour en un jour</b>, en même temps que la Terre.',
      ask: 'Plus un satellite est haut…',
      opts: [['plus il fait le tour vite.', 'Regarde A quand tu le montes : son tour dure de plus en plus longtemps, pas de moins en moins.'],
        ['plus il met de temps pour faire un tour.', ''],
        ['plus rien ne change : un tour dure toujours 93 minutes.', 'Non : 93 minutes, c’est à environ 430 km. Monte A : la durée du tour change.']], ok: 1,
      why: 'Loin de la Terre, la gravité est plus faible et le chemin plus long : le tour dure plus longtemps. À <b>35 786 km</b>, il dure un jour. Le satellite tourne avec la Terre et semble immobile : la parabole n’a pas besoin de bouger.',
      more: ['Cours : les lois de Kepler', 'cours.html#kepler'] },
    { id: 'fusee', q: 'Pourquoi faut-il une fusée énorme pour un satellite d’un kilo ?', src: 'sims/fusee.html', ch: ['fusee', 'deux'],
      goal: 'Mets ton satellite en orbite <b>avec deux étages</b>.',
      ask: 'Pourquoi les fusées ont-elles plusieurs étages ?',
      opts: [['Pour emporter plusieurs satellites.', 'Non : même avec un seul satellite on sépare les étages. Compare un étage et deux étages dans l’expérience.'],
        ['Pour lâcher les réservoirs vides et ne plus pousser de poids inutile.', ''],
        ['Parce qu’un moteur ne peut pas être grand.', 'Non : certains moteurs sont énormes. Le problème est le poids des réservoirs vides qu’on garde avec soi.']], ok: 1,
      why: 'Pour rester en orbite, il faut environ 7,8 km/s. Presque toute la masse d’une fusée est du carburant. En larguant les réservoirs vides, l’étage suivant n’a plus à les pousser : il va beaucoup plus vite avec le même carburant.',
      more: ['Cours : la fusée', 'cours.html#fusee'] },
    { id: 'nuit', q: 'D’où vient l’énergie d’un satellite quand il est dans l’ombre de la Terre ?', src: 'sims/energie.html', ch: ['energie', 'eclipse'],
      goal: 'Règle les panneaux et la batterie pour que ton satellite <b>survive aux passages dans l’ombre</b>.',
      ask: 'Dans l’ombre de la Terre, ton satellite…',
      opts: [['s’éteint complètement et se rallume au soleil.', 'Non : son ordinateur doit rester allumé, sinon il perd le contrôle. Regarde la courbe de la batterie dans l’ombre.'],
        ['vit sur sa batterie, rechargée par les panneaux au soleil.', ''],
        ['reçoit son énergie depuis le sol, par radio.', 'Non : une onde radio venue du sol apporte beaucoup trop peu d’énergie. Tout vient du Soleil.']], ok: 1,
      why: 'À 500 km, un satellite passe environ <b>36 minutes dans l’ombre</b> à chaque tour. Au soleil, ses panneaux le font marcher et rechargent la batterie ; dans l’ombre, la batterie prend le relais.',
      more: ['Cours : l’énergie à bord', 'cours.html#energie'] },
    { id: 'antenne', q: 'Comment entendre un satellite avec une petite antenne sur un toit ?', src: 'sims/signal.html', ch: ['signal', 'seuil'],
      goal: 'Trouve <b>la hauteur minimale dans le ciel</b> où le message de GaindéSat-1A arrive encore.',
      ask: 'Quand le satellite est bas sur l’horizon, le signal est plus faible parce que…',
      opts: [['le satellite est beaucoup plus loin de toi.', ''],
        ['le satellite émet moins fort quand il est bas.', 'Non : il émet toujours avec la même puissance, environ 1 watt. Regarde la distance affichée quand tu le baisses.'],
        ['la nuit tombe.', 'Non : le jour et la nuit ne changent rien à une onde radio de ce type. Regarde la distance.']], ok: 0,
      why: 'Près de l’horizon, le satellite peut être <b>cinq fois plus loin</b> qu’au-dessus de ta tête, et le signal s’affaiblit avec le carré de la distance. Il faut donc attendre qu’il monte assez haut dans le ciel.',
      more: ['Cours : les ondes radio', 'cours.html#ondes'] },
    { id: 'gps', q: 'Comment ton téléphone sait-il où tu es ?', src: 'sims/gps.html', ch: ['gps', 'trois'],
      goal: 'Avec trois distances, <b>retrouve le téléphone</b> sur la carte du Sénégal.',
      ask: 'Ce que le GPS mesure vraiment, c’est…',
      opts: [['la direction d’où vient chaque satellite.', 'Non : ton téléphone ne sait pas d’où vient le signal. Il sait seulement quand il a été envoyé.'],
        ['le temps mis par le signal de chaque satellite pour arriver.', ''],
        ['une photo du sol prise d’en haut.', 'Non : les satellites GPS ne photographient rien. Ils envoient l’heure, c’est tout.']], ok: 1,
      why: 'Chaque satellite envoie l’heure exacte. Le retard du signal multiplié par la vitesse de la lumière donne une <b>distance</b>. Trois distances suffisent pour te placer ; un quatrième satellite corrige l’horloge du téléphone.',
      more: ['Cours : le GPS', 'cours.html#gps'] },
    { id: 'message', q: 'Que disait le vrai message de GaindéSat-1A ?', src: 'sims/decodeur.html', ch: ['decodeur', 'nom'],
      goal: 'Dans les octets reçus le 23 août 2025, <b>trouve le nom caché</b> du satellite.',
      ask: 'Dans la trame, un octet comme « 47 » (en hexadécimal) représente…',
      opts: [['toujours une lettre.', 'Pas toujours : 47 code bien la lettre G, mais d’autres octets sont des mesures, comme la tension de la batterie.'],
        ['un nombre de 0 à 255, écrit avec 8 bits.', ''],
        ['un morceau d’image.', 'Non : ce message-là ne contient pas d’image. Ce sont des nombres et des lettres.']], ok: 1,
      why: 'Un satellite envoie des <b>octets</b> : 8 bits, un nombre de 0 à 255. Selon leur place dans la trame, ils codent des lettres (G, A, I, N, D…) ou des mesures, comme la tension de la batterie.',
      more: ['Cours : le numérique', 'cours.html#numerique'] },
    { id: 'passage', q: 'Quand GaindéSat-1A passait-il au-dessus de chez toi ?', src: 'sims/gaindesat.html', ch: ['gaindesat', 'pass'],
      goal: 'Choisis ta ville et <b>regarde-le passer</b> à plus de 10° au-dessus de l’horizon.',
      ask: 'Combien de fois par jour passait-il au-dessus de Dakar ?',
      opts: [['Une seule fois, toujours à midi.', 'Non : rejoue une journée entière en accéléré et compte les passages.'],
        ['Environ quatre fois, une dizaine de minutes à chaque fois.', ''],
        ['Il restait toujours au-dessus du Sénégal.', 'Non : ça, c’est un satellite géostationnaire, à 35 786 km. GaindéSat-1A tournait à environ 430 km.']], ok: 1,
      why: 'Il faisait le tour de la Terre en <b>93 minutes</b>, mais la Terre tourne en dessous de lui. Il ne survolait Dakar qu’environ quatre fois par jour, une dizaine de minutes : c’était le temps de parler avec la station au sol.',
      more: ['Cours : les orbites réelles', 'cours.html#orbites-reelles'] },
    { id: 'pluies', q: 'Comment voit-on arriver la saison des pluies depuis l’espace ?', src: 'observer.html#vegetation-ndvi', ch: null,
      goal: 'Sur la carte de la végétation, <b>compare mai et septembre</b> dans le Ferlo, au nord-est de Touba.',
      ask: 'Entre mai et septembre, l’indice de végétation (NDVI) du Ferlo…',
      opts: [['baisse : la chaleur brûle les plantes.', 'Clique sur mai puis sur septembre : la carte devient plus verte, pas moins.'],
        ['monte : les plantes ont poussé avec les pluies.', ''],
        ['ne change pas : le désert reste le désert.', 'Clique sur mai puis sur septembre : la différence est très nette.']], ok: 1,
      why: 'Les plantes renvoient beaucoup de lumière infrarouge. En comparant le rouge et l’infrarouge, le satellite calcule le NDVI : dans le Ferlo, il passe de <b>0,17 en mai à 0,50 en septembre</b>. L’hivernage se voit depuis l’espace.',
      more: ['Cours : la télédétection', 'cours.html#teledetection'] },
    { id: 'peche', q: 'Comment un satellite peut-il aider les pêcheurs ?', src: 'observer.html?usage=navires-invisibles', ch: null,
      goal: 'En bas de la carte, cherche <b>combien de satellites radar</b> il faut pour revoir la zone de pêche toutes les 6 heures.',
      ask: 'Combien de satellites comme Sentinel-1 faudrait-il ?',
      opts: [['Un seul suffit.', 'Avec un seul, on revoit le même endroit tous les 12 jours environ. Fais glisser le curseur.'],
        ['Environ 12.', 'Avec 12, on revoit la zone une fois par jour. Pour toutes les 6 heures, il en faut beaucoup plus.'],
        ['Au moins 48.', '']], ok: 2,
      why: 'Un gros satellite radar revoit le même endroit tous les 12 jours. Pour surveiller la mer <b>plusieurs fois par jour</b>, il faut des dizaines de satellites : c’est l’intérêt de petits satellites en constellation, comme celle que prépare l’ASES.',
      more: ['Observer : tous les usages', 'observer.html'] },
    { id: 'senegal', q: 'À quoi ressemblait le premier satellite du Sénégal ?', src: 'missions.html?m=gaindesat-1a', ch: null,
      goal: 'Ouvre la fiche de <b>GaindéSat-1A</b> et regarde son orbite autour de la Terre.',
      ask: 'GaindéSat-1A était…',
      opts: [['un cube d’environ 10 cm, lancé le 16 août 2024.', ''],
        ['aussi grand qu’un bus, comme la station spatiale.', 'Non : regarde la fiche technique, c’est un CubeSat « 1U ».'],
        ['toujours en orbite aujourd’hui.', 'Non : regarde ses dates. Il est rentré dans l’atmosphère le 21 janvier 2026.']], ok: 0,
      why: 'GaindéSat-1A était un <b>CubeSat de 10 cm</b>, construit par des ingénieurs sénégalais formés à Montpellier. Il a tourné 17 mois avant de brûler dans l’atmosphère. GaindéSat-1B a été annoncé pour 2026.',
      more: ['Le Sénégal et l’espace', 'senegal-spatial.html'] },
    { id: 'toi', q: 'Et toi, quel satellite construirais-tu pour le Sénégal ?', src: 'atelier.html', ch: null,
      goal: 'Choisis un besoin du pays, puis règle ton satellite étape par étape jusqu’à ce que <b>ta mission tienne</b>.',
      ask: null, why: 'Tu as utilisé tout ce que tu as compris : l’orbite, l’énergie, la radio. Les ingénieurs de GaindéSat ont suivi les mêmes étapes. Imprime ta fiche et montre-la à ton professeur.',
      more: ['Métiers et formations', 'metiers.html'] },
  ];

  const KEY = 'senspacelab.q';
  let st = { cur: 0, got: {} };
  try { st = Object.assign(st, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* */ } };
  const fromUrl = new URLSearchParams(location.search).get('q');
  if (fromUrl && Q.some(x => x.id === fromUrl)) st.cur = Q.findIndex(x => x.id === fromUrl);

  const frame = $('[data-qx-frame]', app), dots = $('[data-qx-dots]', app), goal = $('[data-qx-goal]', app), check = $('[data-qx-check]', app);
  dots.innerHTML = Q.map((x, i) => `<li><button type="button" data-i="${i}" aria-label="Question ${i + 1} : ${x.q.replace(/"/g, '&quot;')}" title="${x.q.replace(/"/g, '&quot;')}">${i + 1}</button></li>`).join('');
  let played = false, phase = 'play';

  function render() {
    const x = Q[st.cur];
    $('[data-qx-n]', app).textContent = 'Question ' + (st.cur + 1);
    $('[data-qx-q]', app).textContent = x.q;
    dots.querySelectorAll('button').forEach((b, i) => { b.classList.toggle('got', !!st.got[Q[i].id]); b.setAttribute('aria-current', i === st.cur ? 'step' : 'false'); });
    // the dots slide sideways on a phone: keep the current one in view (no page scroll, only the row)
    const cur = dots.querySelectorAll('button')[st.cur];
    if (cur && dots.scrollWidth > dots.clientWidth) dots.scrollLeft = Math.max(0, cur.parentElement.offsetLeft - dots.offsetLeft - (dots.clientWidth - cur.offsetWidth) / 2);
    $('[data-qx-prev]', app).disabled = st.cur === 0;
    $('[data-qx-next]', app).disabled = st.cur === Q.length - 1;
    goalBox();
    checkBox();
  }
  function goalBox() {
    const x = Q[st.cur];
    goal.innerHTML = `<p class="qx-lbl">Ton défi</p><p class="qx-goal-t">${x.goal}</p>` +
      (x.ch ? `<p class="qx-state ${played ? 'ok' : ''}">${played ? '<svg width="18" height="18" aria-hidden="true"><use href="#i-check"/></svg>Réussi' : 'Joue dans l’expérience ci-dessous'}</p>` : '<p class="qx-state">Explore l’outil ci-dessous</p>');
  }
  function checkBox() {
    const x = Q[st.cur];
    if (!x.ask) { // last question: no check, just the ending
      const n = Q.filter(q => st.got[q.id]).length + (st.got[x.id] ? 0 : 1);
      check.innerHTML = `<p class="qx-lbl">Pour finir</p><p class="qx-why">${x.why}</p>` + (n >= Q.length
        ? `<form class="qx-certf" data-qx-certf><label>Ton nom pour l’attestation <input name="n" maxlength="60" autocomplete="name" required value="${(st.name || '').replace(/"/g, '&quot;')}"></label><button class="btn btn-sm" type="submit"><svg width="18" height="18" aria-hidden="true"><use href="#i-print"/></svg>Imprimer mon attestation</button></form>`
        : `<p class="qx-wait">Réponds aux ${Q.length - n} question${Q.length - n > 1 ? 's' : ''} restante${Q.length - n > 1 ? 's' : ''} (pastilles blanches en haut) pour imprimer ton attestation.</p>`) + `<p class="qx-after"><a class="link" href="${x.more[1]}">${x.more[0]}</a> <a class="link" href="labo.html">Toutes les expériences</a></p>`;
      if (!st.got[x.id]) { st.got[x.id] = 1; save(); }
      return;
    }
    if (phase === 'play') {
      check.innerHTML = `<p class="qx-lbl">Ensuite</p><p class="qx-wait">${played ? 'Bravo. Vérifie maintenant ce que tu as compris.' : 'Quand tu auras essayé, une question te permettra de vérifier ce que tu as compris.'}</p><button class="btn ${played ? '' : 'btn-line'} btn-sm" type="button" data-qx-go>Vérifier ce que j’ai compris</button>`;
      return;
    }
    if (phase === 'got') {
      check.innerHTML = `<p class="qx-lbl qx-ok"><svg width="18" height="18" aria-hidden="true"><use href="#i-check"/></svg>C’est ça</p><p class="qx-why">${x.why}</p><p class="qx-after"><button class="btn btn-sm" type="button" data-qx-nextq>Question suivante <svg width="18" height="18" aria-hidden="true"><use href="#i-arrow"/></svg></button><a class="link" href="${x.more[1]}">${x.more[0]}</a></p>`;
      return;
    }
    check.innerHTML = `<p class="qx-lbl">Vérifie</p><p class="qx-ask">${x.ask}</p><div class="qx-opts">${x.opts.map((o, i) => `<button type="button" data-opt="${i}">${o[0]}</button>`).join('')}</div><p class="qx-fb" data-qx-fb hidden></p>`;
  }
  function go(i) {
    st.cur = Math.max(0, Math.min(Q.length - 1, i)); save();
    played = !!st.got[Q[st.cur].id]; phase = st.got[Q[st.cur].id] ? 'got' : 'play';
    const url = Q[st.cur].src.replace(/(#|$)/, (m) => (Q[st.cur].src.includes('?') ? '&' : '?') + 'embed=1' + m);
    frame.src = url;
    frame.title = 'Expérience : ' + Q[st.cur].q;
    render();
  }
  app.addEventListener('click', e => {
    const d = e.target.closest('[data-i]'); if (d) return go(+d.dataset.i);
    if (e.target.closest('[data-qx-prev]')) return go(st.cur - 1);
    if (e.target.closest('[data-qx-next]') || e.target.closest('[data-qx-nextq]')) return go(st.cur + 1);
    if (e.target.closest('[data-qx-go]')) { phase = 'quiz'; checkBox(); const b = check.querySelector('[data-opt]'); if (b) b.focus(); return; }
    const o = e.target.closest('[data-opt]');
    if (o) {
      const x = Q[st.cur], i = +o.dataset.opt;
      if (i === x.ok) { st.got[x.id] = 1; save(); phase = 'got'; render(); const n = check.querySelector('[data-qx-nextq]'); if (n) n.focus(); }
      else { o.classList.add('no'); o.disabled = true; const fb = $('[data-qx-fb]', check); fb.hidden = false; fb.textContent = x.opts[i][1]; }
    }
  });
  app.addEventListener('submit', e => {
    const f = e.target.closest('[data-qx-certf]'); if (!f) return; e.preventDefault();
    st.name = f.n.value.trim(); save();
    const c = $('[data-qx-cert]'); $('[data-qc-name]', c).textContent = st.name;
    $('[data-qc-list]', c).innerHTML = Q.map(q => '<li>' + q.q.replace(/</g, '&lt;') + '</li>').join('');
    $('[data-qc-date]', c).textContent = 'Le ' + new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    print();
  });
  addEventListener('message', e => {
    const m = e.data; const x = Q[st.cur];
    if (!m || m.gl !== 'challenge' || !x.ch || m.sim !== x.ch[0]) return;
    if (m.ch === x.ch[1] || !played) { played = true; goalBox(); if (phase === 'play') checkBox(); }
  });
  go(st.cur);
})();
