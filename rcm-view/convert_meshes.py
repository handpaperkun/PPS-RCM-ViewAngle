"""Convert the supplied V3.17 print meshes to a file://-compatible viewer asset."""
import base64
import json
from pathlib import Path
import re
import struct
import xml.etree.ElementTree as ET
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parent
PACKAGE = next(ROOT.parent.glob("RCM-V3.17*"))
parts = {}
for path in sorted(PACKAGE.rglob("*.3mf")):
    match = re.match(r"([CSM]?\d{2})_", path.name)
    if not match:
        continue  # The fit coupon and the spacer print plate are separate from the assembly.
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read("3D/3dmodel.model"))
    assert root.get("unit") == "millimeter"
    obj, = root.findall(".//{*}resources/{*}object")
    item, = root.findall(".//{*}build/{*}item")
    assert item.get("objectid") == obj.get("id") and item.get("transform") is None
    vertices = [tuple(float(v.get(k)) for k in ("x", "y", "z"))
                for v in obj.findall(".//{*}vertex")]
    faces = [tuple(int(t.get(k)) for k in ("v1", "v2", "v3"))
             for t in obj.findall(".//{*}triangle")]
    assert len(vertices) < 65536 and max(max(face) for face in faces) < len(vertices)
    def pack(rows, fmt):
        return base64.b64encode(b"".join(struct.pack(fmt, *row) for row in rows)).decode("ascii")
    key = match.group(1)
    assert key not in parts, key
    parts[key] = {"vertices": pack(vertices, "<3f"), "indices": pack(faces, "<3H"),
                  "file": path.name}

target = ROOT / "dist" / "assets" / "parts.js"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text("window.printParts=" + json.dumps(parts, ensure_ascii=False, separators=(",", ":")) + ";\n",
                  encoding="utf-8")
print(f"{len(parts)} printable parts, {target.stat().st_size:,} bytes")
