'use strict';
// ── PLAYER POSE   /   Animation controls ──
// Adjust visible movement here. Timing, ball contact and player speed come from match.js.
// Compare the left and right foot on both teams.
// 3D skeleton. The simulation owns all timing. Mesh and camera updates are read-only.
// Coordinates use metres: +Y is up, +Z faces the attacker's direction.
function playerPose(p, g, cameraYaw) {
    const active = p === g.me, GK = !!p.keeper;
    // ── Body proportions ──
    // Girth changes visual thickness. The move fraction goes from 0 at entry to 1 at completion.
    const build = p.profile?.build || ['Lean','Athletic','Athletic','Power','Tall'][p.id % 5];
    const girth = build === 'Lean' ? 0.91 : build === 'Power' ? 1.12 : build === 'Tall' ? 0.98 : 1;
    const m = p.move,
      t = m ? clamp(m.t / m.dur) : 0,
      wave = Math.sin(PI * t),
      special = ['sole', 'vcut', 'croqueta', 'reverse', 'heel', 'chop'].includes(m?.type),
      spinYaw = m?.type === 'spin' ? m.sign * TAU * t
        : m?.type === 'chop' ? -m.sign * 0.88 * wave
        : m?.type === 'vcut' ? -m.sign * 0.55 * Math.sin(TAU * t) : 0;
    // Smooth entry into the tackle, a long low glide and a planted recovery.
    const ease = (v) => v * v * (3 - 2 * v);
    const slide = m?.type === 'slide' ? ease(clamp(Math.min(t * 4.6, (1 - t) * 2.75))) : 0;
    const plant = slide * clamp((t - 0.55) * 4);
    const step =
        m?.type === 'scissor'
          ? Math.abs(Math.sin(TAU * t))
          : m?.type === 'roll'
            ? wave * 0.84
            : m?.type === 'step'
              ? wave
              : 0,
      cut = special ? m.sign * ({
          sole: 0.42 * Math.sin(TAU*t), vcut: 0.76 * Math.sin(TAU*t),
          croqueta: 0.91 * Math.sin(TAU*t), reverse: Math.sin(TAU*t),
          heel: 0.29 * wave, chop: -0.91 * wave
        })[m.type] :
        m?.type === 'elastic'
          ? -Math.sin(TAU * t) * m.sign
          : m?.type === 'spin'
            ? wave * m.sign
            : m?.type === 'dash'
              ? -0.76 * Math.sin(TAU * t) * m.sign
              : m?.type === 'cut'
                ? Math.sin(TAU * t) * m.sign
                : 0;
    const flick = ['scoop', 'hop', 'rainbow'].includes(m?.type) ? Math.sin(PI * clamp(t * 1.35)) : 0;
    const push =
        m?.type === 'dash' ? wave * 0.85 : m?.type === 'drag' ? -wave : m?.type === 'push' ? wave : 0,
      poke = m?.type === 'poke' ? Math.sin(PI * clamp(t * 1.3)) : 0;
    const striking = clamp(p.kick / 0.33);
    const wind = active && g.control && g.charge > 0 ? ease(clamp(g.charge / TUNE.movement.windup)) : ease(p.shotLoad || 0);
    // ── Kick and stride ──
    // Change swing amplitude here and step frequency in tuning.js movement. Keep possession
    // strides aligned with ball touches.
    const kick = Math.sin(PI * Math.pow(striking, 1.85)),
      dive = p.diveDir * Math.sin((PI * p.dive) / TUNE.saves.diveTime);
    // Keep the shadow on the pitch. Both renderers lift the skeleton using
    // the same simulated jumpY. Fold one knee and brace the arms at the apex.
    const airborne = ease(clamp((p.jumpY || 0) / 0.38));
    const nod = Math.sin(PI * clamp((p.nod || 0) / Math.max(0.001, TUNE.aerial.nodTime)));
    const stumble = Math.sin(PI * clamp(p.stagger / 0.43)),
      run = p.run * (1 - 0.8 * airborne) * (special ? 1 - 0.72 * wave : 1) * (1 - slide) * (1 - step) * (1 - poke) * (1 - 0.68 * kick) * (1 - 0.35 * wind);
    // Possession uses shorter, quieter strides. Time the inside of the
    // advancing boot to the touch phase used by Match.dribble on both clients.
    const carry = g.owner === p && !GK && !m ? run : 0;
    const phase = p.step,
      cycle = Math.sin(phase) * run,
      idle = Math.sin(g.time * 2.8 + p.id) * 0.006;
    const stature = modelHeight(p.profile, GK, p.id);
    const ready = GK && !airborne && g.owner !== p && g.ball ? clamp(1 - Math.abs(g.ball.z - p.z) / 31) * (1 - Math.abs(dive)) : 0;
    const plantShift = Math.sin(phase + 0.39) * 0.037 * run;
    const turnLoad = clamp((p.vx || 0) * Math.cos(p.yaw) - (p.vz || 0) * Math.sin(p.yaw), -3, 3);
    // A keeper stays square to the ball. Resolve velocity in the keeper's
    // local frame so lateral shuffles and backpedals follow the actual feet.
    const marking = GK && run > 0 && g.owner !== p && !p.dive && !p.kick;
    const pace = marking ? Math.max(0.5, Math.hypot(p.vx || 0, p.vz || 0)) : 1;
    const shuffle = marking ? ((p.vx || 0) * Math.cos(p.yaw) - (p.vz || 0) * Math.sin(p.yaw)) / pace : 0;
    const forward = marking ? ((p.vx || 0) * Math.sin(p.yaw) + (p.vz || 0) * Math.cos(p.yaw)) / pace : 1;
    const hip =
      0.958 - 0.115 * ready -
      0.052 * wind - 0.028 * carry + 0.018 * carry * Math.cos(phase * 2) +
      (m?.type === 'hop' ? 0.15 * wave : 0) +
      idle -
      (0.046 + 0.031 * Math.cos(phase * 2)) * run -
      0.714 * slide -
      0.097 * step -
      0.113 * Math.abs(cut) -
      0.042 * push -
      0.168 * poke -
      0.084 * stumble -
      0.083 * kick -
      0.064 * flick -
      0.234 * Math.abs(dive);
    const lean = 0.23 * nod - 0.046 * airborne +
      0.068 + 0.21 * ready +
      run * (p.fast ? 0.245 : 0.155) + 0.061 * carry +
      0.34 * plant -
      0.72 * slide +
      0.19 * push +
      0.38 * poke +
      0.18 * step +
      0.35 * flick +
      stumble * 0.56 +
      0.15 * wind -
      kick * 0.25;
    const bank =
      dive * 1.18 - 0.045 * turnLoad -
      0.39 * cut -
      0.26 * step * (m?.sign || 0) +
      slide * 0.28 +
      stumble * 0.26 +
      (0.033 + 0.047 * carry) * cycle -
      (p.strikeSide || 1) * 0.18 * kick +
      (p.touchSide || 1) * 0.12 * wind;
    const twist =
      -Math.sin(phase - 0.27) * run * (0.31 - 0.09 * carry) +
      kick * 0.41 * (p.strikeSide || 1) -
      wind * 0.36 * (p.touchSide || 1) +
      cut * 0.28 +
      flick * 0.22;

    // ── Joint coordinates ──
    // Build local offsets before transforming to the player's facing direction. Check leaning
    // and turning together.
    const pt = (x,y,z=0) => [x,y,z];
    const cosT = Math.cos(twist), sinT = Math.sin(twist),
      cosB = Math.cos(bank), sinB = Math.sin(bank),
      cosL = Math.cos(lean), sinL = Math.sin(lean);
    // Shoulder rotation is independent of the hips. Arms and head inherit it.
    function body(x, y, z = 0) {
      const lateral = x * cosT + z * sinT,
        depth = z * cosT - x * sinT,
        rise = y * cosL - depth * sinL;
      return pt(plantShift + lateral * cosB + rise * sinB, hip + rise * cosB - lateral * sinB, depth * cosL + y * sinL);
    }
    // ── Leg placement ──
    // The side sign mirrors the limbs. Keep the planted foot stable and check both striking
    // feet, skills and slides.
    function leg(d) {
      const cycle = phase + (d === 1 ? 0 : PI),
        drive = d === (p.kick > 0 ? p.strikeSide : 1) ? 1 : 0;
      const around = (m?.type === 'scissor' ? (t < 0.5 ? -1 : 1) : m?.startSide) === d ? step : 0;
      const travel = Math.sin(cycle) * run,
        recovery = Math.pow(Math.max(0, Math.cos(cycle)), 1.35) * run;
      const load = d === p.touchSide ? wind : 0;
      // Solve the knee in the sagittal plane between a planted hip and a
      // travelling boot. Lifting the trailing heel shortens the ground stride.
      let ax =
        d *
        (0.146 * girth + 0.092 * ready + 0.15 * slide + 0.09 * Math.abs(cut) + 0.255 * around * Math.cos(TAU * t) - 0.086 * flick);
      let ay =
        0.092 +
        ((p.fast ? 0.35 : 0.235) - 0.071 * carry) * recovery +
        0.17 * load +
        0.156 * around +
        (drive ? 0.32 * kick + 0.078 * poke + 0.45 * flick : 0.043 * flick);
      let az =
        0.038 * d +
        (p.fast ? 0.465 : 0.36) * travel -
        0.17 * recovery -
        0.41 * load +
        0.14 * push * d +
        0.19 * cut * d +
        0.43 * around +
        (drive ? 0.75 * kick + 0.7 * poke - 0.37 * flick : -0.19 * poke - 0.22 * kick);
      if (marking) {
        // Lead with the near boot, then gather the trailing boot. Short
        // ground-hugging steps preserve a wide base for the next dive.
        ax += shuffle * travel * 0.14 + d * Math.abs(shuffle) * run * 0.07;
        ay -= Math.abs(shuffle) * 0.12 * recovery;
        az += (forward - 1) * 0.36 * travel + 0.11 * Math.abs(shuffle) * recovery;
      }
      const contact = carry * Math.max(0, Math.sin(cycle + 0.12)) ** 3;
      if (carry) {
        // Place the inside edge beside the ball, followed by a low sweep
        // under the hip and a bent-knee recovery as the other foot plants.
        ax += d * (0.055 * contact - 0.028 * recovery);
        az += 0.076 * contact - 0.064 * carry * travel + 0.035 * carry * recovery;
        ay += contact * 0.026;
      }
      if (special) {
        const foot = d === m.sign;
        const first = Math.sin(PI * clamp(2 * t)), last = Math.sin(PI * clamp(2 * t - 1));
        const part = foot ? first : last;
        switch (m.type) {
          case 'sole':
            ay += 0.249 * part;
            ax -= d * 0.042 * part;
            az += 0.362 * part;
            break;
          case 'vcut':
            if (foot) {
              ay += 0.204 * wave;
              ax = d * (0.155 - 0.31 * Math.sin(TAU*t));
              az = 0.44 * (first + last) - 0.117 * wave;
            }
            break;
          case 'croqueta': {
            const reach = Math.sin(PI * clamp((t - (foot ? 0.42 : 0.02)) / 0.56));
            ay += 0.102 * reach;
            ax += d * 0.19 * reach;
            az += 0.46 * reach;
            break;
          }
          case 'reverse':
            if (foot) {
              ax = d * (0.165 - 0.32 * Math.sin(TAU*t));
              az += 0.41 * wave;
              ay += 0.135 * wave;
            }
            break;
          case 'heel':
            ax -= d * 0.076 * wave;
            ay += 0.16 * part;
            az += (foot ? 0.34 : -0.35) * Math.sin(TAU*t) + (foot ? -0.135 : 0.095) * wave;
            break;
          case 'chop':
            if (!foot) {
              ax -= d * 0.44 * wave;
              az -= 0.315 * wave;
              ay += 0.153 * wave;
            } else {
              ay += 0.154 * first;
              az += 0.38 * wave;
            }
            break;
        }
      }
      if (m?.type === 'hop') {
        ay += 0.18 * wave;
        az += 0.28 * wave;
      }
      if (m?.type === 'scoop' && drive) {
        az += 0.74 * flick;
        ay += 0.09 * wave;
      }
      if (m?.type === 'elastic' && d === m.sign) {
        ax -= 0.29 * cut;
        ay += 0.12 * wave;
        az += 0.32 * wave;
      }
      if (m?.type === 'drag' && d === m.sign) {
        az = 0.39 * Math.cos(PI * t);
        ay += 0.16 * wave;
      }
      if (m?.type === 'roll' && d === m.sign) {
        ax = 0.38 * d * Math.cos(PI * t);
        az = 0.39;
        ay += 0.19 * wave;
      }
      if (m?.type === 'spin') {
        ay += 0.11 * wave;
        az += d * 0.27 * Math.sin(TAU * t);
      }
      ay = lerp(ay, drive ? 0.106 : 0.084, slide);
      az = lerp(az, drive ? 0.87 - 0.31 * plant : 0.43 - 0.55 * plant, slide);

      if (airborne) {
        const trapping = d === (p.touchSide || 1);
        az = lerp(az, trapping ? 0.23 : -0.20, airborne);
        ay = lerp(ay, trapping ? 0.145 : 0.29, airborne);
      }
      // Two-bone solve. Use the actual planted foot and hip separation so
      // the leading leg cannot stretch through its knee during a strike.
      const root=pt(0.097*d*girth + plantShift, hip, d*run*Math.sin(phase)*0.041);
      const ankle=pt(ax,ay,az);
      const reach=V3.sub(ankle,root), length=V3.length(reach);
      const axis=V3.unit(reach), front=[0.14*d,0,1];
      const pole=V3.unit(V3.cross(axis,V3.cross(front,axis)));
      const bend=Math.sqrt(Math.max(0.00024, 0.439**2 - (length*0.5)**2));
      const knee=V3.add(V3.mix(root,ankle,0.5),V3.mul(pole,bend));
      const footPitch = Math.min(0.91, Math.max(0,(ay-0.092)*4.2),
        0.72*recovery + 0.49*flick*drive + 0.52*load) - 0.43*drive*kick - 0.72*slide;
      const footYaw = d*(0.105 + 0.29*contact + 0.34*around + 0.21*Math.abs(cut));
      // Launch from the outside foot. The trailing leg straightens and
      // the inside knee folds back as the hips roll through the save.
      const roll=dive*(1.07 - .16*d*dive);
      if(Math.abs(roll)>.001) {
        const pivot=(joint,angle)=>{
          const x=joint[0]-plantShift,y=joint[1]-hip;
          joint[0]=plantShift+x*Math.cos(angle)+y*Math.sin(angle);
          joint[1]=hip+y*Math.cos(angle)-x*Math.sin(angle);
        };
        pivot(root,dive*1.065);
        pivot(knee,roll);
        pivot(ankle,roll);
        knee[2]+=.16*Math.max(0,d*dive);
        ankle[2]-=.19*Math.abs(dive);
        ankle[1]=Math.max(.092,ankle[1]);
      }
      return {root,knee,ankle,footYaw,footPitch,roll};
    }
    // ── Arms and gloves ──
    // Arm swing follows the opposite leg. Compare keeper holds and dives before changing
    // shoulder or hand reach.
    function arm(d) {
      const swing = -Math.sin(phase - 0.21) * run * d * (1 - 0.26 * carry),
        spread =
          0.265 + 0.19 * airborne + 0.08 * ready + 0.062 * carry +
          0.115 * wind +
          kick * 0.218 +
          step * 0.161 +
          Math.abs(cut) * 0.129 +
          slide * 0.178 +
          flick * 0.099 +
          stumble * 0.148 +
          (GK ? 0.111 : 0);
      const lift = 0.23 * airborne + kick * 0.14 + 0.148 * slide + stumble * 0.107 + 0.13 * poke + 0.153 * Math.abs(dive);
      const a = body(d * 0.201 * girth, 0.51),
        angle = swing * (p.fast ? 1.05 : 0.82) - 0.17 - run * 0.35;
      // Gather the ball between the gloves when carrying it out of goal.
      const gathered = GK && g.owner === p && p.dive < 0.18;
      const overhead = g.setPiece?.kind === 'throw' && g.owner === p;
      const flying = GK && Math.abs(dive) > 0.07;
      const brace = d * dive > 0;
      const elbow = flying ? body(d*(brace ? 0.25 : 0.28),0.45 + Math.abs(dive)*(brace ? 0.34 : 0.29),0.10)
        : overhead ? body(d * 0.30, 0.76, -0.09) : gathered ? body(d * 0.28, 0.21, 0.04)
        : body(d * spread, 0.502 - 0.31 * Math.cos(angle) + lift, 0.307 * Math.sin(angle));
      const handAngle = angle + 0.47 + run * 1.04 + 0.65 * poke + 0.12 * wind;
      const wrist = flying ? body(d*(brace ? 0.13 : 0.12),0.36 + Math.abs(dive)*(brace ? 0.71 : 0.63),0.21)
        : overhead ? body(d * 0.145, 1.00, 0) : gathered ? body(d * 0.18, 0.06, 0.24) : body(
        d * (spread + 0.045 - 0.077 * swing + kick * 0.088 + Math.abs(dive) * 0.16),
        0.502 - 0.31 * Math.cos(angle) + lift - 0.253 * Math.cos(handAngle) + 0.17 * Math.abs(dive),
        0.307 * Math.sin(angle) + 0.253 * Math.sin(handAngle) + 0.14 * ready
      );

      // Limit reach and preserve the lengths of the upper and lower arm.
      const hand=V3.add(elbow,V3.mul(V3.unit(V3.sub(wrist,elbow)),0.258));
      return { shoulder:a, elbow, hand };
    }
    const look = twist*0.42 + (active && g.control && !g.gkDrill ? clamp(wrap(cameraYaw - p.yaw)*0.4,-0.64,0.64):0);
    return {legs:[leg(-1),leg(1)],arms:[arm(-1),arm(1)],stature,girth,body,hip,
      yaw:p.yaw+spinYaw,head:body(0,0.743,0.031+run*0.028),
      look,neckLean:lean*0.30 - 0.048 + 0.34*nod,bank:bank*0.76, sway:Math.sin(phase)*run*0.27,
      hips:[plantShift,hip,0],pelvisRoll:dive*1.065};
}
