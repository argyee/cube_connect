import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/useGame';
import { Users, Copy, CheckCircle, Settings, HelpCircle } from 'lucide-react';
import HowToPlay, { shouldShowRulesOnFirstVisit } from './HowToPlay';
import ArcaneToggle from '../spells/ArcaneToggle';
import { PLAYER_COLORS, MIN_PLAYERS } from '../utils/constants';
import { GAME_MODES, GAME_MODE_IDS, getGameMode, resolveModeSettings } from '@shared/rules';

const Lobby = () => {
  const navigate = useNavigate();
  // Invited friends often land here first: show them the rules once
  const [showRules, setShowRules] = useState(shouldShowRulesOnFirstVisit);
  const {
    roomCode,
    roomPlayers,
    playerSlot,
    leaveRoom,
    toggleReady,
    startOnlineGame,
    winCondition,
    roomMaxPlayers,
    roomCubesPerPlayer,
    playerReadyStatus,
    roomSettings,
    setGameMode,
    setArcane,
    turnTimerEnabled,
    setTimerEnabledOnline
  } = useGame();

  const [copied, setCopied] = React.useState(null); // 'code' | 'link' | null

  const copyText = async (text, what) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'absolute';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch (err) {
      console.error(`Failed to copy room ${what}`, err);
    }
  };

  // Friends who open this link land straight on the room's join screen
  const inviteLink = `${window.location.origin}/lobby/${roomCode}`;
  const handleCopyCode = () => copyText(roomCode, 'code');
  const handleCopyLink = () => copyText(inviteLink, 'link');

  // Clear session when leaving lobby
  const handleLeaveRoom = () => {
    // Preserve the saved room session so the player can rejoin from the Home menu.
    // Previously this cleared the session which prevented the "Rejoin Last Room" button
    // from appearing. We now simply leave the room and keep the saved session intact.
    leaveRoom();
    navigate('/');
  };

  // Room can have 2-6 players, get max from room data or default to length of joined players
  const maxPlayers = roomMaxPlayers || Math.max(roomPlayers.length, 3);
  const hasEnoughPlayers = roomPlayers.length >= MIN_PLAYERS;
  const allPlayersReady = roomPlayers.length > 0 && roomPlayers.every(p => playerReadyStatus[p.slot]);
  const canStart = hasEnoughPlayers && allPlayersReady;
  const isHost = playerSlot === 0;

  // The mode and what the game will be played with. Before the server's first
  // answer arrives, show Classic with the room's own settings.
  const settings = roomSettings
    ? { ...roomSettings, timerEnabled: turnTimerEnabled }
    : { ...resolveModeSettings('classic', { cubesPerPlayer: roomCubesPerPlayer, winCondition }), timerEnabled: turnTimerEnabled };
  const mode = getGameMode(settings.mode);
  const canToggleTimer = isHost && !settings.timerLocked;

  return (
    <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-3 sm:p-4" role="main">
      <div className="bg-white rounded-lg shadow-2xl p-4 sm:p-8 max-w-md w-full">
        <div className="text-center mb-4 sm:mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 mb-2">
            Waiting for Players
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm">
            {mode.name}{settings.arcane ? ' + Arcane' : ''} · {settings.winCondition} in a row
          </p>
        </div>

        <div className="mb-4 sm:mb-6">
          <label className="block text-xs sm:text-sm font-medium text-slate-700 mb-2 text-center">
            Room Code
          </label>
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-slate-100 rounded-lg p-2 sm:p-4 text-center">
              <div className="text-2xl sm:text-3xl font-bold font-mono tracking-widest text-slate-800">
                {roomCode}
              </div>
            </div>
            <button
              onClick={handleCopyCode}
              className="p-2 sm:p-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 focus:ring-offset-2"
              title="Copy room code"
              aria-label="Copy room code to clipboard"
            >
              {copied === 'code' ? <CheckCircle size={20} /> : <Copy size={20} />}
            </button>
          </div>
          <button
            onClick={handleCopyLink}
            className="mt-2 w-full text-xs sm:text-sm font-medium text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded-lg py-1.5 transition-colors"
          >
            Copy invite link
          </button>
          {copied && (
            <p className="text-center text-xs sm:text-sm text-green-600 mt-1" role="status">
              {copied === 'link' ? 'Invite link copied!' : 'Code copied to clipboard!'}
            </p>
          )}
        </div>

        <div className="mb-4 sm:mb-6">
          <div className="flex items-center gap-2 mb-2 sm:mb-3">
            <Settings size={16} className="text-slate-600" />
            <span className="font-medium text-sm sm:text-base text-slate-700">Game Mode</span>
            {!isHost && <span className="text-xs text-slate-500 ml-auto">The host picks</span>}
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg" role="radiogroup" aria-label="Game mode">
            {GAME_MODE_IDS.map((id) => {
              const selected = mode.id === id;
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={selected}
                  disabled={!isHost}
                  onClick={() => !selected && setGameMode(id)}
                  className={`py-2 rounded-md text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                    selected
                      ? 'bg-white text-slate-900 shadow'
                      : isHost
                        ? 'text-slate-600 hover:bg-slate-200'
                        : 'text-slate-400 cursor-default'
                  }`}
                >
                  {GAME_MODES[id].name}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 text-center mt-1.5" aria-live="polite">{mode.tagline}</p>
          <ArcaneToggle enabled={Boolean(settings.arcane)} onChange={setArcane} disabled={!isHost} />

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 mt-3">
            {[
              ['Board', `${settings.gridSize}×${settings.gridSize}`],
              ['Cubes', settings.cubesPerPlayer],
              ['In a row', settings.winCondition]
            ].map(([label, value]) => (
              <div key={label} className="bg-slate-50 rounded-lg p-1.5 sm:p-2 text-center">
                <div className="text-[11px] sm:text-xs text-slate-600 font-medium">{label}</div>
                <div className="text-sm sm:text-base font-bold text-slate-800">{value}</div>
              </div>
            ))}
            <button
              onClick={() => setTimerEnabledOnline(!settings.timerEnabled)}
              disabled={!canToggleTimer}
              title={settings.timerLocked ? 'Blitz always has a turn timer' : canToggleTimer ? 'Switch the turn timer on or off' : 'Only the host can change this'}
              className={`rounded-lg p-1.5 sm:p-2 text-center transition-colors ${
                settings.timerEnabled ? 'bg-blue-50 ring-1 ring-blue-200' : 'bg-slate-50'
              } ${canToggleTimer ? 'hover:bg-blue-100 cursor-pointer' : 'cursor-default'}`}
            >
              <div className="text-[11px] sm:text-xs text-slate-600 font-medium">Turn timer</div>
              <div className={`text-sm sm:text-base font-bold ${settings.timerEnabled ? 'text-blue-700' : 'text-slate-400'}`}>
                {settings.timerEnabled ? `${settings.turnSeconds}s` : 'Off'}
              </div>
            </button>
          </div>
        </div>

        <div className="mb-4 sm:mb-6">
          <div className="flex items-center gap-2 mb-2 sm:mb-3">
            <Users size={18} className="text-slate-600" />
            <span className="font-medium text-sm sm:text-base text-slate-700">
              Players ({roomPlayers.length}/{maxPlayers})
            </span>

          </div>
          <div className="space-y-1 sm:space-y-2">
            {Array.from({ length: maxPlayers }).map((_, slot) => {
              const player = roomPlayers.find(p => p.slot === slot);
              const isYou = slot === playerSlot;

              return (
                <div
                  key={slot}
                  className={`flex items-center gap-2 sm:gap-3 p-2 sm:p-3 rounded-lg border-2 ${
                    player
                      ? isYou
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-slate-300 bg-white'
                      : 'border-dashed border-slate-300 bg-slate-50'
                  }`}
                >
                  <div
                    className="w-4 h-4 sm:w-6 sm:h-6 rounded flex-shrink-0"
                    style={{
                      backgroundColor: player
                        ? PLAYER_COLORS[slot]
                        : '#e2e8f0'
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-xs sm:text-sm text-slate-700 truncate">
                      {player ? (
                        <>
                          {player.name || `Player ${slot + 1}`}
                          {isYou && <span className="text-blue-600 ml-1">(You)</span>}
                          {slot === 0 && <span className="text-amber-600 ml-1">(Host)</span>}
                        </>
                      ) : (
                        <span className="text-slate-400">Waiting...</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                    {isYou && player && (
                      <button
                        onClick={toggleReady}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleReady();
                          }
                        }}
                        className={`flex items-center gap-1 px-2 sm:px-3 py-1 rounded text-xs sm:text-sm font-medium transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-offset-1 ${
                          playerReadyStatus[slot]
                            ? 'bg-green-100 text-green-700 hover:bg-green-200 focus:ring-green-400'
                            : 'bg-slate-200 text-slate-700 hover:bg-slate-300 focus:ring-slate-400'
                        }`}
                        aria-label={`Mark yourself as ${playerReadyStatus[slot] ? 'not ready' : 'ready'}`}
                        aria-pressed={playerReadyStatus[slot] || false}
                      >
                        {playerReadyStatus[slot] && <CheckCircle size={16} className="text-green-600 flex-shrink-0" aria-hidden="true" />}
                        <span>{playerReadyStatus[slot] ? 'Ready' : 'Not Ready'}</span>
                      </button>
                    )}
                    {player && !isYou && (
                      <div className={`flex items-center gap-1 px-2 sm:px-3 py-1 rounded text-xs sm:text-sm font-medium whitespace-nowrap ${
                        playerReadyStatus[slot]
                          ? 'bg-green-100 text-green-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}>
                        {playerReadyStatus[slot] && <CheckCircle size={16} className="text-green-600 flex-shrink-0" aria-hidden="true" />}
                        <span>{playerReadyStatus[slot] ? 'Ready' : 'Not Ready'}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-1 sm:space-y-2">
          {isHost && canStart && (
            <button
              onClick={startOnlineGame}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-2 sm:py-3 px-4 sm:px-6 rounded-lg transition-colors text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-green-400 focus:ring-offset-2"
              aria-label={`Start game with ${roomPlayers.length} player${roomPlayers.length !== 1 ? 's' : ''}`}
            >
              Start Game ({roomPlayers.length} player{roomPlayers.length !== 1 ? 's' : ''})
            </button>
          )}
          {isHost && !hasEnoughPlayers && (
            <div className="w-full bg-slate-200 text-slate-500 font-semibold py-2 sm:py-3 px-4 sm:px-6 rounded-lg text-center text-xs sm:text-sm" role="status" aria-live="polite">
              Waiting for at least {MIN_PLAYERS} players...
            </div>
          )}
          {isHost && hasEnoughPlayers && !allPlayersReady && (
            <div className="w-full bg-slate-200 text-slate-500 font-semibold py-2 sm:py-3 px-4 sm:px-6 rounded-lg text-center text-xs sm:text-sm" role="status" aria-live="polite">
              Waiting for all players to mark ready...
            </div>
          )}
          {!isHost && (
            <div className="w-full bg-blue-100 text-blue-700 font-medium py-2 sm:py-3 px-4 sm:px-6 rounded-lg text-center text-xs sm:text-sm" role="status" aria-live="polite">
              {!hasEnoughPlayers ? `Waiting for ${MIN_PLAYERS - roomPlayers.length} more player(s)...` : allPlayersReady ? 'Waiting for host to start...' : 'Waiting for all players to be ready...'}
            </div>
          )}

          <button
            onClick={handleLeaveRoom}
            className="w-full bg-slate-600 hover:bg-slate-700 text-white font-semibold py-2 sm:py-3 px-4 sm:px-6 rounded-lg transition-colors text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            aria-label="Leave the room"
          >
            Leave Room
          </button>
        </div>

        <div className="mt-3 sm:mt-4 p-3 sm:p-4 bg-slate-50 rounded-lg text-xs text-slate-600">
          <p className="font-semibold mb-1">Tip:</p>
          <p>Send your friends the invite link, or the room code to type into Join Room.</p>
          <button
            onClick={() => setShowRules(true)}
            className="mt-2 flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
          >
            <HelpCircle size={14} aria-hidden="true" />
            How to play
          </button>
        </div>
      </div>
      {showRules && <HowToPlay onClose={() => setShowRules(false)} />}
    </div>
  );
};

export default Lobby;
