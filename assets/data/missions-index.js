/* SenSpaceLab v7 — window.GL_MISSIONS_INDEX: a light index of the mission sheets (a few KiB) for the pages that only
 * need to name or count them (the home page: the « Suivre » door and the register band), without loading
 * data/missions.js + data/missions-imagined.js (about 217 KiB). Owner: agent P2 (v7, 4/12/2026).
 * One entry per sheet, same order as GL_MISSIONS.missions: { id, status, group, short, title, impact? }
 *   short  = the name the Atelier gives the mission (studio.name without its bracket), else its title ;
 *   impact = rank.impact when the sheet has one.
 * Kept in step with the sheets by tests/unit/missions-index.test.js: when a sheet changes, regenerate this list. */
(function (root) {
  'use strict';
  const GL_MISSIONS_INDEX = {
    version: 7, checked: '2026-12-04',
    missions: [
      { id: "gaindesat-1a", status: "ended", group: "agency", short: "GaindéSat-1A", title: "GaindéSat-1A" },
      { id: "gaindesat-1b", status: "announced", group: "agency", short: "GaindéSat-1B", title: "GaindéSat-1B" },
      { id: "gaindesat-1c-1d", status: "announced", group: "agency", short: "GaindéSat-1C et 1D", title: "GaindéSat-1C et 1D" },
      { id: "constellation-securite", status: "announced", group: "agency", short: "Constellation de sécurité", title: "Constellation de sécurité" },
      { id: "ninki-nanka", status: "announced", group: "agency", short: "Ninki Nanka", title: "Ninki Nanka" },
      { id: "khombole", status: "real", group: "agency", short: "Observatoire de Khombole", title: "Observatoire de Khombole" },
      { id: "diamniadio", status: "real", group: "agency", short: "Centre de contrôle de Diamniadio", title: "Centre de contrôle de Diamniadio" },
      { id: "centre-donnees", status: "announced", group: "agency", short: "Centre de traitement des données spatiales", title: "Centre de traitement des données spatiales" },
      { id: "fleuve", status: "imagined", group: "senspacelab", short: "FLEUVE", title: "Alerte crues du fleuve Sénégal", impact: 5 },
      { id: "gaal", status: "imagined", group: "senspacelab", short: "GAAL", title: "Sécurité des pêcheurs de Saint-Louis", impact: 5 },
      { id: "tool", status: "imagined", group: "senspacelab", short: "TOOL", title: "NDVI, pluie et assurance indicielle dans le bassin arachidier", impact: 4 },
      { id: "lycees", status: "imagined", group: "senspacelab", short: "Réseau des lycées", title: "14 stations sol dans les lycées régionaux", impact: 3 },
      { id: "pikine", status: "imagined", group: "senspacelab", short: "PIKINE", title: "Capteurs de niveau et cartes radar des inondations de la banlieue", impact: 4 },
      { id: "feux", status: "imagined", group: "senspacelab", short: "FEUX", title: "Alerte aux villages à partir des feux détectés par satellite", impact: 3 },
      { id: "air", status: "imagined", group: "senspacelab", short: "AIR", title: "Brume sèche et santé : capteurs de poussière dans les lycées", impact: 3 },
      { id: "langue", status: "imagined", group: "senspacelab", short: "LANGUE", title: "Trait de côte de la Langue de Barbarie", impact: 4 },
      { id: "mangroves", status: "imagined", group: "senspacelab", short: "MANGROVES", title: "Suivi des replantations du Saloum par les écoles", impact: 2 },
      { id: "ndox-net", status: "imagined", group: "senspacelab", short: "NDOX-NET", title: "NDOX-NET, une petite constellation de collecte partagée" },
    ],
  };
  GL_MISSIONS_INDEX.count = status => GL_MISSIONS_INDEX.missions.filter(m => m.status === status).length;
  root.GL_MISSIONS_INDEX = GL_MISSIONS_INDEX;
  if (typeof module === 'object' && module.exports) module.exports = GL_MISSIONS_INDEX;
})(typeof window !== 'undefined' ? window : globalThis);
