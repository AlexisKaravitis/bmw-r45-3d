# Guide for Claude

A browser page that shows a full-size BMW R45: ride it, hear it, dress it, take it apart. Plain JavaScript modules and three.js. There is no build step: what is in `site/` is what runs. It was made as a gift for a lifelong R45 owner, so accuracy and plain good taste matter more than features.

## Commands

```
npm install                      # once: three, a search tree for the tests, prettier
npm start                        # http://localhost:8123
npm test                         # mechanics, performance, sound, parts list. About 10 seconds
npm run test:page                # uses the page in a headless browser. 1 to 3 minutes. Needs: pip install playwright
npm run sound                    # the engine sound against each real recording, in dB
python3 tools/shoot.py 1300x800 light home= garage="document.querySelector('#t-garage').click()"    # pictures into shots/
npx prettier --write site tests tools
```

Before you say something works: run `npm test`, run the page test if you touched `site/`, and **look at pictures** of what you changed, in light and dark and at phone size (390x844).

## Map

| File | What it holds |
|---|---|
| `site/index.html`, `style.css` | Page shell and styles. Colours are CSS variables with `light-dark()` |
| `site/app.js` | The interface: tabs, panels, tour, keyboard, sound control, storage, dedication, main loop (`tick`, `loop`) |
| `site/viewer.js` | The 3D view: finishes, springs, chain, cameras, picking, cutting, photo |
| `site/studio.js` | Light: reflections, tone mapping, and the picture that refines at rest |
| `site/scene.js` | Lamps, plate, badge, dash, brake hose, tyre walls, road, weather, mirrors |
| `site/motion.js` | `pose()` (where every group of parts is), valve lift, `Drive` (engine, clutch, gears, road) |
| `site/engine-voice.js` | The sound model: `Voice` (engine) and `Ears` (listener). See `docs/SOUND.md` |
| `site/sound-worklet.js` | Runs the sound on the audio thread |
| `site/content.js` | All parts texts, tour, jobs, torques |
| `site/garage.js` | Colours, plate, badge, dial and tyre drawings |
| `site/gift.js` | The dedication, or `null` |
| `site/unpack.js`, `model.json`, `model.txt` | The packed CAD meshes. Generated: never edit by hand |

More: `docs/ARCHITECTURE.md`, `docs/SOUND.md`, `docs/CAD.md`, `docs/RECIPES.md`.

## Conventions

- **Axes:** millimetres. X is the bike's **left** (+), Y points **back** (+), Z up. Ground is Z = 0, rear axle at Y = 790, crank centre at Z = 380. The sound code uses the same axes in metres.
- **Crank angle:** 0 to 720. At 0 the **left** cylinder fires at top dead centre. The right one fires at 360.
- `S` (made in `viewer.js`, shared everywhere) is the state of the picture. `drive` (in `app.js`) is the state of the machine. `tick()` copies one to the other each frame.
- After changing `S`, call `view.touch()` (something moved) or `view.repaint()` (materials or visibility changed). After changing `S.garage`, call `dress()`. After changing light or time of day, call `view.relight()`.
- The page only draws when something changed. If nothing moves for ten frames it starts refining the picture. Don't add anything that marks the page dirty every frame.
- Ids and state names are used across files. Search before you rename.

## Rules for words and looks

- UK English, short sentences, plain words, no em dashes, no filler, no exclamation marks. Sentence case everywhere.
- Say what is known and what isn't. Every size is marked published, from photos, or estimated, and that must stay true. Never invent a figure: look for a source and add it to `docs/research`.
- Don't claim you have heard the sound. You can measure it.
- Escape anything a person typed (`h()` in `app.js`, or `textContent`). The dedication and plate are other people's text.
- **The badge:** the tank wears this project's own flat-twin emblem (`twin()` in `garage.js`). BMW's roundel isn't drawn here because it is BMW's trademark. The Garage lets people use their own letters or picture.
- Nothing may load from outside `site/`. The page test fails if it does.

## Mistakes already made

- **Chrome looked dented:** normals worked out from the triangles, or kept to 8 bits, show in every reflection. `export.py` now takes them from the CAD surface itself, and `pack.py` keeps 16 bits for the files named in `FINE`. Add shiny new parts there.
- **Two sets of axes:** the engine parts are drawn 36 mm further forward and 30 mm higher than they sit on the bike (`frame engine` in `frame.part.txt`). A measurement from a photo is in bike axes, so convert it before comparing.
- **Dark rubber went black:** three's Neutral tone mapping crushes it. `studio.js` has a changed version as `CustomToneMapping`.
- **Glow and beams in the refining picture:** they add up in linear light there, so `asLight()` in `scene.js` swaps their strength. New additive effects need the same, and `GLOW` blending so they leave alpha alone.
- **Black or white specks:** a shader took `pow()` of a slightly negative number. Clamp first.
- **Lettering sank into the tyre:** the profile picked up inner points. Only the outer hull counts.
- **The bike was framed under a panel:** call `fit()` before `view.go()` when the layout changes.
- **The old sound was a loop played faster:** it shifts every tone, and no engine does that. Change the model, not the playback speed.
- **Sound filters depended on the sample rate:** use `K()` in `Voice` for any one-pole filter. Tune at 48 kHz.
- **A pure tone when testing at steady revs:** real recordings wander. Compare engine orders as well as third octaves.
- **The loading screen once hung without a word:** a script failed to arrive and nothing noticed. The small script at the end of `index.html` now retries once and then says so. Add new modules to its `files` list.
- **Browsers start sound only after a press:** `hum()` must run inside a click or key handler.

## Claude artifact

The same page also lives as a private Claude artifact in Alexis's account: `https://claude.ai/artifact/Rbm2ZMVEBVUCJbU4cKtAA6`. It behaves the same but was published before the code was reformatted. The code runs in both places: `alone` in `app.js` is true outside Claude, where storage is this browser's and downloads are ordinary downloads. Inside, `window.claude.use()` gives `db`, `user` and `downloads`, and the artifact declares `{"db":{"rules":[{"path":"gift","read":"view","write":"owner"}]},"downloads":{},"user":{}}`. To bring the artifact up to date, publish every file in `site/` to it. Do that only when asked.

## Committing

Pushing to `main` puts the page online after the tests pass. Work on a branch for anything bigger than a word or a colour. Don't commit `node_modules`, `build` or `shots`. This repository is public: no full names, addresses, real number plates or photographs without a clear yes from Alexis.
