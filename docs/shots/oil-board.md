# Shot list: one board, dry then oiled

The workshop's oil pass blends between two real photographs of the same board: dry and oiled.
No licensed pair exists (Pexels, Poly Haven, ambientCG and Unsplash were searched), so we shoot it.
It takes about an hour, most of it waiting for the oil to soak in.

## The board

- One flat-sawn board, planed and sanded to 180 or 220 grit, about 30 cm wide and at least 1 m
  long. Wanza (Cordia africana) if you can get it, since it's the demo's wood. Otherwise any
  warm mid-brown hardwood.
- No stamps, pencil marks or tape.
- The oil you would really use (for example a hardwax oil or Danish oil), plus a lint-free cloth.

## The setup (do not move anything between the two shots)

- Camera on a tripod, pointing straight down at the board (use a level on the lens), with the
  board filling the frame. Use a 50 mm or longer lens to keep distortion low.
- Light: two soft lights at 45° either side, or open shade. No direct sun and no window
  reflections.
- Cross-polarised if you can: a polarising film on the lights and a circular polariser on the
  lens, turned for the darkest reflections. This takes out the sheen, which the site adds in
  the shader.
- Manual everything: exposure, white balance (set it from a grey card in the first shot),
  focus, f/8, ISO 100, RAW + JPEG.
- Put a ruler at the very edge of the frame for scale. It gets cropped out.

## The two shots

1. **Dry.** Shoot it, then bracket ±1 stop.
2. Oil the whole board with the cloth along the grain, the way the site's cloth moves. Wait
   15–20 minutes, then wipe off the excess.
3. **Oiled.** Same camera, same settings, same light. Shoot it, then bracket ±1 stop.

## What to hand over

Put these in `assets-src/photos/own_oil_board/`:

- `dry.jpg` and `oiled.jpg`: the two frames, exported from RAW with identical settings
  (sRGB, no sharpening beyond default, no vignette correction differences).
- `board.json`: `{ "metres": [across, along], "crop": [x, y, width, height] }`. The metres are
  the board's real size inside the crop (from the ruler). The crop is in pixels of the photos
  and is the same for both.

Then run `npm run assets:workshop`. It writes `public/textures/workshop/oil/` and
`src/scenes/workshop/oil-manifest.json`, and the site starts using the pair.

Add a row for the photos to `assets-src/LICENSES.md` (Photos table, licence: own work).
