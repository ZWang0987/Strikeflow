// Run through tests/run.cjs. All times are real simulation steps (10 ms).
function goalKick(g, team) {
  g.wait = false;
  g.last = g.field[1 - team][0];
  g.ball.z = -face(team) * (L + 1);
  g.out(true);
  assert.equal(g.restart.team, team);
  assert.ok(Math.abs(L - Math.abs(g.restart.z) - goalBoxes().smallD) < 1e-6);
  step(g, 100 * TUNE.restarts.outPause + 25);
  assert.equal(g.owner, g.keep[team]);
}
function aimAt(g, q) {
  v.heading = Math.atan2(q.x - g.ball.x, q.z - g.ball.z);
  v.snap(g);
  assert.equal(g.passTarget()?.id, q.id);
}
for (const [n, width, height] of [[1,4.4,2.15], [3,6.2,2.47], [5,7,2.62], [11,8,2.62]]) {
  const g = create(n, 1, false);
  assert.equal(POST * 2, width);
  assert.equal(BAR, height);
  const { boxW, boxD, smallW, smallD } = goalBoxes();
  assert.ok(smallW < boxW && smallD < boxD && smallD > boxD / 3);
  for (const sign of [-1, 1]) {
    Object.assign(g.ball, { x: sign * POST, y: 1, z: sign * L, vz: sign * 12 });
    assert.ok(g.frameHit());
    Object.assign(g.ball, { x: 0, y: BAR, z: sign * L, vz: sign * 12 });
    assert.ok(g.frameHit());
    Object.assign(g.ball, { x: POST - 0.22, y: BAR - 0.22, z: sign * L, vz: sign * 12 });
    assert.ok(!g.frameHit());
    g.ball.z = sign * (L + BALL + 0.02);
    g.owner = null;
    g.updateBall(0.01);
    assert.equal(g.score[sign > 0 ? 0 : 1], 1);
    g.setup(0);
  }
  if (n !== 11) {
    assert.ok(g.keep[0] && g.keep[1]);
    g.press('keeper');
    assert.equal(g.me, g.field[0][0]);
    continue;
  }
  // A live shot enters the keeper's reach while the camera faces our own goal.
  g.wait = false;
  v.heading = Math.PI;
  v.snap(g);
  g.owner = null;
  g.last = g.field[1][0];
  g.press('shoot');
  Object.assign(g.ball, { x: 0, y: 1, z: -L + 2.2, vz: -13, vx: 0, vy: 0 });
  step(g, 200);
  assert.equal(g.me, g.keep[0]);
  assert.equal(g.owner, g.me);
  assert.equal(g.charge, -1);
  assert.equal(v.aim().yaw, 0);
  v.orbit(70, 0);
  step(g, 25);
  assert.ok(v.aim().yaw > 0.2);
  v.resetLook(g);
  input.held.add('up');
  input.held.add('right');
  input.held.add('sprint');
  step(g, 1100);
  assert.equal(g.owner, g.keep[0]);
  assert.ok(g.me.x > 5 && g.me.x < boxW);
  assert.ok(g.me.z > -L + 5 && g.me.z < -L + boxD);
  input.held.clear();
  g.press('tackle');
  assert.equal(g.me.move, null);
  g.press('shoot');
  step(g, 65);
  g.release('shoot');
  assert.equal(g.shot.kind, 'shot');
  step(g, 23);
  assert.ok(!g.me.keeper);
}
for (const n of [11]) {
  for (const air of [false, true]) {
    const g = create(n, 1, false);
    goalKick(g, 0);
    step(g, 150);
    assert.equal(g.me, g.keep[0]);
    assert.equal(g.owner, g.me);
    const teammates = g.field[0].filter(p => dist(g.ball, p) < 35).sort((a, b) => a.x - b.x);
    assert.ok(teammates.length >= 2);
    const left = teammates[0], right = teammates.at(-1);
    aimAt(g, left);
    aimAt(g, right);
    const q = air ? left : right;
    aimAt(g, q);
    g.press(air ? 'curlL' : 'curlR');
    g.press('pass', 1000);
    step(g, air ? 40 : 8);
    assert.equal(g.passTarget(), q);
    g.release('pass', air ? 1400 : 1080);
    assert.equal(g.shot.receiver, q);
    assert.equal(g.ball.vy > 0, air);
    assert.equal(Math.sign(g.ball.curl), air ? -1 : 1);
    step(g, 20);
    assert.equal(g.me, g.keep[0]);
    for (let i = 0; i < 350 && !g.owner; i++) step(g);
    assert.equal(g.me.id, q.id);
    assert.equal(g.owner?.id, q.id, n + 'v' + n + ' ' + (air ? 'loft' : 'ground'));
  }
}
{
  const g = create(11, 1, false);
  const field = g.me;
  g.press('lock');
  goalKick(g, 0);
  assert.equal(g.me, field);
  step(g, 75);
  assert.notEqual(g.owner, g.keep[0]);
  assert.equal(g.me, field);
  g.press('keeper');
  goalKick(g, 0);
  g.press('pass', 100);
  g.release('pass', 200);
  step(g, 35);
  assert.equal(g.me, g.keep[0]);
  g.press('keeper');
  assert.ok(!g.me.keeper);
}
{
  const g = create(11, 1, false);
  g.wait = false;
  g.setup(1);
  g.press('keeper');
  input.held.add('left');
  g.press('tackle');
  assert.ok(g.me.dive > 0);
  input.held.clear();
  step(g, 36);
  assert.ok(g.me.x < -1);
  g.press('tackle');
  assert.ok(g.me.dive < 0.2);
  assert.equal(g.me.move, null);
  g.press('keeper');
  assert.ok(!g.me.keeper);
}
{
  const g = create(11, 1, false);
  const q = g.keep[0];
  g.me.x = 0;
  g.me.z = -L + 12;
  Object.assign(g.ball, { x: 0, z: g.me.z - 0.5 });
  v.heading=Math.atan2(q.x-g.ball.x,q.z-g.ball.z); v.snap(g);
  assert.notEqual(g.passTarget(),q);
  assert.equal(g.passTarget(q),null);
  assert.notEqual(v.pickSwitch(g),q.id);
  g.press('swap', 0, q.id);
  assert.notEqual(g.me,q);
  g.press('keeper');
  assert.equal(g.me,q);
}
{
  const g = create(11, 1, false);
  goalKick(g, 1);
  step(g, 85);
  assert.notEqual(g.owner, g.keep[1]);
}
for (const team of [0, 1]) {
  const g = create(11, 1, false);
  const client = create(11, 1, false);
  g.multiplayer = client.multiplayer = true;
  const red = addOpponent(g), pad = team ? red : g;
  goalKick(g, team);
  step(g, 125);
  assert.equal(pad.me, g.keep[team]);
  receiveFrame(client, snapshot(g, 1));
  assert.equal(client.me.keeper, !!team);
  assert.equal(client.owner.id, pad.me.id);
  const q = g.field[team].at(-1);
  const yaw = Math.atan2(q.x - g.ball.x, q.z - g.ball.z);
  const edge = (key, down, now) => guestInput(g, { key, down, yaw, lift: 0.16 }, now);
  if (team) {
    edge('pass', true, 1000);
    edge('pass', false, 1410);
    assert.equal(g.shot.receiver, q);
    assert.ok(g.ball.vy > 0);
    step(g, 25);
    assert.equal(red.me, g.keep[1]);
    for (let i = 0; i < 260 && red.me.keeper; i++) step(g);
    assert.ok(g.shot?.kind === 'pass');
    receiveFrame(client, snapshot(g, 2));
    assert.equal(client.me.id, q.id);
    assert.equal(red.me, q);
    edge('keeper', true, 1700);
    edge('keeper', false, 1720);
    step(g, 1);
    assert.equal(red.me, g.keep[1]);
    assert.throws(() => receiveFrame(client, { ...snapshot(g, 3), me: g.keep[0].id }));
    assert.throws(() => guestInput(g, { key: 'swap', down: true, target: g.keep[0].id,
      from: red.me.id, yaw, lift: 0.2 }, 1800));
  } else {
    aimAt(g, q);
    g.me.hold = KEEPER_LIMIT - 0.03;
    step(g, 5);
    assert.equal(g.shot.receiver, q);
    assert.equal(g.owner, null);
  }
}
console.log('Goal geometry, saves, control, dives, passing choices, lock, AI and both online seats passed.');

// Every full-size formation should offer at least two distinct short options.
for (const shape of Object.keys(TACTICS)) {
  const g = new Match(false, input, v, () => {}, 11, 1, 'free', [], shape);
  v.start(g);
  goalKick(g, 0);
  const targets = new Set();
  for (const q of g.field[0].filter(p => p.role === 'defender')) {
    aimAt(g, q);
    targets.add(g.passTarget().id);
  }
  assert.ok(targets.size >= 2);
  g.press('mode');
  g.press('pass', 20);
  const yaw = v.aim().yaw;
  g.release('pass', 130);
  assert.equal(g.ball.curl, 0);
  assert.ok(Math.abs(wrap(Math.atan2(g.ball.vx, g.ball.vz) - yaw)) < 1e-5);
}
console.log('Short options in every 11v11 formation and straight keeper passes passed.');
