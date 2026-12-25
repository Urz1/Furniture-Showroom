# Grain (scene 2, the first signature transition)

**Scroll range:** 0.16 – 0.30 (chapter `grain` is 0.18 – 0.26). Timings: `GRAIN_TIMING` and
`HANDOVER` in `src/story/timeline.ts`; looks: `config.ts`.

One unbroken move from the hero tree into its rings and out as a plank:

| Progress     | What happens                                                                                                                   | Where                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 0.17 – 0.19  | Felling, implied: the trunk above the cut dissolves into the mist, top first; the cut end (rings + bark ring) remains.         | `forest/HeroTree.tsx`, `forest/barkMaterial.ts` |
| 0.19 – 0.215 | Dive onto the cut face; fov narrows; DoF on (high); `macroDetail` rises with closeness; dawn light dims, macro light comes up. | camera keyframes, `GrainDriver`, `MacroLight`   |
| 0.215 – 0.25 | Grain tunnel: `sliceRotation` 0 → 1 and `sliceOffset` drifts, rings flow into plank grain; light warms dawn → tungsten.        | `GrainDriver`, `MacroLight`                     |
| 0.236 – 0.25 | Hand-over: forest and workshop both render; the grain lines wipe one into the other.                                           | `src/three/post/`                               |
| 0.25 – 0.30  | Pull back: the grain is the top of a plank on the bench.                                                                       | `workshop/`                                     |

## Why the grain never jumps

- **One spot, two worlds.** The plank's top face is placed exactly on the cut face
  (`GRAIN_SURFACE`, world axes), so the camera path is one spline in one space. The worlds never
  draw together: `src/three/post/StoryRenderer.tsx` shows one world root per pass.
- **One piece of wood.** `grainWood.ts` holds the one uniforms object both the cut end and the
  plank draw; both have their wood face at local y = 0 with their origin at `GRAIN_SURFACE`. Same
  inputs into the same grain function: the same pixels (checked in `e2e/grain.spec.ts`).
- **One light.** `MacroLight` sits outside both world roots, so the wood is lit the same in both
  passes. Each world keeps only a faint light of its own (cold dawn floor / warm bounce), which is
  what the wipe reveals ring by ring.
- The camera's near plane follows its height above the wood (`GRAIN.near`), so nothing clips at
  macro distance.

## Real wood scans (Realism.md)

The hero log (`grainWood.ts`) carries real scans, so the cut end, the plank and every part of the
hero table show photographed wood. The procedural grain stays as the mask and the fine detail.
Details are in `src/three/materials/woodGrain/scans.ts`; licences are in `assets-src/LICENSES.md`.

- **Where each shows.** Faces across the log axis show the end-grain scan (a real log end, its
  pith on the log axis, scaled so it covers the whole cut). Faces along the axis show the
  flat-sawn teak scan, with fibres along the axis. In between, while the slice turns, the
  procedural rings show. Each switch runs ring by ring, ordered by the procedural rings.
- **Colour.** Each scan is tinted so its mean colour is the species' mean colour (Wanza), so the
  blend never flashes.
- **Macro.** Once one scan texel covers more than a few screen pixels, the scan hands its relief
  and its colour back to the procedural rings, pores and fibres, and only its tone (light and
  dark mottling) stays. Up close this gives sharp rings, not a magnified blur.
- **Build.** `npm run assets` turns assets-src/wood/ into public/textures/grain/*.avif (2048 for
  medium and high, 1024 for low) and writes `scan-manifest.json` (mean colours, pith, edge).
  Until the textures load, the procedural grain shows alone.

## Low tier

No DoF; the hand-over window is shorter and the wipe is a soft ring-shaped crossfade. The scans
load at 1024 px.
