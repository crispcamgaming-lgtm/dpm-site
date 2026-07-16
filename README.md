# Deutsch Paramilitary Website

Plain static site (no build step) + a few serverless functions for the live roster. Deploys straight to Vercel like your authgate project.

## Pages
- `/` — Home
- `/about` — About / rank structure overview
- `/recruitment` — Join steps + Discord CTA (update the invite link in `recruitment.html`)
- `/roster` — Live roster, read straight from this site's own storage (Vercel KV)

## How it all connects
The roster now lives **entirely on this website** — no Google Sheet involved. Data sits in Vercel KV, and there are two API routes:
- `/api/roster` — public, read-only, powers `/roster` and the admin dashboard
- `/api/roster-admin` — the only way to write. Two things are allowed to call it: your logged-in admin session, or the bot (using `BOT_API_KEY`, see below)

Your Discord bot's `/website roster` command group calls `/api/roster-admin` directly instead of touching a spreadsheet:

| Command | What it does |
|---|---|
| `/website roster onboard` | Add a member to the website roster at a given rank |
| `/website roster move` | Change a member's rank |
| `/website roster loa` | Mark a member as on LOA (they still show, tagged "(LOA)") |
| `/website roster return` | Clear LOA, back to active |
| `/website roster remove` | Remove a member, freeing their seat |

Staff run these in Discord — the site never needs a redeploy, it just reads whatever's currently in KV (cached ~15s).

**Every rank gets 50 seats by default** — Command included, not just Officer/Enlisted. Onboard/move fill the first open seat for that rank and fail once all 50 are taken. Want a specific rank to have a different cap (e.g. Chancellor limited to 1)? Edit `SLOT_OVERRIDES` in `lib/roster-data.js`.

## 1. Deploy the website to Vercel
1. Push this folder to a new GitHub repo (or upload directly in the Vercel dashboard)
2. In Vercel: **Add New Project** → import the repo → deploy (no build settings needed, `npm install` picks up `@vercel/kv` automatically)
3. Note your production domain (Settings → Domains)

## 2. Connect Vercel KV (replaces the old Google Sheet setup)
1. In your Vercel project → **Storage** tab → **Create Database** → **KV**
2. Connect it to this project when prompted — this auto-adds `KV_REST_API_URL` / `KV_REST_API_TOKEN` (and a couple other `KV_*` vars) to your environment variables
3. Redeploy so the function picks up the new env vars

That's it — no spreadsheet, no service account, no header row to get wrong. The roster starts out with every rank's 50 seats empty ("Vacant"), and fills in as staff run `/website roster onboard` in Discord.

## 3. Give the bot write access
1. In Vercel → **Settings → Environment Variables**, add `BOT_API_KEY` — any long random string works, for example:
   ```
   8bbdd56225b8344beab9bd9f2d370c93cb892eced39deaca1177a295402275b7
   ```
   (feel free to generate your own instead with `openssl rand -hex 32`)
2. Redeploy
3. In the **bot's** `.env`, set:
   - `WEBSITE_API_BASE_URL` = your production domain, e.g. `https://your-dpm-site.vercel.app` (no trailing slash)
   - `WEBSITE_API_KEY` = the exact same value as `BOT_API_KEY` above

If these two values ever don't match, `/website roster` commands in Discord will fail with an "unauthorized" error — that's the first thing to check if onboarding stops working again.

## 4. Deploy the updated bot
The bot changes are in `website_roster.py` (new), `config.py`, and `bot.py`. Re-upload the bot folder to Discloud and redeploy. The bot's other rosters (DSU, DSK, CVR, Black Directive) are untouched and still use Google Sheets exactly as before — only the public website roster moved off it.

## 5. Set up the Admin login gate
`/admin` is protected by real Discord OAuth - not just a hidden URL. Only people holding an allowed role (or individually allowlisted by Discord ID) in your server can get in.

**In the Discord Developer Portal** (same application as your bot):
1. Go to your application → **OAuth2** (left sidebar)
2. Under **Redirects**, add: `https://YOUR-VERCEL-DOMAIN/api/callback` (use your actual production domain, e.g. the stable one from Domains, not a one-off deployment URL)
3. Copy the **Client ID** (top of the OAuth2 page) and generate/copy the **Client Secret**

**In Vercel** (Settings → Environment Variables), add:
| Variable | Value |
|---|---|
| `DISCORD_CLIENT_ID` | the Client ID from above |
| `DISCORD_CLIENT_SECRET` | the Client Secret from above |
| `DISCORD_REDIRECT_URI` | `https://YOUR-VERCEL-DOMAIN/api/callback` - must exactly match what you added in the portal |
| `DISCORD_GUILD_ID` | your Discord server's ID |
| `ADMIN_ROLE_IDS` | comma-separated role IDs allowed in (e.g. your leadership roles) |
| `ADMIN_USER_IDS` | *(optional)* comma-separated Discord user IDs individually allowlisted, even without one of those roles |
| `SESSION_SECRET` | any long random string (e.g. generate one with `openssl rand -hex 32`) - used to sign login sessions, keep it secret |

Redeploy after adding these. Then visiting `/admin` will bounce anyone not logged in to a "Login with Discord" page, verify their roles against `ADMIN_ROLE_IDS`, and only then let them see the dashboard. Sessions last 12 hours; `/api/logout` clears it early.

## 6. Swap in real assets any time
- `/public/assets/logo.png` — your crest
- `/public/assets/bg1.jpg`, `bg2.jpg`, `bg3.jpg` — hero/section backgrounds
- Replace the placeholder Discord invite in `recruitment.html` (search for `REPLACE_WITH_YOUR_INVITE`)

## Notes
- No build step for the site — static HTML/CSS/vanilla JS, plus a handful of Node serverless functions
- Only one npm dependency (`@vercel/kv`), installed automatically on deploy
- The bot is the only other thing with write access, via `BOT_API_KEY`/`WEBSITE_API_KEY` — the site itself never needs Google credentials
