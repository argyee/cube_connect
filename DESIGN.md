---
name: Cube Connect
description: A dark fantasy board game on a candlelit game table, played among friends.
colors:
  night: "#0c0805"
  walnut: "#1e140c"
  leather: "#26190f"
  leather-deep: "#170f09"
  gold: "#e3b75b"
  gold-bright: "#f6d98c"
  gold-dim: "#8c6a30"
  seal-gold: "#ddb05a"
  ink-on-gold: "#2b1a06"
  frame-brown: "#5d4520"
  tool-brown: "#4f3b1c"
  well-brown: "#3a2b15"
  bone: "#efe3c8"
  bone-soft: "#c9b993"
  ember: "#e0683a"
  blood: "#3a130d"
  warn-amber: "#f0b067"
  ready-green: "#6fcf7f"
  board-ground: "#0a0604"
  board-frame: "#3b2a14"
  board-square: "#1c130c"
  axis-gold: "#c9a95c"
  arcane-violet: "#7c3aed"
  arcane-ink: "#c9b2ff"
  arcane-cost: "#24163a"
  player-blue: "#3b82f6"
  player-red: "#ef4444"
  player-green: "#22c55e"
  player-amber: "#f59e0b"
  player-purple: "#8b5cf6"
  player-pink: "#ec4899"
typography:
  display:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(2.4rem, 10.5vw, 4.75rem)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "0.04em"
  headline:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(1.6rem, 6vw, 2.1rem)"
    fontWeight: 900
    letterSpacing: "0.04em"
  victory:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "clamp(1.4rem, 5vw, 2rem)"
    fontWeight: 900
    letterSpacing: "0.04em"
  title:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0.06em"
  slab-title:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 700
    letterSpacing: "0.08em"
  tool:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.06em"
  label:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.1em"
  stat-label:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "0.75rem"
    fontWeight: 700
    letterSpacing: "0.1em"
  code:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 800
    letterSpacing: "0.35em"
  numeral:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 800
    fontFeature: "\"lnum\" 1, \"tnum\" 1"
  name:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 800
    lineHeight: 1.15
  body:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 400
  body-small:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  tagline:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 400
rounded:
  check: "3px"
  swatch: "4px"
  plaque: "6px"
  board-cell: "8px"
  panel: "10px"
  cube: "10px"
  board: "14px"
  pill: "999px"
spacing:
  menu-gap: "14px"
  field: "20px"
  panel-sm: "28px 24px 24px"
  panel-lg: "36px 36px 32px"
  plaque: "12px 36px"
  tool: "6px 14px"
  chip: "6px 12px 6px 8px"
  slab: "16px"
