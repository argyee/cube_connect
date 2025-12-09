import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useGame } from '../context/useGame';
import { DragOverlay, useDndContext } from '@dnd-kit/core';
import GameBoard from './GameBoard';
import Cube from './Cube';
import PlayerStatus from './PlayerStatus';
import GameControls from './GameControls';
import GameMessages from './GameMessages';
import MoveHistory from './MoveHistory';
import TurnTimer from './TurnTimer';
import EmotePanel from './EmotePanel';
import { getCubeKey, parseCubeKey, touchesAnyCube } from '../utils/boardUtils';
import { checkWin } from '../utils/winDetection';
import { canMoveCube, getDisconnectedCubes } from '../utils/connectivity';
import { generateRandomBoard } from '../utils/boardGeneration';
import { toast } from 'react-toastify';
import { AlertCircle } from 'lucide-react';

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
    winCondition,
    invalidMoveMessage,
    setInvalidMoveMessage,
    debugMode,
    resetGame,
    isOnlineMode,
    makeMove,
    playerSlot,
    leaveRoom,
    showConnectivityHints,
    sendCursorPosition,
    playerCursors,
    showPlayerCursors,
    turnTimerEnabled,
    turnTimerSeconds,
    sendEmote,
    playerEmotes,
    playerActivity,
    isConnected
  } = useGame();

  const [disconnectedCubes, setDisconnectedCubes] = useState([]);
  const [hoveredCube, setHoveredCube] = useState(null);
  const [moveHistory, setMoveHistory] = useState([]);
  const [wasConnected, setWasConnected] = useState(isConnected);
  const [draggingCubeKey, setDraggingCubeKey] = useState(null);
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
      if (board[draggingCubeKey]) {
        setDraggingCubeKey(null);
      }
    }
  }, [active, draggingCubeKey, board]);

  // Clear dragging state once board no longer has the cube (move completed)
  useEffect(() => {
    if (draggingCubeKey && !board[draggingCubeKey]) {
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

  const isMovementPhase = () => players[currentPlayer].cubesLeft === 0;
  const isYourTurn = !isOnlineMode || currentPlayer === playerSlot;

  // Handle drop events from drag-and-drop
  const handleDrop = useCallback((draggedCubeKey, targetCellKey) => {
    const { row: fromRow, col: fromCol } = parseCubeKey(draggedCubeKey);
    const { row: toRow, col: toCol } = parseCubeKey(targetCellKey);
    const playerId = players[currentPlayer].id;

    // Online mode: send to server
    if (isOnlineMode) {
      makeMove(toRow, toCol, draggedCubeKey);
      return;
    }

    // Local mode: validate and execute move
    const cubeBelongsToCurrentPlayer = board[draggedCubeKey] === playerId;
    if (!cubeBelongsToCurrentPlayer) {
      showToast("That's not your cube!", 'warning');
      return;
    }

    // Check if target is occupied
    if (board[targetCellKey]) {
      showToast('Cannot move to occupied square', 'error');
      return;
    }

    if (isMovementPhase()) {
      // Movement phase: validate connectivity
      const tempBoard = { ...board };
      delete tempBoard[draggedCubeKey];

      if (!touchesAnyCube(toRow, toCol, tempBoard)) {
        showToast('Must move adjacent to an existing cube', 'warning');
        return;
      }

      const newBoard = { ...board };
      delete newBoard[draggedCubeKey];
      newBoard[targetCellKey] = playerId;
      setBoard(newBoard);

      // Add to move history
      setMoveHistory(prev => [...prev, {
        playerId,
        row: toRow,
        col: toCol,
        fromRow,
        fromCol,
        type: 'move'
      }]);

      if (checkWin(toRow, toCol, playerId, newBoard, winCondition)) {
        setWinner(players[currentPlayer]);
        return;
      }

      setCurrentPlayer((currentPlayer + 1) % players.length);
      setDisconnectedCubes([]);
    } else {
      // Placement phase: just place the cube
      const newBoard = { ...board, [targetCellKey]: playerId };
      setBoard(newBoard);

      const newPlayers = [...players];
      newPlayers[currentPlayer].cubesLeft--;
      setPlayers(newPlayers);

      // Add to move history
      setMoveHistory(prev => [...prev, {
        playerId,
        row: toRow,
        col: toCol,
        type: 'place'
      }]);

      if (checkWin(toRow, toCol, playerId, newBoard, winCondition)) {
        setWinner(players[currentPlayer]);
        return;
      }

      setCurrentPlayer((currentPlayer + 1) % players.length);
    }
  }, [board, players, currentPlayer, isOnlineMode, makeMove, winCondition]);

  // Update the ref so drop detection always uses the latest handleDrop
  useEffect(() => {
    handleDropRef.current = handleDrop;
  }, [handleDrop]);

  const handleCellClick = (row, col) => {
    if (winner) return;
    if (isOnlineMode && !isYourTurn) return;

    const key = getCubeKey(row, col);
    const playerId = players[currentPlayer].id;

    // In online mode, send move to server
    if (isOnlineMode) {
      makeMove(row, col, selectedCube);
      return;
    }

    // Local game logic
    if (isMovementPhase()) {
      handleMovementPhase(row, col, key, playerId);
    } else {
      handlePlacementPhase(row, col, key, playerId);
    }
  };

  const handlePlacementPhase = (row, col, key, playerId) => {
    if (board[key]) {
      showToast('Square already occupied', 'error');
      return;
    }

    const isFirstCubeOfGame = Object.keys(board).length === 0;
    if (!isFirstCubeOfGame && !touchesAnyCube(row, col, board)) {
      showToast('Must touch an existing cube horizontally or vertically', 'warning');
      return;
    }

    const newBoard = { ...board, [key]: playerId };
    setBoard(newBoard);

    const newPlayers = [...players];
    newPlayers[currentPlayer].cubesLeft--;
    setPlayers(newPlayers);

    // Add to move history
    setMoveHistory(prev => [...prev, {
      playerId,
      row,
      col,
      type: 'place'
    }]);

    if (checkWin(row, col, playerId, newBoard, winCondition)) {
      setWinner(players[currentPlayer]);
      return;
    }

    setCurrentPlayer((currentPlayer + 1) % players.length);
  };

  const handleMovementPhase = (row, col, key, playerId) => {
    if (selectedCube) {
      if (board[key]) {
        showToast('Cannot move to occupied square', 'error');
        setSelectedCube(null);
        setDisconnectedCubes([]);
        return;
      }

      // Check if the destination is adjacent to at least one cube (after removing the selected cube)
      const tempBoard = { ...board };
      delete tempBoard[selectedCube];

      if (!touchesAnyCube(row, col, tempBoard)) {
        showToast('Must move adjacent to an existing cube', 'warning');
        setSelectedCube(null);
        setDisconnectedCubes([]);
        return;
      }

      const { row: fromRow, col: fromCol } = parseCubeKey(selectedCube);

      const newBoard = { ...board };
      delete newBoard[selectedCube];
      newBoard[key] = playerId;
      setBoard(newBoard);
      setSelectedCube(null);
      setDisconnectedCubes([]);

      // Add move to history
      setMoveHistory(prev => [...prev, {
        playerId,
        row,
        col,
        fromRow,
        fromCol,
        type: 'move'
      }]);

      if (checkWin(row, col, playerId, newBoard, winCondition)) {
        setWinner(players[currentPlayer]);
        return;
      }

      setCurrentPlayer((currentPlayer + 1) % players.length);
    } else {
      if (board[key] === playerId) {
        if (!canMoveCube(key, playerId, board)) {
          // Show disconnected cubes if hints are enabled
          if (showConnectivityHints) {
            const disconnected = getDisconnectedCubes(key, playerId, board);
            setDisconnectedCubes(disconnected);
          }
          showToast('Cannot move - would break connectivity!', 'error');
          return;
        }
        setSelectedCube(key);
        setDisconnectedCubes([]);
      } else if (board[key]) {
        showToast("That's not your cube!", 'warning');
      } else {
        showToast('Select one of your cubes to move first', 'info');
      }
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

    const playerId = players[currentPlayer].id;
    if (board[key] === playerId && !canMoveCube(key, playerId, board)) {
      // Show disconnected cubes on hover
      const disconnected = getDisconnectedCubes(key, playerId, board);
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
    const { board: newBoard, players: newPlayers } = generateRandomBoard(winCondition);
    setBoard(newBoard);
    setPlayers(newPlayers);
    setCurrentPlayer(0);
    setSelectedCube(null);
    setWinner(null);
    setInvalidMoveMessage('');
    setMoveHistory([]);
  };

  const handleReset = () => {
    if (!confirm('Reset the board? This will start a new game with the same players.')) {
      return;
    }

    setMoveHistory([]);

    if (isOnlineMode) {
      leaveRoom(); // In online mode, leaving returns to lobby
    } else {
      // Local game: Reset board but stay in game (don't go to start screen)
      setBoard({});
      setCurrentPlayer(0);
      setPlayers(players.map(p => ({ ...p, cubesLeft: p.cubesLeft || 14 }))); // Reset cubes but keep player config
      setSelectedCube(null);
      setWinner(null);
      setInvalidMoveMessage('');
      setDisconnectedCubes([]);
      // Note: We don't call resetGame() because that sets gameStarted=false
    }
  };

  const handleReturnHome = () => {
    if (confirm('Return to menu? This will end the current game.')) {
      if (isOnlineMode) {
        leaveRoom();
      }
      resetGame(); // This goes back to start screen
    }
  };

  const handleLeaveGame = () => {
    // In online mode, confirm before leaving an active game
    if (isOnlineMode) {
      if (confirm('Leave the game? Other players will see you as disconnected.')) {
        leaveRoom();
      }
    }
  };

  const handleTurnTimeout = () => {
    // Skip turn when timer runs out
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
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-2 sm:p-4">
      <DragOverlay dropAnimation={null}>
        {active?.data?.current?.type === 'cube' && getDraggedCubeColor() && (
          <div
            className="w-8 h-8 rounded-lg cursor-grabbing"
            style={{
              backgroundColor: getDraggedCubeColor(),
              boxShadow: '0 10px 30px -5px rgba(0, 0, 0, 0.4)',
              transform: 'scale(1.1)'
            }}
          />
        )}
      </DragOverlay>
      <div className="max-w-[1800px] mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-3 sm:p-4 mb-3 sm:mb-4">
          <div className="flex items-center justify-between flex-wrap gap-3 sm:gap-4">
            <h1
              className="text-xl sm:text-2xl font-bold text-slate-800 cursor-pointer hover:text-blue-600 transition-colors"
              onClick={handleReturnHome}
              title="Return to menu"
            >
              Cube Connect
              {isOnlineMode && (
                <span className="ml-2 text-sm sm:text-base font-normal text-slate-600">
                  (Online)
                </span>
              )}
            </h1>

            <div className="flex items-center gap-3 sm:gap-4 flex-wrap justify-center w-full sm:w-auto">
              <PlayerStatus
                players={players}
                currentPlayer={currentPlayer}
                isOnlineMode={isOnlineMode}
                playerSlot={playerSlot}
                playerActivity={playerActivity}
              />

              {turnTimerEnabled && !winner && (
                <TurnTimer
                  isActive={!isOnlineMode || isYourTurn}
                  timerSeconds={turnTimerSeconds}
                  onTimeout={handleTurnTimeout}
                  currentPlayer={currentPlayer}
                  players={players}
                />
              )}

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

        <div className="grid grid-cols-1 lg:grid-cols-[1fr,300px] gap-3 sm:gap-4">
          <GameBoard
            board={board}
            selectedCube={selectedCube}
            disconnectedCubes={disconnectedCubes}
            onCellClick={handleCellClick}
            onDrop={handleDrop}
            onCubeHover={handleCubeHover}
            onCubeLeave={handleCubeLeave}
            players={players}
            playerCursors={showPlayerCursors ? playerCursors : {}}
            currentPlayerSlot={playerSlot}
            currentPlayer={currentPlayer}
            activeDragCube={draggingCubeKey}
          />

          <div className="lg:h-[600px] h-[300px]">
            <MoveHistory moves={moveHistory} players={players} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Game;
