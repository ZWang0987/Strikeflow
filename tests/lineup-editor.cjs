// Run with Node 22+. Load the same classic scripts and lineup templates as
// the game. Emulate DOM primitives, graphics and audio only. relay.cjs also
// exercises these two seats over a real encrypted loopback connection.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const read = f => fs.readFileSync(path.join(__dirname,'..','dist',f),'utf8');
const html = read('index.html');
const sources = [...html.matchAll(/<script src="(.*?)"/g)].map(([,name])=>[name,read(name)]);
function makeDOM(markup,storage) {
  class Element {
    constructor(tag) {
      this.tag=tag; this.children=[]; this.attrs={}; this.dataset={};
      this.style={setProperty(){}}; this.className=this.value=this.textContent='';
      this.scrollTop=0; this.disabled=this.open=false;
      const classes=new Set();
      this.classList={toggle:(k,v)=>v?classes.add(k):classes.delete(k),
        add:k=>classes.add(k),remove:k=>classes.delete(k)};
    }
    append(...items) {
      for (const el of items) {
        if (typeof el==='string') { this.textContent+=el; continue; }
        el.parentNode=this;
        this.children.push(el);
        if (this.tag==='select' && this.children.length===1) this.value=el.value;
      }
    }
    prepend(node){node.parentNode=this;this.children.unshift(node)}
    add(el){this.append(el)}
    get options(){return this.children}
    get firstChild(){return this.children[0]}
    get parentElement(){return this.parentNode}
    get isConnected(){return this===document || !!this.parentNode?.isConnected}
    remove(){this.parentNode.children=this.parentNode.children.filter(n=>n!==this);this.parentNode=null}
    replaceChildren(...items){for(const c of this.children)c.parentNode=null;this.children=[];this.append(...items)}
    cloneNode(){const c=new Element(this.tag);c.dataset={...this.dataset};return c}
    setAttribute(k,v){
      this.attrs[k]=String(v);
      if(k==='id'||k==='value')this[k]=v;
      if(k==='class')this.className=v;
      if(k.startsWith('data-'))this.dataset[k.slice(5)]=v;
    }
    // Only static markup from the game templates is parsed here.
    set innerHTML(text) {
      this.replaceChildren();
      const stack=[this];
      for(const match of text.matchAll(/<([^>]+)>|([^<]+)/g)){
        const parent=stack.at(-1),tag=match[1];
        if(!tag){parent.textContent+=match[2].trim();continue}
        if(tag.startsWith('!'))continue;
        if(tag.startsWith('/')){if(stack.length>1)stack.pop();continue}
        const el=new Element(tag.split(/[\s/]/)[0]);
        for(const [,k,v] of tag.matchAll(/([\w-]+)="([^"]*)"/g))el.setAttribute(k,v);
        parent.append(el);
        if(!tag.endsWith('/')&&!['input','img','meta','link','br','hr','source'].includes(el.tag))stack.push(el);
      }
    }
    matches(q) {
      if(q.indexOf("[")>0) return this.tag===q.slice(0,q.indexOf("[")) && this.matches(q.slice(q.indexOf("[")));
      if(q[0]==='#')return this.id===q.slice(1);
      if(q[0]==='.')return this.className.split(' ').includes(q.slice(1));
      if(q[0]==='['){
        const [k,v]=q.slice(1,-1).replaceAll('"','').split('=');
        return Object.hasOwn(this.attrs,k) && (v==null || this.attrs[k]===v);
      }
      return q===this.tag;
    }
    descendants(){return this.children.flatMap(el=>[el,...el.descendants()])}
    querySelectorAll(q){
      return q.split(',').flatMap(selector=>selector.trim().split(/\s+/).reduce(
        (nodes,part)=>nodes.flatMap(el=>el.descendants().filter(c=>c.matches(part))),[this]));
    }
    querySelector(q){return this.querySelectorAll(q)[0]||null}
    getElementById(id){return this.querySelector('#'+id)}
    click(){assert.ok(this.isConnected && !this.disabled,'Unavailable control '+(this.id||this.textContent));this.onclick({target:this})}
    change(value){assert.ok(!this.disabled);this.value=value;this.onchange({target:this})}
    showModal(){assert.ok(!this.open);this.open=true}
    close(){this.open=false}
    focus(){document.activeElement=this}
    blur(){document.activeElement=null}
    addEventListener(){}
    getContext(){return new Proxy({},{get:()=>()=>({addColorStop(){}})})}
  }
  const document = new Element('document');
  document.innerHTML=markup;
  document.body=document.querySelector('body');
  document.documentElement=document.querySelector('html');
  document.createElement=k=>new Element(k);
  document.fonts={ready:{then(){}}};
  const window=globalThis;
  Object.assign(window,{document,window,Image:class{},addEventListener(){},requestAnimationFrame(){},
    innerWidth:1360,innerHeight:800,devicePixelRatio:1,navigator:{},
    localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v},
    Option:class extends Element{constructor(label,value){super('option');this.textContent=label;this.value=value}}});
}
function client(storage={},host=false) {
  const ctx=vm.createContext({require,assert,console,performance,host,storage,markup:html.split('<script')[0],atob,btoa});
  const run=js=>vm.runInContext(js,ctx);
  run('('+makeDOM.toString()+')(markup,storage)');
  for(const [name,src] of sources){
    // Expose the two existing boundaries after connection and verification.
    const code=name==='lobby.js'?src.replace('    open,\n    close,',
      '    begin(s){room=s;if(s.host)choose(s)}, accept(m){handle(room,m,100)}, open,\n    close,'):src;
    vm.runInContext(code,ctx,{filename:name});
    if(name==="render.js")run("squadPortrait=()=>document.createElement('canvas')");
  }
  run(`
    sound=unlock=captureMouse=()=>{};
    squadPortrait=()=>document.createElement('canvas');
    renderer.draw=()=>{};
    const board=()=>$('#directoryDialog').open ? $('#directoryBody') : $('#netPicks');
    const spots=()=>board().querySelectorAll('.pitchMap button');
    const shirts=()=>spots().map(b=>Number(b.title.match(/#(\\d+)/)?.[1])||null);
    const slot=i=>spots()[i].click();
    const tool=name=>board().querySelectorAll('.sheetTools button').find(b=>b.textContent===name).click();
    function pick(num,viaView=false) {
      const search=board().querySelector('input');
      search.value='#'+num;
      search.oninput();
      const rows=board().querySelectorAll('.scoutRow');
      assert.equal(rows.length,1);
      rows[0].children[Number(viaView)].click();
      if (viaView) $('#profileDialog .scoutAssign').click();
    }
    function drag(a,b){
      const event={dataTransfer:{setData(){}},preventDefault(){}};
      const targets=spots();
      targets[a].ondragstart(event);targets[b].ondragover(event);
      targets[b].ondrop(event);targets[a].ondragend(event);
    }
    const order=side=>roster.lineup(side).map(p=>p?.num??null);
    const inGame=side=>game.players.filter(p=>p.team===side).map(p=>p.profile?.num??null);
    const opening=i=>$('#positions').children[i].click();
    const preview=shape=>$('.sheetFormation').change(shape);
    const packets=[];
    const session={host,level:1,size:11,local:true,revision:0,minutes:3,phase:'verify',
      until:Date.now()+60000,pool:[],dc:{readyState:'open',bufferedAmount:0,send(t){packets.push(JSON.parse(t))}}};
    function online(players){
      act('duel');session.pool=roomRoster(players);duel.begin(session);
    }
  `);
  return {run,accept:p=>run('duel.accept('+JSON.stringify(p)+')'),
    take:()=>JSON.parse(run('JSON.stringify(packets.shift())'))};
}
// Exercise stock upgrades, two-way swaps, reload and reset using the actual menu.
{
  const old = {burst:'KeyE',curlR:'KeyR',swap:'KeyF',jump:'Space',guide:'KeyI'};
  const prefs = {'strikeflow-v1':JSON.stringify({bindings:old})};
  const first = client(prefs);
  first.run(`
    assert.equal(lookup('KeyI'),'guide');
    assert.equal(lookup('KeyQ'),'curlL');
    assert.equal(lookup('KeyE'),'curlR');
    assert.equal(lookup('KeyR'),'tackle');
    assert.equal(lookup('KeyF'),'jump');
    assert.equal(lookup('Space'),'dribble');
    assert.equal(lookup('Tab'),'swap');
    act('controls');
    const remap=(key,code)=>{
      $('#bindings').children[Object.keys(defaults).indexOf(key)].children[0].click();
      bind(code);
    };
    remap('dribble','KeyR');
    remap('curlR','Mouse3');
    remap('swap','KeyF');
    assert.equal(lookup('Tab'),'jump');
    assert.deepEqual(boundActions('Space'),[]);
    assert.deepEqual(boundActions('KeyR'),['dribble','tackle']);
    assert.equal(lookup('Mouse3'),'curlR');
  `);
  client(prefs).run(`
    assert.equal(lookup('KeyF'),'swap');
    assert.equal(lookup('Tab'),'jump');
    assert.deepEqual(boundActions('Space'),[]);
    assert.deepEqual(boundActions('KeyR'),['dribble','tackle']);
    assert.equal(lookup('Mouse3'),'curlR');
    act('controls');$('#reset').click();
    assert.deepEqual(bindings,defaults);
  `);
  // Migrate v42 stock keys once. Rebinding to the old pair must persist.
  const v42={'strikeflow-v1':JSON.stringify({bindings:{jump:'Space',dribble:'KeyF',tackle:'KeyR',guide:'KeyI'}})};
  client(v42).run(`
    assert.equal(lookup('KeyF'),'jump');
    assert.equal(lookup('Space'),'dribble');
    assert.equal(lookup('KeyI'),'guide');
    act('controls');listening='jump';bind('Space');
  `);
  client(v42).run(`
    assert.equal(lookup('Space'),'jump');
    assert.equal(lookup('KeyF'),'dribble');
    assert.equal(lookup('KeyI'),'guide');
  `);
  for (const [jump,dribble] of [['KeyJ','KeyF'],['Space','Mouse4'],['KeyU','KeyI']]) {
    const custom=client({'strikeflow-v1':JSON.stringify({bindings:{jump,dribble,tackle:'KeyR'}})});
    assert.equal(custom.run('bindings.jump'),jump);
    assert.equal(custom.run('bindings.dribble'),dribble);
  }
  for (const prior of [
    {burst:'Space',curlR:'KeyE',reset:'KeyR',swap:'KeyF'},
    {...old,burst:'KeyV',swap:'KeyZ',curlR:'KeyJ'},
    {...old,guide:'Tab'}
  ]) {
    const c=client({'strikeflow-v1':JSON.stringify({bindings:prior})});
    c.run('assert.equal(new Set(Object.values(bindings)).size,Object.keys(defaults).length)');
    if (!prior.jump) c.run('assert.deepEqual(bindings, defaults)');
    if (prior.burst==='KeyV') c.run("assert.equal(lookup('KeyV'),'dribble');assert.equal(lookup('KeyZ'),'swap');assert.equal(lookup('KeyJ'),'curlR')");
    if (prior.guide==='Tab') c.run("assert.equal(lookup('Tab'),'guide')");
  }
  console.log('Control upgrades, shared and independent rebinding, reload and reset passed.');
}
// Shared bindings may be assigned in either order, split again, and use mouse
// buttons. Conflicting unrelated actions still swap without losing a shortcut.
{
  const prefs = {};
  const c = client(prefs);
  c.run(`
    act('controls');
    const remap=(key,code)=>{
      $('#bindings').children[Object.keys(defaults).indexOf(key)].children[0].click();
      bind(code);
    };
    const legal=()=>{
      for(const k in bindings) {
        assert.equal(typeof bindings[k],'string');
        assert.ok(canBind(k,bindings[k]));
      }
    };
    remap('tackle','Space');
    assert.equal(bindings.dribble,'Space');assert.equal(bindings.tackle,'Space');
    assert.ok($('#bindings').children[Object.keys(defaults).indexOf('tackle')].children[0].textContent.includes('Shared'));
    legal();
    // Splitting a shared pair onto an occupied key preserves the other member.
    remap('dribble','KeyF');
    assert.equal(bindings.tackle,'Space');assert.equal(bindings.dribble,'KeyF');
    assert.notEqual(bindings.jump,'Space');legal();
    remap('tackle','KeyF');
    remap('shoot','KeyF'); // The shared pair moves together to the old shoot button.
    assert.deepEqual(boundActions('Mouse0'),['dribble','tackle']);
    assert.equal(bindings.shoot,'KeyF');legal();
    remap('dribble','Mouse4');remap('tackle','Mouse4');
    legal();assert.deepEqual(boundActions('Mouse4'),['dribble','tackle']);
  `);
  const reloaded=client(prefs);
  reloaded.run(`
    assert.deepEqual(boundActions('Mouse4'),['dribble','tackle']);
    act('controls');$('#reset').click();assert.deepEqual(bindings,defaults);
  `);
  for(const code of ['Space','KeyR','Mouse4','ControlLeft']) {
    const c=client({'strikeflow-v1':JSON.stringify({aerialKeys:true,bindings:{dribble:code,tackle:code}})});
    c.run(`
      const key = ${JSON.stringify(code)};
      assert.deepEqual(boundActions(key),['dribble','tackle']);
      // The real Match action implementation and browser dispatch share input.
      function fresh(practice=false,drill='free',n=11) {
        input.held.clear();
        game=new Match(practice,input,renderer,sound,n,1,drill);
        scene='game';renderer.start(game);game.wait=false;
      }
      const tap=(key,at)=>{press(key,at);release(key,at+20)};
      fresh();
      const p=game.me;
      press(key,1000);
      assert.equal(p.move.type,chosen(p,'stand'));
      assert.ok(input.held.has('dribble')&&!input.held.has('tackle'));
      release(key,1020);
      assert.equal(game.tapMove.held,false);
      tap(key,1100);
      assert.equal(p.move.type,chosen(p,'double'));
      assert.equal(input.held.size,0);
      fresh();press(key,2000);
      game.time+=TUNE.skills.holdTime+.01;game.updateSkills(.01);
      assert.equal(game.me.move.type,chosen(game.me,'hold'));release(key,2500);
      // Losing possession during the key hold must release dribble, never
      // convert that same physical press into a defensive move.
      fresh();press(key,3000);
      game.owner=game.field[1][0];
      press(key,3010); // extra mouse/key down
      assert.deepEqual([...input.held],['dribble']);
      release(key,3030);
      assert.equal(input.held.size,0);
      assert.equal(game.tapMove.held,false);
      game.setup(1);tap(key,3100);
      assert.equal(game.me.move.type,'poke');
      // Acquiring possession while holding tackle cannot start a dribble.
      game.setup(1);press(key,4000);
      game.owner=game.me;press(key,4020);
      assert.deepEqual([...input.held],['tackle']);
      release(key,4030);assert.equal(input.held.size,0);
      assert.equal(game.me.move.type,'poke');
      game.setup(1);
      press(bindings.up,5000);press(bindings.sprint,5001);
      tap(key,5010);assert.equal(game.me.move.type,'slide');
      assert.ok(game.me.slideRest>0);
      release(bindings.up,5020);release(bindings.sprint,5020);
      game.me.cool=0;game.me.move=null;
      press(bindings.up,5100);press(bindings.sprint,5101);
      tap(key,5110);assert.equal(game.me.move,null); // Existing slide cooldown
      release(bindings.up,5120);release(bindings.sprint,5120);
      game.setup(0);press(bindings.up,5200);press(bindings.sprint,5201);
      tap(key,5210);assert.equal(game.me.move.type,chosen(game.me,'sprint'));
      release(bindings.up,5220);release(bindings.sprint,5220);
      game.setup(0);game.playerLock=true;game.owner=game.field[0][1];tap(key,6000);
      assert.equal(game.me.move,null); // Teammate possession
      game.owner=null;tap(key,6100);assert.equal(game.me.move.type,'poke');
      fresh(false,'free',11);game.setup(1);game.me=game.keep[0];tap(key,7000);
      assert.ok(game.me.dive>0);
      fresh(true,'keeper',1);tap(key,7100);
      assert.ok(game.me.dive>0);
      fresh(true,'free',1);tap(key,7200);
      assert.equal(game.me.move.type,chosen(game.me,'stand'));
      assert.equal(input.held.size,0);
    `);
  }
  console.log('Shared key dispatch passed across keyboard, mouse, training, keeper, hold/double tap, turnovers, sprint, slide rest and conflicts.');
}
const pool = Array.from({length:36},(_,i)=>({name:'Test'+(i+1),num:i+1,skin:1,hair:0,boots:1,
  main:['ST','LW','CM','CB','GK','LB','RB'][i%7],subs:['CDM'],traits:i%3?[]:['adaptability'],
  ratings:{dribble:70,tec:80,strength:90,finesse:90,speed:60+i}}));
