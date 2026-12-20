'use strict';
// Both the relay and direct engines must pass the same local ledger checks
// against the agreed roster before displaying it or enabling the team editor.
function verifyDraftState(s, m) {
  const ids = new Set(s.pool.map(p => p.num));
  const sizes = [0, 0], spent = [0, 0];
  checkWire(m.cap === s.cap && m.cost === s.budget / 20 &&
    ['coin','order','open','keep','give','allocate','bonus','done'].includes(m.stage));
  checkWire([m.teams,m.money,m.limits].every(a => Array.isArray(a) && a.length === 2));
  checkWire(Array.isArray(m.history) && m.history.length <= 2*s.cap);
  for (const [n,side,kind,price] of m.history) {
    checkWire(ids.delete(n) && (side === 0 || side === 1) && ['keep','give','auto','free'].includes(kind));
    checkWire(m.teams[side][sizes[side]++] === n && Number.isInteger(price) && price >= 0);
    spent[kind === 'give' ? 1-side : side] += price;
  }
  for (const i of [0,1]) {
    const limit = m.limits[i];
    checkWire(Number.isInteger(limit) && limit >= 11 && limit <= s.cap &&
      m.teams[i].length === sizes[i] && sizes[i] <= limit &&
      m.money[i] === s.budget - spent[i] - (limit - 11)*m.cost && m.money[i] >= 0);
  }
  checkWire(m.remaining === ids.size && (m.player === null || ids.has(m.player)));
  if (m.stage === 'done') checkWire(sizes.every(n => n >= 11));
  else checkWire(m.turn === 0 || m.turn === 1);
}

// ── Draft guide and pick history ──
// The same instructions appear before hosting and on both auction screens.
// This template contains only fixed copy. Player names are always text nodes.
function draftGuide() {
  return '<div class="draftGuide">' +
    '<b>Build an eleven</b><p>Each side starts with its own budget. You need 11 players, including someone to play in goal. Every draw is random. Click a portrait to check the player’s stats before bidding.</p>' +
    '<b>Who starts?</b><p>Red calls the coin toss. The winner chooses who opens round one. The opener switches every round, whoever wins the player.</p>' +
    '<b>Bid to keep</b><p>Open with any whole dollar amount, even $0. The opener cannot pass. The other team can raise by $1 or more to keep or give, or pass. If you pass, your opponent wins and pays their last bid. Earlier bids cost nothing.</p>' +
    '<b>Pay to give</b><p>You can bid to put the player on the other team. They can accept for free or raise to send the player back. Once a give-bid starts, you cannot switch back to keeping. The final giver loses the amount they bid. A team without enough cash to raise accepts automatically.</p>' +
    '<p class="draftExample"><strong>Example</strong> Blue offers $6 to give. Red raises to $9 to send the player back. Blue accepts and gets the player free. Red loses $9. Blue keeps the original $6.</p>' +
    '<b>Out of cash?</b><p>You can spend your entire budget. If one team hits $0, the other assigns each free draw while both have room. If both hit $0, the game alternates free picks. If only one team has room, it gets the next player free.</p>' +
    '<b>Reserves and kickoff</b><p>After 11, you can stop or buy one slot at a time up to the squad limit. Each costs $5 on a $100 budget or $10 on a $200 budget. You buy the slot before seeing the draw. Stopping is final. Choose your starting 11 from your squad, then Red clicks Ready and Blue kicks off.</p>' +
    '</div>';
}

function draftItem(parent, tag, css, text) {
  const el = document.createElement(tag);
  el.className = css;
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}

