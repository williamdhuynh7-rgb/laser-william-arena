/**
 * MOD KIT · learner hooks (modkit/HOOKS.md is the learner/ChatGPT side of this file).
 *
 *   weapons.js  export function onHit(rival, shot, api)    each hit of myBlaster (key 4) on a rival
 *   enemies.js  export function think(rival, player, api)  4 times a second per rival
 *   online.js   export function onTag(match, api)          each time I tag out the other player
 *
 * Guard rails (beginner safety, NOT a security sandbox):
 *   - the mod text is instrumented before import (loader.js → instrument()):
 *     every `while (…)` / `for (…;…;…)` condition calls __mkLoop(), which stops a
 *     loop after 10,000 turns or when the call's time budget is spent; names like
 *     window / document / fetch / setTimeout are shadowed by a proxy that throws a
 *     plain-English error. Line numbers are kept (nothing adds a newline).
 *   - each call runs in try/catch; the first error switches that hook off until
 *     reload, the rival/blaster falls back to its normal behaviour, and the Locks
 *     panel + console show one line: file, line, hook, what went wrong.
 *   - hooks only see read-only views (rival, player, shot, match) and `api`;
 *     reading a field or api function that does not exist throws "Did you mean…".
 */
import * as THREE from 'three';

/* ------------------------------------------------------------------------ */
/*  errors + instrumentation                                                */
/* ------------------------------------------------------------------------ */

export class MKError extends Error {}
class LoopStop extends Error {}

const LOOP_MAX = 10000;
const BUDGET_MS = 8;
const G = { loopN: 0, deadline: Infinity, max: 1e6, current: null };

const BLOCKED = ['window', 'self', 'globalThis', 'document', 'fetch', 'XMLHttpRequest', 'WebSocket', 'localStorage', 'sessionStorage',
  'indexedDB', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'Function', 'navigator', 'location', 'alert', 'Worker', 'importScripts'];

function blocked(name) {
  const fail = () => { throw new MKError(`${name} is not allowed in a mod file. Use the api instead (see HOOKS.md)`); };
  return new Proxy(function () {}, { get: fail, set: fail, apply: fail, construct: fail, has: fail });
}

globalThis.__mkLoop = () => {
  G.loopN++;
  if (G.loopN > G.max || ((G.loopN & 1023) === 0 && performance.now() > G.deadline)) {
    throw new LoopStop(G.loopN > G.max ? `a loop never ends (it ran ${G.max.toLocaleString('en')} times in one call)` : 'a loop takes too long (more than the time budget of one call)');
  }
  return true;
};
globalThis.__mkBlocked = blocked;

/**
 * Mark code positions (not inside strings or comments) of the module text.
 * Template literals are treated as strings, `${…}` included (enough for beginner files).
 */
function codeMask(src) {
  const m = new Uint8Array(src.length);
  let i = 0;
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      i++;
      while (i < src.length && src[i] !== c) { if (src[i] === '\\') i++; if (c !== '`' && src[i] === '\n') break; i++; }
      i++;
      continue;
    }
    m[i] = 1;
    i++;
  }
  return m;
}

/** Index of the `)` matching the `(` at `open`, or -1. */
function closeParen(src, mask, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (!mask[i]) continue;
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

/**
 * Add loop guards and blocked names. Returns the new text (same line count).
 * `for…of` / `for…in` loops are left alone (they always end on a finite list).
 */
export function instrument(src) {
  const mask = codeMask(src);
  const edits = []; // [pos, deleteCount, insertText]
  const re = /\b(while|for)\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    if (!mask[m.index]) continue;
    const open = m.index + m[0].length - 1;
    const close = closeParen(src, mask, open);
    if (close < 0) continue;
    if (m[1] === 'while') {
      edits.push([open + 1, 0, '__mkLoop()&&(']);
      edits.push([close, 0, ')']);
    } else {
      const semis = [];
      let depth = 0;
      for (let i = open + 1; i < close; i++) {
        if (!mask[i]) continue;
        if ('([{'.includes(src[i])) depth++;
        else if (')]}'.includes(src[i])) depth--;
        else if (src[i] === ';' && depth === 0) semis.push(i);
      }
      if (semis.length !== 2) continue;
      const cond = src.slice(semis[0] + 1, semis[1]);
      if (cond.trim()) {
        edits.push([semis[0] + 1, 0, '__mkLoop()&&(']);
        edits.push([semis[1], 0, ')']);
      } else edits.push([semis[0] + 1, 0, '__mkLoop()']);
    }
  }
  edits.sort((a, b) => b[0] - a[0]);
  let out = src;
  for (const [pos, del, ins] of edits) out = out.slice(0, pos) + ins + out.slice(pos + del);
  // shadow the blocked names on line 1 (no new line, so every line number stays the same)
  const shadow = `const ${BLOCKED.map((n) => `${n}=__mkBlocked(${JSON.stringify(n)})`).join(',')};`;
  return shadow + out;
}

