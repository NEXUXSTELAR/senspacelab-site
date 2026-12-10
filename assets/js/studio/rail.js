/* SenSpaceLab v7 — the rail of the Atelier (window.GLStudioRail). Lot F1. Plan §5.2 « Rail (Arc + Figma) ».
 * Missions of this device (as spaces), variants A to D as vertical tabs, the 14 modules each with a readable badge
 * (✓ tient, ⚠ limite, ✗ échec, · non vérifiable). Rendered by GLStudio after every change; keyboard: Tab, Entrée.
 *   GLStudioRail.render(el, studio)
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = { ok: '✓', warn: '⚠', ko: '✗', na: '·' };
  const WORD = { ok: 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' };
  const KIND = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' };
  const NA_WHY = { thermal: 'Thermique : calcul prévu en V2', adcs: 'Attitude : calcul prévu en V2', cost: 'Coût : aucun prix inventé, lignes à chiffrer', risks: 'Risques : registre à remplir', impact: 'Impact attendu, non mesuré' };
  const GROUPS = [['Mission', ['need', 'req', 'impact']], ['Satellite', ['payload', 'power', 'thermal', 'adcs', 'obc']], ['Orbite et sol', ['orbit', 'radio', 'ground', 'life']], ['Projet', ['cost', 'risks']]];
  let wired = false, last = '';

  function render(el, st) {
    if (!el) return;
    const S = root.GLStudioModel, doc = st.doc, ev = st.evaluation, sel = st.selection.module;
    const docs = st.docs().slice(0, 8);
    const key = JSON.stringify([doc && doc.id, doc && doc.name, doc && Object.keys(doc.variants), doc && Object.values(doc.variants).map(v => v.label), st.variant, ev && ev.modules, sel, docs.map(d => d.id + d.name), st.mode]);
    if (key === last) return;
    last = key;
    let h = '<h1 class="gl-panel-title st-rail-title">Atelier de mission</h1>';
    h += '<div class="gl-rail-group" id="st-g-missions">Missions de cet appareil</div><ul class="st-rail-list" aria-labelledby="st-g-missions">';
    if (st.ephemeral && doc) h += `<li><span class="gl-rail-item is-active" aria-current="true"><span class="st-swatch" data-kind="${KIND[doc.kind]}" aria-hidden="true"></span><span class="st-ri-name">${esc(doc.name)}</span><span class="st-ri-meta">démo</span></span></li>`;
    for (const d of docs) {
      const cur = doc && d.id === doc.id;
      h += `<li><button type="button" class="gl-rail-item${cur ? ' is-active' : ''}"${cur ? ' aria-current="true"' : ''} data-rail-doc="${esc(d.id)}" data-tip="${esc(d.label)}"><span class="st-swatch" data-kind="${KIND[d.kind]}" aria-hidden="true"></span><span class="st-ri-name">${esc(d.name)}</span><span class="st-sr"> · ${esc(d.label)}</span></button></li>`;
    }
    h += '<li><button type="button" class="gl-rail-item st-ri-new" data-rail-new><svg width="16" height="16" aria-hidden="true"><use href="#i-sparkle"/></svg><span class="st-ri-name">Nouvelle mission</span></button></li></ul>';
    if (doc) {
      h += '<div class="gl-rail-group" id="st-g-var">Variantes</div><div class="st-variants" role="tablist" aria-labelledby="st-g-var" aria-orientation="vertical">';
      for (const k of S.VARIANTS) {
        const v = doc.variants[k];
        if (v) h += `<button type="button" role="tab" class="st-var${k === st.variant ? ' is-on' : ''}" aria-selected="${k === st.variant}" data-rail-var="${k}" data-tip="${esc(v.label || 'Variante ' + k)}"><b>${k}</b><span class="st-var-l">${esc(v.label || 'Variante ' + k)}</span></button>`;
      }
      const free = S.VARIANTS.find(k => !doc.variants[k]);
      if (free) h += `<button type="button" class="st-var st-var-add" data-rail-dup="${free}" data-tip="Copie la variante ${st.variant} en ${free}"><b>+</b><span class="st-var-l">Dupliquer en variante ${free}</span></button>`;
      h += '</div>';
      // the 14 modules in four short groups, two columns (the number stays the keyboard shortcut, shown when folded)
      h += '<div class="gl-rail-group" id="st-g-mod">Modules</div><div class="st-mod-groups" aria-labelledby="st-g-mod">';
      for (const [title, ids] of GROUPS) {
        h += `<div class="st-mod-gt" aria-hidden="true">${esc(title)}</div><ul class="st-modules" aria-label="${esc(title)}">`;
        for (const id of ids) {
          const i = S.MODULES.findIndex(m => m.id === id); if (i < 0) continue;
          const m = S.MODULES[i], s = ev ? ev.modules[m.id] : 'na';
          const why = s === 'na' ? (NA_WHY[m.id] || 'Non vérifiable avec les entrées actuelles') : m.label + ' : ' + WORD[s];
          h += `<li><button type="button" class="gl-rail-item st-mod${sel === m.id ? ' is-active' : ''}"${sel === m.id ? ' aria-current="true"' : ''} data-rail-mod="${m.id}" data-tip="${esc(why)}"${i < 9 && st.mode === 'ingenieur' ? ` data-keys="${i + 1}"` : ''}>
          <span class="st-mod-n">${String(i + 1).padStart(2, '0')}</span><span class="st-ri-name">${esc(m.label)}</span>
          <span class="st-badge" data-status="${s}" aria-hidden="true">${ICON[s]}</span><span class="st-sr">, ${WORD[s]}</span></button></li>`;
        }
        h += '</ul>';
      }
      h += '</div>';
    }
    el.innerHTML = h;
    if (!wired) {
      wired = true;
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        const G = root.GLStudio;
        if (b.dataset.railDoc) G.openDoc(b.dataset.railDoc);
        else if (b.hasAttribute('data-rail-new')) G.openGallery();
        else if (b.dataset.railVar) G.switchVariant(b.dataset.railVar);
        else if (b.dataset.railDup) G.duplicateVariant(G.variant, b.dataset.railDup);
        else if (b.dataset.railMod) { G.select(b.dataset.railMod); if (root.GLInspector && innerWidth < 1024) root.GLInspector.rail('closed'); }
      });
      el.addEventListener('keydown', e => {
        const t = e.target.closest('[data-rail-var]'); if (!t || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
        const all = Array.from(el.querySelectorAll('[data-rail-var]')), i = all.indexOf(t);
        const n = all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length];
        e.preventDefault(); root.GLStudio.switchVariant(n.dataset.railVar);
        const f = el.querySelector(`[data-rail-var="${n.dataset.railVar}"]`); if (f) f.focus();
      });
    }
  }
  root.GLStudioRail = { render, reset() { last = ''; } };
})(window);
