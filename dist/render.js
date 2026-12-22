'use strict';
// ── DRAWING   /   Stadium, camera and match overlays ──
// World measurements are metres. Projected positions use screen coordinates. Camera limits and
// shared colors are in tuning.js. Player geometry lives in models.js.
// STRIKEFLOW • Camera, projection, articulated player models and overlays.
// The renderer reads game state but never advances the physics simulation.
const PI = Math.PI;
const boundElevation = angle => clamp(angle, MIN_ELEVATION, MAX_ELEVATION);
function surface(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}
function randomSeed(s) {
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
}
function polygon(ctx, points, fill, stroke = null, weight = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
function line(ctx, x, y, x2, y2, color, wide = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = wide;
  ctx.stroke();
}
function oval(ctx, x, y, rx, ry, color, stroke, weight = 1, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), angle, 0, TAU);
  if (color) {
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.stroke();
  }
}
function glow(c, x, y, r, color, opacity = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  c.save();
  c.globalAlpha *= opacity;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.restore();
}
function grad(c, top, bottom, pairs) {
  let g = c.createLinearGradient(0, top, 0, bottom);
  pairs.forEach(([t, col]) => g.addColorStop(t, col));
  return g;
}
// A seating atlas, used exclusively on world-space stand panels.
// ── Seating texture ──
// Edit row spacing, crowd colors and shading here. Check repeated seams from both ends of the
// stadium.
function seatingAtlas() {
  const c = surface(2880, 720),
    rand = randomSeed(415);
  c.fillStyle = SKY_COLOR;
  c.fillRect(0, 0, 2880, 720);
  for (let x = -40; x < 2900; x += 240) {
    polygon(c, [x, 205, x + 140, 97, x + 285, 204], '#07162d', '#295293', 5);
    for (let i = 0; i < 5; i++) line(c, x + 40 * i, 203, x + 141, 99, '#254378', 2);
  }
  c.fillStyle = grad(c, 196, 336, [
    [0, '#345484'],
    [0.12, '#0e1c41'],
    [1, '#061028'],
  ]);
  c.fillRect(0, 196, 2880, 525);
  for (let i = 0; i < 48; i++) {
    const x = i * 60;
    polygon(c, [x, 207, x + 28, 291, x + 60, 207], null, '#214278', 4);
    line(c, x, 208, x, 658, '#0e203d', 8);
  }
  for (const y of [194, 202, 286, 295, 448, 475, 657]) {
    line(c, 0, y, 2880, y, '#3079d8', 6);
    line(c, 0, y, 2880, y, '#95ceff', 1);
  }
  for (const [top, h, scale] of [
    [308, 134, 1],
    [484, 173, 1.23],
  ]) {
    for (let row = 0; row < 15; row++) {
      const y = top + (h * row) / 15;
      line(c, 0, y, 2880, y, '#0d2556', 6);
      for (let x = rand() * 6; x < 2880; x += 5.5 * scale + rand() * 2) {
        if (x % 180 < 14) {
          c.fillStyle = '#23447c';
          c.fillRect(x, y, 6, 2);
          continue;
        }
        const col = [
          '#355797',
          '#2f88de',
          '#183f88',
          '#32548b',
          '#b6c9dc',
          '#07265a',
          '#164ebb',
          '#1e3263',
          '#6c84af',
          '#1679be',
          '#103979',
          '#25427d',
          '#e95c70',
        ][Math.floor(rand() * 13)];
        const u = y + rand() * 6;
        c.fillStyle = col;
        c.fillRect(x, u, scale * 4.7, 5 * scale);
        c.fillStyle = rand() > 0.75 ? '#8e96b8' : '#0c1a3a';
        c.fillRect(x + 0.9, u - 3, scale * 2.7, 3.4);
        if (rand() < 0.045) {
          line(c, x, u, x - 3, u - 6, col, 1.2);
          line(c, x + 4, u, x + 7, u - 6, col, 1.2);
        }
        if (rand() < 0.016) {
          glow(c, x, u, 13, '#73c4ff');
          c.fillStyle = 'white';
          c.fillRect(x, u, 3, 2);
        }
      }
    }
  }
  for (let x = 0; x < 2880; x += 240) {
    c.fillStyle = '#051b54';
    c.fillRect(x, 451, 240, 21);
    for (let i = 0; i < 7; i++)
      polygon(
        c,
        [x + i * 10, 471, x + i * 10 + 9, 452, x + i * 10 + 15, 452, x + i * 10 + 6, 471],
        i === 6 ? LIME : '#2369f4'
      );
    c.font = 'italic 700 19px Barlow,sans-serif';
    c.fillStyle = '#cfedff';
    c.fillText('STRIKEFLOW', x + 94, 468);
    for (let i = 0; i < 3; i++) line(c, x + 190, 456 + i * 6, x + 235, 456 + i * 6, '#3f94f4', 1);
  }
  for (const x of [275, 960, 1660, 2360]) {
    polygon(
      c,
      [x - 125, 196, x + 125, 196, x + 420, 715, x - 420, 715],
      grad(c, 196, 715, [
        [0, '#88daff5e'],
        [1, '#78bfff00'],
      ])
    );
    glow(c, x, 209, 342, '#166fff', 0.78);
    glow(c, x, 211, 172, '#8beaff', 0.95);
    c.save();
    c.shadowBlur = 18;
    c.shadowColor = '#acf9ff';
    for (let row = 0; row < 3; row++)
      for (let i = -6; i <= 6; i++) {
        c.fillStyle = '#f4ffff';
        c.fillRect(x + i * 20 - 8, 178 + row * 21, 16, 15);
      }
    c.restore();
    line(c, x - 235, 205, x + 235, 205, '#dffcff99', 1.5);
  }
  return c.canvas;
}
// Appearance is cosmetic. Ratings and collision radii cannot be changed by the build.
// ── Player scale and render quality ──
// Visible model size and detail budgets affect drawing. Collision ranges are set in match.js and
// tuning.js.
function modelHeight(profile, goalkeeper, id) {
  const variation = profile ? ({Lean:1.015, Power:0.986, Tall:1.052}[profile.build] || 1)
    : 1 + 0.023 * Math.sin(id * 3.75);
  return variation * (goalkeeper ? 1.032 : 1);
}
class Renderer {
  constructor(canvas) {
    this.el = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.resize();
    this.cam = null;
    this.cover = new Image();
    this.cover.src = document.querySelector('link[as="image"]').href;
  }
  // Reduce fill cost only after sustained missed frames. Keep the setting
  // until the user changes it, avoiding a resize loop on borderline devices.
  setQuality(mode) {
    this.quality = mode;
    this.fastMode = mode === 'fast';
    this.samples = 0;
    this.slow = 0;
    this.resize();
  }
  monitor(dt) {
    if (this.quality !== 'auto' || this.fastMode || dt <= 0 || dt > 0.15) return;
    this.slow += Number(dt > 0.023);
    if (++this.samples < 60) return;
    if (this.slow >= 22) {
      this.fastMode = true;
      this.resize();
    }
    this.samples = this.slow = 0;
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    const cap = this.fastMode ? 1280 : this.quality === 'high' ? 2050 : 1740;
    const dpr = Math.min(devicePixelRatio || 1, this.fastMode ? 1 : 1.55, cap / this.w);
    this.el.width = this.w * dpr;
    this.el.height = this.h * dpr;
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.scenery = surface(this.el.width, this.el.height);
    this.scenery.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cachedView = this.previousView = null;
    this.unit = clamp(Math.min(this.w / 1440, this.h / 810), 0.74, 1.7);
  }
  start(g) {
    if (!this.blocks) {
      const atlas = seatingAtlas();
      // Split the texture once to keep each projected draw small.
      this.blocks = Array.from({ length: 8 }, (_, i) => {
        const block = surface(320, 468);
        // The perimeter runs right to left as viewed from the field.
        block.translate(320, 0);
        block.scale(-1, 1);
        block.drawImage(atlas, i * 360, 178, 360, 527, 0, 0, 320, 468);
        return block.canvas;
      });
    }
    this.cachedView = this.previousView = null;
    this.pieceCamera = 0;
    this.preview = null;
    this.bowl = this.makeBowl();
    this.grandstand = this.buildStands();
    this.maxZoom = { 1: TUNE.camera.duelMax, 3: TUNE.camera.threeMax, 5: TUNE.camera.fiveMax, 11: TUNE.camera.elevenMax }[g.size];
    this.zoom = g.size === 11 ? TUNE.camera.elevenStart : g.size === 1 ? TUNE.camera.duelStart : TUNE.camera.smallStart;
    this.zoomTimer = 0;
    this.resetLook(g);
  }
  // ── View controls ──
  // Follow the camera group for wheel sensitivity, orbit and smoothing. Keep orbit limits
  // separate from the kick elevation limits.
  resetLook(g) {
    this.heading = g.me.team ? PI : 0;
    this.elevation = TUNE.camera.elevation;
    this.snap(g);
  }
  zoomBy(delta) {
    this.zoom = clamp(this.zoom * Math.exp(delta * TUNE.camera.scroll), TUNE.camera.minZoom, this.maxZoom);
    this.zoomTimer = TUNE.camera.zoomNotice;
  }
  snap(g) {
    this.centering = false;
    this.cam = null;
    this.camera(g, 0);
  }
  recenter(g) {
    const p = g.me,
      b = g.ball;
    this.heading =
      g.control || dist(p, b) < 1.6
        ? Math.atan2(-p.x, face(p.team) * L - p.z)
        : Math.atan2(b.x - p.x, b.z - p.z);
    this.elevation = TUNE.camera.elevation;
    this.centering = true;
  }
  orbit(dx, dy, fine = false) {
    if (this.centering) {
      this.heading = this.cam.yaw;
      this.elevation = this.cam.elev;
      this.centering = false;
    }
    const gain = (this.gain || 1) * (fine ? TUNE.camera.fineAim : 1);
    this.heading = wrap(this.heading + dx * TUNE.camera.yaw * gain);
    this.elevation = boundElevation(this.elevation + dy * TUNE.camera.pitch * gain);
    // Keep free look and the release direction in sync between paints.
    this.cam.yaw = this.heading;
    this.cam.elev = this.elevation;
  }
  // Use the controlled player as the orbit pivot. Cache the camera basis once per frame.
  // ── Camera framing ──
  // Test near the touchline, corners and behind both goals at each zoom limit.
  camera(g, dt) {
    // Show the defending goal for an AI penalty without transferring input
    // or changing the outfield player lock. Works on the guest view too.
    const penalty = g.setPiece || g.penaltyFlight;
    const watch = !g.manualKeeper && penalty?.kind === 'penalty' && penalty.team !== g.me.team;
    const p = watch ? penalty.keeper : g.me;
    // One camera alignment per restart (also on the remote client).
    // Keep free mouse look after that, including throughout the run-up.
    const piece = g.setPiece;
    if (piece && this.pieceCamera !== piece.id) {
      this.pieceCamera = piece.id;
      this.heading = p === piece.taker ? piece.yaw : Math.atan2(g.ball.x - p.x, g.ball.z - p.z);
      this.elevation = piece.kind === 'penalty' && p === piece.taker ? TUNE.camera.penaltyElevation : TUNE.camera.elevation;
      this.centering = false;
      this.cam = null;
    }
    // A switch to the keeper often starts facing our own net. Open upfield
    // once, on either client, then leave subsequent camera control to the user.
    if (p.keeper && this.cam && this.cam.player !== p) {
      this.heading = p.team ? PI : 0;
      this.elevation = TUNE.camera.elevation;
      this.centering = false;
      this.cam = null;
    }
    this.elevation = boundElevation(this.elevation);
    if (!this.cam)
      this.cam = {
        x: 0,
        y: 0,
        z: 0,
        yaw: this.heading,
        elev: this.elevation,
        range: this.zoom,
        fx: p.x,
        fz: p.z,
        player: p,
      };
    const cam = this.cam;
    if (this.centering) {
      const turn = wrap(this.heading - cam.yaw),
        pitch = this.elevation - cam.elev;
      const step = dt * Math.min(TUNE.camera.recenter, Math.abs(turn) * 11 + 0.06);
      cam.yaw = wrap(cam.yaw + clamp(turn, -step, step));
      cam.elev += clamp(pitch, -dt, dt);
      if (Math.abs(turn) <= step && Math.abs(pitch) <= dt) this.centering = false;
    }
    cam.elev = boundElevation(cam.elev);
    this.sin = Math.sin(cam.yaw);
    this.cos = Math.cos(cam.yaw);
    // Follow only the controlled player's movement. Cut on distant switches to
    // avoid a high-speed flight across the field. All zoom changes are manual.
    const gap = length2(p.x - cam.fx, p.z - cam.fz);
    const rate =
      cam.player !== p && gap > TUNE.camera.cutDistance ? 1 : Math.min(1 - Math.exp(-dt * TUNE.camera.followRate), (dt * TUNE.camera.followSpeed) / Math.max(gap, 0.001));
    cam.player = p;
    cam.fx = lerp(cam.fx, p.x, rate);
    cam.fz = lerp(cam.fz, p.z, rate);
    cam.range = lerp(cam.range, this.zoom, 1 - Math.exp(-dt * TUNE.camera.zoomRate));
    // At wide zoom, raise the camera smoothly over the boards and give
    // the player room behind the ball when looking out of a corner.
    // Aim uses the original mouse elevation, independent of this framing.
    const zoomMix = clamp((cam.range - TUNE.camera.wideStart) / (this.maxZoom - TUNE.camera.wideStart));
    const wide = zoomMix * zoomMix * (3 - 2 * zoomMix);
    const edgeX = clamp(1 - (W - Math.abs(cam.fx)) / TUNE.camera.boundary);
    const edgeZ = clamp(1 - (L - Math.abs(cam.fz)) / TUNE.camera.boundary);
    const out = clamp(Math.max(edgeX * Math.sign(cam.fx) * this.sin, edgeZ * Math.sign(cam.fz) * this.cos));
    const pitch = boundElevation(lerp(cam.elev, TUNE.camera.wideElevation + 0.34 * (cam.elev - TUNE.camera.elevation) + TUNE.camera.edgeElevation * out, wide));
    const reach = cam.range * Math.cos(pitch);
    cam.x = cam.fx - this.sin * reach;
    cam.z = cam.fz - this.cos * reach;
    cam.y = cam.range * Math.sin(pitch);
    // Keep the player in frame as the user pulls back past the touchline.
    cam.tilt = pitch - lerp(TUNE.camera.neutralLift, 0.114 - 0.19 * out, wide);
    this.zoomTimer = Math.max(0, this.zoomTimer - dt);
    this.focal = Math.min(this.w * TUNE.camera.widthFocus, this.h * TUNE.camera.heightFocus);
    this.st = Math.sin(cam.tilt);
    this.ct = Math.cos(cam.tilt);
    this.horizon = this.h * 0.5 - (this.focal * this.st) / this.ct;
  }
  // Convert a world point into camera coordinates. The third component is depth.
  // ── World to screen ──
  // Projection is shared by the pitch and markers. Check player alignment with the WebGL pass
  // when changing the lens.
  relative(x, y, z) {
    const dx = x - this.cam.x,
      dz = z - this.cam.z,
      h = this.cam.y - y,
      r = dx * this.sin + dz * this.cos;
    return [dx * this.cos - dz * this.sin, h * this.ct - r * this.st, r * this.ct + h * this.st];
  }
  // Perspective divide. The returned scale converts local metres to screen pixels.
  project(x, y, z) {
    // Skip intermediate arrays for each projected joint.
    const dx = x - this.cam.x,
      dz = z - this.cam.z,
      h = this.cam.y - y;
    const r = dx * this.sin + dz * this.cos,
      d = r * this.ct + h * this.st,
      s = this.focal / Math.max(d, 0.1);
    return {
      x: this.w * 0.5 + (dx * this.cos - dz * this.sin) * s,
      y: this.h * 0.5 + (h * this.ct - r * this.st) * s,
      d,
      s,
    };
  }
  aim() {
    // Horizontal sight is the optical axis. Vertical look sets the launch angle.
    return { yaw: this.cam.yaw, lift: clamp(TUNE.camera.neutralLift + (TUNE.camera.elevation - this.cam.elev) * TUNE.camera.liftSensitivity, TUNE.camera.minLift, TUNE.camera.maxLift) };
  }
  poly(points, color, stroke, weight) {
    let a = points.map((pt) => this.relative(...pt)),
      list = [];
    for (let i = 0; i < a.length; i++) {
      const p = a[i],
        q = a[(i + 1) % a.length];
      if (p[2] > 0.55) list.push(p);
      if (p[2] > 0.55 !== q[2] > 0.55) {
        let t = (0.55 - p[2]) / (q[2] - p[2]);
        list.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t), 0.55]);
      }
    }
    if (list.length < 3) return;
    // Cull polygons outside a common edge. Always build the pitch clip.
    const coords = (this.coords ??= []);
    coords.length = 0;
    let off = 15;
    for (const p of list) {
      const x = this.w / 2 + (this.focal * p[0]) / p[2],
        y = this.h / 2 + (this.focal * p[1]) / p[2];
      off &= (x < -3 ? 1 : x > this.w + 3 ? 2 : 0) | (y < -3 ? 4 : y > this.h + 3 ? 8 : 0);
      coords.push(x, y);
    }
    if (!off || !color || color === this.grass) polygon(this.c, coords, color, stroke, weight);
  }
  ground(x, z, x1, z1, color) {
    this.poly(
      [
        [x, 0, z],
        [x1, 0, z],
        [x1, 0, z1],
        [x, 0, z1],
      ],
      color
    );
  }
  rope(p1, p2, col, size) {
    const a = this.project(...p1),
      b = this.project(...p2);
    if (a.d < 0.3 || b.d < 0.3) return;
    line(this.c, a.x, a.y, b.x, b.y, col, Math.max(0.55, (size * (a.s + b.s)) / 2));
  }
  // ── Pitch markings ──
  // Adjust painted line style here. Use goalBoxes and the rules group for playable dimensions.
  stripe(x, z, x1, z1, w = 0.12, col = '#dafff2db') {
    let v = norm(z - z1, x1 - x),
      dx = v.x * w * 0.5,
      dz = v.z * w * 0.5;
    this.poly(
      [
        [x + dx, 0, z + dz],
        [x1 + dx, 0, z1 + dz],
        [x1 - dx, 0, z1 - dz],
        [x - dx, 0, z - dz],
      ],
      col
    );
  }
  circle(x, z, r, width, color, fill = null, from = 0, to = TAU) {
    const center = this.project(x, 0, z);
    if (center.d < -r) return;
    const pixels = r * center.s;
    if (
      center.d > r * 2 &&
      (center.x < -pixels * 3 ||
        center.x > this.w + pixels * 3 ||
        center.y < -pixels * 3 ||
        center.y > this.h + pixels * 3)
    )
      return;
    const count = Math.max(
      5,
      Math.ceil((clamp(Math.sqrt(pixels) * 4.2, 12, 64) * Math.abs(to - from)) / TAU)
    );
    const pts = (this.ringPoints ??= []);
    pts.length = 0;
    let min = 100;
    for (let i = 0; i <= count; i++) {
      let a = lerp(from, to, i / count),
        p = this.project(x + r * Math.cos(a), 0.014, z + r * Math.sin(a));
      if (p.d < 0.1) continue;
      pts.push(p.x, p.y);
      min = Math.min(min, p.s);
    }
    if (pts.length < 4) return;
    const c = this.c;
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (color) {
      c.strokeStyle = color;
      c.lineWidth = Math.max(0.8, min * width);
      c.stroke();
    }
  }
  // The concourse and lower bowl are anchored to the same world coordinates
  // as the grass. Keep the foreground open when the camera is outside the bowl.
  // ── Stadium geometry ──
  // Build the bowl and stand sections in world space. Check the joins when adjusting widths,
  // heights or corner radii.
  makeBowl() {
    const shapes = [],
      depth = 6 + W * 0.44;
    const corner = (i, r, angle) => [
      (W - 1) * [1, -1, -1, 1][i] + r * Math.cos(angle),
      0,
      (L - 1) * [1, 1, -1, -1][i] + r * Math.sin(angle),
    ];
    const ring = (r, fill, stroke, width = 1) => {
      const coords = [];
      for (let i = 0; i < 4; i++)
        for (let k = 0; k <= 10; k++) coords.push(corner(i, r, ((i + k / 10) * PI) / 2));
      shapes.push([coords, fill, stroke, width]);
    };
    ring(13 + depth, '#04142b', '#123060', 2);
    ring(11.5 + depth, '#0c3164', '#3976bf', 1.4);
    ring(11 + depth, '#102952', '#85c3ff', 1);
    ring(11 + depth, '#031a41a9');
    for (let n = 1; n < 12; n++)
      ring(10 + (depth * n) / 12, null, n === 6 ? '#166fce' : '#0e2b6095', n === 6 ? 2 : 0.8);
    for (const sign of [-1, 1]) {
      for (const [a, b, sides] of [
        [W - 1, L - 1, true],
        [L - 1, W - 1, false],
      ]) {
        const count = Math.ceil(b / 8);
        for (let j = -count; j <= count; j++) {
          const pos = (b * j) / count;
          const edge = (d, t) => (sides ? [(a + d) * sign, 0, pos + t] : [pos + t, 0, (a + d) * sign]);
          shapes.push([
            [edge(9, -0.63), edge(11 + depth, -0.95), edge(11 + depth, 0.95), edge(9, 0.63)],
            '#112f59',
          ]);
        }
      }
    }
    for (let i = 0; i < 4; i++)
      for (let j = 1; j < 4; j++) {
        const a = ((i + j / 4) * PI) / 2;
        shapes.push([
          [
            corner(i, 10, a - 0.037),
            corner(i, 11 + depth, a - 0.035),
            corner(i, 11 + depth, a + 0.035),
            corner(i, 10, a + 0.037),
          ],
          '#102850',
        ]);
      }
    ring(10, '#091731', '#599acd', 1.6);
    ring(9.2, '#113c7a', '#0b59b9', 1.8);
    for (let i = 1; i <= 3; i++) ring(9.2 - i * 0.78, null, '#4289c3a0', 0.85);
    ring(6, '#0d2644', '#86cffe', 1.2);
    return shapes;
  }

  // Rounded stands use a common track around the four touchlines. Panels,
  // floodlights and the two scoreboards are stationary world objects.
  buildStands() {
    const track = [];
    const add = (x, z, nx, nz) => track.push({ x, z, nx, nz });
    const X = W - 2,
      Z = L - 2;
    for (let k = 0; k < 4; k++) {
      const u = [1, -1, -1, 1][k],
        v = [1, 1, -1, -1][k];
      for (let j = 0; j < 6; j++) {
        const a = ((k + j / 6) * PI) / 2;
        add(X * u, Z * v, Math.cos(a), Math.sin(a));
      }
      const count = Math.ceil(((k % 2 ? Z : X) * 2) / 10);
      for (let j = 0; j < count; j++) {
        const t = 1 - (2 * j) / count;
        add(X * u * (k % 2 ? 1 : t), Z * v * (k % 2 ? t : 1), k % 2 ? u : 0, k % 2 ? 0 : v);
      }
    }
    return track.map(({ x, z, nx, nz }, i) => {
      const point = (r, y) => [x + nx * r, y, z + nz * r];
      return {
        foot: point(10, 0.05),
        rim: point(24, 15.8),
        lip: point(21, 16.6),
        beam: point(22, 17.9 + (i % 2) * 0.76),
        fascia: point(18.2, 17.36), truss: point(17.6, 18.31),
        tower: point(24, 20.8 + 0.85 * Math.cos(i * 0.73)),
        ribbon: point(14.9, 5.69), skirt: point(14.45, 5.13),
        nx,
        nz,
      };
    });
  }
  // Draw the crowd atlas on a sloping quadrilateral using two triangles.
  // Their diagonals match exactly even from the corners of the playing area.
  crowdPanel(a, b, d, e, i) {
    const c = this.c;
    if (Math.min(a.d, b.d, d.d, e.d) < 0.66) return;
    const texture = this.blocks[i % 8];
    const tri = (P, Q, R, flip) => {
      c.save();
      c.beginPath();
      c.moveTo(P.x, P.y);
      c.lineTo(Q.x, Q.y);
      c.lineTo(R.x, R.y);
      c.closePath();
      c.clip();
      c.transform(Q.x - P.x, Q.y - P.y, R.x - P.x, R.y - P.y, P.x, P.y);
      if (flip) c.transform(-1, 0, 0, -1, 1, 1);
      c.drawImage(texture, 0, 0, 1, 1);
      c.restore();
    };
    tri(a, b, d, false);
    tri(e, d, b, true);
  }
  stands(g) {
    const c = this.c,
      track = this.grandstand,
      cam = this.cam;
    const planes = [];
    for (let i = 0; i < track.length; i++) {
      const l = track[i],
        r = track[(i + 1) % track.length];
      // Cull only the back of the sloping terrace, using the shared edge
      // normal at the corners. Zooming above the front row keeps it visible.
      const nx = (l.nx + r.nx) / 2, nz = (l.nz + r.nz) / 2;
      const beyond = (cam.x - l.foot[0]) * nx + (cam.z - l.foot[2]) * nz;
      if (beyond > (cam.y - l.foot[1]) * (14 / 15.75) * (nx * nx + nz * nz)) continue;
      const a = this.project(...l.rim),
        b = this.project(...r.rim),
        d = this.project(...l.foot),
        e = this.project(...r.foot);
      if (
        Math.max(a.d, b.d, d.d, e.d) < 0.7 ||
        Math.max(a.x, b.x, d.x, e.x) < -12 ||
        Math.min(a.x, b.x, d.x, e.x) > this.w + 12 ||
        Math.min(a.y, b.y, d.y, e.y) > this.h + 8
      )
        continue;
      planes.push({ i, l, r, a, b, d, e });
    }
    planes.sort((p, q) => (q.d.d + q.e.d) - (p.d.d + p.e.d));
    for (const { i, l, r, a, b, d, e } of planes) {
      this.poly([l.foot, r.foot, r.rim, l.rim], '#0b2350', '#123161', 1.1);
      this.crowdPanel(a, b, d, e, i);
      this.poly([l.rim, r.rim, r.lip, l.lip], '#06142c', '#2553a1', 1);
      const tone = l.foot[2] > 0 ? '#ff4d68' : '#37b9ff';
      this.poly([l.lip,r.lip,r.fascia,l.fascia],i%2 ? '#173054' : '#142647');
      this.poly([l.fascia,r.fascia,r.truss,l.truss],'#061329');
      this.rope(l.fascia,r.fascia,i%5 === 0 ? '#ebffff' : tone,0.15);
      this.rope(l.lip, r.lip, '#64c9ff', 0.105);
      if (!this.fastMode && a.s > 4) {
        this.rope(l.fascia,l.rim,'#73a1c2',0.16);
        this.rope(l.truss,r.beam,'#334e76',0.105);
        this.rope(l.truss,r.truss,'#a1c8dc',0.065);
        this.rope(l.tower,l.truss,'#78a4c0',0.079);
        this.rope(l.tower,r.truss,'#4a789e',0.07);
        this.rope(l.rim,l.tower,'#35507b',0.18);
      }
      this.poly([l.skirt,r.skirt,r.ribbon,l.ribbon],i%4 ? '#0d2347' : tone);
      this.rope(l.ribbon,r.ribbon,tone,0.091);
      this.rope(l.skirt,r.skirt,'#e5fbff',0.038);
      this.rope(l.beam, r.beam, '#4776ac', 0.14);
      this.rope(l.lip, l.beam, '#27528a', 0.13);
      this.rope(l.beam, r.lip, '#315b93', 0.1);
      this.rope(l.foot, r.foot, i % 5 ? '#3673fe' : '#bdedff', 0.22);
      if (i % 4 === 1 && Math.min(a.d, b.d) > 1) {
        const x = (a.x + b.x) / 2,
          y = (a.y + b.y) / 2;
        const radius = clamp(5 * a.s, 2, 130);
        glow(c, x, y, radius, '#429bff', 0.83);
        glow(c, x, y, radius * 0.51, '#bdffff', 0.91);
        line(
          c,
          lerp(a.x, b.x, 0.19),
          lerp(a.y, b.y, 0.19),
          lerp(a.x, b.x, 0.81),
          lerp(a.y, b.y, 0.81),
          '#fcffff',
          Math.max(1, 0.26 * a.s)
        );
      }
    }
    // High-mounted video displays over each goal.
    for (const side of [-1, 1]) {
      if (cam.z * side > L + 6) continue;
      const z = (L + 13) * side;
      const mid = this.project(0, 10.4, z),
        l = this.project(-9 * side, 10.4, z),
        r = this.project(9 * side, 10.4, z);
      if (Math.min(l.d, r.d) < 1 || mid.y < -4 * mid.s || mid.y > this.h + 4 * mid.s || r.x < l.x) continue;
      const scale = Math.min(1, (r.x - l.x) / (18 * mid.s));
      // At a touchline or behind a goal, the nearby screen can otherwise
      // fill a large part of the view. Fade it before the frame cuts it off.
      const edgeRoom = Math.min(mid.x, this.w - mid.x) - 9 * mid.s * scale;
      const visibility =
        clamp(edgeRoom / (2 * mid.s)) * clamp((0.38 * this.h - 6.1 * mid.s) / (0.12 * this.h));
      if (scale < 0.28 || visibility <= 0) continue;
      c.save();
      c.globalAlpha *= visibility;
      c.translate(mid.x, mid.y);
      c.rotate(Math.atan2(r.y - l.y, r.x - l.x));
      c.scale((mid.s * scale) / 20, mid.s / 20);
      c.fillStyle = '#020b1f';
      c.fillRect(-189, -70, 378, 140);
      c.fillStyle = '#071128';
      c.fillRect(-180, -61, 360, 122);
      polygon(c,[-176,-12,-50,-12,-81,56,-176,56],'#103dbe');
      polygon(c,[176,-12,50,-12,81,56,176,56],'#be133d');
      line(c,-168,-16,168,-16,'#9ad6ff',1.3);
      c.strokeStyle = '#70d6ff';
      c.lineWidth = 3;
      c.strokeRect(-178, -59, 356, 118);
      this.label('S T R I K E F L O W', 0, -33, 24, '#80dbff', 'center', true);
      this.label('BLUE', -107, 18, 38, BLUE, 'center', true);
      this.label(g.score.join('  –  '), 0, 18, 54, 'white', 'center', true);
      this.label('RED', 107, 18, 38, '#ff617e', 'center', true);
      c.restore();
    }
  }
  // ── Field surroundings ──
  // SKY_COLOR controls the flat sky. Advertising boards and goal nets have dedicated drawing
  // methods below.
  landscape(g) {
    const c = this.c,
      w = this.w,
      h = this.h;
    // No parallax layers. Project every visible part of the stadium from
    // its fixed pitch coordinates, including the corners, roof and lights.
    c.fillStyle = SKY_COLOR;
    c.fillRect(0, 0, w, h);
    // Skip overdraw on the playing surface, which usually fills the screen.
    const pad = 3;
    c.save();
    c.beginPath();
    this.ground(-W - pad, -L - pad, W + pad, L + pad, null);
    c.rect(0, 0, w, h);
    c.clip('evenodd');
    // The distant seating hides the radial aisle detail in performance mode.
    for (let i = 0; i < this.bowl.length; i++) {
      if (this.fastMode && i >= 4 && i < this.bowl.length - 6) continue;
      this.poly(...this.bowl[i]);
    }
    this.stands(g);
    c.restore();
    // Double-cut turf and the shaded perimeter use world coordinates.
    // No moving grain, overlay texture or scenery outside the stands.
    const tint = grad(c, Math.max(this.horizon, -h * 0.4), h, [
      [0, '#52b874'], [0.45, '#269456'], [0.88, '#167046'], [1, '#13583e']
    ]);
    c.save();
    this.grass = tint;
    this.ground(-W-pad, -L-pad, W+pad, L+pad, tint);
    c.clip();
    const row = L / (g.size === 11 ? 20 : 12);
    const col = W / (g.size === 11 ? 13 : 8);
    for (let z = -L; z < L - 0.01; z += row*2) {
      this.ground(-W-pad,z,W+pad,z+row,'#013e3346');
      if (!this.fastMode) this.ground(-W,z,W,z+row*0.06,'#8ce8870b');
    }
    for (let x = -W; x < W - 0.01; x += col*2) {
      this.ground(x,-L-pad,x+col,L+pad,'#b3ed9c1a');
    }
    // Soft, concentric pools of light at the two ends. Their falloff is
    // part of the surface, so the centre does not follow the player.
    for (const side of [-1,1]) {
      const d = side * L;
      this.ground(-W-pad,d,W+pad,d+pad*side,'#041e3988');
      this.ground(W*side,-L,(W+pad)*side,L,'#041e3988');
      for (let i=0;i<4;i++) {
        const distance = 0.45 + i * 0.87;
        this.ground(-W,d,W,d-side*distance,'#0521330d');
        this.ground(W*side,-L,(W-distance)*side,L,'#0521330d');
      }
      this.ground(-POST-0.62,d,POST+0.62,d+1.92*side,'#03193362');
      if (!this.fastMode) {
        for (let i=0;i<3;i++) this.circle(0,d-side*1.16,1.22+i*0.64,0,null,'#edd1770a');
      }
    }
    c.restore();
    const { boxW, boxD, smallW, smallD } = goalBoxes(),
      spot = boxD * TUNE.rules.penaltySpot,
      arc = boxD * 0.554;
    for (const d of [-1, 1]) {
      this.stripe(-W, L * d, W, L * d);
      this.stripe(W * d, -L, W * d, L);
      if (g.size > 1 || g.practiceSide >= 0) {
        for (const [a, b] of [
          [boxW, boxD],
          [smallW, smallD],
        ]) {
          let z = (L - b) * d;
          this.stripe(-a, z, a, z);
          this.stripe(-a, z, -a, L * d);
          this.stripe(a, z, a, L * d);
        }
        this.circle(0, (L - spot) * d, 0.13, 0, null, '#e5fff4');
        this.circle(
          0,
          (L - spot) * d,
          arc,
          0.052,
          '#dafff2ce',
          null,
          d === 1 ? PI * 1.203 : PI * 0.203,
          d === 1 ? PI * 1.797 : PI * 0.797
        );
      } else {
        this.circle(0, L * d, 3.4, 0.065, '#dafff2ce', null, d > 0 ? PI : 0, d > 0 ? TAU : PI);
      }
    }
    this.stripe(-W, 0, W, 0);
    this.circle(0, 0, Math.min(TUNE.rules.centerRadius, L * 0.204), 0.078, '#dcfff6dd');
    this.circle(0, 0, 0.145, 0, null, 'white');
    this.boards();
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      const x = W*sx, z = L*sz, a = this.project(x, 1.54, z);
      if (a.d < 2.9 || a.x < -100 || a.x > this.w+100) continue;
      const from = Math.atan2(-sz, -sx);
      this.circle(x,z,1,0.069,'#eefdef',null,from-PI*0.25,from+PI*0.25);
      this.rope([x,0,z],[x,1.58,z],'#f9f4dc',0.037);
      const tail=x+sx*0.45, dz=sz*0.19;
      this.poly([[x,1.6,z],[tail,1.48,z+dz],[tail,1.19,z+dz],[x,1.3,z]],sz>0?'#ff3758':'#1170ff');
      this.poly([[x,1.6,z],[x,1.3,z],[tail,1.41,z+dz]],'#f8faff');
    }
    this.goalNet(1, g);
    this.goalNet(-1, g);
  }
  boards() {
    const c = this.c,
      render = (x, z, x2, z2, i) => {
        const a = this.project(x, 0.61, z),
          b = this.project(x2, 0.61, z2);
        if (a.d < 0.6 || b.d < 0.6 || (a.x < 0 && b.x < 0) || (a.x > this.w && b.x > this.w)) return;
        this.poly(
          [
            [x, 0, z],
            [x, 1.18, z],
            [x2, 1.18, z2],
            [x2, 0, z2],
          ],
          i%7 === 2 ? '#e2f8ed' : i%5 === 1 ? '#124cde' : '#071a36'
        );
        this.rope([x, 1.17, z], [x2, 1.17, z2], '#6aa6c9', 0.065);
        this.rope([x, 0.2, z], [x2, 0.2, z2], i % 6 === 0 ? LIME : '#175baf', 0.12);
        const span = Math.abs(b.x - a.x);
        if (span > (this.fastMode ? 42 : 22)) {
          const t = a.x < b.x ? a : b,
            u = a.x < b.x ? b : a;
          c.save();
          c.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
          c.rotate(Math.atan2(u.y - t.y, u.x - t.x));
          this.label(
            i%7 === 2 ? 'S  /  F' : i % 4 ? 'STRIKEFLOW' : '▰  ▰  ▰',
            0,
            0,
            Math.min(span * 0.16, 0.54 * a.s),
            i%7 === 2 ? '#1035a4' : i % 4 ? '#effbff' : LIME,
            'center',
            true
          );
          c.restore();
        }
      };
    const x = W + 3,
      z = L + 3,
      nx = Math.ceil(x / 3.8),
      nz = Math.ceil(z / 3.8);
    // Cull the near wall when orbiting outside the playing surface.
    for (let d of [-1, 1]) {
      if (this.cam.z * d < z - 0.5)
        for (let i = 0; i < nx; i++)
          render(d * lerp(-x, x, i / nx), d * z, d * lerp(-x, x, (i + 1) / nx), d * z, i);
      if (this.cam.x * d < x - 0.5)
        for (let i = 0; i < nz; i++)
          render(d * x, d * lerp(z, -z, i / nz), d * x, d * lerp(z, -z, (i + 1) / nz), i);
    }
  }
  goalNet(dir, g) {
    const c = this.c,
      z = L * dir,
      back = z + 1.65 * dir,
      a = POST;
    const center = this.project(0, 1, z);
    if (center.d < -POST - 2) return;
    if (
      center.d > POST + 3 &&
      (center.x < -center.s * (POST + 5) * 2 || center.x > this.w + center.s * (POST + 5) * 2)
    )
      return;
    const sparse = this.fastMode || center.s < 8;
    c.save();
    if (this.cam.z * dir > L) c.globalAlpha = 0.11;
    else if (Math.abs(g.me.z - z) < 3 && Math.abs(g.me.x) < POST + 2 && this.cam.range > 14)
      c.globalAlpha = 0.52;
    const impact = g.netImpact;
    const age = impact && face(impact.team) === dir ? g.time - impact.at : 9;
    const moving = age >= 0 && age < 1.05;
    // Upper support is shorter than the base. Bow the mesh around the
    // impact point, with fixed seams and a damped travelling response.
    const v = (x, h, q = 0) => {
      const local = h / BAR;
      const loose = Math.max(0,1-(x/a)**2) * Math.sin(PI*local);
      let bulge = 0.11 * loose;
      if (moving && q > 0) {
        const d = Math.hypot(x - impact.x, h - impact.y);
        const t = Math.max(0, age - 0.047 * d);
        bulge += Math.sin(17*t) * 1.54 * impact.strength * Math.exp(-4.5*t - 0.59*d) *
          Math.min(1,loose*3.8);
      }
      return [x,h,z+q*((back-z)*(1-0.26*local)+dir*bulge)];
    };
    const weave = (x0,y0,x1,y1,ink) => {
      const segments = moving && !sparse ? 7 : sparse ? 1 : 3;
      let prev = v(x0,y0,1);
      for (let j=1;j<=segments;j++) {
        const next = v(lerp(x0,x1,j/segments),lerp(y0,y1,j/segments),1);
        this.rope(prev,next,ink,0.016);
        prev=next;
      }
    };
    this.poly([v(-a, 0, 1), v(a, 0, 1), v(a, BAR, 1), v(-a, BAR, 1)], '#0518404a');
    for (let i = 0; i <= 30; i += sparse ? 2 : 1) {
      const x = lerp(-a, a, i / 30);
      weave(x,0,x,BAR,'#e8ffff9e');
      this.rope(v(x, BAR), v(x, BAR, 1), '#cdedff99', 0.017);
    }
    for (let i = 0; i <= 10; i++) {
      const y = (i * BAR) / 10;
      weave(-a,y,a,y,'#e8ffff9e');
      for (const d of [-1, 1]) this.rope(v(a * d, y), v(a * d, y, 1), '#e0efffa1', 0.02);
    }
    for (let i = 1; i <= 6; i++) {
      this.rope(v(-a, BAR, i / 6), v(a, BAR, i / 6), '#edffff88', 0.018);
      for (const d of [-1, 1]) this.rope(v(a * d, 0, i / 6), v(a * d, BAR, i / 6), '#edffff88', 0.018);
    }
    for (const d of [-1, 1]) {
      this.rope(v(a * d, 0, 1), v(a * d, BAR, 1), '#aacadd', 0.078);
      this.rope(v(a * d, BAR, 0), v(a * d, BAR, 1), '#bcd5e9', 0.095);
      this.rope(v(a * d, 0), v(a * d, BAR), '#203958', 0.21);
      this.rope(v(a * d, 0), v(a * d, BAR), '#dfe9ef', 0.148);
      this.rope(v(a*d-0.031,0), v(a*d-0.031,BAR),'#ffffff',0.056);
      this.rope(v(a*d,0,0),v(a*d,0,1),'#a7cdda',0.08);
      this.rope(v(a*d,0.07),v(a*d,0.24),dir>0?'#fa3551':'#2d72ff',0.15);
    }
    this.rope(v(-a, BAR), v(a, BAR), '#294460', 0.21);
    this.rope(v(-a, BAR), v(a, BAR), 'white', 0.15);
    this.rope(v(-a, BAR,1),v(a,BAR,1),'#b9def1',0.066);
    this.rope(v(-a,0,1),v(a,0,1),'#8498ad',0.072);
    c.restore();
  }
  // ── Shadows, players and ball ──
  // Shadows use ground projections. The football drawing and its trail are visual. Adjust
  // physical radius through BALL.
  shadow(p) {
    const c = this.c,
      foot = this.project(p.x, 0.01, p.z);
    if (
      foot.d < 0.5 ||
      foot.x < -1.3 * foot.s ||
      foot.x > this.w + 1.3 * foot.s ||
      foot.y < -foot.s ||
      foot.y > this.h + foot.s
    )
      return;
    const s = foot.s;
    if (p.id == null) {
      const altitude = clamp(p.y / 4);
      oval(c, foot.x, foot.y, (0.171+0.08*altitude)*s,0.066*s,altitude>0.45?'#001c2a44':'#00172b92');
      return;
    }
    oval(c,foot.x,foot.y,0.43*s,0.125*s,'#001c2875');
    if (s < 12 || this.fastMode) return;
    // Shadow directions stay attached to the stadium's opposing light banks.
    for (const side of [-1,1]) {
      const tip=this.project(p.x+(side*1.18+0.36*p.x/W),0.01,p.z+0.82*p.z/L+0.68);
      if (tip.d < 0.6) continue;
      const dx=tip.x-foot.x,dy=tip.y-foot.y;
      const angle=Math.atan2(dy,dx),len=Math.hypot(dx,dy);
      oval(c,foot.x+dx*0.51,foot.y+dy*0.51,len*0.66,0.17*s,'#00172720',null,1,angle);
      oval(c,foot.x+dx*0.43,foot.y+dy*0.43,len*0.53,0.099*s,'#00162723',null,1,angle);
    }
  }
  // Match, wardrobe, and roster portraits use the same mesh and bone transforms.
  athlete(p, g) {
    const base = this.project(p.x, p.jumpY || 0, p.z), s = base.s;
    if (base.d < 1.1 || base.x < -2*s || base.x > this.w + 2*s ||
        base.y < -1.6*s || base.y > this.h + 2.55*s) return;
    Player3D.draw(this,p,g,base);
  }
  football(g) {
    const c = this.c,
      b = g.ball,
      p = this.project(b.x, b.y, b.z);
    if (p.d < 0.5) return;
    const r = Math.max(4.5 * this.unit, p.s * BALL),
      f = g.shot,
      t = g.time;
    if ((f && f.age < 1.28) || (g.charge > 0 && g.control)) {
      const col = f?.perfect || g.perfect ? PERFECT_GOLD : g.side
        ? RED
        : f?.drive || (!f && g.powerMode)
          ? POWER
          : f?.timed || g.sweet
            ? LIME
            : g.charge > g.shooting.late
              ? '#ff7359'
              : BLUE;
      glow(c, p.x, p.y, r * 3.6, col, 0.78);
      c.save();
      c.translate(p.x, p.y);
      c.rotate(t * 8);
      for (let i = 0; i < 3; i++) {
        c.rotate(TAU / 3);
        c.beginPath();
        c.arc(0, 0, r * (1.26 + 0.1 * i), 0, 1.4);
        c.strokeStyle = col;
        c.lineWidth = Math.max(1.4, r * 0.11);
        c.stroke();
      }
      c.restore();
    }
    c.save();
    c.translate(p.x, p.y);
    c.scale(r, r);
    c.rotate(b.spin * 0.38);
    oval(c, 0, 0, 1, 1, '#fcfeff', '#0a1835', 0.064);
    c.clip();
    function pent(x, y, r, a) {
      let v = [];
      for (let i = 0; i < 5; i++) {
        v.push(x + Math.cos(a + (i * TAU) / 5) * r, y + Math.sin(a + (i * TAU) / 5) * r);
      }
      polygon(c, v, '#0b1835');
    }
    const off = 0.32 * Math.sin(b.spin * 0.52);
    pent(0, off, 0.376, 0);
    for (let i = 0; i < 5; i++) {
      let a = (i * TAU) / 5,
        x = Math.cos(a),
        y = Math.sin(a);
      line(c, 0, off, x, y + off * 0.45, '#192e4c', 0.047);
      pent(x * 1.01, y * 1.01 + off * 0.48, 0.355, a + PI);
      c.save();
      c.rotate(a);
      polygon(c,[0.32,-0.038,0.61,-0.156,0.93,-0.39,0.63,-0.04,0.5,0.044],
        i%2 ? '#147aff' : '#19bac3');
      polygon(c,[0.55,0.053,0.94,0.18,0.81,0.29,0.73,0.14],'#091d44');
      c.restore();
    }
    pent(0,off,0.231,0);
    line(c,-0.14,off+0.07,0.15,off-0.035,'#c6ff42',0.047);
    c.rotate(-b.spin * 0.38);
    const gr = c.createRadialGradient(-0.42, -0.53, 0.11, 0, 0, 1.08);
    gr.addColorStop(0, '#ffffff80');
    gr.addColorStop(0.37, '#ffffff00');
    gr.addColorStop(1, '#0d3286a3');
    c.fillStyle = gr;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  effects(g) {
    const c = this.c,
      trail = g.trail;
    if (trail.length > 1) {
      c.save();
      c.lineCap = 'butt';
      c.globalCompositeOperation = 'lighter';
      let prev = null;
      for (const v of trail) {
        let p = this.project(v.x, v.y, v.z);
        if (prev && prev.d > 0 && p.d > 0) {
          const t = v.life / 0.31,
            r = Math.max(1.1, p.s * (v.strong ? 0.41 : 0.19) * t);
          const dx = p.x - prev.x,
            dy = p.y - prev.y,
            len = Math.hypot(dx, dy) || 1;
          const tx = dy / len,
            tz = -dx / len;
          function ribbon(scale, col, alpha) {
            const r1 = r * scale,
              r2 = prev.r * scale;
            c.globalAlpha = alpha;
            polygon(
              c,
              [
                p.x + tx * r1,
                p.y + tz * r1,
                prev.x + tx * r2,
                prev.y + tz * r2,
                prev.x - tx * r2,
                prev.y - tz * r2,
                p.x - tx * r1,
                p.y - tz * r1,
              ],
              col
            );
          }
          ribbon(1.2, v.color, t * 0.17);
          ribbon(0.73, v.color, t * 0.38);
          ribbon(0.36, v.color, t * 0.78);
          ribbon(0.17, '#ffffff', t);
          if (v.strong) {
            const a = Math.sin(124 * v.life) * 0.35 + 1.05;
            for (let sign of [-1, 1])
              line(
                c,
                p.x + sign * a * tx * r,
                p.y + sign * a * tz * r,
                prev.x + sign * prev.a * tx * prev.r,
                prev.y + sign * prev.a * tz * prev.r,
                v.color,
                Math.max(1, r * 0.063)
              );
          }
        }
        p.r = Math.max(1.1, p.s * (v.strong ? 0.41 : 0.19) * (v.life / 0.31));
        p.a = Math.sin(124 * v.life) * 0.35 + 1.05;
        prev = p;
      }
      c.restore();
    }
    for (const q of g.particles) {
      if (q.y < 0) continue;
      const p = this.project(q.x, q.y, q.z),
        b = this.project(q.x - q.vx * 0.045, q.y - q.vy * 0.045, q.z - q.vz * 0.045);
      if (p.d < 0.4) continue;
      line(c, p.x, p.y, b.x, b.y, q.color, Math.max(0.8, p.s * 0.093 * q.life));
    }
  }
  // Project a simulated kick, its shadow on the pitch and its first meaningful endpoint.
  // ── Aim preview ──
  // Trajectory draws predicted motion. Change match.js for the actual flight. Keep the pass
  // uncertainty zone consistent with passError.
  trajectory(g) {
    if (g.scoreTime || g.restart || !g.control) return;
    const c = this.c,
      u = this.unit,
      b = g.ball,
      passing = g.setPiece?.kind === 'throw' || g.passHeld >= 0 || (g.me.keeper && g.charge < 0),
      charging = g.charge >= 0;
    const active = passing || charging || !!g.bend,
      late = charging && g.charge > g.shooting.late;
    const plan = this.passPreview = passing ? g.passPlan(this.frameReceiver) : null;
    const spec = plan?.spec ?? g.shotSpec(charging ? g.charge : g.shooting.early, true);
    const locked = !!(g.passLock && plan?.aim);
    // Cache identical preview paths while aiming from a stationary ball.
    const old = this.preview;
    if (
      !old ||
      old.player !== g.me ||
      old.x !== b.x ||
      old.z !== b.z ||
      old.y !== b.y ||
      old.vx !== g.me.vx ||
      old.vz !== g.me.vz ||
      old.spec.yaw !== spec.yaw ||
      old.spec.lift !== spec.lift ||
      old.spec.speed !== spec.speed ||
      old.spec.curl !== spec.curl ||
      old.spec.pass !== spec.pass ||
      old.spec.power !== spec.power ||
      old.spec.distance !== spec.distance
    )
      this.preview = {
        player: g.me,
        x: b.x,
        z: b.z,
        y: b.y,
        vx: g.me.vx,
        vz: g.me.vz,
        spec,
        result: forecast(b, g.me, spec),
      };
    const { path, event, travel } = this.preview.result;
    const tint = spec.perfect ? PERFECT_GOLD : late
      ? '#ff806c'
      : g.sweet
        ? LIME
        : g.powerMode
          ? POWER
          : passing
            ? spec.air
              ? '#9edbff'
              : '#53ffce'
            : g.bend
              ? '#65f4ff'
              : '#e3faff';
    const end = locked ? {...plan.aim,y:BALL} : path.at(-1),
      mark = this.project(end.x, end.y, end.z),
      foot = this.project(end.x, 0.02, end.z);
    const pts = path.map((a) => this.project(a.x, a.y, a.z)),
      grass = path.map((a) => this.project(a.x, 0.02, a.z));
    // Keep segments behind the lens out of the path, including blind passes.
    function stroke(list, col, width, pattern = []) {
      let pen = false;
      c.beginPath();
      for (const p of list) {
        if (p.d < 0.65) {
          pen = false;
          continue;
        }
        if (!pen) c.moveTo(p.x, p.y);
        else c.lineTo(p.x, p.y);
        pen = true;
      }
      c.lineWidth = width * u;
      c.strokeStyle = col;
      c.setLineDash(pattern.map((x) => x * u));
      c.stroke();
      c.setLineDash([]);
    }
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const opacity = active ? 1 : g.powerMode ? 0.68 : 0.42;
    if (spec.lift > 0.055 && active) {
      c.globalAlpha = 0.52;
      stroke(grass, '#071d2b', 3.15, [3, 6]);
      stroke(grass, tint, 1.5, [3, 6]);
      c.globalAlpha = 0.33;
      for (let i = 4; i < pts.length - 1; i += Math.max(4, Math.ceil(pts.length / 6))) {
        if (path[i].y > 0.33 && pts[i].d > 1) stroke([pts[i], grass[i]], tint, 1, [2, 4]);
      }
    }
    c.globalAlpha = opacity * 0.55;
    stroke(pts, '#011a36', active ? 5.6 : 3.8);
    c.globalAlpha = opacity;
    stroke(pts, tint, active ? 3.2 : 1.85);
    c.lineDashOffset = -g.time * 24 * u;
    stroke(pts, '#ffffff', active ? 1.65 : 1.1, [6, 11]);
    c.lineDashOffset = 0;
    if (mark.d > 0.7 && foot.d > 0.7) {
      const uncertainty = targetRadius(g.charge, g.shooting.late);
      const radius = clamp(foot.s * uncertainty, 11 * u, late ? 83 * u : 25 * u);
      const vertical = radius * clamp(this.cam.y / Math.max(foot.d, 1), 0.28, 0.86);
      c.globalAlpha = active ? 0.92 : 0.5;
      if (locked) {
        // Project a circle in metres, not a fixed-size sight. Only the
        // central pip has a minimum screen size, including at zero error.
        const q = this.project(plan.q.x,0.05,plan.q.z);
        if (plan.lead>TUNE.lead.threshold && q.d>1) {
          stroke([q,foot],'#051833bc',4);
          stroke([q,foot],LIME,1.75,[4,6]);
        }
        this.passZone(plan.aim,plan.spread,tint,foot);
      } else {
        oval(c, foot.x, foot.y, radius, vertical, tint + '29', '#021b37d9', 4 * u);
        if (late) c.setLineDash([5 * u, 5 * u]);
        oval(c, foot.x, foot.y, radius, vertical, null, tint, 2.2 * u);
        c.setLineDash([]);
      }
      if (end.y > 0.31) stroke([foot, mark], tint, 1.6, [3, 4]);
      oval(c, mark.x, mark.y, 4.35 * u, 4.35 * u, tint, '#021835', 1.5 * u);
      if (active) {
        const description = late
          ? 'ESTIMATE'
          : event === 'bounce'
            ? 'BOUNCE'
            : event === 'goalLine'
              ? 'GOAL LINE'
              : event === 'line'
                ? 'BOUNDARY'
                : event === 'receive'
                  ? 'RECEIVE'
                  : 'ROLL';
        const text = locked ? (plan.lead>TUNE.lead.threshold ? 'PASS' : 'LOCK') + '   ' + Math.round(spec.distance) + ' m'
          : description + '   ' + Math.round(travel) + ' m';
        const x = clamp(mark.x + (mark.x < this.w * 0.5 ? 1 : -1) * 87 * u, 72 * u, this.w - 72 * u);
        const y = clamp(mark.y - 19 * u, 87 * u, this.h - 172 * u);
        if (mark.x > 0 && mark.x < this.w && mark.y > 0 && mark.y < this.h) {
          c.save();
          c.translate(x, y);
          c.scale(u, u);
          this.panel(-60, -12, 120, 24, '#041127eb');
          this.label(text, 0, -1, 15, tint, 'center', true);
          c.restore();
        }
      }
    }
    c.restore();
  }
  passZone(point,spread,tint,foot) {
    if (!(spread>0)) return;
    const ink = spread>2.5 ? '#ffb269' : tint;
    const stroke = this.unit/Math.max(1,foot.s);
    this.circle(point.x,point.z,spread,4*stroke,'#031329cc',ink+'36');
    this.circle(point.x,point.z,spread,2*stroke,ink);
  }
  cameraInfo(g) {
    const c = this.c,
      w = this.w,
      h = this.h,
      u = this.unit;
    if (!g.scoreTime && !g.restart && g.control) {
      const q = this.frameReceiver;
      if (q) {
        const pos = this.project(q.x, 0, q.z);
        if (pos.d > 1 && pos.x > 12 && pos.x < w - 12 && pos.y < h - 25) {
          this.circle(
            q.x,
            q.z,
            Math.max(0.62, (10 * u) / pos.s),
            Math.max(0.035, (1.5 * u) / pos.s),
            this.offsideWarning ? '#ff9a67' : BLUE,
            this.offsideWarning ? '#ff71394a' : '#4bfaff33'
          );
        } else {
          const right = wrap(Math.atan2(q.x - g.me.x, q.z - g.me.z) - this.cam.yaw) > 0;
          c.save();
          c.translate(right ? w - 62 * u : 62 * u, h * 0.48);
          c.scale(u, u);
          this.panel(-40, -14, 80, 28, '#041127cf');
          this.label(this.offsideWarning ? 'OFFSIDE' : 'PASS  ' + q.name.slice(0, 7),
            0, 0, 16, this.offsideWarning ? '#ff9a67' : BLUE, 'center', true);
          c.scale(right ? 1 : -1, 1);
          polygon(c, [47, -6, 54, 0, 47, 6], BLUE);
          c.restore();
        }
      }
    }
    if (w < 620 || g.scoreTime || g.pens || g.setPiece?.kind === 'penalty' || g.penaltyFlight) return;
    c.save();
    c.translate(w - 117 * u, h - 67 * u);
    c.scale(u, u);
    this.panel(-83, -36, 166, 72, '#041126e5');
    if (this.zoomTimer > 0) {
      this.label(this.zoom >= this.maxZoom ? 'MAX ZOOM' : 'CAMERA', -63, -15, 16, BLUE, 'left', true);
      this.label(Math.round(this.zoom) + ' m', 63, -15, 16, 'white', 'right');
      c.fillStyle = '#314565';
      c.fillRect(-63, 5, 126, 5);
      c.fillStyle = LIME;
      c.fillRect(-63, 5, (126 * Math.log(this.zoom / TUNE.camera.minZoom)) / Math.log(this.maxZoom / TUNE.camera.minZoom), 5);
    } else {
      const t = g.control ? this.frameReceiver : null;
      this.label(
        this.offsideWarning ? 'OFFSIDE' : g.control ? (t ? (g.passLock ? 'LOCK   ' : 'PASS   ') + t.name.slice(0, 9) : 'PASS TO SPACE') : 'TO BALL',
        -60,
        -14,
        17,
        this.offsideWarning ? '#ff9a67' : g.control ? BLUE : LIME,
        'left',
        true
      );
      const point = (g.passLock && this.passPreview?.aim) || t || g.ball;
      const a = wrap(Math.atan2(point.x - g.me.x, point.z - g.me.z) - this.cam.yaw);
      const tag = g.setPiece?.kind === 'throw' && g.control ? 'THROW' : g.control
        ? g.passHeld >= 0
          ? g.loftPass
            ? 'LOFT'
            : 'GROUND'
          : 'TAP  /  HOLD'
        : Math.round(dist(g.me, g.ball)) + ' m';
      this.label(tag, -60, 11, 16, '#e2ecff', 'left');
      c.translate(47, 1);
      oval(c, 0, 0, 19, 19, '#10243c', '#43668b', 1);
      c.rotate(g.control && !t ? 0 : a);
      polygon(c, [0, -13, 8, 9, 0, 5, -8, 9], g.control ? BLUE : LIME);
    }
    c.restore();
  }
  // The displayed green interval must match the active player's TEC thresholds.
  // ── Timing meter ──
  // Edit sizing, colors and label positions here. Green and gold release boundaries come from
  // stats.js.
  meter(g) {
    if (g.scoreTime || g.restart) return;
    const c = this.c,
      u = this.unit,
      on = g.charge >= 0;
    if (g.passHeld >= 0) {
      c.save();
      c.translate(this.w * 0.5, this.h - 126 * u);
      c.scale(u, u);
      const air = g.loftPass,
        color = g.powerMode ? POWER : air ? '#9edbff' : '#53ffce';
      const plan = g.passLock && this.passPreview;
      if (plan?.aim) {
        this.panel(-160,-53,320,86,'#031028f0');
        this.label('LEAD   '+plan.lead.toFixed(1)+' m',-140,-34,17,LIME,'left',true);
        this.label(plan.spread ? 'RADIUS   '+(plan.spread<0.05 ? '<0.1' : plan.spread.toFixed(1))+' m' : 'NO SPREAD',
          137,-34,17,plan.spread>2.5 ? '#ffb269' : '#f2fbff','right',true);
        c.fillStyle='#26405f'; c.fillRect(-140,-21,280,1);
      } else this.panel(-160, -21, 320, 54, '#031028f0');
      this.label(
        g.setPiece?.kind === 'corner' ? air ? 'CROSS' : 'SHORT CORNER' :
        g.setPiece?.kind === 'throw' ? air ? 'LONG THROW' : 'THROW-IN' : g.powerMode ? (air ? 'LINE LOB' : 'LINE PASS') : air ? 'LOFTED PASS' : 'GROUND PASS',
        -140,
        -5,
        19,
        color,
        'left',
        true
      );
      this.label(
        g.setPiece?.kind === 'corner' ? air ? 'RELEASE' : 'HOLD TO CROSS' :
        g.setPiece?.kind === 'throw' ? air ? 'RELEASE' : 'HOLD FOR LONG' :
          g.passLock?.height >= 0 ? 'WHEEL SET' :
          g.bend ? (g.bend < 0 ? 'CURL LEFT' : 'CURL RIGHT') : air ? 'RELEASE' : 'HOLD FOR LOFT',
        137,
        -5,
        16,
        'white',
        'right'
      );
      c.fillStyle = '#314565';
      c.fillRect(-140, 11, 280, 7);
      c.fillStyle = color;
      c.fillRect(-140, 11, 280 * (g.passLock?.height >= 0 ? Number(air) : clamp(g.passHeld / AIR_PASS)), 7);
      c.restore();
      return;
    }
    if (on || g.kickTime > 0) {
      const q = on ? clamp(g.charge / TUNE.shooting.meterSeconds) : g.kickMark;
      const stats = g.shooting;
      const zone = perfectShotWindow(stats);
      const gold = on ? g.perfect : g.kickLabel === 'PERFECT';
      const bonus = '+' + PERFECT_SHOT_BONUS_PERCENT + '%';
      let tint = g.kickColor, str = g.kickLabel;
      if (on) {
        tint = g.powerMode ? POWER : BLUE;
        str = g.powerMode ? 'POWER SHOT' : g.bend < 0 ? 'CURL LEFT' : g.bend > 0 ? 'CURL RIGHT' : 'KICK POWER';
        if (g.charge > stats.late) {
          tint = '#ff755c';
          str = 'LATE';
        } else if (g.sweet) {
          tint = gold ? PERFECT_GOLD : LIME;
          str = gold ? 'RELEASE  ' + bonus : 'RELEASE';
        }
      }
      c.save();
      c.translate(this.w * 0.5, this.h - 126 * u);
      c.scale(u, u);
      if (!on) c.globalAlpha = clamp(g.kickTime * 5);
      this.panel(-160, -21, 320, 54, '#031028f0');
      this.label(str, -140, -6, 18, tint, 'left', true);
      if (on) {
        const lift = g.shotSpec(g.shooting.early, true).lift;
        this.label(lift < 0.034 ? 'GROUND' : lift < 0.22 ? 'DRIVE' : 'LOFT', 137, -6, 16, '#daeaff', 'right');
      } else if (gold) {
        this.label(bonus + ' SPEED', 137, -6, 16, PERFECT_GOLD, 'right', true);
      } else this.label(Math.round(100 * q) + '%', 137, -6, 16, '#fff', 'right');
      const start = -142,
        width = 281,
        a = clamp(stats.early / TUNE.shooting.meterSeconds),
        b = clamp(stats.late / TUNE.shooting.meterSeconds);
      c.fillStyle = '#314565';
      c.fillRect(start, 10, width, 10);
      c.fillStyle = g.powerMode ? '#ff9b32' : '#119ee8';
      c.fillRect(start, 10, width * Math.min(q, a), 10);
      c.fillStyle = LIME;
      c.fillRect(start + width * a, 10, width * (b - a), 10);
      c.fillStyle = '#d5414e';
      c.fillRect(start + width * b, 10, width * (1 - b), 10);
      // A raised gold band with dark edges stays distinct from green
      // even when the white timing marker is directly over the center.
      if (zone) {
        const left = start + width * clamp(zone.start / TUNE.shooting.meterSeconds);
        const size = width * (clamp(zone.end / TUNE.shooting.meterSeconds) - clamp(zone.start / TUNE.shooting.meterSeconds));
        c.fillStyle = '#281b04';
        c.fillRect(left - 1.5, 6, size + 3, 18);
        c.fillStyle = PERFECT_GOLD;
        c.fillRect(left, 7, size, 16);
        c.fillStyle = '#fff0a0';
        c.fillRect(left, 7, size, 2);
      }
      const x = start + width * q;
      c.fillStyle = '#031028';
      c.fillRect(x - 3, 5, 6, 21);
      c.fillStyle = 'white';
      c.fillRect(x - 2, 6, 4, 19);
      polygon(c, [x - 5, 3, x + 5, 3, x, 8], 'white');
      c.restore();
    }
  }
  reticleY() {
    return this.h * 0.5 - this.focal * 0.211 * clamp(16 / this.cam.range, 0.16, 1);
  }
  // Score the projected torso, not distance to the ball. Reject off-camera
  // targets and retain the current marker in a small dead band at crossings.
  // ── Switch marker and nameplates ──
  // pickSwitch chooses the candidate. labels draws its indicator. TRACK_KEEPERS controls
  // eligibility.
  pickSwitch(g) {
    if (g.restart || g.scoreTime || g.done || g.setPiece || g.penaltyFlight || g.pens) return -1;
    const x = this.w / 2,
      y = this.reticleY();
    let winner = -1,
      cost = Infinity;
    for (const q of g.players) {
      if (q === g.me || q.team !== g.me.team || (q.keeper && (!TRACK_KEEPERS || !g.manualKeeper))) continue;
      const a = this.project(q.x, 1.05 + (q.jumpY || 0), q.z);
      if (a.d < 1.1 || a.x < 6 || a.x > this.w - 6 || a.y < 4 || a.y > this.h - 5) continue;
      const dx = a.x - x,
        dy = a.y - y;
      const score = length2(dx, dy) - (q.id === g.switchId ? 7 * this.unit : 0);
      if (score < cost) {
        winner = q.id;
        cost = score;
      }
    }
    return winner;
  }
  labels(g) {
    // Project names independently of jersey art. Stack crowded labels and
    // draw a leader to the correct athlete, including both keepers.
    const c = this.c,
      u = Math.max(0.88, this.unit),
      placed = [];
    const entries = g.players
      .map((p) => ({ p, a: this.project(p.x, (p.jumpY || 0) + (p.keeper ? 2.25 : 2.08), p.z) }))
      .sort((a, b) => Number(b.p === g.me) - Number(a.p === g.me) || a.a.d - b.a.d);
    for (const { p, a } of entries) {
      if ((g.setPiece?.kind === 'penalty' || g.penaltyFlight) && p !== g.me &&
          p !== (g.setPiece || g.penaltyFlight).keeper && p !== (g.setPiece || g.penaltyFlight).taker) continue;
      if (a.d < 0.55 || a.x < 0 || a.x > this.w || a.y < -3 || a.y > this.h) continue;
      const active = p === g.me,
        marked = p.id === g.switchId,
        col = active ? LIME : p.team ? '#ff8290' : '#76e2ff';
      const size = active ? 18 : a.d < 30 ? 16 : 14,
        name = p.name.toUpperCase();
      c.save();
      c.scale(u, u);
      c.font = 'italic 700 ' + size + 'px Barlow,sans-serif';
      const widths = (this.nameWidths ??= new Map()),
        key = size + '|' + name;
      let w = widths.get(key);
      if (!w) {
        w = c.measureText(name).width + 14;
        if (widths.size > 512) widths.clear();
        widths.set(key, w);
      }
      const h = size + 6;
      let x = clamp(a.x / u, w / 2 + 3, this.w / u - w / 2 - 3),
        y = clamp(a.y / u - 16, h / 2 + 3, this.h / u - h);
      const nearScore = Math.abs(x - this.w / u / 2) < 192;
      const top = nearScore ? (g.pens ? 164 : g.setPiece || g.noticeTime > 0 ? 130 : g.me.keeper && g.control ? 115 : 82) : 16;
      for (let j = 0; j < 24; j++) {
        if (y < top) y = Math.max(top, a.y / u + 33 + j * 5);
        const hit = placed.find(
          (o) => Math.abs(o.x - x) < (o.w + w) / 2 + 2 && Math.abs(o.y - y) < (o.h + h) / 2 + 1
        );
        if (!hit) break;
        y = hit.y - (h + hit.h) / 2 - 2;
        if (y < top) {
          x = clamp(x + (x > this.w / u / 2 ? 1 : -1) * (w + 7), w / 2 + 3, this.w / u - w / 2 - 3);
          y = top + 5;
        }
      }
      placed.push({ x, y, w, h });
      line(c, a.x / u, a.y / u, x, y, col + 'b0', 1);
      c.translate(x, y);
      this.panel(-w / 2, -h / 2, w, h, active ? '#05152af2' : p.team ? '#340d24d9' : '#061833d9');
      c.fillStyle = col;
      c.fillRect(-w / 2, -h / 2, 2.6, h);
      this.label(name, 0, 0, size, active ? LIME : 'white', 'center', true);
      // One small chevron. The moving target keeps its normal team label
      // and never competes with the pass indicator or the controlled player.
      if (marked) {
        const y0 = h * 0.5;
        polygon(c, [-6,y0-1, 0,y0+2, 6,y0-1, 6,y0+2, 0,y0+6, -6,y0+2], '#ffe584', '#282114bf', 1);
      }
      c.restore();
    }
  }
  label(str, x, y, size, col = 'white', align = 'center', italic = false, stroke = false, maxWidth) {
    const c = this.c;
    c.font = (italic ? 'italic ' : '') + '700 ' + size + 'px Barlow, sans-serif';
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (stroke) {
      c.lineWidth = 4;
      c.strokeStyle = '#04132bb5';
      c.strokeText(str, x, y);
    }
    c.fillStyle = col;
    if (maxWidth) c.fillText(str, x, y, maxWidth);
    else c.fillText(str, x, y);
  }
  panel(x, y, w, h, col) {
    const d = Math.min(10, h * 0.18);
    polygon(this.c, [x + d, y, x + w + d, y, x + w - d, y + h, x - d, y + h], col);
  }
  kickMode(g) {
    const c = this.c,
      u = this.unit,
      key = g.keys.label('mode').toUpperCase();
    const power = g.powerMode,
      col = power ? POWER : BLUE;
    c.save();
    c.translate(41 * u, this.h - 152 * u);
    c.scale(u, u);
    if (g.modeFlash > 0) {
      c.save();
      c.globalAlpha = g.modeFlash;
      this.panel(-4, -4, 224, 47, col);
      c.restore();
    }
    this.panel(0, 0, 217, 39, '#041126ef');
    this.panel(0, 0, 4, 39, col);
    c.lineCap = 'round';
    c.strokeStyle = col;
    c.lineWidth = 2.6;
    c.beginPath();
    c.moveTo(16, 28);
    if (power || !g.bend) c.lineTo(44, 11);
    else if (g.bend < 0) c.quadraticCurveTo(12, 8, 44, 11);
    else c.quadraticCurveTo(44, 32, 44, 11);
    c.stroke();
    oval(c, 44, 11, 4, 4, '#fff', col, 1.6);
    if (power) {
      line(c, 15, 21, 32, 11, col, 1.3);
      line(c, 29, 28, 45, 18, col, 1.3);
    }
    this.label(
      power ? 'POWER' : g.bend < 0 ? 'CURL LEFT' : g.bend > 0 ? 'CURL RIGHT' : 'NORMAL',
      55,
      18,
      g.bend ? 19 : 21,
      col,
      'left',
      true
    );
    c.font = '700 15px Barlow';
    const width = Math.max(48, c.measureText(key).width + 14);
    this.panel(201 - width, 8, width, 23, '#254261');
    this.label(key, 201 - width / 2, 18, 15, 'white', 'center');
    c.restore();
  }
  // One row per outfielder, in the same order as the lineup screen. The
  // player can keep the pointer captured and choose while aiming the kick.
  // ── Set-piece panel and HUD ──
  // The taker list uses lineup slots. Check the ten-row layout at small resolutions and with
  // long names.
  takerPanel(g) {
    if (!g.canChooseTaker()) return;
    const c=this.c, rows=g.field[g.me.team], count=rows.length;
    const width=300, height=77+count*26;
    const scale=Math.min(this.unit, this.w*.37/width, this.h*.58/height);
    const left=Math.max(8,22*scale), top=(this.h-height*scale)/2;
    c.save();
    c.translate(left,top); c.scale(scale,scale);
    this.panel(0,0,width,height,'#03152bf5');
    this.panel(0,0,4,height,g.me.team?'#ff526e':'#44b9ff');
    this.label(g.pens?'SHOOTOUT  /  TAKER':'KICK TAKER',14,19,20,'#f2f8ff','left',true);
    this.label(g.keys.label('swap').toUpperCase()+'  NEXT',width-12,19,15,LIME,'right',true);
    this.label('KEY     PLAYER',15,43,13,'#a6c8f4','left');
    this.label('PWR',197,43,13,'#a6c8f4');
    this.label('TEC',237,43,13,'#a6c8f4');
    this.label('CRV',276,43,13,'#a6c8f4');
    for (const [i,p] of rows.entries()) {
      const current=p===g.me, available=g.takerEligible(p), y=66+i*26;
      if (current) this.panel(9,y-12,width-17,24,LIME);
      const color=current?'#071931':available?'#edf6ff':'#7189a0';
      this.label(String((i+1)%10),23,y,16,color);
      this.label(p.name.slice(0,12),43,y,16,color,'left',current,false,133);
      if (available) {
        for (const [j,key] of ['strength','tec','finesse'].entries())
          this.label(String(Math.round(p.ratings[key])),197+j*39.5,y,16,color);
      } else this.label('USED',width-17,y,14,'#97abc2','right');
    }
    this.label('NUMBER TO SELECT   /   AIM TO KICK',width/2,height-11,13,'#8fcaff');
    c.restore();
  }
  hud(g) {
    const u = this.unit,
      c = this.c,
      w = this.w,
      h = this.h,
      k = g.keys,
      training = g.practice;
    c.save();
    c.fillStyle = grad(c, 0, h, [
      [0, '#00092362'],
      [0.23, '#00092300'],
      [0.65, '#000d2000'],
      [1, '#00091b98'],
    ]);
    c.fillRect(0, 0, w, h);
    c.translate(w / 2, 24 * u);
    c.scale(u, u);
    const sec = Math.ceil(g.clock),
      clock = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    if (training) {
      const defending = g.gkDrill || g.drill === 'defend';
      const score = g.score[defending ? 1 : 0];
      this.panel(-182, 0, 364, 50, '#031127f5');
      this.panel(-182, 0, 123, 50, g.gkDrill ? '#7829d7' : '#1550ef');
      this.panel(-182,48,364,2,'#93dbff91');
      this.label(g.gkDrill ? 'PLAY GK' : 'TRAINING', -120, 24, 23, 'white', 'center', true);
      const items = [[score,defending ? 'CONCEDED' : 'GOALS'], [g.trainingSaves,'SAVES'], [g.trainingShots,'SHOTS']];
      items.forEach(([value, key],i)=>{
        this.label(value,-14+76*i,17,24,i===(defending?1:0)?LIME:'white');
        this.label(key,-14+76*i,37,13,'#a6c8f4');
      });
    } else {
      this.panel(-176, -2, 352, 55, '#a0eaff70');
      this.panel(-173, 0, 346, 50, '#05122af5');
      this.panel(-173, 0, 78, 50, '#1756ff');
      this.panel(95, 0, 78, 50, '#e32648');
      this.label(g.careerCodes?.[0] || 'BLUE', -134, 24, 23, 'white', 'center', true);
      this.label(g.careerCodes?.[1] || 'RED', 134, 24, 23, 'white', 'center', true);
      if (g.multiplayer) {
        const x = g.me.team ? 134 : -134;
        this.panel(x - 35, 49, 70, 4, LIME);
      }
      this.label(g.score[0], -70, 24, 32);
      this.label(g.score[1], 70, 24, 32);
      this.panel(-44, 0, 88, 50, '#02091d');
      const et = g.phase === 'et1' || g.phase === 'et2';
      if (et) this.label(g.phase === 'et1' ? 'ET  1' : 'ET  2', 0, 11, 14, LIME);
      this.label(g.pens ? 'PENS' : clock, 0, et ? 33 : 24, et ? 22 : 26,
        g.pens ? LIME : sec <= 30 ? '#ff9296' : 'white');
      if (g.pens) {
        const ps = g.pens;
        this.panel(-146, 54, 292, 32, '#03112df5');
        for (const team of [0, 1]) {
          const side = team ? 1 : -1;
          this.label(ps.goals[team], side * 122, 70, 22, team ? '#ff8992' : '#79e8ff');
          this.label(ps.taken[team] + ' TAKEN', side * 78, 70, 13, '#e0edff');
        }
        this.label(Math.min(...ps.taken) >= 5 && !g.clinched() ? 'SUDDEN' : 'KICKS', 0, 70, 14, LIME);
      }
    }
    if (g.wait) {
      const str = g.gkDrill ? 'MOVE TO START   /   ' + k.label('tackle').toUpperCase() + ' TO DIVE' : g.drill
        ? (g.drill === 'attack' ? 'DRIBBLE' : 'TACKLE') +
          '    /    MOVE TO START    /    ' +
          k.label('reset').toUpperCase() +
          ' TO RETRY'
        : [k.label('up'), k.label('left'), k.label('down'), k.label('right')].join('  ') +
          '    /    MOVE TO START';
      const width = Math.max(213, str.length * 7.7);
      this.panel(-width / 2, 65, width, 32, '#020e27dc');
      this.label(str, 0, 80, 17, LIME, 'center', true);
    } else {
      const a = g.setPiece || g.penaltyFlight;
      const y = g.pens ? 108 : 77;
      let title = '', color = LIME;
      const pause = g.restart;
      if (pause && ['out','throw','corner','goalKick','extraTime'].includes(pause.kind)) {
        const label = pause.kind === 'extraTime' ? 'EXTRA TIME   /   ' + (g.phase === 'et1' ? 'FIRST HALF' : 'SECOND HALF')
          : pause.kind === 'out' ? 'OUT OF PLAY' :
            RESTART_NAMES[pause.kind].toUpperCase() + '   /   ' + (pause.team ? 'RED' : 'BLUE');
        title = label + '    ·    ' + Math.ceil(pause.time) + 's';
        if (pause.team && pause.kind !== 'extraTime') color = '#ffcb96';
      } else if (g.pens?.result) {
        title = (g.pens.team ? 'RED' : 'BLUE') + '   /   ' + g.pens.result.toUpperCase();
        if (g.pens.result !== 'Goal') color = '#ffc391';
      } else if (a) {
        const penalty = a.kind === 'penalty', taking = a.team === g.me.team;
        const key = action => k.label(action).toUpperCase();
        const hint = g.aiTakes?.() ? 'TEAMMATE TO PLAY' : taking ? penalty ? key('shoot') + '  SHOOT'
          : a.kind === 'corner' ? key('pass') + '  SHORT  /  HOLD TO CROSS'
          : a.kind === 'throw' ? key('pass') + '  THROW  /  HOLD FOR LONG'
          : key('pass') + '  PASS' + (a.kind === 'indirect' ? ' TO A TEAMMATE' : '     ' + key('shoot') + '  SHOOT')
          : penalty && !g.manualKeeper ? 'AI KEEPER' : penalty ? key('left') + ' / ' + key('right') + '  MOVE     ' + key('tackle') + '  DIVE'
          : (a.team ? 'RED' : 'BLUE') + ' TO PLAY';
        title = RESTART_NAMES[a.kind].toUpperCase() + '    /    ' + hint;
        if (g.setPiece && (taking || g.multiplayer || a.kind === 'free' || a.kind === 'indirect')) title += '    ' + Math.ceil(a.time) + 's';
        if (!taking) color = '#ffcb96';
      } else if (this.offsideWarning && g.passHeld >= 0) {
        title = 'OFFSIDE   /   ' + this.frameReceiver.name.toUpperCase();
        color = '#ffaf69';
      } else if (g.gkDrill && g.owner?.shotLoad > 0 && !g.restart) {
        title = 'GET SET';
        color = '#ffcf76';
      } else if (g.noticeTime > 0 && (training || !(g.control && g.me.keeper))) {
        title = g.lastEvent.toUpperCase();
        color = g.noticeColor;
      }
      if (title) {
        c.font = 'italic 700 18px Barlow, sans-serif';
        const span = Math.max(148, c.measureText(title).width + 40);
        this.panel(-span / 2, y - 16, span, 32, '#04172ef2');
        this.label(title, 0, y, 18, color, 'center', true);
      }
    }
    c.restore();
    c.save();
    this.takerPanel(g);
    c.translate(35 * u, h - 105 * u);
    c.scale(u, u);
    const p = g.me;
    this.panel(0, 0, 217, 76, '#041126e5');
    this.panel(0, 0, 53, 76, p.team ? '#d82245' : '#1248e8');
    this.label('' + p.num, 26, 34, 41, 'white', 'center', true);
    this.label('SPRINT', 71, 18, 16, 'white', 'left', true);
    this.label(k.label('sprint').toUpperCase(), 198, 18, 15, '#a1bcdf', 'right');
    c.fillStyle = '#33405a';
    c.fillRect(69, 32, 130, 6);
    c.fillStyle = p.tired ? RED : LIME;
    c.fillRect(69, 32, p.energy * 130, 6);
    const combo = g.control && g.tapMove && p.move && p.move.t < 0.34;
    const support = !g.control && g.owner?.team === p.team;
    const set = g.setPiece || g.penaltyFlight;
    const taking = set?.team === p.team;
    const defendingPenalty = set?.kind === 'penalty' && !taking;
    const airborne = !!(p.jumpY || p.jumpV);
    const action = airborne ? p.nod ? 'HEADER' : 'AIRBORNE' : set ? defendingPenalty ? (g.manualKeeper ? 'DIVE' : 'AI GK') : !taking ? 'DEFEND' :
      set.kind === 'throw' ? 'THROW' : set.kind === 'indirect' ? 'PASS' : set.kind === 'corner' ? 'CROSS' : 'SHOOT'
      : p.keeper && g.control ? 'PASS' : p.keeper && !support ? 'DIVE' : support
      ? 'CALL PASS'
      : g.control
        ? MOVES[
            chosen(p, combo ? 'double' : p.fast ? 'sprint' : p.run > 0.15 ? 'move' : 'stand')
          ].toUpperCase()
        : p.fast
          ? 'SLIDE'
          : 'POKE';
    const cooldown = airborne || set || support || (p.keeper && g.control) ? 0
      : !p.keeper && !g.control && p.fast ? Math.max(p.slideRest, p.cool) : p.cool;
    this.label(action, 63, 55, 16, combo ? LIME : cooldown ? '#7d91a9' : BLUE, 'left', true);
    this.label(
      airborne ? Math.round(p.jumpY * 100) + ' cm' : set ? defendingPenalty ? (g.manualKeeper ? k.label('tackle').toUpperCase() : '') : !taking ? '' :
          k.label(['throw', 'indirect', 'corner'].includes(set.kind) ? 'pass' : 'shoot').toUpperCase()
        : support || (p.keeper && g.control)
        ? k.label('pass').toUpperCase()
        : combo
          ? 'AGAIN'
          : cooldown
            ? cooldown.toFixed(1) + 's'
            : k.label(g.control ? 'dribble' : 'tackle').toUpperCase(),
      193,
      55,
      15,
      'white',
      'right'
    );
    c.restore();
    if (p.profile || g.field[p.team].length > 1) {
      c.save();
      c.translate(46 * u, h - 184 * u);
      c.scale(u, u);
      this.panel(0, 0, 217, 28, '#041126ef');
      this.label(p.name.toUpperCase(), 13, 13, p.name.length > 9 ? 14 : 17, 'white', 'left', true);
      if (g.careerCodes) {
        const line = g.liveGrade();
        this.panel(0, -30, 217, 27, '#071631ed');
        this.label('PRO   ' + line.rating.toFixed(1) + '     TEAM   ' + Career.grade(line.team), 13, -17, 16, LIME, 'left');
      }
      const tag = g.careerLock ? 'PRO' :
        g.field[p.team].length > 1
          ? k.label('lock').toUpperCase() + '  ' + (g.playerLock ? 'LOCKED' : 'AUTO')
          : '#' + p.num;
      this.label(tag, 204, 13, 14, g.playerLock ? LIME : '#a1bcdf', 'right');
      c.restore();
    }
    // Keep the current mentality visible next to the lineup, including
    // while waiting for kickoff or during goalkeeper distribution.
    if (!training && g.size > 1 && w >= 620) {
      const plan = PLANS[g.plans[p.team]];
      c.save();
      c.translate(w - 194 * u, h - 143 * u);
      c.scale(u, u);
      this.panel(0, 0, 166, 30, '#041126ef');
      this.label(k.label('plan').toUpperCase(), 13, 15, 15, LIME, 'left', true);
      this.label(plan.label.toUpperCase(), 151, 15, 17, 'white', 'right', true);
      c.restore();
    }
    if (g.gkDrill) {
      c.save();
      c.translate(41 * u, h - 152 * u);
      c.scale(u,u);
      const recovery = clamp(p.cool / 1.15);
      this.panel(0,0,217,39,'#041126ef');
      this.panel(0,0,4,39,'#b388ff');
      this.label('GK',23,18,22,'#caaaff','center',true);
      this.label(recovery ? 'RECOVERING' : 'READY',50,18,19,recovery?'#c1d2e3':LIME,'left',true);
      for (let i=0; i<6; i++) this.panel(145+i*10,13,7,13,i<6*(1-recovery)?'#a77cff':'#325074');
      c.restore();
    } else if (g.setPiece?.kind !== 'throw' && (!g.pens || g.control)) this.kickMode(g);
    this.cameraInfo(g);
    if (p.keeper && g.control && !g.scoreTime && !g.restart && !training) {
      const secs = Math.max(0, Math.ceil(KEEPER_LIMIT - p.hold));
      c.save();
      c.translate(w / 2, 79 * u);
      c.scale(u, u);
      const timed = g.multiplayer && secs <= 3;
      this.panel(-166, 0, 332, 31, '#041126ef');
      this.panel(-166, 0, 5, 31, timed ? POWER : LIME);
      this.label('GK', -151, 15, 17, LIME, 'left', true);
      const q = this.frameReceiver;
      const text = g.charge >= 0 ? 'CLEARANCE' : q ? q.name.toUpperCase() + '   ' +
        Math.round(dist(g.ball, q)) + ' m' : 'PASS TO SPACE';
      this.label(text, -116, 15, 16, 'white', 'left', true);
      this.label(g.multiplayer ? secs + 's' : 'AIM', 148, 15, 16, timed ? POWER : BLUE, 'right');
      c.restore();
    }
    if (k.hints && w > 610 && !g.setPiece && !g.penaltyFlight && !g.pens) {
      const actions = g.control
        ? [
            [k.label('shoot'), p.keeper ? 'Clear' : g.powerMode ? 'Power shot' : 'Shoot'],
            [k.label('pass'), g.powerMode ? 'Line pass / lob' : 'Tap / hold pass'],
          ]
        : [
            [k.label('swap'), 'Switch'],
            g.owner?.team === p.team ? [k.label('pass'), 'Call pass'] : [k.label('tackle'), p.keeper ? 'Dive' : 'Tackle'],
          ];
      if (g.control && !g.powerMode) actions.push([k.label('curlL') + ' / ' + k.label('curlR'), 'Curl']);
      if (g.control && !p.keeper) actions.push([k.label('dribble') + ' ×2', MOVES[chosen(p, 'double')]]);
      if (!g.careerLock && g.manualKeeper && !g.gkDrill && (p.keeper || (!g.control && g.keep[p.team])))
        actions.push([k.label('keeper'), p.keeper ? 'Outfield' : 'Keeper']);
      if (!g.careerLock && g.field[p.team].length > 1) actions.push([k.label('lock'), g.playerLock ? 'Unlock' : 'Lock']);
      else if (!g.control) actions.shift();
      if (g.gkDrill) actions.splice(0, actions.length, [k.label('left') + ' / ' + k.label('right'),'Move'], [k.label('tackle'),'Dive']);
      if (airborne && !g.control) {
        actions.splice(0,actions.length,['Mouse','Aim header'],['Auto','Foot trap']);
      } else if (airborne) actions.length = 2;
      else actions.splice(2, 0, [k.label('jump'), p.jumpRest ? 'Jump ' + p.jumpRest.toFixed(1) + 's' : 'Jump']);
      actions.push([k.label('center'), 'Recenter']);
      if (training) actions.push([k.label('reset'), 'Reset']);
      if (g.passLock && g.control) actions.splice(0,actions.length,
        ['Mouse','Lead'],['Scroll down','Ground'],['Scroll up','Loft'],[k.label('pass'),'Release']);
      c.save();
      c.font = '700 17px Barlow';
      let parts = actions.map(([s, b]) => [
        s,
        b,
        c.measureText(s.toUpperCase()).width + 17,
        c.measureText(b).width + 25,
      ]);
      let width = parts.reduce((v, it) => v + it[2] + it[3], 5);
      const scale = Math.min(u, (w - 448 * u) / width);
      c.translate(w * 0.5 + 31 * u, h - 51 * u);
      c.scale(scale, scale);
      this.panel(-width / 2, -22, width, 44, '#030e24dc');
      let x = -width / 2 + 14;
      for (const [key, str, b, a] of parts) {
        this.panel(x, -12, b, 24, '#264065');
        this.label(key.toUpperCase(), x + b / 2, 0, 15, '#eefaff');
        this.label(str, x + b + 8, 0, 17, 'white', 'left');
        x += b + a;
      }
      c.restore();
    }
    if (!g.control && !g.scoreTime && !g.restart) {
      const t = this.project(g.ball.x, g.ball.y, g.ball.z);
      if (t.d < 1 || t.x < 0 || t.x > w || t.y < 0 || t.y > h) {
        const a = wrap(Math.atan2(g.ball.x - p.x, g.ball.z - p.z) - this.cam.yaw);
        c.save();
        c.translate(w * 0.5 + Math.sin(a) * w * 0.36, h * 0.5 - Math.cos(a) * h * 0.27);
        c.scale(u, u);
        this.panel(-35, -15, 70, 30, '#02102ce6');
        this.label('BALL', 0, 0, 17, LIME);
        c.rotate(a);
        polygon(c, [-7, -22, 0, -32, 7, -22], LIME);
        c.restore();
      }
    }
    if (g.scoreTime > 0) {
      c.save();
      c.translate(w / 2, h * 0.4);
      c.scale(u, u);
      c.rotate(-0.054);
      const win = g.scored === g.me.team;
      this.panel(-255, -66, 510, 132, win ? '#0b42ffed' : '#df1744ec');
      this.panel(-272, -74, 544, 5, win ? LIME : 'white');
      this.label('GOAL!', 0, -10, 109, 'white', 'center', true);
      this.label(
        training
          ? g.gkDrill || g.drill === 'defend' ? g.trainingSaves + ' SAVES    /    ' + g.score[1] + ' CONCEDED'
            : 'TRAINING   /   ' + g.score[0] + ' SCORED'
          : 'BLUE     ' + g.score[0] + '   –   ' + g.score[1] + '     RED',
        0,
        49,
        22,
        win ? LIME : 'white',
        'center',
        true
      );
      c.restore();
    } else if (g.flow > 0.05) {
      c.save();
      c.globalAlpha = clamp(g.flow * 7);
      c.translate(0, h * 0.19);
      c.scale(u, u);
      if (this.cover.naturalWidth) {
        c.save();
        polygon(c, [-1, -81, 372, -103, 316, -7, -1, 11], '#044afc');
        c.clip();
        c.drawImage(this.cover, 1010, 156, 409, 150, -1, -132, 395, 161);
        c.restore();
        polygon(c, [0, -84, 381, -110, 372, -101, 0, -81], LIME);
        polygon(c, [312, -3, 389, -117, 375, -80], BLUE);
      }
      const col = g.driveFinish ? POWER : LIME;
      this.panel(-25, 0, 319, 61, '#001436e6');
      this.panel(282, 0, 10, 61, col);
      this.label(g.driveFinish ? 'POWER STRIKE' : 'FLOW STRIKE', 29, 27, 42, col, 'left', true);
      c.restore();
    }
  }
  // ── Reticle and draw order ──
  // Crosshair size is visual. Check occlusion, labels and transparency when changing the actor
  // or overlay order.
  crosshair(g) {
    const c = this.c,
      w = this.w,
      h = this.h,
      u = this.unit;
    if (!g.scoreTime && !g.restart) {
      const x = w * 0.5,
        y = this.reticleY();
      const col = g.perfect ? PERFECT_GOLD : g.sweet
        ? LIME
        : g.charge > g.shooting.late
          ? '#ff7859'
          : g.powerMode
            ? POWER
            : g.charge < 0
              ? 'white'
              : BLUE;
      c.save();
      c.translate(x, y);
      c.scale(u, u);
      c.shadowColor = '#02112e';
      c.shadowBlur = 3;
      for (const d of [-1, 1]) {
        line(c, d * 5, 0, d * 13, 0, col, 2.4);
        line(c, 0, d * 5, 0, d * 13, col, 2.4);
      }
      oval(c, 0, 0, 1.8, 1.8, 'white');
      if (g.control && g.charge >= 0) {
        const l = g.shotSpec(g.shooting.early, true).lift;
        this.label(
          l < 0.034 ? 'GROUND' : l < 0.22 ? 'DRIVE' : 'LOFT',
          0,
          25,
          14,
          'white',
          'center',
          true,
          true
        );
      }
      c.restore();
    }
  }
  actors(g) {
    const p = g.me,
      c = this.c;
    c.save();
    c.lineJoin = 'round';
    for (const q of g.players) this.shadow(q);
    this.shadow(g.ball);
    const base = this.project(p.x, 0, p.z),
      radius = Math.max(0.71, (12 * this.unit) / base.s);
    this.circle(p.x, p.z, radius, Math.max(0.04, (1.8 * this.unit) / base.s), LIME, '#baff1417');
    if (base.s > 27)
      for (let i = 0; i < 3; i++)
        this.circle(
          p.x,
          p.z,
          0.795,
          0.018,
          '#ffffffcb',
          null,
          (i * TAU) / 3 + g.time * 1.7,
          (i * TAU) / 3 + g.time * 1.7 + 0.94
        );
    if (!g.control && !g.scoreTime) this.circle(g.ball.x, g.ball.z, 0.37, 0.04, '#fff');
    if (g.charge > 0 && g.control) {
      for (let i = 0; i < 3; i++) {
        const a = g.time * 8 + (TAU * i) / 3;
        this.circle(
          p.x,
          p.z,
          0.86 + Math.min(TUNE.shooting.meterSeconds, g.charge) * 0.38,
          0.055,
          g.perfect ? PERFECT_GOLD : g.sweet ? LIME : g.charge > g.shooting.late ? '#ff7458' : BLUE,
          null,
          a,
          a + 1.37
        );
      }
    }
    const before=typeof performance==='undefined'?0:performance.now();
    const layer=PitchPlayers.render(this,g);
    if(layer){
      this.effects(g);
      this.football(g);
      c.drawImage(layer,0,0,this.w,this.h);
      PitchPlayers.observe(performance.now()-before,this);
    } else {
      const actors = g.players.concat(g.ball).sort((a, b) => (b.z - a.z) * this.cos + (b.x - a.x) * this.sin);
      for (const q of actors) {
        if (q === g.ball) {
          this.effects(g);
          this.football(g);
          continue;
        }
        const foot = this.project(q.x, 0, q.z);
        if (foot.d <= 0.5) continue;
        const minimum = (q === p ? 23 : 14) * this.unit;
        const scale = Math.max(1, minimum / (1.8 * foot.s));
        if (scale > 1) {
          c.save();
          c.translate(foot.x, foot.y);
          c.scale(scale, scale);
          c.translate(-foot.x, -foot.y);
        }
        this.athlete(q, g);
        if (scale > 1) c.restore();
      }
      if (base.s < 20) this.football(g);
    }
    this.labels(g);
    c.restore();
  }
  // Draw from far to near. Place the interface last so players cannot obscure the HUD.
  draw(g, dt) {
    this.camera(g, dt);
    g.switchId = g.careerLock ? -1 : this.pickSwitch(g);
    this.c.save();
    this.c.lineJoin = 'round';
    // Reuse the static geometry while the player is standing still.
    // Reproject immediately on movement, orbit, zoom, resize or a goal.
    const cam = this.cam;
    // Once the camera is within a fraction of a pixel, reuse the backdrop.
    const key =
      [cam.x, cam.y, cam.z, cam.yaw, cam.tilt].map((v) => Math.round(v * 100000)).join('/') +
      '/' +
      g.score.join('/') + (g.netImpact && g.time-g.netImpact.at<1.08 ? '/'+g.time : '');
    if (!this.scenery) this.landscape(g);
    else if (this.cachedView === key) {
      this.c.drawImage(this.scenery.canvas, 0, 0, this.w, this.h);
    } else {
      this.landscape(g);
      // Cache only after two stationary frames to avoid a second blit while running.
      if (this.previousView === key) {
        this.scenery.drawImage(this.el, 0, 0, this.w, this.h);
        this.cachedView = key;
      }
    }
    this.previousView = key;
    // Retain the estimated mark during flight so the player can compare
    // the release with the prediction. Blocks and bounces clear it.
    const target = g.shot?.target;
    if (target) {
      const pt = this.project(target.x, 0, target.z),
        u = this.unit;
      if (pt.d > 1) {
        const r = clamp(pt.s * target.spread, 8 * u, 48 * u),
          h = r * clamp(this.cam.y / pt.d, 0.26, 0.86);
        const color = g.shot.perfect ? PERFECT_GOLD : target.late ? '#ff806c' : g.shot.drive ? POWER : g.shot.timed ? LIME : BLUE;
        const c = this.c;
        c.save();
        c.globalAlpha = 0.83;
        if (g.shot.kind === 'pass') {
          this.passZone(target,target.spread,color,pt);
          oval(c,pt.x,pt.y,3.4*u,3.4*u,color,'#04152e',1.3*u);
        } else {
          if (target.late) c.setLineDash([4 * u, 4 * u]);
          oval(c, pt.x, pt.y, r, h, color + '27', '#052346b3', 4 * u);
          oval(c, pt.x, pt.y, r, h, null, color, 2 * u);
        }
        c.restore();
      }
    }
    this.frameReceiver = g.control && !(g.me.keeper && g.charge >= 0) ? g.passTarget() : null;
    this.offsideWarning = !!this.frameReceiver && !g.exemptPlay() && g.beyond(this.frameReceiver);
    if (g.control && g.passHeld >= 0 && !g.exemptPlay() && g.size > 1 && !g.practice) {
      const z = face(g.me.team) * g.offsideLine(g.me.team);
      if (Math.abs(z) < L) this.stripe(-W, z, W, z, 0.085, this.offsideWarning ? '#ff9c59bf' : '#e5ffbb72');
    }
    if (!g.gkDrill) this.trajectory(g);
    this.actors(g);
    if (!g.gkDrill) this.crosshair(g);
    this.c.restore();
    this.hud(g);
    if (!g.gkDrill) this.meter(g);
  }
}


