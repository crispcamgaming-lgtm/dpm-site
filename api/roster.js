// api/roster.js
//
// Pulls roster data from the "Website" tab of the same Google Sheet your
// Discord bot's /website roster onboard|move|loa|remove|return commands
// write to. Staff manage the roster entirely from Discord - this endpoint
// just reads whatever the bot last wrote.
//
// ONE-TIME SETUP (read side, on top of the bot side in roster.py):
//   1. In the same spreadsheet the bot uses (ROSTER_SPREADSHEET_ID in the
//      bot's .env), make sure there's a tab named exactly "Website" with
//      header row: Callsign | Name | Rank | Discord ID | Status | Region |
//      Timezone | Date Promoted | Date Joined | Notes | Strikes
//      (Strikes must be TRUE/FALSE on every real row - that's how the bot
//      tells a data row apart from a section-title row.)
//   2. Pre-fill exactly 10 rows for Command with Rank set to each of:
//      Chancellor - Owner, General, Generalleutnant - Lt. General,
//      General-Major, Brigade-General, Oberst - Colonel,
//      Oberstleutnant - Lt. Colonel, Major, Stabshauptmann - Staff Captain,
//      Hauptmann - Captain
//      ...with Name/Discord ID left blank (= vacant) and Strikes = FALSE.
//      Officer/Enlisted rows don't need to be pre-added - the bot creates
//      a row automatically the first time someone's onboarded into one.
//   3. File -> Share -> Publish to web -> select the "Website" sheet ->
//      format CSV -> Publish.
//   4. In Vercel: Settings -> Environment Variables -> add
//        ROSTER_SHEET_ID = <the spreadsheet id from the sheet's URL>
//      then redeploy.

const COMMAND_RANKS = [
  "Chancellor - Owner",
  "General",
  "Generalleutnant - Lt. General",
  "General-Major",
  "Brigade-General",
  "Oberst - Colonel",
  "Oberstleutnant - Lt. Colonel",
  "Major",
  "Stabshauptmann - Staff Captain",
  "Hauptmann - Captain",
];

const OFFICER_RANKS = ["Oberleutnant - 1st Lieutenant", "Leutnant - 2nd Lieutenant", "Oberfahnrich - Leading Ensign"];

const ENLISTED_RANKS = [
  "Feldwebel - Staff Sergeant",
  "Unteroffizier - Sergeant",
  "Korporal - Corporal",
  "Obergefreiter - Private First Class",
  "Gefreiter - Private",
  "Soldat - Recruit",
];

function emptyCommand() {
  return COMMAND_RANKS.map((rankName, i) => ({ rankNumber: i + 1, rankName, member: null, status: null }));
}

// Minimal RFC4180 CSV parser (handles quoted fields with embedded commas/newlines).
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function rowsToObjects(rows) {
  // Find the header row the same way the bot does: the first row that
  // contains "Strikes" (rather than assuming row 1, in case a title row
  // sits above it).
  const headerIdx = rows.findIndex((r) => r.some((cell) => cell.trim().toLowerCase() === "strikes"));
  if (headerIdx === -1) return [];
  const header = rows[headerIdx].map((h) => h.trim().toLowerCase());
  return rows.slice(headerIdx + 1).map((r) => {
    const obj = {};
    header.forEach((c, idx) => (obj[c] = (r[idx] || "").trim()));
    return obj;
  });
}

// Google's "publish to web" CSV export matches the `sheet=` name exactly,
// case-sensitive - so a tab literally named "website" won't be found by a
// request for "Website". Try the common casings people actually use rather
// than forcing everyone to rename their tab just so.
async function fetchSheetCsv(sheetId) {
  const candidates = ["Website", "website", "WEBSITE"];
  let lastError;
  for (const name of candidates) {
    try {
      const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`;
      const resp = await fetch(url);
      if (resp.ok) {
        const text = await resp.text();
        // Google returns a 200 with an HTML error page for an unknown sheet
        // name instead of a real error status, so double check it's CSV.
        if (!text.trim().startsWith("<")) return text;
      }
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error("Could not find a 'Website' tab (tried Website / website / WEBSITE)");
}

module.exports = async (req, res) => {
  const sheetId = process.env.ROSTER_SHEET_ID;

  if (!sheetId) {
    res.status(200).json({
      error: "not_configured",
      message: "ROSTER_SHEET_ID env var isn't set yet - showing placeholder data.",
      command: emptyCommand(),
      officers: [],
      enlisted: [],
    });
    return;
  }

  try {
    const csvText = await fetchSheetCsv(sheetId);
    const records = rowsToObjects(parseCsv(csvText));

    // A row only counts as a real slot if Strikes is TRUE/FALSE - same
    // "is this a data row or a section title" rule the bot uses.
    const slots = records.filter((r) => ["true", "false"].includes((r.strikes || "").toLowerCase()));

    const isFilled = (r) => (r.name || "").trim() || (r["discord id"] || "").trim();
    const statusOf = (r) => (r.status && r.status.toLowerCase() === "loa" ? "LOA" : null);

    const command = COMMAND_RANKS.map((rankName, i) => {
      const row = slots.find((r) => r.rank === rankName && isFilled(r));
      return {
        rankNumber: i + 1,
        rankName,
        member: row ? row.name || `<@${row["discord id"]}>` : null,
        status: row ? statusOf(row) : null,
      };
    });

    function buildOpenTier(rankList) {
      return rankList.map((rankName) => ({
        rankName,
        members: slots
          .filter((r) => r.rank === rankName && isFilled(r))
          .map((r) => ({ name: r.name || `<@${r["discord id"]}>`, badge: r.callsign || null, status: statusOf(r) })),
      }));
    }

    res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");
    res.status(200).json({
      command,
      officers: buildOpenTier(OFFICER_RANKS),
      enlisted: buildOpenTier(ENLISTED_RANKS),
    });
  } catch (err) {
    console.error("Roster fetch error", err);
    res.status(200).json({
      error: "fetch_failed",
      message: "Could not load live roster data right now.",
      command: emptyCommand(),
      officers: [],
      enlisted: [],
    });
  }
};
