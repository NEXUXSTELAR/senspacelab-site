/* SenSpaceLab v7 — the mission file of the Atelier (GLStudioModel), format 'senspacelab.mission/2'.
 * Pure (no DOM, no Math.random, no clock unless one is passed in). Classic <script> (window.GLStudioModel) and CommonJS
 * (tests/unit/studio-model.test.js). Contract: docs/v7/contrats.md §11 ; format: docs/v7/R5_studio_conception.md §4.
 *
 * Storage (written by the Atelier only): localStorage 'senspacelab.studio.v2' = { v: 2, current: id, docs: { id: doc } }.
 * Migration: 'senspacelab.atelier.v1' = { v: 1, current, projects: { id: design v1 } } -> one doc per project, same id,
 * variant A built from the v1 design, the v1 object kept untouched in doc.legacy (nothing is lost).
 *
 * Paths. A "variant path" is relative to a variant ('orbit.hKm'); a "doc path" is absolute ('variants.A.orbit.hKm').
 * The fields sent by the lessons and simulations (contract §6.2) are the GLMission.defaults() names ('wings',
 * 'platformW', 'radio.rb', 'ground.ant'…): ALIASES maps them onto the v2 layout. A few parameters are "virtual"
 * (platform.wings, platform.w, ground.ant, ground.env, ground.stations): they read and write a small sub-tree.
 *
 *   FORMAT, KEY, V1_KEY, KINDS, VARIANTS, PARAMS, ALIASES, MODULES
 *   create(kind, preset?, { id, now }) ; migrateV1(store, { now }) ; normalize(doc) ; emptyVariant()
 *   get(doc, path) ; set(doc, path, value) -> new doc (structural copy along the path)
 *   paramKey(field) -> canonical variant path or null ; readParam(variant, key) ; change(doc, variant, key, value) -> { doc, path, before, after }
 *   history(doc, { limit: 100, mergeMs: 400, now }) -> { apply({ path, before, after, label }), undo(), redo(), canUndo(), canRedo(), doc(), size(), state() }
 *   diff(a, b) -> [paths] ; toJSON(doc) ; fromJSON(text) -> { ok, doc } | { ok: false, error } ; toCode(doc) ; fromCode(s) -> { ok, doc } | { ok: false, error }
 *   provenanceOf(doc, path) -> { kind: 'S'|'C'|'H', src?, note? }
 *   applyQuery('orbit.hKm:600,ground.stations:dakar|ziguinchor') -> [{ path, value, field }]   (throws on unknown path or out of bounds)
 *   designOf(variant) -> GLMission design ; variantFromDesign(design, opts) -> v2 variant
 *   evaluate(doc, variantKey, { GLMission, GLReq, tles }) -> { checks, metrics, mission, requirements, verdict, counts, verdictLabel, modules, ms }
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLStudioModel = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const FORMAT = 'senspacelab.mission/2';
  const LEGACY_FORMAT = 'gaindelab.mission/2';   // legacy name: files saved before 7/12/2026 still open
  const KEY = 'senspacelab.studio.v2', V1_KEY = 'senspacelab.atelier.v1';
  const VARIANTS = ['A', 'B', 'C', 'D'];
  const KINDS = Object.freeze({
    imagined: 'Projet imaginé',
    reconstruction: 'Reconstitution à partir d’informations publiques',
    announced: 'Annoncé',
    student: 'Conçue sur cet appareil',
  });
  const STATIONS = ['dakar', 'thies', 'diourbel', 'fatick', 'kaolack', 'kaffrine', 'kolda', 'kedougou', 'louga', 'matam', 'saintlouis', 'sedhiou', 'tambacounda', 'ziguinchor', 'merkayar', 'merjoal'];
  const PAYLOAD_TYPES = ['camera', 'beacon', 'ais', 'broadcast', 'relay'];
  const LTAN_DEFAULT = 10.5;   // h, hypothesis (H)
  const clone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
  const isObj = o => o && typeof o === 'object' && !Array.isArray(o);

  /* ---------------------------------------------------------- editable parameters (variant paths), with bounds */
  // type: number | bool | enum | list ; module: id of MODULES ; dp: decimals shown.
  const P = (label, module, type, o) => Object.assign({ label, module, type }, o);
  const PARAMS = Object.freeze({
    'payload.type': P('Charge utile', 'payload', 'enum', { values: PAYLOAD_TYPES, labels: { camera: 'Caméra', beacon: 'Balise de collecte', ais: 'Récepteur AIS', broadcast: 'Diffusion de messages', relay: 'Relais de capteurs' } }),
    'payload.pixelUm': P('Taille d’un pixel du capteur', 'payload', 'number', { min: 1, max: 30, step: 0.05, unit: 'µm', dp: 2, when: 'camera' }),
    'payload.focalMm': P('Focale', 'payload', 'number', { min: 10, max: 1000, step: 1, unit: 'mm', when: 'camera' }),
    'payload.px': P('Pixels par ligne', 'payload', 'number', { min: 64, max: 12000, step: 1, unit: 'px', when: 'camera' }),
    'payload.bands': P('Bandes spectrales', 'payload', 'number', { min: 1, max: 16, step: 1, unit: '', when: 'camera' }),
    'payload.bits': P('Bits par pixel', 'payload', 'number', { min: 1, max: 16, step: 1, unit: 'bits', when: 'camera' }),
    'payload.imagesPerDay': P('Images par jour', 'payload', 'number', { min: 0, max: 500, step: 1, unit: 'par jour', when: 'camera' }),
    'payload.targetM': P('Plus petit objet à voir', 'payload', 'number', { min: 1, max: 5000, step: 1, unit: 'm', when: 'camera' }),
    'payload.messagesPerDay': P('Messages par jour', 'payload', 'number', { min: 0, max: 200000, step: 1, unit: 'par jour', when: '!camera' }),
    'payload.bytesPerMsg': P('Taille d’un message', 'payload', 'number', { min: 1, max: 10000, step: 1, unit: 'octets', when: '!camera' }),
    'payload.powerW': P('Puissance de la charge utile', 'power', 'number', { min: 0, max: 60, step: 0.1, unit: 'W', dp: 1 }),
    'payload.dutyPct': P('Part du temps allumée', 'power', 'number', { min: 0, max: 100, step: 1, unit: '%' }),
    // up to the geostationary orbit (lesson C2 « archi » sends up to 36 000 km): the engines judge it, the sliders stop at 2 000 km
    'orbit.hKm': P('Altitude', 'orbit', 'number', { min: 160, max: 36000, sliderMax: 2000, step: 10, unit: 'km' }),
    'orbit.sso': P('Orbite héliosynchrone', 'orbit', 'bool'),
    'orbit.incDeg': P('Inclinaison', 'orbit', 'number', { min: 0, max: 180, step: 0.5, unit: '°', dp: 1, when: '!sso' }),
    'orbit.nSat': P('Nombre de satellites', 'orbit', 'number', { min: 1, max: 64, step: 1, unit: '' }),
    'platform.size': P('Taille du CubeSat', 'platform', 'enum', { values: ['1U', '3U', '6U'], labels: { '1U': '1U (10 × 10 × 11 cm)', '3U': '3U (10 × 10 × 34 cm)', '6U': '6U (23 × 10 × 37 cm)' } }),
    'platform.wings': P('Panneaux solaires déployables', 'power', 'bool', { virtual: true }),
    'platform.w': P('Consommation de la plateforme', 'power', 'number', { min: 0, max: 30, step: 0.1, unit: 'W', dp: 1, virtual: true }),
    'comm.down.eirpW': P('Puissance rayonnée (PIRE)', 'radio', 'number', { min: 0.05, max: 20, step: 0.05, unit: 'W', dp: 2 }),
    'comm.down.rb': P('Débit de descente', 'radio', 'enum', { values: [1200, 2400, 4800, 9600, 19200, 38400], unit: 'bit/s' }),
    'comm.down.txW': P('Consommation de l’émetteur', 'radio', 'number', { min: 0.1, max: 40, step: 0.1, unit: 'W', dp: 1 }),
    'ground.stations': P('Stations au sol', 'ground', 'list', { values: STATIONS, min: 1, max: 16, virtual: true }),
    'ground.ant': P('Antenne des stations', 'ground', 'enum', { values: ['fixed', 'yagi'], labels: { fixed: 'Antenne fixe', yagi: 'Yagi qui suit le satellite' }, virtual: true }),
    'ground.env': P('Bruit radio autour des stations', 'ground', 'enum', { values: ['city', 'quiet'], labels: { city: 'En ville', quiet: 'À la campagne' }, virtual: true }),
    'monthsWanted': P('Durée de mission voulue', 'life', 'number', { min: 1, max: 240, step: 1, unit: 'mois' }),
    'latencyH': P('Attente maximale voulue entre deux contacts', 'ground', 'number', { min: 0, max: 72, step: 0.5, unit: 'h', dp: 1 }),
  });
  // fields of GLMission.defaults() (lessons, simulations, Ctrl E) -> canonical variant paths
  const ALIASES = Object.freeze({
    size: 'platform.size', wings: 'platform.wings', platformW: 'platform.w',
    'radio.eirpW': 'comm.down.eirpW', 'radio.rb': 'comm.down.rb', 'radio.txW': 'comm.down.txW',
    'ground.stations': 'ground.stations', 'ground.ant': 'ground.ant', 'ground.env': 'ground.env',
    // spellings used by the views of lot F2 (canvas.js kit.path) and the console of F3
    'platform.platformW': 'platform.w', 'platform.busW': 'platform.w', 'ops.monthsWanted': 'monthsWanted', 'ops.latencyH': 'latencyH',
  });
  function paramKey(field) {
    if (field == null) return null;
    let f = String(field).trim().replace(/^variants\.[A-D]\./, '');
    if (ALIASES[f]) f = ALIASES[f];
    return PARAMS[f] ? f : null;
  }

  /* ---------------------------------------------------------- the 14 modules (rail, inspector, guided scenes) */
  const MODULES = Object.freeze([
    { id: 'need', label: 'Besoin' }, { id: 'req', label: 'Exigences' }, { id: 'payload', label: 'Charge utile' },
    { id: 'orbit', label: 'Orbite' }, { id: 'power', label: 'Énergie' }, { id: 'thermal', label: 'Thermique' },
    { id: 'adcs', label: 'Attitude' }, { id: 'obc', label: 'Ordinateur' }, { id: 'radio', label: 'Radio' },
    { id: 'ground', label: 'Sol' }, { id: 'life', label: 'Vie' }, { id: 'cost', label: 'Coût' },
    { id: 'risks', label: 'Risques' }, { id: 'impact', label: 'Impact' },
  ].map(m => Object.assign(m, { params: Object.keys(PARAMS).filter(k => PARAMS[k].module === m.id) })));
  // platform.size belongs to the structure, shown with the power module and the payload (focal length must fit)
  MODULES.find(m => m.id === 'power').params.unshift('platform.size');

  /* ---------------------------------------------------------- variants */
  const V1_DEFAULTS = {
    name: 'Mon satellite', need: 'libre', needText: '', goal: '',
    payload: { type: 'camera', pixelUm: 5.5, focalMm: 120, px: 1024, bands: 3, bits: 8, imagesPerDay: 4, powerW: 2, dutyPct: 10, targetM: 100, messagesPerDay: 200, bytesPerMsg: 40 },
    orbit: { hKm: 500, sso: true, incDeg: 97.4 },
    size: '3U', wings: false, platformW: 1, monthsWanted: 12,
    radio: { eirpW: 0.8, rb: 2400, txW: 4 },
    ground: { stations: ['dakar'], ant: 'fixed', env: 'city' },
    latencyH: 0,
  };
  function v1Normalize(d) {
    const out = Object.assign({}, clone(V1_DEFAULTS), isObj(d) ? clone(d) : {});
    for (const k of ['payload', 'orbit', 'radio', 'ground']) out[k] = Object.assign({}, V1_DEFAULTS[k], isObj(d && d[k]) ? clone(d[k]) : {});
    if (!['1U', '3U', '6U'].includes(out.size)) out.size = '3U';
    if (!PAYLOAD_TYPES.includes(out.payload.type)) out.payload.type = 'camera';
    if (!Array.isArray(out.ground.stations)) out.ground.stations = ['dakar'];
    out.ground.stations = out.ground.stations.filter(s => STATIONS.includes(s));
    return out;
  }
  /** v1 design (GLMission.defaults() layout) -> v2 variant (same mapping as data/missions-imagined.js). */
  function variantFromDesign(design, o = {}) {
    const d = v1Normalize(design);
    return {
      label: o.label || '',
      payload: clone(d.payload),
      orbit: { hKm: d.orbit.hKm, sso: d.orbit.sso !== false, incDeg: d.orbit.sso === false ? d.orbit.incDeg : (o.keepInc ? d.orbit.incDeg : null),
        ltanH: o.ltanH == null ? LTAN_DEFAULT : o.ltanH, raanDeg: null, nSat: o.nSat || 1, walker: o.walker || null, epoch: null },
      platform: {
        size: d.size, massKg: null, attitude: 'tumble', arrays: [{ kind: d.wings ? 'wing' : 'body' }], battery: null,
        loads: [
          { id: 'platform', label: 'Plateforme (ordinateur, récepteur de commande, chauffage)', w: d.platformW },
          { id: 'payload', label: 'Charge utile', w: d.payload.powerW, duty: d.payload.dutyPct },
          { id: 'tx', label: 'Émetteur de descente (au prorata des contacts)', w: d.radio.txW },
        ],
        obc: { storageMB: null, compression: false },
      },
      comm: { down: { band: 'UHF', fMHz: 401.8, txW: d.radio.txW, eirpW: d.radio.eirpW, rb: d.radio.rb, modulation: 'FSK' }, up: o.up || null },
      ground: { stations: d.ground.stations.map(id => ({ id, ant: d.ground.ant, env: d.ground.env, minEl: 10 })) },
      launch: { vehicle: '', dateISO: '', injectionKm: d.orbit.hKm },
      ops: { plan: [], fdir: { safeSocPct: null, recoverSocPct: null } },
      cost: [], risks: [], impact: { chain: [], indicators: [] },
      monthsWanted: d.monthsWanted, latencyH: d.latencyH || 0,
    };
  }
  const emptyVariant = () => variantFromDesign(V1_DEFAULTS);
  /** v2 variant -> GLMission design (the evaluation of the Atelier runs on it). */
  function designOf(v) {
    v = v || emptyVariant();
    const loads = (v.platform && Array.isArray(v.platform.loads)) ? v.platform.loads : [];
    const load = id => { const l = loads.find(x => x && x.id === id); return l ? l.w : undefined; };
    const st = (v.ground && Array.isArray(v.ground.stations)) ? v.ground.stations.filter(s => s && s.id) : [];
    const down = (v.comm && v.comm.down) || {};
    const o = v.orbit || {};
    return v1Normalize({
      payload: Object.assign({}, v.payload, load('payload') != null ? { powerW: v.payload && v.payload.powerW != null ? v.payload.powerW : load('payload') } : {}),
      orbit: { hKm: o.hKm, sso: o.sso !== false, incDeg: o.incDeg == null ? undefined : o.incDeg },
      size: v.platform && v.platform.size, wings: !!(v.platform && Array.isArray(v.platform.arrays) && v.platform.arrays.some(a => a && a.kind === 'wing')),
      platformW: load('platform'), monthsWanted: v.monthsWanted,
      radio: { eirpW: down.eirpW, rb: down.rb, txW: down.txW },
      ground: { stations: st.map(s => s.id), ant: st[0] ? st[0].ant : undefined, env: st[0] ? st[0].env : undefined },
      latencyH: v.latencyH,
    });
  }
  function normalizeVariant(v) {
    const base = emptyVariant();
    if (!isObj(v)) return base;
    const out = Object.assign({}, base, clone(v));
    for (const k of ['payload', 'orbit', 'platform', 'comm', 'ground', 'launch', 'ops', 'impact']) out[k] = Object.assign({}, base[k], isObj(v[k]) ? clone(v[k]) : {});
    out.payload = Object.assign({}, V1_DEFAULTS.payload, out.payload);
    if (!PAYLOAD_TYPES.includes(out.payload.type)) out.payload.type = 'camera';
    if (!['1U', '3U', '6U', '12U'].includes(out.platform.size)) out.platform.size = '3U';
    if (!Array.isArray(out.platform.arrays) || !out.platform.arrays.length) out.platform.arrays = [{ kind: 'body' }];
    if (!Array.isArray(out.platform.loads)) out.platform.loads = base.platform.loads;
    if (!out.platform.loads.some(l => l && l.id === 'platform')) out.platform.loads = [base.platform.loads[0]].concat(out.platform.loads);
    out.comm.down = Object.assign({}, base.comm.down, isObj(out.comm.down) ? out.comm.down : {});
    if (!Array.isArray(out.ground.stations)) out.ground.stations = base.ground.stations;
    out.ground.stations = out.ground.stations.filter(s => s && typeof s.id === 'string' && STATIONS.includes(s.id))
      .map(s => Object.assign({ ant: 'fixed', env: 'city', minEl: 10 }, s));
    for (const k of ['cost', 'risks']) if (!Array.isArray(out[k])) out[k] = [];
    const num = (x, d) => (typeof x === 'number' && isFinite(x) ? x : d);
    out.orbit.hKm = num(out.orbit.hKm, 500);
    out.orbit.nSat = Math.max(1, Math.round(num(out.orbit.nSat, 1)));
    // demand F2 n° 10: no node at 0° by accident. A node never chosen (raanDeg 0 or null, no ltanH) is placed by the
    // local time of the descending node, 10 h 30 (H, the usual choice of a sun-synchronous Earth-observation orbit).
    // raanDeg cannot be chosen in the Atelier: 0 is the old placeholder, not a choice.
    if (out.orbit.raanDeg === 0 || out.orbit.raanDeg == null) { out.orbit.raanDeg = null; if (out.orbit.ltanH == null) out.orbit.ltanH = LTAN_DEFAULT; }
    out.monthsWanted = num(out.monthsWanted, 12);
    out.latencyH = num(out.latencyH, 0);
    return out;
  }

  /* ---------------------------------------------------------- documents */
  function blankDoc(kind, o = {}) {
    const k = KINDS[kind] ? kind : 'student';
    const t = o.now != null ? new Date(o.now).toISOString() : '';
    return {
      schema: FORMAT, id: o.id || 'm-' + (o.now != null ? Number(o.now).toString(36) : '0'), name: 'Ma mission', kind: k, label: KINDS[k],
      created: t, updated: t, author: '',
      need: { problemId: '', region: '', text: '', who: '', baseline: [] },
      requirements: [], variants: { A: emptyVariant() }, active: 'A',
      sim: { seed: 42, days: 3, lifeYears: 'auto', faults: [], solar: { scenario: 'moyen' } },
      notes: [], decisions: [], provenance: {},
    };
  }
  /** Repairs a partial or old file without throwing. */
  function normalize(doc) {
    try {
      if (!isObj(doc)) return blankDoc('student');
      const base = blankDoc(doc.kind);
      const out = Object.assign({}, base, clone(doc));
      out.schema = FORMAT;
      if (!KINDS[out.kind]) out.kind = 'student';
      out.label = KINDS[out.kind];
      if (typeof out.id !== 'string' || !out.id) out.id = base.id;
      if (typeof out.name !== 'string' || !out.name.trim()) out.name = 'Ma mission';
      out.need = Object.assign({}, base.need, isObj(doc.need) ? clone(doc.need) : {});
      if (!Array.isArray(out.need.baseline)) out.need.baseline = [];
      for (const k of ['requirements', 'notes', 'decisions']) if (!Array.isArray(out[k])) out[k] = [];
      if (!isObj(out.provenance)) out.provenance = {};
      out.sim = Object.assign({}, base.sim, isObj(doc.sim) ? clone(doc.sim) : {});
      const vs = {};
      const src = isObj(doc.variants) ? doc.variants : {};
      for (const k of VARIANTS) if (src[k]) vs[k] = normalizeVariant(src[k]);
      if (!vs.A) vs.A = normalizeVariant(src[Object.keys(src)[0]]);
      out.variants = vs;
      if (!vs[out.active]) out.active = 'A';
      return out;
    } catch (e) { return blankDoc('student'); }
  }
  /** New file; preset = a v2 file (template), a v1 design, or nothing. The label is imposed by the kind. */
  function create(kind, preset, o = {}) {
    let doc;
    if (isObj(preset) && (preset.schema === FORMAT || preset.schema === LEGACY_FORMAT || preset.variants)) doc = normalize(Object.assign(clone(preset), { kind: kind || preset.kind }));
    else if (isObj(preset)) {
      doc = blankDoc(kind, o);
      doc.name = preset.name || doc.name;
      doc.need = Object.assign(doc.need, { problemId: preset.need || '', text: preset.needText || preset.goal || '' });
      doc.variants = { A: variantFromDesign(preset) };
      doc = normalize(doc);
    } else doc = normalize(blankDoc(kind, o));
    if (o.id) doc.id = o.id;
    if (o.now != null) { doc.created = doc.updated = new Date(o.now).toISOString(); }
    doc.kind = KINDS[kind] ? kind : doc.kind;
    doc.label = KINDS[doc.kind];
    return doc;
  }
  /** senspacelab.atelier.v1 store (object or JSON text) -> [docs]. Ids are kept (the open mission written by the migration points at them). */
  function migrateV1(store, o = {}) {
    let s = store;
    if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return []; } }
    if (!isObj(s) || !isObj(s.projects)) return [];
    const out = [];
    for (const id of Object.keys(s.projects)) {
      const p = s.projects[id];
      if (!isObj(p)) continue;
      const doc = create('student', p, { id, now: o.now });
      doc.created = p.created || doc.created; doc.updated = p.updated || p.created || doc.updated;
      doc.need.problemId = p.need || ''; doc.need.text = p.needText || p.goal || '';
      if (p.from) doc.from = p.from;
      doc.legacy = clone(p);
      out.push(doc);
    }
    return out;
  }

  /* ---------------------------------------------------------- paths */
  const split = path => (Array.isArray(path) ? path : String(path).split('.').filter(Boolean));
  function get(doc, path) {
    let o = doc;
    for (const k of split(path)) { if (o == null) return undefined; o = o[k]; }
    return o;
  }
  /** Returns a new document; objects along the path are copied, the rest is shared. */
  function set(doc, path, value) {
    const ks = split(path);
    if (!ks.length) return clone(value);
    const top = Array.isArray(doc) ? doc.slice() : Object.assign({}, doc);
    let o = top;
    for (let i = 0; i < ks.length - 1; i++) {
      const k = ks[i], cur = o[k];
      o[k] = Array.isArray(cur) ? cur.slice() : isObj(cur) ? Object.assign({}, cur) : (/^\d+$/.test(ks[i + 1]) ? [] : {});
      o = o[k];
    }
    o[ks[ks.length - 1]] = clone(value);
    return top;
  }
  /** Value of a parameter in a variant (virtual parameters included). */
  function readParam(v, key) {
    const k = paramKey(key) || key;
    if (!v) return undefined;
    if (k === 'platform.wings') return !!(v.platform && (v.platform.arrays || []).some(a => a && a.kind === 'wing'));
    if (k === 'platform.w') { const l = ((v.platform && v.platform.loads) || []).find(x => x && x.id === 'platform'); return l ? l.w : undefined; }
    if (k === 'ground.stations') return ((v.ground && v.ground.stations) || []).map(s => s.id);
    if (k === 'ground.ant' || k === 'ground.env') { const s = ((v.ground && v.ground.stations) || [])[0]; return s ? s[k.split('.')[1]] : undefined; }
    return get(v, k);
  }
  /**
   * Set a parameter of variant `vk` (any path; parameters of PARAMS and their aliases are understood, virtual ones too).
   * Returns { doc, path, before, after } where `path` is the concrete doc path that changed (for the history).
   */
  function change(doc, vk, key, value) {
    const k = paramKey(key) || String(key).replace(/^variants\.[A-D]\./, '');
    const vb = 'variants.' + vk + '.';
    const v = doc.variants[vk];
    let path, after;
    if (k === 'platform.wings') { path = vb + 'platform.arrays'; after = [{ kind: value ? 'wing' : 'body' }]; }
    else if (k === 'platform.w') {
      path = vb + 'platform.loads';
      after = clone(v.platform.loads).map(l => (l.id === 'platform' ? Object.assign(l, { w: value }) : l));
    } else if (k === 'ground.stations') {
      path = vb + 'ground.stations';
      const cur = v.ground.stations, first = cur[0] || { ant: 'fixed', env: 'city', minEl: 10 };
      after = (Array.isArray(value) ? value : [value]).map(x => {
        const id = x && typeof x === 'object' ? x.id : x, base = cur.find(s => s.id === id) || { id, ant: first.ant, env: first.env, minEl: first.minEl == null ? 10 : first.minEl };
        return x && typeof x === 'object' ? Object.assign(clone(base), clone(x)) : clone(base);
      });
    } else if (k === 'ground.ant' || k === 'ground.env') {
      path = vb + 'ground.stations';
      const f = k.split('.')[1];
      after = clone(v.ground.stations).map(s => Object.assign(s, { [f]: value }));
    } else {
      path = vb + k; after = value;
      if (k === 'comm.down.txW') {   // the "tx" load follows the transmitter
        const d1 = set(doc, path, value);
        const loads = clone(d1.variants[vk].platform.loads).map(l => (l.id === 'tx' ? Object.assign(l, { w: value }) : l));
        return { doc: set(d1, vb + 'platform.loads', loads), path, before: clone(get(doc, path)), after: clone(value), extra: [[vb + 'platform.loads', clone(v.platform.loads), loads]] };
      }
    }
    const before = clone(get(doc, path));
    return { doc: set(doc, path, after), path, before, after: clone(after) };
  }

  /* ---------------------------------------------------------- history (100 levels; same path within 400 ms = one step) */
  function history(doc, o = {}) {
    const limit = o.limit || 100, mergeMs = o.mergeMs == null ? 400 : o.mergeMs, now = o.now || (() => Date.now());
    let cur = doc;
    const past = [], future = [];
    let lastAt = -Infinity;
    const applyEntry = (d, e, dir) => {
      let x = set(d, e.path, dir === 'after' ? e.after : e.before);
      for (const [p, b, a] of e.extra || []) x = set(x, p, dir === 'after' ? a : b);
      return x;
    };
    const state = () => ({ canUndo: past.length > 0, canRedo: future.length > 0, size: past.length,
      undoLabel: past.length ? past[past.length - 1].label : '', redoLabel: future.length ? future[future.length - 1].label : '' });
    return {
      apply(e) {
        const entry = { path: e.path, before: clone(e.before), after: clone(e.after), label: e.label || '', extra: e.extra || null };
        const t = now(), top = past[past.length - 1];
        if (top && top.path === entry.path && t - lastAt <= mergeMs) { top.after = entry.after; top.label = entry.label || top.label; if (entry.extra) top.extra = (top.extra || entry.extra).map((x, i) => [x[0], x[1], (entry.extra[i] || x)[2]]); }
        else { past.push(entry); if (past.length > limit) past.shift(); }
        lastAt = t;
        future.length = 0;
        cur = applyEntry(cur, entry, 'after');
        return cur;
      },
      undo() { const e = past.pop(); if (!e) return null; cur = applyEntry(cur, e, 'before'); future.push(e); lastAt = -Infinity; return cur; },
      redo() { const e = future.pop(); if (!e) return null; cur = applyEntry(cur, e, 'after'); past.push(e); lastAt = -Infinity; return cur; },
      canUndo: () => past.length > 0,
      canRedo: () => future.length > 0,
      doc: () => cur,
      reset(d) { cur = d; past.length = 0; future.length = 0; lastAt = -Infinity; },
      replace(d) { cur = d; },
      size: () => past.length,
      state,
    };
  }

  /* ---------------------------------------------------------- diff, JSON, code */
  function diff(a, b, prefix = '', out = []) {
    if (a === b) return out;
    const oa = a && typeof a === 'object', ob = b && typeof b === 'object';
    if (!oa || !ob || Array.isArray(a) !== Array.isArray(b)) { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(prefix); return out; }
    const keys = new Set(Object.keys(a).concat(Object.keys(b)));
    for (const k of keys) diff(a[k], b[k], prefix ? prefix + '.' + k : k, out);
    return out;
  }
  const toJSON = doc => JSON.stringify(doc, null, 2);
  function fromJSON(text) {
    let j;
    try { j = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return { ok: false, error: 'Ce fichier n’est pas un fichier JSON lisible.' }; }
    if (!isObj(j)) return { ok: false, error: 'Ce fichier ne contient pas une mission.' };
    if (j.schema === FORMAT || j.schema === LEGACY_FORMAT || isObj(j.variants)) return { ok: true, doc: normalize(j) };
    const d = isObj(j.mission) ? j.mission : j;   // v6 export: { mission: design } or the design itself
    if (isObj(d.orbit) || isObj(d.payload) || isObj(d.radio)) return { ok: true, doc: create('student', d, { id: j.id }) };
    if (typeof j.schema === 'string') return { ok: false, error: 'Format inconnu : « ' + String(j.schema).slice(0, 40) + ' ». L’Atelier lit le format ' + FORMAT + '.' };
    return { ok: false, error: 'Ce fichier ne contient pas une mission de l’Atelier.' };
  }
  // code to paste (WhatsApp, SMS): 'GL2.' + base64url of an LZW compression of the JSON text (exact round trip)
  // LZW over the UTF-8 bytes of the text (codes 0-255 = bytes, 256+ = dictionary)
  const utf8 = s => unescape(encodeURIComponent(s));
  const unutf8 = b => decodeURIComponent(escape(b));
  function lzwEncode(text) {
    const s = utf8(text), dict = new Map(); let next = 256, w = '';
    const out = [];
    for (let i = 0; i < 256; i++) dict.set(String.fromCharCode(i), i);
    for (const c of s) {
      const wc = w + c;
      if (dict.has(wc)) w = wc; else { out.push(dict.get(w)); dict.set(wc, next++); w = c; }
    }
    if (w) out.push(dict.get(w));
    return out;
  }
  function lzwDecode(codes) {
    if (!codes.length) return '';
    const dict = []; for (let i = 0; i < 256; i++) dict[i] = String.fromCharCode(i);
    let w = dict[codes[0]], out = w;
    if (w === undefined) throw new Error('code');
    for (let i = 1; i < codes.length; i++) {
      const k = codes[i];
      let e = dict[k];
      if (e === undefined) { if (k === dict.length) e = w + w[0]; else throw new Error('code'); }
      out += e;
      dict.push(w + e[0]);
      w = e;
    }
    return unutf8(out);
  }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function bytesToB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '');
    }
    return s;
  }
  function b64ToBytes(s) {
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
      const c = [0, 1, 2, 3].map(j => (i + j < s.length ? B64.indexOf(s[i + j]) : -1));
      if (c[0] < 0 || c[1] < 0 || (i + 2 < s.length && c[2] < 0) || (i + 3 < s.length && c[3] < 0)) throw new Error('b64');
      const n = (c[0] << 18) | (c[1] << 12) | (Math.max(c[2], 0) << 6) | Math.max(c[3], 0);
      out.push((n >> 16) & 255); if (c[2] >= 0) out.push((n >> 8) & 255); if (c[3] >= 0) out.push(n & 255);
    }
    return out;
  }
  // LZW codes packed with a growing bit width (9 bits, then 10… as the dictionary grows)
  function toCode(doc) {
    const codes = lzwEncode(JSON.stringify(doc)), bytes = [];
    let acc = 0, nb = 0, size = 256;
    for (const c of codes) {
      size++;
      const w = Math.max(9, Math.ceil(Math.log2(size)));
      for (let i = w - 1; i >= 0; i--) { acc = (acc << 1) | ((c >> i) & 1); if (++nb === 8) { bytes.push(acc); acc = 0; nb = 0; } }
    }
    if (nb) bytes.push(acc << (8 - nb));
    return 'GL2.' + codes.length.toString(36) + '.' + bytesToB64(bytes);
  }
  function fromCode(s) {
    try {
      const t = String(s || '').trim().replace(/\s+/g, '');
      if (!t.startsWith('GL2.')) return { ok: false, error: 'Ce code ne vient pas de l’Atelier (il doit commencer par « GL2. »).' };
      const parts = t.slice(4).split('.');
      const n = parseInt(parts[0], 36), bytes = b64ToBytes(parts[1] || '');
      if (!(n > 0)) throw new Error('n');
      const codes = [];
      let bit = 0, size = 256;
      for (let k = 0; k < n; k++) {
        size++;
        const w = Math.max(9, Math.ceil(Math.log2(size)));
        let c = 0;
        for (let i = 0; i < w; i++, bit++) { const byte = bytes[bit >> 3]; if (byte === undefined) throw new Error('short'); c = (c << 1) | ((byte >> (7 - (bit & 7))) & 1); }
        codes.push(c);
      }
      const j = JSON.parse(lzwDecode(codes));
      return { ok: true, doc: j };
    } catch (e) { return { ok: false, error: 'Ce code est incomplet ou abîmé : recopie-le en entier.' }; }
  }

  /* ---------------------------------------------------------- provenance */
  const V1_NAMES = {};
  for (const [a, k] of Object.entries(ALIASES)) V1_NAMES[k] = a;
  function provenanceOf(doc, path) {
    const p = (doc && doc.provenance) || {};
    const full = String(path);
    const m = full.match(/^variants\.([A-D])\.(.+)$/);
    const vk = m ? m[1] : (doc && doc.active) || 'A', rel = m ? m[2] : full;
    const key = paramKey(rel) || rel;
    const tries = [full, 'variants.' + vk + '.' + key, 'variants.' + vk + '.' + (V1_NAMES[key] || key), key, V1_NAMES[key]].filter(Boolean);
    for (const t of tries) if (p[t]) return Object.assign({ kind: 'H' }, p[t]);
    if (doc && doc.kind === 'student') return { kind: 'H', note: 'C’est ton choix : une hypothèse de ta mission.' };
    return { kind: 'H', note: 'Hypothèse de l’Atelier : cette valeur n’est pas publiée.' };
  }

  /* ---------------------------------------------------------- ?apply= */
  const fmtNum = x => String(x).replace('.', ',');
  function coerce(key, raw) {
    const d = PARAMS[key], s = String(raw).trim();
    const label = d.label.toLowerCase();
    if (d.type === 'number') {
      const x = Number(s.replace(',', '.'));
      if (s === '' || !isFinite(x)) throw new Error(`Valeur illisible pour « ${key} » : « ${s} ».`);
      if (x < d.min || x > d.max) throw new Error(`Hors bornes : ${label} = ${fmtNum(x)} ${d.unit || ''} (de ${fmtNum(d.min)} à ${fmtNum(d.max)} ${d.unit || ''}).`.replace(/\s+\)/, ')').replace(/ +\./, '.'));
      return x;
    }
    if (d.type === 'bool') {
      if (/^(1|true|oui|yes)$/i.test(s)) return true;
      if (/^(0|false|non|no)$/i.test(s)) return false;
      throw new Error(`Valeur illisible pour « ${key} » : « ${s} » (oui ou non).`);
    }
    if (d.type === 'enum') {
      const v = d.values.find(x => String(x) === s);
      if (v === undefined) throw new Error(`Hors bornes : ${label} = « ${s} » (valeurs permises : ${d.values.join(', ')}).`);
      return v;
    }
    if (d.type === 'list') {
      const items = s.split('|').map(x => x.trim()).filter(Boolean);
      const bad = items.filter(x => !d.values.includes(x));
      if (bad.length) throw new Error(`Hors bornes : ${label} inconnue${bad.length > 1 ? 's' : ''} : ${bad.join(', ')}.`);
      if (items.length < d.min || items.length > d.max) throw new Error(`Hors bornes : de ${d.min} à ${d.max} ${label}.`);
      return Array.from(new Set(items));
    }
    throw new Error('type');
  }
  /** 'orbit.hKm:600,radio.rb:4800' ; a list is written with '|'. Throws a readable Error on an unknown path or a value out of bounds. */
  function applyQuery(q) {
    const out = [];
    const text = String(q == null ? '' : q).trim();
    if (!text) return out;
    for (const pair of text.split(',')) {
      if (!pair.trim()) continue;
      const i = pair.indexOf(':');
      if (i < 0) throw new Error(`Réglage illisible : « ${pair.trim()} » (attendu chemin:valeur).`);
      const field = pair.slice(0, i).trim(), key = paramKey(field);
      if (!key) throw new Error(`Chemin inconnu : « ${field} ».`);
      out.push({ path: key, value: coerce(key, pair.slice(i + 1)), field });
    }
    return out;
  }
  /** Checks one value against the bounds of a parameter; returns the coerced value or throws. */
  const check = (field, value) => {
    const key = paramKey(field); if (!key) throw new Error(`Chemin inconnu : « ${field} ».`);
    // the views may write whole stations ({ id, ant, env, minEl }): the ids are checked, the objects kept
    if (key === 'ground.stations' && Array.isArray(value) && value.some(s => s && typeof s === 'object')) { coerce(key, value.map(s => (s && s.id) || s).join('|')); return value; }
    return coerce(key, Array.isArray(value) ? value.join('|') : value);
  };

  /* ---------------------------------------------------------- evaluation (engines injected: pure) */
  const gapCache = new Map();
  const CHECK_LABEL = { energie: 'Énergie', liaison: 'Liaison radio', donnees: 'Données par jour', image: 'Résolution de l’image', delai: 'Attente entre deux contacts', vie: 'Durée de vie en orbite' };
  const CHECK_MODULE = { energie: 'power', liaison: 'radio', donnees: 'obc', image: 'payload', delai: 'ground', vie: 'life' };
  const METRIC_MODULE = { maxGapH: 'ground', meanGapH: 'ground', contactMinPerDay: 'ground', contactsPerDay: 'ground', energyRatio: 'power', energyMarginPct: 'power', dataRatio: 'obc', dataDownPerDayMB: 'obc', gsdM: 'payload', swathKm: 'payload', revisitMeanH: 'orbit', lifetimeDays: 'life', linkMinElDeg: 'radio', uplinkMarginDb: 'radio', socMinPct: 'power' };
  const worst = list => (list.includes('ko') ? 'ko' : list.includes('warn') ? 'warn' : list.includes('ok') ? 'ok' : 'na');
  function checkValue(c) {
    const t = c.text || {};
    switch (c.id) {
      case 'energie': return { value: t.ratio, unit: '×', margin: t.ratio != null ? t.ratio / 1.2 - 1 : null };
      case 'liaison': return { value: t.best == null ? null : Math.max(t.best, MIN_EL_PASS), unit: '°', margin: null };   // refined in linkCheck()
      case 'donnees': return { value: t.ratio, unit: '×', margin: t.ratio != null && isFinite(t.ratio) ? t.ratio - 1 : null };
      case 'image': return { value: t.gsdM, unit: 'm', margin: t.gsdM ? t.targetM / (3 * t.gsdM) - 1 : null };
      case 'delai': return { value: t.maxGapH, unit: 'h', margin: t.wantedH ? 1 - t.maxGapH / t.wantedH : null };
      case 'vie': return { value: t.life && t.life.days, unit: 'j', margin: null };
      default: return { value: null, unit: '', margin: null };
    }
  }
  /* Downlink check. The engine gives minLink, the lowest elevation where the downlink closes with its reserve (often 0°:
   * from the horizon), which the panel used to show as « 0 ° ». Shown now: the elevation from which the passes are
   * used for the downlink (minLink, never below the 10° of the obstacles, GLMission.MIN_EL_OBSTACLES) and the downlink
   * margin in dB at that elevation for the best station (GLPhysics.linkBudget with the variant's EIRP and bit rate,
   * exactly as GLMission.linkMinElevation computes it). 0 dB means: the link is the limit, not the obstacles. */
  const MIN_EL_PASS = 10;
  const NBSP = String.fromCharCode(160);
  const frDb = x => { const r = Math.round(x * 10) / 10; return (r < 0 ? '−' : r > 0 ? '+' : '') + Math.abs(r).toFixed(1).replace('.', ',') + NBSP + 'dB'; };
  const frDeg = x => String(Math.round(x * 10) / 10).replace('.', ',') + '°';
  function linkCheck(c, mission, M, P) {
    const st = (mission.perStation || []).filter(s => s.minEl != null && s.minEl < 90);
    if (!st.length) { c.value = null; c.valueText = 'aucune station'; c.tip = 'Avec cette puissance et ce débit, la liaison descendante ne se ferme à aucune élévation.'; return; }
    const best = st.reduce((a, s) => (s.minLink < a.minLink ? s : a));
    const floor = M && M.MIN_EL_OBSTACLES != null ? M.MIN_EL_OBSTACLES : MIN_EL_PASS;
    const el = Math.max(best.minLink, floor);
    c.value = el; c.unit = '°';
    c.valueText = 'dès ' + frDeg(el);
    c.station = best.name;
    if (P && P.linkBudget && M && M.eirpDbw) {
      const d = mission.design, env = best.sea ? 'quiet' : d.ground.env;
      c.marginDb = P.linkBudget(el, d.orbit.hKm, d.ground.ant, env, { rb: d.radio.rb, eirp: M.eirpDbw(d.radio.eirpW) }).margin;
      c.marginText = frDb(c.marginDb);
    }
    const need = P && P.LINK ? ' (au-delà des ' + (P.LINK.threshold + P.LINK.margin) + NBSP + 'dB d’Eb/N0 demandés : seuil ' + P.LINK.threshold + NBSP + 'dB et ' + P.LINK.margin + NBSP + 'dB de réserve)' : '';
    c.tip = 'Liaison descendante vers ' + best.name + ' : elle se ferme dès ' + frDeg(best.minLink)
      + (best.minLink < floor ? ' ; les passages ne comptent qu’au-dessus de ' + floor + '° (obstacles)' : ' ; plus bas, la marge manque')
      + '. Marge à ' + frDeg(el) + ' : ' + (c.marginText || '—') + need + '.';
  }
  /* Evaluations already computed (undo, redo, change of variant, changes outside the design: name, faults, seed…). */
  const evalCache = new Map();
  function evalKey(doc, vk, eng) {
    return JSON.stringify([vk, doc.variants[vk], doc.requirements || null, doc.need ? doc.need.targets || null : null, !!eng.GLReq, !!eng.tles, !!eng.GLPhysics]);
  }
  function placeOf(GLMission, t) {
    if (t && typeof t === 'object' && isFinite(t.lat) && isFinite(t.lon)) return t;
    return GLMission.place ? GLMission.place(t) : (GLMission.PLACES || {})[t];
  }
  const clock = () => ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now());
  function evaluate(doc, vk, eng = {}) {
    const t0 = clock();
    vk = vk && doc.variants[vk] ? vk : doc.active;
    const useCache = eng.cache !== false;
    const key = useCache ? evalKey(doc, vk, eng) : null;
    const hit = key && evalCache.get(key);
    if (hit && hit.eng === eng.GLMission) return Object.assign({}, hit.res, { ms: clock() - t0, cached: true });
    const res = compute(doc, vk, eng, t0);
    if (key) { evalCache.set(key, { eng: eng.GLMission, res }); if (evalCache.size > 32) evalCache.delete(evalCache.keys().next().value); }
    return res;
  }
  function compute(doc, vk, eng, t0) {
    const M = eng.GLMission, R = eng.GLReq, P = eng.GLPhysics;
    const v = doc.variants[vk];
    const design = designOf(v);
    const mission = M.evaluate(design, eng.tles || undefined);
    const checks = mission.checks.map(c => Object.assign({ id: c.id, label: CHECK_LABEL[c.id] || c.title, status: c.status, module: CHECK_MODULE[c.id] || null, text: c.text }, checkValue(c)));
    for (const c of checks) if (c.id === 'liaison') linkCheck(c, mission, M, P);
    // constellation: longest wait between two contacts over the mission's targets (or its ground stations)
    let gaps = null;
    const nSat = v.orbit.nSat || 1;
    const wantGaps = nSat > 1 || (doc.requirements || []).some(r => /GapH$/.test(r.metric || r.check || ''));
    if (wantGaps && M.constellationGaps) {
      const targets = ((doc.need && Array.isArray(doc.need.targets) && doc.need.targets.length) ? doc.need.targets : design.ground.stations)
        .map(x => placeOf(M, x)).filter(Boolean).map(p => ({ lat: p.lat, lon: p.lon, name: p.name }));
      if (targets.length) {
        const w = v.orbit.walker || null;
        const args = { hKm: design.orbit.hKm, incDeg: design.orbit.sso ? null : design.orbit.incDeg, N: nSat,
          mode: w && w.planes > 1 ? 'raan' : 'plane', dRaanDeg: w && w.dRaanDeg != null ? w.dRaanDeg : undefined, targets, minEl: 10, stepS: 60 };
        const key = JSON.stringify(args);
        gaps = gapCache.get(key);
        if (!gaps) {
          try { gaps = M.constellationGaps(args); } catch (e) { gaps = null; }
          if (gaps) { gapCache.set(key, gaps); if (gapCache.size > 64) gapCache.delete(gapCache.keys().next().value); }
        }
        if (gaps) gaps = Object.assign({ args }, gaps);
      }
    }
    let metrics = {};
    if (R && R.metricsFrom) metrics = R.metricsFrom({ evaluation: mission, gaps });
    if (mission.life && mission.life.days != null && mission.life.kind !== 'above') metrics.lifetimeDays = mission.life.days;
    let requirements = null;
    if (R && R.evaluate && (doc.requirements || []).length) {
      requirements = R.evaluate(doc.requirements, metrics);
      for (const r of requirements.rows) {
        checks.push({ id: 'req:' + r.id, req: r.id, label: r.id + ' · ' + r.text, status: r.status, value: r.value, unit: r.unit, margin: r.margin,
          target: r.target, op: r.op, module: METRIC_MODULE[r.metric] || 'req', metric: r.metric });
      }
    }
    const counts = { ok: 0, warn: 0, ko: 0, na: 0 };
    for (const c of checks) counts[c.status] = (counts[c.status] || 0) + 1;
    const verdict = counts.ko ? 'ko' : counts.warn ? 'warn' : 'ok';
    const plural = (n, a, b) => n + ' ' + (n > 1 ? b : a);
    const parts = [plural(counts.ok, 'tenue', 'tenues')];
    if (counts.warn) parts.push(plural(counts.warn, 'limite', 'limites'));
    if (counts.ko) parts.push(plural(counts.ko, 'échec', 'échecs'));
    // module badges
    const modules = {};
    for (const m of MODULES) modules[m.id] = worst(checks.filter(c => c.module === m.id).map(c => c.status));
    modules.need = doc.need && (doc.need.text || doc.need.problemId) ? 'ok' : 'na';
    modules.req = requirements ? requirements.verdict : 'na';
    if (modules.orbit === 'na') modules.orbit = modules.ground === 'ko' && nSat > 1 ? 'warn' : 'ok';
    if (modules.ground === 'na') modules.ground = modules.radio;
    const ms = clock() - t0;
    return { variant: vk, design, mission, checks, metrics, gaps, requirements, counts, verdict, verdictLabel: parts.join(', '), modules, ms, computeMs: ms, cached: false };
  }

  return {
    FORMAT, KEY, V1_KEY, KINDS, VARIANTS, STATIONS, PARAMS, ALIASES, MODULES,
    create, migrateV1, normalize, emptyVariant, variantFromDesign, designOf,
    get, set, paramKey, readParam, change, history, diff, toJSON, fromJSON, toCode, fromCode, provenanceOf,
    applyQuery, check, evaluate,
  };
});
