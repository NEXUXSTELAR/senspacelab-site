/* SenSpaceLab — the palette (Ctrl K, "/", or the "Chercher" button). Plan §3.3, contrats §4.
 * Fed by GLCommands (static commands registered by every page and lot) and by providers (dynamic results).
 * Groups, in order: Calcul · Récents · Aller à · Missions · Leçons · Simulations et outils · Observer · Données · Actions.
 * The Calcul group only calls tested engines (physics.js, mission.js; loaded on demand) and states the domain of validity.
 *
 * window.GLPalette = { open(query?), close(), isOpen(), typeToOpen(on), setLevel(v), level }   (setLevel/level: v6 level filter, kept for labo.js)
 */
(function (root) {
  'use strict';
  const C = root.GLCommands, K = root.GLKeys;
  const ROOT = root.GLShell ? root.GLShell.root : (function () { const me = document.currentScript && document.currentScript.getAttribute('src') || ''; return me.replace(/assets\/js\/ui\/palette\.js.*$/, '') || './'; })();
  const html = document.documentElement;
  const fmt = (x, d) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ------------------------------------------------------------ v6 level filter (labo.js reads it), stored in 'senspacelab.level' */
  const LKEY = 'senspacelab.level', LEVELS = ['tous', 'college', 'lycee', 'terminale', 'universite'];
  let level = 'tous'; try { level = localStorage.getItem(LKEY) || 'tous'; } catch (e) { /* */ }
  if (!LEVELS.includes(level)) level = 'tous';
  html.dataset.level = level;
  function setLevel(v) { if (!LEVELS.includes(v)) v = 'tous'; level = v; html.dataset.level = v; try { localStorage.setItem(LKEY, v); } catch (e) { /* */ } dispatchEvent(new CustomEvent('gl-level', { detail: v })); }

  /* ------------------------------------------------------------ static content (v6 list, ported; each lot registers more) */
  const ITEMS = [
    ['Missions', 'GaindéSat-1A, 523 jours', 'Mission terminée', 'gaindesat-1a.html', 'premier satellite sénégal 1a récit lancement rentrée'],
    ['Missions', 'GaindéSat-1A', 'Mission terminée', 'missions.html?m=gaindesat-1a', 'premier satellite sénégal 1a fiche'],
    ['Missions', 'GaindéSat-1B', 'Annoncé', 'missions.html?m=gaindesat-1b', 'jumeau 1b assemblé'],
    ['Missions', 'GaindéSat-1C et 1D', 'Annoncé', 'missions.html?m=gaindesat-1c-1d', 'suite programme sensat'],
    ['Missions', 'Constellation de sécurité', 'Annoncé', 'missions.html?m=constellation-securite', 'surveillance mer pêche'],
    ['Missions', 'Ninki Nanka', 'Annoncé', 'missions.html?m=ninki-nanka', 'observation satellite'],
    ['Missions', 'Observatoire de Khombole', 'Réel', 'missions.html?m=khombole', 'télescope infrastructure'],
    ['Missions', 'Centre de contrôle de Diamniadio', 'Réel', 'missions.html?m=diamniadio', 'station sol infrastructure'],
    ['Missions', 'Centre de traitement des données spatiales', 'Annoncé', 'missions.html?m=centre-donnees', 'données infrastructure'],
    ['Missions', 'FLEUVE : alerte crues du fleuve Sénégal', 'Projet imaginé', 'missions.html?m=fleuve', 'crues inondations bakel matam constellation'],
    ['Missions', 'GAAL : sécurité des pêcheurs de Saint-Louis', 'Projet imaginé', 'missions.html?m=gaal', 'pêcheurs pirogues alertes mer'],
    ['Missions', 'TOOL : NDVI, pluie et assurance', 'Projet imaginé', 'missions.html?m=tool', 'agriculture arachide bassin assurance'],
    ['Missions', 'LYCÉES : 14 stations sol', 'Projet imaginé', 'missions.html?m=lycees', 'stations sol écoles régions'],
    ['Missions', 'PIKINE : inondations de la banlieue', 'Projet imaginé', 'missions.html?m=pikine', 'radar capteurs niveau eau'],
    ['Missions', 'FEUX : alerte aux villages', 'Projet imaginé', 'missions.html?m=feux', 'incendies brousse détection'],
    ['Missions', 'AIR : brume sèche et santé', 'Projet imaginé', 'missions.html?m=air', 'poussière capteurs lycées'],
    ['Missions', 'LANGUE : trait de côte de la Langue de Barbarie', 'Projet imaginé', 'missions.html?m=langue', 'érosion côte saint-louis'],
    ['Missions', 'MANGROVES : replantations du Saloum', 'Projet imaginé', 'missions.html?m=mangroves', 'écoles saloum mangrove'],
    ['Missions', 'NDOX-NET : constellation de collecte partagée', 'Projet imaginé', 'missions.html?m=ndox-net', 'architecture partagée collecte capteurs ndox'],
    ['Missions', 'Le Sénégal et l’espace', 'Missions', 'senegal-spatial.html', 'ases frise dates acteurs'],
    ['Leçons', 'Cours : la gravitation', 'Cours', 'cours.html#gravitation', 'newton force pourquoi un satellite ne tombe pas'],
    ['Leçons', 'Cours : les lois de Kepler', 'Cours', 'cours.html#kepler', 'orbite période plus haut plus lent'],
    ['Leçons', 'Cours : les ondes radio', 'Cours', 'cours.html#ondes', 'fréquence signal antenne'],
    ['Leçons', 'Cours : la fusée', 'Cours', 'cours.html#fusee', 'propulsion tsiolkovski'],
    ['Leçons', 'Cours : l’énergie à bord', 'Cours', 'cours.html#energie', 'puissance batterie ombre'],
    ['Leçons', 'Cours : le GPS', 'Cours', 'cours.html#gps', 'position trilatération'],
    ['Leçons', 'Cours : le numérique', 'Cours', 'cours.html#numerique', 'binaire hexadécimal trame'],
    ['Leçons', 'Cours : les orbites réelles', 'Cours', 'cours.html#orbites-reelles', 'tle rentrée atmosphérique'],
    ['Leçons', 'Cours : la télédétection', 'Cours', 'cours.html#teledetection', 'images mangroves cultures ndvi'],
    ['Leçons', 'Parcours par niveau', 'Cours', 'parcours.html', 'collège lycée terminale université programme'],
    ['Leçons', 'Juste curieux : 12 questions', 'Cours', 'decouvrir.html', 'questions découvrir attestation'],
    ['Leçons', 'Expériences de l’Établi', 'Cours', 'etabli.html', 'fabriquer matériel bouteille bâton ficelle'],
    ['Leçons', 'Métiers et formations', 'Cours', 'metiers.html', 'ingénieur études écoles ept esp ugb'],
    ['Simulations et outils', 'Le canon de Newton', 'Simulation', 'sims/canon-newton.html', 'gravitation vitesse orbitale libération satellite tombe'],
    ['Simulations et outils', 'Plus haut, plus lent (Kepler)', 'Simulation', 'sims/kepler.html', 'période géostationnaire troisième loi'],
    ['Simulations et outils', 'Construis ta fusée', 'Simulation', 'sims/fusee.html', 'tsiolkovski carburant étages lanceur'],
    ['Simulations et outils', 'Soleil et batterie', 'Simulation', 'sims/energie.html', 'énergie panneaux solaires ombre éclipse'],
    ['Simulations et outils', 'Le signal arrive-t-il ?', 'Simulation', 'sims/signal.html', 'radio liaison bilan antenne yagi décibels'],
    ['Simulations et outils', 'Comment marche le GPS', 'Simulation', 'sims/gps.html', 'trilatération horloge position'],
    ['Simulations et outils', 'Décode un vrai message', 'Simulation', 'sims/decodeur.html', 'hexadécimal binaire octet trame numérique'],
    ['Simulations et outils', 'Suivre GaindéSat-1A', 'Simulation', 'sims/gaindesat.html', 'tle trace au sol passages ville vraies données'],
    ['Simulations et outils', 'La vie de GaindéSat-1A', 'Simulation', 'sims/vie-1a.html', 'rentrée chute altitude frottement'],
    ['Simulations et outils', 'Les échelles', 'Simulation', 'sims/echelles.html', 'terre lune iss distance ballon'],
    ['Simulations et outils', 'Le gnomon : l’ombre de midi', 'Simulation', 'sims/gnomon.html', 'soleil ombre latitude ératosthène'],
    ['Simulations et outils', 'Tous les outils', 'Atelier', 'outils.html', 'outils calcul liste'],
    ['Simulations et outils', 'TP guidés : tous les TP pas à pas', 'Simulation', 'tp.html', 'tp travaux pratiques tuto guidé étapes mesures tableau courbe'],
    ['Simulations et outils', 'TP guidé : la période d’un satellite', 'Kepler', 'sims/kepler.html?tp=periode&niv=college', 'tp kepler période altitude t² r³'],
    ['Simulations et outils', 'TP guidé : la vitesse de satellisation', 'Canon de Newton', 'sims/canon-newton.html?tp=satellisation&niv=college', 'tp canon vitesse orbitale libération'],
    ['Simulations et outils', 'TP guidé : l’ombre de midi et la latitude', 'Gnomon', 'sims/gnomon.html?tp=ombre&niv=college', 'tp gnomon ombre latitude ératosthène'],
    ['Simulations et outils', 'TP guidé : le bilan d’énergie du satellite', 'Soleil et batterie', 'sims/energie.html?tp=energie&niv=college', 'tp énergie panneau batterie éclipse'],
    ['Simulations et outils', 'TP guidé : décibels et distance', 'Signal', 'sims/signal.html?tp=signal&niv=college', 'tp signal décibels distance antenne'],
    ['Simulations et outils', 'TP guidé : une microseconde, combien de mètres ?', 'GPS', 'sims/gps.html?tp=horloge&niv=college', 'tp gps horloge microseconde vitesse lumière'],
    ['Leçons', 'Fiches de TP à imprimer (élève et corrigé)', 'Enseignants', 'tp-fiche.html', 'fiche tp imprimer corrigé élève'],
    ['Leçons', 'Fiche de suivi des TP de la classe', 'Enseignants', 'tp-suivi.html', 'suivi classe élèves notes tp tableau'],
    ['Observer', 'Végétation (NDVI)', 'Observer', 'observer.html?couche=vegetation-ndvi', 'plantes cultures pâturages'],
    ['Observer', 'Crues du fleuve', 'Observer', 'observer.html?couche=eau-crues', 'inondations eau fleuve sénégal'],
    ['Observer', 'Feux de brousse', 'Observer', 'observer.html?couche=feux', 'incendies'],
    ['Observer', 'Pluie', 'Observer', 'observer.html?couche=pluie', 'précipitations hivernage'],
    ['Observer', 'Température de la mer', 'Observer', 'observer.html?couche=temperature-mer', 'océan upwelling'],
    ['Observer', 'Poussière du Sahara', 'Observer', 'observer.html?couche=poussiere', 'aérosols air brume'],
    ['Observer', 'Ce que l’espace change pour le Sénégal', 'Observer', 'observer.html', 'usages pêche agriculture inondations côtes feux'],
    ['Données', 'Sources', 'Actualités', 'sources.html', 'références articles registre'],
    ['Données', 'Données ouvertes', 'Actualités', 'donnees.html', 'télécharger tle csv json trace passages jeux de données'],
    ['Données', 'Méthode des calculs', 'Atelier', 'methode.html', 'moteurs formules domaine de validité tests'],
    ['Aller à', 'Actualités : annoncé, réel, calendrier', 'Actualités', 'actualites.html', 'veille journal calendrier'],
    ['Aller à', 'À propos et méthode', 'Pied de page', 'a-propos.html', 'calculs hors ligne contact indépendance'],
    ['Aller à', 'Utiliser sans internet', 'Pied de page', 'a-propos.html#hors-ligne', 'clé usb hors ligne télécharger'],
  ];
  if (C) ITEMS.forEach(([group, title, hint, href, kw], i) => C.register({ id: 'v6.' + i + '.' + href.replace(/[^\w]+/g, '-'), title, hint, group, keywords: kw, href }));

  /* ------------------------------------------------------------ Calcul group: "550 km" */
  let enginesLoading = null;
  function loadEngines() {
    if (root.GLPhysics && root.GLMission) return Promise.resolve();
    if (enginesLoading) return enginesLoading;
    const add = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = ROOT + src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    enginesLoading = (root.GLPhysics ? Promise.resolve() : add('assets/js/core/physics.js')).then(() => (root.GLMission ? null : add('assets/js/core/mission.js'))).catch(() => null);
    return enginesLoading;
  }
  const DOMAIN = 'orbite circulaire, Terre sphérique, J2 seul';
  /** Pure: altitude in km parsed from the query, or null. Accepts « 550 km », « 550km », « altitude 550 », « h=550 ». */
  function parseAltitude(q) {
    const m = String(q).trim().toLowerCase().replace(',', '.').match(/^(?:altitude\s*|h\s*=?\s*)?(\d{2,6}(?:\.\d+)?)\s*(km|kilom[eè]tres?)?$/);
    if (!m || (!m[2] && !/^(altitude|h)/.test(String(q).trim().toLowerCase()))) return null;
    return parseFloat(m[1]);
  }
  function calcRows(h) {
    const P = root.GLPhysics, M = root.GLMission;
    if (!P || !M) return [{ group: 'Calcul', title: 'Calcul en cours de chargement…', note: true }];
    if (h < 160 || h > 40000) return [{ group: 'Calcul', title: `Hors du domaine de validité : l’altitude doit être entre 160 et 40 000 km (${DOMAIN}).`, note: true }];
    const T = P.period(h) / 60;
    const rows = [
      { title: 'Période et tours par jour', value: `${fmt(T, 1)} min · ${fmt(P.revsPerDay(h), 2)} tours par jour`, fn: `GLPhysics.period(${h}) · GLPhysics.revsPerDay(${h})`, copy: fmt(T, 1) + ' min' },
      { title: 'Vitesse sur l’orbite', value: `${fmt(P.circularSpeed(h), 2)} km/s`, fn: `GLPhysics.circularSpeed(${h})`, copy: fmt(P.circularSpeed(h), 2) + ' km/s' },
    ];
    const inc = M.ssoInclination(h);
    rows.push(inc < 179.9
      ? { title: 'Inclinaison héliosynchrone', value: `${fmt(inc, 2)}°`, fn: `GLMission.ssoInclination(${h})`, copy: fmt(inc, 2) + '°' }
      : { title: 'Inclinaison héliosynchrone', value: 'impossible', fn: `GLMission.ssoInclination(${h})`, copy: 'impossible' });
    const ecl = P.eclipseFraction(h, 0) * T;
    rows.push({ title: 'Ombre maximale par tour (β = 0)', value: `${fmt(ecl, 1)} min`, fn: `GLPhysics.eclipseFraction(${h}, 0) × période`, copy: fmt(ecl, 1) + ' min' });
    const fp = P.footprintRadiusKm(h, 10);
    rows.push({ title: 'Rayon de visibilité à 10° d’élévation', value: `${fmt(fp, 0)} km`, fn: `GLPhysics.footprintRadiusKm(${h}, 10)`, copy: fmt(fp, 0) + ' km' });
    return rows.map(r => Object.assign({ group: 'Calcul', mark: 'C', altitude: h }, r)).concat([{ group: 'Calcul', note: true, title: `Calculé pour ${fmt(h, 0)} km d’altitude · ${DOMAIN} · moteurs testés (tests/unit/physics.test.js, mission.test.js).` }]);
  }
  if (C) C.addProvider(q => { const h = parseAltitude(q); return h == null ? [] : calcRows(h); });

  /* ------------------------------------------------------------ UI */
  let layer = null, input = null, list = null, sel = 0, shown = [], lastFocus = null;
  function build() {
    layer = document.createElement('div');
    layer.className = 'gl-layer gl-palette'; layer.hidden = true;
    layer.innerHTML = `<div class="gl-backdrop" data-pal-close></div>
      <div class="gl-dialog" role="dialog" aria-modal="true" aria-label="Chercher dans SenSpaceLab">
        <div class="gl-pal-in"><svg width="18" height="18" aria-hidden="true"><use href="#i-search"/></svg>
          <input type="text" role="combobox" aria-expanded="true" aria-controls="gl-pal-list" aria-autocomplete="list" placeholder="Une leçon, une mission, une simulation, ou « 550 km »" aria-label="Chercher" autocomplete="off" spellcheck="false" enterkeyhint="go"><kbd class="gl-keyhint">Échap</kbd><button class="gl-pal-x" type="button" data-pal-close aria-label="Fermer la recherche"><svg width="20" height="20" aria-hidden="true"><use href="#i-close"/></svg></button></div>
        <ul class="gl-pal-list" id="gl-pal-list" role="listbox" aria-label="Résultats"></ul>
        <div class="gl-pal-foot gl-keyhint"><span><kbd>↑</kbd> <kbd>↓</kbd> choisir</span><span><kbd>Entrée</kbd> ouvrir</span><span><kbd>Ctrl</kbd> <kbd>E</kbd> envoyer à la mission ouverte</span><span><kbd>?</kbd> raccourcis</span></div>
      </div>`;
    document.body.appendChild(layer);
    input = layer.querySelector('input'); list = layer.querySelector('.gl-pal-list');
    input.addEventListener('input', () => { sel = 0; render(); });
    input.addEventListener('keydown', e => {
      const items = shown.filter(x => !x.note);
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paintSel(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[sel]) act(items[sel], e); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) { e.preventDefault(); if (items[sel] && items[sel].altitude) sendAltitude(items[sel].altitude); }
    });
    layer.addEventListener('click', e => {
      if (e.target.closest('[data-pal-close]')) { close(); return; }
      const li = e.target.closest('[data-i]'); if (li) act(shown.filter(x => !x.note)[+li.dataset.i], e);
    });
  }
  function results(q) {
    const out = [];
    const dyn = C ? C.provide(q) : [];
    out.push(...dyn);
    if (!q.trim() && C) C.recent(5).forEach(c => out.push({ group: 'Récents', title: c.title, hint: c.hint, cmd: c }));
    const found = C ? C.search(q, { limit: q.trim() ? 30 : 12 }) : [];
    const order = C ? C.GROUPS : [];
    found.sort((a, b) => order.indexOf(a.cmd.group) - order.indexOf(b.cmd.group) || b.score - a.score)
      .forEach(({ cmd }) => out.push({ group: cmd.group, title: cmd.title, hint: cmd.hint || (cmd.shortcut && K ? K.label(cmd.shortcut) : ''), cmd }));
    return out;
  }
  function render() {
    const q = input.value;
    if (parseAltitude(q) != null && !(root.GLPhysics && root.GLMission)) loadEngines().then(() => { if (!layer.hidden) render(); });
    shown = results(q);
    const items = shown.filter(x => !x.note);
    sel = Math.min(sel, Math.max(0, items.length - 1));
    let h = '', group = null, i = 0;
    for (const x of shown) {
      if (x.group !== group) { group = x.group; h += `<li class="gl-pal-group" role="presentation">${esc(group)}</li>`; }
      if (x.note) { h += `<li class="gl-pal-note" role="presentation">${esc(x.title)}</li>`; continue; }
      if (x.mark) h += `<li class="gl-pal-item gl-pal-calc" role="option" id="gl-pal-${i}" data-i="${i}" aria-selected="${i === sel}" data-mark="${x.mark}"><span class="gl-pal-title">${esc(x.title)}</span><span class="gl-pal-value">${esc(x.value)}</span><span class="gl-mark" data-mark="${x.mark}" title="Calculé">${x.mark}</span><span class="gl-pal-fn">${esc(x.fn)}</span></li>`;
      else h += `<li class="gl-pal-item" role="option" id="gl-pal-${i}" data-i="${i}" aria-selected="${i === sel}"><span class="gl-pal-title">${esc(x.title)}</span><span class="gl-pal-hint">${esc(x.hint || '')}</span></li>`;
      i++;
    }
    if (!items.length && q.trim()) h += `<li class="gl-pal-empty" role="presentation">Rien pour « ${esc(q.trim())} ». <a href="${ROOT}sources.html">Chercher dans les sources ?</a> Essaie aussi « orbite », « 550 km » ou « pêche ».</li>`;
    list.innerHTML = h;
    paintSel();
  }
  function paintSel() {
    list.querySelectorAll('[data-i]').forEach(li => li.setAttribute('aria-selected', String(+li.dataset.i === sel)));
    const cur = list.querySelector('[aria-selected="true"]');
    if (cur) { cur.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', cur.id); } else input.removeAttribute('aria-activedescendant');
  }
  function sendAltitude(h) {
    close();
    if (root.GLOpenMission) root.GLOpenMission.send({ field: 'orbit.hKm', value: h, unit: 'km', label: `Altitude ${fmt(h, 0)} km` });
  }
  function act(x) {
    if (!x) return;
    if (x.cmd) { close(); C.run(x.cmd.id); return; }
    if (x.mark && x.copy != null) {
      const done = () => { if (root.GLToast) root.GLToast.show({ title: `Copié : ${x.copy}`, body: x.fn, state: 'success' }); };
      try { navigator.clipboard.writeText(x.copy).then(done, done); } catch (e) { done(); }
      return;
    }
    if (x.run) { close(); x.run(); } else if (x.href) { close(); location.href = ROOT + x.href; }
  }
  function open(q) {
    if (!layer) build();
    lastFocus = document.activeElement;
    layer.hidden = false;
    input.value = q || ''; sel = 0; render();
    input.focus();
  }
  function close() { if (!layer || layer.hidden) return; layer.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  const isOpen = () => !!layer && !layer.hidden;

  if (C) {
    C.register({ id: 'shell.palette', title: 'Chercher, aller, calculer', group: 'Actions', shortcut: 'mod+k', allowInInput: true, run: () => (isOpen() ? close() : open()) });
    C.register({ id: 'shell.palette-slash', title: 'Chercher', group: 'Actions', shortcut: '/', run: () => open() });
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-cmdk]')) { e.preventDefault(); open(); } });

  /* typing a letter outside a field opens the palette (home and lists only: GLPalette.typeToOpen(true)) */
  let typeToOpenOn = false;
  document.addEventListener('keydown', e => {
    if (!typeToOpenOn || isOpen() || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || !/[a-zà-ÿ0-9]/i.test(e.key)) return;
    if (K && K.isTyping(e.target)) return;
    if (/^g$/i.test(e.key)) return;   // G starts a navigation sequence
    e.preventDefault(); open(e.key);
  });

  root.GLPalette = { open, close, isOpen, setLevel, typeToOpen: on => { typeToOpenOn = !!on; }, parseAltitude, calcRows, get level() { return level; } };
})(window);
