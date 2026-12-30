# Prehistoric Idle — Art Direction

**Status:** Foundational visual baseline  
**Style:** Detailed, crisp, hand-painted pixel-art aesthetic  
**Palette:** Natural earth tones, muted greens, stone greys, warm wood, restrained highlights  
**Camera:** Top-down orthographic square-grid world; never isometric.

## Ground items and cave-person scale

Cave-person sprites use a slightly reduced, consistent world scale to keep their silhouettes from visually bleeding into full-tile walls. Dropped/storage item sprites are smaller still and centered within their floor tile with proportional aspect ratio; never stretch or crop them. Do not print stack counts over ground sprites. Tapping an occupied storage tile selects that stack and opens a matching compact bottom-left inspection dock showing item type and count out of 50. Use a restrained tile highlight for the selected stack and keep all other stacks free of count labels.

## Manual food selection

When the selected settler's Eat command is active, every occupied food stack in operational Storage Rooms receives a restrained warm-gold tile highlight. Keep the sprite and stack count visible above the highlight. The inspection dock changes its helper text to instruct the player to tap a food tile; the command button becomes a clear Cancel action until a tile is chosen. The selection overlay must remain legible at the smallest supported mobile zoom and must not resemble a construction blueprint.

## Villager selection and inspection

The selected cave person receives a restrained warm-gold ground ring that remains anchored to their world position. While selected and actively moving along a task path, draw that person's current route as a faint warm-cream dashed line from their live position through the remaining path waypoints. Keep it beneath character sprites, subtle over both terrain and interior floors, and hidden for unselected people or when no path remains. The bottom-left inspection dock uses the established dark olive settlement panels, thin muted borders, warm cream text, and compact readable labels. Needs bars use restrained earthy fills and clear numeric percentages. Keep the dock narrow enough to preserve the visible world on portrait iPhone screens. Needs is the first active tab; Stats and Gear may appear as disabled future tabs until implemented.

## Eating animation sheets

`IMG_1749.jpeg` (male) and `IMG_1750.jpeg` (female) are 1152 × 864 JPEG atlases with a magenta matte and a 4 × 4 grid of 288 × 216 cells. Rows are south/front, north/back, west-facing profile, and east-facing profile. Columns are the four sequential eating poses: holding berries, raising them, taking a bite, and lowering the hand. Key the magenta matte per full cell but retain the full 288 × 216 cell bounds so the body anchor does not jump between frames. Render the four frames as a one-shot animation at a consistent cadence; hold the final lowered-hand frame briefly until the action completes. Do not stretch or independently recenter frames. Derive crop boundaries from the decoded sheet dimensions (288 × 216 for the current sheets); never use a hard-coded 256 × 256 crop for these atlases.

## 1. Visual identity

The game should feel like a dense, atmospheric prehistoric wilderness inhabited by a small, vulnerable human settlement. Use the supplied cave-person, flooring, grass/earth terrain, and timber-wall sheets as source material to be selectively cut down and adapted. They are starting references, not a requirement to use every frame or tile.

Dinosystem is an atmosphere and texture reference only. Do not copy its artwork, layouts, or proprietary assets.

## 2. Pixel-art rules

- Preserve crisp edges and intentional pixel clusters.
- Avoid blurry scaling, fractional sprite sizes, and arbitrary stretching.
- Prefer integer-scale rendering where practical; if fractional scaling is unavoidable, validate that the result remains clean on target devices.
- Maintain consistent outline weight, lighting direction, texture density, and scale between assets.
- Keep silhouettes readable at normal mobile gameplay zoom.
- Use transparency for sprite assets; do not ship magenta key backgrounds in final runtime assets.

## 3. World and terrain

Terrain should read as natural ground, not a flat board. Use controlled variation in dirt, compacted earth, stone, grass, mud, and vegetation. Terrain must form coherent regions: broad low-frequency noise establishes patches, finer noise breaks up their boundaries, and tile selection responds to neighboring terrain. Avoid noisy random texture that makes grid placement or paths difficult to read. The IMG_1662 transition atlas must be selected by local edge configuration, never as an unrelated per-cell random choice.

