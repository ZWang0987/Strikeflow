'use strict';
// ── BROWSER   /   Menu text, sound, controls and frame clock ──
// HTML ids connect this file to index.html. Use tuning.js for default bindings. Saved
// preferences can override them.
// STRIKEFLOW • Browser entry point. Binds menus, synth audio, user input
// and the frame clock. Each script shares a classic script scope.
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
if (perfectShotWindow(STANDARD))
  $('#goldTip').textContent = 'Gold follows the same path ' + PERFECT_SHOT_BONUS_PERCENT + '% faster. Higher TEC widens gold.';
// Keep the help text in sync with the same numbers used by the match.
function showTuningHints() {
  const percent = n => Math.round(n * 1000) / 10 + '%';
  $('#eliteScale').textContent = percent(TUNE.ratings.over100Percent / 100);
  $('#subReduction').textContent = percent(1 - SECONDARY_FIT);
  $('#otherReduction').textContent = percent(1 - OTHER_FIT);
  $('#secondaryRetention').textContent = percent(SECONDARY_FIT);
  $('#otherRetention').textContent = percent(OTHER_FIT);
  $('#keeperSeconds').textContent = KEEPER_LIMIT + (KEEPER_LIMIT === 1 ? ' second' : ' seconds');
  $('#loftSeconds').textContent = AIR_PASS + 's';
}
showTuningHints();

// The defaults table comes from tuning.js.
// ── Action labels ──
// Edit the displayed wording on the right. The keys on the left are shared by input dispatch and
// multiplayer.
const titles = {
  up: 'Move forward',
  left: 'Move left',
  down: 'Move backward',
  right: 'Move right',
  shoot: 'Kick · tap or hold',
  pass: 'Pass / call for ball',
  mode: 'Curve / power',
  curlL: 'Toggle left curl',
  curlR: 'Toggle right curl',
  sprint: 'Sprint',
  jump: 'Jump · header / trap',
  dribble: 'Dribble · tap, hold or double',
  tackle: 'Tackle / slide / dive',
  swap: 'Switch player / cycle taker',
  keeper: 'Keeper / outfield (11v11)',
  plan: 'Cycle mentality',
  lock: 'Player lock',
  reset: 'Reset training',
  guide: 'Toggle hints',
  center: 'Recenter view',
  pause: 'Pause',
};
const keyName = (k) =>
  ({
    Mouse0: 'LMB',
    Mouse1: 'MMB',
    Mouse2: 'RMB',
    Mouse3: 'Mouse 4',
    Mouse4: 'Mouse 5',
    Escape: 'Esc',
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'R Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'R Ctrl',
    AltLeft: 'Alt',
    AltRight: 'R Alt',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Semicolon: ';',
    Quote: "'",
    Period: '.',
    Slash: '/',
    Comma: ',',
    Backslash: '\\',
    CapsLock: 'Caps',
  })[k] || k.replace(/^Key|^Digit/, '');
let bindings = { ...defaults },
  soundOn = true,
  hints = true,
  size = 5,
  minutes = 3,
  quality = 'auto',
  level = 1,
  training = false,
  drill = 'free',
  sensitivity = 100;
