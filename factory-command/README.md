# FACTORY*COMMAND*

A compact factory-optimization game: design a production line, ship a contract
of 60 drones in 5:00, and pit your layout against an **AI Engineer** that gets
your exact budget and the exact same deterministic simulation.

Ships as **one standalone HTML file** — no server, no CDN, no install.

## Play

```bash
python build.py        # -> dist/factory-command.html
```

Double-click `dist/factory-command.html`. Works offline.

## How the floor works

| Tile | Cost | What it does |
|---|---:|---|
| Belt | $5 | moves items toward the dock (flow field is automatic) |
| Press | $80 | taps a belt: 1 raw → 1 frame (2.5 s) |
| Assembler | $120 | taps a belt: 2 frames → 1 drone (3.5 s) |
| Sell | +50% | removes a tile (right-click also removes) |

- **Source** emits raw material every second; **dock** only accepts drones.
- Items at a machine's pickup point are **held for it** (backpressure) — nothing
  bypasses a machine, queues form upstream, and a full line stalls the source.
- Machines **jam** (seeded RNG, 4 s). Click a jammed machine to repair it.
  The AI engineer auto-repairs after 1.5 s.
- Contract: 60 drones before 5:00. Budget: $520, of which the starter line
  costs $310 — you have **$210** to optimize with.

## The AI Engineer

Not a scripted layout. A simulation-driven planner (`src/sim/ai.js`):

1. Proposes candidate edits: place a PRESS or ASSEMBLER on any empty tile
   adjacent to the conveyor network.
2. Evaluates each candidate by **fast-forwarding a clone of the real
   simulation** 75 s ahead.
3. Commits the best edit that improves projected output, repeats until the
   budget or the improvement runs out.

The plan is a product of the sim. On the benchmark seed it discovers
`PRESS @ (7,8)` then `ASSEMBLER @ (13,8)` — doubling throughput from 9.5 to
19 drones/min and shipping the contract in ~2:55.

## Modes

| Mode | What it is |
|---|---|
| **BUILD LINE** | You are the engineer. Edit live while the line runs. |
| **AI ENGINEER** | The planner edits the same starter line with the same budget, with each edit shown and justified by its simulated projection; then runs it. |
| **Comparison** | Results card shows your line vs. the AI line: contract time, throughput, press/assembler utilization, spend, cost per drone. |

Same seed (20261220), same budget, same starter line for both — the benchmark
is deterministic and reproducible.

## Verify headlessly

```bash
node tools/verify.mjs
```

Runs the simulation in Node with no browser: starter throughput, determinism,
AI plan + projected gains, placement/refund/repair validation, and contract
completion. Prints the numbers quoted above.

## Architecture

One authoritative simulation, rendering derived from it.

```
src/
├── sim/factory.js   deterministic core: 15 Hz fixed tick, seeded RNG,
│                    flow field (BFS to dock), backpressure, jams, metrics,
│                    validated place()/remove()/repair() edit API, cheap clone
├── sim/ai.js        simulation-driven planner (candidate edits → clone →
│                    fast-forward → best improving edit)
├── render/renderer.js  three.js low-poly factory floor (read-only)
├── ui/sfx.js        WebAudio synthesized sound (no assets)
├── ui/hud.js        translucent HUD: budget, contract, metrics, toolbar, results
└── main.js          modes, input, fixed-tick loop, AI run orchestration
tools/verify.mjs     headless Node checks (no browser, no deps)
vendor/              three.js r180 (inlined at build)
build.py             bundles everything into dist/factory-command.html
```

- The human and the AI edit the world through the same validated `place()`
  API; the AI's planner runs on clones, never on the live world.
- All animation (belt items, press ram, assembler arm, status lights, sparks)
  is derived from sim state — nothing is pre-baked.
- `window.FACTORY_DEBUG()` and `window.FACTORY_FAST` exist as test hooks
  (`FACTORY_FAST` fast-forwards sim time for automated checks).

## Assumptions & limitations (v1)

- One map, two machine types, one recipe chain (raw → frame → drone).
- The planner searches single-tile edits (place machine adjacent to a belt);
  it does not build new belt routes or remove tiles.
- Belt routing is a flow field — belts auto-orient toward the dock; there are
  no splitters/underground belts.
- Tuned for desktop; touch selects/places but there is no pinch-zoom.
- AI engineer is a deterministic optimizer, not an LLM — the file is fully
  offline and needs no API keys.

## Requirements to build

Python 3 (standard library) and Node 22+ (only for `tools/verify.mjs`).
No npm install, no Rust, no bundler.
