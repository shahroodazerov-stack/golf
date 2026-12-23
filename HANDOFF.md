# Golf development handoff

**23 December 2026.** Development stops here for now. This file is for whoever picks it up next. It says what exists, how it fits together, what must not break, what is still wrong and what to do first.

## 1. Where things stand

| | |
| --- | --- |
| Branch | Everything is on `main`. Work was done on `claude/magical-johnson-vggv1p`, which points at the same commit. Nothing is held back and no pull request is open from this work. |
| Game | 18 holes, playable from tee to scorecard with a mouse, a touch screen or the keyboard. A separate replay reproduces a recorded round of 67. |
| Tests | 515 of 515 pass. The production build completes. Holes 1 to 12 load without an error on this exact code. All 18 were last confirmed one commit earlier, on b67b8a7. Details in [section 8](#8-what-was-checked-and-what-was-not). |
| Public site | **Not updated.** The last recorded public version is 34, at [e2b2520](https://github.com/shahroodazerov-stack/golf/commit/e2b2520). None of the work since then is on it. See [section 11](#11-publishing). |
| Biggest unknown | **Nobody has run this on a real graphics card or a phone.** Every picture came from a software renderer at a few frames a minute. Frame rate and the feel of the swing are unmeasured. |

The goal was hyperrealism: a normal broadcast view that passes for a photograph at a glance. Judged by eye from still pictures:

| Close to it | Still looks modelled |
| --- | --- |
| Sky, light and haze | The clubhouse in the replay |
| Sea, wet rock and surf from normal distances | Cliff faces lit by a low sun |
| Greens, fairways, paths and rough, down to half a metre | Hedges within a few metres |
| Woods from 40 m on, and most crowns from 5 m | Pine sprigs under strong zoom |
| Tents, suites, stands and houses beside the course | Clothes of the crowd within 2 m: folds are few and soft |
| The player, with cloth, shoes, hands, gloves and face | Cloth in the armpit of the player at extreme close range |
| Spectators from about 1.5 m on | |

## 2. Run it

Use Node 22.12 or newer and a browser with WebGL 2. The last checks ran on Node 24 and Chromium with SwiftShader.

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Vite prints the address. These routes help most:

| Route | What it does |
| --- | --- |
| `/` | A live round. Tap Space for the suggested shot, hold it to charge, press V to look ahead and H for help and settings |
| `/?hole=7&seed=5&quality=high` | A given hole, day and level (`low`, `medium`, `high`, `ultra`). Leaves the saved round alone |
| `/?speed=0` | The speed test. It takes two to three minutes and ends with a recommendation and a report to copy |
| `/?replay` | The recorded round. Space pauses, the arrows step one frame |
| `/?still&hole=7&seed=3` | Loads without a running clock. Drive it by hand from the console |
| `/?still&frame=1469` | One frame of the replay. `golf.seek(1590)` goes elsewhere |

The console has the whole game in `window.golf`. With `?still` nothing moves until you say so, which makes every picture repeatable:

```js
const g=golf, r=g.round
for(let i=0;i<60;i++)r.tick(1/60)    // one second
r.begin(); for(let i=0;i<51;i++)r.tick(1/60); r.release(0,0)    // a full, straight swing
g.eye=k=>{k.position.set(0,3,-20);k.lookAt(0,1,-60);k.fov=40;k.updateProjectionMatrix();k.updateMatrixWorld()}    // any lens; null gives it back
g.draw()
```

## 3. Rules that hold everything together

Break one of these and something far away changes. Most have a test.

**The replay is exact to the bit.** Its 67 strokes run through the same solver as live play, and each ball starts where the last one stopped. A change of a micrometre on the first hole moves every later stroke.

* A `Round` with conditions is live. Without them it is the film. Everything new belongs behind `round.day`, `course.wild` or `pose.solid`, never in the shared path.
* Do not change how many numbers are drawn from a shared `rng`. The filmed crowd, trees and marks follow from the order. New things get a `random(seed)` of their own, as guests and suites do.
* `course.datum` is the filmed hole and `course.pin` the hole of the day. Anchor scenery to `datum`. Only the cup, the flag and play use `pin`.
* Everything that shows in the replay has to be a function of the clock and the event log, so that seeking backwards works. What needs time that runs forward (`sway.js`, `life.js`, footwork) rests there.

**The drawn ground is the played ground.** `course.height` and `course.surface` feed the ball, the mesh, the feet and the grass. The one exception is the ground mesh behind the cliffs, which is lowered for drawing only. Trees are the same: the ball hits the timber in `grove.bin` that is on the screen. Check club clearances after any change to a slope, because the smallest are under a millimetre.

**The people are nobody.** Player, caddie and crowd are generic MakeHuman figures. Keep them that way, and don't fit a face to a real person.

**Only CC0 assets.** [CREDITS.md](CREDITS.md) lists every source. Some items in the MakeHuman packs name another licence in their own header, so read the header of each file. One hat texture in those packs carries a political slogan. It is not used and must stay out.

**Sponsor names came with the film.** The boards on the course show the name and mark of a real company, drawn in `gallery.js`, `teeSigns.js` and `broadcast.js`. That is not a licence. Replace them or get permission before any commercial use.

**In shaders:**

* No backticks in GLSL comments. The code sits in template strings, and one backtick ends it. Run `node --check` on the file after every edit.
* Don't declare a local with the name of a varying. It compiles until another chunk uses the varying, then fails with a "dimension mismatch".
* Anything finer than a pixel must fade to its average, or it glitters. `grainSize()` in `needlework.js` gives the size of a pixel on the surface.
* `surface()` in `needlework.js` takes a key. Two materials with different code need different keys, or three.js hands the second one the shader of the first.
* A figure in the crowd already uses all 16 vertex attributes that WebGL 2 promises. A new one has to share a slot.

## 4. How a frame is made

`src/main.js` holds the loop. It is long because it also holds the special cases of the film, by frame number.

1. `animate` measures the time since the last frame. On Auto the governor may change the level.
2. **Game.** `round.tick(dt)` in live play or `replay.tick(dt)`. The ball takes as many steps of 1/240 s as fit.
3. **Lens.** `cameraPose` in `director.js` picks the shot. `moments.js` may take over for a reaction, `game.eye` for a test, and `clearSight` hides leaves in the way.
4. **Pose.** The first match wins: a reaction to the result, a filmed walk or gesture, then the stroke. `LiveStroke` maps the hand on the meter to the swing, `enliven` adds breath and gaze, and `Footwork` places the shoes. `Golfer.update` solves arms, legs, hands and club.
5. **Scenery.** Light, ball, flag, crowd, tracer, sand, divots and splash.
6. **Picture.** `pipeline.render`:
   1. `World.prepare` draws what comes before the picture. The sun map of trees, buildings and people is drawn again only when the sun moves. Then the sea, the nearest trees and the blades of grass.
   2. The scene goes into an HDR target with multisampling.
   3. Occlusion and contact shadow, then smoothing.
   4. Haze and sky.
   5. Depth of field and motion blur, where they apply.
   6. Bloom pyramid, exposure meter and light shafts.
   7. Film curve, grain and colour, then the last pass smooths edges.

**A stroke** goes through these states in `round.js`: `aim` → `charge` → `swing` → `flight` → `result` → `aim`, or `complete` after the last hole.

| Step | Function | Notes |
| --- | --- | --- |
| Read the lie | `prepare`, `readLie`, `stance` | Depth in the grass, slope under the feet and the expected share of ball speed |
| Suggest | `suggest`, `stayDry`, `checkLip` | Club, power and aim. Allows for climb and wind, and avoids water and lips |
| Swing | `begin`, `draw` or `updateCharge`, then `swing` or `release` | `draw` is the meter pulled by hand, `updateCharge` the held key. Tempo turns the face |
| Fire | `fire` | Predicts the real shot first, so that cameras can take their places before contact |
| Fly | `BallFlight.step` in `physics.js` | Air, spin, bounce, roll, trees, flagstick and cup |
| Finish | `finish`, `feeling`, `advance` | Penalty and drop, the name of the reaction, then the next stroke |

## 5. Map of the code

The game is about 33,000 lines without a framework. `three` is its only dependency at run time.

### Game (`src/game`)

| Area | Where | Notes |
| --- | --- | --- |
| Course | `course.js`, `first-tee.js`, `first-green.js` | Heights, cuts and hazards of 18 holes. `APRON` and `swath` round the end of a fairway in front of the green. `Course.unmown` marks banks too steep for a mower: rough in a live round, the filmed lie in the replay. `first-tee.js` and `first-green.js` hold the finer surface of the first hole. |
| Ball | `physics.js` | 240 Hz. Without conditions it is the measured solver of the film. A live ball has its own air (`air`) and strike table (`struck`), fitted to tour radar averages. It ignores the turf that was fitted to each filmed hole (`film` in `BallFlight`) and lands everywhere through `pitchMark`. Planned shots roll in steps of four ticks, which moves the finish by 4 cm on average. |
| Conditions | `conditions.js` | `Day` has the wind field, firmness and green speed. `strike` applies lie, slope and error to a shot. `playsLike` gives the number for climb and wind. `relief` drops a ball where it crossed the edge of the water. |
| Round | `round.js` | State of play and suggestions, as above. `launch` takes `open` from live rounds, which makes a bunker splash carry evenly from 7 yards at 30% to 27 at full power. |
| Trees | `grove.js` | Tests the ball against the drawn timber. |
| Hole of the day | `pins.js` | Cuts a hole from the seed, 3.6 m from the edge on a grade under 3%. Holes 2 and 9 are steep throughout and take their gentlest corner. |
| Input | `input.js`, `gesture.js` | Keys, aim by dragging, and the swing drawn on the meter. |
| Storage | `settings.js` | Settings, round in progress and best score in the browser. Every access may fail quietly. |
| Replay | `replay.js`, `broadcast.js`, `postround.js` | The inputs of the 67 strokes and the cues of the film. |

### The player (`src/render`)

| Area | Where | Notes |
| --- | --- | --- |
| Body and fit | `golfer.js`, `tailor.js` | Loads the mesh, solves the limbs and dresses the figure. `trimSkin` cuts the arms at the wrist and returns the last ring (`cuffs`). `clearSleeves` drops skin that the shirt hides. The root has a vertical scale of .906, so lengths in the rig are not world lengths. |
| Hands | `hands.js`, `handField.js` | `handField.js` blends palm, digits and wrist into one skin. The shader finds the part of a pixel by its uv column, so each part owns an even column. `bendWrist` starts the wrist from the very points of the forearm (`CUFF`, 46 mm above the hand), so there is no seam to hide. The measured gap is 0.0001 mm. Glove tab, stitches, slit, creases, knuckles, nails and veins are drawn in the shader from `onHand`, the position in the hand's own frame. |
| Collar | `collar.js` | One closed piece with stand, roll, fall and hem. It is laid on the shirt at load time in about 60 ms and takes its bones and morphs from the nearest points of the shirt. It shares the shirt's `morphTargetInfluences`. The points of the collar stand up to 3.4 mm further off, over the folds of the chest. |
| Legs and shoes | `legs.js`, `footwear.js` | `legs.js` builds the bare legs, socks and shorts of the caddie. The hem of the trousers was simulated over the shoes, so a change to a shoe needs a new recording: `drape.mjs`, then `drape.py`, which also takes a folder with one garment and keeps the other. |
| Cloth | `apparel.js`, `drape.js`, `sway.js` | `drape.js` blends the simulated folds of eight recorded poses. `sway.js` adds what a recording can't hold: loose cloth is late for the turn, flies out at impact and stirs in the wind. Morphs 0 and 1 of the shirt raise the shoulders, the recorded poses follow, then sway. |
| Skin and face | `portrait.js`, `needlework.js`, `expression.js` | The skin photograph has about 100 px for an arm, so only the broad tone comes from it. Pores, veins, single hairs and stubble are built in the shader. `flesh` scatters light under the skin. It removes no more highlight than there is, or outlines turn orange. |
| Swing | `swing.js`, `wood.js`, `iron*.js`, `wedge.js`, `lob.js`, `chip.js`, `putter.js`, `woods.js`, `club-fit.js` | Poses measured from the film, and the clubs. `lengthen` corrects the arms along the line of play, which the film could not show. |
| Live stroke | `stroke.js` | `LiveStroke` starts the downswing from where the club was let go. `sizes` shortens the swing with the power: half power stops with the hands at the hip, 70% with the lead arm level. The strike keeps the measured pose. |
| Between strokes | `footwork.js`, `moments.js`, `life.js` | Live play only. The player walks into the address, steps up after the finish and reacts to the result. The root moves and `pose.step` holds each shoe in its print. |
| Setup | `stance.js`, `ribs.js` | Live play only. `takeStance` places the ball by club, from 20 cm forward with a driver to the middle with a wedge. `clearTrunk` turns an elbow until the arm lies on the shirt. For a splash the hips go back and down and the chest tips by `TIP`. After the finish `ROOM` leads the club around the shoulders: on the straight way a hand passed 6 cm from the joint and the elbow flipped. |
| Film gestures | `turn.js`, `first-reactions.js`, `putt-reaction.js`, `opening.js`, `highlight.js` | Replay only. |
| Caddie | `Caddie` in `opening.js`, `caddie-kit.js` | Replay only. Shares body, collar and hands with the player. |

### The world (`src/render`)

| Area | Where | Notes |
| --- | --- | --- |
| Frame | `pipeline.js`, `sky.js`, `shade.js`, `world.js`, `governor.js` | See section 4. The levels are the `tiers` in `pipeline.js`. The governor runs only with Graphics on Auto. |
| Ground and grass | `terrain.js`, `ground.js`, `grass.js`, `materials.js` | One shader for all turf, sand and rock. Marks arrive in the `scars` uniform. `clones` lays patches of poa annua on a green, `played` the trodden ring and old cup plugs, `divots` the week's divots, `pavement` the asphalt of the paths. The single blades ask the same function, so none grow in an open divot. `divots.js` in `src/game` works out the same divots for the ball, in 32-bit floats like the shader: the two have to change together. Long grass grows in tufts that share a lean. `turfRadiance` lights terrain and blades alike. Blades next to bare ground stand at full height or not at all. |
| Shade | `CanopyMap`, `GroundLight`, `structureCaster`, `crowdCaster` in `shade.js` | One map for the whole hole with trees, buildings and people. The ordinary shadow map reaches only the player's surroundings and the green. Whoever adds people outside `people()` has to set `userData.crowd`. |
| Trees | `trees.js`, `species.js`, `woodland.js` | Eight scans: pictures far away, timber and sprigs nearby. `crevice` darkens the inside of a crown. `grownWithin` keeps a tree in timber as long as its picture would have to be enlarged. |
| Sea and rocks | `ocean.js`, `coast.js`, `stone.js`, `cliff.js` | A wave spectrum. Rock faces are sheets of their own along the shore. `inSections` in `visibility.js` cuts long rows of stones into strips. The eighth has the most rock, 183,000 triangles. |
| Bluffs and far shores | `scrub.js`, `tussocks` in `ground.js`, `ridgeTrees` in `stone.js` | Fescue and coyote brush. Woods across the water stay low where the wind comes off the sea. |
| Crowd | `gallery.js`, `cast.js`, `castFigure.js`, `castMaterial.js`, `wardrobe.js`, `spectator*.js` | Ten dressed people in three levels of detail, each with one of 15 faces and its own colours. Up to 44 get the finest level. Under 12 lines tall everybody shares one draw of a plain figure. Crowds over 60 move half of their people each frame. Belongings are pieces of every figure that the shader folds away from whoever has none. The fourth weight of a vertex is the rest of the other three, and its place holds how thick hair grows there. Beards sit in the alpha of the skin pictures. Eyes are drawn by formula in `castMaterial.js`. |
| Buildings | `built.js`, `marquee.js`, `house.js`, and `hospitality`, `terrace` and `wrap` in `gallery.js` | `hamlet` in `house.js` lays out the houses of a hole in three styles. `built.js` picks the finish of a surface by its colour: `CANVAS` lets the sun through, `SCRIM` is windscreen fabric, and a slope in a roof colour gets tiles, shakes or slates. `suite` and `studio` return places for guests, which `gallery()` fills once everything else stands. `scaffold`, `stairs` and `footing` in `marquee.js` carry anything raised and find the ground under each post. |
| Camera | `director.js`, `clearSight` in `trees.js` | The film's lenses, and for live play `standClear` and `stepAside` around obstacles and `attackPin` for shots that finish near the flag. |
| Impacts | `debris.js`, `sand.js`, `swoosh.js`, `water-impact.js`, `ball.js` | Functions of the event log and the clock. |

### The rest

`src/ui` has the display, the meter, the picture of the lie (`lie-view.js`), the results and the speed test. `src/audio` makes every sound in a worker. `tools/offline` made the assets and measured the film. `tools/inspect` photographs and measures the game.

## 6. What the last days added

In order, newest last. Each commit message says more.

* **Picture:** HDR pipeline, photographed skies, one sun map, scanned turf and trees, a real sea, cliffs, cloth with simulated folds.
* **Live play:** wind, lies, solid trees, flagstick, relief, a hole of the day, a swing drawn by hand, ball flight fitted to tour averages, planned suggestions.
* **Motion:** swing length by power, walk to the ball, footwork on slopes, reactions, moving clothes.
* **Surroundings:** real people in the gallery with habits and belongings, tents, suites, houses, viewing decks, woods on the far shores, shade behind everything.
* **Tools for speed:** six governor steps and the speed test.
* **The last round (f09a754):** wrists sewn to the forearms, a detailed glove and bare hand, a real collar, no hidden skin under the shirt, no orange outline on skin, better mouth, stubble and arm tone, and `tools/inspect`.
* **After that (b67b8a7):** trousers cut and simulated again over new shoes, the wrist bends over its whole length, seams in the glove, legs for the caddie, scaffold, stairs and suites on 3, 6 and 15.
* **Now (the commit that brought this line):** a ball that rolls into a divot stays there and plays worse, a real bunker stance, no flipping elbow after any club, spectators with hairlines, beards, eyes and proper caps, asphalt paths, and long grass in tufts of narrower blades.

## 7. Figures to compare against

**Cost of a frame** at high quality with seed 3, from `tools/inspect/cost.cjs` on a virtual machine with four slow cores. These figures are from f09a754. Since then the two nearest rings of grass hold 38% and 13% more blades, and scaffold, stairs and new shoes were added, so measure again before comparing:

| Hole | Draw calls | Triangles | Script time to draw | Round tick |
| --- | --- | --- | --- | --- |
| 1 | 157 | 1.49 million | 10–12 ms | 0.2–0.4 ms |
| 6 | 196 | 2.75 million | 11–14 ms | 0.2–0.3 ms |
| 18 | 303 | 2.34 million | 10–12 ms | 0.2–0.3 ms |

Script time includes handing the work to a software renderer. Use it to compare two versions on one machine. It says nothing about a graphics card. The eighteenth has the most calls because of its many structures.

**Size:** 17 MB of assets, and one script of 1.56 MB (535 kB compressed). Vite warns about its size.

**Ball flight** against the PGA Tour averages from TrackMan, in yards (`node tools/offline/live-air.mjs`; tour figure in brackets):

| Club | Carry | Peak | Landing angle |
| --- | --- | --- | --- |
| Driver | 273 (275) | 31.5 (32) | 39.7° (38°) |
| 3 wood | 250 (243) | 30.0 (30) | 42.5° (43°) |
| 5 iron | 194 (194) | 28.8 (31) | 46.2° (49°) |
| 7 iron | 168 (172) | 31.2 (32) | 49.6° (50°) |
| 9 iron | 147 (148) | 30.9 (30) | 51.0° (51°) |
| Pitching wedge | 133 (136) | 31.3 (29) | 52.5° (52°) |

Over all twelve clubs the carry is within 7 yards, the peak within 2.5 yards and the landing angle within 3.5°. The player's own clubs are faster than that: 289 yards with the driver. Release on the green is set by judgement: about 32 feet for a 3 iron, 14 for a 7 iron and 1 for a lob wedge on a level medium green. No published table was found to check it against.

**Scores** of simulated players over four seeds, without trees in the way (`node tools/offline/rounds.mjs`): crisp 58–61, good 69–76, average 83–93. The crisp player is better than any professional. Accepting every suggestion scores 63 without wind or lies (`node tools/offline/playthrough.mjs`).

## 8. What was checked, and what was not

Checked on the code of the commit that brought this line:

| Check | Result |
| --- | --- |
| `node --test --test-concurrency=3` | 515 pass, none fail or skipped, in 4 to 5 minutes |
| `npm run build` | Completes |
| `holes.cjs` at medium | Holes 1 to 12, first shot and next address, no page or shader errors. The run over 13 to 18 was stopped: 13 to 17 were drawn, but its error report never came |
| `look.cjs` | Bunker shot on 14, crowd from 0.6 to 14 m on 1 and 3, paths and rough on 2, 10 and 14, all at high, no errors |

Checked on b67b8a7, one commit earlier, and **not repeated since**:

| Check | Result |
| --- | --- |
| `holes.cjs` at medium | All 18 holes, no errors |
| `production.cjs` on the built site | Live round and replay open without an error or a missing file |
| `input.cjs` | A held Space and a stroke drawn on the meter both play, in real time |
| `cost.cjs` at high on 1, 3, 6, 15 and 18 | No errors. Its table was not written down |

Run those four first when you pick this up. They take about half an hour in software.

**Not checked:**

* Frame rate, memory and heat on any real computer or phone.
* Whether the governor picks good steps, and whether they show.
* How the swing feels. Its timing was set from measurements and never from play.
* Safari and Firefox. Only Chromium was used.
* A full live round by a person from the first tee to the last green.
* The whole replay as a film since the rebuild. Single frames and sequences were viewed, and the ball is tested throughout.
* The newer crowd, trousers, paths and buildings at low and ultra.
* `playthrough.mjs` and `rounds.mjs` since the divots began to matter. The scores in section 7 are from before.

## 9. Known faults

Worst first within each group.

### The player

| Fault | Where to start |
| --- | --- |
| Cloth crumples in the armpit at extreme close range | `drape.js`. It is only shaded now (`pit` in `apparel.js`) |
| Small bright streaks along the V of the neck | The placket edge in `apparel.js` |
| The right elbow still swings fast (120 m/s²) when the right hand lets go after a full 9 iron | The straight way of the free palm to the hip in `Golfer.update` leads past the shoulder. A detour of the palm alone made other irons worse. `tools/offline/jolts.mjs` measures it |
| The first frame of a splash shows the sand as a crown of white spikes | `sand.js` |

### The surroundings

| Fault | Where to start |
| --- | --- |
| The clubhouse and the peninsula in the replay's cutaways are plain | `clubhouse.js`, `broadcast.js`, `peninsula.js` |
| The far row of hospitality tents and some houses on 6 are white boxes | The row at x = −38.64 and `remote` in `gallery.js` |
| Sunlit cliffs show streaks, and wet slivers at their foot are too bright | `facing` and the wet edge in `cliff.js` and `coast.js` |
| The far bank on 8 looks rippled | `cliff.js`, `stone.js` |
| Pine sprigs show a dither pattern under strong zoom | The fade in `trees.js` |
| Hedges are lumpy up close | `vegetation.js` |
| On 3, 39 trees taller than 34 m stand far behind the tee | `landscape.js` |
| Lips of some spectators show a bright line within 1 m | The gap of the mouth in `cast.py`, `inside` in `skin()` |

Differences from the film, hole by hole, are in the [archived notes](HANDOFF-92720be.md#current-measurements).

## 10. What to do next

1. **Measure on real hardware.** Open the game on an ordinary laptop and on a phone, press H and then *Test the speed of this computer*. Keep the reports. Everything else depends on this: if high does not hold 60 frames a second on a normal laptop, stop adding detail and make it cheaper first. Likely places are the number of triangles on 6, the draw calls on 18, `crowdScale`, and the grass density per level.
2. **Play a whole round by hand** with a mouse and on a touch screen. Write down what feels wrong in the swing before changing any number. The timing sits in `swing`, `updateCharge` and `downswing` in `round.js`, and the tolerance in `skills` in `settings.js`.
3. **Watch the replay from start to end** in real time once a machine can run it. Look for pops at cuts, now that collar, wrists and crowd are new.
4. **Decide about the sponsor boards** before showing the game more widely.
5. **Publish** ([section 11](#11-publishing)).
6. **Then the picture again,** in this order: the cliffs under a low sun, hedges, the clubhouse and the peninsula in the replay, folds in the clothes of the near crowd.

For any visual change: photograph the fault first, change one thing, photograph it from the same place, and compare the two side by side. Look at a second hole with other light too. The collar looked finished on 3 and was jagged on 14.

### If you go on with the near crowd

The figures are built offline. The source packs are not in the repository. Section "near gallery" of the [offline README](tools/offline/README.md) names them.

1. `python3 -I tools/offline/cast.py PACKS WORK` dresses the ten people and paints the atlas (two and a half minutes).
2. `node tools/offline/cast.mjs WORK public/assets`, from a folder with `meshoptimizer`, thins them out to three levels.
3. Save `cast-albedo.png` as WebP at quality 84 and `cast-normal.png` at 82, with alpha.
4. `node --test test/cast.test.js`. It limits a figure to 8,500 triangles and checks hairlines, caps and eyes.

Growth of hair, beards, eyes, pores, straps and tickets are drawn in `castMaterial.js` and need no rebuild.

### If you go on with the swing

`takeStance` in `stance.js` is the last word on a live pose. After any change run `jolts.mjs` on 11, 2 and 9, then `test/between-strokes.test.js`, `test/live-setup.test.js` and `test/every-club.test.js`. The film never passes through `takeStance`, so the replay is safe there.

## 11. Publishing

The repository does not record how the public site is uploaded. It only records that a version was built from a clean commit and that both `/` and `/?replay` were then opened without signing in.

1. `npm ci`, then the tests, then `npm run build`. The site is the static folder `dist` (19 MB). It needs no server code.
2. Open the build locally with `npm run preview` and run `production.cjs` from section 12 against it.
3. Upload `dist`. A saved round from the old version is checked by `loadRound` before use and dropped if it does not fit.
4. Open both routes without signing in, and note the version and commit at the top of this file.

## 12. Tools

`tools/inspect` works on the running game. It needs `playwright` and a Chromium. They are not dependencies of the game, so install them elsewhere or globally. [Its notes](tools/inspect/README.md) have the details.

| Command | For |
| --- | --- |
| `node tools/inspect/golfer.cjs OUT body` | Close pictures of the player: `body`, `hands`, `collar`, `top` or `caddie` |
| `node tools/inspect/holes.cjs OUT medium 1 6` | A range of holes after the first shot, with any errors |
| `node tools/inspect/around.cjs OUT 14` | Crowd and buildings around a green |
| `node tools/inspect/look.cjs OUT 'hole=7&seed=3' 'tee:run(1)'` | Any picture you can describe in code |
| `node tools/inspect/spot.cjs OUT.png 3 9 1.6 -20 7 1 -24` | From one point of a hole to another, or a list of such views in a file |
| `node tools/inspect/cost.cjs high 1 6 18` | Calls, triangles and script time |
| `node tools/offline/jolts.mjs 11 70` | How hard hands and elbows kick after the strike, for every club and power. Needs no browser |
| `node tools/inspect/input.cjs` | Two strokes with real key and mouse events |
| `URL=http://127.0.0.1:4173/ node tools/inspect/production.cjs OUT` | The built site |
| `python3 tools/inspect/sheet.py OUT.jpg 3 760 OUT/*.png` | Pictures side by side |

`tools/offline` made the assets. Its [README](tools/offline/README.md) gives sources, order and settings. The game runs without it.

**On a small machine:** a hole at high takes 10 to 60 seconds to load in software, and a page that loads all 18 can use more than 16 GB. Give each hole its own page and run six at a time. Don't run the tests and a browser together. Vite reloads the page when a file in `src` changes, so don't edit while pictures are being taken.

## 13. Lessons that took a while to learn

* `insideTriangles` in `shade.js` makes every lit material take its inputs from inside the triangle, and `normal_fragment_begin` is patched there so the far side of a limb keeps its outward normal along the outline. Without the second, multisampling dots each outline with dark and bright pixels.
* The contact shadow in `pipeline.js` applies only to surfaces that face the sun, measured against how level ground faces it (`sunHeight`). With a fixed threshold and a low sun it drew dark upright bars on bunker banks.
* The last pass smooths edges but leaves single bright points alone. Print on the ball, foam and facets of wet rock fade to their average for that reason.
* Depth of field takes two passes. `lensShader` gathers the disc at an angle that changes from pixel to pixel, and `settleShader` averages nine neighbours, which turns the grain into smooth discs. It then smears a pan. The smear used to replace the blur, so a background came into focus whenever the camera turned.
* The blur after the occlusion pass weighs neighbours by depth. The tip of a lone blade has no neighbour at its depth, so it keeps its own shade. Otherwise it came out black, as specks above long grass.
* A club is built when it is first taken, after `underCanopy` has treated the scene. `Golfer.update` treats it too, or a shaft shows white dots and sunlight in the shade.
* Two surfaces that should meet must share points. The wrist had a gap of 0.9 mm while it only aimed at the forearm. No shading hid it. Starting from the same points did.
* A sharp edge needs its own points. The leading edge of the collar shared points with its face, so the light bent round it and drew dark teeth.
* Cloth over cloth needs clearance that grows with the folds below. A constant 4.7 mm was enough at address and not over the chest on another lie.
* Contour lines of plain noise look like worms. Creases need noise stretched along the fold and a mask that says where the leather is slack.
* Cloth under a hem lies in a gap too narrow for the shadow map. `sheltered` in `apparel.js` dims the strip between belt and shirt.
* Pictures of two sides of a tree are traded clump by clump. Laid over each other they look like a ghost.
* `cullInstances` cannot trim anything that casts a shadow, since WebGL objects upload once a frame. Use `inSections`.
* The fourth ring of blades in `grass.js` stands only around the shoes and the ball. Its tint matches the shaded ground and it thins outward, so its edge does not show.
* `test/between-strokes.test.js` films six lies and limits how hard a joint may kick. When a pose changes, try more lies than those. The faults showed on steep ground and at part power.
* A hand that moves smoothly can still throw its elbow about. The elbow lies off the line from shoulder to wrist, and that line turns fast when the hand passes close to the shoulder. Measure the distance first.
* Leaves shaded by the ground they stand on need the real width of a leaf. `wide` in `grass.js` is half of it.
* Level lines of noise make loops. Cracks need a coordinate that runs along the path, bent by noise.
* Hair ends in strands only if the picture knows how far its edge is. `cast.py` stores that distance as alpha, and the shader cuts it with noise along the strand.
* Tests that build a `Golfer` without skin pass `geometry:{}`. New parts must cope with that, as `Hand` does with its default ring.

## 14. Older notes

* [HANDOFF-92720be.md](HANDOFF-92720be.md): how every filmed shot was measured and fitted, with errors in pixels and what stayed uncertain. Read the part about a hole before touching its slope, camera or club.
* [HANDOFF-85930a9.md](HANDOFF-85930a9.md): the first prototype.
* [README.md](README.md): controls, and what to look for in the replay, frame by frame.
* [CREDITS.md](CREDITS.md): sources and licences.
