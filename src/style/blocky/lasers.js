/**
 * BLOCKY LASERS · a laser is a thin glowing box that fades in a blink.
 * (The realistic look draws a glowing streak and relies on bloom; the blocky
 * look has no bloom, so we draw a real box that is easy to see.)
 */
import * as THREE from 'three';
import { BLOCKY } from './config.js';

const geo = new THREE.BoxGeometry(1, 1, 1);
const live = [];
const free = [];
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** Add one beam from `from` to `to` (points with x,y,z). colour = {r,g,b} 0..1. */
export function blockyBeam(scene, from, to, colour) {
  let m = free.pop();
  if (!m) {
    m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }));
    m.frustumCulled = false;
    m.userData.blocky = true;
  }
  m.material.color.setRGB(colour.r, colour.g, colour.b);
  _a.set(from.x, from.y, from.z);
  _b.set(to.x, to.y, to.z);
  const len = _a.distanceTo(_b);
  m.position.copy(_a).lerp(_b, 0.5);
  m.lookAt(_b);
  m.userData.len = len;
  m.userData.age = 0;
  m.scale.set(BLOCKY.laserWidth, BLOCKY.laserWidth, len);
  scene.add(m);
  live.push(m);
}

export function tickBeams(dt) {
  for (let i = live.length - 1; i >= 0; i--) {
    const m = live[i];
    m.userData.age += dt;
    const t = m.userData.age / BLOCKY.laserLife;
    if (t >= 1) {
      m.parent?.remove(m);
      live.splice(i, 1);
      free.push(m);
    } else {
      const w = BLOCKY.laserWidth * (1 - 0.7 * t);
      m.scale.set(w, w, m.userData.len);
    }
  }
}
