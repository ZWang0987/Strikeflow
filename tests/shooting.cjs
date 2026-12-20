// Run from the game folder with node tests/shooting.cjs. Each test loads
// fresh copies in memory, leaving your settings and your build untouched.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');

function loadSettings(multiplier, extraMs, windowMs, percent, slope = 20) {
  const context = vm.createContext({ require, console });
  for (const file of ['../dist/tuning.js', '../dist/stats.js', '../dist/match.js', '../dist/render.js', 'flight.js']) {
    let src = fs.readFileSync(path.join(__dirname, file), 'utf8');
    if (file === '../dist/tuning.js') {
      src = src.replace(/const SHOT_SPEED_MULTIPLIER = [^;]+;/, 'const SHOT_SPEED_MULTIPLIER = ' + multiplier + ';')
        .replace(/const SHOT_WINDOW_BONUS_MS = [^;]+;/, 'const SHOT_WINDOW_BONUS_MS = ' + extraMs + ';')
        .replace(/const PERFECT_SHOT_WINDOW_MS = [^;]+;/, 'const PERFECT_SHOT_WINDOW_MS = ' + windowMs + ';')
        .replace(/const PERFECT_SHOT_BONUS_PERCENT = [^;]+;/, 'const PERFECT_SHOT_BONUS_PERCENT = ' + percent + ';')
        .replace(/const PERFECT_SHOT_TEC_MS_PER_50 = [^;]+;/, 'const PERFECT_SHOT_TEC_MS_PER_50 = ' + slope + ';');
    }
    vm.runInContext(src, context, { filename: file });
  }
  return context;
}

function measure(multiplier, extraMs) {
  // Isolate base speed from gold. Changing the outer timing shifts its center.
  const context = loadSettings(multiplier, extraMs, 0, 0);
  return vm.runInContext(`(() => {
    const speeds = [];
    for (const power of [false, true]) for (const spin of (power ? [0] : [-1, 0, 1]))
      for (const strength of [0, 50, 100, 200]) for (const held of [0.43, 0.70]) {
        const g = create(11);
        g.me.stats = attributes({ ...buildRatings(), strength });
        if (power) g.press('mode');
        if (spin) g.press(spin < 0 ? 'curlL' : 'curlR');
        g.press('shoot', 0);
        g.charge = held;
        const preview = g.shotSpec(held, true);
        const target = forecast(g.ball, g.me, preview).path.at(-1);
        g.release('shoot', held * 1000);
        const speed = Math.hypot(g.ball.vx, g.ball.vy, g.ball.vz);
        assert.ok(Math.abs(speed - preview.speed) < 1e-8);
        if (speed > 12) assert.ok(dist(target, g.shot.target) < 1e-8);
        speeds.push(speed);
      }
    const p = create(5);
    const test = p.shotSpec(0.84, true);
    const passes = [false, true].map(air => passImpulse(20, 0, 0.3, air).speed);
    const cpu = create(11);
    cpu.launch = (player, spec) => spec;
    const pen = cpu.autoPiece({kind:'penalty', taker:cpu.me, keeper:{x:0}});
    return {speeds, green:test.timed, early:p.shooting.early, late:p.shooting.late,
      passes:JSON.stringify(passes), cpuSpeed:pen.speed, cpuLimit:pen.limit};
  })()`, context);
}

const original = measure(1, 0);
assert.equal(original.green, false);
for (const [factor, bonus] of [[1,40], [1.1,0], [1.1,40], [1.2,40]]) {
  const result = measure(factor, bonus);
  assert.equal(result.early, original.early);
  assert.ok(Math.abs(result.late - original.late - bonus / 1000) < 1e-9);
  assert.equal(result.green, bonus === 40);
  assert.equal(result.passes, original.passes);
  result.speeds.forEach((value, i) => assert.ok(Math.abs(value - original.speeds[i] * factor) < 1e-8));
  for (const key of ['cpuSpeed', 'cpuLimit'])
    assert.ok(Math.abs(result[key] - original[key] * factor) < 1e-8);
}
console.log('Shooting settings passed at 1.00, 1.10 and 1.20 speed, with independent timing and unchanged pass speeds.');

// Compare the boosted shot with an otherwise identical green release.
// Only real-time pace changes. The impulse, physical power and ceiling stay equal.
for (const [width, percent] of [[60,15],[90,25],[0,15],[60,0],[600,15]]) {
  const context = loadSettings(1.1, 40, width, percent);
  vm.runInContext(`(() => {
    const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, a + ' vs ' + b);
    const factor = ${width && percent ? 1 + percent / 100 : 1};
    const enabled = factor > 1;
    const zone = perfectShotWindow(STANDARD);
    assert.equal(!!zone, enabled);
    if (enabled) {
      close(zone.end-zone.start, Math.min(${width} / 1000, 0.192));
      close((zone.start+zone.end)/2, 0.740);
      const g = create(11);
      for (const held of [zone.start,0.74,zone.end]) assert.ok(g.shotSpec(held,true).perfect);
      for (const held of [zone.start-0.001,zone.end+0.001]) {
        const shot = g.shotSpec(held,true);
        assert.ok(shot.timed && !shot.perfect);
      }
    }
    for (const tec of [0,50,200]) {
      const stats=attributes({...buildRatings(),tec});
      const band=perfectShotWindow(stats);
      if (band) assert.ok(band.start>stats.early && band.end<stats.late);
      assert.equal(isPerfectShot(0.740,stats),enabled);
    }
    function take(power, spin, held, strength) {
      const g = create(11);
      g.me.stats = attributes({...buildRatings(),strength});
      Object.assign(g.me,{vx:3,vz:1});
      if(power) g.press('mode');
      if(spin) g.press(spin>0?'curlR':'curlL');
      g.press('shoot',0);
      g.charge=held;
      const spec=g.shotSpec(held,true);
      assert.equal(spec.perfect,g.perfect);
      const landing=forecast(g.ball,g.me,spec).path.at(-1);
      g.release('shoot',held*1000);
      assert.equal(g.shot.perfect,spec.perfect);
      assert.equal(g.kickLabel,spec.perfect?'PERFECT':'SWEET SPOT');
      close(dist(landing,g.shot.target),0);
      return [Math.hypot(g.ball.vx,g.ball.vy,g.ball.vz),g.shot.power,spec.limit];
    }
    for (const strength of [0,50,100,200]) for (const [power,spin] of [[false,0],[false,-1],[false,1],[true,0]]) {
      const base = take(power,spin,0.63,strength);
      const center = take(power,spin,0.74,strength);
      center.forEach((x,i)=>close(x,base[i]*(i === 0 ? factor : 1)));
    }
    const passer=create(5);
    passer.press('pass',0);
    passer.release('pass',740);
    assert.equal(passer.shot.kind,'pass');
    assert.equal(passer.shot.perfect,false);
  })()`,context);
}
console.log('Gold zone boundaries, custom values, disabled mode, movement, shot power, preview and pass exclusion passed.');

