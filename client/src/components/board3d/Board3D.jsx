import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, ZoomIn } from 'lucide-react';
import { canLiftCube, getCubeKey, getMoveTargets, parseCubeKey, touchesAnyCube } from '@shared/rules';
import { GRID_SIZE } from '../../utils/constants';
import { findPlayerById, formatPosition } from '../../utils/playerUtils';
import logger from '../../utils/logger';
import { createTable } from './table.js';
import { followGame } from './followGame.js';
import { lookIndex } from './emblems.js';

// The board on its candlelit table. It takes the same props as the simple
// GameBoard and reports clicks, hovers and drags as grid squares, so the game
// logic, the server and other players' live cursors don't care which is shown.
// 2D and 3D are two views of the one table: 2D looks straight down through a
// long lens, so squares are square and nothing hides behind a cube.
//
// Input: tap a square to place; tap your cube, then a square, to move, or drag
// the cube there. Dragging anywhere else turns the table (3D) or slides it
// (2D); pinch or scroll zooms. Arrow keys and Enter work too.

const SLOP = { mouse: 5, touch: 10, pen: 8 }; // px a press may wander and still be a tap
const CURSOR_TTL = 3000; // ms, same as the simple board
const MAX_LOST = 3; // graphics resets before giving up on 3D

const isPhone = () => window.matchMedia('(pointer: coarse)').matches || Math.min(window.innerWidth, window.innerHeight) < 500;
const FONTS = ['700 40px Cinzel', '800 40px Alegreya'];

