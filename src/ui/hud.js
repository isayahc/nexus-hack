// Scrapline — HUD: compact translucent overlays, collapsible secondary info.
window.SCRAP = window.SCRAP || {};

SCRAP.Hud = (() => {
  const TEAM_CSS = SCRAP.Render.TEAM_CSS;

  function el(tag, cls, parent, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    (parent || document.body).appendChild(n);
    return n;
  }

  function create(root, api) {
    // top-left: sector chip + resources
    const tl = el('div', 'hud panel tl', root);
    const chip = el('div', 'chip', tl, '01 <i>//</i> SCRAP BASIN');
    const res = el('div', 'res', tl);
    const scrapL = el('span', 'res-team', res, '—');
    const armyL = el('span', 'dim', res, '');
    const scrapR = el('span', 'res-team', res, '—');
    const armyR = el('span', 'dim', res, '');

    // top-right: fps + controls
    const tr = el('div', 'hud panel tr', root);
    const fps = el('span', 'dim', tr, '-- fps');
    const btn = (label, title, fn, cls) => {
      const b = el('button', 'hbtn ' + (cls || ''), tr, label);
      b.title = title; b.onclick = fn; return b;
    };
    const speeds = ['×1', '×2', '×4'];
    const SPEED_MULT = [1, 2, 4];
    const speedBtns = speeds.map((s, i) => btn(s, 'sim speed ' + s, () => api.speed(SPEED_MULT[i]), 'spd'));
    const pauseB = btn('❚❚', 'pause (space)', () => api.pause(), 'pp');
    btn('⟲', 'reset', () => api.reset());
    btn('⛶', 'fullscreen', () => api.fullscreen());
    const muteB = btn('🔊', 'sound on/off', () => { muteB.textContent = api.mute() ? '🔇' : '🔊'; });
    btn('?', 'help + controls', () => api.help());

    // bottom: selection + build (play mode)
    const bb = el('div', 'hud panel bb', root);
    bb.style.display = 'none';
    const selInfo = el('span', 'dim', bb, 'no selection');
    const mineB = el('button', 'build-btn yellow', bb, 'MINE <b>30</b>');
    const strikeB = el('button', 'build-btn', bb, 'STRIKE <b>50</b>');
    mineB.onclick = () => api.build(SCRAP.Sim.MINER);
    strikeB.onclick = () => api.build(SCRAP.Sim.STRIKER);

    // mode badge + takeover
    const badge = el('div', 'hud badge', root);
    const modeLabel = el('span', 'mode', badge, '');
    const takeB = el('button', 'hbtn takeover', badge, 'TAKE OVER');
    takeB.onclick = () => api.takeover();
    takeB.style.display = 'none';

    // help modal (collapsible secondary info)
    const modal = el('div', 'modal hidden', root);
    modal.innerHTML = `
      <div class="panel help">
        <h3>Controls</h3>
        <table>
          <tr><td>Left click / drag</td><td>select unit · box select</td></tr>
          <tr><td>Right click</td><td>move · attack</td></tr>
          <tr><td>WASD / edge / two-finger</td><td>pan camera</td></tr>
          <tr><td>Q / E · wheel / pinch</td><td>rotate · zoom</td></tr>
          <tr><td>M / S</td><td>build miner / striker</td></tr>
          <tr><td>Space</td><td>pause</td></tr>
        </table>
        <p class="dim">Mine scrap, grow your army, breach the red core.
        Replays record every command — download one at any point and reload it.</p>
        <button class="hbtn close">CLOSE</button>
      </div>`;
    modal.querySelector('.close').onclick = () => modal.classList.add('hidden');

    // victory banner
    const banner = el('div', 'banner hidden', root);
    const againB = el('button', 'big yellow', banner, 'REMATCH ›');
    againB.onclick = () => api.reset();
    const titleB = el('button', 'big ghost', banner, 'TITLE');
    titleB.onclick = () => api.toTitle();

    // replay save link
    const saveB = btn('⬇ REPLAY', 'download replay', () => api.saveReplay());
    saveB.style.display = 'none';
    tr.appendChild(saveB);

    function update(world, mode, fpsVal, selectionCount, human) {
      fps.textContent = fpsVal + ' fps';
      const stats = (team) => {
        let miners = 0, strikers = 0;
        for (const e of world.entities.values()) {
          if (e.dead) continue;
          if (e.team === team && e.type === SCRAP.Sim.MINER) miners++;
          if (e.team === team && e.type === SCRAP.Sim.STRIKER) strikers++;
        }
        return { miners, strikers };
      };
      const s0 = stats(0), s1 = stats(1);
      const showBoth = mode !== 'play';
      scrapL.innerHTML = `<i style="color:${TEAM_CSS[0]}">▮</i> ${Math.floor(world.scrap[0])} <span class="dim">· ${s0.miners}M ${s0.strikers}S</span>`;
      scrapL.style.display = 'inline';
      scrapR.innerHTML = showBoth
        ? `<i style="color:${TEAM_CSS[1]}">▮</i> ${Math.floor(world.scrap[1])} <span class="dim">· ${s1.miners}M ${s1.strikers}S</span>`
        : '';
      armyR.textContent = '';
      armyR.style.display = 'none';

      const mineable = mode === 'play' || (mode === 'spectate' && human);
      bb.style.display = mineable ? 'flex' : 'none';
      if (mineable) {
        selInfo.textContent = selectionCount ? `${selectionCount} selected` : 'no selection — drag to box select';
        mineB.disabled = world.scrap[0] < 30;
        strikeB.disabled = world.scrap[0] < 50;
      }

      if (mode === 'spectate') {
        badge.classList.add('show');
        modeLabel.textContent = 'SPECTATE — AI vs AI';
        takeB.style.display = 'inline-block';
        takeB.textContent = human ? 'STAND DOWN' : 'TAKE OVER';
      } else if (mode === 'replay') {
        badge.classList.add('show');
        modeLabel.textContent = 'REPLAY — recorded match';
        takeB.style.display = 'none';
        saveB.style.display = 'inline-block';
      } else badge.classList.remove('show');

      if (world.over >= 0) {
        banner.classList.remove('hidden');
        const w = world.winner;
        banner.querySelector('h3')?.remove();
        const h = el('h3', '', banner);
        h.innerHTML = `<span style="color:${TEAM_CSS[w]}">${w === 0 ? 'CYAN' : 'RED'} CORE</span> BREACHED`;
        banner.insertBefore(h, banner.firstChild);
      }
    }

    const closeHelp = () => modal.classList.add('hidden');
    return { update, chip, modal, closeHelp, banner };
  }

  return { create };
})();
