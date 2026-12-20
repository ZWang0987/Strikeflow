// Use the real press, movement, contact and possession code. Sample evenly
// spaced percentiles so balance comparisons never depend on a lucky seed.
const g = create(11,1,false);
const carrier = g.me, defender = g.field[1].find(p=>p.position==='CB');
const roleNames = {CB:'back', RB:'back', LB:'back', CDM:'back',
  CM:'midfield', LM:'midfield', RM:'midfield', LW:'attack', RW:'attack', ST:'attack', CAM:'attack'};
g.burstFX = () => {};
function stage(p, o, type, roll, direction=face(o.team)) {
  g.place(o,0,0,0);
  g.owner=o; g.side=o.team;
  g.setBall(0,direction*0.5,BALL);
  g.place(p,0,direction*(type==='slide'?2.15:1.25),0);
  Object.assign(p,{press:2,pressTarget:o.id,readAgain:g.time+1,slideRoll:roll,pokeRoll:type==='poke'?roll:1,
    slideRest:0,energy:1,tired:false,cool:0});
}
function resetDecision() {
  g.nextChallenge[1]=g.nextSlide[1]=0;
  g.restart=null;
}
function measure(position, defense, type) {
  const p=defender;
  p.position=position;
  p.ratings={...buildRatings(),defense};
  p.stats=attributes(p.ratings);
  let attempts=0,wins=0;
  for(let i=0;i<100;i++){
    const roll=(i+0.5)/100;
    resetDecision();
    stage(p,carrier,type,roll);
    g.pressCarrier(p,carrier,g.ai,.01);
    if(p.move){
      assert.equal(p.move.type,type);
      assert.ok(Number.isFinite(p.move.cpuRoll));
      attempts++;
    }
    // Separately measure how often the same clean contact succeeds.
    resetDecision();
    stage(p,carrier,type,0);
    g.pressCarrier(p,carrier,g.ai,.01);
    assert.equal(p.move.type,type);
    Object.assign(p,{x:0,z:1.25});
    Object.assign(p.move,{cpuRoll:roll,t:.14});
    g.tackles();
    if(g.owner!==carrier) wins++;
    else {
      assert.ok(p.move.missed && !p.move.hit);
      assert.equal(carrier.stun,0);
      p.move.cpuRoll=0;
      g.tackles();
      assert.equal(g.owner,carrier,'A failed move cannot reroll on the next frame');
    }
    p.move=null;
  }
  return {attempts,wins};
}
for(const kind of ['slide','poke']){
  const groups={};
  for(const [position,role] of Object.entries(roleNames)){
    const samples=[0,50,100,200].map(r=>measure(position,r,kind));
    for(const field of ['attempts','wins']){
      for(let i=1;i<samples.length;i++)
        assert.ok(samples[i][field]>samples[i-1][field],position+' '+kind+' '+field+' should scale with Defense');
    }
    if(groups[role])assert.deepEqual(samples,groups[role]);
    groups[role]=samples;
  }
  for(const field of ['attempts','wins']) for(let i=0;i<4;i++){
    assert.ok(groups.back[i][field]>groups.midfield[i][field]);
    assert.ok(groups.midfield[i][field]>groups.attack[i][field]);
  }
  assert.ok(groups.back[3].wins<100);
  console.log(kind,'at 50 Defense, attempts and clean wins per 100 separate trials',
    groups.back[1],groups.midfield[1],groups.attack[1]);
}
// The assigned slot determines responsibility. The adjusted rating decides
// skill, even with an off-position player, a secondary role or Adaptability.
const profile=upgradeProfile({name:'Utility',num:7,main:'ST',subs:['CDM'],
  ratings:{...buildRatings(),defense:100}});
const skillIn=slot=>attributes(adjusted(profile,slot)).challengeSkill;
assert.ok(skillIn('CB')<skillIn('CDM') && skillIn('CDM')<skillIn('ST'));
profile.traits=['adaptability'];
assert.equal(skillIn('CB'),skillIn('ST'));
assert.equal(g.challengeRole({...defender,profile,position:'CB'}),TUNE.aiTackles.back);
assert.equal(g.challengeRole({...defender,profile,position:'ST'}),TUNE.aiTackles.attack);

// A teammate cannot pile into an existing challenge. After a short pause
// the covering player can poke, but a second CPU slide must wait longer.
for (const side of [0,1]){
  const game=create(11,1,false);
  addOpponent(game);game.multiplayer=true;
  const o=game.field[1-side][0], squad=game.field[side], dir=face(o.team);
  const [a,b,c]=squad.filter(p=>['CB','RB','LB','CDM'].includes(p.position));
  game.setup(o.team);
  game.place(o,0,0,0);game.setBall(0,dir*.50,BALL);
  function commit(p, distance){
    game.place(p,0,dir*(.5+distance),0);
    Object.assign(p,{press:2,pressTarget:o.id,readAgain:game.time+1,slideRoll:0,pokeRoll:0});
    game.bot(p,true,game.ball,.01);
    return p.move?.type;
  }
  assert.equal(commit(a,1.75),'slide');
  assert.equal(commit(b,.8),undefined);
  assert.equal(game.nextSlide[1-side],0);
  game.time+=.9;
  assert.equal(commit(b,1.75),undefined);
  assert.equal(commit(b,.8),'poke');
  game.time+=1;
  assert.equal(commit(c,1.75),'slide');
  // Human input on either seat never uses CPU choice, cooldown or win rolls.
  const pad=side?game.red:game, human=pad.me;
  game.place(human,0,dir*1.25,0);
  game.place(a,6,0,0); game.place(b,7,0,0); game.place(c,8,0,0);
  pad.skill(human,'poke',{x:0,z:-dir});
  assert.equal(human.move.cpuRoll,undefined);
  human.move.t=.1;
  game.tackles();
  assert.equal(game.owner,human);
  game.setup(0);
  assert.deepEqual(game.nextChallenge,[0,0]);assert.deepEqual(game.nextSlide,[0,0]);
}
console.log('Tackle choice and clean wins across 11 positions, rating adjustments, team spacing and manual inputs on both seats passed.');
