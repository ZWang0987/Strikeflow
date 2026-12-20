// Verify that spin bows the flight while the ball finishes closer to the
// aiming line. Displacement from the chord measures shape, not final error.
function measureCurve(g, finesse, direction, lift, heading, strength, traits=[]) {
  const me = g.me;
  me.stats = attributes({...buildRatings(), finesse, strength},traits);
  const spec = kickSpec(0.7, {yaw: heading, lift}, direction, false, true, false, me.stats, g.ball, me);
  const path = forecast(g.ball, me, spec).path;
  const end = path.at(-1);
  const err = Math.abs((end.x-me.x)*Math.cos(heading)-(end.z-me.z)*Math.sin(heading));
  const dx = end.x-g.ball.x, dz = end.z-g.ball.z;
  const sag = Math.max(...path.map(p => Math.abs((p.x-g.ball.x)*dz-(p.z-g.ball.z)*dx))) / Math.hypot(dx,dz);
  return {err,sag,spin: Math.abs(spec.curl)};
}
let samples = 0;
for (const direction of [-1,1]) for (const heading of [0, -0.79, 1.57, 2.88])
  for (const strength of [0,50,100,200]) for (const lift of [0.02,0.13,0.167,0.24,0.42,0.61]) {
    const g = create(11);
    Object.assign(g.me, {vx:6, vz:3, x:0, z:0});
    Object.assign(g.ball, {x:0.23, z:0.58});
    const shots = [0,50,100,150,200].map(f => measureCurve(g,f,direction,lift,heading,strength));
    for (let i=1; i<shots.length; i++) {
      const a=shots[i-1], b=shots[i];
      assert.ok(b.err < a.err && b.sag > a.sag && b.spin > a.spin, JSON.stringify({direction,heading,lift,strength,shots}));
      samples++;
    }
    assert.ok(shots.at(-1).err < 0.18);
    if (direction===1 && heading===0 && strength===50 && lift===0.167)
      console.log('50 strength, default lift, finesse 0/50/100/150/200 · bend and finish offset (m)',
        shots.map(s => [s.sag.toFixed(2),s.err.toFixed(2)]));
  }
for (const d of [6,12,19,23]) for(const turn of [-1,1]) {
  const g = create(11);
  g.me.x=0;
  g.ball.x=0.26;
  g.me.z=L-d-0.7;
  g.ball.z=L-d;
  const a=measureCurve(g,50,turn,0.167,0,100), b=measureCurve(g,200,turn,0.167,0,100);
  assert.ok(b.err < a.err && b.err < 0.16 && b.sag > a.sag, JSON.stringify({d,turn,a,b}));
  assert.ok(measureCurve(g,50,turn,0.167,0,100,['compass']).err < a.err);
}
console.log(samples, 'finesse comparisons and both curl directions near goal passed.');
