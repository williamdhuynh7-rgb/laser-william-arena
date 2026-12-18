/**
 * MOD KIT · state labels (key T, MK-R3/R12).
 *
 * Over each rival: PATROL, CHASE or ATTACK, the three states the class
 * teaches. On the ground: two rings, sightRange (PATROL → CHASE) and
 * attackRange (CHASE → ATTACK).
 *
 * The core AI has more states (idle, alert, flank, suppressed…); the label
 * folds them into three:
 *   PATROL  the rival has not noticed you
 *   CHASE   it knows where you are, but you are outside its attackRange
 *   ATTACK  it knows where you are and you are inside its attackRange
 */
import * as THREE from 'three';

const CSS = `
.mk-state { position:fixed; z-index:54; pointer-events:none; transform:translate(-50%,-100%);
  font:800 12px/1 Inter,Arial,sans-serif; letter-spacing:.1em; padding:4px 7px; border-radius:5px;
  color:#061016; white-space:nowrap; }
.mk-state.patrol { background:#c9d6df; }
.mk-state.chase { background:#ffd23f; }
.mk-state.attack { background:#ff4f6d; color:#fff; }
`;

function ring(color) {
  const pts = [];
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)));
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false })
  );
  line.renderOrder = 999;
  line.frustumCulled = false;
  line.userData.owNoPrepass = true;
  line.userData.owNoShadow = true;
  return line;
}

export function stateOf(a, playerPos) {
  if (!a.hasTarget) return 'PATROL';
  const d = Math.hypot(a.position.x - playerPos.x, a.position.z - playerPos.z);
  return d < a.weaponRange ? 'ATTACK' : 'CHASE';
}

export class StateLabels {
  constructor(sys) {
    this.sys = sys;
    this.on = false;
    this.items = new Map(); // agent → { el, sight, attack }
    this._v = new THREE.Vector3();
    this._p = new THREE.Vector3();
    if (!document.getElementById('mk-state-css')) {
      const st = document.createElement('style');
      st.id = 'mk-state-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const g = sys.kit.game.data;
    this.colSight = new THREE.Color(g.accent);
    this.colAttack = new THREE.Color(g.accent2);
  }

  toggle() {
    this.on = !this.on;
    if (!this.on) this.clear();
    this.sys.panel.toast(this.on ? 'States ON: PATROL · CHASE · ATTACK (press T to hide)' : 'States OFF (press T to show)', 2.5);
  }

  clear() {
    for (const it of this.items.values()) this._drop(it);
    this.items.clear();
  }

  _drop(it) {
    it.el.remove();
    for (const r of [it.sight, it.attack]) {
      r.parent?.remove(r);
      r.geometry.dispose();
      r.material.dispose();
    }
  }

  /** Current label per rival, for tests: [{ name, state, dist }]. */
  snapshot() {
    const p = this.sys.ai.playerPosition(this._p);
    return this.sys.ai.agents.filter((a) => a.alive && !a.remote).map((a) => ({
      name: a.name ?? a.variantName,
      state: stateOf(a, p),
      dist: +Math.hypot(a.position.x - p.x, a.position.z - p.z).toFixed(1),
      sightRange: a.viewRange,
      attackRange: a.weaponRange,
    }));
  }

  update(ctx) {
    if (!this.on) return;
    const ai = this.sys.ai;
    const cam = ctx.camera;
    const p = ai.playerPosition(this._p);
    const seen = new Set();
    const w = innerWidth, h = innerHeight;
    for (const a of ai.agents) {
      if (!a.alive || a.remote) continue;
      seen.add(a);
      let it = this.items.get(a);
      if (!it) {
        const el = document.createElement('div');
        el.className = 'mk mk-state';
        document.body.appendChild(el);
        it = { el, sight: ring(this.colSight), attack: ring(this.colAttack), last: '' };
        ctx.scene.add(it.sight, it.attack);
        this.items.set(a, it);
      }
      // a think order (mods/enemies.js) wins over the folded core state
      const ORDER = { toward: 'MOVE TOWARD', away: 'MOVE AWAY', dodge: 'DODGE', stop: 'STOP', shoot: 'SHOOT' };
      const base = stateOf(a, p);
      const jumping = a.mk?.jumpAt !== undefined && this.sys.ctx.time.elapsed - a.mk.jumpAt < 0.6;
      const st = a.mk?.frozen > 0 ? 'FROZEN' : jumping ? 'JUMP' : ORDER[a.mk?.label] ?? base;
      if (st !== it.last) {
        it.el.textContent = st;
        it.el.className = `mk mk-state ${st === base ? st.toLowerCase() : st === 'FROZEN' ? 'patrol' : 'chase'}`;
        it.last = st;
      }
      const y = a.position.y + 0.06;
      it.sight.position.set(a.position.x, y, a.position.z);
      it.sight.scale.setScalar(a.viewRange);
      it.attack.position.set(a.position.x, y, a.position.z);
      it.attack.scale.setScalar(a.weaponRange);
      this._v.set(a.position.x, a.position.y + 2.05 * a.scale, a.position.z).project(cam);
      const visible = this._v.z < 1 && Math.abs(this._v.x) < 1.2 && Math.abs(this._v.y) < 1.2;
      it.el.style.display = visible ? '' : 'none';
      if (visible) {
        it.el.style.left = `${((this._v.x + 1) / 2) * w}px`;
        it.el.style.top = `${((1 - this._v.y) / 2) * h}px`;
      }
    }
    for (const [a, it] of this.items) {
      if (!seen.has(a)) {
        this._drop(it);
        this.items.delete(a);
      }
    }
  }
}
