/* SenSpaceLab v7 — page « GaindéSat-1A, 523 jours » (gaindesat-1a.html), lot D, agent D2. Plan docs/11_refonte_v7.md §4.8.
 *
 * Editorial story (Newsreader) + technical proofs (Plex Mono, S/C/H marks). Every figure comes from:
 *   - a row of GL_MISSIONS['gaindesat-1a'] (mark S with a GL_SOURCES id, or mark C: the calc is run here by its engine),
 *   - or an engine called here (GLDecay for the descent curve), marked C with its function.
 * Nothing calculated is typed in this file. Option A: nothing from the SunuGround study (no beacon field is read).
 *
 * 3D: ONE GLScene (contract §8.1) drives the Player (GLPlayer.mount density 'full', contract §8.4, passed as `scene`)
 * and a second view of the same renderer shows the generic exploded CubeSat. Without WebGL, the Player draws its
 * own 2D view and the CubeSat chapter shows a real photo of a 1U structure.
 *
 * window.__recit exposes { player, scene, cube, rows, crossing } to tests/e2e/recit-1a.spec.js.
 */
(function () {
  'use strict';
  const W = window, doc = document;
  const $ = (s, r) => (r || doc).querySelector(s), $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const NB = ' ', NNB = ' ';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const url = p => (W.GLShell && GLShell.url ? GLShell.url(p) : p);
  const isStatic = () => doc.documentElement.classList.contains('static');
  const reduced = () => isStatic() || (W.GLMotion ? GLMotion.reduced() : false);
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MONTHS_S = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const longDate = ms => { const d = new Date(ms); return d.getUTCDate() + (d.getUTCDate() === 1 ? 'er' : '') + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const shortDate = iso => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(iso || ''); if (!m) return iso || '?'; return m[3] ? `${m[3]}/${m[2]}/${m[1]}` : `${MONTHS[+m[2] - 1]} ${m[1]}`; };
  const isoDay = ms => new Date(ms).toISOString().slice(0, 10);

  const M = W.GL_MISSIONS && GL_MISSIONS.missions && GL_MISSIONS.missions.find(m => m.id === 'gaindesat-1a');
  if (!M) return;
  const SRC = id => (W.GL_SOURCES ? (GL_SOURCES.get ? GL_SOURCES.get(id) : (GL_SOURCES.sources || {})[id]) : null);

  /* ------------------------------------------------------------------ numbers: rows of the sheet, run by their engine */
  const NF = {};
  const num = (x, d) => {
    const k = d == null ? 'a' : d;
    NF[k] = NF[k] || new Intl.NumberFormat('fr-FR', d == null ? { maximumFractionDigits: 3 } : { minimumFractionDigits: d, maximumFractionDigits: d });
    return NF[k].format(x).replace(/ /g, NNB);
  };
  const fnOf = path => path.split('.').reduce((o, k) => (o ? o[k] : undefined), W);
  const cache = new Map();
  function runCalc(c) {
    const key = c.fn + JSON.stringify(c.args) + (c.pick || '') + JSON.stringify(c.post || []);
    if (cache.has(key)) return cache.get(key);
    const f = fnOf(c.fn);
    if (typeof f !== 'function') throw new Error('engine missing: ' + c.fn);
    const rawKey = c.fn + JSON.stringify(c.args);
    let base;
    if (cache.has(rawKey)) base = cache.get(rawKey); else { base = f.apply(null, c.args || []); cache.set(rawKey, base); }
    let x = c.pick ? String(c.pick).split('.').reduce((o, k) => (o == null ? o : o[k]), base) : base;
    (c.post || []).forEach(([op, v]) => {
      if (op === 'mul') x *= v; else if (op === 'div') x /= v; else if (op === 'inv') x = 1 / x;
      else if (op === 'ceil') x = Math.ceil(x); else if (op === 'round') x = Math.round(x);
    });
    cache.set(key, x);
    return x;
  }
  const allRows = {};
  Object.keys(M.steps).forEach(k => (M.steps[k].rows || []).forEach(r => { allRows[r.key] = Object.assign({ step: k }, r); }));

  /** { text, html, value } of a row: the value with its unit and its mark (GLMarks). */
  function cell(key) {
    const r = allRows[key];
    if (!r) return { text: '?', html: '?' };
    const unit = r.unit ? (r.unit === '°' || r.unit === '%' ? '' : NB) + r.unit : '';
    if (r.mark === 'C' && r.calc) {
      let x; try { x = runCalc(r.calc); } catch (e) { return { text: '—', html: '—' }; }
      const text = num(x, r.digits != null ? r.digits : r.calc.digits) + unit;
      const note = r.minEl != null ? 'élévation minimale ' + r.minEl + '°' + (r.note ? ' ; ' + r.note : '') : r.note;
      return { value: x, text, html: mark(text, { mark: 'C', fn: r.calc.fn, args: r.calc.args, test: r.calc.test, domain: r.calc.domain, note }) };
    }
    if (r.value != null) {
      const text = num(r.value, r.digits) + unit;
      return { value: r.value, text, html: mark(text, { mark: 'S', src: r.src, note: r.note || r.method }) };
    }
    if (r.mark === 'NP') return { text: 'non publié', html: '<span class="r1a-np">non publié</span>' };
    return { text: r.text, html: esc(r.text) + (r.src ? ' ' + srcLink(r.src) : '') };
  }
  function mark(text, o) { return W.GLMarks ? GLMarks.html(text, o) : esc(text); }
  function srcLink(id) {
    const s = SRC(id);
    return `<a class="r1a-src" href="${url('sources.html#s-' + id)}" title="${esc(s ? s.label : id)}">${esc(s ? s.publisher : id)}</a>`;
  }
  const story = text => esc(text).replace(/\{\{([\w-]+)\}\}/g, (_, k) => cell(k).html);

  /* ------------------------------------------------------------------ hero */
  $$('[data-s]').forEach(el => { el.outerHTML = mark(el.textContent, { mark: 'S', src: el.dataset.s }); });
  $$('[data-row]').forEach(el => { el.outerHTML = cell(el.dataset.row).html; });
  const lead = $('[data-lead]');
  if (lead) lead.insertAdjacentHTML('beforeend', ' Durée en orbite : ' + cell('duree-mission').html + '.');
  // the card shows the four facts that answer « what was it ? » ; the rest is folded (« Toute la fiche », S2)
  const facts = $('[data-facts]'), factsMore = $('[data-facts-more]');
  const MAIN_FACTS = ['Format', 'Altitude au premier TLE', 'Rentrée', 'Coût global annoncé'];
  if (facts) {
    const F = [
      ['Désignations', cell('designation').html],
      ['Format', 'CubeSat ' + esc(M.steps.architecture.size || '1U') + ', ' + cell('masse').html],
      ['Lanceur', cell('lanceur').html],
      ['Altitude au premier TLE', cell('alt-tle').html],
      ['Inclinaison', cell('i-tle').html],
      ['Radio', cell('frequence').html + ' · ' + cell('debit').html],
      ['Rentrée', mark('21/01/2026', { mark: 'S', src: 'celestrak-gainde' })],
      M.cost && M.cost[0] ? ['Coût global annoncé', mark(num(M.cost[0].value / 1e6, 0) + NB + 'M' + NB + 'FCFA', { mark: 'S', src: M.cost[0].src, note: M.cost[0].includes })] : null,
    ];
    const row = ([k, v]) => `<div class="r1a-fact"><dt>${k}</dt><dd>${v}</dd></div>`;
    const all = F.filter(Boolean), rest = all.filter(f => MAIN_FACTS.indexOf(f[0]) < 0);
    facts.innerHTML = all.filter(f => MAIN_FACTS.indexOf(f[0]) >= 0).map(row).join('');
    if (factsMore) factsMore.innerHTML = rest.map(row).join(''); else facts.innerHTML += rest.map(row).join('');
  }
  const checked = $('[data-checked]'); if (checked) checked.textContent = shortDate(M.checked || GL_MISSIONS.checked);

  /* ------------------------------------------------------------------ stories and lists from the sheet */
  $$('[data-story]').forEach(el => {
    const st = M.steps[el.dataset.story]; if (!st) return;
    el.innerHTML = String(st.story).split(/\n+/).map(p => `<p>${story(p)}</p>`).join('');
  });
  $$('[data-srcline]').forEach(el => {
    const st = M.steps[el.dataset.srcline]; if (!st) return;
    const ids = [...new Set((st.rows || []).map(r => r.src).filter(Boolean))];
    el.innerHTML = 'Sources : ' + ids.map(srcLink).join(', ') + '.';
  });
  $$('[data-rows]').forEach(el => {
    const [step, kind] = el.dataset.rows.split(':');
    const rows = (M.steps[step].rows || []).filter(r => (kind === 'NP' ? r.mark === 'NP' : r.mark !== 'NP'));
    el.innerHTML = rows.map(r => `<li><span class="r1a-row-k">${esc(r.label)}</span><span class="r1a-row-v">${cell(r.key).html}</span></li>`).join('');
  });
  const dates = $('[data-dates]');
  const datesN = $('[data-dates-n]'); if (datesN) datesN.textContent = String((M.dates || []).length);
  if (dates) dates.innerHTML = (M.dates || []).map(d => `<li><time datetime="${esc(d.date)}">${esc(shortDate(d.date))}</time><span>${esc(d.what)} ${srcLink(d.src)}</span></li>`).join('');

  // the tour: period in the title and the table of contents (GLPhysics.period, row "periode")
  const per = cell('periode');
  if (per.value != null) {
    const t = $('[data-tour-title]');
    if (t) t.innerHTML = 'Un tour de Terre toutes les ' + mark(num(per.value, 1) + NB + 'minutes', { mark: 'C', fn: allRows.periode.calc.fn, args: allRows.periode.calc.args, test: allRows.periode.calc.test, domain: allRows.periode.calc.domain, note: 'altitude du premier TLE' }) + '.';
    const short = num(per.value, 1) + NB + 'min';
    const pm = $('[data-period-mark]'); if (pm) pm.textContent = short;
    const tl = $('[data-toc-period]'); if (tl) tl.textContent = short;
  }
  const proof = $('[data-proof="orbit"] tbody');
  if (proof) {
    const keys = ['alt-tle', 'alt-a', 'periode', 'tours', 'vitesse', 'i-tle', 'i-sso', 'ombre', 'visibilite', 'passages', 'duree-passage', 'contact', 'attente', 'attente-moy', 'duree-mission'];
    proof.innerHTML = keys.filter(k => allRows[k]).map(k => {
      const r = allRows[k], c = cell(k);
      const how = r.mark === 'C' ? `<code>${esc(r.calc.fn)}</code>` + (r.minEl != null ? ` · élévation ≥${NB}${r.minEl}°` : '') : srcLink(r.src);
      return `<tr><th scope="row">${esc(r.label)}</th><td class="r1a-num">${c.html}</td><td>${how}</td></tr>`;
    }).join('');
    const pn = $('[data-proof-n]'); if (pn) pn.textContent = String(proof.children.length);
  }
  const steps = $('[data-steps]');
  if (steps) {
    const order = ['need', 'users', 'requirements', 'architecture', 'orbitGround', 'budgets', 'operations', 'impact'];
    steps.innerHTML = order.map((k, i) => `<li><a href="${url('missions.html?m=gaindesat-1a&etape=' + (i + 1))}"><span class="r1a-step-n">0${i + 1}</span>${esc(M.steps[k].title)}</a></li>`).join('');
  }

  /* ------------------------------------------------------------------ Annoncé / Réel (GL_VEILLE) */
  const veille = $('[data-veille] tbody');
  if (veille && W.GL_VEILLE) {
    const ids = ['gaindesat-1b', 'gaindesat-1c', 'gaindesat-1d', 'constellation-securite', 'ninki-nanka', 'khombole', 'diamniadio'];
    veille.innerHTML = ids.map(id => GL_VEILLE.items.find(x => x.id === id)).filter(Boolean).map(x => {
      const dated = x.status === 'announced'
        ? 'Annonce du ' + shortDate(x.announced.date) + ' ' + srcLink(x.announced.src)
        : 'Depuis le ' + shortDate(x.real.date) + ' ' + srcLink(x.real.src);
      const subj = x.mission ? `<a href="${url('missions.html?m=' + x.mission)}">${esc(x.subject)}</a>` : esc(x.subject);
      return `<tr><th scope="row">${subj}<span class="r1a-veille-note">${esc(x.note)}</span></th><td><span class="status" data-status="${esc(x.status)}">${esc(x.label)}</span></td><td>${dated}</td><td class="r1a-num">${esc(shortDate(x.verified))}</td></tr>`;
    }).join('');
  }

  /* ------------------------------------------------------------------ the Player, on one scene */
  const exposed = W.__recit = { rows: allRows, scene: null, cube: null };
  const host = $('[data-player-host]');
  let scene = null, player = null;
  const has3d = W.GLScene && GLScene.supported && GLScene.supported();
  // v8 (phone, slow connection): three.js and the Earth textures (about 1 MB) load only when the replay comes near the
  // screen, or at « Voir le rejeu ». Until then the Player drives a queue that keeps the last call of each kind.
  function near(el, fn, margin) {
    if (!el) return;
    if (!('IntersectionObserver' in W)) { fn(); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: margin || '600px 0px' });
    io.observe(el);
  }
  function sceneQueue() {
    const q = new Map(), list = [];
    let real = null;
    const p = { attach(s) { real = s; list.splice(0).forEach(c => { if (!c) return; const [fn, a] = c; try { s[fn](...a); } catch (e) { /* replayed */ } }); q.clear(); } };
    ['setEarth', 'setTime', 'setOrbit', 'removeOrbit', 'setSatellite', 'setStations', 'state', 'flyTo', 'follow', 'pause', 'resume', 'dispose', 'quality'].forEach(fn => {
      p[fn] = (...a) => {
        if (real) return real[fn](...a);
        // setTime, state and pause / resume are called many times: only the last one matters, in its place
        const key = fn === 'pause' || fn === 'resume' ? 'run' : fn;
        if (key === 'setTime' || key === 'state' || key === 'run') { if (q.has(key)) list[q.get(key)] = null; q.set(key, list.length); }
        list.push([fn, a]);
        return fn === 'flyTo' ? Promise.resolve({ done: false }) : p;
      };
    });
    return p;
  }
  if (host && W.GLPlayer) {
    const proxy = has3d ? sceneQueue() : null;
    player = GLPlayer.mount(host, { density: 'full', mission: M.id, scene: proxy || undefined, rate: 60 });
    exposed.player = player;
    const makeScene = () => {
      if (scene || !proxy) return;
      const sh = $('.gl-player-scene', player.el); if (!sh) return;
      const sceneEl = doc.createElement('div'); sceneEl.className = 'r1a-scene';
      sh.appendChild(sceneEl); // the scene lives in the Player's stage
      try {
        // the Player names the orbit itself (label and title, Z1): no wrapper around setOrbit any more
        scene = GLScene.create(sceneEl, { quality: 'auto', still: 'img/scenes/gaindesat-1a.webp', label: 'La Terre et GaindéSat-1A, rejeu de ses TLE publiés' });
      } catch (e) { scene = null; sceneEl.remove(); return; }
      proxy.attach(scene);
      scene.setSatellite(M.id, { size: '1U', wings: 0, generic: true });
      scene.flyTo('earth', { ms: 0 });
      exposed.scene = scene;
    };
    if (proxy) {
      near(host, makeScene);
      $$('[data-go-replay]').forEach(a => a.addEventListener('click', makeScene));
    }

    // what the scene shows (named states, contract §8.1) and how it is framed
    const caption = $('[data-caption]');
    const BASECAP = caption ? caption.textContent : '';
    const extra = {
      repos: '',
      comprendre: 'Flèches : sa vitesse sur l’orbite et la pesanteur qui le tire vers la Terre. Il tombe sans cesse, mais va assez vite pour rater la Terre.',
      suivre: 'Le cercle où il est au-dessus de 10° d’élévation, à son altitude du moment : le pays entier y tient.',
      ombre: 'Le cylindre d’ombre de la Terre : quand il le traverse, ses panneaux ne reçoivent plus de lumière.',
    };
    $$('[data-show]').forEach(b => b.addEventListener('click', () => {
      $$('[data-show]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      makeScene(); if (scene) scene.state(b.dataset.show);
      if (caption) caption.textContent = (extra[b.dataset.show] ? extra[b.dataset.show] + ' ' : '') + BASECAP;
    }));
    $$('[data-frame]').forEach(b => b.addEventListener('click', () => {
      $$('[data-frame]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      makeScene(); if (!scene) return;
      if (b.dataset.frame === 'follow') scene.flyTo({ orbit: M.id }, { ms: 1200, above: 0.9 });
      else { if (scene.follow) scene.follow(null); scene.flyTo('earth', { ms: 1200 }); }
    }));
    if (!has3d) $$('[data-show], [data-frame]').forEach(b => { b.disabled = true; });

    // the simulation door opens at the date of the Player
    const simLink = $('[data-sim-link]'), simDate = $('[data-sim-date]');
    let lastDay = '';
    const syncSim = t => {
      const day = isoDay(Math.max(Date.UTC(2024, 7, 29), Math.min(Date.UTC(2026, 0, 21), t)));
      if (day === lastDay || !simLink) return; lastDay = day;
      simLink.setAttribute('href', url('sims/gaindesat.html?t=' + day));
      if (simDate) simDate.textContent = 'le ' + longDate(Date.parse(day));
    };
    syncSim(player.now()); player.on('time', syncSim);
  }

  /* ------------------------------------------------------------------ Dedans: the generic exploded CubeSat */
  const cubeHost = $('[data-cube-host]'), partsEl = $('[data-parts]'), partText = $('[data-part-text]'), openBtn = $('[data-cube-open]');
  const SM = W.GLSatModel;
  let cube = null, open = false;
  // v8: the model is built when the chapter comes near the screen (it shares the Player's renderer)
  function makeCube() {
    if (cube || !cubeHost) return;
    const el = doc.createElement('div'); el.className = 'r1a-cube-scene';
    cubeHost.insertBefore(el, cubeHost.firstChild);
    try {
      // object view (Z1): the generic CubeSat alone, studio light, framed on the model, on the page's single renderer
      // (GLScene.info().contexts === 1 with the Player's Earth)
      cube = GLScene.create(el, { mode: 'object', size: '1U', wings: 0, explode: 0, env: 'studio', pad: 1.08, quality: 'auto', label: 'Maquette générique d’un CubeSat 1U, vue éclatée' });
      cube.on('pick', p => { if (p && p.kind === 'part') showPart(p.id); });
    } catch (e) { cube = null; el.remove(); return; }
    exposed.cube = cube;
    if (open) { cube.satellite().setExplode(1); }
  }
  if (cubeHost && has3d && SM) { near(cubeHost, makeCube); if (partsEl) partsEl.addEventListener('click', makeCube, true); if (openBtn) openBtn.addEventListener('click', makeCube, true); }
  if (cubeHost && !(has3d && SM)) {   // no WebGL: a real photo of a 1U structure, never a drawing passed off as GaindéSat-1A
    cubeHost.classList.add('is-photo');
    cubeHost.insertAdjacentHTML('afterbegin', `<img class="r1a-cube-photo" src="${url('assets/img/photos/cubesat-1u-main-640.jpg')}" width="1600" height="1067" alt="Une main tient la structure métallique d’un CubeSat 1U sans ses panneaux extérieurs : cartes électroniques empilées et deux batteries." loading="lazy"><p class="r1a-cube-credit">Structure d’un CubeSat 1U (pas GaindéSat-1A). Svobodat / Wikimedia Commons, CC BY-SA 3.0</p>`);
    if (openBtn) openBtn.hidden = true;
  }
  const SECTIONS = SM ? SM.SECTIONS : [];
  const PART_TEXT = SM ? SM.PART_TEXT : {};
  function showPart(id) {
    const sec = SECTIONS.find(s => s.id === id || s.parts.indexOf(id) >= 0);
    $$('[data-part]', partsEl).forEach(b => b.setAttribute('aria-pressed', String(!!sec && b.dataset.part === sec.id)));
    const pt = PART_TEXT[id] || (sec && PART_TEXT[sec.parts[0]]);
    if (cube) { try { cube.part(PART_TEXT[id] ? id : (sec ? sec.id : null)); } catch (e) { /* model not ready */ } }
    if (partText && pt) partText.innerHTML = `<b>${esc(pt[0])}.</b> ${esc(pt[1])} <span class="r1a-generic">Description générique d’un CubeSat.</span>`;
    if (!open) setOpen(true);
  }
  function setOpen(v) {
    open = v;
    if (openBtn) { openBtn.setAttribute('aria-pressed', String(v)); openBtn.textContent = v ? 'Refermer le CubeSat' : 'Ouvrir le CubeSat'; }
    if (cube) { cube.satellite().setExplode(v ? 1 : 0); if (!v) cube.part(null); }
  }
  if (partsEl) {
    partsEl.innerHTML = SECTIONS.map(s => `<li><button type="button" data-part="${esc(s.id)}" aria-pressed="false"><span class="r1a-part-n">${esc(s.num)}</span>${esc(s.title)}</button></li>`).join('');
    partsEl.addEventListener('click', e => { const b = e.target.closest('[data-part]'); if (b) showPart(b.dataset.part); });
  }
  if (openBtn) openBtn.addEventListener('click', () => setOpen(!open));

  /* ------------------------------------------------------------------ J+523: the bet, then the real descent */
  const D = W.GLDecay, betEl = $('[data-bet]');
  if (betEl && D && W.GL_TLES) {
    const s = D.series(GL_TLES);
    const T0 = s[0].t, T1 = Date.UTC(2026, 0, 21), LIMIT = 300;
    let crossing = null;
    for (let i = 1; i < s.length; i++) if (s[i].h < LIMIT && s[i - 1].h >= LIMIT) { const k = (s[i - 1].h - LIMIT) / (s[i - 1].h - s[i].h); crossing = s[i - 1].t + k * (s[i].t - s[i - 1].t); break; }
    exposed.crossing = crossing;
    const range = $('[data-bet-range]'), out = $('[data-bet-out]'), res = $('[data-bet-result]'), svg = $('[data-curve-svg]'), cap = $('[data-curve-cap]');
    const days = Math.round((T1 - T0) / 86400000);
    range.max = String(days); range.value = String(Math.round(days * 0.5));
    const betT = () => T0 + (+range.value) * 86400000;
    const sync = () => { out.textContent = longDate(betT()); range.setAttribute('aria-valuetext', longDate(betT())); range.style.setProperty('--p', (+range.value / days * 100) + '%'); };
    range.addEventListener('input', sync); sync();

    const X0 = 56, X1 = 784, Y0 = 16, Y1 = 284, H0 = 150, H1 = 520;
    const x = t => X0 + (t - T0) / (T1 - T0) * (X1 - X0), y = h => Y1 - (h - H0) / (H1 - H0) * (Y1 - Y0);
    let grid = '';
    for (let h = 200; h <= 500; h += 100) grid += `<line class="r1a-grid" x1="${X0}" x2="${X1}" y1="${y(h)}" y2="${y(h)}"/><text class="r1a-axis" x="${X0 - 8}" y="${y(h) + 4}" text-anchor="end">${h}${NB}km</text>`;
    for (let yr = 2024, mo = 9; Date.UTC(yr, mo - 1, 1) <= T1; mo += 3) {
      if (mo > 12) { mo -= 12; yr++; }
      const t = Date.UTC(yr, mo - 1, 1); if (t < T0) continue;
      grid += `<line class="r1a-tick" x1="${x(t)}" x2="${x(t)}" y1="${Y1}" y2="${Y1 + 5}"/><text class="r1a-axis" x="${x(t)}" y="${Y1 + 20}" text-anchor="middle">${MONTHS_S[mo - 1]} ${yr}</text>`;
    }
    const path = s.filter(p => p.t <= T1).map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.h).toFixed(1)).join(' ');
    svg.innerHTML = `<g>${grid}</g><line class="r1a-limit" x1="${X0}" x2="${X1}" y1="${y(LIMIT)}" y2="${y(LIMIT)}"/>` +
      `<g data-bet-mark hidden><line class="r1a-betline" y1="${Y0}" y2="${Y1}"/><text class="r1a-betlabel" y="${Y0 + 12}">ton pari</text></g>` +
      `<g data-truth hidden><path class="r1a-path" d="${path}"/>` +
      (crossing ? `<circle class="r1a-cross" cx="${x(crossing)}" cy="${y(LIMIT)}" r="4.5"/>` : '') + `</g>`;
    if (!reduced()) { const p = $('.r1a-path', svg); if (p) { const L = p.getTotalLength ? p.getTotalLength() : 0; p.style.setProperty('--len', L); } }

    const crossTxt = crossing ? mark(longDate(crossing), { mark: 'C', fn: 'GLDecay.series', args: ['GL_TLES'], test: 'tests/unit/decay.test.js', domain: 'altitude moyenne tirée du moyen mouvement de chaque TLE (troisième loi de Kepler, rayon équatorial WGS-84), interpolée entre deux TLE' }) : '?';
    function reveal(withBet) {
      betEl.dataset.revealed = 'true';
      $('[data-truth]', svg).removeAttribute('hidden');
      const bm = $('[data-bet-mark]', svg);
      if (withBet) { const bx = x(betT()); bm.removeAttribute('hidden'); $('line', bm).setAttribute('x1', bx); $('line', bm).setAttribute('x2', bx); const tx = $('text', bm); tx.setAttribute('x', bx + (bx > 640 ? -6 : 6)); tx.setAttribute('text-anchor', bx > 640 ? 'end' : 'start'); }
      else bm.setAttribute('hidden', '');
      cap.innerHTML = `Altitude moyenne tirée de chacun des ${s.length}${NB}TLE publiés ` + srcLink('celestrak') + ' · ' + mark('calculée', { mark: 'C', fn: 'GLDecay.meanAltitude', args: ['n'], test: 'tests/unit/decay.test.js', domain: 'troisième loi de Kepler, rayon équatorial WGS-84' }) + '.';
      let txt = 'Il est passé sous 300' + NB + 'km le ' + crossTxt + '.';
      if (withBet && crossing) {
        const gap = Math.round((betT() - crossing) / 86400000), a = Math.abs(gap);
        txt += ' Ton pari : ' + esc(longDate(betT())) + ', ' + (a === 0 ? 'le même jour.' : a + NB + 'jour' + (a > 1 ? 's' : '') + (gap < 0 ? ' trop tôt.' : ' trop tard.'));
        txt += ' Il lui restait ensuite ' + mark(Math.round((T1 - crossing) / 86400000) + NB + 'jours', { mark: 'C', fn: 'GLDecay.series', args: ['GL_TLES'], note: 'du passage sous 300 km à la date de rentrée publiée' }) + ' avant la rentrée : plus il descend, plus l’air est dense, plus il descend vite.';
      }
      res.innerHTML = txt;
      $('[data-bet-go]').textContent = 'Parier à nouveau';
    }
    $('[data-bet-go]').addEventListener('click', () => reveal(true));
    $('[data-bet-skip]').addEventListener('click', () => reveal(false));
  }

  /* ------------------------------------------------------------------ table of contents and projector mode */
  const links = $$('[data-toc-link]'), chapters = $$('[data-chapter]');
  if ('IntersectionObserver' in W && chapters.length) {
    const seen = new Map();
    const io = new IntersectionObserver(es => {
      es.forEach(e => seen.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0));
      let best = null, r = 0; seen.forEach((v, k) => { if (v > r) { r = v; best = k; } });
      if (best) links.forEach(a => { if (a.dataset.tocLink === best) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }, { threshold: [0, 0.15, 0.4, 0.7], rootMargin: '-56px 0px -30% 0px' });
    chapters.forEach(c => io.observe(c));
  }
  const projBtn = $('[data-projector]'), html = doc.documentElement;
  function setProjector(on) {
    html.classList.toggle('r1a-projector', on);
    if (projBtn) { projBtn.setAttribute('aria-pressed', String(on)); projBtn.textContent = on ? 'Quitter la projection' : 'Projeter'; }
  }
  if (projBtn) projBtn.addEventListener('click', () => setProjector(!html.classList.contains('r1a-projector')));
  if (/[?&]projector=1\b/.test(location.search)) setProjector(true);
  doc.addEventListener('keydown', e => {
    if (!html.classList.contains('r1a-projector') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (W.GLKeys && GLKeys.isTyping(e.target)) return;
    if (e.target.closest && e.target.closest('.gl-player, input')) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const y = W.scrollY + 80, tops = chapters.map(c => c.getBoundingClientRect().top + W.scrollY);
    let i = tops.findIndex(t => t > y + 4);
    if (e.key === 'ArrowLeft') { i = (i < 0 ? tops.length : i) - 2; }
    i = Math.max(0, Math.min(tops.length - 1, i < 0 ? tops.length - 1 : i));
    e.preventDefault();
    W.scrollTo({ top: tops[i] - 56, behavior: reduced() ? 'auto' : 'smooth' });
  });
  if (W.GLCommands) {
    try { GLCommands.register({ id: 'recit.projector', title: 'GaindéSat-1A, 523 jours : projeter', group: 'Actions', keywords: 'projecteur classe traversée', run: () => setProjector(!html.classList.contains('r1a-projector')) }); } catch (e) { /* already there */ }
  }
})();
