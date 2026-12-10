/* SenSpaceLab v7 — missions/scenes.js : GLMissionScenes, the mission scenes (lot E, agent E3).
 * Contract (docs/v7/contrats-vague2.md, frozen):
 *   GLMissionScenes.has(sceneId) -> bool          // 'faut-il-un-satellite', 'trou-de-la-nuit', 'ndox-net'
 *   GLMissionScenes.mount(el, sceneId, { mission, density: 'card'|'full' }) -> { destroy() }
 * Extensions (safe to ignore): forMission(missionId) -> sceneId | null ; register(id, impl) (used by scenes/*.js) ;
 *   model : the pure computations below, also exported for Node (tests/unit/missions-scenes.test.js).
 *
 * Plan: docs/11_refonte_v7.md §5.1 « Scènes propres », §9.3 (3), J2 T1 and T2.
 * Every number a scene shows comes from GLMission.constellationGaps (tested engine, tests/unit/mission.test.js) or
 * from a dated source of GL_SOURCES. What this file adds is a small, tested post-processing:
 *   - the imaging opportunities of a camera are the contacts whose elevation is above GLMission.elevationForSwath
 *     (the target lies inside the swath) ;
 *   - an optical camera only sees by day: contacts are kept when the local solar time at the target lies between
 *     6 h and 18 h, for sun-synchronous planes whose descending node is at 10 h 30 (hypothesis H) ;
 *   - mean and longest wait are then recomputed from the kept contacts, exactly as constellationGaps does.
 * No calculated number is stored: the scenes compute when they are mounted.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(root, node);
  if (node) module.exports = api;
  else root.GLMissionScenes = api;
})(typeof self !== 'undefined' ? self : this, function (root, node) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const engine = () => (node ? require('../core/mission.js') : root.GLMission);
  const geo = () => (node ? require('../core/orbitgeo.js') : root.GLOrbitGeo);

  /* ---------------------------------------------------------- the three scenes and the missions they serve */
  const SCENES = {
    'faut-il-un-satellite': { title: 'Faut-il un satellite ?', missions: ['tool', 'feux', 'langue'] },
    'trou-de-la-nuit': { title: 'Le trou de la nuit', missions: ['fleuve'] },
    'ndox-net': { title: 'NDOX-NET, vue Architecture', missions: ['ndox-net'] },
  };
  function forMission(id) {
    for (const k of Object.keys(SCENES)) if (SCENES[k].missions.indexOf(id) >= 0) return k;
    return null;
  }

  /* ---------------------------------------------------------- local solar time in the frame of simulatePasses */
  /* simulatePasses puts the ascending node of plane 0 on the Greenwich meridian at t = 0 (raan0 = 0). For a
   * sun-synchronous plane the node follows the Sun, so the local time of the node is fixed: we choose the Sun's
   * longitude at t = 0 so that it is LTAN_H (22 h 30, descending node at 10 h 30, like most imaging satellites).
   * Sun longitude in the Earth-fixed frame: lonSun(t) = lonSun0 - (omegaE - sunRate) t ; sunRate = nodalRate of a
   * sun-synchronous orbit (the node turns with the Sun). */
  const LTAN_H = 22.5;
  const DAY_FROM_H = 6, DAY_TO_H = 18;
  function localSolarTimeH(lonDeg, tS, hKm) {
    const M = engine();
    const sunRate = M.nodalRate(hKm, M.ssoInclination(hKm));           // rad/s, = the Sun's mean motion
    const lonSun0 = -(LTAN_H - 12) * 15;                                // deg
    const lonSun = lonSun0 - (M.OMEGA_E - sunRate) * tS * R2D;
    const h = 12 + (lonDeg - lonSun) / 15;
    return ((h % 24) + 24) % 24;
  }
  const isDay = h => h >= DAY_FROM_H && h <= DAY_TO_H;

  /** Mean and longest wait (h) between consecutive contacts (s from t0), as GLMission.constellationGaps computes them. */
  function gapStats(contacts, totalS) {
    const gaps = [];
    for (let i = 1; i < contacts.length; i++) gaps.push(contacts[i].start - contacts[i - 1].end);
    const enough = gaps.length > 0;
    const maxS = enough ? Math.max.apply(null, gaps) : totalS, meanS = enough ? gaps.reduce((s, g) => s + g, 0) / gaps.length : totalS;
    let at = null;
    if (enough) { const k = gaps.indexOf(maxS); at = { from: contacts[k].end, to: contacts[k + 1].start }; }
    return { maxGapH: maxS / 3600, meanGapH: meanS / 3600, count: contacts.length, censored: !enough, longest: at };
  }

  /** Simulated window (days) and time step (s) of a configuration: wide enough to see several contacts, step small
   * enough not to miss the crossing of a narrow swath (about a third of the crossing time at the centre). */
  function windowFor(cfg, N) {
    const M = engine();
    const swath = cfg.swathKm || 0;
    const stepS = swath ? Math.max(1, Math.min(20, Math.floor(swath / 7.5 / 3))) : 20;
    if (!swath) return { days: cfg.days || 6, stepS };
    const one = M.revisitDays(cfg.hKm, swath, cfg.target.lat, cfg.optical ? 1 : 2);
    const days = Math.max(6, Math.min(cfg.maxDays || 120, Math.ceil(one * 6 / N)));
    return { days, stepS };
  }

  /**
   * One configuration: N satellites, 'plane' (one plane) or 'raan' (N planes, nodes dRaanDeg apart).
   * cfg: { hKm, target: { lat, lon, name }, swathKm? (camera), optical? (day only), minEl? (radio, default 10) }.
   * Returns { N, mode, dRaanDeg, maxGapH, meanGapH, contactsPerDay, contacts, days, stepS, minElDeg, censored, longest }.
   */
  function compute(cfg, N, mode, opts) {
    const M = engine();
    mode = mode || 'plane';
    const dRaanDeg = mode === 'raan' ? (opts && opts.dRaanDeg != null ? opts.dRaanDeg : (cfg.spreadDeg || 180) / N) : undefined;
    const w = opts && opts.days ? { days: opts.days, stepS: opts.stepS || 20 } : windowFor(cfg, N);
    const minEl = cfg.swathKm ? M.elevationForSwath(cfg.hKm, cfg.swathKm) : (cfg.minEl == null ? 10 : cfg.minEl);
    const q = { hKm: cfg.hKm, incDeg: cfg.incDeg == null ? null : cfg.incDeg, N, mode, targets: [{ lat: cfg.target.lat, lon: cfg.target.lon }], minEl, days: w.days, stepS: w.stepS };
    if (mode === 'raan') q.dRaanDeg = dRaanDeg;
    // optical camera: daytime contacts only, filtered by the engine itself (GLMission.constellationGaps { dayOnly },
    // same local-time frame: node at LTAN_H, day from DAY_FROM_H to DAY_TO_H)
    if (cfg.optical) q.dayOnly = { ltanH: LTAN_H, fromH: DAY_FROM_H, toH: DAY_TO_H };
    const raw = M.constellationGaps(q);
    const total = w.days * 86400;
    const contacts = raw.contacts, stats = gapStats(contacts, total);
    stats.maxGapH = raw.maxGapH; stats.meanGapH = raw.meanGapH;        // the engine's own values
    return Object.assign(stats, { N, mode, dRaanDeg, contactsPerDay: contacts.length / w.days, contacts, days: w.days, stepS: w.stepS, minElDeg: minEl, query: q });
  }

  /* ---------------------------------------------------------- « Faut-il un satellite ? » : hypotheses per mission */
  /* Inputs only (marked H on the page, from R4b §5.3, §8, §9.2 and the mission sheets of GL_MISSIONS). */
  const NEED = {
    tool: {
      sensor: 'Imageur optique 3U', camera: { pixelUm: 5.5, focalMm: 150, px: 4096 }, hKm: 550, optical: true,
      steps: [1, 2, 4, 8, 16], modes: ['plane'], req: { id: 'T-2', days: 2, what: 'revisite moyenne' },
      reference: { name: 'Sentinel-2', src: 'sentiwiki-s2', text: '10 m, retour tous les 5 jours avec deux satellites' },
      answer: 'Sentinel-2 fait déjà ce travail, gratuitement. La valeur est dans la vérité terrain.',
      why: 'Il faudrait une flotte entière pour approcher l’exigence, sans nuage, avec des pixels deux fois plus gros que ceux de Sentinel-2.',
    },
    feux: {
      sensor: 'Imageur thermique 6U', camera: { pixelUm: 17, focalMm: 51, px: 640 }, hKm: 500, optical: false,
      steps: [1, 4, 16, 49], modes: ['plane', 'raan'], req: { id: 'X-1', hours: 6, what: 'attente maximale' },
      reference: { name: 'MODIS', src: 'cse-feux', text: 'deux passages par jour et par satellite, suivis par le CSE' },
      answer: 'VIIRS et MODIS font déjà ce travail, gratuitement. La valeur est dans l’alerte qui arrive au village.',
      why: 'Dans un seul plan, l’attente maximale ne descend pas sous le trou de la nuit : ce sont les plans qui comptent, pas le nombre de satellites.',
    },
    langue: {
      sensor: 'Imageur multispectral 6U, dépointage de ±20°', camera: { pixelUm: 3.45, focalMm: 330, px: 4096 }, offNadirDeg: 20, hKm: 550, optical: true,
      steps: [1, 2, 4], modes: ['plane'], req: { id: 'C-2', days: 2, what: 'revisite moyenne' },
      reference: { name: 'Sentinel-2', src: 'sentiwiki-s2', text: '10 m, retour tous les 5 jours avec deux satellites' },
      answer: 'Discutable. Sentinel-2 et Landsat suivent déjà le trait de côte, gratuitement. Un satellite propre n’apporterait que l’image juste après une tempête.',
      why: 'Le dépointage rapproche les visites, mais il faut plusieurs satellites et une radio en bande S pour descendre les images.',
    },
  };
  const DEFAULT_TARGET = { tool: { name: 'Kaolack', lat: 14.15, lon: -16.07 }, feux: { name: 'Tambacounda', lat: 13.77, lon: -13.67 }, langue: { name: 'Langue de Barbarie', lat: 15.92, lon: -16.5 } };

  /** Full configuration of the scene for a mission object (or id). */
  function needConfig(mission) {
    const id = typeof mission === 'string' ? mission : mission && mission.id;
    const base = NEED[id];
    if (!base) return null;
    const M = engine();
    const og = mission && mission.steps && mission.steps.orbitGround;
    const t = (og && og.targets && og.targets[0]) || DEFAULT_TARGET[id];
    const hKm = (og && og.orbit && og.orbit.hKm) || base.hKm;
    const cam = M.cameraInfo(base.camera, hKm);
    let swathKm = cam.swathKm;
    if (base.offNadirDeg) { const s = geo().swathFromOffNadir(hKm, base.offNadirDeg); if (s) swathKm = s; }
    const reqs = mission && mission.steps && mission.steps.requirements && mission.steps.requirements.list;
    const r = reqs && reqs.find(x => x.id === base.req.id);
    const req = Object.assign({}, base.req);
    if (r && r.target != null) { if (/jour/.test(r.unit || '')) req.days = r.target; else if (r.unit === 'h') req.hours = r.target; }
    return Object.assign({}, base, { id, hKm, target: { name: t.name, lat: t.lat, lon: t.lon }, gsdM: cam.gsdM, imageSwathKm: cam.swathKm, swathKm, req });
  }
  /** Does a result meet the requirement of the scene? */
  function meets(cfg, res) {
    if (!res || res.censored) return false;
    if (cfg.req.days != null) return res.meanGapH / 24 <= cfg.req.days;
    if (cfg.req.hours != null) return res.maxGapH <= cfg.req.hours;
    return false;
  }

  /* ---------------------------------------------------------- « Le trou de la nuit » : FLEUVE */
  /** Configurations of FLEUVE from its sheet (steps.orbitGround.constellation), each computed by constellationGaps. */
  function nightConfigs(mission) {
    const list = (mission && mission.steps && mission.steps.orbitGround && mission.steps.orbitGround.constellation) || [];
    return list.filter(c => c && c.targets && c.targets.length === 1).map(c => ({
      key: c.key, label: c.label, hKm: c.hKm, incDeg: c.incDeg, N: c.N, mode: c.mode || 'plane', dRaanDeg: c.dRaanDeg,
      target: { name: c.targets[0].name, lat: c.targets[0].lat, lon: c.targets[0].lon }, minEl: c.minEl == null ? 10 : c.minEl, retained: !!c.retained,
    }));
  }
  function nightCompute(c) {
    const M = engine();
    const q = { hKm: c.hKm, incDeg: c.incDeg, N: c.N, mode: c.mode, targets: [{ lat: c.target.lat, lon: c.target.lon }], minEl: c.minEl };
    if (c.mode === 'raan') q.dRaanDeg = c.dRaanDeg;
    const r = M.constellationGaps(q);
    const days = 6;                                   // the engine's default window
    const st = gapStats(r.contacts, days * 86400);
    return { maxGapH: r.maxGapH, meanGapH: r.meanGapH, contactsPerDay: r.contactsPerDay, contacts: r.contacts, days, longest: st.longest, query: q };
  }

  /* ---------------------------------------------------------- formatting (French typography) */
  const NB = ' ', NBSP = ' ';
  function num(x, d) { return Number(x).toFixed(d).replace('.', ','); }
  /** Wait in hours below 48 h, else in days. */
  function fmtWait(h, opts) {
    if (!isFinite(h)) return '—';
    const pre = opts && opts.atLeast ? 'plus de' + NBSP : '';
    if (h < 48) return pre + num(h, h < 10 ? 1 : 0) + NB + 'h';
    const d = h / 24;
    return pre + num(d, d < 10 ? 1 : 0) + NB + 'jours';
  }
  function fmtKm(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NBSP + 'km'; }

  const model = { SCENES, NEED, LTAN_H, DAY_FROM_H, DAY_TO_H, forMission, localSolarTimeH, isDay, gapStats, windowFor, compute, needConfig, meets, nightConfigs, nightCompute, fmtWait, fmtKm, num };

  /* ---------------------------------------------------------- browser registry */
  const impls = {};
  function register(id, impl) { impls[id] = impl; }
  function has(id) { return Object.prototype.hasOwnProperty.call(SCENES, id); }
  function findMission(m) {
    if (m && typeof m === 'object') return m;
    const all = root.GL_MISSIONS && root.GL_MISSIONS.missions;
    return (all && all.find(x => x.id === m)) || (m ? { id: m } : null);
  }
  function mount(el, id, opts) {
    if (!el) throw new Error('GLMissionScenes.mount: element missing');
    opts = Object.assign({ density: 'full' }, opts || {});
    const mission = findMission(opts.mission || (SCENES[id] && SCENES[id].missions[0]));
    const impl = impls[id];
    el.classList.add('ms-host');
    if (!has(id) || !impl) {
      const p = document.createElement('p'); p.className = 'ms-empty';
      p.textContent = has(id) ? 'Cette scène n’est pas chargée sur cette page.' : 'Scène inconnue.';
      el.appendChild(p);
      return { destroy() { p.remove(); el.classList.remove('ms-host'); } };
    }
    const inst = impl.mount(el, { mission, density: opts.density === 'card' ? 'card' : 'full', model });
    return { destroy() { try { inst && inst.destroy && inst.destroy(); } finally { el.classList.remove('ms-host'); } } };
  }

  return { has, mount, register, forMission, model };
});
