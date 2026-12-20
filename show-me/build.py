#!/usr/bin/env python3
"""Show Me build — bundles modular source into ONE standalone HTML file.

    python build.py

Output: dist/show-me.html — double-click it, works offline, no CDN, no network.
The shell keeps the core script as text (#showme-core) so the app can clone
itself into an exported file with the chosen setup embedded (#app-config).
"""

import sys
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT / "dist" / "show-me.html"

# order matters: parser -> sim -> render -> app
CORE_FILES = [
    "parse.js",
    "sim.js",
    "render.js",
    "app.js",
]


def main() -> None:
    template = (SRC / "index.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    core = "\n;\n".join((SRC / f).read_text(encoding="utf-8" if False else "utf-8") for f in CORE_FILES)

    # the core lives inside <script type="text/plain"> — it must not contain
    # a literal closing script tag, or the HTML parser would end the block early
    if "</script" in core.lower():
        sys.exit("core contains a literal </script — use concatenation instead")
    if "</style" in css.lower():
        sys.exit("css contains a literal </style")

    html = template
    html = html.replace("/*__CSS__*/", css)
    html = html.replace("/*__CONFIG__*/", "null")
    html = html.replace("/*__CORE__*/", core)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT}  ({OUT.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