The first map should contain a relatively open starting clearing surrounded by denser forest, rocks, resource nodes, and small environmental details. Keep walkable and buildable areas visually distinguishable without relying on color alone.

World generation must be independent of individual art files. Tile IDs and terrain metadata define gameplay; sprites are presentation.

## 4. Characters

The supplied sheet contains two cave-person variants and multiple poses/actions. Preserve each original sheet unchanged in the repository. Later processing should:
- isolate each frame with consistent padding and pivots;
- remove the magenta background cleanly, including JPEG-compressed fringe and isolated matte pixels;
- preserve outlines, hair, limbs, tools, and held resources;
- separate animation/action states into named assets or atlas regions;
- avoid cropping feet, tools, or shadows;
- document frame dimensions, origin, and animation timing.

Characters should remain visually distinct and readable against the terrain. Do not enlarge small source artwork by crude stretching.

### Character-sheet transparency fix (JPEG magenta key)

The supplied character atlases are JPEGs, so the magenta matte is not a single exact RGB value: compression creates softer pink pixels around silhouettes and occasional isolated magenta pixels inside a frame. The runtime `keyedCrop()` pipeline in `src/assets.js` must therefore:

1. Flood-fill magenta-like pixels connected to the frame boundary using a tolerant chroma test (high red/blue relative to green).
2. Clear those connected background pixels to alpha 0.
3. Also clear remaining isolated pixels matching the magenta matte test, even when they are not boundary-connected.
4. On pixels adjacent to the removed matte, suppress magenta spill while preserving dark outline pixels and the original silhouette.
5. Only then trim transparent bounds with consistent padding; do not alter the original source sheets.

Do not regress to exact-color-only removal: that leaves a thin pink/magenta halo after JPEG compression. Validate cutouts over both light and dark terrain and at actual gameplay scale. If the source artwork changes, re-check the thresholds rather than blindly increasing them, because aggressive chroma removal can damage skin, hair, or warm-colored details.

## 5. Floors, walls, and structures

The supplied **IMG_1659.jpeg** sheet provides dirt, woven, plank, and stone surfaces. Completed, planned, building, and demolition-marked foundation tiles must all sample the matching sub-rectangle of their shared connected-component surface. Never reference an unscoped texture-choice variable from the completed-tile branch; use the surface and source rectangle returned by the construction render index so completed foundations remain renderable and continuous. The default foundation surface is the woven hay/thatch row (second atlas row); reserve plank flooring for later player-selected upgrades or flooring types. Because the thatch is a fine woven texture rather than pixel art, composite the cached terrain with high-quality smoothing when scaled by the camera. Restore nearest-neighbor/crisp rendering before drawing dynamic pixel-art sprites and construction. The supplied **IMG_1662.jpeg** sheet provides sixteen grass/earth transition and ground-detail tiles in a 4 × 4 layout. The active wall art comes from `Gemini_Generated_Image_6ec33fd7c10e14e1.jpeg`, the dedicated Primitive Wood Wall Tileset. Use its square full-tile components: horizontal/vertical straights, single log post, four authored corner blocks, four authored T-junction stem orientations, cross junction, and four directional end caps. Crop each framed artwork region using explicit source rectangles that exclude all headings and captions. Remove neutral mid/light-gray board and card-border pixels throughout the crop (not only edge-connected pixels), while preserving dark outlines and saturated brown timber. Trim the remaining silhouette and fit proportionally into a fixed 256 × 256 tile canvas with a shared center anchor. Preserve each authored orientation exactly; never rotate a finished wall sprite. Exclude the fortified decorative block, arrow-slit variants, palisade, and doorway frame from the automatic wall connection atlas.

Use the originals as source sheets. For IMG_1662, the runtime crop regions are 206 × 206 pixels at x/y offsets 40, 286, 532, and 778. Do not assume every tile is a seamless repeat. The renderer currently selects transition pieces from a four-neighbor grass mask; validate the atlas-to-mask mapping in-game and adjust it if any edge, corner, or repeated pattern fails to connect naturally.

