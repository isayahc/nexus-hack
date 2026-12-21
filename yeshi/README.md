# YÈSHÌ 夜市 — Night Market Mandarin

An original take on a standalone Mandarin-learning game (a response to
`docs/Lantern-Lane.html` in PR #3): **YÈSHÌ** is a low-poly night market —
with a supermarket attached to the same street — where you learn Mandarin by
serving six orders and exploring fifteen store words. The tones themselves are
the game mechanic: a live tone strip draws each syllable's pitch contour with
a playhead riding it in real time, while a **recorded Mandarin voice**
(embedded in the file) speaks every word.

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
   - **🔊 Hear word** plays a **recorded Mandarin voice** embedded in the file
     (offline) — and the live playhead sweeps through the syllables in sync
     with the audio. Opening any word card plays it automatically.
     (Fallback if a clip were missing: device Mandarin voice → tone contours.)
   - **🎤 Say it** (only if the browser supports speech recognition) — hears
     you and checks the words; **pronounce it correctly and you move on
     automatically** (order served → next marker; supermarket word → WORD
     FOUND). Labelled as a browser service that may be online.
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

## Recorded voice + synthesized tones (why it works offline)

**Recorded pronunciation** — `assets/voice/<id>.mp3` holds one short clip per
phrase and supermarket word (21 clips), generated at build time with
`python tools/gen_voice.py` using Microsoft Edge's neural Mandarin voice
`zh-CN-XiaoxiaoNeural` (rate −12%, via the `edge-tts` package; build-time only).
`build.py` embeds every clip as a base64 `data:` URL, so the single HTML plays
a natural human-ish Mandarin voice with no network and no device voices
required. When a clip plays, the live strip sweeps the syllables in proportion
to their tone lengths, driven by the audio element's own `currentTime` so the
playhead matches the voice.

**Tone contours** — `src/data.js` stores each tone as Chao pitch-contour points
(1st ˉ 55 flat, 2nd ˊ 35 rising, 3rd ˇ 214 dipping, 4th ˋ 51 falling, neutral
light). `src/audio.js` synthesizes each contour with two oscillators through a
low-pass filter, with `setValueCurveAtTime` following those points, and
returns the timing of each syllable so `src/ui.js` can sync the live playhead
dot to the sound. The same points are drawn as the curves on the phrase card
strip and the quiz buttons. Tapping a syllable chip plays its synthesized
contour (that is the tone-shape cue); the recorded voice plays whole words.

Optional browser features are used only when present and are labelled in the
UI: `speechSynthesis` (device voice fallback), `SpeechRecognition` for 🎤 Say it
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
utterances; **voice clips: one clip per phrase and supermarket word, manifest
text matches the hanzi, and the built HTML embeds every clip as base64**.

Checked in a browser: full six-order playthrough (including one deliberate
wrong tone answer → feedback and counters), phrasebook, results card,
`localStorage` resume after reload, and opening `dist/yeshi.html` from
`file://` in a fresh Chrome profile.

## Files

```
src/data.js     phrases, syllables/tones, stations, missions, supermarket words,
                store layout + colliders
src/audio.js    tone-contour synthesis, recorded-voice playback, UI sounds,
                optional device voice + mic
assets/voice/   21 recorded pronunciation clips (mp3) + manifest.json —
                embedded as base64 by build.py
tools/gen_voice.py  regenerates the clips (build-time only: pip install edge-tts)
src/render.js   three.js night market + supermarket (one continuous world)
src/ui.js       title, HUD, phrase card (learn / tone quiz / meaning / done),
                phrasebook, results, help
src/main.js     movement, proximity, missions, persistence, loop
src/style.css   styling
src/index.html  shell
build.py        bundles src/ + vendored three.js r180 into dist/yeshi.html
tools/verify.mjs headless checks
```

## Assumptions & limitations

- One day: six street orders and fifteen supermarket words. The data is plain
  objects, so more phrases are a data edit (+ regenerate voice clips).
- Tone contours are a pitch-shape cue; the recorded voice (neural TTS, Edge
  zh-CN-XiaoxiaoNeural) is the model pronunciation — clear and natural, not a
  studio recording.
- The phrase set is fixed; there is no free-text "ask anything" mode.
- Movement is straight-line with AABB collision for the whole world: street
  corridor, the store facade either side of the 入口 doorway, and store
  fixtures (you slide along shelves).
- `window.YESHI_DEBUG()` / `window.YESHI_TEST` are test hooks.
