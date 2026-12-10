/* SenSpaceLab v7 — console of the Atelier (lot F3). docs/11_refonte_v7.md §5.2, R5 §8.5.
 * Panel 'console': events of the flight (filters, search, a line seeks the chronologie) and, in Ingénieur mode, typed
 * commands: set orbit.hKm 520 · fault tx-off at 12h · goto 2027-03-21 · export csv passes · run 3d · help…
 * window.GLStudioConsole.parse(line) is pure (unit-testable); exec(line, ctx) acts through ctx.set and ctx.sim.
 */
(function (root) {
  'use strict';
  const F = () => root.GLStudioFlight;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DAY = 86400000;
  let uid = 0;

  const HELP = [
    ['set <chemin> <valeur>', 'règle un paramètre de la variante (annulable), ex. set orbit.hKm 520'],
    ['fault <panne> at <durée>', 'injecte une panne, ex. fault tx-off at 12h ; fault clear ; fault list'],
    ['goto <date ou durée>', 'va à une date (2027-03-21, 2027-03-21T06:00) ou à un instant du vol (12h, J+2)'],
    ['run <n>d', 'fait voler n jours (1 à 14), ex. run 3d'],
    ['speed <x>', 'vitesse de lecture : 1, 10, 60, 600, 3600 ou 86400'],
    ['seed <n>', 'change la graine du hasard (pannes tirées, stations indisponibles)'],
    ['scale vol|vie', 'échelle de temps'],
    ['export csv passes|events|channels|matrix', 'télécharge un fichier CSV (séparateur point-virgule)'],
    ['clear', 'efface la sortie de la console'],
    ['help', 'cette aide'],
  ];

  /** Duration « 12h », « 90min », « 2d », « J+2 », « 1.5h » -> hours, or null. */
  function hours(s) {
    if (!s) return null;
    let m = /^j\+(\d+(?:[.,]\d+)?)$/i.exec(s); if (m) return parseFloat(m[1].replace(',', '.')) * 24;
    m = /^(\d+(?:[.,]\d+)?)\s*(h|min|m|d|j|s)?$/i.exec(s);
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.')), u = (m[2] || 'h').toLowerCase();
    return u === 'h' ? v : u === 'min' || u === 'm' ? v / 60 : u === 's' ? v / 3600 : v * 24;
  }
  function value(s) {
    if (s === 'true' || s === 'vrai' || s === 'oui') return true;
    if (s === 'false' || s === 'faux' || s === 'non') return false;
    const n = Number(String(s).replace(',', '.'));
    return isFinite(n) && s !== '' ? n : s;
  }
  /** Pure parse: -> { cmd, …args } or { error }. */
  function parse(line) {
    const parts = String(line || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return { cmd: 'noop' };
    const [c, ...a] = parts, cmd = c.toLowerCase();
    switch (cmd) {
      case 'help': case 'aide': case '?': return { cmd: 'help' };
      case 'clear': return { cmd: 'clear' };
      case 'set': {
        if (a.length < 2) return { error: 'Il faut un chemin et une valeur : set orbit.hKm 520' };
        if (!/^[A-Za-z][\w]*(\.[\w]+)*$/.test(a[0])) return { error: 'Chemin illisible : ' + a[0] };
        return { cmd: 'set', path: a[0].replace(/^variants\.[A-D]\./, ''), value: value(a.slice(1).join(' ')) };
      }
      case 'fault': case 'panne': {
        if (!a.length || a[0] === 'list') return { cmd: 'fault-list' };
        if (a[0] === 'clear') return { cmd: 'fault-clear' };
        const id = a[0];
        let atH = 0, durH = null, random = false;
        for (let k = 1; k < a.length; k++) {
          if (a[k] === 'at' && a[k + 1]) { atH = hours(a[++k]); if (atH == null) return { error: 'Instant illisible : ' + a[k] }; }
          else if (a[k] === 'for' && a[k + 1]) { durH = hours(a[++k]); if (durH == null) return { error: 'Durée illisible : ' + a[k] }; }
          else if (a[k] === 'random') random = true;
          else return { error: 'Mot inattendu : ' + a[k] + ' (fault tx-off at 12h for 6h)' };
        }
        return { cmd: 'fault', id, atH, durH, random };
      }
      case 'goto': case 'aller': {
        if (!a[0]) return { error: 'Il faut une date : goto 2027-03-21' };
        const h = hours(a[0]);
        if (h != null && !/^\d{4}-/.test(a[0])) return { cmd: 'goto', atH: h };
        const iso = /^\d{4}-\d{2}-\d{2}$/.test(a[0]) ? a[0] + 'T00:00:00Z' : /Z$|[+-]\d\d:?\d\d$/.test(a[0]) ? a[0] : a[0] + 'Z';
        const ms = Date.parse(iso);
        if (!isFinite(ms)) return { error: 'Date illisible : ' + a[0] + ' (format AAAA-MM-JJ)' };
        return { cmd: 'goto', ms };
      }
      case 'run': {
        const m = /^(\d+)\s*[dj]?$/i.exec(a[0] || '1');
        if (!m) return { error: 'Durée illisible : run 3d' };
        return { cmd: 'run', days: Math.max(1, Math.min(14, +m[1])) };
      }
      case 'speed': case 'vitesse': return { cmd: 'speed', value: Number(String(a[0] || '').replace(/[×x\s]/g, '')) };
      case 'seed': case 'graine': { const n = parseInt(a[0], 10); return isFinite(n) ? { cmd: 'seed', value: n } : { error: 'Graine illisible' }; }
      case 'scale': case 'echelle': case 'échelle': return /^(vol|vie)$/.test(a[0] || '') ? { cmd: 'scale', value: a[0] } : { error: 'scale vol ou scale vie' };
      case 'export': {
        const what = (a[0] === 'csv' ? a[1] : a[0]) || '';
        if (!/^(passes|events|channels|matrix)$/.test(what)) return { error: 'export csv passes, events, channels ou matrix' };
        return { cmd: 'export', what };
      }
      case 'play': return { cmd: 'play' };
      case 'pause': return { cmd: 'pause' };
      default: return { error: 'Commande inconnue : ' + cmd + '. Tape help.' };
    }
  }

  /* ------------------------------------------------------------ CSV (French: semicolon, decimal comma) */
  const cell = x => x == null ? '' : typeof x === 'number' ? String(Math.round(x * 1000) / 1000).replace('.', ',') : /[;"\n]/.test(String(x)) ? '"' + String(x).replace(/"/g, '""') + '"' : String(x);
  const iso = t => new Date(t).toISOString().replace('.000Z', 'Z');
  function csv(sim, what, ctx) {
    const head = '# SenSpaceLab, Atelier — simulation GLMissionSim, graine ' + sim.seed + ', pas de 10 s ; valeurs calculées (C), hypothèses listées dans la revue\n';
    if (what === 'passes') {
      const names = sim.names();
      return head + ['debut_utc;fin_utc;station;duree_min;elevation_max_deg;ecoute']
        .concat(sim.intervals().map(p => [iso(p.start), iso(p.end), names[p.station] || p.station, (p.end - p.start) / 60000, p.maxEl, p.up ? 'oui' : 'non'].map(cell).join(';'))).join('\n');
    }
    if (what === 'events') return head + ['instant_utc;type;message'].concat(sim.events().map(e => [iso(e.t), e.type, e.msg].map(cell).join(';'))).join('\n');
    if (what === 'channels') {
      const ch = sim.channels(), T = sim.temperature(), MODES = root.GLMissionSim.MODES, rows = ['instant_utc;au_soleil;contact;etat_de_charge_pct;donnees_a_bord_mo;temperature_c_H;mode;lat;lon'];
      for (let k = 0; k < ch.n; k++) rows.push([iso(ch.t[k]), ch.sunlit[k], ch.contact[k], ch.soc[k], ch.data[k], T ? T[k] : null, MODES[ch.mode[k]], ch.lat[k], ch.lon[k]].map(cell).join(';'));
      return head + rows.join('\n');
    }
    if (what === 'matrix') {
      const R = root.GLStudioReview;
      if (R && R.matrix) { const m = R.matrix(ctx, sim); return head + (root.GLReq ? root.GLReq.toCSV(m.rows) : ''); }
      return head;
    }
    return head;
  }

  /** Execute a parsed command: -> { ok, text } (text is shown in the console). */
  function exec(line, ctx) {
    const p = parse(line), sim = F() ? F().of(ctx) : null;
    if (p.error) return { ok: false, text: p.error };
    switch (p.cmd) {
      case 'noop': return { ok: true, text: '' };
      case 'help': return { ok: true, help: true, text: HELP.map(h => h[0] + ' — ' + h[1]).join('\n') };
      case 'clear': return { ok: true, clear: true, text: '' };
      case 'set': {
        const v = ctx.v ? ctx.v() : null;
        if (!v) return { ok: false, text: 'Aucune variante ouverte.' };
        // bounds and known paths: GLStudioModel.applyQuery when it is there, else the path must exist in the variant
        if (root.GLStudioModel && typeof root.GLStudioModel.applyQuery === 'function') {
          try { root.GLStudioModel.applyQuery(p.path + ':' + p.value); } catch (e) { return { ok: false, text: 'Refusé : ' + (e.message || e) }; }
        } else {
          const cur = F().getPath(v, p.path);
          if (cur === undefined) return { ok: false, text: 'Chemin inconnu dans la variante : ' + p.path };
          if (typeof cur === 'number' && typeof p.value !== 'number') return { ok: false, text: 'Valeur numérique attendue pour ' + p.path };
        }
        const before = F().getPath(v, p.path);
        ctx.set(p.path, p.value, p.path + ' ' + p.value + ' (console)');
        return { ok: true, text: p.path + ' : ' + JSON.stringify(before) + ' → ' + JSON.stringify(p.value) + ' (Ctrl Z annule)' };
      }
      case 'fault-list': {
        const FA = root.GLMissionSim ? root.GLMissionSim.FAULTS : {};
        const cur = sim.faults.map(f => f.id + ' à ' + String(Math.round(f.atH * 10) / 10).replace('.', ',') + ' h').join(', ') || 'aucune';
        return { ok: true, text: 'Pannes possibles : ' + Object.keys(FA).map(k => k + ' (' + FA[k] + ')').join(' · ') + '\nInjectées : ' + cur };
      }
      case 'fault-clear': sim.clearFaults(); return { ok: true, text: 'Pannes retirées, simulation recalculée.' };
      case 'fault': {
        const FA = root.GLMissionSim ? root.GLMissionSim.FAULTS : {};
        if (!FA[p.id]) return { ok: false, text: 'Panne inconnue : ' + p.id + '. Tape fault list.' };
        if (!p.random && p.atH > sim.days * 24) return { ok: false, text: 'Instant hors de la fenêtre de vol (' + sim.days + ' j).' };
        const f = { id: p.id, atH: p.atH }; if (p.durH) f.durH = p.durH; if (p.random) { f.random = true; f.withinH = sim.days * 24; }
        sim.addFault(f);
        return { ok: true, text: 'Panne ' + p.id + ' (' + FA[p.id] + ') ' + (p.random ? 'tirée avec la graine ' + sim.seed : 'à ' + String(p.atH).replace('.', ',') + ' h') + (p.durH ? ', pendant ' + String(p.durH).replace('.', ',') + ' h' : '') + '. Simulation recalculée.' };
      }
      case 'goto': {
        if (p.ms != null) {
          sim.goto(p.ms);
          return { ok: true, text: 'Fenêtre de vol au ' + F().fmtDate(p.ms, false) + '.' };
        }
        if (p.atH > sim.days * 24) return { ok: false, text: 'Au-delà de la fenêtre de vol (' + sim.days + ' j).' };
        sim.finishNow(); sim.seek(sim.t0 + p.atH * 3600000);
        return { ok: true, text: 'Curseur à ' + F().fmtDate(sim.t) + ' UTC.' };
      }
      case 'run': sim.setDays(p.days); sim.play(); return { ok: true, text: 'Vol de ' + p.days + ' jour' + (p.days > 1 ? 's' : '') + ' lancé.' };
      case 'speed': return sim.setSpeed(p.value) ? { ok: true, text: 'Vitesse ' + F().SPEED_LABEL[p.value] + '.' } : { ok: false, text: 'Vitesses possibles : 1, 10, 60, 600, 3600, 86400.' };
      case 'seed': sim.setSeed(p.value); return { ok: true, text: 'Graine ' + sim.seed + ', simulation recalculée.' };
      case 'scale': sim.setScale(p.value); return { ok: true, text: 'Échelle ' + (p.value === 'vie' ? 'Vie' : 'Vol') + '.' };
      case 'play': sim.play(); return { ok: true, text: 'Lecture.' };
      case 'pause': sim.pause(); return { ok: true, text: 'Pause.' };
      case 'export': {
        sim.finishNow();
        const name = 'senspacelab-' + p.what + '-graine' + sim.seed + '.csv', text = csv(sim, p.what, ctx);
        F().download(name, text);
        return { ok: true, text: 'Fichier ' + name + ' (' + (text.split('\n').length - 2) + ' lignes).', file: name, csv: text };
      }
      default: return { ok: false, text: 'Commande inconnue.' };
    }
  }

  const KIND = { contact: /^contact/, energy: /^(safe|battery|eclipse|deploy)/, fault: /^(fault|recovery)/, data: /^memory/ };
  const API = { parse, exec, hours, csv, HELP };
  root.GLStudioConsole = API;

  const ST = root.GLStudio;
  if (!ST || typeof ST.registerPanel !== 'function') return;
  ST.registerPanel('console', {
    label: 'Console', order: 20,
    mount(el, ctx) {
      const sim = F().of(ctx);
      el.classList.add('sp-console');
      el.innerHTML = '<div class="sp-bar" role="toolbar" aria-label="Filtres de la console">'
        + '<div class="gl-seg" role="group" aria-label="Filtrer les événements">'
        + [['all', 'Tout'], ['contact', 'Contacts'], ['energy', 'Énergie'], ['fault', 'Pannes'], ['data', 'Données']].map(([k, l], i) => '<button type="button" data-filter="' + k + '" aria-pressed="' + (i === 0) + '">' + l + '</button>').join('')
        + '</div><label class="sp-search"><span class="sp-sr">Chercher dans les événements</span><input class="gl-input" type="search" data-q placeholder="Chercher" aria-label="Chercher dans les événements"></label>'
        + '<span class="gl-spacer"></span><span class="sp-count" data-count></span></div>'
        + '<ol class="sp-events" data-list></ol>'
        + '<div class="sp-out" data-out aria-live="polite"></div>'
        + '<form class="sp-cmd" data-cmd><label for="sp-cmd-' + (++uid) + '" class="sp-prompt">&gt;</label><input id="sp-cmd-' + uid + '" class="gl-input sp-cmd-input" data-cmd-input autocomplete="off" spellcheck="false" placeholder="set orbit.hKm 520 · fault tx-off at 12h · goto 2027-03-21 · help" aria-label="Commande"></form>'
        + '<p class="sp-note sp-guide-note" data-guide-note>La ligne de commande est en mode Ingénieur.</p>';
      const $ = s => el.querySelector(s);
      const list = $('[data-list]'), out = $('[data-out]'), input = $('[data-cmd-input]');
      let filter = 'all', q = '', lastKey = '', hist = [], hi = 0;
      const mode = () => { try { return ctx.mode ? ctx.mode() : 'ingenieur'; } catch (e) { return 'ingenieur'; } };
      function applyMode() { const ing = mode() === 'ingenieur'; $('[data-cmd]').hidden = !ing; $('[data-guide-note]').hidden = ing; }
      function renderList() {
        const evs = sim.events(), key = sim.id + ':' + evs.length + ':' + filter + ':' + q;
        if (key !== lastKey) {
          lastKey = key;
          const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
          const nq = norm(q);
          const rows = evs.filter(e => (filter === 'all' || KIND[filter].test(e.type)) && (!nq || norm(e.msg).includes(nq)));
          $('[data-count]').textContent = rows.length + ' événement' + (rows.length > 1 ? 's' : '');
          const shown = rows.slice(0, 1500);
          list.innerHTML = shown.length ? shown.map(e => {
            const d = Math.floor((e.t - sim.t0) / DAY);
            return '<li><button type="button" class="sp-ev" data-t="' + e.t + '" data-type="' + e.type + '"><span class="sp-ev-t">J+' + d + ' ' + F().fmtDate(e.t).slice(11) + '</span><span class="sp-ev-m">' + esc(e.msg) + '</span></button></li>';
          }).join('') : '<li class="sp-empty">' + (sim.computing ? 'Calcul en cours…' : evs.length ? 'Aucun événement pour ce filtre.' : 'Aucun événement : fais voler la mission (touche P).') + '</li>';
        }
        let cur = null;
        list.querySelectorAll('.sp-ev').forEach(b => { b.classList.remove('is-now'); if (+b.dataset.t <= sim.t) cur = b; });
        if (cur) { cur.classList.add('is-now'); if (sim.running) { const r = cur.getBoundingClientRect(), lr = list.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) list.scrollTop += r.top - lr.top - lr.height / 2; } }
      }
      function print(text, ok, help) {
        const p = document.createElement('pre');
        p.className = 'sp-out-line' + (ok ? '' : ' is-error') + (help ? ' is-help' : '');
        p.textContent = text;
        out.appendChild(p);
        while (out.children.length > 12) out.firstChild.remove();
        out.scrollTop = out.scrollHeight;
      }
      el.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
        filter = b.dataset.filter; el.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); renderList();
      }));
      $('[data-q]').addEventListener('input', e => { q = e.target.value; renderList(); });
      list.addEventListener('click', e => { const b = e.target.closest('.sp-ev'); if (b) sim.seek(+b.dataset.t); });
      $('[data-cmd]').addEventListener('submit', e => {
        e.preventDefault();
        const line = input.value.trim(); if (!line) return;
        hist.push(line); hi = hist.length; input.value = '';
        print('> ' + line, true);
        let r;
        try { r = exec(line, ctx); } catch (err) { r = { ok: false, text: 'Erreur : ' + (err.message || err) }; }
        if (r.clear) { out.innerHTML = ''; return; }
        if (r.text) print(r.text, r.ok, r.help);
      });
      input.addEventListener('keydown', e => {
        if (e.key === 'ArrowUp' && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi]; }
        else if (e.key === 'ArrowDown' && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ''; }
      });
      const off = sim.on(renderList);
      const onMode = () => applyMode();
      if (ctx.on) ctx.on('mode', onMode);
      applyMode(); renderList();
      return {
        update() { applyMode(); renderList(); },
        destroy() { off(); if (ctx.off) ctx.off('mode', onMode); el.innerHTML = ''; },
      };
    },
  });

})(typeof self !== 'undefined' ? self : this);