Walls use the dedicated `Gemini_Generated_Image_6ec33fd7c10e14e1.jpeg` Primitive Wood Wall Tileset. Extract the square full-tile components: horizontal/vertical straights, isolated log post, four authored corners, four authored T-junction stem orientations, cross junction, and four directional end caps. Crop only each framed artwork region with explicit source rectangles, excluding all headings and captions. Remove neutral mid/light-gray board and card-border pixels throughout the crop, not only edge-connected pixels, while preserving dark outlines and saturated brown timber. Trim the remaining silhouette and fit proportionally into a fixed 256 × 256 tile canvas with a shared center anchor. All connection orientations are authored separately; never rotate a completed 2.5D wall sprite in-engine. Assemble all 16 cardinal-neighbor variants using the existing four-direction lookup. Do not use the fortified decorative block, arrow-slit variants, palisade, or doorway frame in the automatic connection atlas. Each wall tile draws one coherent component without duplicate backing artwork. Completed foundation/floor tiles adjacent to a wall extend their surface beneath the inner half of that wall tile, so indoor flooring meets the wall with no exposed grass seam. The current Timber Swing Door occupies one square tile between opposing wall tiles and never replaces its supporting walls. Its source `IMG_1690.jpeg` is a 4 × 4 animation atlas of 256 × 256 square cells: each row represents a hinge/orientation direction and columns progress from closed through the swing to fully open. Remove the magenta matte but preserve each complete square cell; render without stretching or cropping so the log gate keeps its original proportions. Select the hinge direction that meets the nearby perpendicular corner-wall junction. Keep the gate closed when idle and animate its swing while a villager approaches. Legacy hide-curtain artwork may remain loaded only for older two-tile saved doors. Previously saved one-tile woven-gate records use the new swing-door atlas; do not load or offer the old woven-gate artwork. In the wall atlas, a door counts as a connected neighbor when the wall tile's adjacent grid cell overlaps the door footprint, including corner support tiles; perpendicular corner neighbors remain independent connections. Adjacent foundation/floor tiles must read as one continuous woven surface: stretch a shared component-wide texture across each orthogonally connected run and clip it to the actual occupied tiles. Do not repeat independently split square textures at every tile boundary. Floor patterns should tile without visible seams or accidental edge halos.

Buildings must communicate construction state: planned, under construction, completed, damaged, and selected. Interior visibility should expose actual floor, walls, doors, furniture, and occupants when roofs are hidden. Storage Rooms are marked through room designation, not a separate building sprite. Keep the interior floor art visible and place a compact, high-contrast count label on each occupied storage tile (W, S, or F plus the stack count). The label must remain legible at normal mobile zoom without obscuring the woven floor texture; hide it when the tile is too small to read. Draw the corresponding item artwork from `IMG_1670.jpeg` above the label, proportionally contained within the tile with transparent padding preserved. Do not stretch the sprites or let them spill into neighboring floor tiles. Keep the count label readable below the object.

## 6. Natural resource atlases

The supplied `IMG_1671.jpeg`, `IMG_1672.jpeg`, and `IMG_1673.jpeg` sheets are 4 × 4 magenta-matte atlases for trees, rocks, and berry bushes respectively. Each row is a visual variety. For trees, columns are: intact tree; partially chopped tree; felled tree with its stump and fallen trunk; and the remaining stump with chips. Preserve the original sheets unchanged. `src/assets.js` loads each 256 × 256 cell through the tolerant magenta-key and trim pipeline, exposing named resource atlases to the renderer. Unlike character sheets, resource frames also clear unmistakable magenta pixels throughout the full frame, not only matte connected to the crop edge; this removes enclosed pockets between branches and inside foliage while keeping the stricter all-frame key isolated to resource art. World nodes carry deterministic `variant` and `stage` fields; stage 0 is the intact natural-world appearance and stage 3 is the stump awaiting cleanup. Draw these larger-than-cell sprites anchored to the resource cell ground point, not stretched to a single tile. Keep grid occupancy and movement/buildability metadata independent of sprite dimensions. The stump remains a solid obstacle until a villager finishes the clearing task, then the node is removed and its cell becomes clear.

## 7. UI

The UI should feel like part of a polished mobile game, not a desktop management interface compressed onto a phone.
- Compact status and resource information.
- Large, comfortable touch targets.
- Contextual inspectors and bottom sheets on narrow screens.
- Clear build categories, costs, footprints, and placement feedback.
- Strong hierarchy and restrained iconography.
- Readable labels; do not rely on tiny text or color alone.
- Avoid persistent panels that obscure the active world area.

