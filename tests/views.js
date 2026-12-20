// Exercise projection and clipping across a full orbit without a browser.
// This checks numeric draw arguments and state balance, not raster quality.
let depth = 0,
  draws = 0;
let calls = 0;
const noop = (...args) => {
  calls++;
  for (const x of args)
    if (typeof x === 'number' && !Number.isFinite(x)) throw Error('Nonfinite drawing coordinate');
};
const gradient = (...args) => {
  noop(...args);
  return { addColorStop: noop };
};
const c = new Proxy(
  {
    save() {
      depth++;
    },
    restore() {
      assert.ok(--depth >= 0);
    },
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    measureText(s) {
      return { width: String(s).length * 8 };
    },
  },
  { get: (target, k) => target[k] ?? noop }
);
Object.assign(v, { c, blocks: Array(8).fill({}) });
for (const n of [1, 3, 5, 11]) {
  const g = create(n, 1, false);
  const p = g.me;
  p.profile = upgradeProfile({
    name: 'Sprinter',
    num: 7,
    skin: 1,
    hair: 3,
    boots: 2,
    gear: Object.keys(GEAR),
    ratings: buildRatings(),
  });
  for (const zoom of [5, 13, v.maxZoom]) {
    for (let j = 0; j < Object.keys(MOVES).length; j++) {
      p.profile.style = HAIRSTYLES[j % HAIRSTYLES.length];
      p.x = j % 2 ? W - 0.5 : 0;
      p.z = j % 3 ? L - 1 : 0;
      g.ball.x = p.x;
      g.ball.z = p.z + 0.4;
      v.zoom = zoom;
      v.heading = (j * Math.PI) / 6;
      v.elevation = [0.22, 0.475, 0.78][j % 3];
      v.snap(g);
      g.skill(p, Object.keys(MOVES)[j], { x: 0, z: 1 });
      p.move.t = p.move.dur * 0.42;
      v.draw(g, 0.01);
      assert.equal(depth, 0);
      draws++;
    }
  }
}
for (const n of [3, 5, 11]) {
  const g = create(n, 1, false);
  g.wait = false;
  for (const k of g.keep) {
    g.me = k;
    g.multiplayer = !!k.team;
    g.owner = k;
    for (const p of g.field[k.team]) Object.assign(p, g.keeperSupport(p, k));
    Object.assign(g.ball, { x: k.x, z: k.z, y: 1 });
    v.resetLook(g);
    for (const zoom of [4.7, v.maxZoom]) {
      v.zoom = zoom;
      for (const phase of ['ground', 'loft', 'clear', 'dive']) {
        g.owner = phase === 'dive' ? null : k;
        k.dive = phase === 'dive' ? 0.25 : 0;
        k.diveDir = 1;
        k.hold = 8;
        g.passHeld = phase === 'loft' ? 0.4 : -1;
        g.charge = phase === 'clear' ? 0.5 : -1;
        v.snap(g);
        v.draw(g, 0.01);
        assert.equal(depth, 0);
        draws++;
      }
    }
  }
}
// Validate prompts, meter, marker, throw pose and each penalty role.
for (const n of [1,3,5,11]) {
  const g = create(n, 1, false);
  g.wait = false;
  for (const kind of ['free','indirect','throw','corner','penalty']) {
    for (const team of [0, 1]) {
      g.setup(0);
      g.award(kind, team, W - 0.55, face(team) * (L - 7));
      g.restartPlay();
      if (g.control) g.press(kind === 'penalty' ? 'shoot' : 'pass');
      g.tick(0.01);
      v.draw(g, 0.01);
      assert.equal(depth, 0);
      draws++;
    }
  }
  g.setup(0);
  g.phase = 'et2';
  g.endPeriod();
  for (const team of [0, 1]) {
    g.pens.team = team;
    g.nextPenalty();
    v.draw(g, 0.01);
    assert.equal(depth, 0);
    draws++;
  }
}
console.log(draws, 'camera and animation render checks passed.');

// Compare work at identical positions and angles, without relying on CPU speed.
function countDraws(mode) {
  const g = create(11, 1, false);
  v.quality = mode;
  v.fastMode = mode === 'fast';
  v.zoom = v.maxZoom;
  calls = 0;
  for (let i = 0; i < 12; i++) {
    v.heading = (i * Math.PI) / 6;
    v.snap(g);
    v.draw(g, 0.016);
  }
  assert.equal(depth, 0);
  return calls;
}
const full = countDraws('high'),
  fast = countDraws('fast');
assert.ok(fast < full);
console.log('Canvas operations over 12 full-pitch views', { full, fast });
const meter = Object.create(Renderer.prototype);
meter.resize = () => {};
meter.setQuality('auto');
for (let i = 0; i < 120; i++) meter.monitor(1 / 60);
assert.equal(meter.fastMode, false);
for (let i = 0; i < 60; i++) meter.monitor(1 / 30);
assert.equal(meter.fastMode, true);
// Dive, catch, windup, ID tags, every haircut, both orientations and detail levels.
for (const mode of ['free','keeper','attack','defend']) {
  const g = new Match(true,input,v,()=>{},11,1,mode,[],null,null,3,'balanced',
    {trainingKeeper:{enabled:true},squad:[]});
  v.start(g);
  const p=g.me;
  for (const [j,style] of HAIRSTYLES.entries()) {
    p.profile=upgradeProfile({name:'Keeper',num:8,skin:j%6,hair:j%12,boots:2,style,build:BUILDS[j%4],
      gear:Object.keys(GEAR),ratings:buildRatings()});
    v.heading = j%2 ? 0 : Math.PI;
    v.zoom = j%3 ? 5 : v.maxZoom;
    v.snap(g);
    p.dive=mode==='keeper'?0.26:0;
    p.diveDir=j%2?1:-1;
    g.wait=j===0;
    g.owner.shotLoad=mode==='keeper'?0.5:0;
    v.draw(g,0.01);
    assert.equal(depth,0);
  }
}
console.log('All custom styles and four practice views passed.');
