// Use the real selection, keeper AI, shot physics and network state on both sides.
for (const size of [1,3,5]) for (const side of [0,1]) {
  const g = create(size,1,false), client = create(size,1,false);
  addOpponent(g);
  g.multiplayer = client.multiplayer = true;
  g.setup(side);
  g.wait = false;
  const k = g.keep[side], pad = side ? g.red : g, original = pad.me;
  assert.ok(!g.manualKeeper && k.keeper && !original.keeper);
  assert.equal(g.field[side].length, size === 1 ? 1 : size-1);
  if (size === 1) assert.equal(overall(k.ratings),50);
  const checkOutfield = () => {
    pad.press('keeper');
    pad.press('swap', 0, k.id);
    pad.changeTo(k);
    assert.equal(pad.me,original);
    assert.ok(!g.me.keeper && !g.red.me.keeper);
  };
  checkOutfield();
  const camera = Object.create(v);
  camera.project = (x,y,z) => ({x:camera.w/2, y:camera.reticleY(), d:x===k.x && z===k.z?5:0});
  assert.equal(camera.pickSwitch(pad),-1);
  g.take(k);
  checkOutfield();
  pad.press('lock'); pad.press('lock');
  assert.equal(pad.me,original);
  const checkRelease = () => {
    for (let i=0; i<180 && g.owner === k; i++) step(g);
    assert.ok(g.owner !== k && g.shot?.player === k, 'AI must distribute the ball');
    assert.equal(pad.me,original);
  };
  checkRelease();
  g.setup(side);
  g.wait=false;
  g.last = g.field[1-side][0];
  g.ball.z = -face(side)*(L+1);
  g.out(true);
  step(g, 100 * TUNE.restarts.outPause + 25);
  assert.equal(g.owner,k);
  checkOutfield();
  receiveFrame(client, JSON.parse(JSON.stringify(snapshot(g,1))));
  assert.equal(client.owner,client.keep[side]);
  assert.ok(!client.me.keeper);
  assert.throws(()=>receiveFrame(client,{...snapshot(g,2),me:g.keep[1].id}));
  checkRelease();
  g.award('penalty',1-side,0,face(1-side)*(L-10));
  g.restartPlay();
  assert.equal(g.setPiece.keeper,k);
  assert.equal(pad.me,original);
  pad.press('tackle');
  assert.ok(!k.dive);
  g.setPiece.age = 1;
  Object.assign(g.ball,{x:1.3,z:k.z+face(side)*3,vx:0,vz:-face(side)*25});
  g.guardPenalty(g.setPiece,0.01);
  assert.ok(k.dive>0 && g.setPiece.diving);
  const chosen = k.diveDir;
  g.ball.x *= -1;
  g.guardPenalty(g.setPiece,0.01);
  assert.equal(k.diveDir,chosen);
}
// An automated shootout should allow both goals and saves on every small pitch.
for (const n of [1,3,5]) for(const level of [0,1,2]) {
  const g = create(n,level,false);
  g.wait=false;
  g.phase='et2'; g.endPeriod();
  const results = new Set();
  for(let i=0; i<56; i++){
    g.pens.team=i%2;
    g.nextPenalty();
    g.autoPiece(g.setPiece);
    for(let j=0;j<250 && g.penaltyFlight;j++) g.penaltyStep(.01);
    results.add(g.pens.result);
  }
  assert.ok(results.has('Goal') && results.has('Saved'), 'Penalty outcomes for ' + n + ' level ' + level);
}
console.log('AI keepers, switching, automatic outlets, restarts, 504 penalties and guest sync passed.');

// Reproduce a pursuit in either direction. The carrier keeps their body
// between the defender and ball. Test the actual bot decision and skill cost.
for (const side of [0,1]) {
  const g = create(5,1,false), dir=face(1-side);
  const p = g.field[side][1], o = g.field[1-side][0];
  function run(roll, extra = {}) {
    g.place(o,0,0,0);
    g.place(p,0,-dir*1.05,0);
    g.setBall(0,dir*0.64,BALL);
    g.owner=o; g.side=o.team; o.vz=dir*5;
    g.nextChallenge[side]=g.nextSlide[side]=0;
    Object.assign(p,{energy:1,slideRest:0,tired:false,cool:0,press:1,pressTarget:o.id,
      slideRoll:roll,pokeRoll:0,readAgain:g.time+1}, extra);
    g.bot(p,true,g.ball,.01);
  }
  run(0);
  assert.equal(p.move,null,'Do not slide straight through the shielding runner');
  assert.ok(Math.abs(p.vx)>0 && p.vz*dir>0);
  run(0,{x:0.65});
  assert.equal(p.move?.type,'slide');
  assert.ok(p.slideRest>0 && p.move.z*dir>.9);
  assert.equal(p.energy,1-TUNE.stamina.slideCost);
  for (const extra of [{slideRest:2},{tired:true},{energy:0},{cool:0.7},{slideRoll:1}]) {
    run(0,{x:0.65,...extra});
    assert.equal(p.move,null,'No poke through a shielding carrier');
    assert.ok(Math.abs(p.vx)>0 && p.vz*dir>0,'Seek a shoulder instead of trailing');
  }
  run(0.68,{x:0.65});
  assert.equal(p.move,null,'An average wide midfielder usually keeps moving around the shoulder');
  run(1,{z:dir*1.45});
  assert.equal(p.move?.type,'poke','Keep a standing challenge for an exposed ball');
  run(0,{press:0,pressTarget:null});
  const roll=p.slideRoll;
  for(let i=0;i<8;i++) g.bot(p,true,g.ball,.01);
  assert.equal(p.slideRoll,roll,'Do not reroll the tackle every frame');
  assert.equal(p.move,null,'Respect reaction time');
}
console.log('Mirrored rear slides, shielding, cooldowns, side approaches and standing tackles passed.');