Prototype portrait and landscape before committing to one primary orientation.

## 8. Lighting, effects, and animation

Use consistent light direction and restrained atmospheric shading. The dynamic world-lighting pass combines directional daylight, tile-raycast occlusion from trees, rocks, completed structures and walls, subtle screen-space form shading, and warm campfire light. Keep object cast shadows clearly defined with a lightly softened edge, while cave-person shadows use broad, fully feathered edges and tapered ends, and compress their vertical reach slightly so tall blockers do not throw oversized bands across the map: the cached lighting surface is rendered at 1/5 screen resolution and composited smoothly, avoiding the noticeably blurry 1/6-resolution pass. Directional occlusion should remain visible around structures without crushing the natural earth-tone palette. Rebuild the expensive pass at a throttled cadence; never couple lighting work to simulation updates or allow it to stall villager movement. Effects should communicate events without hiding gameplay. Character actions should be recognizable at small scale: idle, walk, gather, carry, build, flee, and later fight or handle animals.

Keep animation loops economical for mobile. Do not animate every decorative element continuously if it harms performance. 
## 9. Asset pipeline and file hygiene

- Preserve original uploaded sheets unchanged.
- Store source sheets separately from processed runtime assets.
- Record source, frame bounds, pivot/origin, scale, animation frames, and transparency treatment.
- Prefer separate assets or focused atlases over one oversized sheet when it improves iteration.
- Never replace approved source art with placeholders without explicit approval.
- Inspect transparency edges against multiple backgrounds before accepting a cutout.

## 10. Visual acceptance checklist

- Crisp at iPhone gameplay scale.
- No magenta/white fringe around cutouts.
- No cropped limbs, tools, or shadows.
- Consistent scale, outline, and lighting across assets.
- Floor tiles join seamlessly.
- Wall connections and door openings align.
- Selected/invalid/valid placement states are unmistakable.
- Art supports gameplay readability rather than obscuring it.


## Rear-facing movement atlases

The replacement rear-view character sheets are `IMG_1751.jpeg` (male) and `IMG_1752.jpeg` (female). Both were visually inspected as 1152 × 864 JPEGs with a magenta matte and a regular 4 × 4 grid of 288 × 216 cells. Rows are south/front, north/back, west-facing profile, and east-facing profile; columns contain the four sequential movement poses. Use only row 2 (north/back) as the replacement back-facing walk/idle animation, with columns 1–4 played in order at the existing movement cadence. Preserve the complete 288 × 216 cell bounds and shared center anchor; do not trim or independently recenter frames. Run the tolerant JPEG matte key and clear enclosed magenta pockets for these sheets, while retaining dark outlines and character details. The original sheets remain unchanged in the repository. Existing carry, work, and eating atlases continue to supply their action-specific poses until matching rear-facing action art is provided.


## Sleeping-mat furniture atlas

`IMG_1753.jpeg` is the sleeping-mat furniture sheet. It is loaded as a four-column, single-row JPEG atlas; the runtime derives each cell width from the decoded image dimensions and preserves the complete cell bounds. The four cells contain alternate mat designs/orientations and are used as deterministic visual variants for placed sleeping mats. Remove the magenta JPEG matte per cell, including enclosed pockets, without trimming or independently recentering the artwork. Render each mat proportionally within one square grid tile, on top of the ground/floor and beneath villagers. Sleeping mats are walkable floor furniture: they do not occupy the cell's movement or building collision. Planned mats use a restrained blueprint treatment; demolition-planned mats receive the established warm red demolition overlay.


## Two-tile sleeping mats

Sleeping mats occupy a true 2 × 1 or 1 × 2 grid footprint. The horizontal variants are the third and fourth cells of `IMG_1753.jpeg`; the vertical variants are the first and second cells. Preserve each full atlas cell and its alpha-keyed silhouette, select a variant that matches the chosen footprint orientation, and scale it to fill the corresponding two-tile bounds without stretching. Render the complete sprite and a strong cyan dashed footprint for planned/under-construction mats so the designation remains visible at gameplay zoom. Completed mats remain fully visible at the same world scale; demolition plans receive a warm red overlay and cross. The rotation control and R key toggle the footprint between horizontal 2 × 1 and vertical 1 × 2.


