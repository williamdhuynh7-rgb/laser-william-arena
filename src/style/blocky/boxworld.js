/**
 * BLOCKY BOX WORLD · the arena as big flat boxes.
 *
 * The realistic buildings and props keep their shapes for physics (hits and
 * lasers use the invisible collision shapes, never what is drawn). Here we
 * draw something else in their place:
 *   - every building = one box per building (+ roof cap and window boxes),
 *   - every prop (crate, barrel, sandbag, tyre…) = one box of the same size,
 *   - the ground keeps its shape but gets a flat colour and a stud pattern,
 *   - crates get a word on their side ("CRATE", "BLOCK"…).
 * The real meshes are moved to a camera layer nobody looks at, so they cost nothing.
 * Colours and switches: config.js / mods/look.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUILDINGS, GATE, SET_PIECES } from '../../world/layout.js';
import { BLOCKY } from './config.js';

const STOREY = 3.3;
const HIDDEN = 7; // a layer no camera draws
const GROUND = { world_sand: 'floor', world_road_dust: 'road', world_asphalt: 'road', world_road_rut: 'road', world_gravel: 'floor2' };

/* ---- flat material with a faint stud / panel pattern, made in code ---------------- */
const mats = new Map();
function flatMat(colour, { studs = false, world = false, frame = false, side } = {}) {
  const key = `${colour}|${studs}|${world}|${frame}|${side ?? 0}`;
  if (mats.has(key)) return mats.get(key);
  const m = new THREE.MeshLambertMaterial({ color: colour, flatShading: true, side });
  m.userData.blocky = true;
  if (BLOCKY.studs) {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBxUv; varying float vBxTop;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          ${world ? 'vBxUv = position.xz; vBxTop = 1.0;' : 'vBxUv = uv; vBxTop = step(0.5, normal.y);'}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBxUv; varying float vBxTop;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 bf = fract(vBxUv); vec2 be = min(bf, 1.0 - bf);
          float edge = min(be.x, be.y);
          ${frame
            ? 'diffuseColor.rgb *= 1.0 - 0.28 * (1.0 - smoothstep(0.05, 0.09, edge));'
            : 'diffuseColor.rgb *= 1.0 - 0.10 * (1.0 - smoothstep(0.0, 0.025, edge));'}
          ${studs
            ? `float r = length(bf - 0.5);
               float disc = 1.0 - smoothstep(0.17, 0.19, r);
               float rim = smoothstep(0.15, 0.19, r) * (1.0 - smoothstep(0.19, 0.23, r));
               diffuseColor.rgb *= 1.0 + vBxTop * (0.10 * disc - 0.14 * rim);`
            : ''}`);
    };
    m.customProgramCacheKey = () => `bx${studs}${world}${frame}`;
  }
  mats.set(key, m);
  return m;
}

/* ---- boxes with UVs in metres, merged per colour ----------------------------------- */
const _m = new THREE.Matrix4();
function boxGeo(sx, sy, sz, cx, cy, cz, base) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  const uv = g.attributes.uv, nor = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    const [a, b] = nx > 0.5 ? [sz, sy] : ny > 0.5 ? [sx, sz] : [sx, sy];
    uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b);
  }
  g.translate(cx, cy, cz);
  g.applyMatrix4(base);
  return g;
}

class Bag {
  constructor() { this.by = new Map(); }
  add(colour, g, studs = true) {
    const k = `${colour}|${studs}`;
    if (!this.by.has(k)) this.by.set(k, { colour, studs, list: [] });
    this.by.get(k).list.push(g);
  }
  meshes() {
    return [...this.by.values()].map(({ colour, studs, list }) => {
      const mesh = new THREE.Mesh(mergeGeometries(list), flatMat(colour, { studs }));
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
  }
}

/* ---- the words on the crates -------------------------------------------------------- */
const labelTex = new Map();
function labelTexture(word) {
  if (labelTex.has(word)) return labelTex.get(word);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#fff6dc'; x.fillRect(0, 0, 256, 96);
  x.strokeStyle = '#2a2a33'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 88);
  x.fillStyle = '#2a2a33'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let size = 58; x.font = `900 ${size}px "Arial Black", Arial, sans-serif`;
  while (x.measureText(word).width > 218 && size > 18) { size -= 4; x.font = `900 ${size}px "Arial Black", Arial, sans-serif`; }
  x.fillText(word, 128, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  labelTex.set(word, t);
  return t;
}

/* ---- what colour is each kind of prop ------------------------------------------------ */
function propColour(name) {
  const n = name.replace(/^prop_/, '');
  const B = BLOCKY;
  if (n === 'crate_a' || n === 'crate_flat') return B.crates;
  if (n === 'crate_b') return B.crates2;
  if (n === 'crate_c') return '#f2c230';
  if (n.startsWith('box_card')) return '#d9b27c';
  if (n === 'barrel_rust' || n === 'gas_bottle') return '#e04a3a';
  if (n === 'barrel_blue') return B.crates2;
  if (n === 'barrel_wood' || n === 'pallet') return '#b9824a';
  if (n === 'bucket') return '#f2c230';
  if (n === 'jerry_can') return '#4cb35a';
  if (n.startsWith('sandbag')) return '#cdb783';
  if (n === 'jersey' || n.startsWith('block')) return '#d2d5dc';
  if (n.startsWith('tyre')) return '#30343c';
  if (n === 'stall') return '#e04a3a';
  if (n === 'wreck') return '#8f6a52';
  if (n === 'planter') return '#5fae5a';
  if (n === 'water_tank') return '#5aa9e6';
  if (n === 'ac_unit' || n === 'sat_dish') return '#e8ecf0';
  return '#c9b08a';
}
const ALLOW = /ac_unit|barrel_|block_|crate_|gas_bottle|jersey|sandbag_|stall|tyre|water_tank|sat_dish|roof_vent|planter|wreck/; // everything else (litter, rocks, planks…) just disappears
const hasLabel = (n) => /^prop_(crate_[abc]|block_big)$/.test(n);

/* ---- build everything once the world exists ------------------------------------------ */
export function buildBoxWorld(scene, worldSys, physics) {
  const wg = scene.children.find((c) => c.name === 'world');
  if (!wg || !worldSys?.levelToWorld) return null;
  const props = [];
  wg.traverse((o) => { if (o.isInstancedMesh && o.name.startsWith('prop_')) props.push(o); });
  if (!props.length) return null;

  const out = new THREE.Group();
  out.name = 'blocky-boxes';
  const words = BLOCKY.crateWords?.length ? BLOCKY.crateWords : ['CRATE'];
  let wi = 0;

  // 1. props -> one box per instance (same matrices), plus a word on crates
  for (const o of props) {
    if (!ALLOW.test(o.name)) { o.layers.set(HIDDEN); continue; }
    o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox, size = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
    const g = new THREE.BoxGeometry(size.x, size.y, size.z).translate(ctr.x, ctr.y, ctr.z);
    const mk = (geo, mat) => {
      const im = new THREE.InstancedMesh(geo, mat, o.count);
      im.instanceMatrix.array.set(o.instanceMatrix.array.subarray(0, o.count * 16));
      im.instanceMatrix.needsUpdate = true;
      im.matrixAutoUpdate = false; im.matrix.copy(o.matrix); im.frustumCulled = false;
      o.parent.add(im);
      return im;
    };
    mk(g, flatMat(propColour(o.name), { frame: true }));
    if (BLOCKY.labels && hasLabel(o.name) && size.y > 0.2) {
      const w = words[wi++ % words.length];
      const pw = size.x * 0.78, ph = Math.min(size.y * 0.5, pw * 0.375);
      const front = new THREE.PlaneGeometry(pw, ph).translate(ctr.x, ctr.y, bb.max.z + 0.004);
      const side = new THREE.PlaneGeometry(size.z * 0.78, ph).rotateY(Math.PI / 2).translate(bb.max.x + 0.004, ctr.y, ctr.z);
      const lm = new THREE.MeshLambertMaterial({ map: labelTexture(w), polygonOffset: true, polygonOffsetFactor: -2 });
      lm.userData.blocky = true;
      mk(mergeGeometries([front, side]), lm);
    }
    o.layers.set(HIDDEN);
  }

  // 2. calibrate the level -> world transform (a turn and a shift)
  const p0 = worldSys.levelToWorld(0, 0, 0, new THREE.Vector3());
  const p1 = worldSys.levelToWorld(0, 0, 1, new THREE.Vector3());
  const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
  const base = new THREE.Matrix4().makeRotationY(yaw).setPosition(p0);
  const bag = new Bag();
  const box = (colour, sx, sy, sz, cx, cy, cz, studs = true) => bag.add(colour, boxGeo(sx, sy, sz, cx, cy, cz, base), studs);

  // 3. buildings: a wall box, a roof cap, rows of window boxes
  // real roof height from the collision shapes (ray down at 5 points, lowest hit), else storeys
  const roofHeight = (b) => {
    if (!physics?.raycast) return null;
    let best = Infinity;
    for (const [dx, dz] of [[0, 0], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) {
      const w = worldSys.levelToWorld(b.x + dx * b.w, 0, b.z + dz * b.d, new THREE.Vector3());
      const h = physics.raycast(w.x, 60, w.z, 0, -1, 0, 80);
      if (h.hit) best = Math.min(best, h.point.y);
    }
    return Number.isFinite(best) && best > 2 ? best : null;
  };
  const pal = [BLOCKY.walls, '#ecc86b', '#b7d3ea', '#e48a6a', '#f2e4b8', '#9fcfa8'];
  const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
  const tint = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), k).getHexString();
  BUILDINGS.forEach((b, i) => {
    const h = roofHeight(b) ?? (b.floors ?? 2) * STOREY + 0.4, c = pal[(i * 7 + (b.id.charCodeAt(0) | 0)) % pal.length];
    const hw = b.w / 2, hd = b.d / 2;
    // the walls, a darker foot, a lighter post on every corner
    box(c, b.w, h + 0.5, b.d, b.x, h / 2 - 0.25, b.z);
    box(shade(c, 0.78), b.w + 0.3, 0.9, b.d + 0.3, b.x, 0.45, b.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(tint(c, 0.35), 0.6, h + 0.4, 0.6, b.x + sx * hw, h / 2 - 0.05, b.z + sz * hd);
    // the roof: a flat slab and an edge (parapet) all the way round, plus a little box on top
    box('#8b94a1', b.w + 0.5, 0.4, b.d + 0.5, b.x, h + 0.2, b.z, true);
    const pc = '#6f7885', ph = 0.7, pt = 0.4;
    box(pc, b.w + 0.5, ph, pt, b.x, h + 0.4 + ph / 2, b.z - hd - 0.05, false);
    box(pc, b.w + 0.5, ph, pt, b.x, h + 0.4 + ph / 2, b.z + hd + 0.05, false);
    box(pc, pt, ph, b.d - 0.3, b.x - hw - 0.05, h + 0.4 + ph / 2, b.z, false);
    box(pc, pt, ph, b.d - 0.3, b.x + hw + 0.05, h + 0.4 + ph / 2, b.z, false);
    box(shade(c, 0.9), Math.min(2.4, b.w * 0.2), 1.1, Math.min(2.4, b.d * 0.2), b.x + hw * 0.3, h + 0.4 + 0.55, b.z - hd * 0.3);
    // a door and an awning on the two long faces
    const longX = b.w >= b.d;
    const faces = longX ? [[0, -hd - 0.02, 1, 0], [0, hd + 0.02, 1, 0]] : [[-hw - 0.02, 0, 0, 1], [hw + 0.02, 0, 0, 1]];
    for (const [fx, fz, ax] of faces) {
      const out = longX ? Math.sign(fz) : Math.sign(fx);
      const dw = ax ? 1.5 : 0.16, dd = ax ? 0.16 : 1.5;
      box('#5b3d2a', dw, 2.4, dd, b.x + fx, 1.2, b.z + fz, false);
      box('#e04a3a', ax ? 2.6 : 0.9, 0.18, ax ? 0.9 : 2.6, b.x + fx + (ax ? 0 : out * 0.4), 2.7, b.z + fz + (ax ? out * 0.4 : 0), false);
    }
    // rows of windows with a sill under each; the doors keep their place free
    const win = '#4a6fa5', sill = '#f3efe4';
    for (let f = 0; f < (b.floors ?? 2); f++) {
      const y = f * STOREY + 2.0;
      const free = (u) => f > 0 || Math.abs(u) > 1.6; // ground floor: leave the door's place
      for (let u = -hw + 1.6; u < hw - 0.8; u += 3) {
        if (longX && !free(u)) continue;
        box(win, 1.2, 1.3, 0.12, b.x + u, y, b.z - hd - 0.02, false);
        box(win, 1.2, 1.3, 0.12, b.x + u, y, b.z + hd + 0.02, false);
        box(sill, 1.6, 0.16, 0.3, b.x + u, y - 0.75, b.z - hd - 0.1, false);
        box(sill, 1.6, 0.16, 0.3, b.x + u, y - 0.75, b.z + hd + 0.1, false);
      }
      for (let u = -hd + 1.6; u < hd - 0.8; u += 3) {
        if (!longX && !free(u)) continue;
        box(win, 0.12, 1.3, 1.2, b.x - hw - 0.02, y, b.z + u, false);
        box(win, 0.12, 1.3, 1.2, b.x + hw + 0.02, y, b.z + u, false);
        box(sill, 0.3, 0.16, 1.6, b.x - hw - 0.1, y - 0.75, b.z + u, false);
        box(sill, 0.3, 0.16, 1.6, b.x + hw + 0.1, y - 0.75, b.z + u, false);
      }
    }
  });

  // 4. the gate: two blocks, a tower and a lintel over the arch
  const G = GATE, gz = G.z, gd = G.depth;
  box('#d9b98a', G.xL1 - G.xL0, G.hL, gd, (G.xL0 + G.xL1) / 2, G.hL / 2, gz);
  box('#e48a6a', G.xR1 - G.xR0, G.hR, gd + G.eastProud, (G.xR0 + G.xR1) / 2, G.hR / 2, gz + G.eastProud / 2);
  box('#ecc86b', G.xT1 - G.xT0, G.hT, gd + G.towerProud, (G.xT0 + G.xT1) / 2, G.hT / 2, gz + G.towerProud / 2);
  box('#d9b98a', G.xR0 - G.xL1, G.bodyH - G.height, gd, (G.xL1 + G.xR0) / 2, (G.bodyH + G.height) / 2, gz);

  // 5. hand-placed pieces that are not instanced props: palms, lamps
  for (const [x, z, sc] of SET_PIECES.palms) {
    box('#9b6a3c', 0.4 * sc, 4.4 * sc, 0.4 * sc, x, 2.2 * sc, z);
    box('#3fae52', 2.6 * sc, 0.5 * sc, 2.6 * sc, x, 4.5 * sc, z);
    box('#58c46a', 1.4 * sc, 0.5 * sc, 1.4 * sc, x, 5.0 * sc, z);
  }
  for (const [x, z] of SET_PIECES.lamps) {
    box('#aab2bd', 0.18, 5.6, 0.18, x, 2.8, z);
    box('#f5e27a', 0.7, 0.3, 0.7, x, 5.7, z, false);
  }
  for (const m of bag.meshes()) out.add(m);

  // 6. the ground keeps its shape, but flat colour + stud pattern
  const colours = { floor: BLOCKY.floor, road: BLOCKY.road, floor2: BLOCKY.floor };
  wg.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const kind = GROUND[o.name];
    if (kind) { o.material = flatMat(colours[kind], { studs: true, world: true }); return; }
    if (o.name.startsWith('world_') && o.name !== 'world_collision') o.layers.set(HIDDEN);
  });

  wg.add(out);
  return out;
}
