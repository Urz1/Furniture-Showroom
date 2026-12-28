# Asset licences

Every third-party file in assets-src/ (and anything built from it into public/) is listed here
with its source, author, licence, the exact files taken and what ships from it. Realism.md allows
only sources that permit commercial use. None of these show a real furniture brand or store.

## Format

Every table has the same columns, so one entry reads the same for any kind of asset:

| Column     | What it holds                                                                    |
| ---------- | -------------------------------------------------------------------------------- |
| Folder     | Folder under assets-src/<kind>/                                                  |
| Asset      | The source's own title                                                           |
| Author     | Person or studio credited by the source                                          |
| Source     | Page the file was downloaded from                                                |
| Licence    | Licence name (see "Licences" below)                                              |
| Files      | Exact files kept, with bytes                                                     |
| Downloaded | Date (YYYY-MM-DD)                                                                |
| Ships as   | What is built from it into public/, and by which script (sizes: reports/assets-report.json) |
| Used for   | Where it appears                                                                 |

`npm run assets` checks that every shipped sequence and splat names its source file here (the
`source` in its manifest.json), and fails if one does not.

## Licences

- **CC0 1.0**: public domain dedication (https://creativecommons.org/publicdomain/zero/1.0/).
  Attribution is not required; we credit authors anyway.
- **Unsplash License**: https://unsplash.com/license. Free for commercial use, no attribution
  required (we credit authors on the page); photos may not be sold as-is or used to build a
  competing photo service.
- **Pexels licence**: https://www.pexels.com/license/. Free for commercial use, no attribution
  required, may be modified. Not allowed: selling unaltered copies, implying endorsement by people
  or brands shown. Our clips show no people, brands or stores.
- **MIT** (code): copyright notice kept in node_modules; shipped in the JS bundle.
- **GPL-3.0-or-later** (tool): ffmpeg, a build-time tool only. It runs on our machines and is
  never shipped or linked into the site.

## HDRIs (assets-src/hdri/)

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| misty_pines | Misty Pines | Greg Zaal | https://polyhaven.com/a/misty_pines | CC0 1.0 | misty_pines_4k.hdr (27,461,567) | 2026-12-25 | public/hdri/lab/misty_pines_1k.hdr (scripts/build-realism-lab.ts); light of the baked splat (scripts/prepare-splat.ts) | Forest light and reflections (graded to dawn); realism lab light |
| carpentry_shop_02 | Carpentry Shop 02 | Greg Zaal | https://polyhaven.com/a/carpentry_shop_02 | CC0 1.0 | carpentry_shop_02_4k.hdr (26,470,662) | 2026-12-25 | public/textures/workshop/set-*.avif, floor.avif, public/hdri/workshop/shop-1k.hdr (scripts/build-workshop-set.ts: turned, graded, AgX, labels softened) | Workshop set (ground-projected dome), light and reflections |
| lebombo | Lebombo | Greg Zaal | https://polyhaven.com/a/lebombo | CC0 1.0 | lebombo_4k.hdr (24,355,962) | 2026-12-25 | public/textures/showroom/lebombo-{2048,4096}.avif, public/hdri/showroom/lebombo-light.hdr (scripts/build-showroom.ts: turned, graded, AgX) | Showroom: the living room (ground-projected dome), its light and reflections |
| old_room | Old Room | Sergej Majboroda | https://polyhaven.com/a/old_room | CC0 1.0 | old_room_4k.hdr (25,119,185) | 2026-12-25 | public/textures/showroom/old_room-{2048,4096}.avif, public/hdri/showroom/old_room-light.hdr (scripts/build-showroom.ts: turned, graded, AgX) | Showroom: the hero dining room, its light and reflections |
| small_empty_room_1 | Small Empty Room 1 | Sergej Majboroda | https://polyhaven.com/a/small_empty_room_1 | CC0 1.0 | small_empty_room_1_4k.hdr (24,483,250) | 2026-12-25 | public/textures/showroom/small_empty_room_1-{2048,4096}.avif, public/hdri/showroom/small_empty_room_1-light.hdr (scripts/build-showroom.ts: turned, graded, AgX) | Showroom: the bedroom, its light and reflections |
| small_empty_room_4 | Small Empty Room 4 | Sergej Majboroda | https://polyhaven.com/a/small_empty_room_4 | CC0 1.0 | small_empty_room_4_4k.hdr (24,714,946) | 2026-12-25 | public/textures/showroom/small_empty_room_4-{2048,4096}.avif, public/hdri/showroom/small_empty_room_4-light.hdr (scripts/build-showroom.ts: turned, graded, AgX) | Showroom: the office, its light and reflections |

## Wood scans (assets-src/wood/)

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| tree_end_002 | Tree End 002 | ambientCG (Lennart Demes) | https://ambientcg.com/view?id=TreeEnd002 | CC0 1.0 | TreeEnd002_4K-JPG_Color, _NormalGL, _Roughness, _Displacement, _Opacity (.jpg), 53,992,620 in all; taken from TreeEnd002_4K-JPG.zip (77,594,620); the zip's .blend, .usdc, .mtlx and .tres were not kept | 2026-12-25 | public/textures/grain/end-{colour,data}-{1024,2048}.avif (scripts/lib/woodScans.ts) | End grain: the cut stump and the start of the dive |
| teak_veneer | Teak Veneer | Jenelle van Heerden | https://polyhaven.com/a/teak_veneer | CC0 1.0 | teak_veneer_diff_4k.jpg (10,080,072), teak_veneer_nor_gl_4k.jpg (8,702,316), teak_veneer_rough_4k.jpg (11,899,672) | 2026-12-25 | public/textures/grain/flat-{colour,data}-{1024,2048}.avif (scripts/lib/woodScans.ts) | Flat-sawn face: plank, tabletop, case furniture (colour-matched to Wanza) |
| sapele_veneer_02 | Sapele Veneer 02 | Jenelle van Heerden | https://polyhaven.com/a/sapele_veneer_02 | CC0 1.0 | sapele_veneer_02_diff_4k.jpg (9,498,066), sapele_veneer_02_nor_gl_4k.jpg (8,824,873), sapele_veneer_02_rough_4k.jpg (9,399,320) | 2026-12-25 | Not yet | Quarter-sawn face: legs, rails, the ring-to-plank blend (colour-matched to Wanza) |

The three scans are three different species (an unidentified log end, teak and sapele), and
none is Wanza (Cordia africana), the demo's main wood. They are colour-matched in the shader.
Our own photographs of real Wanza boards would replace them.

## Scanned meshes (assets-src/scans/)

Poly Haven does not say which of its models are photogrammetry. The furniture pieces' triangle
counts (196 to 25k) suggest modelled pieces with photographed textures rather than raw scans; only
the stump is a stated photogrammetry scan. Their sizes are real (products.ts takes them).

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| tree_stump_01 | Tree Stump 01 (photogrammetry, 41k triangles, 2K textures) | Rob Tuytel | https://polyhaven.com/a/tree_stump_01 | CC0 1.0 | tree_stump_01_2k.gltf (2,793), tree_stump_01.bin (965,380), textures/tree_stump_01_diff_2k.jpg (3,189,746), _nor_gl_2k.jpg (4,415,649), _arm_2k.jpg (2,801,595) | 2026-12-25 | public/models/lab/tree_stump_01.glb (scripts/build-realism-lab.ts); public/splats/tree_stump_01/ (scripts/prepare-splat.ts, baked) | Realism lab: scanned mesh and the baked test splat |
| modern_wooden_cabinet | Modern Wooden Cabinet (24,976 triangles, 2K textures) | Patrik Pangerl | https://polyhaven.com/a/modern_wooden_cabinet | CC0 1.0 | modern_wooden_cabinet_2k.gltf, modern_wooden_cabinet.bin and textures/*_2k.jpg (8,220,577 in all) | 2026-12-25 | public/models/showroom/gebeta-sideboard.glb and gebeta-sideboard-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Gebeta sideboard (dining room) |
| round_wooden_table_02 | Round Wooden Table 02 (4,254 triangles, 2K textures) | Ulan Cabanilla | https://polyhaven.com/a/round_wooden_table_02 | CC0 1.0 | round_wooden_table_02_2k.gltf, round_wooden_table_02.bin and textures/*_2k.jpg (6,763,187 in all) | 2026-12-25 | public/models/showroom/mesob-round-table.glb and mesob-round-table-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Mesob round table (dining room) |
| modern_arm_chair_01 | Modern Arm Chair 01 (8,916 triangles, 2K textures) | Vibrant Nordic | https://polyhaven.com/a/modern_arm_chair_01 | CC0 1.0 | modern_arm_chair_01_2k.gltf, modern_arm_chair_01.bin and textures/*_2k.jpg (9,221,649 in all) | 2026-12-25 | public/models/showroom/koso-lounge-chair.glb and koso-lounge-chair-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Koso lounge chair (living room) |
| side_table_01 | Side Table 01 (2,756 triangles, 2K textures) | James Ray Cock | https://polyhaven.com/a/side_table_01 | CC0 1.0 | side_table_01_2k.gltf, side_table_01.bin and textures/*_2k.jpg (1,554,684 in all) | 2026-12-25 | public/models/showroom/chereka-nightstand.glb and chereka-nightstand-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Chereka nightstand (bedroom) |
| wooden_table_02 | Wooden Table 02 (196 triangles, 2K textures) | Serhii Khromov | https://polyhaven.com/a/wooden_table_02 | CC0 1.0 | wooden_table_02_2k.gltf, wooden_table_02.bin and textures/*_2k.jpg (1,947,931 in all) | 2026-12-25 | public/models/showroom/piassa-writing-desk.glb and piassa-writing-desk-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Piassa writing desk (office) |
| wooden_display_shelves_01 | Wooden Display Shelves 01 (3,174 triangles, 2K textures) | James Ray Cock | https://polyhaven.com/a/wooden_display_shelves_01 | CC0 1.0 | wooden_display_shelves_01_2k.gltf, wooden_display_shelves_01.bin and textures/*_2k.jpg (1,410,761 in all) | 2026-12-25 | public/models/showroom/arada-bookcase.glb and arada-bookcase-low.glb (scripts/build-showroom.ts: centred on the floor, WebP 2048 / 1024, Meshopt) | Showroom: the Arada bookcase (office) |
| vintage_wooden_drawer_01 | Vintage Wooden Drawer 01 (5,184 triangles, 2K textures) | James Ray Cock | https://polyhaven.com/a/vintage_wooden_drawer_01 | CC0 1.0 | vintage_wooden_drawer_01_2k.gltf, vintage_wooden_drawer_01.bin and textures/*_2k.jpg (6,872,330 in all) | 2026-12-25 | Not shipped | Downloaded for the Abeba dresser; its size does not fit that product, so the dresser stays a built model |

## Photos (assets-src/photos/)

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| log_end_4153349 | Close Up of Wooden Log (Canon EOS 6D, 100 mm, f/2.8) | Damian Apanasowicz | https://www.pexels.com/photo/close-up-of-wooden-log-4153349/ | Pexels licence | pexels-photo-4153349.jpeg (3,914,288; 5472x3648) | 2026-12-25 | public/textures/forest/ (scripts/build-forest-plates.ts) | The hero tree's cut end and the start of the dive |
| log_macro_4354638 | Close-up Shot of a Tree Log (135 mm) | Maksim Goncharenok | https://www.pexels.com/photo/close-up-shot-of-a-tree-log-4354638/ | Pexels licence | pexels-photo-4354638.jpeg (3,412,077; 3072x5472) | 2026-12-25 | public/textures/forest/ (scripts/build-forest-plates.ts) | The closest macro frames of the dive |
| board_flat_129733 | Brown Wooden Surface | FWStudio | https://www.pexels.com/photo/brown-wooden-surface-129733/ | Pexels licence | pexels-photo-129733.jpeg (1,686,571; 2832x2832) | 2026-12-25 | public/textures/forest/ (scripts/build-forest-plates.ts) | Flat-sawn side of the rings-to-plank blend; the plank top at the hand-over spot |
| workshop_ref_5089154 | Clear drinking glass on brown wooden table (a plank on a lamp-lit workshop bench) | Pexels contributor (see source page) | https://www.pexels.com/photo/clear-drinking-glass-on-brown-wooden-table-5089154/ | Pexels licence | pexels-photo-5089154.jpeg (782,874; 2333x3500) | 2026-12-25 | Not shipped | Reference only: side-by-side comparison for the workshop checkpoints |

## Stock photos (assets-src/stock/)

Illustrative photos for the /pieces portfolio, chosen to match the kinds of work in Maika's own
videos. The page says they are illustrative and credits every author in its footer; none is
presented as a Maika piece. Metadata in stock/stock.json. Downloaded at 2400 px from
images.unsplash.com.

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| stock/ | A textured brown sofa in low sunlight | Caroline Badran | https://unsplash.com/photos/a-textured-brown-sofa-bathed-in-dramatic-sunlight-8wfoqYB4LgE | Unsplash License | hero.jpg (849,445; 2400 wide) | 2026-12-27 | public/images/pieces/hero-<width>.{avif,webp} (npm run assets:pieces) | /pieces, hero (illustrative) |
| stock/ | A white sectional sofa and marble coffee tables in a sunlit living room | Franco Debartolo | https://unsplash.com/photos/living-room-with-white-sectional-sofa-391h5ocxZpY | Unsplash License | living-1.jpg (863,375; 2400 wide) | 2026-12-27 | public/images/pieces/living-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, living chapter (illustrative) |
| stock/ | A cream armchair with a gold cushion by a window | Enio Pereira da Silva | https://unsplash.com/photos/cream-armchair-with-gold-pillow-P-4lOEc1PXU | Unsplash License | living-2.jpg (776,522; 2400 wide) | 2026-12-27 | public/images/pieces/living-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, living chapter (illustrative) |
| stock/ | A tufted ochre velvet armchair | Milada Vigerova | https://unsplash.com/photos/shallow-focus-photo-of-brown-padded-armchair-B3wTMszErQY | Unsplash License | living-3.jpg (968,059; 2400 wide) | 2026-12-27 | public/images/pieces/living-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, living chapter (illustrative) |
| stock/ | The curved arm of a white fabric sofa with cushions | Sven Finger | https://unsplash.com/photos/square-white-and-black-throw-pillows-on-white-fabric-couch-bB8YHNYu1d8 | Unsplash License | living-4.jpg (1,375,802; 2400 wide) | 2026-12-27 | public/images/pieces/living-4-<width>.{avif,webp} (npm run assets:pieces) | /pieces, living chapter (illustrative) |
| stock/ | Cream sofas around a marble coffee table | McFollis | https://unsplash.com/photos/elegant-living-room-with-marble-coffee-table-and-cream-sofas-YvLs9Xu-BCE | Unsplash License | living-5.jpg (285,100; 2400 wide) | 2026-12-27 | public/images/pieces/living-5-<width>.{avif,webp} (npm run assets:pieces) | /pieces, living chapter (illustrative) |
| stock/ | An oval dining table with green chairs | Puscas Adryan | https://unsplash.com/photos/stylish-dining-room-with-oval-table-green-chairs-and-plant-649Nu8EOVyM | Unsplash License | dining-1.jpg (881,307; 2400 wide) | 2026-12-27 | public/images/pieces/dining-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, dining chapter (illustrative) |
| stock/ | A dining table with six upholstered chairs under a white pendant | João Emanuel | https://unsplash.com/photos/dining-table-with-chairs-and-light-wby4nFO-m8o | Unsplash License | dining-2.jpg (940,829; 2400 wide) | 2026-12-27 | public/images/pieces/dining-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, dining chapter (illustrative) |
| stock/ | A grey banquette with a round marble table | Franco Debartolo | https://unsplash.com/photos/a-gray-banquette-seating-area-with-a-marble-table-xcZRj4p0XT8 | Unsplash License | dining-3.jpg (549,953; 2400 wide) | 2026-12-27 | public/images/pieces/dining-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, dining chapter (illustrative) |
| stock/ | A dining table with green velvet chairs under a brass pendant | Franco Debartolo | https://unsplash.com/photos/dining-table-with-green-velvet-chairs-3VcUCMoIO7k | Unsplash License | dining-4.jpg (348,570; 2400 wide) | 2026-12-27 | public/images/pieces/dining-4-<width>.{avif,webp} (npm run assets:pieces) | /pieces, dining chapter (illustrative) |
| stock/ | A walnut kitchen with a white island and wooden stools | Clay Banks | https://unsplash.com/photos/modern-kitchen-with-walnut-cabinetry-TDXF1KUyyTk | Unsplash License | kitchen-1.jpg (418,929; 2400 wide) | 2026-12-27 | public/images/pieces/kitchen-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, kitchen chapter (illustrative) |
| stock/ | Walnut and white kitchen cabinetry with a brass tap | Lisa Anna | https://unsplash.com/photos/a-kitchen-with-a-sink-stove-and-cabinets-2g6aRZE9S8s | Unsplash License | kitchen-2.jpg (431,093; 2400 wide) | 2026-12-27 | public/images/pieces/kitchen-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, kitchen chapter (illustrative) |
| stock/ | A run of walnut kitchen cabinets | Sergei Sushchik | https://unsplash.com/photos/brown-and-white-wooden-kitchen-cabinet-DQpUeNzRj6s | Unsplash License | kitchen-3.jpg (1,351,301; 2400 wide) | 2026-12-27 | public/images/pieces/kitchen-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, kitchen chapter (illustrative) |
| stock/ | Open walnut shelving with plates | charlesdeluvio | https://unsplash.com/photos/ceramic-dish-on-shelf-x108OZZfzdc | Unsplash License | kitchen-4.jpg (1,600,214; 2400 wide) | 2026-12-27 | public/images/pieces/kitchen-4-<width>.{avif,webp} (npm run assets:pieces) | /pieces, kitchen chapter (illustrative) |
| stock/ | An office with lit timber shelving | Caroline Badran | https://unsplash.com/photos/modern-office-with-wooden-desk-and-illuminated-shelves-rHGfFRgu5zE | Unsplash License | office-1.jpg (971,542; 2400 wide) | 2026-12-27 | public/images/pieces/office-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, office chapter (illustrative) |
| stock/ | A built-in timber desk and shelving | Caroline Badran | https://unsplash.com/photos/modern-office-with-wooden-desk-and-shelves-ePhpXlJ6H2g | Unsplash License | office-2.jpg (855,324; 2400 wide) | 2026-12-27 | public/images/pieces/office-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, office chapter (illustrative) |
| stock/ | A meeting room with a long table and built-in shelving | David Marquez | https://unsplash.com/photos/conference-room-with-black-table-8ZGZYOLeYz0 | Unsplash License | office-3.jpg (491,930; 2400 wide) | 2026-12-27 | public/images/pieces/office-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, office chapter (illustrative) |
| stock/ | An executive office with dark timber panelling | Tsuyoshi Kozu | https://unsplash.com/photos/elegant-office-with-desk-chair-and-large-window-e2PHzqr3L-0 | Unsplash License | office-4.jpg (1,555,377; 2400 wide) | 2026-12-27 | public/images/pieces/office-4-<width>.{avif,webp} (npm run assets:pieces) | /pieces, office chapter (illustrative) |
| stock/ | A lit walk-in wardrobe with shelves and drawers | Aswa Hanifah | https://unsplash.com/photos/a-walk-in-closet-with-shelves-drawers-and-a-suitcase-qlAWpiUiFyc | Unsplash License | closet-1.jpg (796,041; 2400 wide) | 2026-12-27 | public/images/pieces/closet-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, closet chapter (illustrative) |
| stock/ | A walk-in wardrobe system | Ali Moradi | https://unsplash.com/photos/a-walk-in-closet-filled-with-lots-of-clothes-9KVtDmNnFP4 | Unsplash License | closet-2.jpg (614,742; 2400 wide) | 2026-12-27 | public/images/pieces/closet-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, closet chapter (illustrative) |
| stock/ | A long run of fitted wardrobes | Gabriel Rosenblut | https://unsplash.com/photos/a-large-walk-in-closet-with-a-wooden-floor-22bEhQA7SMo | Unsplash License | closet-3.jpg (486,901; 2400 wide) | 2026-12-27 | public/images/pieces/closet-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, closet chapter (illustrative) |
| stock/ | Three brass candlesticks | Noyo creatif | https://unsplash.com/photos/three-brass-candlesticks-on-a-white-background-mwrMvNJYic8 | Unsplash License | detail-1.jpg (748,665; 2400 wide) | 2026-12-27 | public/images/pieces/detail-1-<width>.{avif,webp} (npm run assets:pieces) | /pieces, detail chapter (illustrative) |
| stock/ | Nesting side tables with marble tops and gold legs | Skiking Photos | https://unsplash.com/photos/a-pair-of-tables-with-marble-top-and-gold-legs-BcK00MSvjSU | Unsplash License | detail-2.jpg (173,839; 2400 wide) | 2026-12-27 | public/images/pieces/detail-2-<width>.{avif,webp} (npm run assets:pieces) | /pieces, detail chapter (illustrative) |
| stock/ | Candles in brass and glass holders | Kier in Sight Archives | https://unsplash.com/photos/a-couple-of-candles-sitting-on-top-of-a-table-zDiEAkCFSA8 | Unsplash License | detail-3.jpg (303,469; 2400 wide) | 2026-12-27 | public/images/pieces/detail-3-<width>.{avif,webp} (npm run assets:pieces) | /pieces, detail chapter (illustrative) |
| stock/ | A marble surface with a single cup | Bill Ringer | https://unsplash.com/photos/a-single-mug-sits-on-a-marble-countertop-2BI6mino4eY | Unsplash License | detail-4.jpg (901,071; 2400 wide) | 2026-12-27 | public/images/pieces/detail-4-<width>.{avif,webp} (npm run assets:pieces) | /pieces, detail chapter (illustrative) |
| stock/ | A bright living room with tall windows | Franco Debartolo | https://unsplash.com/photos/elegant-living-room-with-large-sofa-and-windows-ax88FpOsgeM | Unsplash License | closing.jpg (394,699; 2400 wide) | 2026-12-27 | public/images/pieces/closing-<width>.{avif,webp} (npm run assets:pieces) | /pieces, closing band (illustrative) |

## Footage, image sequences (assets-src/footage/)

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| wood_closeup_7830752 | Close-Up Video of a Wood | Monstera Production | https://www.pexels.com/video/close-up-video-of-a-wood-7830752/ | Pexels licence | 7830752-hd_1920_1080_30fps.mp4 (11,997,089) | 2026-12-25 | public/sequences/wood-closeup/ (scripts/encode-sequence.ts: 2 s to 8 s, 24 fps, AVIF per tier) | Realism lab: test sequence (not in the story) |
| forest_walk_6487246 | Walking into a Foggy Forest | Matthias Groeneveld | https://www.pexels.com/video/walking-into-a-foggy-forest-6487246/ | Pexels licence | 6487246-uhd_3840_2160_24fps.mp4 (54,670,689) | 2026-12-25 | public/sequences/forest-walk/ (scripts/encode-sequence.ts); public/textures/forest/walk-end-1920/2560/3840.avif, the clip's last frame as a still (scripts/build-forest-plates.ts) | Forest chapter plate, 0.00 to 0.17 |

## Filmed elements, shot on black (assets-src/elements/)

| Folder | Asset | Author | Source | Licence | Files | Downloaded | Ships as | Used for |
|---|---|---|---|---|---|---|---|---|
| dust_falling_9665237 | Falling Tiny White Dust Particles on Black Background | cottonbro studio | https://www.pexels.com/video/falling-tiny-white-dust-particles-on-black-background-9665237/ | Pexels licence | 9665237-hd_1920_1080_25fps.mp4 (51,392,031) | 2026-12-25 | public/sequences/dust-falling/ (scripts/encode-sequence.ts: 4 s to 10 s, grey, AVIF per tier) | Realism lab dust layer; workshop floating dust |
| smoke_wisps_855024 | White Smoke | Pixabay | https://www.pexels.com/video/white-smoke-855024/ | Pexels licence | 855024-hd_1920_1080_25fps.mp4 (2,827,498) | 2026-12-25 | public/sequences/smoke-wisps/ (scripts/encode-sequence.ts, grey) | Forest: drifting mist wisps; light-shaft texture inside the beam masks |
| smoke_soft_9694805 | Soft smoke against black background | cottonbro studio | https://www.pexels.com/video/soft-smoke-against-black-background-9694805/ | Pexels licence | 9694805-uhd_4096_2160_25fps.mp4 (31,362,099) | 2026-12-25 | public/sequences/smoke-soft/ (scripts/encode-sequence.ts, grey) | Forest: foreground mist banks |
| powder_burst_3045163 | A burst of white powder thrown in the air | Dan Cristian Pădureț | https://www.pexels.com/video/a-burst-of-white-powder-thrown-in-the-air-3045163/ | Pexels licence | 3045163-hd_1920_1080_25fps.mp4 (14,610,807) | 2026-12-25 | public/sequences/sawdust-spray/ (2.6 s to 5 s, 25 fps) and sawdust-cloud/ (4 s to 14 s, 10 fps), grey AVIF per tier (scripts/build-workshop-set.ts) | Workshop: sawdust thrown by the saw and the cloud it leaves |

## Splats (assets-src/splats/)

No captured splat yet: none with a clear commercial licence was found (Spark's sample splats state
no licence). The lab's splat is baked from the CC0 stump scan above (scripts/lib/splatBake.ts) and
is labelled as baked wherever it shows. A captured splat goes here with the same columns, plus
the capture app and the number of photos.

## Code and tools

| Package | Version | Author | Source | Licence | Ships? | Used for |
|---|---|---|---|---|---|---|
| @sparkjsdev/spark | 2.4.0 | World Labs Technologies, Inc. | https://github.com/sparkjsdev/spark | MIT | Yes, lazily (only where a splat shows) | Gaussian-splat rendering, .spz encoding in scripts/prepare-splat.ts |
| 3d-tiles-renderer | 0.5.5 | Garrett Johnson (NASA-AMMOS) and contributors | https://github.com/NASA-AMMOS/3DTilesRendererJS | Apache-2.0 | Yes, lazily (only with a Google Maps key) | Streaming Google Photorealistic 3D Tiles for the city |
| detect-gpu (benchmark data) | 5.0.70 | Tim van Scherpenzeel (pmndrs) and contributors | https://github.com/pmndrs/detect-gpu | MIT | Yes: the package, and its benchmark JSON copied to public/gpu-benchmarks/ (d-*.json, m-*.json) | Picking the quality tier from the visitor's GPU |
| maplibre-gl | 6.23.1 | MapLibre contributors | https://github.com/maplibre/maplibre-gl-js | BSD-3-Clause | Yes, lazily (only at the city finale) | The real, navigable street map (src/scenes/city/realMap/) |
| @fontsource-variable/noto-serif-ethiopic, @fontsource-variable/noto-sans-ethiopic (Noto Serif / Sans Ethiopic) | 6.0.0 | Google and the Noto project; packaged by Fontsource | https://github.com/notofonts/ethiopic | OFL-1.1 | Yes, as subsets: public/fonts/ethiopic/*.woff2 (only the Ethiopic characters the site uses, made by scripts/subset-ethiopic.ts; the OFL allows subsetting and self-hosting) | The Amharic accents (copy.amharic) |
| subset-font | 2.10.0 | Andreas Lind (papandreou) | https://github.com/papandreou/subset-font | BSD-3-Clause (HarfBuzz: MIT) | No (dev dependency, build time only) | Subsetting the Ethiopic fonts in scripts/subset-ethiopic.ts |
| ffmpeg-static (ffmpeg 7.0.2 static build) | 5.3.0 | eugeneware; ffmpeg by the FFmpeg developers, build by John Van Sickle | https://github.com/eugeneware/ffmpeg-static | GPL-3.0-or-later (package and ffmpeg build) | No (dev dependency, build time only) | Decoding footage in scripts/encode-sequence.ts |

## Generated, not third-party

| File | Made by | Notes |
|---|---|---|
| Google Photorealistic 3D Tiles | Streamed at run time from Google's Map Tiles API (never stored), only with the client's key | Not an asset in this repo. Google's Map Tiles API terms apply; their attribution (logo and data credits) shows on screen with the city (src/scenes/city/GoogleTiles.tsx). |
| city/map.glb | scripts/generate-map.ts, from assets-src/city/overpass.json | Built from OpenStreetMap data, © OpenStreetMap contributors, available under the Open Database Licence (ODbL 1.0, https://opendatacommons.org/licenses/odbl/). Downloaded once from the Overpass API (overpass-api.de) on 2026-12-27 (OSM base 2026-12-27T08:38:20Z): bbox 8.97461,38.71943 to 9.05039,38.80157 (central Addis Ababa), 21,185 ways, 14,579,596 bytes. The credit "© OpenStreetMap contributors" shows under the contact section wherever the map is on screen. `--standin` still builds the old synthetic city with no outside data. |
| public/textures/city/map-low.webp | scripts/generate-map.ts | The low tier's top-down map image, drawn from the same OpenStreetMap data as city/map.glb (ODbL, credited as above). |
| Map tiles and fonts (not shipped, streamed at run time) | OpenFreeMap (tiles.openfreemap.org) | OpenStreetMap data © OpenStreetMap contributors, ODbL 1.0; vector tile schema © OpenMapTiles (CC-BY 4.0); served free, no key, by OpenFreeMap. Credited on the map (MapLibre attribution control) and under the contact section. Our own style (src/scenes/city/realMap/style.ts). |
| public/posters/table-reveal.jpg | e2e/table.spec.ts (a screenshot of our own render) | Static poster for the table reveal. It shows only assets already listed in this file (wood scans, room HDRI) under our grade. Rebuild it after the room changes. |
| grade/tidwood-look.cube, public/grade/tidwood-look.png | scripts/generate-lut.ts | The one look LUT (Realism.md: one grade). Ours. |

## Sound

No sound files ship. All audio (the forest wind, the saw's cut noise and the joint clicks) is synthesised at
run time with the Web Audio API in our own code, so there is nothing to licence. Birds are off
(`birdsUrl` is null). A recorded clip, if one is added later, goes here with the same columns as
the footage table.

## Client material (not third-party)

Maika Furniture's own photos, supplied by the client. They are not covered by the licences
above: use them only for Maika's site, under the client agreement, and drop them if that ends.
The "no real brand" rule at the top applies to third-party assets, not to the client's own.

| Folder      | Asset                                         | Author          | Source                                         | Licence                  | Files                                                        | Received   | Ships as                                                                                                   | Used for                                     |
| ----------- | --------------------------------------------- | --------------- | ---------------------------------------------- | ------------------------ | ------------------------------------------------------------ | ---------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| maika/      | Frames from Maika's TikTok videos (index.md)  | Maika Furniture | https://www.tiktok.com/@maikafurnitureid       | Client-owned, by agreement | 83 PNG frames, mostly 540 x 961, listed in maika/index.md   | 2026-12-25 | Not shipped since the /pieces portfolio (reference for collections.ts and products.ts) | Reference: what Maika makes                  |
| maika/hd/   | Same frames at 2160 x 3844 (when present)     | Maika Furniture | Same videos, full resolution                   | Client-owned, by agreement | Same names as maika/; used instead of the frame when the crop matches | 2026-12-25 | Not shipped                                                                   | Same                                          |
