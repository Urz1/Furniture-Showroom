# Workshop (scene 3)

**Scroll range:** 0.26 – 0.55. Stage 5 built the cut (0.26 – 0.42); Stage 6 the exploded view,
assembly and oiling (0.40 – 0.55), ending on a macro of the oiled grain for the table transition.

The workshop shares the forest's spot in space. Everything sits in a group at `GRAIN_SURFACE`,
so at the hand-over the plank's top face _is_ the hero tree's cut face, with the same axes and the
same grain uniforms (see `src/scenes/grain/README.md`). The whole scene is a `WorldRoot`: the
story renderer shows it only once the grain wipe has passed. Every number lives in `config.ts`.
Heights derived from it (bench top, floor, window, shaft) live in `layout.ts`.

## Beats (timeline.ts `BEATS`)

| Beat         | Range         | What happens                                                                                                                                                                                                                                                                                             |
| ------------ | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plankDrop`  | 0.26 – 0.30   | The plank is lowered 6 cm onto the bench on a weighted ease-in-out and stops dead: no bounce (`motion.ts`).                                                                                                                                                                                              |
| `clamp`      | 0.295 – 0.31  | Two F-clamps tighten on the board behind the cut line; their handles turn.                                                                                                                                                                                                                               |
| `saw`        | 0.31 – 0.38   | The blade's x position _is_ the beat (`sawX`), so it moves exactly as far as you scroll and stops when you stop. It spins in proportion to its travel. The kerf is a shader discard in the plank's wood material, behind the blade's leading edge. Scrolling back un-cuts it.                            |
| `explode`    | 0.40 – 0.44   | The long piece lifts off the bench and becomes the middle board of the top. The other parts fly in from out of frame on curved (Bezier) paths, staggered and turning, to their exploded poses (`table.ts`). The bench light and window dim so the table is the lit subject.                              |
| (orbit hold) | 0.436 – 0.49  | The parts hang still. Drag orbits them (limited and damped); any scroll sends the camera back to the rail. Thin dimension lines and four labels fade in (`Diagram.tsx`). "Drag to look around" shows once per session.                                                                                   |
| `lockJoints` | 0.488 – 0.515 | Assembly in order legs → aprons → top. Each part glides heavily to 98.5 % of the way (cubic in-out), then a short linear push seats it with a firm stop: no overshoot, no spring (`table.ts` `seat`). A soft click plays as each group seats (behind the sound toggle).                                  |
| `oilPass`    | 0.515 – 0.545 | A folded cloth wipes the top in serpentine strokes. It writes an oil mask render target. Where the cloth has been, the top blends from the real dry photo of a board to the real oiled photo of the same board (`OilPair.tsx`, see below); until those photos exist the shader darkens the scan instead. |

All motion is a pure function of beat progress, so scrubbing backwards reverses exactly. The
camera ends at 0.55 a few centimetres above the oiled top (`TABLE_TOP_Y`), where Stage 7 takes over.

## Parts

| File                                | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Plank.tsx`                         | The hand-over board, with kerf uniforms.                                                                                                                                                                                                                                                                                                                                                                                                     |
| `table.ts`                          | Pure pose maths for the hero table (product `meskel-dining-table`): 3 top boards, 4 aprons, 4 legs; assembled, exploded and arrival poses; stagger, flight and overshoot. Tested in `table.test.ts` (no overlaps when exploded, continuity, order).                                                                                                                                                                                          |
| `TableParts.tsx` / `tableWood.ts`   | Side boards as meshes, legs and aprons as two instanced meshes each sharing the grain function with their own slice and offset. Hidden until the explode starts.                                                                                                                                                                                                                                                                             |
| `Diagram.tsx`                       | drei `Html` labels and one `Line` draw call for the dimension lines.                                                                                                                                                                                                                                                                                                                                                                         |
| `OilPass.tsx`                       | The oil mask render target (re-rendered only when the beat moves) and the cloth.                                                                                                                                                                                                                                                                                                                                                             |
| `Bench.tsx`                         | Oak top, legs and stretchers, in its own oak grain.                                                                                                                                                                                                                                                                                                                                                                                          |
| `Clamps.tsx`                        | The two F-clamps.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `Saw.tsx`                           | Toothed blade, rounded motor housing on the far side, guide rail.                                                                                                                                                                                                                                                                                                                                                                            |
| `WorkshopSet.tsx`                   | The room is a real 360 photo (Poly Haven `carpentry_shop_02`), ground-projected on a dome around the bench, with the same photo's HDR as the world's light and reflections. A real concrete patch from that photo, reprojected top-down, covers the floor near the table. A shadow catcher and contact blobs (bench feet, plank strips, table legs) seat the CG on it. Built by `scripts/build-workshop-set.ts` (`npm run assets:workshop`). |
| `WorkshopLight.tsx`                 | A warm tungsten spot over the bench, plus the set's skylight (direction measured from the photo). Tight shadow cameras: live shadows exist only around the plank.                                                                                                                                                                                                                                                                            |
| `WorkshopElements.tsx`              | Filmed elements, not particles: the sawdust spray at the teeth and the cloud it leaves (Pexels 3045163, a real powder burst shot on black), and floating dust (Pexels 9665237).                                                                                                                                                                                                                                                              |
| `bevel.ts`                          | `bevelledBar`: rounded edges (2 – 4 mm) for the plank, the table parts and the bench, so edges catch light like sanded wood.                                                                                                                                                                                                                                                                                                                 |
| `OilPair.tsx` / `oil-manifest.json` | The dry/oiled photo pair of one real board on the table top, blended by the cloth mask. Shot list: `docs/shots/oil-board.md`. The manifest says `present: false` until the photos are in `assets-src/photos/own_oil_board/`.                                                                                                                                                                                                                 |
| `WorkshopSound.tsx`                 | The saw, behind the sound toggle. Synthesised: a softened sawtooth motor plus band-passed noise for the teeth. Level and pitch follow eased scroll speed, and it is silent unless the blade is cutting.                                                                                                                                                                                                                                      |

## Sawdust rules

- **The spray plays only while the saw beat moves forward,** and only while the teeth are in the
  wood. Its level and playback rate follow the cut speed (`elements.spray`), with a short attack
  and a 0.35 s release, so it swells with scrolling and dies away when scrolling stops.
- **No burst on load or on jumps.** The first frame only records the beat. A change larger than
  `jumpBeat` in one frame (skip link, reload mid-cut) throws nothing.
- **Scrolling back throws nothing.** Dust already in the air (the cloud) settles over a few seconds.
- `debugStats.sawdustEmitted` counts cut progress; `debugStats.sprayLevel` is the spray level.
  `e2e/workshop.spec.ts` checks both.

## Tiers

| Tier   | Set photo | Floating dust layers | Element frames | Live shadows | Oil mask  |
| ------ | --------- | -------------------- | -------------- | ------------ | --------- |
| low    | 2048      | 1                    | 480 px         | off          | 128 × 256 |
| medium | 2048      | 3                    | 640 px         | on           | 256 × 512 |
| high   | 4096      | 3                    | 800 – 960 px   | on           | 256 × 512 |

## Kept but unmounted

`Room.tsx`, `workshopEnv.ts`, `SawdustDriver.tsx` and the particle `Sawdust` / `DustField` are no
longer mounted. They stay until their deletion is approved.

## Not yet

- A splat capture of a real workshop (the 360 photo's parallax only holds near the bench).
- Photogrammetry of the table parts (they are bevelled boxes with scanned maps).
- The real dry/oiled photo pair (`docs/shots/oil-board.md`).
- A captured or modelled saw, clamps and cloth.
- Bloom (polish stage).
