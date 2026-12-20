# STRIKEFLOW v35

## Guides

| File | Where to start |
| --- | --- |
| [README.md](#start-here) | Play, controls, roster management, match rules and [source files](#edit-the-game). |
| [README-Tuning.md](README-Tuning.md) | Edit gameplay, AI, camera and audio. Includes examples, a searchable reference and instructions for restoring defaults. |
| [README-Hosting.md](README-Hosting.md) | Host an online match from VS Code, connect a guest and troubleshoot the relay. |
| [README-Draft.md](README-Draft.md) | Draft setup for every connection, bidding rules and tests. |

## Multiplayer Draft in v35

Choose **Multiplayer → Draft · 11v11** to auction players from the host’s saved roster. Both players use v35. Choose a connection and set $100 or $200 per team with a maximum of 11–15 players. Same Wi-Fi, Internet direct and Two windows use invite and reply codes without the Python helper. Internet relay uses the bundled helper. Open **How to draft** for a worked example. The turn indicator tells you who acts next. The price preview shows your remaining cash if your bid wins. Open **Picks** during the auction or **Draft recap** in the lineup editor to review where the money went. See [README-Draft.md](README-Draft.md) for instructions, a give-bid example and two-window testing.

## Previous changes in v32

**Choose your kicker before you charge the shot or pass.** When your team has a direct or indirect free kick, a penalty or a shootout kick, the panel lists available outfielders with their shot strength, technique and finesse. Press **1–9** or **0** for the tenth slot, or tap **F** to cycle. These are lineup slots, separate from shirt numbers. Number keys already bound to another action keep their assignment. If you remap Switch, use its new key to cycle. The ten-second clock keeps running while you choose.

**Shootout order is tracked separately for each side.** A goal, a save or a miss uses up the taker's turn. Letting the timer run out also commits the selected player. A player marked **USED** cannot kick again until every outfielder on that team has taken a turn. This carries into sudden death. The last taker cannot immediately start the next rotation. In 1v1 your only outfielder takes every kick. Both teams follow the same rules online and offline.

**Goalkeepers** are excluded from the gold switch marker, **F** selection and assisted pass targeting. In 11v11, **G** still selects your keeper and you can distribute after a save.

**All 19 hairstyles** have updated shapes at four distances. Check the front and back in the player editor with your hair color, highlights and accessories.

**Ratings over 100** use `TUNE.ratings.over100Percent` in **dist/tuning.js**. The default `40` gives each extra point 40% of a normal point's effect. See [rating scaling](README-Tuning.md#rating-scaling-above-100) for examples and rebuild instructions.

## CPU defense

**CPU defenders now choose when to tackle based on their position and Defense.** This applies to opponents and AI teammates in solo and multiplayer. A controlled player keeps the original manual tackle controls, reach, recovery and foul rules.

| Assigned position | How the CPU defends |
| --- | --- |
| CB, LB, RB, CDM | Step in most often when the ball is reachable. |
| CM, LM, RM | Track the carrier and wait for a clearer opening. |
| CAM, LW, RW, ST | Usually screen the route to goal. A high Defense rating still helps them win the ball. |

Higher Defense makes a CPU player more willing to challenge and more likely to get a clean touch. A slide from directly behind a shielding runner is blocked. Watch for the defender to run around your shoulder instead. If a teammate has already committed, the next CPU player gives them space. Tight touches protect the ball, while a heavy touch or a long sprint gives the defender an opening.

**Adjust the balance** in [README-Tuning.md](README-Tuning.md#cpu-tackle-decisions). The settings apply to the host simulation. Use v35 on both computers.

## Starting lineup editor

Open **Play match** and click any starting position to edit the whole team in one window. The same tools work for your CPU opponent and for both teams online.

- **Pick several players.** Select a position on the pitch, then a name. Filling an empty spot advances to the next opening when there are unused players. Replacing a starter keeps that spot selected.
- **Move or swap.** Drag a starter onto another position, or select a starter, press **Move / Swap** and choose the destination. Two occupied spots trade players. **Undo** reverses a pick, swap, formation change or **Best fit**.
- **Try a formation in 11v11.** Changing formation inside the editor keeps your goalkeeper and rearranges the same outfield players by role, side and position fit. The highlighted player follows the move. **Best fit** can instead choose a new team from the roster.
- **Save once in solo play.** **Apply lineup** saves all changes to the final formation, replacing any lineup already saved for that formation. Other formations keep their saved teams. **Cancel** or Escape discards the draft. To load a different saved lineup, use the formation menu on the match setup screen. In 1v1, selecting a player still takes one click.
- **Play online.** Both players should use v35. Red confirms with **Ready** and can choose **Edit lineup** before kickoff. After a change Red must confirm again. Blue can keep editing until **Kick off**. Online picks stay in the room and leave solo saves untouched.

## Tuning the game

[dist/tuning.js](dist/tuning.js) now holds 595 numeric settings across 26 sections, plus the shooting controls, pitch tables, formations, AI difficulty, player presets and key bindings. Start with the [tuning guide](README-Tuning.md) and its [quick settings](README-Tuning.md#quick-settings).

Save the source file, run `python .\build.py` in the extracted game folder, then reopen **Play-Strikeflow.html**. The packaged game is already built. Both online players should use the same rebuilt copy.

## Dual monitors

Click the pitch to capture your mouse if prompted. The first click only captures the mouse. Press Esc to pause and release it, then click Resume to recapture. If blocked, allow mouse lock or open Play-Strikeflow.html directly in Chrome or Edge. Play unlocked permits the cursor to leave the game until you pause and resume.

## Start here

Extract the ZIP and double-click **Play-Strikeflow.html**. Use a current desktop browser with a keyboard and mouse. Solo matches, training and same-network play need no installer. For separate networks see **Internet relay** below.

**Keep your old players.** Open the game where your players appear and select **My players → Export**. In v35, choose **My players → Import** and open that export if your roster hasn't carried over. Save a backup before moving the game, switching browser profiles or clearing site data. Each game address or extracted file may have separate browser storage.

## Open-play shooting in v35

CPU players look for a shot earlier when they have room. They check both corners before a longer attempt. If both lanes are blocked, they can advance or look for a pass. The usual close-range finishing logic still applies.

At 50 Shot strength on Balanced, the team AI looks for openings up to 23 metres from goal. Attacking adds 2.5 metres and Defending subtracts 2.5 metres. Stronger shooters can try from a little farther out. The smaller goal in 1v1 uses a separate 10-metre range.

To adjust those distances, edit `AI_SHOT_RANGE` and `AI_DUEL_SHOT_RANGE` near the top of **dist/tuning.js**. Rebuild with `python .\build.py` and refresh the game.

To practise goalkeeping, choose **Training → Play GK**. The extra badge on the main menu has been removed.

## Goalkeeper changes in v24

- Keepers move up with their team to offer a back pass and retreat when possession changes. They shuffle toward the near post for wide attacks and close down central breakaways when a defender cannot cover.
- On a through ball, the keeper checks the ball’s height, nearby defenders and the nearest opponent before coming out. A **Sweeper keeper** starts higher and can claim balls farther from goal. For a lob, the keeper backpedals toward the line. Press **G** to take control yourself.
- Elite keepers react later and cover less ground than in v23. Elite outfield settings and the Pro goalkeeper settings are unchanged. The same positioning logic runs on both teams.

In two automated shot sets at 50 Goalkeeping, Pro saved 1,394 of 2,408 on-target shots and Elite saved 1,776. That is **27.4% more saves** for Elite. Results depend on keeper ratings, traits, shot selection and pressure. The simulation resolves each attempt through movement and ball contact.

To tune the keeper yourself, search for **LEVELS** in **dist/tuning.js**. Under Elite, `save` is the base delay in seconds, `keeper` sets lateral speed in m/s and `reach` affects glove coverage. The positioning code is in `keeperShape`, `keeperClaim` and `keeper`. Rebuild after editing with `python .\build.py`.

## Tune shooting in VS Code

Hold **left mouse** to shoot. Release in green for full accuracy. Release in the **gold band** to send the ball down the same path **15% faster**. If a green shot takes 1.15 seconds to reach the goal, the matching gold shot takes 1.00 second. Its height, bend, bounce point and roll stay the same until contact. Keepers and defenders have less time to reach it. Deflections and new touches end the bonus. The gold bonus applies only to human shots.

The player editor shows both timing windows beside **TEC**. The match uses the TEC rating after any position adjustment. With the default settings, the timing marker reaches the middle of gold after 740 ms.

| TEC | Gold window | Hold time |
|---:|---:|---:|
| 0 | 40 ms | 720–760 ms |
| 50 | 60 ms | 710–770 ms |
| 100 | 80 ms | 700–780 ms |
| 150 | 100 ms | 690–790 ms |
| 200 | 120 ms | 680–800 ms |

Open **dist/tuning.js** in VS Code and change the numbers near the top.

```js
const SHOT_SPEED_MULTIPLIER = 1.10;
const SHOT_WINDOW_BONUS_MS = 40;
const PERFECT_SHOT_WINDOW_MS = 60;
const PERFECT_SHOT_BONUS_PERCENT = 15;
const PERFECT_SHOT_TEC_MS_PER_50 = 20;
```

- **Speed** scales normal, curved and power shots, including CPU shots. Use `1.00` for v20 speed, `1.10` for 10% faster or `1.20` for 20% faster. At 50 Shot strength, the default flat power shot limit rises from 38 to 41.8 m/s. Actual pace depends on aim, movement, charge and traits. Pass speeds stay the same.
- **Timing** adds milliseconds to the end of the green zone. At 50 TEC, 40 extends the release window from 620–820 ms to 620–860 ms. Set it to `0` for v20 timing. The start of the green zone stays the same.
- **Gold width** sets the duration in milliseconds at 50 TEC. The band stays centered inside green. It can use up to 80% of the green window.
- **Gold speed bonus** applies only to the ball's travel time. Use `15` for +15% speed or `25` for +25%. The trajectory preview stays fixed as the marker crosses from green into gold. Shot strength, curl and lift keep their green values.
- **TEC scaling** adds `PERFECT_SHOT_TEC_MS_PER_50` milliseconds for each 50 TEC above 50 and subtracts proportionally below 50. Set it to `0` for a fixed gold width.
- **Disable** the gold band and bonus by setting either `PERFECT_SHOT_WINDOW_MS` or `PERFECT_SHOT_BONUS_PERCENT` to `0`.
- To buff only one player, leave the global settings alone and edit **My players → Stats → Shot strength** or **TEC**.

Save the file, then run this in the VS Code PowerShell terminal from the folder containing **build.py**.

```powershell
python .\build.py
```

Reopen or refresh **Play-Strikeflow.html**. For multiplayer, give both players the same rebuilt HTML so the aim preview matches the host simulation. The guest meter runs locally. The host measures the time between button presses and releases, so uneven network delay can affect very close calls. For quick testing you can open **dist/index.html** and reload it after saving the source. A different file address may have separate roster storage.

## Playing a through ball

1. Point at a teammate. The cyan ring and the name on the lower right identify the target. Hold **right mouse** to lock that player. Moving the mouse now moves the destination, so you can look down a lane and lead a runner without switching targets.
2. Push the mouse forward to pass farther up the screen. Pull back to shorten the pass or move sideways to split defenders. The dotted line connects the runner to the target. **Lead** shows the added distance beyond their predicted run. **Pass** shows the total distance from the ball.
3. Tap for a ground ball or hold for 0.30 seconds to loft it. While locked, **scroll down** to keep it on the ground for as long as you need to aim, or **scroll up** for an immediate loft. **Q/E** add curl and **X** selects a straight pass.
4. Release to play the ball. The mouse returns to camera control and the wheel returns to zoom. Corners and throw-ins keep their dedicated controls. Without a teammate in range, aim a pass into space as before.

The shaded circle shows the possible error around the requested point in metres. It turns amber above a 2.5 m radius. An ordinary runner and a nearby second option both attack a pass that splits their zones. A player flagged offside stays out of the play. A tackle, interception, bad first touch or an early boundary crossing can still interrupt a perfect pass.

**Passing** controls pace and range and helps reduce scatter. **Pass accuracy** and **Vision** tighten the circle and allow longer leads. Older players start with their Passing rating in the new accuracy slot. When both adjusted accuracy and vision reach 200, there is no random miss. Position penalties apply before the game calculates the circle. For the same 10.4 m lead in our test, setting all three ratings to 50, 100 and 200 gave radii of 1.92 m, 0.89 m and 0 m.

## Gameplay and multiplayer

- **Multiplayer** offers Rookie, Pro and Elite. Blue selects the starting difficulty. Either player can change it during team selection. Both teams use the same setting. Changing the time or difficulty resets Ready. Both players should open v35.
- **Goalkeeping** has a stronger effect on reaction delay, reading a bend, lateral movement, glove coverage and handling. Average Pro keepers react later and cover less ground. Press **G** for manual control in 11v11.
- **Shots** gain more speed from Shot strength. Aim low for a faster, straighter drive. Loft trades speed for height. The ball keeps moving forward as gravity brings it down. Extra distance-based braking applies only while rolling.
- **Defense** affects challenges that make late contact with the carrier’s legs. Each challenge gets one foul check. The probability is `(1 − Defense / 200)²` after position adjustments. At 50 it is 56.25%, at 100 it is 25%, at 150 it is 6.25% and at 200 it is zero. Clean tackles and misses never trigger the check. Avoiding a whistle does not automatically win the ball.
- **Golden Defense** completely removes foul calls on that player’s challenges. **Poacher** increases speed by 5% when a player runs toward a led pass for them, including a shared run. The boost ends when the ball reaches the target, possession changes or the runner is exhausted.

## Training in v35

Open **Training**, choose a pitch size and select the **GK** card before you start. Search by name, number, position or trait. Choose **Use Average Joe** for 50 in every stat. The card shows the adjusted Goalkeeping rating after position penalties. A keeper cannot also take an outfield slot on the same side. Your saved keeper follows you across drills and sizes. This choice is stored separately from your starting lineups.

| Drill | Who is in goal | What to practice |
| --- | --- | --- |
| Free play | Opposing CPU keeper | Shoot, follow rebounds or combine with your teammates. Pick 1v1 to work alone against the keeper. Smaller pitches start you closer to the narrower goal. |
| Dribble 1v1 | Opposing CPU keeper | Beat the defender, then finish. Choose the defender on the CPU tab. |
| Tackle 1v1 | Your CPU keeper | Close down the striker with cover behind you. |
| Play GK | You | Pick the keeper and CPU striker separately. Move to start. Read the striker's windup, move with **A/D** and tap **Space** to dive. Shots repeat from different angles. Rookie gives you more time. |

Press **R** for another attempt without clearing the session totals. **Pause → Restart** clears the totals. In Play GK the purple meter shows when you can dive again. In the other drills, **Open goal** temporarily removes the keeper without deleting your choice. The counters track shot attempts, keeper stops and goals separately. A keeper can stop a dribble or collect a pass without a shot being taken.

## Visuals and gameplay in v35

- Open **My players**, drag the preview left or right to rotate the player and click **Close-up** for a closer look. The rotation buttons still work. Use **Style** to try the 19 hairstyles, accessories, skin tones and boots.
- The editor and matches share 3D meshes. A 13-bone rig bends the knees, moves the feet, turns the head and rolls the hips through a keeper dive. Team kits wrap around the torso and carry the player's name and number.
- The pitch and stadium retain the fixed sky color. Matches use WebGL 2 for the players when available. If acceleration is unavailable or stalls, the game draws the same models in software with simpler geometry at distance. For a demanding 11v11 match, try **Controls → Graphics → Performance**.
- Keepers position themselves between the posts and the ball, predict its flight after their reaction delay and commit to dives. Difficult saves can leave a rebound. A striker in Play GK chooses a target before contact.
- Outfield players read passing lanes, look for a supporting pass under pressure and estimate when a high or curling ball will drop into reach. A hard pass pushes farther away from a less skilled receiver. Sharp changes of direction take a moment to brake. Post and crossbar rebounds depend on the angle of contact.
- Your existing v19 through v34 roster JSON can be imported. Keep your populated master file separate from the roster in this ZIP. Use v35 and a fresh invitation on both sides so the new settings match.

## Match rules in v35

### Playing the line

Aim at a teammate and hold **right mouse** to see the offside line. An amber ring warns you that the selected receiver is beyond it. The exact decision is made at release. A runner who is level then can race past the defense while the ball travels.

- Any overlap keeps the attacker onside. The engine compares the attacker's trailing edge with the second-last opponent's leading edge, usually the last outfielder with the keeper behind them. Each body uses its 34 cm collision radius plus up to 16 cm of stride along the pitch. A player must also be wholly beyond halfway and the ball.
- A flagged player must become involved for the whistle to sound. That includes touching the ball, attempting a first-time strike in reach or actively challenging an opponent for a playable ball. A rebound from the post or an involuntary block preserves the call. A new controlled possession resets it.
- A player receiving directly from a throw-in, corner or goal kick is exempt. The next pass is checked normally. Training and 1v1 skip offside.
- Off-ball movement and Positioning affect when AI runners hold, break or check back. Vision, Passing, Field vision, Quick release and Perfect pass help a passer find the window and lead the run. Interception, Positioning, Defensive wall and Anchor affect how defenders anticipate a run or hold the line. The referee uses identical thresholds for everyone.

### Restarts

The clock pauses during the whistle and setup. Aim with the mouse. The camera lines up once, then you can turn it. During the ten-second countdown the game gives you the taker, even with player lock on. Control returns to a locked player after the play. If you leave a restart idle, the AI takes it. AI keepers take goal kicks automatically in the three smaller formats.

| Decision | What to do |
| --- | --- |
| Throw-in | The team that touched the ball last concedes the throw. Tap **right mouse** for a short overhead throw or hold at least 0.3 seconds for a higher, longer throw into space. Aim at a teammate for assisted distance. |
| Corner | A defender who puts the ball over their own end line concedes a corner. Tap **right mouse** to play short, hold to cross, or use **left mouse** to shoot. A lofted corner has the extra reach needed to cross the large pitch. |
| Direct free kick | A tackle through the carrier's legs before reaching the ball can draw a foul. Pass with **right mouse** or hold and release **left mouse** to shoot. Use your normal curve, power and timing controls around the wall. |
| Indirect free kick | Offside and a second touch by a restart taker give the other team an indirect kick. Pass to a teammate. A throw or indirect kick entering the opposing net untouched gives a goal kick. In 1v1 you may recover your own restart. |
| Penalty | A foul inside the defending box gives a penalty. Aim, hold **left mouse** and release in the green zone. In 11v11, use **A/D** to move along the goal line and **Space** to dive once toward that side. In smaller matches your AI keeper defends the penalty. |

These are the default controls. The prompts follow your bindings. The game models ball-first versus body-first tackles and does not issue cards.

### Breaking a tie

Tied at full time? Both teams play two extra halves, each one-sixth of the original match. A three-minute game adds two 30-second halves. If still tied, each team takes up to five penalties, alternating Blue and Red. The shootout ends as soon as the trailing team cannot catch up. At five each, a tie continues in paired sudden death. A save or miss ends that attempt. The scoreboard and results screen keep the shootout tally separate.

## Choose your CPU opponent

1. If you have a saved roster JSON file, open **My players → Import** once. The game reads both master files and player exports. Keep your existing master file separate from the roster bundled with this game.
2. Open **Play match** and choose a size. Under **Your team**, set your starters and tactics. Select **CPU team** to switch to the opponent’s red lineup. Each counter shows how many roles have a custom player.
3. Choose a role and search by name, shirt number, position or trait. The pitch highlights your selection. Fill several spots or swap two starters in the same window. Select **Apply lineup** to keep a partial or complete team. **Cancel** discards your changes. A 1v1 pick is saved immediately.
4. For an automatic opponent, click **Best fit** on the CPU side before making manual changes. It rebuilds the CPU lineup from players outside your current starting team. If all saved players already start for you, you can still pick them manually for the CPU. The same player can play once on each side.
5. Use **Clear** to reset just the displayed side. Empty roles get a replacement with 50 in each rating. Select **Kick off** from either side. You always control Blue.

Both teams keep separate lineups for each size and 11v11 formation in this browser. Restart keeps the same matchup. Your selected difficulty controls the AI, and assigned players use their own ratings, position adjustments, traits and equipped moves. For 1v1 training, **Dribble** and **Tackle** share a separate opponent slot. Free play has no outfield opponents. Each drill has its own keeper controls as described above.

To move saved lineups between computers, use **My players → Export** and then **Import** into an empty local roster. Importing into a populated roster only adds unused player numbers and preserves the destination’s lineups.

## Build and select your team

- Open **My players → Browse roster** to browse up to 99 saved players. Use the wheel or search by name, trait, role or shirt number. Type `#5` for an exact number. Filter by main or secondary position and sort by overall, name or number. The two speeds in each row are off-ball and on-ball ratings, in that order.
- In **Play match**, click a starting position. In **Multiplayer**, Blue and Red each see their own formation from their attacking perspective. Choose a formation in 11v11 or use the fixed shape in smaller matches. Click a position to highlight the exact spot, including when several players share a role.
- Select a name to fill the highlighted spot. **Best fit** sorts main positions first, followed by players with Adaptability, secondary positions and other positions. It shows each candidate’s adjusted overall. Selecting another starter swaps the two slots. **Use Average Joe** clears the spot to a replacement rated 50 in every stat.
- Older rosters inherit the saved Speed rating for Speed with ball. At equal ratings, dribbling costs 5% of your pace. Now you can change either rating independently. A new overall score includes both ratings. Importing an older roster preserves its ratings. The new tuning sets the running speeds.

## Goalkeepers in v35

The goal openings are now 4.4 × 2.15 m in 1v1, 6.2 × 2.47 m in 3v3, 7 × 2.62 m in 5v5 and 8 × 2.62 m in 11v11. The small marked goal area is about 10% wider and deeper. The penalty area and pitch dimensions are unchanged.

- In 1v1, 3v3 and 5v5 you stay on an outfielder after a save and during a goal kick. Move into space for the outlet. You can aim an unassisted back pass at the keeper. During a penalty the defending camera follows the AI keeper.
- In 11v11, Auto gives you the keeper on a save or goal kick. Point the camera at a teammate. Check their name and distance under the score and the cyan ring at their feet. The gold chevron is for switching.
- Tap **right mouse** for a ground pass or hold for at least 0.3 seconds to loft it. **Q/E** apply curl. In straight mode **X**, the ball follows your aim. Use **left mouse** to clear. Auto follows your pass back into the field.
- Solo play gives you time to aim. In multiplayer, a 10-second countdown ends with a pass using the current aim. Use v35 on both computers. Use the included host helper and a new invite.
- In 11v11, **G** switches between the goalkeeper and an outfielder. Use **WASD** inside the penalty area. Tap **Space** to dive toward your movement side or toward the ball if standing still. The keeper catches balls within reach.
- **L** keeps you on the selected player. If locked to an outfielder, the AI handles saves and distribution. If locked to the keeper, you stay in goal after the pass. Open **Controls** to remap the keys.

## Playing v35

- Tap **Q** or **E** for left or right curl. Tap the same key again for a normal kick. The choice lasts across possessions and restarts in this match. **X** switches to straight power shots and line passes. Switching back restores the selected curl.
- Aim at an outfield teammate. **F** takes control of the player with a small gold chevron beneath their name. The cyan ring still indicates the assisted pass target. Turn the camera if nobody is highlighted. You can switch before kickoff, while attacking or while defending.
- **L** locks you to your current player during passes, turnovers and goals. Set pieces temporarily give you the taker or, in 11v11, the defending keeper. **F** moves the lock deliberately. In 11v11 you can also use **G**. Tap **L** again to restore automatic switching. When a teammate has the ball, tap **right mouse** to request a pass. The AI can decline a blocked or distant pass.
- For a slide tackle, move and press **Shift + Space**. The wait between slides is 3.4 to 4.2 seconds depending on stamina. **Quick Slide** cuts that to 1.7 to 2.1 seconds. Each slide still costs 15% stamina. Release Shift to poke after the shorter 1.18-second recovery. The HUD displays the recovery time for the selected action.
- Remap any of these keys in **Controls**. All new actions work on either multiplayer team. For the same menus on both computers, open the v35 HTML on each. The Windows helper now lets Cloudflare choose its connection protocol. See **README-Hosting.md** for the terminal commands.

## Keep one master roster

The supplied **Master-Roster.json** contains 57 saved players. Copy it to a permanent folder before linking, so extracting another build won't overwrite it. Your normal **Save to roster** also keeps a local copy under `strikeflow-players-v1` in your browser's local storage.

1. Open **My players → Master JSON → Link JSON file**. Select your copy of **Master-Roster.json** and allow edits. Desktop Chrome and Edge support this workflow. Link the file again after reopening or reloading the game.
2. To add one saved player, choose the name under **Saved local player** and click **Add / update player**. To bring in every missing number at once, use **Merge all into master**. Bulk merge skips numbers already in the file.
3. Leave **Also write to this file when I save a player** checked. From now on, **Save to roster** also updates the linked file during this session. The editor confirms writes and warns about conflicts. Wait for confirmation before closing the tab.
4. On another device, transfer your latest JSON privately. Open it in **Master JSON** and choose **Copy master to local**. This adds missing players to that browser. Before hosting, check that your local list contains the players you want to share.

A shirt number identifies one player. Single-player updates require the same name and number. A new number adds an entry. Renaming a player at an occupied number will be skipped. Deleting a local player leaves the master intact. If another editor changes the file, reopen the latest copy before merging. Keep one writer open at a time. The master tracks players. Use **Export** to back up your saved lineups too.

If file linking is unavailable, **Open in download mode** reads your master and downloads a new copy after each change. Keep the newest copy and reopen it next session. **Download new master** starts a fresh file containing all your saved local players. Neither option makes a cloud account or synchronizes devices in the background.

## Match length and graphics

- **Play match → Match length** offers 1 through 10 minutes, then 12, 15, 20, 25, 30, 45, 60 and 90 minutes. The default is three minutes. All sizes including 1v1 use the clock. A shot already in flight can finish at the whistle. Training stays untimed.
- In **Multiplayer**, Blue sets the starting length. Both players can change it during lineup selection. Changing it cancels any previous Ready confirmation. Red confirms the displayed length with **Ready** and Blue starts with **Kick off**.
- **Controls → Graphics** defaults to **Auto**. Sustained slow frames reduce rendering resolution and distant detail. Select **Performance** to start in that mode, especially on laptops and in 11v11. **High detail** keeps full player detail. Each device can choose independently.
- Guest movement is smoothed between updates. When the network backs up, the game skips stale position updates and keeps input events. Network delay can still cause late reactions.

## Play with a friend

Use the same v35 build and settings on both computers. For Internet relay, Classic uses HOST18 and NET18. [Draft](README-Draft.md) uses HOST18 and NET33. Same Wi-Fi, Internet direct and Two windows each use an invite and reply for either mode. Use a fresh invite from this release. The guest only needs **Play-Strikeflow.html**. Use one computer per person and keep both games in the foreground. Choose one connection method, then complete **Verify and play** below.

### Classic internet relay for different networks

Use this when a direct invitation fails across routers. This option uses a temporary Cloudflare Quick Tunnel. Only the host runs the helper. No port forwarding is needed.

1. **Host setup, once.** Install [Python 3.10 or later](https://www.python.org/downloads/) and [cloudflared](https://developers.cloudflare.com/tunnel/downloads/). On Windows use `winget install --id Cloudflare.cloudflared --exact` for cloudflared. On macOS use `brew install cloudflared` if you have Homebrew. Reopen the terminal after installation.
2. **Host, each match.** Double-click **Host-Internet.cmd** in the extracted folder on Windows. On macOS or Linux, open that folder in a terminal and run `python3 -I relay/host.py`. Keep the terminal open. A private line beginning with **HOST18** should appear. Never send anyone this line or a screenshot of the terminal.
3. Open **Play-Strikeflow.html → Multiplayer → Internet relay**. Pick team size and time, paste the entire **HOST18** line into **Private host key** and select **Create invite**. Send only the game's **NET18** invitation privately to your friend. Anyone holding it may attempt to take the guest seat. Pair within 10 minutes of starting the helper.
4. **Guest.** Paste the full **NET18** invitation into **Multiplayer → Invite code** and click **Join with code**. The game selects the relay automatically. There's no reply code on this route.
5. Compare the security code as described below. Leave the helper running until the match ends. Press Ctrl+C to close it. A disconnect closes the room. Start a fresh helper for each match. Sessions are capped at three hours after pairing.

**What gets shared.** The helper binds to a random loopback port and publishes a temporary WebSocket endpoint for this match. It serves no game files or directories. Cloudflare handles the tunnel and can see network metadata and connection tickets. The game encrypts the roster and gameplay messages before sending them. The invitation carries the encryption secret, so keep it private. Quick Tunnels are intended for testing and may be unavailable or interrupted. Use direct play or your own TURN service if needed.

**Troubleshooting.** If the helper cannot start, check `cloudflared --version` and your Python version. Existing cloudflared configuration can interfere with Quick Tunnels. See [Cloudflare's Quick Tunnel notes](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). If pairing fails, use the standalone game on both devices, check that the host window stayed open and create a fresh room. Keep your firewall enabled.

### Direct play and same-computer testing

- **Same Wi-Fi · direct** uses WebRTC with no outside matchmaking service.
- **Internet direct** gathers possible routes through Google STUN. Some routers still need a relay. You can expand **Optional TURN relay for this device** and enter your own secure TURN URL, temporary username and password before creating or joining. A typical URL looks like `turns:relay.example.com:443?transport=tcp`. The game keeps credentials out of invitation codes and saved preferences. Direct play may reveal IP addresses to peers and the selected network services.
- **Two windows** is for testing in two visible windows of the same browser profile at the same game address. The keyboard and mouse follow the focused window.

For these three options, Blue selects **Create invite → Copy code** and sends the code privately. Red enters it in **Multiplayer** and selects **Join with code**. Red sends the reply code back to Blue, who pastes it and selects **Connect**. Use the full codes within ten minutes. Open **tests/webrtc.html** for a local diagnostic if needed. A successful local check cannot guarantee a route between different networks.

### Verify and play

1. Compare all three groups of the security code by voice or another trusted channel. If any differ, both players should close the room. When they match, Blue checks the confirmation box and selects **Approve & share roster**.
2. Approval shares all saved local players including names, numbers, appearances, stats, moves and traits. Avoid personal information. The guest game holds them in memory and has no write access to the host's file. A recipient can still keep a copy.
3. Each team chooses from the host's roster. Each player can appear once per team. Empty slots get teammates with all ratings at 50. In 11v11 each side chooses a formation. In 3v3, 5v5 and 11v11 each side can also set its own mentality and change it during play with **T**. Both teams use the AI difficulty shown in the lobby.
4. Confirm the match length and AI difficulty. Red clicks **Ready** and Blue clicks **Kick off**. Red can choose **Edit lineup** before kickoff and then confirm again. The green stripe on the scoreboard marks your side. Move with WASD. Click the pitch for mouse capture if needed. Escape pauses both sides. Each player who paused must resume. Returning to the menu ends the room.

The host runs physics, scoring and timing. This game is designed for trusted friends. It has no independent referee or ranked anti-cheat service.


## Camera

The solid navy sky replaces the city skyline. The stands, roof, floodlights and boards stay fixed around the pitch. You can turn freely left or right. Vertical camera elevation stays between 12.6° and 44.7° at every zoom level.

Use the wheel to pull back to 18 m in 1v1, 21 m in 3v3, 24 m in 5v5 or 29 m in 11v11. At the limit, the camera rises and adjusts framing near the boundary. Mouse aim remains independent of the framing correction. Near-side boards and netting yield to the camera to keep the pitch visible. Press C to recenter.

## Create your squad

Open **My players** or **Manage roster** in match setup. Choose **New player**, enter a name and choose a unique shirt number from 1 to 99. The same model appears in the preview and in play. Use the side controls to rotate it.

- **Stats** has unlimited allocation. You can set all 17 independent ratings to 200 at the same time. Each starts at 50. From 0 to 49 the skill is below average, with 0 the weakest playable level. 50 is average, 51–99 is above average, and 100 is A level. Scores from 101 through 200 represent exceptional ability. With the supplied settings, each additional point above 100 in most skills produces 40% of the increase from a point below 100. For example, well-timed power shots at the default aim with 50, 100 and 200 shot strength launch at about 37.7, 49.1 and 58.1 m/s without traits. Long shots still lose momentum. Try a preset or reset the ratings to 50.
- **Positions** lets you choose one main position and any secondary positions. A starter gets 100% of each stat in their main role, 97% in a secondary role and 90% anywhere else. A rating of 200 becomes 194 or 180. With Adaptability, all three stay at 200. These adjustments apply to match ratings before the scaling curve. The saved player stays unchanged. The displayed overall is the rounded mean of the independent ratings.
- **Style** includes 19 hairstyles, 12 hair colors, four builds, 18 accessories and nine accent colors. You can combine accessories and use **Clear gear** to remove them. Choose skin and boots on the left. Build and gear are cosmetic. They do not change reach, speed or collision size.
- **Traits** are optional and exclusive to custom players. Choose any combination. Ball chaser and Off-ball movement guide AI runs. Poacher speeds up a through-ball run. Trap helps control fast and high passes. Defensive wall improves reach and reads. Dribbler extends a successful feint's stun. Perfect pass improves range and accuracy. Second wind boosts stamina recovery. Quick hands improves saves. Dead ball adds curl and reduces the impact of a late release.
- **Moves** lets you choose any of the 18 dribbles for each of five inputs. Tap Space while standing, moving or sprinting, hold it for 0.36 seconds, or tap twice within 0.34 seconds. You can use the same move in several slots. A first-tap flick winds up long enough for you to switch to a hold or double tap before the ball leaves your feet.
- Each dribble costs **10% stamina**, or 5% with Effortless Dribbler. A hold or double tap counts as one move. For a controlled outfielder with a Stamina rating of 50, sprinting costs 20% per second off the ball and 25% on the ball with or without Ball carrier. Base recovery is 15% per second. After exhaustion, recover above 35% to sprint again.

Choose **Save to roster** before switching players. Use **Export** for a JSON backup before moving or renaming the game file or clearing browser data. Browser saves are local to each game address. **Import** accepts older rosters. Missing ratings default to 50 except for Speed with ball, which starts at the old Speed rating. Duplicate shirt numbers are skipped. Import into an empty roster to restore manual lineups along with the players. Importing into an existing roster adds new players and preserves current lineups.

### Stats and traits by category

All 17 ratings and 34 traits appear in the same order in the editor and viewer. A tactical trait guides the AI while it controls the player. The viewer only lists traits the player has equipped.

#### Positioning & runs

**Stats**  ·  Positioning  ·  Off-ball movement

| Trait | Effect |
| --- | --- |
| Adaptability | Keep all 17 ratings at full strength in every position, including goalkeeper. |
| Off-ball movement | Looks for open passing lanes and runs beyond defenders. |
| Poacher | Run 5% faster when closing on a pass played into space for you. |
| Overlap | Wide defenders and midfielders sprint beyond the carrier on the near flank. |
| Anchor | Holds deeper when teammates attack and tracks runners on counters. |

#### Pace & stamina

**Stats**  ·  Speed  ·  Speed with ball  ·  Acceleration  ·  Stamina

| Trait | Effect |
| --- | --- |
| First step | Explode into a sprint from a standing start. Top speed stays the same. |
| Ball carrier | Uses `marathonDrain` for sprinting in possession. Currently equal to the usual 25% per second at 50 Stamina. |
| Second wind | Recovers stamina faster between sprints. |

#### Ball control

**Stats**  ·  Dribble  ·  Pass receiving

| Trait | Effect |
| --- | --- |
| Feint artist | A timed footwork move can beat a standing tackle for longer. |
| Dribbler | A successful feint leaves the tackler stunned for longer. |
| Press resistant | Keeps the ball closer and recovers faster from feints. |
| Effortless Dribbler | All offensive dribbles cost half as much stamina. |
| Trap | Meets incoming passes sooner and cushions high or fast deliveries. |
| Velvet touch | Briefly shields the ball after controlling a teammate’s pass. |

#### Shooting

**Stats**  ·  Shot strength  ·  Finesse  ·  TEC

| Trait | Effect |
| --- | --- |
| Direct strike | Hit a first-time shot or shoot within 0.7 s of receiving for a faster strike. |
| Predator focus | Inside 19 m, the green release window opens earlier and closes later. |
| Rising drive | Power shots travel faster and keep their pace a little longer. |
| Dead ball | Adds curl to placed shots and reduces scatter on late releases. |
| Compass | Halves the remaining sideways miss on a well-timed curling shot. |
| Outside boot | Adds extra sidespin to curling shots and chipped passes. |

#### Passing

**Stats**  ·  Passing  ·  Pass accuracy  ·  Vision

| Trait | Effect |
| --- | --- |
| Quick release | Pass within one second of receiving to send a faster delivery. |
| Perfect pass | Extends range and leads moving teammates more accurately. |
| Long switch | Lofted passes can reach teammates 18% farther away, up to the pitch limit. |
| Field vision | Spots wider passing options and favors lanes away from markers. |

#### Defending

**Stats**  ·  Defense  ·  Interception

| Trait | Effect |
| --- | --- |
| Defensive wall | Anticipates the carrier and times longer tackles. |
| Golden Defense | Never concede a foul on a challenge, including in your own box. |
| Ball chaser | Leaves a mark earlier to press the ball. |
| Counterpress | Closes down the ball immediately after losing possession nearby. |
| Toe pick | A standing tackle recovers faster. Slide recovery is unchanged. |
| Slide specialist | Slides reach farther and leave you on the ground for less time. |
| Quick Slide | Halves the wait between slide tackles, including the fatigue penalty. |

#### Goalkeeping

**Stats**  ·  Goalkeeping

| Trait | Effect |
| --- | --- |
| Quick hands | Reads shots earlier and stretches further on dives. |
| Diving specialist | Gains extra reach during a goalkeeper dive. |
| Sweeper keeper | Starts higher and comes farther out for breakaways and through balls. |

## Select a lineup

Open **Play match**, choose a size, then assign each position from the roster. Select a player who is already in the lineup to swap slots. **Best fit** fills main roles first. It then uses adaptable players for openings before applying secondary or other position penalties. **Clear** empties all slots. Unfilled slots become named teammates with 50 in every attribute and no traits. Press **Apply lineup** to save all your changes to the selected size and formation. A 1v1 pick is saved immediately. You start in the first striker slot. Automatic switching follows the receiving player until you enable player lock. AI keepers handle every smaller match. In 11v11 you can also take control.

| Mode | Length × width | Lineup |
| --- | --- | --- |
| 1v1 | 80 × 52 m | One striker plus an extra AI keeper per side |
| 3v3 | 80 × 52 m | Striker, centre back and AI keeper |
| 5v5 | 120 × 78 m | Striker, two wide midfielders, centre back and AI keeper |
| 11v11 | 240 × 156 m | Pick one of eight formations, each with a keeper |

### Tactics

In **Play match**, pick a mentality for your team. Select **CPU team** to set your opponent’s formation and mentality independently. In multiplayer each coach controls their own side. Press **T** during play to cycle through the three mentalities. The lower-right display shows the current choice. Remap it under **Controls → Cycle mentality**.

| Mentality | How teammates play |
| --- | --- |
| Balanced | Follow the formation’s usual depth and pressing distance, mixing runs with cover. |
| Attacking | Push the line higher, press earlier and try more forward passes and shots from distance. |
| Defending | Drop back, close the middle and prefer safer passes. |

Mentality is available in 3v3, 5v5 and 11v11. Only 11v11 has a formation selector. Changing mentality keeps your formation, lineup and individual ratings intact.

| 11v11 formation | What to look for |
| --- | --- |
| 4-3-3 | Wide forwards stretch the defense while fullbacks overlap. |
| 4-4-2 | One striker comes short and the other runs behind. |
| 3-5-2 | The middle three form passing triangles. Wide midfielders recover on defense. |
| 5-3-2 | Five defenders hold deep while the front pair break forward. |
| 4-2-3-1 | Two holding midfielders cover the middle. The central playmaker links to the lone striker. |
| 4-1-4-1 | A single holding midfielder shields the back four. Two central midfielders alternate supporting runs. |
| 3-4-3 | The wingers cut inside, leaving space for wide midfielders to advance. |
| 4-3-1-2 | A playmaker feeds two strikers through the middle. The near fullback adds width. |

### Player ratings

| Attribute | Gameplay effect |
| --- | --- |
| Dribble | Shorter touches, faster skill recovery and better odds of evading a poke |
| TEC | Wider green and gold release windows |
| Shot strength | Higher launch speed in both shooting modes |
| Finesse | More bend on shots and passes. Higher ratings bring a curled shot’s first landing or goal-line crossing closer to your horizontal aim. Lift, timing and strength still matter. |
| Speed | Running and sprinting pace without the ball |
| Speed with ball | Independent dribbling pace, including sprints in possession. |
| Stamina | More time sprinting and faster recovery |
| Defense | Tackle reach, CPU challenge frequency and success, lower risk of a late foul |
| Passing | Delivery range, speed and accuracy |
| Pass accuracy | Smaller error radius and longer leads |
| Off-ball movement | Attacking runs and pursuit of open space |
| Pass receiving | First touch radius and control of high passes |
| Positioning | Marking, anticipation and recovery to shape |
| Acceleration | Speed of response to a direction change |
| Vision | Lane selection, lead distance and precision |
| Interception | Reading challenges and blocking loose balls |
| Goalkeeping | Reaction, dive speed and catching radius |

## Default controls

| Input | Action |
| --- | --- |
| WASD | Move relative to the camera. W follows the horizontal direction of your view. |
| Mouse / wheel | Look and aim / zoom. Move the mouse up for more lift. |
| Left mouse | Hold to charge. Release in green for accuracy or in the gold center for extra speed along the same path. Late shots scatter. |
| Right mouse | Tap for ground. Hold to lock a receiver, move the mouse to lead and release to pass. Auto loft after 0.30 s. |
| Wheel during pass lock | Down forces a ground pass. Up forces a lob. |
| X | Toggle curve and power for both shooting and passing. |
| Q / E | Toggle left / right curl for shots, passes and lobs. Repeat to clear. |
| Shift | Sprint. |
| Space | Tap for the standing, moving or sprinting skill. On defense, poke or sprint to slide. In goal, dive. |
| Hold Space | Fourth skill, a drag back by default. |
| Double Space | Combo skill, a rainbow flick by default. |
| F | Switch to the marked outfielder, including while locked. Cycle eligible takers during free kicks and penalties. |
| 1–9, 0 | Pick an outfielder from the taker panel before charging. Zero picks slot ten. |
| G | Switch between your keeper and the outfield in 11v11. |
| L | Toggle player lock. Right mouse calls for a pass from a teammate. |
| T | Cycle Balanced, Attacking and Defending in 3v3, 5v5 and 11v11. |
| C | Recenter the camera. |
| H / R | Toggle hints / reset training. |
| Escape | Pause and release the cursor. |

Open **Controls** to remap actions or change sensitivity. If a browser reserves a key combination, tap the mode key separately or remap it.

## Edit the game

Open the extracted folder in VS Code. **dist** contains the readable, commented source used by the hosted game. Open **dist/index.html** directly to test your changes, then save and refresh as you work. There are no external packages, network requests for assets or required build tools to run the source.

| File | Where to start |
| --- | --- |
| [dist/tuning.js](dist/tuning.js) | Shared editable numbers, presets and input defaults. Loaded first. |
| dist/stats.js | Rating limits, scaling, traits, positions, moves, legacy upgrades and squad assignment. |
| dist/scouting.js | Shared category order, stat and trait explanations, position-adjusted viewer and information buttons. |
| dist/squad.js and dist/squad.css | Search, filters, multi-player edits, formation matching, swaps and undo for both offline and online play. |
| dist/players.js | Drafts, rotating preview, sliders, save data, JSON transfer and team selection. |
| dist/master.js | Master file validation, safe merges, writable file handles and downloads. |
| dist/internet.js | Single-use invitation parsing, key derivation and encrypted relay transport. |
| dist/draft.js | Draft screens and roster ledger checks. |
| dist/peer-draft.js | Direct and two-window auctions, shared randomness and bid checks. |
| relay/draft.py | Server-side auction rules, budgets, squad sizes and selection checks. |
| relay/host.py | Optional host helper, room tickets, timeouts and tunnel lifecycle. |
| dist/match.js | Match rules, AI, extra time, penalties, movement, tackles and ball physics. |
| dist/render.js | Camera projection, stadium, articulated players, trajectory guide and interface. |
| dist/duel.js | Shared lineup validation, guest input, and match frame encoding and display. |
| dist/lobby.js and dist/lobby.css | Invite and reply codes, verification, transport, team selection, pause and teardown. |
| dist/main.js | Input mappings, scenes, synthesized sound, browser events and simulation clock. |
| dist/index.html | Menu and dialog structure, canvas and script load order. |
| dist/style.css and dist/players.css | Main interface and player editor appearance. |
| tests/ | Node checks for ratings, movement, timing, ball flight, passing and match completion. |
| build.py | Optional offline packaging script using only the Python standard library. |

### First edits to try

- Edit [dist/tuning.js](dist/tuning.js). Try `BASE_SPRINT` and `CARRY_RATIO` for movement, `stamina` for drain and recovery, or `LEVELS` for goalkeeper and outfield difficulty.
- Use `TUNE.rules.bodyDepth` and `TUNE.rules.strideDepth` to adjust offside overlap. The release snapshot is in `recordPlay` in **match.js**. The `aiPlay` section covers run timing and pass choice.
- See `shooting`, `curve`, `passing` and `ball` for launch speeds and flight. The preview and live ball use the same integrator in **match.js**.
- Find initial key bindings under `defaults` and camera settings under `camera`. Existing saved controls take priority until reset.
- For deeper changes, read `attributes` in **stats.js**, `playerPose` in **rig.js**, the mesh and texture code in **models.js**, and the draw routines in **render.js** and **gpu.js**.
- The classic scripts share a scope and load in the order listed in **index.html**. Physics uses one active pitch at a time.

### Rebuild or test

From the extracted project folder, run one of these commands to regenerate the standalone HTML after edits. It overwrites the previous standalone copy. Edit the files in **dist** to keep your changes.

- Windows with Python 3 installed — `py -3 build.py`
- macOS or Linux with Python 3 installed — `python3 build.py`

Open **tests/camera.html** to compare nine views at maximum zoom. Change the pitch, viewing direction and aim height. Select any frame to enlarge it.

Run the following from the extracted folder with Node.js 22.4+ and Python 3.10+. No npm or pip install is required.

- `node tests/tuning.cjs` checks edited values and tries temporary changes to movement, shooting, passing and camera behavior. The remaining regression tests assume the shipped defaults.
- `node tests/run.cjs` checks the model meshes, joint transforms, camera rotation, keeper dives, keeper selection across drills and sizes, repeated training shots, glancing and direct frame hits, parries, first touches, appearance round-trips, whole-body offside, run timing, restarts, tackles, extra time, shootouts on both clients, the solo CPU lineup, all eight formations, independent mentalities, all 90 move assignments, Quick Slide timing, saves, goal kicks, keeper passing on both teams, roster filtering and swaps, speed independence, curve shape, traits, gameplay, timers, score synchronization, camera views, drawing work and guest motion.
- `tests/aiTackles.js` runs with the main suite. It checks 11 roles at four Defense ratings, both kinds of tackle, cooldowns, position adjustments, one decision per contact and manual inputs on both multiplayer seats.
- `node tests/defense-benchmark.cjs` compares the same 240 scripted Pro encounters for each of nine position and Defense combinations. Run it with an optional path to an older extracted game folder to compare builds.
- `tests/aiShooting.js` tests open runs, defender coverage, shooting angles, tactical settings and long-range decisions.
- `tests/scouting.js` exercises all 51 explanations and seven categories, nested dialogs, position changes, starter previews and assignments using a lightweight test DOM. `tests/smallGames.js` exercises both teams, penalties, releases, switching, chase tackles and defensive decisions.
- `tests/keeperBalance.js` compares saves against two identical sets per difficulty. `tests/keeperMovement.js` checks coverage at both ends, open and screened breakaways, interceptions, recovery, lobs and manual control. Both run in the full suite.
- The suite includes `tests/passing.js` for landing points, ability scaling, shared runs, keeper balance and foul checks. `tests/multiplayer.cjs` drives both lobby clients with a simulated transport and compares the guest preview with the host release.
- `node tests/shooting.cjs` compares green and gold flight paths through roll-out and checks TEC scaling, timing, custom settings, moving shots, CPU penalties, deflections and pass speeds. It tests settings in memory without editing your files.
- `node tests/mouse.cjs` checks mouse capture, pause and release.
- `node tests/master.cjs` checks file writes and conflict handling with a temporary file and a simulated browser handle. Use a clean copy of the empty master template for this test.
- `node tests/lineup-editor.cjs` exercises the editor controls with a simulated browser DOM. It checks draft saves, cancellation, reloading, CPU selections, moves and swaps, changing formations, both multiplayer seats and kickoff in every size.
- `node tests/relay.cjs` uses two local WebSocket clients and the actual Python relay without opening a public tunnel. It runs both lineup editors through changes, Ready, reopening, kickoff and the first frame over an encrypted loopback connection. It also checks a 99-player transfer, input, 11v11 frames, guest throws and penalty dives, authentication failures, tampering and disconnects. Set the PYTHON environment variable to your Python executable if needed.

To check a live route, use the **Internet relay** instructions on two devices using different internet connections. Verify that the codes match, the guest sees the shared players, changing the clock updates both screens, guest input moves Red on the host and a disconnect ends the room.

For browsers with strict local-file storage policies, you can optionally serve the source locally using `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` or use `py -3` in place of `python3` on Windows. Open http://127.0.0.1:8000 and stop the server with Ctrl+C.

### Assets

The stadium artwork, logo, icon and fonts are in **dist**. The two Barlow Condensed fonts are distributed with the SIL Open Font License in **dist/barlow-license.txt**. Keep the license with the fonts. The standalone file also embeds that license.

The optional relay bundles the Python sources for [websockets 16.0](https://pypi.org/project/websockets/16.0/) with its license at **relay/vendor/LICENSE-websockets.txt**. Python and cloudflared are separate installations.
