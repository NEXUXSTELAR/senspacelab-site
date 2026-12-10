/* SenSpaceLab — the open mission (GLOpenMission), shown as a pill in the fixed bar. docs/v7/contrats.md §6.
 * Written by the Atelier (owner of the mission), read everywhere. Other pages SEND values to it (Ctrl E), they never edit it.
 *
 * localStorage 'senspacelab.open.v1' = { v: 1, rev: <int, +1 on each write>, id: 'fleuve', name: 'FLEUVE', variant: 'B',
 *   verdict: 'ok' | 'warn' | 'ko' | null, verdictLabel: '11 tenues, 1 limite', kind: 'imagined' | 'reconstruction' | 'announced' | 'student',
 *   href: 'atelier.html?m=fleuve&v=B', updated: ISO }
 * localStorage 'senspacelab.open.inbox.v1' = [{ id: <uuid-like>, field: 'orbit.hKm', value: 600, unit: 'km', label: 'Altitude 600 km',
 *   from: 'sims/kepler.html', lesson: 'B2' | null, why: '…' | null, date: ISO }]   (consumed and emptied by the Atelier)
 *
 *   GLOpenMission.get() -> summary | null ; .set(summary) (Atelier only) ; .clear() ; .on(fn) (fires on 'storage' too)
 *   GLOpenMission.send({ field, value, unit, label, from, lesson, why }, { sourceEl }) -> entry ; shows a toast with « Annuler »;
 *     when there is no open mission the toast offers « Créer une mission avec cette valeur » (atelier.html?t=blank&<field>=<value>)
 *   GLOpenMission.inbox() -> entries ; .take() -> entries and empties the inbox (Atelier) ; .unsend(id)
 *   GLOpenMission.addMenuItem({ label, href | run }) -> extra items in the pill menu
 */
