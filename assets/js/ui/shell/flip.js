/* SenSpaceLab — FLIP transitions (GLFlip). docs/v7/contrats.md §5.
 * Only transform and opacity animate; reduced motion turns the move into a 120 ms fade.
 *
 *   GLFlip.flip(elements, () => { …change the DOM… }, { duration: 320 })   // cards that reorder, a card that opens
 *   GLFlip.fly(fromEl, toEl, { label: 'Altitude 550 km' })                 // a small card that flies to a target (decision -> open mission)
 */
(function (root) {
  'use strict';
  const M = () => root.GLMotion;
  const reduced = () => document.documentElement.dataset.motion === 'reduced';
  function flip(elements, mutate, opts = {}) {
    const els = (elements instanceof Element ? [elements] : Array.from(elements || [])).filter(Boolean);
    const first = new Map(els.map(el => [el, el.getBoundingClientRect()]));
    mutate();
    const duration = opts.duration || 320, easing = (M() && M().EASE.standard) || 'ease';
    return els.map(el => {
      const a = first.get(el), b = el.getBoundingClientRect();
      if (!el.isConnected || !el.animate) return null;
      if (reduced()) return el.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 120 });
      const dx = a.left - b.left, dy = a.top - b.top, sx = b.width ? a.width / b.width : 1, sy = b.height ? a.height / b.height : 1;
      if (!dx && !dy && sx === 1 && sy === 1) return null;
      return el.animate([{ transformOrigin: 'top left', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: 'top left', transform: 'none' }], { duration, easing });
    });
  }
  function fly(fromEl, toEl, opts = {}) {
    if (!fromEl || !toEl) return Promise.resolve();
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    const card = document.createElement('div');
    card.textContent = opts.label || '';
    card.setAttribute('aria-hidden', 'true');
    Object.assign(card.style, { position: 'fixed', zIndex: 450, left: a.left + 'px', top: a.top + 'px', padding: '6px 10px', background: 'var(--surface)', border: '1px solid var(--mine)', borderRadius: '8px', boxShadow: 'var(--shadow-float)', font: '500 13px var(--f-sans)', color: 'var(--ink)', pointerEvents: 'none', whiteSpace: 'nowrap' });
    document.body.appendChild(card);
    const dx = b.left + b.width / 2 - (a.left + card.offsetWidth / 2), dy = b.top + b.height / 2 - (a.top + card.offsetHeight / 2);
    const anim = reduced()
      ? card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })
      : card.animate([{ transform: 'translate(0, 0) scale(1)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0.2 }], { duration: opts.duration || 320, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)', fill: 'forwards' });
    return anim.finished.then(() => card.remove(), () => card.remove());
  }
  root.GLFlip = { flip, fly };
})(window);
