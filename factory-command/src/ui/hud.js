// Factory Command — HUD: compact translucent overlays, toolbar, metrics, results.
window.SCRAP = window.SCRAP || {};

SCRAP.Hud = (() => {
  const F = SCRAP.Factory;

  function el(tag, cls, parent, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    (parent || document.body).appendChild(n);
    return n;
  }

  function create(root, api) {
    // top-left: sector chip + budget + contract
    const tl = el('div', 'hud panel tl', root);
    el('div', 'chip', tl, '01 <i>//</i> FLOOR A');
    const res = el('div', 'res', tl);
    const moneyL = el('span', 'res-team', res, '');
    const progWrap = el('div', 'prog', tl);
    const progBar = el('div', 'prog-bar', progWrap, '<div class="prog-fill"></div>');
    const progTxt = el('span', 'prog-txt', progWrap, '');
    const timeTxt = el('span', 'dim', progWrap, '');

    // top-right: fps + controls
    const tr = el('div', 'hud panel tr', root);
    const fps = el('span', 'dim', tr, '-- fps');
    const btn = (label, title, fn, cls) => {
      const b = el('button', 'hbtn ' + (cls || ''), tr, label);
      b.title = title; b.onclick = fn; return b;
    };
    const SPEEDS = [1, 2, 4];
    const speedBtns = SPEEDS.map((s, i) => btn('×' + s, 'sim speed ×' + s, () => api.speed(s), 'spd'));
    const pauseB = btn('❚❚', 'pause (space)', () => api.pause(), 'pp');
    btn('⟲', 'reset the line', () => api.reset());
    const fullB = btn('⛶', 'fullscreen (F)', () => api.fullscreen());
    const muteB = btn('🔊', 'sound on/off', () => { muteB.textContent = api.mute() ? '🔇' : '🔊'; });
    document.addEventListener('fullscreenchange', () => {
      fullB.textContent = document.fullscreenElement ? '🗗' : '⛶';
    });
    btn('?', 'help', () => api.help());

    // metrics card (left, collapsible)
    const metrics = el('div', 'hud panel metrics', root);
    const mHead = el('div', 'm-head', metrics, 'LINE METRICS <span class="dim">▾</span>');
    const mBody = el('div', 'm-body', metrics, '');
    mHead.onclick = () => { mBody.classList.toggle('hidden'); };

    // mode badge + AI toast
    const badge = el('div', 'hud badge', root, '');
    const modeLabel = el('span', 'mode', badge, '');
    const toast = el('div', 'hud panel toast hidden', root, '');

    // toolbar (bottom)
    const tb = el('div', 'hud panel toolbar', root);
    const tools = {};
    function toolBtn(key, html, title, fn) {
      const b = el('button', 'tool', tb, html);
      b.title = title; b.onclick = () => api.tool(key);
      tools[key] = b; return b;
    }
    toolBtn('belt', `BELT <b>$5</b> <kbd>1</kbd>`, 'draw conveyor belts (drag)', () => {});
    toolBtn('press', `PRESS <b>$80</b> <kbd>2</kbd>`, 'place a press: 1 raw → 1 frame', () => {});
    toolBtn('assembler', `ASSEMBLER <b>$120</b> <kbd>3</kbd>`, 'place an assembler: 2 frames → 1 drone', () => {});
    toolBtn('sell', `SELL <b>+50%</b> <kbd>4</kbd>`, 'remove tiles (also right-click)', () => {});
    const aiB = el('button', 'tool ai', tb, 'AI ENGINEER <kbd>A</kbd>');
    aiB.title = 'let the AI planner optimize the same line within the same budget';
    aiB.onclick = () => api.aiRun();

    // help modal (attached to <body>, not #hud — must be visible from the title screen too)
    const modal = el('div', 'modal hidden', document.body);
    modal.innerHTML = `
      <div class="panel help">
        <h3>How the floor works</h3>
        <table>
          <tr><td>Goal</td><td>ship ${F.CONTRACT} drones before ${F.TIME_LIMIT / 60}:00</td></tr>
          <tr><td>Belts</td><td>flow toward the dock automatically</td></tr>
          <tr><td>Press</td><td>beside a belt: 1 raw → 1 frame (${F.PRESS_TIME}s)</td></tr>
          <tr><td>Assembler</td><td>beside a belt: 2 frames → 1 drone (${F.ASSEMBLER_TIME}s)</td></tr>
          <tr><td>Jams</td><td>machines jam — click one to repair instantly</td></tr>
          <tr><td>Build</td><td>click / drag with a tool · right-click removes</td></tr>
          <tr><td>Camera</td><td>WASD / edge pan · Q / E rotate · wheel zoom</td></tr>
          <tr><td>Keys</td><td>1–4 tools · Space pause · A run AI engineer</td></tr>
        </table>
        <p class="dim">The AI Engineer gets your exact budget and the exact same
        simulation. It proposes machine placements, tests each one by fast-forwarding
        a clone of the sim, and keeps the best improving edit. Same seed, same
        contract — pure engineering comparison.</p>
        <button class="hbtn close">CLOSE</button>
      </div>`;
    modal.querySelector('.close').onclick = () => modal.classList.add('hidden');

    // results modal (attached to <body> so it survives #hud visibility changes)
    const results = el('div', 'modal hidden', document.body);
    results.innerHTML = `
      <div class="panel rescard">
        <div class="chip">RUN COMPLETE</div>
        <h2 id="res-title"></h2>
        <div id="res-body"></div>
        <div class="row">
          <button class="big yellow" id="res-again">RUN IT BACK ›</button>
          <button class="big" id="res-ai">TRY AI ENGINEER</button>
          <button class="big ghost" id="res-title-btn">TITLE</button>
        </div>
      </div>`;
    results.querySelector('#res-again').onclick = () => api.reset();
    results.querySelector('#res-ai').onclick = () => api.secondary();
    results.querySelector('#res-title-btn').onclick = () => api.toTitle();

    function statRow(label, mine, ai) {
      return `<tr><td>${label}</td><td>${mine}</td><td class="ai-col">${ai ?? '<span class="dim">—</span>'}</td></tr>`;
    }
    function fmtTime(t) { return t >= 0 ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') : 'DNF'; }
    function showResults(run, other) {
      const r = run.metrics;
      const isAi = run.mode === 'ai';
      results.classList.remove('hidden');
      const done = r.done;
      results.querySelector('#res-title').innerHTML = done
        ? `<span class="good">CONTRACT SHIPPED</span> · ${fmtTime(r.contractTime)}`
        : `<span class="bad">DEADLINE MISSED</span> · ${r.shipped}/${r.contract} drones`;
      const a = other && other.metrics;
      const body = results.querySelector('#res-body');
      body.innerHTML = `
        <table class="res-table">
          <tr><th></th><th>${isAi ? 'AI ENGINEER' : 'YOUR LINE'}</th><th class="ai-col">${isAi ? 'YOUR LINE' : 'AI ENGINEER'}</th></tr>
          ${statRow('Drones shipped', r.shipped, a && a.shipped)}
          ${statRow('Contract time', r.done ? fmtTime(r.contractTime) : 'DNF', a && (a.done ? fmtTime(a.contractTime) : 'DNF'))}
          ${statRow('Throughput', r.rate.toFixed(1) + '/min', a && a.rate.toFixed(1) + '/min')}
          ${statRow('Machine utilization', Math.round(r.util * 100) + '%', a && Math.round(a.util * 100) + '%')}
          ${statRow('Press / assembler util', Math.round(r.pressUtil * 100) + '% / ' + Math.round(r.assemblerUtil * 100) + '%', a && Math.round(a.pressUtil * 100) + '% / ' + Math.round(a.assemblerUtil * 100) + '%')}
          ${statRow('Budget spent', '$' + r.spent, a && '$' + a.spent)}
          ${statRow('Cost per drone', r.costPerDrone ? '$' + r.costPerDrone.toFixed(2) : '—', a && (a.costPerDrone ? '$' + a.costPerDrone.toFixed(2) : '—'))}
        </table>
        ${!a ? `<p class="dim">No ${isAi ? 'human' : 'AI'} run yet for this benchmark — ${isAi ? 'hit RUN IT BACK, then build your own line to compare.' : 'hit TRY AI ENGINEER to see what the planner builds with the same budget and seed.'}</p>` : ''}
        <p class="dim">Same seed, same budget, same starter line — deterministic benchmark.</p>`;
      results.querySelector('#res-ai').textContent = isAi ? 'BUILD YOUR LINE ›' : 'TRY AI ENGINEER';
    }

    let lastMetrics = null;
    function update(world, mode, fpsVal, tool) {
      fps.textContent = fpsVal + ' fps';
      const m = F.metrics(world);
      lastMetrics = m;
      moneyL.innerHTML = `<i class="gold">$</i> ${Math.floor(world.money)} <span class="dim">budget left</span>`;
      const pct = Math.min(m.shipped / m.contract, 1) * 100;
      progBar.firstChild = null;
      progBar.querySelector('.prog-fill').style.width = pct + '%';
      progTxt.textContent = `${m.shipped} / ${m.contract} drones`;
      const left = Math.max(m.timeLimit - m.time, 0);
      timeTxt.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;

      mBody.innerHTML = `
        <div class="m-row"><span>Throughput</span><b>${m.rate.toFixed(1)} /min</b></div>
        <div class="m-row"><span>Press util</span><b class="${m.pressUtil > 0.85 ? 'good' : ''}">${Math.round(m.pressUtil * 100)}%</b></div>
        <div class="m-row"><span>Assembler util</span><b class="${m.assemblerUtil > 0.85 ? 'good' : ''}">${Math.round(m.assemblerUtil * 100)}%</b></div>
        <div class="m-row"><span>Spent</span><b>$${m.spent}</b></div>
        <div class="m-row"><span>Jams</span><b>${m.jams}</b></div>`;

      if (mode === 'ai') { badge.classList.add('show'); modeLabel.textContent = 'AI ENGINEER — simulation-driven planner'; }
      else if (mode === 'build') { badge.classList.add('show'); modeLabel.textContent = 'BUILD MODE — you are the engineer'; }
      else badge.classList.remove('show');

      for (const k of Object.keys(tools)) tools[k].classList.toggle('on', k === tool);
      aiB.style.display = mode === 'ai' ? 'none' : '';
      // aiB visibility is also driven by api for title; fine.
    }

    function showToast(html, ms) {
      toast.innerHTML = html;
      toast.classList.remove('hidden');
      clearTimeout(showToast._t);
      if (ms) showToast._t = setTimeout(() => toast.classList.add('hidden'), ms);
    }
    function hideToast() { toast.classList.add('hidden'); }

    return { update, modal, closeHelp: () => modal.classList.add('hidden'), results, showResults, showToast, hideToast, lastMetrics: () => lastMetrics };
  }

  return { create };
})();
