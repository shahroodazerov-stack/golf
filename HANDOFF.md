# Golf development handoff

The last gameplay commit is [9317c4d](https://github.com/shahroodazerov-stack/golf/commit/9317c4d5fc63d7dad7cf02174bc6b826bca11a3b) on `main`. Development paused at the user's request. The extraction, rendering and analysis jobs have stopped. The [original handoff](HANDOFF-85930a9.md) covers the older 85930a9 prototype.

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
| `/?still&frame=1274` | Start the next comparison here. Use `window.golf.seek(1319)` in the console to advance to the wedge swing. |
| `/?still&frame=1469` | Inspect the camera cut and seek to 1516, 1560 and 1641 for touchdown and rollback. |
| `/?still&frame=41935` | Check the final replay hold and return to play. |

## What is in the build

The Three.js game includes 18 playable holes, shot controls, a skinned golfer, galleries, terrain and ball physics, animated cameras, HUD and synthesized sound. The replay covers frames 0–41,935 of the supplied 30 fps recording, including the opening walk, alternate views, results and match lobby. The 67 scoring strokes finish five under par. The hole totals are 4, 6, 3, 4, 2, 3, 3, 4, 5, 3, 4, 3, 4, 5, 4, 4, 1, 5. The seventeenth is an ace. Highlight replays use a separate round.

The recreation remains approximate. The recording does not uniquely determine the course geometry, player likeness, physical coefficients or lighting. There is no measured 1:1 match. The audio is synthesized, with no recorded commentary. The rewards and lobby simulate the filmed UI. They do not change an account or provide multiplayer.

### Recent calibration

* The opening walk, costume, limbs, shaft and three-wood camera were revised through 44f9319. The three-wood impact is at 498.125. The camera cuts at 659 and the ball lands near 704, then runs to 253.3 yards. Commits 69ebf7c and ae2d746 cover the flight and landing.
* 75b8af9 revises the first flyover using 571 background feature tracks. The camera returns to the tee on frame 450 and the HUD clears the following frame. Check both frames when editing the survey.
* 9317c4d fits the 56° checking fade. The full shot uses a launch angle near 27.07°, a spin-axis bias, speed-dependent drag and lift, and an estimated 0.8692 flight time scale until first bounce. These are fitted parameters. The trajectory comes from the solver. Impact is at 1319.25, the cut is at 1469 and first bounce is at 1516.375. The ball carries 101.25 yards and finishes at 98.23 yards in the fairway, preserving the starting position for the chip.

## Next work in order

1. **Match the wedge swing and finish.** Compare frames 1274, 1319, 1323, 1330, 1350, 1390, 1420 and 1468. The golfer bends too far at contact and holds the club across his back too long. The video shows the hands lowering by 1390 and the torso straightening by 1468. Inspect `src/render/golfer.js` and the swing code it imports. Check shaft clearance and grip continuity between integer frames. Use the terrain height at the ball when projecting the rig, as in `src/main.js`.
2. **Match the approach survey and green.** Frames 946–1272 still use a generic survey. Start with 954, 985, 1010, 1130 and 1272. Compare the flag, grid, left bunker, spectators and mowing lines. At 1469–1685 and 1857–1970 the tree line is too tall, the green too dark and the foreground player can obscure the chip. Check the camera first, then edit `src/render/landscape.js`, `terrain.js`, `gallery.js` and `src/game/course.js`. Recheck the first flyover and landing because they share those assets.
3. **Recheck later holes on a fresh build.** Earlier captures flagged the second survey near 3079, the second approach near 3844 and putting frames 4330–4480, the third tee at 6440–6800 and the ninth tee near 18100. Rerender before tuning. Use the first tee as a reference for limb and club tests.
4. **Finish the native-resolution review.** See [measurement instructions](tools/offline/README.md#native-resolution-comparisons). Resume at 36541. Keep raw frames, local pose estimates and temporary builds outside the repository. The single recording is needed for further image comparisons. The game and tests run without it.

## Verification and guardrails

All 90 Node tests passed and the production build succeeded. Vite warned about the roughly 913 kB minified main bundle. The [landing tests](test/landing.test.js) check the opening survey, bunker lip, oak, wedge tracer, distances and rollback. The [replay tests](test/replay.test.js) cover seek consistency, score continuity, cuts and highlights. Run both after any camera or physics change, then run the full suite.

```sh
node --test test/landing.test.js test/shot-reference.test.js test/replay.test.js
```

Keep the replay reproducible after arbitrary seeks. Shot inputs are in `src/game/replay.js`, the 240 Hz solver in `src/game/physics.js`, and the camera in `src/render/director.js`. Each resting position becomes the next origin. Even a small change to the first landing can alter later putts. The 90 passing tests establish behavior at the tested checkpoints. They cannot establish identical visuals across the full recording.
