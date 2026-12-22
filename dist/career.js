'use strict';
// ── MY CAREER  /  The football world ──
// A career owns its players, season and RNG. No writes to the exhibition roster.
// Tier zero is the entry league. Changing the club order changes save identities.
const Career = (() => {
  const leagues = ['County League', 'National Division', 'Championship', 'Crown League'];
  const names = [
    'Ashford Vale',
    'Bristol Docks',
    'York Minsters',
    'Wessex Green',
    'Trent Rovers',
    'Dover Cliffs',
    'Exeter Borough',
    'Pennine FC',
    'Plymouth Sound',
    'Oxford Scholar',
    'Tyne Albion',
    'Sheffield Forge',
    'Hull Mariners',
    'Cardiff Crown',
    'Birmingham Vale',
    'Preston Town',
    'Severn City',
    'Leeds White',
    'East London Irons',
    'South Coast Saints',
    'Brighton Shore',
    'Nottingham Oak',
    'Mersey Blue',
    'Westfield Villa',
    'Manchester Sky',
    'North London Reds',
    'Tyneside United',
    'Mersey Kings',
    'West London Royal',
    'Manchester Forge',
    'Tottenham Vale',
    'Leicester Foxes',
  ];
  const codes =
    'ASH BDK YMK WES TRV DOV EXB PEN PLY OXS TAL SHF HUL CAR BIV PRE SEV LEE ELI SCS BRI NOT MEB WFV MSK NLR TYN MKG WLR MFR TTV LFX'.split(
      ' ',
    );
  const surnames =
    'Frost Mora Osei Ahmed Muller Diallo Stone Klein Martin Reed Lewis Clarke West Vogel Evans Brooks Miles Holt Kato Park Ortega Eze Hughes Quinn Gray Saul Rossi Berg Silva Hassan Roux Kim Moss Malik Navarro Duran Bruno Costa Shaw Han Kovac Flores Ito Ramos Keane Reid Reyes Cole Cruz Long Sato Wolf Ives Owens Perry Tran Vega Zhang Singh Peters Hart Walsh Dunn Lawal Tsai Ball Costa Burke Felix Ng Boyd Abel Adebayo King Singh Ruiz Okafor Arai Nash Young Dean Lane Gallo Costa Allen Lane Page Banks Lau Ross Hill Pope Ayala Woods'.split(
      ' ',
    );
  const roles = {
    ST: 'Striker',
    LW: 'Winger',
    RW: 'Winger',
    CAM: 'Playmaker',
    LM: 'Winger',
    RM: 'Winger',
    CM: 'Playmaker',
    CDM: 'Defender',
    LB: 'Defender',
    RB: 'Defender',
    CB: 'Defender',
    GK: 'Keeper',
  };
  const positions = (pos) =>
    pos === 'GK' ? 3 : ['CB', 'RB', 'LB'].includes(pos) ? 2 : ['ST', 'LW', 'RW'].includes(pos) ? 0 : 1;
  const allStats =
    'apps mins goals assists shots passes complete tackles interceptions saves dribbles losses fouls blocks sheets rating team'.split(
      ' ',
    );
  const blank = () => Object.fromEntries(allStats.map((k) => [k, 0]));
  const entry = (mins) => ({ ...blank(), apps: 1, mins });
  const mean = (s, k = 'rating') => (s.apps ? s[k] / s.apps : 0);
  const accuracy = (s) => (s.passes ? Math.round((100 * s.complete) / s.passes) : 0);
  const grade = (v) =>
    v >= 8.7
      ? 'A+'
      : v >= 8
        ? 'A'
        : v >= 7.5
          ? 'A−'
          : v >= 7
            ? 'B+'
            : v >= 6.6
              ? 'B'
              : v >= 6.3
                ? 'B−'
                : v >= 6
                  ? 'C'
                  : v >= 5
                    ? 'D'
                    : 'F';
  const round = (x) => Math.round(x * 10) / 10;
  const bound = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function random(w) {
    w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0;
    return w.seed / 4294967296;
  }
  const int = (w, n) => Math.floor(random(w) * n);
  const pick = (w, list) => list[int(w, list.length)];
  function shuffle(w, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = int(w, i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function ratings(pos, base) {
    const row = PRESETS[roles[pos]];
    return buildRatings(row.map((n) => bound(Math.round(base + (n - 80) * 0.55), 20, 150)));
  }
  function player(w, club, pos, num, rookie = false) {
    const age = rookie ? 17 + int(w, 3) : 19 + int(w, 16);
    const level = club.strength + int(w, 13) - 6 - (rookie ? 5 : 0);
    const stats = ratings(pos, level);
    for (const k of RATINGS) stats[k] += int(w, 11) - 5;
    const options =
      pos === 'GK'
        ? ['diver', 'keeper', 'sweeper']
        : [
            'rocket',
            'direct',
            'quickpass',
            'velvet',
            'sprinter',
            'interceptor',
            'wall',
            'chaser',
            'poacher',
            'header',
          ].filter((k) => TRAITS[k]);
    let name;
    do name = String.fromCharCode(65 + int(w, 26)) + '. ' + pick(w, surnames);
    while (club.players.some((p) => p.name === name));
    const shirt = upgradeProfile({
      name,
      main: pos,
      num,
      skin: int(w, MATERIALS.skin.length),
      hair: int(w, 4),
      boots: int(w, MATERIALS.boots.length),
      style: pick(w, HAIRSTYLES),
      build: pick(w, BUILDS),
      traits: random(w) < 0.24 + club.tier * 0.14 ? [pick(w, options)] : [],
      ratings: stats,
    });
    return {
      ...shirt,
      age,
      potential: overall(stats) + Math.max(0, 28 - age) + int(w, 9),
      rookie,
      st: blank(),
    };
  }
  const slots = (shape) => [...TACTICS[shape].slots.split(' '), 'GK'];
  const clearTable = (c) => Object.assign(c, { wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, points: 0 });
  // Work on copies. Break ties using the save's RNG before sorting by OVR.
  function distribute(w, roster) {
    const seen = new Set();
    const pool = [];
    for (const raw of roster) {
      const p = upgradeProfile(raw);
      if (!validProfile(p) || seen.has(p.num)) continue;
      seen.add(p.num);
      pool.push(p);
    }
    shuffle(w, pool).sort((a, b) => overall(b.ratings) - overall(a.ratings));
    // Keep the original rank distribution when it meets the minimum. Otherwise
    // enlarge the upper group and split it by rank, strongest in the Crown.
    const qualified = pool.filter((p) => overall(p.ratings) >= CAREER_TOP_TWO_MIN_OVR).length;
    const upper = Math.max(qualified, pool.length < 4 ? 1 : Math.ceil(pool.length / 2));
    const crown = Math.ceil(upper / 2);
    const county = Math.floor((pool.length - upper) / 2);
    function division(index, level) {
      if (pool.length === 1) {
        const minimum = qualified ? 2 : 0;
        return bound(Math.round((level - 52) / 14), minimum, 3);
      }
      if (index < crown) return 3;
      if (index < upper) return 2;
      // Keep the lowest-ranked player in County for a small mixed group.
      if (index === pool.length - 1) return 0;
      return index < pool.length - county ? 1 : 0;
    }
    const count = (c) => c.players.filter((p) => p.custom).length;
    for (const [index, p] of pool.entries()) {
      const level = overall(p.ratings);
      const tier = division(index, level);
      const clubs = shuffle(
        w,
        w.clubs.filter((c) => c.tier === tier),
      );
      // Keep a goalkeeper and a complete outfield. Prefer a like-for-like
      // starter, then a reserve, avoiding the pro's own position if possible.
      const choices = [];
      for (const c of clubs) {
        const occupied = c.players.filter((x) => x.custom && x.main === p.main).length;
        const clashes = c.id === w.club && w.pro.main === p.main;
        const counts = c.players.filter((x) => x.main === p.main).length;
        for (const [i, x] of c.players.entries()) {
          if (x.custom || (x.main === 'GK' && p.main !== 'GK' && i === 10)) continue;
          if (p.main === 'GK' && x.main !== 'GK' && i < 11) continue;
          const score =
            count(c) * 10 +
            (clashes ? 7 : 0) +
            occupied * 6 +
            (x.main === p.main ? (i < 11 ? 0 : 2) : i >= 11 && x.main !== 'GK' ? 4 : 9) +
            (counts === 0 ? 2 : 0);
          choices.push({ c, i, score });
        }
      }
      // A division can now receive up to 50 signings. Its 8 clubs normally
      // have 40 keeper-compatible spots. Add reserve shirts only if all are
      // taken, keeping ten outfield players available for every team.
      if (!choices.length) {
        const c = clubs.sort((a, b) => a.players.length - b.players.length)[0];
        choices.push({ c, i: c.players.length, score: 0 });
      }
      const { c, i } = choices.sort((a, b) => a.score - b.score)[0];
      c.players[i] = {
        ...p,
        custom: true,
        originalNumber: p.num,
        num: c.players[i]?.num ?? i + 1,
        age: 19 + int(w, 6),
        potential: level + int(w, 8),
        rookie: false,
        st: blank(),
      };
    }
  }

  // A saved main position and the role selected for the next fixture are
  // different. Alternate starts use the engine's existing position multiplier.
  const position = (w) => (w.pro.subs.includes(w.role) ? w.role : w.pro.main);
  function setRole(w, role) {
    if (w.review || w.retired || !(role === w.pro.main || w.pro.subs.includes(role))) return false;
    w.role = role;
    prepareStart(w);
    return true;
  }
  function editPro(w, data) {
    if (w.retired || !validProfile(data) || !POSITIONS.includes(data.main)) return false;
    const clean = upgradeProfile(data);
    const changed = clean.main !== w.pro.main;
    // Never copy academy ratings or traits over earned development.
    for (const k of [
      'name',
      'num',
      'main',
      'subs',
      'moves',
      'style',
      'build',
      'skin',
      'hair',
      'boots',
      'gear',
      'accent',
    ])
      w.pro[k] = clean[k];
    if (changed || !clean.subs.includes(w.role)) w.role = clean.main;
    if (!w.review) prepareStart(w);
    return true;
  }

  function create(profile, club = 0, rules = CAREER_RULES, seed = Date.now(), roster = []) {
    const pro = upgradeProfile(profile);
    if (!validProfile(pro) || !Number.isInteger(club) || club < 0 || club > 7)
      throw Error('Choose a valid academy player and club.');
    pro.traits = [];
    pro.ratings = ratings(pro.main, 53);
    const w = {
      version: 1,
      seed: seed >>> 0,
      season: 1,
      pro: { ...pro, age: 18, st: blank() },
      club,
      level: 1,
      xp: 0,
      bank: 0,
      picks: 0,
      rules: { ...rules },
      history: [],
      totals: blank(),
      cash: 0,
      wage: 350,
      bonus: 100,
      trust: 64,
      fitness: 100,
      focus: 'Link up',
      difficulty: 1,
      minutes: 3,
      solo: true,
      goal: null,
      clubs: [],
      retired: false,
    };
    names.forEach((name, id) => {
      const tier = Math.floor(id / 8),
        shape = Object.keys(TACTICS)[(id * 5 + tier) % 8];
      const c = {
        id,
        tier,
        shape,
        plan: PLAN_KEYS[id % 3],
        strength: 49 + tier * 14 + (id % 8),
        players: [],
      };
      const positions = [...slots(shape), 'ST', 'CM', 'CB', 'GK'];
      positions.forEach((pos, index) => c.players.push(player(w, c, pos, index + 1)));
      w.clubs.push(c);
    });
    distribute(w, roster);
    startSeason(w);
    return w;
  }

  // Circle draw gives every club one fixture per round and opposite venues
  // in the return leg. All four leagues progress together.
  function startSeason(w) {
    w.day = 0;
    w.before = null;
    w.report = null;
    w.offers = null;
    w.review = null;
    w.records = [];
    w.winnings = 0;
    w.pro.st = blank();
    w.startTier = w.clubs[w.club].tier;
    w.clubs.forEach((c) => {
      clearTable(c);
      c.players.forEach((p) => (p.st = blank()));
    });
    const rounds = Array.from({ length: 14 }, () => []);
    for (let tier = 0; tier < 4; tier++) {
      const ids = shuffle(
        w,
        w.clubs.filter((c) => c.tier === tier).map((c) => c.id),
      );
      for (let i = 0; i < 7; i++) {
        for (let k = 0; k < 4; k++) {
          let a = ids[k],
            b = ids[7 - k];
          if ((i + k) % 2) [a, b] = [b, a];
          rounds[i].push({ a, b });
          rounds[i + 7].push({ a: b, b: a });
        }
        ids.splice(1, 0, ids.pop());
      }
    }
    w.calendar = [];
    w.cup = shuffle(
      w,
      w.clubs.map((c) => c.id),
    );
    rounds.forEach((games, i) => {
      w.calendar.push({ kind: 'League', title: 'Matchday ' + (i + 1), games });
      if (i % 3 === 1)
        w.calendar.push({
          kind: 'Cup',
          title: ['Round of 32', 'Round of 16', 'Quarterfinal', 'Semifinal', 'Final'][(i - 1) / 3],
          games: [],
        });
    });
    w.calendar.push({ kind: 'Playoff', title: 'Promotion final', games: [] });
  }
  function table(w, tier) {
    return w.clubs
      .filter((c) => c.tier === tier)
      .sort((a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.id - b.id);
  }
  function prepareDay(w) {
    const day = w.calendar[w.day];
    if (day.games.length) return;
    if (day.kind === 'Cup') {
      const pool = shuffle(w, w.cup.slice());
      for (let i = 0; i < pool.length; i += 2) day.games.push({ a: pool[i], b: pool[i + 1] });
    } else if (day.kind === 'Playoff') {
      for (let t = 0; t < 3; t++) {
        const rows = table(w, t);
        day.games.push({ a: rows[1].id, b: rows[2].id });
      }
    }
  }
  const fixture = (w, d = w.day) => w.calendar[d]?.games.find((g) => g.a === w.club || g.b === w.club);
  const rival = (w, g = fixture(w)) => (g.a === w.club ? g.b : g.a);
  const sub = (w) =>
    position(w) !== 'GK' && w.calendar[w.day]?.kind === 'League' && (w.trust < 48 || fitNow(w) < 62);
  function lineup(w, id, bench = false) {
    const c = w.clubs[id],
      home = id === w.club,
      pos = position(w);
    const shape =
      home && !slots(c.shape).includes(pos)
        ? Object.keys(TACTICS).find((x) => slots(x).includes(pos))
        : c.shape;
    const formation = slots(shape),
      idx = home ? formation.indexOf(pos) : -1;
    const remaining = formation.map((p, i) => (i === idx && !bench ? null : { position: p })).filter(Boolean);
    const nums = bestFitNumbers(remaining, c.players);
    const members = nums.map((num) => c.players.find((p) => p.num === num));
    // A strong roster signing can start at a listed secondary position
    // even if the club has a weaker specialist there. Keep one keeper.
    const reserves = c.players
      .filter((p) => p.custom && !members.includes(p))
      .sort((a, b) => overall(b.ratings) - overall(a.ratings));
    for (const backup of reserves) {
      let slot = -1,
        advantage = 0;
      remaining.forEach(({ position }, i) => {
        if (!backup.subs.includes(position)) return;
        const gain = overall(adjusted(backup, position)) - overall(adjusted(members[i], position));
        if (gain > advantage) {
          advantage = gain;
          slot = i;
        }
      });
      if (slot >= 0) members[slot] = backup;
    }
    if (home && !bench) members.splice(idx, 0, w.pro);
    // If the pro chose a teammate's number, use an unused temporary shirt.
    const squad = members.map((p) =>
      home && !bench && p !== w.pro && p.num === w.pro.num ? { ...p, num: 99 } : p,
    );
    return { members, squad, shape, plan: c.plan, idx };
  }
  function rate(s, pos, scored, against) {
    const role = positions(pos);
    const defensive = role >= 2 || pos === 'CDM';
    const outcome = scored > against ? 0.3 : scored < against ? -0.23 : 0;
    const link = Math.min(0.98, s.complete * 0.092) - Math.min(1.15, (s.passes - s.complete) * 0.14);
    const stops = (s.tackles + s.interceptions) * 0.24 + s.blocks * 0.18;
    const team =
      6.2 +
      link +
      0.8 * s.assists +
      Math.min(1.45, stops) +
      0.24 * s.saves +
      0.18 * s.goals +
      0.08 * s.dribbles -
      0.26 * s.losses -
      0.45 * s.fouls +
      outcome;
    const rating =
      6.05 +
      0.54 * (team - 6.2) +
      outcome +
      0.96 * s.goals +
      0.58 * s.assists +
      Math.min(1, stops * (defensive ? 0.88 : 0.5)) +
      Math.min(1.95, 0.37 * s.saves) +
      Math.min(0.5, s.dribbles * 0.14) +
      Math.min(0.25, s.shots * 0.05) +
      (defensive ? (against === 0 && s.mins >= 60 ? 0.56 : -0.17 * against) : 0) -
      0.12 * s.fouls;
    return { rating: round(bound(rating, 1, 10)), team: round(bound(team, 1, 10)) };
  }
  const focusList = {
    'Link up': 'Complete 3 passes or make an assist',
    Finishing: 'Score or attempt 2 shots',
    'Ball control': 'Beat a defender with a skill',
    Defending: 'Win 2 tackles, interceptions or blocks',
    Goalkeeping: 'Make a save or keep a clean sheet',
    Recovery: 'Start with 24 extra fitness instead of a focus bonus',
  };
  const fitNow = (w) => Math.min(100, w.fitness + (w.focus === 'Recovery' ? 24 : 0));
  function objective(w, s) {
    return {
      'Link up': s.complete >= 3 || s.assists > 0,
      Finishing: s.goals > 0 || s.shots >= 2,
      'Ball control': s.dribbles > 0,
      Defending: s.tackles + s.interceptions + s.blocks >= 2,
      Goalkeeping: s.saves > 0 || s.sheets > 0,
      Recovery: false,
    }[w.focus];
  }
  function add(total, s) {
    for (const k of allStats) total[k] += s[k];
  }
  function needed(w) {
    return Math.min(w.rules.maxXP, w.rules.firstXP + (w.level - 1) * w.rules.stepXP);
  }
  function earn(w, xp) {
    const old = w.level;
    w.xp += xp;
    while (w.xp >= needed(w)) {
      w.xp -= needed(w);
      w.level++;
      w.bank += w.rules.points;
      if (!(w.level % w.rules.traitEvery) && w.picks + w.pro.traits.length < Object.keys(TRAITS).length)
        w.picks++;
    }
    return w.level - old;
  }
  function spend(w, k, n = 1) {
    if (
      !RATINGS.includes(k) ||
      !Number.isInteger(n) ||
      n < 1 ||
      n > w.bank ||
      w.pro.ratings[k] + n > MAX_RATING ||
      w.retired
    )
      return false;
    w.pro.ratings[k] += n;
    w.bank -= n;
    return true;
  }
  function learn(w, k) {
    if (w.picks < 1 || !Object.hasOwn(TRAITS, k) || w.pro.traits.includes(k) || w.retired) return false;
    w.pro.traits.push(k);
    w.picks--;
    return true;
  }

  // ── Match simulation ──
  // A short stint uses the same model as a full match. Both simulation and
  // the real match feed identical stat lines into the season ledger below.
  function simulate(w, a, b, mins = 90, bench = false, plans = null) {
    const teams = [lineup(w, a, bench), lineup(w, b, bench)];
    teams.forEach((t, side) => {
      if (plans) t.plan = plans[side];
      // Match the position penalties used by assignProfiles on the pitch.
      const formation = slots(t.shape);
      t.members = t.members.map((p, i) =>
        p.main === formation[i] ? p : { ...p, ratings: adjusted(p, formation[i]) },
      );
    });
    const lines = Array.from({ length: 22 }, () => entry(mins)),
      goals = [0, 0];
    const strengths = teams.map(
      (t) => t.members.reduce((v, p) => v + overall(p.ratings) + p.traits.length * 1.8, 0) / 11,
    );
    const frac = mins / 90;
    function attempts(expected) {
      const limit = Math.exp(-expected);
      let n = 0,
        value = random(w);
      while (value > limit && n < 12) {
        n++;
        value *= random(w);
      }
      return n;
    }
    for (const side of [0, 1]) {
      const base = 11 * side,
        other = 11 - base,
        t = teams[side],
        formation = slots(t.shape);
      const attacking = t.plan === 'attacking' ? 0.16 : t.plan === 'defending' ? -0.12 : 0;
      const home = fixture(w)?.a === [a, b][side] || (![a, b].includes(w.club) && !side);
      const edge = bound((strengths[side] - strengths[1 - side]) / 38, -0.85, 0.85);
      const expected = 1.3 * Math.exp(edge + attacking + (home ? 0.1 : -0.06)) * frac;
      const weighted = (key, weights, exclude = -1) => {
        const values = t.members.map((p, i) =>
          i === exclude ? 0 : weights[positions(formation[i])] * (p.ratings[key] + 12),
        );
        let r = random(w) * values.reduce((x, y) => x + y, 0);
        return values.findIndex((v) => (r -= v) < 0);
      };
      for (let i = 0; i < 11; i++) {
        const p = t.members[i],
          s = lines[base + i],
          role = positions(formation[i]);
        s.passes = attempts([4, 8, 6, 3][role] * frac);
        for (let n = 0; n < s.passes; n++)
          if (random(w) < bound(0.57 + p.ratings.passAccuracy * 0.0025 + edge * 0.06, 0.4, 0.98))
            s.complete++;
        const defense = [0.28, 0.8, 1.3, 0.04][role] * frac * (0.45 + p.ratings.defense / 140);
        s.tackles = attempts(defense);
        s.interceptions = attempts(defense * 0.74);
        s.blocks = attempts(defense * 0.34);
        s.fouls = attempts(defense * 0.14);
        s.dribbles = attempts([0.9, 0.6, 0.1, 0][role] * frac);
        s.losses = attempts([1, 0.75, 0.45, 0.04][role] * frac);
      }
      goals[side] = attempts(expected);
      const stopped = attempts(2.6 * frac + expected * 0.44);
      lines[other + 10].saves = stopped;
      const shots = goals[side] + stopped + attempts(expected * 2);
      for (let n = 0; n < shots; n++) {
        const i = weighted('strength', [6, 2, 0.55, 0]);
        const s = lines[base + i];
        s.shots++;
        if (n >= goals[side]) continue;
        s.goals++;
        if (random(w) < 0.77) {
          const j = weighted('passing', [3, 5, 1, 0.08], i),
            pass = lines[base + j];
          pass.assists++;
          pass.passes++;
          pass.complete++;
        }
      }
    }
    return { goals, lines, pens: null };
  }
  // Prepare once so leaving the match cannot reroll the hour before a sub.
  function prepareStart(w) {
    // A local draw stream keeps toggling Recovery from rerolling a score.
    const pre = { ...w, seed: (w.seed ^ Math.imul(w.day + 1, 0x9e3779b1)) >>> 0 };
    w.before = sub(w) ? simulate(pre, w.club, rival(w), 60, true) : null;
  }
  function settle(w, g, kind, played) {
    const own = g.a === w.club || g.b === w.club,
      ids = own ? [w.club, rival(w, g)] : [g.a, g.b];
    const before = own ? w.before : null;
    const res = played || simulate(w, ...ids, before ? 30 : 90);
    const goals = res.goals.slice();
    let pens = res.pens;
    if (before && !played) goals.forEach((_, i) => (goals[i] += before.goals[i]));
    if (kind !== 'League' && goals[0] === goals[1] && !pens) {
      // Simulate both 15-minute periods as a single extra stint. Shootout
      // kicks decide only the winner and never count for the Golden Boot.
      const extra = simulate(w, ...ids, 30);
      for (const side of [0, 1]) goals[side] += extra.goals[side];
      res.lines.forEach((s, i) => {
        add(s, extra.lines[i]);
        s.apps = 1;
      });
      if (goals[0] === goals[1]) {
        pens = [0, 0];
        const teams = ids.map((id) => lineup(w, id).members);
        const kicks = TUNE.rules.shootoutKicks;
        for (let n = 0; n < kicks || pens[0] === pens[1]; n++) {
          for (const side of [0, 1]) {
            const shot = teams[side][n % 10].ratings,
              keeper = teams[1 - side][10].ratings;
            if (random(w) < bound(0.73 + (shot.tec + shot.strength - 2 * keeper.keeping) / 620, 0.45, 0.93))
              pens[side]++;
          }
          if (Math.abs(pens[0] - pens[1]) > Math.max(0, kicks - n - 1)) break;
        }
      }
    }
    const scores = pens || goals;
    g.winner = scores[0] === scores[1] ? null : ids[Number(scores[1] > scores[0])];
    const reverse = ids[0] !== g.a;
    g.goals = reverse ? goals.slice().reverse() : goals;
    g.pens = reverse && pens ? pens.slice().reverse() : pens;
    const sheet = [];
    let personal;
    for (const side of [0, 1]) {
      const id = ids[side],
        c = w.clubs[id],
        against = goals[1 - side],
        scored = goals[side];
      if (kind === 'League') {
        c.gf += scored;
        c.ga += against;
        if (scored > against) {
          c.wins++;
          c.points += 3;
        } else if (scored < against) c.losses++;
        else {
          c.draws++;
          c.points++;
        }
      }
      const t = lineup(w, id),
        players = new Map();
      function merge(team, lines) {
        team.members.forEach((p, i) => {
          const s = lines[side * 11 + i],
            prior = players.get(p);
          if (prior) {
            add(prior, s);
            prior.apps = 1;
          } else players.set(p, { ...s });
        });
      }
      if (before) merge(lineup(w, id, true), before.lines);
      merge(t, res.lines);
      for (const [p, s] of players) {
        s.sheets = Number(against === 0 && s.mins >= 60);
        const slot = t.members.indexOf(p);
        const pos = slot < 0 ? p.main : slots(t.shape)[slot];
        Object.assign(s, rate(s, pos, scored, against));
        add(p.st, s);
        if (own) sheet.push({ name: p.name, position: pos, side, pro: p === w.pro, s });
        if (p === w.pro) personal = s;
      }
    }
    if (own) report(w, personal, goals, pens, sheet, !!played, g, played?.simEnd);
  }
  function report(w, s, goals, pens, sheet, played, g, simEnd) {
    const day = w.calendar[w.day],
      hit = objective(w, s),
      win = g.winner === w.club;
    const rewards = {
      Appearance: s.mins >= 60 ? 38 : 24,
      Performance: Math.max(0, Math.round((s.rating - 5) * 17)),
      Teamwork: Math.max(0, Math.round((s.team - 5) * 10)),
      Result: win ? 18 : g.winner == null ? 8 : 0,
      Focus: hit ? 25 : 0,
    };
    // A partial appearance blends the normal and simulated XP rates.
    const xpRate = simEnd ? 0.65 + 0.35 * simEnd.fraction : played ? 1 : 0.65;
    for (const k in rewards) rewards[k] = Math.round(rewards[k] * xpRate);
    const xp = Object.values(rewards).reduce((a, b) => a + b, 0),
      old = w.trust,
      oldPicks = w.picks;
    const levels = earn(w, xp);
    const pay = w.wage + (s.rating >= 7 ? w.bonus : 0);
    w.cash += pay;
    w.winnings += pay;
    w.trust = bound(
      old + Math.round((s.rating - 6.6) * 3 + (s.team - 6.4) * 2 + (hit ? 3 : 0) + (s.mins < 60 ? 4 : 0)),
      0,
      100,
    );
    w.fitness = bound(
      fitNow(w) +
        17 -
        Math.round(
          ((((position(w) === 'GK' ? 17 : 31) * s.mins) / 90) * 90) / (44 + w.pro.ratings.stamina * 0.75),
        ),
      25,
      100,
    );
    const item = {
      opp: rival(w, g),
      home: g.a === w.club,
      tag: day.kind + ' · ' + day.title,
      goals,
      pens,
      s,
      xp,
      played,
      role: position(w),
      simulatedFrom: simEnd?.at ?? null,
      xpRate: Math.round(xpRate * 100),
      win,
    };
    w.records.push(item);
    add(w.totals, s);
    w.report = {
      ...item,
      sheet,
      focus: w.focus,
      hit,
      pay,
      trust: w.trust - old,
      levels,
      picks: w.picks - oldPicks,
      rewards,
    };
  }
  // Every call commits exactly one personal result, then plays through cup
  // byes and neutral fixtures until the next match or the transfer window.
  function advance(w, played = null) {
    if (w.review || w.retired || !fixture(w)) return false;
    do {
      prepareDay(w);
      const day = w.calendar[w.day];
      for (const g of day.games) settle(w, g, day.kind, g.a === w.club || g.b === w.club ? played : null);
      if (day.kind === 'Cup') w.cup = day.games.map((g) => g.winner);
      w.day++;
      w.before = null;
      played = null;
      if (w.day === w.calendar.length) {
        review(w);
        return true;
      }
      prepareDay(w);
    } while (!fixture(w));
    prepareStart(w);
    return true;
  }
  // ── Agent and transfer window ──
  function target(w) {
    const s = w.pro.st,
      role = w.pro.main === 'CDM' ? 2 : positions(w.pro.main);
    const [text, value, goal] = [
      ['Goals + assists', s.goals + s.assists, 7],
      ['Completions + 6 per assist', s.complete + 6 * s.assists, 58],
      ['Stops + 2 per clean sheet', s.tackles + s.interceptions + s.blocks + 2 * s.sheets, 25],
      ['Saves + 3 per clean sheet', s.saves + 3 * s.sheets, 32],
    ][role];
    const form = mean(s),
      team = mean(s, 'team');
    const score = bound(
      Math.round(
        29 * bound((form - 5.4) / 2, 0, 1) +
          24 * bound((team - 5.5) / 2, 0, 1) +
          27 * Math.min(1, value / goal) +
          0.15 * w.trust +
          5 * Math.min(1, s.mins / 1000),
      ),
      0,
      100,
    );
    return { text, value, goal, score, form, team };
  }
  function leaders(w, tier = null) {
    const group = [];
    for (const c of w.clubs) {
      if (tier !== null && c.tier !== tier) continue;
      for (const p of c.id === w.club ? [w.pro, ...c.players] : c.players)
        if (p.st.apps) group.push({ p, id: c.id });
    }
    return group.sort(
      (a, b) => b.p.st.goals - a.p.st.goals || b.p.st.assists - a.p.st.assists || mean(b.p.st) - mean(a.p.st),
    );
  }
  function review(w) {
    const next = w.clubs.map((c) => c.tier),
      t = w.startTier,
      rank = table(w, t).findIndex((c) => c.id === w.club) + 1;
    for (let i = 0; i < 4; i++) {
      const rows = table(w, i);
      if (i < 3) {
        next[rows[0].id]++;
        next[w.calendar.at(-1).games[i].winner]++;
      }
      if (i > 0) for (const c of rows.slice(6)) next[c.id]--;
    }
    const awards = [],
      board = leaders(w, t),
      boot = board[0].p;
    if (rank === 1) awards.push(leagues[t] + ' champions');
    if (w.cup[0] === w.club) awards.push('Union Cup');
    if (next[w.club] > t) awards.push('Promotion');
    if (boot === w.pro) awards.push('Golden boot');
    if (board.filter((x) => x.p.st.apps >= 10).sort((a, b) => mean(b.p.st) - mean(a.p.st))[0]?.p === w.pro)
      awards.push('Player of the season');
    const evaluation = target(w),
      score = evaluation.score;
    const season = {
      season: w.season,
      club: w.club,
      tier: t,
      rank,
      awards,
      score,
      earnings: w.winnings,
      st: { ...w.pro.st },
      cup: w.cup[0],
      boot: boot.name,
    };
    w.history.push(season);
    w.review = { ...season, next };
    w.offers = [];
    function offer(id, type) {
      if (w.offers.some((o) => o.id === id)) return;
      // A thin depth chart gives the agent leverage. Strong clubs can
      // afford a little more. All fees use the division after promotion.
      const c = w.clubs[id],
        ability = overall(w.pro.ratings);
      const competition = c.players.filter((p) => p.main === w.pro.main).map((p) => overall(p.ratings));
      const fit = competition.length ? bound(ability - Math.max(...competition), -15, 15) : 15;
      const budget = 1 + (c.strength - 52 - c.tier * 14) * 0.018 + fit * 0.009;
      const wage =
        Math.round(([320, 940, 3200, 12300][next[id]] * budget * (0.6 + score / 100 + ability / 260)) / 10) *
        10;
      w.offers.push({ id, type, wage, bonus: Math.round((wage * 0.28) / 10) * 10 });
    }
    // A fallback contract always exists, including after relegation.
    if (score >= 38) offer(w.club, 'Renewal');
    const bids = (tier) =>
      shuffle(
        w,
        w.clubs.filter((c) => next[c.id] === tier && c.id !== w.club).map((c) => c.id),
      );
    const eligible = t + (score >= 68 ? 1 : score >= 38 ? 0 : -1);
    if (w.goal != null && next[w.goal] <= Math.max(0, eligible) && score >= 38) offer(w.goal, 'Target club');
    if (score >= 68 && t < 3) offer(bids(t + 1)[0], 'Step up');
    for (const id of bids(Math.max(0, Math.min(t, eligible))).slice(0, 2)) offer(id, 'Transfer');
    if (t > 0) offer(bids(t - 1)[0], 'First team');
    if (w.pro.age >= 38) {
      w.retired = true;
      w.offers = [];
    }
  }
  function terms(o, incentive = false) {
    return incentive
      ? { wage: Math.round(o.wage * 0.8), bonus: o.bonus + Math.round(o.wage * 0.4) }
      : { wage: o.wage, bonus: o.bonus };
  }
  function sign(w, index, incentive = false) {
    if (!w.review || w.retired || !Number.isInteger(index) || !w.offers[index]) return false;
    const offer = w.offers[index];
    w.news = [];
    for (const c of w.clubs) {
      c.tier = w.review.next[c.id];
      c.strength = Math.round(c.strength * 0.5 + (52 + c.tier * 14) * 0.5);
      const oldest = c.players
        .slice()
        .sort((a, b) => b.age - a.age)
        .slice(0, 2);
      for (const [i, p] of c.players.entries()) {
        if (oldest.includes(p) || p.age >= 35) {
          c.players[i] = player(w, c, p.main, p.num, true);
          continue;
        }
        p.age++;
        p.rookie = false;
        const growth = p.age > 30 ? -2 : overall(p.ratings) < p.potential && p.age <= 27 ? 2 : 0;
        for (const k of RATINGS)
          p.ratings[k] = bound(p.ratings[k] + growth + int(w, 3) - 1, MIN_RATING, MAX_RATING);
      }
    }
    // Summer trading pairs equal positions, preserving club depth and shirts.
    const ids = shuffle(
      w,
      w.clubs.map((c) => c.id),
    );
    for (let i = 0; i < ids.length; i += 2) {
      const [a, b] = [w.clubs[ids[i]], w.clubs[ids[i + 1]]],
        p = pick(
          w,
          a.players.filter((x) => !x.rookie),
        );
      const q = b.players.find((x) => !x.rookie && x.main === p?.main);
      if (!p || !q) continue;
      a.players[a.players.indexOf(p)] = q;
      b.players[b.players.indexOf(q)] = p;
      [p.num, q.num] = [q.num, p.num];
      w.news.push({ a: a.id, b: b.id, from: p.name, to: q.name });
    }
    Object.assign(w, terms(offer, incentive));
    w.trust = w.club === offer.id ? bound(w.trust, 55, 90) : 62;
    w.club = offer.id;
    w.goal = null;
    w.season++;
    w.pro.age++;
    w.fitness = 100;
    startSeason(w);
    return true;
  }
  // Validate a complete save before replacing any slot. Imported names are
  // text only, profiles are rebuilt through the game's own whitelist.
  function load(text) {
    const w = JSON.parse(text);
    const check = (v) => {
      if (!v) throw Error('This is not a valid Strikeflow career backup.');
    };
    const num = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    const id = (v) => num(v, 0, 31);
    const pair = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => num(n, 0, 10000));
    const label = (v) => typeof v === 'string' && v.length <= 100;
    const stats = (s) => check(s && allStats.every((k) => Number.isFinite(s[k]) && s[k] >= 0 && s[k] < 1e8));
    const profile = (p) => {
      const clean = upgradeProfile(p);
      check(validProfile(clean) && num(p.age, 16, 39));
      stats(p.st);
      Object.assign(p, clean);
    };
    check(
      w.version === 1 && id(w.club) && w.clubs.length === 32 && num(w.day, 0, 20) && w.calendar.length === 20,
    );
    check(
      num(w.rules.points, 1, 100) &&
        num(w.rules.traitEvery, 1, 20) &&
        num(w.rules.firstXP, 1, 1e6) &&
        num(w.rules.stepXP, 0, 1e6) &&
        num(w.rules.maxXP, 1, 1e6) &&
        num(w.xp, 0, 1e6) &&
        num(w.level, 1, 1e6),
    );
    check(
      num(w.season, 1, 21) &&
        num(w.difficulty, 0, LEVELS.length - 1) &&
        DURATIONS.includes(w.minutes) &&
        Object.hasOwn(focusList, w.focus),
    );
    check(
      [w.trust, w.fitness].every((n) => num(n, 0, 100)) &&
        [w.wage, w.bonus, w.cash, w.winnings, w.bank, w.picks].every((n) => num(n, 0, 1e9)),
    );
    check(num(w.seed, 0, 4294967295) && typeof w.solo === 'boolean' && typeof w.retired === 'boolean');
    check(w.goal == null || id(w.goal));
    profile(w.pro);
    if (w.role !== undefined) check(w.role === w.pro.main || w.pro.subs.includes(w.role));
    stats(w.totals);
    w.clubs.forEach((c, i) => {
      check(num(c.strength, 1, 200) && c.players.every((p) => Number.isFinite(p.potential)));
      check(
        c.id === i &&
          Object.hasOwn(TACTICS, c.shape) &&
          PLAN_KEYS.includes(c.plan) &&
          num(c.players.length, 15, 17) &&
          new Set(c.players.map((p) => p.num)).size === c.players.length,
      );
      check(c.players.every((p) => num(p.num, 1, c.players.length)));
      c.players.forEach(profile);
      for (const p of c.players) if (p.custom) check(p.custom === true && num(p.originalNumber, 1, 99));
      check([c.wins, c.draws, c.losses, c.gf, c.ga, c.points].every((n) => num(n, 0, 1e6)));
    });
    leagues.forEach((_, i) => check(table(w, i).length === 8));
    check(w.startTier === w.clubs[w.club].tier && w.cup.every(id) && new Set(w.cup).size === w.cup.length);
    const cupDays = [2, 6, 10, 14, 18];
    check(w.cup.length === 32 / 2 ** cupDays.filter((d) => d < w.day).length);
    w.calendar.forEach((day, i) => {
      const cup = cupDays.indexOf(i);
      const kind = i === 19 ? 'Playoff' : cup >= 0 ? 'Cup' : 'League';
      check(day.kind === kind && label(day.title) && Array.isArray(day.games));
      check(
        day.games.length === (kind === 'League' ? 16 : i > w.day ? 0 : kind === 'Cup' ? 16 / 2 ** cup : 3),
      );
      const used = new Set();
      day.games.forEach((g) => {
        check(id(g.a) && id(g.b) && g.a !== g.b && !used.has(g.a) && !used.has(g.b));
        used.add(g.a);
        used.add(g.b);
        if (i < w.day)
          check(
            pair(g.goals) &&
              (!g.pens || pair(g.pens)) &&
              ([g.a, g.b].includes(g.winner) || (kind === 'League' && g.winner === null)),
          );
      });
    });
    check(w.day === 20 ? !!w.review : !!fixture(w) && !w.review && !w.retired);
    if (w.review) {
      const r = w.review;
      check(
        num(r.score, 0, 100) &&
          num(r.rank, 1, 8) &&
          r.tier === w.startTier &&
          Array.isArray(r.awards) &&
          id(r.cup),
      );
      check(
        r.next.length === 32 &&
          leagues.every((_, t) => r.next.filter((n) => n === t).length === 8) &&
          (w.retired || w.offers.length) &&
          w.offers.every((o) => id(o.id) && num(o.wage, 1, 1e6) && num(o.bonus, 0, 1e6)),
      );
    }
    if (!w.review) check(!!w.before === sub(w));
    if (w.before) {
      check(w.before.lines.length === 22 && pair(w.before.goals));
      w.before.lines.forEach(stats);
    }
    for (const r of [...w.records, w.report].filter(Boolean)) {
      if (r.simulatedFrom != null) check(num(r.simulatedFrom, 0, 120) && num(r.xpRate, 65, 100));
      if (r.role != null) check(POSITIONS.includes(r.role));
    }
    w.records.forEach((r) => {
      stats(r.s);
      check(id(r.opp) && pair(r.goals));
    });
    w.history.forEach((r) => {
      stats(r.st);
      check(id(r.club) && Array.isArray(r.awards));
    });
    if (w.news) w.news.forEach((n) => check(id(n.a) && id(n.b) && label(n.from) && label(n.to)));
    if (w.report) {
      const r = w.report;
      stats(r.s);
      check(id(r.opp) && pair(r.goals) && (!r.pens || pair(r.pens)) && r.rewards);
      check(num(r.levels, 0, 1e6) && num(r.picks, 0, 1e6) && num(r.trust, -100, 100) && num(r.pay, 0, 1e6));
      r.sheet.forEach((x) => stats(x.s));
    }
    return w;
  }
  // Convert a running clock into football minutes. The bench has already
  // played an hour when the pro comes on, and each ET period lasts 15.
  function minute(g) {
    if (g.pens) return 120;
    if (g.phase === 'regular') return bound(90 - (90 * g.clock) / g.duration, 0, 90);
    const start = g.phase === 'et1' ? 90 : 105;
    return start + 15 * bound(1 - (g.clock * TUNE.rules.extraTimeDivisor) / g.duration, 0, 1);
  }
  // Continue the same match. A shot already on its way or a penalty just
  // awarded gets to resolve before the fast statistical simulation starts.
  function simulateEnd(g, w = null) {
    if (!g || g.practice || g.multiplayer || g.done || g.simEnd || !!w !== !!g.careerCodes) return false;
    const at = minute(g);
    const state = w || { seed: Date.now() >>> 0 };
    const hadShot = g.shot;
    if (!g.wait && !g.pens) {
      if (g.restart?.kind === 'penalty') g.restartPlay();
      if (g.setPiece?.kind === 'penalty') g.autoPiece(g.setPiece);
      for (
        let n = 0;
        n < 450 &&
        !g.done &&
        !g.pens &&
        (g.penaltyFlight || (hadShot?.kind === 'shot' && g.shot === hadShot));
        n++
      )
        g.tick(0.01);
    }
    // A live shootout may already have completed a kick or even clinched.
    if (g.penaltyFlight) for (let i = 0; i < 300 && g.penaltyFlight; i++) g.penaltyStep(0.01);
    const teams = [0, 1].map((side) => [...g.field[side], g.keep[side]].filter(Boolean));
    const chance = (side, shooter) => {
      const shot = shooter?.profile?.ratings || shooter?.ratings || buildRatings();
      const keeper = g.keep[1 - side]?.profile?.ratings || g.keep[1 - side]?.ratings || buildRatings();
      return bound(0.73 + (shot.tec + shot.strength - 2 * keeper.keeping) / 620, 0.45, 0.93);
    };
    function remainder(minutes) {
      if (minutes <= 0) return;
      if (w) {
        const tail = simulate(w, w.club, rival(w), minutes, false, g.plans);
        for (const side of [0, 1]) g.score[side] += tail.goals[side];
        g.lines.forEach((s, i) => {
          // The existing line already represents the complete appearance.
          const mins = s.mins;
          add(s, tail.lines[i]);
          s.apps = 1;
          s.mins = mins;
        });
      } else {
        // Exhibition games can have fewer than eleven players per side.
        const strength = teams.map(
          (team) =>
            team.reduce((sum, p) => sum + overall(p.profile?.ratings || p.ratings || buildRatings()), 0) /
            team.length,
        );
        for (const side of [0, 1]) {
          const pace = g.size === 11 ? 1.4 : g.size === 5 ? 2 : 3;
          const edge = bound((strength[side] - strength[1 - side]) / 45, -0.9, 0.9);
          const expected = (pace * Math.exp(edge) * minutes) / 90;
          let roll = random(state);
          for (let i = 0; i < 16 && roll > Math.exp(-expected); i++) {
            g.score[side]++;
            roll *= random(state);
          }
        }
      }
    }
    if (!g.done && !g.pens) {
      if (g.phase === 'regular') remainder(90 - minute(g));
      else remainder(120 - minute(g));
      if (!g.league) {
        if (g.phase === 'regular' && g.score[0] === g.score[1]) {
          remainder(30);
          g.phase = 'et2';
        } else if (g.phase === 'et1') g.phase = 'et2';
        if (g.score[0] === g.score[1]) {
          g.phase = 'shootout';
          g.pens = {
            goals: [0, 0],
            taken: [0, 0],
            used: [0, 0],
            last: [-1, -1],
            team: 0,
            result: '',
            delay: 0,
          };
        }
      }
    }
    if (g.pens && !g.done) {
      const ps = g.pens;
      let side = ps.result ? 1 - ps.team : ps.team;
      while (!g.clinched()) {
        const players = g.field[side];
        if (ps.used[side] === (1 << players.length) - 1) ps.used[side] = 0;
        const taker =
          g.setPiece?.team === side
            ? g.setPiece.taker
            : players.find((p) => !(ps.used[side] & (1 << p.slot)));
        g.setPiece = null;
        ps.team = side;
        ps.used[side] |= 1 << taker.slot;
        ps.last[side] = taker.slot;
        ps.taken[side]++;
        if (random(state) < chance(side, taker)) ps.goals[side]++;
        side = 1 - side;
      }
      ps.result = '';
      ps.delay = 0;
    }
    g.clock = 0;
    g.setPiece = g.restart = g.penaltyFlight = null;
    if (!g.done) g.finishMatch();
    if (g.league && g.score[0] === g.score[1]) g.winner = null;
    g.simEnd = {
      at: Math.round(at),
      fraction: bound(
        (at - (w?.before ? 60 : 0)) / ((g.phase === 'regular' ? 90 : 120) - (w?.before ? 60 : 0)),
        0,
        1,
      ),
    };
    return true;
  }

  return {
    simulateEnd,
    minute,
    position,
    setRole,
    editPro,
    create,
    load,
    advance,
    sign,
    terms,
    earn,
    needed,
    spend,
    learn,
    rate,
    entry,
    grade,
    mean,
    accuracy,
    focusList,
    fitNow,
    names,
    codes,
    leagues,
    target,
    lineup,
    leaders,
    table,
    fixture,
    rival,
    sub,
    prepareStart,
  };
})();

// ── Bridge to live 11v11 ──
// Keep the human on blue for the engine's camera and input. Venue and the
// home-first score are converted once in settle(). No changes to network state.
class CareerMatch extends Match {
  constructor(w, input, view, sfx) {
    const opp = Career.rival(w),
      blue = Career.lineup(w, w.club),
      red = Career.lineup(w, opp);
    super(
      false,
      input,
      view,
      sfx,
      11,
      w.difficulty,
      'free',
      blue.squad,
      blue.shape,
      null,
      w.minutes,
      blue.plan,
      red,
    );
    this.careerCodes = [Career.codes[w.club], Career.codes[opp]];
    this.league = w.calendar[w.day].kind === 'League';
    this.hero = this.me = this.players[blue.idx];
    this.playerLock = this.careerLock = w.solo;
    this.manualKeeper = !w.solo || this.hero.keeper;
    this.lines = Array.from({ length: 22 }, () => Career.entry(w.before ? 30 : 90));
    this.hero.energy = Career.fitNow(w) / 100;
    if (w.before) {
      this.score = w.before.goals.slice();
      this.clock = this.duration / 3;
      this.notice('Substitution  ·  60 min', LIME, 2);
    }
  }
  changeTo(p) {
    if (!this.careerLock || p === this.hero) super.changeTo(p);
  }
  press(k, ...args) {
    if (this.careerLock && ['lock', 'swap', 'keeper'].includes(k)) return;
    super.press(k, ...args);
  }
  canChooseTaker() {
    return !this.careerLock && super.canChooseTaker();
  }
  aiTakes() {
    return this.careerLock && this.setPiece?.team === 0 && this.setPiece.taker !== this.hero;
  }
  preparePiece(r) {
    super.preparePiece(r);
    if (this.aiTakes()) this.setPiece.auto = TUNE.restarts.aiTime;
  }
  pieceStep(dt) {
    if (!this.aiTakes()) return super.pieceStep(dt);
    const a = this.setPiece;
    if (a.kind === 'penalty') this.guardPenalty(a, dt);
    if ((a.time -= dt) <= 1e-8 || (a.auto -= dt) <= 1e-8) this.autoPiece(a);
  }
  endPeriod() {
    if (!this.league) return super.endPeriod();
    this.finishMatch();
    if (this.score[0] === this.score[1]) this.winner = null;
  }
  careerEvent(kind, p, victim) {
    if (this.pens || !p) return;
    this.lines[p.id][kind]++;
    if (victim) {
      this.lines[victim.id].losses++;
      this.assist = null;
    }
    if (kind === 'blocks' || kind === 'saves') this.assist = null;
  }
  launch(p, spec) {
    // A headed finish still completes the cross, without taking possession.
    const delivery = spec.header && this.shot?.kind === 'pass' ? this.shot : null;
    super.launch(p, spec);
    if (delivery && delivery.player !== p && this.shot?.player === p) {
      if (delivery.team === p.team) {
        this.careerEvent('complete', delivery.player);
        this.assist = { from: delivery.player, to: p, time: this.time };
      } else this.careerEvent('interceptions', p, delivery.player);
    }
    if (this.shot?.player !== p) return;
    if (spec.pass) this.careerEvent('passes', p);
    else if (this.shot.kind === 'shot' && !p.keeper) this.careerEvent('shots', p);
  }
  take(p) {
    const f = this.shot;
    super.take(p);
    if (this.owner !== p || this.pens) return;
    if (f?.kind === 'pass' && f.player !== p) {
      if (f.team === p.team) {
        this.careerEvent('complete', f.player);
        this.assist = { from: f.player, to: p, time: this.time };
      } else this.careerEvent('interceptions', p, f.player);
    } else if (f?.kind === 'shot' && p.keeper && f.team !== p.team) this.careerEvent('saves', p);
    if (this.assist?.to !== p) this.assist = null;
  }
  goal(team) {
    const p = this.last;
    if (p?.team === team && !this.pens) {
      this.careerEvent('goals', p);
      const s = this.lines[p.id];
      s.shots = Math.max(s.goals, s.shots);
      if (this.assist?.to === p && this.time - this.assist.time < 12)
        this.careerEvent('assists', this.assist.from);
    }
    this.assist = null;
    super.goal(team);
  }
  award(...args) {
    this.assist = null;
    return super.award(...args);
  }
  trips(p, ...args) {
    const foul = super.trips(p, ...args);
    if (foul) this.careerEvent('fouls', p);
    return foul;
  }
  liveGrade() {
    const s = this.lines[this.hero.id];
    return Career.rate({ ...s, mins: 0 }, this.hero.position, ...this.score);
  }
  result() {
    const extra = this.phase !== 'regular' ? 30 : 0;
    return {
      simEnd: this.simEnd,
      goals: this.score.slice(),
      pens: this.pens?.goals.slice() || null,
      lines: this.lines.map((s) => ({ ...s, mins: s.mins + extra })),
    };
  }
}
