import React, { useCallback, useState } from 'react';
import logger from '../utils/logger';

// Each player picks how they see the board. Both views draw the same game
// state, so this is only a local preference: it never reaches the server.

const STORAGE_KEY = 'cubeConnectBoardView';

// The 3D board is a separate chunk (three.js is large), fetched only when a
// player turns it on. Calling this early (on hover) warms the download.
export const loadBoard3D = () => import('./board3d/Board3D');

// Checked once: each check creates a WebGL context, and browsers only allow a few
let webglSupport = null;
export const supportsWebGL = () => {
  if (webglSupport !== null) return webglSupport;
  try {
    const canvas = document.createElement('canvas');
    const gl = window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
    webglSupport = !!gl;
    if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
};

const readView = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '3d' && supportsWebGL() ? '3d' : '2d';
  } catch {
    return '2d';
  }
};

/** The player's board view ('2d' or '3d'), remembered on this device. 2D is the default. */
export const useBoardView = () => {
  const [view, setViewState] = useState(readView);
  const setView = useCallback((next) => {
    setViewState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the choice just lasts for this visit
    }
  }, []);
  return [view, setView];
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
        onPointerEnter={value === '3d' ? loadBoard3D : undefined}
        onFocus={value === '3d' ? loadBoard3D : undefined}
        disabled={disabled}
        aria-pressed={active}
        title={disabled ? 'This device cannot show 3D' : `Show the board in ${label}`}
        className={`px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
          active ? 'bg-slate-800 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
        }`}
      >
        {label}
      </button>
    );
  };
  return (
    <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden flex-shrink-0" role="group" aria-label="Board view">
      {option('2d', '2D')}
      {option('3d', '3D')}
    </div>
  );
};

/** If the 3D board fails to load or crashes, fall back to 2D instead of a blank page. */
export class Board3DBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    logger.error('Board3D', 'The 3D board failed; switching back to 2D', error);
    this.props.onError && this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
