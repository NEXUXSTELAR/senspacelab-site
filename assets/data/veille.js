/* SenSpaceLab v7 — dated watch « Annoncé / Réel » (window.GL_VEILLE), contract docs/v7/contrats.md §9.3. Owner: lot C (C3).
 * Rules: neutral wording; an announcement without a date ends with '?' (never invented); no struck date, no judgement.
 * We write « date annoncée la plus récente : … ; aucun lancement constaté au <verified> ».
 * Every src is an id of window.GL_SOURCES. verified = day the state was last checked against its sources
 * (tools/check-veille.js warns beyond 90 days). history (optional, added by C3): dated announcements, oldest first.
 */
(function (root) {
  'use strict';
  const LABEL = { ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé' };
  const items = [
    { id: 'gaindesat-1a', subject: 'GaindéSat-1A', kind: 'satellite', status: 'ended',
      announced: { date: '2024-05', src: 'ndarinfo-2024' },
      real: { date: '2024-08-16', src: 'lancement', end: '2026-01-21', endSrc: 'celestrak' },
      expected: null, verified: '2026-12-04', mission: 'gaindesat-1a',
      note: 'Premier satellite du Sénégal, CubeSat 1U. Lancé le 16 août 2024, rentré dans l’atmosphère le 21 janvier 2026.',
      history: [
        { date: '2024-05-23', text: 'Lancement annoncé, au service de l’environnement (relevé des stations de la DGPRE).', src: 'ndarinfo-2024' },
        { date: '2024-08-16', text: 'Lancement depuis Vandenberg.', src: 'lancement' },
        { date: '2026-01-21', text: 'Rentrée dans l’atmosphère, fin de mission.', src: 'fin-mission' },
      ] },
    { id: 'gaindesat-1b', subject: 'GaindéSat-1B', kind: 'satellite', status: 'announced',
      announced: { date: '2026-03-12', src: 'fin-mission' },
      real: null, expected: '2026-07', verified: '2026-12-04', mission: 'gaindesat-1b',
      note: 'Date annoncée la plus récente : l’été 2026. Aucun lancement constaté au 4 décembre 2026 : le catalogue CelesTrak ne contient que GaindéSat-1A.',
      check: 'celestrak-gainde',
      history: [
        { date: '2025-11-26', text: 'Jumeau de 1A ; lancement prévu en mars 2026.', src: '1b-serie1' },
        { date: '2026-01-15', text: 'Lancement annoncé pour 2026 (annonce au CHEDS).', src: '1b-annonce' },
        { date: '2026-02-02', text: 'Satellite intégré et assemblé par des ingénieurs sénégalais ; lancement annoncé pour 2026.', src: '1b-spaceinafrica' },
        { date: '2026-03-12', text: 'Attendu pour l’été 2026.', src: 'fin-mission' },
        { date: '2026-04-17', text: 'Montage au CSUM : salle propre, essais en vibrations.', src: 'oumy-thiam' },
      ] },
    { id: 'gaindesat-1c', subject: 'GaindéSat-1C', kind: 'satellite', status: 'announced',
      announced: { date: '2026-03-12', src: 'fin-mission' },
      real: null, expected: '?', verified: '2026-12-04', mission: 'gaindesat-1c-1d',
      note: 'Cité comme satellite suivant, sans date. Une charge utile « 100 % nationale » est en développement ; son rattachement à 1C n’est pas confirmé.',
      history: [
        { date: '2025-11-26', text: 'Charge utile « 100 % nationale » en développement.', src: '1b-serie1' },
        { date: '2026-03-12', text: '1C cité après 1B, sans date.', src: 'fin-mission' },
      ] },
    { id: 'gaindesat-1d', subject: 'GaindéSat-1D', kind: 'satellite', status: 'announced',
      announced: { date: '2026-03-12', src: 'competences' },
      real: null, expected: '?', verified: '2026-12-04', mission: 'gaindesat-1c-1d',
      note: 'À assembler au Sénégal, sans date. Aucune salle d’intégration au Sénégal n’est documentée publiquement au 4 décembre 2026.',
      history: [
        { date: '2026-03-12', text: '1D annoncé, à assembler au Sénégal.', src: 'competences' },
      ] },
    { id: 'ninki-nanka', subject: 'Constellation Ninki Nanka', kind: 'programme', status: 'announced',
      announced: { date: '2026-03-12', src: 'fin-mission' },
      real: null, expected: '2028', verified: '2026-12-04', mission: 'ninki-nanka',
      note: 'Constellation d’observation de la Terre (agriculture, environnement, urbanisme) annoncée pour 2028. Nombre de satellites, capteur et orbite non publiés.',
      history: [
        { date: '2025-11-26', text: 'Constellation « en phase d’étude ».', src: '1b-serie1' },
        { date: '2026-03-12', text: 'Annoncée pour 2028.', src: 'fin-mission' },
        { date: '2026-03-12', text: 'Premiers lancements de la constellation vers 2028.', src: 'competences' },
      ] },
    { id: 'constellation-securite', subject: 'Constellation de sécurité (ASES et état-major général des armées)', kind: 'programme', status: 'announced',
      announced: { date: '2025-06-05', src: 'memo-constellation' },
      real: null, expected: '?', verified: '2026-12-04', mission: 'constellation-securite',
      note: 'Protocole d’accord de cinq ans signé le 5 juin 2025. En février 2026, « deux premiers satellites d’une constellation qui en comptera sept » ; aucune date de lancement publiée. Le lien avec Ninki Nanka n’est pas confirmé.',
      history: [
        { date: '2025-04-04', text: 'Projet de constellation pour la surveillance des frontières.', src: 'frontieres' },
        { date: '2025-06-05', text: 'Protocole d’accord ASES et état-major général des armées, cinq ans.', src: 'memo-constellation' },
        { date: '2026-02-18', text: 'Deux premiers satellites d’une constellation de sept.', src: 'ases-strategie' },
        { date: '2026-10-28', text: 'Constellation dédiée à la souveraineté, à la surveillance maritime et au contrôle des frontières ; nombre non précisé.', src: 'constellation' },
      ] },
    { id: 'khombole', subject: 'Observatoire astronomique de Khombole', kind: 'infrastructure', status: 'real',
      announced: { date: '2025-11-13', src: 'khombole' },
      real: { date: '2025-11-13', src: 'khombole-seneweb' },
      expected: '?', verified: '2026-12-04', mission: 'khombole',
      note: 'Première pierre posée le 13 novembre 2025. Durée des travaux et avancement non publiés.',
      history: [
        { date: '2025-11-13', text: 'Première pierre : télescope de 600 mm, télescopes C14, institut de formation.', src: 'khombole-seneweb' },
      ] },
    { id: 'diamniadio', subject: 'Centre de contrôle de Diamniadio', kind: 'infrastructure', status: 'real',
      announced: { date: '2024-05-23', src: 'ndarinfo-2024' },
      real: { date: '2024-05-23', src: 'ndarinfo-2024' },
      expected: null, verified: '2026-12-04', mission: 'diamniadio',
      note: 'Centre de contrôle qui reçoit les données de GaindéSat-1A. Aucun détail technique publié.',
      history: [
        { date: '2024-05-23', text: 'Données de 1A renvoyées au centre de contrôle de Diamniadio.', src: 'ndarinfo-2024' },
        { date: '2024-08-26', text: 'Station de réception au centre de contrôle de Diamniadio.', src: 'esp-sensat' },
      ] },
    { id: 'centre-donnees', subject: 'Centre de traitement des données spatiales', kind: 'infrastructure', status: 'announced',
      announced: { date: '2026-05-20', src: 'ssw2026' },
      real: null, expected: '?', verified: '2026-12-04', mission: 'centre-donnees',
      note: 'Annoncé pendant la Senegal Space Week 2026, sans lieu ni date.',
      history: [
        { date: '2026-05-20', text: 'Centre de traitement des données spatiales annoncé.', src: 'ssw2026' },
      ] },
    { id: 'accord-cnes', subject: 'Accord ASES et CNES', kind: 'accord', status: 'real',
      announced: { date: '2025-06-19', src: 'cnes' }, real: { date: '2025-06-19', src: 'cnes' },
      expected: null, verified: '2026-12-03', mission: null,
      note: 'Accord signé le 19 juin 2025 au salon du Bourget.' },
    { id: 'accords-artemis', subject: 'Accords Artemis', kind: 'accord', status: 'real',
      announced: { date: '2025-07-24', src: 'artemis' }, real: { date: '2025-07-24', src: 'artemis' },
      expected: null, verified: '2026-12-03', mission: null,
      note: 'Le Sénégal signe les accords Artemis le 24 juillet 2025, 56e pays signataire.' },
    { id: 'master-ussein', subject: 'Master de géomatique de l’USSEIN avec l’ASES', kind: 'formation', status: 'real',
      announced: { date: '2024-01-18', src: 'ussein' }, real: { date: '2024-01-18', src: 'ussein' },
      expected: null, verified: '2026-12-03', mission: null,
      note: 'Première promotion d’environ 25 étudiants à Kaolack.' },
    { id: 'convention-urdfs', subject: 'Convention URDFS et ASES', kind: 'formation', status: 'announced',
      announced: { date: '2026-01-30', src: 'urdfs' }, real: null,
      expected: '?', verified: '2026-12-03', mission: null,
      note: 'Convention signée le 30 janvier 2026 ; les masters interuniversitaires et formations certifiantes qu’elle prévoit n’ont pas de date d’ouverture publiée.' },
  ];
  for (const it of items) it.label = LABEL[it.status];
  const V = { version: 7, checked: '2026-12-04', labels: LABEL, items };
  if (typeof module === 'object' && module.exports) module.exports = V;
  root.GL_VEILLE = V;
})(typeof self !== 'undefined' ? self : this);
