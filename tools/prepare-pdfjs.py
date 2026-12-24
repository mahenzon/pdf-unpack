"""Prepare the PDF.js legacy build for offline use and local attachment extraction."""

import argparse
import hashlib
import re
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


def prepare_attachment_reply(source):
    # Uncompressed attachments may be views into the whole PDF. Structured cloning
    # copies their entire backing buffer. Transfer a private copy of just the view
    # so the worker can still use the original bytes for later requests.
    reply = "r.postMessage({sourceName:n,targetName:a,callback:Ef,callbackId:e.callbackId,data:t})"
    updated = (
        'let transfer;if(e.action==="GetAttachmentContent"&&t instanceof Uint8Array){'
        't=t.slice();transfer=[t.buffer]}'
        + reply[:-1] + ",transfer)"
    )
    if source.count(reply) + source.count(updated) != 1:
        raise ValueError("Unexpected PDF.js worker reply. Check attachment transfers.")
    return source.replace(reply, updated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="fail if the files need updating")
    args = parser.parse_args()
    # WebKit 15 can bypass the service worker for a module worker's imports.
    compat = "// PDF Unpack: transfer only the requested attachment bytes in worker replies.\n"
    compat += "// PDF Unpack: bundled from compat.js for offline use.\n"
    compat += (ROOT / "compat.js").read_text(encoding="utf-8")
    changes = {}
    digest = hashlib.sha256()
    for filename, following_member, prefix in (
        ("pdf.mjs", "constructor({name:t=null,port:e=null,verbosity:", ""),
        ("pdf.worker.mjs", "static setup(e,t){", compat),
    ):
        path = VENDOR / filename
        source = path.read_text(encoding="utf-8")
        prepared = prepare(source, following_member, prefix)
        if filename == "pdf.worker.mjs":
            prepared = prepare_attachment_reply(prepared)
        digest.update(prepared.encode("utf-8"))
        if source != prepared:
            changes[path] = prepared

    # Keep the engine cache across UI releases, but always update the two modules together.
    worker = ROOT / "sw.js"
    source = worker.read_text(encoding="utf-8")
    updated, count = re.subn(r"pdfjs-[0-9a-f]{16}\b", "pdfjs-" + digest.hexdigest()[:16], source)
    if count != 1:
        raise ValueError("Expected one PDF.js cache key in sw.js")
    if updated != source:
        changes[worker] = updated

    if args.check and changes:
        raise SystemExit("Run python3 tools/prepare-pdfjs.py to update PDF.js and its cache key.")
    for path, source in changes.items():
        path.write_text(source, encoding="utf-8")
