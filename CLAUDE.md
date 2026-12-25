# Project: "From Tree to Table" (working title)

A scroll-driven, realistic 3D storytelling website for a furniture house with several showrooms:
the brand in src/content/brand.ts (a demo brand until a real client is in; see Demo mode). It is
also the flagship showcase for Rhizan Tech, so the bar is award level:
it must feel calm, crafted and real, never like a tech demo.

## The one idea
One piece of wood that the camera never lets go of. The visitor follows it from a living tree
to a finished dining table in a sunlit showroom, then rises above the city to see every branch.
One unbroken camera move: FOREST -> GRAIN -> WORKSHOP -> SHOWROOM -> CITY. No hard cuts. Every
change of place is a camera move or a match cut on the wood grain itself.

## Story beats (scroll from 0 to 1)
1. Forest at dawn (0.00-0.18). Dark forest, mist, low cold light through trunks. Scrolling walks
   the camera forward between trees. It slows at one tree. The tree is felled off-screen; we see its
   cut end. The camera dives into the growth rings.
2. Into the grain (0.18-0.26). Macro journey through the rings. The slicing angle of the wood
   rotates so the concentric rings stretch into the long "cathedral" grain of a plank. This is the
   signature transition: the grain pattern is one continuous 3D function, only the slice changes.
3. Workshop (0.26-0.55). We pull back out of the grain: it is now the face of a plank dropping onto
   a workbench. Warm tungsten light, dust floating in light shafts. The scroll IS the saw: as the
   user scrolls, the blade travels and sawdust bursts. The cut parts float apart into an exploded
   diagram ("disperse") the user can orbit with drag. Further scroll pulls them back together, the
   joints lock with a small, satisfying settle. A cloth passes over the surface; where it has been,
   the grain deepens in colour and gains sheen.
4. Grain to table (0.55-0.62). Macro on the oiled grain, then the camera pulls back: the same grain
   is the top of a finished dining table, now in a sunlit showroom. This must be seamless.
5. Showroom (0.62-0.88). Each branch is a room (living room, bedroom, office...). Here the scroll
   turns sideways: the camera walks from room to room through doorways. Tap or click a piece: it
   lifts off the floor, turns slowly, and an info card shows wood, size and price.
6. City (0.88-1.00). The camera rises through the ceiling, higher and higher, into a stylised map of
   the brand's city (from brand.ts) with every branch glowing. Closing line (client to approve):
   "Every piece started as a tree. Come see where it ended up." Then directions and a contact button.

## Scroll choreography rules
- The scroll must never feel like a normal page. It dives in (macro), comes out (pull back),
  disperses (exploded view) and turns (sideways showroom). Vary the rhythm on purpose.
- One major motion at a time. Camera moves are slow, weighted and eased; nothing snaps.
- Text is sparse: one short line per beat, revealed softly, never covering the hero object.
- The user can always see where they are: a thin progress line with chapter names.
- "Skip the story" is always available and jumps to the showroom section.

## Art direction
- Mood: quiet, warm, honest craft. Think fine woodworking film, not video game.
- Light story = colour story: cold blue-green dawn -> warm amber workshop -> soft neutral
  daylight showroom -> dusk blue city with warm glowing points. The palette warms as the wood
  becomes furniture.
- Realism comes from light, not polygons: HDRI environments, baked lightmaps and ambient
  occlusion, physically based materials, AgX or ACES tone mapping, gentle film grain, subtle
  vignette, selective depth of field on macro shots only.
- Typography: one refined serif for story lines (e.g. Fraunces or Cormorant Garamond) and one clean
  sans for UI and data (e.g. Inter or Manrope). Self-hosted, subset, font-display swap.
  If Amharic copy is needed, pair with Noto Serif Ethiopic / Noto Sans Ethiopic.
- UI: minimal, thin lines, generous spacing, glass-free. Off-white text on dark scenes, near-black
  text on light scenes. Never pure white or pure black.

## Demo mode (the default until a real client is confirmed)
- The site must look and work like a real furniture store, never like a template with holes.
  So all client facts come from src/content (brand.ts, branches.ts, products.ts, copy.ts),
  and until real data arrives those files hold a made-up demo brand. Scenes and UI read only
  from these files, so swapping in a real client never touches scene code.