function offline() {
  const storage={'strikeflow-players-v1':JSON.stringify({players:pool,active:0,sheets:{}})};
  const solo=client(storage);
  solo.run(`
    size=11;act('match');$('#clearXI').click();opening(0);
    const initial=order(0);
    for(let n=1;n<=11;n++)pick(n,n===3);
    assert.ok($('#directoryDialog').open);
    assert.deepEqual(order(0),initial);
    assert.deepEqual(shirts(),Array.from({length:11},(_,i)=>i+1));
    const before=shirts();
    for(const f of Object.keys(TACTICS)){
      preview(f);
      assert.equal(shirts()[10],11);
      assert.deepEqual([...shirts()].sort(),[...before].sort());
    }
    preview('4-3-3');assert.deepEqual(shirts(),before);
    preview('4-4-2');slot(0);tool('Move / Swap');slot(1);
    const swapped=shirts();drag(7,8);assert.equal(shirts()[7],swapped[8]);
    tool('Undo');assert.deepEqual(shirts(),swapped);
    slot(2);pick(16,true);slot(3);pick(17);
    const finalBlue=shirts();
    $('#applyLineup').click();
    assert.ok(!$('#directoryDialog').open);
    assert.equal(myShape.value,'4-4-2');
    assert.deepEqual(order(0),finalBlue);
    opening(1);preview('5-3-2');tool('Best fit');$('#cancelLineup').click();
    assert.equal(myShape.value,'4-4-2');assert.deepEqual(order(0),finalBlue);
    $('#editCPU').click();opening(0);
    preview('3-5-2');pick(21);pick(22);slot(10);pick(23);
    const finalRed=shirts();
    $('#applyLineup').click();assert.equal(rivalShape.value,'3-5-2');
    assert.deepEqual(order(1),finalRed);assert.deepEqual(order(0),finalBlue);
    act('start');assert.deepEqual(game.shapes,['4-4-2','3-5-2']);
    assert.deepEqual(inGame(0),finalBlue);assert.deepEqual(inGame(1),finalRed);
  `);
  const reloaded=client(storage);
  reloaded.run(`
    size=11;act('match');assert.equal(myShape.value,'4-4-2');assert.equal(rivalShape.value,'3-5-2');
    assert.equal(order(0)[2],16);assert.equal(order(1)[10],23);
    myShape.change('4-3-3');assert.ok(order(0).every(n=>n==null));
    for(size of [3,5]){
      refreshSetup();$('#clearXI').click();opening(0);
      assert.equal($('.sheetFormation'),null);pick(1);pick(2);
      slot(0);tool('Move / Swap');slot(2);
      $('#applyLineup').click();assert.equal(order(0)[2],1);assert.equal(order(0)[1],2);
    }
    size=1;refreshSetup();opening(0);pick(2);
    assert.ok(!$('#directoryDialog').open);assert.equal(order(0)[0],2);
  `);
  console.log('Lineup editor passed all formations, swaps, drag, undo, multi-pick, viewer, cancel, save, reload, CPU and kickoff.');
}
module.exports={client,pool,offline,makeDOM};
if(require.main===module)offline();

