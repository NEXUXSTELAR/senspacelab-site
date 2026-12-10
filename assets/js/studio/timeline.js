/* SenSpaceLab v7 — « Faire voler » and the chronologie of the Atelier (lot F3). docs/11_refonte_v7.md §5.2, R5 §6 and §8.5.
 * window.GLStudioFlight: one flight controller per Atelier context, posed as ctx.sim (contrats-vague2.md, Atelier):
 *   ctx.sim = { running, t, frame, play(), pause(), seek(t), scale, … }
 * - Vol scale: GLMissionSim at a 10 s step, 1 to 14 days, computed in slices of about 12 ms (no worker in file://),
 *   played at ×1 to ×86 400; the playhead never passes what is computed. Reduced motion: jumps from event to event.
 * - Vie scale: GLMissionSim.life, one step a day until re-entry; a click on a day opens a Vol window at that date
 *   with the altitude of that day.
 * - Satellite state machine (GLState): rangé -> déploiement -> nominal <-> éclipse -> survie, driven by the computed mode.
 * - 8 injectable faults (GLMissionSim.FAULTS), fixed seed (doc.sim.seed, 42 by default).
 * - Temperature: GLThermal.transient on the computed light and shadow, with the hypotheses of R5 §9.3 (marked H).
 * Registers the action 'fly' (P) and the panel 'chrono' with GLStudio, when the Atelier shell (or the bench) is there.
 */
