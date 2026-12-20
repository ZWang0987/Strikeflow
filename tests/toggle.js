let nshots = 0,
  npass = 0,
  passes = 0;
for (const size of [1, 3, 5, 11])
  for (const mode of [false, true])
    for (const spin of [-1, 0, 1])
      for (const heading of [0, 1.570796, 2.94, -0.73]) {
        for (const k of ['shoot', 'ground', 'air']) {
          const g = create(size);
          assert.equal(g.powerMode, false);
          assert.ok(g.wait);
          if (mode) g.press('mode');
          assert.ok(g.wait);
          if (spin) g.press(spin < 0 ? 'curlL' : 'curlR');
          v.orbit(heading / 0.0034, 0);
          g.press(k === 'shoot' ? 'shoot' : 'pass', 0);
          g.press('mode');
          g.press('mode');
          assert.equal(g.powerMode, mode);
          assert.equal(g.bend, mode ? 0 : spin);
          g.me.vx = -5.9;
          g.me.vz = 4;
          if (k === 'shoot') {
            g.charge = 0.67;
            g.release('shoot', 670);
            nshots++;
          } else {
            g.release('pass', k === 'air' ? 440 : 45);
            npass++;
            assert.equal(k === 'air', g.ball.vy > 0);
          }
          assert.ok(g.shot);
          assert.equal(g.shot.drive, mode);
          if (mode) {
            const origin = { ...g.ball };
            for (let i = 0; i < 320; i++) {
              integrate(g.ball, 0.01);
              const residual =
                (g.ball.x - origin.x) * Math.cos(heading) - (g.ball.z - origin.z) * Math.sin(heading);
              assert.ok(Math.abs(residual) < 1e-8, [size, k, heading, residual].join(','));
            }
          } else assert.equal(Math.sign(g.ball.curl), spin);
          g.press('reset');
          assert.equal(g.powerMode, mode);
        }
      }
console.log(
  nshots,
  'shot combinations and',
  npass,
  'pass combinations, including turning and switching modes mid-charge, passed'
);
for (const size of [3, 5, 11])
  for (const training of [false, true])
    for (const mode of [false, true])
      for (const air of [false, true])
        for (const spin of [-1, 0, 1]) {
          const g = create(size, 1, training);
          if (spin) g.press(spin < 0 ? 'curlL' : 'curlR');
          if (mode) g.press('mode');
          g.press('pass', 0);
          step(g, air ? 40 : 7);
          if (mode) {
            const q = g.field[0][1];
            v.orbit(Math.atan2(q.x - g.ball.x, q.z - g.ball.z) / 0.0034, 0);
          }
          const q = g.passTarget();
          assert.ok(q);
          g.release('pass', air ? 400 : 70);
          for (let i = 0; i < 320 && !g.owner && !g.restart; i++) step(g);
          if (q !== g.owner) console.log('miss', size, training, mode, air, spin, q.num, g.owner?.num);
          else passes++;
        }
console.log(passes, 'of 72 passes received');
assert.equal(passes, 72);
