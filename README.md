# Deutsch Paramilitary Website

Plain static site (no build step) + one serverless function for the live roster. Deploys straight to Vercel like your authgate project.

## Pages
- `/` — Home
- `/about` — About / rank structure overview
- `/recruitment` — Join steps + Discord CTA (update the invite link in `recruitment.html`)
- `/roster` — Live roster, read straight from the same Google Sheet your Discord bot manages

## How it all connects
Your Discord bot now has a `/website roster` command group:

| Command | What it does |
|---|---|
| `/website roster onboard` | Add a member to the website roster at a given rank |
| `/website roster move` | Change a member's rank |
| `/website roster loa` | Mark a member as on LOA (they still show, tagged "(LOA)") |
| `/website roster return` | Clear LOA, back to active |
| `/website roster remove` | Remove a member, freeing their seat |

Staff run these in Discord — the site never needs a redeploy, it just reads whatever's currently in the sheet (cached ~30s).

**Command ranks (Chancellor → Hauptmann, 01–010)** are capped at exactly one person each — the sheet has one pre-made row per rank, and onboard/move only ever fill an existing empty row for those ranks, never create a second one.

**Officer & Enlisted ranks are uncapped** — the bot creates a brand new row automatically the first time someone's onboarded into one, so there's no limit.

## 1. Deploy the website to Vercel
1. Push this folder to a new GitHub repo (or upload directly in the Vercel dashboard)
2. In Vercel: **Add New Project** → import the repo → deploy (no build settings needed)
3. Note your production domain (Settings → Domains)

## 2. One-time Google Sheet setup
This site reads the **same spreadsheet** your bot already writes to (`ROSTER_SPREADSHEET_ID` in the bot's `.env`).

1. Open that spreadsheet, add a new tab named exactly `Website`
2. Row 1 headers, exactly: `Callsign | Name | Rank | Discord ID | Status | Region | Timezone | Date Promoted | Date Joined | Notes | Strikes`
3. Paste in the 10 starter rows from `roster-template.csv` (already filled in with your current chain of command) — these are the fixed Command seats
4. Make sure the bot's Google service account (the `client_email` in its service-account JSON) has **Editor** access to this spreadsheet — it already should, since it's the same sheet the bot uses for other rosters
5. File → Share → **Publish to web** → select the `Website` sheet specifically → format **CSV** → Publish
6. Copy the Sheet ID from the URL (between `/d/` and `/edit`)
7. In Vercel: **Settings → Environment Variables** → add `ROSTER_SHEET_ID` = that ID → redeploy

Until this is done, `/roster` shows all Command seats as "Vacant" and no error — it just has nothing to read yet.

## 3. Deploy the updated bot
The bot changes are in `roster.py` and `bot.py` (new `/website roster` commands). Re-upload the bot folder to Discloud and redeploy like normal — no new env vars needed on the bot side, it reuses `ROSTER_SPREADSHEET_ID` and the existing service account.

## 4. Set up the Admin login gate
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

## 5. Swap in real assets any time
- `/public/assets/logo.png` — your crest
- `/public/assets/bg1.jpg`, `bg2.jpg`, `bg3.jpg` — hero/section backgrounds
- Replace the placeholder Discord invite in `recruitment.html` (search for `REPLACE_WITH_YOUR_INVITE`)

## Notes
- No npm packages, no build step for the site — static HTML/CSS/vanilla JS plus one Node serverless function
- Reads via the Sheets "publish to web" CSV export — no API key/service account needed on the website side, only the bot needs write credentials
