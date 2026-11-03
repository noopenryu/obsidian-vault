"""Check search coverage, internal links, and accidental vault metadata publication."""
import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"
BASE = "/obsidian-vault"
errors = []


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key not in {"href", "src"} or not value:
                continue
            url = urlsplit(value)
            if url.scheme or url.netloc or not url.path.startswith("/"):
                continue
            path = unquote(url.path)
            if not (path == BASE or path.startswith(BASE + "/")):
                errors.append(f"URL missing project base path: {value}")
                continue
            target = SITE / path.removeprefix(BASE).lstrip("/")
            if target.is_dir():
                target /= "index.html"
            if not target.is_file():
                errors.append(f"Missing internal destination: {value}")


index = json.loads((SITE / "search.json").read_text())
notes = [path for path in ROOT.rglob("*.md")
         if not any(part.startswith((".", "_")) or part in {"vendor", "scripts"} for part in path.relative_to(ROOT).parts)
         and path.name not in {"README.md", "AGENTS.md"}]
if len(index) != len(notes):
    errors.append(f"Expected {len(notes)} indexed notes, got {len(index)}")
if len({note["url"] for note in index}) != len(index):
    errors.append("Duplicate note URLs")
for page in SITE.rglob("*.html"):
    parser = Links()
    parser.feed(page.read_text())
    if "![[" in page.read_text():
        errors.append(f"Unconverted image embed: {page}")
for private_path in [".obsidian", ".git", "Gemfile", "Gemfile.lock", "scripts", "README.md"]:
    if (SITE / private_path).exists():
        errors.append(f"Unexpected published path: {private_path}")
if errors:
    raise SystemExit("\n".join(sorted(set(errors))))
print(f"Checked {len(index)} notes, search index, internal links, images, and excluded files.")
