'use client';

/**
 * The visitor's shortlist of saved photos: ids in localStorage, shared by every save button, the
 * tray, the viewer and the form through one tiny store (useSyncExternalStore). Nothing leaves the
 * device until the visitor sends the form.
 */
import { useSyncExternalStore } from 'react';

import { SHORTLIST_MAX } from './shortlistLimits';

const KEY = 'maika.shortlist.v1';

const EMPTY: readonly string[] = [];
let ids: readonly string[] = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();

function load(): void {
  if (loaded || typeof window === 'undefined') return;
  loaded = true;
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '[]') as unknown;
    if (Array.isArray(raw)) ids = raw.filter((v): v is string => typeof v === 'string');
  } catch {
    ids = EMPTY;
  }
  // Another tab saved or removed something.
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    loaded = false;
    load();
    emit();
  });
}

function emit(): void {
  for (const l of listeners) l();
}

function write(next: readonly string[]): void {
  ids = next.slice(-SHORTLIST_MAX);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Private mode or a full store: the list still works for this visit.
  }
  emit();
}

function subscribe(l: () => void): () => void {
  load();
  listeners.add(l);
  return () => listeners.delete(l);
}

const snapshot = () => {
  load();
  return ids;
};
const serverSnapshot = () => EMPTY;

/** The saved ids, oldest first (empty on the server and before hydration). */
export function useShortlist(): readonly string[] {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

export const shortlist = {
  has: (id: string) => snapshot().includes(id),
  toggle(id: string): boolean {
    const now = snapshot();
    const saved = !now.includes(id);
    write(saved ? [...now, id] : now.filter((v) => v !== id));
    return saved;
  },
  add(many: readonly string[]): void {
    const now = snapshot();
    write([...now, ...many.filter((v) => !now.includes(v))]);
  },
  remove(id: string): void {
    write(snapshot().filter((v) => v !== id));
  },
  clear(): void {
    write(EMPTY);
  },
};
