// api/login.js
//
// Starts the Discord OAuth flow. Redirects the browser to Discord's own
// consent screen - we never see the person's password, Discord handles
// auth entirely and just hands us back a short-lived code afterward.

const crypto = require("crypto");

module.exports = (req, res) => {
  const { DISCORD_CLIENT_ID, DISCORD_REDIRECT_URI } = process.env;

  if (!DISCORD_CLIENT_ID || !DISCORD_REDIRECT_URI) {
    res
      .status(500)
      .send(
        "Login isn't configured yet - DISCORD_CLIENT_ID and/or DISCORD_REDIRECT_URI env vars are missing. See README.md's login setup section."
      );
    return;
  }

  // Random state, stored in a short-lived cookie, checked again in
  // /api/callback - standard OAuth CSRF protection so nobody can trick a
  // logged-in staff member into completing an attacker's login flow.
  const state = crypto.randomBytes(16).toString("hex");

  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    redirect_uri: DISCORD_REDIRECT_URI,
    response_type: "code",
    // identify: who they are. guilds.members.read: lets us check their
    // roles in your server so we can decide if they're staff.
    scope: "identify guilds.members.read",
    state,
    prompt: "consent",
  });

  res.setHeader("Set-Cookie", `dpm_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Max-Age=600; Path=/`);
  res.writeHead(302, { Location: `https://discord.com/oauth2/authorize?${params.toString()}` });
  res.end();
};
