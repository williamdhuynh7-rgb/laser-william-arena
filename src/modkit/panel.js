/**
 * MOD KIT · the lock panel (key L or the corner button), the welcome toast,
 * the "tagged out" flash and the wave counter. Plain DOM, no framework.
 * Every learner-visible message is listed in modkit/MODKIT.md.
 */

import { getStyle, switchStyleAndReload } from '../style/index.js';

const CSS = `
/* LASER ARENA: the hurt edge glows magenta instead of blood red */
.ow-blood, .ow-hitflash { filter: hue-rotate(290deg) saturate(1.3); }
.mk { font-family: "Inter","Helvetica Neue",Arial,sans-serif; color:#eef4f7; }
.mk-lockbtn { position:fixed; top:calc(16px + min(19vh,150px)); left:16px; z-index:60;
  background:rgba(8,12,16,.72); border:1px solid var(--mk-accent); color:#eef4f7; border-radius:999px;
  padding:6px 14px; font:600 13px/1 Inter,Arial,sans-serif; cursor:pointer; letter-spacing:.04em; }
.mk-lockbtn:hover { background:rgba(8,12,16,.92); }
.mk-name { position:fixed; top:calc(48px + min(19vh,150px)); left:18px; z-index:55; pointer-events:none;
  font:800 13px/1 Inter,Arial,sans-serif; letter-spacing:.06em; color:var(--mk-accent); text-shadow:0 1px 2px #000, 0 0 8px rgba(0,0,0,.6); }
.mk-wave { position:fixed; top:78px; left:50%; transform:translateX(-50%); z-index:55; pointer-events:none;
  font:700 14px/1 Inter,Arial,sans-serif; letter-spacing:.08em; color:var(--mk-accent);
  text-shadow:0 1px 2px #000, 0 0 10px rgba(0,0,0,.6); }
.mk-toast { position:fixed; top:22%; left:50%; transform:translateX(-50%); z-index:58; pointer-events:none;
  max-width:min(90vw,640px); text-align:center; padding:12px 20px; border-radius:10px;
  background:rgba(8,12,16,.78); border:1px solid var(--mk-accent); font:600 18px/1.35 Inter,Arial,sans-serif;
  transition:opacity .5s; }
.mk-flash { position:fixed; inset:0; z-index:57; pointer-events:none; display:flex; flex-direction:column;
  align-items:center; justify-content:center; opacity:0; transition:opacity .25s;
  background:radial-gradient(ellipse at center, rgba(0,0,0,0) 30%, var(--mk-accent2) 140%); }
.mk-flash b { font:800 clamp(28px,6vw,64px)/1 Inter,Arial,sans-serif; letter-spacing:.12em; color:#fff;
  text-shadow:0 0 18px var(--mk-accent2), 0 2px 4px #000; }
.mk-flash span { margin-top:10px; font:600 16px/1 Inter,Arial,sans-serif; color:#fff; text-shadow:0 1px 3px #000; }
.mk-panel { position:fixed; inset:0; z-index:70; display:none; background:rgba(3,6,9,.72); overflow:auto; cursor:default; }
.mk-panel.open { display:block; }
.mk-card { width:min(94vw,860px); margin:clamp(8px,3vh,40px) auto; background:rgba(10,16,22,.96);
  border:1px solid rgba(255,255,255,.14); border-radius:14px; padding:clamp(14px,2.4vw,26px); }
.mk-head { display:flex; align-items:center; gap:12px; margin-bottom:14px; }
.mk-head h2 { flex:1; font:800 clamp(18px,2.6vw,26px)/1.1 Inter,Arial,sans-serif; color:var(--mk-accent); letter-spacing:.02em; }
.mk-x { background:none; border:1px solid rgba(255,255,255,.3); color:#eef4f7; border-radius:8px; padding:6px 12px; font:600 13px Inter,Arial; cursor:pointer; }
.mk-err { border:1px solid var(--mk-accent2); background:rgba(255,79,216,.08); border-radius:10px; padding:10px 14px; margin-bottom:12px; }
.mk-err p { margin:4px 0; font:600 15px/1.4 Inter,Arial,sans-serif; }
.mk-st { border:1px solid rgba(255,255,255,.12); border-radius:10px; padding:12px 14px; margin-bottom:10px; }
.mk-st.open { border-color:var(--mk-good); }
.mk-st h3 { font:700 17px/1.2 Inter,Arial,sans-serif; display:flex; gap:10px; align-items:center; }
.mk-tag { font:800 11px/1 Inter,Arial; letter-spacing:.1em; padding:4px 7px; border-radius:5px; }
.mk-tag.no { background:var(--mk-accent2); color:#0a0a0a; }
.mk-tag.yes { background:var(--mk-good); color:#0a0a0a; }
.mk-st li.more { opacity:.7; list-style:none; }
.mk-how { margin:6px 0 2px; color:rgba(214,227,234,.75); font:500 14px/1.45 Inter,Arial,sans-serif; }
.mk-st ul { margin:6px 0 0 18px; }
.mk-st li { margin:3px 0; font:500 14px/1.45 Inter,Arial,sans-serif; }
.mk-st li.no::marker { color:var(--mk-accent2); }
.mk-row { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:8px; }
.mk-b { background:var(--mk-accent); color:#061016; border:0; border-radius:8px; padding:8px 14px; font:700 14px Inter,Arial; cursor:pointer; }
.mk-b.ghost { background:none; color:#eef4f7; border:1px solid rgba(255,255,255,.3); }
.mk-in { background:#05090c; color:#fff; border:1px solid rgba(255,255,255,.3); border-radius:8px; padding:8px 10px;
  font:700 15px ui-monospace,Menlo,monospace; letter-spacing:.15em; width:9.5em; text-transform:uppercase; }
.mk-proof { margin-top:14px; }
.mk-proof h3 { font:700 15px Inter,Arial; margin-bottom:6px; }
.mk-line { display:flex; gap:8px; align-items:center; margin:5px 0; }
.mk-line code { flex:1; background:#05090c; border:1px solid rgba(255,255,255,.14); border-radius:8px; padding:8px 10px;
  font:600 14px/1.3 ui-monospace,Menlo,monospace; color:#fff; overflow-wrap:anywhere; }
.mk-foot { margin-top:12px; color:rgba(214,227,234,.65); font:500 13px/1.45 Inter,Arial,sans-serif; }
`;

