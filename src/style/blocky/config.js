import { Color } from 'three';
/**
 * BLOCKY LOOK · the numbers you can change.
 *
 * Colours are "#rrggbb". Sizes are in metres (the player is 1.8 tall).
 * Safe to edit: every colour and every size in this file.
 * Do NOT rename the keys on the left: the other blocky files read them.
 */
export const BLOCKY = {
  // ---- extras the blocky world uses (mods/look.js can change most of these) ----
  floor: '#7f94ad', road: '#667689', walls: '#d9b98a', crates: '#f0892a', crates2: '#3f7fd0',
  studs: true, labels: true, face: true, hud: true,
  crateWords: ['CRATE', 'BLOCK 6x6', 'TOY', 'ARENA'],
  brightness: 1,
  accent: '#ff7a1a', // bright colour on the blaster
  // ---- sky and light ------------------------------------------------------
  sky: '#8fd3ff', // the colour behind everything
  fog: '#b9e4ff', // far things fade into this
  fogNear: 70, // metres where the fade starts
  fogFar: 260, // metres where it is complete
  sunColour: '#fff4d6',
  sunStrength: 1.2, // 0 = no sun, 4 = very strong
  shade: '#9d99a2', // colour of the shadow side (the ground bounce)
  skyLight: '#e6f0ff', // colour of the light from the sky
  shadeStrength: 1.3, // 0 = black shadows, 3 = almost no shadows
  clouds: 14, // how many boxy clouds (0 = none)

  // ---- lasers ---------------------------------------------------------------
  laserWidth: 0.07, // thickness of a laser beam (metres)
  laserLife: 0.18, // seconds a beam stays visible

  // ---- the arena: one flat colour for each kind of surface ----------------
  surfaces: {
    concrete: '#b9b6ae', concrete_floor: '#a6a39c', brick: '#c0694b', plaster: '#e3cfa5',
    tile: '#6fa5b8', asphalt: '#4a4d55', sand: '#e6cf8f', dirt: '#9a7448', gravel: '#9a9690',
    metal_rust: '#b0643a', metal_painted: '#4f7fc4', metal_brushed: '#b8c0c8', corrugated: '#8a95a0',
    wood: '#b98a52', fabric: '#c9534f', burlap: '#c9b27a', foliage: '#4fae4f', rubber: '#2f3238',
    glass: '#a8e2ff',
  },
  glassOpacity: 0.45,
  otherSurface: '#c8c8c8', // anything not listed above
  keepTintAmount: 0.35, // 0 = pure colours above, 1 = also use the old realistic tints

  // ---- rivals and online players (built from boxes) -----------------------
  // Each rival look gets its own shirt colour. Online players are tinted with their colour.
  looks: {
    vanguard: { shirt: '#e04a3a', pants: '#3a5bb0', hat: '#2b3a67' },
    irregular: { shirt: '#f2c230', pants: '#4a7a3a', hat: '#a53b2a' },
    breacher: { shirt: '#8a4fd0', pants: '#2f3a55', hat: '#3a3d4a' },
  },
  skin: '#f6c453',
  boots: '#3a2f2a',
  visor: '#1b1f2a',
  gun: '#2b2d33',
  body: { // sizes of the pieces (metres)
    torso: [0.40, 0.52, 0.22], // width, height, depth
    head: 0.27,
    limb: 0.11, // arm and leg thickness
    hand: 0.095,
    boot: [0.14, 0.10, 0.26],
  },

  // ---- the blaster you hold -----------------------------------------------
  weapon: {
    // colour of each kind of part (see WEAPON_MATERIALS in weapons/materials.js for the names)
    parts: {
      alu: '#3c4048', alu_fine: '#4a4f58', // receiver and rails
      steel: '#9aa3b0', steel_soot: '#6f7682', steel_bright: '#c8d0da', steel_black: '#23262c', // barrel, bolt, sights
      polymer: '#3a3f4b', polymer_tan: '#59606e', // grip and stock
      rubber: '#20232a',
      brass: '#e0b84a', copper: '#c97a3a',
      glove: '#f6c453', glove_pad: '#f6c453', glove_seam: '#f6c453', // your hands (block yellow, like the rivals)
      sleeve: '#4a8f5a', // your sleeves
    },
    other: '#3c4048', // any part not listed
    smallestPart: 0.007, // parts thinner than this (metres) are left out
  },
};

/**
 * Apply the checked values from mods/look.js (see checkLook in modkit/rules.js).
 * Only keys that passed the check arrive here, so this cannot break the game.
 */
export function applyLook(d = {}) {
  const B = BLOCKY;
  const sun = B.sunStrength, shade = B.shadeStrength;
  for (const k of ['sky', 'floor', 'walls', 'crates', 'crates2', 'clouds', 'laserWidth', 'studs', 'labels', 'face', 'hud', 'crateWords', 'brightness']) {
    if (d[k] !== undefined) B[k] = d[k];
  }
  if (d.sky) B.fog = '#' + new Color(d.sky).lerp(new Color('#ffffff'), 0.4).getHexString();
  if (d.floor) B.road = '#' + new Color(d.floor).multiplyScalar(0.82).getHexString();
  if (d.gun) B.accent = d.gun;
  B.sunStrength = sun * B.brightness;
  B.shadeStrength = shade * B.brightness;
}
