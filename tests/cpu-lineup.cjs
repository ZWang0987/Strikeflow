// Exercise the solo setup, actual click handlers and kickoff code together.
// Optional argument: a local Strikeflow roster with at least 22 players.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const source = read('../dist/players.js'), main = read('../dist/main.js');
const context = vm.createContext({ console, require, lookupData: require.main === module && process.argv[2]
  ? fs.readFileSync(process.argv[2], 'utf8') : null });
for (const f of ['tuning','stats','squad','match','render','master'])
  vm.runInContext(read('../dist/'+f+'.js'),context,{filename:f+'.js'});
vm.runInContext(read('flight.js'),context);
const app = source.slice(source.indexOf('  function cleanSheets'), source.indexOf('  return {\n    open() {')) +
  source.slice(source.indexOf('  return {\n    open() {'));
const start = main.slice(main.indexOf('      game = new Match('), main.indexOf("      selectScene('game');",main.indexOf('      game = new Match(')));
vm.runInContext(`
const profiles = lookupData ? masterData(lookupData).players : Array.from({length:40},(_,i)=>upgradeProfile({
  num:i+1, name:'Test'+i, main:POSITIONS[i%POSITIONS.length], subs:['CM','CB'], skin:i%6,hair:3,boots:2,
  ratings:buildRatings(RATINGS.map((k,j)=>(i*13+j*17)%151+50)),traits:['quickSlide','wall'], moves:{move:'chop'}
}));
assert.ok(profiles.length>=22);
const nodes={}, elem=()=>({parentElement:{},dataset:{},children:[],textContent:'',setAttribute(){},append(...ns){this.children.push(...ns)},
  replaceChildren(){this.children=[]},querySelectorAll(){return this.children},focus(){},close(){}});
const $=id=>nodes[id]??=elem(),document={createElement:elem};
let picker,storage={},remapNumber;
function openDirectory(opts){ picker=opts; }
function boot() {
  let active=0, teams=[],editSide=0, sheets=cleanSheets(storage,profiles);
  const persist=()=>{storage=JSON.parse(JSON.stringify(sheets))};
  remapNumber=(old,num)=>{remap(old,num);persist()};
  ${app}
const renderer = v, sound=()=>{}, minutes=3;
let roster=boot(), size=11, level=2, training=false,drill='free',game;
const selectedShapes={11:'4-3-3'},rivalShape={value:'4-2-3-1'},rivalPlan={value:'defending'},myPlan={value:'attacking'};
function setup(cpu) {
  const drillMode=training && drill!=='free';
  roster.setup({size:drillMode?1:size,shape:training?null:selectedShapes[size],
    cpuShape:training||size!==11?null:rivalShape.value,training,hasOpponent:!training||drillMode,editingCPU:cpu,mode:drill});
}
function kickoff(){${start}
  assert.equal(game.multiplayer,false);
  assert.ok(!game.red);
  assert.equal(game.level,level);
  v.start(game);
}
const numbers=side=>roster.lineup(side).map(p=>p?.num??null);
function pick(slot,num) {
  $('#positions').children[slot].onclick();
  assert.equal(picker.red,true);
  assert.equal(picker.slots.length,numbers(1).length);
  return picker.assign(placeStarter(picker.numbers,slot,num),slot);
}
setup(false);
assert.ok(numbers(1).every(n=>n===null));
const original=numbers(0);
setup(true);
const [a,b]=profiles;
pick(0,a.num);assert.equal(numbers(1)[0],a.num);
assert.equal(picker.red,true);
pick(2,b.num);
pick(2,a.num);
assert.equal(numbers(1)[2],a.num);
assert.equal(numbers(1)[0],b.num);
const keep=profiles.find(p=>p.main==='GK');
if(keep && keep!==a && keep!==b)pick(10,keep.num);
const partial=numbers(1);
assert.deepEqual(numbers(0),original);
kickoff();
assert.deepEqual(game.shapes,['4-3-3','4-2-3-1']);
assert.deepEqual(game.plans,['attacking','defending']);
assert.ok(game.field[1][1].profile==null);
assert.equal(overall(game.field[1][1].ratings),50);
assert.equal(game.field[1][2].num,a.num);
assert.equal(game.field[0][0].num,original[0]);
assert.equal(game.keep[1].num,partial[10]);
game.setup(1);
assert.equal(game.field[1][0].num,b.num);
setup(false);kickoff();assert.equal(game.field[1][2].num,a.num);
roster=boot();setup(false);
assert.deepEqual(numbers(1),partial);
rivalShape.value='3-4-3';setup(true);assert.ok(numbers(1).every(n=>n===null));
const shapes=Object.keys(TACTICS);
for (size of [1,3,5,11]){
  for(const shape of size===11?shapes:[null]){
    rivalShape.value=shape||'4-3-3'; setup(true);
    $('#fillXI').onclick();
    const blue=numbers(0), red=numbers(1);
    assert.equal(red.length,size);
    assert.ok(red.every(n=>n && !blue.includes(n)));
    assert.equal(new Set(red).size,size);
    for(level of [0,1,2]){
      kickoff();
      assert.equal(game.players.length,2*(size===1?2:size));
      const squad=roster.lineup(1);
      game.players.filter(p=>p.team).forEach((p,i)=>{
        if(size===1&&p.keeper){assert.equal(overall(p.ratings),50);return;}
        assert.equal(p.num,red[i]);
        assert.deepEqual(p.ratings,adjusted(squad[i],p.position));
        assert.deepEqual(p.profile.traits,squad[i].traits);
        assert.equal(chosen(p,'move'),squad[i].moves.move);
        assert.equal(p.name,squad[i].name);
      });
      game.wait=false;step(game,90);
      assert.ok(game.players.every(p=>Number.isFinite(p.x+p.z+p.vx+p.vz)));
    }
    setup(false);assert.deepEqual(numbers(1),red);assert.deepEqual(numbers(0),blue);
  }
}
roster=boot();
for(const shape of shapes){
  rivalShape.value=shape;setup(true);assert.ok(numbers(1).every(Boolean));
}
const blue=numbers(0);
$('#clearXI').onclick();assert.ok(numbers(1).every(n=>n==null));assert.deepEqual(numbers(0),blue);
pick(0,blue[0]); kickoff();assert.equal(game.field[1][0].num,game.me.num);
remapNumber(blue[0],null);roster=boot();setup(true);assert.equal(numbers(1)[0],null);
size=1;setup(true);const solo=numbers(1);
training=true;size=5;drill='attack';setup(true);pick(0,b.num);kickoff();
assert.equal(game.field[1][0].num,b.num);
drill='defend';setup(false);kickoff();assert.equal(game.field[1][0].num,b.num);
drill='free';setup(false);kickoff();assert.equal(game.field[1].length,0);assert.equal(numbers(1).length,0);
function refreshSetup(){setup(false)}
assert.equal(game.keep[1].name,'Average Joe');
$('#chooseKeeper').onclick();
assert.ok(picker.keeper && picker.pool.includes(a));
picker.assign([a.num]);
roster=boot();setup(false);kickoff();
assert.equal(game.keep[1].num,a.num);
assert.equal(game.keep[1].profile.name,a.name);
$('#openGoal').checked=true;$('#openGoal').onchange();kickoff();
assert.ok(!game.keep[1]);
drill='keeper';setup(false);kickoff();
assert.equal(game.me,game.keep[0]);
assert.equal(game.me.num,a.num);
assert.equal(game.owner.num,b.num);
$('#openGoal').checked=false;
drill='attack';setup(true);kickoff();assert.equal(game.keep[1].num,a.num);
$('#positions').children[0].onclick();assert.ok(!picker.pool.includes(a));
size=1;training=false;setup(true);assert.deepEqual(numbers(1),solo);
console.log('CPU assignments, swaps, empty slots, best fit, keeper, reload, drills, all sizes, formations and difficulties passed with',profiles.length,'players.');
`,context,{filename:'solo-lineups.js'});
