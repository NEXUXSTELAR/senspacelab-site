/* Simulation « Le gnomon : l'ombre de midi » (id: gnomon) — v7 instrument (agent G2).
 * Noon shadow of a 1 m stick for a town and a date. Engine: GLSky (core/sky.js, tests/unit/sky.test.js).
 * Two views ([data-view], GLSim.mount): « Croquis » (2d: side view, top view, yearly curve, light field-survey drawing)
 * and « La Terre » (3d: GLScene set at the solar noon of the town, the town as a station; without WebGL, the same
 * instant drawn flat on the canvas: orthographic Earth, day and night, subsolar point, tropics).
 * Address parameters (bounded, never complete a challenge): ?ville=dakar|saint-louis|…|paris, ?date=AAAA-MM-JJ (month and
 * day are used, in the current year), ?vue=2d|3d (simkit). */
(function () {
  'use strict';
  const K = window.GLSky, S = window.GLSim;
  const $ = s => document.querySelector(s) || Array.from(document.querySelectorAll('template')).map(t => t.content.querySelector(s)).find(Boolean) || null;
  const NBSP = String.fromCharCode(0xa0);
  const nb = x => x.replace(new RegExp(String.fromCharCode(0x202f), 'g'), NBSP);
  const f0 = n => nb(S.fmt(n, 0)), f1 = n => nb(S.fmt(n, 1)), f2 = n => nb(S.fmt(n, 2));
  const fr = s => s.replace(/ ([:;!?])/g, NBSP + '$1');
  const STICK = 1; // m

  // Town coordinates (GeoNames, rounded to 0.01°). Longitude east > 0.
  const TOWNS = {
    dakar: { name: 'Dakar', lat: 14.69, lon: -17.44 },
    'saint-louis': { name: 'Saint-Louis', lat: 16.02, lon: -16.49 },
    podor: { name: 'Podor', lat: 16.65, lon: -14.96 },
    matam: { name: 'Matam', lat: 15.66, lon: -13.26 },
    kaolack: { name: 'Kaolack', lat: 14.15, lon: -16.07 },
    tambacounda: { name: 'Tambacounda', lat: 13.77, lon: -13.67 },
    ziguinchor: { name: 'Ziguinchor', lat: 12.58, lon: -16.27 },
    kedougou: { name: 'Kédougou', lat: 12.56, lon: -12.18 },
    paris: { name: 'Paris', lat: 48.86, lon: 2.35, abroad: true },
  };
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MSHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const now = new Date();
  const YEAR = now.getFullYear();
  const NDAYS = K.daysInYear(YEAR);
  const dateTxt = d => { const c = K.dateFromDay(YEAR, d); return `${c.day === 1 ? '1er' : c.day} ${MONTHS[c.month - 1]}`; };
  const hm = min => { const m = Math.round(min); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
  const cm = m => f1(m * 100);
  const latTxt = lat => `${f2(Math.abs(lat))}°${NBSP}${lat >= 0 ? 'N' : 'S'}`;

  const list = [
    { id: 'zenith', title: 'Trouve un jour sans ombre à midi à Dakar', hint: 'Change la date : l\'ombre doit mesurer moins de 5 mm', points: 10 },
    { id: 'sud', title: 'Fais pointer l\'ombre de midi vers le sud à Dakar', hint: 'Le Soleil passe alors au nord de la verticale', points: 10 },
    { id: 'latitude', title: 'Retrouve la latitude d\'une ville avec son ombre', hint: 'Comme Ératosthène : utilise le relevé plus bas', points: 20 },
  ];
  const ch = S.challenges('gnomon', list, $('[data-challenges]'));

  const state = { town: 'dakar', day: K.dayOfYear(YEAR, now.getMonth() + 1, now.getDate()), curve: [], maxAbs: 1 };
  if (state.day > NDAYS) state.day = NDAYS;
  $('[data-gn-year]').textContent = String(YEAR);

  /** Noon situation for a town on a day of year of YEAR. */
  function situation(town, day) {
    const t = TOWNS[town];
    const noon = K.solarNoonUTC(t.lon, day, YEAR);
    const decl = K.declination(day, noon / 60, YEAR);
    return { t, noon, decl, sh: K.noonShadow(STICK, t.lat, decl) };
  }
  function buildCurve() {
    const t = TOWNS[state.town];
    state.curve = [];
    let m = 0;
    for (let d = 1; d <= NDAYS; d++) { const s = situation(state.town, d).sh; state.curve.push(s.signed); m = Math.max(m, s.length); }
    state.maxAbs = m;
    state.zenith = K.zenithDays(t.lat, YEAR);
  }

  // ---- controls
  const townSel = $('[data-gn-town]');
  const qp = S.parseParams ? S.parseParams(location.search, { ville: { type: 'enum', values: Object.keys(TOWNS) }, date: { type: 'date', min: '1900-01-01', max: '2100-12-31' } }).values : {};
  if (qp.ville) townSel.value = qp.ville;
  if (qp.date) { const [, mm, dd] = qp.date.split('-').map(Number); state.day = Math.min(NDAYS, K.dayOfYear(YEAR, mm, Math.min(dd, mm === 2 ? 28 : 31))); }
  state.town = townSel.value;
  buildCurve();
  const dayRange = $('#jour');
  dayRange.max = String(NDAYS);
  townSel.addEventListener('change', () => { state.town = townSel.value; buildCurve(); update(); });
  document.querySelectorAll('[data-gn-step]').forEach(b => b.addEventListener('click', () => {
    const d = Math.min(NDAYS, Math.max(1, state.day + +b.dataset.gnStep));
    slider.set(d);
  }));

  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]');
  const live = $('[data-gn-live]');
  let liveTimer = 0, checkTimer = 0;
  function update() {
    const s = situation(state.town, state.day), t = s.t, sh = s.sh;
    $('[data-gn-lat]').innerHTML = `${latTxt(t.lat)}`;
    let msg;
    if (sh.direction === 'none') {
      big.innerHTML = `0<small>cm</small>`;
      msg = fr(`Pas d'ombre : le Soleil de midi est à la verticale de ${t.name}.`);
      res.dataset.state = 'ok';
    } else {
      big.innerHTML = `${cm(sh.length)}<small>cm</small>`;
      msg = sh.direction === 'N'
        ? fr(`Longueur de l'ombre à midi. Elle pointe vers le nord : le Soleil passe au sud de la verticale.`)
        : fr(`Longueur de l'ombre à midi. Elle pointe vers le sud : le Soleil passe au nord de la verticale.`);
      res.dataset.state = '';
    }
    txt.textContent = msg;
    const zDone = ch.isDone('zenith');
    const zTxt = !state.zenith.length
      ? `aucun : ${t.name} est en dehors des tropiques`
      : (zDone ? state.zenith.map(z => dateTxt(z.day)).join(' et ') : 'à toi de les trouver');
    const rows = [
      ['Hauteur du Soleil à midi', `${f1(sh.elevation)}°`],
      ['Midi solaire', `${hm(s.noon)} GMT` + (t.abroad ? ' (Paris : + 1 h en hiver, + 2 h en été)' : '')],
      ['L\'ombre pointe vers', sh.direction === 'none' ? 'nulle part' : sh.direction === 'N' ? 'le nord' : 'le sud'],
      [`Jours sans ombre en ${YEAR}`, zTxt],
    ];
    $('[data-gn-read]').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${fr(v)}</dd></div>`).join('');
    const z = sh.zenithAngle;
    $('[data-expert-box]').innerHTML =
      `<span class="k">δ</span> (déclinaison du Soleil) = <span class="v">${f2(s.decl)}°</span><br>` +
      `<span class="k">h</span> = 90° − |${f2(t.lat)}° − (${f2(s.decl)}°)| = <span class="v">${f2(sh.elevation)}°</span><br>` +
      `<span class="k">L</span> = 1 m / tan h = 1 m × tan ${f2(z)}° = <span class="v">${f1(sh.length * 100)} cm</span><br>` +
      `Midi solaire = 12 h − 4 min × longitude − équation du temps = <span class="v">${hm(s.noon)} GMT</span>`;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { live.textContent = `${dateTxt(state.day)}, ${t.name} : ${sh.direction === 'none' ? 'pas d\'ombre à midi' : `ombre de ${cm(sh.length)} cm vers le ${sh.direction === 'N' ? 'nord' : 'sud'}`}, Soleil à ${f1(sh.elevation)}° de hauteur.`; }, 400);
    clearTimeout(checkTimer); checkTimer = setTimeout(check, 250);
    draw();
    if (S.status) S.status([`${t.name} ${latTxt(t.lat)}`, dateTxt(state.day), `midi ${hm(s.noon)} GMT`, `δ ${f2(s.decl)}°`, `h ${f1(sh.elevation)}°`, sh.direction === 'none' ? 'ombre 0 cm' : `ombre ${cm(sh.length)} cm ${sh.direction}`], 'GLSky · NOAA, Meeus');
    if (view === '3d') syncGlobe(s);
  }
  // an address parameter never completes a challenge: checks start with the first gesture of the user
  let armed = false;
  const arm = () => { armed = true; clearTimeout(checkTimer); checkTimer = setTimeout(check, 250); };
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, arm, { once: true, capture: true }));
  function check() {
    if (!armed || state.town !== 'dakar') return;
    const sh = situation('dakar', state.day).sh;
    if (sh.direction === 'none' && ch.complete('zenith')) update();
    if (sh.direction === 'S') ch.complete('sud');
  }

  // ---- the measurement to decode (imagined): a random Senegalese town and a winter date, shadow computed here
  const senegal = Object.keys(TOWNS).filter(k => !TOWNS[k].abroad);
  const RDATES = [[1, 15], [2, 10], [10, 25], [11, 20], [12, 21]];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const rv = { town: pick(senegal), md: pick(RDATES) };
  rv.day = K.dayOfYear(YEAR, rv.md[0], rv.md[1]);
  rv.s = situation(rv.town, rv.day);
  rv.Lcm = Math.round(rv.s.sh.length * 1000) / 10; // measured to the millimetre
  rv.dir = rv.s.sh.direction;
  $('[data-gn-releve]').innerHTML = fr(`Une élève a planté un bâton de 1${NBSP}m bien droit dans la cour de son école, quelque part au Sénégal. Le <b>${dateTxt(rv.day)}</b>, à midi solaire, l'ombre mesure <b>${f1(rv.Lcm)}${NBSP}cm</b> et pointe vers le <b>${rv.dir === 'N' ? 'nord' : 'sud'}</b>. À quelle latitude est l'école ?`) +
    `<small>${fr('Astuce : mets la simulation au même jour et cherche la ville où l\'ombre a cette longueur. Ou calcule, avec le mode expert.')}</small>`;
  const form = $('[data-gn-form]'), fb = $('[data-gn-feedback]'), input = $('#gn-lat');
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = parseFloat(String(input.value).replace(',', '.').replace(/[^\d.\-]/g, ''));
    if (!isFinite(v)) { fb.className = 'ins-fb ko'; fb.textContent = fr('Écris un nombre de degrés, par exemple 14,5.'); input.focus(); return; }
    const t = TOWNS[rv.town];
    const decl = rv.s.decl, latEra = K.latitudeFromShadow(1, rv.Lcm / 100, rv.dir, decl);
    if (Math.abs(v - t.lat) <= 0.25) {
      fb.className = 'ins-fb ok';
      fb.innerHTML = fr(`Juste. L'école est à ${latTxt(t.lat)} : c'est <b>${t.name}</b>. Calcul d'Ératosthène : z = arctan(${f1(rv.Lcm)} / 100) = ${f2(Math.atan(rv.Lcm / 100) * K.R2D)}°, puis latitude = δ + z = ${f2(decl)}° + ${f2(Math.atan(rv.Lcm / 100) * K.R2D)}° = ${f2(latEra)}°.`);
      ch.complete('latitude');
    } else {
      const other = K.noonShadow(1, v, decl);
      fb.className = 'ins-fb ko';
      fb.textContent = other.night || other.direction === 'none'
        ? fr(`Pas encore : à ${latTxt(v)}, il n'y aurait ${other.night ? 'pas de Soleil' : 'presque pas d\'ombre'} à midi ce jour-là. Essaie encore.`)
        : fr(`Pas encore : à ${latTxt(v)}, l'ombre de ce jour mesurerait ${cm(other.length)} cm vers le ${other.direction === 'N' ? 'nord' : 'sud'}. Essaie encore.`);
    }
  });

  // ---- drawing
  const cv = $('[data-gn-canvas]');
  let fit = null;
  fit = S.fitCanvas(cv, () => { if (fit) draw(); });
  const ctx = fit.ctx;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#000';
  let C = {};
  const MONO = '"Plex Mono", Consolas, monospace', SANS = '"Plex Sans", "Segoe UI", sans-serif';

  function arrowHead(x, y, ang, s) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - s * Math.cos(ang - 0.4), y - s * Math.sin(ang - 0.4));
    ctx.lineTo(x - s * Math.cos(ang + 0.4), y - s * Math.sin(ang + 0.4));
    ctx.closePath(); ctx.fill();
  }
  /** Dimension line ("cote") from (x1,y1) to (x2,y2) with arrows at both ends and a value label. */
  function cote(x1, y1, x2, y2, label, opt) {
    const o = opt || {};
    const len = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1);
    ctx.save();
    ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink; ctx.lineWidth = 1;
    if (len > 14) {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      arrowHead(x2, y2, ang, 7); arrowHead(x1, y1, ang + Math.PI, 7);
    } else if (len > 0.5) {
      // too short: arrows outside, pointing in
      ctx.beginPath(); ctx.moveTo(x1 - 14 * Math.cos(ang), y1 - 14 * Math.sin(ang)); ctx.lineTo(x2 + 14 * Math.cos(ang), y2 + 14 * Math.sin(ang)); ctx.stroke();
      arrowHead(x1, y1, ang, 6); arrowHead(x2, y2, ang + Math.PI, 6);
    }
    ctx.font = `500 ${o.size || 13}px ${MONO}`;
    const tw = ctx.measureText(label).width;
    let lx = (x1 + x2) / 2, ly = (y1 + y2) / 2;
    if (o.side) { lx += o.side[0]; ly += o.side[1]; }
    if (label) {
      ctx.fillStyle = C.sheet; ctx.fillRect(lx - tw / 2 - 4, ly - 9, tw + 8, 18);
      ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, lx, ly);
    }
    ctx.restore();
  }
  function label(text, x, y, o) {
    const p = o || {};
    ctx.font = `${p.weight || 600} ${p.size || 12}px ${p.mono ? MONO : SANS}`;
    ctx.fillStyle = p.color || C.ink3; ctx.textAlign = p.align || 'left'; ctx.textBaseline = p.base || 'alphabetic';
    ctx.fillText(text, x, y);
  }
  function hatch(x1, x2, y, depth) {
    ctx.save(); ctx.beginPath(); ctx.rect(x1, y, x2 - x1, depth); ctx.clip();
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = x1 - depth; x < x2; x += 8) { ctx.moveTo(x, y + depth); ctx.lineTo(x + depth, y); }
    ctx.stroke(); ctx.restore();
  }
  function sunDisk(x, y, r) {
    ctx.fillStyle = C.sun; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  function sideView(R, s) {
    const sh = s.sh, t = s.t;
    label(R.w > 520 ? 'Vue de profil, du sud vers le nord' : 'Vue de profil', R.x, R.y + 12);
    const floor = R.y + R.h - 44;
    const x0 = R.x + R.w / 2;
    const maxL = Math.max(0.3, Math.min(state.maxAbs, 3.5));
    const k = Math.max(20, Math.min(floor - R.y - 80, (R.w / 2 - 64) / maxL, 220)); // px per metre
    const groundY = Math.min(floor, R.y + 46 + k + 160); // on a tall stage, keep the drawing near the top
    const top = groundY - STICK * k;
    // ground, hatched
    hatch(R.x, R.x + R.w, groundY, 10);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(R.x, groundY); ctx.lineTo(R.x + R.w, groundY); ctx.stroke();
    label('Sud', R.x, groundY + 30, { color: C.ink2 });
    label('Nord', R.x + R.w, groundY + 30, { color: C.ink2, align: 'right' });
    // vertical (zenith) reference
    ctx.setLineDash([2, 4]); ctx.strokeStyle = C.line2; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x0, R.y + 22); ctx.stroke(); ctx.setLineDash([]);
    const away = sh.signed > 0 ? 1 : -1; // side of the drawing without the Sun
    label('verticale', x0 + away * 6, top - 8, { weight: 400, align: away > 0 ? 'left' : 'right' });
    if (sh.night) { label('Le Soleil ne se lève pas ce jour-là.', x0, R.y + R.h / 2, { align: 'center', color: C.ink2 }); return; }
    const e = sh.elevation * K.D2R;
    const dirSun = sh.signed > 0 ? -1 : 1; // Sun to the south = left of the drawing
    const sx = Math.cos(e) * dirSun, sy = -Math.sin(e);
    // Sun position: along the ray from the stick top, kept inside the frame
    let dist = 1e9;
    if (sx > 0) dist = Math.min(dist, (R.x + R.w - 16 - x0) / sx);
    if (sx < 0) dist = Math.min(dist, (R.x + 16 - x0) / sx);
    dist = Math.min(dist, (top - (R.y + 46)) / -sy);
    dist = Math.max(dist, 30);
    const sunX = x0 + sx * dist, sunY = top + sy * dist;
    const tipX = x0 + sh.signed * k * (sh.direction === 'none' ? 0 : 1);
    // ray from the Sun through the top of the stick down to the tip of the shadow
    ctx.setLineDash([5, 4]); ctx.strokeStyle = C.ink3; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sunX, sunY); ctx.lineTo(tipX, groundY); ctx.stroke(); ctx.setLineDash([]);
    sunDisk(sunX, sunY, 11);
    // shadow on the ground
    if (sh.direction !== 'none') {
      ctx.strokeStyle = C.ink2; ctx.lineWidth = 6; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x0, groundY - 3); ctx.lineTo(tipX, groundY - 3); ctx.stroke();
    }
    // stick
    ctx.fillStyle = C.ink; ctx.fillRect(x0 - 2.5, top, 5, groundY - top);
    // stick height dimension, on the Sun side
    const hx = x0 + dirSun * 18;
    if (k >= 60) cote(hx, groundY, hx, top, '1 m', { size: 12 });
    else { cote(hx, groundY, hx, top, ''); label('1 m', hx + dirSun * 8, (groundY + top) / 2 + 4, { mono: true, weight: 500, color: C.ink, align: dirSun > 0 ? 'left' : 'right' }); }
    // shadow length dimension, under the ground
    const cy = groundY + 28;
    ctx.strokeStyle = C.ink3; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, groundY + 12); ctx.lineTo(x0, cy + 6); ctx.moveTo(tipX, groundY + 12); ctx.lineTo(tipX, cy + 6); ctx.stroke();
    const lab = sh.direction === 'none' ? '0 cm' : `${cm(sh.length)} cm`;
    if (Math.abs(tipX - x0) > 70) cote(x0, cy, tipX, cy, lab);
    else { cote(x0, cy, tipX, cy, ''); label(lab, Math.max(x0, tipX) + 20, cy + 4, { mono: true, weight: 500, size: 13, color: C.ink }); }
    // elevation angle at the tip of the shadow (or at the base when there is none)
    const ax = tipX, ar = 30;
    const a1 = Math.atan2(sunY - groundY, sunX - ax); // toward the Sun, in (-pi, 0)
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.beginPath();
    if (dirSun > 0) { ctx.arc(ax, groundY, ar, a1, 0); }
    else { ctx.arc(ax, groundY, ar, Math.PI, a1 + 2 * Math.PI); }
    ctx.stroke();
    // value of the angle: beyond the tip of the shadow, away from the stick, so it never covers the drawing
    label(`${f1(sh.elevation)}°`, ax - dirSun * 8, groundY - 10, { mono: true, weight: 500, size: 13, color: C.ink, align: dirSun > 0 ? 'right' : 'left' });
    if (sh.direction === 'none') label('pas d\'ombre', x0 - dirSun * 14, top + 30, { color: C.green, size: 13, align: dirSun > 0 ? 'right' : 'left' });
    label(`${t.name}, ${dateTxt(state.day)}, midi solaire`, R.x + R.w, R.y + 12, { align: 'right', color: C.ink2 });
  }

  function topView(R, s) {
    const sh = s.sh;
    label('Vue de dessus', R.x, R.y + 12);
    const size = Math.min(R.w, R.h - 18);
    const cx = R.x + R.w / 2, cy = R.y + 18 + size / 2;
    const r0 = size / 2 - 22;
    if (r0 < 20) return;
    const maxL = Math.max(0.2, Math.min(state.maxAbs, 3.5));
    const k = r0 / maxL;
    // contour rings every 10, 25 or 50 cm
    const stepM = maxL > 1.5 ? 0.5 : maxL > 0.6 ? 0.25 : 0.1;
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1;
    for (let m = stepM; m <= maxL + 1e-9; m += stepM) { ctx.beginPath(); ctx.arc(cx, cy, m * k, 0, Math.PI * 2); ctx.stroke(); }
    if (r0 >= 90) label(`cercles tous les ${f0(stepM * 100)} cm`, R.x + R.w, R.y + 12, { weight: 400, size: 11, align: 'right' });
    ctx.beginPath(); ctx.moveTo(cx - r0 - 6, cy); ctx.lineTo(cx + r0 + 6, cy); ctx.moveTo(cx, cy - r0 - 6); ctx.lineTo(cx, cy + r0 + 6); ctx.stroke();
    label('N', cx, cy - r0 - 14, { align: 'center', color: C.ink, weight: 700 });
    label('S', cx, cy + r0 + 25, { align: 'center', color: C.ink, weight: 700 });
    label('E', cx + r0 + 10, cy + 4, { color: C.ink2 });
    label('O', cx - r0 - 10, cy + 4, { color: C.ink2, align: 'right' });
    if (sh.night) return;
    // the noon Sun is due south (or due north): marker on the ring
    if (sh.direction !== 'none') {
      const sSign = sh.signed > 0 ? 1 : -1; // +1: Sun to the south (down)
      sunDisk(cx, cy + sSign * (r0 + 2), 7);
      const len = Math.min(sh.length, maxL) * k;
      const ty = cy - sSign * len;
      ctx.strokeStyle = C.ink2; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, ty); ctx.stroke();
      ctx.font = `500 12px ${MONO}`;
      const lw = ctx.measureText(`${cm(sh.length)} cm`).width;
      if (len <= 26) label(`${cm(sh.length)} cm`, cx + 10, ty - sSign * 14 + 4, { mono: true, weight: 500, color: C.ink });
      else cote(cx + 16, cy, cx + 16, ty, `${cm(sh.length)} cm`, { size: 12, side: [lw / 2 + 10, 0] });
    } else {
      label('pas d\'ombre', cx + 10, cy - 10, { color: C.green });
    }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  function chart(R) {
    const L = 46, B = 18, T = 20;
    const px = R.x + L, pw = R.w - L - 8, py = R.y + T, ph = R.h - T - B;
    label(fr(`Ombre de midi au fil de l'année, ${TOWNS[state.town].name} (bâton de 1 m)`), R.x, R.y + 12);
    const mx = Math.max(0.15, Math.min(state.maxAbs, 3.5)) * 1.08;
    const allNorth = state.curve.every(v => v >= -1e-9);
    const yMin = allNorth ? -mx * 0.08 : -mx, yMax = mx;
    const Y = v => py + (yMax - Math.max(yMin, Math.min(yMax, v))) / (yMax - yMin) * ph;
    const X = d => px + (d - 1) / (NDAYS - 1) * pw;
    // frame and month ticks
    ctx.strokeStyle = C.line2; ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
    let d0 = 1;
    for (let m = 0; m < 12; m++) {
      const x = X(d0);
      if (m) { ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x, py + ph); ctx.strokeStyle = C.line; ctx.stroke(); }
      const nd = K.dayOfYear(YEAR, m + 1, 1);
      const next = m < 11 ? K.dayOfYear(YEAR, m + 2, 1) : NDAYS + 1;
      if (pw > 300 || m % 2 === 0) label(pw > 520 ? MSHORT[m] : MONTHS[m][0], (X(nd) + X(next)) / 2, py + ph + 14, { align: 'center', weight: 400, size: 11 });
      d0 = next;
    }
    // zero line = no shadow
    const y0 = Y(0);
    ctx.setLineDash([4, 3]); ctx.strokeStyle = C.ink3; ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px + pw, y0); ctx.stroke(); ctx.setLineDash([]);
    label('0', px - 6, y0 + 4, { align: 'right', mono: true, weight: 400, size: 11 });
    label('nord', px - 6, py + 10, { align: 'right', weight: 400, size: 11 });
    if (!allNorth) label('sud', px - 6, py + ph - 2, { align: 'right', weight: 400, size: 11 });
    // curve
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.beginPath();
    state.curve.forEach((v, i) => { const x = X(i + 1), y = Y(v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    // zenith days
    for (const z of state.zenith) {
      ctx.fillStyle = C.sheet; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(z.doy), y0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // today's setting
    const x = X(state.day), v = state.curve[state.day - 1];
    ctx.strokeStyle = C.blue; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x, py + ph); ctx.stroke();
    ctx.fillStyle = C.blue; ctx.beginPath(); ctx.arc(x, Y(v), 5, 0, Math.PI * 2); ctx.fill();
    state.chartBox = { px, pw, py, ph };
  }

  function draw() {
    const { w: W, h: H } = fit.size; if (!W || !H) return;
    C = { ink: css('--ink'), ink2: css('--ink-2'), ink3: css('--ink-3'), line: css('--line'), line2: css('--line-2'), sheet: css('--sheet'), sun: css('--sun'), blue: css('--blue'), green: css('--green') };
    ctx.clearRect(0, 0, W, H);
    const s = situation(state.town, state.day);
    if (view === '3d') { if (!scene) globe2d(W, H, s); return; }
    const pad = W < 520 ? 12 : 20, top = 58;
    const wide = W >= 620;
    const chartH = Math.round(wide ? Math.max(110, Math.min(190, H * 0.27)) : Math.max(100, Math.min(130, H * 0.22)));
    const chartR = { x: pad, y: H - pad - chartH, w: W - 2 * pad, h: chartH };
    const mainH = chartR.y - top - 14;
    if (wide) {
      const sw = Math.round((W - 2 * pad) * 0.62);
      sideView({ x: pad, y: top, w: sw - 16, h: mainH }, s);
      topView({ x: pad + sw + 8, y: top, w: W - 2 * pad - sw - 8, h: mainH }, s);
    } else {
      const sh = Math.round(mainH * 0.62);
      sideView({ x: pad, y: top, w: W - 2 * pad, h: sh }, s);
      topView({ x: pad, y: top + sh + 6, w: W - 2 * pad, h: mainH - sh - 6 }, s);
    }
    chart(chartR);
  }

  // click or drag on the yearly curve to pick a date
  let dragging = false;
  const pickDay = e => {
    const b = state.chartBox; if (!b) return false;
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (!dragging && (x < b.px - 6 || x > b.px + b.pw + 6 || y < b.py - 6 || y > b.py + b.ph + 6)) return false;
    const d = Math.round(1 + Math.max(0, Math.min(1, (x - b.px) / b.pw)) * (NDAYS - 1));
    slider.set(d); return true;
  };
  cv.addEventListener('pointerdown', e => { if (view !== '3d' && pickDay(e)) { dragging = true; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (dragging) pickDay(e); });
  cv.addEventListener('pointerup', () => { dragging = false; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  /* ---- « La Terre »: GLScene when WebGL is there, otherwise the flat drawing below (same instant, same marks) */
  let view = '2d', scene = null, sceneTried = false, globeTimer = 0;
  const globeEl = $('[data-gn-globe]'), noteEl = $('[data-gn-globe-note]');
  const noonDate = s => new Date(Date.UTC(YEAR, 0, state.day, 0, 0, 0) + s.noon * 60000);
  function setView(m) {
    view = m;
    const three = m === '3d' && tryScene();
    globeEl.hidden = !three;
    noteEl.hidden = m !== '3d';
    cv.setAttribute('aria-label', m === '3d'
      ? 'La Terre vue de l’espace à l’instant du midi solaire : la partie éclairée, le point où le Soleil est à la verticale et ta ville.'
      : 'Vue de profil et vue de dessus d’un bâton de 1 m et de son ombre à midi, avec la longueur de l’ombre cotée, et la courbe de l’ombre de midi au fil de l’année.');
    if (scene) { if (three) scene.resume(); else scene.pause(); }
    update();
  }
  function tryScene() {
    if (scene) return true;
    if (sceneTried) return false;
    sceneTried = true;
    try {
      if (!window.GLScene || !GLScene.create || (GLScene.supported && !GLScene.supported())) return false;
      scene = GLScene.create(globeEl, { quality: 'auto', label: 'La Terre au midi solaire de ta ville', zoom: true });
      scene.setEarth({ night: true, clouds: false, terminator: true, senegal: true, dakar: false });
      return true;
    } catch (e) { scene = null; return false; }
  }
  let lastFly = '';
  function syncGlobe(s) {
    const t = s.t, when = noonDate(s);
    noteEl.innerHTML = fr(`La Terre le ${dateTxt(state.day)} à ${hm(s.noon)} GMT, midi solaire à ${t.name}. Le Soleil est à la verticale de ${latTxt(s.decl)}${scene ? '' : ' (point jaune)'} ; ${s.sh.direction === 'none' ? 'c’est la latitude de ta ville : pas d’ombre.' : `ta ville est à ${latTxt(t.lat)} : écart de ${f1(Math.abs(t.lat - s.decl))}°, donc le Soleil est à ${f1(Math.abs(t.lat - s.decl))}° de la verticale.`}`);
    if (!scene) return;
    scene.setTime(when);
    scene.setStations([{ id: state.town, lat: t.lat, lon: t.lon, label: t.name, kind: 'yagi', minElDeg: 0 }]);
    const key = state.town;
    if (key !== lastFly) { lastFly = key; clearTimeout(globeTimer); globeTimer = setTimeout(() => { const p = scene.flyTo({ lat: (t.lat + s.decl) / 2, lon: t.lon, altKm: 26000 }, { ms: 900 }); if (p && p.catch) p.catch(() => {}); }, 60); }
  }
  // orthographic Earth, centred between the town and the subsolar point; night shaded pixel by pixel (2 px cells)
  function globe2d(W, H, s) {
    const t = s.t, D2R = K.D2R;
    const N = { bg: '#0A0D14', day: '#1E3A4A', night: '#0E141F', line: 'rgba(167,173,184,.22)', text: '#E8EAED', text2: '#A7ADB8', real: '#6FD3E8', mine: '#F4917A', sun: css('--sun') };
    ctx.fillStyle = N.bg; ctx.fillRect(0, 0, W, H);
    const R = Math.max(40, Math.min(W, H - 90) / 2 - 24), cx = W / 2, cy = 40 + (H - 90) / 2 + 10;
    const phi0 = ((t.lat + s.decl) / 2) * D2R, lam0 = t.lon * D2R;
    const sp = Math.sin(phi0), cp = Math.cos(phi0);
    const ssLat = s.decl * D2R, ssLon = t.lon * D2R; // at solar noon the Sun is on the town meridian
    const proj = (lat, lon) => {
      const f = lat * D2R, l = lon * D2R - lam0;
      const cosc = sp * Math.sin(f) + cp * Math.cos(f) * Math.cos(l);
      return { x: cx + R * Math.cos(f) * Math.sin(l), y: cy - R * (cp * Math.sin(f) - sp * Math.cos(f) * Math.cos(l)), vis: cosc >= 0 };
    };
    // day / night
    const img = ctx.getImageData(0, 0, W, H), dpr = fit.size.dpr || 1;
    const day = [30, 58, 74], night = [14, 20, 31];
    const iw = img.width, ih = img.height;
    for (let py = Math.floor((cy - R) * dpr); py < Math.ceil((cy + R) * dpr); py += 2) {
      for (let px = Math.floor((cx - R) * dpr); px < Math.ceil((cx + R) * dpr); px += 2) {
        const x = (px / dpr - cx) / R, y = -(py / dpr - cy) / R, rho = Math.hypot(x, y);
        if (rho > 1) continue;
        const c = Math.asin(rho), sc = Math.sin(c), cc = Math.cos(c);
        const f = rho ? Math.asin(cc * sp + y * sc * cp / rho) : phi0;
        const l = lam0 + Math.atan2(x * sc, rho * cp * cc - y * sp * sc);
        const sun = Math.sin(f) * Math.sin(ssLat) + Math.cos(f) * Math.cos(ssLat) * Math.cos(l - ssLon);
        const k = Math.max(0, Math.min(1, sun * 6 + 0.5)); // soft terminator, about 5°
        const col = [0, 1, 2].map(i => Math.round(night[i] + (day[i] - night[i]) * k));
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const X = px + dx, Y = py + dy; if (X < 0 || Y < 0 || X >= iw || Y >= ih) continue;
          const o = (Y * iw + X) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    const line = (pts, style, w, dash) => {
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath();
      let on = false; pts.forEach(p => { if (!p.vis) { on = false; return; } if (on) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); on = true; });
      ctx.stroke(); ctx.setLineDash([]);
    };
    const parallel = lat => Array.from({ length: 181 }, (_, i) => proj(lat, -180 + i * 2));
    for (let lon = -180; lon < 180; lon += 30) line(Array.from({ length: 91 }, (_, i) => proj(-90 + i * 2, lon)), N.line, 1);
    for (const lat of [-60, -30, 30, 60]) line(parallel(lat), N.line, 1);
    line(parallel(0), N.text2, 1.2);
    line(parallel(23.44), N.sun, 1.2, [5, 4]); line(parallel(-23.44), N.sun, 1.2, [5, 4]);
    line(parallel(t.lat), N.mine, 1, [1.5, 3]);
    ctx.strokeStyle = N.text2; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.font = `500 12px ${SANS}`; ctx.textBaseline = 'middle';
    const tag = (text, p, col, dx) => { if (!p.vis) return; ctx.fillStyle = col; ctx.textAlign = dx < 0 ? 'right' : 'left'; ctx.fillText(text, p.x + dx, p.y); };
    const edge = lat => { const pts = parallel(lat).filter(p => p.vis); return pts.length ? pts.reduce((a, b) => (b.x > a.x ? b : a)) : { vis: false }; };
    tag('tropique du Cancer', edge(23.44), N.sun, 6); tag('équateur', edge(0), N.text2, 6); tag('tropique du Capricorne', edge(-23.44), N.sun, 6);
    // subsolar point
    const ss = proj(s.decl, t.lon);
    if (ss.vis) { ctx.fillStyle = N.sun; ctx.beginPath(); ctx.arc(ss.x, ss.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = N.bg; ctx.lineWidth = 2; ctx.stroke(); tag(`Soleil à la verticale · ${latTxt(s.decl)}`, ss, N.text, -12); }
    // town
    const tp = proj(t.lat, t.lon);
    if (tp.vis) { ctx.fillStyle = N.mine; ctx.beginPath(); ctx.arc(tp.x, tp.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = N.bg; ctx.lineWidth = 2; ctx.stroke(); tag(`${t.name} · ${latTxt(t.lat)}`, tp, N.text, 10); }
    ctx.fillStyle = N.text2; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = `400 12px ${SANS}`;
    ctx.fillText('Dessin à plat (WebGL indisponible) · nuit en sombre · tropiques en tirets', 16, H - 14);
  }

  dayRange.value = String(state.day);
  const slider = S.range(dayRange, $('#jour-out'), d => dateTxt(d), d => { state.day = d; update(); });
  const today = K.dayOfYear(YEAR, now.getMonth() + 1, now.getDate());
  let playing = false, playTimer = 0;
  const tickYear = () => { slider.set(state.day >= NDAYS ? 1 : state.day + 1); };
  function setPlaying(on) {
    playing = on; clearInterval(playTimer);
    if (on) playTimer = setInterval(tickYear, (window.GLMotion && GLMotion.reduced()) ? 400 : 90);
    if (ctl) ctl.refresh();
  }
  const ctl = S.mount ? S.mount({
    play: { toggle: () => setPlaying(!playing), playing: () => playing },
    reset: () => { setPlaying(false); slider.set(Math.min(NDAYS, today)); },
    step: d => { setPlaying(false); slider.set(Math.min(NDAYS, Math.max(1, state.day + d))); },
    view: { set: setView },
  }) : null;
  if (ctl) ctl.view(/[?&]vue=3d/.test(location.search) ? '3d' : '2d');
  window.GLGnomonTest = {
    setDay: d => slider.set(d),
    view: m => ctl && ctl.view(m), scene: () => scene,
    setDate: (m, d) => slider.set(K.dayOfYear(YEAR, m, d)),
    setTown: k => { townSel.value = k; townSel.dispatchEvent(new Event('change')); },
    answer: v => { input.value = String(v); form.requestSubmit(); },
    releve: rv, state,
    towns: TOWNS, year: YEAR,   // read by the guided practicals (ui/tp.js), never written
  };
})();
