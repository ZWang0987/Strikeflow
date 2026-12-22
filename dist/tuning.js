'use strict';
// ── STRIKEFLOW   /   BALANCE GUIDE ──
// This is a customized copy. The numbers in the code take priority over examples in older
// comments. Keep a backup. Edit one value, save, then reload dist/index.html. If using the full
// project, run python build.py from its root to update Play-Strikeflow.html.
// Find a numbered section below with Ctrl+F. Search all files for TUNE followed by the group and
// field, for example TUNE.curve.finesseSpin. The section notes name the functions to inspect
// next.
// Units by default are seconds, metres and radians. A factor of 1 keeps a value unchanged. A
// fraction of 0.15 means 15%. Fields ending in Percent take whole percentages. Preserve keys,
// commas, brackets and array order. Share identical settings with both players online.

// STRIKEFLOW • Edit this file, save and run python build.py to refresh the standalone game.
// See README-Tuning.md for units, worked examples and a reference to every section.
// The values below are the v41 defaults. Keep property names and punctuation intact.
// Times use seconds unless marked ms. Lengths use metres, angles use radians.
// ── Quick fixes   /   Search these names ──
// Stronger shots → SHOT_SPEED_MULTIPLIER. Bigger gold window → PERFECT_SHOT_WINDOW_MS. More curl
// → finesseSpin. Less finish drift → check correction together with placementDivisor.
// Fewer CPU slides → slideChance and chaseSlideChance. More time between slides → teamSlideGap
// for CPU teammates or slideRest for one player. Fewer clean wins → winBase. Less stamina use →
// ballDrain and normalDrain.
// Wider camera → elevenMax or the corresponding small mode maximum. Slower mouse turns → yaw.
// Faster keeper reactions → lower save inside LEVELS. Larger goal → goal and bar in FORMATS.

// ── A   /   Global shot controls ──
// shotSpeedLimit in stats.js sets the ceiling. kickSpec in match.js also scales taps. Gold
// changes playback speed along the same path. The three timing settings marked MS below use
// milliseconds, while greenStart and greenEnd use seconds.
// SHOOTING • Change the numbers below, save, then run python build.py.
// 1.00 = original speed, 1.10 = 10% faster, 1.20 = 20% faster.
const SHOT_SPEED_MULTIPLIER = 1.10;
// Extra milliseconds to release in green. Use 0 for the original timing.
const SHOT_WINDOW_BONUS_MS = 40;
// Gold width at 50 TEC, in milliseconds. Use 0 to turn gold off.
// Default center is 740 ms. At 50 TEC the band spans 710–770 ms.
const PERFECT_SHOT_WINDOW_MS = 60;
// Same flight path as green, played this percent faster. Use 0 to disable.
const PERFECT_SHOT_BONUS_PERCENT = 15;
// Add this many ms per 50 TEC over 50, subtract below 50. Use 0 for fixed width.
const PERFECT_SHOT_TEC_MS_PER_50 = 20;

// ── B   /   CPU shooting range ──
// Raise the first distance for team matches or the second for 1v1. A longer range opens more
// chances. Lane checks, timing and pressure still affect the decision.
// Open-play AI shooting distances in metres for a clear view of goal.
// The team setting is for Balanced at 50 Shot strength. Tactical approach
// and player strength adjust it. The smaller 1v1 goal has its own AI keeper.
const AI_SHOT_RANGE = 30;
const AI_DUEL_SHOT_RANGE = 15;

// ── C   /   Movement, selection and positions ──
// TRACK_KEEPERS affects assisted targeting. Manual keeper selection uses the keeper binding.
// CARRY_RATIO multiplies the independent carry rating. BASE_RUN and BASE_SPRINT are uncharged
// speeds at rating 50.
// MOVEMENT AND POSITION FIT • .95 keeps 95% of base pace at equal ratings.
// Exclude keepers from the camera switch marker and assisted passing.
// G and a keeper's own saves and goal kicks still allow distribution.
const TRACK_KEEPERS = false;
const CARRY_RATIO = .95;
const BASE_RUN = 4.92,
  BASE_SPRINT = 7.94; // metres per second at 50 speed
// ── Position fit ──
// Values are the fractions of each rating retained before attribute calculation. For a 3%
// penalty use 0.97. Adaptability overrides both deductions.
const SECONDARY_FIT = 0.97, OTHER_FIT = 0.90;

// ── D   /   Ball size and input timers ──
// BALL measures radius, so the diameter is twice this value. AIR_PASS is the hold threshold for
// loft when using automatic pass height. KEEPER_LIMIT applies to online distribution.
// KICK AND KEEPER INPUT • Ball radius in metres, hold times in seconds.
const BALL = 0.131,
  AIR_PASS = 0.3;
const KEEPER_LIMIT = 10; // Live multiplayer only. Solo players can take their time.

