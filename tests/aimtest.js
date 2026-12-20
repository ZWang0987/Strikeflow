let worst = 0,
  count = 0;
for (const mode of [false, true])
  for (const fps of [30, 60, 90, 120, 144, 165])
    for (const spin of [-1, 0, 1])
      for (const dy of [-50, 0, 30])
        for (const hd of [0.52, 0.72]) {
          const g = create(11);
          if (mode) g.press('mode');
          g.ball.z = -5;
          g.me.z = -5.57;
          g.players = [g.me];
          v.orbit(0, dy);
          if (spin) g.press(spin > 0 ? 'curlR' : 'curlL');
          g.press('shoot', 0);
          g.charge = hd;
          const shown = forecast(g.ball, g.me, g.shotSpec(hd, true));
          assert.equal(shown.event, 'bounce');
          g.release('shoot', hd * 1000);
          const landing = g.shot.target;
          assert.equal(dist(landing, shown.path.at(-1)), 0);
          for (let i = 0; i < 3 * fps && g.shot?.target; i++) {
            let t = 1 / fps;
            while (t > 0.000001 && g.shot?.target) {
              let dt = Math.min(0.01, t);
              g.updateBall(dt);
              t -= dt;
            }
          }
          assert.ok(!g.shot?.target);
          const err = dist(landing, g.ball);
          worst = Math.max(err, worst);
          assert.ok(err < 0.55, 'trajectory error exceeds ring ' + err);
          count++;
        }
console.log({ count, worst });
let late = [];
for (let i = 0; i < 10; i++) {
  const g = create(11);
  g.press('shoot', 0);
  g.charge = 1.18;
  g.release('shoot', 1180);
  assert.ok(g.shot.target.late && g.shot.target.spread > 1);
  late.push(g.ball.vx);
}
assert.ok(Math.max(...late) - Math.min(...late) > 2);
console.log('Late kick variance verified');
