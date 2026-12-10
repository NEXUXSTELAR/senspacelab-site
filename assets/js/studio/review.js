/* SenSpaceLab v7 — revue de mission A4 of the Atelier (lot F3). docs/11_refonte_v7.md §5.2, R5 §8.6.
 * Action 'review' (Maj R): one printable format for a pupil and for an agency: cover, need, verification matrix (GLReq),
 * architecture, simulation results, lifetime, hypotheses (H), Journal de bord, methods and independence notice.
 * Printed by the browser (window.print, « Enregistrer en PDF »): @media print in studio-panels.css shows only the review.
 * window.GLStudioReview: { matrix(ctx, sim), open(ctx), html(ctx) }.
 */
(function (root) {
  'use strict';
  const F = () => root.GLStudioFlight;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KIND_LABEL = { imagined: 'Projet imaginé', reconstruction: 'Reconstitution à partir d’informations publiques', announced: 'Annoncé', student: 'Conçue sur cet appareil' };
  const KIND_STATUS = { imagined: 'imagined', reconstruction: 'recon', announced: 'announced', student: 'mine' };
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const longDate = d => d.getDate() + (d.getDate() === 1 ? 'er' : '') + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();

  function evaluation(ctx) { try { return ctx.evaluate ? ctx.evaluate() : null; } catch (e) { return null; } }

  /** Verification matrix: requirements of the file (GLReq) against the static evaluation and the simulation summary. */
  function matrix(ctx, sim) {
    const doc = ctx.doc() || {}, ev = evaluation(ctx) || {}, R = root.GLReq;
    const s = sim && sim.summary ? sim.summary() : null;
    const simM = R && s ? R.metricsFrom({ sim: s }) : {};
    const metrics = Object.assign({}, simM, ev.metrics || {});
    const reqs = Array.isArray(doc.requirements) ? doc.requirements.filter(r => r && (r.metric || r.check)) : [];
    if (R && reqs.length) {
      const rows = R.vcrm(reqs, metrics);
      const ver = R.evaluate(reqs, metrics);
      return { rows, counts: ver.counts, verdict: ver.verdict, from: 'GLReq.vcrm' };
    }
    // no requirement in the file: the checks of the shell's evaluation
    const rows = (ev.checks || []).map(c => ({ id: c.id, text: c.label, method: 'analyse', target: null, unit: '', op: '', value: c.value, margin: c.margin, status: c.status, label: (R && R.STATUS_LABEL[c.status]) || c.status, proof: 'ctx.evaluate' }));
    const counts = { ok: 0, warn: 0, ko: 0, na: 0 }; rows.forEach(r => { counts[r.status] = (counts[r.status] || 0) + 1; });
    return { rows, counts, verdict: counts.ko ? 'ko' : counts.warn ? 'warn' : 'ok', from: 'ctx.evaluate' };
  }

  function fmtVal(x, dec) {
    if (x == null) return '–';
    if (typeof x === 'number') return F().fr(x, dec != null ? dec : Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2);
    return esc(x);
  }
  function svgSeries(sim, key, color, label, unit, factor = 1, dec = 1) {
    const ch = sim.channels(); if (!ch || !ch.n) return '';
    const raw = key === 'temp' ? sim.temperature() : ch[key]; if (!raw) return '';
    const W = 600, H = 64, n = ch.n, arr = Array.from(raw, x => x * factor);
    let lo = Infinity, hi = -Infinity; for (let k = 0; k < n; k++) { lo = Math.min(lo, arr[k]); hi = Math.max(hi, arr[k]); }
    const vmin = lo, vmax = hi;
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const step = Math.max(1, Math.floor(n / 600));
    let d = '';
    for (let k = 0; k < n; k += step) d += (k ? 'L' : 'M') + (k / (n - 1) * W).toFixed(1) + ' ' + (H - 4 - (arr[k] - lo) / (hi - lo) * (H - 8)).toFixed(1);
    const days = sim.days;
    let ticks = ''; for (let j = 1; j < days; j++) ticks += '<line x1="' + (j / days * W) + '" x2="' + (j / days * W) + '" y1="0" y2="' + H + '" stroke="#DAD7CF" stroke-width="1"/>';
    return '<figure class="rv-fig"><svg viewBox="0 0 ' + W + ' ' + H + '" width="600" height="64" role="img" aria-label="' + esc(label) + '">'
      + '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none" stroke="#DAD7CF"/>' + ticks
      + '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.4"/></svg>'
      + '<figcaption>' + esc(label) + ' : de ' + fmtVal(vmin, dec) + ' à ' + fmtVal(vmax, dec) + ' ' + esc(unit) + ' sur ' + days + ' j (échelle ajustée)</figcaption></figure>';
  }

  function html(ctx) {
    const sim = F().of(ctx);
    sim.finishNow();
    const doc = ctx.doc() || {}, v = (ctx.v && ctx.v()) || {}, variant = ctx.variant ? ctx.variant() : 'A';
    const kind = doc.kind || 'student', mx = matrix(ctx, sim), s = sim.summary() || {};
    const C = (t, fn, test) => F().markC(t, fn, test ? { test } : null);
    const VERD = { ok: 'La mission tient', warn: 'La mission tient, avec des limites', ko: 'La mission ne tient pas' };
    const today = new Date();
    const status = KIND_STATUS[kind] || 'mine';
    const name = doc.name || v.name || 'Mission sans nom';
    const need = doc.need || {};
    const needText = typeof need === 'string' ? need : need.text || v.goal || '';
    // architecture rows (values of the file: S, C or H through GLStudioModel.provenanceOf when present)
    const prov = p => { try { return root.GLStudioModel && root.GLStudioModel.provenanceOf ? root.GLStudioModel.provenanceOf(doc, 'variants.' + variant + '.' + p) : null; } catch (e) { return null; } };
    const valCell = (p, text) => { const pv = prov(p); const k = pv && pv.kind; return k ? '<span class="gl-val" data-mark="' + k + '">' + text + '<sup class="gl-mark">' + k + '</sup></span>' : text; };
    const G = F().getPath;
    const archi = [
      ['Altitude', 'orbit.hKm', x => fmtVal(x, 0) + ' km'], ['Orbite héliosynchrone', 'orbit.sso', x => (x ? 'oui' : 'non')],
      ['Inclinaison', 'orbit.incDeg', x => fmtVal(x, 2) + '°', true], ['Format', 'platform.size', x => esc(x)], ['Format', 'size', x => esc(x)],
      ['Charge utile', 'payload.type', x => esc(x)], ['Débit descendant', 'comm.down.rb', x => fmtVal(x, 0) + ' bit/s'], ['Débit descendant', 'radio.rb', x => fmtVal(x, 0) + ' bit/s'],
      ['Puissance rayonnée (PIRE)', 'radio.eirpW', x => fmtVal(x, 2) + ' W'], ['Batterie', 'platform.battery.capacityWh', x => fmtVal(x, 1) + ' Wh'],
    ].filter(r => G(v, r[1]) !== undefined && !(r[3] && G(v, r[1]) == null)).map(r => '<tr><th scope="row">' + r[0] + '</th><td>' + valCell(r[1], r[2](G(v, r[1]))) + '</td></tr>').join('');
    const names = sim.names();
    const stations = Object.keys(names).map(k => names[k]).join(', ') || '–';
    // simulation results
    const res = [
      ['Contacts par jour', C(fmtVal(s.contactsPerDay, 1), 'GLMissionSim.summary')],
      ['Minutes de contact par jour', C(fmtVal(s.contactMinPerDay, 1) + ' min', 'GLMissionSim.summary')],
      ['Attente maximale entre deux contacts', C(fmtVal(s.maxGapH, 1) + ' h', 'GLMissionSim.summary')],
      ['État de charge minimal', C(fmtVal(s.socMinPct, 0) + ' %', 'GLMissionSim.summary')],
      ['Marge d’énergie sur la fenêtre', C(isFinite(s.energyMarginPct) ? fmtVal(s.energyMarginPct, 0) + ' %' : '–', 'GLMissionSim.summary')],
      ['Données descendues par jour', C(fmtVal(s.dataDownPerDayMB * 1000, 1) + ' ko', 'GLMissionSim.summary')],
      ['Données perdues', C(fmtVal(s.dataLostMB * 1000, 1) + ' ko', 'GLMissionSim.summary')],
      ['Passages dans l’ombre', C(fmtVal(s.eclipses, 0), 'GLMissionSim.summary')],
      ['Disponibilité (hors survie et déploiement)', C(fmtVal(s.availabilityPct, 1) + ' %', 'GLMissionSim.summary')],
    ].map(r => '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('');
    const T = sim.thermal;
    // lifetime
    let lifeHtml = '<p>Moteur de durée de vie absent.</p>';
    const L = root.GLLifetime, h = G(v, 'orbit.hKm');
    if (L && h) {
      const sc = L.SCENARIOS.fort, dec = L.decay({ h0Km: h, solar: { f107: sc.f107, ap: sc.ap }, maxDays: 36500 });
      const days = dec.reentryDay;
      lifeHtml = '<p>Depuis ' + fmtVal(h, 0) + ' km, avec le scénario ' + F().markH('« ' + sc.label + ' »', 'scénario de GLLifetime.SCENARIOS') + ' (F10.7 = ' + sc.f107 + ', Ap = ' + sc.ap + ') : '
        + (days != null ? 'rentrée après environ ' + C(fmtVal(days, 0) + ' jours', 'GLLifetime.decay', 'tests/unit/lifetime.test.js') + ' (± ' + fmtVal(dec.uncertaintyDays, 0) + ' j, incertitude du modèle de 10 %).' : 'pas de rentrée calculée en 100 ans.')
        + (dec.outOfDomain ? ' L’altitude dépasse le domaine du modèle (180 à 500 km) : valeur extrapolée, à lire comme un ordre de grandeur.' : '') + '</p>';
    }
    // logbook
    let book = null;
    if (root.GLLogbook) { try { book = root.GLLogbook.write(sim.events(), { t0: sim.t0, names, days: sim.days, summary: s }); } catch (e) { book = null; } }
    const bookHtml = book ? book.days.map(d => '<h4>' + esc(d.title) + '</h4><ul>' + d.entries.map(e => '<li>' + esc(e.text) + '</li>').join('') + '</ul>').join('') + (book.closing.length ? '<p>' + book.closing.map(esc).join(' ') + '</p>' : '') : '<p>Journal indisponible.</p>';
    const hyp = sim.assumptions().map(a => '<tr><th scope="row">' + esc(a.label) + '</th><td>' + F().markH(fmtVal(a.value), 'hypothèse par défaut de la simulation') + '</td></tr>').join('');
    const faults = sim.faults.length ? sim.faults.map(f => esc((root.GLMissionSim.FAULTS[f.id] || f.id)) + ' à ' + fmtVal(f.atH, 1) + ' h').join(' ; ') : 'aucune';
    const mrows = mx.rows.map(r => '<tr data-status="' + r.status + '"><td>' + esc(r.id) + '</td><td>' + esc(r.text) + '</td><td>' + esc(r.method || '') + '</td><td class="num">' + (r.target != null ? esc(({ '<=': '≤', '>=': '≥' })[r.op] || r.op || '') + ' ' + fmtVal(r.target) + ' ' + esc(r.unit || '') : '–') + '</td><td class="num">' + (r.value != null ? fmtVal(r.value) + ' ' + esc(r.unit || '') : '–') + '</td><td class="num">' + (r.margin != null ? fmtVal(r.margin * 100, 0) + ' %' : '–') + '</td><td><span class="rv-st" data-st="' + r.status + '">' + esc(r.label) + '</span></td><td class="rv-proof">' + esc(r.proof || '') + '</td></tr>').join('');
    const pg = (n, body) => '<section class="rv-page" aria-label="Page ' + n + '">' + body + '<footer class="rv-foot"><span>' + esc(name) + ' · variante ' + esc(variant) + ' · revue de mission</span><span>SenSpaceLab · projet indépendant, sans lien officiel avec l’ASES ni SENSAT</span><span>page ' + n + '</span></footer></section>';

    return pg(1, '<header class="rv-cover"><p class="rv-kicker">Revue de mission</p><h2 class="rv-title">' + esc(name) + '</h2>'
        + '<p class="rv-meta"><span class="status" data-status="' + status + '">' + esc(doc.label || KIND_LABEL[kind] || 'Conçue sur cet appareil') + '</span> Variante ' + esc(variant) + ' · éditée le ' + longDate(today) + (doc.author ? ' · ' + esc(doc.author) : '') + '</p>'
        + '<p class="rv-verdict" data-verdict="' + mx.verdict + '">' + VERD[mx.verdict] + ' : ' + mx.counts.ok + ' tenue' + (mx.counts.ok > 1 ? 's' : '') + ', ' + mx.counts.warn + ' limite' + (mx.counts.warn > 1 ? 's' : '') + ', ' + mx.counts.ko + ' échec' + (mx.counts.ko > 1 ? 's' : '') + (mx.counts.na ? ', ' + mx.counts.na + ' non vérifiable' + (mx.counts.na > 1 ? 's' : '') : '') + '.</p></header>'
        + '<h3>1. Le besoin</h3><p>' + (needText ? esc(needText) : 'Besoin non décrit dans le dossier.') + (need.who ? ' Pour : ' + esc(need.who) + '.' : '') + '</p>'
        + '<h3>2. Matrice de vérification</h3><p class="rv-small">Chaque exigence est vérifiée par un moteur testé (colonne « preuve ») : calcul statique de l’Atelier et simulation de ' + sim.days + ' jour' + (sim.days > 1 ? 's' : '') + ', graine ' + sim.seed + '. Limite : marge inférieure à 10 %.</p>'
        + '<table class="rv-table rv-matrix"><thead><tr><th scope="col">Id</th><th scope="col">Exigence</th><th scope="col">Méthode</th><th scope="col">Cible</th><th scope="col">Valeur</th><th scope="col">Marge</th><th scope="col">Statut</th><th scope="col">Preuve</th></tr></thead><tbody>' + (mrows || '<tr><td colspan="8">Aucune exigence vérifiable dans le dossier.</td></tr>') + '</tbody></table>'
        + '<h3>3. Architecture</h3><table class="rv-table rv-kv"><tbody>' + archi + '<tr><th scope="row">Stations sol</th><td>' + esc(stations) + '</td></tr></tbody></table>')
      + pg(2, '<h3>4. Résultats de la simulation</h3><p class="rv-small">Fenêtre de vol du ' + F().fmtDate(sim.t0, false) + ', ' + sim.days + ' jour' + (sim.days > 1 ? 's' : '') + ' au pas de 10 s (GLMissionSim), graine ' + sim.seed + ' ; pannes injectées : ' + faults + ((G(v, 'orbit.nSat') || 1) > 1 ? ' ; la simulation fait voler un satellite de la constellation de ' + G(v, 'orbit.nSat') + ', la matrice de vérification compte toute la constellation' : '') + (sim.override ? ' ; altitude ' + fmtVal(sim.override.hKm, 0) + ' km au jour ' + Math.round(sim.override.day || 0) + ' du modèle de durée de vie' : '') + '.</p>'
        + '<table class="rv-table rv-kv"><tbody>' + res + '</tbody></table>'
        + svgSeries(sim, 'soc', '#2F6B3A', 'État de charge', '%', 1, 0) + svgSeries(sim, 'data', '#1D377B', 'Données à bord', 'ko', 1000, 1)
        + (T ? svgSeries(sim, 'temp', '#A51D2B', 'Température d’un nœud (hypothèses H)', '°C', 1, 0) : '')
        + '<h3>5. Durée de vie et rentrée</h3>' + lifeHtml)
      + pg(3, '<h3>6. Journal de bord</h3><div class="rv-book">' + bookHtml + '</div>'
        + '<h3>7. Hypothèses (H)</h3><p class="rv-small">Valeurs que le dossier ne donne pas : la simulation prend ces valeurs par défaut. À remplacer par des valeurs sourcées.</p><table class="rv-table rv-kv"><tbody>' + hyp + '</tbody></table>'
        + '<h3>8. Méthodes et sources</h3><p class="rv-small">Moteurs : GLMissionSim (simulation de vol, tests/unit/missionsim.test.js), GLReq (exigences, tests/unit/requirements.test.js), GLLifetime (durée de vie, formules du service australien de météo de l’espace, tests/unit/lifetime.test.js), GLThermal (un nœud, tests/unit/thermal.test.js). Chaque moteur a sa fiche sur la page Méthode du site, avec formules, domaine de validité et sources. Marques : S source, C calcul, H hypothèse.</p>'
        + '<p class="rv-small">SenSpaceLab est un projet éducatif indépendant, sans lien officiel avec l’Agence sénégalaise d’études spatiales (ASES) ni avec SENSAT. ' + (kind === 'imagined' ? 'Cette mission est un projet imaginé.' : kind === 'student' ? 'Cette mission a été conçue sur cet appareil.' : '') + '</p>');
  }

  function open(ctx) {
    const sim = F().of(ctx);
    const wasRunning = sim.running; if (wasRunning) sim.pause();
    const d = F().dialog({ title: 'Revue de mission', className: 'sp-review', onClose: () => document.documentElement.classList.remove('sp-review-open') });
    document.documentElement.classList.add('sp-review-open');
    d.actions.innerHTML = '<button class="btn btn-sm" type="button" data-print>Imprimer ou enregistrer en PDF</button>';
    d.actions.querySelector('[data-print]').addEventListener('click', () => root.print());
    d.body.innerHTML = '<p class="sp-note">Calcul de la revue…</p>';
    F().later(() => { d.body.innerHTML = '<div class="rv-doc">' + html(ctx) + '</div>'; });
    return d;
  }

  root.GLStudioReview = { matrix, html, open };
  const ST = root.GLStudio;
  if (ST && typeof ST.registerAction === 'function') ST.registerAction('review', { label: 'Revue de mission', key: 'shift+r', run(ctx) { open(ctx); } });
})(typeof self !== 'undefined' ? self : this);
