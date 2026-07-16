// lib/roster-data.js
//
// Single source of truth for the public roster. Storage lives entirely on
// the website now (Vercel KV) - no Google Sheet, no header-row parsing.
// The bot writes here through /api/roster-admin, and the public
// /api/roster reads the exact same store.
//
// Every rank (Command included) gets a fixed number of seats
// (DEFAULT_SLOTS_PER_RANK, 50 unless overridden per-rank below) instead of
// Command being capped at 1 and Officer/Enlisted being uncapped like the
// old sheet-based setup. Adjust SLOT_OVERRIDES if you want a specific rank
// (e.g. Chancellor) to have fewer seats than the default.

const { kv } = require("@vercel/kv");

const STORE_KEY = "dpm:roster:v1";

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

const ALL_RANKS = [...COMMAND_RANKS, ...OFFICER_RANKS, ...ENLISTED_RANKS];

const DEFAULT_SLOTS_PER_RANK = 50;
const SLOT_OVERRIDES = {
  // "Chancellor - Owner": 1,
};

function slotsFor(rank) {
  return SLOT_OVERRIDES[rank] || DEFAULT_SLOTS_PER_RANK;
}

function emptySlot(rank, index) {
  return {
    rank,
    slot: index + 1,
    discordId: "",
    name: "",
    callsign: "",
    status: "",
    region: "",
    timezone: "",
    datePromoted: "",
    dateJoined: "",
    notes: "",
    strikes: false,
  };
}

function emptyStore() {
  const ranks = {};
  for (const rank of ALL_RANKS) {
    ranks[rank] = Array.from({ length: slotsFor(rank) }, (_, i) => emptySlot(rank, i));
  }
  return { ranks };
}

async function loadStore() {
  const stored = await kv.get(STORE_KEY);
  const store = stored && stored.ranks ? stored : emptyStore();

  // Backfill any ranks/slots added since this store was first written
  // (e.g. you raise DEFAULT_SLOTS_PER_RANK later) without touching
  // existing data.
  let changed = !stored;
  for (const rank of ALL_RANKS) {
    if (!store.ranks[rank]) {
      store.ranks[rank] = [];
      changed = true;
    }
    const want = slotsFor(rank);
    while (store.ranks[rank].length < want) {
      store.ranks[rank].push(emptySlot(rank, store.ranks[rank].length));
      changed = true;
    }
  }
  return { store, changed };
}

async function saveStore(store) {
  await kv.set(STORE_KEY, store);
}

function isFilled(slot) {
  return !!((slot.discordId && slot.discordId.trim()) || (slot.name && slot.name.trim()));
}

function findByDiscordId(store, discordId) {
  const id = String(discordId);
  for (const rank of ALL_RANKS) {
    const slot = store.ranks[rank].find((s) => s.discordId === id);
    if (slot) return slot;
  }
  return null;
}

function findOpenSlot(store, rank) {
  const list = store.ranks[rank];
  if (!list) return null;
  return list.find((s) => !isFilled(s)) || null;
}

function clearSlot(slot) {
  Object.assign(slot, {
    discordId: "",
    name: "",
    status: "",
    region: "",
    timezone: "",
    datePromoted: "",
    dateJoined: "",
    notes: "",
    strikes: false,
  });
}

function today() {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
}

module.exports = {
  STORE_KEY,
  COMMAND_RANKS,
  OFFICER_RANKS,
  ENLISTED_RANKS,
  ALL_RANKS,
  slotsFor,
  emptyStore,
  loadStore,
  saveStore,
  isFilled,
  findByDiscordId,
  findOpenSlot,
  clearSlot,
  today,
};
