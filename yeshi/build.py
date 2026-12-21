#!/usr/bin/env python3
"""YÈSHÌ 夜市 build — bundles modular source into ONE standalone HTML file.

    python build.py

Output: dist/yeshi.html — double-click it, works offline, no CDN.
Everything (three.js, game code, CSS) is inlined; nothing is fetched at
runtime. Source files stay modular during development.
"""

import base64
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
VENDOR = ROOT / "vendor"
VOICE = ROOT / "assets" / "voice"
OUT = ROOT / "dist" / "yeshi.html"

# order matters: data -> audio -> render -> ui -> main
GAME_FILES = [
    "data.js",
    "audio.js",
    "render.js",
    "ui.js",
    "main.js",
]


def inline_voice() -> str:
    """Embed the recorded pronunciation clips (assets/voice/*.mp3) as base64
    data URLs on SCRAP.VOICE so the single HTML plays them offline."""
    clips = sorted(VOICE.glob("*.mp3")) if VOICE.exists() else []
    if not clips:
        print("warning: no voice clips in assets/voice — run tools/gen_voice.py")
        return "window.SCRAP = window.SCRAP || {}; window.SCRAP.VOICE = {};"
    parts = []
    for mp3 in clips:
        b64 = base64.b64encode(mp3.read_bytes()).decode("ascii")
        parts.append(f'"{mp3.stem}":"data:audio/mpeg;base64,{b64}"')
    return "window.SCRAP = window.SCRAP || {}; window.SCRAP.VOICE = {" + ",".join(parts) + "};"


def strip_three_exports(code: str) -> str:
    """three r180 ships multiple export{} blocks: a re-export with a module
    source (export{...}from"./three.core.min.js"), re-exports after the core
    import, and the tail. Strip them all, including any trailing from-spec."""
    return re.sub(r'export\{[^}]*\}(?:\s*from\s*"[^"]*")?;?', "", code)


def parse_export_map(code: str):
    """'export{aa as Name,bb}' -> [(internal, public), ...] from the LAST
    export block (earlier ones are core re-exports)."""
    last = None
    for m in re.finditer(r"export\{([^}]*)\}", code):
        last = m
    pairs = []
    for part in last.group(1).split(","):
        part = part.strip()
        if not part:
            continue
        if " as " in part:
            internal, public = (x.strip() for x in part.split(" as "))
        else:
            internal = public = part
        pairs.append((internal, public))
    return pairs


def inline_three() -> str:
    """Merge three.core.min.js + three.module.min.js into one classic script
    exposing a global THREE namespace. r180 splits the library: the module
    file imports names from the core file, so we rewire that import into a
    destructure, strip every export statement and synthesize THREE from the
    union of the module's export blocks (re-exported names resolve through
    the core namespace)."""
    core_raw = (VENDOR / "three.core.min.js").read_text(encoding="utf-8")
    mod_raw = (VENDOR / "three.module.min.js").read_text(encoding="utf-8")

    core = strip_three_exports(core_raw)
    core += ";const __CORE={" + ",".join(f"{pub}:{inte}" for inte, pub in parse_export_map(core_raw)) + "};"
    core = "(()=>{" + core + ";window.__CORE=__CORE;})();"

    imp = re.search(r"import\s*\{([^}]*)\}\s*from\s*\"[^\"]*\";?", mod_raw)
    if not imp:
        sys.exit("unexpected three.module.min.js: no core import found")
    pairs = []
    for part in imp.group(1).split(","):
        part = part.strip()
        if not part:
            continue
        if " as " in part:
            public, internal = (x.strip() for x in part.split(" as "))
        else:
            internal = public = part
        pairs.append(f"{public}:{internal}")
    mod = mod_raw[: imp.start()] + "const{" + ",".join(pairs) + "}=window.__CORE;" + mod_raw[imp.end():]

    # synthesize THREE from every export block in the module file
    entries = {}
    for m in re.finditer(r'export\{([^}]*)\}(?:\s*from\s*"([^"]*)")?;?', mod_raw):
        from_core = bool(m.group(2))
        for part in m.group(1).split(","):
            part = part.strip()
            if not part:
                continue
            if " as " in part:
                a, b = (x.strip() for x in part.split(" as "))
                src, public = (a, b) if not from_core else (a, b)  # export{src as public}from
            else:
                src = public = part
            entries[public] = f"__CORE.{src}" if from_core else src
    mod = strip_three_exports(mod)
    mod += ";const THREE={" + ",".join(f"{pub}:{expr}" for pub, expr in entries.items()) + "};"
    mod = "(()=>{" + mod + ";window.THREE=THREE;})();"
    return core + "\n" + mod


def main() -> None:
    three_path = VENDOR / "three.module.min.js"
    if not three_path.exists():
        sys.exit("vendor/three.module.min.js missing — see README to fetch it once.")

    template = (SRC / "index.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    game = "\n;\n".join((SRC / f).read_text(encoding="utf-8") for f in GAME_FILES)
    # one shared scope for all game files, isolated from three.js internals
    game = "(() => {\n" + inline_voice() + "\n" + game + "\n})();"

    html = template
    html = html.replace("/*__CSS__*/", lambda_maybe(css))
    html = html.replace("/*__THREE__*/", inline_three())
    html = html.replace("/*__GAME__*/", game)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT}  ({OUT.stat().st_size / 1024:.0f} KB)")


def lambda_maybe(css: str) -> str:
    """CSS may contain the placeholder substring in theory; guard is trivial."""
    return css.replace("\\", "\\\\") if "/*__" in css else css


if __name__ == "__main__":
    main()
