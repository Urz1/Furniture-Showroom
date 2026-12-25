# REALISM.md: the site must look filmed, not animated

Goal: every frame should pass for a photograph or real video. Forest, tree, bark, timber,
grain, sawdust, workshop, furniture, showrooms and the city must look real. No stylised,
cartoon, low-poly, "game" or "3D demo" look anywhere. The story, scroll and camera moves in
CLAUDE.md stay the same; only how each frame is made changes.

## The rule of sources (in this order of preference)
1. CAPTURED: real footage, real photos, photogrammetry scans and Gaussian splat captures of
   real places and objects. Use these wherever possible.
2. PATH-TRACED: offline renders from Blender Cycles (high samples, denoised, real-world
   scale, scanned materials and real HDRI light), delivered as scroll-scrubbed image
   sequences or baked into lightmaps. Use when no real capture fits the camera move.
3. REAL-TIME: three.js only where the visitor interacts (orbit the exploded table, walk and
   tap in the showroom, explore the city). Even here, every asset is a scan or photo-based
   PBR material, lit by a real HDRI with baked light.
4. Procedural or hand-made content is glue only: transitions, masks and small details. It
   never carries a shot on its own.

## Delivery techniques
- Scroll-scrubbed footage: linear camera moves (forest walk, dive into rings, saw cut) can be
  real video or path-traced renders, played frame by frame from scroll. Encode as an image
  sequence (AVIF or WebP, 1920 wide desktop, 1080 wide mobile) drawn to a canvas or as a
  texture, or as all-intra video (every frame a keyframe) decoded with WebCodecs. Load
  progressively: every 8th frame first, then fill in. Never a normal <video> scrubbed by
  currentTime (it stutters).
- Gaussian splats: real rooms and places captured with a phone (Polycam, Scaniverse, Luma,
  Postshot) and rendered with Spark (@sparkjsdev/spark) inside the same three.js scene as the
  meshes. Use for the workshop and showroom backgrounds, and forest close-ups if a capture
  is available. Compress to .spz, cap splat count per tier.
- Photogrammetry meshes: hero furniture and the plank as scanned or photo-modelled meshes
  with real albedo, roughness and normal maps (cross-polarised photos where possible to remove
  reflections from the albedo). Real dimensions in metres.
- Real elements: dust, sawdust, mist and light shafts come from real filmed elements on a
  black background, composited as additive video planes, not from CG point particles.
- Real city: Google Photorealistic 3D Tiles through 3d-tiles-renderer (NASA-AMMOS) if the
  city has coverage; otherwise real satellite imagery on real terrain with real building
  heights, or real drone footage. Always show the provider's attribution on screen.

## Matching CG to real (so nothing gives itself away)
- One camera language everywhere: real focal lengths (24 to 50 mm, 85-100 mm macro),
  physically based depth of field, real exposure, a touch of motion blur on fast moves, and
  subtle handheld drift taken from a real camera track, never a perfect mathematical glide.
- One grade everywhere: a single LUT and tone mapping (AgX), the same film grain and the same
  sensor noise level across footage, splats and real-time frames. Match black levels.
- Light: real HDRIs only (Poly Haven or captured on site); baked indirect light; contact
  shadows under every object; no pure black shadows; light falloff obeys distance.
- Materials: no perfect surfaces. Every material has roughness variation, micro scratches,
  dust in corners, slight colour variation. Edges are bevelled (1 to 3 mm), never razor sharp.
- Wood: real scanned wood textures (end grain, flat-sawn, quarter-sawn) from real logs and
  boards. The procedural grain shader from Stage 2 is kept only as a mask and detail layer
  that blends between real textures during the ring-to-plank transition.
- Scale: everything at real-world size. A chair seat is about 45 cm high, a dining table
  about 75 cm. Wrong scale is the fastest way to look fake.
- Motion: objects move with real weight. No bouncy, elastic or cartoon easing. Exploded parts
  float slowly and settle like real timber; joints close with a short, firm stop.
- Colour: natural, slightly desaturated palette. No neon, no pure saturated colours, no
  glowing outlines. Hover states use light (a soft brighter rim from the scene light), not
  coloured outlines.

## Licences and honesty
- Footage and photos only from sources that allow commercial use (e.g. Pexels and Pixabay
  licences, Poly Haven CC0, paid stock with a licence), or shot by us. Record each in
  assets-src/LICENSES.md with the source URL.
- Never use footage or photos of a real, identifiable furniture brand or store as if it
  were the demo brand or the client. Generic rooms, forests and workshops only.
- Demo mode rules from CLAUDE.md still apply: demo label on, noindex, demo data marked.

## Performance still matters
- Budgets in CLAUDE.md stay. Realistic assets are heavy, so stream them: load the next
  chapter's frames or splats while the current one plays; low tier gets half-resolution
  frames, fewer splats and no real-time reflections.
- The poster frame for first paint must be a real frame from the forest footage.