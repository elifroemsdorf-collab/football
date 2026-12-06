// "What's new" popup. Add a new entry at the TOP of UPDATES whenever features ship:
// players who haven't seen the newest id get the popup the next time they open the game.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const UPDATES = [
  {
    id: 'inventory-tabs',
    title: 'NEW INVENTORY',
    items: [
      'THE INVENTORY HAS TABS NOW: SKINS, HELMET, BALLS, CAPES AND UPGRADES.',
      "COSTUME SKINS (HEROES, CHRISTMAS, STYLE, SANTA, GRINCH) SHOW THE CHARACTER'S FACE, SO THEY'RE EASY TO TELL APART.",
      'THE UPGRADES TAB GOES AWAY ONCE YOUR SWORD IS FULLY UPGRADED (NETHERITE).',
    ],
  },
  {
    id: 'style-collection',
    title: 'STYLE COLLECTION',
    items: [
      'NEW IN THE SHOP: THE STYLE COLLECTION. LAVA, ICE, GALAXY, CAMO, GOLD CHROME AND ZEBRA.',
      'SKINS 40 GOLD, BALLS 20, CAPES 30, OR A FULL SET (SKIN + BALL + CAPE) FOR 80.',
      'CAPES: PICK WHICH CAPE YOU WEAR IN YOUR INVENTORY (THE CHRISTMAS CAPE TOO), OR NO CAPE.',
      'THE NEON SKINS ARE NO LONGER SOLD. IF YOU BOUGHT THEM, YOU KEEP THEM.',
    ],
  },
  {
    id: 'double-coverage-menu',
    title: 'DOUBLE COVERAGE + NEW MENU',
    items: [
      'NO MORE JUST THROWING IT UP! A PASS TO A RECEIVER WITH 2 DEFENDERS WITHIN 3 YARDS IS KNOCKED DOWN 75% OF THE TIME AND INTERCEPTED 15%. ONLY 10% GET CAUGHT.',
      'BEFORE YOU THROW, DOUBLE-COVERED RECEIVERS SHOW A RED "DOUBLE COVERED" TAG. FIND THE OPEN MAN!',
      'THE MAIN MENU GOT A MAKEOVER.',
    ],
  },
  {
    id: 'christmas-crates-field-goal',
    title: 'CHRISTMAS CRATES + FIELD GOALS',
    items: [
      'NEW AT THE TOP OF THE SHOP: THE CHRISTMAS SKIN CRATE (40 GOLD) AND THE CHRISTMAS BALL CRATE (25 GOLD). ONLY UNTIL JAN 10!',
      'SKIN CRATE: CANDY CANE, GINGERBREAD, ELF (COMMON), SNOWMAN, REINDEER (RARE), NUTCRACKER (LEGENDARY).',
      'BALL CRATE: SNOWBALL, GINGERBREAD, PRESENT (COMMON), ORNAMENT, STAR (RARE), TWINKLE LIGHTS (LEGENDARY, LEAVES A TRAIL OF BLINKING LIGHTS).',
      'ODDS: COMMON 60%, RARE 30%, LEGENDARY 10%. GET ONE YOU ALREADY HAVE AND YOU GET HALF THE GOLD BACK.',
      'FIELD GOAL BUTTON (OR G) ABOVE THE GAME CHAT: KICK A FIELD GOAL BEFORE ANY SNAP WHEN YOU ARE IN RANGE, NOT JUST ON 4TH DOWN.',
    ],
  },
  {
    id: 'christmas-presents',
    title: 'CHRISTMAS PRESENTS',
    items: [
      'NEW: F = KNEEL. BEFORE THE SNAP IT RUNS OUT THE CLOCK (-1 YARD). CAUGHT A KICKOFF OR A PICK IN YOUR OWN END ZONE? F = TOUCHBACK.',
      'ON CHRISTMAS EVE, CHRISTMAS DAY AND THE DAY AFTER, OPEN 3 PRESENTS ABOVE THE CHRISTMAS PASS!',
      'PRESENT 1: 1 IN 50 CHANCE OF THE EXCLUSIVE SANTA SKIN. PRESENT 2: 1 IN 5 CHANCE OF 100 GOLD. PRESENT 3: 1 IN 10 CHANCE OF THE CANDY-CANE CHRISTMAS BALL.',
      'NO LUCK? EVERY PRESENT STILL GIVES 10 GOLD.',
    ],
  },
  {
    id: 'hero-balls-2x-weekends',
    title: 'SUPER HEROES + 2X RANK WEEKENDS',
    items: [
      'WEATHER VOTE: AFTER THE WHEEL, IF BOTH PLAYERS VOTE YES THE WEATHER TURNS CLEAR. ONE NO KEEPS IT. (THE COMPUTER SAYS YES HALF THE TIME.)',
      'WHEN THE CLOCK HITS 0:00 BETWEEN PLAYS, THE HALF ENDS RIGHT AWAY. A PLAY THAT IS STILL GOING FINISHES, AND A TOUCHDOWN STILL GETS ITS TRY.',
      '2X RANK WEEKENDS: FROM FRIDAY 4 PM TO SUNDAY MIDNIGHT (CENTRAL), RANK WON, RANK LOST AND GOLD ARE ALL DOUBLED.',
      'NEW SUPER HEROES SECTION IN THE SHOP: HERO FOOTBALLS FOR 30 GOLD EACH, OR A HERO PACK (SKIN + FOOTBALL) FOR 70.',
      'WEB BALL: SPITS A WEB AT THE SNAP AND LEAVES A WEB LINE FROM THE QB UNTIL THE PLAY ENDS. REPULSOR BALL: SAME, WITH A GLOWING BEAM.',
      'CLAW BALL, THUNDER HAMMER AND TWIN KATANAS: THE BALL BECOMES CLAWS, A HAMMER OR TWO CROSSED SWORDS.',
      'SECOND WARNINGS: AT 20, 15, 10 AND 5 SECONDS LEFT IN EACH HALF, A RED WARNING SHAKES UNDER THE CLOCK.',
    ],
  },
  {
    id: 'overtime-showdown',
    title: 'OVERTIME + OT SHOWDOWN',
    items: [
      'TIED AFTER REGULATION? OVERTIME! NEW COIN TOSS, AND BOTH TEAMS GET THE BALL AT LEAST ONCE, EVEN IF THE FIRST TEAM SCORES A TOUCHDOWN. AFTER THAT THE NEXT SCORE WINS.',
      'OVERTIME PERIODS ARE 2 MINUTES. NO TIES: IT KEEPS GOING (2OT, 3OT...) UNTIL SOMEONE WINS.',
      'NEW MODE: OT SHOWDOWN (NEXT TO PLAY). HEAD TO HEAD IN JUST OVERTIME. RANKED, WITH THE SAME REWARDS AS PLAY.',
      'INTERCEPTIONS: IF A DEFENDER GETS TO THE BALL FIRST AND IS IN FRONT OF THE RECEIVER, HE PICKS IT OFF. DON\'T THROW INTO COVERAGE!',
    ],
  },
  {
    id: 'heroes-thunder-merc',
    title: '2 NEW HERO SKINS',
    items: [
      'THUNDER GOD: STEEL ARMOR, A RED CAPE, A WINGED HELMET AND A HAMMER THAT SPARKS WITH LIGHTNING. 50 GOLD.',
      'MERC: A RED SUIT WITH BLACK EYE PATCHES AND TWO SWORDS ON HIS BACK. 50 GOLD.',
    ],
  },
  {
    id: 'kickoffs-weather-2026',
    title: 'KICKOFFS + WEATHER + AI LEVELS',
    items: [
      'REAL KICKOFFS: TO START EACH HALF AND AFTER EVERY SCORE, THE BALL IS KICKED TO THE END ZONE AND THE RECEIVING TEAM RUNS IT BACK. KICKING? STEER A TACKLER (Q = SWITCH).',
      'WEATHER WHEEL: EVERY GAME STARTS WITH A SPIN. CLEAR, RAIN, SNOW, WIND OR FOG, AND EACH ONE CHANGES HOW THE GAME PLAYS.',
      'PLAY THE COMPUTER ON EASY (PRACTICE), MEDIUM (WIN = 5 GOLD + A PASS WIN) OR HARD (RANKED, LIKE AN ONLINE GAME).',
      'NO ONE TO PLAY? AFTER 10 SECONDS IN THE QUEUE YOU CAN PLAY THE COMPUTER.',
      'INTERCEPTIONS ARE MORE COMMON: UNDERCUT ROUTES, FLOATERS, RUSHED THROWS AND TIPPED BALLS GET PICKED.',
      'SANTA FLIES OVER THE STADIUM ON THE MENU DURING THE HOLIDAYS!',
    ],
  },
  {
    id: 'heroes-2026',
    title: 'HERO SKINS + 2-POINT TRIES',
    items: [
      '3 NEW HERO SKINS IN THE SHOP FOR 50 GOLD EACH: WEB SLINGER, IRON TITAN AND CLAW.',
      'AFTER A TOUCHDOWN, KICK THE EXTRA POINT (+1) OR GO FOR 2: ONE PLAY FROM THE 3-YARD LINE.',
      'ONSIDE KICKS! IN THE 2ND HALF, AFTER YOU SCORE, KICK OFF OR TRY AN ONSIDE KICK. IT ONLY WORKS ABOUT 1 IN 20 TIMES.',
    ],
  },
  {
    id: 'leaderboard-skins-2026',
    title: 'LEADERBOARD SKINS',
    items: [
      '#1 ON THE LEADERBOARD WEARS A GOLD CROWN ON THEIR SKIN.',
      '#2 GETS AN ALL-SILVER SKIN AND #3 GETS AN ALL-BRONZE SKIN. EQUIP THEM IN YOUR INVENTORY.',
      'YOU ONLY KEEP THEM WHILE YOU HOLD THAT SPOT. LOSE IT AND THE SKIN COMES OFF UNTIL YOU WIN IT BACK!',
    ],
  },
  {
    id: 'catching-2026',
    title: 'CATCHING UPDATE',
    items: [
      'NO MORE DROPS OR TIPPED BALLS: AN OPEN RECEIVER ALWAYS MAKES THE CATCH.',
      'BROKEN-UP PASSES POP UP IN THE AIR, SO YOU GET A SECOND CHANCE TO CATCH THEM.',
      'INTERCEPTIONS ARE ABOUT HALF AS COMMON.',
      'THE FIELD HAS A BIG SUPERBOWL RIVALS FOOTBALL LOGO AT THE 50.',
      'THE RUNNING BACK ONLY HAS HIS EXTRA SPEED BEHIND THE LINE. PAST IT HE RUNS LIKE A RECEIVER.',
    ],
  },
  {
    id: 'physics-2026',
    title: 'PHYSICS UPDATE',
    items: [
      'PASSES FLY ON A REAL ARC WITH GRAVITY. ANYONE WHOSE HANDS ARE ON THE BALL CAN CATCH IT.',
      'INCOMPLETE PASSES BOUNCE AWAY LIKE A REAL FOOTBALL.',
      'FUMBLES! HARD HITS CAN KNOCK THE BALL LOOSE. RUN OVER IT TO PICK IT UP OR SCOOP AND SCORE.',
      'THE RUNNING BACK IS FASTER THROUGH THE LINE.',
    ],
  },
  {
    id: 'xmas-pass-2026',
    title: 'CHRISTMAS PASS',
    items: [
      'NEW CHRISTMAS PASS ON THE RIGHT OF THE MENU: 20 TIERS, 1 ONLINE WIN = 1 TIER. ENDS JAN 10.',
      'TIERS GIVE 10-25 GOLD. TIER 5: A NEON BALL IN THE COLOR YOU PICK. TIER 10: A CHRISTMAS CAPE WITH SANTA ON THE BACK.',
      'TIER 15: A WOODEN SWORD BALL. EVERY WIN AFTER THAT UNLOCKS AN UPGRADE, ALL THE WAY TO NETHERITE!',
      'TIER 20: THE GRINCH SKIN. YOU CAN ONLY GET IT FROM THE PASS.',
    ],
  },
  {
    id: 'holiday-2026',
    title: 'HOLIDAY UPDATE',
    items: [
      "IT'S SNOWING ON THE MAIN MENU FOR THE HOLIDAYS!",
      'THIS UPDATES MENU: SEE WHAT\'S NEW ANY TIME WITH THE UPDATES BUTTON.',
    ],
  },
  {
    id: 'neon-2026',
    title: 'NEON UPDATE',
    items: [
      'NEW NEON SKIN PACK IN THE SHOP: 9 GLOWING COLORS FOR JERSEYS AND HELMETS.',
      'NEON SKINS ARE 20 GOLD EACH, OR GET ALL 9 IN THE PACK FOR 100 GOLD.',
      'FULLSCREEN BUTTON ON THE MENU AND IN GAMES (IPHONE: ADD TO HOME SCREEN).',
      'LEAVING AN ONLINE GAME NOW COUNTS AS A LOSS, AND YOUR OPPONENT GETS THE WIN.',
    ],
  },
  {
    id: 'duels-2026',
    title: 'DUEL UPDATE',
    items: [
      'SEE WHO IS ONLINE IN THE TOP LEFT OF THE MENU.',
      'CHALLENGE A FRIEND TO A DUEL. WINS GIVE RANKED REWARDS (3 PER OPPONENT EACH DAY).',
    ],
  },
  {
    id: 'mobile-2026',
    title: 'MOBILE UPDATE',
    items: [
      'PLAY ON PHONES AND IPADS WITH THE ON-SCREEN JOYSTICK AND BUTTONS.',
      'NEW PLAY BUTTON: REROLL YOUR ROUTES UP TO 3 TIMES PER DOWN (R KEY).',
    ],
  },
  {
    id: 'shop-2026',
    title: 'SHOP UPDATE',
    items: [
      'SHOP AND INVENTORY BUTTONS ON THE LEFT OF THE MAIN MENU.',
      'PICK YOUR JERSEY AND HELMET COLORS IN YOUR INVENTORY.',
    ],
  },
];

