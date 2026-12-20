// Run "node tests/defense-benchmark.cjs" from the game folder. For an
// earlier build, pass its extracted folder as the first argument.
// This isolates an outfielder from the rest of the formation to compare
// roles with the same 240 situations. Counts are not a match prediction.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = process.argv[2] || path.join(__dirname,'..');
const ctx = vm.createContext({console,require,atob,btoa});
for (const file of ['dist/tuning.js','dist/stats.js','dist/match.js','dist/render.js','tests/flight.js']) {
  vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});
}
function measure() {
  const g=create(1,1,false), p=g.field[1][0], o=g.me;
  g.moveVector=()=>({x:0,z:1});
  g.burstFX=()=>{};
  const trials=240, results=[];
  for (const position of ['CB','CM','ST']) for (const defense of [50,100,200]) {
    const ratings={...buildRatings(),defense}, stats=attributes(ratings);
    let slides=0,pokes=0,slideWins=0,pokeWins=0,loose=0,fouls=0;
    const angles=randomSeed(837);
    for (let i=0;i<trials;i++) {
      Math.random=randomSeed(9284+113*i);
      g.setup(0);
      Object.assign(g,{time:0,wait:false,restart:null,freeze:0});
      const sprint=i%2;
      if (sprint) input.held.add('sprint');
      else input.held.delete('sprint');
      // Start behind, level or in front. Alternate the side and carrier pace.
      const z=(i%3===0?-1.4:i%3===1?0.4:3)+angles()*.95;
      const x=(i%4>=2?-1:1)*(.17+angles()*1.7);
      Object.assign(o,{x:0,z:0,step:angles()*6.28,run:1,vz:sprint?8:5,inv:0});
      g.setBall(.15,.68,BALL);
      Object.assign(p,{x,z,vz:z>1.7?-4:6.7,position,stats,ratings});
      for (let f=0;f<190;f++) {
        g.time+=.01;
        const m=p.move;
        g.updatePlayers(.01);
        if (p.move && p.move!==m) {
          if (p.move.type==='slide') slides++;
          else if (p.move.type==='poke') pokes++;
        }
        if (g.restart) {fouls++;break;}
        // A successful challenge includes knocking the ball free. Separate
        // fouls and pickups after a loose touch from the tackle count.
        if (g.owner!==o) {
          if (p.move?.type==='slide') slideWins++;
          else pokeWins++;
          break;
        }
        g.updateBall(.01);
        if (g.owner!==o) {loose++;break;}
      }
    }
    results.push({position,defense,trials,slides,slideWins,pokes,pokeWins,
      dispossessed:slideWins+pokeWins,loose,fouls});
  }
  console.table(results);
}
vm.runInContext('('+measure.toString()+')()',ctx);
