/* SenSpaceLab v7 — outils.html?o=<id> : five stand-alone calculation tools of the Atelier (lot F, agent F4).
 * Plan docs/11_refonte_v7.md §5.2 « Outils autonomes » ; contracts docs/v7/contrats.md §4, §6.2, §6.3, §10.
 * Every number shown comes from a tested engine (GLLifetime, GLOrbitGeo, GLMission, GLLink) and carries the C mark
 * (function, arguments, test, domain). Nothing is typed by hand. Classic script, works over file://.
 * Tools: duree-de-vie (GLLifetime) · stations (GLOrbitGeo.access, 3D view with GLGroundModel when available, else map)
 *        liaison (GLLink) · donnees (GLMission.payloadBytesPerDay + GLLink.volumePerDay) · constellation (GLMission.constellationGaps).
 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $('.ou-app'); if (!app) return;
  const P = window.GLPhysics, M = window.GLMission, G = window.GLOrbitGeo, L = window.GLLink, LT = window.GLLifetime;
  const params = new URLSearchParams(location.search);
  const ROOT = (window.GLShell && GLShell.root) || './';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const buildISO = app.dataset.buildDate || '2026-12-04';
  const T0 = Date.parse(buildISO + 'T00:00:00Z');
  const reducedMotion = () => (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------------ formatting */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nf = (x, d = 0) => (isFinite(x) ? Number(x).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−') : '—');
  const unit = (x, d, u) => (u === '°' ? `${nf(x, d)}°` : `${nf(x, d)} ${u}`);
  const dateFr = ms => new Date(ms).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
  function bytesTxt(b) {
    if (b >= 1e9) return unit(b / 1e9, 2, 'Go');
    if (b >= 1e6) return unit(b / 1e6, b >= 1e8 ? 0 : 1, 'Mo');
    if (b >= 1e3) return unit(b / 1e3, b >= 1e5 ? 0 : 1, 'ko');
    return unit(b, 0, 'o');
  }
  /** A computed value with its C mark (contrats §4.7, GLMarks). */
  function val(text, o) {
    if (window.GLMarks) return GLMarks.html(text, Object.assign({ mark: 'C' }, o));
    return `<span class="gl-val">${esc(text)}</span>`;
  }

  /* ------------------------------------------------------------------ form widgets */
  function slider(id, label, min, max, step, value, fmt) {
    return `<div class="ou-field"><label for="f-${id}"><span>${label}</span><output for="f-${id}" data-out="${id}">${fmt(value)}</output></label>
      <input class="range" type="range" id="f-${id}" name="${id}" min="${min}" max="${max}" step="${step}" value="${value}" data-fmt="${id}"></div>`;
  }
  function seg(id, label, opts, value) {
    return `<fieldset class="ou-field ou-seg-field"><legend>${label}</legend><div class="gl-seg ou-seg" role="radiogroup">${opts.map(([v, t]) =>
      `<label class="ou-seg-opt"><input type="radio" name="${id}" value="${esc(v)}"${String(v) === String(value) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
  }
  function select(id, label, opts, value) {
    return `<div class="ou-field"><label for="f-${id}"><span>${label}</span></label><select class="gl-select" id="f-${id}" name="${id}">${opts.map(([v, t]) =>
      `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
  }
  function checks(id, label, opts, values) {
    return `<fieldset class="ou-field"><legend>${label}</legend><div class="ou-checks">${opts.map(([v, t]) =>
      `<label class="ou-check"><input type="checkbox" name="${id}" value="${esc(v)}"${values.includes(v) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
  }
  function toggle(id, label, on) {
    return `<label class="ou-check ou-toggle"><input type="checkbox" name="${id}"${on ? ' checked' : ''}><span>${label}</span></label>`;
  }
  const group = (title, body) => `<div class="ou-group"><h3>${title}</h3>${body}</div>`;
  function readForm(form) {
    const o = {};
    $$('input, select', form).forEach(el => {
      if (el.type === 'checkbox') { if (el.closest('.ou-checks')) { (o[el.name] = o[el.name] || []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.type === 'range' ? +el.value : el.value;
    });
    return o;
  }
  function fillRange(el) { const mn = +el.min, mx = +el.max; el.style.setProperty('--p', `${((+el.value - mn) / (mx - mn)) * 100}%`); }

  /* ------------------------------------------------------------------ SVG chart */
  function niceTicks(min, max, n = 5) {
    const span = max - min || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => span / s <= n) || 10 * mag;
    const out = []; for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  /** Line chart. x/y: { min, max, label, fmt }. series: [{ pts: [[x, y]], cls, label }]. points: [{ x, y, cls, label }].
   *  vlines/hlines: [{ v, cls, label }]. Returns an SVG string (viewBox, scales to its box). */
  function chart(o) {
    const W = o.w || 760, H = o.h || 360, m = { l: 56, r: 18, t: 16, b: 44 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const X = v => m.l + (v - o.x.min) / (o.x.max - o.x.min) * iw;
    const Y = v => m.t + ih - (v - o.y.min) / (o.y.max - o.y.min) * ih;
    const fx = o.x.fmt || (v => nf(v)), fy = o.y.fmt || (v => nf(v));
    let s = `<svg class="ou-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || '')}" preserveAspectRatio="xMidYMid meet">`;
    (o.x.ticks || niceTicks(o.x.min, o.x.max, o.x.n || 6)).forEach(v => { s += `<line class="ou-grid" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${m.t + ih}"/><text class="ou-tick" x="${X(v)}" y="${m.t + ih + 18}" text-anchor="middle">${fx(v)}</text>`; });
    (o.y.ticks || niceTicks(o.y.min, o.y.max, o.y.n || 5)).forEach(v => { s += `<line class="ou-grid" x1="${m.l}" x2="${m.l + iw}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ou-tick" x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${fy(v)}</text>`; });
    s += `<line class="ou-axis" x1="${m.l}" x2="${m.l + iw}" y1="${m.t + ih}" y2="${m.t + ih}"/><line class="ou-axis" x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ih}"/>`;
    s += `<text class="ou-axis-label" x="${m.l + iw}" y="${H - 6}" text-anchor="end">${esc(o.x.label)}</text>`;
    s += `<text class="ou-axis-label" x="${m.l}" y="${m.t - 4 < 10 ? 11 : m.t - 4}" text-anchor="start" dx="4" dy="10">${esc(o.y.label)}</text>`;
    s += `<clipPath id="ou-clip"><rect x="${m.l}" y="${m.t - 2}" width="${iw}" height="${ih + 4}"/></clipPath><g clip-path="url(#ou-clip)">`;
    (o.hlines || []).forEach(h => { s += `<line class="ou-ref ${h.cls || ''}" x1="${m.l}" x2="${m.l + iw}" y1="${Y(h.v)}" y2="${Y(h.v)}"/>${h.label ? `<text class="ou-ref-label" x="${m.l + iw - 6}" y="${Y(h.v) - 6}" text-anchor="end">${esc(h.label)}</text>` : ''}`; });
    (o.bars || []).forEach(b => { const x0 = X(b.x0), x1 = X(b.x1); s += `<rect class="ou-bar ${b.cls || ''}" x="${x0}" y="${Y(b.y)}" width="${Math.max(1, x1 - x0)}" height="${Math.max(0, Y(o.y.min) - Y(b.y))}"/>`; });
    (o.series || []).forEach(se => {
      if (!se.pts.length) return;
      const d = se.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
      s += `<path class="ou-line ${se.cls || ''}" d="${d}"/>`;
    });
    (o.vlines || []).forEach(v => { s += `<line class="ou-ref ${v.cls || ''}" x1="${X(v.v)}" x2="${X(v.v)}" y1="${m.t}" y2="${m.t + ih}"/>${v.label ? `<text class="ou-ref-label" x="${X(v.v) + 6}" y="${m.t + 12}">${esc(v.label)}</text>` : ''}`; });
    (o.points || []).forEach(p => { s += `<circle class="ou-pt ${p.cls || ''}" cx="${X(p.x)}" cy="${Y(p.y)}" r="${p.r || 4.5}"/>${p.label ? `<text class="ou-pt-label" x="${X(p.x) + 8}" y="${Y(p.y) - 8}">${esc(p.label)}</text>` : ''}`; });
    s += '</g></svg>';
    return s;
  }
  const legend = items => `<ul class="ou-legend">${items.map(([cls, t]) => `<li><svg width="28" height="10" aria-hidden="true"><line class="ou-line ${cls}" x1="1" x2="27" y1="5" y2="5"/></svg>${t}</li>`).join('')}</ul>`;
  const numRow = (label, html, sub) => `<div class="ou-num"><dt>${label}</dt><dd>${html}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;

  /* ------------------------------------------------------------------ send to the open mission (contrats §6.2) */
  let current = null; // { field, value, unit, label, why }
  function applyHref(e) { return `${ROOT}atelier.html?t=blank&apply=${e.field}:${encodeURIComponent(Array.isArray(e.value) ? e.value.join('|') : String(e.value))}`; }
  function openMission() { return window.GLOpenMission && GLOpenMission.get ? GLOpenMission.get() : null; }
  function renderSend() {
    $$('[data-send-btn]').forEach(b => {
      const m = openMission();
      b.hidden = !current;
      if (!current) return;
      b.querySelector('[data-send-text]').textContent = m ? `Envoyer à ${m.name}${m.variant ? ' · ' + m.variant : ''}` : 'Créer une mission avec cette valeur';
      b.setAttribute('href', m ? '#' : applyHref(current));
      b.dataset.mode = m ? 'send' : 'create';
      const what = b.parentNode.querySelector('[data-send-what]');
      if (what) what.textContent = current.label;
    });
  }
  function doSend(srcEl) {
    if (!current) return;
    const entry = { field: current.field, value: current.value, unit: current.unit, label: current.label, from: 'outils.html?o=' + toolId, why: current.why || null };
    if (openMission()) GLOpenMission.send(entry, { sourceEl: srcEl || $('[data-send-btn]') });
    else location.href = applyHref(current);
  }
  function setSend(e) { current = e; renderSend(); }
  if (window.GLOpenMission && GLOpenMission.on) GLOpenMission.on(renderSend);
  const sendBlock = () => `<div class="ou-actions"><a class="btn" href="#" data-send-btn hidden><svg width="16" height="16" aria-hidden="true"><use href="#i-send"/></svg><span data-send-text>Envoyer à la mission ouverte</span></a><span class="ou-send-what" data-send-what></span></div>`;
  // folded details, closed by default and remembered by the shell (.gl-fold of S1): tables, method notes (simplification S)
  const fold = (id, title, inner) => `<details class="gl-fold ou-fold" data-fold="outils.${id}"><summary>${title}</summary><div class="gl-fold-body">${inner}</div></details>`;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-send-btn]');
    if (!b || b.dataset.mode !== 'send') return;
    e.preventDefault(); doSend(b);
  });

  /* ------------------------------------------------------------------ tool shell */
  const TOOLS = {
    'duree-de-vie': { title: 'Durée de vie et rentrée', method: 'lifetime', engine: 'GLLifetime', ok: () => LT, build: buildLifetime },
    stations: { title: 'Stations sol et passages', method: 'orbitgeo', engine: 'GLOrbitGeo.access', ok: () => G && M, build: buildStations },
    liaison: { title: 'Bilan de liaison', method: 'linkbudget', engine: 'GLLink', ok: () => L, build: buildLink },
    donnees: { title: 'Budget de données', method: 'linkbudget', engine: 'GLMission et GLLink', ok: () => L && M, build: buildData },
    constellation: { title: 'Espace des choix d’une constellation', method: 'mission', engine: 'GLMission.constellationGaps', ok: () => M, build: buildConst },
  };
  const toolId = TOOLS[params.get('o')] ? params.get('o') : null;

  // palette entries: one per tool (contrats §4.3)
  if (window.GLCommands) Object.keys(TOOLS).forEach(id => {
    try { GLCommands.register({ id: 'atelier.outil-' + id, title: 'Outil : ' + TOOLS[id].title, group: 'Simulations et outils', keywords: 'outil calcul ' + id, href: 'outils.html?o=' + id }); } catch (e) { /* already registered */ }
  });

  $$('[data-tool]').forEach(a => { if (a.dataset.tool === toolId) { a.classList.add('is-active'); a.setAttribute('aria-current', 'true'); } });
  if (!toolId) { if (window.GLShell) GLShell.status('main', 'Choisis un outil'); return; }

  const T = TOOLS[toolId];
  $('[data-index]').hidden = true;
  const root = $('[data-tool-root]'); root.hidden = false;
  root.dataset.tool = toolId;
  $('[data-crumb-tool]').innerHTML = ' / <b>' + esc(T.title) + '</b>';
  const ml = $('[data-method-link]'); ml.hidden = false; ml.href = `${ROOT}methode.html?m=${T.method}`;
  const form = $('[data-params]'), out = $('[data-result]');
  if (!T.ok()) { out.innerHTML = '<p class="gl-empty">Le moteur de cet outil n’est pas chargé.</p>'; return; }

  if (window.GLCommands) {
    try {
      GLCommands.register({ id: 'atelier.send', title: 'Envoyer à la mission ouverte', group: 'Actions', keywords: 'mission envoyer valeur', shortcut: 'mod+e', allowInInput: true, when: () => !!current, run: () => doSend() });
    } catch (e) { /* the page registers it once */ }
  }
  T.build(form, out);
  form.addEventListener('submit', e => e.preventDefault());
  $$('input.range', form).forEach(fillRange);

  function timed(fn) { const t = performance.now(); fn(); const ms = performance.now() - t; if (window.GLShell) GLShell.status('main', `${T.engine} · calculé dans ce navigateur en ${nf(ms, 0)} ms`); }
  function wire(update, opts = {}) {
    let timer = 0;
    const run = () => timed(() => update(readForm(form)));
    form.addEventListener('input', e => {
      if (e.target.matches('input.range')) { fillRange(e.target); const o = form.querySelector(`[data-out="${e.target.name}"]`); if (o && o._fmt) o.textContent = o._fmt(+e.target.value); }
      clearTimeout(timer); timer = setTimeout(run, opts.debounce || 0);
    });
    form.addEventListener('change', () => { clearTimeout(timer); run(); });
    run();
  }
  function fmtOut(id, fn) { const o = form.querySelector(`[data-out="${id}"]`); if (o) o._fmt = fn; }

  /* ================================================================== 1. Durée de vie et rentrée (GLLifetime) */
  function buildLifetime(form, out) {
    const S = LT.SCENARIOS, keys = Object.keys(S);
    const fh = v => `${nf(v)} km`, fb = v => `${nf(v, 3)} m²/kg`;
    form.innerHTML = group('Orbite', slider('h', 'Altitude de départ', 200, 600, 1, 500, fh))
      + group('Soleil', seg('sun', 'Activité solaire (F10.7)', keys.map(k => [k, S[k].label]), 'fort'))
      + group('Satellite', slider('B', 'Coefficient balistique B = Cd·A/m', 0.005, 0.08, 0.001, LT.DEFAULT_B, fb)
        + `<p class="ou-help">Départ calé sur la descente réelle de GaindéSat-1A (<code>DEFAULT_B</code>). Plus B est grand, plus l’air freine.</p>`)
      + group('Comparer', toggle('real', 'Montrer la descente réelle de GaindéSat-1A', true));
    fmtOut('h', fh); fmtOut('B', fb);
    out.innerHTML = `<header class="ou-rhead"><h2>Durée de vie et rentrée</h2><p>Combien de temps le satellite reste-t-il en orbite avant de brûler dans l’atmosphère ?</p></header>
      <div class="ou-banner" data-outdomain hidden></div>
      <dl class="ou-nums" data-nums></dl>${sendBlock()}
      <figure class="ou-figure"><div data-fig></div><figcaption data-legend></figcaption></figure>
      ${fold('duree-de-vie.table', 'Selon l’activité solaire', '<div data-table></div>')}
      ${fold('duree-de-vie.method', 'Méthode et limites', `<p class="ou-note">Modèle : formules de densité du service australien de météo de l’espace (SWS), orbite circulaire, rentrée comptée à ${nf(LT.REENTRY_KM)} km, incertitude d’environ ${nf(LT.UNCERTAINTY * 100)} % de la durée restante. Les niveaux d’activité solaire sont des repères ronds (H).</p>`)}`;
    let real = null;
    if (window.GLDecay && window.GL_TLES) { const s = GLDecay.series(GL_TLES); if (s.length > 1) real = s.map(p => [(p.t - s[0].t) / 86400000, p.h]); }
    wire(v => {
      const runs = {};
      keys.forEach(k => { runs[k] = LT.decay({ h0Km: v.h, B: v.B, solar: { f107: S[k].f107, ap: S[k].ap } }); });
      const r = runs[v.sun], sc = S[v.sun];
      const args = [{ h0Km: v.h, B: v.B, solar: { f107: sc.f107, ap: sc.ap } }];
      const mk = { fn: 'GLLifetime.decay', args, test: 'tests/unit/lifetime.test.js', domain: 'orbite circulaire, 180 à 500 km (au-delà, densité extrapolée), Terre sphérique, F10.7 et Ap constants' };
      const xMax = Math.max(30, (r.reentryDay || 36500) * 1.08, v.real && real ? real[real.length - 1][0] * 1.04 : 0);
      const series = keys.map(k => ({ cls: k === v.sun ? 'is-main' : 'is-dim', pts: thin(runs[k].series.map(p => [p.day, p.hKm]), 400) }));
      if (v.real && real) series.push({ cls: 'is-real', pts: thin(real, 400) });
      const yTop = Math.max(v.h, v.real && real ? real[0][1] : 0) + 20;
      const dayFmt = xMax > 1500 ? (x => nf(x / 365.25, 0) + ' a') : (x => nf(x));
      $('[data-fig]', out).innerHTML = chart({ aria: `Altitude en fonction du temps, depuis ${v.h} km`, x: { min: 0, max: xMax, label: xMax > 1500 ? 'années' : 'jours', fmt: dayFmt },
        y: { min: 150, max: yTop, label: 'altitude (km)' }, series, hlines: [{ v: LT.REENTRY_KM, cls: 'is-limit', label: 'rentrée' }],
        points: r.reentryDay != null ? [{ x: r.reentryDay, y: LT.REENTRY_KM, cls: 'is-main' }] : [] });
      $('[data-legend]', out).innerHTML = legend([['is-main', sc.label], ['is-dim', 'Autres niveaux d’activité solaire'], ...(v.real && real ? [['is-real', 'GaindéSat-1A, altitude moyenne tirée des TLE publiés (CelesTrak)']] : [])]);
      const dom = $('[data-outdomain]', out);
      dom.hidden = !r.outOfDomain;
      dom.textContent = r.outOfDomain ? `Au-dessus de ${nf(LT.DOMAIN.maxKm)} km, la loi de densité du modèle est extrapolée sur ${nf(r.extrapolatedKm)} km : lis la durée comme un ordre de grandeur.` : '';
      const days = r.reentryDay;
      $('[data-nums]', out).innerHTML = days == null
        ? numRow('Durée en orbite', val('plus de 100 ans', mk), 'le calcul s’arrête à 36 500 jours')
        : numRow('Durée en orbite', val(unit(days, 0, 'jours'), mk), `environ ${nf(days / 365.25, 1)} ans`)
          + numRow('Incertitude', val('± ' + unit(r.uncertaintyDays, 0, 'jours'), Object.assign({}, mk, { note: 'environ 10 % de la durée restante (document SWS)' })))
          + numRow(`Rentrée si lancé le ${dateFr(T0)}`, val(dateFr(T0 + days * 86400000), Object.assign({}, mk, { args: [Object.assign({ t0Ms: T0 }, args[0])] })), sc.label.toLowerCase() + ' tout du long');
      $('[data-table]', out).innerHTML = `<table class="ou-table"><caption>Selon l’activité solaire, depuis ${nf(v.h)} km</caption><thead><tr><th scope="col">Soleil</th><th scope="col">F10.7</th><th scope="col">Durée</th></tr></thead><tbody>${keys.map(k => {
        const d = runs[k].reentryDay, a = [{ h0Km: v.h, B: v.B, solar: { f107: S[k].f107, ap: S[k].ap } }];
        return `<tr${k === v.sun ? ' class="is-current"' : ''}><th scope="row">${S[k].label}</th><td>${nf(S[k].f107)}</td><td>${d == null ? 'plus de 100 ans' : val(unit(d, 0, 'j'), { fn: 'GLLifetime.decay', args: a, test: 'tests/unit/lifetime.test.js' })}</td></tr>`;
      }).join('')}</tbody></table>`;
      setSend({ field: 'orbit.hKm', value: v.h, unit: 'km', label: `Altitude ${nf(v.h)} km`, why: days == null ? null : `durée de vie d’environ ${nf(days, 0)} jours (${sc.label.toLowerCase()})` });
    });
  }
  function thin(pts, n) { if (pts.length <= n) return pts; const k = Math.ceil(pts.length / n), o = []; for (let i = 0; i < pts.length; i += k) o.push(pts[i]); if (o[o.length - 1] !== pts[pts.length - 1]) o.push(pts[pts.length - 1]); return o; }

  /* ================================================================== 2. Stations sol et passages (GLOrbitGeo) */
  function LAND() { return Object.keys(M.PLACES).filter(k => !M.PLACES[k].sea); }
  function buildStations(form, out) {
    const fh = v => `${nf(v)} km`, fl = v => { const h = Math.floor(v), mn = Math.round((v - h) * 60); return `${h} h ${String(mn).padStart(2, '0')}`; }, fe = v => `${nf(v)}°`;
    form.innerHTML = group('Orbite', slider('h', 'Altitude', 300, 800, 5, 500, fh) + toggle('sso', 'Héliosynchrone', true)
      + `<div data-when="sso">${slider('ltan', 'Heure locale du nœud ascendant', 0, 23.5, 0.5, 10.5, fl)}</div>`
      + `<div data-when="!sso">${slider('inc', 'Inclinaison', 0, 100, 0.5, 45, fe)}</div>`)
      + group('Stations sol', checks('st', 'Villes', LAND().map(k => [k, M.PLACES[k].name]), ['dakar'])
        + slider('minEl', 'Élévation minimale (obstacles, antenne)', 0, 30, 1, M.MIN_EL_OBSTACLES, fe));
    fmtOut('h', fh); fmtOut('ltan', fl); fmtOut('inc', fe); fmtOut('minEl', fe);
    out.innerHTML = `<header class="ou-rhead"><h2>Stations sol et passages</h2><p>Sur 4 jours dès le ${dateFr(T0)} (0 h UTC) : quand le satellite est-il visible depuis tes stations ?</p></header>
      <dl class="ou-nums" data-nums></dl>${sendBlock()}
      <figure class="ou-figure ou-timeline-fig"><div data-timeline></div><figcaption>Une barre = un passage. Clique-la pour le voir en 3D ou sur la carte.</figcaption></figure>
      <section class="ou-view" aria-label="Le passage choisi">
        <div class="ou-view-head"><div class="gl-seg" role="group" aria-label="Vue du passage"><button type="button" data-v="3d" aria-pressed="true">Depuis l’antenne (3D)</button><button type="button" data-v="carte" aria-pressed="false">Carte</button></div>
          <p class="ou-pass-title" data-pass-title></p></div>
        <div class="ou-stage" data-surface="night"><div class="ou-3d" data-3d></div><div class="ou-map" data-map hidden></div>
          <p class="ou-tag" data-tag>Station générique (antennes Yagi croisées sur rotateur), satellite agrandi pour être visible</p></div>
        <div class="ou-scrub"><button class="gl-icon-btn" type="button" data-play aria-label="Jouer le passage"><svg width="18" height="18" aria-hidden="true"><use href="#i-play"/></svg></button>
          <input class="range" type="range" min="0" max="1000" value="500" step="1" data-scrub aria-label="Instant du passage">
          <span class="ou-scrub-read" data-scrub-read></span></div>
      </section>
      ${fold('stations.table', 'Détail par station', '<div data-table></div>')}
      ${fold('stations.method', 'Méthode et limites', '<p class="ou-note">Modèle : orbite circulaire, Terre sphérique, J₂ seul, pas de 20 s (<code>GLOrbitGeo.access</code>). Un passage qui chevauche un autre compte dans « toutes stations » une seule fois.</p>')}`;
    const st = { pass: null, view: '3d', f: 0.5, res: null, v: null, orbit: null };
    $$('[data-v]', out).forEach(b => b.addEventListener('click', () => { st.view = b.dataset.v; $$('[data-v]', out).forEach(x => x.setAttribute('aria-pressed', String(x === b))); showView(); }));
    $('[data-scrub]', out).addEventListener('input', e => { st.f = +e.target.value / 1000; fillRange(e.target); drawPassState(); });
    fillRange($('[data-scrub]', out));
    let playing = 0;
    $('[data-play]', out).addEventListener('click', () => {
      if (playing) { cancelAnimationFrame(playing); playing = 0; setPlayIcon(false); return; }
      if (st.f >= 0.999) st.f = 0;
      let last = 0; setPlayIcon(true);
      const step = t => { if (last) st.f = Math.min(1, st.f + (t - last) / 9000); last = t; $('[data-scrub]', out).value = st.f * 1000; fillRange($('[data-scrub]', out)); drawPassState(); if (st.f < 1) playing = requestAnimationFrame(step); else { playing = 0; setPlayIcon(false); } };
      if (reducedMotion()) { st.f = Math.min(1, st.f + 0.1); $('[data-scrub]', out).value = st.f * 1000; drawPassState(); setPlayIcon(false); return; }
      playing = requestAnimationFrame(step);
    });
    function setPlayIcon(on) { const b = $('[data-play]', out); b.querySelector('use').setAttribute('href', on ? '#i-pause' : '#i-play'); b.setAttribute('aria-label', on ? 'Pause' : 'Jouer le passage'); }
    $('[data-timeline]', out).addEventListener('click', e => { const r = e.target.closest('[data-pass]'); if (!r) return; const [k, i] = r.dataset.pass.split(':').map(Number); selectPass(k, i); });
    $('[data-timeline]', out).addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-pass]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });

    const start = () => wire(v => {
      $$('[data-when]', form).forEach(d => { const w = d.dataset.when; d.hidden = w === 'sso' ? !v.sso : !!v.sso; });
      if (!v.st.length) v.st = ['dakar'];
      const orbit = v.sso ? { hKm: v.h, sso: true, ltanH: v.ltan, epochMs: T0 } : { hKm: v.h, incDeg: v.inc, raanDeg: 0, epochMs: T0 };
      const opts = { orbit, targets: v.st, minEl: v.minEl, t0Ms: T0, days: 4, stepS: 20 };
      const res = G.access(opts);
      st.res = res; st.v = v; st.orbit = orbit;
      const mk = (extra) => Object.assign({ fn: 'GLOrbitGeo.access', args: [{ orbit, targets: v.st, minEl: v.minEl, days: 4, stepS: 20 }], test: 'tests/unit/orbitgeo.test.js', domain: 'orbite circulaire, Terre sphérique, J2 seul, pas de 20 s' }, extra || {});
      drawTimeline(res);
      const any = res.any;
      $('[data-nums]', out).innerHTML = numRow('Passages par jour', val(nf(any.passesPerDay, 1), mk()), v.st.length > 1 ? 'toutes stations' : M.PLACES[v.st[0]].name)
        + numRow('Contact par jour', val(unit(any.minutesPerDay, 1, 'min'), mk()))
        + numRow('Attente la plus longue', val(unit(any.maxGapH, 1, 'h'), mk()))
        + numRow('Attente moyenne', val(unit(any.meanGapH, 1, 'h'), mk()));
      $('[data-table]', out).innerHTML = `<table class="ou-table"><caption>Par station, moyenne sur 4 jours</caption><thead><tr><th scope="col">Station</th><th scope="col">Passages / j</th><th scope="col">Min / j</th><th scope="col">Attente max</th><th scope="col">Attente moy.</th></tr></thead><tbody>${res.targets.map(t =>
        `<tr><th scope="row">${esc(t.name)}</th><td>${val(nf(t.passesPerDay, 1), mk())}</td><td>${val(nf(t.minutesPerDay, 1), mk())}</td><td>${val(unit(t.maxGapH, 1, 'h'), mk())}</td><td>${val(unit(t.meanGapH, 1, 'h'), mk())}</td></tr>`).join('')}</tbody></table>`;
      // default pass: the highest of the first station
      const ps = res.targets[0].passes;
      let best = 0; ps.forEach((p, i) => { if (p.maxEl > ps[best].maxEl) best = i; });
      if (ps.length) selectPass(0, best); else { st.pass = null; $('[data-pass-title]', out).textContent = 'Aucun passage au-dessus de l’élévation minimale en 4 jours.'; }
      setSend({ field: 'ground.stations', value: v.st, unit: '', label: 'Stations : ' + v.st.map(k => M.PLACES[k].name).join(', '), why: `${nf(any.passesPerDay, 1)} passages par jour, attente maximale ${nf(any.maxGapH, 1)} h` });
    }, { debounce: 120 });

    function drawTimeline(res) {
      const W = 760, rowH = 30, top = 22, n = res.targets.length, H = top + n * rowH + 26, l = 104, iw = W - l - 12, total = 96 * 3600;
      const X = s => l + s / total * iw;
      let s = `<svg class="ou-chart ou-tl" viewBox="0 0 ${W} ${H}" role="group" aria-label="Passages sur 4 jours">`;
      for (let d = 0; d <= 4; d++) s += `<line class="ou-grid" x1="${X(d * 86400)}" x2="${X(d * 86400)}" y1="${top - 6}" y2="${top + n * rowH}"/>${d < 4 ? `<text class="ou-tick" x="${X(d * 86400 + 43200)}" y="${top - 8}" text-anchor="middle">${dateFr(T0 + d * 86400000)}</text>` : ''}`;
      for (let d = 0; d < 4; d++) for (const hh of [6, 12, 18]) s += `<line class="ou-grid is-fine" x1="${X((d * 24 + hh) * 3600)}" x2="${X((d * 24 + hh) * 3600)}" y1="${top}" y2="${top + n * rowH}"/>`;
      res.targets.forEach((t, k) => {
        const y = top + k * rowH;
        s += `<text class="ou-row-label" x="${l - 10}" y="${y + rowH / 2 + 4}" text-anchor="end">${esc(t.name)}</text><line class="ou-axis is-fine" x1="${l}" x2="${l + iw}" y1="${y + rowH - 4}" y2="${y + rowH - 4}"/>`;
        t.passes.forEach((p, i) => {
          const hgt = 6 + (rowH - 12) * Math.min(1, p.maxEl / 90);
          s += `<rect class="ou-pass" data-pass="${k}:${i}" tabindex="0" role="button" aria-label="${esc(t.name)}, ${dateFr(T0 + p.start * 1000)} ${utc(p.start)} UTC, élévation maximale ${nf(p.maxEl, 0)}°" x="${X(p.start)}" y="${y + rowH - 4 - hgt}" width="${Math.max(2.5, X(p.end) - X(p.start))}" height="${hgt}"/>`;
        });
      });
      s += `<text class="ou-axis-label" x="${l + iw}" y="${H - 4}" text-anchor="end">temps universel ; hauteur d’une barre = élévation maximale</text></svg>`;
      $('[data-timeline]', out).innerHTML = s;
    }
    function utc(sec) { const d = new Date(T0 + sec * 1000); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; }

    function selectPass(k, i) {
      const t = st.res.targets[k], p = t.passes[i];
      const place = M.PLACES[st.v.st[k]];
      // az/el track of the pass seen from the station, from the engine's positions (GLOrbitGeo.stateAt)
      const track = [];
      const a = p.start - 90, b = p.end + 90;
      const u = G.upVec(place.lat, place.lon), RE = P.C.R_EARTH;
      const lat = place.lat * D2R, lon = place.lon * D2R;
      const east = [-Math.sin(lon), Math.cos(lon), 0], north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
      for (let s = a; s <= b; s += 5) {
        const S = G.stateAt(st.orbit, T0 + s * 1000), d = [S.ecef[0] - RE * u[0], S.ecef[1] - RE * u[1], S.ecef[2] - RE * u[2]], r = Math.hypot(...d);
        const dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
        track.push({ s, el: Math.asin(dot(d, u) / r) * R2D, az: (Math.atan2(dot(d, east), dot(d, north)) * R2D + 360) % 360, lat: S.lat, lon: S.lon });
      }
      st.pass = { k, i, p, t, place, track };
      $$('[data-pass]', out).forEach(r => r.classList.toggle('is-sel', r.dataset.pass === `${k}:${i}`));
      $('[data-pass-title]', out).innerHTML = `${esc(t.name)}, ${dateFr(T0 + p.start * 1000)} de ${utc(p.start)} à ${utc(p.end)} UTC · élévation maximale ${val(nf(p.maxEl, 0) + '°', { fn: 'GLOrbitGeo.access', test: 'tests/unit/orbitgeo.test.js' })}`;
      st.f = 0.5; $('[data-scrub]', out).value = 500; fillRange($('[data-scrub]', out));
      showView();
    }
    function sample() { const tr = st.pass.track, x = st.f * (tr.length - 1), j = Math.min(tr.length - 2, Math.floor(x)), w = x - j, A = tr[j], B = tr[j + 1]; let daz = B.az - A.az; if (daz > 180) daz -= 360; if (daz < -180) daz += 360; return { s: A.s + (B.s - A.s) * w, el: A.el + (B.el - A.el) * w, az: (A.az + daz * w + 360) % 360, lat: A.lat + (B.lat - A.lat) * w, lon: A.lon + (B.lon - A.lon) * w }; }
    function drawPassState() {
      if (!st.pass) return;
      const q = sample();
      $('[data-scrub-read]', out).innerHTML = `${utc(q.s)} UTC · élévation ${val(nf(q.el, 0) + '°', { fn: 'GLOrbitGeo.stateAt', test: 'tests/unit/orbitgeo.test.js' })} · azimut ${val(nf(q.az, 0) + '°', { fn: 'GLOrbitGeo.stateAt', test: 'tests/unit/orbitgeo.test.js' })}`;
      if (st.view === '3d' && three.model) { three.model.setSatellite(q.az, q.el); three.viewer.kick(); }
      if (st.view === 'carte') drawMapState(q);
    }
    function showView() {
      if (!st.pass) return;
      const is3d = st.view === '3d';
      $('[data-3d]', out).hidden = !is3d; $('[data-map]', out).hidden = is3d; $('[data-tag]', out).hidden = !is3d;
      if (is3d) ensure3d().then(ok => { if (!ok) { st.view = 'carte'; $$('[data-v]', out).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === 'carte'))); $('[data-v="3d"]', out).disabled = true; showView(); return; } three.model.setMinElevation(st.v.minEl); realPath(); const q = sample(); three.model.setSatellite(q.az, q.el, { instant: true }); drawPassState(); });
      else { drawMap(); drawPassState(); }
    }

    /* --- 3D: generic station (GLGroundModel, agent A2) on the shared viewer (GLCubeSat.viewer); three.js loaded on demand */
    const three = { promise: null, viewer: null, model: null };
    function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = ROOT + 'assets/' + src; s.onload = res; s.onerror = () => rej(new Error(src)); document.body.appendChild(s); }); }
    function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
    function ensure3d() {
      if (three.promise) return three.promise;
      three.promise = (async () => {
        if (!webgl()) return false;
        try {
          for (const f of ['vendor/three.min.js', 'js/ui/scene3d/sat.js', 'js/ui/scene3d/ground.js', 'js/ui/cubesat3d.js']) {
            const g = { 'vendor/three.min.js': 'THREE', 'js/ui/scene3d/sat.js': 'GLSatModel', 'js/ui/scene3d/ground.js': 'GLGroundModel', 'js/ui/cubesat3d.js': 'GLCubeSat' }[f];
            if (!window[g]) await loadScript(f);
          }
          if (!window.GLCubeSat || !GLCubeSat.viewer || !window.GLGroundModel) return false;
          const host = $('[data-3d]', out);
          three.viewer = GLCubeSat.viewer(host, { env: 'dusk', reduced: reducedMotion(), quality: matchMedia('(max-width: 767px)').matches ? 'low' : 'high' });
          three.model = GLGroundModel.create(THREE, { kind: 'yagi', minElDeg: st.v.minEl, reduced: reducedMotion(), sky: true, quality: matchMedia('(max-width: 767px)').matches ? 'low' : 'high' });
          three.viewer.add(three.model);
          const view = three.model.view || {};
          three.viewer.frame(three.model.bounds(null, true, { core: true }), { instant: true, az: view.az ?? -2.5, el: view.el ?? 0.16, pad: view.pad || 0.9, offset: view.offset });
          if (window.GLMotion && GLMotion.onChange) GLMotion.onChange(r => three.viewer.setReduced(r));
          return true;
        } catch (e) { return false; }
      })();
      return three.promise;
    }

    /** The ground model draws a generic demo pass (dashed). Replace its points by the real pass of the engine, so the
     *  dashed arc and the satellite follow the same path. Request to A2: a public setPassPath(azEl[]) (docs/demandes/v7-F4.md). */
    function realPath() {
      if (!three.model || !st.pass) return;
      let path = null;
      three.model.group.traverse(x => { if (x.isLine && x.material && x.material.isLineDashedMaterial && Math.abs(x.material.dashSize - 0.06) < 1e-6) path = x; });
      if (!path) return;
      const a = path.geometry.attributes.position, R = Math.hypot(a.getX(0), a.getY(0), a.getZ(0));
      const pts = st.pass.track.filter(q => q.el >= -3).map(q => { const v = GLGroundModel.azElToVector(q.az, q.el); return new THREE.Vector3(v[0] * R, v[1] * R, v[2] * R); });
      if (pts.length < 2) return;
      path.geometry.dispose();
      path.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      path.computeLineDistances();
      three.viewer.kick();
    }

    /* --- map: equirectangular, Senegal outline (Natural Earth 1:50m, public domain, same ring as scene3d/earth.js) */
    const MAP = { lon0: -36, lon1: 6, lat0: -2, lat1: 32, W: 760, H: 0 };
    MAP.H = Math.round(MAP.W * (MAP.lat1 - MAP.lat0) / (MAP.lon1 - MAP.lon0) / Math.cos(15 * D2R));
    const mx = lon => (lon - MAP.lon0) / (MAP.lon1 - MAP.lon0) * MAP.W, my = lat => (MAP.lat1 - lat) / (MAP.lat1 - MAP.lat0) * MAP.H;
    function drawMap() {
      const p = st.pass, v = st.v;
      let s = `<svg class="ou-mapsvg" viewBox="0 0 ${MAP.W} ${MAP.H}" role="img" aria-label="Carte : cercles de visibilité des stations et trace du passage">`;
      for (let lo = -30; lo <= 0; lo += 10) s += `<line class="ou-mgrid" x1="${mx(lo)}" x2="${mx(lo)}" y1="0" y2="${MAP.H}"/><text class="ou-mtick" x="${mx(lo) + 4}" y="${MAP.H - 6}">${Math.abs(lo)}° O</text>`;
      for (let la = 0; la <= 30; la += 10) s += `<line class="ou-mgrid" x1="0" x2="${MAP.W}" y1="${my(la)}" y2="${my(la)}"/><text class="ou-mtick" x="4" y="${my(la) - 4}">${la}° N</text>`;
      s += `<path class="ou-senegal" d="M${senegal().map(([lo, la]) => `${mx(lo).toFixed(1)},${my(la).toFixed(1)}`).join('L')}Z"/>`;
      v.st.forEach(id => {
        const pl = M.PLACES[id], c = G.visibilityCircle(pl.lat, pl.lon, v.h, v.minEl, 96);
        s += `<path class="ou-vis${id === v.st[p.k] ? ' is-sel' : ''}" d="M${c.map(([la, lo]) => `${mx(lo).toFixed(1)},${my(la).toFixed(1)}`).join('L')}Z"/><circle class="ou-station" cx="${mx(pl.lon)}" cy="${my(pl.lat)}" r="3"/>`;
      });
      const tr = p.track.map(q => [q.lon, q.lat]);
      // extend the track ±10 min around the pass to show where it comes from
      const ext = []; for (let s2 = p.p.start - 600; s2 <= p.p.end + 600; s2 += 20) { const S = G.stateAt(st.orbit, T0 + s2 * 1000); ext.push([S.lon, S.lat]); }
      s += `<path class="ou-track" d="M${ext.map(([lo, la]) => `${mx(lo).toFixed(1)},${my(la).toFixed(1)}`).join('L')}"/>`;
      s += `<path class="ou-track is-in" d="M${tr.map(([lo, la]) => `${mx(lo).toFixed(1)},${my(la).toFixed(1)}`).join('L')}"/>`;
      s += `<circle class="ou-sat" data-map-sat r="5"/><text class="ou-mlabel" x="${mx(p.place.lon) + 8}" y="${my(p.place.lat) + 14}">${esc(p.place.name)}</text></svg>`;
      $('[data-map]', out).innerHTML = s + `<p class="ou-map-cap">Cercle : là où le satellite est vu au-dessus de ${nf(v.minEl)}° depuis la station (<code>GLOrbitGeo.visibilityCircle</code>). Trait : trace au sol (<code>GLOrbitGeo.stateAt</code>), plein pendant le passage.</p>`;
    }
    function drawMapState(q) { const c = $('[data-map-sat]', out); if (c) { c.setAttribute('cx', mx(q.lon)); c.setAttribute('cy', my(q.lat)); } }
    start();
  }

  /* ================================================================== 3. Bilan de liaison (GLLink) */
  function buildLink(form, out) {
    const PR = L.PRESETS, fh = v => `${nf(v)} km`, fe = v => `${nf(v)}°`;
    form.innerHTML = group('Liaison', seg('preset', 'Hypothèses', [['uhf1A', 'Descente de 1A'], ['uplinkFleuve', 'Montée FLEUVE']], 'uhf1A')
      + `<p class="ou-help" data-preset-label></p>`
      + select('rb', 'Débit', M.BITRATES.map(b => [b, `${nf(b)} bit/s`]).concat([[300, '300 bit/s']]).sort((a, b) => a[0] - b[0]), PR.uhf1A.rb))
      + group('Géométrie', slider('h', 'Altitude', 300, 800, 5, 500, fh) + slider('el', 'Élévation du satellite', 0, 90, 1, 30, fe))
      + `<div data-when="down">${group('Station au sol', seg('ant', 'Antenne', [['fixed', 'Fixe'], ['yagi', 'Yagi orientable']], 'fixed') + seg('env', 'Bruit', [['city', 'En ville'], ['quiet', 'Site calme']], 'city'))}</div>`;
    fmtOut('h', fh); fmtOut('el', fe);
    out.innerHTML = `<header class="ou-rhead"><h2>Bilan de liaison</h2><p>Le signal arrive-t-il avec assez de marge ? La marge doit rester positive.</p></header>
      <dl class="ou-nums" data-nums></dl>${sendBlock()}
      <figure class="ou-figure"><div data-fig></div><figcaption data-legend></figcaption></figure>
      ${fold('liaison.ladder', 'Bilan ligne par ligne', '<div data-ladder></div>')}
      ${fold('liaison.method', 'Méthode et limites', `<p class="ou-note">Modèle : chaîne de la New SMAD (Wertz et al., 2011), Terre sphérique, orbite circulaire ; pertes atmosphériques, de polarisation et de pointage données en entrée. Les puissances, gains et températures de bruit sont des hypothèses (H) écrites dans le moteur, avec leur origine.</p>`)}`;
    wire(v => {
      const base = PR[v.preset], down = base.dir === 'down';
      $$('[data-when]', form).forEach(d => { d.hidden = !down; });
      $('[data-preset-label]', form).textContent = base.label;
      const p = Object.assign({}, base, { rb: +v.rb }, down ? { rxAnt: v.ant, env: v.env } : {});
      const b = L.budget(p, v.el, v.h), curve = L.marginCurve(p, v.h, 1), minEl = L.minElevation(p, v.h);
      const args = [{ preset: v.preset, rb: +v.rb, rxAnt: p.rxAnt, env: p.env }, v.el, v.h];
      const mk = { fn: 'GLLink.budget', args, test: 'tests/unit/linkbudget.test.js', domain: 'liaison en vue directe, 100 MHz à quelques GHz, sans pluie ni scintillation' };
      const verdict = { clear: 'passe', marginal: 'limite (sous la marge système)', lost: 'ne passe pas' }[b.verdict];
      $('[data-nums]', out).innerHTML = numRow('Marge à ' + nf(v.el) + '°', `<span class="ou-big" data-verdict="${b.verdict}">${val(unit(b.margin, 1, 'dB'), mk)}</span>`, verdict)
        + numRow('Eb/N0 reçu', val(unit(b.ebn0, 1, 'dB'), mk), `il faut ${nf(b.need, 1)} dB avec la marge système`)
        + numRow('Distance', val(unit(b.dKm, 0, 'km'), Object.assign({}, mk, { fn: 'GLPhysics.slantRange', args: [v.el, v.h], test: 'tests/unit/physics.test.js' })))
        + numRow('Élévation minimale', minEl == null ? val('jamais', { fn: 'GLLink.minElevation', test: 'tests/unit/linkbudget.test.js' }) : val(unit(minEl, 1, '°'), { fn: 'GLLink.minElevation', args: [args[0], v.h], test: 'tests/unit/linkbudget.test.js' }), 'en dessous, la marge est négative');
      const ys = curve.map(c => c.margin), yMin = Math.min(-6, Math.floor(Math.min(...ys) / 5) * 5), yMax = Math.max(6, Math.ceil(Math.max(...ys) / 5) * 5);
      $('[data-fig]', out).innerHTML = chart({ aria: 'Marge en fonction de l’élévation', x: { min: 0, max: 90, label: 'élévation (°)', ticks: [0, 15, 30, 45, 60, 75, 90], fmt: x => nf(x) + '°' }, y: { min: yMin, max: yMax, label: 'marge (dB)' },
        series: [{ cls: 'is-main', pts: curve.map(c => [c.el, c.margin]) }], hlines: [{ v: 0, cls: 'is-limit', label: 'marge nulle' }],
        vlines: minEl != null && minEl > 0 ? [{ v: minEl, cls: 'is-limit' }] : [], points: [{ x: v.el, y: b.margin, cls: 'is-mine' }] });
      $('[data-legend]', out).innerHTML = legend([['is-main', 'Marge sur tout le passage, de l’horizon au zénith'], ['is-limit', 'Marge nulle et élévation minimale']]);
      const mx = Math.max(...b.lines.map(x => Math.abs(x.value)).filter(x => x < 400));
      $('[data-ladder]', out).innerHTML = `<table class="ou-table ou-ladder"><caption>Bilan ligne par ligne à ${nf(v.el)}° (<code>GLLink.budget</code>)</caption><thead><tr><th scope="col">Ligne</th><th scope="col">Valeur</th><th scope="col"><span class="sr-only">Échelle</span></th></tr></thead><tbody>${b.lines.map(x => {
        const isC = x.src === 'C', w = Math.min(100, Math.abs(x.value) / mx * 100);
        const m = isC ? val(unit(x.value, x.unit === 'km' ? 0 : 1, x.unit), mk) : val(unit(x.value, 1, x.unit), { mark: 'H', note: x.src === 'H' ? 'hypothèse écrite dans le moteur (PRESETS)' : 'origine : ' + x.src, fn: 'GLLink.PRESETS.' + v.preset });
        return `<tr class="${x.id === 'margin' ? 'is-current' : ''}"><th scope="row">${esc(x.line)}</th><td>${m}</td><td>${x.unit === 'km' || Math.abs(x.value) > 400 ? '' : `<span class="ou-dbbar${x.value < 0 ? ' is-neg' : ''}" style="--w:${w.toFixed(1)}%"></span>`}</td></tr>`;
      }).join('')}</tbody></table>`;
      setSend({ field: 'radio.rb', value: +v.rb, unit: 'bit/s', label: `Débit ${nf(+v.rb)} bit/s`, why: `marge ${nf(b.margin, 1)} dB à ${nf(v.el)}° d’élévation` });
    });
  }

  /* ================================================================== 4. Budget de données (GLMission + GLLink) */
  function buildData(form, out) {
    const fh = v => `${nf(v)} km`, fi = v => `${nf(v)} par jour`, fm = v => `${nf(v)} par jour`, fo = v => `${nf(v)} octets`;
    form.innerHTML = group('Charge utile', seg('type', 'Ce qu’elle produit', [['camera', 'Images'], ['relay', 'Messages']], 'camera')
      + `<div data-when="camera">${slider('img', 'Images', 1, 20, 1, 4, fi)}${select('px', 'Taille d’une image', [[512, '512 × 512 pixels'], [1024, '1 024 × 1 024 pixels'], [2048, '2 048 × 2 048 pixels']], 1024)}${seg('bands', 'Bandes de couleur', [[1, '1'], [3, '3'], [4, '4']], 3)}</div>`
      + `<div data-when="relay">${slider('msg', 'Messages', 10, 2000, 10, 200, fm)}${slider('bpm', 'Taille d’un message', 10, 200, 2, 40, fo)}</div>`)
      + group('Radio et sol', select('rb', 'Débit de descente', M.BITRATES.map(b => [b, `${nf(b)} bit/s`]), 2400)
        + select('st', 'Station', LAND().map(k => [k, M.PLACES[k].name]), 'dakar')
        + seg('ant', 'Antenne', [['fixed', 'Fixe'], ['yagi', 'Yagi orientable']], 'fixed') + seg('env', 'Bruit', [['city', 'En ville'], ['quiet', 'Site calme']], 'city'))
      + group('Orbite', slider('h', 'Altitude (héliosynchrone)', 300, 800, 5, 500, fh));
    fmtOut('h', fh); fmtOut('img', fi); fmtOut('msg', fm); fmtOut('bpm', fo);
    out.innerHTML = `<header class="ou-rhead"><h2>Budget de données</h2><p>La radio peut-elle descendre chaque jour tout ce que la charge utile produit ?</p></header>
      <dl class="ou-nums" data-nums></dl>${sendBlock()}
      <figure class="ou-figure"><div data-fig></div><figcaption data-legend></figcaption></figure>
      ${fold('donnees.method', 'Méthode et limites', `<p class="ou-note">Production : <code>GLMission.payloadBytesPerDay</code> (images brutes, sans compression). Descente : passages sur 4 jours (<code>GLMission.simulatePasses</code>, élévation minimale ${nf(M.MIN_EL_OBSTACLES)}° pour les obstacles), puis octets reçus seulement quand la marge du bilan de liaison est positive (<code>GLLink.volumePerDay</code>, hypothèses de la descente de GaindéSat-1A).</p>`)}`;
    wire(v => {
      $$('[data-when]', form).forEach(d => { d.hidden = d.dataset.when !== v.type; });
      const pl = v.type === 'camera' ? { type: 'camera', imagesPerDay: v.img, px: +v.px, bands: +v.bands, bits: 8 } : { type: 'relay', messagesPerDay: v.msg, bytesPerMsg: v.bpm };
      const produced = M.payloadBytesPerDay(pl);
      const place = M.PLACES[v.st], inc = M.ssoInclination(v.h);
      const sim = M.simulatePasses({ hKm: v.h, incDeg: inc, stations: [{ lat: place.lat, lon: place.lon, minEl: M.MIN_EL_OBSTACLES }], days: 4 });
      const linkP = rb => Object.assign({}, L.PRESETS.uhf1A, { rb, rxAnt: v.ant, env: v.env });
      const cap = rb => L.volumePerDay(linkP(rb), sim.passes, v.h, 4, M.MIN_EL_OBSTACLES);
      const caps = M.BITRATES.map(rb => ({ rb, b: cap(rb) }));
      const mine = caps.find(c => c.rb === +v.rb).b;
      const enough = caps.find(c => c.b >= produced);
      const mkP = { fn: 'GLMission.payloadBytesPerDay', args: [pl], test: 'tests/unit/mission.test.js' };
      const mkC = rb => ({ fn: 'GLLink.volumePerDay', args: [{ preset: 'uhf1A', rb, rxAnt: v.ant, env: v.env }, `${sim.passes.length} passages`, v.h, 4, M.MIN_EL_OBSTACLES], test: 'tests/unit/linkbudget.test.js', domain: 'passages en grand cercle, rotation de la Terre ignorée pendant le passage' });
      const ratio = mine > 0 ? produced / mine : Infinity;
      $('[data-nums]', out).innerHTML = numRow('Produit par jour', val(bytesTxt(produced), mkP))
        + numRow(`Descendable par jour à ${nf(+v.rb)} bit/s`, val(bytesTxt(mine), mkC(+v.rb)), `${nf(sim.passesPerDay, 1)} passages par jour au-dessus de ${place.name}`)
        + numRow('Bilan', mine >= produced ? `<span class="ou-big ou-word" data-verdict="clear">Tout descend</span>` : isFinite(ratio) ? `<span class="ou-big ou-word" data-verdict="lost">Il manque</span> <span class="ou-big" data-verdict="lost">${val(nf((1 - 1 / ratio) * 100, 0) + ' %', mkC(+v.rb))}</span>` : `<span class="ou-big ou-word" data-verdict="lost">Rien ne descend</span>`, mine >= produced ? `marge : ${bytesTxt(mine - produced)} par jour` : `${bytesTxt(produced - mine)} restent à bord chaque jour`)
        + numRow('Débit le plus bas qui suffit', enough ? val(unit(enough.rb, 0, 'bit/s'), mkC(enough.rb)) : `<span class="ou-word">Aucun des débits proposés</span>`, enough ? '' : 'ajoute une station ou réduis la production');
      const lg = b => Math.log10(Math.max(b, 100)), all = [produced, ...caps.map(c => c.b)].filter(b => b > 0);
      const yLo = Math.floor(Math.min(...all.map(lg))) - 1, yHi = Math.ceil(Math.max(...all.map(lg)) + 0.15);
      const ticks = []; for (let k = yLo; k <= yHi; k++) ticks.push(k);
      $('[data-fig]', out).innerHTML = chart({ aria: 'Volume descendable par jour selon le débit, et volume produit', x: { min: 0, max: caps.length, label: 'débit (bit/s)', ticks: [], fmt: () => '' }, y: { min: yLo, max: yHi, label: 'volume par jour (échelle logarithmique)', ticks, fmt: k => ['1 o', '10 o', '100 o', '1 ko', '10 ko', '100 ko', '1 Mo', '10 Mo', '100 Mo', '1 Go', '10 Go', '100 Go'][k] || '' },
        bars: caps.map((c, i) => ({ x0: i + 0.18, x1: i + 0.82, y: lg(c.b), cls: (c.rb === +v.rb ? 'is-mine' : '') + (c.b >= produced ? ' is-ok' : '') })),
        hlines: [{ v: lg(produced), cls: 'is-need', label: 'produit par la charge utile' }] }).replace('</g></svg>', '</g>' + caps.map((c, i) => `<text class="ou-tick" x="${56 + (i + 0.5) / caps.length * (760 - 74)}" y="${360 - 44 + 18}" text-anchor="middle">${nf(c.rb)}</text>`).join('') + '</svg>');
      $('[data-legend]', out).innerHTML = `<ul class="ou-legend"><li><span class="ou-sw is-mine"></span>Débit choisi</li><li><span class="ou-sw is-ok"></span>Débit qui suffit</li><li><span class="ou-sw"></span>Débit qui ne suffit pas</li></ul><p>Plus le débit monte, plus il faut de signal : au-delà d’un certain débit, la marge devient négative sur une partie du passage et le volume cesse de croître.</p>`;
      const pick = enough ? enough.rb : +v.rb;
      setSend({ field: 'radio.rb', value: pick, unit: 'bit/s', label: `Débit ${nf(pick)} bit/s`, why: `pour descendre ${bytesTxt(produced)} par jour depuis ${place.name}` });
    }, { debounce: 150 });
  }

  /* ================================================================== 5. Espace des choix d'une constellation (GLMission.constellationGaps) */
  function buildConst(form, out) {
    const fh = v => `${nf(v)} km`, fe = v => `${nf(v)}°`, fn = v => `${nf(v)} satellite${v > 1 ? 's' : ''}`;
    const tg = Object.keys(M.TARGETS).map(k => [k, M.TARGETS[k].name]).concat(Object.keys(M.PLACES).map(k => [k, M.PLACES[k].name]));
    form.innerHTML = group('Lieu à surveiller', select('target', 'Cible', tg, 'bakel') + slider('minEl', 'Élévation minimale', 0, 30, 1, M.MIN_EL_OBSTACLES, fe))
      + group('Orbite', slider('h', 'Altitude (héliosynchrone)', 400, 800, 10, 500, fh) + slider('dRaan', 'Écart entre les nœuds de deux plans', 15, 90, 5, 45, fe))
      + group('Ton choix', slider('N', 'Nombre de satellites', 1, 8, 1, 4, fn) + seg('mode', 'Disposition', [['plane', 'Dans un plan'], ['raan', 'Un plan chacun']], 'raan'));
    fmtOut('h', fh); fmtOut('minEl', fe); fmtOut('dRaan', fe); fmtOut('N', fn);
    out.innerHTML = `<header class="ou-rhead"><h2>Espace des choix d’une constellation</h2><p>Combien de satellites, et comment les disposer ? Deux grandeurs, toujours ensemble : l’attente moyenne et l’attente maximale entre deux contacts.</p></header>
      <dl class="ou-nums" data-nums></dl>${sendBlock()}
      <figure class="ou-figure"><div data-fig></div><figcaption data-legend></figcaption></figure>
      ${fold('constellation.table', 'Tableau des attentes, de 1 à 8 satellites', '<div data-table></div>')}
      ${fold('constellation.method', 'Méthode et limites', `<p class="ou-note">Modèle : <code>GLMission.constellationGaps</code>, 6 jours au pas de 20 s, orbite circulaire héliosynchrone, Terre sphérique, J₂ seul. « Dans un plan » : satellites également espacés sur la même orbite. « Un plan chacun » : orbites dont les nœuds sont décalés de l’écart choisi. Les passages qui se chevauchent comptent pour un seul contact.</p>`)}`;
    const cache = new Map();
    let job = 0;
    wire(v => {
      const key = [v.target, v.minEl, v.h, v.dRaan].join('|'), my = ++job;
      const todo = [];
      for (const mode of ['plane', 'raan']) for (let N = 1; N <= 8; N++) todo.push({ mode, N });
      const res = cache.get(key) || {};
      cache.set(key, res);
      const argsOf = (mode, N) => ({ hKm: v.h, N, mode, dRaanDeg: mode === 'raan' ? v.dRaan : undefined, targets: [v.target], minEl: v.minEl });
      const draw = () => render(v, res, argsOf);
      const step = () => {
        if (my !== job) return;
        const t0 = performance.now();
        while (todo.length && performance.now() - t0 < 14) {
          const { mode, N } = todo.shift(), k = mode + N;
          if (res[k]) continue;
          res[k] = N === 1 && res[(mode === 'plane' ? 'raan' : 'plane') + 1] ? res[(mode === 'plane' ? 'raan' : 'plane') + 1] : M.constellationGaps(argsOf(mode, N));
        }
        draw();
        const done = Object.keys(res).length;
        if (window.GLShell) GLShell.status('main', todo.length ? `GLMission.constellationGaps · ${done} sur 16 configurations calculées` : `GLMission.constellationGaps · 16 configurations calculées dans ce navigateur`);
        if (todo.length) setTimeout(step, 0);
      };
      step();
    }, { debounce: 200 });

    function render(v, res, argsOf) {
      const mk = (mode, N) => ({ fn: 'GLMission.constellationGaps', args: [argsOf(mode, N)], test: 'tests/unit/mission.test.js', domain: 'orbite circulaire héliosynchrone, Terre sphérique, J2 seul, 6 jours au pas de 20 s' });
      const sel = res[v.mode + v.N];
      const name = (M.TARGETS[v.target] || M.PLACES[v.target]).name;
      $('[data-nums]', out).innerHTML = sel
        ? numRow('Attente maximale', `<span class="ou-big">${val(unit(sel.maxGapH, 1, 'h'), mk(v.mode, v.N))}</span>`, `${v.N} satellite${v.N > 1 ? 's' : ''}, ${v.mode === 'plane' ? 'dans un plan' : 'un plan chacun'}, au-dessus de ${name}`)
          + numRow('Attente moyenne', `<span class="ou-big">${val(unit(sel.meanGapH, 1, 'h'), mk(v.mode, v.N))}</span>`)
          + numRow('Contacts par jour', val(nf(sel.contactsPerDay, 1), mk(v.mode, v.N)))
          + numRow('Contact par jour', val(unit(sel.minutesPerDay, 1, 'min'), mk(v.mode, v.N)))
        : '<p class="ou-wait">Calcul en cours…</p>';
      const pts = (mode, k) => { const o = []; for (let N = 1; N <= 8; N++) if (res[mode + N]) o.push([N, res[mode + N][k]]); return o; };
      const all = Object.values(res).map(r => r.maxGapH), yMax = Math.max(6, ...all) * 1.1;
      const points = sel ? [{ x: v.N, y: sel.maxGapH, cls: 'is-mine' }, { x: v.N, y: sel.meanGapH, cls: 'is-mine is-hollow' }] : [];
      $('[data-fig]', out).innerHTML = chart({ aria: 'Attente moyenne et maximale selon le nombre de satellites', x: { min: 0.7, max: 8.3, label: 'nombre de satellites', ticks: [1, 2, 3, 4, 5, 6, 7, 8] }, y: { min: 0, max: yMax, label: 'attente entre deux contacts (h)' },
        series: [{ cls: 'is-plane', pts: pts('plane', 'maxGapH') }, { cls: 'is-plane is-dash', pts: pts('plane', 'meanGapH') }, { cls: 'is-raan', pts: pts('raan', 'maxGapH') }, { cls: 'is-raan is-dash', pts: pts('raan', 'meanGapH') }],
        points, vlines: [{ v: v.N, cls: 'is-cursor' }] });
      $('[data-legend]', out).innerHTML = legend([['is-raan', 'Un plan chacun : attente maximale'], ['is-raan is-dash', 'Un plan chacun : attente moyenne'], ['is-plane', 'Dans un plan : attente maximale'], ['is-plane is-dash', 'Dans un plan : attente moyenne']]);
      $('[data-table]', out).innerHTML = `<table class="ou-table"><caption>Attente entre deux contacts au-dessus de ${esc(name)}, en heures (moyenne / maximale)</caption><thead><tr><th scope="col">Satellites</th><th scope="col">Dans un plan</th><th scope="col">Un plan chacun</th></tr></thead><tbody>${[1, 2, 3, 4, 5, 6, 7, 8].map(N => {
        const c = mode => { const r = res[mode + N]; return r ? `${val(nf(r.meanGapH, 1), mk(mode, N))} / ${val(nf(r.maxGapH, 1), mk(mode, N))}` : '…'; };
        return `<tr${N === v.N ? ' class="is-current"' : ''}><th scope="row">${N}</th><td${N === v.N && v.mode === 'plane' ? ' class="is-pick"' : ''}>${c('plane')}</td><td${N === v.N && v.mode === 'raan' ? ' class="is-pick"' : ''}>${c('raan')}</td></tr>`;
      }).join('')}</tbody></table>`;
      setSend({ field: 'orbit.nSat', value: v.N, unit: '', label: `${v.N} satellite${v.N > 1 ? 's' : ''} (${v.mode === 'plane' ? 'dans un plan' : 'un plan chacun'})`, why: sel ? `attente maximale ${nf(sel.maxGapH, 1)} h, moyenne ${nf(sel.meanGapH, 1)} h au-dessus de ${name}` : null });
    }
  }

  /* ------------------------------------------------------------------ Senegal outline (Natural Earth 1:50m, public domain) */
  function senegal() { return '-12.28,14.81 -12.19,14.65 -12.23,14.46 -12.11,14.32 -12.02,14.21 -12.02,13.98 -11.96,13.87 -11.98,13.79 -12.05,13.63 -11.9,13.44 -11.83,13.32 -11.76,13.39 -11.63,13.37 -11.56,13.24 -11.49,13.09 -11.44,12.99 -11.42,12.83 -11.44,12.63 -11.45,12.53 -11.39,12.4 -11.57,12.43 -11.89,12.4 -12.15,12.38 -12.4,12.34 -12.53,12.38 -12.71,12.43 -12.89,12.52 -12.99,12.49 -13.06,12.49 -13.06,12.61 -13.14,12.64 -13.37,12.65 -13.73,12.67 -14.35,12.68 -14.96,12.68 -15.2,12.68 -15.58,12.49 -15.84,12.44 -16.14,12.46 -16.34,12.4 -16.52,12.35 -16.71,12.35 -16.79,12.47 -16.68,12.56 -16.55,12.61 -16.45,12.58 -16.45,12.62 -16.6,12.72 -16.67,12.62 -16.75,12.58 -16.78,12.67 -16.77,12.88 -16.76,13.06 -16.65,13.15 -16.23,13.16 -15.83,13.16 -15.81,13.32 -15.66,13.36 -15.29,13.4 -15.21,13.49 -15.15,13.56 -15.02,13.51 -14.87,13.44 -14.67,13.35 -14.44,13.27 -14.25,13.24 -14.01,13.3 -13.85,13.33 -13.85,13.48 -13.98,13.54 -14.2,13.52 -14.33,13.49 -14.51,13.56 -14.66,13.64 -14.77,13.67 -14.93,13.78 -15.11,13.81 -15.27,13.79 -15.43,13.73 -15.51,13.59 -16,13.59 -16.56,13.59 -16.65,13.77 -16.77,13.9 -16.64,14.01 -16.74,14 -16.8,14.09 -16.88,14.21 -16.97,14.4 -17.08,14.48 -17.17,14.64 -17.26,14.7 -17.42,14.72 -17.53,14.75 -17.41,14.79 -17.15,14.92 -16.84,15.29 -16.57,15.73 -16.5,15.92 -16.48,16.1 -16.4,16.23 -16.3,16.45 -16.17,16.55 -16.07,16.51 -15.96,16.49 -15.62,16.51 -15.38,16.58 -15.12,16.6 -15.05,16.64 -14.96,16.68 -14.79,16.65 -14.54,16.66 -14.3,16.58 -14.09,16.42 -13.97,16.26 -13.87,16.15 -13.71,16.17 -13.56,16.14 -13.46,16.09 -13.35,15.97 -13.26,15.7 -13.14,15.6 -13.08,15.51 -12.99,15.5 -12.86,15.34 -12.86,15.24 -12.77,15.19 -12.66,15.08 -12.46,14.98 -12.3,14.82'
    .split(' ').map(p => p.split(',').map(Number)); }
})();
