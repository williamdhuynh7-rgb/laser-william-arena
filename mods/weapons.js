// =============================================================
//  mods/weapons.js · THE ARMORY            🔒 starts LOCKED
//
//  Two kinds of change in this file:
//   · NUMBERS (STEPS 1 and 2): how a blaster feels. You change
//     the numbers, the names and your reason.
//   · CODE (STEP 3): what your blaster DOES when it hits. You say
//     it in words to ChatGPT ("freeze the rival for 1 second"),
//     it writes the onHit function, you paste back the WHOLE file.
//     If the code has a mistake, the game keeps running and the
//     Locks panel (key L) shows the line to copy back to ChatGPT.
//
//  damage  = how much one laser hit takes from a rival.
//            A normal rival has 100 health.       → 10 to 60
//  rpm     = shots per minute (rounds per minute) → 300 to 1200
//  magSize = shots before you must reload         → 10 to 60
//
//  DPS (damage per second) = damage × rpm ÷ 60
//  Keep DPS between 250 and 450. Strong hits OR fast shots:
//  a good blaster trades one for the other.
//
//  reason  = WHY you chose these numbers, in your own words.
//            At least 5 words. Your teacher reads it.
// =============================================================

// STEP 1 · Unlock the Armory. This blaster copies the rifle
// and goes on key 1.
export const armory = {
  name: "Laser Rifle",
  damage: 25,
  rpm: 750,
  magSize: 15,
  reason: "It makes the game fair by making it not too underpowered or overpowered",
};

// STEP 2 · Your own blaster, on key 4.
//  base = which blaster it copies: "smg", "rifle" or "pistol"
//  glow = the colour of its lasers, like "#00ffcc"
//  Same number ranges and the same DPS rule as STEP 1.
export const myBlaster = {
  name: "Zinc Swift",
  base: "smg",
  damage: 30,
  rpm: 700,
  magSize: 30,
  glow: "#00ffcc",
  reason: "Strong hits but a slower fire rate so it stays fair",
};

// EXTRA (only if you finish early) · a twin on key 3: same DPS,
// opposite feel. Ask ChatGPT to add `export const twinBlaster`
// with the same fields as myBlaster. Key 3 is free until then.

// STEP 3 · CODE · What happens when YOUR blaster (key 4) hits a rival?
//  Tell ChatGPT in words: "freeze it for 1 second", "push it back",
//  "bounce to the next rival"… It writes the code inside onHit and
//  gives you back this WHOLE file. The api it may use is in HOOKS.md.
export function onHit(rival, shot, api, player) {
  if (shot.part === "head") {
    api.freeze(rival, 1);
    api.say("FROZEN", rival);
  }
}
