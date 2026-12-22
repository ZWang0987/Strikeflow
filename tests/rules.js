// Isolated, mirrored scenarios. Run with node tests/run.cjs.
// The line uses the game body's leading/trailing edges, never just centers.
function fixture(n = 5) {
  const g = create(n, 1, false);
  g.wait = false;
  return g;
}
function lineFixture(team) {
  const g = fixture(), dir = face(team);
  const [p, q, legal] = g.field[team];
  g.owner = g.last = p;
  g.side = team;
  g.setBall(0, 4 * dir, BALL);
  g.place(p, 0, 3.5 * dir, 0);
  for (const a of g.field[1 - team]) g.place(a, 16 + a.id, 12 * dir, 0);
  g.place(q, 0, dir * 12.68, 0);
  g.place(legal, 6, dir * 10, 0);
  return {g, dir, p, q, legal};
}
for (const team of [0, 1]) {
  const {g, dir, p, q, legal} = lineFixture(team);
  assert.equal(g.offsideLine(team), 12.34);
  assert.ok(!g.beyond(q)); // single point of overlap
  q.z += dir * 0.001;
  assert.ok(g.beyond(q));
  q.run = 1;
  q.step = Math.PI / 2;
  assert.ok(!g.beyond(q));
  q.run = 0;
  g.ball.z = 13 * dir;
  assert.ok(!g.beyond(q)); // behind the ball
  g.ball.z = 4 * dir;
  const b = g.ball;
  const kick = { yaw: team ? Math.PI : 0, speed: 13, curl: 0, lift: 0 };
  g.launch(p, kick);
  assert.ok(!g.restart && g.flagged.has(q));
  q.z = 6 * dir;
  // A woodwork rebound must not allow an early runner to come back on.
  Object.assign(b, {x: POST, z: dir * L, y: 1});
  assert.ok(g.frameHit());
  g.take(q);
  assert.equal(g.restart.kind, 'indirect');
  assert.equal(g.restart.team, 1 - team);
  assert.equal(g.restart.z, 6 * dir);
  assert.equal(g.owner, null);
  assert.match(g.lastEvent, /Offside/);
  g.restartPlay();
  assert.equal(g.setPiece.kind, 'indirect');
  assert.equal(g.setPiece.taker.team, 1 - team);
  // Legal release stays legal after a sprint beyond the defense.
  g.setPiece = null;
  q.z = dir * 12.67;
  g.setBall(0, dir * 4, BALL);
  g.launch(p, kick);
  q.z = dir * 23;
  g.take(q);
  assert.equal(g.owner, q);
  // An uninvolved attacker cannot spoil another player's pass or goal.
  g.setBall(0, dir * 4, BALL);
  g.launch(p, kick);
  assert.ok(g.flagged.has(q));
  g.take(legal);
  assert.ok(!g.flagged && !g.restart && g.owner === legal);
  g.launch(p, kick);
  Object.assign(g.ball, {x: 0, z: dir * (L + 1), y: BALL});
  g.updateBall(0.01);
  assert.equal(g.score[team], 1);
  // A keeper who comes out changes the second-last opponent.
  g.keep[1 - team].z = -5 * dir;
  for (const a of g.field[1 - team]) a.z = -3 * dir;
  g.ball.z = -6 * dir;
  q.z = 0;
  assert.equal(g.offsideLine(team), 0);
  assert.ok(!g.beyond(q));
  q.z = 1 * dir;
  assert.ok(g.beyond(q));
  g.field[1 - team][0].z = 10 * dir;
  g.field[1 - team][1].z = 8 * dir;
  assert.equal(g.offsideLine(team), 8.34);
}
{
  const {g, p, q} = lineFixture(0);
  q.z = 17;
  g.launch(p, {yaw: 0, speed: 6, lift: 0, curl: 0});
  Object.assign(g.ball, {x: q.x, z: q.z, y: BALL});
  g.place(g.field[1][0], 0.78, q.z, 0);
  assert.ok(g.challenged());
  assert.equal(g.restart.kind, 'indirect');
}
{
  const {g, p, q} = lineFixture(0);
  q.z = 16;
  g.launch(p, {yaw: 0, speed: 24, lift: 0, curl: 0});
  Object.assign(g.ball, {x: q.x, z: q.z, y: BALL});
  g.changeTo(q);
  g.press('shoot');
  g.release('shoot');
  assert.equal(g.restart.kind, 'indirect');
  assert.ok(!g.shot);
}
for (const n of [1, 3, 5, 11]) {
  const g = fixture(n);
  for (const team of [0, 1]) {
    const dir = face(team);
    g.setup(team);
    g.last = g.field[1 - team][0];
    Object.assign(g.ball, {x: W + 0.3, z: dir * 8});
    g.checkBoundary();
    assert.equal(g.restart.kind, 'throw');
    assert.equal(g.restart.team, team);
    g.restartPlay();
    assert.equal(g.ball.y, 2.02);
    const t = g.owner;
    g.clock = 80;
    step(g, 11);
    assert.equal(g.clock, 80);
    if (team === 0) {
      g.press('pass', 180);
      g.release('pass', 530);
    } else step(g, 110);
    assert.ok(!g.setPiece && !g.flagged && g.shot);
    assert.ok(g.ball.vx < 0 && g.ball.y > 1.8);
    if (n > 1) {
      g.take(t);
      assert.equal(g.restart.kind, 'indirect');
      assert.equal(g.restart.team, 1 - team);
    }
    g.setup(team);
    g.last = g.field[1 - team][0];
    Object.assign(g.ball, {x: -POST - 3, z: dir * (L + 0.4)});
    g.checkBoundary();
    assert.equal(g.restart.kind, 'corner');
    assert.equal(g.restart.team, team);
    g.restartPlay();
    assert.ok(g.ball.x < 0 && Math.abs(g.ball.z - dir * L) < 1);
    if (n > 1) {
      const q = g.field[team].find(p => p !== g.owner);
      for (const p of g.field[1 - team]) p.z = dir * 5;
      q.z = dir * (L - 0.45);
      g.ball.z = dir * (L - 1.5);
      assert.ok(g.beyond(q));
      g.feed(g.owner, q);
      g.take(q);
      assert.ok(!g.restart && g.owner === q);
    }
    g.setup(team);
    g.last = g.field[team][0];
    Object.assign(g.ball, {x: POST + 2, z: dir * (L + 0.4)});
    g.checkBoundary();
    assert.equal(g.restart.kind, 'goalKick');
    g.restartPlay();
    assert.ok(g.exemptPlay());
    if (n > 1) {
      const q = g.field[1 - team][0];
      q.z = -dir * (L - 1);
      g.feed(g.owner, q);
      assert.ok(!g.flagged && !g.exemptPlay());
      g.take(q);
      assert.equal(g.owner, q);
    }
  }
}
for (const kind of ['throw', 'indirect', 'corner', 'free']) {
  const g = fixture();
  g.award(kind, 0, 8, L - 5);
  g.restartPlay();
  g.launch(g.owner, {yaw: 0, speed: 16, lift: 0, curl: 0});
  Object.assign(g.ball, {x: 0, z: L + 0.5, y: 1});
  g.checkBoundary();
  const indirect = kind === 'throw' || kind === 'indirect';
  assert.equal(g.score[0], Number(!indirect));
  if (indirect) assert.equal(g.restart.kind, 'goalKick');
}
for (const kind of ['free', 'penalty', 'clean']) {
  const g = fixture(), p = g.field[1][0], o = g.me;
  // Pin the foul outcome here to test restart placement. The probability
  // curve and waived trips have their own simulation in passing.js.
  p.stats=attributes({...buildRatings(),defense:0});
  const z = kind === 'penalty' ? L - 12 : 5;
  g.place(o, 0, z, 0);
  o.inv = 0;
  g.place(p, 0, z - 0.78, 0);
  g.setBall(0, z + (kind === 'clean' ? -0.36 : 0.56), BALL);
  g.skill(p, 'slide', {x:0,z:1});
  p.move.t = 0.18;
  g.tackles();
  if (kind === 'clean') {
    assert.ok(!g.restart && !g.owner && g.last === p);
    continue;
  }
  assert.equal(g.restart.kind, kind);
  assert.equal(g.restart.team, 0);
  g.restartPlay();
  assert.ok(g.control);
  if (kind === 'free') assert.ok(g.field[1].every(q => dist(q, g.ball) > 9.14));
  else assert.equal(g.ball.z, L - goalBoxes().boxD * 0.67);
  g.press('shoot');
  step(g, 70);
  g.release('shoot');
  assert.ok(g.shot && !g.setPiece);
  if (kind === 'penalty') {
    step(g, 90);
    assert.ok(!g.penaltyFlight && !g.pens);
  }
}
console.log('Whole-body offside, involvement, exemptions, fouls and restarts passed.');
// The same player in a timed position gets different release windows as
// existing ratings and traits change. No special roster dependency.
{
  const {g, p, q} = lineFixture(0);
  q.z = 11;
  q.vz = 2;
  const baseline = g.timeRun(q, p, 25);
  const ordinary = g.breakChance(p, q, g.offsideLine(0));
  q.profile = {traits:['space', 'poacher']};
  q.stats = attributes({...buildRatings(), positioning:140, offBall:125}, q.profile.traits);
  assert.ok(g.timeRun(q, p, 25) > baseline);
  p.stats = attributes({...buildRatings(), passing:160, vision:155}, ['perfect','scan']);
  assert.ok(g.breakChance(p, q, g.offsideLine(0)) > ordinary);
  g.press('pass');
  assert.ok(g.timeRun(q, p, 25) > 12.68);
  g.passHeld = 0.63;
  assert.ok(g.timeRun(q, p, 25) < 12.68);
  q.z = 16;
  q.calledUntil = 1;
  assert.notEqual(g.outlet(p), q);
  const defender = g.field[1].at(-1);
  const normal = g.defenseSense(defender);
  defender.stats = attributes({...buildRatings(), positioning:175, interception:175}, ['wall']);
  assert.ok(g.defenseSense(defender) > normal);
  q.z = 11;
  g.feed(p, q);
  assert.ok(g.shot.receiver === q && !g.flagged?.has(q));
}
{
  const g = fixture();
  g.clock = 0;
  step(g);
  assert.equal(g.phase, 'et1');
  assert.equal(g.clock, g.duration / 6);
  assert.equal(g.restart.kind, 'extraTime');
  step(g, 100 * TUNE.restarts.extraPause);
  assert.equal(g.clock, g.duration / 6);
  assert.equal(g.restart, null);
  g.score[0]++;
  g.clock = 0;
  step(g);
  assert.equal(g.phase, 'et2');
  assert.equal(g.clock, g.duration / 6);
  assert.equal(g.restart.kind, 'extraTime');
  step(g, 100 * TUNE.restarts.extraPause);
  assert.equal(g.clock, g.duration / 6);
  assert.equal(g.restart, null);
  assert.ok(!g.done && g.owner.team === 0);
  g.clock = 0;
  step(g);
  assert.ok(g.done && g.winner === 0 && !g.pens);
}
{
  const g = fixture(1);
  g.pens = {goals:[3,0], taken:[3,3]};
  assert.ok(g.clinched());
  g.pens = {goals:[3,1], taken:[3,3]};
  assert.ok(!g.clinched());
  g.pens = {goals:[5,4], taken:[5,4]};
  assert.ok(!g.clinched());
  g.pens = {goals:[5,5], taken:[5,5]};
  assert.ok(!g.clinched());
  g.pens = {goals:[6,5], taken:[6,5]};
  assert.ok(!g.clinched());
  g.pens = {goals:[6,5], taken:[6,6]};
  assert.ok(g.clinched());
}
// Drive both sides through five even rounds and one decisive pair. Use
// the real impulse, flight, goal-line, keeper and network paths.
for (const n of [1, 3, 5, 11]) {
  const g = fixture(n), client = fixture(n);
  addOpponent(g);
  g.multiplayer = client.multiplayer = true;
  let seq = 0;
  const sync = () => {
    const frame = JSON.parse(JSON.stringify(snapshot(g, ++seq)));
    receiveFrame(client, frame);
    assert.equal(client.phase, g.phase);
    assert.equal(client.setPiece?.kind, g.setPiece?.kind);
    assert.equal(client.penaltyFlight?.kind, g.penaltyFlight?.kind);
    assert.deepEqual(client.pens?.goals, g.pens?.goals);
    assert.equal(client.me.id, g.red.me.id);
    assert.equal(client.winner, g.winner);
  };
  const edge = (key, down, time, yaw = Math.PI, lift = 0.1) =>
    guestInput(g, {key, down, yaw, lift}, time);
  g.award('throw', 1, W, 5);
  g.restartPlay();
  sync();
  assert.ok(client.control);
  edge('pass', true, 0, -Math.PI / 2);
  edge('pass', false, 400, -Math.PI / 2);
  sync();
  assert.ok(!g.setPiece && g.shot && g.ball.vx < 0);
  g.setup(0);
  for (const phase of ['et1','et2','shootout']) {
    g.clock = 0;
    step(g);
    sync();
    assert.equal(g.phase, phase);
    if (phase !== 'shootout') {
      assert.equal(client.restart.kind, 'extraTime');
      step(g, 100 * TUNE.restarts.extraPause);
      sync();
      assert.ok(!client.restart);
    }
  }
  const bad = snapshot(g, seq + 1);
  assert.throws(() => receiveFrame(client, {...bad, phase:'overtime'}));
  assert.throws(() => receiveFrame(client, {...bad, piece:['throw',0,-1]}));
  assert.throws(() => receiveFrame(client, {...bad, pens:[8,1,0,0,0,'Goal']}));
  for (let i = 0; i < 12; i++) {
    const team = i % 2;
    sync();
    assert.equal(g.setPiece.team, team);
    if (n === 11 || !team) assert.equal(g.me, team ? g.setPiece.keeper : g.setPiece.taker);
    if (n !== 11) {
      assert.ok(!g.me.keeper && !client.me.keeper);
      // This scripted sudden-death case needs a stationary keeper, just as
      // the two manual seats in the 11v11 fixture. Test AI reactions separately.
      g.ai = {...g.ai, save: 3};
    }
    assert.equal(client.control, !!team);
    if (team) {
      edge('shoot', true, 1000, Math.PI);
      step(g, 70);
      edge('shoot', false, 1700, Math.PI);
    } else {
      v.heading = i === 10 ? Math.atan2(POST * 0.75, L - g.ball.z) : 0;
      v.snap(g);
      g.press('shoot');
      step(g, 70);
      g.release('shoot');
    }
    sync();
    assert.ok(g.penaltyFlight && !g.setPiece);
    step(g, 80);
    assert.equal(g.pens.result, i === 10 ? 'Goal' : 'Saved');
    sync();
    assert.equal(g.clinched(), i === 11);
    for (let j = 0; j < 145 && !g.setPiece && !g.done; j++) step(g);
  }
  sync();
  assert.ok(g.done && client.done);
  assert.deepEqual(g.score, [0,0]);
  assert.deepEqual(g.pens.goals, [1,0]);
  assert.equal(g.winner, 0);
}
{
  const g = fixture(11);
  g.phase = 'et2';
  g.endPeriod();
  g.pens.team = 1;
  g.nextPenalty();
  input.held.add('left');
  g.press('tackle');
  step(g, 10);
  assert.ok(g.me.x < 0 && g.me.dive > 0);
}
// Both shooter and keeper can idle. A timed duel must still resolve.
for (const n of [1, 5, 11]) {
  const g = fixture(n);
  g.phase = 'et2';
  g.endPeriod();
  for (let i = 0; i < 26000 && !g.done; i++) g.tick(0.01);
  assert.ok(g.done && g.clinched());
  assert.notEqual(g.pens.goals[0], g.pens.goals[1]);
}
console.log('Run timing, two extra halves, live saves, shootout, early wins, sudden death and guest sync passed.');
for (const n of [3, 5, 11]) {
  for (const side of [-1,1]) {
    const g = fixture(n);
    g.award('corner', 0, side * (W - 0.55), L - 0.55);
    g.restartPlay();
    v.camera(g, 0.01);
    g.press('pass', 0);
    step(g, 38);
    const {q, spec} = g.passPlan();
    assert.ok(q && Math.abs(q.x) < 10 && q.z > L - 16);
    const f = forecast(g.ball, g.me, spec);
    assert.equal(f.event, 'bounce');
    assert.ok(dist(q, f.path.at(-1)) < 1.2, 'Corner misses target on size ' + n);
    g.release('pass', 380);
    assert.ok(g.shot.cross && !g.flagged);
    step(g, 380);
    assert.ok(g.players.every(p => Number.isFinite(p.x + p.z)));
  }
}
console.log('Both corner arcs reach box runners on all team pitches.');

