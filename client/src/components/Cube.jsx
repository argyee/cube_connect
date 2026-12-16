import React from 'react';
import { useDraggable } from '@dnd-kit/core';

const Cube = ({ 
  cubeKey, 
  color, 
  isSelected, 
  isDisconnected,
  isOwnedByCurrentPlayer = true,
  onDragStart,
  style: externalStyle
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: cubeKey,
    data: {
      type: 'cube',
      cubeKey,
      color
    },
    disabled: isDisconnected || !isOwnedByCurrentPlayer // Cannot drag disconnected cubes or opponent's cubes
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={`
        w-full h-full
        relative pointer-events-auto
        ${isDisconnected ? 'opacity-60' : ''}
        ${isOwnedByCurrentPlayer && !isDisconnected ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed'}
      `}
      style={{
        backgroundColor: color,
        opacity: isDragging ? 0 : 1,
        transform: isSelected ? 'scale(1.05)' : undefined,
        // A bevel so the cube reads as a piece on the board; gold ring when picked up
        boxShadow: isSelected
          ? 'inset 0 2px 0 rgba(255, 255, 255, 0.3), inset 0 -3px 0 rgba(0, 0, 0, 0.3), 0 0 0 2px #f6d98c, 0 0 12px rgba(246, 217, 140, 0.55)'
          : 'inset 0 2px 0 rgba(255, 255, 255, 0.28), inset 0 -3px 0 rgba(0, 0, 0, 0.32), 0 2px 4px rgba(0, 0, 0, 0.6)',
        transition: isDragging 
          ? 'none' 
          : 'transform 0.15s ease-out, box-shadow 0.15s ease-out',
        borderRadius: 'var(--cc-radius-cube)',
        // Touch: a press-and-hold starts a drag; let the browser keep pinch-zoom and taps
        touchAction: 'manipulation',
        ...externalStyle
      }}
      onDragStart={onDragStart}
      aria-label={`Cube at ${cubeKey}${isSelected ? ', selected' : ''}${isDisconnected ? ', disconnected' : ''}`}
      role="button"
      tabIndex={isDisconnected ? -1 : 0}
    />
  );
};

export default Cube;
