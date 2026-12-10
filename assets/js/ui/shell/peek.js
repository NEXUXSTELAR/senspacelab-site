/* SenSpaceLab — quick look (GLPeek), opened with Space on a focused [data-peek] element. docs/v7/contrats.md §4.
 *   <a href="missions.html?m=fleuve" data-peek data-peek-title="FLEUVE" data-peek-template="tpl-fleuve">…</a>
 *   (the <template id="tpl-fleuve"> holds the preview; without a template the element's data-peek text is shown)
 *   GLPeek.open({ title, body: Node | string (text), href, actions: [{ label, href | run }] }) ; GLPeek.close() ; GLPeek.isOpen()
 */
(function (root) {
  'use strict';
  let layer = null, last = null;
  function close() { if (!layer || layer.hidden) return; layer.hidden = true; if (last && last.focus) last.focus(); }
  function open(o) {
    last = document.activeElement;
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'gl-layer gl-peek';
      layer.innerHTML = '<div class="gl-backdrop" data-close></div><div class="gl-dialog" role="dialog" aria-modal="true" tabindex="-1"><div class="gl-dialog-head"><h2></h2><button class="gl-x" type="button" data-close aria-label="Fermer"><svg width="16" height="16" aria-hidden="true"><use href="#i-close"/></svg></button></div><div class="gl-dialog-body"></div><div class="gl-peek-foot"></div></div>';
      document.body.appendChild(layer);
      layer.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
      layer.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === ' ' && e.target === layer.querySelector('.gl-dialog'))) { e.preventDefault(); close(); } });
    }
    layer.querySelector('h2').textContent = o.title || '';
    const body = layer.querySelector('.gl-dialog-body'); body.textContent = '';
    if (o.body instanceof Node) body.appendChild(o.body); else body.textContent = o.body || '';
    const foot = layer.querySelector('.gl-peek-foot'); foot.textContent = '';
    const acts = (o.actions || []).concat(o.href ? [{ label: 'Ouvrir', href: o.href, primary: true }] : []);
    acts.forEach(a => {
      const b = document.createElement(a.href ? 'a' : 'button');
      b.className = 'btn ' + (a.primary ? '' : 'btn-line') + ' btn-sm';
      b.textContent = a.label;
      if (a.href) b.href = a.href; else { b.type = 'button'; b.addEventListener('click', () => { close(); a.run(); }); }
      foot.appendChild(b);
    });
    foot.hidden = !acts.length;
    layer.hidden = false;
    layer.querySelector('.gl-dialog').focus();
  }
  document.addEventListener('keydown', e => {
    if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target.closest && e.target.closest('[data-peek]');
    if (!t || (root.GLKeys && root.GLKeys.isTyping(e.target))) return;
    e.preventDefault();
    const tpl = t.dataset.peekTemplate && document.getElementById(t.dataset.peekTemplate);
    open({ title: t.dataset.peekTitle || t.textContent.trim().slice(0, 80), body: tpl ? tpl.content.cloneNode(true) : (t.dataset.peek || ''), href: t.getAttribute('href') || null });
  });
  root.GLPeek = { open, close, isOpen: () => !!layer && !layer.hidden };
})(window);
