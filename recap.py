#!/usr/bin/env python3
"""The PakGameDev recap editor. Runs on this computer only.

    python3 recap.py              open the editor in your browser
    python3 recap.py --no-open    start it without opening a browser
    python3 recap.py --port 9000  use another port

Everything you change is saved to years/<year>/recap.json as you type. Publish in the
editor writes the finished page to docs/<year>/. Nothing goes online until you push.
Needs Python 3.9 or newer and nothing else.
"""
import argparse, hashlib, html, json, mimetypes, os, re, shutil, sys, threading, unicodedata, urllib.parse, urllib.request, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
YEARS, DOCS, EDITOR = ROOT / 'years', ROOT / 'docs', ROOT / 'editor'
SITE = 'https://pakgamedev.com/recap/'
MAX_BODY = 40 * 1024 * 1024
IMAGE_TYPES = {'.jpg', '.jpeg', '.png', '.webp', '.gif'}
# What Publish may write inside docs/<year>/.
PUBLISHABLE = re.compile(r'(index\.html|(s/[a-z0-9-]+/index\.html)|((img|slides/(tall|feed|link|thumb))/[a-z0-9-]+\.(jpg|png)))')
lock = threading.Lock()
previews = {}  # the page as the editor last drew it, by year
mimetypes.add_type('font/woff2', '.woff2')
mimetypes.add_type('text/javascript', '.js')


class Problem(Exception):
    """Something the person using the editor should be told."""


def slug(text, fallback='image'):
    text = unicodedata.normalize('NFKD', text).replace("'", '')
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-')[:60] or fallback


def year_dir(year):
    if not re.fullmatch(r'20\d\d', str(year)):
        raise Problem('That is not a year.')
    return YEARS / str(year)


def list_years():
    return sorted((int(p.parent.name) for p in YEARS.glob('20[0-9][0-9]/recap.json')), reverse=True)


def stamp(folder):
    """Put a version in the addresses of styles and scripts, so nobody gets an old copy from a cache."""
    files = [folder / n for n in ('css/fonts.css', 'page.css', 'recap.js', 'zip.js', 'pdf.js')]
    version = hashlib.sha256(b''.join(f.read_bytes() for f in files)).hexdigest()[:10]
    for name in ('index.html', 'recap.js'):
        text = (folder / name).read_text('utf-8')
        text = re.sub(r"""((?:href|src)="|from '\./)((?:css/)?[a-z]+\.(?:css|js))(["'])""", rf'\1\2?v={version}\3', text)
        (folder / name).write_text(text, 'utf-8')


def published_years():
    return sorted((int(p.parent.name) for p in DOCS.glob('20[0-9][0-9]/index.html')), reverse=True)


def write_atomic(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.tmp')
    tmp.write_bytes(data)
    os.replace(tmp, path)


def save_art(year, name, data):
    """Store a picture under a new name, so an old one is never overwritten."""
    stem, ext = os.path.splitext(name)
    ext = ext.lower()
    if ext not in IMAGE_TYPES:
        raise Problem('Use a JPG, PNG, WebP or GIF picture.')
    art = year_dir(year) / 'art'
    art.mkdir(parents=True, exist_ok=True)
    base, n = slug(stem), 1
    while (art / (file := f'{base}{"" if n == 1 else f"-{n}"}{ext}')).exists():
        n += 1
    write_atomic(art / file, data)
    return file


# ---- looking up a game by its link ----

def fetch(url, limit=15_000_000):
    request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) recap-editor'})
    with urllib.request.urlopen(request, timeout=20) as reply:
        return reply.read(limit)


