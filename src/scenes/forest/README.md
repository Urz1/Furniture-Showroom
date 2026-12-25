# Forest (scene 1) and the dive's real images

**Scroll range:** 0.00 – 0.25 (forest 0.00 – 0.18, the dive and the hand-over to 0.25). Exact
values live in `src/story/timeline.ts` (`PLATE_TIMING`, `HANDOVER`) and `plates/config.ts`.

Since the realism pass (docs/realism-audit.md, Realism.md), every pixel before the hand-over is a
real filmed or photographed image. The forest world is a single full-screen plate
(`plates/ForestPlate.tsx`, 1 draw call). The procedural forest files in this folder (`Trees.tsx`,
`HeroTree.tsx`, `Ground.tsx`, `DawnLight.tsx`, `SkyGlow.tsx`, `LightShafts.tsx`, `Mist.tsx` and their
helpers) are no longer mounted; they are kept as the fallback the audit compared against.

| Beat           | Range         | What is on screen                                                                                                                                                         |
| -------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Walk           | 0.00 – 0.17   | Filmed walk down a misty pine path (Pexels 6487246), scrubbed by distance along the camera path (`plates/walk.ts`), graded to the dawn mood (`PLATES.footage`)            |
| Push           | 0.162 – 0.188 | The clip's last frame as a large still, pushed in on the pine at the right; it follows the camera's tilt down                                                             |
| Cut            | 0.174 – 0.196 | A plain film dissolve to the real cut end (Pexels 4153349), laid on the cut plane and seen through the 3D camera                                                          |
| Dive           | 0.19 – 0.236  | Push-in on the cut-end photo with real depth of field (the plate writes the plane's depth); the finer macro photo (Pexels 4354638) crossfades in as it is magnified       |
| Rings to plank | 0.215 – 0.25  | The flat-sawn board photo (Pexels 129733) takes over in the order of the Stage 2 grain function (the function is only the mask: every pixel shown is a photo)             |
| Hand-over      | 0.236 – 0.25  | Grain-shaped wipe into the workshop, ordered by the board photo's own fibres; the plank carries the same photo (`src/scenes/grain/BoardDecal.tsx`), so it is real to real |
| Pull-back      | 0.25 – 0.30   | The board photo on the plank fades back to the plank's own scan (`PLATE_TIMING.decalOut`)                                                                                 |

Mist and light shafts are filmed smoke on black (Pexels 9694805 and 855024, grey sequences): two
looping screen layers, and the soft plate again inside three soft beams (`PLATES.mist`,
`PLATES.beams`). They thin out as the camera nears the wood.

- **Assets:** `npm run assets:forest` (scripts/build-forest-plates.ts) encodes the walk and smoke
  sequences into `public/sequences/` and the photos and the walk's end still into
  `public/textures/forest/` (one size per tier, plus `manifest.json`, measured as a photo set by
  `npm run assets`). Sources and licences: `assets-src/LICENSES.md`.
- **Loading:** the walk streams progressively (every 8th frame first). The photos and the large
  still load from progress 0.04, so they stay out of the first download.
- **Photo placement:** each photo is laid on the cut plane in metres (`PhotoPlacement`:
  uv of an anchor, plane position, width, angle), unit-tested in `plates/plates.test.ts`.
- **Low tier:** smaller frames and photos, one mist layer, no beams, no depth of field.
- **Reduced motion:** the walk is a few real stills crossfading (`PLATES.walk.reducedStills`), not
  a scrubbed clip.
- **Sound:** `ForestSound.tsx` (WebAudio wind) is unchanged.
- **Hands off to:** `grain/` and the workshop plank through `HANDOVER` (src/three/post).
