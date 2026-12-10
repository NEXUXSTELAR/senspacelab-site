/* SenSpaceLab — the profile kept on this device (GLProfile). docs/v7/contrats.md §6.
 * localStorage 'senspacelab.profile.v1' = {
 *   v: 1, depth: 'decouverte' | 'lycee' | 'ingenieur', motion: 'system' | 'reduced' | 'full', name: '',
 *   lastVisit: ISO date of the current visit day, prevVisit: ISO date of the previous visit day (for "Depuis ta dernière visite"),
 *   resume: { title, url } (last tool page), audience: 'college' | 'lycee' | 'etudiant' | 'enseignant' | 'ingenieur' | 'curieux' | null }
 * Applies html[data-depth] and html[data-motion] (the inline script of layout.html does it before paint).
 */
(function (root) {
  'use strict';
  const KEY = 'senspacelab.profile.v1';
  const DEPTHS = ['decouverte', 'lycee', 'ingenieur'];
  const MOTIONS = ['system', 'reduced', 'full'];
  const listeners = new Set();
  const read = () => { try { const p = JSON.parse(localStorage.getItem(KEY) || 'null'); return p && typeof p === 'object' ? p : {}; } catch (e) { return {}; } };
  let p = Object.assign({ v: 1, depth: 'lycee', motion: 'system', name: '', lastVisit: null, prevVisit: null, resume: null, audience: null }, read());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* private mode */ } };
  const html = document.documentElement;
  function systemReduced() { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function apply() {
    html.dataset.depth = DEPTHS.includes(p.depth) ? p.depth : 'lycee';
    html.dataset.motion = p.motion === 'reduced' || p.motion === 'full' ? p.motion : (systemReduced() ? 'reduced' : 'full');
  }
  function set(key, value) {
    if (key === 'depth' && !DEPTHS.includes(value)) return false;
    if (key === 'motion' && !MOTIONS.includes(value)) return false;
    p[key] = value; save(); apply();
    listeners.forEach(fn => fn(key, value, Object.assign({}, p)));
    return true;
  }
  // one visit per day: keep the previous day for "Depuis ta dernière visite"
  (function visit() {
    const today = new Date().toISOString().slice(0, 10);
    if (p.lastVisit !== today) { p.prevVisit = p.lastVisit || null; p.lastVisit = today; save(); }
  })();
  apply();
  if (root.matchMedia) { const mq = root.matchMedia('(prefers-reduced-motion: reduce)'); const onMq = () => { if (p.motion === 'system') { apply(); listeners.forEach(fn => fn('motion', 'system', Object.assign({}, p))); } }; if (mq.addEventListener) mq.addEventListener('change', onMq); }
  root.addEventListener('storage', e => { if (e.key === KEY) { p = Object.assign(p, read()); apply(); listeners.forEach(fn => fn('*', null, Object.assign({}, p))); } });

  root.GLProfile = {
    KEY, DEPTHS, MOTIONS,
    get(key) { return key ? p[key] : Object.assign({}, p); },
    set,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reducedMotion: () => html.dataset.motion === 'reduced',
  };
})(window);
