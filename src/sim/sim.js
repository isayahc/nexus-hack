// Scrapline — deterministic simulation core.
// No rendering, no DOM, no Math trig (IEEE-754 arithmetic + sqrt only,
// so runs are reproducible across engines). Fixed tick, seeded RNG.
window.SCRAP = window.SCRAP || {};

SCRAP.Sim = (() => {
  const TICK_HZ = 20;
  const DT = 1 / TICK_HZ;

  const CORE = 0, MINER = 1, STRIKER = 2, NODE = 3;

  const STATS = {
    [CORE]:    { hp: 800,   radius: 2.6,  speed: 0 },
    [MINER]:   { hp: 60,   radius: 0.55, speed: 4.6,  cost: 30, build: 2.4 },
    [STRIKER]: { hp: 110,  radius: 0.7,  speed: 3.8,  cost: 50, build: 3.8 },
    [NODE]:    { hp: 1,    radius: 1.6,  speed: 0 },
  };

  const MINE_RATE = 6;      // scrap/sec while on a node
  const CARRY_CAP = 10;
  const STRIKER_DPS = 14;
  const STRIKER_RANGE = 1.8;
  const AGGRO_RANGE = 7.0;
  const BUILD_RANGE = 2.0;  // for attackers vs core

  // --- deterministic RNG (mulberry32) -------------------------------------
  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dist(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function spawn(world, type, team, x, z, extra) {
    const s = STATS[type];
    const e = {
      id: world.nextId++,
      type, team,
      x, z,
      px: x, pz: z,            // position at previous tick (render interpolation)
      hp: s.hp, maxHp: s.hp,
      radius: s.radius,
      tx: null, tz: null,      // move target
      targetId: 0,             // attack target entity id
      cooldown: 0,             // striker attack cooldown (seconds)
      carry: 0,                // miners
      node: 0,                 // miner's assigned scrap node id
      buildQueue: 0,           // core: units pending
      buildProgress: 0,        // 0..1 on the unit being built
      buildKind: MINER,
      dead: false,
      ...extra,
    };
    world.entities.set(e.id, e);
    world.spawned.push(e);
    return e;
  }

  function createWorld(seed) {
    const world = {
      tick: 0,
      seed: seed >>> 0,
      rng: makeRng(seed),
      nextId: 1,
      entities: new Map(),
      scrap: [150, 150],       // team 0 = cyan (west), team 1 = red (east)
      over: -1,                // tick the game ended; -1 while live
      winner: -1,
      spawned: [],             // per-tick spawn list for the renderer
      events: [],              // per-tick gameplay events (for FX / AI cues)
    };

    spawn(world, CORE, 0, -36, 0);
    spawn(world, CORE, 1, 36, 0);

    // Scrap fields: contested middle + flanks. Deterministic layout, no rng.
    const fields = [[0, -18], [0, 0], [0, 18], [-20, -26], [-20, 26], [20, -26], [20, 26]];
    for (const [x, z] of fields) spawn(world, NODE, 2, x, z, { scrapLeft: 420 });

    return world;
  }

  // --- commands ------------------------------------------------------------
  // Command = {kind:'move'|'attack', ids:[entityId], x, z, targetId}
  //           {kind:'build', team, unit:MINER|STRIKER}
  // The commander (human or bot) produces commands; the sim validates + applies.
  function applyCommand(world, team, cmd, record) {
    if (world.over >= 0) return;
    if (cmd.kind === 'build') {
      const s = STATS[cmd.unit];
      if (!s || cmd.unit === CORE || cmd.unit === NODE) return;
      if (world.scrap[team] < s.cost) return;
      const core = findCore(world, team);
      if (!core || core.buildQueue >= 5) return;
      world.scrap[team] -= s.cost;
      core.buildQueue += 1;
      if (!core.buildKindPending) core.buildKindPending = [];
      core.buildKindPending.push(cmd.unit);
      record && record();
    } else if (cmd.kind === 'move' || cmd.kind === 'attack') {
      for (const id of cmd.ids) {
        const e = world.entities.get(id);
        if (!e || e.team !== team || e.type === CORE || e.type === NODE) continue;
        if (cmd.kind === 'attack' && cmd.targetId) {
          e.targetId = cmd.targetId;
          const t = world.entities.get(cmd.targetId);
          if (t) { e.tx = t.x; e.tz = t.z; }
        } else {
          e.tx = cmd.x; e.tz = cmd.z; e.targetId = 0; e.node = 0;
        }
        record && record();
      }
    }
  }

  function findCore(world, team) {
    for (const e of world.entities.values())
      if (e.type === CORE && e.team === team) return e;
    return null;
  }

  // --- per-tick systems -----------------------------------------------------
  function systemProduction(world) {
    for (const e of world.entities.values()) {
      if (e.type !== CORE || e.buildQueue === 0) continue;
      const kind = e.buildKindPending ? e.buildKindPending[0] : MINER;
      const s = STATS[kind];
      e.buildProgress += DT / s.build;
      e.buildKind = kind;
      if (e.buildProgress >= 1) {
        e.buildProgress = 0; e.buildQueue -= 1;
        if (e.buildKindPending) e.buildKindPending.shift();
        const a = world.rng() * Math.PI * 2;
        const r = s.radius + 2.2 + world.rng() * 1.2;
        spawn(world, kind, e.team, e.x + Math.cos(a) * r, e.z + Math.sin(a) * r);
        world.events.push({ t: 'spawn', x: e.x, z: e.z, kind, team: e.team });
      }
    }
  }

  function systemMining(world) {
    for (const e of world.entities.values()) {
      if (e.dead || e.type !== MINER) continue;

      if (e.carry >= CARRY_CAP) {                       // haul to core
        const core = findCore(world, e.team);
        if (!core) continue;
        if (dist(e.x, e.z, core.x, core.z) < core.radius + 1.2) {
          world.scrap[e.team] += e.carry;
          e.carry = 0;
          world.events.push({ t: 'deposit', x: e.x, z: e.z });
        } else { e.tx = core.x; e.tz = core.z; }
        continue;
      }

      let node = world.entities.get(e.node);
      if (!node || node.scrapLeft <= 0) {
        node = nearestNode(world, e.x, e.z);
        e.node = node ? node.id : 0;
      }
      if (!node) { e.tx = null; continue; }

      if (dist(e.x, e.z, node.x, node.z) < node.radius + 0.8) {
        e.tx = null;
        const take = Math.min(MINE_RATE * DT, node.scrapLeft, CARRY_CAP - e.carry);
        node.scrapLeft -= take; e.carry += take;
        if (node.scrapLeft <= 0) { node.dead = true; world.events.push({ t: 'nodeGone', id: node.id }); }
      } else { e.tx = node.x; e.tz = node.z; }
    }
  }

  function nearestNode(world, x, z) {
    let best = null, bestD = 1e9;
    for (const n of world.entities.values()) {
      if (n.type !== NODE || n.dead || n.scrapLeft <= 0) continue;
      const d = dist(x, z, n.x, n.z);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function systemCombat(world) {
    for (const e of world.entities.values()) {
      if (e.dead || e.type !== STRIKER) continue;

      // re-acquire the nearest enemy every tick — never chase a specific
      // unit past a closer one (prevents cyclic chase standoffs)
      let target = null;
      let bestD = AGGRO_RANGE;
      for (const o of world.entities.values()) {
        if (o.dead || o.team === e.team || (o.type !== STRIKER && o.type !== CORE && o.type !== MINER)) continue;
        const d = dist(e.x, e.z, o.x, o.z);
        if (d < bestD) { bestD = d; target = o; }
      }
      e.targetId = target ? target.id : 0;

      if (target) {
        const reach = (target.type === CORE ? target.radius : 0) + STRIKER_RANGE + e.radius;
        const d = dist(e.x, e.z, target.x, target.z);
        if (d <= reach) {
          e.tx = null;
          if (e.cooldown <= 0) {
            e.cooldown = 1.0;
            const dmg = STRIKER_DPS;
            target.hp -= dmg;
            world.events.push({ t: 'hit', x: target.x, z: target.z, x2: e.x, z2: e.z, team: e.team });
            if (target.hp <= 0 && !target.dead) {
              target.dead = true;
              world.events.push({ t: 'death', x: target.x, z: target.z, type: target.type, team: target.team });
              if (target.type === CORE) { world.over = world.tick; world.winner = 1 - target.team; }
            }
          }
        } else { e.tx = target.x; e.tz = target.z; }
      }

      if (e.cooldown > 0) e.cooldown -= DT;
    }
  }

  function systemMovement(world) {
    for (const e of world.entities.values()) {
      if (e.dead || e.type === CORE || e.type === NODE) continue;
      e.px = e.x; e.pz = e.z;
      if (e.tx !== null) {
        const s = STATS[e.type].speed;
        const d = dist(e.x, e.z, e.tx, e.tz);
        if (d < 0.15) { e.tx = null; }
        else {
          const step = Math.min(s * DT, d);
          e.x += ((e.tx - e.x) / d) * step;
          e.z += ((e.tz - e.z) / d) * step;
        }
      }
    }
    // pairwise separation (O(n^2), fine at v1 scale)
    const movers = [];
    for (const e of world.entities.values())
      if (!e.dead && (e.type === MINER || e.type === STRIKER)) movers.push(e);
    for (let i = 0; i < movers.length; i++) {
      for (let j = i + 1; j < movers.length; j++) {
        const a = movers[i], b = movers[j];
        const min = a.radius + b.radius;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && d2 > 1e-6) {
          const d = Math.sqrt(d2), push = (min - d) / 2;
          const ux = dx / d, uz = dz / d;
          a.x -= ux * push; a.z -= uz * push;
          b.x += ux * push; b.z += uz * push;
        }
      }
    }
  }

  function systemCleanup(world) {
    for (const [id, e] of world.entities)
      if (e.dead && e.type !== CORE) world.entities.delete(id);
  }

  // Advance one fixed tick. `commands` = array of {team, cmd}.
  let tickCount = 0;
  function tick(world, commands) {
    if (world.over >= 0) return;
    tickCount++;
    world.spawned = [];
    world.events = [];
    for (const { team, cmd } of commands) applyCommand(world, team, cmd, null);
    systemProduction(world);
    systemMining(world);
    systemCombat(world);
    systemMovement(world);
    systemCleanup(world);

    // dev: NaN tripwire — records the first entity whose state goes NaN
    if (!world._nan) {
      for (const e of world.entities.values()) {
        const bad = [e.x, e.z, e.tx, e.tz, e.px, e.pz, e.hp]
          .some((v) => v !== null && v !== undefined && Number.isNaN(v));
        if (bad) {
          world._nan = {
            tick: world.tick, id: e.id, type: e.type, team: e.team,
            x: e.x, z: e.z, px: e.px, pz: e.pz, tx: e.tx, tz: e.tz,
            targetId: e.targetId, node: e.node, carry: e.carry,
          };
          break;
        }
      }
    }

    world.tick += 1;
  }

  return {
    TICK_HZ, DT, CORE, MINER, STRIKER, NODE, STATS,
    createWorld, tick, applyCommand, findCore,
    get _tickCount() { return tickCount; },
  };
})();
