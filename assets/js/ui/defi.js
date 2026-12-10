/* SenSpaceLab v6 — the défi engine: one loop for every notion.
 *   1 Je parie   (mandatory bet, "je ne sais pas" accepted, kept in the carnet)
 *   2 J’essaie   (the real simulation, embedded with ?embed=1; its challenges report back by postMessage)
 *   3 Je compare (your bet / what happened / why people think so)
 *   4 Pourquoi ? (choose the explanation; each wrong one says why)
 *   5 Chez nous  (what it changes for Senegal, the experiment to do for real, the next défi)
 * Needs GL_DEFIS (data/defis.js) and GLCarnet (ui/carnet.js).
 * Markup: <div data-defi data-id="orbite" data-h="h1" data-root="./"></div>  (data-id falls back to ?id=)
 */
(function () {
  'use strict';
  const DATA = window.GL_DEFIS, C = window.GLCarnet;
  if (!DATA || !C) { window.GLDefi = { digitOf }; return; }
  const STEPS = ['Je parie', 'J’essaie', 'Je compare', 'Pourquoi ?', 'Chez nous'];
  const LETTERS = ['1', '2', '3'];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const etageOf = d => DATA.etages.find(e => e.id === d.etage);
  const withEmbed = src => { const [p, h] = src.split('#'); return p + (p.includes('?') ? '&' : '?') + 'embed=1' + (h ? '#' + h : ''); };
  const nextDefi = d => {
    const L = DATA.list, i = L.indexOf(d);
    for (let k = 1; k < L.length; k++) { const n = L[(i + k) % L.length]; if (C.etat(n.id) !== 'encre' && C.etat(n.id) !== 'couleur') return n; }
    return L[(i + 1) % L.length];
  };
  const ICON = n => `<svg width="18" height="18" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  /** 1, 2 or 3 from a key event: physical key first (Digit1, Numpad1), then the character; 0 otherwise.
   * On AZERTY the key "&" is Digit1 and answers 1 without Shift (plan §3.4, R2 §5.1). */
  function digitOf(e) {
    const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code || '');
    if (m) return Number(m[1]);
    return /^[1-3]$/.test(e.key || '') ? Number(e.key) : 0;
  }

  /* défi of the day: the first one not yet understood, in the order of the list (scales first) */
  function today() {
    const open = DATA.list.find(x => C.etat(x.id) === 'vierge' || C.etat(x.id) === 'crayon');
    return (open || DATA.list[Math.floor(Date.now() / 864e5) % DATA.list.length]).id;
  }

  function mount(el) {
    const id = el.dataset.id || new URLSearchParams(location.search).get('id') || (el.dataset.mode === 'home' ? today() : null);
    const d = DATA.byId[id];
    const R = el.dataset.root || './';
    const H = el.dataset.h || 'h1';
    if (!d) { el.innerHTML = list(R, H); return; }
    const E = etageOf(d);
    let essaiOk = false;

    el.innerHTML = `<article class="df">
      <header class="df-head">
        <p class="df-where"><a href="${R}cours.html?vue=ciel#${d.etage}">${E.alt} · ${esc(E.nom)}</a><span>${esc(d.notion)}</span></p>
        <${H} class="df-title">${esc(d.titre)}</${H}>
        <ol class="df-steps" aria-label="Les cinq étapes du défi">${STEPS.map((s, i) => `<li><button type="button" data-go="${i + 1}"><b>${i + 1}</b>${s}</button></li>`).join('')}</ol>
      </header>
      <div class="df-body" data-body></div>
    </article>`;
    const body = el.querySelector('[data-body]');

    function steps(n) {
      const max = Math.max(C.etape(d.id, 0) || 0, n);
      el.querySelectorAll('[data-go]').forEach((b, i) => {
        const k = i + 1;
        b.disabled = k > max;
        b.classList.toggle('done', k < n || (k <= max && k !== n));
        if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      el.querySelector('.df').dataset.step = n;
    }

    function show(n, focus) {
      C.etape(d.id, n);
      steps(n);
      body.innerHTML = [null, pari, essai, compare, pourquoi, chezNous][n]();
      if (n === 2) wireFrame();
      if (focus) { const t = body.querySelector('[data-focus]') || body; t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: false }); }
    }

    /* 1 — the bet */
    function pari() {
      const e = C.get(d.id);
      const chosen = e && e.pari != null ? e.pari : null;
      return `<div class="df-pari">
        <p class="df-accroche">${d.accroche}</p>
        <p class="df-q" data-focus>${esc(d.pari.q)}</p>
        <div class="df-opts" role="group" aria-label="Ton pari">
          ${d.pari.options.map((o, i) => `<button type="button" data-pari="${i}" ${chosen === i ? 'aria-pressed="true"' : ''}><kbd>${LETTERS[i]}</kbd><span>${esc(o[0])}</span></button>`).join('')}
          <button type="button" class="df-idk" data-pari="-1" ${chosen === -1 ? 'aria-pressed="true"' : ''}>Je ne sais pas</button>
        </div>
        <p class="df-note">Pas de note : ton pari sert à comparer après l’expérience. ${chosen != null ? 'Ton premier pari est gardé dans ton carnet.' : ''}</p>
      </div>`;
    }

    /* 2 — try it in the real simulation */
    function essai() {
      return `<div class="df-essai">
        <div class="df-essai-bar">
          <p data-focus><b>À toi&nbsp;:</b> ${esc(d.essai.consigne)}</p>
          <span class="df-state" data-state>${essaiOk ? ICON('check') + 'Réussi' : 'Pas encore réussi'}</span>
          <button type="button" class="btn ${essaiOk ? '' : 'btn-line'}" data-next>${essaiOk ? 'Réussi, je compare' : 'J’ai essayé, je compare'} ${ICON('arrow')}</button>
        </div>
        <iframe class="df-frame" title="Simulation : ${esc(d.titre)}" src="${R}${withEmbed(d.essai.src)}"></iframe>
      </div>`;
    }
    function wireFrame() { /* nothing to wire: the message listener below is global for this défi */ }

    /* 3 — your bet next to what happened */
    function compare() {
      const e = C.get(d.id) || {};
      const idk = e.pari === -1, ok = e.pariOk;
      const mine = idk ? 'Je ne sais pas' : d.pari.options[e.pari] ? d.pari.options[e.pari][0] : '…';
      const why = !idk && !ok && d.pari.options[e.pari] ? d.pari.options[e.pari][1] : '';
      return `<div class="df-compare">
        <section class="df-c df-c-mine"><h2>Ton pari</h2><p>${esc(mine)}</p></section>
        <section class="df-c df-c-real"><h2>Ce qui se passe vraiment</h2><p>${d.reel}</p></section>
        <section class="df-c df-c-verdict" data-focus><h2>${ok ? 'Bien vu' : idk ? 'Maintenant tu sais' : 'Pas tout à fait'}</h2>
          <p>${ok ? 'Ton pari était juste. Reste à savoir pourquoi : c’est ça qui compte.' : idk ? 'Tu n’avais pas d’idée, et c’est honnête. Voyons pourquoi ça marche comme ça.' : esc(why || 'Ce n’est pas ce qui se passe.') + ' Ce n’est pas grave : c’est en se trompant qu’on retient.'}</p></section>
        <p class="df-actions"><button type="button" class="btn" data-next>Pourquoi ? ${ICON('arrow')}</button></p>
      </div>`;
    }

    /* 4 — the explanation */
    function pourquoi() {
      const done = Boolean((C.get(d.id) || {}).encre);
      return `<div class="df-why">
        <p class="df-q" data-focus>${esc(d.pourquoi.q)}</p>
        <div class="df-opts df-opts-why" role="group" aria-label="Choisis l’explication">
          ${d.pourquoi.options.map((o, i) => `<button type="button" data-why="${i}" ${done && i === d.pourquoi.ok ? 'aria-pressed="true"' : ''}><kbd>${LETTERS[i]}</kbd><span>${esc(o[0])}</span></button>`).join('')}
        </div>
        <p class="df-fb" data-fb aria-live="polite"></p>
        <div class="df-expl" data-expl ${done ? '' : 'hidden'}><p>${esc(d.pourquoi.explication)}</p>
          <p class="df-actions"><button type="button" class="btn" data-next>Et chez nous ? ${ICON('arrow')}</button></p></div>
      </div>`;
    }

    /* 5 — what it changes for Senegal, the real-world experiment, what next */
    function chezNous() {
      const n = nextDefi(d);
      return `<div class="df-home">
        <div class="df-home-main">
          <p class="df-home-txt" data-focus>${d.chezNous.texte}</p>
          <ul class="df-links">${d.chezNous.liens.map(([t, h]) => `<li><a href="${R}${h}">${esc(t)} ${ICON('arrow')}</a></li>`).join('')}</ul>
        </div>
        <aside class="df-home-side">
          ${d.experience ? `<a class="df-side-a" href="${R}experience.html?id=${d.experience}">${ICON('etabli')}<span><b>Fais-le pour de vrai</b>Une expérience avec du matériel simple, à l’Établi</span></a>` : ''}
          <a class="df-side-a" href="${R}veillee.html?id=${d.id}">${ICON('projector')}<span><b>En classe</b>Joue ce défi avec toute la classe : la Veillée</span></a>
          <a class="df-side-a df-next" href="${R}defi.html?id=${n.id}">${ICON('arrow')}<span><b>Défi suivant</b>${esc(n.titre)}</span></a>
        </aside>
        <p class="df-src">Sources&nbsp;: ${d.sources.map(([t, u]) => `<a href="${u}" rel="noopener">${esc(t)}</a>`).join(' · ')}. Les autres chiffres sont calculés par le moteur physique du site.</p>
        <p class="df-again"><button type="button" class="link-btn" data-restart>Rejouer ce défi</button> Ton carnet te reposera une question dans quelques jours, sur une autre situation.</p>
      </div>`;
    }

    el.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t || !el.contains(t)) return;
      const cur = Number(el.querySelector('.df').dataset.step);
      if (t.dataset.go) { show(Number(t.dataset.go), true); return; }
      if (t.dataset.pari != null) {
        const i = Number(t.dataset.pari);
        C.pari(d.id, i, i === d.pari.ok);
        if (el.dataset.mode === 'home') { C.etape(d.id, 2); location.href = R + 'defi.html?id=' + d.id; return; }
        show(2, true); return;
      }
      if (t.dataset.why != null) {
        const i = Number(t.dataset.why), fb = body.querySelector('[data-fb]');
        if (i === d.pourquoi.ok) {
          t.setAttribute('aria-pressed', 'true'); fb.textContent = '';
          body.querySelectorAll('[data-why]').forEach(b => { if (b !== t) b.disabled = true; });
          body.querySelector('[data-expl]').hidden = false;
          C.encre(d.id);
          body.querySelector('[data-expl] [data-next]').focus();
        } else {
          t.classList.add('no'); t.disabled = true;
          fb.textContent = d.pourquoi.options[i][1];
        }
        return;
      }
      if (t.hasAttribute('data-next')) { show(cur + 1, true); return; }
      if (t.hasAttribute('data-restart')) { essaiOk = false; show(1, true); }
    });

    // keyboard 1, 2, 3 for the bet and the explanation (when focus is not in a field)
    (el.dataset.mode === 'home' ? el : document).addEventListener('keydown', e => {
      const n = digitOf(e);
      if (!n || e.ctrlKey || e.metaKey || e.altKey || (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], .gl-palette'))) return;
      const b = body.querySelector(`[data-pari="${n - 1}"], [data-why="${n - 1}"]:not([disabled])`);
      if (b) { e.preventDefault(); b.click(); }
    });

    addEventListener('message', e => {
      const m = e.data; if (!m || m.gl !== 'challenge' || !d.essai.ch) return;
      const frame = body.querySelector('iframe'); if (frame && e.source !== frame.contentWindow) return;
      if (m.sim !== d.essai.ch[0] || m.ch !== d.essai.ch[1]) return;
      essaiOk = true;
      const st = body.querySelector('[data-state]'), nb = body.querySelector('.df-essai [data-next]');
      if (st) { st.innerHTML = ICON('check') + 'Réussi'; st.classList.add('ok'); }
      if (nb) { nb.classList.remove('btn-line'); nb.innerHTML = 'Réussi, je compare ' + ICON('arrow'); }
    });

    const e0 = C.get(d.id);
    show(!e0 || e0.pari == null ? 1 : e0.encre ? 5 : Math.min(Math.max(e0.etape || 2, 2), 4), false);
  }

  /* no id: the list of défis by floor */
  function list(R, H) {
    const mark = { vierge: '', crayon: 'commencé', encre: 'compris', couleur: 'maîtrisé' };
    return `<div class="df-list"><${H}>Les défis</${H}><p class="df-lead">Chaque défi suit la même boucle : tu paries, tu essaies, tu compares, tu comprends pourquoi, puis tu vois ce que ça change au Sénégal.</p>
      ${DATA.etages.map(e => { const ds = DATA.list.filter(x => x.etage === e.id); return ds.length ? `<section><h2>${e.alt} · ${esc(e.nom)}</h2><ul>${ds.map(x => `<li class="st-${C.etat(x.id)}"><a href="${R}defi.html?id=${x.id}"><b>${esc(x.titre)}</b><span>${esc(x.notion)} · ${x.duree} min</span></a>${mark[C.etat(x.id)] ? `<em>${mark[C.etat(x.id)]}</em>` : ''}</li>`).join('')}</ul></section>` : ''; }).join('')}</div>`;
  }

  document.querySelectorAll('[data-defi]').forEach(mount);
  window.GLDefi = { mount, today, digitOf };
})();
