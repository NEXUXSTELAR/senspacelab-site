/* SenSpaceLab v7 — the home page (lot D, agent D1). Plan docs/11_refonte_v7.md §4.1 to §4.7.
 *
 * Loading (budget: the first screen paints with the shell, this file, physics.js and three small data files; the
 * still image home.webp stands in for the 3D):
 *   phase 1 (now)        doors, « Je suis… », the table of §4.7, « depuis ta dernière visite », the next event, the
 *                        agency rows of the register (GL_VEILLE) ;
 *   phase 2 (after load) TLE, SGP4, the clock, the telemetry, the scene engine and the Player, mission.js, the ground
 *                        track and the mission sheets: hero replay (desktop), Atelier window, « Faut-il un satellite ? »,
 *                        the climb, the full register, the ground-track separators ;
 *   phase 3 (near §4.4)  three.js (already there once the scene is up), sat.js and cubesat3d.js: the exploded CubeSat.
 * Phone (< 768 px): the 3D of the first screen loads only when the strip is touched.
 * Nothing is revealed by scrolling: what loads is written in place whatever the scroll position (§2.7).
 * window.__home exposes { state, scene, player, ready } to tests/e2e/home.spec.js.
 */
(function () {
  'use strict';
  const doc = document, html = doc.documentElement;
  const $ = (s, r) => (r || doc).querySelector(s), $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  const home = $('[data-home]');
  if (!home) return;
  const ROOT = (window.GLShell && GLShell.root) || './';
  const url = p => ROOT + p;
  const isStatic = html.classList.contains('static');
  const reduced = () => isStatic || (window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : html.dataset.motion === 'reduced');
  // a phone, upright (< 768 px) or held sideways (touch screen, short window): the 3D of the first screen waits for a touch
  const narrow = () => window.innerWidth < 768 || !!(window.matchMedia && matchMedia('(pointer: coarse) and (max-height: 500px)').matches);
  const NB = ' ', NNB = ' ';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fr = (v, d = 1) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/ |\s/g, NNB);
  const mark = (text, o) => (window.GLMarks && GLMarks.html ? GLMarks.html(text, o) : esc(text));
  const P = () => window.GLPhysics, M = () => window.GLMission;
  const T_PHYS = 'tests/unit/physics.test.js', T_MIS = 'tests/unit/mission.test.js';
  const HERO_SHIFT = +(new URLSearchParams(location.search).get('shift') || 0);
  const state = { who: null, door: 'repos', demo: 'idle', climb: 0, phase: 1 };
  const api = window.__home = { state, scene: null, player: null, ready: null };

  /* ================================================================== loader (classic scripts, file:// friendly) */
  const loads = {};
  function script(rel) {
    if (loads[rel]) return loads[rel];
    loads[rel] = new Promise(resolve => {
      const s = doc.createElement('script');
      s.src = url('assets/' + rel); s.async = false;
      s.onload = () => resolve(true); s.onerror = () => resolve(false);
      doc.body.appendChild(s);
    });
    return loads[rel];
  }
  const scripts = list => list.reduce((p, rel) => p.then(() => script(rel)), Promise.resolve());
  function css(name) {
    if ($(`link[href$="css/${name}.css"]`)) return;
    const l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = url('assets/css/' + name + '.css'); doc.head.appendChild(l);
  }
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1200 }) : setTimeout(fn, 200));
  function near(el, fn, margin = '600px') {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: margin });
    io.observe(el);
  }

  /* ================================================================== 1. first screen: doors, states, « Je suis… » */
  const DOOR_CAPTION = {
    comprendre: 'Il tombe sans cesse, mais va assez vite pour rater la Terre.',
    concevoir: 'Un satellite se conçoit pièce par pièce. Ouvre l’Atelier.',
    suivre: 'Le pays entier tient dans un seul cercle de visibilité.',
  };
  const caption = $('[data-hero-caption]'), legend = $('[data-hero-legend]'), say = $('[data-hero-say]');
  let doorTimer = 0;
  function altNow() {
    const p = api.player;
    try { const s = p && p.telemetry && p.telemetry.at(p.now()); if (s && isFinite(s.altKm)) return s.altKm; } catch (e) { /* no position */ }
    return null;
  }
  function legendFor(name) {
    const h = altNow();
    if (!P() || h == null) return '';
    const hR = Math.round(h);
    if (name === 'comprendre') {
      return `<p>Vitesse à ${hR}${NB}km${NNB}: ${mark(fr(P().circularSpeed(h), 2) + NB + 'km/s', { mark: 'C', fn: 'GLPhysics.circularSpeed', args: [hR], test: T_PHYS, domain: 'orbite circulaire, Terre sphérique' })} · pesanteur${NNB}: ${mark(fr(P().gravityAt(h), 2) + NB + 'm/s²', { mark: 'C', fn: 'GLPhysics.gravityAt', args: [hR], test: T_PHYS, domain: 'Terre sphérique, sans rotation' })}</p>`;
    }
    if (name === 'suivre') {
      const pl = M() && M().PLACES, k = pl && pl.kedougou, d = pl && pl.dakar;
      const rad = P().footprintRadiusKm(h, 10);
      return `<p>Rayon du cercle à 10°${NNB}: ${mark(fr(rad, 0) + NB + 'km', { mark: 'C', fn: 'GLPhysics.footprintRadiusKm', args: [hR, 10], test: T_PHYS, domain: 'Terre sphérique, altitude du moment' })}` +
        (k && d ? ` · Dakar–Kédougou${NNB}: ${mark(fr(P().greatCircleKm(d.lat, d.lon, k.lat, k.lon), 0) + NB + 'km', { mark: 'C', fn: 'GLPhysics.greatCircleKm', args: [d.lat, d.lon, k.lat, k.lon], test: T_PHYS, domain: 'Terre sphérique' })}` : '') + '</p>';
    }
    if (name === 'concevoir') return '<p>CubeSat 1U générique, intérieur de 1A non publié</p>';
    return '';
  }
  // « Suivre » : the circle of visibility must light up over Senegal. From the replayed instant, look for the next
  // moment (within 36 h of the replay) when 1A passes closest to the middle of the country, jump there and hold
  // the Player still while the door is pointed at; leaving the door gives the clock back.
  const SN = { lat: 14.4, lon: -14.5 };
  let passCache = null, heldPlayer = null;
  function passOverSenegal(pl) {
    const tel = pl.telemetry, t0 = +pl.now();
    if (passCache && Math.abs(passCache.from - t0) < 30 * 60000) return passCache.t;
    const dist = st => (st && st.available !== false && isFinite(st.lat) ? P().greatCircleKm(SN.lat, SN.lon, st.lat, st.lon) : Infinity);
    let best = null;
    for (let t = t0; t < t0 + 36 * 3600000; t += 60000) {
      const d = dist(tel.at(t));
      if (d < 700 && (!best || d < best.d)) best = { t, d };
      else if (best && d > 1500) break;            // the pass is over: keep its closest point
    }
    if (best) for (let t = best.t - 60000; t <= best.t + 60000; t += 5000) { const d = dist(tel.at(t)); if (d < best.d) best = { t, d }; }
    passCache = { from: t0, t: best ? best.t : null };
    return passCache.t;
  }
  function holdOverSenegal(on) {
    const pl = api.player;
    if (!pl || !pl.telemetry || !P()) return;
    if (on) {
      let t = null;
      try { t = passOverSenegal(pl); } catch (e) { t = null; }
      if (t == null) return;
      if (!heldPlayer) heldPlayer = { t: +pl.now(), playing: !!(pl.clock && pl.clock.playing) };
      pl.pause(); pl.seek(new Date(t));
    } else if (heldPlayer) {
      const h = heldPlayer; heldPlayer = null;
      pl.seek(new Date(h.t)); if (h.playing) pl.play();
    }
  }
  function setDoor(name) {
    if (name === state.door) return;
    state.door = name;
    home.dataset.door = name;
    holdOverSenegal(name === 'suivre');
    if (api.scene) {
      api.scene.state(name);
      // bring 1A to the front of the Earth (keeps the distance and the framing shift of the frame)
      const pl = api.player, st = name !== 'repos' && pl && pl.telemetry ? pl.telemetry.at(pl.now()) : null;
      if (st && isFinite(st.lat)) api.scene.flyTo({ lat: Math.max(-55, Math.min(55, st.lat)), lon: st.lon, shiftY: narrow() ? 0 : HERO_SHIFT }, { ms: 900 });
    }
    caption.textContent = DOOR_CAPTION[name] || '';
    const l = legendFor(name);
    legend.innerHTML = l; legend.hidden = !l;
    say.hidden = name === 'repos';
  }
  $$('[data-door]').forEach(a => {
    const on = () => { clearTimeout(doorTimer); setDoor(a.dataset.door); };
    const off = () => { clearTimeout(doorTimer); doorTimer = setTimeout(() => setDoor('repos'), 160); };
    a.addEventListener('pointerenter', on); a.addEventListener('focus', on);
    a.addEventListener('pointerleave', off); a.addEventListener('blur', off);
  });

  // « Je suis… » : depth by default, three first links, order of the §4.7 table. Nothing reloads.
  const LESSON = id => 'lecon.html?l=' + id;
  const LINK_1A = (function () { const l = (home.dataset.link1a || 'missions.html').replace(/^(\.\.?\/)+/, ''); return l === 'missions.html' ? 'missions.html?m=gaindesat-1a' : l; })();
  const PATHS = [
    { id: 'college', who: 'Collégien', depth: 'decouverte',
      start: [['Leçon A5 « Flotter »', LESSON('flotter')]], then: [['la montée vers l’orbite', '#montee'], ['« Juste curieux »', 'decouvrir.html']], back: [['rappels du carnet', 'carnet.html'], ['éclipse du 6/02/2027', 'actualites.html#calendrier']] },
    { id: 'lycee', who: 'Lycéen', depth: 'lycee',
      start: [['Leçon B1 « Orbiter, c’est tomber »', LESSON('tomber-en-ratant')]], then: [['simulation Kepler', 'sims/kepler.html'], ['ta mission dans l’Atelier', 'atelier.html']], back: [['question du mois', 'actualites.html#defis'], ['annales du Bac', 'annales.html']] },
    { id: 'etudiant', who: 'Étudiant', depth: 'ingenieur',
      start: [['Leçon D4 « Le bilan de liaison »', LESSON('bilan-liaison')], ['outil Liaison', 'outils.html?o=liaison']], then: [['l’Atelier en mode Ingénieur', 'atelier.html']], back: [['défi de conception du trimestre', 'actualites.html#defis']] },
    { id: 'enseignant', who: 'Enseignant', depth: 'lycee',
      start: [['Enseignants › séances prêtes', 'enseignants.html']], then: [['le mode classe', 'veillee.html']], back: [['nouvelles séances', 'enseignants.html'], ['calendrier', 'actualites.html#calendrier']] },
    { id: 'ingenieur', who: 'Chercheur ou ingénieur', depth: 'ingenieur',
      start: [['fiche FLEUVE en lecture Dossier', 'missions.html?m=fleuve&lecture=dossier']], then: [['outils', 'outils.html'], ['pages Méthode', 'methode.html'], ['données ouvertes', 'donnees.html']], back: [['main courante', 'actualites.html#journal'], ['Annoncé / Réel', 'actualites.html#veille']] },
    { id: 'curieux', who: 'Curieux', depth: 'decouverte',
      start: [['la page « GaindéSat-1A, 523 jours »', LINK_1A]], then: [['Missions, vue Mur', 'missions.html?v=mur']], back: [['Actualités', 'actualites.html']] },
  ];
  const links = list => list.map(([t, h]) => `<a class="link" href="${esc(h.charAt(0) === '#' ? h : url(h))}">${esc(t)}</a>`).join(', ');
  function renderPaths() {
    const body = $('[data-paths-body]'); if (!body) return;
    const order = PATHS.slice().sort((a, b) => (b.id === state.who) - (a.id === state.who));
    body.innerHTML = order.map(p => `<tr data-row="${p.id}"${p.id === state.who ? ' class="is-mine" aria-current="true"' : ''}><th scope="row">${esc(p.who)}</th><td>${links(p.start)}</td><td>${links(p.then)}</td><td>${links(p.back)}</td></tr>`).join('');
  }
  function setWho(id, { save = true, open = true } = {}) {
    const p = PATHS.find(x => x.id === id); if (!p) return;
    state.who = id;
    $$('[data-who]').forEach(b => b.setAttribute('aria-pressed', b.dataset.who === id ? 'true' : 'false'));
    if (save && window.GLProfile) { try { GLProfile.set('audience', id); GLProfile.set('depth', p.depth); } catch (e) { /* storage off */ } }
    const box = $('[data-start]');
    if (open) {
      const all = p.start.concat(p.then).slice(0, 3);
      box.innerHTML = `<p class="hm-start-title">Par où commencer</p><ol>${all.map(([t, h]) => `<li><a href="${esc(h.charAt(0) === '#' ? h : url(h))}">${esc(t)}</a></li>`).join('')}</ol>`;
      box.hidden = false;
      if (!reduced() && box.animate) box.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    }
    renderPaths();
  }
  $$('[data-who]').forEach(b => b.addEventListener('click', () => setWho(b.dataset.who)));
  let savedWho = null;
  try { savedWho = window.GLProfile ? GLProfile.get('audience') : null; } catch (e) { /* storage off */ }
  if (savedWho && PATHS.some(p => p.id === savedWho)) setWho(savedWho, { save: false, open: false }); else renderPaths();

  if (window.GLPalette && GLPalette.typeToOpen) GLPalette.typeToOpen(true);

  /* ================================================================== 7. since your last visit, next event */
  const frDate = iso => { const [y, m, d] = String(iso).split('-'); return d ? `${d}/${m}/${y}` : m ? `${m}/${y}` : y; };
  function renderNews() {
    const since = $('[data-since]'), J = window.GL_JOURNAL;
    let prev = null;
    try { prev = window.GLProfile ? GLProfile.get('prevVisit') : null; } catch (e) { /* storage off */ }
    if (since && J && prev) {
      const list = J.entries.filter(e => e.date > prev);
      since.innerHTML = `<h3 class="hm-news-title">Depuis ta dernière visite (${esc(frDate(prev))})${NNB}: ${list.length ? list.length + ' changement' + (list.length > 1 ? 's' : '') : 'rien de nouveau'}</h3>` +
        (list.length ? `<ul class="hm-news-list">${list.slice(0, 4).map(e => `<li><span class="num">${esc(frDate(e.date))}</span> ${e.href ? `<a href="${esc(url(e.href))}">${esc(e.text)}</a>` : esc(e.text)}</li>`).join('')}</ul>` +
          (list.length > 4 ? `<a class="link" href="${esc(url('actualites.html#journal'))}">Tout le journal du site</a>` : '') : '');
      since.hidden = false;
    }
    const nx = $('[data-next-event]'), A = window.GL_AGENDA;
    if (nx && A) {
      const today = (doc.querySelector('meta[name="gl-build-date"]') || {}).content || new Date().toISOString().slice(0, 10);
      const ev = A.events.filter(e => e.date >= today && e.kind !== 'lancement').slice(0, 2);
      if (ev.length) {
        nx.innerHTML = `<h3 class="hm-news-title">Prochains rendez-vous</h3><ul class="hm-news-list">${ev.map(e => `<li><span class="num">${esc(frDate(e.date))}${e.end ? ' → ' + esc(frDate(e.end)) : ''}</span> ${esc(e.title)}${e.place ? ` <span class="muted">· ${esc(e.place)}</span>` : ''} <a class="hm-src-link" href="${esc(url('sources.html#s-' + e.src))}">source</a></li>`).join('')}</ul>` +
          `<a class="link" href="${esc(url('actualites.html#calendrier'))}">Le calendrier</a>`;
      }
    }
  }
  renderNews();

  /* ================================================================== the light index of the sheets: the « Suivre » door */
  const IMAGINED = () => ((window.GL_MISSIONS_INDEX && GL_MISSIONS_INDEX.missions) || []).filter(m => m.status === 'imagined');
  (function countDoor() {
    const el = $('[data-n-imagined]'), n = IMAGINED().length;
    if (el && n) el.textContent = String(n);
  })();

  /* ================================================================== 6. the register (Gantt 2024 → 2030) */
  const Y0 = Date.UTC(2024, 0, 1), Y1 = Date.UTC(2031, 0, 1);
  const pct = ms => Math.max(0, Math.min(100, (ms - Y0) / (Y1 - Y0) * 100));
  const ym = s => { if (!s || s === '?') return null; const [y, m = '6', d = '15'] = String(s).split('-'); return Date.UTC(+y, +m - 1, +d); };
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const longDate = s => { const p = String(s).split('-'); return p.length === 1 ? p[0] : p.length === 2 ? MONTHS[+p[1] - 1] + ' ' + p[0] : frDate(s); };
  function renderGantt() {
    const box = $('[data-gantt]'), V = window.GL_VEILLE; if (!box || !V) return;
    const buildISO = (doc.querySelector('meta[name="gl-build-date"]') || {}).content || new Date().toISOString().slice(0, 10);
    const seen = new Set();
    const rows = V.items.filter(it => it.mission && (it.kind === 'satellite' || it.kind === 'programme' || it.kind === 'infrastructure'));
    const years = []; for (let y = 2024; y <= 2030; y++) years.push(y);
    let out = `<div class="hm-g-axis" aria-hidden="true">${years.map(y => `<span style="left:${pct(Date.UTC(y, 0, 1))}%">${y}</span>`).join('')}<i class="hm-g-now" style="left:${pct(ym(buildISO))}%"><b>contenu à jour au ${esc(frDate(buildISO))}</b></i></div><ol class="hm-g-rows">`;
    rows.forEach(it => {
      seen.add(it.mission);
      let bar = '', note = '';
      if (it.status === 'ended') {
        const a = ym('2024-08-16'), b = ym('2026-01-21');
        bar = `<i class="hm-g-bar is-ended" style="left:${pct(a)}%;width:${pct(b) - pct(a)}%"></i>`;
        note = 'Mission terminée · 16/08/2024 → 21/01/2026';
      } else if (it.status === 'real') {
        const a = ym((it.real && it.real.date) || it.announced.date);
        bar = `<i class="hm-g-dot is-real" style="left:${pct(a)}%"></i>`;
        note = `Réel · ${esc(frDate((it.real && it.real.date) || it.announced.date))}`;
      } else {
        const a = ym(it.announced.date), e = ym(it.expected);
        bar = e && e > a ? `<i class="hm-g-bar is-announced" style="left:${pct(a)}%;width:${Math.max(0.6, pct(e) - pct(a))}%"></i>` : `<i class="hm-g-dot is-announced" style="left:${pct(a)}%"></i>`;
        note = it.expected && it.expected !== '?' ? `Annoncé · date annoncée la plus récente${NNB}: ${esc(longDate(it.expected))}` : 'Annoncé · aucune date annoncée à ce jour';
      }
      out += `<li><a class="hm-g-row" href="${esc(url('missions.html?m=' + it.mission))}"><span class="hm-g-name">${esc(it.subject)}</span><span class="hm-g-lane">${bar}</span><span class="hm-g-note">${note}</span></a></li>`;
    });
    out += '</ol>';
    // the band of imagined projects comes from the light index (data/missions-index.js, a few KiB), not the sheets
    const imagined = IMAGINED();
    if (imagined.length) {
      const band = $('[data-imagined-band]'), nEl = $('[data-imagined-n]');
      if (nEl) nEl.textContent = imagined.length;
      if (band) band.innerHTML = '<ul class="hm-g-imagined">' +
        imagined.map(m => `<li><a href="${esc(url('missions.html?m=' + m.id))}"><span class="status" data-status="imagined">Projet imaginé</span> <b>${esc(m.short)}</b> <span class="muted">· ${esc(m.title)}</span></a></li>`).join('') + '</ul>';
    }
    box.innerHTML = out;
    fitNow();
  }
  // v8: the « contenu à jour » label goes to the left of its line when it would pass the right edge (360 px phones)
  function fitNow() {
    const now = $('[data-gantt] .hm-g-now'), axis = $('[data-gantt] .hm-g-axis'); if (!now || !axis) return;
    now.classList.remove('is-end');
    const b = now.querySelector('b');
    if (b && b.getBoundingClientRect().right > Math.min(axis.getBoundingClientRect().right, html.clientWidth) - 2) now.classList.add('is-end');
  }
  window.addEventListener('resize', fitNow);
  renderGantt();

  /* ================================================================== separators: the real ground track of 1A */
  function renderTracks() {
    const G = window.GL_GROUNDTRACK; if (!G || !G.passes || !G.passes.length) return;
    $$('[data-track]').forEach((el, i) => {
      const p = G.passes[i % G.passes.length], vb = p.path.viewBox;
      el.innerHTML = `<svg viewBox="${esc(vb)}" preserveAspectRatio="none" width="100%" height="24" aria-hidden="true" focusable="false"><path d="${esc(p.path.d)}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
      el.dataset.tip = p.caption;
      el.removeAttribute('aria-hidden'); el.setAttribute('role', 'img'); el.setAttribute('aria-label', p.caption);
    });
  }

  /* ================================================================== 1. the hero scene (Player mini, contract §8.4) */
  // The Player creates nothing itself: it receives a scene proxy, and the real GLScene is created inside the Player's
  // stage, so the home page keeps the scene to change its state when a door is hovered (§4.1).
  function sceneProxy() {
    const queue = []; let real = null;
    const p = { attach(s) { real = s; queue.splice(0).forEach(([fn, a]) => { try { s[fn](...a); } catch (e) { /* replayed */ } }); } };
    ['setEarth', 'setTime', 'setOrbit', 'removeOrbit', 'setSatellite', 'setStations', 'state', 'flyTo', 'pause', 'resume', 'dispose', 'quality'].forEach(fn => {
      p[fn] = (...a) => {
        if (real) return real[fn](...a); queue.push([fn, a]); return p;
      };
    });
    return p;
  }
  const HERO_JS = ['vendor/satellite.min.js', 'data/mission_data.js', 'js/core/sky.js', 'js/core/replayclock.js', 'js/ui/player/telemetry.js', 'js/ui/scene3d/core.js', 'js/ui/player/player.js'];
  // weight: only the engine of the first screen comes with the hero. The ground track (52 KiB) is loaded when a
  // separator comes near, the CubeSat model at screen 4. The mission sheets (217 KiB) are never loaded here: the door
  // and the register read the light index data/missions-index.js.
  const DATA_JS = ['js/core/mission.js'];
  const TRACK_JS = ['data/groundtrack.js'];
  function mountHero() {
    if (api.player || !window.GLPlayer || !window.GLTelemetry || !window.GL_TLES) return;
    const frame = $('[data-hero-frame]'), host = $('[data-hero-player]');
    css('scene'); css('player');
    const proxy = sceneProxy();
    let player;
    try {
      player = GLPlayer.mount(host, { density: 'mini', mission: 'gaindesat-1a', scene: proxy, others: ['GaindéSat-1B · annoncé · orbite non publiée'], link: { href: url(LINK_1A), label: 'Voir les 523 jours' } });
    } catch (e) { return; }
    api.player = player;
    const sh = host.querySelector('.gl-player-scene');
    if (sh && window.GLScene) {
      const scene = GLScene.create(sh, { quality: 'auto', still: narrow() ? 'img/scenes/home-phone.webp' : 'img/scenes/home.webp', label: 'La Terre, GaindéSat-1A et un projet imaginé, FLEUVE', view: narrow() ? undefined : { shiftY: HERO_SHIFT } });
      api.scene = scene;
      proxy.attach(scene);
      addImagined(scene);
      if (state.door !== 'repos') scene.state(state.door);
      scene.on('pick', e => { if (e && e.kind === 'sat') location.href = url(e.id === 'gaindesat-1a' ? 'missions.html?m=gaindesat-1a' : 'missions.html?m=' + e.id); });
    }
    frame.classList.add('is-live');
    $('[data-hero-note]').hidden = true;
  }
  function addImagined(scene) {
    if (!scene || !M() || !M().PRESETS || !M().PRESETS.fleuve) return;
    const o = M().PRESETS.fleuve.orbit;
    scene.setOrbit('fleuve', { kind: 'circular', hKm: o.hKm, incDeg: o.incDeg || M().ssoInclination(o.hKm), ltanH: 10.5, nSat: 1 }, { status: 'imagined', track: false, trail: 1, label: 'FLEUVE · Projet imaginé', labelMode: 'hover' });
  }
  const touch = $('[data-hero-touch]');
  touch.addEventListener('click', () => {
    touch.hidden = true;
    const heroFrame = $('[data-hero-frame]');
    heroFrame.classList.add('is-open');
    // phone: the opened frame fills the screen between the bar and the tab bar (home.css) ; bring it fully into view
    const barH = parseFloat(getComputedStyle(html).getPropertyValue('--bar-h')) || 52;
    window.scrollTo({ top: Math.max(0, heroFrame.getBoundingClientRect().top + window.scrollY - barH), behavior: reduced() ? 'auto' : 'smooth' });
    scripts(HERO_JS).then(() => { mountHero(); if (api.scene) api.scene.ready && api.scene.ready.then(() => addImagined(api.scene)); });
  });

  /* ================================================================== 2. the Atelier window (§4.2) */
  const win = $('[data-window]'), mini = $('[data-mini]');
  const CHECK_WORD = { ok: 'tient', warn: 'limite', ko: 'échec' };
  let miniH = 500, miniDoc = null;
  function evalMini(h) {
    if (!M() || !miniDoc) return null;
    const d = JSON.parse(JSON.stringify(miniDoc)); d.orbit.hKm = h;
    try { return M().evaluate(d, window.GL_TLES); } catch (e) { return null; }
  }
  function lifeText(e, h) {
    const L = e && e.life; if (!L) return 'non chiffrée sans les TLE de 1A';
    if (L.kind === 'inside') return mark('environ ' + fr(L.days, 0) + NB + 'jours', { mark: 'C', fn: 'GLMission.lifetimeAnchor', args: ['GL_TLES', h], test: T_MIS, domain: 'ancrage sur la descente réelle de GaindéSat-1A (même taille, même époque solaire)' });
    if (L.kind === 'above') return 'plus de ' + mark(fr(L.days, 0) + NB + 'jours', { mark: 'C', fn: 'GLMission.lifetimeAnchor', args: ['GL_TLES', h], test: T_MIS, domain: 'au-dessus des ' + fr(L.startAlt, 0) + ' km de départ de 1A, l’ancrage ne chiffre pas plus' });
    return 'moins que la descente connue de 1A';
  }
  function renderMini() {
    if (!M()) return;
    if (!miniDoc) miniDoc = M().fromPreset('fleuve');
    const h = Math.round(miniH), e = evalMini(h); if (!e) return;
    const counts = e.checks.reduce((c, x) => { c[x.status] = (c[x.status] || 0) + 1; return c; }, {});
    const verdict = counts.ko ? 'ko' : counts.warn ? 'warn' : 'ok';
    const vText = [counts.ok ? counts.ok + ' tien' + (counts.ok > 1 ? 'nent' : 't') : '', counts.warn ? counts.warn + ' limite' + (counts.warn > 1 ? 's' : '') : '', counts.ko ? counts.ko + ' échec' + (counts.ko > 1 ? 's' : '') : ''].filter(Boolean).join(', ');
    const cm = (t, fn, args, dom) => mark(t, { mark: 'C', fn, args, test: T_MIS, domain: dom });
    if (!mini.dataset.built) {
      mini.dataset.built = '1';
      mini.innerHTML =
        `<div class="hm-mini-canvas" aria-label="Schéma de la mission">` +
          `<div class="hm-block"><span class="hm-block-k">Charge utile</span><b>Relais de mesures</b><span class="muted">stations du fleuve</span></div>` +
          `<i class="hm-wire" aria-hidden="true"></i>` +
          `<div class="hm-block"><span class="hm-block-k">Plateforme</span><b>CubeSat 1U</b><span class="muted">comme GaindéSat-1A</span></div>` +
          `<i class="hm-wire" aria-hidden="true"></i>` +
          `<div class="hm-block is-sel"><span class="hm-block-k">Orbite</span><b><output data-mini-h></output></b><span class="muted">héliosynchrone</span></div>` +
          `<i class="hm-wire" aria-hidden="true"></i>` +
          `<div class="hm-block"><span class="hm-block-k">Sol</span><b>Station de Dakar</b><span class="muted">UHF</span></div>` +
        `</div>` +
        `<aside class="hm-mini-insp" aria-label="Inspecteur">` +
          `<label class="hm-field"><span>Altitude <output data-mini-h2></output></span><input class="range" type="range" min="400" max="600" step="1" data-mini-range aria-label="Altitude de FLEUVE en kilomètres"></label>` +
          `<dl class="hm-mini-vals"><div><dt>Période</dt><dd data-mini-period></dd></div><div><dt>Durée de vie</dt><dd data-mini-life></dd></div></dl>` +
          `<p class="hm-mini-verdict" data-mini-verdict></p>` +
          `<ul class="hm-mini-checks" data-mini-checks></ul>` +
        `</aside>`;
      const r = $('[data-mini-range]', mini);
      r.addEventListener('input', () => { stopDemo('input'); miniH = +r.value; renderMini(); });
    }
    $('[data-mini-h]', mini).textContent = h + NB + 'km';
    $('[data-mini-h2]', mini).textContent = h + NB + 'km';
    const r = $('[data-mini-range]', mini); if (+r.value !== h) r.value = h;
    r.style.setProperty('--p', ((h - 400) / 2) + '%');
    $('[data-mini-period]', mini).innerHTML = cm(fr(e.periodMin, 1) + NB + 'min', 'GLMission.evaluate', ['fleuve', h], 'orbite circulaire, J2 seul');
    $('[data-mini-life]', mini).innerHTML = lifeText(e, h);
    const vEl = $('[data-mini-verdict]', mini);
    vEl.dataset.verdict = verdict; vEl.textContent = 'Verdict : ' + vText;
    $('[data-mini-checks]', mini).innerHTML = e.checks.map(c => `<li data-status="${esc(c.status)}"><span>${esc(c.title)}</span><b>${CHECK_WORD[c.status] || esc(c.status)}</b></li>`).join('');
    win.dataset.verdict = verdict;
  }
  // the demo: 500 → 550 km once, marked « Démo » ; stops at the first mouse move, touch or key, never restarts
  let demoRaf = 0, frameEl = null;
  function stopDemo(why) {
    if (state.demo === 'stopped') return;
    const was = state.demo;
    state.demo = 'stopped'; win.dataset.demo = 'stopped'; state.demoStop = why;
    cancelAnimationFrame(demoRaf);
    if (frameEl && frameEl.contentWindow) { try { frameEl.contentWindow.postMessage({ type: 'gl-demo-stop' }, '*'); } catch (e) { /* closed */ } }
    ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(t => window.removeEventListener(t, onUser, true));
    return was;
  }
  function onUser(e) { stopDemo(e.type); }
  function startDemo() {
    if (state.demo !== 'idle' || reduced() || !M()) { if (state.demo === 'idle') { state.demo = 'stopped'; win.dataset.demo = 'off'; } return; }
    state.demo = 'running'; win.dataset.demo = 'running';
    ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, onUser, { capture: true, passive: true }));
    const t0 = performance.now() + 600, dur = 5200;
    const step = now => {
      if (state.demo !== 'running') return;
      const k = Math.max(0, Math.min(1, (now - t0) / dur));
      const nh = 500 + 50 * k;
      if (Math.round(nh) !== Math.round(miniH)) { miniH = nh; renderMini(); }
      if (k < 1) demoRaf = requestAnimationFrame(step); else { state.demo = 'done'; win.dataset.demo = 'done'; }
    };
    demoRaf = requestAnimationFrame(step);
  }
  // the real Atelier, when its page answers (F1: atelier.html?embed=1&demo=altitude posts { type: 'gl-embed-ready' })
  function tryAtelier() {
    if (narrow() || frameEl) return;
    frameEl = doc.createElement('iframe');
    frameEl.className = 'hm-iframe'; frameEl.title = 'L’Atelier de mission, gabarit FLEUVE (projet imaginé)';
    frameEl.src = url('atelier.html?embed=1&t=fleuve&demo=altitude' + (reduced() ? '&static=1' : ''));
    // created on approach, so no loading="lazy" (a lazy frame that is not laid out never loads); kept laid out but
    // invisible until the Atelier answers, so that it is drawn at its real size
    frameEl.classList.add('is-pending'); frameEl.setAttribute('aria-hidden', 'true'); frameEl.setAttribute('tabindex', '-1');
    $('[data-window-body]').appendChild(frameEl);
  }
  window.addEventListener('message', e => {
    const d = e.data || {};
    if (!frameEl || e.source !== frameEl.contentWindow) return;
    if (d.type === 'gl-embed-ready') {
      frameEl.classList.remove('is-pending'); frameEl.removeAttribute('aria-hidden'); frameEl.removeAttribute('tabindex');
      mini.hidden = true; win.classList.add('is-real');
      cancelAnimationFrame(demoRaf);
      if (d.demo && state.demo !== 'stopped') {
        // the Atelier plays its own demo: a gesture on the home page stops it (gl-demo-stop), one inside the frame too
        if (state.demo !== 'running') ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(t => window.addEventListener(t, onUser, { capture: true, passive: true }));
        state.demo = 'running'; win.dataset.demo = 'running';
      } else {
        if (d.demo) { try { frameEl.contentWindow.postMessage({ type: 'gl-demo-stop' }, '*'); } catch (err) { /* closed */ } }
        state.demo = 'stopped'; win.dataset.demo = d.demo ? 'stopped' : 'embed';
      }
    }
    if (d.type === 'gl-demo-stopped') { stopDemo('frame'); win.dataset.demo = 'stopped'; }
  });

  /* ================================================================== 3. « Faut-il un satellite ? » (constellationGaps) */
  const gaps = { n: 1, mode: 'plane', cache: {} };
  function renderGaps() {
    const svg = $('[data-gaps-svg]'); if (!svg) return;
    const n = gaps.n, mode = n === 1 ? 'plane' : gaps.mode;
    $('[data-gaps-n-out]').textContent = n;
    $$('[data-gaps-mode]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.gapsMode === mode ? 'true' : 'false'); b.disabled = n === 1; });
    const planes = mode === 'raan' ? n : 1, perPlane = mode === 'raan' ? 1 : n;
    let s = '<circle r="70" class="hm-polar-earth"/><circle r="100" class="hm-polar-orbit"/><circle r="3" class="hm-polar-pole"/>';
    for (let k = 0; k < planes; k++) {
      const a = (k * 180 / planes) * Math.PI / 180, cx = Math.cos(a), sy = Math.sin(a);
      s += `<line x1="${(-100 * cx).toFixed(1)}" y1="${(-100 * sy).toFixed(1)}" x2="${(100 * cx).toFixed(1)}" y2="${(100 * sy).toFixed(1)}" class="hm-polar-plane"/>`;
      for (let j = 0; j < perPlane; j++) {
        const u = j / perPlane * 2 * Math.PI, r = 100 * Math.cos(u);
        s += `<circle cx="${(r * cx).toFixed(1)}" cy="${(r * sy).toFixed(1)}" r="5" class="hm-polar-sat"/>`;
      }
    }
    svg.innerHTML = s;
    const maxEl = $('[data-gaps-max]'), meanEl = $('[data-gaps-mean]');
    if (!M() || !M().constellationGaps) return;
    const hKm = (M().PRESETS && M().PRESETS.fleuve && M().PRESETS.fleuve.orbit.hKm) || 500;
    const key = n + mode;
    const args = mode === 'raan' ? { hKm, N: n, mode: 'raan', dRaanDeg: 180 / n, target: 'bakel' } : { hKm, N: n, mode: 'plane', target: 'bakel' };
    const r = gaps.cache[key] || (gaps.cache[key] = M().constellationGaps(args));
    const dom = 'orbite circulaire héliosynchrone, Terre sphérique, J2 seul, six jours simulés, un passage compte au-dessus de l’élévation minimale de la méthode';
    maxEl.innerHTML = mark(fr(r.maxGapH, 1) + NB + 'h', { mark: 'C', fn: 'GLMission.constellationGaps', args: [args], test: T_MIS, domain: dom });
    meanEl.innerHTML = mark(fr(r.meanGapH, 1) + NB + 'h', { mark: 'C', fn: 'GLMission.constellationGaps', args: [args], test: T_MIS, domain: dom });
  }
  const gN = $('[data-gaps-n]');
  gN.style.setProperty('--p', '0%');
  gN.addEventListener('input', () => { gaps.n = +gN.value; gN.style.setProperty('--p', ((gaps.n - 1) / 3 * 100) + '%'); renderGaps(); });
  $$('[data-gaps-mode]').forEach(b => b.addEventListener('click', () => { gaps.mode = b.dataset.gapsMode; renderGaps(); }));
  renderGaps();

  /* ================================================================== 4. the exploded CubeSat (object view of GLScene) */
  // The object view (Z1) draws the generic CubeSat on the page's single renderer, the one of the Earth of the first
  // screen: GLScene.info().contexts stays 1. Studio light, framing on the model, springs for explode and focus.
  const cube = { scene: null, sel: null, hot: null, dots: [], parts: [], sections: [] };
  const REP = { structure: 'frame', energie: 'panels', bord: 'obc', 'radio-antennes': 'antennas', 'charge-utile': 'camera' };
  function showPart(secId) {
    const sec = cube.sections.find(s => s.id === secId);
    if (!sec) { cube.sel = secId; syncToc(); return; }
    cube.sel = secId;
    const box = $('[data-part]');
    const H = { mark: 'H', note: 'Ordre de grandeur générique choisi par SenSpaceLab pour cette maquette, pas une mesure d’un satellite réel.' };
    box.innerHTML = `<h3 class="hm-part-title">${esc(sec.num)} · ${esc(sec.title)}</h3>` + sec.parts.map(id => {
      const p = cube.parts.find(x => x.id === id); if (!p) return '';
      const rows = [];
      if (p.massG) rows.push(['Masse', mark(fr(p.massG, 0) + NB + 'g', H)]);
      if (p.powerW != null) rows.push([id === 'radio' ? 'En émission' : 'Consommation', mark(fr(p.powerW, 2) + NB + 'W', H)]);
      if (id === 'panels' && M() && M().panelPeakW) rows.push(['Au soleil', mark(fr(M().panelPeakW('1U', false), 1) + NB + 'W', { mark: 'C', fn: 'GLMission.panelPeakW', args: ['1U', false], test: T_MIS, domain: 'moyenne sur l’orientation, début de vie, cellules à 30 %' })]);
      return `<div class="hm-part-item"><p><b>${esc(p.name)}</b>. ${esc(p.desc)}</p>${rows.length ? `<dl>${rows.map(r => `<div><dt>${r[0]}</dt><dd>${r[1]}</dd></div>`).join('')}</dl>` : ''}</div>`;
    }).join('');
    if (cube.scene) { try { cube.scene.part(secId); } catch (e) { /* model not ready */ } }
    syncToc();
  }
  function syncToc() {
    $$('[data-section]').forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.section === cube.sel ? 'true' : 'false');
      b.classList.toggle('is-hot', b.dataset.section === cube.hot);
    });
    cube.dots.forEach(d => d.el.classList.toggle('is-hot', d.sec === cube.hot || d.sec === cube.sel));
  }
  function hoverSec(id) {
    if (cube.hot === id) return;
    cube.hot = id; syncToc();
    if (cube.scene) cube.scene.satellite().highlight(id || null);
  }
  $$('[data-section]').forEach(b => {
    b.addEventListener('pointerenter', () => hoverSec(b.dataset.section));
    b.addEventListener('pointerleave', () => hoverSec(null));
    b.addEventListener('focus', () => hoverSec(b.dataset.section));
    b.addEventListener('blur', () => hoverSec(null));
    b.addEventListener('click', () => showPart(b.dataset.section));
  });
  const ex = $('[data-explode]');
  function setExplode() {
    ex.style.setProperty('--p', ex.value + '%');
    if (cube.scene) cube.scene.satellite().setExplode(+ex.value / 100);   // the view refits itself on the model
  }
  ex.addEventListener('input', setExplode);
  ex.style.setProperty('--p', ex.value + '%');
  const NO3D = 'Vue 3D indisponible sur cet appareil : le sommaire reste utilisable.';
  function mountCube() {
    const view = $('[data-cube-view]'), wait = $('[data-cube-wait]');
    if (cube.scene) return;
    if (!window.GLScene) { wait.textContent = NO3D; return; }
    let s;
    try {
      s = GLScene.create(view, { mode: 'object', size: '1U', wings: 0, explode: +ex.value / 100, env: 'studio', pad: 1.08, quality: narrow() ? 'low' : 'auto', label: 'Maquette générique d’un CubeSat 1U, en trois dimensions' });
    } catch (e) { wait.textContent = NO3D; return; }
    cube.scene = api.cube = s;
    const go = () => {
      if (s.kind !== '3d') { wait.textContent = NO3D; return; }
      cube.parts = s.satellite().parts; cube.sections = s.satellite().sections;
      wait.hidden = true;
      // hotspots on the object, linked both ways with the table of contents
      const layer = $('[data-dots]');
      cube.sections.forEach(sec => {
        if (!sec.parts.length) return;
        const d = doc.createElement('button');
        d.type = 'button'; d.className = 'hm-dot'; d.textContent = sec.num; d.setAttribute('aria-label', sec.num + ', ' + sec.title);
        d.addEventListener('pointerenter', () => hoverSec(sec.id)); d.addEventListener('pointerleave', () => hoverSec(null));
        d.addEventListener('click', () => showPart(sec.id));
        layer.appendChild(d); cube.dots.push({ el: d, sec: sec.id, part: REP[sec.id] || sec.parts[0] });
      });
      const place = () => {
        const at = {}; s.anchors(cube.dots.map(d => d.part)).forEach(a => { if (a) at[a.id] = a; });
        cube.dots.forEach(d => {
          const a = at[d.part]; if (!a) return;
          d.el.style.transform = `translate(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px)`;
          d.el.style.opacity = a.front ? 1 : 0;
        });
      };
      s.on('frame', place); place();
      s.on('pick', e => { if (e && e.kind === 'part') showPart(e.section || (cube.sections.find(x => x.parts.includes(e.id)) || {}).id); });
      if (cube.sel) showPart(cube.sel);
    };
    if (s.ready && s.ready.then) s.ready.then(go, () => { wait.textContent = NO3D; }); else go();
  }
  // core.js (the scene engine) is already there on a wide screen ; on a phone it comes here, sat.js with it
  near($('[data-cube-sec]'), () => scripts(['js/ui/scene3d/core.js', 'js/ui/scene3d/sat.js']).then(mountCube), '500px');

  /* ================================================================== 5. the climb: a drawn illustration (pass S) */
  // « Du toit d'une école à l'orbite géostationnaire », drawn by hand in SVG on a logarithmic altitude scale: a school
  // roof in Dakar (with a small Yagi antenna), an airliner, a radiosonde balloon, a generic space station, GaindéSat-1A
  // (CubeSat 1U), GPS satellites and the geostationary orbit. The sky at each height takes the colour of the air above
  // it (scale height 8.5 km): blue at the bottom, black higher up ; the Earth curves as the view climbs and the Atlantic
  // appears west of Dakar ; the last view steps back to show the whole ladder. No image, no logo: shapes drawn in code.
  // Pinned over 160 vh of scrolling (wide screens, full motion) ; otherwise five fixed views with buttons.
  // Objects and the Earth are not to scale (the caption says so) ; only the altitudes follow the ruler.
  const climbEl = $('[data-climb]'), svg = $('[data-climb-svg]'), SVGNS = 'http://www.w3.org/2000/svg';
  const GROUND = -2.6;                         // log10(km) of the ground line: 2.5 m ; the school's roof is at 10 m
  const LG = h => Math.log10(h);
  const H_NOTE = n => ({ mark: 'H', note: n });
  function stops() {
    const t = window.GL_TLES, first = t && t[0], C = P().C;
    const hGps = P().altitudeForPeriod(C.SIDEREAL_DAY / 2), g = P().gravityAt(420);
    return [
      { id: 'toit', name: 'Le toit d’une école', items: [
        { id: 'toit', name: 'Toit d’une école à Dakar', h: 0.01, val: H_NOTE('Ordre de grandeur : un toit d’école à deux niveaux, une dizaine de mètres.') }],
        say: 'Le départ. Une petite antenne sur un toit suffit pour écouter un satellite qui passe.' },
      { id: 'air', name: 'Dans l’air', items: [
        { id: 'avion', name: 'Avion de ligne', h: 11, val: H_NOTE('Ordre de grandeur : un avion de ligne vole en croisière vers 10 à 12 km d’altitude.') },
        { id: 'ballon', name: 'Ballon-sonde', h: 30, val: H_NOTE('Ordre de grandeur : un ballon-sonde météorologique éclate en général entre 20 et 35 km.') }],
        say: 'Au-dessus des avions, l’air devient si rare que le ciel vire au bleu nuit.' },
      { id: 'leo', name: 'L’orbite basse', items: [
        { id: 'iss', name: 'Station spatiale internationale', h: 420, val: H_NOTE('Ordre de grandeur : l’altitude de la Station varie de quelques dizaines de kilomètres selon les relèvements d’orbite.') },
        first ? { id: '1a', name: 'GaindéSat-1A, à son lancement', h: first.alt, val: { mark: 'S', src: 'celestrak', url: 'https://celestrak.org/satcat/table-satcat.php?CATNR=60529', label: 'CelesTrak, premier TLE publié de GaindéSat-1A (' + frDate(first.epoch.slice(0, 10)) + '), altitude moyenne', date: '2026-12-03' } }
          : { id: '1a', name: 'GaindéSat-1A, à son lancement', h: 500, val: H_NOTE('TLE non chargés : ordre de grandeur.') }],
        say: `La pesanteur y vaut encore ${mark(fr(g, 1) + NB + 'm/s²', { mark: 'C', fn: 'GLPhysics.gravityAt', args: [420], test: T_PHYS, domain: 'Terre sphérique, sans rotation' })}${NNB}: on y flotte parce qu’on tombe sans cesse autour de la Terre.`, html: true },
      { id: 'gps', name: 'Les satellites GPS', items: [
        { id: 'gps', name: 'Satellites GPS', h: hGps, val: { mark: 'C', fn: 'GLPhysics.altitudeForPeriod', args: [C.SIDEREAL_DAY / 2], test: T_PHYS, domain: 'orbite circulaire d’une période d’un demi-jour sidéral (celle des GPS), Terre sphérique' } }],
        say: 'Deux tours de Terre par jour. Leurs signaux donnent sa position à ton téléphone.' },
      { id: 'geo', name: 'L’orbite géostationnaire', items: [
        { id: 'geo', name: 'Orbite géostationnaire', h: P().geoAltitude(), val: { mark: 'C', fn: 'GLPhysics.geoAltitude', args: [], test: T_PHYS, domain: 'orbite circulaire de période égale au jour sidéral' } }],
        say: 'Un tour en un jour, comme la Terre : vu du sol, le satellite semble immobile. Vue d’ensemble de la montée.' },
    ];
  }
  let STOPS = stops();
  // the five views: top and bottom of the window in log10(km), and how curved the Earth is (0 flat, 1 round)
  const VIEWS = (() => {
    const v = (c, span, k) => ({ T: c + span / 2, B: c - span / 2, k });
    const span4 = (LG(35786) - GROUND) / (0.88 - 0.34), B4 = GROUND - 0.34 * span4;
    return [v(GROUND + 0.32 * 1.7, 1.7, 0), v(1.26, 1.7, 0.32), v(2.66, 1.7, 0.68), v(4.2, 1.7, 1), { T: B4 + span4, B: B4, k: 0.55 }];
  })();
  const climb = { s: 0, pinned: false, raf: 0, anim: 0, W: 0, H: 0, built: false, el: {}, t: 0, drift: 0, seen: false };
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = k => k * k * (3 - 2 * k);
  const clamp01 = k => Math.max(0, Math.min(1, k));
  function hFmt(h) { return h < 1 ? fr(h * 1000, 0) + NB + 'm' : fr(h, 0) + NB + 'km'; }

  // ---- drawings (local coordinates, nominal size ; origin at the object's altitude)
  const DRAW = {
    // the school stands on the ground: origin at the foot of the wall, roof at y = -100
    toit: () => {
      // soft shadows first: the building and the baobab cast flat, half-transparent shapes on the ground (sun high, from the upper left)
      let s = '<path d="M-80,0 L80,0 L132,10 L-28,10 Z" fill="#3A2E1E" opacity="0.18"/><ellipse cx="128" cy="3" rx="26" ry="4" fill="#3A2E1E" opacity="0.2"/>' +
        '<rect x="-80" y="-92" width="160" height="92" fill="#E6CF9E"/><rect x="-80" y="-48" width="160" height="4" fill="#CDB17A"/><rect x="-80" y="-7" width="160" height="7" fill="#C2A46C"/>' +
        '<rect x="-84" y="-100" width="168" height="9" fill="#F1E4C6" stroke="#BFA674" stroke-width="0.8"/>' +
        // the shaded right wall and the shadow under the parapet
        '<rect x="56" y="-91" width="24" height="91" fill="#3A2E1E" opacity="0.1"/><rect x="-80" y="-91" width="160" height="4" fill="#3A2E1E" opacity="0.14"/>';
      for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
        const x = -70 + i * 24, y = r ? -38 : -82;
        if (r === 1 && (i === 2 || i === 3)) continue;
        s += `<rect x="${x}" y="${y}" width="16" height="22" fill="#2F5F7E"/><line x1="${x + 8}" y1="${y}" x2="${x + 8}" y2="${y + 22}" stroke="#E6CF9E" stroke-width="1"/>`;
      }
      s += '<rect x="-11" y="-34" width="22" height="34" fill="#7A4E33"/><rect x="-16" y="-38" width="32" height="4" fill="#C2A46C"/>';
      // water tank on the roof
      s += '<path d="M42,-100 L44,-108 M60,-100 L58,-108" stroke="#7E8792" stroke-width="1.4"/><rect x="38" y="-122" width="26" height="15" rx="3" fill="#F4F2ED" stroke="#9AA0A6" stroke-width="0.9"/>';
      // a small Yagi antenna (a radio club's): mast, boom and elements
      s += '<line x1="-46" y1="-100" x2="-46" y2="-142" stroke="#2A323C" stroke-width="1.6"/><line x1="-66" y1="-142" x2="-24" y2="-142" stroke="#2A323C" stroke-width="1.4"/>';
      [[-64, 9], [-56, 8], [-48, 7.5], [-40, 7], [-32, 6.5], [-26, 6]].forEach(([x, l]) => { s += `<line x1="${x}" y1="${-142 - l}" x2="${x}" y2="${-142 + l}" stroke="#2A323C" stroke-width="1.1"/>`; });
      // a plain pennant on the mast (no emblem)
      s += '<path d="M-46,-142 L-46,-158 L-34,-154 L-46,-150 Z" fill="#E07A3E"/><line x1="-46" y1="-142" x2="-46" y2="-158" stroke="#2A323C" stroke-width="1.2"/>';
      // two pupils of the radio club on the roof: one points at the antenna, one holds a notebook ; their shadows
      const kid = (x, shirt, arm) => '<ellipse cx="' + (x + 4) + '" cy="-100" rx="7" ry="1.6" fill="#3A2E1E" opacity="0.22"/>' +
        '<rect x="' + (x - 3.2) + '" y="-112" width="2.6" height="12" fill="#2A323C"/><rect x="' + (x + 0.6) + '" y="-112" width="2.6" height="12" fill="#2A323C"/>' +
        '<rect x="' + (x - 4.4) + '" y="-125" width="8.8" height="14" rx="2.4" fill="' + shirt + '"/>' +
        '<circle cx="' + x + '" cy="-129.5" r="4.4" fill="#5B3A26"/>' + arm;
      s += kid(-14, '#F2F2EE', '<line x1="-11" y1="-122" x2="-24" y2="-133" stroke="#5B3A26" stroke-width="2" stroke-linecap="round"/>') +
        kid(6, '#E0A73A', '<rect x="-0.5" y="-121" width="7" height="5" fill="#F4F2ED" stroke="#9AA0A6" stroke-width="0.5"/>');
      // a baobab next to the school
      s += '<path d="M110,0 C112,-16 108,-34 113,-48 L127,-48 C132,-34 128,-16 131,0 Z" fill="#8A6A4E"/>' +
        '<path d="M115,-46 L102,-66 M118,-47 L116,-72 M124,-47 L132,-70 M126,-46 L142,-60" stroke="#8A6A4E" stroke-width="3" stroke-linecap="round" fill="none"/>' +
        '<g fill="#6F8048"><circle cx="100" cy="-70" r="7"/><circle cx="116" cy="-76" r="8"/><circle cx="133" cy="-73" r="7"/><circle cx="144" cy="-62" r="6"/></g>';
      return s;
    },
    avion: () =>
      '<rect x="-250" y="-3" width="190" height="3" fill="url(#hm-trail)"/>' +
      '<path d="M-52,-6 L-62,-28 L-50,-28 L-34,-8 Z" fill="#CBD2DA" stroke="#8C96A2" stroke-width="0.7"/>' +
      '<path d="M-58,-3 C-58,-8 -50,-9 -40,-9 L42,-9 C53,-9 60,-5 63,0 C60,4 53,6 42,6 L-42,6 C-52,6 -58,2 -58,-3 Z" fill="#EEF1F4" stroke="#8C96A2" stroke-width="0.8"/>' +
      '<path d="M-50,-1 L-66,5 L-58,5 L-44,1 Z" fill="#CBD2DA" stroke="#8C96A2" stroke-width="0.6"/>' +
      '<path d="M-8,2 L-30,17 L-19,18 L14,3 Z" fill="#CBD2DA" stroke="#8C96A2" stroke-width="0.7"/>' +
      '<rect x="-10" y="7" width="18" height="6" rx="3" fill="#B7BFC8" stroke="#8C96A2" stroke-width="0.6"/>' +
      '<line x1="-38" y1="-3.5" x2="38" y2="-3.5" stroke="#55606C" stroke-width="1.6" stroke-dasharray="2 3"/>' +
      '<path d="M50,-5.5 L57,-3" stroke="#55606C" stroke-width="1.6" stroke-linecap="round"/>',
    ballon: () =>
      '<line x1="0" y1="24" x2="0" y2="64" stroke="#D9D6CF" stroke-width="0.9"/>' +
      '<circle r="21" fill="#F4F2ED" stroke="#C7C2B8" stroke-width="0.9"/><path d="M8,-17 A19,19 0 0 1 8,17 A24,24 0 0 0 8,-17 Z" fill="#000" opacity="0.07"/>' +
      '<path d="M-4,20 L4,20 L2,26 L-2,26 Z" fill="#DDD9D0"/>' +
      '<path d="M-9,47 Q0,37 9,47 Z" fill="#E07A4F"/><path d="M-9,47 L0,40 L9,47" stroke="#B9603B" stroke-width="0.6" fill="none"/>' +
      '<rect x="-5" y="64" width="10" height="9" fill="#F4F2ED" stroke="#A9A49A" stroke-width="0.8"/>',
    iss: () => {
      const wing = (x, y) => {
        let s = `<rect x="${x - 6}" y="${y}" width="12" height="34" fill="#A9772F" stroke="#6E4E1E" stroke-width="0.6"/><line x1="${x}" y1="${y}" x2="${x}" y2="${y + 34}" stroke="#6E4E1E" stroke-width="0.6"/>`;
        for (let k = 1; k < 5; k++) s += `<line x1="${x - 6}" y1="${y + k * 6.8}" x2="${x + 6}" y2="${y + k * 6.8}" stroke="#6E4E1E" stroke-width="0.4"/>`;
        return s;
      };
      let s = '<rect x="-72" y="-2.5" width="144" height="5" fill="#C9CED4" stroke="#7E8792" stroke-width="0.6"/><line x1="-72" y1="0" x2="72" y2="0" stroke="#7E8792" stroke-width="0.6" stroke-dasharray="3 3"/>';
      [-62, -46, 46, 62].forEach(x => { s += wing(x, -37) + wing(x, 3); });
      s += '<rect x="-26" y="-22" width="9" height="18" fill="#F2F3F5" stroke="#9AA0A6" stroke-width="0.6"/><rect x="17" y="4" width="9" height="18" fill="#F2F3F5" stroke="#9AA0A6" stroke-width="0.6"/>' +
        '<rect x="-6" y="-2" width="12" height="40" rx="5" fill="#E3E6EA" stroke="#8C949D" stroke-width="0.7"/><rect x="-26" y="22" width="52" height="10" rx="5" fill="#E3E6EA" stroke="#8C949D" stroke-width="0.7"/>';
      return s;
    },
    '1a': () =>
      '<line x1="-11" y1="-4" x2="-30" y2="-4" stroke="#D8DDE3" stroke-width="1"/><line x1="11" y1="4" x2="30" y2="4" stroke="#D8DDE3" stroke-width="1"/>' +
      '<line x1="4" y1="-11" x2="4" y2="-30" stroke="#D8DDE3" stroke-width="1"/><line x1="-4" y1="11" x2="-4" y2="30" stroke="#D8DDE3" stroke-width="1"/>' +
      '<rect x="-11" y="-11" width="22" height="22" fill="#1C2A44" stroke="#6FD3E8" stroke-width="1.6"/>' +
      '<g fill="#3A5D93"><rect x="-8.5" y="-8.5" width="7.5" height="7.5"/><rect x="1" y="-8.5" width="7.5" height="7.5"/><rect x="-8.5" y="1" width="7.5" height="7.5"/><rect x="1" y="1" width="7.5" height="7.5"/></g>',
    gps: () => {
      const panel = x => { let s = `<rect x="${x}" y="-9" width="36" height="18" fill="#25365C" stroke="#8C95A8" stroke-width="0.7"/>`; for (let k = 1; k < 6; k++) s += `<line x1="${x + k * 6}" y1="-9" x2="${x + k * 6}" y2="9" stroke="#8C95A8" stroke-width="0.4"/>`; return s; };
      return panel(-54) + panel(18) + '<line x1="-18" y1="0" x2="-10" y2="0" stroke="#AEB4BE" stroke-width="1.4"/><line x1="10" y1="0" x2="18" y2="0" stroke="#AEB4BE" stroke-width="1.4"/>' +
        '<rect x="-10" y="-12" width="20" height="24" fill="#C8A048" stroke="#86691F" stroke-width="0.8"/><rect x="-7" y="12" width="14" height="5" fill="#E7E3D8" stroke="#86691F" stroke-width="0.6"/>';
    },
    geo: () => {
      const panel = x => { let s = `<rect x="${x}" y="-7" width="40" height="14" fill="#25365C" stroke="#8C95A8" stroke-width="0.7"/>`; for (let k = 1; k < 5; k++) s += `<line x1="${x + k * 8}" y1="-7" x2="${x + k * 8}" y2="7" stroke="#8C95A8" stroke-width="0.4"/>`; return s; };
      return panel(-64) + panel(24) + '<line x1="-24" y1="0" x2="-12" y2="0" stroke="#AEB4BE" stroke-width="1.4"/><line x1="12" y1="0" x2="24" y2="0" stroke="#AEB4BE" stroke-width="1.4"/>' +
        '<ellipse cx="0" cy="-15" rx="10" ry="4" fill="#EEECE6" stroke="#8C8778" stroke-width="0.8"/><ellipse cx="0" cy="15" rx="10" ry="4" fill="#EEECE6" stroke="#8C8778" stroke-width="0.8"/>' +
        '<rect x="-12" y="-12" width="24" height="24" fill="#DCD6C6" stroke="#8C8778" stroke-width="0.8"/>';
    },
    cloud: () => '<g fill="#FFFFFF" opacity="0.9"><ellipse cx="0" cy="0" rx="46" ry="12"/><circle cx="-18" cy="-8" r="13"/><circle cx="4" cy="-14" r="17"/><circle cx="24" cy="-6" r="12"/></g>',
  };
  // what is drawn, where: altitude (log10 km), horizontal place (fraction of the drawing's width), label side
  function objects() {
    const at = id => { for (let i = 0; i < STOPS.length; i++) { const it = STOPS[i].items.find(x => x.id === id); if (it) return { h: it.h, stop: i, name: it.name }; } return null; };
    const o = [];
    const add = (id, draw, x, lbl, extra) => { const a = at(id); if (a) o.push(Object.assign({ id, draw, v: LG(a.h), x, stop: a.stop, label: lbl == null ? a.name : lbl }, extra || {})); };
    add('toit', 'toit', 0.5, 'Toit d’une école, Dakar', { ground: true, dx: 0 });
    o.push({ id: 'c1', draw: 'cloud', v: LG(1.5), x: 0.26, stop: -1, label: '', drift: 9 }, { id: 'c2', draw: 'cloud', v: LG(2.6), x: 0.8, stop: -1, label: '', drift: 6 });
    add('avion', 'avion', 0.66, 'Avion de ligne', { dx: 72 });
    add('ballon', 'ballon', 0.32, 'Ballon-sonde', { dx: 30 });
    add('iss', 'iss', 0.36, 'Station spatiale', { dx: 82 });
    add('1a', '1a', 0.76, 'GaindéSat-1A', { dx: 36, real: true });
    const g = at('gps');
    if (g) { o.push({ id: 'gps', draw: 'gps', v: LG(g.h), x: 0.3, stop: g.stop, label: 'Satellites GPS', dx: 0, dy: 34, anchor: 'middle' }, { id: 'gps2', draw: 'gps', v: LG(g.h), x: 0.8, stop: g.stop, label: '' }); }
    add('geo', 'geo', 0.56, 'Orbite géostationnaire', { dx: 70, line: true });
    return o;
  }
  let OBJ = objects();
  const STAR = (() => { let x = 1234567; const r = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); return Array.from({ length: 150 }, () => [r(), r(), r() * 0.7 + 0.3, r() < 0.15 ? 1.6 : 1]); })();
  // distant clouds: [x fraction, height above the horizon in px, scale, drift px/s]
  const FAR = [[0.12, 46, 0.42, 5], [0.47, 30, 0.3, 3.5], [0.86, 58, 0.5, 6]];
  // a label on its own small dark plate: readable on any sky, from the light blue to the black
  function pill(rect, text, on) {
    if (!on) { rect.setAttribute('opacity', 0); return; }
    let b; try { b = text.getBBox(); } catch (e) { b = null; }
    if (!b || !b.width) { rect.setAttribute('opacity', 0); return; }
    rect.setAttribute('x', (b.x - 4).toFixed(1)); rect.setAttribute('y', (b.y - 2).toFixed(1));
    rect.setAttribute('width', (b.width + 8).toFixed(1)); rect.setAttribute('height', (b.height + 4).toFixed(1));
    rect.setAttribute('opacity', 1);
  }
  // the coast seen from above, in units of the planet's size, Dakar at (0, 0): the Grande Côte runs up to the
  // north-east, the Cap-Vert peninsula points west, the Petite Côte runs down to the south-east ; the Atlantic is west
  const COAST = [[0.5, -0.1], [0.22, -0.02], [0.08, -0.004], [0.03, 0.0], [-0.03, 0.004], [-0.075, 0.014], [-0.08, 0.03], [-0.04, 0.042], [0.0, 0.05], [0.035, 0.07], [0.05, 0.1], [0.06, 0.2], [0.05, 0.32], [0.09, 0.46], [0.07, 0.62], [0.12, 0.85], [0.1, 1.2], [0.1, 3]];
  const TICKS = [-3, -2, -1, 0, 1, 2, 3, 4, 5];
  const TICK_LABEL = { '-3': '1 m', '-2': '10 m', '-1': '100 m', 0: '1 km', 1: '10 km', 2: '100 km', 3: '1 000 km', 4: '10 000 km', 5: '100 000 km' };
  const el = (tag, attrs, parent) => { const n = doc.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };
  function buildClimb() {
    if (!svg) return;
    const E = climb.el;
    Array.from(svg.childNodes).forEach(n => { if (n.nodeName !== 'title') n.remove(); });
    const defs = el('defs', {}, svg);
    E.sky = el('linearGradient', { id: 'hm-sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    E.skyStops = Array.from({ length: 13 }, (_, i) => el('stop', { offset: (i / 12).toFixed(3) }, E.sky));
    const tr = el('linearGradient', { id: 'hm-trail', x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
    el('stop', { offset: 0, 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, tr); el('stop', { offset: 1, 'stop-color': '#FFFFFF', 'stop-opacity': 0.75 }, tr);
    E.clip = el('clipPath', { id: 'hm-earth-clip' }, defs); E.clipC = el('circle', {}, E.clip);
    E.bg = el('rect', { x: 0, y: 0, fill: 'url(#hm-sky)' }, svg);
    E.stars = el('g', { fill: '#ECEAE4' }, svg);
    E.starEls = STAR.map(() => el('rect', { width: 1.3, height: 1.3 }, E.stars));
    E.ruler = el('g', { class: 'hm-cl-ruler' }, svg);
    E.rulerLine = el('line', {}, E.ruler);
    E.ticks = TICKS.map(d => ({ d, major: el('line', {}, E.ruler), minor: [el('line', {}, E.ruler), el('line', {}, E.ruler)], pill: el('rect', { class: 'hm-cl-pill', rx: 3 }, E.ruler), text: Object.assign(el('text', { class: 'hm-cl-tick' }, E.ruler), { textContent: TICK_LABEL[d] }) }));
    E.geoLine = el('line', { class: 'hm-cl-geo', 'stroke-dasharray': '6 6' }, svg);
    // distant clouds, low over the horizon (far away, so they look low): only seen from the roof
    E.far = el('g', {}, svg);
    E.farEls = FAR.map(c => { const g = el('g', {}, E.far); g.innerHTML = DRAW.cloud(); return g; });
    E.objs = OBJ.map(o => {
      const g = el('g', { class: 'hm-cl-obj' + (o.real ? ' is-real' : '') }, svg);
      g.innerHTML = DRAW[o.draw]();
      const p = o.label ? el('rect', { class: 'hm-cl-pill', rx: 3 }, svg) : null;
      const t = o.label ? el('text', { class: 'hm-cl-label' + (o.real ? ' is-real' : '') }, svg) : null;
      if (t) t.textContent = o.label;
      return { o, g, t, p };
    });
    E.earth = el('g', {}, svg);
    E.halo = el('circle', { fill: 'none', stroke: '#8EC5F2', 'stroke-width': 9 }, E.earth);
    E.ball = el('circle', { fill: '#D6C298' }, E.earth);
    E.sea = el('path', { fill: '#24507A', 'clip-path': 'url(#hm-earth-clip)' }, E.earth);
    E.limb = el('circle', { fill: 'none', stroke: '#9CCBF2', 'stroke-width': 2 }, E.earth);
    E.dakar = el('g', {}, E.earth);
    el('circle', { r: 2.6, fill: '#ECEAE4' }, E.dakar);
    E.dakarP = el('rect', { class: 'hm-cl-pill', rx: 3 }, E.dakar);
    E.dakarT = Object.assign(el('text', { class: 'hm-cl-label', x: 8, y: 14, fill: '#ECEAE4' }, E.dakar), { textContent: 'Dakar' });
    climb.built = true;
  }
  // sky colour of the air at an altitude (km): the share of the atmosphere above, scale height 8.5 km
  const airAt = h => Math.exp(-h / 8.5);
  function skyRgb(h) { const a = Math.pow(airAt(h), 0.55); return [5 + (112 - 5) * a, 8 + (166 - 8) * a, 14 + (222 - 14) * a].map(Math.round); }
  function viewAt(s) {
    const i = Math.max(0, Math.min(VIEWS.length - 2, Math.floor(s))), f = smooth(clamp01(s - i));
    const a = VIEWS[i], b = VIEWS[i + 1];
    return { T: lerp(a.T, b.T, f), B: lerp(a.B, b.B, f), k: lerp(a.k, b.k, f) };
  }
  function drawClimb(s) {
    if (!svg) return;
    if (!climb.built) buildClimb();
    const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
    if (W !== climb.W || H !== climb.H) { climb.W = W; climb.H = H; svg.setAttribute('viewBox', `0 0 ${W} ${H}`); }
    const E = climb.el, V = viewAt(s), span = V.T - V.B, ppd = H / span;
    const Y = v => H * (V.T - v) / span;
    const hAtY = y => Math.pow(10, V.T - y / H * span);
    const phone = W < 520;
    E.bg.setAttribute('width', W); E.bg.setAttribute('height', H);
    // (below the top of the Earth, the sky beside the planet takes the colour of the air at its top)
    const yTop0 = Math.min(Y(GROUND), H * lerp(0.92, 0.68, V.k));
    E.skyStops.forEach((st, i) => { st.setAttribute('stop-color', `rgb(${skyRgb(hAtY(Math.min(i / 12 * H, yTop0)))})`); });
    E.starEls.forEach((r, i) => {
      const [x, y, b, sz] = STAR[i], a = airAt(hAtY(y * H));
      r.setAttribute('x', (x * W).toFixed(1)); r.setAttribute('y', (y * H).toFixed(1)); r.setAttribute('width', sz); r.setAttribute('height', sz);
      r.setAttribute('opacity', (Math.max(0, 1 - a * 12) * b).toFixed(2));
    });
    // the Earth: a flat ground at the start, then a curved limb, then a small round planet under the whole ladder
    const k = V.k, xl = phone ? 40 : 64;            // the ruler's column
    const cx = xl + (W - xl) * 0.5;
    const R = W * Math.exp(lerp(Math.log(40), Math.log(0.5), smooth(k)));
    const yTop = yTop0;
    const cy = yTop + R;
    [E.halo, E.ball, E.limb, E.clipC].forEach(c => { c.setAttribute('cx', cx.toFixed(1)); c.setAttribute('cy', cy.toFixed(1)); c.setAttribute('r', R.toFixed(1)); });
    E.halo.setAttribute('stroke-opacity', (0.16 * k).toFixed(2));
    E.limb.setAttribute('stroke-opacity', (0.85 * k).toFixed(2));
    // the Atlantic, west of Dakar (left): a coast that starts at the city and runs down to the left
    const seaK = clamp01((k - 0.08) / 0.2);
    E.sea.setAttribute('opacity', seaK.toFixed(2));
    const u = Math.min(R, 0.9 * W);
    const P = COAST.map(([a, b]) => [cx + (a + 0.07) * u, yTop + b * u]);   // the peninsula tip at Dakar
    let d = 'M' + P[0][0].toFixed(1) + ',' + P[0][1].toFixed(1);
    for (let i = 1; i < P.length - 1; i++) d += ' Q' + P[i][0].toFixed(1) + ',' + P[i][1].toFixed(1) + ' ' + ((P[i][0] + P[i + 1][0]) / 2).toFixed(1) + ',' + ((P[i][1] + P[i + 1][1]) / 2).toFixed(1);
    const far = 3 * Math.max(R, W);
    d += ' L' + P[P.length - 1][0].toFixed(1) + ',' + (yTop + far).toFixed(1) + ' L' + (cx - far).toFixed(1) + ',' + (yTop + far).toFixed(1) + ' L' + (cx - far).toFixed(1) + ',' + (yTop - 10).toFixed(1) + ' Z';
    E.sea.setAttribute('d', d);
    // the distant clouds over the horizon, from the roof only
    const farOp = clamp01(1 - k * 6);
    E.far.setAttribute('opacity', (0.8 * farOp).toFixed(2));
    E.farEls.forEach((g, i) => {
      const [fx, fy, fs, fv] = FAR[i], span2 = W - xl + 120;
      const x = xl - 60 + ((((fx * (W - xl)) + climb.t * fv) % span2) + span2) % span2;
      g.setAttribute('transform', `translate(${x.toFixed(1)},${(Y(GROUND) - fy * (phone ? 0.7 : 1)).toFixed(1)}) scale(${(fs * (phone ? 0.75 : 1)).toFixed(2)})`);
    });
    E.ball.setAttribute('fill', k < 0.05 ? '#D6C298' : '#C9B183');
    E.dakar.setAttribute('transform', `translate(${cx.toFixed(1)},${yTop.toFixed(1)})`);
    E.dakar.setAttribute('opacity', (Y(GROUND) - yTop > 24 ? clamp01((k - 0.45) / 0.25) : 0).toFixed(2));
    pill(E.dakarP, E.dakarT, true);
    // the ruler (log10 km), on the left
    const inkFor = y => { const c = skyRgb(hAtY(Math.min(y, yTop0))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 100 ? '#1B2430' : '#C9CED6'; };
    E.rulerLine.setAttribute('x1', xl - 20); E.rulerLine.setAttribute('x2', xl - 20); E.rulerLine.setAttribute('y1', 0); E.rulerLine.setAttribute('y2', H);
    E.rulerLine.setAttribute('stroke', inkFor(H * 0.5)); E.rulerLine.setAttribute('stroke-opacity', 0.5);
    E.ticks.forEach(t => {
      const y = Y(t.d), ink = inkFor(y);
      const set = (ln, yy, w) => { ln.setAttribute('x1', xl - 20); ln.setAttribute('x2', xl - 20 + w); ln.setAttribute('y1', yy.toFixed(1)); ln.setAttribute('y2', yy.toFixed(1)); ln.setAttribute('stroke', ink); };
      set(t.major, y, 10);
      t.minor.forEach((ln, j) => { set(ln, Y(t.d + (j ? 0.699 : 0.301)), 5); ln.setAttribute('stroke-opacity', ppd > 80 ? 0.6 : 0); });
      const show = y > 14 && y < H - 4 && (ppd > 30 || t.d % 2 === 0);
      t.text.setAttribute('x', xl - 14); t.text.setAttribute('y', (y - 5).toFixed(1)); t.text.setAttribute('fill', '#E4E7EC');
      t.text.setAttribute('opacity', show ? 1 : 0);
      pill(t.pill, t.text, show);
    });
    // the objects: drawn at their altitude ; their size eases down when the view steps back
    const cur = Math.round(s), sc = Math.max(0.5, Math.min(1, Math.sqrt(1.7 / span))) * (phone ? 0.75 : 1);
    E.objs.forEach(({ o, g, t, p }) => {
      let x = xl + (W - xl) * o.x;
      if (o.drift) x = xl + 20 + (((x - xl - 20) + climb.t * o.drift) % (W - xl + 80) + (W - xl + 80)) % (W - xl + 80) - 40;
      let y = Y(o.v), scale = sc;
      if (o.ground) { scale = (Y(GROUND) - Y(LG(0.01))) / 100; y = Y(GROUND); }
      g.setAttribute('transform', `translate(${(o.ground ? cx : x).toFixed(1)},${y.toFixed(1)}) scale(${scale.toFixed(3)})`);
      const on = o.stop === cur || cur === 4;
      g.setAttribute('opacity', o.stop < 0 ? '0.9' : on ? '1' : '0.75');
      if (t) {
        // labels: left of the school (only once the view steps back: before, the side panel names it), above the GEO
        // line at its right end, under the GPS satellite ; else right of the object
        const lx = o.ground ? cx - 92 * scale : o.line ? W - 14 : x + (o.dx || 30) * sc;
        const ly = o.ground ? y - 112 * scale : o.line ? y - 8 : y + (o.dy || 4) * (o.dy ? sc : 1);
        t.setAttribute('text-anchor', o.ground || o.line ? 'end' : o.anchor || 'start');
        t.setAttribute('x', lx.toFixed(1)); t.setAttribute('y', ly.toFixed(1));
        t.setAttribute('fill', o.real ? '#6FD3E8' : '#E4E7EC');
        const show = o.ground ? scale < 0.8 : on;
        t.setAttribute('opacity', show ? 1 : 0);
        pill(p, t, show);
      }
      if (o.line) {
        E.geoLine.setAttribute('x1', xl - 10); E.geoLine.setAttribute('x2', W); E.geoLine.setAttribute('y1', y.toFixed(1)); E.geoLine.setAttribute('y2', y.toFixed(1));
      }
    });
    if (E.objs.length) { const geo = E.objs.find(x => x.o.id === 'geo'); E.geoLine.setAttribute('opacity', geo ? 0.7 : 0); }
  }
  function renderStops() {
    const ol = $('[data-stops]');
    ol.innerHTML = STOPS.map((st, i) => `<li><button type="button" data-stop="${i}" aria-pressed="false"><span class="num">0${i + 1}</span> ${esc(st.name)}</button></li>`).join('');
    $$('[data-stop]', ol).forEach(b => b.addEventListener('click', () => goStop(+b.dataset.stop)));
  }
  function renderCote(i) {
    const st = STOPS[i];
    $('[data-cote]').innerHTML = `<dl class="hm-cote-list">${st.items.map(it => `<div><dt>${esc(it.name)}</dt><dd>${mark(hFmt(it.h), it.val)}</dd></div>`).join('')}</dl>` +
      `<p class="hm-cote-say">${st.html ? st.say : esc(st.say)}</p>`;
    $$('[data-stop]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.stop === i ? 'true' : 'false'));
    $('[data-climb-next]').textContent = i < STOPS.length - 1 ? 'Étape suivante' : 'Revenir au toit';
    const title = $('#hm-climb-title');
    if (title) title.textContent = 'Illustration de la montée, arrêt ' + (i + 1) + ' sur 5 : ' + st.items.map(it => it.name + ', ' + hFmt(it.h)).join(' ; ') + '. Le ciel passe du bleu au noir, la Terre s’arrondit.';
  }
  let lastStop = -1;
  function setClimb(s) {
    climb.s = s;
    const i = Math.round(s);
    if (i !== lastStop) { lastStop = i; renderCote(i); state.climb = i; }
    drawClimb(s);
  }
  function pinnable() { return !reduced() && !narrow(); }
  function goStop(i) {
    cancelAnimationFrame(climb.anim);
    if (climb.pinned) {
      const r = climbEl.getBoundingClientRect(), range = climbEl.offsetHeight - window.innerHeight;
      window.scrollTo({ top: window.scrollY + r.top + range * (i / (STOPS.length - 1)), behavior: 'smooth' });
    } else if (reduced()) setClimb(i);
    else {
      // phone: a short flight between the two views
      const from = climb.s, t0 = performance.now(), dur = 700;
      lastStop = -1; renderCote(i); lastStop = i; state.climb = i;
      const step = now => { const k = clamp01((now - t0) / dur); climb.s = lerp(from, i, smooth(k)); drawClimb(climb.s); if (k < 1) climb.anim = requestAnimationFrame(step); };
      climb.anim = requestAnimationFrame(step);
    }
  }
  $('[data-climb-next]').addEventListener('click', () => goStop(lastStop < STOPS.length - 1 ? lastStop + 1 : 0));
  function onScroll() {
    if (!climb.pinned) return;
    cancelAnimationFrame(climb.raf);
    climb.raf = requestAnimationFrame(() => {
      const r = climbEl.getBoundingClientRect(), range = climbEl.offsetHeight - window.innerHeight;
      const t = range > 0 ? clamp01(-r.top / range) : 0;
      setClimb(t * (STOPS.length - 1));
    });
  }
  function layoutClimb() {
    climb.pinned = pinnable();
    climbEl.classList.toggle('is-pinned', climb.pinned);
    if (climb.pinned) onScroll(); else setClimb(Math.round(climb.s));
  }
  function refreshStops() { STOPS = stops(); OBJ = objects(); climb.built = false; renderStops(); lastStop = -1; setClimb(climb.s); }
  renderStops(); setClimb(0);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { layoutClimb(); drawClimb(climb.s); });
  if (window.GLMotion && GLMotion.onChange) GLMotion.onChange(layoutClimb);
  if ('ResizeObserver' in window && svg) new ResizeObserver(() => drawClimb(climb.s)).observe(svg);
  layoutClimb();
  // clouds drift slowly while the drawing is on screen (never with reduced motion)
  function driftLoop() {
    cancelAnimationFrame(climb.drift);
    if (!climb.seen || reduced() || doc.hidden) return;
    let last = performance.now();
    const step = now => { climb.t += Math.min(0.1, (now - last) / 1000); last = now; drawClimb(climb.s); climb.drift = requestAnimationFrame(step); };
    climb.drift = requestAnimationFrame(step);
  }
  if ('IntersectionObserver' in window && svg) new IntersectionObserver(es => { climb.seen = es.some(e => e.isIntersecting); driftLoop(); }).observe(svg);
  doc.addEventListener('visibilitychange', driftLoop);
  if (window.GLMotion && GLMotion.onChange) GLMotion.onChange(driftLoop);

  /* ================================================================== phase 2 */
  function phase2() {
    state.phase = 2;
    // phone: the TLE (80 KiB) wait for the touch on the hero or for the Atelier window and the climb to come near
    const tasks = narrow() ? DATA_JS : HERO_JS.concat(DATA_JS);
    return scripts(tasks).then(() => {
      if (!narrow()) mountHero(); else $('[data-hero-touch]').hidden = false;
      renderMini(); renderGaps();
      if (narrow()) {
        const withTles = () => scripts(['vendor/satellite.min.js', 'data/mission_data.js']).then(() => { renderMini(); refreshStops(); });
        near(win, withTles, '600px'); near(climbEl, withTles, '600px');
      }
      let tracksDone = false;
      doc.querySelectorAll('[data-track]').forEach(el => near(el, () => { if (!tracksDone) { tracksDone = true; scripts(TRACK_JS).then(renderTracks); } }, '200px'));
      refreshStops();
      near(win, () => { tryAtelier(); setTimeout(startDemo, 300); }, '-20% 0px');
      state.phase = 3; html.dataset.homeReady = 'true';
    });
  }
  api.ready = new Promise(resolve => {
    const go = () => idle(() => phase2().then(resolve, resolve));
    if (doc.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  });
})();
