# Strikeflow v43 · My Career

[Main manual](README.md) · [Balance settings](README-Tuning.md) · [Career engine](dist/career.js)

## First season

1. Extract the whole ZIP. Open **Play-Strikeflow.html → My Career** in a desktop browser. Choose one of the three save slots.
2. Create an 18-year-old pro. Choose a position, number and appearance or copy a saved player's look and moves. Every career starts with position-specific academy ratings and no unlocked traits. Your original roster stays intact.
3. Choose **Club & roster**, then pick a County League side and sign your contract. Each club has its own preferred shape and approach. Your manager adapts the formation to your position if necessary.
4. Start with **10 attribute points per level** and **one trait every two levels**, or change those numbers before signing. This career keeps its settings.
5. On **Matchday**, pick your weekly focus, opponent difficulty, control mode and match length. Scroll down for fitness and manager trust. For a first try, play five minutes on Pro and select **Link up**.
6. Click **Play fixture**. Move to start the clock. Blue is always your club, including away fixtures. Your crest and scoreboard use your club's abbreviation. **League → Fixtures & results** shows the home club first.

## Moving from v36 or v37

Before moving to another folder, open your old game and use **My Career → Continue → Save → Export backup**. In this build choose **My Career → Import backup**, pick the JSON file and choose a slot. Existing careers retain their players and results. To carry over your local roster, use **My players → Export** in the old build. A roster and a career are different files.

## Set up the league

On **Club & roster**, use your local **My players** roster, choose **Load roster JSON** for a separate file, or select **Generated players only**. To try the 57 supplied players, select **Master-Roster.json** from the game folder. Loading a file here affects only the new career. It never replaces your local roster or edits the original JSON.

The game copies each eligible player once. If you used a roster player as your pro template, the game skips that player when populating the clubs. Everyone else keeps their attributes, traits, preferred positions, moves and appearance. Clubs assign their own shirt numbers and the game assigns starting ages of 19–24. Generated players fill the open places.

**Every roster player rated 86 OVR or higher starts in the Crown League or Championship.** The game uses the overall shown on the player profile. If more than half qualify, the upper divisions take extra signings, with the highest overalls in the Crown League. Players at 85 or below still use the normal ranking process and can earn upper-division places. This rule applies when a new career is created. It leaves saved leagues, transfers, promotion and relegation unchanged. Tied ratings draw lots. A single player joins the closest eligible division. Clubs within each division balance roster numbers and position needs. A strong player can start at a secondary position if their effective overall beats the available starter.

**League → Find players** shows your roster signings first. Search by name, club or role, filter by division, or switch the source to all players or academy recruits. Click a name for player details. Placement happens when the career is created. Transfers, player development and retirement follow normal career rules from there.

## Edit your player

Open **Matchday → Edit my pro** or **My pro → Edit my pro** between matches.

- **Player** changes your name, shirt number, main position and secondary positions. Select a secondary position again to remove it. The main position sets the season objective. An offer that has already been issued stays fixed.
- **Appearance** changes your build, hairstyle, skin, hair, boots and accessory colours. Toggle individual accessories or clear them. Drag the 3D preview to turn it and use **Close-up** to check the face and hair.
- **Dribbles** sets an independent move for standing, moving, sprinting, holding and double-tapping the skill button. All five inputs can use any of the 18 moves.
- Use **Save changes** to apply edits or **Cancel** to discard them. Development, XP, traits, pay and recorded results are retained. Retired careers are read-only.

Choose **Match role** on Matchday to start in one of the listed positions. Your main role uses full ratings. Secondary roles use 97% by default. Adaptability removes this penalty. Choosing a keeper role also updates selection for the next fixture.

## Where to find things

| Menu | What you can do |
| --- | --- |
| Matchday | See the next opponent, play a match, quick sim, pick a role, change the weekly focus or read the last match report. |
| My pro | Edit your player, spend attribute points, unlock traits and check your career stats. |
| Club | See the starting eleven, substitutes, academy arrivals and summer transfers. |
| League | Browse standings, fixtures, results and players across all divisions. |
| Contracts | Review targets, pick a preferred club and consider offers after the season. |
| Saves | Export or restore a backup and switch slots. |