// ── E   /   Gameplay settings by group ──
// 01–05 energy, shooting, player ratings and traits. 06–09 ball and passes. 10–15 movement,
// dribbling and contact. 16–20 CPU and keepers. 21–26 rules, drills, camera and effects. Field
// sizes, tactics and controls follow the last group.
// INDIVIDUAL SETTINGS • Search for a section or a key with Ctrl+F.
const TUNE = {

  // Stamina and exhaustion
  // ── 01   /   Energy and recovery    [TUNE.stamina] ──
  // At Stamina 50 a drain of 0.25 costs a quarter bar per second until the exhaustion threshold.
  // Lower marathonDrain below ballDrain to give Ball Carrier an advantage. Keep exhausted below
  // recovered. The last three costs apply once per action.
  // See match.js • updatePlayers, skill.
  stamina: {
    normalDrain: 0.20,          // Sprint cost per second without possession
    ballDrain: 0.25,            // Sprint cost per second with possession
    marathonDrain: 0.20,        // Sprint cost per second with the ball and Ball carrier
    recovery: 0.10,             // Human recovery per second before regen scaling
    pressDrain: 0.12,           // AI cost per second while pressing
    aiRecovery: 0.1,            // AI recovery per second
    // ── Energy thresholds ──
    // Energy runs from 0 to 1. A wider gap between thresholds extends the recovery period after
    // exhaustion.
    exhausted: 0.02,            // Disable sprint below this energy fraction
    recovered: 0.35,            // Allow sprint again above this fraction
    // ── One-time costs ──
    // Use 0.10 for one tenth of the bar. An upgraded double tap spends the initial cost only
    // once.
    slideCost: 0.15,            // Cost per slide
    dribbleCost: 0.10,          // Cost per offensive move
    efficientCost: 0.05,        // Cost with Effortless Dribbler
  },

  // Shot timing, power and accuracy
  // ── 02   /   Shot pace and accuracy    [TUNE.shooting] ──
  // Set normal and power ceilings separately. Keep tapSpeed below both and chargeExponent
  // positive. The timing meter should cover the latest green end including TEC and bonus time.
  // See stats.js • perfectShotWindow, shotSpeedLimit, attributes. match.js • kickSpec.
  shooting: {
    normalSpeed: 31.8,          // Normal speed ceiling before multipliers (m/s)
    powerSpeed: 38,             // Power speed ceiling before multipliers (m/s)
    tapSpeed: 6.35,             // Uncharged shot speed (m/s)
    chargeExponent: 1.82,       // Higher values weaken partially charged shots
    // ── Timing ──
    // At TEC 50 the green bounds are greenStart and greenEnd plus SHOT_WINDOW_BONUS_MS / 1000 on
    // the upper side. Higher TEC widens both sides.
    greenStart: 0.62,           // Earliest green at TEC 50
    greenEnd: 0.82,             // Latest green before the bonus and TEC
    techWindow: 0.073,          // Expansion on each side per TEC rank
    goldHalfCap: 0.4,           // Maximum gold half-width as a fraction of green
    meterSeconds: 1.12,         // Full length of the charge display
    // ── Height and speed ──
    // Power aim scales before its cap. A larger liftCost removes more launch speed from high
    // shots. Angles are radians.
    powerAimLimit: 0.178,       // Cap before scaling power-shot height
    powerAimScale: 0.51,        // Fraction of aimed lift on power shots
    minimumLift: 0.003,         // Minimum release angle
    powerLiftLimit: 0.185,      // Final cap on power-shot lift
    liftLimit: 0.72,            // Final cap on normal lift
    liftCost: 0.28,             // Speed penalty for high shots
    liftExponent: 1.4,          // How quickly the penalty grows with lift
    // ── Late release ──
    // Raise error for a wider miss. Increase rampSeconds to ease into the maximum more slowly.
    // Preview settings below draw the estimate.
    lateError: 0.078,           // Starting error after green
    extraError: 0.185,          // Additional error at maximum overcharge
    rampSeconds: 0.38,          // Time until maximum late error
    sprintError: 0.024,         // Extra angle error when sprinting and mistimed
    powerHeightError: 0.3,      // Vertical error scale for drives
    normalHeightError: 0.68,    // Vertical error scale for normal kicks
    lateSpeedLoss: 0.46,        // Speed penalty per unit of late error
    momentum: 0.1,              // Player velocity inherited by an unplaced normal shot
    lateRadius: 0.95,           // Late preview radius (m)
    maxExtraRadius: 1.45,       // Extra preview radius for overcharge (m)
    previewRamp: 0.4,           // Time until preview radius reaches its maximum
    normalRadius: 0.57,         // Normal preview radius (m)
  },

  // Curve and placement
  // ── 03   /   Shot curve and aim    [TUNE.curve] ──
  // For a bigger arc raise baseSpin or finesseSpin. The latter multiplies bend, which equals 1
  // at Finesse 50, so average players also gain spin. To widen the difference between players
  // edit ratings.finesse. Power shots set spin to zero.
  // See match.js • kickSpec, curlLaunch, integrateStep.
  curve: {
    baseSpin: 0.28,             // Base shot bend
    finesseSpin: 0.75,          // Contribution from the bend attribute
    // ── Charge and lift ──
    // At full charge the multiplier is minSpin + chargeSpin. Above softenAbove, spin scales by
    // threshold / speed. A higher fullLift requires more elevation for full spin.
    minSpin: 0.59,              // Spin factor at a tap
    chargeSpin: 0.48,           // Additional spin at full charge
    softenAbove: 32,            // Reduce spin above this speed (m/s)
    fullLift: 0.17,             // Lift for full spin
    // ── Finishing offset ──
    // The smallest of the next three limits wins after conversion to angle. Correction reduces
    // the remaining offset by correction × placement. Above 1 the product reverses the offset.
    // Check high Finesse after changing over100Percent.
    driftLimit: 0.087,          // Maximum residual angle after aiming
    shortDrift: 0.0058,         // Residual angle per metre on short flights
    longDrift: 5.8,             // Cap on lateral drift before placement (m)
    correction: 0.97,           // Placement correction at high finesse
  },

  // Player attribute scaling
  // ── 04   /   Rating effects    [TUNE.ratings] ──
  // Each 50 points up to 100 adds one rank. Above 100 multiply the extra points by
  // over100Percent / 100 first. At 75, rating 150 gives rank 1.75. A gain of 0.20 then yields a
  // 1.35 speed multiplier. This does not rewrite saved ratings.
  // See stats.js • adjusted, attributes.
  ratings: {
    // Gain per point beyond 100, as a percent of the gain per point below 100.
    // 40 preserves the original curve. 0 caps gains at 100, 100 gives full gains.
    // Changes in-game effects only. Saved ratings and overall stay unchanged.
    // ── Worked example ──
    // At 75, four points above 100 give three ordinary points of gain. Enter 50 for half
    // strength. This affects rank-based attributes. Pass accuracy and foul probability are
    // calculated independently.
    over100Percent: 55,
    speed: 0.20,                // Off-ball pace gain per rank
    carry: 0.20,                // On-ball pace gain per rank
    acceleration: 0.40,         // Acceleration gain per rank
    endurance: 0.49,            // Stamina capacity gain per rank
    regen: 0.32,                // Recovery gain per rank
    defense: 0.15,              // Tackle reach gain per rank
    delivery: 0.116,            // Pass speed gain per rank
    range: 0.16,                // Pass range gain per rank
    // ── Independent probabilities ──
    // Pass precision mixes 60% Accuracy and 40% Vision. Foul risk on late contact uses (1 −
    // Defense / 200) raised to foulExponent. Raising that exponent reduces risk for intermediate
    // ratings.
    accuracyExponent: 1.65,     // Pass variance falloff with precision
    foulExponent: 2,            // Late contact foul probability exponent
    control: 0.32,              // Close control gain per rank
    recovery: 0.26,             // Dribble recovery time reduction per rank
    shotStrength: 0.30,         // Shot speed gain per rank above 50
    weakShot: 0.255,            // Shot speed loss per rank below 50
    // ── Finesse ──
    // Bend scales spin. Placement equals (Finesse rank + 1) / placementDivisor. Keep the divisor
    // positive. Lowering it pulls the finish toward the cursor until full compensation is
    // reached.
    finesse: 0.405,             // Bend gain per rank
    // ── Interaction to check ──
    // Placement caps at 1. With over100Percent 55, 200 Finesse reaches
    // 3.1 / 2.8 before that cap. Spin continues to grow above full placement.
    placementDivisor: 2.8,      // Higher values reduce placement correction
    runs: 0.35,                 // Off-ball movement gain per rank
    receive: 0.32,              // First touch gain per rank
    position: 0.33,             // Positioning gain per rank
    vision: 0.3,                // Vision gain per rank
    read: 0.23,                 // Interception gain per rank
    baseKeeping: 0.94,          // Save factor at 50 Keeping
    keeping: 0.34,              // Save gain per rank
  },

  // Trait strengths
  // ── 05   /   Trait bonuses    [TUNE.traits] ──
  // Read each entry as a multiplier, additive bonus or replacement value according to its inline
  // description. A smaller error or recovery multiplier is beneficial. Only players carrying
  // that trait get the effect.
  // See stats.js • TRAITS, attributes. scouting.js • traitHelp.
  traits: {
    engine: 1.35,               // Recovery multiplier
    wallReach: 1.13,            // Defensive Wall reach
    wallRead: 1.22,             // Defensive Wall interception
    perfectRange: 0.31,         // Extra range factor for Perfect Pass
    perfectError: 0.28,         // Remaining variance with Perfect Pass
    scanError: 0.86,            // Remaining variance with Scan
    scanLead: 2,                // Extra lead in metres with Scan
    scanVision: 1.32,           // Scan vision multiplier
    pressControl: 1.14,         // Press Proof control
    pressRecovery: 0.85,        // Press Proof recovery time
    sniperError: 0.56,          // Remaining scatter with Sniper
    sniperSpin: 1.12,           // Spin for reduced-scatter players
    spaceRuns: 0.48,            // Additional off-ball run factor
    trap: 1.36,                 // First touch multiplier
    keeper: 1.12,               // Keeping skill multiplier
    // ── Finishing traits ──
    // Check timed shots, shots soon after receiving and long-range attempts separately. A player
    // can have several bonuses.
    compass: 0.5,               // Remaining drift on a timed curve
    predatorRange: 19,          // Activation distance from goal (m)
    predatorTiming: 0.045,      // Extension on both edges of green
    directWindow: 0.7,          // First-time shot window after receiving
    directPower: 1.11,          // First-time shot speed multiplier
    rocketPower: 1.07,          // Rocket power multiplier
    rocketRange: 1.12,          // Rocket roll distance multiplier
    curl: 1.16,                 // Shot bend multiplier
    outlet: 1.18,               // Long switch range multiplier
    // ── Runs and recovery ──
    // A speed factor of 1.05 means 5% faster. A cooldown multiplier of 0.5 halves the wait.
    poacher: 1.05,              // Led-pass running speed and pass weighting
    outside: 1.16,              // Outside-foot air pass curl
    quickPass: 1.12,            // Quick Pass speed
    quickSlide: 0.5,            // Fraction of normal slide rest
    // ── Sprint traits ──
    // sprinter increases early acceleration. sprinterUntil is the speed cutoff in m/s. Raising
    // it extends the boost to faster running speeds.
    sprinter: 1.7,              // Initial sprint acceleration
    sprinterUntil: 4.6,         // Burst ends at this speed (m/s)
    chaser: 1.75,               // Ball Chaser pursuit priority
    dancer: 0.085,              // Extra evasion timing allowance
    dribblerStun: 0.79,         // Stun when beating a tackle
    rainbowStun: 0.72,          // Stun when flicking over a defender
  },

  // Ball flight, bounce and roll
  // ── 06   /   Ball flight and roll    [TUNE.ball] ──
  // Turning scales with spin and speed. Raising airCurve affects shots AND air passes. Larger
  // decay removes spin faster. Use passing.airBend or groundBend to isolate passes. Gravity also
  // affects lobs, rebounds and flicks.
  // See match.js • integrateStep, setDrag, forecast.
  ball: {
    gravity: 9.81,              // Gravitational acceleration in m/s²
    groundCurve: 0.012,         // Turning per unit spin on grass
    airCurve: 0.023,            // Turning per unit spin in flight
    groundSpinDecay: 2.1,       // Ground spin decay rate
    airSpinDecay: 0.68,         // Air spin decay rate
    // ── Drag in flight ──
    // The small-pitch switch uses half the length. Increasing drag limits range most noticeably
    // on fast kicks.
    passDrag: 0.0095,           // Pass, throw and loose-ball air resistance
    smallPitchLimit: 40,        // Half-length cutoff for short pitch drag (m)
    smallShotDrag: 0.021,       // Air resistance for short pitch shots
    shotDrag: 0.015,            // Air resistance for larger pitches
    // ── Rolling resistance ──
    // Friction slows even a gentle roll. Drag scales with speed squared. Roll distances control
    // when extra slowing starts.
    friction: 3.65,             // Constant rolling deceleration (m/s²)
    rollingDrag: 0.009,         // Speed-dependent rolling resistance
    fadeDrag: 0.076,            // Extra resistance at the end of the roll
    maxRoll: 25,                // Maximum base rollout before slowing (m)
    pitchFactor: 0.44,          // Pitch half-length contribution to rollout
    driveRoll: 1.08,            // Extra rollout factor on power shots
    passFade: 9,                // Pass slowdown distance (m)
    // ── Bounce ──
    // A higher threshold suppresses small bounces. Keep rebound and maximum impact loss between
    // 0 and 1.
    bounceThreshold: 1.22,      // Minimum vertical speed for a bounce (m/s)
    rebound: 0.5,               // Vertical speed retained after a bounce
    impactLoss: 0.054,          // Horizontal speed loss per m/s of impact
    maxImpactLoss: 0.24,        // Maximum horizontal speed loss fraction
  },

  // Distribution and pass weight
  // ── 07   /   Pass distance and weight    [TUNE.passing] ──
  // Range limits choose reachable targets. Travel time, arrival speed and drag determine how
  // hard to strike. Keep the minimum air time below the maximum. Try both driven and normal
  // passes.
  // See match.js • passRange, passImpulse, passTarget.
  passing: {
    baseRange: 40,              // Unmodified pass range (m)
    pitchLimit: 1.12,           // Range limit as a multiple of half-length
    maxRange: 64,               // Maximum regular pass range (m)
    minRange: 1.25,             // Minimum targeting distance (m)
    // ── Air time ──
    // A smaller lineTime speeds up driven deliveries. Keep the speed and time limits positive.
    airBase: 0.93,              // Starting air time
    airPerMetre: 0.037,         // Added air time per metre
    minAirTime: 1.14,           // Minimum base air time
    maxAirTime: 2.56,           // Maximum base air time
    lineTime: 0.84,             // Air time factor for a driven pass
    maxWait: 3.05,              // Longest wait for a runner
    speedTarget: 32,            // Pace used to set minimum flight time (m/s)
    // ── Pass curl ──
    // Increase the relevant bend for more spin. The distance-dependent cap can limit long passes
    // even after an increase.
    airBend: 1.55,              // Air pass curl
    groundBend: 3.25,           // Ground pass curl
    bendLimit: 100,             // Curl cap divided by distance
    drivenArrival: 10.8,        // Target arrival speed of a driven ball (m/s)
    arrival: 7.6,               // Target arrival speed of a normal pass (m/s)
    waitReduction: 0.47,        // Pace reduction when leading a runner
    heightCorrection: 0.0017,   // Extra loft per metre of air pass
    speedLimit: 57,             // Pass release speed limit (m/s)
    // ── No locked target ──
    // These are fallback distances when aiming into open space.
    lineAir: 23,                // Untargeted driven air distance (m)
    lineGround: 13,             // Untargeted driven ground distance (m)
    normalAir: 19,              // Untargeted normal air distance (m)
    normalGround: 11,           // Untargeted normal ground distance (m)
    // ── Target selection ──
    // Angles are radians. Wider cones admit more teammates. Keeper targeting also requires
    // TRACK_KEEPERS.
    keeperAngle: 0.16,          // Maximum aim error when selecting a keeper
    viewAngle: 1.93,            // Vision-based selection angle
    riskDistance: 1.65,         // Opponent distance used for lane risk (m)
    lockAngle: 0.11,            // Aim cone for a direct lock
    lockBonus: 0.52,            // Preference for a teammate under the cursor
  },

  // Leading passes and receiver selection
  // ── 08   /   Through balls    [TUNE.lead] ──
  // The first four values set the reachable lead. Sensitivity changes mouse travel. The
  // threshold separates a led ball from a regular pass. Test the accuracy circle with the same
  // passer at several distances.
  // See match.js • setLead, passError, passRunners. render.js • passZone.
  lead: {
    base: 10,                   // Starting lead distance (m)
    vision: 9,                  // Lead contribution from maximum vision (m)
    accuracy: 5,                // Lead contribution from maximum pass accuracy (m)
    passing: 0.02,              // Lead per passing point (m)
    sensitivity: 0.065,         // Mouse lead distance per pixel at default sensitivity
    threshold: 0.24,            // Distance that activates manual lead (m)
    airLookahead: 1.6,          // Maximum prediction time for a lofted ball
    groundLookahead: 0.99,      // Maximum prediction time for a ground pass
    runnerSpeed: 8.2,           // Expected runner pace before ratings (m/s)
    // ── Error circle ──
    // Quadratic error grows fastest on long leads. The circle represents possible scatter around
    // the target.
    baseSpread: 0.18,           // Base error radius before scaling (m)
    spreadDistance: 22,         // Distance for full base error (m)
    maxSpread: 9,               // Maximum error radius (m)
    linearError: 0.048,         // Error growth with lead
    quadraticError: 0.0105,     // Extra error on long leads
    loftError: 1.12,            // Air delivery error multiplier
    // ── Shared runs ──
    // These allowances decide when another nearby teammate can chase the same through ball.
    partnerMargin: 2,           // Minimum shared-zone margin (m)
    partnerFraction: 0.28,      // Extra margin relative to player separation
  },

  // First touch and interception
  // ── 09   /   First touch    [TUNE.receiving] ──
  // Velocity thresholds separate soft controls from fast deliveries. Larger ranges or heights
  // make interceptions easier. More retained speed leaves a stronger deflection. Lockout delays
  // a second touch.
  // See match.js • updateBall.
  receiving: {
    hardBall: 19,               // Speed threshold for a deflection (m/s)
    deflectRange: 0.41,         // Reach on a hard interception (m)
    quickBall: 13,              // Threshold for a fast pass (m/s)
    quickRange: 0.7,            // Control radius at speed (m)
    normalRange: 0.91,          // Control radius at lower speeds (m)
    deflectHeight: 1.79,        // Maximum hard-block height (m)
    maxHeight: 2.12,            // Upper limit for a controlled touch (m)
    touchHeight: 1.34,          // Baseline first touch height (m)
    retainedSpeed: 0.62,        // Speed fraction after deflection
    popUp: 1.8,                 // Minimum upward speed after deflection (m/s)
    lockout: 0.22,              // Wait before a deflected ball can be claimed
  },

  // Steering and animation
  // ── 10   /   Movement and running    [TUNE.movement] ──
  // Response controls how quickly velocity changes. Base pace is in BASE_RUN and BASE_SPRINT.
  // Cadence and stride factors affect foot animation. Compare running with and without
  // possession.
  // See match.js • steer, strideRate. rig.js • playerPose.
  movement: {
    chargingSpeed: 0.78,        // Speed retained while charging
    skillResponse: 24,          // Acceleration response during a move
    playerResponse: 14,         // Human movement response
    aiResponse: 8.5,            // CPU movement response
    brakeSpeed: 3.3,            // Minimum pace for hard braking (m/s)
    grip: 0.62,                 // Base grip when reversing direction
    carryPenalty: 0.08,         // Grip lost when reversing in possession
    // ── Pose blending ──
    // Run blend controls the transition. Stride settings below control how often each foot
    // plants.
    fullRun: 5.6,               // Speed for a full running animation (m/s)
    runBlend: 14,               // Run animation response
    turnRate: 16,               // Facing response to direction changes
    maxCadence: 16.6,           // Maximum on-ball stride rate
    onBallStride: 2.95,         // Stride frequency per m/s in possession
    strideEasing: 0.063,        // Sprint stride lengthening
    offBallStride: 2.4,         // Stride frequency per m/s off the ball
    windup: 0.58,               // Time to full kicking pose
  },

  // Move animation durations
  // ── 11   /   Animation duration    [TUNE.moveTime] ──
  // All entries are seconds. Shortening a move plays the same pose sequence faster. Tackle
  // contact windows are fractions of these times. Keep durations positive and check the
  // corresponding recovery below.
  // See match.js • skill, advanceMove. rig.js • playerPose.
  moveTime: {
    sole: 0.73,                 // Animation for sole
    vcut: 0.62,                 // Animation for vcut
    croqueta: 0.56,             // Animation for croqueta
    reverse: 0.52,              // Animation for reverse
    heel: 0.49,                 // Animation for heel
    chop: 0.59,                 // Animation for chop
    roll: 0.61,                 // Animation for roll
    drag: 0.55,                 // Animation for drag
    scissor: 0.67,              // Animation for scissor
    elastic: 0.55,              // Animation for elastic
    spin: 0.71,                 // Animation for spin
    dash: 0.59,                 // Animation for dash
    scoop: 0.57,                // Animation for scoop
    hop: 0.54,                  // Animation for hop
    step: 0.58,                 // Animation for step
    cut: 0.48,                  // Animation for cut
    push: 0.51,                 // Animation for push
    poke: 0.39,                 // Animation for poke
    slide: 0.82,                // Animation for slide
    rainbow: 0.56,              // Animation for rainbow
  },

  // Move recovery before ratings
  // ── 12   /   Recovery time    [TUNE.cooldown] ──
  // Higher values delay the next action. Offensive recovery also scales with Dribble. The
  // separate tackles.slideRest timer can still block another slide after this cooldown expires.
  // See match.js • skill, press.
  cooldown: {
    sole: 0.96,                 // Base recovery for sole
    vcut: 0.98,                 // Base recovery for vcut
    croqueta: 1.08,             // Base recovery for croqueta
    reverse: 1.02,              // Base recovery for reverse
    heel: 1.26,                 // Base recovery for heel
    chop: 1.14,                 // Base recovery for chop
    roll: 0.86,                 // Base recovery for roll
    drag: 0.86,                 // Base recovery for drag
    scissor: 1,                 // Base recovery for scissor
    elastic: 1.02,              // Base recovery for elastic
    spin: 1.23,                 // Base recovery for spin
    dash: 1.31,                 // Base recovery for dash
    scoop: 1.35,                // Base recovery for scoop
    hop: 1.1,                   // Base recovery for hop
    step: 0.8,                  // Base recovery for step
    cut: 0.92,                  // Base recovery for cut
    push: 1.24,                 // Base recovery for push
    // ── Defensive recovery ──
    // Check cooldown alongside moveTime, tackles.slideRest and traits.quickSlide. These settings
    // do different jobs.
    thiefPoke: 0.57,            // Standing tackle with Thief
    poke: 0.75,                 // Standing tackle
    slide: 1.18,                // Base recovery for slide
    rainbow: 1.72,              // Base recovery for rainbow
  },

  // Dribble inputs and flicks
  // ── 13   /   Skill input and launches    [TUNE.skills] ──
  // doubleTapMs uses milliseconds and holdTime uses seconds. Keep the double tap interval
  // shorter than the hold threshold to distinguish the two. Vertical speeds affect height and
  // hang time.
  // See match.js • press, skill, flick, advanceMove.
  skills: {
    movingSpeed: 1.05,          // Pace recognized as moving (m/s)
    doubleTapMs: 340,           // Second-tap allowance (ms)
    holdTime: 0.36,             // Hold threshold and windup length
    windupPhase: 0.15,          // Animation time covered by a windup
    direction: 0.33,            // Lateral input needed to choose the foot
    dashTime: 0.21,             // Dash animation timer
    // ── Flicks and hops ──
    // Separate forward pace from upward launch. A longer lockout gives opponents and the kicker
    // more time before a claim.
    sprintFlick: 9.45,          // Running flick pace (m/s)
    flick: 6.22,                // Normal flick pace (m/s)
    hop: 4.05,                  // Hop upward speed (m/s)
    scoop: 5.85,                // Scoop upward speed (m/s)
    rainbow: 7.35,              // Rainbow upward speed (m/s)
    lockout: 0.42,              // Delay before a flick can be claimed
    pushSpeed: 10.9,            // Speed of a push move (m/s)
    clearHeight: 1.76,          // Height required to beat a marker (m)
    markerRange: 1.36,          // Distance to a marker for a rainbow (m)
    rainbowStun: 0.38,          // Normal rainbow stun
  },

  // Tackling and contact
  // ── 14   /   Tackle mechanics    [TUNE.tackles] ──
  // These affect contact for human and CPU players. For fewer CPU attempts start with group 16.
  // slideRest sets a repeat delay and fatigueDelay adds time for low energy. Check Quick Slide
  // separately.
  // See match.js • skill, tackles, pressCarrier.
  tackles: {
    slideRest: 3.4,             // Time between slides at full energy
    fatigueDelay: 0.8,          // Extra slide rest at zero energy
    assistRange: 4,             // Close tackle auto-direction distance (m)
    slideSpeed: 11.7,           // Initial slide pace (m/s)
    slideBraking: 1.3,          // Slide deceleration exponent
    pokeSpeed: 3.5,             // Initial standing poke pace (m/s)
    slideStun: 0.24,            // Recovery stun on a slide
    specialistStun: 0.11,       // Recovery stun with slide specialty
    // ── Active contact ──
    // Start and end are fractions of the move. Keep 0 ≤ start < end ≤ 1. Moving both later
    // delays contact without extending the animation.
    slideStart: 0.1,            // Slide contact start as animation fraction
    slideEnd: 0.8,              // Slide contact end
    pokeStart: 0.15,            // Poke contact start
    pokeEnd: 0.63,              // Poke contact end
    evadeProtection: 0.32,      // Carrier protection after evading
    beatenStun: 0.42,           // Stun for a beaten tackler
    beatenRecovery: 0.93,       // Minimum cooldown for a beaten tackler
    slideRange: 1.65,           // Forward slide reach (m)
    slideSpecialistRange: 1.99, // Specialist forward slide reach (m)
    pokeRange: 1.34,            // Forward poke reach (m)
    slideWidth: 0.73,           // Lateral slide reach (m)
    slideSpecialistWidth: 0.86, // Specialist lateral slide reach (m)
    pokeWidth: 0.59,            // Lateral poke reach (m)
    // ── Result of contact ──
    // Win distance affects possession. Force and pop govern the loose ball horizontally and
    // vertically.
    winDistance: 1.08,          // Close tackle possession radius (m)
    slideHitStun: 0.44,         // Stun on a slide hit
    pokeHitStun: 0.26,          // Stun on a poke hit
    slideForce: 10.4,           // Slide knock-away speed (m/s)
    pokeForce: 4.65,            // Poke knock-away speed (m/s)
    slidePop: 2.15,             // Vertical slide impulse (m/s)
    pokePop: 0.76,              // Vertical poke impulse (m/s)
  },

  // Footwork and close control
  // ── 15   /   Ball at the feet    [TUNE.touch] ──
  // Widths place the ball beside a foot. Lead and push move it forward. More separation can
  // expose the ball to steals. Compare a standing turn, a jog and a sprint at the same Dribble
  // rating.
  // See match.js • dribble, tackles.
  touch: {
    phaseOffset: 0.30,          // Time offset of inside touches in radians
    switchRun: 0.32,            // Minimum running animation for alternating feet
    switchReach: 0.65,          // Fraction of full stride before changing feet
    turnThreshold: 0.51,        // Sideways turn needed to switch the touch
    standingWidth: 0.29,        // Lateral offset at rest (m)
    sprintWidth: 0.185,         // Lateral range at a sprint (m)
    jogWidth: 0.245,            // Lateral range at a jog (m)
    // ── Forward separation ──
    // Test long touches alongside aiTackles.exposed. A larger gap can also boost the defender's
    // chance on contact.
    lead: 0.5,                  // Base distance ahead of the player (m)
    sprintPush: 0.41,           // Extra sprint touch length (m)
    jogPush: 0.25,              // Extra jogging touch length (m)
    controlOffset: 0.44,        // Distance used as the pivot for close control (m)
    skillResponse: 36,          // Ball response during moves
    sprintResponse: 16,         // Ball response while sprinting
    jogResponse: 23,            // Ball response at regular pace
    speedCap: 16,               // Maximum carry speed on each axis (m/s)
    smoothing: 32,              // How quickly the ball follows the foot
    bounce: 0.048,              // Vertical motion at full run (m)
    looseTouch: 1.17,           // Distance beyond which a defender can take a long touch (m)
    stealRadius: 0.36,          // Defender pickup reach on a loose touch (m)
  },

  // CPU challenges only. Existing tackle reach, contact windows, manual
  // controls, traits and foul rules still apply to both teams.
  // ── 16   /   CPU tackle decisions    [TUNE.aiTackles] ──
  // Role weights affect attempt frequency and success. With full role weight and Defense 100 the
  // starting poke probability is pokeChance. Slide probabilities start in aiPlay.slideChance and
  // chaseSlideChance. Range, angle, fatigue and timers still apply.
  // See match.js • challengeRole, pressCarrier, tackles. stats.js • challengeSkill.
  aiTackles: {
    back: 1,                    // CB, LB, RB and CDM
    midfield: 0.70,             // CM, LM and RM
    attack: 0.40,               // ST, LW, RW and CAM
    // ── Attempts ──
    // slideSkill and pokeSkill scale the difference from the Defense 100 baseline. Increasing
    // them discourages weaker players and encourages stronger ones. pokeRole at 0 ignores role
    // for standing attempts. At 1 the full role weight applies.
    slideSkill: 0.90,           // Defense effect on slide frequency around 100
    pokeChance: 0.85,           // Exposed ball, defensive role at 100 Defense
    pokeSkill: 0.60,            // Defense effect on standing challenge frequency
    pokeRole: 0.70,             // How strongly role affects standing attempts
    // ── Shielding ──
    // Directly behind a shielding carrier the lane is blocked. More shoulder clearance opens a
    // side angle. A factor of 0.45 retains 45% of the otherwise eligible slide chance.
    shoulder: 0.55,             // Side clearance needed behind a runner (m)
    shieldFactor: 0.45,         // Slide multiplier from a shielded shoulder
    // ── Spacing in time ──
    // decisionTime refreshes the rolls on the same target. A new target gets fresh rolls.
    // teamGap is at least the selected move duration. teamSlideGap is an additional team limit
    // for slides.
    decisionTime: 1.25,         // Seconds between decisions against one carrier
    teamGap: 0.50,              // Minimum seconds between CPU attempts on one team
    teamSlideGap: 1.20,         // Minimum seconds between CPU slides on one team
    contain: 0.96,              // Goal-side cushion when holding off (m)
    // ── Clean contact ──
    // For eligible CPU contacts, add winBase, skill × winSkill and role × winRole. Subtract
    // slide risk, excess close control and lateral stretch. Add the exposed-touch bonus. The
    // result is clamped to 4–97% after earlier foul and evasion checks.
    winBase: 0.34,              // Clean contact at zero Defense before bonuses
    winSkill: 0.42,             // Extra success from Defense at 200
    winRole: 0.16,              // Extra success at full defensive responsibility
    slideRisk: 0.08,            // Extra difficulty of committing to the ground
    control: 0.32,              // Better close control protects the carrier
    stretch: 0.14,              // Penalty for reaching across the ball
    exposed: 0.10,              // Bonus for a long touch
  },

  // CPU finishing and pressure decisions
  // ── 17   /   CPU attack    [TUNE.aiAttack] ──
  // To change shooting distance start with AI_SHOT_RANGE and AI_DUEL_SHOT_RANGE. These settings
  // refine when to shoot, which lanes count as blocked and how the striker aims. Check each
  // difficulty.
  // See match.js • openShot, bot.
  aiAttack: {
    mentalityRange: 2.5,        // Shot distance adjustment per mentality step (m)
    strengthRange: 5,           // Shot distance adjustment per power factor (m)
    laneSpeed: 26.5,            // Expected speed for lane prediction (m/s)
    prediction: 0.35,           // Maximum defender lookahead
    laneWidth: 0.7,             // Projected shot lane as fraction of goal half-width
    blockRadius: 0.85,          // Radius of a blocking defender before ratings (m)
    // ── Feints and finishing ──
    // Feint probabilities are fractions. Delays and space checks also affect whether the CPU
    // gets a shot away.
    rookieFeint: 0.16,          // Rookie feint probability
    proFeint: 0.41,             // Pro feint probability
    eliteFeint: 0.68,           // Elite feint probability
    teammateFeint: 0.37,        // Solo teammate feint probability
    duelDelay: 0.64,            // Delay after reaction time for close finishes in duels
    teamDelay: 0.21,            // Delay after reaction time for close finishes in teams
    angleWidth: 0.6,            // Extra horizontal allowance per metre from goal
    duelFinish: 6.8,            // Close-finishing depth in a duel (m)
    teamFinish: 17.8,           // Close-finishing depth with teams (m)
    spaceToShoot: 1.65,         // Nearest pressure allowed for an open shot (m)
    duelLook: 0.44,             // Additional wait for an open shot in duels
    teamLook: 0.10,             // Additional wait for an open shot in teams
    // ── Aim and launch ──
    // A larger speedSpread increases variation. Keep minLift below maxLift. Difficulty also
    // affects aim error.
    keeperOffset: 0.35,         // Keeper displacement to favor an open side (m)
    aimAway: 0.76,              // Chance to favor the open side
    aimBase: 0.52,              // Minimum target offset in goal half-widths
    aimSpread: 0.37,            // Random additional target offset
    shotSpeed: 24,              // Minimum open-play strike before multipliers (m/s)
    speedSpread: 5,             // Random additional speed (m/s)
    aimHeight: 0.77,            // Height target before drop correction (m)
    heightError: 0.48,          // Vertical error multiplier
    minLift: 0.02,              // Minimum shot elevation
    maxLift: 0.38,              // Maximum shot elevation
    bend: 0.21,                 // Random shot curl before finesse
  },

  // CPU passing, runs and marking
  // ── 18   /   CPU movement and passing    [TUNE.aiPlay] ──
  // Read the first coefficients as weights in the run, pass and defense scores. They combine
  // ratings and traits. Later groups control when to break the defensive line, scan, press and
  // intercept.
  // See match.js • runSense, passSense, defenseSense, timeRun, outlet, bot.
  aiPlay: {
    runSense: 0.38,             // Baseline run timing
    runSkill: 0.57,             // Influence of Off Ball on run timing
    positionSkill: 0.36,        // Influence of Positioning on run timing
    passSense: 0.36,            // Baseline pass reading
    visionSkill: 0.62,          // Influence of Vision on reading a pass
    accuracySkill: 0.44,        // Contribution from accurate passing
    quickPass: 0.17,            // Quick Pass reading bonus
    defenseSense: 0.32,         // Baseline defensive reading
    markingSkill: 0.72,         // Interception contribution to defensive reading
    positioningSkill: 0.49,     // Positioning contribution to defensive reading
    // ── Timing runs ──
    // Change anticipation and the safety buffer together. Check runners against both a high line
    // and deep defenders.
    anchor: 0.11,               // Anchor defensive reading bonus
    runWait: 0.7,               // Base wait before starting a run
    visionAdvance: 0.36,        // Time removed by good vision
    buffer: 0.48,               // Minimum onside buffer (m)
    extraBuffer: 2.6,           // Added onside buffer for weaker timing (m)
    earlyRun: 0.36,             // Timing below which mistakes are possible
    throughGap: 5,              // Maximum gap to line for a through ball (m)
    // ── Pass scoring ──
    // Higher laneWeight rewards open lanes. More distancePenalty favors closer teammates.
    // Compare the same play under all three team plans.
    longPass: 24,               // Long pass and loft threshold (m)
    laneWeight: 1.84,           // Preference for a clear lane
    distancePenalty: 0.23,      // Pass selection penalty per metre
    throughWeight: 13,          // Through-ball preference
    callBonus: 47,              // Preference for a teammate calling for the ball
    minPrediction: 0.68,        // Base prediction time limit
    extraPrediction: 0.42,      // Extra prediction time for good readers
    maxLead: 6.5,               // Maximum extra pass into space (m)
    // ── Scan and release ──
    // Larger delays make the CPU hold possession longer. Scan intervals and retry delays control
    // separate decisions.
    firstScan: 0.78,            // Wait before looking for a runner
    scanSkill: 0.41,            // Time saved by skilled passers on first look
    scanInterval: 0.24,         // Time between looks for a runner
    scanBonus: 0.15,            // Scan interval reduction for skilled passers
    throughThreshold: 0.085,    // Minimum chance to attempt a through ball
    defenderWait: 0.85,         // Defender hold before routine pass consideration
    midfieldWait: 1.45,         // Midfielder hold
    forwardWait: 2.63,          // Forward hold
    pressure: 3.6,              // Distance triggering pressure distribution (m)
    retry: 0.48,                // Delay before retrying routine distribution
    hunterTime: 3.5,            // Counterpress window after turnover
    hunterRange: 18,            // Counterpress radius (m)
    chaserRange: 23,            // Ball Chaser press radius (m)
    pressRange: 2.55,           // Distance for accumulating tackle reaction time (m)
    tackleRange: 2.24,          // Base tackle decision reach (m)
    // ── Slide opportunities ──
    // Raise slideMin to exclude nearby targets. Change chaseSlideChance for pursuit and
    // slideChance for other approaches. The role and skill factors in group 16 apply next.
    slideMin: 1.48,             // Minimum gap for a CPU slide (m)
    slideChance: 0.19,          // Front slide, specialist at 100 Defense
    chaseSlideChance: 0.40,     // Open recovery slide, specialist at 100 Defense
    chaseSlideMin: 0.94,        // Closest recovery slide distance (m)
    recoveryRange: 3.75,        // Start reading a runner from this far away (m)
    recoveryPace: 1.95,         // Extra recovery speed, capped by sprint pace (m/s)
    shoulderWidth: 1.05,        // Space to leave beside a shielding runner (m)
    cutoffLead: 0.85,           // Interception point ahead of a runner (m)
    pursuit: 0.16,              // Carrier velocity prediction time
    tiredFactor: 0.78,          // Pace retained by tired defenders
  },

  // Keeper positioning and distribution
  // ── 19   /   Goalkeeper positioning    [TUNE.keeper] ──
  // Energy here is separate from outfield stamina. Claim limits describe when the keeper can
  // collect the ball. Support and rush settings move the starting position before a shot.
  // See match.js • controlKeeper, keeperClaim, keeperShape, keeper.
  keeper: {
    sprintDrain: 0.205,         // Human keeper sprint cost per second
    recovery: 0.15,             // Human keeper recovery per second
    exhausted: 0.02,            // Tired keeper energy threshold
    recovered: 0.23,            // Energy to resume sprinting
    holdingSpeed: 0.73,         // Speed fraction while holding the ball
    sweepDepth: 0.92,           // Sweeper claim range as fraction of box depth
    claimDepth: 0.64,           // Regular claim range as fraction of box depth
    sweepWidth: 0.66,           // Sweeper claim width as fraction of half-box
    claimWidth: 0.47,           // Regular claim width as fraction of half-box
    claimHeight: 1.84,          // Maximum height of a loose-ball claim (m)
    claimDelay: 0.08,           // Allowance for getting hands to the ball
    // ── Keeper positioning ──
    // Larger support depths bring the keeper farther upfield during possession. Test a turnover
    // after increasing them.
    supportBase: 2.2,           // Starting support depth (m)
    sweeperSupport: 0.82,       // Sweeper support depth as fraction of box
    support: 0.68,              // Regular support depth as fraction of box
    lateralSupport: 0.34,       // Fraction of ball width followed in support
    baseDepth: 1.05,            // Starting defensive line off goal (m)
    lineAdvance: 6.1,           // Extra defensive line depth (m)
    rushRange: 19,              // One-on-one closing threshold (m)
    coveredRush: 0.30,          // Fraction of rush when screened by a defender
    sweepAdvance: 6.1,          // Extra sweeper rush distance (m)
    advance: 2.6,               // Extra normal rush distance (m)
    lateralLimit: 1.44,         // Cap on rating bonus to lateral speed
    sweepSpeed: 7.55,           // Sweeper rush speed (m/s)
    rushSpeed: 6.55,            // Regular rush speed (m/s)
    // ── Distribution ──
    // Hold and outlet values influence CPU distribution. Use KEEPER_LIMIT for the online
    // player's clock.
    hold: 0.82,                 // Delay before a CPU keeper distributes
    outletRange: 35,            // Maximum short distribution range (m)
    clearanceLift: 0.43,        // Elevation of a long clearance
    clearanceSpeed: 26,         // Pace of a long clearance (m/s)
    threatTime: 1.75,           // Time to goal for treating a ball as incoming
    shuffle: 3.16,              // Base repositioning speed (m/s)
    retreatDepth: 0.62,         // Defensive depth when tracking a lob (m)
    anticipation: 0.51,         // Influence of projected crossing on positioning
    anticipationBonus: 0.15,    // Extra anticipation with keeper trait
  },

  // Diving, catching and parrying
  // ── 20   /   Saves and parries    [TUNE.saves] ──
  // Larger trigger times allow an earlier dive. Keep the minimum below the maximum. Separate
  // dive motion from reach and catch quality. For differences between difficulties inspect
  // LEVELS below.
  // See match.js • keeper, updateBall. rig.js • playerPose.
  saves: {
    diveTime: 0.51,             // Dive duration for movement, reach and pose
    diveCooldown: 1.15,         // Manual dive recovery
    manualSpeed: 7.4,           // Initial manual dive speed (m/s)
    diveTrigger: 0.254,         // Time to contact for a CPU dive before ratings
    minTrigger: 0.18,           // Earliest response allowance floor
    maxTrigger: 0.32,           // Maximum dive anticipation time
    diveGap: 0.62,              // Minimum lateral distance to dive (m)
    diveTarget: 2.6,            // Target offset during a dive (m)
    feetDive: 1.16,             // Diving steal radius at the carrier's feet (m)
    feetStanding: 0.79,         // Standing steal radius (m)
    extendTime: 0.14,           // Time to reach full dive extension
    retractTime: 0.11,          // Time to retract at the end of the dive
    // ── Reach and height ──
    // Compare standing, diving and specialist keepers. Keeper ratings and the chosen difficulty
    // also modify saves.
    standing: 0.74,             // Base standing coverage (m)
    diver: 1.46,                // Full reach with the dive trait (m)
    diving: 1.14,               // Normal full dive reach (m)
    skillCap: 1.38,             // Maximum reach rating factor
    height: 1.93,               // Standing catch height (m)
    heightSkill: 0.40,          // Height gained per keeping factor (m)
    diveHeight: 0.47,           // Height gained at full extension (m)
    reflexSpeed: 10,            // Speed above which waiting keepers have reduced reach (m/s)
    reflexRadius: 0.42,         // Coverage before the keeper reacts (m)
    // ── Catches and rebounds ──
    // Higher catch limits allow more clean holds. Parry speeds and the lock timer affect second
    // chances.
    catchLimit: 25.2,           // Difficulty above which the keeper parries
    parrySide: 0.34,            // Lateral fraction of parried speed
    parryForward: 0.22,         // Forward fraction of parried speed
    parryLock: 0.32,            // Loose-ball delay after a parry
  },

  // Pitch markings, contact and clock
  // ── 21   /   Pitch rules and timing    [TUNE.rules] ──
  // Box dimensions use half-pitch sizes and metre caps. Body allowances affect offside
  // decisions. A larger extraTimeDivisor shortens each extra period. Keep shootoutKicks a
  // positive integer.
  // See match.js • goalBoxes, beyond, endPeriod, clinched.
  rules: {
    boxWidthFactor: 0.66,       // Box width as a fraction of pitch width
    maxBoxHalfWidth: 20.16,     // Maximum penalty area half-width (m)
    boxDepthFactor: 0.35,       // Box depth as a fraction of pitch half-length
    maxBoxDepth: 16.5,          // Maximum penalty area depth (m)
    smallBoxScale: 1.1,         // Small box depth relative to one third of penalty area depth
    penaltySpot: 0.67,          // Spot distance as fraction of box depth
    centerRadius: 9.15,         // Maximum center circle radius (m)
    // ── Offside ──
    // Extra body and stride allowance make close decisions more lenient. Interference and
    // challenge checks determine involvement.
    bodyDepth: 0.34,            // Offside overlap allowance per player (m)
    strideDepth: 0.16,          // Extra allowance at full stride (m)
    interferenceHeight: 1.85,   // Maximum height for interfering with play (m)
    challengeRadius: 1.24,      // Distance to ball counted as a challenge (m)
    lateSlide: 1.23,            // Maximum forward leg contact for a late slide (m)
    latePoke: 0.79,             // Maximum forward leg contact for a late poke (m)
    ballFirst: 0.15,            // Ball-first safety margin (m)
    // ── Periods and shootouts ──
    // The kick count sets the initial series for each team. Ties then proceed in pairs. Used
    // players are tracked in match.js.
    goalPause: 2.3,             // Celebration time during matches
    extraTimeDivisor: 6,        // Regulation duration divided by this for each extra period
    shootoutKicks: 5,           // Initial kicks per side before sudden death
    penaltyPause: 1.38,         // Wait between shootout kicks
    crossGrace: 3.5,            // Maximum time for a cross at the whistle
    shotGrace: 2.5,             // Maximum time for a shot at the whistle
    // ── Posts and crossbar ──
    // Frame radius affects contact. Retention, impulse and spin control the rebound.
    frameRadius: 0.068,         // Collision radius for posts and bar (m)
    frameRetention: 0.91,       // Speed retained along a post
    frameImpulse: 1.55,         // Rebound normal impulse
    frameSpin: 0.48,            // Spin retained after striking the frame
  },

  // Restarts and penalties
  // ── Aerial play   /   Jumping, heading and trapping   [TUNE.aerial] ──
  // Distances in metres, times in seconds. Both teams use the higher effective
  // rating after positional penalties. Leave gravity positive and max >= min.
  aerial: {
    minHeight: 0.32,           // Vertical rise at 0 Interception and Receiving
    maxHeight: 1.08,           // Rise at 200 in either stat. 100 reaches halfway.
    gravity: 10.5,             // Higher values shorten air time at the same peak (m/s²)
    recovery: 0.36,            // Delay from landing until the next jump
    headHeight: 1.72,          // Head centre above feet. Cosmetic builds stay fair.
    minContact: 0.055,         // Rise needed to count a touch as airborne
    nodTime: 0.22,             // Follow-through animation after contact (s)
    headRadius: 0.36,          // Horizontal head contact tolerance including ball
    headWindow: 0.25,          // Vertical head tolerance above or below centre
    footHeight: 0.15,          // Boot centre relative to the airborne player
    footRadius: 0.48,          // Horizontal reach for a two-foot catch
    footWindow: 0.23,          // Vertical separation allowed for a trap
    trapReach: 1.18,           // Trap trait multiplier for both boot tolerances
    headerBase: 9,             // Pace added by the nod (m/s)
    headerCarry: 0.42,         // Fraction of incoming speed redirected
    headerLimit: 19,           // Maximum speed before the Header trait (m/s)
    headerBoost: 1.25,         // Header trait speed multiplier. 1 disables the bonus.
    headerLift: 0.12,          // Outgoing elevation in radians
    aiLead: 0.20,              // Earliest time to a predicted AI contact (s)
    aiRadius: 0.52,            // Maximum predicted horizontal miss for takeoff (m)
    // One decision per team per delivery, only after a reachable header is
    // predicted. Probabilities run from 0 (never) to 1 (always attempt).
    aiIntercept: 0.28,         // Opponent pass outside the defending box
    aiBoxClear: 0.70,          // Opponent pass inside the defending box
    aiGoalBlock: 0.95,         // Flight forecast to cross inside the team's goal
    aiFinish: 0.08,            // Intended recipient of a close attacking cross
    aiFinishRange: 9,          // Max distance from goal centre for that finish (m)
    callTime: 2,               // Time a teammate remembers a pass request
  },

  // ── 22   /   Set pieces    [TUNE.restarts] ──
  // Keep playerTime long enough to select a taker and charge. CPU waits are separate. Wall count
  // is a whole number. Penalty handling here is separate from the open-play save settings.
  // See match.js • preparePiece, autoPiece, guardPenalty, penaltyStep.
  restarts: {
    pause: 1.05,                // Whistle to placement for a foul or offside
    outPause: 2.5,                // Ball out to throw, corner, goal kick or practice reset
    extraPause: 5,              // Before each extra-time period, match clock frozen
    freeTime: 25,               // Direct and indirect free-kick deadline for every taker
    cornerInset: 0.55,          // Corner distance from each boundary (m)
    wallRange: 35,              // Set up a wall within this distance of goal (m)
    wallPlayers: 3,             // Maximum number of defenders in the wall
    wallSpacing: 0.78,          // Spacing between defenders (m)
    wallDistance: 9.2,          // Wall distance from ball (m)
    clearance: 9.15,            // Opponent clearance for kicks (m)
    throwClearance: 2.1,        // Opponent clearance for throws (m)
    // ── Restart timers ──
    // Times are in seconds. Penalty jitter adds variation to the CPU delay. Switching takers
    // preserves the existing clock.
    playerTime: 10,             // Time for human corners, throws and penalties
    aiTime: 1.12,               // CPU restart delay
    penaltyWait: 1.95,          // CPU penalty delay
    penaltyJitter: 0.74,        // Random extra CPU penalty delay
    // ── Throw-ins and corners ──
    // Keep the short and long ranges ordered. The cross settings affect corner deliveries.
    throwHeight: 2.02,          // Throw release height (m)
    throwRange: 22,             // Base throw range (m)
    throwMin: 16,               // Lower bound on throw range (m)
    throwMax: 32,               // Upper bound on throw range (m)
    longThrow: 1.16,            // Base flight time on a long throw
    shortThrow: 0.78,           // Base flight time on a short throw
    crossSpin: 0.55,            // Spin multiplier on a corner
    crossLimit: 48,             // Corner speed ceiling (m/s)
    shootRange: 30,             // CPU direct free kick range (m)
    shotSpeed: 24,              // CPU set piece base speed (m/s)
    shotSpread: 5,              // CPU extra random speed (m/s)
    shotLimit: 38,              // CPU set piece speed ceiling before shot multiplier (m/s)
    // ── Penalty keeper ──
    // Read and reaction affect commitment. Compare holding the line with a full dive before
    // adjusting reach.
    penaltyRead: 0.56,          // Small-team keeper's base chance of choosing the right side
    penaltyReaction: 0.54,      // Reaction delay multiplier
    penaltyDive: 8.4,           // Dive speed during a penalty (m/s)
    penaltyShuffle: 3.9,        // Lateral penalty movement speed (m/s)
    penaltyDiverReach: 1.39,    // Specialty dive reach (m)
    penaltyDiveReach: 1.21,     // Regular dive reach (m)
    penaltyReach: 0.74,         // Standing reach (m)
    penaltyDiveHeight: 2.48,    // Dive height (m)
    penaltyHeight: 2.04,        // Standing save height (m)
  },

  // Practice and goalkeeper drills
  // ── 23   /   Training drills    [TUNE.training] ──
  // Change placement and windup first, then the CPU strike speed and spread. Reset delays give
  // time to see a save or miss. Test each pitch size before increasing distances.
  // See match.js • setup and training logic.
  training: {
    attackDepth: 19,            // Attacking drill center from goal (m)
    defenseDepth: 18,           // Defensive drill center from goal (m)
    strikerWidth: 5.9,          // Maximum keeper drill lateral spawn offset (m)
    strikerDepth: 14.2,         // Keeper drill base shooting distance (m)
    depthVariation: 2.7,        // Variation in shooting distance (m)
    windup: 1.14,               // Base preparation delay
    reaction: 0.65,             // Contribution from CPU reaction time
    plant: 0.56,                // Duration of visible preparation
    aimAway: 0.74,              // Chance of targeting the open side of goal
    range: 20,                  // Maximum depth for a drill shot (m)
    // ── Practice shots ──
    // Difficulty steps add speed above the base. Reset times below apply to separate outcomes.
    speed: 17.5,                // Base drill shot velocity (m/s)
    difficultySpeed: 2.7,       // Added speed per difficulty level (m/s)
    spread: 3.5,                // Random additional shot speed (m/s)
    saveReset: 0.92,            // Wait after keeper possession
    goalReset: 1.45,            // Wait after a practice goal
    parryReset: 0.86,           // Wait after a parry
    slowReset: 0.71,            // Wait before resetting a stalled drill
  },

  // Camera, aiming and zoom
  // ── 24   /   Camera and aim    [TUNE.camera] ──
  // Keep each initial zoom between minZoom and its mode maximum. Higher followRate and zoomRate
  // respond faster. Vertical orbit limits are MIN_ELEVATION and MAX_ELEVATION in the display
  // section.
  // See render.js • orbit, camera, zoomBy, aim.
  camera: {
    duelMax: 18,                // Maximum zoom distance for 1v1 (m)
    threeMax: 21,               // Maximum for 3v3 (m)
    fiveMax: 24,                // Maximum for 5v5 (m)
    elevenMax: 29,              // Maximum for 11v11 (m)
    duelStart: 8.2,             // Initial duel zoom (m)
    smallStart: 9.75,           // Initial 3v3 and 5v5 zoom (m)
    elevenStart: 12.5,          // Initial full pitch zoom (m)
    minZoom: 4.7,               // Closest distance on the zoom slider (m)
    scroll: 0.00235,            // Scroll sensitivity
    zoomNotice: 1.25,           // Zoom label visibility time
    elevation: 0.475,           // Resting elevation and neutral aim
    penaltyElevation: 0.501,    // Initial elevation for the penalty taker
    // ── Mouse and smoothing ──
    // Yaw rotates horizontally. Pitch changes elevation. Also check the sensitivity slider in
    // Controls.
    fineAim: 0.46,              // Mouse sensitivity multiplier in fine aim
    yaw: 0.0034,                // Horizontal mouse rotation per pixel
    pitch: 0.00125,             // Vertical mouse rotation per pixel
    recenter: 4,                // Maximum recenter yaw speed (rad/s)
    cutDistance: 4,             // Instant camera switch above this distance (m)
    followRate: 10,             // Camera follow response
    followSpeed: 12,            // Maximum follow speed (m/s)
    zoomRate: 8,                // Zoom smoothing response
    // ── Wide view ──
    // Test near each sideline and goal at maximum zoom. The lift settings below also affect shot
    // aim.
    wideStart: 12,              // Start of wide-angle framing (m)
    boundary: 12,               // Edge framing distance (m)
    wideElevation: 0.52,        // Base angle at full zoom
    edgeElevation: 0.16,        // Extra angle at field edges
    neutralLift: 0.167,         // Neutral shot lift and near camera framing
    widthFocus: 0.92,           // Focal length relative to screen width
    heightFocus: 1.15,          // Focal length relative to screen height
    liftSensitivity: 1.67,      // Aim elevation to shot lift gain
    minLift: 0.004,             // Minimum aimed lift
    maxLift: 0.62,              // Maximum aimed lift
  },

  // Touches, feedback and effects
  // ── 25   /   Contact feedback    [TUNE.feedback] ──
  // Lock and protection timers can affect possession. Particle counts and lifetime affect
  // appearance and rendering cost. Keep burst counts whole and check the busiest 11v11 scenes.
  // See match.js • launch, take, burstFX. render.js • effects.
  feedback: {
    airLock: 0.58,              // Pickup delay after an air pass
    kickLock: 0.21,             // Normal pickup delay after a kick
    kickPose: 0.33,             // Strike animation timer
    followThrough: 0.72,        // Running velocity kept after a kick
    heavyThreshold: 7,          // Incoming pace requiring first touch control (m/s)
    touchTime: 0.24,            // First touch recovery duration
    touchKick: 0.68,            // Heavy touch knock distance factor
    protection: 0.37,           // Base protection when gaining possession
    velvet: 0.15,               // Extra protection with Velvet
    timingDisplay: 0.82,        // Kick feedback display duration
    timedBurst: 25,             // Particle count for a timed strike
    regularBurst: 9,            // Particle count for a regular strike
    goalBurst: 52,              // Particle count for a goal
    particleLife: 0.12,         // Minimum particle lifespan
    lifeSpread: 0.36,           // Random extra particle lifespan
    trailSpeed: 9,              // Speed needed for a shot trail (m/s)
    trailTime: 1.65,            // Time to emit the trail
    flowTrail: 0.29,            // Trail lifetime on a timed shot or rainbow
    normalTrail: 0.185,         // Regular trail lifetime
  },

  // Additional sound levels
  // ── 26   /   Audio mix    [TUNE.audio] ──
  // Gains are linear peak levels. Zero silences the corresponding layer. Some events mix a tone
  // with noise. Reduce both if an impact is too loud and check the goal chord with all notes
  // playing.
  // See main.js • sound, updateGain.
  audio: {
    dribble: 0.065,             // Dribble tone peak gain
    tackle: 0.25,               // Tackle tone peak gain
    pass: 0.28,                 // Pass tone peak gain
    passNoise: 0.27,            // Pass impact noise peak gain
    charge: 0.047,              // Charge tone peak gain
    ready: 0.07,                // Ready tone peak gain
    power: 0.58,                // Power shot bass peak gain
    shot: 0.45,                 // Regular shot bass peak gain
    timed: 0.48,                // Timed shot bass peak gain
    clickVolume: 0.045,         // Tap sound peak gain
    tackleNoise: 0.4,           // Tackle sound noise peak gain
    goalNoise: 0.42,            // Goal sound noise peak gain
    goalVolume: 0.103,          // Gain per goal chord note
  },
};

