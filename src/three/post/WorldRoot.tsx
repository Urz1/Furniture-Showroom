'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import type { Group } from 'three';
import { registerWorld, type RootId } from './worlds';

/** Wraps a world's content so the hand-over renderer can show or hide it per render pass. */
export function WorldRoot({ id, children }: { id: RootId; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useEffect(() => {
    if (!ref.current) return;
    return registerWorld(id, ref.current);
  }, [id]);
  return <group ref={ref}>{children}</group>;
}
