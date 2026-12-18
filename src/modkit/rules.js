/**
 * MOD KIT · the lock rules ("validator").
 *
 * A lock opens only when every value is sensible AND `reason` holds at least
 * 5 words. The game never judges what the reason SAYS: the teacher does.
 * Every message teaches the idea behind the range. Never "fail": NOT YET.
 *
 * Each check returns { ok, notes: [string], data } where `data` is the clean,
 * safe value the game will use.
 */

export const RANGES = {
  blaster: { damage: [10, 60], rpm: [300, 1200], magSize: [10, 60], dps: [250, 450], name: [2, 16] },
  rival: { health: [50, 300], speed: [0.5, 2], damage: [2, 25], size: [0.8, 1.25], sightRange: [10, 60], attackRange: [5, 40], types: [1, 4] },
  wave: { count: [1, 8], delay: [0, 20], waves: [3, 6], total: [3, 24] },
  online: { codeLength: [4, 8], sendRate: [10, 30], tagsToWin: [3, 10], nickname: [3, 12] },
  game: { name: [2, 24], welcome: [0, 80] },
  reasonWords: 5,
};

export const BASES = ['rifle', 'smg', 'pistol'];
export const LOOKS = ['vanguard', 'irregular', 'breacher'];

export const dpsOf = (damage, rpm) => Math.round((damage * rpm) / 60);

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const words = (s) => (typeof s === 'string' ? s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0);
export const isColour = (v) =>
  typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());

/** Small edit distance, for "Did you mean …?" on misspelt keys. */
function dist(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1));
  return d[m][n];
}

/** Notes for keys the game does not know, e.g. `waves[1] has "cuont". Did you mean "count"?` */
export function unknownKeys(notes, obj, known, where) {
  if (!obj || typeof obj !== 'object') return true;
  let ok = true;
  for (const k of Object.keys(obj)) {
    if (known.includes(k)) continue;
    const best = known.map((x) => [x, dist(k, x)]).sort((a, b) => a[1] - b[1])[0];
    if (best && best[1] <= 2) notes.push(`${where} has "${k}". Did you mean "${best[0]}"?`);
    else notes.push(`${where} has "${k}", which the game does not use. Known names: ${known.join(', ')}.`);
    ok = false;
  }
  return ok;
}

function reasonNote(reason, what) {
  const n = words(reason);
  if (n >= RANGES.reasonWords) return null;
  if (n === 0) return `reason: is empty. Write WHY you chose these ${what} (at least 5 words). Your teacher reads it.`;
  return `reason: has ${n} word${n === 1 ? '' : 's'}. Say a bit more about WHY (at least 5 words).`;
}

/**
 * `why` = { high, low }: the idea behind the range, written to follow
 * "<field> <value> …", e.g. "damage 9999 would tag a rival out in 1 hit."
 */
function range(notes, label, v, [lo, hi], why) {
  const field = label.replace(/:$/, '');
  if (!isNum(v)) {
    notes.push(`${field} must be a number without "quotes", from ${lo} to ${hi}.`);
    return false;
  }
  if (v === 0 && lo > 0) {
    notes.push(`${field} is still 0. Pick a number from ${lo} to ${hi}.`);
    return false;
  }
  if (v > hi) {
    notes.push(why.high.endsWith(':')
      ? `${field} ${v} ${why.high} choose ${lo}–${hi} and say why in reason:`
      : `${field} ${v} ${why.high} Choose ${lo}–${hi}.`);
    return false;
  }
  if (v < lo) { notes.push(`${field} ${v} ${why.low} Choose ${lo}–${hi}.`); return false; }
  return true;
}

