# Offline production notes

These are the working scripts used for the reference study and geometry exports. The browser and npm build do not invoke them. The runtime assets are already in [public/assets](../../public/assets). See [credits](../../CREDITS.md) for sources. Keep raw footage, extracted frames and downloaded source models outside the Git checkout.

## Set up a separate working directory

The scripts use paths relative to the **current working directory**. From the repository root, on a shell with Python 3, create a scratch layout with an isolated export destination. Keep the same shell for the examples.

```sh
repo="$(pwd)"
scratch="$(mktemp -d)"
mkdir -p "$scratch/work" "$scratch/golf/public/assets"
cd "$scratch/work"
cp "$repo"/tools/offline/*.py "$repo"/tools/offline/canopy.sh .
python3 -m venv .venv
. .venv/bin/activate
python -m pip install numpy==2.3.5 scipy==1.17.0 fast-simplification==0.2.0
```

The frame reader and the native-resolution analysis scripts need OpenCV. Install `opencv-python-headless` in an environment compatible with your Python and NumPy versions if you need to read PNGs. The original OpenCV runtime reported 5.1.0. Blender and ImageMagick are only needed for the optional canopy bake.

## Continue the reference study

```sh
gzip -dc "$repo/docs/baseline/frame-metrics.csv.gz" > measurements.csv
python history.py
```

The archived CSV covers all **41,936 frames**, numbered 0 through 41,935. The first pass ended at frame 20,999. The second pass used that same frame to seed the change measurement at 21,000. Times in seconds are zero-based frame numbers divided by 30. Each image was 128 × 72. The columns are estimates that help locate transitions.

| Columns | Meaning |
| --- | --- |
| frame, time | Frame number and time in seconds |
| change | Mean absolute channel difference from the previous frame |
| shirt, shirt_x, shirt_y, shirt_w, shirt_h | Area and bounding box of the largest red connected region, in pixels |
| score, feedback | Blue pixel counts in two fixed HUD regions |
| sky | Bright blue pixel count across the image |
| grassR, grassG, grassB | Median RGB values among pixels passing a green color test |

The color rules can mistake spectators for the golfer or sky for the HUD. Verify detected events against the original recording. `history.py` applies morphological filters and prints candidate intervals with exclusive ends.

To reproduce the image analysis, extract numbered PNG images into `frames/0.png` through `frames/41935.png` at 128 × 72. With a local constant-rate copy of the original recording, an example is `ffmpeg -i golf.mp4 -vf scale=128:72 -fps_mode passthrough -start_number 0 frames/%d.png` after creating the directory. Confirm the frame count and timestamps. A different decoder or scaling filter can change the metrics.

* `python inspect_frames.py 473 513 1 8` writes a labeled contact sheet to `sheet.jpg`. It uses an exclusive end frame.
* Run `python inspect_frames.py` to measure the entire sequence. Use a fresh scratch directory. This command writes `measurements.csv` and waits for missing frames by default. Run `python inspect_frames.py --check` to verify the CSV frame numbers, times and measurement bounds without loading the images.

## Player and gallery meshes

Use [MakeHuman data at a8bc2d5](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data). Copy the following files into the scratch working directory, keeping just their filenames.

* `3dobjs/base.obj`
* `rigs/default.mhskel` and `rigs/default_weights.mhw`
* The four files `african-male-young.target`, `asian-male-young.target`, `caucasian-male-young.target` and `universal-male-young-maxmuscle-averageweight.target` from `targets/macrodetails/`

Run `python uniform.py` and `python crowd.py`. Both import `athlete.py`, which morphs the base mesh, sets the height to 1.83 m and reads the rig. The former exports `player.json` and `player.bin` as a pair. The latter outputs `fan.json`, the plain figure for distant crowds. Results go to `../golf/public/assets` beneath the scratch root.

The player manifest has 16 named pivots and a list of groups with vertex and index counts. Each group's binary data contains float32 XYZ positions, float32 UV pairs, four uint8 bone indices per vertex, four float32 weights per vertex and uint32 triangle indices in that order. Multibyte values are little-endian. Check the reader in [golfer.js](../../src/render/golfer.js) before changing this format.

