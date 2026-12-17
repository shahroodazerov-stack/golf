# Pebble Beach Golf Links

An unofficial, single-player Three.js golf simulation inspired by the supplied round at Pebble Beach. The 18 holes are hand-built approximations using pin distances and camera views from the recording. No video playback is required.

## Run

Use Node 22.12 or later and run `npm ci`, then `npm run dev`. Open the Vite address in a WebGL 2 browser. Run `npm test` for the simulation tests and `npm run build` for the static site.

## Play

| Input | Action |
| --- | --- |
| Tap the course or press Space | Hit at the selected power |
| Hold Space or press and hold the meter | Release to set swing power |
| Drag, arrows or WASD | Aim and adjust distance |
| Shift + arrows | Fine adjustments |
| Q / E or mouse wheel | Change clubs |
| C | Cycle full shot, pitch, chip and splash |
| J / L and I / K | Adjust curvature and loft |
| V or tap the pin label | Inspect landing area |
| Space during flight | Speed up |
| H or Escape | Toggle controls |

## Implementation

The ball advances at 240 Hz in metres. The preview and live shot use the same equations for launch, aerodynamic drag, spin lift, impact, rolling friction, terrain slope and cup capture. The golfer uses a skinned mesh with a two-link solver for each limb. The terrain's height and distance fields drive both ball response and shading.

For repeatable camera comparisons, open `/?still&frame=465` at 640 × 360. The reference drive starts at frame 473 and strikes at 499. Use `/?hole=7` to start from a different hole, or `/?still&hole=7&scout` for its landing view.

The original course survey, animation and physics data are unavailable. The models, materials and mechanics are estimates. See [asset credits](CREDITS.md).

## Development handoff

Read [HANDOFF.md](HANDOFF.md) for the current build, known issues, test results, reference timing, screenshots and recommended next steps. The [offline tools](tools/offline/README.md) preserve the original mesh export, tree baking and frame analysis workflows. The game runs with the assets already in this repository.
