# Realism toolkit

Shared pieces for the Realism.md fixes. Scenes use them; nothing here knows about a scene.
Every value lives in `config.ts` (or the sub-folder's `config.ts`), with a comment.

| Piece                 | Where                                           | Use it for                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame-sequence player | `sequence/`                                     | `FrameSequence` maps scroll progress to a frame. Every 8th frame loads first, the decode window leans ahead of the scroll direction (so reverse is as smooth as forward), and encoded and decoded memory are capped per tier. `<Backplate>` draws it behind the scene; `useFrameSequence` gives raw players for a texture. |
| Splats                | `splat/Splat.tsx`                               | `<Splat id>` loads `public/splats/<id>/manifest.json` and the tier's `.spz` with Spark (lazy, about 1 MB gzipped). It sits next to meshes (shared `SparkRenderer`, depth write on), counts against the tier's splat cap, and disposes on unmount.                                                                          |
| Filmed elements       | `sequence/FilmedElements.tsx`                   | Dust, sawdust or mist shot on black, as additive billboards synced to scroll. Two players per layer, half a loop apart, crossfade so the loop never shows.                                                                                                                                                                 |
| One grade             | `post/RealismRenderer.tsx`, `config.ts` `GRADE` | Renders the views, then lens DoF, motion blur and the grade (one LUT, grain, vignette, dither) once over the whole frame, so footage, splats and meshes all go through the same pass. AgX tone mapping is set on the renderer. `MATCH` holds the per-source trims (footage, elements, splats) used to line them up.        |
| Camera realism        | `camera/`                                       | `lens.ts` gives a thin-lens circle of confusion from fov, f-stop and focus distance. `<Handheld>` layers a drift on top of the rig after it moves the camera: synthetic 1/f sines, or a real track (`track="/camera/x.csv"`, CSV or JSON, detrended and looped). It honours prefers-reduced-motion.                        |

Sources and licences: `assets-src/LICENSES.md`. Sizes and budgets: `npm run assets`
(`scripts/budgets.json` `media`). Side-by-side check: `/lab/realism` (dev only), with toggles for
grade, DoF, blur and hand-held, plus `?tier=low|medium|high`.
