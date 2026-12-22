# 3D board prototype

A standalone, playable look at a richer 3D board. It does not touch the game client.

- `board3d.js` draws the table (three.js 0.170, the version the client uses). It has no rules in it, so it can move into `client/src/components/board3d/`.
- `fx3d.js` draws the particles and the four spells. `board3d.js` calls it.
- `index.html` has the prototype's controls and a small copy of the place, move, win and spell rules from `shared/rules`. Spells are free here: no cards, mana or cooldowns, but still one a turn.

The 2D view is the same table seen straight down with no perspective, not a second renderer.

To run it: `python3 -m http.server 8931` in this folder, then open http://127.0.0.1:8931/.
