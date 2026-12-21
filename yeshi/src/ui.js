// YÈSHÌ 夜市 — DOM UI: title, HUD, phrase card (learn + quiz), phrasebook, results.
window.SCRAP = window.SCRAP || {};

SCRAP.UI = (() => {
  const D = SCRAP.Data, A = SCRAP.Audio;
  const TONE_CSS = { 1: '#6ab7ff', 2: '#5bd68a', 3: '#b48cff', 4: '#ff6a5a', 5: '#9aa7b8' };
  const TONE_MARK = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ', 5: '·' };

  function el(tag, cls, parent, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    (parent || document.body).appendChild(n);
    return n;
  }

  // Pitch level (0..1) at progress u (0..1) along a tone contour.
  function pitchAt(points, u) {
    const n = points.length;
    const x = Math.max(0, Math.min(1, u)) * (n - 1);
    const i0 = Math.floor(x), i1 = Math.min(n - 1, i0 + 1), f = x - i0;
    return points[i0] + (points[i1] - points[i0]) * f;
  }

  // Draw a tone contour into a canvas element.
  // opts.progress (0..1) draws a live playhead: dim full curve, bright partial
  // curve up to progress, and a dot riding the pitch at that point.
  function drawContour(canvas, tone, opts) {
    if (!canvas) return;
    const T = D.TONES[tone];
    if (!T) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = canvas.clientWidth || 120, H = canvas.clientHeight || 56;
    canvas.width = W * dpr; canvas.height = H * dpr;
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const pad = 8;
    const X = (u) => pad + u * (W - pad * 2);
    const Y = (v) => H - pad - v * (H - pad * 2);
    // guide lines
    c.strokeStyle = 'rgba(160,180,210,0.18)'; c.lineWidth = 1;
    for (const g of [0.25, 0.5, 0.75]) {
      c.beginPath(); c.moveTo(pad, Y(g)); c.lineTo(W - pad, Y(g)); c.stroke();
    }
    const lw = (opts && opts.thick) || 3;
    const curve = (u0, u1, alpha) => {
      c.globalAlpha = alpha;
      c.strokeStyle = TONE_CSS[tone];
      c.lineWidth = lw;
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath();
      const N = 32;
      for (let i = 0; i <= N; i++) {
        const u = u0 + (u1 - u0) * (i / N);
        const x = X(u), y = Y(pitchAt(T.points, u));
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
      c.globalAlpha = 1;
    };
    const prog = opts && opts.progress !== undefined && opts.progress !== null
      ? Math.max(0, Math.min(1, opts.progress)) : null;
    if (prog === null) {
      curve(0, 1, 1);
      c.fillStyle = TONE_CSS[tone];
      c.beginPath(); c.arc(X(1), Y(T.points[T.points.length - 1]), 3.4, 0, Math.PI * 2); c.fill();
    } else {
      curve(0, 1, 0.26);
      if (prog > 0) curve(0, prog, 1);
      const dx = X(prog), dy = Y(pitchAt(T.points, prog));
      c.fillStyle = TONE_CSS[tone];
      c.beginPath(); c.arc(dx, dy, lw * 1.5, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.5;
      c.beginPath(); c.arc(dx, dy, lw * 1.5 + 2.6, 0, Math.PI * 2); c.stroke();
    }
  }

  function create(root, api) {
    // ================= TITLE =================
    const title = el('div', 'title', root);
    title.innerHTML = `
      <div class="title-inner">
        <div class="chip">01&ensp;<i>//</i>&ensp;NIGHT MARKET</div>
        <h1>YÈSHÌ<em>夜市</em></h1>
        <p class="tag">Learn Mandarin one order at a time.<br>Walk the market, hear the tones, serve six orders — then step into the supermarket.</p>
        <div class="row">
          <button class="big yellow" id="btn-start">START THE EVENING&ensp;›</button>
          <button class="big ghost" id="btn-fs" title="fullscreen (F)">⛶</button>
          <button class="big ghost" id="btn-help">?</button>
        </div>
        <p class="sub">Sound is synthesized offline · no install · works in one file</p>
      </div>`;
    const startB = title.querySelector('#btn-start');
    startB.onclick = () => api.start(false);
    const fsButtons = [];
    const titleFs = title.querySelector('#btn-fs');
    titleFs.onclick = () => api.fullscreen();
    fsButtons.push(titleFs);
    title.querySelector('#btn-help').onclick = () => api.help();
    document.addEventListener('fullscreenchange', () => {
      for (const b of fsButtons) b.textContent = document.fullscreenElement ? '🗗' : '⛶';
    });

    // ================= HUD =================
    const hud = el('div', 'hud-root hidden', root);
    const tl = el('div', 'hud panel tl', hud);
    el('div', 'chip', tl, '01 <i>//</i> NIGHT MARKET');
    const missionL = el('div', 'mission', tl, '');
    const dotsL = el('div', 'dots', tl, '');
    const tr = el('div', 'hud panel tr', hud);
    const fpsL = el('span', 'dim fps', tr, '-- fps');
    const btn = (label, title, fn) => { const b = el('button', 'hbtn', tr, label); b.title = title; b.onclick = fn; return b; };
    const audioB = btn('🔊', 'sound on/off', () => { audioB.textContent = api.mute() ? '🔇' : '🔊'; });
    btn('📖 PHRASEBOOK', 'learned words', () => api.phrasebook());
    const fsB = btn('⛶', 'fullscreen (F)', () => api.fullscreen());
    fsB.classList.add('hide-mobile');
    fsButtons.push(fsB);
    btn('?', 'help', () => api.help());

    const promptB = el('button', 'prompt hidden', hud, '');
    promptB.onclick = () => api.promptAction();
    const hint = el('div', 'hint dim', hud, 'WASD / arrows or tap the street to walk · walk up to a lit stall');

    // ---- mini map (bottom-left) ----
    const mapWrap = el('div', 'hud panel minimap', hud);
    const mapCv = el('canvas', 'mapcv', mapWrap);
    // Unified world map: night-market street (bottom) leads into the supermarket
    // (top, through the 入口 doorway). Stations, word dots, active-order ring,
    // served/found states and the player arrow all on one map.
    function drawMinimap(info) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = 112, H = 236;
      if (mapCv.width !== W * dpr) {
        mapCv.width = W * dpr; mapCv.height = H * dpr;
        mapCv.style.width = W + 'px'; mapCv.style.height = H + 'px';
      }
      const c = mapCv.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      const D = SCRAP.Data, OFF = D.STORE.zOffset, FAC = D.STORE.facade;
      const Z0 = -56, Z1 = 21;                                  // world z range: top = store back wall
      const X = (x) => W / 2 + (x / 15.5) * (W / 2 - 6);
      const Y = (z) => 8 + ((z - Z0) / (Z1 - Z0)) * (H - 16);

      // ---- supermarket interior (top) ----
      c.fillStyle = 'rgba(221,216,203,0.13)';
      c.strokeStyle = 'rgba(221,216,203,0.6)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.rect(X(-13.5), Y(Z0), X(13.5) - X(-13.5), Y(-25.5) - Y(Z0));
      c.fill(); c.stroke();
      // store fixtures
      c.fillStyle = 'rgba(221,216,203,0.22)';
      c.strokeStyle = 'rgba(221,216,203,0.45)';
      c.lineWidth = 1;
      for (const k of D.STORE.colliders) {
        const z0 = k.z0 + OFF, z1 = k.z1 + OFF;
        c.beginPath();
        c.rect(X(k.x0), Y(z0), X(k.x1) - X(k.x0), Y(z1) - Y(z0));
        c.fill(); c.stroke();
      }
      // facade line with doorway gap
      c.strokeStyle = 'rgba(221,216,203,0.85)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(X(-8.2), Y(FAC.z)); c.lineTo(X(-FAC.open), Y(FAC.z));
      c.moveTo(X(FAC.open), Y(FAC.z)); c.lineTo(X(8.2), Y(FAC.z));
      c.stroke();
      c.fillStyle = '#5bd68a';
      c.fillRect(X(-FAC.open), Y(FAC.z) - 1.2, X(FAC.open) - X(-FAC.open), 2.4);

      // ---- street strip (bottom) ----
      c.fillStyle = '#1a2238';
      c.fillRect(X(-6.4), Y(-25.5), X(6.4) - X(-6.4), Y(21) - Y(-25.5));
      c.strokeStyle = '#2c3550'; c.lineWidth = 1;
      c.strokeRect(X(-6.4), Y(-25.5), X(6.4) - X(-6.4), Y(21) - Y(-25.5));
      c.strokeStyle = 'rgba(120,140,180,0.35)'; c.lineWidth = 1.2;
      for (const sx of [-6.4, 6.4]) { c.beginPath(); c.moveTo(X(sx), Y(-25.5)); c.lineTo(X(sx), Y(21)); c.stroke(); }
      // lantern strings
      for (const z of [14, 4, -6, -16]) {
        c.strokeStyle = 'rgba(255,210,122,0.16)';
        c.beginPath(); c.moveTo(X(-6.2), Y(z)); c.lineTo(X(6.2), Y(z)); c.stroke();
        c.fillStyle = 'rgba(255,180,90,0.55)';
        c.beginPath(); c.arc(X(0), Y(z), 1.5, 0, Math.PI * 2); c.fill();
      }

      // ---- street stations (sign tiles) ----
      for (const st of D.STATIONS) {
        const px = X(st.x), py = Y(st.z);
        const done = info.doneStations.has(st.id);
        const active = info.activeStation && info.activeStation.id === st.id;
        if (st.type === 'stall') {
          c.fillStyle = done ? 'rgba(91,214,138,0.18)' : 'rgba(255,210,122,0.14)';
          c.strokeStyle = done ? '#5bd68a' : '#ffd27a';
          c.lineWidth = 1.3;
          const s = 8, r = 3;
          c.beginPath();
          c.moveTo(px - s + r, py - s);
          c.arcTo(px + s, py - s, px + s, py + s, r);
          c.arcTo(px + s, py + s, px - s, py + s, r);
          c.arcTo(px - s, py + s, px - s, py - s, r);
          c.arcTo(px - s, py - s, px + s, py - s, r);
          c.closePath();
          c.fill(); c.stroke();
          c.fillStyle = done ? '#8df0b4' : '#ffd27a';
          c.font = 'bold 11px "Microsoft YaHei","PingFang SC","Noto Sans SC",serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(st.sign, px, py + 0.5);
        } else {
          c.fillStyle = done ? 'rgba(91,214,138,0.2)' : 'rgba(138,47,36,0.55)';
          c.strokeStyle = done ? '#5bd68a' : '#ffb347';
          c.lineWidth = 1.3;
          c.beginPath(); c.arc(px, py, 7.5, 0, Math.PI * 2); c.fill(); c.stroke();
          c.fillStyle = done ? '#8df0b4' : '#ffe2a6';
          c.font = 'bold 10px "Microsoft YaHei","PingFang SC",serif';
          c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(st.sign, px, py + 0.5);
        }
        if (active) {
          const pulse = 1.2 + Math.sin((info.time || 0) * 4) * 1.3;
          c.strokeStyle = 'rgba(255,210,122,0.95)';
          c.lineWidth = 1.8;
          c.beginPath(); c.arc(px, py, 11 + pulse, 0, Math.PI * 2); c.stroke();
          c.fillStyle = '#ffd27a';
          c.beginPath(); c.arc(px, py - 16, 2.4, 0, Math.PI * 2); c.fill();
        }
      }

      // ---- supermarket word dots ----
      const found = info.foundGrocery || new Set();
      for (const g of D.GROCERY) {
        const px = X(g.x), py = Y(g.z + OFF);
        const ok = found.has(g.id);
        c.fillStyle = ok ? '#5bd68a' : '#ffd27a';
        c.beginPath(); c.arc(px, py, ok ? 2.6 : 2.1, 0, Math.PI * 2); c.fill();
        if (ok) { c.strokeStyle = 'rgba(91,214,138,0.5)'; c.lineWidth = 1; c.beginPath(); c.arc(px, py, 4.6, 0, Math.PI * 2); c.stroke(); }
      }

      // ---- player arrow ----
      const px = X(info.player.x), py = Y(info.player.z);
      c.fillStyle = 'rgba(245,200,75,0.25)';
      c.beginPath(); c.arc(px, py, 7.5, 0, Math.PI * 2); c.fill();
      c.save();
      c.translate(px, py);
      c.rotate(Math.atan2(Math.sin(info.player.yaw), -Math.cos(info.player.yaw)));
      c.fillStyle = '#f5c84b';
      c.strokeStyle = '#1a1408'; c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, -6.5); c.lineTo(4.6, 5); c.lineTo(0, 2.5); c.lineTo(-4.6, 5);
      c.closePath(); c.fill(); c.stroke();
      c.restore();
    }

    const cardWrap = el('div', 'modal hidden', root);
    const cardEl = el('div', 'panel card', cardWrap);
    let card = null;

    // Ruby layout: tone-marked pinyin above each hanzi character.
    function rubyHanzi(phrase) {
      return `<span class="ruby">${phrase.syllables.map((s) =>
        `<span class="rcol"><i style="color:${TONE_CSS[s.tone]}">${s.py}</i><b>${s.hanzi}</b></span>`).join('')}</span>`;
    }

    function toneChips(phrase, activeIdx) {
      return phrase.syllables.map((s, i) =>
        `<button class="syl ${i === activeIdx ? 'on' : ''}" data-i="${i}" style="--tc:${TONE_CSS[s.tone]}">
           <span class="py">${s.py}</span><small>${s.hanzi}</small><i>${TONE_MARK[s.tone]}</i>
         </button>`).join('');
    }

    // ---- live tone strip: all syllables' contours + a synced playhead ----
    let liveAnim = null, miniAnim = null;

    function stopLive() { if (liveAnim) { cancelAnimationFrame(liveAnim); liveAnim = null; } }
    function stopMini() { if (miniAnim) { cancelAnimationFrame(miniAnim); miniAnim = null; } }

    function drawStrip(canvas, phrase, schedule, elapsed) {
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = canvas.clientWidth || 440, H = canvas.clientHeight || 104;
      canvas.width = W * dpr; canvas.height = H * dpr;
      const c = canvas.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      const n = phrase.syllables.length;
      const padX = 10, gap = 14;
      const segW = (W - padX * 2 - gap * (n - 1)) / n;
      const top = 8, bottom = 24;
      const Y = (v) => H - bottom - v * (H - bottom - top);
      // pitch guide lines
      c.strokeStyle = 'rgba(160,180,210,0.14)'; c.lineWidth = 1;
      for (const g of [0.25, 0.5, 0.75]) {
        c.beginPath(); c.moveTo(padX, Y(g)); c.lineTo(W - padX, Y(g)); c.stroke();
      }
      for (let i = 0; i < n; i++) {
        const s = phrase.syllables[i];
        const T = D.TONES[s.tone];
        const col = TONE_CSS[s.tone];
        const x0 = padX + i * (segW + gap);
        const X = (u) => x0 + u * segW;
        const curve = (u0, u1, alpha, lw) => {
          c.globalAlpha = alpha;
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath();
          const N = 28;
          for (let k = 0; k <= N; k++) {
            const u = u0 + (u1 - u0) * (k / N);
            const x = X(u), y = Y(pitchAt(T.points, u));
            if (k) c.lineTo(x, y); else c.moveTo(x, y);
          }
          c.stroke();
          c.globalAlpha = 1;
        };
        const ev = schedule.find((e) => e.i === i);
        let state = 'idle', p = 0;
        if (ev) {
          if (elapsed >= ev.t0 + ev.dur) state = 'done';
          else if (elapsed >= ev.t0) { state = 'play'; p = (elapsed - ev.t0) / ev.dur; }
          else state = 'wait';
        }
        if (state === 'play') {
          curve(0, 1, 0.25, 3);
          curve(0, p, 1, 3.6);
          const dx = X(p), dy = Y(pitchAt(T.points, p));
          c.fillStyle = col;
          c.beginPath(); c.arc(dx, dy, 5.4, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.92)'; c.lineWidth = 1.6;
          c.beginPath(); c.arc(dx, dy, 8.4, 0, Math.PI * 2); c.stroke();
          // vertical playhead line
          c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1;
          c.beginPath(); c.moveTo(dx, top); c.lineTo(dx, H - bottom); c.stroke();
        } else if (state === 'done') {
          curve(0, 1, 1, 3.6);
        } else if (state === 'wait') {
          curve(0, 1, 0.32, 3);
        } else {
          curve(0, 1, 0.8, 3);
        }
        // label under the curve: pinyin + tone mark
        c.fillStyle = col;
        c.font = '700 13px system-ui, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.fillText(s.py + ' ' + TONE_MARK[s.tone], x0 + segW / 2, H - 6);
      }
    }

    function buildSchedule(phrase, play, timings) {
      if (play.kind === 'one') {
        const s = phrase.syllables[play.i];
        return [{ i: play.i, t0: 0, dur: (D.TONES[s.tone].dur || 0.45) * 1000 }];
      }
      if (timings) return timings.map((t) => ({ i: t.i, t0: t.t0 * 1000, dur: t.dur * 1000 }));
      return A.phraseTimings(phrase.syllables);            // device-voice approximation
    }

    function startLive(canvas, phrase, schedule) {
      stopLive();
      const wall0 = performance.now();
      const end = Math.max(0, ...schedule.map((e) => e.t0 + e.dur)) + 260;
      const tick = () => {
        if (!canvas.isConnected || cardEl.querySelector('.strip') !== canvas) { liveAnim = null; return; }
        const el = performance.now() - wall0;
        drawStrip(canvas, phrase, schedule, el);
        const cur = schedule.find((e) => el >= e.t0 && el < e.t0 + e.dur);
        cardEl.querySelectorAll('.syl').forEach((ch, i) => ch.classList.toggle('playing', !!cur && cur.i === i));
        if (el < end) liveAnim = requestAnimationFrame(tick);
        else { liveAnim = null; drawStrip(canvas, phrase, schedule, 1e9); }
      };
      liveAnim = requestAnimationFrame(tick);
    }

    // Animate a single mini contour (quiz tone buttons) with a riding dot.
    function animateMini(canvas, tone) {
      stopMini();
      const dur = ((D.TONES[tone] || {}).dur || 0.45) * 1000;
      const t0 = performance.now();
      const tick = () => {
        if (!canvas.isConnected) { miniAnim = null; return; }
        const el = performance.now() - t0;
        const p = Math.min(1, el / dur);
        drawContour(canvas, tone, { thick: 2.4, progress: p });
        if (p < 1) miniAnim = requestAnimationFrame(tick);
        else { miniAnim = null; drawContour(canvas, tone, { thick: 2.4 }); }
      };
      miniAnim = requestAnimationFrame(tick);
    }

    // Schedule for the recorded voice: spread syllables across the clip's
    // duration proportionally to their tone lengths, so the playhead sweeps
    // the strip in sync with the human voice.
    function voiceSchedule(phrase, durMs) {
      const ws = phrase.syllables.map((s) => (D.TONES[s.tone] || { dur: 0.45 }).dur);
      const total = ws.reduce((a, b) => a + b, 0) || 1;
      let cum = 0;
      return ws.map((w, i) => {
        const e = { i, t0: (cum / total) * durMs, dur: (w / total) * durMs };
        cum += w;
        return e;
      });
    }

    function startAudioLive(canvas, phrase, el) {
      stopLive();
      const estMs = phrase.syllables.reduce((a, s) => a + ((D.TONES[s.tone] || { dur: 0.45 }).dur * 0.42 + 0.2), 0) * 1000;
      const tick = () => {
        if (!canvas.isConnected || cardEl.querySelector('.strip') !== canvas) { liveAnim = null; return; }
        const durMs = (isFinite(el.duration) && el.duration > 0) ? el.duration * 1000 : estMs;
        const sched = voiceSchedule(phrase, durMs);
        const eMs = el.currentTime * 1000;
        drawStrip(canvas, phrase, sched, eMs);
        const cur = sched.find((e) => eMs >= e.t0 && eMs < e.t0 + e.dur);
        cardEl.querySelectorAll('.syl').forEach((ch, i) => ch.classList.toggle('playing', !!cur && cur.i === i));
        if (!el.ended && !el.paused) liveAnim = requestAnimationFrame(tick);
        else { liveAnim = null; drawStrip(canvas, phrase, sched, 1e9); }
      };
      liveAnim = requestAnimationFrame(tick);
    }

    // Play the recorded word: drives the live strip from the audio clock.
    // Fallbacks (no clip): device Mandarin voice → synthesized tone contours.
    function playWord(p) {
      const el = A.hasVoice(p.id) ? A.playVoice(p.id) : null;
      if (el) {
        card.pendingPlay = { kind: 'audio', el };
        renderLearn();
        return;
      }
      card.pendingPlay = { kind: 'all' };
      if (A.speak(p.hanzi)) card.timings = null;         // device voice: approximate sweep
      else card.timings = A.playPhrase(p.syllables);     // synthesized tones: exact timings
      renderLearn();
    }

    // Attach the strip for the current card view: animate if a playback was
    // requested (card.pendingPlay), otherwise draw it idle.
    function mountStrip() {
      const canvas = cardEl.querySelector('.strip');
      if (!canvas || !card) return;
      if (card.pendingPlay && card.pendingPlay.kind === 'audio') {
        const el = card.pendingPlay.el;
        card.pendingPlay = null;
        startAudioLive(canvas, card.phrase, el);
        return;
      }
      let sched = [];
      if (card.pendingPlay) {
        sched = buildSchedule(card.phrase, card.pendingPlay, card.timings || null);
        card.pendingPlay = null;
      }
      if (sched.length) startLive(canvas, card.phrase, sched);
      else { stopLive(); drawStrip(canvas, card.phrase, [], 0); }
    }

    function renderLearn() {
      const p = card.phrase;
      const idx = card.selIdx || 0;
      const s = p.syllables[idx];
      const T = D.TONES[s.tone];
      const voiceNote = A.hasVoice(p.id) ? 'recorded voice' : (A.hasDeviceVoice() ? 'device voice' : 'device voice unavailable — plays tones');
      cardEl.innerHTML = `
        <button class="x" id="card-x" title="close">✕</button>
        <div class="chip">${card.label}</div>
        <div class="hanzi ruby-h">${rubyHanzi(p)}</div>
        <div class="syls">${toneChips(p, idx)}</div>
        <div class="stripbox"><canvas class="strip"></canvas></div>
        <div class="curvemeta"><b style="color:${TONE_CSS[s.tone]}">${s.py}</b> · ${T.name} tone · ${T.desc}</div>
        <div class="en">${p.en}</div>
        <p class="note">${p.note}</p>
        <div class="cardrow">
          <button class="hbtn" id="card-voice">🔊 Hear word <small>(${voiceNote})</small></button>
          ${A.recognitionAvailable() ? '<button class="hbtn" id="card-mic">🎤 Say it</button>' : ''}
        </div>
        <div class="microw hidden" id="card-microw"></div>
        <div class="cardrow">
          <button class="big yellow" id="card-practice">${card.practiceText || (card.review ? 'PRACTICE THIS WORD ›' : 'PRACTICE THIS ORDER ›')}</button>
          <button class="hbtn" id="card-skip">later</button>
        </div>
        <p class="fine">🔊 Hear word plays a recorded Mandarin voice embedded in this file (offline), and the dot sweeps the tone strip with it. Tone contours are synthesized on this device. Say the word correctly with 🎤 Say it and you move on automatically. ${A.hasDeviceVoice() ? 'The device voice is your browser\'s Mandarin voice.' : ''} ${A.recognitionAvailable() ? 'Speech recognition is your browser\'s service and may use the internet.' : ''}${A.recognitionAvailable() && location.protocol === 'file:' ? ' Local file: browsers can\'t remember microphone permission for file:// pages, so they ask each time — opened from a web address it asks only once.' : ''}</p>`;
      mountStrip();
      cardEl.querySelector('#card-x').onclick = () => closeCard();
      cardEl.querySelector('#card-skip').onclick = () => closeCard();
      cardEl.querySelectorAll('.syl').forEach((b) => {
        b.onclick = () => {
          const i = +b.dataset.i;
          card.selIdx = i;
          A.playTone(p.syllables[i].tone);
          card.pendingPlay = { kind: 'one', i };
          renderLearn();
        };
      });
      cardEl.querySelector('#card-voice').onclick = () => playWord(p);
      const micB = cardEl.querySelector('#card-mic');
      if (micB) micB.onclick = () => startMic();
      cardEl.querySelector('#card-practice').onclick = () => startQuiz();
    }

    // Speech-recognition result handler for the current card (also a test hook).
    // Correct pronunciation completes the card: the order is served / the word
    // is found and the game advances automatically after a short confirmation.
    function onMicAlts(alts) {
      if (!card) return;
      const row = cardEl.querySelector('#card-microw');
      const micB = cardEl.querySelector('#card-mic');
      const ok = alts.some((t) => D.speechMatches(card.phrase.hanzi, t));
      if (ok) {
        A.correct();
        const c = card;
        if (c._advancing) return;
        c._advancing = true;
        const next = c.review
          ? (D.GROCERY.some((g) => g.id === c.phrase.id) ? 'Adding it to your phrasebook…' : 'Nice!')
          : 'Serving your order…';
        if (row) row.innerHTML = `<span class="good">✓ heard “${alts[0]}” — ${next}</span>`;
        if (micB) micB.disabled = true;
        setTimeout(() => {
          if (card !== c) return;                        // card closed or replaced meanwhile
          closeCard();
          api.orderComplete(c.phrase, c.station, c.review);
        }, 1000);
      } else {
        A.wrong();
        if (row) row.innerHTML = `<span class="bad">heard “${alts[0] || '…'}” — try once more, or press PRACTICE THIS ${card.review ? 'WORD' : 'ORDER'}.</span>`;
        if (micB) micB.disabled = false;
      }
    }

    const MIC_ERR = {
      'not-allowed': 'Microphone permission was blocked — allow the mic for this page (lock icon in the address bar), then press Say it again.',
      'service-not-allowed': 'Speech recognition is not allowed in this browser right now.',
      'audio-capture': 'No microphone was found. The tone buttons still work offline.',
      'no-speech': 'Didn’t hear anything — press Say it and speak clearly.',
      'network': 'The browser’s speech service is unreachable (it may be online-only). The tone buttons still work offline.',
      'language-not-supported': 'This browser can’t recognise Mandarin (zh-CN). The tone buttons still work offline.',
      'aborted': '',
    };
    function startMic() {
      const row = cardEl.querySelector('#card-microw');
      const micB = cardEl.querySelector('#card-mic');
      if (!row || !micB) return;
      row.classList.remove('hidden');
      row.innerHTML = '<span class="dim">Listening… say it in Mandarin — a correct pronunciation moves you on</span>';
      micB.disabled = true;
      card._stopMic = A.listen({
        onResult(alts) { onMicAlts(alts); },
        onError(err) {
          const msg = MIC_ERR[err];
          if (msg !== undefined) {
            if (msg) row.innerHTML = `<span class="dim">${msg}</span>`;
          } else {
            row.innerHTML = `<span class="dim">Microphone unavailable (${err}). The tone buttons still work offline.</span>`;
          }
        },
        onEnd() { if (card && !card._advancing) micB.disabled = false; },
      });
    }

    // ---- quiz ----
    function startQuiz() {
      card.view = 'quiz';
      card.qi = 0;            // index over: syllables..., then meaning
      card.localRight = 0; card.localWrong = 0;
      card.feedback = null;
      card.meaningOpts = D.meaningOptions(card.phrase, 1234 + card.phrase.id.length * 77);
      renderQuiz();
    }

    function renderQuiz() {
      const p = card.phrase;
      const n = p.syllables.length;
      if (card.qi < n) {
        const s = p.syllables[card.qi];
        const fb = card.feedback;
        cardEl.innerHTML = `
          <button class="x" id="card-x" title="close">✕</button>
          <div class="chip">${card.label} · TONE ${card.qi + 1} / ${n}</div>
          <div class="quizq">Which tone is <b style="color:${TONE_CSS[s.tone]}">${s.py}</b> <span class="qh">${s.hanzi}</span>?</div>
          <div class="tonebtns">
            ${[1, 2, 3, 4, 5].map((t) => `
              <button class="tonebtn ${fb && fb.pick === t ? (fb.ok ? 'right' : 'wrong') : ''} ${fb && !fb.ok && t === s.tone ? 'reveal' : ''}" data-t="${t}" style="--tc:${TONE_CSS[t]}">
                <span class="tm">${TONE_MARK[t]}</span><span class="tn">${D.TONES[t].name}</span>
                <canvas class="mini" width="70" height="26"></canvas>
              </button>`).join('')}
          </div>
          <div class="fb">${fb ? (fb.ok ? '<span class="good">✓ right — ' + D.TONES[s.tone].desc + '</span>' : '<span class="bad">not quite — ' + s.py + ' is the ' + D.TONES[s.tone].name + ' tone (' + D.TONES[s.tone].desc + ')</span>') : '<span class="dim">tap a tone to hear its contour, then pick one</span>'}</div>`;
        cardEl.querySelectorAll('.mini').forEach((cv) => drawContour(cv, +cv.parentElement.dataset.t, { thick: 2.4 }));
        // animate the contour of the tone that was just played
        if (card.miniPlay) {
          const mt = card.miniPlay.tone;
          card.miniPlay = null;
          const cv = cardEl.querySelector('.tonebtn[data-t="' + mt + '"] .mini');
          if (cv) animateMini(cv, mt);
        }
        cardEl.querySelector('#card-x').onclick = () => closeCard();
        cardEl.querySelectorAll('.tonebtn').forEach((b) => {
          b.onclick = () => {
            const pick = +b.dataset.t;
            if (card.feedback) return;                     // locked during feedback
            const ok = pick === s.tone;
            card.feedback = { pick, ok };
            card.miniPlay = { tone: s.tone };
            if (ok) { card.localRight++; api.toneResult(true); A.playTone(s.tone); A.correct(); }
            else { card.localWrong++; api.toneResult(false); A.playTone(s.tone); A.wrong(); }
            renderQuiz();
            setTimeout(() => {
              if (!card) return;
              card.feedback = null; card.qi++;
              renderQuiz();
            }, ok ? 750 : 1500);
          };
        });
      } else if (card.qi === n) {
        const fb = card.feedback;
        cardEl.innerHTML = `
          <button class="x" id="card-x" title="close">✕</button>
          <div class="chip">${card.label} · MEANING</div>
          <div class="quizq">What does <span class="qh">${p.hanzi}</span> mean?</div>
          <div class="optbtns">
            ${card.meaningOpts.map((o, i) => `<button class="opt ${fb && fb.pick === i ? (fb.ok ? 'right' : 'wrong') : ''} ${fb && !fb.ok && o === p.en ? 'reveal' : ''}" data-i="${i}">${o}</button>`).join('')}
          </div>
          <div class="fb">${fb ? (fb.ok ? '<span class="good">✓ yes — ' + p.en + '</span>' : '<span class="bad">not quite — ' + p.hanzi + ' means “' + p.en + '”</span>') : '<span class="dim">pick the meaning</span>'}</div>`;
        cardEl.querySelector('#card-x').onclick = () => closeCard();
        cardEl.querySelectorAll('.opt').forEach((b) => {
          b.onclick = () => {
            if (card.feedback) return;
            const i = +b.dataset.i;
            const ok = card.meaningOpts[i] === p.en;
            card.feedback = { pick: i, ok };
            if (ok) { card.localRight++; A.correct(); } else { card.localWrong++; A.wrong(); }
            renderQuiz();
            setTimeout(() => {
              if (!card) return;
              card.feedback = null; card.qi++;
              if (card.qi > n) renderDone(); else renderQuiz();
            }, ok ? 750 : 1500);
          };
        });
      } else {
        renderDone();
      }
    }

    function renderDone() {
      const p = card.phrase;
      card.view = 'done';
      cardEl.innerHTML = `
        <div class="chip">${card.label} · ${card.review ? 'LEARNED' : 'SERVED'}</div>
        <div class="done-mark">✓</div>
        <div class="hanzi small ruby-h">${rubyHanzi(p)}</div>
        <div class="syls">${toneChips(p, -1)}</div>
        <div class="stripbox"><canvas class="strip"></canvas></div>
        <div class="en">${p.en}</div>
        <p class="note">${card.localRight} right · ${card.localWrong} to review</p>
        <div class="cardrow">
          <button class="big yellow" id="card-back">${card.backText || 'BACK TO THE MARKET ›'}</button>
        </div>`;
      mountStrip();
      cardEl.querySelectorAll('.syl').forEach((b) => {
        b.onclick = () => {
          const i = +b.dataset.i;
          A.playTone(p.syllables[i].tone);
          card.pendingPlay = { kind: 'one', i };
          renderDone();
        };
      });
      cardEl.querySelector('#card-back').onclick = () => {
        const c = card;
        closeCard();
        api.orderComplete(c.phrase, c.station, c.review);
      };
    }

    function openCard(opts) {
      card = { phrase: opts.phrase, station: opts.station, review: !!opts.review, label: opts.label, selIdx: 0, view: 'learn',
               backText: opts.backText, practiceText: opts.practiceText };
      cardWrap.classList.remove('hidden');
      // opening a word plays its recorded pronunciation automatically (the
      // open click is a user gesture, so the audio is allowed to start)
      if (A.hasVoice(opts.phrase.id)) card.pendingPlay = { kind: 'audio', el: A.playVoice(opts.phrase.id) };
      renderLearn();
    }
    function closeCard() {
      if (card && card._stopMic) { try { card._stopMic(); } catch (e) {} }
      stopLive(); stopMini(); A.stopVoice();
      card = null;
      cardWrap.classList.add('hidden');
    }
    function cardOpen() { return !!card; }
    function cardView() { return card ? { view: card.view, qi: card.qi, phrase: card.phrase.id, review: card.review } : null; }

    // ================= PHRASEBOOK =================
    const pbWrap = el('div', 'modal hidden', root);
    const pbEl = el('div', 'panel card wide', pbWrap);
    let pbList = [];
    function pbRow(p) {
      return `
        <div class="pbrow">
          <div class="pb-main">
            <b class="pbhz">${p.hanzi}</b>
            <div class="syls small">${p.syllables.map((s) => `<button class="syl" data-ph="${p.id}" data-t="${s.tone}" style="--tc:${TONE_CSS[s.tone]}"><span class="py">${s.py}</span><i>${TONE_MARK[s.tone]}</i></button>`).join('')}</div>
            <span class="dim">${p.en}</span>
          </div>
          <button class="hbtn pb-say" data-ph="${p.id}">🔊</button>
        </div>`;
    }
    function showPhrasebook(learned, grocery) {
      grocery = grocery || [];
      pbList = [...learned, ...grocery];
      pbWrap.classList.remove('hidden');
      const body = [
        learned.length ? '<div class="pbsub">NIGHT MARKET PHRASES</div>' + learned.map(pbRow).join('') : '',
        grocery.length ? '<div class="pbsub">SUPERMARKET WORDS</div>' + grocery.map(pbRow).join('') : '',
        (!learned.length && !grocery.length) ? '<p class="dim">No words yet — serve an order at a lit stall or explore the supermarket to collect words.</p>' : '',
      ].join('');
      pbEl.innerHTML = `
        <button class="x" id="pb-x">✕</button>
        <div class="chip">PHRASEBOOK</div>
        ${body}
        <p class="fine">Tap a syllable to hear its tone contour · 🔊 plays the whole word with your device voice if available.</p>`;
      pbEl.querySelector('#pb-x').onclick = () => pbWrap.classList.add('hidden');
      pbEl.querySelectorAll('.syl').forEach((b) => { b.onclick = () => A.playTone(+b.dataset.t); });
      pbEl.querySelectorAll('.pb-say').forEach((b) => {
        b.onclick = () => {
          const p = pbList.find((x) => x.id === b.dataset.ph);
          if (!p) return;
          if (!A.playVoice(p.id) && !A.speak(p.hanzi)) A.playPhrase(p.syllables);
        };
      });
    }

    // ================= RESULTS =================
    const resWrap = el('div', 'modal hidden', root);
    const resEl = el('div', 'panel card wide', resWrap);
    function showResults(stats) {
      resWrap.classList.remove('hidden');
      const acc = stats.toneRight + stats.toneWrong > 0 ? Math.round(stats.toneRight / (stats.toneRight + stats.toneWrong) * 100) : 100;
      resEl.innerHTML = `
        <div class="chip">EVENING COMPLETE</div>
        <h2 class="done-title"><span class="good">ALL SIX ORDERS SERVED</span></h2>
        <div class="stats">
          <div><b>${stats.orders} / ${stats.total}</b><span class="dim">orders</span></div>
          <div><b>${acc}%</b><span class="dim">tone accuracy</span></div>
          <div><b>${stats.time}</b><span class="dim">minutes on the lane</span></div>
        </div>
        <p class="dim">The market keeps going — revisit any stall to review a phrase.</p>
        <div class="cardrow">
          <button class="big yellow" id="res-keep">KEEP WALKING ›</button>
          <button class="hbtn" id="res-again">START OVER</button>
        </div>`;
      resEl.querySelector('#res-keep').onclick = () => resWrap.classList.add('hidden');
      resEl.querySelector('#res-again').onclick = () => { resWrap.classList.add('hidden'); api.start(true); };
    }

    // ================= HELP =================
    const helpWrap = el('div', 'modal hidden', root);
    const helpEl = el('div', 'panel card wide', helpWrap);
    helpEl.innerHTML = `
      <button class="x" id="help-x">✕</button>
      <div class="chip">HOW THE MARKET WORKS</div>
      <h3 class="help-h">Learn Mandarin by serving orders</h3>
      <table class="helptable">
        <tr><td>Walk</td><td>WASD / arrow keys, or tap the street</td></tr>
        <tr><td>Order</td><td>a gold marker floats over the next stall — walk up and open the order (E or the button)</td></tr>
        <tr><td>Tones</td><td>each syllable has a colour and a pitch contour: 1st ˉ flat · 2nd ˊ rising · 3rd ˇ dipping · 4th ˋ falling · neutral · light</td></tr>
        <tr><td>Practice</td><td>hear each syllable, then match its tone and meaning — or press 🎤 Say it and pronounce it correctly to move on automatically</td></tr>
        <tr><td>Phrasebook</td><td>collected phrases and supermarket words, saved in this browser</td></tr>
        <tr><td>Supermarket</td><td>walk to the end of the street (入口) and step inside — click any product or sign for its word, tones and pronunciation</td></tr>
        <tr><td>Keys</td><td>E open · F fullscreen · Esc close</td></tr>
      </table>
      <p class="fine">Tone contours are synthesized on this device with Web Audio — they work offline in this single file. The optional “Hear word” voice is your device's Mandarin voice (if installed). The optional 🎤 “Say it” uses your browser's speech recognition, which may send audio to an online service and needs microphone permission.</p>`;
    helpEl.querySelector('#help-x').onclick = () => helpWrap.classList.add('hidden');

    // ================= HUD updates =================
    function updateHud(info) {
      // info: { mission, missionIndex, missionCount, stationLabel, prompt, fps, doneCount }
      if (info.mission) {
        missionL.innerHTML = `<small>ORDER ${info.missionIndex + 1} / ${info.missionCount} · ${info.stationLabel}</small><b>${info.mission.task}</b>`;
      } else {
        missionL.innerHTML = `<small>ALL ORDERS SERVED · FREE EXPLORE</small><b>Stalls to review, supermarket words to find (${info.foundGrocery || 0} / ${info.groceryTotal || 15})</b>`;
      }
      let dots = '';
      for (let i = 0; i < info.missionCount; i++) dots += `<i class="${i < info.doneCount ? 'on' : ''}"></i>`;
      dotsL.innerHTML = dots;
      fpsL.textContent = info.fps + ' fps';
      if (info.prompt) { promptB.textContent = info.prompt; promptB.classList.remove('hidden'); }
      else promptB.classList.add('hidden');
    }

    function toast(html, ms) {
      let t = root.querySelector('.toast');
      if (!t) t = el('div', 'hud panel toast hidden', root);
      t.innerHTML = html;
      t.classList.remove('hidden');
      clearTimeout(toast._t);
      if (ms !== 0) toast._t = setTimeout(() => t.classList.add('hidden'), ms || 2200);
    }

    return {
      title, hud, cardWrap, pbWrap, resWrap, helpWrap,
      hideTitle: () => title.classList.add('hidden'),
      showTitle: () => title.classList.remove('hidden'),
      showHud: () => hud.classList.remove('hidden'),
      hideHud: () => hud.classList.add('hidden'),
      updateHud, toast, drawMinimap,
      _micHeard: onMicAlts,
      openCard, closeCard, cardOpen, cardView,
      startQuiz,
      showPhrasebook, showResults,
      hideHelp: () => helpWrap.classList.add('hidden'),
      isHelpOpen: () => !helpWrap.classList.contains('hidden'),
      closeAllModals: () => { closeCard(); pbWrap.classList.add('hidden'); helpWrap.classList.add('hidden'); },
      setStartLabel: (txt) => { startB.innerHTML = txt; },
    };
  }

  return { create, drawContour, TONE_CSS, TONE_MARK };
})();
