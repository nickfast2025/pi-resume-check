"""Build both offline checkers, bilingual articles and the bundled Codex skill."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parent

def emit(rel, text):
    dest = root / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(text.encode("utf-8"))

samples = {key:(root/"evidence"/f"{key}.jsonl").read_text(encoding="utf-8")
           for key in ("split", "linear", "broken", "compact", "tool-branch", "tool-missing", "tool-kept", "tool-compact")}
template = (root / "page.in").read_text(encoding="utf-8")
article = (root / "article.in").read_text(encoding="utf-8")
checker = (root / "check.cjs").read_text(encoding="utf-8")
emit(".agents/skills/pi-resume-check/scripts/check.cjs", checker)
engine = checker.split("if (typeof module !==")[0]

def translate(source, locale):
    html = re.sub(r"\[\[(.*?)\|\|(.*?)\]\]", lambda match: match[1 if locale=="en" else 2], source)
    if "[[" in html or "]]" in html:
        raise ValueError("Unresolved translation marker")
    return html

def guide(slug, filename, locale):
    # Each guide starts with the title, description, preview image stem and alt text.
    header, body = (root / filename).read_text(encoding="utf-8").split("\n\n", 1)
    title, description, image, alt = header.splitlines()
    fields = dict(slug=slug, title=title, description=description, image=image, alt=alt, body=body.strip())
    return translate(re.sub(r"{{(\w+)}}", lambda m: fields[m[1]], article), locale)

for locale, folder in (("en", ""), ("zh", "zh/")):
    html = translate(template, locale)
    html = html.replace("/*ENGINE*/",engine).replace("/*SAMPLES*/", json.dumps(samples).replace("<", "\\u003c"))
    emit(folder + "index.html", html)
    for slug, filename in (("missing-tool-result", "guide.in"), ("after-compaction", "compaction.in")):
        emit(folder + slug + "/index.html", guide(slug, filename, locale))
