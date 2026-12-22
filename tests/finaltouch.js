// Exercise remapped actions by logical name, as delivered by both input paths.
for (const n of [1, 3, 5, 11]) {
  const g = create(n, 1, false);
  for (const [key, side] of [
    ['curlR', 1],
    ['curlL', -1],
    ['curlL', 0],
    ['curlR', 1],
    ['curlR', 0],
    ['curlL', -1],
  ]) {
    input.held.add(key);
    g.press(key);
    input.held.delete(key);
    g.release(key);
    assert.equal(g.bend, side);
    assert.equal(Math.sign(g.shotSpec(0.7, true).curl), side);
    assert.equal(Math.sign(g.passPlan().spec.curl), side);
    g.clearInput();
    g.press('mode');
    assert.equal(g.bend, 0);
    g.press('mode');
    assert.equal(g.bend, side);
  }
  assert.ok(g.wait);
  g.setup(1);
  assert.equal(g.bend, -1);
  if (n === 1) {
    assert.equal(v.pickSwitch(g), -1);
    continue;
  }
  const [me, q] = g.field[0];
  for (const a of g.field[0].slice(1)) {
    a.x = 0;
    a.z = me.z - 26;
  }
  assert.equal(v.pickSwitch(g), -1);
  q.z = me.z + 12;
  assert.equal(v.pickSwitch(g), q.id);
  if (n >= 5) {
    const r = g.field[0][2];
    r.x = 11;
    r.z = me.z + 2;
    g.ball.x = r.x;
    g.ball.z = r.z;
    assert.equal(v.pickSwitch(g), q.id);
    v.heading = Math.atan2(11, 2);
    v.snap(g);
    assert.equal(v.pickSwitch(g), r.id);
    v.resetLook(g);
  }
  g.switchId = v.pickSwitch(g);
  g.press('swap');
  assert.equal(g.me, q);
  g.press('lock');
  g.take(me);
  assert.equal(g.me, q);
  g.setup(0);
  assert.equal(g.me, q);
  assert.equal(g.owner, me);
  g.press('pass');
  assert.ok(q.calledUntil > 0);
  g.press('lock');
  assert.equal(g.me, me);
  g.press('lock');
  g.press('swap', 0, q.id);
  assert.equal(g.me, q);
  g.take(me);
  assert.equal(g.me, q);
  g.press('swap', 0, g.keep[0].id);
  assert.equal(g.me, q); // Switch cannot track keepers, including in 11v11.
  g.press('swap', 0, g.field[1][0].id);
  assert.equal(g.me, q); // Switch cannot track keepers, including in 11v11.
}
{
  const g = create(3, 1, false);
  g.setup(1);
  input.held.add('up');
  input.held.add('sprint');
  g.press('tackle');
  assert.equal(g.me.move.type, 'slide');
  assert.equal(g.me.slideRest, 3.4);
  g.bot = () => {};
  g.updateBall = () => {};
  g.tackles = () => {};
  step(g, 165);
  g.press('tackle');
  assert.equal(g.me.move, null);
  input.held.delete('sprint');
  g.press('tackle');
  assert.equal(g.me.move.type, 'poke');
  step(g, 180);
  input.held.add('sprint');
  g.press('tackle');
  assert.equal(g.me.move.type, 'slide');
  assert.ok(g.me.slideRest > 3.4 && g.me.slideRest <= 4.2);
}
{
  const g = create(5, 1, false),
    red = addOpponent(g),
    client = create(5, 1, false);
  const q = g.field[1][2],
    first = red.me;
  const edge = (key, down, extra = {}) =>
    guestInput(g, { key, down, yaw: Math.PI, lift: 0.21, ...extra }, 222);
  edge('lock', true);
  edge('lock', false);
  edge('curlR', true);
  edge('curlR', false);
  edge('swap', true, { from: first.id, target: q.id });
  edge('swap', false);
  g.setup(1);
  assert.equal(red.me, q);
  assert.equal(red.bend, 1);
  assert.equal(g.bend, 0);
  assert.ok(red.playerLock && !g.playerLock);
  q.slideRest = 1.2;
  const f = snapshot(g, 1);
  presentFrame(client, f);
  assert.ok(client.playerLock && client.me.id === q.id && client.bend === 1);
  assert.equal(client.me.slideRest, 1.2);
  assert.throws(() => receiveFrame(client, { ...f, seq: 2, curve: 10 }));
  assert.throws(() => edge('swap', true, { from: q.id, target: g.me.id }));
}
{
  const g = create(5, 1, false),
    [me, q] = g.field[0];
  g.wait = false;
  g.press('lock');
  g.take(q);
  me.stun = 0;
  me.x = 0;
  me.z = 6;
  q.x = 0;
  q.z = 0;
  for (const a of g.field[1]) a.z = -20;
  // Keep a covering defender out wide so this is a legal call for a pass.
  Object.assign(g.field[1].at(-1), { x: 19, z: 18 });
  g.press('pass');
  step(g, 45);
  assert.equal(g.shot?.receiver, me);
  // The AI declines a clearly intercepted request.
  g.take(q);
  q.wait = 0;
  const marker = g.field[1][0];
  Object.assign(marker, { x: 0, z: 3, vx: 0, vz: 0 });
  g.press('pass');
  assert.notEqual(g.outlet(q), me);
}
console.log(
  'Camera selection, lock, calls for passes, timed slide recovery and independent curve toggles passed.'
);
