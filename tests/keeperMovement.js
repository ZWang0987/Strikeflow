// Drive the same off-ball decisions toward both goals, in pitch coordinates.
for (const size of [3,5,11]) for (const team of [0,1]) {
  const g=create(size,2,false), dir=face(team), k=g.keep[team];
  const {boxW,boxD}=goalBoxes();
  const z=d=>dir*(d-L), depth=()=>L+dir*k.z;
  const rival=g.field[1-team][0], mate=g.field[team][0];
  const tick=()=>{
    g.time+=.01;
    for(const key of ['cool','wait','dive']) k[key]=Math.max(0,k[key]-.01);
    const before={x:k.x,z:k.z};
    g.keeper(k,.01);
    assert.ok(dist(k,before)<.1,'movement must be continuous');
    assert.ok(Math.abs(k.x)<boxW && depth()>0 && depth()<boxD);
  };
  function give(p,x,d,steps) {
    g.owner=p;
    g.setBall(x,z(d),BALL);
    p.x=x;p.z=z(d);
    for(let i=0;i<steps;i++)tick();
    return {x:k.x,depth:depth()};
  }
  g.wait=false;
  for(const p of g.players)if(!p.keeper)g.place(p,W-2,z(32),0);
  const high=give(mate,15,L,385);
  assert.ok(high.depth>.60*boxD && high.x>4,JSON.stringify(high));
  const recover=give(rival,0,19,225);
  assert.ok(recover.depth<2.6 && Math.abs(recover.x)<.15,JSON.stringify(recover));
  const near=give(rival,11,6,160), far=give(rival,-11,6,290);
  assert.ok(near.x>POST*.65 && far.x<-POST*.65);
  assert.ok(near.depth<2 && far.depth<2);
  const open=give(rival,0,9,205);
  assert.ok(open.depth>3 && Math.abs(open.x)<.12);
  mate.x=0;mate.z=z(5);
  const screened=give(rival,0,9,180);
  assert.ok(screened.depth<open.depth-1);
  mate.x=W-2;
  k.profile={traits:['sweeper']};
  const rushed=give(rival,0,9,225);
  assert.ok(rushed.depth>open.depth+2.7);
  k.profile=null;
  // A low through ball. The keeper should reach it in the box before it
  // rolls all the way to the goalmouth, with no input from either seat.
  g.place(k,0,z(1.05),team?Math.PI:0);
  g.place(rival,0,z(22),0);
  g.owner=null;g.last=rival;g.side=1-team;
  g.setBall(1,z(11),BALL);
  g.ball.vz=-dir*7;
  g.shot={kind:'pass',team:1-team,player:rival,age:0};
  for(let i=0;i<175&&!g.owner;i++){tick();g.updateBall(.01);}
  assert.equal(g.owner?.id,k.id,'keeper claims an open through ball');
  assert.ok(depth()>4,'keeper must come off the line');
  // A rival already on the ball, a better placed defender or a ball
  // out by the sideline should not entice the keeper into a losing race.
  if (!team) g.me=mate;
  g.place(k,0,z(1.05),team?Math.PI:0);
  g.owner=null;g.last=rival;g.setBall(3,z(7),BALL);
  g.ballRead=null;rival.x=3;rival.z=z(7);
  assert.equal(g.keeperClaim(k,7,6.5,false),null);
  rival.z=z(32);mate.x=3;mate.z=z(7);
  assert.equal(g.keeperClaim(k,7,6.5,false),null);
  mate.z=z(32);
  assert.ok(g.keeperClaim(k,7,6.5,false));
  g.setBall(boxW+3,z(7),BALL);
  assert.equal(g.keeperClaim(k,7,6.5,true),null);
  // A lob over an advanced keeper triggers a recovery, not a lateral dive.
  g.place(k,0,z(7),team?Math.PI:0);
  g.setBall(0,z(14),4);
  g.ball.vz=-dir*18;g.ball.vy=3;
  g.shot={kind:'shot',age:.5,team:1-team};
  tick();
  assert.ok(k.vz*dir<0 && !k.dive);
  if(size !== 11) continue;
  // The manual keeper stays put until the player moves.
  if (team) { g.multiplayer=true; addOpponent(g).me=k; }
  else g.me=k;
  g.place(k,0,z(4),team?Math.PI:0);
  input.held.clear();
  for(let i=0;i<100;i++)tick();
  assert.ok(Math.abs(depth()-4)<1e-6 && k.x===0);
}
console.log('Mirrored goalkeeper support, recovery, angles, screening, breakaways, sweeps, lobs and manual overrides passed.');