## Construction blueprint ghosts

Blueprints should read as transparent previews of the finished object, in the same visual language as RimWorld's construction plans. Show actual object artwork at its real world footprint and orientation, with enough transparency that terrain, floors, neighboring structures, and occupants remain visible underneath. A quiet cyan/sea-glass wash and fine dashed edge communicate that it is a plan; avoid replacing the object with a blank tinted tile or heavy opaque grid. Wall ghosts use the same 16-variant primitive timber connection set and neighbor resolution as completed walls, including adjacent planned/draft pieces and door openings, so corners, straight runs, and T-junctions already look connected before construction begins. Door ghosts show their actual gate sprite in the correct opening and hinge orientation. Foundation ghosts show the real thatch tile. Building ghosts show their floor and wall silhouette. Furniture ghosts retain their actual sprite and full footprint. Under-construction progress should mask or reveal the same silhouette rather than swap it for a generic placeholder. The live cursor preview and persistent placed blueprint use the same art and connection rules. Keep invalid placement feedback distinct with a warm red tint, but never hide the object shape entirely.


## Blueprint ghost renderer implementation

Persistent plans and live placement previews render the finished object's actual artwork under a consistent translucent sea-glass treatment, noticeably lighter than completed construction. Use approximately 0.46–0.54 alpha for persistent ghosts and cursor previews (with invalid placements dimmed further), so completed structures remain visually distinct. Keep the ghost artwork itself as the only blueprint indicator; do not restore tile outlines. Buildings reuse their completed floor and wall silhouette; wall plans and cursor previews resolve all four cardinal neighbors through the same 4 × 4 wall atlas, including neighboring draft/planned walls and door openings; door plans show the real gate atlas frame and hinge orientation; foundation plans show the actual thatch surface; and furniture plans show the full proportional sprite and footprint. Construction progress masks the same object silhouette rather than replacing it with a generic tile. Keep this renderer additive: do not replace the completed-object drawing paths or terrain cache when changing blueprint presentation. Validate every category at mobile zoom and confirm the existing world, villagers, save data, and construction jobs remain visible.


Blueprint presentation refinement: persistent plans and live placement ghosts show only the translucent planned-object artwork. Do not add tile-sized cyan fills, dashed perimeter rectangles, or duplicate footprint outlines over the ghost sprite. Invalid placement may reduce ghost opacity or use a restrained red tint on the object itself, but must not draw a separate grid-cell frame.


## Day and night lighting

The world lighting is driven by the persistent settlement clock, not wall-clock time. Apply a restrained full-map screen-space tint after terrain, construction, resources, villagers, and placement previews have rendered. Daylight should retain the approved natural earthy palette and crisp pixel-art contrast. Dawn and dusk add a subtle warm amber cast while the overall scene transitions smoothly; night uses a muted deep blue-black darkening that preserves enough detail to read terrain, walls, doors, villagers, and construction plans. Do not add a separate opaque night layer, blur, gradients that obscure tile readability, or darken the HTML interface. Keep lighting inexpensive: one or two canvas fills per frame, with no per-tile lighting calculations. Future local light sources may be layered on top without replacing this global cycle.


## Ambient Lumen lighting and sleeping settlers

Use a restrained Lumen-inspired ambient treatment rather than a heavy full-screen night filter. The settlement clock smoothly shifts the world through warm dawn, natural daylight, amber dusk, and cool blue-black night. Preserve terrain texture, wall silhouettes, character outlines, blueprint ghosts, and pixel-art sharpness. Keep the global tint as one inexpensive screen-space pass. Completed campfires cast a soft, warm radial pool with subtle low-amplitude flicker; the glow falls off naturally and is composited after the global night tint so nearby ground and structures retain warmth. Limit simultaneously rendered campfire lights to a small number of visible sources for mobile performance. Do not use blur, opaque night layers, per-tile light calculations, or lighting over the HTML interface.

