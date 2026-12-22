import React, { useCallback, useState } from 'react';
import logger from '../utils/logger';

// Each player picks how they see the board. Both views draw the same game
// state, so this is only a local preference: it never reaches the server.
// 2D and 3D are two camera angles on the same 3D table. Devices that can't draw
// it get the simple board (GameBoard.jsx), which needs no 3D graphics.

const STORAGE_KEY = 'cubeConnectBoardView';
const SIMPLE_KEY = 'cubeConnectSimpleBoard';

// The table is a separate chunk (three.js is large). Calling this early, while
// players are still choosing settings, warms the download.
export const loadBoard3D = () => import('./board3d/Board3D');

// Checked once: each check creates a WebGL context, and browsers only allow a few
let webglSupport = null;
export const supportsWebGL = () => {
  if (webglSupport !== null) return webglSupport;
  try {
    const canvas = document.createElement('canvas');
    // three.js needs WebGL 2. Without a graphics card it would crawl, so that counts as a no.
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    webglSupport = !!gl;
    if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
};

const readView = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '3d' ? '3d' : '2d';
  } catch {
    return '2d';
  }
};
const readSimple = () => {
  try {
    return localStorage.getItem(SIMPLE_KEY) === 'yes';
  } catch {
    return false;
  }
};
const remember = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: the choice just lasts for this visit
  }
};

/**
 * The player's board view ('2d' or '3d'), remembered on this device. 2D is the default.
 * `simple` is true when this device should get the simple board; `fallBack` turns
 * that on after the table failed here, and picking 3D tries the table again.
 */
export const useBoardView = () => {
  const [view, setViewState] = useState(readView);
  const [failed, setFailed] = useState(readSimple);
  const setView = useCallback((next) => {
    setViewState(next);
    remember(STORAGE_KEY, next);
    if (next === '3d') {
      setFailed(false);
      remember(SIMPLE_KEY, 'no');
    }
  }, []);
  const fallBack = useCallback(() => {
    setFailed(true);
    remember(SIMPLE_KEY, 'yes');
  }, []);
  return { view, setView, simple: failed || !supportsWebGL(), fallBack };
};

export const BoardViewToggle = ({ view, onChange }) => {
  const canUse3D = supportsWebGL();
  const option = (value, label) => {
    const active = view === value;
    const disabled = value === '3d' && !canUse3D;
    return (
      <button
        type="button"
        onClick={() => onChange(value)}
        disabled={disabled}
        aria-pressed={active}
        title={disabled ? 'This device cannot show 3D' : value === '2d' ? 'Look straight down at the board' : 'Look across the table'}
      >
        {label}
      </button>
    );
  };
  return (
    <div className="cc-seg" role="group" aria-label="Board view">
      {option('2d', '2D')}
      {option('3d', '3D')}
    </div>
  );
};

/** If the table fails to load or crashes, the game falls back to the simple board instead of a blank page. */
export class Board3DBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    logger.error('Board3D', 'The 3D table failed; switching to the simple board', error);
    this.props.onError && this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
