/**
 * NET · a tiny, swappable room connection: a STAR. The host is the centre
 * (server role); each guest has one line to the host, never to other guests.
 *
 * The rest of the game only talks to this interface, so the PeerJS version can
 * be swapped for Trystero (or a Cloudflare server later) by adding one file
 * and changing `createTransport`.
 *
 *   const t = await createTransport('peerjs');
 *   await t.host('4F7K', 4)      // become the room (up to 4 players incl. the host)
 *   await t.join('4F7K')         // join a room; resolves when the line to the host is open
 *   t.send({ ... }, to?)         // host: to one guest line id, or all guests; guest: to the host
 *   t.on('peer', id)             // host: a guest line opened
 *   t.on('peer-left', id)        // host: a guest line closed
 *   t.on('data', (obj, fromId))  // guest: fromId is 'host'
 *   t.on('close')                // guest: the line to the host closed
 *   t.close()
 * A full room answers a knock with { t:'full' } and closes the line.
 *
 * A "room code" is turned into a namespaced id (`laserarena-<CODE>`) so it
 * does not collide with other apps on the shared PeerJS server.
 */
import { LocalTransport } from './local.js'; // bundled, not lazy: it must work when the network is blocked
export { ROOM_PREFIX, Emitter } from './base.js';

export async function createTransport(kind = 'peerjs') {
  if (kind === 'peerjs') {
    const { PeerJsTransport } = await import('./peerjs.js');
    return new PeerJsTransport();
  }
  if (kind === 'local') return new LocalTransport();
  // if (kind === 'trystero') { const { TrysteroTransport } = await import('./trystero.js'); return new TrysteroTransport(); }
  throw new Error(`unknown transport "${kind}"`);
}

/** Readable room codes: no 0/O or 1/I/L to mix up. 32 symbols. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function makeRoomCode(len = 4) {
  const a = new Uint32Array(len);
  crypto.getRandomValues(a);
  let s = '';
  for (const v of a) s += CODE_CHARS[v % CODE_CHARS.length];
  return s;
}
