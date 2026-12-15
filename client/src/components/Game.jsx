import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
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
import { applyAction, canLiftCube, getDisconnectedCubes, getCubeKey, parseCubeKey } from '@shared/rules';
import { generateRandomBoard } from '../utils/boardGeneration';
import logger from '../utils/logger';
import { toast } from 'react-toastify';

// Only players who switch to 3D download it
const Board3D = lazy(loadBoard3D);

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
    clearPresence
  } = useGame();

  const [disconnectedCubes, setDisconnectedCubes] = useState([]);
  const [boardView, setBoardView] = useBoardView(); // '2d' or '3d', this player's choice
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
  const heldCube = draggingCubeKey || selectedCube;
  useEffect(() => {
    if (!isOnlineMode) return;
    sendPresence('select', heldCube ? parseCubeKey(heldCube) : null);
  }, [isOnlineMode, heldCube, sendPresence]);

  // While dragging, share the square the cube is over so others see a ghost there
  const dragOverKey = active?.data?.current?.type === 'cube' && over?.data?.current?.type === 'cell' ? over.id : null;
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
      { board, players, currentPlayer, winCondition, gridSize, winner, winningLine, moves },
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
    setCurrentPlayer((currentPlayer + 1) % players.length);
  };

  // Get the dragged cube data for DragOverlay
  const getDraggedCubeColor = () => {
    if (active?.data?.current?.type !== 'cube') return null;
    // The color is in active.data.current from the Cube component
    return active.data?.current?.color;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-1.5 sm:p-4">
      <DragOverlay dropAnimation={null}>
        {active?.data?.current?.type === 'cube' && getDraggedCubeColor() && (
          <div
            className="rounded-lg cursor-grabbing"
            style={{
              width: cellPx,
              height: cellPx,
              backgroundColor: getDraggedCubeColor(),
              boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.4)',
              transform: 'scale(1.1)'
            }}
          />
        )}
      </DragOverlay>
      <div className="max-w-[1800px] mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-2 sm:p-4 mb-2 sm:mb-4">
          {/* Phones: title and buttons share the top row, players get a slim row below */}
          <div className="flex items-center justify-between flex-wrap gap-2 sm:gap-4">
            <div className="flex items-center gap-1 sm:gap-2 cursor-pointer hover:opacity-80 transition-opacity min-w-0" onClick={handleReturnHome} title="Return to menu">
              <img src="/favicon.png" alt="Cube Connect" className="w-9 h-9 sm:w-16 sm:h-16 -mr-1 sm:-mr-3 flex-shrink-0" />
              <h1 className="text-base sm:text-2xl font-bold text-slate-800 truncate">
                Cube Connect
                {isOnlineMode && (
                  <span className="hidden sm:inline ml-2 text-sm sm:text-base font-normal text-slate-600">
                    (Multiplayer)
                  </span>
                )}
              </h1>
            </div>

            <div className="order-last sm:order-none w-full sm:w-auto flex items-center gap-2 sm:gap-4 flex-wrap justify-center">
              <PlayerStatus
                players={players}
                currentPlayer={currentPlayer}
                isOnlineMode={isOnlineMode}
                playerSlot={playerSlot}
                playerActivity={playerActivity}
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
              <BoardViewToggle view={boardView} onChange={setBoardView} />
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
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr,340px] gap-2 sm:gap-4">
          {boardView === '3d' ? (
            <Board3DBoundary
              onError={() => {
                toast.error('The 3D board could not start on this device, so it is back to 2D.');
                setBoardView('2d');
              }}
            >
              <Suspense
                fallback={
                  <div className="bg-slate-700 rounded-lg shadow-lg flex items-center justify-center text-slate-200 text-sm" style={{ height: 'clamp(340px, min(72svh, 130vw), 860px)' }}>
                    Loading the 3D board…
                  </div>
                }
              >
                <Board3D
                  board={board}
                  selectedCube={selectedCube}
                  disconnectedCubes={disconnectedCubes}
                  winningLine={winningLine}
                  onCellClick={handleCellClick}
                  onCubeHover={handleCubeHover}
                  onCubeLeave={handleCubeLeave}
                  players={players}
                  playerCursors={showPlayerCursors ? playerCursors : {}}
                  currentPlayerSlot={playerSlot}
                  dragEnabled={!winner && isYourTurn && isMovementPhase()}
                  gridSize={gridSize}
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
              dragEnabled={!winner && isYourTurn && isMovementPhase()}
              onCellSizeChange={setCellPx}
              gridSize={gridSize}
              playerPresence={isOnlineMode ? playerPresence : {}}
              pings={isOnlineMode ? pings : []}
            />
          )}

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
            <div className="bg-white rounded-lg shadow-lg p-3 sm:p-4 flex-1 overflow-auto min-h-[300px]">
              <h3 className="font-bold text-slate-800 mb-3">Move History</h3>
              <MoveHistory moves={moves} players={players} />
            </div>
          </div>
        </div>
      </div>
      
      {/* Reset confirmation dialog overlay */}
      {showResetDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl p-6 max-w-md w-full">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Reset the board?</h2>
            <p className="text-slate-600 mb-6">
              This will start a new game with the same players.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleResetCancel}
                className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleResetConfirm}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Return to menu confirmation dialog overlay */}
      {showReturnHomeDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl p-6 max-w-md w-full">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Return to menu?</h2>
            <p className="text-slate-600 mb-6">
              This will end the current game.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleReturnHomeCancel}
                className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleReturnHomeConfirm}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave game confirmation dialog overlay */}
      {showLeaveGameDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl p-6 max-w-md w-full">
            <h2 className="text-xl font-bold text-slate-800 mb-4">Leave the game?</h2>
            <p className="text-slate-600 mb-6">
              Other players will see you as disconnected. You can rejoin within 2 minutes.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleLeaveGameCancel}
                className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold py-2 px-4 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleLeaveGameConfirm}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors"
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
