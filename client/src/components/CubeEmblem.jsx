import React, { useEffect, useRef } from 'react';
import { CUBE_LOOKS, drawEmblem, lookIndex } from './board3d/emblems.js';

const SIZE = 72; // canvas pixels: sharp at up to 36px on a phone

/** A player's cube seen from the front: their colour and the emblem their cubes carry on the board. */
const CubeEmblem = ({ color, index = 0, className = 'cc-chip__piece' }) => {
  const ref = useRef(null);
  const { emblem } = CUBE_LOOKS[lookIndex(color, index)];
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.save();
    ctx.translate(5, 5);
    drawEmblem(ctx, emblem, SIZE - 10);
    ctx.restore();
  }, [emblem]);
  return <canvas ref={ref} width={SIZE} height={SIZE} className={className} aria-hidden="true" />;
};

export default CubeEmblem;
