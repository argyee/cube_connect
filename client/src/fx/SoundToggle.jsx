import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useMuted } from './sound';

/** Mute button for the game's sounds; remembered on this device. */
const SoundToggle = () => {
  const [muted, setMuted] = useMuted();
  return (
    <button
      type="button"
      onClick={() => setMuted(!muted)}
      aria-pressed={muted}
      title={muted ? 'Sound off: tap to turn it on' : 'Sound on: tap to mute'}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
    >
      {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
    </button>
  );
};

export default SoundToggle;
