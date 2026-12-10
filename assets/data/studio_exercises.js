/* SenSpaceLab v7 — exercises of the Atelier, opened by atelier.html?ex=<id> (lot F3). R5 §8.6, plan §5.2 « Entrées ».
 * Classic script (window.GL_STUDIO_EXERCISES) and CommonJS (tests/unit/logbook.test.js checks its shape).
 * An exercise = a template (+ variant, + settings `set` applied before the question) + a question + an automatic check computed by a tested engine.
 * No answer is typed here: the check calls the engine on the pupil's variant (rule « aucun nombre sans moteur »).
 * The thresholds of the questions (15 orbits a day, 6 h…) are targets of the question, not results.
 * An exercise never validates a challenge (défi) in the pupil's place.
 *   check: { kind: 'fn', fn: 'GLPhysics.revsPerDay', args: ['orbit.hKm'], op: '>=', value: 15 }   // args: paths of the variant
 *          { kind: 'sim', metric: 'socMinPct', op: '>=', value: 30, days: 1 }                     // GLMissionSim.summary()
 *          { kind: 'metric', metric: 'maxGapH', op: '<=', value: 6 }                               // ctx.evaluate().metrics
 *          { kind: 'fault', id: 'tx-off' }                                                         // a fault injected in the flight
 * window.GLStudioExercises: { list(), get(id), check(ex, ctx) -> { ok, value, text } }.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GL_STUDIO_EXERCISES = api.data; root.GLStudioExercises = api; }
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const data = {
    version: 1,
    exercises: [
      {
        id: 'quinze-tours', title: 'Quinze tours par jour', lesson: { code: 'C2', id: 'kepler-geostationnaire' }, template: 'blank', set: { 'orbit.hKm': 700 },
        question: 'Règle l’altitude pour que le satellite fasse au moins 15 tours de la Terre par jour. Plus haut, est-ce plus ou moins de tours ?',
        check: { kind: 'fn', fn: 'GLPhysics.revsPerDay', args: ['orbit.hKm'], op: '>=', value: 15, unit: 'tours par jour', dec: 2 },
        hint: 'Descends : plus bas, le satellite va plus vite et son tour est plus court (Kepler).',
      },
      {
        id: 'petite-batterie', title: 'La plus petite batterie qui passe l’ombre', lesson: { code: 'D6', id: 'energie-beta' }, template: 'fleuve',
        question: 'Fais voler FLEUVE un jour. Trouve la plus petite batterie qui garde l’état de charge au-dessus du seuil du mode survie.',
        check: { kind: 'sim', metric: 'socMinPct', op: '>=', valueFrom: 'ops.fdir.safeSocPct', value: 30, days: 1, unit: '%', dec: 0 },
        hint: 'Utilise le balayage « Capacité de la batterie », puis applique la plus petite valeur qui tient.',
      },
      {
        id: 'six-heures-bakel', title: 'Six heures au plus pour Bakel', lesson: { code: 'D3', id: 'visibilite-passages' }, template: 'fleuve', variant: 'D',
        question: 'L’exigence F-1 demande moins de 6 h entre deux relevés reçus. Avec un seul satellite, tient-elle ? Que faut-il changer ?',
        check: { kind: 'metric', metric: 'maxGapH', op: '<=', value: 6, unit: 'h', dec: 1 },
        hint: 'Un seul satellite ne suffit pas : regarde la vue Carte et pense à une constellation.',
      },
      {
        id: 'emetteur-en-panne', title: 'L’émetteur tombe en panne', lesson: { code: 'D4', id: 'bilan-liaison' }, template: 'fleuve',
        question: 'En mode Ingénieur, tape « fault tx-off at 12h » dans la console et fais voler un jour. Que devient la mémoire de bord ? Lis le Journal de bord.',
        check: { kind: 'fault', id: 'tx-off' },
        hint: 'Sans émetteur, les données s’accumulent : la piste « Données à bord » monte sans redescendre.',
      },
      {
        id: 'plus-haut-plus-longtemps', title: 'Plus haut, plus longtemps ?', lesson: { code: 'B7', id: 'vie-1a' }, template: 'gaindesat-1a',
        question: 'Passe la chronologie en échelle Vie. Monte l’orbite de 50 km : de combien de jours la durée de vie change-t-elle ?',
        check: { kind: 'fn', fn: 'GLLifetime.lifetimeDays', args: ['orbit.hKm', null, 150], op: '>=', value: 365, unit: 'jours', dec: 0 },
        hint: 'L’air est bien plus rare plus haut : la chute est beaucoup plus lente.',
      },
    ],
  };

  const getPath = (o, p) => String(p).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  const cmp = (v, op, t) => (op === '>=' ? v >= t : op === '<=' ? v <= t : op === '>' ? v > t : op === '<' ? v < t : Math.abs(v - t) < 1e-9);
  const fr = (x, dec = 1) => (x == null || !isFinite(x) ? '?' : (Math.round(x * Math.pow(10, dec)) / Math.pow(10, dec)).toFixed(dec).replace('.', ','));
  function resolveFn(name) { return String(name).split('.').reduce((o, k) => (o == null ? undefined : o[k]), root); }

  /** Check an exercise against the open variant: -> { ok, value, text } (value computed by the engine). */
  function check(ex, ctx) {
    const c = ex && ex.check; if (!c) return { ok: false, value: null, text: 'Exercice sans vérification.' };
    const v = ctx && ctx.v ? ctx.v() : {};
    let value = null, target = c.value;
    if (c.kind === 'fn') {
      const fn = resolveFn(c.fn);
      if (typeof fn !== 'function') return { ok: false, value: null, text: 'Moteur ' + c.fn + ' absent.' };
      value = fn.apply(null, c.args.map(a => (typeof a === 'string' ? getPath(v, a) : a === null ? undefined : a)));
    } else if (c.kind === 'sim') {
      if (!root.GLMissionSim) return { ok: false, value: null, text: 'Moteur de simulation absent.' };
      const s = root.GLMissionSim.run(root.GLStudioFlight && root.GLStudioFlight.simInput ? root.GLStudioFlight.simInput(v) : v, { days: c.days || 1, seed: 42 }).summary();
      value = s[c.metric];
      if (c.valueFrom && getPath(v, c.valueFrom) != null) target = getPath(v, c.valueFrom);
    } else if (c.kind === 'metric') {
      const e = ctx && ctx.evaluate ? ctx.evaluate() : null;
      value = e && e.metrics ? e.metrics[c.metric] : null;
      if (value == null) return { ok: false, value: null, text: 'Valeur non calculée par l’évaluation.' };
    } else if (c.kind === 'fault') {
      const sim = ctx && ctx.sim;
      const ok = !!(sim && sim.faults && sim.faults.some(f => f.id === c.id));
      return { ok, value: ok, text: ok ? 'Panne injectée : regarde la chronologie et le Journal de bord.' : 'La panne n’est pas encore injectée.' };
    }
    const ok = value != null && isFinite(value) && cmp(value, c.op, target);
    return { ok, value, target, text: (ok ? 'Ça tient : ' : 'Pas encore : ') + fr(value, c.dec) + ' ' + (c.unit || '') + ' (objectif ' + c.op.replace('>=', '≥').replace('<=', '≤') + ' ' + fr(target, c.dec) + ').' };
  }
  return { data, list: () => data.exercises.slice(), get: id => data.exercises.find(e => e.id === id) || null, check };
});