// Summarize actual awards, including any free draws that resolved between
// two screens. A give-bid is charged to the opposite side from the recipient.
function draftReceipt(row) {
  const [,i,kind,price] = row;
  if (kind === 'give') return price ? 'Free · '+(i ? 'Blue' : 'Red')+' paid $'+price+' to give' : 'Free · $0 give-bid';
  if (kind === 'keep') return 'Won for $'+price;
  return kind === 'auto' ? 'Free · Alternating pick' : 'Free pick';
}
function draftHistory(s, panel) {
  const m = s.draftState, profiles = new Map(s.pool.map(p=>[p.num,p]));
  const totals = draftItem(panel,'div','draftTotals');
  for (const i of [0,1]) {
    const spent = kind => m.history.reduce((sum,[,seat,reason,price]) =>
      sum + (reason===kind && (kind==='give'?1-seat:seat)===i ? price : 0),0);
    const fees = (m.limits[i]-11)*m.cost;
    const total = draftItem(totals,'div',i?'red':'blue');
    draftItem(total,'b','',(i?'Red':'Blue')+' spent $'+(s.budget-m.money[i]));
    draftItem(total,'span','','$'+spent('keep')+' to keep · $'+spent('give')+' to give · $'+fees+' in slots');
  }
  for (let index=m.history.length-1; index>=0; index--) {
    const row = m.history[index], [n,i] = row, p = profiles.get(n);
    const item = draftItem(panel,'div','draftRecord '+(i?'red':'blue'));
    draftItem(item,'small','','R'+(index+1));
    draftItem(item,'strong','',i?'Red':'Blue');
    draftItem(item,'span','',p.name+' · '+p.main);
    draftItem(item,'span','',draftReceipt(row));
  }
}

// Panels are part of the normal layout. Never put a full-screen game
// section over the buttons. Keep the reader's place across incoming bids.
function draftTools(s, label, active) {
  const m = s.draftState;
  const turn = $('#draftTurn');
  turn.textContent = label;
  turn.classList.toggle('active',active);
  const help = $('#draftHelp'), log = $('#draftLog');
  log.textContent = 'Picks · '+m.history.length;
  log.disabled = !m.history.length;
  const panel = $('#draftPanel');
  function display(key) {
    s.draftPanel = key;
    help.setAttribute('aria-expanded',String(key==='help'));
    log.setAttribute('aria-expanded',String(key==='log'));
    panel.replaceChildren();
    panel.hidden = !key;
    if (key==='help') panel.innerHTML = draftGuide();
    if (key==='log') draftHistory(s,panel);
    panel.scrollTop = s.draftScroll || 0;
  }
  function toggle(key) {
    s.draftScroll = 0;
    display(s.draftPanel===key ? null : key);
  }
  panel.onscroll = () => { if (panel.isConnected) s.draftScroll = panel.scrollTop; };
  help.onclick = () => toggle('help');
  log.onclick = () => toggle('log');
  display(s.draftPanel);
}