/** Module import time: allow a big but finite loop budget. */
export function importGuard(on) {
  G.loopN = 0;
  G.max = on ? 1e6 : LOOP_MAX;
  G.deadline = on ? performance.now() + 1500 : Infinity;
}

/* ------------------------------------------------------------------------ */
/*  friendly errors                                                         */
/* ------------------------------------------------------------------------ */

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1));
  }
  return d[a.length][b.length];
}

const ALIAS = { hp: 'health', life: 'health', hitpoints: 'health', maxHp: 'maxHealth', pos: 'x', position: 'x', dist: 'distance', seen: 'sees', canSee: 'sees',
  sight: 'sightRange', range: 'attackRange', id: 'name', score: 'me', stun: 'freeze', knockback: 'push', hurt: 'damage', laser: 'zap', chase: 'moveToward',
  flee: 'moveAway', runAway: 'moveAway', fire: 'shoot', hop: 'jump', leap: 'jump', wait: 'after', delay: 'after', log: 'say', print: 'say', nearest: 'nearestRival', closestRival: 'nearestRival', nearestEnemy: 'nearestRival', closestEnemy: 'nearestRival', enemy: 'name' };

function didYouMean(word, list) {
  if (list.includes(ALIAS[word])) return ALIAS[word];
  const w = String(word);
  const pre = w.length >= 3 && list.find((k) => k.toLowerCase().startsWith(w.toLowerCase()));
  if (pre) return pre;
  let best = null, bd = 99;
  for (const k of list) { const x = lev(String(word), k); if (x < bd) { bd = x; best = k; } }
  const n = String(word).length;
  return best && bd < n && bd <= Math.max(1, Math.floor(n / 3)) ? best : null;
}

/** The browser's error, in beginner words. */
export function friendly(err) {
  if (err instanceof MKError || err instanceof LoopStop) return err.message;
  const msg = String(err?.message ?? err);
  if (err instanceof RangeError && /call stack/i.test(msg)) return 'a function calls itself again and again and never stops';
  let x = msg.match(/Cannot read propert(?:y|ies) of (null|undefined) \(reading '([^']+)'\)/);
  if (x) return `the code reads .${x[2]} of something that is ${x[1]} (empty). Check it first, e.g. if (next) { … }: api.nearestRival gives null when there is no other rival`;
  x = msg.match(/^(\S+) is not a function/);
  if (x) return `${x[1]} is not a function you can call`;
  x = msg.match(/^(\S+) is not defined/);
  if (x) return `${x[1]} is not defined: a name that does not exist here. Use api.… or a name you made yourself`;
  return msg;
}

