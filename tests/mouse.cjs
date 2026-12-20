// Exercise the actual browser event handlers with simulated lock transitions.
const assert = require('node:assert/strict'), vm = require('node:vm');
const src = require('node:fs').readFileSync('dist/main.js','utf8');
const part = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
for (const mode of ['solo','host','guest','local']) {
  const handlers={}, nodes={}, calls=[];
  const listen=(name,fn)=>{handlers[name]=fn};
  const env={
    scene:'game', listening:false, unlock(){}, $:id=>nodes[id]??={},
    window:{addEventListener:listen}, document:{addEventListener:listen,pointerLockElement:null},
    clamp:x=>x,field:{style:{},addEventListener:listen,requestPointerLock(){calls.push('capture')}},
    duel:{playing:mode!=='solo',local:mode==='local',guest:mode==='guest',releaseAll(){calls.push('clear')}},
    selectScene(x){env.scene=x}, renderer:{orbit(x){calls.push(x)}},game:{charge:-1},
    press(){calls.push('kick')},release(){}
  };
  vm.runInNewContext(part('const mousePrompt =','// Pause and release')+
    part('let skipClick =',"function loseFocus()")+
    part('function loseFocus()', "window.addEventListener('resize'"),env);
  const click=()=>handlers.mousedown({target:env.field,button:0,preventDefault(){}});
  click();
  handlers.pointerlockerror();
  assert.ok(nodes['#lockStatus'].textContent);
  click();
  assert.deepEqual(calls,['capture','capture']);
  env.document.pointerLockElement=env.field;
  handlers.pointerlockchange();
  assert.ok(nodes['#mousePrompt'].hidden);
  handlers.mousemove({movementX:31});
  click();
  assert.deepEqual(calls.slice(-2),[31,'kick']);
  const wheel=deltaY=>handlers.wheel({deltaY,deltaMode:0,preventDefault(){}});
  env.renderer.zoomBy=x=>calls.push('zoom'+x);
  env.game.adjustLead=(x,y)=>{if(!env.game.passLock)return false;calls.push([x,y]);return true;};
  env.game.passLock={height:-1};env.game.passHeld=.65;
  handlers.mousemove({movementX:8,movementY:-55});
  wheel(50);assert.equal(env.game.passLock.height,0);
  wheel(-30);assert.equal(env.game.passLock.height,1);
  assert.deepEqual(calls.at(-1),[8,-55]);
  env.game.passLock=null;
  handlers.mousemove({movementX:13});wheel(20);
  assert.deepEqual(calls.slice(-2),[13,'zoom20']);
  env.document.pointerLockElement=null;
  handlers.pointerlockchange();
  assert.equal(env.scene,'paused');
  env.scene='game';
  handlers.blur();
  assert.equal(env.scene,mode==='local'?'game':'paused');
}
console.log('Mouse capture, retry, look, click isolation, through-ball drag, height override, zoom, loss and blur passed for all four modes.');
