'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { SHORTLIST_UI, VIEWER } from './config';
import { parseShared, SEND_PARAM, SHARE_PARAM, type GalleryPhoto } from './gallery';
import { Heart } from './Heart';
import { Tibeb } from '../Tibeb';
import { SaveButton } from './SaveButton';
import { shortlist, useShortlist } from './shortlist';

export interface GalleryText {
  gallery: {
    open: string;
    close: string;
    previous: string;
    next: string;
    counter: string;
    ask: string;
    hint: string;
  };
  shortlist: {
    save: string;
    saved: string;
    saveLabel: string;
    unsaveLabel: string;
    open: string;
    title: string;
    empty: string;
    note: string;
    send: string;
    share: string;
    copied: string;
    shareTitle: string;
    clear: string;
    close: string;
    shared: string;
    keep: string;
  };
}

/**
 * The collections page's photo viewer and shortlist, mounted once. Every plate is a server-rendered
 * button with data-open="<photo id>"; a click anywhere on one opens the viewer here (event
 * delegation, so the page's photos stay server HTML).
 *
 * - Viewer: a modal <dialog>, swipe or arrow keys to turn, swipe down or Escape to close, the
 *   phone's Back button closes it too. Save and "Ask about this" on every photo.
 * - Shortlist: a "Saved · n" pill once something is saved, opening a tray to review, send to
 *   Maika (the form below, shortlist attached) or share as a link.
 * - A shared link (?saved=a,b) opens the tray on those photos, with "Keep these".
 */