// ── PITCH AND GOALS ──
// Pitch sizes and goal widths / heights in metres. Spots are fractions of half a pitch.
// ── F   /   Dimensions by mode ──
// Length and width are full dimensions. Goal is the full opening width and bar is its height.
// Scaling both field dimensions by half gives a quarter of the area.
const FULL_LENGTH = 240,
  FULL_WIDTH = 156;
// ── Kickoff coordinates ──
// Each pair is lateral position and depth relative to half the field. The center is [0, 0].
// Small games use spots directly. In 11v11 match.js formation() computes lane and depth from the
// shape instead. Keep the goalkeeper separate.
const FORMATS = {
  1: { length: FULL_LENGTH / 3, width: FULL_WIDTH / 3, goal: 4.4, bar: 2.15, spots: [[0, 0]] },
  3: {
    length: FULL_LENGTH / 3,
    width: FULL_WIDTH / 3,
    goal: 6.2,
    bar: 2.47,
    spots: [
      [0, 0],
      [-0.48, -0.18],
    ],
  },
  5: {
    length: FULL_LENGTH / 2,
    width: FULL_WIDTH / 2,
    goal: 7,
    bar: 2.62,
    spots: [
      [0, 0],
      [-0.52, -0.16],
      [0.52, -0.16],
      [0, -0.5],
    ],
  },
  11: {
    length: FULL_LENGTH,
    width: FULL_WIDTH,
    goal: 8,
    bar: 2.62,
    spots: [
      [0, 0],
      [-0.56, -0.08],
      [0.56, -0.08],
      [-0.34, -0.32],
      [0.34, -0.32],
      [0, -0.46],
      [-0.73, -0.57],
      [-0.26, -0.67],
      [0.26, -0.67],
      [0.73, -0.57],
    ],
  },
};

