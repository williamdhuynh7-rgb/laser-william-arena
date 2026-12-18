/**
 * NET · Local room (R-03-5): up to 4 tabs of the same browser on one
 * computer, talking through a BroadcastChannel. No internet, no room server.
 * Same interface as ./peerjs.js (host / join / send / on / close), same star:
 * guests only talk to the host tab.
 *
 * Channel messages: { k:'probe'|'here'|'knock'|'welcome'|'full'|'d'|'bye', from, to?, d? }
 */
import { Emitter, ROOM_PREFIX } from './base.js';

const JOIN_TIMEOUT_MS = 3000;
const err = (type) => Object.assign(new Error(type), { type });

export class LocalTransport extends Emitter {
  constructor() {
    super();
    this.kind = 'local';
    this.id = Math.random().toString(36).slice(2, 10);
    this.ch = null;
    this.guests = new Set(); // host only
    this.hostId = null; // guest only
    this.role = null;
    this.max = 4;
    this._bye = () => this._post({ k: 'bye' });
  }

  _open(code) {
    this.ch = new BroadcastChannel(ROOM_PREFIX + 'local-' + code);
    this.ch.onmessage = (ev) => this._on(ev.data ?? {});
    addEventListener('pagehide', this._bye);
  }

  _post(m) { this.ch?.postMessage({ ...m, from: this.id }); }

  _on(m) {
    if (m.from === this.id) return;
    if (m.to && m.to !== this.id) return;
    if (this.role === 'host') {
      if (m.k === 'probe') this._post({ k: 'here', to: m.from });
      else if (m.k === 'knock') {
        if (this.guests.has(m.from)) { this._post({ k: 'welcome', to: m.from }); return; }
        if (this.guests.size >= this.max - 1) { this._post({ k: 'full', to: m.from }); return; }
        this.guests.add(m.from);
        this._post({ k: 'welcome', to: m.from });
        this.emit('peer', m.from);
      } else if (this.guests.has(m.from)) {
        if (m.k === 'd') this.emit('data', m.d, m.from);
        else if (m.k === 'bye') { this.guests.delete(m.from); this.emit('peer-left', m.from); }
      }
      return;
    }
    if (this.role === 'guest') {
      if (!this.hostId && (m.k === 'welcome' || m.k === 'full')) {
        if (m.k === 'full') { this._full?.(); return; }
        this.hostId = m.from;
        this._welcome?.();
        return;
      }
      if (m.from !== this.hostId) return;
      if (m.k === 'd') this.emit('data', m.d, 'host');
      else if (m.k === 'bye') { this.hostId = null; this.emit('close'); }
    }
  }

  async host(code, max = 4) {
    this.max = max;
    this._open(code);
    this.role = 'probe';
    // is another tab already hosting this code?
    const busy = await new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), 250);
      this.ch.onmessage = (ev) => { if (ev.data?.k === 'here' && ev.data.to === this.id) { clearTimeout(t); resolve(true); } };
      this._post({ k: 'probe' });
    });
    if (busy) { this.close(); throw err('unavailable-id'); }
    this.ch.onmessage = (ev) => this._on(ev.data ?? {});
    this.role = 'host';
  }

  async join(code) {
    this._open(code);
    this.role = 'guest';
    await new Promise((resolve, reject) => {
      const knock = setInterval(() => this._post({ k: 'knock' }), 200);
      const done = () => { clearInterval(knock); clearTimeout(t); this._welcome = null; this._full = null; };
      const t = setTimeout(() => { done(); reject(err('peer-unavailable')); }, JOIN_TIMEOUT_MS);
      this._welcome = () => { done(); resolve(); };
      this._full = () => { done(); reject(err('room-full')); };
      this._post({ k: 'knock' });
    });
  }

  send(obj, to) {
    if (this.role === 'host') {
      if (to !== undefined) { if (this.guests.has(to)) this._post({ k: 'd', to, d: obj }); return; }
      for (const g of this.guests) this._post({ k: 'd', to: g, d: obj });
    } else if (this.hostId) this._post({ k: 'd', to: this.hostId, d: obj });
  }

  close() {
    if (this.guests.size || this.hostId) this._bye();
    removeEventListener('pagehide', this._bye);
    try { this.ch?.close(); } catch { /* ignore */ }
    this.ch = null;
    this.guests.clear();
    this.hostId = null;
    this.role = null;
  }
}
