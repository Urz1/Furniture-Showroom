# Realism audit (against Realism.md)

## Re-check, 2026-12-25 (after the forest, dive, workshop, showroom and city realism passes)

Made with the realism-check pass: full-scroll films and blind frames in `docs/realism-check/`
(rendered frame by frame on software WebGL, SwiftShader, so anti-aliasing is rougher than on a
GPU). The original audit follows below, unchanged, for comparison.

- `full-scroll-1080p.mp4`: 240 frames over the whole scroll, 1920×1080, high tier, 24 fps.
- `full-scroll-390px.mp4`: the same at 390×844 (phone), low tier, DPR 1.
- `blind/frame-01.png` … `frame-12.png`: 12 random points (seeded; progress 0.0835, 0.1724,
  0.1739, 0.2612, 0.4221, 0.5847, 0.6275, 0.7466, 0.7871, 0.8875, 0.9277, 0.9909), no UI.
- Acceptance shots for the showroom and city: `e2e/screenshots/showroom-city-realism/`.

**Overall verdict now:** the forest, the dive and the room photos pass as filmed. The built
pieces are the tells (sofa, bed, chairs, bench, coffee table, the saw). So are the doorway passes
and the stand-in city. No splat or path-traced frame exists yet (no capture, no GPU here).

| Scene (checkpoint)                  | Was      | Now                          | What still gives it away                                                                                                                                                |
| ----------------------------------- | -------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forest walk (0–0.17)                | Animated | **Filmed**                   | It is footage (Pexels clip). Nothing at this size.                                                                                                                      |
| Cut end and dive (0.17–0.24)        | Animated | **Filmed**                   | Real end-grain photos. The macro push is a touch too clean in its motion.                                                                                               |
| Rings to plank (0.24–0.26)          | Close    | **Close**                    | Real scans blended by the grain mask; one or two frames show the blend as a soft wash.                                                                                  |
| Workshop set (0.26–0.55)            | Animated | **Close**                    | The room is a real 360 photo; the bench and plank sit well in it. Away from the photo's spot the dome bends.                                                            |
| Saw cut (0.32–0.40)                 | Animated | **Animated**                 | The saw is still a grey box and a flat toothed disc. Sawdust is filmed.                                                                                                 |
| Exploded view, assembly (0.42–0.53) | Animated | **Close**                    | Bevelled parts with scanned wood in a real room; the clamps are primitives.                                                                                             |
| Oil pass (0.53)                     | Close    | **Close**                    | The cloth.                                                                                                                                                              |
| Grain to table (0.55–0.63)          | Animated | **Close**                    | Real room grows out of the oiled top; at the reveal's middle (0.58–0.60) the camera is off the photo's spot and a ghosted band shows at the horizon.                    |
| Showroom: dining, Bole              | Animated | **Close**                    | Real room (old_room), scanned sideboard; the built chairs and bench read as CG. A heavy, even-grey shadow pool under the table.                                         |
| Showroom: living, Kazanchis         | Animated | **Close (room) / CG (sofa)** | Real room, scanned armchair; the sofa and coffee table are built boxes.                                                                                                 |
| Showroom: bedroom, Old Airport      | Animated | **Animated**                 | Real room, scanned nightstand, but the built bed fills the frame in a 3 m room.                                                                                         |
| Showroom: office, Piassa            | Animated | **Close**                    | Real room, scanned desk and bookcase. Sketch photo cards still stand in for unscanned pieces.                                                                           |
| Doorway passes (between rooms)      | —        | **Fails**                    | The camera nears the edge of the photo dome: a soft, blown-up close-up of the wall, crossfading. Blind frame 08 is one.                                                 |
| Inspect (lifted piece)              | Animated | **Close**                    | Scanned piece in the room's own light, soft rim, card unchanged. The dome bends behind the lifted piece (the inspect camera leaves the photo's spot).                   |
| City white-out (0.88–0.90)          | Animated | Unchanged                    | Reads as overexposure. Blind frame 10 is inside it (a plain off-white frame).                                                                                           |
| City overview (0.92–1.00)           | Animated | **Animated (no key)**        | Still the stand-in model. With a Google key the same code streams Photorealistic 3D Tiles (or satellite on terrain). Branch lights are now warm lit clusters, not pins. |

