# Strikeflow v44 tuning guide

[Game and controls](README.md) · [Hosting](README-Hosting.md) · [Edit settings](dist/tuning.js)

Jump height, headers and traps are in [Aerial play](#aerial-play). The free kick, ball-out and overtime clocks are in [Restarts and penalties](#restarts-and-penalties). You can play immediately by opening **Play-Strikeflow.html**. For a change to one player, use **My players**. For a change that applies to every match, use **dist/tuning.js**.

## My Career

`CAREER_TOP_TWO_MIN_OVR` in **dist/tuning.js** sets the minimum overall that guarantees a new roster signing starts in the Championship or Crown League. The default of `86` includes 86 and above. Changing this affects new careers only.

Look for `CAREER_RULES` at the bottom of **dist/tuning.js**. Each new save copies its settings, so editing these defaults leaves older careers alone.

| Key | Default | What it controls |
| --- | ---: | --- |
| points | 10 | Attribute points for each level, from 1 to 100 |
| traitEvery | 2 | Unlock one pick on multiples of this level interval, from 1 to 20 |
| firstXP | 170 | XP needed for the first level up, positive integer |
| stepXP | 12 | Added to the threshold after each level, nonnegative integer |
| maxXP | 420 | Upper limit for one level's threshold, positive integer |

Players can change the first two when creating a pro. The other three control leveling speed. See the [career manual](README-Career.md) for contract weights and the location of the simulation code.

## Player categories and Adaptability

**My players → Traits → Positioning & runs → Adaptability** gives a single player full ratings in any role. Remove it to restore the normal deductions. The `fit` function in **dist/stats.js** applies the exemption before stat scaling. The global settings `SECONDARY_FIT` and `OTHER_FIT` still govern players without the trait.

Use `PLAYER_CATEGORIES` in **dist/scouting.js** to change the display order in the editor and the viewer together. Keep each rating and trait key in exactly one category. Leave the `RATINGS` array in its original order because the preset values use those indices. After a change, rebuild and run `node tests/run.cjs` to check category coverage and lineup calculations.

## Make your first change

1. Extract the ZIP. Open the folder containing **build.py** in VS Code. Keep the ZIP as your backup.
2. Open **dist/tuning.js**. Press **Ctrl+F** and search for `over100Percent` under `ratings`. Change the number from `55` to `60` and save. Leave the key, colon and trailing comma intact.
3. In **Terminal → New Terminal**, run the following in PowerShell.

```powershell
python .\build.py
Start-Process .\Play-Strikeflow.html
```

At `60`, every ten points above 100 now have the effect of six ordinary points. The supplied setting of `55` gives 5.5 ordinary points. You can check the percentage in **My players**.

After the first build, run `python .\build.py` and refresh the tab after each change. You can also double-click **dist/index.html** and reload it to try edits immediately. Rebuild before sharing the standalone game. On macOS or Linux run `python3 build.py`. The build replaces the generated HTML, so always edit the source.

**Restore defaults** by copying just **dist/tuning.js** from a fresh extraction of this v44 ZIP and rebuilding. Keep a copy of your tuned file outside **dist**. The Controls screen resets input preferences only. The build leaves roster JSON and browser saves alone. Before moving to a new path or browser, use **My players → Export** in the original game and import the backup in the new one.

**Online play** uses the host simulation. Give both players the same rebuilt HTML, refresh both copies and start a fresh room. Rosters travel through the room. Tuning files and control preferences do not. Use v44 on both computers so taker choices and used slots stay in sync. For example, keep the largest possible manual lead within 32 m per axis for online play.

## Rating scaling above 100

Edit `TUNE.ratings.over100Percent` in **dist/tuning.js**. Use a plain percentage such as `40`. A value of `0.40` would mean just 0.4%. Position adjustments apply first. This changes gameplay without changing saved ratings or overall scores.

| Setting | Effect of one point over 100 | Extra ordinary points at a rating of 150 |
| ---: | --- | ---: |
| 0 | No further gain | 0 |
| 20 | One fifth of a point | 10 |
| 40 | Two fifths of a point, the original curve | 20 |
| 60 | Three fifths of a point | 30 |
| 100 | One full point | 50 |

At the supplied `55`, a Speed rating of 100, 150 or 200 multiplies off-ball pace by 1.20, 1.31 or 1.42. At `60`, the same players get 1.20, 1.32 or 1.44. Values above 100 give larger gains. Placement caps at full correction to prevent reversed aim drift at very high Finesse. Spin can keep increasing.

This setting applies to the shared `rank` formula in **dist/stats.js**. Specialized calculations such as pass precision, CPU challenge decisions, foul risk and gold timing keep their own formulas. Scores of 100 and lower are unchanged.

**Ball carrier** currently uses the same `0.25` sprint drain as everyone else in possession. To give this trait an advantage, lower `stamina.marathonDrain` below `stamina.ballDrain`. For example, `0.20` costs 20% less energy than `0.25`.

## Quick settings

These names appear above the large `TUNE` block. If you previously edited **stats.js** or **match.js**, copy your preferred values here. Copying old source files over this version would mix two layouts.

| Search for | Shipped value | Purpose |
| --- | ---: | --- |
| `SHOT_SPEED_MULTIPLIER` | 1.10 | General shot speed before the gold bonus. Set to 1.21 for 10% more than the shipped speed. |
| `SHOT_WINDOW_BONUS_MS` | 40 | Extra milliseconds at the end of green. Moving that edge also moves the center of gold. |
| `PERFECT_SHOT_WINDOW_MS` | 60 | Gold width at 50 TEC. Zero turns gold off. |
| `PERFECT_SHOT_BONUS_PERCENT` | 15 | Gold time acceleration in percent. Zero disables the gold bonus and marker. |
| `PERFECT_SHOT_TEC_MS_PER_50` | 20 | Additional gold width for each 50 TEC above 50. Zero gives a fixed width. |
| `AI_SHOT_RANGE` | 30 | Open-shot search radius in metres for team play at 50 Strength and Balanced. |
| `AI_DUEL_SHOT_RANGE` | 15 | Open-shot search radius for the smaller 1v1 goal. |
| `BASE_RUN` / `BASE_SPRINT` | 4.92 / 7.94 | Baseline human running and sprinting pace in metres per second. |
| `TRACK_KEEPERS` | false | Set to `true` to allow assisted passing to keepers and targeting them with Switch in 11v11. Manual keeper control is independent. |
| `CARRY_RATIO` | 0.95 | Fraction of pace retained when carrying at equal speed ratings. |
| `SECONDARY_FIT` / `OTHER_FIT` | 0.97 / 0.90 | Fraction of each stat kept in a secondary or unrelated role. Main roles keep 100%. Adaptability keeps 100% in every role. |
| `BALL` | 0.131 | Ball radius in metres. This affects collisions and ground height. |
| `AIR_PASS` | 0.3 | Seconds to hold Pass for loft when height is automatic. |
| `KEEPER_LIMIT` | 10 | Online keeper distribution timer in seconds. |

### Common changes

| Goal | Try this edit | What to expect |
| --- | --- | --- |
| Speed up gold shots only | Change `PERFECT_SHOT_BONUS_PERCENT` to `20` | Gold plays the same free flight 20% faster than green. A defender can still intercept at a different moment. |
| Increase the benefit of shot strength | In `ratings`, try `shotStrength` at `0.33` | Strength above 50 gives more speed. The 50 baseline stays fixed. |
| Make strikers attempt longer shots | Set `AI_SHOT_RANGE` to `33` | CPU strikers look another 3 m out. Angle, pressure and open lanes still matter. |
| Weaken only Elite keepers | In the Elite row of `LEVELS`, change `save` from `0.20` to `0.22` | Elite keepers need 20 ms longer to react before rating effects. Outfield AI is unaffected. |
| Let players sprint longer | Lower `normalDrain`, `ballDrain` and `marathonDrain` | The three values are independent costs. Keep `exhausted` below `recovered`. |
| Change dribble cost | Set `dribbleCost` to `0.08` and `efficientCost` to `0.04` | A move costs 8% of a bar or 4% with Effortless Dribbler. A hold or double tap still pays once. |
| Reduce CPU slides during a chase | Change `aiPlay.chaseSlideChance` from `0.40` to `0.30` | Reduces the base chance by a quarter for all roles. |
| Make forwards more patient | Change `aiTackles.attack` from `0.30` to `0.20` | Forwards and attacking midfielders try fewer tackles and win fewer contested balls. |
| Lower CPU success only | Change `aiTackles.winBase` from `0.34` to `0.29` | Reduces clean wins by five percentage points before limits, leaving CPU attempts unchanged. |
| Make consecutive slides rarer | Change `tackles.slideRest` to `4` | At full energy, ordinary slides wait four seconds and Quick Slide waits two. The general recovery timer is separate. |
| Increase pass lead sensitivity | Change `lead.sensitivity` from `0.065` to `0.075` | Less mouse travel is needed after locking a receiver. The maximum lead and error model are unchanged. |
| Change a rainbow flick | Adjust `skills.rainbow`, `moveTime.rainbow` or `cooldown.rainbow` | These control lift, animation length and recovery independently. |
| Reduce camera sensitivity | Try `camera.yaw` at `0.003` | Horizontal look becomes slower. The in-game sensitivity setting still multiplies it. |

The dotted names in this guide describe a path inside `TUNE`. To find `tackles.slideRest`, search for `tackles: {` and then `slideRest`. To find the formula in VS Code, use **Ctrl+Shift+F** and search **dist** for `TUNE.tackles.slideRest`. The same method works for every field in the reference below.

## Presets and shared tables

Look below the last `TUNE` section for the named tables. Keep the IDs, table keys and field order intact.

| Search for | What to edit |
| --- | --- |
| `FULL_LENGTH`, `FULL_WIDTH`, `FORMATS` | The full field is 240 × 156 m. Each dimension is halved for 5v5 and divided by three for 3v3 and 1v1. Each format has its own goal width, crossbar height and starting spots. |
| `TACTICS` | Each 11v11 shape has width, depth, line and press values. Keep the formation name and ten outfield slots aligned. |
| `PLANS` | Balanced, Attacking and Defending use `shift` for field position, `press` for pressure, `progress` for forward passes and `risk` for dangerous lanes. |
| `LEVELS` | Rookie, Pro, Elite. `pace` and `mark` are outfield speeds. Smaller `react` means earlier decisions. Smaller `precision` means less error. Keeper `reach` scales coverage, `keeper` sets lateral speed and `save` sets reaction delay. |
| `DURATIONS` | Menu choices in whole minutes. Keep 3 available as the fallback. Extra-time periods use `rules.extraTimeDivisor`. |
| `PRESETS` | Player editor templates. Use whole ratings from 0 through 200 in the order listed in `RATINGS`. Changing a preset leaves saved players intact. |
| `SKY_COLOR`, `BLUE`, `RED`, `LIME`, `POWER`, `PERFECT_GOLD` | Sky and shared HUD colors. Keep the quotes and six-digit hex format. |
| `MIN_ELEVATION`, `MAX_ELEVATION` | Lower and upper camera angles in radians. Keep the default `camera.elevation` within the limits. |
| `defaults` | Browser key codes such as `KeyX`, `Space` and `Mouse2`. Saved controls take priority. Use **Settings → Controls → Reset controls** to apply new bindings. |

## How values interact

- **Units** use metres, seconds and radians unless a field specifies otherwise. One stamina bar is `1`. A scale of `1.18` means 118% of normal. The gold percent setting uses `15` for 15%.
- **Rating gains** use a rank of −1 at 0, 0 at 50, 1 at 100 and 2.1 at 200. Above 100 each point has 55% of its usual effect by default. At 100 Strength the default power factor is 1.30. At 200 it is 1.63. Position adjustments happen first. Defense, pass precision and gold timing have their own formulas.
- **Shot timing** at TEC 50 is green from 620 to 860 ms with gold from 710 to 770 ms. Keep green positive and wider than gold. `goldHalfCap` of 0.4 leaves 10% of green on either side at the widest gold setting. Keep `meterSeconds` long enough to show the full band.
- **Passing and ball physics** share gravity, drag, ground friction and spin. The solver derives half of gravity and twice the rolling drag from the same values used in flight. Keep both drag coefficients and gravity positive. Change one value at a time and check a ground pass, loft and curved shot.
- **Movement and tactics** use separate human and CPU speed controls. `BASE_SPRINT` sets the human baseline. `LEVELS` controls CPU pace. Traits multiply or add to the underlying values and only apply to players that possess them.
- **Camera limits** should keep each starting zoom between the closest and farthest distance. Keep all four maximum zooms above `wideStart`. Check the corners in **tests/camera.html** after changing zoom, field size or goal dimensions.
- **Timing and storage** keep the simulation step, collision tolerances, roster format, trait IDs, stat order and multiplayer message validation in their original code. These are shared implementation details. Changing them can affect saves or synchronization.

## Check and recover

With Node.js 22.4 or later installed, run this optional check in the extracted folder. No npm install is needed.

```powershell
node .\tests\tuning.cjs
```

It checks that settings referenced by the game exist, finds unused or nonnumeric fields, checks related limits and tries sample edits in memory. It leaves your settings untouched. It cannot guarantee that every combination feels balanced. If a check fails, read the named field, compare it with the reference below and restore just that value. Rebuild after saving.

For a full regression check, run `node .\tests\run.cjs` and `node .\tests\shooting.cjs` on an unmodified copy. These tests intentionally expect the shipped gameplay values. Changing the balance can change expected results.

## Numeric reference

The following tables list the shipped defaults. Use the links to jump to a section, or search for a key.

| Settings group | Section | Fields |
| --- | --- | ---: |
| `stamina` | [Stamina and exhaustion](#stamina-and-exhaustion) | 11 |
| `shooting` | [Shot timing, power and accuracy](#shot-timing-power-and-accuracy) | 28 |
| `curve` | [Curve and placement](#curve-and-placement) | 10 |
| `ratings` | [Player attribute scaling](#player-attribute-scaling) | 24 |
| `traits` | [Trait strengths](#trait-strengths) | 34 |
| `ball` | [Ball flight, bounce and roll](#ball-flight-bounce-and-roll) | 20 |
| `passing` | [Distribution and pass weight](#distribution-and-pass-weight) | 28 |
| `lead` | [Leading passes and receiver selection](#leading-passes-and-receiver-selection) | 17 |
| `receiving` | [First touch and interception](#first-touch-and-interception) | 11 |
| `movement` | [Steering and animation](#steering-and-animation) | 15 |
| `moveTime` | [Move animation durations](#move-animation-durations) | 20 |
| `cooldown` | [Move recovery before ratings](#move-recovery-before-ratings) | 21 |
| `skills` | [Dribble inputs and flicks](#dribble-inputs-and-flicks) | 16 |
| `tackles` | [Tackling and contact](#tackling-and-contact) | 28 |
| `touch` | [Footwork and close control](#footwork-and-close-control) | 19 |
| `aiTackles` | [CPU tackle decisions](#cpu-tackle-decisions) | 20 |
| `aiAttack` | [CPU finishing and pressure decisions](#cpu-finishing-and-pressure-decisions) | 29 |
| `aiPlay` | [CPU passing, runs and marking](#cpu-passing-runs-and-marking) | 50 |
| `keeper` | [Keeper positioning and distribution](#keeper-positioning-and-distribution) | 33 |
| `saves` | [Diving, catching and parrying](#diving-catching-and-parrying) | 25 |
| `rules` | [Pitch markings, contact and clock](#pitch-markings-contact-and-clock) | 24 |
| `aerial` | [Aerial play](#aerial-play) | 26 |
| `restarts` | [Restarts and penalties](#restarts-and-penalties) | 36 |
| `training` | [Practice and goalkeeper drills](#practice-and-goalkeeper-drills) | 17 |
| `camera` | [Camera, aiming and zoom](#camera-aiming-and-zoom) | 30 |
| `feedback` | [Touches, feedback and effects](#touches-feedback-and-effects) | 19 |
| `audio` | [Additional sound levels](#additional-sound-levels) | 13 |

### Stamina and exhaustion

Search for `stamina: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `normalDrain` | 0.20 | Sprint cost per second without possession |
| `ballDrain` | 0.25 | Sprint cost per second with possession |
| `marathonDrain` | 0.25 | Sprint cost per second with the ball and Ball carrier |
| `recovery` | 0.15 | Human recovery per second before regen scaling |
| `pressDrain` | 0.12 | AI cost per second while pressing |
| `aiRecovery` | 0.1 | AI recovery per second |
| `exhausted` | 0.02 | Disable sprint below this energy fraction |
| `recovered` | 0.35 | Allow sprint again above this fraction |
| `slideCost` | 0.15 | Cost per slide |
| `dribbleCost` | 0.10 | Cost per offensive move |
| `efficientCost` | 0.05 | Cost with Effortless Dribbler |

### Shot timing, power and accuracy

Search for `shooting: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `normalSpeed` | 31.8 | Normal speed ceiling before multipliers (m/s) |
| `powerSpeed` | 38 | Power speed ceiling before multipliers (m/s) |
| `tapSpeed` | 6.35 | Uncharged shot speed (m/s) |
| `chargeExponent` | 1.82 | Higher values weaken partially charged shots |
| `greenStart` | 0.62 | Earliest green at TEC 50 |
| `greenEnd` | 0.82 | Latest green before the bonus and TEC |
| `techWindow` | 0.073 | Expansion on each side per TEC rank |
| `goldHalfCap` | 0.4 | Maximum gold half-width as a fraction of green |
| `meterSeconds` | 1.12 | Full length of the charge display |
| `powerAimLimit` | 0.178 | Cap before scaling power-shot height |
| `powerAimScale` | 0.51 | Fraction of aimed lift on power shots |
| `minimumLift` | 0.003 | Minimum release angle |
| `powerLiftLimit` | 0.185 | Final cap on power-shot lift |
| `liftLimit` | 0.72 | Final cap on normal lift |
| `liftCost` | 0.28 | Speed penalty for high shots |
| `liftExponent` | 1.4 | How quickly the penalty grows with lift |
| `lateError` | 0.078 | Starting error after green |
| `extraError` | 0.185 | Additional error at maximum overcharge |
| `rampSeconds` | 0.38 | Time until maximum late error |
| `sprintError` | 0.024 | Extra angle error when sprinting and mistimed |
| `powerHeightError` | 0.3 | Vertical error scale for drives |
| `normalHeightError` | 0.68 | Vertical error scale for normal kicks |
| `lateSpeedLoss` | 0.46 | Speed penalty per unit of late error |
| `momentum` | 0.1 | Player velocity inherited by an unplaced normal shot |
| `lateRadius` | 0.95 | Late preview radius (m) |
| `maxExtraRadius` | 1.45 | Extra preview radius for overcharge (m) |
| `previewRamp` | 0.4 | Time until preview radius reaches its maximum |
| `normalRadius` | 0.57 | Normal preview radius (m) |

### Curve and placement

Search for `curve: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `baseSpin` | 0.28 | Base shot bend |
| `finesseSpin` | 0.75 | Contribution from the bend attribute |
| `minSpin` | 0.59 | Spin factor at a tap |
| `chargeSpin` | 0.48 | Additional spin at full charge |
| `softenAbove` | 32 | Reduce spin above this speed (m/s) |
| `fullLift` | 0.17 | Lift for full spin |
| `driftLimit` | 0.087 | Maximum residual angle after aiming |
| `shortDrift` | 0.0058 | Residual angle per metre on short flights |
| `longDrift` | 5.8 | Cap on lateral drift before placement (m) |
| `correction` | 0.97 | Placement correction at high finesse |

### Player attribute scaling

Search for `ratings: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `over100Percent` | 55 | Gain per point above 100 as a percentage of a standard point. |
| `speed` | 0.20 | Off-ball pace gain per rank |
| `carry` | 0.20 | On-ball pace gain per rank |
| `acceleration` | 0.40 | Acceleration gain per rank |
| `endurance` | 0.49 | Stamina capacity gain per rank |
| `regen` | 0.32 | Recovery gain per rank |
| `defense` | 0.15 | Tackle reach gain per rank |
| `delivery` | 0.116 | Pass speed gain per rank |
| `range` | 0.16 | Pass range gain per rank |
| `accuracyExponent` | 1.65 | Pass variance falloff with precision |
| `foulExponent` | 2 | Late contact foul probability exponent |
| `control` | 0.32 | Close control gain per rank |
| `recovery` | 0.26 | Dribble recovery time reduction per rank |
| `shotStrength` | 0.30 | Shot speed gain per rank above 50 |
| `weakShot` | 0.255 | Shot speed loss per rank below 50 |
| `finesse` | 0.405 | Bend gain per rank |
| `placementDivisor` | 2.8 | Higher values reduce placement correction |
| `runs` | 0.35 | Off-ball movement gain per rank |
| `receive` | 0.32 | First touch gain per rank |
| `position` | 0.33 | Positioning gain per rank |
| `vision` | 0.3 | Vision gain per rank |
| `read` | 0.23 | Interception gain per rank |
| `baseKeeping` | 0.94 | Save factor at 50 Keeping |
| `keeping` | 0.34 | Save gain per rank |

### Trait strengths

Search for `traits: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `engine` | 1.35 | Recovery multiplier |
| `wallReach` | 1.13 | Defensive Wall reach |
| `wallRead` | 1.22 | Defensive Wall interception |
| `perfectRange` | 0.31 | Extra range factor for Perfect Pass |
| `perfectError` | 0.28 | Remaining variance with Perfect Pass |
| `scanError` | 0.86 | Remaining variance with Scan |
| `scanLead` | 2 | Extra lead in metres with Scan |
| `scanVision` | 1.32 | Scan vision multiplier |
| `pressControl` | 1.14 | Press Proof control |
| `pressRecovery` | 0.85 | Press Proof recovery time |
| `sniperError` | 0.56 | Remaining scatter with Sniper |
| `sniperSpin` | 1.12 | Spin for reduced-scatter players |
| `spaceRuns` | 0.48 | Additional off-ball run factor |
| `trap` | 1.36 | First touch multiplier |
| `keeper` | 1.12 | Keeping skill multiplier |
| `compass` | 0.5 | Remaining drift on a timed curve |
| `predatorRange` | 19 | Activation distance from goal (m) |
| `predatorTiming` | 0.045 | Extension on both edges of green |
| `directWindow` | 0.7 | First-time shot window after receiving |
| `directPower` | 1.11 | First-time shot speed multiplier |
| `rocketPower` | 1.07 | Rocket power multiplier |
| `rocketRange` | 1.12 | Rocket roll distance multiplier |
| `curl` | 1.16 | Shot bend multiplier |
| `outlet` | 1.18 | Long switch range multiplier |
| `poacher` | 1.05 | 5% faster on led passes. Also adjusts the expected arrival time used to weight the delivery. |
| `outside` | 1.16 | Outside-foot air pass curl |
| `quickPass` | 1.12 | Quick Pass speed |
| `quickSlide` | 0.5 | Fraction of normal slide rest |
| `sprinter` | 1.7 | Initial sprint acceleration |
| `sprinterUntil` | 4.6 | Burst ends at this speed (m/s) |
| `chaser` | 1.75 | Ball Chaser pursuit priority |
| `dancer` | 0.085 | Extra evasion timing allowance |
| `dribblerStun` | 0.79 | Stun when beating a tackle |
| `rainbowStun` | 0.72 | Stun when flicking over a defender |

### Ball flight, bounce and roll

Search for `ball: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `gravity` | 9.81 | Gravitational acceleration in m/s² |
| `groundCurve` | 0.012 | Turning per unit spin on grass |
| `airCurve` | 0.023 | Turning per unit spin in flight |
| `groundSpinDecay` | 2.1 | Ground spin decay rate |
| `airSpinDecay` | 0.68 | Air spin decay rate |
| `passDrag` | 0.0095 | Pass, throw and loose-ball air resistance |
| `smallPitchLimit` | 40 | Half-length cutoff for short pitch drag (m) |
| `smallShotDrag` | 0.021 | Air resistance for short pitch shots |
| `shotDrag` | 0.015 | Air resistance for larger pitches |
| `friction` | 3.65 | Constant rolling deceleration (m/s²) |
| `rollingDrag` | 0.009 | Speed-dependent rolling resistance |
| `fadeDrag` | 0.076 | Extra resistance at the end of the roll |
| `maxRoll` | 25 | Maximum base rollout before slowing (m) |
| `pitchFactor` | 0.44 | Pitch half-length contribution to rollout |
| `driveRoll` | 1.08 | Extra rollout factor on power shots |
| `passFade` | 9 | Pass slowdown distance (m) |
| `bounceThreshold` | 1.22 | Minimum vertical speed for a bounce (m/s) |
| `rebound` | 0.5 | Vertical speed retained after a bounce |
| `impactLoss` | 0.054 | Horizontal speed loss per m/s of impact |
| `maxImpactLoss` | 0.24 | Maximum horizontal speed loss fraction |

### Distribution and pass weight

Search for `passing: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `baseRange` | 40 | Unmodified pass range (m) |
| `pitchLimit` | 1.12 | Range limit as a multiple of half-length |
| `maxRange` | 64 | Maximum regular pass range (m) |
| `minRange` | 1.25 | Minimum targeting distance (m) |
| `airBase` | 0.93 | Starting air time |
| `airPerMetre` | 0.037 | Added air time per metre |
| `minAirTime` | 1.14 | Minimum base air time |
| `maxAirTime` | 2.56 | Maximum base air time |
| `lineTime` | 0.84 | Air time factor for a driven pass |
| `maxWait` | 3.05 | Longest wait for a runner |
| `speedTarget` | 32 | Pace used to set minimum flight time (m/s) |
| `airBend` | 1.55 | Air pass curl |
| `groundBend` | 3.25 | Ground pass curl |
| `bendLimit` | 100 | Curl cap divided by distance |
| `drivenArrival` | 10.8 | Target arrival speed of a driven ball (m/s) |
| `arrival` | 7.6 | Target arrival speed of a normal pass (m/s) |
| `waitReduction` | 0.47 | Pace reduction when leading a runner |
| `heightCorrection` | 0.0017 | Extra loft per metre of air pass |
| `speedLimit` | 57 | Pass release speed limit (m/s) |
| `lineAir` | 23 | Untargeted driven air distance (m) |
| `lineGround` | 13 | Untargeted driven ground distance (m) |
| `normalAir` | 19 | Untargeted normal air distance (m) |
| `normalGround` | 11 | Untargeted normal ground distance (m) |
| `keeperAngle` | 0.16 | Maximum aim error when selecting a keeper with `TRACK_KEEPERS` enabled |
| `viewAngle` | 1.93 | Vision-based selection angle |
| `riskDistance` | 1.65 | Opponent distance used for lane risk (m) |
| `lockAngle` | 0.11 | Aim cone for a direct lock |
| `lockBonus` | 0.52 | Preference for a teammate under the cursor |

### Leading passes and receiver selection

Search for `lead: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `base` | 10 | Starting lead distance (m) |
| `vision` | 9 | Lead contribution from maximum vision (m) |
| `accuracy` | 5 | Lead contribution from maximum pass accuracy (m) |
| `passing` | 0.02 | Lead per passing point (m) |
| `sensitivity` | 0.065 | Mouse lead distance per pixel at default sensitivity |
| `threshold` | 0.24 | Distance that activates manual lead (m) |
| `airLookahead` | 1.6 | Maximum prediction time for a lofted ball |
| `groundLookahead` | 0.99 | Maximum prediction time for a ground pass |
| `runnerSpeed` | 8.2 | Expected runner pace before ratings (m/s) |
| `baseSpread` | 0.18 | Base error radius before scaling (m) |
| `spreadDistance` | 22 | Distance for full base error (m) |
| `maxSpread` | 9 | Maximum error radius (m) |
| `linearError` | 0.048 | Error growth with lead |
| `quadraticError` | 0.0105 | Extra error on long leads |
| `loftError` | 1.12 | Air delivery error multiplier |
| `partnerMargin` | 2 | Minimum shared-zone margin (m) |
| `partnerFraction` | 0.28 | Extra margin relative to player separation |

### First touch and interception

Search for `receiving: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `hardBall` | 19 | Speed threshold for a deflection (m/s) |
| `deflectRange` | 0.41 | Reach on a hard interception (m) |
| `quickBall` | 13 | Threshold for a fast pass (m/s) |
| `quickRange` | 0.7 | Control radius at speed (m) |
| `normalRange` | 0.91 | Control radius at lower speeds (m) |
| `deflectHeight` | 1.79 | Maximum hard-block height (m) |
| `maxHeight` | 2.12 | Upper limit for a controlled touch (m) |
| `touchHeight` | 1.34 | Baseline first touch height (m) |
| `retainedSpeed` | 0.62 | Speed fraction after deflection |
| `popUp` | 1.8 | Minimum upward speed after deflection (m/s) |
| `lockout` | 0.22 | Wait before a deflected ball can be claimed |

### Steering and animation

Search for `movement: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `chargingSpeed` | 0.78 | Speed retained while charging |
| `skillResponse` | 24 | Acceleration response during a move |
| `playerResponse` | 14 | Human movement response |
| `aiResponse` | 8.5 | CPU movement response |
| `brakeSpeed` | 3.3 | Minimum pace for hard braking (m/s) |
| `grip` | 0.62 | Base grip when reversing direction |
| `carryPenalty` | 0.08 | Grip lost when reversing in possession |
| `fullRun` | 5.6 | Speed for a full running animation (m/s) |
| `runBlend` | 14 | Run animation response |
| `turnRate` | 16 | Facing response to direction changes |
| `maxCadence` | 16.6 | Maximum on-ball stride rate |
| `onBallStride` | 2.95 | Stride frequency per m/s in possession |
| `strideEasing` | 0.063 | Sprint stride lengthening |
| `offBallStride` | 2.4 | Stride frequency per m/s off the ball |
| `windup` | 0.58 | Time to full kicking pose |

### Move animation durations

Search for `moveTime: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `sole` | 0.73 | Animation for sole |
| `vcut` | 0.62 | Animation for vcut |
| `croqueta` | 0.56 | Animation for croqueta |
| `reverse` | 0.52 | Animation for reverse |
| `heel` | 0.49 | Animation for heel |
| `chop` | 0.59 | Animation for chop |
| `roll` | 0.61 | Animation for roll |
| `drag` | 0.55 | Animation for drag |
| `scissor` | 0.67 | Animation for scissor |
| `elastic` | 0.55 | Animation for elastic |
| `spin` | 0.71 | Animation for spin |
| `dash` | 0.59 | Animation for dash |
| `scoop` | 0.57 | Animation for scoop |
| `hop` | 0.54 | Animation for hop |
| `step` | 0.58 | Animation for step |
| `cut` | 0.48 | Animation for cut |
| `push` | 0.51 | Animation for push |
| `poke` | 0.39 | Animation for poke |
| `slide` | 0.82 | Animation for slide |
| `rainbow` | 0.56 | Animation for rainbow |

### Move recovery before ratings

Search for `cooldown: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `sole` | 0.96 | Base recovery for sole |
| `vcut` | 0.98 | Base recovery for vcut |
| `croqueta` | 1.08 | Base recovery for croqueta |
| `reverse` | 1.02 | Base recovery for reverse |
| `heel` | 1.26 | Base recovery for heel |
| `chop` | 1.14 | Base recovery for chop |
| `roll` | 0.86 | Base recovery for roll |
| `drag` | 0.86 | Base recovery for drag |
| `scissor` | 1 | Base recovery for scissor |
| `elastic` | 1.02 | Base recovery for elastic |
| `spin` | 1.23 | Base recovery for spin |
| `dash` | 1.31 | Base recovery for dash |
| `scoop` | 1.35 | Base recovery for scoop |
| `hop` | 1.1 | Base recovery for hop |
| `step` | 0.8 | Base recovery for step |
| `cut` | 0.92 | Base recovery for cut |
| `push` | 1.24 | Base recovery for push |
| `thiefPoke` | 0.57 | Standing tackle with Thief |
| `poke` | 0.75 | Standing tackle |
| `slide` | 1.18 | Base recovery for slide |
| `rainbow` | 1.72 | Base recovery for rainbow |

### Dribble inputs and flicks

Search for `skills: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `movingSpeed` | 1.05 | Pace recognized as moving (m/s) |
| `doubleTapMs` | 340 | Second-tap allowance (ms) |
| `holdTime` | 0.36 | Hold threshold and windup length |
| `windupPhase` | 0.15 | Animation time covered by a windup |
| `direction` | 0.33 | Lateral input needed to choose the foot |
| `dashTime` | 0.21 | Dash animation timer |
| `sprintFlick` | 9.45 | Running flick pace (m/s) |
| `flick` | 6.22 | Normal flick pace (m/s) |
| `hop` | 4.05 | Hop upward speed (m/s) |
| `scoop` | 5.85 | Scoop upward speed (m/s) |
| `rainbow` | 7.35 | Rainbow upward speed (m/s) |
| `lockout` | 0.42 | Delay before a flick can be claimed |
| `pushSpeed` | 10.9 | Speed of a push move (m/s) |
| `clearHeight` | 1.76 | Height required to beat a marker (m) |
| `markerRange` | 1.36 | Distance to a marker for a rainbow (m) |
| `rainbowStun` | 0.38 | Normal rainbow stun |

### Tackling and contact

Search for `tackles: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `slideRest` | 3.4 | Time between slides at full energy |
| `fatigueDelay` | 0.8 | Extra slide rest at zero energy |
| `assistRange` | 4 | Close tackle auto-direction distance (m) |
| `slideSpeed` | 11.7 | Initial slide pace (m/s) |
| `slideBraking` | 1.3 | Slide deceleration exponent |
| `pokeSpeed` | 3.5 | Initial standing poke pace (m/s) |
| `slideStun` | 0.24 | Recovery stun on a slide |
| `specialistStun` | 0.11 | Recovery stun with slide specialty |
| `slideStart` | 0.1 | Slide contact start as animation fraction |
| `slideEnd` | 0.8 | Slide contact end |
| `pokeStart` | 0.15 | Poke contact start |
| `pokeEnd` | 0.63 | Poke contact end |
| `evadeProtection` | 0.32 | Carrier protection after evading |
| `beatenStun` | 0.42 | Stun for a beaten tackler |
| `beatenRecovery` | 0.93 | Minimum cooldown for a beaten tackler |
| `slideRange` | 1.65 | Forward slide reach (m) |
| `slideSpecialistRange` | 1.99 | Specialist forward slide reach (m) |
| `pokeRange` | 1.34 | Forward poke reach (m) |
| `slideWidth` | 0.73 | Lateral slide reach (m) |
| `slideSpecialistWidth` | 0.86 | Specialist lateral slide reach (m) |
| `pokeWidth` | 0.59 | Lateral poke reach (m) |
| `winDistance` | 1.08 | Close tackle possession radius (m) |
| `slideHitStun` | 0.44 | Stun on a slide hit |
| `pokeHitStun` | 0.26 | Stun on a poke hit |
| `slideForce` | 10.4 | Slide knock-away speed (m/s) |
| `pokeForce` | 4.65 | Poke knock-away speed (m/s) |
| `slidePop` | 2.15 | Vertical slide impulse (m/s) |
| `pokePop` | 0.76 | Vertical poke impulse (m/s) |

### Footwork and close control

Search for `touch: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `phaseOffset` | 0.30 | Time offset of inside touches in radians |
| `switchRun` | 0.32 | Minimum running animation for alternating feet |
| `switchReach` | 0.65 | Fraction of full stride before changing feet |
| `turnThreshold` | 0.51 | Sideways turn needed to switch the touch |
| `standingWidth` | 0.29 | Lateral offset at rest (m) |
| `sprintWidth` | 0.185 | Lateral range at a sprint (m) |
| `jogWidth` | 0.245 | Lateral range at a jog (m) |
| `lead` | 0.5 | Base distance ahead of the player (m) |
| `sprintPush` | 0.41 | Extra sprint touch length (m) |
| `jogPush` | 0.25 | Extra jogging touch length (m) |
| `controlOffset` | 0.44 | Distance used as the pivot for close control (m) |
| `skillResponse` | 36 | Ball response during moves |
| `sprintResponse` | 16 | Ball response while sprinting |
| `jogResponse` | 23 | Ball response at regular pace |
| `speedCap` | 16 | Maximum carry speed on each axis (m/s) |
| `smoothing` | 32 | How quickly the ball follows the foot |
| `bounce` | 0.048 | Vertical motion at full run (m) |
| `looseTouch` | 1.17 | Distance beyond which a defender can take a long touch (m) |
| `stealRadius` | 0.36 | Defender pickup reach on a loose touch (m) |

### CPU tackle decisions

Find `aiTackles: {` in **dist/tuning.js**. For the two base slide probabilities, use `aiPlay.slideChance` and `aiPlay.chaseSlideChance`. These settings affect AI players on both sides. To change the reach or recovery of a human-controlled tackle, see [Tackling and contact](#tackling-and-contact).

**When the CPU commits.** A player must be close enough, have time to react and have a path to the ball. The AI respects stamina and cooldowns. It checks its willingness to challenge at intervals, so staying close for a few frames does not guarantee a tackle. A player approaching from behind first moves toward a shoulder. Teammates wait at least the longer of `teamGap` and the last CPU tackle animation before taking a turn. The team also waits `teamSlideGap` between slides. Individual slide cooldowns still apply.

**Which role counts.** The current lineup slot sets the role weight. The AI uses the Defense rating after position adjustments. Adaptability preserves a rating, but a striker playing at CB still takes on a center back’s responsibilities.

**Example chances at 50 Defense** apply only to an eligible opening, with no shielding, tiredness or recovery block. The columns represent separate situations.

| Role | Slide from the front | Slide on an open recovery run | Poke at a reachable ball |
| --- | ---: | ---: | ---: |
| CB, LB, RB, CDM | 13.3% | 28% | 62.4% |
| CM, LM, RM | 8.0% | 16.8% | 44.9% |
| CAM, LW, RW, ST | 4.0% | 8.4% | 31.8% |

Defense contributes one third of the skill scale at 50, two thirds at 100, and the full amount at 200. At 100, an open recovery slide has a 40% chance for a CB. At 200 it reaches 52%. A partially shielded angle multiplies those probabilities by `shieldFactor`. A blocked lane prevents the attempt.

**Who wins.** The normal dribble counter, foul and reach checks run first. Against a carrier, the CPU then has a single chance to win clean contact. Defense and role help, while a slide, a wide stretch or the carrier’s close control make success harder. Exposed touches are easier to reach. The final chance is limited to 4–97%. A miss finishes the animation without another try. Manual challenges and free balls skip this CPU check.

| Key | Default | Effect |
| --- | ---: | --- |
| `back` | 1 | CB, LB, RB and CDM |
| `midfield` | 0.60 | CM, LM and RM |
| `attack` | 0.30 | ST, LW, RW and CAM |
| `slideSkill` | 0.90 | Defense effect on slide frequency around 100 |
| `pokeChance` | 0.78 | Exposed ball, defensive role at 100 Defense |
| `pokeSkill` | 0.60 | Defense effect on standing challenge frequency |
| `pokeRole` | 0.70 | How strongly role affects standing attempts |
| `shoulder` | 0.55 | Side clearance needed behind a runner (m) |
| `shieldFactor` | 0.45 | Slide multiplier from a shielded shoulder |
| `decisionTime` | 1.25 | Seconds between decisions against one carrier |
| `teamGap` | 0.65 | Minimum seconds between CPU attempts on one team |
| `teamSlideGap` | 1.60 | Minimum seconds between CPU slides on one team |
| `contain` | 0.96 | Goal-side cushion when holding off (m) |
| `winBase` | 0.34 | Clean contact at zero Defense before bonuses |
| `winSkill` | 0.42 | Extra success from Defense at 200 |
| `winRole` | 0.16 | Extra success at full defensive responsibility |
| `slideRisk` | 0.08 | Extra difficulty of committing to the ground |
| `control` | 0.32 | Better close control protects the carrier |
| `stretch` | 0.14 | Penalty for reaching across the ball |
| `exposed` | 0.10 | Bonus for a long touch |

### CPU finishing and pressure decisions

Search for `aiAttack: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `mentalityRange` | 2.5 | Shot distance adjustment per mentality step (m) |
| `strengthRange` | 5 | Shot distance adjustment per power factor (m) |
| `laneSpeed` | 26.5 | Expected speed for lane prediction (m/s) |
| `prediction` | 0.35 | Maximum defender lookahead |
| `laneWidth` | 0.7 | Projected shot lane as fraction of goal half-width |
| `blockRadius` | 0.85 | Radius of a blocking defender before ratings (m) |
| `rookieFeint` | 0.16 | Rookie feint probability |
| `proFeint` | 0.41 | Pro feint probability |
| `eliteFeint` | 0.68 | Elite feint probability |
| `teammateFeint` | 0.37 | Solo teammate feint probability |
| `duelDelay` | 0.64 | Delay after reaction time for close finishes in duels |
| `teamDelay` | 0.21 | Delay after reaction time for close finishes in teams |
| `angleWidth` | 0.6 | Extra horizontal allowance per metre from goal |
| `duelFinish` | 6.8 | Close-finishing depth in a duel (m) |
| `teamFinish` | 17.8 | Close-finishing depth with teams (m) |
| `spaceToShoot` | 1.65 | Nearest pressure allowed for an open shot (m) |
| `duelLook` | 0.44 | Additional wait for an open shot in duels |
| `teamLook` | 0.10 | Additional wait for an open shot in teams |
| `keeperOffset` | 0.35 | Keeper displacement to favor an open side (m) |
| `aimAway` | 0.76 | Chance to favor the open side |
| `aimBase` | 0.52 | Minimum target offset in goal half-widths |
| `aimSpread` | 0.37 | Random additional target offset |
| `shotSpeed` | 24 | Minimum open-play strike before multipliers (m/s) |
| `speedSpread` | 5 | Random additional speed (m/s) |
| `aimHeight` | 0.77 | Height target before drop correction (m) |
| `heightError` | 0.48 | Vertical error multiplier |
| `minLift` | 0.02 | Minimum shot elevation |
| `maxLift` | 0.38 | Maximum shot elevation |
| `bend` | 0.21 | Random shot curl before finesse |

### CPU passing, runs and marking

Search for `aiPlay: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `runSense` | 0.38 | Baseline run timing |
| `runSkill` | 0.57 | Influence of Off Ball on run timing |
| `positionSkill` | 0.36 | Influence of Positioning on run timing |
| `passSense` | 0.36 | Baseline pass reading |
| `visionSkill` | 0.62 | Influence of Vision on reading a pass |
| `accuracySkill` | 0.44 | Contribution from accurate passing |
| `quickPass` | 0.17 | Quick Pass reading bonus |
| `defenseSense` | 0.32 | Baseline defensive reading |
| `markingSkill` | 0.72 | Interception contribution to defensive reading |
| `positioningSkill` | 0.49 | Positioning contribution to defensive reading |
| `anchor` | 0.11 | Anchor defensive reading bonus |
| `runWait` | 0.7 | Base wait before starting a run |
| `visionAdvance` | 0.36 | Time removed by good vision |
| `buffer` | 0.48 | Minimum onside buffer (m) |
| `extraBuffer` | 2.6 | Added onside buffer for weaker timing (m) |
| `earlyRun` | 0.36 | Timing below which mistakes are possible |
| `throughGap` | 5 | Maximum gap to line for a through ball (m) |
| `longPass` | 24 | Long pass and loft threshold (m) |
| `laneWeight` | 1.84 | Preference for a clear lane |
| `distancePenalty` | 0.23 | Pass selection penalty per metre |
| `throughWeight` | 13 | Through-ball preference |
| `callBonus` | 47 | Preference for a teammate calling for the ball |
| `minPrediction` | 0.68 | Base prediction time limit |
| `extraPrediction` | 0.42 | Extra prediction time for good readers |
| `maxLead` | 6.5 | Maximum extra pass into space (m) |
| `firstScan` | 0.78 | Wait before looking for a runner |
| `scanSkill` | 0.41 | Time saved by skilled passers on first look |
| `scanInterval` | 0.24 | Time between looks for a runner |
| `scanBonus` | 0.15 | Scan interval reduction for skilled passers |
| `throughThreshold` | 0.085 | Minimum chance to attempt a through ball |
| `defenderWait` | 0.85 | Defender hold before routine pass consideration |
| `midfieldWait` | 1.45 | Midfielder hold |
| `forwardWait` | 2.63 | Forward hold |
| `pressure` | 3.6 | Distance triggering pressure distribution (m) |
| `retry` | 0.48 | Delay before retrying routine distribution |
| `hunterTime` | 3.5 | Counterpress window after turnover |
| `hunterRange` | 18 | Counterpress radius (m) |
| `chaserRange` | 23 | Ball Chaser press radius (m) |
| `pressRange` | 2.55 | Distance for accumulating tackle reaction time (m) |
| `tackleRange` | 2.24 | Base tackle decision reach (m) |
| `slideMin` | 1.48 | Minimum gap for a CPU slide (m) |
| `slideChance` | 0.19 | Front slide chance for a defensive role at 100 Defense |
| `chaseSlideChance` | 0.40 | Open recovery slide chance for a defensive role at 100 Defense |
| `chaseSlideMin` | 0.94 | Minimum gap to the ball for a chasing slide (m) |
| `recoveryRange` | 3.75 | Distance to start the reaction timer during pursuit (m) |
| `recoveryPace` | 1.95 | Extra speed while taking a recovery angle, subject to the sprint limit (m/s) |
| `shoulderWidth` | 1.05 | Lateral offset for running around the carrier (m) |
| `cutoffLead` | 0.85 | Minimum target distance ahead of a runner before speed and anticipation (m) |
| `pursuit` | 0.16 | Carrier velocity prediction time |
| `tiredFactor` | 0.78 | Pace retained by tired defenders |

### Keeper positioning and distribution

Search for `keeper: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `sprintDrain` | 0.205 | Human keeper sprint cost per second |
| `recovery` | 0.15 | Human keeper recovery per second |
| `exhausted` | 0.02 | Tired keeper energy threshold |
| `recovered` | 0.23 | Energy to resume sprinting |
| `holdingSpeed` | 0.73 | Speed fraction while holding the ball |
| `sweepDepth` | 0.92 | Sweeper claim range as fraction of box depth |
| `claimDepth` | 0.64 | Regular claim range as fraction of box depth |
| `sweepWidth` | 0.66 | Sweeper claim width as fraction of half-box |
| `claimWidth` | 0.47 | Regular claim width as fraction of half-box |
| `claimHeight` | 1.84 | Maximum height of a loose-ball claim (m) |
| `claimDelay` | 0.08 | Allowance for getting hands to the ball |
| `supportBase` | 2.2 | Starting support depth (m) |
| `sweeperSupport` | 0.82 | Sweeper support depth as fraction of box |
| `support` | 0.68 | Regular support depth as fraction of box |
| `lateralSupport` | 0.34 | Fraction of ball width followed in support |
| `baseDepth` | 1.05 | Starting defensive line off goal (m) |
| `lineAdvance` | 6.1 | Extra defensive line depth (m) |
| `rushRange` | 19 | One-on-one closing threshold (m) |
| `coveredRush` | 0.30 | Fraction of rush when screened by a defender |
| `sweepAdvance` | 6.1 | Extra sweeper rush distance (m) |
| `advance` | 2.6 | Extra normal rush distance (m) |
| `lateralLimit` | 1.44 | Cap on rating bonus to lateral speed |
| `sweepSpeed` | 7.55 | Sweeper rush speed (m/s) |
| `rushSpeed` | 6.55 | Regular rush speed (m/s) |
| `hold` | 0.82 | Delay before a CPU keeper distributes |
| `outletRange` | 35 | Maximum short distribution range (m) |
| `clearanceLift` | 0.43 | Elevation of a long clearance |
| `clearanceSpeed` | 26 | Pace of a long clearance (m/s) |
| `threatTime` | 1.75 | Time to goal for treating a ball as incoming |
| `shuffle` | 3.16 | Base repositioning speed (m/s) |
| `retreatDepth` | 0.62 | Defensive depth when tracking a lob (m) |
| `anticipation` | 0.51 | Influence of projected crossing on positioning |
| `anticipationBonus` | 0.15 | Extra anticipation with keeper trait |

### Diving, catching and parrying

Search for `saves: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `diveTime` | 0.51 | Dive duration for movement, reach and pose |
| `diveCooldown` | 1.15 | Manual dive recovery |
| `manualSpeed` | 7.4 | Initial manual dive speed (m/s) |
| `diveTrigger` | 0.254 | Time to contact for a CPU dive before ratings |
| `minTrigger` | 0.18 | Earliest response allowance floor |
| `maxTrigger` | 0.32 | Maximum dive anticipation time |
| `diveGap` | 0.62 | Minimum lateral distance to dive (m) |
| `diveTarget` | 2.6 | Target offset during a dive (m) |
| `feetDive` | 1.16 | Diving steal radius at the carrier's feet (m) |
| `feetStanding` | 0.79 | Standing steal radius (m) |
| `extendTime` | 0.14 | Time to reach full dive extension |
| `retractTime` | 0.11 | Time to retract at the end of the dive |
| `standing` | 0.74 | Base standing coverage (m) |
| `diver` | 1.46 | Full reach with the dive trait (m) |
| `diving` | 1.14 | Normal full dive reach (m) |
| `skillCap` | 1.38 | Maximum reach rating factor |
| `height` | 1.93 | Standing catch height (m) |
| `heightSkill` | 0.40 | Height gained per keeping factor (m) |
| `diveHeight` | 0.47 | Height gained at full extension (m) |
| `reflexSpeed` | 10 | Speed above which waiting keepers have reduced reach (m/s) |
| `reflexRadius` | 0.42 | Coverage before the keeper reacts (m) |
| `catchLimit` | 25.2 | Difficulty above which the keeper parries |
| `parrySide` | 0.34 | Lateral fraction of parried speed |
| `parryForward` | 0.22 | Forward fraction of parried speed |
| `parryLock` | 0.32 | Loose-ball delay after a parry |

### Pitch markings, contact and clock

Search for `rules: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `boxWidthFactor` | 0.66 | Box width as a fraction of pitch width |
| `maxBoxHalfWidth` | 20.16 | Maximum penalty area half-width (m) |
| `boxDepthFactor` | 0.35 | Box depth as a fraction of pitch half-length |
| `maxBoxDepth` | 16.5 | Maximum penalty area depth (m) |
| `smallBoxScale` | 1.1 | Small box depth relative to one third of penalty area depth |
| `penaltySpot` | 0.67 | Spot distance as fraction of box depth |
| `centerRadius` | 9.15 | Maximum center circle radius (m) |
| `bodyDepth` | 0.34 | Offside overlap allowance per player (m) |
| `strideDepth` | 0.16 | Extra allowance at full stride (m) |
| `interferenceHeight` | 1.85 | Maximum height for interfering with play (m) |
| `challengeRadius` | 1.24 | Distance to ball counted as a challenge (m) |
| `lateSlide` | 1.23 | Maximum forward leg contact for a late slide (m) |
| `latePoke` | 0.79 | Maximum forward leg contact for a late poke (m) |
| `ballFirst` | 0.15 | Ball-first safety margin (m) |
| `goalPause` | 2.3 | Celebration time during matches |
| `extraTimeDivisor` | 6 | Regulation duration divided by this for each extra period |
| `shootoutKicks` | 5 | Initial kicks per side before sudden death |
| `penaltyPause` | 1.38 | Wait between shootout kicks |
| `crossGrace` | 3.5 | Maximum time for a cross at the whistle |
| `shotGrace` | 2.5 | Maximum time for a shot at the whistle |
| `frameRadius` | 0.068 | Collision radius for posts and bar (m) |
| `frameRetention` | 0.91 | Speed retained along a post |
| `frameImpulse` | 1.55 | Rebound normal impulse |
| `frameSpin` | 0.48 | Spin retained after striking the frame |

### Aerial play

Search for `aerial: {` in **dist/tuning.js**. The game takes the higher of the two effective ratings, divides it by 200, then uses that fraction of the distance between the minimum and maximum jump heights. Position modifiers apply first. Jump height uses the full 0–200 scale independently of the over-100 bonus for other attributes.

A 100 Interception, 50 Pass receiving player rises 0.70 m. To keep the same peak and shorten the jump, raise gravity. Keep it positive. To reduce the Header bonus to 10%, set `headerBoost` to `1.10`. To give Trap 10% extra reach, set `trapReach` to `1.10`. The vertical and horizontal tolerances include the ball radius.

| Field | Default | Effect |
| --- | ---: | --- |
| `minHeight` | 0.32 | Vertical rise at 0 Interception and Receiving |
| `maxHeight` | 1.08 | Rise at 200 in either stat. 100 reaches halfway. |
| `gravity` | 10.5 | Higher values shorten air time at the same peak (m/s²) |
| `recovery` | 0.36 | Delay from landing until the next jump |
| `headHeight` | 1.72 | Head centre above feet. Cosmetic builds stay fair. |
| `minContact` | 0.055 | Rise needed to count a touch as airborne |
| `nodTime` | 0.22 | Follow-through animation after contact (s) |
| `headRadius` | 0.36 | Horizontal head contact tolerance including ball |
| `headWindow` | 0.25 | Vertical head tolerance above or below centre |
| `footHeight` | 0.15 | Boot centre relative to the airborne player |
| `footRadius` | 0.48 | Horizontal reach for a two-foot catch |
| `footWindow` | 0.23 | Vertical separation allowed for a trap |
| `trapReach` | 1.18 | Trap trait multiplier for both boot tolerances |
| `headerBase` | 9 | Pace added by the nod (m/s) |
| `headerCarry` | 0.42 | Fraction of incoming speed redirected |
| `headerLimit` | 19 | Maximum speed before the Header trait (m/s) |
| `headerBoost` | 1.25 | Header trait speed multiplier. 1 disables the bonus. |
| `headerLift` | 0.12 | Outgoing elevation in radians |
| `aiLead` | 0.20 | Earliest time to a predicted AI contact (s) |
| `aiRadius` | 0.52 | Max horizontal gap between predicted player position and ball at contact (m) |
| `aiIntercept` | 0.28 | Chance to jump for an opponent’s reachable pass outside the defending box |
| `aiBoxClear` | 0.70 | Chance to clear an opponent’s reachable high pass inside the defending box |
| `aiGoalBlock` | 0.95 | Chance to attempt a header when the forecast crosses inside the defending goal |
| `aiFinish` | 0.08 | Chance for the intended receiver of a high cross to try a close-range finish |
| `aiFinishRange` | 9 | Maximum distance from the centre of the opponent’s goal for an attacking header (m) |
| `callTime` | 2 | Time a teammate remembers a pass request |

The AI makes one decision per team per ball flight when a header is within reach. Each probability controls the attempt. Contact and success still depend on the jump and ball trajectory. Set `aiFinish` to `0` for defensive headers only. Lower `aiIntercept` to leave more room for lofted passes in midfield. AI keepers use their catch and dive logic. The AI settings do not restrict human jumps or foot traps.

After a change, rebuild the standalone file and use that same copy on both computers. Press F to jump. Use Space for dribbling, R for tackling or diving, Shift + R for a running slide, Q and E to toggle curl, Tab to switch players or cycle takers, and B to reset practice. In `defaults`, `dribble` and `tackle` can use separate keys or the same physical key or mouse button. Assign both to Space, for example, to dribble while in possession and tackle or slide on defense. The existing sprint and slide cooldown rules still apply. All other physical bindings must remain unique. Saved controls take priority until reset.

### Restarts and penalties

Search for `restarts: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `pause` | 1.05 | Whistle to placement for a foul or offside, in seconds |
| `freeTime` | 25 | Direct and indirect free-kick deadline, including taker selection. The AI acts on expiry. |
| `outPause` | 5 | Seconds before a throw-in, corner, goal kick or out-of-play practice reset |
| `extraPause` | 5 | Seconds before each extra-time half |
| `cornerInset` | 0.55 | Corner distance from each boundary (m) |
| `wallRange` | 35 | Set up a wall within this distance of goal (m) |
| `wallPlayers` | 3 | Maximum number of defenders in the wall |
| `wallSpacing` | 0.78 | Spacing between defenders (m) |
| `wallDistance` | 9.2 | Wall distance from ball (m) |
| `clearance` | 9.15 | Opponent clearance for kicks (m) |
| `throwClearance` | 2.1 | Opponent clearance for throws (m) |
| `playerTime` | 10 | Time for human corners, throw-ins and penalties |
| `aiTime` | 1.12 | CPU restart delay. An AI free kick can happen before the deadline. |
| `penaltyWait` | 1.95 | CPU penalty delay |
| `penaltyJitter` | 0.74 | Random extra CPU penalty delay |
| `throwHeight` | 2.02 | Throw release height (m) |
| `throwRange` | 22 | Base throw range (m) |
| `throwMin` | 16 | Lower bound on throw range (m) |
| `throwMax` | 32 | Upper bound on throw range (m) |
| `longThrow` | 1.16 | Base flight time on a long throw |
| `shortThrow` | 0.78 | Base flight time on a short throw |
| `crossSpin` | 0.55 | Spin multiplier on a corner |
| `crossLimit` | 48 | Corner speed ceiling (m/s) |
| `shootRange` | 30 | CPU direct free kick range (m) |
| `shotSpeed` | 24 | CPU set piece base speed (m/s) |
| `shotSpread` | 5 | CPU extra random speed (m/s) |
| `shotLimit` | 38 | CPU set piece speed ceiling before shot multiplier (m/s) |
| `penaltyRead` | 0.56 | Base chance of reading the correct side in 1v1, 3v3 and 5v5. Goalkeeping skill and difficulty adjust the result, limited to 25–88%. |
| `penaltyReaction` | 0.54 | Reaction delay multiplier |
| `penaltyDive` | 8.4 | Dive speed during a penalty (m/s) |
| `penaltyShuffle` | 3.9 | Lateral penalty movement speed (m/s) |
| `penaltyDiverReach` | 1.39 | Specialty dive reach (m) |
| `penaltyDiveReach` | 1.21 | Regular dive reach (m) |
| `penaltyReach` | 0.74 | Standing reach (m) |
| `penaltyDiveHeight` | 2.48 | Dive height (m) |
| `penaltyHeight` | 2.04 | Standing save height (m) |

### Practice and goalkeeper drills

Search for `training: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `attackDepth` | 19 | Attacking drill center from goal (m) |
| `defenseDepth` | 18 | Defensive drill center from goal (m) |
| `strikerWidth` | 5.9 | Maximum keeper drill lateral spawn offset (m) |
| `strikerDepth` | 14.2 | Keeper drill base shooting distance (m) |
| `depthVariation` | 2.7 | Variation in shooting distance (m) |
| `windup` | 1.14 | Base preparation delay |
| `reaction` | 0.65 | Contribution from CPU reaction time |
| `plant` | 0.56 | Duration of visible preparation |
| `aimAway` | 0.74 | Chance of targeting the open side of goal |
| `range` | 20 | Maximum depth for a drill shot (m) |
| `speed` | 17.5 | Base drill shot velocity (m/s) |
| `difficultySpeed` | 2.7 | Added speed per difficulty level (m/s) |
| `spread` | 3.5 | Random additional shot speed (m/s) |
| `saveReset` | 0.92 | Wait after keeper possession |
| `goalReset` | 1.45 | Wait after a practice goal |
| `parryReset` | 0.86 | Wait after a parry |
| `slowReset` | 0.71 | Wait before resetting a stalled drill |

### Camera, aiming and zoom

Search for `camera: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `duelMax` | 18 | Maximum zoom distance for 1v1 (m) |
| `threeMax` | 21 | Maximum for 3v3 (m) |
| `fiveMax` | 24 | Maximum for 5v5 (m) |
| `elevenMax` | 29 | Maximum for 11v11 (m) |
| `duelStart` | 8.2 | Initial duel zoom (m) |
| `smallStart` | 9.75 | Initial 3v3 and 5v5 zoom (m) |
| `elevenStart` | 12.5 | Initial full pitch zoom (m) |
| `minZoom` | 4.7 | Closest distance on the zoom slider (m) |
| `scroll` | 0.00235 | Scroll sensitivity |
| `zoomNotice` | 1.25 | Zoom label visibility time |
| `elevation` | 0.475 | Resting elevation and neutral aim |
| `penaltyElevation` | 0.501 | Initial elevation for the penalty taker |
| `fineAim` | 0.46 | Mouse sensitivity multiplier in fine aim |
| `yaw` | 0.0034 | Horizontal mouse rotation per pixel |
| `pitch` | 0.00125 | Vertical mouse rotation per pixel |
| `recenter` | 4 | Maximum recenter yaw speed (rad/s) |
| `cutDistance` | 4 | Instant camera switch above this distance (m) |
| `followRate` | 10 | Camera follow response |
| `followSpeed` | 12 | Maximum follow speed (m/s) |
| `zoomRate` | 8 | Zoom smoothing response |
| `wideStart` | 12 | Start of wide-angle framing (m) |
| `boundary` | 12 | Edge framing distance (m) |
| `wideElevation` | 0.52 | Base angle at full zoom |
| `edgeElevation` | 0.16 | Extra angle at field edges |
| `neutralLift` | 0.167 | Neutral shot lift and near camera framing |
| `widthFocus` | 0.92 | Focal length relative to screen width |
| `heightFocus` | 1.15 | Focal length relative to screen height |
| `liftSensitivity` | 1.67 | Aim elevation to shot lift gain |
| `minLift` | 0.004 | Minimum aimed lift |
| `maxLift` | 0.62 | Maximum aimed lift |

### Touches, feedback and effects

Search for `feedback: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `airLock` | 0.58 | Pickup delay after an air pass |
| `kickLock` | 0.21 | Normal pickup delay after a kick |
| `kickPose` | 0.33 | Strike animation timer |
| `followThrough` | 0.72 | Running velocity kept after a kick |
| `heavyThreshold` | 7 | Incoming pace requiring first touch control (m/s) |
| `touchTime` | 0.24 | First touch recovery duration |
| `touchKick` | 0.68 | Heavy touch knock distance factor |
| `protection` | 0.37 | Base protection when gaining possession |
| `velvet` | 0.15 | Extra protection with Velvet |
| `timingDisplay` | 0.82 | Kick feedback display duration |
| `timedBurst` | 25 | Particle count for a timed strike |
| `regularBurst` | 9 | Particle count for a regular strike |
| `goalBurst` | 52 | Particle count for a goal |
| `particleLife` | 0.12 | Minimum particle lifespan |
| `lifeSpread` | 0.36 | Random extra particle lifespan |
| `trailSpeed` | 9 | Speed needed for a shot trail (m/s) |
| `trailTime` | 1.65 | Time to emit the trail |
| `flowTrail` | 0.29 | Trail lifetime on a timed shot or rainbow |
| `normalTrail` | 0.185 | Regular trail lifetime |

### Additional sound levels

Search for `audio: {` in the settings file.

| Key | Default | What it changes |
| --- | ---: | --- |
| `dribble` | 0.065 | Dribble tone peak gain |
| `tackle` | 0.25 | Tackle tone peak gain |
| `pass` | 0.28 | Pass tone peak gain |
| `passNoise` | 0.27 | Pass impact noise peak gain |
| `charge` | 0.047 | Charge tone peak gain |
| `ready` | 0.07 | Ready tone peak gain |
| `power` | 0.58 | Power shot bass peak gain |
| `shot` | 0.45 | Regular shot bass peak gain |
| `timed` | 0.48 | Timed shot bass peak gain |
| `clickVolume` | 0.045 | Tap sound peak gain |
| `tackleNoise` | 0.4 | Tackle sound noise peak gain |
| `goalNoise` | 0.42 | Goal sound noise peak gain |
| `goalVolume` | 0.103 | Gain per goal chord note |

[Return to the numeric reference](#numeric-reference) · [Game and controls](README.md) · [Hosting](README-Hosting.md)
