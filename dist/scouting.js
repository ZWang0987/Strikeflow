'use strict';
// ── SCOUTING   /   Editor and player viewer ──
// Each rating and trait belongs to one category. Change the group order here without reordering
// RATINGS in tuning.js.

// Presentation order only. The underlying RATINGS array also indexes old
// presets and saved players, so never reorder it for a menu change.
const PLAYER_CATEGORIES = [
  {
    name: 'Positioning & runs',
    stats: [
      ['positioning', 'Positioning', 'Marking and recovery to shape'],
      ['offBall', 'Off-ball movement', 'Attacking runs into open lanes'],
    ],
    traits: ['adaptability', 'space', 'poacher', 'overlap', 'anchor'],
  },
  {
    name: 'Pace & stamina',
    stats: [
      ['speed', 'Speed', 'Sprint without possession'],
      ['carry', 'Speed with ball', 'Sprint in possession'],
      ['acceleration', 'Acceleration', 'Time to reach running speed'],
      ['stamina', 'Stamina', 'Longer sprints and faster recovery'],
    ],
    traits: ['sprinter', 'marathon', 'engine'],
  },
  {
    name: 'Ball control',
    stats: [
      ['dribble', 'Dribble', 'Tighter touches and faster skill recovery'],
      ['receiving', 'Pass receiving', 'First touch and control of high balls'],
    ],
    traits: ['dancer', 'dribbler', 'pressproof', 'efficientDribbler', 'trap', 'velvet'],
  },
  {
    name: 'Shooting',
    stats: [
      ['strength', 'Shot strength', 'Power shot'],
      ['finesse', 'Finesse', 'More bend, tighter finish toward your aim'],
      ['tec', 'TEC', 'Green and gold timing'],
    ],
    traits: ['header', 'direct', 'predator', 'rocket', 'sniper', 'compass', 'outside'],
  },
  {
    name: 'Passing',
    stats: [
      ['passing', 'Passing', 'Range, pace and through-ball control'],
      ['passAccuracy', 'Pass accuracy', 'Tighter landing radius with Vision'],
      ['vision', 'Vision', 'Longer leads and less pass error'],
    ],
    traits: ['quickpass', 'perfect', 'outlet', 'scan'],
  },
  {
    name: 'Defending',
    stats: [
      ['defense', 'Defense', 'Tackle reach, AI attempts and success'],
      ['interception', 'Interception', 'Read challenges and cut out passes'],
    ],
    traits: ['wall', 'golden', 'chaser', 'hunter', 'thief', 'slide', 'quickSlide'],
  },
  {
    name: 'Goalkeeping',
    stats: [
      ['keeping', 'Goalkeeping', 'Reaction, dive speed and save reach'],
    ],
    traits: ['keeper', 'diver', 'sweeper'],
  },
];
const STAT_ROWS = PLAYER_CATEGORIES.flatMap(group => group.stats);