(function (root) {
  'use strict';
  const KEY = 'senspacelab.open.v1', INBOX = 'senspacelab.open.inbox.v1';
  const listeners = new Set(), extra = [];
  const VERDICT = { ok: '✓', warn: '⚠', ko: '✗' };
  const VERDICT_SR = { ok: 'tient', warn: 'limite', ko: 'ne tient pas' };
  const readJSON = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const valid = s => s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string';
  function get() { const s = readJSON(KEY, null); return valid(s) ? s : null; }
  function set(summary) {
    if (!valid(summary)) throw new Error('GLOpenMission.set: id and name required');
    const cur = get();
    const next = Object.assign({ v: 1, variant: '', verdict: null, verdictLabel: '', kind: 'student', href: 'atelier.html?m=' + encodeURIComponent(summary.id) }, summary, { rev: ((cur && cur.rev) || 0) + 1, updated: new Date().toISOString() });
    writeJSON(KEY, next); emit(next); return next;
  }
  function clear() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } emit(null); }
  function emit(s) { render(s); listeners.forEach(fn => fn(s)); }
  const inbox = () => { const a = readJSON(INBOX, []); return Array.isArray(a) ? a : []; };
  function take() { const a = inbox(); writeJSON(INBOX, []); render(get()); return a; }
  function unsend(id) { writeJSON(INBOX, inbox().filter(e => e.id !== id)); render(get()); }
  const url = p => (root.GLShell ? root.GLShell.url(p) : p);
  function send(entry, opts = {}) {
    const e = Object.assign({ id: Date.now().toString(36) + Math.floor(performance.now() * 1000 % 1e6).toString(36), date: new Date().toISOString(), from: location.pathname.split('/').slice(-2).join('/') }, entry);
    const m = get();
    if (!m) {
      const q = 't=blank&' + encodeURIComponent(e.field) + '=' + encodeURIComponent(e.value);
      if (root.GLToast) root.GLToast.show({ title: 'Aucune mission ouverte', body: e.label || '', action: { label: 'Créer une mission avec cette valeur', run: () => { location.href = url('atelier.html?' + q); } } });
      return null;
    }
    const a = inbox(); a.push(e); writeJSON(INBOX, a);
    render(m);
    const pill = document.querySelector('[data-open-mission]');
    if (opts.sourceEl && pill && root.GLFlip && pill.offsetParent) root.GLFlip.fly(opts.sourceEl, pill, { label: e.label }).then(pulse); else pulse();
    if (root.GLToast) root.GLToast.show({ title: `${e.label || e.field} envoyée à ${m.name}${m.variant ? ' · variante ' + m.variant : ''}`, state: 'success', undo: () => unsend(e.id) });
    return e;
  }
  function pulse() { const p = document.querySelector('[data-open-mission]'); if (!p) return; p.classList.remove('is-pulse'); void p.offsetWidth; p.classList.add('is-pulse'); }

  /* ------------------------------------------------------------ the pill */
  function render(s) {
    const wrap = document.querySelector('[data-open-wrap]'); if (!wrap) return;
    wrap.hidden = !s;
    const plus = document.querySelector('[data-plus-open]');
    if (plus) { plus.hidden = !s; if (s) { plus.href = url(s.href || 'atelier.html'); plus.textContent = 'Mission ouverte : ' + s.name; } }
    if (!s) return;
    wrap.querySelector('[data-open-name]').textContent = s.name;
    wrap.querySelector('[data-open-variant]').textContent = s.variant ? '· ' + s.variant : '';
    const v = wrap.querySelector('[data-open-verdict]');
    v.dataset.verdict = s.verdict || '';
    v.textContent = VERDICT[s.verdict] || '';
    const btn = wrap.querySelector('[data-open-mission]');
    const n = inbox().length;
    btn.setAttribute('aria-label', `Mission ouverte : ${s.name}${s.variant ? ', variante ' + s.variant : ''}${s.verdict ? ', ' + VERDICT_SR[s.verdict] : ''}${n ? ', ' + n + ' valeur' + (n > 1 ? 's' : '') + ' reçue' + (n > 1 ? 's' : '') : ''}`);
    btn.dataset.tip = `Mission ouverte : ${s.name}${s.variant ? ' · variante ' + s.variant : ''}${s.verdictLabel ? ' · ' + s.verdictLabel : ''}`;
  }
  function menuItems() {
    const s = get(); if (!s) return [];
    const n = inbox().length;
    return [
      { label: 'Ouvrir dans l’Atelier', href: url(s.href || 'atelier.html') },
      { label: 'Changer de mission', href: url('atelier.html') },
      { label: n ? `Valeurs reçues des cours et simulations (${n})` : 'Aucune valeur reçue', href: url((s.href || 'atelier.html') + ((s.href || '').includes('?') ? '&' : '?') + 'inbox=1'), disabled: !n },
      ...extra,
      { sep: true },
      { label: 'Fermer la mission ouverte', run: clear },
    ];
  }
  function initPill() {
    render(get());
    const btn = document.querySelector('[data-open-mission]'), menu = document.querySelector('[data-open-menu]');
    if (!btn || !menu) return;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (root.GLShell && root.GLShell.toggleMenu) root.GLShell.toggleMenu(btn, menu, () => {
        menu.textContent = '';
        for (const it of menuItems()) {
          if (it.sep) { const d = document.createElement('div'); d.className = 'gl-menu-sep'; menu.appendChild(d); continue; }
          const el = document.createElement(it.href ? 'a' : 'button'); el.setAttribute('role', 'menuitem'); el.textContent = it.label;
          if (it.href) el.href = it.href; else { el.type = 'button'; el.addEventListener('click', () => { it.run(); root.GLShell.closeMenus(); }); }
          if (it.disabled) el.setAttribute('aria-disabled', 'true');
          menu.appendChild(el);
        }
      });
    });
  }
  root.addEventListener('storage', e => { if (e.key === KEY || e.key === INBOX) emit(get()); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPill); else initPill();

  root.GLOpenMission = { KEY, INBOX, get, set, clear, on: fn => { listeners.add(fn); return () => listeners.delete(fn); }, send, inbox, take, unsend, pulse, addMenuItem: it => { extra.push(it); } };
})(window);
