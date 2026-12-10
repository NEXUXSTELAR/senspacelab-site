/* SenSpaceLab — tp-fiche.html?tp=<id>&niv=<college|lycee|terminale>&v=<eleve|corrige|tout>: the A4 sheets of a TP guidé.
 * Fiche élève: identity lines, objective, numbered steps, empty measurement table, blank graph grid, questions with lines
 * or boxes. Corrigé: timing, reference measurements with their graph, expected answers with tolerance and explanation,
 * frequent mistakes, curriculum. Every value comes from data/tps.js run on the engines loaded by the page.
 * Uses the .fiche layout of enseignants.css (same print rules) and the sheet styles of tp.css.
 */
(function () {
  'use strict';
  const T = window.GLTP, D = window.GL_TPS;
  const out = document.querySelector('[data-tpf-out]');
  if (!T || !D || !out) return;
  const E = { P: window.GLPhysics, K: window.GLKepler, Sky: window.GLSky, En: window.GLEnergie };
  const CTX = { year: new Date().getFullYear() };
  const esc = T.esc, fmt = T.fmt;
  const txt = v => D.text(v, E, CTX, '');
  const $ = s => document.querySelector(s);
  const q = new URLSearchParams(location.search);
  const st = { tp: D.byId[q.get('tp')] ? q.get('tp') : D.list[0].id, niv: D.LEVEL_ORDER.includes(q.get('niv')) ? q.get('niv') : 'college', v: ['eleve', 'corrige', 'tout'].includes(q.get('v')) ? q.get('v') : 'eleve' };
  const logo = (($('[data-tpf-logo]') || {}).innerHTML || '').trim();
  const KIND = { intro: 'Objectif', measure: 'Mesure', question: 'Question', conclusion: 'Conclusion' };

  /* ---- bar */
  const selTp = $('[data-tpf-tp]'), selNiv = $('[data-tpf-niv]');
  selTp.innerHTML = D.list.map(t => `<option value="${t.id}">${esc(D.fr(t.titre))}</option>`).join('');
  selNiv.innerHTML = T.LEVELS.map(l => `<option value="${l.id}">${esc(l.long)}</option>`).join('');
  selTp.addEventListener('change', () => { st.tp = selTp.value; render(); });
  selNiv.addEventListener('change', () => { st.niv = selNiv.value; render(); });
  $('[data-tpf-v]').addEventListener('click', e => { const b = e.target.closest('button[data-value]'); if (b) { st.v = b.dataset.value; render(); } });
  $('[data-tpf-print]').addEventListener('click', () => window.print());

  const foot = (kind, tp) => `<p class="fiche-foot"><span class="gl-print-brand">${logo}<span class="gl-wordmark">SenSpace<span class="gl-wordmark-lab">Lab</span></span> · ${kind} · ${esc(D.fr(tp.titre))}</span><span>Calculs : moteurs du site, testés</span><span class="fiche-indep">Projet éducatif indépendant, sans lien officiel avec l’ASES ni le programme SENSAT.</span></p>`;
  const head = (tp, v, L, kind, extra) => `<div class="fiche-head"><div>
      <h2 class="tpf-h">${esc(D.fr(tp.titre))}</h2>
      <p class="sub">${kind} · TP guidé · simulation « ${esc(D.fr(D.SIM_TITLES[tp.sim]))} »<span class="print-url"> · SenSpaceLab, sims/${tp.sim}.html?tp=${tp.id}&amp;niv=${st.niv}</span></p>
      <div class="fiche-meta"><span><b>Niveau</b> ${esc(L.long)}</span><span><b>Durée</b> ${v.duree} min</span>${extra}</div>
    </div></div>`;
  const colHead = (tp, k) => { const c = tp.columns[k]; return `${esc(c.label)}${c.unit ? ` (${esc(c.unit)})` : ''}`; };
  const cellOf = (tp, r, k) => { const c = tp.columns[k], x = r[k]; return c.text ? esc(x == null ? '—' : x) : (x == null ? '—' : fmt(x, c.dec)); };
  function rangeOf(rows, g) {
    const pts = rows.filter(r => (!g.filter || g.filter(r)) && r[g.x] != null && r[g.y] != null);
    const xs = pts.map(p => p[g.x]), ys = pts.map(p => p[g.y]);
    if (!xs.length) return {};
    const pad = (a, b) => { const lo = Math.min(0, a), hi = b + (b - lo) * 0.08; return [lo, hi]; };
    return { xRange: g.xRange || pad(Math.min(...xs), Math.max(...xs)), yRange: g.yRange || pad(Math.min(...ys), Math.max(...ys)), pts };
  }

  function eleve(tp, v, L, ref) {
    const g = v.graph, rg = rangeOf(ref, g);
    const graph = T.graphSVG({ blank: true, points: [], xRange: rg.xRange, yRange: rg.yRange, xLabel: g.xLabel, yLabel: g.yLabel, w: 520, h: 330, title: `Grille pour tracer ${g.yLabel} en fonction de ${g.xLabel}` }).svg;
    const nRows = Math.max(6, v.sample.length + 1);
    const steps = v.steps.map(s => {
      let h = `<li><b><span class="tpf-k">${KIND[s.kind]}</span>${txt(s.titre)}</b>`;
      if (s.kind === 'intro') h += `<p>${txt(s.texte)}</p>${s.faire ? `<p>${s.faire.map(txt).join(' ')}</p>` : ''}`;
      else if (s.kind === 'conclusion') h += '<p>Écris en deux phrases ce que tu as appris.</p><span class="tpf-line"></span><span class="tpf-line"></span><span class="tpf-line"></span>';
      else {
        if (s.texte) h += `<p>${txt(s.texte)}</p>`;
        if (s.action) h += `<p>Réglage : ${txt(s.action.label)}.</p>`;
        if (s.observe) h += `<p>Observe : ${txt(s.observe)}</p>`;
        if (s.kind === 'measure') h += `<p>Note ${s.measure.need > 1 ? s.measure.need + ' mesures' : 'la mesure'} dans le tableau.</p>`;
        if (s.kind === 'question') {
          const Q = s.question;
          h += `<p><b>${txt(Q.prompt)}</b></p>`;
          h += Q.type === 'choice' ? Q.options.map(o => `<p class="tpf-opt">${txt(o)}</p>`).join('') : `<p>Réponse : <span class="tpf-line tpf-short"></span> ${esc(Q.unit || '')}</p><span class="tpf-line"></span>`;
        }
      }
      return h + '</li>';
    }).join('');
    return `<article class="fiche" aria-label="Fiche élève">
      ${head(tp, v, L, 'Fiche élève', '<span><b>Nom</b> <span class="tpf-fill">&nbsp;</span></span><span><b>Classe</b> <span class="tpf-fill">&nbsp;</span></span><span><b>Date</b> <span class="tpf-fill">&nbsp;</span></span>')}
      <div class="fiche-body">
        <div class="full"><h3 class="tpf-s">Objectif</h3><p>${txt(v.objectif)}</p></div>
        <div class="full"><h3 class="tpf-s">Les étapes</h3><ol class="tpf-steps">${steps}</ol></div>
        <div class="full"><h3 class="tpf-s">Mes mesures</h3><table class="tpf-grid-table"><thead><tr><th scope="col">n°</th>${v.cols.map(k => `<th scope="col">${colHead(tp, k)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: nRows }, (_, i) => `<tr><td>${i + 1}</td>${v.cols.map(() => '<td></td>').join('')}</tr>`).join('')}</tbody></table></div>
        <div class="full tpf-graph"><h3 class="tpf-s">Ma courbe : ${esc(g.yLabel)} en fonction de ${esc(g.xLabel)}</h3>${graph}</div>
      </div>
      ${foot('fiche élève', tp)}
    </article>`;
  }

  function corrige(tp, v, L, ref) {
    const g = v.graph, rg = rangeOf(ref, g);
    const pts = (rg.pts || []).map(r => ({ x: r[g.x], y: r[g.y] }));
    const out = T.graphSVG({ points: pts, fit: pts.length >= 2 ? g.fit : null, xLabel: g.xLabel, yLabel: g.yLabel, w: 520, h: 300, title: `Courbe de référence : ${g.yLabel} en fonction de ${g.xLabel}` });
    const fit = out.fit;
    const fitTxt = fit ? (g.fit === 'origin' ? `Droite passant par l’origine, pente ${fmt(fit.a, Math.abs(fit.a) < 1 ? 4 : 3)}.` : `Droite : pente ${fmt(fit.a, Math.abs(fit.a) < 1 ? 4 : 3)}, ordonnée à l’origine ${fmt(fit.b, 2)}.`) : '';
    const qs = v.steps.filter(s => s.kind === 'question').map((s, i) => {
      const Q = s.question;
      return `<tr><td>${i + 1}. ${txt(Q.prompt)}</td><td>${D.expectText(Q, E, ref, CTX)}</td><td>${txt(Q.explain)}${Q.corrige ? ' ' + txt(Q.corrige) : ''}</td></tr>`;
    }).join('');
    return `<article class="fiche" aria-label="Corrigé enseignant">
      ${head(tp, v, L, 'Corrigé enseignant', `<span><b>Programme</b> ${txt(v.programme)}</span><span><b>Cours</b> <a href="${tp.cours}">la leçon</a></span>`)}
      <div class="fiche-body">
        <div class="full"><h3 class="tpf-s">Objectif</h3><p>${txt(v.objectif)}</p></div>
        <div class="full"><h3 class="tpf-s">Déroulé</h3><ol class="timeline-3">${v.deroule.map(d => `<li><span class="dur">${d[0]} min</span><b>${txt(d[1])}</b>${txt(d[2])}</li>`).join('')}</ol></div>
        <div class="full"><h3 class="tpf-s">Mesures de référence</h3><table class="tpf-grid-table"><thead><tr><th scope="col">n°</th>${v.cols.map(k => `<th scope="col">${colHead(tp, k)}</th>`).join('')}</tr></thead><tbody>${ref.map((r, i) => `<tr><td>${i + 1}</td>${v.cols.map(k => `<td>${cellOf(tp, r, k)}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="tp-note">Les élèves n’obtiennent pas exactement ces réglages : leurs valeurs sont acceptées dans la tolérance indiquée.</p></div>
        <div class="full tpf-graph"><h3 class="tpf-s">Courbe attendue</h3>${out.svg}<p>${fitTxt}</p></div>
        <div class="full"><h3 class="tpf-s">Réponses attendues</h3><table class="qa tpf-ans"><thead><tr><th scope="col">Question</th><th scope="col">Réponse</th><th scope="col">Explication</th></tr></thead><tbody>${qs}</tbody></table></div>
        <div class="full"><h3 class="tpf-s">Erreurs fréquentes des élèves</h3><ul class="errors">${v.erreurs.map(e => `<li>${txt(e)}</li>`).join('')}</ul></div>
        <div class="full"><h3 class="tpf-s">Notation dans la simulation</h3><p>Chaque question vaut 2 points si elle est trouvée du premier coup, 1 point après plusieurs essais, 0 si l’élève a demandé la réponse. La note sur 20 s’affiche à la fin du TP et dans son carnet.</p></div>
      </div>
      ${foot('corrigé enseignant', tp)}
    </article>`;
  }

  function render() {
    const tp = D.byId[st.tp], v = tp.variants[st.niv], L = T.LEVELS.find(l => l.id === st.niv);
    selTp.value = st.tp; selNiv.value = st.niv;
    document.querySelectorAll('[data-tpf-v] button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === st.v)));
    let ref = [];
    try { ref = D.rows(tp, E, v.sample); } catch (e) { ref = []; }
    out.innerHTML = (st.v !== 'corrige' ? eleve(tp, v, L, ref) : '') + (st.v !== 'eleve' ? corrige(tp, v, L, ref) : '');
    const open = $('[data-tpf-open]');
    if (open) { open.href = `sims/${tp.sim}.html?tp=${tp.id}&niv=${st.niv}`; open.textContent = 'Ouvrir le TP'; }
    document.title = `${st.v === 'corrige' ? 'Corrigé' : 'Fiche'} : ${tp.titre} (${L.label}) · SenSpaceLab`;
    try { history.replaceState(null, '', `${location.pathname}?tp=${st.tp}&niv=${st.niv}&v=${st.v}`); } catch (e) { /* file:// */ }
  }
  render();
})();
