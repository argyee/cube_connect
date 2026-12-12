# TODO — Cube Connect

## Completed (2025-01-27)

### Code Cleanup
- [x] Throttle cursor emits on the client (50ms) — added to `GameContext.jsx`.
- [x] Removed unused session functions (`saveSession`, `loadSession`, `clearSession`) from `sessionStorage.js`.
- [x] Removed unused `checkConnectivity` function from server `gameLogic.js`.
- [x] Removed legacy `PLAYERS_CONFIG` constant; all usages now call `generatePlayers()`.

### Architecture Improvements
- [x] Added dedicated `skipTurn` socket event — replaced magic `-1,-1` coordinates pattern in `makeMove`.
- [x] Simplified `Game.jsx` online mode — separated `handleOnlineClick()` that only sends intent to server (no local state updates for online games).
- [x] Simplified `HomePage.jsx` navigation — replaced 5+ competing `useEffect`s with imperative navigation; handlers now await roomCode and navigate directly.
- [x] Centralized auto-reconnect in `GameContext.jsx` — auto-reconnect now navigates to `/game` on success instead of requiring manual rejoin.

## Next Steps

### High Priority
- [ ] Remove client-side rule enforcement for moves/connectivity; keep only non-blocking UI hints, rely on server as source of truth.
- [ ] Consolidate session persistence into one helper invoked from socket handlers (join/start/disconnect).
- [ ] Split `client/src/context/GameContext.jsx` into focused hooks (socket lifecycle, session persistence, UI state).

### TypeScript Migration
- [ ] Add server TypeScript scaffolding (tsconfig/eslint) while keeping JS compatibility during transition.
- [ ] Define shared types for gameState, room/session, and socket payloads; plan export to client (package or generated d.ts).
- [ ] Convert `server/src/utils/gameLogic.js`, `server/src/controllers/gameController.js`, and `server/src/services/roomManager.js` to TypeScript; route validation through `gameLogic` only.
- [ ] Introduce runtime schema validation (e.g., Zod) aligned with shared types for all socket payloads.

### Scalability
- [ ] Add storage-agnostic RoomManager interface; keep in-memory impl, prepare Redis impl for scaling.
- [ ] Deduplicate helpers (`getCubeKey`, `parseCubeKey`, `getAdjacentPositions`, `canMoveCube`) into a shared typed module.
