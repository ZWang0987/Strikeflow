// Roster integration tests use the same Match, attributes and move definitions as the browser.
const custom = (num, options = {}) =>
  upgradeProfile({
    name: 'Player' + num,
    num,
    boots: 1,
    skin: 2,
    hair: 0,
    ratings: buildRatings(),
    ...options,
  });
const start = (profiles, size = 11, shape = '4-3-3', training = false) => {
  input.held.clear();
  const g = new Match(training, input, v, () => {}, size, 1, 'free', profiles, shape);
  v.start(g);
  return g;
};
const legacy = custom(8, {
  ratings: {
    dribble: 80,
    tec: 120,
    strength: 200,
    finesse: 73,
    speed: 70,
    defense: 77,
    stamina: 70,
    passing: 75,
  },
});
assert.ok(validProfile(legacy));
assert.equal(legacy.ratings.carry, 70);
assert.equal(legacy.ratings.strength, 200);
assert.equal(legacy.ratings.receiving, 50);
assert.equal(legacy.moves.double, 'rainbow');
assert.ok(validProfile(custom(2, { ratings: buildRatings(RATINGS.map(() => 200)) })));
assert.ok(!validProfile(custom(2, { ratings: { ...buildRatings(), strength: 201 } })));
assert.equal(RATINGS.length, 17);
assert.equal(legacy.ratings.passAccuracy, 75);
assert.deepEqual(Object.keys(SHAPES), ['11']);
const r = buildRatings(RATINGS.map(() => 100));
r.strength = 200;
const players = [1, 2, 3].map((i) => custom(i, { ratings: r, main: 'ST', subs: ['LW'] }));
players[10] = custom(90, { main: 'GK', traits: ['keeper'] });
const game = start(players);
assert.equal(game.keep[0].name, 'Player90');
assert.ok(game.keep[0].stats.saves > 1);
for (const [i, m] of [1, 0.97, 0.9].entries()) {
  const p = game.players[i];
  assert.equal(p.fit, m);
  for (const k of RATINGS) assert.equal(p.ratings[k], r[k] * m);
  assert.equal(p.stats.carry, p.stats.sprint * CARRY_RATIO);
}
for (const p of game.players.filter((p) => !p.profile)) {
  assert.equal(overall(p.ratings), 50);
  assert.ok(RATINGS.every((k) => p.ratings[k] === 50));
  for (const t in TRAITS) assert.ok(!trait(p, t));
}
assert.equal(new Set(game.players.filter((p) => !p.team).map((p) => p.num)).size, 11);
const shots = [50, 100, 200].map(
  (strength) =>
    kickSpec(0.72, { yaw: 0, lift: 0.14 }, 0, false, true, true, attributes({ ...buildRatings(), strength }))
      .speed
);
assert.ok(
  shots[2] > shots[1] && shots[1] > shots[0] && (shots[2] - shots[1]) / 100 < (shots[1] - shots[0]) / 50
);
console.log(
  'Power shot speed, m/s at 50, 100, 200',
  shots.map((s) => s.toFixed(1))
);
const distances = [];
for (const [name, t] of Object.entries(TACTICS)) {
  const g = start([], 11, name);
  assert.equal(g.field[0].length, 10);
  assert.equal(g.field[0].map((p) => p.position).join(' '), t.slots);
  assert.equal(g.keep[0].position, 'GK');
  assert.equal(g.pitch.length, 240);
  assert.equal(g.pitch.width, 156);
  // Put one forward in the same lane and sample its support target.
  const f = g.field[0][1];
  f.x = 0;
  f.z = 8;
  f.lane = 0.34;
  g.me.hold = 1;
  let point;
  g.seek = (p, x, z) => {
    point = [x, z];
  };
  g.bot(f, false, g.ball, 0.01);
  distances.push(point.join(','));
}
assert.equal(new Set(distances).size, Object.keys(TACTICS).length);
for (const n of [1, 3, 5]) {
  assert.deepEqual(formation(n, '5-3-2'), formation(n));
  const g = start([], n, '5-3-2');
  assert.equal(g.players.length, n === 1 ? 4 : n * 2);
  assert.equal(g.pitch.length, n === 5 ? 120 : 80);
  assert.equal(g.pitch.width, n === 5 ? 78 : 52);
}
console.log('Formation movement, role deductions, roster migration and fallback ratings passed.');
const all = custom(9, { traits: Object.keys(TRAITS) });
let g = start([all]);
for (const k in TRAITS) assert.ok(trait(g.me, k));
for (const k of ['saves', 'reach', 'runs', 'range', 'receive', 'read', 'regen'])
  assert.ok(g.me.stats[k] > STANDARD[k]);
