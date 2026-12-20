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
        <p class="tag">Learn Mandarin one order at a time.<br>Walk the market, hear the tones, serve six orders.</p>
        <div class="row">
          <button class="big yellow" id="btn-start">START THE EVENING&ensp;›</button>
          <button class="big ghost" id="btn-help">?</button>
        </div>
        <p class="sub">Sound is synthesized offline · no install · works in one file</p>
      </div>`;
    const startB = title.querySelector('#btn-start');
    startB.onclick = () => api.start(false);
    title.querySelector('#btn-help').onclick = () => api.help();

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
    btn('📖 PHRASEBOOK', 'learned phrases', () => api.phrasebook());
    btn('⛶', 'fullscreen', () => api.fullscreen());
    btn('?', 'help', () => api.help());

    const promptB = el('button', 'prompt hidden', hud, '');
    promptB.onclick = () => api.promptAction();
    const hint = el('div', 'hint dim', hud, 'WASD / arrows or tap the street to walk · walk up to a lit stall');

    // ================= PHRASE CARD =================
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

    // Attach the strip for the current card view: animate if a playback was
    // requested (card.pendingPlay), otherwise draw it idle.
    function mountStrip() {
      const canvas = cardEl.querySelector('.strip');
      if (!canvas || !card) return;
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
      const voiceNote = A.hasDeviceVoice() ? 'device voice' : 'device voice unavailable — plays tones';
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
          <button class="big yellow" id="card-practice">${card.review ? 'PRACTICE AGAIN ›' : 'PRACTICE THIS ORDER ›'}</button>
          <button class="hbtn" id="card-skip">later</button>
        </div>
        <p class="fine">Tone audio is synthesized on this device (offline) — the dot rides each pitch contour as it plays. ${A.hasDeviceVoice() ? 'The word voice is your device\'s Mandarin voice.' : ''} ${A.recognitionAvailable() ? 'Speech recognition is your browser\'s service and may use the internet.' : ''}</p>`;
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
      cardEl.querySelector('#card-voice').onclick = () => {
        card.pendingPlay = { kind: 'all' };
        if (A.speak(p.hanzi)) card.timings = null;         // device voice: approximate sweep
        else card.timings = A.playPhrase(p.syllables);     // synthesized tones: exact timings
        renderLearn();
      };
      const micB = cardEl.querySelector('#card-mic');
      if (micB) micB.onclick = () => startMic();
      cardEl.querySelector('#card-practice').onclick = () => startQuiz();
    }

    function startMic() {
      const row = cardEl.querySelector('#card-microw');
      const micB = cardEl.querySelector('#card-mic');
      if (!row || !micB) return;
      row.classList.remove('hidden');
      row.innerHTML = '<span class="dim">Listening… say it in Mandarin</span>';
      micB.disabled = true;
      card._stopMic = A.listen({
        onResult(alts) {
          const ok = alts.some((t) => D.speechMatches(card.phrase.hanzi, t));
          row.innerHTML = ok
            ? `<span class="good">✓ heard “${alts[0]}” — nice!</span>`
            : `<span class="bad">heard “${alts[0] || '…'}” — try once more, or tap a syllable to hear its tone.</span>`;
          if (ok) A.correct(); else A.wrong();
        },
        onError(err) {
          row.innerHTML = `<span class="dim">Microphone unavailable (${err}). The tone buttons still work offline.</span>`;
        },
        onEnd() { micB.disabled = false; },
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
        <div class="chip">${card.label} · SERVED</div>
        <div class="done-mark">✓</div>
        <div class="hanzi small ruby-h">${rubyHanzi(p)}</div>
        <div class="syls">${toneChips(p, -1)}</div>
        <div class="stripbox"><canvas class="strip"></canvas></div>
        <div class="en">${p.en}</div>
        <p class="note">${card.localRight} right · ${card.localWrong} to review</p>
        <div class="cardrow">
          <button class="big yellow" id="card-back">BACK TO THE MARKET ›</button>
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
      card = { phrase: opts.phrase, station: opts.station, review: !!opts.review, label: opts.label, selIdx: 0, view: 'learn' };
      cardWrap.classList.remove('hidden');
      renderLearn();
    }
    function closeCard() {
      if (card && card._stopMic) { try { card._stopMic(); } catch (e) {} }
      stopLive(); stopMini();
      card = null;
      cardWrap.classList.add('hidden');
    }
    function cardOpen() { return !!card; }
    function cardView() { return card ? { view: card.view, qi: card.qi, phrase: card.phrase.id, review: card.review } : null; }

    // ================= PHRASEBOOK =================
    const pbWrap = el('div', 'modal hidden', root);
    const pbEl = el('div', 'panel card wide', pbWrap);
    function showPhrasebook(learned) {
      pbWrap.classList.remove('hidden');
      const list = learned.map((p) => `
        <div class="pbrow">
          <div class="pb-main">
            <b class="pbhz">${p.hanzi}</b>
            <div class="syls small">${p.syllables.map((s) => `<button class="syl" data-ph="${p.id}" data-t="${s.tone}" style="--tc:${TONE_CSS[s.tone]}"><span class="py">${s.py}</span><i>${TONE_MARK[s.tone]}</i></button>`).join('')}</div>
            <span class="dim">${p.en}</span>
          </div>
          <button class="hbtn pb-say" data-ph="${p.id}">🔊</button>
        </div>`).join('');
      pbEl.innerHTML = `
        <button class="x" id="pb-x">✕</button>
        <div class="chip">PHRASEBOOK</div>
        ${learned.length ? list : '<p class="dim">No phrases yet — serve an order at a lit stall to collect one.</p>'}
        <p class="fine">Tap a syllable to hear its tone contour · 🔊 plays the whole phrase with your device voice if available.</p>`;
      pbEl.querySelector('#pb-x').onclick = () => pbWrap.classList.add('hidden');
      pbEl.querySelectorAll('.syl').forEach((b) => { b.onclick = () => A.playTone(+b.dataset.t); });
      pbEl.querySelectorAll('.pb-say').forEach((b) => {
        b.onclick = () => {
          const p = D.phraseById(b.dataset.ph);
          if (!A.speak(p.hanzi)) A.playPhrase(p.syllables);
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
        <tr><td>Practice</td><td>hear each syllable, then match its tone and meaning</td></tr>
        <tr><td>Phrasebook</td><td>collected phrases, saved in this browser</td></tr>
      </table>
      <p class="fine">Tone contours are synthesized on this device with Web Audio — they work offline in this single file. The optional “Hear word” voice is your device's Mandarin voice (if installed). The optional 🎤 “Say it” uses your browser's speech recognition, which may send audio to an online service and needs microphone permission.</p>`;
    helpEl.querySelector('#help-x').onclick = () => helpWrap.classList.add('hidden');

    // ================= HUD updates =================
    function updateHud(info) {
      // info: { mission, missionIndex, missionCount, stationLabel, prompt, fps, doneCount }
      if (info.mission) {
        missionL.innerHTML = `<small>ORDER ${info.missionIndex + 1} / ${info.missionCount} · ${info.stationLabel}</small><b>${info.mission.task}</b>`;
      } else {
        missionL.innerHTML = `<small>ALL ORDERS SERVED</small><b>The market is yours — revisit any stall to review</b>`;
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
      updateHud, toast,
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
