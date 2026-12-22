'use strict';
// ── PLAYER EDITOR   /   Profiles, preview and lineup sheets ──
// The storage key identifies the existing browser roster. Changing it hides previously saved
// players. Use export before working on storage.
// STRIKEFLOW • Roster and player creator.
// Keep drafts separate from saved profiles. Match setup always receives
// the last committed lineup, never a partially typed name or number.
function createPlayerEditor() {
  const key = 'strikeflow-players-v1';
  let profiles = [],
    active = 0,
    sheets = {},
    teams = [],
    editSide = 0,
    editing = -1,
    turn = Math.PI,
    portrait = false,
    draft;
  let pendingDelete = false,
    storageOK = true;
  const lab = $('#playerLab'),
    name = $('#playerName'),
    number = $('#shirtNo');
  const picker = $('#profileList'),
    note = $('#playerMessage');
  const controls = new Map();
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data) {
      const numbers = new Set();
      profiles = data.players.map(upgradeProfile).filter((p) => {
        if (!validProfile(p) || numbers.has(p.num)) return false;
        numbers.add(p.num);
        return true;
      });
      if (Number.isInteger(data.active) && profiles[data.active]) active = data.active;
      sheets = cleanSheets(data.sheets, profiles);
    }
  } catch {
    storageOK = false;
  }
  // ── Saving and feedback ──
  // Only commit a validated player. Keep draft edits separate from saved lineups and the master
  // JSON.
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify({ players: profiles, active, sheets }));
      storageOK = true;
    } catch {
      storageOK = false;
    }
  }
  function message(text = '', error = false) {
    note.textContent =
      text || (!storageOK ? 'Browser storage unavailable. Export your roster to keep it.' : '');
    note.classList.toggle('warning', error || !storageOK);
  }
  function resetDelete() {
    pendingDelete = false;
    $('#deleteProfile').textContent = 'Delete';
  }
  function changed() {
    resetDelete();
    message();
  }
  function button(parent, label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = onClick;
    parent.append(b);
    return b;
  }
  function refreshPicker() {
    picker.textContent = 'Browse roster · ' + profiles.length;
    picker.disabled = !profiles.length;
  }
  // Pose the actual match character in an orthographic fitting room. This
  // isolated camera never changes the user's aim, zoom or match state.
  const canvas = $('#kitView'),
    c = canvas.getContext('2d');
  const view = Object.create(Renderer.prototype);
  Object.assign(view, {
    c,
    w: 520,
    h: 520,
    cam: { yaw: 0 },
    project(x, y, z) {
      // Leave headroom for a tall keeper with a mohawk, even when rotating.
      const faceZoom = ['Afro','Mohawk','Top knot','Twin buns','Spikes','Long waves'].includes(draft.style) ? 840 : 923;
      const scale = portrait ? faceZoom / view.heightScale : Math.min(217, 212 / view.heightScale);
      return { x: 260 + x * scale, y: portrait ? 255 - (y - 1.7 * view.heightScale) * scale - z * 20
        : 449 - y * scale - z * 19, s: scale, d: 8 };
    },
  });
  // ── Preview framing ──
  // Change size, rotation and camera placement here. For hair geometry use models.js. Check tall
  // builds and long hair.
  function preview() {
    const num = Number(number.value);
    draft.num = Number.isInteger(num) && num >= 1 && num <= 99 ? num : 0;
    draft.name = name.value.trim();
    $('#ghostNumber').textContent = String(draft.num || '–').padStart(2, '0');
    $('#previewName').textContent = draft.name || 'Your player';
    view.heightScale = modelHeight(draft, draft.main === 'GK', 0);
    $('#portrait').textContent = portrait ? 'Full kit' : 'Close-up';
    $('#portrait').setAttribute('aria-pressed', portrait);
    $('#currentCut').textContent = draft.style;
    c.clearRect(0, 0, 520, 520);
    oval(c, 260, 449, 144, 23, '#449cff1c', '#69c5ff40', 2);
    oval(c, 260, 449, 110, 16, '#000919ac', '#63b4ff80', 2);
    const p = {
      keeper: draft.main === 'GK',
      id: 0,
      slot: 0,
      team: 0,
      x: 0,
      z: 0,
      num: draft.num || '–',
      profile: draft,
      yaw: turn,
      step: 0,
      run: 0,
      stagger: 0,
      kick: 0,
      dive: 0,
      diveDir: 0,
      evade: 0,
    };
    view.athlete(p, { time: 0, me: p, charge: -1, control: false });
    // Render the same hair geometry at thumbnail scale. Cache changes so
    // editing a name or rotating the player never rebuilds the gallery.
    const hairGear = draft.gear.filter(k => k === 'band' || k === 'streak');
    const key = [draft.hair, draft.skin, draft.accent, ...hairGear].join('/');
    if (!$('#haircuts').parentElement.hidden && key !== view.galleryKey) {
      view.galleryKey = key;
      for (const btn of $$('#haircuts button')) {
        const avatar = { ...p, keeper:false, yaw:Math.PI - 0.24,
          profile:{...draft, style:btn.dataset.tag, build:'Athletic', gear:hairGear}};
        const tile = Object.create(Renderer.prototype);
        const canvas = btn.querySelector('canvas');
        Object.assign(tile,{c:canvas.getContext('2d'),w:136,h:116,cam:{yaw:0},
          project(x,y,z){return {x:68+x*235,y:65-(y-1.72)*235-z*7,s:235,d:8}}});
        tile.c.clearRect(0,0,136,116);
        tile.athlete(avatar,{time:0,me:avatar,control:false,charge:-1});
      }
    }
  }
  function loadDraft(index) {
    editing = index;
    turn = Math.PI;
    portrait = false;
    if (index < 0) {
      let num = 9;
      while (profiles.some((p) => p.num === num)) num = (num % 99) + 1;
      draft = { name: 'Striker', num, skin: 2, hair: 0, boots: 0, ratings: buildRatings() };
    } else {
      const p = profiles[index];
      draft = { ...p, ratings: { ...p.ratings } };
    }
    draft = upgradeProfile(draft);
    name.value = draft.name;
    number.value = draft.num;
    refreshPicker();
    $('#deleteProfile').hidden = index < 0;
    $('#newProfile').disabled = profiles.length >= 99;
    $('#exportProfiles').disabled = !profiles.length;
    changed();
    syncPalette();
    updateStats();
    preview();
    syncExtra();
    lab.scrollTop = 0;
  }
  name.oninput = number.oninput = () => {
    changed();
    preview();
  };
  name.addEventListener('focus', () => name.select());
  // Dragging the model only rotates this display. Pointer capture here
  // never requests match mouse lock or changes the user's camera settings.
  let turning, queued=0;
  canvas.onpointerdown = e => {
    if(e.button!==0 || turning) return;
    canvas.setPointerCapture(e.pointerId);
    turning={id:e.pointerId,angle:turn,x:e.clientX};
    canvas.classList.add('turning');
  };
  canvas.onpointermove = e => {
    if (turning?.id!==e.pointerId) return;
    turn=turning.angle-(e.clientX-turning.x)*Math.PI*2/Math.max(220,canvas.clientWidth);
    if(!queued) queued=requestAnimationFrame(()=>{queued=0;preview();});
  };
  canvas.onlostpointercapture = () => {turning=null;canvas.classList.remove('turning');};
  $('#portrait').onclick = () => { portrait = !portrait; preview(); };
  $('#clearGear').onclick = () => { draft.gear = []; changed(); syncExtra(); preview(); };
  $('#turnLeft').onclick = () => {
    turn -= Math.PI / 4;
    preview();
  };
  $('#turnRight').onclick = () => {
    turn += Math.PI / 4;
    preview();
  };
  document.fonts.ready.then(() => {
    Player3D.reset();
    if (draft) preview();
  });
  // Swatches are buttons rather than a rendered texture, so every option
  // can be selected by keyboard and has a name for a screen reader.
  for (const [key, swatches] of Object.entries(MATERIALS)) {
    const row = document.createElement('div');
    row.className = 'swatches';
    const label = document.createElement('span');
    label.textContent = key;
    row.append(label);
    swatches.forEach((color, i) => {
      const b = button(row, '', () => {
        draft[key] = i;
        changed();
        syncPalette();
        preview();
      });
      b.dataset.material = key;
      b.dataset.index = i;
      b.title = key + ' · ' + SWATCH_NAMES[key][i];
      b.setAttribute('aria-label', b.title);
      b.style.setProperty('--swatch', color[1]);
    });
    if (key === 'hair') {
      // Keep the editor compact. The Style tab contains the full palette.
      for (const button of row.querySelectorAll('button')) {
        const copy = button.cloneNode(true);
        copy.onclick = button.onclick;
        $('#hairTint').append(copy);
        if (+button.dataset.index > 5) button.remove();
      }
      const more = button(row, '+', () => showPage('look'));
      more.title = 'More hair colours';
      more.className = 'moreHair';
    }
    $('#palette').append(row);
  }
  // ── Colors and editor groups ──
  // Use MATERIALS in stats.js for swatches. PLAYER_CATEGORIES in scouting.js sets group order.
  function syncPalette() {
    for (const b of $$('[data-material]'))
      b.setAttribute('aria-pressed', String(draft[b.dataset.material]) === b.dataset.index);
  }
  for (const [label, values] of Object.entries(PRESETS)) {
    button($('#presetRow'), label, () => {
      draft.ratings = buildRatings(values);
      changed();
      updateStats();
    });
  }
  // Static category containers keep sliders, keyboard focus and expanded state
  // intact when a player, preset or equipped trait changes.
  function makeGroups(list, fold, kind) {
    const sections = PLAYER_CATEGORIES.map(group => {
      const section = scoutNode(list, 'details', 'skillCategory');
      section.open = true;
      const title = scoutNode(section, 'summary', 'skillTitle');
      scoutNode(title, 'span', '', group.name);
      const count = scoutNode(title, 'span', 'skillCount');
      const content = scoutNode(section, 'div', kind === 'stats' ? 'statItems' : 'traitItems');
      if (kind === 'stats') count.textContent = group.stats.length + (group.stats.length === 1 ? ' stat' : ' stats');
      return {group, section, count, content};
    });
    const anyOpen = () => sections.some(item => item.section.open);
    const updateLabel = () => { fold.textContent = anyOpen() ? 'Collapse all' : 'Expand all'; };
    for (const item of sections) item.section.ontoggle = updateLabel;
    fold.onclick = () => {
      const expand = !anyOpen();
      for (const item of sections) item.section.open = expand;
      list.scrollTop = 0;
      updateLabel();
    };
    return sections;
  }
  const statGroups = makeGroups($('#ratingList'), $('#foldStats'), 'stats');
  const traitGroups = makeGroups($('#quirks'), $('#foldTraits'), 'traits');
  for (const {group, content} of statGroups) {
    for (const [key, label, description] of group.stats) addRating(content, key, label, description);
  }
  // ── Rating controls ──
  // Keep input bounds aligned with stats.js. Refresh both the displayed overall and the
  // position-adjusted preview.
  function addRating(content, key, label, description) {
    const row = document.createElement('div');
    row.className = 'ratingRow';
    const info = document.createElement('label');
    info.htmlFor = 'stat-' + key;
    info.textContent = label;
    const detail = document.createElement('small');
    detail.textContent = description;
    info.append(detail);
    const caption = document.createElement('div');
    caption.className = 'ratingCaption';
    caption.append(info, helpButton('stat', key, () => draft));
    row.append(caption);
    function move(value) {
      changed();
      setRating(draft.ratings, key, value);
      updateStats();
    }
    const less = button(row, '−', () => move(draft.ratings[key] - 1));
    less.setAttribute('aria-label', 'Decrease ' + label);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.id = info.htmlFor;
    slider.min = MIN_RATING;
    slider.max = MAX_RATING;
    slider.step = 1;
    slider.setAttribute('aria-label', label);
    slider.oninput = () => move(Number(slider.value));
    row.append(slider);
    const more = button(row, '+', () => move(draft.ratings[key] + 1));
    more.setAttribute('aria-label', 'Increase ' + label);
    const value = document.createElement('output');
    row.append(value);
    content.append(row);
    controls.set(key, { less, more, slider, value, detail });
  }
  function updateStats() {
    const ratings = draft.ratings,
      stats = attributes(ratings, draft.traits);
    $('#overall').textContent = overall(ratings) + ' OVR';
    for (const [key, control] of controls) {
      const { slider, less, more, detail, value } = control;
      const raw = ratings[key];
      value.textContent = raw;
      value.dataset.grade = raw > 100 ? 'elite' : raw === 100 ? 'a' : 'base';
      value.title = raw > 100 ? 'Elite' : raw === 100 ? 'A' : raw < 50 ? 'Developing' : 'Standard';
      slider.value = raw;
      slider.style.setProperty('--progress', (100 * (raw - MIN_RATING)) / (MAX_RATING - MIN_RATING) + '%');
      less.disabled = raw <= MIN_RATING;
      more.disabled = raw >= MAX_RATING;
      if (key === 'tec') {
        const zone = perfectShotWindow(stats);
        const green = Math.round((stats.late - stats.early) * 1000);
        const gold = zone ? Math.round((zone.end - zone.start) * 1000) : 0;
        detail.textContent = green + ' ms green' + (gold ? ' · ' + gold + ' ms gold' : '');
      }
      if (key === 'defense') detail.textContent = (100 * stats.foulChance).toFixed(1) + '% foul risk on late contact';
      if (key === 'vision') detail.textContent = stats.leadLimit.toFixed(1) + ' m max lead within pass range';
      if (key === 'strength') detail.textContent = shotSpeedLimit(stats, true).toFixed(1) + ' m/s power shot';
      if (key === 'speed' || key === 'carry')
        detail.textContent = (key === 'speed' ? stats.sprint : stats.carry).toFixed(2) + ' m/s sprint';
    }
    for (const b of $$('#presetRow button'))
      b.setAttribute(
        'aria-pressed',
        RATINGS.every((k, i) => ratings[k] === PRESETS[b.textContent][i])
      );
    message();
  }
  $('#clearPoints').onclick = () => {
    draft.ratings = buildRatings();
    changed();
    updateStats();
  };
  picker.onclick = () => openDirectory({
    pool: profiles, selected: profiles[editing]?.num,
    edit(player) {
      $('#directoryDialog').close();
      loadDraft(profiles.indexOf(player));
    }
  });
  $('#newProfile').onclick = () => {
    loadDraft(-1);
    name.focus();
  };
  const masterSave = masterPanel(
    () => ({ profiles, index: editing }),
    (list) => {
      const add = list.filter((p) => !profiles.some((q) => q.num === p.num));
      profiles.push(...add);
      if (add.length) {
        persist();
        syncHome();
        // Refresh only the saved-player selector. A draft may still be open.
        refreshPicker();
        $('#exportProfiles').disabled = false;
        $('#newProfile').disabled = profiles.length >= 99;
      }
      return add.length;
    },
    message
  );
  $('#saveProfile').onclick = () => {
    preview();
    if (!draft.name) {
      message('Enter a player name.', true);
      name.focus();
      return;
    }
    if (!validProfile(draft)) {
      message('Choose a whole shirt number from 1 to 99.', true);
      number.focus();
      return;
    }
    if (profiles.some((p, i) => i !== editing && p.num === draft.num)) {
      message('That number belongs to another player. Choose a different one.', true);
      number.focus();
      return;
    }
    active = editing < 0 ? profiles.length : editing;
    const old = profiles[active]?.num;
    if (old && old !== draft.num) remap(old, draft.num);
    profiles[active] = draft;
    persist();
    sound('select');
    loadDraft(active);
    message(
      storageOK ? draft.name + ' saved to roster.' : 'Saved for this session. Export to keep your players.'
    );
    syncHome();
    masterSave(profiles[active]);
  };
  $('#deleteProfile').onclick = () => {
    if (!pendingDelete) {
      pendingDelete = true;
      $('#deleteProfile').textContent = 'Confirm delete';
      message('Click again to delete ' + profiles[editing].name + '.', true);
      return;
    }
    remap(profiles[editing].num, null);
    profiles.splice(editing, 1);
    if (active === editing) active = 0;
    else if (active > editing) active--;
    persist();
    loadDraft(profiles.length ? active : -1);
    syncHome();
  };
  // ── Home player and file exchange ──
  // The local selection and imported roster are separate from the linked master file. See
  // master.js for merge rules.
  function syncHome() {
    const p = profiles[active];
    const home = $('#homePlayer');
    home.replaceChildren();
    if (p) {
      const label = document.createElement('span');
      label.textContent = '#' + p.num + ' ' + p.name;
      home.append(squadPortrait(p),label);
    }
  }
  syncHome();
  // JSON is the bridge between the live game and a local file, which have
  // separate browser storage. Import merges profiles and never replaces saves.
  $('#exportProfiles').onclick = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 2, active, players: profiles, sheets }, null, 2)], {
        type: 'application/json',
      })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Strikeflow-Players.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  $('#importProfiles').onclick = () => $('#profileFile').click();
  $('#profileFile').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 500000) throw Error();
      const data = JSON.parse(await file.text());
      const list = data.players.map(upgradeProfile);
      if (![1, 2].includes(data.version) || !Array.isArray(list) || !list.length || !list.every(validProfile))
        throw Error();
      const used = new Set(profiles.map((p) => p.num));
      const add = list.filter((p) => {
        if (used.has(p.num)) return false;
        used.add(p.num);
        return true;
      });
      if (!add.length) {
        message('All imported shirt numbers are already in use. Your players are unchanged.');
        return;
      }
      if (!profiles.length && Number.isInteger(data.active) && add[data.active]) active = data.active;
      if (!profiles.length) sheets = cleanSheets(data.sheets, add);
      profiles.push(...add);
      persist();
      loadDraft(active);
      syncHome();
      message('Imported ' + add.length + '. Skipped ' + (list.length - add.length) + ' duplicate numbers.');
    } catch {
      message('Choose a valid Strikeflow player export.', true);
    }
  };

  // The same role information drives selection, penalty previews and kickoff.
  // ── Roles and appearance controls ──
  // Match position codes to POSITIONS. Keep choice keys synchronized with the corresponding
  // catalogs in stats.js.
  const roleNames = [
    'Striker',
    'Left wing',
    'Right wing',
    'Attacking mid',
    'Left mid',
    'Right mid',
    'Central mid',
    'Holding mid',
    'Left back',
    'Right back',
    'Centre back',
    'Keeper',
  ];
  function showPage(page) {
    for (const b of $$('[data-lab]')) b.setAttribute('aria-pressed', b.dataset.lab === page);
    for (const el of $$('[data-sheet]')) el.hidden = el.dataset.sheet !== page;
    $('#clearPoints').hidden = page !== 'ratings';
    if (page === 'ratings') updateStats();
    if (page === 'look') preview();
    syncExtra();
  }
  for (const b of $$('[data-lab]')) b.onclick = () => showPage(b.dataset.lab);
  function choice(target, group, key, label, body) {
    const parent = typeof target === 'string' ? $(target) : target;
    const b = button(parent, label, () => {
      if (group === 'main') {
        draft.main = key;
        draft.subs = draft.subs.filter((s) => s !== key);
      } else if (['style','build','accent'].includes(group)) draft[group] = key;
      else {
        const items = draft[group];
        draft[group] = items.includes(key) ? items.filter((i) => i !== key) : [...items, key];
      }
      changed();
      syncExtra();
      preview();
    });
    b.dataset.group = group;
    b.dataset.tag = key;
    if (body) {
      const small = document.createElement('small');
      small.textContent = body;
      b.append(small);
    }
    return b;
  }
  POSITIONS.forEach((pos, i) => {
    choice('#mainRole', 'main', pos, pos, roleNames[i]);
    choice('#subRoles', 'subs', pos, pos);
  });
  for (const style of HAIRSTYLES) {
    const b = choice('#haircuts', 'style', style, style);
    const picture = document.createElement('canvas');
    picture.width = 136;
    picture.height = 116;
    picture.setAttribute('aria-hidden','true');
    b.prepend(picture);
  }
  for (const build of BUILDS) choice('#builds','build',build,build);
  for (const [key, color] of Object.entries(ACCENTS)) {
    const b = choice('#kitAccent', 'accent', key, '');
    b.title = key;
    b.setAttribute('aria-label', 'Accent ' + key);
    b.style.setProperty('--swatch',color);
  }
  for (const [key, title] of Object.entries(GEAR)) choice('#accessories', 'gear', key, title);
  for (const {group, content} of traitGroups) {
    for (const key of group.traits) {
      const cell = scoutNode(content, 'div', 'traitChoice');
      choice(cell, 'traits', key, ...TRAITS[key]);
      cell.append(helpButton('trait', key, () => draft));
    }
  }
  for (const [key, [title, choices]] of Object.entries(LOADOUT)) {
    const row = document.createElement('label'),
      sel = document.createElement('select');
    row.textContent = title;
    sel.dataset.move = key;
    for (const opt of choices) sel.add(new Option(MOVES[opt], opt));
    sel.onchange = () => {
      draft.moves[key] = sel.value;
      changed();
    };
    row.append(sel);
    $('#moveset').append(row);
  }
  function syncExtra() {
    for (const b of $$('[data-group]')) {
      const k = b.dataset.group,
        v = b.dataset.tag;
      b.setAttribute('aria-pressed', Array.isArray(draft[k]) ? draft[k].includes(v) : draft[k] === v);
      b.disabled = k === 'subs' && draft.main === v;
    }
    $('#equippedCount').textContent = draft.traits.length + ' equipped';
    for (const {group, count} of traitGroups) {
      const active = group.traits.filter(k => draft.traits.includes(k)).length;
      count.textContent = active + ' / ' + group.traits.length + ' equipped';
      count.classList.toggle('hasTraits', active > 0);
    }
    const flexible = hasAdaptability(draft);
    $('#standardFitHint').hidden = flexible;
    $('#adaptableFitHint').hidden = !flexible;
    const base = overall(draft.ratings);
    const scaled = factor => Math.round(RATINGS.reduce((sum, k) => sum + draft.ratings[k] * factor, 0) / RATINGS.length);
    $('#fitPreview').textContent = flexible ? 'All positions  ·  ' + base + ' OVR' :
      'Overall by position   ·   Main ' + base + '   /   Secondary ' + scaled(SECONDARY_FIT) +
      '   /   Other ' + scaled(OTHER_FIT);
    const key = input.label('dribble');
    $('#moveHint').textContent =
      'All ' + Object.keys(MOVES).length + ' moves work in every slot. Use ' +
      key +
      ' in possession. Hold for ' + TUNE.skills.holdTime + ' s or double-tap within ' +
      TUNE.skills.doubleTapMs / 1000 + ' s. On defense, press ' + input.label('tackle') + ' to tackle or use it while sprinting to slide.';
    for (const el of $$('[data-move]')) {
      el.value = draft.moves[el.dataset.move];
      if (el.dataset.move === 'hold') el.parentNode.firstChild.textContent = 'Hold ' + key;
    }
  }

  // Store unique shirt numbers, never array indexes. Editing or removing
  // a player cannot put the following player into the wrong slot.
  // ── Team storage ──
  // Team sheets refer to shirt numbers. Remap edited numbers on every sheet, including training.
  function cleanSheets(raw, people) {
    const result = {};
    for (const [key, rows] of Object.entries(raw || {})) {
      // Reuse the formation catalog so new shapes survive reload and import.
      const match = /^(match|training|cpu|drill|keeper)-(1|3|5|11)-(.+)$/.exec(key);
      if (!match || !Array.isArray(rows)) continue;
      if (['drill','keeper'].includes(match[1]) && match[2] !== '1') continue;
      if (match[3] !== 'default' && !(['match', 'cpu'].includes(match[1]) &&
          match[2] === '11' && Object.hasOwn(TACTICS, match[3]))) continue;
      const available = new Set(people.map((p) => p.num));
      result[key] = rows.slice(0, 11).map((n) => (available.delete(n) ? n : null));
    }
    return result;
  }
  function remap(num, replacement) {
    for (const sheet of Object.values(sheets)) {
      const i = sheet.indexOf(num);
      if (i >= 0) sheet[i] = replacement;
    }
  }
  // Use distinct keys even when the two formations happen to be identical.
  // An untouched CPU team keeps v15's neutral players until explicitly filled.
  function teamSheet(mode, size, shape, training) {
    const key = mode + '-' + size + '-' + (shape || 'default');
    const slots = squadSlots(size, shape, training);
    let numbers = sheets[key];
    if (!numbers) {
      if (mode === 'cpu' || mode === 'drill') numbers = [];
      else if (size === 1 && profiles.length) numbers = [profiles[active].num];
      else numbers = bestFitNumbers(slots, profiles);
    }
    return { key, shape, slots, numbers: slots.map((_, i) => numbers[i] ?? null) };
  }
  function lineup(side = 0) {
    // Kickoff always resolves both sheets in Blue/Red order, regardless of
    // the team currently displayed. Free training has no second sheet.
    return teams[side]?.numbers.map(num => profiles.find(p => p.num === num) || null) ?? [];
  }
  // An independent sheet keeps training selections out of both match lineups.
  // Shirt-number edits, exports, imports and removals follow the roster rules.
  const keeperKey = 'keeper-1-default';
  let practiceMode = null;
  try { $('#openGoal').checked = localStorage.getItem('strikeflow-open-goal') === '1'; } catch {}
  function trainingKeeper() {
    const profile = profiles.find(p => p.num === sheets[keeperKey]?.[0]) || null;
    return { enabled: practiceMode === 'keeper' || !$('#openGoal').checked, profile };
  }
  // A saved keeper can also be in an older outfield sheet. Reserve that
  // shirt only for the side playing alongside the keeper, only for this drill.
  function protectedKeeper(side) {
    if (!(practiceMode === 'attack' && side === 1 || practiceMode === 'defend' && side === 0)) return null;
    const choice = trainingKeeper();
    return choice.enabled ? choice.profile?.num ?? null : null;
  }
  function playersOnOtherSide() {
    if (practiceMode === 'keeper') return [trainingKeeper().profile?.num ?? null];
    return [...(teams[1 - editSide]?.numbers ?? []), protectedKeeper(1-editSide)];
  }
  function eligibleOutfield() {
    const reserved = protectedKeeper(editSide);
    return reserved == null ? profiles : profiles.filter(p => p.num !== reserved);
  }
  // ── Goalkeeper selection ──
  // Keep the active keeper out of duplicate outfield assignments. Check setup on each pitch
  // size.
  function paintKeeper() {
    const manual = practiceMode === 'keeper', defense = practiceMode === 'defend';
    $('#keeperSetup').hidden = !practiceMode;
    if (!practiceMode) return;
    const { enabled, profile } = trainingKeeper();
    $('#keeperRole').textContent = manual ? 'Your keeper' : defense ? 'Supporting keeper' : 'Opposing keeper';
    $('#openGoal').parentElement.hidden = manual;
    const button = $('#chooseKeeper');
    button.disabled = !enabled;
    const mark = button.querySelector?.('.gloveMark');
    if (mark) {
      mark.textContent = 'GK';
      if (enabled && profile) mark.replaceChildren(squadPortrait(profile,!manual && !defense,true));
    }
    $('#keeperName').textContent = enabled ? profile ? '#' + profile.num + '  ' + profile.name : 'Average Joe' : 'Open goal';
    $('#keeperDetail').textContent = !enabled ? 'Uncheck Open goal to select a keeper' :
      (profile ? Math.round(adjusted(profile, 'GK').keeping) : 50) + ' Keeping  ·  ' +
      (profile ? (profile.main !== 'GK' && hasAdaptability(profile) ? 'Adaptability' :
        fitLabel(fit(profile, 'GK')) + ' position') : '50 OVR') + (manual ? '  ·  You' : '  ·  CPU');
  }
  $('#openGoal').onchange = () => {
    try { localStorage.setItem('strikeflow-open-goal', $('#openGoal').checked ? '1' : '0'); } catch {}
    refreshSetup();
  };
  $('#chooseKeeper').onclick = () => {
    const side = ['defend', 'keeper'].includes(practiceMode) ? 0 : 1;
    const avoid = practiceMode === 'keeper' ? [] : teams[side]?.numbers || [];
    openDirectory({
      keeper: true, red: !!side, slots: [{ position:'GK', role:'keeper', lane:0, row:0 }],
      pool: profiles.filter(p => !avoid.includes(p.num)), numbers: [trainingKeeper().profile?.num ?? null],
      assign(next) {
        sheets[keeperKey] = next;
        persist();
        refreshSetup();
        $('#directoryDialog').close();
        $('#chooseKeeper').focus({preventScroll:true});
      }
    });
  };
  // ── Starting lineup ──
  // A formation change can reorder players. Check both CPU and human sides before kickoff.
  function paintLineup() {
    const root = $('#positions'), list = lineup(editSide);
    const { slots, numbers } = teams[editSide];
    const other = playersOnOtherSide(), pool = eligibleOutfield();
    const scroll = root.scrollTop;
    root.replaceChildren();
    teams.forEach(({ shape, numbers }, side) => {
      const count = numbers.filter(n => n != null).length;
      $(side ? '#cpuSummary' : '#homeSummary').textContent =
        (shape ? shape + '  ·  ' : '') + count + '/' + numbers.length;
    });
    $('#lineupTitle').textContent = practiceMode === 'keeper' ? 'CPU striker' : editSide ? 'CPU lineup' : 'Starting lineup';
    $('#lineupHint').textContent = !profiles.length
      ? 'Create or import players below. Empty slots play at 50 OVR.'
      : editSide
        ? profiles.every(p => other.includes(p.num))
          ? 'All saved players start for you. Pick any of them manually for the CPU.'
          : 'Pick a role for the CPU. Best fit skips your starters.'
        : 'Open a position to edit the whole lineup and swap starters.';
    $('#manageSquad').textContent = profiles.length ? 'Manage roster' : 'Create or import players';
    if (practiceMode === 'keeper' && profiles.length)
      $('#lineupHint').textContent = 'Select the striker who will shoot against you.';
    $('#fillXI').disabled = !pool.length || (editSide === 1 && !pool.some(p => !other.includes(p.num)));
    $('#fillXI').title = editSide ? 'Build a CPU team from players outside your starting lineup' : 'Choose the strongest positional fits';
    $('#clearXI').disabled = !list.some(Boolean);
    slots.forEach(({ position }, i) => {
      const row = document.createElement('button');
      row.className = 'lineSlot';
      const tag = document.createElement('strong');
      tag.textContent = position;
      const sel = document.createElement('div');
      const player = list[i];
      sel.textContent = player ? '#' + player.num + '  ' + player.name + ' · ' + player.main : 'Average Joe';
      row.setAttribute('aria-haspopup', 'dialog');
      const slotLabel = (editSide ? 'CPU slot ' : 'Slot ') + (i + 1) + ' ' + position + ' · ' + sel.textContent;
      const factor = fit(player, position);
      const rating = document.createElement('span');
      rating.textContent = player ? overall(adjusted(player, position)) + ' OVR' : '50 OVR';
      const delta = document.createElement('b');
      delta.textContent = !player ? 'Auto' : fitLabel(factor, player, position);
      const full = hasAdaptability(player) && player.main !== position;
      if (full) delta.title = 'Adaptability · 100% ratings';
      row.setAttribute('aria-label', slotLabel + (full ? ' · Adaptability, full ratings' : ''));
      delta.dataset.fit = player ? factor : '';
      row.onclick = () => {
        openDirectory({
          pool, slots, numbers, index: i, red: editSide === 1, opposite: other,
          shape: teams[editSide].shape,
          assign(next, selected, shape) {
            // Use the normal setup change handler so the pitch preview, saved
            // preference, team key and kickoff formation all agree.
            if (shape && shape !== teams[editSide].shape) {
              const selector = $(editSide ? '#cpuShape' : '#shapes');
              selector.value = shape;
              selector.onchange();
            }
            choose(next);
            $('#directoryDialog').close();
            root.querySelectorAll('button')[selected].focus({preventScroll:true});
          }
        });
      };
      row.append(tag, sel, rating, delta);
      root.append(row);
    });
    root.scrollTop = scroll;
  }
  function choose(choices) {
    const side = teams[editSide];
    side.numbers = choices;
    sheets[side.key] = choices;
    persist();
    paintLineup();
  }
  $('#fillXI').onclick = () => choose(bestFitNumbers(
    teams[editSide].slots, eligibleOutfield(), editSide ? playersOnOtherSide() : []
  ));
  $('#clearXI').onclick = () => choose(teams[editSide].slots.map(() => null));
  return {
    open() {
      loadDraft(profiles.length ? active : -1);
      showPage('ratings');
    },
    trainingKeeper,
    setup({ size, shape, cpuShape, training, hasOpponent, editingCPU, mode }) {
      practiceMode = training && mode || null;
      const previous = teams[editSide]?.key;
      teams = [teamSheet(training ? 'training' : 'match', size, shape, training)];
      if (hasOpponent) teams.push(teamSheet(training ? 'drill' : 'cpu', size, cpuShape, training));
      editSide = hasOpponent && (editingCPU || practiceMode === 'keeper') ? 1 : 0;
      teams.forEach((team,side) => {
        const reserved = protectedKeeper(side);
        if (reserved != null) team.numbers = team.numbers.map(n => n === reserved ? null : n);
      });
      paintKeeper();
      if (previous !== teams[editSide].key) $('#positions').scrollTop = 0;
      paintLineup();
    },
    publicRoster: () => profiles.map(upgradeProfile),
    lineup,
  };
}