// Verify that changing attributes alters the actual steering and delivery.
{
  const g = fixture();
  const [p,q] = g.field[0];
  const a=g.field[1].at(-1);
  g.owner=p;
  g.side=0;
  Object.assign(p,{x:2,z:10});
  Object.assign(g.ball,{x:2,z:10.4});
  for (const opp of g.field[1]) Object.assign(opp,{x:-9,z:22});
  for (const teammate of g.field[0].slice(2))Object.assign(teammate,{x:-33,z:-14});
  Object.assign(q,{x:3,z:21,vz:6});
  const mark=()=>{
   a.supportGoal=null;
   g.bot(a,false,g.ball,.01);
   return [a.supportGoal.x,a.supportGoal.z];
  };
  const low = mark();
  a.stats=attributes({...buildRatings(),interception:150,positioning:135},['wall']);
  const high = mark();
  console.log('Defender recovery target (base / high anticipation)',low,high);
  assert.ok(high[1]>low[1]);
  const lead=()=>{g.owner=p;g.setBall(2,10.4,BALL);g.feed(p,q);return g.ball.vz;};
  const v1=lead();
  p.stats=attributes({...buildRatings(),vision:160,passing:175},['perfect','scan']);
  const v2=lead();
  console.log('Lead pass velocity (base / high passing)',v1,v2);
  assert.ok(v2>v1);
}
