/**
 * MOD KIT · glue between the learner's mod files and the game.
 *
 *   prepareModkit()  runs BEFORE the engine boots: loads + checks the four mod
 *                    files and decides which stations are unlocked. The result
 *                    rides on `config.modkit`, which weapons and ai read.
 *   ModSystem        an engine system: lock panel (key L), colours, welcome
 *                    line, waves, "tagged out" + respawn, proof lines, and the
 *                    online duel (src/modkit/duel.js).
 *
 * Learner-visible words follow GLOSSARY.md: blaster, rival, wave, tagged out,
 * proof line, NOT YET. Never kill / dead / blood / fail.
 */
import * as THREE from 'three';
import { loadMods, loadMod } from './loader.js';
import * as R from './rules.js';
import { LockPanel } from './panel.js';
import { Duel } from './duel.js';
import { StateLabels } from './labels.js';
import { Hooks } from './hooks.js';
import { laserRgb } from '../fx/util.js';
import { getStyle } from '../style/index.js';

/* global __BUILD_SHA__ */
export const BUILD = typeof __BUILD_SHA__ === 'string' && __BUILD_SHA__ ? __BUILD_SHA__ : 'local';

const untouched = (b) => b && typeof b === 'object' && !b.name && !b.damage && !b.rpm && !b.magSize;

export async function prepareModkit() {
  const loaded = await loadMods();
  const f = loaded.files;
  const bad = (n) => (f[n].error ? { ok: false, notes: [f[n].error.text], fileError: f[n].error } : null);

  const game = bad('game') ?? R.checkGame(f.game.mod.game);
  if (!game.data) game.data = R.checkGame({}).data;
  // A broken game.js keeps the default name and colours.
  if (bad('game')) game.data = { name: 'Laser Arena', welcome: '', accent: '#2ee6ff', accent2: '#ff4fd8', good: '#7dff8a' };

  // mods/look.js holds the look of the game (style: + colours): missing = defaults, broken = a note in the Locks panel, never a stop.
  const lf = await loadMod('look');
  const lookMissing = lf.error && lf.error.line == null;
  if (lf.error && !lookMissing) loaded.errors.push(lf.error);
  const look = lf.error ? { ok: lookMissing, ran: false, notes: [], data: {} } : { ...R.checkLook(lf.mod.look), ran: true };

  const armory = bad('weapons') ?? R.checkArmory(f.weapons.mod.armory);
  const armoryOpen = armory.ok;

  let mine = { ok: false, empty: true, notes: [] };
  if (!bad('weapons') && armoryOpen) {
    if (untouched(f.weapons.mod.myBlaster)) mine = { ok: false, empty: true, notes: [] };
    else mine = R.checkMyBlaster(f.weapons.mod.myBlaster);
  }
  // Optional stretch: a twin blaster on key 3 (same shape as myBlaster). Absent = key 3 stays free.
  let twin = { ok: false, absent: true, notes: [] };
  if (!bad('weapons') && armoryOpen && f.weapons.mod.twinBlaster !== undefined) {
    twin = untouched(f.weapons.mod.twinBlaster) ? { ok: false, absent: true, notes: [] } : R.checkMyBlaster(f.weapons.mod.twinBlaster, 'twinBlaster');
  }

  // Rivals and Online wait for the Armory: until then show one clear line, not a list.
  const needArmory = { ok: false, needs: 'armory', notes: ['Unlock the Armory first: you need a blaster before anyone can face you.'] };
  const rivals = !armoryOpen ? needArmory : bad('enemies') ?? R.checkRivals(f.enemies.mod);
  const online = !armoryOpen ? needArmory : bad('online') ?? R.checkOnline(f.online.mod.online);
  const accent = game.data.accent;
  const weaponPlan = [];
  if (armoryOpen) {
    const a = armory.data;
    weaponPlan.push({ id: 'rifle', key: 'Digit1', base: 'rifle', label: a.name, damage: a.damage, rpm: a.rpm, magSize: a.magSize, reserve: a.magSize * 6, tracerEvery: 1, glow: accent });
    weaponPlan.push({ id: 'smg', key: 'Digit2', base: 'smg', label: 'Arena SMG', tracerEvery: 1, glow: accent });
    if (twin.ok) {
      const t = twin.data;
      weaponPlan.push({ id: 'twin', key: 'Digit3', base: t.base, label: t.name, damage: t.damage, rpm: t.rpm, magSize: t.magSize, reserve: t.magSize * 6, tracerEvery: 1, glow: t.glow });
    }
    if (mine.ok) {
      const m = mine.data;
      weaponPlan.push({ id: 'mine', key: 'Digit4', base: m.base, label: m.name, damage: m.damage, rpm: m.rpm, magSize: m.magSize, reserve: m.magSize * 6, tracerEvery: 1, glow: m.glow });
    }
  } else {
    // Locked: the core still needs its 'rifle' (hard-coded ids), it just stays hidden.
    weaponPlan.push({ id: 'rifle', key: null, base: 'rifle', glow: accent });
  }

  const kit = {
    build: BUILD,
    errors: loaded.errors,
    files: f,
    game,
    look,
    armory,
    mine,
    twin,
    rivals,
    online,
    armoryOpen,
    rivalsOpen: rivals.ok === true,
    onlineOpen: online.ok === true,
    // setup M6 / R-03-6: `?nettest` = a test room that works while Online is still locked
    nettest: new URLSearchParams(location.search).has('nettest'),
    // Armory open but Rivals still locked: practice rivals (health 100) to aim at.
    practiceRivals: armoryOpen && rivals.ok !== true,
    weaponPlan,
  };
  consoleLines(kit);
  return kit;
}

