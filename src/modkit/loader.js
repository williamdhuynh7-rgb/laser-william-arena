/**
 * MOD KIT · runtime loader for the learner's mod files.
 *
 * The four files in /mods/ are NOT bundled: they are fetched while the game
 * boots, so a typo in one of them can never break `npm run build`. Instead the
 * game keeps running and shows "Your mods/x.js has a problem near line N".
 *
 * Steps for each file:
 *   1. fetch the text (no cache, so a fresh deploy is picked up on reload);
 *   2. syntax check: the text is wrapped in a never-called function inside a
 *      classic <script>; the browser reports a parse error through the window
 *      `error` event with the exact line, which we catch and silence;
 *   3. run it as a real ES module from a Blob URL; a runtime error (for example
 *      a misspelt word) carries the line in its stack.
 */

/** The browser's own words for a syntax error, without its wrapping ("Uncaught SyntaxError: Failed to execute 'appendChild' on 'Node': …"). */
function cleanRaw(m) {
  return String(m ?? '')
    .replace(/^Uncaught\s+/, '')
    .replace(/Failed to execute '[^']+' on '[^']+':\s*/, '');
}

import { instrument, importGuard } from './hooks.js';

export const MOD_FILES = ['game', 'weapons', 'enemies', 'online'];

/** Turn the module text into a plain function body with the same line count. */
function toScriptBody(text) {
  return text
    .replace(/^[ \t]*import\b[^\n]*$/gm, '')
    .replace(/^([ \t]*)export[ \t]+default[ \t]+/gm, '$1void ')
    .replace(/^([ \t]*)export[ \t]*\{[^}\n]*\}[ \t]*;?/gm, '$1')
    .replace(/^([ \t]*)export[ \t]+(?=(const|let|var|function|class|async)\b)/gm, '$1');
}

/** Returns null when the text parses, else { line, message }. */
function syntaxCheck(text) {
  let found = null;
  const onError = (ev) => {
    // Only our probe script reports with this filename (the page URL) and line.
    found = { line: Math.max(1, (ev.lineno ?? 2) - 1), message: ev.message ?? 'SyntaxError' };
    ev.preventDefault(); // keep the console clean: the game shows its own message
  };
  window.addEventListener('error', onError);
  const s = document.createElement('script');
  s.textContent = `(function(){return;\n${toScriptBody(text)}\n});`;
  document.head.appendChild(s);
  s.remove();
  window.removeEventListener('error', onError);
  return found;
}

function lineFromStack(err, url) {
  const stack = String(err?.stack ?? '');
  for (const ln of stack.split('\n')) {
    if (!ln.includes(url)) continue;
    const m = ln.match(/:(\d+):(\d+)\)?\s*$/);
    if (m) return Number(m[1]);
  }
  return null;
}

/** Plain-English version of the browser's error text. */
function explain(message) {
  const m = String(message ?? '');
  if (/Unexpected end of input/i.test(m)) return 'Something was opened and never closed: check { } [ ] ( ) and "quotes".';
  if (/Invalid or unexpected token/i.test(m)) return 'There is a character the game cannot read: often a missing " or a curly quote “ ” from copy-paste.';
  if (/Unexpected identifier|Unexpected string|Unexpected number/i.test(m)) return 'Two things are next to each other with nothing between them: usually a missing comma at the end of the line above.';
  if (/Unexpected token/i.test(m)) return 'A symbol is in the wrong place: check the commas, colons and brackets around this line.';
  if (/is not defined/i.test(m)) return `${m}. Text must be inside "quotes", and only numbers can go without them.`;
  return m;
}

export async function loadMod(name) {
  const file = `mods/${name}.js`;
  let text;
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}mods/${name}.js?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return { name, error: { file, line: null, text: `Your ${file} is missing. Check the file name in GitHub.` } };
    text = await res.text();
  } catch (e) {
    return { name, error: { file, line: null, text: `Could not load ${file}. Check your internet and reload.` } };
  }
  if (/^\s*</.test(text)) {
    return { name, error: { file, line: null, text: `Your ${file} is missing. Check the file name in GitHub.` } };
  }

  const syn = syntaxCheck(text);
  if (syn) {
    return {
      name,
      source: text,
      error: { file, line: syn.line, text: `Your ${file} has a problem near line ${syn.line}. ${explain(syn.message)}`, raw: cleanRaw(syn.message) },
    };
  }

  // Loop guards + blocked names (hooks.js); same line numbers. If the guard ever
  // breaks a file that parsed fine, fall back to the plain text.
  let url = URL.createObjectURL(new Blob([instrument(text)], { type: 'text/javascript' }));
  importGuard(true);
  try {
    let mod;
    try {
      mod = await import(/* @vite-ignore */ url);
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
      mod = await import(/* @vite-ignore */ url);
    }
    return { name, source: text, mod, url };
  } catch (err) {
    const line = lineFromStack(err, url);
    const where = line ? ` near line ${line}` : '';
    return {
      name,
      source: text,
      error: { file, line, text: `Your ${file} has a problem${where}. ${explain(err?.message)}`, raw: cleanRaw(String(err?.message ?? err)) },
    };
  } finally {
    importGuard(false);
    URL.revokeObjectURL(url); // the URL text stays in stack traces, which is all hooks.js needs
  }
}

/** Load all four files in parallel. Never throws. */
export async function loadMods() {
  const list = await Promise.all(MOD_FILES.map((n) => loadMod(n)));
  const out = { files: {}, errors: [] };
  for (const r of list) {
    out.files[r.name] = r;
    if (r.error) out.errors.push(r.error);
  }
  return out;
}
