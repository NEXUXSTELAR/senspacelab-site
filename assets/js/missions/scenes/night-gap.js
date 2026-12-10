/* SenSpaceLab v7 — missions/scenes/night-gap.js : « Le trou de la nuit » (FLEUVE). Lot E, agent E3.
 * One satellite against four planes: the waits between two readings at Bakel, computed when the scene is mounted
 * by GLMission.constellationGaps on the configurations of the FLEUVE sheet (steps.orbitGround.constellation).
 * Both values are always shown: longest wait and mean wait (plan §5.1, J2 T2). */
(function () {
  'use strict';
  const S = window.GLMissionScenes;
  if (!S || !S.ui) return;
  const { h, mark, status, strip, scene: makeScene, later, reduced, fold, pill } = S.ui;
  const M = S.model;
  const T0 = Date.UTC(2025, 2, 21, 9, 0, 0);
  const SHORT = { n1: '1 satellite', 'n4-plane': '4 dans un plan', 'n2-plans': '2 plans', 'n4-plans': '4 plans' };
  const DOMAIN = 'orbite circulaire, Terre sphérique, J2 seul ; élévation minimale de 10°';
  const SHOW_DAYS = 3;

  function mount(el, ctx) {
    const mission = ctx.mission || {};
    const card = ctx.density === 'card';
    const GM = window.GLMission;
    const all = M.nightConfigs(mission);
    if (!all.length) { const p = h('p', { class: 'ms-empty', text: 'Cette scène a besoin des configurations de FLEUVE.' }); el.appendChild(p); return { destroy() { p.remove(); } }; }
    const configs = card ? all.filter(c => c.key === 'n1' || c.retained) : all;
    const req = ((mission.steps && mission.steps.requirements && mission.steps.requirements.list) || []).find(r => r.check === 'maxGapH') || { id: 'F-1', target: 6, goal: 3, unit: 'h' };
    const res = new Map();
    let alive = true, sel = configs[0].key, timer = null;

    const stage = h('div', { class: 'ms-stage', 'data-surface': 'night' });
    const legend = h('p', { class: 'ms-legend' });
    const seg = h('div', { class: 'gl-seg ms-seg', role: 'group', 'aria-label': 'Constellation' },
      configs.map(c => h('button', { type: 'button', 'data-key': c.key, 'aria-pressed': String(c.key === sel), title: c.label, text: SHORT[c.key] || c.label, onclick: () => select(c.key) })));
    const vMax = h('dd', { class: 'ms-big', 'data-out': 'max' });
    const vMean = h('dd', { class: 'ms-big', 'data-out': 'mean' });
    const vSub = h('p', { class: 'ms-sub', 'data-out': 'sub' });
    const verdict = h('p', { class: 'ms-verdict', 'data-out': 'verdict', 'aria-live': 'polite' });
    const stripHost = h('div', { class: 'ms-strip' });
    const bars = h('div', { class: 'ms-bars', role: 'img' });
    const target = configs[0].target;
    const answer = h('p', { class: 'ms-answer is-final', text: 'Ajouter des satellites dans le même plan ne comble pas le trou de la nuit. Il faut des plans d’heures locales différentes.' });
    // pass S: on the panel, the question, the configurations, the two values, the verdict and the answer ; the rest is folded
    const data = fold('Données et méthode', [
      h('p', { class: 'ms-hyp', html: `Attente entre deux relevés reçus d’une station du fleuve à ${target.name}, élévation minimale de 10°, orbite héliosynchrone à ${M.fmtKm(configs[0].hKm)}${mark(' (choix de la fiche)', { mark: 'H', note: 'Choix d’ingénierie de la fiche FLEUVE.' })}.` }),
      vSub, stripHost,
      card ? null : bars,
      legend,
      card ? null : h('details', { class: 'ms-method' }, [
        h('summary', { text: 'Méthode et limites' }),
        h('p', { html: 'Valeurs calculées à l’ouverture de la scène par <code>GLMission.constellationGaps</code> (6 jours simulés au pas de 20 s, passages de N satellites fusionnés), avec les configurations de la fiche FLEUVE. Les valeurs de référence du plan (un satellite, quatre dans un plan, quatre plans) sont rejouées par <code>tests/unit/mission.test.js</code>.' }),
        h('p', { text: 'Une orbite héliosynchrone repasse toujours aux mêmes heures locales : vers 10 h 30 et vers 22 h 30 ici. Entre les deux, la station attend. Des plans écartés de 45° décalent l’heure de passage de 3 h chacun. Les bandes sombres de la frise sont la nuit à la station (heure solaire locale).' }),
        h('p', { text: 'L’attente du passage n’est qu’une partie du délai d’alerte : il faut y ajouter le stockage à bord, la réception, le traitement et la diffusion (étape Opérations de la fiche).' }),
      ]),
    ]);
    const panel = h('div', { class: 'ms-panel' }, [
      h('header', { class: 'ms-head' }, [h('h3', { class: 'ms-title', text: 'Le trou de la nuit' }), status(mission)]),
      h('div', { class: 'ms-controls' }, [h('span', { class: 'ms-ctl-label', text: 'Constellation' }), seg]),
      h('dl', { class: 'ms-out' }, [
        h('div', null, [h('dt', { text: 'Attente maximale' }), vMax]),
        h('div', null, [h('dt', { text: 'Attente moyenne' }), vMean]),
      ]),
      verdict,
      answer,
      data,
    ]);
    const root = h('figure', { class: 'ms ms-night-gap', 'data-density': ctx.density, 'data-scene': 'trou-de-la-nuit', 'data-mission': mission.id || 'fleuve' }, [
      h('div', { class: 'ms-stage-wrap' }, [stage, pill(mission)]), panel,
    ]);
    el.appendChild(root);

    const sc = makeScene(stage, `Orbites de FLEUVE et la station de ${target.name}`);
    if (sc) {
      sc.setTime(T0); sc.rate(reduced() ? 0 : 600);
      sc.setEarth({ clouds: false, dakar: false });   // the target is the only place named on the globe
      sc.setStations([{ id: 'station', lat: target.lat, lon: target.lon, label: target.name, kind: 'yagi', minElDeg: 10 }]);
      sc.flyTo({ lat: 14, lon: -14 }, { ms: 0 });
    }
    let drawn = [];
    function draw3d(c) {
      if (!sc) return;
      drawn.forEach(id => sc.removeOrbit(id)); drawn = [];
      const inc = c.incDeg == null ? GM.ssoInclination(c.hKm) : c.incDeg;
      if (c.mode === 'raan') {
        for (let k = 0; k < c.N; k++) {
          const id = 'plan' + k, lt = M.LTAN_H + k * c.dRaanDeg / 15;
          sc.setOrbit(id, { kind: 'circular', hKm: c.hKm, incDeg: inc, ltanH: lt % 24, epoch: T0, u0Deg: k * 90 }, { status: 'imagined', label: 'Plan ' + (k + 1), track: false, trail: 0.4, footprint: k === 0 });
          drawn.push(id);
        }
      } else {
        sc.setOrbit('plan0', { kind: 'circular', hKm: c.hKm, incDeg: inc, ltanH: M.LTAN_H, nSat: c.N, walker: { planes: 1 }, epoch: T0 }, { status: 'imagined', label: c.N > 1 ? c.N + ' satellites, un plan' : '1 satellite', track: c.N === 1, trail: c.N > 1 ? 0.25 : 1, footprint: true });
        drawn.push('plan0');
      }
      legend.textContent = `Projet imaginé · orbites calculées (circulaires, J2) · temps de la scène ${reduced() ? 'arrêté' : '×600'}`;
    }
    const get = c => { if (!res.has(c.key)) res.set(c.key, M.nightCompute(c)); return res.get(c.key); };
    const fmt = x => M.fmtWait(x);
    const markOf = (r, pick) => mark(fmt(pick === 'max' ? r.maxGapH : r.meanGapH), { mark: 'C', fn: 'GLMission.constellationGaps', args: [r.query], test: 'tests/unit/mission.test.js', domain: DOMAIN });

    function renderBars() {
      if (card) return;
      bars.textContent = '';
      const maxH = 14, pct = v => Math.min(100, v / maxH * 100).toFixed(2) + '%';
      const labels = [];
      const scale = h('div', { class: 'ms-bars-scale', 'aria-hidden': 'true' });
      [[req.target, req.target + ' h', 'ms-limit'], [req.goal, req.goal + ' h', 'ms-goal']].forEach(([v, t, c]) => {
        if (v == null) return; const m = h('span', { class: c, text: t }); m.style.left = pct(v); scale.appendChild(m);
      });
      configs.forEach(c => {
        const r = res.get(c.key);
        const track = h('span', { class: 'ms-bar-track' });
        if (r) {
          const bar = h('span', { class: 'ms-bar' }); bar.style.width = pct(r.maxGapH); track.appendChild(bar);
          const mean = h('span', { class: 'ms-bar-mean' }); mean.style.left = pct(r.meanGapH); track.appendChild(mean);
          labels.push(`${c.label} : attente maximale ${fmt(r.maxGapH)}, moyenne ${fmt(r.meanGapH)}`);
        }
        [req.target, req.goal].forEach((v, i) => { if (v == null) return; const l = h('span', { class: i ? 'ms-goal-line' : 'ms-limit-line' }); l.style.left = pct(v); track.appendChild(l); });
        bars.appendChild(h('div', { class: 'ms-bar-row' + (c.key === sel ? ' is-sel' : ''), 'aria-hidden': 'true' }, [
          h('span', { class: 'ms-bar-name', text: SHORT[c.key] || c.label }), track,
          h('span', { class: 'ms-bar-val', text: r ? `${fmt(r.maxGapH)} · ${fmt(r.meanGapH)}` : 'calcul…' }),
        ]));
      });
      bars.appendChild(h('div', { class: 'ms-bar-row ms-bar-foot', 'aria-hidden': 'true' }, [h('span'), scale, h('span')]));
      bars.setAttribute('aria-label', 'Comparaison des constellations. ' + labels.join(' ; ') + '.');
      bars.appendChild(h('p', { class: 'ms-bars-key', text: `Barre : attente maximale. Trait noir : attente moyenne. Tirets : exigence de ${req.target} h${req.goal != null ? ' ; pointillés : objectif de ' + req.goal + ' h' : ''}. Valeurs : maximale · moyenne.` }));
    }
    function render() {
      const c = configs.find(x => x.key === sel);
      [...seg.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.key === sel)));
      const r = res.get(sel);
      root.toggleAttribute('data-busy', !r);
      if (!r) { vMax.textContent = 'calcul…'; vMean.textContent = 'calcul…'; return; }
      vMax.innerHTML = markOf(r, 'max'); vMean.innerHTML = markOf(r, 'mean');
      vSub.textContent = `${M.num(r.contactsPerDay, 1)} contacts par jour à ${c.target.name} au-dessus de 10°. ${c.label}.`;
      const lim = SHOW_DAYS * 86400;
      const shown = r.contacts.filter(x => x.start < lim).map(x => ({ start: x.start, end: Math.min(x.end, lim) }));
      let longest = null;
      for (let i = 1; i < shown.length; i++) { const g = shown[i].start - shown[i - 1].end; if (!longest || g > longest.to - longest.from) longest = { from: shown[i - 1].end, to: shown[i].start }; }
      strip(stripHost, { days: SHOW_DAYS, contacts: shown, longest, dense: card, shade: t => !M.isDay(M.localSolarTimeH(c.target.lon, t, c.hKm)),
        label: `Trois jours à ${c.target.name} : chaque trait est un contact, les bandes sombres sont la nuit, le cadre marque la plus longue attente.` });
      const ok = r.maxGapH <= req.target;
      verdict.dataset.verdict = ok ? 'ok' : 'ko';
      verdict.textContent = `Exigence ${req.id}, attente maximale d’au plus ${req.target} h : ${ok ? 'tient' : 'ne tient pas'}${ok && req.goal != null ? (r.maxGapH <= req.goal ? ', objectif de ' + req.goal + ' h atteint' : ', objectif de ' + req.goal + ' h pas encore atteint') : ''}.`;
      renderBars();
    }
    function select(key) {
      sel = key; const c = configs.find(x => x.key === key);
      draw3d(c); render();
      if (!res.has(key)) later(() => { if (!alive) return; get(c); render(); }, 20);
    }
    function idle() {
      const todo = configs.filter(c => !res.has(c.key));
      if (!todo.length) return;
      timer = later(() => { if (!alive) return; get(todo[0]); render(); idle(); }, 60);
    }
    select(sel); idle();
    return { destroy() { alive = false; clearTimeout(timer); if (sc) sc.dispose(); root.remove(); }, _state: () => ({ sel, done: [...res.keys()] }) };
  }
  S.register('trou-de-la-nuit', { mount });
})();
