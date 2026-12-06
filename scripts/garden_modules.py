"""Refresh or verify the garden viewers' inline, content-versioned import maps."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from textwrap import indent

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / "ryoan-ji" / "vendor"
# The project uses literal relative specifiers in imports, re-exports, and import().
LOCAL_IMPORT = re.compile(r"""(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)["'](\.{1,2}/[^"'\s]+\.m?js)["']""")
IMPORT_MAP = re.compile(r'(<script type="importmap">).*?(    </script>)', re.DOTALL)
ENTRY = re.compile(r'(<script type="module" src=")\./app\.js(?:\?[^"]*)?("></script>)')


def url(path, page_dir):
    relative = Path(os.path.relpath(path, page_dir)).as_posix()
    return relative if relative.startswith("../") else "./" + relative


def module_urls(page_dir):
    versions = {}
    pending = [page_dir / "app.js"]
    while pending:
        path = pending.pop()
        key = url(path, page_dir)
        if key in versions or VENDOR in path.parents:
            continue
        source = path.read_text(encoding="utf-8")
        digest = hashlib.sha256(source.encode("utf-8")).hexdigest()[:12]
        versions[key] = f"{key}?v={digest}"
        pending.extend((path.parent / spec).resolve() for spec in LOCAL_IMPORT.findall(source))
    return dict(sorted(versions.items()))


def updated_html(page_dir, html):
    versions = module_urls(page_dir)
    vendor = url(VENDOR, page_dir) + "/"
    imports = {"three": vendor + "three.module.min.js", "three/addons/": vendor, **versions}
    manifest = indent(json.dumps({"imports": imports}, indent=2), "      ")
    html, maps = IMPORT_MAP.subn(lambda m: f"{m[1]}\n{manifest}\n{m[2]}", html)
    html, entries = ENTRY.subn(lambda m: f'{m[1]}{versions["./app.js"]}{m[2]}', html)
    if (maps, entries) != (1, 1):
        raise ValueError(f"Expected one import map and one app.js entry in {page_dir.name}/index.html")
    return html


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true", help="fail if either viewer needs an update")
    mode.add_argument("--write", action="store_true", help="write current module URLs to both pages")
    args = parser.parse_args()
    stale = []
    for site in ("ryoan-ji", "kennin-ji"):
        page = ROOT / site / "index.html"
        current = page.read_text(encoding="utf-8")
        updated = updated_html(page.parent, current)
        if updated != current:
            if args.write:
                page.write_text(updated, encoding="utf-8")
            else:
                stale.append(site)
    if stale:
        print(f"Outdated module URLs in {', '.join(stale)}. Run python3 scripts/garden_modules.py --write.",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
