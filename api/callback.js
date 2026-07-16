// api/callback.js
//
// Discord redirects here after the person approves (or denies) the login
// request. We exchange the one-time code for an access token, look up who
// they are, check whether they hold an allowed admin role in your server
// (or are individually allowlisted by Discord ID), and only then issue a
// session cookie.

const { parseCookies, createSessionCookie } = require("./_session");

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

module.exports = async (req, res) => {
  const url = new URL(req.url, `https://${req.headers.host}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookies = parseCookies(req.headers.cookie);

  const {
    DISCORD_CLIENT_ID,
    DISCORD_CLIENT_SECRET,
    DISCORD_REDIRECT_URI,
    DISCORD_GUILD_ID,
    ADMIN_ROLE_IDS,
    ADMIN_USER_IDS,
    SESSION_SECRET,
  } = process.env;

  if (!DISCORD_CLIENT_ID || !DISCORD_CLIENT_SECRET || !DISCORD_REDIRECT_URI || !SESSION_SECRET) {
    res
      .status(500)
      .send("Login isn't fully configured yet - missing one of DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET / DISCORD_REDIRECT_URI / SESSION_SECRET.");
    return;
  }

  if (!code || !state || !cookies.dpm_oauth_state || state !== cookies.dpm_oauth_state) {
    res.status(400).send('Login failed (missing or mismatched state - possibly expired). <a href="/api/login">Try again</a>.');
    return;
  }

  try {
    // 1. Exchange the code for an access token.
    const tokenResp = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: "authorization_code",
        code,
        redirect_uri: DISCORD_REDIRECT_URI,
      }),
    });
    if (!tokenResp.ok) throw new Error(`Token exchange failed: ${tokenResp.status} ${await tokenResp.text()}`);
    const tokenData = await tokenResp.json();

    // 2. Who are they?
    const userResp = await fetch("https://discord.com/api/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!userResp.ok) throw new Error(`Fetching user failed: ${userResp.status}`);
    const user = await userResp.json();

    // 3. Are they allowed in? Either an individually allowlisted Discord
    // ID, or holding one of the configured admin roles in your server.
    const allowedUserIds = (ADMIN_USER_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
    const allowedRoleIds = (ADMIN_ROLE_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);

    let allowed = allowedUserIds.includes(user.id);

    if (!allowed && DISCORD_GUILD_ID && allowedRoleIds.length) {
      const memberResp = await fetch(`https://discord.com/api/users/@me/guilds/${DISCORD_GUILD_ID}/member`, {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (memberResp.ok) {
        const member = await memberResp.json();
        const roleIds = member.roles || [];
        allowed = allowedRoleIds.some((r) => roleIds.includes(r));
      }
      // If memberResp isn't ok (e.g. they're not in the server, or the
      // scope wasn't granted), `allowed` just stays false - handled below.
    }

    if (!allowed) {
      res.setHeader("Set-Cookie", "dpm_oauth_state=; Max-Age=0; Path=/");
      res
        .status(403)
        .send(
          `You're logged in as ${user.username}, but that account doesn't have admin access. ` +
            `Ask a leader to add your role to ADMIN_ROLE_IDS, or your Discord ID (${user.id}) to ADMIN_USER_IDS, in Vercel's environment variables.`
        );
      return;
    }

    // 4. Issue the session and send them to the dashboard.
    const sessionToken = createSessionCookie({ id: user.id, username: user.username }, SESSION_SECRET, SESSION_TTL_MS);
    res.setHeader("Set-Cookie", [
      `dpm_session=${sessionToken}; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; Path=/`,
      "dpm_oauth_state=; Max-Age=0; Path=/",
    ]);
    res.writeHead(302, { Location: "/admin" });
    res.end();
  } catch (err) {
    console.error("OAuth callback error", err);
    res.status(500).send("Something went wrong during login. Please try again.");
  }
};
