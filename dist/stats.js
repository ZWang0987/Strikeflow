'use strict';
// ── PLAYER STATS   /   From editor values to match attributes ──
// Edit tuning.js for global balance. Change names, swatches and move choices here. Detailed
// descriptions live in scouting.js.

// Shared balance settings load first from tuning.js.
// Use the final green bounds after TEC and traits. Keep green edges visible
// even with a large custom width or a very low TEC rating.
function perfectShotWindow(stats) {
  if (PERFECT_SHOT_WINDOW_MS <= 0 || PERFECT_SHOT_BONUS_PERCENT <= 0) return null;
  const extra = ((stats.tec ?? 50) - 50) / 50 * PERFECT_SHOT_TEC_MS_PER_50;
  const width = Math.max(1, PERFECT_SHOT_WINDOW_MS + extra);
  const half = Math.min(width / 2000, (stats.late - stats.early) * TUNE.shooting.goldHalfCap);
  if (!(half > 0)) return null;
  const center = (stats.early + stats.late) / 2;
  return { start: center - half, end: center + half };
}
function isPerfectShot(held, stats) {
  const zone = perfectShotWindow(stats);
  // Include exact boundary timestamps despite floating point rounding.
  return !!zone && held >= zone.start - 1e-9 && held <= zone.end + 1e-9;
}
const PERFECT_SHOT_FACTOR = 1 + PERFECT_SHOT_BONUS_PERCENT / 100;

// The editor, aim preview, and actual shot share the same speed ceiling.
// Keep the multiplier separate from individual ratings and pass speed.
// ── Speed ceiling ──
// Normal and power modes have separate ceilings. Gold uses a separate flight clock in match.js.
function shotSpeedLimit(stats, power) {
  return (power ? TUNE.shooting.powerSpeed : TUNE.shooting.normalSpeed) * stats.power * SHOT_SPEED_MULTIPLIER;
}

// STRIKEFLOW • Player rules. This file contains no DOM access. Both the editor
// and the match engine use these functions, so changes affect both previews.
// ── Rating bounds ──
// The editor, saved profiles and multiplayer validator share the same range. Check all three
// before changing a bound.
const MIN_RATING = 0,
  BASE_RATING = 50,
  MAX_RATING = 200;
function buildRatings(values = []) {
  return Object.fromEntries(RATINGS.map((key, i) => [key, values[i] ?? BASE_RATING]));
}
// Speed and carry are independent, including at zero and at the elite cap.
function setRating(ratings, key, value) {
  if (!RATINGS.includes(key) || !Number.isFinite(value)) return;

  ratings[key] = Math.max(MIN_RATING, Math.min(MAX_RATING, Math.round(value)));
}