// ── TEAM SHAPE ──
// Keep slot lists and keys stable. Adjust the numbers in each preset.
// Each tactic supplies distinct roles, support widths, pressing distances,
// defensive lines and distances ahead of the ball. Small matches are fixed.
// ── G   /   Formation fields ──
// slots lists ten outfield roles from attack to defense. width spreads players across lanes.
// Larger depth sends attackers forward. Larger line holds defenders farther back. press is the
// base pressure radius in metres. desc is the menu explanation. Named formation adjustments also
// live in Match.bot.
const TACTICS = {
  '4-3-3': {
    slots: 'ST LW RW CM CM CDM LB CB CB RB',
    width: 0.95,
    depth: 24,
    line: 24,
    press: 19,
    desc: 'Wide attack · Wingers stretch play. Fullbacks overlap and a second player presses high.',
  },
  '4-4-2': {
    slots: 'ST ST LM CM CM RM LB CB CB RB',
    width: 0.76,
    depth: 19,
    line: 31,
    press: 11,
    desc: 'Two banks of four · The strikers split, one dropping short as the other runs behind.',
  },
  '3-5-2': {
    slots: 'ST ST LM CM CDM CAM RM CB CB CB',
    width: 0.71,
    depth: 16,
    line: 26,
    press: 15,
    desc: 'Midfield overload · Wing players track back. The middle three offer short passing triangles.',
  },
  '5-3-2': {
    slots: 'ST ST CM CDM CM LB CB CB CB RB',
    width: 0.57,
    depth: 31,
    line: 42,
    press: 6,
    desc: 'Deep block · Five hold a narrow line. The front pair break early on turnovers.',
  },
  '4-2-3-1': {
    slots: 'ST LM CAM RM CDM CDM LB CB CB RB',
    width: 0.88, depth: 25, line: 27, press: 14,
    desc: 'Double pivot · Two holding midfielders protect the center while the playmaker links with the striker.',
  },
  '4-1-4-1': {
    slots: 'ST LM CM CM RM CDM LB CB CB RB',
    width: 0.81, depth: 28, line: 34, press: 9,
    desc: 'Midfield screen · One anchor shields the back four. The two central midfielders take turns supporting the striker.',
  },
  '3-4-3': {
    slots: 'ST LW RW LM CM CM RM CB CB CB',
    width: 0.92, depth: 21, line: 20, press: 23,
    desc: 'Front three · Wingers cut inside as wide midfielders race up the touchlines and press early.',
  },
  '4-3-1-2': {
    slots: 'ST ST CAM CM CDM CM LB CB CB RB',
    width: 0.62, depth: 23, line: 29, press: 16,
    desc: 'Diamond · A central playmaker supplies two strikers. The near fullback advances to provide width.',
  },
};

