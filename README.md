# Pebble Beach Golf Links

An unofficial, single-player Three.js golf simulation inspired by the supplied round at Pebble Beach. The 18 holes are hand-built approximations using pin distances and camera views from the recording. No video playback is required.

## Run

Use Node 22.12 or later and run `npm ci`, then `npm run dev`. Open the Vite address in a WebGL 2 browser. Run `npm test` for the simulation tests and `npm run build` for the static site.

## Play

| Input | Action |
| --- | --- |
| Tap the course or press Space | Hit at the selected power |
| Pull down on the meter, then push up | Swing by hand: length sets power, speed the tempo, drift the path |
| Hold Space or press and hold the meter | Release to set swing power |
| Drag, arrows or WASD | Aim and adjust distance |
| Shift + arrows | Fine adjustments |
| Q / E or mouse wheel | Change clubs |
| C | Cycle full shot, pitch, chip and splash |
| J / L and I / K | Adjust curvature and loft |
| V or tap the pin label | Inspect landing area |
| Space during flight | Speed up |
| H or Escape | Toggle controls |
| P | Photo mode: drag to look, WASD and Q / E to move, wheel to zoom, Enter to save a PNG |
| M | Toggle sound |

Help holds the settings. Wind, fairway firmness and green speed apply to the round, Swing sets how much of a mistake counts, and Graphics picks a quality level. Auto watches the frame rate and lowers resolution, grass density and effects one step at a time until the game runs smoothly. *Test the speed of this computer* plays two demanding holes on every level, which takes two to three minutes, then recommends a level and shows a report to copy. The round in progress, the settings and the best score are kept in the browser. `?hole=7`, `?seed=5` and `?quality=low|medium|high|ultra` override them for one visit.

Live rounds add what the recording could not show:

* The wind gusts, turns, slows near the ground and dies behind trees. The dial shows it relative to the view, next to the height of the green and the distance the shot will play.
* A ball settles into the grass or plugs in sand. The lie panel gives the expected share of ball speed, and slopes under the feet bend and raise or lower the shot.
* Trees are solid. The ball strikes the same limbs that are drawn and loses pace in leaves. The flagstick can stop a ball or throw it off.
* Strokes leave marks: divots with flying turf, pitch marks, craters and a tray of splashed sand.
* A ball in the water is dropped where it crossed the edge.

## Replay

Open `/?replay` to watch the opening walk to the tee and all 67 strokes across 18 holes. The player takes a 3 wood, a 56° wedge that fades and spins back to the fairway, a chip past the flag and a 12-foot putt for par. The replay uses the live shot solver. It stores the controls for each stroke and uses the resulting lie for the next one. The recorded swing meter readings and the estimated launch angles use separate scales.

Tap the course or press Space to pause or resume. Use Left and Right to step one frame, or hold Shift to step a second. Escape returns to interactive play. For a static view at a specific frame, open `/?still&frame=1469` at 640 × 360. With this route loaded, `window.golf.seek(1590)` advances to the rollback. On the second hole the drive runs to 317 yards, the 6 iron leaves 11 feet for eagle, and a downhill miss leads to a four-putt bogey. On the third, a 276-yard 3 iron and a wedge set up a five-foot birdie putt. The fourth starts with a pan across the green at frame 8010. The low drive runs to 305 yards and the pitch leaves a 20-foot putt. On the fifth, the camera drops toward the green at frame 11048 as the 6 iron runs to 204 yards. The eight-foot birdie putt is the nineteenth stroke. The aerial at frame 11640 looks down on the seventeenth green. On the sixth, a 337-yard drive and a 5 iron over the inlet set up a chip-in for eagle on stroke 22. The seventh opens at frame 13974, where the camera rises above a fence looking down toward the Pacific. A 60° wedge checks at 103 yards. Two putts save par. On the eighth, frame 15739 starts the walk onto the tee. The 3 wood stops before the ravine, leaving 179 yards. The 7 iron sets up a seven-foot putt. A miss leaves a six-inch tap-in for par. The ninth begins at frame 17752. The long drive finds the rough at 349 yards, the pitching wedge rolls back from the far edge of the green and three putts close out the front nine in 34 strokes.

The tenth starts with the clubhouse at frame 20832. The camera pans into the sun as the drive approaches the strip of rough at 346 yards. The 60° wedge leaves three feet for birdie. The putt drops on stroke 37. At frame 22729 the camera pans across the eleventh green toward the villa. A 283-yard drive and a 56° wedge lead to an eleven-foot putt. The ball slides past the cup and the player taps in from ten inches to stay three under par.

On the twelfth, the 6 iron plugs in the front bunker at 192 yards. Watch the first splash from frame 25755. The ball travels just over a yard. The next splash runs across the green and drops for par on stroke 44. Frame 26282 starts a second view of the same shot from behind the bunker.

