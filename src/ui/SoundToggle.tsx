'use client';

import { useAppStore } from '@/store/useAppStore';

/** Sound is off until the visitor turns it on (browsers block autoplay anyway). */
export function SoundToggle({ label, on, off }: { label: string; on: string; off: string }) {
  const soundOn = useAppStore((s) => s.soundOn);
  const setSoundOn = useAppStore((s) => s.setSoundOn);
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={soundOn}
      onClick={() => setSoundOn(!soundOn)}
    >
      {label} <span className="sound-toggle__state">{soundOn ? on : off}</span>
    </button>
  );
}
