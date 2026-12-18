/**
 * BLOCKY WORLD · flat colours, simple light, a plain sky, and the draw call.
 *
 * What it does every frame:
 *   1. swaps each realistic material for a flat one (colours: config.js),
 *   2. hides the realistic lights and the realistic sky,
 *   3. draws the world, then the gun on top. No shadows, no post-processing.
 * Hitboxes and game rules never see any of this.
 */
import * as THREE from 'three';
import { BLOCKY } from './config.js';
import { tickBeams } from './lasers.js';
import { buildBoxWorld } from './boxworld.js';

const flat = new WeakMap(); // realistic material -> flat material
const mine = new WeakSet(); // objects this file created (lights, clouds)

const FLAT_FOR = (m) => {
  const u = m.userData ?? {};
  let hex = null;
  if (u.weaponKey) {
    hex = BLOCKY.weapon.parts[u.weaponKey] ?? BLOCKY.weapon.other;
    if (u.weaponKey === 'sleeve') hex = BLOCKY.playerColour ?? hex; // sleeves wear the player colour
    else if (u.weaponKey === 'alu') hex = BLOCKY.accent; // the bright toy-gun colour
    // alu_fine = rails and the sight: stays dark grey (config.js), so a bright gun colour never turns it pink
  }
  else if (u.surfaceKey) hex = BLOCKY.surfaces[u.surfaceKey] ?? BLOCKY.otherSurface;
  const c = new THREE.Color(hex ?? (m.color ? m.color.getHex() : BLOCKY.otherSurface));
  // a little of the old tint keeps different walls of the same kind slightly different
  if (!u.weaponKey && u.surfaceKey && u.surfaceTint != null && !Array.isArray(u.surfaceTint)) {
    const t = new THREE.Color(u.surfaceTint);
    const mx = Math.max(t.r, t.g, t.b, 1e-3);
    if (mx > 0.25) c.lerp(t.multiplyScalar(1 / mx), BLOCKY.keepTintAmount);
  }
  const mat = new THREE.MeshLambertMaterial({ color: c, flatShading: true, side: m.side });
  if (u.surfaceKey === 'glass' || m.transparent) {
    mat.transparent = true;
    mat.opacity = u.surfaceKey === 'glass' ? BLOCKY.glassOpacity : Math.min(1, m.opacity ?? 1);
    mat.depthWrite = false;
  }
  if (m.alphaTest) mat.alphaTest = m.alphaTest;
  mat.userData.blocky = true;
  mat.userData.from = `${m.name || ''}|${m.type}|#${m.color?.getHexString?.() ?? ''}|${m.transparent ? 'T' + m.opacity : ''}`; // what this flat material replaced (for debugging)
  return mat;
};

function swap(m) {
  if (!m || m.userData?.blocky) return m;
  // only the realistic lit materials are replaced; effects (particles, lasers, sprites, HUD) stay as they are
  if (!(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return m;
  if (m.userData?.noBlocky) return m;
  let f = flat.get(m);
  if (!f) flat.set(m, (f = FLAT_FOR(m)));
  return f;
}

/** Restyle one scene: materials, and switch off lights that are not ours. */
function restyle(scene) {
  scene.traverse((o) => {
    if (o.isLight && !mine.has(o)) { o.visible = false; return; }
    if (o.isMesh && o.material && !o.isInstancedMesh) {
      if (Array.isArray(o.material)) for (let i = 0; i < o.material.length; i++) o.material[i] = swap(o.material[i]);
      else o.material = swap(o.material);
    }
  });
}

function addLights(scene) {
  const hemi = new THREE.HemisphereLight(BLOCKY.skyLight, BLOCKY.shade, BLOCKY.shadeStrength);
  const sun = new THREE.DirectionalLight(BLOCKY.sunColour, BLOCKY.sunStrength);
  sun.position.set(-0.5, 1, 0.6);
  scene.add(hemi, sun);
  mine.add(hemi); mine.add(sun);
}

function addClouds(scene, n) {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }); // flat white, no shading
  mat.userData.blocky = true;
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const a = (i / n) * Math.PI * 2 + (i % 3) * 0.4;
    const r = 90 + (i % 5) * 30;
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(14 + k * 6, 4, 8 + k * 3), mat);
      b.position.set(k * 9 - 9, (k % 2) * 2, (k - 1) * 4);
      g.add(b);
    }
    g.position.set(Math.cos(a) * r, 70 + (i % 4) * 8, Math.sin(a) * r);
    scene.add(g);
    mine.add(g);
  }
}

export class BlockyWorld {
  constructor(ctx) {
    this.ctx = ctx;
    const { scene, viewScene } = ctx;
    BLOCKY.playerColour = ctx.config?.modkit?.online?.data?.color ?? null;
    scene.background = new THREE.Color(BLOCKY.sky);
    scene.environment = null;
    viewScene.environment = null;
    scene.fog = new THREE.Fog(BLOCKY.fog, BLOCKY.fogNear, BLOCKY.fogFar);
    addLights(scene);
    addLights(viewScene);
    addClouds(scene, BLOCKY.clouds);
    this._n = 0;
  }

  /** Draw one frame: world, then the gun on top. */
  render(renderer, ctx) {
    const { scene, camera, viewScene, viewCamera } = ctx;
    const sky = ctx.peek?.('sky');
    if (sky?.dome?.mesh) sky.dome.mesh.visible = false; // the realistic sky dome
    scene.background = scene.background?.isColor ? scene.background : new THREE.Color(BLOCKY.sky);
    scene.environment = null;
    if (!this.boxes && ++this._n % 10 === 1) this.boxes = buildBoxWorld(scene, ctx.peek?.('world'), ctx.peek?.('physics'));
    restyle(scene);
    restyle(viewScene);
    tickBeams(Math.min(0.1, ctx.time.dt || 0.016));
    renderer.setRenderTarget(null);
    renderer.setClearColor(BLOCKY.sky, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    if (viewScene.children.some((c) => c.name === 'ow-viewmodel-anchor' && c.visible)) {
      renderer.clearDepth();
      renderer.render(viewScene, viewCamera);
    }
  }
}
