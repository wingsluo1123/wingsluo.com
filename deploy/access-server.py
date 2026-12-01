#!/usr/bin/python3
"""Password gate used by Caddy's forward_auth before serving static content."""

from collections import OrderedDict
import base64
import hashlib
import hmac
from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import re
from pathlib import Path
import secrets
import threading
import time
from urllib.parse import parse_qs, quote, unquote, urlsplit


ORIGIN = os.environ.get('BLOG_ORIGIN', 'https://wingsluo.com')
COOKIE = '__Host-blog-access'
LIFETIME = 7 * 24 * 60 * 60
CONFIG = json.loads(Path(os.environ.get(
    'BLOG_ACCESS_CONFIG', '/etc/wingsluo-access/credentials.json'
)).read_text())
SECRET = bytes.fromhex(CONFIG['session_secret'])
PASSWORD_HASH = bytes.fromhex(CONFIG['password_hash'])
SALT = bytes.fromhex(CONFIG['salt'])
SITE = Path(os.environ.get('BLOG_SITE_ROOT', '/var/www/wingsluo-live/current'))
ATTEMPTS = OrderedDict()
LOCK = threading.Lock()


def safe_next(value):
    decoded = unquote(value)
    if (not value.startswith('/') or decoded.startswith('//')
            or any(character in decoded for character in ['\\', '\r', '\n', '\x00'])
            or decoded.startswith('/_access/')):
        return '/'
    return value


def signature(value):
    return hmac.new(SECRET, value.encode() + PASSWORD_HASH, hashlib.sha256).hexdigest()


def valid_cookie(header):
    try:
        cookie = SimpleCookie()
        cookie.load(header or '')
        value = cookie[COOKIE].value
        expires, nonce, signed = value.split('.')
        remaining = int(expires) - int(time.time())
        return (0 < remaining <= LIFETIME and len(nonce) == 32
                and hmac.compare_digest(signature(expires + '.' + nonce), signed))
    except (KeyError, ValueError, CookieError):
        return False


def limited(client, record=False):
    now = time.monotonic()
    with LOCK:
        while ATTEMPTS and next(iter(ATTEMPTS.values()))[1] <= now:
            ATTEMPTS.popitem(last=False)
        count, until = ATTEMPTS.get(client, (0, now + 600))
        if record:
            if len(ATTEMPTS) >= 4096 and client not in ATTEMPTS:
                ATTEMPTS.popitem(last=False)
            ATTEMPTS[client] = (count + 1, until)
        return count >= 10


class AccessHandler(BaseHTTPRequestHandler):
    def log_message(self, format_string, *args):
        pass

    def respond(self, status, body=b'', headers=None, script_hashes=()):
        self.send_response(status)
        self.send_header('Cache-Control', 'private, no-store, max-age=0')
        self.send_header('X-Robots-Tag', 'noindex, nofollow, noarchive')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'same-origin')
        self.send_header('Content-Security-Policy',
                         "default-src 'none'; style-src 'self' 'unsafe-inline'; "
                         "script-src 'self' 'wasm-unsafe-eval' " + ' '.join(script_hashes) + "; "
                         "font-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; "
                         "form-action 'self'; frame-ancestors 'none'; base-uri 'none'")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def login_page(self, next_path, error='', status=200):
        from html import escape
        template = (SITE / 'access-login/index.html').read_text(encoding='utf8')
        script_hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(script.encode()).digest()).decode() + "'"
                         for script in re.findall(r'<script\b[^>]*>(.*?)</script>', template, re.S) if script]
        hashes_file = SITE / '_access/script-hashes.json'
        if hashes_file.exists():
            script_hashes = sorted(set(script_hashes + json.loads(hashes_file.read_text())))
        body = template.replace('{{NEXT}}', escape(safe_next(next_path), quote=True))
        body = body.replace('{{ERROR}}', escape(error))
        self.respond(status, body.encode('utf8'), {'Content-Type': 'text/html; charset=utf-8'}, script_hashes)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == '/check':
            requested_path = urlsplit(self.headers.get('X-Forwarded-Uri', '/')).path
            public_assets = json.loads((SITE / '_access/assets.json').read_text())
            if requested_path in public_assets or valid_cookie(self.headers.get('Cookie')):
                self.respond(204)
            else:
                next_path = safe_next(self.headers.get('X-Forwarded-Uri', '/'))
                self.respond(303, headers={
                    'Location': '/_access/login?next=' + quote(next_path, safe=''),
                })
        elif url.path == '/_access/login':
            target = safe_next(parse_qs(url.query).get('next', ['/'])[0])
            if valid_cookie(self.headers.get('Cookie')):
                self.respond(303, headers={'Location': target})
            else:
                self.login_page(target)
        else:
            self.respond(404)

    def do_HEAD(self):
        self.do_GET()

    def do_POST(self):
        if self.headers.get('Origin') != ORIGIN:
            self.respond(403)
            return
        if self.path == '/_access/logout':
            self.respond(303, headers={
                'Location': '/_access/login',
                'Set-Cookie': COOKIE + '=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax',
                'Clear-Site-Data': '"cache", "cookies"',
            })
            return
        if self.path != '/_access/login':
            self.respond(404)
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            self.respond(400)
            return
        if not 0 < length <= 2048:
            self.respond(413)
            return
        if self.headers.get_content_type() != 'application/x-www-form-urlencoded':
            self.respond(415)
            return
        form = parse_qs(self.rfile.read(length).decode('utf8', errors='replace'))
        target = safe_next(form.get('next', ['/'])[0])
        client = self.headers.get('X-Blog-Client', self.client_address[0])
        if limited(client):
            self.login_page(target, '尝试次数过多，请 10 分钟后再试。', 429)
            return
        digest = hashlib.pbkdf2_hmac('sha256', form.get('password', [''])[0].encode(), SALT, 600000)
        if not hmac.compare_digest(digest, PASSWORD_HASH):
            limited(client, record=True)
            self.login_page(target, '密码不正确，请重新输入。', 401)
            return
        with LOCK:
            ATTEMPTS.pop(client, None)
        value = str(int(time.time()) + LIFETIME) + '.' + secrets.token_hex(16)
        value += '.' + signature(value)
        self.respond(303, headers={
            'Location': target,
            'Set-Cookie': COOKIE + '=' + value + '; Path=/; Max-Age=' + str(LIFETIME)
                          + '; Secure; HttpOnly; SameSite=Lax',
        })


if __name__ == '__main__':
    server = ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('BLOG_ACCESS_PORT', '4323'))), AccessHandler)
    server.serve_forever()
