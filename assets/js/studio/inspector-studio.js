/* SenSpaceLab v7 — the inspector of the Atelier, Ingénieur mode (window.GLStudioInspector). Lot F1. Plan §5.2 « Inspecteur ».
 * For the selected module: its parameters (bounded like ?apply=), « Ce que ça change » (indicators with the gap since the
 * last setting), « D’où vient ce chiffre ? » (S / C / H of every parameter and computed value), and the decisions received
 * from the lessons (« Décidé dans la leçon B3, parce que… »). Without a module: the mission at a glance.
 * The structure is rebuilt only when the module, the variant or the shape changes, so that a slider being dragged keeps focus.
 *   GLStudioInspector.render(el, studio)
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ICON = { ok: '✓', warn: '⚠', ko: '✗', na: '·' };
  const WORD = { ok: 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' };
  const DOMAIN = 'orbite circulaire, Terre sphérique, J2 seul ; énergie au pire cas β = 0';
  const TEST = 'tests/unit/mission.test.js';
  // indicators (all computed by the engines at each change; « better » gives the sense of the gap)
  const K = (id, label, get, unit, dp, better, fn) => ({ id, label, get, unit, dp, better, fn });
  const KPI = {
    period: K('period', 'Période', e => e.mission.periodMin, 'min', 1, null, 'GLPhysics.period'),
    revs: K('revs', 'Tours par jour', e => e.mission.revsPerDay, '', 2, null, 'GLPhysics.revsPerDay'),
    shadow: K('shadow', 'Ombre par orbite (β = 0)', e => e.mission.shadowMin, 'min', 1, 'low', 'GLPhysics.eclipseFraction'),
    energy: K('energy', 'Énergie produite / consommée', e => e.mission.energy.producedWh / e.mission.energy.consumedWh, '×', 2, 'high', 'GLMission.evaluate'),
    produced: K('produced', 'Énergie produite par orbite', e => e.mission.energy.producedWh, 'Wh', 2, 'high', 'GLPhysics.energyBalance'),
    consumed: K('consumed', 'Énergie consommée par orbite', e => e.mission.energy.consumedWh, 'Wh', 2, 'low', 'GLPhysics.energyBalance'),
    peak: K('peak', 'Puissance des panneaux au soleil', e => e.mission.peakW, 'W', 2, 'high', 'GLMission.panelPeakW'),
    contact: K('contact', 'Contact radio par jour', e => e.mission.link.minutesPerDay, 'min', 1, 'high', 'GLMission.simulatePasses'),
    passes: K('passes', 'Passages utiles par jour', e => e.mission.link.passesPerDay, '', 1, 'high', 'GLMission.simulatePasses'),
    minel: K('minel', 'Élévation minimale de la liaison', e => { const l = e.mission.perStation.map(s => s.minLink).filter(x => x != null); return l.length ? Math.min(...l) : null; }, '°', 1, 'low', 'GLMission.linkMinElevation'),
    down: K('down', 'Données descendues par jour', e => e.mission.downBytes / 1e6, 'Mo', 2, 'high', 'GLMission.evaluate'),
    need: K('need', 'Données produites par jour', e => e.mission.needBytes / 1e6, 'Mo', 2, null, 'GLMission.payloadBytesPerDay'),
    dratio: K('dratio', 'Données descendues / produites', e => (e.mission.needBytes > 0 ? e.mission.downBytes / e.mission.needBytes : null), '×', 2, 'high', 'GLMission.evaluate'),
    gsd: K('gsd', 'Pixel au sol', e => (e.mission.cam ? e.mission.cam.gsdM : null), 'm', 1, 'low', 'GLMission.cameraInfo'),
    swath: K('swath', 'Fauchée', e => (e.mission.cam ? e.mission.cam.swathKm : null), 'km', 1, 'high', 'GLMission.cameraInfo'),
    gap: K('gap', 'Attente maximale entre deux contacts', e => (e.gaps ? e.gaps.maxGapH : null), 'h', 1, 'low', 'GLMission.constellationGaps'),
    meangap: K('meangap', 'Attente moyenne entre deux contacts', e => (e.gaps ? e.gaps.meanGapH : null), 'h', 1, 'low', 'GLMission.constellationGaps'),
    life: K('life', 'Durée de vie (ancrée sur la chute de 1A)', e => (e.mission.life && e.mission.life.kind !== 'above' ? e.mission.life.days : null), 'j', 0, 'high', 'GLMission.lifetimeAnchor'),
  };
  const BY_MODULE = {
    need: ['energy', 'dratio', 'contact', 'gap'], req: ['gap', 'energy', 'dratio', 'gsd'],
    payload: ['gsd', 'swath', 'need', 'dratio'], orbit: ['period', 'revs', 'shadow', 'gap', 'meangap', 'life'],
    power: ['energy', 'produced', 'consumed', 'peak', 'shadow'], obc: ['need', 'down', 'dratio'],
    radio: ['minel', 'contact', 'down', 'dratio'], ground: ['contact', 'passes', 'minel', 'gap', 'meangap'],
    life: ['life', 'period'], thermal: ['shadow', 'energy'], adcs: ['gsd', 'swath'], cost: ['energy'], risks: ['energy', 'dratio'], impact: ['gap', 'dratio', 'contact'],
  };
  const NOT_YET = {
    thermal: 'Pas encore calculée dans l’Atelier (V2) : rien n’est affiché sans calcul.',
    adcs: 'Pas encore calculée (V2). L’énergie suppose un satellite qui tourne sur lui-même.',
    cost: 'Aucun prix inventé : une ligne sans source reste « à chiffrer » (V2).',
    risks: 'Registre des risques en V2. Les pannes se jouent déjà dans « Faire voler ».',
    impact: 'Impact attendu, non mesuré : il faudrait une étude de terrain.',
  };
  let last = '', wired = false;

  const S = () => root.GLStudioModel;
  const G = () => root.GLStudio;
  function fr(x, dp) { return G().fr(x, dp); }
  function mark(text, o) { return root.GLMarks ? root.GLMarks.html(text, o) : esc(text); }
  function kpiText(k, v) { if (v == null || !isFinite(v)) return '—'; return (k.unit === '×' ? '× ' : '') + fr(v, k.dp) + (k.unit && k.unit !== '×' ? ' ' + k.unit : ''); }

  /* ------------------------------------------------------------ fields */
  function visible(def, v) {
    if (!def.when) return true;
    const cam = v.payload.type === 'camera';
    if (def.when === 'camera') return cam;
    if (def.when === '!camera') return !cam;
    if (def.when === '!sso') return v.orbit.sso === false;
    return true;
  }
  function field(key, def, value) {
    const id = 'st-f-' + key.replace(/\W/g, '-');
    const lbl = `<span class="st-f-l">${esc(def.label)}</span>`;
    if (def.type === 'number') {
      return `<div class="st-field" data-param="${key}"><label for="${id}">${lbl}</label><div class="st-f-num">
        <input class="range st-range" type="range" min="${def.min}" max="${def.sliderMax || def.max}" step="${def.step}" value="${value}" data-key="${key}" aria-label="${esc(def.label)}" tabindex="-1">
        <input class="gl-input st-num" id="${id}" type="number" inputmode="decimal" min="${def.min}" max="${def.max}" step="${def.step}" value="${value}" data-key="${key}">
        ${def.unit ? `<span class="st-unit">${esc(def.unit)}</span>` : ''}</div></div>`;
    }
    if (def.type === 'bool') {
      return `<div class="st-field st-field-row" data-param="${key}"><label class="st-switch" for="${id}">${lbl}<input type="checkbox" id="${id}" role="switch" data-key="${key}"${value ? ' checked' : ''}></label></div>`;
    }
    if (def.type === 'enum') {
      const opts = def.values.map(x => `<option value="${esc(x)}"${String(x) === String(value) ? ' selected' : ''}>${esc(def.labels && def.labels[x] ? def.labels[x] : G().fr(x) + (def.unit ? ' ' + def.unit : ''))}</option>`).join('');
      return `<div class="st-field" data-param="${key}"><label for="${id}">${lbl}</label><select class="gl-select" id="${id}" data-key="${key}">${opts}</select></div>`;
    }
    if (def.type === 'list') {
      const P = (root.GLMission && root.GLMission.PLACES) || {};
      return `<fieldset class="st-field st-chips" data-param="${key}"><legend>${lbl}</legend>${def.values.map(s => `<label class="st-chip"><input type="checkbox" data-key="${key}" value="${s}"${(value || []).includes(s) ? ' checked' : ''}><span>${esc(P[s] ? P[s].name : s)}</span></label>`).join('')}</fieldset>`;
    }
    return '';
  }
  function readField(input) {
    const key = input.dataset.key, def = S().PARAMS[key];
    if (def.type === 'number') { const x = Number(String(input.value).replace(',', '.')); return isFinite(x) ? Math.min(def.max, Math.max(def.min, x)) : null; }
    if (def.type === 'bool') return input.checked;
    if (def.type === 'enum') { const v = def.values.find(x => String(x) === input.value); return v === undefined ? null : v; }
    if (def.type === 'list') return Array.from(input.closest('fieldset').querySelectorAll('input:checked')).map(i => i.value);
    return null;
  }

  /* ------------------------------------------------------------ sections
   * At the top only what matters: the verdict and three numbers (tiles, with the gap since the last setting). Everything
   * else sits in folding sections (.gl-fold, closed by default and remembered by GLShell); the one tied to what was just
   * set opens by itself (without being remembered). */
  const SHORT = { period: 'Période', revs: 'Tours par jour', shadow: 'Ombre par tour', energy: 'Énergie', produced: 'Produite', consumed: 'Consommée', peak: 'Panneaux', contact: 'Contact par jour', passes: 'Passages par jour', minel: 'Liaison dès', down: 'Descendues', need: 'Produites', dratio: 'Données', gsd: 'Pixel au sol', swath: 'Fauchée', gap: 'Attente max.', meangap: 'Attente moy.', life: 'Durée de vie' };
  function kpiValue(k, e) {
    const d = e.design;
    return mark(kpiText(k, k.get(e)), { mark: 'C', fn: k.fn, args: k.id === 'shadow' ? [d.orbit.hKm, 0] : (k.id === 'period' || k.id === 'revs') ? [d.orbit.hKm] : undefined, test: TEST, domain: DOMAIN });
  }
  function kpiDelta(k, st) {
    const e = st.evaluation, p = st.prevEvaluation, lc = st.lastChange;
    const v = k.get(e), b = p && lc ? k.get(p) : null;
    if (b == null || !isFinite(b) || !isFinite(v) || Math.abs(v - b) <= Math.pow(10, -k.dp) / 2) return '';
    const up = v > b, good = k.better ? (k.better === 'high') === up : null;
    return `<span class="st-delta" data-good="${good == null ? '' : good}" data-tip="Avant : ${esc(kpiText(k, b))}"><b>${up ? '+' : '−'}${fr(Math.abs(v - b), k.dp)}${k.unit && k.unit !== '×' ? ' ' + esc(k.unit) : ''}</b>${good == null ? '' : good ? ' <span class="st-sr">mieux</span>' : ' <span class="st-sr">moins bien</span>'}</span>`;
  }
  /** The KPIs of a module that exist for this design: the first three become the tiles, the others go to « Ce que ça change ». */
  function kpisOf(st, mod) {
    const e = st.evaluation; if (!e) return [];
    let ids = (BY_MODULE[mod] || ['energy', 'dratio', 'gap', 'contact', 'gsd', 'life']).slice();
    if (!mod && e.gaps == null) ids = ['energy', 'dratio', 'contact', 'gsd', 'life'];
    return ids.map(id => KPI[id]).filter(k => k.get(e) != null && isFinite(k.get(e)));
  }
  function tiles(st, list) {
    if (!list.length) return '';
    return `<ul class="st-tiles" aria-label="Les chiffres qui comptent">${list.map(k => `<li class="st-tile" data-tip="${esc(k.label)}"><span class="st-tile-l">${esc(SHORT[k.id] || k.label)}</span><span class="st-tile-v">${kpiValue(k, st.evaluation)}</span>${kpiDelta(k, st)}</li>`).join('')}</ul>`;
  }
  function changesBody(st, list) {
    const lc = st.lastChange;
    const head = lc ? `<p class="st-k-cause">Après : ${esc(lc.label)}</p>` : '<p class="st-k-cause">Règle un paramètre : l’écart s’affiche ici.</p>';
    return head + `<ul class="st-kpis">${list.map(k => `<li><span class="st-k-l">${esc(k.label)}</span><span class="st-k-v">${kpiValue(k, st.evaluation)}</span>${kpiDelta(k, st)}</li>`).join('')}</ul>`;
  }
  function provenanceBody(st, keys) {
    const doc = st.doc, v = doc.variants[st.variant], M = S();
    const NAMES = { S: 'sourcé', C: 'calculé', H: 'hypothèse' };
    const rows = keys.map(k => {
      const def = M.PARAMS[k], p = M.provenanceOf(doc, 'variants.' + st.variant + '.' + k);
      const val = G().fmtParam(k, M.readParam(v, k));
      return `<li><span class="st-k-l">${esc(def.label)}</span><span class="st-k-v">${mark(val, { mark: p.kind, src: p.src, note: p.note || (p.kind === 'H' ? 'Hypothèse' : '') })}</span><span class="st-sr">, ${NAMES[p.kind]}</span></li>`;
    }).join('');
    return `<p class="st-k-cause"><b>S</b> sourcé · <b>C</b> calculé · <b>H</b> hypothèse (clique sur la lettre).</p><ul class="st-kpis">${rows}</ul>`;
  }
  function decisionsOf(st, moduleId) {
    const M = S();
    return (st.doc.decisions || []).filter(d => !moduleId || moduleId === 'need' || (M.PARAMS[d.field] && M.PARAMS[d.field].module === moduleId));
  }
  function decisionsBody(list) {
    const M = S(), href = root.GLShell ? root.GLShell.url : (x => x);
    return `<ul class="st-dec-list">${list.slice(-6).reverse().map(d => {
      const def = M.PARAMS[d.field];
      const what = (def ? def.label : d.field) + ' : ' + G().fmtParam(d.field, d.value);
      const where = d.lesson ? `Décidé dans la leçon ${esc(d.lesson)}` : d.from ? `Reçu de <a class="link" href="${esc(href(d.from))}">${esc(d.from)}</a>` : 'Reçu par l’adresse';
      return `<li><b>${esc(what)}</b><span>${where}${d.why ? ', parce que ' + esc(d.why.replace(/^parce que /i, '')) : '.'}</span><span class="st-dec-date">variante ${esc(d.variant || 'A')} · ${esc(String(d.date || '').slice(0, 10).split('-').reverse().join('/'))}</span></li>`;
    }).join('')}</ul>`;
  }
  const KIND_STATUS = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' };
  function overviewTop(st) {
    const doc = st.doc, e = st.evaluation;
    let h = `<div class="st-ov-head"><h2 class="st-ov-name">${esc(doc.name)}</h2><span class="status" data-status="${KIND_STATUS[doc.kind]}">${esc(doc.label)}</span></div>`;
    if (e) h += `<p class="st-ov-verdict" data-verdict="${e.verdict}"><span aria-hidden="true">${ICON[e.verdict]}</span> ${esc(e.verdictLabel)} <span class="st-muted">· variante ${st.variant}</span></p>`;
    return h;
  }
  function situationBody(st) {
    const doc = st.doc, n = doc.need || {};
    const base = (n.baseline || []).map(b => `<li><span class="st-k-l">${esc(b.metric)}</span><span class="st-k-v">${b.src ? mark(G().fr(b.value) + (b.unit ? ' ' + b.unit : ''), { mark: 'S', src: b.src }) : esc(G().fr(b.value) + ' ' + (b.unit || ''))}</span></li>`).join('');
    let h = '';
    if (n.text) h += `<p class="st-ov-need">${esc(n.text)}</p>`;
    if (n.who) h += `<p class="st-k-cause">Pour : ${esc(n.who)}</p>`;
    if (doc.replay) h += '<p class="st-note">Rejeu des vrais éléments orbitaux de GaindéSat-1A. Une tension n’est pas un état de charge.</p>';
    if (base) h += `<ul class="st-kpis">${base}</ul>`;
    return h;
  }
  function requirementsBody(st) {
    const e = st.evaluation, req = e && e.requirements;
    if (!req) return '<p class="st-muted">Pas encore d’exigence chiffrée. Les contrôles de l’Atelier s’appliquent quand même.</p>';
    return `<ul class="st-req-list">${req.rows.map(r => `<li data-status="${r.status}"><span class="st-badge" data-status="${r.status}" aria-hidden="true">${ICON[r.status]}</span><span><b>${esc(r.id)}</b> ${esc(r.text)}<span class="st-req-t">${esc(r.op || '')} ${r.target != null ? esc(G().fr(r.target)) : ''} ${esc(r.unit || '')} · ${WORD[r.status]}${r.value != null && isFinite(r.value) ? ' (' + esc(G().fr(r.value, 1)) + ')' : ''}</span></span></li>`).join('')}</ul>`;
  }
  function reqMeta(st) {
    const req = st.evaluation && st.evaluation.requirements; if (!req) return '';
    const n = req.rows.length, ok = req.rows.filter(r => r.status === 'ok').length;
    return `${ok}/${n}`;
  }
  const fold = (id, title, inner, open) => `<details class="gl-fold st-fold" data-fold="atelier.insp.${id}" data-insp-fold="${id}"${open ? ' data-default="open"' : ''}><summary>${title}<span class="gl-fold-meta" data-fold-meta="${id}"></span></summary><div class="gl-fold-body" data-fold-body="${id}">${inner || ''}</div></details>`;

  /* ------------------------------------------------------------ render */
  let lastAt = 0, lastDec = -1;
  function render(el, st) {
    if (!el) return;
    const doc = st.doc;
    if (!doc) { last = ''; el.innerHTML = '<div class="gl-sheet-grip" data-sheet-grip aria-hidden="true"></div><section class="gl-insp-section"><h2>Inspecteur</h2><p class="st-muted">Choisis un point de départ : les réglages, ce qu’ils changent et d’où vient chaque chiffre s’afficheront ici.</p></section>'; return; }
    const M = S(), v = doc.variants[st.variant], mod = st.selection.module;
    const m = mod ? M.MODULES.find(x => x.id === mod) : null;
    const keys = m ? m.params.filter(k => visible(M.PARAMS[k], v)) : [];
    const shape = JSON.stringify([doc.id, st.variant, mod, keys, doc.name]);
    const badge = m && st.evaluation ? st.evaluation.modules[m.id] : null;
    const fresh = shape !== last;
    if (fresh) {
      last = shape;
      let h = '<div class="gl-sheet-grip" data-sheet-grip aria-hidden="true"></div>';
      if (m) {
        h += `<header class="st-insp-head"><button class="gl-icon-btn" type="button" data-insp-back aria-label="Retour à la mission" data-tip="Retour à la mission"><svg width="16" height="16" aria-hidden="true"><use href="#i-back"/></svg></button><h2 class="st-insp-t">${esc(m.label)}</h2><span class="st-badge" data-status="${badge}" data-insp-badge aria-hidden="true">${ICON[badge]}</span><span class="st-insp-w" data-insp-badge-sr>${WORD[badge]}</span></header>`;
        h += '<section class="gl-insp-section st-top" data-insp-top></section>';
        if (keys.length) h += `<section class="gl-insp-section st-params" aria-label="Réglages"><form class="st-form" onsubmit="return false">${keys.map(k => field(k, M.PARAMS[k], M.readParam(v, k))).join('')}</form></section>`;
        if (m.id === 'req') h += '<section class="gl-insp-section" aria-label="Exigences" data-insp-req></section>';
        if (NOT_YET[m.id]) h += `<section class="gl-insp-section"><p class="st-note">${esc(NOT_YET[m.id])}</p></section>`;
      } else {
        h += '<section class="gl-insp-section st-top st-ov" data-insp-top></section>';
      }
      h += '<div class="st-folds">';
      if (!m) h += fold('situation', 'La situation de départ') + fold('req', 'Exigences');
      h += fold('changes', 'Ce que ça change') + fold('prov', 'D’où vient ce chiffre ?') + fold('dec', 'Décisions reçues des cours');
      h += '</div>';
      if (!m) h += '<p class="st-indep">Outil éducatif indépendant, sans lien officiel avec l’ASES ni SENSAT.</p>';
      el.innerHTML = h;
      if (root.GLShell && root.GLShell.applyFolds) root.GLShell.applyFolds(el);
    } else {
      // values in place, never under the user's fingers
      el.querySelectorAll('[data-key]').forEach(inp => {
        if (inp === document.activeElement) return;
        const val = M.readParam(v, inp.dataset.key), def = M.PARAMS[inp.dataset.key];
        if (def.type === 'number') { if (Number(inp.value) !== val) inp.value = val; }
        else if (def.type === 'bool') inp.checked = !!val;
        else if (def.type === 'enum') inp.value = String(val);
        else if (def.type === 'list') inp.checked = (val || []).includes(inp.value);
      });
      const b = el.querySelector('[data-insp-badge]'); if (b) { b.dataset.status = badge; b.textContent = ICON[badge]; el.querySelector('[data-insp-badge-sr]').textContent = WORD[badge]; }
    }
    const q = s => el.querySelector(s);
    const setFold = (id, html, meta) => {
      const d = q(`[data-insp-fold="${id}"]`); if (!d) return;
      d.hidden = !html;
      const body = q(`[data-fold-body="${id}"]`); if (body && html) body.innerHTML = html;
      const mt = q(`[data-fold-meta="${id}"]`); if (mt) mt.textContent = meta || '';
    };
    const list = kpisOf(st, mod), top = list.slice(0, 3), rest = list.slice(3);
    const topEl = q('[data-insp-top]');
    if (topEl) topEl.innerHTML = (m ? '' : overviewTop(st)) + tiles(st, top);
    if (m && m.id === 'req') { const r = q('[data-insp-req]'); if (r) r.innerHTML = requirementsBody(st); }
    if (!m) { setFold('situation', situationBody(st)); setFold('req', requirementsBody(st), reqMeta(st)); }
    setFold('changes', rest.length ? changesBody(st, rest) : '');
    const pk = m ? keys : ['orbit.hKm', 'platform.size', 'comm.down.eirpW', 'ground.ant'].filter(k => visible(M.PARAMS[k], v));
    setFold('prov', pk.length ? provenanceBody(st, pk) : '');
    const decs = decisionsOf(st, mod);
    setFold('dec', decs.length ? decisionsBody(decs) : '', decs.length ? String(decs.length) : '');
    // the section tied to what was just set opens by itself (not remembered)
    const lc = st.lastChange, nDec = (doc.decisions || []).length;
    let want = null;
    if (!fresh && lc && lc.at !== lastAt) want = nDec > lastDec && lastDec >= 0 ? 'dec' : /^req/.test(lc.key || '') ? 'req' : 'changes';
    lastAt = lc ? lc.at : 0; lastDec = nDec;
    if (want) {
      const d = q(`[data-insp-fold="${want}"]`);
      if (d && !d.hidden && !d.open) { d.dataset.foldSilent = '1'; d.open = true; }
    }
    if (!wired) wire(el);
  }
  function wire(el) {
    wired = true;
    const commit = (inp, live) => {
      const key = inp.dataset.key, val = readField(inp); if (val == null) return;
      if (inp.type === 'range') { const n = inp.parentElement.querySelector('.st-num'); if (n) n.value = val; }
      if (inp.classList.contains('st-num') && live) { const r = inp.parentElement.querySelector('.st-range'); if (r) r.value = val; }
      G().set(key, val);
    };
    el.addEventListener('input', e => { const t = e.target; if (t.matches('.st-range')) commit(t, true); });
    el.addEventListener('change', e => { const t = e.target; if (t.matches('[data-key]')) commit(t, true); });
    el.addEventListener('click', e => { if (e.target.closest('[data-insp-back]')) G().select(null); });
  }
  root.GLStudioInspector = { render, KPI, reset() { last = ''; } };
})(window);