The near gallery comes from the MakeHuman community's CC0 asset packs. Unpack the system assets, `skins01` to `skins03`, `shirts01`, `dress01`, `glasses01`, `hair01` and `shoes01` into one folder. Then run `python3 -I cast.py PACKS WORK` and, from a folder with `meshoptimizer` installed, `node cast.mjs WORK OUT`. Convert `cast-albedo.png` and `cast-normal.png` to WebP at quality 84 and 82. The alpha of the first holds the distance to the edge for hair and the beard for skin, so keep it. Some items in those packs still name another licence in their own header. Read it before using one.

## Landscape meshes and tree images

Use the Poly Haven 1K glTF packages for `tree_small_02`, `island_tree_01`, `jacaranda_tree` and `coast_rocks_01`. Preserve each file's relative paths under `models/<name>/<name>.gltf` alongside its referenced buffers and textures. The file manifest is available at `https://api.polyhaven.com/files/<name>` under `gltf → 1k → gltf` and its `include` entries.

* `python trunk.py` exports `trunk.json` from the small tree. `python outcrop.py` exports `outcrop.json` from the rocks. The reader in `geometry.py` expects the original buffer layout and the scripts select the last primitive. Inspect material and primitive order if upstream models change.
* To bake the 27 tree images, create `canopy/` and run `bash canopy.sh` with Blender 4.3.2 and ImageMagick's `magick` on PATH. The script uses two CPU threads, three species, three camera angles and three sun angles. It writes 1024 px PNGs, logs and 768 px WebP exports. This is a relatively expensive batch.
* The skin, sky, ground and other material maps are already packaged in the repo. These scripts cover geometry and tree renders only. They do not rebuild every material texture.

Before replacing any tracked asset, compare your scratch output against the repository files. At handoff, a fresh run against the original working inputs reproduced all six geometry files byte for byte. The canopy bake was completed during development and was not repeated during handoff.

## Scans, skies and cloth used by the current renderer

These replaced the canopy bake above. All sources are listed in [credits](../../CREDITS.md). Keep downloads and work files outside the checkout.

| Script | Output | Input |
| --- | --- | --- |
| `skies.py` | `sky-*.webp` | Poly Haven pure-sky HDRIs |
| `materials.py` | `mat-*.webp` | Albedo and OpenGL normal maps of the scanned materials. `crag` also takes the occlusion map, all at 2K |
| `trees.c`, `trees.py` | `trees-{albedo,normal,light}.webp` | The six tree scans at 1K |
| `sprigs.c`, `grove.py`, `simplify.mjs` | `grove.{bin,json}`, `sprigs-*.webp` | The same scans |
| `wood.py`, `simplify.mjs` | The timber in `grove.{bin,json}` | The `.mesh` files that `grove.py` leaves in its work directory |
| `drape.mjs`, `drape.py` | `drape.{bin,json}`, `drape-*.webp` | The player mesh and the poses of the game |
| `bleed.py` | `complexion.webp` | The original skin image. It overwrites its input, so run it once per original |

Run order for trees: compile the two C files with `gcc -O3 -march=native -fopenmp … -lm`, run `trees.py`, then `grove.py`, then `wood.py`. `simplify.mjs` needs the `meshoptimizer` package, so start `grove.py` and `wood.py` from a directory where it is installed. `wood.py` keeps the leaf clusters it finds and replaces only the timber, so it can be repeated on its own. The ball strikes this timber too: run `node --test test/grove.test.js test/live-camera.test.js test/live-round.test.js` afterwards.

`jolts.mjs [hole] [least]` prints how hard hands and elbows kick after the strike.

`drape.mjs` simulates each garment over the rig in the poses the game plays and takes several minutes. Run it again after changing the player mesh, the tailoring or the swing. The shirt is cut 5% wider and up to 8% longer than the tailored mesh, so that it blouses over the belt. `leash` limits how far the cloth may hang from that mesh. The three poses taken in full motion (away, down and through) are not left to settle. They get a few smoothing passes instead, as the jagged small wrinkles of cloth at speed catch the light as streaks.

## Native-resolution comparisons

The files in [docs/analysis](../../docs/analysis/) contain measurements only. All frame numbers are zero-based at 30 fps. Filename ranges are inclusive. Command end arguments are exclusive.

