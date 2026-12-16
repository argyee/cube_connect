import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/useGame';
import Game from '../components/Game';
import { loadGameState, loadRoomSession } from '../utils/sessionStorage';

const GamePage = () => {
  const navigate = useNavigate();
  const { gameStarted, isOnlineMode, isRestoringSession, gameNumber } = useGame();

  useEffect(() => {
    // After a refresh, the saved game is being restored: wait for it
    if (isRestoringSession) return;

    // If game is not started and user accessed this page directly,
    // check for saved session
    if (!gameStarted && !isOnlineMode) {
      const savedGameState = loadGameState();
      const savedRoomSession = loadRoomSession();

      // If there's a saved room session, they might be rejoining
      if (savedRoomSession && savedRoomSession.roomCode) {
        navigate(`/lobby/${savedRoomSession.roomCode}`);
        return;
      }

      // If no saved game state, redirect to home
      if (!savedGameState) {
        navigate('/');
      }
    }
  }, [gameStarted, isOnlineMode, isRestoringSession, navigate]);

  // If user hasn't started a game, show loading
  if (!gameStarted) {
    return (
      <div className="cc-table flex items-center justify-center">
        <p className="italic text-xl" style={{ color: 'var(--cc-bone-soft)' }}>Loading…</p>
      </div>
    );
  }

  // A new key per game, so a rematch starts with fresh move history and clock
  return <Game key={gameNumber} />;
};

export default GamePage;