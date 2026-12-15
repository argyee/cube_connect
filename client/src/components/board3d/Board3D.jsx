import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LocateFixed } from 'lucide-react';
import { getCubeKey, parseCubeKey, getMoveTargets } from '@shared/rules';
import { GRID_SIZE } from '../../utils/constants';
import { findPlayerById } from '../../utils/playerUtils';
import { getFocusWindow } from '../../utils/boardView';
import {
  CUBE_SIZE,
  REST_Y,
  LIFT_Y,
  cellToWorld,
  worldToCell,
  makeBoardTexture,
  makeLabelTexture,
  sharedGeometries
} from './scene';

// The board in 3D. It draws the same props as the 2D GameBoard and reports
// clicks and hovers as grid squares (row, col), so the game logic, the server
// and other players' live cursors work the same whichever view a player picks.
//
// Input: tap or click a square to place; tap your cube, then a square, to
// move. Drag to tilt and turn the camera, pinch or scroll to zoom, two-finger
// drag (or right-drag) to pan. A press that moves further than CLICK_SLOP is
// a camera gesture, not a tap.

const CLICK_SLOP = 10; // px
const CURSOR_TTL = 3000; // ms, same as the 2D board

// Squares per side, for everything inside the canvas (smaller in Quick and Blitz)
const GridSizeContext = createContext(GRID_SIZE);

