/* GaindéLab — v6 -> v7 migration of what the learner keeps on the device (GLMigrate). Plan §3.2, contrats §6.
 * Reads the 14 'gaindelab.*' keys of v6 ONCE and writes the v7 keys, WITHOUT deleting the old ones (kept one version).
 * Classic <script> (runs at load, before the shell) and CommonJS (tests/unit/migrate.test.js with a fake storage).
 *
 * v6 key                       -> v7
 *   gaindelab.level            -> gaindelab.profile.v1 .depth (college -> decouverte ; lycee, terminale -> lycee ; universite -> ingenieur)
 *   gaindelab.expert ('1')     -> gaindelab.profile.v1 .depth = 'ingenieur' when no level says otherwise
 *   gaindelab.profil           -> gaindelab.profile.v1 .name (first name of the current carnet)
 *   gaindelab.last             -> gaindelab.profile.v1 .resume { title, url }
 *   gaindelab.theme            -> dropped (v7 is light only; the key is left untouched)
 *   gaindelab.atelier.v1       -> gaindelab.open.v1 (the current project becomes the open mission, verdict unknown)
 *                                 gaindelab.studio.v2 is written by the Atelier (lot F Atelier) from atelier.v1, not here
 *   gaindelab.v1, gaindelab.carnet[.<name>], gaindelab.carte, gaindelab.etabli, gaindelab.escale.ville, gaindelab.q,
 *   gaindelab.veillee          -> kept as they are: same format in v7, read by the same modules
 *   gaindelab.mission          -> not a storage key: the format id of exported mission files (kept)
 * Marker: 'gaindelab.migrated.v7' = { date, from: [keys found], wrote: [keys written] }.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLMigrate = api; try { if (root.localStorage) api.run(root.localStorage); } catch (e) { /* private mode */ } }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MARK = 'gaindelab.migrated.v7';
  const KEYS = {
    atelier: { key: 'gaindelab.atelier.v1', to: 'open' },
    carnet: { key: 'gaindelab.carnet', to: 'kept' },
    carte: { key: 'gaindelab.carte', to: 'kept' },
    escale: { key: 'gaindelab.escale.ville', to: 'kept' },
    etabli: { key: 'gaindelab.etabli', to: 'kept' },
    expert: { key: 'gaindelab.expert', to: 'profile' },
    last: { key: 'gaindelab.last', to: 'profile' },
    level: { key: 'gaindelab.level', to: 'profile' },
    mission: { key: 'gaindelab.mission', to: 'format' },
    profil: { key: 'gaindelab.profil', to: 'profile' },
    q: { key: 'gaindelab.q', to: 'kept' },
    theme: { key: 'gaindelab.theme', to: 'dropped' },
    v1: { key: 'gaindelab.v1', to: 'kept' },
    veillee: { key: 'gaindelab.veillee', to: 'kept' },
  };
  /* Every key the learner keeps on this device in v7 (contrats §6.1): the single list for « Moi » to export and erase
   * (carnet.js, lot I / Z5). New v7 keys are not migrated (they did not exist in v6). `prefix: true` = the key and its
   * '.<suffix>' variants (gaindelab.carnet.<prénom>). Device-only state (commands, panels, migration marker) is not listed. */
  const USER_KEYS = [
    { key: 'gaindelab.profile.v1', owner: 'Fondation', what: 'profil : profondeur, mouvement, prénom, Reprendre' },
    { key: 'gaindelab.v1', owner: 'v6 GLProgress', what: 'défis réussis' },
    { key: 'gaindelab.carnet', owner: 'Moi', what: 'carnet', prefix: true },
    { key: 'gaindelab.profil', owner: 'Moi', what: 'carnet courant' },
    { key: 'gaindelab.studio.v2', owner: 'Atelier', what: 'mes missions (dossiers v2)' },
    { key: 'gaindelab.atelier.v1', owner: 'Atelier v6', what: 'projets v6, gardés' },
    { key: 'gaindelab.open.v1', owner: 'Atelier', what: 'mission ouverte' },
    { key: 'gaindelab.folds.v1', owner: 'Coque', what: 'sections repliées ou dépliées' },
    { key: 'gaindelab.open.inbox.v1', owner: 'tous', what: 'valeurs envoyées à la mission ouverte' },
    { key: 'gaindelab.atelier.ideas.v1', owner: 'Atelier (idées)', what: 'Tableau d’idées' },
    { key: 'gaindelab.cours.v1', owner: 'Cours', what: 'progression des leçons et décisions' },
    { key: 'gaindelab.cours.annales.v1', owner: 'Cours', what: 'réponses aux annales' },
    { key: 'gaindelab.missions.pins.v1', owner: 'Missions', what: 'missions épinglées' },
    { key: 'gaindelab.missions.filter.v1', owner: 'Missions', what: 'filtre de la Salle des missions' },
    { key: 'gaindelab.observer.pins.v1', owner: 'Observer', what: 'épingles d’Observer' },
    { key: 'gaindelab.carte', owner: 'Observer', what: 'mesures et enquêtes' },
    { key: 'gaindelab.enseignants.plans.v1', owner: 'Enseignants', what: 'ordre des séances' },
    { key: 'gaindelab.veillee', owner: 'Enseignants', what: 'mode classe' },
    { key: 'gaindelab.etabli', owner: 'Cours', what: 'expériences de l’Établi' },
    { key: 'gaindelab.escale.ville', owner: 'Simulations', what: 'ville de l’escale' },
    { key: 'gaindelab.q', owner: 'Cours', what: 'questions' },
  ];
  const DEPTH_OF_LEVEL = { college: 'decouverte', lycee: 'lycee', terminale: 'lycee', universite: 'ingenieur' };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };

  /** Pure on a Storage-like object { getItem, setItem }. Returns the report; does nothing if already done (unless force). */
  function run(store, opts = {}) {
    if (!opts.force && store.getItem(MARK)) return { skipped: true };
    const found = Object.values(KEYS).map(k => k.key).filter(k => store.getItem(k) != null);
    const wrote = [];
    const profile = parse(store.getItem('gaindelab.profile.v1')) || {};
    const before = JSON.stringify(profile);
    const level = store.getItem('gaindelab.level');
    if (!profile.depth) {
      if (DEPTH_OF_LEVEL[level]) profile.depth = DEPTH_OF_LEVEL[level];
      else if (store.getItem('gaindelab.expert') === '1') profile.depth = 'ingenieur';
    }
    const name = store.getItem('gaindelab.profil');
    if (name && !profile.name) profile.name = name;
    const last = parse(store.getItem('gaindelab.last'));
    if (last && typeof last.u === 'string' && /^[\w/.-]+\.html([?#][\w=&.%-]*)?$/.test(last.u) && !profile.resume) profile.resume = { title: String(last.t || '').slice(0, 120), url: last.u };
    if (JSON.stringify(profile) !== before) { profile.v = 1; store.setItem('gaindelab.profile.v1', JSON.stringify(profile)); wrote.push('gaindelab.profile.v1'); }
    const at = parse(store.getItem('gaindelab.atelier.v1'));
    if (at && at.current && at.projects && at.projects[at.current] && !store.getItem('gaindelab.open.v1')) {
      const d = at.projects[at.current];
      const nameOf = (d && (d.name || d.title)) || 'Ma mission';
      store.setItem('gaindelab.open.v1', JSON.stringify({ v: 1, rev: 1, id: String(at.current), name: String(nameOf).slice(0, 60), variant: '', verdict: null, verdictLabel: '', kind: 'student', href: 'atelier.html?m=' + encodeURIComponent(at.current), updated: new Date(opts.now || Date.now()).toISOString(), source: 'migrate' }));
      wrote.push('gaindelab.open.v1');
    }
    const report = { date: new Date(opts.now || Date.now()).toISOString(), from: found, wrote };
    store.setItem(MARK, JSON.stringify(report));
    return report;
  }
  /** Keys of USER_KEYS present in a Storage-like object (with its key(i)/length), prefixed keys expanded. */
  function userKeys(store) {
    const all = [];
    try { for (let i = 0; i < store.length; i++) all.push(store.key(i)); } catch (e) { /* */ }
    return all.filter(k => k && USER_KEYS.some(u => k === u.key || (u.prefix && k.startsWith(u.key + '.')))).sort();
  }
  return { KEYS, MARK, DEPTH_OF_LEVEL, USER_KEYS, userKeys, run };
});
