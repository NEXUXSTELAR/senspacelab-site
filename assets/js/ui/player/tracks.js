/* SenSpaceLab — GLTracks: the four tracks of the mission Player (plan v7 §5.1: jour/nuit, contacts, altitude, événements).
 * Two time scales, each written on its track: "Jour / nuit" and "Contact" show a window of a few hours around the
 * play head (linear physical time); "Altitude" and "Événements" show the whole mission. Every value comes from
 * GLTelemetry (SGP4 on the published TLE, or the design orbit marked H). Nothing is invented: an empty track says so.
 *
 *   GLTracks.create(host, { telemetry, span: { start, end }, events: [{ t, label, src? }], windowH = 6, station })
 *     -> { el, update(t), on('seek', fn) -> off, dispose() }
 */
(function (root) {
  'use strict';
  const H = 3600000, DAY = 86400000;
  const css = (el, name, dflt) => (getComputedStyle(el).getPropertyValue(name) || '').trim() || dflt;
  const F = () => root.GLTelemetry.format;

  function create(host, opts) {
    const o = Object.assign({ windowH: 6, events: [] }, opts || {});
    const tel = o.telemetry, span = o.span || tel.span, st = o.station || (tel.stations && tel.stations[0]);
    const el = document.createElement('div');
    el.className = 'gl-tracks';
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Pistes du rejeu');
    const win = o.windowH * H;
    const lanes = [
      { id: 'light', label: 'Jour / nuit', scale: o.windowH + ' h' },
      { id: 'contact', label: st ? 'Contact ' + st.label : 'Contact', scale: o.windowH + ' h', hidden: !st },
      { id: 'alt', label: 'Altitude', scale: 'mission' },
      { id: 'events', label: 'Événements', scale: 'mission' },
    ];
    el.innerHTML = lanes.map(l =>
      `<div class="gl-track" data-track="${l.id}"${l.hidden ? ' hidden' : ''}>` +
      `<span class="gl-track-label">${l.label}<small>${l.scale}</small></span>` +
      `<div class="gl-track-plot"><canvas aria-hidden="true"></canvas>${l.id === 'events' ? '<div class="gl-track-marks"></div>' : ''}</div>` +
      `<span class="gl-track-value" data-track-value="${l.id}"></span></div>`).join('');
    host.appendChild(el);
    const q = s => el.querySelector(s);
    const subs = [];
    const emit = t => subs.forEach(fn => fn(t));
    const canvases = {}; lanes.forEach(l => { canvases[l.id] = q(`[data-track="${l.id}"] canvas`); });
    const values = {}; lanes.forEach(l => { values[l.id] = q(`[data-track-value="${l.id}"]`); });

    const C = {
      text2: css(el, '--n-text-2', '#A7ADB8'), line: css(el, '--night-line', '#2A3446'), real: css(el, '--n-real', '#6FD3E8'),
      mine: css(el, '--n-mine', '#F4917A'), text: css(el, '--n-text', '#ECEAE4'), sun: css(el, '--sun', '#FFC629'),
    };

    /* ---- event markers (focusable buttons: click or Enter = seek) */
    const marks = q('.gl-track-marks');
    const evs = (o.events || []).filter(e => isFinite(e.t) && e.t >= span.start - DAY && e.t <= span.end + DAY).sort((a, b) => a.t - b.t);
    const pos = t => Math.max(0, Math.min(1, (t - span.start) / Math.max(1, span.end - span.start)));
    marks.innerHTML = evs.map((e, i) => `<button type="button" class="gl-track-mark" data-ev="${i}" style="left:${(pos(e.t) * 100).toFixed(3)}%" aria-label="${e.label}, ${F().short(e.t)}" data-tip="${e.label} · ${F().short(e.t)}"></button>`).join('');
    marks.addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) emit(evs[+b.dataset.ev].t); });
    if (!evs.length) values.events.textContent = 'aucun repère publié';

    /* ---- seek by clicking a plot */
    let head = span.start;
    el.addEventListener('pointerdown', e => {
      const plot = e.target.closest('.gl-track-plot'); if (!plot || e.target.closest('.gl-track-mark')) return;
      const lane = plot.parentElement.dataset.track, r = plot.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      if (lane === 'light' || lane === 'contact') emit(head + (x - 0.5) * win);
      else emit(span.start + x * (span.end - span.start));
    });

    /* ---- altitude history: orbit-averaged SGP4 altitude at each TLE epoch (computed in slices, never stored) */
    let alt = null;
    if (tel.source === 'tle' && tel.tles) {
      const out = []; let i = 0;
      const slice = () => {
        const stop = Math.min(tel.tles.length, i + 40);
        for (; i < stop; i++) {
          const t0 = Date.parse(tel.tles[i].epoch); let s = 0, k = 0;
          for (let j = 0; j < 6; j++) { const p = tel.at(t0 + j * 95 * 60000 / 6); if (p.available) { s += p.altKm; k++; } }
          if (k) out.push({ t: t0, v: s / k });
        }
        if (i < tel.tles.length) setTimeout(slice, 0); else { alt = out; drawAlt(); }
      };
      setTimeout(slice, 0);
    } else if (tel.source === 'design' && tel.orbit) alt = [{ t: span.start, v: tel.orbit.hKm }, { t: span.end, v: tel.orbit.hKm }];

    /* ---- local window cache (sunlight and contact), recomputed when the head leaves its middle */
    let cache = null, lastCalc = 0;
    function sample(t) {
      const a = t - win, b = t + win, step = Math.max(30000, (b - a) / 720), arr = [];
      for (let x = a; x <= b; x += step) { const s = tel.at(x); arr.push({ t: x, ok: s.available, lit: s.sunlit, c: !!(st && s.contacts && s.contacts.indexOf(st.id) >= 0) }); }
      cache = { a, b, step, arr };
    }

    function size(cv) {
      const r = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      return { g, w, h, dpr };
    }
    function baseline(g, w, h) { g.fillStyle = C.line; g.fillRect(0, h - 1, w, 1); }
    function headLine(g, x, h, dpr) { g.fillStyle = C.mine; g.fillRect(Math.round(x - dpr), 0, Math.max(2, Math.round(2 * dpr)), h); }

    function drawLocal(t) {
      const now = performance.now();
      if (!cache || t - win / 2 < cache.a || t + win / 2 > cache.b) { if (now - lastCalc > 120 || !cache) { sample(t); lastCalc = now; } }
      const a = t - win / 2, b = t + win / 2;
      for (const id of ['light', 'contact']) {
        if (id === 'contact' && !st) continue;
        const { g, w, h, dpr } = size(canvases[id]);
        baseline(g, w, h);
        const X = x => (x - a) / (b - a) * w;
        for (let i = 0; i < cache.arr.length - 1; i++) {
          const s = cache.arr[i], x0 = X(s.t), x1 = X(cache.arr[i + 1].t);
          if (x1 < 0 || x0 > w || !s.ok) continue;
          if (id === 'light' && s.lit) { g.fillStyle = C.text2; g.globalAlpha = 0.55; g.fillRect(x0, h * 0.28, x1 - x0 + 0.6, h * 0.5); g.globalAlpha = 1; }
          if (id === 'contact' && s.c) { g.fillStyle = C.real; g.fillRect(x0, h * 0.2, x1 - x0 + 0.6, h * 0.62); }
        }
        headLine(g, w / 2, h, dpr);
      }
    }
    function drawAlt() {
      const { g, w, h, dpr } = size(canvases.alt);
      baseline(g, w, h);
      if (!alt || alt.length < 2) { headLine(g, pos(head) * w, h, dpr); return; }
      let lo = Infinity, hi = -Infinity; alt.forEach(p => { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); });
      if (hi - lo < 1) { lo -= 10; hi += 10; }
      g.strokeStyle = C.real; g.lineWidth = 1.5 * dpr; g.beginPath();
      alt.forEach((p, i) => { const x = pos(p.t) * w, y = h - 3 * dpr - (p.v - lo) / (hi - lo) * (h - 7 * dpr); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      g.stroke();
      headLine(g, pos(head) * w, h, dpr);
    }
    function drawEvents() {
      const { g, w, h, dpr } = size(canvases.events);
      baseline(g, w, h);
      headLine(g, pos(head) * w, h, dpr);
    }

    let lastVals = {};
    function setVal(id, text) { if (lastVals[id] !== text) { values[id].textContent = text; lastVals[id] = text; } }
    function update(t) {
      head = t;
      drawLocal(t); drawAlt(); drawEvents();
      const s = tel.at(t);
      setVal('light', s.available ? F().light(s.sunlit) : '—');
      if (st) setVal('contact', s.available ? (s.contacts.indexOf(st.id) >= 0 ? 'en vue' : 'hors de vue') : '—');
      setVal('alt', s.available ? F().alt(s.altKm) : '—');
      if (evs.length) {
        const next = evs.find(e => e.t > t + 1000);
        setVal('events', next ? 'prochain : ' + next.label.charAt(0).toLowerCase() + next.label.slice(1) : 'fin des repères');
      }
    }
    return { el, update, on(type, fn) { if (type !== 'seek') return () => {}; subs.push(fn); return () => { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; }, dispose() { el.remove(); subs.length = 0; } };
  }

  root.GLTracks = { create };
})(typeof self !== 'undefined' ? self : this);