function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const ta = el('textarea', null, document.body);
    ta.value = t;
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }
}

const MAX_NOTES = 3;
const FILE_OF = { armory: 'weapons', mine: 'weapons', rivals: 'enemies', online: 'online' };
const HOW = {
  armory: 'Open mods/weapons.js · STEP 1: choose damage, rpm and magSize, then write reason: (5+ words). Commit, wait 1–2 min, reload.',
  mine: 'STEP 2 in mods/weapons.js: fill in myBlaster (name, base, numbers, glow, reason). It goes on key 4.',
  rivals: 'Open mods/enemies.js: give your rival its numbers, plan 3+ waves and write reason: (5+ words).',
  online: 'Open mods/online.js: choose a nickname, colour, code length, send rate, tags to win, room size (maxPlayers 2–4), and write reason: (5+ words).',
};

export class LockPanel {
  constructor(sys) {
    this.sys = sys;
    const g = sys.kit.game.data;
    if (!document.getElementById('mk-css')) {
      const st = el('style', null, document.head);
      st.id = 'mk-css';
      st.textContent = CSS;
    }
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--mk-accent', g.accent);
    rootStyle.setProperty('--mk-accent2', g.accent2);
    rootStyle.setProperty('--mk-good', g.good);

    const stop = (e) => e.stopPropagation(); // keep clicks away from the game's pointer lock
    this.btn = el('button', 'mk mk-lockbtn', document.body);
    this.btn.addEventListener('mousedown', stop);
    this.btn.addEventListener('click', () => this.toggle());
    this.nameTag = el('div', 'mk mk-name', document.body, g.name); // MK-7: your arena's name while playing
    this.wave = el('div', 'mk mk-wave', document.body);
    this.toastEl = el('div', 'mk mk-toast', document.body);
    this.toastEl.style.opacity = '0';
    this.flashEl = el('div', 'mk mk-flash', document.body);
    this.flashT = el('b', null, this.flashEl);
    this.flashS = el('span', null, this.flashEl);
    this.root = el('div', 'mk mk-panel', document.body);
    this.root.addEventListener('mousedown', stop);
    this.root.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });
    this.root.addEventListener('click', (e) => { if (e.target === this.root) this.close(); });
    this.isOpen = false;
    this.refresh();
  }

  get count() {
    const k = this.sys.kit;
    return [k.armoryOpen, k.rivalsOpen, k.onlineOpen].filter(Boolean).length;
  }

  toggle() { this.isOpen ? this.close() : this.open(); }

  open() {
    const { ctx, ui } = this.sys;
    this.isOpen = true;
    ui._hadPointerLock = false; // do not let the pause menu jump in
    ctx.input.enabled = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.sys.player.setControlEnabled?.(false);
    this.refresh();
    this.root.classList.add('open');
  }

  close() {
    const { ctx } = this.sys;
    this.isOpen = false;
    this.root.classList.remove('open');
    ctx.input.enabled = true;
    this.sys.player.setControlEnabled?.(true);
    try { ctx.input.requestPointerLock?.(); } catch { /* needs a click: fine */ }
  }

  toast(text, secs = 4) {
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (this.toastEl.style.opacity = '0'), secs * 1000);
  }

  flash(title, sub, secs = 2.6) {
    this.flashT.textContent = title;
    this.flashS.textContent = sub ?? '';
    this.flashEl.style.opacity = '1';
    clearTimeout(this._flashT);
    this._flashT = setTimeout(() => (this.flashEl.style.opacity = '0'), secs * 1000);
  }

  setWaveStatus(t) {
    if (t !== this._waveText) this.wave.textContent = this._waveText = t;
  }

  /* ---------------------------------------------------------------------- */

  _station(parent, key, title, res, open) {
    const box = el('div', `mk-st${open ? ' open' : ''}`, parent);
    box.dataset.station = key;
    const h = el('h3', null, box);
    el('span', null, h, `${open ? '🔓' : '🔒'} ${title}`);
    el('span', `mk-tag ${open ? 'yes' : 'no'}`, h, open ? 'UNLOCKED' : 'NOT YET');
    if (!open) {
      el('p', 'mk-how', box, HOW[key]);
      const notes = res.notes ?? [];
      if (notes.length) {
        // R01-12 / MK-R19: a locked card stays short (3 notes), so the proof box stays on screen
        const ul = el('ul', null, box);
        for (const n of notes.slice(0, MAX_NOTES)) el('li', 'no', ul, n);
        if (notes.length > MAX_NOTES) el('li', 'more', ul, `…and ${notes.length - MAX_NOTES} more. Fix these first, or copy them all.`);
        // MK-R17: one Copy button per locked card (all its notes, with the file name)
        const row = el('div', 'mk-row', box);
        const c = el('button', 'mk-b ghost', row, 'Copy these notes');
        c.addEventListener('click', async () => {
          const ok = await copyText(notes.map((n) => `mods/${FILE_OF[key]}.js · ${n}`).join('\n'));
          c.textContent = ok ? 'Copied ✓' : 'Select them';
          setTimeout(() => (c.textContent = 'Copy these notes'), 1500);
        });
      }
    }
    return box;
  }

  /** R-03-9: while the panel is open, keep the proof lines (ROOM · ping, WAVE…) live, about once a second. */
  tick() {
    if (!this.isOpen || !this._proof) return;
    const now = performance.now();
    if (now - (this._tickAt ?? 0) < 1000) return;
    this._tickAt = now;
    const d = this.sys.duel;
    if (d?._statusEl?.isConnected) {
      const st = d.statusText();
      if (d._statusEl.textContent !== st) d._statusEl.textContent = st;
    }
    for (const p of this._hookEls ?? []) {
      const t = `🪝 ${this.sys.hooks.list[p.dataset.hook].status()}`;
      if (p.textContent !== t) p.textContent = t;
    }
    const lines = this.sys.proofLines();
    if (lines.length === this._proof.length) {
      lines.forEach((l, i) => {
        const it = this._proof[i];
        if (it.line !== l) { it.line = l; it.code.textContent = l; }
      });
    } else if (!this.root.contains(document.activeElement) || document.activeElement === document.body) {
      this.refresh(); // a new proof line appeared; rebuild unless the learner is typing in the panel
    }
  }

  /** One status line for a hook in its station card; tick() keeps it live. */
  _hookLine(parent, name, file, what) {
    const h = this.sys.hooks?.list[name];
    const p = el('p', 'mk-how', parent, h ? `🪝 ${h.status()}` : `➡️ Next: add export function ${name}(…) to ${file}: ${what} (HOOKS.md).`);
    if (h) { p.dataset.hook = name; this._hookEls.push(p); }
  }

  refresh() {
    this._hookEls = [];
    const sys = this.sys;
    const k = sys.kit;
    this.btn.textContent = `${this.count === 3 ? '🔓' : '🔒'} Locks ${this.count}/3 · L`;
    const r = this.root;
    r.textContent = '';
    const card = el('div', 'mk-card', r);
    const head = el('div', 'mk-head', card);
    el('h2', null, head, `${k.game.data.name} · Locks`);
    // the look of the game (mods/look.js `style:`): one small button; the page reloads in the other look
    const other = getStyle() === 'blocky' ? 'realistic' : 'blocky';
    const lk = el('button', 'mk-x', head, `🎨 Look: ${getStyle()} → ${other}`);
    lk.title = `Reload the game in the ${other} look. To keep it, write style: "${other}" in mods/look.js.`;
    lk.dataset.role = 'look';
    lk.addEventListener('click', () => switchStyleAndReload(other));
    const x = el('button', 'mk-x', head, 'Close · L');
    x.addEventListener('click', () => this.close());

    // problems in the mod files come first
    const probs = [...k.errors.map((e) => e.text)];
    if (!k.look.ok) probs.push(...k.look.notes.map((n) => `mods/look.js · ${n}`));
    if (!k.game.ok && !k.files.game.error) probs.push(...k.game.notes.map((n) => `mods/game.js · ${n}`));
    if (probs.length) {
      const e = el('div', 'mk-err', card);
      for (const p of probs) el('p', null, e, `⚠️ ${p}`);
      el('p', 'mk-how', e, 'Copy this message to ChatGPT with your file, fix it in GitHub, Commit, wait, reload.');
    }

    // a hook (onHit / think / onTag) that stopped: one line each, ready to copy to ChatGPT
    const herr = sys.hooks?.errors ?? [];
    if (herr.length) {
      const e = el('div', 'mk-err', card);
      e.dataset.role = 'hook-errors';
      for (const x of herr) {
        const row = el('div', 'mk-line', e);
        el('code', null, row, `⚠️ ${x.text}`);
        const c = el('button', 'mk-b ghost', row, 'Copy this line to ChatGPT');
        c.addEventListener('click', async () => {
          const ok = await copyText(x.text);
          c.textContent = ok ? 'Copied ✓' : 'Select it';
          setTimeout(() => (c.textContent = 'Copy this line to ChatGPT'), 1500);
        });
      }
      el('p', 'mk-how', e, 'The game keeps going the normal way. Send ChatGPT this line and your whole file, paste back the whole file, Commit, wait, reload.');
    }

    // setup M6 / R-03-6: test room (?nettest) while Online is locked: can two tabs meet?
    if (k.nettest && !k.onlineOpen) {
      const t = el('div', 'mk-st open', card);
      t.dataset.station = 'nettest';
      const h = el('h3', null, t);
      el('span', null, h, '🧪 Test room');
      el('p', 'mk-how', t, 'Only a test: can two tabs of this laptop meet? Host a room in one tab, type its code in the other tab and press Join. Your Online duel unlocks in class.');
      sys.duel.renderControls(t, el);
    }

    // Station 1 · Armory
    const a = this._station(card, 'armory', 'Armory', k.armory, k.armoryOpen);
    if (k.armoryOpen) {
      const ul = el('ul', null, a);
      el('li', null, ul, `Key 1 · ${k.armory.data.name} · DMG ${k.armory.data.damage} · RPM ${k.armory.data.rpm} · DPS ${k.armory.data.dps}`);
      el('li', null, ul, 'Key 2 · the arena SMG, to compare.');
      if (k.twin.ok) el('li', null, ul, `Key 3 · ${k.twin.data.name} (${k.twin.data.base}) · DMG ${k.twin.data.damage} · RPM ${k.twin.data.rpm} · DPS ${k.twin.data.dps}`);
      else if (k.twin.notes?.length) { el('p', 'mk-how', a, '🔒 Key 3 · NOT YET · twinBlaster in mods/weapons.js'); const u3 = el('ul', null, a); for (const n of k.twin.notes) el('li', 'no', u3, n); }
      if (k.mine.ok) {
        el('li', null, ul, `Key 4 · ${k.mine.data.name} (${k.mine.data.base}) · DMG ${k.mine.data.damage} · RPM ${k.mine.data.rpm} · DPS ${k.mine.data.dps}`);
        this._hookLine(a, 'onHit', 'mods/weapons.js', 'what happens when your key-4 laser hits a rival');
      } else {
        el('p', 'mk-how', a, `${k.mine.empty ? '➡️ Next: ' : '🔒 Key 4 · NOT YET · '}${HOW.mine}`);
        if (k.mine.notes?.length) {
          const u2 = el('ul', null, a);
          for (const n of k.mine.notes) el('li', 'no', u2, n);
        }
      }
    }

    // Station 2 · Rivals
    const rv = this._station(card, 'rivals', 'Rivals', k.rivals, k.rivalsOpen);
    if (k.rivalsOpen) {
      const ul = el('ul', null, rv);
      for (const x2 of k.rivals.data.rivals) {
        el('li', null, ul, `${x2.id} (${x2.look}) · health ${x2.health} · speed ${x2.speed} · damage ${x2.damage} · size ${x2.size}`);
      }
      el('li', null, ul, `Waves: ${k.rivals.data.waves.map((w) => `${w.count} ${w.rival}`).join(' → ')}`);
      this._hookLine(rv, 'think', 'mods/enemies.js', 'how your rivals decide what to do');
      const row = el('div', 'mk-row', rv);
      const b = el('button', 'mk-b', row, sys.waves.phase === 'idle' ? 'Start waves' : 'Restart waves');
      b.addEventListener('click', () => { sys.startWaves(); this.close(); });
      if (sys.duel.active) el('span', 'mk-how', row, 'Rivals rest while you are online.');
    }

    // Station 3 · Online
    const on = this._station(card, 'online', 'Online duel', k.online, k.onlineOpen);
    if (k.onlineOpen) {
      this._hookLine(on, 'onTag', 'mods/online.js', 'a match rule for each tag (bonus, combo, win)');
      sys.duel.renderControls(on, el);
    }

    // proof lines
    const pr = el('div', 'mk-proof', card);
    el('h3', null, pr, 'Your proof lines · copy one and send it in the teacher chat');
    this._proof = [];
    for (const line of sys.proofLines()) {
      const row = el('div', 'mk-line', pr);
      const item = { line, code: el('code', null, row, line) };
      this._proof.push(item);
      const c = el('button', 'mk-b ghost', row, 'Copy');
      c.addEventListener('click', async () => {
        const ok = await copyText(item.line);
        c.textContent = ok ? 'Copied ✓' : 'Select it';
        setTimeout(() => (c.textContent = 'Copy'), 1500);
      });
    }
    // MK-R19: a new proof line (e.g. WAVE 3 CLEARED) scrolls into view
    const n = this._proof.length;
    if (this._proofCount !== undefined && n > this._proofCount) requestAnimationFrame(() => pr.scrollIntoView({ block: 'end' }));
    this._proofCount = n;
    el('p', 'mk-foot', card, 'Changed a mod file? Commit changes → wait 1–2 minutes → reload this tab. Press L to play.');
  }
}
