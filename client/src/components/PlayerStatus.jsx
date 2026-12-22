import React from 'react';
import { ManaOrbs } from '../spells/SpellHand';
import CubeEmblem from './CubeEmblem';

const PlayerStatus = ({ players, currentPlayer, isOnlineMode, playerSlot, playerActivity = {}, mana = null }) => {
  const isPlayerActive = (playerId) => {
    const lastActive = playerActivity[playerId];
    if (!lastActive) return false;
    // Consider active if activity within last 5 seconds
    return (Date.now() - lastActive) < 5000;
  };
  return (
    <div className="flex gap-1.5 sm:gap-2 flex-wrap justify-center">
      {players.map((player, idx) => {
        const isCurrentPlayer = idx === currentPlayer;
        const isYou = isOnlineMode && idx === playerSlot;
        const isActive = isOnlineMode && isPlayerActive(idx);

        return (
          <div
            key={player.id}
            className={`cc-chip ${isCurrentPlayer ? 'is-turn' : ''} ${player.out ? 'is-out' : ''}`}
            style={{ '--pc': player.color }}
            aria-current={isCurrentPlayer ? 'true' : undefined}
          >
            <CubeEmblem color={player.color} index={idx} className="cc-chip__piece cc-chip__piece--emblem" />
            <div className="min-w-0">
              <div className="cc-chip__name flex items-center gap-1.5">
                <span className="truncate">{player.name}</span>
                {isYou && <span className="font-normal" style={{ color: 'var(--cc-bone-soft)' }}>(You)</span>}
                {isActive && <span className="cc-live" title="Active" aria-label="Active" />}
              </div>
              <div className="cc-chip__sub">
                {player.out ? 'Left the game' : player.cubesLeft > 0 ? `${player.cubesLeft} cubes` : 'Moving'}
              </div>
              {mana && !player.out && (
                <div className="mt-0.5 leading-none">
                  <ManaOrbs mana={mana[idx] ?? 0} size="sm" />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PlayerStatus;