// Per-side tactics. All movement offsets are in attacking coordinates,
// then mirrored for Red. A mentality never changes individual ratings.
// ── H   /   Team mentality ──
// shift moves the block forward or back. press multiplies pressure radius. progress rewards
// forward passes. A larger risk increases the penalty for dangerous lanes, making the team more
// cautious. label and hint are menu text.
const PLANS = {
  balanced: { label: 'Balanced', shift: 0, press: 1, progress: 0.67, risk: 1,
    hint: 'Mix support runs with cover behind the ball.' },
  attacking: { label: 'Attacking', shift: 1, press: 1.45, progress: 1.1, risk: 0.78,
    hint: 'Push higher, press earlier and look for forward passes.' },
  defending: { label: 'Defending', shift: -1, press: 0.55, progress: 0.32, risk: 1.42,
    hint: 'Drop deeper, close central lanes and favor safer passes.' },
};

// ── AI DIFFICULTY ──
// Rookie, Pro and Elite, in menu order. Smaller react, precision and save values favor the AI.
// ── I   /   Difficulty profiles ──
// pace controls ordinary movement and mark sets pursuit pace in m/s. react is a delay in seconds
// and precision scales random aim error. reach multiplies coverage, keeper sets movement speed
// and save sets reaction delay. Keep Rookie, Pro and Elite in that order.
const LEVELS = [
  {
    name: 'Rookie',
    pace: 4.27,
    mark: 4.55,
    react: 0.63,
    precision: 0.15,
    reach: 0.82,
    keeper: 3.95,
    save: 0.39,
  },
  { name: 'Pro', pace: 5.5, mark: 6.22, react: 0.32, precision: 0.074, reach: 0.97, keeper: 4.5, save: 0.263 },
  {
    name: 'Elite',
    pace: 6.65,
    mark: 7.42,
    react: 0.17,
    precision: 0.032,
    // Goalkeeper tuning only. Reach scales glove coverage, keeper is lateral
    // speed in m/s and save is response time in seconds before rating effects.
    reach: 1.07,
    keeper: 5.85,
    save: 0.20,
  },
];