- Invent the demo brand once, in Stage 1, and keep it consistent everywhere:
  - A short, warm brand name. Search the web first and pick a name no real furniture company
    uses. Simple wordmark logo (SVG text), a tagline, and a brand voice line.
  - City: Addis Ababa unless I say otherwise (so the map uses real streets), with 4 branches
    in different named neighbourhoods. Each branch: a name, a room theme (dining, living,
    bedroom, office), area-level coordinates (a neighbourhood centre, never a street address
    that could belong to a real shop), opening hours, and the area name as the address.
  - Products: 3 to 5 per branch, with plausible names, wood species, dimensions, finishes and
    prices in ETB that match the local market range, plus in-stock or made-to-order.
  - Story copy: one short line per beat, written in the brand voice.
  - Contact: email and site use example.com (reserved for examples); phone shows as
    "+251 ... (demo)" and is not a working tel: link; the contact form goes to a stub.
- Every demo record has source: "demo". While any demo data is on screen, a small, tasteful
  label reads "Demo brand, concept by Rhizan Tech", every page is noindex, and no
  LocalBusiness or Product JSON-LD is output.
- [[FILL: ...]] in a stage prompt means: use the demo value from src/content and mark it
  source: "demo". Never show a raw [[FILL]] marker on screen.

## Tech stack (pin exact versions in package.json at Stage 0)
- Next.js (App Router) + TypeScript strict + React 19.
- React Three Fiber v9 + three.js + @react-three/drei.
- Renderer: WebGLRenderer (WebGL 2). Do NOT use WebGPURenderer for now: drei Text, Environment
  with children and @react-three/postprocessing do not support it yet. Custom shaders in GLSL.
- @react-three/postprocessing for bloom, depth of field, noise, vignette, SMAA.
- GSAP + ScrollTrigger (GSAP is free for commercial use, all plugins) and Lenis for smooth scroll.
- One master GSAP timeline, scrubbed by scroll, drives a plain JS "story state" object. The R3F
  render loop reads that object every frame. React never re-renders on scroll.
- Zustand for app state (current chapter, selected piece, quality tier, sound on/off).
- leva for a hidden debug panel at ?debug.
- zod for content schemas. Content lives in typed files under src/content until a CMS is added.
- Asset pipeline: Blender -> glTF -> gltf-transform (Meshopt or Draco geometry, KTX2 textures).
- Testing: Vitest (logic), Playwright (screenshots at scroll checkpoints), Lighthouse CI.
- Deploy: Vercel.

## Project structure
src/app/                  routes: / (story), /showrooms/[slug], /pieces/[slug]
src/story/timeline.ts     THE config: chapter ranges, camera keyframes, every timing and colour
src/story/useStory.ts     scroll -> progress -> story state
src/story/CameraRig.tsx   camera on a spline with look-at targets and per-chapter overrides
src/scenes/forest/        scene 1
src/scenes/grain/         macro grain journey
src/scenes/workshop/      bench, saw, sawdust, exploded view, oiling
src/scenes/showroom/      rooms, doorways, pieces, inspect mode
src/scenes/city/          map, branch markers, finale
src/three/materials/      woodGrain shader and other materials
src/three/particles/      mist, dust, sawdust (GPU)
src/three/post/           post-processing stack per quality tier
src/ui/                   HTML overlay: story lines, progress, inspect card, contact
src/content/              brand.ts, branches.ts, products.ts, copy.ts + zod schemas
public/models, public/textures, public/hdri   optimised assets only
assets-src/               raw Blender files and source textures (git LFS)
scripts/                  optimise-assets, generate-map, check-fills

## Rules for writing code
- No magic numbers in components: timings, positions, colours and ranges live in timeline.ts
  or a scene config file, with a comment saying what each one does.
- useFrame callbacks allocate nothing: reuse vectors, no new objects per frame.
- Dispose geometries, materials and textures on unmount. Lazy load each scene's assets and
  preload the next scene while the current one plays.
- Every scene has a "low" quality path (fewer particles, no DoF, lower DPR, smaller textures).
- All real content is also present as semantic HTML (for SEO, screen readers and no-WebGL).
- Never present invented facts as a real client. Demo data lives only in src/content, marked
  source: "demo", as Demo mode says. For a real client, never write marketing claims
  (sustainable, handmade, local timber) that are not
  in src/content/copy.ts with client approval.
- Keep each change focused on the current stage. If something outside the stage needs to change,
  say so in the plan first.

## Quality bar (check at the end of every stage)
- Desktop: steady 60 fps on a mid-range laptop. Mobile: 30+ fps on a mid-range Android phone.
- First meaningful paint under 2.5 s on 4G: a static poster frame shows instantly, 3D loads after.
- Initial JS under 250 KB gzipped before the 3D chunk. First scene assets under 4 MB.
- Draw calls under 150 per frame, triangles under 750k on high tier.
- prefers-reduced-motion gets crossfading stills instead of camera flights.
- No console errors or warnings. TypeScript and ESLint clean.
- Before saying a stage is done: run the dev server, take Playwright screenshots at the stage's
  scroll checkpoints, look at them, and report fps and draw calls from the debug panel.