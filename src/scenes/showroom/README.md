# Showroom (scene 5)

**Scroll range:** 0.55 – 0.88. Stage 7 built the hero dining room and the grain-to-table reveal
(0.55 – 0.63). Stage 8 adds one room per branch and the sideways walk through them (0.625 – 0.88).

## The reveal (Stage 7)

From the macro on the oiled grain (0.55), the camera pulls back in one long eased move, and the
same grain turns out to be the top of the finished table in a sunlit room. It is the same object
in a new world:

1. **Match cut by construction.** The hero table (workshop `HeroBoard`, `TableParts`, `OilPass`)
   is its own world root (`hero`), drawn with the workshop _and_ the showroom. The first room is
   built around it in the same spot (a group at `GRAIN_SURFACE`, the workshop frame). So on the
   macro frame both worlds show the same pixels of wood; only the light differs.
2. **The room grows out of the wood** (`TABLE_HANDOVER`, 0.556 – 0.602). Both worlds render, and
   the composite grows the showroom outward from the macro focus on the top.
   - The growth edge is distorted by the grain (see `src/three/post/README.md`).
   - Distance is measured to what the showroom pass sees, so walls and ceiling turn as the growth
     reaches them.
   - Tungsten amber gives way to soft daylight.
   - Low tier: a plain crossfade on the macro frame (0.553 – 0.561).
3. **Pull back** (keyframes 0.575, 0.6, 0.625 in timeline.ts) over the table's end to the
   composed frame of the room. The e2e test saves this frame as `public/posters/table-reveal.jpg`.

**Approaches considered:**

- (a) _Two places and a hidden camera cut_ on the all-grain frame. Simplest, but it is a cut: the
  light and depth of field jump, and nothing "grows".
- (b) _One world, dissolving every material_ around the table. Touches every material and shadow,
  and is costly.
- (c) _Co-located worlds and a composite growth_ (chosen). It reuses the proven grain hand-over
  pipeline, the table is the same object, and each world keeps its own light and reflections.

## The rooms are real places (realism pass)

Each room is a real, empty, unbranded room photographed in 360 (Poly Haven, CC0, logged in
assets-src/LICENSES.md), not a drawn shell (Realism.md: captured first).

| Room    | Photo              | Measured floor (m) |
| ------- | ------------------ | ------------------ |
| dining  | old_room           | 8.6 × 7.8          |
| living  | lebombo            | 4.8 × 5.2          |
| bedroom | small_empty_room_1 | 3.0 × 5.1          |
| office  | small_empty_room_4 | 2.7 × 4.9          |

- **Build** (`npm run assets:showroom`, scripts/build-showroom.ts, shared steps in
  scripts/lib/photoSet.ts):
  - each photo is turned so its walls line up with the room's axes, graded, and AgX tone-mapped
    into AVIF backdrops (2048 / 4096);
  - a 512 px HDR copy becomes the room's light and reflections;
  - the window light's direction is measured (the brightest 0.4 % of the photo above -15°) into
    `rooms-manifest.json`.
- **RoomPhoto.tsx:**
  - the backdrop on a ground-projected dome (GroundedSkybox) around the spot it was shot from, at
    the photographer's height (solved from a door's top and bottom);
  - the HDR through PMREM as that room's environment;
  - one window light along the measured direction that casts the pieces' shadows;
  - a shadow catcher on the photo's floor, and contact blobs under every piece (Furniture.tsx).
- **Measured sizes.** `kit.extent` (walls) and `kit.doorZ` (the walk line) come from the photos:
  wall distance is the photographer's height over the tangent of the wall base's angle below
  level. Pieces, cards, the walk and inspect all keep inside them.
- **Camera stops** are where each photo was taken, at its height (unit-tested): a 360 photo is
  only exact from there. The reveal's end frame (0.625) is the dining room's spot.
- **One room per pass.** The domes overlap, so every room is a room layer (worlds.ts
  `registerRoomLayer`) and the renderer draws one room at a time, with its own reflections.
  - At a doorway it draws the room behind and the room ahead and crossfades them (`roomMix`,
    `doorwayMix` in walk.ts; the middle `SHOWROOM.photo.crossfade` share of the pass). The walk's
    timing is unchanged.
  - The hero table shows only in the first room's passes.
- **Scanned pieces** (`SHOWROOM.models`, kind `scan`): six Poly Haven CC0 models at their real
  size (products.ts carries the size and a description that matches them), built to
  `public/models/showroom/<slug>.glb` and `-low.glb` (WebP textures, Meshopt), loaded with
  `useGLTF` and disposed on unmount. The other pieces keep their built models (no fitting CC0 scan).

