'use client';

import { useAppStore } from '@/store/useAppStore';

/**
 * Sound is off until the visitor turns it on (browsers block autoplay anyway). On narrow phones
 * the words give way to a speaker icon (globals.css), the button's name stays the same.
 */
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
      <svg className="sound-toggle__icon" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M3 7.5h3l4-3.5v12l-4-3.5H3z" fill="currentColor" />
        {soundOn ? (
          <path
            d="M13 7a4 4 0 0 1 0 6M15.5 4.5a7.5 7.5 0 0 1 0 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M13 7.5l5 5M18 7.5l-5 5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className="sound-toggle__text">
        {label} <span className="sound-toggle__state">{soundOn ? on : off}</span>
      </span>
    </button>
  );
}
