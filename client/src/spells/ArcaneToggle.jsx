import React from 'react';
import { SPELL_IDS } from '@shared/rules';
import { Sparkles } from 'lucide-react';
import SpellIcon from './SpellIcon';

/**
 * The Arcane switch, next to the mode picker: spells on top of any mode.
 * Read-only for everyone but the host online.
 */
const ArcaneToggle = ({ enabled, onChange, disabled = false, hint }) => (
  <button
    type="button"
    role="switch"
    aria-checked={enabled}
    disabled={disabled}
    onClick={() => onChange(!enabled)}
    title={disabled ? 'Only the host can change this' : 'Switch spells on or off'}
    className="cc-arcane disabled:cursor-default"
  >
    <span className="cc-arcane-sigil" aria-hidden="true"><Sparkles size={16} strokeWidth={2} /></span>
    <span className="cc-arcane-text">
      <span className="cc-arcane-title">Arcane</span>
      <span className="cc-arcane-hint">
        {hint ?? 'Spells: 3 random cards each, 1 mana a turn'}
        <span className="cc-arcane-icons inline-flex gap-1.5 align-middle" aria-hidden="true">{SPELL_IDS.map(id => <SpellIcon key={id} id={id} size={14} />)}</span>
      </span>
    </span>
    <span className="cc-arcane-switch" aria-hidden="true"><span /></span>
  </button>
);

export default ArcaneToggle;
