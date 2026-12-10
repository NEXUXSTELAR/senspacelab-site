/* SenSpaceLab — S / C / H marks on values (GLMarks). docs/DESIGN.md §2.3, contrats §7.
 * Every displayed number carries a mark: S sourced (URL, date opened), C computed (engine function, inputs, test),
 * H hypothesis. Lycée and Ingénieur depths show the mark in superscript; Découverte shows a dotted underline
 * and the same information on hover or touch.
 *
 * HTML (written by hand or by GLMarks.html()):
 *   <span class="gl-val" data-mark="C" data-fn="GLPhysics.period" data-args="[550]" data-test="tests/unit/physics.test.js"
 *         data-domain="orbite circulaire, Terre sphérique">95,6 min<button class="gl-mark" type="button" aria-label="Calculé : d'où vient ce chiffre ?">C</button></span>
 *   <span class="gl-val" data-mark="S" data-src="s-celestrak-1a">…</span>   (data-src = id in window.GL_SOURCES; or data-src-url + data-src-date + data-src-label)
 *   <span class="gl-val" data-mark="H" data-note="Hypothèse : jumeau de 1A">…</span>
 * JS: GLMarks.html(text, { mark: 'C', fn, args, test, domain, src, url, date, label, note }) -> string
 */
(function (root) {
  'use strict';
  const NAMES = { S: 'Sourcé', C: 'Calculé', H: 'Hypothèse' };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function html(text, o = {}) {
    const m = o.mark || 'C';
    const attrs = [['data-mark', m], ['data-fn', o.fn], ['data-args', o.args !== undefined ? JSON.stringify(o.args) : undefined], ['data-test', o.test], ['data-domain', o.domain], ['data-src', o.src], ['data-src-url', o.url], ['data-src-date', o.date], ['data-src-label', o.label], ['data-note', o.note]]
      .filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
    return `<span class="gl-val" ${attrs}>${esc(text)}<button class="gl-mark" type="button" data-mark="${m}" aria-label="${NAMES[m]} : d’où vient ce chiffre ?">${m}</button></span>`;
  }
  /** GL_SOURCES.sources[id] (contrats §9.2); 's-' prefix of the sources.html anchors accepted. */
  function sourceOf(id) { const R = root.GL_SOURCES; if (!id || !R) return null; const m = R.sources || R; return m[id] || m[String(id).replace(/^s-/, '')] || null; }
  let pop = null, owner = null;
  function close() { if (pop) { pop.remove(); pop = null; } if (owner) { owner.setAttribute('aria-expanded', 'false'); owner = null; } }
  function rows(v) {
    const d = v.dataset, out = [['Nature', NAMES[d.mark] || d.mark]];
    if (d.fn) out.push(['Fonction', `<code>${esc(d.fn)}(${esc((d.args || '').replace(/^\[|\]$/g, ''))})</code>`]);
    if (d.domain) out.push(['Validité', esc(d.domain)]);
    if (d.test) out.push(['Test', `<code>${esc(d.test)}</code>`]);
    const S = sourceOf(d.src);
    const url = d.srcUrl || (S && S.url), label = d.srcLabel || (S && (S.label || S.title)), date = d.srcDate || (S && S.opened);
    if (label || url) out.push(['Source', url ? `<a href="${esc(url)}" rel="noopener" target="_blank">${esc(label || url)}</a>` : esc(label)]);
    if (date) out.push(['Consultée le', esc(date)]);
    if (d.src && !S && !url) out.push(['Source', esc(d.src)]);
    if (d.note) out.push(['Note', esc(d.note)]);
    return out.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('');
  }
  function openFor(v, anchor) {
    close();
    owner = anchor; anchor.setAttribute('aria-expanded', 'true');
    pop = document.createElement('div');
    pop.className = 'gl-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'D’où vient ce chiffre ?');
    pop.innerHTML = `<h3>D’où vient ce chiffre ?</h3><dl>${rows(v)}</dl>`;
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(), p = pop.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(r.left - 12, innerWidth - p.width - 8)) + 'px';
    pop.style.top = (r.bottom + 6 + p.height > innerHeight ? Math.max(8, r.top - p.height - 6) : r.bottom + 6) + 'px';
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.gl-mark');
    const v = b ? b.closest('.gl-val') : (document.documentElement.dataset.depth === 'decouverte' ? e.target.closest('.gl-val[data-mark]') : null);
    if (v) { e.preventDefault(); if (owner === (b || v)) close(); else openFor(v, b || v); return; }
    if (pop && !pop.contains(e.target)) close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) { const o = owner; close(); if (o) o.focus(); } });
  root.GLMarks = { html, close, NAMES, sourceOf };
})(window);
