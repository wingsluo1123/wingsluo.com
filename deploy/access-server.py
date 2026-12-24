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
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timedelta, timezone
import threading
import time
from urllib.parse import parse_qs, quote, unquote, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError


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
TOKEN_FILE = Path('/etc/wingsluo-access/github-token')
BRANCH = 'feat/astropaper-blog'
REPO = 'https://api.github.com/repos/wingsluo1123/wingsluo.com'
PUBLISH_LOCK = threading.Lock()
DRAFTS = Path(os.environ.get('BLOG_DRAFTS_DB', '/var/lib/wingsluo-access/drafts.sqlite'))
DRAFT_ACTIONS = ('list', 'load', 'draft', 'create', 'delete')
# Every editor accepts any number of photos. Only this single-submission
# remembered-data safety budget still applies.
# Keep in sync with EDIT_IMAGE_BUDGET in src/scripts/markdown-editor.ts.
EDIT_IMAGE_BUDGET = 128 * 1024 * 1024
MAX_REQUEST_BYTES = EDIT_IMAGE_BUDGET + 4 * 1024 * 1024


def image_files(path, body, images):
    if not isinstance(images, dict):
        raise ValueError('Invalid image list')
    folder = 'images/' + path[len('src/content/posts/'):-3] + '/'
    files = {}
    size = 0
    for name, encoded in images.items():
        if not isinstance(encoded, str) or not re.fullmatch(r'[0-9a-f]{64}\.(webp|png)', name):
            raise ValueError('Invalid image')
        size += len(encoded)
        if size > EDIT_IMAGE_BUDGET:
            raise OverflowError
        if hashlib.sha256(encoded.encode()).hexdigest() != name.split('.')[0]:
            raise ValueError('Image checksum mismatch')
        raw = base64.b64decode(encoded, validate=True)
        if name.endswith('.webp'):
            valid = raw[:4] == b'RIFF' and raw[8:12] == b'WEBP' and int.from_bytes(raw[4:8], 'little') == len(raw)-8
        else:
            valid = raw.startswith(b'\x89PNG\r\n\x1a\n') and raw[12:16] == b'IHDR'
        if not valid or '/' + folder + name not in body:
            raise ValueError('Invalid or unreferenced image')
        files['public/' + folder + name] = encoded
    return files


def article_parts(raw):
    match = re.match(r'^---\n[\s\S]*?\n---[ \t]*\n', raw)
    if not match:
        raise ValueError('Invalid frontmatter')
    return raw[:match.end()], raw[match.end():]


def clean_tags(tags):
    if isinstance(tags, str):
        values = re.split('[,，]', tags)
    elif isinstance(tags, list) and all(isinstance(tag, str) for tag in tags):
        values = tags
    else:
        raise ValueError('Invalid tags')
    labels = list(dict.fromkeys(tag.strip() for tag in values if tag.strip()))
    if (len(labels) > 15 or any(len(tag) > 40 or not re.search(r'[^\W_]', tag)
            or re.search(r'[/\\?#%]', tag) for tag in labels)):
        raise ValueError('Invalid tags')
    return labels


def clean_description(description):
    if not isinstance(description, str) or len(description) > 500:
        raise ValueError('Invalid description')
    return description.strip()


def clean_title(title):
    if not isinstance(title, str):
        raise ValueError('Invalid title')
    title = title.strip()
    if not title or len(title) > 160 or any(ord(char) < 32 or ord(char) == 127 for char in title):
        raise ValueError('Invalid title')
    return title


def update_header(header, title=None, description=None, tags=None):
    """Rewrite only the requested top-level frontmatter fields.

    Other fields, their order and all untouched formatting stay byte-for-byte
    intact. This also replaces block-style or multi-line values for a field.
    """
    lines = header.splitlines(keepends=True)
    if len(lines) < 3 or lines[0].strip() != '---' or lines[-1].strip() != '---':
        raise ValueError('Invalid frontmatter')
    fields = []
    for line in lines[1:-1]:
        match = re.match(r'^([A-Za-z_][A-Za-z0-9_-]*):', line)
        if match:
            fields.append([match.group(1), [line]])
        elif fields:
            fields[-1][1].append(line)
        else:
            fields.append([None, [line]])
    updates = {}
    if title is not None:
        updates['title'] = 'title: ' + json.dumps(clean_title(title), ensure_ascii=False) + '\n'
    if description is not None:
        updates['description'] = 'description: ' + json.dumps(
            clean_description(description), ensure_ascii=False) + '\n'
    if tags is not None:
        updates['tags'] = 'tags: ' + json.dumps(clean_tags(tags), ensure_ascii=False) + '\n'
    output = []
    seen = set()
    for key, block in fields:
        if key in updates:
            if key not in seen:
                output.append(updates[key])
                seen.add(key)
        else:
            output.extend(block)
    for key in ('title', 'description', 'tags'):
        if key in updates and key not in seen:
            output.append(updates[key])
    return lines[0] + ''.join(output) + lines[-1]


