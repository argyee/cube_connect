import React, { useState, useEffect } from 'react';
import { Clock, Target, Bug } from 'lucide-react';
import { getGameMode } from '@shared/rules';

const GameInfo = ({ winCondition, gameMode, gridSize, gameStartTime, players, currentPlayer, debugMode }) => {
  const [elapsedTime, setElapsedTime] = useState(0);

  useEffect(() => {
    if (!gameStartTime) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = Math.floor((now - gameStartTime) / 1000);
      setElapsedTime(elapsed);
    }, 1000);

    return () => clearInterval(interval);
  }, [gameStartTime]);

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    } else {
      return `${secs}s`;
    }
  };

  return (
    <section className="cc-slab p-4" aria-label="Game info">
      <h3 className="cc-slab__title mb-1">Game Info</h3>

      <div className="cc-stat">
        <Target size={20} className="cc-stat__icon" aria-hidden="true" />
        <div className="flex-1">
          <p className="cc-stat__label">WIN CONDITION</p>
          <p className="cc-stat__value">{winCondition} in a row</p>
          {gameMode && gameMode !== 'classic' && (
            <p className="cc-stat__note">
              {getGameMode(gameMode).name} mode · {gridSize}×{gridSize} board
            </p>
          )}
        </div>
      </div>

      <div className="cc-stat">
        <Clock size={20} className="cc-stat__icon" aria-hidden="true" />
        <div className="flex-1">
          <p className="cc-stat__label">TIME ELAPSED</p>
          <p className="cc-stat__value">{formatTime(elapsedTime)}</p>
        </div>
      </div>

      {currentPlayer !== undefined && players[currentPlayer] && (
        <div className="cc-stat">
          <span className="cc-chip__piece" style={{ '--pc': players[currentPlayer].color, width: 20, height: 20 }} aria-hidden="true" />
          <div className="flex-1">
            <p className="cc-stat__label">CURRENT PLAYER</p>
            <p className="cc-stat__value" style={{ color: players[currentPlayer].color, filter: 'brightness(1.25)' }}>{players[currentPlayer].name}</p>
          </div>
        </div>
      )}

      {debugMode && (
        <div className="mt-2 flex justify-center">
          <span className="cc-tag"><Bug size={14} aria-hidden="true" /> Debug mode</span>
        </div>
      )}
    </section>
  );
};

export default GameInfo;
