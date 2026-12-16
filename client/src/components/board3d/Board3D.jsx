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
  gridSize = GRID_SIZE,
  // Arcane
  statuses = {},
  spellTargets = null,
  spellColor = null,
  fxEvents = [],
  reducedMotion = false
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
            statuses={statuses || {}}
            spellTargets={spellTargets}
            spellColor={spellColor}
          />
          <SpellFx3D events={fxEvents} reducedMotion={reducedMotion} />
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
  onCubeLeave,
  statuses,
  spellTargets,
  spellColor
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
      {spellTargets && <MoveTargets keys={spellTargets} color={spellColor || '#a855f7'} opacity={0.55} y={0.02} />}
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
            frozen={Boolean(statuses[key]?.frozen)}
            warded={Boolean(statuses[key]?.warded)}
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
const MoveTargets = ({ keys, color = '#3b82f6', opacity = 0.35, y = 0.01 }) => {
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
      m.makeTranslation(x, y, z);
      mesh.setMatrixAt(i++, m);
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [keys, invalidate, gridSize, y]);
  return (
    <instancedMesh
      ref={ref}
      args={[sharedGeometries.tile, undefined, GRID_SIZE * GRID_SIZE]}
      frustumCulled={false}
      raycast={() => null}
    >
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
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

const Cube3D = ({ cellKey, color, origin, lifted, state, frozen, warded, onPointerMove, onClick }) => {
  const ring = useRef();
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
    } else if (frozen) {
      mat.emissive.set('#7dd3fc');
      mat.emissiveIntensity = 0.35;
    } else if (mat.emissiveIntensity !== 0) {
      mat.emissiveIntensity = 0;
      mesh.rotation.y = 0;
    }
    // The ward's rune ring turns around the cube
    if (ring.current) {
      ring.current.rotation.z = clock.elapsedTime * 1.6;
      invalidate();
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
      {frozen && (
        <mesh scale={1.12} raycast={() => null}>
          <boxGeometry args={[CUBE_SIZE, CUBE_SIZE, CUBE_SIZE]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.45} roughness={0.1} metalness={0.2} emissive="#38bdf8" emissiveIntensity={0.25} />
        </mesh>
      )}
      {warded && (
        <mesh ref={ring} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
          <torusGeometry args={[CUBE_SIZE * 0.78, 0.045, 8, 40]} />
          <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={0.8} />
        </mesh>
      )}
    </mesh>
  );
};

// ---------------------------------------------------------------------------
// Spell effects in 3D: simpler than the 2D particles. A glowing burst and a
// flash of light where the spell lands (Fireball falls in first). With reduced
// motion, only a short fade.

const BURST = {
  fireball: { color: '#f97316', size: 1.8, delay: 0.28 },
  frost: { color: '#7dd3fc', size: 1.2, delay: 0 },
  ward: { color: '#facc15', size: 1.3, delay: 0 },
  thaw: { color: '#bae6fd', size: 1.1, delay: 0 }
};
const BURST_TIME = 0.6;

const SpellFx3D = ({ events, reducedMotion }) => {
  const shown = events.filter(e => e.key && BURST[e.kind]);
  return shown.map(e => <Burst3D key={e.id} fx={e} reducedMotion={reducedMotion} />);
};

const Burst3D = ({ fx, reducedMotion }) => {
  const { invalidate } = useThree();
  const gridSize = useContext(GridSizeContext);
  const { row, col } = parseCubeKey(fx.key);
  const [x, z] = cellToWorld(row, col, gridSize);
  const spec = BURST[fx.kind];
  const shell = useRef();
  const light = useRef();
  const bolt = useRef();
  const start = useRef(null);

  useFrame(({ clock }) => {
    if (start.current === null) start.current = clock.elapsedTime;
    const t = clock.elapsedTime - start.current;
    const delay = reducedMotion ? 0 : spec.delay;
    // Fireball: a glowing ball drops onto the square
    if (bolt.current) {
      const k = Math.min(1, t / Math.max(delay, 0.01));
      bolt.current.visible = k < 1;
      bolt.current.position.set(x - (1 - k) * 4, REST_Y + (1 - k) * 7, z - (1 - k) * 2);
    }
    const p = Math.max(0, (t - delay) / BURST_TIME);
    if (shell.current) {
      shell.current.visible = t >= delay && p < 1;
      const scale = reducedMotion ? spec.size : 0.3 + spec.size * (1 - Math.pow(1 - p, 3));
      shell.current.scale.setScalar(scale);
      shell.current.material.opacity = 0.7 * (1 - p);
    }
    if (light.current) light.current.intensity = t >= delay ? 6 * (1 - p) : 0;
    if (p < 1) invalidate();
  });

  return (
    <group>
      {fx.kind === 'fireball' && !reducedMotion && (
        <mesh ref={bolt} raycast={() => null}>
          <sphereGeometry args={[0.32, 16, 12]} />
          <meshBasicMaterial color="#fdba74" />
        </mesh>
      )}
      <mesh ref={shell} position={[x, REST_Y, z]} visible={false} raycast={() => null}>
        <sphereGeometry args={[0.6, 24, 16]} />
        <meshBasicMaterial color={spec.color} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <pointLight ref={light} position={[x, REST_Y + 0.8, z]} color={spec.color} intensity={0} distance={5} />
    </group>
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
