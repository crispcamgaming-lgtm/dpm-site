// api/roster-admin.js
//
// Every write to the roster goes through here now - the bot's
// /website roster onboard|move|remove|loa|return commands call this
// instead of touching a Google Sheet. Two ways in:
//   - The bot:      header  x-api-key: <BOT_API_KEY>
//   - Admin panel:  the same dpm_session cookie /admin already checks
// The public GET at /api/roster is read-only and needs no auth.
//
// SETUP:
//   1. Vercel dashboard -> your project -> Storage -> Create Database ->
//      KV. Connect it to this project - that auto-injects the
//      KV_REST_API_URL / KV_REST_API_TOKEN env vars @vercel/kv needs.
//   2. Vercel -> Settings -> Environment Variables -> add BOT_API_KEY
//      (any long random string - it just has to match WEBSITE_API_KEY in
//      the bot's .env). Redeploy.

const { verifySession } = require("./_session");
const { loadStore, saveStore, isFilled, findByDiscordId, findOpenSlot, clearSlot, today } = require("../lib/roster-data");

function authorized(req) {
  const key = req.headers["x-api-key"];
  if (key && process.env.BOT_API_KEY && key === process.env.BOT_API_KEY) return true;
  return !!verifySession(req);
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(data || "{}"));
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }
  if (!authorized(req)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  if (!process.env.KV_REST_API_URL) {
    res.status(500).json({ error: "not_configured", message: "Vercel KV isn't connected to this project yet." });
    return;
  }

  const body = await readBody(req);
  const { action, discordId, name, rank, newRank } = body;

  try {
    const { store } = await loadStore();

    if (action === "snapshot") {
      await saveStore(store);
      res.status(200).json({ ranks: store.ranks });
      return;
    }

    if (action === "onboard") {
      if (!discordId || !rank) {
        res.status(400).json({ error: "missing_fields" });
        return;
      }
      if (findByDiscordId(store, discordId)) {
        res.status(409).json({ error: "already_on_roster" });
        return;
      }
      const slot = findOpenSlot(store, rank);
      if (!slot) {
        res.status(409).json({ error: "no_open_slot" });
        return;
      }
      slot.discordId = String(discordId);
      slot.name = name || "";
      slot.status = "Active";
      slot.dateJoined = today();
      slot.datePromoted = today();
      await saveStore(store);
      res.status(200).json({ slot });
      return;
    }

    if (action === "move") {
      const slot = findByDiscordId(store, discordId);
      if (!slot) {
        res.status(404).json({ error: "not_on_roster" });
        return;
      }
      if (slot.rank === newRank) {
        res.status(409).json({ error: "same_rank" });
        return;
      }
      const target = findOpenSlot(store, newRank);
      if (!target) {
        res.status(409).json({ error: "no_open_slot" });
        return;
      }
      const before = { ...slot };
      target.discordId = slot.discordId;
      target.name = slot.name;
      target.callsign = slot.callsign;
      target.status = slot.status && slot.status !== "" ? slot.status : "Active";
      target.region = slot.region;
      target.timezone = slot.timezone;
      target.datePromoted = today();
      target.dateJoined = slot.dateJoined;
      target.notes = slot.notes;
      target.strikes = slot.strikes;
      clearSlot(slot);
      await saveStore(store);
      res.status(200).json({ before, after: target });
      return;
    }

    if (action === "remove") {
      const slot = findByDiscordId(store, discordId);
      if (!slot) {
        res.status(404).json({ error: "not_on_roster" });
        return;
      }
      const before = { ...slot };
      clearSlot(slot);
      await saveStore(store);
      res.status(200).json({ before });
      return;
    }

    if (action === "setLoa" || action === "clearLoa") {
      const slot = findByDiscordId(store, discordId);
      if (!slot) {
        res.status(404).json({ error: "not_on_roster" });
        return;
      }
      slot.status = action === "setLoa" ? "LOA" : "Active";
      await saveStore(store);
      res.status(200).json({ slot });
      return;
    }

    res.status(400).json({ error: "unknown_action" });
  } catch (err) {
    console.error("roster-admin error", err);
    res.status(500).json({ error: "internal_error", message: String((err && err.message) || err) });
  }
};
