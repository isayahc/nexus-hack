// Scrapline — bot commanders.
// A commander sees a bounded observation and returns bounded actions
// (<= MAX_ACTIONS per decision). Same command API the human uses, so
// spectate/takeover is just a swap of who feeds the command queue.
window.SCRAP = window.SCRAP || {};

SCRAP.AI = (() => {
  const { CORE, MINER, STRIKER, TICK_HZ } = SCRAP.Sim;
  const DECIDE_EVERY = TICK_HZ;      // decide once per second
  const MAX_ACTIONS = 6;
  const TARGET_MINERS = 5;
  const ATTACK_WAVE = 4;

  // personality: aggression shifts army threshold & target miners
  function makeCommander(team, aggression) {
    return { team, aggression, wave: null, decideTick: team * 10 }; // stagger decisions
  }

  function observe(world, team) {
    const my = { core: null, miners: [], strikers: [] };
    const enemyCore = [];
    const threats = [];
    for (const e of world.entities.values()) {
      if (e.dead) continue;
      if (e.team === team) {
        if (e.type === CORE) my.core = e;
        else if (e.type === MINER) my.miners.push(e);
        else if (e.type === STRIKER) my.strikers.push(e);
      } else if (e.team !== 2) {
        if (e.type === CORE) enemyCore.push(e);
        else threats.push(e);
      }
    }
    return { my, enemyCore: enemyCore[0] || null, threats, scrap: world.scrap[team] };
  }

  // Returns array of commands (possibly empty).
  function decide(world, commander) {
    const obs = observe(world, commander.team);
    const cmds = [];
    const { my } = obs;

    // economy: keep miners up
    if (my.core && my.miners.length < TARGET_MINERS && obs.scrap >= 30) {
      cmds.push({ kind: 'build', team: commander.team, unit: MINER });
    }
    // army: keep stacking strikers while miners are up; banking scrap
    const idle = my.strikers.filter((s) => !s.targetId);
    if (my.core && my.miners.length >= TARGET_MINERS && obs.scrap >= 50 &&
        my.strikers.length < ATTACK_WAVE + 4 + commander.aggression * 2) {
      cmds.push({ kind: 'build', team: commander.team, unit: STRIKER });
    }

    // defense: enemies near our core pull the whole idle army home
    let defending = false;
    if (my.core) {
      for (const t of obs.threats) {
        if (dist2(t, my.core) < 18 * 18) {
          if (idle.length) cmds.push({ kind: 'move', ids: idle.map((s) => s.id), x: t.x, z: t.z });
          defending = true;
          break;
        }
      }
    }

    // offense: launch a wave when the army is big enough
    if (!defending && my.core && idle.length >= ATTACK_WAVE + commander.aggression && obs.enemyCore) {
      commander.wave = obs.enemyCore.id;
      for (const s of idle) {
        s.tx = obs.enemyCore.x; s.tz = obs.enemyCore.z;
      }
      // attack-move: reuse 'move' — strikers auto-acquire en route (sim rule)
      cmds.push({ kind: 'move', ids: idle.map((s) => s.id), x: obs.enemyCore.x, z: obs.enemyCore.z });
    }

    return cmds.slice(0, MAX_ACTIONS);
  }

  function dist2(a, b) {
    const dx = a.x - b.x, dz = a.z - b.z;
    return dx * dx + dz * dz;
  }

  // Per-tick driver. Returns [] on non-decision ticks.
  function tick(world, commander) {
    if (world.over >= 0) return [];
    if (world.tick < commander.decideTick) return [];
    commander.decideTick = world.tick + DECIDE_EVERY;
    return decide(world, commander);
  }

  return { makeCommander, tick, observe };
})();
