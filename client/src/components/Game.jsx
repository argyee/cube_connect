import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { useGame } from '../context/useGame';
import { DragOverlay, useDndContext } from '@dnd-kit/core';
import GameBoard from './GameBoard';
import PlayerStatus from './PlayerStatus';
import GameControls from './GameControls';
import GameMessages from './GameMessages';
import GameInfo from './GameInfo';
import MoveHistory from './MoveHistory';
import TurnTimer from './TurnTimer';
import EmotePanel from './EmotePanel';
import { BoardViewToggle, Board3DBoundary, loadBoard3D, useBoardView } from './BoardViewSwitch';
import {
  applyAction,
  canLiftCube,
  getDisconnectedCubes,
  getCubeKey,
  parseCubeKey,
  getSpellTargets,
  castBlocker,
  createArcane,
  startTurn,
  isFrozen,
  isWarded,
  SPELLS,
  ERRORS
} from '@shared/rules';
import SpellHand, { SPELL_THEME } from '../spells/SpellHand';
import { useGameFx } from '../fx/useGameFx';
import { playSound } from '../fx/sound';
import SoundToggle from '../fx/SoundToggle';
import { generateRandomBoard } from '../utils/boardGeneration';
import logger from '../utils/logger';
import { toast } from 'react-toastify';

// A separate download, because three.js is large
const Board3D = lazy(loadBoard3D);

// Shared empties, so the board doesn't see a new value on every render
const NONE = {};
const NO_PINGS = [];

