/* SenSpaceLab — the shell (GLShell): fixed bar menus, tooltips, navigation shortcuts (G then …), shortcut sheet (?),
 * status bar slots. Loaded on every page after the other shell modules. docs/v7/contrats.md §3-§4.
 *
 *   GLShell.root                      relative path to the site root ('./' or '../'), from this script's src
 *   GLShell.url('atelier.html?t=x')   -> root + path (works from sims/)
 *   GLShell.toast(opts)               = GLToast.show
 *   GLShell.status(slot, textOrNode)  slot 'main' | 'end' of the status bar partial ([data-sb="…"])
 *   GLShell.showShortcuts()           the "?" sheet, generated from GLCommands (a shortcut shown is a shortcut that works)
 *   GLShell.toggleMenu(button, menu, fill?) ; GLShell.closeMenus()
 *   GLShell.space                     current space ('cours', 'simulations', … or '')
 *   GLShell.fold(keyOrEl, open?)      open/close a .gl-fold or .gl-drawer, returns its state
 *   GLShell.applyFolds(el)            restore remembered states in injected HTML (a MutationObserver already does it)
 */
(function (root) {
  'use strict';
  const me = document.currentScript && document.currentScript.getAttribute('src') || '';
  const ROOT = me.replace(/assets\/js\/ui\/shell\/shell\.js.*$/, '') || './';
  const url = p => (/^(https?:|#|\/)/.test(p) ? p : ROOT + String(p).replace(/^\.\//, ''));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ------------------------------------------------------------ menus of the bar */
  let openMenu = null;
  function closeMenus(focusBack) {
    if (!openMenu) return;
    const { btn, menu } = openMenu; openMenu = null;
    btn.setAttribute('aria-expanded', 'false');
    menu.hidden = true;
    if (focusBack) btn.focus();
  }
  function toggleMenu(btn, menu, fill) {
    if (openMenu && openMenu.menu === menu) { closeMenus(); return; }
    closeMenus();
    if (fill) fill(menu);
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    openMenu = { btn, menu };
    const first = menu.querySelector('[role^="menuitem"]:not([aria-disabled="true"]), a, button');
    if (first && document.activeElement === btn && btn.matches(':focus-visible')) first.focus();
  }
  document.addEventListener('click', e => { if (openMenu && !openMenu.menu.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenus(); });
  document.addEventListener('keydown', e => {
    if (!openMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenus(true); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = $$('a, button', openMenu.menu).filter(x => x.offsetParent && x.getAttribute('aria-disabled') !== 'true');
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  });
  function initMenus() {
    const meBtn = $('[data-me]'), meMenu = $('[data-me-menu]');
    if (meBtn && meMenu) meBtn.addEventListener('click', e => { e.stopPropagation(); toggleMenu(meBtn, meMenu, paintMe); });
    const plusBtn = $('[data-plus]'), plusMenu = $('[data-plus-menu]');
    if (plusBtn && plusMenu) {
      plusBtn.addEventListener('click', e => { e.stopPropagation(); toggleMenu(plusBtn, plusMenu); });
      if (plusMenu.querySelector('.is-active')) plusBtn.classList.add('is-active');
    }
    document.addEventListener('click', e => {
      const d = e.target.closest('[data-set-depth]'), m = e.target.closest('[data-set-motion]');
      if (d && root.GLProfile) { root.GLProfile.set('depth', d.dataset.setDepth); paintMe(); }
      if (m && root.GLProfile) { root.GLProfile.set('motion', m.dataset.setMotion); paintMe(); }
      if (e.target.closest('[data-shortcuts]')) { closeMenus(); showShortcuts(); }
    });
  }
  function paintMe() {
    if (!root.GLProfile) return;
    const p = root.GLProfile.get();
    $$('[data-set-depth]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.setDepth === p.depth)));
    $$('[data-set-motion]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.setMotion === (p.motion || 'system'))));
  }

  /* ------------------------------------------------------------ tooltips: one line, the shortcut on hover only */
  let tip = null, tipTimer = 0;
  function showTip(el) {
    if (!tip) { tip = document.createElement('div'); tip.className = 'gl-tip'; tip.setAttribute('role', 'tooltip'); tip.id = 'gl-tip'; document.body.appendChild(tip); }
    tip.textContent = el.dataset.tip;
    if (el.dataset.keys && root.GLKeys) { const k = document.createElement('kbd'); k.textContent = root.GLKeys.label(el.dataset.keys); tip.appendChild(k); }
    tip.style.left = '0px'; tip.style.top = '0px';
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const below = r.bottom + 8 + t.height < innerHeight;
    tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - t.width / 2, innerWidth - t.width - 8)) + 'px';
    tip.style.top = (below ? r.bottom + 8 : r.top - t.height - 8) + 'px';
    tip.classList.add('is-on');
    el.setAttribute('aria-describedby', 'gl-tip');
  }
  function hideTip(el) { clearTimeout(tipTimer); if (tip) tip.classList.remove('is-on'); if (el) el.removeAttribute('aria-describedby'); }
  function initTips() {
    document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (!el || e.pointerType === 'touch' || openMenu) return; clearTimeout(tipTimer); tipTimer = setTimeout(() => showTip(el), 450); });
    document.addEventListener('pointerout', e => { const el = e.target.closest('[data-tip]'); if (el && !el.contains(e.relatedTarget)) hideTip(el); });
    document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el && el.matches(':focus-visible')) showTip(el); });
    document.addEventListener('focusout', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) hideTip(el); });
    document.addEventListener('pointerdown', () => hideTip());
  }

  /* ------------------------------------------------------------ navigation commands (G then …) */
  const hrefOfTab = (tab, fallback) => { const a = $(`.gl-bar [data-tab="${tab}"]`) || $(`.gl-tabbar [data-tab="${tab}"]`); return a ? a.getAttribute('href') : url(fallback); };
  function initNavCommands() {
    const C = root.GLCommands; if (!C) return;
    const go = (id, title, tab, file, keys, kw) => C.register({ id: 'go.' + id, title, group: 'Aller à', shortcut: keys, keywords: kw || '', hint: 'Espace', run: () => { location.href = tab ? hrefOfTab(tab, file) : url(file); } });
    go('home', 'Accueil', null, 'index.html', 'g h', 'accueil début');
    go('cours', 'Cours', 'cours', 'cours.html', 'g c', 'comprendre leçons parcours annales expériences métiers');
    go('simulations', 'Simulations', 'simulations', 'labo.html', 'g s', 'expérimenter labo orbites fusée énergie liaison gps');
    go('atelier', 'Atelier', 'atelier', 'atelier.html', 'g a', 'concevoir mission studio outils calcul');
    go('missions', 'Missions', 'missions', 'missions.html', 'g m', 'satellites projets imaginés gaindesat');
    go('observer', 'Observer', 'observer', 'observer.html', 'g o', 'carte images satellite couches usages impact');
    go('actualites', 'Actualités', 'actualites', 'actualites.html', 'g n', 'annoncé réel calendrier journal veille données');
    go('enseignants', 'Enseignants', 'enseignants', 'enseignants.html', 'g e', 'professeur séances classe projecteur');
    go('moi', 'Moi : mon carnet', null, 'carnet.html', 'g u', 'carnet missions profil progression');
    C.register({ id: 'go.open-mission', title: 'Ouvrir la mission ouverte', group: 'Aller à', shortcut: 'g f', keywords: 'mission ouverte atelier', when: () => !!(root.GLOpenMission && root.GLOpenMission.get()), run: () => { const m = root.GLOpenMission.get(); location.href = url((m && m.href) || 'atelier.html'); } });
    C.register({ id: 'shell.shortcuts', title: 'Raccourcis clavier', group: 'Actions', shortcut: '?', keywords: 'aide clavier touches', run: showShortcuts });
    C.register({ id: 'shell.escape', title: 'Fermer', group: 'Actions', shortcut: 'escape', bindKey: false, run: () => closeMenus(true) });
    const depth = (v, t) => C.register({ id: 'set.depth.' + v, title: 'Profondeur : ' + t, group: 'Actions', keywords: 'profondeur niveau ' + t, run: () => { root.GLProfile.set('depth', v); paintMe(); if (root.GLToast) root.GLToast.show({ title: 'Profondeur : ' + t, state: 'success' }); } });
    depth('decouverte', 'Découverte'); depth('lycee', 'Lycée'); depth('ingenieur', 'Ingénieur');
    const motion = (v, t) => C.register({ id: 'set.motion.' + v, title: 'Mouvement : ' + t, group: 'Actions', keywords: 'mouvement animation réduit ' + t, run: () => { root.GLProfile.set('motion', v); paintMe(); if (root.GLToast) root.GLToast.show({ title: 'Mouvement : ' + t, state: 'success' }); } });
    motion('system', 'comme le système'); motion('reduced', 'réduit'); motion('full', 'complet');
  }

  /* ------------------------------------------------------------ "?" shortcut sheet, generated from the registry */
  let sheet = null;
  function showShortcuts() {
    const C = root.GLCommands, K = root.GLKeys;
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.className = 'gl-layer gl-keys';
      sheet.innerHTML = '<div class="gl-backdrop" data-close></div><div class="gl-dialog" role="dialog" aria-modal="true" aria-labelledby="gl-keys-t" tabindex="-1"><div class="gl-dialog-head"><h2 id="gl-keys-t">Raccourcis clavier</h2><button class="gl-x" type="button" data-close aria-label="Fermer"><svg width="16" height="16" aria-hidden="true"><use href="#i-close"/></svg></button></div><div class="gl-dialog-body"></div></div>';
      document.body.appendChild(sheet);
      sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) sheet.hidden = true; });
      sheet.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); sheet.hidden = true; } });
    }
    const body = sheet.querySelector('.gl-dialog-body');
    const all = C ? C.list().filter(c => c.shortcut && c.id !== 'shell.escape' && c.id !== 'shell.palette-slash') : [];
    const fixed = [{ title: 'Aperçu de l’élément choisi', group: 'Partout', keys: ['Espace'] }, { title: 'Menu contextuel', group: 'Partout', keys: ['Maj F10'] }];
    const groups = {};
    fixed.forEach(f => (groups[f.group] = groups[f.group] || []).push(f));
    all.forEach(c => (groups[c.group] = groups[c.group] || []).push({ title: c.title, keys: c.id === 'shell.palette' ? [K.label(c.shortcut), '/'] : [K.label(c.shortcut)] }));
    const esc = t => String(t).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    body.innerHTML = '<table class="gl-keys-table"><tbody>' + Object.entries(groups).map(([g, rows]) => `<tr><th colspan="2">${esc(g)}</th></tr>` + rows.map(r => `<tr><td>${esc(r.title)}</td><td>${r.keys.map(k => k.split(' puis ').map(x => `<kbd>${esc(x)}</kbd>`).join(' puis ')).join(' ou ')}</td></tr>`).join('')).join('') + '</tbody></table>';
    sheet.hidden = false;
    sheet.querySelector('.gl-dialog').focus();
  }

  /* ------------------------------------------------------------ folding sections and drawers (pass S, docs/demandes/v7-S1.md)
   * <details class="gl-fold|gl-drawer" data-fold="page.key"> : closed by default, state remembered per key in senspacelab.folds.v1
   * (no key: the id; neither: not remembered). data-default="open" opens it the first time; data-default="open-tall" opens it
   * the first time only on a tall, wide window (>= 768 px wide and > 760 px high). A drawer always starts closed in compact mode. */
  const FOLD_KEY = 'senspacelab.folds.v1';
  const compact = () => !!(root.matchMedia && matchMedia('(max-height: 760px), (max-width: 767px)').matches);
  function foldStore(write) {
    let o = {}; try { o = JSON.parse(localStorage.getItem(FOLD_KEY) || '{}') || {}; } catch (e) { o = {}; }
    if (write) { Object.assign(o, write); try { localStorage.setItem(FOLD_KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }
    return o;
  }
  const FOLD_SEL = 'details.gl-fold, details.gl-drawer';
  const foldKey = d => d.dataset.fold || d.id || '';
  function applyFolds(scope) {
    const r = scope || document;
    const list = r.matches && r.matches(FOLD_SEL) ? [r] : $$(FOLD_SEL, r);
    if (!list.length) return;
    const saved = foldStore(), small = compact();
    list.forEach(d => {
      if (d.dataset.foldReady) return;
      d.dataset.foldReady = '1';
      const k = foldKey(d), def = d.dataset.default || '';
      let open = k && k in saved ? !!saved[k] : (def === 'open' || (def === 'open-tall' && !small) || d.open);
      if (small && d.classList.contains('gl-drawer')) open = false;
      if (d.open !== open) { d.dataset.foldSilent = '1'; d.open = open; }
    });
  }
  function initFolds() {
    applyFolds();
    document.addEventListener('toggle', e => {
      const d = e.target;
      if (!d || !d.matches || !d.matches(FOLD_SEL)) return;
      if (d.dataset.foldSilent) { d.removeAttribute('data-fold-silent'); return; }
      const k = foldKey(d);
      if (k) foldStore({ [k]: d.open });
      d.dispatchEvent(new CustomEvent('gl:fold', { bubbles: true, detail: { key: k, open: d.open } }));
    }, true);
    if (root.MutationObserver) {
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
        if (n.nodeType === 1 && (n.matches('details') || n.querySelector('details'))) applyFolds(n);
      }))).observe(document.body, { childList: true, subtree: true });
    }
  }
  function fold(target, open) {
    const d = typeof target === 'string' ? $$(FOLD_SEL).find(x => foldKey(x) === target) : target;
    if (!d) return null;
    if (open != null) d.open = !!open;
    return d.open;
  }

  /* ------------------------------------------------------------ status bar */
  function status(slot, content) {
    const el = $(`[data-sb="${slot || 'main'}"]`); if (!el) return null;
    if (content instanceof Node) { el.textContent = ''; el.appendChild(content); } else el.textContent = content == null ? '' : String(content);
    return el;
  }

  function init() { initMenus(); initTips(); initNavCommands(); paintMe(); initFolds(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  root.GLShell = {
    root: ROOT, url, status, showShortcuts, toggleMenu, closeMenus, fold, applyFolds,
    toast: o => (root.GLToast ? root.GLToast.show(o) : null),
    get space() { return document.body.dataset.space || ''; },
  };
})(window);
