/* Simulation « Décode un vrai message » (id: decodeur) — v7 instrument (agent G2).
 * The real GaindéSat-1A beacon (158 bytes, SatNOGS observation 12246473), shown as a hex editor.
 * Engine: GLBeacon (tests/unit/beacon.test.js), GLPhysics.decodeBatteryVoltage / toBinary.
 * Address parameters (bounded, never complete a challenge): ?byte=0..157 (simkit, slider id), ?view=hex|ascii|bits,
 * ?frame=12246473 (the only frame available; any other value is ignored).
 */
(function () {
  'use strict';
  const B = window.GLBeacon, P = window.GLPhysics, S = window.GLSim;
  const $ = s => document.querySelector(s);
  const bytes = B.parseHex(window.GL_BEACON.hex);
  const head = B.ax25Header(bytes);
  const TEXT = 'GAINDESAT', TEXT_AT = B.findText(bytes, TEXT);
  const VOLT_BYTE = B.FIELDS.find(f => f.key === 'bat_voltage').start; // 39
  const REG = i => i < 7 ? 'dest' : i < 14 ? 'src' : i < 16 ? 'ctrl' : i < 86 ? 'info' : i < 134 ? 'block' : 'text';
  const REG_LABEL = { dest: 'en-tête AX.25 : destinataire', src: 'en-tête AX.25 : émetteur', ctrl: 'en-tête AX.25 : contrôle', info: 'champs de mesure', block: 'bloc de 48 octets (non documenté)', text: 'texte (24 octets)' };
  const esc = c => c.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const list = [
    { id: 'tension', title: 'Calcule la tension de la batterie', hint: `Octet n° ${VOLT_BYTE}, 1 unité = 20 mV : écris ta réponse dans le carnet`, points: 10 },
    { id: 'nom', title: 'Trouve le nom caché dans la trame', hint: 'Affiche la trame en lettres (ASCII) et clique sur le mot', points: 20 },
    { id: 'ax25', title: 'Décode l’indicatif du destinataire', hint: 'Mode expert : décale chaque octet de l’en-tête d’un bit', points: 20 },
  ];
  const ch = S.challenges('decodeur', list, $('[data-challenges]'));
  const state = { view: 'hex', sel: VOLT_BYTE, shift: false };
  // an address parameter never completes a challenge: challenges count from the first gesture of the user
  let armed = false;
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { armed = true; }, { once: true, capture: true }));
  const qp = S.parseParams ? S.parseParams(location.search, { view: { type: 'enum', values: ['hex', 'ascii', 'bits', 'bytes'] }, frame: { type: 'enum', values: ['12246473'] }, byte: { type: 'int', min: 0, max: 157 } }).values : {};
  if (qp.view === 'ascii') state.view = 'ascii';
  if (qp.byte != null) state.sel = qp.byte;

  /* ------------------------------------------------------------ grid: 16 bytes per row, 8 on a phone (cells a finger can hit) */
  const grid = $('[data-grid]');
  const narrowMq = window.matchMedia ? window.matchMedia('(max-width: 599px)') : null;
  let cells = [], COLS = 16;
  function buildGrid() {
    COLS = narrowMq && narrowMq.matches ? 8 : 16;
    grid.classList.toggle('dc-8', COLS === 8);
    let html = '';
    for (let r = 0; r < Math.ceil(bytes.length / COLS); r++) {
      html += `<div class="dc-row" role="row"><span class="dc-off" aria-hidden="true">${String(r * COLS).padStart(3, '0')}</span>`;
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (i >= bytes.length) { html += '<span class="dc-cell dc-empty"></span>'; continue; }
        html += `<button type="button" role="gridcell" class="dc-cell dc-${REG(i)}" data-i="${i}"></button>`;
      }
      html += '</div>';
    }
    grid.innerHTML = html;
    cells = Array.from(grid.querySelectorAll('button.dc-cell'));
  }
  function cellText(i) {
    const b = bytes[i];
    if (state.shift && i < 14 && i % 7 !== 6) return esc(String.fromCharCode(b >> 1));
    if (state.view === 'ascii') { const a = B.ascii(b); return a === null ? '<i>·</i>' : a === ' ' ? '<i>␣</i>' : esc(a); }
    return B.hex2(b);
  }
  let selField = null;
  function paintGrid() {
    selField = B.fieldAt(state.sel) || null;
    grid.classList.toggle('dc-ascii', state.view === 'ascii');
    for (const el of cells) {
      const i = +el.dataset.i;
      el.innerHTML = cellText(i);
      el.classList.toggle('sel', i === state.sel);
      el.classList.toggle('is-field', !!selField && i !== state.sel && i >= selField.start && i < selField.start + selField.size);
      el.setAttribute('aria-selected', String(i === state.sel));
      el.setAttribute('aria-label', `Octet ${i} : ${B.hex2(bytes[i])}`);
    }
  }
  grid.addEventListener('click', e => { const el = e.target.closest('button.dc-cell'); if (el) byteR.set(+el.dataset.i); });
  grid.addEventListener('keydown', e => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }[e.key];
    if (d == null) return; e.preventDefault();
    const n = Math.min(Math.max(state.sel + d, 0), bytes.length - 1); byteR.set(n);
    const el = cells[n]; if (el) el.focus();
  });

  /* ------------------------------------------------------------ decoding chain + panel */
  const chain = $('[data-chain]'), res = $('[data-result]'), big = $('[data-result-big]'), txt = $('[data-result-text]'), exp = $('[data-expert-box]');
  const p2 = n => String(n).padStart(2, '0');
  const dateFr = s => { const d = new Date(s * 1000); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} à ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`; };
  const fmtV = mv => `${S.fmt(mv / 1000, 2)} V`;
  function physical(f, v) {
    if (f.unit === 'mV') return ch.isDone('tension') ? `${S.fmt(v, 0)} mV = ${fmtV(v)}` : '? (à toi de calculer)';
    if (f.key === 'timestamp') return `${S.fmt(v, 0)} s depuis le 1/1/1970, soit le ${dateFr(v)} UTC`;
    return `${S.fmt(v, 0)}${f.unit ? ' ' + f.unit : ''}`;
  }
  function update() {
    const i = state.sel, b = bytes[i], bits = B.bits(b), on = bits.filter(x => x.bit);
    const reg = REG(i), f = B.fieldAt(i), a = B.ascii(b);
    const steps = [];
    steps.push(`<div class="dc-step"><span class="dc-sl">Octet n° ${i}</span><span class="dc-sv dc-mono">${B.hex2(b)}</span><span class="dc-sn">hexadécimal</span></div>`);
    steps.push(`<div class="dc-step dc-bits"><span class="dc-sl">Binaire</span><span class="dc-bitrow">${bits.map(x => `<span class="dc-bit ${x.bit ? 'on' : ''}"><b>${x.bit}</b><small>${x.weight}</small></span>`).join('')}</span></div>`);
    steps.push(`<div class="dc-step"><span class="dc-sl">Décimal</span><span class="dc-sv">${b}</span><span class="dc-sn">${on.length ? on.map(x => x.weight).join(' + ') : '0'}</span></div>`);
    let meaning = '';
    if (state.shift && i < 14 && i % 7 !== 6) meaning = `${b} ÷ 2 = ${b >> 1} → « ${esc(String.fromCharCode(b >> 1))} »`;
    else if (f && f.size === 1) meaning = `${esc(f.label)} : ${f.scale !== 1 ? `${b} × ${f.scale} ${f.unit} = ` : ''}${physical(f, B.value(bytes, f))}`;
    else if (f) meaning = `${esc(f.label)} (${f.size} octets, du n° ${f.start} au n° ${f.start + f.size - 1}) : ${physical(f, B.value(bytes, f))}`;
    else if (reg === 'text' || (state.view === 'ascii' && a)) meaning = a === null ? 'pas une lettre' : a === ' ' ? 'une espace (code 32)' : `la lettre « ${esc(a)} » en ASCII`;
    else if (i === 14) meaning = 'contrôle 03 : trame « UI » (message sans accusé de réception)';
    else if (i === 15) meaning = 'f0 : pas de protocole au-dessus d’AX.25';
    else if (reg === 'block') meaning = 'bloc non documenté : on ne l’interprète pas';
    else if (reg === 'dest' || reg === 'src') meaning = i % 7 === 6 ? 'octet de fin d’adresse (numéro SSID)' : 'une lettre d’indicatif, codée bizarrement : passe en mode expert';
    else meaning = 'champ non vérifié : on ne l’interprète pas';
    steps.push(`<div class="dc-step dc-mean"><span class="dc-sl">Ce que ça veut dire</span><span class="dc-sm">${meaning}</span></div>`);
    chain.innerHTML = steps.join('');

    big.textContent = String(b);
    txt.textContent = `Octet n° ${i}, ${REG_LABEL[reg]}. ${B.hex2(b)} en hexadécimal = ${B.bits(b).map(x => x.bit).join('')} en binaire = ${b} en décimal.`;
    res.dataset.state = '';
    if (reg === 'text' && i >= TEXT_AT && i < TEXT_AT + TEXT.length && state.view === 'ascii') {
      if (armed) ch.complete('nom');
      res.dataset.state = 'ok';
      txt.textContent = `Les octets ${TEXT_AT} à ${TEXT_AT + TEXT.length - 1} donnent « ${TEXT} » : le satellite signe chaque message de son nom.`;
    }
    const hx = B.hex2(b);
    exp.innerHTML = [
      `<span class="k">${hx}</span> = ${parseInt(hx[0], 16)} × 16 + ${parseInt(hx[1], 16)} = <span class="v">${b}</span>`,
      `<span class="k">binaire</span> ${B.bits(b).map(x => x.bit).join('')} = ${on.length ? on.map(x => x.weight).join(' + ') : '0'}`,
      i < 14 && i % 7 !== 6 ? `<span class="k">AX.25</span> ${b} >> 1 = ${b >> 1} = « ${esc(String.fromCharCode(b >> 1))} »` : `<span class="k">ASCII</span> ${a === null ? 'non imprimable' : `« ${esc(a)} »`}`,
      `<span class="k">en-tête</span> ${head.src.call}-${head.src.ssid} → ${ch.isDone('ax25') ? `${head.dest.call}-${head.dest.ssid}` : '??????'} · ${B.hex2(head.control)} · ${B.hex2(head.pid)}`,
    ].join('<br>');
    paintGrid();
    if (S.status) S.status([`octet ${i}`, `0x${B.hex2(b)}`, `${B.bits(b).map(x => x.bit).join('')}`, `${b}`, REG_LABEL[reg]], 'trame réelle · SatNOGS 12246473');
  }

  /* ------------------------------------------------------------ controls */
  $('#byte').value = String(state.sel);
  const byteR = S.range($('#byte'), $('#byte-out'), v => `n° ${v}`, v => { state.sel = v; update(); });
  $('[data-view-frame]').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.value === state.view)));
  S.seg($('[data-view-frame]'), v => { state.view = v; if (cells.length) update(); });
  $('[data-shift]').addEventListener('change', e => { state.shift = e.target.checked; update(); });
  document.querySelectorAll('[data-expert-toggle]').forEach(i => i.addEventListener('change', () => { if (!i.checked) { state.shift = false; $('[data-shift]').checked = false; update(); } }));

  /* ------------------------------------------------------------ notebook answers */
  function feedback(key, ok, msg) { const el = $(`[data-fb="${key}"]`); el.textContent = msg; el.className = 'ins-fb ' + (ok ? 'ok' : 'ko'); }
  $('[data-answer="volt"]').addEventListener('submit', e => {
    e.preventDefault();
    const raw = $('#a-volt').value.trim().replace(/\s/g, '').replace(',', '.').replace(/v$/i, '');
    const x = parseFloat(raw), target = P.decodeBatteryVoltage(bytes[VOLT_BYTE]);
    if (!isFinite(x)) return feedback('volt', false, 'Écris un nombre, par exemple 3,75.');
    const volts = x > 100 ? x / 1000 : x;
    if (Math.abs(volts - target) < 0.006) {
      ch.complete('tension'); update();
      return feedback('volt', true, `Exact : ${bytes[VOLT_BYTE]} × 20 mV = ${S.fmt(bytes[VOLT_BYTE] * 20, 0)} mV = ${S.fmt(target, 2)} V. La batterie était presque pleine.`);
    }
    if (Math.round(x) === bytes[VOLT_BYTE]) return feedback('volt', false, `${bytes[VOLT_BYTE]} est la valeur brute de l’octet : multiplie-la par 20 mV, puis passe en volts.`);
    feedback('volt', false, `Pas encore. Choisis l’octet n° ${VOLT_BYTE}, lis sa valeur en décimal, puis multiplie par 20 mV (1 V = 1 000 mV).`);
  });
  $('[data-answer="dest"]').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#a-dest').value.trim().toUpperCase().replace(/-0$/, '');
    if (v === head.dest.call) { ch.complete('ax25'); update(); return feedback('dest', true, `Exact : le message est adressé à ${head.dest.call}, et l’émetteur signe ${head.src.call} (octets 7 à 12).`); }
    feedback('dest', false, 'Pas encore. Active « décaler d’un bit » et lis les octets 0 à 5 dans la grille.');
  });

  buildGrid(); update();
  if (narrowMq) { const rebuild = () => { buildGrid(); update(); }; if (narrowMq.addEventListener) narrowMq.addEventListener('change', rebuild); else if (narrowMq.addListener) narrowMq.addListener(rebuild); }
  if (S.mount) S.mount({
    step: d => byteR.set(Math.min(bytes.length - 1, Math.max(0, state.sel + d))),
    reset: () => { $('[data-view-frame] [data-value="hex"]').click(); if (state.shift) { state.shift = false; $('[data-shift]').checked = false; } byteR.set(0); },
  });
  window.GLDecodeurTest = { bytes, state, byteR, ch };

  /* ------------------------------------------------------------ ?demo=1 */
  if (/[?&]demo=1/.test(location.search)) {
    const submit = (id, key, val) => { $(id).value = val; $(`[data-answer="${key}"]`).requestSubmit(); };
    const steps = [
      () => byteR.set(VOLT_BYTE),
      () => submit('#a-volt', 'volt', '4,02'),
      () => $('[data-view] [data-value="ascii"]').click(),
      () => byteR.set(TEXT_AT),
      () => { const s = $('[data-shift]'); if (document.documentElement.classList.contains('expert')) { s.checked = true; s.dispatchEvent(new Event('change')); byteR.set(0); submit('#a-dest', 'dest', head.dest.call); } },
      () => { $('[data-view-frame] [data-value="hex"]').click(); byteR.set(VOLT_BYTE); },
    ];
    let i = 0; const next = () => { if (i < steps.length) { steps[i++](); setTimeout(next, 1100); } };
    setTimeout(next, 300);
  }
})();
