'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';

/**
 * The overlay a piece opens in over /pieces (an intercepted /pieces/[slug] route). A native modal
 * <dialog>: focus stays inside it, Esc closes it. Closing (Esc, the button, a tap on the backdrop)
 * goes back in history, so the URL and the page underneath return to where they were.
 */
export function DetailDialog({ children, close }: { children: ReactNode; close: string }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="detail-dialog"
      onCancel={(e) => {
        e.preventDefault();
        router.back();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) router.back();
      }}
    >
      <button type="button" className="detail-dialog__close" onClick={() => router.back()}>
        <span aria-hidden="true">×</span>
        <span className="sr-only">{close}</span>
      </button>
      {children}
    </dialog>
  );
}
