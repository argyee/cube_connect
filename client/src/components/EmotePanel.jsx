import React, { useState, useEffect } from 'react';
import { Smile } from 'lucide-react';

import { EMOTES } from '@shared/protocol/limits';

const EmotePanel = ({ onSendEmote, playerEmotes, players }) => {
  const [showPanel, setShowPanel] = useState(false);
  const [displayedEmotes, setDisplayedEmotes] = useState([]);

  useEffect(() => {
    // Update displayed emotes when new ones come in
    if (playerEmotes && playerEmotes.length > 0) {
      const latest = playerEmotes[playerEmotes.length - 1];
      const newEmote = {
        ...latest,
        id: Date.now() + Math.random()
      };

      setDisplayedEmotes(prev => [...prev, newEmote]);

      // Remove emote after 3 seconds
      setTimeout(() => {
        setDisplayedEmotes(prev => prev.filter(e => e.id !== newEmote.id));
      }, 3000);
    }
  }, [playerEmotes]);

  const handleEmoteClick = (emote) => {
    onSendEmote(emote);
    setShowPanel(false);
  };

  return (
    <div className="relative">
      {/* Emote Button */}
      <button
        onClick={() => setShowPanel(!showPanel)}
        className="cc-tool"
        aria-pressed={showPanel}
        aria-label="Send an emote"
        title="Send Emote"
      >
        <Smile size={16} />
        <span className="hidden sm:inline">Emote</span>
      </button>

      {/* Emote Selection Panel */}
      {showPanel && (
        <div className="cc-slab cc-pop" style={{ width: '300px' }}>
          <div className="flex flex-wrap gap-2 justify-center">
            {EMOTES.map((emote) => (
              <button
                key={emote}
                onClick={() => handleEmoteClick(emote)}
                className="cc-emote"
              >
                {emote}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Floating Emote Display */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col gap-3 pointer-events-none">
        {displayedEmotes.map((emote) => {
          const player = players.find(p => p.id === emote.playerId);
          const playerName = emote.playerName || player?.name || 'Player';
          return (
            <div
              key={emote.id}
              className="cc-slab cc-toast emote-animation"
            >
              <div
                className="cc-chip__piece"
                style={{ '--pc': player?.color || '#8c6a30' }}
              />
              <div className="flex flex-col gap-1 min-w-0">
                <span className="cc-chip__name" style={{ color: 'var(--cc-gold)' }}>
                  {playerName}
                </span>
              </div>
              <span className="text-3xl flex-shrink-0">{emote.emote}</span>
            </div>
          );
        })}
      </div>

      {/* Click outside to close */}
      {showPanel && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowPanel(false)}
        />
      )}
    </div>
  );
};

export default EmotePanel;