// Rebuild only the active auction screen. Bound handlers belong to exactly
// one auction revision, so queued clicks cannot bid on the next player.
function showDraft(s, page, status, sendAction, finish) {
  const m = s.draftState, stage = m.stage, me = Number(!s.host);
  const mine = m.turn === me, done = stage === 'done', side = ['Blue','Red'];
  const profiles = new Map(s.pool.map(p => [p.num, p]));
  const player = profiles.get(m.player), last = m.history.at(-1);
  const title = {coin:'Coin toss',order:'Choose the opener',open:'Opening bid',keep:'Live auction',
    give:'Give-bid',allocate:'Free pick',bonus:'Bonus slot',done:'Squads complete'};
  const line = 'Draft  /  '+ (player ? 'Round '+m.round : '11v11')+'  ·  '+
    m.remaining+' in pool  ·  Squad limit '+m.cap;
  page(line, title[stage],
    '<div id="draftDesk">' +
      '<div id="draftTools"><strong id="draftTurn" role="status"></strong>'+
        '<button id="draftHelp" type="button" aria-controls="draftPanel">How to draft</button>'+
        '<button id="draftLog" type="button" aria-controls="draftPanel"></button></div>'+
      '<div id="draftPanel" tabindex="0" hidden></div>'+
      '<div id="draftScore"></div><div id="draftLot"></div>'+
      '<div id="draftPrompt" role="status" aria-live="polite"></div>'+
      '<div id="draftActions"></div><div id="draftResult"></div>'+
      '<div id="draftLists"></div>'+
    '</div>');
  const other = 1-me, opponent = side[other];
  draftTools(s,done?'Draft complete':mine?'Your turn':'Waiting for '+opponent,mine || done);
  const add = draftItem;
  const actions = $('#draftActions'), lot = $('#draftLot');
  const amountMin = m.bid === null ? 0 : m.bid + 1;
  const canRaise = amountMin <= m.money[me];
  let amount, sent = false;
  const validAmount = () => /^\d+$/.test(amount.value) && Number.isInteger(Number(amount.value)) &&
    Number(amount.value)>=amountMin && Number(amount.value)<=m.money[me];
  const invalid = 'Enter a whole amount between $'+amountMin+' and $'+m.money[me]+'.';
  function action(op, label, main = false, priced = false) {
    const button = add(actions,'button','netBtn'+(main?' main':''),label);
    button.setAttribute('id','draft-'+op);
    button.type = 'button';
    button.onclick = () => {
      if (sent || s.draftState !== m || !button.isConnected) return;
      if (done) return finish();
      const cmd = { op, rev:m.rev };
      if (priced) {
        if (!validAmount()) {
          amount.oninput();
          status(invalid);
          amount.focus();
          return;
        }
        cmd.amount = Number(amount.value);
      }
      sent = true;
      status('');
      $('#draftTurn').textContent = 'Sending…';
      for (const el of actions.querySelectorAll('input,button')) el.disabled = true;
      $('#draftPrompt').textContent = stage === 'coin' ? 'Call sent · Flipping the coin…' : 'Confirming with the other side…';
      sendAction(cmd);
    };
  }

  // Price shortcuts edit the field only. The user must still choose the
  // type of bid. Show the possible deduction without changing the balance.
  function bidControls() {
    const entry = add(actions,'div','draftEntry');
    const label = add(entry,'label','draftAmount','Bid · $'+amountMin+'–$'+m.money[me]);
    amount = add(label,'input','');
    amount.setAttribute('id','draftAmount');
    amount.setAttribute('aria-describedby','draftPreview');
    amount.type = 'number';
    amount.min = String(amountMin);
    amount.max = String(m.money[me]);
    amount.step = '1';
    amount.value = amount.min;
    const keys = add(entry,'div','draftKeys');
    const preview = add(entry,'div','draftPreview');
    preview.setAttribute('id','draftPreview');
    preview.setAttribute('aria-live','polite');
    const buttons = [];
    for (const label of ['Min','+1','+5','Max']) {
      const key = add(keys,'button','',label);
      key.type = 'button';
      key.setAttribute('id','draft-'+label.replace('+','plus').toLowerCase());
      key.onclick = () => {
        const n = validAmount() ? Number(amount.value) : amountMin;
        amount.value = String(label==='Min' ? amountMin : label==='Max' ? m.money[me] :
          Math.min(m.money[me],n+Number(label)));
        amount.oninput();
      };
      buttons.push(key);
    }
    amount.oninput = () => {
      status('');
      const ok = validAmount(), n = Number(amount.value);
      amount.setAttribute('aria-invalid',String(!ok));
      preview.classList.toggle('invalid',!ok);
      buttons.forEach((b,i) => b.disabled = ok && (i===0 ? n===amountMin : n===m.money[me]));
      if (!ok) {
        preview.textContent = invalid;
        return;
      }
      const left = m.money[me]-n;
      const forced = n>=m.money[other];
      preview.textContent = 'If your bid stands, you pay $'+n+' and have $'+left+' left.'+
        (forced ? ' '+opponent+' cannot raise and must accept a give-bid.' :
          left===0 ? ' You can still get free picks.' : '');
    };
    amount.oninput();
  }

  const view = (p,red) => showPlayer(p,null,red);
  for (const i of [0,1]) {
    const team = m.teams[i], color = i ? 'red' : 'blue';
    const score = add($('#draftScore'),'div','draftBank '+color+(m.turn===i?' turn':''));
    add(score,'strong','',side[i]+(me === i?' · You':''));
    const filled = team.length, limit = m.limits[i];
    const need = filled<11 ? (11-filled)+' to go' : filled<limit ? '1 open slot' :
      filled===11 ? 'Team filled' : (filled-11)+(filled===12?' reserve':' reserves');
    add(score,'span','',filled+' / '+limit+' · '+need);
    add(score,'b','','$'+m.money[i]);
    const progress = add(score,'div','draftProgress');
    add(progress,'div','').style.width = (filled/limit*100)+'%';

    // Plain divs keep the global full-screen section rule off the controls.
    const list = add($('#draftLists'),'div','draftTeam '+color);
    list.setAttribute('role','group');
    list.setAttribute('aria-label',side[i]+' squad');
    add(list,'h3','',side[i]+' squad · '+team.length);
    if (!team.length) add(list,'span','draftEmpty','No picks yet');
    else {
      const roles = add(list,'div','draftRoles');
      roles.title = 'Main positions only. You can change roles in the lineup editor.';
      const groups = {GK:['GK'],DEF:['CB','LB','RB'],MID:['CDM','CM','CAM','LM','RM'],FWD:['LW','RW','ST']};
      for (const [name,positions] of Object.entries(groups)) {
        const n = team.filter(num => positions.includes(profiles.get(num).main)).length;
        add(roles,'span',n?'filled':'',name+' '+n);
      }
    }
    const names = add(list,'div','draftNames');
    for (const n of team.slice().reverse()) {
      const p = profiles.get(n);
      const b = add(names,'button','',p.main+'   '+p.name);
      const entry = m.history.find(row=>row[0]===n);
      const paid = entry[2] === 'keep' ? '$'+entry[3] : 'Free';
      add(b,'b','',paid+' · '+overall(p.ratings));
      b.title = 'View '+p.name+' · '+draftReceipt(entry);
      b.onclick = () => view(p,!!i);
    }
  }
  let prompt;
  if (player) {
    const portrait = add(lot,'button','draftPortrait');
    portrait.setAttribute('aria-label','View '+player.name);
    portrait.append(squadPortrait(player,!!me));
    portrait.onclick = () => view(player,!!me);
    const profile = add(lot,'div','draftProfile');
    add(profile,'small','',[player.main,...player.subs].join(' / ')+'  ·  #'+player.num);
    add(profile,'strong','',player.name);
    const info = add(profile,'button','draftView',overall(player.ratings)+' OVR · View stats');
    info.onclick = portrait.onclick;
    const best = STAT_ROWS.slice().sort(([a],[b]) => player.ratings[b]-player.ratings[a]).slice(0,2);
    add(profile,'div','draftSkills',best.map(([key,label])=>label+' '+player.ratings[key]).join('  ·  '));
    const price = add(lot,'div','draftPrice');
    add(price,'small','',m.bid === null ? (stage === 'allocate' ? 'Free pick' : 'Opens at') :
      side[1-m.turn]+(stage === 'give' ? ' offers to give' : ' bids to keep'));
    add(price,'strong','','$'+(m.bid ?? 0));
    if (stage !== 'allocate') {
      const room = m.teams.every((team,i) => team.length+1 < m.limits[i]);
      const next = room && (m.bid ?? 0) < m.money[1-m.turn];
      add(price,'small','',next ? side[1-m.opener]+' opens next' : side[m.opener]+' opens this round');
    }
  } else {
    const summary = add(lot,'div','draftIntro');
    if (stage === 'coin') {
      add(summary,'strong','','Heads or tails?');
      add(summary,'span','','Red calls the toss. The winner chooses who bids first.');
      add(summary,'div','draftNote','Build a team of 11 · $'+m.money[0]+' each · '+
        (m.cap>11?'Extra slots cost $'+m.cost+' each':'No reserves'));
    } else if (stage === 'order') {
      add(summary,'strong','',m.face.toUpperCase()+' · '+side[m.winner]+' wins');
      add(summary,'span','','Red called '+m.call+'. The opener must bid and switches every round.');
    } else if (stage === 'bonus') {
      add(summary,'strong','', 'Slot '+(m.limits[m.turn]+1)+'  /  $'+m.cost);
      add(summary,'span','','Buy space for one more player before the next draw. You may still need to bid.');
    } else {
      add(summary,'strong','', 'Choose your starting eleven');
      add(summary,'span','', 'Your squad has '+m.teams[me].length+' players. Best fit picks your starters. You can change formation and swap players.');
    }
  }

  // Explain both possible outcomes in the current seat's terms, even when
  // only the other seat has buttons. The engine remains the source of truth.
  if (done) {
    prompt = s.host ? 'Set your lineup. Once Red is ready, click Kick off.' :
      'Set your lineup and click Ready. Blue will kick off.';
    action('finish','Set lineup',true);
  } else if (!mine) {
    const waiting = {
      coin:'Red is choosing heads or tails. You can read How to draft while you wait.',
      order:opponent+' chooses who opens round one. If you open, you can start at $0.',
      open:opponent+' must open with a bid to keep this player or pay to give them to you.',
      keep:'You bid $'+m.bid+' to keep. '+opponent+(m.money[other]<=m.bid ?
        ' cannot raise. You get the player when they pass.' : ' can raise or pass. You pay only if they pass.'),
      give:'You offered $'+m.bid+' to give. '+opponent+' can accept for free or raise to send the player back.',
      allocate:'You have $0. '+opponent+' will choose who gets this player for free.',
      bonus:opponent+' can buy a slot for $'+m.cost+' or stop. The next draw waits for that choice.',
    };
    prompt = waiting[stage];
  } else if (stage === 'coin') {
    prompt = 'Make your call. A correct guess lets you choose the bidding order.';
    action('heads','Heads',true);
    action('tails','Tails');
  } else if (stage === 'order') {
    prompt = 'Bid first to set the opening price. Bid second to see the offer before you decide.';
    action('first','Bid first',true);
    action('second','Bid second');
  } else if (stage === 'bonus') {
    prompt = 'Buy now and have $'+(m.money[me]-m.cost)+' left, or stop and lock your squad for the match.';
    action('buy','Buy slot · $'+m.cost,true);
    action('stop','Stop at '+m.teams[me].length);
  } else if (stage === 'allocate') {
    prompt = opponent+' has $0. Pick a team for this player. Neither side pays.';
    action('take','Take for free',true);
    action('gift','Give to '+opponent);
  } else {
    if (stage === 'open') prompt = 'You must open. Bid to keep this player or pay to give them to '+opponent+'. You can start at $0.';
    else if (stage === 'give') prompt = 'Accept for free and '+opponent+' pays $'+m.bid+'. Or raise to send the player back at your expense.';
    else prompt = canRaise ?
      'Pass and '+opponent+' gets the player for $'+m.bid+'. Raise to keep them yourself or pay to put them on '+opponent+'’s team.' :
      'You need $'+amountMin+' to raise. Pass to let '+opponent+' take this player for $'+m.bid+'.';
    if (canRaise) {
      bidControls();
      if (stage === 'give') action('return','Raise & send back',false,true);
      else {
        action(stage === 'open'?'bid':'raise',stage === 'open'?'Bid to keep':'Raise to keep',true,true);
        action('give','Pay to give',false,true);
      }
    }
    if (stage === 'keep') action('pass','Pass',!canRaise);
    if (stage === 'give') action('accept','Accept free',true);
  }
  $('#draftPrompt').textContent = prompt;
  const result = $('#draftResult');
  if (last) {
    const [id,i] = last;
    result.textContent = (last[2]==='auto'?'Both teams ran out of cash. Picks alternated. ':'')+
      'R'+m.history.length+' · '+side[i]+' got '+profiles.get(id).name+' · '+draftReceipt(last);
  } else if (player) result.textContent = 'Coin landed '+m.face+' · '+side[m.winner]+' won · '+side[m.opener]+' opened first';
  $('#duel').scrollTop = 0;
}
