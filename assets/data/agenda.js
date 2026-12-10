/* SenSpaceLab v7 — sourced calendar of space events for Senegal (window.GL_AGENDA), contract docs/v7/contrats.md §9.5.
 * Owner: lot C (C3). Rules: an event without an opened source does not enter; times are GMT (legal time in Senegal);
 * satellite passes are NOT listed here (their accuracy decays with the age of the TLE, plan R7 §3.3).
 * yearly: true = same dates every year (the page shows the next occurrence). Every src is an id of window.GL_SOURCES.
 */
(function (root) {
  'use strict';
  const events = [
    { id: 'eclipse-2027-02-06', date: '2027-02-06', tz: 'GMT', kind: 'ciel',
      title: 'Éclipse partielle du Soleil vue du Sénégal',
      place: 'Tout le Sénégal ; heures par ville dans la page Escale',
      src: 'eclipse-2027-nasa', verified: '2026-12-04', href: 'escale.html',
      note: 'Éclipse annulaire ailleurs dans le monde ; partielle au Sénégal. Ne jamais regarder le Soleil sans protection.' },
    { id: 'newspace-africa-2027', date: '2027-04-19', end: '2027-04-23', tz: 'GMT', kind: 'evenement',
      title: 'NewSpace Africa Conference, 6ᵉ édition', place: 'Dakar',
      src: 'newspace', verified: '2026-12-04', href: null,
      note: 'Conférence annoncée par l’organisateur, accueillie par le ministère de l’Enseignement supérieur.' },
    { id: 'world-space-week', date: '2027-10-04', end: '2027-10-10', tz: 'GMT', kind: 'ecole', yearly: true,
      title: 'Semaine mondiale de l’espace', place: 'Partout, dont les écoles',
      src: 'worldspaceweek', verified: '2026-12-04', href: 'enseignants.html',
      note: 'Du 4 au 10 octobre chaque année.' },
    { id: 'anniversaire-lancement-1a', date: '2027-08-16', tz: 'GMT', kind: 'lancement', yearly: true,
      title: 'Anniversaire du lancement de GaindéSat-1A (16 août 2024)', place: 'Vandenberg (Californie)',
      src: 'lancement', verified: '2026-12-03', href: 'missions.html?m=gaindesat-1a' },
    { id: 'anniversaire-rentree-1a', date: '2027-01-21', tz: 'GMT', kind: 'lancement', yearly: true,
      title: 'Anniversaire de la rentrée de GaindéSat-1A (21 janvier 2026)', place: null,
      src: 'celestrak', verified: '2026-12-03', href: 'missions.html?m=gaindesat-1a' },
  ];
  events.sort((a, b) => a.date.localeCompare(b.date));
  const A = { version: 7, checked: '2026-12-04', events };
  if (typeof module === 'object' && module.exports) module.exports = A;
  root.GL_AGENDA = A;
})(typeof self !== 'undefined' ? self : this);
