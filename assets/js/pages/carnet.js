/* SenSpaceLab v7 — Moi (carnet.html), lot I. Plan §5.8, contrats §6.
 * Views (Things 3): Aujourd'hui · À revoir · Mes défis · Mes missions · Mes mesures · Attestations · Archive · Réglages.
 * Reads: GLCarnet (senspacelab.carnet[.<prénom>], senspacelab.profil), GL_DEFIS, GLProfile, GLOpenMission,
 *        senspacelab.studio.v2 and senspacelab.atelier.v1 (Atelier, read only), senspacelab.v1 (GLProgress, read only),
 *        senspacelab.etabli and senspacelab.carte (measures, read only).
 * Writes: the carnet (GLCarnet), the profile name / depth / motion (GLProfile). Nothing is ever deleted without « Annuler ».
 * Keys: 1 to 8 views (physical keys, AZERTY-safe) · J K or arrows move · Entrée opens a row · E pins · Échap closes.
 */
(function () {
  'use strict';
  const C = window.GLCarnet, D = window.GL_DEFIS || { list: [], byId: {} };
  const app = document.querySelector('[data-moi]');
  if (!C || !app) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const strip = s => String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ');
  const readJSON = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const ids = D.list.map(d => d.id);
  /* Lessons (lecon.html) write to the same carnet with the id 'cours:<lesson id>' (lot H, js/ui/lesson.js). */
  const CO = window.GL_COURS, LESSONS = CO && Array.isArray(CO.cours) ? CO.cours : [];
  const lessonOf = id => (/^cours:/.test(id) ? LESSONS.find(l => l.id === id.slice(6)) || null : null);
  function lessonIds() {
    const out = LESSONS.map(l => 'cours:' + l.id);
    const st = (C.snapshot().state || {}).defis || {};
    Object.keys(st).forEach(k => { if (/^cours:/.test(k) && !out.includes(k)) out.push(k); });
    return out;
  }
  const allIds = () => ids.concat(lessonIds());
  /** Title, recall and link of a défi or a lesson. */
  function itemOf(id) {
    const d = D.byId[id];
    if (d) return { kind: 'defi', titre: strip(d.titre), rappel: d.rappel, href: 'defi.html?id=' + encodeURIComponent(id) };
    if (/^cours:/.test(id)) {
      const l = lessonOf(id), lid = id.slice(6);
      return { kind: 'cours', titre: l ? `${l.code} · ${strip(l.titre)}` : 'Leçon ' + lid, rappel: l && l.rappel && Array.isArray(l.rappel.options) ? l.rappel : null, href: 'lecon.html?l=' + encodeURIComponent(lid) };
    }
    return null;
  }
  const titleOf = id => { const it = itemOf(id); return it ? it.titre : id; };
  const DAY = 864e5;
  const ICON = n => `<svg width="16" height="16" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const ARROW = ICON('arrow');
  const VIEWS = ['aujourdhui', 'a-revoir', 'defis', 'missions', 'mesures', 'attestations', 'archive', 'reglages'];
  const TITLES = { aujourdhui: 'Aujourd’hui', 'a-revoir': 'À revoir', defis: 'Mes défis', missions: 'Mes missions', mesures: 'Mes mesures', attestations: 'Attestations', archive: 'Archive', reglages: 'Réglages' };
  const ALIAS = { rappels: 'aujourdhui', carnet: 'defis', profil: 'reglages' };
  const ETAT = { vierge: 'pas encore exploré', crayon: 'commencé', encre: 'compris', couleur: 'maîtrisé' };
  const motion = () => window.GLMotion;

  /* ------------------------------------------------------------------ dates, in plain French */
  const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const dayLong = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const dayFull = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  function rel(t) {
    const n = Math.round((startOfDay(t) - startOfDay(Date.now())) / DAY);
    if (n === 0) return 'aujourd’hui';
    if (n === 1) return 'demain';
    if (n === -1) return 'hier';
    if (n > 1 && n < 7) return `dans ${n} jours`;
    if (n < -1 && n > -7) return `il y a ${-n} jours`;
    return 'le ' + dayLong(t);
  }
  const iso = s => { const t = Date.parse(s); return isNaN(t) ? null : t; };

  /* ------------------------------------------------------------------ what lives on the device */
  function missions() {
    const out = [], seen = new Set();
    const push = m => { if (!m || !m.id || seen.has(String(m.id))) return; seen.add(String(m.id)); out.push(m); };
    const open = window.GLOpenMission ? GLOpenMission.get() : null;
    const v2 = readJSON('senspacelab.studio.v2');
    const docs = v2 && typeof v2 === 'object' ? (Array.isArray(v2) ? v2 : Array.isArray(v2.missions) ? v2.missions : Array.isArray(v2.docs) ? v2.docs : Object.values(v2.missions || v2.docs || v2.projects || {})) : [];
    docs.filter(d => d && typeof d === 'object' && d.id).forEach(d => push({ id: String(d.id), name: d.name || 'Mission sans nom', kind: d.kind || 'student', label: d.label, updated: iso(d.updated || d.created), href: 'atelier.html?m=' + encodeURIComponent(d.id) }));
    const v1 = readJSON('senspacelab.atelier.v1');
    if (v1 && v1.projects && typeof v1.projects === 'object') Object.keys(v1.projects).forEach(id => { const p = v1.projects[id] || {}; push({ id, name: p.name || p.title || 'Mission sans nom', kind: 'student', updated: iso(p.updated || p.created), href: 'atelier.html?m=' + encodeURIComponent(id), v1: true }); });
    if (open && !seen.has(open.id)) out.unshift({ id: open.id, name: open.name, kind: open.kind, updated: iso(open.updated), href: open.href || 'atelier.html' });
    out.forEach(m => { m.open = !!(open && open.id === m.id); if (m.open) { m.variant = open.variant; m.verdictLabel = open.verdictLabel; } });
    return out.sort((a, b) => (b.open - a.open) || ((b.updated || 0) - (a.updated || 0)));
  }
  const SIMS = { canon: ['Canon de Newton', 'canon-newton'], kepler: ['Kepler', 'kepler'], signal: ['Signal', 'signal'], fusee: ['Fusée', 'fusee'], energie: ['Énergie', 'energie'], gps: ['GPS', 'gps'], decodeur: ['Décodeur', 'decodeur'], gaindesat: ['GaindéSat-1A', 'gaindesat'], echelles: ['Échelles', 'echelles'], gnomon: ['Gnomon', 'gnomon'], 'vie-1a': ['La vie de GaindéSat-1A', 'vie-1a'] };
  function measures() {
    const out = { etabli: [], carte: [], observer: [], sims: [], tp: [] };
    const et = readJSON('senspacelab.etabli'), E = window.GL_ETABLI;
    if (et && typeof et === 'object') Object.keys(et).forEach(id => { const m = et[id] || {}; out.etabli.push({ id, title: (E && E.byId[id] && strip(E.byId[id].titre)) || id, r: m.r || '', t: iso(m.t), href: 'experience.html?id=' + encodeURIComponent(id) }); });
    const ca = readJSON('senspacelab.carte'), Q = window.GL_ENQUETES;
    const enq = ca && ca.enquetes && typeof ca.enquetes === 'object' ? ca.enquetes : {};
    Object.keys(enq).forEach(id => { const m = enq[id] || {}; const n = (m.mesures || []).length; if (!n && !m.resume) return; const last = (m.mesures || []).reduce((a, x) => Math.max(a, x.t || 0), 0); out.carte.push({ id, title: (Q && Q.byId && Q.byId[id] && strip(Q.byId[id].titre)) || id, r: m.resume || '', n, t: last || null, href: 'enquete.html?id=' + encodeURIComponent(id) }); });
    /* Observer (lot I1) keeps its measures in senspacelab.carte.observer: [{ t, tool, layer, date, text, … }], newest first */
    const TOOL = { regle: 'Règle', surface: 'Surface', pixels: 'Pixels comptés', ndvi: 'NDVI' };
    (ca && Array.isArray(ca.observer) ? ca.observer : []).forEach((m, i) => {
      if (!m || typeof m !== 'object' || !m.text) return;
      const q = [m.layer ? 'couche=' + encodeURIComponent(m.layer) : '', m.date ? 'date=' + encodeURIComponent(m.date) : ''].filter(Boolean).join('&');
      out.observer.push({ id: 'obs' + i, title: TOOL[m.tool] || 'Mesure', r: String(m.text), layer: m.layer || '', date: m.date || '', t: typeof m.t === 'number' ? m.t : iso(m.t), href: 'observer.html' + (q ? '?' + q : '') });
    });
    const pr = readJSON('senspacelab.v1');
    if (pr && pr.done) Object.keys(pr.done).forEach(k => { const [sim, ch] = k.split(':'); const s = SIMS[sim]; out.sims.push({ id: k, title: s ? s[0] : sim, ch, t: iso(pr.done[k]), href: s ? 'sims/' + s[1] + '.html' : null }); });
    /* TP guidés (ui/tp.js): senspacelab.tp.v1 { runs: { 'tp:niv': run } }, titles and score from data/tps.js + core/tp.js */
    const TP = window.GLTP, TD = window.GL_TPS;
    if (TP && TD) {
      let st = null; try { st = TP.parseStore(localStorage.getItem(TP.KEY)); } catch (e) { st = null; }
      if (st) Object.keys(st.runs).forEach(k => {
        const r = st.runs[k], v = TD.variant(r.tp, r.niv), s = TP.statusOf(r);
        if (!v || s === 'nouveau') return;
        const L = TP.LEVELS.find(l => l.id === r.niv), sc = TP.score(v, r);
        out.tp.push({ id: k, title: TD.fr(v.tp.titre), niv: L ? L.label : r.niv, done: s === 'termine', n: r.rows.length, note: sc.note20, step: r.step + 1, steps: v.steps.length, t: iso(r.finished || r.updated), href: 'sims/' + v.tp.sim + '.html?tp=' + r.tp + '&niv=' + r.niv });
      });
    }
    ['etabli', 'carte', 'observer', 'sims', 'tp'].forEach(k => out[k].sort((a, b) => (b.t || 0) - (a.t || 0)));
    return out;
  }

  /* ------------------------------------------------------------------ rows */
  const glyph = s => `<span class="mo-glyph" data-state="${s}" role="img" aria-label="${ETAT[s]}"></span>`;
  function defiRow(id, meta) {
    const d = D.byId[id]; if (!d) return '';
    const s = C.etat(id);
    return `<li class="mo-row-wrap" data-defi="${esc(id)}">
      <button class="mo-row" type="button" aria-expanded="false" data-open-row>${glyph(s)}<span class="mo-row-t">${esc(strip(d.titre))}</span>${C.pinned(id) ? `<svg class="mo-pin" width="14" height="14" role="img" aria-label="épinglé"><use href="#i-pin"/></svg>` : ''}<span class="mo-row-meta">${meta || ''}</span></button>
      <div class="mo-card" hidden></div></li>`;
  }
  function defiMeta(id) {
    const s = C.etat(id), e = C.get(id) || {};
    if (s === 'couleur') return 'maîtrisé ' + rel(e.couleur);
    if (s === 'encre') { const n = C.prochainRappel(id); return !n ? 'compris' : n <= Date.now() ? 'question à faire' : 'question ' + rel(n); }
    if (s === 'crayon') return 'commencé ' + rel(e.debut);
    return '';
  }
  function card(id) {
    const d = D.byId[id], e = C.get(id) || {}, s = C.etat(id);
    const facts = [];
    facts.push(['État', ETAT[s]]);
    if (e.pari != null && e.pari >= 0 && d.pari && d.pari.options && d.pari.options[e.pari]) { facts.push(['Ton pari', `« ${esc(strip(d.pari.options[e.pari][0]))} »`]); facts.push(['Le pari était', e.pariOk ? 'juste' : 'faux : tu as appris quelque chose']); }
    if (e.debut) facts.push(['Commencé', dayFull(e.debut)]);
    if (e.encre) facts.push(['Compris', dayFull(e.encre)]);
    if (e.couleur) facts.push(['Maîtrisé', dayFull(e.couleur)]);
    const r = e.rappels || [];
    if (r.length) facts.push(['Questions', `<span class="mo-trail" aria-hidden="true">${r.map(x => `<i class="${x.ok ? 'ok' : 'ko'}"></i>`).join('')}</span> <span class="sr-only">${r.filter(x => x.ok).length} justes sur ${r.length}</span>`]);
    const next = C.prochainRappel(id);
    if (next) facts.push(['Prochaine question', next <= Date.now() ? 'aujourd’hui' : dayFull(next)]);
    return `${d.notion ? `<p class="mo-card-notion">${esc(strip(d.notion))}</p>` : ''}
      <dl class="mo-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <div class="mo-actions"><a class="btn btn-sm" href="defi.html?id=${encodeURIComponent(id)}">${s === 'vierge' ? 'Faire le défi' : 'Rejouer le défi'}</a>
      <button class="btn btn-line btn-sm" type="button" data-pin="${esc(id)}" data-tip="Épingler" data-keys="e">${ICON('pin')}${C.pinned(id) ? 'Désépingler' : 'Épingler'}</button></div>`;
  }
  const linkRow = (href, inner, meta) => `<li class="mo-row-wrap"><a class="mo-row" href="${esc(href)}">${inner}<span class="mo-row-meta">${meta || ''}</span>${ARROW}</a></li>`;
  function lessonRow(id) {
    const it = itemOf(id), s = C.etat(id), e = C.get(id) || {};
    const meta = s === 'couleur' ? 'maîtrisée ' + rel(e.couleur) : s === 'encre' ? 'terminée ' + rel(e.encre) : s === 'crayon' ? 'commencée ' + rel(e.debut) : '';
    return linkRow(it.href, `${glyph(s)}<span class="mo-row-t">${esc(it.titre)}<small>Leçon${(e.ecran || e.etape) && s === 'crayon' ? ', à reprendre' : ''}</small></span>`, meta);
  }
  const plainRow = (inner, meta) => `<li class="mo-row-wrap"><div class="mo-row">${inner}<span class="mo-row-meta">${meta || ''}</span></div></li>`;
  const group = (title, n, rows) => `<div class="mo-group"><h3 class="mo-group-t">${title}${n != null ? ` <span>${n}</span>` : ''}</h3><ul class="mo-list">${rows}</ul></div>`;
  const empty = (text, href, label) => `<div class="mo-empty"><p>${text}</p>${href ? `<a class="btn btn-line btn-sm" href="${href}">${label}</a>` : ''}</div>`;

  /* ------------------------------------------------------------------ views */
  const answered = {};
  function renderToday() {
    $('[data-today-date]').textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    // Reprendre
    const rows = [];
    const open = window.GLOpenMission ? GLOpenMission.get() : null;
    if (open) rows.push(linkRow(open.href || 'atelier.html', `<span class="status" data-status="${open.kind === 'imagined' ? 'imagined' : 'mine'}">${open.kind === 'imagined' ? 'Projet imaginé' : 'Conçue sur cet appareil'}</span><span class="mo-row-t">${esc(open.name)}${open.variant ? ' · variante ' + esc(open.variant) : ''}<small>Mission ouverte dans l’Atelier${open.verdictLabel ? ' · ' + esc(open.verdictLabel) : ''}</small></span>`, ''));
    const crayon = ids.filter(id => C.etat(id) === 'crayon' && !C.archived([id]).length).sort((a, b) => (C.lastActivity(b) || 0) - (C.lastActivity(a) || 0))[0];
    if (crayon) rows.push(linkRow('defi.html?id=' + encodeURIComponent(crayon), `${glyph('crayon')}<span class="mo-row-t">${esc(strip(D.byId[crayon].titre))}<small>Défi commencé, à finir</small></span>`, rel(C.lastActivity(crayon))));
    const res = window.GLProfile && GLProfile.get('resume');
    if (res && res.url && !/^carnet\.html/.test(res.url) && /^[\w/.-]+\.html([?#][\w=&.%-]*)?$/.test(res.url)) rows.push(linkRow(res.url, `${ICON('back')}<span class="mo-row-t">${esc(res.title || res.url)}<small>Dernière page ouverte</small></span>`, ''));
    $('[data-resume-block]').hidden = !rows.length;
    $('[data-resume]').innerHTML = rows.join('');
    // Recalls due today
    const every = allIds();
    const due = C.aRevoir(every).filter(id => { const it = itemOf(id); return it && it.rappel; }).concat(Object.keys(answered).filter(id => !C.aRevoir(every).includes(id)));
    const box = $('[data-rappels]');
    if (!due.length) {
      const next = C.schedule(every)[0];
      box.innerHTML = empty(next ? `Rien à revoir aujourd’hui. Prochaine question ${rel(next.date)}, sur « ${esc(titleOf(next.id))} ».` : 'Rien à revoir. Termine un défi : ton carnet te reposera une question dans quelques jours, sur une situation nouvelle.', next ? '#a-revoir' : 'cours.html', next ? 'Voir le calendrier des questions' : 'Choisir un défi dans les cours');
      return;
    }
    box.innerHTML = due.map(id => { const it = itemOf(id); if (!it || !it.rappel) return ''; const r = it.rappel, a = answered[id];
      return `<div class="mo-q${a ? ' is-done' : ''}" data-q="${esc(id)}">
        <p class="mo-q-from">${glyph(C.etat(id))}${esc(it.titre)}${it.kind === 'cours' ? ' <small>leçon</small>' : ''}</p><p class="mo-q-q">${esc(strip(r.q))}</p>
        <div class="mo-q-opts">${r.options.map((o, i) => `<button type="button" data-a="${i}"${a ? ' disabled' : ''} class="${a && i === r.ok ? 'ok' : a && a.choice === i ? 'no' : ''}">${esc(strip(o))}</button>`).join('')}</div>
        <p class="mo-q-fb" data-fb>${a ? a.fb : ''}</p></div>`; }).join('');
  }
  function renderSchedule() {
    const list = C.schedule(allIds());
    const box = $('[data-schedule]');
    if (!list.length) { box.innerHTML = empty('Aucune question prévue. Une question revient seulement après un défi compris.', '#defis', 'Voir mes défis'); return; }
    const today = startOfDay(Date.now());
    const buckets = [['Aujourd’hui', x => startOfDay(x.date) <= today], ['Demain', x => startOfDay(x.date) === today + DAY], ['Cette semaine', x => startOfDay(x.date) <= today + 7 * DAY], ['Plus tard', () => true]];
    const used = new Set();
    box.innerHTML = buckets.map(([t, f]) => { const xs = list.filter(x => !used.has(x.id) && f(x)); xs.forEach(x => used.add(x.id)); if (!xs.length) return '';
      return group(t, xs.length, xs.map(x => { const e = C.get(x.id) || {}; const k = (e.rappels || []).filter(r => r.ok).length + 1;
        return x.due ? linkRow('#rappels', `${glyph(C.etat(x.id))}<span class="mo-row-t">${esc(titleOf(x.id))}<small>Question ${Math.min(k, 5)} sur 5</small></span>`, 'à faire maintenant')
          : plainRow(`${glyph(C.etat(x.id))}<span class="mo-row-t">${esc(titleOf(x.id))}<small>Question ${Math.min(k, 5)} sur 5</small></span>`, `<span class="data">${dayLong(x.date)}</span>`); }).join('')); }).join('');
  }
  let showVierge = false;
  function renderDefis() {
    const arch = new Set(C.archived(allIds()));
    const b = C.bilan(ids);
    $('[data-bilan]').innerHTML = `Compris : <b>${b.encre + b.couleur}</b> sur ${ids.length}, dont <b>${b.couleur}</b> maîtrisé${b.couleur > 1 ? 's' : ''}. Commencés : <b>${b.crayon}</b>.`;
    const live = ids.filter(id => !arch.has(id));
    const by = s => live.filter(id => C.etat(id) === s).sort((x, y) => (C.lastActivity(y) || 0) - (C.lastActivity(x) || 0));
    const pinned = live.filter(id => C.pinned(id));
    let html = '';
    if (pinned.length) html += group('Épinglés', pinned.length, pinned.map(id => defiRow(id, defiMeta(id))).join(''));
    const rest = s => by(s).filter(id => !C.pinned(id));
    [['En cours', 'crayon'], ['Compris', 'encre'], ['Maîtrisés', 'couleur']].forEach(([t, s]) => { const xs = rest(s); if (xs.length) html += group(t, xs.length, xs.map(id => defiRow(id, defiMeta(id))).join('')); });
    const v = rest('vierge');
    if (v.length) html += showVierge ? group('Pas encore explorés', v.length, v.map(id => defiRow(id, '')).join(''))
      : `<button class="mo-more" type="button" data-more>Montrer les ${v.length} défis pas encore explorés</button>`;
    const lt = lessonIds().filter(id => C.etat(id) !== 'vierge' && !arch.has(id)).sort((x, y) => (C.lastActivity(y) || 0) - (C.lastActivity(x) || 0));
    if (lt.length) html += group('Leçons', lt.length, lt.map(lessonRow).join(''));
    if (!ids.length) html = empty('La liste des défis n’est pas chargée.', 'cours.html', 'Aller aux cours');
    else if (!b.crayon && !b.encre && !b.couleur && !lt.length) html = empty('Ton carnet est vide. Il se remplit tout seul quand tu fais un défi : tu paries, tu essaies, tu comprends.', 'defi.html?id=' + encodeURIComponent(ids[0]), 'Faire un premier défi') + html;
    $('[data-list]').innerHTML = html;
  }
  function renderMissions() {
    const ms = missions();
    $('[data-missions]').innerHTML = ms.length ? `<ul class="mo-list">${ms.map(m => linkRow(m.href, `<span class="status" data-status="${m.kind === 'imagined' ? 'imagined' : 'mine'}">${m.kind === 'imagined' ? 'Projet imaginé' : 'Conçue sur cet appareil'}</span><span class="mo-row-t">${esc(m.name)}${m.variant ? ' · variante ' + esc(m.variant) : ''}<small>${m.open ? 'Mission ouverte' + (m.verdictLabel ? ' · ' + esc(m.verdictLabel) : '') : m.v1 ? 'Créée avec l’Atelier v6' : 'Dans l’Atelier'}</small></span>`, m.updated ? 'modifiée ' + rel(m.updated) : '')).join('')}</ul>`
      : empty('Aucune mission sur cet appareil. Dans l’Atelier, une mission se conçoit du besoin à l’impact, puis se fait voler.', 'atelier.html', 'Concevoir une mission');
    return ms.length;
  }
  function renderMesures() {
    const m = measures();
    let html = '';
    if (m.etabli.length) html += group('À l’Établi', m.etabli.length, m.etabli.map(x => linkRow(x.href, `${ICON('flask')}<span class="mo-row-t">${esc(x.title)}${x.r ? `<small>${esc(x.r)}</small>` : ''}</span>`, x.t ? rel(x.t) : '')).join(''));
    if (m.carte.length) html += group('Sur les images satellite', m.carte.length, m.carte.map(x => linkRow(x.href, `${ICON('map')}<span class="mo-row-t">${esc(x.title)}<small>${esc(x.r)}${x.n ? ` · ${x.n} mesure${x.n > 1 ? 's' : ''}` : ''}</small></span>`, x.t ? rel(x.t) : '')).join(''));
    if (m.observer.length) html += group('Dans Observer', m.observer.length, m.observer.map(x => linkRow(x.href, `${ICON('map')}<span class="mo-row-t">${esc(x.r)}<small>${esc(x.title)}${x.date ? ' · image du ' + esc(x.date.split('-').reverse().join('/')) : ''}</small></span>`, x.t ? rel(x.t) : '')).join(''));
    if (m.sims.length) html += group('Défis réussis dans les simulations', m.sims.length, m.sims.map(x => (x.href ? linkRow : (a, b, c) => plainRow(b, c))(x.href, `${ICON('check')}<span class="mo-row-t">${esc(x.title)}<small>défi « ${esc(x.ch)} »</small></span>`, x.t ? rel(x.t) : '')).join(''));
    if (m.tp.length) html += group('TP guidés', m.tp.length, m.tp.map(x => linkRow(x.href, `${ICON('flask')}<span class="mo-row-t">${esc(x.title)}<small>${esc(x.niv)} · ${x.done ? 'terminé' : `en cours, étape ${x.step} sur ${x.steps}`} · ${x.n} mesure${x.n > 1 ? 's' : ''}${x.done && x.note != null ? ` · ${String(Math.round(x.note * 10) / 10).replace('.', ',')} / 20` : ''}</small></span>`, x.t ? rel(x.t) : '')).join(''));
    $('[data-mesures]').innerHTML = html || empty('Aucune mesure pour l’instant. À l’Établi, un bâton, une bouteille ou une ficelle suffisent pour mesurer pour de vrai.', 'etabli.html', 'Choisir une expérience');
    return m.etabli.length + m.carte.length + m.observer.length + m.sims.length + m.tp.length;
  }
  const brandMark = () => { const m = document.querySelector('.gl-brand .brand-mark'); return m ? m.outerHTML : ''; };
  function renderAttest() {
    const name = C.profil || (window.GLProfile && GLProfile.get('name')) || '';
    const rows = [];
    allIds().forEach(id => { const e = C.get(id) || {}, s = C.etat(id), t = titleOf(id) + (/^cours:/.test(id) ? ' (leçon)' : ''); if (s === 'couleur') rows.push([t, 'Maîtrisé', e.couleur]); else if (s === 'encre') rows.push([t, 'Compris', e.encre]); });
    const ms = measures(), sims = ms.sims;
    sims.forEach(x => rows.push([x.title + ' (simulation)', 'Défi réussi', x.t]));
    ms.tp.filter(x => x.done).forEach(x => rows.push([`${x.title} (TP guidé, ${x.niv})`, 'TP terminé' + (x.note != null ? ` · ${String(Math.round(x.note * 10) / 10).replace('.', ',')} / 20` : ''), x.t]));
    rows.sort((a, b) => (a[2] || 0) - (b[2] || 0));
    $('[data-attest]').innerHTML = rows.length ? `<article class="mo-attest">
      <p class="gl-print-brand">${brandMark()}<span class="gl-wordmark">SenSpace<span class="gl-wordmark-lab">Lab</span></span></p>
      <h3>Attestation de parcours</h3>
      <p class="mo-attest-who">${name ? `Carnet de <b>${esc(name)}</b>` : 'Carnet partagé de cet appareil'}, au ${dayFull(Date.now())}.</p>
      <table><thead><tr><th scope="col">Défi</th><th scope="col">État</th><th scope="col">Date</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}</td><td>${r[2] ? new Date(r[2]).toLocaleDateString('fr-FR') : '?'}</td></tr>`).join('')}</tbody></table>
      <p class="mo-attest-foot">Établie sur cet appareil par SenSpaceLab, à partir du carnet. « Compris » : la boucle du défi est finie et la question « pourquoi » réussie. « Maîtrisé » : une question sur une situation nouvelle réussie au moins trois jours plus tard. SenSpaceLab est un projet éducatif indépendant, sans lien officiel avec l’ASES ni le programme SENSAT ; cette page n’a pas de valeur officielle.</p>
    </article><div class="mo-attest-actions"><button class="btn btn-sm" type="button" data-print>${ICON('print')}Imprimer</button></div>`
      : empty('Rien à attester pour l’instant. Un défi compris, ou un défi de simulation réussi, apparaîtra ici avec sa date.', 'cours.html', 'Aller aux cours');
    return rows.length;
  }
  function renderArchive() {
    const a = C.archived(allIds());
    $('[data-archive]').innerHTML = a.length ? `<ul class="mo-list">${a.map(id => D.byId[id] ? defiRow(id, 'dernière activité ' + rel(C.lastActivity(id))) : lessonRow(id)).join('')}</ul>` : empty('L’archive est vide.');
    return a.length;
  }
  function renderSettings() {
    const f = $('[data-profil]'); if (document.activeElement !== f.p) f.p.value = C.profil;
    const others = C.profils().filter(p => p !== C.profil);
    $('[data-others]').innerHTML = others.length ? 'Autres carnets sur cet appareil : ' + others.map(p => `<button type="button" data-switch="${esc(p)}">${p ? esc(p) : 'carnet partagé'}</button>`).join('') : '';
    $('[data-code]').value = C.exporter();
    const sys = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('[data-motion-sys]').textContent = 'Ici : ' + (sys ? 'réduit.' : 'complet.');
    paintChoices();
  }
  function paintChoices() {
    if (!window.GLProfile) return;
    const p = GLProfile.get();
    $$('[data-set-depth]', app).forEach(b => b.setAttribute('aria-checked', String(b.dataset.setDepth === p.depth)));
    $$('[data-set-motion]', app).forEach(b => b.setAttribute('aria-checked', String(b.dataset.setMotion === (p.motion || 'system'))));
  }
  function renderWho() {
    const name = C.profil;
    $('[data-who-name]').textContent = name || 'partagé';
    const av = $('[data-who-initial]');
    av.textContent = name ? name.trim().charAt(0).toUpperCase() : '';
    av.classList.toggle('is-shared', !name);
  }
  function setCount(view, n, due) {
    const el = $(`[data-count="${view}"]`); if (!el) return;
    const t = n ? String(n) : '';
    if (el.textContent !== t) { el.textContent = t; if (t && motion()) motion().animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 'd2' }); }
    el.classList.toggle('is-due', !!due);
    el.setAttribute('aria-label', n ? `${n}` : '');
  }
  function renderAll() {
    renderWho(); renderToday(); renderSchedule(); renderDefis();
    const nm = renderMissions(), nme = renderMesures(), na = renderAttest(), nar = renderArchive();
    renderSettings();
    const every = allIds();
    const due = C.aRevoir(every).filter(id => { const it = itemOf(id); return it && it.rappel; }).length;
    setCount('aujourdhui', due, true);
    setCount('a-revoir', C.schedule(every).length);
    const b = C.bilan(every); setCount('defis', b.crayon + b.encre + b.couleur);
    setCount('missions', nm); setCount('mesures', nme); setCount('attestations', na); setCount('archive', nar);
  }

  /* ------------------------------------------------------------------ navigation between views (hash, no reload) */
  let current = null;
  function show(view, opts = {}) {
    view = ALIAS[view] || view;
    if (!VIEWS.includes(view)) view = 'aujourdhui';
    const changed = view !== current;
    current = view;
    $$('[data-view]', app).forEach(s => { s.hidden = s.dataset.view !== view; });
    $$('[data-go]', app).forEach(a => { if (a.dataset.go === view) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    const sec = $(`[data-view="${view}"]`);
    if (changed && !opts.silent) { sec.classList.remove('is-entering'); void sec.offsetWidth; sec.classList.add('is-entering'); }
    const main = $('[data-main]'); if (changed && main.scrollTop) main.scrollTop = 0;
    const link = $(`[data-go="${view}"]`); if (link && link.scrollIntoView && innerWidth < 1024) link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.title = (view === 'aujourdhui' ? 'Moi' : TITLES[view] + ' · Moi') + ' · SenSpaceLab';
    if (opts.focus) { const h = $('h2', sec); h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    if (opts.anchor) { const el = document.getElementById(opts.anchor); if (el && el !== sec) el.scrollIntoView({ block: 'start' }); }
  }
  function fromHash() { const h = decodeURIComponent(location.hash.slice(1)); show(h || 'aujourdhui', { anchor: h === 'rappels' ? 'rappels' : null, silent: !current }); }
  app.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    if (!VIEWS.includes(ALIAS[id] || id)) return;
    e.preventDefault();
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    show(id, { focus: !a.dataset.go, anchor: id === 'rappels' ? 'rappels' : null });
  });
  window.addEventListener('popstate', fromHash);
  window.addEventListener('hashchange', fromHash);

  /* ------------------------------------------------------------------ rows that open into cards (Things), with FLIP */
  function toggleRow(wrap, open) {
    const btn = $('[data-open-row]', wrap), cardEl = $('.mo-card', wrap);
    if (!btn || !cardEl) return;
    const willOpen = open === undefined ? btn.getAttribute('aria-expanded') !== 'true' : open;
    if (willOpen) $$('.mo-row-wrap.is-open', app).forEach(w => { if (w !== wrap) toggleRow(w, false); });
    const list = wrap.parentElement;
    const after = list ? $$('.mo-row-wrap', list).filter(w => w !== wrap && (wrap.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING)) : [];
    const doIt = () => {
      if (willOpen) cardEl.innerHTML = card(wrap.dataset.defi);
      cardEl.hidden = !willOpen; wrap.classList.toggle('is-open', willOpen); btn.setAttribute('aria-expanded', String(willOpen));
      cardEl.classList.toggle('is-in', willOpen);
    };
    if (window.GLFlip) GLFlip.flip(after, doIt, { duration: 320 }); else doIt();
  }
  app.addEventListener('click', e => {
    const row = e.target.closest('[data-open-row]');
    if (row) { toggleRow(row.closest('.mo-row-wrap')); return; }
    const pin = e.target.closest('[data-pin]');
    if (pin) { pinDefi(pin.dataset.pin); return; }
    if (e.target.closest('[data-more]')) { showVierge = true; renderDefis(); return; }
    if (e.target.closest('[data-print]')) { window.print(); return; }
    const sw = e.target.closest('[data-switch]');
    if (sw) { switchTo(sw.dataset.switch); return; }
    const ans = e.target.closest('[data-a]');
    if (ans && !ans.disabled) answer(ans);
  });
  function pinDefi(id) {
    if (!D.byId[id]) return;
    const on = C.pin(id);
    const title = strip(D.byId[id].titre);
    if (window.GLToast) GLToast.show({ title: on ? `« ${title} » épinglé` : `« ${title} » désépinglé`, body: on ? 'Il reste dans ta liste, même sans activité.' : '', state: 'success', undo: () => { C.pin(id, !on); renderAll(); } });
    const wasOpen = !!$(`.mo-row-wrap.is-open[data-defi="${CSS.escape(id)}"]`);
    renderAll();
    const w = $(`[data-view="${current}"] .mo-row-wrap[data-defi="${CSS.escape(id)}"]`);
    if (w && wasOpen) { $('.mo-card', w).innerHTML = card(id); $('.mo-card', w).hidden = false; w.classList.add('is-open'); $('[data-open-row]', w).setAttribute('aria-expanded', 'true'); }
    if (w) $('[data-open-row]', w).focus();
  }

  /* ------------------------------------------------------------------ recall answers: the state glyph changes in place */
  function answer(btn) {
    const q = btn.closest('[data-q]'), id = q.dataset.q, r = itemOf(id).rappel, choice = Number(btn.dataset.a), ok = choice === r.ok;
    if (answered[id]) return;
    const before = C.etat(id);
    const st = C.rappel(id, ok);
    const why = r.explication ? strip(r.explication) : 'La bonne réponse : « ' + strip(r.options[r.ok]) + ' ».';
    const fb = (ok ? (st === 'couleur' ? '<b>Juste, et maîtrisé.</b> ' : '<b>Juste.</b> ') : '<b>Pas tout à fait.</b> On te la reposera demain. ') + esc(why);
    answered[id] = { choice, fb };
    $$('[data-a]', q).forEach(b => { b.disabled = true; if (Number(b.dataset.a) === r.ok) b.classList.add('ok'); });
    if (!ok) btn.classList.add('no');
    const f = $('[data-fb]', q); f.innerHTML = fb; f.classList.add('is-in');
    q.classList.add('is-done');
    const g = $('.mo-q-from .mo-glyph', q);
    if (g && st !== before) { g.dataset.state = st; g.setAttribute('aria-label', ETAT[st]); g.classList.remove('is-changing'); void g.offsetWidth; g.classList.add('is-changing'); }
    // refresh the other views and counters, but leave this card where it is
    renderSchedule(); renderDefis(); renderAttest(); renderArchive();
    const every = allIds();
    setCount('aujourdhui', C.aRevoir(every).filter(x => { const it = itemOf(x); return it && it.rappel; }).length, true); setCount('a-revoir', C.schedule(every).length);
    const b = C.bilan(every); setCount('defis', b.crayon + b.encre + b.couleur);
  }

  /* ------------------------------------------------------------------ profiles (several pupils on one phone) */
  function switchTo(name) {
    const prev = C.profil;
    const n = C.setProfil(name);
    if (window.GLProfile) GLProfile.set('name', n);
    Object.keys(answered).forEach(k => delete answered[k]);
    closeWho();
    renderAll();
    if (window.GLToast && n !== prev) GLToast.show({ title: n ? `Carnet de ${n} ouvert` : 'Carnet partagé ouvert', state: 'success', undo: () => switchTo(prev) });
  }
  const whoBtn = $('[data-who]'), whoMenu = $('[data-who-menu]');
  function fillWho() {
    const cur = C.profil;
    whoMenu.innerHTML = '<div class="gl-menu-label">Carnets de cet appareil</div>' + C.profils().sort((a, b) => a.localeCompare(b, 'fr')).map(p => `<button type="button" role="menuitemradio" aria-checked="${p === cur}" data-switch="${esc(p)}">${p ? esc(p) : 'Carnet partagé'}</button>`).join('')
      + '<div class="gl-menu-sep" role="separator"></div><button type="button" role="menuitem" data-new-carnet>Nouveau carnet…</button>';
  }
  function closeWho() { if (window.GLShell) GLShell.closeMenus(); whoMenu.hidden = true; whoBtn.setAttribute('aria-expanded', 'false'); }
  whoBtn.addEventListener('click', e => { e.stopPropagation(); if (window.GLShell) GLShell.toggleMenu(whoBtn, whoMenu, fillWho); else { fillWho(); whoMenu.hidden = !whoMenu.hidden; } });
  whoMenu.addEventListener('click', e => {
    const sw = e.target.closest('[data-switch]'); if (sw) { e.stopPropagation(); switchTo(sw.dataset.switch); return; }
    if (e.target.closest('[data-new-carnet]')) { closeWho(); show('reglages'); history.replaceState(null, '', '#reglages'); const i = $('[data-profil]').p; i.value = ''; i.focus(); }
  });
  $('[data-profil]').addEventListener('submit', e => { e.preventDefault(); switchTo(e.target.p.value); });

  /* ------------------------------------------------------------------ settings: depth and motion (the shell handles [data-set-*]) */
  if (window.GLProfile) GLProfile.on((k, v) => {
    paintChoices();
    if (k === 'depth' && window.GLToast) GLToast.show({ title: 'Profondeur : ' + { decouverte: 'Découverte', lycee: 'Lycée', ingenieur: 'Ingénieur' }[v], state: 'success' });
    if (k === 'motion' && window.GLToast) GLToast.show({ title: 'Mouvement : ' + { system: 'comme le système', reduced: 'réduit', full: 'complet' }[v], state: 'success' });
    if (k === '*') renderAll();
  });

  /* ------------------------------------------------------------------ export, import, erase (do, then offer to undo) */
  /* Every key the site keeps for the learner: the single list is GLMigrate.USER_KEYS (js/ui/migrate.js, lot Z4).
   * Moi handles the carnets itself (GLCarnet) and keeps the settings (senspacelab.profile.v1) when erasing; the other keys
   * are exported in the file (`device`), restored at import only where this device has nothing, and erased by « Effacer tout ». */
  const KEEP = k => k === 'senspacelab.profile.v1' || k === 'senspacelab.profil' || k === 'senspacelab.carnet' || k.startsWith('senspacelab.carnet.');
  const FALLBACK = ['senspacelab.v1', 'senspacelab.etabli', 'senspacelab.carte', 'senspacelab.cours.v1', 'senspacelab.cours.annales.v1', 'senspacelab.enseignants.plans.v1',
    'senspacelab.veillee', 'senspacelab.observer.pins.v1', 'senspacelab.atelier.ideas.v1', 'senspacelab.studio.v2', 'senspacelab.atelier.v1', 'senspacelab.open.v1',
    'senspacelab.missions.pins.v1', 'senspacelab.missions.filter.v1', 'senspacelab.escale.ville'];
  const M = window.GLMigrate;
  const declared = () => (M && Array.isArray(M.USER_KEYS) ? M.USER_KEYS.filter(u => !u.prefix).map(u => u.key) : FALLBACK).filter(k => !KEEP(k));
  function deviceKeys() {
    if (M && M.userKeys) { try { return M.userKeys(localStorage).filter(k => !KEEP(k)); } catch (e) { /* storage blocked */ } }
    return FALLBACK.filter(k => { try { return localStorage.getItem(k) != null; } catch (e) { return false; } });
  }
  const deviceKeyOk = k => declared().includes(k);
  function deviceData() { const o = {}; deviceKeys().forEach(k => { const v = localStorage.getItem(k); if (v != null) o[k] = readJSON(k) != null ? readJSON(k) : v; }); return o; }
  function deviceExtra() {
    const p = window.GLProfile ? GLProfile.get() : {};
    return { profile: { name: p.name || '', depth: p.depth, motion: p.motion }, progress: readJSON('senspacelab.v1'), etabli: readJSON('senspacelab.etabli'), carte: readJSON('senspacelab.carte'), missions: missions().map(m => ({ id: m.id, name: m.name, kind: m.kind })), device: deviceData() };
  }
  /** Raw values of the device keys and of every carnet, for « Annuler ». */
  function snapshotDevice() { const s = {}; deviceKeys().concat(C.profils().map(p => 'senspacelab.carnet' + (p ? '.' + p : ''))).forEach(k => { s[k] = localStorage.getItem(k); }); return { profil: C.profil, keys: s }; }
  function restoreDevice(snap) {
    Object.keys(snap.keys).forEach(k => { const v = snap.keys[k]; try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* full */ } });
    C.setProfil(snap.profil); renderAll();
  }
  $('[data-export-file]').addEventListener('click', () => {
    const data = C.exportFile(deviceExtra());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `moi-${(C.profil || 'carnet').normalize('NFD').replace(/[^\w-]+/g, '').toLowerCase() || 'carnet'}-${new Date().toISOString().slice(0, 10)}.senspacelab.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    if (window.GLToast) GLToast.show({ title: 'Fichier enregistré', body: a.download, state: 'success' });
  });
  function snapshotAll() { const s = {}; C.profils().forEach(p => { s[p] = localStorage.getItem('senspacelab.carnet' + (p ? '.' + p : '')); }); return { profil: C.profil, carnets: s }; }
  function restoreAll(snap) {
    C.profils().forEach(p => { if (!(p in snap.carnets)) localStorage.removeItem('senspacelab.carnet' + (p ? '.' + p : '')); });
    Object.keys(snap.carnets).forEach(p => { const v = snap.carnets[p]; const k = 'senspacelab.carnet' + (p ? '.' + p : ''); if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); });
    C.setProfil(snap.profil); renderAll();
  }
  $('[data-import-file]').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const snap = snapshotAll(), dsnap = snapshotDevice();
      const r = C.importFile(String(rd.result));
      e.target.value = '';
      let added = 0;
      if (r) { try { const f = JSON.parse(String(rd.result)); const dv = f && f.device && typeof f.device === 'object' ? f.device : {};
        Object.keys(dv).forEach(k0 => { const k = k0.replace(/^gaindelab\./, 'senspacelab.'), v0 = dv[k0];   /* legacy name: files saved before 7/12/2026 */
          if (!deviceKeyOk(k) || localStorage.getItem(k) != null || v0 == null) return; localStorage.setItem(k, typeof v0 === 'string' ? v0 : JSON.stringify(v0)); added++; }); } catch (err) { /* carnets only */ } }
      if (!r) { if (window.GLToast) GLToast.show({ title: 'Ce fichier n’est pas un fichier de Moi', body: 'On attend un fichier .senspacelab.json enregistré ici.', state: 'error' }); return; }
      renderAll();
      if (window.GLToast) GLToast.show({ title: `Fichier importé : ${r.carnets} carnet${r.carnets > 1 ? 's' : ''}`, body: 'Rien n’est perdu : on a gardé ce qui était le plus avancé.' + (added ? ` Données ajoutées : ${added}.` : ''), state: 'success', undo: () => { restoreDevice(dsnap); restoreAll(snap); } });
    };
    rd.readAsText(file);
  });
  $('[data-import]').addEventListener('submit', e => {
    e.preventDefault();
    const snap = C.snapshot();
    const ok = C.importer(e.target.c.value);
    if (!ok) { if (window.GLToast) GLToast.show({ title: 'Ce code n’est pas valable', body: 'Un code de carnet commence par GL1-.', state: 'error' }); return; }
    e.target.c.value = '';
    renderAll();
    if (window.GLToast) GLToast.show({ title: 'Carnet importé', body: 'Fusionné avec celui-ci, sans rien perdre.', state: 'success', undo: () => { C.restore(snap); renderAll(); } });
  });
  $('[data-copy]').addEventListener('click', () => {
    const t = $('[data-code]');
    const done = () => { if (window.GLToast) GLToast.show({ title: 'Code copié', state: 'success' }); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, () => { t.select(); document.execCommand('copy'); done(); });
    else { t.select(); document.execCommand('copy'); done(); }
  });
  $('[data-reset-all]').addEventListener('click', () => {
    const snap = snapshotDevice();
    Object.keys(snap.keys).forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* blocked */ } });
    C.setProfil(''); C.effacer();
    Object.keys(answered).forEach(k => delete answered[k]);
    renderAll();
    if (window.GLToast) GLToast.show({ title: 'Tout est effacé de cet appareil', body: 'Carnets, missions, leçons, mesures et épingles.', state: 'info', undo: () => restoreDevice(snap), duration: 9000 });
  });
  $('[data-reset]').addEventListener('click', () => {
    const snap = C.effacer();
    Object.keys(answered).forEach(k => delete answered[k]);
    renderAll();
    if (window.GLToast) GLToast.show({ title: 'Carnet effacé', body: C.profil ? 'Carnet de ' + C.profil : 'Carnet partagé', state: 'info', undo: () => { C.restore(snap); renderAll(); }, duration: 9000 });
  });

  /* ------------------------------------------------------------------ keyboard */
  const rowsOfView = () => $$(`[data-view="${current}"] .mo-row, [data-view="${current}"] .mo-q-opts button:not(:disabled)`, app).filter(r => r.offsetParent);
  function move(step) {
    const rows = rowsOfView(); if (!rows.length) return;
    const i = rows.indexOf(document.activeElement);
    const next = rows[i < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + step))];
    next.focus(); next.scrollIntoView({ block: 'nearest' });
  }
  app.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!e.target.closest('.mo-row, .mo-q-opts, .mo-link')) return; e.preventDefault(); if (e.target.closest('.mo-link')) { const ls = $$('.mo-link', app); const i = ls.indexOf(e.target.closest('.mo-link')); ls[(i + (e.key === 'ArrowDown' ? 1 : -1) + ls.length) % ls.length].focus(); } else move(e.key === 'ArrowDown' ? 1 : -1); }
    if (e.key === 'Escape') { const w = $('.mo-row-wrap.is-open', app); if (w) { e.preventDefault(); toggleRow(w, false); $('[data-open-row]', w).focus(); } }
  });
  const focusedDefi = () => { const w = document.activeElement && document.activeElement.closest && document.activeElement.closest('[data-defi]'); return w ? w.dataset.defi : null; };
  if (window.GLCommands) {
    VIEWS.forEach((v, i) => GLCommands.register({ id: 'moi.view.' + v, title: 'Moi : ' + TITLES[v], group: 'Aller à', shortcut: String(i + 1), keywords: 'moi carnet ' + TITLES[v], run: () => { history.pushState(null, '', '#' + v); show(v, { focus: true }); } }));
    GLCommands.register({ id: 'moi.next', title: 'Ligne suivante', group: 'Actions', shortcut: 'j', keywords: 'moi bas', run: () => move(1) });
    GLCommands.register({ id: 'moi.prev', title: 'Ligne précédente', group: 'Actions', shortcut: 'k', keywords: 'moi haut', run: () => move(-1) });
    GLCommands.register({ id: 'moi.pin', title: 'Épingler le défi choisi', group: 'Actions', shortcut: 'e', keywords: 'moi épingler garder archive', when: () => !!focusedDefi(), run: () => pinDefi(focusedDefi()) });
    GLCommands.register({ id: 'moi.export', title: 'Moi : enregistrer le fichier .senspacelab.json', group: 'Actions', keywords: 'export sauvegarde carnet fichier', run: () => $('[data-export-file]').click() });
  }

  C.on(() => { if (!document.hidden) { renderWho(); } });
  window.addEventListener('storage', e => { if (e.key && /^senspacelab\.(carnet|profil|v1|etabli|carte|studio|atelier|open|cours)/.test(e.key)) renderAll(); });
  renderAll();
  fromHash();
})();
