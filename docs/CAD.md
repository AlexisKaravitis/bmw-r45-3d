# The CAD

`cad/R45_reference_model.step.zip` is the whole bike as exact solids: 378 parts from 175 drawings. Any CAD program opens it.

`cad/project/` is the source it was built from, in Partdown, the text format of Claude's **3D Builds**. Each `*.part.txt` describes one part, with its material and each size marked Published, from photos, or Estimated. `main.asm.txt` places the parts and joins them.

## Changing a part

The source can only be built in Claude's 3D Builds, not on its own. In a Claude chat:

1. Ask Claude to open a new 3D Builds project from `cad/project`, or use the existing one in Alexis's account.
2. Change the part, check it for clashes, and export the assembly as STEP.
3. Then, here:

```
pip install cadquery-ocp numpy
mkdir -p build
python3 tools/cad/graph.py  cad/project build/graph.json
python3 tools/cad/export.py R45_reference_model.step cad/project build/raw.pkl     # about a minute
python3 tools/cad/pack.py   cad/project build site
npm test
```

STEP carries one colour for each part. Parts with several, such as the switch housings, get the rest from `cad/face-colours.json`. If you change one of those parts, export the meshes from 3D Builds as well (`--built built.json`) and run `python3 tools/cad/colours.py built.json cad/face-colours.json` first.

Run on the STEP file here, this gives exactly the `model.json` and `model.txt` in `site/`.

You can also change the STEP file in any CAD program and run the same steps, as long as the part names and their order stay as they are: `export.py` matches them to `main.asm.txt` and says so if they differ.

A new part also needs an entry in `site/content.js`. A test fails if the list names a part that doesn't exist. If the new part moves, it needs a group in `pose()`.

## Choices worth knowing

- The bike stands as it does with a rider aboard: seat at 770 mm, fork 65 mm down. That is the one position in which BMW's wheelbase, height and seat height all agree with the photographs.
- Overall length is 2,120 mm, not BMW's 2,180. Photographs of real bikes measure 2,123 ± 20 mm.
- The front disc and caliper are on the left, as on 1978 to 1981 bikes with one disc. The caliper is the ATE of 1978 to August 1980, traced from a photo and scaled by its four bolts. Both fork legs have the lugs for it, as the real castings do.
- The caliper's inner half and the disc carrier are thinner than the real ones must be, because the space between disc and spokes was never published.
- The dash is two mouldings: a panel round the dials and a deep shell in front. Their sizes were scaled from the 101 mm dial openings.
- The brake hose isn't in the CAD, because it bends. The page draws it (`bendHose` in `scene.js`). If the master cylinder moves, change the end of `hoseP` there.
- The cables on the bars stop under the dash. Where they run from there to the engine isn't drawn.
- The lever perches are turned 20 degrees down on the bar, as on the photographs. They are drawn level and turned in `main.asm.txt`, so each one's position is a rotated `offset_a`.
- The grips, switches, fluid pot, fuel cap, engine cover and tail lamp follow a first-owner bike of September 1978.
- The left cylinder sits 38 mm ahead of the right.
- The front wheel's spoke pattern repeats nine times and the rear one ten.
- Valve lengths are 103 and 102.5 mm. Several websites give the R65's.
- The timing chain is a plain band in the CAD. The page replaces it with 50 separate links.

The reasons and sources are in `docs/research`: `published-figures.txt`, `photo-measurements.txt`, `brake-and-dash.txt` and `controls-and-details.txt`.