// Dribbling and defending are mutually exclusive. No other actions may share
// a physical key. The same rule is used when loading or editing preferences.
function mayShare(a, b) {
  return (a === 'dribble' && b === 'tackle') || (a === 'tackle' && b === 'dribble');
}
function boundActions(code) {
  return code == null ? [] : Object.keys(bindings).filter(k => bindings[k] === code);
}
function canBind(k, code) {
  return typeof code === 'string' && !!code &&
    boundActions(code).every(other => other === k || mayShare(k, other));
}
function spareBinding(k) {
  // Prefer the displaced action's default, then any unused default. With
  // shared actions there can be more free physical keys than before.
  return !boundActions(defaults[k]).length ? defaults[k] :
    [...Object.values(defaults), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter => 'Key' + letter)]
      .find(code => !boundActions(code).length);
}
try {
  const p = JSON.parse(localStorage.getItem('strikeflow-v1'));
  if (p) {
    if (Number.isFinite(p.sensitivity)) sensitivity = clamp(p.sensitivity, 30, 150);
    soundOn = p.sound !== false;
    hints = p.hints !== false;
    if ([1, 3, 5, 11].includes(p.size)) size = p.size;
    if (DURATIONS.includes(p.minutes)) minutes = p.minutes;
    if (['auto', 'high', 'fast'].includes(p.quality)) quality = p.quality;
    if (LEVELS[p.level]) level = p.level;
    const old = p.bindings || {};
    // Upgrade the original default once without overwriting custom shortcuts.
    if (!p.modeVersion && old.mode === 'ControlLeft' && !Object.values(old).includes('KeyX'))
      old.mode = 'KeyX';
    // v41 used one skill/tackle key. Migrate stock keys as a group so E,
    // R and F can trade places. Keep a custom shared key for dribbling.
    if (!old.dribble && !old.tackle) {
      const previousSkill = old.jump ? 'KeyE' : 'Space';
      if (old.burst && old.burst !== previousSkill) old.dribble = old.burst;
      if (old.swap === 'KeyF') delete old.swap;
      if (old.jump && old.curlR === 'KeyR') delete old.curlR;
      if (!old.jump && old.reset === 'KeyR') delete old.reset;
      if (old.jump === 'Space') delete old.jump;
    } else if (!p.aerialKeys && old.jump === 'Space' && old.dribble === 'KeyF') {
      // Upgrade the v42 stock pair together. Preserve partial custom layouts.
      // A later deliberate swap back to the old pair survives a reload.
      delete old.jump;
      delete old.dribble;
    }
    // Reserve intentional bindings first, including a shared dribble/tackle
    // key. Resolve incompatible duplicates from old or manually edited saves.
    const actions = Object.keys(defaults);
    bindings = Object.fromEntries(actions.map(k => [k, null]));
    for (const key of actions) {
      const code = old[key] || (key === 'pass' && old.orbit ? defaults.pass : null);
      if (typeof code === 'string' && canBind(key, code)) bindings[key] = code;
    }
    for (const key of actions) {
      if (!bindings[key] && canBind(key, defaults[key])) bindings[key] = defaults[key];
    }
    for (const key of actions) {
      if (!bindings[key]) bindings[key] = spareBinding(key);
    }
  }
} catch {}
// ── Saved preferences ──
// Preserve storage keys and handle older values when changing defaults. Player records live in
// players.js.
function save() {
  try {
    localStorage.setItem(
      'strikeflow-v1',
      JSON.stringify({
        bindings,
        modeVersion: 2,
        aerialKeys: true,
        sound: soundOn,
        hints,
        size,
        level,
        sensitivity,
        minutes,
        quality,
      })
    );
  } catch {}
}
let audio, noiseBuffer;
function unlock() {
  if (!soundOn) return;
  try {
    if (!audio) audio = new AudioContext();
    StadiumAudio.init(audio);
    StadiumAudio.update(audio, soundOn, scene, game);
    if (audio.state === 'suspended') audio.resume();
  } catch {}
}
// ── Synthesized sound ──
// voice sweeps between two frequencies in Hz. Duration and delay use seconds. rush adds filtered
// noise. Use tuning.js audio for gains.
function sound(name, delay = 0) {
  if (!soundOn || !audio) return;
  if (StadiumAudio.effect(name) !== false) return;
  const at = audio.currentTime + delay;
  function voice(f, g, t, v, type = 'sine', offset = 0) {
    const o = audio.createOscillator(),
      a = audio.createGain(),
      s = at + offset;
    o.type = type;
    o.frequency.setValueAtTime(f, s);
    o.frequency.exponentialRampToValueAtTime(g, s + t);
    a.gain.setValueAtTime(0.0001, s);
    a.gain.exponentialRampToValueAtTime(v, s + 0.007);
    a.gain.exponentialRampToValueAtTime(0.0001, s + t);
    o.connect(a);
    a.connect(StadiumAudio.output || audio.destination);
    o.start(s);
    o.stop(s + t + 0.01);
  }
  function rush(d, v, f, end) {
    // Reuse a noise buffer so a shot doesn't allocate and randomize a new one.
    const n = audio.createBufferSource();
    if (!noiseBuffer || noiseBuffer.duration < d) {
      noiseBuffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * Math.max(0.6, d)), audio.sampleRate);
      const u = noiseBuffer.getChannelData(0);
      for (let i = 0; i < u.length; i++) u[i] = Math.random() * 2 - 1;
    }
    const b = noiseBuffer;
    const filt = audio.createBiquadFilter(),
      a = audio.createGain();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(f, at);
    filt.frequency.exponentialRampToValueAtTime(end, at + d);
    a.gain.setValueAtTime(0.0001, at);
    a.gain.linearRampToValueAtTime(v, at + d * 0.12);
    a.gain.exponentialRampToValueAtTime(0.001, at + d);
    n.buffer = b;
    n.connect(filt);
    filt.connect(a);
    a.connect(StadiumAudio.output || audio.destination);
    n.start(at, 0, d);
  }
  switch (name) {
    case 'tap':
      voice(590, 810, 0.09, TUNE.audio.clickVolume);
      break;
    case 'select':
      voice(360, 640, 0.16, 0.085);
      voice(880, 990, 0.15, 0.065, 'sine', 0.065);
      break;
    case 'rainbow':
      voice(265, 885, 0.32, 0.09);
      rush(0.34, 0.2, 300, 2800);
      break;
    case 'dribble':
      voice(105, 52, 0.11, TUNE.audio.dribble);
      break;
    case 'start':
      voice(1270, 1580, 0.31, 0.064);
      voice(1490, 1520, 0.38, 0.04);
      break;
    case 'tackle':
      rush(0.22, TUNE.audio.tackleNoise, 450, 70);
      voice(130, 42, 0.2, TUNE.audio.tackle);
      break;
    case 'pass':
      voice(180, 46, 0.22, TUNE.audio.pass);
      rush(0.19, TUNE.audio.passNoise, 2800, 290);
      break;
    case 'dash':
      rush(0.35, 0.4, 920, 3500);
      voice(98, 360, 0.21, 0.12, 'triangle');
      break;
    case 'charge':
      voice(155, 1090, 0.66, TUNE.audio.charge, 'triangle');
      rush(0.55, 0.11, 100, 1600);
      break;
    case 'ready':
      voice(740, 1480, 0.18, TUNE.audio.ready);
      break;
    case 'driveOn':
      voice(230, 580, 0.14, 0.08, 'triangle');
      voice(570, 920, 0.1, 0.041, 'sine', 0.05);
      break;
    case 'power':
      voice(180, 31, 0.49, TUNE.audio.power);
      voice(104, 37, 0.62, 0.4, 'triangle');
      rush(0.16, 0.66, 8000, 890);
      rush(0.51, 0.65, 2580, 100);
      voice(1520, 290, 0.29, 0.065, 'triangle');
      break;
    case 'shot':
      voice(220, 38, 0.32, TUNE.audio.shot);
      rush(0.45, 0.54, 4700, 110);
      voice(88, 37, 0.48, 0.3, 'triangle');
      break;
    case 'flow':
      voice(270, 30, 0.55, TUNE.audio.timed);
      voice(92, 31, 0.68, 0.34, 'triangle');
      rush(0.65, 0.76, 6800, 140);
      voice(1350, 110, 0.4, 0.085, 'triangle');
      break;
    case 'goal':
      rush(2.4, TUNE.audio.goalNoise, 800, 1200);
      [330, 494, 660, 830, 988].forEach((f, i) => voice(f, f * 1.003, 0.7, TUNE.audio.goalVolume, 'triangle', i * 0.073));
      break;
    case 'end':
      voice(1280, 1360, 0.3, 0.06);
      voice(1270, 1340, 0.7, 0.07, 'sine', 0.33);
      break;
  }
}
// ── Mouse sensitivity ──
// The slider percentage becomes a gain. Horizontal and vertical response are in the camera
// group.
const field = $('#field'),
  renderer = new Renderer(field);
