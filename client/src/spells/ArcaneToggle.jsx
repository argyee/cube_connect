import React from 'react';
import { SPELLS, SPELL_IDS } from '@shared/rules';

/**
 * The Arcane switch, next to the mode picker: spells on top of any mode.
 * Read-only for everyone but the host online.
 */
const ArcaneToggle = ({ enabled, onChange, disabled = false, hint, variant }) => (
  variant === 'table' ? (
    // The candlelit setup screen's look
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={disabled}
      onClick={() => onChange(!enabled)}
      className="cc-arcane"
    >
      <span className="cc-arcane-sigil" aria-hidden="true">✦</span>
      <span className="cc-arcane-text">
        <span className="cc-arcane-title">Arcane</span>
        <span className="cc-arcane-hint">
          {hint ?? 'Spells: 3 random cards each, 1 mana a turn'}
          <span className="cc-arcane-icons" aria-hidden="true">{SPELL_IDS.map(id => SPELLS[id].icon).join(' ')}</span>
        </span>
      </span>
      <span className="cc-arcane-switch" aria-hidden="true"><span /></span>
    </button>
  ) : (
  <button
    type="button"
    role="switch"
    aria-checked={enabled}
    disabled={disabled}
    onClick={() => onChange(!enabled)}
    title={disabled ? 'Only the host can change this' : 'Switch spells on or off'}
    className={`mt-3 w-full flex items-center gap-3 rounded-lg p-2.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-violet-400 ${
      enabled
        ? 'bg-gradient-to-r from-violet-700 to-indigo-700 text-white shadow-md'
        : 'bg-slate-50 text-slate-700'
    } ${disabled ? 'cursor-default' : enabled ? 'hover:from-violet-600 hover:to-indigo-600' : 'hover:bg-violet-50'}`}
  >
    <span className="text-xl leading-none" aria-hidden="true">✨</span>
    <span className="flex-1 min-w-0">
      <span className="block text-sm font-bold">Arcane</span>
      <span className={`block text-[11px] sm:text-xs leading-snug ${enabled ? 'text-violet-100' : 'text-slate-500'}`}>
        {hint ?? 'Spells: 3 random cards each, 1 mana a turn'}
        <span className="ml-1" aria-hidden="true">
          {SPELL_IDS.map(id => SPELLS[id].icon).join(' ')}
        </span>
      </span>
    </span>
    <span
      aria-hidden="true"
      className={`relative inline-block w-10 h-6 rounded-full transition-colors flex-shrink-0 ${enabled ? 'bg-amber-400' : 'bg-slate-300'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-4' : ''}`}
      />
    </span>
  </button>
  )
);

export default ArcaneToggle;