assert.ok(g.me.stats.accuracy < STANDARD.accuracy);
assert.ok(g.me.stats.scatter < STANDARD.scatter);
assert.ok(passRange(g.me.stats) > passRange(STANDARD));
// Put a tackle in the active window of a stepover.
function evadeTime(dribbler) {
  const g = start([custom(2, { traits: dribbler ? ['dribbler'] : [] })], 1);
  const o = g.me,
    p = g.field[1][0];
  o.inv = 0;
  p.x = g.ball.x;
  p.z = g.ball.z + 1;
  g.skill(o, 'step', { x: 0, z: 1 });
  o.move.t = 0.16;
  g.skill(p, 'poke', { x: 0, z: -1 });
  p.move.t = 0.1;
  g.tackles();
  return p.stun;
}
assert.ok(evadeTime(true) > evadeTime(false));
const seen = new Set();
for (const [slot, [label, choices]] of Object.entries(LOADOUT)) {
  for (const move of choices) {
    const p = custom(3, { moves: { [slot]: move } });
    const g = start([p], 1, undefined, true);
    if (slot !== 'stand') input.held.add('up');
    if (slot === 'sprint') input.held.add('sprint');
    g.press('dribble', 0);
    if (slot === 'hold') step(g, 38);
    if (slot === 'double') {
      g.release('dribble', 40);
      step(g, 15);
      g.press('dribble', 160);
    }
    assert.equal(g.me.move?.type, move, label);
    g.release('dribble', 400);
    step(g, ['hold','double'].includes(slot) ? 22 : 44);
    assert.ok(Number.isFinite(g.ball.x + g.ball.y + g.ball.z));
    if (['rainbow', 'scoop', 'hop'].includes(move)) assert.ok(g.ball.y > 0.4);
    seen.add(move);
  }
}
assert.equal(seen.size, Object.keys(MOVES).length);
console.log('Trait effects, all five controls and', seen.size, 'dribble moves passed.');

// Adaptability bypasses role deductions before attribute curves are evaluated.
// Start with uneven values so a rounded OVR can't hide a lost rating.
{
  const ratings = buildRatings(RATINGS.map((_,i) => (i * 37) % 201));
  const flex = custom(48, {main:'ST', subs:['CM'], traits:['adaptability','keeper'], ratings});
  const original = JSON.stringify(flex);
  const expected = attributes(flex.ratings,flex.traits);
  for (const pos of POSITIONS) {
    assert.equal(fit(flex,pos),1);
    assert.equal(fitLabel(fit(flex,pos),flex,pos),pos==='ST'?'Main':'Full');
    assert.deepEqual(adjusted(flex,pos),ratings);
    assert.deepEqual(attributes(adjusted(flex,pos),flex.traits),expected);
  }
  const normal = {...flex,traits:['keeper']};
  for (const [role,factor] of [['ST',1],['CM',SECONDARY_FIT],['GK',OTHER_FIT]]) {
    assert.equal(fit(normal,role),factor);
    const reduced=adjusted(normal,role);
    for(const k of RATINGS) assert.equal(reduced[k],ratings[k]*factor);
  }
  const pool = roomRoster(JSON.parse(JSON.stringify([flex])));
  assert.equal(matchingPlayers(pool,'adaptability','','fit','GK')[0].num,48);
  const home = readTeam({numbers:[null,48,null],shape:null},3,pool);
  const away = readTeam({numbers:[null,null,48],shape:null},3,pool);
  for (const online of [false,true]) {
    const g = new Match(false,input,v,()=>{},3,1,'free',home.squad,null,
      online ? away : null,3,'balanced',online ? null : away);
    for (const p of [g.field[0][1],g.keep[1]]) {
      assert.equal(p.fit,1);
      assert.deepEqual(p.ratings,ratings);
      assert.deepEqual(p.stats,expected);
      assert.equal(p.profile.main,'ST');
      assert.deepEqual(p.profile.subs,['CM']);
    }
  }
  const training = new Match(true,input,v,()=>{},5,1,'free',[],null,null,3,'balanced',
    {trainingKeeper:{enabled:true,profile:flex}});
  assert.deepEqual(training.keep[1].stats,expected);
  const specialist = custom(49, {main:'GK', ratings:buildRatings(RATINGS.map(()=>25))});
  const secondary = custom(50, {main:'CM',subs:['GK']});
  const slots=[{position:'GK'},{position:'ST'}];
  assert.deepEqual(bestFitNumbers(slots,[flex,specialist]),[49,48]);
  assert.deepEqual(bestFitNumbers(slots.slice(0,1),[flex,secondary]),[48]);
  assert.deepEqual(matchingPlayers([secondary,flex,specialist],'','','fit','GK').map(p=>p.num),[49,48,50]);
  assert.equal(original,JSON.stringify(flex));
  console.log('Adaptability passed for every role, removal, CPU, both online seats, keeper training and Best fit.');
}
