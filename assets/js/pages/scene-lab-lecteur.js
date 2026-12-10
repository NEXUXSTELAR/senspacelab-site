/* SenSpaceLab — bench page of the mission Player (scene-lab-lecteur.html, internal, not linked).
 * ?only=mini|full|sim|1b|small|still shows one case; ?at=<ISO date> starts there (paused) ; ?paused=1 does not autoplay.
 * ?shift=-0.1 raises the Earth (view.shiftY of the home page) ; ?fleuve=1 adds the imagined FLEUVE orbit as on the home
 * page (used by tools/render-stills.js for home.webp and home-phone.webp).
 * window.__players exposes the mounted players to the e2e tests and to tools/render-stills.js. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const only = q.get('only'), at = q.get('at'), paused = q.get('paused') === '1' || !!at;
  const shift = q.get('shift') != null ? +q.get('shift') : null, fleuve = q.get('fleuve') === '1';
  if (only) {
    document.documentElement.classList.add('lb-only');
    const c = document.querySelector(`[data-case="${only}"]`); if (c) c.classList.add('is-on');
  }
  const players = window.__players = {};
  const opts = {
    mini: { density: 'mini', mission: 'gaindesat-1a', others: ['GaindéSat-1B · annoncé · orbite non publiée'], link: { href: 'missions.html?m=gaindesat-1a', label: 'Voir les 523 jours' } },
    full: { density: 'full', mission: 'gaindesat-1a' },
    sim: { density: 'sim', mission: 'gaindesat-1a' },
    '1b': { density: 'full', mission: 'gaindesat-1b' },
    small: { density: 'mini', mission: 'gaindesat-1a' },
    still: { density: 'mini', mission: 'gaindesat-1a', others: ['GaindéSat-1B · annoncé · orbite non publiée'], still: false },
  };
  document.querySelectorAll('[data-player]').forEach(host => {
    const id = host.dataset.player;
    if (only && id !== only) return;
    const o = Object.assign({}, opts[id]);
    if (at) o.start = at;
    if (paused) o.autoplay = false;
    if (shift != null && isFinite(shift)) o.view = { shiftY: shift };
    const p = players[id] = window.GLPlayer.mount(host, o);
    if (fleuve && p.scene && window.GLMission && GLMission.PRESETS && GLMission.PRESETS.fleuve) {
      const ob = GLMission.PRESETS.fleuve.orbit;
      p.scene.setOrbit('fleuve', { kind: 'circular', hKm: ob.hKm, incDeg: ob.incDeg || GLMission.ssoInclination(ob.hKm), ltanH: 10.5, nSat: 1 }, { status: 'imagined', track: false, trail: 1, label: 'FLEUVE · Projet imaginé' });
    }
  });
})();
