// v18 practice and ball-contact regressions. No DOM or remote connection.
const specialist = upgradeProfile({name:'Val',num:31,main:'GK',skin:3,hair:11,boots:3,
  ratings:{ ...buildRatings(),keeping:162 },traits:['keeper','diver'],gear:['wrap','streak','gloves'],
  style:'Long waves',accent:'Gold',build:'Tall'});
const attacker = upgradeProfile({...specialist,name:'Sky',num:19,main:'ST',traits:[]});
function practice(n, mode, enabled = true, profile = specialist) {
  input.held.clear();
  const g = new Match(true,input,v,()=>{},n,1,mode,[attacker],null,null,3,'balanced',
    {trainingKeeper:{enabled,profile},squad:[attacker]});
  v.start(g);
  return g;
}
for (const n of [1,3,5,11]) {
  for (const mode of ['free','attack','defend','keeper']) {
    const side = ['defend','keeper'].includes(mode) ? 0 : 1;
    const g = practice(n,mode);
    const k = g.keep[side];
    assert.ok(g.players.filter(p=>p.keeper).length===1 && k.keeper);
    assert.equal(k.num,31);
    assert.equal(k.fit,1);
    assert.equal(k.ratings.keeping,162);
    assert.equal(k.stats.saves,attributes(specialist.ratings,specialist.traits).saves);
    assert.equal(k.profile.accent,'Gold');
    assert.equal(k.profile.style,'Long waves');
    assert.equal(g.owner.name,'Sky');
    assert.ok(dist(g.ball,g.owner) < 0.8);
    g.press('up');
    if (mode === 'keeper') {
      assert.equal(g.me,k);
      g.press('keeper');
      assert.equal(g.me,k);
      step(g,110);
      assert.ok(g.owner?.shotLoad>0 && Math.abs(g.owner.aimSide)===1);
      const dir = g.owner.aimSide;
      input.held.add(dir===1?'right':'left');
      g.press('tackle');
      assert.ok(k.dive>0);
      input.held.clear();
      step(g,790);
      assert.ok(g.trainingShots>=2);
      assert.equal(g.me,k);
      assert.equal(g.clock,180);
    } else {
      g.launch(g.owner,{speed:21,yaw:side?0:Math.PI,lift:0.09,curl:0});
      assert.equal(g.trainingShots,1);
      g.take(k);
      assert.equal(g.trainingSaves,1);
      assert.ok(g.restart.practice);
      step(g,100);
      assert.equal(g.owner.name,'Sky');
      assert.equal(g.trainingSaves,1);
      assert.equal(g.keep[side],k);
      assert.equal(g.restart,null);
      assert.equal(practice(n,mode,false).keep.filter(Boolean).length,0);
    }
  }
}
const neutral = practice(1,'free',true,null);
assert.equal(neutral.keep[1].name,'Average Joe');
assert.deepEqual(neutral.keep[1].ratings,buildRatings());
assert.equal(practice(1,'keeper',false,attacker).me.fit,0.9);
const g = practice(5,'free',true,null);
g.wait=false;
g.owner=null;
const b = g.ball, k = g.keep[1];
// Fast direct hits, grazing hits, bar and clear misses at either end.
for(const d of [-1,1]) {
  for(const side of [-1,1]) {
    for(const offset of [0,0.11]) {
      Object.assign(b,{x:side*(POST-offset),z:d*(L+0.25),y:1,vx:0,vz:d*50,vy:0,curl:0.8});
      assert.ok(g.frameHit(b.x,b.y,d*(L-0.25)));
      assert.ok(Math.hypot(b.vx,b.vz)<50 && b.curl<0.8);
      if (!offset) assert.ok(d*b.vz<0);
      else assert.ok(side*b.vx<0);
    }
  }
  Object.assign(b,{x:0,z:d*(L+0.25),y:BAR,vx:0,vz:d*50,vy:0});
  assert.ok(g.frameHit(0,BAR,d*(L-0.25)));
  assert.ok(b.vz*d<0);
  Object.assign(b,{x:0,z:d*(L+0.25),y:BAR-0.45,vx:0,vz:d*50,vy:0});
  assert.equal(g.frameHit(0,b.y,d*(L-0.25)),false);
}
Object.assign(b,{x:0,z:L-14,y:0.73,vx:0,vz:27,vy:3.7,curl:0.8});
const before = JSON.stringify(b), read=g.readFlight();
assert.equal(JSON.stringify(b),before);
assert.equal(g.readFlight(),read);
assert.ok(read.samples.at(-1).x>0.5);
b.vz=-22;
assert.notEqual(g.readFlight(),read);
// A firm glancing impact spills away from the goal. A slow central shot sticks.
Object.assign(b,{x:k.x+0.41,z:k.z-0.65,y:1.25,vx:0,vz:39,vy:0,curl:0,lock:0});
g.updateBall(0.01);
assert.ok(!g.owner && g.last===k && b.vx>0 && b.vz<0 && b.vy>0);
assert.equal(g.trainingSaves,1);
Object.assign(b,{x:k.x,z:k.z-0.65,y:0.97,vx:0,vz:14,vy:0,curl:0,lock:0});
g.updateBall(0.01);
assert.ok(g.owner===k && g.restart?.practice);
function reception(receive) {
  const g=create(5,1,false), p=g.field[0][1];
  p.stats={...p.stats,receive};
  g.owner=null;
  g.shot={kind:'pass',team:0};
  g.ball.vx=25;
  g.take(p);
  return p;
}
const soft=reception(1.42), heavy=reception(0.86);
assert.ok(soft.touchX < heavy.touchX && soft.inv > heavy.inv);
for(const [i,style] of HAIRSTYLES.entries()){
  const fresh=upgradeProfile({...specialist,style,hair:i%MATERIALS.hair.length,
    build:BUILDS[i%4],gear:Object.keys(GEAR)});
  assert.deepEqual(roomRoster(JSON.parse(JSON.stringify([fresh])))[0],fresh);
}
console.log('Training keepers, repeated CPU shots, both goals, parries, receiving and all style round-trips passed.');
// Repeat identical power shots to both sides. A neutral keeper on Rookie
// should not cover every corner of the smallest goal.
for (const n of [1,3,5,11]) {
  const saves = [];
  for (const level of [0,1,2]) {
    const game = new Match(true,input,v,()=>{},n,level,'free',[],null,null,3,'balanced',
      {trainingKeeper:{enabled:true},squad:[]});
    v.start(game);
    for (const side of [-1,1]) for (const fraction of [0.3,0.55,0.8,0.9]) {
      game.setup(0);
      game.wait=false;
      for (const p of game.field[0]) if (p!==game.me) { p.x=W-1; p.z=2; }
      const yaw = Math.atan2(side*fraction*POST-game.ball.x,L-game.ball.z);
      game.launch(game.owner,{yaw,speed:38,lift:0.116,curl:0});
      for (let i=0;i<180 && !game.scoreTime && !game.restart;i++) game.tick(0.01);
    }
    assert.equal(game.trainingShots,8);
    saves.push(game.trainingSaves);
  }
  assert.ok(saves[0]<saves[1] && saves[1]<saves[2]);
  console.log('Pitch size',n,'controlled shots saved out of eight, Rookie / Pro / Elite',saves);
}
