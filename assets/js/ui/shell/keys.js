/* SenSpaceLab — keyboard (GLKeys). docs/v7/contrats.md §4. Plan §3.4.
 * Classic <script> (window.GLKeys) and CommonJS (tests/unit/keys.test.js): the matching logic is pure.
 *
 * Reading rules (AZERTY-safe):
 *   letters by e.key (lower case)  · digits by e.code (Digit1 / Numpad1)  · "?" and symbols by e.key
 *   no single-key shortcut while typing (input, textarea, select, contenteditable) or on a range slider
 *   Ctrl 1-9, Ctrl Shift C and Ctrl Shift S are forbidden (browser shortcuts).
 * Spec strings: 'mod+k' (Ctrl or Cmd), 'shift+r', 'ctrl+\\', 'ctrl+.', 'shift+f10', '?', '/', 'escape', 'space', 'enter',
 *   'arrowup', 'digit1' (any layout), 'g c' (sequence: G then C within 1 000 ms), ',' '.' '[' ']'.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GLKeys = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const SEQ_MS = 1000;
  const NAMES = { space: ' ', esc: 'escape', del: 'delete', up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright', plus: '+' };
  const FORBIDDEN = [/^(mod|ctrl)\+[1-9]$/, /^(mod|ctrl)\+shift\+c$/, /^(mod|ctrl)\+shift\+s$/];

  /** 'mod+shift+k' -> { mod, ctrl, shift, alt, key, code } ; 'g c' -> [step, step] */
  function parseStep(s) {
    const st = { mod: false, ctrl: false, shift: false, alt: false, key: null, code: null };
    const parts = s.trim().toLowerCase().split('+');
    let key = parts.pop();
    if (key === '' && parts.length) { parts.pop(); key = '+'; }
    for (const p of parts) {
      if (p === 'mod' || p === 'cmd' || p === 'meta') st.mod = true;
      else if (p === 'ctrl') st.ctrl = true;
      else if (p === 'shift') st.shift = true;
      else if (p === 'alt') st.alt = true;
      else throw new Error('GLKeys: unknown modifier ' + p);
    }
    const d = key.match(/^(?:digit|numpad)?([0-9])$/);
    if (d) st.code = 'Digit' + d[1];
    else st.key = NAMES[key] || key;
    return st;
  }
  function parse(spec) {
    if (FORBIDDEN.some(r => r.test(spec.trim().toLowerCase()))) throw new Error('GLKeys: forbidden shortcut ' + spec);
    return spec.trim().split(/\s+(?=\S)/).filter(Boolean).map(parseStep);
  }
  const isLetter = k => typeof k === 'string' && /^[a-zà-ÿ]$/.test(k);

  /** Does a keydown event match ONE step? (pure: works on any object with key/code/ctrlKey/metaKey/shiftKey/altKey) */
  function matchStep(e, st) {
    const mod = !!(e.ctrlKey || e.metaKey);
    if (st.mod && !mod) return false;
    if (st.ctrl && !e.ctrlKey) return false;
    if (!st.mod && !st.ctrl && mod) return false;
    if (st.alt !== !!e.altKey) return false;
    if (st.code) {
      if (e.code !== st.code && e.code !== st.code.replace('Digit', 'Numpad')) return false;
      return st.shift ? !!e.shiftKey : true;   // AZERTY: digits come with Shift or not, read the physical key
    }
    const key = String(e.key || '').toLowerCase();
    if (key !== st.key) return false;
    if (isLetter(st.key) || st.key.length > 1) return st.shift === !!e.shiftKey;   // letters and named keys: Shift must match
    return st.shift ? !!e.shiftKey : true;   // symbols ('?', '/', ',', '[', '\\'): Shift depends on the layout, ignore it
  }
  function matches(e, spec) { const steps = typeof spec === 'string' ? parse(spec) : spec; return steps.length === 1 && matchStep(e, steps[0]); }

  /** Is the user typing? (no single-key shortcut there) */
  function isTyping(t) {
    if (!t || !t.tagName) return false;
    const tag = t.tagName.toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (tag === 'input') return !['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'file'].includes((t.type || 'text').toLowerCase());
    if (t.isContentEditable || (t.getAttribute && (t.getAttribute('contenteditable') === 'true' || t.getAttribute('role') === 'textbox'))) return true;
    return false;
  }
  const hasModifier = st => st.mod || st.ctrl || st.alt;

  /** Human label in French: 'Ctrl K', 'G puis A', 'Maj R', '1', 'Espace'. */
  const KEY_LABEL = { ' ': 'Espace', escape: 'Échap', enter: 'Entrée', arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', tab: 'Tab', delete: 'Suppr', backspace: 'Retour', f10: 'F10' };
  function label(spec) {
    return parse(spec).map(st => {
      const k = st.code ? st.code.replace('Digit', '') : (KEY_LABEL[st.key] || (st.key.length === 1 ? st.key.toUpperCase() : st.key));
      return [st.mod || st.ctrl ? 'Ctrl' : '', st.alt ? 'Alt' : '', st.shift ? 'Maj' : '', k].filter(Boolean).join(' ');
    }).join(' puis ');
  }

  /* ------------------------------------------------------------ binding (browser only) */
  const bindings = [];
  let pending = null, pendingTimer = 0, indicator = null;
  function showIndicator(text) {
    if (!root.document) return;
    if (!indicator) { indicator = document.createElement('div'); indicator.className = 'gl-gseq'; indicator.setAttribute('aria-hidden', 'true'); document.body.appendChild(indicator); }
    indicator.textContent = text; indicator.classList.toggle('is-on', !!text);
  }
  function clearPending() { pending = null; clearTimeout(pendingTimer); showIndicator(''); }

  /** bind(spec, handler(e), { allowInInput, preventDefault = true, when }) -> unbind() */
  function bind(spec, handler, opts = {}) {
    const b = { spec, steps: parse(spec), handler, opts };
    bindings.push(b);
    return () => { const i = bindings.indexOf(b); if (i >= 0) bindings.splice(i, 1); };
  }
  function onKeydown(e) {
    const typing = isTyping(e.target);
    const onRange = !!(e.target && e.target.tagName === 'INPUT' && e.target.type === 'range');
    const usable = b => (!b.opts.when || b.opts.when(e)) && (hasModifier(b.steps[0]) || b.opts.allowInInput || (!typing && !onRange));
    const fire = b => { if (b.opts.preventDefault !== false) e.preventDefault(); b.handler(e); };
    if (pending) {
      const cands = pending; clearPending();
      const hit = cands.find(b => usable(b) && matchStep(e, b.steps[1]));
      if (hit) { fire(hit); return; }
      if (e.key === 'Escape') return;
    }
    if (e.defaultPrevented) return;
    const seq = bindings.filter(b => b.steps.length === 2 && usable(b) && matchStep(e, b.steps[0]));
    if (seq.length && !e.repeat) {
      pending = seq;
      showIndicator(label(seq[0].spec).split(' puis ')[0] + '…');
      pendingTimer = setTimeout(clearPending, SEQ_MS);
      return;
    }
    for (let i = bindings.length - 1; i >= 0; i--) {
      const b = bindings[i];
      if (b.steps.length === 1 && usable(b) && matchStep(e, b.steps[0])) { fire(b); return; }
    }
  }
  if (root.document) root.document.addEventListener('keydown', onKeydown);

  return { SEQ_MS, parse, matches, matchStep, isTyping, label, bind, list: () => bindings.map(b => ({ spec: b.spec, label: label(b.spec), opts: b.opts })), _onKeydown: onKeydown };
});
