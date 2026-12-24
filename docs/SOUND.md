# The engine sound

Nothing is recorded and nothing loops. `Voice.step()` runs 48,000 times a second and returns five pressures: left tailpipe, right tailpipe, left valve gear, right valve gear, air box.

## Voice

1. **Cylinders.** Each has a mass of gas and a temperature. It is squeezed by the piston, burns with a Wiebe curve, loses heat to the walls, and breathes through valves whose lift comes from BMW's cam. Burning varies from turn to turn, more so at tick-over.
2. **Exhaust.** Gas leaving the valve starts a wave in the header. Waves run both ways through header, crossover, two chambers and their pipes (`Tube`), meet at the joints (`meet`), and leave at the tailpipe. Pipe lengths come from the CAD, 641 mm on the left and 670 mm on the right to the crossover. That difference is part of the sound.
3. **Intake.** The same, backwards: valve, carburettor slide, hose, air box, mouth.
4. **Castings.** Nine ringing tones, struck by the valve gear and the gas load.
5. **Chain, gears, starter.** A soft whirr that follows the teeth, and the starter's pinion on the ring gear.

## Ears

Each source has a place on the bike (`SPOTS`, metres). `Ears` hears each one direct and off the ground, for each ear, with the delay, the direction and the head's shadow. It adds a small room when standing and wind when riding. In the rider's view the exhaust is quieter and the intake louder.

`sound-worklet.js` smooths the controls and levels the loudness, so tick-over can be heard and full throttle isn't harsh.

## Tuning

`TUNING` at the top of `engine-voice.js` holds what no drawing gives: the silencer's insides, the air box mouth, how strongly the castings ring, the balance of the sources, how unequal the two sides are.

`tools/sound/targets.json` holds what was measured from public recordings: third-octave levels, engine orders and how sharp each band is. Only these numbers were kept. The clips are three 1979 R45s, a stock R65, and one other airhead ridden at 4,000 rpm.

| Tool | |
|---|---|
| `compare.mjs` | The result against every clip, band by band |
| `scene.mjs` | Rhythm, sharpness and engine orders at three places |
| `session.mjs behind .` | Saves a `.wav` of a whole session, to listen to |
| `loudness.mjs` | What reaches the speakers after levelling |
| `cylinder.mjs` | Torque from the cylinder model against BMW's |
| `fit_silencer.mjs`, `fit_intake.mjs` | Search for hidden dimensions |
| `fit_levels.mjs`, `solve_levels.py`, `write_levels.py` | Balance the sources, then write them into `TUNING` |

Fitted at the places used for tuning, the average difference is 3.0 and 2.4 dB at tick-over from the front, 3.1 dB from behind, 5.3 dB at 2,200 rpm and 5.7 dB from the saddle at 4,000 rpm. `compare.mjs` prints larger numbers for some clips because it stands in one fixed spot and includes the bands the microphones cut off.

Known limits:

- No recording at full throttle and high revs, so that part rests on the model.
- The recordings come from phones and cameras, which are weak below about 80 Hz.
- Half orders, the slight lope of a twin, are a little weaker than in the clips from behind.

**The best next step is a recording of the real bike:** a minute of tick-over from one metre in front and one metre behind, a few blips, and a pull through the gears from the saddle. Measure it with `analyse.mjs`, add it to `targets.json`, and fit again.