def look_up(year, url):
    parts = urllib.parse.urlsplit(url if '://' in url else 'https://' + url)
    host = parts.hostname or ''
    if host == 'store.steampowered.com' and (m := re.match(r'/app/(\d+)', parts.path)):
        query = {'ids': [{'appid': int(m[1])}], 'context': {'language': 'english', 'country_code': 'US'},
                 'data_request': {'include_assets': True, 'include_basic_info': True}}
        found = json.loads(fetch('https://api.steampowered.com/IStoreBrowseService/GetItems/v1?input_json=' + urllib.parse.quote(json.dumps(query))))
        item = (found['response'].get('store_items') or [{}])[0]
        if not item.get('name'):
            raise Problem('Steam has no public page for that game.')
        assets = item.get('assets', {})
        file = assets.get('header_2x') or assets.get('header')
        title, link = item['name'].strip(), f'https://store.steampowered.com/app/{m[1]}/'
        studio = ', '.join(d['name'] for d in item.get('basic_info', {}).get('developers', []))
        image = 'https://shared.akamai.steamstatic.com/store_item_assets/' + assets['asset_url_format'].replace('${FILENAME}', file) if file else None
    elif host.endswith('.itch.io') and len(parts.path) > 1:
        link = f'https://{host}{parts.path}'
        page = fetch(link).decode('utf-8', 'replace')
        def meta(prop):
            m = re.search(rf'<meta[^>]*property="{prop}"[^>]*content="([^"]*)"|<meta[^>]*content="([^"]*)"[^>]*property="{prop}"', page)
            return html.unescape(m[1] or m[2] or '') if m else ''
        image = meta('og:image')
        # itch.io titles its pages "Game by Studio".
        m = re.search(r'<title>(.*?)</title>', page, re.S)
        title, _, studio = html.unescape(m[1] if m else '').strip().rpartition(' by ')
        if not title:
            raise Problem('That itch.io page has no game on it.')
    else:
        raise Problem('Paste a Steam store or itch.io game link.')
    art = None
    if image:
        ext = os.path.splitext(urllib.parse.urlsplit(image).path)[1].lower()
        art = save_art(year, slug(title, 'game') + (ext if ext in IMAGE_TYPES else '.jpg'), fetch(image))
    return {'title': title, 'studio': studio, 'url': link, 'art': art}


# ---- publishing ----