components:
  plaque:
    backgroundColor: "{colors.leather}"
    textColor: "{colors.bone}"
    typography: "{typography.title}"
    rounded: "{rounded.plaque}"
    padding: "{spacing.plaque}"
    height: "60px"
    width: "100%"
  plaque-hover:
    textColor: "#fff8e6"
  plaque-seal:
    backgroundColor: "{colors.seal-gold}"
    textColor: "{colors.ink-on-gold}"
    typography: "{typography.title}"
    rounded: "{rounded.plaque}"
    padding: "{spacing.plaque}"
    height: "66px"
    width: "100%"
  plaque-seal-disabled:
    backgroundColor: "{colors.leather-deep}"
    textColor: "{colors.bone-soft}"
  plaque-quiet:
    backgroundColor: "rgba(14, 9, 5, 0.92)"
    textColor: "{colors.gold}"
    rounded: "{rounded.plaque}"
    padding: "8px 28px"
    height: "44px"
  panel:
    backgroundColor: "{colors.leather-deep}"
    textColor: "{colors.bone}"
    rounded: "{rounded.panel}"
    padding: "{spacing.panel-lg}"
  slab:
    backgroundColor: "{colors.leather-deep}"
    textColor: "{colors.bone}"
    rounded: "{rounded.panel}"
    padding: "{spacing.slab}"
  input:
    backgroundColor: "#0e0905"
    textColor: "{colors.bone}"
    typography: "{typography.body}"
    rounded: "{rounded.plaque}"
    padding: "12px 14px"
  room-code:
    backgroundColor: "#0e0905"
    textColor: "{colors.gold-bright}"
    typography: "{typography.code}"
    rounded: "{rounded.plaque}"
    padding: "12px 8px"
  choice:
    backgroundColor: "#120c07"
    textColor: "{colors.bone-soft}"
    rounded: "{rounded.plaque}"
    padding: "8px"
    height: "46px"
  choice-selected:
    backgroundColor: "{colors.seal-gold}"
    textColor: "{colors.ink-on-gold}"
  tool:
    backgroundColor: "#2a1c12"
    textColor: "{colors.bone}"
    typography: "{typography.tool}"
    rounded: "{rounded.plaque}"
    padding: "{spacing.tool}"
    height: "40px"
  tool-pressed:
    backgroundColor: "{colors.seal-gold}"
    textColor: "{colors.ink-on-gold}"
  tool-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.bone-soft}"
  tool-ember:
    backgroundColor: "#3b1a10"
    textColor: "#ffcfb8"
  segment:
    backgroundColor: "#120c07"
    textColor: "{colors.bone-soft}"
    typography: "{typography.tool}"
    rounded: "{rounded.plaque}"
    height: "40px"
  segment-selected:
    backgroundColor: "{colors.seal-gold}"
    textColor: "{colors.ink-on-gold}"
  player-chip:
    backgroundColor: "#140d08"
    textColor: "{colors.bone-soft}"
    typography: "{typography.name}"
    rounded: "{rounded.plaque}"
    padding: "{spacing.chip}"
  timer:
    backgroundColor: "#140d08"
    textColor: "{colors.bone}"
    rounded: "{rounded.plaque}"
    padding: "6px 12px"
  board-grid:
    backgroundColor: "{colors.board-ground}"
    rounded: "{rounded.board}"
  board-cell:
    backgroundColor: "{colors.board-square}"
    rounded: "{rounded.board-cell}"
  spell-card:
    backgroundColor: "#2a1c12"
    textColor: "{colors.bone}"
    rounded: "{rounded.plaque}"
  spell-cost:
    backgroundColor: "{colors.arcane-cost}"
    textColor: "#e9ddff"
    rounded: "{rounded.pill}"
    size: "24px"
  tile:
    backgroundColor: "#120c07"
    textColor: "{colors.bone}"
    rounded: "{rounded.plaque}"
    padding: "8px 4px"
  seat:
    backgroundColor: "#120c07"
    textColor: "{colors.bone}"
    typography: "{typography.name}"
    rounded: "{rounded.plaque}"
    padding: "10px 12px"
  badge:
    backgroundColor: "#0e0905"
    textColor: "{colors.bone-soft}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-ready:
    backgroundColor: "#0f1a10"
    textColor: "#bfe8c4"
---

# Design System: Cube Connect

## Overview

**Creative North Star: "The Candlelit Game Table"**

The category standard played straight: a dark fantasy title screen at night, the game already set on a walnut table, the board receding in perspective behind a gold inscriptional title. Everything the player touches is a dark leather plaque framed in a double gold hairline, riveted with diamond studs; the one action that matters most is a solid gold seal. Light comes from a warm pool on the table and dies into a near-black vignette at the edges, so the eye lands on the crest and the column of plaques.

The world borrows from the emblem cube (compass rose, dragon, shield, polyhedral die): metal, leather, parchment-bone, and the six player colours as cubes dimmed by the dark. It refuses the candy mobile-game kit (glossy bubble buttons, rounded display faces, saturated gradients) and the flat white-card web form. Party energy comes from the game on the table and the copy, not from bright chrome.

The same table carries the whole game: the title screen and setup, the lobby and invite page (a single framed panel like the setup screens), and the game screen, where every card is a leather slab with a gold hairline and the board itself is walnut with recessed squares and bevelled pieces. Overlays (spell bar, confirm dialogs, how-to-play, toasts) are cut from the same leather.

**Key Characteristics:**
- Near-black walnut ground with fine film grain and a warm radial pool of candlelight.
- Gold metallic Cinzel capitals for display; bone-white Alegreya for reading, names and numbers.
- Framed leather plaques with gold diamond studs; one gold seal per screen.
- The 20×20 board in perspective behind the content, carrying a real connected game.
- In play, leather slabs and a walnut board; gold marks the one active thing, the player colour marks whose turn it is.
- One entrance motion: elements surface out of the dark, staggered.

## Colors

