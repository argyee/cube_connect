import React from 'react';
import { Circle } from 'lucide-react';
import { ManaOrbs } from '../spells/SpellHand';

const PlayerStatus = ({ players, currentPlayer, isOnlineMode, playerSlot, playerActivity = {}, mana = null }) => {
  const isPlayerActive = (playerId) => {
    const lastActive = playerActivity[playerId];
    if (!lastActive) return false;
    // Consider active if activity within last 5 seconds
    return (Date.now() - lastActive) < 5000;
  };
  return (
    <div className="flex gap-1.5 sm:gap-3 flex-wrap justify-center">
      {players.map((player, idx) => {
        const isCurrentPlayer = idx === currentPlayer;
        const isYou = isOnlineMode && idx === playerSlot;
        const isActive = isOnlineMode && isPlayerActive(idx);

        return (
          <div
            key={player.id}
            className={`
              flex items-center gap-1.5 sm:gap-2 px-2 py-1 sm:px-3 sm:py-2 rounded-lg transition-all relative
              ${isCurrentPlayer
                ? 'ring-2 ring-offset-1 sm:ring-offset-2 sm:scale-105 shadow-md sm:shadow-lg'
                : 'opacity-60'
              }
            `}
            style={{
              backgroundColor: isCurrentPlayer ? player.color : '#e2e8f0',
              ringColor: player.color
            }}
          >
            <div
              className="w-3 h-3 sm:w-4 sm:h-4 rounded flex-shrink-0"
              style={{ backgroundColor: player.color }}
            />
            <div className="text-xs sm:text-sm leading-tight">
              <div className={`flex items-center gap-1 ${isCurrentPlayer ? 'text-white font-semibold' : 'text-slate-700'}`}>
                {player.name}
                {isYou && <span className="ml-1">(You)</span>}
                {isOnlineMode && isActive && (
                  <Circle
                    size={8}
                    className="fill-green-500 text-green-500 animate-pulse"
                    title="Active"
                  />
                )}
              </div>
              <div className={isCurrentPlayer ? 'text-white text-[10px] sm:text-xs' : 'text-slate-500 text-[10px] sm:text-xs'}>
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
