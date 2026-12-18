import { Engine } from './core/engine.js';
import { createConfig } from './core/config.js';

import { RenderSystem } from './render/index.js';
import { MaterialSystem } from './materials/index.js';
import { SkySystem } from './sky/index.js';
import { WorldSystem } from './world/index.js';
import { PhysicsSystem } from './physics/index.js';
import { PlayerSystem } from './player/index.js';
import { WeaponSystem } from './weapons/index.js';
import { FxSystem } from './fx/index.js';
import { AiSystem } from './ai/index.js';
import { UiSystem } from './ui/index.js';
import { AudioSystem } from './audio/index.js';

import { ModSystem, prepareModkit } from './modkit/index.js';

import { applyBlockyHud } from './style/blocky/hud.js';
import { applyLook } from './style/blocky/config.js';
import { setStyle, isBlocky } from './style/index.js';
import { installShotApi } from './dev/shots.js';
import { prewarm } from './core/prewarm.js';

const params = new URLSearchParams(location.search);

// LASER ARENA (MK-R9): a quiet console for learners. In the built game only the
// Mod Kit's own lines (GAME / ARMORY / RIVALS / ONLINE) and real errors show.
// Add ?debug=1 to the address to see every engine message again.
if (import.meta.env.PROD && params.get('debug') !== '1') {
  const ours = /^(GAME|ARMORY|RIVALS|ONLINE|DEVICE) /;
  for (const level of ['log', 'info', 'debug', 'warn']) {
    const orig = console[level].bind(console);
    console[level] = (...args) => { if (typeof args[0] === 'string' && ours.test(args[0])) orig(...args); };
  }
}
const capture = params.get('capture') === '1';
// Deterministic shutter for the pixel gate: the engine does not schedule its own
// frames, the driver advances exactly N of them through window.__PUMP__. Opt-in,
// because tools that measure real frame pacing (tools/perf.mjs) need the loop to
// free-run. See the long comment in src/dev/shots.js.
const lockstep = capture && params.get('lockstep') === '1';

const config = createConfig({
  // LASER ARENA: `low` by default so school laptops can run it; ?q=high etc. still work.
  quality: params.get('q') ?? 'low',
  deterministic: capture,
});

// MOD KIT: read and check the learner's mods/*.js BEFORE the game is built,
// because the blasters and the locks depend on them. Never throws.
config.modkit = await prepareModkit();

// STYLE: "realistic" or "blocky". The address (?style=blocky) beats `style:` in mods/look.js (older kits: mods/game.js).
setStyle(params.get('style') ?? config.modkit.look?.data?.style ?? config.modkit.game?.data?.style);
config.style = isBlocky() ? 'blocky' : 'realistic';
if (isBlocky()) { applyLook(config.modkit.look?.data); applyBlockyHud(); }

const canvas = document.getElementById('game');

const engine = new Engine({ canvas, config });

// Registration order is irrelevant — Registry topo-sorts on static deps.
engine
  .add(RenderSystem)
  .add(MaterialSystem)
  .add(SkySystem)
  .add(WorldSystem)
  .add(PhysicsSystem)
  .add(PlayerSystem)
  .add(WeaponSystem)
  .add(FxSystem)
  .add(AiSystem)
  .add(UiSystem)
  .add(AudioSystem)
  .add(ModSystem);

try {
  await engine.init();
} catch (err) {
  console.error('[boot] init failed', err);
  document.body.insertAdjacentHTML(
    'beforeend',
    `<pre style="position:fixed;inset:0;padding:2rem;color:#f66;background:#000;
       font:12px/1.5 ui-monospace,monospace;overflow:auto;z-index:9999;white-space:pre-wrap">
BOOT FAILURE\n\n${err.stack ?? err.message}</pre>`
  );
  throw err;
}

const shotApi = installShotApi(engine, { capture, lockstep });

// Compile every shader permutation before the frame loop starts. Measured: without
// this, 86 programs compile lazily during play, up to 30 on one frame, producing
// 3.1-3.9 SECOND stalls. See src/core/prewarm.js.
//
// ON BY DEFAULT since the capture path was made frame-deterministic; opt out with
// `?prewarm=0`. It is now PROVEN pixel-neutral: `tools/baseline.mjs` with
// `--query=prewarm=0` vs `--query=prewarm=1` reports identical:true on all 11
// shots (0 changed pixels, maxDelta 0). The two things that previously made the
// ~1.4 s pre-warm spend look like a visual change were both boot-duration
// couplings OUTSIDE the subsystems: (1) the shutter frame index was latency-bound
// because the engine kept stepping through the driver's round trips — fixed by
// lockstep in src/dev/shots.js; (2) `will-change: transform` on the compass strip
// cached a composited-layer raster taken at a wall-clock-dependent moment — fixed
// in src/ui/style.js.
const warmup = params.get('prewarm') === '0' || isBlocky() ? { ok: false, reason: isBlocky() ? 'blocky style has no heavy shaders' : 'disabled by ?prewarm=0' } : await prewarm(engine);
console.info('[boot] prewarm', warmup);
window.__PREWARM__ = warmup;

engine.start();

// Capture harness handshake: only flag ready once a frame has actually landed.
//
// BOOT_FRAMES is deliberately a frame COUNT, not a rAF race. In lockstep mode the
// engine has no loop of its own, so we hand-pump exactly this many frames and only
// then raise __READY__; the shot is therefore always applied at engine frame 3, no
// matter how long boot (or pre-warm) took in wall-clock terms.
const BOOT_FRAMES = 3;
if (lockstep) {
  await shotApi.pump(BOOT_FRAMES);
  window.__READY__ = true;
} else {
  let warm = 0;
  const readyProbe = () => {
    if (++warm >= BOOT_FRAMES) {
      window.__READY__ = true;
      return;
    }
    requestAnimationFrame(readyProbe);
  };
  requestAnimationFrame(readyProbe);
}

window.__ENGINE__ = engine;

// LASER ARENA (setup M5): `?check` → one DEVICE line after 20 s of play.
if (params.has('check')) {
  const { startDeviceCheck } = await import('./modkit/check.js');
  const waitReady = () => (window.__READY__ ? startDeviceCheck() : requestAnimationFrame(waitReady));
  waitReady();
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => engine.dispose());
}
