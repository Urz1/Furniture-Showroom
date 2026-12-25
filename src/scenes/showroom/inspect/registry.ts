/**
 * The pieces of the mounted rooms that can be picked up, keyed by Pickable.key. Furniture
 * registers each piece's object as it mounts (and removes it on unmount); the Inspector raycasts
 * against the current room's objects and moves the selected one.
 */
import type { Object3D } from 'three';
import type { Pickable } from './geometry';

export interface PieceEntry {
  pick: Pickable;
  /** The piece's group, the room's instanced chairs (pick.instance says which), or the hero
   *  table's root. */
  object: Object3D;
}

export const pieceRegistry = new Map<string, PieceEntry>();

/** Adds a piece; returns the matching removal (for an effect cleanup). */
export function registerPiece(pick: Pickable, object: Object3D): () => void {
  const entry: PieceEntry = { pick, object };
  pieceRegistry.set(pick.key, entry);
  return () => {
    if (pieceRegistry.get(pick.key) === entry) pieceRegistry.delete(pick.key);
  };
}
