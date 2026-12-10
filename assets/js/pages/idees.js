/* SenSpaceLab v7 — idees.html : Tableau d'idées (lot F, agent F4). Plan docs/11_refonte_v7.md §5.2 and §3.4.
 * Cards on a canvas, votes 1-2-3 read by physical key (e.code through GLKeys: AZERTY « & » votes 1), meeting mode for a
 * projector (?projector=1 or P), sharing by .senspacelab.json file (export / import that merges cards and votes), no real
 * time (said in the interface). Stored on the device only: localStorage key senspacelab.atelier.ideas.v1.
 * Classic script, no fetch, works over file://.
 */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const app = $('.id-app'); if (!app) return;
  const KEY = 'senspacelab.atelier.ideas.v1';
  const SCHEMA = 'senspacelab.ideas/1';
  const LEGACY_SCHEMA = 'gaindelab.ideas/1';   // legacy name: boards saved before 7/12/2026 still import
  const CATS = { besoin: 'Besoin', idee: 'Idée', question: 'Question', risque: 'Risque' };
  const CARD_W = 232, BOARD_W = 2400, BOARD_H = 1600, GRID = 8;
  const board = $('[data-board]'), sizer = $('[data-sizer]'), canvas = $('[data-canvas]');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nf = x => Number(x).toLocaleString('fr-FR');
  const uid = () => 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const snap = x => Math.round(x / GRID) * GRID;

  /* ------------------------------------------------------------------ state and storage */
  function example() {
    return { name: 'Mission pour le fleuve', cards: [
      { id: uid() + 'a', x: 48, y: 48, cat: 'besoin', text: 'Savoir plus tôt quand le fleuve monte à Bakel.', points: 0, votes: 0 },
      { id: uid() + 'b', x: 312, y: 48, cat: 'idee', text: 'Des capteurs de niveau au bord du fleuve qui envoient leur mesure à un satellite.', points: 0, votes: 0 },
      { id: uid() + 'c', x: 576, y: 48, cat: 'question', text: 'Qui reçoit l’alerte, et comment arrive-t-elle au village ?', points: 0, votes: 0 },
      { id: uid() + 'd', x: 312, y: 264, cat: 'risque', text: 'Un capteur volé ou emporté par la crue.', points: 0, votes: 0 },
    ] };
  }
  function normalize(b) {
    const out = { name: String((b && b.name) || 'Tableau d’idées').slice(0, 80), cards: [] };
    for (const c of (b && Array.isArray(b.cards) ? b.cards : [])) {
      if (!c || typeof c !== 'object') continue;
      out.cards.push({ id: String(c.id || uid()), x: clamp(+c.x || 0, 0, BOARD_W - CARD_W), y: clamp(+c.y || 0, 0, BOARD_H - 120),
        cat: CATS[c.cat] ? c.cat : 'idee', text: String(c.text || '').slice(0, 600), points: Math.max(0, Math.round(+c.points || 0)), votes: Math.max(0, Math.round(+c.votes || 0)) });
    }
    return out;
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1 && s.board) return normalize(s.board); } catch (e) { /* first visit or bad data */ }
    return normalize(example());
  }
  let state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, updated: new Date().toISOString(), board: state })); } catch (e) { /* storage full or blocked */ } }
  const clone = o => JSON.parse(JSON.stringify(o));

  /* ------------------------------------------------------------------ undo (GLUndo, contrats §4.6) */
  const undo = window.GLUndo ? GLUndo.create({ limit: 100 }) : null;
  function commit(label, mutate, key) {
    const before = clone(state);
    mutate(state);
    const after = clone(state);
    save(); render();
    if (undo) undo.push({ label, key, undo: () => { state = clone(before); save(); render(); }, redo: () => { state = clone(after); save(); render(); } });
    syncUndo();
  }
  function syncUndo() { $('[data-undo]').disabled = !(undo && undo.canUndo()); $('[data-redo]').disabled = !(undo && undo.canRedo()); }
  function doUndo() { if (undo && undo.canUndo()) { undo.undo(); syncUndo(); } }
  function doRedo() { if (undo && undo.canRedo()) { undo.redo(); syncUndo(); } }

  /* ------------------------------------------------------------------ rendering */
  let focusId = null;
  function cardHtml(c) {
    return `<article class="id-card" role="listitem" tabindex="0" data-id="${esc(c.id)}" data-cat="${c.cat}" aria-label="${esc(CATS[c.cat])} : ${esc(c.text || 'carte vide')}, ${c.points} point${c.points > 1 ? 's' : ''}" style="transform: translate(${c.x}px, ${c.y}px)">
      <header class="id-card-head" data-grip>
        <label class="sr-only" for="cat-${esc(c.id)}">Catégorie</label>
        <select class="id-cat" id="cat-${esc(c.id)}" data-cat-select>${Object.keys(CATS).map(k => `<option value="${k}"${k === c.cat ? ' selected' : ''}>${CATS[k]}</option>`).join('')}</select>
        <span class="id-points" title="${c.votes} vote${c.votes > 1 ? 's' : ''}"><b>${nf(c.points)}</b> pt${c.points > 1 ? 's' : ''}</span>
        <button class="id-x" type="button" data-del aria-label="Retirer la carte"><svg width="14" height="14" aria-hidden="true"><use href="#i-close"/></svg></button>
      </header>
      <label class="sr-only" for="txt-${esc(c.id)}">Texte de la carte</label>
      <textarea class="id-text" id="txt-${esc(c.id)}" data-text rows="4" maxlength="600" placeholder="Écris une idée…">${esc(c.text)}</textarea>
      <footer class="id-card-foot"><span>Voter</span>${[1, 2, 3].map(n => `<button type="button" class="id-vote" data-vote="${n}" aria-label="Donner ${n} point${n > 1 ? 's' : ''}">+${n}</button>`).join('')}</footer>
    </article>`;
  }
  function render() {
    const active = document.activeElement, keepText = active && active.matches('[data-text]') ? active.closest('.id-card').dataset.id : null;
    const caret = keepText ? [active.selectionStart, active.selectionEnd] : null;
    board.innerHTML = state.cards.map(cardHtml).join('');
    $('[data-empty]').hidden = state.cards.length > 0;
    const nm = $('[data-name]'); if (document.activeElement !== nm) nm.value = state.name;
    $('[data-crumb-name]').textContent = state.name;
    renderRank();
    const votes = state.cards.reduce((s, c) => s + c.votes, 0);
    if (window.GLShell) GLShell.status('main', `Sans temps réel · ${state.cards.length} carte${state.cards.length > 1 ? 's' : ''} · ${votes} vote${votes > 1 ? 's' : ''} · enregistré sur cet appareil`);
    if (keepText) { const t = $(`.id-card[data-id="${CSS.escape(keepText)}"] [data-text]`); if (t) { t.focus(); t.setSelectionRange(caret[0], caret[1]); } }
    else if (focusId) { const c = cardEl(focusId); if (c && (!active || active === document.body || !board.contains(active) || active.closest('.id-card'))) c.focus({ preventScroll: true }); }
  }
  function renderRank() {
    const ranked = state.cards.filter(c => c.points > 0).sort((a, b) => b.points - a.points || b.votes - a.votes);
    $('[data-rank]').innerHTML = ranked.length ? ranked.map(c => `<li><button type="button" class="id-rank-item" data-goto="${esc(c.id)}"><span class="id-rank-pts">${nf(c.points)}</span><span class="id-rank-text">${esc(c.text || 'Carte vide')}</span></button></li>`).join('')
      : '<li class="id-rank-none">Aucun vote pour l’instant.</li>';
  }
  const cardEl = id => board.querySelector(`.id-card[data-id="${CSS.escape(id)}"]`);
  const cardOf = id => state.cards.find(c => c.id === id);
  const focusedCard = () => { const a = document.activeElement; const c = a && a.closest && a.closest('.id-card'); return c ? c.dataset.id : null; };

  /* ------------------------------------------------------------------ actions */
  function addCard() {
    const r = canvas.getBoundingClientRect(), z = zoom();
    const x = snap(clamp((canvas.scrollLeft + r.width / 2) / z - CARD_W / 2 + (state.cards.length % 5) * 16, 0, BOARD_W - CARD_W));
    const y = snap(clamp((canvas.scrollTop + r.height / 3) / z + (state.cards.length % 5) * 16, 0, BOARD_H - 160));
    const c = { id: uid(), x, y, cat: 'idee', text: '', points: 0, votes: 0 };
    focusId = c.id;
    commit('Nouvelle carte', s => { s.cards.push(c); });
    const t = $('[data-text]', cardEl(c.id)); if (t) t.focus();
  }
  function removeCard(id) {
    const c = cardOf(id); if (!c) return;
    const idx = state.cards.indexOf(c);
    const next = state.cards[idx + 1] || state.cards[idx - 1];
    focusId = next ? next.id : null;
    commit('Carte retirée', s => { s.cards = s.cards.filter(x => x.id !== id); });
    if (window.GLToast) GLToast.show({ title: 'Carte retirée', body: c.text ? c.text.slice(0, 60) : '', undo: () => { doUndo(); focusId = id; render(); } });
  }
  function vote(id, n) {
    const c = cardOf(id); if (!c) return;
    focusId = id;
    commit(`Vote +${n}`, s => { const x = s.cards.find(k => k.id === id); x.points += n; x.votes += 1; });
    const el = cardEl(id); if (el) { el.classList.remove('is-voted'); void el.offsetWidth; el.classList.add('is-voted'); }
    announce(`${n} point${n > 1 ? 's' : ''} pour « ${c.text.slice(0, 40) || 'carte vide'} », ${cardOf(id).points} au total`);
  }
  function move(id, dx, dy) {
    focusId = id;
    commit('Déplacer la carte', s => { const x = s.cards.find(k => k.id === id); x.x = clamp(x.x + dx, 0, BOARD_W - CARD_W); x.y = clamp(x.y + dy, 0, BOARD_H - 120); }, 'move-' + id);
  }
  const live = document.createElement('p'); live.className = 'sr-only'; live.setAttribute('aria-live', 'polite'); app.appendChild(live);
  function announce(t) { live.textContent = t; }

  /* ------------------------------------------------------------------ events on cards */
  board.addEventListener('click', e => {
    const card = e.target.closest('.id-card'); if (!card) return;
    const id = card.dataset.id;
    const v = e.target.closest('[data-vote]'); if (v) { vote(id, +v.dataset.vote); return; }
    if (e.target.closest('[data-del]')) { removeCard(id); return; }
  });
  board.addEventListener('change', e => {
    const card = e.target.closest('.id-card'); if (!card) return;
    if (e.target.matches('[data-cat-select]')) { focusId = card.dataset.id; commit('Catégorie', s => { s.cards.find(k => k.id === card.dataset.id).cat = e.target.value; }); }
  });
  board.addEventListener('input', e => {
    if (!e.target.matches('[data-text]')) return;
    const id = e.target.closest('.id-card').dataset.id, val = e.target.value;
    // typing is grouped into one undo step (same key within 400 ms) and does not re-render the card being typed in
    const before = clone(state);
    cardOf(id).text = val;
    const after = clone(state);
    save(); renderRank();
    if (undo) undo.push({ label: 'Texte', key: 'text-' + id, undo: () => { state = clone(before); save(); render(); }, redo: () => { state = clone(after); save(); render(); } });
    syncUndo();
  });
  board.addEventListener('focusin', e => { const c = e.target.closest('.id-card'); if (c) focusId = c.dataset.id; });
  board.addEventListener('keydown', e => {
    const card = e.target.closest('.id-card'); if (!card) return;
    const id = card.dataset.id;
    if (e.target.matches('[data-text]')) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); card.focus(); } return; }
    if (e.target !== card) return;
    const step = e.shiftKey ? 64 : GRID * 2;
    const dirs = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (dirs[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); move(id, ...dirs[e.key]); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (meeting) spotlight(id); else { const t = $('[data-text]', card); t.focus(); t.setSelectionRange(t.value.length, t.value.length); } return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeCard(id); }
  });

  // drag by pointer: transform only during the gesture, one undo step at the end
  let drag = null;
  board.addEventListener('pointerdown', e => {
    const card = e.target.closest('.id-card');
    if (!card || e.button !== 0 || e.target.closest('textarea, select, button')) return;
    const c = cardOf(card.dataset.id), z = zoom();
    drag = { id: c.id, el: card, x0: e.clientX, y0: e.clientY, cx: c.x, cy: c.y, z, moved: false };
    try { card.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
    card.focus({ preventScroll: true });
  });
  board.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = (e.clientX - drag.x0) / drag.z, dy = (e.clientY - drag.y0) / drag.z;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true; drag.el.classList.add('is-drag');
    drag.nx = clamp(drag.cx + dx, 0, BOARD_W - CARD_W); drag.ny = clamp(drag.cy + dy, 0, BOARD_H - 120);
    drag.el.style.transform = `translate(${drag.nx}px, ${drag.ny}px)`;
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null; d.el.classList.remove('is-drag');
    if (d.moved) { focusId = d.id; commit('Déplacer la carte', s => { const x = s.cards.find(k => k.id === d.id); x.x = snap(d.nx); x.y = snap(d.ny); }); }
  };
  board.addEventListener('pointerup', endDrag); board.addEventListener('pointercancel', endDrag);

  $('[data-rank]').addEventListener('click', e => {
    const b = e.target.closest('[data-goto]'); if (!b) return;
    const el = cardEl(b.dataset.goto); if (!el) return;
    focusId = b.dataset.goto; el.scrollIntoView({ block: 'center', inline: 'center', behavior: reduced() ? 'auto' : 'smooth' }); el.focus({ preventScroll: true });
    if (window.GLInspector && matchMedia('(max-width: 1023px)').matches) GLInspector.rail('folded');
  });
  $('[data-name]').addEventListener('change', e => { const v = e.target.value.trim() || 'Tableau d’idées'; commit('Nom du tableau', s => { s.name = v.slice(0, 80); }); });

  /* ------------------------------------------------------------------ meeting mode (projector) */
  let meeting = false;
  const zoom = () => (meeting ? 1.35 : 1);
  function setMeeting(on) {
    meeting = !!on;
    app.dataset.meeting = String(meeting);
    document.documentElement.classList.toggle('id-meeting', meeting);
    const b = $('[data-meeting-btn]'); b.setAttribute('aria-pressed', String(meeting));
    b.querySelector('span').textContent = meeting ? 'Quitter la réunion' : 'Réunion'; b.setAttribute('aria-label', meeting ? 'Quitter le mode réunion' : 'Mode réunion');
    sizer.style.width = BOARD_W * zoom() + 'px'; sizer.style.height = BOARD_H * zoom() + 'px';
    board.style.setProperty('--z', zoom());
    if (!meeting) closeSpot();
  }
  function reduced() { return window.GLMotion && GLMotion.reduced ? GLMotion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches; }
  const spot = $('[data-spot]');
  function spotlight(id) {
    const c = cardOf(id); if (!c) return;
    spot.innerHTML = `<div class="id-spot-card" data-cat="${c.cat}" tabindex="-1"><p class="id-spot-cat">${esc(CATS[c.cat])}</p><p class="id-spot-text">${esc(c.text || 'Carte vide')}</p><p class="id-spot-pts"><b>${nf(c.points)}</b> point${c.points > 1 ? 's' : ''} · ${c.votes} vote${c.votes > 1 ? 's' : ''}</p><button class="btn btn-line" type="button" data-spot-close>Fermer <kbd>Échap</kbd></button></div>`;
    spot.hidden = false; spot.dataset.id = id;
    $('.id-spot-card', spot).focus();
  }
  function closeSpot() { if (spot.hidden) return; const id = spot.dataset.id; spot.hidden = true; spot.innerHTML = ''; const el = id && cardEl(id); if (el) el.focus({ preventScroll: true }); }
  spot.addEventListener('click', e => { if (e.target === spot || e.target.closest('[data-spot-close]')) closeSpot(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!spot.hidden) { e.preventDefault(); closeSpot(); return; }
    if (meeting && !(e.target.matches && e.target.matches('textarea, input, select'))) { e.preventDefault(); setMeeting(false); }
  });

  /* ------------------------------------------------------------------ file sharing (.senspacelab.json) */
  function exportFile() {
    const data = { schema: SCHEMA, exported: new Date().toISOString(), board: state };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `idees-${new Date().toISOString().slice(0, 10)}.senspacelab.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    if (window.GLToast) GLToast.show({ title: 'Fichier enregistré', body: a.download + ' : envoie-le, l’autre l’importe sur son appareil.', state: 'success' });
  }
  /** Merge: a card with the same id keeps its text (or takes the imported one if empty) and adds the imported votes. */
  function merge(into, from) {
    let added = 0, merged = 0;
    for (const c of from.cards) {
      const k = into.cards.find(x => x.id === c.id);
      if (!k) { into.cards.push(c); added++; } else { k.points += c.points; k.votes += c.votes; if (!k.text) k.text = c.text; merged++; }
    }
    return { added, merged };
  }
  function importText(text, name) {
    let data;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    if (!data || (data.schema !== SCHEMA && data.schema !== LEGACY_SCHEMA) || !data.board) {
      if (window.GLToast) GLToast.show({ title: 'Fichier non reconnu', body: `${name || 'Ce fichier'} n’est pas un tableau d’idées SenSpaceLab (.senspacelab.json).`, state: 'error' });
      return null;
    }
    const inc = normalize(data.board);
    let r = null;
    commit('Importer', s => { r = merge(s, inc); });
    if (window.GLToast) GLToast.show({ title: 'Tableau importé', body: `${r.added} carte${r.added > 1 ? 's' : ''} ajoutée${r.added > 1 ? 's' : ''}, ${r.merged} carte${r.merged > 1 ? 's' : ''} déjà là (votes additionnés).`, state: 'success', undo: doUndo });
    return r;
  }
  $('[data-export]').addEventListener('click', exportFile);
  $('[data-import]').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { importText(String(rd.result), f.name); e.target.value = ''; };
    rd.readAsText(f);
  });
  window.GLIdeas = { importText, state: () => clone(state), KEY, SCHEMA };

  /* ------------------------------------------------------------------ commands and keys (GLCommands, contrats §4.3) */
  $('[data-new]').addEventListener('click', addCard);
  $('[data-undo]').addEventListener('click', doUndo);
  $('[data-redo]').addEventListener('click', doRedo);
  $('[data-meeting-btn]').addEventListener('click', () => setMeeting(!meeting));
  if (window.GLCommands) {
    const reg = o => { try { GLCommands.register(o); } catch (e) { /* duplicate id */ } };
    reg({ id: 'atelier.idees-new', title: 'Nouvelle carte d’idée', group: 'Actions', keywords: 'idee carte tableau', shortcut: 'n', run: addCard });
    reg({ id: 'atelier.idees-meeting', title: 'Mode réunion du tableau d’idées', group: 'Actions', keywords: 'reunion projecteur tableau', shortcut: 'p', run: () => setMeeting(!meeting) });
    reg({ id: 'atelier.idees-export', title: 'Exporter le tableau d’idées', group: 'Actions', keywords: 'exporter fichier partager', run: exportFile });
    reg({ id: 'atelier.undo', title: 'Annuler', group: 'Actions', shortcut: 'mod+z', run: doUndo });
    reg({ id: 'atelier.redo', title: 'Rétablir', group: 'Actions', shortcut: 'mod+shift+z', run: doRedo });
    reg({ id: 'atelier.redo-y', title: 'Rétablir', group: 'Actions', shortcut: 'mod+y', bindKey: true, run: doRedo });
    [1, 2, 3].forEach(n => reg({ id: 'atelier.idees-vote' + n, title: `Donner ${n} point${n > 1 ? 's' : ''} à la carte choisie`, group: 'Actions', keywords: 'vote point', shortcut: String(n), when: () => !!focusedCard(), run: () => vote(focusedCard(), n) }));
  } else {
    document.addEventListener('keydown', e => {
      if (e.target.matches && e.target.matches('textarea, input, select')) return;
      const m = /^(?:Digit|Numpad)([123])$/.exec(e.code); if (m && focusedCard()) { e.preventDefault(); vote(focusedCard(), +m[1]); }
    });
  }

  /* ------------------------------------------------------------------ start */
  const params = new URLSearchParams(location.search);
  setMeeting(params.get('projector') === '1');
  render(); syncUndo();
})();
