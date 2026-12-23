# Look at the running game

These scripts open the game in Chromium, bring it to a known state, and save pictures or figures. They change nothing in the project.

## Set up

Start the game in one terminal with `npm run dev -- --host 127.0.0.1`. The scripts expect it on port 5173. Set `URL` for another address.

They need `playwright` and Chromium, which the game itself does not. Install them outside the repository and point `NODE_PATH` at them:

```sh
npm install --prefix ~/inspect playwright
npx --prefix ~/inspect playwright install chromium
export NODE_PATH=~/inspect/node_modules
```

`CHROMIUM` selects another executable. `sheet.py` needs Pillow. Save pictures outside the repository.

## Scripts

| Script | Arguments | Output |
| --- | --- | --- |
| `golfer.cjs` | `DIR SET [hole] [quality]` | Close pictures of the player. `SET` is `body`, `hands`, `collar`, `legs`, `shoes`, `top` (of the backswing) or `caddie` |
| `holes.cjs` | `DIR [quality] [from] [to] [width] [height]` | The next address after the suggested first shot |
| `around.cjs` | `DIR HOLE...` | Five views around a green, with crowd and buildings |
| `look.cjs` | `DIR QUERY NAME:CODE...` | One picture per piece of code. `SIZE=900x900` and `SCALE=2` set the frame |
| `spot.cjs` | `OUT.png HOLE X UP Z TX TUP TZ [fov] [quality]`, or `@FILE DIR [quality]` | One picture from any point of a hole towards another. A file holds one view per line, with a name in front |
| `cost.cjs` | `QUALITY HOLE...` | Draw calls, triangles and script time, then the slowest functions |
| `input.cjs` | | Plays two strokes with key and mouse events in real time |
| `production.cjs` | `DIR` | Opens a build. Run `npm run build` and `npm run preview -- --port 4173 --host 127.0.0.1`, then set `URL=http://127.0.0.1:4173/` |
| `sheet.py` | `OUT.jpg COLUMNS WIDTH IMAGE...` | Pictures side by side |

Each script ends with the number of page and shader errors, and fails if there are any.

## Code for `look.cjs`

A name that starts with `_` runs without a picture. The code sees `g` (`window.golf`), `r` (the round) and a few helpers:

* `run(seconds)` moves the round on, and `until('flight')` waits for a state.
* `bare()` hides the display.
* `see(g.golfer,'head',40,.9,34)` puts the lens 0.9 m from a bone at 40° from the aim with a field of view of 34°. Two more numbers move the target up in metres and raise the lens as a share of the distance.

```sh
node tools/inspect/look.cjs /tmp/out 'hole=14&seed=4&quality=high' \
  '_:bare();run(1)' \
  "head:see(g.golfer,'head',40,.9,34)" \
  "_swing:r.begin();run(.86);r.release(0,0);until('flight')" \
  "finish:run(1.5);see(g.golfer,'torso',60,3,38)"
```

## Things to know

* In software one picture at high quality takes 5 to 20 seconds. `cost.cjs` lists `readPixels` first, which is the software renderer at work and not a cost of the game.
* Give each hole its own page. One page that visits all 18 can run out of memory.
* Vite reloads the page when a file in `src` changes. Don't edit during a run.
* The seed fixes the weather, the hole of the day and the lie, so two runs of the same command can be compared.