export function lineIn(err, url) {
  if (!url) return null;
  for (const ln of String(err?.stack ?? '').split('\n')) {
    if (!ln.includes(url)) continue;
    const m = ln.match(/:(\d+):(\d+)\)?\s*$/);
    if (m) return Number(m[1]);
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/*  read-only views                                                         */
/* ------------------------------------------------------------------------ */

function view(kind, keys, read, write = null) {
  const target = {};
  return new Proxy(target, {
    get(_, k) {
      if (typeof k === 'symbol') return undefined;
      if (k === 'toString' || k === 'toJSON') return () => `${kind}`;
      if (k === 'then' || k === 'constructor') return undefined;
      if (!keys.includes(k)) {
        const dm = didYouMean(k, keys);
        throw new MKError(`${kind}.${k} does not exist.${dm ? ` Did you mean ${kind}.${dm}?` : ''} A ${kind} has: ${keys.join(', ')}`);
      }
      return read(k);
    },
    set(_, k) {
      throw new MKError(`${kind}.${String(k)} cannot be changed here.${write ?? ''}`);
    },
    has(_, k) { return keys.includes(k); },
    ownKeys() { return keys; },
    getOwnPropertyDescriptor(_, k) { return keys.includes(k) ? { enumerable: true, configurable: true, value: read(k) } : undefined; },
  });
}

const RIVAL_KEYS = ['name', 'health', 'maxHealth', 'x', 'z', 'state', 'sees', 'distance', 'sightRange', 'attackRange', 'frozen', 'memory'];
const PLAYER_KEYS = ['x', 'z', 'health', 'moving', 'aimingAt'];
const SHOT_KEYS = ['damage', 'part', 'distance', 'blaster'];
const MATCH_KEYS = ['me', 'them', 'target', 'theirName', 'myName', 'players', 'leader', 'tagsToWin', 'streak', 'bonus', 'win'];
export const API_NAMES = ['nearestRival', 'distance', 'random', 'freeze', 'push', 'damage', 'zap', 'moveToward', 'moveAway', 'dodge', 'stop', 'shoot', 'heal', 'say', 'after', 'jump'];

const r1 = (n) => Math.round(n * 10) / 10;

/* ------------------------------------------------------------------------ */
/*  one hook                                                                */
/* ------------------------------------------------------------------------ */

const NEED = { onHit: 5, think: 20, onTag: 1 };
const TAG = { weapons: 'ARMORY', enemies: 'RIVALS', online: 'ONLINE' };

class Hook {
  constructor(hooks, file, name, fn, url) {
    Object.assign(this, { hooks, file, name, fn, url });
    this.runs = 0;
    this.words = new Set();
    this.off = false;
    this.error = null;
    this.slow = 0;
    this.need = NEED[name];
  }

  /** proof = enough clean runs AND at least one api call that did something (api.after alone only schedules) */
  get proven() { return this.runs >= this.need && [...this.words].some((w) => w !== 'after') && !this.off; }

  /** Suffix for a proof line: `onHit freeze+zap` · `onHit NOT YET`. */
  get proofWord() {
    if (this.proven) return `${this.name} ${[...this.words].join('+')}`;
    return `${this.name} NOT YET`;
  }

  status() {
    if (this.off) return `${this.name} is off: fix the line above, Commit, reload`;
    if (this.proven) return `${this.name} works · ${this.runs} runs · uses ${[...this.words].join(', ')}`;
    const left = Math.max(0, this.need - this.runs);
    const what = this.name === 'onHit' ? 'hits with key 4' : this.name === 'think' ? 'thinks' : 'tags';
    if (left > 0) return `${this.name} ran ${this.runs}/${this.need} ${what}`;
    return `${this.name} ran ${this.runs} times but no api call did anything yet`;
  }

  run(fn, args) {
    if (this.off) return undefined;
    const prev = G.current;
    G.current = this;
    G.loopN = 0;
    G.max = LOOP_MAX;
    const t0 = performance.now();
    G.deadline = t0 + BUDGET_MS;
    this._used = [];
    let out;
    try {
      out = fn(...args);
      if (out && typeof out.then === 'function') throw new MKError(`${this.name} must not be async (no "async" or "await" in a hook)`);
    } catch (e) {
      this.fail(e);
      return undefined;
    } finally {
      G.current = prev;
      G.deadline = Infinity;
    }
    const ms = performance.now() - t0;
    if (ms > 40 && ++this.slow >= 3) {
      this.fail(new MKError(`${this.name} is too slow (${Math.round(ms)} ms in one call). Make it do less each time`));
      return undefined;
    }
    if (fn === this.fn) this.runs++;
    for (const w of this._used) this.words.add(w);
    return out;
  }

  fail(err) {
    if (this.off) return;
    this.off = true;
    const line = lineIn(err, this.url);
    const what = friendly(err);
    this.error = {
      file: `mods/${this.file}.js`, line, hook: this.name, what,
      text: `mods/${this.file}.js${line ? ` line ${line}` : ''} · ${this.name} · ${what} · ${this.name} is off until you fix it`,
    };
    console.error(`${TAG[this.file]} ⚠ ${this.error.text}. Copy this line and send it to ChatGPT with: Fix this:`);
    this.hooks.onError(this);
  }
}

/* ------------------------------------------------------------------------ */
/*  all hooks + api                                                         */
/* ------------------------------------------------------------------------ */

const CSS = `
.mk-say { position:fixed; z-index:55; pointer-events:none; transform:translate(-50%,-100%);
  font:800 14px/1.1 Inter,Arial,sans-serif; padding:5px 9px; border-radius:8px; white-space:nowrap;
  background:#fff; color:#061016; box-shadow:0 2px 10px #0006; }
.mk-say.ice { background:#bfefff; }
`;

export class Hooks {
  /** @param sys ModSystem */
  constructor(sys) {
    this.sys = sys;
    this.list = {};
    this.errors = [];
    this.pending = []; // api.after
    this.bubbles = []; // api.say over a rival
    this._p = new THREE.Vector3();
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this.views = new WeakMap(); // agent → view
    this.agentOf = new WeakMap(); // view → agent
    this._dmgWin = { t: 0, sum: 0 };
    this._sayAt = new WeakMap();
    if (!document.getElementById('mk-say-css')) {
      const st = document.createElement('style');
      st.id = 'mk-say-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    const f = sys.kit.files;
    const add = (file, name, ok) => {
      const r = f[file];
      const fn = !r?.error && r?.mod?.[name];
      if (typeof fn === 'function' && ok) this.list[name] = new Hook(this, file, name, fn, r.url);
      else if (!r?.error && r?.mod?.[name] !== undefined && typeof fn !== 'function' && ok) {
        this.list[name] = new Hook(this, file, name, () => {}, r.url);
        this.list[name].fail(new MKError(`${name} must be a function: export function ${name}(…) { … }`));
      }
    };
    add('weapons', 'onHit', sys.kit.mine.ok);
    add('enemies', 'think', sys.kit.armoryOpen);
    add('online', 'onTag', sys.kit.onlineOpen);
    this.api = this._makeApi();

    // onHit: queue the hit now, run it in update() after the damage was applied
    this._hits = [];
    const w = sys.weapons;
    sys._off.push(sys.ctx.events.on('bullet:impact', (e) => {
      if (!this.list.onHit || e.exit || !e.actor || e.actor.remote || typeof e.actor.applyDamage !== 'function') return;
      if (w.activeId !== 'mine' || this._hits.length > 16) return;
      this._hits.push({ a: e.actor, damage: e.damage, part: e.part, point: e.point?.clone?.() });
    }));
  }

  onError() {
    this.errors = Object.values(this.list).filter((h) => h.error).map((h) => h.error);
    this.sys.panel.refresh();
  }

  /** Proof suffix for one hook name, or '' when the file has no such hook. */
  proof(name) {
    const h = this.list[name];
    return h ? ` · ${h.proofWord}` : '';
  }

  /* ---------------- views ---------------- */

  rivalView(a) {
    let v = this.views.get(a);
    if (v) return v;
    a.mk ??= this._agentState(a);
    const memory = {};
    v = view('rival', RIVAL_KEYS, (k) => {
      const p = this.sys.ai.playerPosition(this._p);
      switch (k) {
        case 'name': return a.name ?? a.variantName;
        case 'health': return Math.max(0, Math.round(a.health));
        case 'maxHealth': return a.maxHealth;
        case 'x': return r1(a.position.x);
        case 'z': return r1(a.position.z);
        case 'state': {
          if (!a.hasTarget) return 'PATROL';
          return Math.hypot(a.position.x - p.x, a.position.z - p.z) < a.weaponRange ? 'ATTACK' : 'CHASE';
        }
        case 'sees': return !!a.hasTarget;
        case 'distance': return r1(Math.hypot(a.position.x - p.x, a.position.z - p.z));
        case 'sightRange': return a.viewRange;
        case 'attackRange': return a.weaponRange;
        case 'frozen': return a.mk.frozen > 0;
        case 'memory': return memory;
        default: return undefined;
      }
    }, ' Store your own values in rival.memory, and use api.freeze, api.push, api.damage… to change a rival');
    this.views.set(a, v);
    this.agentOf.set(v, a);
    return v;
  }

  get playerView() {
    if (this._pv) return this._pv;
    const pl = this.sys.player;
    this._pv = view('player', PLAYER_KEYS, (k) => {
      const p = pl.position;
      if (k === 'x') return r1(p.x);
      if (k === 'z') return r1(p.z);
      if (k === 'health') return Math.round(pl.health?.value ?? 100);
      if (k === 'moving') { const v = pl.velocity; return v ? Math.hypot(v.x, v.z) > 0.5 : false; }
      if (k === 'aimingAt') { const a = this._aimedAgent(); return a ? this.rivalView(a) : null; }
      return undefined;
    }, ' Use api.heal to give the player health');
    return this._pv;
  }

  /**
   * player.aimingAt: the rival under the crosshair right now, or null. The crosshair ray passes
   * within the rival's body (chest or head, about half a metre wide), the rival is in front and
   * closer than 120 m, and no wall is in between. Worked out once per frame.
   */
  _aimedAgent() {
    const sys = this.sys;
    const now = sys.ctx.time.elapsed;
    if (this._aimAt === now) return this._aim;
    this._aimAt = now;
    this._aim = null;
    const cam = sys.ctx.camera;
    if (!cam || sys.player.dead) return null;
    const o = cam.getWorldPosition(this._ao ??= new THREE.Vector3());
    const d = cam.getWorldDirection(this._ad ??= new THREE.Vector3());
    const v = this._av ??= new THREE.Vector3();
    const phys = this._phys ??= sys.ctx.peek?.('physics') ?? sys.ctx.get?.('physics');
    let best = null, bt = Infinity, bp = null;
    for (const a of sys.ai.agents) {
      if (!a.alive || a.remote) continue;
      const s = a.scale ?? 1;
      for (const h of [1.25, 1.7]) {
        v.set(a.position.x, a.position.y + h * s, a.position.z).sub(o);
        const t = v.dot(d);
        if (t < 0.5 || t > 120 || t >= bt) continue;
        const perp = Math.sqrt(Math.max(0, v.lengthSq() - t * t));
        if (perp > 0.5 * s) continue;
        best = a; bt = t; bp = new THREE.Vector3(a.position.x, a.position.y + h * s, a.position.z);
      }
    }
    if (best && phys?.lineOfSight && !phys.lineOfSight(o, bp)) best = null;
    this._aim = best;
    return best;
  }

  /** World position of a rival view or the player view (feet), for api functions. */
  _pos(thing, fn, out) {
    const a = this.agentOf.get(thing);
    if (a) return out.copy(a.position);
    if (thing === this._pv || thing === this.playerView) return out.copy(this.sys.player.position);
    throw new MKError(`api.${fn} needs a rival or the player here, not ${thing === null ? 'null' : typeof thing}. Check it with if (…) first`);
  }

  _rival(thing, fn) {
    const a = this.agentOf.get(thing);
    if (!a) throw new MKError(`api.${fn} needs a rival, not ${thing === null ? 'null' : thing === this._pv ? 'the player' : typeof thing}${thing === null ? ': check it with if (…) first' : ''}`);
    return a;
  }

  /** Two arguments that must be different things (a rival cannot be pushed away from itself). */
  _notSame(a, b, fn, hint) {
    if (a !== undefined && a === b) {
      throw new MKError(`api.${fn} got the same ${a === this._pv ? 'player' : 'rival'} twice, so nothing would happen. ${hint}`);
    }
  }

  _num(v, fn, what) {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new MKError(`api.${fn} needs a number for ${what}, not ${v === undefined ? 'nothing' : JSON.stringify(v)}`);
    return n;
  }

  _agentState(a) {
    const st = { frozen: 0, order: null, push: null, thinkT: Math.random() * 0.25, label: null };
    // instance-level patches: the core AI file stays untouched
    const think = a._think.bind(a), move = a._move.bind(a), update = a.update.bind(a);
    a.update = (dt, ctx) => {
      if (st.frozen > 0 && a.alive) {
        st.frozen -= dt;
        a.speed = 0;
        a.wantFire = false;
        a._drive(dt);
        if (st.push) this._applyPush(a, st, dt);
        return;
      }
      update(dt, ctx);
    };
    a._think = (dt) => { think(dt); this._applyOrder(a, st, dt); };
    a._move = (dt) => {
      move(dt);
      if (st.order?.path) st.order.idx = a.pathIndex;
      if (st.push) this._applyPush(a, st, dt);
    };
    return st;
  }

  _applyPush(a, st, dt) {
    const p = st.push;
    const k = Math.min(1, dt / p.left);
    const dx = p.x * k, dz = p.z * k;
    p.x -= dx; p.z -= dz; p.left -= dt;
    if (a.controller) { a.controller.move(dx, 0, dz); a.position.copy(a.controller.position); }
    else { a.position.x += dx; a.position.z += dz; }
    if (p.left <= 0) st.push = null;
  }

  _applyOrder(a, st, dt) {
    const o = st.order;
    if (!o) return;
    o.left -= dt;
    if (o.left <= 0 || !a.alive) { st.order = null; st.label = null; return; }
    if (o.kind === 'stop') { a.hasMoveTarget = false; a.desiredSpeed = 0; return; }
    if (o.kind === 'shoot') { if (a.hasTarget) a.wantFire = true; return; }
    // a walk order: keep our own path even if the core brain planned another one
    const now = this.sys.ctx.time.elapsed;
    if (o.dest && (!o.path || now - o.pathAt > 0.5)) {
      if (o.kind !== 'dodge' || !o.path) {
        const d = o.target ? this._destFor(a, o) : o.dest;
        if (a._goTo(d) && !a.pathPending) { o.path = a.path.slice(0, a.pathLen).map((v) => v.clone()); o.idx = 0; o.pathAt = now; }
        else if (!a.pathPending && o.alt) { o.dest = o.alt; o.alt = null; } // a wall on that side: dodge the other way
      }
    } else if (o.path) {
      for (let i = 0; i < o.path.length; i++) a.path[i].copy(o.path[i]);
      a.pathLen = o.path.length;
      a.pathIndex = Math.min(o.idx, o.path.length);
      a.hasMoveTarget = a.pathIndex < a.pathLen;
      if (a.pathLen) a.moveTarget.copy(o.path[a.pathLen - 1]);
      a.pathPending = false;
    }
    a.desiredSpeed = o.speed;
    a.crouch = false;
  }

  _destFor(a, o) {
    const t = o.target.alive === false ? null : o.target.position ?? null;
    const tp = t ?? o.dest;
    if (o.kind === 'away') {
      const dx = a.position.x - tp.x, dz = a.position.z - tp.z, l = Math.hypot(dx, dz) || 1;
      return o.dest.set(a.position.x + (dx / l) * 8, a.position.y, a.position.z + (dz / l) * 8);
    }
    return o.dest.set(tp.x, a.position.y, tp.z);
  }

  _order(a, kind, extra = {}) {
    a.mk ??= this._agentState(a);
    a.mk.order = { kind, left: 0.45, path: null, dest: null, speed: 3.6, ...extra };
    a.mk.label = kind;
  }

  _use(word) { G.current?._used?.push(word); }

  _makeApi() {
    const H = this;
    const sys = this.sys;
    const fns = {
      nearestRival(thing) {
        // read-only helpers (nearestRival, distance, random) are not proof words
        const from = H._pos(thing, 'nearestRival', H._a);
        const self = H.agentOf.get(thing);
        let best = null, bd = Infinity;
        for (const a of sys.ai.agents) {
          if (!a.alive || a.remote || a === self) continue;
          const d = (a.position.x - from.x) ** 2 + (a.position.z - from.z) ** 2;
          if (d < bd) { bd = d; best = a; }
        }
        return best ? H.rivalView(best) : null;
      },
      distance(a, b) {
        const p = H._pos(a, 'distance', H._a), q = H._pos(b, 'distance', H._b);
        return r1(Math.hypot(p.x - q.x, p.z - q.z));
      },
      random(min = 0, max = 1) {
        const lo = H._num(min, 'random', 'min'), hi = H._num(max, 'random', 'max');
        return lo + Math.random() * (hi - lo);
      },
      freeze(rival, seconds = 1) {
        const a = H._rival(rival, 'freeze');
        const s = Math.max(0.1, Math.min(3, H._num(seconds, 'freeze', 'seconds')));
        if (a.alive) {
          a.mk.frozen = Math.max(a.mk.frozen, s);
          H._bubble(a, '❄', s, true);
        } else {
          // the hit already tagged it out (a one-shot head hit): still SHOW the freeze where it fell
          H._bubble(a, '❄ FROZEN', Math.min(s, 1.5), true, true);
          sys.fx.viewFlash?.(a.position.x, a.position.y + 1, a.position.z, 0.55, 0.85, 1, 0.6);
        }
        H._use('freeze');
      },
      push(rival, from, power = 5) {
        const a = H._rival(rival, 'push');
        H._notSame(rival, from, 'push', 'api.push(rival, player, 6) pushes it away from you');
        const f = H._pos(from, 'push', H._a);
        const pw = Math.max(1, Math.min(10, H._num(power, 'push', 'power')));
        let dx = a.position.x - f.x, dz = a.position.z - f.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        if (!a.alive) return;
        a.mk.push = { x: dx * pw * 0.6, z: dz * pw * 0.6, left: 0.35 };
        H._use('push');
      },
      damage(rival, amount) {
        const a = H._rival(rival, 'damage');
        let n = Math.max(0, Math.min(50, H._num(amount, 'damage', 'amount')));
        const now = sys.ctx.time.elapsed;
        if (now - H._dmgWin.t > 1) H._dmgWin = { t: now, sum: 0 };
        n = Math.min(n, 100 - H._dmgWin.sum);
        if (n <= 0 || !a.alive) return;
        H._dmgWin.sum += n;
        a.applyDamage(n, 'torso', H._b.copy(a.position).setY(a.position.y + 1.2), null);
        H._use('damage');
      },
      zap(from, to) {
        H._notSame(from, to, 'zap', 'api.zap(rival, next) draws a laser from this rival to another one');
        const p = H._pos(from, 'zap', new THREE.Vector3()).add(new THREE.Vector3(0, 1.3, 0));
        const q = H._pos(to, 'zap', new THREE.Vector3()).add(new THREE.Vector3(0, 1.3, 0));
        sys.fx.tracer(p, q, 400, { glow: sys.kit.mine.data?.glow ?? sys.kit.game.data.accent });
        H._use('zap');
      },
      moveToward(rival, target) {
        const a = H._rival(rival, 'moveToward');
        const t = H.agentOf.get(target) ?? (target === H.playerView ? { position: sys.player.position } : null);
        if (!t) throw new MKError('api.moveToward needs a target: the player or a rival');
        H._notSame(rival, target, 'moveToward', 'api.moveToward(rival, player) walks it toward you');
        if (!a.alive) return;
        H._order(a, 'toward', { target: t, dest: new THREE.Vector3(), speed: 3.8 });
        H._use('moveToward');
      },
      moveAway(rival, target) {
        const a = H._rival(rival, 'moveAway');
        const t = H.agentOf.get(target) ?? (target === H.playerView ? { position: sys.player.position } : null);
        if (!t) throw new MKError('api.moveAway needs a target: the player or a rival');
        H._notSame(rival, target, 'moveAway', 'api.moveAway(rival, player) runs it away from you');
        if (!a.alive) return;
        H._order(a, 'away', { target: t, dest: new THREE.Vector3(), speed: 4.4 });
        H._use('moveAway');
      },
      dodge(rival) {
        const a = H._rival(rival, 'dodge');
        const p = sys.player.position;
        let dx = p.x - a.position.x, dz = p.z - a.position.z;
        const l = Math.hypot(dx, dz) || 1;
        const side = Math.random() < 0.5 ? 1 : -1;
        const dest = new THREE.Vector3(a.position.x + (-dz / l) * 3 * side, a.position.y, a.position.z + (dx / l) * 3 * side);
        const alt = new THREE.Vector3(a.position.x - (-dz / l) * 3 * side, a.position.y, a.position.z - (dx / l) * 3 * side);
        if (!a.alive || a.mk?.order?.kind === 'dodge') return; // tagged out, or already dodging
        H._order(a, 'dodge', { dest, alt, speed: 5.2, left: 0.7 });
        H._use('dodge');
      },
      jump(rival) {
        // the core already integrates gravity + capsule collision for rivals (agent._move):
        // an upward speed on the ground is all a jump needs. One jump per 1.2 s.
        const a = H._rival(rival, 'jump');
        const now = sys.ctx.time.elapsed;
        if (!a.alive || a.mk.frozen > 0 || !a.grounded || now - (a.mk.jumpAt ?? -9) < 1.2) return false;
        a.mk.jumpAt = now;
        a.velocity.y = 5.6;
        H._use('jump');
        return true;
      },
      stop(rival) {
        const a = H._rival(rival, 'stop');
        if (!a.alive) return;
        H._order(a, 'stop');
        H._use('stop');
      },
      shoot(rival) {
        const a = H._rival(rival, 'shoot');
        if (!a.alive) return;
        H._order(a, 'shoot');
        H._use('shoot');
      },
      heal(amount) {
        const n = Math.max(0, Math.min(50, H._num(amount, 'heal', 'amount')));
        const hp = sys.player.health;
        if (!hp || sys.player.dead || hp.value >= hp.max || n <= 0) return; // full health: nothing to give
        hp.value = Math.min(hp.max, hp.value + n);
        H._use('heal');
      },
      say(text, rival) {
        const t = String(text ?? '').slice(0, 40);
        if (rival !== undefined && rival !== null) {
          const a = H._rival(rival, 'say');
          const last = H._sayAt.get(a) ?? -9;
          const now = sys.ctx.time.elapsed;
          if (now - last >= 1) { H._sayAt.set(a, now); H._bubble(a, t, 1.6); }
        } else {
          const now = sys.ctx.time.elapsed;
          if (now - (H._toastAt ?? -9) >= 1) { H._toastAt = now; sys.panel.toast(t, 2); }
        }
        H._use('say');
      },
      after(seconds, fn) {
        const s = Math.max(0.1, Math.min(10, H._num(seconds, 'after', 'seconds')));
        if (typeof fn !== 'function') throw new MKError('api.after needs a function: api.after(1, () => { … })');
        if (H.pending.length >= 20) throw new MKError('api.after: 20 things are already waiting. Use fewer api.after calls');
        H.pending.push({ at: sys.ctx.time.elapsed + s, fn, hook: G.current });
        H._use('after');
      },
    };
    return new Proxy(Object.freeze({ ...fns }), {
      get(t, k) {
        if (typeof k === 'symbol') return undefined;
        if (k === 'then' || k === 'toJSON') return undefined;
        if (k in t) return t[k];
        const dm = didYouMean(k, API_NAMES);
        throw new MKError(`api.${k} does not exist.${dm ? ` Did you mean api.${dm}?` : ''} See the list in HOOKS.md`);
      },
      set(_, k) { throw new MKError(`api.${String(k)} cannot be changed`); },
    });
  }

  _bubble(a, text, secs, ice = false, fixed = false) {
    let b = this.bubbles.find((x) => x.a === a && x.ice === ice);
    if (!b) {
      const el = document.createElement('div');
      el.className = `mk mk-say${ice ? ' ice' : ''}`;
      document.body.appendChild(el);
      b = { a, el, ice, left: 0 };
      this.bubbles.push(b);
    }
    b.el.textContent = text;
    b.left = secs;
    b.fixed = fixed; // fixed text, shown even after the rival is tagged out
    if (fixed) b.at = a.position.clone();
  }

  /* ---------------- per frame ---------------- */

  update(dt, ctx) {
    const sys = this.sys;
    // onHit, after the hit's damage was applied
    const onHit = this.list.onHit;
    if (this._hits.length) {
      const hits = this._hits;
      this._hits = [];
      if (onHit && !onHit.off) {
        const name = sys.kit.mine.data?.name ?? 'myBlaster';
        const pp = sys.player.position;
        for (const h of hits) {
          const part = h.part === 'head' ? 'head' : h.part === 'arm' ? 'arm' : h.part === 'leg' ? 'leg' : 'body';
          const dist = h.point ? r1(Math.hypot(h.point.x - pp.x, h.point.z - pp.z)) : 0;
          const shot = view('shot', SHOT_KEYS, (k) => ({ damage: Math.round(h.damage ?? 0), part, distance: dist, blaster: name })[k]);
          onHit.run(onHit.fn, [this.rivalView(h.a), shot, this.api, this.playerView]);
        }
      }
    }
    // think, 4 times a second per rival
    const think = this.list.think;
    if (think && !think.off) {
      for (const a of sys.ai.agents) {
        if (!a.alive || a.remote) continue;
        a.mk ??= this._agentState(a);
        a.mk.thinkT -= dt;
        if (a.mk.thinkT > 0) continue;
        a.mk.thinkT = 0.25;
        if (a.mk.frozen > 0) continue;
        think.run(think.fn, [this.rivalView(a), this.playerView, this.api]);
        if (think.off) break;
      }
    }
    // api.after
    if (this.pending.length) {
      const now = ctx.time.elapsed;
      const due = this.pending.filter((p) => p.at <= now);
      if (due.length) {
        this.pending = this.pending.filter((p) => p.at > now);
        for (const p of due) p.hook?.run(p.fn, []);
      }
    }
    // bubbles over rivals
    const cam = ctx.camera, w = innerWidth, h = innerHeight;
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.left -= dt;
      if (b.ice && !b.fixed && b.a.mk) b.left = Math.min(b.left, b.a.mk.frozen);
      if (b.left <= 0 || (!b.a.alive && !b.fixed)) { b.el.remove(); this.bubbles.splice(i, 1); continue; }
      if (b.ice && !b.fixed) b.el.textContent = `❄ ${b.left.toFixed(1)} s`;
      const a = b.a;
      const at = b.fixed ? b.at : a.position;
      this._p.set(at.x, at.y + (b.ice ? 2.5 : 2.9) * (a.scale ?? 1), at.z).project(cam);
      const vis = this._p.z < 1 && Math.abs(this._p.x) < 1.2 && Math.abs(this._p.y) < 1.2;
      b.el.style.display = vis ? '' : 'none';
      if (vis) { b.el.style.left = `${((this._p.x + 1) / 2) * w}px`; b.el.style.top = `${((1 - this._p.y) / 2) * h}px`; }
    }
  }

  /**
   * onTag from the online room (2–4 players): `info` = { me, them, target, myName, tagsToWin, streak,
   * players:[{name, score}] }. Returns { bonus, win } the hook asked for (win = true for me, or a player name).
   */
  runOnTag(info) {
    const h = this.list.onTag;
    if (!h || h.off) return null;
    const ask = { bonus: 0, win: null };
    let used = false;
    const players = Object.freeze(info.players.map((p) => Object.freeze({ ...p })));
    const names = players.map((p) => p.name);
    // leader BEFORE this tag; on a tie the player I just tagged counts as the leader (then others, me last)
    const rank = (p) => (p.name === info.target ? 0 : p.name === info.myName ? 2 : 1);
    const leader = [...players].sort((a, b) => b.score - a.score || rank(a) - rank(b))[0]?.name ?? info.myName;
    const match = view('match', MATCH_KEYS, (k) => {
      switch (k) {
        case 'me': return info.me;
        case 'them': return info.them;
        case 'target': case 'theirName': return info.target;
        case 'myName': return info.myName;
        case 'tagsToWin': return info.tagsToWin;
        case 'streak': return info.streak;
        case 'players': return players;
        case 'leader': return leader;
        case 'bonus': return (n = 1) => {
          if (used) throw new MKError('match.bonus can be used once per tag');
          used = true;
          ask.bonus = Math.max(1, Math.min(2, Math.round(this._num(n, 'bonus', 'points'))));
          this._use('bonus');
        };
        case 'win': return (player) => {
          if (player === undefined || player === null || player === info.myName) ask.win = true;
          else if (names.includes(player)) ask.win = player;
          else throw new MKError(`match.win needs a player name from match.players (${names.join(', ')}), or nothing for you`);
          this._use('win');
        };
        default: return undefined;
      }
    });
    h.run(h.fn, [match, this.api]);
    return h.off ? null : ask;
  }

  dispose() {
    for (const b of this.bubbles) b.el.remove();
    this.bubbles.length = 0;
  }
}
