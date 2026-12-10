/* SenSpaceLab — pure engine of the guided practicals (TP guidés). No DOM, no Math.random.
 * UMD: window.GLTP in the browser, module.exports in Node. Tests: tests/unit/tp.test.js
 *
 * A TP (data/tps.js) has variants (college, lycee, terminale); a variant is a list of steps:
 *   intro | measure (rows recorded from the simulation) | question (number or choice, checked with a tolerance) | conclusion.
 * The run of one student on one variant is a plain object kept in localStorage under senspacelab.tp.v1:
 *   { v: 1, tp, niv, step, rows: [{…values}], answers: { <stepId>: { tries, ok, value, shown } }, started, updated, finished }
 * The teacher's class grid (tp-suivi.html) lives in senspacelab.tp.suivi.v1 (suivi* functions below).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLTP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KEY = 'senspacelab.tp.v1';
  const SUIVI_KEY = 'senspacelab.tp.suivi.v1';
  const LEVELS = [
    { id: 'college', label: 'Collège', long: 'Collège (4e-3e)' },
    { id: 'lycee', label: 'Lycée', long: 'Lycée (2nde-1re)' },
    { id: 'terminale', label: 'Terminale S', long: 'Terminale S' },
  ];
  const MAX_ROWS = 20;

  /* ------------------------------------------------------------------ numbers in French */
  const NF = {};
  const nf = d => NF[d] || (NF[d] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  /** French number with d decimals; non-breaking spaces as thousands separator (plain U+00A0, safe in SVG and print). */
  function fmt(x, d = 0) {
    if (x == null || !isFinite(x)) return '—';
    return nf(d).format(x).replace(/ /g, ' ').replace(/-/g, '−');
  }

  /** Parses what a student types: « 7,7 », « 35 786 », « 9,9e-5 », « 9,9 × 10^-5 », « 9.9x10-5 », « −3 ». null if unreadable. */
  function parseNumber(s) {
    if (typeof s === 'number') return isFinite(s) ? s : null;
    if (s == null) return null;
    let t = String(s).trim().replace(/[    ]+(?=\d)/g, '').replace(/\s+/g, ' ').replace(/[−–]/g, '-');
    t = t.replace(/\s*(km\/s|km|m|s|min|h|w|wh|db|°|%|µs|us)\.?$/i, '').trim();
    if (!t) return null;
    let m = /^([+-]?\d+(?:[.,]\d+)?|[+-]?[.,]\d+)\s*(?:[x×*·]\s*10\s*\^?\s*([+-]?\d+))?$/i.exec(t);
    if (m) {
      const base = parseFloat(m[1].replace(',', '.'));
      const v = m[2] != null ? base * Math.pow(10, +m[2]) : base;
      return isFinite(v) ? v : null;
    }
    m = /^([+-]?\d+(?:[.,]\d+)?)\s*e\s*([+-]?\d+)$/i.exec(t);
    if (m) { const v = parseFloat(m[1].replace(',', '.') + 'e' + m[2]); return isFinite(v) ? v : null; }
    return null;
  }

  /** Is `got` within the tolerance of `want`? expect: { value, tol } (absolute) or { value, rel } (relative, 0.02 = 2 %). */
  function within(got, expect) {
    if (got == null || !isFinite(got) || !expect || !isFinite(expect.value)) return false;
    const tol = expect.rel != null ? Math.abs(expect.value) * expect.rel : (expect.tol || 0);
    return Math.abs(got - expect.value) <= tol + 1e-12;
  }
  /** Bounds [lo, hi] accepted by an expectation (for the teacher's answer key). */
  function bounds(expect) {
    const tol = expect.rel != null ? Math.abs(expect.value) * expect.rel : (expect.tol || 0);
    return [expect.value - tol, expect.value + tol];
  }

  /** Checks a numeric answer. Returns { ok, value, reason: 'empty' | 'unreadable' | 'low' | 'high' | 'ok' }. */
  function checkNumber(input, expect) {
    if (input == null || String(input).trim() === '') return { ok: false, value: null, reason: 'empty' };
    const v = parseNumber(input);
    if (v == null) return { ok: false, value: null, reason: 'unreadable' };
    if (within(v, expect)) return { ok: true, value: v, reason: 'ok' };
    return { ok: false, value: v, reason: v < expect.value ? 'low' : 'high' };
  }
  /** Checks a choice (index). */
  function checkChoice(i, answer) {
    if (i == null || i === '' || isNaN(+i)) return { ok: false, value: null, reason: 'empty' };
    return { ok: +i === +answer, value: +i, reason: +i === +answer ? 'ok' : 'wrong' };
  }

  /* ------------------------------------------------------------------ rows of measurements */
  /** Adds a row; a row whose `key` value equals an existing one (to eps, relative) replaces it. Returns { rows, replaced, index }. */
  function recordRow(rows, row, key, eps = 1e-6) {
    const out = (rows || []).slice();
    if (key) {
      const same = out.findIndex(r => {
        const a = r[key], b = row[key];
        if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
        return a === b;
      });
      if (same >= 0) { out[same] = row; return { rows: out, replaced: true, index: same }; }
    }
    out.push(row);
    while (out.length > MAX_ROWS) out.shift();
    return { rows: out, replaced: false, index: out.length - 1 };
  }
  function removeRow(rows, i) { const out = (rows || []).slice(); if (i >= 0 && i < out.length) out.splice(i, 1); return out; }

  /** Progress of a measure step. spec: { need, filter?(row, rows) -> bool, done?(rows) -> { ok, msg } }.
   * Returns { count, need, ok, msg }: count = rows that pass the filter. */
  function measureStatus(spec, rows) {
    const all = rows || [];
    const good = spec.filter ? all.filter(r => spec.filter(r, all)) : all;
    const need = spec.need || 1;
    if (good.length < need) return { count: good.length, need, ok: false, msg: null };
    if (spec.done) { const d = spec.done(good, all) || {}; return { count: good.length, need, ok: !!d.ok, msg: d.msg || null }; }
    return { count: good.length, need, ok: true, msg: null };
  }

  /* ------------------------------------------------------------------ runs */
  function newRun(tp, niv, now) {
    const t = new Date(now == null ? 0 : now).toISOString();
    return { v: 1, tp: String(tp), niv: String(niv), step: 0, rows: [], answers: {}, started: t, updated: t, finished: null };
  }
  const runKey = (tp, niv) => `${tp}:${niv}`;

  /** Can the student go past this step? measure: its status is ok; question: answered right or answer shown. */
  function canAdvance(step, run) {
    if (!step) return false;
    if (step.kind === 'measure') return measureStatus(step.measure || {}, run.rows).ok;
    if (step.kind === 'question') { const a = run.answers[step.id]; return !!(a && (a.ok || a.shown)); }
    return true;
  }
  /** Records an attempt on a question step. Returns the new answer record. */
  function answer(run, stepId, result) {
    const prev = run.answers[stepId] || { tries: 0, ok: false, value: null, shown: false };
    if (prev.ok) return prev;
    const rec = { tries: prev.tries + 1, ok: !!result.ok, value: result.value, shown: prev.shown };
    run.answers[stepId] = rec;
    return rec;
  }
  function reveal(run, stepId) {
    const prev = run.answers[stepId] || { tries: 0, ok: false, value: null, shown: false };
    run.answers[stepId] = Object.assign({}, prev, { shown: true });
    return run.answers[stepId];
  }
  /** Moves to step i (bounded). Going forward is only allowed through steps that canAdvance. */
  function goTo(variant, run, i) {
    const n = variant.steps.length;
    let target = Math.max(0, Math.min(n - 1, i | 0));
    if (target > run.step) for (let k = run.step; k < target; k++) if (!canAdvance(variant.steps[k], run)) { target = k; break; }
    run.step = target;
    return target;
  }
  /** Score: 2 points per question right at the first try, 1 after more tries, 0 if the answer was shown.
   * { points, max, questions, right, note20 } (note20 rounded to the half point). */
  function score(variant, run) {
    const qs = variant.steps.filter(s => s.kind === 'question');
    let points = 0, right = 0;
    qs.forEach(q => { const a = run.answers[q.id]; if (a && a.ok && !a.shown) { right++; points += a.tries <= 1 ? 2 : 1; } });
    const max = qs.length * 2;
    return { points, max, questions: qs.length, right, note20: max ? Math.round(points / max * 40) / 2 : null };
  }
  /** 'nouveau' | 'en-cours' | 'termine' */
  function statusOf(run) {
    if (!run) return 'nouveau';
    if (run.finished) return 'termine';
    return (run.step > 0 || (run.rows && run.rows.length) || Object.keys(run.answers || {}).length) ? 'en-cours' : 'nouveau';
  }

  /* ------------------------------------------------------------------ storage (pure on strings) */
  function cleanRun(r) {
    if (!r || typeof r !== 'object' || typeof r.tp !== 'string' || typeof r.niv !== 'string') return null;
    const rows = Array.isArray(r.rows) ? r.rows.filter(x => x && typeof x === 'object').slice(-MAX_ROWS) : [];
    const answers = {};
    if (r.answers && typeof r.answers === 'object') Object.keys(r.answers).forEach(k => {
      const a = r.answers[k]; if (!a || typeof a !== 'object') return;
      answers[k] = { tries: Math.max(0, +a.tries || 0), ok: !!a.ok, value: a.value == null ? null : a.value, shown: !!a.shown };
    });
    return { v: 1, tp: r.tp, niv: r.niv, step: Math.max(0, +r.step || 0), rows, answers, started: r.started || null, updated: r.updated || null, finished: r.finished || null, name: typeof r.name === 'string' ? r.name.slice(0, 40) : undefined };
  }
  /** Parses the stored JSON; never throws. { v: 1, runs: { 'tp:niv': run }, last } */
  function parseStore(s) {
    let o = null; try { o = JSON.parse(s || 'null'); } catch (e) { o = null; }
    const out = { v: 1, runs: {}, last: null };
    if (!o || typeof o !== 'object' || !o.runs || typeof o.runs !== 'object') return out;
    Object.keys(o.runs).forEach(k => { const r = cleanRun(o.runs[k]); if (r && k === runKey(r.tp, r.niv)) out.runs[k] = r; });
    if (typeof o.last === 'string' && out.runs[o.last]) out.last = o.last;
    return out;
  }
  function putRun(store, run, now) {
    const s = { v: 1, runs: Object.assign({}, store.runs), last: runKey(run.tp, run.niv) };
    run.updated = new Date(now == null ? 0 : now).toISOString();
    s.runs[runKey(run.tp, run.niv)] = run;
    return s;
  }

  /* ------------------------------------------------------------------ fits and graph */
  /** Least squares y = a x + b. { a, b, r2, n } or null with fewer than 2 distinct x. */
  function linearFit(pts) {
    const p = (pts || []).filter(q => isFinite(q.x) && isFinite(q.y));
    const n = p.length; if (n < 2) return null;
    const mx = p.reduce((s, q) => s + q.x, 0) / n, my = p.reduce((s, q) => s + q.y, 0) / n;
    let sxx = 0, sxy = 0, syy = 0;
    p.forEach(q => { sxx += (q.x - mx) ** 2; sxy += (q.x - mx) * (q.y - my); syy += (q.y - my) ** 2; });
    if (sxx === 0) return null;
    const a = sxy / sxx, b = my - a * mx;
    return { a, b, r2: syy === 0 ? 1 : (sxy * sxy) / (sxx * syy), n };
  }
  /** Least squares through the origin y = a x. { a, r2, n } or null. */
  function originFit(pts) {
    const p = (pts || []).filter(q => isFinite(q.x) && isFinite(q.y));
    if (p.length < 2) return null;
    const sxx = p.reduce((s, q) => s + q.x * q.x, 0), sxy = p.reduce((s, q) => s + q.x * q.y, 0);
    if (sxx === 0) return null;
    const a = sxy / sxx, my = p.reduce((s, q) => s + q.y, 0) / p.length;
    const ssr = p.reduce((s, q) => s + (q.y - a * q.x) ** 2, 0), sst = p.reduce((s, q) => s + (q.y - my) ** 2, 0);
    return { a, r2: sst === 0 ? 1 : Math.max(0, 1 - ssr / sst), n: p.length };
  }
  /** Round ticks covering [min, max] with about n intervals: { min, max, step, ticks, dec }. */
  function niceTicks(min, max, n = 5) {
    if (!isFinite(min) || !isFinite(max)) { min = 0; max = 1; }
    if (min === max) { const d = Math.abs(min) || 1; min -= d / 2; max += d / 2; }
    if (min > max) { const t = min; min = max; max = t; }
    const raw = (max - min) / Math.max(1, n), mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag, step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    const lo = Math.floor(min / step + 1e-9) * step, hi = Math.ceil(max / step - 1e-9) * step;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
    const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9) + (step / mag === 2.5 ? 1 : 0));
    return { min: lo, max: hi, step, ticks, dec };
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** SVG string of a measurement graph (no library). opts:
   *  { points: [{ x, y, label? }], xLabel, yLabel, fit: 'linear' | 'origin' | null, blank (grid only, for the printed sheet),
   *    w = 320, h = 220, xRange: [min, max], yRange: [min, max] (forced ranges, e.g. the expected ones on paper),
   *    title (accessible name), fitLabel (text under the plot, e.g. « pente »), fitDec }
   *  Returns { svg, fit } (fit = the fitted line or null). Styling through classes (css/tp.css): tp-g-*. */
  function graphSVG(opts) {
    const o = Object.assign({ w: 320, h: 220, points: [], fit: null, blank: false }, opts || {});
    const pts = o.blank ? [] : (o.points || []).filter(p => isFinite(p.x) && isFinite(p.y));
    const L = 52, R = 12, T = 24, B = 40, W = o.w, H = o.h, pw = W - L - R, ph = H - T - B;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const xr = o.xRange || (xs.length ? [Math.min(...xs, o.fit === 'origin' ? 0 : Infinity), Math.max(...xs)] : [0, 1]);
    const yr = o.yRange || (ys.length ? [Math.min(...ys, o.fit === 'origin' ? 0 : Infinity), Math.max(...ys)] : [0, 1]);
    const tx = niceTicks(xr[0], xr[1], 5), ty = niceTicks(yr[0], yr[1], 4);
    const X = v => L + (v - tx.min) / (tx.max - tx.min) * pw, Y = v => T + ph - (v - ty.min) / (ty.max - ty.min) * ph;
    const f = n => n.toFixed(1);
    let s = `<svg class="tp-g" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.title || ((o.yLabel || '') + ' en fonction de ' + (o.xLabel || '')))}">`;
    // grid: every tick, plus a finer grid on paper
    if (o.blank) {
      const fx = tx.step / 5, fy = ty.step / 5;
      for (let v = tx.min; v <= tx.max + fx / 2; v += fx) s += `<line class="tp-g-fine" x1="${f(X(v))}" x2="${f(X(v))}" y1="${T}" y2="${T + ph}"/>`;
      for (let v = ty.min; v <= ty.max + fy / 2; v += fy) s += `<line class="tp-g-fine" x1="${L}" x2="${L + pw}" y1="${f(Y(v))}" y2="${f(Y(v))}"/>`;
    }
    tx.ticks.forEach(v => { s += `<line class="tp-g-grid" x1="${f(X(v))}" x2="${f(X(v))}" y1="${T}" y2="${T + ph}"/><text class="tp-g-tick" x="${f(X(v))}" y="${T + ph + 14}" text-anchor="middle">${esc(fmt(v, tx.dec))}</text>`; });
    ty.ticks.forEach(v => { s += `<line class="tp-g-grid" x1="${L}" x2="${L + pw}" y1="${f(Y(v))}" y2="${f(Y(v))}"/><text class="tp-g-tick" x="${L - 6}" y="${f(Y(v) + 4)}" text-anchor="end">${esc(fmt(v, ty.dec))}</text>`; });
    s += `<line class="tp-g-axis" x1="${L}" x2="${L + pw}" y1="${T + ph}" y2="${T + ph}"/><line class="tp-g-axis" x1="${L}" x2="${L}" y1="${T}" y2="${T + ph}"/>`;
    s += `<text class="tp-g-label" x="${L + pw}" y="${H - 6}" text-anchor="end">${esc(o.xLabel || '')}</text>`;
    s += `<text class="tp-g-label" x="4" y="13" text-anchor="start">${esc(o.yLabel || '')}</text>`;
    let fit = null;
    if (!o.blank && o.fit && pts.length >= 2) {
      fit = o.fit === 'origin' ? originFit(pts) : linearFit(pts);
      if (fit) {
        const b = o.fit === 'origin' ? 0 : fit.b;
        const x0 = o.fit === 'origin' ? Math.max(tx.min, 0) : tx.min, x1 = tx.max;
        // clip the line to the plot box
        const yAt = x => fit.a * x + b;
        const seg = [];
        [[x0, yAt(x0)], [x1, yAt(x1)]].forEach(p => seg.push(p));
        const clipY = ([x, y], other) => {
          if (y >= ty.min && y <= ty.max) return [x, y];
          const yc = y > ty.max ? ty.max : ty.min; const xc = fit.a ? (yc - b) / fit.a : x; return [Math.max(tx.min, Math.min(tx.max, xc)), yc];
        };
        const a0 = clipY(seg[0], seg[1]), a1 = clipY(seg[1], seg[0]);
        s += `<line class="tp-g-fit" x1="${f(X(a0[0]))}" y1="${f(Y(a0[1]))}" x2="${f(X(a1[0]))}" y2="${f(Y(a1[1]))}"/>`;
      }
    }
    pts.forEach((p, i) => { s += `<circle class="tp-g-pt${p.hl ? ' is-last' : ''}" cx="${f(X(p.x))}" cy="${f(Y(p.y))}" r="4"><title>${esc(p.label || `${fmt(p.x, 2)} ; ${fmt(p.y, 2)}`)}</title></circle>`; });
    s += '</svg>';
    return { svg: s, fit, xTicks: tx, yTicks: ty };
  }

  /* ------------------------------------------------------------------ teacher's class grid */
  const STATUTS = ['a-faire', 'en-cours', 'termine', 'absent'];
  const STATUT_LABEL = { 'a-faire': 'à faire', 'en-cours': 'en cours', termine: 'terminé', absent: 'absent' };
  function suiviNew() { return { v: 1, classe: '', date: '', eleves: [], tps: [], cells: {} }; }
  function suiviParse(s) {
    let o = null; try { o = JSON.parse(s || 'null'); } catch (e) { o = null; }
    const g = suiviNew();
    if (!o || typeof o !== 'object') return g;
    g.classe = typeof o.classe === 'string' ? o.classe.slice(0, 60) : '';
    g.date = typeof o.date === 'string' ? o.date.slice(0, 20) : '';
    const ids = new Set();
    (Array.isArray(o.eleves) ? o.eleves : []).forEach(e => { if (e && typeof e.id === 'string' && typeof e.nom === 'string' && !ids.has(e.id) && g.eleves.length < 80) { ids.add(e.id); g.eleves.push({ id: e.id, nom: e.nom.slice(0, 60) }); } });
    g.tps = (Array.isArray(o.tps) ? o.tps : []).filter(t => typeof t === 'string' && /^[\w-]+:[\w-]+$/.test(t)).slice(0, 24);
    if (o.cells && typeof o.cells === 'object') Object.keys(o.cells).forEach(k => {
      const c = o.cells[k], [eid, tk] = k.split('|');
      if (!c || !ids.has(eid) || !g.tps.includes(tk)) return;
      g.cells[k] = { statut: STATUTS.includes(c.statut) ? c.statut : 'a-faire', note: typeof c.note === 'string' ? c.note.slice(0, 8) : '' };
    });
    return g;
  }
  /** Adds a student (trimmed, non-empty, not twice the same name). Ids are counters, never random. */
  function suiviAddEleve(g, nom) {
    const n = String(nom || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!n || g.eleves.some(e => e.nom.toLowerCase() === n.toLowerCase())) return null;
    let k = g.eleves.length + 1; while (g.eleves.some(e => e.id === 'e' + k)) k++;
    const e = { id: 'e' + k, nom: n }; g.eleves.push(e); return e;
  }
  function suiviRemoveEleve(g, id) {
    g.eleves = g.eleves.filter(e => e.id !== id);
    Object.keys(g.cells).forEach(k => { if (k.split('|')[0] === id) delete g.cells[k]; });
  }
  function suiviToggleTp(g, tk, on) {
    const has = g.tps.includes(tk);
    if (on && !has) g.tps.push(tk);
    if (!on && has) { g.tps = g.tps.filter(t => t !== tk); Object.keys(g.cells).forEach(k => { if (k.split('|')[1] === tk) delete g.cells[k]; }); }
  }
  function suiviCell(g, eid, tk) { return g.cells[eid + '|' + tk] || { statut: 'a-faire', note: '' }; }
  function suiviSet(g, eid, tk, patch) {
    const c = Object.assign({}, suiviCell(g, eid, tk), patch);
    if (!STATUTS.includes(c.statut)) c.statut = 'a-faire';
    c.note = String(c.note == null ? '' : c.note).slice(0, 8);
    g.cells[eid + '|' + tk] = c; return c;
  }
  const suiviNext = s => STATUTS[(STATUTS.indexOf(s) + 1) % STATUTS.length];
  /** Counts per TP: { a-faire, en-cours, termine, absent, moyenne (of the numeric notes, or null) } */
  function suiviStats(g, tk) {
    const out = { 'a-faire': 0, 'en-cours': 0, termine: 0, absent: 0, moyenne: null };
    const notes = [];
    g.eleves.forEach(e => { const c = suiviCell(g, e.id, tk); out[c.statut]++; const n = parseNumber(c.note); if (n != null) notes.push(n); });
    if (notes.length) out.moyenne = notes.reduce((a, b) => a + b, 0) / notes.length;
    return out;
  }
  /** CSV (semicolon, French spreadsheet) of the grid. titles: { 'tp:niv': 'Titre' } */
  function suiviCSV(g, titles) {
    const q = v => { const t = String(v == null ? '' : v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const head = ['Élève'].concat(g.tps.flatMap(t => [(titles && titles[t]) || t, 'note']));
    const lines = [head.map(q).join(';')];
    g.eleves.forEach(e => lines.push([e.nom].concat(g.tps.flatMap(t => { const c = suiviCell(g, e.id, t); return [STATUT_LABEL[c.statut], c.note]; })).map(q).join(';')));
    return lines.join('\r\n');
  }

  return {
    KEY, SUIVI_KEY, LEVELS, MAX_ROWS, fmt, parseNumber, within, bounds, checkNumber, checkChoice,
    recordRow, removeRow, measureStatus, newRun, runKey, canAdvance, answer, reveal, goTo, score, statusOf,
    parseStore, putRun, cleanRun, linearFit, originFit, niceTicks, graphSVG, esc,
    STATUTS, STATUT_LABEL, suiviNew, suiviParse, suiviAddEleve, suiviRemoveEleve, suiviToggleTp, suiviCell, suiviSet, suiviNext, suiviStats, suiviCSV,
  };
});
