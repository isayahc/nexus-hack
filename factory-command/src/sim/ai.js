// Factory Command — AI Engineer.
// A simulation-driven planner: it proposes candidate edits (place a machine
// on a tile adjacent to the conveyor network), evaluates each by fast-forwarding
// a clone of the real simulation, and commits the best improving edit within
// the same budget the human has. No hardcoded layouts — the plan is a product
// of the sim. Also handles jam auto-repair during its own runs.

SCRAP.AI = (() => {
  const F = SCRAP.Factory;
  const EVAL_SECONDS = 75;                 // horizon used to score a candidate edit
  const EVAL_TICKS = EVAL_SECONDS * F.TICK_HZ;
  const MAX_STEPS = 6;

  // Fast-forward a cloned world for `ticks` and return drones shipped.
  function simulate(world, ticks) {
    const c = F.clone(world);
    const end = c.tick + ticks;
    let guard = 0;
    while (c.tick < end && !c.over && guard++ < ticks + 5) F.tick(c);
    return { shipped: c.shipped, util: F.metrics(c).util, money: c.money };
  }

  // Candidate tiles: EMPTY tiles orthogonally adjacent to at least one BELT.
  function candidateTiles(world) {
    const seen = new Set();
    const out = [];
    for (let y = 0; y < F.H; y++) {
      for (let x = 0; x < F.W; x++) {
        if (world.tiles[F.idx(x, y)].type !== F.BELT) continue;
        for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (!F.inBounds(nx, ny)) continue;
          const i = F.idx(nx, ny);
          if (world.tiles[i].type !== F.EMPTY || seen.has(i)) continue;
          seen.add(i);
          out.push([nx, ny]);
        }
      }
    }
    return out;
  }

  // One planning step: evaluate every affordable candidate edit, return the
  // best improving one, or null when no edit improves the projected output.
  function propose(world) {
    const baseline = simulate(world, EVAL_TICKS);
    let best = null;
    for (const [x, y] of candidateTiles(world)) {
      for (const type of [F.PRESS, F.ASSEMBLER]) {
        if (world.money < F.COSTS[type]) continue;
        const c = F.clone(world);
        if (!F.place(c, x, y, type, false).ok) continue;
        const r = simulate(c, EVAL_TICKS);
        // improvement must clear a small threshold (1 drone) to be committed
        if (r.shipped >= baseline.shipped + 1 && (!best || r.shipped > best.shipped)) {
          best = { x, y, type, shipped: r.shipped, baseline: baseline.shipped };
        }
      }
    }
    return best;
  }

  // Planner object for UI-stepped execution (keeps the page responsive).
  function createPlanner(world) {
    let steps = 0;
    return {
      steps,
      // returns { edit: {x,y,type} | null, projected, baseline, done }
      step() {
        if (steps >= MAX_STEPS) return { edit: null, done: true };
        const p = propose(world);
        if (!p) return { edit: null, done: true };
        steps++;
        return { edit: { x: p.x, y: p.y, type: p.type }, projected: p.shipped, baseline: p.baseline, done: false };
      },
    };
  }

  return { propose, createPlanner, simulate, candidateTiles, EVAL_SECONDS };
})();
