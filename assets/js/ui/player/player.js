/* SenSpaceLab — GLPlayer: the mission Player (plan v7 §9.1, §9.2 A8 and A14; contract §8.4).
 * Scene (GLScene, lot A) + replayed telemetry (GLTelemetry) + tracks (GLTracks) + log + play bar, on ONE clock
 * (GLReplayClock): the Sun, the rotation of the Earth and the satellite read the same instant (jury J2 T3).
 *
 *   const p = GLPlayer.mount(el, { density: 'mini'|'full'|'sim', mission: 'gaindesat-1a' | GL_MISSIONS entry,
 *                                  scene?, start?, end?, rate? = 60, still?, link?: { href, label }, others?: [text],
 *                                  scrub?: bool (mini), stations?, telemetry? (custom object with at(), e.g. the Atelier) })
 *   p.play(); p.pause(); p.seek(date); p.rate(x); p.on('time'|'event'|'state', fn) -> off; p.dispose()
 *   also p.now(), p.clock, p.telemetry, p.el, p.scene (the GLScene it drives: states, flyTo, select…)
 * Option view (own scene only): passed to GLScene.create, e.g. { shiftY: -0.1 }.
 * The scene breathes (S4, 4/12/2026, rule 3 of docs/v7/simplification-S.md): on the scene only a short pill (status +
 * name) top left, the "Données" button top right and the play bar at the bottom. The telemetry, the "TLE publiés…"
 * line, the mission dates and the other lines (1B) live in the "Données" panel (aside.gl-player-hud), laid NEXT TO the
 * scene when the frame is wide enough (data-layout="side"), else UNDER it (data-layout="under"), never on the planet.
 * Folded by default when the window is under 760 px high or on a phone (<= 600 px wide); the reader's choice is kept
 * for the session (sessionStorage senspacelab.panels.player). Option data: 'auto'|'open'|'closed' ; p.data(open?) -> bool.
 * An announced mission (nothing to replay) opens its "orbite non publiée" card by default.
 * Tracks and log (full, sim) fold the same way behind the "Pistes" button of the bar: option deck: 'auto'|'open'|'closed',
 * p.deck(open?) -> bool, sessionStorage senspacelab.panels.player.deck.
 *
 * Keyboard (when the Player has the focus): Space play/pause, J backward, K pause, L forward (pressed again: faster),
 * "," / "." previous / next event. Every key has its visible button.
 * 1A plays its real TLE; an announced mission plays nothing ("orbite non publiée" and "Jouer une hypothèse dans
 * l'Atelier"); an imagined project plays its design orbit under its label, values marked H.
 *
 * Scripts needed before this one (classic, file:// friendly):
 *   vendor/satellite.min.js, data/mission_data.js, js/core/sky.js, js/core/replayclock.js,
 *   js/ui/player/telemetry.js, js/ui/player/tracks.js ; for the 3D: vendor/three.min.js + js/ui/scene3d/*.js (lot A).
 * The stylesheet assets/css/player.css is added by this script if the page did not list it.
 */
