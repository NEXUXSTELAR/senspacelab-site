/* SenSpaceLab v7 — scene-lab-scenes.js : internal bench of the mission scenes (lot E, agent E3), not linked.
 * Address: scene-lab-scenes.html?s=faut-il-un-satellite|trou-de-la-nuit|ndox-net&m=<mission id>&d=full|card */
(function () {
  'use strict';
  const qs = new URLSearchParams(location.search);
  const host = document.querySelector('[data-host]');
  let cur = { s: qs.get('s') || 'trou-de-la-nuit', m: qs.get('m') || 'fleuve', d: qs.get('d') === 'card' ? 'card' : 'full' }, inst = null;
  function show() {
    if (inst) inst.destroy();
    host.textContent = '';
    const box = document.createElement('div');
    if (cur.d === 'card') box.className = 'sls-card';
    host.appendChild(box);
    inst = GLMissionScenes.mount(box, cur.s, { mission: cur.m, density: cur.d });
    window.__scene = inst;
    document.querySelectorAll('[data-pick] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === cur.s && b.dataset.m === cur.m)));
    document.querySelectorAll('[data-density] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.d === cur.d)));
    const u = new URL(location.href); u.searchParams.set('s', cur.s); u.searchParams.set('m', cur.m); u.searchParams.set('d', cur.d);
    history.replaceState(null, '', u);
  }
  document.querySelectorAll('[data-pick] button').forEach(b => b.addEventListener('click', () => { cur.s = b.dataset.s; cur.m = b.dataset.m; show(); }));
  document.querySelectorAll('[data-density] button').forEach(b => b.addEventListener('click', () => { cur.d = b.dataset.d; show(); }));
  show();
})();