def publish(source, original, body, token, images, expected_header=None,
            title=None, description=None, tags=None):
    path = source['path']
    if not re.fullmatch(r'src/content/posts/(?:[\w-]+/)*[\w-]+\.md', path):
        return 400
    files = image_files(path, body, images)
    headers = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json',
               'User-Agent': 'wingsluo-editor'}

    def github(endpoint, payload=None, method=None):
        data = None if payload is None else json.dumps(payload).encode()
        request = Request(REPO + endpoint, data=data, headers=headers, method=method)
        with urlopen(request, timeout=30) as response:
            return json.load(response)

    # Read the article at exactly the revision used as parent for the new tree.
    head = github('/git/ref/heads/' + BRANCH)['object']['sha'] if files else None
    endpoint = '/contents/' + quote(path)
    creating = original is None
    message = ('Create ' if creating else 'Update ') + path
    expected_header = source['header'] if expected_header is None else expected_header
    header = source['header']
    if not creating or files:
        try:
            current = github(endpoint + '?ref=' + quote(head or BRANCH, safe=''))
        except HTTPError as error:
            if not creating or error.code != 404:
                raise
        else:
            if creating:
                return 409
            raw = base64.b64decode(current['content']).decode('utf8').replace('\r\n', '\n')
            current_header, _ = article_parts(raw)
            if raw != expected_header + original:
                return 409
            # Use the repository's current header, not the deployed page's copy:
            # another edit may already be committed while deployment is pending.
            header = current_header
    if title is not None or description is not None or tags is not None:
        header = update_header(header, title=title, description=description, tags=tags)
    source['header'] = header
    text = header + body
    if not files:
        payload = {'branch': BRANCH, 'message': message,
                   'content': base64.b64encode(text.encode()).decode()}
        if not creating:
            payload['sha'] = current['sha']
        github(endpoint, payload, 'PUT')
        return 204

    entries = [{'path': path, 'mode': '100644', 'type': 'blob', 'content': text}]
    # Each blob is an independent GitHub round trip. Uploading them one by one
    # made a post with several photos wait for every request in series, so use
    # a small bounded pool and fetch the base tree alongside them.
    with ThreadPoolExecutor(max_workers=min(4, len(files)) + 1) as pool:
        base_future = pool.submit(github, '/git/commits/' + head)
        blob_futures = [
            pool.submit(github, '/git/blobs', {'content': content, 'encoding': 'base64'})
            for content in files.values()
        ]
        base = base_future.result()['tree']['sha']
        for target, future in zip(files, blob_futures):
            entries.append({'path': target, 'mode': '100644', 'type': 'blob',
                            'sha': future.result()['sha']})
    tree = github('/git/trees', {'base_tree': base, 'tree': entries})
    commit = github('/git/commits', {'message': message + ' with images',
                                     'tree': tree['sha'], 'parents': [head]})
    # Only this final fast-forward makes the article and its images visible.
    github('/git/refs/heads/' + BRANCH, {'sha': commit['sha'], 'force': False}, 'PATCH')
    return 204


def delete_article(source, original, expected_header, token):
    path = source['path']
    if not re.fullmatch(r'src/content/posts/(?:[\w-]+/)*[\w-]+\.md', path):
        return 400
    headers = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json',
               'User-Agent': 'wingsluo-editor'}
    endpoint = '/contents/' + quote(path)

    def github(url, payload=None, method=None):
        data = None if payload is None else json.dumps(payload).encode()
        request = Request(REPO + url, data=data, headers=headers, method=method)
        with urlopen(request, timeout=30) as response:
            return json.load(response)

    try:
        current = github(endpoint + '?ref=' + quote(BRANCH, safe=''))
    except HTTPError as error:
        if error.code == 404:
            return 204
        raise
    raw = base64.b64decode(current['content']).decode('utf8').replace('\r\n', '\n')
    expected_header = source['header'] if expected_header is None else expected_header
    if raw != expected_header + original:
        return 409
    github(endpoint, {'message': 'Delete ' + path, 'sha': current['sha'], 'branch': BRANCH}, 'DELETE')
    return 204


def new_header(title, tags, description):
    labels = clean_tags(tags)
    title = clean_title(title)
    date = datetime.now(timezone(timedelta(hours=8))).isoformat(timespec='seconds')
    fields = {'title': title, 'description': description or title, 'tags': labels, 'draft': False}
    lines = [key + ': ' + json.dumps(value, ensure_ascii=False) for key, value in fields.items()]
    return '---\npubDatetime: ' + date + '\n' + '\n'.join(lines) + '\n---\n\n'


