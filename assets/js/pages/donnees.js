/* SenSpaceLab v7 — open data page (donnees.html). Owner: lot C (C3).
 * Every dataset says: content, columns and units, sources (ids of GL_SOURCES), conditions of reuse, date or period,
 * and the tested function that produced it. Files are built in the browser and saved with a Blob URL
 * (data: URI fallback), so downloads work over file:// and offline. No fetch.
 * Computed sets: elements (GLTrack.parseTle), ground track and passes (satellite.js SGP4 + GLTrack.position /
 * GLTrack.findPasses, TLE in force at that time: the latest one not after the date), regional capitals (GLMission.PLACES).
 * Pure helpers (csv, frDate, sameDayIn2025, tleIndexAt) are exported for Node.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.GLDonnees = api; if (typeof document !== 'undefined') api.mount(); }
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nb = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  function frDate(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    if (d) return `${+d === 1 ? '1er' : +d} ${MONTHS[+m - 1]} ${y}`;
    if (m) return `${MONTHS[+m - 1]} ${y}`;
    return y;
  }
  /** RFC 4180 CSV: comma, CRLF, quotes when needed. rows = arrays of cells. */
  function csv(columns, rows) {
    const cell = v => {
      if (v === null || v === undefined) return '';
      const s = typeof v === 'number' ? (Number.isFinite(v) ? String(v) : '') : String(v);
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return [columns.map(c => cell(c.name)).join(',')].concat(rows.map(r => r.map(cell).join(','))).join('\r\n') + '\r\n';
  }
  const round = (x, d) => (x === null || x === undefined || !Number.isFinite(x)) ? null : Math.round(x * 10 ** d) / 10 ** d;
  /** « ce jour-là, en 2025 » : same month and day in 2025 (29 February -> 28 February). */
  function sameDayIn2025(date) {
    const d = new Date(date), m = d.getUTCMonth(), day = d.getUTCDate();
    return (m === 1 && day === 29) ? '2025-02-28' : `2025-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  /** Index of the TLE in force at t: the latest epoch not after t (the first one before the series starts). */
  function tleIndexAt(epochs, t) {
    let lo = 0, hi = epochs.length - 1;
    if (t <= epochs[0]) return 0;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (epochs[mid] <= t) lo = mid; else hi = mid - 1; }
    return lo;
  }
  const iso = t => new Date(t).toISOString().replace('.000Z', 'Z');

  /* ------------------------------------------------------------------ datasets */
  const FIRST_DAY = '2024-08-29', LAST_DAY = '2026-01-20';
  function definitions(G) {
    const TLES = G.GL_TLES || [], BEAC = G.GL_BEACONS || [];
    const epochs = TLES.map(x => Date.parse(x.epoch));
    const recs = new Map();
    const recFor = t => { const i = tleIndexAt(epochs, t); if (!recs.has(i)) recs.set(i, G.satellite.twoline2satrec(TLES[i].l1, TLES[i].l2)); return recs.get(i); };
    const tleAt = t => TLES[tleIndexAt(epochs, t)];
    const dayRange = day => { const t0 = Date.parse(day + 'T00:00:00Z'); return [t0, t0 + 86400000]; };
    const places = () => {
      const P = (G.GLMission && G.GLMission.PLACES) || {};
      return Object.entries(P).filter(([, p]) => !p.sea).map(([id, p]) => ({ id, name: p.name, lat: p.lat, lon: p.lon }));
    };
    const missions = () => ((G.GL_MISSIONS && G.GL_MISSIONS.missions) || []);
    const sourcesList = () => Object.values((G.GL_SOURCES && G.GL_SOURCES.sources) || {});
    const SRC_TLE = ['celestrak', 'celestrak-gainde', 'sunuground'];
    const COND_TLE = 'Éléments publics de CelesTrak et de Space-Track.org, redistribués tels quels ; la colonne fournisseur dit d’où vient chaque ligne. L’accord d’utilisation de Space-Track.org encadre la republication : à vérifier avant de republier ces lignes.';
    const COND_CALC = 'Calcul de SenSpaceLab à partir des TLE publics ; réutilisation libre en citant SenSpaceLab et la source des TLE.';
    const COND_SITE = 'Rédigé par SenSpaceLab à partir de sources publiques citées ligne par ligne ; réutilisation libre en citant SenSpaceLab.';

    return [
      { id: 'tle-1a', group: 'GaindéSat-1A', file: 'gaindesat-1a_tle',
        summary: 'Les éléments orbitaux à deux lignes (TLE) publiés pour GaindéSat-1A (NORAD 60529), du premier relevé après le lancement au dernier avant la rentrée. Ce sont eux que le site rejoue.',
        period: `${frDate(TLES.length && TLES[0].epoch)} → ${frDate(TLES.length && TLES[TLES.length - 1].epoch)}`,
        sources: SRC_TLE, conditions: COND_TLE, fn: null, test: null, origin: 'Lignes publiées, reprises telles quelles (nettoyées des doublons par l’étude SunuGround).',
        columns: [{ name: 'epoque_utc', unit: 'ISO 8601', desc: 'époque du TLE' }, { name: 'ligne_1', unit: '', desc: 'ligne 1 du TLE' }, { name: 'ligne_2', unit: '', desc: 'ligne 2 du TLE' }, { name: 'fournisseur', unit: '', desc: 'catalogue d’où vient la ligne' }],
        rows: () => TLES.map(x => [x.epoch, x.l1, x.l2, x.src]) },

      { id: 'elements-1a', group: 'GaindéSat-1A', file: 'gaindesat-1a_elements',
        summary: 'Les mêmes TLE, lus champ par champ : inclinaison, nœud, excentricité, moyen mouvement, et les grandeurs qui s’en déduisent (période, demi-grand axe, altitudes moyenne, du périgée et de l’apogée). On y voit la descente du satellite jusqu’à la rentrée.',
        period: `${frDate(TLES.length && TLES[0].epoch)} → ${frDate(TLES.length && TLES[TLES.length - 1].epoch)}`,
        sources: SRC_TLE, conditions: COND_CALC, fn: 'GLTrack.parseTle(ligne_1, ligne_2)', test: 'tests/unit/gaindesat_track.test.js',
        method: 'Altitudes : demi-grand axe tiré du moyen mouvement par la troisième loi de Kepler (μ = 398 600,4418 km³/s²), moins le rayon équatorial de 6 378,137 km. Terre sphérique : ce n’est pas l’altitude au-dessus d’un point du sol.',
        columns: [{ name: 'epoque_utc', unit: 'ISO 8601', desc: 'époque du TLE' }, { name: 'inclinaison', unit: '°', desc: 'inclinaison de l’orbite' }, { name: 'ascension_droite_noeud', unit: '°', desc: 'longitude du nœud ascendant' },
          { name: 'excentricite', unit: '', desc: 'excentricité' }, { name: 'moyen_mouvement', unit: 'tours/jour', desc: 'tours par jour' }, { name: 'periode', unit: 'min', desc: 'durée d’un tour' },
          { name: 'demi_grand_axe', unit: 'km', desc: 'depuis le centre de la Terre' }, { name: 'altitude_moyenne', unit: 'km', desc: 'demi-grand axe moins le rayon équatorial' },
          { name: 'altitude_perigee', unit: 'km', desc: 'point le plus bas' }, { name: 'altitude_apogee', unit: 'km', desc: 'point le plus haut' }, { name: 'bstar', unit: '1/rayon terrestre', desc: 'coefficient de freinage du TLE' }],
        rows: () => TLES.map(x => { const e = G.GLTrack.parseTle(x.l1, x.l2); return [x.epoch, e.incl, e.raan, e.ecc, e.n, round(e.period, 3), round(e.a, 2), round(e.hMean, 2), round(e.hPerigee, 2), round(e.hApogee, 2), e.bstar]; }) },

      { id: 'mesures-1a', group: 'GaindéSat-1A', file: 'gaindesat-1a_batterie',
        summary: 'La tension de la batterie et le courant de charge lus dans les balises de GaindéSat-1A reçues par les stations publiques du réseau SatNOGS, avec l’éclairement du satellite à cet instant. Ce sont les mesures de la simulation Énergie.',
        period: `${frDate(BEAC.length && BEAC[0][0])} → ${frDate(BEAC.length && BEAC[BEAC.length - 1][0])}`,
        sources: ['satnogs', 'sunuground'], conditions: 'Balises publiques du réseau SatNOGS (Libre Space Foundation), décodées ; citer SatNOGS et SenSpaceLab.', fn: null, test: null, origin: 'Valeurs lues dans les balises publiques, reprises telles quelles.',
        method: 'Valeurs reprises telles quelles des balises rassemblées par l’étude SunuGround ; l’éclairement et l’altitude sont calculés par SGP4 sur le TLE le plus proche.',
        columns: [{ name: 'date_utc', unit: 'ISO 8601', desc: 'heure de la balise' }, { name: 'au_soleil', unit: '1 / 0', desc: '1 si le satellite est éclairé' }, { name: 'tension_batterie', unit: 'V', desc: 'tension de la batterie' },
          { name: 'courant_charge', unit: 'mA', desc: 'courant de charge' }, { name: 'altitude', unit: 'km', desc: 'altitude calculée (SGP4)' }],
        rows: () => BEAC.map(b => [b[0], b[1], b[2], b[3], b[4]]) },

      { id: 'trace-1a', group: 'GaindéSat-1A', file: 'gaindesat-1a_trace', day: true,
        summary: 'La position sous le satellite toutes les 30 secondes pendant une journée, recalculée à partir du TLE en vigueur ce jour-là. Choisis la journée : par défaut, le même jour qu’aujourd’hui, en 2025.',
        period: null, sources: SRC_TLE.concat(['satellite-js']), conditions: COND_CALC,
        fn: 'GLTrack.position(satellite, recFor, t), toutes les 30 s', test: 'tests/unit/gaindesat_track.test.js',
        method: 'Modèle SGP4 (satellite.js 5.0.0). La précision baisse avec l’âge du TLE ; la colonne age_tle le donne pour chaque point.',
        columns: [{ name: 'date_utc', unit: 'ISO 8601', desc: 'instant' }, { name: 'latitude', unit: '°', desc: 'nord positif' }, { name: 'longitude', unit: '°', desc: 'est positif' },
          { name: 'altitude', unit: 'km', desc: 'au-dessus de l’ellipsoïde' }, { name: 'epoque_tle', unit: 'ISO 8601', desc: 'TLE utilisé' }, { name: 'age_tle', unit: 'jours', desc: 'écart entre l’instant et l’époque du TLE' }],
        rows: day => {
          const [t0, t1] = dayRange(day), out = [];
          for (let t = t0; t < t1; t += 30000) {
            const p = G.GLTrack.position(G.satellite, recFor, t); if (!p) continue;
            const e = tleAt(t);
            out.push([iso(t), round(p.lat, 3), round(p.lon, 3), round(p.alt, 1), e.epoch, round((t - Date.parse(e.epoch)) / 86400000, 2)]);
          }
          return out;
        } },

      { id: 'passages-1a', group: 'GaindéSat-1A', file: 'gaindesat-1a_passages', day: true,
        summary: 'Les passages de GaindéSat-1A au-dessus de chacun des 14 chefs-lieux de région pendant une journée, avec une élévation maximale d’au moins 10°. Choisis la journée.',
        period: null, sources: SRC_TLE.concat(['satellite-js']), conditions: COND_CALC,
        fn: 'GLTrack.findPasses(satellite, recFor, chef-lieu, début, fin, { minMax: 10 })', test: 'tests/unit/gaindesat_track.test.js',
        method: 'Élévation minimale : 10° au point le plus haut du passage ; début et fin quand le satellite franchit l’horizon (0°), à la seconde près. Coordonnées approximatives des centres-villes.',
        columns: [{ name: 'chef_lieu', unit: '', desc: 'ville' }, { name: 'debut_utc', unit: 'ISO 8601', desc: 'lever au-dessus de l’horizon' }, { name: 'fin_utc', unit: 'ISO 8601', desc: 'coucher sous l’horizon' },
          { name: 'duree', unit: 'min', desc: 'durée au-dessus de l’horizon' }, { name: 'elevation_max', unit: '°', desc: 'élévation au plus haut' }, { name: 'heure_max_utc', unit: 'ISO 8601', desc: 'instant du plus haut' },
          { name: 'azimut_debut', unit: '°', desc: 'direction du lever, depuis le nord' }, { name: 'azimut_fin', unit: '°', desc: 'direction du coucher' }, { name: 'elevation_min_retenue', unit: '°', desc: 'seuil du calcul' }],
        rows: day => {
          const [t0, t1] = dayRange(day), out = [];
          for (const s of places()) {
            for (const p of G.GLTrack.findPasses(G.satellite, recFor, s, t0, t1, { minMax: 10 })) {
              out.push([s.name, iso(p.aos), iso(p.los), round(p.duration, 1), round(p.maxEl, 1), iso(p.tMax), round(p.aosAz, 0), round(p.losAz, 0), 10]);
            }
          }
          return out.sort((a, b) => a[1].localeCompare(b[1]));
        } },

      { id: 'chefs-lieux', group: 'Sénégal', file: 'senegal_chefs-lieux',
        summary: 'Les coordonnées approximatives des 14 chefs-lieux de région, telles que les utilisent les calculs de passages du site et de l’Atelier.',
        period: null, sources: [], conditions: COND_SITE, fn: 'GLMission.PLACES', test: 'tests/unit/mission.test.js',
        method: 'Centres-villes à 0,01° près (environ 1 km) : assez pour des passages de satellites, pas pour une carte.',
        columns: [{ name: 'id', unit: '', desc: 'identifiant' }, { name: 'nom', unit: '', desc: 'chef-lieu' }, { name: 'latitude', unit: '°', desc: 'nord positif' }, { name: 'longitude', unit: '°', desc: 'est positif' }],
        rows: () => places().map(p => [p.id, p.name, p.lat, p.lon]) },

      { id: 'missions', group: 'Sénégal', file: 'senspacelab_missions',
        summary: 'Les fiches de la Salle des missions : missions de l’agence (informations publiques seulement) et projets imaginés par SenSpaceLab, chacune avec ses 8 étapes, de besoin à impact. Le CSV donne la liste ; le JSON donne les fiches complètes, sans aucun nombre calculé (la page les recalcule).',
        period: null, sources: [], conditions: COND_SITE + ' Les projets imaginés n’existent pas : ils portent la mention « Projet imaginé ».', fn: null, test: 'tests/unit/missions-data.test.js',
        columns: [{ name: 'id', unit: '', desc: 'identifiant stable (missions.html?m=…)' }, { name: 'titre', unit: '', desc: '' }, { name: 'groupe', unit: '', desc: 'agency ou senspacelab' },
          { name: 'statut', unit: '', desc: 'ended, real, announced, imagined' }, { name: 'libelle', unit: '', desc: 'statut en toutes lettres' }, { name: 'sorte', unit: '', desc: 'A, B ou C (projets imaginés)' }, { name: 'secteur', unit: '', desc: '' }],
        rows: () => missions().map(m => [m.id, m.title, m.group, m.status, m.label, m.kind || '', m.sector || '']),
        json: () => G.GL_MISSIONS ? { version: G.GL_MISSIONS.version, checked: G.GL_MISSIONS.checked, missions: missions() } : { missions: [] } },

      { id: 'veille', group: 'Sénégal', file: 'senspacelab_veille',
        summary: 'Chaque annonce du spatial sénégalais (satellites, constellations, infrastructures, accords, formations) avec sa date, son état constaté, sa source et le jour de la dernière vérification. Le JSON ajoute l’historique daté des annonces.',
        period: null, sources: [], conditions: COND_SITE, fn: null, test: 'tests/unit/veille.test.js',
        columns: [{ name: 'id', unit: '', desc: '' }, { name: 'objet', unit: '', desc: '' }, { name: 'type', unit: '', desc: 'satellite, infrastructure, programme, accord, formation' },
          { name: 'etat', unit: '', desc: 'en toutes lettres' }, { name: 'annonce_date', unit: 'AAAA-MM-JJ', desc: 'dernière annonce' }, { name: 'annonce_source', unit: '', desc: 'id du registre' },
          { name: 'constate_date', unit: 'AAAA-MM-JJ', desc: 'fait constaté' }, { name: 'constate_source', unit: '', desc: 'id du registre' }, { name: 'attendu', unit: 'AAAA-MM', desc: '« ? » si aucune date annoncée' },
          { name: 'verifie_le', unit: 'AAAA-MM-JJ', desc: '' }, { name: 'note', unit: '', desc: '' }],
        rows: () => ((G.GL_VEILLE && G.GL_VEILLE.items) || []).map(v => [v.id, v.subject, v.kind, v.label, v.announced && v.announced.date, v.announced && v.announced.src, v.real && v.real.date, v.real && v.real.src, v.expected || '', v.verified, v.note || '']),
        json: () => G.GL_VEILLE },

      { id: 'calendrier', group: 'Sénégal', file: 'senspacelab_calendrier',
        summary: 'Les rendez-vous sourcés : événements du ciel vus du Sénégal, conférences, semaines de l’espace et anniversaires de GaindéSat-1A. Heures en GMT, l’heure légale du Sénégal.',
        period: null, sources: [], conditions: COND_SITE, fn: null, test: 'tests/unit/veille.test.js',
        columns: [{ name: 'id', unit: '', desc: '' }, { name: 'date', unit: 'AAAA-MM-JJ', desc: 'début' }, { name: 'fin', unit: 'AAAA-MM-JJ', desc: '' }, { name: 'chaque_annee', unit: 'oui / non', desc: '' },
          { name: 'titre', unit: '', desc: '' }, { name: 'type', unit: '', desc: 'ciel, lancement, ecole, evenement' }, { name: 'lieu', unit: '', desc: '' }, { name: 'source', unit: '', desc: 'id du registre' }, { name: 'verifie_le', unit: 'AAAA-MM-JJ', desc: '' }],
        rows: () => ((G.GL_AGENDA && G.GL_AGENDA.events) || []).map(e => [e.id, e.date, e.end || '', e.yearly ? 'oui' : 'non', e.title, e.kind, e.place || '', e.src, e.verified]),
        json: () => G.GL_AGENDA },

      { id: 'sources', group: 'Le site', file: 'senspacelab_sources',
        summary: 'Le registre des sources du site : pour chacune, l’éditeur, la date de publication, l’adresse, le jour où la page a été ouverte et lue, et ce qu’elle justifie. C’est le contenu de la page Sources.',
        period: null, sources: [], conditions: COND_SITE + ' Les textes cités restent la propriété de leurs éditeurs.', fn: null, test: 'tests/unit/sources.test.js',
        columns: [{ name: 'id', unit: '', desc: 'ancre sources.html#s-…' }, { name: 'titre', unit: '', desc: '' }, { name: 'editeur', unit: '', desc: '' }, { name: 'date', unit: 'AAAA[-MM[-JJ]]', desc: 'publication' },
          { name: 'ouverte_le', unit: 'AAAA-MM-JJ', desc: 'vide si non rouverte' }, { name: 'adresse', unit: 'URL', desc: '' }, { name: 'theme', unit: '', desc: '' }, { name: 'interne', unit: 'oui / non', desc: 'document non publié' },
          { name: 'justifie', unit: '', desc: '' }, { name: 'remarque', unit: '', desc: '' }],
        rows: () => sourcesList().map(s => [s.id, s.label, s.publisher, s.date, s.opened, s.url, s.topic, s.internal ? 'oui' : 'non', s.quote, s.note]),
        json: () => { const R = G.GL_SOURCES || {}; return { version: R.version, checked: R.checked, topics: R.topics, aliases: R.aliases, sources: R.sources }; } },

      { id: 'journal', group: 'Le site', file: 'senspacelab_journal',
        summary: 'Ce qui a changé sur le site, du plus récent au plus ancien : missions, sources, leçons, outils, corrections et données.',
        period: null, sources: [], conditions: COND_SITE, fn: null, test: null,
        columns: [{ name: 'date', unit: 'AAAA-MM-JJ', desc: '' }, { name: 'type', unit: '', desc: 'mission, source, lecon, outil, correction, donnees' }, { name: 'texte', unit: '', desc: '' }, { name: 'lien', unit: '', desc: 'page du site' }],
        rows: () => ((G.GL_JOURNAL && G.GL_JOURNAL.entries) || []).map(e => [e.date, e.kind, e.text, e.href || '']),
        json: () => G.GL_JOURNAL },
    ];
  }

  /** JSON file of a table dataset: metadata + rows as objects. */
  function tableJson(def, rows, extra) {
    return Object.assign({ jeu: def.id, titre: def.title, producteur: 'SenSpaceLab', genere_le: new Date().toISOString(), sources: def.sources, conditions: def.conditions,
      fonction: def.fn, colonnes: def.columns.map(c => ({ nom: c.name, unite: c.unit || null, description: c.desc || null })) }, extra || {},
    { lignes: rows.map(r => Object.fromEntries(def.columns.map((c, i) => [c.name, r[i] === undefined ? null : r[i]]))) });
  }

  /* ------------------------------------------------------------------ browser */
  function save(name, text, mime) {
    const body = mime === 'text/csv' ? '﻿' + text : text;
    let url, blob = false;
    try { url = URL.createObjectURL(new Blob([body], { type: mime + ';charset=utf-8' })); blob = true; }
    catch (e) { url = 'data:' + mime + ';charset=utf-8,' + encodeURIComponent(body); }
    const a = document.createElement('a');
    a.href = url; a.download = name; a.rel = 'noopener'; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    if (blob) setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  const kib = n => n < 1024 ? `${n} o` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',')} Ko` : `${(n / 1048576).toFixed(1).replace('.', ',')} Mo`;
  const bytes = s => new Blob([s]).size;

  function mount() {
    const G = root;
    const defs = definitions(G);
    const titleOf = id => { const h = document.getElementById(id + '-t'); return h ? h.textContent : id; };
    const today = new Date();
    let day = sameDayIn2025(today);
    if (day < FIRST_DAY) day = FIRST_DAY;
    const qd = new URLSearchParams(location.search).get('jour');
    if (qd && /^\d{4}-\d{2}-\d{2}$/.test(qd) && qd >= FIRST_DAY && qd <= LAST_DAY) day = qd;
    const cache = {};
    const rowsOf = (def, d) => { const k = def.id + (def.day ? '@' + d : ''); return cache[k] || (cache[k] = def.rows(d)); };
    const files = (def, d) => {
      const rows = rowsOf(def, d);
      const extra = def.day ? { jour_utc: d } : undefined;
      const suffix = def.day ? '_' + d : '';
      const json = def.json ? JSON.stringify(def.json(), null, 1) : JSON.stringify(tableJson(def, rows, extra), null, 1);
      return { rows, csv: csv(def.columns, rows), json, name: def.file + suffix };
    };
    const srcLinks = ids => ids.map(id => {
      const s = G.GL_SOURCES && G.GL_SOURCES.get(id);
      if (!s) return `<li>${esc(id)}</li>`;
      const lab = s.label.length > 64 ? s.label.slice(0, 62) + '…' : s.label;
      return `<li><a href="sources.html#s-${esc(s.id)}">${esc(s.publisher.split(',')[0])}</a> · ${esc(lab)}</li>`;
    }).join('');

    for (const def of defs) {
      def.title = titleOf(def.id);
      const sec = document.querySelector(`[data-set="${def.id}"] .dt-fill`);
      if (!sec) continue;
      function render() {
        const f = files(def, day);
        const n = f.rows.length;
        const head = def.columns.map(c => `<th scope="col"><span>${esc(c.name)}</span>${c.unit ? `<small>${esc(c.unit)}</small>` : ''}</th>`).join('');
        const body = f.rows.slice(0, 5).map(r => `<tr>${r.map((v, i) => `<td${typeof v === 'number' ? ' class="num"' : ''}>${esc(v === null || v === undefined ? '' : (def.columns[i].name.startsWith('ligne_') ? v : String(v).length > 64 ? String(v).slice(0, 62) + '…' : v))}</td>`).join('')}</tr>`).join('');
        const meta = [
          ['Contenu', `${nb(n)} ligne${n > 1 ? 's' : ''} · ${def.columns.length} colonnes`],
          def.day ? ['Journée', `<time datetime="${day}">${frDate(day)}</time>, de 0 h à 24 h UTC`] : def.period ? ['Période', esc(def.period)] : null,
          def.sources.length ? ['Sources', `<ul class="dt-srcs">${srcLinks(def.sources)}</ul>`] : null,
          ['Produit par', def.origin ? esc(def.origin) : def.fn ? `<code>${esc(def.fn)}</code>${def.test ? ` · testé par <code>${esc(def.test)}</code>` : ''}` : def.test ? `données rédigées, vérifiées par <code>${esc(def.test)}</code>` : 'données rédigées'],
          ['Conditions', esc(def.conditions)],
          def.method ? ['Méthode', esc(def.method)] : null,
        ].filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
        // pass S: the provenance table folds under « Détails » (closed by default, remembered for every set)
        const moreHint = `${nb(n)} ligne${n > 1 ? 's' : ''}` + (def.sources.length ? ', sources' : '') + ', conditions' + (def.method ? ', méthode' : '');
        const dayCtl = def.day ? `<label class="dt-day"><span>Journée (UTC)</span><input class="gl-input" type="date" min="${FIRST_DAY}" max="${LAST_DAY}" value="${day}" data-day></label>` : '';
        sec.innerHTML = `<p class="dt-summary">${esc(def.summary)}</p>
<div class="dt-actions">${dayCtl}
<button class="btn btn-sm" type="button" data-dl="csv"><svg width="16" height="16" aria-hidden="true"><use href="#i-download"/></svg>CSV <span class="dt-size">${kib(bytes(f.csv))}</span></button>
<button class="btn btn-line btn-sm" type="button" data-dl="json"><svg width="16" height="16" aria-hidden="true"><use href="#i-download"/></svg>JSON <span class="dt-size">${kib(bytes(f.json))}</span></button>
<span class="dt-file">${esc(f.name)}.csv · .json</span></div>
<details class="gl-fold is-quiet dt-more" data-fold="donnees.details"><summary>Détails <span class="gl-fold-hint">${esc(moreHint)}</span></summary><div class="gl-fold-body"><dl class="dt-meta">${meta}</dl></div></details>
<details class="gl-fold is-quiet dt-preview"${n ? '' : ' hidden'} data-fold="donnees.preview"><summary>Aperçu <span class="gl-fold-hint">${Math.min(5, n)} premières lignes, colonnes et unités</span></summary><div class="gl-fold-body">
<p class="dt-scroll-hint" data-scroll-hint hidden><svg width="16" height="16" aria-hidden="true"><use href="#i-arrow"/></svg>Le tableau glisse de côté : ${def.columns.length} colonnes, la première reste en place.</p>
<div class="dt-table-wrap" tabindex="0" role="region" aria-label="Aperçu de ${esc(def.title)}"><table class="dt-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
<ul class="dt-cols">${def.columns.map(c => `<li><code>${esc(c.name)}</code>${c.unit ? ` <span class="dt-unit">${esc(c.unit)}</span>` : ''}${c.desc ? ` · ${esc(c.desc)}` : ''}</li>`).join('')}</ul>
</div></details>${n ? '' : '<p class="dt-none">Aucune ligne pour cette journée.</p>'}`;
        document.querySelectorAll(`[data-toc-n="${def.id}"], [data-jump-n="${def.id}"]`).forEach(t => { t.textContent = nb(n); });
        sec._files = f;
      }
      render();
      sec.addEventListener('click', e => {
        const b = e.target.closest('[data-dl]'); if (!b) return;
        const f = sec._files, kind = b.dataset.dl;
        save(`${f.name}.${kind}`, kind === 'csv' ? f.csv : f.json, kind === 'csv' ? 'text/csv' : 'application/json');
        if (G.GLToast) G.GLToast.show({ title: `${f.name}.${kind} enregistré`, body: 'Dans le dossier des téléchargements de cet appareil.', state: 'success', duration: 3000 });
      });
      sec.addEventListener('change', e => {
        const inp = e.target.closest('[data-day]'); if (!inp) return;
        const v = inp.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < FIRST_DAY || v > LAST_DAY) { inp.value = day; return; }
        day = v;
        const p = new URLSearchParams(location.search); p.set('jour', day);
        history.replaceState(null, '', location.pathname + '?' + p + location.hash);
        for (const d of defs) if (d.day) { const s = document.querySelector(`[data-set="${d.id}"] .dt-fill`); if (s && s._render) s._render(); }
        const again = sec.querySelector('[data-day]'); if (again) again.focus();
      });
      sec._render = render;
    }

    // v8 phone pass: say when a preview slides sideways (only when it is wider than its box), checked when a preview
    // opens, when a day changes and when the window changes size
    const hints = () => document.querySelectorAll('.dt-preview[open]').forEach(d => {
      const w = d.querySelector('.dt-table-wrap'), h = d.querySelector('[data-scroll-hint]');
      if (w && h) h.hidden = w.scrollWidth <= w.clientWidth + 1;
    });
    document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('dt-preview')) hints(); }, true);
    document.addEventListener('change', () => requestAnimationFrame(hints));
    let rz = 0;
    window.addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(hints); });
    hints();

    // v8 phone pass: the side summary is hidden on a phone; a folded copy of it sits under the header instead
    const toc = document.querySelector('.dt-toc'), head = document.querySelector('.dt-head');
    if (toc && head && !document.querySelector('.dt-jump')) {
      const jump = document.createElement('details');
      jump.className = 'gl-fold is-boxed dt-jump';
      const groups = [...toc.querySelectorAll('.dt-toc-group')].map(g => {
        const ul = g.nextElementSibling;
        const links = ul ? [...ul.querySelectorAll('a')].map(a => `<li><a href="${esc(a.getAttribute('href'))}">${a.innerHTML.replace(/data-toc-n=/g, 'data-jump-n=')}</a></li>`).join('') : '';
        return `<p class="dt-toc-group">${esc(g.textContent)}</p><ul>${links}</ul>`;
      }).join('');
      jump.innerHTML = `<summary>Aller à un jeu <span class="gl-fold-meta">${defs.length}</span></summary><div class="gl-fold-body">${groups}</div>`;
      head.appendChild(jump);
      jump.addEventListener('click', e => { if (e.target.closest('a')) jump.open = false; });
    }

    // palette: « tle », « trace », « sources »… download from Ctrl K
    if (G.GLCommands) {
      for (const def of defs) {
        for (const kind of ['csv', 'json']) {
          G.GLCommands.register({ id: `donnees.${def.id}.${kind}`, title: `${def.title} (${kind.toUpperCase()})`, group: 'Données',
            keywords: `données telecharger ${def.id} ${def.file} ${kind}`,
            run: () => { const s = document.querySelector(`[data-set="${def.id}"] .dt-fill`); s && s.querySelector(`[data-dl="${kind}"]`).click(); } });
        }
      }
    }
  }
  return { csv, frDate, sameDayIn2025, tleIndexAt, definitions, tableJson, mount, FIRST_DAY, LAST_DAY };
});
