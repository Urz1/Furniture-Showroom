# From Tree to Table

Scroll-driven 3D storytelling site for a furniture house (demo brand until a real client is in).
Project rules and story: see [CLAUDE.md](CLAUDE.md).

## Setup

Requires Node 24 (`.nvmrc`). One-time system tools:

- **Raw assets** (`assets-src/`) are kept locally and git-ignored, never pushed; the built, optimised files in `public/` are what the repo and the deploy carry.
- **KTX-Software** (`toktx`/`ktx`, needed by `npm run assets` once models have textures):
  https://github.com/KhronosGroup/KTX-Software/releases

```bash
npm install          # also copies detect-gpu benchmarks to public/gpu-benchmarks
npm run dev
```

## Scripts

| Script                                                   | What it does                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev` / `build` / `start`                        | Next.js                                                                                                                  |
| `npm run build:check`                                    | Build, then report initial JS (gzipped), fail over 250 KB                                                                |
| `npm run lint`                                           | ESLint (zero warnings) + `tsc --noEmit`                                                                                  |
| `npm run test`                                           | Vitest unit tests                                                                                                        |
| `npm run test:e2e`                                       | Playwright (builds, serves on :3100, screenshots to `e2e/screenshots/`)                                                  |
| `npm run assets`                                         | `assets-src/<scene>` -> `public/models/<scene>` (Meshopt + KTX2), size report, budgets in `scripts/budgets.json`         |
| `npm run check-fills`                                    | Lists `[[FILL` markers and `source: "demo"` records; `-- --client` fails if any remain                                   |
| `npm run fonts:ethiopic`                                 | Subsets Noto Serif/Sans Ethiopic to the Amharic used in `src/` (`public/fonts/ethiopic/`); rerun after new Amharic copy  |
| `npm run encode-sequence -- <video or folder> --id <id>` | Video or render folder -> AVIF/WebP frames per tier in `public/sequences/<id>/`, manifest, size report                   |
| `npm run prepare-splat -- <.ply/.spz/.gltf> --id <id>`   | Crop, decimate per tier and compress to `.spz` in `public/splats/<id>/`; reports splat count and size                    |
| `npm run generate-lut`                                   | Writes the one grade LUT (`assets-src/grade/*.cube`, `public/grade/*.png`); `-- --from file.cube` uses a colourist's LUT |
| `npm run assets:lab`                                     | Builds the dev-only `/lab/realism` assets (HDRI, stump GLB, two sequences, the baked splat)                              |

## Debug

- `?debug` opens the leva panel.
- `?tier=low|medium|high` forces a quality tier.
