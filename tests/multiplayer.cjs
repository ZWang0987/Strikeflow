// Two independent copies of the real lobby/guest implementation. Replace
// transport and DOM only. No connection or browser storage required.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(require('node:path').join(__dirname,name),'utf8');
function seat(host,level,size){
  const packets=[];
  const context=vm.createContext({require,console,atob,btoa,host,level,size,packets});
  for(const file of ['tuning','stats','match','render','squad','duel','lobby']){
    const js=read('../dist/'+file+'.js').replace('    open,\n    close,',
      '    begin(s){room=s;if(s.host)choose(s);}, accept(m,time){handle(room,m,time)}, open,\n    close,');
    vm.runInContext(js,context,{filename:file+'.js'});
  }
  vm.runInContext(read('flight.js'),context);
  vm.runInContext(`
    const window={addEventListener(){}}, nodes={},minutes=3;
    function $(id){return nodes[id]??={options:[],add(x){this.options.push(x)},replaceChildren(){},disabled:false}}
    function $$(query){return Object.values(nodes)}
    function Option(label,value){return {label,value}}
    function unlock(){} function selectScene(){} function sound(){} function squadBrowser(){}
    const renderer=v;renderer.draw=()=>{};
    let game;
    const ui=createDuel();
    ui.open();
    assert.equal($('#hostLevel').options.length,3);
    assert.equal(+$('#hostLevel').value,level);
    const room={host,level,size,local:true,revision:0,minutes,phase:'verify',until:Date.now()+10000,
      pool:[],dc:{readyState:'open',bufferedAmount:0,send(msg){packets.push(JSON.parse(msg))}}};
    ui.begin(room);
    function setOption(name,value){
      const target=$(name);target.value=value;
      target.onchange({target});
    }
    function accept(json,time){ui.accept(JSON.parse(json),time)}
  `,context);
  const run=js=>vm.runInContext(js,context);
  return {run,packets,accept:(p,t=10)=>run('accept('+JSON.stringify(JSON.stringify(p))+','+t+')')};
}
for(const size of [1,3,5,11]) for(const level of [0,1,2]){
  const blue=seat(true,level,size),red=seat(false,1,size);
  red.accept({t:'size',size,level,minutes:3,count:0});
  red.accept({t:'pick'});
  assert.equal(red.run("+$('#gameLevel').value"),level);
  assert.throws(()=>blue.accept({t:'suggest',level:9}));
  const other=(level+1)%3;
  red.run("setOption('#gameLevel',"+other+")");
  blue.accept(red.packets.shift());
  red.accept(blue.packets.shift());
  assert.equal(blue.run('room.level'),other);
  red.run("$('#netReady').onclick()");
  const stale=red.packets.shift();
  blue.run("setOption('#gameLevel',"+level+")");
  blue.accept(stale);
  assert.ok(blue.run("$('#netReady').disabled"));
  red.accept(blue.packets.shift());
  red.run("setOption('#gameMinutes',5)");
  blue.accept(red.packets.shift());
  red.accept(blue.packets.shift());
  red.run("$('#netReady').onclick()");
  blue.accept(red.packets.shift());
  blue.run("$('#netReady').onclick()");
  red.accept(blue.packets.shift());
  for(const client of [red,blue]){
    assert.equal(client.run('game.level'),level);
    assert.equal(client.run('game.ai.name'),['Rookie','Pro','Elite'][level]);
    assert.equal(client.run('game.duration'),300);
    assert.ok(client.run('game.multiplayer'));
  }
  // A 100 ms network delay must not move the charge indicator backward.
  // The host scores a 740 ms hold and sends the result back to the shooter.
  blue.run('game.setup(1)');
  red.accept(blue.run('snapshot(game,1)'));
  red.run('ui.edge("shoot",true,1000)');
  blue.accept(red.packets.shift(),1100);
  red.run('room.next=3000;ui.update(1740,0.01)');
  red.accept(blue.run('game.red.charge=0.60;snapshot(game,2)'));
  assert.ok(red.run('game.perfect && game.charge===0.74'));
  red.run('ui.edge("shoot",false,1740)');
  blue.accept(red.packets.shift(),1840);
  assert.ok(blue.run('game.shot.perfect && game.red.kickLabel==="PERFECT" && !game.kickLabel'));
  red.accept(blue.run('snapshot(game,3)'));
  assert.ok(red.run('game.shot.perfect && game.charge < 0 && game.kickLabel==="PERFECT" && game.kickColor===PERFECT_GOLD'));
  if (size!==5)continue;
  for(const client of [blue,red])client.run(`
    game.setup(1); game.wait=false;
    game.setBall(0,0,BALL);
    game.field[1].forEach((p,i)=>game.place(p,[0,0,15,23][i],[.5,-14,-22,15][i],Math.PI));
    game.owner=game.field[1][0]; if(!host)game.me=game.owner;
    game.owner.stats=attributes({...buildRatings(),vision:200,passAccuracy:200});
  `);
  red.run('v.resetLook(game);ui.edge("pass",true,1000)');
  const down=red.packets.shift();
  assert.equal(down.receiver,red.run('game.field[1][1].id'));
  blue.accept(down,1000);
  assert.ok(blue.run('game.red.passLock && !game.passLock'));
  red.run('game.adjustLead(80,-116);game.passLock.height=0');
  red.accept(blue.run('snapshot(game,4)'));
  const aim=red.run('game.passPlan().aim');
  assert.ok(aim.x<0&&aim.z< -20);
  red.run('ui.edge("pass",false,1500)');
  const release=red.packets.shift();
  assert.throws(()=>blue.accept({...release,lead:[0,0,100,100,4]}));
  assert.throws(()=>blue.accept({...release,lead:[...release.lead.slice(0,2),100,0,1]}));
  blue.accept(release,1500);
  assert.ok(blue.run('game.shot.lead && !game.red.passLock && game.ball.vy===0'));
  assert.equal(blue.run('game.shot.target.spread'),0);
  assert.ok(Math.hypot(blue.run('game.shot.target.x')-aim.x,blue.run('game.shot.target.z')-aim.z)<.002);
  red.accept(blue.run('snapshot(game,5)'));
  assert.equal(red.run('game.shot.target.spread'),0);
}
console.log('Multiplayer UI passed all sizes, difficulties, guest suggestions, stale Ready, kickoff, bounded lead packets, guest pass previews and gold timing with simulated latency.');