def write_article(data):
    # All mutations run under PUBLISH_LOCK. A stale tab cannot replace another device's draft.
    action = data['action']
    with closing(sqlite3.connect(DRAFTS)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, version TEXT, '
                   'title TEXT, updated INTEGER, content TEXT)')
        if action == 'list':
            rows = db.execute('SELECT id, version, title, updated FROM drafts ORDER BY updated DESC')
            return {'drafts': [dict(zip(('id', 'version', 'title', 'updated'), row)) for row in rows]}
        key = data.get('id')
        if not isinstance(key, str) or not re.fullmatch(r'post-[0-9a-f]{16}', key):
            return 400
        row = db.execute('SELECT version FROM drafts WHERE id=?', (key,)).fetchone()
        if action == 'load':
            if not row:
                return 404
            content = db.execute('SELECT content FROM drafts WHERE id=?', (key,)).fetchone()[0]
            return dict(json.loads(content), version=row[0])
        if data.get('version') != (row[0] if row else None):
            return 409
        if action == 'delete':
            db.execute('DELETE FROM drafts WHERE id=?', (key,))
            return 204
        if action not in ('draft', 'create'):
            return 400
        fields = ('title', 'tags', 'description', 'body')
        if not all(isinstance(data.get(k), str) for k in fields):
            return 400
        title, tags, description, body = (data[k].strip() if k != 'body' else data[k] for k in fields)
        if len(title) > 160 or len(tags) > 400 or len(description) > 500 or len(body.encode()) > 900_000:
            return 413
        images = data.get('images', {})
        path = 'src/content/posts/' + key + '.md'
        if action == 'draft':
            image_files(path, body, images)
            version = secrets.token_hex(12)
            content = dict(title=title, tags=tags, description=description, body=body, images=images)
            db.execute('INSERT OR REPLACE INTO drafts VALUES (?,?,?,?,?)',
                       (key, version, title, int(time.time()*1000), json.dumps(content)))
            return {'version': version}
        if not body.strip() or not title:
            return 400
        if not TOKEN_FILE.is_file():
            return 503
        source = {'path': path, 'header': new_header(title, tags, description)}
        result = publish(source, None, body, TOKEN_FILE.read_text().strip(), images)
        if result == 204:
            db.execute('DELETE FROM drafts WHERE id=?', (key,))
        return result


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
        if url.path == '/_access/edit':
            if not valid_cookie(self.headers.get('Cookie')):
                return self.respond(401)
            return self.respond(204 if TOKEN_FILE.is_file() else 503)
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

    def edit(self):
        if not valid_cookie(self.headers.get('Cookie')):
            return 401
        if self.headers.get_content_type() != 'application/json':
            return 415
        if not PUBLISH_LOCK.acquire(blocking=False):
            return 429
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= MAX_REQUEST_BYTES:
                return 413
            data = json.loads(self.rfile.read(length))
            if isinstance(data, dict) and data.get('action') in DRAFT_ACTIONS:
                return write_article(data)
            if not TOKEN_FILE.is_file():
                return 503
            if not isinstance(data, dict):
                return 400
            if data.get('action') == 'delete_post':
                if not all(isinstance(data.get(k), str) for k in ('id', 'original')):
                    return 400
                if (not re.fullmatch(r'[\w-]+(?:/[\w-]+)*', data['id'])
                        or len(data['original'].encode()) > 900_000):
                    return 400
                expected = data.get('originalHeader')
                if expected is not None and (not isinstance(expected, str) or len(expected) > 20_000):
                    return 400
                source_file = SITE / 'edit-source' / (data['id'] + '.json')
                if not source_file.is_file():
                    return 404
                source = json.loads(source_file.read_text(encoding='utf8'))
                return delete_article(source, data['original'], expected, TOKEN_FILE.read_text().strip())
            if data.get('action') is not None:
                return 400
            if not all(isinstance(data.get(k), str)
                    for k in ('id', 'body', 'original')):
                return 400
            if not re.fullmatch(r'[\w-]+(?:/[\w-]+)*', data['id']) or not data['body'].strip():
                return 400
            source_file = SITE / 'edit-source' / (data['id'] + '.json')
            if not source_file.is_file():
                return 404
            source = json.loads(source_file.read_text(encoding='utf8'))
            if len(data['body'].encode()) > 900_000 or len(data['original'].encode()) > 900_000:
                return 413
            expected = data.get('originalHeader')
            if expected is not None and (not isinstance(expected, str) or len(expected) > 20_000):
                return 400
            result = publish(
                source, data['original'], data['body'], TOKEN_FILE.read_text().strip(),
                data.get('images', {}), expected_header=expected,
                title=data['title'] if 'title' in data else None,
                description=data['description'] if 'description' in data else None,
                tags=data['tags'] if 'tags' in data else None)
            if result == 204 and data.get('returnHeader'):
                return {'header': source['header']}
            return result
        except HTTPError as error:
            return 409 if error.code in (409, 422) else 502
        except OverflowError:
            return 413
        except (ValueError, RecursionError):
            return 400
        except (OSError, KeyError, sqlite3.Error):
            return 502
        finally:
            PUBLISH_LOCK.release()

    def do_POST(self):
        if self.headers.get('Origin') != ORIGIN:
            self.respond(403)
            return
        if self.path == '/_access/edit':
            result = self.edit()
            if isinstance(result, dict):
                self.respond(200, json.dumps(result).encode(),
                             {'Content-Type': 'application/json; charset=utf-8'})
            else:
                self.respond(result)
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