// Ratings are literal until the match starts. Penalize the entire rating
// vector first (including scores below 50), then apply the same curves.
// The second segment gives specialists an edge without zero recovery times.
// ── Roles and traits ──
// Keep identifiers stable. Each trait pairs its display name with a short description. The
// gameplay effect belongs in attributes or match.js.
const POSITIONS = ['ST', 'LW', 'RW', 'CAM', 'LM', 'RM', 'CM', 'CDM', 'LB', 'RB', 'CB', 'GK'];
// Trait descriptions use the effective numbers from tuning.js.
const tuningPercent = value => Math.round(value * 1000) / 10 + '%';
const TRAITS = {
  // Technical, tactical and heightened, anime-style skills. Every effect is opt-in.
  adaptability: ['Adaptability', 'Keep all 17 ratings at full strength in every position, including goalkeeper.'],
  compass: ['Compass', TUNE.traits.compass === 0.5
    ? 'Halves the remaining sideways miss on a well-timed curling shot.'
    : 'Keeps ' + tuningPercent(TUNE.traits.compass) + ' of the sideways miss on a well-timed curling shot.'],
  dancer: ['Feint artist', 'A timed footwork move can beat a standing tackle for longer.'],
  marathon: ['Ball carrier', TUNE.stamina.marathonDrain === TUNE.stamina.ballDrain
    ? 'Currently the same cost as normal sprinting in possession. Change marathonDrain to give this trait a bonus.'
    : 'Sprinting in possession uses ' + tuningPercent(TUNE.stamina.marathonDrain) +
    ' of base stamina per second instead of ' + tuningPercent(TUNE.stamina.ballDrain) + '.'],
  efficientDribbler: ['Effortless Dribbler', TUNE.stamina.efficientCost === TUNE.stamina.dribbleCost / 2
    ? 'All offensive dribbles cost half as much stamina.'
    : 'An offensive dribble costs ' + tuningPercent(TUNE.stamina.efficientCost) + ' of a full stamina bar.'],
  quickSlide: ['Quick Slide', TUNE.traits.quickSlide === 0.5
    ? 'Halves the wait between slide tackles, including the fatigue penalty.'
    : 'Wait ' + tuningPercent(TUNE.traits.quickSlide) + ' of the usual time between slide tackles.'],
  quickpass: ['Quick release', 'Pass within one second of receiving to send a faster delivery.'],
  thief: ['Toe pick', 'A standing tackle recovers faster. Slide recovery is unchanged.'],
  outlet: ['Long switch', 'Lofted passes can reach teammates ' + tuningPercent(TUNE.traits.outlet - 1) + ' farther away, up to the pitch limit.'],
  diver: ['Diving specialist', 'Gains extra reach during a goalkeeper dive.'],
  velvet: ['Velvet touch', 'Briefly shields the ball after controlling a teammate’s pass.'],
  header: ['Header', 'Redirect airborne balls farther with a stronger header.'],
  direct: ['Direct strike', 'Hit a first-time shot or shoot within ' + TUNE.traits.directWindow + ' s of receiving for a faster strike.'],
  predator: ['Predator focus', 'Inside ' + TUNE.traits.predatorRange + ' m, the green release window opens earlier and closes later.'],
  outside: ['Outside boot', 'Adds extra sidespin to curling shots and chipped passes.'],
  rocket: ['Rising drive', 'Power shots travel faster and keep their pace a little longer.'],
  sprinter: ['First step', 'Explode into a sprint from a standing start. Top speed stays the same.'],
  pressproof: ['Press resistant', 'Keeps the ball closer and recovers faster from feints.'],
  slide: ['Slide specialist', 'Slides reach farther and leave you on the ground for less time.'],
  scan: ['Field vision', 'Spots wider passing options and favors lanes away from markers.'],
  anchor: ['Anchor', 'Holds deeper when teammates attack and tracks runners on counters.'],
  overlap: ['Overlap', 'Wide defenders and midfielders sprint beyond the carrier on the near flank.'],
  hunter: ['Counterpress', 'Closes down the ball immediately after losing possession nearby.'],
  sweeper: ['Sweeper keeper', 'Starts higher and comes farther out for breakaways and through balls.'],
  chaser: ['Ball chaser', 'Leaves a mark earlier to press the ball.'],
  space: ['Off-ball movement', 'Looks for open passing lanes and runs beyond defenders.'],
  trap: ['Trap', 'Cushions passes and expands the airborne foot trap area.'],
  wall: ['Defensive wall', 'Anticipates the carrier and times longer tackles.'],
  dribbler: ['Dribbler', 'A successful feint leaves the tackler stunned for longer.'],
  perfect: ['Perfect pass', 'Extends range and leads moving teammates more accurately.'],
  engine: ['Second wind', 'Recovers stamina faster between sprints.'],
  poacher: ['Poacher', 'Run ' + tuningPercent(TUNE.traits.poacher - 1) + ' faster when closing on a pass played into space for you.'],
  golden: ['Golden Defense', 'Never concede a foul on a challenge, including in your own box.'],
  keeper: ['Quick hands', 'Reads shots earlier and stretches further on dives.'],
  sniper: ['Dead ball', 'Adds curl to placed shots and reduces scatter on late releases.'],
};
// Retain the original order for every v17 material and haircut.
// ── Appearance catalog ──
// Hair indices select branches in models.js. Preserve order for saved profiles. Accent values
// use hex colors. Gear keys identify the meshes.
const HAIRSTYLES = ['Swept', 'Buzz cut', 'Spikes', 'Curls', 'Top knot', 'Locs', 'Ponytail',
  'Curtains', 'Taper fade', 'Mohawk', 'Braids', 'Afro', 'Wolf cut', 'Side part', 'Twin buns',
  'Mullet', 'Textured crop', 'Long waves', 'Quiff'];
