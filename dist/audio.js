// Original procedural stadium audio and soundtrack. No external media or network requests.
const StadiumAudio = (() => {
  const defaults={master:80,effects:75,crowd:65,music:40,commentary:80,subtitles:true,voice:'',style:'stadium',frequency:'constant',soundtrack:'anime',matchMusic:false};
  let settings={...defaults}; try {Object.assign(settings,JSON.parse(localStorage.getItem('strikeflow-audio-v1')||'{}'));}catch{}
  for(const k of ['master','effects','crowd','music','commentary']) settings[k]=Number.isFinite(+settings[k])?Math.max(0,Math.min(100,+settings[k])):defaults[k];
  let ctx,master,fx,crowd,music,bed,noise,mode='',next=0,beat=0,lastFrame=0,match=null,last={},lastSpeech=-100,priority=0,captionUntil=0,duckUntil=0,active=false, speechToken=0, speaking=false, pending=null, observed={}, recent=[];
  const now=()=>ctx?.currentTime||0, random=a=>a[Math.floor(Math.random()*a.length)];
  function gain(v,to){const n=ctx.createGain();n.gain.value=v;n.connect(to);return n;}
  function filter(type,f,to,q=.7){const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;n.Q.value=q;n.connect(to);return n;}
  function ramp(n,v,t=.15){n.gain.setTargetAtTime(v,now(),t);}
  function init(c){if(ctx)return;ctx=c;const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-15;limiter.ratio.value=5;limiter.connect(ctx.destination);master=gain(0,limiter);fx=gain(0,master);crowd=gain(0,master);music=gain(0,master);
    noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    bed=gain(0,crowd);for(const [f,q,v] of [[280,.65,.65],[760,.8,.48],[1700,.65,.2]]){const g=gain(v,bed),b=filter('bandpass',f,g,q),s=ctx.createBufferSource();s.buffer=noise;s.loop=true;s.playbackRate.value=.85+Math.random()*.3;s.connect(b);s.start(0,Math.random()*3);}
    apply();}
  function apply(){if(!ctx)return;ramp(master,active?settings.master/100:0);ramp(fx,settings.effects/100);ramp(crowd,settings.crowd/100);ramp(music,settings.music/100);}
  function tone(f,end,d,v,to=fx,at=now(),type='sine',attack=.008){if(!ctx||v<=0)return;const o=ctx.createOscillator(),g=gain(0,to);o.type=type;o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(Math.max(15,end),at+d);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(v,at+Math.min(attack,d*.4));g.gain.exponentialRampToValueAtTime(.0001,at+d);o.connect(g);o.start(at);o.stop(at+d+.02);o.onended=()=>{o.disconnect();g.disconnect();};}
  function hiss(d,v,f,to=fx,at=now(),q=.7,attack=.012){if(!ctx||v<=0)return;const s=ctx.createBufferSource(),g=gain(0,to),b=filter('bandpass',f,g,q);s.buffer=noise;s.connect(b);g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(v,at+Math.min(attack,d*.4));g.gain.exponentialRampToValueAtTime(.0001,at+d);s.start(at,Math.random()*Math.max(0,4.8-d),d);s.onended=()=>{s.disconnect();b.disconnect();g.disconnect();};}
  function cheer(v=1){hiss(2.8,.55*v,850,crowd,now(),.65,.25);hiss(2.4,.32*v,1800,crowd,now(),.8,.18);for(let i=0;i<5;i++)tone(440+Math.random()*320,350+Math.random()*250,.45+Math.random()*.6,.012*v,crowd,now()+i*.14,'triangle',.08);}
  function whistle(end=false){for(let i=0;i<(end?3:1);i++){const t=now()+i*.24;tone(2450,2380,.17,.055,fx,t);tone(2920,2810,.17,.027,fx,t);hiss(.18,.035,3100,fx,t,2);}}
  function effect(name){if(!ctx||!active)return;const t=now();if(t-(last['fx'+name]??-10)<(name==='dribble'?.09:.035))return;last['fx'+name]=t;
    if(settings.style==='arcade'&&!['goal','start','end','whistle','post','save'].includes(name))return false;
    switch(name){case 'pass':case 'dribble':case 'shot':case 'power':case 'flow':{const hard=['shot','power','flow'].includes(name),v=hard?.25:name==='pass'?.13:.045;tone(hard?145:110,42,hard?.15:.075,v);hiss(hard?.14:.07,v*.65,hard?950:650);break;}
      case 'tackle':hiss(.25,.21,520);tone(95,38,.12,.12);break;
      case 'dash':case 'rainbow':hiss(.18,.09,1100);break;
      case 'foot':hiss(.065,.037,460);tone(82,39,.055,.025);break;
      case 'post':tone(780,740,.55,.15);tone(1320,1290,.35,.06);break;
      case 'save':hiss(.19,.18,650);tone(105,43,.13,.12);cheer(.35);break;
      case 'goal':hiss(.22,.12,480);cheer(1);break;
      case 'start':case 'whistle':whistle();break;case 'end':whistle(true);break;
      case 'tap':case 'select':tone(440,520,.065,.045);break;
      case 'charge':case 'ready':case 'driveOn':tone(name==='ready'?840:380,name==='ready'?840:490,.09,.035);break;
    }return true;}
  function cancel(){speechToken++;speaking=false;pending=null;try{globalThis.speechSynthesis?.cancel();}catch{}priority=0;duckUntil=0;const el=document.getElementById('audioCaption');if(el)el.hidden=true;}
  function pick(a){const fresh=a.filter(x=>!recent.includes(x));const x=random(fresh.length?fresh:a);recent.push(x);if(recent.length>12)recent.shift();return x;}
  function say(text,p=1){if(!active||!settings.commentary||!settings.master||!text)return;const t=now();if(speaking&&t>captionUntil+2)speaking=false;
    if(speaking&&p<4){if(p>=2&&(!pending||p>=pending.p))pending={text,p,expires:t+3};return;}
    if(speaking&&p<priority)return;if(!speaking&&p<3&&t-lastSpeech<.65)return;
    const token=++speechToken;pending=null;lastSpeech=t;priority=p;speaking=true;captionUntil=t+Math.max(2,text.length/17);duckUntil=captionUntil;const el=document.getElementById('audioCaption');if(el){el.textContent=text;el.hidden=!settings.subtitles;}
    try{const s=globalThis.speechSynthesis;if(!s||!globalThis.SpeechSynthesisUtterance){speaking=false;return;}s.cancel();const u=new SpeechSynthesisUtterance(text);const voices=s.getVoices();u.voice=voices.find(v=>v.voiceURI===settings.voice)||voices.find(v=>v.lang==='en-GB'&&v.localService)||voices.find(v=>v.lang.startsWith('en')&&v.localService)||null;u.lang=u.voice?.lang||'en-GB';u.volume=settings.master*settings.commentary/10000;u.rate=p>=3?1.12:1.06;u.pitch=p>=3?1.07:.96;u.onend=u.onerror=()=>{if(token===speechToken){speaking=false;priority=0;duckUntil=now();lastSpeech=now();}};s.speak(u);}catch{speaking=false;}}
  function team(i){return i===1?'Red':'Blue';}
  function player(p){return String(p?.name||'').slice(0,40).replace(/[^\p{L}\p{N} .'-]/gu,'');}
  function follow(g,t){const o=g.owner, prev=observed.owner, side=g.side, z=g.ball.z, L=g.pitch.length/2, progress=o?o.z*(o.team?-1:1)/L:0;
    if(o&&observed.side!==undefined&&o.team!==observed.side) {observed.turnovers=(observed.turnovers||0)+1;event('turnover',g,{player:o});}
    if(o&&o!==prev&&prev&&prev.team===o.team)observed.passes=(observed.passes||0)+1;
    if(o&&o!==prev)observed.ownerAt=t;
    observed.owner=o; if(o)observed.side=o.team;
    if(speaking||pending||g.scoreTime>0||g.setPiece||g.done||t-lastSpeech<(settings.frequency==='constant'?1.3:settings.frequency==='quiet'?10:3.2))return;
    const n=player(o), a=team(o?.team??side), score=g.score, late=g.clock<g.duration*.22;
    let choices;
    if(o&&progress>.68)choices=[`${n} in a dangerous area.`,`${a} are getting close to goal.`,`${n} looking for an opening.`, 'Can they find the final ball?'];
    else if(o&&progress<-.45)choices=[`${n} has it deep in their own half.`,`${a} looking to build from the back.`, 'They have room to play out from here.'];
    else if(o&&Math.abs(o.x)>g.pitch.width*.32)choices=[`${n} out on the flank.`,`${a} have space out wide.`];
    else if(o)choices=[`${n} in possession.`,`${a} looking to move forward.`,`${n} surveying the options.`, 'Looking for a way through midfield.'];
    else if(g.shot?.kind==='pass')choices=['The ball is on its way.','Looking for a teammate.'];
    else if(!o)choices=['The ball is loose.','Both sides looking to get there first.'];
    if(late&&t-(observed.scoreAt??-100)>20){observed.scoreAt=t;choices=score[0]===score[1]?['Time is running down and the scores are level.']: [`${team(score[0]>score[1]?0:1)} lead as we approach the closing stages.`];}
    say(pick(choices),1);
  }
  const lines={shot:['He goes for goal!','A chance to strike!','He tries his luck!','Can he find the finish?'],save:['A fine save by the goalkeeper!','The keeper gets there!','Excellent goalkeeping.'],post:['Off the woodwork!','So close! The frame of the goal saves them.'],corner:['A corner kick.','A chance to deliver from the corner.'],throw:['It will be a throw-in.'],goalKick:['The goalkeeper will restart play.'],penalty:['The referee points to the spot!'],indirect:['An indirect free kick.'],free:['A free kick has been awarded.'],offside:['The flag is up. Offside.'],foul:['The referee has seen a foul.'],turnover:['They win possession back.','A good interception.']};
  function event(kind,g,detail={}){if(!active||mode!=='game'||g?.practice)return;const t=now();if(kind!=='goal'&&kind!=='end'&&t-(last[kind]??-100)<(kind==='shot'?4:kind==='turnover'?12:1))return;last[kind]=t;const name=player(detail.player);if(kind==='goal'){const score=g.score;const scoring=g.scored;const lead=score[0]===score[1]?'They are level!':scoring!==undefined&&score[scoring]<score[1-scoring]?'They pull one back!':Math.abs(score[0]-score[1])===1?'That could be a crucial goal!':'They extend the advantage!';say(random(['It is in!','What a finish!','Goal!'])+' '+(name&&detail.player?.team===scoring?name+'! ':'')+lead+' '+score[0]+' to '+score[1]+'.',4);}
    else if(kind==='end')say('There is the final whistle. '+g.score[0]+' to '+g.score[1]+'.',5);
    else if(kind==='start')say(random(['We are underway.','The referee gets us started.','Everything is ready. Let us see how this one unfolds.']),2);
    else if(kind==='penaltyResult')say(detail.result==='Goal'?'He converts the penalty!':detail.result==='Saved'?'The goalkeeper saves the penalty!':'He cannot convert the penalty.',4);
    else if(kind==='turnover')say(name?name+' wins it back.':pick(lines.turnover),2);
    else if(kind==='pass')say(name?name+' moves it on.':'They move the ball on.',1);
    else if(lines[kind])say((kind==='shot'&&name?name+'. ':'')+pick(lines[kind]),['save','post','penalty','shot'].includes(kind)?3:2);}
  const hz=n=>440*Math.pow(2,(n-69)/12);
  function classicSoundtrack(){if(!ctx)return;const t=now();if(next<t-.2)next=t+.04;while(next<t+.15){const bar=Math.floor(beat/16)%4,step=beat%16,root=[45,41,48,43][bar],chord=[0,3,7,12];if(step%4===0){tone(105,38,.18,.15,music,next);tone(hz(root),hz(root),.24,.075,music,next,'triangle');}if(step%8===4)hiss(.13,.11,1700,music,next);if(step%2===0)hiss(.055,.055,6500,music,next);if([0,3,6,10,12,14].includes(step)){const f=hz(root+24+chord[(step+bar)%4]);tone(f,f,.23,.035,music,next,'triangle',.025);}if(step===0)for(const n of chord.slice(0,3))tone(hz(root+12+n),hz(root+12+n),1.7,.018,music,next,'sine',.18);beat++;next+=.137;}}
  // Original sports-anime score: minor-key ostinatos, cinematic strings, synth bass and percussion.
  function soundtrack(){if(settings.soundtrack==='classic'){classicSoundtrack();return;}const t=now();if(next<t-.2)next=t+.03;while(next<t+.15){const step=beat%16,bar=Math.floor(beat/16)%32,section=Math.floor(bar/8),root=[40,36,43,38,40,36,45,35][bar%8],minor=[0,3,7],major=[0,4,7],chord=[0,4,7].includes(bar%8)?minor:major,lead=[76,79,83,81,79,74,76,71,72,76,79,83,81,78,76,74];const at=next;
    if(step===0||step===8){for(const n of chord){const f=hz(root+24+n);tone(f,f,.84,.022,music,at,'triangle',.13);tone(f*1.003,f*1.003,.84,.009,music,at,'sawtooth',.15);}}
    if([0,3,6,8,10,14].includes(step)){const f=hz(root+(step===14?12:0));tone(f,f,.16,.09,music,at,'triangle');tone(f,f,.12,.018,music,at,'sawtooth');}
    if(step%4===0||section>=2&&step===14)tone(115,37,.19,.19,music,at);
    if(step===4||step===12){hiss(.16,.13,1900,music,at);tone(185,90,.11,.055,music,at,'triangle');}
    if(step%2===0||section>=2)hiss(.045,.032,7300,music,at);
    if(section!==0&&[0,2,5,7,8,11,14].includes(step)){const n=lead[(step+bar*3)%lead.length],f=hz(n);tone(f,f,.24,.032,music,at,'triangle',.018);tone(f*2,f*2,.17,.009,music,at,'sine');}
    if(section===0||section===3){const f=hz(root+24+chord[step%3]+(step%4===3?12:0));tone(f,f,.11,.028,music,at,'triangle');}
    if(step===15&&bar%8===7)hiss(.45,.08,3500,music,at,.5,.15);
    beat++;next+=60/148/4;}}
  function update(c,on,scene,g){if(!c)return;init(c);const t=now();const enabled=on&&!document.hidden;if(active!==enabled){active=enabled;apply();if(!active)cancel();}if(mode!==scene||match!==g){if(!(mode==='game'&&(scene==='end'||scene==='career')&&g?.done))cancel();mode=scene;match=g;last={};observed={};recent=[];lastSpeech=-100;next=t+.03;if(scene==='game'&&g&&!g.practice&&g.time<2)event('start',g);}
    if(!active)return;if(t-lastFrame<.045)return;lastFrame=t;const playing=scene==='game'&&g,menu=['home','career','players','setup','duel','controls'].includes(scene);const danger=playing&&!g.practice?Math.min(1,Math.abs(g.ball.z)/(g.pitch.length/2)):0;const scale=playing?g.practice?.08:g.size===11?1:.65:0;ramp(bed,scale*(.22+.20*danger),.45);const musicOn=menu||(playing&&settings.matchMusic);ramp(music,musicOn?settings.music/100*(playing?.45:1)*(t<duckUntil?.28:1):0,.2);if(musicOn&&settings.music)soundtrack();if(playing&&g.me&&Math.hypot(g.me.vx||0,g.me.vz||0)>1.5&&t-(last.foot??-1)>.32){last.foot=t;effect('foot');}if(playing&&!g.practice){if(!speaking&&pending){const q=pending;pending=null;if(q.expires>t)say(q.text,q.p);}follow(g,t);}const el=document.getElementById('audioCaption');if(el&&t>captionUntil)el.hidden=true;}
  function bind(){const panel=document.getElementById('audioSettings');if(!panel)return;for(const k of Object.keys(defaults)){const el=panel.querySelector('[data-audio="'+k+'"]');if(!el)continue;if(typeof defaults[k]==='boolean')el.checked=settings[k];else el.value=settings[k];el.addEventListener('input',()=>{settings[k]=typeof defaults[k]==='boolean'?el.checked:typeof defaults[k]==='number'?+el.value:el.value;try{localStorage.setItem('strikeflow-audio-v1',JSON.stringify(settings));}catch{}apply();if(k==='commentary'||k==='master')cancel();});}const voices=()=>{const el=panel.querySelector('[data-audio="voice"]');if(!el)return;el.replaceChildren(new Option('Automatic English voice',''));for(const v of globalThis.speechSynthesis?.getVoices()||[])if(v.lang.startsWith('en'))el.add(new Option(v.name+(v.localService?'':' (online)'),v.voiceURI));el.value=settings.voice;};voices();globalThis.speechSynthesis?.addEventListener('voiceschanged',voices);panel.querySelector('#audioPreview').onclick=()=>{unlock();if(audio){init(audio);active=soundOn;apply();lastSpeech=-100;say('Welcome to Strikeflow. The atmosphere is building, and we are ready for kickoff.',4);}};}
  return {init,update,effect,event,bind,cancel,settings,get output(){return fx;}};
})();