| Archive | Coverage | Source |
| --- | --- | --- |
| `motion-00000-17751.csv.gz` | 17,752 rows | 640 × 360 recording |
| `motion-17752-36540.csv.gz` | 18,789 rows | Same recording, continuous with the first file |
| `motion-36541-41935.csv.gz` | 5,395 rows | End of the recording, including the results and lobby |
| `errors-1d07572-00000-08515.csv.gz` | 8,516 rows | Earlier build 1d07572, holes 1–8 available |
| `errors-b1e2bef-17752-19292.csv.gz` | 1,541 rows | Earlier build b1e2bef, starting at hole 9 |
| `errors-e2ccf37-00000-01282.csv.gz` | 1,283 rows | Pre-restart checkpoint, opening through wedge address |

The three error archives are historical baselines. They cover different builds and leave gaps. Generate new comparisons in a fresh output folder after changing the game. The capture script skips JPEGs already present and the analysis scripts append to an existing valid CSV.

### Resume the reference study

Use Python 3 with NumPy and OpenCV. In the scratch directory from the setup above, put native frames under `key/` as unpadded PNG names. Use the user's original recording with Video Understanding if available. Preserve the 30 fps timebase and check frame 498 against the ball on the tee before mixing extraction methods. If the footage is unavailable, request the original `golf.mp4` before extending the study.

The three archives contain one motion row per frame, verified from 0 through 41935 with no gaps. Reassemble the CSV in a scratch directory. The last command recomputes it independently from the original images into a new file.

```sh
gzip -dc "$repo/docs/analysis/motion-00000-17751.csv.gz" > native.csv
gzip -dc "$repo/docs/analysis/motion-17752-36540.csv.gz" | tail -n +2 >> native.csv
gzip -dc "$repo/docs/analysis/motion-36541-41935.csv.gz" | tail -n +2 >> native.csv
python "$repo/tools/offline/motion.py" key measured.csv --stop 41936
```

`motion.py` tracks up to 160 background features using Lucas–Kanade optical flow and estimates an affine transform with RANSAC. The displacement at the image centre is in pixels, rotation in degrees and scale is a ratio. Red-shirt centroids, HUD color, luminance change, shadow and highlight counts are heuristics. Ignore low-inlier motion estimates and confirm cuts visually. Shirt detection also responds to red signage and spectators. Use `--wait` only while another process is generating the missing PNGs.

### Capture and compare a short sequence

Serve a fixed build to avoid hot reloads. In one terminal, run `npm run build` in the repository and then `python3 -m http.server 5173 --directory dist --bind 127.0.0.1`. In the scratch shell, install Playwright locally and use a Chromium executable. The tested path was `/usr/bin/chromium`. Set `CHROMIUM` to override it. The example requires the corresponding original PNGs in `key/`.

```sh
mkdir -p capture-tools
cp "$repo/tools/offline/render.cjs" capture-tools/
npm install --prefix capture-tools --no-save playwright
URL=http://127.0.0.1:5173/ node capture-tools/render.cjs wedge 1319 1351
python "$repo/tools/offline/align.py" key wedge wedge.csv 1319 1351
```

`render.cjs` uses the frame seek API, saves 640 × 360 JPEGs at quality 95 and records timing, score and draw counts in `timing.csv`. Software WebGL can take several seconds per frame. Start with a short contiguous range. `align.py` requires every frame in that range. Its `error` is the mean absolute difference across all channels in 8-bit units. `global_similarity` is a coarse brightness and contrast comparison. Neither is a percentage of fidelity. Inspect side-by-side images and the measured landmark motion before deciding whether to keep an edit.

### Optional body pose study

The scripts use MediaPipe Pose Landmarker Heavy in image mode. Install MediaPipe in an isolated environment and supply [the heavy model](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task) as `pose_heavy.task` in the scratch directory. Its SHA-256 in this run was `64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b`. Keep the model and output files local.

```sh
python "$repo/tools/offline/pose.py" key pose.json
python "$repo/tools/offline/poseall.py"
```

The first command isolates the golfer and caddie during the opening 677 frames. The second reads `native.csv`, uses red-shirt regions for subsequent frames and resumes `bodies.npy` if present. It stops at the CSV end unless given `--wait`. The array holds 33 landmarks per frame with image X, image Y, relative depth, visibility and presence. NaN means unprocessed and a zero row means skipped or no accepted detection. The full run processed all 41,936 frames and produced 14,519 nonempty rows. These are estimates and should be checked against the images, especially when the golfer faces away or the club crosses the torso.

### Swing meter

With the native frames under `key/`, run the following from your scratch directory. This step uses SciPy, NumPy and OpenCV. The first command exports the contact times from the replay. The second writes one set of four frame offsets per stroke for the `cadence` array in `src/ui/meter.js`.

