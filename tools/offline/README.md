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

Only the frame reader needs OpenCV. Install `opencv-python-headless` in an environment compatible with your Python and NumPy versions if you need to read PNGs. The original OpenCV runtime reported 5.1.0. Blender and ImageMagick are only needed for the optional canopy bake.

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

Run `python uniform.py` and `python crowd.py`. Both import `athlete.py`, which morphs the base mesh, sets the height to 1.83 m and reads the rig. The former exports `player.json` and `player.bin` as a pair. The latter outputs `fan.json` and `near.json`. Results go to `../golf/public/assets` beneath the scratch root.

The player manifest has 16 named pivots and a list of groups with vertex and index counts. Each group's binary data contains float32 XYZ positions, float32 UV pairs, four uint8 bone indices per vertex, four float32 weights per vertex and uint32 triangle indices in that order. Multibyte values are little-endian. Check the reader in [golfer.js](../../src/render/golfer.js) before changing this format.

## Landscape meshes and tree images

Use the Poly Haven 1K glTF packages for `tree_small_02`, `island_tree_01`, `jacaranda_tree` and `coast_rocks_01`. Preserve each file's relative paths under `models/<name>/<name>.gltf` alongside its referenced buffers and textures. The file manifest is available at `https://api.polyhaven.com/files/<name>` under `gltf → 1k → gltf` and its `include` entries.

* `python trunk.py` exports `trunk.json` from the small tree. `python outcrop.py` exports `outcrop.json` from the rocks. The reader in `geometry.py` expects the original buffer layout and the scripts select the last primitive. Inspect material and primitive order if upstream models change.
* To bake the 27 tree images, create `canopy/` and run `bash canopy.sh` with Blender 4.3.2 and ImageMagick's `magick` on PATH. The script uses two CPU threads, three species, three camera angles and three sun angles. It writes 1024 px PNGs, logs and 768 px WebP exports. This is a relatively expensive batch.
* The skin, sky, ground and other material maps are already packaged in the repo. These scripts cover geometry and tree renders only. They do not rebuild every material texture.

Before replacing any tracked asset, compare your scratch output against the repository files. At handoff, a fresh run against the original working inputs reproduced all six geometry files byte for byte. The canopy bake was completed during development and was not repeated during handoff.