export function Gallery({
  photos,
  text,
  baseHref,
}: {
  photos: GalleryPhoto[];
  text: GalleryText;
  /** The page's path ("/collections"), for Ask and Send links. */
  baseHref: string;
}) {
  const byId = useMemo(() => new Map(photos.map((p, i) => [p.id, i])), [photos]);
  const known = useMemo(() => new Set(byId.keys()), [byId]);
  // Saved ids this page knows (a photo removed since is skipped).
  const all = useShortlist();
  const saved = useMemo(() => all.filter((id) => known.has(id)), [all, known]);
  const shared = parseShared(useSearchParams().get(SHARE_PARAM), known);

  const [index, setIndex] = useState<number | null>(null);
  const [tray, setTray] = useState<'mine' | 'shared' | null>(shared.length ? 'shared' : null);
  const viewer = useRef<HTMLDialogElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  /** The viewer added a history entry (closing it then goes back one). */
  const pushed = useRef(false);

  const open = useCallback(
    (id: string) => {
      const i = byId.get(id);
      if (i !== undefined) setIndex(i);
    },
    [byId],
  );
  const close = useCallback(() => setIndex(null), []);
  const turn = useCallback(
    (step: number) =>
      setIndex((i) => (i === null ? i : (i + step + photos.length) % photos.length)),
    [photos.length],
  );

  // Plates open the viewer (delegated: the plates are server HTML).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest<HTMLElement>('[data-open]');
      if (!el?.dataset.open) return;
      e.preventDefault();
      open(el.dataset.open);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);

  // Show or hide the viewer dialog, with a history entry so Back closes it.
  const isOpen = index !== null;
  useEffect(() => {
    const d = viewer.current;
    if (!d) return;
    if (isOpen && !d.open) {
      if (drawer.current?.open) drawer.current.close();
      d.showModal();
      history.pushState({ gallery: true }, '');
      pushed.current = true;
    } else if (!isOpen && d.open) {
      d.close();
    }
    if (!isOpen && pushed.current) {
      pushed.current = false;
      history.back();
    }
  }, [isOpen]);
  useEffect(() => {
    const onPop = () => {
      pushed.current = false;
      setIndex(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // Keep the page still behind the viewer and the tray.
  useEffect(() => {
    document.documentElement.classList.toggle('gallery-open', isOpen || tray !== null);
  }, [isOpen, tray]);

  // Show or hide the tray.
  useEffect(() => {
    const d = drawer.current;
    if (!d) return;
    if (tray && !d.open && !isOpen) d.showModal();
    else if (!tray && d.open) d.close();
  }, [tray, isOpen]);

  // Load the neighbours of the open photo in the background.
  useEffect(() => {
    if (index === null) return;
    for (let k = -VIEWER.preload; k <= VIEWER.preload; k++) {
      if (k === 0) continue;
      const p = photos[(index + k + photos.length) % photos.length]!;
      const img = new Image();
      img.sizes = VIEWER.sizes;
      img.srcset = p.webp;
      img.src = p.src;
    }
  }, [index, photos]);

  // Swipe in the viewer.
  const start = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    start.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    if (ax > VIEWER.swipePx && ax > VIEWER.swipeRatio * ay) turn(dx < 0 ? 1 : -1);
    else if (dy > VIEWER.swipePx && ay > VIEWER.swipeRatio * ax) close();
  };

  const photo = index === null ? null : photos[index]!;
  const g = text.gallery;
  const s = text.shortlist;
  const trayIds = tray === 'shared' ? shared : saved;
  const trayPhotos = trayIds.map((id) => photos[byId.get(id)!]!).filter(Boolean);

  return (
    <>
      <dialog
        ref={viewer}
        className="viewer"
        aria-label={photo?.collection}
        onClose={close}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') turn(1);
          else if (e.key === 'ArrowLeft') turn(-1);
        }}
        onClick={(e) => {
          // A click on the backdrop (the dialog itself, outside the photo) closes it.
          if (e.target === e.currentTarget) close();
        }}
      >
        {photo && (
          <>
            <div className="viewer__bar">
              <p className="viewer__where">
                <span>{photo.collection}</span>
                <span className="viewer__am" lang="am">
                  {photo.amharic}
                </span>
                <span className="viewer__count">
                  {g.counter
                    .replace('{n}', String(index! + 1))
                    .replace('{total}', String(photos.length))}
                </span>
              </p>
              <button type="button" className="viewer__close" onClick={close} autoFocus>
                <span aria-hidden="true">×</span>
                <span className="sr-only">{g.close}</span>
              </button>
            </div>
            <div
              className="viewer__stage"
              onPointerDown={onDown}
              onPointerUp={onUp}
              onPointerCancel={() => (start.current = null)}
              onClick={(e) => {
                if (e.target === e.currentTarget) close();
              }}
            >
              <picture key={photo.id}>
                <source type="image/avif" srcSet={photo.avif} sizes={VIEWER.sizes} />
                <source type="image/webp" srcSet={photo.webp} sizes={VIEWER.sizes} />
                <img
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  decoding="async"
                  style={{ backgroundColor: photo.color, backgroundImage: `url(${photo.blur})` }}
                />
              </picture>
              <button
                type="button"
                className="viewer__turn viewer__turn--prev"
                onClick={() => turn(-1)}
                aria-label={g.previous}
              >
                <span aria-hidden="true">←</span>
              </button>
              <button
                type="button"
                className="viewer__turn viewer__turn--next"
                onClick={() => turn(1)}
                aria-label={g.next}
              >
                <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className="viewer__caption">
              <span className="viewer__title">{photo.title}</span>
              <span className="viewer__note">{photo.note}</span>
            </p>
            <div className="viewer__actions">
              <SaveButton
                id={photo.id}
                name={photo.alt}
                text={s}
                className="viewer__save"
                showLabel
              />
              <Link
                className="viewer__ask"
                href={`${baseHref}?ask=${photo.category}#contact`}
                scroll={false}
                replace
                onClick={() => {
                  // The link replaces the viewer's history entry instead of going back over it.
                  pushed.current = false;
                  close();
                }}
              >
                {g.ask}
              </Link>
              <p className="viewer__hint" aria-hidden="true">
                {g.hint}
              </p>
            </div>
          </>
        )}
      </dialog>

      {saved.length > 0 && tray === null && !isOpen && (
        <button type="button" className="saved-pill" onClick={() => setTray('mine')}>
          <Heart filled />
          <span>{s.open}</span>
          <span className="saved-pill__count">{saved.length}</span>
        </button>
      )}

      <dialog
        ref={drawer}
        className="tray"
        aria-labelledby="tray-title"
        onClose={() => setTray(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setTray(null);
        }}
      >
        {tray && (
          <div className="tray__inner">
            <Tibeb className="tray__tibeb" />
            <header className="tray__head">
              <h2 id="tray-title">{tray === 'shared' ? s.shared : s.title}</h2>
              <button type="button" className="tray__close" onClick={() => setTray(null)}>
                {s.close}
              </button>
            </header>
            {trayPhotos.length === 0 ? (
              <p className="tray__empty">{s.empty}</p>
            ) : (
              <ul className="tray__grid">
                {trayPhotos.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="tray__photo"
                      onClick={() => {
                        setTray(null);
                        open(p.id);
                      }}
                      aria-label={g.open.replace('{name}', p.alt)}
                    >
                      <picture>
                        <img
                          src={p.thumb}
                          alt=""
                          loading="lazy"
                          style={{ backgroundColor: p.color }}
                        />
                      </picture>
                    </button>
                    {tray === 'mine' && (
                      <SaveButton id={p.id} name={p.alt} text={s} className="tray__remove" />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {tray === 'mine' ? (
              <>
                <p className="tray__note">{s.note}</p>
                {saved.length > 0 && (
                  <div className="tray__actions">
                    <Link
                      className="tray__send"
                      href={`${baseHref}?${SEND_PARAM}=1#contact`}
                      scroll={false}
                      onClick={() => setTray(null)}
                    >
                      {s.send}
                    </Link>
                    <ShareButton ids={saved} text={s} baseHref={baseHref} />
                    <button type="button" className="tray__clear" onClick={() => shortlist.clear()}>
                      {s.clear}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="tray__actions">
                <button
                  type="button"
                  className="tray__send"
                  onClick={() => {
                    shortlist.add(shared);
                    setTray('mine');
                  }}
                >
                  {s.keep}
                </button>
              </div>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

/** Shares the shortlist as a link: the phone's share sheet where there is one, else the
 *  clipboard ("Link copied"). */
function ShareButton({
  ids,
  text,
  baseHref,
}: {
  ids: readonly string[];
  text: GalleryText['shortlist'];
  baseHref: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), SHORTLIST_UI.copiedMs);
    return () => window.clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      className="tray__share"
      onClick={async () => {
        const url = `${location.origin}${baseHref}?${SHARE_PARAM}=${ids.join(',')}`;
        try {
          if (navigator.share) {
            await navigator.share({ title: text.shareTitle, url });
            return;
          }
          await navigator.clipboard.writeText(url);
          setCopied(true);
        } catch {
          // The visitor closed the share sheet, or the clipboard is not allowed: nothing to do.
        }
      }}
    >
      <span role="status">{copied ? text.copied : text.share}</span>
    </button>
  );
}