const Board3D = (props) => {
  const {
    view = '3d',
    board,
    selectedCube,
    disconnectedCubes = [],
    winningLine = [],
    players,
    playerCursors = {},
    currentPlayerSlot,
    playerPresence = {},
    pings = [],
    dragEnabled = true,
    placeEnabled = false,
    gridSize = GRID_SIZE,
    arcane = null,
    spellTargets = null,
    spellColor = null,
    reducedMotion = false
  } = props;

  const holder = useRef(null);
  const labels = useRef(null);
  const [table, setTable] = useState(null);
  const [life, setLife] = useState(0); // goes up when the graphics are lost and the table is laid again
  const [closeUp, setCloseUp] = useState(false);
  const [moved, setMoved] = useState(false); // the player has turned or zoomed the table themselves
  const [dragKey, setDragKey] = useState(null); // your cube being carried
  const [spot, setSpot] = useState(null); // the square the arrow keys are on

  // Pointer handlers live as long as the table, so they read the latest props here
  const latest = useRef(null);
  const camera = view === '2d' ? 'flat' : closeUp ? 'low' : 'table';

  const movingCube = dragEnabled ? dragKey || selectedCube : null;
  const moveTargets = useMemo(
    () => (movingCube && board[movingCube] !== undefined ? getMoveTargets(board, movingCube, gridSize) : new Set()),
    [board, movingCube, gridSize]
  );
  const placeTargets = useMemo(() => {
    const free = new Set();
    if (!placeEnabled || !Object.keys(board).length) return free;
    for (let row = 0; row < gridSize; row++) {
      for (let col = 0; col < gridSize; col++) {
        const key = getCubeKey(row, col);
        if (board[key] === undefined && touchesAnyCube(row, col, board)) free.add(key);
      }
    }
    return free;
  }, [board, placeEnabled, gridSize]);

  latest.current = { ...props, board, players, gridSize, arcane, selectedCube, dragEnabled, placeEnabled, spellTargets, moveTargets, placeTargets, camera, moved };

  /* ---------- the table itself ---------- */

  useEffect(() => {
    let off = false;
    let made = null;
    const box = holder.current;
    const canvas = document.createElement('canvas');
    canvas.className = 'absolute inset-0 w-full h-full block outline-none';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Game board. Arrow keys move between squares, Enter places or picks up a cube.');
    box.appendChild(canvas);

    // Phones drop a page's graphics when memory runs low: lay the table again once it's looked at
    const again = () => {
      if (off || document.hidden) return;
      if (life + 1 >= MAX_LOST) latest.current.onFail?.('lost');
      else setLife(life + 1);
    };
    const onLost = (e) => {
      e.preventDefault();
      logger.warn('Board3D', 'The graphics were reset');
      if (document.hidden) document.addEventListener('visibilitychange', again);
      else again();
    };
    canvas.addEventListener('webglcontextlost', onLost);

    const fonts = Promise.race([
      Promise.all(FONTS.map((f) => document.fonts.load(f))),
      new Promise((done) => setTimeout(done, 2000))
    ]).catch(() => {});
    fonts.then(() => new Promise((done) => setTimeout(done, 30))).then(() => {
      if (off) return;
      made = createTable(canvas, {
        lite: isPhone(),
        bold: isPhone() || box.clientHeight < 760,
        still: reducedMotion,
        onStruggle: () => latest.current.onFail?.('slow'),
        onDraw: () => placeLabels(made, labels.current)
      });
      if (import.meta.env.DEV) window.__table = made;
      setTable(made);
    }).catch((error) => {
      if (off) return;
      logger.error('Board3D', 'The table could not be drawn', error);
      latest.current.onFail?.('error');
    });

    return () => {
      off = true;
      document.removeEventListener('visibilitychange', again);
      canvas.removeEventListener('webglcontextlost', onLost);
      made?.dispose();
      canvas.remove();
      setTable(null);
    };
  }, [life, reducedMotion]);

  /* ---------- the game on it ---------- */

  const follow = useMemo(() => (table ? followGame(table) : null), [table]);
  const state = useRef(null);
  state.current = { board, players, gridSize, arcane, statuses: arcane?.statuses ?? {}, selected: selectedCube ?? null, winningLine };
  if (import.meta.env.DEV) window.__game = state.current;
  const opened = useRef(false);

  // Leaves the title bar's height free on a phone; elsewhere the buttons sit beside the board
  const setInsets = () => {
    const { clientWidth: w, clientHeight: h } = holder.current;
    table.setInset({ top: w / h < 0.95 ? 44 / h : 0.015, bottom: 0.015 });
  };

  useEffect(() => {
    if (!table) return;
    const change = follow(state.current);
    const { camera: to, moved: own } = latest.current;
    if (change === 'built') {
      setInsets();
      // a new game starts with a sweep over the table; anything else opens where it should be
      if (!opened.current && to === 'table' && !Object.keys(board).length && !reducedMotion) table.opening();
      else table.fly(to, 0);
      opened.current = true;
    } else if (change === 'redrawn') {
      setMoved(false);
      table.fly(to, 700);
    } else if (change === 'moved' && !own && to !== 'low' && holder.current.clientWidth < holder.current.clientHeight) {
      // On a phone the camera frames the cubes. It stays put until they near the
      // edge, so squares don't slide away under a finger after every turn.
      const { clientWidth: w, clientHeight: h } = holder.current;
      const tight = Object.keys(board).some((key) => {
        const { x, y, size } = table.locate(key);
        const room = size * 1.8;
        return x < room || y < room || x > w - room || y > h - room;
      });
      if (tight) table.fly(to, 700);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, follow, board, players, gridSize, arcane, selectedCube, winningLine]);

  // Changing view, or Recenter, flies the camera there
  const lastCamera = useRef(camera);
  useEffect(() => {
    if (!table || lastCamera.current === camera) return;
    lastCamera.current = camera;
    setMoved(false);
    table.fly(camera);
  }, [table, camera]);

  useEffect(() => {
    if (!table) return undefined;
    let size = `${holder.current.clientWidth}x${holder.current.clientHeight}`;
    let timer;
    const resized = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const box = holder.current;
        const now = box && `${box.clientWidth}x${box.clientHeight}`;
        if (!box || now === size || !box.clientWidth) return;
        size = now;
        // the trays move when the board turns from wide to tall
        if (table.resize()) follow(state.current, { rebuild: true });
        setInsets();
        if (!latest.current.moved) table.fly(latest.current.camera, 0);
      }, 80);
    });
    resized.observe(holder.current);
    const seen = new IntersectionObserver(([e]) => table.setPaused(!e.isIntersecting));
    seen.observe(holder.current);
    return () => {
      clearTimeout(timer);
      resized.disconnect();
      seen.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, follow]);

  /* ---------- marks ---------- */

  useEffect(() => {
    if (!table) return;
    if (spellTargets) table.setMarks({ aim: [...spellTargets], color: spellColor || '#a855f7' });
    else if (moveTargets.size) table.setMarks({ rings: [...moveTargets] });
    else table.setMarks({ dots: [...placeTargets] });
    table.setGhost(null);
  }, [table, spellTargets, spellColor, moveTargets, placeTargets, board]);

  useEffect(() => {
    table?.setWarning(disconnectedCubes.filter((key) => board[key] !== undefined));
  }, [table, disconnectedCubes, board]);

  // What other players hold and drag, in their colour
  useEffect(() => {
    if (!table) return;
    const holding = [];
    const dragging = [];
    for (const [id, presence] of Object.entries(playerPresence)) {
      const color = findPlayerById(Number(id), players)?.color;
      if (!color || String(id) === String(currentPlayerSlot)) continue;
      const held = presence?.select && getCubeKey(presence.select.row, presence.select.col);
      if (held && board[held] !== undefined) holding.push({ key: held, color });
      if (presence?.drag) dragging.push({ key: getCubeKey(presence.drag.row, presence.drag.col), color });
    }
    table.setPeers(holding, dragging);
  }, [table, playerPresence, players, currentPlayerSlot, board]);

  const pinged = useRef(new Set());
  useEffect(() => {
    if (!table) return;
    const fresh = new Set(pings.map((p) => p.id));
    for (const ping of pings) {
      const color = findPlayerById(Number(ping.playerId), players)?.color;
      if (color && !pinged.current.has(ping.id)) table.ping(getCubeKey(ping.row, ping.col), color);
    }
    pinged.current = fresh;
  }, [table, pings, players]);

  // Other players' cursors fade after a few seconds without news: re-render to drop them
  const [, setTick] = useState(0);
  const hasCursors = Object.keys(playerCursors).length > 0;
  useEffect(() => {
    if (!hasCursors) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [hasCursors]);
  const now = Date.now();
  const cursors = Object.entries(playerCursors)
    .filter(([id, c]) => String(id) !== String(currentPlayerSlot) && now - c.timestamp < CURSOR_TTL)
    .map(([id, c]) => ({ id, key: getCubeKey(c.row, c.col), player: findPlayerById(parseInt(id, 10), players) }))
    .filter((c) => c.player);
  useEffect(() => {
    if (table) placeLabels(table, labels.current);
  });

  /* ---------- pointers and keys ---------- */

  useEffect(() => {
    if (!table) return undefined;
    const box = holder.current;
    const canvas = box.querySelector('canvas');
    let press = null; // { id, x, y, slop, key, own, mode: 'tap' | 'carry' | 'camera' | 'spent' }
    let hover = null;
    let over = null;
    const me = () => latest.current.players[latest.current.currentPlayer]?.id;
    const lookOf = () => latest.current.currentPlayer;
    const click = (key) => {
      const { row, col } = parseCubeKey(key);
      latest.current.onCellClick(row, col);
    };
    const hoverTo = (key) => {
      if (key === hover) return;
      if (hover) latest.current.onCubeLeave?.();
      hover = key;
      if (key) latest.current.onCubeHover?.(key);
    };
    const showGhost = (key) => {
      const g = latest.current;
      const legal = key && (g.moveTargets.has(key) || g.placeTargets.has(key) || (g.placeEnabled && !Object.keys(g.board).length));
      table.setGhost(legal ? key : null, legal ? ghostLook(g.players, lookOf()) : 0);
      return legal;
    };
    const canPickUp = (key) => {
      const g = latest.current;
      return Boolean(key) && g.dragEnabled && g.board[key] === me();
    };
    /** Your own cube that has to stay where it is: it rattles, and the game says why. */
    const isStuck = (key) => latest.current.arcane?.statuses[key]?.frozen || !canLiftCube(latest.current.board, key);

    const tap = (key, touch) => {
      if (touch) {
        hover = null; // a finger has no hover, but it does tell others where you are looking
        latest.current.onCubeLeave?.();
        latest.current.onCubeHover?.(key);
      }
      if (canPickUp(key) && isStuck(key)) table.refuse(key);
      table.setGhost(null);
      click(key);
    };
    const drop = (to) => {
      const from = press.key;
      const legal = to && to !== from && latest.current.moveTargets.has(to);
      table.setGhost(null);
      table.letGo(legal ? to : null);
      setDragKey(null);
      latest.current.onDragChange?.(null, null);
      if (to && to !== from) latest.current.onDrop?.(from, to);
    };

    const down = (e) => {
      setSpot(null);
      table.setCursor(null);
      if (press) {
        // a second finger is a pinch: never a tap, and it takes over from a cube not yet lifted
        if (press.mode === 'tap') press.mode = 'camera';
        return;
      }
      if (e.button > 0) return;
      const key = table.pick(e.clientX, e.clientY);
      const own = canPickUp(key);
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, slop: SLOP[e.pointerType] ?? 8, key, own, mode: 'tap' };
      if (own) {
        table.setGrabbing(true); // this runs before the camera hears about the press
        canvas.setPointerCapture?.(e.pointerId);
      }
    };
    const move = (e) => {
      if (!press) {
        if (e.pointerType !== 'mouse' || e.buttons) return;
        const key = table.pick(e.clientX, e.clientY);
        hoverTo(key);
        const g = latest.current;
        const useful = showGhost(key) || (key && g.spellTargets?.has(key));
        canvas.style.cursor = !g.spellTargets && canPickUp(key) ? 'grab' : useful ? 'pointer' : '';
        return;
      }
      if (e.pointerId !== press.id) return;
      if (press.mode === 'tap' && Math.hypot(e.clientX - press.x, e.clientY - press.y) > press.slop) {
        if (!press.own) press.mode = 'camera';
        else if (isStuck(press.key)) {
          press.mode = 'spent';
          tap(press.key, e.pointerType !== 'mouse');
        } else {
          press.mode = 'carry';
          over = null;
          table.grab(press.key);
          setDragKey(press.key);
          latest.current.onDragChange?.(press.key, null);
          canvas.style.cursor = 'grabbing';
        }
      }
      if (press.mode === 'carry') {
        // the cube left the board under your hand (a turn timer ran out, or it burned)
        if (!canPickUp(press.key)) return cancel(e);
        const to = table.carry(e.clientX, e.clientY);
        if (to === over) return;
        over = to;
        showGhost(to);
        latest.current.onDragChange?.(press.key, to);
      }
    };
    const up = (e) => {
      if (!press || e.pointerId !== press.id) return;
      if (press.mode === 'tap' && press.key) tap(press.key, e.pointerType !== 'mouse');
      else if (press.mode === 'carry') drop(table.carry(e.clientX, e.clientY));
      else if (press.mode === 'camera') setMoved(true);
      press = null;
      table.setGrabbing(false);
      canvas.style.cursor = '';
    };
    const cancel = (e) => {
      if (!press || e.pointerId !== press.id) return;
      if (press.mode === 'carry') drop(null);
      press = null;
      table.setGrabbing(false);
      canvas.style.cursor = '';
    };
    const leave = () => {
      if (press) return;
      hoverTo(null);
      table.setGhost(null);
    };
    const wheel = () => setMoved(true);
    const lift = () => {
      setSpot(null);
      table.setCursor(null);
    };
    let at = null;
    const keydown = (e) => {
      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      const g = latest.current;
      if (step) {
        const lim = (v) => Math.min(g.gridSize - 1, Math.max(0, v));
        const from = at ? parseCubeKey(at) : { row: g.gridSize / 2 - step[0], col: g.gridSize / 2 - step[1] };
        at = getCubeKey(lim(from.row + step[0]), lim(from.col + step[1]));
        table.setCursor(at);
        setSpot(at);
        hoverTo(at);
      } else if ((e.key === 'Enter' || e.key === ' ') && at) tap(at, false);
      else if (e.key === 'Escape' && g.selectedCube) click(g.selectedCube);
      else return;
      e.preventDefault();
    };

    box.addEventListener('pointerdown', down, true);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: true });
    canvas.addEventListener('keydown', keydown);
    canvas.addEventListener('blur', lift);
    return () => {
      box.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('keydown', keydown);
      canvas.removeEventListener('blur', lift);
      setDragKey(null);
      latest.current.onDragChange?.(null, null);
    };
  }, [table]);

  const recenter = () => {
    setMoved(false);
    table?.fly(camera, 700);
  };

  return (
    <div className="cc-slab overflow-hidden" style={{ borderRadius: 'var(--cc-radius-board)', background: '#0b0704' }}>
      <div ref={holder} className="cc-board3d" data-ready={table ? 'true' : undefined}>
        {!table && <p className="cc-board3d__wait" role="status">Setting the table…</p>}
      </div>
      <div ref={labels} className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {cursors.map((c) => (
          <div key={c.id} data-square={c.key} className="cc-peer" style={{ '--pc': c.player.color }}>{c.player.name}</div>
        ))}
      </div>
      <div className="absolute top-2 left-2 right-2 z-10 flex justify-end gap-1.5 pointer-events-none">
        {view === '3d' && (
          <button type="button" className="cc-tool cc-tool--sm pointer-events-auto" aria-pressed={closeUp} onClick={() => setCloseUp((on) => !on)} title="Sit down close to the cubes">
            <ZoomIn size={14} aria-hidden="true" />
            Close-up
          </button>
        )}
        {moved && (
          <button type="button" className="cc-tool cc-tool--sm pointer-events-auto" onClick={recenter} title="Bring the board back into view">
            <LocateFixed size={14} aria-hidden="true" />
            Recenter
          </button>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{spot && describe(spot, latest.current)}</p>
    </div>
  );
};

const ghostLook = (players, index) => lookIndex(players[index]?.color, index);

/** A square in words, for screen readers. */
const describe = (key, { board, players, arcane, moveTargets, placeTargets, spellTargets }) => {
  const { row, col } = parseCubeKey(key);
  const owner = findPlayerById(board[key], players);
  const status = arcane?.statuses[key];
  return [
    formatPosition(row, col),
    owner ? `${owner.name}'s cube` : 'empty',
    status?.frozen && 'frozen',
    status?.warded && 'warded',
    spellTargets?.has(key) && 'the spell can hit it',
    moveTargets.has(key) && 'you can move here',
    placeTargets.has(key) && 'you can place here'
  ].filter(Boolean).join(', ');
};

/** Keeps other players' name tags above their squares as the camera moves. */
const placeLabels = (table, layer) => {
  if (!table || !layer) return;
  for (const el of layer.children) {
    const { x, y, size } = table.locate(el.dataset.square);
    el.style.transform = `translate(${x}px, ${y - size * 0.5}px) translate(-50%, -100%)`;
  }
};

export default Board3D;
