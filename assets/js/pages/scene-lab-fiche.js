/* SenSpaceLab v7 — bench page of the mission sheet (lot E, agent E2). Internal, not linked.
 *   scene-lab-fiche.html?m=fleuve&d=recit|dossier&s=1..8   one sheet (GLMissionSheet)
 *   scene-lab-fiche.html?cmp=fleuve,gaal,gaindesat-1a      comparison (GLMissionCompare)
 * The address follows the sheet (history.replaceState), as missions.html does with &lecture= and &etape=.
 */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const stage = document.querySelector('[data-fb-stage]'), pick = document.querySelector('[data-fb-pick]');
  const list = (window.GL_MISSIONS && window.GL_MISSIONS.missions) || [];
  let current = null;
  const setQ = (k, v) => { const u = new URLSearchParams(location.search); if (v == null) u.delete(k); else u.set(k, v); history.replaceState(null, '', '?' + u.toString()); };

  pick.innerHTML = list.map(m => `<option value="${m.id}">${m.title} · ${m.label}</option>`).join('');
  function openSheet(id) {
    if (current) current.destroy();
    stage.classList.remove('is-compare');
    pick.value = id;
    current = window.GLMissionSheet.mount(stage, id, {
      reading: q.get('d') || undefined, step: +q.get('s') || 1,
      onStep: n => setQ('s', n), onReading: r => setQ('d', r),
      onCompare: mid => openCompare([mid, mid === 'fleuve' ? 'gaal' : 'fleuve']),
    });
    window.__sheet = current;
  }
  function openCompare(ids) {
    if (current) current.destroy();
    stage.classList.add('is-compare');
    setQ('cmp', ids.join(','));
    current = window.GLMissionCompare.mount(stage, ids, { onChange: x => setQ('cmp', x.join(',')), onClose: () => { setQ('cmp', null); openSheet(ids[0] || 'fleuve'); } });
    window.__compare = current;
  }
  pick.addEventListener('change', () => { setQ('cmp', null); setQ('m', pick.value); setQ('s', null); openSheet(pick.value); });
  if (q.get('cmp')) openCompare(q.get('cmp').split(',').filter(Boolean));
  else openSheet(q.get('m') || 'fleuve');
})();
