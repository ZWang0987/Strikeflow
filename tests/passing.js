// v20 through balls, collision outcomes and flight. Runs alongside the
// existing timing, roster migration, keeper and camera checks in run.cjs.
{
  function fixture(skill=50,poacher=false,mode=false) {
    const g=create(5,1,true), p=g.me, [,q,r]=g.field[0];
    Object.assign(p,{x:0,z:-0.6});
    Object.assign(q,{x:0,z:16});
    Object.assign(r,{x:10,z:24});
    Object.assign(g.field[0][3],{x:-21,z:-12});
    g.setBall(0,0,BALL);
    p.stats=attributes({...buildRatings(),passing:skill,passAccuracy:skill,vision:skill});
    if (poacher) q.profile={traits:['poacher']};
    g.powerMode=mode;
    v.heading=0; v.snap(g);
    g.press('pass',0);
    assert.equal(g.passLock.q,q);
    return {g,p,q,r};
  }
  const spread=[];
  for (const skill of [0,50,100,150,200]) {
    const {g,p,q}=fixture(skill);
    const start=g.passPlan();
    g.adjustLead(60,-80);
    const small=g.passPlan();
    g.adjustLead(36,-48);
    const far=g.passPlan();
    assert.equal(g.passTarget(),q);
    assert.equal(g.view.aim().yaw,0);
    if (skill<200) assert.ok(start.spread<small.spread && small.spread<far.spread);
    spread.push(far.spread);
    for (let i=0;i<32;i++) {
      const plan=g.passPlan(q,true);
      assert.ok(dist(plan.aim,plan.landing)<=plan.spread+1e-6);
      if (skill===200) assert.equal(dist(plan.aim,plan.landing),0);
    }
    g.adjustLead(10000,10000);
    assert.ok(length2(g.passLock.x,g.passLock.z)<=p.stats.leadLimit+1e-8);
    g.clearInput();
    assert.equal(g.passLock,null);
    assert.equal(g.adjustLead(10,10),false);
  }
  assert.ok(spread.every((n,i)=>i===0||n<spread[i-1]));
  assert.equal(spread.at(-1),0);
  const a=attributes({...buildRatings(),passAccuracy:200,vision:200});
  assert.equal(a.accuracy,0);
  assert.ok(attributes({...buildRatings(),passing:100}).accuracy<STANDARD.accuracy);
  assert.ok(attributes({...buildRatings(),vision:100}).accuracy<STANDARD.accuracy);
  assert.ok(attributes({...buildRatings(),passAccuracy:100}).accuracy<STANDARD.accuracy);
  console.log('Pass radius, identical drag, ratings 0/50/100/150/200', spread.map(n=>n.toFixed(2)));

  // Both sides of a shared gap get off the mark. The run boost ends
  // immediately on possession and is absent on a routine ball to feet.
  function run(boost) {
    const {g,p,q,r}=fixture(200,boost);
    g.setLead(5,4,1);
    const target=g.passPlan().aim;
    assert.equal(target.x,5); assert.equal(target.z,20);
    g.release('pass',50);
    assert.ok(g.ball.vy>0 && !g.passLock);
    assert.equal(g.shot.receiver,q);
    assert.equal(g.shot.partner,r);
    const d1=dist(q,target),d2=dist(r,target);
    step(g,25);
    assert.ok(dist(q,target)<d1 && dist(r,target)<d2);
    const speed=length2(q.vx,q.vz);
    for(let i=0;!g.owner&&i<300;i++)step(g);
    assert.ok(g.owner===q || g.owner===r);
    return speed;
  }
  const ordinary=run(false);
  assert.ok(Math.abs(run(true)/ordinary-TUNE.traits.poacher)<1e-6);
  for(const mode of [false,true]) for(const height of [0,1]) for(const curl of [-1,0,1]){
    const {g,q}=fixture(200,false,mode);
    g.curveSide=curl;
    g.setLead(-6,10,height);
    g.passHeld=1;
    const plan=g.passPlan();
    const end=forecast(g.ball,g.me,plan.spec).path.at(-1);
    assert.ok(dist(end,plan.aim)<.01);
    g.release('pass',height?50:950);
    assert.equal(g.ball.vy>0,!!height);
    assert.equal(Math.sign(g.ball.curl),mode ? 0 : curl);
    assert.equal(g.shot.receiver,q);
    assert.equal(g.shot.target.spread,0);
    assert.equal(g.shot.partner,undefined);
  }
  for (const d of [4,8,22,35,43,51,57,64]) for (const spin of [0,1,-2.1])
    for (const air of [true,false]) for (const line of [true,false]) for(const rate of [.884,1.21,1.36]) {
      const game=create(11);
      const pass=passImpulse(d,0,spin,air,line,rate,64);
      const end=forecast({x:0,z:0,y:BALL,spin:0},game.me,pass).path.at(-1);
      assert.ok(dist(end,{x:0,z:d})<.01,JSON.stringify({d,spin,air,line,rate,end}));
    }
  console.log('Lock, split runs, Poacher, height overrides, and 288 pass endpoints passed.');

  const ratings=buildRatings();
  for (const defense of [0,50,100,150,200]) {
    const stats=attributes({...ratings,defense});
    assert.equal(stats.foulChance,(1-defense/200)**2);
    assert.equal(attributes({...ratings,defense},['golden']).foulChance,0);
  }
  const random=Math.random;
  try {
    for (const golden of [true,false]) for(const slide of [true,false]) {
      const g=create(5,1,false), p=g.field[1][0], o=g.me;
      g.place(o,0,3,0);
      g.place(p,0,2.35,0);
      g.setBall(0,3.56,BALL);
      p.stats=attributes({...ratings,defense:100},golden?['golden']:[]);
      let whistles=0;
      g.award=()=>whistles++;
      for(let n=0;n<100;n++){
        Math.random=()=>n/100;
        const contact={x:0,z:1,hit:false};
        for(let j=0;j<4;j++)g.trips(p,o,contact,1.21,slide);
      }
      assert.equal(whistles,golden?0:25);
    }
  } finally {Math.random=random;}
  console.log('One foul roll per poke or slide, 25% at Defense 100 and Golden Defense passed.');

  const g=create(11);
  for (const power of [false,true]) {
    const shot=(lift,rating)=>kickSpec(.7,{yaw:0,lift},1,false,true,power,attributes({...ratings,strength:rating}));
    assert.ok(shot(.06,200).speed>shot(.06,100).speed && shot(.06,100).speed>shot(.06,50).speed);
    assert.ok(shot(.03,100).speed>shot(.3,100).speed);
    if(!power) assert.ok(shot(.03,100).curl<shot(.3,100).curl);
    const b={x:0,y:BALL,z:0,spin:0};
    impulse(b,g.me,shot(.62,200));
    let rises=false,falls=false,passedLimit=false,bounced=false;
    for(let i=0;i<800;i++){
      const speed=length2(b.vx,b.vz);
      if(integrate(b,.01)){bounced=true;break;}
      assert.ok(length2(b.vx,b.vz)>speed*.98);
      if(b.vy>0)rises=true;
      if(b.vy<0)falls=true;
      if(b.travel>b.fadeAt)passedLimit=true;
    }
    assert.ok(rises && falls && passedLimit && bounced);
  }
  const saved=[];
  for (const keeping of [0,50,100,200]) {
    const match=new Match(true,input,v,()=>{},5,1,'free',[],null,null,3,'balanced',
      {trainingKeeper:{enabled:true},squad:[]});
    v.start(match);
    match.keep[1].stats=attributes({...ratings,keeping});
    for (const side of [-1,1]) for(const f of [.12,.25,.37,.5,.62,.75,.875]) for(const speed of [28,38]){
      match.setup(0);match.wait=false;
      for (const p of match.field[0]) if(p!==match.me) {p.x=W-1;p.z=2;}
      const yaw=Math.atan2(side*f*POST-match.ball.x,L-match.ball.z);
      match.launch(match.owner,{yaw,speed,lift:.116,curl:0});
      for(let i=0;i<160 && !match.scoreTime && !match.restart && !match.owner;i++)match.tick(.01);
    }
    saved.push(match.trainingSaves);
  }
  assert.ok(saved.every((n,i)=>i===0||n>saved[i-1]));
  assert.ok(saved[1]<24); // v19 saved 24 in this drill.
  console.log('No airborne cutoff, Pro stops / 28 with Goalkeeping 0/50/100/200',saved);
}