function updateGain() {
  renderer.gain = sensitivity / 100;
  $('#sensitivity').value = sensitivity;
  $('#gain').textContent = sensitivity + '%';
}
$('#sensitivity').oninput = (e) => {
  sensitivity = Number(e.target.value);
  updateGain();
  save();
};
updateGain();
const input = {
  held: new Set(),
  has: (k) => input.held.has(k),
  label: (k) => keyName(bindings[k]),
  get hints() {
    return hints;
  },
};
let game = null,
  scene = 'home',
  returnTo = 'home',
  listening = '',
  index = -1,
  prev = 0;
setDurationOptions($('#minutes'), minutes);
$('#minutes').onchange = (e) => {
  minutes = Number(e.target.value);
  save();
};
$('#quality').value = quality;
$('#quality').onchange = (e) => {
  quality = e.target.value;
  renderer.setQuality(quality);
  save();
};
renderer.setQuality(quality);
const roster = createPlayerEditor();
const duel = createDuel();
const selectedShapes = { 11: '4-3-3' };
let fromSetup = false, editingCPU = false;
// ── Setup and team choice ──
// Keep training, CPU and player selections separate. Formation data comes from TACTICS and
// PLANS.
function switchLineup(cpu) {
  if (editingCPU === cpu) return;
  editingCPU = cpu;
  refreshSetup();
  sound('tap');
}
$('#editHome').onclick = () => switchLineup(false);
$('#editCPU').onclick = () => switchLineup(true);
$('#manageSquad').onclick = () => {
  fromSetup = true;
  selectScene('players');
};
const myShape = $('#shapes'), rivalShape = $('#cpuShape');
const myPlan = $('#teamPlan'), rivalPlan = $('#cpuPlan');
for (const select of [myShape, rivalShape])
  for (const name of Object.keys(SHAPES[11])) select.add(new Option(name, name));
