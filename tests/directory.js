// Full roster, filtering, positional assignments and cross-team isolation.
const pool = roomRoster(Array.from({length:99}, (_,i) => ({
  name: 'Athlete ' + (i+1), num:i+1, hair:0,skin:1,boots:2,
  main:POSITIONS[i % POSITIONS.length], subs:['CAM'], traits: i===57 ? ['compass'] : [],
  ratings:{...buildRatings(), speed:200-i, carry:i}
})));
assert.equal(matchingPlayers(pool,'#52','','name')[0].num,52);
assert.equal(matchingPlayers(pool,'aTHlete 87','','name')[0].num,87);
assert.equal(matchingPlayers(pool,'compass','','name')[0].num,58);
assert.equal(matchingPlayers(pool,'','CAM','name').length,99);
assert.equal(matchingPlayers(pool,'','','fit','GK')[0].main,'GK');
assert.equal(matchingPlayers(pool,'no such player','','number').length,0);
for (const shape of Object.keys(TACTICS)) {
  const slots=squadSlots(11,shape);
  assert.equal(slots.length,11);
  assert.equal(slots.at(-1).position,'GK');
  let blue=Array(11).fill(null), red=blue.slice();
  blue=placeStarter(blue,1,99);
  blue=placeStarter(blue,10,50);
  blue=placeStarter(blue,1,50);
  assert.equal(blue[10],99);
  assert.equal(blue[1],50);
  assert.equal(red[1],null);
  assert.equal(readTeam({shape,numbers:blue},11,pool).squad[1].ratings.carry,49);
  assert.equal(placeStarter(blue,10,null)[1],50);
}
for (const n of [1,3,5]) assert.equal(squadSlots(n).length,n);
assert.equal(squadSlots(11,undefined,true).length,10);
console.log('99-player roster, search, sorting, swapping, both seats and all shapes passed.');
// Check every starting and destination formation, including a partially filled XI.
const byNumber = new Map(pool.map(p=>[p.num,p]));
const all = Array.from({length:11},(_,i)=>i+1);
for (const a of Object.keys(TACTICS)) for (const b of Object.keys(TACTICS)) {
  const from = squadSlots(11,a), to = squadSlots(11,b);
  for (const original of [all, all.map(n=>n%3?n:null),all.map(n=>n%2?null:n)]) {
    const lineup = Object.freeze([...original]);
    const changed = reshapeXI(from,to,lineup,byNumber);
    assert.deepEqual([...changed].sort(),[...lineup].sort());
    assert.equal(changed[10],lineup[10]);
    if(a===b) assert.deepEqual(changed,lineup);
  }
}
console.log('All 64 formation pairs preserve the squad and goalkeeper with full and partial lineups.');
