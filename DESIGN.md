---
name: Cube Connect
description: A dark fantasy title screen on a candlelit game table, for a board game played among friends.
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
  bone: "#efe3c8"
  bone-soft: "#c9b993"
  ember: "#e0683a"
  blood: "#3a130d"
  warn-amber: "#f0b067"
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
  title:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0.06em"
  code:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 700
    letterSpacing: "0.35em"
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
  label:
    fontFamily: "Cinzel, Georgia, serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.1em"
rounded:
  check: "3px"
  swatch: "4px"
  plaque: "6px"
  board-cell: "8px"
  panel: "10px"
spacing:
  menu-gap: "14px"
  field: "20px"
  panel-sm: "28px 24px 24px"
  panel-lg: "36px 36px 32px"
  plaque: "12px 36px"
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
  input:
    backgroundColor: "#0e0905"
    textColor: "{colors.bone}"
    typography: "{typography.body}"
    rounded: "{rounded.plaque}"
    padding: "12px 14px"
  choice:
    backgroundColor: "#120c07"
    textColor: "{colors.bone-soft}"
    rounded: "{rounded.plaque}"
    padding: "8px"
    height: "46px"
  choice-selected:
    backgroundColor: "{colors.seal-gold}"
    textColor: "{colors.ink-on-gold}"
---

# Design System: Cube Connect

## Overview

**Creative North Star: "The Candlelit Game Table"**

The category standard played straight: a dark fantasy title screen at night, the game already set on a walnut table, the board receding in perspective behind a gold inscriptional title. Everything the player touches is a dark leather plaque framed in a double gold hairline, riveted with diamond studs; the one action that matters most is a solid gold seal. Light comes from a warm pool on the table and dies into a near-black vignette at the edges, so the eye lands on the crest and the column of plaques.

The world borrows from the emblem cube (compass rose, dragon, shield, polyhedral die): metal, leather, parchment-bone, and the six player colours as cubes dimmed by the dark. It refuses the candy mobile-game kit (glossy bubble buttons, rounded display faces, saturated gradients) and the flat white-card web form. Party energy comes from the game on the table and the copy, not from bright chrome.

This world currently covers the title screen and pre-game setup (menu, Play Locally, Create Online Room, Join Room). The lobby and in-game screens still use the older slate and white Tailwind look and sit outside this system until they are brought onto the table.

**Key Characteristics:**
- Near-black walnut ground with fine film grain and a warm radial pool of candlelight.
- Gold metallic Cinzel capitals for display; bone-white Alegreya for reading.
- Framed leather plaques with gold diamond studs; one gold seal per screen.
- The 20×20 board in perspective behind the content, carrying a real connected game.
- One entrance motion: elements surface out of the dark, staggered.

## Colors

A warm, low-key palette of walnut, leather and gold, where gold is the only light source and bone-white text sits on top of it.

