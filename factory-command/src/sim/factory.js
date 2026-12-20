// Factory Command — deterministic factory simulation core.
// No rendering, no DOM. Fixed 15 Hz tick, seeded RNG (jams), IEEE-754
// arithmetic only — identical edit streams reproduce identical runs.
// Works in the browser and in Node (tools/verify.mjs) for headless tests.
const __root = typeof window !== 'undefined' ? window : globalThis;
__root.SCRAP = __root.SCRAP || {};

SCRAP.Factory = (() => {
  const TICK_HZ = 15, DT = 1 / TICK_HZ;
  const W = 26, H = 15;

  const EMPTY = 0, BELT = 1, PRESS = 2, ASSEMBLER = 3, SOURCE = 4, SINK = 5;
  const RAW = 0, FRAME = 1, DRONE = 2;

  const COSTS = { [BELT]: 5, [PRESS]: 80, [ASSEMBLER]: 120 };
  const SELL_REFUND = 0.5;
  const START_BUDGET = 520;
  const CONTRACT = 60;        // drones to ship
  const TIME_LIMIT = 300;     // seconds

  const PRESS_TIME = 2.5;     // s per RAW -> FRAME
  const ASSEMBLER_TIME = 3.5; // s per 2 FRAME -> DRONE
  const ASSEMBLER_NEEDS = 2;
  const BELT_SPEED = 2.0;     // tiles/s
  const SOURCE_PERIOD = 1.0;  // s per RAW emitted
  const PULL_PROG = 0.45;     // machines grab belt items past this point
  const JAM_CHANCE = 0.0008;  // per machine per tick (~0.012/s)
  const JAM_TIME = 4.0;       // s
  const AI_REPAIR_TIME = 1.5; // s for the AI engineer to fix a jam

  const SRC_X = 1, SRC_Y = 7;
  const SINK_X = 24, SINK_Y = 7;

  // 4-neighborhood in fixed deterministic order (E, S, W, N)
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];

  function idx(x, y) { return y * W + x; }
  function inBounds(x, y) { return x >= 0 && y >= 0 && x < W && y < H; }

  // --- seeded RNG (mulberry32) kept in world state for cheap cloning --------
  function nextRng(world) {
    let a = world.rngState | 0;
    a = (a + 0x6D2B79F5) | 0;
    world.rngState = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function blankTile() { return { type: EMPTY, dir: -1, item: null, m: null }; }

  function makeMachine(kind) {
    return {
      kind,
      in: 0, out: 0, prog: 0,
      state: 'idle',            // idle | work | blocked | jam
      jam: 0,
      workTicks: 0, runTicks: 0,
    };
  }

  // --- world creation ---------------------------------------------------------
  function createWorld(seed, opts) {
    opts = opts || {};
    const world = {
      tick: 0,
      seed: seed >>> 0,
      rngState: seed >>> 0,
      money: START_BUDGET,
      spent: 0,
      shipped: 0,
      contractTime: -1,
      srcTimer: 0,
      over: false,                // time limit reached (or stopped)
      tiles: new Array(W * H),
      beltOrder: [],              // belt indices sorted by flow distance (asc)
      flowDirty: true,
      events: [],                 // per-tick event list for renderer / SFX
      edits: [],                  // [tick, op, x, y, type] — replay stream
      jams: 0, repairs: 0,
      shipTicks: [],              // sim ticks at which drones shipped
      stats: { press: { work: 0, run: 0 }, assembler: { work: 0, run: 0 } },
    };
    for (let i = 0; i < W * H; i++) world.tiles[i] = blankTile();
    world.tiles[idx(SRC_X, SRC_Y)].type = SOURCE;
    world.tiles[idx(SINK_X, SINK_Y)].type = SINK;

    if (opts.starter !== false) {
      buildStarter(world);
      // the starter line is part of the spend — the budget is what's left
      let cost = 0;
      for (const t of world.tiles) if (COSTS[t.type]) cost += COSTS[t.type];
      world.spent = cost;
      world.money = START_BUDGET - cost;
    }
    recomputeFlow(world);
    return world;
  }

  // Starter line: source -> belt run -> sink, one press and one assembler
  // tapping the line from above. Deliberately leaves budget to optimize.
  function buildStarter(world) {
    for (let x = SRC_X + 1; x < SINK_X; x++) placeFree(world, x, SRC_Y, BELT);
    placeFree(world, 7, 6, PRESS);
    placeFree(world, 13, 6, ASSEMBLER);
  }

  function placeFree(world, x, y, type) {
    const t = world.tiles[idx(x, y)];
    t.type = type;
    t.item = null;
    t.m = (type === PRESS || type === ASSEMBLER) ? makeMachine(type) : null;
    world.flowDirty = true;
  }

  // --- flow field: belts point to the adjacent belt/sink one step closer ---
  function recomputeFlow(world) {
    const n = W * H;
    const dist = new Int16Array(n).fill(-1);
    const q = [];
    // belts adjacent to the sink are distance 0
    for (let d = 0; d < 4; d++) {
      const x = SINK_X + DX[d], y = SINK_Y + DY[d];
      if (!inBounds(x, y)) continue;
      const i = idx(x, y);
      if (world.tiles[i].type === BELT && dist[i] < 0) { dist[i] = 0; q.push(i); }
    }
    let head = 0;
    while (head < q.length) {
      const i = q[head++];
      const x = i % W, y = (i / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny);
        if (world.tiles[j].type === BELT && dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
      }
    }
    for (let i = 0; i < n; i++) {
      const t = world.tiles[i];
      if (t.type !== BELT) { t.dir = -1; continue; }
      if (dist[i] < 0) { t.dir = -1; continue; }       // not connected to sink
      const x = i % W, y = (i / W) | 0;
      let dir = -1;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!inBounds(nx, ny)) continue;
        const j = idx(nx, ny);
        const nt = world.tiles[j];
        if (nt.type === SINK) { dir = d; break; }
        if (nt.type === BELT && dist[j] === dist[i] - 1) { dir = d; break; }
      }
      t.dir = dir;
    }
    world._dist = dist;
    const order = [];
    for (let i = 0; i < n; i++) if (world.tiles[i].type === BELT && dist[i] >= 0) order.push(i);
    order.sort((a, b) => dist[a] - dist[b] || a - b);
    world.beltOrder = order;
    world.flowDirty = false;
  }

  // --- edit API (validated, budgeted, recorded) ------------------------------
  function place(world, x, y, type, record) {
    if (!inBounds(x, y)) return { ok: false, why: 'out of bounds' };
    const cost = COSTS[type];
    if (cost === undefined) return { ok: false, why: 'not buildable' };
    const t = world.tiles[idx(x, y)];
    if (t.type !== EMPTY) return { ok: false, why: 'tile occupied' };
    if (world.money < cost) return { ok: false, why: 'not enough budget' };
    world.money -= cost;
    world.spent += cost;
    placeFree(world, x, y, type);
    if (record !== false) world.edits.push([world.tick, 'place', x, y, type]);
    world.events.push({ t: 'build', x, y, type });
    return { ok: true };
  }

  function remove(world, x, y, record) {
    if (!inBounds(x, y)) return { ok: false };
    const t = world.tiles[idx(x, y)];
    if (t.type === EMPTY || t.type === SOURCE || t.type === SINK) return { ok: false };
    const refund = Math.floor(COSTS[t.type] * SELL_REFUND);
    world.money += refund;
    world.spent -= Math.floor(COSTS[t.type] * SELL_REFUND); // net spend
    world.tiles[idx(x, y)] = blankTile();
    world.flowDirty = true;
    if (record !== false) world.edits.push([world.tick, 'remove', x, y, 0]);
    world.events.push({ t: 'sell', x, y });
    return { ok: true };
  }

  function repair(world, x, y) {
    if (!inBounds(x, y)) return false;
    const m = world.tiles[idx(x, y)].m;
    if (!m || m.jam <= 0) return false;
    m.jam = 0; m.state = 'idle';
    world.repairs++;
    world.events.push({ t: 'repair', x, y });
    return true;
  }

  // --- per-tick systems ---------------------------------------------------------
  function tickBelts(world) {
    // process closest-to-sink first so downstream vacates before upstream moves
    for (const i of world.beltOrder) {
      const t = world.tiles[i];
      const it = t.item;
      if (!it) continue;
      // backpressure: an item at a machine's pickup point is held for that
      // machine (even if its buffer is full or it is jammed) — nothing bypasses
      if (it.prog >= PULL_PROG) {
        const x = i % W, y = (i / W) | 0;
        let held = false;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (!inBounds(nx, ny)) continue;
          const nm = world.tiles[idx(nx, ny)].m;
          if (nm && accepts(nm, it.kind)) { held = true; break; }
        }
        if (held) continue;
      }
      if (t.dir < 0) { it.prog = 1; continue; }
      it.prog += BELT_SPEED * DT;
      if (it.prog < 1) continue;
      const x = i % W, y = (i / W) | 0;
      const nx = x + DX[t.dir], ny = y + DY[t.dir];
      if (!inBounds(nx, ny)) { it.prog = 1; continue; }
      const nt = world.tiles[idx(nx, ny)];
      if (nt.type === SINK) {
        if (it.kind === DRONE) {
          t.item = null;
          world.shipped++;
          world.shipTicks.push(world.tick);
          world.events.push({ t: 'ship', x: nx, y: ny });
          if (world.shipped === CONTRACT && world.contractTime < 0) {
            world.contractTime = world.tick * DT;
            world.events.push({ t: 'contract' });
          }
        } else it.prog = 1;
      } else if (nt.type === BELT && nt.item === null) {
        nt.item = it; it.prog -= 1; t.item = null;
      } else {
        it.prog = 1;                                    // blocked
      }
    }
  }

  function accepts(m, kind) {
    return m.kind === PRESS ? kind === RAW : kind === FRAME;
  }
  function outKind(m) { return m.kind === PRESS ? FRAME : DRONE; }
  function needs(m) { return m.kind === PRESS ? 1 : ASSEMBLER_NEEDS; }
  function inCap(m) { return m.kind === PRESS ? 2 : 3; }
  function procTime(m) { return m.kind === PRESS ? PRESS_TIME : ASSEMBLER_TIME; }

  function tickMachine(world, i) {
    const t = world.tiles[i];
    const m = t.m;
    const x = i % W, y = (i / W) | 0;
    m.runTicks++;

    if (m.jam > 0) {
      m.jam -= DT;
      m.state = 'jam';
      if (m.jam <= 0) { m.jam = 0; m.state = 'idle'; }
      return;
    }
    // jam roll (seeded, deterministic)
    if (nextRng(world) < JAM_CHANCE) {
      m.jam = JAM_TIME;
      m.state = 'jam';
      world.jams++;
      world.events.push({ t: 'jam', x, y });
      return;
    }
    // pull input from adjacent belts
    if (m.in < inCap(m)) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!inBounds(nx, ny)) continue;
        const bt = world.tiles[idx(nx, ny)];
        if (bt.type !== BELT || !bt.item) continue;
        if (bt.item.prog >= PULL_PROG && accepts(m, bt.item.kind)) {
          m.in++; bt.item = null;
          world.events.push({ t: 'pull', x, y, d });
          if (m.in >= inCap(m)) break;
        }
      }
    }
    // process
    if (m.in >= needs(m) && m.out === 0) {
      m.state = 'work';
      m.workTicks++;
      m.prog += DT;
      if (m.prog >= procTime(m)) {
        m.prog = 0; m.in -= needs(m); m.out = 1;
        world.events.push({ t: 'made', x, y, kind: outKind(m) });
      }
    } else if (m.out > 0) {
      m.state = 'blocked';
    } else {
      m.state = 'idle';
    }
    // push output to first empty adjacent belt
    if (m.out > 0) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!inBounds(nx, ny)) continue;
        const bt = world.tiles[idx(nx, ny)];
        if (bt.type === BELT && bt.item === null && bt.dir >= 0) {
          bt.item = { kind: outKind(m), prog: 0 };
          m.out = 0;
          break;
        }
      }
    }
  }

  function tickSource(world) {
    const t = world.tiles[idx(SRC_X, SRC_Y)];
    world.srcTimer += DT;
    if (world.srcTimer < SOURCE_PERIOD) return;
    for (let d = 0; d < 4; d++) {
      const nx = SRC_X + DX[d], ny = SRC_Y + DY[d];
      if (!inBounds(nx, ny)) continue;
      const bt = world.tiles[idx(nx, ny)];
      if (bt.type === BELT && bt.item === null) {
        bt.item = { kind: RAW, prog: 0 };
        world.srcTimer = 0;
        world.events.push({ t: 'emit', x: nx, y: ny });
        return;
      }
    }
    world.srcTimer = SOURCE_PERIOD;                    // hold until belt frees
  }

  function tick(world) {
    if (world.over) return;
    world.events = [];
    if (world.flowDirty) recomputeFlow(world);
    tickSource(world);
    for (let i = 0; i < W * H; i++) {
      const t = world.tiles[i];
      if (t.type === PRESS || t.type === ASSEMBLER) tickMachine(world, i);
    }
    tickBelts(world);
    world.tick++;
    if (world.tick >= TIME_LIMIT * TICK_HZ) world.over = true;
  }

  // --- metrics -------------------------------------------------------------------
  function metrics(world) {
    const t = world.tick * DT;
    const rate = t > 0 ? world.shipped / t * 60 : 0;
    const util = (s) => s.run > 0 ? s.work / s.run : 0;
    const machines = { press: { work: 0, run: 0 }, assembler: { work: 0, run: 0 } };
    for (const tile of world.tiles) {
      if (!tile.m) continue;
      const k = tile.m.kind === PRESS ? 'press' : 'assembler';
      machines[k].work += tile.m.workTicks;
      machines[k].run += tile.m.runTicks;
    }
    return {
      time: t,
      shipped: world.shipped,
      contract: CONTRACT,
      timeLimit: TIME_LIMIT,
      done: world.contractTime >= 0,
      contractTime: world.contractTime,
      rate,
      pressUtil: util(machines.press),
      assemblerUtil: util(machines.assembler),
      util: (machines.press.work + machines.assembler.work) / Math.max(machines.press.run + machines.assembler.run, 1),
      spent: world.spent,
      money: world.money,
      costPerDrone: world.shipped > 0 ? world.spent / world.shipped : null,
      jams: world.jams,
    };
  }

  // --- cheap deep clone for AI evaluation / replay --------------------------------
  function clone(world) {
    const c = {
      tick: world.tick, seed: world.seed, rngState: world.rngState,
      money: world.money, spent: world.spent, shipped: world.shipped,
      contractTime: world.contractTime, srcTimer: world.srcTimer, over: world.over,
      tiles: new Array(W * H), beltOrder: world.beltOrder, flowDirty: world.flowDirty,
      events: [], edits: [], jams: world.jams, repairs: world.repairs,
      shipTicks: world.shipTicks.slice(),
      stats: { press: { ...world.stats.press }, assembler: { ...world.stats.assembler } },
    };
    for (let i = 0; i < W * H; i++) {
      const t = world.tiles[i];
      c.tiles[i] = {
        type: t.type, dir: t.dir,
        item: t.item ? { kind: t.item.kind, prog: t.item.prog } : null,
        m: t.m ? { ...t.m } : null,
      };
    }
    return c;
  }

  return {
    TICK_HZ, DT, W, H, EMPTY, BELT, PRESS, ASSEMBLER, SOURCE, SINK, RAW, FRAME, DRONE,
    COSTS, START_BUDGET, CONTRACT, TIME_LIMIT, PRESS_TIME, ASSEMBLER_TIME, ASSEMBLER_NEEDS,
    BELT_SPEED, SOURCE_PERIOD, JAM_TIME, AI_REPAIR_TIME, SRC_X, SRC_Y, SINK_X, SINK_Y,
    idx, inBounds, createWorld, place, remove, repair, tick, metrics, clone, recomputeFlow,
  };
})();
