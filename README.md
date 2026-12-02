# Gridiron Rank

A retro arcade American football game where your **rank is the main menu**. Everyone starts at **1**. Win an online match and you take a percentage of your opponent's rank.

## How to play

| | |
|---|---|
| **Run** | Before the snap, click the running back highlighted in **blue**. Steer with **WASD** (he keeps running forward on his own). |
| **Pass** | Click and **hold the quarterback**, drag the mouse **left (back)** for power, move it **up/down** to aim, then **release** to throw. **WASD** moves the QB while he holds the ball. |
| **Defense** | Defenders are AI. Press **Q** to take control of the defender nearest the ball (press again to switch), then move him with **WASD**. Run into the ball carrier to tackle. |
| **4th down** | Choose **Go for it**, **Punt** or **Field goal** (within 57 yards). |
| **Match** | Two halves of 2:00. The clock only runs during plays. Touchdowns are worth 7 (extra point included). |

**Coin toss:** the player who waited longest in the queue calls heads or tails. Whoever wins the toss picks offense or defense. The other team gets the ball to start the 2nd half.

**Rank:** the winner takes **10%** of the loser's rank, plus **5% for every 7 points** of winning margin, up to **40%**. Ties don't change rank. Quitting counts as a loss. If your opponent disconnects for 20+ seconds, you can claim the win.

If nobody else is in the queue after 30 seconds, you can play a practice game against the computer (rank doesn't change).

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

### 3. Make yourself the admin (to read suggestions)

1. Open your game and **sign up** with your username.
2. In Supabase **SQL Editor**, run (with your username):
   ```sql
   update public.profiles set is_admin = true where username = 'yourname';
   ```
3. Log out and back in. An **INBOX** button appears on your menu, and suggestions are also at `/admin`.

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
src/main.js              menu (rank number), login, settings, suggestions, admin, queue
src/game/engine.js       football rules, physics and AI (runs on the host)
src/game/render.js       retro pixel graphics
src/game/input.js        WASD / Q / mouse passing controls
src/game/match.js        game loop, online sync, coin toss & 4th-down menus, results
src/constants.js         jersey colors, clock lengths
supabase/schema.sql      database: profiles, ranks, matchmaking, suggestions
```

## Good to know

- **Online sync:** the player who waited longest (the host) runs the game, and the other player's moves are sent to the host. The host's browser reports the final score, so a determined cheater who is hosting could fake a result. Add server-side checks before ranks matter a lot.
- **Free-tier limits:** Supabase's free plan caps live messages. Each match uses about 15–20 messages per second, so expect roughly 5 matches at once on the free tier. Upgrade the plan if the game gets popular.
- **Coming later:** exclusive colors and patterns that cost rank. Jersey colors are stored as names in `profiles.jersey_color`, so new ones can be added to `JERSEY_COLORS` in `src/constants.js` and to the color check in `schema.sql`.