// Test actual settings in fresh VM contexts without editing a user's files.
for (const slope of [0,10,20]) {
  vm.runInContext(`(() => {
    const g=create(11);
    for (const tec of [0,25,50,75,100,150,200]) {
      g.me.stats=attributes({...buildRatings(),tec});
      for (const focus of [false,true]) {
        g.me.profile={traits:focus?['predator']:[]};
        g.me.z=L-10;
        const zone=perfectShotWindow(g.shooting);
        const expected=60+(tec-50)/50*${slope};
        assert.ok(Math.abs((zone.end-zone.start)*1000-expected)<1e-8);
        assert.ok(Math.abs(zone.start+zone.end-1.48)<1e-9);
        g.charge=zone.end;
        assert.ok(g.perfect && g.shotSpec(g.charge,true).perfect);
        g.charge+=0.001;
        assert.ok(!g.perfect && g.sweet);
      }
    }
  })()`,loadSettings(1.10,40,60,15,slope));
}
console.log('TEC scaling and exact release boundaries passed, with and without Predator focus.');

// Sample equal course times at different render rates. Include low drives,
// lofts, both curve directions, sprint momentum, bounces, and final run-out.
vm.runInContext(`(() => {
  let cases=0, samples=0, worst=0;
  function close(a,b) {
    const error=Math.abs(a-b);
    worst=Math.max(worst,error);
    assert.ok(error<1e-7, [a,b,error].join(' / '));
  }
  const g=create(11), player=g.me;
  for (const strength of [0,50,100,200]) for(const lift of [0.004,0.14,0.31,0.52])
    for (const [power,curl] of [[false,0],[false,-1],[false,1],[true,0]])
      for (const moving of [false,true]) {
        const stats=attributes({...buildRatings(),strength,finesse:strength});
        Object.assign(player,{vx:moving?4:0,vz:moving?7:0,fast:moving});
        const shot=held=>kickSpec(held,{yaw:0.23,lift},curl,moving,true,power,stats,g.ball,player);
        const ordinary=shot(.67), gold=shot(.74);
        assert.ok(ordinary.timed && !ordinary.perfect && gold.perfect);
        for (const k of ['speed','limit','curl','lift','yaw']) assert.equal(ordinary[k],gold[k]);
        assert.deepEqual(forecast(g.ball,player,ordinary),forecast(g.ball,player,gold));
        const normalBall={...g.ball}, goldBall={...g.ball};
        impulse(normalBall,player,ordinary); impulse(goldBall,player,gold);
        // A 20 ms slice of real time on gold must equal 23 ms on green.
        // Deliberately partition the time differently to stress interpolation.
        for(let i=0;i<450;i++){
          integrate(normalBall,.01);integrate(normalBall,.01);integrate(normalBall,.003);
          integrate(goldBall,.008);integrate(goldBall,.007);integrate(goldBall,.005);
          for (const k of ['x','y','z','curl','spin','travel']) close(normalBall[k],goldBall[k]);
          for (const k of ['vx','vy','vz']) close(normalBall[k]*1.15,goldBall[k]);
          samples++;
          if (normalBall.y===BALL && Math.hypot(normalBall.vx,normalBall.vz)===0) break;
        }
        assert.equal(normalBall.y,BALL);
        close(Math.hypot(normalBall.vx,normalBall.vz),0);
        cases++;
      }
  console.log(cases,'green/gold path pairs passed through roll-out.',samples,'samples, max error',worst);
  // Forecasting must not mutate live state, and taking possession, set
  // pieces, deflections and a new pass must all clear the old shot clock.
  const launch=()=>{
    g.setup(0);g.press('shoot',0);g.charge=.74;g.release('shoot',740);
    assert.equal(g.ball.flight.rate,1.15);
    g.updateBall(.007);
  };
  launch();
  const before=JSON.stringify(g.ball);
  g.readFlight();
  assert.equal(JSON.stringify(g.ball),before);
  g.take(g.me);
  assert.ok(!g.ball.flight);
  launch();
  g.setBall(0,0,BALL);
  assert.ok(!g.ball.flight);
  launch();
  impulse(g.ball,player,passImpulse(15,0,0,false));
  assert.ok(!g.ball.flight);
  launch();
  Object.assign(g.ball,{x:POST,z:L,y:0.7});
  assert.ok(g.frameHit(POST,0.7,L-0.4));
  assert.ok(!g.ball.flight);
  console.log('AI forecast isolation, touch, restart, pass and post rebound passed.');
})()`,loadSettings(1.1,40,60,15));
