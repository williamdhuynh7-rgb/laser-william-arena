# Laser Arena

A laser-tag arena game in your browser. You make it yours by changing **four small mod files**.
Nothing else needs to change.

| File | What it changes | Starts |
|---|---|---|
| `mods/game.js` | game name, welcome line, colours | open |
| `mods/weapons.js` | your blasters (key 1, and your own on key 4) | 🔒 locked |
| `mods/enemies.js` | rivals and waves | 🔒 locked |
| `mods/online.js` | your 1 vs 1 online duel room | 🔒 locked |

**How to change something**
1. Open a file in `mods/` on GitHub and press the pencil (Edit).
2. Change the values. Read the comments at the top of the file.
3. Press **Commit changes**.
4. Wait 1–2 minutes, then reload your game tab.
5. In the game, press **L** to see your locks, messages and proof lines.

If a file has a typo, the game still starts and tells you the file and the line to check.

**Controls:** click the game to play · WASD move · mouse aim · left click fire · right click aim ·
R reload · 1 2 3 4 blasters · L locks · Esc pause.

Add `?q=medium` or `?q=high` to the address for sharper graphics on a strong computer (the default is `low`).

## For teachers and builders
- Build: `npm ci && npm run build` → `dist/` (Cloudflare Pages: build command `npm run build`, output `dist`, Node 22 from `.nvmrc`).
- The game reads `mods/*.js` while it starts (they are copied to `dist/mods/`), so a broken mod file never breaks the build.
- Where things live: `src/modkit/` (loader, lock rules, panel, waves, duel), `src/net/` (PeerJS now, swappable).

## Credits
Laser Arena is based on [Claude of Duty](https://github.com/mshumer/claude-of-duty) by mshumer (MIT License, see `LICENSE`), changed into a laser-tag Mod Kit for a beginner class. The original README is in `docs/ORIGINAL-README.md`.
