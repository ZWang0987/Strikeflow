// Keep attempts which score in an empty net. With the same GK and shooter,
// test near/far post, both sides, 3 ranges, different heights, bends and speeds.
// No defenders, so the counts isolate the goalkeeper from team tactics.
function keeperTest(size,level,keeping,shots) {
  const g=new Match(true,input,v,()=>{},size,Math.max(0,level),'free',[],null,null,3,'balanced',
    {trainingKeeper:{enabled:true},squad:[]});
  v.start(g);
  const k=g.keep[1], striker=g.me, dt=.01;
  k.stats=attributes({...buildRatings(),keeping});
  g.players=level<0?[striker]:[striker,k];
  let saved=0;
  function moveKeeper() {
    for(const key of ['wait','dive','cool']) k[key]=Math.max(0,k[key]-dt);
    g.keeper(k,dt);
  }
  for(const shot of shots){
    g.setup(0);g.wait=false;g.lastEvent='';
    g.me=striker;g.owner=striker;g.time=0;
    g.trainingSaves=0;
    const {x,z,yaw,speed,lift,curl,setup}=shot;
    g.setBall(x,z,BALL);striker.x=x;striker.z=z-.55;
    if(level>=0 && setup)for(let i=0;i<90;i++)moveKeeper();
    g.launch(striker,{yaw,speed,lift,curl,limit:55});
    for(let i=0;i<200&&!g.scoreTime&&!g.restart&&!g.trainingSaves;i++){
      g.time+=dt;
      if(level>=0)moveKeeper();
      g.updateBall(dt);
      if(g.lastEvent==='Crossbar'||g.lastEvent==='Off the post') break;
    }
    if (level<0)shot.onTarget=!!g.scoreTime;
    else if(g.trainingSaves)saved++;
  }
  return saved;
}
function attempts(size, set) {
  const {goal, length} = FORMATS[size], post = goal / 2, shots = [];
  const {count, ranges, speeds, offsets, heights, settle} = set;
  for (let i = 0; i < count; i++) for (const depth of ranges) for (const [j, speed] of speeds.entries())
    for (const side of [-1,1]) {
      const index = (i + j + Math.floor(depth)) % 6;
      const x = side * offsets[index] * post;
      const d = depth * post, z = length / 2 - d;
      const yaw = Math.atan2(side * post * (i + 0.5) / count - x, d);
      const h = heights[(i + Math.floor(depth)) % 3];
      const lift = Math.atan2(h + 5.75 * (d / speed) ** 2, d);
      const curl = [0,0.43,-0.43,0,0,0][index] * side;
      shots.push({x, z, yaw, speed, lift, curl, setup:settle || index >= 2});
    }
  keeperTest(size, -1, 50, shots);
  return shots.filter(s => s.onTarget);
}
// Both difficulties face identical on-target attempts at 50 Goalkeeping.
// The second set changes release positions, power and height, and lets the
// keeper settle for 900 ms before every strike. These are diagnostic counts.
const sets = [
  {count:18, ranges:[3.4,4.65,6.1], speeds:[26,34,42], offsets:[0,0,.68,-.68,1.38,-1.38],
    heights:[.25,.74,1.42], settle:false},
  {count:20, ranges:[3.8,4.8,5.9], speeds:[28,36,44], offsets:[0,0,.8,-.8,1.12,-1.12],
    heights:[.38,1.2,1.62], settle:true},
];
for (const set of sets) {
  let proTotal = 0, eliteTotal = 0, onTarget = 0;
  for (const size of [1,3,5,11]) {
    const shots = attempts(size, set);
    const pro = keeperTest(size, 1, 50, shots), elite = keeperTest(size, 2, 50, shots);
    assert.ok(shots.length > 200 && elite > pro && elite < shots.length);
    onTarget += shots.length;
    proTotal += pro;
    eliteTotal += elite;
    console.log(size+'v'+size, shots.length, 'on target. Pro and Elite saves', pro, elite);
  }
  const advantage = eliteTotal / proTotal - 1;
  console.log('Matched GK test', onTarget, 'on target, Pro', proTotal, 'Elite', eliteTotal,
    'relative gain', (100 * advantage).toFixed(1)+'%');
  assert.ok(advantage >= .25 && advantage <= .30);
}
