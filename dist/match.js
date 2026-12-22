'use strict';
// ── MATCH   /   Simulation and gameplay ──
// Start in tuning.js for numeric adjustments. This file applies those values. Coordinates x and
// z run along the ground, y is height above the pitch. Time steps use seconds. Search by
// function name to follow a play.
// STRIKEFLOW • Match simulation
// Input arrives through press/release. Each tick advances players and then
// the ball. Rendering and DOM events are separate, so this also runs in Node.
// Metres, seconds, radians. In 1v1, each side gets an extra AI keeper outside the lineup.
// Sizes, tactical tables and difficulty presets live in tuning.js.

const PLAN_KEYS = Object.keys(PLANS);
function fillPlans(select, value) {
  select.replaceChildren(...PLAN_KEYS.map(k => new Option(PLANS[k].label, k)));
  select.value = value;
}
const SHAPES = { 11: Object.fromEntries(Object.entries(TACTICS).map(([k, t]) => [k, t.desc])) };
// ── Formations ──
// Rows run from forwards to backs. Lane signs select left and right. Adjust row depth here for
// 11v11. Smaller formats read spots from tuning.js.
function formation(size, choice) {
  const shape = Object.hasOwn(TACTICS, choice) ? choice : '4-3-3';
  const roles =
    size === 11
      ? TACTICS[shape].slots.split(' ')
      : { 1: ['ST'], 3: ['ST', 'CB'], 5: ['ST', 'LM', 'RM', 'CB'] }[size];
  const lines =
    size === 11 ? shape.split('-').map(Number).reverse() : [1, size === 5 ? 2 : 0, size > 1 ? 1 : 0];
  const out = [];
  lines.forEach((n, j) => {
    for (let i = 0; i < n; i++) {
      const slot = out.length,
        position = roles[slot];
      let lane = n === 1 ? 0 : ((2 * i) / (n - 1) - 1) * (n === 2 ? 0.34 : n === 3 ? 0.66 : 0.8);
      if (size === 11 && j === 0 && n === 3) lane = [0, -0.77, 0.77][i];
      if (size === 11 && shape === '4-3-3' && j === 1) lane = [-0.32, 0.32, 0][i];
      if (size !== 11) lane = FORMATS[size].spots[slot][0];
      // Every intermediate row is midfield. A fourth line must not
      // push a holding midfielder into the back line or drop a defender.
      const role = j === 0 ? 'forward' : j === lines.length - 1 ? 'defender' : 'midfield';
      const row = size === 11 ? j : j === 2 && size === 3 ? 1 : j;
      const depth = lines.length === 4 ? [-0.08, -0.18, -0.36, -0.56][j]
        : position === 'CDM' ? -0.39 : position === 'CAM' ? -0.16 : [-0.08, -0.25, -0.53][j];
      const home = size === 11 ? (slot === 0 ? [0, 0] : [lane, depth]) : FORMATS[size].spots[slot];
      out.push({ position, lane, home, role, row });
    }
  });
  return out;
}
const TAU = Math.PI * 2;
let L, W, POST, BAR;
// Rendering, keeper movement and goal-kick placement share the pitch dimensions.
// ── Shared box dimensions ──
// W and L measure half the pitch. Keep drawn markings and restart checks on the same dimensions.
function goalBoxes() {
  const boxW = Math.min(W * TUNE.rules.boxWidthFactor, TUNE.rules.maxBoxHalfWidth),
    boxD = Math.min(L * TUNE.rules.boxDepthFactor, TUNE.rules.maxBoxDepth),
    smallD = boxD * TUNE.rules.smallBoxScale / 3;
  return { boxW, boxD, smallW: POST + smallD, smallD };
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const length2 = (x, z) => Math.sqrt(x * x + z * z);
const dist = (a, b) => length2(a.x - b.x, a.z - b.z);
const norm = (x, z) => {
  let l = length2(x, z) || 1;
  return { x: x / l, z: z / l };
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const face = (t) => (t ? -1 : 1);
const rand = () => Math.random() * 2 - 1;
// The remote client uses this same cycle between updates. Shorten controlled
// strides at jogging pace and limit sprint cadence to avoid skating feet.
// ── Player motion ──
// Cadence scales with speed. advanceMove synchronizes the first tap with hold and double-tap
// upgrades.
function strideRate(speed, carrying) {
  return carrying ? Math.min(TUNE.movement.maxCadence, speed * TUNE.movement.onBallStride / (1 + speed * TUNE.movement.strideEasing)) : speed * TUNE.movement.offBallStride;
}
// Keep a first-tap flick on the foot throughout the combo window.
// Guest animation uses the same timing between authoritative snapshots.
function advanceMove(m, dt) {
  const rate = m.windup && m.t < TUNE.skills.windupPhase ? TUNE.skills.windupPhase / TUNE.skills.holdTime : 1;
  m.t = Math.min(m.dur, m.t + dt * rate);
}
// Airborne movement is separate from the cosmetic jump in a dribble trick.
// Derive takeoff from the desired peak. Closed-form gravity keeps the same
// arc on the host, in offline play and during guest-side interpolation.
function jumpHeight(p) {
  const best = Math.max(p.ratings.interception, p.ratings.receiving);
  return lerp(TUNE.aerial.minHeight, TUNE.aerial.maxHeight, clamp(best / MAX_RATING));
}
function advanceJump(p, dt) {
  p.nod = Math.max(0, p.nod - dt);
  if (!p.jumpV && !p.jumpY) {
    p.jumpRest = Math.max(0, p.jumpRest - dt);
    return;
  }
  p.jumpY += (p.jumpV - 0.5 * TUNE.aerial.gravity * dt) * dt;
  p.jumpV -= TUNE.aerial.gravity * dt;
  if (p.jumpY <= 0 && p.jumpV <= 0) {
    p.jumpV = p.jumpY = 0;
    p.jumpRest = TUNE.aerial.recovery;
  }
}
function player(id, team, i, home, keeper = false) {
  return {
    id,
    team,
    slot: i,
    home,
    keeper,
    stats: STANDARD,
    num: keeper ? 1 : [9, 7, 11, 8, 10, 6, 3, 4, 5, 2][i],
    step: id,
  };
}
// Free flight is integrated independently of the aim reticle and other players.
// Spin turns the velocity, with less bite as speed and spin decay.
// ── Ball physics   /   One simulation step ──
// Spin rotates horizontal velocity before decay. Drag and gravity alter velocity, then ground
// impact determines bounce. Use the ball group to tune these forces.
function integrateStep(b, dt) {
  const v = length2(b.vx, b.vz),
    rolling = b.y <= BALL && b.vy <= 0;
  const turn = b.curl * v * (rolling ? TUNE.ball.groundCurve : TUNE.ball.airCurve) * dt;
  const cs = Math.cos(turn),
    sn = Math.sin(turn);
  // In flight, apply the same quadratic drag to both velocity components.
  // A distance threshold must never brake the horizontal component mid-arc.
  const airFactor = rolling ? 1 : 1 / (1 + (b.airDrag ?? TUNE.ball.passDrag) * Math.hypot(v, b.vy) * dt);
  const runout = rolling && b.fadeAt ? Math.max(0, (b.travel - b.fadeAt) / b.fadeLength) : 0;
  const friction = TUNE.ball.friction + (TUNE.ball.rollingDrag + TUNE.ball.fadeDrag * Math.min(1, runout * runout)) * v * v;
  const speed = rolling ? Math.max(0, v - friction * dt) : v * airFactor;
  if (b.fadeAt) b.travel += speed * dt;
  const scale = v > 0 ? speed / v : 0,
    oldX = b.vx;
  b.vx = (b.vx * cs + b.vz * sn) * scale;
  b.vz = (b.vz * cs - oldX * sn) * scale;
  b.curl *= Math.exp(-(rolling ? TUNE.ball.groundSpinDecay : TUNE.ball.airSpinDecay) * dt);
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  b.spin += (speed * dt) / BALL;
  if (!rolling) {
    b.vy = b.vy * airFactor - TUNE.ball.gravity * dt;
    b.y += b.vy * dt;
    if (b.y <= BALL) {
      const impact = -b.vy;
      // Stop at the contact within this step. The same sub-step is used
      // in the trajectory, targeting solver and live ball.
      const overshoot = (BALL - b.y) / Math.max(0.0001, impact);
      b.x -= b.vx * overshoot;
      b.z -= b.vz * overshoot;
      b.y = BALL;
      b.vy = impact > TUNE.ball.bounceThreshold ? TUNE.ball.rebound * impact : 0;
      const damp = 1 - clamp(impact * TUNE.ball.impactLoss, 0, TUNE.ball.maxImpactLoss);
      b.vx *= damp;
      b.vz *= damp;
      return impact;
    }
  }
  return 0;
}
// A timed shot has one physical course, sampled at the same 10 ms intervals
// as the aim preview. Gold changes only how fast the ball follows that course.
// A fixed step matters here: varying the size of the gravity and drag steps
// would otherwise move the apex and change where a bounce happens.
// ── Gold timing ──
// SHOT_STEP is the integration interval. Changing it can affect the path. Adjust
// PERFECT_SHOT_BONUS_PERCENT to change playback speed.
const SHOT_STEP = 0.01;
function startShotFlight(b, rate) {
  const { x, y, z, vx, vy, vz, spin, curl, travel, fadeAt, fadeLength, airDrag } = b;
  b.flight = { x, y, z, vx, vy, vz, spin, curl, travel, fadeAt, fadeLength, airDrag, rate };
  b.fraction = 0;
  // Expose real metres per second to defenders and multiplayer extrapolation.
  b.vx *= rate;
  b.vy *= rate;
  b.vz *= rate;
}
function endShotFlight(b) {
  if (!b.flight) return;
  // A new touch or deflection has its own physics. Do not transfer the
  // timing bonus into a block, a parry or a rebound off the frame.
  const rate = b.flight.rate;
  b.vx /= rate;
  b.vy /= rate;
  b.vz /= rate;
  b.flight = null;
  b.fraction = 0;
}
function integrate(b, dt) {
  if (!b.flight) return integrateStep(b, dt);
  // Always copy before stepping. AI predictions use a shallow copy of the
  // ball and must never advance the real shot or consume its partial step.
  const s = { ...b.flight };
  const elapsed = b.fraction + dt * s.rate;
  const steps = Math.floor((elapsed + 1e-12) / SHOT_STEP);
  let impact = 0;
  for (let i = 0; i < steps; i++) impact = Math.max(impact, integrateStep(s, SHOT_STEP));
  b.flight = s;
  b.fraction = Math.max(0, elapsed - steps * SHOT_STEP);
  // Sample between the two physics states without changing the next step.
  // Never interpolate a post-bounce velocity into the preceding descent.
  const t = b.fraction / SHOT_STEP;
  const next = t > 1e-10 ? { ...s } : s;
  const upcomingBounce = next !== s ? integrateStep(next, SHOT_STEP) : 0;
  const mix = upcomingBounce ? 0 : t;
  b.x = lerp(s.x, next.x, t);
  b.y = lerp(s.y, next.y, t);
  b.z = lerp(s.z, next.z, t);
  b.vx = lerp(s.vx, next.vx, mix) * s.rate;
  b.vy = lerp(s.vy, next.vy, mix) * s.rate;
  b.vz = lerp(s.vz, next.vz, mix) * s.rate;
  b.curl = lerp(s.curl, next.curl, t);
  b.spin = lerp(s.spin, next.spin, t);
  b.travel = lerp(s.travel, next.travel, t);
  return impact;
}
function targetRadius(held, late = STANDARD.late) {
  return held > late ? TUNE.shooting.lateRadius + clamp((held - late) / TUNE.shooting.previewRamp) * TUNE.shooting.maxExtraRadius : TUNE.shooting.normalRadius;
}
// Integrate one test strike in local space. Rotation of the launch vector rotates
// the entire flight without changing gravity, drag or spin. Align the first
// landing (or earlier goal line / sideline) with the horizontal sight line.
// This never steers a live ball or selects a goal, player or scoring point.
// ── Curve placement ──
// The trial predicts lateral drift. The launch angle compensates for it and leaves a controlled
// residual. The distance example below assumes the original placement scale.
function curlLaunch(spec, yaw, stats, ball, player) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  const x = ball?.x ?? 0, z = ball?.z ?? 0;
  const side = player ? (x - player.x) * cs - (z - player.z) * sn : 0;
  const boundary = Math.min(
    Math.abs(sn) > 1e-6 ? (Math.sign(sn) * W - x) / sn : Infinity,
    Math.abs(cs) > 1e-6 ? (Math.sign(cs) * L - z) / cs : Infinity
  );
  const trial = {
    x: 0, z: 0, y: Math.max(BALL, ball?.y ?? BALL), vx: 0,
    vz: spec.speed * Math.cos(spec.lift), vy: spec.speed * Math.sin(spec.lift),
    spin: 0, curl: spec.curl
  };
  const air = trial.vy > 1.25 || trial.y > BALL + 0.11;
  setDrag(trial, false, false);
  let radius = 0;
  for (let i = 0; i < 700; i++) {
    const ox = trial.x, oz = trial.z;
    const hit = integrate(trial, SHOT_STEP);
    const r = length2(trial.x, trial.z);
    if (r >= boundary) {
      const t = clamp((boundary - radius) / Math.max(1e-6, r - radius));
      trial.x = lerp(ox, trial.x, t);
      trial.z = lerp(oz, trial.z, t);
      radius = length2(trial.x, trial.z);
      break;
    }
    radius = r;
    if ((air && hit) || length2(trial.vx, trial.vz) < 0.28) break;
  }
  // Leave a little finish on the selected side. High finesse shifts the
  // bend into the middle of the flight, with less residual sideways error.
  const drift = Math.atan2(trial.x, trial.z);
  // On long flights, cap sideways drift in metres so extra shot speed
  // cannot magnify the finish offset beyond 17.4 cm at maximum finesse.
  const residual = Math.sign(spec.curl) * Math.min(TUNE.curve.driftLimit, radius * TUNE.curve.shortDrift, TUNE.curve.longDrift / Math.max(1, radius)) *
    (1 - TUNE.curve.correction * stats.placement) * (stats.compass && spec.timed ? TUNE.traits.compass : 1);
  const offset = Math.asin(clamp(side / Math.max(3, radius), -0.18, 0.18));
  return yaw - drift + residual - offset;
}
// ── Shot release ──
// Trace charge, lift, speed, overcharge error, then spin. The preview suppresses random scatter.
// Test normal, power and gold releases at the same aim.
function kickSpec(held, aim, curl, sprinting, preview = false, power = false, stats = STANDARD, ball, player) {
  const timed = held >= stats.early && held <= stats.late,
    late = held > stats.late;
  // Solve aim, spin, strength, height and momentum exactly as for green.
  // The gold clock starts only after the normal physical impulse is known.
  const perfect = timed && isPerfectShot(held, stats);
  const p = clamp(held / stats.early),
    limit = shotSpeedLimit(stats, power),
    touch = TUNE.shooting.tapSpeed * SHOT_SPEED_MULTIPLIER;
  // A flat strike gets full boot speed. Lifting the ball trades pace for height.
  const angle = power ? Math.min(TUNE.shooting.powerAimLimit, aim.lift * TUNE.shooting.powerAimScale) : aim.lift;
  const lift = clamp(angle * (0.16 + 0.84 * p), TUNE.shooting.minimumLift, power ? TUNE.shooting.powerLiftLimit : TUNE.shooting.liftLimit);
  const speed = (touch + (limit - touch) * Math.pow(p, TUNE.shooting.chargeExponent)) * (1 - TUNE.shooting.liftCost * Math.sin(lift) ** TUNE.shooting.liftExponent);
  const error = late ? (TUNE.shooting.lateError + TUNE.shooting.extraError * clamp((held - stats.late) / TUNE.shooting.rampSeconds)) * stats.scatter : 0;
  const scatter = preview ? () => 0 : rand;
  // Moderate spin for long, powerful kicks so elite combinations don't hook back.
  const spin = power ? 0 : curl * (TUNE.curve.baseSpin + stats.bend * TUNE.curve.finesseSpin) * (stats.scatter < 1 ? TUNE.traits.sniperSpin : 1);
  const spec = {
    yaw: aim.yaw, lift,
    curl: spin * (TUNE.curve.minSpin + TUNE.curve.chargeSpin * p) * Math.min(1, TUNE.curve.softenAbove / speed) * (0.55 + 0.45 * clamp(lift / TUNE.curve.fullLift)),
    placed: !!spin, speed, timed, perfect, late, power, limit
  };
  if (spin) spec.yaw = curlLaunch(spec, aim.yaw, stats, ball, player);
  // Timing and sprint errors apply after alignment. A late strike can still miss.
  spec.yaw += scatter() * error + (!power && sprinting && !timed ? scatter() * TUNE.shooting.sprintError : 0);
  spec.lift = clamp(
    spec.lift + scatter() * error * (power ? TUNE.shooting.powerHeightError : TUNE.shooting.normalHeightError),
    TUNE.shooting.minimumLift,
    power ? TUNE.shooting.powerLiftLimit : TUNE.shooting.liftLimit
  );
  spec.speed *= 1 - Math.abs(scatter()) * error * TUNE.shooting.lateSpeedLoss;
  return spec;
}
// Preview and release use the same impulse and distance-dependent drag.
// ── Passing range and launch ──
// Range is capped by pitch size. The impulse supplies the starting velocity. Forecast runs a
// prediction for aiming.
function passRange(stats = STANDARD, longSwitch = false) {
  return Math.min(TUNE.passing.baseRange * stats.range * (longSwitch ? TUNE.traits.outlet : 1), L * TUNE.passing.pitchLimit, TUNE.passing.maxRange);
}
function setDrag(b, pass, power, range = passRange()) {
  b.travel = 0;
  b.airDrag = pass ? TUNE.ball.passDrag : (L <= TUNE.ball.smallPitchLimit ? TUNE.ball.smallShotDrag : TUNE.ball.shotDrag);
  // Drives keep their speed a little longer. Long passes retain enough
  // pace to reach the intended lane, then shed speed in the run-out.
  b.fadeAt = pass ? range : Math.min(TUNE.ball.maxRoll, 4 + L * TUNE.ball.pitchFactor) * (power ? TUNE.ball.driveRoll : 1);
  b.fadeLength = pass ? TUNE.ball.passFade : b.fadeAt;
}
function impulse(b, p, { speed, yaw, lift, curl, pass, power, placed, hand, timed, perfect, limit = 38, range }, preview = false) {
  b.flight = null;
  b.fraction = 0;
  const planar = speed * Math.cos(lift),
    inherited = pass || power || placed ? 0 : TUNE.shooting.momentum;
  b.vx = Math.sin(yaw) * planar + p.vx * inherited;
  b.vz = Math.cos(yaw) * planar + p.vz * inherited;
  b.vy = speed * Math.sin(lift);
  b.curl = curl;
  b.y = hand ? TUNE.restarts.throwHeight : pass ? BALL : Math.max(BALL, b.y);
  const factor = Math.min(1, limit / Math.max(0.01, Math.hypot(b.vx, b.vy, b.vz)));
  b.vx *= factor;
  b.vy *= factor;
  b.vz *= factor;
  setDrag(b, pass, power, range);
  if (!pass && power && trait(p, 'rocket')) b.fadeAt *= TUNE.traits.rocketRange;
  if (timed && !pass && !preview) startShotFlight(b, perfect ? PERFECT_SHOT_FACTOR : 1);
}
// Predict free flight with the live integrator. Stop at the first significant
// bounce, field boundary or roll-out. This never moves the real ball.
function forecast(ball, p, spec) {
  const ghost = { ...ball },
    path = [];
  // This preview reports positions, not arrival times. Always use course time.
  impulse(ghost, p, spec, true);
  const startY = ghost.y;
  let airborne = ghost.vy > 1.25 || startY > BALL + 0.11;
  let event = 'stop',
    travel = 0;
  path.push({ x: ghost.x, y: ghost.y, z: ghost.z });
  for (let i = 1; i <= 700; i++) {
    const x = ghost.x,
      z = ghost.z,
      y = ghost.y,
      hit = integrate(ghost, SHOT_STEP);
    let t = 1;
    if (Math.abs(ghost.x) >= W && Math.abs(ghost.x - x) > 0.00001)
      t = clamp((Math.sign(ghost.x) * W - x) / (ghost.x - x));
    if (Math.abs(ghost.z) >= L && Math.abs(ghost.z - z) > 0.00001)
      t = Math.min(t, clamp((Math.sign(ghost.z) * L - z) / (ghost.z - z)));
    if (t < 1) {
      ghost.x = lerp(x, ghost.x, t);
      ghost.z = lerp(z, ghost.z, t);
      ghost.y = lerp(y, ghost.y, t);
      event = Math.abs(ghost.z) >= L - 0.001 && Math.abs(ghost.x) < POST ? 'goalLine' : 'line';
    } else if (hit > 0 && airborne) event = 'bounce';
    else if (spec.pass && !spec.lift && dist(ghost, ball) >= spec.distance) {
      const from = length2(x - ball.x, z - ball.z);
      const fraction = clamp((spec.distance - from) / Math.max(0.00001, dist(ghost, ball) - from));
      ghost.x = lerp(x, ghost.x, fraction);
      ghost.z = lerp(z, ghost.z, fraction);
      event = 'receive';
    }
    travel += length2(ghost.x - x, ghost.z - z);
    const end = event !== 'stop' || length2(ghost.vx, ghost.vz) < 0.28;
    if (end || i % 4 === 0 || i === 700) path.push({ x: ghost.x, y: ghost.y, z: ghost.z });
    if (end) break;
  }
  return { path, event, travel };
}
// Aim the initial pass across the intended bend. Integrate an unobstructed
// trial in local space to estimate spin drift, then apply one real impulse.
// ── Delivery solver ──
// Tune passing for flight time, arrival pace and spin. Make sure predicted landing and actual
// first bounce still agree.
function passImpulse(distance, yaw, spin, air, line = false, delivery = 1, range = passRange(), runTime = 0) {
  const d = clamp(distance, TUNE.passing.minRange, range);
  const time = Math.max(clamp(TUNE.passing.airBase + TUNE.passing.airPerMetre * d, TUNE.passing.minAirTime, TUNE.passing.maxAirTime) * (line ? TUNE.passing.lineTime : 1) / delivery,
    Math.min(TUNE.passing.maxWait, runTime), d / TUNE.passing.speedTarget);
  const curl = line ? 0 : clamp(spin * (air ? TUNE.passing.airBend : TUNE.passing.groundBend), -TUNE.passing.bendLimit / d, TUNE.passing.bendLimit / d);
  // Ease the weight on a through ball if the runner still has ground to cover.
  const arrival = (line ? TUNE.passing.drivenArrival : TUNE.passing.arrival) * delivery * (1 - TUNE.passing.waitReduction * clamp((runTime - 0.42) / 1.7));
  // Use the same drag, friction and gravity as integrateStep when solving for launch speed.
  let planar = air
    ? Math.expm1(TUNE.ball.passDrag * d) / (TUNE.ball.passDrag * time)
    : Math.sqrt((arrival ** 2 + TUNE.ball.friction / TUNE.ball.rollingDrag) * Math.exp((2 * TUNE.ball.rollingDrag) * d) - TUNE.ball.friction / TUNE.ball.rollingDrag);
  const vy = air ? (TUNE.ball.gravity / 2) * time * (1 + TUNE.passing.heightCorrection * d) : 0;
  let drift = 0;
  for (let iter = 0; iter < (air ? 12 : 1); iter++) {
    const trial = { x: 0, z: 0, y: BALL, vx: 0, vz: planar, vy, curl, spin: 0 };
    setDrag(trial, true, line, range);
    for (let j = 0; j < 550; j++) {
      const x=trial.x, z=trial.z;
      const hit = integrate(trial, 0.01);
      if (air) {
        if (hit > 0) break;
      } else if (length2(trial.x, trial.z) >= d) {
        const from = length2(x,z);
        const t = clamp((d - from) / Math.max(0.00001, length2(trial.x,trial.z)-from));
        trial.x = lerp(x,trial.x,t);
        trial.z = lerp(z,trial.z,t);
        break;
      } else if (length2(trial.vx, trial.vz) < 0.1) break;
    }
    drift = Math.atan2(trial.x, trial.z);
    if (!air || Math.abs(d - length2(trial.x,trial.z)) < 0.004 || iter === 11) break;
    planar *= clamp(d / Math.max(0.2, length2(trial.x, trial.z)), 0.76, 1.4);
  }
  return {
    pass: true,
    power: line,
    air,
    distance: d,
    range,
    limit: TUNE.passing.speedLimit,
    yaw: yaw - drift,
    lift: Math.atan2(vy, planar),
    speed: Math.hypot(planar, vy),
    curl,
  };
}
function setDurationOptions(select, minutes) {
  select.replaceChildren();
  for (const m of DURATIONS) select.add(new Option(m + ' min', String(m)));
  select.value = String(minutes);
}
const RESTART_NAMES = Object.freeze({
  throw: 'Throw-in', free: 'Free kick', indirect: 'Indirect free kick',
  corner: 'Corner', goalKick: 'Goal kick', penalty: 'Penalty'
});
// ── Match lifecycle ──
// Initial state and team setup precede input handling. During play tick advances timers, players
// and the ball. The multiplayer host runs the simulation.
class Match {
  constructor(
    practice,
    input,
    view,
    sfx,
    size = 5,
    level = 1,
    drill = 'free',
    squad = [],
    shape,
    opponent = null,
    minutes = 3,
    bluePlan = 'balanced',
    cpuPlan = null
  ) {
    this.drill = practice && drill !== 'free' ? drill : null;
    this.practice = practice;
    this.gkDrill = this.drill === 'keeper';
    // Shared by the host and guest. Training keeps its dedicated keeper drill.
    this.manualKeeper = this.gkDrill || (!practice && size === 11);
    this.trainingSaves = this.trainingShots = 0;
    const choice = practice && cpuPlan?.trainingKeeper;
    this.practiceSide = this.gkDrill || (choice?.enabled && this.drill === 'defend') ? 0 : choice?.enabled ? 1 : -1;
    this.keys = input;
    this.view = view;
    this.audio = sfx;
    this.size = size;
    const rival = opponent || cpuPlan;
    const activePlan = (key) => !practice && size > 1 && PLAN_KEYS.includes(key) ? key : 'balanced';
    this.plans = [activePlan(bluePlan), activePlan(rival?.plan)];
    this.shapes =
      size === 11 && !practice
        ? [
            Object.hasOwn(TACTICS, shape) ? shape : '4-3-3',
            Object.hasOwn(TACTICS, rival?.shape) ? rival.shape : '4-3-3',
          ]
        : [null, null];
    this.level = level;
    this.ai = LEVELS[level];
    const format = FORMATS[size];
    L = format.length / 2;
    W = format.width / 2;
    POST = format.goal / 2;
    BAR = format.bar;
    this.pitch = format;
    this.players = [];
    this.field = [[], []];
    this.keep = [];
    for (let team = 0; team < 2; team++) {
      const outfield = this.gkDrill ? team === 1 : !practice || !team || this.drill;
      if (outfield) formation(this.drill ? 1 : size, this.shapes[team]).forEach(({ home, role, lane, position }, i) => {
        const p = player(this.players.length, team, i, home);
        p.role = role;
        p.lane = lane;
        p.position = position;
        this.field[team].push(p);
        this.players.push(p);
      });
      if (!practice || team === this.practiceSide) {
        const keeper = player(this.players.length, team, -1, [0, -1], true);
        keeper.position = 'GK';
        this.keep[team] = keeper;
        this.players.push(keeper);
      }
    }
    // Keep the training keeper separate from the optional 1v1 opponent.
    const sheet = (team, list) => {
      if (!practice && size === 1) return list.slice(0, 1);
      if (team !== this.practiceSide) return list;
      const out = this.field[team].map((_, i) => list[i]?.num === choice?.profile?.num ? null : list[i]);
      return [...out, choice?.profile ?? null];
    };
    assignProfiles(this.players, sheet(0, squad));
    if (this.players.some(p => p.team)) assignProfiles(this.players, sheet(1, rival?.squad || []), 1);
    if (this.practiceSide >= 0 && !this.keep[this.practiceSide].profile)
      this.keep[this.practiceSide].name = 'Average Joe';
    if (!practice && size === 1) for (const k of this.keep) k.name = 'Average Joe';
    this.multiplayer = !!opponent;
    this.powerMode = false;
    this.curveSide = 0;
    this.playerLock = false;
    this.switchId = -1;
    this.modeFlash = 0;
    this.duration = (DURATIONS.includes(minutes) ? minutes : 3) * 60;
    this.clock = this.duration;
    this.time = 0;
    this.score = [0, 0];
    this.wait = true;
    this.done = false;
    this.phase = 'regular';
    this.pens = null;
    this.pieceId = 0;
    this.winner = null;
    this.lastEvent = '';
    this.noticeTime = 0;
    this.scoreTime = 0;
    this.freeze = 0;
    this.flow = 0;
    this.restart = null;
    this.kickTime = 0;
    this.setup(0);
  }
  // After a goal, reset positions and timers without erasing the lineup or its ratings.
  setup(team) {
    this.flagged = this.firstTouch = this.setPiece = this.penaltyFlight = this.goalKickTaker = null;
    if (this.practice) this.wait = this.gkDrill && this.trainingShots > 0 ? false :
      !['up', 'left', 'right', 'down'].some((k) => this.keys.has(k));
    if (this.drill) team = Number(this.drill === 'defend' || this.gkDrill);
    for (const p of this.players) {
      const dir = face(p.team),
        start = team === p.team;
      let x = p.home[0] * W * dir + (p.slot === 0 && !start && this.size !== 1 ? 1.55 * dir : 0);
      let z = p.keeper
        ? -L + 1.05
        : p.slot === 0
          ? start
            ? -0.57
            : -Math.min(TUNE.rules.centerRadius, L * 0.33)
          : p.home[1] * L - (start ? 0 : L * 0.12);
      // Short kickoff options break wide as play starts.
      if (start && (this.size === 3 || p.role !== 'defender') && p.lane && (p.slot === 1 || p.slot === 2)) {
        x = (p.slot === 1 ? -1 : 1) * (this.size === 11 ? 5.3 : 3.95);
        if (this.size === 11) x = Math.sign(p.lane) * 5.3 * dir;
        z = this.practice ? 4.25 : -0.87;
      }
      if (this.practice && !p.keeper) {
        // Start roughly the same apparent goal width away on every pitch.
        // The narrow duel net should not give a keeper a full second to react.
        const distance = this.practiceSide === 1 ? POST * 4.65 : 21;
        z += Math.max(0, L - distance);
      }
      if (this.drill && !p.keeper) {
        // Place the drill near the defended goal, independently of pitch size.
        const center = this.drill === 'attack' ? Math.max(0, L - TUNE.training.attackDepth) :
          this.practiceSide === 0 ? -L + TUNE.training.defenseDepth : 0;
        x = 0;
        z = dir * (center + (p.team ? 4 : -3.5));
        if (this.gkDrill) {
          x = Math.sin(this.trainingShots * 2.4 + 0.6) * TUNE.training.strikerWidth;
          z = L - (TUNE.training.strikerDepth + Math.cos(this.trainingShots * 3.8) * TUNE.training.depthVariation);
        }
      }
      Object.assign(p, {
        x,
        z: dir * z,
        vx: 0,
        vz: 0,
        run: 0,
        yaw: p.team ? Math.PI : 0,
        stun: 0,
        dash: 0,
        cool: 0,
        slideRest: 0,
        supportGoal: null,
        shotLoad: 0,
        aimSide: null,
        recoverTouch: 0,
        pressureCheck: 0,
        calledUntil: -1,
        jumpY: 0, jumpV: 0, jumpRest: 0, nod: 0,
        inv: 0,
        energy: 1,
        kick: 0,
        hold: 0,
        dive: 0,
        diveDir: 0,
        wait: 0,
        tired: false,
        move: null,
        press: 0,
        fast: false,
        stagger: 0,
        evade: 0,
        foot: 0,
        touchSide: p.id % 2 ? -1 : 1,
        strikeSide: 1,
        scanAt: 0,
        chaseOwner: null, chaseSide: 0, pressTarget: null, slideRoll: 1, pokeRoll: 1, readAgain: 0,
        feinted: false,
        receivedAt: -10,
      });
    }
    if (!this.playerLock) this.me = this.players[0];
    this.switchId = -1;
    this.turnover = -10;
    // A presser and their cover share these short windows. The two teams
    // have separate clocks and human inputs never wait on either one.
    this.nextChallenge = [0,0];
    this.nextSlide = [0,0];
    if (this.red) {
      if (!this.red.playerLock) this.red.me = this.field[1][0];
      this.red.clearInput();
      this.red.kickTime = this.red.noticeTime = 0;
      this.red.keys.held.clear();
    }
    this.owner = this.field[team][0];
    this.owner.inv = 0.82;
    if (this.gkDrill) {
      this.owner.yaw = Math.atan2(-this.owner.x, -L - this.owner.z);
      this.owner.inv = 0.4;
    }
    this.side = team;
    this.ball = {
      x: this.owner.x + this.owner.touchSide * 0.27 * face(team),
      z: this.owner.z + 0.57 * face(team),
      y: BALL,
      vx: 0,
      vz: 0,
      vy: 0,
      spin: 0,
      lock: 0,
      curl: 0,
    };
    this.trail = [];
    this.particles = [];
    this.shot = null;
    this.ballRead = null;
    this.netImpact = null;
    this.last = this.owner;
    this.noticeTime = 0;
    this.scoreTime = 0;
    this.flow = 0;
    this.kickTime = 0;
    this.restart = null;
    this.clearInput();
  }
  clearInput() {
    this.charge = -1;
    this.charged = false;
    this.tapMove = null;
    this.passHeld = -1;
    this.passStart = null;
    this.passLock = null;
  }
  get loftPass() {
    const height = this.passLock?.height;
    return height === 0 || height === 1 ? height === 1 : this.passHeld >= AIR_PASS;
  }
  // Freeze the shirt and view basis at button-down. During the hold, mouse
  // displacement is a point on the grass, independent of zoom and frame rate.
  // ── Pass lock and lead ──
  // Mouse offsets move the intended target after lock. TUNE.lead controls sensitivity, maximum
  // offset and scatter.
  lockPass(preferred = null) {
    if (!this.control || this.passHeld < 0 || ['throw','corner','penalty'].includes(this.setPiece?.kind)) return;
    const q = this.passTarget(preferred);
    if (!q) return;
    this.passLock = { q, from:this.me, yaw:this.view.aim().yaw, x:0, z:0, height:-1 };
  }
  adjustLead(dx, dy) {
    const lock = this.passLock;
    if (!lock || this.passHeld < 0 || !this.control || lock.from !== this.me) return false;
    const gain = (this.view.gain || 1) * TUNE.lead.sensitivity;
    this.setLead(lock.x + dx * gain, lock.z - dy * gain, lock.height);
    return true;
  }
  setLead(x, z, height) {
    if (!this.passLock) return;
    const scale = Math.min(1, this.me.stats.leadLimit / Math.max(0.001, length2(x,z)));
    Object.assign(this.passLock, { x:x*scale, z:z*scale, height });
  }
  get control() {
    return this.owner === this.me;
  }
  get bend() {
    return this.powerMode ? 0 : this.curveInput;
  }
  get curveInput() {
    return this.curveSide;
  }
  // Use the very same modified timing bounds in the meter, preview and kick.
  get shooting() {
    const p = this.me;
    const focus = trait(p, 'predator') && Math.hypot(p.x, face(p.team) * L - p.z) < TUNE.traits.predatorRange;
    const direct =
      trait(p, 'direct') &&
      ((this.control && this.time - (p.receivedAt ?? -10) < TUNE.traits.directWindow) ||
        (!this.owner && this.shot?.kind === 'pass' && this.shot.team === p.team));
    const rocket = this.powerMode && trait(p, 'rocket');
    const curl = trait(p, 'outside');
    const a = p.stats;
    if (!focus && !direct && !rocket && !curl) return a;
    return {
      ...a,
      early: a.early - (focus ? TUNE.traits.predatorTiming : 0),
      late: a.late + (focus ? TUNE.traits.predatorTiming : 0),
      power: a.power * (rocket ? TUNE.traits.rocketPower : 1) * (direct ? TUNE.traits.directPower : 1),
      bend: a.bend * (curl ? TUNE.traits.curl : 1),
    };
  }
  shotSpec(held = this.charge, preview = false) {
    return kickSpec(held, this.view.aim(), this.bend, this.me.fast, preview, this.powerMode, this.shooting, this.ball, this.me);
  }
  get perfect() {
    return this.charge >= 0 && isPerfectShot(this.charge, this.shooting);
  }
  get sweet() {
    return this.charge >= this.shooting.early && this.charge <= this.shooting.late;
  }
  moveVector() {
    // Project the two camera axes onto the pitch. Looking up and changing
    // zoom never change running speed, including diagonal movement.
    const yaw = this.view.aim().yaw,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    const x = Number(this.keys.has('right')) - Number(this.keys.has('left'));
    const z = Number(this.keys.has('up')) - Number(this.keys.has('down'));
    return norm(x * c + z * s, z * c - x * s);
  }
  // Only dead-ball crosses receive the extra reach needed by the scaled
  // 156 m pitch. A player cannot carry that range bonus into open play.
  crossRange(p) {
    return Math.max(passRange(p.stats), W + clamp(8 * p.stats.range, 5, 14));
  }
  cornerCross(p, q, yaw, spin, line) {
    const range = this.crossRange(p), d = q ? dist(q, this.ball) : W - 3;
    if (q && !line) yaw = Math.atan2(q.x - this.ball.x, q.z - this.ball.z);
    // Higher flight time on a long cross, keeping release velocity capped.
    const delivery = clamp(p.stats.delivery, 0.95, 1.12) * (d > 52 ? (line ? 0.72 : 0.85) : 1);
    const spec = passImpulse(d, yaw, TUNE.restarts.crossSpin * spin, true, line, delivery, range);
    spec.limit = TUNE.restarts.crossLimit;
    return spec;
  }
  // Rank candidates by direction, distance and interception risk. Line mode uses a narrow lane.
  // ── Receiver choice ──
  // Compare angle, range and obstruction before changing the preference for an existing lock.
  // TRACK_KEEPERS gates assists to goalkeepers.
  passTarget(preferred = null) {
    if (!this.control || this.setPiece?.kind === 'penalty') return null;
    if (this.passLock?.from === this.me && this.passHeld >= 0) return this.passLock.q;
    const p = this.me,
      b = this.ball,
      look = this.view.aim().yaw;
    const crossing = this.setPiece?.kind === 'corner' && this.loftPass;
    const maxRange = crossing ? this.crossRange(p) : passRange(p.stats, this.loftPass && trait(p, 'outlet'));
    let pick = null,
      best = Infinity;
    for (const q of this.players) {
      if (q.team !== p.team || q === p || q.stun || (q.keeper && !TRACK_KEEPERS) || (preferred && preferred !== q)) continue;
      const d = dist(b, q);
      if (this.setPiece?.kind === 'throw' && d > clamp(TUNE.restarts.throwRange * p.stats.range, TUNE.restarts.throwMin, TUNE.restarts.throwMax)) continue;
      if (d < TUNE.passing.minRange || d > maxRange) continue;
      const dx = q.x - b.x,
        dz = q.z - b.z;
      const angle = Math.abs(wrap(Math.atan2(dx, dz) - look));
      if (crossing && !this.powerMode) {
        const score = angle + (d < W * 0.6 ? 0.22 : 0);
        if (angle < 0.75 && score < best) { pick = q; best = score; }
        continue;
      }
      // A back pass must be intentional. When distributing, the keeper
      // can point past a nearby option and pick a farther passing lane.
      if (q.keeper && angle > TUNE.passing.keeperAngle) continue;
      if (this.powerMode) {
        // Highlight a receiver already in the lane. Only the weight of a line
        // pass is assisted, so a teammate off to one side cannot pull the aim.
        const gap = Math.abs(dx * Math.cos(look) - dz * Math.sin(look));
        if (angle < 0.36 && gap < Math.min(1.45, 0.76 + d * 0.047) && d < best) {
          best = d;
          pick = q;
        }
        continue;
      }
      if (p.keeper || q.keeper) {
        const score = angle + d * 0.0015;
        if (angle <= 0.65 && score < best) {
          pick = q;
          best = score;
        }
        continue;
      }
      if (angle > Math.min(2.4, TUNE.passing.viewAngle * p.stats.vision)) continue;
      let risk = 0;
      for (const a of this.field[1 - p.team]) {
        const t = ((a.x - b.x) * dx + (a.z - b.z) * dz) / (d * d);
        if (t <= 0 || t >= 1) continue;
        const gap = length2(a.x - b.x - dx * t, a.z - b.z - dz * t);
        risk = Math.max(risk, clamp(1 - gap / TUNE.passing.riskDistance));
      }
      const score = angle + d * (this.loftPass ? 0.005 : 0.009) +
        (this.loftPass ? 0.08 : 0.24) * risk * p.stats.vision - (angle < TUNE.passing.lockAngle ? TUNE.passing.lockBonus : 0);
      if (score < best) {
        pick = q;
        best = score;
      }
    }
    return pick;
  }
  // Bound the intended point first, then sample one area-uniform miss only
  // on release. The HUD never consumes a random number or guides a live ball.
  passPoint(b, x, z, range) {
    const dx=clamp(x,0.45-W,W-0.45)-b.x, dz=clamp(z,0.45-L,L-0.45)-b.z;
    const scale = Math.min(1,range/Math.max(0.001,length2(dx,dz)));
    return {x:b.x+dx*scale,z:b.z+dz*scale};
  }
  // ── Error and launch planning ──
  // passError sets the radius. passScatter samples the miss. Keep preview and release on the
  // same radius formula.
  passError(a, lead, distance, air) {
    const base = TUNE.lead.baseSpread * clamp(distance / TUNE.lead.spreadDistance);
    return Math.min(TUNE.lead.maxSpread, (base + (TUNE.lead.linearError * lead + TUNE.lead.quadraticError * lead * lead) *
      (0.8 + 0.4 * clamp(distance/38))) * a.accuracy * (air ? TUNE.lead.loftError : 1));
  }
  passScatter(point, radius, range) {
    if (!radius) return point;
    const angle = Math.random() * TAU, amount = Math.sqrt(Math.random()) * radius;
    const hit = this.passPoint(this.ball, point.x + amount * Math.sin(angle),
      point.z + amount * Math.cos(angle), range);
    return dist(hit,this.ball) < TUNE.passing.minRange ? point : hit;
  }
  passPlan(q = this.passTarget(), release = false) {
    const b = this.ball, air = this.loftPass, p = this.me, a = p.stats;
    let yaw = this.view.aim().yaw, d = this.powerMode ? (air ? TUNE.passing.lineAir : TUNE.passing.lineGround) : air ? TUNE.passing.normalAir : TUNE.passing.normalGround;
    if (this.setPiece?.kind === 'throw') return this.throwPlan(p, q, yaw, air);
    if (this.setPiece?.kind === 'corner' && air)
      return { q, spec: this.cornerCross(p, q, yaw, this.bend * a.bend, this.powerMode) };
    const range = passRange(a, air && trait(p, 'outlet'));
    let lead = 0, spread = 0, aim, landing;
    if (!q) d *= a.range;
    if (q) {
      const lock = this.passLock, manual = lock?.q === q && length2(lock.x,lock.z) > TUNE.lead.threshold;
      const t = Math.min(air ? TUNE.lead.airLookahead : TUNE.lead.groundLookahead, dist(b,q)/(air ? 12 : 16)) * (1 - 0.22*a.accuracy);
      const auto = this.passPoint(b,q.x+q.vx*t,q.z+q.vz*t,range);
      if (manual) {
        const sn=Math.sin(lock.yaw), cs=Math.cos(lock.yaw);
        aim = this.passPoint(b,auto.x+lock.x*cs+lock.z*sn,auto.z-lock.x*sn+lock.z*cs,range);
        // Reject an accidental kick under the passer's own feet.
        if (dist(b,aim)<TUNE.passing.minRange) aim=auto;
        lead = dist(auto,aim);
      } else aim=auto;
      if (this.powerMode && !manual) {
        // An unadjusted line pass follows the crosshair exactly.
        d=(aim.x-b.x)*Math.sin(yaw)+(aim.z-b.z)*Math.cos(yaw);
        aim={x:b.x+clamp(d,TUNE.passing.minRange,range)*Math.sin(yaw),z:b.z+clamp(d,TUNE.passing.minRange,range)*Math.cos(yaw)};
        landing=aim;
      } else {
        spread=this.passError(a,lead,dist(b,aim),air);
        landing=release ? this.passScatter(aim,spread,range) : aim;
        d=dist(b,landing);
        yaw=Math.atan2(landing.x-b.x,landing.z-b.z);
      }
    }
    const runTime = lead > TUNE.lead.threshold ? dist(q,aim) / (TUNE.lead.runnerSpeed * q.stats.pace * (trait(q,'poacher') ? TUNE.traits.poacher : 1)) : 0;
    const spec = passImpulse(d, yaw, this.bend * a.bend * (air && trait(p,'outside') ? TUNE.traits.outside : 1),
      air, this.powerMode, a.delivery * (trait(p,'quickpass') && this.time-p.receivedAt<1 ? TUNE.traits.quickPass : 1),
      range, runTime);
    if (!q) spec.distance = Infinity;
    return { q, spec, aim, landing, lead, spread };
  }
  // Assign a second runner only when the actual delivery splits their zones.
  // The offside snapshot was taken at contact, before either run starts.
  // ── Chasing a pass ──
  // The shared zone can recruit a second runner. The Poacher bonus also affects delivery timing.
  passRunners(p, q, landing, lead) {
    const f=this.shot;
    f.receiver=q;
    if (!q || !landing || lead <= TUNE.lead.threshold || q.keeper) return;
    f.lead = { x:landing.x,z:landing.z,distance:lead,from:{x:this.ball.x,z:this.ball.z} };
    const d=dist(q,landing);
    let best=Infinity;
    for (const other of this.field[p.team]) {
      if (other===p || other===q || other.stun || this.flagged?.has(other)) continue;
      const gap=dist(other,landing), span=dist(q,other);
      const split=(q.x-landing.x)*(other.x-landing.x)+(q.z-landing.z)*(other.z-landing.z)<=0;
      const shared=Math.abs(gap-d)<=Math.max(TUNE.lead.partnerMargin,TUNE.lead.partnerFraction*span) && gap<=Math.max(8,lead*1.45);
      if ((split || shared) && gap<=Math.max(d+4,lead+3) && gap<best) {
        best=gap; f.partner=other;
      }
    }
  }
  pass() {
    const { q, spec, aim, landing, lead, spread } = this.passPlan(this.passTarget(),true);
    this.clearInput();
    this.kickTime = 0;
    this.launch(this.me, spec);
    this.passRunners(this.me,q,landing,lead);
    if (aim) this.shot.target={...aim,spread,late:false};
    const title = spec.hand ? 'Throw-in' : spec.power
      ? spec.air
        ? 'Line lob'
        : 'Line pass'
      : spec.air
        ? 'Lofted pass'
        : 'Ground pass';
    this.notice(title + (q ? '  ·  ' + q.name : ''), spec.power ? POWER : spec.air ? '#aee3ff' : BLUE, 0.77);
  }
  notice(str, color = 'white', secs = 0.8) {
    if (/^Saved/.test(str) && typeof StadiumAudio !== 'undefined') { this.audio('save'); StadiumAudio.event('save',this); }
    this.lastEvent = str;
    this.noticeTime = secs;
    this.noticeColor = color;
  }
  closest(team, q, except = null) {
    let best = null,
      d = Infinity;
    for (const p of this.field[team]) {
      if (except === p) continue;
      let l = dist(p, q) + (p.stun > 0 ? 1.65 : 0);
      if (l < d) {
        d = l;
        best = p;
      }
    }
    return best;
  }
  // Handle one press edge. The browser suppresses key repeat and maps physical keys to actions.
  // ── Input actions ──
  // Logical names come from defaults in tuning.js. Mouse and keyboard binding happens in
  // main.js. Keep the mirrored guest path in duel.js in sync.
  press(k, stamp = this.time * 1000, switchId = this.switchId) {
    if (this.done) return;
    // These are choices, independent of the held keys cleared on pause or turnover.
    if (k === 'curlL' || k === 'curlR') {
      const next = k === 'curlR' ? 1 : -1;
      this.curveSide = this.curveSide === next ? 0 : next;
      this.modeFlash = 0.36;
      this.audio('tap');
      if (this.powerMode)
        this.notice(
          this.curveSide ? 'Curve saved · ' + (this.curveSide > 0 ? 'right' : 'left') : 'Curve cleared'
        );
      return;
    }
    if (k === 'plan') {
      if (this.practice || this.size === 1) return;
      const side = this.me.team;
      const key = PLAN_KEYS[(PLAN_KEYS.indexOf(this.plans[side]) + 1) % PLAN_KEYS.length];
      this.plans[side] = key;
      for (const p of this.field[side]) p.supportGoal = null;
      this.notice(PLANS[key].label, LIME, 1.2);
      this.audio('tap');
      return;
    }
    if (this.penaltyFlight || this.pens?.result || this.setPiece) {
      const a = this.setPiece || this.penaltyFlight;
      if (k === 'swap' && this.setPiece) return this.chooseTaker(-1, a.id);
      if (a?.kind === 'penalty' && a.keeper === this.me && k === 'tackle') {
        this.divePenalty(a, Number(this.keys.has('right')) - Number(this.keys.has('left')));
        return;
      }
      if (!this.setPiece || !this.control || !['shoot', 'pass', 'mode', 'center'].includes(k)) return;
      if (a.kind === 'penalty' && k === 'pass') return;
      if (a.kind === 'throw' && k === 'shoot') k = 'pass';
    }
    if (k === 'lock') {
      if (this.field[this.me.team].length < 2) return this.notice('Solo player');
      this.playerLock = !this.playerLock;
      if (!this.playerLock && this.owner?.team === this.me.team)
        this.changeTo(this.owner);
      this.notice(this.playerLock ? 'Locked · ' + this.me.name : 'Auto switch on', LIME);
      this.audio('tap');
      return;
    }
    if (this.gkDrill && ['keeper','swap','lock','mode','shoot','pass'].includes(k)) return;
    if (k === 'keeper') {
      if (this.restart || this.scoreTime) return;
      const team = this.me.team;
      if (!this.keep[team]) return this.notice('No keeper in this mode');
      if (!this.manualKeeper) return this.notice('AI goalkeeper');
      const fieldPlayer = this.owner?.team === team && !this.owner.keeper
        ? this.owner : this.closest(team, this.ball);
      this.changeTo(this.me.keeper ? fieldPlayer : this.keep[team]);
      this.audio('tap');
      return;
    }
    if (k === 'swap') {
      if (this.restart || this.scoreTime) return;
      // The client sends the last visibly highlighted shirt, never a position.
      const q = this.players[switchId];
      if (q && q.team === this.me.team && q !== this.me && (!q.keeper || (TRACK_KEEPERS && this.manualKeeper))) {
        this.changeTo(q);
        this.audio('tap');
      } else this.notice('Aim at a teammate');
      return;
    }
    if (k === 'mode') {
      this.powerMode = !this.powerMode;
      this.audio(this.powerMode ? 'driveOn' : 'tap');
      this.modeFlash = 0.5;
      return;
    }
    if (k === 'center') {
      this.view.recenter(this);
      return;
    }
    if (k === 'reset' && this.practice) {
      this.setup(0);
      this.view.resetLook(this);
      this.audio('tap');
      return;
    }
    if (
      this.scoreTime ||
      this.restart ||
      !['up', 'left', 'down', 'right', 'shoot', 'pass', 'dribble', 'tackle', 'jump'].includes(k)
    )
      return;
    // Host and guest submit intent separately. A turnover must never turn
    // an attempted dribble into a tackle or a defensive press into a skill.
    if (k === 'dribble' && (!this.control || this.me.keeper)) return;
    if (k === 'tackle' && this.owner?.team === this.me.team) return;
    if (this.wait) {
      this.wait = false;
      if (!this.practice) this.audio('start');
    }
    const p = this.me;
    if (k === 'jump') {
      if (this.jump(p)) this.audio('dash');
      return;
    }
    if ((p.jumpY || p.jumpV) && (k === 'dribble' || k === 'tackle')) return;
    if (k === 'pass' && this.control && !p.stun) {
      this.clearInput();
      this.passStart = stamp;
      this.passHeld = 0;
      this.lockPass();
      this.kickTime = 0;
      return;
    }
    if (k === 'shoot' && !p.stun && (this.control || !this.owner)) {
      this.clearInput();
      this.charge = 0;
      this.audio('charge');
    }
    // A locked player can also call while a teammate is about to receive.
    // Clear on receiving the ball so a quick return cannot trigger an echo.
    if (k === 'pass' && !this.control && !p.stun && (this.owner?.team === p.team ||
        (this.playerLock && this.shot?.kind === 'pass' && this.shot.team === p.team))) {
      p.calledUntil = this.time + TUNE.aerial.callTime;
      this.notice('Calling for pass', LIME);
      return;
    }
    if (k === 'tackle' && p.keeper) {
      if (p.cool || p.stun) return;
      // Commit to the movement side or, from a standstill, the ball side.
      const lateral = this.moveVector().x;
      const side = Math.abs(lateral) > 0.1 ? lateral : this.ball.x + this.ball.vx * 0.18 - p.x;
      p.diveDir = Math.sign(side) * face(p.team) || 1;
      p.dive = TUNE.saves.diveTime;
      p.cool = TUNE.saves.diveCooldown;
      this.audio('dash');
      return;
    }
    if ((k === 'dribble' || k === 'tackle') && !p.stun) {
      // Prevent offensive dribbling while recovering stamina.
      if (this.control && p.tired) {
        this.notice('Recovering stamina');
        return;
      }

      const v = this.moveVector(),
        moving = length2(p.vx, p.vz) > TUNE.skills.movingSpeed || !!(v.x || v.z);
      const sprint = moving && this.keys.has('sprint') && !p.tired;
      // A second, distinct key down upgrades the in-progress move. The first tap
      // always takes effect immediately, even when the player never taps again.
      if (
        this.control &&
        this.tapMove?.player === p &&
        stamp >= this.tapMove.at &&
        stamp - this.tapMove.at <= TUNE.skills.doubleTapMs &&
        p.move &&
        !p.move.hit
      ) {
        this.tapMove = null;
        this.skill(p, chosen(p, 'double'), v, true);
        return;
      }
      if (p.cool || p.move) return;
      this.tapMove = this.control ? { player: p, at: stamp, time: this.time, held: true } : null;
      const type = this.control
        ? chosen(p, sprint ? 'sprint' : moving ? 'move' : 'stand')
        : sprint
          ? 'slide'
          : 'poke';
      this.skill(p, type, v);
      // A first-tap flick would normally detach the ball after 0.15 s,
      // before we can recognize a hold or second tap. Both thresholds live in TUNE.skills.
      if (this.control && ['rainbow', 'scoop', 'hop'].includes(type))
        p.move.windup = true;
    }
  }
  // A release commits exactly one kick. A turnover or pause cancels any pending charge.
  release(k, stamp) {
    if (this.setPiece?.kind === 'throw' && k === 'shoot') k = 'pass';
    if (k === 'dribble' && this.tapMove) this.tapMove.held = false;
    if (k === 'pass' && this.passHeld >= 0) {
      if (Number.isFinite(stamp)) this.passHeld = Math.max(0, (stamp - this.passStart) / 1000);
      if (this.control && !this.me.stun && !this.restart && !this.scoreTime) this.pass();
      else this.clearInput();
      return;
    }
    if (k !== 'shoot' || this.charge < 0) return;
    if (
      !this.restart &&
      !this.scoreTime &&
      !this.me.stun &&
      (this.control || (!this.owner && !this.me.jumpY && dist(this.me, this.ball) < 1.38 && this.ball.y < 1.42))
    ) {
      if (!this.owner && (this.authority || this).illegalTouch(this.me)) return;
      const spec = this.shotSpec();
      this.launch(this.me, spec);
      this.kickTime = TUNE.feedback.timingDisplay;
      this.kickLabel = spec.perfect ? 'PERFECT' : spec.late
        ? 'LATE'
        : spec.timed
          ? 'SWEET SPOT'
          : this.charge < 0.27
            ? 'SOFT TOUCH'
            : 'EARLY';
      this.kickMark = clamp(this.charge / TUNE.shooting.meterSeconds);
      this.kickColor = spec.perfect ? PERFECT_GOLD : spec.late ? '#ff6e68' : spec.timed ? LIME : BLUE;
    }
    this.clearInput();
  }
  changeTo(p) {
    // Applies to swaps, possession changes, unlocking and restarts alike.
    if (p?.keeper && !this.manualKeeper) return;
    if (p && p !== this.me) {
      this.me.calledUntil = -1;
      if (this.shot?.player === this.me) this.shot.handoff = false;
      this.me = p;
      this.switchId = -1;
      this.clearInput();
    }
  }
  // Lock in the direction at skill start so changing camera yaw cannot rotate a live tackle.
  // ── Skill dispatch ──
  // Duration, recovery, repeat slide delay and one-time energy costs use separate groups. The
  // move names also drive the rig and the editor.
  skill(p, type, v, upgrade = false) {
    // The slide rest is separate so standing challenges and dribbles recover sooner.
    if (type === 'slide') {
      if (p.slideRest > 0) {
        if (p === this.me) this.notice('Slide ready in ' + p.slideRest.toFixed(1) + 's');
        return;
      }
      // Separate from the short recovery before a standing poke.
      // ── Repeating a slide ──
      // At full energy only the base rest applies. The fatigue penalty scales with the missing
      // fraction of the bar. The trait multiplier applies to the resulting interval.
      const interval = TUNE.tackles.slideRest + (1 - p.energy) * TUNE.tackles.fatigueDelay;
      p.slideRest = interval * (trait(p, 'quickSlide') ? TUNE.traits.quickSlide : 1);
    }
    const defense = type === 'slide' || type === 'poke',
      dur = {
        sole: TUNE.moveTime.sole, vcut: TUNE.moveTime.vcut, croqueta: TUNE.moveTime.croqueta, reverse: TUNE.moveTime.reverse, heel: TUNE.moveTime.heel, chop: TUNE.moveTime.chop,
        roll: TUNE.moveTime.roll,
        drag: TUNE.moveTime.drag,
        scissor: TUNE.moveTime.scissor,
        elastic: TUNE.moveTime.elastic,
        spin: TUNE.moveTime.spin,
        dash: TUNE.moveTime.dash,
        scoop: TUNE.moveTime.scoop,
        hop: TUNE.moveTime.hop,
        step: TUNE.moveTime.step,
        cut: TUNE.moveTime.cut,
        push: TUNE.moveTime.push,
        poke: TUNE.moveTime.poke,
        slide: TUNE.moveTime.slide,
        rainbow: TUNE.moveTime.rainbow,
      }[type];
    const b = this.ball,
      dir = norm(b.x - p.x, b.z - p.z);
    if (defense && (dist(p, b) < TUNE.tackles.assistRange || (!v.x && !v.z))) v = dir;
    if (!v.x && !v.z) v = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    const rival = !defense && p !== this.me ? this.closest(1 - p.team, p) : null;
    const lateral = v.x * Math.cos(p.yaw) - v.z * Math.sin(p.yaw);
    const sign = rival
      ? Math.sign((p.x - rival.x) * v.z - (p.z - rival.z) * v.x) || 1
      : p === this.me
        ? Math.abs(lateral) > TUNE.skills.direction
          ? Math.sign(lateral)
          : p.foot || p.touchSide
        : 1;
    p.foot = -sign;
    p.move = {
      type,
      t: 0,
      dur,
      x: v.x,
      z: v.z,
      sign,
      startSide: p.touchSide,
      hit: false,
      sprint: p.fast || this.keys.has('sprint'),
    };
    p.cool = {
      sole: TUNE.cooldown.sole, vcut: TUNE.cooldown.vcut, croqueta: TUNE.cooldown.croqueta, reverse: TUNE.cooldown.reverse, heel: TUNE.cooldown.heel, chop: TUNE.cooldown.chop,
      roll: TUNE.cooldown.roll,
      drag: TUNE.cooldown.drag,
      scissor: TUNE.cooldown.scissor,
      elastic: TUNE.cooldown.elastic,
      spin: TUNE.cooldown.spin,
      dash: TUNE.cooldown.dash,
      scoop: TUNE.cooldown.scoop,
      hop: TUNE.cooldown.hop,
      step: TUNE.cooldown.step,
      cut: TUNE.cooldown.cut,
      push: TUNE.cooldown.push,
      poke: trait(p, 'thief') ? TUNE.cooldown.thiefPoke : TUNE.cooldown.poke,
      slide: TUNE.cooldown.slide,
      rainbow: TUNE.cooldown.rainbow,
    }[type];
    // Dribbling affects attacking recovery only. Defensive cooldowns stay fair.
    if (!defense) p.cool *= p.stats.recovery;
    // A hold or double tap replaces the initial move. Charge once per input
    // sequence, even if both its first and final moves are aerial skills.
    if (type === 'slide') {
      p.energy = clamp(p.energy - TUNE.stamina.slideCost);
    } else if (!defense && !upgrade) {
      const dribbleCost = trait(p, 'efficientDribbler') ? TUNE.stamina.efficientCost : TUNE.stamina.dribbleCost;
      p.energy = clamp(p.energy - dribbleCost);
    }

    // Preserve existing dash mechanics
    if (['push', 'dash', 'heel', 'slide'].includes(type)) {
      p.dash = TUNE.skills.dashTime;
    }
    if (p === this.me) {
      this.notice(
        {
          ...MOVES,
          cut: 'Body feint',
          push: 'Knock-on',
          slide: 'Slide tackle',
          poke: 'Poke tackle',
          rainbow: 'Rainbow flick',
        }[type],
        defense ? 'white' : BLUE,
        0.54
      );
      this.audio(type === 'step' || type === 'poke' ? 'dribble' : 'dash');
    }
  }
  // ── Flicks and strikes ──
  // The vertical impulse launches the ball. launch also starts feedback and records the play for
  // offside.
  flick(p, m) {
    this.recordPlay(p);
    const b = this.ball,
      pace = (m.sprint ? TUNE.skills.sprintFlick : TUNE.skills.flick) * p.stats.pace;
    // Scoop from the feet. After contact the ball is free and either team can
    // take the dropping ball. Continuing the run meets it on its first descent.
    m.hit = true;
    endShotFlight(b);
    const pad = p.team ? this.red : this;
    if (pad?.me === p) pad.clearInput();
    Object.assign(b, {
      y: Math.max(b.y, 0.27),
      vx: m.x * pace,
      vz: m.z * pace,
      vy: m.type === 'hop' ? TUNE.skills.hop : m.type === 'scoop' ? TUNE.skills.scoop : TUNE.skills.rainbow,
      curl: 0,
      lock: TUNE.skills.lockout,
    });
    this.owner = null;
    this.side = p.team;
    this.last = p;
    this.shot = { team: p.team, age: 0, kind: 'rainbow', player: p };
    this.trail = [];
    this.burstFX(b, '#75ffef', 12);
    this.audio('rainbow');
    this.notice(MOVES[m.type], LIME, 1.07);
  }
  // Detach the ball and store the visual estimate before applying a potentially late kick.
  launch(p, spec) {
    const match = this.authority || this;
    if (!match.owner && match.illegalTouch(p)) return;
    const restart = match.setPiece;
    match.recordPlay(p);
    if (this.practice && p.team === Number(this.drill === 'defend' || this.gkDrill) && !spec.pass)
      this.trainingShots++;
    p.shotLoad = 0;
    const b = this.ball,
      { speed, yaw, timed } = spec;
    const lateral = (b.x - p.x) * Math.cos(p.yaw) - (b.z - p.z) * Math.sin(p.yaw);
    p.strikeSide = Math.abs(lateral) > 0.04 ? Math.sign(lateral) : p.touchSide;
    let target = null;
    if (!spec.header && p === this.me && (spec.pass || speed > 12)) {
      const planned = spec.pass ? spec : this.shotSpec(this.charge, true);
      const landing = forecast(b, p, planned).path.at(-1);
      target = { ...landing, late: !!spec.late, spread: targetRadius(this.charge, this.shooting.late) };
    }
    impulse(b, p, spec);
    b.lock = spec.air ? TUNE.feedback.airLock : TUNE.feedback.kickLock;
    this.tapMove = null;
    this.owner = null;
    this.last = p;
    this.side = p.team;
    this.shot = {
      team: p.team,
      age: 0,
      kind: spec.pass ? 'pass' : speed > 19 ? 'shot' : 'kick',
      cross: restart?.kind === 'corner' && spec.air ? forecast(b, p, spec).path.at(-1) : null,
      wideCross: !!(spec.pass && spec.air && !spec.hand && Math.abs(b.x) > POST &&
        b.x * b.vx < 0 && Math.abs(b.vx) >= 0.5 * Math.abs(b.vz)),
      handoff: p.keeper && p === this.me && !this.playerLock,
      power: speed / 32,
      drive: !!spec.power,
      perfect: !!spec.perfect,
      timed,
      player: p,
      target,
    };
    p.kick = spec.header ? 0 : TUNE.feedback.kickPose;
    p.yaw = yaw;
    p.move = null;
    p.vx *= TUNE.feedback.followThrough;
    p.vz *= TUNE.feedback.followThrough;
    this.trail = [];
    if (!spec.pass && speed > 19 && typeof StadiumAudio !== 'undefined') StadiumAudio.event('shot',match,{player:p});
    this.audio(spec.power && timed ? 'power' : timed ? 'flow' : !spec.pass && speed > 19 ? 'shot' : 'pass');
    this.burstFX(b, spec.perfect ? PERFECT_GOLD : p.team ? RED : spec.power ? POWER : timed ? LIME : BLUE, timed ? TUNE.feedback.timedBurst : TUNE.feedback.regularBurst);
    if (p === this.me) {
      this.freeze = 0;
      this.flow = timed ? 0.49 : 0;
      this.driveFinish = !!spec.power;
    }
    if (restart) match.releasedPiece(restart);
    const keeper = this.keep[1 - p.team];
    if (keeper)
      keeper.wait = (p.team && !this.multiplayer ? LEVELS[1].save : this.ai.save) / keeper.stats.saves;
  }
  // Each human follows their own team. Never turn a held shot from the
  // previous player into a clearance when the keeper catches the ball.
  followBall(p) {
    const pending = this.charge;
    this.clearInput();
    if (p.team !== this.me.team || (this.playerLock && this.me !== p)) return;
    this.changeTo(p);
    if (!p.keeper && pending >= 0 && this.keys.has('shoot')) this.charge = pending;
  }
  // Transfer possession and any pending first-time shot to the player meeting the ball.
  // ── Taking possession ──
  // Check switching, lock, keeper control and first-touch bonuses together when changing
  // ownership.
  take(p) {
    if (this.illegalTouch(p)) return;
    endShotFlight(this.ball);
    this.flagged = this.firstTouch = this.goalKickTaker = null;
    if (this.practice && p.keeper) {
      this.trainingSaves++;
      this.restart = { practice: true, time: TUNE.training.saveReset };
      this.clearInput();
      this.notice('Saved · ' + p.name, LIME, 0.92);
      this.owner = p;
      this.shot = null;
      this.ball.vx = this.ball.vy = this.ball.vz = 0;
      this.ball.y = 0.96;
      this.ball.x = p.x;
      this.ball.z = p.z + face(p.team) * 0.26;
      return;
    }
    const prev = this.owner,
      prior = this.side;
    const wasPass = this.shot?.kind === 'pass' && this.shot.team === p.team;
    // Preserve a little of a firm pass's momentum through the receiving touch.
    // A skilled receiver cushions it. An exposed touch invites a challenge.
    const incoming = length2(this.ball.vx, this.ball.vz);
    if (wasPass && !p.keeper && incoming > TUNE.feedback.heavyThreshold) {
      const weight = clamp((incoming - TUNE.feedback.heavyThreshold) / 19) * clamp(1.62 - p.stats.receive, 0.05, 1);
      p.recoverTouch = TUNE.feedback.touchTime;
      p.touchX = weight * this.ball.vx / incoming;
      p.touchZ = weight * this.ball.vz / incoming;
    } else p.recoverTouch = 0;
    if (prev && prev !== p) {
      prev.stun = 0.26;
      prev.move = null;
      if (prev === this.me) this.clearInput();
    }
    if (this.shot?.kind === 'rainbow' && this.shot.player === p && this.shot.beat)
      this.notice('Defender beaten', LIME, 0.8);
    const lateral = (this.ball.x - p.x) * Math.cos(p.yaw) - (this.ball.z - p.z) * Math.sin(p.yaw);
    if (Math.abs(lateral) > 0.035) p.touchSide = Math.sign(lateral);
    this.shot = null;
    p.calledUntil = -1;
    p.receivedAt = wasPass ? this.time : -10;
    if (prior !== p.team) this.turnover = this.time;
    this.owner = p;
    this.side = p.team;
    this.last = p;
    this.ball.lock = 0;
    this.ball.curl = 0;
    this.ball.fadeAt = 0;
    this.ball.vx = p.vx;
    this.ball.vz = p.vz;
    this.ball.vy = 0;
    p.hold = 0;
    p.feinted = false;
    const heavyTouch = p.recoverTouch ? length2(p.touchX, p.touchZ) : 0;
    p.inv = Math.max(TUNE.feedback.protection + (p.stats.receive - 1) * 0.19 - 0.22 * heavyTouch +
      (wasPass && trait(p, 'velvet') ? TUNE.feedback.velvet : 0), p.inv);
    p.press = 0;
    this.followBall(p);
    this.red?.followBall(p);
    if (prior !== p.team && !p.keeper)
      this.notice(p.team ? 'Turnover' : 'Ball won', p.team ? '#ff9d97' : BLUE, 0.58);
    if (prior !== p.team && !p.keeper)
      this.red?.notice(p.team ? 'Ball won' : 'Turnover', p.team ? LIME : '#ff9d97', 0.58);
  }
  burstFX(q, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        r = 1 + Math.random() * 6;
      this.particles.push({
        x: q.x,
        z: q.z,
        y: q.y || 0.2,
        vx: Math.cos(a) * r,
        vz: Math.sin(a) * r,
        vy: Math.random() * 5,
        life: TUNE.feedback.particleLife + Math.random() * TUNE.feedback.lifeSpread,
        color: i % 3 ? color : 'white',
      });
    }
  }
  goal(team) {
    this.flagged = this.firstTouch = this.goalKickTaker = null;
    this.netImpact = { x:this.ball.x, y:this.ball.y, team,
      strength:clamp(Math.abs(this.ball.vz) / 26, 0.34, 1), at:this.time };
    this.score[team]++;
    this.scoreTime = this.practice ? TUNE.training.goalReset : TUNE.rules.goalPause;
    this.scored = team;
    this.freeze = 0;
    this.flow = 0;
    this.noticeTime = 0;
    this.audio('goal');
    typeof StadiumAudio !== 'undefined' && StadiumAudio.event('goal',this,{player:this.last});
    this.burstFX(this.ball, team ? RED : LIME, TUNE.feedback.goalBurst);
    this.shot = null;
    this.owner = null;
    this.clearInput();
    this.red?.clearInput();
  }
  // All distances below are measured toward the attacking goal. Use the same
  // 34 cm half-width as player contact, extended by the current stride. A tie
  // between the trailing edge and the defender's leading edge is ALWAYS legal.
  // ── Offside and restarts ──
  // Save the line at the pass. Assess involvement on a later touch or challenge. Test both
  // attack directions.
  bodyDepth(p) {
    return TUNE.rules.bodyDepth + TUNE.rules.strideDepth * p.run * Math.abs(Math.sin(p.step) * Math.cos(p.yaw));
  }
  offsideLine(team) {
    if (this.practice || this.size === 1) return Infinity;
    const dir = face(team);
    let first = -Infinity, second = -Infinity;
    // Include the keeper. If they rush out, another defender can cover the goal.
    for (const p of this.players) {
      if (p.team === team) continue;
      const edge = p.z * dir + this.bodyDepth(p);
      if (edge > first) { second = first; first = edge; }
      else if (edge > second) second = edge;
    }
    return Math.max(0, second, this.ball.z * dir + BALL);
  }
  beyond(p, line = this.offsideLine(p.team)) {
    return p.z * face(p.team) - this.bodyDepth(p) > line + 1e-6;
  }
  exemptPlay() {
    return this.goalKickTaker != null || ['corner', 'throw', 'penalty'].includes(this.setPiece?.kind);
  }
  // Freeze eligibility on release, not on reception. Keep it across rebounds
  // even when the flight object expires. A controlled touch starts a new phase.
  recordPlay(p) {
    this.flagged = null;
    const restart = this.setPiece;
    if (!this.exemptPlay() && this.size > 1 && !this.practice) {
      const line = this.offsideLine(p.team);
      for (const q of this.players) {
        if (q !== p && q.team === p.team && this.beyond(q, line))
          (this.flagged ??= new Set()).add(q);
      }
    }
    this.goalKickTaker = null;
    this.firstTouch = restart ? { kind: restart.kind, taker: p } : null;
  }
  illegalTouch(p) {
    if (this.flagged?.has(p)) {
      this.award('indirect', 1 - p.team, p.x, p.z, 'Offside');
      return true;
    }
    if (this.firstTouch?.taker === p && this.size > 1) {
      this.award('indirect', 1 - p.team, p.x, p.z, 'Double touch');
      return true;
    }
    return false;
  }
  // Only a nearby attacker actively competing for a playable ball interferes.
  // Standing offside away from play never stops a teammate's attack.
  challenged() {
    if (!this.flagged || this.ball.y > TUNE.rules.interferenceHeight) return false;
    for (const q of this.flagged) {
      const d = dist(q, this.ball);
      if (d > TUNE.rules.challengeRadius || q.stun || (d > 0.64 && !q.move &&
          q.vx * (this.ball.x - q.x) + q.vz * (this.ball.z - q.z) <= 0.22)) continue;
      for (const p of this.players)
        if (p.team !== q.team && dist(p, this.ball) < 1.26 && dist(p, q) < 1.48)
          return this.illegalTouch(q);
    }
    return false;
  }
  ruleNotice(message, color = 'white', time = 1.3) {
    this.notice(message, color, time);
    this.red?.notice(message, color, time);
  }
  award(kind, team, x, z, reason = '') {
    const dir = face(team);
    if (kind === 'penalty') { x = 0; z = dir * (L - goalBoxes().boxD * TUNE.rules.penaltySpot); }
    if (kind === 'indirect' && Math.abs(x) < goalBoxes().smallW && dir * z > L - goalBoxes().smallD)
      z = dir * (L - goalBoxes().smallD);
    this.restart = {
      kind, team,
      time: ['throw','corner','goalKick'].includes(kind) ? TUNE.restarts.outPause : TUNE.restarts.pause,
      corner: kind === 'corner', end: ['corner', 'goalKick'].includes(kind),
      x: kind === 'throw' ? Math.sign(x) * W : clamp(x, 0.4 - W, W - 0.4),
      z: clamp(z, 0.4 - L, L - 0.4)
    };
    for (const p of this.players) p.jumpY = p.jumpV = p.nod = 0;
    this.flagged = this.firstTouch = this.goalKickTaker = this.setPiece = null;
    this.owner = this.shot = null;
    this.freeze = this.flow = 0;
    this.clearInput();
    this.red?.clearInput();
    this.ruleNotice((reason ? reason + ' · ' : '') + RESTART_NAMES[kind] + ' · ' +
      (team ? 'Red' : 'Blue'), team ? '#ffa79e' : BLUE, 1.12);
    this.audio('whistle');
    if (typeof StadiumAudio !== 'undefined') StadiumAudio.event(reason === 'Offside' ? 'offside' : kind,this);
  }
  out(end) {
    const b = this.ball;
    if (this.practice) {
      this.owner = this.shot = null;
      this.clearInput();
      for (const p of this.players) p.jumpY = p.jumpV = p.nod = 0;
      this.restart = { time: TUNE.restarts.outPause, practice: true, kind: 'out' };
      this.notice('Out of play', 'white', 1);
      this.audio('tap');
      return;
    }
    const team = 1 - this.last.team, dir = Math.sign(b.z);
    if (!end) this.award('throw', team, b.x, b.z);
    else if (dir === face(team)) this.award('corner', team, Math.sign(b.x || 1) * (W - TUNE.restarts.cornerInset), dir * (L - TUNE.restarts.cornerInset));
    else this.award('goalKick', team, 0, dir * (L - goalBoxes().smallD));
  }
  checkBoundary() {
    const b = this.ball;
    if (Math.abs(b.z) > L + BALL) {
      const team = b.z > 0 ? 0 : 1;
      const first = this.firstTouch;
      // A direct own goal from a restart is a corner. Throws and indirect
      // kicks that cross the other goal untouched instead yield a goal kick.
      const direct = !first || (team === first.taker.team && !['throw','indirect'].includes(first.kind));
      if (Math.abs(b.x) < POST - BALL && b.y < BAR - BALL && direct) this.goal(team);
      else this.out(true);
    } else if (Math.abs(b.x) > W + BALL) this.out(false);
    else return false;
    return true;
  }
  // A late challenge into the carrier's legs before reaching the ball is a
  // foul. A well-timed ball-first challenge, dodge or mere miss stays live.
  // ── Foul decision ──
  // Contact timing and ball-first checks come before the player-specific foul probability from
  // stats.js.
  trips(p, o, m, forward, slide) {
    if (this.practice || !o || o.evade > 0 || m.hit) return false;
    const dx = o.x - p.x, dz = o.z - p.z;
    const legs = dx * m.x + dz * m.z, lateral = Math.abs(dx * m.z - dz * m.x);
    if (legs < 0.18 || legs > (slide ? TUNE.rules.lateSlide : TUNE.rules.latePoke) || lateral > (slide ? 0.51 : 0.34) ||
        forward - legs < (slide ? 0.22 : 0.48) || dist(p, this.ball) <= dist(p, o) + TUNE.rules.ballFirst) return false;
    // One decision per challenge, even when both players overlap for many ticks.
    // A waived trip does not award the defender possession.
    m.hit = true;
    if (trait(p, 'golden') || Math.random() >= p.stats.foulChance) return false;
    const { boxW, boxD } = goalBoxes();
    const inside = Math.abs(o.x) <= boxW && face(o.team) * o.z >= L - boxD;
    this.award(inside ? 'penalty' : 'free', o.team, o.x, o.z, 'Foul');
    return true;
  }
  // Freeze motion during setup, preserving ratings, energy and slide recovery.
  place(p, x, z, yaw) {
    Object.assign(p, { x: clamp(x, -W, W), z: clamp(z, 0.32 - L, L - 0.32), yaw,
      vx: 0, vz: 0, run: 0, dash: 0, fast: false, move: null, stun: 0, stagger: 0,
      jumpY: 0, jumpV: 0, jumpRest: 0, nod: 0,
      dive: 0, kick: 0, hold: 0, press: 0, chaseOwner: null, pressTarget: null, inv: 0, evade: 0, supportGoal: null, calledUntil: -1 });
  }
  setBall(x, z, y) {
    endShotFlight(this.ball);
    Object.assign(this.ball, { x, z, y, vx: 0, vy: 0, vz: 0, lock: 0, curl: 0, fadeAt: 0 });
    this.trail = [];
    this.shot = this.flagged = this.firstTouch = this.goalKickTaker = null;
  }
  // The order is always the actual lineup order. Bit i records outfielder
  // i on this team, independent of shirt number or the opponent's choices.
  // ── Taker eligibility ──
  // Slots are zero-based within one team. Changing takers must preserve the deadline, ball
  // position and wall. The panel is drawn in render.js.
  takerEligible(p) {
    if (!p || p.keeper) return false;
    const ps = this.pens;
    if (!ps) return true;
    const used = ps.used[p.team];
    if (used & (1 << p.slot)) return false;
    // No consecutive kicks straddling two completed rotations, except 1v1.
    return used !== 0 || this.field[p.team].length === 1 || ps.last[p.team] !== p.slot;
  }
  canChooseTaker() {
    const a = this.setPiece;
    return !!a && !this.done && a.time > 0 && a.team === this.me.team && this.me === a.taker &&
      this.control && this.charge < 0 && this.passHeld < 0 && this.field[a.team].length > 1 &&
      ['free','indirect','penalty'].includes(a.kind);
  }
  chooseTaker(slot, pieceId) {
    if (!this.canChooseTaker() || this.setPiece.id !== pieceId || !Number.isInteger(slot)) return false;
    const a = this.setPiece, old = a.taker, lineup = this.field[a.team];
    if (slot === -1) {
      for (let k=1;k<lineup.length;k++) {
        const candidate = lineup[(old.slot+k)%lineup.length];
        if (this.takerEligible(candidate)) { slot=candidate.slot; break; }
      }
    }
    const q = lineup[slot];
    if (!q || q === old || !this.takerEligible(q)) return false;
    // Swap only the two players. Keep the wall, ball, original lock, camera
    // direction, defensive keeper and deadline from the same restart.
    const {x,z,yaw}=old;
    this.place(old,q.x,q.z,q.yaw);
    this.place(q,x,z,yaw);
    a.taker = this.owner = this.last = q;
    this.changeTo(q);
    this.audio('tap');
    return true;
  }
  // ── Restart layout ──
  // Wall distance and spacing, clearance and deadlines live in restarts. Check direct and
  // indirect kicks separately.
  preparePiece(r) {
    const { kind, team, x, z } = r, dir = face(team), penalty = kind === 'penalty',
      corner = kind === 'corner', throwing = kind === 'throw', inward = x > 0 ? -1 : 1;
    const takers = [...this.field[team]];
    if (penalty) takers.sort((a, b) => (b.stats.late + b.stats.power) - (a.stats.late + a.stats.power));
    else takers.sort((a, b) => dist(a, r) - dist(b, r));
    // CPU selection, timeout fallback and manual selection share eligibility.
    const q = takers.find(p => this.takerEligible(p));
    const keeper = this.keep[1 - team] || this.field[1 - team][0];
    const nearGoal = Math.hypot(x, dir * L - z) < TUNE.restarts.wallRange;
    const yaw = throwing ? inward * Math.PI / 2 : corner ? Math.atan2(-x, -dir * 9) : Math.atan2(-x, dir * L - z);
    const pad = team ? this.red : this, defense = team ? this : this.red;
    const a = this.setPiece = { kind, team, taker: q, keeper, yaw, id: ++this.pieceId,
      time: kind === 'free' || kind === 'indirect' ? TUNE.restarts.freeTime :
        pad ? TUNE.restarts.playerTime : penalty ? TUNE.restarts.penaltyWait + Math.random() * TUNE.restarts.penaltyJitter : TUNE.restarts.aiTime,
      locked: pad?.playerLock ? pad.me : null, defending: defense?.me, diving: false };
    // CPU decisions can finish early. The visible legal deadline stays the same.
    if (!pad && (kind === 'free' || kind === 'indirect')) a.auto = TUNE.restarts.aiTime;
    this.setBall(x, z, throwing ? TUNE.restarts.throwHeight : BALL);
    for (const p of this.players) this.place(p, p.x, p.z, Math.atan2(x - p.x, z - p.z));
    this.place(q, x - (throwing ? 0 : 0.54) * Math.sin(yaw), z - (throwing ? 0 : 0.54) * Math.cos(yaw), yaw);
    if (penalty || this.keep[1 - team]) this.place(keeper, 0, dir * (L - (penalty ? 0.36 : 1.05)), team ? 0 : Math.PI);
    if (penalty) {
      let i = 0;
      for (const p of this.players) {
        if (p === q || p === keeper || (p.keeper && !this.pens)) continue;
        const offset = (i % 10 - 4.5) * 2.7;
        this.place(p, offset, dir * (this.pens ? -3 - 2 * Math.floor(i / 10) : L - 22 - 2 * Math.floor(i / 10)), yaw);
        i++;
      }
      keeper.cool = 0;
      if (this.manualKeeper) defense?.changeTo(keeper);
      else defense?.clearInput();
    } else {
      const options = takers.filter(p => p !== q);
      // Real short outlets matter on the enlarged pitches. Leave room to
      // cross into the box, or advance along the line through a second runner.
      const dz = corner || dir * z > L - 15 ? -dir : dir;
      const show = (p, dx, depth) => {
        if (p) this.place(p, x + inward * dx, z + dz * depth, Math.atan2(-inward * dx, -dz * depth));
      };
      if (throwing || corner) {
        show(options[0], corner && this.size === 3 ? W - 4 : 8, corner ? 6 : 4);
        show(options[1], corner ? Math.min(W - 4, 24) : 12, corner ? 9 : 13);
        if (corner) {
          show(options[2], W + 1, 7);
          show(options[3], W - 6, 12);
          show(options[4], 36, 5);
          const markers = this.field[1 - team].slice(-3);
          markers.forEach((p, i) => this.place(p, (i - 1) * 4, dir * (L - 6 - (i % 2) * 3), yaw + Math.PI));
        }
      } else {
        if (kind === 'indirect' || !options.some(p => dist(p, q) < 17)) {
          // Always provide an onside, square option even near either end line.
          if (options[0]) this.place(options[0], x + inward * 7, z - dir * Math.min(3, L + dir * z - 0.38), -inward * Math.PI / 2);
        }
        if (nearGoal && this.size > 1) {
          const count = Math.min(TUNE.restarts.wallPlayers, this.field[1 - team].length - 1);
          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * TUNE.restarts.wallSpacing;
            this.place(this.field[1 - team][i], x + Math.sin(yaw) * TUNE.restarts.wallDistance + Math.cos(yaw) * offset,
              z + Math.cos(yaw) * TUNE.restarts.wallDistance - Math.sin(yaw) * offset, yaw + Math.PI);
          }
        }
      }
      const gap = throwing ? TUNE.restarts.throwClearance : TUNE.restarts.clearance;
      for (const p of this.field[1 - team]) {
        if (dist(p, r) >= gap) continue;
        let aim = Math.atan2(p.x - x, p.z - z);
        if (Math.abs(x + gap * Math.sin(aim)) > W - 0.5 || Math.abs(z + gap * Math.cos(aim)) > L - 0.5)
          aim = Math.atan2(inward, -Math.sign(z));
        this.place(p, x + gap * Math.sin(aim), z + gap * Math.cos(aim), yaw + Math.PI);
      }
    }
    this.owner = this.last = q;
    this.side = team;
    this.kickTime = this.noticeTime = 0;
    if (this.red) this.red.kickTime = this.red.noticeTime = 0;
    for (const controller of [this, this.red]) controller?.clearInput();
    pad?.changeTo(q);
    if (team && pad) Object.assign(pad.view.aim(), { yaw, lift: 0.167 });
    this.audio('start');
  }
  // Limit the release cone to the pitch. Calculate the arc from hand height.
  // ── Restart execution ──
  // Throw height and travel, CPU target choice, then release. Preserve the first-touch
  // restriction on restarts.
  throwPlan(p, q, yaw, long) {
    const b = this.ball, inward = -Math.sign(b.x) * Math.PI / 2;
    if (q) yaw = Math.atan2(q.x - b.x, q.z - b.z);
    yaw = inward + clamp(wrap(yaw - inward), -1.38, 1.38);
    const range = clamp(TUNE.restarts.throwRange * p.stats.range, TUNE.restarts.throwMin, TUNE.restarts.throwMax);
    const d = clamp(q ? dist(q, b) : long ? range : 10, 3, range);
    const t = (long ? TUNE.restarts.longThrow : TUNE.restarts.shortThrow) + d * 0.028;
    const h = Math.expm1(TUNE.ball.passDrag * d) / (TUNE.ball.passDrag * t);
    const v = (TUNE.ball.gravity / 2) * t - (TUNE.restarts.throwHeight - BALL) / t;
    return { q, spec: { pass: true, air: true, hand: true, distance: d, range, yaw,
      speed: Math.hypot(h, v), lift: Math.atan2(v, h), curl: 0 } };
  }
  autoPiece(a) {
    const p = a.taker, dir = face(p.team), b = this.ball;
    const d = Math.hypot(b.x, L - dir * b.z);
    const defender = a.keeper;
    if (a.kind === 'penalty' || (a.kind === 'free' && d < TUNE.restarts.shootRange)) {
      const side = Math.abs(defender.x) > POST * 0.48 && Math.random() < 0.65
        ? -Math.sign(defender.x) : Math.random() > 0.5 ? 1 : -1;
      const x = side * POST * (0.32 + 0.61 * Math.random());
      const distance = Math.hypot(x - b.x, dir * L - b.z);
      const speed = clamp((TUNE.restarts.shotSpeed + TUNE.restarts.shotSpread * Math.random()) * p.stats.power, 19, 40) * SHOT_SPEED_MULTIPLIER;
      const error = p.stats.scatter * (this.ai.precision + 0.02) * 0.2 / (p.stats.late - p.stats.early);
      return this.launch(p, { speed, limit: TUNE.restarts.shotLimit * SHOT_SPEED_MULTIPLIER,
        yaw: Math.atan2(x - b.x, dir * L - b.z) + rand() * error,
        lift: clamp(Math.atan2(0.4 + Math.random() * 1.14 + 5.6 * (distance / speed) ** 2, distance)
          + rand() * error * 0.5, 0.02, 0.42), curl: 0 });
    }
    if (a.kind === 'corner') {
      const targets = this.field[a.team].filter(q => q !== p && Math.abs(q.x) < 10 && L - dir * q.z < 16);
      if (targets.length && Math.random() < 0.52 + 0.4 * this.passSense(p)) {
        const q = targets.sort((u, v) => v.stats.receive - u.stats.receive)[0];
        const cross = this.cornerCross(p, q, a.yaw, 0, false);
        cross.yaw += rand() * 0.024 * p.stats.accuracy;
        this.launch(p, cross);
        this.shot.receiver = q;
        return;
      }
    }
    const q = this.outlet(p);
    if (a.kind === 'throw') {
      const target = q && dist(q, b) <= TUNE.restarts.throwRange * p.stats.range ? q : this.closest(p.team, b, p);
      this.launch(p, this.throwPlan(p, target, a.yaw, !!target && dist(target, b) > 14).spec);
      this.shot.receiver = target;
    } else if (q) this.feed(p, q);
    else this.launch(p, { yaw: a.yaw, curl: 0, lift: 0.19, speed: 16 });
  }
  // Set-piece release is shared by the host, the guest's input proxy and AI.
  releasedPiece(a) {
    this.setPiece = null;
    const pad = a.team ? this.red : this;
    if (a.kind === 'penalty') {
      this.penaltyFlight = a;
      a.age = 0;
      return;
    }
    if (a.locked) pad.changeTo(a.locked);
    if (a.kind === 'throw') a.taker.kick = 0;
  }
  pieceStep(dt) {
    const a = this.setPiece, pad = a.team ? this.red : this;
    if (a.kind === 'penalty') this.guardPenalty(a, dt);
    if (pad) {
      pad.updateSkills(dt);
      a.taker.yaw = pad.view.aim().yaw;
    }
    a.time -= dt;
    if (a.time <= 1e-8 || (a.auto != null && (a.auto -= dt) <= 1e-8)) {
      pad?.clearInput();
      this.autoPiece(a);
    }
  }
  // Two equal periods, by default one third of regulation in total. Extra time is
  // played in full even after a goal. Keep shootout goals separate.
  // ── Extra periods and shootout ──
  // The rules group controls length and initial kicks. Track the two teams independently,
  // including missed kicks.
  endPeriod() {
    if (this.phase === 'et1' || (this.phase === 'regular' && this.score[0] === this.score[1])) {
      const first = this.phase === 'regular';
      this.phase = first ? 'et1' : 'et2';
      this.clock = this.duration / TUNE.rules.extraTimeDivisor;
      this.setup(first ? 1 : 0);
      this.view.resetLook(this);
      this.restart = { kind: 'extraTime', time: TUNE.restarts.extraPause, team: this.side };
      this.audio('whistle');
    } else if (this.score[0] === this.score[1]) {
      this.phase = 'shootout';
      this.pens = { goals: [0, 0], taken: [0, 0], used: [0, 0], last: [-1, -1], team: 0, result: '', delay: 0 };
      this.nextPenalty();
    } else this.finishMatch();
  }
  finishMatch() {
    const score = this.pens?.goals || this.score;
    this.winner = Number(score[1] > score[0]);
    this.done = true;
    this.audio('end');
    if (typeof StadiumAudio !== 'undefined') StadiumAudio.event('end',this);
  }
  nextPenalty() {
    const ps = this.pens;
    ps.result = '';
    const full = (1 << this.field[ps.team].length) - 1;
    if (ps.used[ps.team] === full) ps.used[ps.team] = 0;
    this.preparePiece({ kind: 'penalty', team: ps.team, x: 0,
      z: face(ps.team) * (L - goalBoxes().boxD * TUNE.rules.penaltySpot) });
  }
  clinched() {
    const { goals: [a, b], taken: [x, y] } = this.pens;
    if (x >= TUNE.rules.shootoutKicks && y >= TUNE.rules.shootoutKicks) return x === y && a !== b;
    return a > b + TUNE.rules.shootoutKicks - y || b > a + TUNE.rules.shootoutKicks - x;
  }
  // ── Penalty defense ──
  // Penalty reads, lateral movement and reach come from restarts. Open-play saves use saves
  // instead.
  guardPenalty(a, dt) {
    const k = a.keeper, dir = face(k.team), b = this.ball;
    const pad = this.manualKeeper && (k.team ? this.red : this);
    k.dive = Math.max(0, k.dive - dt);
    let lateral = 0;
    if (pad) lateral = Number(pad.keys.has('right')) - Number(pad.keys.has('left'));
    else if (a.age > this.ai.save * TUNE.restarts.penaltyReaction / k.stats.saves && b.vz * dir < -1) {
      const t = (k.z - b.z) / b.vz;
      const diff = b.x + b.vx * t - k.x;
      // On a narrow goal, perfect tracking covers almost every penalty.
      // Commit once to a side. Central strikes still meet a standing keeper.
      if (!this.manualKeeper && a.readSide == null && Math.abs(diff) > 0.65) {
        const chance = clamp(TUNE.restarts.penaltyRead * k.stats.saves +
          (LEVELS[1].save - this.ai.save), 0.25, 0.88);
        a.readSide = Math.sign(diff * dir) * (Math.random() < chance ? 1 : -1);
      }
      lateral = a.readSide ?? clamp(diff * dir * 2, -1, 1);
      if (!a.diving && t < 0.31 && Math.abs(diff) > 0.65) this.divePenalty(a, lateral);
    }
    k.vx = dir * (k.dive ? k.diveDir * TUNE.restarts.penaltyDive * k.stats.saves : lateral * TUNE.restarts.penaltyShuffle);
    k.x = clamp(k.x + k.vx * dt, -POST + 0.18, POST - 0.18);
    k.run = Math.abs(k.vx) > 0.5 && !k.dive ? 0.55 : 0;
    k.step = (k.step + 9 * dt * k.run) % TAU;
  }
  divePenalty(a, lateral) {
    if (a.diving) return;
    a.diving = true;
    a.keeper.diveDir = Math.sign(lateral) || 1;
    a.keeper.dive = TUNE.saves.diveTime;
    this.audio('dash');
  }
  penaltyStep(dt) {
    const a = this.penaltyFlight, p = a.taker, k = a.keeper, b = this.ball;
    const dir = face(a.team);
    a.age += dt;
    p.kick = Math.max(0, p.kick - dt);
    b.lock = Math.max(0, b.lock - dt);
    this.guardPenalty(a, dt);
    const px = b.x, py = b.y, pz = b.z;
    integrate(b, dt);
    if (this.shot) this.shot.age = a.age;
    this.trail.push({ x: b.x, y: b.y, z: b.z, life: 0.18, color: a.team ? RED : BLUE, strong: true });
    const reach = (k.dive ? trait(k, 'diver') ? TUNE.restarts.penaltyDiverReach : TUNE.restarts.penaltyDiveReach : TUNE.restarts.penaltyReach) * k.stats.saves;
    const save = dist(k, b) <= reach && b.y <= (k.dive ? TUNE.restarts.penaltyDiveHeight : TUNE.restarts.penaltyHeight);
    const post = !save && this.frameHit(px, py, pz);
    const crossed = dir * b.z > L + BALL;
    const goal = crossed && Math.abs(b.x) < POST - BALL && b.y < BAR - BALL && !post && !save;
    if (!save && !post && !crossed && Math.abs(b.x) <= W + BALL &&
        b.vz * dir > 0.35 && a.age < 2.5) return;
    this.penaltyFlight = null;
    if (!this.pens) {
      // Live penalties can rebound back into play.
      const pad = a.team ? this.red : this, defense = a.team ? this : this.red;
      if (a.locked) pad.changeTo(a.locked);
      if (defense && (defense.playerLock || !save)) defense.changeTo(a.defending);
      if (save) { this.take(k); this.ruleNotice('Saved'); this.audio('tackle'); }
      else this.checkBoundary();
      return;
    }
    const ps = this.pens;
    this.shot = this.firstTouch = null;
    endShotFlight(b);
    b.vx = b.vy = b.vz = k.vx = 0;
    // Count a taker once on resolution, including saves, misses and posts.
    ps.used[a.team] |= 1 << p.slot;
    ps.last[a.team] = p.slot;
    ps.taken[a.team]++;
    if (goal) ps.goals[a.team]++;
    ps.result = goal ? 'Goal' : save ? 'Saved' : post ? 'Woodwork' : 'Miss';
    ps.delay = TUNE.rules.penaltyPause;
    this.audio(goal ? 'goal' : save ? 'save' : 'tackle');
    if (typeof StadiumAudio !== 'undefined') StadiumAudio.event('penaltyResult',this,{result:ps.result});
    this.burstFX(b, goal ? LIME : 'white', goal ? 30 : 10);
  }
  restartPlay() {
    const r = this.restart;
    this.restart = null;
    if (r.kind === 'extraTime') return this.audio('start');
    if (r.practice) {
      this.setup(0);
      this.view.snap(this);
      return;
    }
    if (r.kind !== 'goalKick') return this.preparePiece(r);
    const q = this.keep[r.team] || this.closest(r.team, r);
    q.x = r.x;
    q.z = r.z;
    q.yaw = Math.atan2(-r.x, face(r.team) * L - r.z);
    q.vx = q.vz = q.stun = q.cool = q.stagger = 0;
    q.move = null;
    for (const p of this.players) {
      if (p === q || p.keeper) continue;
      // A dead-ball restart gives the back line time to show for a short
      // pass, even if both teams had been at the other end of a long pitch.
      const pad = p.team ? this.red : this;
      const stay = pad?.playerLock && pad.me === p;
      if (q.keeper && p.team === q.team && !stay && (this.size < 11 || p.role === 'defender')) {
        const spot = this.keeperSupport(p, q);
        Object.assign(p, spot, { vx: 0, vz: 0, move: null, stun: 0, supportGoal: null });
      }
      if (dist(p, r) < 3.3) {
        p.x = clamp(p.x - Math.sign(r.x) * 3, -W + 1, W - 1);
        p.z = clamp(p.z - Math.sign(r.z) * 3, -L + 1, L - 1);
      }
    }
    Object.assign(this.ball, { x: r.x, z: r.z, y: BALL, vx: 0, vz: 0, vy: 0 });
    this.take(q);
    this.goalKickTaker = q;
    q.inv = 1.15;
    this.noticeTime = 0;
    if (!q.keeper && q === this.me) this.view.snap(this);
  }
  // One simulation step, at most 10 ms. Restart timers and brief hit stops pause play.
  // ── Main simulation tick ──
  // Keep pause and dead-ball returns ahead of live physics. Changing frame rate should leave
  // these second-based timers intact.
  tick(dt) {
    if (this.done) return;
    this.time += dt;
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    for (const k of ['noticeTime', 'flow', 'kickTime', 'modeFlash']) this[k] = Math.max(0, this[k] - dt);
    if (this.red)
      for (const k of ['kickTime', 'noticeTime', 'modeFlash']) this.red[k] = Math.max(0, this.red[k] - dt);
    for (const s of this.particles) {
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y += s.vy * dt;
      s.vy -= 10 * dt;
      s.life -= dt;
    }
    if (this.particles.length) {
      let n = 0;
      for (const s of this.particles) if (s.life > 0) this.particles[n++] = s;
      this.particles.length = n;
    }
    if (this.trail.length) {
      let n = 0;
      for (const pt of this.trail) if ((pt.life -= dt) > 0) this.trail[n++] = pt;
      this.trail.length = n;
    }
    if (this.wait) return;
    if (this.setPiece) return this.pieceStep(dt);
    if (this.penaltyFlight) return this.penaltyStep(dt);
    if (this.pens) {
      if ((this.pens.delay -= dt) <= 0) {
        if (this.clinched()) return this.finishMatch();
        this.pens.team = 1 - this.pens.team;
        this.nextPenalty();
      }
      return;
    }
    if (this.restart) {
      if ((this.restart.time -= dt) <= 1e-8) this.restartPlay();
      return;
    }
    if (this.scoreTime > 0) {
      this.scoreTime -= dt;
      this.ball.y = Math.max(BALL, this.ball.y - 3 * dt);
      this.ball.z = face(this.scored) * Math.min(L + 1.25, Math.abs(this.ball.z) + 8 * dt);
      if (this.scoreTime <= 0) {
        this.setup(this.practice ? 0 : 1 - this.scored);
        this.view.snap(this);
      }
      return;
    }
    if (!this.practice) {
      this.clock = Math.max(0, this.clock - dt);
      if (!this.clock && (!this.shot || this.shot.age > (this.shot.cross ? TUNE.rules.crossGrace : TUNE.rules.shotGrace))) {
        return this.endPeriod();
      }
    }
    this.updateSkills(dt);
    this.red?.updateSkills(dt);
    this.updatePlayers(dt);
    if (this.restart || this.setPiece || this.penaltyFlight) return;
    const flight = this.shot;
    this.updateBall(dt);
    if (flight?.handoff) this.finishDistribution(flight);
  }

  // Keep the pass in front of the camera until it approaches the receiver.
  // A deflection or interception ends the wait, even if the shot was cleared.
  finishDistribution(flight) {
    const pad = flight.team ? this.red : this;
    const sameFlight = this.shot === flight;
    if (sameFlight && flight.age < 0.16) return;
    if (sameFlight && flight.receiver && flight.age < 2.6 && dist(this.ball, flight.receiver) > 3) return;
    flight.handoff = false;
    if (pad?.me !== flight.player || pad.playerLock || this.owner?.team === flight.team ||
        this.scoreTime || this.restart) return;
    const landing = sameFlight && flight.target ? flight.target : this.ball;
    pad.changeTo(sameFlight && flight.receiver ? flight.receiver : this.closest(flight.team, landing));
  }

  updateSkills(dt) {
    if (this.passHeld >= 0) {
      if (!this.control || this.me.stun) this.clearInput();
      else this.passHeld += dt;
    }
    if (this.charge >= 0) {
      this.charge += dt;
      if (this.charge >= this.shooting.early && !this.charged) {
        this.audio('ready');
        this.charged = true;
      }
    }
    const tap = this.tapMove;
    if (tap?.held && this.control && this.me === tap.player && this.me.move && this.time - tap.time >= TUNE.skills.holdTime) {
      this.tapMove = null;
      this.skill(this.me, chosen(this.me, 'hold'), this.moveVector(), true);
    }
  }
  // Move toward a target velocity. Exponential smoothing makes turns less frame-rate dependent.
  // ── Running and steering ──
  // Use movement for acceleration response, braking and turns. BASE_RUN and BASE_SPRINT set the
  // starting speeds before player modifiers.
  steer(p, x, z, speed, dt) {
    const m = p.move;
    if (m) {
      const t = m.t / m.dur;
      if (m.type === 'cut') {
        const side = m.sign * (t < 0.31 ? -3.7 : 5.4);
        x = m.x * 4.8 + side * m.z;
        z = m.z * 4.8 - side * m.x;
        speed = 1;
      }
      // Move in a local frame fixed at the first tap, even when the mouse turns.
      if (['roll', 'drag', 'scissor', 'spin', 'elastic', 'dash', 'sole', 'vcut', 'croqueta', 'reverse', 'heel', 'chop'].includes(m.type)) {
        const [along, across] = {
          sole: [0.16, 0.7 * Math.sin(TAU * t)],
          vcut: [t < 0.43 ? -3 : 4.6, 4.4 * Math.sin(Math.PI * t)],
          croqueta: [3.6, 6.9 * Math.sin(Math.PI * t) ** 2],
          reverse: [m.sprint ? 7.9 : 4.8, t < 0.41 ? -4.5 : 5.7],
          heel: [t < 0.27 ? 3.8 : 10.9, 0.7 * Math.sin(TAU * t)],
          chop: [t < 0.39 ? 7.4 : 1.5, t < 0.39 ? 0 : 7.6],
          roll: [0.8, 3.3 * Math.sin(Math.PI * t)],
          drag: [-3.8 * Math.sin(Math.PI * t), 1.6 * t],
          scissor: [0.52, 1.8 * Math.sin(TAU * 2 * t)],
          spin: [3.95, 4.5 * Math.cos(Math.PI * t)],
          elastic: [m.sprint ? 8.1 : 5.0, t < 0.38 ? 4.8 : -5.3],
          dash: [9.87, 4.1 * Math.sin(TAU * t)],
        }[m.type];
        x = along * m.x + across * m.z * m.sign;
        z = along * m.z - across * m.x * m.sign;
        speed = 1;
      }
      if (m.type === 'step') {
        speed *= 0.28;
      }
      if (['rainbow', 'scoop', 'hop'].includes(m.type) && t < 0.36) {
        x = m.x;
        z = m.z;
        speed = m.sprint ? 7.8 : 5.25;
      }
      if (p.evade > 0) {
        x = m.x * 3.65 + m.z * m.sign * 5.55;
        z = m.z * 3.65 - m.x * m.sign * 5.55;
        speed = 1;
      }
      if (m.type === 'push' || m.type === 'slide' || m.type === 'poke') {
        x = m.x;
        z = m.z;
        speed = m.type === 'push' ? TUNE.skills.pushSpeed : m.type === 'slide' ? TUNE.tackles.slideSpeed * (1 - t) ** TUNE.tackles.slideBraking : TUNE.tackles.pokeSpeed * (1 - t) ** 2;
      }
    }
    // Poacher applies only to a run toward a through ball, for either seat.
    const run = this.shot?.lead;
    if (!m && run && !this.owner && !p.tired && trait(p,'poacher') &&
        (this.shot.receiver===p || this.shot.partner===p) &&
        x*(run.x-p.x)+z*(run.z-p.z)>0) speed*=TUNE.traits.poacher;
    // Choose exactly one pace curve for both human and AI movement.
    speed *= this.owner === p ? p.stats.carryPace : p.stats.pace;
    if (p.stun > 0) {
      speed = 0;
      x = z = 0;
    }
    const burst = trait(p, 'sprinter') && p.fast && length2(p.vx, p.vz) < TUNE.traits.sprinterUntil ? TUNE.traits.sprinter : 1;
    const a =
      1 - Math.exp(-dt * burst * p.stats.accel * (m ? TUNE.movement.skillResponse : p === this.me || p === this.red?.me ? TUNE.movement.playerResponse : TUNE.movement.aiResponse));
    // Rapid direction changes have a short braking phase, especially when
    // carrying. Ordinary straight-line running keeps the original top speed.
    const velocity = length2(p.vx, p.vz);
    const reversing = !m && !p.keeper && velocity > TUNE.movement.brakeSpeed && x * p.vx + z * p.vz < -0.25 * velocity;
    const grip = reversing ? clamp(TUNE.movement.grip + (p.stats.accel - 1) * 0.25 +
        (p === this.owner ? (p.stats.closeControl - 1) * 0.23 - TUNE.movement.carryPenalty : 0), 0.45, 0.96) : 1;
    p.vx = lerp(p.vx, x * speed, a * grip);
    p.vz = lerp(p.vz, z * speed, a * grip);
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const pace = length2(p.vx, p.vz);
    p.run = lerp(p.run, clamp(pace / TUNE.movement.fullRun), dt * TUNE.movement.runBlend);
    // A stride is periodic. Keep even a 90-minute sprint inside the network bounds.
    p.step = (p.step + dt * strideRate(pace, this.owner === p)) % TAU;
    if (p.kick < 0.09 && !p.stun) {
      let yaw = pace > 0.42 ? Math.atan2(p.vx, p.vz) : p.yaw;
      if (p.keeper) {
        const controlled = p === this.me || p === this.red?.me;
        const straight = p.team ? Math.PI : 0;
        const bearing = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
        yaw = this.owner === p ? (controlled ? p.yaw : straight)
          : straight + (p.dive ? 0 : clamp(wrap(bearing - straight), -0.66, 0.66));
      } else if (m) yaw = Math.atan2(m.x, m.z);
      else if (pace <= 0.42 && this.owner !== p) yaw = Math.atan2(this.ball.x - p.x, this.ball.z - p.z);
      p.yaw += wrap(yaw - p.yaw) * (1 - Math.exp(-dt * TUNE.movement.turnRate));
    }
  }
  seek(p, x, z, max, dt) {
    const dx = x - p.x,
      dz = z - p.z,
      distance = length2(dx, dz);
    const scale = distance > 0.00001 ? 1 / distance : 0;
    this.steer(p, dx * scale, dz * scale, Math.min(max, 5 * distance), dt);
  }
  // Sample one shared path for loose-ball decisions. Isolate the ball's
  // integrator state, and invalidate after a deflection or a change of flight.
  readFlight() {
    const b = this.ball, previous = this.ballRead;
    if (previous && previous.validUntil > this.time && previous.shot === this.shot &&
        previous.last === this.last && previous.vx * b.vx + previous.vz * b.vz > 0) return previous;
    const ghost = { ...b }, samples = [];
    let goalThreat = -1;
    for (let i = 1; i <= 38; i++) {
      const x = ghost.x, y = ghost.y, z = ghost.z;
      integrate(ghost, 0.04);
      // Interpolate the goal-plane crossing on the same curved flight that
      // runners and keepers read. A wide or high shot needs no headed block.
      if (Math.abs(ghost.z) >= L && Math.abs(z) < L) {
        const end = Math.sign(ghost.z);
        const t = (end * L - z) / (ghost.z - z);
        if (Math.abs(lerp(x, ghost.x, t)) < POST - BALL && lerp(y, ghost.y, t) < BAR - BALL)
          goalThreat = end > 0 ? 1 : 0;
      }
      if (i % 2 === 0) samples.push({ x:ghost.x, z:ghost.z, y:ghost.y, t:i * 0.04 });
      if (Math.abs(ghost.z) >= L || Math.abs(ghost.x) >= W) break;
    }
    return this.ballRead = { samples, goalThreat, last:this.last, shot:this.shot, at:this.time,
      validUntil:this.time + 0.076, vx:b.vx, vz:b.vz };
  }
  // The first reachable point differs for each defender. Read the bend and
  // the height so a runner does not chase the shadow of a high ball.
  intercept(p, fallback, pace) {
    if (!this.shot || this.shot.kind === 'rainbow' || this.shot.cross) return fallback;
    const route = this.readFlight(), attacking = this.side === p.team;
    const sense = attacking ? this.runSense(p) : this.defenseSense(p);
    const delay = (1 - sense) * (attacking ? 0.11 : 0.21);
    const radius = attacking ? 0.86 * p.stats.receive : 0.77 * p.stats.read;
    let best;
    for (const q of route.samples) {
      const t = q.t - (this.time - route.at);
      if (t <= delay || t > 0.78 + 0.74 * sense || q.y > (attacking ? 1.44 * p.stats.receive : 1.7)) continue;
      best = q;
      if (dist(p, q) < radius + (t - delay) * pace * p.stats.pace) break;
    }
    if (!best) return fallback;
    const blend = 0.45 + 0.54 * sense;
    return { x: clamp(lerp(fallback.x, best.x, blend), 0.4 - W, W - 0.4),
      z: clamp(lerp(fallback.z, best.z, blend), 0.45 - L, L - 0.45) };
  }
  // Choose one chaser per side. Players off the ball hold formation,
  // settle a pass or press, according to bot() and the current difficulty.
  // ── Player update ──
  // Select chasers and passing lanes, apply human or CPU stamina, then separate overlapping
  // players before resolving tackles.
  updatePlayers(dt) {
    const me = this.me,
      b = this.ball,
      o = this.owner;
    if (o) this.ballRead = null;
    const target = { x: b.x, z: b.z };
    if (!o) {
      const lead = clamp(0.23 + b.y * 0.103, 0.23, 0.86);
      target.x = clamp(b.x + b.vx * lead, -W + 0.5, W - 0.5);
      target.z = clamp(b.z + b.vz * lead, -L + 0.6, L - 0.6);
    }
    const chaser = [this.closest(0, target), this.closest(1, target)];
    if (!o && this.last === me && b.lock > 0 && this.field[0].length > 1)
      chaser[0] = this.closest(0, target, me);

    // A ball chaser will abandon a mark for a loose ball or a nearby carrier.
    for (const team of [0, 1]) {
      if (o?.team === team || !chaser[team]) continue;
      let best = dist(chaser[team], target);
      for (const p of this.field[team]) {
        if (p === me || p === this.red?.me || p.stun || (this.last === p && b.lock > 0)) continue;
        const score = dist(p, target) / (p.stats.read * (trait(p, 'chaser') ? TUNE.traits.chaser : 1));
        if (score < best) {
          best = score;
          chaser[team] = p;
        }
      }
    }
    if (!o && this.red && this.last === this.red.me && b.lock > 0 && this.field[1].length > 1)
      chaser[1] = this.closest(1, target, this.red.me);
    const led = !o && this.shot?.lead;
    if (led && (dist(b,led.from) >= dist(led,led.from) || this.shot.age > 3.5)) {
      this.shot.lead=null;
      this.shot.partner=null;
      this.shot.target=null;
    }
    if (!o && this.shot?.receiver && this.shot.age < 3.6) chaser[this.shot.team] = this.shot.receiver;
    // A taker must wait for another touch. Flagged AI players peel away
    // rather than chasing a rebound and spoiling a teammate's legal run.
    if (!o && (this.flagged || this.firstTouch)) {
      for (const team of [0, 1]) {
        const barred = p => this.flagged?.has(p) || (this.size > 1 && this.firstTouch?.taker === p);
        if (!barred(chaser[team])) continue;
        chaser[team] = this.field[team].reduce((best, p) =>
          !barred(p) && (!best || dist(p, target) < dist(best, target)) ? p : best, null);
      }
    }
    this.cover ??= [null, null];
    if (o && (this.size === 11 || (this.size === 5 && this.plans[1 - o.team] === 'attacking'))) {
      const defense = 1 - o.team;
      this.cover[defense] = this.closest(defense, b, chaser[defense]);
    }
    // A short kick can lead a teammate. Give each human the same early
    // switch and carry an in-progress first-time strike onto the receiver.
    const side = this.shot?.team,
      pad = side ? this.red : this,
      receiver = chaser[side];
    if (
      !o &&
      pad &&
      !pad.playerLock &&
      this.shot?.kind === 'kick' && !this.shot.player?.keeper &&
      receiver &&
      receiver !== pad.me &&
      this.shot.age > 0.14 &&
      dist(pad.me, b) > 4 &&
      dist(receiver, b) < 1.8 &&
      b.y < 1.55
    ) {
      const hold = pad.charge;
      pad.changeTo(receiver);
      if (pad.keys.has('shoot')) pad.charge = hold;
    }
    for (const p of this.players) {
      for (const k of [
        'kick',
        'dash',
        'inv',
        'cool',
        'slideRest',
        'stun',
        'wait',
        'dive',
        'stagger',
        'evade',
      ])
        p[k] = Math.max(0, p[k] - dt);
      advanceJump(p, dt);
      if (p.move) advanceMove(p.move, dt);
      if (p.move && p.move.t >= p.move.dur) {
        if (p.move.type === 'step') p.touchSide = -p.move.startSide;
        if (p.move.type === 'slide') p.stun = trait(p, 'slide') ? TUNE.tackles.specialistStun : TUNE.tackles.slideStun;
        if (p.move.type === 'poke' && !p.move.hit && p === me) this.notice('Missed tackle', '#ffd398', 0.46);
        p.move = null;
      }
      if (p === o) p.hold += dt;
      if (!o && p !== this.me && p !== this.red?.me) this.aiJump(p);
      if (p.keeper) {
        this.keeper(p, dt);
        continue;
      }
      const pad = p === this.me ? this : p === this.red?.me ? this.red : null;
      const runner = !o && this.shot?.lead && (this.shot.receiver===p || this.shot.partner===p) &&
        !this.flagged?.has(p) && this.firstTouch?.taker!==p;
      if (pad) {
        const v = pad.moveVector(),
          moving = !!(v.x || v.z);
        if (p.energy < TUNE.stamina.exhausted) p.tired = true;
        if (p.energy > TUNE.stamina.recovered) p.tired = false;
        p.fast = pad.keys.has('sprint') && moving && !p.tired;

        // ── Sprint cost ──
        // Energy runs from 0 to 1. The ball owner uses the possession rate or the marathon
        // override. Endurance divides the cost, while regen multiplies recovery.
        // Sprint stamina drain rates
        const normalDrain = TUNE.stamina.normalDrain;      // Sprinting without the ball
        const ballDrain = TUNE.stamina.ballDrain;         // Sprinting with the ball
        const marathonDrain = TUNE.stamina.marathonDrain;    // With ball + Marathon trait
        const recovery = TUNE.stamina.recovery;          // Stamina regeneration

        const drain = o === p
          ? (trait(p, 'marathon') ? marathonDrain : ballDrain)
          : normalDrain;

        p.energy = clamp(
          p.energy + (
            p.fast
              ? -drain / p.stats.endurance
              : recovery * p.stats.regen
          ) * dt
        );

        const speed = (p.fast ? BASE_SPRINT : BASE_RUN) * (pad.charge >= 0 ? TUNE.movement.chargingSpeed : 1);
        if (!moving && runner) this.runToPass(p,dt);
        else if (
          !moving &&
          !o &&
          p === chaser[p.team] &&
          this.last !== p &&
          this.side === p.team &&
          ((dist(p, b) < 6 && this.shot?.kind === 'kick') ||
            (this.shot?.player?.keeper && this.shot.receiver === p))
        )
          this.seek(p, target.x, target.z, 5.2, dt);
        else this.steer(p, v.x, v.z, speed, dt);
      } else {
        const chasing = !!runner || p === chaser[p.team];
        const pressing = chasing && o?.team !== p.team && !p.tired;
        p.energy = clamp(p.energy + (pressing ? -TUNE.stamina.pressDrain / p.stats.endurance : TUNE.stamina.aiRecovery * p.stats.regen) * dt);
        if (p.energy < TUNE.stamina.exhausted) p.tired = true;
        if (p.energy > TUNE.stamina.recovered) p.tired = false;
        if (p.jumpY || p.jumpV) {
          // Keep the run through contact. An AI player cannot start a
          // ground tackle, dribble or pass until landing.
          p.x += p.vx * dt; p.z += p.vz * dt;
        } else if (runner) this.runToPass(p,dt);
        else this.bot(p, chasing, target, dt);
      }
    }
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (a.keeper) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        let c = this.players[j];
        if (c.keeper) continue;
        // Broad phase avoids a square root for every distant pair in 11v11.
        const gapX = c.x - a.x,
          gapZ = c.z - a.z;
        if (Math.abs(gapX) >= 0.68 || Math.abs(gapZ) >= 0.68) continue;
        const d = length2(gapX, gapZ);
        if (d < 0.68) {
          const dx = d ? (c.x - a.x) / d : 1,
            dz = d ? (c.z - a.z) / d : 0;
          const push = (0.68 - d) * 0.5;
          a.x -= dx * push;
          a.z -= dz * push;
          c.x += dx * push;
          c.z += dz * push;
        }
      }
      a.x = clamp(a.x, -W + 0.35, W - 0.35);
      a.z = clamp(a.z, -L + 0.43, L - 0.43);
    }
    this.tackles();
  }
  runToPass(p,dt) {
    const f=this.shot, level=p.team || this.multiplayer ? this.ai : LEVELS[1];
    const pace=p.tired ? 5.1 : Math.min(BASE_SPRINT, level.mark + 1.52 + this.runSense(p)*1.27);
    p.fast=!p.tired && dist(p,f.lead)>2;
    this.seek(p,f.lead.x,f.lead.z,pace,dt);
  }
  // ── Tackle resolution ──
  // A valid animation frame, angle and reach are required. CPU contact quality is rolled
  // separately from the earlier choice to attempt the tackle.
  tackles() {
    const b = this.ball;
    for (const p of this.players) {
      const m = p.move,
        slide = m?.type === 'slide',
        o = this.owner;
      if (
        !m ||
        (!slide && m.type !== 'poke') ||
        m.hit || m.missed ||
        o?.team === p.team ||
        o?.keeper ||
        o?.inv > 0.25 ||
        b.y > 0.68
      )
        continue;
      if (this.shot?.kind === 'rainbow' && b.vy > 0) continue;
      const f = m.t / m.dur;
      if (f < (slide ? TUNE.tackles.slideStart : TUNE.tackles.pokeStart) || f > (slide ? TUNE.tackles.slideEnd : TUNE.tackles.pokeEnd)) continue;
      const dx = b.x - p.x,
        dz = b.z - p.z,
        forward = dx * m.x + dz * m.z,
        cross = dx * m.z - dz * m.x;
      const dr = o?.move;
      // The toe has to threaten the carrier. A timed touch takes the ball
      // across the planted foot, leaving the challenger committed to one side.
      if (
        !slide &&
        dr &&
        !dr.beaten &&
        forward > -0.34 &&
        forward < 1.65 &&
        Math.abs(cross) < 0.98 &&
        dist(p, o) < 2.05
      ) {
        const t = dr.t,
          bonus = (o.stats.closeControl - 1) * 0.19 + (trait(o, 'dancer') ? TUNE.traits.dancer : 0);
        const dodge =
          (['roll', 'drag', 'scissor', 'elastic', 'spin', 'dash', 'sole', 'vcut', 'croqueta', 'reverse', 'heel', 'chop', 'scoop', 'hop', 'rainbow'].includes(
            dr.type
          ) &&
            t > 0.04 &&
            t < dr.dur * 0.72 + bonus) ||
          (dr.type === 'step' && t > 0.045 && t < 0.45 + bonus) ||
          (dr.type === 'cut' && t > 0.045 && t < 0.37 + bonus) ||
          (dr.type === 'push' && t > 0.065 && t < 0.245 && Math.abs(cross) > 0.36);
        if (dodge) {
          dr.beaten = true;
          this.careerEvent?.('dribbles',o);
          dr.sign = Math.sign((o.x - p.x) * dr.z - (o.z - p.z) * dr.x) || dr.sign;
          o.evade = 0.19;
          o.inv = Math.max(o.inv, TUNE.tackles.evadeProtection);
          p.stun = p.stagger = trait(o, 'dribbler') ? TUNE.traits.dribblerStun : TUNE.tackles.beatenStun;
          p.move = null;
          p.press = 0;
          p.cool = Math.max(p.cool, TUNE.tackles.beatenRecovery);
          p.vx = m.x * 3.5;
          p.vz = m.z * 3.5;
          this.burstFX(b, o.team ? RED : BLUE, 10);
          this.audio('dash');
          if (o === this.me || p === this.me)
            this.notice(
              p === this.me ? 'Wrong-footed' : 'Defender beaten',
              p === this.me ? '#ff9c86' : LIME,
              0.83
            );
          break;
        }
      }
      if (this.trips(p, o, m, forward, slide)) return;
      if (m.hit) continue;
      const specialist = slide && trait(p, 'slide');
      const range = !slide ? TUNE.tackles.pokeRange :
        specialist ? TUNE.tackles.slideSpecialistRange : TUNE.tackles.slideRange;
      const width = !slide ? TUNE.tackles.pokeWidth :
        specialist ? TUNE.tackles.slideSpecialistWidth : TUNE.tackles.slideWidth;
      if (forward < -0.25 || forward > range * p.stats.reach || Math.abs(cross) > width * p.stats.reach)
        continue;
      if (!slide && o && dist(p, o) + 0.21 < dist(p, b)) continue; // shielded behind the carrier
      // Only a CPU-initiated move against a carrier gets this check. A
      // player switch during the animation must not change its outcome.
      // Fouls and dribble counters were resolved above. On a bad touch,
      // finish the committed animation without another try on the next tick.
      if (o && m.cpuRoll != null) {
        const lateral = Math.abs(cross) / Math.max(0.01,width * p.stats.reach);
        // ── CPU success after contact ──
        // The final probability is bounded below and above. A role weight of 1 adds all of
        // winRole. Higher close control protects the runner while a long touch adds exposure.
        const chance = TUNE.aiTackles.winBase + p.stats.challengeSkill * TUNE.aiTackles.winSkill +
          this.challengeRole(p) * TUNE.aiTackles.winRole - (slide ? TUNE.aiTackles.slideRisk : 0) -
          (o.stats.closeControl - 1) * TUNE.aiTackles.control - lateral * TUNE.aiTackles.stretch +
          clamp((dist(o,b) - TUNE.touch.lead) / 0.6) * TUNE.aiTackles.exposed;
        if (m.cpuRoll >= clamp(chance,0.04,0.97)) {
          m.missed = true;
          continue;
        }
      }
      if (!o && this.illegalTouch(p)) return;
      this.firstTouch = null;
      m.hit = true;
      if (o) this.careerEvent?.('tackles',p,o);
      this.audio('tackle');
      this.burstFX(b, p.team ? RED : BLUE, 11);
      if (!slide && dist(p, b) < TUNE.tackles.winDistance) {
        this.take(p);
        if (o) {
          o.stagger = 0.36;
          o.stun = 0.42;
          o.cool = Math.max(o.cool, 1.04);
          o.press = 0;
          o.evade = 0;
        }
        // Recover off the planted foot and carry the ball out of contact.
        m.dur = Math.min(m.dur, m.t + 0.09);
        p.inv = 0.72;
        if (p === this.me || o === this.me)
          this.notice(
            p === this.me ? 'Clean tackle' : 'Dispossessed',
            p === this.me ? LIME : '#ff9d97',
            0.77
          );
        break;
      }
      if (o) {
        o.move = null;
        o.stun = slide ? TUNE.tackles.slideHitStun : TUNE.tackles.pokeHitStun;
        if (o === this.me) this.clearInput();
      }
      this.recordPlay(p);
      this.owner = null;
      this.last = p;
      this.side = p.team;
      this.shot = null;
      endShotFlight(b);
      const force = slide ? TUNE.tackles.slideForce : TUNE.tackles.pokeForce;
      b.vx = force * m.x;
      b.vz = force * m.z;
      b.vy = slide ? TUNE.tackles.slidePop : TUNE.tackles.pokePop;
      b.lock = 0.13;
      b.curl = 0;
      if (p === this.me || o === this.me)
        this.notice(slide ? 'Slide won' : 'Poked free', p === this.me ? BLUE : '#ff9d97', 0.65);
      break;
    }
  }
  // Readiness values are derived from the adjusted lineup, including
  // position penalties and the existing Space, Scan, Wall and Perfect traits.
  // ── CPU runs and marking ──
  // The three sense functions combine ratings and traits. The aiPlay weights influence run
  // timing, passes and defensive reads.
  runSense(q) {
    return clamp(TUNE.aiPlay.runSense + (q.stats.runs - 1) * TUNE.aiPlay.runSkill + (q.stats.position - 1) * TUNE.aiPlay.positionSkill, 0.04, 1);
  }
  passSense(p) {
    return clamp(TUNE.aiPlay.passSense + (p.stats.vision - 1) * TUNE.aiPlay.visionSkill + (1 - p.stats.accuracy) * TUNE.aiPlay.accuracySkill +
      (trait(p, 'quickpass') ? TUNE.aiPlay.quickPass : 0), 0.06, 1);
  }
  defenseSense(p) {
    return clamp(TUNE.aiPlay.defenseSense + (p.stats.read - 1) * TUNE.aiPlay.markingSkill + (p.stats.position - 1) * TUNE.aiPlay.positioningSkill +
      (trait(p, 'anchor') ? TUNE.aiPlay.anchor : 0), 0.03, 1);
  }
  // Stage at the back line until the passer opens up. A late or premature
  // run can still be caught. Never tether a legal runner after the release.
  timeRun(q, passer, wanted) {
    if (this.size === 1 || this.practice || !passer || passer.keeper) return wanted;
    const dir = face(q.team), line = this.offsideLine(q.team);
    const edge = line + this.bodyDepth(q);
    if (wanted * dir < edge - 4 && q.z * dir < edge - 3) return wanted;
    const sense = this.runSense(q), vision = this.passSense(passer);
    const pad = passer.team ? this.red : this;
    const manual = pad?.me === passer;
    const ready = manual ? pad.passHeld >= 0 : passer.hold >= TUNE.aiPlay.runWait - TUNE.aiPlay.visionAdvance * vision;
    const near = dist(passer, q) < passRange(passer.stats) - 1;
    const attacking = wanted * dir > edge - 3 && near;
    const margin = TUNE.aiPlay.buffer + TUNE.aiPlay.extraBuffer * (1 - sense) + Math.max(0, dir * q.vz) * (0.15 - 0.08 * sense);
    const start = manual ? pad.passHeld : passer.hold - (TUNE.aiPlay.runWait - TUNE.aiPlay.visionAdvance * vision);
    const goes = attacking && ready && start < 0.18 + 0.23 * (1 - sense) && !this.beyond(q, line);
    // Weak readers can leave too soon. Elite runners accelerate just
    // before contact, stopping short again if the pass is held back.
    const early = !ready && attacking && sense < TUNE.aiPlay.earlyRun && passer.hold > 0.14;
    if (goes || early) return dir * (edge + (early ? 1.5 : 0.72 + 0.9 * sense));
    return dir * Math.min(wanted * dir, edge - margin);
  }
  breakChance(p, q, line) {
    const dir = face(p.team), gap = line + this.bodyDepth(q) - dir * q.z;
    if (gap < -1e-6 || gap > TUNE.aiPlay.throughGap || dir * (q.z - p.z) < 3 || dir * q.vz < -0.42) return 0;
    return this.runSense(q) * this.passSense(p) * clamp((L - line) / 9);
  }
  // Rate teammates by progress, spacing and obstruction along the passing lane.
  // ── Passing options ──
  // The score rewards open lanes and progress and penalizes distance and danger. Compare all
  // three mentalities before changing weights.
  outlet(p) {
    const line = this.exemptPlay() ? Infinity : this.offsideLine(p.team);
    const plan = PLANS[this.plans[p.team]];
    let best = null,
      top = -Infinity;
    for (const q of this.players) {
      if (q.team !== p.team || p === q || q.stun || this.beyond(q, line)) continue;
      const d = dist(q, p);
      const called = q.calledUntil > this.time && (q === this.me || q === this.red?.me);
      if (q.keeper && !called) continue;
      if (d < (called ? 1.6 : 3) || d > passRange(p.stats, d > TUNE.aiPlay.longPass && trait(p, 'outlet'))) continue;
      const dx = q.x - p.x,
        dz = q.z - p.z;
      let space = 7,
        lane = 5;
      for (const a of this.field[1 - p.team]) {
        const k = clamp(((a.x - p.x) * dx + (a.z - p.z) * dz) / (d * d), 0.12, 0.92);
        space = Math.min(space, dist(q, a));
        // Estimate where the defender will be as the pass crosses their lane.
        const ahead = Math.min(0.52, (d * k) / 16) * p.stats.vision;
        lane = Math.min(lane, length2(a.x + a.vx * ahead - p.x - dx * k, a.z + a.vz * ahead - p.z - dz * k));
      }
      // A receiver sprinting into congestion should be less attractive
      // than a square option about to be free.
      if (d > 6 && p.stats.vision > 0.85) {
        const eta = Math.min(1.1, d / 16) * this.passSense(p);
        for (const a of this.field[1 - p.team]) {
          const dx = q.x - a.x, dz = q.z - a.z;
          if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
          space = Math.min(space, length2(dx + (q.vx - a.vx) * eta, dz + (q.vz - a.vz) * eta));
        }
      }
      const danger = Math.max(0, 1.7 - lane) * 6 + Math.max(0, 1.9 - space) * 3;
      const progress = clamp(dz * face(p.team), -12, 18);
      const score =
        space +
        progress * plan.progress +
        lane * TUNE.aiPlay.laneWeight * p.stats.vision -
        d * TUNE.aiPlay.distancePenalty -
        danger * plan.risk +
        this.breakChance(p, q, line) * TUNE.aiPlay.throughWeight * clamp(lane / 2) +
        (called && lane > 0.78 ? TUNE.aiPlay.callBonus : 0);
      if (!p.keeper && lane < 0.55 && d < 24) continue;
      if (score > top) {
        best = q;
        top = score;
      }
    }
    return best;
  }
  answerCall(p) {
    const pad = p.team ? this.red : this;
    const q = pad?.me;
    if (!pad?.playerLock || q === p || q.stun || q.calledUntil <= this.time || p.move) return false;
    const d = dist(p, q);
    if (d < 1.6 || d > passRange(p.stats, d > TUNE.aiPlay.longPass && trait(p,'outlet')) ||
        (!this.practice && !this.exemptPlay() && this.beyond(q))) return false;
    this.feed(p, q);
    return true;
  }
  feed(p, q) {
    q.calledUntil = -1;
    const d = dist(p, q), sense = this.passSense(p);
    const channel = this.exemptPlay() ? 0 : this.breakChance(p, q, this.offsideLine(p.team));
    const lead = Math.min(TUNE.aiPlay.minPrediction + TUNE.aiPlay.extraPrediction * sense, d * 0.044) * (1 - 0.24 * p.stats.accuracy);
    // Lead into a free channel, especially for a runner still on the
    // shoulder of a defender. Avoid doubling an already fast runner's lead.
    const dir = face(p.team);
    const behind = channel * Math.max(0, Math.min(TUNE.aiPlay.maxLead, d * 0.26) - q.vz * dir * lead);
    const range = passRange(p.stats,d>TUNE.aiPlay.longPass && trait(p,'outlet'));
    const aim = this.passPoint(this.ball,q.x+lead*q.vx,q.z+lead*q.vz+dir*behind,range);
    const level = p.team || this.multiplayer ? this.ai : LEVELS[1];
    const miss = this.passError(p.stats,behind,d,d>TUNE.aiPlay.longPass) * (0.7 + 4*level.precision);
    const landing = this.passScatter(aim,miss,range);
    const x=landing.x-this.ball.x,z=landing.z-this.ball.z;
    const spec = passImpulse(
      length2(x, z),
      Math.atan2(x, z),
      0,
      d > TUNE.aiPlay.longPass,
      false,
      p.stats.delivery * (trait(p, 'quickpass') && this.time - p.receivedAt < 1 ? TUNE.traits.quickPass : 1),
      passRange(p.stats, d > TUNE.aiPlay.longPass && trait(p, 'outlet'))
    );
    this.launch(p, spec);
    this.passRunners(p,q,landing,behind);
  }
  // An early strike needs a clear route to at least one corner. Project
  // defenders briefly into the lane, without reading their future inputs.
  // Return null if the carrier should keep looking for a pass or dribble.
  // ── Shot opportunity ──
  // Check lane prediction and blocking radii here if increasing the range alone produces few
  // attempts.
  openShot(p, plan, depth) {
    const range = this.size === 1 ? AI_DUEL_SHOT_RANGE :
      AI_SHOT_RANGE + TUNE.aiAttack.mentalityRange * plan.shift + TUNE.aiAttack.strengthRange * (p.stats.power - 1);
    if (Math.hypot(p.x, depth) > range) return null;
    const b = this.ball, dir = face(p.team), distance = L - dir * b.z;
    if (distance < 0.5) return null;
    const pace = Math.max(1, TUNE.aiAttack.laneSpeed * p.stats.power * SHOT_SPEED_MULTIPLIER);
    let left = true, right = true;
    for (const defender of this.field[1 - p.team]) {
      if (defender.stun || defender.move?.type === 'slide') continue;
      const ahead = (defender.z - b.z) * dir;
      if (ahead <= 0 || ahead >= distance) continue;
      const t = Math.min(TUNE.aiAttack.prediction, ahead / pace);
      const fraction = clamp((ahead + dir * defender.vz * t) / distance);
      const center = b.x * (1 - fraction);
      const offset = TUNE.aiAttack.laneWidth * POST * fraction;
      const dx = defender.x + defender.vx * t - center;
      const margin = TUNE.aiAttack.blockRadius * defender.stats.read;
      if (Math.abs(dx + offset) < margin) left = false;
      if (Math.abs(dx - offset) < margin) right = false;
      if (!left && !right) return null;
    }
    return { side: left && right ? null : left ? -1 : 1 };
  }
  // Use the position in today's formation, including CDM, even when the
  // roster player's main position is different or they have Adaptability.
  // ── Defensive role and pressure ──
  // Assigned roles weight CPU decisions. pressCarrier chooses whether to contain, take a side
  // route, poke or slide. Clean contact is resolved in tackles.
  challengeRole(p) {
    switch (p.position) {
      case 'CB': case 'LB': case 'RB': case 'CDM': return TUNE.aiTackles.back;
      case 'CM': case 'LM': case 'RM': return TUNE.aiTackles.midfield;
      default: return TUNE.aiTackles.attack;
    }
  }
  // Project the carrier's motion onto the direction of the chase. The ball
  // can be within the tackle radius while the carrier is shielding it.
  pressCarrier(p, o, level, dt) {
    const b = this.ball;
    const dx = o.x - p.x, dz = o.z - p.z, d = dist(p,b);
    const speed = length2(o.vx,o.vz), moving = speed > 1.4;
    const foot = moving ? 1 : Math.max(0.01, dist(o, b));
    const ux = moving ? o.vx / speed : (b.x-o.x) / foot;
    const uz = moving ? o.vz / speed : (b.z-o.z) / foot;
    const behind = moving && dx * ux + dz * uz > 0.24;
    const shielded = dist(p,o) + 0.21 < d;
    const read = this.defenseSense(p);
    const chasing = behind || (moving && shielded);
    const reach = p.stats.reach;
    const pressureRange = chasing ? Math.max(TUNE.aiPlay.pressRange, TUNE.aiPlay.recoveryRange) : TUNE.aiPlay.pressRange;
    if (d < pressureRange && !p.stun && !p.move) {
      // Re-check a long duel at fixed intervals. Brief switches between
      // chaser and cover cannot keep rerolling the same opportunity.
      const newTarget = p.pressTarget !== o.id;
      if (newTarget) p.press = 0;
      if (newTarget || this.time >= p.readAgain) {
        p.pressTarget = o.id;
        p.readAgain = this.time + TUNE.aiTackles.decisionTime;
        p.slideRoll = Math.random();
        p.pokeRoll = Math.random();
      }
      p.press += dt;
    } else p.press = 0;
    const ready = !p.cool && !p.stun && !p.move && o.inv <= 0.25 &&
      p.press > level.react / p.stats.read && b.y <= 0.68 &&
      this.time >= this.nextChallenge[p.team] && d < TUNE.aiPlay.tackleRange * reach;
    if (ready) {
      const role = this.challengeRole(p), skill = p.stats.challengeSkill - 2/3;
      const side = Math.abs(dx * uz - dz * ux);
      // Never lunge straight through a shielding runner. Get alongside
      // first. Chance is lower while the runner can still screen the ball.
      const lane = !shielded || (moving && side > TUNE.aiTackles.shoulder);
      const canSlide = lane && !p.slideRest && !p.tired && p.energy >= TUNE.stamina.slideCost &&
        this.time >= this.nextSlide[p.team];
      // ── Choosing to slide ──
      // The base chance comes from aiPlay. A chase has a separate value. At Defense 100 the
      // skill term contributes no adjustment. Passing this roll still requires a legal lane.
      const slideChance = (chasing ? TUNE.aiPlay.chaseSlideChance : TUNE.aiPlay.slideChance) *
        role * (1 + skill * TUNE.aiTackles.slideSkill) * (shielded ? TUNE.aiTackles.shieldFactor : 1);
      const slide = canSlide && d > (chasing ? TUNE.aiPlay.chaseSlideMin : TUNE.aiPlay.slideMin) &&
        p.slideRoll < clamp(slideChance);
      // Check where a standing challenge can actually connect on its first
      // active frame. Never let a failed roll force a poke through the runner.
      const contact = TUNE.moveTime.poke * TUNE.tackles.pokeStart;
      const gap = length2(b.x-p.x+(o.vx-p.vx)*contact, b.z-p.z+(o.vz-p.vz)*contact);
      const pokeChance = TUNE.aiTackles.pokeChance * (1 + skill * TUNE.aiTackles.pokeSkill) *
        (1 - (1 - role) * TUNE.aiTackles.pokeRole);
      const poke = !shielded && p.pokeRoll < clamp(pokeChance) &&
        gap <= TUNE.tackles.pokeRange * reach + 0.08;
      if (slide || poke) {
        const lead = slide && chasing ? 0.11 : 0;
        const aim = norm(b.x-p.x+o.vx*lead,b.z-p.z+o.vz*lead);
        this.skill(p,slide?'slide':'poke',aim);
        // Manual tackle assist points at the current ball. A chasing CPU
        // instead commits to the projected lane for the entire slide.
        if (lead && p.move?.type === 'slide') Object.assign(p.move, aim);
        p.move.cpuRoll = Math.random();
        this.nextChallenge[p.team] = this.time + Math.max(TUNE.aiTackles.teamGap, p.move.dur);
        if (slide) this.nextSlide[p.team] = this.time + TUNE.aiTackles.teamSlideGap;
        p.readAgain = this.time + TUNE.aiTackles.decisionTime;
        p.slideRoll = p.pokeRoll = 1;
        p.press = 0;
      }
    }
    if ((chasing || shielded) && !p.move) {
      // Hold one shoulder through the chase, even when the ball changes feet.
      // Step across the runner's path once level instead of following their back.
      const cross = (p.x-o.x)*uz - (p.z-o.z)*ux;
      if (p.chaseOwner !== o.id || !p.chaseSide) {
        p.chaseOwner = o.id;
        p.chaseSide = Math.abs(cross) > 0.12 ? Math.sign(cross) :
          Math.sign(-o.x*uz + o.z*ux) || (p.id%2 ? 1 : -1);
      }
      const offset = p.chaseSide * TUNE.aiPlay.shoulderWidth;
      const lead = TUNE.aiPlay.cutoffLead + speed * (0.14 + 0.14 * read);
      const pace = p.tired ? level.mark * TUNE.aiPlay.tiredFactor :
        Math.min(BASE_SPRINT,level.mark + TUNE.aiPlay.recoveryPace + read);
      return this.seek(p,clamp(o.x+ux*lead+uz*offset,1-W,W-1),
        clamp(o.z+uz*lead-ux*offset,1-L,L-1),pace,dt);
    }
    p.chaseOwner = null;
    // Keep screening the route to goal while waiting for a better touch
    // or giving a teammate room. Continue tracking the carrier's movement.
    if (!p.move && d < pressureRange) {
      const cushion = TUNE.aiTackles.contain;
      return this.seek(p,b.x+o.vx*TUNE.aiPlay.pursuit,b.z-face(p.team)*cushion,
        level.mark*(p.tired?TUNE.aiPlay.tiredFactor:1),dt);
    }
    return this.seek(p,b.x+o.vx*TUNE.aiPlay.pursuit*p.stats.read,
      b.z+o.vz*TUNE.aiPlay.pursuit*p.stats.read-face(p.team)*0.25,
      level.mark*(p.tired?TUNE.aiPlay.tiredFactor:1),dt);
  }
  // Decide whether to dribble, shoot, feed a teammate or get back into formation.
  // ── CPU with and without the ball ──
  // Attack decisions use aiAttack. Support runs, recovery and pressing use aiPlay.
  // Formation-specific offsets follow the possession branches.
  bot(p, chase, target, dt) {
    const plan = PLANS[this.plans[p.team]];
    const dir = face(p.team),
      b = this.ball,
      o = this.owner,
      level = p.team || this.multiplayer ? this.ai : LEVELS[1];
    if (o === p) {
      const d = L - dir * p.z,
        near = this.closest(1 - p.team, p),
        pressure = near ? dist(near, p) : Infinity;
      if (p.move) return this.steer(p, 0, dir, level.pace, dt);
      // A locked human can call a ball back even under pressure. Keep
      // offside, range and the passer's reaction time in force.
      if (p.hold > level.react && this.answerCall(p)) return;
      // Choose a first-time layoff if a teammate has an open path and the
      // player receiving with their back to pressure has a short window.
      if (this.size > 1 && !this.drill && pressure < 3.2 && d > 12 &&
          this.time >= p.pressureCheck && p.hold > (level.react + 0.11) * (1.2 - 0.58 * this.passSense(p))) {
        p.pressureCheck = this.time + 0.25;
        const escape = this.outlet(p);
        if (escape && (escape.z - p.z) * dir > -9 && dist(near, escape) > 3.8)
          return this.feed(p, escape);
      }
      const human = p.team ? this.red?.me : this.me;
      if (human?.calledUntil > this.time && p.hold > level.react && !p.wait) {
        p.wait = 0.18;
        if (this.outlet(p) === human) return this.feed(p, human);
      }
      if (!p.tired && !p.feinted && pressure < 2.9 && p.hold > level.react && !p.cool && d > 4) {
        p.feinted = true;
        if (Math.random() < (p.team || this.multiplayer ? [TUNE.aiAttack.rookieFeint, TUNE.aiAttack.proFeint, TUNE.aiAttack.eliteFeint][this.level] : TUNE.aiAttack.teammateFeint)) {
          this.skill(p, chosen(p, 'move'), norm(-p.x * 0.12, dir * 3));
          return this.steer(p, 0, dir, level.pace, dt);
        }
      }
      const ready = p.hold > level.react + (this.size === 1 ? TUNE.aiAttack.duelDelay : TUNE.aiAttack.teamDelay);
      const liveDrill = this.practiceSide === 0 && p.team === 1;
      // A visible planting step cues the keeper. The striker commits to a
      // target before contact, so a late dive can beat the shot.
      if (this.gkDrill) {
        const releaseAt = TUNE.training.windup + level.react * TUNE.training.reaction;
        p.shotLoad = clamp(1 + (p.hold - releaseAt) / TUNE.training.plant);
        if (p.shotLoad > 0 && p.aimSide == null) {
          const keeper = this.keep[0];
          p.aimSide = Math.abs(keeper.x) > 0.38 && Math.random() < TUNE.training.aimAway
            ? -Math.sign(keeper.x) : (Math.random() < 0.5 ? -1 : 1);
        }
      }
      // Keep the drill windup, pass timing and close finishes intact. In
      // open play, take a clear shot sooner, before the next passing scan.
      const goodAngle = Math.abs(p.x) < POST + d * TUNE.aiAttack.angleWidth;
      const drillShot = liveDrill && d < TUNE.training.range && (this.gkDrill ? p.shotLoad >= 1 : ready);
      const closeShot = !this.drill && ready && d < (this.size === 1 ? TUNE.aiAttack.duelFinish : TUNE.aiAttack.teamFinish + TUNE.aiAttack.mentalityRange * plan.shift);
      const quickLook = !this.drill && goodAngle && pressure > TUNE.aiAttack.spaceToShoot &&
        p.hold > level.react + (this.size === 1 ? TUNE.aiAttack.duelLook : TUNE.aiAttack.teamLook);
      const opening = quickLook ? this.openShot(p, plan, d) : null;
      if (goodAngle && (drillShot || closeShot || opening)) {
        const keeper = this.keep[1 - p.team];
        const chooseOpen = keeper && Math.abs(keeper.x) > TUNE.aiAttack.keeperOffset && Math.random() < TUNE.aiAttack.aimAway;
        const corner = p.aimSide ?? opening?.side ?? (chooseOpen ? -Math.sign(keeper.x) : Math.random() < 0.5 ? -1 : 1);
        const aimX = corner * POST * (TUNE.aiAttack.aimBase + Math.random() * TUNE.aiAttack.aimSpread);
        const lane = length2(aimX - b.x, dir * L - b.z),
          speed = (this.gkDrill
            ? TUNE.training.speed + TUNE.training.difficultySpeed * this.level + Math.random() * TUNE.training.spread
            : TUNE.aiAttack.shotSpeed + Math.random() * TUNE.aiAttack.speedSpread)
            * p.stats.power * SHOT_SPEED_MULTIPLIER;
        const lift = clamp(
          Math.atan2(TUNE.aiAttack.aimHeight + (TUNE.ball.gravity / 2) * (lane / speed) ** 2, lane) + rand() * level.precision * TUNE.aiAttack.heightError,
          TUNE.aiAttack.minLift,
          TUNE.aiAttack.maxLift
        );
        this.launch(p, {
          yaw:
            Math.atan2(aimX - b.x, dir * L - b.z) +
            rand() * level.precision * (0.2 / (p.stats.late - p.stats.early)),
          speed: speed * (1 - TUNE.shooting.liftCost * Math.sin(lift) ** TUNE.shooting.liftExponent),
          limit: shotSpeedLimit(p.stats, true),
          lift,
          curl: rand() * TUNE.aiAttack.bend * p.stats.bend,
        });
        return;
      }
      // Scan periodically for a through ball before routine distribution.
      // A better reader releases earlier and checks smaller windows.
      if (this.size > 1 && p.hold >= Math.max(level.react, TUNE.aiPlay.firstScan - TUNE.aiPlay.scanSkill * this.passSense(p)) &&
          (p.scanAt || 0) <= this.time && !p.wait) {
        p.scanAt = this.time + TUNE.aiPlay.scanInterval - TUNE.aiPlay.scanBonus * this.passSense(p);
        const runner = this.outlet(p);
        if (runner && this.breakChance(p, runner, this.offsideLine(p.team)) > TUNE.aiPlay.throughThreshold)
          return this.feed(p, runner);
      }
      if (this.gkDrill) {
        this.seek(p, p.x * 0.8, p.z + dir * 1.5, 1.6 * (1 - p.shotLoad), dt);
        const aim = Math.atan2((p.aimSide || 0) * POST * 0.68 - p.x, -L - p.z);
        p.yaw += wrap(aim - p.yaw) * (1 - Math.exp(-dt * 16)) * p.shotLoad;
        return;
      }
      const release = p.role === 'defender' ? TUNE.aiPlay.defenderWait : p.role === 'midfield' ? TUNE.aiPlay.midfieldWait : TUNE.aiPlay.forwardWait;
      if (ready && !p.wait && (pressure < TUNE.aiPlay.pressure || p.hold > release || d < 2)) {
        p.wait = TUNE.aiPlay.retry;
        const q = this.outlet(p);
        if (q && ((q.z - p.z) * dir > -6 + 4 * plan.shift || d < 2 || pressure < 1.95)) {
          this.feed(p, q);
          return;
        }
      }
      let x = p.x * 0.43 + Math.sin(this.time * 2.2) * 1.55;
      if (pressure < 4 && d > 4) x += p.x > near.x ? 3 : -3;
      return this.seek(p, x, clamp(p.z + dir * 7, -L + 2, L - 2), level.pace, dt);
    }
    if (o?.keeper && o.team === p.team) {
      const spot = this.keeperSupport(p, o);
      return this.seek(p, spot.x, spot.z, level.mark, dt);
    }
    if (!o && chase) {
      if (p === this.last && b.lock > 0) return this.steer(p, 0, 0, 0, dt);
      target = this.intercept(p, target, level.mark + 0.65);
      // Hold the landing spot instead of running under a high cross.
      if (this.shot?.cross && (b.vy > 0 || b.y > 2.1)) target = this.shot.cross;
      return this.seek(
        p,
        target.x,
        target.z,
        p.tired ? level.mark * TUNE.aiPlay.tiredFactor : level.mark + 0.68 + (p.stats.receive - 1) * 1.7 +
          (this.shot?.receiver === p ? this.runSense(p) * 1.55 : this.defenseSense(p) * 0.65),
        dt
      );
    }
    const attack = p.team === this.side;
    const tactic = TACTICS[this.shapes[p.team]];
    const pressRadius = (tactic?.press ?? (this.size === 5 && plan.shift > 0 ? 8 : 0)) * plan.press;
    // One primary presser. A second nearby defender protects the inside
    // channel rather than all three following the same straight line.
    const cover =
      !chase && !attack && o && !o.keeper && dist(p, b) < pressRadius && this.cover?.[p.team] === p;
    const pressing =
      chase ||
      (trait(p, 'hunter') && this.time - this.turnover < TUNE.aiPlay.hunterTime && dist(p, b) < TUNE.aiPlay.hunterRange) ||
      (trait(p, 'chaser') && dist(p, b) < TUNE.aiPlay.chaserRange) ||
      (cover && dist(p, b) < 2.7 * plan.press);
    if (cover && !pressing) {
      p.press = 0;
      // Screen the passing lane into the most dangerous nearby run.
      let lane = null, best = 0;
      for (const q of this.field[o.team]) {
        if (q === o || q.stun) continue;
        const threat = (o.z - q.z) * dir + this.runSense(q) * 5 - dist(p, q) * 0.6;
        if (threat > best && dist(q, b) < 23 && !this.beyond(q)) { lane = q; best = threat; }
      }
      if (lane) {
        const f = 0.25 + this.defenseSense(p) * 0.23;
        return this.seek(p, lerp(o.x, lane.x + lane.vx * 0.38, f),
          lerp(o.z - dir * 2.4, lane.z + lane.vz * 0.44, f), level.mark, dt);
      }
      return this.seek(
        p,
        clamp(b.x * 0.82 + o.vx * 0.4, -W + 1, W - 1),
        clamp(b.z - dir * (4.7 - 2 * plan.shift) + o.vz * 0.34, -L + 1, L - 1),
        level.mark,
        dt
      );
    }
    if (!attack && pressing && o && !o.keeper) return this.pressCarrier(p, o, level, dt);
    p.press = 0;
    p.chaseOwner = null;
    // Stagger expensive lane and marking evaluations across simulation
    // steps. Steering and all ball interactions still run every step.
    const lastGoal = p.supportGoal;
    if (
      lastGoal &&
      lastGoal.until > this.time &&
      lastGoal.owner === o &&
      lastGoal.side === this.side &&
      !chase
    ) {
      return this.seek(p, lastGoal.x, lastGoal.z, lastGoal.speed, dt);
    }
    // Shift the formation with the ball, retaining defensive depth on a counter.
    const lx = p.lane,
      lz = p.home[1];
    const back = p.role === 'defender',
      high = p.role === 'forward';
    let tx = lx * W * dir + b.x * 0.29,
      tz;
    if (attack) {
      tx += Math.sin(this.time * 1.23 + p.id) * 1.3;
      // Leave short options long enough for a first-touch ground pass.
      if (
        o &&
        o.slot === 0 &&
        o.hold < 0.55 &&
        Math.abs(o.z) < 1.4 &&
        p.slot > 0 &&
        p.slot < 3 &&
        dist(p, o) < 6.8
      )
        return this.seek(p, p.x, p.z + dir * 0.55, 2.65, dt);
      tz = b.z * 0.67 + dir * L * (back ? -0.27 : high ? 0.36 : 0.04);
      if (this.size <= 5) {
        if (Math.abs(tx - b.x) < 3.8) tx += Math.sign(-b.x || 1) * W * 0.43;
        tz = b.z + dir * (back ? -6 : high ? 6 : 2.8);
      }
      if (this.size === 11 && o && high && Math.abs(tx - o.x) < 4) tx += Math.sign(-o.x || 1) * 5;
    } else {
      tz = b.z * 0.59 + dir * L * (lz * 0.82 - 0.18);
      if (this.size <= 5) tz = b.z - dir * (back ? 10 : high ? 2 : 5.6);
      if (back) {
        tx *= 0.8;
        tz = Math.min(tz * dir, -L * 0.18) * dir;
      } else if (!high && Math.abs(lx) > 0.6) tz -= dir * L * 0.12;
      if (o?.keeper) tz = dir * L * (lz + 0.06);
    }
    // Work in attacking coordinates, then mirror for the opposite team.
    // Limit distances to keep support inside a useful passing radius on a 240 m pitch.
    if (tactic) {
      const shape = this.shapes[p.team],
        wide = Math.abs(lx) > 0.58;
      const wingback = ['LB', 'RB'].includes(p.position);
      const nearSide = b.x * dir * lx >= 0;
      let width = attack ? tactic.width : tactic.width * 0.77;
      let depth = attack
        ? high
          ? tactic.depth
          : back
            ? -tactic.line
            : 3
        : high
          ? -3
          : back
            ? -tactic.line
            : -13;
      if (p.position === 'CDM') depth -= 10;
      if (p.position === 'CAM') depth += 9;
      if (shape === '4-3-3' && wingback && attack && nearSide) depth = 7;
      if (shape === '4-4-2' && high && attack) depth += nearSide ? -12 : 5;
      if (shape === '3-5-2' && wide && !back) {
        depth = attack ? 9 : -23;
        width = attack ? 1 : 0.86;
      }
      if (shape === '5-3-2' && back) depth = Math.min(depth, -32);
      if (shape === '4-2-3-1') {
        if (p.position === 'CDM') depth = attack ? (nearSide ? -4 : -13) : -20;
        if (wide && !back) depth = attack ? 13 : -10;
      }
      if (shape === '4-1-4-1') {
        if (p.position === 'CDM') depth = attack ? -15 : -24;
        if (p.position === 'CM' && attack) depth = nearSide ? 11 : -2;
      }
      if (shape === '3-4-3') {
        if (high && wide) width *= attack ? 0.58 : 0.8;
        if (!back && !high && wide) {
          width = attack ? 1.08 : 0.92;
          depth = attack ? 8 : -21;
        }
      }
      if (shape === '4-3-1-2') {
        if (wingback) {
          width = 1;
          if (nearSide && attack) depth = 5;
        }
        if (high && attack && nearSide) depth -= 7;
        if (p.position === 'CM') depth = attack ? -3 : -14;
      }
      if (attack && depth > 0) depth *= Math.min(1.55, p.stats.runs);
      if (attack && high && b.z * dir > L - 35) width *= 0.48;
      tx = b.x * 0.54 + lx * dir * Math.min(W * 0.82, 44) * width;
      const fraction = back ? 0.76 : high ? 0.92 : 0.95;
      tz = b.z * fraction + dir * depth;
      if (!attack && back) tz = dir * Math.min(tz * dir, -L * 0.09);
      if (!attack && o?.keeper) tz = dir * L * (lz + 0.06);
    }
    // Move the block as a unit, keeping smaller pitches proportional.
    // Blend toward the carrier's lane when defending, spread when attacking.
    if (plan.shift && !o?.keeper) {
      const scale = this.size === 11 ? 1 : this.size === 5 ? 0.56 : 0.38;
      tz += dir * plan.shift * scale * (back ? 10 : high ? 6 : 8);
      tx += (tx - b.x) * plan.shift * (attack ? 0.12 : 0.17);
    }
    if (trait(p, 'anchor') && !high) {
      tz = dir * Math.min(tz * dir, b.z * dir - 12, -0.06 * L);
      tx *= 0.77;
    }
    if (attack) {
      if (trait(p, 'overlap') && !high && Math.abs(p.lane) > 0.38 && p.lane * b.x * dir >= 0) {
        tx = Math.sign(p.lane) * dir * (W * 0.76);
        tz = b.z + dir * 16;
      }
      // Score a short fan of runs by clearance from defenders and passability.
      const run = Math.max(0, p.stats.runs - 0.83);
      if (run > 0 && o && !o.keeper) {
        let best = -Infinity,
          bx = tx,
          bz = tz;
        for (const side of [0, -1, 1]) {
          const x = clamp(tx + side * run * 9, 1 - W, W - 1),
            z = tz + dir * (side ? 4 : 1) * run;
          let space = 17;
          for (const a of this.field[1 - p.team]) space = Math.min(space, length2(a.x - x, a.z - z));
          const score =
            space - Math.max(0, length2(b.x - x, b.z - z) - passRange(o.stats)) * 0.74 - Math.abs(side) * 0.8;
          if (score > best) {
            best = score;
            bx = x;
            bz = z;
          }
        }
        tx = bx;
        tz = bz;
      }
    } else if (o && !o.keeper) {
      // Mark a threat in this lane on its goal side. Positioning affects
      // both anticipation and how rapidly the player recovers to that spot.
      const sense = this.defenseSense(p), line = this.offsideLine(o.team);
      let mark = null,
        best = (18 + 8 * sense) * p.stats.position;
      for (const q of this.field[1 - p.team]) {
        if (q === o || (sense > 0.48 && this.beyond(q, line))) continue;
        const threat = this.breakChance(o, q, line);
        const d = length2(q.x - tx, q.z - tz) - threat * 8 * sense;
        if (d < best) {
          best = d;
          mark = q;
        }
      }
      if (mark) {
        const weight = clamp((trait(p, 'anchor') ? 0.63 : 0.46) * p.stats.position, 0.24, 0.87);
        const ahead = 0.12 + sense * 0.56;
        const dropping = Math.max(0, -mark.vz * dir) * ahead;
        tx = lerp(tx, mark.x + mark.vx * ahead, weight);
        // Track a live run on its goal side, but avoid dropping alone
        // behind the line for a stationary or already offside attacker.
        const coverDepth = -(mark.z * dir) + dropping + 1.4 + sense;
        const limit = line + (dropping > 0.4 ? 1.3 : 0.25) + 3.4 * (1 - sense);
        tz = lerp(tz, -dir * Math.min(coverDepth, limit), weight);
      }
    }
    // Preserve width if two support runs would occupy the same lane.
    for (const friend of this.field[p.team]) {
      if (friend === p) continue;
      const dx = p.x - friend.x,
        dz = p.z - friend.z;
      if (Math.abs(dx) > 3.5 || Math.abs(dz) > 3.5) continue;
      const room = 3.5 - length2(dx, dz);
      if (room > 0) {
        tx += (Math.sign(dx) || Math.sign(p.id - friend.id)) * room;
        tz += dz * room * 0.28;
      }
    }
    if (attack && o) tz = this.timeRun(p, o, tz);
    if (!o && (this.flagged?.has(p) || (this.size > 1 && this.firstTouch?.taker === p)))
      tz = dir * Math.min(dir * tz, dir * b.z - 3);
    const speed =
      level.mark * 0.91 * (attack ? 1 + (p.stats.runs - 1) * 0.14 : 1 + (p.stats.position - 1) * 0.22);
    const x = clamp(tx, -W + 1.7, W - 1.7),
      z = clamp(tz, -L + 3.4, L - 3.4);
    p.supportGoal = { x, z, speed, owner: o, side: this.side, until: this.time + 0.066 + (p.id % 6) * 0.009 };
    return this.seek(p, x, z, speed, dt);
  }
  // Stagger passing lanes so a defender doesn't hide the longer option.
  // ── Keepers   /   Support and user control ──
  // Support, human inputs and box limits are separate from loose-ball claims and shot
  // prediction.
  keeperSupport(p, keeper) {
    const dir = face(p.team);
    let wide = p.lane * 26, depth = 22;
    if (p.position === 'CAM') depth = 28;
    if (p.position === 'CDM') depth = 18;
    if (this.size === 1) {
      // Leave a short outlet for the lone outfielder on a goal kick.
      wide = 5;
      depth = 15;
    } else if (this.size === 3) {
      wide = p.role === 'defender' ? -7 : 8;
      depth = p.role === 'defender' ? 11 : 19;
    } else if (p.role === 'defender') {
      depth = 12 + 4 * Math.abs(p.lane);
    } else if (p.role === 'forward') {
      depth = 32;
      wide = p.lane * 36 + (p.lane ? 0 : this.size === 5 ? 6 : 3);
    }
    return {
      x: clamp(keeper.x * 0.66 + dir * wide, 2 - W, W - 2),
      z: keeper.z + dir * depth,
    };
  }
  // Manual goalkeeping keeps normal camera-relative movement. The keeper
  // still catches on contact, with a larger reach during a committed dive.
  controlKeeper(p, pad, dt) {
    const dir = face(p.team);
    const holding = this.owner === p;
    if (holding && this.multiplayer && p.hold >= KEEPER_LIMIT) {
      // Use the current aim and highlighted receiver to prevent stalling.
      pad.pass();
      return;
    }
    const v = pad.moveVector();
    const diving = p.dive > 0 && !holding;
    p.fast = !diving && !!(v.x || v.z) && pad.keys.has('sprint') && !p.tired;
    p.energy = clamp(p.energy + (p.fast ? -TUNE.keeper.sprintDrain / p.stats.endurance : TUNE.keeper.recovery * p.stats.regen) * dt);
    p.tired = p.energy < TUNE.keeper.exhausted || (p.tired && p.energy <= TUNE.keeper.recovered);
    if (diving) this.steer(p, p.diveDir * dir, 0, TUNE.saves.manualSpeed * (p.dive / TUNE.saves.diveTime) * p.stats.saves, dt);
    else this.steer(p, v.x, v.z, (p.fast ? BASE_SPRINT : BASE_RUN) * (holding ? TUNE.keeper.holdingSpeed : 1), dt);
    this.boundKeeper(p);
    if (holding && p.kick < 0.09) {
      const aim = pad.view.aim().yaw;
      p.yaw += wrap(aim - p.yaw) * (1 - Math.exp(-dt * 18));
    }
  }
  // Both teams use depth in metres from their own goal line. Only the final
  // target is converted back to world Z. Leave room for the keeper's feet.
  boundKeeper(p) {
    const dir = face(p.team), { boxW, boxD } = goalBoxes();
    const x = clamp(p.x, -boxW + 0.35, boxW - 0.35);
    const z = dir * clamp(dir * p.z, -L + 0.32, -L + boxD - 0.35);
    if (x !== p.x) p.vx = 0;
    if (z !== p.z) p.vz = 0;
    p.x = x;
    p.z = z;
  }
  // Find a reachable catch on a loose ball or through pass. Stay home on
  // a losing race, leave easy collections to defenders and ignore balls
  // already heading away after the keeper's own distribution.
  keeperClaim(p, depth, speed, sweeper) {
    const b = this.ball, dir = face(p.team), { boxD, boxW } = goalBoxes();
    if ((this.last === p && b.vz * dir > 0) || depth > boxD + 18 || depth < 0) return null;
    const range = boxD * (sweeper ? TUNE.keeper.sweepDepth : TUNE.keeper.claimDepth);
    const wide = boxW * (sweeper ? TUNE.keeper.sweepWidth : TUNE.keeper.claimWidth);
    const route = this.readFlight();
    for (const q of route.samples) {
      const t = q.t - (this.time - route.at);
      const d = L + dir * q.z;
      if (t < 0 || d < 0.45 || d > range || Math.abs(q.x) > wide || q.y > TUNE.keeper.claimHeight) continue;
      const distance = dist(p, q);
      const eta = Math.max(0, distance - 0.62) / (speed * p.stats.pace) + TUNE.keeper.claimDelay;
      if (eta > t) continue;
      // A pass specifically back to the keeper is theirs to meet.
      if (this.shot?.receiver !== p && distance > 1.6) {
        const rival = this.closest(1 - p.team, q);
        if (rival && dist(rival, q) / (7.2 * rival.stats.pace) < eta + (sweeper ? -0.06 : 0.09))
          continue;
        const cover = this.closest(p.team, q);
        if (cover && dist(cover, q) < distance * 0.62) continue;
      }
      return q;
    }
    return null;
  }
  // Position on the shooting angle while the carrier approaches. Move up
  // behind friendly possession, narrow open breakaways and protect the near
  // post when a wide attacker reaches the byline.
  // ── Keeper depth and tracking ──
  // The angle to the ball and defensive cover influence positioning. Check breakaways and long
  // lobs when increasing rush distance.
  keeperShape(p, depth, sweeper) {
    const b = this.ball, dir = face(p.team), { boxD, boxW } = goalBoxes();
    const support = (this.owner || this.shot)?.team === p.team;
    if (support) {
      const high = clamp((depth - 9) / (L * 0.76));
      const step = TUNE.keeper.supportBase + high * (boxD * (sweeper ? TUNE.keeper.sweeperSupport : TUNE.keeper.support) - TUNE.keeper.supportBase);
      const width = Math.min(boxW * 0.38, 2.2 + 0.44 * step);
      return { x:clamp(b.x * TUNE.keeper.lateralSupport, -width, width), depth:step };
    }
    const wide = clamp((Math.abs(b.x) - POST * 0.7) / (POST + 2));
    const line = TUNE.keeper.baseDepth + TUNE.keeper.lineAdvance * clamp((depth - 13) / Math.max(27, L * 0.71));
    let step = line;
    if (this.owner && depth > 0 && depth < TUNE.keeper.rushRange && wide < 1) {
      // A defender goal-side and inside the shooting lane can contain the
      // carrier, so the keeper can wait deeper for a pass or a cutback.
      const covered = this.field[p.team].some(q => {
        const d = L + dir * q.z;
        return !q.stun && d > 0 && d < depth && Math.abs(q.x - b.x * d / depth) < 2.2;
      });
      const rush = clamp((TUNE.keeper.rushRange - depth) / 9) * (covered ? TUNE.keeper.coveredRush : 1) * (1 - wide);
      step += rush * (sweeper ? TUNE.keeper.sweepAdvance : TUNE.keeper.advance);
    }
    step = clamp(step, 0.7, Math.max(0.7, depth - 1.1));
    // The bisector intersects the goal line in proportion to the distances
    // from ball to posts. Interpolate toward the ball at the chosen depth.
    const left = Math.hypot(b.x + POST, depth), right = Math.hypot(b.x - POST, depth);
    const lineX = POST * (left - right) / (left + right);
    const x = lerp(lineX, b.x, clamp(step / Math.max(depth, 1)));
    return { x:clamp(x, -POST + 0.25, POST - 0.25), depth:step };
  }
  keeper(p, dt) {
    const pad = p.team ? this.red : this;
    if (this.manualKeeper && pad?.me === p) return this.controlKeeper(p, pad, dt);
    p.fast = false;
    const dir = face(p.team), b = this.ball;
    if (p.jumpY || p.jumpV) {
      p.x += p.vx * dt; p.z += p.vz * dt;
      this.boundKeeper(p);
      return;
    }
    const level = p.team || this.multiplayer ? this.ai : LEVELS[1];
    const current = L + p.z * dir, depth = L + b.z * dir;
    const sweeper = trait(p, 'sweeper');
    const lateral = level.keeper * Math.min(TUNE.keeper.lateralLimit, p.stats.saves);
    const rush = (sweeper ? TUNE.keeper.sweepSpeed : TUNE.keeper.rushSpeed) * clamp(Math.sqrt(p.stats.saves), 0.78, 1.14);
    if (this.owner === p) {
      if (p.hold > level.react && this.answerCall(p)) return;
      if (p.hold > TUNE.keeper.hold) {
        const q = this.outlet(p) || this.closest(p.team, p);
        if (q && dist(p, q) < TUNE.keeper.outletRange) this.feed(p, q);
        else if (q) this.launch(p, { yaw: Math.atan2(q.x - p.x, q.z - p.z), lift: TUNE.keeper.clearanceLift, speed: TUNE.keeper.clearanceSpeed, curl: 0 });
      }
      this.seek(p, p.x * 0.6, dir * (4 - L), 3.1, dt);
      this.boundKeeper(p);
      return;
    }
    const incoming = !this.owner && b.vz * dir < -1;
    const threat = incoming && depth / Math.abs(b.vz) < TUNE.keeper.threatTime;
    const strike = threat && this.shot?.kind === 'shot';
    let x = p.x, step = current, speed = TUNE.keeper.shuffle * Math.sqrt(p.stats.saves);
    const diving = p.dive > 0.04;
    // Hold the set position until the keeper recognizes the flight. Do not
    // switch targets during a dive, even as a curling ball moves away.
    if (!diving && !(threat && p.wait > 0)) {
      const claim = !this.owner && !strike && p.wait <= 0 && this.keeperClaim(p, depth, rush, sweeper);
      if (claim) {
        x = claim.x;
        step = L + dir * claim.z;
        speed = rush;
      } else if (threat) {
        // Predict at the keeper's actual depth. Drop back for a lob and
        // recover to the line if the ball has already gone behind them.
        const route = this.readFlight();
        const high = b.y > 2.1 && (b.vy > 0 || b.y + b.vy * (depth-current) / Math.abs(b.vz) > 2.45);
        if (high || depth < current) step = TUNE.keeper.retreatDepth;
        const line = dir * (step - L);
        const time = (line - b.z) / b.vz;
        let last = b;
        x = b.x + b.vx * Math.max(0, time);
        for (const q of route.samples) {
          if (q.t < this.time - route.at) continue;
          if ((q.z - line) * dir <= 0) {
            const cross = lerp(last.x, q.x, clamp((line - last.z) / (q.z - last.z || dir)));
            x = lerp(x, cross, clamp(TUNE.keeper.anticipation * p.stats.saves + (trait(p,'keeper') ? TUNE.keeper.anticipationBonus : 0)));
            break;
          }
          last = q;
        }
        speed = lateral;
        if (!high && time > 0 && time < clamp(TUNE.saves.diveTrigger * p.stats.saves, TUNE.saves.minTrigger, TUNE.saves.maxTrigger) &&
            !p.cool && Math.abs(x - p.x) > TUNE.saves.diveGap && Math.abs(x) < POST + 1.4) {
          p.dive = TUNE.saves.diveTime;
          p.cool = 1;
          p.diveDir = Math.sign(x - p.x) * dir;
        }
        x = clamp(x, -POST + 0.2, POST - 0.2);
      } else {
        const shape = this.keeperShape(p, depth, sweeper);
        x = shape.x;
        step = shape.depth;
        if (current > step + 1.5 || Math.abs(p.x) > POST + 0.5) speed = rush;
        else if (step > current + 1.35 && depth < 18) speed = rush * 0.82;
      }
    }
    if (p.dive > 0.04) {
      x = p.x + p.diveDir * dir * TUNE.saves.diveTarget;
      speed = lateral * 1.1 * clamp(p.dive / 0.36, 0.2, 1.1);
    }
    this.seek(p, x, dir * (step - L), speed, dt);
    this.boundKeeper(p);
  }
  // ── Dribbling ──
  // The touch group governs foot switches, forward reach and smoothing. Match the boot in rig.js
  // to the simulated ball at all paces.
  dribble(o, dt) {
    const b = this.ball,
      m = o.move,
      t = m ? m.t / m.dur : 0;
    const s = Math.sin(o.yaw),
      c = Math.cos(o.yaw),
      phase = o.step;
    // Match inside touches to the advancing boot. Store the last receiving side
    // for a stop, a change of direction, or a stationary stepover.
    const swing = Math.sin(phase + TUNE.touch.phaseOffset),
      reach = Math.abs(swing);
    if (o.run > TUNE.touch.switchRun && reach > TUNE.touch.switchReach && !m) o.touchSide = Math.sign(swing);
    const turn = length2(o.vx, o.vz) > 0.7 ? clamp((o.vx * c - o.vz * s) * 0.19, -0.7, 0.7) : 0;
    if (Math.abs(turn) > TUNE.touch.turnThreshold) o.touchSide = Math.sign(turn);
    const across = clamp(swing * 1.2 + turn, -1, 1);
    let side = lerp(TUNE.touch.standingWidth * o.touchSide, across * (o.fast ? TUNE.touch.sprintWidth : TUNE.touch.jogWidth), o.run);
    // Meet the boot at peak extension, push into the gap, then catch up.
    const extension = Math.abs(Math.sin(phase + 0.75));
    let lead = TUNE.touch.lead + o.run * (0.07 + (o.fast ? TUNE.touch.sprintPush : TUNE.touch.jogPush) * (1 - extension * extension) + (o.fast ? 0.13 : 0));
    // A stronger dribbler keeps a shorter touch and regains close control faster.
    lead = TUNE.touch.controlOffset + (lead - TUNE.touch.controlOffset) / o.stats.closeControl;
    if (m?.type === 'step') {
      side = 0.34 * m.startSide * Math.cos(t * Math.PI);
      lead = 0.42 + 0.1 * Math.cos(t * TAU);
    }
    if (m?.type === 'cut') {
      side = 0.55 * m.sign * Math.sin(t * TAU - Math.PI);
      lead = 0.59;
    }
    if (m?.type === 'push') {
      lead += 1.18 * Math.sin(t * Math.PI);
      side = m.startSide * 0.24;
    }
    if (m) {
      const w = Math.sin(Math.PI * t);
      switch (m.type) {
        case 'sole':
          lead = 0.4 + 0.04 * Math.sin(2 * TAU * t);
          side = 0.15 * m.sign * Math.sin(TAU * t);
          break;
        case 'vcut':
          lead = 0.57 - 0.62 * (1 - Math.abs(2 * t - 1));
          side = 0.46 * m.sign * (2 * t - 1);
          break;
        case 'croqueta':
          side = 0.46 * m.sign * Math.tanh(8 * (t - 0.5));
          lead = 0.48 + 0.09 * w;
          break;
        case 'reverse':
          side = -0.54 * m.sign * Math.sin(TAU * t);
          lead = 0.62 + 0.12 * w;
          break;
        case 'heel':
          lead = 0.51 - 0.62 * Math.sin(Math.PI * clamp(t / 0.44)) + 0.84 * Math.sin(Math.PI * clamp((t - 0.32) / 0.68));
          side = m.sign * 0.12;
          break;
        case 'chop':
          lead = 0.66 - 0.77 * Math.sin(Math.PI * clamp((t - 0.18) / 0.82));
          side = 0.52 * m.sign * Math.tanh(9 * (t - 0.53));
          break;
        case 'roll':
          side = 0.49 * m.sign * Math.cos(Math.PI * t);
          lead = 0.42;
          break;
        case 'drag':
          side = 0.18 * m.sign;
          lead = 0.54 - 0.77 * w;
          break;
        case 'scissor':
          side = 0.22 * m.sign * Math.sin(TAU * t);
          lead = 0.48;
          break;
        case 'elastic':
          side = 0.55 * m.sign * Math.sin(TAU * t);
          lead = 0.68 + 0.17 * w;
          break;
        case 'spin':
          side = 0.41 * m.sign * Math.sin(TAU * t);
          lead = 0.48 * Math.cos(TAU * t);
          break;
        case 'dash':
          side = 0.65 * m.sign * w;
          lead += 0.83 * w;
          break;
      }
    }
    if (['rainbow', 'scoop', 'hop'].includes(m?.type)) {
      if (m.t >= TUNE.skills.windupPhase) {
        this.flick(o, m);
        return;
      }
      side = 0.045;
      lead = m.type === 'rainbow' ? -0.15 : m.type === 'hop' ? 0.17 : 0.42;
    }
    if (o.evade > 0 && m) {
      side = m.sign * 0.54;
      lead = 0.54;
    }
    if (o.keeper) {
      side = 0;
      lead = 0.3;
    }
    o.recoverTouch = Math.max(0, (o.recoverTouch || 0) - dt);
    const knock = Math.sin(Math.PI * o.recoverTouch / TUNE.feedback.touchTime) * TUNE.feedback.touchKick;
    const tx = o.x + s * lead + c * side + (o.touchX || 0) * knock;
    const tz = o.z + c * lead - s * side + (o.touchZ || 0) * knock;
    // Damped close control with periodic touches. A sprint leaves the ball further exposed.
    const agility = ['rainbow', 'scoop', 'hop'].includes(m?.type)
      ? TUNE.touch.skillResponse
      : (o.fast ? TUNE.touch.sprintResponse : TUNE.touch.jogResponse) * o.stats.closeControl;
    const vx = clamp(o.vx + (tx - b.x) * agility, -TUNE.touch.speedCap, TUNE.touch.speedCap),
      vz = clamp(o.vz + (tz - b.z) * agility, -TUNE.touch.speedCap, TUNE.touch.speedCap);
    const a = 1 - Math.exp(-dt * TUNE.touch.smoothing);
    b.vx = lerp(b.vx, vx, a);
    b.vz = lerp(b.vz, vz, a);
    b.x += dt * b.vx;
    b.z += dt * b.vz;
    if (!o.keeper && (!this.practice || Math.abs(b.z) >= L - 0.24)) {
      if (this.frameHit()) { this.owner = null; b.lock = 0.18; return; }
      if (this.checkBoundary()) return;
    } else {
      b.x = clamp(b.x, -W + BALL, W - BALL);
      b.z = clamp(b.z, -L + BALL, L - BALL);
    }
    b.spin += (length2(b.vx, b.vz) * dt) / BALL;
    if (o.jumpY) b.y = o.jumpY + (o.keeper ? 0.90 : TUNE.aerial.footHeight);
    else b.y = lerp(b.y, BALL + (o.keeper ? 0.79 : TUNE.touch.bounce * o.run * Math.abs(Math.sin(phase))), a);
    if (
      o === this.me && !o.keeper &&
      o.run > 0.6 &&
      Math.abs(Math.cos(phase)) < dt * 10 &&
      this.time - (this.tap || 0) > 0.21
    ) {
      this.audio('dribble');
      this.tap = this.time;
    }
    if (!o.keeper) {
      for (const p of this.players) {
        if (p.team === o.team || p.jumpY || p.stun || p.move || o.inv > 0 || b.y > 0.68) continue;
        if (p.keeper && dist(p, b) < (p.dive > 0.08 ? TUNE.saves.feetDive : TUNE.saves.feetStanding) * p.stats.saves) {
          this.take(p);
          this.notice('Saved');
          break;
        }
        if (!p.keeper && dist(o, b) > TUNE.touch.looseTouch && dist(p, b) < TUNE.touch.stealRadius && p.cool <= 0 && m?.type !== 'rainbow') {
          this.take(p);
          this.audio('dribble');
          break;
        }
      }
    }
  }
  // ── Aerial challenges ──
  // The controller picks a takeoff time, never a height or a result.
  jump(p) {
    if (p.jumpRest || p.jumpY || p.jumpV || p.move || p.stun || p.dive || p.kick) return false;
    p.jumpV = Math.sqrt(2 * TUNE.aerial.gravity * jumpHeight(p));
    return true;
  }
  // AI outfield players stay on their feet for normal receptions. Leave
  // goalkeepers on their regular catch/dive logic and human jumps on input.
  aiJump(p) {
    const b = this.ball, f = this.shot, bit = 1 << p.team;
    if (!f || f.kind === 'rainbow' || (f.aerialDecided & bit) || p.keeper ||
        p.jumpY || p.jumpV || p.jumpRest || p.stun || p.move || p.dive || p.kick ||
        this.flagged?.has(p) || this.firstTouch?.taker === p || (p === this.last && b.lock) ||
        (b.y < 1 && b.vy < 2)) return;
    const defending = f.team !== p.team, pass = f.kind === 'pass';
    // Never redirect a teammate's shot. Only the intended receiver of a
    // corner or a lofted cross from the wing may try a headed finish.
    if (!defending && !(pass && f.receiver === p && (f.cross || f.wideCross))) return;
    const peak = Math.sqrt(2 * jumpHeight(p) / TUNE.aerial.gravity);
    if (dist(p,b) > (Math.hypot(b.vx,b.vz) + Math.hypot(p.vx,p.vz)) * peak + TUNE.aerial.aiRadius) return;
    const route = this.readFlight(), dir = face(p.team);
    const block = route.goalThreat === p.team;
    if (!pass && !block) return;
    if (!defending && route.goalThreat !== -1) return;
    for (const point of route.samples) {
      const t = point.t - (this.time - route.at);
      if (t < TUNE.aerial.aiLead) continue;
      if (t > peak + 0.04) break;
      const height = TUNE.aerial.gravity * t * (peak - 0.5 * t);
      if (Math.abs(point.y - height - TUNE.aerial.headHeight) > TUNE.aerial.headWindow ||
          Math.hypot(p.x + p.vx*t - point.x, p.z + p.vz*t - point.z) > TUNE.aerial.aiRadius ||
          Math.abs(point.z) >= L || Math.abs(point.x) >= W) continue;
      let chance;
      if (block) chance = TUNE.aerial.aiGoalBlock;
      else if (defending) {
        const box = goalBoxes();
        const inside = L + dir * point.z <= box.boxD && Math.abs(point.x) <= box.boxW;
        chance = inside ? TUNE.aerial.aiBoxClear : TUNE.aerial.aiIntercept;
      } else {
        if (Math.hypot(point.x, dir * L - point.z) > TUNE.aerial.aiFinishRange) continue;
        chance = TUNE.aerial.aiFinish;
      }
      // Store the decision on this flight. A declined jump must not be
      // rerolled every 10 ms or by each teammate in the same crowd.
      f.aerialDecided = (f.aerialDecided || 0) | bit;
      if (Math.random() < chance) this.jump(p);
      return;
    }
  }
  // Sweep the ball through each player's two contact zones. Intersect
  // the horizontal and vertical time intervals so a fast vertical drop or
  // cross cannot skip a boot or register through the chest between ticks.
  aerialTouch(x, y, z, speed, dt) {
    const b = this.ball, dx = b.x - x, dy = b.y - y, dz = b.z - z;
    const span = dx*dx + dz*dz;
    let winner = null, head = false, earliest = Infinity, best = Infinity;
    for (const p of this.players) {
      if (p.jumpY < TUNE.aerial.minContact || p.stun || (p === this.last && b.lock > 0)) continue;
      const ox = x - p.x, oz = z - p.z;
      const previous = Math.max(0, p.jumpY - dt * (p.jumpV + 0.5 * dt * TUNE.aerial.gravity));
      const rise = dy - (p.jumpY - previous);
      const boost = trait(p,'trap') ? TUNE.aerial.trapReach : 1;
      const offset = ox*ox + oz*oz, dot = ox*dx + oz*dz;
      for (let zone = 0; zone < 2; zone++) {
        const radius = zone ? TUNE.aerial.footRadius * boost : TUNE.aerial.headRadius;
        const tolerance = zone ? TUNE.aerial.footWindow * boost : TUNE.aerial.headWindow;
        const h = y - previous - (zone ? TUNE.aerial.footHeight : TUNE.aerial.headHeight);
        let enter = 0, exit = 1;
        if (Math.abs(rise) < 1e-9) {
          if (Math.abs(h) > tolerance) continue;
        } else {
          const t = -h/rise, spread = tolerance/Math.abs(rise);
          enter = Math.max(enter,t-spread);
          exit = Math.min(exit,t+spread);
        }
        if (enter > exit) continue;
        if (span < 1e-9) {
          if (offset > radius*radius) continue;
        } else {
          const disc = dot*dot - span*(offset-radius*radius);
          if (disc < 0) continue;
          const root = Math.sqrt(disc);
          enter = Math.max(enter, (-dot-root)/span);
          exit = Math.min(exit, (-dot+root)/span);
        }
        if (enter > exit || enter > earliest || (enter === earliest && offset >= best)) continue;
        earliest = enter;
        best = offset;
        winner = p;
        head = !zone;
      }
    }
    if (!winner) return false;
    b.x = x + earliest*dx;
    b.y = y + earliest*dy;
    b.z = z + earliest*dz;
    const p = winner, pad = this.me === p ? this : this.red?.me === p ? this.red : null;
    if (this.illegalTouch(p)) return true;
    if (!head) {
      this.take(p);
      p.recoverTouch = 0;
      if (!this.restart) b.y = p.jumpY + TUNE.aerial.footHeight;
      pad?.notice('Air trap', LIME);
      this.audio('dribble');
      return true;
    }
    // A deliberate header starts a fresh flight at head height, with a new
    // offside line. The incoming kick's timing multiplier does not carry over.
    const yaw = pad ? pad.view.aim().yaw : Math.atan2(-p.x, face(p.team) * L - p.z);
    const pace = Math.min(TUNE.aerial.headerLimit, TUNE.aerial.headerBase + speed * TUNE.aerial.headerCarry);
    const boost = trait(p,'header') ? TUNE.aerial.headerBoost : 1;
    pad?.clearInput();
    this.launch(p, { header: true, yaw, speed: pace * boost, limit: TUNE.aerial.headerLimit * boost,
      lift: TUNE.aerial.headerLift, curl: 0, placed: true });
    p.nod = TUNE.aerial.nodTime;
    this.ballRead = null;
    this.ruleNotice('Header · ' + p.name, p.team ? '#ffb8a9' : LIME, 0.7);
    return true;
  }
  // Sweep the ball center against each post and bar expanded by the ball
  // radius. Even a top-power shot cannot skip the frame in one 10 ms step.
  // ── Posts and live ball ──
  // Frame collisions, flight, saves, deflections and receiving resolve here. Check a near-post
  // rebound before changing the catch threshold.
  frameHit(x0 = this.ball.x, y0 = this.ball.y, z0 = this.ball.z) {
    const b = this.ball, radius = BALL + TUNE.rules.frameRadius;
    if (Math.abs(Math.abs(b.z) - L) > radius + Math.abs(b.z - z0)) return false;
    const dir = Math.sign(b.z), z = z0 - dir * L, dz = b.z - z0;
    let hit = null;
    for (const bar of [false, true]) {
      const axis = bar ? BAR : Math.sign(b.x || x0 || 1) * POST;
      const u = (bar ? y0 : x0) - axis, du = bar ? b.y - y0 : b.x - x0;
      const aa = du * du + dz * dz, bb = u * du + z * dz;
      const cc = u * u + z * z - radius * radius, disc = bb * bb - aa * cc;
      if (disc < 0 || (cc > 0 && aa < 1e-12)) continue;
      const t = cc <= 0 ? 0 : (-bb - Math.sqrt(disc)) / aa;
      if (t < 0 || t > 1 || (hit && t >= hit.t)) continue;
      const x = lerp(x0, b.x, t), y = lerp(y0, b.y, t);
      if (bar ? Math.abs(x) > POST + TUNE.rules.frameRadius : y > BAR + TUNE.rules.frameRadius) continue;
      const len = Math.hypot(u + t * du, z + t * dz);
      const nu = len ? (u + t * du) / len : 0, nz = len ? (z + t * dz) / len : -dir;
      const dot = nu * (bar ? b.vy : b.vx) + nz * b.vz;
      if (dot >= 0 && aa > 0) continue;
      hit = { t, x, y, bar, axis, nu, nz };
    }
    if (!hit) return false;
    endShotFlight(b);
    const { x, y, bar, axis, nu, nz } = hit;
    const dot = nu * (bar ? b.vy : b.vx) + nz * b.vz;
    b.z = dir * L + nz * (radius + 0.004);
    b.x = bar ? x : axis + nu * (radius + 0.004);
    b.y = bar ? axis + nu * (radius + 0.004) : y;
    // Lose more speed normal to the aluminium than along its tangent.
    b.vx = TUNE.rules.frameRetention * b.vx - (bar ? 0 : TUNE.rules.frameImpulse * dot * nu);
    b.vy = TUNE.rules.frameRetention * b.vy - (bar ? TUNE.rules.frameImpulse * dot * nu : 0);
    b.vz = TUNE.rules.frameRetention * b.vz - TUNE.rules.frameImpulse * dot * nz;
    b.curl *= TUNE.rules.frameSpin;
    this.shot = this.ballRead = null;
    this.audio('post');
    if (typeof StadiumAudio !== 'undefined') StadiumAudio.event('post',this);
    this.ruleNotice(bar ? 'Crossbar' : 'Off the post');
    return true;
  }
  // Attached balls follow touches. Loose balls use gravity, drag and
  // collision checks before any teammate can take possession.
  updateBall(dt) {
    const b = this.ball,
      f = this.shot;
    b.lock = Math.max(0, b.lock - dt);
    if (this.owner) {
      this.dribble(this.owner, dt);
      return;
    }
    const px = b.x, py = b.y, pz = b.z;
    const impact = integrate(b, dt);
    if (impact > 3) this.audio('dribble');
    // Keep handling difficulty and deflection power tied to the green shot.
    const speed = length2(b.vx, b.vz) / (b.flight?.rate ?? 1);
    if (f) {
      f.age += dt;
      if (f.target && (impact > TUNE.ball.bounceThreshold || (dist(f.target, b) < 0.25 && b.y < BALL + 0.08))) f.target = null;
      if (f.kind === 'rainbow' && b.y > TUNE.skills.clearHeight && !f.beat) {
        // Only a flick that actually clears an opponent forces them to turn back.
        const marker = this.closest(1 - f.team, b);
        if (marker && dist(marker, b) < TUNE.skills.markerRange) {
          marker.stun = trait(f.player, 'dribbler') ? TUNE.traits.rainbowStun : TUNE.skills.rainbowStun;
          marker.stagger = 0.37;
          marker.move = null;
          marker.press = 0;
          marker.cool = Math.max(marker.cool, 0.83);
          f.beat = true;
          this.careerEvent?.('dribbles',f.player);
          this.notice('Over the top', LIME, 0.8);
          this.audio('dash');
        }
      }
      const color = f.perfect ? PERFECT_GOLD : f.team
        ? RED
        : f.drive
          ? POWER
          : f.timed
            ? LIME
            : f.kind === 'kick' || f.kind === 'pass'
              ? '#54ffdb'
              : BLUE;
      if ((speed > TUNE.feedback.trailSpeed || f.kind === 'rainbow') && f.age < TUNE.feedback.trailTime)
        this.trail.push({
          x: b.x,
          y: b.y,
          z: b.z,
          life: f.timed || f.kind === 'rainbow' ? TUNE.feedback.flowTrail : TUNE.feedback.normalTrail,
          color: f.kind === 'rainbow' ? '#66ffdb' : color,
          strong: f.kind === 'shot',
        });
      if (speed < 2 || f.age > 3.5) this.shot = null;
    }
    if (this.frameHit(px, py, pz)) return;
    if (this.checkBoundary() || this.challenged()) return;
    if (this.aerialTouch(px, py, pz, speed, dt)) return;
    for (const p of this.players) {
      if (p.jumpY || p.jumpV) continue;
      if (p.stun || (p === this.last && b.lock > 0) || p.move?.type === 'slide') continue;
      const d = dist(p, b);
      if (p.keeper) {
        // A late dive needs time to extend. Match glove coverage to the pose
        // and let the hands come back in during the landing.
        const extension = clamp(Math.min((TUNE.saves.diveTime - p.dive) / TUNE.saves.extendTime, p.dive / TUNE.saves.retractTime));
        const manual = p === this.me || p === this.red?.me;
        const read = manual ? 1 : (p.team || this.multiplayer ? this.ai.reach : LEVELS[1].reach);
        const reach = lerp(TUNE.saves.standing, trait(p, 'diver') ? TUNE.saves.diver : TUNE.saves.diving, extension) *
          Math.sqrt(read) * Math.min(TUNE.saves.skillCap, p.stats.saves);
        // Only an extended dive reaches the upper corners. Keep a physical
        // body block for hard shots that arrive before the keeper can react.
        const height = TUNE.saves.height + (p.stats.saves - 1) * TUNE.saves.heightSkill + TUNE.saves.diveHeight * extension;
        const coverage = !manual && p.wait > 0 && speed > TUNE.saves.reflexSpeed ? Math.min(TUNE.saves.reflexRadius, reach) : reach;
        if (d < coverage && b.y < height) {
          if (this.illegalTouch(p)) return;
          // Glancing or powerful hits spill sideways instead of sticking
          // to a glove. A parry is a deflection and preserves offside.
          const difficulty = speed * (0.72 + 0.51 * Math.abs(p.x - b.x) / reach + 0.09 * b.y);
          if (difficulty > TUNE.saves.catchLimit * p.stats.saves && b.vz * face(p.team) < -1) {
            endShotFlight(b);
            const side = Math.sign(b.x - p.x) || Math.sign(b.vx) || 1;
            b.vx = side * Math.min(15, TUNE.saves.parrySide * speed);
            b.vz = face(p.team) * Math.min(12, TUNE.saves.parryForward * speed);
            b.vy = Math.min(6, Math.max(2.4, Math.abs(b.vy) * 0.43));
            b.lock = TUNE.saves.parryLock;
            b.curl *= -0.22;
            b.fadeAt = 0;
            this.last = p;
            this.side = p.team;
            this.shot = this.firstTouch = this.ballRead = null;
            if (f?.kind === 'shot') this.careerEvent?.('saves',p);
            this.ruleNotice('Parried', LIME);
            this.burstFX(b, 'white', 8);
            this.audio('tackle');
            if (this.practice) {
              this.trainingSaves++;
              if (this.gkDrill) this.restart = { practice:true, time:TUNE.training.parryReset };
            }
            return;
          }
          this.take(p);
          this.notice('Saved', p.team ? '#ffaea2' : BLUE);
          this.audio('tackle');
          this.burstFX(b, 'white', 11);
          return;
        }
      } else {
        if (f?.kind === 'rainbow' && b.vy > 0 && f.age < 0.55) continue;
        const receiving = f?.kind === 'pass' && f.team === p.team;
        const touch = receiving ? p.stats.receive : 1;
        const quick = speed > TUNE.receiving.hardBall * touch && p !== f?.receiver && p !== f?.partner,
          range = quick
            ? TUNE.receiving.deflectRange * p.stats.read
            : (speed > TUNE.receiving.quickBall ? TUNE.receiving.quickRange : TUNE.receiving.normalRange) * (receiving ? touch : p.stats.read);
        if (d > range || b.y > (quick ? TUNE.receiving.deflectHeight : Math.min(TUNE.receiving.maxHeight, TUNE.receiving.touchHeight * touch))) continue;
        if (quick && !(p === this.me && this.charge >= 0) && !(p === this.red?.me && this.red.charge >= 0)) {
          const n = norm(b.x - p.x, b.z - p.z);
          if (b.vx * n.x + b.vz * n.z >= 0) continue;
          if (this.illegalTouch(p)) return;
          endShotFlight(b);
          const dot = b.vx * n.x + b.vz * n.z;
          this.firstTouch = null; // An involuntary block does not reset offside.
          if (this.flagged && this.flagged.values().next().value.team === p.team) this.recordPlay(p);
          b.vx = (b.vx - 1.45 * dot * n.x) * TUNE.receiving.retainedSpeed;
          b.vz = (b.vz - 1.45 * dot * n.z) * TUNE.receiving.retainedSpeed;
          b.vy = Math.max(TUNE.receiving.popUp, Math.abs(b.vy) * 0.54);
          this.last = p;
          this.side = p.team;
          b.lock = TUNE.receiving.lockout;
          this.shot = null;
          if (f?.kind === 'shot') this.careerEvent?.('blocks',p);
          this.notice('Blocked');
          this.audio('tackle');
          return;
        }
        this.take(p);
        this.audio('dribble');
        return;
      }
    }
    if (this.practice && speed < 0.65 && (this.gkDrill || dist(this.me, b) > 8)) {
      this.restart = { practice: true, time: TUNE.training.slowReset };
      this.notice('Resetting', BLUE, 0.7);
    }
  }
}
