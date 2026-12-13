import React, { useEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

const SEEN_KEY = 'cubeConnectSeenRules';

/** True until the player has opened or dismissed the rules once on this device. */
export const shouldShowRulesOnFirstVisit = () => {
  try {
    return localStorage.getItem(SEEN_KEY) !== 'true';
  } catch {
    return false;
  }
};

const markRulesSeen = () => {
  try {
    localStorage.setItem(SEEN_KEY, 'true');
  } catch {
    // Storage unavailable (private mode): the rules may show again, which is fine
  }
};

const BLUE = '#3b82f6';
const RED = '#ef4444';

/**
 * A 5x5 corner of the board. `cubes` maps "row,col" to a colour; `marks` maps
 * "row,col" to win | ok | no | from (empty, dashed) | to (just moved).
 */
const MiniBoard = ({ cubes, marks = {}, label }) => (
  <div
    role="img"
    aria-label={label}
    className="grid grid-cols-5 gap-1 p-2 bg-slate-100 rounded-lg w-max mx-auto"
  >
    {Array.from({ length: 25 }, (_, i) => {
      const key = `${Math.floor(i / 5)},${i % 5}`;
      const color = cubes[key];
      const mark = marks[key];
      return (
        <div
          key={key}
          className={`w-9 h-9 rounded-md flex items-center justify-center text-sm font-bold ${
            color ? '' : 'bg-white'
          } ${mark === 'win' ? 'ring-4 ring-green-400' : ''} ${
            mark === 'from' ? 'border-2 border-dashed border-blue-400' : ''
          } ${mark === 'to' ? 'ring-2 ring-offset-1 ring-blue-300' : ''}`}
          style={color ? { backgroundColor: color } : undefined}
        >
          {mark === 'ok' && <span className="text-green-600">✓</span>}
          {mark === 'no' && <span className={color ? 'text-white' : 'text-red-600'}>✗</span>}
        </div>
      );
    })}
  </div>
);

const STEPS = [
  {
    title: 'Get cubes in a row',
    text: 'Line up 4, 5 or 6 of your cubes (whatever the game was set to) across, down or diagonally. The first player to do it wins.',
    board: {
      cubes: { '0,0': BLUE, '1,1': BLUE, '2,2': BLUE, '3,3': BLUE, '1,0': RED, '2,1': RED, '3,2': RED },
      marks: { '0,0': 'win', '1,1': 'win', '2,2': 'win', '3,3': 'win' },
      label: 'Blue has four cubes in a diagonal line and wins'
    }
  },
  {
    title: 'Place a cube on your turn',
    text: 'Players take turns placing one cube. Every new cube must touch a cube already on the board, side to side (not just corner to corner).',
    board: {
      cubes: { '2,1': BLUE, '2,2': RED, '2,3': BLUE },
      marks: { '1,2': 'ok', '3,2': 'ok', '0,0': 'no', '3,4': 'no' },
      label: 'Squares next to a cube are allowed; squares touching nothing, or only a corner, are not'
    }
  },
  {
    title: 'Then move your cubes',
    text: 'Once you have placed all your cubes, each turn you move one of yours to any empty square (dashed: where it was). It still has to land touching another cube.',
    board: {
      cubes: { '2,1': BLUE, '2,2': RED, '1,2': BLUE, '3,2': RED },
      marks: { '2,3': 'from', '1,2': 'to' },
      label: 'Blue has moved a cube from the right end to the square above the middle'
    }
  },
  {
    title: 'Keep every cube connected',
    text: 'All cubes on the board must stay joined in one group. You can’t pick up a cube that would split the group in two.',
    board: {
      cubes: { '2,0': BLUE, '2,1': RED, '2,2': BLUE, '2,3': RED, '2,4': BLUE },
      marks: { '2,2': 'no', '2,4': 'ok' },
      label: 'The middle blue cube holds the row together and cannot move; the end blue cube can'
    }
  }
];

/**
 * The rules in four short illustrated steps. Shown once on a player's first
 * visit, and any time from the "How to play" buttons.
 */
const HowToPlay = ({ onClose }) => {
  const [step, setStep] = useState(0);
  const dialogRef = useRef(null);
  const isLast = step === STEPS.length - 1;
  const { title, text, board } = STEPS[step];

  const close = () => {
    markRulesSeen();
    onClose();
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'ArrowRight') setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={close}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        tabIndex={-1}
        className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            How to play · {step + 1} of {STEPS.length}
          </p>
          <button onClick={close} className="text-slate-400 hover:text-slate-700" aria-label="Close how to play">
            <X size={20} />
          </button>
        </div>
        <h2 id="how-to-play-title" className="text-xl font-bold text-slate-800 mb-4">{title}</h2>

        <MiniBoard {...board} />
        <p className="text-sm text-slate-700 mt-4 min-h-[4.5rem]">{text}</p>

        <div className="flex items-center justify-between mt-4">
          <button
            onClick={() => setStep(step - 1)}
            disabled={step === 0}
            className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-100 disabled:invisible"
          >
            <ChevronLeft size={16} aria-hidden="true" /> Back
          </button>
          <div className="flex gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span key={s.title} className={`w-2 h-2 rounded-full ${i === step ? 'bg-blue-600' : 'bg-slate-300'}`} />
            ))}
          </div>
          {isLast ? (
            <button onClick={close} className="px-4 py-2 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white">
              Got it
            </button>
          ) : (
            <button
              onClick={() => setStep(step + 1)}
              className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white"
            >
              Next <ChevronRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default HowToPlay;
