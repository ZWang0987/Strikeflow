// Node 22+ and Python 3.10+. Start a loopback-only Room with no tunnel.
// Two independent websocket clients use the same transport as the game.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const env = vm.createContext({
  TextEncoder,
  TextDecoder,
  WebSocket,
  crypto: require('node:crypto').webcrypto,
  setTimeout,
  clearTimeout,
  ArrayBuffer,
  Uint8Array,
  DataView,
  console,
  require,
  atob,
  btoa,
});
for (const f of [
  'dist/tuning.js',
  'dist/stats.js',
  'dist/match.js',
  'dist/render.js',
  'dist/duel.js',
  'dist/lobby.js',
  'dist/internet.js',
  'tests/flight.js',
]) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), env, { filename: f });
}
const child = spawn(
  process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
  [
    '-B',
    '-I',
    '-c',
    [
      'import asyncio,sys,os',
      'sys.path.insert(0,os.path.abspath("relay"))',
      'from host import Room',
      'async def test():',
      ' room=Room()',
      ' async with room.listen() as server:',
      '  print(server.sockets[0].getsockname()[1],*room.tickets,flush=True)',
      '  await asyncio.wait_for(room.finished.wait(),40)',
      'asyncio.run(test())',
    ].join('\n'),
  ],
  { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }
);
const timer = setTimeout(() => {
  child.kill();
  console.error('Relay test timed out');
  process.exit(1);
}, 42500);
async function test() {
  const [line] = await once(child.stdout, 'data');
  const [port, h, g] = line.toString().trim().split(' ');
  const url = 'ws://127.0.0.1:' + port + '/match';
  const host = env.relayTicket('HOST18|my-local-test.trycloudflare.com|' + h + '|' + g, true);
  assert.ok(!host.invite.includes(h));
  assert.ok(host.invite.startsWith('NET18|'));
  assert.ok(
    env.relayTicket('HOST10|my-local-test.trycloudflare.com|' + h + '|' + g, true).invite.startsWith('NET18|')
  );
  assert.throws(() => env.relayTicket(host.invite.replace('NET18', 'NET10'), false));
  const guest = env.relayTicket(host.invite, false);
  assert.equal(
    env.relayTicket(host.invite.slice(0, 78) + '\r\n  ' + host.invite.slice(78), false).key,
    guest.key
  );
  assert.throws(() => env.relayTicket(host.invite, true));
  assert.throws(() => env.relayTicket(host.invite.replace('trycloudflare.com', 'invalid.local'), false));
  assert.equal(host.key, guest.key);
  // Reject unknown tickets before exposing either endpoint.
  const bad = new WebSocket(url);
  bad.onopen = () => bad.send('0'.repeat(64));
  await new Promise(
    (resolve) =>
      (bad.onclose = (e) => {
        assert.equal(e.code, 1008);
        resolve();
      })
  );
  const s = { host: true },
    r = { host: false };
  const dc = (ticket, side, wait) => env.internetChannel({ ...ticket, url }, side, wait);
  let blue, red;
  const on = (ws, event) =>
    new Promise((res, rej) => {
      ws['on' + event] = res;
      ws.onerror = () => rej(Error('channel failed'));
    });
  const hostWaiting = new Promise((res) => {
    blue = dc(host, s, res);
  });
  const online = on(blue, 'open');
  await hostWaiting;
  red = dc(guest, r, () => {});
  await Promise.all([online, on(red, 'open')]);
  assert.ok(s.proof);
  assert.equal(s.proof, r.proof);
  // Exercise the real encrypted channel at the maximum roster size.
  // Include all optional traits and the new independent speed values.
  const pool = vm.runInContext(`roomRoster(Array.from({length:99}, (_,i)=>({
    num:i+1,name:'Player '+(i+1),hair:i%12,boots:2,skin:1,traits:Object.keys(TRAITS),
    style:HAIRSTYLES[i%HAIRSTYLES.length],gear:Object.keys(GEAR),accent:'Scarlet',build:BUILDS[i%4],
    ratings:{...buildRatings(),speed:180-i,carry:1+i,passAccuracy:i+30},
    moves:{stand:'sole',move:'croqueta',sprint:'chop',hold:'vcut',double:'heel'}
  })))`,env);
  let restored = [];
  for (let i=0; i<pool.length; i+=8) {
    const inbound = on(red,'message');
    blue.send(JSON.stringify({t:'pool',list:pool.slice(i,i+8)}));
    const batch = JSON.parse((await inbound).data);
    restored = env.roomRoster(restored.concat(batch.list));
  }
  assert.equal(restored.length,99);
  assert.equal(restored[98].ratings.carry,99);
  assert.equal(restored[98].ratings.speed,82);
  assert.equal(restored[98].ratings.passAccuracy,128);
  assert.ok(restored[98].traits.includes('golden'));
  assert.equal(restored[98].moves.sprint,'chop');
  assert.equal(restored[98].traits.length, pool[98].traits.length);
  // Send the real lineup editor's Ready, revision, start and match packets
  // through this pair of encrypted WebSockets in both directions.
  await require('./lineup-editor.cjs').onlineEditing(pool, async (blueToRed, packet) => {
    const incoming = on(blueToRed ? red : blue, 'message');
    (blueToRed ? blue : red).send(JSON.stringify(packet));
    return JSON.parse((await incoming).data);
  });
  const state = vm.runInContext(
    'const netGame = new Match(false,input,v,()=>{},11,1,"free",[],"4-3-3",{squad:[]},90);addOpponent(netGame);v.start(netGame);netGame',
    env
  );
  const input = on(blue, 'message');
  red.send(JSON.stringify({ key: 'up', down: true, yaw: Math.PI, lift: 0.17 }));
  env.guestInput(state, JSON.parse((await input).data), 100);
  const z = state.red.me.z;
  let count = 0;
  const received = new Promise((resolve) => {
    red.onmessage = (event) => {
      const f = JSON.parse(event.data);
      assert.equal(f.seq, ++count);
      assert.equal(f.players.length, 22);
      assert.ok(f.core[1] > 5300);
      if (count === 65) resolve();
    };
  });
  for (let i = 1; i <= 65; i++) {
    state.tick(0.01);
    blue.send(JSON.stringify(env.snapshot(state, i)));
  }
  await received;
  assert.ok(state.red.me.z < z);
  // Send real input edges over the encrypted sockets, then apply
  // the resulting snapshot to an independently constructed guest.
  const next = state.field[1][1];
  for (const key of ['lock', 'curlL', 'swap']) {
    for (const down of [true, false]) {
      const inbound = on(blue, 'message');
      red.send(
        JSON.stringify({ key, down, yaw: Math.PI, lift: 0.18, from: state.red.me.id, target: next.id })
      );
      env.guestInput(state, JSON.parse((await inbound).data), 900);
    }
  }
  const client = vm.runInContext('new Match(false,input,v,()=>{},11,1,"free",[],"4-3-3",{squad:[]},90)', env);
  const response = on(red, 'message');
  blue.send(JSON.stringify(env.snapshot(state, 66)));
  env.presentFrame(client, JSON.parse((await response).data));
  assert.ok(client.playerLock && !state.playerLock);
  assert.equal(client.bend, -1);
  assert.equal(client.me.id, next.id);
  assert.equal(state.bend, 0);
  // Drive the red keeper and choose a receiver over the same sockets.
  const keeper = state.keep[1];
  async function edge(key, down, stamp, yaw = Math.PI, extra = {}) {
    const inbound = on(blue, 'message');
    red.send(JSON.stringify({ key, down, yaw, lift: 0.16, ...extra }));
    env.guestInput(state, JSON.parse((await inbound).data), stamp);
  }
  await edge('up', false, 1000);
  await edge('keeper', true, 1050);
  await edge('keeper', false, 1060);
  assert.equal(state.red.me, keeper);
  state.take(keeper);
  Object.assign(state.ball, { x: keeper.x, z: keeper.z, y: 1 });
  Object.assign(next, { x: -7, z: keeper.z - 13, stun: 0 });
  const saved = on(red, 'message');
  blue.send(JSON.stringify(env.snapshot(state, 67)));
  env.presentFrame(client, JSON.parse((await saved).data));
  assert.ok(client.control && client.me.keeper);
  const aim = Math.atan2(next.x - state.ball.x, next.z - state.ball.z);
  await edge('pass', true, 1100, aim, {receiver:next.id});
  assert.equal(state.red.passLock.q.id,next.id);
  await edge('pass', false, 1500, aim, {lead:[keeper.id,next.id,3,6,1]});
  assert.ok(state.shot.lead.distance>6 && state.shot.target.spread>0);
  assert.equal(state.shot.receiver, next);
  const passed = on(red, 'message');
  blue.send(JSON.stringify(env.snapshot(state, 68)));
  env.presentFrame(client, JSON.parse((await passed).data));
  assert.ok(client.me.keeper && client.playerLock && !client.owner && client.ball.vy > 0);
  assert.equal(client.shot.target.spread,state.shot.target.spread);
  // Changing Red's mentality must leave Blue's tactics untouched.
  await edge('plan', true, 1650);
  await edge('plan', false, 1660);
  const changed = on(red, 'message');
  blue.send(JSON.stringify(env.snapshot(state, 69)));
  env.presentFrame(client, JSON.parse((await changed).data));
  assert.equal(state.plans[0], 'balanced');
  assert.equal(state.plans[1], 'attacking');
  assert.equal(client.plans[client.me.team], 'attacking');
  // The guest takes an actual throw and defends a shootout kick through
  // the same encrypted relay used in a match.
  let ruleSeq = 69;
  async function rulesFrame() {
    const incoming = on(red, 'message');
    blue.send(JSON.stringify(env.snapshot(state, ++ruleSeq)));
    env.presentFrame(client, JSON.parse((await incoming).data));
    assert.equal(state.phase, client.phase);
    assert.equal(state.setPiece?.kind, client.setPiece?.kind);
    assert.equal(state.red.me.id, client.me.id);
  }
  // Verify the actual guest key edges and receive their authoritative
  // results through the loopback relay. No public tunnel required.
  state.setup(1);
  const locked = state.red.me, mate = state.field[1][0];
  state.place(locked,0,-6,Math.PI);
  state.place(mate,0,0,Math.PI);
  state.setBall(0,0,0.131);
  state.take(mate);
  mate.hold=1;
  await edge('pass',true,1700);
  await edge('pass',false,1710);
  state.tick(.01);
  assert.equal(state.shot?.receiver?.id, locked.id);
  await edge('jump',true,1800);
  await edge('jump',false,1810);
  for(let i=0;i<12;i++)state.tick(.01);
  await rulesFrame();
  assert.ok(client.me.jumpY>0 && client.me.id===locked.id);
  state.award('free',1,0,0);
  state.restartPlay();
  await rulesFrame();
  assert.equal(client.setPiece.time,25);
  state.setup(1);
  state.award('throw', 1, 78, 7);
  await rulesFrame();
  assert.equal(client.restart.time,5);
  state.restartPlay();
  await rulesFrame();
  assert.ok(client.control && client.setPiece.kind === 'throw');
  await edge('pass', true, 2000, -Math.PI / 2);
  await edge('pass', false, 2400, -Math.PI / 2);
  await rulesFrame();
  assert.ok(client.ball.vx < 0 && client.ball.y > 1.9 && !client.setPiece);
  // The guest sends actions, never physical codes. The host must reject
  // an out-of-possession skill even if a turnover occurred in transit.
  state.setup(1);
  state.red.changeTo(state.owner);
  for (const down of [true,false]) await edge('curlR',down,2410);
  for (const down of [true,false]) await edge('dribble',down,2420);
  await rulesFrame();
  assert.equal(client.bend,1);
  assert.equal(client.me.move.type,'step');
  state.setup(0);
  for (const down of [true,false]) await edge('dribble',down,2430);
  assert.equal(state.red.me.move,null);
  for (const down of [true,false]) await edge('tackle',down,2440);
  await rulesFrame();
  assert.equal(client.me.move.type,'poke');
  state.setup(0);
  state.phase = 'et2';
  state.clock = 0;
  state.endPeriod();
  await rulesFrame();
  assert.ok(client.me.keeper && client.pens.team === 0);
  await edge('left', true, 2500);
  await edge('tackle', true, 2510);
  state.tick(0.01);
  await rulesFrame();
  assert.ok(client.me.dive > 0 && client.me.diveDir === -1);
  const closed = on(red, 'close');
  blue.close();
  await closed;
  const tx = await env.roomCipher(host.key, h, g, true),
    rx = await env.roomCipher(host.key, h, g, false);
  const enc = await tx.seal('first');
  assert.equal(await rx.read(enc), 'first');
  await assert.rejects(rx.read(enc));
  const tampered = await tx.seal('second');
  new Uint8Array(tampered)[7] ^= 1;
  const cleanRx = await env.roomCipher(host.key, h, g, false);
  assert.equal(await cleanRx.read(enc), 'first');
  await assert.rejects(cleanRx.read(tampered));
  console.log(
    'Relay passed: rejected invalid ticket, verified both sides, 99 players, encrypted guest controls and 78 ordered 11v11 frames with guest curls, dribbles, tackles, jumps, timers, locked calls, tactics, switching, led keeper passes, throw-in and shootout dive, disconnect, replay and modification checks.'
  );
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(timer);
    child.kill();
  });
