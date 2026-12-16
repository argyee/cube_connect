import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import { useDroppable } from '@dnd-kit/core';
import Cube from './Cube';
import { getCubeKey, getMoveTargets } from '@shared/rules';
import { GRID_SIZE } from '../utils/constants';
import { findPlayerById } from '../utils/playerUtils';
import { getFocusWindow, fullWindow, isWholeBoard } from '../utils/boardView';
import { orderLine } from '@shared/view/boardEvents';
import { useBoardFx } from '../board/useBoardFx';
import FxCanvas from '../fx/FxCanvas';

// Below this board-card width the whole board would not fit at full size, so it
// fits itself to the screen instead (phones, small tablets)
const COMPACT_WIDTH = 780;
const MAX_FIT_CELL = 48; // px: biggest square when fitting a cropped board
const MIN_FIT_CELL = 12;
const CELL_GAP = 2; // px between squares
const GRID_CHROME = 12; // px: 4px border + 2px padding, each side
const CARD_PADDING = 16; // px: p-2, each side
const COMPACT_LABEL = 18; // px: row label column on phones

const colLabel = (col) => String.fromCharCode(65 + col); // A, B, C, ... T

const GameBoard = ({
  board,
  selectedCube,
  disconnectedCubes = [],
  winningLine = [],
  onCellClick,
  onDrop,
  onCubeHover,
  onCubeLeave,
  players,
  playerCursors = {},
  currentPlayerSlot,
  currentPlayer,
  activeDragCube,
  dragEnabled = true,
  onCellSizeChange,
  playerPresence = {}, // other players' picked-up cube and drag square, by player id
  pings = [],
  gridSize = GRID_SIZE, // squares per side (smaller in Quick and Blitz)
  // Arcane
  statuses = {}, // { cubeKey: { frozen?, warded? } }
  spellTargets = null, // Set of cube keys the picked spell can hit, while targeting
  spellColor = null,
  fxEvents = [], // from useGameFx, for the particle layer
  reducedMotion = false
}) => {
  const [zoom, setZoom] = useState(1); // Desktop zoom: 0.5 to 2 in 0.25 steps
  const [showWhole, setShowWhole] = useState(false); // Phone: whole board instead of the cubes' area
  const [cardWidth, setCardWidth] = useState(null);
  const cardRef = useRef(null);

  // Track the card's width so the board can fit itself to it
  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    setCardWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setCardWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isCompact = cardWidth !== null && cardWidth < COMPACT_WIDTH;

  // The area around the cubes; grows during a game and never shrinks
  const previousWindowRef = useRef(null);
  const focusWindow = useMemo(
    () => getFocusWindow(board, gridSize, Object.keys(board).length ? previousWindowRef.current : null),
    [board, gridSize]
  );
  useEffect(() => {
    previousWindowRef.current = Object.keys(board).length ? focusWindow : null;
  }, [board, focusWindow]);

  const view = isCompact && !showWhole ? focusWindow : fullWindow(gridSize);
  const cropped = !isWholeBoard(view, gridSize);
  const rows = Array.from({ length: view.bottom - view.top + 1 }, (_, i) => view.top + i);
  const cols = Array.from({ length: view.right - view.left + 1 }, (_, i) => view.left + i);

  // Phones: squares sized so every shown column fits the width. Desktop: zoom.
  let cellPx;
  let labelPx;
  if (isCompact) {
    labelPx = COMPACT_LABEL;
    const room = cardWidth - CARD_PADDING * 2 - labelPx - CELL_GAP * 2 - GRID_CHROME - (cols.length - 1) * CELL_GAP;
    cellPx = Math.max(MIN_FIT_CELL, Math.min(MAX_FIT_CELL, Math.floor(room / cols.length)));
  } else {
    cellPx = 32 * zoom;
    labelPx = 28 * zoom;
  }
  const cellSize = `${cellPx}px`;
  const labelWidth = `${labelPx}px`;
  const gap = `${isCompact ? CELL_GAP * 2 : 2 * zoom}px`;
  const labelText = cellPx < 20 ? 'text-[10px]' : 'text-xs';

  useEffect(() => {
    onCellSizeChange && onCellSizeChange(cellPx);
  }, [cellPx, onCellSizeChange]);

  const winningSet = new Set(winningLine);

  // Animations for the latest place or move
  const fx = useBoardFx(board, { activeDragCube, selectedCube });
  const step = cellPx + CELL_GAP; // px from one square to the next

  // Win: the order the light sweeps along the line, and the winner's colour
  const winOrder = useMemo(() => new Map(orderLine(winningLine).map((key, i) => [key, i])), [winningLine]);
  const winColor = winningLine.length ? findPlayerById(board[winningLine[0]], players)?.color : null;

  // Other players' presence, looked up by square. All of it is in grid squares.
  const { remoteSelects, dragGhosts, pingsByKey } = useMemo(() => {
    const colorOf = (playerId) => findPlayerById(Number(playerId), players)?.color;
    const remoteSelects = {};
    const dragGhosts = {};
    for (const [playerId, presence] of Object.entries(playerPresence)) {
      if (String(playerId) === String(currentPlayerSlot)) continue;
      const color = colorOf(playerId);
      if (!color) continue;
      if (presence?.select) remoteSelects[getCubeKey(presence.select.row, presence.select.col)] = color;
      if (presence?.drag) dragGhosts[getCubeKey(presence.drag.row, presence.drag.col)] = color;
    }
    const pingsByKey = {};
    for (const ping of pings) {
      const color = colorOf(ping.playerId);
      if (!color) continue;
      const key = getCubeKey(ping.row, ping.col);
      (pingsByKey[key] ||= []).push({ id: ping.id, color });
    }
    return { remoteSelects, dragGhosts, pingsByKey };
  }, [playerPresence, pings, players, currentPlayerSlot]);

  // While a cube is picked up (dragged or selected), mark where it can go
  const movingCube = dragEnabled ? activeDragCube || selectedCube : null;
  const moveTargets = useMemo(
    () => (movingCube ? getMoveTargets(board, movingCube, gridSize) : new Set()),
    [board, movingCube, gridSize]
  );

  // Particle layer: where a square's centre is, in grid pixels
  const gridPx = {
    width: cols.length * cellPx + (cols.length - 1) * CELL_GAP + GRID_CHROME,
    height: rows.length * cellPx + (rows.length - 1) * CELL_GAP + GRID_CHROME
  };
  const pointOf = (key) => {
    const [row, col] = key.split(',').map(Number);
    if (row < view.top || row > view.bottom || col < view.left || col > view.right) return null;
    return {
      x: GRID_CHROME / 2 + (col - view.left) * step + cellPx / 2,
      y: GRID_CHROME / 2 + (row - view.top) * step + cellPx / 2
    };
  };
  const colorOf = (playerId) => findPlayerById(playerId, players)?.color;

  // Corner radii from global CSS vars
  const boardRadius = 'var(--cc-radius-board)';

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev + 0.25, 2));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev - 0.25, 0.5));
  };

  const toolbarButton = 'flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors';

  return (
    <div
      ref={cardRef}
      className={`bg-white rounded-lg shadow-lg ${isCompact ? 'p-2' : 'p-2 sm:p-4 overflow-x-auto'}`}
      style={{
        borderRadius: boardRadius,
        // Keep squares square-ish when they get small
        '--cc-radius-cell': `${Math.min(8, Math.round(cellPx / 4))}px`,
        '--cc-radius-cube': `${Math.min(10, Math.round(cellPx / 3.5))}px`
      }}
    >
      {/* Toolbar: above the board so it never covers squares */}
      <div className="flex items-center justify-between gap-2 mb-1 min-h-[2rem]">
        <div className="text-xs text-slate-500 pl-1">
          {cropped && `Showing ${colLabel(view.left)}${view.top + 1}–${colLabel(view.right)}${view.bottom + 1}`}
        </div>
        {isCompact ? (
          focusWindow && !isWholeBoard(focusWindow, gridSize) && (
            <button
              onClick={() => setShowWhole(prev => !prev)}
              className={toolbarButton}
              aria-pressed={showWhole}
            >
              {showWhole ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {showWhole ? 'Fit to cubes' : 'Whole board'}
            </button>
          )
        ) : (
          <div className="flex items-center gap-1">
            <button onClick={handleZoomOut} disabled={zoom <= 0.5} className={toolbarButton} title="Zoom out" aria-label="Zoom out">
              <ZoomOut size={16} />
            </button>
            <div className="text-xs font-medium text-slate-600 min-w-[2.5rem] text-center">
              {Math.round(zoom * 100)}%
            </div>
            <button onClick={handleZoomIn} disabled={zoom >= 2} className={toolbarButton} title="Zoom in" aria-label="Zoom in">
              <ZoomIn size={16} />
            </button>
          </div>
        )}
      </div>

      <div className="inline-block">
        {/* Column labels (top) */}
        <div className="flex" style={{ marginBottom: gap }}>
          {/* Spacer matching row label width */}
          <div className="flex-shrink-0" style={{ width: labelWidth, marginRight: gap }} />

          {/* Column labels, offset by the grid's border and padding */}
          <div className="flex" style={{ gap: `${CELL_GAP}px`, paddingLeft: `${GRID_CHROME / 2}px` }}>
            {cols.map((col) => (
              <div
                key={col}
                className={`flex-shrink-0 flex items-center justify-center font-semibold text-slate-600 ${labelText}`}
                style={{ width: cellSize, height: isCompact ? '1rem' : cellSize }}
              >
                {colLabel(col)}
              </div>
            ))}
          </div>
        </div>

        {/* Board with row labels */}
        <div className="flex">
          {/* Row labels (left), offset by the grid's border and padding */}
          <div
            className="flex flex-col flex-shrink-0"
            style={{ width: labelWidth, marginRight: gap, gap: `${CELL_GAP}px`, paddingTop: `${GRID_CHROME / 2}px` }}
          >
            {rows.map((row) => (
              <div
                key={row}
                className={`flex-shrink-0 flex items-center justify-center font-semibold text-slate-600 ${labelText}`}
                style={{ width: labelWidth, height: cellSize }}
              >
                {row + 1}
              </div>
            ))}
          </div>

          {/* Game grid, with the particle layer over it */}
          <div className="relative flex-shrink-0">
          <FxCanvas
            events={fxEvents}
            pointOf={pointOf}
            cell={cellPx}
            width={gridPx.width}
            height={gridPx.height}
            margin={Math.round(cellPx * 2)}
            colorOf={colorOf}
            reducedMotion={reducedMotion}
          />
          <div
            className="grid bg-slate-200 border-4 border-slate-300 rounded-lg flex-shrink-0"
            style={{
              gap: `${CELL_GAP}px`,
              gridTemplateColumns: `repeat(${cols.length}, ${cellSize})`,
              gridTemplateRows: `repeat(${rows.length}, ${cellSize})`,
              padding: '2px',
              borderRadius: boardRadius
            }}
          >
            {rows.map((row) =>
              cols.map((col) => (
                <BoardCell
                  key={getCubeKey(row, col)}
                  row={row}
                  col={col}
                  board={board}
                  selectedCube={selectedCube}
                  disconnectedCubes={disconnectedCubes}
                  onCellClick={onCellClick}
                  onDrop={onDrop}
                  onCubeHover={onCubeHover}
                  onCubeLeave={onCubeLeave}
                  players={players}
                  playerCursors={playerCursors}
                  currentPlayerSlot={currentPlayerSlot}
                  currentPlayer={currentPlayer}
                  activeDragCube={activeDragCube}
                  dragEnabled={dragEnabled}
                  isWinningCube={winningSet.has(getCubeKey(row, col))}
                  winIndex={winOrder.get(getCubeKey(row, col)) ?? -1}
                  winColor={winColor}
                  dimmed={winningLine.length > 0 && !winningSet.has(getCubeKey(row, col))}
                  fx={fx[getCubeKey(row, col)]}
                  step={step}
                  remoteSelectColor={remoteSelects[getCubeKey(row, col)]}
                  ghostColor={dragGhosts[getCubeKey(row, col)]}
                  cellPings={pingsByKey[getCubeKey(row, col)]}
                  isMoveTarget={moveTargets.has(getCubeKey(row, col))}
                  cellSize={cellSize}
                  status={statuses[getCubeKey(row, col)]}
                  isSpellTarget={spellTargets ? spellTargets.has(getCubeKey(row, col)) : false}
                  spellColor={spellColor}
                  targeting={Boolean(spellTargets)}
                />
              ))
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// Separate component for each board cell with drop functionality
const BoardCell = ({
  row,
  col,
  board,
  selectedCube,
  disconnectedCubes,
  onCellClick,
  onCubeHover,
  onCubeLeave,
  players,
  playerCursors,
  currentPlayerSlot,
  currentPlayer,
  activeDragCube,
  dragEnabled,
  isWinningCube,
  winIndex,
  winColor,
  dimmed,
  fx,
  step,
  remoteSelectColor,
  ghostColor,
  cellPings,
  isMoveTarget,
  cellSize,
  status,
  isSpellTarget,
  spellColor,
  targeting
}) => {
  const key = getCubeKey(row, col);
  const playerId = board[key];
  const isSelected = selectedCube === key;
  const isDisconnected = disconnectedCubes.includes(key);
  const hasCube = playerId !== undefined;
  const player = hasCube ? findPlayerById(playerId, players) : null;
  const currentPlayerId = players[currentPlayer]?.id;
  // Frozen cubes can't be picked up
  const isCurrentPlayersCube = dragEnabled && playerId === currentPlayerId && !status?.frozen;
  const isBeingDragged = activeDragCube === key;
  const showCube = hasCube && !isBeingDragged;

  const { setNodeRef, isOver } = useDroppable({
    id: key,
    data: {
      type: 'cell',
      row,
      col,
      cubeKey: key
    }
  });

  // Check if any player's cursor is on this cell
  const cursorData = Object.entries(playerCursors).find(
    ([playerId, cursor]) => cursor.row === row && cursor.col === col && playerId !== currentPlayerSlot
  );
  const hasCursor = cursorData && (Date.now() - cursorData[1].timestamp < 3000);
  const cursorPlayer = hasCursor ? findPlayerById(parseInt(cursorData[0]), players) : null;

  // The cube's entrance: drop in, glide from its old square, or settle
  const fxClass = fx ? { place: 'cc-drop', glide: 'cc-glide', settle: 'cc-settle' }[fx.kind] : '';
  const fxStyle = fx?.kind === 'glide' ? { '--cc-dx': `${fx.dCol * step}px`, '--cc-dy': `${fx.dRow * step}px` } : undefined;

  return (
    <div
      ref={setNodeRef}
      onClick={() => onCellClick(row, col)}
      onMouseEnter={() => onCubeHover && onCubeHover(key)}
      onMouseLeave={() => onCubeLeave && onCubeLeave()}
      className={`
        relative ${isBeingDragged ? '' : 'transition-colors'}
        ${isSelected ? 'ring-2 ring-yellow-400 z-10' : ''}
        ${isWinningCube ? 'z-20' : ''}
        ${dimmed && showCube ? 'cc-dim' : ''}
        ${showCube && !fx ? 'shadow-sm hover:brightness-110' : 'bg-white hover:bg-slate-50'}
        ${isOver && !hasCube ? (isMoveTarget ? 'bg-blue-200 cursor-copy' : 'bg-red-50 cursor-not-allowed') : 'cursor-pointer'}
      `}
      style={{
        width: cellSize,
        height: cellSize,
        // While the cube animates in, the square stays empty underneath it
        backgroundColor: showCube && player && !fx ? player.color : undefined,
        zIndex: fx ? 30 : undefined,
        // Squares the picked-up cube can move to
        boxShadow: isMoveTarget && !isOver ? 'inset 0 0 0 2px rgba(59, 130, 246, 0.45)' : undefined,
        opacity: isDisconnected ? 0.85 : 1,
        borderRadius: 'var(--cc-radius-cell)'
      }}
      aria-label={`Cell at ${String.fromCharCode(65 + col)}${row + 1}${hasCube ? ` with cube from ${player?.name}` : ''}${isMoveTarget ? ', can move here' : ''}`}
      role="button"
      tabIndex={0}
    >
      {/* Render cube if present; hide visually while dragging to avoid dnd-kit churn */}
      {hasCube && player && (
        // Keyed by the effect so each new place or move replays its animation
        <div key={fx ? fx.id : 'still'} className={`w-full h-full ${fxClass}`} style={fxStyle}>
          <Cube
            cubeKey={key}
            color={player.color}
            isSelected={isSelected}
            isDisconnected={isDisconnected}
            isOwnedByCurrentPlayer={isCurrentPlayersCube}
            cubeSize={cellSize}
            onDragStart={() => {}}
            style={{ opacity: isBeingDragged ? 0 : 1, transition: 'none' }}
          />
        </div>
      )}

      {/* Arcane statuses: frost and ward */}
      {showCube && status?.frozen && (
        <div className="cc-frozen" title={`Frozen for ${status.frozen} more turn${status.frozen === 1 ? '' : 's'}`}>
          <span className="cc-frozen-glyph">❄</span>
        </div>
      )}
      {showCube && status?.warded && <div className="cc-warded" title="Warded: immune to spells" />}

      {/* While a spell is being aimed: the cubes it can hit glow, the rest fade back */}
      {targeting && showCube && (
        isSpellTarget
          ? <div className="cc-spell-target" style={{ '--cc-fx-color': spellColor || '#a855f7' }} />
          : <div className="absolute inset-0 bg-white/50 pointer-events-none" style={{ borderRadius: 'var(--cc-radius-cell)' }} />
      )}

      {/* Dust puff where a placed cube lands */}
      {fx?.kind === 'place' && player && (
        <div key={`puff-${fx.id}`} className="cc-puff" style={{ '--cc-fx-color': player.color }} />
      )}

      {/* Winning line: a light sweeps along it, then it glows in the winner's colour */}
      {isWinningCube && (
        <div className="absolute inset-0 pointer-events-none" style={{ '--cc-delay': `${Math.max(winIndex, 0) * 90}ms`, '--cc-fx-color': winColor || '#22c55e' }}>
          <div className="cc-win-glow" />
          <div className="cc-win-sweep" />
        </div>
      )}

      {/* Another player picked this cube up */}
      {remoteSelectColor && hasCube && (
        <div className="cc-remote-select z-10" style={{ '--cc-fx-color': remoteSelectColor }} />
      )}

      {/* Another player is dragging a cube over this square */}
      {ghostColor && <div className="cc-ghost z-10" style={{ '--cc-fx-color': ghostColor }} />}

      {/* Pings on this square */}
      {cellPings && cellPings.map(ping => (
        <div key={ping.id} className="absolute inset-0 z-30 pointer-events-none" style={{ '--cc-fx-color': ping.color }}>
          <div className="cc-ping-dot" />
          <div className="cc-ping" />
          <div className="cc-ping cc-ping-late" />
        </div>
      ))}

      {/* Disconnected cube warning overlay */}
      {isDisconnected && (
        <>
          {/* Animated border glow */}
          <div className="absolute inset-0 rounded animate-pulse" style={{
            boxShadow: '0 0 0 3px rgba(250, 204, 21, 0.4), 0 0 12px rgba(250, 204, 21, 0.6), inset 0 0 8px rgba(250, 204, 21, 0.3)',
            border: '2px solid rgb(250, 204, 21)',
            pointerEvents: 'none'
          }} />
          {/* Warning icon */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <AlertTriangle className="w-4 h-4 text-yellow-400 drop-shadow-lg animate-pulse" strokeWidth={3} />
          </div>
        </>
      )}

      {/* Player cursor indicator */}
      {hasCursor && cursorPlayer && (
        <div className="absolute -top-6 left-1/2 transform -translate-x-1/2 z-20 pointer-events-none">
          <div className="flex flex-col items-center">
            {/* Cursor arrow */}
            <div
              className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-l-transparent border-r-transparent"
              style={{ borderTopColor: cursorPlayer.color }}
            />
            {/* Player name label */}
            <div
              className="text-[8px] sm:text-[10px] font-semibold whitespace-nowrap px-1 rounded shadow-md"
              style={{
                backgroundColor: cursorPlayer.color,
                color: '#fff'
              }}
            >
              {cursorPlayer.name}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GameBoard;