// Each panel has a football explanation and a readout from the live settings.
// Use the same attributes() and position multipliers as the match.
// ── Rating explanations ──
// These descriptions explain match effects. The actual computations are in stats.js and
// match.js. Update the examples after a balance change.
const statHelp = {
  dribble: [
    'The ball stays closer during changes of direction. Higher control gives most feints longer to beat a standing challenge and shortens the cooldown after an offensive move.',
    a => 'Touch control ' + tuningPercent(a.closeControl) + ' · Skill cooldown ' + tuningPercent(a.recovery) + ' of base'
  ],
  tec: [
    'Higher TEC lets you release earlier or later and still hit green. Gold sits inside green and speeds up the same shot path. These timings are for a regular attempt outside Predator focus range.',
    a => {
      const gold = perfectShotWindow(a);
      return 'Green ' + Math.round(a.early*1000) + '–' + Math.round(a.late*1000) + ' ms' +
        (gold ? ' · Gold ' + Math.round(gold.start*1000) + '–' + Math.round(gold.end*1000) + ' ms' : '');
    }
  ],
  strength: [
    'Raises the speed ceiling for normal and power shots. A low, well-timed hit makes the most of the extra pace. Lifting the ball costs forward speed. AI attackers also consider strength when deciding whether to shoot from distance.',
    a => 'Normal ' + shotSpeedLimit(a,false).toFixed(1) + ' m/s · Power ' + shotSpeedLimit(a,true).toFixed(1) + ' m/s before bonuses'
  ],
  finesse: [
    'On a curling shot, higher Finesse adds sidespin and adjusts the starting direction so the finish stays closer to the crosshair. It also adds bend to curled passes. Straight power strikes ignore curl.',
    a => 'Bend factor ' + tuningPercent(a.bend) + ' of base'
  ],
  speed: [
    'Determines how fast you move without possession, including recovery runs, pressing and chasing through balls. Acceleration controls how quickly you reach that pace. Once you control the ball, Speed with ball takes over.',
    a => 'Off-ball sprint ' + a.sprint.toFixed(2) + ' m/s'
  ],
  carry: [
    'Sets running and sprinting pace while you have the ball. It works independently of off-ball Speed. At equal ratings a player carries at ' + tuningPercent(CARRY_RATIO) + ' of their free-running speed.',
    a => 'Sprint in possession ' + a.carry.toFixed(2) + ' m/s'
  ],
  stamina: [
    'Higher endurance slows the drain from sprinting and AI pressing. Recovery speeds up between efforts. A slide or a dribble still has its own fixed cost. Exhaustion temporarily prevents sprinting.',
    a => 'Off-ball sprint costs ' + tuningPercent(TUNE.stamina.normalDrain/a.endurance) + ' per second · Rest restores ' + tuningPercent(TUNE.stamina.recovery*a.regen) + ' per second'
  ],
  defense: [
    'Extends tackle reach and width. Under AI control, higher Defense increases attempts and the chance of winning the ball. CB, LB, RB and CDM commit most often. Midfielders are more selective, and forwards and CAM usually contain. Shielding the ball and tight dribbling help against the CPU. Manual tackles still depend on your timing and angle. A foul check happens only after a late challenge catches the player. At 100 Defense that check has a 25% chance by default. At 200 Defense, or with Golden Defense, it falls to zero.',
    a => 'Tackle reach ' + tuningPercent(a.reach) + ' of base · Late-contact foul risk ' + tuningPercent(a.foulChance)
  ],
  passing: [
    'Adds pace and distance to deliveries and helps weight a lead pass. Longer leads leave more room for error. Passing reduces this spread alongside Pass accuracy and Vision. Pitch size still caps range.',
    a => 'Delivery factor ' + tuningPercent(a.delivery) + ' · Range factor ' + tuningPercent(a.range)
  ],
  passAccuracy: [
    'Tightens the landing circle when you aim ahead of a teammate. Accuracy accounts for 60% of precision and Vision for 40%. At 200 in both, the lead adds no random scatter. A defender can still intercept.',
    a => 'Lead error ' + tuningPercent(a.accuracy) + ' of the base spread'
  ],
  offBall: [
    'AI teammates seek space, push higher in attack and time their runs around the offside line. Positioning also helps them judge when to go. To improve raw sprint speed, raise Speed.',
    a => 'Attacking run factor ' + tuningPercent(a.runs) + ' of base'
  ],
  receiving: [
    'A better receiver can meet a higher or more distant pass and cushion a hard delivery with less bounce away from the feet. A clean first touch also gives a brief shield against a challenge. Jump height uses the higher of Pass receiving and Interception.',
    a => 'First-touch factor ' + tuningPercent(a.receive) + ' of base'
  ],
  positioning: [
    'Helps AI players read the line, recover toward their formation and follow a dangerous runner. Attackers use it together with Off-ball movement to time runs before the ball is released.',
    a => 'Positioning factor ' + tuningPercent(a.position) + ' of base'
  ],
  acceleration: [
    'Makes velocity respond faster when you start, stop or turn. It helps you reach a loose ball first over short distances. Your sustained pace still depends on Speed or Speed with ball.',
    a => 'Movement response ' + tuningPercent(a.accel) + ' of base'
  ],
  vision: [
    'Widens the angle for finding a teammate and gives more weight to clear passing lanes. It also lets you lead a run farther and reduces the landing spread. Pass accuracy and Passing contribute to the limit below.',
    a => 'Maximum lead ' + a.leadLimit.toFixed(1) + ' m within pass range'
  ],
  interception: [
    'Improves the read on an incoming ball and the range for cutting it out. AI defenders anticipate the carrier, close a lane earlier and spend less time waiting to commit to a challenge. Jump height uses the higher of Interception and Pass receiving.',
    a => 'Read factor ' + tuningPercent(a.read) + ' · AI challenge delay ' + tuningPercent(1/a.read) + ' of base'
  ],
  keeping: [
    'Helps the keeper react earlier, move across goal and reach shots on a dive. Small-team keepers also use it to read penalties. Difficulty, shot speed and the keeper’s position still matter.',
    a => 'Save factor ' + tuningPercent(a.saves / STANDARD.saves) + ' of a 50-rated keeper'
  ]
};

