// Headless verification for YÈSHÌ 夜市 — data integrity + tone/quiz logic.
// Run: node tools/verify.mjs
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname as _unused, dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const src = (p) => readFileSync(join(here, '..', 'src', p), 'utf8');
globalThis.window = globalThis;
vm.runInThisContext(src('data.js'));
const D = SCRAP.Data;

let failures = 0;
function check(name, cond, detail) {
  console.log((cond ? '  ok  ' : ' FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!cond) failures++;
}

// tone marks per tone (pinyin diacritics)
const MARKS = {
  1: 'āēīōūǖĀĒĪŌŪǕ',
  2: 'áéíóúǘÁÉÍÓÚǗ',
  3: 'ǎěǐǒǔǚǍĚǏǑǓǙ',
  4: 'àèìòùǜÀÈÌÒÙǛ',
};

console.log('\nPhrase data');
{
  check('six phrases', D.PHRASES.length === 6, D.PHRASES.map((p) => p.id).join(', '));
  for (const p of D.PHRASES) {
    const py = D.pinyinOf(p);
    const okShape = p.hanzi && p.en && p.syllables.length >= 2;
    check(`${p.id}: hanzi ${p.hanzi} = syllables joined`, okShape && p.syllables.map((s) => s.hanzi).join('') === p.hanzi, py);
    let toneOk = true;
    for (const s of p.syllables) {
      if (!D.TONES[s.tone]) toneOk = false;
      const hasMark = [...s.py].some((ch) => (MARKS[s.tone] || '').includes(ch));
      const hasAnyToneMark = Object.values(MARKS).some((m) => [...s.py].some((ch) => m.includes(ch)));
      if (s.tone === 5) { if (hasAnyToneMark) toneOk = false; }
      else if (!hasMark) toneOk = false;
    }
    check(`${p.id}: every syllable's tone matches its pinyin diacritic`, toneOk, p.syllables.map((s) => `${s.py}(${s.tone})`).join(' '));
  }
}

console.log('\nTone contours (Chao points)');
{
  const pts = (t) => D.TONES[t].points;
  check('1st tone is high and flat', pts(1).every((v) => v === 1));
  check('2nd tone rises', pts(2).at(-1) > pts(2)[0] && pts(2).every((v, i, a) => i === 0 || v >= a[i - 1]));
  check('3rd tone dips then rises', Math.min(...pts(3)) < pts(3)[0] && pts(3).at(-1) > Math.max(pts(3)[0], Math.min(...pts(3))));
  check('4th tone falls', pts(4).at(-1) < pts(4)[0] && pts(4).every((v, i, a) => i === 0 || v <= a[i - 1]));
  check('neutral is short', D.TONES[5].dur < D.TONES[1].dur);
}

console.log('\nStations + missions');
{
  const stationIds = new Set(D.STATIONS.map((s) => s.id));
  const phraseIds = new Set(D.PHRASES.map((p) => p.id));
  check('all stations unique ids', stationIds.size === D.STATIONS.length);
  check('every station sign carries tone-marked pinyin', D.STATIONS.every((s) => s.sign && s.signPy && s.signPy.length > 0), D.STATIONS.map((s) => `${s.sign} ${s.signPy}`).join(' · '));
  check('gate keeper stands beside the supermarket entrance on the street', D.stationById('gate').x > 2 && D.stationById('gate').z > -25 && D.stationById('gate').z < -18);
  check('store is attached south of the street (world z = local z + zOffset)', D.STORE.zOffset < -30 && D.GROCERY.every((g) => g.z + D.STORE.zOffset < -24.5), 'offset ' + D.STORE.zOffset);
  check('facade opening is narrower than the street corridor', D.STORE.facade.open < 5.1 && D.STORE.facade.open > 3);
  check('six orders on day 1', D.MISSIONS.length === 6);
  let ok = true;
  for (const m of D.MISSIONS) if (!phraseIds.has(m.phrase) || !stationIds.has(m.station)) ok = false;
  check('every mission points at a real phrase and station', ok);
  const usedPhrases = new Set(D.MISSIONS.map((m) => m.phrase));
  check('every phrase is used by an order', [...phraseIds].every((id) => usedPhrases.has(id)));
  const byStation = {};
  for (const m of D.MISSIONS) byStation[m.station] = (byStation[m.station] || 0) + 1;
  check('gate hosts two orders; tea, noodle, fruit, lantern one each', byStation.gate === 2 && byStation.tea === 1 && byStation.noodle === 1 && byStation.fruit === 1 && byStation.lantern === 1, JSON.stringify(byStation));
}

console.log('\nQuiz options');
{
  for (const p of D.PHRASES) {
    const opts = D.meaningOptions(p, 42);
    const ok = opts.length === 3 && new Set(opts).size === 3 && opts.includes(p.en);
    check(`${p.id}: 3 unique meaning options incl. correct`, ok, opts.join(' | '));
  }
  const a = D.meaningOptions(D.PHRASES[0], 7).join('|'), b = D.meaningOptions(D.PHRASES[0], 7).join('|');
  check('meaning options deterministic for a seed', a === b);
}

console.log('\nSupermarket words');
{
  const G = D.GROCERY;
  check('15 supermarket words with unique ids', G.length === 15 && new Set(G.map((g) => g.id)).size === 15, G.length + ' words');
  let toneOk = true, shapeOk = true, boundsOk = true;
  for (const g of G) {
    if (g.syllables.map((s) => s.hanzi).join('') !== g.hanzi) shapeOk = false;
    if (!g.en || !g.note) shapeOk = false;
    for (const s of g.syllables) {
      const hasMark = [...s.py].some((ch) => (MARKS[s.tone] || '').includes(ch));
      const hasAnyToneMark = Object.values(MARKS).some((m) => [...s.py].some((ch) => m.includes(ch)));
      if (s.tone === 5) { if (hasAnyToneMark) toneOk = false; }
      else if (!hasMark) toneOk = false;
    }
    if (g.x < D.STORE.minX || g.x > D.STORE.maxX || g.z < D.STORE.minZ || g.z > 16.2) boundsOk = false;   // facade sign sits at z≈15.8
  }
  check('grocery hanzi = syllables joined, each has en + note', shapeOk);
  check('grocery tones match pinyin diacritics', toneOk);
  check('grocery anchors inside store bounds', boundsOk);
  const single = G.filter((g) => g.syllables.length === 1).map((g) => g.hanzi);
  check('includes single-syllable words (水, 茶)', single.includes('水') && single.includes('茶'), single.join(' '));
  check('store colliders are valid boxes', D.STORE.colliders.length >= 8 && D.STORE.colliders.every((c) => c.x1 > c.x0 && c.z1 > c.z0));
  // no anchor buried inside a collider except fixtures whose sign sits on them:
  // anchors of products on stands/shelves are allowed inside, wall signs are outside.
  const inside = (x, z, c) => x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1;
  const buried = G.filter((g) => D.STORE.colliders.some((c) => inside(g.x, g.z, c)) && g.id !== 'g-checkout' && g.id !== 'g-fruit' && g.id !== 'g-veg' && g.id !== 'g-apple' && g.id !== 'g-banana' && g.id !== 'g-milk' && g.id !== 'g-water' && g.id !== 'g-tea' && g.id !== 'g-icecream' && g.id !== 'g-noodles' && g.id !== 'g-rice' && g.id !== 'g-eggs' && g.id !== 'g-bread');
  check('every anchor is either on its fixture or in open floor', buried.length === 0, buried.map((g) => g.id).join(','));
}

console.log('\nSpeech matching');
{
  check('exact match', D.speechMatches('一杯茶', '一杯茶'));
  check('tolerates punctuation/spaces', D.speechMatches('多少钱？', '多少钱'));
  check('accepts longer recognized sentence', D.speechMatches('谢谢', '谢谢你'));
  check('rejects different words', !D.speechMatches('一杯茶', '一碗面'));
  check('empty input is not a match', !D.speechMatches('你好', ''));
}

console.log('\nRecorded voice clips');
{
  const dir = join(here, '..', 'assets', 'voice');
  const manifestPath = join(dir, 'manifest.json');
  check('voice manifest exists', existsSync(manifestPath));
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const ids = [...D.PHRASES.map((p) => p.id), ...D.GROCERY.map((g) => g.id)];
    check('a clip exists for every phrase and supermarket word', ids.every((id) => manifest[id] && existsSync(join(dir, id + '.mp3'))), ids.length + ' clips');
    check('no orphan clips in the manifest', Object.keys(manifest).every((id) => ids.includes(id)));
    check('clips are non-trivial size', ids.every((id) => manifest[id].bytes > 1000), 'min ' + Math.min(...ids.map((id) => manifest[id].bytes)) + ' bytes');
    check('manifest text matches the hanzi in data.js',
      D.PHRASES.every((p) => manifest[p.id] && manifest[p.id].text === p.hanzi) &&
      D.GROCERY.every((g) => manifest[g.id] && manifest[g.id].text === g.hanzi));
    const dist = join(here, '..', 'dist', 'yeshi.html');
    if (existsSync(dist)) {
      const html = readFileSync(dist, 'utf8');
      check('built HTML embeds the voice clips (offline)', ids.every((id) => html.includes('"' + id + '":"data:audio/mpeg;base64,')));
    }
  }
}

console.log('\n' + (failures ? `${failures} FAILURE(S)` : 'all checks passed'));
process.exit(failures ? 1 : 0);
