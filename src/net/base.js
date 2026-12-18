/** NET · shared pieces for every transport (see ./index.js). */
export const ROOM_PREFIX = 'laserarena-';

export class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] ??= []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { this._h[ev] = (this._h[ev] ?? []).filter((f) => f !== fn); }
  emit(ev, a, b) { for (const f of this._h[ev] ?? []) { try { f(a, b); } catch (e) { console.warn('[net]', e); } } }
}
