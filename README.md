# BMW R45 in 3D

A full-size 1978 to 1981 BMW R45 you can ride, hear, repaint, take apart and look inside. It runs in any modern browser, on a computer or a phone.

**[Open the bike](https://alexiskaravitis.github.io/bmw-r45-3d/)**

![The bike in the studio](docs/img/home.jpg)

| | |
|---|---|
| ![The engine running](docs/img/engine.jpg) | ![Riding](docs/img/ride.jpg) |
| ![Cut open](docs/img/cut.jpg) | ![Taken apart](docs/img/apart.jpg) |
| ![The dash](docs/img/dash.jpg) | ![The front brake](docs/img/brake.jpg) |
| ![The brake lever, fluid pot and grip](docs/img/controls.jpg) | ![The engine and its covers](docs/img/engine-side.jpg) |

## What it does

- **Explore:** 378 solid CAD parts at full size. Choose any part to see what it does and which of its sizes are known. An eight-step tour explains the engine and the shaft drive.
- **Garage:** period colours or your own, a custom EU number plate, badge, side cover text and fitted parts. Saves a picture.
- **Ride:** a road by day, dusk or night, with working lights, dials, warning lamps, trip meter and mirrors. Times 0 to 100 km/h with 35 or 27 hp.
- **Engine:** pistons, valves, chain and gears at the right ratios, in slow motion if you like.
- **Sound:** no recording and no loop. Each cylinder fills, fires and empties live, and the pulses run through the pipes and silencers.
- **Take apart, Cut open, Sizes:** strip it layer by layer, slice it anywhere, measure between two points.
- **Workshop:** common jobs with BMW's figures, tightening torques and a service log.

## Give it to someone

The page can open with a dedication, beside the bike in the colours and plate you choose.

![The bike at dusk](docs/img/dusk.jpg)

1. Open the page with `?gift` at the end of the address: <https://alexiskaravitis.github.io/bmw-r45-3d/?gift>
2. In **Garage**, dress the bike. Scroll down to **Give it to someone** and write the name, the year and your words.
3. Press **See it as they will** to check it, then **Save the dedication**. It downloads a small file, `gift.js`.
4. Put that file in the `site` folder here, in place of the old one. On GitHub: open `site`, then **Add file > Upload files**, and commit. The page updates itself in a minute or two.

This repository is public, so anyone can read what you write there. Use a first name, and not a real number plate.

## Run it on your own computer

You need Python for the small web server, and nothing else.

```
git clone https://github.com/AlexisKaravitis/bmw-r45-3d.git
cd bmw-r45-3d
python3 -m http.server 8123 --directory site
```

Then open <http://localhost:8123>. Opening `index.html` by double-clicking doesn't work, because browsers block modules loaded that way.

Everything the page needs is in this repository, so it keeps working without any outside service.

## Put your own copy online

Fork or push this repository, then set **Settings > Pages > Source** to **GitHub Actions**, once. Every push to `main` runs the engine tests and puts `site` online.

## Change it with Claude

[`CLAUDE.md`](CLAUDE.md) is written for that. Open this repository in Claude Code, or connect it in Claude, and ask for what you want. It covers how the code fits together, what to test, and the mistakes already made once.

## How exact is it?

| | This model | BMW's manual |
|---|---|---|
| Wheelbase | 1,390 mm | 1,390 mm |
| Width over the engine | 688 mm | 688 mm |
| Height without mirrors | 1,080 mm | 1,080 mm |
| Seat height | 770 mm | 770 mm |
| Overall length | 2,120 mm | 2,180 mm |

The length follows photographs of real bikes, which measure 2,123 ± 20 mm. That difference isn't explained.

BMW never published drawings of the castings, frame or bodywork. Those shapes were measured from photographs, to about 8 mm in length and height and 15 mm in width. The page marks every size as published, from photos or estimated. The front brake is the silver ATE caliper of 1978 to 1980, and the dash follows photos of the bare moulding and of 1979 bikes.

The sound was tuned to frequency measurements of public recordings of real R45s, an R65 and one other BMW flat twin. It is within about 3 dB at tick-over and 5 to 6 dB under way. Full throttle at high revs has no recording to compare with.

**This is a reference model. Don't use it to make, repair or judge parts.** Check your own bike's manual before you work on it.

## What is where

| Folder | |
|---|---|
| `site/` | The page itself. This is what goes online |
| `cad/` | The CAD: `R45_reference_model.step.zip` opens in any CAD program, and `project/` holds the source of each part |
| `tools/` | From CAD to page, sound tuning, and screenshots |
| `tests/` | Checks for the mechanics, the sound and the page |
| `docs/` | How it works, and the research behind the sizes |

## Credits

- 3D drawing by [three.js](https://threejs.org), MIT licence.
- Lettering in [Barlow](https://github.com/jpt/barlow) by the Barlow Project Authors, SIL Open Font License 1.1.
- Figures from BMW's repair manual and the other sources in [`docs/research`](docs/research).
- Made by Alexis Karavitis with Claude.

This is an unofficial, non-commercial project with no connection to BMW AG. BMW and R45 are used only to say which motorcycle this is. The tank badge is the project's own design.

No licence has been chosen for the rest, so ask before you reuse it.
