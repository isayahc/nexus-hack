// YÈSHÌ 夜市 — Night Market Mandarin: phrase + mission data.
// Pure data and small pure helpers; works in browser and Node (tools/verify.mjs).
(function (root) {
  const SM = root.SCRAP = root.SCRAP || {};

  // Chao tone-contour points (0 = low pitch, 1 = high pitch), 5 samples each.
  const TONES = {
    1: { name: '1st', mark: 'ˉ', desc: 'high and flat', points: [1.0, 1.0, 1.0, 1.0, 1.0], dur: 0.5 },
    2: { name: '2nd', mark: 'ˊ', desc: 'rising', points: [0.35, 0.55, 0.75, 0.95, 1.0], dur: 0.55 },
    3: { name: '3rd', mark: 'ˇ', desc: 'dipping', points: [0.55, 0.35, 0.15, 0.2, 0.85], dur: 0.62 },
    4: { name: '4th', mark: 'ˋ', desc: 'falling', points: [1.0, 0.8, 0.55, 0.3, 0.05], dur: 0.45 },
    5: { name: 'neutral', mark: '·', desc: 'light and quick', points: [0.5, 0.45, 0.4, 0.35, 0.3], dur: 0.34 },
  };

  // Phrases: hanzi, pinyin written syllable by syllable, surface tone numbers.
  const PHRASES = [
    {
      id: 'hello', hanzi: '你好', en: 'Hello', note: 'The classic greeting — literally “you good”.',
      syllables: [{ hanzi: '你', py: 'nǐ', tone: 3 }, { hanzi: '好', py: 'hǎo', tone: 3 }],
    },
    {
      id: 'tea', hanzi: '一杯茶', en: 'A cup of tea', note: '一 (yī, “one”) changes tone to yì before a 1st-tone word like 杯 bēi.',
      syllables: [{ hanzi: '一', py: 'yì', tone: 4 }, { hanzi: '杯', py: 'bēi', tone: 1 }, { hanzi: '茶', py: 'chá', tone: 2 }],
    },
    {
      id: 'noodles', hanzi: '一碗面', en: 'A bowl of noodles', note: 'Same pattern as tea: yì + measure word 碗 wǎn + 面 miàn.',
      syllables: [{ hanzi: '一', py: 'yì', tone: 4 }, { hanzi: '碗', py: 'wǎn', tone: 3 }, { hanzi: '面', py: 'miàn', tone: 4 }],
    },
    {
      id: 'price', hanzi: '多少钱', en: 'How much is it?', note: '多 duō + 少 shao (neutral) + 钱 qián — “how much money?”',
      syllables: [{ hanzi: '多', py: 'duō', tone: 1 }, { hanzi: '少', py: 'shao', tone: 5 }, { hanzi: '钱', py: 'qián', tone: 2 }],
    },
    {
      id: 'thanks', hanzi: '谢谢', en: 'Thank you', note: 'The second 谢 is neutral and quick: xiè-xie.',
      syllables: [{ hanzi: '谢', py: 'xiè', tone: 4 }, { hanzi: '谢', py: 'xie', tone: 5 }],
    },
    {
      id: 'bye', hanzi: '再见', en: 'Goodbye', note: '再 zài (“again”) + 见 jiàn (“see”) — “see you again”.',
      syllables: [{ hanzi: '再', py: 'zài', tone: 4 }, { hanzi: '见', py: 'jiàn', tone: 4 }],
    },
  ];

  // Stations along the street (world coordinates, metres). type: npc | stall
  const STATIONS = [
    { id: 'gate', type: 'npc', x: 3.6, z: -21.5, sign: '客', signPy: 'kè', label: 'Gate keeper' },
    { id: 'tea', type: 'stall', x: -6.5, z: 8, sign: '茶', signPy: 'chá', label: 'Tea stall' },
    { id: 'noodle', type: 'stall', x: 6.5, z: 3, sign: '面', signPy: 'miàn', label: 'Noodle stall' },
    { id: 'fruit', type: 'stall', x: -6.5, z: -6, sign: '果', signPy: 'guǒ', label: 'Fruit stall' },
    { id: 'lantern', type: 'stall', x: 6.5, z: -10, sign: '灯', signPy: 'dēng', label: 'Lantern stall' },
  ];
  // ---- Supermarket (physically attached to the south end of the street) --------
  // Each entry is a clickable word placed at an anchor (x, z) in the store.
  // signY = height of its floating sign; big = wall/entrance sign size.
  const GROCERY = [
    { id: 'g-store', hanzi: '超市', en: 'Supermarket', note: 'chāo (super-) + shì (market) — the store itself, on its sign above the door.', signY: 5.55, big: true, x: 0, z: 15.8,
      syllables: [{ hanzi: '超', py: 'chāo', tone: 1 }, { hanzi: '市', py: 'shì', tone: 4 }] },
    { id: 'g-entrance', hanzi: '入口', en: 'Entrance', note: 'rù (enter) + kǒu (mouth / opening).', signY: 3.1, x: 0, z: 14.5,
      syllables: [{ hanzi: '入', py: 'rù', tone: 4 }, { hanzi: '口', py: 'kǒu', tone: 3 }] },
    { id: 'g-checkout', hanzi: '收银台', en: 'Checkout', note: 'shōu (receive) + yín (silver, i.e. money) + tái (counter).', signY: 2.9, x: 9.2, z: 10.9,
      syllables: [{ hanzi: '收', py: 'shōu', tone: 1 }, { hanzi: '银', py: 'yín', tone: 2 }, { hanzi: '台', py: 'tái', tone: 2 }] },
    { id: 'g-fruit', hanzi: '水果', en: 'Fruit', note: 'shuǐ (water) + guǒ (fruit) — “watery fruit”.', signY: 2.6, x: -9.5, z: 7.1,
      syllables: [{ hanzi: '水', py: 'shuǐ', tone: 3 }, { hanzi: '果', py: 'guǒ', tone: 3 }] },
    { id: 'g-apple', hanzi: '苹果', en: 'Apple', note: 'píng + guǒ — both rise-and-dip shapes: careful with the 2nd tone then 3rd.', signY: 2.1, x: -11, z: 9.9,
      syllables: [{ hanzi: '苹', py: 'píng', tone: 2 }, { hanzi: '果', py: 'guǒ', tone: 3 }] },
    { id: 'g-banana', hanzi: '香蕉', en: 'Banana', note: 'Both syllables are 1st tone — high and flat: xiāng jiāo.', signY: 2.1, x: -7.9, z: 9.9,
      syllables: [{ hanzi: '香', py: 'xiāng', tone: 1 }, { hanzi: '蕉', py: 'jiāo', tone: 1 }] },
    { id: 'g-veg', hanzi: '蔬菜', en: 'Vegetables', note: 'shū + cài — 菜 cài also means “dish / food”.', signY: 2.6, x: -9.8, z: 2.2,
      syllables: [{ hanzi: '蔬', py: 'shū', tone: 1 }, { hanzi: '菜', py: 'cài', tone: 4 }] },
    { id: 'g-milk', hanzi: '牛奶', en: 'Milk', note: 'niú (cow) + nǎi (milk).', signY: 2.2, x: -11.7, z: -2.5,
      syllables: [{ hanzi: '牛', py: 'niú', tone: 2 }, { hanzi: '奶', py: 'nǎi', tone: 3 }] },
    { id: 'g-water', hanzi: '水', en: 'Water', note: 'One syllable, 3rd tone: shuǐ — it dips down and rises.', signY: 2.2, x: -11.7, z: -6,
      syllables: [{ hanzi: '水', py: 'shuǐ', tone: 3 }] },
    { id: 'g-tea', hanzi: '茶', en: 'Tea', note: 'chá — 2nd tone, rising, like the “cha” in chai.', signY: 2.2, x: -11.7, z: -9.5,
      syllables: [{ hanzi: '茶', py: 'chá', tone: 2 }] },
    { id: 'g-noodles', hanzi: '方便面', en: 'Instant noodles', note: 'fāngbiàn (convenient) + miàn (noodles).', signY: 2.4, x: -4, z: -7,
      syllables: [{ hanzi: '方', py: 'fāng', tone: 1 }, { hanzi: '便', py: 'biàn', tone: 4 }, { hanzi: '面', py: 'miàn', tone: 4 }] },
    { id: 'g-rice', hanzi: '大米', en: 'Rice', note: 'dà (big) + mǐ (rice grain).', signY: 2.4, x: 0.5, z: -9.5,
      syllables: [{ hanzi: '大', py: 'dà', tone: 4 }, { hanzi: '米', py: 'mǐ', tone: 3 }] },
    { id: 'g-eggs', hanzi: '鸡蛋', en: 'Eggs', note: 'jī (chicken) + dàn (egg).', signY: 2.4, x: 5, z: -5.5,
      syllables: [{ hanzi: '鸡', py: 'jī', tone: 1 }, { hanzi: '蛋', py: 'dàn', tone: 4 }] },
    { id: 'g-bread', hanzi: '面包', en: 'Bread', note: 'miàn (flour) + bāo (bun) — “flour bun”.', signY: 2.4, x: 5, z: -1.5,
      syllables: [{ hanzi: '面', py: 'miàn', tone: 4 }, { hanzi: '包', py: 'bāo', tone: 1 }] },
    { id: 'g-icecream', hanzi: '冰淇淋', en: 'Ice cream', note: 'bīng (ice) + qí lín — a sound-borrowed word.', signY: 2.4, x: 10, z: -10.2,
      syllables: [{ hanzi: '冰', py: 'bīng', tone: 1 }, { hanzi: '淇', py: 'qí', tone: 2 }, { hanzi: '淋', py: 'lín', tone: 2 }] },
  ];

  // Store bounds + fixture colliders (AABB in store-local metres).
  // The store is physically attached to the south end of the night-market
  // street: world z = local z + zOffset. Its facade (with the 入口 opening)
  // sits at world z ≈ -25, so you simply walk down the street and in.
  const STORE = {
    zOffset: -40.5,
    minX: -12.6, maxX: 12.6, minZ: -14.6, maxZ: 14.8,
    facade: { z: -25.0, thickness: 0.6, open: 4.2, width: 13.5 },
    colliders: [
      { x0: -12.3, z0: 6.7, x1: -6.7, z1: 11.8 },     // fruit stand
      { x0: -12.3, z0: -0.3, x1: -7.2, z1: 4.8 },     // vegetable stand
      { x0: -13.0, z0: -12.3, x1: -10.5, z1: -0.7 },  // fridges
      { x0: -4.95, z0: -12.3, x1: -3.05, z1: 1.25 },  // gondola 1
      { x0: -0.45, z0: -12.3, x1: 1.45, z1: 1.25 },   // gondola 2
      { x0: 4.05, z0: -12.3, x1: 5.95, z1: 1.25 },    // gondola 3
      { x0: 7.7, z0: -12.3, x1: 12.3, z1: -8.2 },     // freezer
      { x0: 6.2, z0: 9.2, x1: 12.3, z1: 12.8 },       // checkout
    ],
  };

  // Day 1 — six orders. Each order is a phrase used at a station.
  const MISSIONS = [
    { phrase: 'hello', station: 'gate', task: 'Greet the gate keeper', prompt: 'Walk down the market and say hello to the gate keeper.' },
    { phrase: 'tea', station: 'tea', task: 'Order a cup of tea', prompt: 'The tea seller is waiting — order a cup of tea.' },
    { phrase: 'noodles', station: 'noodle', task: 'Order a bowl of noodles', prompt: 'Order a bowl of noodles at the noodle stall.' },
    { phrase: 'price', station: 'fruit', task: 'Ask how much the fruit costs', prompt: 'Ask the fruit seller how much it is.' },
    { phrase: 'thanks', station: 'lantern', task: 'Say thank you', prompt: 'The lantern seller hands you a warm lantern — say thank you.' },
    { phrase: 'bye', station: 'gate', task: 'Say goodbye', prompt: 'Say goodbye to the gate keeper.' },
  ];

  function phraseById(id) { return PHRASES.find((p) => p.id === id) || null; }
  function stationById(id) { return STATIONS.find((s) => s.id === id) || null; }
  function pinyinOf(phrase) { return phrase.syllables.map((s) => s.py).join(' '); }

  // Deterministic option list: correct meaning + `n` distractors from other phrases.
  function meaningOptions(phrase, seed) {
    const others = PHRASES.filter((p) => p.id !== phrase.id).map((p) => p.en);
    const out = [phrase.en];
    let s = (seed >>> 0) || 1;
    const used = new Set(out);
    let guard = 0;
    while (out.length < 3 && guard++ < 100) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const pick = others[s % others.length];
      if (!used.has(pick)) { used.add(pick); out.push(pick); }
    }
    // deterministic shuffle
    for (let i = out.length - 1; i > 0; i--) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const j = s % (i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Compare what speech recognition heard with the target hanzi.
  function normalizeHanzi(s) {
    return String(s || '').replace(/[\s\u3000.,!?！？。，、'"“”‘’]/g, '');
  }
  function speechMatches(target, heard) {
    const t = normalizeHanzi(target);
    const h = normalizeHanzi(heard);
    if (!t || !h) return false;
    return h === t || h.includes(t) || t.includes(h);
  }

  SM.Data = {
    TONES, PHRASES, STATIONS, MISSIONS, GROCERY, STORE,
    phraseById, stationById, pinyinOf, meaningOptions, normalizeHanzi, speechMatches,
  };
})(typeof window !== 'undefined' ? window : globalThis);
