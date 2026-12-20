// A valid player can be equipped on any pitch. No two teammates should
// end up with the same shirt number, even after a goal or player switch.
function profile(num, role = 'Balanced') {
  return { name: 'Test ' + num, num, skin: 1, boots: 2, hair: 3, ratings: buildRatings(PRESETS[role]) };
}
for (const role of Object.keys(PRESETS)) {
  const p = profile(9, role);
  assert.ok(validProfile(p));
}
const draft = buildRatings();
setRating(draft, 'speed', 500);
setRating(draft, 'strength', 100);
setRating(draft, 'dribble', 80);
assert.equal(draft.speed, 200);
assert.equal(draft.dribble, 80);
for (const score of [0, 200]) {
  for (const k of RATINGS) setRating(draft, k, score);
  assert.equal(overall(draft), score);
  assert.ok(validProfile({ ...profile(2), ratings: draft }));
}
assert.ok(!validProfile({ ...profile(2), ratings: { ...draft, tec: 201 } }));
assert.ok(!validProfile({ ...profile(2), num: 0 }));
for (const n of [1, 3, 5, 11]) {
  const team = [profile(11, 'Winger'), profile(1, 'Playmaker'), profile(7, 'Striker')];
  const g = new Match(false, input, v, () => {}, n, 1, 'free', team);
  v.start(g);
  assert.equal(g.me.num, 11);
  assert.equal(g.me.stats.carry, attributes(g.me.ratings).carry);
  assert.equal(new Set(g.players.filter((p) => p.team === 0).map((p) => p.num)).size, n === 1 ? 2 : n);
  assert.equal(g.players.filter((p) => p.profile).length, Math.min(n, 3));
  g.setup(1);
  assert.equal(g.me.profile.name, 'Test 11');
  if (n > 1) {
    g.changeTo(g.field[0][1]);
    assert.equal(g.me.stats.early, attributes(g.me.ratings).early);
  }
}
// Compare velocities after identical steering inputs, including acceleration.
// Using steer() isolates the ratio from collisions, AI decisions and hunger for the ball.
let comparisons = 0;
for (let score = 0; score <= 200; score++) {
  const p = profile(7);
  p.ratings = buildRatings();
  p.ratings.speed = p.ratings.carry = score;
  const g = new Match(true, input, v, () => {}, 11, 1, 'free', [p]);
  v.start(g);
  for (const base of [BASE_RUN, BASE_SPRINT])
    for (const direction of [
      [0, 1],
      [0.6, -0.8],
    ]) {
      const results = [];
      for (const carrying of [false, true]) {
        g.setup(0);
        if (!carrying) g.owner = null;
        for (let i = 0; i < 110; i++) g.steer(g.me, ...direction, base, 0.01);
        results.push(Math.hypot(g.me.vx, g.me.vz));
      }
      assert.ok(Math.abs(results[1] / results[0] - CARRY_RATIO) < 1e-10);
      comparisons++;
    }
}
console.log(comparisons, 'speed comparisons passed for all 201 ratings');
// Each non-speed stat has a measurable effect on an action.
function measure(role) {
  const p = profile(9);
  p.ratings = buildRatings();
  p.ratings[role] = 100;
  const g = new Match(true, input, v, () => {}, 11, 1, 'free', [p]);
  v.start(g);
  input.held.clear();
  g.press('curlL');
  const kick = g.shotSpec(0.72, true),
    pass = g.passPlan().spec;
  g.skill(g.me, 'cut', { x: 0, z: 1 });
  return {
    speed: kick.speed,
    spin: Math.abs(kick.curl),
    passSpin: Math.abs(pass.curl),
    cool: g.me.cool,
    green: g.me.stats.late - g.me.stats.early,
  };
}
const ref = measure('speed');
assert.ok(measure('strength').speed > ref.speed);
assert.ok(measure('dribble').cool < ref.cool);
assert.ok(measure('tec').green > ref.green);
assert.ok(measure('finesse').spin > ref.spin);
assert.ok(measure('finesse').passSpin > ref.passSpin);
console.log('Roster, unlimited points and rating effects passed');
// Vary only one speed at a time and measure real movement, not UI text.
function actualPace(speed,carry,owner) {
  const person = profile(10);
  Object.assign(person.ratings,{speed,carry});
  const g = new Match(true,input,v,()=>{},1,1,'free',[person]);
  if(!owner) g.owner=null;
  for(let i=0;i<160;i++)g.steer(g.me,0,1,BASE_SPRINT,0.01);
  return g.me.vz;
}
for(const carrying of [false,true]) {
  const ref=actualPace(50,50,carrying);
  assert.equal(actualPace(carrying?200:50,carrying?50:200,carrying),ref);
  assert.ok(actualPace(carrying?50:200,carrying?200:50,carrying)>ref);
}
console.log('Each speed changes only its intended movement mode.');
