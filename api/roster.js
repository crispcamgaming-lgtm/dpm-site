// api/roster.js
//
// Public, read-only roster data - powers /roster and the admin dashboard
// stat cards. Reads straight from Vercel KV (see lib/roster-data.js);
// nothing here talks to Google Sheets anymore. All writes happen through
// /api/roster-admin (the bot's /website roster commands, or the admin
// panel).

const { loadStore, COMMAND_RANKS, OFFICER_RANKS, ENLISTED_RANKS, isFilled } = require("../lib/roster-data");

function group(store, rankList) {
  return rankList.map((rankName) => {
    const slots = store.ranks[rankName] || [];
    const filled = slots.filter(isFilled);
    return {
      rankName,
      capacity: slots.length,
      filled: filled.length,
      members: filled.map((s) => ({
        name: s.name || `<@${s.discordId}>`,
        badge: s.callsign || null,
        status: s.status === "LOA" ? "LOA" : null,
      })),
    };
  });
}

module.exports = async (req, res) => {
  if (!process.env.KV_REST_API_URL) {
    res.status(200).json({
      error: "not_configured",
      message: "Vercel KV isn't connected to this project yet - see the setup notes in api/roster-admin.js.",
      command: [],
      officers: [],
      enlisted: [],
    });
    return;
  }

  try {
    const { store } = await loadStore();
    res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");
    res.status(200).json({
      command: group(store, COMMAND_RANKS),
      officers: group(store, OFFICER_RANKS),
      enlisted: group(store, ENLISTED_RANKS),
    });
  } catch (err) {
    console.error("Roster fetch error", err);
    res.status(200).json({
      error: "fetch_failed",
      message: "Could not load live roster data right now.",
      command: [],
      officers: [],
      enlisted: [],
    });
  }
};
