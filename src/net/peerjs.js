/**
 * NET · PeerJS implementation of the room connection (see ./index.js).
 * Uses the free public PeerJS broker only to find each other; game data then
 * flows browser-to-browser (WebRTC). Star: every guest has one line to the
 * host. No TURN server: networks that block peer-to-peer traffic cannot
 * connect (tabs on one machine always work).
 */
import { Peer } from 'peerjs';
import { Emitter, ROOM_PREFIX } from './base.js';

const OPEN_TIMEOUT_MS = 9000; // under the room join limit (10 s) so the real reason wins

export class PeerJsTransport extends Emitter {
  constructor() {
    super();
    this.peer = null;
    this.conns = new Map(); // host: guest peer id → conn · guest: 'host' → conn
    this.kind = 'peerjs';
  }

  _peer(id) {
    return new Promise((resolve, reject) => {
      const p = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
      const t = setTimeout(() => reject(new Error('timeout')), OPEN_TIMEOUT_MS);
      p.on('open', () => { clearTimeout(t); resolve(p); });
      p.on('error', (e) => { clearTimeout(t); reject(e); this.emit('error', e); });
    });
  }

  async host(code, max = 4) {
    this.role = 'host';
    this.peer = await this._peer(ROOM_PREFIX + code);
    this.peer.on('connection', (conn) => {
      const id = conn.peer;
      conn.on('open', () => {
        if (this.conns.size >= max - 1) { // the room is full: say so, then hang up
          try { conn.send({ t: 'full' }); } catch { /* ignore */ }
          setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 400);
          return;
        }
        this.conns.set(id, conn);
        this.emit('peer', id);
      });
      conn.on('data', (d) => { if (this.conns.get(id) === conn) this.emit('data', d, id); });
      conn.on('close', () => { if (this.conns.get(id) === conn) { this.conns.delete(id); this.emit('peer-left', id); } });
      conn.on('error', (e) => this.emit('error', e));
    });
  }

  async join(code) {
    this.role = 'guest';
    this.peer = await this._peer(null);
    const conn = this.peer.connect(ROOM_PREFIX + code, { reliable: true, serialization: 'json' });
    conn.on('data', (d) => this.emit('data', d, 'host'));
    conn.on('close', () => { if (this.conns.get('host') === conn) { this.conns.delete('host'); this.emit('close'); } });
    conn.on('error', (e) => this.emit('error', e));
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), OPEN_TIMEOUT_MS);
      conn.on('open', () => { clearTimeout(t); this.conns.set('host', conn); resolve(); });
      this.peer.on('error', (e) => { clearTimeout(t); reject(e); });
    });
  }

  send(obj, to) {
    if (to !== undefined) { const c = this.conns.get(to); if (c?.open) c.send(obj); return; }
    for (const c of this.conns.values()) if (c.open) c.send(obj);
  }

  close() {
    for (const c of this.conns.values()) { try { c.close(); } catch { /* ignore */ } }
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.conns.clear();
    this.peer = null;
  }
}