(function (root) {
  'use strict';
  const DAY = 86400000, MIN = 60000;
  const RATES = [1, 10, 60, 600, 3600, 86400];
  const NB = ' ';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const url = p => (root.GLShell && root.GLShell.url ? root.GLShell.url(p) : p);
  const reducedMotion = () => (root.GLMotion ? root.GLMotion.reduced() : (root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches));
  const isStatic = () => document.documentElement.classList.contains('static');
  const toMs = d => (d instanceof Date ? d.getTime() : typeof d === 'string' ? Date.parse(d) : +d);

  function ensureCss(name) {
    const has = h => { h = (h || '').split('?')[0]; return h === name + '.css' || h.slice(-(name.length + 5)) === '/' + name + '.css'; };
    if ([].some.call(document.querySelectorAll('link[rel="stylesheet"]'), l => has(l.getAttribute('href')))) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url('assets/css/' + name + '.css');
    document.head.appendChild(l);
  }

  /* ---------------------------------------------------------- missions known to the Player */
  const LABELS = { ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé', imagined: 'Projet imaginé', mine: 'Conçue sur cet appareil' };
  const BUILTIN = {
    'gaindesat-1a': {
      id: 'gaindesat-1a', title: 'GaindéSat-1A', status: 'ended', label: 'Mission terminée', player: { source: 'tle' },
      span: '16/08/2024 → 21/01/2026',   // launch (Gunter’s Space Page) → last published TLE, re-entry the same day
      // public landmarks only (plan §6.3): launch (Gunter's Space Page), first and last published TLE (data/mission_data.js)
      events: [{ t: Date.UTC(2024, 7, 16), label: 'Lancement (Falcon 9, Transporter-11)', src: 'Gunter’s Space Page' }],
      atelier: 'gaindesat-1a',
    },
    'gaindesat-1b': { id: 'gaindesat-1b', title: 'GaindéSat-1B', status: 'announced', label: 'Annoncé', player: { source: 'none' }, atelier: 'gaindesat-1b' },
  };
  function resolveMission(m) {
    if (m && typeof m === 'object') return m;
    const id = m || 'gaindesat-1a';
    const list = root.GL_MISSIONS && root.GL_MISSIONS.missions;
    const found = list && list.find(x => x.id === id);
    if (found) return Object.assign({}, BUILTIN[id] || {}, found, { events: found.events || (BUILTIN[id] || {}).events });
    return BUILTIN[id] || { id, title: id, status: 'announced', label: 'Annoncé', player: { source: 'none' } };
  }
  function sourceOf(mission) {
    const p = mission.player || {};
    if (p.source) return p.source;
    if (mission.status === 'announced') return 'none';
    if (mission.status === 'imagined' || mission.status === 'mine') return 'design';
    return mission.id === 'gaindesat-1a' ? 'tle' : 'none';
  }
  function tleProviders(tles) {
    const set = new Set();
    tles.forEach(x => { const s = (x.src || '').toLowerCase(); if (s.includes('space-track')) set.add('Space-Track'); else if (s.includes('celestrak')) set.add('CelesTrak'); });
    return [...set].join(', ');
  }

  /* ---------------------------------------------------------- registry of commands (palette, panel "?") */
  let active = null, commandsDone = false, uid = 0;
  const DATA_KEY = 'senspacelab.panels.player';
  function registerCommands() {
    if (commandsDone || !root.GLCommands) return; commandsDone = true;
    const C = root.GLCommands, when = () => !!active;
    const list = [
      ['player.toggle', 'Lecteur : jouer ou mettre en pause', 'Espace', p => p.toggle()],
      ['player.back', 'Lecteur : reculer', 'J', p => p.jkl('j')],
      ['player.pause', 'Lecteur : pause', 'K', p => p.pause()],
      ['player.forward', 'Lecteur : avancer (plus vite à chaque appui)', 'L', p => p.jkl('l')],
      ['player.prev', 'Lecteur : événement précédent', ',', p => p.step(-1)],
      ['player.next', 'Lecteur : événement suivant', '.', p => p.step(1)],
      ['player.today2025', 'Lecteur : ce jour-là, en 2025', null, p => p.today()],
    ];
    for (const [id, title, hint, fn] of list) {
      try { C.register({ id, title, group: 'Actions', keywords: 'lecteur rejeu temps', hint: hint ? hint + ' (Lecteur)' : undefined, when, run: () => active && fn(active) }); } catch (e) { /* already registered */ }
    }
  }

  /* ---------------------------------------------------------- 2D view when the 3D scene engine is absent */
  function flatView(stage, tel, RC) {
    const cv = document.createElement('canvas');
    cv.className = 'gl-player-flat'; cv.setAttribute('aria-hidden', 'true');
    stage.appendChild(cv);
    const D2R = Math.PI / 180, lat0 = 14 * D2R, lon0 = -14 * D2R;
    const css = (n, d) => (getComputedStyle(stage).getPropertyValue(n) || '').trim() || d;
    const col = { real: css('--n-real', '#6FD3E8'), line: css('--night-line', '#2A3446'), text2: css('--n-text-2', '#A7ADB8'), mine: css('--n-mine', '#F4917A') };
    let shade = null, shadeKey = '';
    function project(lat, lon) {
      const la = lat * D2R, lo = lon * D2R;
      const cosc = Math.sin(lat0) * Math.sin(la) + Math.cos(lat0) * Math.cos(la) * Math.cos(lo - lon0);
      return { x: Math.cos(la) * Math.sin(lo - lon0), y: Math.cos(lat0) * Math.sin(la) - Math.sin(lat0) * Math.cos(la) * Math.cos(lo - lon0), front: cosc > 0 };
    }
    function draw(t) {
      const r = stage.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; shadeKey = ''; }
      const g = cv.getContext('2d'), R = Math.min(w, h) * 0.4, cx = w * 0.56, cy = h * 0.46;
      const sun = RC.sunAt(t), key = Math.round(sun.lon * 2) + '|' + Math.round(sun.lat * 2) + '|' + w + 'x' + h;
      if (key !== shadeKey) {                         // lit hemisphere computed per pixel from the clock's Sun (rendering only)
        const S = Math.max(1, Math.round(2 * dpr)), size = Math.ceil(2 * R / S);
        const off = document.createElement('canvas'); off.width = size; off.height = size;
        const og = off.getContext('2d'), img = og.createImageData(size, size), d = img.data, s = sun.dir;
        for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
          const x = (i + 0.5) / size * 2 - 1, y = 1 - (j + 0.5) / size * 2, rho = Math.hypot(x, y);
          if (rho > 1) continue;
          const c = Math.asin(rho), sc = Math.sin(c), cc = Math.cos(c);
          const la = rho ? Math.asin(cc * Math.sin(lat0) + y * sc * Math.cos(lat0) / rho) : lat0;
          const lo = lon0 + Math.atan2(x * sc, rho * Math.cos(lat0) * cc - y * Math.sin(lat0) * sc);
          const ux = Math.cos(la) * Math.cos(lo), uy = Math.cos(la) * Math.sin(lo), uz = Math.sin(la);
          const k = Math.max(-1, Math.min(1, (ux * s.x + uy * s.y + uz * s.z) * 4));
          const m = (k + 1) / 2, limb = 0.82 + 0.18 * cc, p = (j * size + i) * 4;
          d[p] = (14 + 22 * m) * limb; d[p + 1] = (19 + 40 * m) * limb; d[p + 2] = (30 + 62 * m) * limb; d[p + 3] = 255;
        }
        og.putImageData(img, 0, 0); shade = off; shadeKey = key;
      }
      g.clearRect(0, 0, w, h);
      g.drawImage(shade, cx - R, cy - R, 2 * R, 2 * R);
      g.strokeStyle = col.line; g.lineWidth = dpr;
      for (let lat = -60; lat <= 60; lat += 30) line(g, Array.from({ length: 73 }, (_, i) => [lat, -180 + i * 5]));
      for (let lon = -180; lon < 180; lon += 30) line(g, Array.from({ length: 37 }, (_, i) => [-90 + i * 5, lon]));
      function line(gg, pts) {
        gg.beginPath(); let on = false;
        for (const [la, lo] of pts) { const p = project(la, lo); if (!p.front) { on = false; continue; } const X = cx + p.x * R, Y = cy - p.y * R; if (on) gg.lineTo(X, Y); else gg.moveTo(X, Y); on = true; }
        gg.stroke();
      }
      const dk = project(14.69, -17.45);                // Dakar
      g.fillStyle = col.text2; g.beginPath(); g.arc(cx + dk.x * R, cy - dk.y * R, 2.5 * dpr, 0, 7); g.fill();
      if (tel && tel.source !== 'none') {               // trail: the last 95 minutes, then the satellite
        g.strokeStyle = col.real; g.lineWidth = 1.5 * dpr; g.beginPath(); let on = false, last = null;
        for (let k = 48; k >= 0; k--) {
          const s = tel.at(t - k * 2 * MIN); if (!s.available) { on = false; continue; }
          const f = 1 + s.altKm / 6371, p = project(s.lat, s.lon);
          if (!p.front) { on = false; continue; }
          const X = cx + p.x * R * f, Y = cy - p.y * R * f;
          if (on) g.lineTo(X, Y); else g.moveTo(X, Y); on = true; last = { X, Y };
        }
        g.stroke();
        const s = tel.at(t);
        if (s.available && last) { g.fillStyle = '#ECEAE4'; g.beginPath(); g.arc(last.X, last.Y, 3.2 * dpr, 0, 7); g.fill(); }
      }
    }
    return { draw, dispose() { cv.remove(); } };
  }

  /* ---------------------------------------------------------- mount */
  function mount(host, options) {
    ensureCss('player'); if (root.GLScene) ensureCss('scene'); registerCommands();
    const o = Object.assign({ density: 'mini', rate: 60, others: [] }, options || {});
    const RC = root.GLReplayClock, TEL = root.GLTelemetry, F = TEL.format;
    const mission = resolveMission(o.mission);
    const density = ['mini', 'full', 'sim'].indexOf(o.density) >= 0 ? o.density : 'mini';
    const src = o.telemetry ? 'custom' : sourceOf(mission);
    const stations = o.stations || TEL.DEFAULT_STATIONS;
    const subs = {};
    const emit = (type, v) => (subs[type] || []).slice().forEach(fn => { try { fn(v); } catch (e) { setTimeout(() => { throw e; }); } });

    const realTel = o.telemetry || TEL.create(src === 'tle'
      ? { source: 'tle', tles: (mission.player && mission.player.tles) || root.GL_TLES, stations }
      : src === 'design' ? { source: 'design', design: mission.design || (mission.player && mission.player.design), stations, start: o.start, end: o.end }
        : { source: 'none' });
    let tel = realTel, mode = 'real';
    const span = { start: o.end != null && o.start != null ? toMs(o.start) : realTel.span.start, end: o.end != null ? toMs(o.end) : realTel.span.end };
    const playable = realTel.source !== 'none' && isFinite(span.start) && isFinite(span.end);
    if (!playable) { span.start = Date.UTC(2025, 0, 1); span.end = Date.UTC(2026, 0, 1); }

    // the single clock; default instant: "ce jour-là, en 2025" when it falls in the mission, else the start
    let initial = o.start != null && o.end == null ? toMs(o.start) : null, shiftNote = null;
    if (initial == null) {
      const d = RC.todayIn2025();
      if (+d >= span.start && +d <= span.end) { initial = +d; shiftNote = d.note; } else initial = span.start;
    }
    const clock = RC.create({ start: span.start, end: span.end, at: initial, rate: o.rate });

    /* ---- DOM */
    const el = document.createElement('div');
    el.className = 'gl-player';
    el.dataset.density = density;
    el.dataset.surface = 'night';
    el.dataset.source = realTel.source;
    el.tabIndex = 0;
    el.setAttribute('role', 'region');
    el.setAttribute('aria-roledescription', 'lecteur de mission');
    el.setAttribute('aria-label', 'Lecteur de mission : ' + mission.title + (playable ? ' (rejeu)' : ''));
    if (playable) el.setAttribute('aria-keyshortcuts', 'Space J K L , .');
    const label = mission.label || LABELS[mission.status] || '';
    const tleInfo = realTel.source === 'tle'
      ? `TLE publiés (${esc(tleProviders(realTel.tles))}) · ${realTel.tles.length}${NB}TLE du ${F.short(realTel.span.start)} au ${F.short(realTel.span.end)}`
      : realTel.source === 'design' ? 'Orbite simulée à partir des hypothèses du projet (marquées H)' : '';
    const hudId = 'gl-player-data-' + (++uid);
    const hasBar = playable;
    el.classList.toggle('has-bar', hasBar);
    el.innerHTML =
      `<div class="gl-player-main" data-main>` +
        `<div class="gl-player-stage" data-stage>` +
          `<p class="gl-player-id" title="${esc(mission.title)} · ${esc(label)}"><span class="status" data-status="${esc(mission.status)}">${esc(label)}</span><b>${esc(mission.short || mission.title)}</b></p>` +
          `<button type="button" class="gl-player-data-btn" data-act="data" aria-expanded="false" aria-controls="${hudId}" data-tip="Télémétrie, sources et dates">` +
            `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 3v10" stroke="currentColor" stroke-width="1.5"/></svg>` +
            `<span>Données</span></button>` +
        `</div>` +
        `<aside class="gl-player-hud" id="${hudId}" data-hud aria-label="Données de ${esc(mission.title)}" hidden>` +
          ((mission.span || tleInfo) ? `<div class="gl-player-info">` +
            (mission.span ? `<p class="gl-player-span"><span>Mission</span> ${esc(mission.span)}</p>` : '') +
            (tleInfo ? `<p class="gl-player-src">${tleInfo}</p>` : '') + `</div>` : '') +
        `</aside>` +
      `</div>` +
      (density !== 'mini' && playable ? `<div class="gl-player-deck" id="${hudId}-deck" data-deck hidden><div class="gl-player-tracks" data-tracks></div><section class="gl-player-log" aria-label="Journal du rejeu"><h3 class="gl-player-log-title">Journal</h3><ol class="gl-player-log-list" data-log></ol></section></div>` : '') +
      (hasBar ? `<div class="gl-player-bar" data-bar></div>` : '');
    host.appendChild(el);
    const $ = s => el.querySelector(s);
    const deck = $('[data-deck]'), stage = $('[data-stage]'), hud = $('[data-hud]'), main = $('[data-main]'), dataBtn = $('.gl-player-data-btn'), info = $('.gl-player-info');
    // the scene's labels keep clear of the pill and the button laid on it
    [$('.gl-player-id'), dataBtn].forEach(n => { if (n) n.setAttribute('data-scene-avoid', ''); });

    /* ---- scene (contract §8.1), or the 2D view if the 3D engine is not on the page */
    let scene = o.scene || null, ownScene = false, flat = null;
    const sceneCall = (fn, ...a) => { if (!scene || typeof scene[fn] !== 'function') return; try { return scene[fn](...a); } catch (e) { if (root.console) console.warn('GLPlayer: scene.' + fn, e); } };
    const sceneHost = document.createElement('div');
    sceneHost.className = 'gl-player-scene';
    // positioned here, not only by player.css: GLScene reads the computed position when it is created, and a frame
    // created before the stylesheet arrives must not end up 0 px high
    sceneHost.style.cssText = 'position:absolute;left:0;right:0;top:0;bottom:0';
    stage.insertBefore(sceneHost, stage.firstChild);
    if (!scene && root.GLScene && typeof root.GLScene.create === 'function') {
      try {
        scene = root.GLScene.create(sceneHost, { quality: 'auto', still: o.still === false ? undefined : (o.still || (mission.id === 'gaindesat-1a' ? 'img/scenes/gaindesat-1a.webp' : undefined)), label: 'La Terre et ' + mission.title, view: o.view });
        ownScene = true;
      } catch (e) { scene = null; }
    }
    if (scene) {
      sceneCall('setEarth', { night: true, clouds: true, terminator: true, senegal: true, dakar: false, textures: 'day1k' });   // Dakar is a station here
      const named = { label: mission.short || mission.title, title: mission.title };   // never the raw id on screen
      if (realTel.source === 'tle') sceneCall('setOrbit', mission.id, { kind: 'tle', tles: realTel.tles }, Object.assign({ status: mission.status === 'real' ? 'real' : 'ended', track: true }, named));
      else if (realTel.source === 'design' && realTel.orbit) sceneCall('setOrbit', mission.id, { kind: 'circular', hKm: realTel.orbit.hKm, incDeg: realTel.orbit.inc, raanDeg: realTel.orbit.raan * 180 / Math.PI, nSat: 1 }, Object.assign({ status: mission.status === 'mine' ? 'mine' : 'imagined', track: true }, named));
      // an announced mission: no orbit is drawn (contract §8.1)
      sceneCall('setStations', stations.map(s => ({ id: s.id, lat: s.lat, lon: s.lon, label: s.label, kind: 'yagi', minElDeg: s.minElDeg })));
      sceneCall('state', 'repos');
    } else {
      flat = flatView(sceneHost, playable ? realTel : null, RC);
      el.classList.add('is-flat');
    }

    /* ---- telemetry panel, or the "orbite non publiée" card */
    let panel = null;
    if (playable) {
      panel = TEL.panel(hud, { title: mission.title, others: o.others, station: density === 'mini' ? null : stations[0], compact: density === 'mini', afterText: mission.id === 'gaindesat-1a' ? 'Après la rentrée dans l’atmosphère (21 janvier 2026) : plus de position.' : undefined });
    } else {
      const card = document.createElement('section');
      card.className = 'gl-telem gl-telem-none';
      card.setAttribute('aria-label', mission.title + ' : orbite non publiée');
      card.innerHTML = `<p class="gl-telem-head"><span class="gl-telem-tag is-announced">${esc(label)}</span><b>${esc(mission.title)}</b></p>` +
        `<p class="gl-telem-empty">Orbite non publiée : aucune position n’est dessinée ni rejouée.</p>` +
        `<p class="gl-telem-meta">rien n’est inventé · ce n’est pas du direct</p>` +
        `<div class="gl-telem-foot"><a class="btn btn-sm gl-player-hypo" href="${esc(url('atelier.html?t=' + encodeURIComponent(mission.atelier || mission.id)))}">Jouer une hypothèse dans l’Atelier</a></div>`;
      hud.insertBefore(card, info);
    }
    if (panel) hud.insertBefore(panel.el, info);

    /* ---- controls */
    const ICON = {
      play: '<svg width="16" height="16" aria-hidden="true"><use href="#i-play"/></svg>',
      pause: '<svg width="16" height="16" aria-hidden="true"><use href="#i-pause"/></svg>',
      back: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4 3 8l5 4V4Zm6 0L9 8l5 4V4Z" fill="currentColor"/></svg>',
      fwd: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4l5 4-5 4V4ZM2 4l5 4-5 4V4Z" fill="currentColor"/></svg>',
      prev: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 4 6 8l4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 4v8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
      next: '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M11.5 4v8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    };
    const btn = (act, icon, labelText, keys) => `<button type="button" class="gl-player-btn" data-act="${act}" aria-label="${labelText}" data-tip="${labelText}"${keys ? ` data-keys="${keys}"` : ''}>${icon}</button>`;
    const bar = $('[data-bar]');
    let playBtns = [];
    if (playable) {
      if (bar) {
        bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Barre de lecture');
        bar.innerHTML = (density === 'mini' ? btn('toggle', ICON.play, 'Jouer', 'space') :
          btn('back', ICON.back, 'Reculer', 'j') + btn('toggle', ICON.play, 'Jouer', 'space') + btn('forward', ICON.fwd, 'Avancer', 'l') +
          '<span class="gl-player-sep" aria-hidden="true"></span>' + btn('prev', ICON.prev, 'Événement précédent', ',') + btn('next', ICON.next, 'Événement suivant', '.') +
          '<span class="gl-player-sep" aria-hidden="true"></span>') +
          `<output class="gl-player-time" data-time></output>` +
          (density !== 'mini' || o.scrub ? `<input class="gl-player-scrub" type="range" min="0" max="10000" step="1" value="0" aria-label="Position dans la mission" data-scrub>` : '<span class="gl-player-fill" aria-hidden="true"></span>') +
          (density === 'mini' ? '' : `<button type="button" class="gl-player-rate" data-act="rate" aria-label="Vitesse du rejeu" data-tip="Vitesse du rejeu"><span data-rate></span></button>`) +
          (deck ? `<button type="button" class="gl-player-chip gl-player-deck-btn" data-act="deck" aria-expanded="false" aria-controls="${hudId}-deck" data-tip="Jour et nuit, contacts, altitude, événements et journal">Pistes</button>` : '') +
          (density === 'mini' ? '' : `<button type="button" class="gl-player-chip" data-act="today" data-tip="Même jour et même heure UTC qu’aujourd’hui, en 2025">Ce jour-là, en 2025</button>`) +
          (density === 'sim' && realTel.source === 'tle' ? `<div class="gl-player-seg" role="group" aria-label="Orbite rejouée"><button type="button" data-act="mode-real" aria-pressed="true">Réel</button><button type="button" data-act="mode-sim" aria-pressed="false">Simulé</button></div>` : '') +
          (o.link ? `<a class="gl-player-link" href="${esc(o.link.href)}">${esc(o.link.label)}<svg width="14" height="14" aria-hidden="true"><use href="#i-arrow"/></svg></a>` : '');
      }
      // the link and the play button are in the bar ; the mini panel keeps "ce jour-là, en 2025"
      if (panel && density === 'mini') panel.foot.innerHTML = `<button type="button" class="gl-player-chip" data-act="today" data-tip="Même jour et même heure UTC qu’aujourd’hui, en 2025">Ce jour-là, en 2025</button>`;
      playBtns = [].slice.call(el.querySelectorAll('[data-act="toggle"]'));
    }
    const scrub = $('[data-scrub]'), timeOut = $('[data-time]'), rateOut = $('[data-rate]'), rate2 = $('[data-rate2]');

    /* ---- tracks and log */
    let tracks = null;
    const tracksHost = $('[data-tracks]');
    if (tracksHost) {
      const evs = (mission.events || []).map(e => ({ t: toMs(e.t != null ? e.t : e.date), label: e.label || e.text, src: e.src }));
      if (realTel.source === 'tle') {
        evs.push({ t: realTel.span.start, label: 'Premier TLE publié', src: 'data/mission_data.js' });
        evs.push({ t: realTel.span.end, label: 'Dernier TLE publié, rentrée le 21 janvier 2026', src: 'data/mission_data.js' });
      }
      tracks = root.GLTracks.create(tracksHost, { telemetry: realTel, span: { start: Math.min(span.start, ...evs.map(e => e.t)), end: span.end }, events: evs, station: stations[0] });
      tracks.events = evs;
      tracks.on('seek', t => seek(t, true));
    }
    const logList = $('[data-log]');
    function log(t, text, kind) {
      const e = { t, text, kind };
      emit('event', e);
      if (!logList) return;
      const li = document.createElement('li');
      li.className = 'gl-player-log-item'; li.dataset.kind = kind || '';
      li.innerHTML = `<time datetime="${new Date(t).toISOString()}">${F.short(t)} ${F.time(t).replace(NB + 'UTC', '')}</time><span>${esc(text)}</span>`;
      logList.insertBefore(li, logList.firstChild);
      while (logList.children.length > 60) logList.lastChild.remove();
    }
    const phrase = kind => {
      if (kind === 'sun-in') return 'Entre dans l’ombre de la Terre';
      if (kind === 'sun-out') return 'Sort de l’ombre de la Terre';
      const m = /^(aos|los):(.+)$/.exec(kind || '');
      if (m) { const s = stations.find(x => x.id === m[2]); const n = s ? s.label : m[2]; return m[1] === 'aos' ? n + ' en vue (élévation ≥ ' + (s ? s.minElDeg : 10) + '°)' : n + ' hors de vue'; }
      return 'Changement d’état';
    };

    /* ---- the loop */
    let raf = 0, lastUi = 0, lastState = null, visible = true, disposed = false;
    function render(force) {
      const t = clock.tick();
      sceneCall('setTime', t);
      const nowMs = performance.now();
      if (!force && nowMs - lastUi < 250) return;
      lastUi = nowMs;
      const s = tel.at(t);
      if (panel) panel.update(s);
      if (flat) flat.draw(t);
      if (tracks) tracks.update(t);
      if (scrub && document.activeElement !== scrub) scrub.value = String(Math.round((t - span.start) / (span.end - span.start) * 10000));
      if (scrub) scrub.setAttribute('aria-valuetext', F.date(t));
      if (timeOut) timeOut.textContent = F.date(t);
      // log what happened since the last refresh (exact to the second), when the jump is a few hours at most
      if (lastState && !force && Math.abs(t - lastState.date) < 3 * 3600000 && tel.nextChange) {
        const dir = t >= lastState.date ? 1 : -1;
        let from = lastState.date, guard = 0;
        while (guard++ < 12) {
          const c = tel.nextChange(from, dir, Math.abs(t - from) / 3600000 + 0.01);
          if (!c || (dir > 0 ? c.t > t : c.t < t)) break;
          log(c.t, phrase(c.kind), c.kind); from = c.t;
        }
      }
      if (lastState && s.available && lastState.tleIndex != null && s.tleIndex != null && s.tleIndex !== lastState.tleIndex)
        log(t, 'TLE suivant : époque du ' + F.short(s.tleEpoch) + ' ' + F.time(s.tleEpoch), 'tle');
      lastState = s;
      emit('time', t);
    }
    function loop() {
      raf = 0;
      if (disposed) return;
      render(false);
      if (clock.playing && visible) raf = requestAnimationFrame(loop);
      else { render(true); syncButtons(); }
    }
    function kick() { if (!raf && !disposed) raf = requestAnimationFrame(loop); }
    function syncButtons() {
      const on = clock.playing;
      playBtns.forEach(b => { b.innerHTML = on ? ICON.pause : ICON.play; b.setAttribute('aria-label', on ? 'Pause' : 'Jouer'); b.dataset.tip = on ? 'Pause' : 'Jouer'; b.setAttribute('aria-pressed', String(on)); });
      const r = F.rate(clock.rate);
      if (rateOut) rateOut.textContent = r;
      if (rate2) rate2.textContent = (on ? 'lecture ' : 'en pause · ') + r;
      el.dataset.playing = String(on);
    }

    /* ---- API */
    function play(r) { if (!playable) return; clock.play(r); syncButtons(); emit('state', { playing: true, rate: clock.rate }); kick(); }
    function pause() { if (!playable) return; clock.pause(); syncButtons(); emit('state', { playing: false, rate: clock.rate }); render(true); }
    function toggle() { if (clock.playing) pause(); else play(); }
    function seek(d, logIt) {
      const t = clock.set(d); lastState = null;
      if (logIt) log(t, 'Saut au ' + F.date(t), 'seek');
      render(true); return t;
    }
    function rate(x) { clock.setRate(x); syncButtons(); emit('state', { playing: clock.playing, rate: clock.rate }); return clock.rate; }
    function jkl(k) {
      if (k === 'k') return pause();
      const dir = k === 'j' ? -1 : 1, cur = clock.rate, mag = Math.abs(cur);
      let next = o.rate;
      if (clock.playing && Math.sign(cur) === dir) { const i = RATES.indexOf(mag); next = RATES[Math.min(RATES.length - 1, (i < 0 ? RATES.findIndex(x => x > mag) : i + 1))] || mag; }
      play(dir * next);
    }
    function step(dir) {
      if (!playable) return;
      const t = clock.now();
      const cands = [];
      const c = tel.nextChange && tel.nextChange(t, dir);
      if (c) cands.push({ t: c.t, text: phrase(c.kind), kind: c.kind });
      (tracks ? tracks.events : []).forEach(e => { if (dir > 0 ? e.t > t + 1000 : e.t < t - 1000) cands.push({ t: e.t, text: e.label, kind: 'mission' }); });
      if (!cands.length) return;
      cands.sort((a, b) => dir * (a.t - b.t));
      const e = cands[0];
      seek(Math.min(span.end, Math.max(span.start, e.t)));
      log(e.t, e.text, e.kind);
    }
    function today() {
      const d = RC.todayIn2025();
      if (+d < span.start || +d > span.end) return;
      seek(d); if (panel) panel.setShift(d.note);
      log(+d, 'Ce jour-là, en 2025' + (d.note ? ' : ' + d.note : ''), 'seek');
    }
    function setMode(m) {
      if (density !== 'sim' || realTel.source !== 'tle' || m === mode) return;
      mode = m;
      el.querySelectorAll('[data-act^="mode-"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.act === 'mode-' + m)));
      if (m === 'real') { tel = realTel; sceneCall('removeOrbit', mission.id + '-simule'); log(clock.now(), 'Réel : SGP4 sur les TLE publiés', 'mode'); }
      else {
        const t = clock.now(), orbit = osculating(t);
        tel = TEL.create({ source: 'design', design: { orbit }, stations });
        sceneCall('setOrbit', mission.id + '-simule', { kind: 'circular', hKm: orbit.hKm, incDeg: orbit.incDeg, raanDeg: orbit.raanDeg, nSat: 1 }, { status: 'mine', track: true, label: 'Simulé', title: mission.title + ' simulé (orbite circulaire, hypothèse)' });
        log(t, 'Simulé : orbite circulaire avec J2, calée sur le TLE du ' + F.short(realTel.at(t).tleEpoch) + ' (hypothèse)', 'mode');
      }
      el.dataset.mode = m; lastState = null; render(true);
    }
    // circular orbit matching the real position and orbital plane at t (from SGP4: r x v)
    function osculating(t) {
      const sat = root.satellite, pick = RC.tleAt(realTel.tles, t);
      const rec = sat.twoline2satrec(pick.tle.l1, pick.tle.l2), pv = sat.propagate(rec, new Date(t)), r = pv.position, v = pv.velocity;
      const h = { x: r.y * v.z - r.z * v.y, y: r.z * v.x - r.x * v.z, z: r.x * v.y - r.y * v.x }, hn = Math.hypot(h.x, h.y, h.z);
      const inc = Math.acos(h.z / hn), W = Math.atan2(h.x, -h.y);
      const u = Math.atan2(r.z / Math.sin(inc), r.x * Math.cos(W) + r.y * Math.sin(W));
      // the design orbit counts its node from the mean sidereal angle of GLTelemetry; satellite.js uses the same IAU 1982 angle
      return { hKm: realTel.at(t).altKm, incDeg: inc * 180 / Math.PI, raanDeg: W * 180 / Math.PI, argLatDeg: u * 180 / Math.PI, epoch: t, sso: false };
    }

    /* ---- events */
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b || !el.contains(b)) return;
      active = api;
      const a = b.dataset.act;
      if (a === 'toggle') toggle();
      else if (a === 'back') jkl('j');
      else if (a === 'forward') jkl('l');
      else if (a === 'prev') step(-1);
      else if (a === 'next') step(1);
      else if (a === 'today') today();
      else if (a === 'rate') { const i = RATES.indexOf(Math.abs(clock.rate)); rate(Math.sign(clock.rate || 1) * RATES[(i + 1) % RATES.length]); }
      else if (a === 'mode-real') setMode('real');
      else if (a === 'mode-sim') setMode('sim');
      else if (a === 'data') { setData(hud.hidden, true); b.focus({ preventScroll: true }); }
      else if (a === 'deck') { setDeck(deck.hidden, true); b.focus({ preventScroll: true }); }
    });
    if (scrub) scrub.addEventListener('input', () => seek(span.start + (+scrub.value / 10000) * (span.end - span.start)));
    if (scrub) scrub.addEventListener('change', () => log(clock.now(), 'Saut au ' + F.date(clock.now()), 'seek'));
    // a mouse or touch press on the panel buttons must not scroll the page: html has scroll-padding-top (base.css) and the
    // native focus would pull a button near the top bar down by a few pixels (S2, phone, 4/12/2026) ; focus is given back
    // without scrolling in the click handler
    el.addEventListener('mousedown', e => { if (e.target.closest('[data-act="data"], [data-act="deck"]')) e.preventDefault(); });
    el.addEventListener('focusin', () => { active = api; });
    el.addEventListener('pointerdown', () => { active = api; });
    el.addEventListener('keydown', e => {
      if (!playable || e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = root.GLKeys ? root.GLKeys.isTyping(e.target) : /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      if (typing) return;
      const k = (e.key || '').toLowerCase();
      if (k === ' ' || k === 'spacebar') { if (e.target.closest('button, a')) return; e.preventDefault(); toggle(); }
      else if (k === 'j' || k === 'k' || k === 'l') { e.preventDefault(); jkl(k); }
      else if (k === ',') { e.preventDefault(); step(-1); }
      else if (k === '.') { e.preventDefault(); step(1); }
      else return;
      e.stopPropagation();
    });

    /* ---- the "Données" panel: next to the scene when the frame is wide enough, else under it ; folded on short screens */
    function readPref() { try { return root.sessionStorage.getItem(DATA_KEY); } catch (e) { return null; } }
    function openByDefault() {
      if (o.data === 'open') return true;
      if (o.data === 'closed') return false;
      if (!playable) return true;                       // "orbite non publiée": the card is the content
      const pref = readPref();
      if (pref === 'open' || pref === 'closed') return pref === 'open';
      return !(root.innerHeight < 760 || root.innerWidth <= 600);
    }
    function setData(open, remember) {
      open = !!open;
      hud.hidden = !open;
      dataBtn.setAttribute('aria-expanded', String(open));
      el.classList.toggle('is-data', open);
      if (remember && playable) { try { root.sessionStorage.setItem(DATA_KEY, open ? 'open' : 'closed'); } catch (e) { /* private mode */ } }
      layout();
      if (open && !disposed) render(true);
      emit('data', open);
      return open;
    }
    const DECK_KEY = DATA_KEY + '.deck';
    function setDeck(open, remember) {
      if (!deck) return false;
      open = !!open;
      deck.hidden = !open;
      const b = el.querySelector('[data-act="deck"]');
      if (b) b.setAttribute('aria-expanded', String(open));
      el.classList.toggle('is-deck', open);
      if (remember) { try { root.sessionStorage.setItem(DECK_KEY, open ? 'open' : 'closed'); } catch (e) { /* private mode */ } }
      layout();
      if (open && !disposed) render(true);
      return open;
    }
    // tracks and log: folded on short screens (under 760 px high) and on phones, like the "Données" panel (S2, 4/12/2026)
    function deckByDefault() {
      if (o.deck === 'open') return true;
      if (o.deck === 'closed') return false;
      let pref = null; try { pref = root.sessionStorage.getItem(DECK_KEY); } catch (e) { /* private mode */ }
      if (pref === 'open' || pref === 'closed') return pref === 'open';
      return !(root.innerHeight < 760 || root.innerWidth <= 600);
    }
    function layout() {
      if (disposed) return;
      const w = el.getBoundingClientRect().width, h = main.getBoundingClientRect().height;
      const v = w >= 640 && (w - 300) >= h * 0.75 ? 'side' : 'under';
      if (el.dataset.layout !== v) el.dataset.layout = v;
    }
    const layoutRo = 'ResizeObserver' in root ? new ResizeObserver(layout) : null;
    if (layoutRo) layoutRo.observe(el);

    const stopVis = root.GLMotion && root.GLMotion.whenVisible
      ? root.GLMotion.whenVisible(el, () => { visible = true; sceneCall('resume'); if (clock.playing) kick(); }, () => { visible = false; sceneCall('pause'); })
      : null;

    const api = { el, clock, mission, get telemetry() { return tel; }, get scene() { return scene; }, play, pause, toggle, seek: d => seek(d, false), data: open => (open == null ? !hud.hidden : setData(open, false)), deck: open => (!deck ? false : open == null ? !deck.hidden : setDeck(open, false)), rate, jkl, step, today, setMode, now: () => clock.now(), on(type, fn) { (subs[type] = subs[type] || []).push(fn); return () => { subs[type] = (subs[type] || []).filter(f => f !== fn); }; },
      dispose() {
        disposed = true; if (raf) cancelAnimationFrame(raf); if (layoutRo) layoutRo.disconnect();
        if (typeof stopVis === 'function') stopVis();
        if (scene && ownScene) sceneCall('dispose');
        else if (scene) sceneCall('removeOrbit', mission.id);
        if (flat) flat.dispose();
        if (tracks) tracks.dispose();
        if (active === api) active = null;
        el.remove();
      } };
    if (!active) active = api;

    setData(openByDefault(), false);
    setDeck(deckByDefault(), false);
    syncButtons();
    if (panel && shiftNote) panel.setShift(shiftNote);
    render(true);
    if (playable && !reducedMotion() && !isStatic() && o.autoplay !== false) play();
    return api;
  }

  root.GLPlayer = { mount, resolveMission, RATES, BUILTIN };
})(typeof self !== 'undefined' ? self : this);
