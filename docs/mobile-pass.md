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

## Phone pass 3 (2026-12-30): too many swipes, a slow start, stutter

Three complaints from a phone: a single scene needed a lot of swiping (finger fatigue), the
forest took about five seconds to appear, and the scene stuck while scrolling.

What the research says (sources below), and what the site already did:

- Keep touch scrolling native. Lenis's `syncTouch` and ScrollTrigger's `normalizeScroll` both
  take over the finger and cost momentum. Already so: Lenis smooths the wheel only.
- Don't let the address bar resize the scroll. Already so: `ignoreMobileResize`, and the
  spacer is in `vh` (the large viewport on phones, steady while the bar moves), never `dvh`.
- Render less on phones: cap the pixel ratio and the effects. This was the gap: see the tier
  cap below.
- Show something real at once, and let the 3D arrive behind it.

Fixed:

- **The start.** The poster was a plain gradient. The canvas waited behind it for 20 frames in
  a row under 1/30 s, which a 30 fps phone almost never passes, so it ran out the full 6 s
  timeout. Now:
  - The poster is a still of the real first frame, landscape and portrait (26-60 KB AVIF,
    `npm run posters:forest`).
  - The opening ("እንኳን ደህና መጡ" and how to begin) is server-rendered over it. Measured on
    an emulated Pixel 7: LCP at 280 ms.
  - Touch screens pass a gentler gate (STREAMING.settleTouch: 12 frames under 1/20 s, at most
    3.5 s), and the canvas fades in over the same picture.
- **The length.** The story was 1400vh on touch screens (SCROLL_LENGTH_VH_TOUCH; 2000vh since
  pass 4), against 2400vh on desktop. A 350 px swipe moved 3.1 % of the story (1.8 % before),
  about 30 slow swipes end to end, fewer with real flicks. Progress drives every timing, so nothing else changed.
- **Continue.** On touch screens a "Continue · ይቀጥሉ" pill glided to the next beat. Removed in
  pass 4: it read as the story jumping.
- **The stutter.** detect-gpu rates a strong phone GPU "high", next to laptops. On a phone that
  means shadows, depth of field, light shafts and 2x pixels on a hot, throttling chip. Phones now
  get "medium" at most (MOBILE_MAX_TIER). Adaptive resolution still steps down from there.

Not measurable here (software GL): real phone frame rates. Check `/?debug` on a phone.

Sources:

