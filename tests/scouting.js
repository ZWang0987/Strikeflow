// No browser dependency. Exercise actual dialogs, directory handlers and nested
// help controls with only native element plumbing and the portrait substituted.
class TestNode {
  constructor(tag) {
    this.tag=tag; this.children=[]; this.dataset={}; this.style={}; this.attrs={};
    this.value=''; this.textContent=''; this.className=''; this.isConnected=true;
    this.classList={toggle(){}};
  }
  append(...nodes) { this.children.push(...nodes); }
  prepend(...nodes) { this.children.unshift(...nodes); }
  add(node) { this.append(node); }
  setAttribute(k,v) { this.attrs[k]=String(v); }
  replaceChildren(...nodes) { this.children=nodes; }
  showModal() { assert.ok(!this.open); this.open=true; }
  close() { this.open=false; }
  click() { this.onclick(); }
  focus() {}
  all() { return [this,...this.children.flatMap(n=>n.all())]; }
  find(cls) { return this.all().filter(n=>n.className.split(' ').includes(cls)); }
  querySelectorAll(tag) { return this.all().filter(n=>n.tag===tag); }
  remove() {}
  text() { return this.all().map(n=>n.textContent).join(' '); }
}
const profileDialog = new TestNode('dialog'), attributeDialog = new TestNode('dialog');
const document = {
  createElement:tag=>new TestNode(tag),
  getElementById:id=>({profileDialog,attributeDialog})[id]
};
function Option(text,value) { this.value=value; }
squadPortrait=(profile,red,keeper)=>Object.assign(new TestNode('canvas'),{red,keeper});
const sample = upgradeProfile({name:'Test <b>7</b>', num:7, main:'ST', subs:['CAM'],
  ratings:{...buildRatings(),speed:150,defense:100}, traits:['poacher','quickSlide','trap'], moves:{sprint:'spin'}});
const original = JSON.stringify(sample);
assert.deepEqual(STAT_ROWS.map(r=>r[0]).sort(),[...RATINGS].sort());
assert.equal(PLAYER_CATEGORIES.length,7);
assert.deepEqual(PLAYER_CATEGORIES.flatMap(g=>g.traits).sort(),Object.keys(TRAITS).sort());
assert.deepEqual(Object.keys(statHelp).sort(),[...RATINGS].sort());
assert.deepEqual(Object.keys(traitHelp).sort(),Object.keys(TRAITS).sort());
for(const [kind,keys] of [['stat',RATINGS],['trait',Object.keys(TRAITS)]]) {
  for(const key of keys) {
    const info=helpButton(kind,key,()=>sample);
    assert.equal(info.type,'button');
    info.click();
    assert.ok(attributeDialog.open);
    assert.ok(attributeDialog.children[1].textContent.length>80,key);
    assert.ok(!/NaN|undefined|Infinity/.test(attributeDialog.text()), key);
    if(key==='poacher') assert.ok(attributeDialog.text().includes(tuningPercent(TUNE.traits.poacher-1)));
    attributeDialog.find('scoutClose')[0].click();
    assert.ok(!attributeDialog.open);
  }
}
for(const [role,speed] of [['ST','150'],['CAM','150 → 145.5'],['GK','150 → 135']]) {
  let assigned=false;
  showPlayer(sample,role,true,'Assign',()=>assigned=true);
  assert.ok(profileDialog.open);
  assert.ok(profileDialog.text().includes(sample.name));
  assert.ok(profileDialog.text().includes('Roulette'));
  assert.equal(profileDialog.querySelectorAll('canvas')[0].keeper,role==='GK');
  const grid=profileDialog.find('scoutStat');
  assert.equal(grid.length,17);
  const speedRow=grid.find(row=>row.children[0].textContent==='Speed');
  assert.equal(speedRow.children[1].textContent,speed);
  speedRow.click();
  assert.ok(attributeDialog.text().includes(attributes(adjusted(sample,role)).sprint.toFixed(2)));
  attributeDialog.find('scoutClose')[0].click();
  assert.ok(!attributeDialog.open && profileDialog.open);
  profileDialog.find('scoutTraits')[0].children[0].click();
  assert.ok(attributeDialog.open && attributeDialog.text().includes('Equipped'));
  attributeDialog.close();
  profileDialog.find('scoutBack')[0].click();
  assert.ok(!assigned && !profileDialog.open);
}
assert.equal(original,JSON.stringify(sample));
for (const red of [true,false]) {
  const parts = {}, root=new TestNode('div');
  const selects=[new TestNode('role'),new TestNode('sort')];
  root.querySelectorAll=()=>selects;
  root.querySelector=k=>parts[k]??=new TestNode(k);
  let changes=0;
  const search=squadBrowser(root,{pool:[sample],slots:[{position:'ST',lane:0,row:0},{position:'GK',lane:0,row:1}],
    numbers:[7,null],index:1,red, assign(numbers,i){changes++;assert.equal(i,1);assert.deepEqual(numbers,[null,7]);}});
  parts['.seeStarter'].click();
  assert.ok(profileDialog.text().includes('Average Joe'));
  assert.equal(profileDialog.find('scoutAssign').length,0);
  profileDialog.find('scoutBack')[0].click();
  search.value='#7'; search.oninput();
  parts['.dirRows'].find('viewProfile')[0].click();
  assert.equal(profileDialog.querySelectorAll('canvas')[0].red,red);
  assert.equal(changes,0);
  assert.equal(search.value,'#7');
  assert.match(profileDialog.text(),/Swap into GK/);
  profileDialog.find('scoutAssign')[0].click();
  assert.equal(changes,1);
  assert.ok(!profileDialog.open);
  parts['.seeStarter'].click();
  assert.ok(profileDialog.text().includes(sample.name));
  profileDialog.find('scoutStat')[0].click();
  closePlayerDetails();
  assert.ok(!profileDialog.open && !attributeDialog.open);
}
// An imported roster can store its traits in any order. Render each once,
// under its category, and retain the original ordering for data round trips.
const every = {...sample, traits:Object.keys(TRAITS).reverse()};
const saved = JSON.stringify(every);
showPlayer(every,'GK',false);
assert.match(profileDialog.find('scoutStrip')[0].text(),/Adaptability.*100%/);
assert.doesNotMatch(profileDialog.text(),/→/);
const bundles=profileDialog.find('scoutCategory');
assert.equal(bundles.length,PLAYER_CATEGORIES.length);
PLAYER_CATEGORIES.forEach((group,i)=>{
  const box=bundles[i];
  assert.equal(box.children[0].textContent,group.name);
  assert.deepEqual(box.find('scoutStat').map(row=>row.children[0].textContent),group.stats.map(row=>row[1]));
  assert.deepEqual(box.find('scoutTraits')[0].children.map(b=>b.textContent),group.traits.map(k=>TRAITS[k][0]));
});
assert.equal(JSON.stringify(every),saved);
profileDialog.close();
console.log('Seven categories, 17 stats, 34 traits, nested help, full-strength previews and both team pickers passed.');
