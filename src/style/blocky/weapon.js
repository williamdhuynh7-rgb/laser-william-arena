/**
 * BLOCKY WEAPON · the blaster in your hands, made of boxes.
 *
 * The realistic gun is built from hundreds of rounded parts. Here every part is
 * replaced by the plain box that would fit around it (its "bounding box"), and
 * parts thinner than `smallestPart` (screws, pins) are left out.
 * Colours: BLOCKY.weapon.parts in config.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCKY } from './config.js';

/**
 * A part shaped like a ring along the barrel direction (a sight tube, an eyecup, a muzzle ring) must stay a
 * hollow square frame, or its box would cover the very hole you look through when you aim.
 * Returns { rin, rout } for a round hollow part, else null.
 */
function ringOf(g, size, c) {
  const pos = g.attributes.position;
  if (!pos || pos.count < 40) return null;
  const ratio = size.x / size.y;
  if (ratio < 0.8 || ratio > 1.25 || size.z < 0.001) return null;
  const seen = new Set();
  let rin = Infinity, rout = 0, onOuter = 0, n = 0;
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1e5)}|${Math.round(pos.getY(i) * 1e5)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const r = Math.hypot(pos.getX(i) - c.x, pos.getY(i) - c.y);
    rin = Math.min(rin, r); rout = Math.max(rout, r); n++;
  }
  if (n < 12 || rin < 0.35 * rout || rin > 0.97 * rout) return null;
  for (const k of seen) {
    const [x, y] = k.split('|').map((v) => Number(v) / 1e5);
    if (Math.hypot(x - c.x, y - c.y) > 0.9 * rout) onOuter++;
  }
  return onOuter >= 6 ? { rin, rout } : null;
}

/** @param {THREE.BufferGeometry} g a part already placed on the gun @returns a box geometry, or null if too small */
export function blockyPart(g) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  const size = b.getSize(new THREE.Vector3());
  if (Math.max(size.x, size.y, size.z) < BLOCKY.weapon.smallestPart) return null;
  const c = b.getCenter(new THREE.Vector3());
  const ring = ringOf(g, size, c);
  if (ring) {
    // four bars around the hole
    const R = size.x / 2, t = Math.max(R - ring.rin, 0.003), sz = Math.max(size.z, 0.004);
    const bars = [[size.x, t, c.x, c.y + R - t / 2], [size.x, t, c.x, c.y - R + t / 2], [t, size.y - 2 * t, c.x + R - t / 2, c.y], [t, size.y - 2 * t, c.x - R + t / 2, c.y]]
      .map(([w, h, x, y]) => new THREE.BoxGeometry(w, Math.max(h, 0.003), sz).translate(x, y, c.z).toNonIndexed());
    return mergeGeometries(bars);
  }
  const box = new THREE.BoxGeometry(Math.max(size.x, 0.004), Math.max(size.y, 0.004), Math.max(size.z, 0.004));
  box.translate(c.x, c.y, c.z);
  return box.toNonIndexed();
}
