/* SenSpaceLab v7 — Guided mode of the Atelier (window.GLStudioGuided). Lot F1. Plan §5.2, R5 §8.9 (façon Brilliant).
 * Seven scenes; each screen asks one question, offers one setting and gives one answer computed by the engines; a check
 * question waits in a folded section (« Vérifie que tu as compris »):
 *   1 Le problème · 2 L’œil · 3 L’orbite · 4 L’énergie · 5 La radio · 6 La vie · 7 Lancement et impact.
 * Same mission file as the Ingénieur mode: every setting goes through GLStudio.set (undoable). Rendered in the inspector.
 * The correct answer of a question is computed by the engines when it depends on numbers (passes per day, pixel size).
 *   GLStudioGuided.render(el, studio)
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const G = () => root.GLStudio, S = () => root.GLStudioModel;
  const MOD_SCENE = { need: 0, req: 0, payload: 1, orbit: 2, power: 3, thermal: 3, adcs: 1, obc: 4, radio: 4, ground: 4, life: 5, cost: 6, risks: 6, impact: 6 };
  const KEY = 'senspacelab.atelier.guide';
  let idx = 0, last = '', lastSel = null, answers = {}, wired = false;
  try { idx = Math.max(0, Math.min(6, Number(sessionStorage.getItem(KEY)) || 0)); } catch (e) { /* */ }

  const fr = (x, dp) => G().fr(x, dp);
  const mk = (t, fn, args) => (root.GLMarks ? root.GLMarks.html(t, { mark: 'C', fn, args, test: 'tests/unit/mission.test.js', domain: 'orbite circulaire, Terre sphérique, J2 seul' }) : esc(t));
  function slider(key, label) {
    const d = S().PARAMS[key], v = S().readParam(G().ctx.v(), key);
    return `<label class="st-g-ctl" data-param="${key}"><span class="st-f-l">${esc(label || d.label)} <b data-g-out="${key}">${esc(G().fmtParam(key, v))}</b></span><input class="range" type="range" min="${d.min}" max="${key === 'orbit.hKm' ? 900 : d.max}" step="${d.step}" value="${v}" data-g-key="${key}"></label>`;
  }
  function seg(key, opts) {
    const v = S().readParam(G().ctx.v(), key);
    return `<div class="gl-seg st-g-seg" role="group" aria-label="${esc(S().PARAMS[key].label)}">${opts.map(([val, l]) => `<button type="button" aria-pressed="${String(v) === String(val)}" data-g-set="${key}" data-g-val="${esc(JSON.stringify(val))}">${esc(l)}</button>`).join('')}</div>`;
  }
  // value with which an answer is judged; computed on a copy, never applied
  function evalWith(key, value) {
    const st = G(), doc = S().change(st.doc, st.variant, key, value).doc;
    return S().evaluate(doc, st.variant, { GLMission: root.GLMission, GLPhysics: root.GLPhysics, tles: root.GL_TLES });
  }

  // one screen = one question (ask), one setting, one answer computed by the engines; the check question is folded
  const SCENES = [
    { id: 'probleme', title: 'Le problème', ask: () => 'À qui sert ta mission ?', body(st) {
      const n = st.doc.need || {};
      return `<p class="st-g-text">${esc(n.text || 'Ta mission n’a pas encore de besoin écrit. Un satellite sert d’abord à quelqu’un, au sol.')}</p><p class="st-g-res">${n.who ? 'Pour : <b>' + esc(n.who) + '</b>' : 'Choisis un problème réel : un usager, un besoin.'}</p><div class="st-g-acts"><button class="btn btn-line btn-sm" type="button" data-g-gallery>Choisir un autre problème</button></div>`;
    }, question(st) {
      const who = (st.doc.need && st.doc.need.who) || 'Des personnes au sol qui reçoivent les données';
      return { q: 'Qui utilisera ce que ton satellite produit ?', options: [who, 'Personne : un satellite travaille pour lui-même', 'Seulement les ingénieurs qui l’ont construit'], ok: 0, why: 'Une mission commence par un usager et un besoin ; le satellite n’est qu’un moyen.' };
    } },
    { id: 'oeil', title: 'L’œil', ask: () => (G().ctx.v().payload.type === 'camera' ? 'Quelle finesse d’image ?' : 'Combien de messages par jour ?'), body(st) {
      const e = st.evaluation, v = G().ctx.v();
      if (v.payload.type === 'camera' && e.mission.cam) return `${slider('payload.focalMm', 'Focale de l’objectif')}<p class="st-g-res">Un pixel couvre ${mk(fr(e.mission.cam.gsdM, 1) + ' m', 'GLMission.cameraInfo', [v.payload.pixelUm, v.payload.focalMm, v.orbit.hKm])} au sol, sur une bande de ${mk(fr(e.mission.cam.swathKm, 1) + ' km', 'GLMission.cameraInfo', [v.payload.pixelUm, v.payload.focalMm, v.orbit.hKm])}.</p>`;
      return `${slider('payload.messagesPerDay')}<p class="st-g-res">Ta charge utile produit ${mk(fr(e.mission.needBytes / 1e3, 1) + ' ko', 'GLMission.payloadBytesPerDay', [v.payload.messagesPerDay, v.payload.bytesPerMsg])} par jour, à descendre vers le sol.</p>`;
    }, question(st) {
      const v = G().ctx.v();
      if (v.payload.type === 'camera') {
        const a = st.evaluation.mission.cam.gsdM, b = evalWith('orbit.hKm', Math.min(2000, v.orbit.hKm + 100)).mission.cam.gsdM;
        return { q: 'Plus haut, l’image est-elle plus fine ou plus floue ?', options: ['Plus floue : un pixel couvre plus de sol', 'Plus fine', 'Pareille'], ok: b > a ? 0 : 1, why: `À ${fr(v.orbit.hKm + 100)} km, un pixel couvre ${fr(b, 1)} m au lieu de ${fr(a, 1)} m (calcul de GLMission.cameraInfo).` };
      }
      return { q: 'Si tu doubles le nombre de messages, que faut-il de plus ?', options: ['Plus de temps de contact avec le sol, ou un débit plus fort', 'Une plus grosse fusée', 'Rien du tout'], ok: 0, why: 'Tout ce qui est produit à bord doit descendre pendant les passages au-dessus des stations.' };
    } },
    { id: 'orbite', title: 'L’orbite', ask: () => 'À quelle altitude voler ?', body(st) {
      const m = st.evaluation.mission, h = G().ctx.v().orbit.hKm;
      return `${slider('orbit.hKm')}<p class="st-g-res">${mk(fr(m.revsPerDay, 1), 'GLPhysics.revsPerDay', [h])} tours de la Terre par jour, dont ${mk(fr(m.geo.passesPerDay, 1), 'GLMission.simulatePasses', [h])} au-dessus de tes stations.</p>`;
    }, question(st) {
      const m = st.evaluation.mission, p = Math.round(m.geo.passesPerDay * 10) / 10;
      const opts = [fr(p, 1), fr(Math.round(m.revsPerDay), 0), fr(Math.round(m.revsPerDay * 3), 0)];
      return { q: 'Combien de fois passe-t-il au-dessus de tes stations par jour ?', options: opts.map(o => o + ' fois'), ok: 0, why: `Il fait ${fr(m.revsPerDay, 1)} tours par jour, mais la plupart passent loin du Sénégal : ${fr(p, 1)} passages utiles (GLMission.simulatePasses).` };
    } },
    { id: 'energie', title: 'L’énergie', ask: () => 'Où poser les panneaux solaires ?', body(st) {
      const m = st.evaluation.mission, r = m.energy.producedWh / m.energy.consumedWh;
      return `${seg('platform.wings', [[false, 'Sur le corps'], [true, 'Déployables']])}<p class="st-g-res">Il produit ${mk('× ' + fr(r, 2), 'GLMission.evaluate', ['…'])} ce qu’il consomme. Il faut au moins × 1,2.</p>`;
    }, question() {
      return { q: 'Que se passe-t-il si la batterie est trop petite ?', options: ['Le satellite s’éteint ou passe en survie dans l’ombre', 'Rien : le Soleil brille toujours en orbite', 'Il tombe plus vite'], ok: 0, why: 'Dans l’ombre de la Terre, seule la batterie alimente le satellite.' };
    } },
    { id: 'radio', title: 'La radio', ask: () => 'Quelle antenne au sol ?', body(st) {
      const m = st.evaluation.mission;
      const mins = m.perStation.map(s => s.minLink).filter(x => x != null);
      const el = mins.length ? Math.min(...mins) : null;
      return `${seg('ground.ant', [['fixed', 'Antenne fixe'], ['yagi', 'Yagi qui suit']])}<p class="st-g-res">${el == null ? 'La liaison ne ferme pas : essaie une Yagi.' : `${mk(fr(m.link.minutesPerDay, 1) + ' min', 'GLMission.simulatePasses', ['…'])} de contact par jour (liaison dès ${mk(fr(el, 1) + '°', 'GLMission.linkMinElevation', [G().ctx.v().orbit.hKm])}).`}</p>`;
    }, question() {
      return { q: 'Pourquoi le satellite ne parle-t-il pas tout le temps avec le sol ?', options: ['Il n’est assez haut dans le ciel de la station que quelques minutes par passage', 'Il se repose la nuit', 'Les ondes ne traversent pas l’air'], ok: 0, why: 'Trop bas sur l’horizon, le signal est trop faible et masqué par les obstacles.' };
    } },
    { id: 'vie', title: 'La vie', ask: () => 'Combien de temps restera-t-il en orbite ?', body(st) {
      const L = st.evaluation.mission.life;
      const txt = !L ? 'Durée de vie non chiffrée ici.' : L.kind === 'above' ? 'Plus haut que GaindéSat-1A au départ : sa chute réelle ne permet pas de chiffrer.' : `Environ ${mk(fr(L.days, 0) + ' jours', 'GLMission.lifetimeAnchor', [G().ctx.v().orbit.hKm])}, en suivant la chute réelle de GaindéSat-1A.`;
      return `${slider('orbit.hKm')}<p class="st-g-res">${txt}</p>`;
    }, question() {
      return { q: 'Le satellite vivrait-il plus longtemps plus haut ?', options: ['Oui : l’air y est plus rare, il freine moins', 'Non : plus haut, il tombe plus vite', 'L’altitude ne change rien'], ok: 0, why: 'La traînée vient du reste d’atmosphère, de moins en moins dense quand on monte. GaindéSat-1A est retombé en 17 mois : le Soleil actif gonflait la haute atmosphère.' };
    } },
    { id: 'lancement', title: 'Lancement et impact', ask: () => 'Ta mission tient-elle ?', body(st) {
      const e = st.evaluation, fly = G().hasAction('fly'), review = G().hasAction('review');
      return `<p class="st-g-res st-ov-verdict" data-verdict="${e.verdict}"><span aria-hidden="true">${{ ok: '✓', warn: '⚠', ko: '✗' }[e.verdict] || ''}</span> ${esc(e.verdictLabel)}</p><div class="st-g-acts">${fly ? '<button class="btn btn-sm" type="button" data-g-act="fly">Faire voler un jour</button>' : ''}${review ? '<button class="btn btn-line btn-sm" type="button" data-g-act="review">Revue de mission</button>' : ''}<button class="btn btn-line btn-sm" type="button" data-g-eng>Mode Ingénieur</button></div><p class="st-k-cause">Impact attendu, non mesuré : il faudrait une étude de terrain.</p>`;
    }, question() {
      return { q: 'Ton satellite a-t-il aidé ? Comment le savoir ?', options: ['En comparant avec la situation de départ, mesurée sur le terrain', 'S’il fonctionne, il a forcément aidé', 'En comptant ses tours de la Terre'], ok: 0, why: 'Un satellite qui marche n’est pas encore un service utile : l’impact se mesure chez les usagers.' };
    } },
  ];

  function questionHtml(st) {
    const q = SCENES[idx].question(st), a = answers[idx];
    return `<details class="gl-fold st-g-quiz" data-fold="atelier.guide.quiz"><summary>Vérifie que tu as compris${a != null ? `<span class="gl-fold-meta">${a === q.ok ? '✓' : '✗'}</span>` : ''}</summary><div class="gl-fold-body"><fieldset class="st-g-q"><legend>${esc(q.q)}</legend>${q.options.map((o, i) => i).map((_, j, all) => all[(j + idx) % all.length]).map(i => `<button type="button" class="st-g-opt" data-g-ans="${i}" aria-pressed="${a === i}"${a != null ? ` data-right="${i === q.ok}"` : ''}>${esc(q.options[i])}</button>`).join('')}${a != null ? `<p class="st-g-fb" data-right="${a === q.ok}" role="status">${a === q.ok ? 'Oui.' : 'Pas tout à fait.'} ${esc(q.why)}</p>` : ''}</fieldset></div></details>`;
  }
  function render(el, st) {
    if (!el || !st.doc || !st.evaluation) return;
    if (st.selection.module && st.selection.module !== lastSel && MOD_SCENE[st.selection.module] != null) { idx = MOD_SCENE[st.selection.module]; }
    lastSel = st.selection.module;
    const sc = SCENES[idx];
    const shape = JSON.stringify([st.doc.id, st.variant, idx, G().ctx.v().payload.type]);
    const focused = el.contains(document.activeElement) && document.activeElement.matches('input[type=range]');
    if (shape !== last || !focused) {
      const keep = shape === last && document.activeElement && document.activeElement.dataset.gAns;
      last = shape;
      el.innerHTML = `<div class="gl-sheet-grip" data-sheet-grip aria-hidden="true"></div><section class="gl-insp-section st-guide">
        <div class="st-g-top"><ol class="st-g-steps" aria-label="Les sept scènes">${SCENES.map((s, i) => `<li><button type="button" data-g-go="${i}" aria-current="${i === idx ? 'step' : 'false'}" aria-label="${i + 1}. ${esc(s.title)}" data-tip="${esc(s.title)}"${i < idx ? ' data-done="true"' : ''}>${i + 1}</button></li>`).join('')}</ol><p class="st-g-k">Scène ${idx + 1} sur 7 · ${esc(sc.title)}</p></div>
        <h2 class="st-g-t">${esc(sc.ask())}</h2>
        <div class="st-g-body" data-g-body>${sc.body(st)}</div>
        <div class="st-g-nav"><button class="btn btn-line btn-sm" type="button" data-g-go="${Math.max(0, idx - 1)}"${idx === 0 ? ' disabled' : ''}>Précédente</button><button class="btn btn-sm" type="button" data-g-go="${Math.min(6, idx + 1)}"${idx === 6 ? ' disabled' : ''}>Suivante</button></div>
        <div data-g-q>${questionHtml(st)}</div></section>`;
      if (root.GLShell && root.GLShell.applyFolds) root.GLShell.applyFolds(el);
      if (keep) { const b = el.querySelector(`[data-g-ans="${keep}"]`); if (b) b.focus(); }
    } else {
      // a slider is being dragged: refresh the outputs only
      el.querySelectorAll('[data-g-out]').forEach(o => { o.textContent = G().fmtParam(o.dataset.gOut, S().readParam(G().ctx.v(), o.dataset.gOut)); });
      const body = el.querySelector('[data-g-body]');
      if (body) body.querySelectorAll('.st-g-res').forEach((r, i) => { const tmp = document.createElement('div'); tmp.innerHTML = sc.body(st); const n = tmp.querySelectorAll('.st-g-res')[i]; if (n) r.innerHTML = n.innerHTML; });
    }
    if (!wired) wire(el);
  }
  function go(i) { idx = Math.max(0, Math.min(6, i)); try { sessionStorage.setItem(KEY, String(idx)); } catch (e) { /* */ } last = ''; render(document.querySelector('[data-st-inspector]'), G()); const t = document.querySelector('.st-g-t'); if (t) { t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); } }
  function wire(el) {
    wired = true;
    el.addEventListener('input', e => { const t = e.target; if (t.dataset.gKey) G().set(t.dataset.gKey, Number(t.value)); });
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || G().mode !== 'guide') return;
      if (b.dataset.gGo != null) go(Number(b.dataset.gGo));
      else if (b.dataset.gSet) G().set(b.dataset.gSet, JSON.parse(b.dataset.gVal));
      else if (b.dataset.gAns != null) { answers[idx] = Number(b.dataset.gAns); last = ''; render(el, G()); const f = el.querySelector(`[data-g-ans="${b.dataset.gAns}"]`); if (f) f.focus(); }
      else if (b.dataset.gAct) G().runAction(b.dataset.gAct);
      else if (b.hasAttribute('data-g-eng')) G().setMode('ingenieur');
      else if (b.hasAttribute('data-g-gallery')) G().openGallery();
    });
  }
  root.GLStudioGuided = { render, SCENES, go };
})(window);
