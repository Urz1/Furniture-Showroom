# Story renderer and transitions

`StoryRenderer.tsx` owns every frame (useFrame priority 1). Normally it is one plain
`gl.render` to screen. It goes off-screen only for:

| Case                                                     | Passes                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| Macro depth of field (high tier, `scenes.grain.dof > 0`) | visible world → target A → composite (DoF)                          |
| Grain hand-over (`HANDOVER`, 0.236–0.25)                 | forest → A, workshop → B → composite (grain wipe, + DoF)            |
| Table hand-over (`TABLE_HANDOVER`, 0.556–0.602)          | workshop → A, showroom → B → composite (growth from the top, + DoF) |

- **`worlds.ts`**: world roots (`<WorldRoot id>`) that the renderer shows one at a time:
  `forest`, `workshop`, `showroom`, plus `hero` (the table), which draws with every world but the
  forest. The same table object is in the workshop and the showroom, so the match cut is exact.
  Each world may register its own reflections (`setWorldEnvironment`); `scene.environment` is
  swapped per pass. `renderStats` is `window.__render` (test hooks `forceWorld` /
  `forceOffscreen`).
- **Warm-up**: whenever a root (or a world's reflections) registers, every world is compiled once,
  lit as in its own pass, with hidden parts (exploded table parts, the cloth) made visible for the
  compile. No shader compiles mid-story.
- **`displayTarget.ts`**: off-screen targets that hold exactly what the screen shows (in-material
  tone mapping and sRGB output, as on screen). That keeps the forest's fog-after-tone-mapping
  look intact. That's why DoF is our own pass instead of postprocessing's: postprocessing works
  in linear HDR and would re-tone-map the fog.
- **`grainWipe.ts`**: the composite. Each pixel's ray is cast onto the surface plane and taken
  into the wood's object space (`uObjInv`), then through the material's own ring function
  (`wg_ringX`). Three kinds (`uKind`):
  - **grain wipe** (forest → workshop): latewood lines go first, whole rings shifted by a per-year
    hash, slow noise on top;
  - **radial growth** (workshop → showroom, high/medium): the showroom grows out of the oiled top
    from the macro focus, its edge pushed in and out by the same grain; the radius eases on a log
    scale (`SHOWROOM.wipe.radius`) so it reads at macro and at room scale;
  - **crossfade** (low tier, table hand-over only), timed on the macro frame.

  DoF is a 24-tap golden-angle gather with a CoC computed from depth.

`gl.info` is reset once per frame here, so the debug panel's draw calls count every pass,
shadow maps included.

## Later

- Bloom / grain / vignette polish plugs into the composite (display-referred).
- HDRI reflections per world once real HDRIs are approved (today: procedural PMREM rooms).
