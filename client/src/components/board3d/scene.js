import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GRID_SIZE } from '../../utils/constants';

// World layout: one square is one unit. Row 0 is the far edge and column A the
// left edge, so with the default camera the board reads like the 2D one.

export const CUBE_SIZE = 0.84;
export const REST_Y = CUBE_SIZE / 2;
export const LIFT_Y = REST_Y + 0.45;

// The board is centred on the origin whatever its size (Quick and Blitz are smaller)
const halfSpan = (gridSize) => (gridSize - 1) / 2;

/** Centre of a square as [x, z] */
export const cellToWorld = (row, col, gridSize = GRID_SIZE) => [col - halfSpan(gridSize), row - halfSpan(gridSize)];

/** The square under a point on the board, or null off the grid */
export const worldToCell = (x, z, gridSize = GRID_SIZE) => {
  const col = Math.round(x + halfSpan(gridSize));
  const row = Math.round(z + halfSpan(gridSize));
  if (row < 0 || col < 0 || row >= gridSize || col >= gridSize) return null;
  return { row, col };
};

// Created once and shared by every cube and marker
export const sharedGeometries = {
  cube: new RoundedBoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE, 3, 0.1),
  tile: new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2),
  cursor: new THREE.ConeGeometry(0.22, 0.5, 16)
};

const colLabel = (col) => String.fromCharCode(65 + col);

/**
 * The board's top face: squares, plus A–T and 1–20 around the edge, painted
 * once into a texture so the whole grid is a single mesh.
 */
export const makeBoardTexture = (gridSize) => {
  const border = 1; // squares' worth of margin for the labels
  const px = 64; // texture pixels per square
  const size = (gridSize + border * 2) * px;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Walnut board, gold-dim edge, dark recessed squares (the table's palette)
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#3b2a14';
  ctx.fillRect(border * px - 4, border * px - 4, gridSize * px + 8, gridSize * px + 8);

  const inset = 3;
  const radius = 8;
  // Recessed squares: dark, with a shadowed top edge and a faint lit bottom lip
  const cellSize = px - inset * 2;
  for (let row = 0; row < gridSize; row++) {
    for (let col = 0; col < gridSize; col++) {
      const x = (border + col) * px + inset;
      const y = (border + row) * px + inset;
      const well = ctx.createLinearGradient(0, y, 0, y + cellSize);
      well.addColorStop(0, '#0d0805');
      well.addColorStop(0.35, '#1a110a');
      well.addColorStop(1, '#22170d');
      ctx.fillStyle = well;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, cellSize, cellSize, radius);
      else ctx.rect(x, y, cellSize, cellSize);
      ctx.fill();
      ctx.strokeStyle = 'rgba(227, 183, 91, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  ctx.fillStyle = '#c9a95c';
  ctx.font = `700 ${Math.round(px * 0.42)}px Alegreya, Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const near = (border * px) / 2;
  const far = size - near;
  for (let i = 0; i < gridSize; i++) {
    const c = (border + i + 0.5) * px;
    ctx.fillText(colLabel(i), c, near);
    ctx.fillText(colLabel(i), c, far);
    ctx.fillText(String(i + 1), near, c);
    ctx.fillText(String(i + 1), far, c);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/** A name tag for a player's cursor */
export const makeLabelTexture = (text, color) => {
  const height = 64;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `700 ${height * 0.55}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width + height * 0.6);
  canvas.width = width;
  canvas.height = height;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(0, 0, width, height, height / 3);
  else ctx.rect(0, 0, width, height);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { texture, aspect: width / height };
};