At night (8:00 PM–6:00 AM settlement time), cave people finish any carried delivery before seeking rest, then walk to an available completed sleeping mat. A sleeping settler is drawn in a compact horizontal resting pose on the mat with a subtle sleep cue; vertical mats rotate the resting pose to match their orientation. If no mat is free or reachable, the settler rests in place with slower recovery. Sleep recovery is stronger on a mat, hunger drains more slowly during sleep, and critically low hunger can interrupt the routine. Settlers wake at 6:00 AM and return to normal autonomous priorities. Use the new species-specific 4 × 4 sleep atlases (IMG_1755.jpeg male, IMG_1756.jpeg female) with all four directional rows and their four subtly looping sleep frames. Key the magenta matte using the established connected-background cleanup and remove pink edge spill without touching the original source sheets. Crop each directional row to the union of visible pixels across all four poses, applying the exact same crop rectangle to every frame in that row. This removes excessive transparent padding while preserving identical dimensions and a shared center anchor. Scale the visible sleeping character to fill the 2 × 1 or 1 × 2 mat footprint at a comparable world-space size to the regular 52-pixel villager sprite; never shrink the character to fit the unused atlas whitespace or independently resize individual frames; do not squash the character or overlay a second generic Z indicator because the atlas already contains sleep cues. Keep the animation cadence calm and tied to real render time, even while the simulation fast-forwards.


## Housing warnings in villager inspection

Show concise red uppercase NEEDS A BED and NEEDS A ROOM warnings directly beneath the selected settler's needs bars when those comforts are missing. Use the established muted warm-red warning color and compact typography; do not add icons, badges, panels, or large alerts. Hide the warnings entirely once the settlement has a completed sleeping mat inside a fully completed room. Keep the existing needs, trait, and Eat command layout intact.


## Cave-person drifting locomotion

Villager travel uses continuous world-space positions and velocity-driven acceleration/deceleration while grid paths remain authoritative for collision and destination access. Movement should feel like a gentle, confident glide rather than stepping between tile centers: ease into motion, maintain a steady cruise, round path corners with a short look-ahead target, and brake smoothly at destinations. Facing follows actual velocity. Keep the existing directional walk sheets and action-specific work/carry/eat/sleep animations; do not add visible leg cycles or a separate footstep bob that fights the floaty drift. A very restrained body bob may remain, but it must not make the character appear to hop. Preserve the existing sprite scale, ground anchor, selection ring, route line, and wall-clearance behavior. Movement interpolation must be frame-rate independent and collision-checked in small world-space increments so high simulation speed or a long frame cannot tunnel through walls. Idle wander uses the same acceleration/deceleration language with a slower cruise speed.

## Continuous villager glide refinement

Do not steer cave people toward individual tile centers. Convert grid routes into continuous world-space curves with rounded corners and use a forward look-ahead target so characters glide through turns without stop/start corrections. Keep collision checks along every movement step and preserve the exact destination interaction points. Movement should be visually grounded: no sinusoidal body bob or hopping offset while walking.

## Stable continuous pawn locomotion

Villager movement must not rebuild a smoothed route from the pawn's changing position every simulation tick. Grid pathfinding supplies a route once; locomotion converts it into a fixed rounded world-space curve and follows that curve with monotonic route progress and a forward look-ahead target. Keep velocity continuous through bends, use small collision-safe integration steps, and avoid snapping to intermediate tile centers. The visual goal is the steady, natural pawn traversal of RimWorld: grid-aware navigation underneath, continuous movement on top.

## Replacement cave-person base sheets

Use the final `IMG_1766.jpeg` sheet for the male body and `IMG_1767.jpeg` for the female body; these supersede the earlier draft sheets. Each is a 4 × 4 sheet: the four rows are south/front, north/back, west-facing profile, and east-facing profile; the four columns repeat the same static pose. Crop one full first-column cell per row using dimensions derived from the decoded image. Remove the magenta matte, preserve the complete cell pivot, and render the resulting body sprite as the sole character artwork. These sprites intentionally have no hands/arms. Do not overlay, load, or animate the legacy walking, carrying, working, eating, or sleeping character sheets. Villager actions and needs remain gameplay states, not separate body-animation atlases.


## Physical carried-item presentation