### Performance per chapter (worst frame found per chapter)

Budgets: under 150 draw calls and 750k triangles. Initial JS 181.0 KB of 250 KB (gzipped). All
asset sets are inside `scripts/budgets.json`. Fps could not be measured: this machine renders
with software WebGL. Read it at `/?debug` on a real GPU.

| Chapter      | High, 1920×1080 (calls / tris) | Medium, 1440×900 (calls / tris) | Low, 390 px (calls / tris) |
| ------------ | ------------------------------ | ------------------------------- | -------------------------- |
| Forest       | 1 / 1 (footage plate)          | 1 / 1                           | 1 / 1                      |
| Grain        | 64 / 73k                       | 63 / 73k                        | 20 / 66k                   |
| Workshop     | 101 / 81k                      | 97 / 78k                        | 27 / 68k                   |
| Table reveal | 115 / 198k                     | 94 / 142k                       | 25 / 157k                  |
| Showroom     | 33 / 180k                      | 26 / 130k                       | 13 / 140k                  |
| City         | 17 / 144k                      | 9 / 75k                         | 6 / 65k                    |

High and low were sampled on 240 frames of the films; medium on 12 checkpoints. No console errors
or warnings on any run.

### Licences

`assets-src/LICENSES.md` is complete. The re-check first found four shipped files with no row
(`public/gpu-benchmarks/`, `public/posters/table-reveal.jpg`, the forest `walk-end-*.avif` stills,
`public/textures/city/map-low.webp`) and no Sound section. All five are now added; all sound is
synthesised in Web Audio, so no sound files ship.

---

## Original audit

Date: 2026-12-25. No code was changed for this audit.

Screenshots come from the Playwright suite on a production build (`e2e/screenshots/`, high
tier, 1440×900 or 1280×800). The renderer is software WebGL (SwiftShader), so the colours and
lighting are right, but the anti-aliasing is a little rougher than on a real GPU. The grain and
grain-to-table contact sheets are from the last runs of those specs; neither scene has changed
since.

**Overall verdict: no frame looks filmed yet.** Every shot is real-time three.js, built from
procedural or primitive geometry. Realism.md puts that source last ("glue only"). There are no
captured assets, path-traced frames, scans, splats or real HDRIs anywhere in the build:
`public/hdri` is empty, and every environment map is procedural. The story, camera path,
timing, scale and interaction are solid, and that is the foundation Realism.md keeps.

## 1. Build-guide stages

| #   | Stage                            | State                   | Notes                                                                                                       |
| --- | -------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| 0   | Project setup                    | Done                    | Next 16, R3F 9, pinned versions, lint, Vitest, Playwright                                                   |
| 1   | Content and demo brand (Tidwood) | Done                    | src/content, zod, demo label, noindex                                                                       |
| 2   | Wood grain shader                | Done                    | One 3D function, rings → plank by slice                                                                     |
| 3   | Forest at dawn (0.00–0.18)       | Done                    | Fully procedural                                                                                            |
| 4   | Dive into the rings (0.16–0.30)  | Done                    | Grain wipe hand-over                                                                                        |
| 5   | Workshop, part 1 (0.26–0.42)     | Done                    | Saw, sawdust, kerf                                                                                          |
| 6   | Workshop, part 2 (0.42–0.56)     | Done                    | Exploded view, joints, oil pass                                                                             |
| 7   | Grain to table (0.55–0.63)       | Done                    | Match cut onto the tabletop                                                                                 |
| 8   | Showroom (0.62–0.88)             | Done                    | Four rooms, doorway walk                                                                                    |
| 9   | Piece inspection                 | Done                    | Lift, turn, card                                                                                            |
| 10  | City (0.88–1.00)                 | Done, on a stand-in map | Overpass download still waits for your OK, so the map is not real streets yet                               |
| 11  | Content editable (CMS) and pages | Partial                 | A plain `/showrooms/[slug]` page exists; `/collections/[slug]` and the CMS do not (CMS waits for your pick) |
| 12  | Polish                           | Partial                 | Poster frame and forest/workshop sound exist; no SplitText reveals, LUT grade or custom cursor yet          |
| 13  | Performance pass                 | Not started             | Budgets are checked per stage, but the subagent audit hasn't run                                            |
| 14  | Accessibility and fallbacks      | Partial                 | Semantic HTML and reduced-motion hooks exist; the full pass hasn't run                                      |
| 15  | Final QA and deploy              | Not started             |                                                                                                             |
| —   | Realism.md upgrade               | Not started             | Nothing captured, path-traced or scanned yet                                                                |

