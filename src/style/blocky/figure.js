/**
 * BLOCKY FIGURE · rivals and online players built from a handful of boxes.
 *
 * It returns the same kind of object the realistic soldier builder does
 * (geometry + materials + weapon anchors), glued to the SAME skeleton, so
 * walking, aiming, hit boxes and the fall-down all work unchanged.
 * Sizes and colours live in config.js: change them there, not here.
 */
import * as THREE from 'three';
import { RIG, BORE_ORIGIN, BORE_DIR } from '../../ai/rig.js';
import { Noise } from '../../ai/geo.js';
import { buildWeapon } from '../../ai/weapon.js';
import { VARIANTS } from '../../ai/soldier.js';
import { BLOCKY } from './config.js';

const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _d = new THREE.Vector3();
const _box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();

/** Collects boxes, then bakes them into ONE skinned geometry with two material groups. */
class BoxBag {
  constructor() { this.items = []; }

  /** A box centred at `c` (bind-pose metres), size `s`, rigidly following `bone`. */
  cube(bone, c, s, colour, fixed = true) {
    _m.compose(_p.set(...c), _q.identity(), _s.set(...s));
    this.items.push({ bone: RIG.index(bone), m: _m.clone(), colour: new THREE.Color(colour), fixed });
  }

  /** A box stretched from point `a` to point `b` (like an arm or a leg). */
  limb(bone, a, b, sx, sz, colour, fixed = true) {
    _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = _d.length();
    _q.setFromUnitVectors(UP, _d.normalize());
    _m.compose(_p.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _s.set(sx, len, sz));
    this.items.push({ bone: RIG.index(bone), m: _m.clone(), colour: new THREE.Color(colour), fixed });
  }

