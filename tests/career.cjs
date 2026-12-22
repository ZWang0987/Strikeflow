// Run with Node 22+. No DOM, external account or package installation required.
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const rosterData = JSON.parse(fs.readFileSync(path.join(__dirname, '../Master-Roster.json'), 'utf8')).players;
const context = vm.createContext({ console, require, atob, btoa, rosterData });
for (const file of [
  'tuning',
  'stats',
  'scouting',
  'squad',
  'match',
  'rig',
  'models',
  'gpu',
  'render',
  'career',
  '../tests/flight',
]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../dist', file + '.js'), 'utf8'), context, {
    filename: file + '.js',
  });
}
vm.runInContext(
  `
const C=Career,profile=(pos='ST')=>({name:'J. Smith',num:7,skin:0,hair:1,boots:2,main:pos,traits:['rocket'],ratings:buildRatings(PRESETS.Striker)});
const createWorld=(pos='ST',seed=2345)=>C.create(profile(pos),0,CAREER_RULES,seed);
function live(w){
  input.held.clear();const g=new CareerMatch(w,input,v,()=>{});v.start(g);
  assert.equal(g.hero.name,w.pro.name);
  assert.equal(g.hero.position,w.pro.main);
  assert.equal(new Set(g.players.slice(0,11).map(p=>p.num)).size,11);
  assert.equal(g.players.length,22);
  return g;
}
{
  const w=createWorld();
  assert.equal(w.pro.traits.length,0);
  const n=C.needed(w);assert.equal(C.earn(w,n-1),0);assert.equal(C.earn(w,1),1);
  assert.equal(w.level,2);assert.equal(w.bank,10);assert.equal(w.picks,1);
  assert.ok(!C.spend(w,'defense',11));assert.ok(C.spend(w,'strength',10));
  assert.ok(!C.spend(w,'strength',1));assert.ok(C.learn(w,'rocket'));assert.ok(!C.learn(w,'rocket'));
  C.earn(w,C.needed(w));assert.equal(w.picks,0);C.earn(w,C.needed(w));assert.equal(w.picks,1);
  assert.ok(!C.learn(w,'rocket'));assert.ok(C.learn(w,'wall'));
  const custom=C.create(profile(),3,{...CAREER_RULES,points:15,traitEvery:3});
  C.earn(custom,352);assert.equal(custom.bank,30);assert.equal(custom.picks,1);
  assert.throws(()=>C.load('{}'));assert.throws(()=>C.load(JSON.stringify({...w,rules:{...w.rules,firstXP:0}})));
  const g=live(w);
  g.press('pass');g.release('pass');
  if(!g.shot)g.launch(g.hero,{pass:true,speed:9,yaw:0,curl:0,lift:0.01});
  const mate=g.players[2];g.take(mate);g.goal(0);
  assert.equal(g.lines[g.hero.id].complete,1);assert.equal(g.lines[g.hero.id].assists,1);
  assert.equal(g.lines[mate.id].goals,1);assert.equal(g.me,g.hero);
  g.score=[1,1];g.endPeriod();assert.equal(g.done,true);assert.equal(g.winner,null);
  C.advance(w,g.result());assert.equal(w.pro.st.assists,1);assert.equal(w.clubs[0].points,1);
  assert.equal(w.report.played,true);assert.equal(w.report.sheet.length,22);
}
{
 const master=JSON.parse(JSON.stringify(rosterData)),copy=JSON.stringify(master);
 const w=C.create(profile('ST'),0,CAREER_RULES,976,master),signed=w.clubs.flatMap(c=>c.players.filter(p=>p.custom));
 assert.equal(signed.length,master.length);
 assert.equal(new Set(signed.map(x=>x.originalNumber)).size,master.length);
 for(const p of signed){
   const model=upgradeProfile(master.find(x=>x.num===p.originalNumber));
   for(const key of ['ratings','style','build','skin','hair','boots','accent','traits','gear','moves','name','main','subs'])
      assert.deepEqual(p[key],model[key]);
 }
 let top=-1, upperCount=0;
 const qualifying=master.filter(p=>overall(p.ratings)>=CAREER_TOP_TWO_MIN_OVR).length;
 for(let t=0;t<4;t++){
   const clubs=w.clubs.filter(c=>c.tier===t);
   const group=clubs.flatMap(c=>c.players.filter(p=>p.custom).map(p=>overall(p.ratings)));
   assert.ok(Math.min(...group)>=top);
   if(t<2)assert.ok(group.every(n=>n<CAREER_TOP_TWO_MIN_OVR));
   else upperCount+=group.length;
   assert.ok(clubs.every(c=>c.players.some(p=>p.custom)));
   top=Math.max(...group);
 }
 assert.equal(upperCount,Math.max(qualifying,Math.ceil(master.length/2)));
 assert.equal(JSON.stringify(master),copy);
 C.load(JSON.stringify(w));

 C.earn(w,250);C.learn(w,'rocket');C.spend(w,'strength',3);
 C.advance(w);
 const old=JSON.parse(JSON.stringify(w));
 const d=upgradeProfile(w.pro);
 Object.assign(d,{name:'Edited',num:99,main:'LW',subs:['CM','ST','GK','LW'],traits:[],skin:4,hair:3,boots:1,
   gear:['gloves','tape'],style:'Afro',accent:'Lime',build:'Lean'});
 for(const key in d.moves)d.moves[key]='spin';
 d.ratings.speed=200;
 assert.ok(C.editPro(w,d));
 assert.deepEqual(w.pro.subs,['CM','ST','GK']);
 for(const k of ['ratings','traits','age','st'])assert.deepEqual(w.pro[k],old.pro[k]);
 for(const k of ['calendar','xp','level','bank','picks','records','cash','trust'])assert.deepEqual(w[k],old[k]);
 assert.equal(C.position(w),'LW');
 assert.equal(C.setRole(w,'CB'),false);
 C.setRole(w,'CM');
 const alternate=C.load(JSON.stringify(w));
 const g=new CareerMatch(alternate,input,v,()=>{});
 assert.equal(g.hero.position,'CM');assert.equal(g.hero.fit,SECONDARY_FIT);
 assert.ok(Object.keys(LOADOUT).every(k=>chosen(g.hero,k)==='spin'));
 assert.equal(g.hero.profile.style,'Afro');assert.equal(g.hero.num,99);
 w.fitness=34;C.prepareStart(w);assert.ok(w.before);
 C.setRole(w,'GK');assert.equal(w.before,null);assert.ok(new CareerMatch(w,input,v,()=>{}).hero.keeper);
 C.setRole(w,'ST');assert.ok(w.before);
 assert.throws(()=>C.load(JSON.stringify({...w,role:'CB'})));
 const loaded=C.load(JSON.stringify(w));
 assert.equal(loaded.pro.gear[0],'gloves');
 while(!w.review)C.advance(w);
 C.sign(w,0);
 assert.equal(w.clubs.flatMap(c=>c.players.filter(p=>p.custom)).length,master.length);
 C.load(JSON.stringify(w));assert.equal(JSON.stringify(master),copy);
 // Check the inclusive threshold against ratings that would otherwise
 // have landed in a lower division under a purely rank-based split.
 function worldFor(levels,pos='ST'){
   const profiles=levels.map((level,i)=>({...profile(pos),num:i+1,ratings:buildRatings(RATINGS.map(()=>level))}));
   return C.create(profile(),0,CAREER_RULES,98,profiles);
 }
 function places(levels){
   const world=worldFor(levels);
   const placements=[];
   for(const club of world.clubs)for(const p of club.players)if(p.custom)placements[p.originalNumber-1]=club.tier;
   return placements;
 }
 assert.equal(CAREER_TOP_TWO_MIN_OVR,86);
 assert.deepEqual(places([100,95,85,55]),[3,2,1,0]);
 assert.deepEqual(places([100,95,86,55]),[3,3,2,0]);
 assert.deepEqual(places([86,200]),[2,3]);
 assert.deepEqual(places([86]),[2]);
 assert.deepEqual(places([85,86,95]),[0,2,3]);
 assert.deepEqual(places([85,84,83,82,81,80,79,78]),[3,3,2,2,1,1,0,0]);
 for(const pos of ['GK','ST']){
   const full=worldFor(Array(99).fill(86),pos);
   const imported=full.clubs.flatMap(c=>c.players.filter(p=>p.custom));
   assert.equal(imported.length,99);
   assert.equal(new Set(imported.map(p=>p.originalNumber)).size,99);
   for(const c of full.clubs){
     assert.ok(c.tier>=2||c.players.every(p=>!p.custom));
     assert.ok(c.players.filter(p=>p.main!=='GK').length>=10);
     assert.equal(new Set(C.lineup(full,c.id).squad.map(p=>p.num)).size,11);
   }
   const reload=C.load(JSON.stringify(full));
   assert.ok(C.advance(reload));
   C.load(JSON.stringify(reload));
 }
 console.log('86+ top-two placement passed for the master roster, cutoff, small groups and 99-player pools.');
 // Every possible shirt, all one position and all equal OVR.
 for(const pos of ['GK','ST']){
   const flood=Array.from({length:99},(_,i)=>({...profile(pos),num:i+1}));
   const full=C.create(profile(),0,CAREER_RULES,98,flood);
   assert.equal(full.clubs.flatMap(c=>c.players.filter(p=>p.custom)).length,99);
   for(const c of full.clubs){
     assert.equal(c.players.length,15);
     assert.ok(c.players.some(p=>p.main==='GK'));
     assert.equal(new Set(C.lineup(full,c.id).squad.map(p=>p.num)).size,11);
   }
   C.load(JSON.stringify(full));
 }
 console.log('Rating-ranked roster placement, unique shirts, 99-player limits, alternate starts, edits, carry-over and reload passed.');
}
{
 const w=createWorld('ST',712),g=live(w);
 g.goal(0);g.clock=g.duration/2;g.lines[0].complete=4;g.lines[0].passes=4;
 assert.ok(C.simulateEnd(g,w));assert.ok(g.done);assert.ok(!C.simulateEnd(g,w));
 assert.ok(g.score[0]>=1);assert.ok(g.lines[0].goals>=1);assert.ok(g.lines[0].complete>=4);
 C.advance(w,g.result());assert.equal(w.pro.st.mins,90);assert.equal(w.pro.st.apps,1);
 assert.equal(w.report.simulatedFrom,45);assert.equal(w.report.xpRate,83);
 C.load(JSON.stringify(w));
 w.fitness=30;C.prepareStart(w);
 const s=live(w);assert.equal(C.minute(s),60);
 s.clock=0;const fixed=s.score.slice();C.simulateEnd(s,w);
 C.advance(w,s.result());assert.deepEqual(w.report.goals,fixed);
 assert.equal(w.pro.st.mins,120);assert.equal(w.report.xpRate,100);
 const cup=live(w);
 cup.endPeriod();cup.endPeriod();cup.score=[2,1];cup.clock=0;
 assert.equal(C.minute(cup),120);C.simulateEnd(cup,w);assert.deepEqual(cup.score,[2,1]);
 assert.equal(cup.result().lines[0].mins,120);
 const shoot=live(w);shoot.endPeriod();shoot.endPeriod();shoot.endPeriod();
 Object.assign(shoot.pens,{goals:[3,2],taken:[4,4],used:[15,15],team:1,result:'Goal'});
 shoot.setPiece=null;C.simulateEnd(shoot,w);assert.ok(shoot.clinched());
 assert.ok(shoot.pens.goals[0]>=3&&shoot.pens.goals[1]>=2);
 assert.ok(shoot.pens.taken[0]>=5);
 C.advance(w,shoot.result());assert.equal(w.pro.st.mins,240);
 assert.ok(w.report.pens);C.load(JSON.stringify(w));
 for(const n of [1,3,5,11]){
   const friendly=create(n,1,false);friendly.clock=0;
   assert.ok(C.simulateEnd(friendly));assert.ok(friendly.done);
   assert.ok(friendly.pens||friendly.score[0]!==friendly.score[1]);
   const pen=create(n,1,false);pen.endPeriod();pen.endPeriod();pen.endPeriod();
   assert.ok(C.simulateEnd(pen));assert.ok(pen.clinched());
   const training=create(n,1,true);assert.equal(C.simulateEnd(training),false);
   const multi=create(n,1,false);multi.multiplayer=true;assert.equal(C.simulateEnd(multi),false);
 }
 console.log('Simulate to end passed for all solo sizes, mid-game stats, bench hour, ET, penalties and excluded modes.');
}
for(const pos of POSITIONS){
  const w=createWorld(pos),g=live(w);
  g.press('swap',0,1);g.press('keeper');g.press('lock');assert.equal(g.me,g.hero);
  g.press('up');step(g,15);assert.equal(g.wait,false);
  assert.equal(g.me,g.hero);assert.ok(Number.isFinite(g.liveGrade().rating));
  g.press('jump');
  assert.ok(g.hero.jumpV>0);
  g.preparePiece({kind:'free',team:0,x:0,z:5});
  assert.equal(g.setPiece.time,25);
  assert.equal(g.hero.jumpY,0);
  assert.equal(g.hero.jumpV,0);
  assert.equal(g.me,g.hero);
  if(g.aiTakes()){g.pieceStep(20);assert.ok(!g.setPiece)}
}
console.log('XP boundaries, profile isolation, live scoring and player lock across all positions passed.');
{
 const w=createWorld('CM');w.minutes=1;const g=live(w);
 g.wait=false;
 for(let i=0;i<16000&&!g.done;i++)step(g);
 assert.ok(g.done);assert.equal(g.me,g.hero);
 C.advance(w,g.result());assert.equal(w.pro.st.apps,1);assert.equal(w.report.played,true);
 w.fitness=40;C.prepareStart(w);
 assert.ok(w.before);const s=live(w);assert.equal(s.clock,20);
 s.endPeriod();C.advance(w,s.result());
 assert.equal(w.report.s.mins,30);assert.equal(w.report.sheet.length,23);
 assert.equal(w.calendar[w.day].kind,'Cup');
 const cup=live(w);cup.endPeriod();assert.equal(cup.phase,'et1');cup.endPeriod();cup.endPeriod();
 assert.ok(cup.pens);const prior=cup.lines[0].goals;cup.careerEvent('goals',cup.players[0]);assert.equal(cup.lines[0].goals,prior);
 console.log('Full 11v11 regulation, bench entry, cup extra time and shootout passed.');
}
{
 let w=createWorld('CB',42);
 const current=JSON.stringify(w);
 assert.equal(JSON.stringify(C.load(current)),current);
 for(let y=1;y<=21;y++){

  assert.equal(w.season,y);assert.equal(w.pro.age,17+y);
  for(const c of w.clubs){
    const fixtures=w.calendar.flatMap(d=>d.games).filter(g=>g.a===c.id||g.b===c.id);
    assert.equal(fixtures.length,14);
    assert.equal(new Set(fixtures.map(g=>g.a+'-'+g.b)).size,14);
    assert.equal(fixtures.filter(g=>g.a===c.id).length,7);
    assert.equal(new Set(c.players.map(p=>p.num)).size,15);
    assert.ok(c.players.every(p=>validProfile(p)));
  }
  while(!w.review){
    const old=w.day;
    assert.ok(C.advance(w));assert.ok(w.day>old);
    assert.ok(w.report.s.rating>=1&&w.report.s.rating<=10);
    assert.equal(w.report.goals[0],w.report.sheet.filter(x=>!x.side).reduce((n,x)=>n+x.s.goals,0));
    assert.equal(w.report.goals[1],w.report.sheet.filter(x=>x.side).reduce((n,x)=>n+x.s.goals,0));
    if(y===1)w=C.load(JSON.stringify(w));
  }
  assert.equal(w.history.length,y);assert.ok(!C.advance(w));assert.equal(w.cup.length,1);
  for(let t=0;t<4;t++){
    const rows=C.table(w,t);assert.equal(rows.length,8);
    assert.ok(rows.every(c=>c.wins+c.losses+c.draws===14&&c.points===3*c.wins+c.draws));
    assert.equal(rows.reduce((n,c)=>n+c.gf-c.ga,0),0);
    if(t<3){assert.equal(w.review.next[rows[0].id],t+1);assert.equal(w.review.next[w.calendar.at(-1).games[t].winner],t+1)}
    if(t>0)assert.equal(w.review.next[rows[7].id],t-1);
  }
  assert.equal(w.pro.st.apps,w.records.length);
  assert.ok(w.pro.st.apps>=15&&w.pro.st.apps<=20);
  assert.equal(w.cash,w.history.reduce((s,h)=>s+h.earnings,0));
  w=C.load(JSON.stringify(w));
  if(y===21)break;
  const best=w.offers.reduce((n,o,i)=>o.wage>w.offers[n].wage?i:n,0);
  const bank=w.bank,level=w.level,totals=w.totals.apps;
  assert.ok(C.sign(w,best,true));assert.ok(!C.sign(w,0));
  assert.equal(w.bank,bank);assert.equal(w.level,level);assert.equal(w.totals.apps,totals);
  assert.ok(w.clubs.every(c=>c.players.filter(p=>p.rookie&&p.age<20).length>=2));
  assert.equal(w.pro.st.apps,0);
 }
 assert.ok(w.retired);assert.ok(!C.sign(w,0));
 console.log('21 seasons, '+w.totals.apps+' games, offers, payroll, reload, promotions, relegations, rookie classes and retirement passed.');
}

// Feed a strong season and a poor season from the same start. Use the
// played-match interface to isolate contract decisions from simulation.
for(const strong of [true,false]){
 let w=createWorld('ST',71);
 for(let y=0;y<(strong?3:1);y++){
  while(!w.review){
   w.focus='Recovery';C.prepareStart(w);
   const lines=Array.from({length:22},()=>C.entry(90));
   const s=lines[C.lineup(w,w.club).idx];
   if(strong)Object.assign(s,{goals:2,shots:3,assists:1,passes:6,complete:6});
   else Object.assign(s,{fouls:4,passes:4,losses:6});
   C.advance(w,{lines,goals:strong?[3,0]:[0,3],pens:null});
  }
  if(strong){
   assert.ok(w.review.score>=68);
   const bid=w.offers.findIndex(o=>o.id!==w.club&&w.review.next[o.id]===y+1);
   assert.ok(bid>=0);C.sign(w,bid);assert.equal(w.startTier,y+1);
  }else{
   assert.ok(w.review.score<38);assert.ok(w.offers.length>0);
   assert.ok(w.offers.every(o=>o.id!==w.club&&w.review.next[o.id]===0));
  }
 }
}
console.log('High performance reached the top tier. Poor performance lost the renewal and kept a fallback offer.');
`,
  context,
  { filename: 'career-checks.js' },
);
