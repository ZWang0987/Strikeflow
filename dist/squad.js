'use strict';
// ── TEAM SELECTION   /   Shared solo and online picker ──
// Filter the displayed list without changing the underlying roster. Shirt numbers identify
// players across sorting and search.
// One directory serves the editor, solo team sheet and both multiplayer seats.
// A shirt number is stable across filtering and sorting. Never use a visible row
// index to identify a player or a position (teams can have three CBs).
function matchingPlayers(pool, query, role, sort, target) {
  const terms = query.trim().toLowerCase().split(/\s+/);
  const rows = pool.filter(p => {
    if (role && p.main !== role && !p.subs.includes(role)) return false;
    const haystack = [p.name, '#' + p.num, p.main, ...p.subs, ...p.traits.map(k => TRAITS[k][0])].join(' ').toLowerCase();
    return terms.every(term => term.startsWith('#') ? String(p.num) === term.slice(1) : haystack.includes(term));
  });
  const score = p => overall(p.ratings);
  return rows.sort((a,b) => {
    if (sort === 'name') return a.name.localeCompare(b.name) || a.num - b.num;
    if (sort === 'number') return a.num - b.num;
    if (sort === 'fit') {
      const delta = fit(b, target) - fit(a, target);
      if (delta) return delta;
      // Keep specialists in their main position before filling gaps with flexible players.
      if (target && (a.main === target) !== (b.main === target)) return a.main === target ? -1 : 1;
    }
    return score(b) - score(a) || a.num - b.num;
  });
}
// Fill main roles, then other full-strength roles, then reduced roles. CPU auto-fill
// excludes the human starters. Manual picks can still set up mirror matches.
// ── Automatic assignments ──
// Rank by overall within each fit tier. Fill main positions first, then other full fits,
// secondary fits and remaining roles. Keep the goalkeeper separate from outfield slots.
function bestFitNumbers(slots, pool, exclude = []) {
  const chosen = slots.map(() => null);
  const used = new Set(exclude);
  const ranked = pool.slice().sort((a, b) => overall(b.ratings) - overall(a.ratings));
  for (const target of ['main', 1, SECONDARY_FIT, OTHER_FIT]) {
    slots.forEach(({ position }, i) => {
      if (chosen[i] != null) return;
      const pick = ranked.find(p => !used.has(p.num) &&
        (target === 'main' ? p.main === position : fit(p, position) === target));
      if (pick) {
        chosen[i] = pick.num;
        used.add(pick.num);
      }
    });
  }
  return chosen;
}
function placeStarter(numbers, index, number) {
  const next = numbers.slice(), old = number == null ? -1 : numbers.indexOf(number);
  if (old >= 0) next[old] = next[index];
  next[index] = number;
  return next;
}
function squadSlots(size, shape, training = false) {
  const slots = formation(size, shape);
  if (size > 1 && !training) slots.push({ position: 'GK', role: 'keeper', lane: 0, row: slots.at(-1).row + 1 });
  return slots;
}
// Rearrange a starting XI without choosing anybody from the bench. Match the
// ten outfield slots one-to-one, even with repeated roles. A bitmask records
// which destinations are already filled. This runs only on formation edits.
// ── Changing formation ──
// Reassign existing players to available roles. Test full and partial lineups, including a
// player with Adaptability.
function reshapeXI(before, after, numbers, byNumber) {
  const n = before.length - 1; // Both 11v11 shapes end with the keeper.
  const costs = before.slice(0,n).map((from,i) => {
    const player = byNumber.get(numbers[i]);
    return after.slice(0,n).map(to => {
      const same = from.position === to.position;
      const side = from.lane * to.lane < 0 ? 3 : 0;
      const distance = Math.abs(from.lane-to.lane)*5 + Math.abs(from.row-to.row);
      const role = from.role === to.role ? 0 : 5;
      const deduction = player ? (1-fit(player,to.position))*100 : 0;
      // Empty spaces have low priority so an existing player keeps their role.
      return (player ? 1 : 0.04) * ((same ? 0 : 28) + distance + side + role + deduction);
    });
  });
  const full = (1 << n) - 1, best = new Float64Array(full+1).fill(Infinity);
  const choice = new Uint8Array(full+1);
  best[full] = 0;
  function solve(i,mask) {
    if (best[mask] !== Infinity) return best[mask];
    for (let j=0; j<n; j++) {
      if (mask & (1<<j)) continue;
      const cost = costs[i][j] + solve(i+1,mask | (1<<j));
      if (cost < best[mask]) {
        best[mask] = cost;
        choice[mask] = j;
      }
    }
    return best[mask];
  }
  solve(0,0);
  const next = numbers.slice();
  for (let i=0,mask=0; i<n; i++) {
    const dest = choice[mask];
    next[dest] = numbers[i];
    mask |= 1<<dest;
  }
  return next;
}

