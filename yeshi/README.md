# YÈSHÌ 夜市 — Night Market Mandarin

An original take on a standalone Mandarin-learning game (a response to
`docs/Lantern-Lane.html` in PR #3): instead of a 3D lane with embedded voice
files, **YÈSHÌ** is a low-poly night market where you learn Mandarin by
serving six orders — and the tones themselves are the game mechanic, with
audio **synthesized on the fly** (no voice assets embedded).

One self-contained HTML file, no server, no CDN, no install.

## Run

```bash
python build.py        # -> dist/yeshi.html
```

Double-click `dist/yeshi.html`. Works offline.

## How it plays

1. **START THE EVENING** — you are a courier on a lantern-lit night market
   street (stalls: 茶 tea · 面 noodles · 果 fruit · 灯 lanterns · gate keeper 客).
2. A gold marker floats over the next stall. Walk there (WASD / arrows, or tap
   the street; tap a stall to walk-and-open) and open the order (**E** or the
   button). The **mini map** (bottom-left, top-right on phones) shows the
   street: stall signs, the gate, the player arrow, a pulsing ring on the
   active order and green markers on served stalls.
3. **Phrase card** — big hanzi with tone-marked pinyin in ruby above each
   character (nǐ 你 hǎo 好), pinyin syllable chips coloured by tone, a drawn
   pitch-contour curve for the selected syllable, the English meaning and a
   short note (e.g. why 一 is *yì* in 一杯茶). The 3D stall signs also carry
   their pinyin (茶 chá, 面 miàn, 果 guǒ, 灯 dēng, 夜市 yèshì).
   - Tap a syllable → hear its tone contour **and watch it live**: the tone
     strip draws all syllables' pitch curves and a playhead dot rides the
     contour in real time as the sound plays (the chip lights up too).
   - **🔊 Hear word** → your device's Mandarin voice if one is installed,
     otherwise it plays the phrase's tone contours; either way the live
     playhead sweeps through the syllables in sequence.
   - **🎤 Say it** (only if the browser supports speech recognition) — hears
     you and checks the words; labelled as a browser service that may be online.
4. **PRACTICE THIS ORDER** — for every syllable: *which tone is it?* (5 tone
   buttons, each drawing and playing its contour — the contour animates with
   the playhead as it plays), then pick the meaning. Wrong answers show and
   play the correct tone.
5. Serving an order lights a green lamp on the stall, adds the phrase to the
   **📖 PHRASEBOOK**, saves progress in `localStorage`, and moves the marker to
   the next stall. Six orders → **EVENING COMPLETE** with tone accuracy and
   time. Any completed stall can be revisited to review its phrase.

### Day 1 orders

| # | Phrase | Pinyin | Meaning | Where |
|---|---|---|---|---|
| 1 | 你好 | nǐ hǎo | Hello | gate keeper |
| 2 | 一杯茶 | yì bēi chá | A cup of tea | tea stall 茶 |
| 3 | 一碗面 | yì wǎn miàn | A bowl of noodles | noodle stall 面 |
| 4 | 多少钱 | duōshao qián | How much is it? | fruit stall 果 |
| 5 | 谢谢 | xièxie | Thank you | lantern stall 灯 |
| 6 | 再见 | zàijiàn | Goodbye | gate keeper |

## The supermarket — part of the same street

There is no mode switch or button: the supermarket is attached to the **south
end of the night-market street**. Walk past the lanterns and the gate keeper
(standing beside the doorway) and step through the glowing **超市 chāoshì**
storefront — the **入口 rùkǒu** doorway — straight into the store. One
continuous world, one camera, one minimap.

Inside: a bright, low-poly supermarket — fruit stand, vegetables, drinks
fridges, three aisle shelves, freezer and checkout. Every sign and product
carries hanzi + tone-marked pinyin (超市 chāoshì, 入口 rùkǒu, 收银台 shōuyíntái,
水果 shuǐguǒ, 苹果 píngguǒ, 香蕉 xiāngjiāo, 蔬菜 shūcài, 牛奶 niúnǎi, 水 shuǐ,
茶 chá, 方便面 fāngbiànmiàn, 大米 dàmǐ, 鸡蛋 jīdàn, 面包 miànbāo, 冰淇淋
bīngqílín — 15 words).

- **Click any product or sign** → its word card opens: ruby pinyin, English,
  a memory note, the live tone strip (tap a syllable to hear the contour and
  watch the playhead), Hear word, Say it, and a practice quiz. Walking up to
  an item also shows a prompt (E).
- Finished words turn their minimap dot green, join the phrasebook under
  SUPERMARKET WORDS, and persist in localStorage.
- Movement uses AABB collision for the whole world: street corridor, the
  facade either side of the doorway, and every store fixture (you slide along
  shelves instead of walking through them).
- The minimap is one map: store floor plan at the top (fixtures, word dots),
  the facade with its green doorway gap, then the street (stall signs 茶 面 果
  灯, the gate keeper 客, lantern strings) and the player arrow.

## Tone audio (why it works offline)

`src/data.js` stores each tone as Chao pitch-contour points (1st ˉ 55 flat,
2nd ˊ 35 rising, 3rd ˇ 214 dipping, 4th ˋ 51 falling, neutral light).
`src/audio.js` synthesizes each contour with two oscillators through a
low-pass filter, with `setValueCurveAtTime` following those points, and
returns the timing of each syllable so `src/ui.js` can sync the live playhead
dot to the sound. The same points are drawn as the curves on the phrase card
strip and the quiz buttons. Nothing is downloaded and no voice files are
embedded.

Optional browser features are used only when present and are labelled in the
UI: `speechSynthesis` for the word voice, `SpeechRecognition` for 🎤 Say it
(may use an online service; needs microphone permission).

## Verify

```bash
node tools/verify.mjs
```

Headless checks (no browser): hanzi = syllables joined; every syllable's tone
matches its pinyin diacritic; contour shapes (flat/rising/dipping/falling/
short); six missions reference real phrases and stations; every phrase is
used; quiz meaning options are 3 unique choices incl. the answer and
deterministic; speech matching normalizes punctuation and tolerates longer
utterances.

Checked in a browser: full six-order playthrough (including one deliberate
wrong tone answer → feedback and counters), phrasebook, results card,
`localStorage` resume after reload, and opening `dist/yeshi.html` from
`file://` in a fresh Chrome profile.

## Files

```
src/data.js     phrases, syllables/tones, stations, missions, quiz helpers
src/audio.js    tone-contour synthesis, UI sounds, optional voice + mic
src/render.js   three.js night market (stalls with canvas hanzi signs, lanterns,
                vendors, courier, camera follow, marker, FX)
src/ui.js       title, HUD, phrase card (learn / tone quiz / meaning / done),
                phrasebook, results, help
src/main.js     movement, proximity, missions, persistence, loop
src/style.css   styling
src/index.html  shell
build.py        bundles src/ + vendored three.js r180 into dist/yeshi.html
tools/verify.mjs headless checks
```

## Assumptions & limitations

- One day (six phrases, five stations). The phrase data is plain objects, so
  more days/phrases are a data edit.
- Tone audio is a pitch-contour cue, not a human voice — it teaches the
  *shape* of each tone; real pronunciation comes from the optional device
  voice or the learner's own practice.
- The question is fixed to Day 1; there is no free-text "ask anything" mode.
- Movement is straight-line within the street bounds (no collisions needed —
  stalls are outside the walkable strip).
- `window.YESHI_DEBUG()` / `window.YESHI_TEST` are test hooks.
