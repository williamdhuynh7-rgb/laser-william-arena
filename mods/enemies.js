// =============================================================
//  mods/enemies.js · RIVALS & WAVES        🔒 starts LOCKED
//
//  A rival is a computer player. It thinks in STATES:
//  patrol → chase → attack. You choose its numbers.
//
//  look   = "vanguard", "irregular" or "breacher"
//  health = how many hit points it has        → 50 to 300
//  speed  = 1 is normal speed                  → 0.5 to 2
//  damage = how much one of its hits takes
//           from you (you have 100)            → 2 to 25
//  size   = 1 is normal size                   → 0.8 to 1.25
//  tint   = its colour, like "#ff5533"
//  sightRange  = PATROL → CHASE: it chases you when you are
//                closer than this many metres          → 10 to 60
//  attackRange = CHASE → ATTACK: it tags at you when you are
//                closer than this. Smaller than sightRange → 5 to 40
//  You can have 1 to 4 rival types. Press T in the game to see
//  each rival's state and its two ranges.
// =============================================================

export const rivals = [
  {
    id: "sprinter",
    look: "vanguard",
    health: 100,
    speed: 1,
    damage: 10,
    size: 1,
    tint: "#ff5533",
    sightRange: 40,
    attackRange: 25,
  },
];

// WAVES · groups of rivals that come one after another.
//  rival = the id of a rival from the list above
//  count = how many rivals in this wave         → 1 to 8
//  delay = seconds of rest before it starts     → 0 to 20
//  Make 3 to 6 waves. Think of a curve: easy start, harder end.
//  The last wave needs more rivals than the first one.
export const waves = [
  { rival: "sprinter", count: 2, delay: 0 },
  { rival: "sprinter", count: 3, delay: 0 },
  { rival: "sprinter", count: 4, delay: 0 },
];

// reason = WHY these rivals and waves make a fun curve.
// At least 5 words. Your teacher reads it.
export const reason = "slow rival so new players can learn";

// THINK · CODE · How does a rival decide what to do?
//  Runs 4 times a second for every rival. Tell ChatGPT in words:
//  "dodge when I am close", "run away when its health is low"…
//  No order = the rival keeps its normal patrol → chase → attack.
export function think(rival, player, api) {
  if (api.distance(rival, player) < 15) {
    api.dodge(rival);
  }
}
