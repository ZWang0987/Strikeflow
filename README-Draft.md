# Draft for two players

Use the same **v35** build on both devices. Draft is an 11v11 auction for two players. Every multiplayer connection supports it. Blue hosts and shares a roster. Red joins and calls the coin toss.

## Your first round

**Red calls the toss. The winner chooses who bids first.** You take turns opening the bidding on randomly drawn players. The opener must bid, even if the bid is $0. Each player goes to one squad. Aim for 11 starters, including someone who can play in goal.

| What you want to do | What to click | If the offer stands |
| --- | --- | --- |
| Add the player to your team | **Bid to keep** or **Raise to keep** | Your team gets the player and pays the winning bid. |
| Let the other team win its current bid | **Pass** | The other team gets the player and pays its bid. You pay nothing. |
| Put the player on the other team | **Pay to give** | You lose your final offer. The other team gets the player free. |
| Take a player your opponent wants to give you | **Accept free** | You get the player free. Your opponent loses their last offer. |
| Reverse a give-bid | **Raise & send back** | Your opponent can accept or raise again. Only the last giver pays. |

**Keep example.** Blue bids $4 to keep a striker. Red raises to $7. Blue passes. Red gets the striker and pays $7. Blue spends $0 and Red opens the next round because Blue opened this one.

**Give example.** Blue offers $6 to give. Red raises to $9 to send the player back. Blue accepts and gets the player free. Red loses $9. No money goes to Blue. All earlier offers cost nothing.

## Read the screen

- **Your turn** means the buttons are yours. **Waiting for Blue** or **Waiting for Red** means the other side is deciding. You can still check stats, the rules or previous picks.
- **How to draft** opens the rules without leaving the room. Click again to close. The guide stays open across turns until you close it.
- **The two team panels** show cash remaining and players signed out of slots currently open. The bar fills as you sign players. The squad limit at the top includes any extra slots you can buy.
- **The player card** shows eligible positions, shirt number, overall rating and the two highest ratings. Click the portrait, **View stats** or a name in either squad to inspect a profile.
- **Min**, **+1**, **+5** and **Max** only change the amount. You can also type it. Check the cash preview and click the action you want. **Max** sets your whole remaining budget. A give-bid that the receiver cannot beat settles immediately.
- **GK, DEF, MID and FWD** count goalkeepers, defenders, midfielders and forwards by main position. They are planning aids. They do not restrict your formation or lineup.
- **Picks** lists every completed round, newest first. It separates spending on winning bids, give-bids and slots. **Draft recap** in the lineup editor shows the same record, even after the other player clicks Ready.

## Host a draft

1. Extract the game into a new folder and open **Play-Strikeflow.html**. If your players are missing, use **My players → Import** to load your export or the supplied 57-player **Master-Roster.json**. Draft uses the roster saved in Blue's browser.
2. Open **Multiplayer**. Pick a **Connection** from the table below and choose **Game mode → Draft · 11v11**. Changing either choice keeps the other one. Set the budget, squad limit, match length and AI difficulty.
3. Complete any host setup in the table. Click **Create invite**. Share only the game invite with Red. Red opens **Multiplayer**, pastes it in **Invite code** and clicks **Join with code**. The game detects the connection. Red learns the host's mode and settings when Blue shares the roster.
4. For a connection that needs a reply, Red sends their reply code back. Blue pastes it into **Reply code** and clicks **Connect**. Compare all three verification groups by voice or another trusted channel. If they match, Blue approves sharing.
5. **Red clicks Heads or Tails.** The winner picks **Bid first** or **Bid second**. The guest can join without changing the host settings on their screen.
6. After the auction, choose **Set lineup**. Both sides get a best-fit starting eleven and can change formation or swap in reserves. Red clicks **Ready**. Blue clicks **Kick off**.

