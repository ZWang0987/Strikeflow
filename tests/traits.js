// Give a baseline player one ability at a time. Test the relevant event,
// including the conditions under which a situational ability switches off.
const athlete9 = (name, main = 'ST') =>
  upgradeProfile({
    name: 'Tao',
    num: 21,
    boots: 1,
    hair: 2,
    skin: 2,
    main,
    ratings: buildRatings(),
    traits: [name],
  });
const withAbility = (name, slot = 0, main = 'ST', n = 5) => {
  input.held.clear();
  const squad = [];
  squad[slot] = athlete9(name, main);
  const g = new Match(false, input, v, () => {}, n, 1, 'free', squad);
  v.start(g);
  return g;
};
{
  const g = withAbility('direct');
  assert.equal(g.shooting.power, 1);
  g.shot = { kind: 'pass', team: 0 };
  g.owner = null;
  assert.ok(g.shooting.power > 1);
  g.take(g.me);
  g.time += 0.69;
  assert.ok(g.shooting.power > 1);
  g.time += 0.1;
  assert.equal(g.shooting.power, 1);
}
{
  const g = withAbility('predator');
  g.me.z = L - 20;
  assert.equal(g.shooting.early, STANDARD.early);
  g.me.z = L - 18;
  assert.ok(g.shooting.early < STANDARD.early && g.shooting.late > STANDARD.late);
}
{
  const g = withAbility('outside');
  g.press('curlL');
  const raised = g.shotSpec(0.71, true);
  g.me.profile.traits = [];
  assert.ok(Math.abs(raised.curl) > Math.abs(g.shotSpec(0.71, true).curl));
}
{
  const g = withAbility('rocket');
  assert.equal(g.shooting.power, 1);
  g.powerMode = true;
  const boost = g.shotSpec(0.7, true);
  g.me.profile.traits = [];
  assert.ok(boost.speed > g.shotSpec(0.7, true).speed);
}
function initialPace(name) {
  const g = withAbility(name);
  g.me.fast = true;
  g.steer(g.me, 0, 1, BASE_SPRINT, 0.01);
  return g.me.vz;
}
assert.ok(initialPace('sprinter') > initialPace(''));
const resistant = attributes(buildRatings(), ['pressproof']);
assert.ok(resistant.recovery < 1 && resistant.closeControl > 1);
assert.ok(attributes(buildRatings(), ['scan']).vision > 1);
{
  const g = withAbility('slide');
  g.wait = false;
  g.setup(1);
  g.skill(g.me, 'slide', { x: 0, z: 1 });
  g.me.move.t = g.me.move.dur - 0.002;
  step(g);
  assert.ok(g.me.stun > 0 && g.me.stun < 0.2);
}
// Capture target coordinates before applying acceleration to isolate decisions.
function destination(name, lost = false) {
  const g = withAbility(name, 1, 'LM');
  const p = g.field[0][1];
  p.lane = -0.75;
  p.x = -7;
  p.z = -3;
  if (lost) g.take(g.field[1][0]);
  g.ball.x = -5;
  g.ball.z = 1;
  g.owner.hold = 2;
  let goal;
  g.seek = (p, x, z, speed) => {
    goal = { x, z, speed };
  };
  g.bot(p, false, g.ball, 0.01);
  return goal;
}
assert.ok(destination('anchor').z < destination('').z);
assert.ok(destination('overlap').z > destination('').z);
assert.ok(destination('hunter', true).z > destination('', true).z);
{
  const g = withAbility('sweeper', 4, 'GK');
  g.take(g.field[1][0]);
  g.ball.z = -L + 8;
  const p = g.keep[0];
  let dest;
  g.seek = (p, x, z) => {
    dest = z;
  };
  g.keeper(p, 0.01);
  const rush = dest;
  p.profile.traits = [];
  g.keeper(p, 0.01);
  assert.ok(rush > dest + 3);
}
console.log('12 returning traits affected gameplay.');
// v12 situational effects. Compass is tested in precision.js.
{
  const g=withAbility('quickpass');
  g.me.receivedAt=g.time;
  const quick=g.passPlan(null).spec.speed;
  g.time+=1.01;
  assert.ok(quick>g.passPlan(null).spec.speed);
  const l=withAbility('outlet',0,'ST',11);
  const base=l.passPlan(null).spec.range;
  l.passHeld=0.5;
  assert.ok(l.passPlan(null).spec.range>base);
}
function challenge(name){
  const g=withAbility(name,0,'ST',1),o=g.me,p=g.field[1][0];
  o.inv=0;
  p.x=g.ball.x; p.z=g.ball.z+1;
  g.skill(o,'step',{x:0,z:1}); o.move.t=0.49;
  g.skill(p,'poke',{x:0,z:-1}); p.move.t=0.1;
  g.tackles();
  return p.stun;
}
assert.ok(challenge('dancer')>challenge(''));
function checkSkill(name){
  const g=withAbility(name),p=g.me;
  g.owner=null; p.inv=0; // Receive in open play, after kickoff protection expires.
  g.shot={kind:'pass',team:0};
  g.take(p);
  const inv=p.inv;
  input.held.add('up'); input.held.add('sprint'); g.press('up');
  step(g,15);
  g.skill(p,'poke',{x:0,z:1});
  return {inv,energy:p.energy,cool:p.cool};
}
const neutral=checkSkill('');
assert.ok(checkSkill('velvet').inv>neutral.inv);
assert.equal(Math.sign(checkSkill('marathon').energy-neutral.energy),
  Math.sign(TUNE.stamina.ballDrain-TUNE.stamina.marathonDrain));
const oldDrain=TUNE.stamina.marathonDrain;
TUNE.stamina.marathonDrain=TUNE.stamina.ballDrain*.8;
assert.ok(checkSkill('marathon').energy>neutral.energy);
TUNE.stamina.marathonDrain=oldDrain;
assert.ok(checkSkill('thief').cool<neutral.cool);
function blocks(name){
  const g=withAbility(name,4,'GK'),p=g.keep[0];
  g.owner=null;
  g.last=null;
  p.dive=0.35;
  Object.assign(g.ball,{x:p.x+1.34,z:p.z,y:1,vx:0,vy:0,vz:0,lock:0});
  g.updateBall(0.01);
  return g.owner===p;
}
assert.ok(blocks('diver') && !blocks(''));
console.log('Pass, tackle, stamina, feint, first touch and diving traits passed.');
