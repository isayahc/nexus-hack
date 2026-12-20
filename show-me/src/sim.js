// Show Me — traffic loop simulation (Intelligent Driver Model on a ring).
// Fixed-timestep, deterministic. No rendering, no DOM. Works in Node too.
//
// Each driver reacts to the car directly ahead: keeps a safe gap and brakes
// when the gap closes. At higher density that reaction is enough for a small
// slowdown to amplify into a stop-and-go wave that travels backward around
// the loop — a phantom traffic jam with no crash and no obstacle.
(function (root) {
  const SM = root.SM = root.SM || {};

  const LOOP_LEN = 420;        // loop length in metres
  const CAR_LEN = 4.2;         // metres
  const S0 = 1.6;              // minimum gap (m)
  const V0 = 16;               // desired speed (m/s) ~ 58 km/h
  const T_HEAD = 1.15;         // desired time headway (s)
  const A_MAX = 1.3;           // max acceleration (m/s^2)
  const B_COMF = 2.4;          // comfortable deceleration (m/s^2)
  const BRAKE_HOLD = 1.7;      // seconds a braked car is held at a stop
  const DT = 1 / 60;

  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createSim(opts) {
    opts = opts || {};
    const sim = {
      n: 0,
      seed: opts.seed === undefined ? 1 : opts.seed >>> 0,
      t: 0,
      cars: [],              // {x, v, a, braking, isBrakeCar}
      brakeTimer: 0,
      brakeCar: -1,
      events: [],            // 'brake' | 'release'
      // wave tracking
      everBraked: false,
      slowRun: 0,            // consecutive seconds with >= 3 slow cars after a brake
      waveFormed: false,
      stats: { meanV: V0, slow: 0, minV: V0, maxV: V0 },
    };
    setCars(sim, opts.cars === undefined ? 30 : opts.cars);
    return sim;
  }

  function setCars(sim, n) {
    n = Math.max(4, Math.min(60, Math.round(n)));
    const rng = makeRng(sim.seed);
    sim.n = n;
    sim.cars = [];
    sim.brakeTimer = 0;
    sim.brakeCar = -1;
    sim.everBraked = false;
    sim.slowRun = 0;
    sim.waveFormed = false;
    const spacing = LOOP_LEN / n;
    for (let i = 0; i < n; i++) {
      const jitter = (rng() - 0.5) * Math.min(1.2, spacing * 0.15);
      sim.cars.push({
        x: (i * spacing + jitter + LOOP_LEN) % LOOP_LEN,
        v: V0 * (0.92 + 0.08 * rng()),
        a: 0,
        braking: false,
        isBrakeCar: false,
      });
    }
    sim.cars.sort((p, q) => p.x - q.x);
    sim.t = 0;
    updateStats(sim);
  }

  // IDM acceleration for a car with gap s to its leader and closing speed dv
  function idm(v, s, dv) {
    s = Math.max(s, 0.1);
    const sStar = S0 + Math.max(0, v * T_HEAD + (v * dv) / (2 * Math.sqrt(A_MAX * B_COMF)));
    return A_MAX * (1 - Math.pow(v / V0, 4) - (sStar / s) * (sStar / s));
  }

  // Brake a specific car (default: car 0 in the sorted order — deterministic)
  function brake(sim, carIndex) {
    if (sim.brakeTimer > 0) return;
    if (carIndex === undefined) carIndex = 0;
    const car = sim.cars[carIndex % sim.n];
    sim.brakeCar = carIndex % sim.n;
    car.isBrakeCar = true;
    car.braking = true;
    sim.brakeTimer = BRAKE_HOLD;
    sim.everBraked = true;
    sim.events.push('brake');
  }

  function step(sim) {
    const cars = sim.cars, n = sim.n;
    if (sim.brakeTimer > 0) {
      sim.brakeTimer -= DT;
      if (sim.brakeTimer <= 0) {
        sim.brakeTimer = 0;
        if (sim.brakeCar >= 0 && cars[sim.brakeCar]) {
          cars[sim.brakeCar].braking = false;
          cars[sim.brakeCar].isBrakeCar = false;
        }
        sim.brakeCar = -1;
        sim.events.push('release');
      }
    }
    // accelerations (computed from current state, then integrated)
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      if (c.braking) { c.a = -B_COMF * 4; c.v = 0; continue; }
      const leader = cars[(i + 1) % n];
      let gap = leader.x - c.x;
      if (gap <= 0) gap += LOOP_LEN;            // wrap around the ring
      gap -= CAR_LEN;
      const dv = c.v - leader.v;
      c.a = idm(c.v, gap, dv);
    }
    for (let i = 0; i < n; i++) {
      const c = cars[i];
      if (c.braking) { c.v = 0; continue; }
      c.v = Math.max(0, c.v + c.a * DT);
      c.x = (c.x + c.v * DT) % LOOP_LEN;
    }
    sim.t += DT;
    updateStats(sim);
    // wave tracking: after a brake, does the slowdown persist around the loop?
    if (sim.everBraked && sim.brakeTimer <= 0) {
      if (sim.stats.slow >= 3) {
        sim.slowRun += DT;
        if (sim.slowRun >= 3.5) sim.waveFormed = true;
      } else if (!sim.waveFormed) {
        sim.slowRun = Math.max(0, sim.slowRun - DT * 0.5);
      }
    }
  }

  function updateStats(sim) {
    let sum = 0, slow = 0, minV = Infinity, maxV = 0;
    for (const c of sim.cars) {
      sum += c.v;
      if (c.v < 0.32 * V0) slow++;
      if (c.v < minV) minV = c.v;
      if (c.v > maxV) maxV = c.v;
    }
    sim.stats.meanV = sim.n ? sum / sim.n : 0;
    sim.stats.slow = slow;
    sim.stats.minV = sim.n ? minV : 0;
    sim.stats.maxV = maxV;
  }

  // One plain-language sentence describing what is happening right now.
  function explain(sim) {
    const n = sim.n;
    const { meanV, slow } = sim.stats;
    if (sim.brakeTimer > 0) {
      return `One driver hit the brakes — watch the car behind react, then the one behind that.`;
    }
    if (sim.waveFormed) {
      return `One moment of braking rippled backward around the loop: each driver reacted a little late, so the jam keeps circling even though the road is clear.`;
    }
    if (slow >= 3) {
      return `A slow patch is forming — cars bunch up behind it as each driver reacts to the gap ahead.`;
    }
    if (sim.everBraked && meanV > 0.75 * V0) {
      return `The slowdown faded: with this much space between cars, everyone got back up to speed.`;
    }
    if (n >= 22) {
      return `With ${n} cars this close together, everyone is holding a tight gap — one small reaction is enough to start a chain of braking.`;
    }
    return `With ${n} cars on the loop, everyone holds an even gap and traffic keeps rolling.`;
  }

  SM.Sim = {
    LOOP_LEN, CAR_LEN, V0, DT, BRAKE_HOLD,
    createSim, setCars, brake, step, explain,
  };
})(typeof window !== 'undefined' ? window : globalThis);
