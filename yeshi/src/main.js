// YÈSHÌ 夜市 — game glue: movement, missions, phrase cards, persistence.
// One authoritative game state; rendering derives from it.
window.SCRAP = window.SCRAP || {};

(() => {
  const D = SCRAP.Data, A = SCRAP.Audio, R = SCRAP.Render, UI = SCRAP.UI;
  const SAVE_KEY = 'yeshi.save.v1';
  const MISSION_COUNT = D.MISSIONS.length;

  const canvas = document.getElementById('gl');
  const view = R.create(canvas);
  let ui = null;

  const state = {
    mode: 'title',            // title | play (street) | explore (supermarket)
    scene: 'street',          // street | market
    player: { x: 0, z: 15.5, yaw: Math.PI, moving: false, target: null },
    done: [],                 // phrase ids served (in order)
    foundGrocery: [],         // supermarket word ids found
    streetPos: null,          // where the courier was in the street before visiting the store
    toneRight: 0, toneWrong: 0,
    startedAt: 0,
    pendingStation: null,     // walk-to-and-open
    zoom: 1,
    time: 0,
  };
  let nearStation = null;
  let nearGrocery = null;
  let resultsShown = false;
  let sceneChanged = false;
  const keys = {};

  // --- missions / progress ---------------------------------------------------------
  function activeMission() {
    return D.MISSIONS.find((m) => !state.done.includes(m.phrase)) || null;
  }
  function doneStations() {
    const s = new Set();
    for (const st of D.STATIONS) {
      const ms = D.MISSIONS.filter((m) => m.station === st.id);
      if (ms.length && ms.every((m) => state.done.includes(m.phrase))) s.add(st.id);
    }
    return s;
  }
  function stationPhrase(station) {
    // phrase to show at a station: active mission's phrase, else its first mission's phrase
    const act = activeMission();
    if (act && act.station === station.id) return { phrase: D.phraseById(act.phrase), review: false, mission: act };
    const ms = D.MISSIONS.filter((m) => m.station === station.id);
    const done = ms.find((m) => state.done.includes(m.phrase));
    if (done) return { phrase: D.phraseById(done.phrase), review: true, mission: done };
    return null;
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ done: state.done, foundGrocery: state.foundGrocery, toneRight: state.toneRight, toneWrong: state.toneWrong }));
    } catch (e) { /* private mode etc. */ }
  }
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (s && Array.isArray(s.done)) {
        state.done = s.done.filter((id) => D.phraseById(id));
        state.foundGrocery = Array.isArray(s.foundGrocery) ? s.foundGrocery.filter((id) => D.GROCERY.some((g) => g.id === id)) : [];
        state.toneRight = s.toneRight | 0;
        state.toneWrong = s.toneWrong | 0;
      }
    } catch (e) { /* ignore */ }
  }
  function resetProgress() {
    state.done = []; state.foundGrocery = []; state.toneRight = 0; state.toneWrong = 0;
    state.player.x = 0; state.player.z = 15.5; state.player.yaw = Math.PI; state.player.target = null;
    state.pendingStation = null; resultsShown = false;
    state.startedAt = Date.now();
    save();
  }

  // --- UI callbacks ---------------------------------------------------------------------
  const api = {
    start(fresh) {
      if (fresh) resetProgress();
      if (!state.startedAt) state.startedAt = Date.now();
      state.mode = 'play';
      resultsShown = false;
      ui.hideTitle(); ui.showHud();
      if (!fresh) {
        const act = activeMission();
        if (act) ui.toast(`<b class="gold">ORDER 1</b> — ${act.prompt}`, 3200);
      } else {
        ui.toast(`<b class="gold">THE EVENING BEGINS</b> — follow the gold marker to your first order`, 3200);
      }
    },
    help() { ui.helpWrap.classList.remove('hidden'); },
    mute() { return A.toggleMute(); },
    fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
    },
    phrasebook() {
      const learned = state.done.map((id) => D.phraseById(id)).filter(Boolean);
      const grocery = state.foundGrocery.map((id) => D.GROCERY.find((g) => g.id === id)).filter(Boolean);
      ui.showPhrasebook(learned, grocery);
    },
    explore() {
      // enter the supermarket (from the title screen or from the street)
      if (state.mode === 'play') state.streetPos = { x: state.player.x, z: state.player.z, yaw: state.player.yaw };
      if (state.mode === 'title') { ui.hideTitle(); ui.showHud(); }
      state.mode = 'explore';
      state.scene = 'market';
      state.player.x = 0; state.player.z = 12.4; state.player.yaw = Math.PI; state.player.target = null;
      state.pendingStation = null;
      sceneChanged = true;
      ui.toast('<b class="gold">SUPERMARKET</b> — click any product or sign to see the word and hear the tones', 3200);
    },
    toggleScene() {
      if (state.mode === 'explore') {
        // back to the night market street
        state.mode = 'play';
        state.scene = 'street';
        const sp = state.streetPos || { x: 0, z: 15.5, yaw: Math.PI };
        state.player.x = sp.x; state.player.z = sp.z; state.player.yaw = sp.yaw; state.player.target = null;
        state.streetPos = null;
        sceneChanged = true;
      } else if (state.mode === 'play') {
        api.explore();
      }
    },
    promptAction() {
      if (state.mode === 'explore') { if (nearGrocery) openGroceryCard(nearGrocery); return; }
      if (nearStation) openStation(nearStation);
    },
    toneResult(ok) { if (ok) state.toneRight++; else state.toneWrong++; save(); },
    orderComplete(phrase, station, review) {
      if (state.mode === 'explore') {
        // supermarket word: record as found, keep exploring
        if (!state.foundGrocery.includes(phrase.id)) { state.foundGrocery.push(phrase.id); save(); }
        A.correct();
        ui.toast(`<b class="good">WORD FOUND</b> — ${phrase.hanzi} ${D.pinyinOf(phrase)} · ${phrase.en}`, 2200);
        return;
      }
      if (!review) {
        if (!state.done.includes(phrase.id)) state.done.push(phrase.id);
        save();
        const sp = view.stationScreenPos(station.x, station.z, 1.5);
        view.burst(station.x, station.z, 0xffd27a);
        view.sparkle(station.x, station.z, 0xffd27a, 12);
        ui.toast(`<b class="good">ORDER SERVED</b> — ${phrase.hanzi} ${D.pinyinOf(phrase)} · ${phrase.en}`, 2600);
        A.fanfare();
        const act = activeMission();
        if (!act && !resultsShown) {
          resultsShown = true;
          const mins = Math.max(1, Math.round((Date.now() - state.startedAt) / 60000));
          setTimeout(() => ui.showResults({
            orders: state.done.length, total: MISSION_COUNT,
            toneRight: state.toneRight, toneWrong: state.toneWrong, time: mins,
          }), 950);
        } else if (act) {
          ui.toast(`<b class="gold">NEXT</b> — ${act.prompt}`, 3200);
        }
      } else {
        A.correct();
        ui.toast(`<b class="dim">REVIEWED</b> — ${phrase.hanzi} ${D.pinyinOf(phrase)} · ${phrase.en}`, 1600);
      }
    },
  };

  function openStation(station) {
    const info = stationPhrase(station);
    if (!info) return;
    const act = activeMission();
    const idx = act ? D.MISSIONS.indexOf(act) : MISSION_COUNT - 1;
    const label = info.review
      ? `REVIEW · ${station.label.toUpperCase()}`
      : `ORDER ${idx + 1} OF ${MISSION_COUNT} · ${station.label.toUpperCase()}`;
    A.ui();
    ui.openCard({ phrase: info.phrase, station, review: info.review, label });
  }

  function openGroceryCard(g) {
    A.ui();
    ui.openCard({
      phrase: g, station: null, review: true,
      label: `SUPERMARKET · ${g.en.toUpperCase()}`,
      backText: 'BACK TO THE STORE ›',
      practiceText: 'PRACTICE THIS WORD ›',
    });
  }

  ui = UI.create(document.getElementById('ui-root'), api);

  // --- input ---------------------------------------------------------------------------------
  window.addEventListener('keydown', (ev) => {
    const k = ev.key.toLowerCase();
    keys[k] = true;
    if (state.mode === 'title') return;
    if (k === 'e' && !ui.cardOpen()) {
      if (state.mode === 'explore' && nearGrocery) { openGroceryCard(nearGrocery); ev.preventDefault(); }
      else if (state.mode === 'play' && nearStation) { openStation(nearStation); ev.preventDefault(); }
    }
    if (k === 'escape') ui.closeAllModals();
  });
  window.addEventListener('keyup', (ev) => { keys[ev.key.toLowerCase()] = false; });

  canvas.addEventListener('pointerdown', (ev) => {
    if (state.mode === 'title' || ui.cardOpen()) return;
    if (!ui.pbWrap.classList.contains('hidden')) return;
    if (state.mode === 'explore') {
      // supermarket: click a product or sign -> open its word card directly
      for (const g of D.GROCERY) {
        const sp = view.stationScreenPos(g.x, g.z, g.signY);
        if (sp.behind) continue;
        const dx = ev.clientX - sp.x, dy = ev.clientY - sp.y;
        if (dx * dx + dy * dy < 52 * 52) { openGroceryCard(g); return; }
      }
      const gp = view.groundPoint(ev.clientX, ev.clientY);
      if (gp) {
        state.player.target = { x: clamp(gp.x, D.STORE.minX, D.STORE.maxX), z: clamp(gp.z, D.STORE.minZ, D.STORE.maxZ) };
      }
      return;
    }
    // tap near a station -> walk to it and open
    for (const st of D.STATIONS) {
      const sp = view.stationScreenPos(st.x, st.z, 2.2);
      if (sp.behind) continue;
      const dx = ev.clientX - sp.x, dy = ev.clientY - sp.y;
      if (dx * dx + dy * dy < 70 * 70) {
        const stand = st.type === 'stall' ? { x: st.x * 0.68, z: st.z } : { x: 0, z: st.z + 2.2 };
        state.player.target = stand;
        state.pendingStation = st.id;
        return;
      }
    }
    const gp = view.groundPoint(ev.clientX, ev.clientY);
    if (gp) {
      state.player.target = { x: clamp(gp.x, -5.1, 5.1), z: clamp(gp.z, -19.5, 21) };
      state.pendingStation = null;
    }
  });
  canvas.addEventListener('wheel', (ev) => {
    state.zoom = clamp(state.zoom * (ev.deltaY > 0 ? 1.07 : 0.93), 0.62, 1.5);
    ev.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // --- per-frame game logic ---------------------------------------------------------------------
  const SPEED = 4.9;

  function blockedAt(x, z) {
    const R = 0.42;
    for (const c of D.STORE.colliders) {
      if (x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) return true;
    }
    return false;
  }
  // move with bounds + (in the supermarket) fixture collision, sliding along edges
  function moveTo(p, nx, nz, inMarket) {
    if (inMarket) {
      nx = clamp(nx, D.STORE.minX, D.STORE.maxX);
      nz = clamp(nz, D.STORE.minZ, D.STORE.maxZ);
      if (!blockedAt(nx, nz)) { p.x = nx; p.z = nz; return true; }
      if (!blockedAt(nx, p.z)) { p.x = nx; return true; }
      if (!blockedAt(p.x, nz)) { p.z = nz; return true; }
      return false;
    }
    p.x = clamp(nx, -5.1, 5.1);
    p.z = clamp(nz, -19.5, 21);
    return true;
  }

  function stepGame(dt) {
    const p = state.player;
    const inMarket = state.mode === 'explore';
    let mx = 0, mz = 0;
    if (keys['w'] || keys['arrowup']) mz -= 1;
    if (keys['s'] || keys['arrowdown']) mz += 1;
    if (keys['a'] || keys['arrowleft']) mx -= 1;
    if (keys['d'] || keys['arrowright']) mx += 1;
    const block = ui.cardOpen();
    if (block) { mx = 0; mz = 0; }
    let moved = false;
    if (mx !== 0 || mz !== 0) {
      const len = Math.hypot(mx, mz);
      const dx = mx / len, dz = mz / len;
      moveTo(p, p.x + dx * SPEED * dt, p.z + dz * SPEED * dt, inMarket);
      p.yaw = Math.atan2(dx, dz);
      p.target = null; state.pendingStation = null;
      moved = true;
    } else if (p.target && !block) {
      const dx = p.target.x - p.x, dz = p.target.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.12) { p.target = null; }
      else {
        const step = Math.min(SPEED * dt, d);
        const ok = moveTo(p, p.x + (dx / d) * step, p.z + (dz / d) * step, inMarket);
        if (!ok) p.target = null;                       // stuck against a fixture: drop the target
        p.yaw = Math.atan2(dx, dz);
        moved = true;
      }
    }
    p.moving = moved;

    // proximity
    if (inMarket) {
      nearStation = null;
      nearGrocery = null;
      let bd = 3.4;
      for (const g of D.GROCERY) {
        const d = Math.hypot(g.x - p.x, g.z - p.z);
        if (d < bd) { bd = d; nearGrocery = g; }
      }
    } else {
      nearGrocery = null;
      let best = null, bestD = 3.3;
      for (const st of D.STATIONS) {
        const d = Math.hypot(st.x - p.x, st.z - p.z);
        if (d < bestD) { bestD = d; best = st; }
      }
      nearStation = best;
      if (nearStation && state.pendingStation === nearStation.id && !ui.cardOpen()) {
        state.pendingStation = null;
        openStation(nearStation);
      }
    }
  }

  // --- main loop ------------------------------------------------------------------------------------
  let last = 0, fps = 0, fpsAcc = 0, fpsN = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min((t - last) / 1000, 0.1);
    last = t;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    state.time += dt;

    if (state.mode === 'play' || state.mode === 'explore') stepGame(dt);

    const act = state.mode === 'play' ? activeMission() : null;
    const activeStation = state.mode === 'play' && act ? D.stationById(act.station) : null;
    view.frame({
      time: state.time,
      scene: state.scene,
      player: state.player,
      activeStation,
      doneStations: state.mode === 'play' ? doneStations() : new Set(),
      zoom: state.zoom,
    }, dt);
    if (sceneChanged) { view.snapCamera(); sceneChanged = false; }

    if (state.mode === 'play' || state.mode === 'explore') {
      const inMarket = state.mode === 'explore';
      let prompt = '';
      if (!ui.cardOpen()) {
        if (inMarket) {
          if (nearGrocery) prompt = `SEE — ${nearGrocery.hanzi} ${D.pinyinOf(nearGrocery)}  [E]`;
        } else if (nearStation) {
          const info = stationPhrase(nearStation);
          if (info) prompt = (info.review ? 'REVIEW — ' : 'OPEN ORDER — ') + nearStation.label + '  [E]';
        }
      }
      ui.updateHud({
        mode: state.scene,
        mission: act,
        missionIndex: act ? D.MISSIONS.indexOf(act) : MISSION_COUNT,
        missionCount: MISSION_COUNT,
        stationLabel: act ? D.stationById(act.station).label : '',
        explore: inMarket ? { found: state.foundGrocery.length, total: D.GROCERY.length } : null,
        prompt, fps,
        doneCount: state.done.length,
      });
      ui.drawMinimap({
        mode: state.scene,
        player: state.player,
        activeStation,
        doneStations: doneStations(),
        foundGrocery: new Set(state.foundGrocery),
        time: state.time,
      });
    }
  }

  // --- boot --------------------------------------------------------------------------------------------
  load();
  const savedCount = state.done.length;
  if (savedCount > 0 && savedCount < MISSION_COUNT) {
    ui.setStartLabel(`CONTINUE · ORDER ${savedCount + 1} OF ${MISSION_COUNT} ›`);
  } else if (savedCount >= MISSION_COUNT) {
    ui.setStartLabel('KEEP WALKING · REVIEW ›');
  }
  ui.showTitle();

  // test hooks
  window.YESHI_DEBUG = () => ({
    mode: state.mode,
    scene: state.scene,
    player: { x: Math.round(state.player.x * 100) / 100, z: Math.round(state.player.z * 100) / 100 },
    near: nearStation ? nearStation.id : null,
    nearGrocery: nearGrocery ? nearGrocery.id : null,
    active: activeMission() ? activeMission().phrase : null,
    done: state.done.slice(),
    foundGrocery: state.foundGrocery.slice(),
    toneRight: state.toneRight, toneWrong: state.toneWrong,
    card: ui.cardView(),
    resultsOpen: !ui.resWrap.classList.contains('hidden'),
    phrasebookOpen: !ui.pbWrap.classList.contains('hidden'),
    promptText: (document.querySelector('.prompt') || {}).textContent || '',
    keysDown: Object.keys(keys).filter((k) => keys[k]),
    target: state.player.target ? { ...state.player.target } : null,
  });
  window.YESHI_TEST = {
    teleport(x, z) { state.player.x = x; state.player.z = z; state.player.target = null; },
    prompt() { api.promptAction(); },
    explore() { api.explore(); },
    toggleScene() { api.toggleScene(); },
    groceryScreen(id) {
      const g = D.GROCERY.find((x) => x.id === id);
      return g ? view.stationScreenPos(g.x, g.z, g.signY) : null;
    },
    openGrocery(id) { const g = D.GROCERY.find((x) => x.id === id); if (g) openGroceryCard(g); },
  };

  requestAnimationFrame((t) => { last = t; loop(t); });
})();
