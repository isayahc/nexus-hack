// Show Me — question interpreter.
// Local, deterministic, offline: turns a plain-language question into a
// traffic scenario. Unsupported questions get a concrete suggestion instead.
// Works in browser and Node (tools/verify.mjs).
(function (root) {
  const SM = root.SM = root.SM || {};

  const TRAFFIC_WORDS = /\b(traffic|jam|jams|jammed|cars?|vehicles?|road|roads|highway|freeway|motorway|loop|commute|driv(e|er|ers|ing)|brak(e|es|ing)|slowdown|phantom|bottleneck|congest(ion|ed)?)\b/i;
  const BRAKE_WORDS = /\b(brak(e|es|ing)|slam(s|med)?|stops?|stopped|hit the brakes|one (car|driver)|suddenly|emergency)\b/i;

  const MIN_CARS = 4, MAX_CARS = 60, DEFAULT_CARS = 30;

  function extractCars(text) {
    // "show me 30 cars", "what happens with 12 cars", "20 vehicles", "show 45"
    let m = text.match(/\b(\d{1,3})\s*(?:cars?|vehicles?|drivers?)\b/i);
    if (!m) m = text.match(/\b(?:show|use|with|make it|try)\s+(?:me\s+)?(\d{1,3})\b/i);
    if (!m) m = text.match(/\b(\d{1,3})\s*(?:on the|around|in the|traffic|loop)\b/i);
    if (!m) return null;
    return Math.max(MIN_CARS, Math.min(MAX_CARS, parseInt(m[1], 10)));
  }

  // interpret(text) -> { ok, config?, suggestion?, why? }
  function interpret(text) {
    const q = String(text == null ? '' : text).trim();
    if (!q) {
      return { ok: false, suggestion: 'Ask a traffic question — try "Why does traffic jam when nobody crashed?" or "Show me 30 cars".' };
    }
    const cars = extractCars(q);
    const traffic = TRAFFIC_WORDS.test(q);
    if (!traffic && cars === null) {
      return { ok: false, suggestion: 'Show Me only knows traffic loops so far. Try "Why does traffic jam when nobody crashed?" or "Show me 30 cars".' };
    }
    const autoBrake = BRAKE_WORDS.test(q);
    return {
      ok: true,
      config: {
        question: q,
        cars: cars === null ? DEFAULT_CARS : cars,
        autoBrake,
      },
    };
  }

  SM.Parse = { interpret, extractCars, MIN_CARS, MAX_CARS, DEFAULT_CARS };
})(typeof window !== 'undefined' ? window : globalThis);
