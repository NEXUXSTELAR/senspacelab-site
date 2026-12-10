/* SenSpaceLab v7 — GLMissionSteps: the 8 steps of a mission sheet in the Récit reading (lot E, agent E2 ; S3).
 * Plan docs/11_refonte_v7.md §6.3. Every number shown comes from a row of GLMissionDossier (S sourced, C computed
 * at load time by its engine, H hypothesis, R reconstitution, NP never a number), rendered with its mark (GLMarks).
 *   GLMissionSteps.parts(ctx, stepKey)  -> { lede, key, rest, inline, media, folds[] } of one step (S3: one step at a time)
 *      lede   : the answer sentence (first sentence of the story), HTML
 *      key    : the key figure (row of the story with a number, with its mark) or null
 *      rest   : the rest of the story, HTML paragraphs
 *      inline : what stays visible under the story (requirements table, constellation chooser, gauges, impact chain…)
 *      media  : { kind: 'image' | 'scene' | 'player', html } — the visual of the step, or null
 *      folds  : [{ key, title, meta, html }] — details folded by default (.gl-fold of the shell)
 *   GLMissionSteps.render(ctx, stepKey) -> HTML string of the whole step body (bench, print)
 *   GLMissionSteps.extras(ctx)          -> [{ key, title, meta, html }] mission-wide folds (Ce qu’on ne sait pas, Coût…)
 *   ctx = { m, rows, idx, checks, cons, scenario, url, src(id) }
 * Living parts (constellation chooser, scenes of lot E3, the Player) are wired by sheet.js through data-* hooks.
 */
