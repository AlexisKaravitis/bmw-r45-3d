# How it fits together

## From CAD to page

```
cad/project/*.part.txt, main.asm.txt     the source of each part and how they join (Partdown, see docs/CAD.md)
        |  built in Claude's 3D Builds, exported as STEP
cad/R45_reference_model.step.zip
        |  tools/cad/graph.py, export.py, pack.py
site/model.json   part list: name, file, title, group, box, colours, sizes with their source
site/model.txt    meshes and edge lines: gzip written as base64 text
        |  site/unpack.js
one three.js mesh per part and colour, 328 parts, 574,214 triangles
```

`model.txt` is text because some hosts, Claude artifacts among them, don't serve binary files.

## One frame

1. `loop()` in `app.js` asks for the next frame and calls `view.frame(now, tick)`.
2. `tick(dt)` steps `drive` (engine, clutch, gears, road speed), then writes crank angle, wheel angles, lean, fork and swing into `S`. It returns true if anything moved.
3. `frame()` handles fading parts, camera flights and lamps. If something changed, `place()` calls `pose(S, M)` and sets the matrix of every part from its group.
4. `hear()` sends the engine speed, throttle, riding speed and the listener's place to the audio thread, at most 40 times a second.

If nothing changed, nothing is drawn. After ten quiet frames `settle` starts.

## Groups

Every part belongs to a group that moves as one: `crank`, `cam`, `rod_l`, `wrist_l` (piston and pin), `lift_in_l` (tappet), `push_in_l`, `rock_in_l`, `open_in_l` (valve), `input`, `cluster`, `gear_1_turn` to `gear_5_turn`, `output`, `shaft_turn`, `pinion_turn`, `crown_turn`, `rear_wheel_turn`, `front_wheel_turn`, `steering`, `fork_travel`, `swing`, `strut_lean_*` and `strut_slide_*`, levers and stands, and `world` for the rest. They come from the joints in `main.asm.txt`. `pose()` gives each one a matrix. Its numbers are read from the CAD and the rocker angles are solved on the CAD's own surfaces (`ROCK`, `PLAY`), so the parts really touch.

## State

- `S`: crank, wheel, front, shaft, gear, steer, fork, swing, lean, bend, explode, layer, look (`paint` or `draw`), see (glass), cut, sel, hot, solo, acc, flow, cam, time, road, light, garage.
- `drive`: on, cranking, throttle, brake, gear, rpm, v (m/s), auto, version (35 or 27).
- `S.garage`: colours, plate, badge, side text, parts left off, kilometres. `STOCK` in `garage.js` is the standard bike and the list of allowed keys: `take()` ignores anything else.

Storage is `localStorage` with the prefix `r45-`: `bike`, `pic`, `log`, `best`, `theme`, `mute`, `vol`, `version`, `card`.

## Light

- `reflections()` builds what chrome and paint reflect: a studio with soft boxes (light and dark), or sky, field and road for each time of day.
- `TIMES` in `scene.js` holds the strength and colour of everything for day, dusk and night. `env` and `sun` are for the studio, `open` and `sunR` for the road.
- While anything moves, there is one sun with one shadow. At rest, `createSettle()` takes up to 200 more pictures. Every other one has the sun a little further across a soft box, and the rest come from somewhere in the sky. Their average gives soft shadows and smooth edges. It fades in over the plain picture. `soft()` in `viewer.js` sets the balance: if the picture jumps in brightness when it settles, adjust `key`, `sky` and `gain` there.
- `ids` is a hidden picture with each part in its own flat colour. Pointing at parts reads it, and it draws the orange highlight without redrawing the bike.
- `photo()` does the same at 2,560 x 1,440 off screen, a few pictures at a time so the page stays alive.

## Riding

`Drive.step()` works out torque from a curve through BMW's two published points, then the clutch, gearing, air drag, rolling drag and a mass of 280 kg. `VERSIONS` holds both models. The road is one long strip that slides under the bike and bends in the shader (`uBend`).

Three habits are modelled because owners know them: the bike rocks to its right when you blip the throttle at a standstill (`rock` in `app.js`), the shaft lifts the back under power, and the engine flares and settles after starting.

## Slow devices

`frame()` lowers the resolution in steps when frames take longer than 34 ms and raises it again when there is room. On phones and slow machines the refining picture uses fewer passes and half-precision numbers.