When a cave person has an active `carry` action and a `carryType`, render the matching keyed item sprite from the existing ground/storage item atlas (`assets.storageItems`) as a small, proportional floating object close to the hand side of the body. Offset it by facing direction so it reads as being held while walking or waiting to deliver. Reuse the same wood, stone, and food art as ground stacks; do not load or animate legacy carrying character sheets, invent separate held-item artwork, or change carry simulation. Keep the item clearly smaller than the pawn and crisp at mobile zoom levels.


## Sleeping-mat visibility and tucked-in head presentation

The `IMG_1753.jpeg` sleeping-mat atlas is a four-column, single-row image. Each variant occupies one quarter of the decoded image width and the full decoded image height. Never divide its height by four: doing so crops away most of each mat and makes completed furniture appear missing. Preserve all four complete source cells, key the magenta matte per cell, and trim only transparent bounds. Render the mat beneath settlers, at its complete 2 × 1 or 1 × 2 footprint, using its saved variant and orientation.

When a settler sleeps on a completed mat, do not draw a full-body sleeping sprite. Extract a small head-only cutout from the corresponding directional row of that settler's current static base-body sheet (`IMG_1766.jpeg` / `IMG_1767.jpeg`). Keep the species assignment and direction consistent with the normal body renderer. Position the head at the end of the mat along its long axis, with the sleeping-facing direction determining which end; vertical mats use the north/south direction and horizontal mats use east/west. The head renders above the bedding while the body remains hidden underneath. Floor sleepers without a mat retain their existing compact static-body presentation. This is presentation only; sleeping jobs, reservations, needs, recovery, room bonuses, and save data are unchanged.


Sleeping head orientation refinement: rotate the head cutout 90 degrees so it reads as a person lying along the mat rather than an upright portrait/selection marker. The rotation must point the crown inward toward the covered body and reverse at the opposite end of the mat. Keep the head anchored at the mat end and retain the directional/species-specific source cutout.


Settler scale refinement: render the current static cave-person bodies at a 48 px reference height (slightly smaller than the previous 52 px), keeping crisp pixel-art rendering and existing proportions. This changes sprite presentation only, not world-space footprint or gameplay interaction. Desktop camera input includes pointer-anchored mouse-wheel/trackpad zoom and keyboard zoom; mobile retains one-finger pan and two-finger pinch.


## RimWorld-referenced dynamic shading

RimWorld is the primary visual reference for the world shading system. Keep top-down material shading practical and restrained: subtle directional surface definition, readable contact/directional shadows, and warm local lights that preserve sprite silhouettes and the established earthy palette. Avoid glossy 3D-style specular, exaggerated bloom, volumetric fog, cinematic contrast, or dramatic light shafts. The first runtime pass derives a low-resolution screen-space normal field from the rendered scene's luminance gradients and combines it with tile-aware raycast shadows from trees, rocks, completed structures, walls, and campfires. Existing art remains the source of truth; do not recolor, replace, or redraw approved sprite sheets to force the lighting effect. Future authored normal maps should be optional material enhancements layered on top of this generated baseline.


**Lighting implementation status:** The dynamic-lighting pass is active in the world renderer with a cached, throttled update. Keep cast shadows compact and relatively thin. Shadows must begin immediately outside the casting object's occupied footprint, not appear detached or drift from its base; do not shade an object's own occupied cell as its cast shadow. RimWorld remains the shading reference; keep the result restrained and readable.


## Wall silhouette readability

Primitive timber wall components retain the existing four-cardinal-neighbor auto-connection selection and rotation. Render a restrained, crisp near-black silhouette just outside the sprite alpha, then draw the original cell over it. The outline must follow each cell's actual transparent silhouette so straight runs, ends, corners, and junctions connect cleanly; avoid a generic square tile border. Keep the outline thin and stable across zoom levels.


## Cast-shadow proportion and grounding refinement

Directional cast shadows use a shorter ray reach and reduced opacity so they remain secondary to the objects that create them. Compress the vertical ray component slightly more than before while preserving horizontal reach. When testing a ray, ignore the sample's own occupied tile: the object itself is not part of its cast shadow, and the shadow should begin directly beyond the object's footprint/base. Keep this tile-aware origin behavior consistent for trees, rocks, completed buildings, walls, and closed doors.