- [GSAP 3.10: ignoreMobileResize and normalizeScroll](https://gsap.com/blog/3-10/)
- [ScrollTrigger ignoreMobileResize and mobile jank, explained](https://yasirafridi.dev/blog/scrolltrigger-mobile-ignoremobileresize)
- [Lenis README: syncTouch and touch options](https://github.com/darkroomengineering/lenis/blob/main/README.md)
- [Lenis smooth scroll with GSAP ScrollTrigger in Next.js](https://www.madeforaward.com/blog/lenis-smooth-scroll-gsap-scrolltrigger-nextjs)
- [Three.js scroll animation with GSAP ScrollTrigger](https://www.akshaypachouri.com/blog/threejs-scroll-animations-gsap/)

## Phone pass 4 (2026-12-30): measured on a real phone

The complaint after pass 3: the scroll still did not follow the finger, it stuck, scenes
sometimes vanished, and the shorter story plus Continue made scenes jump past.

The phone: Samsung Galaxy A17 (Mali-G68, Chrome 158), driven over USB (adb + Chrome DevTools
Protocol). Real thumb swipes (`adb shell input swipe`), a frame log, long tasks, a CPU profile and
a WebGL call log at once. What it showed:

- The phone has no `KHR_parallel_shader_compile`, so every shader first drawn mid-story froze
  the page until it linked: 0.2-0.9 s waits at the workshop entry, the exploded table and the
  showroom. The warm-up was meant to prevent that, but any change in any world (a showroom
  piece loading during the workshop) restarted it for every world, so on the phone its renders
  never ran.
- Every room light made and threw away its own PMREMGenerator, so its shaders compiled again on
  each arrival (0.2-0.6 s).
- Writing one frame into an element clip's texture array, while the last frame drew from it,
  stalled for 0.1-1 s: the driver copies the whole array first.
- At rest in the workshop the phone ran at 5-8 fps. Hiding the wood alone gave 90; turning off
  its clearcoat alone gave 30.

Fixed:

- **Warm-up per world.** Only the world that changed is warmed again. A scan every 30 frames
  catches meshes, materials, textures bound late and lights switched on, in a world or outside
  every root. The warm-up render no longer waits for an empty upload queue for ever
  (STREAMING.warmRenderMaxWaitSeconds).
- **PMREM** generators are kept, one per size, and their shaders built behind the poster
  (src/three/pmrem.ts).
- **The composite** hand-over shader starts compiling when the renderer mounts.
- **Element clips** upload once, after the last frame decodes, a few layers per frame through
  the upload queue (STREAMING.arrayStepBytes). Nothing samples a clip before that.
- **The wood on touch screens** has no clearcoat (WOOD_TOUCH). The oiled look comes from the base
  layer. The workshop at rest went from 5-8 fps to 22-30.
- **Scanned pieces** use their 1024 px set on touch screens.
- **Natural scrolling.** Continue is gone. The story is 2000vh on touch screens: a natural swipe
  moves it 0.04, steady from the first swipe to the last (measured), so a fling never skips a
  beat. The camera's damping is 0.55x on touch, so it follows the thumb instead of trailing it.
- **A lost WebGL context** (the phone reclaiming GPU memory) brings the poster back and builds a
  fresh canvas after 1 s (CONTEXT_LOSS). Before, the canvas stayed blank: "the scene
  disappeared".

Measured over the whole story (24 swipes), before and after:

|                              | before            | after             |
| ---------------------------- | ----------------- | ----------------- |
| frames over 100 ms           | 61                | 37                |
| frames over 250 ms           | 20                | 6                 |
| p99 frame                    | 356 ms            | 111 ms            |
| worst frame                  | 834 ms            | 567 ms            |
| shader link waits over 40 ms | 26, 2.5 s total   | 2-4, under 0.3 s  |
| story moved per swipe        | 0.058 (17 swipes) | 0.040 (24 swipes) |

First paint stays at 0.3-0.4 s (the poster). The live canvas takes over at about 5 s.

Still open: the workshop holds 22-30 fps on this phone, not a steady 30+. The next lever is the
workshop's three shadow-casting lights on touch screens (shadows off gave another 1.5x in the
same test).

## Phone pass 5 (2026-12-30): for phones weaker than the test phone

The ask: the story must run smoothly on any phone, not only a strong one.

- **No live shadows in the workshop on touch screens** (TOUCH_SETTINGS in
  src/three/quality/tiers.ts). In pass 4 that was the measured next lever: about 1.5x at rest on
  the Galaxy A17. The soft contact shadows stay.
- **Tier governor** (src/three/quality/governor.ts). Adaptive resolution can only drop to the
  tier's floor (60% of its DPR). When frames are still slow there for 4 measuring windows in a
  row (TIER_GOVERNOR), the tier steps down once (high to medium, medium to low: no post-processing,
  no shadows, a quarter of the particles, 1x pixels). The visit keeps the lower tier
  (sessionStorage), so the next page starts there instead of stuttering again. Windows during a
  warm-up, an upload or a hand-over don't count, and neither does a tier set by hand (?tier=, the
  debug panel). Automated tests pin their tier, so the governor stays off under webdriver.

- **Smaller off-screen passes on touch screens** (TOUCH_SETTINGS.offscreenScale, 0.5 instead of
  the medium tier's 0.75). The measuring showed the grain-to-table hand-over as the slowest place
  in the story: it draws the workshop, the showroom and the blend, and held 13-16 fps. Adaptive
  resolution skips hand-over frames by design, so it could not help there.

Measured on the Galaxy A17 (Mali-G68, Chrome, tier medium), production build:

| 24 swipes through the story | pass 4 | pass 5 |
| --------------------------- | ------ | ------ |
| frames over 100 ms          | 37     | 17     |
| frames over 250 ms          | 6      | 2      |
| p99 frame                   | 111 ms | 89 ms  |
| worst frame                 | 567 ms | 533 ms |

At rest: forest 80 fps, workshop 33-73 fps (the saw at 0.5 was 22-30 before, now 42), the
table hand-over 22-25 fps with no frame over 100 ms (was 13-16), showroom 41-87 fps, map 90 fps.
No context loss and no console errors. The worst frames left are the first visits to a new
world, while its shaders compile: this phone has no parallel shader compile.
