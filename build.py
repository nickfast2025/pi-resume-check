"""Build both offline pages and the self-contained Codex skill from checked-in sources."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parent

def emit(rel, text):
    dest = root / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(text.encode("utf-8"))

samples = {key:(root/"evidence"/f"{key}.jsonl").read_text(encoding="utf-8")
           for key in ("split", "linear", "broken", "compact")}
template = (root / "page.in").read_text(encoding="utf-8")
checker = (root / "check.cjs").read_text(encoding="utf-8")
emit(".agents/skills/pi-resume-check/scripts/check.cjs", checker)
engine = checker.split("if (typeof module !==")[0]
for locale, rel in (("en", "index.html"), ("zh", "zh/index.html")):
    html = re.sub(r"\[\[(.*?)\|\|(.*?)\]\]", lambda match: match[1 if locale=="en" else 2],template)
    if "[[" in html or "]]" in html:
        raise ValueError("Unresolved translation marker")
    html = html.replace("/*ENGINE*/",engine).replace("/*SAMPLES*/", json.dumps(samples).replace("<", "\\u003c"))
    emit(rel, html)
