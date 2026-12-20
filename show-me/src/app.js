// Show Me — app glue: question landing, sim stage, controls, standalone export.
// Runs inside the shell (index.html): reads #app-config (null on the live app,
// JSON in an exported file), builds the whole UI in JS, and exports itself.
(function () {
  const SM = window.SM;
  const Parse = SM.Parse, Sim = SM.Sim, Render = SM.Render;

  const canvas = document.getElementById('gl');
  const view = Render.create(canvas);

  // --- embedded config (exported files boot straight into their own setup) ---
  let embedded = null;
  try {
    const raw = (document.getElementById('app-config') || {}).textContent || '';
    const t = raw.trim();
    if (t && t !== 'null') embedded = JSON.parse(t);
  } catch (e) { embedded = null; }
  if (embedded && !(embedded.cars >= 4)) embedded = null;

  // --- state ------------------------------------------------------------------
  let sim = null;
  let config = null;            // { question, cars, autoBrake }
  let stage = false;            // false = landing, true = sim running
  let autoBrakeAt = -1;         // sim time at which to auto-brake (autoBrake configs)
  let nextExplainAt = 0;

  // --- tiny DOM helper ---------------------------------------------------------
  function el(tag, cls, parent, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    (parent || document.body).appendChild(n);
    return n;
  }

  // ============================== UI ==============================
  const ui = el('div', '', document.body || document.body);
  ui.id = 'ui';

  // ---- landing ---------------------------------------------------------------
  const landing = el('div', 'landing', ui);
  el('div', 'chip', landing, '01&ensp;<i>//</i>&ensp;TRAFFIC LOOP');
  el('h1', '', landing, 'SHOW<em>ME</em>');
  el('p', 'tag', landing, 'Ask a question. Watch it happen.<br>Share it as one file.');
  const form = el('form', 'askrow', landing);
  const qInput = el('input', 'q', form);
  qInput.type = 'text';
  qInput.placeholder = 'Why does traffic jam when nobody crashed?';
  qInput.autocomplete = 'off';
  qInput.spellcheck = false;
  qInput.setAttribute('aria-label', 'Your question');
  const askBtn = el('button', 'big yellow', form, 'SHOW ME&ensp;›');
  askBtn.type = 'submit';
  const suggest = el('div', 'suggest hidden', landing);
  const examples = el('div', 'examples', landing);
  el('span', 'dim exlabel', examples, 'Try:');
  for (const ex of ['Why does traffic jam when nobody crashed?', 'Show me 30 cars', 'What happens when one car brakes?']) {
    const c = el('button', 'ex', examples, ex);
    c.type = 'button';
    c.onclick = () => { qInput.value = ex; submit(ex, false); };
  }
  const foot = el('div', 'foot dim', landing, 'Local simulation · works offline · download your setup as one HTML file');

  // ---- stage -----------------------------------------------------------------
  const stageEl = el('div', 'stage hidden', ui);

  const topbar = el('div', 'hud panel topbar', stageEl);
  el('div', 'chip', topbar, '01&ensp;<i>//</i>&ensp;TRAFFIC LOOP');
  const ask2 = el('form', 'askrow compact', topbar);
  const qInput2 = el('input', 'q', ask2);
  qInput2.type = 'text';
  qInput2.autocomplete = 'off';
  qInput2.spellcheck = false;
  qInput2.setAttribute('aria-label', 'Ask another traffic question');
  qInput2.placeholder = 'Try "show me 12 cars"';
  const askBtn2 = el('button', 'hbtn gold', ask2, 'SHOW ME');
  askBtn2.type = 'submit';
  const suggest2 = el('div', 'suggest hidden', stageEl);
  const fpsEl = el('span', 'dim fps', topbar, '-- fps');
  const fsB = el('button', 'hbtn', topbar, '⛶');
  fsB.title = 'fullscreen';
  fsB.onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else { const p = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
  };
  document.addEventListener('fullscreenchange', () => { fsB.textContent = document.fullscreenElement ? '🗗' : '⛶'; });

  const bottom = el('div', 'bottom', stageEl);
  const say = el('div', 'hud panel say', bottom, '');
  const controls = el('div', 'hud panel controls', bottom);
  const minusB = el('button', 'ctl', controls, '−');
  minusB.title = 'fewer cars';
  const countL = el('span', 'count', controls, '30 cars');
  const plusB = el('button', 'ctl', controls, '+');
  plusB.title = 'more cars';
  const brakeB = el('button', 'ctl brake', controls, 'BRAKE ONE CAR');
  const resetB = el('button', 'ctl', controls, 'RESET');
  const dlB = el('button', 'ctl yellow', controls, '⬇ DOWNLOAD HTML');

  // ============================== logic ==============================
  function showSuggestion(text) {
    const target = stage ? suggest2 : suggest;
    target.textContent = text;
    target.classList.remove('hidden');
    clearTimeout(showSuggestion._t);
    showSuggestion._t = setTimeout(() => target.classList.add('hidden'), 6000);
  }

  function enterStage() {
    if (stage) return;
    stage = true;
    landing.classList.add('hidden');
    stageEl.classList.remove('hidden');
  }

  function applyConfig(cfg, opts) {
    config = cfg;
    const sameCars = sim && sim.n === cfg.cars;
    if (!sim) sim = Sim.createSim({ cars: cfg.cars, seed: 1 });
    else if (!sameCars) Sim.setCars(sim, cfg.cars);
    else if (opts && opts.reset) Sim.setCars(sim, cfg.cars);
    // arm the auto-brake demo if the question was about braking
    autoBrakeAt = cfg.autoBrake ? 2.0 : -1;
    if (opts && opts.keepTime && cfg.autoBrake) autoBrakeAt = sim.t + 2.0;
    enterStage();
    qInput2.value = cfg.question;
    countL.textContent = sim.n + ' cars';
    updateExplain(true);
  }

  function submit(text, keepTime) {
    const r = Parse.interpret(text);
    if (!r.ok) { showSuggestion(r.suggestion); return false; }
    applyConfig(r.config, { keepTime: !!keepTime });
    return true;
  }

  form.addEventListener('submit', (ev) => { ev.preventDefault(); submit(qInput.value, false); });
  ask2.addEventListener('submit', (ev) => { ev.preventDefault(); submit(qInput2.value, true); });

  function setCars(n) {
    if (!sim) return;
    Sim.setCars(sim, n);
    config.cars = sim.n;
    countL.textContent = sim.n + ' cars';
    autoBrakeAt = config.autoBrake ? 2.0 : -1;
    updateExplain(true);
  }
  minusB.onclick = () => setCars(sim.n - 1);
  plusB.onclick = () => setCars(sim.n + 1);
  brakeB.onclick = () => { if (sim) { Sim.brake(sim); autoBrakeAt = -1; updateExplain(true); } };
  resetB.onclick = () => { if (sim) { Sim.setCars(sim, sim.n); autoBrakeAt = config.autoBrake ? 2.0 : -1; updateExplain(true); } };

  function updateExplain(force) {
    if (!sim) return;
    const now = performance.now();
    if (!force && now < nextExplainAt) return;
    nextExplainAt = now + 450;
    say.textContent = Sim.explain(sim);
  }

  // --- standalone export ---------------------------------------------------------
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function buildExportHtml() {
    const cfg = { v: 1, question: config.question, cars: sim.n, autoBrake: !!config.autoBrake };
    const cfgJson = JSON.stringify(cfg).replace(/</g, '\\u003c');
    const css = document.getElementById('sm-style').textContent;
    const core = document.getElementById('showme-core').textContent;
    const S = '<' + '/script>';
    const title = 'Show Me — ' + (config.question || 'traffic loop').slice(0, 90);
    return [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">',
      '<title>' + esc(title) + '</title>',
      '<style id="sm-style">' + css + '</style>',
      '</head>',
      '<body>',
      '<canvas id="gl"></canvas>',
      '<script id="app-config" type="application/json">' + cfgJson + S,
      '<script id="showme-core" type="text/plain">' + core + S,
      '<script>new Function(document.getElementById("showme-core").textContent)();' + S,
      '</body>',
      '</html>',
      '',
    ].join('\n');
  }

  dlB.onclick = () => {
    if (!sim) return;
    const html = buildExportHtml();
    const blob = new Blob([html], { type: 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'show-me-traffic-' + sim.n + '-cars' + (config.autoBrake ? '-brake' : '') + '.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  // --- main loop ---------------------------------------------------------------------
  let last = 0, acc = 0, fps = 0, fpsAcc = 0, fpsN = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const dt = Math.min((t - last) / 1000, 0.1);
    last = t;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }

    if (sim) {
      acc += dt;
      let guard = 6;
      while (acc >= Sim.DT && guard-- > 0) { acc -= Sim.DT; Sim.step(sim); }
      if (autoBrakeAt >= 0 && sim.t >= autoBrakeAt && !sim.everBraked && sim.brakeTimer <= 0) {
        Sim.brake(sim);
        autoBrakeAt = -1;
      }
      view.draw(sim, t / 1000);
      updateExplain(false);
      fpsEl.textContent = fps + ' fps';
    } else {
      // landing backdrop: an idle loop so the canvas is never dead
      if (!backdrop) backdrop = Sim.createSim({ cars: 22, seed: 4 });
      acc += dt;
      let guard = 6;
      while (acc >= Sim.DT && guard-- > 0) { acc -= Sim.DT; Sim.step(backdrop); }
      view.draw(backdrop, t / 1000);
    }
  }
  let backdrop = null;

  // --- boot ------------------------------------------------------------------------------
  if (embedded) {
    // exported file: start straight in the sim with its own settings
    sim = Sim.createSim({ cars: embedded.cars, seed: 1 });
    config = { question: embedded.question || 'Traffic loop', cars: embedded.cars, autoBrake: !!embedded.autoBrake };
    autoBrakeAt = config.autoBrake ? 2.0 : -1;
    enterStage();
    qInput2.value = config.question;
    countL.textContent = sim.n + ' cars';
    updateExplain(true);
  } else {
    landing.classList.remove('hidden');
  }

  // test hook
  window.SHOWME_EXPORT_HTML = buildExportHtml;
  window.SHOWME_DEBUG = () => ({
    stage, embedded: !!embedded, question: config ? config.question : null,
    cars: sim ? sim.n : 0, t: sim ? sim.t : 0, meanV: sim ? sim.stats.meanV : 0,
    slow: sim ? sim.stats.slow : 0, waveFormed: sim ? sim.waveFormed : false,
    everBraked: sim ? sim.everBraked : false, brakeTimer: sim ? sim.brakeTimer : 0,
    autoBrakeAt, explain: say.textContent,
  });

  requestAnimationFrame((t) => { last = t; loop(t); });
})();
