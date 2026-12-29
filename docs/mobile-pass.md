# Mobile pass (2026-12-28)

These are measurements of the production build (`next start`).

**Setup.**

- Phone emulation: 412 × 915 px at DPR 2, touch.
- CPU slowed 4×, a stand-in for a mid-range Android phone.
- Lighthouse's "slow 4G" network: 150 ms RTT, 1.6 Mbps down.

**How.** The measuring scripts are Playwright over the Chrome DevTools Protocol. They use the
browser's own paint, layout-shift, long-task and event-timing APIs, plus CPU profiles.

**Limit.** This machine has no GPU. WebGL runs in SwiftShader, a CPU software renderer, at
about 1 fps. So 3D frame rates and input delay on the story page cannot be measured here; only
its main-thread (JavaScript) cost can. Read fps and draw calls on a real phone at `/?debug`.

## Results

| Page         | First paint         | Largest paint | Layout shift | Blocking time                                                          | Scrolling                                 | Slowest tap                                             |
| ------------ | ------------------- | ------------- | ------------ | ---------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| /collections | 0.88 s              | 0.88 s        | 0            | 23 ms                                                                  | 60 fps (p95 frame 17 ms, none over 33 ms) | 56 ms (INP "good" is under 200 ms)                      |
| / (story)    | 0.74 s (the poster) | 0.74 s        | 0            | 0.45 to 1.35 s at load (longest task 174 to 980 ms, varies run to run) | main thread 91% idle while scrolling      | handlers 3 ms (the rest is waiting on the software GPU) |

- **Story ready:** the 3D story is ready 4.3 s after navigation on slow 4G.
- **Story load profile:** the load work is spread over many short tasks: decoding the forest
  footage into a texture array, and the upload queue's texture steps.
- **Story scroll profile:** the only notable main-thread cost was adaptive resolution stepping
  down. That happens when the GPU can't hold 30 fps; a real phone holding 30 fps won't trigger
  it.
- **Initial JS:** 185.6 KB gzipped (budget 250).

## Fixed in this pass

- **Story header on phones.**
  - "Skip the story" wrapped to three lines and "Sound off" to two.
  - Now the sound toggle becomes a speaker icon under 520 px (same accessible name), and the
    header fits one line down to 360 px.
- **Progress line over the contact section.** It stayed on screen and ran over the form and the
  showroom list. It now steps away once the contact section is up.
- **Exploded-diagram labels.** On a 360 px phone they were cut at both edges. They now slide
  inside the screen: clamped in drei's `calculatePosition`, so no extra projection runs and
  there's no lag.
- **Map labels on a landscape phone.** Two close showrooms' labels overlapped. A label with room
  on neither side now shows its dot only, as maps do. It is still a 44 px button, with its name
  for screen readers and on its card. On short landscape screens the map credit is folded to ⓘ.
- **Touch targets on /collections.** Nav links (34 px), collection chips (38 px) and "Ask about…"
  (23 px) now have at least 44 px of hit area on touch screens, with no visual change.

## Checked and fine

- No page scrolls sideways at 360, 390, 412 or 844 × 390. The process strip scrolls
  sideways on purpose.
- The console is clean on every page and size checked.
- The real map's phone overview fits all three showrooms without overlap.

## Touch pass (2026-12-29): where the story got stuck

Driven with real touch events (CDP `Input.dispatchTouchEvent`, a Pixel 7 at 412 × 915), one
swipe of about one screen at a time, on the production build. Scripts: one swipe per step,
progress and the inspect state logged after each.

- **The showroom walk held the visitor in the first room.** Its soft snap glided to the
  _nearest_ room stop whenever scrolling paused. One phone swipe moves the story about 0.025,
  a third of the distance between rooms, so every swipe was pulled back: 55 swipes in a row
  stayed at 0.64. The snap now pages like a carousel. Past ROOM_WALK.snap.commit (12 %) of a
  room gap, it carries on to the next room in that direction, and past the first or last room it
  lets go. Measured after: one swipe went from room 1 (0.640) to room 2 (0.715).
- **Inspect mode swallowed every swipe.** After a tap lifted a piece, the canvas took all touch
  (`touch-action: none`) and a vertical drag only turned the piece; the bottom sheet closed only
  on a swipe _down_. 43 swipes in a row did nothing. Now a mostly vertical drag on the scene
  closes it (INSPECT.swipeClose), and so does a swipe up on the sheet once it has nothing left to
  scroll. Measured after: closed by the swipe from either place; the next swipe scrolled
  1,150-1,450 px.
- **A touch that stops a fling no longer opens a piece** (INSPECT.tap.afterScrollMs). Not
  verifiable here: at software GL's ~1 fps the browser handles a swipe's scrolling 0.6 s behind
  the finger. Check on a phone.
- **The grain chapter's line was unreadable** on the light wood macro. Story lines now carry a
  soft halo (dark on dark scenes, light on the light showroom).
- **The exploded diagram ran off an upright phone** (legs and labels cut). The portrait fit that
  frames the city overview now also covers the diagram (PORTRAIT_FIT.diagram).

Not measurable here: frame rate. Read fps at `/?debug` on a real phone; if it holds under 30,
the quality tier is the next lever.
