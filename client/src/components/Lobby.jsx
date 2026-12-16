import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/useGame';
import { Copy, CheckCircle, Link2, BookOpen } from 'lucide-react';
import { TableScreen, SetupPanel } from './TableScreen';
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

  const statusLine = isHost
    ? (!hasEnoughPlayers
        ? `Waiting for at least ${MIN_PLAYERS} players…`
        : !allPlayersReady ? 'Waiting for all players to mark ready…' : null)
    : (!hasEnoughPlayers
        ? `Waiting for ${MIN_PLAYERS - roomPlayers.length} more player(s)…`
        : allPlayersReady ? 'Waiting for host to start…' : 'Waiting for all players to be ready…');

  return (
    <TableScreen>
      <SetupPanel title="Waiting for Players" width="max-w-md sm:max-w-lg">
        <p className="mt-3 text-center italic" style={{ color: 'var(--cc-bone-soft)' }}>
          {mode.name}{settings.arcane ? ' + Arcane' : ''} · {settings.winCondition} in a row
        </p>

        <div className="cc-field">
          <div className="cc-label">Room code</div>
          <div className="flex items-stretch gap-2">
            <div className="cc-code" aria-label={`Room code ${roomCode.split('').join(' ')}`}>{roomCode}</div>
            <button
              onClick={handleCopyCode}
              className="cc-tool"
              style={{ minWidth: '3.5rem' }}
              title="Copy room code"
              aria-label="Copy room code to clipboard"
            >
              {copied === 'code' ? <CheckCircle size={20} aria-hidden="true" /> : <Copy size={20} aria-hidden="true" />}
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-center gap-3">
            <button onClick={handleCopyLink} className="cc-link">
              <Link2 size={16} aria-hidden="true" /> Copy invite link
            </button>
          </div>
          {copied && (
            <p className="text-center text-sm mt-1.5" style={{ color: '#bfe8c4' }} role="status">
              {copied === 'link' ? 'Invite link copied!' : 'Code copied to clipboard!'}
            </p>
          )}
        </div>

        <div className="cc-field">
          <div className="cc-label" id="lobby-mode-label">
            Game mode
            {!isHost && <span className="cc-hint">the host picks</span>}
          </div>
          <div className="cc-choices" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }} role="radiogroup" aria-labelledby="lobby-mode-label">
            {GAME_MODE_IDS.map((id) => {
              const selected = mode.id === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!isHost}
                  onClick={() => !selected && setGameMode(id)}
                  className="cc-choice disabled:cursor-default"
                >
                  {GAME_MODES[id].name}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-center text-[0.9375rem] italic" style={{ color: 'var(--cc-bone-soft)' }} aria-live="polite">{mode.tagline}</p>
          <ArcaneToggle enabled={Boolean(settings.arcane)} onChange={setArcane} disabled={!isHost} />

          <div className="cc-tiles">
            {[
              ['BOARD', `${settings.gridSize}×${settings.gridSize}`],
              ['CUBES', settings.cubesPerPlayer],
              ['IN A ROW', settings.winCondition]
            ].map(([label, value]) => (
              <div key={label} className="cc-tile">
                <div className="cc-tile__label">{label}</div>
                <div className="cc-tile__value">{value}</div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setTimerEnabledOnline(!settings.timerEnabled)}
              disabled={!canToggleTimer}
              aria-pressed={Boolean(settings.timerEnabled)}
              title={settings.timerLocked ? 'Blitz always has a turn timer' : canToggleTimer ? 'Switch the turn timer on or off' : 'Only the host can change this'}
              className={`cc-tile ${settings.timerEnabled ? 'is-on' : 'is-off'}`}
            >
              <div className="cc-tile__label">TIMER</div>
              <div className="cc-tile__value">{settings.timerEnabled ? `${settings.turnSeconds}s` : 'Off'}</div>
            </button>
          </div>
        </div>

        <div className="cc-field">
          <div className="cc-label">
            Players
            <span className="cc-hint">{roomPlayers.length} of {maxPlayers}</span>
          </div>
          <ul className="space-y-1.5">
            {Array.from({ length: maxPlayers }).map((_, slot) => {
              const player = roomPlayers.find(p => p.slot === slot);
              const isYou = slot === playerSlot;
              const ready = Boolean(playerReadyStatus[slot]);
              if (!player) {
                return (
                  <li key={slot} className="cc-seat is-empty">
                    <span className="cc-chip__piece" style={{ '--pc': '#2a1d12', boxShadow: 'none' }} aria-hidden="true" />
                    Waiting…
                  </li>
                );
              }
              return (
                <li key={slot} className={`cc-seat ${isYou ? 'is-you' : ''}`}>
                  <span className="cc-chip__piece" style={{ '--pc': PLAYER_COLORS[slot], width: 20, height: 20 }} aria-hidden="true" />
                  <span className="cc-seat__name truncate">
                    {player.name || `Player ${slot + 1}`}
                    {isYou && <span className="cc-seat__role">(You)</span>}
                    {slot === 0 && <span className="cc-seat__role">(Host)</span>}
                  </span>
                  {isYou ? (
                    <button
                      type="button"
                      onClick={toggleReady}
                      className={`cc-badge ${ready ? 'is-ready' : ''}`}
                      aria-label={`Mark yourself as ${ready ? 'not ready' : 'ready'}`}
                      aria-pressed={ready}
                    >
                      {ready && <CheckCircle size={14} aria-hidden="true" />}
                      {ready ? 'Ready' : 'Not Ready'}
                    </button>
                  ) : (
                    <span className={`cc-badge ${ready ? 'is-ready' : ''}`}>
                      {ready && <CheckCircle size={14} aria-hidden="true" />}
                      {ready ? 'Ready' : 'Not Ready'}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="mt-7 space-y-3">
          {isHost && canStart && (
            <button
              onClick={startOnlineGame}
              className="cc-plaque cc-plaque--seal"
              aria-label={`Start game with ${roomPlayers.length} player${roomPlayers.length !== 1 ? 's' : ''}`}
            >
              Start Game ({roomPlayers.length} player{roomPlayers.length !== 1 ? 's' : ''})
            </button>
          )}
          {statusLine && <div className="cc-status" role="status" aria-live="polite">{statusLine}</div>}
          <button onClick={handleLeaveRoom} className="cc-plaque" aria-label="Leave the room">
            Leave Room
          </button>
        </div>

        <div className="cc-note">
          <p className="cc-note__title">Tip</p>
          <p>Send your friends the invite link, or the room code to type into Join Room.</p>
          <button onClick={() => setShowRules(true)} className="cc-link mt-2">
            <BookOpen size={15} aria-hidden="true" />
            How to play
          </button>
        </div>
      </SetupPanel>
      {showRules && <HowToPlay onClose={() => setShowRules(false)} />}
    </TableScreen>
  );
};

export default Lobby;
