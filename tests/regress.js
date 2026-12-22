for (const [k, dx, dz] of [
  ['up', 0, 1],
  ['down', 0, -1],
  ['left', -1, 0],
  ['right', 1, 0],
]) {
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const g = create(11);
    v.orbit(angle / 0.0034, 120);
    const { x, z } = g.me;
    input.held.add(k);
    g.press(k);
    step(g, 64);
    const runDistance = BASE_RUN * CARRY_RATIO * 0.574;
    assert.ok(
      Math.abs(g.me.x - x - (dx * Math.cos(angle) + dz * Math.sin(angle)) * runDistance) < 0.39 &&
        Math.abs(g.me.z - z - (dz * Math.cos(angle) - dx * Math.sin(angle)) * runDistance) < 0.39,
      [k, angle, g.me.x - x, g.me.z - z].join('/')
    );
    assert.ok(Math.abs(wrap(v.cam.yaw - angle)) < 0.001);
  }
}
console.log('16 movement tests passed (4 headings, all WASD inputs)');
let cameras = 0;
for (const n of [1, 3, 5, 11]) {
  const g = create(n);
  v.zoomBy(99999);
  step(g, 150);
  assert.equal(v.zoom, { 1: 18, 3: 21, 5: 24, 11: 29 }[n]);
  assert.ok(Math.abs(v.cam.range - v.maxZoom) < 0.05);
  for (const [w, h] of [
    [1360, 800],
    [1280, 720],
    [1024, 768],
  ]) {
    v.w = w;
    v.h = h;
    for (const x of [-W, -W / 2, -POST, 0, POST, W / 2, W])
      for (const z of [-L, -L + 1, -L / 2, 0, L / 2, L - 1, L])
        for (const pitch of [0.22, 0.475, 0.78])
          for (let i = 0; i < 16; i++) {
            g.me.x = x;
            g.me.z = z;
            v.elevation = pitch;
            v.heading = (i * Math.PI) / 8;
            v.snap(g);
            const feet = v.project(x, 0, z),
              head = v.project(x, 1.9, z);
            assert.ok(feet.y - head.y > 28);
            for (const pt of [feet, head, v.project(x + 0.6, BALL, z + 1), v.project(x - 0.6, BALL, z - 1)]) {
              assert.ok(pt.d > 0 && pt.x > w * 0.2 && pt.x < w * 0.8 && pt.y > h * 0.15 && pt.y < h * 0.85);
            }
            cameras++;
          }
  }
  v.w = 1360;
  v.h = 800;
  v.zoomBy(-99999);
  step(g, 150);
  assert.ok(Math.abs(v.cam.range - 4.7) < 0.05);
}
console.log(cameras, 'wide camera projections passed for pitch edges, goalmouths, corners and interior');
for (let spin of [-1, 0, 1])
  for (const time of [299, 300, 301, 1500]) {
    const g = create(1);
    if (spin) g.press(spin > 0 ? 'curlR' : 'curlL');
    g.press('pass', 1000);
    step(g, 1);
    g.release('pass', 1000 + time);
    assert.equal(g.ball.vy > 0, time >= 300);
    assert.equal(Math.sign(g.ball.curl), spin);
  }
console.log('Ground vs loft threshold 299/300/301/1500 ms and spin directions passed');
for (const n of [1, 3, 5, 11])
  for (const level of [0, 1, 2]) {
    const g = create(n, level, false);
    input.held.add('up');
    for (let i = 0; i < 58000 && !g.done; i++) {
      if (i % 397 === 0) g.press('mode');
      if (i % 70 === 0 || g.wait) {
        g.press('up');
        if (g.control && Math.random() < 0.25) {
          g.press('pass', 0);
        } else if (g.control && L - g.me.z < 17) g.press('shoot');
        else if (dist(g.me, g.ball) < 3.1 && Math.random() < 0.55) g.press(g.control ? 'dribble' : 'tackle');
      }
      if (g.passHeld >= 0.4) g.release('pass');
      if (g.charge > 0.67) g.release('shoot');
      step(g);
      assert.ok(
        g.players.every((p) => Number.isFinite(p.x + p.z + p.yaw)) &&
          Number.isFinite(g.ball.x + g.ball.y + g.ball.z)
      );
    }
    assert.ok(g.done);
    console.log(n, level, 'Full time', g.score);
  }
