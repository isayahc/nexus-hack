# YÈSHÌ 夜市 — Night Market Mandarin

**Learn Mandarin one order at a time.** Walk a lantern-lit night market, serve
six orders, then step through the glowing storefront at the end of the street
into a supermarket where every sign and product is a clickable Chinese word —
with translation, tone-coloured pinyin, and a **live tone contour you watch
play in real time** while you hear it.

Built for the **Fireworks Ultra-fast Buildathon** (Indie track) with OpenCode
connected to **Fireworks Nexus** (Nexus Auto).

---

## Try it in 10 seconds

**▶ [Open the game](yeshi/dist/yeshi.html)** — one self-contained HTML file
(≈810 KB). Download it, double-click it, play. No server, no install, no
network. Works offline.

- Raw file (save as `yeshi.html`): https://raw.githubusercontent.com/isayahc/nexus-hack/main/yeshi/dist/yeshi.html
- Source + docs: [`yeshi/`](yeshi/) · [`yeshi/README.md`](yeshi/README.md)

> **One-line description (≤180 chars):**
> Night-market Mandarin game: walk a lantern-lit street into a supermarket,
> click signs and products to see translations, hear live tone contours, and
> practice each word.

---

## What it is

Mandarin learners can't hear or produce tones, and most apps hide tones inside
audio files. YÈSHÌ makes the **tone itself the visible, playable mechanic** —
and it does it in a single offline HTML file with **no embedded voice files**.

### The night market (6 orders)

| # | Phrase | Pinyin | Meaning | Where |
|---|---|---|---|---|
| 1 | 你好 | nǐ hǎo | Hello | gate keeper |
| 2 | 一杯茶 | yì bēi chá | A cup of tea | tea stall 茶 |
| 3 | 一碗面 | yì wǎn miàn | A bowl of noodles | noodle stall 面 |
| 4 | 多少钱 | duōshao qián | How much is it? | fruit stall 果 |
| 5 | 谢谢 | xièxie | Thank you | lantern stall 灯 |
| 6 | 再见 | zàijiàn | Goodbye | gate keeper |

A gold marker floats over the next stall. Walk there (WASD / arrows, or tap
the street; tap a stall to walk-and-open) and open the order (**E**).

**The phrase card** shows the big hanzi with tone-marked pinyin in ruby above
each character, clickable syllable chips coloured by tone, and a **live tone
strip**: tap a syllable and a playhead dot rides its pitch curve in real time
as the synthesized contour plays. Opening a card — or pressing **🔊 Hear word**
— plays a **recorded Mandarin voice** embedded in the file (offline) and the
playhead sweeps the syllables in sync with the audio. **PRACTICE THIS ORDER** runs the tone
quiz (*which tone is «bēi»?* — each tone button draws and plays its contour)
then a meaning quiz. Serving an order lights the stall, adds the phrase to the
phrasebook and saves progress. **🎤 Say it** (where the browser supports speech
recognition) checks your pronunciation — say the word correctly and it
completes the card for you: the order is served / the word is found and the
game advances automatically.

### The supermarket (15 words, same world)

There is no mode button: the supermarket is attached to the **south end of the
street**. Walk past the lanterns to the glowing **超市 chāoshì** storefront and
step through the **入口 rùkǒu** doorway — one continuous world, one camera, one
minimap.

Inside: fruit stand, vegetables, drinks fridges, three aisle shelves, freezer
and checkout. Every sign and product is clickable:

> 超市 chāoshì (Supermarket) · 入口 rùkǒu (Entrance) · 收银台 shōuyíntái
> (Checkout) · 水果 shuǐguǒ (Fruit) · 苹果 píngguǒ (Apple) · 香蕉 xiāngjiāo
> (Banana) · 蔬菜 shūcài (Vegetables) · 牛奶 niúnǎi (Milk) · 水 shuǐ (Water) ·
> 茶 chá (Tea) · 方便面 fāngbiànmiàn (Instant noodles) · 大米 dàmǐ (Rice) ·
> 鸡蛋 jīdàn (Eggs) · 面包 miànbāo (Bread) · 冰淇淋 bīngqílín (Ice cream)

Click any product or sign → the same word card (translation, note, live tone
strip, Hear word, Say it, practice). Finished words turn green on the
minimap, join the phrasebook under **SUPERMARKET WORDS**, and persist.

### How the audio works offline

**Recorded voice** — `yeshi/assets/voice/` holds one short clip per phrase and
supermarket word (21 clips), generated at build time with
`python tools/gen_voice.py` using Edge's neural Mandarin voice
`zh-CN-XiaoxiaoNeural` (rate −12%). `yeshi/build.py` embeds every clip as a
base64 data URL, so the single HTML speaks natural Mandarin with no network
and no device voices. The live strip sweeps the syllables driven by the audio
element's own `currentTime`, so the playhead matches the voice.

**Tone contours** — `yeshi/src/data.js` stores each tone as Chao pitch-contour
points (1st ˉ flat, 2nd ˊ rising, 3rd ˇ dipping, 4th ˋ falling, neutral light).
`yeshi/src/audio.js` synthesizes each contour with two oscillators through a
low-pass filter using `setValueCurveAtTime`, and returns the timing of each
syllable so the UI can sync the live playhead dot to the sound. The same
points are drawn as the curves on the phrase card strip and the quiz buttons.
Tapping a syllable chip plays its synthesized contour (the tone-shape cue);
the recorded voice plays whole words.

