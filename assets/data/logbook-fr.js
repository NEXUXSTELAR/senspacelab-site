/* SenSpaceLab v7 — sentences of the Journal de bord (lot F3). Written by hand, no AI, no random choice.
 * Classic script (window.GL_LOGBOOK_FR) and CommonJS (tests/unit/logbook.test.js).
 * Placeholders: {d} day after launch (J+0 is the first day), {hm} hour UTC, {station}, {el} degrees, {dur} minutes,
 * {n} count, {min} minutes, {soc} percent, {fault} name of the fault, {mb} megabytes, {date} long date.
 * French typography: no-break space before « : » and « % », narrow no-break space before « ; ».
 * A sentence only repeats what the engine computed (GLMissionSim events and summary): no number is typed here.
 */
(function (root, factory) {
  const data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  else root.GL_LOGBOOK_FR = data;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    version: 1,
    lang: 'fr',
    // a day of the logbook
    day: 'Jour {n} · {date}',
    // contacts with the ground
    contactFirst: 'J+{d}, {hm} UTC : premier contact avec {station}, élévation maximale {el}°, {dur} min.',
    contact: 'J+{d}, {hm} UTC : contact avec {station}, élévation maximale {el}°, {dur} min.',
    contactsGroup: 'J+{d} : {n} contacts dans la journée, {min} min au total ; le plus haut avec {station}, à {el}°.',
    contactsNone: 'J+{d} : aucun contact avec le sol de la journée.',
    missed: 'J+{d}, {hm} UTC : passage au-dessus de {station}, sans écoute au sol.',
    missedGroup: 'J+{d} : {n} passages sans écoute au sol.',
    // light and shadow
    eclipseFirst: 'J+{d}, {hm} UTC : première entrée dans l’ombre de la Terre.',
    eclipseGroup: 'J+{d} : {n} passages dans l’ombre de la Terre, {min} min chacun en moyenne.',
    eclipseGroupOne: 'J+{d} : un passage dans l’ombre de la Terre, {min} min.',
    // on-board modes
    deployEnd: 'J+{d}, {hm} UTC : déploiement terminé, le satellite passe en fonctionnement normal.',
    safeIn: 'J+{d}, {hm} UTC : passage en mode survie, batterie à {soc} %. La charge utile et l’émetteur sont coupés.',
    safeInReset: 'J+{d}, {hm} UTC : mode survie après le redémarrage de l’ordinateur de bord.',
    safeOut: 'J+{d}, {hm} UTC : reprise du fonctionnement normal, batterie à {soc} %.',
    batteryEmpty: 'J+{d}, {hm} UTC : la batterie est vide.',
    // data
    memoryFull: 'J+{d}, {hm} UTC : la mémoire de bord est pleine ; les nouvelles données sont perdues jusqu’au prochain contact.',
    // faults
    fault: 'J+{d}, {hm} UTC : panne injectée, {fault}.',
    recovery: 'J+{d}, {hm} UTC : émetteur rétabli.',
    // closing lines, from GLMissionSim.summary()
    end: 'Fin de la fenêtre de vol après {n} jours : {mb} Mo descendus, état de charge minimal {soc} %.',
    endSafe: 'Le satellite a passé {h} h en mode survie.',
    endLost: '{mb} Mo de données ont été perdus.',
    empty: 'Rien n’est encore écrit. Fais voler la mission (touche P) : le journal se remplit au fil du vol.',
    months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    // a group starts at this many events of the same kind in one day
    groupFrom: 3,
  };
});
