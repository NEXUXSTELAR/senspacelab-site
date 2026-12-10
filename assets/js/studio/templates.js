/* SenSpaceLab v7 — templates of the Atelier (GLStudioTemplates). Plan §5.2 « Gabarits », R5 §7.
 * Classic <script> (window.GLStudioTemplates) and CommonJS (tests/unit/studio-model.test.js).
 * Built from the data (window.GL_MISSIONS: agency sheets of lot C1 with their `reconstruction`, imagined projects of C2 with
 * their `studio` file) and from GLMission.PRESETS as a fallback. Every template opens viable (GLMission.evaluate, test).
 * Order (plan §5.2): « Rejouer la vraie mission » (1A) first, 1B « hypothèse jumeau de 1A » (all H), the announced
 * constellation (number of satellites not published, to choose), FLEUVE, GAAL, TOOL, LYCÉES, PIKINE, FEUX, AIR, LANGUE,
 * MANGROVES, blank page.
 *
 *   GLStudioTemplates.list(env) -> [{ id, title, subtitle, kind, label, line }]
 *   GLStudioTemplates.build(id, env, { now }) -> senspacelab.mission/2 doc (id = template id) | null
 *   GLStudioTemplates.resolve(id) -> canonical id ('constellation' -> 'constellation-securite', '1a' -> 'gaindesat-1a'…)
 *   env = { GL_MISSIONS, GLMission, GLStudioModel }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLStudioTemplates = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ORDER = ['gaindesat-1a', 'gaindesat-1b', 'constellation-securite', 'fleuve', 'gaal', 'tool', 'lycees', 'pikine', 'feux', 'air', 'langue', 'mangroves', 'blank'];
  const ALIAS = { '1a': 'gaindesat-1a', '1b': 'gaindesat-1b', constellation: 'constellation-securite', ndox: 'ndox-net', blanc: 'blank', vide: 'blank' };
  const META = {
    'gaindesat-1a': { title: 'Rejouer la vraie mission', subtitle: 'GaindéSat-1A, 16/08/2024 → 21/01/2026', kind: 'reconstruction', preset: 'gaindesat-1a',
      line: 'Les vrais éléments orbitaux, l’altitude réelle et simulée côte à côte. Les valeurs non publiées sont des hypothèses marquées H.' },
    'gaindesat-1b': { title: 'GaindéSat-1B', subtitle: 'Hypothèse : jumeau de 1A', kind: 'announced', preset: 'gaindesat-1b',
      line: 'Orbite, radio et date non publiées : toutes les valeurs sont des hypothèses.' },
    'constellation-securite': { title: 'Constellation de sécurité', subtitle: 'Annoncé · nombre de satellites non publié', kind: 'announced', preset: 'constellation',
      line: 'Le nombre de satellites n’est pas publié : c’est à toi de le choisir.' },
    blank: { title: 'Page blanche', subtitle: 'Conçue sur cet appareil', kind: 'student', line: 'Un CubeSat 3U à 500 km au-dessus de Dakar, à régler module par module.' },
  };
  const NAMES = { fleuve: 'FLEUVE', gaal: 'GAAL', tool: 'TOOL', lycees: 'LYCÉES', pikine: 'PIKINE', feux: 'FEUX', air: 'AIR', langue: 'LANGUE', mangroves: 'MANGROVES' };
  const clone = o => JSON.parse(JSON.stringify(o));
  const resolve = id => { const k = String(id || '').toLowerCase().trim(); return ALIAS[k] || k; };
  const missionOf = (env, id) => { const G = env.GL_MISSIONS; return G && Array.isArray(G.missions) ? G.missions.find(m => m && m.id === id) || null : null; };

  function list(env = {}) {
    return ORDER.map(id => {
      const m = missionOf(env, id), meta = META[id];
      if (meta) return { id, title: meta.title, subtitle: meta.subtitle, kind: meta.kind, label: kindLabel(env, meta.kind), line: meta.line };
      const M = env.GLMission;
      if (!m && !(M && M.PRESETS && M.PRESETS[id])) return null;
      return { id, title: NAMES[id] || (m && m.title) || id, subtitle: m ? m.title : (M.PRESETS[id].name || ''), kind: 'imagined', label: 'Projet imaginé', line: m ? (m.lead || m.summary || '') : (M.PRESETS[id].goal || '') };
    }).filter(Boolean);
  }
  function kindLabel(env, kind) { const S = env.GLStudioModel; return S ? S.KINDS[kind] : kind; }

  /** Apply the « reconstruction » hypotheses of an agency sheet (paths of GLMission.defaults()) and mark them H. */
  function applyReconstruction(S, doc, rec) {
    if (!rec || !Array.isArray(rec.values)) return doc;
    for (const r of rec.values) {
      const key = S.paramKey(r.path);
      if (!key) continue;
      doc = S.change(doc, 'A', key, r.value).doc;
      doc.provenance['variants.A.' + key] = { kind: r.mark || 'H', note: r.why || '' };
    }
    return doc;
  }

  function build(id, env = {}, o = {}) {
    const S = env.GLStudioModel, M = env.GLMission;
    id = resolve(id);
    if (!S) return null;
    const now = o.now;
    let doc = null;
    if (id === 'blank') {
      doc = S.create('student', null, { id: o.id || 'm-' + (now != null ? Number(now).toString(36) : 'blank'), now });
      doc.name = 'Ma mission';
      // a 3U imager that holds on opening: one 3-band image a day, 38,4 kbit/s towards a Yagi in Dakar
      for (const [k, v] of [['payload.imagesPerDay', 1], ['comm.down.rb', 38400], ['comm.down.eirpW', 2], ['ground.ant', 'yagi']]) doc = S.change(doc, 'A', k, v).doc;
      doc.need.text = '';
      return S.normalize(doc);
    }
    const m = missionOf(env, id);
    if (m && m.studio) {
      doc = S.normalize(clone(m.studio));
      doc.id = id; doc.name = NAMES[id] || doc.name;
      const cons = (m.steps && m.steps.orbitGround && m.steps.orbitGround.constellation) || [];
      const ret = cons.find(c => c.retained) || cons[0];
      if (ret && Array.isArray(ret.targets)) doc.need.targets = clone(ret.targets);
      doc.template = id;
    } else {
      const meta = META[id];
      const presetId = meta ? meta.preset : id;
      const p = M && M.PRESETS && M.PRESETS[presetId];
      if (!p) return null;
      doc = S.create(meta ? meta.kind : 'imagined', clone(p), { id, now });
      doc.name = meta ? (id === 'gaindesat-1a' ? 'GaindéSat-1A' : id === 'gaindesat-1b' ? 'GaindéSat-1B' : 'Constellation de sécurité') : (NAMES[id] || p.name);
      doc.need = Object.assign(doc.need, { problemId: p.need || '', text: p.goal || '' });
      doc.template = id;
      if (m) {
        doc.need.text = m.summary || doc.need.text;
        doc = applyReconstruction(S, doc, m.reconstruction);
      }
      const pv = doc.provenance;
      if (id === 'gaindesat-1a') {
        pv['variants.A.orbit.hKm'] = { kind: 'S', src: 'celestrak', note: 'altitude du premier TLE publié (CelesTrak)' };
        pv['variants.A.orbit.sso'] = { kind: 'S', src: 'celestrak', note: 'inclinaison des TLE publiés' };
        pv['variants.A.platform.size'] = { kind: 'S', src: 'gunter', note: 'CubeSat 1U' };
        doc.replay = { mission: 'gaindesat-1a', source: 'tle', note: 'Une tension n’est pas un état de charge.' };
        doc.variants.A.label = 'Reconstitution, hypothèses de l’Atelier';
      } else if (id === 'gaindesat-1b') {
        for (const k of Object.keys(S.PARAMS)) if (!pv['variants.A.' + k]) pv['variants.A.' + k] = { kind: 'H', note: 'Hypothèse « jumeau de 1A » : rien n’est publié.' };
        doc.variants.A.label = 'Hypothèse : jumeau de 1A';
      } else if (id === 'constellation-securite') {
        for (const k of Object.keys(S.PARAMS)) if (!pv['variants.A.' + k]) pv['variants.A.' + k] = { kind: 'H', note: 'Hypothèse de l’Atelier : rien n’est publié.' };
        pv['variants.A.orbit.nSat'] = { kind: 'H', note: 'Nombre de satellites non publié : à toi de le choisir.' };
        doc.variants.A.label = 'Un satellite de la constellation (hypothèses)';
        doc.need.text = doc.need.text || 'Surveiller la mer et les frontières.';
      }
    }
    if (now != null) doc.created = doc.updated = new Date(now).toISOString();
    return S.normalize(doc);
  }
  return { ORDER, list, build, resolve };
});