  bake() {
    const items = [...this.items.filter((i) => !i.fixed), ...this.items.filter((i) => i.fixed)];
    const per = _box.attributes.position.count;
    const n = items.length * per;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const skinI = new Uint16Array(n * 4), skinW = new Float32Array(n * 4);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    items.forEach((it, k) => {
      nm.getNormalMatrix(it.m);
      for (let j = 0; j < per; j++) {
        const o = (k * per + j) * 3;
        v.fromBufferAttribute(_box.attributes.position, j).applyMatrix4(it.m).toArray(pos, o);
        v.fromBufferAttribute(_box.attributes.normal, j).applyMatrix3(nm).normalize().toArray(nor, o);
        col[o] = it.colour.r; col[o + 1] = it.colour.g; col[o + 2] = it.colour.b;
        skinI[(k * per + j) * 4] = it.bone;
        skinW[(k * per + j) * 4] = 1;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(skinI, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinW, 4));
    const nTint = this.items.filter((i) => !i.fixed).length * per;
    g.addGroup(0, nTint, 0); // shirt-coloured pieces: the material colour (and the online player colour)
    g.addGroup(nTint, n - nTint, 1); // everything else: its own flat colours
    return { geometry: g, triangles: n / 3 };
  }
}

const bone = (name) => RIG.bindPos[RIG.index(name)].toArray();
const tail = (name) => RIG.tail[RIG.index(name)].toArray();
const along = (t, drop = 0) => [
  BORE_ORIGIN[0] + BORE_DIR[0] * t,
  BORE_ORIGIN[1] + BORE_DIR[1] * t - drop,
  BORE_ORIGIN[2] + BORE_DIR[2] * t,
];

export function buildBlockySoldier(name, { rng }) {
  const V = VARIANTS[name] ?? VARIANTS.vanguard;
  const look = BLOCKY.looks[name] ?? BLOCKY.looks.vanguard;
  const B = BLOCKY.body;
  const bag = new BoxBag();

  // legs (pants) + boots
  for (const s of ['R', 'L']) {
    bag.limb(`UpLeg${s}`, bone(`UpLeg${s}`), bone(`Leg${s}`), B.limb, B.limb, look.pants);
    bag.limb(`Leg${s}`, bone(`Leg${s}`), bone(`Foot${s}`), B.limb, B.limb, look.pants);
    const f = bone(`Foot${s}`);
    bag.cube(`Foot${s}`, [f[0], B.boot[1] / 2, f[2] + 0.05], B.boot, BLOCKY.boots);
  }
  // torso (the shirt) and belt
  bag.cube('Spine1', [0, 1.20, 0.005], B.torso, '#ffffff', false);
  bag.cube('Hips', [0, 0.97, 0], [B.torso[0] * 0.95, 0.14, B.torso[2] * 0.95], look.pants);
  // arms (shirt sleeves) + hands
  for (const s of ['R', 'L']) {
    bag.limb(`UpperArm${s}`, bone(`UpperArm${s}`), bone(`Forearm${s}`), B.limb, B.limb, '#ffffff', false);
    bag.limb(`Forearm${s}`, bone(`Forearm${s}`), bone(`Hand${s}`), B.limb * 0.92, B.limb * 0.92, BLOCKY.skin);
    const h = bone(`Hand${s}`);
    bag.cube(`Hand${s}`, [h[0], h[1], h[2] + 0.02], [B.hand, B.hand, B.hand], BLOCKY.skin);
  }
  // head: a cube, a hat, a dark visor on the front (+z)
  const hd = bone('Head');
  const H = B.head;
  bag.cube('Head', [0, hd[1] + 0.11, 0.005], [H, H, H], BLOCKY.skin);
  bag.cube('Head', [0, hd[1] + 0.11 + H / 2 + 0.03, 0.005], [H * 1.12, 0.08, H * 1.12], look.hat);
  if (BLOCKY.face) { // two dots and a smile on the front of the head
    const fz = 0.005 + H / 2 + 0.004, ey = hd[1] + 0.11 + 0.03, d = H * 0.2, e = H * 0.13;
    bag.cube('Head', [-d, ey, fz], [e, e * 1.3, 0.01], '#1b1f2a');
    bag.cube('Head', [d, ey, fz], [e, e * 1.3, 0.01], '#1b1f2a');
    bag.cube('Head', [0, ey - H * 0.27, fz], [H * 0.34, H * 0.07, 0.01], '#1b1f2a');
    bag.cube('Head', [-H * 0.21, ey - H * 0.21, fz], [H * 0.07, H * 0.08, 0.01], '#1b1f2a');
    bag.cube('Head', [H * 0.21, ey - H * 0.21, fz], [H * 0.07, H * 0.08, 0.01], '#1b1f2a');
  } else if (V.goggles || V.shades) bag.cube('Head', [0, hd[1] + 0.13, 0.005 + H / 2 + 0.005], [H * 0.9, 0.07, 0.02], BLOCKY.visor);

  // the blaster in the right hand: a few long boxes along the bore line
  bag.limb('HandR', along(-0.20), along(0.02), 0.045, 0.07, BLOCKY.gun); // stock
  bag.limb('HandR', along(0.0), along(0.50), 0.06, 0.09, BLOCKY.gun); // body
  bag.limb('HandR', along(0.50), along(0.80), 0.03, 0.03, '#15171b'); // barrel
  bag.limb('HandR', along(0.22, 0.02), along(0.24, 0.17), 0.035, 0.055, '#15171b'); // magazine

  const { geometry, triangles } = bag.bake();
  // Weapon anchors (muzzle, magazine, ejection) are what the animator needs; the realistic mesh is dropped.
  const W = buildWeapon(new Noise(rng.fork()), V.weapon, rng);

  const shirt = new THREE.MeshLambertMaterial({ color: look.shirt, flatShading: true });
  const rest = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  shirt.userData.blocky = true; shirt.userData.tintFull = true; // online colour replaces the shirt colour
  rest.userData.blocky = true; rest.userData.noTint = true;

  return {
    geometry,
    materials: [shirt, rest],
    parts: [],
    weapon: W,
    stats: { vertices: geometry.attributes.position.count, triangles },
    variant: V,
  };
}
