// api/_session.js
//
// Shared cookie/session helpers. Not a route itself - Vercel skips files
// prefixed with "_" inside /api when building routes.
//
// Session cookie is a signed, stateless token: base64url(JSON payload) +
// "." + HMAC-SHA256(payload, SESSION_SECRET), so there's no database
// needed to track logins - anyone holding a valid signature genuinely was
// issued that cookie by /api/callback after we verified their Discord role.

const crypto = require("crypto");

function parseCookies(header) {
  const out = {};
  (header || "").split(";").forEach((pair) => {
    const idx = pair.indexOf("=");
    if (idx === -1) return;
    const k = pair.slice(0, idx).trim();
    const v = pair.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function sign(payloadB64, secret) {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

function createSessionCookie({ id, username }, secret, ttlMs) {
  const exp = Date.now() + ttlMs;
  const payloadB64 = Buffer.from(JSON.stringify({ id, username, exp })).toString("base64url");
  const sig = sign(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

function verifySession(req) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null;

  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.dpm_session;
  if (!token) return null;

  const dot = token.lastIndexOf(".");
  if (dot === -1) return null;
  const payloadB64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expected = sign(payloadB64, secret);
  // Constant-time compare so this can't be timing-attacked.
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

module.exports = { parseCookies, createSessionCookie, verifySession };