## 2. Scene by scene

Verdicts: **filmed** = passes for a photo or video; **close** = one or two tells; **animated** =
reads as CG at a glance.

| Scene (checkpoint)                      | Verdict                                    | What gives it away                                                                                                                                                                                                                                                                                                                                                   | Fix (Realism.md source)                                                                                                                                                                                                                                                     | Asset needed                                                                                                                                                                | Effort                |
| --------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Forest walk (0, 0.06, 0.12)             | Animated                                   | Identical straight conical trunks with no branches, canopy or undergrowth; bare, flat ground with no litter, roots or moss; procedural bark that shimmers and stair-steps at the edges; razor-sharp shadow stripes; flat, even fog; one grey-green colour everywhere; no DoF; motion is a perfect mathematical glide                                                 | **Captured**: scroll-scrubbed forest footage (a slow gimbal walk through a misty conifer or eucalyptus forest at dawn) as an AVIF/WebP image sequence. Fallback: **path-traced** Cycles walk using scanned trees                                                            | Forest dawn walk clip, 10–20 s, ≥4K, commercial licence (Pexels or Pixabay, or shot by us). Also a real CC0 forest HDRI. The poster frame must come from this clip          | Large                 |
| Hero tree, felling, cut end (0.17–0.19) | Animated                                   | The stump cap is a flat, many-sided disc with a perfect hard rim; the rings are too regular; no saw marks, splinters, bark tear or sap; the bark annulus is a uniform band; the dissolve of the upper trunk reads as a shader effect                                                                                                                                 | **Captured**: a photo or short clip of a freshly cut log end, matched to the camera, plus **path-traced** stump close-up. The grain shader stays only as a blend mask                                                                                                       | Scanned or photographed fresh end grain, ≥4K, CC0 or licensed. A photogrammetry stump scan (Poly Haven or Sketchfab CC0) would also work                                    | Medium                |
| Dive into the rings (0.20–0.24)         | Close (best real-time shot)                | Ring lines are clean, smooth vector-like grooves; pores are a uniform dot field; no fibre tear-out, checking cracks or colour bleed; DoF is present but grain detail is too even                                                                                                                                                                                     | **Captured**: macro end-grain photos (85–100 mm) blended by the existing grain mask, rings → flat-sawn, as Realism.md describes. Or **path-traced** macro plates                                                                                                            | Three real wood scans of one species: end grain, flat-sawn, quarter-sawn (albedo, roughness, normal; cross-polarised if we shoot them)                                      | Medium                |
| Plank lands on the bench (0.25–0.28)    | Animated                                   | Uniform orange wood with plastic sheen; dust is round CG point sprites (glowing dots); black void around the bench; clamp is a box plus a red cylinder                                                                                                                                                                                                               | **Real-time with scans** (the plank must stay continuous with the grain), plus **real elements** for dust                                                                                                                                                                   | Flat-sawn board scan (same as above); filmed dust or particles on black (additive plates); a workshop background (Gaussian splat or path-traced plate)                      | Medium                |
| Saw cut (0.32–0.40)                     | Animated                                   | The blade is a flat brown cog with no steel, teeth set or motion blur; the saw housing is a rounded grey box; the cut faces are perfect; there's no sawdust plume of real material; the guide rail is a plain bar                                                                                                                                                    | **Captured or path-traced**: the saw cut is a linear move, so Realism.md says scroll-scrubbed footage or a Cycles render of a real saw model, with real sawdust plates                                                                                                      | Track/plunge saw footage cutting a board on black or in a neutral shop (licensed), or a CC0 saw model plus HDRI for Cycles; filmed sawdust burst plates                     | Large                 |
| Workshop room (all of 0.26–0.55)        | Animated                                   | An empty dark box; one hard-edged window patch; no tools, shavings, clutter or dust in corners; walls are flat colour; no bounce light; pure black shadows                                                                                                                                                                                                           | **Captured**: a Gaussian splat of a real (generic, unbranded) woodworking shop rendered with Spark behind the real-time bench. Or a **path-traced** background plate                                                                                                        | A phone splat capture of a workshop (.spz, ~1–3M splats per tier) or a licensed workshop HDRI/backplate                                                                     | Large                 |
| Exploded view (0.44)                    | Animated                                   | The parts are untextured-looking dark boxes with razor edges; the floor shadows are long hard stripes; heavy black crush in the lower half; the bench vise is a primitive                                                                                                                                                                                            | **Real-time with scans** (the visitor orbits it, so this stays real-time): bevelled parts with scanned wood, a baked AO/contact shadow, a real HDRI                                                                                                                         | Scanned flat-sawn and quarter-sawn wood (shared with the dive); a CC0 workshop HDRI; parts modelled with 2 mm bevels (in code or Blender, no download)                      | Medium                |
| Oil pass (0.53)                         | Close                                      | The oil sheen and colour shift read well, but the cloth is a flat beige blob; the wood is still too even and orange; the edges are perfect                                                                                                                                                                                                                           | **Real-time with scans** for the top; the cloth as a **real element** (a filmed cloth wipe plate, or a scanned rag)                                                                                                                                                         | Board scan (shared); a cloth scan or a filmed wipe on black                                                                                                                 | Small–medium          |
| Grain to table (0.55–0.63)              | Animated in the middle; close at the start | The macro start is convincing as wood, but the hand-over frames show a visible blend of two CG scenes with a grey veil. The revealed tabletop is a perfect box; the shadow cast on the grain is a CG silhouette                                                                                                                                                      | **Real-time with scans**: the same board scan as the plank, so the match cut is real wood to real wood. The showroom fix below carries the second half                                                                                                                      | Board scan (shared); real HDRI for the showroom (below)                                                                                                                     | Medium                |
| Showroom: dining, Bole (0.62–0.69)      | Animated                                   | The chairs are slab-built ladders with no bevels; the table, chairs and sideboard all share one procedural grain with visible concentric "bullseye" figure on faces where it can't occur; walls are flat paint; no contact shadows under the chair legs; the window light is a sharp, perfect patch; the pendant is a flat cone; the print is an obvious placeholder | **Captured**: a Gaussian splat of a real, generic, bright room as the background. **Real-time with scans** for the pieces (they're tappable): photogrammetry or photo-modelled furniture with real wood albedo, roughness and normal maps, lit by a real HDRI with baked AO | Interior splat (unbranded room) or a path-traced room plate; daylight interior HDRI (Poly Haven CC0); scanned wood set; CC0 furniture scans/models close to the demo pieces | Large                 |
| Showroom: living, Kazanchis             | Animated                                   | The sofa is grey boxes with no fabric weave, seams or cushion sag; the coffee table has the bullseye grain on its top; the easel and photo card are flat; the bookcase has no books or props; the floor boards repeat                                                                                                                                                | Same as dining; fabric needs a scanned textile material                                                                                                                                                                                                                     | As above, plus a fabric scan (CC0 or licensed)                                                                                                                              | Large                 |
| Showroom: bedroom, Old Airport          | Animated                                   | The bed linen is solid white boxes with no folds; the wardrobe and headboard show swirled procedural figure that reads as marble; no soft bounce under the bed                                                                                                                                                                                                       | Same as dining; the bedding needs a scan or a cloth-simulated, path-traced bake                                                                                                                                                                                             | As above, plus a bedding scan or a Cycles-baked linen mesh                                                                                                                  | Large                 |
| Showroom: study, Piassa                 | Animated                                   | The desk is a thin primitive; the room is sparse and flat; the bookcase is empty; the shelf grain is wrong for a flat-sawn board                                                                                                                                                                                                                                     | Same as dining                                                                                                                                                                                                                                                              | As above                                                                                                                                                                    | Large                 |
| Inspect (lifted piece)                  | Animated                                   | The card UI is clean and right, but the lifted sofa and table show the same tells as above; no contact shadow under the lifted piece                                                                                                                                                                                                                                 | **Real-time with scans** (interactive); the scanned pieces fix it                                                                                                                                                                                                           | Scanned or photo-modelled hero pieces                                                                                                                                       | (covered by showroom) |
| City rise and white-out (0.90)          | Animated                                   | The white-out is fine as a transition, but the city below is flat clay boxes on a stand-in grid                                                                                                                                                                                                                                                                      | **Captured**: Google Photorealistic 3D Tiles through 3d-tiles-renderer, if Addis Ababa has coverage; otherwise real satellite imagery on real terrain with OSM building heights                                                                                             | Google Maps Platform API key (yours) and its on-screen attribution; or satellite tiles plus the Overpass OSM data (download already waiting for your OK)                    | Large                 |
| City overview (0.95, 1.00)              | Animated (intentionally a model)           | Uniform clay blocks; the street grid is invented (stand-in); the lights are CG dots; no terrain (Addis is hilly); no haze depth                                                                                                                                                                                                                                      | Same as above. Note: CLAUDE.md asks for a "stylised map" here, and Realism.md asks for a real city, so you need to choose. Realism.md is the newer rule, so I'd follow it                                                                                                   | As above                                                                                                                                                                    | Large                 |

