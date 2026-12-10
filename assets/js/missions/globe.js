/* SenSpaceLab v7 — GLMissionsGlobe: the Globe view of the Salle des missions (lot E, agent E1). Plan §5.1 (Spline, NASA Eyes).
 * Absorbs the v6 js/pages/missions-explorer.js. One shared scene (GLScene, contract §8.1, lot A):
 *   - GaindéSat-1A on its real orbit (SGP4 on the published TLE, kind 'tle'), status « Mission terminée » ;
 *   - each imagined project on a circular orbit built from its own design (altitude chosen in the sheet, inclination
 *     computed by GLMission.ssoInclination) ; its orbital plane is indicative (no local time is chosen in the sheets) ;
 *   - your missions from the Atelier, when they carry an altitude ;
 *   - nothing for an orbit that is not published (1B, 1C-1D, constellation de sécurité, Ninki Nanka) : they are listed
 *     under « orbite non publiée », never drawn.
 * Labels: GaindéSat-1A always ; the other orbits show their short name on hover, focus or selection, full title in the
 * tooltip (GLScene labelMode 'hover', title). The mission in focus (ctx.current(), or a rail line under the pointer) is
 * selected: its label shows, the other orbits fall to 20 % (scene.select).
 * Hover: the scene shows the label ; click: the camera flies (1 200 ms, interruptible), then the sheet opens.
 *   GLMissionsGlobe.mount(el, ctx) -> { update(), flyTo(id) -> Promise<boolean>, select(id | null), has(id), pause(), resume(), destroy() }
 *   GLMissionsGlobe.orbitSpec(mission, index, count, env) -> { spec, opts } | null (pure, tested)
 *   GLMissionsGlobe.panelLayout(width, height) -> 'side' | 'under' (where the legend goes, pure)
 * Legend (pass S): a « Légende » button (aria-expanded) top right of the scene ; the panel sits beside or under the
 * scene, never on the Earth, closed by default (sessionStorage senspacelab.panels.missions-globe). mount() also returns legend(open?).
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  function short(m) { return m.short || (m.studio && m.studio.name ? m.studio.name.replace(/\s*\(.*\)$/, '') : m.title); }
  function orbitSpec(m, i, n, env) {
    env = env || root;
    if (m.id === 'gaindesat-1a' && m.player && m.player.source === 'tle') {
      if (!env.GL_TLES || !env.GL_TLES.length) return null;
      return { spec: { kind: 'tle', tles: env.GL_TLES }, opts: { status: 'ended', label: short(m), title: m.title, labelMode: 'always', track: false } };
    }
    if (m.group === 'agency' || m.status === 'announced' || m.status === 'real' || m.status === 'ended') return null;   // never drawn
    const o = m.status === 'mine' ? (m.variant && m.variant.orbit) : (m.design && m.design.orbit);
    if (!o || typeof o.hKm !== 'number' || o.hKm < 160 || o.hKm > 40000) return null;
    const M = env.GLMission;
    const inc = typeof o.incDeg === 'number' ? o.incDeg : (M && M.ssoInclination ? M.ssoInclination(o.hKm) : 97.6);
    const spec = { kind: 'circular', hKm: o.hKm, incDeg: inc, nSat: 1 };
    if (typeof o.ltanH === 'number') spec.ltanH = o.ltanH; else spec.raanDeg = Math.round((i * 360 / Math.max(1, n)) % 360);
    // short name on screen, full title in the tooltip and the accessible name ; shown only on hover, focus or selection
    // (eleven imagined orbits: always-on labels overlap). Only GaindéSat-1A keeps its label on screen.
    return { spec, opts: { status: m.status === 'mine' ? 'mine' : 'imagined', label: short(m), title: m.title, labelMode: 'hover', opacity: 0.6, track: false } };
  }

  /* The legend never lies on the Earth (pass S, rule 3): a « Légende » button in the top-right corner of the scene opens
   * a panel beside the scene (side, 300 px) when the view is wide enough, else under it ; the scene frame shrinks so the
   * engine reframes the whole Earth in the space left. Closed by default ; the student's choice is kept for the session
   * (sessionStorage senspacelab.panels.missions-globe = 'open' | 'closed'). */
  const PANEL_KEY = 'senspacelab.panels.missions-globe';
  const PANEL_W = 300;
  function readPref() { try { return root.sessionStorage.getItem(PANEL_KEY); } catch (e) { return null; } }
  function writePref(v) { try { root.sessionStorage.setItem(PANEL_KEY, v); } catch (e) { /* private mode */ } }
  /** 'side' when the scene keeps a frame wider than 0.75 x its height next to the panel, else 'under' (pure). */
  function panelLayout(w, h) { return w >= 640 && (w - PANEL_W) > 0.75 * h ? 'side' : 'under'; }

  function mount(el, ctx) {
    el.innerHTML = `<div class="mx-globe-scene" data-globe-scene></div>
      <button type="button" class="mx-gl-btn" data-gl-legend-btn aria-expanded="false" aria-controls="mx-gl-panel"><span class="mx-gl-i" aria-hidden="true">i</span>Légende</button>
      <aside class="mx-gl-panel" id="mx-gl-panel" data-surface="night" data-gl-legend aria-label="Légende du globe" data-scene-avoid hidden>
        <p class="mx-gl-title">Orbites</p>
        <ul class="mx-gl-keys">
          <li><svg width="28" height="10" aria-hidden="true"><line x1="1" x2="27" y1="5" y2="5" stroke="var(--n-real)" stroke-width="2" opacity=".6"/></svg>Mission terminée : orbite réelle, recalculée (SGP4) d’après les TLE publiés</li>
          <li><svg width="28" height="10" aria-hidden="true"><line x1="1" x2="27" y1="5" y2="5" stroke="var(--n-imagined)" stroke-width="2" stroke-dasharray="1.6 3"/></svg>Projet imaginé : altitude de la fiche, plan d’orbite indicatif</li>
          <li data-gl-mine hidden><svg width="28" height="10" aria-hidden="true"><line x1="1" x2="27" y1="5" y2="5" stroke="var(--n-mine)" stroke-width="2"/></svg>Conçue sur cet appareil</li>
        </ul>
        <p class="mx-gl-title">Orbite non publiée, rien n’est dessiné</p>
        <ul class="mx-gl-np" data-gl-np></ul>
        <p class="mx-gl-hint">Glisse pour tourner la Terre. Clique sur une orbite ou un nom : la caméra y vole, puis la fiche s’ouvre.</p>
      </aside>`;
    const host = el.querySelector('[data-globe-scene]'), npList = el.querySelector('[data-gl-np]');
    const btn = el.querySelector('[data-gl-legend-btn]'), panel = el.querySelector('[data-gl-legend]');
    let legendOpen = readPref() === 'open';
    function layout() { const r = el.getBoundingClientRect(); if (r.width) el.dataset.glLayout = panelLayout(r.width, r.height); }
    function setLegend(open, remember) {
      legendOpen = !!open;
      layout();
      panel.hidden = !legendOpen;
      el.dataset.glOpen = legendOpen ? '1' : '0';
      btn.setAttribute('aria-expanded', String(legendOpen));
      if (remember) writePref(legendOpen ? 'open' : 'closed');
    }
    btn.addEventListener('click', () => setLegend(!legendOpen, true));
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { setLegend(false, true); btn.focus(); } });
    const ro = root.ResizeObserver ? new root.ResizeObserver(layout) : null;
    if (ro) ro.observe(el);
    setLegend(legendOpen, false);
    let scene = null, drawn = new Set(), offs = [];
    if (root.GLScene && typeof root.GLScene.create === 'function') {
      try {
        scene = root.GLScene.create(host, { quality: 'auto', still: 'img/scenes/missions.webp', label: 'La Terre et les orbites des missions', zoom: true });
        scene.setEarth({ night: true, clouds: false, terminator: true, senegal: true, dakar: true });
        if (ctx.clock) scene.setTime(ctx.clock);
        offs.push(scene.on('pick', ev => {
          if (!ev || (ev.kind !== 'orbit' && ev.kind !== 'sat')) return;
          const id = String(ev.id);
          if (drawn.has(id)) ctx.pick(id);
        }));
      } catch (e) { scene = null; }
    }
    if (!scene) host.innerHTML = '<p class="mx-globe-none">La scène 3D n’a pas pu démarrer sur cet appareil. Les mêmes missions sont dans le Mur, le Tableau et le Registre (touche V).</p>';
    function update() {
      const ms = ctx.visible();
      const drawable = ms.filter(m => orbitSpec(m, 0, 1));
      const want = new Set();
      drawable.forEach((m, i) => {
        const s = orbitSpec(m, i, drawable.length); if (!s) return;
        want.add(m.id);
        if (scene) scene.setOrbit(m.id, s.spec, s.opts);
      });
      drawn.forEach(id => { if (!want.has(id) && scene) scene.removeOrbit(id); });
      drawn = want;
      const np = ms.filter(m => m.group === 'agency' && !m.infrastructure && !orbitSpec(m, 0, 1));
      npList.innerHTML = np.length ? np.map(m => `<li><button type="button" data-open="${esc(m.id)}">${esc(m.title)}</button> <span>${esc(m.label)}</span></li>`).join('') : '<li>Aucune pour ce filtre.</li>';
      el.querySelector('[data-gl-mine]').hidden = !ms.some(m => m.group === 'mine' && drawn.has(m.id));
      select(current());
    }
    const current = () => { const id = ctx.current ? ctx.current() : null; return id && drawn.has(id) ? id : null; };
    function select(id) { if (scene && scene.select) scene.select(id && drawn.has(id) ? id : null, { others: 0.2 }); }
    function onClick(e) { const b = e.target.closest('[data-open]'); if (b) ctx.open(b.dataset.open, b); }
    el.addEventListener('click', onClick);
    // a line of the rail under the pointer previews its orbit on the globe
    const railOver = e => { const a = e.target.closest && e.target.closest('.mx-ri[data-mission]'); if (a && drawn.has(a.dataset.mission)) select(a.dataset.mission); };
    const railOut = e => { const a = e.target.closest && e.target.closest('.mx-ri[data-mission]'); if (a && !(e.relatedTarget && a.contains(e.relatedTarget))) select(current()); };
    document.addEventListener('pointerover', railOver); document.addEventListener('pointerout', railOut);
    update();
    return {
      update,
      has: id => drawn.has(id),
      get scene() { return scene; },
      select,
      flyTo(id) {
        if (!scene || !drawn.has(id)) return Promise.resolve(false);
        select(id);
        return Promise.resolve(scene.flyTo({ orbit: id }, { ms: 1200 })).then(r => !r || r.done !== false, () => false);
      },
      home() { if (scene) { select(current()); scene.flyTo('earth', { ms: 900 }); } },
      pause() { if (scene) scene.pause(); },
      resume() { if (scene) scene.resume(); },
      legend(open) { if (open !== undefined) setLegend(open, true); return legendOpen; },
      destroy() { offs.forEach(f => f && f()); if (ro) ro.disconnect(); el.removeEventListener('click', onClick); document.removeEventListener('pointerover', railOver); document.removeEventListener('pointerout', railOut); if (scene) scene.dispose(); scene = null; el.innerHTML = ''; },
    };
  }
  root.GLMissionsGlobe = { mount, orbitSpec, short, panelLayout, PANEL_KEY };
  if (typeof module === 'object' && module.exports) module.exports = { orbitSpec, short, panelLayout, PANEL_KEY };
})(typeof window !== 'undefined' ? window : globalThis);