// ── Trait explanations ──
// Keep keys aligned with TRAITS. Prefer reading live tuning values for numerical descriptions.
const traitHelp = {
  adaptability: 'Equip this to remove the secondary and out-of-position reductions from every rating. A striker with 150 Shot strength keeps 150 at midfield, center back or goalkeeper. Your main role, backup roles and actual Goalkeeping rating stay the same. Removing the trait restores the usual position rules.',
  compass: 'Release in green or gold with curl selected. The shooter offsets the initial direction to leave only ' + tuningPercent(TUNE.traits.compass) + ' of the remaining sideways error after Finesse correction. A late release loses this correction.',
  dancer: 'Start a feint before a standing poke reaches you. Most feints, stepovers and body cuts gain ' + Math.round(TUNE.traits.dancer * 1000) + ' ms of evasion time. A knock-on still requires moving past the defender’s side. Slides use a separate contact check.',
  marathon: 'Applies during a controlled sprint with the ball. At 50 Stamina the base cost per second is ' +
    tuningPercent(TUNE.stamina.marathonDrain) + ' with this trait and ' + tuningPercent(TUNE.stamina.ballDrain) + ' without it. ' +
    (TUNE.stamina.marathonDrain === TUNE.stamina.ballDrain ? 'Both are equal in this build. ' : '') +
    'Stamina rating scales the cost. Sprinting to a loose pass and performing a skill move use their usual costs.',
  efficientDribbler: 'Each offensive move spends ' + tuningPercent(TUNE.stamina.efficientCost) + ' of a full bar instead of ' + tuningPercent(TUNE.stamina.dribbleCost) + '. This covers all five move slots, including a double tap. Sprint drain and slide cost stay the same.',
  quickSlide: 'At full stamina you can slide again after ' + (TUNE.tackles.slideRest*TUNE.traits.quickSlide).toFixed(2) + ' s. The same reduction applies to extra wait caused by fatigue. Slide reach, the initial recovery and the energy cost stay the same.',
  quickpass: 'Play the next pass within one second of receiving for a ' + tuningPercent(TUNE.traits.quickPass - 1) + ' delivery boost. This helps one-touch combinations. The AI also gets a better read on when to release a pass.',
  thief: 'A standing poke starts a ' + TUNE.cooldown.thiefPoke + ' s cooldown instead of ' + TUNE.cooldown.poke + ' s. You can challenge again sooner after a miss. The slide timer is separate.',
  outlet: 'Select an aerial pass to bring a more distant teammate into targeting range. The pitch limit still applies, so the biggest benefit is a diagonal switch on a large field. Ground pass range stays the same.',
  diver: 'At full stretch, base dive reach rises from ' + TUNE.saves.diving + ' m to ' + TUNE.saves.diver + ' m before goalkeeper scaling. Penalty dives also get extra reach. You still need to dive in the right direction.',
  velvet: 'After controlling a teammate’s pass you get an extra ' + Math.round(TUNE.feedback.velvet*1000) + ' ms of protection against tackles. Use that moment to turn or lay off the ball. Picking up a loose ball does not trigger it.',
  header: 'Meet a lofted ball with your head during a jump to redirect it toward your aim. Header adds ' + tuningPercent(TUNE.aerial.headerBoost - 1) + ' speed after the normal limit, sending the ball farther on attack or defense.',
  direct: 'A first-time attempt or a shot within ' + TUNE.traits.directWindow + ' s of receiving gains ' + tuningPercent(TUNE.traits.directPower-1) + ' extra shot power. Taking another touch can use up the window. Normal timing still matters.',
  predator: 'Inside ' + TUNE.traits.predatorRange + ' m of the goal center the green window gains ' + Math.round(TUNE.traits.predatorTiming*1000) + ' ms on each end. TEC still sets the base timing and the width of gold.',
  outside: 'Adds ' + tuningPercent(TUNE.traits.curl-1) + ' to the shot bend factor and ' + tuningPercent(TUNE.traits.outside-1) + ' to aerial pass curl. Select a curve direction for the bonus to show. Straight line passes remain straight.',
  rocket: 'Choose power mode for ' + tuningPercent(TUNE.traits.rocketPower-1) + ' extra shot power. The distance before the ball begins losing extra pace also grows by ' + tuningPercent(TUNE.traits.rocketRange-1) + '. A straight drive makes best use of it.',
  sprinter: 'When sprinting below ' + TUNE.traits.sprinterUntil + ' m/s, acceleration response is multiplied by ' + TUNE.traits.sprinter + '. This helps the first few strides after a stop or turn. The usual top speed still applies.',
  pressproof: 'Touch control rises by ' + tuningPercent(TUNE.traits.pressControl-1) + ' and the cooldown after offensive moves takes ' + tuningPercent(TUNE.traits.pressRecovery) + ' of its usual time. It helps you turn under pressure and chain a second move.',
  slide: 'Base forward reach grows from ' + TUNE.tackles.slideRange + ' to ' + TUNE.tackles.slideSpecialistRange + ' m, the contact area widens and you recover from the ground sooner. Quick Slide controls the separate wait before sliding again.',
  scan: 'A wider targeting cone makes diagonal outlets easier to find. The player gives more weight to clear lanes, gains up to ' + TUNE.traits.scanLead + ' m of extra lead and keeps ' + tuningPercent(TUNE.traits.scanError) + ' of the usual lead error.',
  anchor: 'When teammates attack, this AI player holds a deeper supporting position outside the forward line. On a turnover they anticipate the runner and give more weight to marking them. Useful for a holding midfielder.',
  overlap: 'With your team in possession on the same flank, a wide AI player outside the forward line runs ahead of the carrier. A central player or a teammate on the far side stays in the usual shape.',
  hunter: 'For ' + TUNE.aiPlay.hunterTime + ' s after a turnover, an AI player within ' + TUNE.aiPlay.hunterRange + ' m can join the press even when another teammate is closest. This can leave their original mark free.',
  sweeper: 'The AI keeper supports play farther from the line. They can claim a through ball across a wider and deeper area and rush out faster on a breakaway. A failed rush leaves more space behind.',
  chaser: 'The AI is more likely to become the primary pursuer. Within ' + TUNE.aiPlay.chaserRange + ' m it can also leave its mark to press the carrier alongside another teammate. This can open a passing lane behind it.',
  space: 'Adds ' + TUNE.traits.spaceRuns.toFixed(2) + ' to the AI run factor. The player looks for a passing lane, pushes higher in possession and times runs around the last defender. Poacher handles the burst after a lead pass.',
  trap: 'Multiplies first-touch ability by ' + TUNE.traits.trap + '. The receiver can meet a pass sooner, control higher balls and take a softer touch on fast deliveries. While jumping, the reach of your boots increases by ' + tuningPercent(TUNE.aerial.trapReach - 1) + ' for a midair trap.',
  wall: 'Adds ' + tuningPercent(TUNE.traits.wallReach-1) + ' to tackle reach and ' + tuningPercent(TUNE.traits.wallRead-1) + ' to interception reads. This helps block lanes and time challenges. Late contact still uses the player’s foul risk.',
  dribbler: 'Beat a standing challenge with a timed feint to stun the tackler for ' + TUNE.traits.dribblerStun + ' s. A successful rainbow over a marker stuns for ' + TUNE.traits.rainbowStun + ' s. The move must actually beat the defender.',
  perfect: 'Adds ' + TUNE.traits.perfectRange + ' to the range factor and reduces lead error to ' + tuningPercent(TUNE.traits.perfectError) + ' of its usual size. Pitch limits, pass direction and interceptions still apply.',
  engine: 'Whenever you recover stamina, the refill rate rises by ' + tuningPercent(TUNE.traits.engine-1) + '. Ease off sprint to recharge sooner. The cost of a sprint, dribble or slide stays the same.',
  poacher: 'The intended receiver and a second runner can each gain ' + tuningPercent(TUNE.traits.poacher-1) + ' speed while moving toward a led pass. Each needs the trait. The boost ends on possession, exhaustion, a skill move or turning away. It also affects pass weighting.',
  golden: 'Late leg contact from a poke or slide cannot trigger a foul, even in the penalty area. The challenge can still miss, cost stamina or leave the defender recovering. Normal tackling reach applies.',
  keeper: 'Raises the goalkeeper’s save factor by ' + tuningPercent(TUNE.traits.keeper-1) + ' and improves anticipation of where the shot crosses the goal. This helps the keeper start earlier and cover more ground. Diving specialist adds separate reach.',
  sniper: 'Keeps ' + tuningPercent(TUNE.traits.sniperError) + ' of normal late-shot scatter and adds ' + tuningPercent(TUNE.traits.sniperSpin-1) + ' to the spin of curling shots. It works in open play too. An early release can still be underpowered.'
};

