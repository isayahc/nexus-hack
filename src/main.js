// Scrapline — game glue: modes, input, fixed-tick loop.
// One authoritative simulation state. AI commanders and the human feed the
// same command queue; spectate, takeover and replay only change who feeds it.
window.SCRAP = window.SCRAP || {};

(() => {
  const Sim = SCRAP.Sim, AI = SCRAP.AI, Replay = SCRAP.Replay, Render = SCRAP.Render, Hud = SCRAP.Hud;

  const canvas = document.getElementById('gl');
  const view = Render.create(canvas);

  // --- state -----------------------------------------------------------------
  let mode = 'title';            // title | play | spectate | replay
  let world = null;
  let rec = null;                // replay recorder
  let replay = null;             // indexed replay during playback
  let bots = [];
  let selection = new Set();
  let humanTakeover = false;     // in spectate: human drives team 0
  let paused = false, speed = 1;
  let acc = 0, last = 0, fps = 0, fpsAcc = 0, fpsN = 0, frames = 0, loopErr = null;
  let pendingCmds = [];          // human commands for the current tick
  const keys = {};
  let drag = null;               // {x0,y0,box:boolean}
  let camPan = [0, 0], camRot = 0;

  function startGame(m, seed, replayData) {
    mode = m;
    seed = seed >>> 0;
    replay = null;
    humanTakeover = false;
    paused = false;
    selection = new Set();
    pendingCmds = [];

    if (m === 'replay') {
      replay = Replay.index(replayData);
      seed = replayData.seed;
      rec = null;
    } else {
      rec = Replay.recorder(seed);
    }

    world = Sim.createWorld(seed);
    bots = [AI.makeCommander(0, 0), AI.makeCommander(1, 1)];
    view.focus(m === 'play' ? -36 : 0, 0);
    document.getElementById('title').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    acc = 0;
  }

  function toTitle() {
    mode = 'title';
    document.getElementById('title').classList.remove('hidden');
    document.getElementById('hud').classList.add('hidden');
  }

  // --- command plumbing --------------------------------------------------------
  function controlledTeam() {
    if (mode === 'play') return 0;
    if (mode === 'spectate' && humanTakeover) return 0;
    return -1;
  }

  function issue(cmd) {
    const team = controlledTeam();
    if (team < 0 || !world || world.over >= 0) return;
    pendingCmds.push({ team, cmd });
  }

  function collectTickCommands() {
    const out = [];
    if (mode === 'replay') {
      const t = replay.get(world.tick);
      if (t) out.push(...t);
    } else {
      for (const bot of bots) {
        // team 0 is bot-driven only in spectate (and only until takeover)
        if (bot.team === 0 && !(mode === 'spectate' && !humanTakeover)) continue;
        out.push(...AI.tick(world, bot).map((cmd) => ({ team: bot.team, cmd })));
      }
      out.push(...pendingCmds);
      pendingCmds = [];
    }
    // record + index playback identity
    for (const { team, cmd } of out)
      if (rec) Replay.record(rec, world.tick, team, cmd);
    return out;
  }

  // --- input -------------------------------------------------------------------
  const EDGE = 14;
  function stepInput(dt) {
    let f = 0, s = 0;
    if (keys['w']) f += 1; if (keys['s']) f -= 1;
    if (keys['a']) s -= 1; if (keys['d']) s += 1;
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

  const lastMouse = { x: 0, y: 0, in: false };

  window.addEventListener('keydown', (ev) => {
    keys[ev.key.toLowerCase()] = true;
    if (ev.key === ' ') { togglePause(); ev.preventDefault(); }
    if (mode === 'play' || (mode === 'spectate' && humanTakeover)) {
      if (ev.key.toLowerCase() === 'm') issue({ kind: 'build', unit: Sim.MINER });
      if (ev.key.toLowerCase() === 's' && !ev.ctrlKey) issue({ kind: 'build', unit: Sim.STRIKER });
    }
    if (ev.key === 'Escape') hud.closeHelp();
  });
  window.addEventListener('keyup', (ev) => { keys[ev.key.toLowerCase()] = false; });

  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {                       // two-finger: pan/zoom mode
      drag = null; drawDragBox(null);
      pinchStart = pinchState();
      return;
    }
    if (ev.pointerType === 'touch') return;          // touch: handled on move/up (tap)
    if (ev.button === 0) drag = { x0: ev.clientX, y0: ev.clientY, x1: ev.clientX, y1: ev.clientY, box: false };
    if (ev.button === 2) rightCommand(ev.clientX, ev.clientY);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect();
    lastMouse.x = ev.clientX - r.left; lastMouse.y = ev.clientY - r.top; lastMouse.in = true;
    if (pointers.has(ev.pointerId)) pointers.get(ev.pointerId).t = { x: ev.clientX, y: ev.clientY };
    if (pointers.size === 2 && pinchStart) {         // two-finger pan + pinch zoom
      const now = pinchState();
      const [dx, dz] = view.panVector((now.cy - pinchStart.cy) * 0.06, -(now.cx - pinchStart.cx) * 0.06);
      view.updateCamera(0, dx, dz, 0, 0, 0);
      view.updateCamera(0, 0, 0, 0, 0, pinchStart.d > 0 ? 1 - now.d / pinchStart.d : 0);
      pinchStart = now;
      return;
    }
    if (ev.pointerType === 'touch') return;
    if (drag) {
      drag.x1 = ev.clientX; drag.y1 = ev.clientY;
      if (Math.abs(drag.x1 - drag.x0) + Math.abs(drag.y1 - drag.y0) > 8) drag.box = true;
      drawDragBox(drag);
    }
  });
  canvas.addEventListener('pointerup', (ev) => {
    const touch = ev.pointerType === 'touch';
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinchStart = null;
    if (touch) {                                     // tap = select / command
      if (ev.button === 2 || controlledTeam() < 0) return;
      const id = view.pickAt(ev.clientX, ev.clientY, world.entities, (e) =>
        e.team === controlledTeam() && (e.type === Sim.MINER || e.type === Sim.STRIKER));
      if (id) { selection = new Set([id]); return; }
      const p = view.groundPoint(ev.clientX, ev.clientY);
      if (p && selection.size) {
        const targetId = view.pickAt(ev.clientX, ev.clientY, world.entities,
          (e) => e.team !== controlledTeam() && e.type !== Sim.NODE);
        issue(targetId ? { kind: 'attack', ids: [...selection], targetId }
                       : { kind: 'move', ids: [...selection], x: p.x, z: p.z });
      } else selection = new Set();
      return;
    }
    if (ev.button !== 0 || !drag) return;
    if (drag.box) {
      const ids = view.idsInRect(drag, world.entities, (e) =>
        controlledTeam() >= 0 && e.team === controlledTeam() && (e.type === Sim.MINER || e.type === Sim.STRIKER));
      selection = new Set(ids);
    } else {
      const id = view.pickAt(ev.clientX, ev.clientY, world.entities, (e) =>
        controlledTeam() >= 0 && e.team === controlledTeam() && (e.type === Sim.MINER || e.type === Sim.STRIKER));
      selection = id ? new Set([id]) : new Set();
    }
    drag = null; drawDragBox(null);
  });
  canvas.addEventListener('pointercancel', (ev) => { pointers.delete(ev.pointerId); pinchStart = null; });

  const pointers = new Map();
  let pinchStart = null;
  function pinchState() {
    const [a, b] = [...pointers.values()];
    return { cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
  canvas.addEventListener('wheel', (ev) => {
    view.updateCamera(0, 0, 0, 0, 0, ev.deltaY > 0 ? 0.09 : -0.09);
    ev.preventDefault();
  }, { passive: false });

  function rightCommand(px, py) {
    if (controlledTeam() < 0 || !selection.size) return;
    const p = view.groundPoint(px, py);
    if (!p) return;
    const ids = [...selection];
    const targetId = view.pickAt(px, py, world.entities, (e) => e.team !== controlledTeam() && e.type !== Sim.NODE);
    if (targetId) issue({ kind: 'attack', ids, targetId });
    else issue({ kind: 'move', ids, x: p.x, z: p.z });
  }

  const dragBox = document.getElementById('dragbox');
  function drawDragBox(d) {
    if (!d || !d.box) { dragBox.style.display = 'none'; return; }
    const r = canvas.getBoundingClientRect();
    dragBox.style.display = 'block';
    dragBox.style.left = Math.min(d.x0, d.x1) - r.left + 'px';
    dragBox.style.top = Math.min(d.y0, d.y1) - r.top + 'px';
    dragBox.style.width = Math.abs(d.x1 - d.x0) + 'px';
    dragBox.style.height = Math.abs(d.y1 - d.y0) + 'px';
  }

  // --- HUD api -------------------------------------------------------------------
  const hud = Hud.create(document.getElementById('hud'), {
    speed: (s) => { speed = s; },
    pause: () => togglePause(),
    reset: () => startGame(mode === 'replay' ? 'spectate' : mode, (Math.random() * 2 ** 31) | 0),
    fullscreen: () => document.documentElement.requestFullscreen?.(),
    help: () => hud.modal.classList.toggle('hidden'),
    build: (unit) => issue({ kind: 'build', unit }),
    mute: () => SCRAP.Sfx.toggleMute(),
    takeover: () => { humanTakeover = !humanTakeover; },
    saveReplay: () => {
      if (!rec) return;
      const blob = new Blob([Replay.serialize(rec)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'scrapline-' + world.seed + '.replay.json';
      a.click();
      URL.revokeObjectURL(a.href);
    },
    toTitle,
  });

  function togglePause() { if (mode !== 'title') paused = !paused; }

  // title buttons
  document.getElementById('btn-deploy').onclick = () => startGame('play', (Math.random() * 2 ** 31) | 0);
  document.getElementById('btn-ai').onclick = () => startGame('spectate', (Math.random() * 2 ** 31) | 0);
  document.getElementById('btn-replay').onclick = () => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try { startGame('replay', 0, Replay.deserialize(fr.result)); }
        catch (e) { alert('Could not read replay: ' + e.message); }
      };
      fr.readAsText(f);
    };
    inp.click();
  };
  document.getElementById('btn-help').onclick = () => hud.modal.classList.remove('hidden');

  // --- main loop -------------------------------------------------------------------
  function loop(t) {
    requestAnimationFrame(loop);
    frames++;
    const dt = Math.min((t - last) / 1000, 0.1); last = t;

    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }

    if (mode !== 'title' && world) {
      stepInput(dt);

      if (!paused && world.over < 0) {
        acc += dt * speed;
        let guard = 8;                                   // cap catch-up per frame
        while (acc >= Sim.DT && guard-- > 0 && world.over < 0) {
          acc -= Sim.DT;
          try {
            const cmds = collectTickCommands();
            Sim.tick(world, cmds);
          } catch (err) {
            loopErr = String(err && err.stack || err);
            break;
          }
        }
      }
      const alpha = paused ? 0 : Math.min(acc / Sim.DT, 1);
      view.frame(world, alpha, selection);
      hud.update(world, mode, fps, selection.size, humanTakeover);
    } else {
      view.frame(emptyWorld, 0, selection);
    }
  }

  const emptyWorld = { spawned: [], events: [], entities: new Map(), over: -1, scrap: [0, 0] };

  // test hook (OpenIndustries-style headless checks)
  window.SCRAP_DEBUG = () => ({
    mode, paused, speed,
    tick: world?.tick ?? 0,
    over: world?.over ?? -1,
    winner: world?.winner ?? -1,
    frames, acc, loopErr,
    scrap: world ? [...world.scrap] : [0, 0],
    entities: world ? [...world.entities.values()].filter((e) => !e.dead).map((e) => ({ id: e.id, t: e.type, team: e.team, hp: e.hp, tgt: e.targetId, cd: e.cooldown, tx: e.tx, x: e.x, z: e.z })) : [],
    commandsRecorded: rec ? rec.commands.length : 0,
    nan: world?._nan ?? null,
  });

  requestAnimationFrame((t) => { last = t; loop(t); });
})();
