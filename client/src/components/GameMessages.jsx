import React from 'react';
import { AlertCircle } from 'lucide-react';
import RematchPanel from './RematchPanel';

const GameMessages = ({
  invalidMoveMessage,
  isMovementPhase,
  selectedCube,
  winner,
  isOnlineMode,
  isYourTurn
}) => {
  if (winner) {
    return (
      <div className="text-center" role="status">
        <div className="cc-victory" style={{ color: winner.color, filter: 'brightness(1.25)' }}>
          <span style={{ fontFamily: 'Alegreya, Georgia, serif', fontWeight: 900, letterSpacing: 0 }}>{winner.name}</span> Wins!
        </div>
        {isOnlineMode && <RematchPanel />}
      </div>
    );
  }

  if (invalidMoveMessage) {
    return (
      <div className="cc-msg cc-msg--error" role="alert">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>{invalidMoveMessage}</span>
      </div>
    );
  }

  if (isOnlineMode && !isYourTurn) {
    return (
      <div className="cc-msg">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>Waiting for other player... Tap a square to ping it.</span>
      </div>
    );
  }

  if (isMovementPhase && !selectedCube) {
    return (
      <div className="cc-msg">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>Select one of your cubes to move</span>
      </div>
    );
  }

  if (selectedCube) {
    return (
      <div className="cc-msg">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>Click an empty square to move your cube</span>
      </div>
    );
  }

  // Online, always say something: if this line came and went with every turn,
  // the board below it would jump just as you go to tap a square
  if (isOnlineMode) {
    return (
      <div className="cc-msg">
        <AlertCircle size={16} className="flex-shrink-0" />
        <span>Your turn: tap a square to place a cube</span>
      </div>
    );
  }

  return null;
};

export default GameMessages;
