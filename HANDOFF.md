# Golf development handoff

Development resumed after the [e2ccf37 checkpoint](https://github.com/shahroodazerov-stack/golf/commit/e2ccf37). This handoff describes the calibration through [a749c19](https://github.com/shahroodazerov-stack/golf/commit/a749c19). The [original handoff](HANDOFF-85930a9.md) covers the older 85930a9 prototype.

## Pick up here

Use Node 22.12 or newer and a WebGL 2 browser. The verification run used Node 24.22.3 and Chromium with SwiftShader. Run these commands from the checkout.

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

Open the address Vite prints. Use a 640 × 360 viewport at device scale 1 for comparisons. The [README](README.md) lists the controls and hole-by-hole replay cues.

| Route | What to check |
| --- | --- |
| `/` | Play a round. Tap Space for the suggested shot. Press V to inspect the landing area. |
| `/?replay` | Play the recorded controls. Pause with Space and step with the arrow keys. |
| `/?still&frame=1274` | Check the position of the wrists and shaft. Use `window.golf.seek(1319)` in the console to advance to the wedge swing. |
| `/?still&frame=1469` | Inspect the camera cut and seek to 1516, 1560 and 1641 for touchdown and rollback. |
| `/?still&frame=41935` | Check the final replay hold and return to play. |

## What is in the build

The Three.js game includes 18 playable holes, shot controls, a skinned golfer, galleries, terrain and ball physics, animated cameras, HUD and synthesized sound. The replay covers frames 0–41,935 of the supplied 30 fps recording, including the opening walk, alternate views, results and match lobby. The 67 scoring strokes finish five under par. The hole totals are 4, 6, 3, 4, 2, 3, 3, 4, 5, 3, 4, 3, 4, 5, 4, 4, 1, 5. The seventeenth is an ace. Highlight replays use a separate round.

The recreation remains approximate. The recording does not uniquely determine the course geometry, player likeness, physical coefficients or lighting. There is no measured 1:1 match. The audio is synthesized, with no recorded commentary. The rewards and lobby simulate the filmed UI. They do not change an account or provide multiplayer.

### Recent calibration

* The opening walk, costume, limbs, shaft and three-wood camera were revised through 44f9319. The three-wood impact is at 498.125. The camera cuts at 659 and the ball lands near 704, then runs to 253.3 yards. Commits 69ebf7c and ae2d746 cover the flight and landing.
* 75b8af9 revises the first flyover using 571 background feature tracks. The camera returns to the tee on frame 450 and the HUD clears the following frame. Check both frames when editing the survey.
* 9317c4d fits the 56° checking fade. The full shot uses a launch angle near 27.07°, a spin-axis bias, speed-dependent drag and lift, and an estimated 0.8692 flight time scale until first bounce. These are fitted parameters. The trajectory comes from the solver. Impact is at 1319.25, the cut is at 1469 and first bounce is at 1516.375. After the camera and heading revision in 0e6d69b the ball carries 101.25 yards and finishes at 98.28 yards in the fairway. The chip starts slightly further left. Its heading and power now bring it back to the previous putt origin.
* The wedge swing in d15e533 lowers the club and straightens the torso. The approach camera in 0d09808 uses a path fitted to 452 feature tracks. The new landing view in 0e6d69b follows a smoothed forecast through the bounce. The ball itself follows the 240 Hz solver. Across frames 1469–1685 its mean distance to the tracked ball centre was 0.27 pixels at 640 × 360. This measures the ball centre only.
* The first green, bunkers and gallery positions use the new approach survey. The spectators follow the ball, applaud and raise phones. Check for occlusion as the camera descends past the trees. The golfer has a new cap, facial model, moving eyelids, jaw and cheeks. Inspect the reactions at 33455 and 37704.
* The putting solver now checks for contact with the cup between samples, and the live forecast is recomputed on release. Check the first miss and the three return putts on the second hole after changes.

## Next work in order

1. **Check the first chip and its reaction.** Compare the survey at frames 1713–1817, the last few frames before contact at 1857.25, the move past the player at 1930–1960 and the two reaction cuts at 2124 and 2485. Check the pin, face, club, turf shadows and cut timing.
2. **Recheck later holes on a fresh build.** Earlier captures flagged the second survey near 3079, the second approach near 3844 and putting frames 4330–4480, the third tee at 6440–6800 and the ninth tee near 18100. Rerender before tuning. Use the first tee as a reference for limb and club tests.
3. **Measure the new build.** The [native motion archives](tools/offline/README.md#native-resolution-comparisons) cover every source frame. The two older image comparisons cover only parts of the recording. Capture the current revision to its own directory and record the commit ID. Keep raw frames, local pose estimates and temporary builds outside the repository. The game and tests run without the recording.

## Verification and guardrails

The full Node suite and production build passed at a749c19. Vite warned about the roughly 1 MB minified main bundle. The [landing tests](test/landing.test.js) check the opening survey, bunker lip, oak, wedge tracer, distances and rollback. The [replay tests](test/replay.test.js) cover seek consistency, score continuity, cuts and highlights. Run both after any camera or physics change, then run the full suite.

```sh
node --test test/landing.test.js test/shot-reference.test.js test/replay.test.js
```

Keep the replay reproducible after arbitrary seeks. Shot inputs are in `src/game/replay.js`, the 240 Hz solver in `src/game/physics.js`, and the camera in `src/render/director.js`. Each resting position becomes the next origin. Even a small change to the first landing can alter later putts. The passing tests establish behavior at the tested checkpoints. They cannot establish identical visuals across the full recording.
