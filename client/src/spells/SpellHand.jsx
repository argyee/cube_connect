import React, { useEffect, useRef, useState } from 'react';
import { SPELLS, MAX_MANA, castBlocker } from '@shared/rules';

// Each spell's colour, for its card, its aim glow and its effects
export const SPELL_THEME = {
  fireball: { color: '#f97316', from: 'from-orange-500', to: 'to-red-600', verb: 'Tap an enemy cube to burn' },
  frost: { color: '#38bdf8', from: 'from-sky-400', to: 'to-blue-600', verb: 'Tap an enemy cube to freeze' },
  haste: { color: '#eab308', from: 'from-yellow-400', to: 'to-amber-600', verb: '' },
  ward: { color: '#facc15', from: 'from-amber-300', to: 'to-yellow-600', verb: 'Tap one of your cubes to ward' }
};

const BLOCKER_TEXT = {
  NO_MANA: (spell) => `Needs ${spell.cost} mana`,
  COOLDOWN: (_spell, left) => `Recharging · ${left}`,
  ALREADY_CAST: () => 'One spell a turn'
};

/** A row of mana orbs; a newly filled orb pops in. */
export const ManaOrbs = ({ mana = 0, size = 'md' }) => {
  const prev = useRef(mana);
  const [popFrom, setPopFrom] = useState(mana);
  useEffect(() => {
    setPopFrom(mana > prev.current ? prev.current : mana);
    prev.current = mana;
  }, [mana]);
  const dim = size === 'sm' ? 'w-1.5 h-1.5 sm:w-2 sm:h-2' : 'w-3 h-3 sm:w-3.5 sm:h-3.5';
  return (
    <span className="inline-flex items-center gap-0.5 sm:gap-1" aria-label={`${mana} of ${MAX_MANA} mana`} role="img">
      {Array.from({ length: MAX_MANA }, (_, i) => (
        <span
          key={`${i}-${i < mana && i >= popFrom ? mana : 'x'}`}
          className={`cc-mana-orb rounded-full ${dim} ${i < mana && i >= popFrom ? 'cc-mana-new' : ''}`}
          style={
            i < mana
              ? { background: 'radial-gradient(circle at 35% 30%, #f5d0fe, #a855f7 55%, #6b21a8)', boxShadow: '0 0 6px rgba(168,85,247,0.8)' }
              : { background: 'rgba(148,163,184,0.35)', boxShadow: 'inset 0 0 0 1px rgba(100,116,139,0.5)' }
          }
        />
      ))}
    </span>
  );
};

/**
 * The spell bar: whose hand this is, their mana, and their 3 cards. Tap a
 * card to cast it (Haste) or to aim it (the board then lights up the cubes it
 * can hit). Online it shows your own hand; in a hot-seat game, the hand of the
 * player whose turn it is.
 */
const SpellHand = ({ arcane, viewer, players, currentPlayer, isOnlineMode, winner, aiming, onPick, onCancel }) => {
  const hand = arcane.hands[viewer] ?? [];
  const player = players[viewer];
  const myTurn = currentPlayer === viewer && !winner;
  const mana = arcane.mana[viewer] ?? 0;
  const cooldowns = arcane.cooldowns[viewer] ?? {};

  // Cards drawn since last render slide in
  const prevHand = useRef(hand);
  const [newSlots, setNewSlots] = useState(new Set());
  useEffect(() => {
    const before = prevHand.current;
    prevHand.current = hand;
    if (before === hand) return;
    // A card was cast: the hand shifts left and a new card arrives at the end
    if (before.length === hand.length && before.join() !== hand.join()) setNewSlots(new Set([hand.length - 1]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand.join()]);

  const aimingSpell = aiming ? SPELLS[hand[aiming.card]] : null;
  const hasteLeft = myTurn && arcane.turn.extraActions > 0;

  let status;
  if (winner) status = null;
  else if (aimingSpell) status = SPELL_THEME[aimingSpell.id].verb;
  else if (hasteLeft) status = '⚡ Haste: one more place or move';
  else if (!myTurn) status = isOnlineMode ? `${players[currentPlayer]?.name}'s turn` : null;
  else if (arcane.turn.cast) status = 'Spell cast. Now place or move';
  else status = 'Cast a spell first, or just play';

  return (
    <div className="rounded-lg shadow-lg mb-2 sm:mb-4 p-2 sm:p-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white">
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-3 h-3 rounded flex-shrink-0" style={{ backgroundColor: player?.color }} />
          <span className="text-xs sm:text-sm font-semibold truncate">
            {isOnlineMode ? 'Your spells' : `${player?.name}'s spells`}
          </span>
          <ManaOrbs mana={mana} />
          <span className="text-[11px] text-violet-200 tabular-nums">{mana}/{MAX_MANA}</span>
        </div>
        <div className="flex items-center gap-2 text-[11px] sm:text-xs text-indigo-100" aria-live="polite">
          {status && <span className={hasteLeft ? 'cc-haste-pulse rounded px-1.5 py-0.5 bg-yellow-400/20 text-yellow-100 font-semibold' : ''}>{status}</span>}
          {aimingSpell && (
            <button
              type="button"
              onClick={onCancel}
              className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 font-semibold"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
        {hand.map((id, index) => {
          const spell = SPELLS[id];
          const theme = SPELL_THEME[id];
          const blocker = myTurn ? castBlocker(arcane, viewer, index) : 'NOT_YOUR_TURN';
          const ready = !blocker;
          const isAiming = aiming?.card === index;
          const reason = blocker && BLOCKER_TEXT[blocker]?.(spell, cooldowns[id]);
          return (
            <button
              key={`${index}-${id}`}
              type="button"
              disabled={!ready && !isAiming}
              onClick={() => (isAiming ? onCancel() : onPick(index))}
              aria-pressed={isAiming}
              title={spell.text}
              className={`cc-card ${newSlots.has(index) ? 'cc-card-new' : ''} ${ready ? 'cc-card-ready' : ''} ${isAiming ? 'cc-card-aiming' : ''}
                relative text-left rounded-lg p-1.5 sm:p-2.5 bg-gradient-to-br ${theme.from} ${theme.to} focus:outline-none focus:ring-2 focus:ring-white
                ${ready || isAiming ? 'shadow-lg' : 'opacity-45 saturate-50 cursor-not-allowed'}`}
              style={isAiming ? { boxShadow: `0 0 0 3px #fff, 0 0 18px ${theme.color}` } : undefined}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-lg sm:text-2xl leading-none drop-shadow" aria-hidden="true">{spell.icon}</span>
                <span
                  className="flex items-center justify-center rounded-full text-[11px] sm:text-xs font-bold w-5 h-5 sm:w-6 sm:h-6 bg-violet-950/70 ring-1 ring-violet-300/60"
                  title={`Costs ${spell.cost} mana`}
                >
                  {spell.cost}
                </span>
              </div>
              <div className="mt-1 text-xs sm:text-sm font-bold leading-tight drop-shadow-sm">{spell.name}</div>
              <div className="hidden sm:block mt-0.5 text-[11px] leading-snug text-white/90 line-clamp-2">{spell.text}</div>
              {reason && myTurn && (
                <div className="mt-1 text-[10px] sm:text-[11px] font-semibold text-white/90">{reason}</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default SpellHand;
