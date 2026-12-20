// Select from a fixed lineup during play, including the mirrored guest seat.
for (const side of [0,1]) for (const kind of ['free','indirect','penalty']) {
  const g=create(11,1,false), red=addOpponent(g);
  g.multiplayer=true;g.wait=false;
  const pad=side?red:g, opponent=side?g:red;
  pad.playerLock=true;
  const locked=pad.me;
  g.award(kind,side,1,face(side)*(L-26));g.restartPlay();
  const a=g.setPiece, old=a.taker, key=a.id, timer=a.time;
  const q=g.field[side][(old.slot+3)%10], target=[q.x,q.z], spot=[old.x,old.z];
  const original=[g.ball.x,g.ball.z], wall=g.field[1-side].map(p=>[p.x,p.z]);
  assert.ok(pad.canChooseTaker());
  assert.equal(opponent.chooseTaker(2,key),false);
  assert.equal(pad.chooseTaker(q.slot,key-1),false);
  assert.equal(pad.chooseTaker(10,key),false);
  assert.ok(pad.chooseTaker(q.slot,key));
  assert.equal(a.taker,q);assert.equal(pad.me,q);assert.equal(g.owner,q);
  assert.deepEqual([old.x,old.z],target);assert.deepEqual([q.x,q.z],spot);
  assert.deepEqual([g.ball.x,g.ball.z],original);
  assert.deepEqual(g.field[1-side].map(p=>[p.x,p.z]),wall);
  assert.equal(g.setPiece.time,timer);
  assert.equal(a.locked,locked);
  pad.press('swap');
  assert.equal(a.taker.slot,(q.slot+1)%10);
  const chosen=a.taker;
  pad.press('shoot',0);
  assert.equal(pad.chooseTaker(q.slot,key),false);
  pad.charge=.74;
  pad.release('shoot',740);
  assert.equal(g.shot.player,chosen);assert.equal(g.setPiece,null);
  if(kind!=='penalty') assert.equal(pad.me,locked);
}
for (const size of [1,3,5,11]) {
  const g=create(size,1,false),red=addOpponent(g),client=create(size,1,false);
  g.wait=false;g.multiplayer=client.multiplayer=true;
  g.phase='et2';g.clock=0;g.endPeriod();
  const used=[new Set(),new Set()], last=[-1,-1], n=g.field[0].length;
  let seq=0;
  for(let i=0;i<2*(n+3);i++){
    const side=i%2, pad=side?red:g, team=g.field[side], a=g.setPiece;
    assert.equal(a.team,side);
    assert.equal(pad.canChooseTaker(),n>1);
    if(used[side].size===n)used[side].clear();
    const choices=team.filter(p=>!used[side].has(p.slot) && (n===1 || last[side]!==p.slot));
    for(const p of team) {
      assert.equal(g.takerEligible(p),choices.includes(p));
      if(!choices.includes(p))assert.equal(pad.chooseTaker(p.slot,a.id),false);
    }
    const q=choices.at(-1);
    if(a.taker!==q)assert.ok(pad.chooseTaker(q.slot,a.id));
    const shot=a.taker;
    assert.equal(shot,q); assert.ok(!used[side].has(q.slot));
    const frame=JSON.parse(JSON.stringify(snapshot(g,++seq)));
    receiveFrame(client,frame);
    assert.equal(client.setPiece.taker.id,q.id);
    assert.deepEqual(client.pens.used,g.pens.used);
    assert.deepEqual(client.field[side].filter(p=>client.takerEligible(p)).map(p=>p.slot),choices.map(p=>p.slot));
    if(i===0) {
      const bad={...frame,seq:seq+1,pens:frame.pens.slice()};
      bad.pens[6]=1<<n;
      assert.throws(()=>receiveFrame(client,bad));
    }
    // Alternate timeout and manual release. Force a miss to ensure used
    // slots are recorded even when the kick misses and play goes to sudden death.
    if(i%3===0){a.time=.001;g.pieceStep(.01);}
    else { pad.press('shoot');pad.charge=.73;pad.release('shoot'); }
    assert.equal(g.penaltyFlight.taker,shot);
    endShotFlight(g.ball);
    Object.assign(g.ball,{x:POST+3,z:face(side)*(L+1),vx:0,vy:0,vz:0});
    g.penaltyStep(.01);
    assert.equal(g.pens.result,'Miss',[size,i,g.ball.z,g.ball.vz,g.pens.team,g.pens.taken,g.penaltyFlight?.age].join(' '));
    used[side].add(shot.slot);last[side]=shot.slot;
    assert.equal(g.pens.used[side],Array.from(used[side]).reduce((m,k)=>m|(1<<k),0));
    g.pens.delay=0;g.tick(.01);
  }
}
// CPU order and bad input should enforce the very same restrictions.
{
  const g=create(11,1,false);g.phase='et2';g.endPeriod();
  g.pens.team=1;g.pens.used[1]=0b0111111111;
  g.nextPenalty();assert.equal(g.setPiece.taker.slot,9);
  addOpponent(g);
  const packet={key:'taker',pieceId:g.setPiece.id,slot:0,down:true,yaw:0,lift:.1};
  assert.throws(()=>guestInput(g,{...packet,slot:10},0));
  assert.throws(()=>guestInput(g,{...packet,slot:.5},0));
  assert.throws(()=>guestInput(g,{...packet,pieceId:-1},0));
}
console.log('Taker choices, timers, locks, timeout, missed kicks, eligibility, guest state and fresh rotations passed.');