(function (root) {
  'use strict';
  const D = () => root.GLMissionDossier;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const NBSP = ' ';
  const SCENES = { fleuve: { step: 'orbitGround', id: 'trou-de-la-nuit' }, tool: { step: 'orbitGround', id: 'faut-il-un-satellite' },
    feux: { step: 'orbitGround', id: 'faut-il-un-satellite' }, langue: { step: 'orbitGround', id: 'faut-il-un-satellite' }, 'ndox-net': { step: 'architecture', id: 'ndox-net' } };

  /* ---------------------------------------------------------- values with their mark */
  function mark(r) {
    if (!r) return '<span class="ms-missing">valeur indisponible</span>';
    if (r.mark === 'NP') return '<span class="ms-np">non publié</span>';
    const M = root.GLMarks;
    if (!M || !M.html) return esc(r.display);
    if (r.mark === 'C') return M.html(r.display, { mark: 'C', fn: r.fn, args: r.args, test: r.test, domain: r.domain + (r.minEl != null ? ' ; élévation minimale ' + r.minEl + '°' : ''), note: r.note || undefined });
    if (r.mark === 'R') return M.html(r.display, { mark: 'S', src: r.src, note: 'Reconstitution à partir d’informations publiques' + (r.note ? ' ; ' + r.note : '') });
    if (r.mark === 'H') return M.html(r.display, { mark: 'H', note: r.note || 'Hypothèse de ce projet imaginé' });
    return M.html(r.display, { mark: 'S', src: r.src || undefined, note: r.note || undefined });
  }
  /** Story text: {{key}} -> marked value. Paragraphs split on blank lines. */
  function story(text, ctx) {
    const t = String(text || '').trim();
    return t ? inline(t, ctx).split(/\n\s*\n/).map(p => `<p>${p}</p>`).join('') : '';
  }
  /** Same token resolution, without paragraphs (a sentence inside a line: `why`, notes). */
  function inline(text, ctx) {
    return esc(text).replace(/\{\{([\w-]+)\}\}/g, (t, k) => (ctx.idx && ctx.idx[k] ? mark(ctx.idx[k]) : t));
  }
  /** First sentence of a story (the answer) and the rest. A sentence ends on . ! ? … followed by a capital or « . */
  function split(text) {
    const t = String(text || '').trim();
    const re = /[.!?…]\s+(?=[A-ZÀ-ÖØ-Þ«“])/g;
    let mt;
    while ((mt = re.exec(t))) {
      const before = t.slice(0, mt.index);
      if (/\b(?:M|Mme|Dr|St|av|J\.-C|n°)$/.test(before)) continue;   // abbreviations: not the end of a sentence
      return [t.slice(0, mt.index + 1), t.slice(mt.index + 1).trim()];
    }
    return [t, ''];
  }
  const numeric = r => r && typeof r.value === 'number' && isFinite(r.value) && r.mark !== 'NP';
  /** The key figure of a step: a number of its story (with its mark), never invented. Budgets: the energy ratio. */
  const KEY_PREF = { budgets: ['ratio'] };
  function keyRow(ctx, step) {
    const st = ctx.m.steps[step]; if (!st || !ctx.idx) return null;
    const pref = (KEY_PREF[step] || []).map(k => ctx.idx[k]).find(numeric);
    if (pref) return pref;
    const toks = Array.from(String(st.story || '').matchAll(/\{\{([\w-]+)\}\}/g)).map(x => ctx.idx[x[1]]).filter(numeric);
    return step === 'orbitGround' ? toks[toks.length - 1] || null : toks[0] || null;
  }
  function srcLink(id, ctx, short) {
    if (!id) return '';
    const s = ctx.src(id);
    const label = s ? (short ? (s.publisher || s.label) + (s.date ? ', ' + String(s.date).slice(0, 4) : '') : s.label) : id;
    return `<a class="ms-src" href="${esc(ctx.url('sources.html#s-' + id))}">${esc(label)}</a>`;
  }
  const statusChip = (st, label) => `<span class="ms-verdict" data-verdict="${esc(st)}">${esc(label)}</span>`;
  const list = (items, fn) => (items && items.length ? `<ul class="ms-list">${items.map(fn).join('')}</ul>` : '');
  /** Compact facts table of the rows of one step (agency sheets: what the sources say, step by step). */
  function rowsTable(ctx, step) {
    const rs = ctx.rows.filter(r => r.step === step);
    if (!rs.length) return '';
    return `<dl class="ms-facts">${rs.map(r => {
      const v = typeof r.value === 'number' || r.mark === 'C' || r.mark === 'NP' ? mark(r) : `${esc(r.display)}`;
      const tag = r.mark === 'R' ? ' <span class="status" data-status="recon">Reconstitution à partir d’informations publiques</span>' : '';
      return `<div><dt>${esc(r.label)}</dt><dd>${v}${tag}${r.src && !(typeof r.value === 'number') && r.mark !== 'C' ? ' · ' + srcLink(r.src, ctx, true) : ''}${r.note && r.mark !== 'H' ? `<span class="ms-note">${esc(r.note)}</span>` : ''}</dd></div>`;
    }).join('')}</dl>`;
  }
  const agencyFold = (ctx, step) => {
    if (ctx.m.group !== 'agency') return null;
    const n = ctx.rows.filter(r => r.step === step).length;
    return n ? { key: 'sources-say', title: 'Ce que disent les sources', meta: n, html: rowsTable(ctx, step) } : null;
  };

  /* ---------------------------------------------------------- the 8 steps: inline, media, folds */
  const P = {};
  P.need = (st, ctx) => {
    const m = ctx.m, out = { inline: '', media: null, folds: [] };
    const v = (m.visuals || [])[0];
    if (v && v.file) out.media = { kind: 'image', html: `<figure class="ms-figure"><img src="${esc(ctx.url('assets/' + v.file))}" alt="${esc(v.alt || v.caption)}" width="1200" height="806" loading="lazy" decoding="async"><figcaption>${esc(v.caption)}</figcaption></figure>` };
    if (st.image) out.inline += `<p class="ms-obs"><a href="${esc(ctx.url('observer.html?couche=' + encodeURIComponent(st.image.layer) + '&date=' + st.image.date))}">${esc(st.image.caption)}</a> <span class="ms-note">Image réelle, dans Observer, avec sa date et sa source.</span></p>`;
    const facts = (st.facts || []).filter(f => !f.value);
    if (m.group !== 'agency' && facts.length) out.folds.push({ key: 'facts', title: 'Faits sourcés', meta: facts.length, html: list(facts, f => `<li>${esc(f.text)} · ${srcLink(f.src, ctx, true)}</li>`).replace('<ul class="ms-list">', '<ul class="ms-list" aria-label="Faits sourcés">') });
    out.folds.push(agencyFold(ctx, 'need'));
    return out;
  };
  P.users = (st, ctx) => {
    const out = { inline: '', media: null, folds: [] };
    out.inline += list(st.list, u => `<li><b>${esc(u.name)}</b> : ${esc(u.need)} · ${srcLink(u.src, ctx, true)}</li>`);
    if (st.unsourced) out.inline += `<p class="ms-unsourced"><span class="ms-tag">Non sourcé</span> ${esc(st.unsourced)}</p>`;
    out.folds.push(agencyFold(ctx, 'users'));
    return out;
  };
  P.requirements = (st, ctx) => {
    const out = { inline: '', media: null, folds: [] };
    const L = st.list || [];
    if (ctx.m.status === 'imagined' && L.length) {
      const byId = {}; ctx.checks.forEach(c => { byId[c.id] = c; });
      // the table is the living object of this step (a line turns green when the computation holds): it stays visible
      out.inline += `<div class="ms-table-wrap"><table class="ms-req"><caption>Exigences et vérification par les moteurs</caption>
        <thead><tr><th scope="col">Id</th><th scope="col">Exigence</th><th scope="col">Cible</th><th scope="col">Vérification</th></tr></thead><tbody>${L.map(q => {
          const c = byId[q.id] || {};
          const tgt = q.target != null ? (q.op || '') .replace('<=', '≤').replace('>=', '≥') + ' ' + D().withUnit(D().num(q.target), q.unit) : '';
          const val = typeof c.value === 'number' ? ' ' + D().withUnit(D().num(c.value, 1), c.valueUnit || q.unit) : '';
          return `<tr data-req="${esc(q.id)}"><th scope="row">${esc(q.id)}</th><td>${esc(q.text)}${q.why ? `<span class="ms-note">${inline(q.why, ctx)}</span>` : ''}</td>
            <td class="ms-num">${esc(tgt.trim())}${q.goal != null ? `<span class="ms-note">objectif ${esc(D().withUnit(D().num(q.goal), q.unit))}</span>` : ''}</td>
            <td>${statusChip(c.status || 'na', (c.label || 'non vérifiable') + val)}${c.how ? `<span class="ms-note">${esc(c.how)}</span>` : ''}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    } else if (L.length) {
      out.folds.push({ key: 'requirements', title: 'Exigences reconstituées', meta: L.length, hint: 'reconstitution à partir d’informations publiques',
        html: `<ul class="ms-list">${L.map(q => `<li><b>${esc(q.id)}</b> ${esc(q.text)} <span class="status" data-status="recon">Reconstitution à partir d’informations publiques</span><span class="ms-note">Vérification publique : ${esc(q.verification || 'aucune')} · ${srcLink(q.src, ctx, true)}</span></li>`).join('')}</ul>` });
    }
    out.folds.push(agencyFold(ctx, 'requirements'));
    return out;
  };
  P.architecture = (st, ctx) => {
    const out = { inline: '', media: sceneMedia(ctx, 'architecture'), folds: [] };
    if (st.subsystems) out.folds.push({ key: 'subsystems', title: 'Sous-systèmes', meta: st.subsystems.length, html: list(st.subsystems, s => `<li><b>${esc(s.name)}</b>${s.note ? ` : ${esc(s.note)}` : ''}${s.src ? ' · ' + srcLink(s.src, ctx, true) : ''}</li>`) });
    const p = st.payload || {};
    const refs = [p.heritage && ['Héritage', p.heritage], p.reference && ['Référence réelle', p.reference]].filter(Boolean);
    if (refs.length && ctx.m.status === 'imagined') out.folds.push({ key: 'payload', title: 'Charge utile', html: list(refs, ([k, r]) => `<li><b>${esc(k)}</b> : ${esc(r.name)}${r.note ? `<span class="ms-note">${esc(r.note)}</span>` : ''}${r.src ? ' · ' + srcLink(r.src, ctx, true) : ''}</li>`) });
    out.folds.push(agencyFold(ctx, 'architecture'));
    return out;
  };
  P.orbitGround = (st, ctx) => {
    const out = { inline: '', media: sceneMedia(ctx, 'orbitGround'), folds: [] };
    const cons = ctx.cons.filter(c => c.computable);
    // with a scene of lot E3 (which already shows both waits), the chooser is a detail: folded, not shown twice
    if (cons.length && out.media && out.media.kind === 'scene') out.folds.push({ key: 'constellations', title: 'Comparer les constellations', meta: cons.length, hint: 'et revérifier l’exigence', html: consChart(cons, ctx) });
    else if (cons.length) out.inline += consChart(cons, ctx);
    if (st.orbit && st.orbit.why) out.folds.push({ key: 'why-orbit', title: 'Pourquoi cette orbite', html: `<p class="ms-why">${inline(st.orbit.why, ctx)}</p>` });
    if (st.method) out.folds.push({ key: 'method', title: 'Méthode et limites', html: `<p class="ms-method">${esc(st.method)}</p>` });
    out.folds.push(agencyFold(ctx, 'orbitGround'));
    return out;
  };
  /** Bar chart of the two quantities of every constellation option (max and mean wait), with the requirement lines. */
  function consChart(cons, ctx) {
    const req = ((ctx.m.steps.requirements || {}).list || []).find(q => q.check === 'maxGapH');
    const top = Math.max(...cons.map(c => c.maxGapH), req ? req.target : 0) * 1.08;
    const pct = v => (100 * v / top).toFixed(2) + '%';
    const cur = ctx.scenario;
    return `<div class="ms-cons" data-cons>
      <div class="ms-cons-head"><h4 class="ms-h4">Attente entre deux contacts, selon la constellation</h4>
      <p class="ms-note">Choisis une configuration : l’exigence ${req ? esc(req.id) : ''} se revérifie à l’étape 03. Cible : ${esc(cons[0].targets.join(', '))} · élévation minimale ${cons[0].minEl}° · calculé à l’ouverture.</p></div>
      <div class="ms-cons-rows" role="radiogroup" aria-label="Configuration de la constellation">${cons.map(c => {
        const on = c.key === cur;
        return `<button type="button" class="ms-cons-row" role="radio" aria-checked="${on}" data-cons-key="${esc(c.key)}">
          <span class="ms-cons-label">${esc(c.label)}${c.retained ? ' <span class="ms-tag">retenue</span>' : ''}</span>
          <span class="ms-cons-bar" aria-hidden="true"><span class="ms-cons-max" style="width:${pct(c.maxGapH)}"></span><span class="ms-cons-mean" style="left:${pct(c.meanGapH)}"></span>${req ? `<span class="ms-cons-target" style="left:${pct(req.target)}"></span>${req.goal != null ? `<span class="ms-cons-goal" style="left:${pct(req.goal)}"></span>` : ''}` : ''}</span>
          <span class="ms-cons-val">max ${esc(D().withUnit(D().num(c.maxGapH, 1), 'h'))} · moy. ${esc(D().withUnit(D().num(c.meanGapH, 1), 'h'))}</span></button>`;
      }).join('')}</div>
      <p class="ms-cons-key" aria-hidden="true"><span class="ms-lg-max"></span>attente maximale <span class="ms-lg-mean"></span>attente moyenne${req ? ` <span class="ms-lg-target"></span>exigence ${esc(D().withUnit(D().num(req.target), req.unit))}${req.goal != null ? ` <span class="ms-lg-goal"></span>objectif ${esc(D().withUnit(D().num(req.goal), req.unit))}` : ''}` : ''}</p>
    </div>`;
  }
  /** The scene of lot E3 for this step, or the mission Player (orbit and ground ; operations). */
  function sceneId(ctx, step) {
    // E3's registry decides which scene a mission has (GLMissionScenes.forMission); NDOX-NET shows it at step 04
    const MS = root.GLMissionScenes, sid = MS && MS.forMission ? MS.forMission(ctx.m.id) : null;
    const s = sid ? { id: sid, step: sid === 'ndox-net' ? 'architecture' : 'orbitGround' } : SCENES[ctx.m.id];
    return s && s.step === step ? s.id : null;
  }
  function sceneMedia(ctx, step) {
    const id = sceneId(ctx, step);
    if (id) return { kind: 'scene', html: `<div class="ms-scene" data-scene="${esc(id)}" hidden></div>` };
    if (step === 'orbitGround') return { kind: 'player', html: '' };
    return null;
  }
  P.budgets = (st, ctx) => {
    const out = { inline: '', media: null, folds: [] };
    const g = [['ratio', 'Énergie : production / consommation par orbite', 'rule', 1.2], ['dataRatio', 'Données : descendues / produites par jour', null, 1], ['ebn0', 'Liaison montante : Eb/N0 à 10° d’élévation', null, 15]]
      .map(([k, label, ruleKey, thr]) => ({ r: ctx.idx[k], label, thr: ruleKey && ctx.idx[ruleKey] && typeof ctx.idx[ruleKey].value === 'number' ? ctx.idx[ruleKey].value : thr, k }))
      .filter(x => x.r && typeof x.r.value === 'number');
    if (g.length) out.inline += `<div class="ms-gauges">${g.map(x => {
      const max = Math.max(x.r.value, x.thr) * 1.25, ok = x.r.value >= x.thr;
      const thrTxt = x.k === 'ebn0' ? 'seuil 15 dB (12 dB plus 3 dB de marge)' : x.k === 'ratio' ? 'règle ' + D().num(x.thr, 1) : 'seuil 1';
      return `<div class="ms-gauge" data-ok="${ok}"><p class="ms-gauge-label">${esc(x.label)}</p><p class="ms-gauge-val">${mark(x.r)} ${statusChip(ok ? 'ok' : 'ko', ok ? 'tient' : 'échec')}</p>
        <span class="ms-gauge-bar" aria-hidden="true"><span style="width:${(100 * x.r.value / max).toFixed(1)}%"></span><i style="left:${(100 * x.thr / max).toFixed(1)}%"></i></span><p class="ms-note">${esc(thrTxt)}</p></div>`;
    }).join('')}</div>`;
    out.folds.push(agencyFold(ctx, 'budgets'));
    if (ctx.m.group === 'agency') {
      const rec = ctx.m.reconstruction;
      if (rec && ctx.m.status === 'ended' && rec.values && rec.values.length) out.folds.push({ key: 'hypotheses', title: 'Hypothèses de l’Atelier', meta: rec.values.length, hint: 'ce ne sont pas des données publiées',
        html: `<div class="ms-hypo"><p class="ms-note">Hypothèses de l’Atelier : ce ne sont pas des données publiées. ${esc(rec.note)}</p>
        <ul class="ms-list">${rec.values.map(v => `<li><code>${esc(v.path)}</code> = ${root.GLMarks ? root.GLMarks.html(String(v.value).replace('.', ','), { mark: 'H', note: v.why }) : esc(v.value)} : ${esc(v.why)}</li>`).join('')}</ul></div>` });
    }
    return out;
  };
  P.operations = (st, ctx) => {
    const out = { inline: '', media: null, folds: [] };
    const m = ctx.m;
    if (!m.infrastructure && !(m.status === 'announced' && m.id !== 'gaindesat-1b')) out.media = { kind: 'player', html: '' };
    if (st.player && st.player.note) out.inline += `<p class="ms-why"><span class="ms-tag">Lecteur</span> ${esc(st.player.note)}</p>`;
    if (st.replay && !/rejeu/i.test(st.story || "")) out.inline += `<p class="ms-why"><span class="ms-tag">Rejeu</span> Le Lecteur rejoue les ${esc(D().num(ctx.idx['o-tles'] ? ctx.idx['o-tles'].value : 0))}${NBSP}TLE publiés : la Terre, la trace et l’altitude suivent le curseur.</p>`;
    if (st.conops && st.conops.length) out.folds.push({ key: 'conops', title: 'Concept d’opérations', meta: st.conops.length, html: `<ol class="ms-list ms-ol">${st.conops.map(c => `<li>${esc(c)}</li>`).join('')}</ol>` });
    if (st.alertDelay && st.alertDelay.length) {
      const rows = ctx.rows.filter(r => r.step === 'operations' && /^delay-/.test(r.key || ''));
      out.folds.push({ key: 'alert-delay', title: 'Délai d’alerte, décomposé', meta: st.alertDelay.length, html: `<div class="ms-table-wrap"><table class="ms-delay"><thead><tr><th scope="col">Morceau</th><th scope="col">Qui le contrôle</th><th scope="col">Durée</th></tr></thead><tbody>${st.alertDelay.map((d, i) => {
        const r = rows[i];
        return `<tr><th scope="row">${esc(d.part)}</th><td>${esc(d.controlledBy)}</td><td>${d.calc && r ? mark(r) + (d.what ? `<span class="ms-note">${esc(d.what)}</span>` : '') : esc(d.note || '')}</td></tr>`;
      }).join('')}</tbody></table></div>` });
    }
    if (st.products && st.products.length) out.folds.push({ key: 'products', title: 'Produits de données', meta: st.products.length, html: list(st.products, p => `<li><b>${esc(p.name)}</b> · ${esc(p.format)}${p.users && p.users.length ? ' · pour ' + esc(p.users.join(', ')) : ''}</li>`) });
    out.folds.push(agencyFold(ctx, 'operations'));
    return out;
  };
  P.impact = (st, ctx) => {
    const out = { inline: '', media: null, folds: [] };
    const inds = [];
    (st.chain || []).forEach(c => {
      out.inline += `<ol class="ms-chain" aria-label="Chaîne d’impact"><li><span class="ms-note">Donnée</span>${esc(c.output)}</li><li><span class="ms-note">Effet</span>${esc(c.outcome)}</li><li><span class="ms-note">Impact</span>${esc(c.impact)}</li></ol>`;
      (c.indicators || []).forEach(i => inds.push(i));
    });
    // honesty: this sentence is never folded
    const note = st.note || (st.measured === false ? 'Impact attendu, non mesuré ; il faudrait une étude de terrain.' : '');
    if (note) out.inline += `<p class="ms-impact-note">${esc(note)}</p>`;
    if (inds.length) out.folds.push({ key: 'indicators', title: 'Indicateurs et valeur de référence', meta: inds.length, html: `<div class="ms-table-wrap"><table class="ms-ind"><thead><tr><th scope="col">Indicateur</th><th scope="col">Valeur de référence</th><th scope="col">Source</th></tr></thead><tbody>${inds.map(i => `<tr><th scope="row">${esc(i.name)}</th><td>${i.value != null ? (root.GLMarks ? root.GLMarks.html(D().withUnit(D().num(i.value), i.unit), { mark: 'S', src: i.src }) : esc(i.value)) : esc(i.baseline || 'non publié')}</td><td>${i.src ? srcLink(i.src, ctx, true) : 'non sourcé'}</td></tr>`).join('')}</tbody></table></div>` });
    out.folds.push(agencyFold(ctx, 'impact'));
    return out;
  };

  /** One step, in parts (S3): the answer first, the key figure, then the visual; the details folded. */
  function parts(ctx, step) {
    const st = ctx.m.steps[step];
    if (!st) return null;
    const [first, rest] = split(st.story);
    const out = (P[step] || (() => ({ inline: '', media: null, folds: [] })))(st, ctx);
    out.folds = out.folds.filter(Boolean);
    out.lede = first ? inline(first, ctx) : '';
    out.rest = story(rest, ctx);
    const k = keyRow(ctx, step);
    if (k) out.key = { html: mark(k), label: k.label, row: k };
    else if (step === 'budgets' && ctx.m.group === 'agency') out.key = { html: '<span class="ms-np">non publié</span>', label: 'Aucun budget de la mission n’est publié' };
    else out.key = null;
    return out;
  }
  function render(ctx, step) {
    const p = parts(ctx, step); if (!p) return '';
    return (p.lede ? `<p>${p.lede}</p>` : '') + p.rest + p.inline + (p.media && p.media.kind !== 'player' ? p.media.html : '') + p.folds.map(f => `<h4 class="ms-h4">${esc(f.title)}</h4>${f.html}`).join('');
  }

  /* ---------------------------------------------------------- mission-wide folds (after the step) */
  function atelierHref(scn, ctx) {
    if (!scn || !scn.template) return null;
    let q = 'atelier.html?t=' + encodeURIComponent(scn.template);
    if (scn.variant) q += '&v=' + encodeURIComponent(scn.variant);
    const set = Object.keys(scn.set || {}).filter(k => ['number', 'string', 'boolean'].includes(typeof scn.set[k]))
      .map(k => k.replace(/^variants\.[A-D]\./, '') + ':' + scn.set[k]);
    if (set.length) q += '&apply=' + encodeURIComponent(set.join(','));
    return ctx.url(q);
  }
  function extras(ctx) {
    const m = ctx.m, out = [];
    if (m.unknowns && m.unknowns.length) out.push({ key: 'unknowns', title: 'Ce qu’on ne sait pas', meta: m.unknowns.length, html: `<ul class="ms-list">${m.unknowns.map(u => `<li>${esc(u)}</li>`).join('')}</ul>` });
    if (m.cost && m.cost.length) out.push({ key: 'cost', title: 'Coût', hint: 'ordres de grandeur sourcés', html: `<ul class="ms-list">${m.cost.map(c => c.value == null ? `<li><b>${esc(c.item)}</b> : <span class="ms-np">non publié</span>${c.note ? `<span class="ms-note">${esc(c.note)}</span>` : ''}</li>` : `<li><b>${esc(c.item)}</b> : ${root.GLMarks ? root.GLMarks.html(D().money(c.value, c.currency), { mark: c.src ? 'S' : 'H', src: c.src || undefined }) : esc(D().money(c.value, c.currency))}${c.includes ? `<span class="ms-note">${esc(c.includes)}</span>` : ''}${c.src ? ' ' + srcLink(c.src, ctx, true) : ''}</li>`).join('')}</ul><p class="ms-note">Aucun prix n’est inventé : un coût sans source n’est pas affiché.</p>` });
    const A = m.audiences || {};
    const who = [['eleve', 'Élève'], ['etudiant', 'Étudiant'], ['ingenieur', 'Ingénieur et chercheur']].filter(([k]) => A[k] && A[k].length);
    if (who.length) out.push({ key: 'audiences', title: 'Pour chaque public', html: `<div class="ms-aud">${who.map(([k, t]) => `<div><h4 class="ms-h4">${t}</h4><ul class="ms-list">${A[k].map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>` });
    if (m.questions && m.questions.length) out.push({ key: 'questions', title: 'Questions ouvertes', meta: m.questions.length, html: `<ul class="ms-list">${m.questions.map(q => { const h = atelierHref(q.scenario, ctx); return `<li>${esc(q.text)}${h ? ` <a class="ms-try" href="${esc(h)}">Essayer dans l’Atelier</a>` : ''}</li>`; }).join('')}</ul>` });
    if (m.risks && m.risks.length) out.push({ key: 'risks', title: 'Risques', meta: m.risks.length, html: `<div class="ms-table-wrap"><table class="ms-risk"><thead><tr><th scope="col">Risque</th><th scope="col">Effet</th><th scope="col">Parade</th><th scope="col">Probabilité × gravité</th></tr></thead><tbody>${m.risks.map(r => `<tr><th scope="row">${esc(r.risk)}</th><td>${esc(r.effect)}</td><td>${esc(r.mitigation)}${r.src ? ' · ' + srcLink(r.src, ctx, true) : ''}</td><td class="ms-num">${r.L && r.C ? root.GLMarks ? root.GLMarks.html(r.L + ' × ' + r.C, { mark: 'H', note: 'cotation de ce projet imaginé, sur 5' }) : esc(r.L + ' × ' + r.C) : 'non coté'}</td></tr>`).join('')}</tbody></table></div>` });
    else if (m.risksNote) out.push({ key: 'risks', title: 'Risques', html: `<p>${esc(m.risksNote)}</p>` });
    const ids = new Set();
    (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { for (const s of [].concat(o.src || [])) if (typeof s === 'string') ids.add(s); for (const k in o) if (k !== 'studio') walk(o[k]); } })(m);
    if (ids.size) out.push({ key: 'sources', title: 'Sources', meta: ids.size, html: `<ul class="ms-list ms-sources">${[...ids].map(id => { const s = ctx.src(id); return `<li>${srcLink(id, ctx)}${s && s.opened ? `<span class="ms-note">ouverte le ${esc(D().isoToFr(s.opened))}</span>` : ''}</li>`; }).join('')}</ul>` });
    return out;
  }

  root.GLMissionSteps = { parts, render, extras, mark, story, inline, split, keyRow, atelierHref, SCENES };
})(typeof self !== 'undefined' ? self : this);