The thirteenth opens with the cliff view at frame 26623. The 325-yard drive leaves a 56° wedge to a green framed by two bunkers. At frame 28048 the player pumps his fist. The first putt stops two feet short and the second goes in for par, followed by the scorecard and two waves to the gallery.

The fourteenth begins at frame 28899. Two 3 wood shots travel 287 and 259 yards. The player pitches uphill to 16 feet and takes two putts for par. At frame 31035 the camera looks back from the green toward the player, the gallery and the ocean.

The fifteenth starts at frame 31744. The landing camera pans across the four fairway bunkers and hospitality tent. A pitch from 56 yards runs through the back of the green into light rough. The golfer looks down, turns and opens his hand. A short chip and a four-foot putt save par at frame 34200.

The sixteenth opens on the flag at frame 34227. The 3 wood rolls down the bank and stops in heavy rough at 329 yards. The wedge reaches the back fringe. Watch the reverse angle on the chip at frame 35935, followed by the seven-foot par putt and the walk with the caddie. The player is three under after 61 strokes.

On the seventeenth, the player walks to the tee at frame 36959. The nine iron strikes at frame 37423.5, bounces at 166 yards and runs into the cup for a hole in one. The player turns to the spectators with both arms raised. Frame 38058 starts the alternate view above the tee and frame 38233 cuts underneath the seats. The score stays five under through the replay.

The eighteenth begins with a pan past the pine at frame 38541. The 325-yard drive leaves 194 yards along the coast. The 6 iron carries past the front edge and finishes 22 feet beyond the cup. The eagle putt rolls 36 feet. The birdie putt leaves a ten-inch tap-in for a final score of 67, five under par. Jump to `/?still&frame=40912` to inspect the last ball in the cup.

The fairway crane shot at frame 2760 and the lodge view at frame 6210 use separate 3D scenes. Their cameras and scenery are independent of the active shot. After the tap-in the replay dissolves to an aerial over the seventeenth. The points screen appears at frame 41266. The results arrive at 41520, followed by the quest reward and the new match scene at 41826. At 41935, the replay holds on the last recorded frame. The portrait and course tile use the game's own renderer. The recorded points and reward panels are visual recreations with no account, inventory or currency transactions.

Use A or Enter to move past the points, results and reward screens. On the results screen, press Y or tap Scorecard to inspect the 18-hole breakdown. At the last frame, press B to review the results, Space to replay or Enter to begin a new round. The course, roster and multiplayer settings shown in this replay are fixed.

At frame 13362 the golfer walks back to the caddie. Frame 13608 starts a second camera angle on the chip. This runs a separate copy of the shot so the highlight cannot add a stroke. While the replay controls are visible, X downloads a JSON file with the shot settings and a link, C switches camera angle and rewinds the highlight, Y toggles double speed and A skips the highlight.

## Sound

A click, tap or key press enables browser audio. Press M to mute or use the Sound button in Help. A worker generates stereo ambience, wind, club swishes and impacts, ground contacts, cup rattles and applause. After the last stroke a synthesized string cue, reward sounds and a 132 BPM lobby beat follow the replay clock. There is no recorded soundtrack or spoken commentary.

## Implementation

The ball advances at 240 Hz in metres. The preview and live shot use the same equations for launch, aerodynamic drag, spin lift, impact, rolling friction, terrain slope and cup capture. The golfer uses a skinned mesh with a two-link solver for each limb. The terrain's height and distance fields drive both ball response and shading. The replay runs without the live conditions, so its 67 strokes stay exact to the bit.

Frames are rendered in high dynamic range: photographed skies light the scene, one sun map covers trees and ground, and a lens model adds depth of field, motion blur, bloom and automatic exposure before the film curve. Turf is real blades close to the camera, the sea is a wave spectrum, trees are scans that turn into timber and leaves nearby, and clothing carries simulated folds.

For repeatable camera comparisons, open `/?still&frame=465` at 640 × 360. The reference drive starts at frame 473. Impact falls between frames 498 and 499. Use `/?hole=7` to start from a different hole, or `/?still&hole=7&scout` for its landing view.

The original course survey, animation and physics data are unavailable. The models, materials and mechanics are estimates. See [asset credits](CREDITS.md).

## Development handoff

Start with [HANDOFF.md](HANDOFF.md). It covers the current state, the rules that keep the replay exact, a map of the code, known faults and what to do next. The [earlier notes](HANDOFF-92720be.md) hold the measurements of every filmed shot, and the [original handoff](HANDOFF-85930a9.md) preserves the 85930a9 baseline.

[tools/inspect](tools/inspect/README.md) photographs and measures the running game. The [offline tools](tools/offline/README.md) preserve the original mesh export, tree baking and frame analysis workflows. The game runs with the assets already in this repository.
