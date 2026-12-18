// =============================================================
//  mods/look.js · YOUR LOOK
//
//  The game has two looks:
//    "realistic"  like a real place
//    "blocky"     boxes and flat colours, like a block game
//  Change style: below, press "Commit changes", wait 1-2 minutes,
//  then reload your game. (Quick test: the Look button in the
//  Locks panel, key L.) The look changes how things LOOK, never
//  how hard a blaster hits or how rivals think.
//
//  Every line you can change (blocky look):
//    style        "realistic" or "blocky" (with the quotes)
//    sky          colour of the sky, like "#8fd3ff"
//    floor        colour of the ground
//    walls        colour of buildings and walls
//    crates       colour of most boxes
//    crates2      colour of the other kind of box
//    gun          the bright colour on your blaster
//    brightness   0.5 dim ... 1.6 very bright
//    clouds       0 to 30 boxy clouds
//    laserWidth   thickness of the beams, 0.03 to 0.2
//    studs        true / false: little bumps on floor and boxes
//    labels       true / false: words on the boxes
//    crateWords   up to 8 words, 10 letters each
//    face         true / false: a smiley on every head
//    hud          true / false: chunky blocky buttons and bars
//
//  Colours are a # and 6 letters or numbers. Numbers and
//  true/false have no quotes. Every line ends with a comma.
//  If something is wrong, the game keeps running and the Locks
//  panel tells you which line to fix.
// =============================================================

export const look = {
  style: "realistic", // "realistic" or "blocky"

  // blocky look: these are the starting values, change them
  sky: "#8fd3ff",
  floor: "#7f94ad",
  walls: "#d9b98a",
  crates: "#f0892a",
  crates2: "#3f7fd0",
  gun: "#ff7a1a",
  brightness: 1,
  clouds: 12,
  laserWidth: 0.07,
  studs: true,
  labels: true,
  crateWords: ["CRATE", "BLOCK 6x6", "TOY", "ARENA"],
  face: true,
  hud: true,
};