## The walk (Stage 8)

- **Rooms from content.** `layout.ts` builds one `RoomPlan` per branch in `branches.ts`, in that
  order, furnished with that branch's products from `products.ts`.
  - The first branch must be the dining room: the hero table is revealed in it.
  - Rooms stand side by side along +x, each with its own four walls. The partition between two
    rooms is therefore two walls thick, and the doorway reveal is deep.
  - A fifth branch adds a fifth room, walk and overlay panel with no code change (unit-tested).
- **Room kits** (`SHOWROOM.kits`, one per theme). Each kit lists:
  - anchors (where a product of a given category stands; against a wall or free);
  - photo-card spots;
  - rug, pendant and print;
  - wall and floor tint;
  - the room's best view.
  - Products are matched to anchors by category, in products.ts order.
- **Models.** `SHOWROOM.models` lists which products have a placeholder 3D model and of what
  kind: case, table, sofa, bed, dining chairs, or the hero table. Each is built from the product's
  size (`pieces.ts`). Any other piece stands as a **framed photo card** on an easel (`photoCard.ts`
  draws name, wood, size and price from products.ts) and turns to face the room's best view.
- **The path** (`walk.ts`) is generated and joined into the story path by `cameraPathStore`.
  - **Stop and hold.** Each room has a stop where the camera holds on its best view, drifting a
    few centimetres. Stops are spread evenly over `ROOM_WALK.firstStop` – `lastStop` in
    timeline.ts.
  - **Doorway pass.** Between stops the camera lines up with the doorway, passes through its
    middle and comes out the other side, looking ahead into the next room. The photos have no
    doorway between them: the doorway is where the crossfade happens.
  - **No clipping.** A unit test samples the whole walk: the camera stays at least
    `SHOWROOM.walk.margin` (0.25 m) from every wall, except inside a doorway, and from every piece.
- **Soft snap** (scroll engine).
  - When scrolling stops inside the walk (`ROOM_WALK.snap.idleMs`), the scroll glides to the
    nearest room's stop.
  - Any new input cancels it. It is off under reduced motion.
- **Light per room.** Each room is lit by its own photo (HDR and window light). The old
  time-of-day sun is gone: the photos carry their own time of day.
- **Only neighbours are mounted.**
  - The scroll engine sets `room` in the app store when the walk passes a doorway. React then
    mounts that room and its neighbours and unmounts the rest, so it re-renders only then.
  - Each room disposes its geometries, materials and canvas textures on unmount.
  - The e2e test walks through all rooms and back twice and checks that the renderer's geometry
    and texture counts come back to the same numbers.
- **Overlay** (`src/ui/RoomOverlay.tsx`).
  - Each room has a panel with the branch name, area and hours, and a "Visit this showroom" link
    to `/showrooms/[slug]`.
  - The panel strip slides sideways one viewport per room as the camera walks.
  - The current panel fades in; the others are inert.
  - It is real HTML, so the branches are also there for search engines and screen readers.
- **Pinning.** The canvas and the overlay are fixed for the whole story (the story is one pinned
  scene). The master ScrollTrigger maps vertical scroll to progress, and progress inside the walk
  to sideways travel. A second ScrollTrigger pin would add nothing here, so there is none.

## Inspect (Stage 9)

Hover a piece (desktop, mouse only) and it rises 1 cm under a pointer cursor. Tap, click or press
Enter on it and:

- the story pauses (`storyControls.pause()`, Lenis stops; the soft snap waits);
- the piece lifts on a critically damped spring (real weight, no bounce) and turns slowly;
- the camera blends (`storyState.inspect.weight`, read by `CameraRig`) to a three-quarter view;
- the room's own light stays as it is (nothing dims). A soft rim light (one spot behind and
  above the piece as the camera sees it) separates it from the room, softer while it is lifted
  (`INSPECT.rim`). Hover gets the same rim, never an outline. The spot is always mounted at zero,
  so the light count, and with it the shaders, never changes.

**Room to turn** (`inspect/geometry.ts`, pure, unit-tested):

- Each piece is a footprint rectangle. Before turning, it may slide up to 0.9 m into open floor
  (toward the best view, or straight out) until it can turn all the way round clear of walls and
  every other piece.
- If it never gets there, it swings instead, within the widest clear angle (at most 0.6 rad;
  cards at most 0.32 rad, because their back is plain).