const Board3D = ({
  board,
  selectedCube,
  disconnectedCubes = [],
  winningLine = [],
  onCellClick,
  onCubeHover,
  onCubeLeave,
  players,
  playerCursors = {},
  currentPlayerSlot,
  dragEnabled = true,
  gridSize = GRID_SIZE
}) => {
  const [recenterToken, setRecenterToken] = useState(0);

  // Squares the selected cube can move to
  const movingCube = dragEnabled ? selectedCube : null;
  const moveTargets = useMemo(
    () => (movingCube ? getMoveTargets(board, movingCube, gridSize) : new Set()),
    [board, movingCube, gridSize]
  );

  // Frame the area around the cubes, like the phone view of the 2D board
  const focusWindow = useMemo(() => getFocusWindow(board, gridSize), [board, gridSize]);
  const focusRef = useRef(focusWindow);
  focusRef.current = focusWindow;

  // Cursors fade after a few seconds without updates: re-render to drop them
  const [, setTick] = useState(0);
  const hasCursors = Object.keys(playerCursors).length > 0;
  useEffect(() => {
    if (!hasCursors) return;
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, [hasCursors]);

  const now = Date.now();
  const cursors = Object.entries(playerCursors)
    .filter(([id, c]) => String(id) !== String(currentPlayerSlot) && now - c.timestamp < CURSOR_TTL)
    .map(([id, c]) => ({ id, ...c, player: findPlayerById(parseInt(id, 10), players) }))
    .filter(c => c.player);

  return (
    <div
      className="relative rounded-lg shadow-lg overflow-hidden bg-gradient-to-b from-slate-600 via-slate-700 to-slate-900"
      style={{ borderRadius: 'var(--cc-radius-board)' }}
    >
      <div className="absolute top-2 left-2 right-2 z-10 flex items-start justify-between gap-2 pointer-events-none">
        <div className="text-[11px] leading-tight text-slate-200/80 bg-slate-900/40 rounded-md px-2 py-1">
          <span className="hidden sm:inline">Drag to tilt · scroll to zoom · right-drag to pan</span>
          <span className="sm:hidden">Drag to tilt · pinch to zoom</span>
        </div>
        <button
          type="button"
          onClick={() => setRecenterToken(t => t + 1)}
          className="pointer-events-auto flex items-center gap-1.5 px-2 py-1.5 rounded-md text-xs font-medium bg-white/90 text-slate-700 hover:bg-white shadow"
          title="Recenter the camera on the cubes"
        >
          <LocateFixed size={14} />
          Recenter
        </button>
      </div>

      <div style={{ height: 'clamp(340px, min(72svh, 130vw), 860px)' }}>
        <Canvas
          frameloop="demand"
          shadows
          dpr={[1, 2]}
          camera={{ fov: 40, near: 0.1, far: 200, position: [0, 16, 14] }}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          aria-label="Game board in 3D"
        >
          <GridSizeContext.Provider value={gridSize}>
          <Scene
            board={board}
            players={players}
            selectedCube={selectedCube}
            disconnectedCubes={disconnectedCubes}
            winningLine={winningLine}
            moveTargets={moveTargets}
            cursors={cursors}
            onCellClick={onCellClick}
            onCubeHover={onCubeHover}
            onCubeLeave={onCubeLeave}
          />
          <CameraRig focusRef={focusRef} recenterToken={recenterToken} />
          </GridSizeContext.Provider>
        </Canvas>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Camera: orbit controls limited to a tilt above the board, plus a smooth fly
// to frame the cubes on first show and on "Recenter".

const MIN_POLAR = 0.12;
const MAX_POLAR = 1.2; // ~69° from straight down, so the board never goes edge-on
const VIEW_POLAR = 0.72; // the default tilt

const CameraRig = ({ focusRef, recenterToken }) => {
  const { camera, gl, invalidate, size } = useThree();
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl]);
  const flight = useRef(null);
  const gridSize = useContext(GridSizeContext);

  useEffect(() => {
    const half = gridSize / 2;
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.minPolarAngle = MIN_POLAR;
    controls.maxPolarAngle = MAX_POLAR;
    controls.minDistance = 5;
    controls.maxDistance = 45;
    controls.screenSpacePanning = false; // pan along the table, not the screen
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    const onChange = () => {
      // Keep the camera looking at the board
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -half, half);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -half, half);
      controls.target.y = 0;
      invalidate();
    };
    const onStart = () => { flight.current = null; }; // the player takes over
    controls.addEventListener('change', onChange);
    controls.addEventListener('start', onStart);
    return () => {
      controls.removeEventListener('change', onChange);
      controls.removeEventListener('start', onStart);
      controls.dispose();
    };
  }, [controls, invalidate, gridSize]);

  // Fly to frame the cubes on mount and whenever Recenter is pressed
  const aspect = size.width / Math.max(1, size.height);
  const firstFrame = useRef(true);
  useEffect(() => {
    const win = focusRef.current;
    const [cx, cz] = cellToWorld((win.top + win.bottom) / 2, (win.left + win.right) / 2, gridSize);
    const spanW = win.right - win.left + 2;
    const spanH = win.bottom - win.top + 2;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    // Distance that fits the window across and (foreshortened by the tilt) down
    const fitW = (spanW / 2) / Math.tan(hFov / 2);
    const fitH = (spanH * Math.cos(VIEW_POLAR) / 2 + CUBE_SIZE) / Math.tan(vFov / 2);
    const dist = THREE.MathUtils.clamp(Math.max(fitW, fitH) * 1.4, controls.minDistance, controls.maxDistance);
    const target = new THREE.Vector3(cx, 0, cz);
    const position = new THREE.Vector3(
      cx,
      dist * Math.cos(VIEW_POLAR),
      cz + dist * Math.sin(VIEW_POLAR)
    );
    if (firstFrame.current) {
      firstFrame.current = false;
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
    } else {
      flight.current = { target, position };
    }
    invalidate();
    // aspect is left out on purpose: resizing shouldn't yank the camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterToken, camera, controls, focusRef, invalidate]);

  useFrame((_, delta) => {
    const f = flight.current;
    if (f) {
      const k = 1 - Math.exp(-Math.min(delta, 0.05) * 7);
      camera.position.lerp(f.position, k);
      controls.target.lerp(f.target, k);
      if (camera.position.distanceTo(f.position) < 0.01 && controls.target.distanceTo(f.target) < 0.01) {
        flight.current = null;
      }
      invalidate();
    }
    controls.update();
  });

  return null;
};

// ---------------------------------------------------------------------------
// Scene: board, highlights, cubes and other players' cursors

const Scene = ({
  board,
  players,
  selectedCube,
  disconnectedCubes,
  winningLine,
  moveTargets,
  cursors,
  onCellClick,
  onCubeHover,
  onCubeLeave
}) => {
  const { gl } = useThree();
  const [hoverKey, setHoverKey] = useState(null);
  const reportedKey = useRef(null); // last square sent to onCubeHover
  const gridSize = useContext(GridSizeContext);
  const boardTexture = useMemo(() => makeBoardTexture(gridSize), [gridSize]);
  useEffect(() => () => boardTexture.dispose(), [boardTexture]);

  // Animate new and moved cubes: a moved cube slides from its old square, a
  // new one drops in. Nothing animates on the first frame (switching to 3D
  // mid-game shouldn't rain cubes).
  const prevBoardRef = useRef(null);
  const origins = useMemo(() => {
    const prev = prevBoardRef.current;
    if (!prev) return {};
    const added = Object.keys(board).filter(k => prev[k] === undefined);
    const removed = Object.keys(prev).filter(k => board[k] === undefined);
    const result = {};
    for (const key of added) {
      const from = removed.find(r => prev[r] === board[key]);
      result[key] = from ?? 'drop';
    }
    return result;
  }, [board]);
  useEffect(() => { prevBoardRef.current = board; }, [board]);

  const winningSet = useMemo(() => new Set(winningLine), [winningLine]);
  const disconnectedSet = useMemo(() => new Set(disconnectedCubes), [disconnectedCubes]);

  // A finger leaves no hover, so only a mouse or pen gets the hover square
  const hoverCell = (key, pointerType) => {
    const shown = pointerType === 'touch' ? null : key;
    if (key && key !== reportedKey.current) onCubeHover && onCubeHover(key);
    reportedKey.current = key;
    if (shown === hoverKey) return;
    setHoverKey(shown);
    gl.domElement.style.cursor = shown ? 'pointer' : '';
  };
  const leaveBoard = () => {
    reportedKey.current = null;
    setHoverKey(null);
    gl.domElement.style.cursor = '';
    onCubeLeave && onCubeLeave();
  };
  const clickCell = (e, row, col) => {
    e.stopPropagation();
    if (e.delta > CLICK_SLOP) return; // that was a camera drag
    onCellClick(row, col);
  };

  const half = gridSize / 2;

  return (
    <>
      <hemisphereLight args={['#f8fafc', '#334155', 0.75]} />
      <directionalLight
        position={[-8, 18, 10]}
        intensity={1.5}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-half - 1}
        shadow-camera-right={half + 1}
        shadow-camera-top={half + 1}
        shadow-camera-bottom={-half - 1}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0005}
      />

      {/* Board slab, with the grid and labels painted on top */}
      <mesh position={[0, -0.2, 0]} receiveShadow raycast={() => null}>
        <boxGeometry args={[gridSize + 2.2, 0.4, gridSize + 2.2]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.8} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.001, 0]}
        receiveShadow
        onPointerMove={(e) => {
          e.stopPropagation();
          const cell = worldToCell(e.point.x, e.point.z, gridSize);
          hoverCell(cell ? getCubeKey(cell.row, cell.col) : null, e.pointerType);
        }}
        onPointerOut={leaveBoard}
        onClick={(e) => {
          const cell = worldToCell(e.point.x, e.point.z, gridSize);
          if (cell) clickCell(e, cell.row, cell.col);
        }}
      >
        <planeGeometry args={[gridSize + 2, gridSize + 2]} />
        <meshStandardMaterial map={boardTexture} roughness={0.9} />
      </mesh>

      <MoveTargets keys={moveTargets} />
      {hoverKey && <HoverMarker cellKey={hoverKey} isTarget={moveTargets.has(hoverKey)} />}

      {Object.entries(board).map(([key, playerId]) => {
        const player = findPlayerById(playerId, players);
        if (!player) return null;
        const { row, col } = parseCubeKey(key);
        return (
          <Cube3D
            key={key}
            cellKey={key}
            color={player.color}
            origin={origins[key]}
            lifted={selectedCube === key}
            state={
              winningSet.has(key) ? 'winning'
                : disconnectedSet.has(key) ? 'disconnected'
                  : selectedCube === key ? 'selected'
                    : null
            }
            onPointerMove={(e) => { e.stopPropagation(); hoverCell(key, e.pointerType); }}
            onClick={(e) => clickCell(e, row, col)}
          />
        );
      })}

      {cursors.map(c => (
        <Cursor3D key={c.id} row={c.row} col={c.col} color={c.player.color} name={c.player.name} />
      ))}
    </>
  );
};

