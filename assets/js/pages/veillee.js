/* SenSpaceLab — Mode classe (veillee.html): one projected screen, the whole class, no student device (Peer Instruction).
 * question -> 1st vote by show of hands -> 2 min pair discussion -> 2nd vote -> the simulation decides -> histogram -> why.
 * Pure logic and the key map in js/core/veillee.js (tested): digits are read by e.code, so the AZERTY top row
 * (& é ") votes 1 2 3 without Shift. Letters by e.key: F full screen, T debate, P pause, R reveal.
 * Every shortcut has a visible button (bottom bar) and is listed in the palette and the "?" sheet (GLCommands).
 * Sessions are kept on this device in localStorage 'senspacelab.veillee' (v6 key, unchanged format).
 */
(function () {
  'use strict';
  const V = window.GLVeillee, DB = window.GL_DEFIS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $('[data-veillee]');
  if (!app || !V || !DB) return;
  const html = document.documentElement;
  html.classList.add('is-veillee');
  const NIV = { college: 'collège', lycee: 'lycée', terminale: 'terminale', universite: 'université' };
  const NB = ' ';

  const stage = $('[data-stage]'), stepsEl = $('[data-steps]'), titleEl = $('[data-title]');
  const prevBtn = $('[data-prev]'), nextBtn = $('[data-next]'), fsBtn = $('[data-fs]');
  const keysBar = $('[data-keys-bar]'), live = $('[data-live]'), mini = $('[data-miniclock]');
  const printEl = $('[data-print]'), quit = $('[data-quit]'), traversee = $('[data-traversee]');

  const STEP_LABEL = { question: 'Le pari', vote1: '1er vote', debat: 'Débat', vote2: '2e vote', revelation: 'La simulation', histogramme: 'Les votes', pourquoi: 'Pourquoi' };
  const ICON = (id, s = 16) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dateFr = t => new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const dateShort = t => new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const etageOf = d => DB.etages.find(e => e.id === d.etage) || { nom: '', alt: '' };
  const say = msg => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };
  const toast = o => (window.GLToast ? window.GLToast.show(o) : null);

  /* ------------------------------------------------------------ storage */
  let store = { current: null, history: [] };
  try { store = V.parseStore(localStorage.getItem(V.STORE_KEY)); } catch (e) { /* private mode: work without saving */ }
  function save() {
    if (S) {
      S.updated = Date.now();
      S.timer = timer ? timer.toJSON() : null;
      store.current = S;
      if (V.hasVotes(S)) store.history = V.pushHistory(store.history, S);
    }
    try { localStorage.setItem(V.STORE_KEY, JSON.stringify(store)); } catch (e) { /* full or blocked */ }
  }

  /* ------------------------------------------------------------ session */
  const params = new URLSearchParams(location.search);
  const D = DB.byId[params.get('id')] || null;
  let S = null, timer = null, tick = null, simDone = false;

  if (D) {
    const c = store.current, fresh = c && c.defi === D.id && !c.done && Date.now() - (c.updated || 0) < 12 * 3600e3 && !params.has('new');
    S = fresh ? c : V.newSession(D.id, Date.now());
    if (S.timer) timer = V.createTimer(V.DEBATE_MS).restore(S.timer, Date.now());
    document.title = D.titre.replace(/<[^>]+>/g, '') + ' · Mode classe · SenSpaceLab';
    titleEl.innerHTML = D.titre;
    quit.href = 'veillee.html';
    quit.setAttribute('aria-label', 'Revenir à la liste des défis');
    quit.dataset.tip = 'Revenir à la liste des défis';
    save();
  }

  /* ------------------------------------------------------------ chrome: steps, bottom bar of keys (each key is a button) */
  const KEYS_SESSION = [
    ['vote', '<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd>', 'voter'], ['debate', '<kbd>T</kbd>', 'débat'], ['pause', '<kbd>P</kbd>', 'pause'],
    ['reveal', '<kbd>R</kbd>', 'révéler'], ['steps', '<kbd>←</kbd><kbd>→</kbd>', 'étapes'], ['fullscreen', '<kbd>F</kbd>', 'plein écran'], ['help', '<kbd>?</kbd>', 'toutes les touches'],
  ];
  function paintBar() {
    const on = !!S;
    prevBtn.hidden = nextBtn.hidden = !on;
    stepsEl.hidden = !on;
    const keys = on ? KEYS_SESSION : KEYS_SESSION.filter(k => k[0] === 'fullscreen' || k[0] === 'help');
    keysBar.innerHTML = keys.map(([act, k, label]) => act === 'vote'
      ? `<span class="vl-key vl-key-vote">${[1, 2, 3].map(n => `<button type="button" data-act="vote" data-k="${n - 1}" aria-label="Voter pour la réponse ${n}"><kbd>${n}</kbd></button>`).join('')}<span>${label}</span></span>`
      : act === 'steps'
        ? `<span class="vl-key vl-key-vote"><button type="button" data-act="prev" aria-label="Étape précédente"><kbd>←</kbd></button><button type="button" data-act="next" aria-label="Étape suivante"><kbd>→</kbd></button><span>${label}</span></span>`
        : `<button class="vl-key" type="button" data-act="${act}">${k}<span>${label}</span></button>`).join('');
    if (!on) return;
    const i = V.stepIndex(S.step);
    stepsEl.innerHTML = V.STEPS.map((s, k) => `<li><button type="button" data-go="${s}"${k === i ? ' aria-current="step"' : ''}${k < i ? ' class="is-past"' : ''}><b>${k + 1}</b><span>${STEP_LABEL[s]}</span></button></li>`).join('');
    prevBtn.disabled = i === 0;
    const last = i === V.STEPS.length - 1;
    nextBtn.disabled = last && S.why;
    nextBtn.firstElementChild.textContent = last ? (S.why ? 'Terminé' : 'Expliquer') : 'Suivant';
  }

  /* ------------------------------------------------------------ views */
  const answers = (opts, cls = '') => `<ol class="vl-answers ${cls}">${opts.map((o, k) => `<li data-k="${k}"><span class="vl-n" aria-hidden="true">${k + 1}</span><span class="vl-a"><span class="sr-only">Réponse ${k + 1}${NB}: </span>${o[0]}</span></li>`).join('')}</ol>`;

  function viewList() {
    titleEl.textContent = 'Choisir un défi';
    const c = store.current && !store.current.done && DB.byId[store.current.defi] ? store.current : null;
    const flow = V.STEPS.map((s, k) => `<li><b>${k + 1}</b><span>${STEP_LABEL[s]}</span></li>`).join('');
    const groups = DB.etages.map(e => {
      const ds = DB.list.filter(d => d.etage === e.id);
      if (!ds.length) return '';
      return `<tbody><tr class="vl-et"><th colspan="4" scope="colgroup" id="et-${e.id}"><span class="vl-alt">${esc(e.alt)}</span> ${esc(e.nom)}</th></tr>
        ${ds.map(d => `<tr><th scope="row" headers="et-${e.id}"><a class="vl-d-t" href="veillee.html?id=${encodeURIComponent(d.id)}&amp;new=1">${d.titre}</a></th>
          <td class="vl-d-n">${d.notion}</td><td class="vl-d-m">${d.niveaux.map(n => NIV[n] || n).join(', ')}</td>
          <td class="vl-d-go"><a class="btn btn-sm btn-line" href="veillee.html?id=${encodeURIComponent(d.id)}&amp;new=1" aria-label="Lancer ${esc(d.titre.replace(/<[^>]+>/g, ''))}">Lancer${ICON('arrow', 14)}</a></td></tr>`).join('')}</tbody>`;
    }).join('');
    const hist = store.history.filter(h => DB.byId[h.defi]);
    const histHtml = hist.length ? `<section class="vl-sec" aria-labelledby="vl-hist-t">
        <h2 id="vl-hist-t" class="vl-h2">Séances enregistrées sur cet appareil</h2>
        <div class="vl-table-wrap"><table class="vl-table">
          <thead><tr><th scope="col">Date</th><th scope="col">Défi</th><th scope="col">Bonne réponse, 1er puis 2e vote</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${hist.map(h => { const d = DB.byId[h.defi], sh = V.shift(h.v1, h.v2, d.pari.ok);
            const pc = x => (x === null ? '–' : x + NB + '%');
            return `<tr><td class="num">${esc(dateShort(h.started))}</td><td>${d.titre}</td><td class="num">${pc(sh.before)} → ${pc(sh.after)}</td><td><button class="btn btn-sm btn-ghost" type="button" data-print-id="${esc(h.id)}">${ICON('print', 14)}Imprimer</button></td></tr>`; }).join('')}</tbody>
        </table></div>
        <p><button class="btn btn-sm btn-ghost vl-clear" type="button" data-clear>Effacer l'historique de cet appareil</button></p>
      </section>` : '';
    stage.innerHTML = `<div class="vl-list">
      <header class="vl-intro">
        <p class="vl-lead">Un défi pour toute la classe, avec un seul écran projeté et aucun appareil pour les élèves. La question s'affiche en grand, la classe vote à main levée, débat deux minutes en binômes et revote. Puis la simulation tranche.</p>
        <ol class="vl-flow" aria-label="Déroulé d'une séance">${flow}</ol>
        ${c ? `<p class="vl-resume"><a class="btn" href="veillee.html?id=${encodeURIComponent(c.defi)}">Reprendre «${NB}${DB.byId[c.defi].titre}${NB}», étape ${V.stepIndex(c.step) + 1}</a></p>` : ''}
      </header>
      <section class="vl-sec" aria-labelledby="vl-defis-t">
        <h2 id="vl-defis-t" class="vl-h2">Les douze défis, du sol à la Lune</h2>
        <div class="vl-table-wrap"><table class="vl-table vl-defis">
          <thead><tr><th scope="col">Défi</th><th scope="col">Notion</th><th scope="col">Niveaux</th><th scope="col"><span class="sr-only">Lancer</span></th></tr></thead>
          ${groups}
        </table></div>
      </section>
      <section class="vl-sec vl-trav" aria-labelledby="vl-trav-t">
        <h2 id="vl-trav-t" class="vl-h2">Traversée projetée</h2>
        <p>Le récit de GaindéSat-1A, du lancement à la rentrée, se projette tel quel. Faites défiler au clavier (flèches ou barre d'espace) et arrêtez-vous sur chaque chapitre pour questionner la classe.</p>
        <p><a class="btn btn-sm btn-line" href="${esc(traversee ? traversee.getAttribute('href') : 'missions.html')}">Projeter la traversée de GaindéSat-1A${ICON('arrow', 14)}</a></p>
      </section>
      ${histHtml}
    </div>`;
  }

  function viewQuestion() {
    return `<div class="vl-pari">
      <p class="vl-accroche">${D.accroche}</p>
      <h2 class="vl-q">${D.pari.q}</h2>
      ${answers(D.pari.options, 'vl-answers-big')}
      <p class="vl-do">Chacun choisit en silence. Puis appuyez sur <kbd>1</kbd>, <kbd>2</kbd> ou <kbd>3</kbd> pour compter les mains.</p>
    </div>`;
  }

  function viewVote(round) {
    const v = S['v' + round], t = V.tally(v);
    const rows = D.pari.options.map((o, k) => `<li class="vl-vrow${S.active === k ? ' is-active' : ''}" data-k="${k}">
      <span class="vl-n" aria-hidden="true">${k + 1}</span>
      <span class="vl-a" id="vl-a${k}">${o[0]}</span>
      <span class="vl-count">
        <button class="vl-pm" type="button" data-pm="-1" data-k="${k}" aria-label="Une main de moins pour la réponse ${k + 1}">−</button>
        <input class="vl-in" type="number" inputmode="numeric" min="0" max="${V.MAX_HANDS}" step="1" value="${v[k]}" data-in="${k}" aria-labelledby="vl-lab${k} vl-a${k}">
        <span class="sr-only" id="vl-lab${k}">Nombre de mains, réponse ${k + 1}</span>
        <button class="vl-pm" type="button" data-pm="1" data-k="${k}" aria-label="Une main de plus pour la réponse ${k + 1}">+</button>
      </span>
      <span class="vl-cote" aria-hidden="true"><i style="transform:scaleX(${t.pct[k] / 100})"></i><b data-pct="${k}">${t.pct[k]}${NB}%</b></span>
    </li>`).join('');
    return `<div class="vl-vote">
      <p class="vl-kick">${round === 1 ? '1er vote : levez la main pour votre réponse.' : '2e vote : après le débat, levez la main pour votre réponse.'}</p>
      <h2 class="vl-q vl-q-mid">${D.pari.q}</h2>
      <ol class="vl-votes">${rows}</ol>
      <p class="vl-total"><span class="num" data-total>${t.total}</span> mains comptées · tapez le nombre, <kbd>Entrée</kbd> passe à la réponse suivante${round === 1 ? ' · <kbd>T</kbd> lance le débat' : ' · <kbd>R</kbd> révèle la réponse'}</p>
    </div>`;
  }

  function timerLabel(now) {
    if (!timer) return 'Lancer les 2 minutes';
    if (timer.running()) return 'Pause';
    if (timer.done(now)) return 'Recommencer';
    return timer.remaining(now) < timer.duration ? 'Reprendre' : 'Lancer les 2 minutes';
  }
  function viewDebat() {
    const now = Date.now(), left = timer ? timer.remaining(now) : V.DEBATE_MS, dur = timer ? timer.duration : V.DEBATE_MS;
    return `<div class="vl-debat">
      <p class="vl-kick">Débat en binômes</p>
      <p class="vl-say">Tourne-toi vers ton voisin. Explique-lui pourquoi ta réponse est la bonne, et écoute la sienne.</p>
      <div class="vl-clock-wrap">
        <p class="vl-clock" data-clock role="timer" aria-label="Temps restant">${V.fmtClock(left)}</p>
        <svg class="vl-gauge" viewBox="0 0 1000 40" preserveAspectRatio="none" width="1000" height="40" aria-hidden="true">
          <line class="g-base" x1="0" y1="20" x2="1000" y2="20"/><line class="g-t" x1="1" y1="6" x2="1" y2="34"/><line class="g-t" x1="999" y1="6" x2="999" y2="34"/>
          <line class="g-left" data-gauge x1="0" y1="20" x2="${1000 * left / dur}" y2="20"/>
        </svg>
        <p class="vl-gauge-cap"><span>0:00</span><span data-dur>${V.fmtClock(dur)}</span></p>
      </div>
      <div class="vl-row">
        <button class="btn btn-lg" type="button" data-timer>${timerLabel(now)}</button>
        <button class="btn btn-line btn-lg" type="button" data-add>+30${NB}s</button>
        <button class="btn btn-line btn-lg" type="button" data-go="vote2">Passer au 2e vote</button>
      </div>
      <p class="vl-q-small">${D.pari.q}</p>
    </div>`;
  }

  function viewRevelation() {
    const ok = D.pari.ok, src = V.embedUrl(D.essai.src);
    const srcs = (D.sources || []).map(([l, u]) => `<li>${esc(l)}${NB}: <a href="${esc(u)}" rel="noopener">${esc(u)}</a></li>`).join('');
    return `<div class="vl-rev">
      <div class="vl-rev-top">
        <p class="vl-good">${ICON('check', 22)}<span>La bonne réponse est la <b>${ok + 1}</b>${NB}: ${D.pari.options[ok][0]}</span></p>
        <p class="vl-reel">${D.reel}</p>
        <p class="vl-consigne"><b>À l'écran${NB}:</b> ${D.essai.consigne} <span class="vl-simok" data-simok${simDone ? '' : ' hidden'}>${ICON('check', 14)} Défi de la simulation réussi.</span></p>
        <p class="vl-small">Les touches agissent dans la simulation tant que vous y êtes. Cliquez à côté pour retrouver <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>, <kbd>T</kbd>, <kbd>R</kbd>.</p>
      </div>
      <iframe class="vl-sim" src="${esc(src)}" title="Simulation${NB}: ${esc(D.titre.replace(/<[^>]+>/g, ''))}" loading="eager"></iframe>
      ${srcs ? `<ul class="vl-src" aria-label="Sources">${srcs}</ul>` : ''}
    </div>`;
  }

  /* SVG histogram: vote 1 hatched, vote 2 solid; colours from CSS classes (tokens); uid keeps the pattern id unique */
  function histSvg(v1, v2, ok, uid, w = 900, h = 440) {
    const g = V.histogram(v1, v2, { w, h, padL: 64, padR: 12, padT: 40, padB: 112, gap: 14 });
    const p = [`<svg class="vl-hsvg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-labelledby="${uid}-t"><title id="${uid}-t">Votes par réponse, 1er vote hachuré, 2e vote plein. ${g.groups.map(gr => `Réponse ${gr.answer + 1}${NB}: ${g.bars[2 * gr.answer].pct}${NB}% puis ${g.bars[2 * gr.answer + 1].pct}${NB}%`).join(' ; ')}.</title>`,
      `<defs><pattern id="${uid}-hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" class="h-hatch"/></pattern></defs>`];
    g.ticks.forEach(t => p.push(`<line class="h-grid" x1="${g.x0}" x2="${g.x1}" y1="${t.y}" y2="${t.y}"/><text class="h-tick" x="${g.x0 - 10}" y="${t.y + 5}" text-anchor="end">${t.pct}${NB}%</text>`));
    g.bars.forEach(b => {
      const cls = b.round === 1 ? 'h-b1' : 'h-b2';
      p.push(`<rect class="${cls}" x="${b.x}" y="${b.y}" width="${b.w}" height="${Math.max(b.h, 0.0001)}" ${b.round === 1 ? `fill="url(#${uid}-hatch)"` : ''}/>`);
      p.push(`<text class="h-val" x="${b.x + b.w / 2}" y="${b.y - 10}" text-anchor="middle">${b.pct}${NB}%</text>`);
      p.push(`<text class="h-cnt" x="${b.x + b.w / 2}" y="${g.y0 + 22}" text-anchor="middle">${b.count}</text>`);
    });
    p.push(`<line class="h-axis" x1="${g.x0}" x2="${g.x1}" y1="${g.y0}" y2="${g.y0}"/>`);
    g.groups.forEach(gr => {
      const good = gr.answer === ok;
      p.push(`<text class="h-ans${good ? ' h-ok' : ''}" x="${gr.cx}" y="${g.y0 + 58}" text-anchor="middle">Réponse ${gr.answer + 1}</text>${good ? `<text class="h-ans h-ok" x="${gr.cx}" y="${g.y0 + 84}" text-anchor="middle">la bonne</text>` : ''}`);
      if (good) {
        const half = (g.x1 - g.x0) / g.groups.length / 2 - 8;
        p.push(`<path class="h-okline" d="M${gr.cx - half} ${g.y0 + 94} v8 H${gr.cx + half} v-8"/>`);
      }
    });
    p.push('</svg>');
    return p.join('');
  }

  function shiftSentence(v1, v2, ok) {
    const sh = V.shift(v1, v2, ok);
    if (sh.before === null && sh.after === null) return 'Aucun vote n\'a été saisi pour cette séance.';
    const pc = x => (x === null ? 'pas de vote' : `<b class="num">${x}${NB}%</b>`);
    let s = `Bonne réponse (${ok + 1})${NB}: ${pc(sh.before)} de la classe au 1er vote, ${pc(sh.after)} au 2e vote.`;
    if (sh.delta !== null && sh.delta > 0) s += ` Le débat a fait gagner ${sh.delta}${NB}points.`;
    if (sh.delta !== null && sh.delta < 0) s += ` Le débat a fait perdre ${-sh.delta}${NB}points${NB}: la question mérite d'être reprise.`;
    return s;
  }

  function viewHisto() {
    const t1 = V.tally(S.v1), t2 = V.tally(S.v2);
    return `<div class="vl-histo">
      <p class="vl-kick">Ce que la classe a voté</p>
      <p class="vl-shift">${shiftSentence(S.v1, S.v2, D.pari.ok)}</p>
      <div class="vl-hgrid">
        <div class="vl-hwrap">${histSvg(S.v1, S.v2, D.pari.ok, 'vh', window.innerWidth < 700 ? 560 : 900, 440)}</div>
        <div class="vl-hside"><p class="vl-legend"><span class="nb"><span class="lg lg1" aria-hidden="true"></span> 1er vote (${t1.total} mains)</span> <span class="nb"><span class="lg lg2" aria-hidden="true"></span> 2e vote (${t2.total} mains)</span> <span class="vl-legend-n">Sous chaque barre${NB}: le nombre de mains.</span></p>
        ${answers(D.pari.options, 'vl-answers-small')}</div>
      </div>
    </div>`;
  }

  function viewPourquoi() {
    const W = D.pourquoi;
    const opts = W.options.map((o, k) => {
      const good = k === W.ok;
      const state = S.why ? (good ? ' is-ok' : ' is-no') : '';
      return `<li data-k="${k}" class="${state}"><span class="vl-n" aria-hidden="true">${k + 1}</span><span class="vl-a">${S.why && good ? '<span class="sr-only">Bonne explication : </span>' : ''}${o[0]}${S.why && !good && o[1] ? `<small>${o[1]}</small>` : ''}</span></li>`;
    }).join('');
    return `<div class="vl-why">
      <p class="vl-kick">Pourquoi${NB}? À discuter tous ensemble</p>
      <h2 class="vl-q vl-q-mid">${W.q}</h2>
      <ol class="vl-answers vl-answers-why">${opts}</ol>
      ${S.why ? `<div class="vl-expl"><p>${W.explication}</p></div>
        <div class="vl-row"><button class="btn btn-lg" type="button" data-print-now>${ICON('print')}Imprimer le compte rendu</button><a class="btn btn-line btn-lg" href="veillee.html">Choisir un autre défi</a></div>`
        : `<p class="vl-do">Laissez les élèves proposer leurs raisons. Puis appuyez sur <kbd>R</kbd>.</p><div class="vl-row"><button class="btn btn-lg" type="button" data-why>Révéler l'explication</button></div>`}
    </div>`;
  }

  const VIEWS = { question: viewQuestion, vote1: () => viewVote(1), debat: viewDebat, vote2: () => viewVote(2), revelation: viewRevelation, histogramme: viewHisto, pourquoi: viewPourquoi };

  function render() {
    if (!S) { viewList(); paintBar(); return; }
    stage.innerHTML = `<div class="vl-step vl-s-${S.step}">${VIEWS[S.step]()}</div>`;
    stage.scrollTop = 0;
    paintBar(); paintMini();
    if (window.GLMotion && !window.GLMotion.reduced()) {
      const el = stage.firstElementChild;
      if (el && el.animate) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)' });
    }
  }

  /* ------------------------------------------------------------ actions */
  function setStep(name) {
    if (!S || !V.STEPS.includes(name) || name === S.step) return;
    S.step = name;
    save(); render();
    stage.focus({ preventScroll: true });
    say(`Étape ${V.stepIndex(name) + 1} sur 7${NB}: ${STEP_LABEL[name]}`);
  }
  function next() {
    if (!S) return;
    if (S.step === 'pourquoi') { revealWhy(); return; }
    setStep(V.moveStep(S.step, 1));
  }
  const prev = () => S && setStep(V.moveStep(S.step, -1));

  function activate(k) {
    if (!S || k < 0 || k > 2) return;
    if (S.step === 'question') setStep('vote1');
    else if (S.step === 'debat') setStep('vote2');
    if (S.step !== 'vote1' && S.step !== 'vote2') return;
    S.active = k;
    $$('.vl-vrow', stage).forEach(r => r.classList.toggle('is-active', +r.dataset.k === k));
    const inp = $(`[data-in="${k}"]`, stage);
    if (inp) { inp.focus({ preventScroll: false }); inp.select(); }
  }

  const voteKey = () => (S.step === 'vote1' ? 'v1' : S.step === 'vote2' ? 'v2' : null);
  function setCount(k, n) {
    const key = voteKey(); if (!key) return;
    S[key][k] = V.clampCount(n);
    const t = V.tally(S[key]);
    $$('.vl-vrow', stage).forEach(r => {
      const i = +r.dataset.k;
      r.querySelector('.vl-cote i').style.transform = `scaleX(${t.pct[i] / 100})`;
      r.querySelector('[data-pct]').textContent = t.pct[i] + NB + '%';
      const inp = r.querySelector('[data-in]');
      if (inp !== document.activeElement || (inp.value !== '' && +inp.value !== t.counts[i])) inp.value = t.counts[i];
    });
    const tot = $('[data-total]', stage); if (tot) tot.textContent = t.total;
    save();
  }
  function bump(d) { const key = voteKey(); if (key) setCount(S.active, S[key][S.active] + d); }

  function startDebate() {
    if (!S) return;
    const now = Date.now();
    if (!timer) timer = V.createTimer(V.DEBATE_MS);
    if (timer.done(now)) timer.reset();
    timer.start(now);
    save();
    if (S.step !== 'debat') setStep('debat'); else render();
    runTick();
    say('Débat lancé : 2 minutes.');
  }
  function togglePause() {
    if (!S) return;
    if (!timer) { if (S.step === 'debat') startDebate(); return; }
    const now = Date.now();
    if (timer.done(now)) { if (S.step === 'debat') startDebate(); return; }
    timer.toggle(now); save(); runTick(); paintClock(true);
    say(timer.running() ? 'Minuteur relancé.' : 'Minuteur en pause.');
  }
  function addTime() { if (!timer) timer = V.createTimer(V.DEBATE_MS); timer.add(30000, Date.now()); timer.duration = Math.max(timer.duration, timer.remaining(Date.now())); save(); paintClock(true); }

  function runTick() { clearInterval(tick); if (timer && timer.running()) tick = setInterval(paintClock, 250); }
  function paintClock(relabel) {
    if (!timer) return;
    const now = Date.now(), left = timer.remaining(now);
    const c = $('[data-clock]', stage);
    if (c) {
      c.textContent = V.fmtClock(left);
      c.classList.toggle('is-over', left <= 0);
      const gl = $('[data-gauge]', stage); if (gl) gl.setAttribute('x2', 1000 * left / timer.duration);
    }
    if (left <= 0 && timer.running()) {
      timer.pause(now); clearInterval(tick); save();
      say('Temps écoulé. Passez au second vote.');
      relabel = true;
    }
    if (relabel && S && S.step === 'debat') {
      const b = $('[data-timer]', stage); if (b) b.textContent = timerLabel(now);
      const cap = $('[data-dur]', stage); if (cap) cap.textContent = V.fmtClock(timer.duration);
    }
    paintMini();
  }
  function paintMini() {
    const now = Date.now();
    const show = !!(S && timer && S.step !== 'debat' && V.stepIndex(S.step) <= V.stepIndex('vote2') && (timer.running() || (!timer.done(now) && timer.remaining(now) < timer.duration)));
    mini.hidden = !show;
    if (show) mini.textContent = (timer.running() ? 'Débat ' : 'Pause ') + V.fmtClock(timer.remaining(now));
  }

  function reveal() {
    if (!S) return;
    if (S.step === 'pourquoi') { revealWhy(); return; }
    if (V.stepIndex(S.step) < V.stepIndex('revelation')) setStep('revelation');
    else if (S.step === 'revelation') setStep('histogramme');
    else if (S.step === 'histogramme') setStep('pourquoi');
  }
  function revealWhy() {
    if (!S || S.why) return;
    S.why = true; S.done = true; save(); render();
    say('Explication révélée.');
  }

  const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggleFs() {
    const d = document;
    try {
      if (fsOn()) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      else { const r = (html.requestFullscreen || html.webkitRequestFullscreen).call(html); if (r && r.catch) r.catch(() => {}); }
    } catch (e) { /* not allowed here (inside a frame) */ }
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => {
    fsBtn.setAttribute('aria-pressed', String(fsOn()));
    html.classList.toggle('vl-fs', fsOn());
  }));
  const help = () => (window.GLShell && window.GLShell.showShortcuts ? window.GLShell.showShortcuts() : null);

  /* ------------------------------------------------------------ print (A4) */
  function printSession(s) {
    const d = DB.byId[s.defi]; if (!d) return;
    const t1 = V.tally(s.v1), t2 = V.tally(s.v2), ok = d.pari.ok;
    const rows = d.pari.options.map((o, k) => `<tr${k === ok ? ' class="p-ok"' : ''}><th scope="row">${k + 1}. ${o[0]}${k === ok ? ' (bonne réponse)' : ''}</th><td class="num">${t1.counts[k]}</td><td class="num">${t1.pct[k]}${NB}%</td><td class="num">${t2.counts[k]}</td><td class="num">${t2.pct[k]}${NB}%</td></tr>`).join('');
    printEl.innerHTML = `<header class="p-head"><p class="gl-print-brand">${(document.querySelector('.gl-brand .brand-mark') || { outerHTML: '' }).outerHTML}<span class="gl-wordmark">SenSpace<span class="gl-wordmark-lab">Lab</span></span> · mode classe · compte rendu de séance</p><p>${esc(dateFr(s.started))}</p></header>
      <h2>${d.titre}</h2>
      <p class="p-notion">${d.notion} · ${etageOf(d).nom}</p>
      <p class="p-q"><b>Question${NB}:</b> ${d.pari.q}</p>
      <table class="p-table"><thead><tr><th scope="col">Réponse</th><th scope="col">1er vote</th><th scope="col">%</th><th scope="col">2e vote</th><th scope="col">%</th></tr></thead>
        <tbody>${rows}</tbody><tfoot><tr><th scope="row">Total des mains</th><td class="num">${t1.total}</td><td></td><td class="num">${t2.total}</td><td></td></tr></tfoot></table>
      <p>${shiftSentence(s.v1, s.v2, ok)}</p>
      <div class="p-chart">${histSvg(s.v1, s.v2, ok, 'ph' + s.id, 900, 380)}</div>
      <p><b>Ce qui se passe vraiment${NB}:</b> ${d.reel}</p>
      <p><b>Pourquoi${NB}?</b> ${d.pourquoi.q}</p>
      <p>${d.pourquoi.explication}</p>
      ${(d.sources || []).length ? `<p class="p-src"><b>Sources${NB}:</b> ${d.sources.map(([l, u]) => `${esc(l)}, ${esc(u)}`).join(' ; ')}</p>` : ''}
      <p class="p-foot">Les chiffres de la question et de la réponse sont calculés par SenSpaceLab (formules testées) ou viennent des sources ci-dessus. Projet éducatif indépendant, sans lien officiel avec l'ASES ni le programme SENSAT.</p>`;
    window.print();
  }

  function clearHistory() {
    const before = store;
    store = { current: null, history: [] }; save(); render();
    toast({ title: 'Historique effacé', body: 'Les séances de cet appareil ont été retirées.', state: 'success', undo: () => { store = before; save(); render(); } });
  }

  /* ------------------------------------------------------------ one dispatcher for keys, bottom bar and palette */
  function act(type, k) {
    switch (type) {
      case 'vote': activate(k); break;
      case 'debate': startDebate(); break;
      case 'pause': togglePause(); break;
      case 'reveal': reveal(); break;
      case 'next': next(); break;
      case 'prev': prev(); break;
      case 'fullscreen': toggleFs(); break;
      case 'help': help(); break;
      case 'more': bump(1); break;
      case 'less': bump(-1); break;
      default: break;
    }
  }

  // listed in the palette (Ctrl K) and in the "?" sheet; the keys themselves are read below (AZERTY-safe, GLVeillee.keyAction)
  if (window.GLCommands) {
    const C = window.GLCommands, inSession = () => !!S;
    const reg = (id, title, shortcut, run, when) => C.register({ id: 'classe.' + id, title, group: 'Actions', keywords: 'mode classe veillée vote débat', shortcut, bindKey: false, run, when });
    [1, 2, 3].forEach(n => reg('vote' + n, `Mode classe${NB}: compter les mains de la réponse ${n}`, 'digit' + n, () => act('vote', n - 1), inSession));
    reg('debate', `Mode classe${NB}: lancer les 2 minutes de débat`, 't', () => act('debate'), inSession);
    reg('pause', `Mode classe${NB}: pause du minuteur`, 'p', () => act('pause'), inSession);
    reg('reveal', `Mode classe${NB}: révéler`, 'r', () => act('reveal'), inSession);
    reg('next', `Mode classe${NB}: étape suivante`, 'arrowright', () => act('next'), inSession);
    reg('prev', `Mode classe${NB}: étape précédente`, 'arrowleft', () => act('prev'), inSession);
    reg('fullscreen', `Mode classe${NB}: plein écran`, 'f', () => act('fullscreen'));
  }

  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.gl-layer:not([hidden]), .gl-menu:not([hidden])')) return;   // palette, "?" sheet, menus
    const t = e.target, inCount = !!(t && t.matches && t.matches('[data-in]'));
    const typing = window.GLKeys ? window.GLKeys.isTyping(t) : !!(t && t.matches && t.matches('input, textarea, select'));
    if (typing && !inCount) return;
    if (inCount) {
      const i = +t.dataset.in;
      if (e.key === 'Enter') { e.preventDefault(); if (i < 2) activate(i + 1); else { t.blur(); stage.focus({ preventScroll: true }); } return; }
      if (e.key === 'Escape') { e.preventDefault(); t.blur(); stage.focus({ preventScroll: true }); return; }
      const dig = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
      if (dig && !/^[0-9]$/.test(e.key)) {   // AZERTY without Shift: the key gives "&", "é"… ; write the digit of the physical key
        e.preventDefault();
        const v = t.value === '0' ? '' : t.value;
        t.value = (v + dig[1]).slice(-3); S.active = i; setCount(i, t.value);
        return;
      }
      if (/^[0-9]$/.test(e.key) || e.key.startsWith('Arrow') || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Tab' || e.key === 'Home' || e.key === 'End') return;
    }
    const a = V.keyAction(e);
    if (!a) return;
    if (!S && a.type !== 'fullscreen') return;
    if ((a.type === 'more' || a.type === 'less') && !voteKey()) return;
    e.preventDefault();
    act(a.type, a.answer);
  });

  /* ------------------------------------------------------------ clicks */
  app.addEventListener('click', e => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.dataset.act) act(b.dataset.act, +b.dataset.k);
    else if (b.dataset.go) setStep(b.dataset.go);
    else if (b.hasAttribute('data-prev')) prev();
    else if (b.hasAttribute('data-next')) next();
    else if (b.hasAttribute('data-fs')) toggleFs();
    else if (b.hasAttribute('data-timer')) {
      const now = Date.now(), used = timer && !timer.done(now) && (timer.running() || timer.remaining(now) < timer.duration);
      if (used) togglePause(); else startDebate();
    }
    else if (b.hasAttribute('data-add')) addTime();
    else if (b.hasAttribute('data-why')) revealWhy();
    else if (b.dataset.pm) {
      const k = +b.dataset.k; S.active = k;
      $$('.vl-vrow', stage).forEach(r => r.classList.toggle('is-active', +r.dataset.k === k));
      bump(+b.dataset.pm);
    }
    else if (b.hasAttribute('data-print-now')) printSession(S);
    else if (b.dataset.printId) { const h = store.history.find(x => x.id === b.dataset.printId); if (h) printSession(h); }
    else if (b.hasAttribute('data-clear')) clearHistory();
  });

  stage.addEventListener('input', e => {
    const inp = e.target.closest('[data-in]'); if (!inp) return;
    const k = +inp.dataset.in; S.active = k;
    setCount(k, inp.value === '' ? 0 : inp.value);
  });
  stage.addEventListener('focusin', e => {
    const inp = e.target.closest('[data-in]'); if (!inp || !S) return;
    S.active = +inp.dataset.in;
    $$('.vl-vrow', stage).forEach(r => r.classList.toggle('is-active', +r.dataset.k === S.active));
  });
  stage.addEventListener('focusout', e => { const inp = e.target.closest('[data-in]'); if (inp && inp.value === '') inp.value = '0'; });

  window.addEventListener('message', e => {
    const m = e.data;
    if (!S || !m || m.gl !== 'challenge' || !D.essai.ch) return;
    if (m.sim === D.essai.ch[0] && m.ch === D.essai.ch[1]) {
      simDone = true;
      const el = $('[data-simok]', stage); if (el) el.hidden = false;
      say('Défi de la simulation réussi.');
    }
  });

  render();
  runTick();
  paintClock(true);
})();
