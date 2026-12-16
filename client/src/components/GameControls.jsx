import React, { useState } from 'react';
import { RotateCw, Eye, EyeOff, Timer, MousePointer, Settings, HelpCircle, LogOut, Dices } from 'lucide-react';
import { useGame } from '../context/useGame';
import HowToPlay from './HowToPlay';

const GameControls = ({ onReset, onRandomBoard, onLeaveGame, debugMode, isOnlineMode }) => {
  const {
    showConnectivityHints,
    setShowConnectivityHints,
    turnTimerEnabled,
    setTurnTimerEnabled,
    setTimerEnabledOnline,
    showPlayerCursors,
    setShowPlayerCursors,
    playerSlot,
    turnTimerSeconds,
    roomSettings,
  } = useGame();

  const [showSettings, setShowSettings] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Only allow timer control for host (slot 0) in online mode
  const isHost = playerSlot === 0;
  // Blitz is played against the clock: its timer can't be switched off
  const timerLocked = isOnlineMode && roomSettings?.timerLocked;
  const canControlTimer = (!isOnlineMode || isHost) && !timerLocked;

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {!isOnlineMode && (
        <button
          onClick={onReset}
          className="cc-tool"
          aria-label="Reset the board"
        >
          <RotateCw size={16} />
          <span className="hidden sm:inline">Reset</span>
        </button>
      )}

      {debugMode && !isOnlineMode && (
        <button
          onClick={onRandomBoard}
          className="cc-tool"
          aria-label="Random board"
        >
          <Dices size={16} aria-hidden="true" /> <span className="hidden sm:inline">Random</span>
        </button>
      )}

      {isOnlineMode && (
        <button
          onClick={onLeaveGame}
          title="Leave game"
          aria-label="Leave game"
          className="cc-tool cc-tool--ember"
        >
          <LogOut size={16} className="sm:hidden" />
          <span className="hidden sm:inline">Leave Game</span>
        </button>
      )}

      <button
        onClick={() => setShowRules(true)}
        className="cc-tool"
        title="How to play"
        aria-label="How to play"
      >
        <HelpCircle size={16} />
        <span className="hidden sm:inline">Rules</span>
      </button>
      {showRules && <HowToPlay onClose={() => setShowRules(false)} />}

      {/* Settings Toggle */}
      <div className="relative">
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="cc-tool"
          aria-pressed={showSettings}
          aria-label="Game options"
          title="Game Options"
        >
          <Settings size={16} />
          <span className="hidden sm:inline">Options</span>
        </button>

        {/* Settings Dropdown */}
        {showSettings && (
          <div className="cc-slab cc-pop w-72">
            <h3 className="cc-slab__title mb-1">Game Options</h3>

            {/* Connectivity Hints Toggle */}
            <div className="cc-pop__row">
              <div className="flex items-center gap-2">
                {showConnectivityHints ? <Eye size={16} className="cc-stat__icon" /> : <EyeOff size={16} style={{ color: 'var(--cc-gold-dim)' }} />}
                <span>Connectivity Hints</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showConnectivityHints}
                aria-label="Connectivity hints"
                onClick={() => setShowConnectivityHints(!showConnectivityHints)}
                className="cc-switch"
                />
            </div>

            {/* Turn Timer Toggle */}
            <div className="cc-pop__row">
              <div className="flex items-center gap-2">
                <Timer size={16} style={{ color: turnTimerEnabled ? 'var(--cc-gold)' : 'var(--cc-gold-dim)' }} />
                <span>Turn Timer ({turnTimerSeconds}s)</span>
                {timerLocked ? (
                  <small>(Blitz)</small>
                ) : isOnlineMode && !canControlTimer && (
                  <small>(Host only)</small>
                )}
              </div>
              <button
                onClick={() => {
                  const newValue = !turnTimerEnabled;
                  setTurnTimerEnabled(newValue);
                  if (isOnlineMode) {
                    setTimerEnabledOnline(newValue);
                  }
                }}
                disabled={!canControlTimer}
                type="button"
                role="switch"
                aria-checked={turnTimerEnabled}
                aria-label="Turn timer"
                className="cc-switch"
              />
            </div>

            {/* Player Cursors Toggle (Online only) */}
            {isOnlineMode && (
              <div className="cc-pop__row">
                <div className="flex items-center gap-2">
                  <MousePointer size={16} style={{ color: showPlayerCursors ? 'var(--cc-gold)' : 'var(--cc-gold-dim)' }} />
                  <span>Show Cursors</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showPlayerCursors}
                  aria-label="Show cursors"
                  onClick={() => setShowPlayerCursors(!showPlayerCursors)}
                  className="cc-switch"
                  />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Click outside to close settings */}
      {showSettings && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};

export default GameControls;
