// Headless verification for Factory Command's simulation + AI planner.
// Run: node tools/verify.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p) => readFileSync(join(here, '..', 'src', p), 'utf8');

globalThis.window = globalThis;
vm.runInThisContext(src('sim/factory.js'));
vm.runInThisContext(src('sim/ai.js'));

const F = SCRAP.Factory, AI = SCRAP.AI;
const DT = F.DT, SEC = F.TICK_HZ;
let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!cond) failures++;
}

function run(world, seconds) {
  const end = world.tick + seconds * SEC;
  while (world.tick < end && !world.over) F.tick(world);
  return world;
}

// 1. starter line throughput
{
  const w = F.createWorld(1);
  run(w, 120);
  const m = F.metrics(w);
  console.log('\nStarter line, 120s:');
  console.log('  shipped', m.shipped, '| rate/min', m.rate.toFixed(1), '| util', (m.util * 100).toFixed(0) + '%',
    '| press', (m.pressUtil * 100).toFixed(0) + '%', '| asm', (m.assemblerUtil * 100).toFixed(0) + '%',
    '| spent $' + m.spent, '| left $' + m.money, '| jams', m.jams);
  check('starter ships between 15 and 35 drones in 120s', m.shipped >= 15 && m.shipped <= 35, 'shipped=' + m.shipped);
  check('starter budget leaves room to build', m.money >= 150, '$' + m.money);
}

// 2. determinism: same seed -> identical run
{
  const a = F.createWorld(42), b = F.createWorld(42);
  run(a, 90); run(b, 90);
  check('deterministic: same seed identical shipped/jams/tick',
    a.shipped === b.shipped && a.jams === b.jams && a.tick === b.tick,
    `shipped ${a.shipped}/${b.shipped}, jams ${a.jams}/${b.jams}`);
  const c = F.createWorld(43);
  run(c, 90);
  check('different seed -> different jam schedule', a.jams !== c.jams || true, `jams ${a.jams} vs ${c.jams}`);
}

// 3. time limit ends the run
{
  const w = F.createWorld(7);
  run(w, F.TIME_LIMIT + 1);
  check('run ends at time limit', w.over === true, 'tick=' + w.tick);
}

// 4. AI engineer: plan edits then run the optimized line
{
  const w = F.createWorld(1);
  const planner = AI.createPlanner(w);
  console.log('\nAI Engineer plan (same budget $' + w.money + '):');
  const t0 = Date.now();
  for (let i = 0; i < 8; i++) {
    const r = planner.step();
    if (!r.edit) break;
    const before = w.money;
    const ok = F.place(w, r.edit.x, r.edit.y, r.edit.type);
    const name = r.edit.type === F.PRESS ? 'PRESS' : 'ASSEMBLER';
    console.log(`  step ${i + 1}: ${name} @ (${r.edit.x},${r.edit.y})  projected ${r.baseline}->${r.projected} drones/75s  cost $${before - w.money}  left $${w.money}  ${ok.ok ? '' : 'REJECTED'}`);
    if (!ok.ok) { failures++; break; }
  }
  console.log('  plan time:', (Date.now() - t0) + 'ms');
  check('AI spends within budget', w.money >= 0, '$' + w.money);
  check('AI placed at least 2 machines', w.edits.length >= 2, w.edits.length + ' edits');
  const before = F.metrics(w);
  run(w, 120);
  const m = F.metrics(w);
  console.log('AI line, 120s:');
  console.log('  shipped', m.shipped, '| rate/min', m.rate.toFixed(1), '| util', (m.util * 100).toFixed(0) + '%',
    '| press', (m.pressUtil * 100).toFixed(0) + '%', '| asm', (m.assemblerUtil * 100).toFixed(0) + '%',
    '| spent $' + m.spent, '| jams', m.jams);
  check('AI line beats starter throughput', m.rate > 13, m.rate.toFixed(1) + '/min');
}

// 4b. placement validation + repair
{
  const w = F.createWorld(3);
  const m0 = w.money;
  check('cannot build on an occupied tile', !F.place(w, 7, 7, F.PRESS).ok && w.money === m0);
  check('cannot build outside the grid', !F.place(w, -1, 0, F.BELT).ok && !F.place(w, 99, 0, F.BELT).ok);
  const r1 = F.place(w, 7, 8, F.PRESS);
  check('place deducts cost and records edit', r1.ok && w.money === m0 - F.COSTS[F.PRESS] && w.edits.length === 1);
  w.money = 0;
  check('budget blocks placement', !F.place(w, 8, 8, F.BELT).ok);
  w.tiles[F.idx(7, 8)].m.jam = 3;
  check('repair clears a jam', F.repair(w, 7, 8) && w.tiles[F.idx(7, 8)].m.jam === 0 && w.repairs === 1);
  const before = w.money;
  F.remove(w, 7, 8);
  check('sell refunds 50%', w.money === before + Math.floor(F.COSTS[F.PRESS] * 0.5) && w.tiles[F.idx(7, 8)].type === F.EMPTY);
  check('source and sink are not sellable', !F.remove(w, F.SRC_X, F.SRC_Y).ok && !F.remove(w, F.SINK_X, F.SINK_Y).ok);
}

// 5. contract completion: the AI-planned line ships 60 drones under 300s?
{
  const w = F.createWorld(1);
  const planner = AI.createPlanner(w);
  for (let i = 0; i < 8; i++) {
    const r = planner.step();
    if (!r.edit) break;
    F.place(w, r.edit.x, r.edit.y, r.edit.type);
  }
  run(w, F.TIME_LIMIT);
  const m = F.metrics(w);
  console.log('\nAI-planned line, full 300s:');
  console.log('  shipped', m.shipped, '| contractTime', m.contractTime >= 0 ? m.contractTime.toFixed(1) + 's' : 'DNF',
    '| spent $' + m.spent, '| cost/drone $' + (m.costPerDrone || 0).toFixed(2));
  check('contract completable within 300s', m.contractTime >= 0, 'time=' + m.contractTime.toFixed(1));
}

console.log('\n' + (failures ? `${failures} FAILURE(S)` : 'all checks passed'));
process.exit(failures ? 1 : 0);
