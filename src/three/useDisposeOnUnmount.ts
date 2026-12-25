import { useEffect } from 'react';

interface Disposable {
  dispose: () => void;
}

/**
 * Disposes hand-made three.js resources (created with `new`, not JSX) when the scene unmounts.
 * JSX-created geometries and materials are already disposed by R3F.
 */
export function useDisposeOnUnmount(...resources: (Disposable | null | undefined)[]): void {
  useEffect(
    () => () => {
      for (const r of resources) r?.dispose();
    },
    // Resources are created once per mount; disposing on unmount only is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
}
