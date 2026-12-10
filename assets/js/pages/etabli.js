/* SenSpaceLab — L’Établi: the list of experiments (etabli.html) and one experiment sheet (experience.html?id=…).
 * Needs: js/core/physics.js, data/defis.js, js/core/etabli.js, data/etabli.js.
 * Student measures are stored on this device only, localStorage 'senspacelab.etabli':
 *   { [experimentId]: { v: { field: value }, t: ISO date, r: short result text } }
 */
(function () {
  'use strict';
  const D = window.GL_ETABLI, DF = window.GL_DEFIS, E = window.GLEtabli, P = window.GLPhysics;
  if (!D || !E) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const fr = (x, d = 1) => Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const NB = ' ';

  /* ---------------------------------------------------------------- storage */
  function load() { try { return JSON.parse(localStorage.getItem(D.KEY)) || {}; } catch (e) { return {}; } }
  function save(all) { try { localStorage.setItem(D.KEY, JSON.stringify(all)); } catch (e) { /* private mode: keep in memory */ } }

  const etageOf = x => (DF && DF.byId[x.defi]) ? DF.byId[x.defi].etage : '';
  const etageName = id => { const e = DF && DF.etages.find(z => z.id === id); return e ? `${e.nom} (${e.alt})` : ''; };
  const defiTitle = x => (DF && DF.byId[x.defi]) ? DF.byId[x.defi].titre : x.defi;
  const num = (i, n = 2) => String(i + 1).padStart(n, '0');
  const DUREES = [['tout', 'Toutes'], ['court', '10 min ou moins'], ['moyen', '15 à 40 min'], ['long', '1 h et plus']];
  const dureeBucket = m => m <= 10 ? 'court' : m <= 40 ? 'moyen' : 'long';
  function printWith(cls, pageCss) {
    const st = document.createElement('style'); st.textContent = pageCss; document.head.appendChild(st);
    document.documentElement.classList.add(cls);
    const done = () => { document.documentElement.classList.remove(cls); st.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500); // some browsers never fire afterprint
  }

  /* ================================================================= etabli.html */
  const listEl = $('[data-et-list]');
  if (listEl) {
    const store = load();
    listEl.innerHTML = D.list.map((x, i) => {
      const done = store[x.id];
      return `<article class="et-pl et-${x.format}" id="${x.id}" data-duree="${dureeBucket(x.duree)}" data-etage="${etageOf(x)}">
        <a class="et-pl-link" href="experience.html?id=${x.id}">
          <div class="et-pl-fig">${x.fig}</div>
          <div class="et-pl-txt">
            <h2>${x.titre}</h2>
            <p>${x.question}</p>
          </div>
          <dl class="et-cart">
            <div><dt>Planche</dt><dd class="data">${num(i)}</dd></div>
            <div><dt>Durée</dt><dd>${x.dureeTxt.replace(/ \(.*$/, '')}</dd></div>
            <div><dt>Lieu</dt><dd>${x.lieu}</dd></div>
            <div><dt>Étage</dt><dd>${etageName(etageOf(x))}</dd></div>
            ${x.securite ? '<div class="et-cart-s"><dt>Sécurité</dt><dd>consignes à lire d’abord</dd></div>' : ''}
            ${done ? `<div class="et-cart-m"><dt>Ta mesure</dt><dd>${esc(done.r || 'notée')}</dd></div>` : ''}
          </dl>
        </a>
      </article>`;
    }).join('');

    // filters
    const fd = $('[data-et-fduree]'), fe = $('[data-et-fetage]'), count = $('[data-et-count]');
    fd.innerHTML = DUREES.map(([v, l], i) => `<label><input type="radio" name="duree" value="${v}"${i ? '' : ' checked'}><span>${l}</span></label>`).join('');
    const used = new Set(D.list.map(etageOf));
    fe.innerHTML = '<option value="tout">Tous les étages</option>' + (DF ? DF.etages.filter(e => used.has(e.id)).map(e => `<option value="${e.id}">${e.alt} · ${e.nom}</option>`).join('') : '');
    function apply() {
      const d = ($('input[name=duree]:checked', fd) || {}).value || 'tout', e = fe.value;
      let n = 0;
      $$('.et-pl', listEl).forEach(el => {
        const ok = (d === 'tout' || el.dataset.duree === d) && (e === 'tout' || el.dataset.etage === e);
        el.hidden = !ok; if (ok) n++;
      });
      count.textContent = n === 0 ? 'Aucune expérience pour ces filtres.' : n === 1 ? '1 expérience' : `${n} expériences`;
    }
    fd.addEventListener('change', apply); fe.addEventListener('change', apply); apply();

    // passport (A5, printed)
    const pp = $('[data-et-passport]');
    if (pp) {
      pp.innerHTML = D.list.map((x, i) => {
        const m = store[x.id];
        return `<li class="pp-box"><span class="data">${num(i)}</span><b>${x.titre}</b>
          <span class="pp-stamp" aria-hidden="true">tampon</span>
          <span class="pp-line">Mesure${NB}: ${m ? esc(m.r || '') : ''}</span>
          <span class="pp-line">Date${NB}: ${m ? new Date(m.t).toLocaleDateString('fr-FR') : ''}</span></li>`;
      }).join('');
      $('[data-et-print-passport]').addEventListener('click', () => printWith('print-passport', '@page { size: A5 portrait; margin: 8mm; }'));
    }
  }

  /* ================================================================= experience.html */
  const expEl = $('[data-et-exp]');
  if (!expEl) return;
  const id = new URLSearchParams(location.search).get('id');
  const x = D.byId[id];
  if (!x) {
    expEl.innerHTML = `<div class="wrap et-missing"><h1>Expérience introuvable</h1><p>Cette adresse ne correspond à aucune expérience. <a class="link" href="etabli.html">Retour à l’Établi</a></p></div>`;
    return;
  }
  const idx = D.list.indexOf(x);
  document.title = `${x.titre.replace(/&nbsp;/g, ' ')} · L’Établi · SenSpaceLab`;
  const villeOpts = D.villes.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  const field = f => {
    const fid = `f-${f.id}`, unit = f.unit ? `<span class="et-unit">${f.unit}</span>` : '';
    let input;
    if (f.type === 'select') input = `<select id="${fid}" name="${f.id}"><option value="">choisis…</option>${f.options.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`;
    else if (f.type === 'ville') input = `<select id="${fid}" name="${f.id}">${villeOpts}</select>`;
    else if (f.type === 'date') input = `<input id="${fid}" name="${f.id}" type="date">`;
    else if (f.type === 'text') input = `<input id="${fid}" name="${f.id}" type="text" maxlength="24" autocomplete="off">`;
    else input = `<input id="${fid}" name="${f.id}" type="number" inputmode="decimal" min="${f.min}" max="${f.max}" step="${f.step}">`;
    return `<div class="et-field"><label for="${fid}">${f.label}</label><div class="et-in">${input}${unit}</div></div>`;
  };
  const defi = DF && DF.byId[x.defi];

  expEl.innerHTML = `
  <header class="et-head wrap">
    <p class="et-crumbs no-print"><a href="etabli.html">L’Établi</a> <span aria-hidden="true">/</span> planche ${num(idx)}</p>
    <h1>${x.titre}</h1>
    <p class="et-q">${x.question}</p>
    <dl class="et-meta">
      <div><dt>Durée</dt><dd>${x.dureeTxt}</dd></div>
      <div><dt>Lieu</dt><dd>${x.lieu}</dd></div>
      <div><dt>Étage</dt><dd>${etageName(etageOf(x))}</dd></div>
      <div><dt>Défi</dt><dd><a class="link" href="defi.html?id=${x.defi}">${defi ? defi.titre : x.defi}</a></dd></div>
    </dl>
    <div class="et-actions no-print">
      <button class="btn" type="button" data-et-print>Imprimer la fiche A4</button>
      <a class="btn btn-line" href="defi.html?id=${x.defi}">Faire le défi sur l’écran</a>
    </div>
  </header>
  ${x.securite ? `<section class="et-safety wrap" aria-labelledby="h-sec"><h2 id="h-sec">Sécurité, à lire avant de commencer</h2><ul>${x.securite.map(s => `<li>${s}</li>`).join('')}</ul></section>` : ''}
  <div class="et-body wrap">
    <div class="et-col">
      <figure class="et-main-fig">${x.fig}<figcaption>Planche ${num(idx)}, vue d’ensemble. Dessin sans échelle sauf les cotes.</figcaption></figure>
      <section aria-labelledby="h-mat"><h2 id="h-mat">Matériel</h2><ul class="et-mat">${x.materiel.map(m => `<li>${m}</li>`).join('')}</ul><p class="et-small">Tout se trouve à la maison ou au marché.</p></section>
      <section aria-labelledby="h-et"><h2 id="h-et">Étapes</h2><ol class="et-steps">${x.etapes.map(s => `<li><p>${s.t}</p>${s.fig ? `<div class="et-step-fig">${s.fig}</div>` : ''}</li>`).join('')}</ol></section>
    </div>
    <div class="et-col">
      <section class="et-mes" aria-labelledby="h-mes">
        <h2 id="h-mes">Ta mesure</h2>
        <p class="et-small">${x.mesure.intro} Elle reste sur cet appareil.</p>
        <form data-et-form novalidate>${x.mesure.fields.map(field).join('')}
          <div class="et-form-act no-print"><button class="btn" type="submit">Comparer avec le calcul</button><button class="btn btn-line" type="button" data-et-clear>Effacer</button></div>
        </form>
        <div class="et-res" data-et-res aria-live="polite"></div>
      </section>
      <section aria-labelledby="h-passe"><h2 id="h-passe">Ce qui se passe</h2><p>${x.passe}</p></section>
      <section class="et-planb" aria-labelledby="h-pb"><h2 id="h-pb">Plan B à la craie, pour la classe</h2><p>${x.planB}</p></section>
      ${x.sources.length ? `<section class="et-src" aria-labelledby="h-src"><h2 id="h-src">Sources</h2><ul>${x.sources.map(([l, u]) => `<li>${l}<br><a href="${u}" rel="noopener">${u}</a></li>`).join('')}</ul><p>Les autres nombres sont calculés par le site (formules testées).</p></section>` : '<section class="et-src"><p>Les nombres de cette fiche sont calculés par le site (formules testées).</p></section>'}
    </div>
  </div>
  <nav class="et-nextprev wrap no-print" aria-label="Autres expériences">
    ${idx > 0 ? `<a href="experience.html?id=${D.list[idx - 1].id}">Planche ${num(idx - 1)}${NB}: ${D.list[idx - 1].titre}</a>` : '<span></span>'}
    ${idx < D.list.length - 1 ? `<a href="experience.html?id=${D.list[idx + 1].id}">Planche ${num(idx + 1)}${NB}: ${D.list[idx + 1].titre}</a>` : ''}
  </nav>
  <p class="et-printfoot">SenSpaceLab · L’Établi · planche ${num(idx)} · fiche imprimée, défi sur l’écran${NB}: defi.html?id=${x.defi}. Projet éducatif indépendant, sans lien officiel avec l’ASES ni le programme SENSAT.</p>`;

  $('[data-et-print]').addEventListener('click', () => printWith('print-sheet', '@page { size: A4 portrait; margin: 12mm; }'));

  /* ---------------------------------------------------------------- comparisons */
  const form = $('[data-et-form]'), res = $('[data-et-res]');
  const villeById = v => D.villes.find(z => z[0] === v) || D.villes[0];
  const isNum = v => v !== '' && v != null && isFinite(+v);
  // a scale with two ticks (the student’s value, the computed value) and the gap as a dimension line
  function scale(a, b, unit, la, lb, d = 1) {
    const lo = Math.min(a, b, 0), hi = Math.max(a, b) * 1.15 || 1, X = v => 16 + (v - lo) / (hi - lo) * 288;
    const xa = X(a), xb = X(b);
    return `<svg class="fig et-scale" viewBox="0 0 320 74" role="img" aria-label="${la} ${fr(a, d)} ${unit}, ${lb} ${fr(b, d)} ${unit}">
      <line x1="16" y1="40" x2="304" y2="40"/>${[0, .25, .5, .75, 1].map(t => `<line x1="${16 + t * 288}" y1="36" x2="${16 + t * 288}" y2="44" class="k"/>`).join('')}
      <line x1="${xa}" y1="26" x2="${xa}" y2="54" class="me"/><text x="${xa}" y="18" text-anchor="middle" class="me">${la}</text>
      <line x1="${xb}" y1="26" x2="${xb}" y2="54" class="calc"/><text x="${xb}" y="68" text-anchor="middle" class="calc">${lb}</text>
    </svg>`;
  }
  const row = (k, v, c = '') => `<tr${c ? ` class="${c}"` : ''}><th scope="row">${k}</th><td class="data">${v}</td></tr>`;
  const verdict = (ok, t) => `<p class="et-verdict ${ok === true ? 'ok' : ok === false ? 'ko' : ''}"><b>${ok === true ? 'Ça colle.' : ok === false ? 'Ça ne colle pas encore.' : 'À toi de juger.'}</b> ${t}</p>`;
  const need = t => ({ html: `<p class="et-small">${t}</p>`, r: '' });

  const COMPARE = {
    ballon(v) {
      if (!isNum(v.tour)) return need('Tape le tour de ton ballon.');
      const s = E.ballScale(+v.tour);
      let h = `<table class="et-tab">${row('Diamètre de ton ballon', `${fr(s.dCm)} cm`)}${row('ISS (400 km)', `${fr(s.issMm)} mm de la surface`, 'calc')}${row('Satellite de la télé', `${fr(s.geoCm, 0)} cm`, 'calc')}${row('Lune', `${fr(s.moonM)} m`, 'calc')}</table>`;
      if (isNum(v.pari)) {
        const p = +v.pari, c = s.issMm / 10;
        h += scale(p, c, 'cm', 'ton pari', 'calcul', 2) + verdict(Math.abs(p - c) < 1, Math.abs(p - c) < 1 ? 'Ton pari était juste&nbsp;: l’ISS est collée au ballon.' : `Ton pari est ${fr(p / c, 0)} fois trop loin. L’espace est bien plus proche qu’on ne l’imagine.`);
      }
      return { html: h, r: `ballon Ø ${fr(s.dCm)} cm, ISS à ${fr(s.issMm)} mm` };
    },
    gnomon(v) {
      const [, vn, lat, lon] = villeById(v.ville);
      const date = v.date ? new Date(v.date + 'T12:00:00Z') : new Date();
      const noon = Math.round(E.solarNoonUTC(lon, date)), hh = Math.floor(noon / 60), mm = noon % 60;
      const zd = E.zenithDates(lat, date.getUTCFullYear()).map(d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }));
      const info = `<table class="et-tab">${row(`Midi solaire à ${vn} ce jour-là`, `${hh} h ${String(mm).padStart(2, '0')} (heure du Sénégal)`, 'calc')}${row('Soleil au zénith cette année', zd.length ? zd.join(' et ') : 'jamais', 'calc')}${isNum(v.baton) ? row(`Ombre attendue pour ton bâton à ${vn}`, (s => s.dir === 'aucune' ? 'aucune' : `${fr(s.length)} cm vers le ${s.dir}`)(E.noonShadow(lat, date, +v.baton)), 'calc') : ''}</table>`;
      if (!isNum(v.baton) || !isNum(v.ombre) || !v.dir) return { html: info + '<p class="et-small">Tape aussi le bâton, l’ombre et sa direction pour calculer ta latitude.</p>', r: '' };
      const r = E.latitudeFromShadow(+v.baton, +v.ombre, v.dir, date), err = r.lat - lat;
      return {
        html: info + `<table class="et-tab">${row('Hauteur du Soleil à midi', `${fr(r.elev)}°`)}${row('Déclinaison du Soleil ce jour', `${fr(r.dec)}°`, 'calc')}${row('Ta latitude mesurée', `${fr(r.lat, 2)}° ${r.lat >= 0 ? 'N' : 'S'}`, 'me')}${row(`Latitude de ${vn}`, `${fr(lat, 2)}° N`, 'calc')}</table>` +
          scale(r.lat, lat, '°', 'toi', vn, 2) + verdict(Math.abs(err) <= 1, `Écart${NB}: ${fr(Math.abs(err), 2)}°${Math.abs(err) <= 1 ? ', soit environ ' + fr(Math.abs(err) * 111, 0) + ' km sur le terrain.' : '. Vérifie la verticale du bâton et la marque la plus courte.'}`),
        r: `latitude ${fr(r.lat, 1)}° (${vn} ${fr(lat, 1)}°)`,
      };
    },
    bouteille(v) {
      if (!isNum(v.h)) return need('Tape la hauteur de chute.');
      const t = E.fallTime(+v.h);
      const ok = v.vu === 'arrete' ? true : v.vu === 'coule' ? false : null;
      return {
        html: `<table class="et-tab">${row('Durée de la chute (calcul, sans air)', `${fr(t, 2)} s`, 'calc')}</table>` +
          verdict(ok, ok === true ? 'L’eau s’arrête&nbsp;: bouteille et eau tombent ensemble.' : ok === false ? `Recommence de plus haut et filme&nbsp;: tu n’as que ${fr(t, 2)}${NB}s pour regarder. Si l’eau coulait encore, la bouteille a peut-être été lancée vers le bas.` : `Tu n’as que ${fr(t, 2)}${NB}s pour voir&nbsp;: filme au ralenti, ou lâche de plus haut.`),
        r: v.vu === 'arrete' ? 'l’eau s’arrête' : v.vu === 'coule' ? 'l’eau coule' : `chute de ${fr(+v.h)} m`,
      };
    },
    ecrou(v) {
      let h = '';
      if (v.part) h += verdict(v.part === 'droit', v.part === 'droit' ? 'Il part tout droit, le long de la tangente.' : 'Regarde les deux marques de craie&nbsp;: l’écrou part le long de la tangente, tout droit, dans la direction qu’il avait au moment du lâcher.');
      if (isNum(v.r) && isNum(v.n)) {
        const s = E.circleSpeed(+v.r, +v.n, 10), sat = P.circularSpeed(400) * 1000;
        h += `<table class="et-tab">${row('Vitesse de ton écrou', `${fr(s)} m/s`, 'me')}${row('Vitesse de l’ISS (calcul)', `${fr(sat, 0)} m/s`, 'calc')}${row('Rapport', `${fr(sat / s, 0)} fois plus vite`, 'calc')}</table>`;
        return { html: h, r: `${v.part === 'droit' ? 'tout droit, ' : ''}${fr(s)} m/s` };
      }
      return { html: h || '<p class="et-small">Choisis ce que tu as vu.</p>', r: v.part === 'droit' ? 'parti tout droit' : '' };
    },
    ficelle(v) {
      if (![v.l1, v.n1, v.l2, v.n2].every(isNum) || +v.l1 === +v.l2) return need('Tape les deux longueurs (différentes) et les deux nombres de tours.');
      const r = E.periodExponent(+v.l1, +v.n1, +v.l2, +v.n2, 10);
      return {
        html: `<table class="et-tab">${row('Un tour, ficelle courte', `${fr(r.T1, 2)} s`, 'me')}${row('Un tour, ficelle longue', `${fr(r.T2, 2)} s`, 'me')}${row('Ton exposant k (T ∝ L<sup>k</sup>)', fr(r.k, 2), 'me')}${row('Main qui tire pareil', fr(E.K_SAME_PULL, 1), 'calc')}${row('Satellites (Kepler)', fr(E.K_KEPLER, 1), 'calc')}</table>` +
          scale(r.k, E.K_SAME_PULL, '', 'toi', 'même traction', 2) +
          verdict(r.slower, r.slower ? 'Plus long, plus lent&nbsp;: comme les satellites, mais moins marqué, car ta main tire pareil alors que la Terre tire moins fort sur un satellite lointain.' : 'Avec la ficelle longue, tu as fait plus de tours&nbsp;: tu as sans doute tiré plus fort. Recommence en gardant le même geste.'),
        r: `k = ${fr(r.k, 2)}`,
      };
    },
    cellule(v) {
      if (![v.d, v.r, v.tour, v.noir].every(isNum) || +v.tour <= 0) return need('Tape le diamètre, le rayon du tour et les deux durées.');
      const fm = +v.noir / +v.tour, fmod = E.shadowFraction(+v.d / 2, +v.r), f5 = P.eclipseFraction(500), T5 = P.period(500) / 60;
      return {
        html: `<table class="et-tab">${row('Part du tour dans l’ombre, mesurée', `${fr(fm * 100, 0)} %`, 'me')}${row('Même maquette, calcul', `${fr(fmod * 100, 0)} %`, 'calc')}${row('Satellite à 500 km', `${fr(f5 * 100, 0)} % : ${fr(f5 * T5, 0)} min sur ${fr(T5, 0)}`, 'calc')}${row('Ta maquette ressemble à une orbite à', `${fr(Math.max(0, (+v.r / (+v.d / 2) - 1)) * P.C.R_EARTH, 0)} km`, 'calc')}</table>` +
          scale(fm * 100, fmod * 100, '%', 'toi', 'calcul', 0) + verdict(Math.abs(fm - fmod) <= 0.06, Math.abs(fm - fmod) <= 0.06 ? 'Ta mesure tombe sur le calcul.' : 'Vérifie que la calculatrice tourne à vitesse régulière, et que le Soleil est bien derrière toi.'),
        r: `${fr(fm * 100, 0)} % d’ombre (calcul ${fr(fmod * 100, 0)} %)`,
      };
    },
    'fusee-eau'(v) {
      if (!isNum(v.t)) return need('Tape le temps de vol.');
      const h = E.apogeeFromFlight(+v.t), lim = E.psiToBar(50);
      let out = `<table class="et-tab">${row('Hauteur estimée (sans compter l’air)', `${fr(h)} m`, 'me')}${row('Cahier des charges', '20 m', 'calc')}</table>` + scale(h, 20, 'm', 'ta fusée', '20 m', 1) +
        verdict(h >= 20, h >= 20 ? 'Objectif atteint. L’air freine la fusée&nbsp;: la vraie hauteur est un peu plus basse que l’estimation.' : 'Pas encore 20 m. Essaie un autre volume d’eau ou de meilleurs ailerons, pas plus de pression.');
      if (isNum(v.p) && +v.p > lim) out += `<p class="et-warn">Tu as noté ${fr(+v.p)} bar&nbsp;: c’est plus que les ${fr(lim)} bar recommandés. Baisse la pression.</p>`;
      return { html: out, r: `environ ${fr(h, 0)} m` };
    },
    'radio-alu'(v) {
      if (!isNum(v.f)) return need('Tape la fréquence de ta station.');
      const l = E.wavelength(+v.f);
      const ok = v.son === 'coupe' || v.son === 'baisse' ? true : v.son === 'pareil' ? false : null;
      return {
        html: `<table class="et-tab">${row('Longueur d’onde de ta station', `${fr(l, 2)} m`, 'calc')}${row('Antenne quart d’onde pour cette station', `${fr(l / 4 * 100, 0)} cm`, 'calc')}</table>` +
          verdict(ok, ok === true ? 'Le métal arrête l’onde&nbsp;: c’est une cage de Faraday.' : ok === false ? `Il reste sans doute un trou. Une fente de quelques centimètres ne suffit pas à laisser passer une onde de ${fr(l, 1)}${NB}m… mais une ouverture le long de l’antenne, si.` : 'Note ce que tu entends quand la radio est bien emballée.'),
        r: v.son === 'coupe' ? 'le son s’arrête' : v.son === 'baisse' ? 'le son baisse' : v.son === 'pareil' ? 'le son continue' : `${fr(+v.f)} MHz`,
      };
    },
    'lampe-binaire'(v) {
      const word = (v.mot || '').trim();
      if (!word) return need('Tape le mot à envoyer.');
      const bits = E.textToBits(word), n = bits.length * 8;
      let h = `<p class="et-bits data" aria-label="Le mot en binaire">${bits.map((b, i) => `<span><small>${esc([...new TextEncoder().encode(word)].length === word.length ? word[i] : '')}</small>${b}</span>`).join('')}</p>`;
      h += `<table class="et-tab">${row('Bits à envoyer', `${n}`, 'calc')}`;
      if (isNum(v.t) && +v.t > 0) {
        const rate = E.bitRate(n, +v.t), t158 = E.sendTime(158, rate);
        h += row('Ton débit', `${fr(rate, 2)} bit/s`, 'me') + row('Une balise de GaindéSat-1A (158 octets) à ce débit', t158 > 3600 ? `${fr(t158 / 3600)} h` : `${fr(t158 / 60)} min`, 'calc');
        if (isNum(v.err)) h += row('Taux d’erreur', `${fr(+v.err / n * 100, 0)} %`, 'me');
        h += '</table>';
        return { html: h, r: `« ${esc(word)} » à ${fr(rate, 2)} bit/s` };
      }
      return { html: h + '</table>', r: '' };
    },
    feuille(v) {
      if (!isNum(v.h)) return need('Tape la hauteur de lâcher.');
      const t = E.fallTime(+v.h);
      let h = `<table class="et-tab">${row('Chute sans air (calcul)', `${fr(t, 2)} s`, 'calc')}${isNum(v.tb) && +v.tb > 0 ? row('Ta boule', `${fr(+v.tb, 2)} s`, 'me') : ''}${isNum(v.tf) && +v.tf > 0 ? row('Ta feuille', `${fr(+v.tf, 2)} s`, 'me') : ''}</table>`;
      if (isNum(v.tf) && +v.tf > 0) h += scale(+v.tf, t, 's', 'feuille', 'sans air', 2);
      if (v.premier) h += verdict(v.premier === 'boule', v.premier === 'boule' ? 'La boule arrive d’abord&nbsp;: l’air freine surtout la feuille à plat.' : 'Recommence en lâchant exactement en même temps, les deux à la même hauteur.');
      return { html: h, r: v.premier === 'boule' ? 'la boule d’abord' : `lâcher à ${fr(+v.h)} m` };
    },
    ficelles(v) {
      if (![v.L, v.da, v.db, v.dc].every(isNum)) return need('Tape L et les trois distances.');
      const L = +v.L, p = E.yardPosition(L, +v.da, +v.db, +v.dc);
      let h = `<table class="et-tab">${row('Position calculée, le long de AB', `${fr(p.x, 2)} m`, 'calc')}${row('Position calculée, le long de AC', `${fr(p.y, 2)} m`, 'calc')}${row('Désaccord entre les trois ficelles', `${fr(p.rms * 100, 0)} cm`, 'calc')}`;
      let r = `objet à (${fr(p.x)} ; ${fr(p.y)}) m`;
      if (isNum(v.x) && isNum(v.y)) {
        const e = Math.hypot(p.x - +v.x, p.y - +v.y);
        h += row('Écart avec la vraie position', `${fr(e * 100, 0)} cm`, 'me') + '</table>' + verdict(e <= 0.5, e <= 0.5 ? 'Moins de 50 cm d’erreur avec trois ficelles.' : 'Vérifie l’angle droit en A et que les ficelles sont bien tendues.');
        r += `, erreur ${fr(e * 100, 0)} cm`;
      } else h += '</table>';
      // map of the yard
      const k = 200 / Math.max(L, p.x, p.y, 1) * 0.85, X = q => 30 + q * k, Y = q => 220 - q * k;
      h += `<svg class="fig et-yard" viewBox="0 0 260 240" role="img" aria-label="Plan du terrain : piquets A, B, C et position calculée.">
        <circle cx="${X(0)}" cy="${Y(0)}" r="4"/><text x="${X(0) - 8}" y="${Y(0) + 14}">A</text><circle cx="${X(L)}" cy="${Y(0)}" r="4"/><text x="${X(L)}" y="${Y(0) + 14}">B</text><circle cx="${X(0)}" cy="${Y(L)}" r="4"/><text x="${X(0) - 14}" y="${Y(L)}">C</text>
        ${[[0, 0, +v.da], [L, 0, +v.db], [0, L, +v.dc]].map(([a, b, d]) => `<circle cx="${X(a)}" cy="${Y(b)}" r="${(d * k).toFixed(1)}" class="k d"/>`).join('')}
        <circle cx="${X(p.x)}" cy="${Y(p.y)}" r="5" class="calc"/>${isNum(v.x) && isNum(v.y) ? `<circle cx="${X(+v.x)}" cy="${Y(+v.y)}" r="5" class="me"/>` : ''}</svg>`;
      return { html: h, r };
    },
    parabole(v) {
      const [, vn, lat, lon] = villeById(v.ville);
      let h = '', r = '';
      if (isNum(v.sat)) {
        const g = E.geoLook(lat, lon, +v.sat);
        h += `<table class="et-tab">${row(`Satellite à ${fr(+v.sat)}°, vu de ${vn}`, g.el < 0 ? 'sous l’horizon' : `hauteur ${fr(g.el)}°, direction ${fr(g.az, 0)}°`, 'calc')}${isNum(v.el) ? row('Ta mesure', `${fr(+v.el)}°`, 'me') + row('Écart (angle de décalage de l’assiette)', `${fr(g.el - +v.el)}°`, 'calc') : ''}</table>`;
        if (isNum(v.el) && g.el > 0) h += scale(+v.el, g.el, '°', 'toi', 'calcul', 1);
        r = isNum(v.el) ? `${fr(+v.el)}° mesuré, ${fr(g.el)}° calculé` : '';
      }
      if (isNum(v.el)) {
        const both = E.geoLongitudesForElevation(lat, lon, +v.el);
        const lonTxt = l => `${fr(Math.abs(l))}° ${l < 0 ? 'ouest' : 'est'}`;
        if (!both.length) h += '<p class="et-small">Aucun satellite géostationnaire n’est vu aussi haut depuis ta ville&nbsp;: c’est sans doute une parabole décalée (offset).</p>';
        else {
          const looks = both.map(l => [l, E.geoLook(lat, lon, l).az]);
          let best = looks;
          if (isNum(v.az)) best = [looks.slice().sort((a, b) => Math.abs(a[1] - +v.az) - Math.abs(b[1] - +v.az))[0]];
          h += `<table class="et-tab">${best.map(([l, az]) => row(`Si l’assiette n’était pas décalée, elle viserait`, `${lonTxt(l)} (direction ${fr(az, 0)}°)`, 'calc')).join('')}${row('Plus haut possible depuis ' + vn, `${fr(E.geoLook(lat, lon, lon).el)}° plein sud`, 'calc')}</table>`;
          if (!r) r = `${fr(+v.el)}° vers ${isNum(v.az) ? fr(+v.az, 0) + '°' : 'le sud'}`;
        }
      }
      return h ? { html: h, r } : need('Tape ton angle mesuré, ou la longitude du satellite.');
    },
  };

  const values = () => Object.fromEntries(x.mesure.fields.map(f => [f.id, (form.elements[f.id] || {}).value]));
  function show(persist) {
    const v = values();
    const out = COMPARE[x.id](v);
    res.innerHTML = out.html;
    if (persist) {
      const all = load();
      all[x.id] = { v, t: new Date().toISOString(), r: out.r || (all[x.id] && all[x.id].r) || '' };
      save(all);
    }
  }
  // restore
  const saved = load()[x.id];
  const dateF = form.elements.date; if (dateF) dateF.value = new Date().toISOString().slice(0, 10);
  if (saved && saved.v) { for (const [k, val] of Object.entries(saved.v)) if (form.elements[k] && val != null && val !== '') form.elements[k].value = val; show(false); }
  if (!saved && x.id === 'gnomon') show(false); // shows the solar noon of the day before any measure
  form.addEventListener('submit', e => { e.preventDefault(); show(true); });
  $('[data-et-clear]').addEventListener('click', () => {
    form.reset(); if (dateF) dateF.value = new Date().toISOString().slice(0, 10); res.innerHTML = '';
    const all = load(); delete all[x.id]; save(all);
  });
})();
