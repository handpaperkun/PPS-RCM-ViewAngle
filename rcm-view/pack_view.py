"""Embed the viewer, its original mesh data, Three.js license, and BOM in one HTML."""
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"
manual = (ROOT.parent / "配件与五金.md").read_text(encoding="utf-8")
(DIST / "assets/bom.js").write_text("window.bomText=" + json.dumps(manual, ensure_ascii=False) + ";\n", encoding="utf-8")
html = (DIST / "index.html").read_text(encoding="utf-8")
css = (DIST / "viewer.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="viewer.css">', "<style>\n" + css + "\n</style>")

def embed_script(match):
    code = (DIST / match.group(1)).read_text(encoding="utf-8")
    if match.group(1) == "vendor/three.js":
        license_text = (DIST / "vendor/THREE-LICENSE.txt").read_text(encoding="utf-8")
        code = "/*\n" + license_text + "\n*/\n" + code
    code = re.sub(r"</script", lambda _: r"<\/script", code, flags=re.I)
    return "<script>\n" + code + "\n</script>"

html = re.sub(r'<script src="([^"]+)"></script>', embed_script, html)
html = html.replace('href="../../配件与五金.md"', 'href="配件与五金.md"')
license_text = (ROOT.parent / "LICENSE").read_text(encoding="utf-8")
html = html.replace("</body>", '<script type="text/plain" id="project-license">\n' + license_text + "\n</script>\n</body>")
out = ROOT.parent / "RCM视角分析仪.html"
out.write_text(html, encoding="utf-8")
print(f"Offline viewer: {out.stat().st_size:,} bytes")