// Supply an encrypted transport in relay.cjs. The default runs the same
// handlers in two isolated contexts without requiring the Python host.
async function onlineEditing(players=pool,transfer=async (_blueToRed,packet)=>packet) {
  const prefs=code=>({'strikeflow-v1':JSON.stringify({aerialKeys:true,bindings:{dribble:code,tackle:code}})});
  const blue=client(prefs('Space'),true), red=client(prefs('Mouse4'));
  const send=async(from,to,packet=from.take())=>to.accept(await transfer(from===blue,packet));
  blue.run('online('+JSON.stringify(players)+')');
  red.run('online([])');
  await send(blue,red,{t:'size',size:11,minutes:3,level:1,count:players.length});
  for(let i=0;i<players.length;i+=8)
    await send(blue,red,{t:'pool',list:players.slice(i,i+8)});
  await send(blue,red,{t:'pick'});
  for(const seat of [blue,red]) seat.run(`
    assert.equal($('#netShape').options.length,8);
    assert.equal(spots().length,11);
    const seq=host?0:12;
    for(let i=1;i<=11;i++)pick(seq+i,i===4);
    const firstXI=shirts();
    $('#netPlan').change(host?'attacking':'defending');
    $('#netShape').change(host?'4-2-3-1':'3-5-2');
    assert.equal(shirts()[10],seq+11);
    assert.deepEqual([...shirts()].sort(),[...firstXI].sort());
    slot(0);tool('Move / Swap');slot(3);
    const beforeDrag=shirts();
    drag(7,8);assert.equal(shirts()[8],beforeDrag[7]);
    tool('Undo');assert.deepEqual(shirts(),beforeDrag);
    slot(2);pick(24+Number(host),true);
    slot(3);pick(26+Number(host));
    assert.deepEqual(shirts(),session.pick.numbers);
  `);
  red.run("$('#netReady').click();assert.equal($('#netReady').textContent,'Edit lineup');assert.ok($('#netShape').disabled)");
  await send(red,blue);
  blue.run("assert.equal(session.red.shape,'3-5-2');assert.ok(!$('#netReady').disabled)");
  red.run("$('#netReady').click();assert.ok($('#netShape').disabled)");
  await send(red,blue);
  blue.run("assert.ok($('#netReady').disabled && !session.red)");
  await send(blue,red);
  red.run(`
    assert.ok(!$('#netShape').disabled);
    assert.equal(shirts()[2],24);
    $('#netShape').change('5-3-2');slot(4);pick(33);drag(1,2);
    assert.equal(shirts()[10],23);
    $('#netReady').click();
  `);
  await send(red,blue);
  // Blue can continue editing independently until kickoff.
  blue.run("$('#netShape').change('3-4-3');slot(0);pick(32);assert.equal(session.red.shape,'5-3-2')");
  const final=[blue,red].map(seat=>JSON.parse(seat.run('JSON.stringify(shirts())')));
  blue.run("$('#netReady').click()");
  await send(blue,red);
  for(const seat of [blue,red]) {
    assert.deepEqual(JSON.parse(seat.run('JSON.stringify([inGame(0),inGame(1)])')),final);
    seat.run(`
      assert.equal(session.phase,'play');
      assert.deepEqual(game.shapes,['3-4-3','5-3-2']);
      assert.deepEqual(game.plans,['attacking','defending']);
      assert.equal(game.me.team,host?0:1);
      for(const team of [0,1]){
        const actual=game.players.filter(p=>p.team===team);
        const expected=squadSlots(11,game.shapes[team]);
        assert.deepEqual(actual.map(p=>p.position),expected.map(s=>s.position));
        actual.forEach((p,i)=>assert.deepEqual(p.ratings,adjusted(p.profile,expected[i].position)));
      }
    `);
  }
  await send(blue,red,JSON.parse(blue.run('game.wait=false;game.tick(.01);JSON.stringify(snapshot(game,1))')));
  red.run("assert.equal(game.me.team,1);assert.equal(game.keep[1].num,23)");
  // Use the actual keyboard dispatch and lobby handlers for direct choices
  // and cycling. The same test runs over the encrypted sockets in relay.cjs.
  let seq=1;
  async function refresh(){
    await send(blue,red,JSON.parse(blue.run('JSON.stringify(snapshot(game,'+(++seq)+'))')));
  }
  // The host and guest can independently map the pair to different keys.
  // Assert the actual network intent, then the host's authoritative move.
  blue.run("game.setup(0);press('Space',1100);assert.equal(game.me.move.type,chosen(game.me,'stand'));release('Space',1120);game.setup(1);press('Space',1130);assert.equal(game.me.move.type,'poke');release('Space',1140);game.setup(1)");
  await refresh();
  red.run("assert.deepEqual(boundActions('Mouse4'),['dribble','tackle']);press('Mouse4',1200)");
  let edge=red.take();
  assert.equal(edge.key,'dribble');assert.equal(edge.down,true);
  await send(red,blue,edge);
  blue.run("assert.equal(game.red.me.move.type,chosen(game.red.me,'stand'));game.owner=game.me");
  await refresh();
  red.run("release('Mouse4',1220);assert.equal(input.held.size,0)");
  edge=red.take();assert.equal(edge.key,'dribble');assert.equal(edge.down,false);
  await send(red,blue,edge);
  blue.run("assert.equal(game.red.tapMove.held,false);assert.equal(game.red.keys.held.size,0);game.setup(0)");
  await refresh();
  red.run("press('Mouse4',1300);release('Mouse4',1320)");
  edge=red.take();assert.equal(edge.key,'tackle');assert.equal(edge.down,true);
  await send(red,blue,edge);await send(red,blue);
  blue.run("assert.equal(game.red.me.move.type,'poke');game.setup(0)");
  await refresh();
  red.run("press('KeyW',1400);press('ShiftLeft',1401);press('Mouse4',1410);release('Mouse4',1430);release('ShiftLeft',1440);release('KeyW',1441)");
  for(let i=0;i<6;i++)await send(red,blue);
  blue.run("assert.equal(game.red.me.move.type,'slide');assert.equal(game.red.keys.held.size,0);game.setup(1)");
  await refresh();
  // A stale guest possession frame must not turn a dribble into a tackle.
  blue.run("game.setup(0)");
  red.run("press('Mouse4',1500);release('Mouse4',1520)");
  edge=red.take();assert.equal(edge.key,'dribble');
  await send(red,blue,edge);await send(red,blue);
  blue.run("assert.equal(game.red.me.move,null);assert.equal(game.red.keys.held.size,0)");
  console.log('Host and guest shared keys passed, including defensive slide, turnover release and stale possession validation.');
  blue.run("game.award('free',1,5,-L+21);game.restartPlay()");
  await refresh();
  red.run("assert.ok(game.canChooseTaker());press('Digit0',3000)");
  const choice=red.take();
  assert.equal(choice.key,'taker');
  await send(red,blue,choice);
  await refresh();
  for (const seat of [blue,red]) seat.run("assert.equal(game.setPiece.taker.slot,9);assert.equal(game.owner,game.setPiece.taker)");
  red.run("press('Tab',3050)");
  await send(red,blue);
  await refresh();
  red.run("assert.equal(game.me.slot,0)");
  blue.run("game.setup(0);game.phase='et2';game.endPeriod();press('Digit4',4000);assert.equal(game.me.slot,3)");
  await refresh();
  red.run("assert.ok(game.me.keeper && !game.canChooseTaker())");
  blue.run("game.pens.team=1;game.nextPenalty()");
  await refresh();
  red.run("press('Digit6',5000)");
  await send(red,blue);
  await refresh();
  red.run("assert.equal(game.me.slot,5);assert.equal(game.setPiece.taker,game.me)");
  blue.run("game.autoPiece(game.setPiece);for(let i=0;i<300 && game.penaltyFlight;i++)game.penaltyStep(.01);game.nextPenalty()");
  await refresh();
  red.run("assert.ok(!game.takerEligible(game.field[1][5]));press('Digit6',6000)");
  await send(red,blue);
  await send(red,blue,choice); // delayed free kick choice, stale piece ID
  blue.run("assert.notEqual(game.red.me.slot,5);assert.notEqual(game.red.me.slot,9)");
  await refresh();
  red.run("assert.notEqual(game.me.slot,5);assert.equal(game.pens.used[1],1<<5)");
  console.log('Multiplayer keyboard taker selection, used-player state and delayed guest inputs passed.');
  console.log('Two lineup editors passed shared roster selection, different formations, input swaps, Ready, reopening, kickoff and first match frame.');
}
module.exports.onlineEditing=onlineEditing;
if(require.main===module)onlineEditing().catch(err=>{console.error(err);process.exitCode=1});

