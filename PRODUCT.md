# Product

<!-- impeccable:product-schema 1 -->

_Facts marked (inferred) come from the README, ROADMAP and code, not from an interview. Confirm or correct them._

## Platform

web

## Users
Friends playing together by invite link, 2 to 6 at a time, no accounts. They play either hot-seat around one device (local) or each on their own phone or laptop in an online room. (Roadmap, Dec 2026 decisions.) The typical scene is a casual game night or a quick game sent to a group chat (inferred).

## Product Purpose
Cube Connect is an original turn-based strategy game on a 20×20 grid. Players place cubes from a pool, then move them; all cubes must stay orthogonally connected, and the first to get N in a row (4 to 6, any direction) wins. Success is friends finishing games and coming back for rematches.

## Positioning
The connectivity rule: every cube on the board, everyone's, must stay one orthogonally connected group, so placing and moving is shared territory. Neighbouring "N in a row" games (Connect Four, Gomoku) have no such constraint.

## Operating Context
Played in the browser at cube.aurorra.app, on phones and laptops; mobile is going PWA first. Online play uses 6-character room codes and invite links. Sessions are resumable (rejoin last room).

## Capabilities and Constraints
- Modes: Play Locally (hot-seat), Create Online Room, Join Room (code), Rejoin Last Room.
- Settings: 2-6 players, 8-20 cubes each, 4/5/6 in a row, turn timer, Quick and Blitz game modes, 2D and 3D views of one candlelit 3D table (devices without WebGL 2 get a simple 2D board).
- Player colours are fixed: blue, red, green, amber, purple, pink.
- Spells/powerups (D&D dice theme) are in development.
- Stack: React + Vite + Tailwind client, Node/Socket.IO server.

## Brand Commitments
- Name: Cube Connect.
- Logo: the emblem cube (blue top with a gold compass rose, green face with a dragon and gears, red face with a shield around a polyhedral die, steel corner caps), `client/public/favicon.png`. Keep it (inferred; it is the only brand asset).
- Tone: a party game among friends, not a serious esports title (from Argy's request, Dec 2026).
- Look: lean into the tabletop D&D feel of the emblem cube (Argy, 2026-12-15). Argy then chose the category standard on 2026-12-15: a classic dark fantasy game title screen (gold lettering, framed buttons), executed at full craft, over more unusual directions.
- Theme direction for future features: D&D / tabletop dice (Roadmap powerups appendix).

## Evidence on Hand
No screenshots, testimonials, player counts or press. Do not invent any.

## Product Principles
- Get friends into a game in as few taps as possible.
- Rules must be learnable in a minute; "How to play" is always one tap away.
- Phones are first-class.
- Party energy over solemnity.

## Accessibility & Inclusion
Player colours alone must never be the only way to tell players apart where it matters (inferred). Respect reduced motion.