```sh
(cd "$repo" && node --input-type=module -e "import {shots} from './src/game/replay.js';console.log(JSON.stringify(shots))") > shots.json
python "$repo/tools/offline/meter.py" key shots.json > cadence.json
```

The offsets measure the start of the downsweep, arrival and departure at the bottom of the dial, and arrival at the top. A null entry uses the common timing for that shot type. The three quick tap-ins have too few visible samples for an independent fit. The live game uses the actual hold time for power.

### Camera and putting measurements saved at the second handoff

These compact files in [docs/analysis](../../docs/analysis/) preserve numerical measurements and provisional fits. They are optional during development. The game reads its paths from JavaScript. Pixel coordinates use the upper-left corner of a 640 × 360 frame as the origin. Frame numbers start at zero.

* `errors-e2ccf37-00000-01282.csv.gz` contains the last completed comparison before the long capture was stopped. It measures the original opening at e2ccf37. A later fix from 5746f3a was prepared for the scene change at frame 2600. That scene is outside the archived range. Never append measurements of the new build to this file.
* `tee-tracks.csv.gz` has frame, feature and image coordinates. Named features were selected around the tee. Numbered features come from optical flow. Vegetation, people and blurred edges can drift or disappear.
* `tee-lift.csv.gz` groups three estimates of the flyover. Fit 1 uses the tee landmarks. Fit 2 adds a subset of longer tracks and the later bunker constraints. Fit 3 includes the larger set of moving image features. Stations are metres down the fairway, altitude is metres above the course datum, tilt and bearing are in radians, and focal length is in pixels. The camera uses world position `(0.033 * station, altitude, -station)`. The committed early camera uses fit 2 and blends into the existing bunker path between frames 359 and 378. None of the three full tables should replace the entire flyover without checking the landing tests.
* `putting-study.json.gz` contains `series` and `strokes`. Each series has column names and numeric rows. The second hole uses `downhill-flow`, `yaw` and `shadow`. Estimated pan and tilt are radians. `opt32` uses frame 19764 as the reference for the ninth hole and is useful to about 20018. `eagleflow40230` and `eagleflow40680` use their named frames as origins. The other `eagle` tracks measure the ball, cup or shadow. A shadow centre can differ from the ball centre by several pixels. The angular estimates are candidates for further inspection.
* Each stored stroke has a one-based round stroke ID, matching `shots[id - 1]`. Path entries contain frame, world position XYZ in metres, velocity XYZ in metres per second, travel in feet and phase. Strokes 16–17, 32–34 and 52–53 include projections for the fourth, ninth and fourteenth greens. Strokes 65–67 cover the final hole. Recompute screen coordinates after any lens change.

To inspect the data from the repository root, use the Python standard library.

```sh
python3 - <<'PY'
from pathlib import Path
import csv, gzip, json
base = Path("docs/analysis")
with gzip.open(base / "tee-lift.csv.gz", "rt") as raw:
    for row in csv.DictReader(raw):
        if row["frame"] == "355":
            print(row)
with gzip.open(base / "putting-study.json.gz", "rt") as raw:
    study = json.load(raw)
print([s["id"] for s in study["strokes"]])
print(study["series"]["eagle-cup"]["columns"])
PY
```

### Scores of imperfect rounds

`node tools/offline/rounds.mjs` plays live rounds with the errors of a crisp, a good and an average player and prints the scores, putts and penalties. Run it after changing lies, wind, greens or penalties.

`node tools/offline/live-air.mjs` compares the live ball with the PGA Tour averages from TrackMan, club by club. With `--fit` it fits the lift and drag again.

### Smoke checks for the playable game

From the project checkout, `node tools/offline/playthrough.mjs` taps the suggested shot at each lie and checks that all 18 holes finish. This runs the live round without a renderer. It has a 140-shot guard against loops.

For input checks, use the same scratch Playwright install as in the [capture instructions](#capture-and-compare-a-short-sequence). Serve the production build on port 5173, then run these commands from the scratch directory.

```sh
cp "$repo/tools/offline/controls.cjs" capture-tools/
URL=http://127.0.0.1:5173/ node capture-tools/controls.cjs
```

The browser check uses a touch-enabled viewport and reports errors from the page. It covers a drag, Escape during charge, club selection, hold and release, a touch shot and the power meter. The default executable is `/usr/bin/chromium`. Override it with `CHROMIUM` if needed.
