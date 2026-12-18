/**
 * MOD KIT · Online room: 2–4 players, free-for-all (owner 2026-12-08: "cho phép
 * nhiều người chơi vào chơi online cùng"). The class keeps its old name `Duel`.
 *
 * STAR: the host is the centre (server role). Guests talk only to the host,
 * which relays what is meant for others and keeps the score.
 *
 * Who decides a hit? The SHOOTER. When my laser hits a player's avatar on my
 * screen, I send { t:'hit' } to that player, and their game takes the damage.
 * When they are tagged out, their game says who did it ({ t:'tagged', by }).
 * The HOST counts the tag and sends the scores to everyone. The tagger's own
 * onTag (mods/online.js) may ask for a bonus or a win ({ t:'rule' }), which
 * the host applies.
 *
 * Every game message carries f = sender's player number (pid, host = 0). The
 * host stamps f itself for guest messages, so nobody can speak for someone else.
 *   hello   { nick, color }                              guest → host
 *   welcome { you:pid }                                  host → new guest
 *   roster  { players:[{pid,nick,color,score}], tagsToWin, max }   host → all
 *   s       { p:[x,y,z], y, sp, d:0|1, sh:[[…6]], g }    everyone (host relays)
 *   hit     { a, o:[x,y,z], to:pid }                     shooter → target (via host)
 *   tagged  { by:pid|null }                              the tagged player → all
 *   rule    { bonus?, win?:pid }                         tagger → host (onTag result)
 *   score   { s:{pid:score} }                            host → all
 *   win     { pid }                                      host → all, then scores reset
 *   ping { ts } / pong { ts }                            guest ↔ host
 *   full {}                                              host → a player too many
 *   bye  {}
 */
import * as THREE from 'three';
import { createTransport, makeRoomCode } from '../net/index.js';

const AVATAR_LOOK = 'vanguard';
const HOST = 0;
const JOIN_LIMIT_S = 10; // run-00b: a 3rd/4th joiner waited 15–30 s; now a clear answer within 10 s
const FROM_GUEST = new Set(['s', 'hit', 'tagged', 'rule', 'ping', 'pong', 'bye']); // anything else from a guest is dropped
const RELAY = new Set(['s', 'tagged']); // what the host passes on to every other guest

export class Duel {
  constructor(sys) {
    this.sys = sys;
    // ?nettest while Online is locked: a test room with plain defaults (no mods needed)
    this.cfg = sys.kit.online.data ?? (sys.kit.nettest ? { nickname: `Tester${Math.floor(10 + Math.random() * 90)}`, color: '#2ee6ff', codeLength: 4, sendRate: 20, tagsToWin: 3, maxPlayers: 4 } : null);
    this.state = 'idle'; // idle | starting | hosting | joining | live
    this.local = false; // R-03-5: Local room = tabs of this browser, no room server
    this.offerLocal = false;
    this.active = false;
    this.code = '';
    this.msg = '';
    this.ping = null;
    this.me = HOST;
    this.players = new Map(); // pid → { pid, nick, color, score, streak, pos, yaw, speed, dead, seen, avatar, line, ping }
    this.stats = { hitsSent: 0, hitsTaken: 0, msgsIn: 0, msgsOut: 0 };
    this._sendT = 0;
    this._pingT = 0;
    this._shots = [];
    this._lastHit = { by: null, at: -99 };
    this.sys.ctx.events.on('bullet:tracer', (e) => {
      // only my own blaster's lasers (the payload carries the weapon def)
      if (!this.active || typeof e.weapon !== 'object' || !e.weapon) return;
      if (this._shots.length < 8) this._shots.push([e.from.x, e.from.y, e.from.z, e.to.x, e.to.y, e.to.z]);
    });
    this.sys.ctx.events.on('damage:dealt', (e) => {
      if (!this.active || !e?.target?.remote) return;
      const r = this.others.find((p) => p.avatar === e.target);
      if (!r) return;
      r.avatar.health = r.avatar.maxHealth; // an avatar never falls on MY screen
      const eye = this.sys.player.eyePosition ?? this.sys.player.position;
      this.stats.hitsSent++;
      this._send({ t: 'hit', a: Math.round(e.amount ?? 0), o: [eye.x, eye.y, eye.z] }, r.pid);
    });
  }

