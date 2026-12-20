// Node 22+. Two game clients, real WebSockets + Python or BroadcastChannel.
// Test direct signaling with an ordered channel double in place of browser ICE.
// DOM, canvas, audio and mouse capture are stubbed. Also run draft-ui.html.
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const {makeDOM} = require('./lineup-editor.cjs');
const root = path.join(__dirname,'..');
const html = fs.readFileSync(path.join(root,'dist','index.html'),'utf8');
const players = Array.from({length:30},(_,i)=>({
  name:'Pick '+(i+1),num:i+1,main:['ST','CB','GK','CM','LW'][i%5],skin:0,hair:1,boots:2,
  ratings:{tec:150,speed:75,dribble:90,strength:100,finesse:90}
}));
function rtcPair(route) {
  const channels = [0,1].map(side=>({
    label:'strikeflow18',ordered:true,bufferedAmount:0,readyState:'connecting',
    send(data){ setImmediate(()=>channels[1-side].onmessage?.({data})) },
    close(){ this.readyState='closed'; setImmediate(()=>channels[1-side].onclose?.()) },
  }));
  function desc(type){
    const fp = Array(32).fill(type==='offer'?'11':'22').join(':');
    return {type,sdp:'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=fingerprint:sha-256 '+
      fp+'\r\na=candidate:1 1 udp 2122260223 127.0.0.1 4000 typ host\r\n'};
  }
  return class {
    constructor({iceServers}){
      this.iceGatheringState='complete';
      assert.equal(iceServers.length,route==='wifi'?0:route==='turn'?2:1);
      if(route!=='wifi')assert.ok(iceServers[0].urls.startsWith('stun:'));
      if(route==='turn')assert.equal(iceServers[1].credential,'test-only');
    }
    createDataChannel(label,opts){assert.equal(label,channels[0].label);assert.equal(opts.ordered,true);return channels[0]}
    createOffer(){return desc('offer')}
    createAnswer(){return desc('answer')}
    setLocalDescription(d){this.localDescription=d}
    setRemoteDescription(d){
      assert.equal(d.sdp,desc(d.type).sdp);
      if(d.type==='offer') this.ondatachannel({channel:channels[1]});
      else setImmediate(()=>channels.forEach(c=>{ c.readyState='open';c.onopen() }));
    }
    close(){}
  }
}
function client(list, connection=WebSocket, rtc=null) {
  const ctx=vm.createContext({require,assert,console,performance,atob,btoa,WebSocket:connection,BroadcastChannel,RTCPeerConnection:rtc,crypto:require('node:crypto').webcrypto,
    setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,TextEncoder,TextDecoder,ArrayBuffer,Uint8Array,DataView,
    markup:html.split('<script')[0],storage:{'strikeflow-players-v1':JSON.stringify({players:list})}});
  const run=js=>vm.runInContext(js,ctx);
  run('('+makeDOM.toString()+')(markup,storage)');
  for(const [,name] of html.matchAll(/<script src="(.*?)"/g)) {
    let src=fs.readFileSync(path.join(root,'dist',name),'utf8');
    if(name==='lobby.js')src=src.replace('    open,\n    close,','    inspect(){return room}, open,\n    close,');
    vm.runInContext(src,ctx,{filename:name});
    if(name==='render.js')run("squadPortrait=()=>document.createElement('canvas')");
  }
  run("renderer.draw=sound=unlock=captureMouse=()=>{};act('duel')");
  return {run,click:id=>run("$('#"+id+"').click()"),
    value:(id,v)=>run("$('#"+id+"').value="+JSON.stringify(v)),
    state:()=>JSON.parse(run("JSON.stringify(duel.inspect()?.draftState || null)")),
    status:()=>run("$('#netStatus')?.textContent")};
}
const delay = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function wait(fn,clients) {
  for(let n=0;n<300;n++){
    if(fn())return;
    await delay(10);
  }
  throw Error('Timeout '+fn+'  '+clients.map(x=>x.status()+' '+x.run("duel.inspect()?.phase")).join('/'));
}
async function play(mode,route='relay') {
  const peer=route!=='relay', type=route==='turn'?'direct':route;
  const helper=!peer && spawn(process.env.PYTHON || (process.platform==='win32'?'python':'python3'),
    ['-B','-I','relay/host.py','--local'],{cwd:root,stdio:['ignore','pipe','inherit']});
  const seats=[];
  try {
    let log='';
    if(helper){
      helper.stdout.on('data',chunk=>log+=chunk);
      await wait(()=>/HOSTLOCAL33\|.+\n/.test(log),seats);
    }
    let key=log.trim().split('\n').at(-1).trim();
    const full = mode==='roster';
    // Also test HOST18 to NET33 parsing. Only the tunnel endpoint is mapped to localhost.
    const [,port,h,g]=key.split('|');
    const socket=full && !peer ? class extends WebSocket {
      constructor(url) {
        assert.equal(url,'wss://local-draft-test.trycloudflare.com/draft');
        super('ws://127.0.0.1:'+port+'/draft');
      }
    } : WebSocket;
    if (full && !peer) key=['HOST18','local-draft-test.trycloudflare.com',h,g].join('|');
    const rtc=rtcPair(route);
    const b=client(full ? require('../Master-Roster.json').players : players,socket,rtc), r=client([],socket,rtc);
    seats.push(b,r);
    b.run("$('#route').change('relay');$('#netMode').change('draft');$('#draftCap').change('12');$('#draftBudget').change('200')");
    b.run("$('#route').change('"+type+"')");
    assert.equal(b.run("$('#netMode').value"),'draft');
    assert.equal(b.run("$('#draftLobbyGuide').hidden"),false);
    assert.ok(b.run("$('#draftInstructions .draftExample')"));
    assert.equal(b.run("$('#hostKey').hidden"),peer);
    if(route==='turn')for(const c of seats){
      c.value('turnURL','turns:example.test:443?transport=tcp');
      c.value('turnUser','test');
      c.value('turnPass','test-only');
    }
    if(full)b.run("$('#draftCap').change('15');$('#draftBudget').change('100')");
    b.value('relayKey',key);
    b.click('hostGame');
    await wait(()=>b.run("!!$('#netOut')"),seats);
    const invite=b.run("$('#netOut').value");
    assert.ok(invite.startsWith(type==='local'?'TAB18-':peer?'SF18-':full?'NET33|':'NETLOCAL33|'));
    r.value('offerIn',invite);
    r.run("$('#offerIn').oninput({target:$('#offerIn')})");
    assert.equal(r.run("$('#route').value"),type);
    r.click('joinGame');
    if(peer){
      await wait(()=>r.run("!!$('#netOut')"),seats);
      b.value('answerIn',r.run("$('#netOut').value"));
      b.click('netConnect');
    }
    await wait(()=>seats.every(c=>c.run("!!$('#netPrint')")),seats);
    assert.equal(b.run("$('#netPrint').textContent"),r.run("$('#netPrint').textContent"));
    b.run("$('#verified').checked=true;$('#verified').onchange()");
    b.click('share');
    await wait(()=>seats.every(c=>c.state()),seats);
    const act = async (op,amount) => {
      const initial=b.state(), c=seats[initial.turn];
      assert.equal(c.run("$('#draftTurn').textContent"),'Your turn');
      assert.match(seats[1-initial.turn].run("$('#draftTurn').textContent"),/^Waiting for /);
      if(amount!=null) {
        c.value('draftAmount',String(amount));
        c.run("$('#draftAmount').oninput()");
        assert.ok(c.run("$('#draftPreview').textContent").includes('$'+(initial.money[initial.turn]-amount)+' left'));
      }
      c.click('draft-'+op);
      await wait(()=>seats.every(c=>c.state()?.rev===initial.rev+1),seats);
      assert.deepEqual(b.state(),r.state());
    };
    assert.equal(b.state().turn,1);
    if(mode==='invalid') {
      // Bypass the UI and try to call the guest's toss using Blue's authenticated seat.
      if(peer)b.run("duel.inspect().dc.send(JSON.stringify({t:'auction',data:{op:'heads',rev:0}}))");
      else b.run("duel.inspect().dc.draft({op:'heads',rev:0})");
      await wait(()=>seats.every(c=>!c.run('duel.inspect()')),seats);
      return;
    }
    const call=peer?'tails':'heads';
    b.click('draftHelp');
    assert.ok(b.run("$('#draftPanel .draftExample')"));
    await act(call);
    assert.ok(b.run("$('#draftPanel .draftExample')"));
    b.click('draftHelp');
    assert.equal(b.run("$('#draftPanel').hidden"),true);
    assert.equal(b.state().turn,Number(b.state().face===call));
    await act(b.state().turn?'second':'first');
    assert.equal(b.state().turn,0);
    assert.equal(b.run("$('#draft-pass')"),null);
    const opening=b.state();
    b.click('draft-plus5');
    b.click('draft-plus1');
    assert.equal(b.run("$('#draftAmount').value"),'6');
    b.click('draft-max');
    assert.equal(Number(b.run("$('#draftAmount').value")),opening.money[0]);
    assert.ok(b.run("$('#draftPreview').textContent.includes('cannot raise')"));
    b.click('draft-min');
    assert.equal(b.run("$('#draftAmount').value"),'0');
    assert.deepEqual(opening,b.state()); // Adjusting the amount never bids.
    b.value('draftAmount','201');
    b.click('draft-bid');
    assert.ok(b.status().includes('whole amount'));
    if(mode==='overbid'){
      b.run("duel.inspect().dc.send(JSON.stringify({t:'auction',data:{op:'bid',rev:2,amount:201}}))");
      await wait(()=>seats.every(c=>!c.run('duel.inspect()')),seats);
      return;
    }
    if(full){
      assert.equal(b.state().remaining,require('../Master-Roster.json').players.length);
      await act('give',100);
      assert.deepEqual(b.state().money,[0,100]);
      assert.equal(b.state().teams[1].length,1);
    } else {
      await act('bid',0);
      await act('raise',3);
      await act('pass');
      assert.deepEqual(r.state().money,[200,197]);
      assert.equal(r.state().turn,1);
      await act('give',5);
      await act('return',8);
      assert.ok(r.run("$('#draftPrompt').textContent.includes('Blue pays $8')"));
      await act('accept');
      assert.deepEqual(r.state().money,[192,197]);
      for (const c of seats) {
        assert.ok(c.run("$('#draftResult').textContent.includes('Blue paid $8 to give')"));
        c.click('draftLog');
        assert.equal(c.run("$('#draftPanel').querySelectorAll('.draftRecord').length"),2);
        assert.ok(c.run("$('#draftPanel .blue span').textContent.includes('$8 to give')"));
        assert.ok(c.run("$('#draftPanel .red span').textContent.includes('$3 to keep')"));
        c.click('draftLog');
      }
      if(mode==='disconnect'){
        r.run('duel.close()');
        await wait(()=>b.status()?.includes('disconnected'),seats);
        assert.equal(b.run('duel.inspect()'),null);
        return;
      }
      if(mode==='broke'){
        await act('bid',192);
        await act('pass');
        assert.equal(b.state().stage,'allocate');
        await act('gift');
        await act('take');
      }
    }
    for(let n=0; n<70 && b.state().stage!=='done'; n++){
      const m=b.state();
      if(m.stage==='bonus')await act(full||m.turn===0?'buy':'stop');
      else if(m.stage==='allocate')await act('gift');
      else if(m.stage==='open')await act('bid',0);
      else await act('pass');
    }
    const m=b.state();
    assert.equal(m.stage,'done');
    assert.deepEqual(m.teams.map(t=>t.length),full?[11,15]:[mode==='broke'?11:12,11]);
    if(full)assert.deepEqual(m.money,[0,80]);
    else if(mode!=='broke')assert.deepEqual(m.money,[182,197]);
    for(const c of seats) {
      c.click('draft-finish');
      assert.equal(c.run("$('#draftRecap').querySelectorAll('.draftRecord').length"),m.history.length);
      for(const i of [0,1]){
        const color=i?'red':'blue';
        const totals=c.run("$('#draftRecap ."+color+" span').textContent");
        assert.ok(totals.includes('$'+(m.limits[i]-11)*m.cost+' in slots'));
        assert.equal(totals.match(/\d+/g).reduce((a,n)=>a+Number(n),0),m.cost*20-m.money[i]);
      }
      assert.equal(c.run("$('#netPicks .dirFooter button').hidden"),true);
      c.run("$('#netShape').change('4-4-2')");
    }
    r.click('netReady');
    await wait(()=>!b.run("$('#netReady').disabled"),seats);
    r.click('netReady');
    await wait(()=>r.run("duel.inspect().phase==='pick'"),seats);
    b.run("$('#gameLevel').change('2')");
    await wait(()=>r.run('duel.inspect().level===2'),seats);
    r.click('netReady');
    await wait(()=>!b.run("$('#netReady').disabled"),seats);
    b.click('netReady');
    await wait(()=>seats.every(c=>c.run("duel.inspect()?.phase==='play'")),seats);
    for(const c of seats) {
      for(const i of [0,1]){
        const team=JSON.parse(c.run('JSON.stringify(game.players.filter(p=>p.team==='+i+').map(p=>p.profile.num))'));
        assert.equal(new Set(team).size,11);
        assert.ok(team.every(n=>m.teams[i].includes(n)));
      }
    }
    b.run('duel.update(1000,0.01)');
    await wait(()=>r.run('game?.seq > 0'),seats);
    console.log('Verified '+route+' draft through 11v11 kickoff with '+mode+' rules.');
  } finally {
    for(const c of seats)c.run('duel.close()');
    if(helper)helper.kill();
  }
}
(async()=>{
  const small=client(players.slice(0,21));
  small.run("$('#netMode').change('draft');$('#draftCap').change('11')");
  assert.equal(small.run("$('#hostGame').disabled"),true);
  assert.ok(small.run("$('#draftCount').textContent.includes('Add 1 more')"));
  await play('bonus','local');
  await play('bonus','wifi');
  await play('broke','direct');
  await play('bonus','turn');
  await play('invalid','local');
  await play('disconnect','local');
  await play('overbid','wifi');
  if (require('../Master-Roster.json').players.length>=30) await play('roster','local');
  await play('bonus');
  await play('broke');
  if (require('../Master-Roster.json').players.length>=30) await play('roster');
  await play('disconnect');
  await play('invalid');
  console.log('Roster shortage, disconnect and wrong-seat rejection passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
