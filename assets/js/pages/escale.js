/* SenSpaceLab — Escale page (escale.html?id=…): a dated sky event seen from Senegal.
 * Data: window.GL_ESCALES (data/escales.js). Computation: window.GLEclipse (js/core/eclipse.js, unit-tested).
 * Renders: city picker, countdown, facts, a simplified sky drawing with a time slider, the city table with
 * sources, the bet "why not every month", the pinhole sheet (printable on its own).
 */
(function () {
  'use strict';
  const root = document.querySelector('[data-escale]');
  const DATA = window.GL_ESCALES, E = window.GLEclipse;
  if (!root || !DATA || !E) return;

  const $ = s => root.querySelector(s);
  const NB = ' ';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fr = (x, d = 0) => {
    const s = Number(x).toFixed(d).replace('.', ',');
    const [i, f] = s.split(',');
    return i.replace(/\B(?=(\d{3})+(?!\d))/g, NB) + (f ? ',' + f : '');
  };
  const hm = s => E.fmtHM(E.hmsToMin(s)).replace(/ /g, NB);
  const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

  /* ---------------------------------------------------------- which escale */
  const params = new URLSearchParams(location.search);
  const askedId = params.get('id');
  const EV = DATA.byId[askedId] || DATA.list[0];
  if (askedId && !DATA.byId[askedId]) $('[data-esc-missing]').hidden = false;

  /* derived numbers for every city (all computed here, from the sourced inputs) */
  const CITIES = EV.villes.map(v => {
    const c1 = E.hmsToMin(v.c1), max = E.hmsToMin(v.max), c4 = E.hmsToMin(v.c4);
    const pts = [[c1, v.c1Alt], [max, v.maxAlt], [c4, v.c4Alt]];
    const sunset = E.sunsetMin(pts);
    return { ...v, t: { c1, max, c4 }, pts, sunset, setsBefore: sunset < c4, obsc: E.obscuration(v.mag, v.k) };
  });
  const byCity = Object.fromEntries(CITIES.map(c => [c.id, c]));
  let city = byCity[params.get('ville')] || byCity[store.get('senspacelab.escale.ville')] || byCity[EV.villeParDefaut] || CITIES[0];

  const [Y, M, D] = EV.date.split('-').map(Number);
  const utcAt = min => Date.UTC(Y, M - 1, D, 0, 0, 0) + Math.round(min * 60000);

  /* ---------------------------------------------------------- city picker */
  const sel = $('[data-city]');
  sel.innerHTML = CITIES.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join('');
  sel.addEventListener('change', () => { city = byCity[sel.value]; store.set('senspacelab.escale.ville', city.id); renderCity(); });

  /* ---------------------------------------------------------- countdown */
  const plural = (n, one, many) => `${n}${NB}${n > 1 ? many : one}`;
  function renderCount() {
    const now = Date.now();
    const start = utcAt(city.t.c1), end = utcAt(Math.min(city.t.c4, city.sunset));
    const el = $('[data-esc-count]');
    if (now >= end) {
      el.innerHTML = `Cette éclipse est passée.${EV.suivante ? ` Prochaine éclipse visible au Sénégal&nbsp;: ${esc(EV.suivante.texte)}.` : ''}`;
      return;
    }
    if (now >= start) { el.innerHTML = `<b>L'éclipse est en cours à ${esc(city.nom)}.</b> Protège tes yeux&nbsp;: sténopé ou lunettes ISO&nbsp;12312-2.`; return; }
    const c = E.countdown(now, start);
    const parts = c.days ? [plural(c.days, 'jour', 'jours'), `${c.hours}${NB}h`, `${String(c.minutes).padStart(2, '0')}${NB}min`] : [`${c.hours}${NB}h`, `${String(c.minutes).padStart(2, '0')}${NB}min`];
    el.innerHTML = `Début à ${esc(city.nom)} dans <b class="esc-num">${parts.join(' ')}</b> <span>(le ${esc(EV.dateTexte)} à ${hm(city.c1)})</span>`;
  }
  setInterval(renderCount, 30000);

  /* ---------------------------------------------------------- facts */
  function renderFacts() {
    const c = city;
    const fin = c.setsBefore
      ? `<dd>Le Soleil se couche vers <b>${E.fmtHM(c.sunset).replace(/ /g, NB)}</b>, avant la fin de l'éclipse (${hm(c.c4)}). Tu verras le Soleil se coucher encore mordu.</dd>`
      : `<dd><b>${hm(c.c4)}</b>, le Soleil à ${fr(Math.max(0, c.c4Alt), 1)}° au-dessus de l'horizon, juste avant son coucher (vers ${E.fmtHM(c.sunset).replace(/ /g, NB)}).</dd>`;
    $('[data-facts]').innerHTML = `
      <div><dt>Début</dt><dd><b>${hm(c.c1)}</b>, le Soleil à ${fr(c.c1Alt)}° au-dessus de l'horizon.</dd></div>
      <div class="esc-max"><dt>Maximum</dt><dd><b>${hm(c.max)}</b> : la Lune cache <b>${fr(c.obsc * 100)}${NB}%</b> de la surface du Soleil (${fr(c.mag * 100)}${NB}% de son diamètre).</dd></div>
      <div><dt>Fin</dt>${fin}</div>
      <div><dt>Où regarder</dt><dd>Vers l'${esc(EV.direction.texte)}, bas sur l'horizon. Il faut voir l'horizon dégagé de ce côté (pas d'immeuble, pas d'arbre).</dd></div>`;
    const note = $('[data-city-note]');
    note.hidden = !c.note;
    note.textContent = c.note || '';
  }

  /* ---------------------------------------------------------- scene */
  const cv = $('[data-scene]'), ctx = cv.getContext('2d');
  const range = $('[data-time]'), read = $('[data-read]'), playBtn = $('[data-play]');
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let t = 0, W = 0, H = 0, dpr = 1, timer = null;

  function size() {
    const w = cv.clientWidth || 600;
    const h = Math.round(w < 560 ? w * 0.82 : Math.min(w * 0.5, 460));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + 'px';
    W = w; H = h;
  }

  function arrow(x1, y1, x2, y2) {
    const a = Math.atan2(y2 - y1, x2 - x1), s = 6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    for (const [x, y, d] of [[x1, y1, 1], [x2, y2, -1]]) {
      ctx.beginPath();
      ctx.moveTo(x + d * s * Math.cos(a - 0.45), y + d * s * Math.sin(a - 0.45));
      ctx.lineTo(x, y);
      ctx.lineTo(x + d * s * Math.cos(a + 0.45), y + d * s * Math.sin(a + 0.45));
      ctx.stroke();
    }
  }

  function draw() {
    const c = city;
    const sky = css('--night-2') || '#141A26', ground = css('--night') || '#0A0D14';
    const line = css('--night-line') || '#2A3446', sun = css('--sun') || '#F2C94C', txt = css('--n-text') || '#E8EAED';
    const mono = '500 ' + (W < 480 ? 12 : 14) + 'px "Plex Mono", Consolas, monospace';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const horizon = H * 0.84, top = H * 0.1;
    const altMax = 34, ppd = (horizon - top) / altMax;
    const alt = E.altitudeAt(t, c.pts);
    // the Sun drifts a little to the right (north-west) as it sets: drawn, not measured
    const drift = (t - c.t.max) / (c.t.c4 - c.t.c1);
    const R = Math.min(W, H) * 0.1;
    const sx = W * 0.56 + drift * W * 0.22, sy = horizon - alt * ppd;

    // sky grid (altitude every 10 deg), like a survey sheet
    ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.setLineDash([3, 5]);
    ctx.font = mono; ctx.fillStyle = txt; ctx.globalAlpha = 0.55;
    for (let a = 10; a <= 30; a += 10) {
      const y = horizon - a * ppd;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      ctx.fillText(a + '°', 8, y - 4);
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // Sun and Moon, clipped at the horizon
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, horizon); ctx.clip();
    const up = alt >= E.C.SUNSET_ALT_DEG; // below that the drawn (oversized) disc would still peek out
    if (up) { ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(sx, sy, R, 0, Math.PI * 2); ctx.fill(); }
    const o = E.moonOffset(t, { c1: c.t.c1, max: c.t.max, c4: c.t.c4, mag: c.mag, k: c.k });
    // along-track: from the lower right to the upper left; cross-track: towards the upper right
    const ux = -0.6, uy = -0.8, nx = 0.8, ny = -0.6;
    const mx = sx + R * (o.x * ux + o.y * nx), my = sy + R * (o.x * uy + o.y * ny);
    if (up) { ctx.fillStyle = sky; ctx.beginPath(); ctx.arc(mx, my, R * c.k, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = txt; ctx.globalAlpha = 0.45; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.2;
    if (up) { ctx.beginPath(); ctx.arc(mx, my, R * c.k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.restore();

    // ground with map hatching
    ctx.fillStyle = ground; ctx.fillRect(0, horizon, W, H - horizon);
    ctx.save(); ctx.beginPath(); ctx.rect(0, horizon, W, H - horizon); ctx.clip();
    ctx.strokeStyle = line; ctx.lineWidth = 1;
    for (let x = -H; x < W; x += 9) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + (H - horizon), horizon); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = txt; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(W, horizon); ctx.stroke();
    ctx.fillStyle = txt; ctx.font = mono; ctx.textAlign = 'left';
    ctx.fillText('horizon ' + EV.direction.texte, 8, horizon + 18);

    // altitude dimension line
    if (alt > 0.3) {
      const cx = sx - R - 22;
      ctx.strokeStyle = txt; ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(cx - 6, sy); ctx.lineTo(sx - R - 4, sy); ctx.stroke(); ctx.setLineDash([]);
      arrow(cx, sy, cx, horizon);
      ctx.textAlign = 'right'; ctx.fillText(fr(alt, 1) + '°', cx - 6, (sy + horizon) / 2 + 5);
    }

    // readout in the corner
    const d = E.moonOffset(t, { c1: c.t.c1, max: c.t.max, c4: c.t.c4, mag: c.mag, k: c.k }).d;
    const ob = E.obscurationAt(d, c.k);
    ctx.textAlign = 'right'; ctx.font = '600 ' + (W < 480 ? 15 : 18) + 'px "Plex Mono", Consolas, monospace';
    ctx.fillText(E.fmtHM(t), W - 12, 26);
    ctx.font = mono;
    const lines = [];
    if (alt < E.C.SUNSET_ALT_DEG) lines.push('Soleil couché');
    else if (ob > 0) lines.push(fr(ob * 100) + ' % caché');
    else lines.push(t < c.t.c1 ? 'pas encore commencé' : 'éclipse finie');
    lines.push(c.nom);
    lines.forEach((l, i) => ctx.fillText(l, W - 12, 48 + i * 18));
    ctx.textAlign = 'left';

    // text alternative
    let s = `${E.fmtHM(t)} à ${c.nom} : `;
    if (alt < E.C.SUNSET_ALT_DEG) s += 'le Soleil est couché, la fin de l\'éclipse n\'est pas visible d\'ici.';
    else if (ob > 0) s += `la Lune cache ${fr(ob * 100)} % du Soleil, qui est à ${fr(Math.max(0, alt))}° au-dessus de l'horizon.`;
    else s += t < c.t.c1 ? `l'éclipse n'a pas commencé, le Soleil est à ${fr(alt)}° au-dessus de l'horizon.` : 'l\'éclipse est finie.';
    read.textContent = s;
    range.setAttribute('aria-valuetext', s);
    cv.setAttribute('aria-label', 'Dessin simplifié. ' + s);
  }

  function setRange() {
    range.min = Math.floor(city.t.c1) - 10;
    range.max = Math.ceil(Math.max(city.t.c4, Math.min(city.sunset, city.t.c4 + 10))) + 4;
    t = Math.round(city.t.max);
    range.value = t;
  }
  range.addEventListener('input', () => { t = +range.value; stop(); draw(); });
  $('[data-to-max]').addEventListener('click', () => { stop(); t = Math.round(city.t.max); range.value = t; draw(); });
  function stop() { if (timer) { clearInterval(timer); timer = null; } playBtn.setAttribute('aria-pressed', 'false'); playBtn.textContent = 'Lecture'; }
  playBtn.addEventListener('click', () => {
    if (timer) { stop(); return; }
    if (t >= +range.max) t = +range.min;
    playBtn.setAttribute('aria-pressed', 'true'); playBtn.textContent = 'Pause';
    timer = setInterval(() => {
      t += 1; range.value = t; draw();
      if (t >= +range.max) stop();
    }, 70);
  });
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { size(); draw(); }, 120); });

  /* ---------------------------------------------------------- table and sources */
  function renderTable() {
    $('[data-table] tbody').innerHTML = CITIES.map(c => {
      const fin = c.setsBefore ? `${hm(c.c4)}<span class="esc-set" aria-hidden="true">*</span><span class="sr-only"> (le Soleil se couche avant)</span>` : hm(c.c4);
      const cur = c.id === city.id;
      return `<tr${cur ? ' class="is-cur"' : ''}><th scope="row">${esc(c.nom)}${cur ? '<span class="sr-only"> (ta ville)</span>' : ''}</th><td>${hm(c.c1)}</td><td>${hm(c.max)}</td><td>${fin}</td><td>${fr(c.obsc * 100)}${NB}%</td><td>${fr(c.maxAlt)}°</td></tr>`;
    }).join('');
    const sets = CITIES.filter(c => c.setsBefore);
    $('[data-set-note]').innerHTML = sets.length ? `<span class="esc-set" aria-hidden="true">*</span> Le Soleil se couche avant la fin de l'éclipse&nbsp;: ${sets.map(c => `${esc(c.nom)} vers ${E.fmtHM(c.sunset).replace(/ /g, NB)}`).join(', ')}. La fin n'y sera pas visible.` : '';
  }
  $('[data-verif]').textContent = EV.verifieLe;
  $('[data-sources]').innerHTML = `<p>Heures, hauteurs du Soleil, magnitude et taille apparente de la Lune&nbsp;: la première source de chaque ville. Les autres servent à vérifier. Les heures sont arrondies à la minute.</p><ul>${CITIES.map(c => `<li><b>${esc(c.nom)}</b>&nbsp;: <a href="${esc(c.source[1])}">${esc(c.source[0])}</a> (magnitude ${fr(c.mag, 3)})${c.check.map(k => `&nbsp;; vérifié avec <a href="${esc(k.url)}">${esc(k.qui)}</a>&nbsp;: ${esc(k.texte)}`).join('')}.${c.note ? ` <em>${esc(c.note)}</em>` : ''}</li>`).join('')}</ul>`;
  $('[data-global]').innerHTML = `${esc(EV.global.texte)} <span class="esc-src">Sources&nbsp;: ${EV.global.sources.map(s => `<a href="${esc(s[1])}">${esc(s[0])}</a>`).join('&nbsp;; ')}.</span>`;

  /* ---------------------------------------------------------- the bet */
  const kPct = fr(CITIES.reduce((s, c) => s + c.k, 0) / CITIES.length * 100);
  const PARI = [
    ['La Lune est trop petite pour cacher le Soleil', `Vue d'ici, la Lune paraît presque aussi grande que le Soleil : le 6 février, ${kPct} % de son diamètre. Elle peut donc le cacher presque en entier.`],
    ['La route de la Lune est penchée : à la nouvelle lune, elle passe souvent au-dessus ou au-dessous du Soleil', ''],
    ['La Lune ne passe entre la Terre et le Soleil qu\'une fois par an', 'Elle passe du côté du Soleil à chaque nouvelle lune, environ tous les 29,5 jours.'],
    ['Il y a une éclipse chaque mois, mais les nuages la cachent', 'Même par ciel parfaitement clair, la plupart des nouvelles lunes ne donnent aucune éclipse.'],
  ];
  const OK = 1;
  const box = $('[data-pari]'), fb = $('[data-pari-fb]');
  box.insertAdjacentHTML('beforeend', PARI.map((p, i) => `<button type="button" aria-pressed="false" data-i="${i}"><kbd>${'ABCD'[i]}</kbd><span>${esc(p[0])}</span></button>`).join(''));
  box.addEventListener('click', e => {
    const b = e.target.closest('button[data-i]');
    if (!b || box.dataset.done) return;
    const i = +b.dataset.i;
    box.dataset.done = '1';
    box.querySelectorAll('button').forEach(x => {
      const j = +x.dataset.i;
      x.setAttribute('aria-pressed', String(j === i));
      x.setAttribute('aria-disabled', 'true');
      if (j === OK) x.classList.add('ok');
      else if (j === i) x.classList.add('no');
    });
    fb.className = 'esc-fb ' + (i === OK ? 'is-ok' : 'is-no');
    fb.textContent = i === OK ? 'Bien vu. Voici pourquoi.' : `Pas tout à fait. ${PARI[i][1]} La bonne réponse est la B.`;
    const ex = $('[data-pari-expl]');
    ex.hidden = false;
  });
  const off = Math.round(E.moonMaxOffsetKm() / 100) * 100;
  $('[data-moon-off]').textContent = fr(off) + NB + 'km';
  $('[data-cote-moon]').textContent = 'jusqu\'à ' + fr(off) + ' km';
  $('[data-k]').textContent = kPct + NB + '%';

  /* ---------------------------------------------------------- pinhole sheet */
  const pin = m => E.pinholeImageMm(m);
  $('[data-pin-1m]').textContent = fr(pin(1), 1) + ' mm';
  $('[data-pin-rule]').textContent = fr(pin(1), 1) + NB + 'mm pour chaque mètre';
  $('[data-pin-tab] tbody').innerHTML = [0.3, 0.5, 1, 1.5, 2].map(m => `<tr><td>${m < 1 ? fr(m * 100) + NB + 'cm' : fr(m, m % 1 ? 1 : 0) + NB + 'm'}</td><td>${fr(pin(m), 1)}${NB}mm</td></tr>`).join('');
  /* folded sections (.gl-fold): opened without being remembered as the reader's choice (shell.js, data-fold-silent) */
  const openSilent = d => { if (d && !d.open) { d.dataset.foldSilent = '1'; d.open = true; return true; } return false; };
  const sten = root.querySelector('#stenope');
  const toSten = () => { if (location.hash === '#stenope' && openSilent(sten)) requestAnimationFrame(() => sten.scrollIntoView({ block: 'start' })); };
  root.querySelectorAll('a[href="#stenope"]').forEach(a => a.addEventListener('click', () => openSilent(sten)));
  window.addEventListener('hashchange', toSten);
  toSten();
  window.addEventListener('load', toSten);
  // printing: every folded section prints open, then goes back to how the reader left it
  let printed = [];
  window.addEventListener('beforeprint', () => { printed = [...root.querySelectorAll('details.gl-fold')].filter(openSilent); });
  window.addEventListener('afterprint', () => { printed.forEach(d => { d.dataset.foldSilent = '1'; d.open = false; }); printed = []; });
  $('[data-print]').addEventListener('click', () => {
    const h = document.documentElement;
    h.classList.add('print-fiche');
    const done = () => { h.classList.remove('print-fiche'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
    setTimeout(done, 1500);
  });

  /* ---------------------------------------------------------- défis */
  const DF = window.GL_DEFIS;
  if (DF && DF.byId) {
    $('[data-defis]').innerHTML = EV.defis.filter(id => DF.byId[id]).map(id => `<li><a href="defi.html?id=${id}">Défi&nbsp;: ${esc(DF.byId[id].titre)}</a> <span>${esc(DF.byId[id].notion)}</span></li>`).join('');
  }

  /* ---------------------------------------------------------- go */
  function renderCity() {
    sel.value = city.id;
    stop(); setRange(); renderCount(); renderFacts(); renderTable(); draw();
  }
  size();
  renderCity();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
})();