- When the hero table is lifted, its chairs push back 0.45 m first.
- A unit test sweeps every reachable angle of every piece, plus a fifth-branch fixture: nothing
  touches.

**Framing:**

- The card measures itself (`inspectLayout` in `src/store/inspect.ts`).
- The camera distance fits the piece's turning sphere into the screen space the card leaves:
  beside the side card from 768 px, above the bottom sheet below that.
- The camera is aimed off-centre so the piece sits in the middle of that space.
- If a wall is too close, other angles are tried, then steeper looks from higher up
  (`pitchFallbacks`), before the lens widens (to 64°).
- Known limit of the real rooms: the queen bed in the 3 m bedroom turns in a sphere about 2.8 m
  across, which no lens fits beside a portrait bottom sheet. On phones and the 768 px tablet the
  card overlaps it (and the bookcase at 768 px); the unit test lists exactly these.
- Unit and e2e tests check that the card never covers the piece from 360 px to 2560 px.

**Input:**

- **Drag:** turns the piece, with inertia.
- **Wheel or pinch:** zooms between 0.72× and 1.35×.
- **Taps vs swipes:** a tap moves less than 8 px and lasts under 350 ms. Swipes never select
  (the browser's own pan cancels the pointer).
- **Closing:** Esc, the close button, a tap off the piece, a scroll key, wheeling out past the
  far zoom limit, or swiping the bottom sheet down. The piece settles back and the story resumes
  from the same place.
- **Keyboard:** each room panel has one button per piece, hidden until focused (the other
  panels are inert), so Tab walks the current room. Focus gives the hover lift, Enter inspects,
  and focus returns to the button on close.
- **Deep link:** `/?piece=slug` jumps to the piece's room and lifts it. The URL follows the
  selection (`replaceState`).

## Parts

| File                  | What it is                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `config.ts`           | Every number: wipe, photos, doors, walk, cards, models, kits (photo, measured walls, anchors, view), furniture, tiers.  |
| `layout.ts`           | Room plans from content and config: bounds, doorways, placements, chairs, best view, the photo's spot.                  |
| `walk.ts`             | The walk: stops, hold and doorway keyframes, room coordinate, nearest stop, the doorway crossfade.                      |
| `RoomPhoto.tsx`       | A room as a real place: photo dome, its HDR as light and reflections, window light, shadow catcher.                     |
| `rooms-manifest.json` | Written by scripts/build-showroom.ts: each room's backdrop per tier, light file and window direction.                   |
| `Room.tsx`            | Unmounted since the photo rooms: the old drawn shell. Kept until you OK deleting it.                                    |
| `Furniture.tsx`       | A room's pieces (scans, built models, chairs, photo cards) and the contact blobs.                                       |
| `pieces.ts`           | Placeholder models built from product sizes (case, table, sofa, bed, chair, card on an easel).                          |
| `photoCard.ts`        | The photo card's picture: a studio sketch of the piece, its name, wood, size and price.                                 |
| `ShowroomLight.tsx`   | Tells the renderer which room shows (and the doorway blend); the soft rim on a hovered or lifted piece.                 |
| `showroomEnv.ts`      | Unmounted since the photo rooms: the old procedural reflections. Kept until you OK deleting it.                         |
| `inspect/`            | Inspect mode: `config.ts` (every number), `geometry.ts` (picks, room to turn, framing), `registry.ts`, `Inspector.tsx`. |
| `index.tsx`           | The world root: light plus the mounted rooms (current and neighbours).                                                  |

The wood on every piece is the grain shader with the product's species preset, oiled, cut from its
own place in the log.

## Tiers

| Tier   | Window shadows | Room photo | Pieces      | Hand-over       | Photo cards |
| ------ | -------------- | ---------- | ----------- | --------------- | ----------- |
| low    | off            | 2048       | `-low` (1K) | crossfade       | half size   |
| medium | 1024           | 2048       | full (2K)   | growth from top | 3/4 size    |
| high   | 2048           | 4096       | full (2K)   | growth from top | full size   |

## Not yet

- A splat capture or a path-traced render of each room (the brief's ask): there is no capture
  and no GPU path tracer here, so the rooms are ground-projected 360 photos. Away from the
  photo's spot (the doorway passes) the projection bends.
- Real scans of the sofa, bed, wardrobe, dresser, chairs, bench and coffee table (no CC0 scans of
  the right size; built models stand in, and read as CG next to the scans).
- Product photos for the cards (sketch cards for now); a product page per piece (Stage 11).
