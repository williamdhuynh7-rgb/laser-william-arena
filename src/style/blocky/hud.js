/**
 * BLOCKY HUD · a chunky, flat skin for the on-screen numbers. CSS only.
 * It does not change what the HUD shows or where its parts are, only how they
 * look, so it can be switched off with `hud: false` in mods/look.js.
 */
import { BLOCKY } from './config.js';

export function applyBlockyHud() {
  if (!BLOCKY.hud || document.getElementById('bx-hud')) return;
  const accent = BLOCKY.accent ?? '#ff7a1a';
  const css = `
.ow-hud { --fd: "Arial Black", "Trebuchet MS", system-ui, sans-serif; --ff: "Arial Black", system-ui, sans-serif; }
.ow-hud .ow-vitals, .ow-hud .ow-ammo, .ow-hud .ow-match {
  background:#2d3340; border:calc(3px * var(--k)) solid #fff; border-radius:calc(14px * var(--k));
  box-shadow:0 calc(4px * var(--k)) 0 rgba(0,0,0,.35); padding:calc(8px * var(--k)) calc(12px * var(--k)); box-sizing:border-box;
}
.ow-hud .ow-vitals { width:calc(230px * var(--k)); }
.ow-hud .ow-vt-lbl { color:#fff; font-weight:900; letter-spacing:.08em; font-size:calc(12px * var(--k)); text-shadow:none; }
.ow-hud .ow-vt-lbl::before { content:'+'; display:inline-block; width:1.4em; height:1.4em; line-height:1.35em; margin-right:.5em; text-align:center;
  background:#34c759; color:#fff; border-radius:.35em; font-size:1.1em; }
.ow-hud .ow-vt-num { color:#fff; font-weight:900; text-shadow:none; font-size:calc(24px * var(--k)); }
.ow-hud .ow-vt-track { height:calc(18px * var(--k)); border-radius:calc(9px * var(--k)); background:#161a22; box-shadow:none; }
.ow-hud .ow-vt-track > i { background:#34c759 !important; }
.ow-hud .ow-vitals.low .ow-vt-track > i { background:#ffcc00 !important; }
.ow-hud .ow-vitals.crit .ow-vt-track > i { background:#ff3b30 !important; }
.ow-hud .ow-vt-track > u { display:none; }
.ow-hud .ow-ammo-cur, .ow-hud .ow-ammo-res, .ow-hud .ow-ammo-name { color:#fff; font-weight:900; text-shadow:none; }
.ow-hud .ow-ammo-cur { color:${accent}; }
.ow-hud .ow-match b, .ow-hud .ow-match .clock { font-weight:900; text-shadow:none; }
.ow-hud .ow-blade { width:calc(4px * var(--k)); margin-left:calc(-2px * var(--k)); background:#fff; box-shadow:0 0 0 calc(1.5px * var(--k)) #1b1f2a; }
.ow-hud .ow-dot { background:${accent}; box-shadow:0 0 0 calc(1.5px * var(--k)) #1b1f2a; }
.mk.mk-toast { border-radius:16px !important; border:3px solid #fff !important; background:#2d3340 !important; font-family:"Arial Black", system-ui, sans-serif !important; box-shadow:0 5px 0 rgba(0,0,0,.35) !important; }
`;
  const el = document.createElement('style');
  el.id = 'bx-hud';
  el.textContent = css;
  document.head.appendChild(el);
}
