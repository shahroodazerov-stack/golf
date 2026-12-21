# Golf development handoff

**Development resumed on 21 December 2026.** Start from `main`. The earlier six workstreams are already integrated. The latest priorities are realistic ball rebounds and replicating the clubs throughout the bag.

[Play the public build](https://pebble-golf-18-shahrood.azerish25.chatgpt.site/) or [watch its replay](https://pebble-golf-18-shahrood.azerish25.chatgpt.site/?replay). Public version 4 served e6dbd8f (game ef58580), version 5 served c2c8fa8, version 6 served 90358cd and version 7 served af47f35. Both site routes for version 8 were verified without sign-in at [fb6b23b](https://github.com/shahroodazerov-stack/golf/commit/fb6b23b). That version repaired the post-round lobby at frame 41842. Both routes and the public asset bytes were verified again for version 9 at [848ee69](https://github.com/shahroodazerov-stack/golf/commit/848ee69). Public version 10 was verified at [7215e5d](https://github.com/shahroodazerov-stack/golf/commit/7215e5d). GitHub commits and site deployments are separate.

## Current measurements

* Hole 2 follows the downhill read with a corrected overhead rotation, green fringe and moving contact shadow. All 2,345 ball positions at frames 3795–6139 were unchanged.
* On 9 the downslope push, green contour, three putts and player turn now follow the coastward miss. Across frames 19790–20160 the mean absolute ball-centre offsets were 0.26 pixels horizontally and 0.41 vertically. The previous wedge trajectory was unchanged.
* Steep sand impacts now bury the ball on 12. Shallow entries still skip. Subsequent impacts within a physics tick preserve the remaining time. In a flat-green sweep at 5 m/s tangent speed and 245 radians/s of backspin, the largest rollout change between adjacent 1 mm/s descent speeds fell from 1.11 m to 7 mm. See `test/rebound.test.js`.
* On 17 the green response and fixed tripod were fitted to the four visible contacts of the nine iron. The live tee uses the same loft as the replay. The model contacts at 37617.1, 37649.6, 37662.2 and 37667.5 and the ball drops at 37683.5. The mean projected centre error over 37617–37664 fell from 10.58 to 0.53 pixels at 640 × 360. The contact heights and turf coefficients are inferred from the timing. This measurement covers one tracked point. The bunker outlines, building, tree shadows and flag still differ.
* The driver now uses a rigid 456 cm³ head, scored face with bulge and roll, graphite shaft and fitted rubber grip. At full power on a tee its fitted strike point moves at about 51.6 m/s downrange. WebGL checks cover the address, backswing and strike on 2 and 18. The recording shows a dark head about 15 pixels wide. The exact model, dimensions, engraving and sole construction cannot be recovered from that view. The downswing before contact remains an approximation.
* The 3-iron through 56° wedge now have separate blade profiles, stepped shafts and tapered grips. A flat lie test tracks the nearest triangle of each fitted face. The previous models overlapped the ball by 17–21 mm at impact. The fitted faces are tangent within 0.01 mm. The full-power strike point travels at 43.2 m/s for the 3-iron down to 33.2 m/s for the 56°. These are animation speeds. Ball speed and spin still use the launch model.
* Ten measured 9-iron frames on 17 project the virtual grip and tip within 0.5 and 1.4 pixels respectively at 640 × 360. The club head extends beyond that tip. The body, wrists and lighting still differ. The footage leaves the exact dynamic loft, lie, groove pattern and cavity design uncertain. The pitching wedge clears the slope on 9 by only 0.3 mm just before contact, so recheck it after terrain changes.
* A single 60° wedge now covers full shots, pitches, chips and bunker shots. On level ground the fitted blade delivers 52.4°, 54.7°, 60° and 61.2° respectively. The two sidehill shots on 12 roll the blade relative to the bank. There the sole starts 13–14 mm above the sand and travels about 9 mm below the surface. The sand depth and face orientation are inferred. The game still launches the ball from the shot settings.
* The grip and swing ray on 7, 12 and 14 project within 4 and 7 pixels of 21 measured frames in `test/lob-motion.test.js`. The shaft clears the player’s neck through the finish. Some downswing frames differ, especially the final half-frame before the second bunker strike, and the sand spray and wrist shapes still need work.
* The putter now starts 41 mm behind the ball and swings through impact. The launch equation is unchanged. The stroke uses that equation with an estimated ball-to-face speed ratio of 1.56. Tests check separation on the next physics tick, including at the minimum power. A sweep of the 28 recorded putts at 240 Hz found the smallest measured sole gaps on the downhill putts on 2 and 9, around 1.9 and 2.1 mm.
* The same weighted blade, offset neck, shaft and flat grip now appear at address and in the first-green close-up. The projected centre of the blade is within 6 pixels of nine measured positions between 2534 and 2580. The rotation as the hand reaches the neck at 2564–2568 and the exact milling pattern remain estimates. The player’s shoes, fingers, light and nearby crowd still differ from the film.
* One rigid three-wood now covers the tee, inspection and fairway. Its grip cap stays 1.051 m from the centre of the insert. The heel defines the hand axis. The ball meets the same 14° face 13.5 mm lower on grass. The fairway bank on 14 clears the sole by about 1 mm through impact. The projected centre of the head is within 6 pixels of nine opening measurements, and the silver shaft stays visible in shade.
* The three-wood’s delivered shaft angle of about 48° follows the animated hand and ball positions. It is shallower than a typical factory lie. The exact club length, shaft finish and grip remain estimates. The silhouette on the first tee and the fairway on 14 still differs, particularly just before impact.
* A light swing now follows the initial launch speed. At 0.1% power the teed driver face travels about 0.51 m/s downrange, down from 15.7 m/s, and the ball leaves at 0.76 m/s. The shorter backswing keeps the trailing foot down. Delicate chips stop short of the descending ball. An explosion from sand keeps its windup and slows near the strike. The 240 Hz tests in `test/partial-swing.test.js` check for a second intersection with the head at different powers and lies.
* On a flat, windless fairway, the 13 stock full-shot distances finish within 0.2 yard of the bag ratings. Initial spin ranges from 2,290 rpm for the driver to 10,800 rpm for the 60° wedge. The recording does not supply a complete launch monitor trace. These values and the strike timing are estimates. The selected shot still determines velocity and spin. Club geometry and the player’s pose do not drive the flight solver.
* The sixth drive now lands at 12295.1 and rebounds at 12337.3, 12359.1, 12376.0, 12390.4 and 12403.0. The first rebound lasts 42.2 frames, up from 10.2. The next two peaks are about 66 and 40 cm above the fairway. The model retains about 31% of the incoming tangent speed at the first impact, then carries forward spin through the skips. Those speeds, the terrain and the heights are estimates inferred from the footage. The final two low skips are particularly uncertain.
* Across 109 frames from 12294 to 12402 the mean projected ball-centre error fell from 30.17 to 0.47 pixels at 640 × 360. This measures the point used to fit the camera. The live camera instead chooses a tripod from the predicted landing and release. With the revised terrain the 109 fairway landings in a live sweep kept the ball visible in 13,088 sampled positions. See `test/sixth-drive.test.js`.
* Five sand outlines on 6 were inferred from the bank camera. The trees now end at the hospitality suites. The live game tests that steep drives can plug in each trap. In two views used for calibration, the overlap of bright sand masks reached 82% at 12315 and 75% at 12337. These are intersection-over-union estimates in the bunker area at 640 × 360, using RGB channels above 151. The last sliver of sand at 12405 is a weaker match at 30%. The cliff, sky, distant trees and spectator poses still differ.

## Run the latest build

Use Node 22.12 or newer and a WebGL 2 browser. The verified environment used Node 24.22.3 and Chromium 156 with SwiftShader. From a fresh checkout run

```sh
npm ci
npm test
npm run build
node tools/offline/playthrough.mjs
npm run dev -- --host 127.0.0.1
```

Use the address printed by Vite. The [README](README.md) covers controls and replay cues. Use a 640 × 360 viewport at device scale 1 for reference comparisons. Frame numbers are zero-based at 30 fps.

| Local route | What to look for |
| --- | --- |
| `/` | Play 18 holes. Tap Space for the suggested shot, hold to charge or press V to look ahead. |
| `/?replay` | Watch the simulated round. Space pauses playback and the arrows step through frames. |
| `/?still&frame=355` | Inspect the wall and stool during the rise. Use `window.golf.seek(374)` in the console to see the transition into the flyover. |
| `/?still&frame=465` | Inspect the three-wood at address. Seek to 498, 520 and 659 for contact, finish and the first camera cut. |
| `/?still&frame=1469` | Check the wedge landing, then seek to 1516 and 1641 for bounce and rollback. |
| `/?still&frame=40338` | Check the first right-side miss on 18. Seek to 40360 for the side view, 40790 for the return and 40884 for the tap-in. |
| `/?still&frame=41935` | Verify the final replay hold and return to play. |

## Earlier integrated work through ef58580

The [changes since the earlier stop](https://github.com/shahroodazerov-stack/golf/compare/e2ccf37...ef58580) build on an 18-hole single-player game. Live inputs and replay controls both drive the 240 Hz ball solver. The recorded round finishes in **67 strokes, five under par**, including the ace on 17. Highlight views use a separate round. The runtime does not require the recording.

| Area | Integrated work and primary files |
| --- | --- |
| Golfer and equipment | Revised the face, eyes, jaw, gloved fingers, seams, folds and shoes. Fitted a machined putter, wedge and separate tee and fairway three-wood heads. See `golfer.js`, `portrait.js`, `tailor.js` and `woods.js` under `src/render/`. |
| Motion | Reworked the opening glance, three-wood strike, wrist release, checking wedge, chip finish, first-green reactions and ace salute. See `swing.js`, `wood.js`, `first-reactions.js` and `turn.js`. Three-wood contact is at 498.125. The final address sequence is wired in `src/main.js`. |
| Spectators | Added distance-dependent facial detail, clothing, stances, gaze, clapping and phones. Repositioned spectators around the first tee and green, the 15th bank and 17th stands. See `gallery.js`, `firstTeeGallery.js` and the `spectator*` modules. |
| Terrain and scenery | Reshaped the tee lip and rough, sloped the cart path, added the rail, tee furniture, oak, pine and hospitality suites, and revised the first bunkers, green, villas, skyline and morning light. The 15th has a revised grove and buildings. Check both copies of `first-tee.js` in `src/game/` and `src/render/` when editing the surface. |
| Physics and controls | Reworked live suggestions, fine aim, release timing, preview carry, spin, bunker contact and rollout. The cup checks crossings between simulation samples, resolves rim contact and preserves entry momentum during the drop. Corrected misses on holes 4, 9, 14 and 18. The first putt on 14 rests one frame earlier. Contact times, cup times and final scoring are preserved. |
| Cameras and presentation | Revised the tee lift, wedge approach and landing, chip, par putt, reactions, ace, and the two final misses. Added depth of field for portraits, updated the meter timing for 64 measured strokes and handled the three short tap-ins separately. See `director.js`, `first-short-game.js`, `last-green.js`, `focus.js` and `src/ui/`. |

The first wedge strikes at 1319.25, cuts at 1469 and first bounces at 1516.375. It carries 101.25 yards and finishes 98.28 yards from its start. The camera fit at 0e6d69b averaged 0.27 pixels of ball-centre error over frames 1469–1685. That statistic covers a single tracked point in one sequence. The launch, spin and flight time coefficients are estimates from the recording.

## Earlier verification at ef58580

* All **231 tests passed**, with zero skipped or cancelled. `npm run build` succeeded. Vite warned about the 1.15 MB minified entry bundle, about 368 kB gzipped.
* A live round that accepted the suggested shot on every lie completed all 18 holes in 62 strokes. The separate replay finished in 67 with hole scores of 4, 6, 3, 4, 2, 3, 3, 4, 5, 3, 4, 3, 4, 5, 4, 4, 1, 5.
* The final production bundle rendered the playable opening and replay frames 25, 240, 355, 374, 465, 498, 520 and 659 in Chromium. Camera regression tests keep both the wall and stool within three pixels per axis at 345, 350, 355 and 358. The three-wood checks cover teed and fairway contact. The isolated club sweep found only 0.44 mm of clearance at its closest point on 14. Recheck after terrain edits.
* The production bundle passed drag aiming, charge cancellation, club selection, hold and release, touch shots and meter input in Chromium. The [offline notes](tools/offline/README.md) explain how to repeat these checks. [Source motion measurements](docs/analysis/) cover all 41,936 frames. The render comparisons are historical and partial. The last background comparison stopped after frame 1282 on e2ccf37. No complete frame-by-frame image comparison exists for ef58580.
* The game is an approximation. Character likeness, some occluded joints, crowd variation, materials, lighting and ball response still differ from the footage. Audio is synthesized, recorded commentary is absent, and the filmed rewards and lobby are simulated screens. Multiplayer and account actions are outside the current build.

## Further checks after the club and rebound work

1. **Review the first tee and the moving camera together.** Frames 25–240 still show part of the tee’s rear edge and a partly hidden curb. At 355 the two foreground anchors now match closely, but the red and yellow groups remain deeper to clear the fairway. At 374 the camera reveals plain walls on the left. At 465 check the near pine, grass crossing the curb, shin and club shadows. Compare 659–710 for bunker shape and exposure. The [tee measurements](tools/offline/README.md#camera-and-putting-measurements-saved-at-the-second-handoff) include alternate lens fits.
2. **Check the remaining putting cameras.** On 14 at 31732 the projected ball is about 40 pixels right of the reference. Recheck tilt on 4 and 14. Use `putting-study.json.gz` before modifying input pairs.
3. **Finish the eighteenth green.** The misses pass the correct side at 40338 and 40790, but parts of the roll differ laterally by about 5–8 pixels. Isolate any cross-slope change from the preceding iron and check that the 10-inch leave survives. The shoreline, structures, shadows and backlighting around 40365–40790 also differ. The reverse angle needs the distant player.
4. **Refine close-ups and crowd continuity.** Check the isolated trio by the trap at 1272 against 1697 and 2582 before moving them. Darken the hillside below the villas at 2300. Compare wrists, face, folds and rim light at 2498, 2576, 33535 and 37735. Review the sixth-hole chip replay around 13345 and 13735. Further vary nearby spectator hair, build and clothing.
5. **Measure a fresh build.** Keep each commit’s captures in its own folder. Start with the problem ranges above. Check frame times and memory on hardware WebGL, especially mobile, before raising detail. Keep the raw clip, decoded frames and temporary renders outside Git. If a later release is requested, build from a verified clean commit and confirm anonymous access again after deployment.

Preserve deterministic replay on rewind and arbitrary seeks. Inputs live in `src/game/replay.js`, physics in `src/game/physics.js` and camera routing in `src/render/director.js`. Each ball’s resting position is the next stroke’s origin. Run the landing, short-camera, cup and replay tests after edits, then run the complete suite.

The [original handoff](HANDOFF-85930a9.md) covers the early prototype. The [previous calibration notes](https://github.com/shahroodazerov-stack/golf/blob/3ad4061947be53a7cf39f058e88a57c580b9dc57/HANDOFF.md) remain available in history.