/**
 * MK-R7: exactly one console line per station on every load, so a learner can
 * type GAME / ARMORY / RIVALS / ONLINE in the console's Filter box.
 * open → info · locked → warn (yellow) · typo → error (red).
 */
function consoleLines(k) {
  const typo = (tag, res) => {
    const e = res.fileError;
    const where = e.line ? ` near line ${e.line}` : '';
    console.error(`${tag} ⚠ ${e.file} has a typo${where}: ${e.raw ?? e.text}. Copy this line and send it to ChatGPT with: Fix this:`);
  };
  const locked = (tag, res) => {
    const more = res.notes.length > 1 ? ` (+${res.notes.length - 1} more: press L in the game)` : '';
    console.warn(`${tag} 🔒 ${res.notes[0] ?? 'locked'}${more}`);
  };
  const line = (tag, res, open) => (res.fileError ? typo(tag, res) : res.ok ? console.info(`${tag} 🔓 ${open()}`) : locked(tag, res));
  line('GAME', k.game, () => `${k.game.data.name} · build ${k.build}`);
  line('ARMORY', k.armory, () => {
    const a = k.armory.data, m = (k.mine.ok ? ` · key 4 ${k.mine.data.name} DPS ${k.mine.data.dps}` : '') + (k.twin.ok ? ` · key 3 ${k.twin.data.name} DPS ${k.twin.data.dps}` : '');
    return `${a.name} · DMG ${a.damage} · RPM ${a.rpm} · DPS ${a.dps}${m}`;
  });
  line('RIVALS', k.rivals, () => {
    const d = k.rivals.data;
    return `${d.rivals.map((r) => r.id).join(', ')} · ${d.waves.length} waves · ${d.waves.map((w) => w.count).join(' / ')}`;
  });
  line('ONLINE', k.online, () => `${k.online.data.nickname} · code ${k.online.data.codeLength} letters · ${k.online.data.sendRate}/s · first to ${k.online.data.tagsToWin} · up to ${k.online.data.maxPlayers} players`);
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class ModSystem {
  static id = 'modkit';
  static deps = ['ui', 'ai', 'weapons', 'player', 'fx', 'world'];

  init(ctx) {
    this.ctx = ctx;
    this.kit = ctx.config.modkit;
    this.ui = ctx.get('ui');
    this.ai = ctx.get('ai');
    this.player = ctx.get('player');
    this.fx = ctx.get('fx');
    this.world = ctx.get('world');
    this.weapons = ctx.get('weapons');
    const g = this.kit.game.data;

    // ---- name + colours -------------------------------------------------
    document.title = g.name;
    if (this.ui.menu?.sub) this.ui.menu.sub.textContent = g.name.toUpperCase();
    const hud = this.ui.root;
    hud.style.setProperty('--amber', g.accent);
    hud.style.setProperty('--cyan', g.accent);
    hud.style.setProperty('--red', g.accent2);
    hud.style.setProperty('--enemy', g.accent2);
    hud.style.setProperty('--blood', g.accent2);
    hud.style.setProperty('--ok', g.good);
    this.fx.laserTint = laserRgb(g.accent);
    this.fx.rivalTint = laserRgb(g.accent2);

    // ---- state ------------------------------------------------------------
    this.proof = { game: `GAME: ${g.name} · build ${this.kit.build}`, wave: null, room: null };
    this.waves = { phase: 'idle', index: -1, timer: 0, startedAt: 0, agents: [], list: this.kit.rivals.data?.waves ?? [] };
    this._started = false;
    this._respawnAt = -1;
    this._v = new THREE.Vector3();

    this._off = [];
    this.duel = new Duel(this);
    this.labels = new StateLabels(this);
    this.panel = new LockPanel(this);
    this.hooks = new Hooks(this); // onHit / think / onTag (HOOKS.md)

    // ---- events -------------------------------------------------------------
    this._off.push(ctx.events.on('player:death', () => this._onPlayerTagged()));
    this._onKey = (e) => {
      if (e.repeat || e.target?.tagName === 'INPUT') return;
      if (e.code === 'KeyL') this.panel.toggle();
      else if (e.code === 'KeyT') this.labels.toggle();
    };
    addEventListener('keydown', this._onKey);

    // Welcome line, then the panel opens by itself once so nobody is lost.
    this.panel.toast(g.welcome || `Welcome to ${g.name}!`, 6);
    if (this.kit.errors.length || !this.kit.armoryOpen || (this.kit.look.ran && !this.kit.look.ok)) this.panel.open(); // a wrong value in look.js opens the panel too

    window.__MODKIT__ = this;
  }

  /**
   * LOOK: <style> · sky #… · crates #… · N changes   (N = values that differ from the defaults).
   * Only when mods/look.js ran clean. A style forced by ?style= (the Look button) says "(preview)".
   */
  lookLine() {
    const l = this.kit.look;
    if (!l.ran || !l.ok) return null;
    const hex = (c) => {
      let h = String(c).trim().slice(1).toUpperCase();
      if (h.length === 3) h = [...h].map((x) => x + x).join('');
      return '#' + h;
    };
    const d = l.data, D = R.LOOK_DEFAULTS;
    const fileStyle = d.style ?? this.kit.game.data.style ?? D.style;
    const shown = getStyle();
    const preview = shown !== fileStyle ? ' (preview)' : '';
    return `LOOK: ${shown}${preview} · sky ${hex(d.sky ?? D.sky)} · crates ${hex(d.crates ?? D.crates)} · ${R.countLookChanges(d)} change${R.countLookChanges(d) === 1 ? '' : 's'}`;
  }

  /** Every proof line that exists right now, newest first per kind. */
  proofLines() {
    const k = this.kit, h = this.hooks;
    const line = (b) => `UNLOCKED: ${b.data.name} · DMG ${b.data.damage} · RPM ${b.data.rpm} · DPS ${b.data.dps}`;
    const out = [this.proof.game];
    const lk = this.lookLine();
    if (lk) out.push(lk);
    if (k.armory.ok) out.push(line(k.armory));
    // the hook's proof rides on the line of the blaster / wave / room it belongs to
    if (k.mine.ok) out.push(line(k.mine) + (h?.proof('onHit') ?? ''));
    if (k.twin.ok) out.push(line(k.twin));
    if (this.proof.wave) out.push(this.proof.wave + (h?.proof('think') ?? ''));
    if (this.proof.room) out.push(this.proof.room + (h?.proof('onTag') ?? ''));
    return out;
  }

  /* ---------------------------------------------------------------------- */
  /*  waves                                                                 */
  /* ---------------------------------------------------------------------- */

  startWaves() {
    if (!this.kit.rivalsOpen || this.duel.active) return;
    this.clearRivals();
    const w = this.waves;
    w.index = 0;
    w.phase = 'rest';
    w.timer = w.list[0].delay;
    w.startedAt = this.ctx.time.elapsed;
    w.lastAt = w.startedAt;
    w.times = [];
    this.proof.wave = null;
    this.ui.banner.show(`Wave 1 in ${Math.ceil(w.timer)} s`, `${w.list.length} waves`, 2.4);
    this.panel.refresh();
  }

  stopWaves() {
    this.waves.phase = 'idle';
    this.clearRivals();
  }

  clearRivals() {
    const ai = this.ai;
    for (const a of ai.agents) a.dispose();
    ai.agents.length = 0;
    ai.squads.length = 0;
    this.waves.agents = [];
  }

  _spawnWave(i) {
    const ai = this.ai;
    const wave = this.waves.list[i];
    const rival = this.kit.rivals.data.rivals.find((r) => r.id === wave.rival);
    const spawns = this.world?.spawnPoints ?? [];
    const player = ai.playerPosition(this._v).clone();
    let ranked = spawns.map((s) => ({ s, d: s.position.distanceTo(player) })).sort((a, b) => b.d - a.d);
    const far = ranked.filter((e) => e.d > 18);
    if (far.length) ranked = far;
    const squad = ai.createSquad();
    const made = [];
    for (let m = 0; m < wave.count; m++) {
      const anchor = ranked[(i + (m % 2)) % ranked.length].s;
      const route = [anchor.position.clone(), ...ranked.filter((e) => e.s !== anchor).slice(0, 2).map((e) => e.s.position.clone())];
      const ang = ai.rng.range(0, Math.PI * 2);
      const rad = ai.rng.range(0.8, 3.2);
      const p = anchor.position.clone().add(new THREE.Vector3(Math.cos(ang) * rad, 0, Math.sin(ang) * rad));
      const g = ai.grid;
      const ci = g ? g.nearest(p.x, p.z, anchor.position.y, 6, 1.4) : -1;
      if (ci >= 0) p.set(g.worldX(ci % g.nx), g.floor[ci], g.worldZ((ci / g.nx) | 0));
      else p.y = ai.groundAt(p.x, p.z, anchor.position.y + 4);
      const a = ai.spawn(rival.look, p, anchor.yaw + ai.rng.signed() * 0.7, {
        patrol: route,
        name: rival.id,
        health: rival.health,
        speedMul: rival.speed,
        weaponDamage: rival.damage,
        size: rival.size,
        tint: rival.tint,
        sightRange: rival.sightRange,
        attackRange: rival.attackRange,
      });
      squad.add(a);
      made.push(a);
    }
    this.waves.agents = made;
  }

  _cleanupTagged() {
    // Tagged-out rivals fade away after a moment and leave the game for good.
    const ai = this.ai;
    for (let i = ai.agents.length - 1; i >= 0; i--) {
      const a = ai.agents[i];
      if (a.alive || a.remote) continue;
      if ((a.deadTime ?? 0) > 2.5) {
        a.dispose();
        ai.agents.splice(i, 1);
        if (a.squad) {
          const k = a.squad.members.indexOf(a);
          if (k >= 0) a.squad.members.splice(k, 1);
          if (!a.squad.members.length) {
            const s = ai.squads.indexOf(a.squad);
            if (s >= 0) ai.squads.splice(s, 1);
          }
        }
      }
    }
  }

  _updateWaves(dt) {
    const w = this.waves;
    if (w.phase === 'rest') {
      w.timer -= dt;
      if (w.timer <= 0) {
        this._spawnWave(w.index);
        w.phase = 'fight';
        const wave = w.list[w.index];
        this.ui.banner.show(`Wave ${w.index + 1}`, `${wave.count} × ${wave.rival}`, 2.2);
      }
    } else if (w.phase === 'fight') {
      const left = w.agents.filter((a) => a.alive).length;
      if (left === 0) {
        const n = w.index + 1;
        const now = this.ctx.time.elapsed;
        const time = now - w.startedAt;
        w.times.push(now - w.lastAt); // this wave's rest + fight
        w.lastAt = now;
        this.proof.wave = `WAVE ${n} CLEARED · ${mmss(time)} · waves ${w.times.map(mmss).join(' / ')} · rival ${this.kit.rivals.data.rivals[0]?.id ?? '?'}`; // MK-R18
        if (n >= w.list.length) {
          w.phase = 'done';
          this.ui.banner.show(`Wave ${n} cleared`, `all waves in ${mmss(time)} · press L for your proof line`, 4);
        } else {
          w.index = n;
          w.phase = 'rest';
          w.timer = w.list[n].delay;
          this.ui.banner.show(`Wave ${n} cleared`, `next wave in ${Math.ceil(w.timer)} s`, 2.4);
        }
        this.panel.refresh();
      }
    }
    this.panel.setWaveStatus(this._waveText());
  }

  _waveText() {
    const w = this.waves;
    if (w.phase === 'rest') return `WAVE ${w.index + 1} IN ${Math.max(0, Math.ceil(w.timer))} s`;
    if (w.phase === 'fight') {
      const left = w.agents.filter((a) => a.alive).length;
      return `WAVE ${w.index + 1}/${w.list.length} · ${left} rival${left === 1 ? '' : 's'} left`;
    }
    if (w.phase === 'done') return `ALL ${w.list.length} WAVES CLEARED`;
    return '';
  }

  /** Practice rivals (Armory open, Rivals locked) come back 6 s after the last one is tagged out. */
  _updatePractice(dt) {
    const alive = this.ai.agents.some((a) => a.alive && !a.remote);
    if (alive || this.ai._navPending) { this._practiceT = 6; return; }
    this._practiceT = (this._practiceT ?? 6) - dt;
    if (this._practiceT <= 0) {
      this._practiceT = 6;
      this.clearRivals();
      this.ai.populate();
      this.ui.banner.show('Practice rivals are back', 'unlock Rivals to design your own', 2.4);
    }
  }

  /* ---------------------------------------------------------------------- */
  /*  tagged out + respawn                                                  */
  /* ---------------------------------------------------------------------- */

  _onPlayerTagged() {
    this.panel.flash('TAGGED OUT', 'back in 3 s');
    this._respawnAt = this.ctx.time.raw + 3;
    this.duel.onLocalTagged();
  }

  _respawn() {
    const n = this.world?.spawnPoints?.length ?? 1;
    const idx = this.duel.active ? this.duel.spawnIndex() : Math.floor(Math.random() * n);
    this.player.respawn(idx);
  }

  /* ---------------------------------------------------------------------- */
  /*  frame                                                                 */
  /* ---------------------------------------------------------------------- */

  update(dt, ctx) {
    // Waves start the first time the player takes control of the game.
    if (!this._started && ctx.input.pointerLocked && this.kit.rivalsOpen && !this.duel.active) {
      this._started = true;
      this.startWaves();
    }
    if (this._respawnAt > 0 && ctx.time.raw >= this._respawnAt) {
      this._respawnAt = -1;
      this._respawn();
    }
    if (!this.duel.active) this._updateWaves(dt);
    if (this.kit.practiceRivals && !this.duel.active) this._updatePractice(dt);
    this.hooks.update(dt, ctx);
    this.labels.update(ctx);
    this.panel.tick();
    this._cleanupTagged();
    this.duel.update(dt, ctx);
  }

  dispose() {
    for (const off of this._off ?? []) off?.();
    removeEventListener('keydown', this._onKey);
    this.duel?.close();
    this.hooks?.dispose();
  }
}