const Game = () => {
  const {
    board,
    setBoard,
    currentPlayer,
    setCurrentPlayer,
    players,
    setPlayers,
    selectedCube,
    setSelectedCube,
    winner,
    setWinner,
    winningLine,
    setWinningLine,
    winCondition,
    gridSize,
    gameMode,
    invalidMoveMessage,
    setInvalidMoveMessage,
    debugMode,
    resetGame,
    isOnlineMode,
    placeCube,
    moveCube,
    playerSlot,
    leaveRoom,
    showConnectivityHints,
    sendCursorPosition,
    playerCursors,
    showPlayerCursors,
    turnTimerEnabled,
    turnTimerSeconds,
    turnEndsAt,
    moves,
    setMoves,
    startedAt,
    sendEmote,
    playerEmotes,
    playerActivity,
    isConnected,
    playerPresence,
    pings,
    sendPresence,
    sendPing,
    clearPresence,
    arcane,
    setArcaneState,
    castSpell,
    gameNumber
  } = useGame();

  const [disconnectedCubes, setDisconnectedCubes] = useState([]);
  // This player's choice of view, and whether to fall back to the simple board (no 3D graphics here)
  const { view: boardView, setView: setBoardView, simple: simpleBoard, fallBack } = useBoardView();
  const [tableDrag, setTableDrag] = useState({ key: null, over: null }); // a cube carried over the 3D table
  const [, setHoveredCube] = useState(null);
  const [wasConnected, setWasConnected] = useState(isConnected);
  // Set when a game begins on an empty board (not when returning to one in progress)
  const [gameStartTime, setGameStartTime] = useState(() => (Object.keys(board).length === 0 ? Date.now() : null));
  const [showResetDialog, setShowResetDialog] = useState(false);
  const [showReturnHomeDialog, setShowReturnHomeDialog] = useState(false);
  const [showLeaveGameDialog, setShowLeaveGameDialog] = useState(false);

  // Start at the top: on phones the setup screen leaves the page scrolled down
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Warn about unsaved progress if user tries to refresh/close while game is active
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (!winner && Object.keys(board).length > 0) {
        // Only warn if there's an active game (not finished)
        e.preventDefault();
        e.returnValue = '';
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [winner, board]);

  const [draggingCubeKey, setDraggingCubeKey] = useState(null);
  const [cellPx, setCellPx] = useState(32); // board square size, so the dragged cube matches it
  const { active, over } = useDndContext();
  const prevActiveRef = useRef(null);
  const lastOverRef = useRef(null);
  const handleDropRef = useRef(null); // Ref to hold the latest handleDrop function

  // Detect disconnections and show banner
  useEffect(() => {
    if (isOnlineMode) {
      if (!isConnected && wasConnected) {
        // Just disconnected
        toast.warning('⚠️ Connection lost. Attempting to reconnect...');
        setWasConnected(false);
      } else if (isConnected && !wasConnected) {
        // Just reconnected
        toast.success('✓ Reconnected!');
        setWasConnected(true);
      }
    }
  }, [isConnected, isOnlineMode, wasConnected]);

  // Track active drag for hiding source cube immediately
  useEffect(() => {
    if (active?.data?.current?.type === 'cube') {
      setDraggingCubeKey(active.id);
    } else if (!active && draggingCubeKey) {
      // Drag ended; if no board move happened, restore visibility
      if (board[draggingCubeKey] !== undefined) {
        setDraggingCubeKey(null);
      }
    }
  }, [active, draggingCubeKey, board]);

  // Clear dragging state once board no longer has the cube (move completed)
  useEffect(() => {
    if (draggingCubeKey && board[draggingCubeKey] === undefined) {
      setDraggingCubeKey(null);
    }
  }, [board, draggingCubeKey]);

  // Handle drop completion when drag ends
  useEffect(() => {
    const prevActive = prevActiveRef.current;
    
    // Detect when active changes from a cube to null (drag ended)
    if (prevActive?.data?.current?.type === 'cube' && active === null) {
      // Drag has ended, execute drop if over a valid cell
      if (lastOverRef.current?.data?.current?.type === 'cell' && handleDropRef.current) {
        handleDropRef.current(prevActive.id, lastOverRef.current.id);
      }
      // Reset the over ref after handling the drop
      lastOverRef.current = null;
    }
    
    // Update the previous active for the next render
    prevActiveRef.current = active;
  }, [active]);

  // Track the over state during drag
  useEffect(() => {
    if (over) {
      lastOverRef.current = over;
    }
    // DON'T reset to null when over becomes null - we need to keep the last valid value
  }, [over]);

  // Share which cube you picked up (tap or drag), in grid squares, so phone
  // players' intent shows up for everyone without a hovering cursor
  const heldCube = draggingCubeKey || tableDrag.key || selectedCube;
  useEffect(() => {
    if (!isOnlineMode) return;
    sendPresence('select', heldCube ? parseCubeKey(heldCube) : null);
  }, [isOnlineMode, heldCube, sendPresence]);

  // While dragging, share the square the cube is over so others see a ghost there
  const dragOverKey = active?.data?.current?.type === 'cube' && over?.data?.current?.type === 'cell' ? over.id : tableDrag.over;
  useEffect(() => {
    if (!isOnlineMode) return;
    sendPresence('drag', dragOverKey ? parseCubeKey(dragOverKey) : null);
  }, [isOnlineMode, dragOverKey, sendPresence]);

  // A new turn starts clean: nobody is holding a cube any more
  useEffect(() => {
    clearPresence();
  }, [currentPlayer, clearPresence]);

  const isMovementPhase = () => players[currentPlayer].cubesLeft === 0;
  const isYourTurn = !isOnlineMode || currentPlayer === playerSlot;

  // --- Arcane: aiming and casting spells -----------------------------------
  // Online you see your own hand; in a hot-seat game, the current player's
  const spellViewer = isOnlineMode ? playerSlot : currentPlayer;
  const [aiming, setAiming] = useState(null); // { card } while a spell waits for its target
  const aimingSpell = aiming && arcane ? arcane.hands[currentPlayer]?.[aiming.card] : null;
  const spellTargets = useMemo(
    () => (aimingSpell ? getSpellTargets(board, arcane, players[currentPlayer].id, aimingSpell) : null),
    [aimingSpell, board, arcane, currentPlayer, players]
  );
  // A new turn, a new game or a spell that landed ends any aiming
  useEffect(() => {
    setAiming(null);
  }, [currentPlayer, gameNumber, arcane?.eventSeq]);

  const { events: fxEvents, shake, reducedMotion } = useGameFx({ board, arcane, winner, winningLine, gameNumber, currentPlayer, onTable: !simpleBoard });

  // Screen shake: restart the CSS animation on the board without remounting it
  const shakeRef = useRef(null);
  useEffect(() => {
    const el = shakeRef.current;
    if (!el || !shake) return;
    el.style.setProperty('--cc-shake', `${shake.amount}px`);
    el.classList.remove('cc-shake');
    void el.offsetWidth; // reflow, so the animation starts again
    el.classList.add('cc-shake');
  }, [shake]);

  const castNow = (card, target = null) => {
    setAiming(null);
    if (isOnlineMode) {
      castSpell(card, target);
      return;
    }
    applyLocalAction(target ? { type: 'cast', card, target } : { type: 'cast', card });
  };

  const handlePickCard = (card) => {
    if (!arcane || winner || !isYourTurn) return;
    const blocker = castBlocker(arcane, currentPlayer, card);
    if (blocker) {
      playSound('denied');
      showToast(ERRORS[blocker], 'info');
      return;
    }
    const spell = SPELLS[arcane.hands[currentPlayer][card]];
    setSelectedCube(null);
    setDisconnectedCubes([]);
    if (spell.target === 'none') {
      castNow(card);
      return;
    }
    if (getSpellTargets(board, arcane, players[currentPlayer].id, spell.id).size === 0) {
      playSound('denied');
      showToast(`No cube ${spell.name} can hit right now`, 'info');
      return;
    }
    setAiming({ card });
  };

  // Why a tapped cube isn't a legal target, in words
  const explainBadTarget = (key) => {
    const owner = board[key];
    const spell = SPELLS[aimingSpell];
    if (owner === undefined) return 'Tap a cube';
    const myId = players[currentPlayer].id;
    if (spell.target === 'enemy' && owner === myId) return ERRORS.NOT_ENEMY;
    if (spell.target === 'own' && owner !== myId) return ERRORS.NOT_YOUR_CUBE;
    if (isWarded(arcane, key)) return ERRORS.WARDED;
    if (spell.id === 'fireball') return 'Burning that cube would split the group';
    return 'That cube can’t be targeted';
  };

  // Handle drop events from drag-and-drop (movement phase only)
  const handleDrop = (draggedCubeKey, targetCellKey) => {
    if (winner) return;
    if (isOnlineMode && !isYourTurn) return;
    if (draggedCubeKey === targetCellKey) return;

    const playerId = players[currentPlayer].id;
    const { row: toRow, col: toCol } = parseCubeKey(targetCellKey);

    if (!isMovementPhase()) {
      showToast('Place all your cubes before moving them', 'info');
      return;
    }

    if (board[draggedCubeKey] !== playerId) {
      showToast("That's not your cube!", 'warning');
      return;
    }

    // Online mode: send intent to server, which validates and broadcasts
    if (isOnlineMode) {
      moveCube(draggedCubeKey, toRow, toCol);
      setSelectedCube(null);
      setDisconnectedCubes([]);
      return;
    }

    if (!canLiftCube(board, draggedCubeKey)) {
      warnStuckCube(draggedCubeKey);
      return;
    }

    moveCubeLocal(draggedCubeKey, toRow, toCol);
  };

  // Keep the ref pointing at the latest handleDrop so drag-end detection uses current state
  useEffect(() => {
    handleDropRef.current = handleDrop;
  });

  const handleCellClick = (row, col) => {
    // Online, a tap while it isn't your turn pings that square for everyone
    if (isOnlineMode && (!isYourTurn || winner)) {
      sendPing(row, col, playerSlot);
      return;
    }
    if (winner) return;

    const key = getCubeKey(row, col);
    const playerId = players[currentPlayer].id;

    // Aiming a spell: a legal cube casts it, anything else explains why not
    if (aiming && spellTargets) {
      if (spellTargets.has(key)) castNow(aiming.card, { row, col });
      else {
        playSound('denied');
        showToast(explainBadTarget(key), 'info');
      }
      return;
    }

    logger.debug('Game', 'Cell clicked in ' + (isOnlineMode ? 'online' : 'local') + ' mode', { row, col, key, selectedCube, isMovementPhase: isMovementPhase() });

    // ONLINE MODE: Send intent to server only, don't mutate local state
    if (isOnlineMode) {
      handleOnlineClick(row, col, key, playerId);
      return;
    }

    // LOCAL MODE: Run full game logic locally
    if (isMovementPhase()) {
      handleLocalMovementPhase(row, col, key, playerId);
    } else {
      handleLocalPlacementPhase(row, col, key, playerId);
    }
  };

  // Online mode: selecting a cube is local; placing and moving go to the server
  const handleOnlineClick = (row, col, key, playerId) => {
    if (isMovementPhase()) {
      if (board[key] === playerId) {
        // Clicking your own cube selects it (or deselects it). Check the lift
        // locally so the player hears about a stuck cube straight away.
        if (selectedCube === key) {
          setSelectedCube(null);
          setDisconnectedCubes([]);
        } else if (isFrozen(arcane, key)) {
          showToast(ERRORS.FROZEN, 'info');
        } else if (!canLiftCube(board, key)) {
          warnStuckCube(key);
        } else {
          setSelectedCube(key);
          setDisconnectedCubes([]);
        }
      } else if (selectedCube) {
        moveCube(selectedCube, row, col);
        setSelectedCube(null);
        setDisconnectedCubes([]);
      } else if (board[key] !== undefined) {
        showToast("That's not your cube!", 'warning');
      } else {
        showToast('Select one of your cubes to move first', 'info');
      }
    } else {
      // Placement phase - send to server
      if (board[key] !== undefined) {
        showToast('Square already occupied', 'error');
        return;
      }
      placeCube(row, col);
    }
  };

  // Local mode: the shared rules decide; this applies the result to the board state
  const applyLocalAction = (action) => {
    const result = applyAction(
      { board, players, currentPlayer, winCondition, gridSize, winner, winningLine, moves, arcane },
      { ...action, player: currentPlayer }
    );
    if (!result.ok) {
      showToast(result.error.message, result.error.code === 'BREAKS_CONNECTIVITY' ? 'error' : 'warning');
      return null;
    }
    const next = result.state;
    setBoard(next.board);
    setPlayers(next.players);
    setCurrentPlayer(next.currentPlayer);
    setWinningLine(next.winningLine);
    setMoves(next.moves);
    setArcaneState(next.arcane ?? null);
    if (next.winner) setWinner(next.winner);
    return next;
  };

  const handleLocalPlacementPhase = (row, col) => {
    applyLocalAction({ type: 'place', row, col });
  };

  // Local mode: move a cube from fromKey to (row, col)
  const moveCubeLocal = (fromKey, row, col) => {
    logger.debug('Game', 'Moving cube', { from: fromKey, to: getCubeKey(row, col) });
    const from = parseCubeKey(fromKey);
    setSelectedCube(null);
    setDisconnectedCubes([]);

    applyLocalAction({ type: 'move', from, to: { row, col } });
  };

  // Show why a cube can't be lifted, highlighting the cubes it would cut off
  const warnStuckCube = (key) => {
    if (showConnectivityHints) {
      setDisconnectedCubes(getDisconnectedCubes(board, key));
    }
    showToast('Cannot move this cube - would break connectivity!', 'error');
  };

  const handleLocalMovementPhase = (row, col, key, playerId) => {
    if (board[key] === playerId) {
      // Clicking your own cube selects it, or deselects it if already selected
      if (selectedCube === key) {
        setSelectedCube(null);
        setDisconnectedCubes([]);
      } else if (isFrozen(arcane, key)) {
        showToast(ERRORS.FROZEN, 'info');
      } else if (!canLiftCube(board, key)) {
        warnStuckCube(key);
      } else {
        setSelectedCube(key);
        setDisconnectedCubes([]);
      }
    } else if (selectedCube) {
      moveCubeLocal(selectedCube, row, col);
    } else if (board[key] !== undefined) {
      showToast("That's not your cube!", 'warning');
    } else {
      showToast('Select one of your cubes to move first', 'info');
    }
  };

  const showToast = (message, type = 'error') => {
    switch (type) {
      case 'error':
        toast.error(message);
        break;
      case 'warning':
        toast.warning(message);
        break;
      case 'success':
        toast.success(message);
        break;
      case 'info':
        toast.info(message);
        break;
      default:
        toast(message);
    }
  };

  const handleCubeHover = (key) => {
    // Send cursor position in online mode
    if (isOnlineMode && key) {
      const { row, col } = parseCubeKey(key);
      sendCursorPosition(row, col);
    }

    // Only show connectivity hints if enabled
    if (!showConnectivityHints) return;
    if (!isMovementPhase() || !isYourTurn || selectedCube || winner) return;

    // Only show disconnected cubes for current player's own cubes
    const currentPlayerId = players[currentPlayer].id;
    if (board[key] === currentPlayerId) {
      // Show which cubes would disconnect if this one is moved
      logger.debug('Game', 'Checking hover connectivity', { key, currentPlayerId, isMovementPhase: isMovementPhase(), isYourTurn, selectedCube });
      const disconnected = getDisconnectedCubes(board, key);
      logger.debug('Game', 'Disconnected cubes on hover', { key, disconnected });
      setHoveredCube(key);
      setDisconnectedCubes(disconnected);
    }
  };

  const handleCubeLeave = () => {
    if (!selectedCube) {
      setHoveredCube(null);
      setDisconnectedCubes([]);
    }
  };

  const handleRandomBoard = () => {
    // Reconstruct original cubes-per-player from current state (remaining + already placed)
    const anyPlayer = players[0];
    const cubesOnBoardPerPlayer = anyPlayer
      ? Object.values(board).filter(pid => pid === anyPlayer.id).length
      : 0;
    const cubesPerPlayerTotal = anyPlayer
      ? anyPlayer.cubesLeft + cubesOnBoardPerPlayer
      : undefined;

    const { board: newBoard, players: newPlayers } = generateRandomBoard(
      winCondition,
      players,
      cubesPerPlayerTotal,
      gridSize
    );
    setBoard(newBoard);
    setPlayers(newPlayers);
    setCurrentPlayer(0);
    setSelectedCube(null);
    setWinner(null);
    setWinningLine([]);
    setInvalidMoveMessage('');
    setMoves([]);
    if (arcane) setArcaneState({ ...arcane, statuses: {} });
    setGameStartTime(Date.now());
  };

  const handleReset = () => {
    setShowResetDialog(true);
  };

  const handleResetConfirm = () => {
    setMoves([]);

    // Local games only: online games start over with a rematch vote instead
    if (!isOnlineMode) {
      // Reset the board but stay in the game (don't go to the start screen)
      setBoard({});
      setCurrentPlayer(0);
      // Give back every cube: the ones still in hand plus the ones on the board
      setPlayers(players.map(p => ({
        ...p,
        cubesLeft: p.cubesLeft + Object.values(board).filter(id => id === p.id).length
      })));
      setSelectedCube(null);
      setWinner(null);
      setWinningLine([]);
      setInvalidMoveMessage('');
      setDisconnectedCubes([]);
      // Arcane: a fresh deck and hands
      if (arcane) setArcaneState(startTurn(createArcane(players.length, Math.floor(Math.random() * 2 ** 32)), 0));
      setGameStartTime(Date.now());
      // Note: We don't call resetGame() because that sets gameStarted=false
    }
    setShowResetDialog(false);
  };

  const handleResetCancel = () => {
    setShowResetDialog(false);
  };

  const handleReturnHome = () => {
    setShowReturnHomeDialog(true);
  };

  const handleReturnHomeConfirm = () => {
    if (isOnlineMode) {
      leaveRoom();
    }
    resetGame(); // This goes back to start screen
    setShowReturnHomeDialog(false);
  };

  const handleReturnHomeCancel = () => {
    setShowReturnHomeDialog(false);
  };

  const handleLeaveGame = () => {
    // In online mode, show custom dialog before leaving
    if (isOnlineMode) {
      setShowLeaveGameDialog(true);
    }
  };

  const handleLeaveGameConfirm = () => {
    leaveRoom();
    setShowLeaveGameDialog(false);
  };

  const handleLeaveGameCancel = () => {
    setShowLeaveGameDialog(false);
  };

  // Local games only: online, the server skips the turn when its timer runs out
  const handleTurnTimeout = () => {
    showToast(`${players[currentPlayer].name}'s turn timed out!`, 'warning');
    setSelectedCube(null);
    setDisconnectedCubes([]);
    // The rules pass the turn (and, in Arcane, tick statuses and hand out mana)
    applyLocalAction({ type: 'skip' });
  };

  // Get the dragged cube data for DragOverlay
  const getDraggedCubeColor = () => {
    if (active?.data?.current?.type !== 'cube') return null;
    // The color is in active.data.current from the Cube component
    return active.data?.current?.color;
  };

  const handleTableDrag = useCallback((key, overKey) => {
    setTableDrag(prev => (prev.key === key && prev.over === overKey ? prev : { key, over: overKey }));
  }, []);

  // The 3D table can't run here: carry on with the simple board
  const handleTableFail = useCallback((reason) => {
    toast.info(reason === 'slow'
      ? 'The 3D table is too heavy for this device, so here is the simple board. Tap 3D to try it again.'
      : 'The 3D table could not start on this device, so here is the simple board.');
    setTableDrag({ key: null, over: null });
    fallBack();
  }, [fallBack]);

  return (
    <div className="cc-table cc-table--play p-1.5 sm:p-4">
      <DragOverlay dropAnimation={null}>
        {active?.data?.current?.type === 'cube' && getDraggedCubeColor() && (
          <div
            className="rounded-lg cursor-grabbing"
            style={{
              width: cellPx,
              height: cellPx,
              backgroundColor: getDraggedCubeColor(),
              boxShadow: 'inset 0 2px 0 rgba(255, 255, 255, 0.28), inset 0 -3px 0 rgba(0, 0, 0, 0.32), 0 14px 30px -6px rgba(0, 0, 0, 0.8)',
              borderRadius: 'var(--cc-radius-cube)',
              transform: 'scale(1.1)'
            }}
          />
        )}
      </DragOverlay>
      <div className="max-w-[1800px] mx-auto">
        <header className="cc-slab px-2.5 py-2 sm:px-4 sm:py-3 mb-2 sm:mb-4">
          {/* Phones: title and buttons share the top row, players get a slim row below */}
          <div className="flex items-center justify-between flex-wrap gap-2 sm:gap-4">
            <button type="button" className="flex items-center gap-2 sm:gap-3 min-w-0 rounded-md hover:brightness-110 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" style={{ outlineColor: 'var(--cc-gold-bright)' }} onClick={handleReturnHome} title="Return to menu">
              <img src="/logo-cube.png" alt="" aria-hidden="true" className="w-9 h-9 sm:w-12 sm:h-12 flex-shrink-0" style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.7))' }} />
              <h1 className="cc-wordmark text-base sm:text-2xl truncate">
                Cube Connect
                {isOnlineMode && (
                  <span className="hidden sm:inline ml-2 text-xs font-bold tracking-widest" style={{ color: 'var(--cc-bone-soft)' }}>
                    ONLINE
                  </span>
                )}
              </h1>
            </button>

            <div className="order-last sm:order-none w-full sm:w-auto flex items-center gap-2 sm:gap-4 flex-wrap justify-center">
              <PlayerStatus
                players={players}
                currentPlayer={currentPlayer}
                isOnlineMode={isOnlineMode}
                playerSlot={playerSlot}
                playerActivity={playerActivity}
                mana={arcane?.mana}
              />

              {turnTimerEnabled && !winner && (!isOnlineMode || turnEndsAt !== null) && (
                <TurnTimer
                  isActive={true}
                  timerSeconds={turnTimerSeconds}
                  endsAt={isOnlineMode ? turnEndsAt : undefined}
                  onTimeout={isOnlineMode ? undefined : handleTurnTimeout}
                  currentPlayer={currentPlayer}
                  players={players}
                />
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-4">
              <SoundToggle />
              <BoardViewToggle view={simpleBoard ? '2d' : boardView} onChange={setBoardView} />
              <GameControls
                onReset={handleReset}
                onRandomBoard={handleRandomBoard}
                onLeaveGame={handleLeaveGame}
                debugMode={debugMode}
                isOnlineMode={isOnlineMode}
              />

              {isOnlineMode && (
                <EmotePanel
                  onSendEmote={sendEmote}
                  playerEmotes={playerEmotes}
                  players={players}
                />
              )}
            </div>
          </div>

          <GameMessages
            invalidMoveMessage={invalidMoveMessage}
            isMovementPhase={isMovementPhase()}
            selectedCube={selectedCube}
            winner={winner}
            isOnlineMode={isOnlineMode}
            isYourTurn={isYourTurn}
          />
        </header>

        {arcane && spellViewer !== null && spellViewer !== undefined && arcane.hands[spellViewer] && (
          <SpellHand
            arcane={arcane}
            viewer={spellViewer}
            players={players}
            currentPlayer={currentPlayer}
            isOnlineMode={isOnlineMode}
            winner={winner}
            aiming={aiming}
            onPick={handlePickCard}
            onCancel={() => setAiming(null)}
          />
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[1fr,340px] gap-2 sm:gap-4">
          <div ref={shakeRef} className="min-w-0">
          {!simpleBoard ? (
            <Board3DBoundary onError={() => handleTableFail('error')}>
              <Suspense
                fallback={
                  <div className="cc-slab" style={{ background: '#0b0704' }}>
                    <div className="cc-board3d"><p className="cc-board3d__wait" role="status">Setting the table…</p></div>
                  </div>
                }
              >
                <Board3D
                  view={boardView}
                  board={board}
                  selectedCube={selectedCube}
                  disconnectedCubes={disconnectedCubes}
                  winningLine={winningLine}
                  onCellClick={handleCellClick}
                  onCubeHover={handleCubeHover}
                  onCubeLeave={handleCubeLeave}
                  onDrop={handleDrop}
                  onDragChange={handleTableDrag}
                  onFail={handleTableFail}
                  players={players}
                  currentPlayer={currentPlayer}
                  playerCursors={showPlayerCursors ? playerCursors : NONE}
                  currentPlayerSlot={playerSlot}
                  playerPresence={isOnlineMode ? playerPresence : NONE}
                  pings={isOnlineMode ? pings : NO_PINGS}
                  dragEnabled={!winner && isYourTurn && isMovementPhase() && !aiming}
                  placeEnabled={!winner && isYourTurn && !isMovementPhase() && !aiming}
                  gridSize={gridSize}
                  arcane={arcane}
                  spellTargets={spellTargets}
                  spellColor={aimingSpell ? SPELL_THEME[aimingSpell].color : null}
                  reducedMotion={reducedMotion}
                />
              </Suspense>
            </Board3DBoundary>
          ) : (
            <GameBoard
              board={board}
              selectedCube={selectedCube}
              disconnectedCubes={disconnectedCubes}
              winningLine={winningLine}
              onCellClick={handleCellClick}
              onDrop={handleDrop}
              onCubeHover={handleCubeHover}
              onCubeLeave={handleCubeLeave}
              players={players}
              playerCursors={showPlayerCursors ? playerCursors : {}}
              currentPlayerSlot={playerSlot}
              currentPlayer={currentPlayer}
              activeDragCube={draggingCubeKey}
              dragEnabled={!winner && isYourTurn && isMovementPhase() && !aiming}
              onCellSizeChange={setCellPx}
              gridSize={gridSize}
              playerPresence={isOnlineMode ? playerPresence : {}}
              pings={isOnlineMode ? pings : []}
              statuses={arcane?.statuses}
              spellTargets={spellTargets}
              spellColor={aimingSpell ? SPELL_THEME[aimingSpell].color : null}
              fxEvents={fxEvents}
              reducedMotion={reducedMotion}
            />
          )}
          </div>

          <div className="space-y-3 sm:space-y-4 flex flex-col">
            <GameInfo
              winCondition={winCondition}
              gameMode={gameMode}
              gridSize={gridSize}
              gameStartTime={isOnlineMode ? startedAt : gameStartTime}
              players={players}
              currentPlayer={currentPlayer}
              debugMode={debugMode}
            />
            <div className="flex-1 min-h-[300px] flex">
              <MoveHistory moves={moves} players={players} />
            </div>
          </div>
        </div>
      </div>
      
      {/* Reset confirmation dialog overlay */}
      {showResetDialog && (
        <div className="cc-backdrop" role="dialog" aria-modal="true">
          <div className="cc-panel cc-dialog">
            <h2 className="cc-panel__title mb-3">Reset the board?</h2>
            <p className="mb-6 text-center">
              This will start a new game with the same players.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleResetCancel}
                className="cc-plaque flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleResetConfirm}
                className="cc-plaque cc-plaque--seal flex-1"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Return to menu confirmation dialog overlay */}
      {showReturnHomeDialog && (
        <div className="cc-backdrop" role="dialog" aria-modal="true">
          <div className="cc-panel cc-dialog">
            <h2 className="cc-panel__title mb-3">Return to menu?</h2>
            <p className="mb-6 text-center">
              This will end the current game.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleReturnHomeCancel}
                className="cc-plaque flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleReturnHomeConfirm}
                className="cc-plaque cc-plaque--seal flex-1"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave game confirmation dialog overlay */}
      {showLeaveGameDialog && (
        <div className="cc-backdrop" role="dialog" aria-modal="true">
          <div className="cc-panel cc-dialog">
            <h2 className="cc-panel__title mb-3">Leave the game?</h2>
            <p className="mb-6 text-center">
              Other players will see you as disconnected. You can rejoin within 2 minutes.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleLeaveGameCancel}
                className="cc-plaque flex-1"
              >
                Cancel
              </button>
              <button
                onClick={handleLeaveGameConfirm}
                className="cc-plaque cc-plaque--seal flex-1"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Game;
