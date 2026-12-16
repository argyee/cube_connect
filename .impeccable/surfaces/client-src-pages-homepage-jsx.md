---
version: 1
slug: "client-src-pages-homepage-jsx"
primary_target: "client/src/pages/HomePage.jsx"
related_targets: ["client/src/components/PlayerSetup.jsx"]
---

---
version: 1
slug: "client-src-pages-homepage-jsx"
primary_target: "client/src/pages/HomePage.jsx"
related_targets: ["client/src/components/PlayerSetup.jsx"]
---

---
version: 1
slug: "client-src-pages-homepage-jsx"
primary_target: "client/src/pages/HomePage.jsx"
related_targets: ["client/src/components/PlayerSetup.jsx"]
---

---
version: 1
slug: "client-src-pages-homepage-jsx"
primary_target: "client/src/pages/HomePage.jsx"
related_targets: ["client/src/components/PlayerSetup.jsx"]
---

# Home and pre-game setup

Scope: home menu, local player setup (PlayerSetup), Create Online Room and Join Room screens. Lobby and game are out of scope (spells work in parallel).
Mode: Experience (a game's title screen and pre-game setup).
Audience and job: friends on phones from an invite, or a host on a laptop at game night; pick how to play and get into a game fast.
Constraints: keep the emblem cube; keep the menu labels; player colours fixed; reduced motion respected.
Craft bar: Baldur's Gate 3, Hearthstone and Slay the Spire menus (proposed by Claude; Argy confirmed look 4 on 2026-12-15 without naming references).

## Direction contract

THESIS: The category standard played straight: a dark fantasy title screen at night on a candlelit game table, with the board itself receding behind the title. Refuses the candy mobile-game kit and the flat white-card web form.

OWN-WORLD: Near-black walnut ground with a soft dark vignette; the 20×20 board drawn in perspective on the table, its player-colour cubes dimmed by the dark. Gold (#e3b75b family) metallic display lettering in an inscriptional serif, bone-white body text, dark leather plaques framed in a double gold hairline with diamond studs riveted at mid-left and mid-right, flanking the label (corner studs would crowd the rounded corners of a 60px plaque and collide with the double hairline; mid-edge rivets are the canon menu-plaque convention). One gold-filled seal plaque for the primary action; the rest dark-leather.

STORY: The visitor sees the emblem and gold title over a game already set on the table, understands it is a board game for friends, taps the gold plaque to start an online room (or a leather one for same-device or joining), and finds the setup screens in the same framed leather panels.

FIRST VIEWPORT: Emblem centred upper third (~180px desktop, ~128px phone), title "Cube Connect" in gold caps below (~5rem desktop), a one-line tagline, then a 380px column of plaques: Create Online Room (gold, primary), Play Locally, Join Room, How to play as a small outlined plaque. A Rejoin banner plaque appears above the column when a saved room exists. Perspective board fills the lower third behind the plaques, a connected game of player-colour cubes on its near rows.

FORM: Canon (the category standard), chosen by the user on the decision page; seed:96b994abea60f3c1.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
