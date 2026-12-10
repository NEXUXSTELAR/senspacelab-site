/* SenSpaceLab v7 — missions/scenes/satellite-need.js : « Faut-il un satellite ? » (TOOL, FEUX, LANGUE). Lot E, agent E3.
 * Plan §5.1 and J2 T2: the scene always shows both values, mean revisit and longest wait, both from
 * GLMission.constellationGaps (through GLMissionScenes.model.compute), and ends on the written answer.
 * Needs: GLPhysics, GLMission, GLOrbitGeo (LANGUE), missions/scenes.js, scenes/common.js ; GLScene optional. */
(function () {
  'use strict';
  const S = window.GLMissionScenes;
  if (!S || !S.ui) return;
  const { h, mark, srcMark, status, source, strip, scene: makeScene, later, reduced, fold, pill } = S.ui;
  const M = S.model;
  const T0 = Date.UTC(2025, 2, 21, 9, 0, 0);       // scene clock: spring equinox 2025 (illustration only)
  const MODE_LABEL = { plane: 'Un seul plan', raan: 'Un plan par satellite' };
  const DOMAIN = 'orbite circulaire, Terre sphérique, J2 seul ; aucun nuage compté';

  function mount(el, ctx) {
    const mission = ctx.mission || {};
    const cfg = M.needConfig(mission);
    const card = ctx.density === 'card';
    if (!cfg) { const p = h('p', { class: 'ms-empty', text: 'Cette scène ne concerne pas cette mission.' }); el.appendChild(p); return { destroy() { p.remove(); } }; }
    const P = window.GLPhysics, GM = window.GLMission;
    let alive = true, timer = null;
    const cache = new Map();
    const state = { N: cfg.steps[0], mode: cfg.modes[0] };
    const key = (N, mode) => mode + ':' + N;

    /* ------------------------------------------------ DOM */
    const stage = h('div', { class: 'ms-stage', 'data-surface': 'night' });
    const legend = h('p', { class: 'ms-legend' });   // pass S: in the « Données » section, no longer on the stage
    const segN = h('div', { class: 'gl-seg ms-seg', role: 'group', 'aria-label': 'Nombre de satellites' },
      cfg.steps.map(n => h('button', { type: 'button', 'data-n': n, 'aria-pressed': String(n === state.N), text: String(n), onclick: () => select(n, state.mode) })));
    const segMode = cfg.modes.length > 1 ? h('div', { class: 'gl-seg ms-seg', role: 'group', 'aria-label': 'Disposition des satellites' },
      cfg.modes.map(m => h('button', { type: 'button', 'data-mode': m, 'aria-pressed': String(m === state.mode), text: MODE_LABEL[m], onclick: () => select(state.N, m) }))) : null;
    const vMean = h('dd', { class: 'ms-big', 'data-out': 'mean' });
    const vMax = h('dd', { class: 'ms-big', 'data-out': 'max' });
    const vSub = h('p', { class: 'ms-sub', 'data-out': 'sub' });
    const verdict = h('p', { class: 'ms-verdict', 'data-out': 'verdict', 'aria-live': 'polite' });
    const stripHost = h('div', { class: 'ms-strip' });
    const play = h('button', { type: 'button', class: 'btn btn-line btn-sm', 'data-play': '', text: 'Ajouter des satellites un à un', onclick: climb });
    const answer = h('p', { class: 'ms-answer', 'data-answer': '' });
    answer.textContent = cfg.answer;

    const camLine = `${cfg.sensor} à ${M.fmtKm(cfg.hKm)}${mark(' (hypothèse)', { mark: 'H', note: 'Hypothèse de R4b reprise par la fiche de la mission.' })}&nbsp;: pixel au sol de `
      + mark(M.num(cfg.gsdM, 1) + ' m', { mark: 'C', fn: 'GLPhysics.gsd', args: [cfg.hKm, cfg.camera.pixelUm, cfg.camera.focalMm], test: 'tests/unit/physics.test.js' })
      + ', fauchée de ' + mark(M.fmtKm(cfg.swathKm), cfg.offNadirDeg
        ? { mark: 'C', fn: 'GLOrbitGeo.swathFromOffNadir', args: [cfg.hKm, cfg.offNadirDeg], test: 'tests/unit/orbitgeo.test.js', note: 'Bande accessible en dépointant de ±' + cfg.offNadirDeg + '°.' }
        : { mark: 'C', fn: 'GLMission.cameraInfo', args: [cfg.camera, cfg.hKm], test: 'tests/unit/mission.test.js' })
      + '. Cible&nbsp;: ' + cfg.target.name + '.';
    const reqText = cfg.req.days != null ? `revisite moyenne d’au plus ${cfg.req.days} jours` : `attente maximale d’au plus ${cfg.req.hours} h`;
    const ref = cfg.reference;
    const head = h('header', { class: 'ms-head' }, [
      h('h3', { class: 'ms-title', text: 'Faut-il un satellite ?' }), status(mission),
    ]);
    // pass S: on the panel, the question, the controls, the two values, the verdict and the answer ; the rest is folded
    const data = fold('Données et méthode', [
      h('p', { class: 'ms-hyp', html: camLine }),
      vSub, stripHost,
      card ? null : h('p', { class: 'ms-ref', html: `Référence gratuite : ${ref.name}, ${srcMark(ref.text, ref.src)}.` }),
      legend,
      card ? null : h('details', { class: 'ms-method' }, [
        h('summary', { text: 'Méthode et limites' }),
        h('p', { html: `Chaque valeur vient de <code>GLMission.constellationGaps</code> : les passages de ${'N'} satellites au-dessus de la cible sont simulés (orbite circulaire héliosynchrone, J2 seul), puis fusionnés. Une prise de vue compte quand la cible est dans la fauchée, c’est-à-dire quand le satellite est vu au-dessus de l’élévation donnée par <code>GLMission.elevationForSwath</code>. « Un plan par satellite » répartit les nœuds sur 180°.` }),
        h('p', { text: cfg.optical
          ? 'Capteur optique : seuls les passages de jour comptent (heure solaire locale entre 6 h et 18 h, nœud descendant à 10 h 30, hypothèse). Aucun nuage n’est compté : en saison des pluies, l’attente réelle est plus longue.'
          : 'Capteur thermique : il voit de jour comme de nuit, chaque passage compte. Aucun nuage n’est compté.' }),
        h('p', { text: 'La revisite moyenne est la moyenne des attentes entre deux prises de vue ; l’attente maximale est la plus longue. Avec peu de prises de vue dans la fenêtre simulée, ces deux valeurs restent des ordres de grandeur.' }),
        h('p', { html: 'Exigence de la fiche (' + cfg.req.id + ') : ' + reqText + '. Tests : <code>tests/unit/mission.test.js</code>, <code>tests/unit/missions-scenes.test.js</code>.' }),
      ]),
    ]);
    const panel = h('div', { class: 'ms-panel' }, [
      head,
      h('div', { class: 'ms-controls' }, [h('span', { class: 'ms-ctl-label', text: 'Satellites' }), segN].concat(segMode ? [h('span', { class: 'ms-ctl-label', text: 'Disposition' }), segMode] : [])),
      h('dl', { class: 'ms-out' }, [
        h('div', null, [h('dt', { text: 'Revisite moyenne' }), vMean]),
        h('div', null, [h('dt', { text: 'Attente maximale' }), vMax]),
      ]),
      verdict,
      h('div', { class: 'ms-actions' }, [play]),
      answer,
      data,
    ]);
    const root = h('figure', { class: 'ms ms-need', 'data-density': ctx.density, 'data-scene': 'faut-il-un-satellite', 'data-mission': cfg.id }, [
      h('div', { class: 'ms-stage-wrap' }, [stage, pill(mission)]), panel,
    ]);
    el.appendChild(root);

    /* ------------------------------------------------ 3D */
    const sc = makeScene(stage, `Constellation imaginée au-dessus de ${cfg.target.name}`);
    if (sc) {
      sc.setTime(T0); sc.rate(reduced() ? 0 : 600);
      sc.setEarth({ clouds: false, dakar: false });   // the target is the only place named on the globe
      sc.setStations([{ id: 'cible', lat: cfg.target.lat, lon: cfg.target.lon, label: cfg.target.name, kind: 'yagi', minElDeg: Math.round(GM.elevationForSwath(cfg.hKm, cfg.swathKm)) }]);
      sc.flyTo({ lat: 14, lon: -14 }, { ms: 0 });
    }
    function draw3d() {
      if (!sc) return;
      const inc = GM.ssoInclination(cfg.hKm);
      sc.setOrbit('need', { kind: 'circular', hKm: cfg.hKm, incDeg: inc, ltanH: M.LTAN_H, nSat: state.N, walker: state.mode === 'raan' ? { planes: state.N, phase: 0, type: 'star' } : { planes: 1 }, epoch: T0 },
        { status: 'imagined', label: `${state.N} ${state.N > 1 ? 'satellites' : 'satellite'}, ${state.mode === 'raan' && state.N > 1 ? state.N + ' plans' : 'un plan'}`, swathKm: cfg.swathKm, track: state.N <= 2, trail: state.N > 1 ? 0.15 : 1 });
      legend.textContent = `Projet imaginé · orbites calculées (circulaires, J2) · temps de la scène ${reduced() ? 'arrêté' : '×600'}`;
    }

    /* ------------------------------------------------ values */
    function result(N, mode) {
      const k = key(N, mode);
      if (!cache.has(k)) cache.set(k, M.compute(cfg, N, mode));
      return cache.get(k);
    }
    function markOf(r, pick, text) {
      return mark(text, { mark: 'C', fn: 'GLMission.constellationGaps', args: [r.query], test: cfg.optical ? 'tests/unit/missions-scenes.test.js' : 'tests/unit/mission.test.js', domain: DOMAIN,
        note: (pick === 'max' ? 'Attente maximale' : 'Attente moyenne') + ' entre deux prises de vue, sur ' + r.days + ' jours simulés au pas de ' + r.stepS + ' s' + (cfg.optical ? ', passages de jour seulement.' : '.') });
    }
    function render() {
      const busy = !cache.has(key(state.N, state.mode));
      root.toggleAttribute('data-busy', busy);
      [...segN.children].forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === state.N)));
      if (segMode) [...segMode.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)));
      if (busy) { vMean.textContent = 'calcul…'; vMax.textContent = 'calcul…'; return; }
      const r = result(state.N, state.mode);
      vMean.innerHTML = markOf(r, 'mean', M.fmtWait(r.meanGapH, { atLeast: r.censored }));
      vMax.innerHTML = markOf(r, 'max', M.fmtWait(r.maxGapH, { atLeast: r.censored }));
      vSub.textContent = `${r.count} prise${r.count > 1 ? 's' : ''} de vue possible${r.count > 1 ? 's' : ''} en ${r.days} jours simulés, ${state.N} satellite${state.N > 1 ? 's' : ''}${state.mode === 'raan' && state.N > 1 ? ' sur ' + state.N + ' plans' : state.N > 1 ? ' dans un seul plan' : ''}.`;
      strip(stripHost, { days: r.days, contacts: r.contacts, longest: r.longest, dense: card, label: `Frise de ${r.days} jours : chaque trait est une prise de vue possible, le cadre marque l’attente la plus longue.` });
      const ok = M.meets(cfg, r);
      verdict.dataset.verdict = ok ? 'ok' : 'ko';
      verdict.textContent = `Exigence ${cfg.req.id}, ${reqText} : ${ok ? 'tient' : 'ne tient pas'} avec ${state.N} satellite${state.N > 1 ? 's' : ''}.`;
      const last = state.N === cfg.steps[cfg.steps.length - 1];
      answer.classList.toggle('is-final', last);
    }
    function select(N, mode) {
      state.N = N; state.mode = mode;
      draw3d(); render();
      if (!cache.has(key(N, mode))) later(() => { if (!alive) return; result(N, mode); if (state.N === N && state.mode === mode) render(); idle(); }, 30);
    }
    // background: compute the other configurations one at a time, so a click is instant later
    function idle() {
      clearTimeout(timer);
      const todo = [];
      cfg.modes.forEach(m => cfg.steps.forEach(n => { if (!cache.has(key(n, m))) todo.push([n, m]); }));
      if (!todo.length) return;
      timer = later(() => { if (!alive) return; result(todo[0][0], todo[0][1]); render(); idle(); }, 120);
    }
    // « Ajouter des satellites un à un » : the stepper climbs to the last value, then the answer stays on screen
    let climbing = null;
    function climb() {
      if (climbing) { clearTimeout(climbing); climbing = null; play.textContent = 'Ajouter des satellites un à un'; return; }
      const steps = cfg.steps.slice(cfg.steps.indexOf(state.N) + 1);
      if (!steps.length) { select(cfg.steps[0], state.mode); return; }
      play.textContent = 'Arrêter';
      const next = () => {
        if (!alive) return;
        const n = steps.shift();
        if (n == null) { climbing = null; play.textContent = 'Recommencer'; answer.focus && answer.setAttribute('tabindex', '-1'); return; }
        state.N = n; draw3d(); render();
        later(() => { if (!alive) return; result(n, state.mode); render(); climbing = later(next, reduced() ? 0 : 900); }, 30);
      };
      if (reduced()) { state.N = cfg.steps[cfg.steps.length - 1]; select(state.N, state.mode); play.textContent = 'Recommencer'; return; }
      next();
    }

    select(state.N, state.mode);
    return {
      destroy() {
        alive = false; clearTimeout(timer); clearTimeout(climbing);
        if (sc) sc.dispose();
        root.remove();
      },
      _state: () => ({ N: state.N, mode: state.mode, cached: [...cache.keys()] }),
    };
  }
  S.register('faut-il-un-satellite', { mount });
})();
