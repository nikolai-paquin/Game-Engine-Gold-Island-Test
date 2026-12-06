#!/usr/bin/env python3
"""Takes the island's cooked files from the page and writes them under public/cooked-v5/rock/.

Run from the project's folder:  python3 v5/cook-receiver.py
then open  http://localhost:5230/v5.html?cook  and wait for the walk to begin. See v5/cook.md.
It listens on this machine only (127.0.0.1:5231) and writes only into that one folder.
"""
import os, re, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

# (a folder's name may be given: `python3 v5/cook-receiver.py rock-256` for the phone's rock, cooked with ?rock=small&cook)
FOLDER = sys.argv[1] if len(sys.argv) > 1 and re.match(r'^rock(-\d+)?$', sys.argv[1]) else 'rock'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'cooked-v5', FOLDER)
NAME = re.compile(r'^/([a-z0-9]{8,64}\.rock|index\.json)$')

class Receiver(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'PUT, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'content-type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_PUT(self):
        m = NAME.match(self.path)
        if not m:
            self.send_response(400); self._cors(); self.end_headers(); return
        n = int(self.headers.get('content-length', '0'))
        os.makedirs(OUT, exist_ok=True)
        tmp = os.path.join(OUT, m.group(1) + '.part')
        with open(tmp, 'wb') as f:
            left = n
            while left > 0:
                chunk = self.rfile.read(min(left, 1 << 20))
                if not chunk: break
                f.write(chunk); left -= len(chunk)
        os.replace(tmp, os.path.join(OUT, m.group(1)))
        self.send_response(200); self._cors(); self.end_headers()
        print(f'{m.group(1)}  {n / 1e6:.1f} MB', flush=True)
    def log_message(self, *a): pass

if __name__ == '__main__':
    print(f'Writing to {OUT}; listening on http://127.0.0.1:5231 (Ctrl-C to stop)', flush=True)
    HTTPServer(('127.0.0.1', 5231), Receiver).serve_forever()
