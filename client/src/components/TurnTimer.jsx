import React, { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';

const secondsUntil = (endsAt) => Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));

/**
 * Countdown for the current turn.
 * - Online: pass `endsAt` (deadline on this device's clock). It only displays the
 *   countdown; the server skips the turn when time runs out.
 * - Local: no `endsAt`; it counts down itself and calls `onTimeout`.
 */
const TurnTimer = ({
  isActive,
  timerSeconds,
  onTimeout,
  currentPlayer,
  players,
  endsAt
}) => {
  const isServerClock = typeof endsAt === 'number';
  const [timeLeft, setTimeLeft] = useState(isServerClock ? secondsUntil(endsAt) : timerSeconds);

  useEffect(() => {
    // Reset timer when turn changes (local) or the server deadline moves (online)
    setTimeLeft(isServerClock ? secondsUntil(endsAt) : timerSeconds);
  }, [currentPlayer, timerSeconds, endsAt, isServerClock]);

  useEffect(() => {
    if (!isActive || !isServerClock) return;
    const interval = setInterval(() => setTimeLeft(secondsUntil(endsAt)), 250);
    return () => clearInterval(interval);
  }, [isActive, isServerClock, endsAt]);

  useEffect(() => {
    if (!isActive || isServerClock || timeLeft <= 0) return;

    const interval = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          onTimeout && onTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, isServerClock, timeLeft, onTimeout]);

  if (!isActive) return null;

  const percentage = Math.min(100, (timeLeft / timerSeconds) * 100);
  // The last third of a short turn, or the last 10 seconds of a long one
  const isLowTime = timeLeft <= Math.min(10, Math.ceil(timerSeconds / 3));
  const player = players[currentPlayer];

  return (
    <div className={`cc-timer ${isLowTime ? 'is-low' : ''}`} role="timer" aria-label={`${timeLeft} seconds left in ${player?.name}'s turn`}>
      <Timer size={16} className={isLowTime ? 'animate-pulse' : ''} style={{ color: isLowTime ? 'var(--cc-ember)' : 'var(--cc-gold)' }} aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <span className="cc-timer__secs font-bold tabular-nums">{timeLeft}s</span>
          <span className="text-xs" style={{ color: 'var(--cc-bone-soft)' }}>{player?.name}&apos;s turn</span>
        </div>
        <div className="cc-timer__track">
          <div className="cc-timer__fill" style={{ width: `${percentage}%` }} />
        </div>
      </div>
    </div>
  );
};

export default TurnTimer;