  /* ------------------------------------------------------------------ */
  /*  helpers                                                           */
  /* ------------------------------------------------------------------ */

  get isHost() { return this._host === true; }
  get tagsToWin() { return this._hostTags ?? this.cfg?.tagsToWin ?? 5; }
  get maxPlayers() { return this._hostMax ?? this.cfg?.maxPlayers ?? 4; }
  get others() { return [...this.players.values()].filter((p) => p.pid !== this.me); }
  get count() { return this.players.size; }
  /** older callers: the first other player's avatar */
  get avatar() { return this.others[0]?.avatar ?? null; }
  /** older callers: the first other player */
  get remote() { return this.others[0] ?? { nick: '?' }; }
  /** older callers: my score vs the best other score */
  get score() {
    return { me: this.players.get(this.me)?.score ?? 0, them: Math.max(0, ...this.others.map((p) => p.score)) };
  }

  _player(pid, nick, color) {
    let p = this.players.get(pid);
    if (!p) {
      p = { pid, nick: 'PLAYER', color: '#ff4fd8', score: 0, streak: 0, pos: new THREE.Vector3(), yaw: 0, speed: 0, dead: false, seen: false, avatar: null, line: null, ping: null };
      this.players.set(pid, p);
    }
    if (nick !== undefined) p.nick = String(nick).slice(0, 12) || 'PLAYER';
    if (/^#[0-9a-f]{3,6}$/i.test(color ?? '')) p.color = color;
    return p;
  }

  /** Send a game message. Host: to one pid or every guest. Guest: to the host, who relays (to = pid, or everyone). */
  _send(m, toPid) {
    if (!this.t) return;
    this.stats.msgsOut++;
    m.f = this.me;
    if (this.isHost) {
      if (toPid === undefined) this.t.send(m);
      else { const p = this.players.get(toPid); if (p?.line != null) this.t.send(m, p.line); }
    } else {
      if (toPid !== undefined) m.to = toPid;
      this.t.send(m);
    }
  }

  /** Host: send a message to everyone AND handle it on this screen. */
  _everyone(m) {
    this._send(m);
    m.f = this.me;
    this._handle(m);
  }

  _board() {
    return [...this.players.values()].sort((a, b) => b.score - a.score).map((p) => `${p.pid === this.me ? 'you' : p.nick} ${p.score}`).join(' · ');
  }

  /* ------------------------------------------------------------------ */
  /*  panel controls                                                    */
  /* ------------------------------------------------------------------ */

  renderControls(box, el) {
    const row = el('div', 'mk-row', box);
    if (this.state === 'idle') {
      const h = el('button', 'mk-b', row, this.local ? 'Host a local room' : 'Host a room');
      h.addEventListener('click', () => this.host());
      const inp = el('input', 'mk-in', row);
      inp.placeholder = 'CODE';
      inp.maxLength = 8;
      inp.dataset.role = 'code';
      const j = el('button', 'mk-b ghost', row, this.local ? 'Join local' : 'Join');
      j.addEventListener('click', () => this.join(inp.value));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.join(inp.value); });
      if (this.offerLocal && !this.local) {
        const lo = el('button', 'mk-b', row, 'Local duel');
        lo.addEventListener('click', () => this.setLocal(true));
      } else if (this.local) {
        const on = el('button', 'mk-b ghost', row, 'Use online rooms');
        on.addEventListener('click', () => this.setLocal(false));
      }
    } else {
      const lv = el('button', 'mk-b ghost', row, 'Leave room');
      lv.addEventListener('click', () => this.leave('You left the room.'));
    }
    const status = this.statusText();
    this._statusEl = status ? el('p', 'mk-how', box, status) : null;
  }

  setLocal(on) {
    this.local = on;
    this.msg = on
      ? 'Local duel: open this game in more tabs of the same browser (up to 4). Host a local room in one tab, type its code in the others and press Join local.'
      : '';
    this.sys.panel.refresh();
  }

  statusText() {
    if (this.msg && this.state === 'idle') return this.msg;
    if (this.state === 'starting') return 'Making your room…';
    if (this.state === 'hosting') return `Room code ${this.code} · waiting for friends (2 to ${this.maxPlayers} players). Share the code only with people you know.`;
    if (this.state === 'joining') return `Joining room ${this.code}… ${Math.round((performance.now() - (this._joinAt ?? performance.now())) / 1000)} s (at most ${JOIN_LIMIT_S} s)`;
    if (this.state === 'live') {
      const open = this.isHost && this.count < this.maxPlayers ? ` · code ${this.code} still open` : '';
      return `Room ${this.code} · ${this.count} players · ${this._board()} · first to ${this.tagsToWin} tags · ping ${this.ping ?? '…'} ms${this.local ? ' · LOCAL' : ''}${open}`;
    }
    return `Host a room, or type a friend's room code and press Join. 2 to ${this.maxPlayers} players; tabs on one computer work too.`;
  }

  async _transport() {
    this.t?.close();
    const t = await createTransport(this.local ? 'local' : 'peerjs');
    this.t = t;
    t.on('data', (d, line) => { if (this.t === t) this._onData(d, line); });
    t.on('peer-left', (line) => { if (this.t === t) this._onLineLeft(line); });
    t.on('close', () => {
      if (this.t !== t || this._full) return;
      if (this.state === 'live' || this.state === 'joining') this.leave('The host left the room. Host a new room, or join another code.');
    });
    return t;
  }

  async host() {
    this._host = true;
    this.me = HOST;
    this._hostTags = undefined;
    this._hostMax = undefined;
    this.players.clear();
    this._player(HOST, this.cfg.nickname, this.cfg.color);
    this.code = makeRoomCode(this.cfg.codeLength);
    this.state = 'starting';
    this.msg = '';
    this.sys.panel.refresh();
    try {
      const t = await this._transport();
      await t.host(this.code, this.maxPlayers);
      this.state = 'hosting';
    } catch (e) {
      this._fail(e);
    }
    this.sys.panel.refresh();
  }

  async join(raw) {
    const code = String(raw ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) {
      this.msg = 'NOT YET: a room code is 4–8 letters and numbers. Ask the host to read it again.';
      this.sys.panel.refresh();
      return;
    }
    this._host = false;
    this._full = false;
    this._toldName = false;
    this.players.clear();
    this.code = code;
    this.state = 'joining';
    this.msg = '';
    this.sys.panel.refresh();
    this._joinAt = performance.now();
    const attempt = (this._attempt = (this._attempt ?? 0) + 1);
    clearTimeout(this._joinTimer);
    this._joinTimer = setTimeout(() => {
      if (this._attempt !== attempt || this.state !== 'joining') return;
      // a line to the host but no welcome = the host's game did not answer; no line = nobody answered
      const line = this.t && (this.t.conns?.size > 0 || this.t.hostId);
      this._fail({ type: line ? 'no-welcome' : 'join-timeout' });
      this.sys.panel.refresh();
    }, JOIN_LIMIT_S * 1000);
    try {
      const t = await this._transport();
      await t.join(code);
      if (this._attempt !== attempt || this.state !== 'joining' || this.t !== t) return; // gave up already
      this._send({ t: 'hello', nick: this.cfg.nickname, color: this.cfg.color });
    } catch (e) {
      if (this._attempt === attempt && this.state === 'joining') this._fail(e);
    }
    this.sys.panel.refresh();
  }

  _fail(e) {
    const type = e?.type ?? '';
    this.t?.close();
    this.t = null;
    this.state = 'idle';
    this.active = false;
    clearTimeout(this._joinTimer);
    if (type === 'no-welcome') this.msg = `NOT YET: room ${this.code} answered, but the host's game did not let you in within ${JOIN_LIMIT_S} s. The host keeps the game tab open and in front; then press Join again.`;
    else if (type === 'join-timeout') this.msg = this.local
      ? `NOT YET: no local room ${this.code} answered within ${JOIN_LIMIT_S} s. All tabs must be in the same browser on this computer.`
      : `NOT YET: room ${this.code} did not answer within ${JOIN_LIMIT_S} s. Check the code with the host. If it is right, your network may block online duels: press Local duel to play in tabs on this computer.`;
    else if (type === 'room-full') this.msg = `NOT YET: room ${this.code} is full (${this.maxPlayers} players). Ask the host, or host your own room.`;
    else if (type === 'peer-unavailable') this.msg = `NOT YET: no room called ${this.code}. Check the code with the host.`;
    else if (type === 'unavailable-id') this.msg = 'NOT YET: that room code is busy. Press Host a room again.';
    else if (this.local) this.msg = 'NOT YET: the local room did not answer. All tabs must be in the same browser on this computer.';
    else if (type === 'network' || type === 'server-error' || type === 'socket-error') this.msg = 'NOT YET: cannot reach the room server. Your network may block online duels. Press Local duel to play in tabs on this computer.';
    else this.msg = 'NOT YET: the connection did not open. Your network may block online duels. Press Local duel to play in tabs on this computer.';
    if (!this.local && !['peer-unavailable', 'unavailable-id', 'room-full', 'no-welcome'].includes(type)) this.offerLocal = true;
    console.warn('[duel]', type || e?.message || e);
  }

  /* ------------------------------------------------------------------ */
  /*  players in and out                                                */
  /* ------------------------------------------------------------------ */

  _onLineLeft(line) {
    const p = this.others.find((x) => x.line === line);
    if (p) this._hostDrop(p);
  }

  /** Host: a guest is gone (left, closed the tab, lost the line). */
  _hostDrop(p) {
    this._dropPlayer(p.pid, `${p.nick} left the room.`);
    this._sendRoster();
    if (this.count < 2) this._toWaiting();
  }

  _dropPlayer(pid, msg) {
    const p = this.players.get(pid);
    if (!p) return;
    this._removeAvatar(p);
    this.players.delete(pid);
    if (msg) this.sys.panel.toast(msg, 3);
    this._updateProof();
    this.sys.panel.refresh();
  }

  _toWaiting() {
    // host alone again: keep the room open, wait for friends
    this.state = 'hosting';
    this.active = false;
    for (const p of this.players.values()) { p.score = 0; p.streak = 0; }
    this.sys.panel.setWaveStatus('');
    this.sys.panel.refresh();
  }

  /** Same nickname as someone already in the room (often: the same online.js in every tab) → RedOwl2, RedOwl3… */
  _uniqueNick(raw) {
    const base = String(raw ?? 'PLAYER').slice(0, 10) || 'PLAYER';
    const taken = new Set([...this.players.values()].map((p) => p.nick.toLowerCase()));
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; n < 10; n++) if (!taken.has(`${base}${n}`.toLowerCase())) return `${base}${n}`;
    return `${base}${Math.floor(Math.random() * 90 + 10)}`;
  }

  /** My own name as the host knows it (it may have added a number). */
  get myNick() { return this.players.get(this.me)?.nick ?? this.cfg?.nickname ?? 'you'; }

  _freePid() {
    for (let i = 1; i < this.maxPlayers; i++) if (!this.players.has(i)) return i;
    return -1;
  }

  _sendRoster() {
    if (!this.isHost) return;
    this._send({ t: 'roster', players: [...this.players.values()].map((p) => ({ pid: p.pid, nick: p.nick, color: p.color, score: p.score })), tagsToWin: this.tagsToWin, max: this.maxPlayers });
  }

  _sendScores() {
    const s = {};
    for (const p of this.players.values()) s[p.pid] = p.score;
    this._send({ t: 'score', s });
  }

  /* ------------------------------------------------------------------ */
  /*  match                                                             */
  /* ------------------------------------------------------------------ */

  _goLive() {
    const sys = this.sys;
    const first = this.state !== 'live';
    this.state = 'live';
    this.active = true;
    if (first) {
      sys.stopWaves(); // rivals rest while you are online
      sys.player.respawn(this.spawnIndex());
      sys.panel.toast(`${this.count} players in room ${this.code}. First to ${this.tagsToWin} tags wins!`, 4);
    }
    for (const p of this.others) if (!p.avatar) this._spawnAvatar(p);
    this._updateProof();
    sys.panel.refresh();
  }

  spawnIndex() {
    // each player number has its own part of the arena
    const n = this.sys.world?.spawnPoints?.length ?? 8;
    return (this.me * 2 + Math.floor(Math.random() * 2)) % Math.max(1, n);
  }

  _spawnAvatar(p) {
    const ai = this.sys.ai;
    this._removeAvatar(p);
    const a = ai.spawn(AVATAR_LOOK, p.pos.clone(), 0, { tint: p.color, name: p.nick, health: 1e6 });
    a.remote = true;
    a.puppet = (dt) => this._drive(a, p, dt);
    a.group.visible = p.seen && !p.dead;
    p.avatar = a;
  }

  _removeAvatar(p) {
    const a = p?.avatar;
    if (!a) return;
    const ai = this.sys.ai;
    a.dispose();
    const i = ai.agents.indexOf(a);
    if (i >= 0) ai.agents.splice(i, 1);
    p.avatar = null;
  }

  /** Move an avatar smoothly toward the last position its player sent. */
  _drive(a, r, dt) {
    const k = Math.min(1, dt * 12);
    a.position.lerp(r.pos, k);
    let dy = r.yaw - a.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    a.yaw += dy * k;
    a.speed = r.speed;
    a.controller?.teleport(a.position.x, a.position.y, a.position.z);
    a.aimTarget.set(a.position.x + Math.sin(a.yaw) * 10, a.position.y + 1.5, a.position.z + Math.cos(a.yaw) * 10);
    a.hasTarget = false;
    a.lastKnown.copy(a.aimTarget);
    a.lastKnownAge = 0;
    a.aimWeight = 1;
    a.wantFire = false;
    a.group.visible = r.seen && !r.dead;
    a._drive(dt);
  }

  /** A message from the transport. The host checks who sent it and relays it. */
  _onData(m, line) {
    if (!m || typeof m !== 'object') return;
    this.stats.msgsIn++;
    if (this.isHost) {
      // who is speaking is decided by the line, never by the message
      const from = this.others.find((p) => p.line === line);
      if (m.t === 'hello') {
        if (from) return;
        const pid = this._freePid();
        if (pid < 0) { this.t.send({ t: 'full' }, line); return; }
        const p = this._player(pid, this._uniqueNick(m.nick), m.color);
        p.line = line;
        this._send({ t: 'welcome', you: pid }, pid);
        this._sendRoster();
        if (this.state === 'live') this.sys.panel.toast(`${p.nick} joined the room.`, 3);
        this._goLive();
        return;
      }
      if (!from || !FROM_GUEST.has(m.t)) return;
      m.f = from.pid;
      const to = m.to;
      if (to !== undefined && to !== HOST) { // for one other guest only
        const p = this.players.get(to);
        if (p?.line != null) this.t.send(m, p.line);
        return;
      }
      if (to === undefined && RELAY.has(m.t)) {
        for (const p of this.others) if (p.line !== line && p.line != null) this.t.send(m, p.line);
      }
    } else if (m.t === 'full') {
      this._full = true;
      this._fail({ type: 'room-full' });
      this.sys.panel.refresh();
      return;
    }
    this._handle(m);
  }

  _handle(m) {
    const sys = this.sys;
    const from = this.players.get(m.f);
    switch (m.t) {
      case 'welcome':
        this.me = m.you;
        clearTimeout(this._joinTimer);
        break;
      case 'roster': {
        if (this.isHost) break;
        this._hostTags = Number.isFinite(m.tagsToWin) ? m.tagsToWin : undefined;
        this._hostMax = Number.isFinite(m.max) ? m.max : undefined;
        const keep = new Set();
        for (const x of m.players ?? []) {
          const p = this._player(x.pid, x.nick, x.color);
          p.score = x.score ?? 0;
          keep.add(x.pid);
        }
        for (const pid of [...this.players.keys()]) if (!keep.has(pid)) this._dropPlayer(pid, `${this.players.get(pid).nick} left the room.`);
        if (keep.has(this.me) && this.count >= 2) this._goLive();
        else if (this.state === 'live') { this.leave('Everyone else left the room.'); break; }
        const mine = this.players.get(this.me);
        if (mine && !this._toldName && mine.nick !== this.cfg.nickname) {
          this._toldName = true; // after _goLive, so its own toast does not cover this one
          sys.panel.toast(`Someone here is already called ${this.cfg.nickname}: you are ${mine.nick} in this room.`, 5);
        }
        break;
      }
      case 's': {
        if (!from || from.pid === this.me) break;
        if (Array.isArray(m.p)) from.pos.set(m.p[0], m.p[1], m.p[2]);
        from.yaw = Number(m.y) || 0;
        from.speed = Number(m.sp) || 0;
        const wasDead = from.dead;
        from.dead = !!m.d;
        if (!from.seen && from.avatar) from.avatar.position.copy(from.pos);
        from.seen = true;
        if (from.dead && !wasDead && from.avatar) sys.ctx.events.emit('actor:death', { actor: from.avatar, point: from.avatar.position.clone().setY(from.avatar.position.y + 1) });
        if (!from.dead && wasDead && from.avatar) from.avatar.position.copy(from.pos);
        for (const s of m.sh ?? []) {
          sys.fx.tracer(new THREE.Vector3(s[0], s[1], s[2]), new THREE.Vector3(s[3], s[4], s[5]), 300, { glow: m.g });
        }
        break;
      }
      case 'hit': {
        const p = sys.player;
        if (p.dead || !from) break;
        this.stats.hitsTaken++;
        this._lastHit = { by: from.pid, at: sys.ctx.time.elapsed };
        const o = Array.isArray(m.o) ? new THREE.Vector3(m.o[0], m.o[1], m.o[2]) : null;
        p.applyDamage(Math.max(0, Math.min(200, Number(m.a) || 0)), o);
        break;
      }
      case 'tagged': {
        if (!from) break;
        const by = this.players.get(m.by);
        if (this.isHost && by && by.pid !== from.pid) {
          by.score++;
          by.streak++;
          from.streak = 0;
        }
        if (by && by.pid === this.me && from.pid !== this.me) this._onITagged(from);
        else if (by && from.pid !== this.me) sys.panel.toast(`${by.nick} tagged out ${from.nick}`, 2);
        if (this.isHost) { this._sendScores(); this._checkWin(); }
        break;
      }
      case 'rule':
        if (this.isHost && from) this._applyRule(from, m);
        break;
      case 'score':
        if (this.isHost) break;
        for (const [pid, sc] of Object.entries(m.s ?? {})) {
          const p = this.players.get(Number(pid));
          if (p) p.score = Math.max(0, Math.min(99, Number(sc) || 0));
        }
        this._updateProof();
        sys.panel.refresh();
        break;
      case 'win': {
        const w = this.players.get(m.pid);
        sys.ui.banner.show(m.pid === this.me ? 'You win the round!' : `${w?.nick ?? '?'} wins the round`, `${this._board()} · new round starts`, 4);
        this.lastWinner = w?.nick ?? null;
        for (const p of this.players.values()) { p.score = 0; p.streak = 0; }
        sys.panel.refresh();
        break;
      }
      case 'ping':
        this._send({ t: 'pong', ts: m.ts }, this.isHost ? m.f : HOST);
        break;
      case 'pong': {
        const rtt = performance.now() - Number(m.ts);
        if (!Number.isFinite(rtt)) break;
        if (this.isHost && from) {
          from.ping = Math.max(1, Math.round(from.ping == null ? rtt : from.ping * 0.6 + rtt * 0.4));
          const pings = this.others.map((p) => p.ping).filter((x) => x != null);
          this.ping = pings.length ? Math.round(pings.reduce((a, b) => a + b, 0) / pings.length) : null;
        } else if (!this.isHost) {
          this.ping = Math.max(1, Math.round(this.ping == null ? rtt : this.ping * 0.6 + rtt * 0.4));
        }
        this._updateProof();
        break;
      }
      case 'bye':
        if (this.isHost && from && from.pid !== this.me) this._hostDrop(from);
        else if (!this.isHost && m.f === HOST) this.leave('The host left the room. Host a new room, or join another code.');
        break;
      default:
        break;
    }
  }

  /** I tagged out `target`: banner + my onTag rule (mods/online.js). */
  _onITagged(target) {
    const sys = this.sys;
    const me = this.players.get(this.me);
    // the host counted it already; a guest counts it ahead of the host's score message
    if (!this.isHost) { me.score++; me.streak++; }
    const ask = sys.hooks?.runOnTag({
      me: me.score, them: target.score, target: target.nick, myName: me.nick, tagsToWin: this.tagsToWin, streak: me.streak,
      // the table as it was BEFORE this tag (my +1 is already counted above), so `leader` is who led when I fired
      players: [...this.players.values()].map((p) => ({ name: p.nick, score: p.pid === this.me ? Math.max(0, p.score - 1) : p.score })),
    });
    const bonus = ask?.bonus || 0;
    let win = null;
    if (ask?.win) {
      const w = ask.win === true ? me : [...this.players.values()].find((p) => p.nick === ask.win);
      win = (w ?? me).pid;
    }
    sys.ui.banner.show(`Tagged out ${target.nick}`, `${me.score + bonus} / ${this.tagsToWin}${bonus ? ` · bonus +${bonus}` : ''}`, 2);
    if (bonus || win !== null) {
      if (this.isHost) this._applyRule(me, { bonus, win });
      else this._send({ t: 'rule', bonus, win }, HOST);
    }
  }

  _applyRule(from, m) {
    const bonus = Math.max(0, Math.min(2, Math.round(Number(m.bonus) || 0)));
    if (bonus) from.score += bonus;
    if (m.win !== null && m.win !== undefined && this.players.has(m.win)) this._winner = m.win;
    this._sendScores();
    this._checkWin();
  }

  /** Host only: somebody reached tagsToWin (or a rule said so) → tell everyone, new round. */
  _checkWin() {
    if (!this.isHost) return;
    let w = this._winner ?? null;
    this._winner = null;
    if (w === null) for (const p of this.players.values()) if (p.score >= this.tagsToWin) { w = p.pid; break; }
    if (w !== null) {
      this._everyone({ t: 'win', pid: w });
      this._sendScores();
    }
    this._updateProof();
    this.sys.panel.refresh();
  }

  /** ModSystem: I was tagged out (any cause). Who did it = the last player who hit me in the last 6 s. */
  onLocalTagged() {
    if (!this.active) return;
    const me = this.players.get(this.me);
    if (me) me.streak = 0;
    const now = this.sys.ctx.time.elapsed;
    const by = now - this._lastHit.at < 6 ? this._lastHit.by : null;
    this._lastHit = { by: null, at: -99 };
    if (this.isHost) this._everyone({ t: 'tagged', by });
    else this._send({ t: 'tagged', by });
  }

  _updateProof() {
    if (this.state !== 'live') return;
    this.sys.proof.room = `ROOM ${this.code} · ${this.count} players · ping ${this.ping ?? '…'} ms${this.local ? ' · LOCAL' : ''}`;
  }

  leave(msg) {
    try { this._send({ t: 'bye' }); } catch { /* ignore */ }
    this.t?.close();
    this.t = null;
    for (const p of this.players.values()) this._removeAvatar(p);
    this.players.clear();
    const wasLive = this.state === 'live';
    this.state = 'idle';
    this.active = false;
    this._host = false;
    this.ping = null;
    this.msg = msg ?? '';
    if (wasLive) this.sys.panel.toast(msg ?? 'Room closed.', 3);
    this.sys.panel.setWaveStatus('');
    this.sys.panel.refresh();
  }

  close() { this.leave(); }

  update(dt) {
    if (!this.active || !this.t) return;
    const sys = this.sys;
    this._sendT -= dt;
    if (this._sendT <= 0) {
      this._sendT = 1 / (this.cfg.sendRate || 20);
      const p = sys.player;
      const pos = p.position;
      const glow = sys.weapons.current?.glow ?? sys.kit.game.data.accent;
      this._send({
        t: 's',
        p: [+pos.x.toFixed(3), +pos.y.toFixed(3), +pos.z.toFixed(3)],
        y: +(p.yaw + Math.PI).toFixed(3),
        sp: +(p.horizontalSpeed ?? p.speed ?? 0).toFixed(2),
        d: p.dead ? 1 : 0,
        sh: this._shots.splice(0),
        g: glow,
      });
    }
    this._pingT -= dt;
    if (this._pingT <= 0) {
      this._pingT = 1;
      if (this.isHost) for (const o of this.others) this._send({ t: 'ping', ts: performance.now() }, o.pid);
      else this._send({ t: 'ping', ts: performance.now() }, HOST);
    }
    sys.panel.setWaveStatus(`ROOM · ${this._board().toUpperCase()} · PING ${this.ping ?? '…'} MS`);
  }
}
