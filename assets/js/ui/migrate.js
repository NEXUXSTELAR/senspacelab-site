/* SenSpaceLab — v6 -> v7 migration of what the learner keeps on the device (GLMigrate). Plan §3.2, contrats §6.
 * Reads the 14 v6 keys ONCE (v6 wrote them under the project's former name; partials/storage-rename.html moves them to
 * 'senspacelab.*' before this script runs) and writes the v7 keys, WITHOUT deleting the old ones (kept one version).
 * Classic <script> (runs at load, before the shell) and CommonJS (tests/unit/migrate.test.js with a fake storage).
 *
 * v6 key                       -> v7
 *   senspacelab.level            -> senspacelab.profile.v1 .depth (college -> decouverte ; lycee, terminale -> lycee ; universite -> ingenieur)
 *   senspacelab.expert ('1')     -> senspacelab.profile.v1 .depth = 'ingenieur' when no level says otherwise
 *   senspacelab.profil           -> senspacelab.profile.v1 .name (first name of the current carnet)
 *   senspacelab.last             -> senspacelab.profile.v1 .resume { title, url }
 *   senspacelab.theme            -> dropped (v7 is light only; the key is left untouched)
 *   senspacelab.atelier.v1       -> senspacelab.open.v1 (the current project becomes the open mission, verdict unknown)
 *                                 senspacelab.studio.v2 is written by the Atelier (lot F Atelier) from atelier.v1, not here
 *   senspacelab.v1, senspacelab.carnet[.<name>], senspacelab.carte, senspacelab.etabli, senspacelab.escale.ville, senspacelab.q,
 *   senspacelab.veillee          -> kept as they are: same format in v7, read by the same modules
 *   senspacelab.mission          -> not a storage key: the format id of exported mission files (kept)
 * Marker: 'senspacelab.migrated.v7' = { date, from: [keys found], wrote: [keys written] }.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLMigrate = api; try { if (root.localStorage) api.run(root.localStorage); } catch (e) { /* private mode */ } }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MARK = 'senspacelab.migrated.v7';
  const KEYS = {
    atelier: { key: 'senspacelab.atelier.v1', to: 'open' },
    carnet: { key: 'senspacelab.carnet', to: 'kept' },
    carte: { key: 'senspacelab.carte', to: 'kept' },
    escale: { key: 'senspacelab.escale.ville', to: 'kept' },
    etabli: { key: 'senspacelab.etabli', to: 'kept' },
    expert: { key: 'senspacelab.expert', to: 'profile' },
    last: { key: 'senspacelab.last', to: 'profile' },
    level: { key: 'senspacelab.level', to: 'profile' },
    mission: { key: 'senspacelab.mission', to: 'format' },
    profil: { key: 'senspacelab.profil', to: 'profile' },
    q: { key: 'senspacelab.q', to: 'kept' },
    theme: { key: 'senspacelab.theme', to: 'dropped' },
    v1: { key: 'senspacelab.v1', to: 'kept' },
    veillee: { key: 'senspacelab.veillee', to: 'kept' },
  };
  /* Every key the learner keeps on this device in v7 (contrats §6.1): the single list for « Moi » to export and erase
   * (carnet.js, lot I / Z5). New v7 keys are not migrated (they did not exist in v6). `prefix: true` = the key and its
   * '.<suffix>' variants (senspacelab.carnet.<prénom>). Device-only state (commands, panels, migration marker) is not listed. */
  const USER_KEYS = [
    { key: 'senspacelab.profile.v1', owner: 'Fondation', what: 'profil : profondeur, mouvement, prénom, Reprendre' },
    { key: 'senspacelab.v1', owner: 'v6 GLProgress', what: 'défis réussis' },
    { key: 'senspacelab.carnet', owner: 'Moi', what: 'carnet', prefix: true },
    { key: 'senspacelab.profil', owner: 'Moi', what: 'carnet courant' },
    { key: 'senspacelab.studio.v2', owner: 'Atelier', what: 'mes missions (dossiers v2)' },
    { key: 'senspacelab.atelier.v1', owner: 'Atelier v6', what: 'projets v6, gardés' },
    { key: 'senspacelab.open.v1', owner: 'Atelier', what: 'mission ouverte' },
    { key: 'senspacelab.folds.v1', owner: 'Coque', what: 'sections repliées ou dépliées' },
    { key: 'senspacelab.open.inbox.v1', owner: 'tous', what: 'valeurs envoyées à la mission ouverte' },
    { key: 'senspacelab.atelier.ideas.v1', owner: 'Atelier (idées)', what: 'Tableau d’idées' },
    { key: 'senspacelab.cours.v1', owner: 'Cours', what: 'progression des leçons et décisions' },
    { key: 'senspacelab.cours.annales.v1', owner: 'Cours', what: 'réponses aux annales' },
    { key: 'senspacelab.missions.pins.v1', owner: 'Missions', what: 'missions épinglées' },
    { key: 'senspacelab.missions.filter.v1', owner: 'Missions', what: 'filtre de la Salle des missions' },
    { key: 'senspacelab.observer.pins.v1', owner: 'Observer', what: 'épingles d’Observer' },
    { key: 'senspacelab.carte', owner: 'Observer', what: 'mesures et enquêtes' },
    { key: 'senspacelab.enseignants.plans.v1', owner: 'Enseignants', what: 'ordre des séances' },
    { key: 'senspacelab.veillee', owner: 'Enseignants', what: 'mode classe' },
    { key: 'senspacelab.etabli', owner: 'Cours', what: 'expériences de l’Établi' },
    { key: 'senspacelab.escale.ville', owner: 'Simulations', what: 'ville de l’escale' },
    { key: 'senspacelab.q', owner: 'Cours', what: 'questions' },
    { key: 'senspacelab.tp.v1', owner: 'TP guidés', what: 'TP guidés : étapes, mesures et réponses' },
    { key: 'senspacelab.tp.suivi.v1', owner: 'TP guidés', what: 'fiche de suivi de la classe (enseignant)' },
  ];
  const DEPTH_OF_LEVEL = { college: 'decouverte', lycee: 'lycee', terminale: 'lycee', universite: 'ingenieur' };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };

  /** Pure on a Storage-like object { getItem, setItem }. Returns the report; does nothing if already done (unless force). */
  function run(store, opts = {}) {
    if (!opts.force && store.getItem(MARK)) return { skipped: true };
    const found = Object.values(KEYS).map(k => k.key).filter(k => store.getItem(k) != null);
    const wrote = [];
    const profile = parse(store.getItem('senspacelab.profile.v1')) || {};
    const before = JSON.stringify(profile);
    const level = store.getItem('senspacelab.level');
    if (!profile.depth) {
      if (DEPTH_OF_LEVEL[level]) profile.depth = DEPTH_OF_LEVEL[level];
      else if (store.getItem('senspacelab.expert') === '1') profile.depth = 'ingenieur';
    }
    const name = store.getItem('senspacelab.profil');
    if (name && !profile.name) profile.name = name;
    const last = parse(store.getItem('senspacelab.last'));
    if (last && typeof last.u === 'string' && /^[\w/.-]+\.html([?#][\w=&.%-]*)?$/.test(last.u) && !profile.resume) profile.resume = { title: String(last.t || '').slice(0, 120), url: last.u };
    if (JSON.stringify(profile) !== before) { profile.v = 1; store.setItem('senspacelab.profile.v1', JSON.stringify(profile)); wrote.push('senspacelab.profile.v1'); }
    const at = parse(store.getItem('senspacelab.atelier.v1'));
    if (at && at.current && at.projects && at.projects[at.current] && !store.getItem('senspacelab.open.v1')) {
      const d = at.projects[at.current];
      const nameOf = (d && (d.name || d.title)) || 'Ma mission';
      store.setItem('senspacelab.open.v1', JSON.stringify({ v: 1, rev: 1, id: String(at.current), name: String(nameOf).slice(0, 60), variant: '', verdict: null, verdictLabel: '', kind: 'student', href: 'atelier.html?m=' + encodeURIComponent(at.current), updated: new Date(opts.now || Date.now()).toISOString(), source: 'migrate' }));
      wrote.push('senspacelab.open.v1');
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
