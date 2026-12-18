/**
 * MOD KIT · device check (`?check`, setup M5, owner thresholds 2026-12-05).
 *
 * After the game is ready it counts frames for 20 s, then shows ONE line:
 *   DEVICE OK · ready in 31 s · 52 fps        green:  ready ≤ 60 s and ≥ 30 fps
 *   DEVICE SLOW · ready in 75 s · 24 fps      yellow: 20–30 fps (or ready 60–120 s)
 *   DEVICE NOT YET · ready in 130 s · 12 fps  red:    < 20 fps or ready > 120 s
 * with a Copy button. "ready" = seconds from opening the link to the first frames.
 */
export const CHECK_SECONDS = 20;

export function verdict(readyS, fps) {
  if (fps < 20 || readyS > 120) return { word: 'DEVICE NOT YET', colour: '#ff4f6d', tip: 'Too slow for class right now. Try the tips on the What to prepare page, then check again.' };
  if (fps < 30 || readyS > 60) return { word: 'DEVICE SLOW', colour: '#ffd23f', tip: 'It works, a little jumpy. Try the tips on the What to prepare page, then check again.' };
  return { word: 'DEVICE OK', colour: '#7dff8a', tip: 'This laptop is ready for class.' };
}

export function startDeviceCheck() {
  const readyS = Math.round(performance.now() / 1000); // performance.now() counts from opening the link
  const box = document.createElement('div');
  box.className = 'mk-check';
  box.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:90;background:rgba(10,16,22,.96);' +
    'border:2px solid #2ee6ff;border-radius:12px;padding:12px 16px;font:700 18px/1.3 Inter,Arial,sans-serif;color:#eef4f7;' +
    'display:flex;gap:12px;align-items:center;flex-wrap:wrap;max-width:94vw;cursor:default;';
  const line = document.createElement('code');
  line.style.cssText = 'font:800 18px/1.3 Inter,Arial,sans-serif;';
  box.appendChild(line);
  document.body.appendChild(box);
  const result = { readyS, fps: null, line: '' };
  window.__CHECK__ = result;

  let n = 0;
  const t0 = performance.now();
  const tick = () => {
    n++;
    const t = (performance.now() - t0) / 1000;
    if (t < CHECK_SECONDS) {
      line.textContent = `Checking this laptop… ${Math.ceil(CHECK_SECONDS - t)} s (ready in ${readyS} s)`;
      requestAnimationFrame(tick);
      return;
    }
    const fps = Math.round(n / t);
    const v = verdict(readyS, fps);
    result.fps = fps;
    result.line = `${v.word} · ready in ${readyS} s · ${fps} fps`;
    result.word = v.word;
    line.textContent = result.line;
    line.style.color = v.colour;
    box.style.borderColor = v.colour;
    const tip = document.createElement('span');
    tip.style.cssText = 'font:500 14px/1.4 Inter,Arial,sans-serif;opacity:.85;';
    tip.textContent = v.tip;
    const btn = document.createElement('button');
    btn.textContent = 'Copy';
    btn.style.cssText = 'font:700 14px Inter,Arial;padding:6px 12px;border-radius:8px;border:1px solid #fff5;background:none;color:#eef4f7;cursor:pointer;';
    btn.addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(result.line); ok = true; } catch { /* select instead */ }
      if (!ok) { const r = document.createRange(); r.selectNodeContents(line); getSelection().removeAllRanges(); getSelection().addRange(r); }
      btn.textContent = ok ? 'Copied ✓' : 'Select it';
      setTimeout(() => (btn.textContent = 'Copy'), 1500);
    });
    box.append(btn, tip);
    console.info(result.line);
  };
  requestAnimationFrame(tick);
}
