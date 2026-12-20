// Factory Command — synthesized sound effects (WebAudio, no assets).
window.SCRAP = window.SCRAP || {};

SCRAP.Sfx = (() => {
  let ctx = null, master = null, muted = false;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.45;
    master.connect(ctx.destination);
  }
  function ready() {
    if (muted) return false;
    init();
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function blip(freq, dur, type, vol) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function build() { blip(520, 0.08, 'triangle', 0.06); blip(780, 0.1, 'triangle', 0.04); }
  function sell() { blip(300, 0.1, 'sawtooth', 0.04); }
  function ship() { blip(880, 0.08, 'sine', 0.06); setTimeout(() => blip(1320, 0.12, 'sine', 0.05), 70); }
  function alarm() {
    if (!ready()) return;
    for (let i = 0; i < 2; i++) setTimeout(() => blip(220, 0.12, 'square', 0.05), i * 160);
  }
  function repair() { blip(660, 0.09, 'triangle', 0.05); }
  function contract() {
    if (!ready()) return;
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'triangle', 0.07), i * 110));
  }
  function toggleMute() { muted = !muted; return muted; }

  return { build, sell, ship, alarm, repair, contract, toggleMute };
})();
