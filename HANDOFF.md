# Golf development handoff

**Development stopped at the user’s request.** The last game change on `main` is [ef58580](https://github.com/shahroodazerov-stack/golf/commit/ef58580e78226349f81ecad803bcc2f5b7d80693). This handoff preserves the offline checks and measurements. All six workstreams have been integrated. Start from `main`. Reapplying the individual worktree commits would duplicate changes.

[Play the public build](https://pebble-golf-18-shahrood.azerish25.chatgpt.site/) or [watch its replay](https://pebble-golf-18-shahrood.azerish25.chatgpt.site/?replay). Public version 3 serves [fa7843b](https://github.com/shahroodazerov-stack/golf/commit/fa7843be4cf19fc91f42eb718adb8414c3ea4618). Anonymous requests to both routes, the JavaScript, player mesh and tree texture succeeded. The four later game commits are [on GitHub](https://github.com/shahroodazerov-stack/golf/compare/fa7843b...ef58580). They include the final putt corrections, three-wood and opening tee work. A GitHub push does not update the site. No further publication was made during shutdown.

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

## What changed in the restarted run

The [changes since the earlier stop](https://github.com/shahroodazerov-stack/golf/compare/e2ccf37...ef58580) build on an 18-hole single-player game. Live inputs and replay controls both drive the 240 Hz ball solver. The recorded round finishes in **67 strokes, five under par**, including the ace on 17. Highlight views use a separate round. The runtime does not require the recording.

| Area | Integrated work and primary files |
| --- | --- |
| Golfer and equipment | Revised the face, eyes, jaw, gloved fingers, seams, folds and shoes. Fitted a machined putter, wedge and separate tee and fairway three-wood heads. See `golfer.js`, `portrait.js`, `tailor.js` and `threeWood.js` under `src/render/`. |
| Motion | Reworked the opening glance, three-wood strike, wrist release, checking wedge, chip finish, first-green reactions and ace salute. See `swing.js`, `wood.js`, `first-reactions.js` and `turn.js`. Three-wood contact is at 498.125. The final address sequence is wired in `src/main.js`. |
| Spectators | Added distance-dependent facial detail, clothing, stances, gaze, clapping and phones. Repositioned spectators around the first tee and green, the 15th bank and 17th stands. See `gallery.js`, `firstTeeGallery.js` and the `spectator*` modules. |
| Terrain and scenery | Reshaped the tee lip and rough, sloped the cart path, added the rail, tee furniture, oak, pine and hospitality suites, and revised the first bunkers, green, villas, skyline and morning light. The 15th has a revised grove and buildings. Check both copies of `first-tee.js` in `src/game/` and `src/render/` when editing the surface. |
| Physics and controls | Reworked live suggestions, fine aim, release timing, preview carry, spin, bunker contact and rollout. The cup checks crossings between simulation samples, resolves rim contact and preserves entry momentum during the drop. Corrected misses on holes 4, 9, 14 and 18. The first putt on 14 rests one frame earlier. Contact times, cup times and final scoring are preserved. |
| Cameras and presentation | Revised the tee lift, wedge approach and landing, chip, par putt, reactions, ace, and the two final misses. Added depth of field for portraits, updated the meter timing for 64 measured strokes and handled the three short tap-ins separately. See `director.js`, `first-short-game.js`, `last-green.js`, `focus.js` and `src/ui/`. |

The first wedge strikes at 1319.25, cuts at 1469 and first bounces at 1516.375. It carries 101.25 yards and finishes 98.28 yards from its start. The camera fit at 0e6d69b averaged 0.27 pixels of ball-centre error over frames 1469–1685. That statistic covers a single tracked point in one sequence. The launch, spin and flight time coefficients are estimates from the recording.

## Verification at the stop

* All **231 tests passed**, with zero skipped or cancelled. `npm run build` succeeded. Vite warned about the 1.15 MB minified entry bundle, about 368 kB gzipped.
* A live round that accepted the suggested shot on every lie completed all 18 holes in 62 strokes. The separate replay finished in 67 with hole scores of 4, 6, 3, 4, 2, 3, 3, 4, 5, 3, 4, 3, 4, 5, 4, 4, 1, 5.
* The final production bundle rendered the playable opening and replay frames 25, 240, 355, 374, 465, 498, 520 and 659 in Chromium. Camera regression tests keep both the wall and stool within three pixels per axis at 345, 350, 355 and 358. The three-wood checks cover teed and fairway contact. The isolated club sweep found only 0.44 mm of clearance at its closest point on 14. Recheck after terrain edits.
* The production bundle passed drag aiming, charge cancellation, club selection, hold and release, touch shots and meter input in Chromium. The [offline notes](tools/offline/README.md) explain how to repeat these checks. [Source motion measurements](docs/analysis/) cover all 41,936 frames. The render comparisons are historical and partial. The last background comparison stopped after frame 1282 on e2ccf37. No complete frame-by-frame image comparison exists for ef58580.
* The game is an approximation. Character likeness, some occluded joints, crowd variation, materials, lighting and ball response still differ from the footage. Audio is synthesized, recorded commentary is absent, and the filmed rewards and lobby are simulated screens. Multiplayer and account actions are outside the current build.

## Where to resume

1. **Review the first tee and the moving camera together.** Frames 25–240 still show part of the tee’s rear edge and a partly hidden curb. At 355 the two foreground anchors now match closely, but the red and yellow groups remain deeper to clear the fairway. At 374 the camera reveals plain walls on the left. At 465 check the near pine, grass crossing the curb, shin and club shadows. Compare 659–710 for bunker shape and exposure. The [tee measurements](tools/offline/README.md#camera-and-putting-measurements-saved-at-the-second-handoff) include alternate lens fits.
2. **Check the remaining putting cameras before changing the physics.** The overhead pan on 2 appears to rotate the turf in the wrong direction near 5175–5190. On 9 at 20070 the revised path projects near (287,301) against (319,238) in the footage. At 20155 it projects near (284,302) against (320,260). Inspect the forward push for replay index 31. On 14 at 31732 the projected ball is about 40 pixels right of the reference. Recheck tilt on 4, 9 and 14. Use `putting-study.json.gz` before modifying input pairs.
3. **Finish the eighteenth green.** The misses pass the correct side at 40338 and 40790, but parts of the roll differ laterally by about 5–8 pixels. Isolate any cross-slope change from the preceding iron and check that the 10-inch leave survives. The shoreline, structures, shadows and backlighting around 40365–40790 also differ. The reverse angle needs the distant player.
4. **Refine close-ups and crowd continuity.** Check the isolated trio by the trap at 1272 against 1697 and 2582 before moving them. Darken the hillside below the villas at 2300. Compare wrists, face, folds and rim light at 2498, 2576, 33535 and 37735. Review the sixth-hole chip replay around 13345 and 13735. Further vary nearby spectator hair, build and clothing.
5. **Measure a fresh build.** Keep each commit’s captures in its own folder. Start with the problem ranges above. Check frame times and memory on hardware WebGL, especially mobile, before raising detail. Keep the raw clip, decoded frames and temporary renders outside Git. If a later release is requested, build from a verified clean commit and confirm anonymous access again after deployment.

Preserve deterministic replay on rewind and arbitrary seeks. Inputs live in `src/game/replay.js`, physics in `src/game/physics.js` and camera routing in `src/render/director.js`. Each ball’s resting position is the next stroke’s origin. Run the landing, short-camera, cup and replay tests after edits, then run the complete suite.

The [original handoff](HANDOFF-85930a9.md) covers the early prototype. The [previous calibration notes](https://github.com/shahroodazerov-stack/golf/blob/3ad4061947be53a7cf39f058e88a57c580b9dc57/HANDOFF.md) remain available in history.
