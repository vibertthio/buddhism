#!/usr/bin/env python3
"""Serve this repository on localhost, with media Range requests and no dotfiles."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import re
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        self.byte_range = None
        decoded = unquote(urlsplit(self.path).path)
        candidate = (ROOT / decoded.lstrip("/")).resolve()
        if (not candidate.is_relative_to(ROOT) or
                any(part.startswith(".") for part in Path(decoded).parts if part not in ("/", "")) or
                any(part.startswith(".") for part in candidate.relative_to(ROOT).parts)):
            self.send_error(404)
            return None
        if self.headers.get("Range") and candidate.is_file():
            size = candidate.stat().st_size
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers["Range"].strip())
            try:
                if not match or not any(match.groups()):
                    raise ValueError
                left, right = match.groups()
                if left:
                    start, end = int(left), min(size-1, int(right) if right else size-1)
                else:
                    length = int(right)
                    if length <= 0:
                        raise ValueError
                    start, end = max(0, size-length), size-1
                if not 0 <= start <= end < size:
                    raise ValueError
            except ValueError:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            file = candidate.open("rb")
            file.seek(start)
            self.byte_range = (start, end)
            self.send_response(206)
            self.send_header("Content-Type", self.guess_type(str(candidate)))
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(end-start+1))
            self.end_headers()
            return file
        return super().send_head()

    def end_headers(self):
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def copyfile(self, source, outputfile):
        try:
            if self.byte_range is None:
                return super().copyfile(source, outputfile)
            remaining = self.byte_range[1] - self.byte_range[0] + 1
            while remaining:
                chunk = source.read(min(65536, remaining))
                if not chunk:
                    break
                outputfile.write(chunk)
                remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass  # Switching versions can cancel a media request.


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), partial(Handler, directory=str(ROOT)))
    print(f"Reading library: http://127.0.0.1:{args.port}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
