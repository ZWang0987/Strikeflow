// Run through tests/run.cjs. Match, guest controller and renderer use the
// same classic scripts as the offline bundle. No simulated button sets height.
assert.equal(defaults.jump,'KeyF');
assert.equal(defaults.curlR,'KeyE');
assert.equal(defaults.tackle,'KeyR');
assert.equal(defaults.dribble,'Space');
assert.equal(defaults.swap,'Tab');
assert.equal(new Set(Object.values(defaults)).size,Object.keys(defaults).length);
function loose(n=5) {
  const g=create(n,1,false);
  g.wait=false;
  g.owner=null;
  g.place(g.me,0,0,0);
  g.setBall(0,0,BALL);
  return g;
}
function peak(read,receive,dt) {
  const g=loose(),p=g.me;
  p.ratings.interception=read;
  p.ratings.receiving=receive;
  g.press('jump');
  const start=p.jumpV;
  assert.ok(start>0);
  g.press('jump');g.press('tackle');
  assert.equal(p.jumpV,start);assert.ok(!p.move);
  let high=0;
  for(let i=0;i<Math.ceil(1.6/dt)&&(p.jumpY||p.jumpV);i++) {
    advanceJump(p,dt);
    high=Math.max(high,p.jumpY);
  }
  assert.equal(p.jumpY,0);
  assert.equal(p.jumpV,0);
  assert.equal(p.jumpRest,TUNE.aerial.recovery);
  assert.ok(!g.jump(p));
  advanceJump(p,TUNE.aerial.recovery);
  assert.ok(g.jump(p));
  return high;
}
for(const dt of [.005,.01,1/144]) {
  const heights=[0,50,100,150,200].map(n=>peak(n,0,dt));
  heights.forEach((h,i)=>{
    assert.ok(Math.abs(h-peak(0,i*50,dt))<1e-8);
    assert.ok(Math.abs(h-lerp(TUNE.aerial.minHeight,TUNE.aerial.maxHeight,i/4))<.001);
    if(i)assert.ok(h>heights[i-1]);
  });
}
function jumpBall(zone,traits=[],offset=0) {
  const g=loose(),p=g.me;
  p.profile={traits};
  g.press('jump');
  advanceJump(p,Math.sqrt(2*jumpHeight(p)/TUNE.aerial.gravity));
  const y=zone==='head'?TUNE.aerial.headHeight:zone==='foot'?TUNE.aerial.footHeight:zone;
  g.setBall(offset,.06,p.jumpY+y);
  g.ball.vz=-12;
  g.updateBall(.01);
  return g;
}
function headerDistance(traits) {
  const g=jumpBall('head',traits),p=g.me,b=g.ball;
  assert.ok(!g.owner && g.last===p && g.shot?.player===p && p.nod>0);
  assert.ok(b.vz>0 && b.vy>0 && b.lock>0 && b.y>2);
  assert.equal(p.kick,0);
  for(let n=0;n<200;n++)if(integrate(b,.01)>0)return b.z;
  assert.fail('header never landed');
}
const plain=headerDistance([]), boosted=headerDistance(['header']);
assert.ok(boosted>plain);
const foot=jumpBall('foot'),p=foot.me;
assert.ok(foot.owner===p && !foot.shot && foot.ball.y>p.jumpY);
step(foot,55);
assert.ok(!p.jumpY && foot.owner===p && foot.ball.y<.25);
const edge=TUNE.aerial.footRadius*1.09;
assert.ok(!jumpBall('foot',[],edge).owner);
assert.ok(jumpBall('foot',['trap'],edge).owner);
assert.ok(!jumpBall(.85,['trap']).owner);
assert.ok(!jumpBall('head',['trap'],TUNE.aerial.headRadius+.05).shot);
{
  const g=loose();
  g.press('jump');
  advanceJump(g.me,0.24);
  g.setBall(0,0,g.me.jumpY+TUNE.aerial.headHeight);
  g.flagged=new Set([g.me]);
  g.updateBall(.01);
  assert.equal(g.restart.kind,'indirect');
  assert.ok(!g.owner && !g.shot);
}
// Repeat the same reachable high ball on both ends of the pitch. The
// decision is shared by a team on this flight, never by both teams.
function contestedBall(side, kind, near, x=0, teammate=false) {
  const g=loose(), p=g.field[side][1], team=teammate?side:1-side;
  const dir=face(team), target=dir*(L-near);
  g.place(p,x,target,0);
  g.setBall(x,target-dir*3.2,2.67);
  g.ball.vz=dir*10;g.ball.vy=.25;
  g.last=g.field[team][2];
  g.shot={kind,player:g.last,team,age:.5,receiver:teammate?p:null};
  return {g,p};
}
{
  const random=Math.random;
  try {
    for (const side of [0,1]) {
      for (const kind of ['pass','shot','kick']) {
        Math.random=()=>0;
        const {g,p}=contestedBall(side,kind,25,0,true);
        g.aiJump(p);
        assert.equal(p.jumpV,0,'leave own shots and ordinary teammate passes alone');
        g.shot=null;
        g.aiJump(p);
        assert.equal(p.jumpV,0,'no jumping at loose balls');
      }
      const own=contestedBall(side,'pass',4,0,true);
      own.g.shot.wideCross=true;
      own.g.aiJump(own.p);
      assert.equal(own.p.jumpV,0,'leave goal-bound attacking deliveries alone');
      const wide=contestedBall(side,'shot',4,POST+1);
      wide.g.aiJump(wide.p);
      assert.equal(wide.p.jumpV,0,'wide shots need no clearance');
      const outside=contestedBall(side,'pass',21,0,true);
      outside.g.shot.wideCross=true;
      outside.g.aiJump(outside.p);
      assert.equal(outside.p.jumpV,0,'no long-range attacking headers');
      for(const [kind,near,x,teammate,rate] of [
        ['pass',25,0,false,TUNE.aerial.aiIntercept],
        ['pass',8,POST+1,false,TUNE.aerial.aiBoxClear],
        ['shot',4,0,false,TUNE.aerial.aiGoalBlock],
        ['pass',7,POST+1,true,TUNE.aerial.aiFinish]
      ]) {
        for(const success of [true,false]) {
          const {g,p}=contestedBall(side,kind,near,x,teammate);
          if(teammate)g.shot.wideCross=true;
          let rolls=0;
          Math.random=()=>{rolls++;return rate+(success?-.001:.001)};
          g.aiJump(p);
          assert.equal(p.jumpV>0,success,[side,kind,near,rate].join('/'));
          const peer=g.field[side][3];
          g.place(peer,p.x,p.z,0);
          for(let i=0;i<20;i++){g.aiJump(p);g.aiJump(peer);}
          assert.equal(rolls,1,'only one decision per side for a delivery');
          assert.equal(peer.jumpV,0);
        }
      }
      Math.random=()=>0;
      const {g,p}=contestedBall(side,'shot',4);
      g.aiJump(p);
      for(let j=0;j<40 && g.last!==p;j++){ advanceJump(p,.01);g.updateBall(.01); }
      assert.equal(g.last?.id,p.id,'defender can still head a goal-bound ball away');
      assert.ok(g.ball.vz*face(side)>0);
      const keeper=g.keep[side];
      g.place(keeper,p.x,p.z,0);
      g.shot={kind:'pass',team:1-side};
      g.aiJump(keeper);
      assert.equal(keeper.jumpV,0);
    }
  } finally { Math.random=random; }
}
console.log('Both sides passed defensive priorities, on-target clearances, restrained attacking runs and single-roll checks.');
for(const n of [1,3,5,11]) {
  for(const practice of [true,false]) {
    const g=create(n,1,practice);
    g.press('jump');step(g,18);
    assert.ok(g.me.jumpY>0 && g.control);
    assert.ok(Math.abs(g.ball.y-g.me.jumpY-TUNE.aerial.footHeight)<.001);
    const pose=playerPose(g.me,g,0);
    assert.ok(pose.legs.every(leg=>leg.ankle.every(Number.isFinite)));
    g.out(false);
    assert.equal(g.restart.time,5);
    step(g,499);
    assert.ok(g.restart);
    step(g);
    assert.ok(!g.restart && !g.me.jumpY);
  }
  for(const kind of ['free','indirect']) for(const side of [0,1]) {
    const g=loose(n),client=create(n,1,false);
    addOpponent(g);g.multiplayer=client.multiplayer=true;
    g.award(kind,side,0,0);g.restartPlay();
    const original=g.clock;
    assert.equal(g.setPiece.time,25);
    receiveFrame(client,snapshot(g,1));
    assert.equal(client.setPiece.time,25);
    for(let i=0;i<2499;i++)g.tick(.01);
    assert.ok(g.setPiece.time>0 && g.setPiece.time<.011);
    g.tick(.01);assert.ok(!g.setPiece && g.shot);
    assert.equal(g.clock,original);
  }
}
for(const kind of ['throw','corner','goalKick','extraTime']) {
  const g=loose(),client=create(5,1,false);
  addOpponent(g);g.multiplayer=client.multiplayer=true;
  if(kind==='extraTime')g.endPeriod();else g.award(kind,1,W,L);
  const clock=g.clock;
  assert.equal(g.restart.time,5);
  g.press('jump');g.red.press('shoot');g.red.press('pass');
  assert.ok(!g.me.jumpV && g.red.charge<0 && g.red.passHeld<0);
  step(g,250);
  receiveFrame(client,snapshot(g,1));
  assert.equal(client.restart.kind,kind);
  assert.ok(Math.abs(client.restart.time-2.5)<1e-6);
  step(g,250);assert.ok(!g.restart);assert.equal(g.clock,clock);
  receiveFrame(client,snapshot(g,2));assert.ok(!client.restart);
}
for(const side of [0,1]) for (const keeper of [false,true]) {
  const g=loose(5),client=create(5,1,false);
  addOpponent(g);g.multiplayer=client.multiplayer=true;
  const pad=side?g.red:g;
  const q=pad.me,carrier=keeper?g.keep[side]:g.field[side][1],dir=face(side);
  const z=keeper?dir*(2-L):-dir*6;
  g.place(carrier,0,z,0);g.place(q,0,z+dir*7,0);
  g.setBall(0,z,BALL);
  pad.press('lock');g.take(carrier);
  carrier.hold=.6;
  if(side)for(const down of [true,false])guestInput(g,{key:'pass',down,yaw:Math.PI,lift:.1},0);
  else {pad.press('pass');pad.release('pass')}
  assert.ok(q.calledUntil>g.time && pad.passHeld<0);
  g.tick(.01);
  assert.ok(g.shot?.receiver===q && g.shot.player===carrier && pad.me===q && pad.playerLock);
  assert.equal(q.calledUntil,-1);
  receiveFrame(client,snapshot(g,1));
  if(side)assert.ok(client.playerLock && client.me.id===q.id);
}
{
  const g=loose(),client=create(5,1,false);
  const red=addOpponent(g);g.multiplayer=client.multiplayer=true;
  g.place(red.me,0,0,Math.PI);
  const action=down=>guestInput(g,{key:'jump',down,yaw:Math.PI/2,lift:.16},0);
  action(true);action(false);
  advanceJump(red.me,.25);
  const f=snapshot(g,1);
  receiveFrame(client,f);
  assert.ok(Math.abs(client.me.jumpY-red.me.jumpY)<.001);
  advanceGuest(client,.008);
  assert.ok(client.me.jumpY>red.me.jumpY);
  g.setBall(0,0,red.me.jumpY+TUNE.aerial.headHeight);
  g.updateBall(.01);
  assert.ok(g.last===red.me && g.ball.vx>0 && Math.abs(g.ball.vz)<.001);
  receiveFrame(client,snapshot(g,2));
  assert.ok(client.me.nod>0 && client.shot);
  const fake=snapshot(g,3);
  fake.players[0][0][playerFields.indexOf('jumpY')]=99;
  assert.throws(()=>receiveFrame(client,fake));
}
console.log('Aerial heights, cooldowns, AI, headers, traps, locked calls and restart clocks passed. Header ranges',plain.toFixed(2),boosted.toFixed(2));
