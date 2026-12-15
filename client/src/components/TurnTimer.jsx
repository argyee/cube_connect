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
    <div className="flex items-center gap-2 bg-slate-100 rounded-lg px-3 py-2">
      <Timer
        size={16}
        className={isLowTime ? 'text-red-600 animate-pulse' : 'text-slate-600'}
      />

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-semibold ${isLowTime ? 'text-red-600' : 'text-slate-700'}`}>
            {timeLeft}s
          </span>
          <span className="text-xs text-slate-500">
            ({player?.name}&apos;s turn)
          </span>
        </div>

        {/* Progress bar */}
        <div className="w-32 h-1.5 bg-slate-300 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ease-linear ${
              isLowTime ? 'bg-red-600' : 'bg-blue-600'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default TurnTimer;
