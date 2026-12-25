'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/store/useAppStore';
import { acquireElementClip, type ElementClip } from './ElementClip';

/** The shared GPU clip for public/sequences/<id> at the current tier (null while it starts, or
 *  when `id` is null: nothing loads). */
export function useElementClip(id: string | null, base = '/sequences'): ElementClip | null {
  const tier = useAppStore((s) => s.tier);
  const [clip, setClip] = useState<ElementClip | null>(null);
  useEffect(() => {
    if (!id) return;
    let alive = true;
    const handle = acquireElementClip(id, tier, undefined, base);
    handle.clip
      .then((c) => {
        if (alive) setClip(c);
      })
      .catch((error: unknown) => {
        if (process.env.NODE_ENV !== 'production') console.info('[element] not loaded:', error);
      });
    return () => {
      alive = false;
      setClip(null);
      handle.release();
    };
  }, [id, tier, base]);
  return clip;
}
