// Factory Command — game glue: modes, input, fixed-tick loop, AI run flow.
// One authoritative simulation per run. The AI Engineer edits the same world
// through the same validated place() API the human uses.
window.SCRAP = window.SCRAP || {};

(() => {
  const F = SCRAP.Factory, AI = SCRAP.AI, Render = SCRAP.Render, Hud = SCRAP.Hud, Sfx = SCRAP.Sfx;
  const SEED = 20261220;                       // fixed benchmark seed (same for both runs)

  const canvas = document.getElementById('gl');
  const view = Render.create(canvas);

  let mode = 'title';                          // title | build | ai
  let world = null;
  let tool = 'belt';
  let speed = 1, paused = false;
  let acc = 0, last = 0, fps = 0, fpsAcc = 0, fpsN = 0;
  let planner = null, aiNextStepAt = 0, aiPlanning = false;
  let aiRepair = new Map();                    // tile idx -> tick jam noticed
  let resultShown = false;
  let runResults = { build: null, ai: null };
  const keys = {};
  const lastMouse = { x: 0, y: 0, in: false };
  let painting = null;                         // {kind:'place'|'remove'} while dragging

  // --- run lifecycle -----------------------------------------------------------
  function startRun(m) {
    mode = m;
    world = F.createWorld(SEED);
    tool = 'belt';
    speed = m === 'ai' ? 1 : 1;
    paused = false;
    acc = 0; resultShown = false;
    planner = m === 'ai' ? AI.createPlanner(world) : null;
    aiPlanning = m === 'ai';
    aiNextStepAt = performance.now() + 700;
    aiRepair = new Map();
    view.resetCamera();
    document.getElementById('title').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    hud.results.classList.add('hidden');
    hud.hideToast();
    if (m === 'ai') hud.showToast('<b class="gold">AI ENGINEER</b> analysing the line — evaluating candidate edits on a clone of this simulation…', 0);
  }

  function toTitle() {
    mode = 'title';
    document.getElementById('title').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
    hud.results.classList.add('hidden');
    hud.hideToast();
  }

  function finishRun() {
    if (resultShown || !world) return;
    resultShown = true;
    runResults[mode] = { mode, metrics: F.metrics(world) };
    const other = mode === 'build' ? runResults.ai : runResults.build;
    setTimeout(() => hud.showResults(runResults[mode], other), 700);
  }

  function togglePause() { if (mode !== 'title') paused = !paused; }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      if (p && p.catch) p.catch(() => {});
    }
  }

  // --- human edits ---------------------------------------------------------------
  function tileAtClient(px, py) {
    const p = view.groundPoint(px, py);
    if (!p) return null;
    return view.worldToTile(p.x, p.z);
  }

  function applyToolAt(x, y) {
    if (!world || world.over) return;
    const t = world.tiles[F.idx(x, y)];
    if (t.m && t.m.jam > 0) { F.repair(world, x, y); return; }     // click repairs jams
    if (tool === 'sell') { F.remove(world, x, y); return; }
    const type = tool === 'belt' ? F.BELT : tool === 'press' ? F.PRESS : F.ASSEMBLER;
    if (t.type === type) return;
    const r = F.place(world, x, y, type);
    if (!r.ok && r.why === 'not enough budget') {
      hud.showToast(`<b class="bad">NOT ENOUGH BUDGET</b> — $${F.COSTS[type]} needed, $${Math.floor(world.money)} left`, 1600);
    } else if (!r.ok && r.why === 'tile occupied' && tool === 'belt') {
      F.remove(world, x, y);                                       // belt tool over a tile replaces it
    }
  }

  // --- input ------------------------------------------------------------------------
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    keys[k] = true;
    if (k === ' ') { togglePause(); ev.preventDefault(); }
    if (k === 'f' && mode !== 'title') toggleFullscreen();
    if (mode === 'build') {
      if (k === '1') tool = 'belt';
      if (k === '2') tool = 'press';
      if (k === '3') tool = 'assembler';
      if (k === '4') tool = 'sell';
    }
    if (k === 'escape') hud.closeHelp();
  });
  window.addEventListener('keyup', (ev) => { keys[ev.key.toLowerCase()] = false; });

  canvas.addEventListener('pointerdown', (ev) => {
    if (mode === 'title' || !world) return;
    if (ev.button === 2) {
      const t = tileAtClient(ev.clientX, ev.clientY);
      if (t) { F.remove(world, t[0], t[1]); painting = { kind: 'remove' }; }
      return;
    }
    if (ev.button !== 0) return;
    const t = tileAtClient(ev.clientX, ev.clientY);
    if (!t) return;
    const tile = world.tiles[F.idx(t[0], t[1])];
    if (tile.m && tile.m.jam > 0) { F.repair(world, t[0], t[1]); return; }
    if (mode !== 'build') return;                                   // AI run: spectate only
    applyToolAt(t[0], t[1]);
    painting = { kind: tool === 'sell' ? 'remove' : 'place' };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    lastMouse.x = ev.clientX - r.left; lastMouse.y = ev.clientY - r.top; lastMouse.in = true;
    if (painting && mode === 'build' && world) {
      const t = tileAtClient(ev.clientX, ev.clientY);
      if (t) {
        if (painting.kind === 'remove') F.remove(world, t[0], t[1]);
        else applyToolAt(t[0], t[1]);
      }
    }
  });
  const endPaint = () => { painting = null; };
  canvas.addEventListener('pointerup', endPaint);
  canvas.addEventListener('pointercancel', endPaint);
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  canvas.addEventListener('wheel', (ev) => {
    view.updateCamera(0, 0, 0, 0, 0, ev.deltaY > 0 ? 0.09 : -0.09);
    ev.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerleave', () => { lastMouse.in = false; });

  // --- HUD wiring ---------------------------------------------------------------------
  const hud = Hud.create(document.getElementById('hud'), {
    speed: (s) => { speed = s; },
    pause: () => togglePause(),
    reset: () => startRun(mode === 'title' ? 'build' : mode),
    fullscreen: () => toggleFullscreen(),
    help: () => hud.modal.classList.toggle('hidden'),
    tool: (k) => { if (mode === 'build') tool = k; },
    mute: () => Sfx.toggleMute(),
    aiRun: () => startRun('ai'),
    secondary: () => startRun(mode === 'ai' ? 'build' : 'ai'),
    toTitle,
  });

  document.getElementById('btn-build').onclick = () => startRun('build');
  document.getElementById('btn-ai').onclick = () => startRun('ai');
  document.getElementById('btn-help').onclick = () => hud.modal.classList.remove('hidden');

  // --- AI run orchestration -----------------------------------------------------------
  function aiPlanningStep() {
    const r = planner.step();
    if (r.edit) {
      const res = F.place(world, r.edit.x, r.edit.y, r.edit.type);
      if (res.ok) {
        const name = r.edit.type === F.PRESS ? 'PRESS' : 'ASSEMBLER';
        hud.showToast(
          `<b class="gold">AI EDIT</b> ${name} @ (${r.edit.x},${r.edit.y}) · projected ${r.baseline} → <b>${r.projected}</b> drones / ${AI.EVAL_SECONDS}s · budget left $${Math.floor(world.money)}`, 0);
        Sfx.build();
      }
      aiNextStepAt = performance.now() + 1100;
    } else {
      aiPlanning = false;
      hud.showToast('<b class="gold">AI ENGINEER</b> plan complete — running the optimized line', 2600);
      speed = 4;
      aiNextStepAt = 0;
    }
  }

  function aiTickRepairs() {
    // the AI engineer auto-repairs jams after a short delay
    for (let i = 0; i < F.W * F.H; i++) {
      const m = world.tiles[i].m;
      if (!m) continue;
      if (m.jam > 0) {
        if (!aiRepair.has(i)) aiRepair.set(i, world.tick);
        else if (world.tick - aiRepair.get(i) >= F.AI_REPAIR_TIME * F.TICK_HZ) {
          F.repair(world, i % F.W, (i / F.W) | 0);
          aiRepair.delete(i);
        }
      } else aiRepair.delete(i);
    }
  }

  // --- camera input -----------------------------------------------------------------------
  const EDGE = 14;
  function stepInput(dt) {
    let f = 0, s = 0;
    if (keys['w'] || keys['arrowup']) f += 1;
    if (keys['s'] || keys['arrowdown']) f -= 1;
    if (keys['a'] || keys['arrowleft']) s -= 1;
    if (keys['d'] || keys['arrowright']) s += 1;
    const r = canvas.getBoundingClientRect();
    if (lastMouse.in) {
      if (lastMouse.x < EDGE) s -= 1;
      if (lastMouse.x > r.width - EDGE) s += 1;
      if (lastMouse.y < EDGE) f += 1;
      if (lastMouse.y > r.height - EDGE) f -= 1;
    }
    const [dx, dz] = view.panVector(f, s);
    view.updateCamera(dt, dx, dz, 0, 0, 0);
    if (keys['q']) view.updateCamera(0, 0, 0, 1.6 * dt, 0, 0);
    if (keys['e']) view.updateCamera(0, 0, 0, -1.6 * dt, 0, 0);
  }

  // --- main loop ------------------------------------------------------------------------------
  let frameEvents = [];
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min((t - last) / 1000, 0.1);
    last = t;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }

    if (mode !== 'title' && world) {
      stepInput(dt);

      // AI planning steps (async so the page stays responsive)
      if (mode === 'ai' && aiPlanning && !world.over && t >= aiNextStepAt) {
        try { aiPlanningStep(); } catch (err) { aiPlanning = false; console.error(err); }
      }

      if (!paused && !world.over) {
        acc += dt * (window.FACTORY_FAST ? 500 : speed);   // FACTORY_FAST: test-only fast-forward
        let guard = window.FACTORY_FAST ? 4000 : 10;
        while (acc >= F.DT && guard-- > 0 && !world.over) {
          acc -= F.DT;
          if (mode === 'ai') aiTickRepairs();
          F.tick(world);
          for (const ev of world.events) frameEvents.push(ev);
          if (world.contractTime >= 0 && !resultShown) { world.over = true; break; }
        }
      }

      // audio + toasts for events
      for (const ev of frameEvents) {
        if (ev.t === 'build') Sfx.build();
        else if (ev.t === 'sell') Sfx.sell();
        else if (ev.t === 'ship') Sfx.ship();
        else if (ev.t === 'jam') { Sfx.alarm(); if (mode === 'build') hud.showToast(`<b class="bad">JAM</b> — machine at (${ev.x},${ev.y}) stopped. Click it to repair.`, 2400); }
        else if (ev.t === 'repair') Sfx.repair();
        else if (ev.t === 'contract') Sfx.contract();
      }

      view.frame(world, dt, frameEvents);
      frameEvents = [];
      hud.update(world, mode, fps, tool);
      if (world.over && !resultShown) finishRun();
    } else {
      if (!titleWorld) titleWorld = F.createWorld(SEED);
      view.frame(titleWorld, dt, null);
    }
  }
  let titleWorld = null;

  // test hook
  window.FACTORY_DEBUG = () => ({
    mode, tool, speed, paused, tick: world?.tick ?? 0, money: world?.money ?? 0,
    shipped: world?.shipped ?? 0, over: world?.over ?? false,
    planning: aiPlanning, resultShown,
    metrics: world ? F.metrics(world) : null,
    edits: world ? world.edits.length : 0,
    editLog: world ? world.edits.map((e) => e.slice()) : [],
  });
  // test helper: screen position (CSS px) of a tile center
  window.FACTORY_TILE_AT = (x, y) => {
    const [wx, wz] = Render.tileToWorld(x, y);
    const v = new THREE.Vector3(wx, 0.4, wz).project(view.camera);
    const r = canvas.getBoundingClientRect();
    return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height];
  };

  requestAnimationFrame((t) => { last = t; loop(t); });
})();
