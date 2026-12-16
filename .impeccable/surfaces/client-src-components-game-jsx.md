---
version: 1
slug: "client-src-components-game-jsx"
primary_target: "client/src/components/Game.jsx"
related_targets: ["client/src/components/Lobby.jsx","client/src/components/GameBoard.jsx"]
---

# Lobby, game screen and in-game overlays

Scope: lobby and invite page, game screen (header, player chips, timer, controls, options and emote popovers, 2D board, 3D board, game info, move history, turn messages, victory and rematch), spell bar, how-to-play, confirm dialogs, toasts.
Mode: Operate (players play the game; scanability and the board come first).
Request: Argy asked (2026-12-16) to restyle all other interfaces, e.g. the main game board, to match the title screen's aesthetic. Extension of the established "Candlelit Game Table" world in DESIGN.md: no new world, no layout changes.

## Direction contract

THESIS: The game is played on the same candlelit table as the title screen: every surface is the same leather and gold, and the board itself is a walnut board with recessed squares and bevelled pieces. Refuses the white-card dashboard the game screen used to be.

OWN-WORLD: Inherited from DESIGN.md: walnut ground, leather slabs framed by a gold hairline, gold for the one active thing (current-turn chip in the player colour, pressed tools, the seal on confirm actions), bone text. Cinzel only for words and labels; numbers and names in Alegreya (Cinzel's 1 reads as I). Player colours stay pure on the pieces.

STORY: Players see whose turn it is from the lit chip, read the board at a glance (dark squares, bright bevelled pieces, gold move targets), cast spells from a violet-tinted leather bar, and finish on a victory line in the winner's colour.

FIRST VIEWPORT: Unchanged composition: header slab (crest, chips, timer, tools), optional spell bar, board slab with the side column (game info, move history). Lobby is a single framed panel like the setup screens.

FORM: Extension of the established world; seed: none (pinned) — "redesign all the other interfaces … to match the same aesthetic and design as the landing page" (Argy, 2026-12-16).

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