## On the pitch

**My pro** locks you to your player, including at restarts. Use WASD to move relative to the camera. With a teammate on the ball, right-click to ask for a pass. Aim ahead of a runner while holding right-click to lead a pass. Hold and release left-click to shoot. Press F to jump. Use Space to dribble, R to tackle and Shift to sprint. Press R while sprinting to slide. A header redirects a high ball toward your aim. A boot contact traps it. The higher of Interception and Pass receiving sets jump height. As a goalkeeper, move across the goal and use R to dive. **Settings → Controls** shows your current bindings.

When another player takes a set piece, the AI handles the kick. In **Whole team**, the existing switching, keeper and taker controls apply. In either mode only your pro's recorded actions earn personal credit. Pausing and leaving discards the unfinished fixture. Finishing it commits the result once.

The lower-left display tracks your match rating and teammate grade. A clean sheet needs 60 minutes and a team shutout, so that bonus is applied after full time. Your **last report** includes the two lineups, XP sources, trust change and pay. **My pro → Career stats** keeps your personal match log, prior season summaries and lifetime totals.

## Finish a match early

Press **Esc** or click pause and choose **Simulate to end**. Cancel to stay paused or confirm to finish. This works in **My Career** and all four sizes of solo **Play match** against the CPU. Training and multiplayer keep their original menus.

The simulation keeps the current score and recorded player actions, then plays out the time remaining. A substitute keeps the score from the hour before joining. League draws stand. Knockout games include any remaining extra time and shootout kicks. Career results are saved once and the report shows when you switched to simulation.

XP is weighted by how much of your appearance you played. For example, playing 45 minutes and simulating the other 45 gives about 83% of the normal XP, with each reward rounded separately. **Leave fixture** still discards the unfinished match. **Quick sim** starts from the pre-match screen.

## Development and selection

- **Match rating** runs from 1.0 to 10.0. Goals, assists, defending, successful skills, saves and the result all matter. Defensive players and goalkeepers receive an additional clean-sheet adjustment.
- **Teammate grade** measures how you help the team. Completed passes, assists, recoveries, blocks and saves help. Fouls, losing the ball and unsuccessful passes cost credit. The season grade uses the average underlying score, so it can change even across two games with the same letter grade.
- **Weekly focus** offers a match objective worth 25 XP in live games. **Recovery** adds up to 24 fitness points in place of the bonus. Pick it before kickoff to recover a starting spot. A tired player begins the live game with less energy.
- **Manager trust** responds to both grades and the objective. In league games an outfielder below 48 trust or 62 fitness enters after 60 minutes. The game simulates the first hour with a replacement, preserving that score and your teammates' contributions. Keepers and knockout lineups always start.
- **Quick sim** resolves one fixture, including extra time or penalties when needed. You earn about 65% of normal XP. Matchday length affects the live clock. A full regulation appearance always counts as 90 football minutes.
- **My pro → Attributes & traits** lets you click an attribute or trait for its full explanation. Spend one point at a time or up to five. Each point raises one attribute by one, up to 200. A rating of 50 is the baseline, 100 is A level and higher ratings are elite. Overall averages all 17 attributes, so a single upgrade may leave the displayed overall unchanged.
- Level 1 begins at 0 XP. The first level takes 170 XP. Each successive threshold rises by 12 to a maximum of 420. Extra XP carries over. Under the default settings level 2 awards 10 points and a trait pick, level 3 awards 10 points and level 4 awards another 10 points and a pick. You can bank both rewards. Upgrades and unlocked traits are permanent.

## Leagues and summer transfers

| Division | Example club |
| --- | --- |
| 4 · County League | Bristol Docks |
| 3 · National Division | Sheffield Forge |
| 2 · Championship | East London Irons |
| 1 · Crown League | Manchester Sky |

