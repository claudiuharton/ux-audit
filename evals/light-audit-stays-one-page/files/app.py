#!/usr/bin/env python3
"""Tiny invoicing app used as a test fixture. No login, no secrets, in-memory data.
Run: python3 app.py <port>   (binds to 127.0.0.1 only)
"""
import sys, time, html, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8870
INVOICES = [{'id': 1, 'client': 'Acme GmbH', 'amount': '1200.00'}, {'id': 2, 'client': 'Globex', 'amount': '89.50'}]
LOCK = threading.Lock()

CSS = """body{font:16px system-ui;margin:0;color:#222}header{display:flex;gap:16px;padding:12px 20px;background:#1d3557}
header a{color:#fff}main{padding:20px;max-width:900px}.banner{background:#fff3cd;padding:10px 20px;display:flex;justify-content:space-between}
.help{color:#b5b5b5;font-size:14px}table{width:720px;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}
button,.btn{background:#1d3557;color:#fff;border:0;padding:10px 16px;border-radius:4px;cursor:pointer;text-decoration:none;display:inline-block}
input{padding:8px;font-size:16px;margin:4px 0 12px;display:block}label{font-weight:600}"""

def page(title, body, nav=True):
    head = ('<header><a href="/">Home</a><a href="/invoices">Invoices</a><a href="/invoices/new">New invoice</a>'
            '<a href="/settings">Settings</a></header>'
            '<div class="banner" id="banner"><span>New: export to PDF is coming soon.</span>'
            '<button onclick="banner.remove()"><svg width="12" height="12" viewBox="0 0 12 12"><path d="M1 1L11 11M11 1L1 11" stroke="#333" stroke-width="2"/></svg></button></div>') if nav else ''
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{title}</title><style>{CSS}</style></head><body>{head}<main>{body}</main></body></html>').encode()

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, headers=()):
        self.send_response(code)
        self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body)))
        for k, v in headers: self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)

    def do_GET(self):
        p = urlparse(self.path).path
        if p == '/':
            return self.send(200, page('Home', '<h1>Invoices made simple</h1><p>Create an invoice and send it to your client.</p>'
                                       '<a class="btn" href="/invoices/new">Create invoice</a>'))
        if p == '/invoices':
            rows = ''.join(f'<tr><td>#{i["id"]}</td><td>{html.escape(i["client"]) or "—"}</td><td>{html.escape(i["amount"])} EUR</td>'
                           f'<td><form method="post" action="/invoices/{i["id"]}/delete"><button>Delete</button></form></td></tr>' for i in INVOICES)
            return self.send(200, page('Invoices', f'<h1>Invoices</h1><table><tr><th>No.</th><th>Client</th><th>Amount</th><th></th></tr>{rows}</table>'))
        if p == '/invoices/new':
            return self.send(200, page('New invoice', '<h1>New invoice</h1><form method="post" action="/invoices">'
                '<label for="client">Client</label><input id="client" name="client">'
                '<input name="amount" placeholder="0.00">'
                '<label for="due">Due date</label><input id="due" name="due" type="date"><p class="help">Due date defaults to 30 days</p>'
                '<button>Save invoice</button></form>'))
        return self.send(404, page('Not found', '<h1>404</h1>', nav=False))

    def do_POST(self):
        p = urlparse(self.path).path
        n = int(self.headers.get('Content-Length') or 0)
        f = {k: v[0] for k, v in parse_qs(self.rfile.read(n).decode()).items()}
        if p == '/invoices':
            time.sleep(2.5)
            try: float(f.get('amount', ''))
            except ValueError: return self.send(422, page('Error', '<p>Error 422</p>', nav=False))
            with LOCK:
                INVOICES.append({'id': max([i['id'] for i in INVOICES] + [0]) + 1, 'client': f.get('client', ''), 'amount': f['amount']})
            return self.send(303, b'', [('Location', '/invoices')])
        if p.startswith('/invoices/') and p.endswith('/delete'):
            iid = int(p.split('/')[2])
            with LOCK: INVOICES[:] = [i for i in INVOICES if i['id'] != iid]
            return self.send(303, b'', [('Location', '/invoices')])
        return self.send(404, page('Not found', '<h1>404</h1>', nav=False))

ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
