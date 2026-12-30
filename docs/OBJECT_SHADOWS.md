# World-object cast-shadow refinement

The dynamic lighting pass uses the cave-person shadow as the softness reference, while retaining object-appropriate scale and reach.

- Object shadows are still derived from the existing tile-aware blocker grid; no separate screen-space oval/contact shadows are added.
- Cast-shadow samples use three parallel ray samples across the light direction, blended to create a restrained soft penumbra at the 1/5-resolution lighting buffer.
- The ray hit distance drives both a short fade beside the object's occupied footprint and a long 1.15-world-tile far-tip taper. This removes the previous binary blocked/unblocked silhouette and abrupt shadow termination.
- A sample inside an object's own occupied tile is not shaded as that object's cast shadow. The cast begins immediately outside the footprint.
- The sun direction follows a restrained southern arc through the day rather than reaching a perfectly horizontal east/west ray at 6 PM. This avoids axis-aligned tile-ray sampling that weakened the visible penumbra late in the afternoon.
- Existing object footprints, vertically compressed ray direction, 5.5-tile maximum reach, pawn shadow implementation, local campfire occlusion, and independent dawn/dusk envelope remain intact.
- Object shadow opacity remains restrained and slightly below the cave-person shadow opacity. Multi-tile buildings cast from their occupied tiles; trees, rocks, walls, and completed closed doors continue to use the existing blocker coverage.
- No renderer draw-order, world simulation, save schema, or source artwork changes are part of this refinement.

The lighting cache remains throttled independently of simulation updates. The service-worker shell cache is versioned whenever runtime lighting code changes.

### Daylight shadow contrast

The cast-shadow opacity is reinforced slightly by daylight so the ambient daylight pass does not make both pawn and object shadows appear to fade prematurely. The independent clock envelope remains authoritative: shadows hold full strength until 19:30, fade gradually to 21:00, and return between 04:30 and 06:00. Do not use daylight level itself as a shadow fade schedule.