A warm, low-key palette of walnut, leather and gold, where gold is the only light source and bone-white text sits on top of it.

### Primary
- **Candle Gold** (#e3b75b): display lettering (as the base of the metallic gradient), panel and slab titles, field and stat labels, stat icons, the small rule gem, the selection highlight, the timer fill and the toast progress bar.
- **Seal Gold** (#ddb05a): the mid stop of the seal plaque and selected choice fill (gradient #f3d488 to #ddb05a to #c29239; the smaller pressed controls use #f1d28a to #c99a42); used only for the primary action and selected or pressed states.
- **Bright Gold** (#f6d98c): focus outlines, hover text on quiet controls, the room code, the selected-piece ring.
- **Tarnished Gold** (#8c6a30): rule lines, unchecked borders, the outer ring of studs and gems, hover borders on tool buttons and tiles.

### Neutral
- **Night** (#0c0805): the outermost vignette and the page base.
- **Walnut** (#1e140c): the table under the candle pool.
- **Leather** (#26190f) and **Deep Leather** (#170f09): plaque, panel and slab bodies, always with grain and a top-lit gradient.
- **Frame Brown** (#5d4520): the outer 1px border of plaques, panels, slabs and toasts.
- **Tool Brown** (#4f3b1c): the border of tool buttons, segmented controls and spell cards.
- **Well Brown** (#3a2b15): the border of recessed chips, the timer, tiles and seats.
- **Bone** (#efe3c8): primary text on leather.
- **Soft Bone** (#c9b993): hints, tagline, notes, secondary chip lines, empty states, back control.
- **Ink on Gold** (#2b1a06): text on the seal and on any selected or pressed gold control.

### The board
- **Board Ground** (#0a0604): the gaps between squares.
- **Board Frame** (#3b2a14): the 4px walnut frame around the grid, ringed outside by a 1px gold hairline at 40%.
- **Board Square** (#1c130c): each recessed square, hover #2a1d12.
- **Axis Gold** (#c9a95c): row and column numbers, on the 2D board and painted into the 3D board texture.

### Signal
- **Ember** (#e0683a): the glowing dot on the Rejoin plaque, the low-time timer, the destructive tool (ember variant), error icons, error toasts.
- **Blood** (#3a130d, border #8a2c1d, text #ffd9cc): error blocks on setup screens; in play the error message uses #2e100a with a #7a2e1a border.
- **Warn Amber** (#f0b067): inline cautions, the debug tag, the reason a spell cannot be cast, warning toasts.
- **Ready Green** (#6fcf7f): the "online" dot on a player chip, success toasts; the ready badge uses #bfe8c4 text on #0f1a10 with a #3f7a49 border.

### Arcane
- **Arcane Violet** (#7c3aed): a faint radial tint in the spell bar and the Arcane switch when on, never a fill.
- **Arcane Ink** (#c9b2ff): spell names in the move history. **Arcane Cost** (#24163a, border #6d55a8, text #e9ddff): the mana cost coin on a spell card. Mana orbs fill with a radial #e9d5ff to #9b6be0 to #5b2a9a.

### Player colours
Fixed by the game: Blue (#3b82f6), Red (#ef4444), Green (#22c55e), Amber (#f59e0b), Purple (#8b5cf6), Pink (#ec4899). On the title table they appear as cubes at reduced opacity; in setup and the lobby they appear as swatches or bevelled chip pieces. On the play board they are pure, with a bevel. The current player's chip takes a tint and border of their colour; their name and the victory line are set in their colour at brightness 1.25.

### Named Rules
**The One Light Rule.** Gold is the only luminous colour. Nothing else glows except the ember dot and functional in-play state rings; the player colours are never neon chrome.

**The State Ring Exception.** In play, a ring may glow when it marks game state the player must read at a glance: spell targets (pulsing in the spell's colour), the turning gold Ward ring, the icy Frost shell, the Bright Gold selected-piece ring, another player's remote selection, and the soft drop shadow in the player colour under the current-turn chip. These are information, not decoration; no other surface glows.

**The One Seal Rule.** Each screen has at most one gold seal plaque, and it is the primary action. Every other action is leather, quiet, or a tool button. Pressed tools and selected segments use the smaller gold fill, not the seal plaque.

## Typography

**Display Font:** Cinzel (Georgia, serif), self-hosted variable 400 to 900. An inscriptional Roman capital face; it carries everything you read as a sign: title, wordmark, panel and slab titles, plaque and tool labels, field and stat labels, spell names, the victory line.

**Body Font:** Alegreya (Georgia, serif), self-hosted variable 400 to 900. A calligraphic book serif for running text, inputs, hints and the italic tagline, and for every name and number: player names, cube counts, stat values, timer seconds, move numbers and coordinates, board axes, room codes, mana costs.

### Hierarchy
- **Display** (Cinzel 900, clamp(2.4rem, 10.5vw, 4.75rem), line-height 1, tracking 0.04em): the "Cube Connect" title only, filled with the metallic gold gradient and a dark double drop-shadow. The game header uses the same word in flat Candle Gold (Cinzel 900, 1rem to 1.5rem).
- **Headline** (Cinzel 900, clamp(1.6rem, 6vw, 2.1rem), tracking 0.04em): setup, lobby and dialog panel titles, flat Candle Gold (1.5rem in how-to-play).
- **Victory** (Cinzel 900, clamp(1.4rem, 5vw, 2rem), tracking 0.04em): the winner line, in the winner's colour.
- **Title** (Cinzel 700, 1.0625rem, line-height 1.15, tracking 0.06em): plaque labels; 1.1875rem on the seal, 0.875rem on the quiet plaque, 0.9375rem on choices.
- **Slab title** (Cinzel 700, 0.9375rem, tracking 0.08em, Candle Gold): Game Info, Move History, Game Options.
- **Tool** (Cinzel 700, 0.8125rem, tracking 0.06em): tool buttons and segmented controls; 0.75rem on the small tool.
- **Label** (Cinzel 700, 0.8125rem, tracking 0.1em, Candle Gold): field labels and note titles; the trailing hint inside a label drops to Alegreya 500, 0.875rem, Soft Bone. **Stat label** (Cinzel 700, 0.75rem, tracking 0.1em) in the side column; lobby tile labels at 0.6875rem.
- **Numeral** (Alegreya 800, 1.25rem, lining tabular figures, Bone): stat values. **Code** (Alegreya 800, 1.75rem to 2.25rem, tracking 0.3em to 0.35em, uppercase): the room code input and the lobby room code.
- **Name** (Alegreya 800, 0.9375rem, line-height 1.15): player names on chips and seats; the sub line (cube count) at 0.75rem.
- **Body** (Alegreya 400, 1.0625rem): input text and dialog copy. **Body small** (0.9375rem, line-height 1.45) for notes, turn messages, popover rows and move rows.
- **Tagline** (Alegreya italic, 1.125rem, Soft Bone): the one line under the crest. Status lines and empty states also use Alegreya italic in Soft Bone.

**The Inscription Rule.** Cinzel is for words that act as signs, labels or controls; anything read as a sentence is Alegreya.

**The Numeral Rule.** Names and numbers are always Alegreya, with lining figures where they line up in columns. Cinzel has no lowercase and its 1 reads as an I, so a count, coordinate, code or timer in Cinzel is a bug.

## Layout

- **Stage:** every pre-game and lobby screen is a full-viewport table (`TableScreen`, min-height 100dvh), content centred with 16px side gutters and 40px vertical padding. The game screen uses the same table (`cc-table--play`) with 6px padding on phones and 16px from 640px, clipping sideways overflow so effects can reach past the board without widening the page.
- **Menu:** the crest (emblem clamp(116px, 30vw, 176px), title, rule) above a tagline, then a plaque column capped at 22rem with a 14px gap; the quiet "How to play" plaque sits 24px below, auto width.
- **Panels:** capped at max-w-md (28rem), widening to max-w-lg on wider setup screens; Play Locally splits into two columns at 1024px with a 40px gutter. Panel padding 28px/24px on phones, 36px from 640px. Dialogs reuse the panel at min(28rem, 100vw minus 2rem) over a rgba(5,3,1,0.72) backdrop.
- **Game screen:** unchanged composition: header slab (crest, player chips, timer, tools), the optional spell bar slab, then the board slab with a side column (Game Info, Move History). Slabs are separated by 8px on phones and 16px from 640px.
- **Lobby:** one framed panel: room code with copy tool and invite link, mode choices, a four-up settings tile row (12px above, 8px gaps), the seat list, the seal action, status line, Leave plaque, then a tip note.
- **Field rhythm:** 20px between fields (18px from 1024px), 10px label-to-control, 28px above the primary action, 24px above the closing note.
- **The title board:** absolutely positioned behind content, tilted rotateX(62deg) on desktop and 52deg on phones, masked to fade at top and bottom, overflowing the viewport sideways.
- **Breakpoints in use:** 400px (choice text tightens), 640px, 767/768px (board geometry), 1024px.

## Elevation & Depth

Depth is physical and lit from above: objects rest on the table and cast long soft shadows downward; frames are cut into the leather with inset rings, not drawn on top. In play, squares are recessed wells and pieces are raised with a bevel.

**Shadow Vocabulary**
- `0 12px 26px -10px rgba(0,0,0,0.9)`: leather plaque resting on the table.
- `0 14px 30px -10px rgba(0,0,0,0.95)`: the seal plaque, slightly heavier.
- `0 30px 60px -20px rgba(0,0,0,0.95)`: setup and dialog panels.
- `inset 0 0 0 3px #120b06, inset 0 0 0 4px rgba(227,183,91,0.32), 0 18px 36px -18px rgba(0,0,0,0.95)`: the game-screen slab (a dimmer hairline than the panel, because slabs sit side by side). Toasts use the same frame at 0.3.
- `inset 0 0 0 3px #170f09, inset 0 0 0 4px rgba(227,183,91,0.55)`: the plaque's inner gold hairline (the second ring of the double frame, with the 1px Frame Brown border as the first).
- `inset 0 0 0 5px #120b06, inset 0 0 0 6px rgba(227,183,91,0.45)`: the panel's inner gold hairline.
- `inset 0 1px 0 rgba(255,230,170,0.06), 0 4px 10px -6px rgba(0,0,0,0.9)`: tool buttons, a short lift with a lit top edge.
- `inset 0 2px 6px rgba(0,0,0,0.6)`: inputs and the room code read as recessed wells.
- `inset 0 1px 0 rgba(255,230,170,0.05), inset 0 -1px 0 rgba(0,0,0,0.5)`: a board square, recessed.
- `inset 0 2px 0 rgba(255,255,255,0.28), inset 0 -3px 0 rgba(0,0,0,0.32), 0 2px 4px rgba(0,0,0,0.6)`: a piece on the board, bevelled and raised; chip pieces use the 2px version without the drop.
- `drop-shadow(0 18px 22px rgba(0,0,0,0.75))`: the emblem cube above the table (0 4px 6px at header size).

**The Cut Frame Rule.** Gold frames are inset rings inside a 1px brown border, never outer glows or offset outlines.

## Shapes

Gently squared: plaques, inputs, choices, tool buttons, chips, tiles, seats and spell cards at 6px, panels and slabs at 10px, checkboxes 3px, swatches and chip pieces 4px. The play board frame rounds at 14px, squares at 8px and cubes at 10px, both scaling down with the cell size. Pills (999px) are reserved for switches, badges, the debug tag and the mana cost coin. The recurring ornament is the gold diamond: a 7px stud riveted 12px in from each end of a plaque, an 8px gem centred in the hairline rule under every title, and the step dots in how-to-play. Rules are 1px gradients that fade to transparent at both ends; slab dividers fade the same way at 35% gold.

## Components

### Plaques (buttons)
Framed leather, the house button.
- **Leather plaque:** grain over a #33231a to Leather to Deep Leather gradient; 1px Frame Brown border; inner gold hairline; 60px min height; Title type in Bone; diamond studs at mid-left and mid-right. Hover brightens the hairline to full Candle Gold, text to #fff8e6, lifts 1px; active presses 1px down in 60ms; focus is a 2px Bright Gold outline at 3px offset; disabled at 50% opacity; busy (`aria-busy`) at 80% with a progress cursor.
- **Seal plaque:** the primary action (start the game, confirm a dialog, vote for a rematch). Gold gradient #f3d488 to #ddb05a to #c29239, Ink on Gold text with a pale 1px text highlight, dark studs ringed in pale gold, 66px min height. Hover brightens 6%. Disabled reverts to dark leather with Soft Bone text and a dimmed frame rather than fading the gold. After a rematch vote, the seal drops back to a leather plaque.
- **Quiet plaque:** secondary utility (How to play). Nearly black, single 1px gold inner ring, Candle Gold text at 0.875rem, no studs, 44px min height, auto width.
- **Rejoin plaque:** a leather plaque prefixed by the ember dot.

### Tool buttons
Small leather plaques for the header and board toolbars, no studs and no hairline. 40px min height and width, #2a1c12 to #1a110a gradient, 1px Tool Brown border, Tool type in Bone, lucide icon at the text colour. Hover: #fff8e6 text, Tarnished Gold border. Pressed (`aria-pressed` or `.is-on`): the smaller gold fill (#f1d28a to #c99a42) with Ink on Gold text and a #6b4a16 border. Focus: 2px Bright Gold outline at 2px offset. Disabled at 40%. Variants: **ghost** (transparent, Soft Bone, a faint gold wash on hover; board toolbars, dialog close and back/next), **ember** (#3b1a10 to #26100a, #ffcfb8 text, #7a2e1a border, Ember on hover; destructive Reset), **small** (32px, 0.75rem).

### Segmented control
The 2D / 3D switch: a #120c07 well with a 1px Tool Brown border and 6px radius, 40px segments in Tool type and Soft Bone, separated by 1px Tool Brown. Selected takes the smaller gold fill with Ink on Gold. Focus outline sits inside (-2px offset).

### Switch
A 40×22px pill groove (#0b0704, inset shadow, 1px #4a3819 ring) with a 16px #6b5430 knob. On: groove fills #8c6a30 to #c99a42, knob slides 18px and turns #f6e7c1. Used in the options popover and, as a clasp inside a framed row, for Arcane on the setup screen.

### Popover
A slab positioned under its tool (options, emotes), 16px padding, z 50. Rows are Body small in Bone with a Soft Bone `small` note and a switch on the right. Emotes are 1.75rem glyphs that scale to 1.2 with a faint gold wash on hover.

### Player chip
Who is playing and whose turn it is. #140d08 body, 1px Well Brown border, 6px radius; the front of that player's cube (26px, their colour with its emblem, drawn from `board3d/emblems.js`), then the name (Name type) and a sub line (cube count or "Moving", 0.75rem). A 6px Ready Green dot marks a connected online player. **Current turn:** Bone text, border and 1px ring in the player colour, a gradient of 30% to 14% of the player colour over leather, and a soft drop shadow in that colour. **Out:** 45% opacity. Mana orbs sit under the name in Arcane games.

### Turn timer
A chip-shaped well (#140d08, Well Brown border) with a lucide timer icon in Candle Gold, seconds in Alegreya, and a 7rem by 4px track filled #c99a42 to #f1d28a, draining linearly. Low time swaps the border to #7a2e1a, the fill and icon to Ember, and the seconds to #ffb08f.

### Side column: slabs, stats, move history
- **Slab:** Deep Leather with grain, Frame Brown border, inner gold hairline at 32%, 10px radius, slab shadow; Slab title in Candle Gold, with an optional count on the right in Soft Bone tabular figures.
- **Stat row:** a Candle Gold lucide icon, a Stat label, a Numeral value, and an optional Body small note; rows divide with a 1px rule at 14% gold. The current-player value is set in that player's colour.
- **Move row:** move number (0.8125rem, Soft Bone, right-aligned, tabular), a 12px chip piece, the player, then the coordinate on the right in Bone (700, lining); a move's origin follows in Soft Bone after an arrow; a spell names itself in Arcane Ink. Hover adds a 6% gold wash.
- **Tag:** a pill outlined in Warn Amber at 40% for the debug flag.

### Turn messages and victory line
A message strip under the header: Body small in Soft Bone on rgba(10,6,3,0.5) with a 16% gold border and a Candle Gold icon. The error variant uses #ffd9cc on #2e100a with a #7a2e1a border and an Ember icon. The victory line is centred Victory type in the winner's colour at brightness 1.25, followed by the rematch panel (status in Soft Bone, then the seal plaque).

### The simple board
Shown only when a device can't draw the 3D table (`GameBoard.jsx`). A walnut board on a slab. **Grid:** Board Ground gaps, a 4px Board Frame border, a 1px 40% gold ring outside, 14px radius, a deep drop shadow. **Cell:** a recessed Board Square at 8px, hover #2a1d12. **Move target:** an inset 2px ring at 55% gold. **Drag over:** legal squares wash to 35% gold with a copy cursor, illegal ones turn #2e100a. **Piece:** the cell takes the pure player colour with the bevel shadow and brightens 10% on hover. **Selected:** a 2px Bright Gold ring with a soft gold glow, raised above its neighbours. **Axes:** Alegreya 700 in Axis Gold, lining tabular figures. The how-to-play diagrams reuse the same grid, cell and piece classes.

### The table (2D and 3D)
Both views are one three.js scene, `client/src/components/board3d/table.js`: a carved oak board with brass corners on a candlelit tavern table, each player's unused cubes in a felt-lined tray, and a dim, out-of-focus room behind. 2D looks straight down through a long lens, so squares are square; 3D sits across the table, with a Close-up tool. Switching flies the camera.
- **Cubes:** the pure player colour with steel corners and a bone emblem per player (compass, shield, dragon, sun, moon, rose), so players are told apart without colour.
- **Marks:** small gold diamonds on squares you can place on, gold rings for moves, spell-coloured bands on targets, a yellow band on cubes that would be cut off, and other players' picks, drags and pings in their colour with a name tag.
- **Light, not discs:** candle glows are soft gradients. Nothing in the background has a hard bright edge.
- **Phones:** heavier emblems, fewer pixels and particles; the camera frames the cubes and moves only when they near the edge.
- **Reduced motion:** no camera flights, flicker, shake or particles; cubes and spells appear in place.

### In-play state rings (the State Ring Exception)
- **Spell target:** a 3px ring and 14px glow in the spell's colour, pulsing 55% to 100% over 900ms.
- **Ward:** a 2px dashed gold ring (#facc15) with a soft glow, turning once every 3.2s.
- **Frost:** an icy white-blue shell with an inset ring and outer glow, and a lucide snowflake at 60% of the cube.
- **Remote select and drag:** another player's picked-up cube is outlined in their colour; a faint cube follows their drag.
Reduced motion stops the pulse and the turning; the rings stay.

### Dialogs
Confirm dialogs and how-to-play reuse the setup panel (Headline title, gem rule) over the backdrop. Confirm actions pair a leather plaque (cancel) with the seal (confirm), side by side. How-to-play steps with ghost tools, gold diamond step dots, and a pressed tool to finish.

### Spell bar and spell cards
- **Spell bar:** a slab whose body takes a faint Arcane Violet radial tint over #1d1220 to #120a10, so the spellbook reads as its own place on the same leather. It names the caster (chip piece plus Name in Candle Gold), shows mana orbs, and a status line in Soft Bone italic.
- **Spell card:** a leather card (#2a1c12 to #180f09, Tool Brown border, inner hairline at 20%). The top row holds an icon well (32px, 6px radius, the spell colour at 16% over #0e0905 with a 45% border) drawing the spell's lucide icon (Flame, Snowflake, Zap, Shield; Sparkles as fallback), and the Arcane Cost coin. The name is Cinzel 700 in Candle Gold, the rules text Soft Bone, and the reason it cannot be cast Warn Amber. **Ready:** Tarnished Gold border, hairline at 55%, lifts 3px on hover. **Aiming:** a 2px Bright Gold ring, raised 4px. **Disabled:** icon and name at 55%. New cards spring in over 360ms.

### Lobby
- **Room code:** a recessed well with the code in Code type, Bright Gold, beside a copy tool; the invite link below is a gold underlined `cc-link`.
- **Settings tiles:** four #120c07 tiles with a Well Brown border: a tiny Cinzel label in Candle Gold over an Alegreya 800 value in Bone. The host's timer tile is a button: Tarnished Gold border on hover and when on (value in Bright Gold); off shows a Soft Bone value at 70%.
- **Seats:** rows with a 20px chip piece, the name (Name type) and roles "(You)", "(Host)" in Candle Gold 500. Your seat takes a Tarnished Gold border and a slightly lit gradient; empty seats are dashed, transparent and italic Soft Bone.
- **Badges:** pills on #0e0905 with a #4a3819 border in Soft Bone; ready turns them green (#bfe8c4 on #0f1a10, #3f7a49 border). Your own badge is a button.
- **Status line:** centred italic Soft Bone inside a dashed 30% gold border.

### Inputs
Recessed wells: #0e0905 fill, 1px #5a4421 border, 6px radius, inset shadow, Alegreya 1.0625rem Bone, gold caret, placeholder #8f7f5f. Focus swaps the border to Candle Gold and adds a 3px rgba(227,183,91,0.25) ring. The room-code variant is centred Code type with 0.35em tracking.

### Choice group
Segmented radio row on a grid: #120c07 tiles, 1px #4a3819 border, Cinzel 700 0.9375rem Soft Bone, 46px min height. Hover: Bone text, Tarnished Gold border. Selected: seal gradient (#f1d28a to #c99a42), Ink on Gold text. Focus: 2px Bright Gold outline. In the lobby, guests see the host's choice disabled.

### Range and checkbox
Range: 6px track, Candle Gold fill up to the value over a near-black groove, 18px gold bead thumb (radial #fff1c4 to #d9a94c to #8d6420); focus adds a Bright Gold ring to the thumb. Checkbox: 18px dark well with Tarnished Gold border, checked fills with the seal gradient and an ink tick.

### Notes, errors, swatches
Note: a faded gold 1px rule, then a Label title and Body small list in Soft Bone. Error: Blood block, 6px radius. Player swatch: 20px, 4px radius, inner bottom shade, gold 1px ring.

### Toasts
react-toastify's dark theme on the table: #1a110a body, Bone Alegreya text, the slab frame (1px Frame Brown border, 30% inner hairline, a soft drop), a Candle Gold progress bar; info Candle Gold, success Ready Green, warning Warn Amber, error Ember.

### Signature: the table and crest
The crest stacks the emblem cube (a crop of the favicon, not a redrawn mark), the metallic title and the gem rule. Behind it, the board lies on the table showing a real, rule-legal connected cluster of all six player colours on its near rows. In the game header the emblem and a flat gold wordmark form a small crest that returns to the menu.

### Motion
One entrance only: `cc-surface`, 900ms cubic-bezier(0.16, 1, 0.3, 1), rising 12px out of a 6px blur, staggered 70ms per item. Control transitions run 140 to 200ms ease-out; the timer fill drains linearly over 1s. Game feedback (piece drop, glide, win sweep, ping, screen shake capped at 6px, spell card spring-in) belongs to play, not chrome. Reduced motion removes the entrance, control transitions, movement and pulses, keeping short fades.

## Do's and Don'ts

### Do:
- **Do** set every screen on the table (`TableScreen` for menus and the lobby, `cc-table--play` for the game) so the walnut ground, grain and vignette come with it.
- **Do** build game-screen cards from the leather slab (1px #5d4520 border, inset gold hairline at 32%, 10px radius).
- **Do** use exactly one seal plaque per screen, for the primary action; pressed tools and selected segments use the smaller #f1d28a to #c99a42 fill.
- **Do** frame interactive surfaces with the double frame: 1px Frame Brown (#5d4520) border plus an inset gold hairline.
- **Do** keep display, label and control text in Cinzel and sentences in Alegreya.
- **Do** set every name and number (counts, coordinates, codes, timers, costs, axes) in Alegreya with lining figures.
- **Do** keep the player colours pure on the play pieces, and mark the current turn with that player's colour on their chip.
- **Do** draw spell and status icons as lucide line icons in the text colour (`SpellIcon`), not emoji.
- **Do** show the title board with a legal, orthogonally connected game; the backdrop is the rules made visible.
- **Do** keep the six player colours exactly as defined, and pair them with names or positions where telling players apart matters.
- **Do** respect reduced motion by dropping the entrance, transitions and pulses.

### Don't:
- **Don't** add a second luminous colour or neon glows to chrome; gold is the only light. The ember dot and the functional in-play state rings (spell targets, ward, freeze, selected and remote-selected pieces) are the only exceptions.
- **Don't** set a number or a player name in Cinzel; its 1 reads as an I.
- **Don't** use glossy candy buttons, rounded bubbly display faces, or bright gradient backgrounds.
- **Don't** put flat white cards or slate Tailwind panels anywhere in the game; every surface sits on the table.
- **Don't** fill a surface with Arcane Violet; it is a faint tint for the spellbook only.
- **Don't** draw gold frames as outer glows or offset shadows; frames are inset.
- **Don't** redraw or restyle the emblem cube; use the existing art.
- **Don't** stack more than one entrance animation or add looping ambient motion to the menu.