## Ground and carried item grounding

Storage/ground item sprites sit horizontally centered on a consistent lower-tile baseline, with their bottom edge close to the tile's lower edge so they read as resting on the terrain. Apply a thin, restrained near-black outline by drawing the sprite's actual alpha silhouette at small cardinal offsets before its original pixels; never add a rectangular tile border. Wood bundles retain their established size, while berry clusters and stones are slightly smaller and remain proportionally scaled. Carried items reuse these same outlined sprites near the facing-side hand position, with no ground-baseline offset; keep them visibly floating beside the body and smaller than the pawn. Preserve crisp rendering and the existing item art.


## Gradual dawn/dusk cast-shadow fade

Directional cast shadows should not disappear at the instant global daylight begins fading. Give them an independent smooth transition: full daytime definition maintained through early dusk, then a smooth fade beginning at 19:00 and reaching darkness by 21:00; gradual return through dawn from 04:30 to 06:00. This cast-shadow schedule is independent of the broader daylight fade, which begins at 18:00. Preserve the compact ray reach, subtle opacity, grounded origin, and existing restrained RimWorld-like shading. Do not alter the broader day/night color transition or campfire illumination.


## Cave-person grounding shadows

Cave people cast compact directional shadows through the same low-resolution, cached ray-cast lighting pass used for trees, rocks, buildings, and walls. The ray origin follows each pawn's continuous world-space ground position so shadows glide with walking rather than snapping to grid cells. Keep the cast thin, short, and aligned away from the sun, with the shared gradual dawn/dusk fade. Use a broad Gaussian feather along both sides, a short grounded-root fade, and a long, gradual far-tip taper spanning over one world tile. Preserve a clearly visible central body and enough opacity to read over daylight terrain; the shadow should softly blend into the terrain, not vanish. Fade zones must span multiple pixels in the 1/5-resolution lighting buffer; avoid narrow fades that collapse into solid, sharp shapes. Do not add a separate oval/contact shadow or cast a body shadow for settlers tucked beneath sleeping mats when only the head is visible.

## Construction category navigation

Keep every construction category directly reachable on desktop and mobile. Build tabs wrap onto additional rows when the panel is narrow; do not rely on a hidden horizontal scrollbar or horizontal-wheel gesture to expose categories. The build panel itself remains vertically scrollable when the wrapped categories and catalog exceed its available height.


## Performance is part of the art direction

Visual quality must never come at the cost of a sluggish or unresponsive game. Preserve the approved lighting, shadows, sprite scale, materials, and animation while keeping rendering work bounded: cache static layers, cull off-screen objects, avoid per-pixel/per-frame allocations, throttle expensive lighting and decorative effects, and keep simulation work separate from presentation. Prefer efficient compositing and cached surfaces over repeatedly rebuilding visual layers. Validate dense scenes and camera movement on iPhone Safari; do not simplify or remove approved visual features as a shortcut without explicit approval.


## Connected foundation surface generation

A connected floor/foundation component builds a component-sized canvas from its selected 202 × 202 thatch source tile, stretching that source across the component bounds and sampling each member tile's corresponding subsection. Never divide the original single-tile source into per-member source rectangles. The construction render-index cache must include the loaded asset object in its validity check because the first render may run before asynchronous art loading completes; otherwise a cached null surface persists after assets become available and the renderer displays its brown fallback.


## Primitive wall component sizing

Use the dedicated `Gemini_Generated_Image_6ec33fd7c10e14e1.jpeg` wall sheet, not the earlier presentation atlas. Extract each full-square 128 × 128 component at its measured center, remove only the connected gray board backdrop, trim to the visible timber silhouette, and fit proportionally into a fixed 256 × 256 tile canvas. Use the four separately authored corners, four separately authored T-junction stem orientations, cross, and four directional end caps directly. Do not rotate any finished 2.5D wall sprite in-engine: top caps and lit front faces have fixed directional lighting. Preserve the single-post isolated-wall variant and the existing four-cardinal-neighbor lookup for all 16 combinations. Never stretch artwork non-uniformly or draw a duplicate backing silhouette.
