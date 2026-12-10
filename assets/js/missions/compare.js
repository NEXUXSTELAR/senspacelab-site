/* SenSpaceLab v7 — GLMissionCompare: several missions side by side (lot E, agent E2). Plan §5.1 (Tableau, Comparer).
 * Contract (docs/v7/contrats-vague2.md): GLMissionCompare.mount(el, [missionId, ...], { onClose, onChange?(ids) }) -> { destroy() }
 * Same rule as the sheet: every number is computed by its engine when the table opens (C), or sourced (S), or a
 * hypothesis of an imagined project (H). For a real or announced mission an unpublished value reads « non publié »,
 * never a number. Engines and data as for sheet.js; needs dossier.js and steps.js.
 */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const url = p => (root.GLShell && root.GLShell.url ? root.GLShell.url(p) : p);
  const D = () => root.GLMissionDossier, S = () => root.GLMissionSteps;
  const STATUS = { ended: 'Mission terminée', real: 'Réel', announced: 'Annoncé', imagined: 'Projet imaginé' };
  const MAX = 4;
  const all = () => (root.GL_MISSIONS && root.GL_MISSIONS.missions) || [];
  const find = id => all().find(m => m.id === id) || null;
  const NP = { text: 'non publié', np: true };
  const NA = t => ({ text: t || 'sans objet', na: true });
  const H = 'hypothèse de conception de ce projet imaginé';

  /* one cell: { text, mark?, fn?, args?, test?, domain?, src?, note?, num? } */
  function calcCell(m, calc, unit, digits, extra) {
    const v = D().run(calc, m);
    if (typeof v !== 'number' || !isFinite(v)) return NA('calcul indisponible');
    return Object.assign({ text: D().withUnit(D().num(v, digits), unit), num: v, mark: 'C', fn: calc.fn, args: calc.args,
      test: 'tests/unit/' + (calc.fn.indexOf('GLPhysics') === 0 ? 'physics' : 'mission') + '.test.js', domain: 'orbite circulaire, Terre sphérique, J2 seul' }, extra || {});
  }
  function rowCell(m, key) {
    const r = D().index(rowsOf(m))[key];
    if (!r) return null;
    if (r.mark === 'NP') return NP;
    return { text: r.display, num: typeof r.value === 'number' ? r.value : null, mark: r.mark === 'R' ? 'S' : r.mark, fn: r.fn, args: r.args, test: r.test, domain: r.domain, src: r.src, note: r.note };
  }
  const cacheRows = new Map();
  function rowsOf(m) { if (!cacheRows.has(m.id)) cacheRows.set(m.id, D().rows(m)); return cacheRows.get(m.id); }
  const ev = m => (m.design ? D().run({ fn: 'GLMission.evaluate', args: ['@design', '$GL_TLES'] }, m) : null);
  function retained(m) { const c = D().constellations(m).filter(x => x.computable); return c.find(x => x.retained) || c[c.length - 1] || null; }

  const ROWS = [
    { id: 'status', label: 'Statut', cell: m => ({ html: `<span class="status" data-status="${esc(m.status)}">${esc(m.label || STATUS[m.status])}</span>` }) },
    { id: 'kind', label: 'Sorte', cell: m => (m.kind ? { text: m.kind + (m.kindNote ? ' (' + m.kindNote + ')' : '') } : NA('mission de l’agence')) },
    { id: 'lead', label: 'En une phrase', cell: m => ({ text: m.lead || m.summary || m.subtitle || '', prose: true }) },
    { id: 'size', label: 'Format', cell: m => {
      if (m.status === 'imagined' && m.design) return { text: m.design.size, mark: 'H', note: H };
      const r = m.id === 'gaindesat-1a' ? { text: '1U', mark: 'S', src: 'gunter' } : null; return r || (m.infrastructure ? NA('infrastructure au sol') : NP); } },
    { id: 'alt', label: 'Altitude', better: null, cell: m => {
      if (m.status === 'imagined' && m.design) return { text: D().withUnit(D().num(m.design.orbit.hKm), 'km'), num: m.design.orbit.hKm, mark: 'H', note: H };
      return rowCell(m, 'alt-tle') || (m.infrastructure ? NA('infrastructure au sol') : NP); } },
    { id: 'inc', label: 'Inclinaison', cell: m => {
      if (m.status === 'imagined' && m.design) return m.design.orbit.sso !== false ? calcCell(m, { fn: 'GLMission.ssoInclination', args: [m.design.orbit.hKm] }, '°', 2, { note: 'héliosynchrone' }) : { text: D().withUnit(D().num(m.design.orbit.incDeg), '°'), mark: 'H', note: H };
      return rowCell(m, 'i-tle') || (m.infrastructure ? NA('infrastructure au sol') : NP); } },
    { id: 'period', label: 'Période', cell: m => {
      if (m.status === 'imagined' && m.design) return calcCell(m, { fn: 'GLPhysics.period', args: [m.design.orbit.hKm], post: [['div', 60]] }, 'min', 1);
      return rowCell(m, 'periode') || (m.infrastructure ? NA('infrastructure au sol') : NP); } },
    { id: 'cons', label: 'Constellation retenue', cell: m => {
      const c = retained(m); if (c) return { text: c.label, mark: 'H', note: H };
      return m.id === 'gaindesat-1a' ? { text: '1 satellite', mark: 'S', src: 'celestrak-gainde' } : m.infrastructure ? NA('infrastructure au sol') : NP; } },
    { id: 'maxgap', label: 'Attente maximale entre deux contacts', cell: m => {
      const c = retained(m);
      if (c) return { text: D().withUnit(D().num(c.maxGapH, 1), 'h'), num: c.maxGapH, mark: 'C', fn: 'GLMission.constellationGaps', args: c.args, test: 'tests/unit/mission.test.js', domain: 'J2 seul, élévation minimale ' + c.minEl + '°', note: 'cible : ' + c.targets.join(', ') };
      const r = rowCell(m, 'attente'); if (r) return Object.assign({}, r, { note: 'au-dessus de Dakar, élévation minimale 10°' });
      return m.status === 'imagined' ? NA('pas de constellation chiffrée') : m.infrastructure ? NA('infrastructure au sol') : NP; } },
    { id: 'meangap', label: 'Attente moyenne entre deux contacts', cell: m => {
      const c = retained(m);
      if (c) return { text: D().withUnit(D().num(c.meanGapH, 1), 'h'), num: c.meanGapH, mark: 'C', fn: 'GLMission.constellationGaps', args: c.args, test: 'tests/unit/mission.test.js', domain: 'J2 seul, élévation minimale ' + c.minEl + '°', note: 'cible : ' + c.targets.join(', ') };
      // same engine and same simulated days as the maximum above (row « attente-moy » of the sheet)
      const r = rowCell(m, 'attente-moy'); if (r) return Object.assign({}, r, { note: 'au-dessus de Dakar, élévation minimale 10°' });
      return m.status === 'imagined' ? NA('pas de constellation chiffrée') : m.infrastructure ? NA('infrastructure au sol') : NP; } },
    { id: 'passes', label: 'Contacts par jour avec les stations de réception (1 satellite)', cell: m => {
      const e = ev(m); if (e && e.link) return calcCell(m, { fn: 'GLMission.evaluate', args: ['@design', '$GL_TLES'], pick: 'link.passesPerDay' }, 'par jour', 2, { note: 'stations : ' + m.design.ground.stations.join(', ') + ' ; élévation minimale 10°' });
      return rowCell(m, 'passages') || (m.infrastructure ? NA('infrastructure au sol') : NP); } },
    { id: 'energy', label: 'Énergie : production / consommation par orbite', better: 'high', cell: m => {
      const e = ev(m); if (e) return calcCell(m, { fn: 'GLMission.evaluate', args: ['@design', '$GL_TLES'], pick: 'checks[id=energie].text.ratio' }, '', 2, { note: 'β = 0, cas le plus défavorable' });
      return m.infrastructure ? NA('infrastructure au sol') : NP; } },
    { id: 'data', label: 'Données : descendues / produites par jour', better: 'high', cell: m => {
      const e = ev(m); if (e) return calcCell(m, { fn: 'GLMission.evaluate', args: ['@design', '$GL_TLES'], pick: 'checks[id=donnees].text.ratio' }, '×', 1);
      return m.infrastructure ? NA('infrastructure au sol') : NP; } },
    { id: 'reqs', label: 'Exigences vérifiées par les moteurs', cell: m => {
      const ch = D().requirementChecks(m); if (!ch.length) return m.status === 'imagined' ? NA('aucune exigence chiffrée') : { text: 'non publiées', np: true };
      const n = k => ch.filter(c => c.status === k).length;
      return { html: ['ok', 'warn', 'ko', 'na'].filter(k => n(k)).map(k => `<span class="ms-verdict" data-verdict="${k}">${n(k)} ${{ ok: n(k) > 1 ? 'tiennent' : 'tient', warn: 'limite', ko: 'échec', na: 'non vérifiable' + (n(k) > 1 ? 's' : '') }[k]}</span>`).join(' ') };
    } },
    { id: 'rank', label: 'Classement SenSpaceLab (impact × faisabilité, sur 5)', cell: m => (m.rank && m.rank.impact ? { text: m.rank.impact + ' × ' + m.rank.feasibility, mark: 'H', note: 'appréciation éditoriale de SenSpaceLab (R4b), pas une mesure' } : NA('non classée')) },
    { id: 'cost', label: 'Coût de référence', cell: m => { const c = (m.cost || [])[0]; return c && c.value != null ? { text: D().money(c.value, c.currency), mark: c.src ? 'S' : 'H', src: c.src, note: c.item } : NP; } },
    { id: 'unknowns', label: 'Ce qu’on ne sait pas', cell: m => ({ text: (m.unknowns || []).length + ' point' + ((m.unknowns || []).length > 1 ? 's' : '') + ' ouvert' + ((m.unknowns || []).length > 1 ? 's' : '') }) },
  ];

  function cellHtml(c) {
    if (!c) return '<span class="ms-np">non publié</span>';
    if (c.html) return c.html;
    if (c.np) return `<span class="ms-np">${esc(c.text)}</span>`;
    if (c.na) return `<span class="ms-na">${esc(c.text)}</span>`;
    if (c.mark) return S().mark({ display: c.text, mark: c.mark, fn: c.fn, args: c.args, test: c.test, domain: c.domain || '', src: c.src, note: c.note, minEl: null }) + (c.note && c.mark !== 'H' ? `<span class="ms-note">${esc(c.note)}</span>` : '');
    return esc(c.text);
  }

  function mount(host, ids, options) {
    const o = options || {};
    let list = (ids || []).filter((id, i, a) => find(id) && a.indexOf(id) === i).slice(0, MAX);
    const el = document.createElement('section');
    el.className = 'ms-compare';
    el.setAttribute('aria-label', 'Comparaison de missions');
    host.appendChild(el);
    let grid = [];
    function compute() {
      const ms = list.map(find);
      grid = ROWS.map(r => ({ r, cells: ms.map(m => { try { return r.cell(m); } catch (e) { return NA('calcul indisponible'); } }) }));
      for (const g of grid) if (g.r.better) {
        const nums = g.cells.map(c => (c && c.mark === 'C' && typeof c.num === 'number' ? c.num : null)).filter(x => x != null);
        if (nums.length > 1) { const best = g.r.better === 'low' ? Math.min(...nums) : Math.max(...nums); g.cells.forEach(c => { if (c && c.mark === 'C' && c.num === best) c.best = true; }); }
      }
    }
    function render() {
      compute();
      const ms = list.map(find), others = all().filter(m => !list.includes(m.id));
      el.innerHTML = `<div class="ms-cmp-head"><h2 class="ms-cmp-title">Comparer ${list.length} mission${list.length > 1 ? 's' : ''}</h2><span class="ms-spacer"></span>
        ${list.length < MAX && others.length ? `<label class="ms-cmp-add"><span class="ms-vh">Ajouter une mission</span><select class="gl-select" data-cmp-add><option value="">Ajouter une mission…</option>${others.map(m => `<option value="${esc(m.id)}">${esc(m.title)} · ${esc(m.label || STATUS[m.status])}</option>`).join('')}</select></label>` : ''}
        <button type="button" class="btn btn-sm btn-line" data-cmp-csv${list.length ? '' : ' disabled'}>Télécharger le CSV</button>
        ${o.onClose ? '<button type="button" class="gl-icon-btn" data-cmp-close aria-label="Fermer la comparaison" data-tip="Fermer"><svg width="18" height="18" aria-hidden="true"><use href="#i-close"/></svg></button>' : ''}</div>
        ${!list.length ? `<div class="gl-empty"><p>Choisis au moins une mission à comparer.</p></div>` : `<div class="ms-table-wrap ms-cmp-wrap" tabindex="0" aria-label="Tableau de comparaison, défilable"><table class="ms-cmp" style="--n:${list.length}">
          <thead><tr><th scope="col" class="ms-cmp-corner">Grandeur</th>${ms.map(m => `<th scope="col"><a href="${esc(url('missions.html?m=' + encodeURIComponent(m.id)))}">${esc(m.title)}</a><button type="button" class="gl-icon-btn ms-cmp-x" data-cmp-remove="${esc(m.id)}" aria-label="Retirer ${esc(m.title)} de la comparaison"><svg width="14" height="14" aria-hidden="true"><use href="#i-close"/></svg></button></th>`).join('')}</tr></thead>
          <tbody>${grid.map(g => `<tr data-row="${g.r.id}"><th scope="row">${esc(g.r.label)}</th>${g.cells.map(c => `<td class="${c && typeof c.num === 'number' ? 'ms-num' : 'ms-prose'}"${c && c.best ? ' data-best="true"' : ''}>${cellHtml(c)}${c && c.best ? '<span class="ms-best">meilleure valeur</span>' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <p class="ms-method">Les grandeurs sont recalculées à l’ouverture par les moteurs testés (marque C). Les attentes des projets imaginés portent sur leur cible la plus défavorisée ; celle de GaindéSat-1A, sur Dakar. « Meilleure valeur » ne compare que des valeurs calculées.</p>`}`;
    }
    function csv() {
      const q = s => { s = String(s == null ? '' : s); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const head = ['grandeur'].concat(list.map(id => find(id).title)).map(q).join(';');
      const lines = grid.map(g => [g.r.label].concat(g.cells.map(c => (c.html ? c.html.replace(/<[^>]+>/g, '').trim() : (c.text || '') + (c.mark ? ' [' + c.mark + ']' : '')))).map(q).join(';'));
      return [head].concat(lines).join('\r\n') + '\r\n';
    }
    function change() { if (o.onChange) o.onChange(list.slice()); render(); }
    const onClick = e => {
      const rm = e.target.closest('[data-cmp-remove]');
      if (rm) { list = list.filter(x => x !== rm.dataset.cmpRemove); change(); return; }
      if (e.target.closest('[data-cmp-close]') && o.onClose) { o.onClose(); return; }
      if (e.target.closest('[data-cmp-csv]')) {
        const text = '﻿' + csv(), name = 'senspacelab-comparaison-' + list.join('-') + '.csv';
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        if (root.GLToast) root.GLToast.show({ title: 'Comparaison téléchargée (' + name + ')', state: 'success' });
      }
    };
    const onChange = e => { const s = e.target.closest('[data-cmp-add]'); if (s && s.value) { list.push(s.value); change(); } };
    el.addEventListener('click', onClick); el.addEventListener('change', onChange);
    render();
    return { el, ids: () => list.slice(), csv, destroy() { el.removeEventListener('click', onClick); el.removeEventListener('change', onChange); el.remove(); } };
  }

  root.GLMissionCompare = { mount, ROWS, MAX };
})(typeof self !== 'undefined' ? self : this);