// Display the shape from the team's own end. The field and list share the
// same selected index. Raw profile strings only go into DOM text properties.
// ── Directory controls ──
// DOM construction happens here. Edit squad.css for grid size, scroll area, selection colors and
// smaller screens.
function squadBrowser(root, { pool, drafted = false, slots, numbers, index = 0, red = false, opposite, edit, assign, selected,
    shape = null, formationSelect = null, canEdit = () => true }) {
  closePlayerDetails();
  const picking = !!slots;
  root.className = 'directory' + (picking ? ' teamSheet' : '') + (red ? ' away' : '');
  root.innerHTML = (picking && slots.length > 1 ?
    '<div class="sheetTools" role="group" aria-label="Lineup tools"></div>' : '') + (picking ?
    '<div class="board"><div class="pitchMap" role="group" aria-label="Your formation"><i></i></div>' +
    '<div class="mapLegend">Select a position, then choose a player. Picking a starter swaps positions.</div></div>' : '') +
    '<div class="directoryPanel"><div class="dirHeading"><strong></strong><span role="status"></span></div>' +
    '<div class="dirFilter"><input type="search" aria-label="Search players" placeholder="Name, #, role or trait" autocomplete="off">' +
    '<select aria-label="Filter by position"><option value="">All roles</option></select>' +
    '<select aria-label="Sort players">' + (picking ? '<option value="fit">Best fit</option>' : '') +
    '<option value="rating">Overall</option><option value="name">Name</option><option value="number">Shirt #</option></select></div>' +
    '<div class="dirRows" tabindex="0" aria-label="Players" role="group"></div>' +
    (picking ? '<div class="dirFooter"><button type="button">Use Average Joe</button><button type="button" class="seeStarter" aria-haspopup="dialog">View starter</button><span role="status"></span></div>' : '') +
    '</div>';
  const get = selector => root.querySelector(selector);
  const search = get('input'), [role, sort] = root.querySelectorAll('select'), list = get('.dirRows');
  const map = get('.pitchMap'), info = get('.dirFooter span');
  const byNumber = new Map(pool.map(p => [p.num, p]));
  if (red && opposite) {
    map.setAttribute('aria-label', 'CPU formation');
  }
  for (const pos of POSITIONS) role.add(new Option(pos, pos));
  const add = (parent, tag, label) => {
    const node = document.createElement(tag);
    node.textContent = label;
    parent.append(node);
    return node;
  };
  // A single editor stays mounted during assignments, swaps and formation
  // changes. Keep immutable snapshots for Undo and keep each seat independent.
  const multi = picking && slots.length > 1;
  const history = [];
  let moving = false, dragging = null, reference = null;
  let shapeSelect = formationSelect, moveButton, undoButton, counter, legend;
  const locked = () => !canEdit() || root.isConnected === false;
  if (multi) {
    const tools = get('.sheetTools');
    legend = get('.mapLegend');
    if (shape && slots.length === 11) {
      if (!shapeSelect) {
        const label = add(tools,'label','Formation');
        shapeSelect = add(label,'select','');
        shapeSelect.className = 'sheetFormation';
      }
      shapeSelect.replaceChildren();
      for (const name of Object.keys(TACTICS)) shapeSelect.add(new Option(name,name));
      shapeSelect.value = shape;
      shapeSelect.onchange = () => {
        const nextShape = shapeSelect.value;
        if (locked() || !Object.hasOwn(TACTICS,nextShape) || nextShape === shape) {
          shapeSelect.value = shape;
          return;
        }
        remember();
        // Revisit any formation without accumulating positional drift.
        const active = numbers[index], old = slots[index];
        reference ??= {slots,numbers};
        shape = nextShape;
        slots = squadSlots(11,shape);
        numbers = reshapeXI(reference.slots,slots,reference.numbers,byNumber);
        index = active != null ? numbers.indexOf(active) : slots.findIndex(s => s.position === old.position);
        if (index < 0) index = 0;
        changed('Formation changed to ' + shape, true);
      };
    }
    counter = add(tools,'span','');
    counter.className = 'sheetCount';
    const action = (label, fn) => {
      const b = add(tools,'button',label);
      b.type = 'button';
      b.onclick = () => { if (!locked()) fn(); };
      return b;
    };
    moveButton = action('Move / Swap', () => {
      if (numbers[index] == null) return;
      moving = !moving;
      info.textContent = moving ? 'Choose a destination on the pitch.' : '';
      updateTools();
    });
    action('Best fit', () => {
      const next = bestFitNumbers(slots,pool,red && opposite ? opposite : []);
      if (numbers.every((num,i) => num === next[i])) {
        info.textContent = 'Best fit already selected.';
        return;
      }
      remember();
      numbers = next;
      reference = null;
      changed('Best fit applied',true);
    });
    undoButton = action('Undo', () => {
      if (!history.length) return;
      ({numbers,slots,index,shape,reference} = history.pop());
      changed('Last change undone',true);
    });
  }
  // ── Undo and selection ──
  // Record changes before a move so users can undo assignments and formation changes in the same
  // session.
  function remember() {
    if (!multi) return;
    history.push({numbers,slots,index,shape,reference});
    if (history.length > 60) history.shift();
  }
  function updateTools() {
    if (!multi) return;
    const selectedPlayer = byNumber.get(numbers[index]);
    const count = numbers.filter(n=>n!=null).length;
    counter.textContent = count + ' / ' + slots.length + ' picked';
    moveButton.disabled = !selectedPlayer;
    moveButton.textContent = moving ? 'Cancel move' : 'Move / Swap';
    moveButton.setAttribute('aria-pressed',moving);
    undoButton.disabled = !history.length;
    map.classList.toggle('movingPlayer',moving);
    if (shapeSelect) shapeSelect.value = shape;
    legend.textContent = moving
      ? 'Choose another position for ' + selectedPlayer.name + '. An occupied spot swaps both players.'
      : 'Drag a starter to another spot or select Move / Swap. Choose a name in the list to fill the highlighted role.';
  }
  function focusSlot() {
    map.querySelectorAll('button')[index]?.focus({preventScroll:true});
  }
  function selectSlot(i) {
    if (locked()) return;
    if (moving && i !== index) return moveStarter(index,i);
    moving = false;
    index = i;
    search.value = role.value = '';
    info.textContent = '';
    drawBoard();
    showRows();
    focusSlot();
  }
  function moveStarter(from,to) {
    if (locked() || from === to || numbers[from] == null) return;
    remember();
    const swapped = numbers[to] != null, name = byNumber.get(numbers[from]).name;
    numbers = placeStarter(numbers,to,numbers[from]);
    index = to;
    reference = null;
    changed(name + (swapped ? ' swapped into ' : ' moved to ') + slots[to].position,true);
    focusSlot();
  }
  function allowDrag(button,i) {
    button.draggable = numbers[i] != null;
    button.ondragstart = e => {
      if (locked() || numbers[i] == null) return e.preventDefault();
      dragging = i;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain',String(i));
    };
    button.ondragover = e => {
      if (dragging == null || dragging === i || locked()) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      button.classList.add('dropHere');
    };
    button.ondragleave = () => button.classList.remove('dropHere');
    button.ondragend = () => {
      dragging = null;
      map.querySelectorAll('.dropHere').forEach(el=>el.classList.remove('dropHere'));
    };
    button.ondrop = e => {
      // Ignore external drops. The source index belongs to this pitch only.
      if (dragging == null) return;
      e.preventDefault();
      const from = dragging;
      dragging = null;
      moveStarter(from,i);
    };
  }
  function changed(message,resetSearch=false) {
    moving = false;
    dragging = null;
    const scroll = list.scrollTop;
    if (resetSearch) search.value = role.value = '';
    assign(numbers,index,shape);
    if (root.isConnected === false) return;
    drawBoard();
    showRows();
    if (!resetSearch) list.scrollTop = scroll;
    info.textContent = message;
  }
  // ── Formation board ──
  // Keep the active slot highlighted while filtering. Compare both team colors and keyboard
  // selection.
  function drawBoard() {
    if (!map) return;
    updateTools();
    map.querySelectorAll('button').forEach(el => el.remove());
    const last = slots.at(-1).row;
    map.classList.toggle('splitLines', last >= 4);
    slots.forEach((s,i) => {
      const p = byNumber.get(numbers[i]), active = i === index;
      const b = add(map, 'button', '');
      b.type = 'button';
      const y = last ? 11 + 78 * s.row / last : 50;
      // Widen the paired central midfielders around their holding midfielder.
      const x = 50 + s.lane * (Math.abs(s.lane) === 0.32 ? 74 : 49);
      // CAM and CDM markers are offset within their line, preserving room on either side.
      b.style.left = x + '%';
      const offset = last < 4 ? (s.position === 'CDM' ? 6 : s.position === 'CAM' ? -5 : 0) : 0;
      b.style.top = (y + offset) + '%';
      b.setAttribute('aria-pressed', active);
      b.setAttribute('aria-label', 'Slot ' + (i+1) + ' ' + s.position + ' · ' + (p ? p.name : 'Average Joe'));
      add(b, 'b', s.position);
      add(b, 'span', p ? p.name : 'Joe');
      b.title = s.position + ' · ' + (p
        ? '#' + p.num + ' ' + p.name + ' · ' + overall(adjusted(p, s.position)) + ' OVR'
        : 'Average Joe');
      if (multi) allowDrag(b,i);
      b.onclick = () => selectSlot(i);
    });
  }
  function pick(p) {
    if (locked()) return;
    if (!picking) return edit(p);
    const target = slots[index].position;
    const num = p?.num ?? null;
    const empty = numbers[index] == null;
    const starter = num != null && numbers.includes(num);
    if (multi && numbers[index] === num) {
      moving = false;
      updateTools();
      info.textContent = 'Already selected.';
      return;
    }
    remember();
    numbers = placeStarter(numbers,index,num);
    reference = null;
    // Only advance on a new addition to an empty spot. Replacements, swaps
    // and clears keep the selected spot so that its new rating stays visible.
    const advance = multi && empty && p && !starter && numbers.filter(n=>n!=null).length < pool.length;
    if (advance) {
      const next = numbers.findIndex((n,j) => j>index && n==null);
      const open = next < 0 ? numbers.indexOf(null) : next;
      if (open >= 0) {
        index = open;
        changed(p.name + ' assigned to ' + target,true);
        search.focus({preventScroll:true});
        return;
      }
    }
    changed(p ? p.name + (starter ? ' swapped into ' : ' assigned to ') + target : target + ' cleared');
    if (!multi) return;
    const activeRow = get('.dirRows [aria-pressed="true"]');
    if (activeRow) activeRow.focus({preventScroll:true});
    else focusSlot();
  }
  // ── Search results ──
  // Visible rows reflect filters. Keep the underlying player id when opening the viewer or
  // assigning a slot.
  function showRows() {
    const target = slots?.[index].position;
    const rows = matchingPlayers(pool, search.value, role.value, sort.value, target);
    const current = picking ? numbers[index] : selected;
    const player = byNumber.get(current);
    get('.dirHeading strong').textContent = picking ?
      target + '  /  ' + (player ? player.name : 'Average Joe') + '  ·  ' + (player ? overall(adjusted(player, target)) : 50) + ' OVR'
      : 'Saved players';
    get('.dirHeading span').textContent = rows.length + ' of ' + pool.length;
    list.replaceChildren();
    list.scrollTop = 0;
    if (!rows.length) add(list, 'div', pool.length ? 'No matches. Try another name or role.' : 'No custom players yet. Empty positions use Average Joe at 50 OVR.').className = 'emptyRows';
    for (const p of rows) {
      const group = add(list, 'div', '');
      group.className = 'scoutRow';
      const row = add(group, 'button', '');
      row.type = 'button';
      row.setAttribute('aria-pressed', current === p.num);
      const id = add(row, 'b', '');
      id.append(squadPortrait(p,red,target ? target === 'GK' : p.main === 'GK'));
      add(id, 'i', '#' + p.num);
      const identity = add(row,'span','');
      add(identity,'strong',p.name);
      add(identity,'small', [p.main, ...p.subs].join(' · '));
      if (picking) {
        const j = numbers.indexOf(p.num);
        const factor = fit(p, target);
        const badge = add(row,'span',fitLabel(factor, p, target));
        if (target !== p.main && hasAdaptability(p)) badge.title = 'Adaptability · 100% ratings';
        badge.dataset.fit = factor;
        if (j >= 0) add(badge,'small',j === index ? 'Selected' : 'Swap ' + slots[j].position);
        else if (opposite?.includes(p.num)) add(badge, 'small', red ? 'On your team' : 'On CPU team');
      } else {
        add(row,'span','Speed ' + p.ratings.speed + ' / ' + p.ratings.carry).title = 'Off ball / with ball';
      }
      add(row, 'em', (picking ? overall(adjusted(p, target)) : overall(p.ratings)) + ' OVR');
      row.onclick = () => pick(p);
      const view = add(group, 'button', 'View');
      view.type = 'button';
      view.className = 'viewProfile';
      view.setAttribute('aria-label', 'View ' + p.name + ' stats');
      view.setAttribute('aria-haspopup', 'dialog');
      view.onclick = () => {
        const other = picking && numbers.includes(p.num) && current !== p.num;
        const action = !picking ? 'Edit player' : (other ? 'Swap into ' : 'Assign to ') + target;
        showPlayer(p, target, red, action, () => {
          // The host may have changed the setup while a guest was reading.
          if (row.isConnected && !row.disabled) pick(p);
        });
      };
    }
  }
  if (picking) {
    if (drafted) get('.dirFooter button').hidden = true;
    else get('.dirFooter button').onclick = () => pick(null);
    get('.seeStarter').onclick = () => {
      const role = slots[index].position;
      const current = byNumber.get(numbers[index]) || upgradeProfile({
        name:'Average Joe', main:role, skin:1, hair:0, boots:0, ratings:buildRatings()
      });
      showPlayer(current, role, red);
    };
  }
  search.oninput = role.onchange = sort.onchange = showRows;
  search.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      list.querySelector('button')?.click();
    }
  };
  drawBoard();
  showRows();
  return search;
}
function openDirectory(options) {
  const dialog = $('#directoryDialog');
  $('#dirTitle').textContent = options.keeper ? 'Training keeper' : options.red ? 'CPU lineup' : options.slots ? 'Starting lineup' : 'My roster';
  dialog.classList.toggle('cpuPicker', !!options.red);
  // Stage all changes in a local draft. Escape or Cancel leaves the saved
  // sheet untouched. A single-position picker still commits on one click.
  const batch = options.slots?.length > 1;
  const apply = $('#applyLineup'), cancel = $('#cancelLineup');
  apply.hidden = cancel.hidden = !batch;
  $('#closeDirectory').hidden = !!batch;
  const initial = options.shape || null;
  let draft = [options.numbers, options.index || 0, initial];
  const search = squadBrowser($('#directoryBody'), batch ? {...options,
    canEdit: () => dialog.open,
    assign(numbers, index, shape) {
      draft = [numbers,index,shape];
      $('#sheetSaveHint').textContent = initial && shape !== initial
        ? 'Apply saves this XI to ' + shape + '. Your previous formation stays saved.'
        : 'Apply to save all changes together.';
    }
  } : options);
  $('#sheetSaveHint').hidden = !batch;
  $('#sheetSaveHint').textContent = 'Apply to save all changes together.';
  cancel.onclick = () => dialog.close();
  apply.onclick = () => {
    if (batch && dialog.open) options.assign(...draft);
  };
  if (options.keeper) $('#directoryBody .mapLegend').textContent =
    'Choose a keeper for practice. Natural keepers get full ratings. Average Joe has 50 in every stat.';
  $('#closeDirectory').onclick = () => dialog.close();
  dialog.showModal();
  dialog.scrollTop = 0;
  search.focus();
}
