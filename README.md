# SCRAP*LINE*

A compact browser RTS in the Mapped Assembly style: mine scrap, grow your
army, breach the red core. Ships as **one standalone HTML file** — no
server, no CDN, no install.

## Play

```bash
python build.py        # -> dist/scrapline.html
```

Double-click `dist/scrapline.html`. Works offline.

## Modes

| Mode | What it is |
| --- | --- |
| **DEPLOY** | You command the cyan core against a red bot commander |
| **AI vs AI** | Two bots play; spectate, then **TAKE OVER** the cyan side mid-match |
| **Replay** | Load a recorded match JSON — playback is exact (seed + command stream) |

Replays download from the HUD during any match (`⬇ REPLAY`).

## Architecture

One authoritative simulation, rendering derived from it.

```
src/
├── sim/sim.js      deterministic core: fixed 20 Hz tick, seeded RNG,
│                   IEEE-754 arithmetic only (no trig) so runs reproduce
├── sim/ai.js       bot commanders: bounded observations, <= 6 actions/s,
│                   same command API the human uses
├── sim/replay.js   seed + command-stream recording; playback = re-simulation
├── render/renderer.js   three.js scene, RTS camera, picking, FX (read-only)
├── ui/hud.js       translucent HUD: resources, fps, speed, help, banner
└── main.js         modes, input, fixed-tick loop with render interpolation
vendor/three.module.min.js   three.js r180, inlined at build
build.py                     bundles everything into dist/scrapline.html
```

- AI and human feed one command queue — spectate/takeover is a swap of who
  feeds it, nothing else.
- Recording commands instead of state means replays are tiny and exact.
- Unit visuals are low-poly boxes generated from team + type; no assets.

## Assumptions & limitations (v1 vertical slice)

- Straight-line movement with pairwise separation; no pathfinding around
  obstacles (map is an open basin).
- One build queue per core, two unit types, one map.
- Bots are a scripted economy/defense/wave commander — not LLM-driven yet.
  The command API is designed so an LLM commander can be dropped in later
  (structured observation, bounded actions, async-friendly).
- Mobile: tap selects/commands, one-finger drag on empty ground does not pan
  (use the two-finger pan), pinch zooms.
- WASM: the sim is plain JS for v1. The sim/render boundary is clean, so the
  hot core can port to Rust→WASM later without touching rendering.

## Requirements to build

Python 3 only (standard library). Node and Rust are not required.