(function (root) {
  'use strict';
  const DAY = 86400000, MIN = 60000;
  const SPEEDS = [1, 10, 60, 600, 3600, 86400];
  const SPEED_LABEL = { 1: '×1', 10: '×10', 60: '×60', 600: '×600', 3600: '×3 600', 86400: '×86 400' };
  const PHASES = { stowed: 'Rangé', deploy: 'Déploiement', nominal: 'Nominal', eclipse: 'Éclipse', safe: 'Survie' };
  const DEPLOY_MIN = 30;                        // H: deployment of antennas after separation
  const AREA = { '1U': 0.06, '3U': 0.14, '6U': 0.22, '12U': 0.34 }; // m², outer area of the CubeSat box (H)
  const THERMAL_H = { alpha: 0.9, eps: 0.85, cJkgK: 900, kgPerU: 1.33 }; // R5 §9.3 hypotheses (H)
  const reg = new WeakMap();
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const now = () => (root.performance ? root.performance.now() : Date.now());
  const reduced = () => !!(root.GLMotion && root.GLMotion.reduced && root.GLMotion.reduced());
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => (n < 10 ? '0' : '') + n;
  function fmtDate(t, withTime = true) {
    const d = new Date(t);
    const s = d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
    return withTime ? s + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) : s;
  }
  function fr(x, dec = 1) {
    if (x == null || !isFinite(x)) return '–';
    const s = (Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec).split('.');
    return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (s[1] ? ',' + s[1] : '');
  }
  /** A computed value with its C mark (GLMarks when loaded). */
  function markC(text, fn, extra) {
    const o = Object.assign({ mark: 'C', fn, test: 'tests/unit/missionsim.test.js' }, extra || {});
    return root.GLMarks && root.GLMarks.html ? root.GLMarks.html(text, o) : '<span class="gl-val" data-mark="C">' + esc(text) + '</span>';
  }
  function markH(text, note) {
    return root.GLMarks && root.GLMarks.html ? root.GLMarks.html(text, { mark: 'H', note }) : '<span class="gl-val" data-mark="H">' + esc(text) + '</span>';
  }
  // next macrotask without the 4 ms clamp of nested setTimeout (MessageChannel), created on first use
  let chan = null; const queue = [];
  function later(f) {
    if (typeof MessageChannel !== 'function' || !root.document) { setTimeout(f, 0); return; }
    if (!chan) { chan = new MessageChannel(); chan.port1.onmessage = () => { const g = queue.shift(); if (g) g(); }; }
    queue.push(f); chan.port2.postMessage(0);
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function setPath(obj, path, value) {
    const keys = path.split('.'); let o = obj;
    for (let k = 0; k < keys.length - 1; k++) { if (o[keys[k]] == null || typeof o[keys[k]] !== 'object') o[keys[k]] = {}; o = o[keys[k]]; }
    o[keys[keys.length - 1]] = value;
    return obj;
  }
  /** What GLMissionSim reads: the v1 design of a v2 variant (GLStudioModel.designOf, the same one the static evaluation
   *  uses), plus the battery, storage and FDIR thresholds of the variant; a v1 design passes through. */
  function simInput(v) {
    const SM = root.GLStudioModel;
    if (!v || !SM || typeof SM.designOf !== 'function' || !(v.platform || v.comm)) return v;
    const d = SM.designOf(v), pf = v.platform || {};
    if (pf.battery && typeof pf.battery === 'object') d.battery = Object.assign({}, pf.battery);
    if (pf.obc && pf.obc.storageMB) d.storageMB = pf.obc.storageMB;
    if (v.ops) d.ops = v.ops;
    // the constellation flies (GLMissionSim, integration Z4): number of satellites and Walker layout of the variant
    const o = v.orbit || {};
    if (o.nSat > 1) { d.orbit = Object.assign({}, d.orbit, { nSat: o.nSat, walker: o.walker || null }); d.nSat = o.nSat; d.walker = o.walker || null; }
    if (o.ltanH != null) d.orbit = Object.assign({}, d.orbit, { ltanH: o.ltanH });
    return d;
  }
  function getPath(obj, path) { return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
  function download(name, text, type = 'text/csv;charset=utf-8') {
    const blob = new Blob(['﻿' + text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.hidden = true;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ------------------------------------------------------------ satellite state machine */
  function makeMachine() {
    if (!root.GLState) { let s = 'stowed'; return { get state() { return s; }, go(p) { s = p; } }; }
    const m = root.GLState.create({
      id: 'satellite', initial: 'stowed',
      states: {
        stowed: { on: { DEPLOY: 'deploy' } },
        deploy: { on: { SUN: 'nominal', SHADOW: 'eclipse', LOW: 'safe' } },
        nominal: { on: { SHADOW: 'eclipse', LOW: 'safe' } },
        eclipse: { on: { SUN: 'nominal', LOW: 'safe' } },
        safe: { on: { SUN: 'nominal', SHADOW: 'eclipse' } },
      },
      // a seek can land anywhere: these events reach a state directly
      on: { STOW: 'stowed', AT_DEPLOY: 'deploy', AT_NOMINAL: 'nominal', AT_ECLIPSE: 'eclipse', AT_SAFE: 'safe' },
    });
    const EV = { deploy: 'DEPLOY', nominal: 'SUN', eclipse: 'SHADOW', safe: 'LOW', stowed: 'STOW' };
    return {
      get state() { return m.state; }, machine: m,
      go(p) { if (m.state === p) return; if (!m.send(EV[p])) m.send('AT_' + p.toUpperCase()); },
    };
  }

  /* ------------------------------------------------------------ the flight controller */
  function create(ctx) {
    const listeners = new Set();
    const docOf = () => { try { return ctx.doc() || {}; } catch (e) { return {}; } };
    const variantOf = () => { try { return ctx.v(); } catch (e) { return null; } };
    const S0 = docOf().sim || {};
    const st = {
      id: 0, eng: null, error: null, computing: false, temp: null, intervals: [], perf: { ms: 0, days: 0 },
      t: 0, running: false, speed: 3600, scale: 'vol', days: clamp(Math.round(S0.days || 3), 1, 14),
      seed: S0.seed != null ? S0.seed : 42, faults: (S0.faults || []).map(f => Object.assign({}, f)),
      t0: null, started: false, raf: 0, last: 0, timer: 0, life: null, lifeError: null, lifeDay: 0, override: null,
      thermal: null, emitAt: 0,
    };
    const machine = makeMachine();
    /* faults and seed belong to the mission file (doc.sim, R5 §4): written through ctx.setDoc (undoable), read back on change */
    const faultKey = list => JSON.stringify((list || []).map(f => [f.id, f.atH, f.durH, f.random, f.withinH, f.params]));
    function persist(key, value, label) {
      if (typeof ctx.setDoc !== 'function') return false;
      try { return ctx.setDoc('sim.' + key, JSON.parse(JSON.stringify(value)), label); } catch (e) { return false; }
    }
    function syncFromDoc() {
      const s = docOf().sim || {};
      const faults = (s.faults || []).map(f => Object.assign({}, f)), seed = s.seed != null ? s.seed : 42;
      let moved = false;
      if (faultKey(faults) !== faultKey(st.faults)) { st.faults = faults; st.life = null; moved = true; }
      if (seed !== st.seed) { st.seed = seed; moved = true; }
      return moved;
    }
    const signature = () => { try { return JSON.stringify([variantOf(), st.seed, faultKey(st.faults)]); } catch (e) { return String(Math.random()); } };
    function initialT0() {
      const v = variantOf() || {}, iso = v.launch && v.launch.dateISO;
      const p = iso ? Date.parse(iso) : NaN;
      return isFinite(p) ? Math.floor(p / DAY) * DAY : Date.UTC(2027, 2, 21); // 21 March 2027: an equinox, a date of the exercise (H)
    }
    st.t0 = initialT0(); st.t = st.t0;

    function emit(force) {
      listeners.forEach(fn => { try { fn(api); } catch (e) { if (root.console) console.error(e); } });
      if (typeof ctx.emit === 'function') { try { ctx.emit('sim', api.frame); } catch (e) { /* the shell may refuse */ } }
    }
    function endMs() { return st.t0 + st.days * DAY; }
    function computedUntil() { return st.eng ? Math.min(st.eng.state.t, endMs()) : st.t0; }

    function build() {
      const my = ++st.id;
      st.sig = signature();
      st.eng = null; st.error = null; st.temp = null; st.thermal = null; st.intervals = []; st.perf = { ms: 0, days: 0 };
      st.t = clamp(st.t, st.t0, endMs()); if (!st.started) st.t = st.t0;
      let v = variantOf();
      if (!v || !root.GLMissionSim) { st.error = !v ? 'Aucune variante ouverte.' : 'Moteur de simulation absent.'; emit(); return; }
      if (st.override) { v = clone(v); setPath(v, 'orbit.hKm', st.override.hKm); }
      v = simInput(v);
      try {
        st.eng = root.GLMissionSim.create(v, { t0: st.t0, seed: st.seed, days: st.days, dtS: 10, sampleS: 60, deployMin: DEPLOY_MIN,
          faults: st.faults.map(f => ({ id: f.id, atH: f.atH, durH: f.durH, random: f.random, withinH: f.withinH, params: f.params })) });
      } catch (e) { st.error = e.message; emit(); return; }
      st.computing = true;
      const slice = () => {
        if (my !== st.id) return;
        const s = now();
        while (!st.eng.done() && now() - s < 12) st.eng.step(60);
        st.perf.ms += now() - s;
        if (st.eng.done()) { st.computing = false; st.perf.days = st.days; finish(); }
        updatePhase();
        emit();
        if (st.computing) later(slice);
      };
      later(slice);
      emit();
    }
    function finish() {
      const evs = st.eng.events, open = {};
      st.intervals = [];
      for (const e of evs) {
        if (e.type === 'contact-start') open[e.data.station] = e.t;
        else if (e.type === 'contact-end') { st.intervals.push({ station: e.data.station, start: open[e.data.station], end: e.t, up: e.data.up, maxEl: e.data.maxEl }); delete open[e.data.station]; }
      }
      // temperature (GLThermal, hypotheses H of R5 §9.3)
      const T = root.GLThermal, c = st.eng.config, ch = st.eng.channels;
      if (T && ch.n > 1) {
        try {
          const v = variantOf() || {}, pf = v.platform || {};
          const units = parseInt(c.size, 10) || 1;
          const p = { alpha: THERMAL_H.alpha, eps: THERMAL_H.eps, areaM2: AREA[c.size] || 0.06, qIntW: c.platformW, hKm: c.hKm,
            massKg: pf.massKg || THERMAL_H.kgPerU * units, cJkgK: THERMAL_H.cJkgK };
          const r = T.transient(p, tS => ch.sunlit[Math.min(ch.n - 1, Math.floor(tS / 60))], (ch.n - 1) * 60, 60);
          if (ch.temp && ch.temp.length >= ch.n) st.temp = ch.temp;   // computed by GLMissionSim itself when GLThermal is loaded
          else { st.temp = new Float32Array(ch.n); for (let k = 0; k < ch.n; k++) st.temp[k] = r.samples[Math.min(k, r.samples.length - 1)].C; }
          st.thermal = { params: p, minC: r.minC, maxC: r.maxC };
        } catch (e) { st.temp = null; }
      }
    }
    function frameAt(t) {
      const e = st.eng; if (!e || !e.channels.n) return null;
      const ch = e.channels, k = clamp(Math.floor((t - st.t0) / (ch.sampleS * 1000)), 0, ch.n - 1);
      const stations = st.intervals.filter(x => x.up && x.start <= t && x.end > t).map(x => x.station);
      return {
        contacts: stations.map(id => { const s = e.config.stations.find(x => x.id === id); return s ? s.name : id; }),
        t, k, scale: st.scale, phase: machine.state, mode: root.GLMissionSim.MODES[ch.mode[k]],
        socPct: ch.soc[k], dataMB: ch.data[k], sunlit: !!ch.sunlit[k], contact: !!ch.contact[k], stations,
        lat: ch.lat[k], lon: ch.lon[k], altKm: e.config.hKm, tempC: st.temp ? st.temp[k] : null,
        computedUntil: computedUntil(), t0: st.t0, end: endMs(),
      };
    }
    function updatePhase() {
      if (!st.started) { machine.go('stowed'); return; }
      const f = frameAt(st.t);
      if (f) machine.go(f.mode);
    }

    /* playback */
    function loop(ts) {
      if (!st.running) return;
      const dt = st.last ? Math.min(0.25, (ts - st.last) / 1000) : 0; st.last = ts;
      if (st.scale === 'vie') {
        if (st.life) {
          st.lifeDay = Math.min(st.life.days.length - 1, st.lifeDay + dt * 30); // a month a second
          if (st.lifeDay >= st.life.days.length - 1) { pause(); return; }
        }
      } else {
        const lim = computedUntil();
        st.t = Math.min(st.t + dt * st.speed * 1000, lim, endMs());
        if (st.t >= endMs()) { updatePhase(); pause(); return; }
        updatePhase();
      }
      if (ts - st.emitAt > 30) { st.emitAt = ts; emit(); }
      st.raf = requestAnimationFrame(loop);
    }
    function stepToEvent(dir = 1) {
      if (!st.eng) return false;
      const evs = st.eng.events.filter(e => e.t <= computedUntil());
      const e = dir > 0 ? evs.find(x => x.t > st.t + 500) : evs.slice().reverse().find(x => x.t < st.t - 500);
      if (!e) return false;
      st.started = true; st.t = e.t; updatePhase(); emit();
      return true;
    }
    function play() {
      if (!st.eng && !st.error) build();
      if (st.scale === 'vol' && st.t >= endMs() - 1) { st.t = st.t0; }
      st.started = true; st.running = true; st.last = 0;
      updatePhase();
      if (reduced() && st.scale === 'vol') {
        clearInterval(st.timer);
        st.timer = setInterval(() => { if (!stepToEvent(1) && !st.computing) pause(); }, 900);
      } else {
        cancelAnimationFrame(st.raf); st.raf = requestAnimationFrame(loop);
      }
      emit();
    }
    function pause() { st.running = false; cancelAnimationFrame(st.raf); clearInterval(st.timer); emit(); }
    function seek(t) {
      st.started = true; st.t = clamp(+t, st.t0, Math.max(st.t0, computedUntil())); updatePhase(); emit();
    }
    function computeLife() {
      if (st.life || !root.GLMissionSim) return;
      st.lifeBusy = true; emit();
      later(() => {
        try {
          const s = now();
          st.life = root.GLMissionSim.life(simInput(variantOf()), { t0: st.t0, faults: st.faults });
          st.life.ms = now() - s;
          st.lifeError = null;
        } catch (e) { st.lifeError = e.message; }
        st.lifeBusy = false; emit();
      });
    }

    const api = {
      get running() { return st.running; },
      get t() { return st.t; },
      get frame() { return frameAt(st.t); },
      get scale() { return st.scale; },
      get speed() { return st.speed; },
      get days() { return st.days; },
      get seed() { return st.seed; },
      get t0() { return st.t0; },
      get end() { return endMs(); },
      get id() { return st.id; },
      get done() { return !!st.eng && !st.computing; },
      get computing() { return st.computing; },
      get progress() { return st.eng ? (computedUntil() - st.t0) / (endMs() - st.t0) : 0; },
      get phase() { return machine.state; },
      get phaseLabel() { return PHASES[machine.state]; },
      get error() { return st.error; },
      get faults() { return st.faults.slice(); },
      get life() { return st.life; },
      get lifeBusy() { return !!st.lifeBusy; },
      get lifeError() { return st.lifeError; },
      get lifeDay() { return st.lifeDay; },
      get override() { return st.override; },
      get perf() { return { msTotal: st.perf.ms, days: st.perf.days, msPerDay: st.perf.days ? st.perf.ms / st.perf.days : null }; },
      get thermal() { return st.thermal; },
      get engine() { return st.eng; },
      get started() { return st.started; },
      machine: machine.machine || null,
      SPEEDS, SPEED_LABEL, PHASES, DEPLOY_MIN,
      play, pause, seek, stepToEvent,
      toggle() { if (st.running) pause(); else play(); },
      setScale(s) { if (s !== 'vol' && s !== 'vie') return; st.scale = s; if (s === 'vie') computeLife(); emit(); },
      setSpeed(x) { x = +x; if (SPEEDS.indexOf(x) < 0) return false; st.speed = x; if (st.running) play(); else emit(); return true; },
      setDays(n) { n = clamp(Math.round(+n), 1, 14); if (n === st.days) return; st.days = n; build(); },
      setSeed(n) { st.seed = Math.round(+n) >>> 0; persist('seed', st.seed, 'Graine ' + st.seed); build(); },
      /** Restart the Vol window at a date (00:00 UTC), optionally at another altitude (jump from the Vie scale). */
      goto(ms, opts = {}) {
        if (!isFinite(ms)) return false;
        if (!opts.hKm && !st.override && ms >= st.t0 && ms <= endMs()) { seek(ms); return true; }
        st.t0 = Math.floor(ms / DAY) * DAY; st.override = opts.hKm ? { hKm: opts.hKm, day: opts.day } : null;
        st.started = true; st.t = st.t0; st.scale = 'vol'; st.life = opts.keepLife ? st.life : st.life;
        build(); seek(Math.min(ms, st.t0)); return true;
      },
      /** Back to the designed altitude and the launch date. */
      resetWindow() { st.override = null; st.t0 = initialT0(); st.t = st.t0; st.started = false; st.life = null; build(); },
      addFault(f) {
        if (!root.GLMissionSim || !root.GLMissionSim.FAULTS[f.id]) return false;
        st.faults.push(Object.assign({ atH: 0 }, f)); st.faults.sort((a, b) => a.atH - b.atH);
        st.life = null;
        persist('faults', st.faults, 'Panne : ' + (root.GLMissionSim.FAULTS[f.id] || f.id));
        build(); return true;
      },
      clearFaults() { st.faults = []; st.life = null; persist('faults', [], 'Pannes retirées'); build(); },
      /** Replace the whole list (one undo step). */
      setFaults(list) {
        st.faults = (list || []).filter(f => f && root.GLMissionSim && root.GLMissionSim.FAULTS[f.id]).map(f => Object.assign({ atH: 0 }, f)).sort((a, b) => a.atH - b.atH);
        st.life = null; persist('faults', st.faults, st.faults.length ? 'Pannes : ' + st.faults.length : 'Pannes retirées'); build(); return true;
      },
      events() { return st.eng ? st.eng.events.filter(e => e.t <= computedUntil()) : []; },
      channels() { return st.eng ? st.eng.channels : null; },
      temperature() { return st.temp; },
      intervals() { return st.intervals.slice(); },
      names() { const o = {}; if (st.eng) st.eng.config.stations.forEach(s => { o[s.id] = s.name; }); return o; },
      summary() { return st.eng ? st.eng.summary() : null; },
      assumptions() {
        const out = st.eng ? st.eng.assumptions.map(a => ({ label: a.label, value: a.value })) : [];
        out.push({ label: 'durée du déploiement (min)', value: DEPLOY_MIN });
        if (st.thermal) {
          out.push({ label: 'absorptivité solaire α', value: THERMAL_H.alpha }, { label: 'émissivité ε', value: THERMAL_H.eps },
            { label: 'capacité thermique (J/kg/K)', value: THERMAL_H.cJkgK }, { label: 'masse thermique (kg)', value: st.thermal.params.massKg });
        }
        return out;
      },
      /** Compute the whole window now (exports, review): synchronous, a few hundred ms at most. */
      finishNow() { if (!st.eng) build(); if (st.eng && st.computing) { const s = now(); st.eng.runUntil(endMs()); st.perf.ms += now() - s; st.computing = false; st.perf.days = st.days; st.id++; finish(); updatePhase(); emit(); } },
      rebuild: build,
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      frameAt,
      fmtDate,
    };

    // the design changed: recompute the window (debounced, keeps playing)
    let tmr = 0;
    const onChange = () => {
      clearTimeout(tmr);
      tmr = setTimeout(() => {
        syncFromDoc();                                   // undo / redo of a fault or of the seed, another mission opened
        if (st.sig && signature() === st.sig) return;    // nothing the flight reads has changed
        st.life = null; st.override = null; const keep = st.running; build(); if (keep) play();
      }, 150);
    };
    if (typeof ctx.on === 'function') { ctx.on('change', onChange); ctx.on('variant', onChange); }
    return api;
  }

  /** The controller of a context (created on first call) and ctx.sim posed. */
  function of(ctx) {
    if (!ctx) return null;
    let s = reg.get(ctx);
    if (!s) {
      s = create(ctx); reg.set(ctx, s);
      try { ctx.sim = s; } catch (e) { /* read-only ctx: panels still reach it through GLStudioFlight.of */ }
    }
    return s;
  }

  /* ------------------------------------------------------------ a dialog for the analyses (review, compare, sweep) */
  function dialog({ title, className = '', onClose }) {
    const layer = document.createElement('div');
    layer.className = 'gl-layer sp-layer ' + className;
    layer.innerHTML = '<div class="gl-backdrop" data-close></div><div class="gl-dialog sp-dialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1">'
      + '<div class="gl-dialog-head"><h2>' + esc(title) + '</h2><span class="gl-spacer"></span><div class="sp-dialog-actions" data-actions></div>'
      + '<button class="gl-x" type="button" data-close aria-label="Fermer"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div>'
      + '<div class="gl-dialog-body" data-body></div></div>';
    document.body.appendChild(layer);
    const prev = document.activeElement;
    const close = () => { layer.remove(); document.removeEventListener('keydown', onKey, true); if (onClose) onClose(); if (prev && prev.focus) prev.focus(); };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    layer.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
    const box = layer.querySelector('.gl-dialog');
    setTimeout(() => box.focus(), 0);
    return { layer, el: box, body: layer.querySelector('[data-body]'), actions: layer.querySelector('[data-actions]'), close };
  }

  const API = { of, create, simInput, dialog, download, markC, markH, fr, fmtDate, esc, clone, setPath, getPath, SPEEDS, SPEED_LABEL, PHASES, later, DAY };
  root.GLStudioFlight = API;

  /* ------------------------------------------------------------ registration: action 'fly' and panel 'chrono' */
  const ST = root.GLStudio;
  if (!ST || typeof ST.registerPanel !== 'function') return;

  ST.registerAction('fly', { label: 'Faire voler', key: 'p', run(ctx) { of(ctx).toggle(); } });

  ST.registerPanel('chrono', {
    label: 'Chronologie', order: 10,
    mount(el, ctx) {
      const sim = of(ctx);
      el.classList.add('sp-chrono');
      el.innerHTML = ''
        + '<div class="sp-bar" role="toolbar" aria-label="Lecture de la simulation">'
        + '<button class="btn btn-sm sp-play" type="button" data-fly data-tip="Faire voler" data-keys="p"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path data-ic d="M3 2l9 5-9 5z" fill="currentColor"/></svg><span data-fly-label>Faire voler</span></button>'
        + '<button class="gl-icon-btn" type="button" data-step="-1" aria-label="Événement précédent" data-tip="Événement précédent"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3L5 8l5 5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg></button>'
        + '<button class="gl-icon-btn" type="button" data-step="1" aria-label="Événement suivant" data-tip="Événement suivant"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/></svg></button>'
        + '<label class="sp-lbl"><span class="sp-sr">Vitesse</span><select class="gl-select sp-speed" data-speed aria-label="Vitesse de lecture">' + SPEEDS.map(s => '<option value="' + s + '">' + SPEED_LABEL[s] + '</option>').join('') + '</select></label>'
        + '<div class="gl-seg" role="group" aria-label="Échelle de temps"><button type="button" data-scale="vol" aria-pressed="true">Vol</button><button type="button" data-scale="vie" aria-pressed="false">Vie</button></div>'
        + '<label class="sp-lbl sp-days-wrap"><span class="sp-sr">Durée du vol</span><select class="gl-select" data-days aria-label="Durée du vol en jours">' + Array.from({ length: 14 }, (_, k) => '<option value="' + (k + 1) + '">' + (k + 1) + ' j</option>').join('') + '</select></label>'
        + '<button class="btn btn-line btn-sm" type="button" data-fault-btn aria-haspopup="menu" aria-expanded="false">Panne</button>'
        + '<span class="gl-spacer"></span>'
        + '<span class="sp-phase" data-phase aria-live="polite"></span>'
        + '<span class="sp-clock" data-clock></span>'
        + '</div>'
        + '<div class="sp-note sp-override" data-override hidden></div>'
        + '<div class="sp-tracks"><ul class="sp-labels" data-labels></ul><div class="sp-plot"><canvas data-canvas role="slider" tabindex="0" aria-label="Curseur de temps de la simulation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></canvas></div></div>';
      const $ = s => el.querySelector(s);
      const canvas = $('[data-canvas]'), labels = $('[data-labels]');
      let menu = null;
      const VOL_TRACKS = [
        { id: 'sun', label: 'Jour / nuit' }, { id: 'contact', label: 'Contacts' }, { id: 'soc', label: 'Batterie' },
        { id: 'data', label: 'Données à bord' }, { id: 'temp', label: 'Température' }, { id: 'mode', label: 'Mode' },
      ];
      const VIE_TRACKS = [
        { id: 'alt', label: 'Altitude' }, { id: 'beta', label: 'Angle β' }, { id: 'ecl', label: 'Ombre par orbite' }, { id: 'cpd', label: 'Contacts par jour' },
      ];
      function css(n, fb) { const v = getComputedStyle(el).getPropertyValue(n).trim(); return v || fb; }
      let lastLabels = 0, labelTimer = 0;
      function renderLabels(force) {
        const t = now();
        clearTimeout(labelTimer);
        if (!force && t - lastLabels < 120) { labelTimer = setTimeout(() => renderLabels(true), 130); return; }
        lastLabels = t;
        const f = sim.frame, vie = sim.scale === 'vie';
        const tracks = vie ? VIE_TRACKS : VOL_TRACKS;
        let vals = {};
        if (vie && sim.life) {
          const d = sim.life.days[Math.round(sim.lifeDay)] || sim.life.days[0];
          if (d) vals = { alt: fr(d.altKm, 0) + ' km', beta: fr(d.betaDeg, 0) + '°', ecl: fr(d.eclipseMin, 1) + ' min', cpd: fr(d.contactsPerDay, 1) };
        } else if (f) {
          const names = sim.names();
          vals = { sun: f.sunlit ? 'au Soleil' : 'à l’ombre', contact: f.stations.length ? f.stations.map(s => names[s] || s).join(', ') : 'aucun',
            soc: fr(f.socPct, 0) + ' %', data: fr(f.dataMB * 1000, 1) + ' ko', temp: f.tempC == null ? '–' : fr(f.tempC, 0) + ' °C', mode: sim.started ? (PHASES[f.mode] || f.mode) : PHASES.stowed };
        }
        labels.innerHTML = tracks.map(tr => '<li data-track="' + tr.id + '"><span class="sp-tl">' + tr.label + '</span><span class="sp-tv">'
          + (vals[tr.id] == null ? '' : (tr.id === 'temp' ? markH(vals[tr.id], 'GLThermal.transient, hypothèses de R5 §9.3') : tr.id === 'sun' || tr.id === 'contact' || tr.id === 'mode' ? esc(vals[tr.id]) : markC(vals[tr.id], vie ? 'GLMissionSim.life' : 'GLMissionSim.create')))
          + '</span></li>').join('');
      }
      function size() {
        const r = canvas.parentNode.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
        const w = Math.max(10, Math.floor(r.width)), h = Math.max(10, Math.floor(r.height));
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
        return { w, h, dpr };
      }
      function draw() {
        el.classList.toggle('is-compact', el.clientHeight > 0 && el.clientHeight < 180);
        const { w, h, dpr } = size(), g = canvas.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
        const C = { ink: css('--ink', '#111418'), ink3: css('--ink-3', '#5E636B'), line: css('--line', '#DAD7CF'), mine: css('--mine', '#8F410E'),
          ok: css('--ok', '#2F6B3A'), warn: css('--warn', '#7F5F00'), ko: css('--ko', '#A51D2B'), accent: css('--accent', '#1D377B'), sun: css('--sun', '#FFC629'), s2: css('--surface-2', '#EAE8E2') };
        const vie = sim.scale === 'vie', tracks = vie ? VIE_TRACKS : VOL_TRACKS;
        const axisH = 14, th = (h - axisH) / tracks.length;
        labels.style.setProperty('--th', th + 'px');
        for (let i = 1; i < tracks.length; i++) { g.fillStyle = C.line; g.fillRect(0, Math.round(i * th) - 0.5, w, 1); }
        g.font = '11px "IBM Plex Mono", monospace'; g.fillStyle = C.ink3; g.textBaseline = 'middle';
        if (vie) return drawVie(g, w, h, th, axisH, C);
        const e = sim.engine; if (!e) { g.fillText(sim.error || 'Calcul en attente…', 8, (h - axisH) / 2); return; }
        const ch = e.channels, n = ch.n, total = (sim.end - sim.t0) / MIN;
        const xOf = t => (t - sim.t0) / MIN / total * w;
        // day ticks
        for (let d = 0; d <= sim.days; d++) { const x = Math.round(d / sim.days * w) + 0.5; g.fillStyle = C.line; g.fillRect(x, 0, 1, h - axisH); if (d < sim.days) { g.fillStyle = C.ink3; g.fillText('J+' + d, x + 4, h - axisH / 2); } }
        const colW = w / total;
        // track 0: sun (pale sun) / night (ink)
        // runs of equal samples, drawn once each (no stacked transparency)
        const runs = (arr, fn) => { let k0 = 0; for (let k = 1; k <= n; k++) if (k === n || arr[k] !== arr[k0]) { fn(arr[k0], k0 * colW, (k - k0) * colW); k0 = k; } };
        runs(ch.sunlit, (v, x, wd) => { g.fillStyle = v ? C.sun : C.ink; g.globalAlpha = v ? 0.35 : 0.72; g.fillRect(x, 3, wd, th - 6); });
        g.globalAlpha = 1;
        // track 1: contacts by interval (missed passes outlined)
        const ivs = sim.intervals();
        for (const iv of ivs) { const x = xOf(iv.start), x2 = xOf(iv.end), y = th + 3; if (iv.up) { g.fillStyle = C.accent; g.fillRect(x, y, Math.max(1.5, x2 - x), th - 6); } else { g.strokeStyle = C.ink3; g.strokeRect(x + 0.5, y + 0.5, Math.max(1.5, x2 - x), th - 7); } }
        // lines: soc (0..100), data (0..max), temp (min..max)
        const line = (row, arr, lo, hi, color) => {
          if (!arr) return;
          g.strokeStyle = color; g.lineWidth = 1.25; g.beginPath();
          const y0 = row * th + 3, hh = th - 6;
          for (let k = 0; k < n; k++) { const y = y0 + hh - (arr[k] - lo) / ((hi - lo) || 1) * hh; if (k) g.lineTo(k * colW, y); else g.moveTo(0, y); }
          g.stroke();
        };
        line(2, ch.soc, 0, 100, C.ok);
        let dmax = 0; for (let k = 0; k < n; k++) dmax = Math.max(dmax, ch.data[k]);
        line(3, ch.data, 0, dmax || 1, C.accent);
        const T = sim.temperature();
        if (T) { let lo = Infinity, hi = -Infinity; for (let k = 0; k < n; k++) { lo = Math.min(lo, T[k]); hi = Math.max(hi, T[k]); } line(4, T, lo - 2, hi + 2, C.ko); }
        else { g.fillStyle = C.ink3; g.fillText(sim.computing ? 'après le calcul' : 'moteur thermique absent', 6, 4.5 * th); }
        // mode band: nominal ok, eclipse ink3, safe ko, deploy warn
        const MC = [C.warn, C.ok, C.ink3, C.ko];
        runs(ch.mode, (v, x, wd) => { g.fillStyle = MC[v]; g.globalAlpha = 0.8; g.fillRect(x, 5 * th + 3, wd, th - 6); });
        g.globalAlpha = 1;
        // faults: hatching from the fault onwards on the mode track, and a mark
        for (const f of sim.faults) { const x = xOf(sim.t0 + f.atH * 3600000); g.strokeStyle = C.ko; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h - axisH); g.stroke(); g.setLineDash([]); }
        // not yet computed: veil
        if (sim.computing) { const xc = xOf(sim.frame ? sim.frame.computedUntil : sim.t0); g.fillStyle = C.s2; g.globalAlpha = 0.85; g.fillRect(xc, 0, w - xc, h - axisH); g.globalAlpha = 1; g.fillStyle = C.ink3; g.fillText('calcul ' + Math.round(sim.progress * 100) + ' %', Math.min(w - 90, xc + 8), (h - axisH) / 2); }
        // playhead
        const xp = Math.round(xOf(sim.t)) + 0.5;
        g.fillStyle = C.mine; g.fillRect(xp - 1, 0, 2, h - axisH);
        canvas.setAttribute('aria-valuenow', String(Math.round((sim.t - sim.t0) / (sim.end - sim.t0) * 100)));
        canvas.setAttribute('aria-valuetext', fmtDate(sim.t) + ' UTC');
      }
      function drawVie(g, w, h, th, axisH, C) {
        const L = sim.life;
        if (!L) { g.fillText(sim.lifeBusy ? 'Calcul de la durée de vie…' : (sim.lifeError || 'Durée de vie non calculée'), 8, (h - axisH) / 2); return; }
        const D = L.days, n = D.length, xOf = d => d / Math.max(1, n - 1) * w;
        const yrs = Math.ceil((n - 1) / 365);
        for (let y = 0; y <= yrs; y++) { const x = Math.round(xOf(y * 365)) + 0.5; if (x > w) break; g.fillStyle = C.line; g.fillRect(x, 0, 1, h - axisH); g.fillStyle = C.ink3; g.fillText(y === 0 ? 'lancement' : y + ' an' + (y > 1 ? 's' : ''), x + 4, h - axisH / 2); }
        const series = [['altKm', C.ink], ['betaDeg', C.warn], ['eclipseMin', C.ink3], ['contactsPerDay', C.accent]];
        series.forEach(([key, color], row) => {
          let lo = Infinity, hi = -Infinity; for (const p of D) { lo = Math.min(lo, p[key]); hi = Math.max(hi, p[key]); }
          g.strokeStyle = color; g.lineWidth = 1.25; g.beginPath();
          D.forEach((p, k) => { const y = row * th + 3 + (th - 6) - (p[key] - lo) / ((hi - lo) || 1) * (th - 6); if (k) g.lineTo(xOf(k), y); else g.moveTo(0, y); });
          g.stroke();
        });
        const xp = Math.round(xOf(sim.lifeDay)) + 0.5; g.fillStyle = C.mine; g.fillRect(xp - 1, 0, 2, h - axisH);
        canvas.setAttribute('aria-valuenow', String(Math.round(sim.lifeDay / Math.max(1, n - 1) * 100)));
        canvas.setAttribute('aria-valuetext', 'jour ' + Math.round(sim.lifeDay));
      }
      function renderBar() {
        const fly = $('[data-fly]');
        fly.querySelector('[data-fly-label]').textContent = sim.running ? 'Pause' : 'Faire voler';
        fly.querySelector('[data-ic]').setAttribute('d', sim.running ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 2l9 5-9 5z');
        fly.setAttribute('aria-pressed', String(sim.running));
        $('[data-speed]').value = String(sim.speed);
        $('[data-days]').value = String(sim.days);
        el.querySelectorAll('[data-scale]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scale === sim.scale)));
        $('[data-speed]').disabled = sim.scale === 'vie';
        const ph = $('[data-phase]');
        ph.textContent = sim.scale === 'vie' ? 'Échelle Vie' : sim.phaseLabel; ph.dataset.phase = sim.phase;
        if (sim.scale === 'vie' && sim.life) {
          const d = Math.round(sim.lifeDay);
          $('[data-clock]').textContent = fmtDate(sim.t0 + d * DAY, false) + ' · jour ' + d + (sim.life.reentryDay != null ? ' sur ' + Math.round(sim.life.reentryDay) : '');
        } else $('[data-clock]').textContent = fmtDate(sim.t) + ' UTC (simulé)';
        const ov = $('[data-override]');
        if (sim.override && sim.scale === 'vol') {
          ov.hidden = false;
          ov.innerHTML = 'Fenêtre de vol au jour ' + Math.round(sim.override.day || 0) + ', altitude ' + markC(fr(sim.override.hKm, 0) + ' km', 'GLMissionSim.life', { test: 'tests/unit/lifetime.test.js' }) + ' (modèle de durée de vie). <button type="button" class="link" data-reset-window>Revenir au lancement</button>';
        } else ov.hidden = true;
      }
      function render() { renderBar(); renderLabels(); draw(); }
      // events
      $('[data-fly]').addEventListener('click', () => sim.toggle());
      el.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => sim.stepToEvent(+b.dataset.step)));
      $('[data-speed]').addEventListener('change', e => sim.setSpeed(+e.target.value));
      $('[data-days]').addEventListener('change', e => sim.setDays(+e.target.value));
      el.querySelectorAll('[data-scale]').forEach(b => b.addEventListener('click', () => sim.setScale(b.dataset.scale)));
      el.addEventListener('click', e => { if (e.target.closest('[data-reset-window]')) sim.resetWindow(); });
      function tAtX(x) {
        const r = canvas.getBoundingClientRect(), f = clamp((x - r.left) / r.width, 0, 1);
        return f;
      }
      let dragging = false;
      canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); seekX(e.clientX, false); });
      canvas.addEventListener('pointermove', e => { if (dragging) seekX(e.clientX, false); });
      canvas.addEventListener('pointerup', e => { if (dragging) { dragging = false; seekX(e.clientX, true); } });
      function seekX(x, release) {
        const f = tAtX(x);
        if (sim.scale === 'vie') {
          if (!sim.life) return;
          const n = sim.life.days.length - 1, day = Math.round(f * n);
          if (release) { const p = sim.life.days[day]; sim.goto(sim.t0 + day * DAY, { hKm: p.altKm, day }); }
          return;
        }
        sim.seek(sim.t0 + f * (sim.end - sim.t0));
      }
      canvas.addEventListener('keydown', e => {
        const big = e.key === 'PageUp' || e.key === 'PageDown', dir = (e.key === 'ArrowRight' || e.key === 'PageUp') ? 1 : (e.key === 'ArrowLeft' || e.key === 'PageDown') ? -1 : 0;
        if (e.key === 'Home') { e.preventDefault(); sim.seek(sim.t0); return; }
        if (e.key === 'End') { e.preventDefault(); sim.seek(sim.end); return; }
        if (!dir) return;
        e.preventDefault();
        sim.seek(sim.t + dir * (big ? 3600000 : 600000));
      });
      // fault menu
      $('[data-fault-btn]').addEventListener('click', e => {
        const btn = e.currentTarget;
        if (menu) { menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); return; }
        const FA = (root.GLMissionSim && root.GLMissionSim.FAULTS) || {};
        const atH = Math.max(0, (sim.t - sim.t0) / 3600000);
        menu = document.createElement('div');
        menu.className = 'gl-menu sp-fault-menu'; menu.setAttribute('role', 'menu');
        menu.innerHTML = '<div class="gl-menu-label">Injecter à J+' + Math.floor(atH / 24) + ' ' + fmtDate(sim.t).slice(11, 16) + '</div>'
          + Object.keys(FA).map(id => '<button type="button" role="menuitem" data-fault="' + id + '">' + esc(FA[id].charAt(0).toUpperCase() + FA[id].slice(1)) + '</button>').join('')
          + (sim.faults.length ? '<div class="gl-menu-sep"></div><button type="button" role="menuitem" data-fault="clear">' + (sim.faults.length > 1 ? 'Retirer les ' + sim.faults.length + ' pannes' : 'Retirer la panne') + '</button>' : '');
        // fixed to the viewport (the bottom panel of the Atelier is short and scrolls): below the button, or above it
        document.body.appendChild(menu);
        const r = btn.getBoundingClientRect(), mh = menu.offsetHeight, mw = menu.offsetWidth;
        const below = innerHeight - r.bottom - 8 >= mh;
        menu.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.left)) + 'px';
        menu.style.top = (below ? r.bottom + 4 : Math.max(8, r.top - mh - 4)) + 'px';
        const outside = ev => { if (menu && !menu.contains(ev.target) && ev.target !== btn) { menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); } };
        document.addEventListener('pointerdown', outside, true);
        btn.setAttribute('aria-expanded', 'true');
        const first = menu.querySelector('button'); if (first) first.focus();
        menu.addEventListener('keydown', ev => {
          const items = Array.from(menu.querySelectorAll('button')), i = items.indexOf(document.activeElement);
          if (ev.key === 'ArrowDown') { ev.preventDefault(); items[(i + 1) % items.length].focus(); }
          if (ev.key === 'ArrowUp') { ev.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
          if (ev.key === 'Escape') { ev.preventDefault(); menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
        });
        menu.addEventListener('click', ev => {
          const b = ev.target.closest('[data-fault]'); if (!b) return;
          const id = b.dataset.fault;
          if (id === 'clear') sim.clearFaults(); else {
            sim.addFault({ id, atH: Math.round(atH * 10) / 10 });
            if (root.GLToast) root.GLToast.show({ title: 'Panne injectée à J+' + Math.floor(atH / 24) + ' ' + fmtDate(sim.t0 + atH * 3600000).slice(11, 16), body: FA[id], state: 'info', undo: () => { const keep = sim.faults.filter(f => !(f.id === id && Math.abs(f.atH - Math.round(atH * 10) / 10) < 1e-6)); sim.setFaults(keep); } });
          }
          menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false');
        });
      });
      const off = sim.on(render);
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => draw()) : null;
      if (ro) ro.observe(canvas.parentNode);
      if (!sim.engine && !sim.error) sim.rebuild();
      render(); renderLabels(true);
      return {
        update() { render(); },
        resize() { draw(); },
        destroy() { off(); clearTimeout(labelTimer); if (ro) ro.disconnect(); if (menu) menu.remove(); el.innerHTML = ''; },
      };
    },
  });
})(typeof self !== 'undefined' ? self : this);