| Connection | Host setup | Send to Red | Reply |
| --- | --- | --- | --- |
| Same Wi-Fi · direct | Use the same local network. No helper. | SF18 | Yes |
| Internet direct | Use WebRTC with STUN. Each side can add its own temporary TURN credentials. If the routers block a direct connection, try Internet relay. | SF18 | Yes |
| Two windows | Open the same game address twice in one browser profile. Keep both windows visible. No helper. | TAB18 | Yes |
| Internet relay | Run **Host-Internet.cmd** and paste the private **HOST18** key into the host box. Keep the terminal open. See [hosting instructions](README-Hosting.md). | NET33 | No |
| Local Python server | Select **Internet relay**, run **Host-Draft-Local.cmd** on the same PC and use the **HOSTLOCAL33** key. | NETLOCAL33 | No |

The codes in the third column are invite prefixes. Always send the **full** invite or reply. Keep the private host key to yourself.

## Roster and budget

| Maximum per side | Minimum saved players | Possible reserves per side |
| ---: | ---: | ---: |
| 11 | 22 | 0 |
| 12 | 24 | 1 |
| 13 | 26 | 2 |
| 14 | 28 | 3 |
| 15 | 30 | 4 |

Each team gets its own full budget. A $100 budget makes each extra slot $5. A $200 budget makes it $10. You never have to reserve cash for the starting eleven.

## Raises, empty budgets and reserves

**Raises.** Each response must beat the last bid by at least $1. A normal raise can switch a keep auction to a give-bid. Once someone bids to give, the only replies are to accept or raise and send the player back. If you cannot raise a normal bid, click **Pass**. If you cannot raise a give-bid, the game accepts for you.

**Free picks.** Spending everything still gets you a full squad. With one empty budget and room on both squads, the funded team chooses **Take for free** or **Give to Blue/Red** on each random draw. With two empty budgets, the game alternates free picks and disables further purchases. If only one squad has space, it gets the next player automatically. Check **Picks** for rounds that completed without a button press.

**Bonus slots.** After your eleventh player, choose **Buy slot** to open one place or **Stop** to lock your squad. Stopping is final. The slot fee is charged before you see the next draw. The slot gives you space for a player and regular bidding can still cost extra. If the fee uses your remaining money, the free-pick rules apply. You can repeat the decision after each slot fills, up to the limit. Reserves give you more options before kickoff.

**Lineup.** The auction ends when both sides finish or the pool runs out. Click **Set lineup**. The editor suggests a starting eleven from your picks. Change formation, swap starters or bring a reserve into the starting lineup. Red clicks **Ready**, then Blue clicks **Kick off**. After changing match settings, Red must confirm again.

## Validation and room lifetime

**Direct WebRTC and Two windows** use the same auction rules. Each browser compares the shared roster and settings, checks the turn, bid, wallet and roster limits, and calculates its own copy of the auction. Both sides commit random values before the toss and reveal one value per draw. The game checks both lineups against the final squads. There is no third-party referee on these connections.

**Internet relay and the optional local Python server** use the Python helper to run the auction. The helper checks the roster digest, shirt numbers, commands and final lineups. Profiles and normal match traffic stay on the encrypted game channel. To run the optional local Python server from the extracted folder, use `python -I .\relay\host.py --local`.

The host simulates the match on every connection. Play with someone you trust. Invalid messages or disconnects end the room. Create a new invitation to restart. If you used the helper, restart it for a new key. Draft results stay in memory and never replace your saved roster. An empty pool can only lead to kickoff if both sides have at least eleven players.

## Code and tests

- **dist/draft.js** displays the auction and checks the running totals. **dist/lobby.js** connects it to the room, lineup editor and kickoff.
- **dist/peer-draft.js** runs the two-browser version. **relay/draft.py** runs the server version. When changing a rule, keep these in sync.
- Open **tests/draft-ui.html** in a browser. It checks the help panel, coin choices, opener buttons and close control. **tests/webrtc.html** checks native WebRTC connectivity on one device.
- Run `python -B tests/draft_rules.py` for the server rules. Run `node tests/draft.cjs` with Node 22+ for the two-client tests. They use a real local Python server and BroadcastChannel, with a simulated WebRTC channel for direct signaling and TURN settings. No public tunnel is opened.
