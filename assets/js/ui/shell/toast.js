/* SenSpaceLab — toasts (GLToast). docs/v7/contrats.md §4.
 * States: 'info' (default), 'progress' (stays until updated), 'success', 'error'. One action button at most,
 * usually « Annuler » (pass `undo`). Polite live region. At most 3 on screen.
 *
 *   const t = GLToast.show({ title: 'Altitude 600 km envoyée à FLEUVE · variante B', undo: () => …, state: 'success' });
 *   const p = GLToast.show({ title: 'Calcul en cours…', state: 'progress' }); p.update({ title: 'Calcul terminé', state: 'success' });
 *   t.close();
 */
(function (root) {
  'use strict';
  let zone = null;
  const ICON = { info: 'i-info', success: 'i-check', error: 'i-close', progress: null };
  function ensureZone() {
    if (zone) return zone;
    zone = document.createElement('div');
    zone.className = 'gl-toasts';
    zone.setAttribute('role', 'status');
    zone.setAttribute('aria-live', 'polite');
    document.body.appendChild(zone);
    return zone;
  }
  function show(opts) {
    if (typeof opts === 'string') opts = { title: opts };
    const z = ensureZone();
    const el = document.createElement('div');
    el.className = 'gl-toast';
    let timer = 0;
    const handle = {
      el,
      update(o) {
        Object.assign(opts, o);
        const st = opts.state || 'info';
        el.dataset.state = st;
        const ic = ICON[st];
        el.innerHTML = (ic ? `<svg class="gl-toast-ic" width="16" height="16" aria-hidden="true"><use href="#${ic}"/></svg>` : '<span class="gl-toast-ic" aria-hidden="true"></span>') + '<div class="gl-toast-text"></div>';
        const tx = el.querySelector('.gl-toast-text');
        tx.textContent = opts.title || '';
        if (opts.body) { const s = document.createElement('small'); s.textContent = opts.body; tx.appendChild(s); }
        const action = opts.undo ? { label: 'Annuler', run: opts.undo } : opts.action;
        if (action) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'gl-toast-act'; b.textContent = action.label;
          b.addEventListener('click', () => { try { action.run(); } finally { handle.close(); } });
          el.appendChild(b);
        }
        clearTimeout(timer);
        if (st !== 'progress') timer = setTimeout(handle.close, opts.duration || (action ? 7000 : 4500));
        return handle;
      },
      close() {
        clearTimeout(timer);
        if (!el.isConnected) return;
        el.classList.add('is-leaving');
        setTimeout(() => el.remove(), 200);
      },
    };
    handle.update({});
    z.appendChild(el);
    while (z.children.length > 3) z.firstElementChild.remove();
    return handle;
  }
  root.GLToast = { show };
})(window);
