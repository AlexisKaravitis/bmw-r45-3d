# Recipes

**A new colour.** `PERIOD` or `IDEAS` in `garage.js`: name, paint, metallic or not, pinstripe, and anything else that changes (`seat`, `wheels`, `engine: 'black'`, `exhaust: 'black'`, `matt`). `PERIOD` is only for names on BMW's own lists.

**What the bike looks like when first opened.** `STOCK` in `garage.js`. For one person, use `bike` in `gift.js` instead.

**The dedication.** `site/gift.js`, or the form at `?gift`. Change `at` to show it again to someone who has already seen it.

**A part's text or figures.** `SYSTEMS` in `content.js`: `[id, name, CAD files, layer, exploded move, what it does, [[figure, value, source]]]`. Source `m` is BMW's manual and `s` another published source. Never leave the source out.

**A tour step.** `TOUR` in `content.js`: title `t`, text `x`, view `v` (a name from `VIEWS` in `viewer.js`), `layer`, and any of `see`, `gas`, `rpm`, `gear`, `pick`, `bounce`, `acc`, `mode`. The page test expects eight steps: update it.

**A workshop job.** `JOBS` in `content.js`. `show` is the part to light up, and an asterisk marks a figure that isn't from BMW's manual.

**A camera view.** `VIEWS` in `viewer.js`: direction, point looked at, width in mm. For a riding camera, `RIDE`.

**A new tab.** A button in `index.html`, an entry in `PANELS`, its name in the two address lists near the end of `app.js`, and what should happen in `setMode()`.

**A finish.** `finish()` in `viewer.js` picks it from the part's file name, CAD colour and material. For something shiny, add the file to `FINE` in `tools/cad/pack.py` too and pack the model again: that keeps its reflections clean.

**The dials, switch ring and warning lamps.** `drawDial()` and `drawSwitchRing()` in `garage.js` draw them, and `DIAL` there says where the dials sit and how far each needle turns. The lamps in the rev counter are small lit panels made in `scene.js`, under "the dash".

**Something drawn on a surface** (a sticker, lettering). Use `decal()` in `scene.js`, as the plate, badge, side covers and tyre walls do.

**A lamp.** `lampMat`, `lampOf`, `halo` and `lamps()` in `scene.js`.

**Weather or another time of day.** Add an entry to `TIMES` in `scene.js` and to the `TIMES` list of buttons in `app.js`. `reflections()` builds its sky by itself.

**Another language.** The texts are in `content.js`, in the panels in `app.js` and in `index.html`. Barlow has no Greek letters, so Greek falls back to the system font. Add a font that has them to `site/fonts` first.

**Ideas nobody has built yet:** a 27 hp engine with its own cam and carburettors on show, later twin-disc bikes, panniers and a screen, a passenger, rain, real roads, a recording of the owner's own bike for the sound.