const BUILDS = ['Athletic', 'Lean', 'Power', 'Tall'];
const ACCENTS = { Ice:'#a0f5ff', White:'#f5fbff', Ink:'#151b2f', Lime:'#c5ff37', Gold:'#ffcf5a',
  Rose:'#ff629e', Scarlet:'#ff4d50', Violet:'#ac87ff', Ocean:'#2889fc' };
const GEAR = {
  band: 'Headband',
  sleeves: 'Arm sleeves',
  gloves: 'Gloves',
  tape: 'Wrist tape',
  armband: 'Captain band',
  visor: 'Sports glasses',
  streak: 'Hair highlights', stud: 'Ear studs', nose: 'Nose strip', mask: 'Face guard',
  paint: 'Eye black', collar: 'Neck warmer', oneSleeve: 'Left sleeve', wrap: 'Forearm wrap',
  tights: 'Compression tights', knee: 'Knee brace', sock: 'Sock tape', laces: 'Lace kit',
};
// ── Dribble catalog ──
// The left side is the internal key. The right side is the editor name. Check moveTime,
// cooldown, Match.skill and playerPose for every new move.
const MOVES = {
  step: 'Stepover',
  roll: 'Sole roll',
  scissor: 'Scissors',
  cut: 'Body feint',
  elastic: 'Elastico',
  spin: 'Roulette',
  push: 'Knock-on',
  dash: 'Lane burst',
  rainbow: 'Rainbow flick',
  scoop: 'Heel scoop',
  hop: 'Ball hop',
  drag: 'Drag back',
  vcut: 'V pull',
  croqueta: 'La Croqueta',
  heel: 'Heel to heel',
  reverse: 'Reverse elastico',
  sole: 'Sole taps',
  chop: 'Heel chop',
};
// All five controls accept the entire move catalog. Keep the previous
// default first so older saves and unassigned players keep their moves.
function moveChoices(first) {
  return [first, ...Object.keys(MOVES).filter(k => k !== first)];
}
// ── Defaults by input ──
// The argument of moveChoices is the fallback for that context. Each context still offers the
// full catalog.
const LOADOUT = {
  stand: ['Standing', moveChoices('step')],
  move: ['Moving', moveChoices('cut')],
  sprint: ['Sprinting', moveChoices('push')],
  hold: ['Hold skill', moveChoices('drag')],
  double: ['Double tap', moveChoices('rainbow')],
};
function chosen(p, context) {
  return p.profile?.moves?.[context] || LOADOUT[context][1][0];
}
function trait(p, k) {
  return !!p?.profile?.traits?.includes(k);
}
// Role preferences stay on the saved player. Only the rating multiplier changes.
// ── Position fit ──
// Main position and Adaptability retain all stats. Secondary and other roles use the two fit
// constants before rank conversion.
function hasAdaptability(profile) {
  return !!profile?.traits?.includes('adaptability');
}
function fitLabel(factor, profile, position) {
  if (factor === 1 && position && profile && profile.main !== position) return 'Full';
  return factor === 1 ? 'Main' : '−' + Math.round((1 - factor) * 100) + '%';
}
function fit(profile, position) {
  if (!profile || !position || profile.main === position || hasAdaptability(profile)) return 1;
  return profile.subs.includes(position) ? SECONDARY_FIT : OTHER_FIT;
}
function adjusted(profile, position) {
  const factor = fit(profile, position);
  return Object.fromEntries(RATINGS.map((k) => [k, profile.ratings[k] * factor]));
}
function overall(r) {
  return Math.round(RATINGS.reduce((s, k) => s + r[k], 0) / RATINGS.length);
}
// ── Attribute calculation ──
// Rank is zero at 50 and one at 100. The extra slope comes from over100Percent. Pass precision,
// challenge skill and foul chance use their own curves.
function attributes(r = buildRatings(), traits = []) {
  const rank = (k) => (r[k] <= 100 ? (r[k] - 50) / 50 : 1 + (r[k] - 100) * TUNE.ratings.over100Percent / 5000);
  const has = (k) => traits.includes(k);
  const pace = 1 + rank('speed') * TUNE.ratings.speed;
  // At equal ratings the current carry penalty is 5%. Off-ball pace never
  // enters this expression, so editing one slider cannot change the other.
  const carryBase = 1 + rank('carry') * TUNE.ratings.carry;
  const timing = rank('tec') * TUNE.shooting.techWindow;
  // Accuracy is independent of delivery pace. An older player inherits Passing.
  const accuracy = (r.passAccuracy ?? r.passing) / 200, vision = r.vision / 200;
  const precision = 0.6 * accuracy + 0.4 * vision;
  return {
    pace,
    sprint: BASE_SPRINT * pace,
    carryPace: carryBase * CARRY_RATIO,
    carry: BASE_SPRINT * carryBase * CARRY_RATIO,
    accel: 1 + rank('acceleration') * TUNE.ratings.acceleration,
    endurance: 1 + rank('stamina') * TUNE.ratings.endurance,
    regen: (1 + rank('stamina') * TUNE.ratings.regen) * (has('engine') ? TUNE.traits.engine : 1),
    // Rate the actual lineup slot after position penalties. Each 50 points
    // through 100 adds a third. The last 100 points share the final third.
    challengeSkill: (r.defense + Math.min(r.defense, 100)) / 300,
    reach: (1 + rank('defense') * TUNE.ratings.defense) * (has('wall') ? TUNE.traits.wallReach : 1),
    delivery: 1 + rank('passing') * TUNE.ratings.delivery,
    range: 1 + rank('passing') * TUNE.ratings.range + (has('perfect') ? TUNE.traits.perfectRange : 0),
    accuracy: ((1 - precision) / 0.75) ** TUNE.ratings.accuracyExponent * (1.10 - r.passing / 500) *
      (has('perfect') ? TUNE.traits.perfectError : 1) * (has('scan') ? TUNE.traits.scanError : 1),
    leadLimit: TUNE.lead.base + TUNE.lead.vision * vision + TUNE.lead.accuracy * accuracy + TUNE.lead.passing * r.passing + (has('scan') ? TUNE.traits.scanLead : 0),
    // ── Reading the ratings ──
    // For a player at their main position with no Golden Defense, late-contact foul probability
    // at Defense 100 is (1 − 100 / 200) squared with the original exponent. That gives 25%. The
    // earlier contact tests are in Match.trips.
    // This probability applies once, only after late leg contact is established.
    foulChance: has('golden') ? 0 : (1 - r.defense / 200) ** TUNE.ratings.foulExponent,
    closeControl: (1 + rank('dribble') * TUNE.ratings.control) * (has('pressproof') ? TUNE.traits.pressControl : 1),
    recovery: (1 - rank('dribble') * TUNE.ratings.recovery) * (has('pressproof') ? TUNE.traits.pressRecovery : 1),
    tec: r.tec, // Already adjusted for the selected position.
    early: TUNE.shooting.greenStart - timing,
    late: TUNE.shooting.greenEnd + timing + SHOT_WINDOW_BONUS_MS / 1000,
    power: 1 + rank('strength') * (r.strength > 50 ? TUNE.ratings.shotStrength : TUNE.ratings.weakShot),
    bend: 1 + rank('finesse') * TUNE.ratings.finesse,
    // Elite careers can reach 200. Cap aim compensation at full placement
    // so raising over100Percent never sends the finish to the opposite side.
    placement: Math.min(1, (rank('finesse') + 1) / TUNE.ratings.placementDivisor),
    compass: has('compass'),
    scatter: has('sniper') ? TUNE.traits.sniperError : 1,
    runs: 1 + rank('offBall') * TUNE.ratings.runs + (has('space') ? TUNE.traits.spaceRuns : 0),
    receive: (1 + rank('receiving') * TUNE.ratings.receive) * (has('trap') ? TUNE.traits.trap : 1),
    position: 1 + rank('positioning') * TUNE.ratings.position,
    vision: (1 + rank('vision') * TUNE.ratings.vision) * (has('scan') ? TUNE.traits.scanVision : 1),
    read: (1 + rank('interception') * TUNE.ratings.read) * (has('wall') ? TUNE.traits.wallRead : 1),
    saves: (TUNE.ratings.baseKeeping + rank('keeping') * TUNE.ratings.keeping) * (has('keeper') ? TUNE.traits.keeper : 1),
  };
}
const STANDARD = attributes();
// Each swatch holds shadow, main colour and highlight. Use the exact same
// materials in the rotating editor model and in the on-pitch renderer.
// ── Appearance colors ──
// Each triplet runs from shadow through base to highlight. Match the corresponding SWATCH_NAMES
// entries without reordering saved indices.
const MATERIALS = {
  skin: [
    ['#a46649', '#e3ab85', '#ffdcbb'],
    ['#955b4b', '#d59878', '#f7caa0'],
    ['#7d4936', '#cc875d', '#ffca96'],
    ['#794334', '#bd7655', '#eda67d'],
    ['#482720', '#92553a', '#d29167'],
    ['#341e1c', '#693d2d', '#af7051'],
  ],
  hair: [
    ['#0b0e19', '#272839', '#4e5362'],
    ['#301d19', '#633e2f', '#a7754b'],
    ['#805328', '#e6b867', '#fff2ac'],
    ['#5c7298', '#c3d7ef', '#ffffff'],
    ['#092266', '#1259d1', '#54e2ff'],
    ['#6d1520', '#d93049', '#ffa688'],
    ['#2f1857', '#8043c9', '#d6a9ff'],
    ['#04474a', '#15b8a9', '#76ffdd'],
    ['#8f3c69', '#f886ad', '#ffdae8'],
    ['#702d11', '#d9621d', '#ffbf6f'],
    ['#344044', '#849391', '#dbe3d9'],
    ['#312228', '#956858', '#e6ae89'],
  ],
  boots: [
    ['#588421', '#c6f740', '#f5ffac'],
    ['#a0acbc', '#eef6ff', '#ffffff'],
    ['#040918', '#242c3d', '#596580'],
    ['#064eab', '#18ccff', '#aefaff'],
    ['#942e11', '#ff733f', '#fff392'],
    ['#702a9d', '#de49fd', '#ffe2ff'],
  ],
};
const SWATCH_NAMES = {
  skin: ['Light', 'Warm', 'Tan', 'Bronze', 'Deep', 'Dark'],
  hair: ['Black', 'Brown', 'Gold', 'Silver', 'Blue', 'Crimson', 'Violet', 'Teal', 'Pink', 'Copper', 'Ash', 'Chestnut'],
  boots: ['Lime', 'White', 'Black', 'Aqua', 'Orange', 'Violet'],
};
// Treat saved or imported data as untrusted. Reject partial or invalid
// profiles instead of starting a match with broken stats or missing colours.

