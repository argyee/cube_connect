import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/useGame';
import { WIN_CONDITIONS, MIN_PLAYERS, MAX_PLAYERS, RECOMMENDED_CUBES } from '../utils/constants';
import PlayerSetup from '../components/PlayerSetup';
import HowToPlay, { shouldShowRulesOnFirstVisit } from '../components/HowToPlay';
import { BookOpen } from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import { TableScreen, SetupPanel, ChoiceGroup } from '../components/TableScreen';
import { loadRoomSession, clearRoomSession } from '../utils/sessionStorage';
import logger from '../utils/logger';
import { toast } from 'react-toastify';

const HomePage = () => {
  const navigate = useNavigate();
  const {
    winCondition,
    setWinCondition,
    startLocalGame,
    createRoom,
    joinRoom,
    reconnectToGame,
    connectSocket,
    connectionError,
    setConnectionError
  } = useGame();

  const [mode, setMode] = useState('menu'); // 'menu', 'local-setup', 'online-setup', 'join-setup'
  const [joinCode, setJoinCode] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [, setConnectionTimeout] = useState(false);
  const [savedRoomSession, setSavedRoomSession] = useState(null);
  // The rules open by themselves on a player's first visit
  const [showRules, setShowRules] = useState(shouldShowRulesOnFirstVisit);

  // Multiplayer configuration
  const [playerName, setPlayerName] = useState(() => {
    // Load saved player name from localStorage
    return localStorage.getItem('cubeConnectPlayerName') || '';
  });
  const [maxPlayers, setMaxPlayers] = useState(3);
  const [cubesPerPlayer, setCubesPerPlayer] = useState(RECOMMENDED_CUBES[3]);

  // Save player name whenever it changes
  useEffect(() => {
    localStorage.setItem('cubeConnectPlayerName', playerName);
  }, [playerName]);

  // Show error toast when connectionError changes
  useEffect(() => {
    if (connectionError) {
      toast.error(connectionError);
      setConnectionError('');
    }
  }, [connectionError, setConnectionError]);

  // Load saved session on mount and when returning to menu
  useEffect(() => {
    if (mode === 'menu') {
      const session = loadRoomSession();
      if (session && session.roomCode) {
        setSavedRoomSession(session);
        logger.info('HomePage', 'Saved room session found', session);
      } else {
        setSavedRoomSession(null);
      }
    }
  }, [mode]);

  const handleStartLocal = (config) => {
    startLocalGame(config);
    navigate('/game');
  };

  const handleCreateRoom = async () => {
    // The nickname is optional: the server names unnamed players "Player N"
    // Clear any existing room session before creating new room
    clearRoomSession();
    setSavedRoomSession(null);
    
    logger.info('HomePage', 'Creating room', { maxPlayers, cubesPerPlayer, winCondition, playerName });
    setIsConnecting(true);
    setConnectionTimeout(false);
    
    const timeoutId = setTimeout(() => {
      setConnectionTimeout(true);
      toast.info('Taking longer than expected to connect...');
    }, 5000);

    try {
      const newRoomCode = await createRoom(winCondition, maxPlayers, cubesPerPlayer, playerName || null);
      logger.info('HomePage', 'Room created, navigating to lobby', { roomCode: newRoomCode });
      navigate(`/lobby/${newRoomCode}`);
    } catch (error) {
      logger.error('HomePage', 'Failed to create room', error);
      toast.error('Failed to create room. Please try again.');
    } finally {
      clearTimeout(timeoutId);
      setIsConnecting(false);
      setConnectionTimeout(false);
    }
  };

  const handleJoinRoom = async () => {
    // The nickname is optional: the server names unnamed players "Player N"
    if (joinCode.trim().length !== 6) {
      toast.error('Room code must be 6 characters');
      return;
    }
    
    // Clear any existing room session before joining new room
    clearRoomSession();
    setSavedRoomSession(null);
    
    setIsConnecting(true);
    setConnectionTimeout(false);
    
    const timeoutId = setTimeout(() => {
      setConnectionTimeout(true);
      toast.info('Taking longer than expected to connect...');
    }, 5000);

    try {
      const joinedRoomCode = await joinRoom(joinCode.toUpperCase(), playerName || null);
      logger.info('HomePage', 'Joined room, navigating to lobby', { roomCode: joinedRoomCode });
      navigate(`/lobby/${joinedRoomCode}`);
    } catch (error) {
      logger.error('HomePage', 'Failed to join room', error);
      toast.error('Failed to join room. Please check the code and try again.');
    } finally {
      clearTimeout(timeoutId);
      setIsConnecting(false);
      setConnectionTimeout(false);
    }
  };

  const handleRejoinRoom = async () => {
    if (!savedRoomSession) {
      toast.error('No saved room session found');
      return;
    }

    setIsConnecting(true);
    setConnectionTimeout(false);

    const timeoutId = setTimeout(() => {
      setConnectionTimeout(true);
      toast.info('Taking longer than expected to connect...');
    }, 5000);

    try {
      if (savedRoomSession.playerSlot !== null && savedRoomSession.playerSlot !== undefined) {
        // Rejoin active game
        logger.info('HomePage', 'Attempting to reconnect to active game', {
          roomCode: savedRoomSession.roomCode,
          playerSlot: savedRoomSession.playerSlot
        });
        await connectSocket();
        await reconnectToGame(savedRoomSession.roomCode, savedRoomSession.playerSlot);
        toast.success(`Reconnecting to game...`);
        navigate('/game');
      } else {
        // Rejoin lobby
        logger.info('HomePage', 'Attempting to rejoin lobby', {
          roomCode: savedRoomSession.roomCode
        });
        const nameToUse = savedRoomSession.playerName || playerName || `Player ${Math.floor(Math.random() * 1000)}`;
        const joinedCode = await joinRoom(savedRoomSession.roomCode, nameToUse);
        toast.success(`Rejoining room ${joinedCode}...`);
        navigate(`/lobby/${joinedCode}`);
      }
    } catch (error) {
      if (error.message.includes('no longer exists') || error.message.includes('not found')) {
        logger.info('HomePage', 'Room expired (all players left). Clearing saved session');
        clearRoomSession();
        setSavedRoomSession(null);
        toast.info('That game has ended. Start a new game or join another room.');
      } else {
        logger.error('HomePage', 'Failed to rejoin room', error);
        toast.error('Could not rejoin. Please create or join a different room.');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsConnecting(false);
      setConnectionTimeout(false);
    }
  };

  const handleMaxPlayersChange = (count) => {
    setMaxPlayers(count);
    setCubesPerPlayer(RECOMMENDED_CUBES[count]);
  };

  // Player setup screen for local games
  if (mode === 'local-setup') {
    return (
      <PlayerSetup
        onBack={() => setMode('menu')}
        onStart={handleStartLocal}
      />
    );
  }

  if (mode === 'menu') {
    const plaques = [
      { key: 'create', label: 'Create Online Room', seal: true, onClick: () => setMode('online-setup') },
      { key: 'local', label: 'Play Locally', onClick: () => setMode('local-setup') },
      { key: 'join', label: 'Join Room', onClick: () => setMode('join-setup') }
    ];

    return (
      <TableScreen>
        <div className="w-full max-w-3xl flex flex-col items-center">
          <BrandLogo />
          <p className="cc-tagline cc-enter text-center max-w-md" style={{ '--i': 3 }}>
            Get four in a row, but every cube has to stay connected. For 2–6 friends.
          </p>

          <nav className="mt-8 w-full max-w-[22rem] flex flex-col gap-3.5" aria-label="Main menu">
            {savedRoomSession && (
              <button
                type="button"
                onClick={handleRejoinRoom}
                disabled={isConnecting}
                aria-busy={isConnecting}
                className="cc-plaque cc-enter"
                style={{ '--i': 3 }}
              >
                <span className="cc-rejoin__ember" aria-hidden="true" />
                {isConnecting ? 'Rejoining…' : `Rejoin Last Room (${savedRoomSession.roomCode})`}
              </button>
            )}
            {plaques.map(({ key, label, seal, onClick }, i) => (
              <button
                key={key}
                type="button"
                onClick={onClick}
                className={`cc-plaque ${seal ? 'cc-plaque--seal' : ''} cc-enter`}
                style={{ '--i': i + 4 }}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="mt-6 cc-enter" style={{ '--i': 7 }}>
            <button type="button" onClick={() => setShowRules(true)} className="cc-plaque cc-plaque--quiet">
              <BookOpen size={16} strokeWidth={2.25} aria-hidden="true" />
              How to play
            </button>
          </div>
        </div>
        {showRules && <HowToPlay onClose={() => setShowRules(false)} />}
      </TableScreen>
    );
  }

  if (mode === 'online-setup') {
    return (
      <TableScreen>
        <SetupPanel title="Create Online Room" onBack={() => setMode('menu')} width="max-w-md sm:max-w-lg">
          {connectionError && <div className="cc-error" role="alert">{connectionError}</div>}

          <div className="cc-field">
            <label htmlFor="nickname-input" className="cc-label">
              Your nickname <span className="cc-hint">optional</span>
            </label>
            <input
              id="nickname-input"
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="cc-input"
              placeholder="Enter your nickname"
              maxLength={20}
              autoComplete="nickname"
            />
          </div>

          <ChoiceGroup
            label="Maximum players"
            options={Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => ({ value: MIN_PLAYERS + i, label: MIN_PLAYERS + i }))}
            value={maxPlayers}
            onChange={handleMaxPlayersChange}
          />

          <div className="cc-field">
            <label htmlFor="cubes-input" className="cc-label">
              Cubes per player: {cubesPerPlayer}
              <span className="cc-hint">recommended {RECOMMENDED_CUBES[maxPlayers]}</span>
            </label>
            <input
              id="cubes-input"
              type="range"
              min={8}
              max={20}
              value={cubesPerPlayer}
              onChange={(e) => setCubesPerPlayer(parseInt(e.target.value))}
              className="cc-range"
              style={{ '--fill': `${((cubesPerPlayer - 8) / 12) * 100}%` }}
            />
            <div className="cc-range-ends" aria-hidden="true"><span>8</span><span>20</span></div>
          </div>

          <ChoiceGroup
            label="Win condition"
            options={[WIN_CONDITIONS.MIN, 5, WIN_CONDITIONS.MAX].map((c) => ({ value: c, label: `${c} in a row` }))}
            value={winCondition}
            onChange={setWinCondition}
          />

          <div className="mt-7">
            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={isConnecting}
              aria-busy={isConnecting}
              className="cc-plaque cc-plaque--seal"
            >
              {isConnecting ? 'Connecting…' : 'Create Room'}
            </button>
          </div>

          <div className="cc-note">
            <p className="cc-note__title">How it works</p>
            <ol className="list-decimal pl-5 space-y-0.5">
              <li>Configure room settings and create room</li>
              <li>Share the 6-character code with friends</li>
              <li>Wait for players to join (min {MIN_PLAYERS})</li>
              <li>Start the game when ready!</li>
            </ol>
          </div>
        </SetupPanel>
      </TableScreen>
    );
  }

  if (mode === 'join-setup') {
    const codeReady = joinCode.length === 6;
    return (
      <TableScreen>
        <SetupPanel title="Join Room" onBack={() => setMode('menu')}>
          {connectionError && <div className="cc-error" role="alert">{connectionError}</div>}

          <div className="cc-field">
            <label htmlFor="room-code-input" className="cc-label">Room code</label>
            <input
              id="room-code-input"
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="······"
              className="cc-input cc-input--code"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </div>

          <div className="cc-field">
            <label htmlFor="join-nickname-input" className="cc-label">
              Your nickname <span className="cc-hint">optional</span>
            </label>
            <input
              id="join-nickname-input"
              type="text"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="cc-input"
              placeholder="Enter your nickname"
              maxLength={20}
              autoComplete="nickname"
            />
          </div>

          <div className="mt-7">
            <button
              type="button"
              onClick={handleJoinRoom}
              disabled={!codeReady || isConnecting}
              aria-busy={isConnecting}
              className="cc-plaque cc-plaque--seal"
            >
              {isConnecting ? 'Connecting…' : 'Join Room'}
            </button>
          </div>

          <div className="cc-note">
            <p className="cc-note__title">Tip</p>
            <p>Enter the 6-character code shared by the host to join their game room!</p>
          </div>
        </SetupPanel>
      </TableScreen>
    );
  }

  return null;
};

export default HomePage;
