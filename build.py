"""Bundle a one-file static deliverable with content-bound CSP."""
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
css = (SRC / "styles.css").read_text()
js = (SRC / "engine.js").read_text() + "\n" + (SRC / "ui.js").read_text()

def digest(value):
    return "'sha256-" + b64encode(sha256(value.encode()).digest()).decode() + "'"

assert '</script' not in js.lower() and '</style' not in css.lower()
csp = f"default-src 'none'; script-src {digest(js)}; style-src {digest(css)}; base-uri 'none'; form-action 'none'"
document = (SRC / "page.html").read_text().replace("{{CSP}}",csp).replace("{{CSS}}",css).replace("{{JS}}",js)
target = ROOT / "demo.html"
if sys.argv[1:] == ["--check"]:
    if not target.exists() or target.read_bytes() != document.encode():
        sys.exit("Generated demo differs. Run python3 build.py")
else:
    target.write_bytes(document.encode())
