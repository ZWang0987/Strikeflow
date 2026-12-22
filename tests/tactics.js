// V15. Run in the same scope as the game, with the camera mock from flight.js.
function buildSide(n, shape, plan, away, cpu = false) {
  input.held.clear();
  const other = { shape, plan: away, squad: [] };
  const g = new Match(false, input, v, () => {}, n, 1, 'free', [], shape, cpu ? null : other, 3,
    plan, cpu ? other : null);
  if (!cpu) addOpponent(g);
  v.start(g);
  g.wait = false;
  return g;
}
function support(g, team, attacking) {
  const p = g.field[team].at(-1);
  g.side = attacking ? team : 1 - team;
  g.owner = g.field[g.side][0];
  g.owner.hold = 2;
  g.ball.x = g.ball.z = 0;
  p.supportGoal = null;
  let z;
  const seek = g.seek;
  g.seek = (_, tx, tz) => { z = face(team) * tz; };
  g.bot(p, false, g.ball, 0.01);
  g.seek = seek;
  assert.ok(Number.isFinite(z));
  return z;
}
assert.equal(Object.keys(TACTICS).length, 8);
for (const shape of Object.keys(TACTICS)) {
  const counts = shape.split('-').map(Number).reverse();
  const slots = squadSlots(11, shape);
  assert.deepEqual([...counts, 1], [...counts, 1].map((_, i) => slots.filter(s => s.row === i).length));
  assert.equal(slots.filter(s => s.role === 'defender').length, counts.at(-1));
  assert.equal(slots.filter(s => s.role === 'forward').length, counts[0]);
  const g = buildSide(11, shape, 'balanced', 'balanced');
  for (const team of [0, 1]) {
    for (const attacking of [false, true]) {
      const positions = ['defending','balanced','attacking'].map(plan => {
        g.plans[team] = plan;
        return support(g, team, attacking);
      });
      assert.ok(positions[0] < positions[1] && positions[1] < positions[2], [shape,team,attacking,positions].join('/'));
    }
  }
  g.setup(0);
  for (const plan of PLAN_KEYS) {
    g.plans[0] = plan;
    step(g, 60);
    assert.ok(g.players.every(p => Number.isFinite(p.x + p.z + p.vx + p.vz + p.yaw)));
  }
}
for (const n of [3,5,11]) {
  const cpu = buildSide(n, '4-1-4-1', 'defending', 'attacking', true);
  assert.equal(cpu.multiplayer, false);
  assert.deepEqual(cpu.plans, ['defending', 'attacking']);
  const g = buildSide(n, '4-2-3-1', 'attacking', 'balanced');
  const client = buildSide(n, '4-2-3-1', 'attacking', 'balanced');
  const send = down => guestInput(g, { key: 'plan', down, yaw: Math.PI, lift: 0.12 }, 120);
  send(true);
  send(true);
  send(false);
  g.press('plan');
  assert.deepEqual(g.plans, ['defending','attacking']);
  receiveFrame(client, snapshot(g,1));
  assert.equal(client.plans[client.me.team], 'attacking');
  assert.throws(() => receiveFrame(client, { ...snapshot(g,2), plan: 'evil' }));
  const pick = { shape: g.shapes[1], numbers: Array(n).fill(null), plan: 'defending' };
  assert.equal(readTeam(pick, n, []).plan, 'defending');
  for (const plan of ['constructor', '__proto__', 0, null, ['attacking']])
    assert.throws(() => readTeam({ ...pick, plan }, n, []));
}
// Verify that guest interpolation respects an aerial starter's combo window.
{
  const host = buildSide(5, null, 'balanced', 'balanced');
  const guest = buildSide(5, null, 'balanced', 'balanced');
  host.me.profile = profile([], { stand: 'rainbow' });
  host.press('dribble', 0);
  host.release('dribble', 25);
  receiveFrame(guest, snapshot(host, 1));
  const displayed = guest.players[host.me.id].move;
  assert.ok(displayed.windup);
  advanceGuest(guest, 0.02);
  step(host, 2);
  assert.ok(Math.abs(displayed.t - host.me.move.t) < 1e-8);
}
const solo = create(1, 1, false);
solo.press('plan');
assert.deepEqual(solo.plans,['balanced','balanced']);
console.log('All formation rows, mirrored tactical runs, CPU and independent online plans passed.');

