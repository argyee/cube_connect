import React from 'react';
import { Flame, Snowflake, Zap, Shield, Sparkles } from 'lucide-react';

// One drawn icon per spell, in place of the emoji the rules module carries
const ICONS = { fireball: Flame, frost: Snowflake, haste: Zap, ward: Shield };

/** The icon for a spell id, drawn in the current text colour. */
const SpellIcon = ({ id, size = 18, strokeWidth = 2.25, ...rest }) => {
  const Icon = ICONS[id] || Sparkles;
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" {...rest} />;
};

export default SpellIcon;