function scoutNode(parent, tag, cls, text) {
  const item = document.createElement(tag);
  item.className = cls;
  if (text != null) item.textContent = text;
  if (tag === 'button') item.type = 'button';
  parent?.append(item);
  return item;
}
function closePlayerDetails() {
  for (const id of ['attributeDialog', 'profileDialog']) {
    const dialog = document.getElementById(id);
    if (dialog?.open) dialog.close();
  }
}
// ── Expandable help ──
// Show the current draft or lineup context when a help button opens. Preserve keyboard dismissal
// and focus.
function helpButton(kind, key, draft) {
  const b = scoutNode(null, 'button', 'attributeInfo', 'i');
  const name = kind === 'stat' ? STAT_ROWS.find(row => row[0] === key)[1] : TRAITS[key][0];
  b.title = 'How ' + name + ' works';
  b.setAttribute('aria-label', b.title);
  b.setAttribute('aria-haspopup','dialog');
  // Resolve the current draft on click, even after a different preset loads.
  b.onclick = () => showAttribute(kind, key, draft());
  return b;
}
function scoutHeading(dialog, label, name, titleId) {
  dialog.replaceChildren();
  const top = scoutNode(dialog, 'div', 'scoutHeading');
  const identity = scoutNode(top, 'div', 'scoutIdentity');
  scoutNode(identity, 'div', 'scoutLabel', label);
  scoutNode(identity, 'h2', '', name).id = titleId;
  const close = scoutNode(top, 'button', 'scoutClose', '×');
  close.setAttribute('aria-label','Close ' + name);
  close.onclick = () => dialog.close();
  return top;
}
const displayRating = n => String(Math.round(n*100)/100);
// ── Details and comparison ──
// Display rounding leaves saved ratings unchanged. Check the player at main, secondary and
// unrelated positions.
function showAttribute(kind, key, player, role) {
  const dialog = document.getElementById('attributeDialog');
  const ratings = adjusted(player, role);
  if (kind === 'stat') {
    const title = STAT_ROWS.find(row => row[0] === key)[1];
    const [description, effect] = statHelp[key];
    const level = role ? 'Rating at ' + role : 'Rating';
    scoutHeading(dialog, level + '  ·  ' + displayRating(ratings[key]) + ' / ' + MAX_RATING, title, 'attributeTitle');
    scoutNode(dialog, 'p', '', description);
    scoutNode(dialog, 'p', 'scoutEffect', effect(attributes(ratings, player.traits)));
    scoutNode(dialog, 'p', 'scoutNote', '50 is the baseline. 100 is A level. Higher ratings are elite, up to 200. Values include equipped traits.');
  } else {
    const equipped = player.traits.includes(key);
    scoutHeading(dialog, equipped ? 'Trait  ·  Equipped' : 'Trait  ·  Available', TRAITS[key][0], 'attributeTitle');
    scoutNode(dialog, 'p', '', traitHelp[key]);
    scoutNode(dialog, 'p', 'scoutEffect', TRAITS[key][1]);
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}

// Opening the preview never changes a pick. The primary action reuses the
// directory assignment path so swaps, auto-advance and guest picks stay in sync.
function showPlayer(player, role, red, action, choose) {
  const dialog = document.getElementById('profileDialog');
  const ratings = adjusted(player, role), factor = fit(player, role);
  const original = overall(player.ratings);
  const roles = [player.main, ...player.subs].join('  /  ');
  const top = scoutHeading(dialog, (player.num ? '#' + player.num + '   ·   ' : '') + roles, player.name, 'profileTitle');
  top.prepend(squadPortrait(player, red, (role || player.main) === 'GK'));
  const strip = scoutNode(dialog, 'div', 'scoutStrip');
  const fitText = role === player.main ? 'Main position' :
    hasAdaptability(player) ? 'Adaptability  ·  100% ratings' :
    (player.subs.includes(role) ? 'Secondary' : 'Out of position') + '  ' + fitLabel(factor);
  scoutNode(strip,'span','', role ? role + '  ·  ' + fitText : 'Main position  ·  ' + player.main);
  scoutNode(strip,'strong','', (factor !== 1 ? original + ' → ' : '') + overall(ratings) + ' OVR');
  const body = scoutNode(dialog, 'div', 'scoutBody');
  const count = player.traits.length;
  const caption = count ? count + (count === 1 ? ' trait' : ' traits') + ' equipped' : 'No traits equipped';
  scoutNode(body,'h3','', (factor === 1 ? 'Ratings' : 'Base → ' + role) + '  ·  ' + caption);
  const grid = scoutNode(body, 'div', 'scoutStats');
  for (const group of PLAYER_CATEGORIES) {
    const bundle = scoutNode(grid, 'div', 'scoutCategory');
    scoutNode(bundle, 'h4', '', group.name);
    for (const [key, label] of group.stats) {
      const rating = ratings[key];
      const row = scoutNode(bundle, 'button', 'scoutStat');
      row.setAttribute('aria-haspopup','dialog');
      row.title = 'How ' + label + ' works';
      scoutNode(row, 'span', '', label);
      const value = (factor !== 1 ? player.ratings[key] + ' → ' : '') + displayRating(rating);
      scoutNode(row, 'strong', rating > 100 ? 'scoutElite' : '', value);
      const track = scoutNode(row, 'span', 'scoutTrack');
      scoutNode(track, 'span', '').style.width = (100 * rating/MAX_RATING) + '%';
      row.onclick = () => showAttribute('stat',key,player,role);
    }
    const equipped = group.traits.filter(key => player.traits.includes(key));
    if (!equipped.length) continue;
    const badges = scoutNode(bundle,'div','scoutTraits');
    for (const key of equipped) {
      const badge = scoutNode(badges,'button','',TRAITS[key][0]);
      badge.setAttribute('aria-haspopup','dialog');
      badge.onclick = () => showAttribute('trait',key,player,role);
    }
  }
  scoutNode(body,'h3','', 'Dribble moves');
  const moves = scoutNode(body,'div','scoutMoves');
  for (const [key, [label, choices]] of Object.entries(LOADOUT)) {
    const move = scoutNode(moves,'div','');
    scoutNode(move,'span','',label);
    scoutNode(move,'strong','',MOVES[player.moves?.[key] || choices[0]]);
  }
  const footer = scoutNode(dialog, 'div', 'scoutFooter');
  scoutNode(footer,'span','', 'Select a rating or trait for details.');
  const back = scoutNode(footer,'button','scoutBack','Back');
  back.onclick = () => dialog.close();
  if (choose) scoutNode(footer,'button','scoutAssign',action).onclick = () => {
    dialog.close();
    choose();
  };
  dialog.showModal();
  dialog.scrollTop = 0;
}