// ── MATCH LENGTHS ──
// Available match lengths in whole minutes. Include 3 for the fallback selection.
// One time setting for each timed match. Practice has no clock.
// ── J   /   Clock choices ──
// Use positive whole minutes. Check the duration list in both the solo setup and multiplayer
// lobby.
const DURATIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 25, 30, 45, 60, 90];

// ── PLAYER PRESETS ──
// Editor templates in RATINGS order. Existing saved players keep their ratings.
// Fixed order used by the editor and saved roster. Edit the values in PRESETS below.
const RATINGS = [
  'dribble',
  'tec',
  'strength',
  'finesse',
  'speed',
  'stamina',
  'defense',
  'passing',
  'offBall',
  'receiving',
  'positioning',
  'acceleration',
  'vision',
  'interception',
  'keeping',
  'carry',
  'passAccuracy',
];
// ── K   /   New player templates ──
// Each row follows the 17 names above, from dribble to passAccuracy. Use 0–200. The Balanced
// fill value applies to every rating. Speed and carry are separate columns.
const PRESETS = {
  Balanced: Array(RATINGS.length).fill(75),
  Striker: [90, 95, 120, 92, 85, 85, 55, 72, 95, 90, 98, 90, 65, 50, 50, 81, 72],
  Playmaker: [88, 100, 75, 92, 74, 88, 65, 115, 90, 96, 88, 73, 110, 66, 50, 86, 115],
  Winger: [110, 86, 76, 96, 115, 92, 58, 82, 100, 80, 76, 107, 72, 58, 50, 112, 82],
  Defender: [60, 62, 77, 54, 82, 95, 115, 77, 66, 79, 103, 76, 80, 110, 50, 64, 77],
  Keeper: [50, 62, 70, 50, 68, 72, 80, 82, 50, 89, 105, 86, 84, 91, 125, 55, 82],
};