// Smaller lobbies use the same editor with fixed shapes. Both teams still
// pick different players from a single host roster and agree at kickoff.
function smallOnline() {
  for (const n of [1,3,5]) {
    const blue=client({},true),red=client();
    const list=pool.slice(0,12);
    blue.run('session.size=size='+n+';online('+JSON.stringify(list)+')');
    red.run('session.size=size='+n+';online([])');
    red.accept({t:'size',size:n,level:1,minutes:3,count:list.length});
    for (let i=0;i<list.length;i+=8) red.accept({t:'pool',list:list.slice(i,i+8)});
    red.accept({t:'pick'});
    for (const seat of [blue,red]) seat.run(`
      assert.equal($('#netShape'),null);
      assert.equal(spots().length,size);
      pick(host?1:7);
      if (size>1) {
        pick(host?2:8);
        slot(0);tool('Move / Swap');slot(1);
        assert.equal(shirts()[0],host?2:8);
        drag(1,size-1);
        assert.equal(shirts()[size-1],host?1:7);
      }
    `);
    const final=[blue,red].map(seat=>JSON.parse(seat.run('JSON.stringify(shirts())')));
    red.run("$('#netReady').click()");blue.accept(red.take());
    blue.run("$('#netReady').click()");red.accept(blue.take());
    for (const seat of [blue,red]) {
      seat.run("assert.equal(session.phase,'play')");
      const assignments=seat.run('JSON.stringify([inGame(0).slice(0,size),inGame(1).slice(0,size)])');
      assert.deepEqual(JSON.parse(assignments),final);
    }
  }
  console.log('Both seats passed fixed-shape selection and kickoff for 1v1, 3v3 and 5v5.');
}
if(require.main===module)smallOnline();
