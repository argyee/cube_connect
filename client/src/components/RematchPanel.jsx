import React from 'react';
import { RotateCw } from 'lucide-react';
import { useGame } from '../context/useGame';

/**
 * Online games, after a win: everyone votes to play again. The new game
 * starts in the same room once every connected player has agreed.
 */
const RematchPanel = () => {
  const { rematchVotes, rematchNeeded, voteRematch, playerSlot, roomPlayers } = useGame();

  const iVoted = rematchVotes.includes(playerSlot);
  const nameOf = (slot) => roomPlayers.find(p => p.slot === slot)?.name || `Player ${slot + 1}`;
  const waitingOn = roomPlayers.filter(p => !rematchVotes.includes(p.slot)).map(p => p.name);
  const alone = rematchNeeded > 0 && rematchNeeded < 2;

  let status;
  if (alone) {
    status = 'Waiting for another player to come back...';
  } else if (rematchVotes.length === 0) {
    status = 'Play again in this room? Everyone has to agree.';
  } else if (iVoted) {
    status = `Waiting for ${waitingOn.join(', ') || 'everyone'} (${rematchVotes.length} of ${rematchNeeded || roomPlayers.length} ready)`;
  } else {
    status = `${rematchVotes.map(nameOf).join(', ')} ${rematchVotes.length === 1 ? 'wants' : 'want'} a rematch`;
  }

  return (
    <div className="mt-2 flex flex-col items-center gap-2" aria-live="polite">
      <p className="text-sm text-slate-600">{status}</p>
      <button
        onClick={() => voteRematch(!iVoted)}
        disabled={alone && !iVoted}
        aria-pressed={iVoted}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed ${
          iVoted ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-green-600 hover:bg-green-700 text-white'
        }`}
      >
        <RotateCw size={16} aria-hidden="true" />
        {iVoted ? 'Cancel rematch' : 'Play again'}
      </button>
    </div>
  );
};

export default RematchPanel;
