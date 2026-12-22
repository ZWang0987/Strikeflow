'use strict';
// ── MATCH NETWORKING   /   Shared message format ──
// Gameplay settings live in tuning.js. The fields here must agree between host and guest. Test
// with both seats after any protocol change.
// Multiplayer protocol. The host owns the world, both lineups and all timers.
// The remote player can only pick existing shirt numbers and send input edges.
// No received object is copied wholesale onto a game object or into storage.
const DUEL_KEYS = [
  'up',
  'left',
  'down',
  'right',
  'sprint',
  'shoot',
  'pass',
  'curlL',
  'curlR',
  'mode',
  'dribble',
  'tackle',
  'jump',
  'swap',
  'keeper',
  'plan',
  'lock',
];
const validNumber = (v, max = 100000) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
function checkWire(ok) {
  if (!ok) throw Error('Invalid game message');
}
// ── Roster checks ──
// Use only valid selections from the host roster. Validate the formation and duplicate numbers
// before applying a team.
function roomRoster(list) {
  checkWire(Array.isArray(list) && list.length <= 99);
  const clean = list.map(upgradeProfile);
  checkWire(clean.every((p) => validProfile(p) && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(p.name)));
  checkWire(new Set(clean.map((p) => p.num)).size === clean.length);
  return clean;
}
function readTeam(pick, size, pool) {
  checkWire(pick && Array.isArray(pick.numbers) && pick.numbers.length === size);
  checkWire(
    size === 11 ? typeof pick.shape === 'string' && Object.hasOwn(TACTICS, pick.shape) : pick.shape === null
  );
  const plan = pick.plan === undefined ? 'balanced' : pick.plan;
  checkWire(PLAN_KEYS.includes(plan) && (size > 1 || plan === 'balanced'));
  const used = new Set();
  const squad = pick.numbers.map((n) => {
    if (n === null) return null;
    const p = pool.find((p) => p.num === n);
    checkWire(p && !used.has(n));
    used.add(n);
    return p;
  });
  return { squad, shape: pick.shape, plan };
}
// A red controller uses the same Match methods as the blue controller. Only
// controller fields are private. All possession and collision state is shared.
function addOpponent(g) {
  const held = new Set(),
    aim = { yaw: Math.PI, lift: 0.167 };
  const local = {
    authority: g,
    me: g.field[1][0],
    keys: { held, has: (k) => held.has(k) },
    view: { aim: () => aim },
    noticeTime: 0,
    lastEvent: '',
    noticeColor: 'white',
    modeFlash: 0,
    powerMode: false,
    playerLock: false,
    curveSide: 0,
    switchId: -1,
    charge: -1,
    passHeld: -1,
    passStart: null,
    passLock: null,
    charged: false,
    tapMove: null,
    kickLabel: '',
    kickColor: BLUE,
    kickMark: 0,
    kickTime: 0,
    shotAt: 0,
  };
  const red = new Proxy(g, {
    get(obj, k, receiver) {
      return Object.hasOwn(local, k) ? local[k] : Reflect.get(obj, k, receiver);
    },
    set(obj, k, val) {
      if (Object.hasOwn(local, k)) local[k] = val;
      else obj[k] = val;
      return true;
    },
  });
  g.red = red;
  return red;
}
// ── Remote actions ──
// Check the action, team and current restart before consuming input. The host decides whether
// the requested action is legal.
function guestInput(g, packet, now) {
  const { key, down, yaw, lift } = packet,
    red = g.red;
  checkWire(red && validNumber(yaw, Math.PI + 0.001) && validNumber(lift, 0.63) && lift >= 0);
  // Taker requests are one-shot messages, never held inputs. Do not let a
  // delayed request from the previous kick change this kick or the camera.
  if (key === 'taker') {
    checkWire(down === true && Number.isSafeInteger(packet.pieceId) && packet.pieceId > 0 &&
      Number.isInteger(packet.slot) && packet.slot >= -1 && packet.slot < g.field[1].length);
    return red.chooseTaker(packet.slot,packet.pieceId);
  }
  if (packet.receiver !== undefined) {
    const i=packet.receiver;
    checkWire(key==='pass' && down===true && Number.isInteger(i) && g.players[i]?.team===1);
  }
  if (packet.lead !== undefined) {
    const l=packet.lead;
    checkWire(key==='pass' && down===false && Array.isArray(l) && l.length===5 &&
      Number.isInteger(l[0]) && Number.isInteger(l[1]) && g.players[l[0]]?.team===1 &&
      g.players[l[1]]?.team===1 && validNumber(l[2],32) && validNumber(l[3],32) && [-1,0,1].includes(l[4]));
  }
  const target = red.view.aim();
  target.yaw = yaw;
  target.lift = lift;
  if (key === null) return;
  checkWire(DUEL_KEYS.includes(key) && typeof down === 'boolean');
  const held = red.keys.held;
  if (held.has(key) === down) return;
  if (down) {
    held.add(key);
    if (key === 'shoot') red.shotAt = now;
    if (key === 'swap') {
      // Aim is projected on the guest screen. Validate the shirt and team
      // against the authoritative lineup and ignore a stale selection.
      checkWire(Number.isInteger(packet.target) && packet.target >= -1 && packet.target < g.players.length);
      const q = g.players[packet.target];
      checkWire(!q || q.team === 1);
      if (g.setPiece || packet.from !== red.me.id) return;
      red.press(key, now, packet.target);
    } else {
      red.press(key, now);
      // Honor a guest's visible choice only if it is a legal option from
      // the authoritative position, at the received camera bearing.
      if (packet.receiver !== undefined && red.passHeld>=0 && red.passLock?.q.id!==packet.receiver) {
        const original=red.passLock;
        red.passLock=null;
        red.lockPass(g.players[packet.receiver]);
        if (!red.passLock) red.passLock=original;
      }
    }
  } else {
    held.delete(key);
    if (key === 'shoot' && red.charge >= 0) red.charge = clamp((now - red.shotAt) / 1000, 0, 5);
    if (packet.lead && red.passLock) {
      const [from,receiver,x,z,height]=packet.lead;
      if (red.me.id===from && red.passLock.q.id===receiver) red.setLead(x,z,height);
    }
    red.release(key, now);
  }
}
// Compact, version-specific numeric rows. No profile data in frame updates.
// ── Snapshot layout ──
// Each field name has an array position. Keep writer, validator and reader synchronized if
// changing the order.
const playerFields = [
  'x',
  'z',
  'vx',
  'vz',
  'yaw',
  'step',
  'run',
  'stun',
  'stagger',
  'kick',
  'dive',
  'diveDir',
  'evade',
  'dash',
  'inv',
  'cool',
  'slideRest',
  'energy',
  'touchSide',
  'strikeSide',
  'hold',
  'receivedAt',
  'jumpY', 'jumpV', 'jumpRest', 'nod',
];
const ballFields = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'spin', 'curl'];
const frameFields = ['time', 'clock', 'scoreTime', 'flow', 'scored', 'side'];
const moveTypes = [...Object.keys(MOVES), 'slide', 'poke'];
const rowOf = (obj, keys) => keys.map((k) => Math.round((obj[k] ?? 0) * 1000) / 1000);
function applyRow(obj, keys, row) {
  checkWire(Array.isArray(row) && row.length === keys.length && row.every((x) => validNumber(x)));
  for (let i = 0; i < keys.length; i++) obj[keys[i]] = row[i];
}
function snapshot(g, seq) {
  const red = g.red;
  const a = g.setPiece || g.penaltyFlight;
  return {
    phase: g.phase,
    stoppage: g.restart ? [g.restart.kind, g.restart.team, g.restart.time] : null,
    piece: a ? [a.kind, a.team, a.taker.id, a.keeper.id, a.yaw, a.id, Math.max(0, a.time), !!g.penaltyFlight] : null,
    pens: g.pens ? [...g.pens.goals, ...g.pens.taken, g.pens.team, g.pens.result, ...g.pens.used, ...g.pens.last] : null,
    goalKick: g.goalKickTaker?.id ?? -1,
    t: 'frame',
    seq,
    core: rowOf(g, frameFields),
    score: g.score.slice(),
    flags: [g.wait, g.done, !!g.restart, !!g.driveFinish],
    me: red.me.id,
    plan: g.plans[1],
    curve: red.curveSide,
    locked: red.playerLock,
    owner: g.owner?.id ?? -1,
    last: g.last?.id ?? -1,
    feedback: [red.lastEvent, red.noticeTime, red.modeFlash],
    release: red.kickTime > 0 ? red.kickLabel : '',
    target:
      g.shot?.target && g.shot.team === 1
        ? [g.shot.target.x, g.shot.target.z, g.shot.target.spread, !!g.shot.target.late]
        : null,
    pad: [red.charge, red.passHeld, red.powerMode, !!red.tapMove, red.kickTime, red.kickMark],
    ball: rowOf(g.ball, ballFields),
    shot: g.shot ? [g.shot.kind, g.shot.age, !!g.shot.drive, !!g.shot.timed, g.shot.team, !!g.shot.perfect] : null,
    players: g.players.map((p) => [
      rowOf(p, playerFields),
      !!p.fast,
      !!p.tired,
      p.move ? [moveTypes.indexOf(p.move.type), p.move.t, p.move.dur, p.move.sign, p.move.startSide, +!!p.move.windup] : null,
    ]),
  };
}
// ── Receiving frames ──
// Validate the entire incoming frame before replacing state. Keep bounds in sync with the
// simulation.
function receiveFrame(g, f) {
  checkWire(Number.isSafeInteger(f.seq) && f.seq > 0);
  if (f.seq <= (g.seq || 0)) return;
  const player = (id) => {
    checkWire(Number.isInteger(id) && id >= -1 && id < g.players.length);
    return g.players[id] || null;
  };
  const previousPhase = g.phase;
  checkWire(['regular', 'et1', 'et2', 'shootout'].includes(f.phase));
  g.phase = f.phase;
  const a = f.piece;
  g.setPiece = g.penaltyFlight = null;
  g.goalKickTaker = player(f.goalKick);
  if (a !== null) {
    checkWire(Array.isArray(a) && a.length === 8 && typeof a[0] === 'string' &&
      Object.hasOwn(RESTART_NAMES, a[0]) && [0, 1].includes(a[1]) &&
      player(a[2])?.team === a[1] && player(a[3])?.team === 1 - a[1] &&
      validNumber(a[4], Math.PI + 0.01) && Number.isSafeInteger(a[5]) && a[5] > 0 &&
      validNumber(a[6], Math.max(60, TUNE.restarts.freeTime, TUNE.restarts.playerTime)) && a[6] >= 0 && typeof a[7] === 'boolean' && (!a[7] || a[0] === 'penalty'));
    const piece = { kind: a[0], team: a[1], taker: player(a[2]), keeper: player(a[3]), yaw: a[4], id: a[5], time: a[6] };
    if (a[7]) g.penaltyFlight = piece;
    else g.setPiece = piece;
  }
  const ps = f.pens;
  checkWire((ps !== null) === (g.phase === 'shootout'));
  g.pens = null;
  if (ps !== null) {
    checkWire(Array.isArray(ps) && ps.length === 10 &&
      ps.slice(0, 4).every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000) &&
      ps[0] <= ps[2] && ps[1] <= ps[3] && Math.abs(ps[2] - ps[3]) <= 1 &&
      [0, 1].includes(ps[4]) && ['', 'Goal', 'Saved', 'Miss', 'Woodwork'].includes(ps[5]));
    for (let side=0;side<2;side++) {
      const count=g.field[side].length, mask=ps[6+side], last=ps[8+side];
      checkWire(Number.isInteger(mask) && mask >= 0 && mask < (1 << count) &&
        Number.isInteger(last) && last >= -1 && last < count);
    }
    g.pens = { goals: ps.slice(0, 2), taken: ps.slice(2, 4), team: ps[4], result: ps[5],
      used: ps.slice(6,8), last: ps.slice(8,10) };
  }
  const me = player(f.me);
  checkWire(me?.team === 1 && (!me.keeper || g.manualKeeper));
  checkWire(PLAN_KEYS.includes(f.plan) && (g.size > 1 || f.plan === 'balanced'));
  g.plans[1] = f.plan;
  checkWire(Array.isArray(f.flags) && f.flags.length === 4 && f.flags.every((x) => typeof x === 'boolean'));
  checkWire(
    Array.isArray(f.score) &&
      f.score.length === 2 &&
      f.score.every((x) => Number.isInteger(x) && x >= 0 && x < 1000)
  );
  checkWire(Array.isArray(f.players) && f.players.length === g.players.length);
  checkWire(Array.isArray(f.pad) && f.pad.length === 6 && [0, 1, 4, 5].every((i) => validNumber(f.pad[i])));
  const past = g.seq,
    oldScore = g.scoreTime,
    oldShot = g.shot;
  checkWire(
    Array.isArray(f.feedback) &&
      typeof f.feedback[0] === 'string' &&
      f.feedback[0].length < 80 &&
      validNumber(f.feedback[1], 5) &&
      validNumber(f.feedback[2], 1)
  );
  [g.lastEvent, g.noticeTime, g.modeFlash] = f.feedback;
  g.noticeColor = LIME;
  g.seq = f.seq;
  checkWire([-1, 0, 1].includes(f.curve) && typeof f.locked === 'boolean');
  if (g.me !== me) g.switchId = -1;
  g.me = me;
  g.curveSide = f.curve;
  g.playerLock = f.locked;
  g.owner = player(f.owner);
  g.last = player(f.last);
  applyRow(g, frameFields, f.core);
  applyRow(g.ball, ballFields, f.ball);
  checkWire(
    g.clock >= 0 &&
      g.clock <= g.duration &&
      g.time >= 0 &&
      [0, 1].includes(g.scored) &&
      [0, 1].includes(g.side)
  );
  g.score = f.score;
  [g.wait, g.done, g.restart, g.driveFinish] = f.flags;
  if (g.restart) {
    const r = f.stoppage;
    checkWire(Array.isArray(r) && r.length === 3 && typeof r[0] === 'string' &&
      (r[0] === 'extraTime' || Object.hasOwn(RESTART_NAMES, r[0])) &&
      [0,1].includes(r[1]) && validNumber(r[2], 600) && r[2] >= 0);
    g.restart = { kind:r[0], team:r[1], time:r[2] };
  }
  if (g.done) {
    const result = g.pens?.goals || g.score;
    g.winner = Number(result[1] > result[0]);
  }
  const [charge, passing, power, tap, time, mark] = f.pad;
  if (power !== g.powerMode) g.audio(power ? 'driveOn' : 'tap');
  if (!g.previewShotLocally) {
    if (charge >= 0 && g.charge < 0) g.audio('charge');
    if (charge >= g.shooting.early && g.charge < g.shooting.early) g.audio('ready');
    g.charge = charge;
  } else if (g.charge >= 0 && (g.restart || g.scoreTime || g.done || (g.owner && !g.control))) {
    g.clearInput();
  }
  if (!g.previewPassLocally) g.passHeld = passing;
  else if (g.passHeld >= 0 && (!g.control || g.restart || g.scoreTime || (g.passLock && g.passLock.from!==me)))
    g.clearInput();
  g.powerMode = !!power;
  g.tapMove = tap ? { player: me } : null;
  checkWire(['', 'EARLY', 'LATE', 'SWEET SPOT', 'PERFECT', 'SOFT TOUCH'].includes(f.release));
  g.kickLabel = f.release;
  g.kickColor = f.release === 'PERFECT' ? PERFECT_GOLD : f.release === 'LATE' ? '#ff6e68' : f.release === 'SWEET SPOT' ? LIME : BLUE;
  g.kickTime = time;
  g.kickMark = mark;
  for (let i = 0; i < g.players.length; i++) {
    const p = g.players[i],
      r = f.players[i];
    checkWire(Array.isArray(r) && r.length === 4);
    applyRow(p, playerFields, r[0]);
    checkWire(p.jumpY >= 0 && p.jumpY <= 10 && Math.abs(p.jumpV) <= 30 &&
      p.jumpRest >= 0 && p.jumpRest <= 60 && p.nod >= 0 && p.nod <= 10);
    p.fast = !!r[1];
    p.tired = !!r[2];
    p.move = null;
    const m = r[3];
    if (m) {
      checkWire(
        Array.isArray(m) &&
          m.length === 6 && (m[5] === 0 || m[5] === 1) &&
          m.every((x) => validNumber(x, 24)) &&
          Number.isInteger(m[0]) &&
          moveTypes[m[0]] &&
          m[2] > 0.01
      );
      p.move = { type: moveTypes[m[0]], t: m[1], dur: m[2], sign: m[3], startSide: m[4], windup: !!m[5] };
    }
  }
  g.shot = null;
  if (f.shot) {
    const s = f.shot;
    checkWire(
      Array.isArray(s) &&
        ['kick', 'shot', 'pass', 'rainbow'].includes(s[0]) &&
        validNumber(s[1], g.time + 1) &&
        s[1] >= 0 &&
        [0, 1].includes(s[4]) && (s[5] === undefined || typeof s[5] === 'boolean')
    );
    g.shot = { kind: s[0], age: s[1], drive: !!s[2], timed: !!s[3], team: s[4], perfect: !!s[5] };
    if (f.target) {
      const a = f.target;
      checkWire(Array.isArray(a) && a.length === 4 && a.slice(0, 3).every((x) => validNumber(x, 500)));
      g.shot.target = { x: a[0], z: a[1], spread: a[2], late: !!a[3] };
    }
    if (!oldShot || s[1] < oldShot.age) {
      g.audio(s[0] === 'pass' ? 'pass' : s[0] === 'rainbow' ? 'rainbow' : s[2] ? 'power' : 'shot');
      g.trail = [];
    }
    if (Math.hypot(g.ball.vx, g.ball.vz) > 2)
      g.trail.push({ ...g.ball, life: 0.27, color: s[5] ? PERFECT_GOLD : s[2] ? POWER : s[4] ? RED : BLUE, strong: s[3] });
    if (g.trail.length > 12) g.trail.shift();
  } else g.trail = [];
  if (!oldScore && g.scoreTime) {
    g.netImpact = { x:g.ball.x, y:g.ball.y, team:g.scored, at:g.time,
      strength:clamp(Math.abs(g.ball.vz)/26,0.34,1) };
    g.audio('goal');
    if (typeof StadiumAudio !== 'undefined') StadiumAudio.event('goal',g);
  }
  if (previousPhase !== g.phase && !g.pens) g.view.resetLook(g);
  else if (!past || (oldScore && !g.scoreTime)) g.view.snap(g);
  g.extrapolated = 0;
}
// Network jitter can deliver several snapshots in a single animation frame.
// Save the last displayed pose and ease small corrections toward the new
// authority. Restarts, long gaps and teleports should snap immediately.
// ── Guest presentation ──
// Interpolation affects visible smoothness and latency. Test direction changes and quick
// transfers as well as steady movement.
function presentFrame(g, f) {
  if (f.seq <= g.seq) return;
  const smooth = !!g.seq && !g.restart && !g.scoreTime && !g.wait;
  const actors = (g.displayActors ??= g.players.concat(g.ball));
  if (smooth)
    for (const p of actors) {
      p.screenX = p.x;
      p.screenZ = p.z;
      p.screenY = p.y;
      p.screenYaw = p.yaw;
      p.screenStep = p.step;
    }
  receiveFrame(g, f);
  for (const p of actors) {
    const close =
      smooth &&
      !g.done &&
      !g.restart &&
      !g.scoreTime &&
      !g.wait &&
      Math.hypot(p.screenX - p.x, p.screenZ - p.z) < (p === g.ball ? 2 : 1.3);
    p.cx = close ? p.x - p.screenX : 0;
    p.cz = close ? p.z - p.screenZ : 0;
    p.cy = close && p === g.ball && Math.abs(p.y - p.screenY) < 1 ? p.y - p.screenY : 0;
    p.turnDelta = p.stepDelta = 0;
    if (close && p !== g.ball && !p.kick && !p.move) {
      p.turnDelta = wrap(p.yaw - p.screenYaw);
      p.stepDelta = wrap(p.step - p.screenStep);
      p.yaw = p.screenYaw;
      p.step = p.screenStep;
    }
    if (close) {
      p.x = p.screenX;
      p.z = p.screenZ;
      if (p === g.ball) p.y -= p.cy;
    }
  }
}
// Smooth the display between authoritative updates. Never simulate a second
// score, tackle or ball collision. Stop extrapolation on a stalled connection.
function advanceGuest(g, dt) {
  const step = Math.min(dt, Math.max(0, 0.046 - (g.extrapolated || 0)));
  g.extrapolated = (g.extrapolated || 0) + step;
  if (!g.wait && !g.restart && !g.scoreTime && !g.done && !g.setPiece && !g.pens?.result) {
    const mix = 1 - Math.exp(-dt * 34);
    for (const p of (g.displayActors ??= g.players.concat(g.ball))) {
      p.x += p.vx * step + (p.cx || 0) * mix;
      p.z += p.vz * step + (p.cz || 0) * mix;
      if (p !== g.ball) {
        if (p.turnDelta) {
          p.yaw += p.turnDelta * mix;
          p.turnDelta *= 1 - mix;
        }
        if (p.stepDelta) {
          p.step += p.stepDelta * mix;
          p.stepDelta *= 1 - mix;
        }
        advanceJump(p, step);
        if (!p.move && !p.kick) p.step += step * strideRate(length2(p.vx, p.vz), g.owner === p);
        if (p.move) advanceMove(p.move, step);
        p.kick = Math.max(0, p.kick - step);
        p.dive = Math.max(0, p.dive - step);
        p.stagger = Math.max(0, p.stagger - step);
      }
      if (p.cx) p.cx *= 1 - mix;
      if (p.cz) p.cz *= 1 - mix;
    }
    g.ball.y = Math.max(BALL, g.ball.y + g.ball.vy * step + (g.ball.cy || 0) * mix);
    if (g.ball.cy) g.ball.cy *= 1 - mix;
    for (const p of g.trail) p.life = Math.max(0, p.life - step);
  }
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  g.modeFlash = Math.max(0, g.modeFlash - dt);
}
