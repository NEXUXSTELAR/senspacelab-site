/* SenSpaceLab — the single command registry (GLCommands). docs/v7/contrats.md §4. Plan §3.3.
 * It feeds the palette (Ctrl K), context menus, the status bar and the "?" shortcut sheet:
 * a shortcut that is shown is a shortcut that works (it is bound through GLKeys when registered).
 * Classic <script> (window.GLCommands) and CommonJS (tests/unit/commands.test.js): search and ranking are pure.
 *
 * GLCommands.register({
 *   id: 'atelier.duplicate',            // unique, "<space>.<verb>"
 *   title: 'Dupliquer en variante',     // French, sentence case
 *   group: 'Actions',                   // one of GROUPS (palette order)
 *   keywords: 'copie variante',         // extra search words
 *   hint: 'Atelier',                    // right-hand text in the palette
 *   shortcut: 'mod+d',                  // optional GLKeys spec; bound unless bindKey === false
 *   href: 'atelier.html?…',             // either href (relative to the site root) …
 *   run(ctx) {},                        // … or run
 *   when() { return true; },            // optional availability
 * }) -> unregister()
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLCommands = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const GROUPS = ['Calcul', 'Récents', 'Aller à', 'Missions', 'Leçons', 'Simulations et outils', 'Observer', 'Données', 'Actions'];
  const USAGE_KEY = 'senspacelab.commands.v1';
  const cmds = new Map();
  const providers = [];
  const listeners = new Set();
  let usage = {};
  const store = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  try { const s = store(); usage = s ? JSON.parse(s.getItem(USAGE_KEY) || '{}') || {} : {}; } catch (e) { usage = {}; }

  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const words = q => norm(q).split(/[\s·,;:]+/).filter(Boolean);

  function register(cmd) {
    if (!cmd || !cmd.id || !cmd.title) throw new Error('GLCommands: id and title required');
    if (cmd.group && !GROUPS.includes(cmd.group)) throw new Error('GLCommands: unknown group ' + cmd.group);
    const c = Object.assign({ group: 'Actions', keywords: '', hint: '' }, cmd);
    if (cmds.has(c.id) && cmds.get(c.id)._unbind) cmds.get(c.id)._unbind();
    if (c.shortcut && c.bindKey !== false && root.GLKeys && root.document) c._unbind = root.GLKeys.bind(c.shortcut, e => run(c.id, { event: e }), { allowInInput: !!c.allowInInput, when: c.when ? () => c.when() : undefined });
    cmds.set(c.id, c);
    emit();
    return () => unregister(c.id);
  }
  function unregister(id) { const c = cmds.get(id); if (c && c._unbind) c._unbind(); cmds.delete(id); emit(); }
  function emit() { listeners.forEach(fn => { try { fn(); } catch (e) { /* listener error */ } }); }
  const get = id => cmds.get(id) || null;
  const list = (filter = {}) => [...cmds.values()].filter(c => (!filter.group || c.group === filter.group) && (!c.when || c.when()));
  const shortcutLabel = c => (c.shortcut && root.GLKeys ? root.GLKeys.label(c.shortcut) : '');

  function record(id, now = Date.now()) {
    const u = usage[id] || { n: 0, last: 0 };
    usage[id] = { n: u.n + 1, last: now };
    try { const s = store(); if (s) s.setItem(USAGE_KEY, JSON.stringify(usage)); } catch (e) { /* quota */ }
  }
  /** frecency: frequency weighted by recency (half-life 7 days), 0..~30 */
  function frecency(id, now = Date.now()) {
    const u = usage[id]; if (!u) return 0;
    const ageDays = Math.max(0, (now - u.last) / 86400000);
    return Math.min(30, u.n * Math.pow(0.5, ageDays / 7) * 4);
  }

  /** Pure scoring: every query word must appear in title, keywords or hint. Higher is better. */
  function score(c, q, now) {
    const ws = words(q);
    if (!ws.length) return 1 + frecency(c.id, now);
    const title = norm(c.title), hay = title + ' ' + norm(c.keywords) + ' ' + norm(c.hint) + ' ' + norm(c.id);
    let s = 0;
    for (const w of ws) {
      const i = hay.indexOf(w);
      if (i < 0) return 0;
      if (title.startsWith(w)) s += 40;
      else if (new RegExp('(^|\\s|-)' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(title)) s += 25;
      else if (title.includes(w)) s += 12;
      else s += 5;
    }
    return s + frecency(c.id, now);
  }

  /** search(q, { limit, now }) -> [{ cmd, score }] sorted by group order then score (static commands only). */
  function search(q, opts = {}) {
    const now = opts.now || Date.now(), limit = opts.limit || 40;
    const out = [];
    for (const c of list()) { const s = score(c, q, now); if (s > 0) out.push({ cmd: c, score: s }); }
    out.sort((a, b) => b.score - a.score || a.cmd.title.localeCompare(b.cmd.title, 'fr'));
    return out.slice(0, limit);
  }
  /** Recently used commands (for the "Récents" group when the query is empty). */
  function recent(n = 5, now = Date.now()) {
    return Object.keys(usage).filter(id => cmds.has(id) && (!cmds.get(id).when || cmds.get(id).when()))
      .sort((a, b) => usage[b].last - usage[a].last).slice(0, n).map(id => cmds.get(id));
  }

  /** Dynamic results (e.g. the Calcul group): provider(q) -> [{ id, group, title, value, mark, fn, note, run, href }] */
  function addProvider(fn) { providers.push(fn); return () => { const i = providers.indexOf(fn); if (i >= 0) providers.splice(i, 1); }; }
  function provide(q) { return providers.flatMap(p => { try { return p(q) || []; } catch (e) { return []; } }); }

  function run(id, ctx = {}) {
    const c = cmds.get(id);
    if (!c || (c.when && !c.when())) return false;
    record(id);
    if (c.run) c.run(ctx);
    else if (c.href && root.location) root.location.href = (root.GLShell ? root.GLShell.url(c.href) : c.href);
    return true;
  }

  return { GROUPS, register, unregister, get, list, search, recent, score, norm, frecency, record, addProvider, provide, run, shortcutLabel, on: fn => { listeners.add(fn); return () => listeners.delete(fn); }, _reset() { cmds.clear(); providers.length = 0; usage = {}; } };
});
