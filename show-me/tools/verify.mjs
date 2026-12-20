// Headless verification for Show Me's question interpreter + traffic model.
// Run: node tools/verify.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p) => readFileSync(join(here, '..', 'src', p), 'utf8');
globalThis.window = globalThis;
vm.runInThisContext(src('parse.js'));
vm.runInThisContext(src('sim.js'));
const { Parse, Sim } = SM;

let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!cond) failures++;
}
function run(sim, seconds) {
  const steps = Math.round(seconds / Sim.DT);
  for (let i = 0; i < steps; i++) Sim.step(sim);
  return sim;
}

console.log('\nQuestion interpreter');
{
  const cases = [
    ['Why does traffic jam when nobody crashed?', true, 30, false],
    ['Show me 30 cars', true, 30, false],
    ['show me 45 cars', true, 45, false],
    ['What happens when one car brakes?', true, 30, true],
    ['why do phantom jams happen with 20 cars on a highway', true, 20, false],
    ['show me 8 cars and slam the brakes', true, 8, true],
    ['show me 500 cars', true, 60, false],          // clamped
    ['show me 2 cars', true, 4, false],              // clamped
    ['What is the capital of France?', false],
    ['write me a poem about robots', false],
    ['', false],
  ];
  for (const [q, ok, cars, autoBrake] of cases) {
    const r = Parse.interpret(q);
    const pass = r.ok === ok && (!ok || (r.config.cars === cars && r.config.autoBrake === autoBrake));
    check(JSON.stringify(q), pass, r.ok ? `cars=${r.config.cars} autoBrake=${r.config.autoBrake}` : 'suggestion: ' + r.suggestion.slice(0, 48) + '…');
  }
}

console.log('\nTraffic model');
{
  // low density, no brake: stays smooth
  const low = run(Sim.createSim({ cars: 10, seed: 7 }), 60);
  check('10 cars, 60s: smooth flow', low.stats.meanV > 0.9 * Sim.V0 && low.stats.slow === 0,
    `mean ${low.stats.meanV.toFixed(1)}/${Sim.V0} m/s, slow ${low.stats.slow}`);

  // high density, no brake: steady (slow but even) flow — no jam yet
  const high = run(Sim.createSim({ cars: 30, seed: 7 }), 90);
  check('30 cars, no brake: steady flow (no jam yet)', high.stats.slow === 0 && high.stats.meanV > 5 && high.stats.meanV < 10,
    `mean ${high.stats.meanV.toFixed(1)} m/s, slow ${high.stats.slow}`);

  // brake at low density: recovers, no wave
  const lowB = Sim.createSim({ cars: 8, seed: 3 });
  run(lowB, 3);
  Sim.brake(lowB);
  run(lowB, 20);
  check('8 cars + brake: slowdown fades, wave never forms', !lowB.waveFormed && lowB.stats.meanV > 0.8 * Sim.V0 && lowB.stats.slow === 0,
    `mean ${lowB.stats.meanV.toFixed(1)}, slow ${lowB.stats.slow}, wave=${lowB.waveFormed}`);

  // brake at high density: wave forms, spreads, and outlives the braker
  const highB = Sim.createSim({ cars: 30, seed: 3 });
  run(highB, 3);
  Sim.brake(highB);
  const braker = highB.cars[0];
  run(highB, 5);
  const slowEarly = highB.stats.slow;
  run(highB, 10);
  const slowLate = highB.stats.slow;
  check('30 cars + brake: stop-and-go wave forms', highB.waveFormed && slowLate >= 6,
    `slow cars ${slowEarly} -> ${slowLate}, wave=${highB.waveFormed}`);
  check('wave spreads backward over time (more drivers caught)', slowLate > slowEarly,
    `slow ${slowEarly} at +5s -> ${slowLate} at +15s`);
  check('phantom: braker recovered while jam persists', braker.v > 0.5 * Sim.V0 && highB.stats.slow >= 6,
    `braker ${braker.v.toFixed(1)} m/s, slow cars ${highB.stats.slow}`);

  // determinism
  const a = run(Sim.createSim({ cars: 30, seed: 11 }), 20);
  const b = run(Sim.createSim({ cars: 30, seed: 11 }), 20);
  const same = a.cars.every((c, i) => c.x === b.cars[i].x && c.v === b.cars[i].v);
  check('deterministic: same seed -> identical state', same && a.stats.meanV === b.stats.meanV);

  // changing car count keeps simulation valid
  const ch = Sim.createSim({ cars: 30, seed: 5 });
  run(ch, 5);
  Sim.setCars(ch, 12);
  run(ch, 5);
  check('changing car count resets and runs', ch.n === 12 && ch.cars.length === 12 && ch.cars.every((c) => isFinite(c.x) && c.v >= 0));

  // explanation is one plain sentence
  const e1 = Sim.explain(Sim.createSim({ cars: 30, seed: 1 }));
  const hb = Sim.createSim({ cars: 30, seed: 3 }); run(hb, 2); Sim.brake(hb); run(hb, 20);
  const e2 = Sim.explain(hb);
  check('explanation is one sentence in both states', e1.split('.').filter(Boolean).length === 1 && e2.split('.').filter(Boolean).length === 1, `"${e2}"`);
}

console.log('\n' + (failures ? `${failures} FAILURE(S)` : 'all checks passed'));
process.exit(failures ? 1 : 0);
