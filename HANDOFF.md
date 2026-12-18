# Golf recreation · historical engineering handoff

This document records the earlier 85930a9 baseline. For the current replay see the [README](README.md). The [frame study](tools/offline/README.md#continue-the-reference-study) now includes the full recording.

**Checkpoint** · [816b8ce](https://github.com/shahroodazerov-stack/golf/commit/816b8ce49388b82db1e835b67be97c74fe1617c5) is the last gameplay change on `main`. The handoff adds documentation, captures, offline scripts and partial measurements. Development stopped at the user's request. No long-running extraction or rendering job needs to be monitored.

The current build is a playable, single-player, 18-hole Three.js approximation of the supplied Pebble Beach round. It simulates each shot from player inputs. The full filmed sequence, exact player likeness, console-level visual detail and original game physics remain unfinished. A single 640 × 360 recording gives useful timing and layout constraints but leaves the 3D geometry, materials and physical parameters underdetermined.

## Start here

From a clean checkout, use Node 22.12+ and a WebGL 2 browser. The verification machine used Node 24.22.3 and npm 11.19.1.

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

Open the address Vite prints. See [controls](README.md#play). Tap Space to use the suggested shot. Press V before a shot to inspect the landing area. Press Space in flight to speed up and again at the result to advance. The static build in `dist/` can also be served with `npm run preview`. No video, additional model downloads or backend are needed to play.

### Visual baseline

Both images below were rendered by the game at 960 × 540 in headless Chromium with software WebGL, using the gameplay checkpoint above. Click either for the full-size image. For comparison to the source use a 640 × 360 viewport at device scale 1.

| First tee · `/?still` | Seventh green · `/?still&hole=7&scout` |
| --- | --- |
| [![Opening tee with player and gallery](docs/baseline/tee-1.png)](docs/baseline/tee-1.png) | [![Scout view of the seventh green](docs/baseline/scout-7.png)](docs/baseline/scout-7.png) |

Look first at the gap between the golfer's hands and the grip, pose at the top of the swing, shadow direction, tree silhouettes, crowd spacing, mowing stripes and the shoreline behind the seventh green. The first tee's framing and yardages are closer to the reference than its vegetation, clothing detail and lighting. On the seventh, the grid, bunker contours and distant rocks still need attention.

## What shipped

| Commit | Scope |
| --- | --- |
| [979016a](https://github.com/shahroodazerov-stack/golf/commit/979016a) | Eighteen hole definitions, terrain queries, clubs, launch, wind, spin, drag, lift, bounce, roll, penalties and cup capture |
| [2609ccf](https://github.com/shahroodazerov-stack/golf/commit/2609ccf) | Browser game, shot controls, skinned player, club animation, swing solver, tracer, cameras, HUD, stroke play and results |
| [816b8ce](https://github.com/shahroodazerov-stack/golf/commit/816b8ce) | Animated galleries, tournament structures, tree lighting variants, cliffs, rocks and additional shot and full-round tests |

### Where to make changes

| Area | Entry points and constraints |
| --- | --- |
| Scene lifecycle | [main.js](src/main.js) loads assets, builds a scene per hole, updates the golfer, shadows, flag, ocean, gallery and HUD, then renders. `draw()` rebuilds when the course object changes. `window.golf` becomes available after loading. |
| Hole shape | [course.js](src/game/course.js) defines par, pin yards, dogleg, rise, green size, sun, opening club, coast and traps. World coordinates are metres, +Y up, −Z downrange and +X right. Many shape helpers take positive station `d = -z`, while `height(x,z)` and `surface(x,z)` take world coordinates. Preserve that distinction. |
| Ball simulation | [physics.js](src/game/physics.js) exports the bag, surfaces, `launch`, `BallFlight` and `simulate`. Physics advances at 240 Hz. Aim is in radians. Face, path, shape and extra loft are in degrees. Power 1 means 100%. HUD yardage uses 0.9144 m per yard. |
| Round and controls | [round.js](src/game/round.js) owns aim → charge → swing → flight → result → next shot or hole → complete. `prepare()` chooses the lie and club, `suggest()` searches power, `predict()` samples the same simulation used by live play. [input.js](src/game/input.js) handles pointer and keyboard input. |
| Player | [swing.js](src/render/swing.js) interpolates pelvis, torso, grip and shaft keyframes relative to impact. Its local axes are +X toward the target, +Y up, +Z from the feet toward the ball. [golfer.js](src/render/golfer.js) reads the skinned player, solves limbs and attaches accessories and club. |
| Cameras and feedback | [director.js](src/render/director.js) selects tee, scout, flight, landing and putting views. [guide.js](src/render/guide.js) draws predicted or actual trajectory ribbons. [hud.js](src/ui/hud.js) and [style.css](src/style.css) draw the DOM overlay and results. |
| Ground and light | [terrain.js](src/render/terrain.js) samples the course, shades surface transitions and draws the putting grid. [landscape.js](src/render/landscape.js) handles sky, directional and hemisphere lights, fog, distant trees and ocean. The sun shadow camera covers a 22 m square around the shot origin. |
| Scenery | [vegetation.js](src/render/vegetation.js) handles foreground trees, [coast.js](src/render/coast.js) places rocks and hills, and [gallery.js](src/render/gallery.js) handles spectators and tournament structures. See [asset credits](CREDITS.md) and [offline production notes](tools/offline/README.md) for mesh and tree exports. |

## Reproduce the current behavior

### Static views and stepping

* `/?hole=17` starts live play on the seventeenth. Earlier scores are empty.
* `/?still` draws the initial aim state once. `/?still&hole=7&scout` selects the elevated preview. Input events still exist, but the animation loop is off.
* `/?still&frame=490`, `/?still&frame=499` and `/?still&frame=510` sample the first swing. The frame parameter calls `fire()` and advances by `max(0, (frame - 473) / 30)` seconds. Frames before 473 all start at the same swing pose. Use plain `?still` for the pre-shot HUD. This parameter cannot seek across the recording or replay a whole round.
* With `?still` loaded, wait for `window.golf` and use the browser console to step the simulation. Reload before a second run.

```js
const { round: r, draw } = window.golf
r.fire()
r.tick(26 / 30)
draw()
console.log(r.state, r.swingTime, r.current, window.golf.renderer.info.render)
```

For a continuous sequence, advance in small increments and call `draw()` before each capture. A single large tick can finish a shot without advancing through later result states. The live loop limits wall-clock steps to 0.25 seconds, so a slow software renderer can make real-time comparisons misleading.

### Verification at this checkpoint

**11 tests passed** across [physics](test/physics.test.js), [round transitions](test/round.test.js) and [reference shots](test/shot-reference.test.js). The production build passed. Vite warned about the 610.05 kB minified JavaScript chunk, 160.44 kB gzip. This excludes static assets. There is no automated visual comparison suite or measured hardware frame-rate target yet.

| Check | Reproduced result |
| --- | --- |
| Hole 1, 3 Wood, 97%, aim 0.035 radians | Ball rests on the fairway after 253.65 yd, about 114.03 yd from the pin. The HUD's 238 yd target label is a planned distance. |
| Hole 17, 9 Iron, 98%, aim −0.0003 radians | Predicts a bounce and a hole in one. Applying +1° face error at the same aim ends at rest. The test sets this heading and power explicitly. |
| All 18 holes with the default tap sequence | All cups reached in 57 strokes, 15 under par. The source results show 5 under par. This demonstrates that the current assistance is too accurate for a faithful replay. |
| Browser checks | Opening drive through approach inspected during development. Final tee and scout screenshots checked at handoff. Renderer reported 176 calls and 1,029,784 triangles at the first tee, 15 calls and 322,548 triangles in the seventh scout view. These counts depend on the camera. |

The test loop calls the round API directly. It does not exercise the DOM, rendering, touch devices or every club and camera combination. Run `npm test` again after any change to wind, the course, club calibration or ball contact.

## Video analysis and resume point

The original `golf.mp4` runs about 23 minutes 18 seconds at 30 fps, 640 × 360, with 41,936 frames numbered 0–41,935. Use the original attachment if it is available in the next session. Otherwise obtain a copy from the owner before resuming visual comparison. The public repo contains generated game captures and numeric analysis only. It does not contain the recording, extracted frames or soundtrack.

* A two-second overview yielded 699 samples across the recording, with 78 selected full-resolution frames for closer inspection. This supports the approximate timeline below.
* Dense analysis reached **frame 20,999 at 699.9667 s**. At this checkpoint the compressed measurements contained 21,000 contiguous rows, derived from 128 × 72 frames. These are automated color and motion measurements. They do not establish full-resolution pose accuracy.
* The second pass resumed at frame 21,000, near the start of hole 10, and covered the remaining 20,936 frames. See [analysis instructions](tools/offline/README.md#continue-the-reference-study) for the CSV schema, previous-frame handling and how to avoid overwriting the partial data. The overview and keyframe samples extend beyond this point.
* In the original cloud workspace only, scratch directories under `/workspace/work/` may still contain `frames/`, `overview/`, `key/`, `measurements.csv`, `models/` and the browser capture helpers. A fresh clone should rely on this handoff and the committed outputs. Earlier scratch notes described jobs in progress and are superseded by this document.

### Approximate source navigation

These boundaries were inferred from sampled scenes. Confirm individual edits against adjacent frames before using them as camera triggers.

| Hole | Start | Par | Pin yd | Hole | Start | Par | Pin yd |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 00:00 | 4 | 357 | 10 | 11:36 | 4 | 437 |
| 2 | 01:27 | 5 | 508 | 11 | 12:42 | 4 | 384 |
| 3 | 03:30 | 4 | 385 | 12 | 13:48 | 3 | 205 |
| 4 | 04:30 | 4 | 345 | 13 | 14:50 | 4 | 439 |
| 5 | 05:47 | 3 | 203 | 14 | 16:06 | 5 | 529 |
| 6 | 06:30 | 5 | 527 | 15 | 17:41 | 4 | 399 |
| 7 | 07:47 | 3 | 112 | 16 | 19:04 | 4 | 393 |
| 8 | 08:36 | 4 | 443 | 17 | 20:23 | 3 | 172 |
| 9 | 09:54 | 4 | 488 | 18 | 21:26 | 5 | 502 |

Results and menu footage begin around 22:44. Pin distances are the working HUD readings used by the game and may differ from tee signage.

| Source frame | What to compare |
| --- | --- |
| 120, 240, 330 | Opening walk, caddie and address setup. The browser currently starts ready to hit. |
| 390, 465 | Scout view followed by the opening address. Align feet, ball, horizon, tee blocks, pin label, shadows and crowd. |
| 473, 490, 499, 510 | First movement, approximate top, modeled impact and follow-through. Check hand positions and shaft direction at each frame between these anchors. |
| Around 659, then 840 | Camera cuts away from the player, then the ball comes to rest. Current camera changes depend on simulated time and distance. |
| 930, 1050, 1710, 2160, 2520 | Wedge setup, preview, chip, putt and close-up. The default second shot currently reaches the green and skips the filmed chip. |
| 15000, 37380, 41580 | Coastal putting view, seventeenth green and stands, then final results. |

## Recommended next work

1. **Close two small correctness gaps first.** Reading `new Round(1).target` after switching to the putter throws `FOOT is not defined`. Import `FOOT` from `physics.js` in `round.js` and cover the getter in a test. The HUD already imports its own constant, so ordinary putting passes. Help advertises M, but no sound object is created. Remove that hint until audio is connected or implement the control.
2. **Finish the reference timeline.** Continue the dense pass, then record each shot's club, lie, power, reported face and path, impact frame, first bounce, rest, remaining distance and camera cuts. Mark uncertain observations. Start with the opening four strokes and hole 17. Keep replay inputs separate from free play and leave ball positions under physics control.
3. **Retune play and assistance.** `Round.suggest()` uses an eleven-iteration distance search. Ordinary releases currently pass zero face and path error. Make assistance explicit, connect measured swing timing and direction to those inputs, and test approach and short-game dispersion. Preserve the two calibrated reference shots. Current water penalties use stroke and distance, and a hole ends at par plus six. These are simplified rule choices.
4. **Match the player and camera.** First compare the opening swing frame by frame. Check elbow stretch, wrist alignment, grip, shoe planting, clothing intersections and club contact. Then add distinct short-game motion, the caddie and bag, opening walk and waggle, camera transitions and post-shot reactions. There is no full-round cinematic playback or original progression menu.
5. **Refine the course and gallery.** Revisit green contours and bunkers using multiple viewpoints. Keep physics queries and rendered surface boundaries aligned. Increase spectator pose variety and improve grass breakup, tree depth, shoreline contact and shadow detail. The course is hand-authored per hole and has no surveyed terrain or full collision model for scenic objects.
6. **Measure performance and sound.** Profile the first tee and a coastal green on hardware WebGL before choosing detail levels. Check resource disposal over several hole changes. Consider reducing repeated geometry and shadow draws. If adding sound, consume `round.events` once per event, unlock audio on a user gesture and test mute, contact, surf and gallery reactions. No recorded commentary or other audio is bundled.

A useful first milestone is a reproducible opening hole with four filmed strokes, reference-aligned camera cuts and saved comparisons at the listed anchors, alongside a still-playable free round. Record which comparisons are visual estimates and which have numeric tolerances.