function textLen(notes, label, v, [lo, hi]) {
  if (typeof v !== 'string' || v.trim().length < lo) {
    notes.push(`${label} needs a name in "quotes" (${lo}–${hi} letters).`);
    return false;
  }
  if (v.trim().length > hi) {
    notes.push(`${label} is ${v.trim().length} letters long. Keep it to ${hi} so it fits on screen.`);
    return false;
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* game.js                                                             */
/* ------------------------------------------------------------------ */

export function checkGame(g) {
  const notes = [];
  const data = { name: 'Laser Arena', welcome: '', accent: '#2ee6ff', accent2: '#ff4fd8', good: '#7dff8a' };
  if (!g || typeof g !== 'object') {
    return { ok: false, notes: ['I cannot find `export const game = { ... }` in mods/game.js. Did it get renamed?'], data };
  }
  unknownKeys(notes, g, ['name', 'welcome', 'accent', 'accent2', 'good', 'style'], 'game');
  if (textLen(notes, 'name:', g.name, RANGES.game.name)) data.name = g.name.trim();
  if (typeof g.welcome === 'string') {
    if (g.welcome.length > RANGES.game.welcome[1]) notes.push(`welcome: is ${g.welcome.length} letters. Keep it to 80 so players can read it.`);
    else data.welcome = g.welcome.trim();
  }
  for (const k of ['accent', 'accent2', 'good']) {
    if (g[k] === undefined) continue;
    if (isColour(g[k])) data[k] = g[k].trim();
    else notes.push(`${k}: "${g[k]}" is not a colour the game can read. Write # and 6 letters/numbers, like "#ff3366".`);
  }
  if (g.style !== undefined) {
    if (g.style === 'realistic' || g.style === 'blocky') data.style = g.style;
    else notes.push(`style: "${g.style}" is not a look the game knows. Write "realistic" or "blocky" (with the quotes).`);
  }
  return { ok: notes.length === 0, notes, data };
}

/* ------------------------------------------------------------------ */
/* look.js (optional: only used by the blocky style)                   */
/* ------------------------------------------------------------------ */

export const LOOK_KEYS = ['style', 'sky', 'floor', 'walls', 'crates', 'crates2', 'gun', 'brightness', 'clouds', 'laserWidth', 'studs', 'labels', 'face', 'hud', 'crateWords'];

/** What every look.js field means when it is left out (also the base for the "N changes" count). */
export const LOOK_DEFAULTS = {
  style: 'realistic', sky: '#8fd3ff', floor: '#7f94ad', walls: '#d9b98a', crates: '#f0892a', crates2: '#3f7fd0', gun: '#ff7a1a',
  brightness: 1, clouds: 12, laserWidth: 0.07, studs: true, labels: true, face: true, hud: true,
  crateWords: ['CRATE', 'BLOCK 6x6', 'TOY', 'ARENA'],
};

/** How many values in a clean look.js differ from the defaults (style does not count). */
export function countLookChanges(data) {
  let n = 0;
  for (const k of Object.keys(LOOK_DEFAULTS)) {
    if (k === 'style' || data[k] === undefined) continue;
    const a = data[k], b = LOOK_DEFAULTS[k];
    const same = Array.isArray(b) ? a.length === b.length && a.every((w, i) => w === b[i]) : typeof b === 'string' ? String(a).toLowerCase() === b.toLowerCase() : a === b;
    if (!same) n++;
  }
  return n;
}

/** Clean, safe overrides for the blocky look. Wrong values are skipped with a friendly note; the game never stops. */
export function checkLook(l) {
  const notes = [];
  const data = {};
  if (!l || typeof l !== 'object') {
    return { ok: false, notes: ['I cannot find `export const look = { ... }` in mods/look.js. Did it get renamed?'], data };
  }
  unknownKeys(notes, l, LOOK_KEYS, 'this file');
  if (l.style !== undefined) {
    if (l.style === 'realistic' || l.style === 'blocky') data.style = l.style;
    else notes.push(`style: "${l.style}" is not a look the game knows. Write "realistic" or "blocky" (with the quotes).`);
  }
  for (const k of ['sky', 'floor', 'walls', 'crates', 'crates2', 'gun']) {
    if (l[k] === undefined) continue;
    if (isColour(l[k])) data[k] = l[k].trim();
    else notes.push(`${k}: "${l[k]}" is not a colour the game can read. Write # and 6 letters/numbers, like "#ff8a1e".`);
  }
  const num = (k, lo, hi, why) => {
    if (l[k] === undefined) return;
    if (!isNum(l[k])) notes.push(`${k} must be a number without "quotes", from ${lo} to ${hi}.`);
    else if (l[k] < lo || l[k] > hi) notes.push(`${k} ${l[k]} ${why} Choose ${lo}–${hi}.`);
    else data[k] = l[k];
  };
  num('brightness', 0.5, 1.6, 'would make the arena too dark or washed out to see.');
  num('clouds', 0, 30, 'would leave the sky empty or crowded.');
  num('laserWidth', 0.03, 0.2, 'would make the beams invisible or as thick as a wall.');
  for (const k of ['studs', 'labels', 'face', 'hud']) {
    if (l[k] === undefined) continue;
    if (typeof l[k] === 'boolean') data[k] = l[k];
    else notes.push(`${k}: write true or false (no quotes).`);
  }
  if (l.crateWords !== undefined) {
    const w = l.crateWords;
    if (!Array.isArray(w) || !w.every((x) => typeof x === 'string')) notes.push('crateWords: needs a list of words in "quotes", like ["CRATE", "BOX"].');
    else if (w.length > 8) notes.push('crateWords: keep it to 8 words.');
    else if (w.some((x) => x.length > 10)) notes.push('crateWords: each word needs 10 letters or fewer so it fits on a crate.');
    else data.crateWords = w.map((x) => x.trim()).filter(Boolean);
  }
  return { ok: notes.length === 0, notes, data };
}

/* ------------------------------------------------------------------ */
/* weapons.js                                                          */
/* ------------------------------------------------------------------ */

function checkBlasterStats(notes, b, label) {
  const R = RANGES.blaster;
  let ok = true;
  const hits = isNum(b.damage) && b.damage > 0 ? Math.max(1, Math.ceil(100 / b.damage)) : 0;
  ok = range(notes, `${label}damage:`, b.damage, R.damage, {
    high: `would tag a rival out in ${hits} hit${hits === 1 ? '' : 's'}: no challenge left. Good blasters trade power for speed:`,
    low: 'is so weak that a rival needs ' + hits + ' hits.',
  }) && ok;
  ok = range(notes, `${label}rpm:`, b.rpm, R.rpm, {
    high: 'fires faster than the eye can follow and empties the magazine in a blink.',
    low: 'is so slow it feels broken. RPM means shots per MINUTE.',
  }) && ok;
  ok = range(notes, `${label}magSize:`, b.magSize, R.magSize, {
    high: 'means you almost never reload, so there is no moment of risk.',
    low: 'means you reload after almost every shot.',
  }) && ok;
  if (ok) {
    const dps = dpsOf(b.damage, b.rpm);
    if (dps > R.dps[1]) {
      notes.push(`DPS ${dps} (= ${b.damage} × ${b.rpm} ÷ 60) is too strong: rivals would be tagged out before they move. Lower damage OR rpm until DPS is ${R.dps[1]} or less. That is the trade-off.`);
      ok = false;
    } else if (dps < R.dps[0]) {
      notes.push(`DPS ${dps} (= ${b.damage} × ${b.rpm} ÷ 60) is too weak to win a fight. Raise damage OR rpm until DPS is at least ${R.dps[0]}.`);
      ok = false;
    }
  }
  return ok;
}

export function checkArmory(a) {
  const notes = [];
  if (!a || typeof a !== 'object') {
    return { ok: false, notes: ['I cannot find `export const armory = { ... }` in mods/weapons.js. Did it get renamed?'] };
  }
  let ok = unknownKeys(notes, a, ['name', 'damage', 'rpm', 'magSize', 'reason'], 'armory');
  ok = textLen(notes, 'name:', a.name, RANGES.blaster.name) && ok;
  ok = checkBlasterStats(notes, a, '') && ok;
  const r = reasonNote(a.reason, 'numbers');
  if (r) { notes.push(r); ok = false; }
  if (!ok) return { ok, notes };
  return {
    ok, notes,
    data: { name: a.name.trim(), base: 'rifle', damage: a.damage, rpm: a.rpm, magSize: a.magSize, dps: dpsOf(a.damage, a.rpm), glow: '#2ee6ff' },
  };
}

/** myBlaster (key 4) and the optional twinBlaster (key 3) share one shape. */
export function checkMyBlaster(b, label = 'myBlaster') {
  const notes = [];
  if (!b || typeof b !== 'object') {
    return { ok: false, notes: [`I cannot find \`export const ${label} = { ... }\` in mods/weapons.js.`] };
  }
  let ok = unknownKeys(notes, b, ['name', 'base', 'damage', 'rpm', 'magSize', 'glow', 'reason'], label);
  ok = textLen(notes, `${label} name:`, b.name, RANGES.blaster.name) && ok;
  if (!BASES.includes(b.base)) {
    notes.push(`${label} base: "${b.base}" is not a blaster I have. Use "smg", "rifle" or "pistol".`);
    ok = false;
  }
  ok = checkBlasterStats(notes, b, `${label} `) && ok;
  if (!isColour(b.glow)) {
    notes.push(`${label} glow: "${b.glow}" is not a colour. Write # and 6 letters/numbers, like "#00ffcc".`);
    ok = false;
  }
  const r = reasonNote(b.reason, 'numbers');
  if (r) { notes.push(`${label} ` + r); ok = false; }
  if (!ok) return { ok, notes };
  return {
    ok, notes,
    data: { name: b.name.trim(), base: b.base, damage: b.damage, rpm: b.rpm, magSize: b.magSize, dps: dpsOf(b.damage, b.rpm), glow: b.glow.trim() },
  };
}

/* ------------------------------------------------------------------ */
/* enemies.js                                                          */
/* ------------------------------------------------------------------ */

export function checkRivals(mod) {
  const notes = [];
  const R = RANGES.rival, W = RANGES.wave;
  const rivals = mod?.rivals, waves = mod?.waves;
  if (!Array.isArray(rivals)) return { ok: false, notes: ['I cannot find `export const rivals = [ ... ]` in mods/enemies.js.'] };
  if (!Array.isArray(waves)) return { ok: false, notes: ['I cannot find `export const waves = [ ... ]` in mods/enemies.js.'] };
  let ok = true;
  if (rivals.length < R.types[0] || rivals.length > R.types[1]) {
    notes.push(`You have ${rivals.length} rival types. Make ${R.types[0]}–${R.types[1]} so each one is easy to tell apart.`);
    ok = false;
  }
  const ids = new Set();
  const clean = [];
  rivals.forEach((r, i) => {
    const tag = `rival ${i + 1}${typeof r?.id === 'string' && r.id ? ` ("${r.id}")` : ''} `;
    if (!r || typeof r.id !== 'string' || !/^[a-z][a-z0-9]{1,15}$/i.test(r.id)) {
      notes.push(`${tag}id: give it a short name in "quotes", letters and numbers only, like "runner".`);
      ok = false; return;
    }
    if (ids.has(r.id)) { notes.push(`${tag}id: two rivals are called "${r.id}". Each needs its own name.`); ok = false; }
    ids.add(r.id);
    let good = unknownKeys(notes, r, ['id', 'look', 'health', 'speed', 'damage', 'size', 'tint', 'sightRange', 'attackRange'], `rival ${i + 1} ("${r.id}")`);
    if (!LOOKS.includes(r.look)) { notes.push(`${tag}look: "${r.look}" is not a look I have. Use "vanguard", "irregular" or "breacher".`); good = false; }
    good = range(notes, `${tag}health:`, r.health, R.health, {
      high: 'turns the rival into a wall: nobody enjoys shooting the same target for a minute.',
      low: 'means one hit tags it out: no challenge.',
    }) && good;
    good = range(notes, `${tag}speed:`, r.speed, R.speed, {
      high: 'is faster than you can turn around (1 = normal speed).',
      low: 'is so slow it barely moves (1 = normal speed).',
    }) && good;
    good = range(notes, `${tag}damage:`, r.damage, R.damage, {
      high: 'would tag you out in a few hits, before you can react.',
      low: 'makes the rival no threat at all.',
    }) && good;
    const size = r.size ?? 1;
    good = range(notes, `${tag}size:`, size, R.size, {
      high: 'would not fit through the doors of the arena (1 = normal size).',
      low: 'would be too small to see and hit (1 = normal size).',
    }) && good;
    const sight = r.sightRange ?? 40;
    const attack = r.attackRange ?? 25;
    good = range(notes, `${tag}sightRange:`, sight, R.sightRange, {
      high: 'metres is further than the arena\'s longest street: it would see you everywhere.',
      low: 'metres: it would only notice you when you bump into it.',
    }) && good;
    good = range(notes, `${tag}attackRange:`, attack, R.attackRange, {
      high: 'metres: it would tag you from across the arena.',
      low: 'metres: it would have to touch you to tag you.',
    }) && good;
    if (isNum(sight) && isNum(attack) && attack >= sight) {
      notes.push(`${tag}attackRange (${attack}) must be smaller than sightRange (${sight}). A rival must see you before it can tag you.`);
      good = false;
    }
    if (r.tint !== undefined && !isColour(r.tint)) { notes.push(`${tag}tint: "${r.tint}" is not a colour. Write it like "#ff5533".`); good = false; }
    if (good) clean.push({ id: r.id, look: r.look, health: r.health, speed: r.speed, damage: r.damage, size, tint: r.tint ?? null, sightRange: sight, attackRange: attack });
    ok = ok && good;
  });

  if (waves.length < W.waves[0] || waves.length > W.waves[1]) {
    notes.push(`You have ${waves.length} waves. Make ${W.waves[0]}–${W.waves[1]}: a curve needs a start, a middle and a peak.`);
    ok = false;
  }
  let total = 0;
  const cleanWaves = [];
  waves.forEach((w, i) => {
    const tag = `wave ${i + 1} `;
    let good = unknownKeys(notes, w, ['rival', 'count', 'delay'], `waves[${i}]`);
    if (!w || !ids.has(w.rival)) {
      notes.push(`${tag}rival: "${w?.rival}" is not in your rivals list. Use one of: ${[...ids].map((x) => `"${x}"`).join(', ') || '(none yet)'}.`);
      good = false;
    }
    good = range(notes, `${tag}count:`, w?.count, W.count, {
      high: 'is a crowd: the game slows down and the wave is a wall, not a fight.',
      low: 'means an empty wave.',
    }) && good;
    good = range(notes, `${tag}delay:`, w?.delay, W.delay, {
      high: 'seconds of rest is so long that players get bored.',
      low: 'cannot be below zero seconds.',
    }) && good;
    if (good) { total += w.count; cleanWaves.push({ rival: w.rival, count: w.count, delay: w.delay }); }
    ok = ok && good;
  });
  if (ok && cleanWaves.length >= 2 && cleanWaves[cleanWaves.length - 1].count <= cleanWaves[0].count) {
    const n = cleanWaves.length;
    notes.push(`wave ${n} (${cleanWaves[n - 1].count} rivals) must have more rivals than wave 1 (${cleanWaves[0].count}). A difficulty curve climbs: easy start, harder end.`);
    ok = false;
  }
  if (ok && total > W.total[1]) {
    notes.push(`All waves together have ${total} rivals. Keep the total to ${W.total[1]} so the game stays smooth.`);
    ok = false;
  }
  const r = reasonNote(mod.reason, 'rivals and waves');
  if (r) { notes.push(r); ok = false; }
  if (!ok) return { ok, notes };
  return { ok, notes, data: { rivals: clean, waves: cleanWaves } };
}

/* ------------------------------------------------------------------ */
/* online.js                                                           */
/* ------------------------------------------------------------------ */

export function checkOnline(o) {
  const notes = [];
  const R = RANGES.online;
  if (!o || typeof o !== 'object') return { ok: false, notes: ['I cannot find `export const online = { ... }` in mods/online.js.'] };
  let ok = unknownKeys(notes, o, ['nickname', 'color', 'codeLength', 'sendRate', 'tagsToWin', 'maxPlayers', 'reason'], 'online');
  if (typeof o.nickname !== 'string' || !/^[\p{L}\p{N}_-]{3,12}$/u.test(o.nickname.trim())) {
    notes.push('nickname: choose 3–12 letters or numbers, no spaces. Use a game nickname, never your real name.');
    ok = false;
  }
  if (!isColour(o.color)) { notes.push(`color: "${o.color}" is not a colour. Write it like "#2ee6ff".`); ok = false; }
  ok = range(notes, 'codeLength:', o.codeLength, R.codeLength, {
    high: 'letters is too long to read out to a friend.',
    low: 'letters is easy to guess: strangers could find your room. 4 letters already make about a million codes.',
  }) && ok;
  ok = range(notes, 'sendRate:', o.sendRate, R.sendRate, {
    high: 'messages per second floods the connection and makes ping worse.',
    low: 'messages per second makes the other player jump around.',
  }) && ok;
  ok = range(notes, 'tagsToWin:', o.tagsToWin, R.tagsToWin, {
    high: 'makes a duel last forever.',
    low: 'ends the duel before it starts.',
  }) && ok;
  // optional (2026-12-08, owner "nhiều người chơi"): players in one room, 2–4, default 4
  const maxPlayers = o.maxPlayers === undefined ? 4 : o.maxPlayers;
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 4) {
    notes.push(`maxPlayers: ${JSON.stringify(o.maxPlayers)} is not possible. A room holds 2, 3 or 4 players.`);
    ok = false;
  }
  const r = reasonNote(o.reason, 'settings');
  if (r) { notes.push(r); ok = false; }
  if (!ok) return { ok, notes };
  return {
    ok, notes,
    data: { nickname: o.nickname.trim(), color: o.color.trim(), codeLength: Math.round(o.codeLength), sendRate: o.sendRate, tagsToWin: Math.round(o.tagsToWin), maxPlayers },
  };
}
