/* SenSpaceLab — class mode (veillee.html, Peer Instruction) and lesson plans (prof.html): pure logic, no DOM.
 * Vote tallies, percentages, histogram geometry, countdown timer, step machine, session storage format,
 * AZERTY-safe reading of the class keys (digits by e.code), and the order of the cards of a lesson plan.
 * Classic <script> (window.GLVeillee) and CommonJS for tests/unit/veillee.test.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLVeillee = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** The seven steps of a session, in order. */
  const STEPS = Object.freeze(['question', 'vote1', 'debat', 'vote2', 'revelation', 'histogramme', 'pourquoi']);
  const MAX_HANDS = 300;          // more than any class; guards against typos (e.g. 4000)
  const DEBATE_MS = 2 * 60 * 1000; // pair discussion, Mazur's Peer Instruction
  const STORE_KEY = 'senspacelab.veillee';
  const HISTORY_MAX = 60;

  /** Page URL for an embedded simulation: adds embed=1 to the query, before any #fragment. */
  function embedUrl(src) {
    const s = String(src || '');
    const hashAt = s.indexOf('#');
    const base = hashAt < 0 ? s : s.slice(0, hashAt);
    const hash = hashAt < 0 ? '' : s.slice(hashAt);
    if (/[?&]embed=1(&|$)/.test(base)) return s;
    const sep = base.indexOf('?') < 0 ? '?' : (/[?&]$/.test(base) ? '' : '&');
    return base + sep + 'embed=1' + hash;
  }

  /** A number of raised hands: whole, 0..MAX_HANDS. Anything unreadable is 0. */
  function clampCount(n) {
    const x = Math.round(Number(n));
    if (!Number.isFinite(x) || x < 0) return 0;
    return Math.min(MAX_HANDS, x);
  }

  /** Whole percentages that add up to exactly 100 (largest remainder method). All zero if the total is 0. */
  function roundPercents(counts) {
    const c = counts.map(clampCount);
    const total = c.reduce((a, b) => a + b, 0);
    if (!total) return c.map(() => 0);
    const raw = c.map(v => v * 100 / total);
    const out = raw.map(Math.floor);
    let left = 100 - out.reduce((a, b) => a + b, 0);
    const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
    return out;
  }

  /** { counts, total, pct } for one vote. */
  function tally(counts) {
    const c = (counts || []).map(clampCount);
    return { counts: c, total: c.reduce((a, b) => a + b, 0), pct: roundPercents(c) };
  }

  /** Share of the right answer before and after the discussion, in whole percent (null if nobody voted). */
  function shift(v1, v2, ok) {
    const a = tally(v1), b = tally(v2);
    const before = a.total ? a.pct[ok] : null; // same rounding as the histogram labels
    const after = b.total ? b.pct[ok] : null;
    return { before, after, delta: before === null || after === null ? null : after - before };
  }

  /** Histogram geometry: for each answer, a bar for vote 1 and a bar for vote 2, scaled on 0-100 %. */
  function histogram(v1, v2, opt) {
    const o = Object.assign({ w: 720, h: 360, padL: 56, padR: 16, padT: 28, padB: 64, gap: 10 }, opt || {});
    const a = tally(v1), b = tally(v2);
    const n = Math.max(a.counts.length, b.counts.length);
    const plotW = o.w - o.padL - o.padR, plotH = o.h - o.padT - o.padB;
    const groupW = plotW / n;
    const barW = Math.max(4, (groupW - 3 * o.gap) / 2);
    const y0 = o.padT + plotH;
    const bars = [];
    for (let i = 0; i < n; i++) {
      const gx = o.padL + i * groupW + o.gap;
      [[1, a], [2, b]].forEach(([round, t], k) => {
        const pct = t.total ? (t.counts[i] || 0) * 100 / t.total : 0;
        const h = plotH * pct / 100;
        bars.push({ answer: i, round, x: gx + k * (barW + o.gap), y: y0 - h, w: barW, h, pct: t.pct[i] || 0, count: t.counts[i] || 0 });
      });
    }
    const ticks = [0, 25, 50, 75, 100].map(p => ({ pct: p, y: y0 - plotH * p / 100 }));
    const groups = Array.from({ length: n }, (_, i) => ({ answer: i, cx: o.padL + (i + 0.5) * groupW }));
    return { w: o.w, h: o.h, x0: o.padL, x1: o.w - o.padR, y0, yTop: o.padT, bars, ticks, groups, totals: [a.total, b.total] };
  }

  /** "m:ss", rounding up so that the display shows 0:00 only when the time is really over. */
  function fmtClock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  /** Countdown with pause. Time is injected (now in ms) so the object stays pure and testable. */
  function createTimer(durationMs) {
    const t = { duration: durationMs, left: durationMs, startedAt: null };
    t.running = () => t.startedAt !== null;
    t.remaining = now => Math.max(0, t.startedAt === null ? t.left : t.left - (now - t.startedAt));
    t.done = now => t.remaining(now) <= 0;
    t.start = now => { if (t.startedAt === null && t.left > 0) t.startedAt = now; return t; };
    t.pause = now => { if (t.startedAt !== null) { t.left = t.remaining(now); t.startedAt = null; } return t; };
    t.toggle = now => (t.running() ? t.pause(now) : t.start(now));
    t.reset = () => { t.left = t.duration; t.startedAt = null; return t; };
    t.add = (ms, now) => { const r = t.remaining(now); t.left = Math.max(0, r + ms); if (t.startedAt !== null) t.startedAt = now; return t; };
    t.toJSON = () => ({ duration: t.duration, left: t.left, startedAt: t.startedAt });
    t.restore = (j, now) => {
      if (!j) return t;
      t.duration = j.duration || t.duration; t.left = Number.isFinite(j.left) ? j.left : t.duration;
      // after a reload (power cut, closed tab) the timer is paused where it was
      t.left = j.startedAt != null ? Math.max(0, t.left - Math.max(0, now - j.startedAt)) : t.left; t.startedAt = null;
      return t;
    };
    return t;
  }

  /** Step index moves, clamped to the seven steps. */
  const stepIndex = name => Math.max(0, STEPS.indexOf(name));
  const moveStep = (name, d) => STEPS[Math.min(STEPS.length - 1, Math.max(0, stepIndex(name) + d))];

  /** A new session for a défi. */
  function newSession(defiId, now) {
    return { id: 's' + now.toString(36), defi: defiId, started: now, updated: now, step: 'question', active: 0,
      v1: [0, 0, 0], v2: [0, 0, 0], timer: null, why: false, done: false };
  }

  /** Read the stored data, never throwing: { current, history }. */
  function parseStore(text) {
    let d = null;
    try { d = JSON.parse(text); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = {};
    const okSession = s => s && typeof s === 'object' && typeof s.defi === 'string' && Array.isArray(s.v1) && Array.isArray(s.v2);
    const fix = s => Object.assign({}, s, { v1: [0, 1, 2].map(i => clampCount(s.v1[i])), v2: [0, 1, 2].map(i => clampCount(s.v2[i])), step: STEPS.includes(s.step) ? s.step : 'question' });
    return {
      current: okSession(d.current) ? fix(d.current) : null,
      history: Array.isArray(d.history) ? d.history.filter(okSession).map(fix).slice(0, HISTORY_MAX) : [],
    };
  }

  /** Put a session at the head of the history (replacing an older copy of itself), capped in length. */
  function pushHistory(history, s) {
    const rest = (history || []).filter(h => h.id !== s.id);
    const entry = { id: s.id, defi: s.defi, started: s.started, updated: s.updated, v1: s.v1.slice(), v2: s.v2.slice(), step: s.step, why: !!s.why, done: !!s.done };
    return [entry].concat(rest).slice(0, HISTORY_MAX);
  }

  /** A session is worth keeping in the history once someone has voted. */
  const hasVotes = s => tally(s.v1).total + tally(s.v2).total > 0;

  /* ------------------------------------------------------------ keys (plan §3.4: letters by e.key, digits by e.code) */
  /** What a keydown means in class mode, or null. Works on any { key, code, ctrlKey, metaKey, altKey }.
   * AZERTY: the top-row key "&" has code Digit1 and votes for answer 1, with or without Shift. */
  function keyAction(e) {
    if (!e || e.ctrlKey || e.metaKey || e.altKey) return null;
    const code = String(e.code || ''), key = String(e.key || '');
    const d = /^(?:Digit|Numpad)([1-3])$/.exec(code);
    if (d) return { type: 'vote', answer: +d[1] - 1 };
    if (!code && /^[1-3]$/.test(key)) return { type: 'vote', answer: +key - 1 };   // virtual keyboards without a code
    if (code === 'NumpadAdd') return { type: 'more' };
    if (code === 'NumpadSubtract') return { type: 'less' };
    switch (key.toLowerCase()) {
      case 'f': return { type: 'fullscreen' };
      case 't': return { type: 'debate' };
      case 'r': return { type: 'reveal' };
      case 'p': return { type: 'pause' };
      case 'arrowright': case 'pagedown': return { type: 'next' };
      case 'arrowleft': case 'pageup': return { type: 'prev' };
      case '+': return { type: 'more' };
      case '-': case '−': return { type: 'less' };
      default: return null;
    }
  }

  /* ------------------------------------------------------------ lesson plan (prof.html): cards the teacher reorders */
  /** Card kinds of the 55-minute loop: what the class does at each step. */
  const PLAN_KIND = Object.freeze({ accroche: 'discussion', pari: 'question', essai: 'instrument', confrontation: 'discussion', pourquoi: 'question', chezNous: 'discussion', rappel: 'question' });

  /** A stored plan made valid against the known card keys: unknown keys dropped, missing keys appended in default order. */
  function planNormalize(state, keys) {
    const s = state && typeof state === 'object' ? state : {};
    const seen = new Set();
    const order = (Array.isArray(s.order) ? s.order : []).filter(k => keys.includes(k) && !seen.has(k) && seen.add(k));
    keys.forEach(k => { if (!seen.has(k)) order.push(k); });
    const off = (Array.isArray(s.off) ? s.off : []).filter((k, i, a) => keys.includes(k) && a.indexOf(k) === i);
    return { order, off };
  }

  /** Move a card to a place (clamped). Returns a new array. */
  function planMoveTo(order, key, index) {
    const i = order.indexOf(key);
    const out = order.slice();
    if (i < 0) return out;
    const j = Math.min(order.length - 1, Math.max(0, Math.round(index)));
    out.splice(i, 1);
    out.splice(j, 0, key);
    return out;
  }
  /** Move a card by delta places (clamped). */
  const planMove = (order, key, delta) => (order.indexOf(key) < 0 ? order.slice() : planMoveTo(order, key, order.indexOf(key) + delta));

  /** Start and end minute of each card kept in the plan, and the total. minutes: { key: min }. */
  function planTimes(plan, minutes) {
    let t = 0;
    const steps = [];
    plan.order.forEach(k => {
      if (plan.off.includes(k)) return;
      const m = Math.max(0, Number(minutes[k]) || 0);
      steps.push({ key: k, start: t, end: t + m, min: m });
      t += m;
    });
    return { total: t, steps };
  }
  const samePlan = (a, b) => a.order.join() === b.order.join() && a.off.slice().sort().join() === b.off.slice().sort().join();

  return { STEPS, MAX_HANDS, DEBATE_MS, STORE_KEY, HISTORY_MAX, embedUrl, clampCount, roundPercents, tally, shift, histogram,
    fmtClock, createTimer, stepIndex, moveStep, newSession, parseStore, pushHistory, hasVotes,
    keyAction, PLAN_KIND, planNormalize, planMove, planMoveTo, planTimes, samePlan };
});