## 3. What already looks right and must not be touched

- **The story, camera path and timing.** Realism.md keeps them as they are; every fix above
  swaps how frames are made, not where the camera goes.
- **Real-world scale.** Every product has real dimensions in src/content (for example, the
  dining table is 76 cm high and the bench 88 cm), and the scenes build from them. Keep the
  metres.
- **The grain function and the ring → plank slice.** It becomes the mask and detail layer that
  blends between real scans, exactly as Realism.md describes. The math, the shared uniforms and
  the hand-over mask all stay.
- **The macro dive frames (0.20–0.24).** These are the closest to real. The structure, DoF and
  slow push-in are right; only the surface needs real texture.
- **The oil pass behaviour.** The darkening and sheen that follow the cloth read as real oil.
  Keep the effect; replace only the cloth and the base wood.
- **The forest mood.** The cold blue-green dawn, the mist density and the god-ray direction
  are the right grade. Use them as the reference when grading the footage.
- **The showroom light direction.** Soft daylight from tall windows and warm wood against
  neutral walls is the right palette. Keep it as the brief for the HDRI and splat choice.
- **The UI and type.** The progress line, story lines, inspect card, demo label, city markers
  and contact section follow the art direction and don't need changes for realism.
- **The white-out into the city.** It reads as overexposure, which is a photographic
  transition, so it stays.

