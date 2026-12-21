// YÈSHÌ 夜市 — audio: offline tone-contour synthesis + optional device voice/mic.
// Tone contours are synthesized with Web Audio (always available, no assets).
// Device voice (speechSynthesis) and speech recognition are optional browser
// features and may use online services — the UI labels them as such.
(function (root) {
  const SM = root.SCRAP = root.SCRAP || {};
  const D = SM.Data;

  let ctx = null, master = null, muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Hz for a normalized pitch level 0..1
  function hz(v) { return 105 + v * 115; }

  // Schedule one tone contour: two oscillators through a low-pass, pitch curve
  // following the Chao contour points. `when` = AudioContext time offset.
  // Returns its timing { t0, dur } (seconds) so visuals can sync to it.
  function playTone(tone, when) {
    const T = D.TONES[tone];
    if (!T) return null;
    const t0rel = when || 0;
    const timing = { t0: t0rel, dur: T.dur };
    const c = ensure();
    if (!c || muted) return timing;
    const t0 = c.currentTime + t0rel;
    const dur = T.dur;
    const curve = new Float32Array(T.points.length);
    for (let i = 0; i < T.points.length; i++) curve[i] = hz(T.points[i]);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.03);
    g.gain.setValueAtTime(0.22, t0 + dur - 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.2;

    const o1 = c.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueCurveAtTime(curve, t0, dur);
    const o2 = c.createOscillator();
    o2.type = 'triangle';
    const curve2 = new Float32Array(T.points.length);
    for (let i = 0; i < T.points.length; i++) curve2[i] = hz(T.points[i]) * 2;
    o2.frequency.setValueCurveAtTime(curve2, t0, dur);
    const g2 = c.createGain();
    g2.gain.value = 0.18;

    o1.connect(filter);
    o2.connect(g2); g2.connect(filter);
    filter.connect(g);
    g.connect(master);
    o1.start(t0); o2.start(t0);
    o1.stop(t0 + dur + 0.03); o2.stop(t0 + dur + 0.03);
    return timing;
  }

  // Play all syllables of a phrase in sequence.
  // Returns [{ i, t0, dur }] in seconds (relative to now) for visual sync.
  function playPhrase(syllables) {
    let when = 0.02;
    const out = [];
    for (let i = 0; i < syllables.length; i++) {
      const s = syllables[i];
      const t = playTone(s.tone, when) || { t0: when, dur: 0.45 };
      out.push({ i, t0: t.t0, dur: t.dur });
      when += (D.TONES[s.tone].dur || 0.45) + 0.08;
    }
    return out;
  }

  // Approximate per-syllable timing for device-voice playback (speechSynthesis
  // gives no word timings), so the live tone view can still sweep along.
  function phraseTimings(syllables, msPerSyllable) {
    const step = msPerSyllable || 520;
    return syllables.map((s, i) => ({ i, t0: i * step, dur: Math.round((D.TONES[s.tone].dur || 0.45) * 1000) }));
  }

  // ---- small UI sounds ---------------------------------------------------------
  function blip(freq, dur, type, vol) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function correct() { blip(660, 0.12, 'triangle', 0.08); setTimeout(() => blip(990, 0.18, 'triangle', 0.07), 90); }
  function wrong() { blip(180, 0.18, 'sawtooth', 0.06); }
  function ui() { blip(520, 0.05, 'sine', 0.04); }
  function fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.08), i * 110));
  }

  // ---- recorded pronunciation clips (embedded base64 mp3, fully offline) -----------
  let currentVoice = null;
  function voiceSrc(id) {
    return (SM.VOICE && SM.VOICE[id]) || null;
  }
  function hasVoice(id) { return !!voiceSrc(id); }
  function stopVoice() {
    if (currentVoice) {
      try { currentVoice.pause(); currentVoice.currentTime = 0; } catch (e) { /* ignore */ }
      currentVoice = null;
    }
  }
  // Start the recorded Mandarin pronunciation for `id`. Returns the Audio
  // element (caller can sync a playhead to its currentTime/duration) or null.
  function playVoice(id) {
    const src = voiceSrc(id);
    if (!src) return null;
    stopVoice();
    const a = new Audio(src);
    a.preload = 'auto';
    a.muted = muted;
    currentVoice = a;
    try { const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* autoplay policy */ }
    return a;
  }

  // ---- optional: device voice (speechSynthesis) -----------------------------------
  function zhVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    return vs.find((v) => /^zh([-_]|$)/i.test(v.lang) && /CN|Hans|Hanyu/i.test(v.lang + ' ' + v.name)) ||
           vs.find((v) => /^zh/i.test(v.lang)) || null;
  }
  function hasDeviceVoice() { return !!zhVoice(); }
  // Speak with the device voice. Returns false if unavailable (caller falls back
  // to synthesized tone contours).
  function speak(text) {
    const v = zhVoice();
    if (!v || muted) return false;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = v.lang; u.voice = v; u.rate = 0.78;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  // ---- optional: speech recognition -------------------------------------------------
  // One recognizer instance is reused for every "Say it" press (creating a new
  // instance each time makes some browsers re-prompt). Note: browsers cannot
  // remember microphone permission for file:// pages (opaque origin), so they
  // ask each time there; over http(s) they ask once and remember.
  let recognizer = null;
  function getRecognizer() {
    if (recognizer) return recognizer;
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) return null;
    recognizer = new Ctor();
    recognizer.lang = 'zh-CN';
    recognizer.interimResults = false;
    recognizer.maxAlternatives = 3;
    return recognizer;
  }
  function recognitionAvailable() {
    return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  function micPermission() {
    if (typeof navigator === 'undefined' || !navigator.permissions || !navigator.permissions.query) return Promise.resolve('unknown');
    return navigator.permissions.query({ name: 'microphone' }).then((s) => s.state).catch(() => 'unknown');
  }
  // listen({onResult(heardTexts), onError(msg), onEnd()}) -> stop()
  function listen(handlers) {
    const rec = getRecognizer();
    if (!rec) { handlers.onError && handlers.onError('unsupported'); return () => {}; }
    let done = false;
    rec.onresult = (ev) => {
      done = true;
      const alts = [];
      const res = ev.results[ev.results.length - 1];
      for (let i = 0; i < res.length; i++) alts.push(res[i].transcript);
      handlers.onResult && handlers.onResult(alts);
    };
    rec.onerror = (ev) => { done = true; handlers.onError && handlers.onError(ev.error || 'error'); };
    rec.onend = () => { handlers.onEnd && handlers.onEnd(done); };
    try {
      rec.start();
    } catch (e) {
      // InvalidStateError: previous session still finishing — abort and retry once
      if (e && e.name === 'InvalidStateError') {
        try { rec.abort(); rec.start(); }
        catch (e2) { handlers.onError && handlers.onError('start-failed'); return () => {}; }
      } else {
        handlers.onError && handlers.onError('start-failed');
        return () => {};
      }
    }
    return () => { try { rec.abort(); } catch (e) {} };
  }

  function toggleMute() {
    muted = !muted;
    if (currentVoice) currentVoice.muted = muted;
    return muted;
  }
  function isMuted() { return muted; }

  SM.Audio = {
    playTone, playPhrase, phraseTimings, correct, wrong, ui, fanfare,
    hasVoice, playVoice, stopVoice,
    hasDeviceVoice, speak, recognitionAvailable, micPermission, listen,
    toggleMute, isMuted, hz,
  };
})(typeof window !== 'undefined' ? window : globalThis);
