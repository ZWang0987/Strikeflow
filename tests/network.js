// Test the same packet round-trip as a live match. Never contact the network.
const info = {
  v: 18,
  type: 'offer',
  id: '1234'.repeat(8),
  until: Date.now() + 500000,
  sdp:
    'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 ' +
    'AA:'.repeat(31) +
    'AA\r\n',
};
const pack = (p) => 'SF18-' + btoa(JSON.stringify({ ...info, ...p }));
assert.equal(decodeInvite(pack({}), 'offer').id, info.id);
assert.throws(() => decodeInvite(pack({ until: 1 }), 'offer'));
assert.throws(() => decodeInvite(pack({ type: 'answer' }), 'answer', { ...info, id: 'affe'.repeat(8) }));
assert.throws(() => decodeInvite(pack({ sdp: info.sdp + 'm=audio 9\r\n' }), 'offer'));
assert.throws(() => decodeInvite(pack({ sdp: 'invalid' }), 'offer'));
assert.throws(() => decodeInvite('SF18-' + 'a'.repeat(17000), 'offer'));
const localBase = 'TAB18-' + info.until.toString(36) + '-' + info.id;
assert.equal(localInvite(localBase, 'offer').id, info.id);
assert.throws(() => localInvite(localBase + '-no', 'answer', info));
assert.throws(() => localInvite(localBase + '-' + info.id, 'answer', { ...info, id: 'bad' }));
assert.throws(() => localInvite(localBase + '-' + info.id, 'offer'));
assert.throws(() => localInvite('TAB18-00000000-' + info.id, 'offer'));
assert.throws(() => readTeam({ numbers: Array(11).fill(null), shape: '__proto__' }, 11, []));
const profiles9 = [1, 2, 3].map((num) => ({
  num,
  name: 'Elite' + num,
  hair: 1,
  boots: 1,
  skin: 0,
  traits: Object.keys(TRAITS),
  ratings: buildRatings(RATINGS.map(() => (num === 2 ? 0 : 200))),
}));
const pool = roomRoster(profiles9);
assert.equal(pool[0].traits.length, Object.keys(TRAITS).length);
assert.throws(() => roomRoster([pool[0], pool[0]]));
assert.throws(() => roomRoster([{ ...pool[0], name: '\u202eab' }]));
for (const numbers of [[1, 1, null], [2, 3, 4], [3], [{}, null, null]])
  assert.throws(() => readTeam({ numbers, shape: null }, 3, pool));
