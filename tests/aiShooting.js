// Test the real AI with controlled possession, with no pass calls or
// teammates making a break. The keeper can still defend the net.
function situation(size,level,depth,team=1,x=0,plan='balanced',strength=50) {
  const g=create(size,level,false), dir=face(team);
  g.setup(team);g.wait=false;
  const p=g.owner;
  g.plans[team]=plan;
  for(const q of g.players) if(!q.keeper&&q!==p)g.place(q, W-2,-dir*12,0);
  if (team===0 && size>1)g.me=g.field[0][1];
  g.place(p,x,dir*(L-depth),team?Math.PI:0);
  g.setBall(x,p.z+dir*.55,BALL);
  p.stats=attributes({...buildRatings(),strength});
  return {g,p,dir};
}
function runAttack(g,p,dir) {
  let steps=0;
  while(g.owner===p && steps++<650) {
    g.time+=.01;
    p.hold+=.01;
    g.bot(p,false,g.ball,.01);
    if(g.owner===p)g.dribble(p,.01);
  }
  return [g.shot?.kind,L-dir*p.z,p.hold];
}

// A clear run should produce a longer attempt from both ends and at
// every difficulty. The smaller 1v1 goal uses its own shorter distance.
let count=0;
for (const size of [1,3,5,11]) for (const team of size===1?[1]:[0,1])
  for (const level of [0,1,2]) for (const x of [-4,0,4]) {
    // Start beyond the configured limit, allowing for the lateral offset.
    const range=size===1?AI_DUEL_SHOT_RANGE:AI_SHOT_RANGE;
    const {g,p,dir}=situation(size,level,range+6,team,x);
    const [kind,depth]=runAttack(g,p,dir);
    assert.equal(kind,'shot');
    assert.ok(Math.hypot(depth,p.x)>range-2 && Math.hypot(depth,p.x)<=range,JSON.stringify({size,level,x,depth,px:p.x,range}));
    assert.ok(g.ball.vz*dir>0);
    count++;
  }
function decision(depth,{plan='balanced',strength=50,x=0,hold=1,blocks=[],team=1}={}) {
  const {g,p,dir}=situation(5,1,depth,team,x,plan,strength);
  p.hold=hold;
  blocks.forEach(([side,d],i)=>g.place(g.field[1-team][i],side,dir*(L-d),0));
  g.bot(p,false,g.ball,.01);
  return {shot:g.shot?.kind==='shot',vx:g.ball.vx};
}
assert.ok(decision(21).shot);
assert.ok(!decision(AI_SHOT_RANGE+5).shot);
assert.ok(!decision(AI_SHOT_RANGE-3,{x:16}).shot);
assert.ok(!decision(AI_SHOT_RANGE-1,{plan:'defending'}).shot);
assert.ok(decision(AI_SHOT_RANGE+2,{plan:'attacking'}).shot);
assert.ok(!decision(AI_SHOT_RANGE+2).shot && decision(AI_SHOT_RANGE+2,{strength:200}).shot);
assert.ok(decision(15,{hold:.45}).shot && !decision(15,{hold:.3}).shot);
for(const team of [0,1]) {
  // Two defenders close both routes. When one shifts, the AI takes the
  // open corner instead of shooting straight through the other defender.
  const left=[-1.2,10],right=[1.2,10];
  assert.ok(!decision(21,{team,blocks:[left,right]}).shot);
  const a=decision(21,{team,blocks:[left]}),b=decision(21,{team,blocks:[right]});
  assert.ok(a.shot && a.vx>0 && b.shot && b.vx<0);
}
console.log(count,'open AI runs plus shot timing, team mentality, strength, blocked lanes and both corners passed.');
