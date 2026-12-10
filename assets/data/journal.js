/* SenSpaceLab v7 — public log of the site (window.GL_JOURNAL), contract docs/v7/contrats.md §9.4. Owner: lot C (C3).
 * Newest first. One neutral sentence per entry. « Depuis ta dernière visite » = entries with date > GLProfile.get('prevVisit').
 * kind: 'mission' | 'source' | 'lecon' | 'outil' | 'correction' | 'donnees'. Material: docs/journal_*.md, rewritten for the public.
 */
(function (root) {
  'use strict';
  const entries = [
    { date: '2026-12-04', kind: 'donnees', text: 'Nouvelle page Données ouvertes : TLE, éléments orbitaux, mesures et trace au sol de GaindéSat-1A, passages au-dessus des 14 chefs-lieux, registre des sources, en CSV et JSON.', href: 'donnees.html', ids: [] },
    { date: '2026-12-04', kind: 'source', text: 'Registre commun des sources : 129 sources, chacune avec sa date de publication et sa date d’ouverture ; recherche et filtre sur la page Sources.', href: 'sources.html', ids: [] },
    { date: '2026-12-04', kind: 'mission', text: 'Veille Annoncé / Réel datée : 13 lignes, dont GaindéSat-1B, 1C, 1D, les constellations et les infrastructures.', href: 'actualites.html#veille', ids: ['gaindesat-1b', 'gaindesat-1c-1d', 'ninki-nanka', 'constellation-securite'] },
    { date: '2026-12-04', kind: 'source', text: 'Vérifié : le catalogue CelesTrak ne contient que GaindéSat-1A ; aucun lancement de GaindéSat-1B constaté.', href: 'sources.html#s-celestrak-gainde', ids: ['gaindesat-1b'] },
    { date: '2026-12-04', kind: 'mission', text: 'Calendrier sourcé : éclipse du 6 février 2027, NewSpace Africa à Dakar du 19 au 23 avril 2027, Semaine mondiale de l’espace.', href: 'actualites.html#calendrier', ids: [] },
    { date: '2026-12-03', kind: 'source', text: 'Toutes les sources de la page Sources rouvertes une à une ; les pages inaccessibles sont signalées comme telles.', href: 'sources.html', ids: [] },
    { date: '2026-12-03', kind: 'correction', text: 'Correction : l’article de l’APS de février 2026 ne mentionne pas le décret de création de l’ASES ; le décret est sourcé par d’autres articles.', href: 'sources.html#s-ases-decret', ids: [] },
    { date: '2026-12-03', kind: 'outil', text: 'Page Observer : 11 couches d’images satellites réelles du Sénégal, chacune datée et créditée.', href: 'observer.html', ids: [] },
  ];
  const J = { version: 7, entries };
  if (typeof module === 'object' && module.exports) module.exports = J;
  root.GL_JOURNAL = J;
})(typeof self !== 'undefined' ? self : this);