let seq = 0;
for (const n of [1, 3, 5, 11]) {
  const pick = (side) => ({
    shape: n === 11 ? (side ? '4-4-2' : '4-3-3') : null,
    numbers: Array.from({ length: n }, (_, i) => (i === 0 ? (side ? 3 : 1) : i === 1 ? 2 : null)),
  });
  const a = readTeam(pick(0), n, pool),
    b = readTeam(pick(1), n, pool);
  const make = () => new Match(false, input, v, () => {}, n, 1, 'free', a.squad, a.shape, b);
  const g = make(),
    client = make(),
    red = addOpponent(g);
  input.held.clear();
  v.start(g);
  const sync = () => {
    const packet = JSON.parse(JSON.stringify(snapshot(g, ++seq)));
    receiveFrame(client, packet);
    assert.equal(client.me.id, red.me.id);
    assert.equal(client.owner?.id, g.owner?.id);
    assert.deepEqual(client.score, g.score);
    assert.equal(client.me.team, 1);
    assert.equal(client.powerMode, red.powerMode);
    assert.ok(Math.abs(client.ball.z - g.ball.z) < 0.001);
    advanceGuest(client, 0.01);
  };
  assert.equal(red.me.name, 'Elite3');
  assert.equal(g.me.name, 'Elite1');
  const edge = (key, down, at = 0) => guestInput(g, { key, down, yaw: Math.PI, lift: 0.167 }, at);
  sync();
  assert.throws(() => edge('reset', true));
  assert.throws(() => guestInput(g, { key: null, yaw: Infinity, lift: 0.15 }, 23));
  assert.throws(() => receiveFrame(client, { ...snapshot(g, seq + 1), me: 0 }));
  const oldZ = red.me.z;
  edge('up', true);
  step(g, 10);
  edge('up', false);
  assert.ok(red.me.z < oldZ);
  edge('mode', true);
  edge('mode', false);
  assert.equal(g.powerMode, false);
  assert.equal(red.powerMode, true);
  g.setup(1);
  edge('shoot', true, 500);
  edge('shoot', false, 1200);
  assert.ok(g.shot?.drive && g.ball.vz < 0);
  sync();
  assert.ok(client.shot.target && client.shot.drive);
  assert.equal(client.kickLabel, red.kickLabel);
  for (let i = 0; i < 165; i++) {
    step(g, 4);
    sync();
  }
  g.setup(1);
  edge('pass', true, 1300);
  edge('pass', false, 1700);
  assert.ok(g.shot.kind === 'pass' && g.ball.vy > 0);
  sync();
  g.setup(1);
  edge('tackle', true, 1950);
  edge('tackle', false, 1960);
  assert.equal(red.me.move,null); // Defending input cannot start a dribble.
  edge('dribble', true, 2000);
  edge('dribble', false, 2020);
  sync();
  edge('dribble', true, 2110);
  edge('dribble', false, 2140);
  assert.equal(red.me.move.type, 'rainbow');
  sync();
  for (let i = 0; i < 100; i++) {
    step(g, 3);
    sync();
  }
  g.setup(0);
  edge('dribble', true, 4900);
  edge('dribble', false, 4910);
  assert.equal(red.me.move,null); // Late dribble cannot turn into a tackle.
  edge('tackle', true, 5000);
  sync();
  assert.equal(red.me.move.type, 'poke');
  if (n > 1) {
    g.take(g.field[1][1]);
    sync();
    assert.equal(red.me.name, 'Elite2');
  }
  // A ball left at rest for over ten seconds must not break the connection.
  g.setup(0);
  g.owner = null;
  g.shot = { team: 0, kind: 'kick', age: 13 };
  g.time += 13;
  sync();
  g.goal(1);
  sync();
  assert.equal(client.scored, 1);
  g.setup(0);
  g.freeze = 0;
  g.clock = 0.02;
  g.scoreTime = 0;
  g.shot = null;
  step(g, 5);
  sync();
  assert.ok(client.done);
}
console.log(seq, 'multiplayer frames, both lineups, inputs, scores, match end and invalid messages passed');

// Timed duels can exceed five goals. Practice stays unclocked.
for (const minutes of DURATIONS) {
  const g = new Match(false, input, v, () => {}, 1, 1, 'free', [], undefined, { squad: [] }, minutes);
  const client = new Match(false, input, v, () => {}, 1, 1, 'free', [], undefined, { squad: [] }, minutes);
  addOpponent(g);
  v.start(g);
  g.wait = false;
  assert.equal(g.clock, minutes * 60);
  g.red.me.step = 100001;
  g.red.keys.held.add('up');
  step(g, 4);
  assert.ok(g.red.me.step >= 0 && g.red.me.step < TAU);
  g.score[0] = 4;
  g.goal(0);
  step(g, 250);
  assert.ok(!g.done && g.score[0] === 5);
  const f = snapshot(g, 1);
  receiveFrame(client, f);
  assert.ok(Math.abs(client.clock - g.clock) < 0.001);
  assert.throws(() =>
    receiveFrame(client, { ...f, seq: 2, core: f.core.map((v, i) => (i === 1 ? minutes * 60 + 1 : v)) })
  );
  g.clock = 0.03;
  step(g, 8);
  assert.ok(g.done);
}
{
  const g = create(5, 1, false),
    c = create(5, 1, false);
  addOpponent(g);
  g.wait = false;
  presentFrame(c, snapshot(g, 1));
  const before = c.me.z;
  g.red.me.z += 0.4;
  presentFrame(c, snapshot(g, 2));
  assert.equal(c.me.z, before);
  advanceGuest(c, 0.016);
  assert.ok(c.me.z > before && c.me.z < g.red.me.z);
  advanceGuest(c, 0.2);
  assert.ok(Math.abs(c.me.z - g.red.me.z) < 0.01);
  g.red.me.z += 20;
  presentFrame(c, snapshot(g, 3));
  assert.ok(Math.abs(c.me.z - g.red.me.z) < 0.001);
}
console.log('Match time and smooth correction checks passed for all durations.');
