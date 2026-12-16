import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useGame } from '../context/useGame';
import Lobby from '../components/Lobby';
import { TableScreen, SetupPanel } from '../components/TableScreen';
import { loadRoomSession, clearRoomSession } from '../utils/sessionStorage';
import logger from '../utils/logger';

const LobbyPage = () => {
  const navigate = useNavigate();
  const { code } = useParams();
  const { 
    isInRoom, 
    roomCode, 
    gameStarted, 
    isOnlineMode, 
    joinRoom,
    connectSocket,
    connectionError,
    socket,
    isRestoringSession
  } = useGame();
  const [isRejoining, setIsRejoining] = useState(false);
  const [hasAttemptedRejoin, setHasAttemptedRejoin] = useState(false);
  const [rejoinError, setRejoinError] = useState(null);
  const [isMounted, setIsMounted] = useState(true);
  // Opened from an invite link for a room this player isn't in yet
  const [isInvite, setIsInvite] = useState(false);
  const [inviteName, setInviteName] = useState(() => localStorage.getItem('cubeConnectPlayerName') || '');
  const [inviteError, setInviteError] = useState(null);
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    logger.debug('LobbyPage', 'Component mounted');
    
    return () => {
      setIsMounted(false);
      logger.debug('LobbyPage', 'Component unmounted');
    };
  }, []);

  useEffect(() => {
    // A game in progress is being restored after a refresh: let that finish
    if (isRestoringSession) return;

    if (isInRoom && roomCode === code) {
      logger.debug('LobbyPage', 'Already in matching room', { roomCode, code });
      setRejoinError(null);
      return;
    }

    if (hasAttemptedRejoin && roomCode !== code) {
      logger.debug('LobbyPage', 'Room code changed, resetting rejoin flag', { oldCode: roomCode, newCode: code });
      setHasAttemptedRejoin(false);
      return;
    }

    if (hasAttemptedRejoin) {
      return;
    }

    const savedRoomSession = loadRoomSession();

    // An invite link for a room we have no session for: ask to join it
    if (code && savedRoomSession?.roomCode !== code.toUpperCase()) {
      logger.info('LobbyPage', 'Opened an invite link', { code });
      setIsInvite(true);
      return;
    }
    
    const codeFromParams = savedRoomSession?.roomCode;

    if (!codeFromParams) {
      logger.info('LobbyPage', 'No room code available, redirecting to home');
      navigate('/');
      return;
    }

    const attemptRejoin = async () => {
      logger.info('LobbyPage', 'Attempting to rejoin room', { roomCode: codeFromParams });
      setIsRejoining(true);
      setRejoinError(null);
      setHasAttemptedRejoin(true);
      try {
        await connectSocket();
        const playerName = savedRoomSession?.playerName || null;
        await joinRoom(codeFromParams, playerName);
        logger.info('LobbyPage', 'Successfully rejoined room', { roomCode: codeFromParams });
      } catch (error) {
        logger.warn('LobbyPage', 'Failed to rejoin room', { roomCode: codeFromParams, error: error.message });
        if (!isMounted) return;
        
        // Determine error message based on error type
        const errorMsg = error.message || 'Unknown error';
        let displayMessage = 'Failed to rejoin room. ';
        
        if (errorMsg.includes('Room not found') || errorMsg.includes('not found')) {
          displayMessage = 'This room has expired or does not exist. ';
        } else if (errorMsg.includes('timeout')) {
          displayMessage = 'Could not connect to room. ';
        }
        
        displayMessage += 'Redirecting to home...';
        setRejoinError(displayMessage);
        
        logger.info('LobbyPage', 'Clearing session and redirecting after rejoin failure', { error: errorMsg });
        clearRoomSession();
        
        if (socket) {
          socket.disconnect();
        }
        
        setTimeout(() => {
          if (isMounted) navigate('/');
        }, 2500);
      } finally {
        if (isMounted) {
          setIsRejoining(false);
        }
      }
    };

    attemptRejoin();
  }, [code, isInRoom, roomCode, joinRoom, connectSocket, navigate, hasAttemptedRejoin, isMounted, socket, isRestoringSession]);

  useEffect(() => {
    if (gameStarted && isOnlineMode) {
      logger.info('LobbyPage', 'Game started, navigating to game page', { roomCode });
      navigate(`/game/${roomCode}`);
    }
  }, [gameStarted, isOnlineMode, roomCode, navigate]);

  const handleInviteJoin = async () => {
    setIsJoining(true);
    setInviteError(null);
    try {
      const name = inviteName.trim();
      if (name) localStorage.setItem('cubeConnectPlayerName', name);
      await connectSocket();
      await joinRoom(code.toUpperCase(), name || null);
      setIsInvite(false);
    } catch (error) {
      const message = error.message || 'Could not join the room';
      logger.warn('LobbyPage', 'Invite join failed', { code, error: message });
      setInviteError(
        /not found|Invalid room code/i.test(message)
          ? 'This room has expired or does not exist.'
          : message === 'Game already started'
            ? 'This game has already started.'
            : message
      );
    } finally {
      setIsJoining(false);
    }
  };

  if (isInvite && !isInRoom) {
    return (
      <TableScreen>
        <SetupPanel title="You’re invited to play">
          <p className="mt-4 text-center" style={{ color: 'var(--cc-bone-soft)' }}>
            Join room <span className="font-bold tracking-widest" style={{ color: 'var(--cc-gold)' }}>{code.toUpperCase()}</span> in Cube Connect.
          </p>
          <div className="cc-field">
            <label htmlFor="invite-nickname-input" className="cc-label">
              Your nickname <span className="cc-hint">optional</span>
            </label>
            <input
              id="invite-nickname-input"
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !isJoining) handleInviteJoin(); }}
              placeholder="Enter your nickname"
              maxLength={20}
              autoComplete="nickname"
              className="cc-input"
            />
          </div>
          {inviteError && <div className="cc-error" role="alert">{inviteError}</div>}
          <div className="mt-7">
            <button onClick={handleInviteJoin} disabled={isJoining} aria-busy={isJoining} className="cc-plaque cc-plaque--seal">
              {isJoining ? 'Joining…' : 'Join Room'}
            </button>
          </div>
          <div className="mt-3 flex justify-center">
            <button onClick={() => navigate('/')} className="cc-back" style={{ margin: 0 }}>
              Go to Home
            </button>
          </div>
        </SetupPanel>
      </TableScreen>
    );
  }

  const waitScreen = (title, body) => (
    <TableScreen>
      <SetupPanel title={title}>
        <div className="mt-5 text-center" style={{ color: 'var(--cc-bone-soft)' }} aria-live="polite">{body}</div>
      </SetupPanel>
    </TableScreen>
  );
  const spinner = (
    <span
      className="inline-block h-8 w-8 animate-spin rounded-full border-[3px] border-solid motion-reduce:animate-none"
      style={{ borderColor: 'var(--cc-gold) transparent var(--cc-gold-dim) var(--cc-gold-dim)' }}
      aria-hidden="true"
    />
  );

  // Loading state while rejoining
  if (isRejoining) {
    return waitScreen('Rejoining room…', (
      <>
        {spinner}
        {rejoinError && <div className="cc-error" role="alert">{rejoinError}</div>}
        {connectionError && !rejoinError && <p className="cc-warn mt-3 text-sm">{connectionError}</p>}
      </>
    ));
  }

  // If not in room yet, show loading (this happens when rejoin completes but state hasn't updated yet)
  if (!isInRoom) {
    if (rejoinError) {
      return waitScreen('Room Not Found', (
        <>
          <div className="cc-error" role="alert">{rejoinError}</div>
          <div className="mt-6">
            <button onClick={() => navigate('/')} className="cc-plaque cc-plaque--seal">Go to Home</button>
          </div>
        </>
      ));
    }
    return waitScreen('Loading lobby…', spinner);
  }

  return <Lobby />;
};

export default LobbyPage;