LANDING = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PakGameDev yearly recaps</title>
<meta name="description" content="Every yearly recap of game development in Pakistan, by the PakGameDev community.">
<link rel="canonical" href="{site}{latest}/">
<meta property="og:title" content="PakGameDev {latest} recap">
<meta property="og:image" content="{site}{latest}/slides/link/cover.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url={latest}/">
<style>body{{background:#0f172a;color:#f1f5f9;font:18px/1.6 system-ui,sans-serif;padding:10vh 8vw}}a{{color:#4ade80}}</style>
</head>
<body>
<h1>PakGameDev yearly recaps</h1>
<ul>
{items}
</ul>
</body>
</html>
'''


def finish_publish(year):
    """Swap the finished folder in, then refresh the list of years."""
    stage, live = DOCS / f'.stage-{year}', DOCS / str(year)
    if not (stage / 'index.html').exists() or not (stage / 'slides/link/cover.jpg').exists():
        raise Problem('The page did not arrive completely, so the old one was kept.')
    shutil.copytree(EDITOR / 'fonts', stage / 'fonts')
    for file in (EDITOR / 'page').iterdir():
        shutil.copy2(file, stage / file.name)
    (stage / 'css').mkdir()
    shutil.copy2(EDITOR / 'css/fonts.css', stage / 'css/fonts.css')
    stamp(stage)
    # Only the pictures the page really uses.
    used = set(re.findall(r'art/([A-Za-z0-9._-]+)', (stage / 'index.html').read_text('utf-8')))
    (stage / 'art').mkdir()
    for name in used:
        source = year_dir(year) / 'art' / name
        if source.exists():
            shutil.copy2(source, stage / 'art' / name)
    old = DOCS / f'.old-{year}'
    shutil.rmtree(old, ignore_errors=True)
    if live.exists():
        live.rename(old)
    stage.rename(live)
    shutil.rmtree(old, ignore_errors=True)
    years = published_years()
    write_atomic(DOCS / 'years.json', json.dumps(years).encode())
    items = '\n'.join(f'<li><a href="{y}/">{y} recap</a></li>' for y in years)
    write_atomic(DOCS / 'index.html', LANDING.format(site=SITE, latest=years[0], items=items).encode())
    (DOCS / '.nojekyll').touch()
    return {'files': sum(1 for p in live.rglob('*') if p.is_file()), 'bytes': sum(p.stat().st_size for p in live.rglob('*') if p.is_file())}


# ---- web server ----

class Handler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1]).startswith(('4', '5')):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def translate_path(self, path):
        path = urllib.parse.unquote(urllib.parse.urlsplit(path).path)
        if '..' in path.split('/') or '\\' in path:
            return str(ROOT / 'nothing-here')
        places = [
            (r'/editor/(.*)', lambda m: EDITOR / (m[1] or 'index.html')),
            (r'/art/(20\d\d)/([^/]+)', lambda m: YEARS / m[1] / 'art' / m[2]),
            (r'/recap/(.*)', lambda m: DOCS / m[1]),
            # The page preview in the editor finds its files as if it were published.
            (r'/preview/(20\d\d)/art/([^/]+)', lambda m: YEARS / m[1] / 'art' / m[2]),
            (r'/preview/(20\d\d)/(slides/.+)', lambda m: DOCS / m[1] / m[2]),
            (r'/preview/20\d\d/(fonts/[^/]+)', lambda m: EDITOR / m[1]),
            (r'/preview/20\d\d/css/fonts\.css', lambda m: EDITOR / 'css/fonts.css'),
            (r'/preview/20\d\d/([a-z]+\.(?:css|js|png))', lambda m: EDITOR / 'page' / m[1]),
            (r'/preview/years\.json', lambda m: DOCS / 'years.json'),
        ]
        for pattern, where in places:
            if m := re.fullmatch(pattern, path):
                target = where(m).resolve()
                if ROOT in target.parents and '.git' not in target.parts:
                    return str(target) + ('/' if path.endswith('/') and target.is_dir() else '')
        return str(ROOT / 'nothing-here')

    def trusted(self):
        """Only this computer, and only pages served from here, may use the editor."""
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0]
        return host in ('127.0.0.1', 'localhost')

    def reply(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.trusted():
            return self.reply({'error': 'Not allowed.'}, 403)
        path = urllib.parse.urlsplit(self.path).path
        if path == '/':
            self.send_response(302)
            self.send_header('Location', '/editor/')
            self.send_header('Content-Length', '0')
            return self.end_headers()
        if path == '/api/years':
            return self.reply({'years': list_years(), 'published': published_years()})
        if m := re.fullmatch(r'/api/(20\d\d)', path):
            file = year_dir(m[1]) / 'recap.json'
            return self.reply(json.loads(file.read_text('utf-8'))) if file.exists() else self.reply({'error': 'No such year.'}, 404)
        if m := re.fullmatch(r'/preview/(20\d\d)/', path):
            page = previews.get(int(m[1]), b'')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(page)))
            self.end_headers()
            return self.wfile.write(page)
        return super().do_GET()

    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        # Other websites cannot send this header here without asking first, and nothing says yes.
        if not self.trusted() or self.headers.get('X-Recap') != '1' or size > MAX_BODY:
            self.close_connection = True
            return self.reply({'error': 'Not allowed.'}, 403)
        body = self.rfile.read(size)
        url = urllib.parse.urlsplit(self.path)
        query = dict(urllib.parse.parse_qsl(url.query))
        m = re.fullmatch(r'/api/(20\d\d)/([a-z/]+)', url.path)
        try:
            if not m:
                raise Problem('Unknown request.')
            with lock:
                self.reply(self.act(int(m[1]), m[2], query, body))
        except Problem as e:
            self.reply({'error': str(e)}, 400)
        except (OSError, ValueError, KeyError) as e:
            self.reply({'error': f'{type(e).__name__}: {e}'}, 500)

    def act(self, year, what, query, body):
        folder, stage = year_dir(year), DOCS / f'.stage-{year}'
        if what == 'save':
            state = json.loads(body)
            if state.get('year') != year or not isinstance(state.get('slides'), list):
                raise Problem('That is not a recap for this year, so it was not saved.')
            write_atomic(folder / 'recap.json', (json.dumps(state, ensure_ascii=False, indent=1) + '\n').encode())
            return {'ok': True}
        if what == 'new':
            if (folder / 'recap.json').exists():
                raise Problem(f'{year} already exists.')
            (folder / 'art').mkdir(parents=True, exist_ok=True)
            write_atomic(folder / 'recap.json', (json.dumps(json.loads(body), ensure_ascii=False, indent=1) + '\n').encode())
            return {'ok': True}
        if what == 'art':
            return {'art': save_art(year, query.get('name', ''), body)}
        if what == 'lookup':
            return look_up(year, json.loads(body)['url'].strip())
        if what == 'preview':
            previews[year] = body
            return {'ok': True}
        if what == 'publish/start':
            shutil.rmtree(stage, ignore_errors=True)
            stage.mkdir(parents=True)
            return {'ok': True}
        if what == 'publish/file':
            if not PUBLISHABLE.fullmatch(query.get('path', '')) or not stage.exists():
                raise Problem('That file cannot be published.')
            write_atomic(stage / query['path'], body)
            return {'ok': True}
        if what == 'publish/finish':
            return finish_publish(year)
        raise Problem('Unknown request.')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--port', type=int, default=8026)
    p.add_argument('--no-open', action='store_true')
    a = p.parse_args()
    try:
        server = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    except OSError:
        sys.exit(f'Port {a.port} is busy. The editor may already be open at http://127.0.0.1:{a.port}/, or choose another with --port.')
    url = f'http://127.0.0.1:{a.port}/'
    print(f'Recap editor: {url}\nPublished pages: {url}recap/\nPress Ctrl+C to stop.')
    if not a.no_open:
        threading.Timer(0.4, webbrowser.open, [url]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == '__main__':
    main()