// Also accept older five-stat and eight-stat roster exports.
// ── Import and compatibility ──
// upgradeProfile fills older fields before validProfile checks the result. Keep old exports
// readable when changing defaults.
function upgradeProfile(p) {
  if (!p || typeof p !== 'object' || !p.ratings || typeof p.ratings !== 'object') return null;
  const r = p.ratings;
  if (RATINGS.slice(0, 5).some((k) => !(k in r))) return null;
  const validList = (list, allowed) => [
    ...new Set(Array.isArray(list) ? list.filter((x) => allowed.includes(x)) : []),
  ];
  const main = POSITIONS.includes(p.main) ? p.main : 'ST';
  return {
    name: p.name,
    num: p.num,
    skin: p.skin,
    hair: p.hair,
    boots: p.boots,
    main,
    subs: validList(p.subs, POSITIONS).filter((x) => x !== main),
    traits: validList(p.traits, Object.keys(TRAITS)),
    gear: validList(p.gear, Object.keys(GEAR)),
    build: BUILDS.includes(p.build) ? p.build : 'Athletic',
    accent: typeof p.accent === 'string' && Object.hasOwn(ACCENTS, p.accent) ? p.accent : 'Ice',
    style: HAIRSTYLES.includes(p.style) ? p.style : HAIRSTYLES[0],
    moves: Object.fromEntries(
      Object.entries(LOADOUT).map(([k, [, choices]]) => [
        k,
        choices.includes(p.moves?.[k]) ? p.moves[k] : choices[0],
      ])
    ),
    ratings: buildRatings(RATINGS.map((k) => r[k] ?? (k === 'carry' ? r.speed : k === 'passAccuracy' ? (r.passing ?? 50) : 50))),
  };
}
function validProfile(p) {
  return (
    !!p &&
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 12 &&
    Number.isInteger(p.num) &&
    p.num >= 1 &&
    p.num <= 99 &&
    Object.keys(MATERIALS).every((k) => Number.isInteger(p[k]) && !!MATERIALS[k][p[k]]) &&
    RATINGS.every(
      (k) => Number.isInteger(p.ratings?.[k]) && p.ratings[k] >= MIN_RATING && p.ratings[k] <= MAX_RATING
    )
  );
}

