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
    { id: 'gate', type: 'npc', x: 0, z: -22.2, sign: '客', signPy: 'kè', label: 'Gate keeper' },
    { id: 'tea', type: 'stall', x: -6.5, z: 8, sign: '茶', signPy: 'chá', label: 'Tea stall' },
    { id: 'noodle', type: 'stall', x: 6.5, z: 3, sign: '面', signPy: 'miàn', label: 'Noodle stall' },
    { id: 'fruit', type: 'stall', x: -6.5, z: -6, sign: '果', signPy: 'guǒ', label: 'Fruit stall' },
    { id: 'lantern', type: 'stall', x: 6.5, z: -10, sign: '灯', signPy: 'dēng', label: 'Lantern stall' },
  ];
  const GATE_SIGNS = [{ ch: '夜', py: 'yè' }, { ch: '市', py: 'shì' }];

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
    TONES, PHRASES, STATIONS, MISSIONS, GATE_SIGNS,
    phraseById, stationById, pinyinOf, meaningOptions, normalizeHanzi, speechMatches,
  };
})(typeof window !== 'undefined' ? window : globalThis);