const KEY = 'sbr-updates-seen';
const seenId = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const markSeen = () => { try { localStorage.setItem(KEY, UPDATES[0].id); } catch { /* private mode */ } };

export const hasNewUpdates = () => UPDATES.length > 0 && seenId() !== UPDATES[0].id;

// Open the popup. Entries the player hasn't seen yet get a NEW tag.
export function showUpdates() {
  document.querySelector('.updates-pop')?.remove();
  const seen = seenId();
  const seenAt = UPDATES.findIndex((u) => u.id === seen);
  const isNew = (i) => seenAt === -1 ? i === 0 : i < seenAt;
  const pop = document.createElement('div');
  pop.className = 'duel-pop updates-pop';
  pop.innerHTML = `
    <div class="duel-card updates-card" role="dialog" aria-modal="true" aria-label="Recent updates">
      <h2>WHAT'S NEW</h2>
      <div class="updates-list">
        ${UPDATES.map((u, i) => `
          <section class="update ${isNew(i) ? 'new' : ''}">
            <h3>${esc(u.title)}${isNew(i) ? ' <span class="new-tag">NEW</span>' : ''}</h3>
            <ul>${u.items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          </section>`).join('')}
      </div>
      <button class="btn ok">GOT IT</button>
    </div>`;
  const close = () => { markSeen(); pop.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  pop.addEventListener('click', (e) => { if (e.target === pop) close(); });
  pop.querySelector('.ok').onclick = close;
  document.addEventListener('keydown', onKey);
  document.body.appendChild(pop);
  pop.querySelector('.ok').focus();
}