// Keep a slot for the goalkeeper at the end. Blank slots retain a neutral
// 50 in every attribute regardless of the assigned position or difficulty.
// ── Applying the lineup ──
// Use adjusted ratings for on-field effects. Keep the original roster available for the next
// formation change.
function assignProfiles(players, squad, side = 0) {
  const used = new Set();
  const names = [
    'Ren',
    'Toma',
    'Ari',
    'Dai',
    'Nico',
    'Jin',
    'Luca',
    'Theo',
    'Sol',
    'Ash',
    'Kei',
    'Rui',
    'Ivo',
    'Leo',
    'Miki',
    'Noa',
    'Nils',
    'Max',
    'Ryo',
    'Hiro',
    'Ezra',
    'Finn',
  ];
  // Practice can have a single keeper on one side and many attackers on the other.
  const n = players.filter((p) => p.team === side).length;
  for (const p of players) {
    if (side === 1 && p.team === 0) continue;
    p.name = names[p.id];
    p.ratings = buildRatings();
    p.fit = 1;
    if (p.team !== side) continue;
    const profile = upgradeProfile(squad[p.keeper ? n - 1 : p.slot]);
    if (!validProfile(profile) || used.has(profile.num)) continue;
    p.profile = profile;
    p.name = profile.name;
    p.num = profile.num;
    p.fit = fit(profile, p.position);
    p.ratings = adjusted(profile, p.position);
    p.stats = attributes(p.ratings, profile.traits);
    used.add(p.num);
  }
  for (const p of players) {
    if (p.team !== side || p.profile) continue;
    if (used.has(p.num)) {
      p.num = 1;
      while (used.has(p.num)) p.num++;
    }
    used.add(p.num);
  }
}
