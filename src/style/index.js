/**
 * STYLE · which look the game uses: "realistic" (the original) or "blocky".
 *
 * Decided once at start-up (main.js) from  ?style=blocky  in the address, else
 * from `style:` in mods/game.js. It only changes how things are DRAWN. Hitboxes,
 * hooks, weapons and online play do not know about it.
 */
export const STYLES = ['realistic', 'blocky'];

let current = 'realistic';

export const getStyle = () => current;
export const isBlocky = () => current === 'blocky';
export function setStyle(name) {
  current = STYLES.includes(name) ? name : 'realistic';
  return current;
}

/** The Locks-panel switch: reload the page with ?style=<other>. */
export function switchStyleAndReload(name) {
  const u = new URL(location.href);
  u.searchParams.set('style', name);
  location.href = u.toString();
}
