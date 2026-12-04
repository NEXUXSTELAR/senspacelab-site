/* Simulation: "Construis ta fusée" — Tsiolkovsky's equation and staging. Progress id 'fusee', défis unchanged since v6.
 * Engine: GLFusee (core/fusee.js, tests/unit/fusee.test.js) on top of GLPhysics. Address parameters: prop (t), ve (km/s),
 * stages, vue (3d|2d).
 * Two views of the SAME flight (same burn profile, same durations, same outcome):
 *   3D (default with WebGL): the generic two-stage launcher of the common engine (scene3d/launcher.js, 1 unit = 1 m) on
 *      the page's single WebGL context (GLSimScene.stage). The rocket stays at the origin and the world scrolls: launch
 *      pad and ground in metres, then the curved Earth (same Earth shader as GLScene, in km, second pass) seen from above;
 *      the sky turns from blue to black and the stars appear with the altitude. The climb is schematic (like the 2D
 *      drawing); the speeds come from the calculation.
 *   2D (« Plan »): the schematic drawing below, unchanged. */
(function () {
  'use strict';
  const F = window.GLFusee, S = window.GLSim, D = window.GLOrbScene, G = window.GLSimScene;
  const reduced = () => document.documentElement.dataset.motion === 'reduced';
  const NB = String.fromCharCode(0xa0), NNBSP = new RegExp(String.fromCharCode(0x202f), 'g');
  const nb = x => x.replace(NNBSP, NB);
  const fr = s => s.replace(/ ([:;!?])/g, NB + '$1');
  const f0 = n => nb(S.fmt(n, 0)), f1 = n => nb(S.fmt(n, 1)), f2 = n => nb(S.fmt(n, 2));
  const $ = s => document.querySelector(s);
  const col = () => S.colors();
  const COLORS = (() => { const c = col(); return [c.mine, c.accent, getComputedStyle(document.querySelector('.ins-app') || document.documentElement).getPropertyValue('--ins-marginal').trim() || '#E6CF6E']; })();
  const tonnes = kg => kg < 20000 ? f1(kg / 1000) : f0(kg / 1000);

  /* ---- DOM for the 3D view (the page template belongs to another lot: added here, before GLSim.mount) */
  (function inject() {
    const cv0 = $('[data-rocket-canvas]'); if (cv0) cv0.setAttribute('data-2d', '');
    if (!$('[data-view]')) {
      const next = $('[data-sim-next]'), seg = document.createElement('div');
      seg.className = 'gl-seg ins-view'; seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Vue'); seg.setAttribute('data-view', '');
      seg.innerHTML = '<button type="button" data-value="3d" aria-pressed="false" data-tip="Vue en relief">3D</button><button type="button" data-value="2d" aria-pressed="false" data-tip="Schéma à plat">Plan</button>';
      let at = next; while (at && at.nextElementSibling && !at.nextElementSibling.classList.contains('gl-tool-sep')) at = at.nextElementSibling;
      const sep = at && at.nextElementSibling;
      if (sep) sep.after(seg); else if (next) next.after(seg);
    }
    const scene = $('.ins-scene');
    if (scene && !scene.querySelector('[data-3d]')) {
      const h = document.createElement('div'); h.className = 'ins-3d'; h.setAttribute('data-3d', ''); scene.insertBefore(h, scene.children[1] || null);
      const hud = document.createElement('div'); hud.className = 'ins-clock ins-fz-hud'; hud.setAttribute('data-fz-hud', ''); hud.setAttribute('aria-hidden', 'true');
      hud.innerHTML = '<span>vitesse gagnée</span><b data-fz-v>0,00 km/s</b><span class="ins-fz-bar" data-fz-bar></span><span data-fz-alt>sur le pas de tir</span><span class="ins-fz-stage" data-fz-stage></span>';
      scene.appendChild(hud);
    }
    const note = scene && scene.querySelector('.ins-scene-note'); if (note && !note.hasAttribute('data-note')) note.setAttribute('data-note', '');
  })();

  const list = [
    { id: 'un', title: 'Atteins l’orbite avec un seul étage', hint: 'Presque impossible : cherche le seul réglage qui passe', points: 10 },
    { id: 'deux', title: 'Réussis avec deux étages', hint: 'Avec des gaz éjectés à 3,5 km/s au plus', points: 20 },
    { id: 'leger', title: 'Mets ton satellite en orbite avec moins de 12 t de carburant', hint: 'Moteur, nombre d’étages : tout compte', points: 20 },
  ];
  list.forEach(c => { c.hint = fr(c.hint); });
  const ch = S.challenges('fusee', list, $('[data-challenges]'));
  $('[data-need]').textContent = f2(F.need());

  const st = { prop: 100000, ve: 3, n: 1, design: null, flight: null, debris: [] };
  const cv = $('[data-rocket-canvas]');
  let fit = null, ctx = null;
  fit = S.fitCanvas(cv, () => { if (fit) draw(); });
  ctx = fit.ctx;

  const res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), launchBtn = $('[data-play]');
  function idle() { delete res.dataset.state; big.textContent = '—'; txt.textContent = 'Règle ta fusée puis lance-la.'; }

  let ctl = null, r3 = null;
  function update() {
    if (st.flight) return;
    st.design = F.launch(st.prop, st.n, st.ve);
    const d = st.design;
    $('[data-stage-list]').innerHTML = fr(d.stages.map((s, i) => `<div class="ins-stage"><i style="background:${COLORS[i]}"></i><span>Étage ${i + 1} : <b>${tonnes(s.prop)} t</b> + ${tonnes(s.dry)} t de structure</span><b>${f2(d.perStage[i])} km/s</b></div>`).join('') +
      `<div class="ins-stage"><i style="background:var(--ink-3)"></i><span>Satellite : <b>1 t</b></span><span></span></div>`);
    $('[data-r-dv]').innerHTML = `${f2(d.dv)}<small>km/s</small>`;
    $('[data-r-mass]').innerHTML = `${tonnes(d.liftoff)}<small>t</small>`;
    $('[data-r-need]').innerHTML = `${f2(d.need)}<small>km/s</small>`;
    const rows = d.stages.map((s, i) => {
      const above = d.stages.slice(i + 1).reduce((a, x) => a + x.prop + x.dry, 0) + d.payload;
      const m0 = above + s.prop + s.dry, mf = above + s.dry;
      return `<span class="k">étage ${i + 1}</span> Δv = ${f1(d.ve)} × ln(${tonnes(m0)} / ${tonnes(mf)}) = <span class="v">${f2(d.perStage[i])} km/s</span>`;
    });
    $('[data-expert-box]').innerHTML = rows.join('<br>') +
      `<br><span class="k">total</span> = <span class="v">${f2(d.dv)} km/s</span><br>` +
      `<span class="k">besoin</span> = √(GM/r) + pertes = ${f2(d.need - 1.7)} + 1,70 = <span class="v">${f2(d.need)} km/s</span><br>` +
      `<span class="k">plafond à 1 étage</span> = v<sub>e</sub> · ln 10 = ${f2(F.singleStageLimit(d.ve))} km/s<br>` +
      `I<sub>sp</sub> = v<sub>e</sub> / g<sub>0</sub> = ${f0(F.ispFromVe(d.ve))} s`;
    draw();
    if (r3) r3.design(d);
    note();
    if (ctl) ctl.refresh();
  }

  const sProp = S.range($('#prop'), $('#prop-out'), u => `${tonnes(F.propFromSlider(u / 1000))}<small>t</small>`, u => { st.prop = F.propFromSlider(u / 1000); update(); });
  const sVe = S.range($('#ve'), $('#ve-out'), v => `${f1(v)}<small>km/s</small>`, v => { st.ve = v; update(); });
  const seg = S.seg($('[data-stages]'), v => { st.n = +v; update(); });
  const setProp = kg => sProp.set(Math.round(F.sliderFromProp(kg) * 1000));

  // ---- geometry of the scene
  function geo() {
    const { w: W, h: H } = fit.size;
    const ground = H - Math.max(110, H * 0.15), Rg = W * 2.2;
    const gx = W - 60, gTop = 150, gBot = ground - 30;
    const padX = Math.min(W * 0.2, 190);
    const hMax = ground - Math.max(190, H * 0.3);
    return { W, H, ground, Rg, ecx: W * 0.45, ecy: ground + Rg, gx, gTop, gBot, padX, hMax };
  }
  // schematic ascent: p in [0, 1] = fraction of the speed needed for orbit
  function pathAt(g, p) {
    const span = (g.gx - 90) - g.padX;
    const x = g.padX + span * 0.62 * p ** 1.7, y = g.ground - (g.ground - g.hMax) * (1 - (1 - p) ** 2.4);
    return { x, y };
  }
  function heading(g, p) {
    const a = pathAt(g, Math.max(0, p - 0.01)), b = pathAt(g, Math.min(1, p + 0.01));
    return Math.atan2(b.x - a.x, a.y - b.y); // 0 = vertical
  }
  // the same schematic ascent in kilometres for the 3D view: altitude up to 500 km, downrange, pitch (0 = vertical)
  const ALT = p => 500 * (1 - (1 - p) ** 2.4), DOWN = p => 900 * p ** 1.7;
  const PITCH = p => Math.atan2(900 * 1.7 * Math.max(p, 1e-4) ** 0.7, 500 * 2.4 * (1 - Math.min(p, 1)) ** 1.4 + 1e-6);
  function stageHeights(d, g) {
    // height grows like the square root of the stage mass, so a 10 t rocket and a 300 t rocket both fit
    const k = (g.H * 0.4) / Math.sqrt(F.PROP_MAX * (1 + F.STRUCT) / 1000);
    return d.stages.map(s => Math.max(12, k * Math.sqrt((s.prop + s.dry) / 1000)));
  }

  function drawRocket(x, y, ang, d, g, from, flame, sc = 1) {
    const c = col();
    const hs = stageHeights(d, g), w = Math.max(16, Math.min(26, g.H * 0.026));
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
    let yy = 0;
    if (flame) {
      const fl = (14 + d.ve * 9) * (0.85 + 0.15 * Math.sin(performance.now() / 40));
      ctx.fillStyle = c.mine; ctx.beginPath(); ctx.moveTo(-w * .42, 0); ctx.lineTo(0, fl); ctx.lineTo(w * .42, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.text; ctx.beginPath(); ctx.moveTo(-w * .24, 0); ctx.lineTo(0, fl * .6); ctx.lineTo(w * .24, 0); ctx.closePath(); ctx.fill();
    }
    for (let i = from; i < hs.length; i++) {
      const h = hs[i];
      ctx.fillStyle = c.text; ctx.strokeStyle = c.night; ctx.lineWidth = 1.5;
      ctx.fillRect(-w / 2, yy - h, w, h); ctx.strokeRect(-w / 2, yy - h, w, h);
      ctx.fillStyle = COLORS[i]; ctx.fillRect(-w / 2 + 1, yy - h + 2, w - 2, Math.min(7, h * .3));
      if (i === from) { ctx.fillStyle = c.line; ctx.fillRect(-w * .3, yy, w * .6, 4); }
      yy -= h;
    }
    // payload fairing
    ctx.fillStyle = c.text2; ctx.strokeStyle = c.night; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-w / 2, yy); ctx.lineTo(-w / 2, yy - w * .5); ctx.quadraticCurveTo(0, yy - w * 1.9, w / 2, yy - w * .5); ctx.lineTo(w / 2, yy); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    return { w, hs };
  }

  function drawGauge(g, d, v, per) {
    const c = col();
    const vMax = 12, Y = vv => g.gBot - (g.gBot - g.gTop) * Math.min(vv, vMax) / vMax, x = g.gx;
    ctx.fillStyle = c.night2; ctx.fillRect(x - 12, g.gTop, 24, g.gBot - g.gTop);
    let base = 0;
    per.forEach((dv, i) => { if (dv <= 0) return; ctx.fillStyle = COLORS[i]; ctx.fillRect(x - 12, Y(base + dv), 24, Y(base) - Y(base + dv)); base += dv; });
    ctx.strokeStyle = c.line; ctx.lineWidth = 1; ctx.strokeRect(x - 12, g.gTop, 24, g.gBot - g.gTop);
    ctx.font = '400 12px "Plex Mono", monospace'; ctx.fillStyle = c.text2; ctx.textAlign = 'left';
    for (let k = 0; k <= vMax; k += 3) { ctx.fillText(`${k}`, x + 18, Y(k) + 4); }
    const yN = Y(d.need);
    ctx.strokeStyle = c.ok; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 22, yN); ctx.lineTo(x + 18, yN); ctx.stroke();
    ctx.fillStyle = c.ok; ctx.font = '500 12px "Plex Sans", sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('orbite', x - 26, yN - 4); ctx.fillText(`${f2(d.need)} km/s`, x - 26, yN + 12);
    ctx.fillStyle = c.text2; ctx.textAlign = 'center'; ctx.font = '400 12px "Plex Sans", sans-serif';
    ctx.fillText('km/s', x, g.gBot + 18);
    ctx.textAlign = 'right';
    ctx.font = '500 22px "Plex Mono", monospace'; ctx.fillStyle = c.text; ctx.fillText(`${f2(v)} km/s`, x + 30, g.gTop - 32);
    ctx.font = '400 12px "Plex Sans", sans-serif'; ctx.fillStyle = c.text2; ctx.fillText('vitesse gagnée', x + 30, g.gTop - 12);
  }

  function draw() {
    if (!fit || !st.design) return;
    if (ctl && ctl.mode === '3d') { hud(); return; }
    const g = geo(); if (!g.W) return;
    ctx.clearRect(0, 0, g.W, g.H);
    const fl = st.flight, d = fl ? fl.d : st.design, c = col();
    D.stars(ctx, g.W, g.H, 9);
    // target orbit (dashed) and Earth
    ctx.strokeStyle = c.ok; ctx.globalAlpha = .6; ctx.lineWidth = 1.5; ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.arc(g.ecx, g.ecy, g.ecy - g.hMax, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    ctx.fillStyle = c.ok; ctx.font = '500 12px "Plex Sans", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(fr('orbite visée : 500 km'), g.padX - 40 > 16 ? g.padX - 40 : 16, g.hMax - 10);
    ctx.fillStyle = '#1B3557'; ctx.beginPath(); ctx.arc(g.ecx, g.ecy, g.Rg, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.real; ctx.globalAlpha = .45; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(g.ecx, g.ecy, g.Rg, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.globalAlpha = 1;
    // launch pad
    ctx.fillStyle = c.line; ctx.fillRect(g.padX - 26, g.ground - 4, 52, 6);
    // trajectory
    if (fl && fl.trail.length > 1) {
      ctx.strokeStyle = fl.phase === 'burn' ? c.text : fl.ok ? c.ok : c.ko; ctx.globalAlpha = .75; ctx.lineWidth = 2.2; ctx.setLineDash([2, 5]);
      ctx.beginPath(); fl.trail.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    // debris (empty stages falling away)
    for (const b of st.debris) {
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - b.age / 1.6); ctx.translate(b.x, b.y); ctx.rotate(b.ang);
      ctx.fillStyle = c.text; ctx.strokeStyle = c.night; ctx.lineWidth = 1.5; ctx.fillRect(-b.w / 2, -b.h, b.w, b.h); ctx.strokeRect(-b.w / 2, -b.h, b.w, b.h);
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2 + 1, -b.h + 2, b.w - 2, Math.min(7, b.h * .3)); ctx.restore();
    }
    if (!fl) {
      drawRocket(g.padX, g.ground - 4, 0, d, g, 0, false);
      drawGauge(g, d, 0, []);
    } else {
      const sc = 1 - 0.45 * Math.max(0, Math.min(1, (g.ground - fl.y) / (g.ground - g.hMax)));
      if (fl.phase !== 'done-fall') drawRocket(fl.x, fl.y, fl.ang, d, g, fl.stage, fl.phase === 'burn', sc);
      drawGauge(g, d, fl.v, fl.per);
      if (fl.phase === 'orbit') D.tag(ctx, fl.x, fl.y - 46, 'En orbite', c.ok, 'center');
      if (fl.phase === 'done-fall') { ctx.fillStyle = c.ko; ctx.beginPath(); ctx.arc(fl.x, g.ground - 2, 7, 0, Math.PI * 2); ctx.fill(); D.tag(ctx, fl.x, g.ground - 30, 'Retombée', c.ko, 'center'); }
    }
  }

  // ---- flight (one timeline for both views: fl.x/y/ang for the drawing, fl.alt/down/pitch for the 3D view)
  function launch() {
    if (st.flight) return;
    const d = F.launch(st.prop, st.n, st.ve), prof = F.burnProfile(d, 240);
    const g = geo();
    const fl = st.flight = { d, prof, ok: d.ok, phase: 'burn', t0: performance.now(), x: g.padX, y: g.ground - 4, ang: 0, v: 0, per: d.stages.map(() => 0), stage: 0, trail: [], alt: 0, down: 0, pitch: 0 };
    st.debris = [];
    if (r3) r3.start();
    launchBtn.disabled = true; delete res.dataset.state; big.textContent = '…'; txt.textContent = 'Décollage !'.replace(' !', NB + '!');
    const BURN = 3000, COAST = 1300, FALL = 1500;
    const pEnd = Math.min(1, d.dv / d.need);
    let fallFrom = null;
    const step = now => {
      const g2 = geo(), t = now - fl.t0;
      if (t < BURN && !reduced()) {
        const u = t / BURN;
        let i = prof.findIndex(s => s.u >= u); if (i < 0) i = prof.length - 1;
        const s = prof[i];
        if (s.stage > fl.stage) { // separation: the empty stage falls away
          const hs = stageHeights(d, g2);
          for (let k = fl.stage; k < s.stage; k++) st.debris.push({ x: fl.x, y: fl.y, ang: fl.ang, w: Math.max(16, Math.min(26, g2.H * 0.026)), h: hs[k], c: COLORS[k], vx: -20, vy: 10, va: -0.8, age: 0 });
          fl.stage = s.stage;
        }
        fl.v = s.v;
        fl.per = d.stages.map((_, k) => k < s.stage ? d.perStage[k] : k === s.stage ? s.v - d.perStage.slice(0, k).reduce((a, b) => a + b, 0) : 0);
        const p = Math.min(1, s.v / d.need);
        const pos = pathAt(g2, p); fl.x = pos.x; fl.y = pos.y; fl.ang = heading(g2, p);
        fl.alt = ALT(p); fl.down = DOWN(p); fl.pitch = PITCH(p);
        fl.trail.push([fl.x, fl.y]);
      } else if (fl.ok && t < BURN + COAST && !reduced()) {
        if (fl.phase === 'burn') { fl.phase = 'coast'; fl.v = d.dv; fl.per = d.perStage.slice(); fl.stage = d.stages.length - 1; }
        // follow the orbit circle to the right
        const r = g2.ecy - g2.hMax, a0 = Math.atan2(g2.hMax - g2.ecy, pathAt(g2, 1).x - g2.ecx);
        const aEnd = -Math.acos(Math.min(1, (g2.gx - 140 - g2.ecx) / r)), a = a0 + (aEnd - a0) * (t - BURN) / COAST;
        fl.x = g2.ecx + r * Math.cos(a); fl.y = g2.ecy + r * Math.sin(a); fl.ang = a + Math.PI / 2;
        fl.alt = ALT(1); fl.pitch = Math.PI / 2; fl.down = DOWN(1) + 380 * (t - BURN) / COAST;
        fl.trail.push([fl.x, fl.y]);
      } else if (!fl.ok && t < BURN + FALL && !reduced()) {
        if (fl.phase === 'burn') { fl.phase = 'fall'; fl.v = d.dv; fl.per = d.perStage.slice(); const p = pathAt(g2, pEnd); fallFrom = { x: p.x, y: p.y, ang: heading(g2, pEnd) }; }
        const q = (t - BURN) / FALL, dx = (g2.gx - 120 - fallFrom.x) * 0.5 * pEnd + 40;
        fl.x = fallFrom.x + dx * q;
        fl.y = fallFrom.y + (g2.ground - fallFrom.y) * q * q - 40 * pEnd * q * (1 - q);
        fl.ang = fallFrom.ang + (Math.PI - fallFrom.ang) * q * 0.9;
        const pe = PITCH(pEnd);
        fl.alt = ALT(pEnd) * (1 - q * q); fl.down = DOWN(pEnd) + 260 * pEnd * q; fl.pitch = pe + (Math.PI - pe) * q * 0.9;
        fl.trail.push([fl.x, fl.y]);
      } else {
        fl.v = d.dv; fl.per = d.perStage.slice();
        fl.phase = fl.ok ? 'orbit' : 'done-fall';
        fl.stage = d.stages.length - 1;
        if (!fl.ok) fl.y = g2.ground;
        fl.alt = fl.ok ? ALT(1) : 0; fl.pitch = fl.ok ? Math.PI / 2 : Math.PI * 0.9; fl.down = fl.ok ? DOWN(1) + 380 : DOWN(pEnd) + 260 * pEnd;
        st.debris.forEach(b => { b.age = 9; });
        draw(); finish(d); if (r3) r3.kick(); return;
      }
      for (const b of st.debris) { const dt = 1 / 60; b.age += dt; b.vy += 60 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.ang += b.va * dt; }
      draw();
      if (r3) r3.kick();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function finish(d) {
    launchBtn.disabled = false; $('[data-live]').textContent = d.ok ? 'En orbite.' : 'La fusée retombe.';
    if (d.ok) {
      res.dataset.state = 'ok'; big.innerHTML = `${f2(d.dv)}<small>km/s</small>`;
      txt.textContent = fr(`En orbite ! Il reste ${f2(d.dv - d.need)} km/s de marge.`);
      if (d.n === 1) ch.complete('un');
      if (d.n === 2 && d.ve <= 3.5 + 1e-9) ch.complete('deux');
      if (d.totalProp < 12000) ch.complete('leger');
    } else {
      res.dataset.state = 'ko'; big.innerHTML = `${f2(d.dv)}<small>km/s</small>`;
      const why = d.n === 1 && F.singleStageLimit(d.ve) < d.need ? ' Avec ce moteur, un seul étage n’y arrivera jamais.' : '';
      txt.textContent = fr(`Elle retombe : il manque ${f2(d.missing)} km/s.${why}`);
    }
  }

  /* ---- HUD of the 3D view (speeds from the calculation; the altitude is the schematic one, and says so) */
  const hudV = $('[data-fz-v]'), hudAlt = $('[data-fz-alt]'), hudStage = $('[data-fz-stage]'), hudBar = $('[data-fz-bar]');
  let hudKey = '';
  function hud() {
    if (!hudV) return;
    const fl = st.flight, d = fl ? fl.d : st.design; if (!d) return;
    const v = fl ? fl.v : 0, per = fl ? fl.per : d.stages.map(() => 0);
    const altTxt = !fl ? 'sur le pas de tir' : fl.phase === 'done-fall' ? 'retombée au sol' : fl.phase === 'orbit' || fl.phase === 'coast' ? 'orbite visée : 500 km' : `altitude ≈ ${f0(Math.round(fl.alt / 5) * 5)} km (schéma)`;
    const stTxt = !fl || fl.phase === 'orbit' || fl.phase === 'done-fall' ? `${d.n} étage${d.n > 1 ? 's' : ''}` : fl.phase === 'burn' ? `étage ${fl.stage + 1} sur ${d.n} allumé` : 'moteur coupé';
    const key = [f2(v), altTxt, stTxt, per.map(x => x.toFixed(2)).join()].join('|');
    if (key === hudKey) return; hudKey = key;
    hudV.textContent = `${f2(v)} km/s`; hudAlt.textContent = fr(altTxt); hudStage.textContent = stTxt;
    hudStage.style.setProperty('--fz-c', fl && fl.phase === 'burn' ? COLORS[fl.stage] : 'transparent');
    const vMax = Math.max(12, d.need * 1.1);
    if (hudBar.childElementCount !== per.length + 1) { hudBar.textContent = ''; per.forEach((_, i) => { const e = document.createElement('i'); e.style.background = COLORS[i]; hudBar.appendChild(e); }); hudBar.appendChild(document.createElement('u')); }
    per.forEach((x, i) => { const e = hudBar.children[i]; e.style.width = `${(Math.max(0, x) / vMax * 100).toFixed(2)}%`; e.style.display = x > 0 ? '' : 'none'; });
    hudBar.lastElementChild.style.left = `${(d.need / vMax * 100).toFixed(2)}%`;
  }
  function note() {
    const el = $('[data-note]'); if (!el) return;
    const d = st.design;
    el.textContent = ctl && ctl.mode === '3d'
      ? (d && d.n === 3 ? 'Lanceur générique à deux étages : les étages 2 et 3 du calcul sont figurés par le second étage (bandes de couleur). Montée schématique, vitesses calculées.'
        : d && d.n === 1 ? 'Lanceur générique : avec un seul étage réglé, il monte d’un seul tenant, sans rien larguer. Montée schématique, vitesses calculées.'
          : 'Lanceur générique à deux étages. Montée schématique, pas à l’échelle ; les vitesses sont calculées.')
      : 'Trajectoire dessinée pour comprendre, pas à l’échelle. Les vitesses, elles, sont calculées.';
  }

  /* ================================================================== 3D view */
  function build3d(host) {
    const T = window.THREE, L = window.GLLauncherModel, c = col();
    const box = host.getBoundingClientRect(), asp = box.width / Math.max(1, box.height);
    const distK = 1 / Math.max(0.5, Math.min(1, asp * 1.15));
    const v = G.stage(host, { label: 'Une fusée générique à deux étages sur son pas de tir. Au lancement, elle monte, lâche son premier étage, ouvre sa coiffe, puis se met en orbite au-dessus de la Terre ou retombe.', dist: 78 * distK, lat: 5, lon: -62, minDist: 30, maxDist: 260, near: 0.5, far: 6000, maxLat: 70, minLat: -10 });
    if (!v) return null;
    const R = G.RE, scene = v.scene, rr = v.renderer;
    const SITE = { lat: 30.5, lon: 19.5 }; // a generic spot in a coastal desert: no named launch site, nothing is labelled
    const S0 = new T.Vector3(-0.5, 0.72, 0.48).normalize(); // Sun direction in the launch site frame (high, behind the camera side)

    /* ---- background pass in km: sky, stars, the Earth and its air (shaders of the common engine) */
    const bg = new T.Scene(), bgCam = new T.PerspectiveCamera(40, 1, 0.02, 120000);
    const uSun = { value: S0.clone() };
    const sky = new T.Mesh(new T.SphereGeometry(3000, 48, 24), new T.ShaderMaterial({
      uniforms: { uUp: { value: new T.Vector3(0, 1, 0) }, uSun, uDay: { value: 1 } }, side: T.BackSide, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform vec3 uUp; uniform vec3 uSun; uniform float uDay; varying vec3 vW; void main(){ vec3 d = normalize(vW - cameraPosition); float e = dot(d, uUp);' +
        ' vec3 zen = vec3(0.13, 0.33, 0.72), hor = vec3(0.62, 0.76, 0.92); vec3 c = mix(hor, zen, pow(clamp(e, 0.0, 1.0), 0.45));' +
        ' c = mix(c, hor * 0.92, smoothstep(0.0, -0.08, e)); float s = max(dot(d, uSun), 0.0); c += vec3(1.0, 0.92, 0.75) * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.25);' +
        ' gl_FragColor = vec4(c, uDay);\n#include <colorspace_fragment>\n}',
    }));
    sky.renderOrder = -20; bg.add(sky);
    const stars = G.starPoints(T, v.u.pr, 1600, 60000, 686); bg.add(stars);
    const earthG = new T.Group(); bg.add(earthG);
    const eu = { dayMap: { value: null }, hasDay: { value: 0 }, sunDir: uSun, exposure: { value: 1 } };
    const earth = new T.Mesh(new T.SphereGeometry(1, 96, 64), new T.ShaderMaterial({ uniforms: eu, vertexShader: G.shaders.VERT, fragmentShader: G.shaders.EARTH_FRAG }));
    earth.scale.setScalar(R); earthG.add(earth);
    const atmU = { sunDir: uSun, shell: { value: 1.04 }, uR: { value: R }, opacity: { value: 0 } };
    const atm = new T.Mesh(new T.SphereGeometry(1.04 * R, 96, 48), new T.ShaderMaterial({ uniforms: atmU, vertexShader: G.shaders.VERT, fragmentShader: G.shaders.ATM_FRAG, side: T.BackSide, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    atm.renderOrder = 2; bg.add(atm);
    { // orient the Earth: the launch site on +Y, east on +X
      const up = new T.Vector3(...G.geo(SITE.lat, SITE.lon)).normalize();
      const east = new T.Vector3(-Math.sin(SITE.lon * Math.PI / 180), 0, -Math.cos(SITE.lon * Math.PI / 180)).normalize();
      const third = new T.Vector3().crossVectors(east, up);
      earthG.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(east, up, third).transpose());
    }
    G.earthTexture(T, t => { if (v.disposed) { if (t) t.dispose(); return; } if (t) { eu.dayMap.value = t; eu.hasDay.value = 1; v.render(); } });

    /* ---- foreground in metres: launcher, pad, tower, ground */
    const env = window.GLSatModel && GLSatModel.kit && GLSatModel.kit.environment ? GLSatModel.kit.environment(T, rr, 'dusk') : null;
    if (env) { scene.environment = env.texture; v.own({ dispose: () => env.dispose() }); }
    const sunL = new T.DirectionalLight(0xfff3e4, 2.4); scene.add(sunL); scene.add(sunL.target);
    const hemi = new T.HemisphereLight(0xa9c4ec, 0x7a6448, 0.9); scene.add(hemi);
    const L0 = L.LAYOUT, MID = 14.5;
    const pivot = new T.Group(); scene.add(pivot);
    const launcher = L.create(T, { stage: 0, fairing: 0, thrust: 0, quality: box.width < 600 ? 'low' : 'high', reduced: reduced() });
    v.own(launcher);
    launcher.group.position.y = -MID; pivot.add(launcher.group);
    const s1 = launcher.group.getObjectByName('stage1'), s2 = launcher.group.getObjectByName('stage2');
    // colour bands: which stage of the calculation each part of the model stands for (same colours as the inspector)
    const bandG = new T.CylinderGeometry(L0.r * 1.012, L0.r * 1.012, 0.7, 48, 1, true);
    const band = (parent, y) => { const m = new T.Mesh(bandG, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 })); m.position.y = y; parent.add(m); return m; };
    const bands = [band(s1, 13.4), band(s2, L0.stage2.y1 - 1.1), band(s2, L0.stage2.y0 + 1.3)];
    // the bands hang on the launcher's group, which leaves the scene when the launcher is disposed: freed here
    v.own({ dispose: () => { bandG.dispose(); bands.forEach(b => b.material.dispose()); } });
    function paintBands(n) {
      const set = (b, i) => { if (i == null) { b.visible = false; return; } b.visible = true; b.material.color.set(COLORS[i]); };
      if (n === 1) { set(bands[0], 0); set(bands[1], 0); set(bands[2], null); }
      else if (n === 2) { set(bands[0], 0); set(bands[1], 1); set(bands[2], null); }
      else { set(bands[0], 0); set(bands[1], 2); set(bands[2], 1); }
    }
    // ground: a sand disc fading into the far Earth, a concrete pad, a lattice tower
    const ground = new T.Group(); scene.add(ground);
    const sand = new T.Mesh(new T.CircleGeometry(4000, 96), new T.ShaderMaterial({
      transparent: true,
      uniforms: { c0: { value: new T.Color('#b89a72') } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c0; varying vec2 vP; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); } void main(){ float r = length(vP); float n = h(floor(vP / 3.0)) * 0.06 + h(floor(vP / 40.0)) * 0.08; vec3 c = c0 * (0.9 + n); float a = 1.0 - smoothstep(900.0, 4000.0, r); gl_FragColor = vec4(c, a);\n#include <colorspace_fragment>\n}',
    }));
    sand.rotation.x = -Math.PI / 2; ground.add(sand);
    const concrete = new T.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.9 });
    const pad = new T.Mesh(new T.CylinderGeometry(22, 24, 1.2, 64), concrete); pad.position.y = -0.5; ground.add(pad);
    const trench = new T.Mesh(new T.BoxGeometry(4, 0.1, 13), new T.MeshStandardMaterial({ color: 0x3a3733, roughness: 1 })); trench.position.set(0, 0.12, 7); ground.add(trench);
    const steel = new T.MeshStandardMaterial({ color: 0x8b3a2b, roughness: 0.6, metalness: 0.4 });
    const tower = new T.Group(); tower.position.set(-5.2, 0, 0); ground.add(tower);
    // the lattice in ONE draw call: a unit box, instanced (posts, rails, braces), instead of 60 meshes
    const TH = 34, beams = [];
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => beams.push([x * 1.3, TH / 2, z * 1.3, 0, 0.22, TH, 0.22]));
    for (let y = 2; y < TH; y += 3) {
      [1.3, -1.3].forEach(z => beams.push([0, y, z, 0, 2.8, 0.14, 0.14]));
      [1.3, -1.3].forEach(x => beams.push([x, y, 0, 0, 0.14, 0.14, 2.8]));
      beams.push([0, y + 1.5, 1.3, (y % 6 ? 1 : -1) * 0.75, 0.1, 4.0, 0.1]);
    }
    const lattice = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), steel, beams.length);
    { const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), pv = new T.Vector3(), sv = new T.Vector3();
      beams.forEach((b, i) => { e.set(0, 0, b[3]); q.setFromEuler(e); m4.compose(pv.set(b[0], b[1], b[2]), q, sv.set(b[4], b[5], b[6])); lattice.setMatrixAt(i, m4); }); }
    lattice.instanceMatrix.needsUpdate = true; tower.add(lattice); v.own({ dispose: () => lattice.dispose() }); // frees the instance buffer
    const arm = new T.Mesh(new T.BoxGeometry(3.4, 0.5, 0.8), steel); arm.position.set(2.2, 24, 0); tower.add(arm);
    // impact mark of a failed flight
    const boom = new T.Mesh(new T.RingGeometry(15, 17.5, 72), new T.MeshBasicMaterial({ color: new T.Color(c.ko), transparent: true, opacity: 0.9, toneMapped: false, side: T.DoubleSide, depthWrite: false }));
    boom.rotation.x = -Math.PI / 2; boom.visible = false; scene.add(boom);
    const scorch = new T.Mesh(new T.CircleGeometry(15, 64), new T.MeshBasicMaterial({ color: 0x2a2420, transparent: true, opacity: 0.55, depthWrite: false })); scorch.rotation.x = -Math.PI / 2; boom.add(scorch); scorch.rotation.x = 0; scorch.position.z = -0.01;

    /* ---- state, read from the flight every frame */
    const halves = s2.children.filter(o => o.isGroup && o.name !== 'payload');
    let fairHidden = false;
    let userCam = false, lblPhase = null, sepAt = null, sepHidden = false, fairOpen = false, lastStage = 0, flash = 0;
    v.onUser = () => { userCam = true; };
    const Q = new T.Quaternion(), Qi = new T.Quaternion(), zAxis = new T.Vector3(0, 0, 1), origin = new T.Vector3(), impact = new T.Vector3();
    const pose = () => { const fl = st.flight; return fl ? fl : { alt: 0, down: 0, pitch: 0, phase: 'pad', stage: 0 }; };
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    function apply(dt) {
      const p = pose(), fl = st.flight, inst = reduced() || !dt;
      // the world scrolls under the rocket
      const down = p.phase === 'done-fall'; // lying on the ground, on its side, next to its impact mark
      if (down) pivot.rotation.set(0.35, 0, -1.48); else pivot.rotation.set(0, 0, -p.pitch);
      const gy = down ? -1.02 : -MID - p.alt * 1000;
      ground.position.set(-p.down * 1000, gy, 0);
      ground.visible = p.alt < 3;
      // model state from the flight phase
      if (fl && fl.d.n >= 2 && p.stage >= 1 && lastStage < 1) { launcher.setStage(1, { instant: inst }); sepAt = performance.now(); }
      if (fl && fl.d.n === 3 && p.stage >= 2 && lastStage < 2) flash = 0.3; // the third stage takes over: a short pause of the engine
      lastStage = p.stage;
      if (sepAt && !sepHidden && (inst || performance.now() - sepAt > 2600)) { s1.visible = false; sepHidden = true; }
      if (fl && p.alt > 110 && !fairOpen && p.phase !== 'done-fall') { launcher.setFairing(1, { instant: inst }); fairOpen = performance.now(); }
      if (fairOpen && !fairHidden && (inst || performance.now() - fairOpen > 2600)) { halves.forEach(h => { h.visible = false; }); fairHidden = true; }
      if (flash > 0) flash = Math.max(0, flash - (dt || 1));
      launcher.setThrust(fl && p.phase === 'burn' ? (flash > 0 ? 0.15 : 1) : 0, { instant: inst });
      boom.visible = down;
      boom.position.set(0, gy + 0.08, 0);
      // the Sun in the rocket frame
      Q.setFromAxisAngle(zAxis, -p.down / R); Qi.copy(Q).invert();
      sunL.position.copy(S0).applyQuaternion(Qi).multiplyScalar(100);
      const day = 1 - sm(12, 75, p.alt);
      hemi.intensity = 0.25 + 0.65 * day;
      sky.material.uniforms.uDay.value = day;
      stars.userData.fade.value = sm(25, 90, p.alt);
      atmU.opacity.value = sm(20, 120, p.alt);
      sky.visible = day > 0.002; stars.visible = stars.userData.fade.value > 0.002; atm.visible = atmU.opacity.value > 0.002; // skip what cannot be seen
      // camera: rises above the rocket with the altitude, unless the user turned it
      if (!userCam) {
        const g = v.goal;
        if (down) { g.lat = 24; g.dist = 70 * distK; }
        else { g.lat = 5 + 21 * sm(2, 260, p.alt); g.dist = (78 - 18 * sm(0.2, 40, p.alt)) * distK; }
      }
      if (p.phase !== lblPhase) {
        lblPhase = p.phase;
        if (p.phase === 'orbit') v.label('state', 'En orbite', { at: origin, dy: -84, dx: -32, tone: 'ok' });
        else if (p.phase === 'done-fall') v.label('state', 'Retombée', { at: impact.set(0, 2, 0), dy: -40, dx: -30, tone: 'ko' });
        else v.unlabel('state');
      }
      hud();
    }
    const baseV = new T.Vector3();
    v.beforeRender = camera => {
      const p = pose();
      Q.setFromAxisAngle(zAxis, -p.down / R);
      const base = baseV.set(0, R + p.alt, 0).applyQuaternion(Q);
      bgCam.position.copy(camera.position).multiplyScalar(0.001).applyQuaternion(Q).add(base);
      bgCam.quaternion.copy(Q).multiply(camera.quaternion);
      if (bgCam.aspect !== camera.aspect || bgCam.fov !== camera.fov) { bgCam.aspect = camera.aspect; bgCam.fov = camera.fov; bgCam.updateProjectionMatrix(); }
      sky.position.copy(bgCam.position);
      sky.material.uniforms.uUp.value.copy(base).normalize();
    };
    v.renderFn = (r, sc, camera) => {
      const ac = r.autoClear; r.autoClear = false;
      r.clear(); r.render(bg, bgCam); r.clearDepth(); r.render(sc, camera);
      r.autoClear = ac;
    };
    v.onDispose = () => { G.disposeTree(bg); };
    v.onFrame(dt => {
      apply(dt);
      const moving = launcher.update(dt);
      // after the model's own small separation move, the spent parts fall behind (the rocket keeps accelerating)
      const now = performance.now();
      if (sepAt > 1 && !sepHidden) { const e = (now - sepAt) / 1000; s1.position.y -= 9 * e * e; s1.position.x -= 1.2 * e * e; }
      if (fairOpen > 1 && !fairHidden) { const e = (now - fairOpen) / 1000; halves.forEach(h => { const sd = Math.sign(h.position.x) || 1; h.position.x += sd * 3 * e * e; h.position.y -= 4 * e * e; }); }
      const fl = st.flight;
      return moving || !!(fl && !['orbit', 'done-fall'].includes(fl.phase)) || !!(sepAt && !sepHidden) || !!(fairOpen && !fairHidden);
    });
    const api = {
      view: v, parts: { s1, halves, launcher },
      design(d) { paintBands(d.n); v.render(); },
      start() { api.reset(); },
      kick() { v.render(); },
      reset() {
        launcher.setStage(0, { instant: true }); launcher.setFairing(0, { instant: true }); launcher.setThrust(0, { instant: true });
        s1.visible = true; sepAt = null; sepHidden = false; fairOpen = false; fairHidden = false; halves.forEach(h => { h.visible = true; }); lastStage = 0; flash = 0; userCam = false;
        apply(0); v.render();
      },
      dispose() { v.dispose(); },
    };
    paintBands((st.design || { n: st.n }).n);
    // a flight already under way (switching views): catch up with its state
    if (st.flight) {
      const fl = st.flight;
      if (fl.stage >= 1 && fl.d.n >= 2) { launcher.setStage(1, { instant: true }); s1.visible = false; sepHidden = true; sepAt = 1; lastStage = fl.stage; }
      if (fl.alt > 110) { launcher.setFairing(1, { instant: true }); fairOpen = 1; fairHidden = true; halves.forEach(h => { h.visible = false; }); }
    }
    // compile every shader now (plumes, separated parts and fairing included), not at lift-off: no hitch when the engine lights
    try {
      const hid = []; launcher.group.traverse(o => { if (!o.visible) { o.visible = true; hid.push(o); } });
      rr.compile(scene, v.camera); rr.compile(bg, bgCam);
      hid.forEach(o => { o.visible = false; });
    } catch (e) { /* compiled at first use instead */ }
    apply(0);
    return api;
  }
  let loading = null;
  function show3d() {
    const host = $('[data-3d]');
    if (r3 || !host) return Promise.resolve(r3);
    if (loading) return loading;
    loading = G.load(['launcher']).then(() => {
      loading = null;
      if (!ctl || ctl.mode !== '3d' || r3) return r3;
      r3 = build3d(host);
      if (!r3) ctl.view('2d');
      return r3;
    }, () => { loading = null; if (ctl) ctl.view('2d'); return null; });
    return loading;
  }

  const busy = () => Boolean(st.flight) && !['orbit', 'done-fall'].includes(st.flight.phase);
  ctl = S.mount({
    primary: { run: launch, label: 'Lancer la fusée' },
    reset() { if (busy()) return; st.flight = null; st.debris = []; idle(); update(); if (r3) r3.reset(); },
    send: () => { const d = st.design; return { field: 'launch.dvKms', value: Math.round(d.dv * 100) / 100, unit: 'km/s', label: `Δv ${f2(d.dv)} km/s (${d.n} étage${d.n > 1 ? 's' : ''})`, why: `Fusée de ${tonnes(d.liftoff)} t réglée dans « Construis ta fusée » ; il faut ${f2(d.need)} km/s pour 500 km.` }; },
    view: {
      set(m) {
        if (m === '3d' && !(G && G.supported())) { ctl.view('2d'); return; }
        if (m === '3d') { hudKey = ''; show3d(); } else if (r3) { r3.dispose(); r3 = null; }
        note(); draw();
      },
    },
    status: () => { const d = st.design; return d ? [`${d.n} étage${d.n > 1 ? 's' : ''}`, `carburant ${tonnes(d.totalProp)} t`, `vₑ = ${f1(d.ve)} km/s`, `Δv = ${f2(d.dv)} km/s`, `besoin ${f2(d.need)} km/s`] : []; },
  });
  const p = S.params();
  if (p.values.prop) st.prop = p.values.prop * 1000;
  if (p.values.ve) sVe.set(p.values.ve);
  if (p.values.stages) seg.set(String(p.values.stages));
  setProp(st.prop);
  update();
  ctl.view(p.values.vue || (G && G.supported() ? '3d' : '2d'));
  window.GLFuseeTest = {
    set(propKg, ve, n) { st.flight = null; st.debris = []; if (r3) r3.reset(); setProp(propKg); sVe.set(ve); seg.set(String(n)); },
    launch, get busy() { return busy(); }, get flight() { return st.flight; }, get view3d() { return r3; }, ready3d: () => (ctl.mode === '3d' ? show3d() : Promise.resolve(null)),
  };
})();
// ?demo=1 : automatic sequence for screenshots (single stage, two stages, the lightest rocket).
// &only=k (k = 1..3) plays only the k-th flight, so that a capture can catch it in mid-flight.
(function () {
  if (!/[?&]demo=1/.test(location.search)) return;
  const t = window.GLFuseeTest;
  const seq = [[300000, 4.5, 1], [100000, 3, 2], [11000, 4.5, 3]];
  const only = /[?&]only=([1-3])/.exec(location.search);
  const run = only ? [seq[+only[1] - 1]] : seq;
  const go = () => run.forEach(([m, ve, n], i) => setTimeout(() => { t.set(m, ve, n); t.launch(); }, 300 + i * 3800));
  Promise.resolve(t.ready3d()).then(() => setTimeout(go, 300), () => setTimeout(go, 300));
})();
