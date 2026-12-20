# SHOW*ME* — turn a question into an interactive experience

Ask a traffic question, watch it happen on a full-screen loop, experiment
(number of cars, brake one car, reset), then **download the setup as one
self-contained HTML file** — no server, no CDN, no network, no credentials.

## Run

```bash
python build.py          # -> dist/show-me.html
```

Open `dist/show-me.html` (double-click — works offline). Python 3 standard
library only; Node is needed just for the headless checks.

## First experience

1. Type a question (or click an example) and press **Show me**.
   - `Why does traffic jam when nobody crashed?` → 30 cars on the loop
   - `Show me 30 cars` → car count comes from the wording (4–60, clamped)
   - `What happens when one car brakes?` → same loop with an auto-brake demo
     (one car brakes at 2 s so an exported file shows the effect by itself)
   - Anything unrelated gets a suggestion with supported examples instead.
2. Watch the loop. Cars are coloured by speed (red = stopped, amber = slow,
   cyan = cruising) so the stop-and-go wave is visible as a red patch drifting
   backward around the track.
3. Controls: **− / +** change the number of cars (also live from the top
   question box, e.g. `show me 45 cars`), **BRAKE ONE CAR** stops a single
   driver for 1.7 s, **RESET** restarts the loop. A one-sentence explanation
   under the scene says what just happened.
4. **⬇ DOWNLOAD HTML** saves the current setup as one standalone file.

## How the simulation works

`src/sim.js` — Intelligent Driver Model (IDM) on a 420 m ring, fixed 1/60 s
timestep, seeded initial jitter, deterministic:

- every driver keeps a safe gap and brakes when the gap ahead closes
- at low density (8 cars) a braked car's slowdown fades and everyone recovers
- at higher density (30 cars) the same reaction chain amplifies into a
  stop-and-go wave: slow cars grow from ~4 to ~12 while the braked car has
  already recovered and driven off — a phantom jam with no crash and no
  obstacle
- changing the car count re-seeds the loop deterministically

## Standalone export

**Download HTML** serializes the live page: the same CSS and core script plus
a `<script id="app-config" type="application/json">` block holding the current
`{question, cars, autoBrake}`. The exported file boots straight into its own
setup (no landing screen) and keeps every control working — including asking
another question and exporting again. The app script is stored once as text
(`#showme-core`) and executed with `new Function(...)`, which is what makes
single-copy self-cloning possible.

## Verify

```bash
node tools/verify.mjs    # question interpreter + traffic model, headless
```

Checks: wording → setup (counts, clamps, brake intent, unrelated-question
suggestions); 10 cars smooth; 30 cars steady until braked; 8 cars + brake
recovers with no wave; 30 cars + brake forms a wave that spreads backward and
outlives the braker; determinism; car-count changes; one-sentence explanations.

Exported files were also checked by hand: each contains its own config and
**zero** external references (`http`, `src=`, `href=`, `url(`, `fetch`,
`XMLHttpRequest`, `import(`), and each was opened directly from `file://` in a
fresh browser profile with no server — setup A (`30 cars`, no auto-brake),
setup B (`What happens when one car brakes?`, auto-brake) and setup C
(`show me 8 cars and slam the brakes`) each rendered with their own settings.
Driving the exported files confirmed the auto-brake fires (B forms the wave by
9 s, C recovers), and that +/−, reset, manual braking and re-asking all work
inside the exports.

## One concrete task completed through Nexus

Built in OpenCode routed through **Fireworks Nexus (Nexus Auto, model
`auto`)**. Concrete task the agent completed through Nexus: *implement the
ring-road IDM traffic model so that a single braked car produces a
backward-travelling stop-and-go wave at 30 cars but fades out at 8 cars* —
it wrote `src/sim.js`, tuned the loop length (420 m) against a headless
harness, and proved the behaviour with `tools/verify.mjs` (`30 cars + brake:
stop-and-go wave forms`, `wave spreads backward over time`, `8 cars + brake:
slowdown fades, wave never forms`). It then wrote the question interpreter,
the canvas renderer, the self-cloning exporter, and the browser verification
that exported files work offline.

## Assumptions & limitations

- Traffic loops are the only supported topic; the interpreter is local
  keyword + number matching (no LLM, no network) — that is why it works
  inside an offline exported file.
- 2D canvas rendering (no WebGL/three.js) keeps the export ~33 KB.
- The loop is a single lane; cars follow the car directly ahead (IDM).
- The exported file keeps the question box and the Download button so a
  recipient can ask again or re-export.
- `window.SHOWME_DEBUG()` and `window.SHOWME_EXPORT_HTML()` are test hooks.

## Files

```
src/parse.js    question -> {question, cars, autoBrake} | suggestion
src/sim.js      IDM ring-road simulation + plain-language explanation
src/render.js   canvas 2D stadium loop renderer
src/app.js      landing/stage UI, controls, loop, standalone export
src/style.css   styling
src/index.html  shell (style + #app-config + #showme-core + boot)
build.py        bundles src/ into dist/show-me.html
tools/verify.mjs headless checks (no dependencies)
dist/show-me.html the built standalone app
```
