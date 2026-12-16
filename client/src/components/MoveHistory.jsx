import React from 'react';
import { ScrollText } from 'lucide-react';
import { getPlayerName, getPlayerColor, formatPosition } from '../utils/playerUtils';
import { SPELLS } from '@shared/rules';
import SpellIcon from '../spells/SpellIcon';

const MoveHistory = ({ moves, players }) => {
  return (
    <section className="cc-slab p-4 w-full flex flex-col" aria-label="Move history">
      <div className="flex items-center gap-2 mb-3">
        <ScrollText size={18} className="cc-stat__icon" aria-hidden="true" />
        <h3 className="cc-slab__title">Move History</h3>
        <span className="cc-slab__count">
          {moves.length} {moves.length === 1 ? 'move' : 'moves'}
        </span>
      </div>
      <div className="cc-divider mb-2" />

      <div className="flex-1 overflow-y-auto space-y-0.5">
        {moves.length === 0 ? (
          <div className="text-center italic py-8" style={{ color: 'var(--cc-bone-soft)' }}>
            No moves yet
          </div>
        ) : (
          moves.map((move, index) => (
            <div key={index} className="cc-move">
              <span className="cc-move__n">{index + 1}.</span>
              <span className="cc-chip__piece" style={{ '--pc': getPlayerColor(move.playerId, players), width: 12, height: 12 }} aria-hidden="true" />
              <span className="flex-shrink-0">{getPlayerName(move.playerId, players)}</span>
              {move.type === 'cast' ? (
                <span className="cc-move__spell">
                  <SpellIcon id={move.spell} size={14} className="inline -mt-0.5 mr-1" />{SPELLS[move.spell]?.name}
                  {move.row !== undefined && <span> → {formatPosition(move.row, move.col)}</span>}
                </span>
              ) : (
                <span className="cc-move__at">{formatPosition(move.row, move.col)}</span>
              )}
              {move.type === 'move' && (
                <span className="cc-move__from">← {formatPosition(move.fromRow, move.fromCol)}</span>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};

export default MoveHistory;
