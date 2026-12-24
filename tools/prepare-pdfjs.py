"""Prepare the PDF.js legacy build for older browsers, including offline workers."""

import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / "vendor" / "pdfjs"
NOTICE = "// PDF Unpack: replaced a class static block with a private static field for older browsers.\n"
INITIALIZER = "static #init=(()=>{"


def prepare(source, following_member, prefix):
    if source.startswith(NOTICE):
        # Regenerate the preamble when compat.js changes.
        source = source[source.index("/**\n * @licstart"):]
        if "static{" in source or source.count(INITIALIZER) != 1 or source.count("})();" + following_member) != 1:
            raise ValueError("Unexpected prepared PDF.js initializer")
        return NOTICE + prefix + source

    # Keep the original class scope, initialization order and lexical `this`.
    # Match the member after each block explicitly so an upstream change fails loudly.
    end = "}" + following_member
    if source.count("static{") != 1 or source.count(end) != 1 or "#init" in source:
        raise ValueError("Unexpected PDF.js layout. Check the original static block.")
    start, body = source.split("static{")
    block, rest = body.split(end)
    return NOTICE + prefix + start + INITIALIZER + block + "})();" + following_member + rest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if the files need updating")
    args = parser.parse_args()
    # WebKit 15 can bypass the service worker for a module worker's imports.
    compat = "// PDF Unpack: bundled from compat.js for offline use.\n"
    compat += (ROOT / "compat.js").read_text(encoding="utf-8")
    changes = {}
    for filename, following_member, prefix in (
        ("pdf.mjs", "constructor({name:t=null,port:e=null,verbosity:", ""),
        ("pdf.worker.mjs", "static setup(e,t){", compat),
    ):
        path = VENDOR / filename
        source = path.read_text(encoding="utf-8")
        prepared = prepare(source, following_member, prefix)
        if source != prepared:
            changes[path] = prepared
    if args.check and changes:
        raise SystemExit("Run python3 tools/prepare-pdfjs.py to update the PDF.js files.")
    for path, source in changes.items():
        path.write_text(source, encoding="utf-8")
