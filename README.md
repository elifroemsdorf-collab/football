# SuperBowl Rivals

A retro arcade American football game where your **rank is the main menu**. Everyone starts at **1**. Win an online match and you take part of your opponent's rank.

> **Upgrading an existing install?** Re-run the whole [`supabase/schema.sql`](supabase/schema.sql) in Supabase's SQL Editor. It is safe to re-run. The first time, it resets every player's rank to 1, switches ranks to whole numbers, makes display names unique, and makes **AcaciaBoat_** the only admin. Re-running it also adds new features' tables (chat, warns, timed bans, gold, helmet colors, friend challenges, neon shop, leaving = loss) without touching anyone's rank.

## How to play

| | |
|---|---|
| **Run** | Before the snap, click the running back highlighted in **blue**. Steer with **WASD**: he only moves while you hold a key. Moving diagonally is slower than running straight. |
| **New play (R)** | Before the snap, the offense can press **NEW PLAY** (top right of the field, or **R**) to get different receiver routes and flip the running back's route. You get **3 per down**. |
| **Dive (E)** | Ball carrier: dive ahead for extra yards (you're down where you land). Defender: dive at the ball carrier for a longer-reach tackle, but you're on the ground if you miss. Hold a direction while pressing E to dive that way. A defender who dives in the first **1.5 seconds** after the snap (or while he's being blocked) gets blocked by the offensive line and goes down for a moment (no popup), so you can't dive through the line (`EARLY_DIVE` in `src/game/engine.js`). |
| **Jump (E)** | While a pass is in the air, press **E** when it's coming down over your player to leap for it. Jumping reaches farther and wins more contested balls. |
| **Sprint** | Hold **Shift**. The blue bar under your player is your sprint; it drains while you hold Shift and refills when you let go. |
| **Pass** | Click **anywhere on the field** (or on the quarterback) and drag the mouse **left (back)** for power. A plain click that doesn't drag does nothing, so tapping near the running back still hands off only when you hit him. Aim is flipped like a slingshot: move the mouse **down to throw up** the screen and **up to throw down**. **Release** to throw. |
| **Defense** | Defenders are AI. **Click a defender** to control him (also works when chasing a return), or press **Q** to take control of a defender, then move him with **WASD**. Before the snap, Q steps through your players as usual. After the snap, Q jumps to the defender **closest to the ball**; if you already are him, it picks the 2nd closest, and pressing again quickly goes to the 3rd, 4th and so on. Run into the ball carrier to tackle; both players fall to the ground. |
| **Coverage** | AI defenders cover until the play ends, even while the ball is in the air. Each play they mix man coverage (press, off or trailing) with zone, and sometimes a defender bites on a route or reacts late, so receivers aren't blanketed every time. |
| **Hidden aim** | Only the quarterback sees the aim line before the throw. Once the ball is in the air, a yellow landing circle shows both teams where it will come down. |
| **Ball physics** | Passes fly on a real arc with gravity: a long bomb goes high and hangs, a short pass is a quick line drive. Anyone whose hands are where the ball is can catch it, receivers and defenders alike, so throwing over a linebacker's head works but throwing into one doesn't. Throws aren't perfect: long passes and passes with a defender in the QB's face land a little off target. An open receiver never drops it. In traffic it's about a coin flip; if the defender **breaks it up**, the ball pops up nearby and anyone (the same receiver too) gets a **second chance** to catch it before it lands. Incomplete passes bounce away like a real football. |
| **Fumbles** | A hard hit, a diving tackle or a sack can knock the ball loose. It bounces unpredictably (footballs bounce off their points). Run over it to pick it up: if your team recovers, keep running; if the other team gets it, they can run it back (**scoop and score!**). The offense steers whoever is closest to the loose ball; the defense uses **Q** as usual. Out of bounds goes to the team that fumbled. |
| **Running back** | Behind the line of scrimmage the running back is the fastest player on the field, keeps his full speed with the ball and has the quickest cuts. Once he crosses the line he runs like a receiver (same speed and acceleration as a receiver carrying the ball). |
| **Contested catches** | Throws into tight coverage are a coin flip: about half are caught, and most of the rest are broken up (but a defender who gets there first in front of the receiver picks it off; jumping helps either side). If you're controlling the defender at the catch point, it becomes **Click for the Ball!**: a big 3-2-1 countdown, then both players click for 3 seconds. **Most clicks wins**: offense = catch, defense = interception (run it back!), tie = incomplete. |
| **Scoring** | Touchdowns are **6**. Then the scoring team kicks the extra point for **+1**. Field goals are **3**. |
| **Kicking** | A white marker slides across a red bar with a green zone. **Click while it's in the green.** Longer kicks make the marker faster. |
| **Clock & timeouts** | Two halves of 3:00. After a tackle in bounds the clock **keeps running** until the next snap. Each team has **3 timeouts per half**: press **T** (or the TIMEOUT button) after a play ends to stop the clock. |
| **4th down** | Choose **Go for it**, **Punt** or **Field goal** (within 57 yards). |
| **Jukes (I J K L)** | Ball carrier only (not the QB in the pocket). **I = hurdle**: very rare: only about 1 in 15 work (a good one jumps the tackler and stuns him), and you're much more likely to fumble for a moment after. **J / L = spin** left / right: one good chance to break the next tackle. **K = slide**: a quick feet-first slide; you're down where you stop, but you never fumble on it. Arrows still move you. |
| **Celebrations** | After a touchdown the camera zooms in on the scorer and a wheel of your **4 equipped emotes** shows for **5 seconds**. Click one to celebrate (both players see it); no pick = no celebration. Spike and Flex are free, 67 (30 gold), the Griddy (40 gold), Take the L (30 gold) and Reindeer Ride (50 gold, a lap around the end zone on a reindeer) are in the shop, Robot and Backflip come from badges. Pick your 4 in **Inventory > Emotes**. |


**Game clock:** every time rule (2x weekends, daily duel limits, the pass end, Christmas presents, holiday snow, admin stats and the dates the admin sees) runs on one time zone, US Central (`GAME_TZ` / `gameClock()` in `src/constants.js`, `_game_tz()` / `_game_day_start()` in schema.sql), no matter where the player is. The game shows times without naming a zone. Duels: the first 3 wins vs the same player each day pay; the count resets at midnight on the game clock.

**Daily skins:** the shop's DAILY SKINS section (right below the Christmas crates) shows 3 skins a day, 50 gold each, with a countdown to midnight (game clock). Right now the pool is just the 3 GRAVE TROOPERS (all 3 in the shop every day; INITIAL STRIKE SPECIALIST, `ds_strike`, left the pool and owners keep it) (`gt_trooper`, `gt_zombie`, `gt_pink`: original undead soldiers with a dented army helmet, glowing eyes, a bandolier and a torn jacket, drawn by the `h.grave` branch of `heroDetails()` in `src/game/render.js`), and the shop shows min(3, pool size) skins. The 3 ROUGE RAIDER skins left the pool; owners keep them. To change it, edit `DAILY_POOL` in `src/constants.js` **and** `_daily_pool()` in schema.sql (they must match). Day k (days since Jan 1 2026) shows pool[(3k + i) % n]; `buy_item()` refuses skins that aren't in today's rotation. The 2 Airborne skins (`at_*`) and the Airborne pack aren't sold anymore, but people who bought them keep and can wear them (`_trooper_skins()` still lists every skin that was ever a daily skin, for ownership checks).

**BLOCK MINE EVENT (until Jan 31 at midnight, game clock; `src/blockmine.js`, art in `src/blockmine-art.js`):** a side-view pixel world opened from the menu's BLOCK MINE EVENT button. Players pick a free starter miner (PROSPECTOR PIP or DIGGER DOT; `bm_join()`), which also gives the free `ball_pickaxe`, and always play as that miner in the event. The village has the SKIN TRADER, the ARMOR TRADER and the PICKAXE ANVIL; the mine (right of the village) is dug block by block with fog (you only see blocks next to open space). Ores pay gems: coal 1, copper 2, iron 3, gold 4, diamond 5, and get rarer and deeper the more they pay (`ORE_RULES`). Each player digs their own copy of the mine; positions are shared live on the `blockmine-world` realtime channel so everyone sees each other with nametags. Gems are stored in `bm_players`; `bm_mine()` refuses ores that come faster than the pickaxe can break them and caps gems at 300 a day. Pickaxe upgrades cost 10/20/35/55/80 gems (`bm_upgrade_pick()`, `profiles.pick_level`, faster mining and an upgraded pickaxe ball). The SKIN TRADER (`bm_buy()`, `BM_TRADES`) sells 8 original skins (SHADOW DRAKE 100, DEEP LURKER 90, BONE KING 80, CRYSTAL GOLEM 70, BOOM SHROOM 50, SHAMBLER 35, MOO CRUISER 25, WOOLLY 15), 3 balls and 3 capes. The ARMOR TRADER sells WOODEN ARMOR (25 gems) that's drawn over any skin in games; like the sword, every counted win unlocks the next tier (`armor_wins`, `upgrade_armor()`, 7 tiers up to DARK STEEL), and it's toggled in the inventory's ARMOR tab (`armor_on`). Items stay forever after the event; to run it again change `_bm_end()` and `BM_END`. Offline mode keeps event progress in the browser only. **ACACIA BOAT race** (`src/boatrace.js`): the ACACIA DOCK just right of spawn opens a top-down ocean race through 11 buoy gates (`COURSE`) with rocks. Rowing is tap-to-row: alternate LEFT/RIGHT (A/D or arrows, touch pads) with 0.3–0.62s between strokes for full power and a combo; one side twice turns. SOLO TIME TRIAL shows other racers as see-through ghost boats; JOIN LIVE RACE uses a lobby on the `blockmine-world` channel ('race' broadcasts, host = earliest join, 20s countdown once 2 are in, 3s at 4). `bm_race_finish(secs, place, racers)` pays `raceGems()` (10 gems at 40s down to 3 at 90s) for the first 10 races a day plus +5 for winning a 2–4 player live race, refuses impossible times (under 25s or faster than the clock since the last race), keeps `race_best`, and unlocks `ball_boat` (ACACIA BOAT BALL) under 60s; `bm_race_board()` is the top 10. The race also has jumping fish, a whale that surfaces and spouts, seagulls, a solid lighthouse island between gates 3 and 4, speed lines, bigger splashes on good strokes and a screen shake on hits.

**Quests:** MENU > QUESTS. Every finished game (online, vs the computer, Dynasty) calls `record_quest_game()` with that game's numbers (capped per game; games less than 30 seconds apart don't count; wins vs the Easy computer don't count). Each player gets 3 daily quests (new at midnight on the game's clock) and 3 weekly quests (new every Monday), dealt at random from `_quest_pool()` in schema.sql (texts in `QUESTS` in `src/constants.js`). Claiming pays gold (weekly ones also a quest crate); claiming all 3 dailies gives a bonus quest crate. **Milestones** (`_milestones()` / `MILESTONES`) are lifetime totals with 4 tiers each; the last tiers give quest-only items (END ZONE and MARATHON skins, CHAMPION and BALLHAWK capes). **Quest crates** (`profiles.quest_crates`, opened with `open_quest_crate()`) are never sold: 55% 40-80 gold, 33% ALL-STAR skin or cape, 12% MVP skin or cape (60 gold for a duplicate).

**Badges:** MENU > BADGES lists 27 feats (`BADGES` in `src/constants.js`). Each pays once through `claim_badge()` in schema.sql: gold or quest crates, or a badge-only item for some hard ones (Robot emote, Backflip emote, Hall of Fame cape, Legend skin; 50 gold instead if you already own it). Game feats are checked when a game ends; games vs the Easy computer only count for the beginner badges. Win badges are checked against your real win count. A claim that fails because of the connection is saved in the browser and tried again next time; every time the menu opens, `sync_badge_rewards()` gives back any badge item you earned but don't have.

**The computer reads your habits:** on defense it remembers your last plays. Three of the same kind in a row (or 4 of the last 5) and it expects that play: a right guess means its linebackers crash the run or its coverage tightens (no popup tells you); a wrong guess makes it slower. Throw to the same receiver 3 times and the safety starts covering him. On pass plays a linebacker always covers the running back quickly. (`readHabits()` in `src/game/engine.js`.)

**Broken tackles** are rare: about 4% of normal tackles (2-3% for the quarterback or a defender you control, 2-10% vs the computer depending on difficulty, 4% on returns). Diving tackles are never broken. (`breakChance` in `src/game/engine.js`.)

**Dynasty:** MENU > DYNASTY runs a franchise vs computer teams (`src/dynasty.js`, saved in the browser per account). 8-team league, 12-game season, 7 wins = playoffs (semifinal vs the best other team, then the championship). Your 10 starters (QB, RB, 2 WR, OL, DL, LB, CB, S, K) have OVR, potential, age, salary, contract years and mood; their ratings are passed to the engine (`ratings` option: speed, QB accuracy, kicker green zone), and the opponent's OVR picks the computer's difficulty. Wins earn coaching credits (CC) for facilities (training XP, rehab, stadium), coordinators, scouting, free agents and team dinners. Offseason: aging/retirement, expiring contracts (re-sign under the $100M cap or release), one draft pick (scout to see a rookie's real OVR, or trade it for 3 CC), free agents. The database keeps the season record and pays the rewards (`dynasty` table, `dynasty_start`, `dynasty_next_season`, `dynasty_reset`, the dynasty branch of `_ai_finish`): regular-season win +5 gold +1 rank, playoff win +10/+2, title +50/+5; losses (and quits) cost nothing.

**Insane computer:** only in normal games (`start_ai_game` refuses other modes). A loss costs nothing; the first win gives the `hk_hacker` skin (10 gold after that).

**Earth Buddies:** 7 buddy skins (`eb_*` in `src/constants.js`, drawn by `drawEarthBuddy` in render.js), Earth Buddies and Water Buddies (`bd_*`) aren't sold anymore (`BUDDIES_ON_SALE` / `_earth_buddies_on_sale()`), but owners keep them.

**Lag protection (online):** the realtime channel resubscribes after an error, the game keeps ticking in a hidden tab (a small worker timer), a crash in one frame no longer stops the loop, and a forfeit needs 45 seconds of silence (`claim_forfeit`), 60 for abandoned games (`_settle_stale`).

**Camera:** the game view is zoomed out to 78% (`GAME_ZOOM` in `src/game/render.js`) so the stadium around the field is in view: a thick grass sideline, both team benches with backup players and a coach on the far side, the chain crew with the down marker and first-down stick on the near side, padded walls and the first rows of fans (`drawStadiumBack()`). The crowd is fixed to the stadium, not the screen, and every seat is a different fan (`crowdCanvas()` draws the whole stadium once), so the camera pans past new people as it follows the play; in the touchdown close-up each fan is drawn live and jumps. Clicks and taps are mapped back through the camera (`unview()`), so picking players and handing off work the same.

**Sound:** all music and sound effects are made in code with the Web Audio API in `src/sound.js` (no audio files). An original 8-bit theme plays in menus; in games a crowd murmur runs and `gameSounds()` turns snapshot changes into sounds (snap, throw, catch, incomplete, tackles, kicks, whistle, fumbles, turnovers, halftime, win/lose). Touchdowns get an air horn plus a crowd roar, applause and "woo"s, much louder for your own team. Browsers only allow sound after the first click. The speaker button mutes; Settings has music and effects volume (saved in the browser).

**Phones & iPads:** touch screens get on-screen controls during games: a **joystick** in the bottom left to run, and **SPRINT** (hold), **DIVE/JUMP**, **SWITCH** (defense) and **SNAP** (offense, before the snap) buttons in the bottom right. Tap the running back to run; touch anywhere and drag back to pass, same as with a mouse. Tap a defender to control him. Phones need to be turned **sideways** to play (a message asks you to). The game chat starts minimized on touch screens.

**Who's online:** the top left of the main menu shows how many players are online. Click it to see everyone's username (orange dot = in a game). Click a name to challenge that player.

**Draws:** in online games a **DRAW** button sits next to QUIT. Each player can offer one draw per half. The other player gets a popup with ACCEPT / NO (25 seconds). If both agree, the game ends right away as a draw: **no rank, gold, win or loss** for either player (`offer_draw()` in schema.sql checks that both players offered within 30 seconds).

**Challenge a friend:** press **CHALLENGE A FRIEND** (next to PLAY) and type their username. They get a popup, "*(your name)* CHALLENGED YOU TO A DUEL", with **30 seconds** to press YES or NO. YES puts you both in a game (the challenger calls the coin toss). Duels give **all the rewards of a ranked game** (rank and 10 gold), but only your **first 3 duel wins against the same player each day** give rewards; after that they still count as wins and losses. You can't challenge someone who is in an online game.

**Leaderboard:** the main menu shows the global top 10 ranks. #1 is gold, #2 silver, #3 bronze, and top-3 players' names also show in their medal color during games.

**Kickoffs:** every half starts with a kickoff, and so does every possession after a score (touchdown try or field goal). The kicker runs up and boots it high to the middle of the end zone; the receiving team's returner catches it and runs it back while his teammates block. The receiving player steers the returner (WASD, Shift, E to dive); the kicking player steers one cover man (Q switches to the one closest to the ball, E = dive tackle) while the rest chase. Stay in the end zone (or let it go out the back) for a touchback at the 25. The kickoff is played in `startKickoff()` / `updateKickFlight()` in `src/game/engine.js`.

**Weather wheel:** before the coin toss of every game a wheel spins and picks the weather (equal chance each), shown in the corner of the field all game:

| Weather | What it does |
|---|---|
| CLEAR | nothing |
| RAIN | slippery ball: 1.7× fumbles, throws 30% less accurate, everyone 4% slower, smaller kick green zone |
| SNOW | snow on the field, everyone 10% slower, more fumbles |
| WIND | passes and kicks drift with the wind (one direction all game, shown in MPH), smaller kick green zone |
| FOG | you can only see the field near the ball |

The numbers live in `WEATHER` in `src/game/engine.js`.

**Weather Chaos:** a game mode (menu button next to OT SHOWDOWN) that plays a normal game but spins a giant wheel of 52 weathers (tornado, blizzard, hail, sandstorm, heat wave, rainbow, and so on). Each has its own look and a mix of effects (speed, fumbles, throw accuracy, kick green zone, wind and gusts). They live in `src/game/weather.js`.

**Fumble vote:** after the weather, both players vote 2% (normal), 1% (half) or no fumbles. Same pick = that one, different picks = a coin flip between them, no vote = 2%.

**Game modes in challenges:** the challenge screen has a FULL GAME / OT SHOWDOWN / WEATHER CHAOS picker. The popup shows the mode, and the online list shows the mode of players who are in a game.

**Play the computer:** PLAY → after 5 seconds without an opponent the queue asks if you want to play the computer (offline mode goes straight there). Pick a difficulty:

| Level | The computer | Rewards |
|---|---|---|
| EASY | slower, sloppy throws, blown coverages, easiest to break tackles against | none (practice) |
| MEDIUM | the normal AI (one defender sometimes blows his coverage) | win: +5 gold and one Christmas pass win, no rank change |
| HARD | a bit faster, good throws and coverage, wins more click battles, but still makes mistakes (off throws, a blown coverage now and then) | exactly like an online game against someone of your own rank: win = rank + 10 gold + pass win; lose **or quit** = rank drops |

Medium and Hard games are recorded by the database (`start_ai_game`, `finish_ai_game`, `concede_ai_game` and the `ai_games` table). Because the game runs on the player's computer, the database only pays for games that lasted at least 4 minutes; quitting a Hard game (or closing the tab, which is settled the next time you start one) is always a loss. Difficulty numbers are `AI_LEVELS` in `src/game/engine.js`.

**Interceptions:** a defender who can reach the ball, is at least as close to it as the nearest receiver, and is **in front of** that receiver (between him and the throw, so the ball gets to the defender first) always picks it off. A defender trailing the receiver can only knock it away (or rarely get lucky with a jump), and tipped balls floating free can still be grabbed. The computer quarterback reads this and won't throw into a defender sitting in the throwing lane unless he's under pressure. Throwing into coverage is how you get picked: in computer-vs-computer games about 20% of passes are intercepted.

**Overtime** (NFL playoff rules): if the score is tied when the 2nd half ends there's a new coin toss and a kickoff. Both teams get the ball at least once, **even if the first team scores a touchdown**. Once both teams have had it, whoever is ahead wins; if it's still tied, the next score wins. A safety ends it right away, and so does a defensive touchdown (pick six) after both teams have had the ball. Each overtime period is **2 minutes** with 2 timeouts per team (refreshed every two periods). Games can't end in a tie: if an overtime period runs out, play goes on into 2OT, 3OT and so on. The rules live in `otCheck()` in `src/game/engine.js`; period length is `OT_SECONDS` in `src/constants.js`.

**OT Showdown:** the red button next to PLAY. The whole game is overtime: weather wheel, coin toss, kickoff, then the overtime rules above from 0-0. It has its own queue (`find_match('ot')`), so you're only paired with someone else who pressed OT SHOWDOWN, and it's ranked exactly like PLAY (`matches.kind = 'showdown'`). After 10 seconds you can play the computer instead (`start_ai_game(level, 'ot')`); Medium/Hard showdowns against the computer pay after 1 minute instead of 4.

**Santa:** during the holidays (Nov 25 to Jan 10, the same as the menu snow) Santa and his sleigh fly over the stadium on the main menu every 25-45 seconds: a red-and-gold sleigh with a sack of presents, Santa waving, four galloping reindeer (Rudolph's nose glows), a rainbow stardust trail, and presents tossed down that the crowd jumps up to catch. About 2 flights in 5 pass in front of a big full moon, where he shows as a silhouette (`drawSanta` / `moveSanta` in `src/stadium.js`).

**2-point tries:** after every touchdown the scoring team picks **KICK (+1)** or **GO FOR 2**. Going for 2 is one untimed play from the 3-yard line: reach the end zone for +2, anything else fails. If the defense takes it back the other way (interception or fumble return), the defense scores 2. The CPU always goes for 2 when it's down by 2 after its touchdown (so if you score a touchdown plus 2, it goes for 2 to tie). In the 2nd half it follows the 2-point chart (down 5, 9, 10 or 13; up 1, 5 or 12; Easy only half the time, Medium most of the time, Hard always), and now and then it gambles on 2 anyway (`aiConvert()` in `src/game/engine.js`).

**The CPU dives and jumps:** like you with E, the computer leaps for passes coming down over its players, its defenders and kick coverage dive at the ball carrier when they're 2-3 yards away, and its runner dives forward for the first-down marker or the goal line. Easy does it least, Hard the most (`dive` and `jump` in `AI_LEVELS`).

**Kick power bar:** before every kickoff (and onside kick) the kicker gets a power bar that fills up and drains. **Click (or tap) when it's full** for max power: a full kickoff lands in the middle of the end zone, a weak one lands around the receiving team's 35. Wait 6 seconds and a weak kick goes off. The computer picks its power by difficulty. (`KPOW_SPEED` / `KPOW_WAIT` in `src/game/engine.js`.)

**Onside kicks:** in the **2nd half only**, after any score (touchdown, extra point/2-point try or field goal), the scoring team picks **KICK OFF** or **ONSIDE KICK**. The onside kick is played out: the kicker taps it, it hops along the ground and both teams pile on it. The power bar only sets **how far it goes** (6 to 20 yards); it has to go **10 yards**. It's recovered only about **1 in 20** times (`ONSIDE_CHANCE` in `src/game/engine.js`); otherwise the other team gets the ball **where it stopped**. Either way it takes 4 seconds off the clock. The CPU tries one when it's behind by 16 or less with under 75 seconds left.

**Buddies:** five squishy jelly-blob skins in the shop: **WATER BUDDY**, **GOLDEN BUDDY**, **QUACK WATER BUDDY** (cracked purple crystal), **GUMMY WATER BUDDY** (sugar-coated pink-to-green) and **GALAXY WATER BUDDY** (twinkling stars). You play as the Buddy itself: a blob with big shiny eyes, stubby arms and legs and bubbles floating off the top. **50 gold** each (`buy_item('bd_water')` etc.) or the **Buddy pack** with all 5 for **200 gold** (`buy_item('pack_buddy')`; if you already own some you only pay 50 for each missing one, never more than 200).

**Super heroes are back in the shop** (right below the daily skins), with 2 new original heroes: GREEN BRUTE (`hero_brute`, BRUTE FIST ball) and STAR SHIELD (`hero_shield`, STAR SHIELD ball). To take them off sale again, set `HEROES_ON_SALE = false` in `src/constants.js` and change `_heroes_on_sale()` to `select false` in `supabase/schema.sql`.

**Hero skins:** five full costumes in the shop for **50 gold** each: **WEB SLINGER** (red and blue with a web pattern), **IRON TITAN** (red and gold armor with a glowing chest light), **CLAW** (yellow and blue with metal claws), **THUNDER GOD** (steel armor, red cape, winged helmet and a hammer that sparks) and **MERC** (red suit, black eye patches, two swords on his back). They are original designs. The helmet/mask comes with the suit and can't be changed. They're bought with `buy_item('hero_web' | 'hero_iron' | 'hero_claw' | 'hero_thunder' | 'hero_merc')` and the database checks you own one before you can wear it.

**Super heroes shop section:** the hero skins, plus a **hero football** for each hero (**30 gold**, `buy_item('ball_web')` etc.) and a **hero pack** with the skin and its football (**70 gold**, `buy_item('pack_hero_web')` etc.; always 70, even if you already own one of the two). Footballs are picked in the inventory under BALL and everyone sees them while your team has the ball:
- **WEB BALL:** a red ball with a web pattern. At the snap the quarterback spits out a web, and a web line follows the ball from him until the play ends.
- **REPULSOR BALL:** red and gold with a glowing center. A glowing beam follows the ball from the quarterback until the play ends.
- **CLAW BALL**, **THUNDER HAMMER**, **TWIN KATANAS:** the ball becomes three metal claws, a hammer or two crossed swords (no trail).

**2x rank weekends:** from **Friday 4 PM to Sunday midnight**, every rank change and gold reward is doubled: the winner gains double rank and double gold, and the loser loses double rank (still never below 1). It covers ranked games, OT Showdown, duels and Medium/Hard games against the computer. The menu shows a **2X RANK WEEKEND!** banner while it's on. The rule is `_boost()` in `supabase/schema.sql` (`doubleWeekend()` in `src/constants.js` only drives the banner).

**Christmas presents:** on **Christmas Eve, Christmas Day and the day after** , the ad at the top of the Christmas pass turns into **3 presents** every player can open once: present 1 has a **1 in 50** chance of the exclusive **SANTA** skin, present 2 a **1 in 5** chance of **100 gold**, and present 3 a **1 in 10** chance of the exclusive candy-cane **CHRISTMAS BALL**. A present that misses (or holds something you already own) gives 10 gold. The server rolls and checks the dates (`open_present()` in `supabase/schema.sql`), and players get a new set every year. Santa and the Christmas ball are never sold in the shop.

**Admin: sorting + stats:** the PLAYERS tab shows the **total number of players** (or how many match your search) and has a **SORT** menu: rank high/low, newest, oldest, name A-Z / Z-A, username A-Z, most gold, most wins, most losses, highest pass tier. It loads 50 at a time (**LOAD 50 MORE**), and each row shows when the player joined. The **STATS** tab (`admin_stats()`, admin only) shows total players, online now (and how many are in a game), new players today / this week / this month, players who played this week, online games live / today / 7 days, vs-computer games, Dynasty teams and titles, all gold and items owned, average and top rank, banned and warned counts, and a bar chart of new players over the last 14 days. "Today" starts at midnight on the game clock.

**Admin: give items:** each player row in the admin panel has an **ITEM** list with every item in the game (exclusives like Santa included, or **EVERYTHING**) and a **GIVE** button. It works on any player, yourself included (`admin_give_item()`).

**ROBO BEASTS (shop):** replaced Food Fight (`FOOD_ON_SALE` / `_food_on_sale()` are false; owners keep their food items). Six animal mechs: ROBO SHARK, REX, GORILLA, EAGLE, BULL and WOLF (`rb_*`, drawn by `roboDetails` in render.js). Each has a skin (40), a glowing ball (20, `roboBall`) and a cape with a running circuit glow (30), or the full set `pack_robo_shark` etc. for 80.

**Food Fight (no longer sold):** replaced the Style collection (no longer sold, but players who own Style items keep and can wear them). Six silly food mascots: Taco, Donut, Pizza, Burger, Hot Dog and Ice Cream. Each has a skin (40 gold, a costume with a big food head), a ball (20) and a cape (30), or the full set (skin + ball + cape) for 80, even if you already own part of it. Pick one cape in the inventory (Christmas cape included) or none; all your players wear it. Prices are enforced in `buy_item` in `supabase/schema.sql`.

**Double coverage:** if 2 or more defenders are within 3 yards of the receiver when the ball gets there, the pass is knocked down 75% of the time, intercepted 15% and caught only 10% (same rule for players and the computer). Receivers in double coverage get a red DOUBLE COVERED tag while you're deciding where to throw.

**Field goal (G, or the FIELD GOAL button above the game chat):** before any snap, on any down, you can kick a field goal when you're in range (57 yards or less). A miss gives the other team the ball, just like on 4th down.

**Christmas crates (shop, until Jan 10):** the CHRISTMAS SKIN CRATE (40 gold) and CHRISTMAS BALL CRATE (25 gold) sit at the top of the shop. Each opens one random item: common 60% (Candy Cane, Gingerbread, Elf / Snowball, Gingerbread Ball, Present Ball), rare 30% (Snowman, Reindeer / Ornament Ball, Star Ball), legendary 10% (Nutcracker / Twinkle Lights Ball, which leaves a blinking lights trail). Getting one you already own refunds half the price. The roll happens on the server (`open_crate` in `supabase/schema.sql`). Crate items aren't exclusives, and the admin GIVE list includes them.

**Kneel (F, or the KNEEL button):** before the snap, the quarterback takes the snap and kneels: the ball is down 1 yard behind the line and the clock keeps running, so you can run out the clock when you're ahead. Not allowed on a 2-point try. After catching a kickoff or intercepting a pass in your own end zone, F gives you a **touchback** (kickoffs: your 25, interceptions: your 20). But once the returner has been out of the end zone, going down back in it (kneel, tackle or out of bounds) is a **safety**: +2 for the other team, who get the ball at their 25 (`retOut` in `src/game/engine.js`). When your pass is picked off (or your fumble is scooped up), you steer the chaser closest to the returner: WASD/stick, SHIFT/SPRINT, E/DIVE, Q/SWITCH. The computer kneels too when it's ahead in the 2nd half and kneeling on its remaining downs would run out the clock. **R** is still NEW PLAY.

**Weather vote:** if the wheel lands on anything but CLEAR, both players get **8 seconds** to vote on switching it to clear. It only changes if **both** vote YES; one NO (or not voting) keeps the weather. Against the computer, it agrees half the time.

**End of a half:** when the game clock hits **0:00** and no play is running, the half (or game) ends right away. A play that's still going when time runs out is finished first, and a touchdown on the last play still gets its extra point or 2-point try.

**Second warnings:** with 20, 15, 10 and 5 seconds left in each half (and each overtime period), a red **"20 SECOND WARNING"** shakes under the clock and the scoreboard shakes.

**Leaderboard skins:** the top 3 get a skin, but **only while they hold that spot**. #1 gets a **gold crown** on top of whatever skin they wear (all their players wear it; switch it on or off in the INVENTORY, on by default). #2 gets an **all-silver** skin and #3 an **all-bronze** skin (jersey, helmet and pants, with a shine that sweeps across): pick the shiny swatch under JERSEY in the inventory. When a player drops out of that spot the skin comes off by itself and their normal colors come back; it returns when they get the spot back. Spots are checked from the live leaderboard when a game starts and on the menu's sideline. Only the on/off choices are saved (`crown_on`, `medal_skin`).

**Coin toss:** the player who waited longest in the queue calls heads or tails. Whoever wins the toss picks offense or defense. The other team gets the ball to start the 2nd half.

**Rank:** ranks are whole numbers. The winner takes **10%** of the loser's rank, plus **5% for every 7 points** of winning margin, up to **40%**, rounded and **always at least 1**. Nobody can drop below **1** (beating a rank-1 player still gives you +1). Ties don't change rank.

**Gold:** every online win gives you **10 gold**, shown in the top right of the main menu. Easy games against the computer don't give gold; Medium wins give 5 and Hard wins 10. Spend gold in the shop.

**Shop & Inventory:** the **SHOP** and **INVENTORY** buttons are on the left side of the main menu. The shop sells the **Neon skin pack**: glowing, bright versions of all 9 basic colors. Each neon skin costs **20 gold**, or buy the whole **pack for 100 gold** (always 100, even if you already own some). In the inventory you pick your **team colors**: a jersey color and a helmet color (any jersey color plus gold and silver, or `=` to match the jersey), with a live preview. Neon skins you own appear in extra rows and work on both the jersey and the helmet; neon players glow on the field and on the menu's sideline. Your display name is still changed in **SETTINGS**.

**Shop sales (admin only):** at the bottom of the shop, **AcaciaBoat_** sees a **SALES** box. It shows how many players bought the Neon Pack, and for every neon skin how many players own it, split into "bought alone" and "from pack" (pack buyers count toward every skin in the pack).

**Main menu = the field lobby + parties:** `menuScreen()` in `src/main.js` draws the night stadium (`mountStadium(..., { noTeam: true })`) with your party standing on the field on top of it (`src/lobby-art.js`: left / you / right, drawn with the game's own `drawPlayer`, a floating crown on the party leader, a green glow under anyone who is ready). HTML tags over each head show ✔ READY, the rank (same tier colors as before) and the name; empty spots are **+** buttons that open the online list. Left column: shop, inventory, leaderboard (new screen: top 10 + players of the day/week/month), quests, badges, updates, voting, ideas, settings, admin, log out (icons only on small screens). Top right: gold, the song chip, sound, fullscreen and **☰** (who's online: **+ INVITE**, **⚔ VS**, **👁 WATCH**). Bottom: the big green PLAY button (= a FULL GAME search) and squares that start right away: OT SHOWDOWN, WEATHER CHAOS, DYNASTY and BLOCK MINE (the last two are solo only: in a party you're asked to leave first). There's no VS COMPUTER square: you pick the computer on the search screen after 5 seconds (offline, PLAY and the squares open the computer picker). In a party, the leader pressing PLAY or OT / CHAOS switches the party to that mode and readies them up (`startMode()` in `menuScreen()`); members' PLAY is READY UP for the leader's mode. Chat sits bottom right with a PARTY tab (`party-<id>` channel) while you're in a party. The menu camera is a camera man standing on the field, a little taller than the players. `mountStadium(..., { ground: true })` draws the field from ground level (the yard lines meet just over the horizon, no near sideline, the flame cannons on the far sideline), the lobby CSS draws the stadium 106% tall starting 6% above the screen, and `mountLobbyChars()` in `src/lobby-art.js` sizes and places the players so their helmets sit just under the horizon (the bottom of the stands), never below the PLAY button.

**Appear offline:** ☰ > 👻 APPEAR OFFLINE (or the checkbox in Settings) calls `set_appear_offline(v)` (stored in `profiles.appear_offline`; turning it on cancels invites and duels waiting for you). While it's on, `src/social.js` doesn't track your presence, so you're missing from everyone's online list (including the admin's), and `party_invite` / `send_challenge` refuse with "ISN'T ONLINE". You can still invite and VS other players.

Parties live in the database (`parties`, `party_members`, `party_invites` in `schema.sql`) and `src/party.js` polls `party_state()` every 2 seconds on every screen (also during games: 25 seconds unseen in the lobby = you left; a leader who leaves hands the crown to the next player). Invites pop up for 30 seconds (realtime + a 4-second poll, like duels). The leader picks the mode (`party_set_mode`, which un-readies everyone); PLAY / READY UP toggles your ready (the leader's too). Once everyone is ready, the leader's menu opens `searchScreen()` (the black screen with the timer counting up; `lobby_find` every 1.5 s) and the members' menus follow when the party state is `queue` (they see the same screen, with NOT READY to stop it). Solo players go straight to `searchScreen()` from PLAY. `lobby_find` only pairs the same party size (solo vs solo into a normal 1v1 `matches` game, 2 vs 2 and 3 vs 3 into a `team_matches` game; the longest-waiting leader hosts as team A). After 5 seconds with nobody, the leader (or the solo player) picks the bots: `lobby_bots(qmode, lvl)` with lvl easy / medium / hard / insane (the search keeps going until they pick). A party gets a `team_matches` bots game with that `level`; `_team_settle` scales its rewards (easy 0, medium 0.5x, hard 1x, insane 1.5x rank and gold; losses easy 0, medium 0.5x, otherwise 1x). Solo, the client starts a normal VS COMPUTER game at that level (same rewards as VS COMPUTER; Insane only in full games). Teammates see the party switch to `game` with a `match_id` and join it on their own. VS while in a party = your party vs theirs (only leaders can VS or accept). Party game results: winners take 10% (+5% per 7 points of margin, max 40%) of the losing team's average rank (vs bots: of their own), +10 gold and a pass win; losers lose the same share of their own rank; a teammate who quits loses 10% and the computer takes over his player; a leader quitting loses the game for his team. Dead games (both leaders silent 60 s) are settled by `_team_stale()`.

**Netcode (lag):** the host sends the game state ~11 times a second (`SEND_MS = 90` in `src/game/match.js`, ~1 KB each). Guests send keys only when they change (at most one message per 40 ms, plus one a second as a "still here"); nobody sends separate pings anymore. Every Realtime message counts toward the Supabase project's messages-per-second limit, which is shared by every game at once, so fewer messages = less lag when lots of people play. Between updates the guest's renderer (`smooth` mode in `src/game/render.js`) moves each player along their velocity (and the ball along `b.v`, up to 0.12 s ahead), then eases toward it, so nothing jumps.

Party games run on the same host-authoritative engine: `startMatch({ team: { mid, a, b } })`. The host (team A's leader) simulates; everyone else sends keys / intents tagged with their id on the `match-<id>` channel, and the host feeds teammates in as `inp[side].h[k]` ("helpers"). In `src/game/engine.js` helper k plays receiver 2+k on offense (the computer runs his route until he moves) and his own defender on defense (cornerbacks before the snap, then the nearest free one: Space / Q / click; never one the leader or the other helper has). Kickoffs, returns and fumbles stay with the computer. Only the leader sees team choices (coin toss, 4th down, kicks, timeouts...). Rings under the feet: leader red, 2nd blue, 3rd green.

**Menu music:** 10 original 8-bit songs, written as data in `src/music.js` (chords, an 8th-note lead line, 16-step bass/drum/arpeggio patterns, tempo, swing, echo) and played by the sequencer in `src/sound.js` with Web Audio (no audio files). Shuffle plays every song once in a random order, then reshuffles; each song loops its sections until about 80 seconds have passed, ends, and the next one starts after a short pause. Returning from a game starts the next song. The menu's top bar shows **♪ SONG NAME ⏭** (`songChip()`); SETTINGS > MENU SONG picks SHUFFLE or one favorite (saved as `song` in the `sbr_audio` local setting). Games still only have the crowd.

**Player of the day / week / month:** the menu shows a card for each under the GLOBAL TOP 10 (`players_of_the_period()` in schema.sql, which calls the private `_potp_top()`). The winner is the best player of the last **finished** day, week (Monday to Sunday) or month on the game clock; each card also shows who is leading the current one. Score = **+30 a win, +10 a tie, -10 a loss, + points scored + point difference**. Only finished online games (`matches`) and **hard** games vs the computer (`ai_games`, not Dynasty) count, and you need **2 / 5 / 15** games. Banned players are skipped. Ties go to more wins, then better point difference, then the older account. Winners get a **★ DAY / ★ WEEK / ★ MONTH** tag next to their name in the leaderboard and the online list (`potpTags()` in main.js; the menu loads it at most once a minute).

**Watching other players (everyone):** in the online players list (menu, and the CHALLENGE A FRIEND screen) anyone who's in a game shows **👁 WATCH** instead of IN GAME: online games (their status carries `mid` + both names), games vs the computer and Dynasty games (`bot.ch`). `watchPlayer()` in main.js opens `watchMatch()` (`src/game/spectate.js`). Normal watchers see the game **10 seconds late** (`WATCH_DELAY`: snapshots are buffered, the final result waits too) so they can't help a player; admins see it live. Every watcher says `spec` `{ id, a }` every 2 seconds: the players see **ADMIN WATCHING** (yellow) only when an admin is watching, and **👁 N WATCHING** for normal watchers. Watchers can tap 🔥 😮 👏 😂 💀 🏈 (one a little over every second): `react` broadcasts that float up with the sender's name for everyone watching; the players never see them.

**Watching live games (admin):** the admin panel has a **LIVE GAMES** tab listing every online game being played right now (score, ranked or duel, how long ago it started; the list refreshes every 5 seconds). Press **WATCH** to see the game live, exactly like the players do (without the quarterback's hidden aim). While you watch, both players see a small **ADMIN WATCHING** label. **LEAVE** goes back to the list. Watching never affects the game.

Games **vs the computer** show up in the same list (tagged **VS BOT** with the difficulty, full game or OT Showdown, and the score). They aren't in the database (easy games aren't saved at all), so the player's **online status** carries them: while you play the computer you show as **IN GAME** in the online list (nobody can challenge you), and your status holds the difficulty, start time, score and a random realtime channel name (`bot-<uuid>`). **WATCH** joins that channel; the player's game only streams its state there while an admin is watching (`watchChannel` in `src/game/match.js`), and the player sees **ADMIN WATCHING** like in online games.

**Alerts (admin only):** the admin panel has an **ALERTS** tab (`admin_flags()`), a red number on the **ADMIN** button and the tab, and one popup when the admin opens the game with new alerts. Alerts come from chat and from a cheat detector:
- **SPAM:** 5+ messages in 10 seconds, or the same message 3 times in a row. The game also mutes the player for 5 minutes (with a notice saying why; these auto-mutes don't count as the admin's warnings).
- **BAD WORDS:** 3+ messages with filtered words in one day (the alert keeps what they really typed; everyone else still sees ###).
- **CAPS / FLOODING:** 3+ all-caps messages (12+ letters) or messages with one character 10+ times in a row in one day.
- **QUIT FARMING:** a player quits (`concede_match`, `matches.conceded_by`) to the same opponent in under 2 minutes, 2+ times in 24 hours. Alert only: rewards still pay.
- **ALT ACCOUNT?:** a new account (under 7 days old) whose 3+ games were all against the same player.
The cheat checks run after every online game (`_cheat_check()` from `_settle()`). Each alert has **WARN**, **BAN** (for game alerts, pick WHO: the winner or the other account) and **DISMISS**. Warning or banning a player clears all their open alerts (`_alerts_handled()`) until they get flagged again; then a new alert shows "ALREADY WARNED 2× THIS MONTH" instead of piling up duplicates. Warnings older than a month are deleted (`_mod_cleanup()`), and so are alerts. The admin is never flagged; only the admin can read alerts (`chat_flags`).

**Tutorial:** every new account starts with it (the welcome popup on the menu right after signing up; anyone can replay it from **SETTINGS**). Part 1 is a practice game vs the Easy bot with a coach card (`createCoach()` in `src/tutorial.js`) that teaches changing the play, running, sprinting, passing, timeouts, field goals, two-point conversions, fumbles and interceptions, onside kicks and switching defenders. Action steps wait until you actually do them (a step you can't do yet says what it's waiting for, and SKIP THIS STEP moves on); reading cards pause the game and only show between plays. At the end you **FINISH THIS GAME** or go to the **MENU TUTORIAL**, a spotlight tour that explains every button on the menu, the Christmas Pass, playing a friend and the chat rules (`runMenuTour()`). **SKIP TUTORIAL** is always there. Progress is saved per account in the browser (`localStorage` key `sbr-tutorial`).

**Voting:** the **VOTING** button lists open votes (`polls` table) with green **YES** and red **NO** buttons; players can change their vote. When you open the game, after the What's New popup, each open vote you haven't answered pops up (the X closes it until next time). Only the admin sees totals, in the admin panel's **VOTES** tab (`admin_poll_results()`). To add a vote, insert a row into `polls` (id, title, details, sort); set `active = false` to close one.

**Messages from the admin:** each suggestion in the admin panel has a **SEND MESSAGE** box that sends that player a private, one-way message (`admin_message()`); they get a "MESSAGE FROM THE ADMIN" popup on the menu (right away if they're on it). Sent messages show under the suggestion with READ / NOT READ YET.

**Chat rules:** no spamming, bad words, begging, being mean or cheating (the menu tutorial explains them; chat itself no longer posts them). **BEGGING** is one of the warn/ban reasons.

**Warn / ban reasons:** WARN and BAN (in PLAYERS too, which has a **REASON** list and a **MESSAGE** box) tell the player why: a warned player gets a popup like "MUTED FOR 5 MINUTES BECAUSE OF SPAMMING" with the admin's message, and a banned player sees "YOU WERE BANNED FOR 1 HOUR BECAUSE OF ..." on the ban screen. Reasons and messages are stored in `mod_notices`, which only that player and the admin can read.

**Updates:** the **UPDATES** button (left side of the menu) lists recent updates. When a player opens the game after a new update, the list pops up by itself once, with the new update marked **NEW**. To announce a new update, add an entry at the top of `UPDATES` in [`src/updates.js`](src/updates.js) with a new `id`.

**Christmas pass:** the panel on the right of the main menu. Every online win that gives rewards (ranked wins, and duel wins within the daily limit) unlocks the next of **20 tiers**, until **Jan 10** (midnight US Central). Rewards: tiers 1-4 give 10 gold, 6-9 give 15, 11-14 give 20, 16-19 give 25 (on top of the normal 10 gold per win), and every 5th tier is special:
- **Tier 5 · Neon ball:** pick any neon color for your football, **only once per account**.
- **Tier 10 · Christmas cape:** all your players wear it in games; it blows in the wind and has Santa on the back (see it on the menu's sideline).
- **Tier 15 · Wooden sword ball:** every online win after you get it unlocks an upgrade: wood → stone → copper → iron → gold → diamond → **netherite** (6 wins). Upgrades keep working after the pass ends. The inventory shows a number line of every upgrade; press UPGRADE there after a win. The netherite sword trails purple and orange embers when it's thrown or carried on the run.
- **Tier 20 · Grinch skin:** only from the pass; its jersey and helmet colors can't be changed.

Equip the ball, cape and Grinch skin in the **INVENTORY**. A ball skin shows for both players whenever your team has the ball. After a win, the menu pops up what you unlocked, and the INVENTORY button gets a red dot when a sword upgrade is ready or you haven't picked your neon ball color. Admin: the admin panel's **PASS** box sets a player's tier (0-20) and gives the special items up to that tier (not the gold), handy for testing. **SKIP TIER** moves a player up 1 tier and **SKIP PASS** takes them straight to tier 20; each skipped tier counts like a win, with its gold or item and a sword upgrade step once they have the sword. To run the pass again next year, change the end date in `_xmas_pass_end()` in `schema.sql` and `PASS_END` in `src/constants.js`.

**Menu stadium show:** the main menu's stadium (`src/stadium.js`) has two video boards hanging over the upper deck (your rank, tier and name, with a few pages that change every ~4 seconds; hidden on narrow portrait screens), an LED ribbon between the decks and a ticker on the wall, searchlights in your team color, the crowd doing the wave every 10-15 seconds, and team flags in the front row. Every 20-30 seconds (first one ~3 seconds after the menu opens) a big show plays: fireworks over the roof, flame cannons with smoke on the near sideline, or both (`startShow()` / `moveShow()`). It runs at about 22 frames a second and stays still if the device asks for reduced motion.

**Holiday snow:** from Nov 25 to Jan 10 it snows on the main menu's field. The dates are in `holidaySeason()` in `src/stadium.js`.

**Fullscreen:** the **⛶ FULLSCREEN** button (top of the main menu and in the game bar) hides the browser tabs and bars, on computers and on Android phones. iPhones don't allow web pages to go fullscreen, so on iPhone the button explains how to **Add to Home Screen**; opening the game from that home-screen icon runs it fullscreen.

**Leaving a game:** if you close the tab, leave, or lose connection during an online game, it counts as a **loss** for you and a **win** for your opponent, no matter the score. The rank change is figured as if the winner won by 0 points.

**Chat:** the main menu has a **global chat** in the bottom left; it shows the last 50 messages. During an online match, a **game chat** in the bottom left of the field talks only to your opponent. Press **Enter** to type and **Escape** to go back to playing (your player doesn't move while you type). Practice games show global chat instead. Bad words are hidden with ###, and you can send at most one message per second.

**Rank colors:** the big rank number on the menu is white for ranks 1-5, then changes as you climb: green (6), sky blue (10), royal purple (15), neon lime (25), neon pink (40), neon cyan (60), sunset gradient (80), ocean gradient (100), gold (150), animated inferno (250) and animated rainbow (500). The label under the number shows when the next color unlocks.

**Names:** no two players can have the same username or display name (upper/lower case doesn't matter).

**Admin panel:** only the account **AcaciaBoat_** gets the ADMIN button (also at `/admin`). It can read and delete suggestions, set any player's rank or **gold** (type an amount in **GOLD** and press SET), rename players, and warn, ban or unban them. Type a number in **MINUTES**, then:
- **WARN** locks that player's chat for that many minutes.
- **BAN** bans them for that many minutes, or **permanently if MINUTES is blank**. Banned players can't play, chat or send suggestions; a timed ban ends by itself.

Warns and bans are announced in global chat, like "AcaciaBoat_ has warned Bob for 5 minutes." A player banned during a match finishes that game first. Quitting counts as a loss. If your opponent disconnects for 20+ seconds, you can claim the win.

If nobody else is in the queue after 10 seconds, it asks if you want to play the computer (Easy, Medium or Hard, see above).

---

## Setup (about 10 minutes, all free)

### 1. Create the database (Supabase)

1. Go to <https://supabase.com>, sign up, and click **New project**. Pick any name and password and wait for it to finish.
2. Open **SQL Editor** → **New query**. Paste the whole contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**. You should see "Success".
3. Open **Authentication** → **Sign In / Providers** (on some dashboards: **Providers → Email**) and turn **OFF "Confirm email"**. Save.
   *Players sign up with a username, not a real email, so this must be off.*
4. Open **Project Settings** → **API** (or **Data API / API Keys**) and copy two values:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon / public key** (or the **publishable key**)

### 2. Deploy on Vercel

1. Go to <https://vercel.com>, sign in with GitHub, and click **Add New → Project**.
2. Import the **football** repository. Vercel detects **Vite** automatically. Leave the build settings as they are.
3. Open **Environment Variables** and add:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon/publishable key
4. Click **Deploy**. If you added the variables after deploying, go to **Deployments** and click **Redeploy**.

### 3. The admin account

The admin is always the player whose username is **AcaciaBoat_**. Sign up with that username as soon as the game is live, so nobody else takes it. After logging in, an **ADMIN** button appears on the menu (also at `/admin`).

---

## Run it on your own computer (optional)

```bash
npm install
cp .env.example .env.local   # then paste your two Supabase values into .env.local
npm run dev
```

Without the two values, the game runs in **offline mode**: the menu works and you can play against the computer, but there are no accounts, ranks or online matches.

## Project layout

```
index.html               page shell
src/main.js              menu (rank number, gold), login, settings, shop, inventory, suggestions, admin, queue
src/chat.js              global chat and game chat panel
src/social.js            who's online and friend challenge popups
src/party.js             parties of 3: party_state polling, invites and the invite popup
src/lobby-art.js         the main menu field lobby: your party drawn big on the field
src/game/engine.js       football rules, physics and AI (runs on the host)
src/game/render.js       retro pixel graphics
src/game/input.js        WASD / Q / mouse passing controls
src/game/touch.js        on-screen joystick and buttons for phones and iPads
src/game/match.js        game loop, online sync, coin toss & 4th-down menus, results
src/fullscreen.js        fullscreen button (Add to Home Screen tip on iPhone)
src/stadium.js           menu background (the stadium), light show and holiday snow
src/updates.js           the update notes and the "what's new" popup
src/dynasty.js           Dynasty mode: franchise, season, offseason and screens
src/sound.js             music, sound effects and the crowd (Web Audio, no files)
src/xmas.js              Christmas pass panel, reward icons, unlock notifications
src/xmas-art.js          pixel art for the cape, sword ball and Grinch skin
src/constants.js         jersey colors, neon skins and prices, clock lengths
public/                  app manifest and icon (home-screen fullscreen)
supabase/schema.sql      database: profiles, ranks, matchmaking, shop, suggestions
```

## Good to know

- **Game replays (admin only):** every game (online, vs the computer, Dynasty; not the tutorial) is recorded by the host's browser with `createRecorder()` in `src/game/replay.js`: 5 frames a second, each frame only stores what changed, then it's gzip'd (about 25 KB a minute) and uploaded with `save_replay()` when the game ends or when someone leaves after 20+ seconds. Online games can only be saved by the host, once. The `replays` table has no policies (players can't read it); ADMIN > REPLAYS searches a player's name (`admin_replays`) and plays a game from either player's own view (`admin_replay` + `watchReplay()`), with pause and 1x/2x/4x. Each player's 10 newest games are kept, nothing older than 14 days (`_replay_prune`). The coin toss and vote popups aren't in replays (they're page popups, not part of the field). Players are told in the chat rules (tutorial) that games are recorded.
- **Main menu buttons:** `src/menu-fx.js` has the 8x8 pixel button icons (`pxIcon()`), the hover glow color (`teamGlow()`, your jersey color; very dark jerseys glow gold) and the BUTTON EFFECTS setting (`menu-fx` in localStorage, switched in SETTINGS). Styles: the 'main menu buttons' block at the end of `src/style.css`; the shine streaks and PLAY pulse are under `.menu.fx`. The stadium show behind the menu (`src/stadium.js`) is flame cannons only; the fireworks code is still there but never starts.
- **Sharp graphics:** the game is laid out in 960x540 units, but `Renderer.fitCanvas()` in `src/game/render.js` sizes the canvas to its real on-screen size times the screen's pixel density and scales the drawing to match, so the field and players stay sharp on any screen. Mouse/touch positions still come in 960x540 units.
- **Online sync:** the player who waited longest (the host) runs the game, and the other player's moves are sent to the host. The host's browser reports the final score, so a determined cheater who is hosting could fake a result. Add server-side checks before ranks matter a lot.
- **Free-tier limits:** Supabase's free plan caps live messages. Each match uses about 15–20 messages per second, so expect roughly 5 matches at once on the free tier. Upgrade the plan if the game gets popular.
- **Coming later:** exclusive colors and patterns that cost rank. Jersey colors are stored as names in `profiles.jersey_color`, so new ones can be added to `JERSEY_COLORS` in `src/constants.js` and to the color check in `schema.sql`.