The 32 fictional clubs play in four divisions of eight. Play every league opponent home and away. A win earns three points and a draw earns one. Ties in the table use goal difference, then goals scored, then club order. Each lower-division champion goes up automatically. Second and third meet in a one-match playoff for the other promotion place. The bottom two go down where a lower league exists.

All 32 enter the **Union Cup**. Cup and playoff ties use extra time and, if necessary, a shootout. Shootout goals only settle the tie. League draws stand. If you exit the cup early, its later rounds continue in the background.

Every summer, clubs age and develop their squads, retire older players, make position-for-position trades and sign at least two new academy players aged 17–19 per club. These are generated players from the career world. **Club** shows squad grades, the top incoming prospects and summer trading. League scoring leaders include cup and playoff performances. Golden Boot ties use assists and then match rating. Player of the Season requires 10 appearances. After your age-38 season you can still view and export the career record.

## How to get a better offer

Follow **Contracts** throughout the season. Choose a preferred club before the final fixture. A club's eligibility depends on its division after promotion and relegation.

| Factor | Maximum score |
| --- | ---: |
| Average match rating | 29 |
| Average teammate grade | 24 |
| Position objective | 27 |
| Manager trust | 15 |
| Minutes played | 5 |

| Main position | Full objective credit |
| --- | --- |
| ST, LW, RW | 7 combined goals and assists |
| CAM, CM, LM, RM | 58 completed passes, with 6 extra credits per assist |
| CB, RB, LB, CDM | 25 tackles, interceptions and blocks combined, with 2 extra credits per clean sheet |
| GK | 32 saves, with 3 extra credits per clean sheet |

The contract score uses partial credit. At **38**, your club will offer a renewal. At **68**, an eligible club in the next division will approach you if there is a higher tier. You can also go up with your club by renewing after promotion. If you fall short, another team offers a route back. The transfer window closes once you sign.

Pay depends on the destination division, club strength, your rating, competition for your position and your review. The initial contract pays £350 per game plus £100 for a rating of 7.0 or more. Later contracts offer guaranteed and performance-heavy packages. Both show the appearance fee first and the 7.0+ bonus second. Earnings are a career statistic. XP pays for upgrades.

## Back up a career

Use **Saves → Export backup** to download your entire world as JSON. Choose **My Career → Import backup** and select a slot to restore it. Replacing an occupied slot asks for confirmation. A career backup and Master-Roster.json serve different purposes.

The browser stores each career locally under strikeflow-career-v1-1, strikeflow-career-v1-2 or strikeflow-career-v1-3. Export before changing devices, browsers, profiles, filenames or folders, clearing storage, or switching from a local file to a web server. Keep a single tab open for each active slot. If browser storage is blocked, export before closing the page.

## Edit and test

Edit CAREER_RULES at the end of [dist/tuning.js](dist/tuning.js). The values apply to new careers. Search [dist/career.js](dist/career.js) for rate, target, review, sign and CareerMatch to edit grade weights, contract conditions, aging and live event tracking. Keep the club ID order stable for existing saves.

Run these commands from the extracted folder using PowerShell with Python 3 and Node 22 or newer.

```powershell
python .\build.py
node .\tests\career.cjs
Start-Process .\Play-Strikeflow.html
```

The test checks 99-player rosters, custom player placement, editing, position lock, progression, partial simulation and shootouts, a complete career, acceptance and rejection of renewal offers, and a performance-driven climb to the top tier.

## Design references

The [Premier League format](https://www.premierleague.com/en/news/58905) and [EFL promotion playoffs](https://www.efl.com/competitions/sky-bet-play-offs/about-the-play-offs/) informed the shorter four-division season. [EA's Player Career notes](https://www.ea.com/nb/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-career-mode-deep-dive) informed role-based development and training objectives. The clubs, scoring formulas, schedules and thresholds here are original Strikeflow rules.
