#!/usr/bin/env python3
"""Generate the embedded voice clips for YÈSHÌ 夜市.

    python tools/gen_voice.py            # generate missing clips
    python tools/gen_voice.py --force    # regenerate everything

Reads the phrase + supermarket word list from src/data.js, asks Microsoft
Edge's neural Mandarin voice (zh-CN-XiaoxiaoNeural via the `edge-tts`
package) for one mp3 per item, and writes assets/voice/<id>.mp3 plus
assets/voice/manifest.json. The build embeds these clips as base64, so the
finished HTML plays them fully offline.

Requires: pip install edge-tts  (build-time only — not needed to play/build)
"""

import asyncio
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent.parent
DATA = ROOT / "src" / "data.js"
OUT = ROOT / "assets" / "voice"

VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "-12%"          # slightly slower for learners


def items():
    text = DATA.read_text(encoding="utf-8")
    found = re.findall(r"id:\s*'([^']+)',\s*hanzi:\s*'([^']+)'", text)
    if not found:
        sys.exit("no id/hanzi pairs found in src/data.js")
    return found


async def main() -> None:
    force = "--force" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        import edge_tts
    except ImportError:
        sys.exit("edge-tts is not installed — run: python -m pip install edge-tts")

    manifest = {}
    for item_id, hanzi in items():
        mp3 = OUT / f"{item_id}.mp3"
        if force or not mp3.exists() or mp3.stat().st_size < 500:
            for attempt in range(5):
                try:
                    com = edge_tts.Communicate(hanzi, VOICE, rate=RATE)
                    await com.save(str(mp3))
                    if mp3.exists() and mp3.stat().st_size > 500:
                        break
                except Exception as e:
                    if attempt == 4:
                        raise
                    await asyncio.sleep(1.5 * (attempt + 1))
        manifest[item_id] = {"text": hanzi, "file": mp3.name, "bytes": mp3.stat().st_size, "voice": VOICE}
        print(f"  {item_id:12s} {mp3.stat().st_size:6d} bytes")
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"wrote {len(manifest)} clips to {OUT}")


if __name__ == "__main__":
    asyncio.run(main())
