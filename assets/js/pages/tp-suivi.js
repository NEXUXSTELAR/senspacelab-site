/* SenSpaceLab — tp-suivi.html: the teacher's class grid for the TP guidés (students × chosen TP levels: status and note).
 * Pure logic in core/tp.js (suivi*); stored in localStorage senspacelab.tp.suivi.v1; printable (A4 landscape) and
 * exportable as CSV (semicolon, UTF-8 with BOM, opens in a French spreadsheet). Nothing leaves the device.
 */
(function () {
  'use strict';
  const T = window.GLTP, D = window.GL_TPS;
  const wrap = document.querySelector('[data-tps-wrap]');
  if (!T || !D || !wrap) return;
  const $ = s => document.querySelector(s);
  const esc = T.esc;
  let g; try { g = T.suiviParse(localStorage.getItem(T.SUIVI_KEY)); } catch (e) { g = T.suiviNew(); }
  const save = () => { try { localStorage.setItem(T.SUIVI_KEY, JSON.stringify(g)); } catch (e) { /* private mode */ } };
  const LV = {}; T.LEVELS.forEach(l => { LV[l.id] = l; });
  const title = tk => { const [id, niv] = tk.split(':'); const tp = D.byId[id]; return tp ? `${D.fr(tp.titre)} (${LV[niv] ? LV[niv].label : niv})` : tk; };

  /* ---- setup */
  const classe = $('[data-tps-classe]'), date = $('[data-tps-date]');
  classe.value = g.classe || ''; date.value = g.date || '';
  const paintHead = () => { $('[data-tps-print-classe]').textContent = g.classe || '……………'; $('[data-tps-print-date]').textContent = g.date || '……………'; };
  classe.addEventListener('input', () => { g.classe = classe.value.slice(0, 60); save(); paintHead(); });
  date.addEventListener('input', () => { g.date = date.value.slice(0, 60); save(); paintHead(); });
  $('[data-tps-pick]').innerHTML = D.list.map(tp => `<b>${esc(D.fr(tp.titre))}</b>${D.LEVEL_ORDER.map(n => { const tk = tp.id + ':' + n; return `<label><input type="checkbox" value="${tk}"${g.tps.includes(tk) ? ' checked' : ''}>${esc(LV[n].label)}</label>`; }).join('')}`).join('');
  $('[data-tps-pick]').addEventListener('change', e => { const c = e.target.closest('input[type="checkbox"]'); if (!c) return; T.suiviToggleTp(g, c.value, c.checked); save(); paint(); });
  $('[data-tps-add]').addEventListener('click', () => {
    const ta = $('[data-tps-noms]'); let n = 0;
    ta.value.split(/\r?\n/).forEach(l => { if (T.suiviAddEleve(g, l)) n++; });
    ta.value = ''; save(); paint();
    if (window.GLToast) GLToast.show({ title: n ? `${n} élève${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}` : 'Aucun nouvel élève', state: n ? 'success' : 'info' });
  });
  $('[data-tps-print]').addEventListener('click', () => window.print());
  $('[data-tps-csv]').addEventListener('click', () => {
    const titles = {}; g.tps.forEach(tk => { titles[tk] = title(tk); });
    const blob = new Blob(['﻿' + T.suiviCSV(g, titles)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `suivi-tp${g.classe ? '-' + g.classe.replace(/[^\w-]+/g, '-') : ''}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('[data-tps-reset]').addEventListener('click', () => {
    if (!window.confirm('Vider la fiche de suivi ? Les élèves, les TP choisis et les notes seront effacés de cet appareil.')) return;
    g = T.suiviNew(); classe.value = ''; date.value = ''; save();
    document.querySelectorAll('[data-tps-pick] input').forEach(c => { c.checked = false; });
    paint();
  });

  /* ---- grid */
  function paint() {
    paintHead();
    if (!g.eleves.length || !g.tps.length) {
      wrap.innerHTML = `<p class="tps-empty">${!g.eleves.length && !g.tps.length ? 'Ajoutez vos élèves et cochez les TP à suivre.' : !g.eleves.length ? 'Ajoutez vos élèves : un nom par ligne.' : 'Cochez au moins un TP à suivre.'}</p>`;
      return;
    }
    const th = g.tps.map(tk => { const [id, niv] = tk.split(':'); const tp = D.byId[id]; return `<th scope="col">${esc(tp ? D.fr(tp.titre) : id)}<small>${esc(LV[niv] ? LV[niv].label : niv)}</small></th>`; }).join('');
    const rows = g.eleves.map(e => `<tr><th scope="row">${esc(e.nom)} <button class="tps-x" type="button" data-x="${e.id}" aria-label="Retirer ${esc(e.nom)}">×</button></th>${g.tps.map(tk => {
      const c = T.suiviCell(g, e.id, tk);
      return `<td><span class="tps-cell"><button class="tps-st" type="button" data-e="${e.id}" data-tk="${tk}" data-st="${c.statut}" aria-label="${esc(e.nom)}, ${esc(title(tk))} : ${T.STATUT_LABEL[c.statut]}. Changer le statut">${T.STATUT_LABEL[c.statut]}</button><input class="tps-note" data-e="${e.id}" data-tk="${tk}" value="${esc(c.note)}" inputmode="decimal" maxlength="8" aria-label="Note de ${esc(e.nom)}, ${esc(title(tk))}"></span></td>`;
    }).join('')}</tr>`).join('');
    const foot = g.tps.map(tk => { const s = T.suiviStats(g, tk); return `<td>${s.termine} terminé${s.termine > 1 ? 's' : ''} · ${s['en-cours']} en cours${s.absent ? ' · ' + s.absent + ' absent' + (s.absent > 1 ? 's' : '') : ''}${s.moyenne != null ? '<br>moyenne ' + T.fmt(s.moyenne, 1) : ''}</td>`; }).join('');
    wrap.innerHTML = `<table class="tps-grid"><caption class="sr-only">Suivi des TP${g.classe ? ', ' + esc(g.classe) : ''}</caption><thead><tr><th scope="col">Élève (${g.eleves.length})</th>${th}</tr></thead><tbody>${rows}</tbody><tfoot><tr><th scope="row">Bilan</th>${foot}</tr></tfoot></table>`;
  }
  wrap.addEventListener('click', e => {
    const b = e.target.closest('.tps-st');
    if (b) { const c = T.suiviCell(g, b.dataset.e, b.dataset.tk); T.suiviSet(g, b.dataset.e, b.dataset.tk, { statut: T.suiviNext(c.statut) }); save(); paint(); const nb = wrap.querySelector(`.tps-st[data-e="${b.dataset.e}"][data-tk="${b.dataset.tk}"]`); if (nb) nb.focus(); return; }
    const x = e.target.closest('[data-x]');
    if (x) { T.suiviRemoveEleve(g, x.dataset.x); save(); paint(); }
  });
  wrap.addEventListener('change', e => {
    const n = e.target.closest('.tps-note'); if (!n) return;
    T.suiviSet(g, n.dataset.e, n.dataset.tk, { note: n.value.trim().slice(0, 8) }); save(); paint();
  });
  paint();
})();
