/* SenSpaceLab — context menus (GLContextMenu). docs/v7/contrats.md §4.
 * Opened by right click, Shift F10 (or the Menu key) on a focused element, or a 500 ms long press on touch.
 *   GLContextMenu.attach(container, target => [
 *     { label: 'Ouvrir', shortcut: 'enter', run() {} },
 *     { label: 'Copier le lien', run() {} },
 *     { sep: true },
 *     { label: 'Voir les sources', href: 'sources.html#s-…' },
 *     { label: 'Comparer avec…', disabled: true },
 *   ], { selector: '[data-mission]' })  -> detach()
 *   GLContextMenu.open(x, y, items) ; GLContextMenu.close()
 * The same menu also opens from a visible button ([data-ctx-button]) so nothing is reachable only by right click.
 * Items with a `command` id run GLCommands.run(id) and show its shortcut.
 */
(function (root) {
  'use strict';
  let menu = null, lastFocus = null;
  function close() { if (!menu) return; const m = menu; menu = null; m.remove(); document.removeEventListener('pointerdown', outside, true); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function outside(e) { if (menu && !menu.contains(e.target)) close(); }
  function open(x, y, items) {
    close();
    lastFocus = document.activeElement;
    menu = document.createElement('div');
    menu.className = 'gl-menu gl-ctx';
    menu.setAttribute('role', 'menu');
    for (const it of items) {
      if (it.sep) { const s = document.createElement('div'); s.className = 'gl-menu-sep'; s.setAttribute('role', 'separator'); menu.appendChild(s); continue; }
      const cmd = it.command && root.GLCommands ? root.GLCommands.get(it.command) : null;
      const el = document.createElement(it.href ? 'a' : 'button');
      el.setAttribute('role', 'menuitem');
      if (it.href) el.href = it.href; else el.type = 'button';
      const label = document.createElement('span'); label.textContent = it.label || (cmd && cmd.title) || ''; el.appendChild(label);
      const sc = it.shortcut || (cmd && cmd.shortcut);
      if (sc && root.GLKeys) { const k = document.createElement('kbd'); k.textContent = root.GLKeys.label(sc); el.appendChild(k); }
      if (it.disabled) el.setAttribute('aria-disabled', 'true');
      el.addEventListener('click', e => { if (it.disabled) return; if (!it.href) e.preventDefault(); close(); if (it.run) it.run(); else if (cmd) root.GLCommands.run(cmd.id); });
      menu.appendChild(el);
    }
    document.body.appendChild(menu);
    const r = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
    const focusables = () => [...menu.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')];
    (focusables()[0] || menu).focus();
    menu.addEventListener('keydown', e => {
      const f = focusables(), i = f.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); f[(i + 1) % f.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); f[(i - 1 + f.length) % f.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); f[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); f[f.length - 1].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(); }
    });
    setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
    return menu;
  }
  function attach(container, itemsFor, opts = {}) {
    const sel = opts.selector || null;
    const targetOf = e => (sel ? e.target.closest(sel) : container);
    const onCtx = e => { const t = targetOf(e); if (!t || !container.contains(t)) return; e.preventDefault(); open(e.clientX, e.clientY, itemsFor(t)); };
    const onKey = e => {
      if (!((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu')) return;
      const t = sel ? e.target.closest(sel) : container; if (!t || !container.contains(t)) return;
      e.preventDefault(); const r = t.getBoundingClientRect(); open(r.left + 12, r.bottom - 4, itemsFor(t));
    };
    let timer = 0, sx = 0, sy = 0;
    const onDown = e => { if (e.pointerType !== 'touch') return; const t = targetOf(e); if (!t) return; sx = e.clientX; sy = e.clientY; timer = setTimeout(() => open(sx, sy, itemsFor(t)), 500); };
    const cancel = e => { if (e && e.type === 'pointermove' && Math.hypot(e.clientX - sx, e.clientY - sy) < 8) return; clearTimeout(timer); };
    const onBtn = e => { const b = e.target.closest('[data-ctx-button]'); if (!b || !container.contains(b)) return; const t = sel ? b.closest(sel) : container; const r = b.getBoundingClientRect(); open(r.left, r.bottom + 4, itemsFor(t || container)); };
    container.addEventListener('contextmenu', onCtx);
    container.addEventListener('keydown', onKey);
    container.addEventListener('pointerdown', onDown);
    container.addEventListener('pointerup', cancel); container.addEventListener('pointercancel', cancel); container.addEventListener('pointermove', cancel);
    container.addEventListener('click', onBtn);
    return () => { container.removeEventListener('contextmenu', onCtx); container.removeEventListener('keydown', onKey); container.removeEventListener('pointerdown', onDown); container.removeEventListener('pointerup', cancel); container.removeEventListener('pointercancel', cancel); container.removeEventListener('pointermove', cancel); container.removeEventListener('click', onBtn); };
  }
  root.GLContextMenu = { attach, open, close, isOpen: () => !!menu };
})(window);
