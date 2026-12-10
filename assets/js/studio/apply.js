/* SenSpaceLab v7 — address parameters of the Atelier (GLStudioApply). Contract §6.3 and §11, plan §5.2 « Entrées ».
 * Classic <script> (window.GLStudioApply) and CommonJS (tests/unit/apply.test.js). Pure: the page passes location.search.
 *
 *   atelier.html?t=<template>                 open a template (blank, fleuve, gaindesat-1a…)
 *   atelier.html?m=<id>&v=<A..D>              open a mission of this device, on a variant
 *   &apply=<path>:<value>[,<path>:<value>]    values from a lesson; a list is written with « | » (ground.stations:dakar|ziguinchor);
 *                                             bounded by GLStudioModel.PARAMS, refused whole if one path is unknown or out of bounds
 *   &<path>=<value>                           same, one value (GLOpenMission.send without open mission: ?t=blank&orbit.hKm=600)
 *   &lecon=<code>&why=<text>                  where the values come from (the decision is recorded with the mission)
 *   ?ex=<exercise> ?from=<page> ?inbox=1 ?vue=plan|3d|carte|liaison ?mode=guide|ingenieur ?embed=1&demo=altitude
 *
 *   GLStudioApply.parse(search, GLStudioModel) -> { t, m, v, ex, from, vue, mode, inbox, embed, demo, lesson, why,
 *                                                   apply: [{ path, value, field }], error: null | 'message' }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLStudioApply = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VIEWS = ['plan', '3d', 'carte', 'liaison'];
  const RESERVED = new Set(['t', 'm', 'v', 'apply', 'ex', 'from', 'vue', 'mode', 'inbox', 'embed', 'demo', 'static', 'projector', 'lecon', 'why', 'e', 'l']);
  function params(search) {
    const out = [];
    const s = String(search || '').replace(/^\?/, '');
    if (!s) return out;
    for (const part of s.split('&')) {
      if (!part) continue;
      const i = part.indexOf('=');
      const dec = x => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch (e) { return x; } };
      out.push([dec(i < 0 ? part : part.slice(0, i)), i < 0 ? '' : dec(part.slice(i + 1))]);
    }
    return out;
  }
  function parse(search, S) {
    const q = params(search), one = k => { const p = q.find(x => x[0] === k); return p ? p[1] : null; };
    const r = {
      t: one('t') || null, m: one('m') || null, ex: one('ex') || null, from: one('from') || null,
      v: /^[A-D]$/i.test(one('v') || '') ? one('v').toUpperCase() : null,
      vue: VIEWS.includes((one('vue') || '').toLowerCase()) ? one('vue').toLowerCase() : null,
      mode: one('mode') === 'guide' || one('mode') === 'ingenieur' ? one('mode') : null,
      inbox: one('inbox') === '1', embed: one('embed') === '1', demo: one('demo') || null,
      lesson: one('lecon') || null, why: one('why') || null,
      apply: [], error: null,
    };
    // apply=path:value pairs, plus loose path=value pairs naming a known parameter
    const chunks = [];
    for (const [k, val] of q) {
      if (k === 'apply' && val) chunks.push(val);
      else if (!RESERVED.has(k) && S && S.paramKey(k)) chunks.push(k + ':' + val);
    }
    if (chunks.length && S) {
      try {
        // a lesson link may carry its own reference first (« <leçon>.<décision> », plan §5.2): kept as the lesson, not a path
        const text = chunks.join(',').split(',').filter(p => {
          if (p.includes(':')) return true;
          if (/^[A-E]\d+\.[\w-]+$/.test(p.trim()) && !r.lesson) { r.lesson = p.trim().split('.')[0]; return false; }
          return true;
        }).join(',');
        const list = S.applyQuery(text);
        const seen = new Map();
        for (const it of list) seen.set(it.path, it);   // the last value of a path wins
        r.apply = Array.from(seen.values());
      } catch (e) { r.error = e.message; r.apply = []; }
    }
    return r;
  }
  /** href of the Atelier for a mission and a variant, keeping nothing else. */
  const href = (id, v) => 'atelier.html?m=' + encodeURIComponent(id) + (v ? '&v=' + v : '');
  return { parse, params, href, VIEWS };
});