## 4. Assets to approve (not downloaded)

Nothing has been downloaded. Each item needs your OK with its file, source and size before I
fetch it, and a line in assets-src/LICENSES.md.

1. A forest dawn walk clip (Pexels or Pixabay licence, or shot by us); 200–600 MB source, about
   15–40 MB as a WebP sequence per tier.
2. A wood scan set of one species: end grain, flat-sawn, quarter-sawn (Poly Haven CC0, or
   shot by us cross-polarised); about 30–80 MB at 4K.
3. Real HDRIs: forest dawn, workshop interior, bright daylight interior (Poly Haven CC0);
   about 20–60 MB each at 4K source, much smaller after the KTX2 or PMREM pass.
4. Workshop and showroom splats (our own phone captures of generic, unbranded rooms); about
   30–100 MB as .spz per capture.
5. Filmed dust, sawdust and mist plates on black (Pexels or Pixabay); about 50–200 MB source.
6. A saw-cut clip, or a CC0 saw model to path-trace.
7. City: a Google Maps Platform key for Photorealistic 3D Tiles (yours, with billing), or the
   Overpass OSM download (overpass-api.de, roughly 40–150 MB) plus satellite imagery.
8. Hero furniture scans or CC0 models close to the demo pieces.

Path-traced items (Cycles sequences and bakes) can't be made on this machine: it has no
Blender and no GPU. They need a render machine or a render service.
