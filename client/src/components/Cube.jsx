import React from 'react';
import { useDraggable } from '@dnd-kit/core';
import { motion } from 'framer-motion';

const Cube = ({ 
  cubeKey, 
  color, 
  isSelected, 
  isDisconnected,
  isOwnedByCurrentPlayer = true,
  cubeSize,
  onDragStart,
  style: externalStyle
}) => {
  const { attributes, listeners, setNodeRef, isDragging, transform } = useDraggable({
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
        boxShadow: isSelected 
          ? '0 0 0 3px #facc15'
          : '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
        transition: isDragging 
          ? 'none' 
          : 'transform 0.15s ease-out, box-shadow 0.15s ease-out',
        borderRadius: 'var(--cc-radius-cube)',
        ...externalStyle
      }}
      onDragStart={onDragStart}
      aria-label={`Cube at ${cubeKey}${isSelected ? ', selected' : ''}${isDisconnected ? ', disconnected' : ''}`}
      role="button"
      tabIndex={isDisconnected ? -1 : 0}
    >
      {/* Disconnected indicator */}
      {isDisconnected && (
        <motion.div
          className="absolute inset-0 rounded-lg border-2 border-yellow-400"
          animate={{ boxShadow: [
            '0 0 0 0 rgba(250, 204, 21, 0.7)',
            '0 0 0 8px rgba(250, 204, 21, 0)'
          ]}}
          transition={{ duration: 1.5, repeat: Infinity }}
        />
      )}
    </div>
  );
};

export default Cube;
