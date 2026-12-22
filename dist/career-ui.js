'use strict';
// ── My Career / menus and local saves ──
// Kept outside multiplayer and the player editor. A backup is the whole
// football world, not a player export. Only names and labels enter HTML as text.
const MyCareer = (() => {
  const C = Career,
    { names, codes, leagues, mean, grade, accuracy } = C;
  const key = (i) => 'strikeflow-career-v1-' + i;
  const E = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const money = (n) => '£' + Number(n).toLocaleString('en-GB');
  const avg = (s) => (s.apps ? mean(s).toFixed(1) : '—');
  const team = (s) => (s.apps ? grade(mean(s, 'team')) : '—');
  const score = (a) => a.join(' – ');
  const btn = (action, text, style = '', off = false) =>
    `<button data-c="${E(action)}" class="${style}" ${off ? 'disabled' : ''}>${E(text)}</button>`;
  const chip = (text) => `<small>${E(text)}</small>`;
  const row = (...v) => `<div class="cf-row">${v.join('')}</div>`;
  const cell = (name, v) => `<div class="cf-cell">${chip(name)}<b>${E(v)}</b></div>`;
  const band = (...v) => `<div class="cf-band">${v.join('')}</div>`;
  const panel = (title, html, cls = '') =>
    `<div class="cf-card ${cls}">${title ? '<h3>' + E(title) + '</h3>' : ''}${html}</div>`;
  const fieldFor = (label, id, items, value) =>
    `<label>${E(label)}<select id="cf-${id}">${items
      .map((x) => {
        const [k, v] = Array.isArray(x) ? x : [x, x];
        return `<option value="${E(k)}" ${k === value ? 'selected' : ''}>${E(v)}</option>`;
      })
      .join('')}</select></label>`;
  const meter = (label, value, limit, info = '') =>
    `<div class="cf-meter">${row(chip(label), '<strong>' + E(info || value + ' / ' + limit) + '</strong>')}<i><b style="width:${Math.min(100, (100 * value) / limit)}%"></b></i></div>`;
  const crest = (id) =>
    `<div class="cf-shield" style="--crest:hsl(${(id * 73 + 211) % 360},75%,43%)">${codes[id]}</div>`;
  const head = (title, extra = '') =>
    `<div class="cf-top">${row('<b class="cf-mark">SF</b>', '<h2>' + E(title) + '</h2>')}${row(extra, btn('home', 'Main menu'))}</div>`;
  const grid = (heads, rows) =>
    `<div class="cf-scroll"><table><thead><tr>${heads
      .split('|')
      .map((k) => '<th>' + E(k) + '</th>')
      .join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const tr = (a, highlight = false) =>
    `<tr class="${highlight ? 'cf-you' : ''}">${a.map((x) => '<td>' + E(x) + '</td>').join('')}</tr>`;
  let root,
    w,
    slot,
    page,
    tier,
    draft,
    message = '',
    error = '';
  const session = new Map();
  const value = (id) => $('#cf-' + id).value;
  function save() {
    session.set(slot, w);
    try {
      localStorage.setItem(key(slot), JSON.stringify(w));
      error = '';
    } catch {
      error = 'Browser storage is unavailable. Export a backup before leaving this page.';
    }
  }
  function read(i) {
    if (session.has(i)) return session.get(i);
    const raw = localStorage.getItem(key(i));
    return raw ? C.load(raw) : null;
  }
  function slots() {
    let cards = '';
    for (let i = 1; i <= 3; i++) {
      let s,
        broken = false;
      try {
        s = read(i);
      } catch {
        broken = true;
      }
      cards += panel(
        'Career ' + i,
        s
          ? `${crest(s.club)}<h4>${E(s.pro.name)}</h4><p>${names[s.club]} · ${s.pro.main}<br>Season ${s.season} · Level ${s.level}<br>${leagues[s.startTier]}</p>${btn('open:' + i, s.retired ? 'Career record' : 'Continue', 'cf-primary')} `
          : `<div class="cf-shield cf-empty">+</div><h4>${broken ? 'Unavailable' : 'New pro'}</h4><p>${broken ? 'Check storage or restore a backup.' : 'Start at 18 in the County League.'}</p>${btn('new:' + i, 'Create player', 'cf-primary')}`,
      );
    }
    return (
      head('My Career') +
      `<div class="cf-lead">${chip('Player career   /   Single player')}<h4>From county football to the Crown League</h4><p>Earn a first-team place, develop your pro and negotiate a contract after every season.</p></div><div class="cf-three">${cards}</div>` +
      panel(
        '',
        row(
          '<p>Three local saves in this browser. Export a backup before moving the game.</p>',
          btn('import', 'Import backup'),
        ),
      ) +
      importForm()
    );
  }
  const importForm = () => '<input id="cf-file" type="file" accept=".json,application/json" hidden>';

  // Both academy setup and the in-season editor work on a disposable copy.
  let setup, studioTab, yaw, zoom, dirty, previousPage;
  const titles = {
    ST: 'Striker',
    LW: 'Left wing',
    RW: 'Right wing',
    CAM: 'Attacking midfield',
    LM: 'Left midfield',
    RM: 'Right midfield',
    CM: 'Central midfield',
    CDM: 'Defensive midfield',
    LB: 'Left back',
    RB: 'Right back',
    CB: 'Centre back',
    GK: 'Goalkeeper',
  };
  const roles = POSITIONS.map((k) => [k, k + ' · ' + titles[k]]);
  const studioTabs = ['Player', 'Appearance', 'Dribbles', 'Club & roster'];
  const isEditing = () => page === 'create' || page === 'edit';
  const placements = () => setup.pool.filter((p) => setup.include && p.num !== setup.template);
  function startStudio(creating) {
    previousPage = page;
    draft = creating ? starter() : upgradeProfile(w.pro);
    page = creating ? 'create' : 'edit';
    studioTab = 0;
    yaw = Math.PI;
    zoom = false;
    dirty = false;
    setup = {
      pool: roster.publicRoster(),
      label: 'My players',
      include: true,
      template: 0,
      club: 0,
      points: CAREER_RULES.points,
      traitEvery: CAREER_RULES.traitEvery,
    };
  }
  function mark(action, label, active, detail = '') {
    return `<button data-c="${E(action)}" class="cf-select ${active ? 'selected' : ''}" aria-pressed="${active}">
      ${E(label)}${detail ? '<span>' + E(detail) + '</span>' : ''}</button>`;
  }
  function positionPanel() {
    const from =
      page === 'create' && setup.pool.length
        ? fieldFor(
            'Use a saved player’s appearance and moves',
            'template',
            [[0, 'Start from scratch'], ...setup.pool.map((p) => [p.num, p.name + ' · #' + p.num])],
            setup.template,
          )
        : '';
    return (
      from +
      `<div class="cf-fields">
      <label>Player name<input maxlength="12" id="cf-name" value="${E(draft.name)}"></label>
      <label>Shirt number<input type="number" id="cf-num" min="1" max="99" value="${E(draft.num)}"></label>
      </div>` +
      fieldFor('Main position', 'pos', roles, draft.main) +
      '<h3>Secondary positions</h3><p>Choose any number. Pick your role before each match. Secondary roles use ' +
      (page === 'edit' && hasAdaptability(w.pro)
        ? 'full ratings with Adaptability.'
        : Math.round(SECONDARY_FIT * 100) + '% of your ratings.') +
      '</p>' +
      '<div class="cf-options cf-pos">' +
      POSITIONS.filter((k) => k !== draft.main)
        .map((k) => mark('sub:' + k, k, draft.subs.includes(k), titles[k]))
        .join('') +
      '</div>' +
      (page === 'edit'
        ? '<p>Your earned ratings and traits stay the same. Changing your main position updates your contract objective.</p>'
        : '<p>All pros start at age 18 with academy ratings for their main position. Traits unlock as you play.</p>')
    );
  }
  const palette = (k, title, values, selected) =>
    `<div class="cf-colours">${chip(title + ' · ' + selected)}<div>${values
      .map(
        ([id, name, color]) =>
          `<button class="cf-swatch" style="--paint:${color}" data-c="paint:${k}:${id}" aria-pressed="${draft[k] === id}" title="${E(name)}" aria-label="${E(title + ' ' + name)}"></button>`,
      )
      .join('')}</div></div>`;
  function appearance() {
    return (
      `<div class="cf-fields">${fieldFor('Hairstyle', 'style', HAIRSTYLES, draft.style)}${fieldFor('Build', 'build', BUILDS, draft.build)}</div>` +
      ['hair', 'skin', 'boots']
        .map((k) =>
          palette(
            k,
            k,
            MATERIALS[k].map((colors, i) => [i, SWATCH_NAMES[k][i], colors[1]]),
            SWATCH_NAMES[k][draft[k]],
          ),
        )
        .join('') +
      palette(
        'accent',
        'Accessories',
        Object.entries(ACCENTS).map(([k, v]) => [k, k, v]),
        draft.accent,
      ) +
      row('<h3>Accessories</h3>', btn('clearGear', 'Remove all', 'cf-link', !draft.gear.length)) +
      '<div class="cf-options">' +
      Object.entries(GEAR)
        .map(([k, name]) => mark('gear:' + k, name, draft.gear.includes(k)))
        .join('') +
      '</div>'
    );
  }
  function dribbles() {
    const button = E(input.label('dribble'));
    const controls = {
      stand: 'Tap ' + button,
      move: 'Move + ' + button,
      sprint: E(input.label('sprint')) + ' + ' + button,
      hold: 'Hold ' + button,
      double: 'Tap ' + button + ' twice',
    };
    return (
      row('<h3>On the ball</h3>', btn('defaultMoves', 'Reset moves', 'cf-link')) +
      '<p>Set a move for each input. The same move can be used more than once.</p>' +
      Object.entries(LOADOUT)
        .map(
          ([k, [label, choices]]) =>
            `<div class="cf-skill"><div><strong>${k === 'hold' ? 'Hold' : E(label)}</strong><br>${controls[k]}</div>${fieldFor(
              '',
              'move-' + k,
              choices.map((id) => [id, MOVES[id]]),
              draft.moves[k],
            )}</div>`,
        )
        .join('') +
      '<p>These moves apply while in possession. On defense, press ' + E(input.label('tackle')) + ' to tackle or use it while sprinting to slide.</p>'
    );
  }
  function contractSetup() {
    const n = placements().length;
    return (
      fieldFor(
        'Your first club · County League',
        'club',
        names.slice(0, 8).map((name, id) => [id, name]),
        setup.club,
      ) +
      '<p>' +
      PLANS[PLAN_KEYS[setup.club % 3]].label +
      ' · ' +
      Object.keys(TACTICS)[(setup.club * 5) % 8] +
      ' base formation · £350 per match + £100 at 7.0 or higher</p>' +
      row('<h3>League players</h3>', btn('pickRoster', 'Load roster JSON')) +
      '<input type="file" id="cf-roster" accept=".json,application/json" hidden>' +
      (setup.pool.length
        ? fieldFor(
            'Player pool',
            'include',
            [
              [true, setup.label + ' · ' + setup.pool.length + ' players'],
              [false, 'Generated players only'],
            ],
            setup.include,
          )
        : '<p>There are no players saved in My players. Load a master roster or use generated squads.</p>') +
      '<p>' +
      (n
        ? n +
          (n === 1 ? ' player' : ' players') +
          ' will join clubs by overall rating. Players rated ' + CAREER_TOP_TWO_MIN_OVR +
          '+ start in the Championship or Crown League. Generated players fill remaining places.'
        : 'All open places will use generated players.') +
      (setup.template && setup.include ? ' Your chosen pro is excluded to avoid a duplicate.' : '') +
      '</p>' +
      (setup.label !== 'My players' ? btn('useLocal', 'Use My players instead', 'cf-link') : '') +
      '<h3>Progression</h3><div class="cf-fields">' +
      `<label>Points per level<input type="number" id="cf-points" min="1" max="100" value="${setup.points}"></label><label>Levels per trait<input type="number" id="cf-every" min="1" max="20" value="${setup.traitEvery}"></label></div>`
    );
  }
  function studio() {
    const creating = page === 'create';
    const tabs = studioTabs.slice(0, creating ? 4 : 3);
    const actions = creating
      ? studioTab === 3
        ? btn('create', 'Sign first contract', 'cf-primary')
        : btn('studio:3', 'Choose club & roster ›', 'cf-primary')
      : btn('commit', 'Save changes', 'cf-primary');
    return `<div class="cf-top">${row('<b class="cf-mark">SF</b>', '<h2>' + (creating ? 'Create your pro' : 'Edit my pro') + '</h2>')}${row(btn('cancelEdit', 'Cancel'), actions)}</div>
      <div class="cf-studio"><div class="cf-portrait">
      <div class="cf-portrait-head">${chip(creating ? 'Academy · Age 18' : names[w.club] + ' · Level ' + w.level)}
      <h4 id="cf-playerName">${E(draft.name || 'Your pro')}</h4><strong id="cf-shirt">${draft.main} · #${draft.num}</strong></div>
      <canvas id="cf-model" width="520" height="520" aria-label="Your player. Drag to turn."></canvas>
      <div class="cf-tools">${btn('turn:-1', 'Turn left')}${btn('zoom', zoom ? 'Full kit' : 'Close-up')}${btn('turn:1', 'Turn right')}</div>
      </div><div><div class="cf-tabs cf-studio-tabs">${tabs.map((label, i) => btn('studio:' + i, label, studioTab === i ? 'cf-on' : '')).join('')}</div>
      ${panel('', [positionPanel, appearance, dribbles, contractSetup][studioTab](), 'cf-custom')}
      </div></div>`;
  }
  function model() {
    const canvas = $('#cf-model');
    if (!canvas) return;
    const c = canvas.getContext('2d'),
      view = Object.create(Renderer.prototype);
    const h = modelHeight(draft, draft.main === 'GK', 0),
      scale = zoom ? 780 / h : Math.min(211, 210 / h);
    Object.assign(view, {
      c,
      w: 520,
      h: 520,
      cam: { yaw: 0 },
      project(x, y, z) {
        return {
          x: 260 + x * scale,
          y: zoom ? 254 - (y - 1.7 * h) * scale - z * 20 : 455 - y * scale - z * 19,
          s: scale,
          d: 8,
        };
      },
    });
    c.clearRect(0, 0, 520, 520);
    if (!zoom) oval(c, 260, 455, 119, 18, '#03122b8a', '#76cdff70', 2);
    const p = {
      profile: draft,
      num: draft.num || '–',
      keeper: draft.main === 'GK',
      id: 0,
      slot: 0,
      team: 0,
      x: 0,
      z: 0,
      yaw,
      step: 0,
      run: 0,
      stagger: 0,
      kick: 0,
      dive: 0,
      diveDir: 0,
      evade: 0,
    };
    view.athlete(p, { time: 0, me: p, charge: -1, control: false });
    $('#cf-playerName').textContent = draft.name.trim() || 'Your pro';
    $('#cf-shirt').textContent = draft.main + ' · #' + (draft.num || '–');
    canvas.onpointerdown = (e) => {
      const origin = yaw;
      canvas.setPointerCapture(e.pointerId);
      canvas.onpointermove = (move) => {
        if (!canvas.hasPointerCapture(move.pointerId)) return;
        yaw = origin - ((move.clientX - e.clientX) * Math.PI * 2) / canvas.clientWidth;
        model();
      };
    };
  }
  function studioInput(id) {
    const v = value(id);
    dirty = true;
    if (id === 'name' || id === 'num') {
      draft[id] = id === 'name' ? v : Number(v);
      model();
      return;
    }
    if (id === 'points' || id === 'every') {
      setup[id === 'points' ? 'points' : 'traitEvery'] = Number(v);
      return;
    }
    if (id === 'template') {
      setup.template = Number(v);
      draft = setup.template ? upgradeProfile(setup.pool.find((p) => p.num === setup.template)) : starter();
    }
    if (id === 'pos') {
      draft.main = v;
      draft.subs = draft.subs.filter((p) => p !== v);
    }
    if (id === 'style' || id === 'build') {
      draft[id] = v;
      model();
      return;
    }
    if (id.startsWith('move-')) {
      draft.moves[id.slice(5)] = v;
      return;
    }
    if (id === 'club') setup.club = Number(v);
    if (id === 'include') setup.include = v === 'true';
    render(true);
  }
  function leaveStudio() {
    if (dirty && !confirm('Discard unsaved player changes?')) return;
    page = previousPage;
    render();
  }
  async function loadPool(file) {
    if (!file) return;
    const owner = setup;
    try {
      if (file.size > 2000000) throw Error();
      const data = masterData(await file.text());
      if (owner !== setup || page !== 'create') return;
      if (!data.players.length) throw Error();
      setup.pool = data.players.map(upgradeProfile);
      setup.template = setup.pool.find((p) => p.num === setup.template && p.name === draft.name)?.num || 0;
      setup.label = file.name;
      setup.include = true;
      dirty = true;
      render(true);
    } catch {
      alert('Choose a non-empty Strikeflow master roster or player export. Your current selection was kept.');
    }
  }

  const starter = () =>
    upgradeProfile({
      name: 'Rookie',
      num: 9,
      main: 'ST',
      skin: 2,
      hair: 0,
      boots: 1,
      style: 'Swept',
      ratings: buildRatings(PRESETS.Striker),
    });
  function identity() {
    const p = w.pro;
    return (
      `<div class="cf-id"><div id="cf-face"></div><div>${chip(names[w.club] + '   /   ' + p.main + '  #' + p.num)}<h4>${E(p.name)}</h4><strong>${overall(p.ratings)} OVR · Age ${p.age} · Level ${w.level}</strong></div></div>` +
      meter('Experience', w.xp, C.needed(w)) +
      row(
        btn('tab:Growth', 'Develop · ' + w.bank + ' pts / ' + w.picks + ' traits ›', 'cf-link'),
        btn('edit', 'Edit my pro', '', w.retired),
      )
    );
  }
  const summary = (s) =>
    band(
      cell('Apps', s.apps),
      cell('Goals', s.goals),
      cell('Assists', s.assists),
      cell('Rating', avg(s)),
      cell('Team', team(s)),
    );
  function overview() {
    const c = w.clubs[w.club],
      rank = C.table(w, c.tier).indexOf(c) + 1,
      t = C.target(w);
    const day = w.calendar[w.day],
      g = C.fixture(w);
    let left = '';
    if (day) {
      const opp = C.rival(w),
        r = w.clubs[opp];
      left =
        panel(
          '',
          chip(
            (day.kind === 'League' ? leagues[c.tier] : day.kind === 'Cup' ? 'Union Cup' : 'Promotion') +
              '  /  ' +
              day.title +
              '  ·  ' +
              (g.a === w.club ? 'Home' : 'Away'),
          ) +
            `<div class="cf-versus"><div>${crest(w.club)}${names[w.club]}</div><em>${w.before ? score(w.before.goals) : 'VS'}</em><div>${crest(opp)}${names[opp]}</div></div>` +
            row(
              '<strong>' +
                (w.before ? 'Substitute · Enter at 60′' : 'Starting XI · ' + C.position(w)) +
                '</strong>',
              chip(C.lineup(w, w.club).shape + ' · ' + PLANS[c.plan].label),
            ) +
            `<p>Opponent · ${leagues[r.tier]} / ${r.shape} / ${PLANS[r.plan].label}</p>` +
            `<div class="cf-form"><label>Match role<select id="cf-role">${[w.pro.main, ...w.pro.subs].map((k) => '<option value="' + k + '" ' + (C.position(w) === k ? 'selected' : '') + '>' + k + ' · ' + fitLabel(fit(w.pro, k), w.pro, k) + '</option>').join('')}</select></label>${fieldFor(
              'Control',
              'control',
              [
                [true, 'My pro'],
                [false, 'Whole team'],
              ],
              w.solo,
            )}${fieldFor(
              'Opponent AI',
              'difficulty',
              LEVELS.map((v, i) => [i, v.name]),
              w.difficulty,
            )}${fieldFor(
              'Length',
              'minutes',
              DURATIONS.map((x) => [x, x + ' min']),
              w.minutes,
            )}</div>` +
            `<div class="cf-play">${btn('play', w.before ? 'Play from 60′' : 'Play match', 'cf-primary')}${btn('sim', 'Quick sim')}</div>` +
            `<p>${w.solo ? 'Stay on your pro. Use ' + E(input.label('pass')) + ' to call for the ball.' : 'Switch freely. Only your pro’s actions count for progression.'} Quick sim earns 65% XP. Pause during a match to simulate the rest.</p>`,
          'cf-feature',
        ) +
        panel(
          'Weekly focus',
          fieldFor('Training objective', 'focus', Object.keys(C.focusList), w.focus) +
            '<p>' +
            C.focusList[w.focus] +
            (w.focus === 'Recovery' ? '.' : ' for +25 XP when played.') +
            '</p>' +
            meter('Fitness', C.fitNow(w), 100) +
            meter('Manager trust', w.trust, 100) +
            '<p>Below 62 fitness or 48 trust, outfield players come off the bench in league games.</p>',
        );
    } else {
      const a = w.review;
      left = panel(
        'Season complete',
        chip(leagues[a.tier]) +
          '<h4>' +
          names[w.club] +
          ' · #' +
          a.rank +
          '</h4><p>' +
          E(a.awards.join(' · ') || 'Season finished') +
          '</p><p>Next division · ' +
          leagues[a.next[w.club]] +
          '</p>' +
          btn(
            w.retired ? 'tab:Records' : 'tab:Agent',
            w.retired ? 'Retired · View career' : 'Review contracts',
            'cf-primary',
          ),
        'cf-feature',
      );
    }
    const right =
      panel('', identity()) +
      panel(
        'Season so far',
        summary(w.pro.st) +
          row(
            chip(leagues[c.tier] + ' · #' + rank + ' · ' + c.points + ' pts'),
            btn('tab:League', 'Table ›', 'cf-link'),
          ) +
          (w.records.length
            ? '<div class="cf-formline">Last five ' +
              w.records
                .slice(-5)
                .map((m) => {
                  const result = m.win ? 'W' : m.goals[0] === m.goals[1] && !m.pens ? 'D' : 'L';
                  return '<b class="cf-' + result + '">' + result + '</b>';
                })
                .join('') +
              '</div>'
            : '') +
          (w.report
            ? row(
                '<strong>' +
                  codes[w.club] +
                  '  ' +
                  score(w.report.goals) +
                  '  ' +
                  codes[w.report.opp] +
                  '</strong>',
                btn('tab:Report', 'Last report ›', 'cf-link'),
              )
            : ''),
      ) +
      panel(
        'Contract progress',
        meter(t.text, t.value, t.goal) +
          meter('Contract score', t.score, 100) +
          row(chip('Next tier · 68+'), btn('tab:Agent', 'View terms ›', 'cf-link')),
      );
    return `<div class="cf-duo"><div>${left}</div><div>${right}</div></div>`;
  }

  // ── Performance report, development and scouting ──
  function detail(s) {
    return (
      summary(s) +
      band(
        cell('Minutes', s.mins),
        cell('Shots', s.shots),
        cell('Passes', s.complete + '/' + s.passes),
        cell('Accuracy', s.passes ? accuracy(s) + '%' : '—'),
        cell('Skills won', s.dribbles),
      ) +
      band(
        cell('Tackles', s.tackles),
        cell('Interceptions', s.interceptions),
        cell('Blocks', s.blocks),
        cell('Saves', s.saves),
        cell('Clean sheets', s.sheets),
      ) +
      band(cell('Dispossessed', s.losses), cell('Fouls', s.fouls))
    );
  }
  function report() {
    const r = w.report,
      s = r.s;
    const notes = [];
    if (s.assists) notes.push('Your final pass created a goal.');
    if (s.complete >= 3) notes.push('Good link play kept possession moving.');
    if (s.tackles + s.interceptions + s.blocks >= 2) notes.push('You broke up multiple attacks.');
    if (s.saves > 0) notes.push('Your saves protected the back line.');
    if (s.losses > 1 || s.passes - s.complete > 2)
      notes.push('Try a shorter outlet when pressed to limit turnovers.');
    if (s.fouls) notes.push('Delay your challenge until the ball is exposed.');
    if (!notes.length) notes.push('Find a passing lane and combine with a teammate to lift your team grade.');
    return (
      panel(
        '',
        row(
          chip(
            r.tag +
              (r.simulatedFrom != null
                ? ' · Simulated from ' + r.simulatedFrom + '′ · ' + r.xpRate + '% XP'
                : r.played
                  ? ' · Played'
                  : ' · Simulated'),
          ),
          btn(
            'tab:' + (w.review ? 'Agent' : 'Matchday'),
            w.review ? 'Season review ›' : 'Next fixture ›',
            'cf-primary',
          ),
        ) +
          `<h4>${codes[w.club]} &nbsp; ${score(r.goals)} &nbsp; ${codes[r.opp]} ${r.pens ? ' · Pens ' + score(r.pens) : ''}</h4>` +
          band(
            cell('Match rating', avg(s)),
            cell('Teammate grade', team(s)),
            cell('XP', '+' + r.xp),
            cell('Trust', (r.trust > 0 ? '+' : '') + r.trust),
            cell('Pay', money(r.pay)),
          ),
        'cf-feature',
      ) +
      `<div class="cf-duo"><div>${panel('Manager feedback', '<p>' + notes.join(' ') + '</p>' + chip(r.focus + ' · ' + (r.hit ? 'Completed' : r.focus === 'Recovery' ? 'Rested' : 'Missed')) + detail(s))}</div><div>` +
      panel(
        'Progression',
        band(...Object.entries(r.rewards).map(([k, v]) => cell(k, '+' + v))) +
          meter('Level ' + w.level, w.xp, C.needed(w)) +
          (r.levels
            ? `<p>Level up · +${r.levels * w.rules.points} points${r.picks ? ' · +' + r.picks + ' trait pick' : ''}</p>`
            : '') +
          btn('tab:Growth', w.bank + ' available points · Develop pro ›', 'cf-link'),
      ) +
      '</div></div>' +
      [0, 1]
        .map((side) =>
          panel(
            names[side ? r.opp : w.club],
            grid(
              'Player|Pos|Min|Rating|Team|G|A|Pass|Tkl|Int|Saves',
              r.sheet
                .filter((x) => x.side === side)
                .map((x) => {
                  const p = x.s;
                  return tr(
                    [
                      x.name,
                      x.position,
                      p.mins,
                      avg(p),
                      team(p),
                      p.goals,
                      p.assists,
                      p.complete + '/' + p.passes,
                      p.tackles,
                      p.interceptions,
                      p.saves,
                    ],
                    x.pro,
                  );
                }),
            ),
          ),
        )
        .join('')
    );
  }
  function growth() {
    return (
      panel(
        '',
        row(
          '<h4>' + overall(w.pro.ratings) + ' OVR</h4>',
          chip('Level ' + w.level + '  /  ' + w.bank + ' points  /  ' + w.picks + ' trait picks'),
          btn('pro', 'View pro'),
        ) +
          meter('Next level', w.xp, C.needed(w)) +
          `<p>+${w.rules.points} attribute points per level. Choose a trait every ${w.rules.traitEvery} levels. Select any name for details. Upgrades are permanent.</p>`,
        'cf-feature',
      ) +
      '<div class="cf-two">' +
      PLAYER_CATEGORIES.map((group) => {
        const stats = group.stats
          .map(([k, label]) => {
            const n = w.pro.ratings[k],
              left = Math.min(5, w.bank, MAX_RATING - n);
            return row(
              btn('stat:' + k, label, 'cf-link'),
              '<b>' + n + '</b>',
              btn('point:' + k, '+1', '', left < 1 || w.retired),
              btn('five:' + k, '+' + Math.max(1, left), '', left < 2 || w.retired),
            );
          })
          .join('');
        const traits = group.traits
          .map((k) => {
            const has = w.pro.traits.includes(k);
            return row(
              btn('trait:' + k, TRAITS[k][0], 'cf-link'),
              has ? chip('Equipped') : btn('learn:' + k, 'Unlock', '', !w.picks || w.retired),
            );
          })
          .join('');
        return panel(group.name, stats + (traits ? '<hr>' + chip('Traits') + traits : ''), 'cf-growth');
      }).join('') +
      '</div>'
    );
  }
  function club() {
    const c = w.clubs[w.club],
      l = C.lineup(w, w.club, !!w.before);
    const deployed = [...TACTICS[l.shape].slots.split(' '), 'GK'];
    const players = [...l.members, ...[w.pro, ...c.players].filter((p) => !l.members.includes(p))];
    const list = players.map((p, i) => {
      const s = p.st;
      return (
        `<tr class="${p === w.pro ? 'cf-you' : ''}"><td>${btn(p === w.pro ? 'pro' : 'view:' + c.players.indexOf(p), p.name, 'cf-link')}</td>` +
        [
          i < 11 ? 'XI' : 'Sub',
          i < 11 ? deployed[i] : p.main,
          p.age,
          overall(p.ratings),
          s.apps,
          s.goals,
          s.assists,
          avg(s),
          team(s),
          s.saves,
          p.custom ? 'My roster' : p.rookie ? 'Academy' : '',
        ]
          .map((n) => '<td>' + E(n) + '</td>')
          .join('') +
        '</tr>'
      );
    });
    const rookies = w.clubs
      .flatMap((c) => c.players.filter((p) => p.rookie).map((p) => ({ p, id: c.id })))
      .sort((a, b) => overall(b.p.ratings) - overall(a.p.ratings));
    return (
      panel(
        names[w.club] + ' · ' + l.shape + ' · ' + PLANS[c.plan].label,
        '<p>Select a name to scout a player. Season totals include all competitions.</p>' +
          grid('Player|Role|Pos|Age|OVR|Apps|G|A|Rating|Team|Saves|Intake', list),
      ) +
      (rookies.length
        ? panel(
            'Academy intake · ' + rookies.length + ' new players',
            grid(
              'Prospect|Club|Position|Age|OVR',
              rookies
                .slice(0, 10)
                .map(({ p, id }) =>
                  tr([p.name, names[id], p.main, p.age, overall(p.ratings)], id === w.club),
                ),
            ),
          ) +
          panel(
            'Summer transfers',
            grid(
              'Club|Signed|Club|Signed',
              (w.news || []).map((n) =>
                tr([names[n.a], n.to, names[n.b], n.from], n.a === w.club || n.b === w.club),
              ),
            ),
          )
        : '')
    );
  }
  function calendar() {
    return (
      panel(
        'Season ' + w.season + ' · Fixtures',
        grid(
          'Round|Competition|Home|Score|Away|Penalties',
          w.calendar.map((d, i) => {
            const f = C.fixture(w, i);
            return tr(
              [
                d.title,
                d.kind,
                f ? names[f.a] : i < w.day ? '—' : 'Pending',
                f?.goals ? score(f.goals) : w.day === i ? 'NEXT' : '·',
                f ? names[f.b] : '—',
                f?.pens ? score(f.pens) : '',
              ],
              i === w.day,
            );
          }),
        ),
      ) +
      panel(
        'Union Cup · Knockout rounds',
        grid(
          'Round|Home|Score|Away|Winner',
          w.calendar
            .filter((d) => d.kind !== 'League')
            .flatMap((d) =>
              d.games.map((f) =>
                tr(
                  [d.title, names[f.a], f.goals ? score(f.goals) : 'v', names[f.b], names[f.winner] || '—'],
                  f.a === w.club || f.b === w.club,
                ),
              ),
            ),
        ),
      )
    );
  }
  function league() {
    const leaders = C.leaders(w, tier);
    return (
      panel(
        leagues[tier],
        row(...leagues.map((name, i) => btn('tier:' + i, name, i === tier ? 'cf-on' : ''))) +
          grid(
            '#|Club|P|W|D|L|GF|GA|GD|Pts|Race',
            C.table(w, tier).map((c, i) =>
              tr(
                [
                  i + 1,
                  names[c.id],
                  c.wins + c.draws + c.losses,
                  c.wins,
                  c.draws,
                  c.losses,
                  c.gf,
                  c.ga,
                  c.gf - c.ga,
                  c.points,
                  i === 0
                    ? tier === 3
                      ? 'Title'
                      : 'Promotion'
                    : i < 3 && tier < 3
                      ? 'Playoff'
                      : i >= 6 && tier > 0
                        ? 'Relegation'
                        : '',
                ],
                c.id === w.club,
              ),
            ),
          ) +
          '<p>Three points for a win, one for a draw. Ties use goal difference, goals scored, then club order. Second and third play for the remaining promotion place.</p>',
      ) +
      panel(
        'Scoring leaders · All competitions',
        grid(
          'Player|Club|Apps|Goals|Assists|Rating',
          leaders
            .slice(0, 10)
            .map(({ p, id }) =>
              tr([p.name, names[id], p.st.apps, p.st.goals, p.st.assists, avg(p.st)], p === w.pro),
            ),
        ),
      )
    );
  }
  function agent() {
    const t = C.target(w),
      r = w.review;
    const review = r
      ? panel(
          'Season review · ' + r.score + ' / 100',
          `<h4>${w.retired ? 'Retirement' : r.rank + ' / 8 · ' + leagues[r.tier]}</h4><p>${E(r.awards.join(' · ') || 'No honours this season')}<br>Union Cup · ${names[r.cup]}<br>Golden boot · ${E(r.boot)}</p>` +
            summary(w.pro.st),
          'cf-feature',
        )
      : '';
    return (
      review +
      (r && !w.retired
        ? panel(
            'One-season offers',
            '<p>Each club offers a guaranteed appearance fee and a bonus for a 7.0+ rating. Choose a package to start the next season.</p>',
          ) +
          '<div class="cf-two">' +
          w.offers
            .map((o, i) => {
              const incentive = C.terms(o, true),
                club = w.clubs[o.id];
              const peers = club.players.filter((p) => p.main === w.pro.main).map((p) => overall(p.ratings));
              const rival = peers.length
                ? 'Best ' + w.pro.main + ' · ' + Math.max(...peers) + ' OVR'
                : 'Open position · ' + w.pro.main;
              return panel(
                names[o.id],
                chip(leagues[r.next[o.id]] + ' · ' + o.type) +
                  '<p>' +
                  PLANS[w.clubs[o.id].plan].label +
                  ' · ' +
                  w.clubs[o.id].shape +
                  ' base<br>' +
                  rival +
                  '</p>' +
                  row(
                    btn('sign:' + i, 'Standard · ' + money(o.wage) + ' + ' + money(o.bonus), 'cf-primary'),
                  ) +
                  row(
                    btn(
                      'bonus:' + i,
                      'Performance · ' + money(incentive.wage) + ' + ' + money(incentive.bonus),
                    ),
                  ),
              );
            })
            .join('') +
          '</div>'
        : '') +
      panel(
        'Your contract',
        band(
          cell('Appearance', money(w.wage)),
          cell('7.0+ bonus', money(w.bonus)),
          cell('Season', money(w.winnings)),
          cell('Career', money(w.cash)),
        ) +
          meter('Contract score', t.score, 100) +
          meter(t.text, t.value, t.goal) +
          band(
            cell('Match rating', avg(w.pro.st)),
            cell('Team grade', team(w.pro.st)),
            cell('Trust', w.trust),
            cell('Minutes', w.pro.st.mins),
          ) +
          '<p>Up to 29 points for match ratings, 24 for teamwork, 27 for your position target, 15 for manager trust and 5 for minutes played. Stops include tackles, blocks and interceptions.</p>' +
          '<p>38 opens renewal talks. 68 earns interest one tier up. Promotion with your club is another way to move up. A fallback offer keeps your career going after a difficult season.</p>' +
          (!r
            ? fieldFor(
                'Preferred club · Contact if eligible next season',
                'goal',
                [
                  ['', 'No preference'],
                  ...w.clubs
                    .filter((c) => c.id !== w.club)
                    .map((c) => [c.id, names[c.id] + ' · ' + leagues[c.tier]]),
                ],
                w.goal ?? '',
              )
            : ''),
      )
    );
  }
  function records() {
    return (
      panel('Lifetime · ' + w.history.length + ' completed seasons', detail(w.totals)) +
      panel(
        'Season archive',
        grid(
          'Year|Club|League|Finish|Goals|Assists|Rating|Team|Score|Honours',
          w.history.map((x) =>
            tr([
              x.season,
              names[x.club],
              leagues[x.tier],
              x.rank,
              x.st.goals,
              x.st.assists,
              avg(x.st),
              team(x.st),
              x.score,
              x.awards.join(' · '),
            ]),
          ),
        ),
      ) +
      panel(
        'This season',
        detail(w.pro.st) +
          grid(
            'Round|Opponent|Score|Mins|G|A|Team|Rating|XP|Mode',
            w.records.map((r) =>
              tr([
                r.tag,
                names[r.opp],
                score(r.goals),
                r.s.mins,
                r.s.goals,
                r.s.assists,
                team(r.s),
                avg(r.s),
                r.xp,
                r.simulatedFrom != null ? 'Live to ' + r.simulatedFrom + '′' : r.played ? 'Live' : 'Sim',
              ]),
            ),
          ),
      )
    );
  }
  function storage() {
    return (
      panel(
        'Career ' + slot + ' · ' + w.pro.name,
        '<p>Autosaves after each completed game, upgrade and contract. Leaving an unfinished match returns you to pre-match setup. Keep this backup separate from your master roster.</p>' +
          row(
            btn('export', 'Export backup', 'cf-primary'),
            btn('import', 'Restore backup'),
            btn('slots', 'Career slots'),
            btn('delete', 'Delete career', 'cf-danger'),
          ) +
          importForm(),
      ) +
      panel(
        'Career rules',
        `<p>${w.rules.points} points per level · 1 trait every ${w.rules.traitEvery} levels · All ratings capped at ${MAX_RATING}. A career lasts through age 38. Your club and opponents recruit new academy players each summer.</p>`,
      )
    );
  }

  // The six main destinations stay in place. Related screens share a second
  // row, so player tools and league tools are easy to find at any stage.
  function navigation() {
    const current =
      page === 'Records'
        ? 'Growth'
        : ['Directory', 'Calendar'].includes(page)
          ? 'League'
          : page === 'Report'
            ? 'Matchday'
            : page;
    const labels = {
      Matchday: 'Matchday',
      Growth: 'My pro',
      Club: 'Club',
      League: 'League',
      Agent: 'Contracts',
      Save: 'Saves',
    };
    const items = Object.entries(labels)
      .map(([k, label]) => {
        if (k === 'Growth' && (w.bank || w.picks)) label += '  +';
        if (k === 'Agent' && w.review && !w.retired) label += '  !';
        return btn('tab:' + k, label, current === k ? 'cf-on' : '');
      })
      .join('');
    const tools = {
      Growth: [
        ['Growth', 'Attributes & traits'],
        ['Records', 'Career stats'],
      ],
      League: [
        ['League', 'Standings'],
        ['Calendar', 'Fixtures & results'],
        ['Directory', 'Find players'],
      ],
    }[current];
    const more = tools
      ? '<div class="cf-subnav">' +
        tools.map(([k, title]) => btn('tab:' + k, title, k === page ? 'cf-current' : '')).join('') +
        (current === 'Growth' ? btn('edit', 'Edit my pro', 'cf-primary', w.retired) : '') +
        '</div>'
      : '';
    return (
      '<div class="cf-navigation">' +
      head('My Career', chip('Season ' + w.season + ' · ' + leagues[w.startTier])) +
      '<div class="cf-tabs">' +
      items +
      '</div>' +
      more +
      '</div>'
    );
  }
  function directory() {
    const total = w.clubs.reduce((n, c) => n + c.players.filter((p) => p.custom).length, 0);
    return panel(
      'Find players',
      `<p>${total ? total + ' players from your roster are active this season.' : 'This career uses generated players.'} Select a name to see the player’s ratings and traits.</p>
      <div class="cf-lookup">
        <label>Search<input id="cf-search" type="search" placeholder="Name, position or club" maxlength="60"></label>
        ${fieldFor(
          'Source',
          'filter',
          [
            ['all', 'All players'],
            ['custom', 'My roster'],
            ['academy', 'New rookies'],
          ],
          total ? 'custom' : 'all',
        )}
        ${fieldFor('Division', 'division', [['all', 'All divisions'], ...leagues.map((name, i) => [i, name])], 'all')}
      </div><div id="cf-results"></div>`,
    );
  }
  function searchDirectory() {
    const query = value('search').trim().toLowerCase(),
      source = value('filter'),
      level = value('division');
    const list = [];
    for (const c of w.clubs) {
      if (level !== 'all' && Number(level) !== c.tier) continue;
      const members = c.players.slice();
      if (c.id === w.club) members.push(w.pro);
      members.forEach((p, i) => {
        if ((source === 'custom' && !p.custom) || (source === 'academy' && !p.rookie)) return;
        if (![p.name, p.main, ...p.subs, names[c.id]].join(' ').toLowerCase().includes(query)) return;
        list.push({ p, c, i, ovr: overall(p.ratings) });
      });
    }
    list.sort((a, b) => b.ovr - a.ovr || a.p.name.localeCompare(b.p.name));
    $('#cf-results').innerHTML = list.length
      ? '<p>' +
        list.length +
        ' results · Highest overall first</p>' +
        grid(
          'Player|OVR|Position|Club|League|Apps|Goals|Source',
          list.map(
            ({ p, c, i, ovr }) =>
              '<tr><td>' +
              btn(p === w.pro ? 'pro' : 'scout:' + c.id + ':' + i, p.name, 'cf-link') +
              '</td>' +
              [
                ovr,
                p.main,
                names[c.id],
                leagues[c.tier],
                p.st.apps,
                p.st.goals,
                p === w.pro ? 'My pro' : p.custom ? 'My roster' : p.rookie ? 'Academy' : 'Generated',
              ]
                .map((x) => '<td>' + E(x) + '</td>')
                .join('') +
              '</tr>',
          ),
        )
      : '<p>No matches. Try another name or change the filters.</p>';
  }

  const views = {
    Directory: directory,
    Matchday: overview,
    Club: club,
    Calendar: calendar,
    League: league,
    Agent: agent,
    Records: records,
    Save: storage,
    Growth: growth,
    Report: report,
  };
  function render(keep = false) {
    const scroll = keep ? root.scrollTop : 0;
    let html;
    if (page === 'slots') html = slots();
    else if (isEditing()) html = studio();
    else {
      html =
        navigation() + (message ? '<div class="cf-message">' + E(message) + '</div>' : '') + views[page]();
    }
    root.innerHTML = (error ? '<div class="cf-error">' + E(error) + '</div>' : '') + html;
    if (isEditing()) model();
    else if (page === 'Directory') searchDirectory();
    else if ($('#cf-face')) $('#cf-face').replaceChildren(squadPortrait(w.pro));
    root.scrollTop = scroll;
  }
  function enter(world, i) {
    w = world;
    slot = i;
    tier = w.startTier;
    page = w.review ? 'Agent' : 'Matchday';
    render();
  }
  function actCareer(a) {
    const [cmd, k, arg] = a.split(':'),
      i = Number(k);
    message = '';
    switch (cmd) {
      case 'home':
        act('menu');
        return;
      case 'slots':
        page = 'slots';
        break;
      case 'open':
        enter(read(i), i);
        return;
      case 'new':
        if (!session.has(i)) {
          try {
            if (localStorage.getItem(key(i)) && !confirm('Replace the unreadable save after signing?'))
              return;
          } catch {}
        }
        slot = i;
        startStudio(true);
        break;

      case 'edit':
        if (w.retired) return;
        startStudio(false);
        break;
      case 'cancelEdit':
        leaveStudio();
        return;
      case 'studio':
        studioTab = i;
        break;
      case 'turn':
        yaw += (i * Math.PI) / 4;
        model();
        return;
      case 'zoom':
        zoom = !zoom;
        render(true);
        return;
      case 'gear':
      case 'sub': {
        const list = cmd === 'gear' ? draft.gear : draft.subs;
        if (list.includes(k)) list.splice(list.indexOf(k), 1);
        else list.push(k);
        dirty = true;
        render(true);
        return;
      }
      case 'paint':
        draft[k] = k === 'accent' ? arg : Number(arg);
        dirty = true;
        render(true);
        return;
      case 'clearGear':
        draft.gear = [];
        dirty = true;
        render(true);
        return;
      case 'defaultMoves':
        draft.moves = starter().moves;
        dirty = true;
        render(true);
        return;
      case 'pickRoster':
        $('#cf-roster').click();
        return;
      case 'useLocal':
        setup.pool = roster.publicRoster();
        setup.label = 'My players';
        setup.include = true;
        setup.template = 0;
        dirty = true;
        render(true);
        return;
      case 'commit':
      case 'create': {
        draft.name = draft.name.trim();
        if (!validProfile(draft)) {
          studioTab = 0;
          render();
          return alert('Enter a player name and a shirt number from 1 to 99.');
        }
        if (cmd === 'commit') {
          if (!C.editPro(w, draft)) return;
          page = previousPage;
          message =
            'Changes saved. ' +
            w.pro.name +
            ' · ' +
            w.pro.main +
            (w.pro.subs.length ? ' / ' + w.pro.subs.join(' / ') : '');
          save();
          break;
        }
        const { points, traitEvery } = setup;
        if (
          !Number.isInteger(points) ||
          points < 1 ||
          points > 100 ||
          !Number.isInteger(traitEvery) ||
          traitEvery < 1 ||
          traitEvery > 20
        )
          return alert('Choose 1–100 attribute points and a trait interval of 1–20 levels.');
        const players = placements();
        w = C.create(draft, setup.club, { ...CAREER_RULES, points, traitEvery }, Date.now(), players);
        if (players.length)
          message =
            players.length + ' players joined the leagues. Go to League › Find players to see their clubs.';
        save();
        enter(w, slot);
        return;
      }
      case 'scout': {
        const p = w.clubs[i].players[Number(arg)];
        showPlayer(p, p.main, i !== w.club);
        return;
      }

      case 'tab':
        if (k === 'League') tier = w.startTier;
        page = k;
        break;
      case 'tier':
        tier = i;
        break;
      case 'play':
        if (!C.fixture(w) || w.review) return;
        unlock();
        game = new CareerMatch(w, input, renderer, sound);
        selectScene('game');
        renderer.start(game);
        renderer.draw(game, 0);
        captureMouse();
        return;
      case 'sim':
        if (!C.advance(w)) return;
        page = 'Report';
        save();
        break;
      case 'pro':
        showPlayer(w.pro, w.pro.main, false);
        return;
      case 'view': {
        const p = w.clubs[w.club].players[i];
        showPlayer(p, p.main, false);
        return;
      }
      case 'stat':
      case 'trait':
        showAttribute(cmd, k, w.pro, w.pro.main);
        return;
      case 'point':
      case 'five':
        if (C.spend(w, k, cmd === 'point' ? 1 : Math.min(w.bank, 5, MAX_RATING - w.pro.ratings[k]))) save();
        render(true);
        return;
      case 'learn':
        if (confirm('Unlock ' + TRAITS[k][0] + ' permanently?') && C.learn(w, k)) save();
        render(true);
        return;
      case 'sign':
      case 'bonus':
        if (!confirm('Sign for ' + names[w.offers[i].id] + ' and start the next season?')) return;
        if (C.sign(w, i, cmd === 'bonus')) {
          message = 'Welcome to ' + names[w.club] + '. See Club for the new academy intake and transfers.';
          save();
          enter(w, slot);
        }
        return;
      case 'export': {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(w)], { type: 'application/json' }));
        link.download = 'Strikeflow-Career-' + slot + '-S' + w.season + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1500);
        return;
      }
      case 'import':
        $('#cf-file').click();
        return;
      case 'delete':
        if (!confirm('Delete ' + w.pro.name + ' and the entire career in slot ' + slot + '?')) return;
        try {
          localStorage.removeItem(key(slot));
        } catch {}
        session.delete(slot);
        w = null;
        page = 'slots';
        break;
    }
    render();
  }
  async function restore(file) {
    if (!file) return;
    try {
      if (file.size > 2000000) throw Error();
      const data = C.load(await file.text());
      if (scene !== 'career') return;
      const i = Number(
        prompt(
          'Restore ' + data.pro.name + ' to which slot? Enter 1, 2 or 3.',
          page === 'slots' ? '1' : String(slot),
        ),
      );
      if (![1, 2, 3].includes(i)) return;
      if (
        (session.has(i) || localStorage.getItem(key(i))) &&
        !confirm('Replace the career in slot ' + i + '?')
      )
        return;
      slot = i;
      w = data;
      save();
      enter(w, i);
    } catch {
      alert('Could not restore this backup. Use a Strikeflow career JSON file.');
    }
  }
  function open() {
    root = $('#career');
    page = 'slots';
    message = '';
    selectScene('career');
    root.onclick = (e) => {
      const b = e.target.closest('button[data-c]');
      if (b && !b.disabled && scene === 'career') actCareer(b.dataset.c);
    };
    root.oninput = (e) => {
      const id = e.target.id.slice(3);
      if (page === 'Directory' && id === 'search') searchDirectory();
      if (isEditing() && ['name', 'num', 'points', 'every'].includes(id)) studioInput(id);
    };
    root.onchange = (e) => {
      const id = e.target.id.slice(3);
      if (id === 'file') {
        restore(e.target.files[0]);
        e.target.value = '';
        return;
      }
      if (page === 'Directory') {
        searchDirectory();
        return;
      }
      if (isEditing()) {
        if (id === 'roster') loadPool(e.target.files[0]);
        else studioInput(id);
        return;
      }
      if (id === 'role') C.setRole(w, value(id));
      if (id === 'control') w.solo = value(id) === 'true';
      if (id === 'focus') {
        w.focus = value(id);
        if (C.sub(w) !== !!w.before) C.prepareStart(w);
      }
      if (id === 'goal') w.goal = value(id) === '' ? null : +value(id);
      if (id === 'difficulty' || id === 'minutes') w[id] = +value(id);
      save();
      render(true);
    };
    render();
  }
  function back(next) {
    game = null;
    page = next;
    selectScene('career');
    render();
  }
  function finish(match) {
    if (match !== game || !match.done) return;
    C.advance(w, match.result());
    save();
    back('Report');
  }
  function abort() {
    if (confirm('Leave this fixture? Match progress will be discarded.')) back('Matchday');
  }
  function simulateEnd(match) {
    if (match === game && scene === 'paused' && C.simulateEnd(match, w)) finish(match);
  }
  function escape() {
    if (isEditing()) {
      leaveStudio();
      return true;
    }
    if (page === 'slots') return false;
    page = page === 'Matchday' ? 'slots' : 'Matchday';
    message = '';
    render();
    return true;
  }
  return { open, finish, abort, simulateEnd, escape };
})();