### Primary
- **Candle Gold** (#e3b75b): display lettering (as the base of the metallic gradient), panel titles, field labels, the small rule gem, focus-adjacent accents, the selection highlight.
- **Seal Gold** (#ddb05a): the mid stop of the seal plaque and selected choice fill (gradient #f3d488 to #ddb05a to #c29239); used only for the primary action and selected states.
- **Bright Gold** (#f6d98c): focus outlines and hover text on quiet controls.
- **Tarnished Gold** (#8c6a30): rule lines, unchecked checkbox borders, the outer ring of studs and gems.

### Neutral
- **Night** (#0c0805): the outermost vignette and the page base.
- **Walnut** (#1e140c): the table under the candle pool.
- **Leather** (#26190f) and **Deep Leather** (#170f09): plaque and panel bodies, always with grain and a top-lit gradient.
- **Frame Brown** (#5d4520): the outer 1px border of plaques and panels.
- **Bone** (#efe3c8): primary text on leather.
- **Soft Bone** (#c9b993): hints, tagline, notes, range ends, back control.
- **Ink on Gold** (#2b1a06): text on the seal and on selected choices.

### Signal
- **Ember** (#e0683a): the glowing dot on the Rejoin plaque, a live saved room.
- **Blood** (#3a130d, border #8a2c1d, text #ffd9cc): error blocks.
- **Warn Amber** (#f0b067): inline cautions, such as an unbalanced cube count.

### Player colours
Fixed by the game: Blue (#3b82f6), Red (#ef4444), Green (#22c55e), Amber (#f59e0b), Purple (#8b5cf6), Pink (#ec4899). On the table they appear as cubes at reduced opacity (0.62 inside a 0.6 board layer); in setup they appear as swatches ringed in gold.

### Named Rules
**The One Light Rule.** Gold is the only luminous colour. Nothing else glows except the ember dot; the player colours are dimmed by the dark, never neon.

**The One Seal Rule.** Each screen has at most one gold seal plaque, and it is the primary action. Every other action is leather or quiet.

## Typography

**Display Font:** Cinzel (Georgia, serif), self-hosted variable 400 to 900. An inscriptional Roman capital face; it carries everything you read as a sign: title, panel titles, plaque labels, field labels, room codes.

**Body Font:** Alegreya (Georgia, serif), self-hosted variable 400 to 900. A calligraphic book serif for running text, inputs, hints and the italic tagline.

### Hierarchy
- **Display** (Cinzel 900, clamp(2.4rem, 10.5vw, 4.75rem), line-height 1, tracking 0.04em): the "Cube Connect" title only, filled with the metallic gold gradient and a dark double drop-shadow.
- **Headline** (Cinzel 900, clamp(1.6rem, 6vw, 2.1rem), tracking 0.04em): setup panel titles, flat Candle Gold.
- **Title** (Cinzel 700, 1.0625rem, line-height 1.15, tracking 0.06em): plaque labels; 1.1875rem on the seal, 0.875rem on the quiet plaque, 0.9375rem on choices.
- **Code** (Cinzel 700, 1.75rem, tracking 0.35em, uppercase): the room-code input.
- **Body** (Alegreya 400, 1.0625rem): input text. **Body small** (0.9375rem, line-height 1.45) for notes and helper lines.
- **Tagline** (Alegreya italic, 1.125rem, Soft Bone): the one line under the crest.
- **Label** (Cinzel 700, 0.8125rem, tracking 0.1em, Candle Gold): field labels and note titles; the trailing hint inside a label drops to Alegreya 500, 0.875rem, Soft Bone.

**The Inscription Rule.** Cinzel is for words that act as signs or controls; anything read as a sentence is Alegreya.

## Layout

- **Stage:** every pre-game screen is a full-viewport table (min-height 100dvh), content centred with 16px side gutters and 40px vertical padding.
- **Menu:** the crest (emblem clamp(116px, 30vw, 176px), title, rule) above a tagline, then a plaque column capped at 22rem with a 14px gap; the quiet "How to play" plaque sits 24px below, auto width.
- **Panels:** capped at max-w-md (28rem), widening to max-w-lg on wider setup screens; Play Locally splits into two columns at 1024px with a 40px gutter. Panel padding 28px/24px on phones, 36px from 640px.
- **Field rhythm:** 20px between fields (18px from 1024px), 10px label-to-control, 28px above the primary action, 24px above the closing note.
- **The board:** absolutely positioned behind content, tilted rotateX(62deg) on desktop and 52deg on phones, masked to fade at top and bottom, overflowing the viewport sideways.
- **Breakpoints in use:** 400px (choice text tightens), 640px, 767/768px (board geometry), 1024px.

## Elevation & Depth

Depth is physical and lit from above: objects rest on the table and cast long soft shadows downward; frames are cut into the leather with inset rings, not drawn on top.

**Shadow Vocabulary**
- `0 12px 26px -10px rgba(0,0,0,0.9)`: leather plaque resting on the table.
- `0 14px 30px -10px rgba(0,0,0,0.95)`: the seal plaque, slightly heavier.
- `0 30px 60px -20px rgba(0,0,0,0.95)`: setup panels.
- `inset 0 0 0 3px #170f09, inset 0 0 0 4px rgba(227,183,91,0.55)`: the plaque's inner gold hairline (the second ring of the double frame, with the 1px Frame Brown border as the first).
- `inset 0 0 0 5px #120b06, inset 0 0 0 6px rgba(227,183,91,0.45)`: the panel's inner gold hairline.
- `inset 0 2px 6px rgba(0,0,0,0.6)`: inputs read as recessed wells.
- `drop-shadow(0 18px 22px rgba(0,0,0,0.75))`: the emblem cube above the table.

**The Cut Frame Rule.** Gold frames are inset rings inside a 1px brown border, never outer glows or offset outlines.

## Shapes

Gently squared: plaques, inputs and choices at 6px, panels at 10px, checkboxes 3px, swatches 4px; board cells and cubes keep their rounded tiles (8 to 9px). The recurring ornament is the gold diamond: a 7px stud riveted 12px in from each end of a plaque, and an 8px gem centred in the hairline rule under every title, ringed by a night gap and a tarnished ring. Rules are 1px gradients that fade to transparent at both ends.

## Components

### Plaques (buttons)
Framed leather, the house button.
- **Leather plaque:** grain over a #33231a to Leather to Deep Leather gradient; 1px Frame Brown border; inner gold hairline; 60px min height; Title type in Bone; diamond studs at mid-left and mid-right. Hover brightens the hairline to full Candle Gold, text to #fff8e6, lifts 1px; active presses 1px down in 60ms; focus is a 2px Bright Gold outline at 3px offset; disabled at 50% opacity; busy (`aria-busy`) at 80% with a progress cursor.
- **Seal plaque:** the primary action. Gold gradient #f3d488 to #ddb05a to #c29239, Ink on Gold text with a pale 1px text highlight, dark studs ringed in pale gold, 66px min height. Hover brightens 6%. Disabled reverts to dark leather with Soft Bone text and a dimmed frame rather than fading the gold.
- **Quiet plaque:** secondary utility (How to play). Nearly black, single 1px gold inner ring, Candle Gold text at 0.875rem, no studs, 44px min height, auto width.
- **Rejoin plaque:** a leather plaque prefixed by the ember dot.

### Setup panel
Deep Leather with grain, Frame Brown border, inner gold hairline at 5px in, 10px radius, panel shadow. Anatomy: Back control (Cinzel 700 0.8125rem, Soft Bone, lucide arrow, gold on hover), Headline title, gem rule, then fields.

### Inputs
Recessed wells: #0e0905 fill, 1px #5a4421 border, 6px radius, inset shadow, Alegreya 1.0625rem Bone, gold caret, placeholder #8f7f5f. Focus swaps the border to Candle Gold and adds a 3px rgba(227,183,91,0.25) ring. The room-code variant is centred Cinzel caps with 0.35em tracking.

### Choice group
Segmented radio row on a grid: #120c07 tiles, 1px #4a3819 border, Cinzel 700 0.9375rem Soft Bone, 46px min height. Hover: Bone text, Tarnished Gold border. Selected: seal gradient (#f1d28a to #c99a42), Ink on Gold text. Focus: 2px Bright Gold outline.

### Range and checkbox
Range: 6px track, Candle Gold fill up to the value over a near-black groove, 18px gold bead thumb (radial #fff1c4 to #d9a94c to #8d6420); focus adds a Bright Gold ring to the thumb. Checkbox: 18px dark well with Tarnished Gold border, checked fills with the seal gradient and an ink tick.

### Notes, errors, swatches
Note: a faded gold 1px rule, then a Label title and Body small list in Soft Bone. Error: Blood block, 6px radius. Player swatch: 20px, 4px radius, inner bottom shade, gold 1px ring.

### Signature: the table and crest
The crest stacks the emblem cube (a crop of the favicon, not a redrawn mark), the metallic title and the gem rule. Behind it, the board lies on the table showing a real, rule-legal connected cluster of all six player colours on its near rows.

### Motion
One entrance only: `cc-surface`, 900ms cubic-bezier(0.16, 1, 0.3, 1), rising 12px out of a 6px blur, staggered 70ms per item. Control transitions run 160 to 180ms ease-out. Reduced motion removes the entrance and all control transitions.

## Do's and Don'ts

### Do:
- **Do** set every pre-game screen on the table (`TableScreen`) so the walnut ground, grain, vignette and board come with it.
- **Do** use exactly one seal plaque per screen, for the primary action.
- **Do** frame interactive surfaces with the double frame: 1px Frame Brown (#5d4520) border plus an inset gold hairline.
- **Do** keep display and control text in Cinzel and sentences in Alegreya.
- **Do** show the board with a legal, orthogonally connected game; the backdrop is the rules made visible.
- **Do** keep the six player colours exactly as defined, and pair them with names or positions where telling players apart matters.
- **Do** respect reduced motion by dropping the entrance and transitions.

### Don't:
- **Don't** add a second luminous colour or neon glows; gold is the only light (the ember dot is the single exception, for a live saved room).
- **Don't** use glossy candy buttons, rounded bubbly display faces, or bright gradient backgrounds.
- **Don't** put flat white cards or slate Tailwind panels inside the table world.
- **Don't** draw gold frames as outer glows or offset shadows; frames are inset.
- **Don't** redraw or restyle the emblem cube; use the existing art.
- **Don't** stack more than one entrance animation or add looping ambient motion to the menu.