// ── DISPLAY ──
// Orbit bounds in radians and the sky and shared HUD palette.
// Fixed sky and vertical orbit limits (radians). Horizontal look remains free.
// ── L   /   View and colors ──
// Use six-digit hex colors. Keep minimum elevation below maximum. For degrees multiply by π /
// 180 to get radians. BLUE and RED identify sides, LIME marks emphasis, POWER and PERFECT_GOLD
// identify shot feedback.
const SKY_COLOR = '#0b2045';
const MIN_ELEVATION = 0.22, MAX_ELEVATION = 0.78;
const BLUE = '#55e8ff',
  RED = '#ff505c',
  LIME = '#c1ff17',
  POWER = '#ffba52',
  PERFECT_GOLD = '#ffce3a';

// ── CONTROLS ──
// Default input codes for new players or after resetting controls.
// ── M   /   Default keys ──
// Use physical KeyboardEvent.code names or Mouse0 and Mouse2 for left and right. Keep each
// binding unique except dribble and tackle, which may deliberately share a key. Saved
// custom controls take priority until reset. Unbound digits select
// set-piece takers.
const defaults = {
  up: 'KeyW',
  left: 'KeyA',
  down: 'KeyS',
  right: 'KeyD',
  // ── Kicking ──
  // Shoot and pass share the mode toggle and persistent left or right curl. Repeating the same
  // curl clears it.
  shoot: 'Mouse0',
  pass: 'Mouse2',
  mode: 'KeyX',
  curlL: 'KeyQ',
  curlR: 'KeyE',
  // ── Movement and possession ──
  // Dribble covers tap, hold and double tap. Tackle covers poke, running
  // slide and keeper dive. Swap also cycles free-kick and penalty takers.
  sprint: 'ShiftLeft',
  jump: 'KeyF',
  dribble: 'Space',
  tackle: 'KeyR',
  swap: 'Tab',
  keeper: 'KeyG',
  plan: 'KeyT',
  lock: 'KeyL',
  // ── Practice and view ──
  // Reset restarts practice. Guide toggles hints and center recenters the camera.
  reset: 'KeyB',
  guide: 'KeyH',
  center: 'KeyC',
  pause: 'Escape',
};

// ── MY CAREER  /  Progression defaults for new save files ──
// Imported players at or above this OVR start in the Championship or Crown League.
// Used once when placing a new roster. Does not affect promotions or transfers.
const CAREER_TOP_TWO_MIN_OVR = 86;

// Stored per career. Existing players retain their agreed progression rate.
const CAREER_RULES = {
  points: 10,          // Attribute points for EACH level gained (1–100).
  traitEvery: 2,       // Trait at levels 2, 4, 6... (1–20).
  firstXP: 170,        // XP from level 1 to 2.
  stepXP: 12,          // Extra XP needed per successive level.
  maxXP: 420,          // Cap on one level's XP cost.
};
