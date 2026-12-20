'use strict';
// Direct and two-window games have no relay server. Both seats run these
// rules and exchange actions only. Neither accepts a peer's team, draw or
// wallet as authoritative. Keep the transitions in sync with relay/draft.py.
function peerDraft(s, send, publish, fail) {
  const me = Number(!s.host), peer = 1-me, {cap,budget} = s;
  const pool = s.pool.map(p => p.num);
  checkWire([100,200].includes(budget) && Number.isInteger(cap) && cap >= 11 && cap <= 15 &&
    pool.length >= cap*2 && new Set(pool).size === pool.length);
  const stopped = [false,false];
  const state = {
    op:'state', rev:0, stage:'coin', turn:1, money:[budget,budget], limits:[11,11],
    cap, cost:budget/20, teams:[[],[]], round:0, remaining:pool.length,
    player:null, bid:null, face:null, call:null, winner:null, opener:null, history:[],
  };
  const allowed = {
    coin:['heads','tails'], order:['first','second'], open:['bid','give'],
    keep:['raise','pass','give'], give:['return','accept'],
    allocate:['take','gift'], bonus:['buy','stop'],
  };
  const available = i => state.teams[i].length < state.limits[i];
  const bonus = i => !stopped[i] && !available(i) && state.limits[i] < cap && state.money[i] >= state.cost;

  // Both players commit to a sequence before the call. Reveal only one
  // value per toss or draw. This keeps the remaining pool order private.
  const encoder = new TextEncoder();
  async function digest(value) {
    const bytes = await crypto.subtle.digest('SHA-256',encoder.encode(value));
    return Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('');
  }
  const link = (i,value) => digest('Strikeflow34/'+s.id+'/'+i+'/'+value);
  const chain = [randomId()+randomId()];
  let roster, commitment, pending = null, closed = false, step = 0;
  function write(data) {
    if (!closed) checkWire(send({t:'auction',data}));
  }
  async function init() {
    roster = await digest(JSON.stringify([s.size,cap,budget,s.pool]));
    for (let n=0;n<=cap*2;n++) chain.push(await link(me,chain.at(-1)));
    write({op:'init',roster,root:chain.pop()});
  }
  function reveal(kind) {
    const value = chain.pop();
    checkWire(!pending && value);
    pending = {kind,value};
    write({op:'draw',step:++step,value});
  }
  function show() {
    state.remaining = pool.length;
    if (!closed) publish(JSON.parse(JSON.stringify(state)));
  }
  function phase(stage, turn) {
    state.stage = stage;
    state.turn = turn;
    show();
  }
  function advance() {
    if (!pool.length) return phase(state.teams.every(t=>t.length>=11)?'done':'short',null);
    for (const side of [state.opener,1-state.opener]) {
      if (bonus(side)) return phase('bonus',side);
    }
    if (!available(0) && !available(1)) return phase('done',null);
    reveal('player');
  }
  function award(side, kind, price=0) {
    const payer = kind === 'give' ? 1-side : side;
    const pos = pool.indexOf(state.player);
    checkWire(pos >= 0 && available(side) && state.money[payer] >= price);
    state.money[payer] -= price;
    state.teams[side].push(pool.splice(pos,1)[0]);
    state.history.push([state.player,side,kind,price]);
    state.player = state.bid = null;
    state.opener = 1-state.opener;
    advance();
  }
  async function draw(data) {
    checkWire(pending && data.step === step && typeof data.value === 'string' &&
      /^[a-f0-9]{64}$/.test(data.value) && await link(peer,data.value) === commitment);
    commitment = data.value;
    const pair = me ? [data.value,pending.value] : [pending.value,data.value];
    const hash = await digest(JSON.stringify([s.id,step,...pair]));
    const random = parseInt(hash.slice(0,12),16) / 2**48;
    const {kind} = pending;
    pending = null;
    if (kind === 'coin') {
      state.face = random < 0.5 ? 'heads' : 'tails';
      state.winner = Number(state.face === state.call);
      return phase('order',state.winner);
    }
    state.player = pool[Math.floor(random*pool.length)];
    state.round++;
    if (!available(0) || !available(1)) return award(available(0)?0:1,'free');
    if (!state.money[0] && !state.money[1]) {
      stopped.fill(true);
      return award(state.opener,'auto');
    }
    if (!state.money[0] || !state.money[1]) return phase('allocate',state.money[0]?0:1);
    phase('open',state.opener);
  }
  function act(side, data) {
    const {op,rev,amount} = data, {stage,turn,bid,money} = state;
    const priced = ['bid','give','return','raise'].includes(op);
    checkWire(commitment && !pending && side === turn && rev === state.rev &&
      allowed[stage]?.includes(op) && Object.keys(data).length === (priced?3:2));
    if (priced) checkWire(Number.isInteger(amount) && amount >= (stage==='open'?0:bid+1) &&
      amount <= money[side]);
    if (stage === 'bonus') checkWire(bonus(side));
    if (side === me) write(data);
    state.rev++;
    const other = 1-side;
    if (stage === 'coin') {
      state.call = op;
      return reveal('coin');
    }
    if (stage === 'order') {
      state.opener = op === 'first' ? side : other;
      return advance();
    }
    if (stage === 'bonus') {
      if (op === 'stop') stopped[side] = true;
      else {
        money[side] -= state.cost;
        state.limits[side]++;
      }
      return advance();
    }
    if (stage === 'allocate') return award(op==='take'?side:other,'free');
    if (priced) {
      state.bid = amount;
      const giving = op === 'give' || op === 'return';
      if (giving && money[other] <= amount) return award(other,'give',amount);
      return phase(giving?'give':'keep',other);
    }
    award(op==='pass'?other:side,stage,bid);
  }

  // Keep async verification ordered with the next bid or lineup message.
  function input(data) {
    checkWire(data && typeof data.op === 'string' && !Array.isArray(data));
    if (data.op === 'init') {
      checkWire(!commitment && data.roster === roster && typeof data.root === 'string' &&
        /^[a-f0-9]{64}$/.test(data.root));
      commitment = data.root;
      return show();
    }
    if (data.op === 'draw') return draw(data);
    act(peer,data);
  }
  function stop() {
    if (closed) return;
    closed = true;
    fail();
  }
  let jobs = init().catch(stop);
  function queue(task) {
    jobs = jobs.then(() => { if (!closed) return task(); }).catch(stop);
  }
  return {
    submit: data => queue(()=>act(me,data)),
    receive: data => queue(()=>input(data)),
    after: queue,
    close() { closed = true; },
  };
}
