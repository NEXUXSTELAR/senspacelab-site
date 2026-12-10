/* SenSpaceLab — the Carnet (GLCarnet): what the learner has understood, kept on this device only (no account).
 * v6 format kept as it is (docs/v7/contrats.md §6.1): v6 pages and v7 pages read the same keys.
 *
 * Three states per défi, no points:
 *   crayon  = started (the bet is placed)
 *   encre   = understood (the loop is finished and the "pourquoi" question answered)
 *   couleur = mastered (a recall question on a new situation answered right, at least 3 days after "encre")
 * Recalls are offered 1, 3 and 7 days after "encre" (spaced retrieval), then 21 and 60 days.
 * Several first names can share one phone: each profile has its own carnet.
 *
 * Storage (unchanged since v6):
 *   'senspacelab.profil'            current first name ('' = the shared carnet)
 *   'senspacelab.carnet[.<name>]'   { defis: { <id>: { etape, pari, pariOk, debut, encre, rappels: [{ t, ok }], couleur } } }
 * v7 adds ONE optional field per entry, ignored by v6 code: pin: true (kept out of the automatic archive).
 *
 * v7 API (on top of the v6 one, which is unchanged):
 *   lastActivity(id) · pin(id, on?) · pinned(id) · archived(ids, { days }) · schedule(ids) · snapshot() · restore(snap)
 *   exportFile(extra?) -> { format: 'senspacelab.moi/1', … } · importFile(obj) -> { carnets, defis } | null (merges, never loses)
 *   importer(code) merges too (v6 replaced the carnet: v7 keeps whatever is more advanced, so nothing is lost).
 *   effacer() returns a snapshot for « Annuler ».
 * UMD: window.GLCarnet in the browser; module.exports = factory(store, now) for the node tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.GLCarnet = factory(root.localStorage, () => Date.now());
})(typeof self !== 'undefined' ? self : this, function (store, now) {
  'use strict';
  const DAY = 86400000;
  const STEPS = [1, 3, 7, 21, 60];
  const ARCHIVE_DAYS = 30;
  const FORMAT = 'senspacelab.moi/1';
  const LEGACY_FORMAT = 'gaindelab.moi/1';   // legacy name: files saved before 7/12/2026 still import
  const PROFIL_KEY = 'senspacelab.profil';
  const safe = f => { try { return f(); } catch (e) { return null; } };
  const profil = () => safe(() => store.getItem(PROFIL_KEY)) || '';
  const key = p => 'senspacelab.carnet' + (p ? '.' + p : '');
  const cleanName = name => String(name || '').trim().slice(0, 30).replace(/[^\p{L}\p{N} '-]/gu, '');
  const valid = s => s && typeof s === 'object' && s.defis && typeof s.defis === 'object';
  function read(p = profil()) {
    const s = safe(() => JSON.parse(store.getItem(key(p))));
    return valid(s) ? s : { defis: {} };
  }
  let state = read();
  const listeners = new Set();
  const emit = () => listeners.forEach(fn => fn(state));
  function save() { safe(() => store.setItem(key(profil()), JSON.stringify(state))); emit(); }
  const entry = id => (state.defis[id] = state.defis[id] || { etape: 0 });
  const clone = o => JSON.parse(JSON.stringify(o));

  /** Merge two entries of the same défi: keep the first bet, the earliest dates, every recall (nothing is lost). */
  function mergeEntry(a, b) {
    if (!a) return clone(b);
    if (!b) return clone(a);
    const first = (x, y) => (x == null ? y : y == null ? x : Math.min(x, y));
    const out = Object.assign({}, b, a);
    out.etape = Math.max(a.etape || 0, b.etape || 0);
    const bet = a.pari != null && b.pari != null ? ((a.debut || Infinity) <= (b.debut || Infinity) ? a : b) : (a.pari != null ? a : b);
    if (bet.pari != null) { out.pari = bet.pari; out.pariOk = bet.pariOk; }
    ['debut', 'encre', 'couleur'].forEach(k => { const v = first(a[k], b[k]); if (v == null) delete out[k]; else out[k] = v; });
    const seen = new Set(), rappels = [];
    (a.rappels || []).concat(b.rappels || []).forEach(r => { const k = r.t + ':' + Boolean(r.ok); if (!seen.has(k)) { seen.add(k); rappels.push({ t: r.t, ok: Boolean(r.ok) }); } });
    if (a.rappels || b.rappels) out.rappels = rappels.sort((x, y) => x.t - y.t);
    if (a.pin || b.pin) out.pin = true; else delete out.pin;
    return out;
  }
  function mergeState(into, from) {
    let n = 0;
    Object.keys(from.defis || {}).forEach(id => { const e = from.defis[id]; if (e && typeof e === 'object') { into.defis[id] = mergeEntry(into.defis[id], e); n++; } });
    return n;
  }

  const api = {
    DAY, STEPS, ARCHIVE_DAYS, FORMAT,
    get profil() { return profil(); },
    profils() {
      const out = new Set(['']);
      safe(() => { for (let i = 0; i < store.length; i++) { const k = store.key(i); if (k && k.startsWith('senspacelab.carnet.')) out.add(k.slice(19)); } });
      return [...out];
    },
    setProfil(name) {
      name = cleanName(name);
      safe(() => store.setItem(PROFIL_KEY, name)); state = read(name);
      if (name && safe(() => store.getItem(key(name))) == null) safe(() => store.setItem(key(name), JSON.stringify(state)));
      emit();
      return name;
    },
    get(id) { return state.defis[id] || null; },
    etat(id) { const e = state.defis[id]; return !e ? 'vierge' : e.couleur ? 'couleur' : e.encre ? 'encre' : e.pari != null ? 'crayon' : 'vierge'; },
    /** Remember where the learner is in the loop, to resume after a power cut. */
    etape(id, n) { const e = entry(id); if (n > (e.etape || 0)) { e.etape = n; save(); } return e.etape; },
    pari(id, choice, ok) { const e = entry(id); if (e.pari == null) { e.pari = choice; e.pariOk = Boolean(ok); e.debut = now(); } e.etape = Math.max(e.etape || 0, 1); save(); },
    encre(id) { const e = entry(id); if (!e.encre) { e.encre = now(); e.rappels = []; } e.etape = Math.max(e.etape || 0, 5); save(); },
    /** Next recall date for a défi in "encre" state, or null. */
    prochainRappel(id) {
      const e = state.defis[id]; if (!e || !e.encre || e.couleur) return null;
      const r = e.rappels || [];
      const n = r.filter(x => x.ok).length;
      const last = r.length ? r[r.length - 1].t : e.encre;
      const lastOk = r.length ? r[r.length - 1].ok : true;
      return lastOk ? e.encre + STEPS[Math.min(n, STEPS.length - 1)] * DAY : last + DAY;
    },
    aRevoir(ids) { const t = now(); return ids.filter(id => { const d = api.prochainRappel(id); return d != null && d <= t; }); },
    rappel(id, ok) {
      const e = entry(id); if (!e.encre) return api.etat(id);
      e.rappels = e.rappels || []; e.rappels.push({ t: now(), ok: Boolean(ok) });
      if (ok && now() - e.encre >= 3 * DAY) e.couleur = now();
      save(); return api.etat(id);
    },
    bilan(ids) { const b = { vierge: 0, crayon: 0, encre: 0, couleur: 0 }; ids.forEach(id => b[api.etat(id)]++); return b; },

    /* ---------------------------------------------------------------- v7 */
    /** Last time anything happened on this défi (ms), or null. */
    lastActivity(id) {
      const e = state.defis[id]; if (!e) return null;
      const ts = [e.debut, e.encre, e.couleur].concat((e.rappels || []).map(r => r.t)).filter(x => typeof x === 'number');
      return ts.length ? Math.max(...ts) : null;
    },
    pinned(id) { return Boolean(state.defis[id] && state.defis[id].pin); },
    /** Pin (or unpin) a défi: a pinned défi never goes to the archive. Returns the new value. */
    pin(id, on) {
      const e = entry(id); const v = on === undefined ? !e.pin : Boolean(on);
      if (v) e.pin = true; else delete e.pin;
      save(); return v;
    },
    /** Défis that leave the working lists: nothing to come (no recall), untouched for `days`, not pinned. Nothing is deleted. */
    archived(ids, opts = {}) {
      const limit = now() - (opts.days || ARCHIVE_DAYS) * DAY;
      return ids.filter(id => {
        const s = api.etat(id); if (s === 'vierge' || s === 'encre' || api.pinned(id)) return false;
        const t = api.lastActivity(id); return t != null && t <= limit;
      });
    },
    /** Upcoming recalls, soonest first: [{ id, date, due }]. */
    schedule(ids) {
      const t = now();
      return ids.map(id => ({ id, date: api.prochainRappel(id) })).filter(x => x.date != null)
        .map(x => Object.assign(x, { due: x.date <= t })).sort((a, b) => a.date - b.date);
    },
    snapshot() { return { profil: profil(), state: clone(state) }; },
    restore(snap) {
      if (!snap || !valid(snap.state)) return false;
      if (snap.profil !== profil()) safe(() => store.setItem(PROFIL_KEY, snap.profil));
      state = clone(snap.state); save(); return true;
    },

    /** Short code to move a carnet to another device or hand it to the teacher (v6 format, still read by v6). */
    exporter() { return 'GL1-' + btoa(unescape(encodeURIComponent(JSON.stringify(state)))); },
    /** Paste a code: merged into the current carnet (v6 replaced it; v7 never loses an entry). */
    importer(code) {
      const s = safe(() => JSON.parse(decodeURIComponent(escape(atob(String(code).trim().replace(/^GL1-/, ''))))));
      if (!valid(s)) return false;
      mergeState(state, s); save(); return true;
    },
    /** The whole Moi space as a file (.senspacelab.json): every carnet on the device, plus `extra` (profile, measures…). */
    exportFile(extra = {}) {
      const carnets = {};
      api.profils().forEach(p => { carnets[p] = p === profil() ? clone(state) : read(p); });
      return Object.assign({ format: FORMAT, exported: new Date(now()).toISOString(), profil: profil(), carnets }, extra);
    },
    /** Read a .senspacelab.json file (object or text). Every carnet is merged into the one of the same name. */
    importFile(obj) {
      const f = typeof obj === 'string' ? safe(() => JSON.parse(obj)) : obj;
      if (!f || (f.format !== FORMAT && f.format !== LEGACY_FORMAT) || !f.carnets || typeof f.carnets !== 'object') return null;
      let carnets = 0, defis = 0;
      Object.keys(f.carnets).forEach(p => {
        const name = p ? cleanName(p) : ''; const src = f.carnets[p];
        if (!valid(src) || (p && !name)) return;
        const into = name === profil() ? state : read(name);
        defis += mergeState(into, src); carnets++;
        safe(() => store.setItem(key(name), JSON.stringify(into)));
      });
      state = read(); emit();
      return { carnets, defis };
    },
    /** Empty the current carnet. Returns a snapshot for « Annuler » (restore). */
    effacer() { const snap = api.snapshot(); state = { defis: {} }; save(); return snap; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    merge: mergeEntry,
  };
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', e => { if (e.key === key(profil()) || e.key === PROFIL_KEY) { state = read(); emit(); } });
  return api;
});