for (const select of [myPlan, rivalPlan]) fillPlans(select, 'balanced');
// Each selector owns its own preference. Keep v14's shape and per-shape lineups.
for (const [select, key] of [[myShape, 'shape'], [myPlan, 'plan'], [rivalShape, 'cpu-shape'], [rivalPlan, 'cpu-plan']]) {
  const storageKey = 'strikeflow-' + key;
  try {
    const saved = localStorage.getItem(storageKey);
    if ([...select.options].some(o => o.value === saved)) select.value = saved;
  } catch {}
  select.onchange = () => {
    try { localStorage.setItem(storageKey, select.value); } catch {}
    refreshSetup();
  };
}
function refreshSetup() {
  const full = size === 11 && !training;
  const teams = size > 1 && !training;
  const oneOnOne = training && drill !== 'free';
  const hasOpponent = !training || oneOnOne;
  if (!hasOpponent) editingCPU = false;
  selectedShapes[11] = myShape.value;
  const shape = editingCPU ? rivalShape.value : myShape.value;
  const plan = editingCPU ? rivalPlan.value : myPlan.value;
  $('#setup').classList.toggle('editingCPU', editingCPU);
  const goalkeeping = training && drill === 'keeper';
  $('#lineupSides').hidden = !hasOpponent || goalkeeping;
  $('#editHome').setAttribute('aria-pressed', !editingCPU);
  $('#editCPU').setAttribute('aria-pressed', editingCPU);
  $('#tactics').hidden = !teams;
  $('#homeTactics').hidden = editingCPU;
  $('#rivalTactics').hidden = !editingCPU;
  $('#formationField').hidden = $('#cpuShapeField').hidden = $('#shapeHint').hidden = !full;
  $('#shapeHint').textContent = full ? SHAPES[11][shape] : '';
  $('#planHint').textContent = PLANS[plan].hint +
    (editingCPU ? '' : '  ·  ' + input.label('plan') + ' to change in play');
  const f = FORMATS[size];
  $('#setupTitle').textContent = training ? 'Training' : 'Match setup';
  roster.setup({
    size: oneOnOne ? 1 : size, training, hasOpponent, editingCPU, mode: drill,
    shape: full ? myShape.value : null, cpuShape: full ? rivalShape.value : null
  });
  $('#formatTitle').textContent = training ? 'Pitch size' : 'Team size';
  const keeperOn = training && roster.trainingKeeper().enabled;
  $('#cpu').hidden = training && !oneOnOne && !keeperOn;
  $('#drills').hidden = !training;
  $('#timeRow').hidden = training;
  $$('[data-drill]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.drill === drill));
  $('#startLabel').textContent = training ? 'Start training' : 'Kick off';
  $('#pitchName').textContent = { 1: 'Duel', 3: 'Small-sided', 5: 'Five-a-side', 11: 'Full pitch' }[size];
  $('#dimensions').textContent = f.length + ' × ' + f.width + ' m';
  $('#lineup').textContent = goalkeeping ? 'You in goal · CPU striker' : training ?
    (oneOnOne ? 'One opponent' : size === 1 ? 'Solo' : (size - 2) + (size === 3 ? ' teammate' : ' teammates')) +
      (keeperOn ? ' · Keeper on' : ' · Open goal') :
    size === 1 ? '1 outfielder + AI keeper per side' : size - 1 + (size === 11 ? ' outfield + 1 keeper' : ' outfield + AI keeper');
  const skill = input.label('dribble'),
    tackle = input.label('tackle'),
    reset = input.label('reset');
  $('#aimHelp').textContent =
    input.label('up') +
    ' follows the camera. Scroll to zoom. ' +
    input.label('mode') +
    ' switches between curve and power for shots and passes. Tap ' +
    input.label('pass') +
    ' for ground. Hold to lock and move the mouse to lead. Wheel down for ground, up for loft. Tap ' +
    input.label('curlL') +
    ' or ' +
    input.label('curlR') +
    ' to toggle curl. ' + input.label('jump') + ' jumps. Tap ' + input.label('pass') + ' off the ball to call for a pass.';
  if (skill === tackle) $('#aimHelp').textContent += ' ' + skill + ' dribbles with the ball, tackles without it and slides while sprinting.';
  if (goalkeeping) $('#aimHelp').textContent = 'Watch the striker plant a foot. Move across goal and tap ' +
    tackle + ' to dive. Shots repeat automatically from different angles.';
  $('#brief').textContent = goalkeeping
    ? 'Move with ' + ['up','left','down','right'].map(key => input.label(key)).join('') + '. Tap ' +
      tackle + ' to dive. Press ' + reset + ' for another shot.'
    : oneOnOne
    ? drill === 'attack'
      ? 'Tap ' +
        skill +
        ' just before a tackle to beat it. Double-tap for your equipped combo. Press ' +
        reset +
        ' to retry.'
      : 'Close in, then tap ' +
        tackle +
        ' when the ball is exposed. Hold ' +
        input.label('sprint') +
        ' as you tackle to slide. Press ' +
        reset +
        ' to retry.'
    : training
      ? (keeperOn ? 'Shoot against the keeper. Catches reset the ball. ' : 'Open goal. ') +
        'Press ' + reset + ' to reset.'
      : [
          'More space on the ball and slower reactions in goal.',
          'Balanced pressure with quick counters and keeper reactions.',
          'Tight marking, faster challenges and more accurate finishing.',
        ][level] + (size === 1 ? ' Ties go to extra time, then penalties.' :
          ' Stay level at the pass. Ties go to extra time, then penalties.');
  $$('[data-size]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.size) === size));
  $$('[data-level]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.level) === level));
  drawFormation(oneOnOne);
}
// ── Formation preview ──
// These positions draw the small board. Actual match positions are calculated by formation in
// match.js.
function drawFormation(oneOnOne) {
  const c = $('#mini').getContext('2d');
  c.fillStyle = '#0b694f';
  c.fillRect(0, 0, 500, 306);
  for (let i = 0; i < 10; i += 2) {
    c.fillStyle = '#17a67777';
    c.fillRect(12 + i * 47.6, 12, 47.6, 282);
  }
  c.strokeStyle = '#c5ffefbb';
  c.lineWidth = 3;
  c.strokeRect(12, 12, 476, 282);
  line(c, 250, 12, 250, 294, c.strokeStyle, 3);
  oval(c, 250, 153, 43, 43, null, c.strokeStyle, 3);
  for (let d of [1, -1]) {
    if (size > 1 || !training) c.strokeRect(d === 1 ? 12 : 488, 70, d * 62, 166);
    const dot = (x, z) =>
      oval(c, 250 + d * z * 228, 153 + d * x * 132, 12, 12, d > 0 ? '#2976ff' : '#ff4262', '#fff', 3);
    if (training && roster.trainingKeeper().enabled &&
        (d > 0) === ['defend', 'keeper'].includes(drill)) dot(0, -0.94);
    if (training && drill === 'keeper' && d > 0) continue;
    if (oneOnOne) {
      dot(0, -0.18);
      continue;
    }
    if (training && d < 0) continue;
    if (!training) dot(0, -0.94);
    const shape = training ? undefined : d > 0 ? selectedShapes[size] : rivalShape.value;
    const slots = formation(size, shape);
    const last = slots.at(-1).row;
    for (const s of slots) dot(s.lane, -0.13 - (last ? 0.55 * s.row / last : 0));
  }
}
for (const b of $$('[data-drill]'))
  b.onclick = () => {
    drill = b.dataset.drill;
    refreshSetup();
    sound('tap');
  };
for (const b of $$('[data-size],[data-level]'))
  b.onclick = () => {
    if (b.dataset.size) size = Number(b.dataset.size);
    else level = Number(b.dataset.level);
    save();
    refreshSetup();
    sound('tap');
  };
// Pointer lock delivers relative motion past screen edges. Guests start
// asynchronously, so the first genuine user click must also be able to lock.
// ── Pointer capture ──
// Preserve the explicit click to regain capture and the fallback when permission fails. Check
// focus changes between monitors.
const mousePrompt = $('#mousePrompt');
let captured = false, freeMouse = false;
function syncMouse() {
  const waiting = scene === 'game' && !freeMouse && document.pointerLockElement !== field;
  mousePrompt.hidden = !waiting;
  field.style.cursor = waiting ? 'pointer' : '';
}
function captureFailed() {
  if (scene !== 'game' || document.pointerLockElement === field || freeMouse) return;
  $('#lockStatus').textContent = 'Capture blocked. Allow mouse lock in your browser and retry.';
  syncMouse();
}
function captureMouse() {
  if (scene !== 'game' || document.pointerLockElement === field || freeMouse) return;
  if (!field.requestPointerLock) return captureFailed();
  try {
    field.requestPointerLock()?.catch(captureFailed);
  } catch { captureFailed(); }
}
$('#lockAgain').onclick = captureMouse;
$('#freeMouse').onclick = () => {
  freeMouse = true;
  syncMouse();
};
document.addEventListener('pointerlockerror', captureFailed);
document.addEventListener('pointerlockchange', () => {
  const was = captured;
  captured = document.pointerLockElement === field;
  if (captured && (scene !== 'game' || freeMouse)) {
    captured = false;
    document.exitPointerLock();
  }
  if (was && !captured && scene === 'game') selectScene('paused');
  syncMouse();
});
// Pause and release any held actions whenever a screen changes.
// ── Screens and menu actions ──
// Button data-action values route here. Keep the corresponding ids and event names in
// index.html.
function selectScene(mode) {
  closePlayerDetails();
  scene = mode;
  freeMouse = false;
  $('#lockStatus').textContent = '';
  syncMouse();
  duel.change(mode);
  $('#career').hidden = mode !== 'career';
  $('#duel').hidden = mode !== 'duel';
  index = -1;
  listening = '';
  input.held.clear();
  if (game) game.clearInput();
  const active = mode === 'game',
    home =
      mode === 'home' ||
      mode === 'career' ||
      mode === 'players' ||
      mode === 'duel' ||
      mode === 'setup' ||
      (mode === 'controls' && returnTo === 'home');
  if (!active && document.pointerLockElement === field) document.exitPointerLock();
  $('#hudButtons').classList.toggle('playing', active);
  $('#homeScreen').hidden = !home;
  $('#homeScreen').inert = mode !== 'home';
  field.hidden = home;
  $('#overlay').hidden = active || mode === 'home';
  $('#playerLab').hidden = mode !== 'players';
  if (mode === 'players') roster.open();
  $('#setup').hidden = mode !== 'setup';
  if (mode === 'setup') refreshSetup();
  $('#stopMenu').hidden = mode !== 'paused' && mode !== 'end';
  $('#settings').hidden = mode !== 'controls';
  $('#hudButtons').hidden = !active && mode !== 'home';
  $('#pauseButton').hidden = !active;
  $('#sound').hidden = active;
  $('#fullscreen').hidden = !document.fullscreenEnabled;
  if (mode === 'paused' || mode === 'end') {
    const end = mode === 'end',
      a = game.score[game.me.team],
      b = game.score[1 - game.me.team];
    $('[data-action=restart]').hidden = game.multiplayer || !!game.careerCodes;
    $('[data-action=simEnd]').hidden = end || game.practice || !!game.multiplayer || !!duel.guest || !!duel.local;
    $('#stopExit').textContent = game.careerCodes ? 'Leave fixture' : 'Main menu';
    $('#modeText').textContent = end
      ? game.pens ? 'Penalty shootout' : game.phase === 'et2' ? 'After extra time' : 'Full time'
      : game.multiplayer
        ? game.me.team
          ? 'Red team'
          : 'Blue team'
        : game.practice
          ? 'Training'
          : game.size + 'v' + game.size + '  /  ' + game.ai.name;
    $('#pauseTitle').textContent = end ? (game.winner === game.me.team ? 'Victory' : 'Defeat') : 'Paused';
    $('#result').textContent = game.practice
      ? (game.gkDrill || game.drill === 'defend' ? b + ' conceded' : a + (a === 1 ? ' goal' : ' goals')) +
        '  ·  ' + game.trainingSaves + ' saved  ·  ' + game.trainingShots + ' shots'
      : (game.careerCodes?.[0] || 'Blue') + '   ' + game.score[0] + '   –   ' + game.score[1] + '   ' +
        (game.careerCodes?.[1] || 'Red') +
        (end ? (game.simEnd ? '   ·   Simulated from ' + game.simEnd.at + '′' : '') : '   ·   ' + Math.floor(Career.minute(game)) + '′') +
        (game.pens ? '   ·   Pens ' + game.pens.goals.join(' – ') : '');
    $('[data-action=resume]').hidden = end;
    $('#restartLabel').textContent = end ? 'Play again' : 'Restart';
    $('[data-action=restart]').classList.toggle('prime', end);
  }
  if (mode === 'controls') settingsTab(false);
  $$('.choice.active').forEach((e) => e.classList.remove('active'));
  document.activeElement?.blur();
  prev = performance.now();
}
function act(k) {
  unlock();
  sound('select');
  switch (k) {
    case 'career':
      MyCareer.open();
      break;
    case 'duel':
      selectScene('duel');
      duel.open();
      break;
    case 'players':
      fromSetup = false;
      selectScene('players');
      break;
    case 'practice':
    case 'match':
      training = k === 'practice';
      editingCPU = false;
      selectScene('setup');
      break;
    case 'start':
    case 'restart': {
      game = new Match(
        training,
        input,
        renderer,
        sound,
        size,
        level,
        drill,
        roster.lineup(0),
        training ? undefined : selectedShapes[size],
        null,
        minutes,
        myPlan.value,
        { shape: rivalShape.value, plan: rivalPlan.value, squad: roster.lineup(1),
          trainingKeeper: training ? roster.trainingKeeper() : null }
      );
      selectScene('game');
      renderer.start(game);
      renderer.draw(game, 0);
      captureMouse();
      break;
    }
    case 'simEnd': {
      if (scene !== 'paused' || !game || game.done || game.practice || game.multiplayer || duel.local || duel.guest) break;
      const when = game.pens ? 'the shootout' : 'the remaining minutes';
      if (!confirm('Simulate ' + when + ' from the current score? ' +
          (game.careerCodes ? 'This result will be saved. Simulated minutes earn 65% XP.' : 'This will finish the match.'))) break;
      if (game.careerCodes) MyCareer.simulateEnd(game);
      else if (Career.simulateEnd(game)) selectScene('end');
      break;
    }
    case 'resume':
      selectScene('game');
      if (!duel.local) captureMouse();
      break;
    case 'pause':
      if (scene === 'game') selectScene('paused');
      break;
    case 'menu':
      if (game?.careerCodes && scene === 'paused') { MyCareer.abort(); break; }
      duel.close();
      if (scene === 'players' && fromSetup) {
        fromSetup = false;
        selectScene('setup');
        break;
      }
      game = null;
      selectScene('home');
      break;
    case 'controls':
      returnTo = scene;
      selectScene('controls');
      break;
    case 'close':
      selectScene(returnTo);
      break;
  }
}
function updateIcon(b, id, label) {
  b.title = label;
  b.setAttribute('aria-label', label);
  b.querySelector('use').setAttribute('href', '#' + id);
}
function updateSound() {
  $('#audioEnabled').checked = soundOn;
  $('#audioPreview').disabled = !soundOn;
  updateIcon($('#sound'), soundOn ? 'volume' : 'muted', soundOn ? 'Mute audio' : 'Enable audio');
}
$('#sound').onclick = () => {
  soundOn = !soundOn;
  updateSound();
  save();
  unlock();
  sound('select');
  if (!soundOn) { StadiumAudio.cancel(); audio?.suspend(); }
};
$('#audioEnabled').onchange = () => {
  if ($('#audioEnabled').checked !== soundOn) $('#sound').onclick();
};
$('#fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    $('#fullscreen').hidden = true;
  }
};
document.addEventListener('fullscreenchange', () =>
  updateIcon(
    $('#fullscreen'),
    document.fullscreenElement ? 'small' : 'full',
    document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen'
  )
);
$('#pauseButton').onclick = () => act('pause');
$$('[data-action]').forEach((b) => {
  b.onclick = () => act(b.dataset.action);
  b.onpointerenter = () => {
    if (!b.classList.contains('choice')) return;
    index = -1;
    $$('.choice.active').forEach((c) => c.classList.remove('active'));
    sound('tap');
  };
});
// ── Control editor ──
// Dribble and tackle may share a physical code. Other conflicts swap when
// possible. Reset takes its mapping from defaults in tuning.js.
// The paused game and the home screen share these controls and preferences.
function settingsTab(media) {
  listening = '';
  $('#settings').scrollTop = 0;
  $('#keysPanel').hidden = $('#reset').hidden = media;
  $('#mediaPanel').hidden = !media;
  for (const tab of [$('#keysTab'), $('#mediaTab')]) {
    const active = (tab.id === 'mediaTab') === media;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  if (!media) showBinds();
}
for (const tab of [$('#keysTab'), $('#mediaTab')]) {
  tab.onclick = () => settingsTab(tab.id === 'mediaTab');
  tab.onkeydown = e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const media = e.key === 'End' || (e.key !== 'Home' && tab.id === 'keysTab');
    settingsTab(media);
    $(media ? '#mediaTab' : '#keysTab').focus();
  };
}
function showBinds() {
  $('#bindings').innerHTML = '';
  for (const k in defaults) {
    const row = document.createElement('div');
    row.className = 'line';
    row.textContent = titles[k];
    const b = document.createElement('button');
    b.className = 'bind' + (listening === k ? ' listening' : '');
    const shared = boundActions(bindings[k]).length > 1;
    b.textContent = listening === k ? 'Press key' : input.label(k) + (shared ? ' · Shared' : '');
    b.title = shared ? 'Dribble in possession, tackle or slide on defense' : '';
    b.setAttribute('aria-label', titles[k] + ', ' + b.textContent);
    b.onclick = () => {
      listening = k;
      showBinds();
      sound('tap');
    };
    row.append(b);
    $('#bindings').append(row);
  }
  $('#remapText').textContent = listening
    ? 'Press a key or mouse button for ' + titles[listening].toLowerCase() + '. Esc cancels.'
    : 'Dribble and tackle (including slide and dive) can share a key. Other conflicts swap or use a free key. Select a binding to change it.';
}
function bind(code) {
  if (!listening) return;
  if (code !== 'Escape' && code && !['MetaLeft', 'MetaRight', 'Unidentified'].includes(code)) {
    const previous = bindings[listening];
    const conflicts = boundActions(code).filter(k => k !== listening && !mayShare(k, listening));
    for (const k of conflicts) bindings[k] = null;
    bindings[listening] = code;
    for (const k of conflicts) {
      // If the previous key is still shared with the other skill, it cannot
      // accept an exclusive action. Keep that skill and use a spare instead.
      bindings[k] = canBind(k, previous) ? previous : spareBinding(k);
    }
    save();
    sound('select');
  }
  listening = '';
  showBinds();
}
$('#reset').onclick = () => {
  sensitivity = 100;
  updateGain();
  bindings = { ...defaults };
  listening = '';
  showBinds();
  save();
  sound('tap');
};
function lookup(code) {
  return boundActions(code)[0];
}
// Resolve one intent at key-down using this player's visible possession.
// Multiplayer still sends the existing logical action and the host validates it.
function actionFor(code) {
  const actions = boundActions(code);
  if (actions.length === 2 && actions.includes('dribble') && actions.includes('tackle'))
    return game?.control ? 'dribble' : 'tackle';
  return actions[0];
}
function heldAction(code) {
  return boundActions(code).find(k => input.held.has(k));
}
let kickStart = 0;
// ── Key and mouse actions ──
// Unbound digits can pick takers. Switch cycles takers during a set piece. Keep press and
// release paths paired for charging.
function press(code, stamp) {
  const k = actionFor(code);
  // Unbound number keys are direct shortcuts. Respect all custom bindings.
  const number = !k && /^(Digit|Numpad)[0-9]$/.test(code);
  if ((number || k === 'swap') && !duel.blocked && game?.canChooseTaker?.()) {
    const slot = number ? (Number(code.at(-1))+9)%10 : -1;
    if (slot >= game.field[game.me.team].length) return;
    if (duel.guest) duel.chooseTaker(slot);
    else game.chooseTaker(slot,game.setPiece.id);
    return;
  }
  if (!k || heldAction(code)) return;
  if (k === 'pause') return act('pause');
  if (k === 'guide') {
    hints = !hints;
    save();
    return;
  }
  if (duel.blocked) return;
  if (k === 'shoot') kickStart = stamp;
  input.held.add(k);
  if (duel.guest && k !== 'center') duel.edge(k, true, stamp);
  else game.press(k, stamp);
}
function release(code, stamp) {
  // Release the same logical action that was pressed, even if possession
  // changed while the key was held. Never trigger the other action on release.
  const k = heldAction(code);
  if (!k) return;
  input.held.delete(k);
  if (scene === 'game') {
    if (duel.guest) return duel.edge(k, false, stamp);
    if (k === 'shoot' && game.charge >= 0) game.charge = Math.max(0, (stamp - kickStart) / 1000);
    game.release(k, stamp);
  }
}
window.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (
    e.metaKey ||
    (e.ctrlKey &&
      e.code !== 'ControlLeft' &&
      e.code !== 'ControlRight' &&
      !heldAction('ControlLeft') &&
      !heldAction('ControlRight'))
  )
    return;
  if (scene === 'game' || listening) {
    if (e.code !== 'F11') e.preventDefault();
    if (e.repeat) return;
    unlock();
    if (listening) bind(e.code);
    else press(e.code, e.timeStamp);
    return;
  }
  // Let inputs receive letters, arrows, spaces and repeated keystrokes.
  if (scene === 'players' || scene === 'duel' || scene === 'career') {
    if (e.code === 'Escape' && !(scene === 'career' && MyCareer.escape())) act('menu');
    return;
  }
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if (scene === 'setup') act('menu');
    else if (scene === 'controls') act('close');
    else if (scene === 'paused') act('resume');
    else if (scene === 'end') act('menu');
    return;
  }
  if (scene === 'controls') return;
  if (scene === 'setup') {
    if (
      e.code === 'Enter' &&
      !document.activeElement.dataset?.action &&
      !document.activeElement.matches('button,input,select,summary')
    ) {
      e.preventDefault();
      act('start');
    }
    return;
  }
  const choices = $$(scene === 'home' ? '#menu button' : '#stopMenu button:not([hidden])');
  const n = choices.length;
  if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) {
    e.preventDefault();
    const dir = ['ArrowUp', 'KeyW'].includes(e.code) ? -1 : 1;
    index = index === -1 ? (dir === -1 ? n - 1 : 0) : (index + dir + n) % n;
    document.activeElement?.blur();
    choices.forEach((b, i) => b.classList.toggle('active', i === index));
    sound('tap');
  }
  if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON') {
    e.preventDefault();
    choices[Math.max(0, index)].click();
  }
  if (scene === 'paused' && lookup(e.code) === 'pause') act('resume');
});
window.addEventListener('keyup', (e) => release(e.code, e.timeStamp));
window.addEventListener('contextmenu', (e) => {
  if (scene !== 'duel') e.preventDefault();
});
window.addEventListener('auxclick', (e) => e.preventDefault());
let skipClick = false;
window.addEventListener(
  'click',
  (e) => {
    if (skipClick) {
      e.preventDefault();
      e.stopImmediatePropagation();
      skipClick = false;
    }
  },
  true
);
window.addEventListener('mousedown', (e) => {
  skipClick = false;
  unlock();
  if (listening && e.target.closest?.('#settingsTabs')) {
    listening = '';
    return;
  }
  if (listening) {
    e.preventDefault();
    skipClick = true;
    return bind('Mouse' + e.button);
  }
  if (scene === 'game' && e.target === field) {
    e.preventDefault();
    // Consume the entire capture click. release() ignores unpressed actions.
    if (!freeMouse && document.pointerLockElement !== field) return captureMouse();
    press('Mouse' + e.button, e.timeStamp);
  }
});
window.addEventListener('mouseup', (e) => release('Mouse' + e.button, e.timeStamp));
window.addEventListener('mousemove', (e) => {
  if (scene !== 'game') return;
  if (document.pointerLockElement !== field && !(freeMouse && e.target === field)) return;
  const dx = e.movementX || 0,
    dy = e.movementY || 0;
  if ((dx || dy) && !game.adjustLead?.(dx,dy)) renderer.orbit(dx, dy, game.charge >= 0);
});
field.addEventListener(
  'wheel',
  (e) => {
    if (scene !== 'game') return;
    e.preventDefault();
    const pixels = e.deltaY * (e.deltaMode === 1 ? 28 : e.deltaMode === 2 ? innerHeight : 1);
    if (game.passLock && game.passHeld>=0 && pixels) {
      game.passLock.height=pixels<0 ? 1 : 0;
      return;
    }
    renderer.zoomBy(clamp(pixels, -240, 240));
  },
  { passive: false }
);
// ── Focus and frame timing ──
// Clear held input on focus loss. Preserve the distinction between browser timestamps in ms and
// simulation steps in seconds.
function loseFocus() {
  if (scene !== 'game') return;
  if (duel.playing) duel.releaseAll();
  // Same-browser testing intentionally switches between two unlocked tabs.
  if (!duel.local || document.pointerLockElement === field) selectScene('paused');
}
window.addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) loseFocus();
});
window.addEventListener('resize', () => {
  renderer.resize();
  if (game) renderer.draw(game, 0);
});
// Subdivide long frames for collisions. Read charge duration from real
// timestamps so that a low rendering frame rate cannot change kick timing.
function frame(now) {
  StadiumAudio.update(audio, soundOn, scene, game);
  if (scene === 'game') {
    let dt = Math.min(0.15, Math.max(0, (now - prev) / 1000)),
      t = dt;
    if (!duel.guest && !duel.blocked) {
      while (t > 0.000001) {
        let step = Math.min(t, 1 / 100);
        game.tick(step);
        t -= step;
      }
      if (game.charge >= 0) game.charge = Math.max(0, (now - kickStart) / 1000);
      if (game.passHeld >= 0) game.passHeld = Math.max(0, (now - game.passStart) / 1000);
    }
    duel.update(now, dt);
    if (!game) return requestAnimationFrame(frame);
    if (!duel.blocked) renderer.monitor(dt);
    renderer.draw(game, dt);
    if (game.done) {
      if (game.careerCodes) MyCareer.finish(game);
      else selectScene('end');
    }
  }
  prev = now;
  requestAnimationFrame(frame);
}
for (let i = 0; i < 32; i++) {
  const bit = document.createElement('i');
  bit.style.cssText =
    'left:' +
    Math.random() * 91 +
    '%;top:' +
    Math.random() * 129 +
    '%;--time:' +
    (1.7 + Math.random() * 3) +
    's;--len:' +
    (Math.random() * 28 + 3) +
    'px;--clr:' +
    (i % 5 ? '#46aeff' : '#ceff0a') +
    ';animation-delay:-' +
    Math.random() * 5 +
    's';
  $('#smears').append(bit);
}
StadiumAudio.bind();
for (const slider of $$('#audioSettings input[type="range"]')) {
  const update = () => { $('#mix-' + slider.dataset.audio).textContent = slider.value + '%'; };
  slider.addEventListener('input', update);
  update();
}
updateSound();
selectScene('home');
requestAnimationFrame(frame);