Optional browser features are used only when present and are labelled in the
UI: `speechSynthesis` (device voice fallback), `SpeechRecognition` for 🎤 Say it
(may use an online service; needs microphone permission).

---

## How Fireworks Nexus was used

This project was built in **OpenCode connected to Fireworks Nexus**, routed
through **Nexus Auto** (model `auto`).

**One concrete task completed through Nexus:** implement Chao tone-contour
synthesis with Web Audio (`setValueCurveAtTime`), sync a live playhead dot to
the audio timing, and build the phrase-card quiz, the three.js night market +
supermarket, and the single-file offline build — carried out end-to-end in the
OpenCode session through Nexus Auto, including the headless verification script
(`yeshi/tools/verify.mjs`) and automated browser playthroughs.

- Nexus Account ID and the required Analytics → Usage and Savings screenshots
  are included in the buildathon submission form.
- Model option: **Open only** (Fireworks open models via Nexus Auto; no
  Anthropic/OpenAI credentials attached).

---

## Evidence for judges — verify it yourself

Everything below runs with **no dependencies** (Python 3 stdlib; Node 22+ only
for the check script).

### 1. Headless checks

```bash
node yeshi/tools/verify.mjs
```

Prints ~30 checks, all passing. What they cover:

- **Phrase data** — hanzi equals its syllables joined; every syllable's tone
  matches its pinyin diacritic; six phrases.
- **Tone contours** — 1st tone high and flat; 2nd rises; 3rd dips then rises;
  4th falls; neutral is short.
- **Supermarket words** — 15 unique words, hanzi = syllables joined, tones
  match diacritics, anchors inside the store, store attached south of the
  street, facade opening narrower than the street corridor, colliders valid.
- **Stations + missions** — every mission points at a real phrase and station;
  every phrase is used; gate keeper stands beside the supermarket entrance.
- **Quiz options** — 3 unique meaning choices including the answer,
  deterministic for a seed.
- **Speech matching** — normalizes punctuation, tolerates longer utterances.
- **Voice clips** — one clip per phrase and supermarket word (21), manifest
  text matches the hanzi, and the built HTML embeds every clip as base64.

### 2. Browser checks (performed during the build)

- **Full six-order playthrough** through the real UI (prompt → card → tone
  quiz → meaning quiz → served → next marker) including a deliberate wrong
  tone answer: 15 right / 1 wrong recorded, results card shown.
- **Live tone strip** — canvas pixel sampling: 0 playhead pixels idle → 96
  mid-playback → 0 after; during "Hear word" the highlighted chip moves from
  syllable 0 to syllable 1 in sync with the audio timing.
- **Supermarket in the same world** — walked south from the street through
  the 入口 doorway into the store; facade blocks beside the door; clicking the
  牛奶 sign with a real pointer event opened its card → practice → `WORD FOUND`,
  persisted in `localStorage` across reload.
- **Offline** — `yeshi/dist/yeshi.html` opened from `file://` in a fresh
  Chrome profile renders and runs; no console errors in any flow.
- **Persistence** — orders, found supermarket words, tone stats resume after
  reload ("KEEP WALKING · REVIEW ›").

### 3. Rebuild the single file

```bash
python yeshi/build.py     # -> yeshi/dist/yeshi.html
```

Bundles the modular `yeshi/src/*.js` + `yeshi/src/style.css` with a vendored
three.js r180 into one HTML file. No npm, no bundler, no Rust.

---

## Repository map

```
yeshi/                     ← the buildathon project (YÈSHÌ 夜市)
  dist/yeshi.html          the standalone game (download & open)
  src/data.js              phrases, syllables/tones, stations, missions,
                           supermarket words, store layout + colliders
  src/audio.js             tone-contour synthesis, recorded-voice playback,
                           UI sounds, optional voice/mic
  assets/voice/            21 recorded pronunciation clips (mp3) + manifest
  tools/gen_voice.py       regenerates the clips (build-time; pip install edge-tts)
  src/render.js            three.js night market + supermarket (one world)
  src/ui.js                title, HUD, phrase card (learn/quiz/done), live tone
                           strip, phrasebook, results, minimap
  src/main.js              movement, collisions, missions, persistence, loop
  src/style.css            styling
  build.py                 bundles src/ + vendored three.js into one HTML
  tools/verify.mjs         headless checks (no dependencies)
  vendor/                  three.js r180 (MIT, license included)
  README.md                project-level docs (how to play, design, limits)

factory-command/           other buildathon-week experiment (factory sim + AI planner)
show-me/                   other buildathon-week experiment (traffic question → sim → HTML export)
```

---

## Assumptions & limitations

- **Tone contours are a pitch-shape cue; the recorded voice is the model
  pronunciation.** The clips are neural TTS (Edge zh-CN-XiaoxiaoNeural), clear
  and natural, not a studio recording; contours remain synthesized and teach
  the *shape* of each tone.
- One day: six orders on the street, fifteen words in the supermarket. The
  data is plain objects, so more days/phrases are a data edit.
- The question/word set is fixed; there is no free-text "ask anything" mode.
- Movement is straight-line with AABB collision (street corridor, facade,
  store fixtures); the camera is a fixed-angle follow camera.
- The optional 🎤 Say it button only appears when the browser exposes
  SpeechRecognition, and may use an online service — the rest of the game is
  fully offline.
- Three.js r180 is vendored and inlined (MIT — see `yeshi/vendor/LICENSE`).