function profile(traits, moves = {}) {
  return upgradeProfile({ name: 'Test', num: 1, skin: 0, hair: 1, boots: 0,
    main: 'ST', subs: ['CM'], ratings: buildRatings(RATINGS.map(() => 200)), traits, moves });
}
const star = profile([]);
assert.deepEqual(['ST','CM','RW'].map(pos => overall(adjusted(star,pos))), [200,194,180]);
assert.deepEqual(['ST','CM','RW'].map(pos => fitLabel(fit(star,pos))), ['Main','−3%','−10%']);
for (const [key,[label,choices]] of Object.entries(LOADOUT)) {
  assert.equal(new Set(choices).size, 18);
  for (const move of Object.keys(MOVES)) {
    const [p] = roomRoster([profile(['quickSlide','efficientDribbler'], { [key]: move })]);
    assert.equal(p.moves[key],move,label);
    assert.ok(p.traits.includes('quickSlide'));
  }
}
// A tap that would otherwise detach the ball cannot eat a later combo.
for (const tap of ['rainbow','scoop','hop']) {
  for (const combo of ['hold','double']) {
    const g = create(3);
    g.me.profile = profile(['efficientDribbler'], { stand: tap, hold: 'heel', double: 'dash' });
    g.press('dribble',0);
    assert.equal(g.me.energy,0.95);
    if (combo === 'double') g.release('dribble',40);
    step(g,32);
    assert.ok(g.control);
    if (combo === 'double') g.press('dribble', 325);
    else step(g,6);
    assert.equal(g.me.move.type, combo === 'double' ? 'dash' : 'heel');
    assert.ok(g.me.energy >= 0.95);
  }
}
for (const energy of [1,0.5,0.15,0]) {
  const g = create(5, 1, false);
  const normal = g.me, specialist = g.field[1][0];
  specialist.profile = profile(['quickSlide','slide']);
  for (const p of [normal,specialist]) {
    p.energy = energy;
    g.skill(p,'slide',{x:1,z:0});
    assert.equal(p.energy,Math.max(0,energy - 0.15));
    assert.equal(p.cool,1.18);
  }
  assert.equal(specialist.slideRest,normal.slideRest/2);
}
{
  const g = create(5,1,false);
  g.setup(1);
  g.me.profile = profile(['quickSlide']);
  input.held.add('up');
  input.held.add('sprint');
  g.bot = g.updateBall = g.tackles = () => {};
  g.press('tackle');
  assert.equal(g.me.slideRest,1.7);
  step(g,165);
  g.press('tackle');
  assert.equal(g.me.move,null);
  step(g,6);
  g.press('tackle');
  assert.equal(g.me.move.type,'slide');
}
for (const carrying of [true,false]) for (const marathon of [true,false]) {
  const g = create(5,1,false);
  if (!carrying) g.setup(1);
  g.me.profile = profile(marathon ? ['marathon'] : []);
  input.held.add('up');
  input.held.add('sprint');
  g.updatePlayers(0.01);
  assert.ok(Math.abs(g.me.energy - (1 - (carrying ? marathon ? TUNE.stamina.marathonDrain : TUNE.stamina.ballDrain : TUNE.stamina.normalDrain) * .01)) < 1e-8);
}
const m = create(11);
v.orbit(0, 999999);
assert.equal(v.elevation, MAX_ELEVATION);
v.orbit(0,-999999);
assert.equal(v.elevation, MIN_ELEVATION);
console.log('Camera limits, positional fit, skill combinations, stamina and slide timers passed.');
