'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import type { SequenceTierConfig } from './config';
import { FrameSequence, detectFormats, loadSequenceManifest } from './FrameSequence';
import type { SequenceManifest } from './manifest';

const manifestCache = new Map<string, Promise<SequenceManifest>>();

/**
 * Load a sequence (public/sequences/<id>) for the current tier. Returns `count` players of the
 * same clip (elements use two, half a loop apart); they are disposed on unmount or tier change.
 */
export function useFrameSequence(
  id: string,
  count = 1,
  config?: Partial<SequenceTierConfig>,
  base = '/sequences',
): FrameSequence[] {
  const tier = useAppStore((s) => s.tier);
  const [players, setPlayers] = useState<FrameSequence[]>([]);
  const configKey = JSON.stringify(config ?? null);

  useEffect(() => {
    let alive = true;
    let made: FrameSequence[] = [];
    const url = `${base}/${id}`;
    let m = manifestCache.get(url);
    if (!m) {
      m = loadSequenceManifest(url);
      manifestCache.set(url, m);
    }
    Promise.all([m, detectFormats()])
      .then(([manifest, formats]) => {
        if (!alive) return;
        const cfg = JSON.parse(configKey) as Partial<SequenceTierConfig> | null;
        made = Array.from(
          { length: count },
          () => new FrameSequence(manifest, { base: url, tier, formats, config: cfg ?? undefined }),
        );
        setPlayers(made);
      })
      .catch((error: unknown) => {
        if (process.env.NODE_ENV !== 'production') console.info('[sequence] not loaded:', error);
      });
    return () => {
      alive = false;
      for (const p of made) p.dispose();
      setPlayers([]);
    };
  }, [id, count, tier, base, configKey]);

  return players;
}