// Reuse the match rig in roster search, training selection and the home menu.
// Cache just a small bitmap per saved profile and kit. A new profile object
// replaces the old one on save. The weak keys let deleted players disappear.
// ── Roster thumbnails ──
// Keep the preview canvas, projection and portrait crop aligned. Changes here also affect the
// player directory.
const portraitCache = new WeakMap();
function squadPortrait(profile, red = false, keeper = profile.main === 'GK') {
  const output = document.createElement('canvas');
  output.className = 'squadPortrait';
  output.setAttribute('aria-hidden','true');
  output.width = 114;
  output.height = 120;
  const key = (red ? 1 : 0) + (keeper ? 2 : 0);
  if (!portraitCache.has(profile)) portraitCache.set(profile, []);
  const entries = portraitCache.get(profile);
  const ctx = output.getContext('2d');
  if (entries[key]) {
    ctx.drawImage(entries[key],0,0);
    return output;
  }
  const view = Object.create(Renderer.prototype);
  const scaledHeight = modelHeight(profile, keeper, 0);
  Object.assign(view,{w:114,h:120,cam:{yaw:0},c:ctx,
    project(x,y,z) {
      const size = (profile.style === 'Afro' ? 197 : 214) / scaledHeight;
      return {x:57+x*size,y:57-(y-1.72*scaledHeight)*size-z*9,s:size,d:8};
    }});
  const player = {id:0,slot:0,team:Number(red),keeper,profile,num:profile.num,x:0,z:0,
    yaw:Math.PI-0.23,run:0,step:0,kick:0,dive:0,diveDir:0,stagger:0,evade:0};
  view.athlete(player,{time:0,me:player,charge:-1,control:false});
  // Do not retain DOM parents or event listeners from a former picker.
  entries[key] = document.createElement('canvas');
  entries[key].width = output.width;
  entries[key].height = output.height;
  entries[key].getContext('2d').drawImage(output,0,0);
  return output;
}