// Thin tiles marking where the selected cube can go
const MoveTargets = ({ keys }) => {
  const ref = useRef();
  const { invalidate } = useThree();
  const gridSize = useContext(GridSizeContext);
  useLayoutEffect(() => {
    const mesh = ref.current;
    const m = new THREE.Matrix4();
    let i = 0;
    for (const key of keys) {
      const { row, col } = parseCubeKey(key);
      const [x, z] = cellToWorld(row, col, gridSize);
      m.makeTranslation(x, 0.01, z);
      mesh.setMatrixAt(i++, m);
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [keys, invalidate, gridSize]);
  return (
    <instancedMesh
      ref={ref}
      args={[sharedGeometries.tile, undefined, GRID_SIZE * GRID_SIZE]}
      frustumCulled={false}
      raycast={() => null}
    >
      <meshBasicMaterial color="#3b82f6" transparent opacity={0.35} depthWrite={false} />
    </instancedMesh>
  );
};

const HoverMarker = ({ cellKey, isTarget }) => {
  const gridSize = useContext(GridSizeContext);
  const { row, col } = parseCubeKey(cellKey);
  const [x, z] = cellToWorld(row, col, gridSize);
  return (
    <mesh geometry={sharedGeometries.tile} position={[x, 0.015, z]} raycast={() => null}>
      <meshBasicMaterial color={isTarget ? '#2563eb' : '#0f172a'} transparent opacity={isTarget ? 0.45 : 0.12} depthWrite={false} />
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// One cube. Its position follows a spring toward its square, so drops bounce,
// moves slide and the selected cube floats up.

const SPRING = 170;
const DAMPING = 15;
const DROP_HEIGHT = 6;

const GLOW = {
  selected: { color: '#facc15', base: 0.12, pulse: 0.08 },
  winning: { color: '#ffffff', base: 0.15, pulse: 0.3 },
  disconnected: { color: '#facc15', base: 0.3, pulse: 0.3 }
};

const Cube3D = ({ cellKey, color, origin, lifted, state, onPointerMove, onClick }) => {
  const ref = useRef();
  const material = useRef();
  const velocity = useRef(new THREE.Vector3());
  const { invalidate } = useThree();
  const gridSize = useContext(GridSizeContext);
  const { row, col } = parseCubeKey(cellKey);
  const [x, z] = cellToWorld(row, col, gridSize);
  const goal = useMemo(() => new THREE.Vector3(x, lifted ? LIFT_Y : REST_Y, z), [x, z, lifted]);

  // Starting point, set once when the cube appears
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (origin === 'drop') {
      mesh.position.set(x, DROP_HEIGHT, z);
    } else if (origin) {
      const from = parseCubeKey(origin);
      const [fx, fz] = cellToWorld(from.row, from.col, gridSize);
      mesh.position.set(fx, LIFT_Y, fz);
    } else {
      mesh.position.copy(goal);
    }
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { invalidate(); }, [goal, state, invalidate]);

  useFrame(({ clock }, delta) => {
    const mesh = ref.current;
    const dt = Math.min(delta, 1 / 30);
    const pos = mesh.position;
    const vel = velocity.current;
    const moving = pos.distanceToSquared(goal) > 1e-6 || vel.lengthSq() > 1e-6;
    if (moving) {
      vel.addScaledVector(new THREE.Vector3().subVectors(goal, pos), SPRING * dt);
      vel.multiplyScalar(Math.max(0, 1 - DAMPING * dt));
      pos.addScaledVector(vel, dt);
      // Land on the board, don't sink into it
      if (pos.y < REST_Y && vel.y < 0) { pos.y = REST_Y; vel.y *= -0.35; }
      invalidate();
    }

    const glow = state ? GLOW[state] : null;
    const mat = material.current;
    if (glow) {
      mat.emissive.set(glow.color);
      mat.emissiveIntensity = glow.base + glow.pulse * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 5));
      if (glow.pulse) invalidate();
      if (state === 'winning') {
        // The winning line sways and hops in turn
        mesh.rotation.y = Math.sin(clock.elapsedTime * 2.2) * 0.25;
        mesh.position.y = goal.y + Math.max(0, Math.sin(clock.elapsedTime * 4 - (x + z) * 0.8)) * 0.35;
      }
    } else if (mat.emissiveIntensity !== 0) {
      mat.emissiveIntensity = 0;
      mesh.rotation.y = 0;
    }
  });

  return (
    <mesh
      ref={ref}
      geometry={sharedGeometries.cube}
      castShadow
      receiveShadow
      onPointerMove={onPointerMove}
      onClick={onClick}
    >
      <meshStandardMaterial ref={material} color={color} roughness={0.4} metalness={0.05} emissiveIntensity={0} />
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// Another player's live cursor: a bobbing marker and their name over a square

const Cursor3D = ({ row, col, color, name }) => {
  const ref = useRef();
  const { invalidate } = useThree();
  const gridSize = useContext(GridSizeContext);
  const [x, z] = cellToWorld(row, col, gridSize);
  const label = useMemo(() => makeLabelTexture(name, color), [name, color]);
  useEffect(() => () => label.texture.dispose(), [label]);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = 1.5 + Math.sin(clock.elapsedTime * 3) * 0.12;
    invalidate();
  });

  return (
    <group position={[x, 0, z]}>
      <group ref={ref} position={[0, 1.5, 0]}>
        <mesh rotation={[Math.PI, 0, 0]} geometry={sharedGeometries.cursor} raycast={() => null}>
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} />
        </mesh>
        <sprite position={[0, 0.7, 0]} scale={[label.aspect * 0.45, 0.45, 1]} raycast={() => null}>
          <spriteMaterial map={label.texture} depthTest={false} transparent />
        </sprite>
      </group>
    </group>
  );
};

export default Board3D;
