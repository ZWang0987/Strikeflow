// Optional check for edited tuning.js. No npm packages or browser storage.
// The custom examples at the end run in memory, never in your saved game.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const dist = path.join(__dirname, '..', 'dist');
const read = name => fs.readFileSync(path.join(dist, name), 'utf8');
const context = vm.createContext({ require, console });
function run(source, filename) {
  return vm.runInContext(source, context, { filename });
}
run(read('tuning.js'), 'tuning.js');
const config = run('TUNE', 'settings');
const used = new Set();
for (const file of fs.readdirSync(dist).filter(name => name.endsWith('.js'))) {
  const source = read(file);
  new vm.Script(source, { filename: file });
  for (const [, group, name] of source.matchAll(/\bTUNE\.(\w+)\.(\w+)/g)) {
    assert.ok(Number.isFinite(config[group]?.[name]), file + ' needs a finite TUNE.' + group + '.' + name);
    used.add(group + '.' + name);
  }
}
for (const [group, entries] of Object.entries(config)) {
  for (const key of Object.keys(entries)) {
    assert.ok(used.has(group + '.' + key), 'Unused setting or typo in TUNE.' + group + '.' + key);
  }
}
run(`{
  const check = require('node:assert/strict');
  const { stamina, keeper, ball, ratings, camera, skills, rules, shooting, saves, passing } = TUNE;
  for (const rates of [stamina, keeper]) {
    check.ok(rates.exhausted >= 0 && rates.exhausted < rates.recovered && rates.recovered < 1,
      'Energy thresholds must satisfy 0 <= exhausted < recovered < 1');
  }
  check.ok(BALL > 0 && ball.gravity > 0 && ball.passDrag > 0 && ball.rollingDrag > 0,
    'The ball radius, gravity, passDrag and rollingDrag must be positive');
  check.ok(ratings.over100Percent >= 0 && ratings.placementDivisor > 0, 'Check rating divisors');
  check.ok(shooting.meterSeconds > 0 && SHOT_SPEED_MULTIPLIER > 0, 'Check shooting time and speed');
  check.ok(skills.holdTime > 0 && saves.diveTime > 0 && AIR_PASS > 0, 'Check input and dive times');
  check.ok(passing.minAirTime > 0 && passing.minAirTime <= passing.maxAirTime, 'Check air time limits');
  check.ok(rules.extraTimeDivisor > 0 && Number.isInteger(rules.shootoutKicks) && rules.shootoutKicks > 0,
    'Check extra time and shootout length');
  check.ok(MIN_ELEVATION < MAX_ELEVATION && camera.minZoom > 0, 'Check camera bounds');
  for (const [size,initial,max] of [[1,camera.duelStart,camera.duelMax],[3,camera.smallStart,camera.threeMax],
    [5,camera.smallStart,camera.fiveMax],[11,camera.elevenStart,camera.elevenMax]]) {
    check.ok(initial >= camera.minZoom && initial <= max && max > camera.wideStart && max > camera.minZoom,
      'Check camera distances for ' + size + 'v' + size);
    const f = FORMATS[size];
    check.ok(f.length > 0 && f.width > f.goal && f.goal > 0 && f.bar > BALL, 'Check FORMATS for ' + size);
  }
  for (const group of ['moveTime','cooldown']) {
    for (const [name,duration] of Object.entries(TUNE[group])) {
      check.ok(duration > 0, group + '.' + name + ' must be positive');
    }
  }
  for (const [name, values] of Object.entries(PRESETS)) {
    check.ok(values.length === RATINGS.length && values.every(n => Number.isInteger(n) && n >= 0 && n <= 200),
      'Check preset ' + name);
  }
  check.ok(LEVELS.length === 3 && LEVELS.every(l => ['pace','mark','react','precision','reach','keeper','save']
    .every(key => Number.isFinite(l[key]))), 'Check difficulty settings');
  check.ok(DURATIONS.includes(3) && DURATIONS.every(n => Number.isInteger(n) && n > 0), 'Check DURATIONS');
}`, 'check-settings');
for (const file of ['stats.js','match.js','render.js','../tests/flight.js']) run(read(file), file);
run(`{
  // Verify rating extremes without relying on a particular balance preset.
  for (const r of [0,50,100,200]) {
    const a = attributes(buildRatings(RATINGS.map(() => r)));
    assert.ok(Object.values(a).every(v => typeof v === 'boolean' || Number.isFinite(v)), 'Invalid stat at ' + r);
    assert.ok(a.early > 0 && a.early < a.late, 'Check green timing at TEC ' + r);
    assert.ok(a.saves > 0 && a.endurance > 0 && a.delivery > 0 && a.power > 0, 'Check rating scaling at ' + r);
  }
  const original = TUNE.ratings.over100Percent;
  const pace = speed => attributes({...buildRatings(),speed}).pace;
  const below = pace(95), cap = pace(100);
  for (const pct of [0,20,40,75,100,125]) {
    TUNE.ratings.over100Percent = pct;
    assert.equal(pace(95),below);
    assert.equal(pace(100),cap);
    assert.ok(Math.abs(pace(101)-cap - (cap-pace(99))*pct/100) < 1e-12);
    assert.ok(Math.abs(pace(200)-cap - (cap-pace(50))*2*pct/100) < 1e-12);
  }
  TUNE.ratings.over100Percent = original;
  // Check the path from an edited setting to the simulation.
  TUNE.stamina.ballDrain = 0.43;
  TUNE.stamina.dribbleCost = 0.12;
  TUNE.moveTime.roll = 0.67;
  TUNE.cooldown.roll = 0.93;
  TUNE.shooting.powerSpeed = 41;
  TUNE.camera.fiveMax = 32;
  TUNE.ball.gravity = 8;
  TUNE.ball.passDrag = 0.011;
  TUNE.ball.rollingDrag = 0.012;
  TUNE.ball.friction = 4;
  const g = create(5, 1, false);
  assert.equal(v.maxZoom, 32);
  assert.equal(shotSpeedLimit(STANDARD,true), 41 * STANDARD.power * SHOT_SPEED_MULTIPLIER);
  input.held.add('up');
  input.held.add('sprint');
  g.updatePlayers(0.01);
  assert.ok(Math.abs(g.me.energy - (1 - 0.0043 / g.me.stats.endurance)) < 1e-10);
  g.me.energy = 1;
  g.skill(g.me,'roll',{x:1,z:0});
  assert.equal(g.me.energy, 0.88);
  assert.equal(g.me.move.dur, 0.67);
  assert.equal(g.me.cool, 0.93 * g.me.stats.recovery);
  const ball = { x:0,z:0,y:3,vx:0,vz:0,vy:0,curl:0,spin:0 };
  integrateStep(ball, 0.01);
  assert.equal(ball.vy, -0.08);
  for (const air of [false, true]) {
    const spec = passImpulse(12, 0, 0, air, false, 1, 25);
    const b = { x:0,z:0,y:BALL,vx:0,vz:0,vy:0,curl:0,spin:0 };
    impulse(b, g.me, spec, true);
    for(let i=0;i<500;i++) {
      if (integrateStep(b,0.01) || (!air && b.z>=12)) break;
    }
    assert.ok(Math.abs(b.z-12)<0.2, 'Pass with edited physics did not reach the target');
  }
}`, 'exercise-settings');
console.log(used.size + ' numeric settings checked. Rating, movement, camera, shot and pass examples passed.');
