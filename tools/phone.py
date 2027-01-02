"""Opt-in, short-lived Wi-Fi reader for the same static map as the desktop."""
import base64
import html
import ipaddress
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
from functools import partial
from http.cookies import CookieError, SimpleCookie

RANGES = tuple(map(ipaddress.ip_network, ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')))
ACCESS_SECONDS = 2 * 3600
PAIR_SECONDS = 600


def local_address(value):
    try:
        return any(ipaddress.IPv4Address(value) in group for group in RANGES)
    except ValueError:
        return False


def suggested_address():
    if sys.platform == 'darwin':
        for device in ('en0', 'en1'):
            try:
                addr = subprocess.check_output(
                    ['/usr/sbin/ipconfig', 'getifaddr', device], text=True,
                    stderr=subprocess.DEVNULL, timeout=1).strip()
                if local_address(addr):
                    return addr
            except (OSError, subprocess.SubprocessError):
                pass
    try:
        for addr in socket.gethostbyname_ex(socket.gethostname())[2]:
            if local_address(addr):
                return addr
    except OSError:
        pass
    return ''


def qr_data(url):
    # The URL is read from stdin and never goes to an external QR provider.
    encoder = shutil.which('qrencode', path='/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin') or shutil.which('qrencode')
    if encoder:
        try:
            png = subprocess.check_output([encoder, '-s', '8', '-m', '4', '-o', '-'],
                                          input=url.encode(), stderr=subprocess.DEVNULL, timeout=4)
            return 'data:image/png;base64,' + base64.b64encode(png).decode('ascii')
        except (OSError, subprocess.SubprocessError):
            pass
    return ''


def page(req, title, body, status=200):
    payload = ('''<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>''' + html.escape(title) + '''</title><style>
*{box-sizing:border-box}body{background:#edf3f0;color:#18342e;font:16px/1.48 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;margin:0;padding:28px 14px}
main{max-width:516px;margin:0 auto;padding:clamp(20px,5vw,36px);border-radius:22px;background:white;box-shadow:0 6px 26px #163c2b09}
header{color:#09634e;font-weight:710;font-size:15px;display:flex;align-items:center;gap:7px}
header:before{content:"";display:block;width:12px;height:12px;border-radius:3px;background:#09765b;transform:rotate(45deg)}
h1{font-size:26px;line-height:1.13;letter-spacing:-.03em;margin:17px 0 0}
p{line-height:1.52}small{font-size:14px;color:#576c66;display:block}form{margin:19px 0 0;display:grid;gap:12px}
a{color:#085a48;text-decoration:none;font-weight:600}button,input{font:inherit;border-radius:12px;padding:12px 15px;width:100%}
button{border:0;background:#085a48;color:white;cursor:pointer;font-weight:640}button.stop{background:#f4e9e6;color:#893b28}
input{border:1px solid #bfcfc6;color:#18342e;background:white;font-size:16px}
img{display:block;max-width:100%;margin:0 auto;width:299px;height:auto}details{margin:12px 0}
summary{color:#085a48;cursor:pointer}.alert{padding:12px;background:#fff4e6;color:#8b500c;border-radius:8px}
</style><main><header>Участки</header><h1>''' + html.escape(title) + '</h1>' + body + '</main></html>').encode()
    req.send_response(status)
    req.send_header('Content-Type', 'text/html; charset=utf-8')
    req.send_header('Content-Length', str(len(payload)))
    req.send_header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
    req.end_headers()
    if req.command != 'HEAD':
        req.wfile.write(payload)


def redirect(req, where, cookie=None):
    req.send_response(303)
    if cookie:
        req.send_header('Set-Cookie', cookie)
    req.send_header('Location', where)
    req.send_header('Content-Length', '0')
    req.end_headers()


class Pairing:
    def __init__(self, destination='/'):
        self.destination = destination
        self.control = secrets.token_urlsafe(24)
        self.server = None
        self.lock = threading.RLock()
        self.until = 0
        self.claimed = False
        self.link = ''
        self.image = ''

    def stop(self):
        with self.lock:
            live, self.server = self.server, None
            self.link = self.image = ''
            self.until = 0
            self.claimed = False
            if live:
                live.shutdown()
                live.server_close()

    def start(self, address, port, server_type, handler_type, directory):
        """Create one reader only after the local user presses the start button."""
        with self.lock:
            if self.server:
                return
            if not local_address(address):
                raise ValueError('Нужен локальный IPv4 адрес компьютера в сети Wi‑Fi.')
            session = self
            invite = '/join/' + secrets.token_urlsafe(24)
            grant = secrets.token_urlsafe(32)
            cookie_name = 'land_session_' + str(port)
            origin = f'{address}:{port}'

            class Reader(handler_type):
                is_reader = True

                def allowed(self):
                    return (self.server is session.server and time.monotonic() < session.until
                            and self.headers.get('Host') == origin and local_address(self.client_address[0]))

                def do_POST(self):
                    if (not self.allowed() or self.path != invite or
                            self.headers.get('Origin') != 'http://' + origin):
                        self.send_error(403)
                        return
                    with session.lock:
                        if not self.allowed() or session.claimed:
                            self.send_error(403)
                            return
                        session.claimed = True
                        session.link = session.image = ''
                        session.until = time.monotonic() + ACCESS_SECONDS
                    cookie = f'{cookie_name}={grant}; Path=/; HttpOnly; SameSite=Strict; Max-Age={ACCESS_SECONDS}'
                    redirect(self, session.destination, cookie)

                def send_head(self):
                    if not self.allowed():
                        self.send_error(403)
                        return
                    if self.path == invite and not session.claimed:
                        page(self, 'Карта на телефоне',
                             '<p>Откройте карту в этом браузере. Доступ действует два часа, пока компьютер работает в той же сети.</p>'
                             '<form method="post"><button>Открыть карту</button></form>'
                             '<p><small>Заметки и избранное сохраняются на этом устройстве.</small></p>')
                        return
                    cookies = SimpleCookie()
                    try:
                        cookies.load(self.headers.get('Cookie', ''))
                    except CookieError:
                        pass
                    entry = cookies.get(cookie_name)
                    if not session.claimed or not entry or entry.value != grant:
                        page(self, 'Нужно подключиться', '<p>Откройте страницу подключения на компьютере и отсканируйте новый QR-код.</p>', 403)
                        return
                    return super().send_head()

            live = server_type((address, port), partial(Reader, directory=str(directory)))
            self.server = live
            self.link = 'http://' + origin + invite
            self.image = qr_data(self.link)
            self.claimed = False
            self.until = time.monotonic() + PAIR_SECONDS
            threading.Thread(target=live.serve_forever, args=(0.2,), daemon=True).start()

            def expire():
                while True:
                    with session.lock:
                        if session.server is not live:
                            return
                        left = session.until - time.monotonic()
                        if left <= 0:
                            session.stop()
                            return
                    time.sleep(left)

            threading.Thread(target=expire, daemon=True).start()


    def handle(self, req, server_type, handler_type, directory):
        from urllib.parse import parse_qs
        error = ''
        if req.command == 'POST':
            if req.headers.get('Origin') != 'http://' + req.headers.get('Host', ''):
                req.send_error(403)
                return
            try:
                size = int(req.headers.get('Content-Length', '0'))
                if not 0 < size <= 512:
                    raise ValueError
                form = parse_qs(req.rfile.read(size).decode('ascii'), max_num_fields=4)
            except (ValueError, UnicodeError):
                req.send_error(400)
                return
            if form.get('control') != [self.control]:
                req.send_error(403)
                return
            if form.get('action') == ['stop']:
                self.stop()
            elif form.get('action') == ['start']:
                address = form.get('ip', [''])[0].strip()
                port = req.server.server_port
                try:
                    self.start(address, port + 1 if port < 65535 else port - 1, server_type, handler_type, directory)
                except ValueError as exc:
                    error = str(exc)
                except OSError:
                    error = 'Проверьте адрес Wi-Fi и свободен ли соседний порт. Можно запустить карту с другим параметром --port.'
            else:
                req.send_error(400)
                return
            if not error:
                redirect(req, '/phone')
                return
        common = f'<form method="post" action="/phone"><input type="hidden" name="control" value="{self.control}">'
        error_msg = '<p class="alert">' + html.escape(error) + '</p>' if error else ''
        with self.lock:
            if self.server:
                stop = common + '<button class="stop" name="action" value="stop">Отключить доступ</button></form>'
                if self.claimed:
                    page(req, 'Телефон подключён', '<p>Ссылка использована. Доступ к карте на этом устройстве будет действовать ещё до двух часов.</p>'
                         '<small>Можно остановить раздачу вручную. Уже загруженные данные останутся в открытой вкладке телефона.</small>' + stop)
                    return
                img = f'<img alt="Код подключения" src="{self.image}">' if self.image else ''
                manual = '<summary>Ссылка для ручного ввода</summary>'
                if not img:
                    manual += '<p>Для QR-кода установите qrencode на компьютере. Передайте ссылку только на своё устройство.</p>'
                page(req, 'Сканируйте код камерой' if img else 'Откройте ссылку на телефоне',
                     '<p>Оба устройства должны быть в одной доверенной сети Wi-Fi. На телефоне нажмите «Открыть карту».</p>' + img +
                     '<small>Ссылка действует десять минут для одного браузера. После подключения доступ открыт два часа. Не выключайте компьютер.</small>'
                     '<details' + ('' if img else ' open') + '>' + manual + '<input aria-label="Ссылка" readonly value="' + html.escape(self.link) + '"></details>'
                     '<a href="/phone">Проверить подключение</a>' + stop)
                return
        ip = suggested_address()
        page(req, 'Открыть на телефоне', error_msg +
             '<p>Подключите телефон и компьютер к одной домашней сети Wi-Fi. После нажатия появится одноразовая ссылка для телефона.</p>'
             '<small>Карта откроется по локальному HTTP без шифрования. Используйте только доверенную сеть. Не передавайте ссылку другим людям.</small>'
             + common + '<details' + ('' if ip else ' open') + '><summary>Адрес компьютера в Wi-Fi</summary>'
             '<input aria-label="Локальный адрес" name="ip" inputmode="decimal" value="' + html.escape(ip) + '" required></details>'
             '<button name="action" value="start">Показать QR-код</button></form>'
             '<p><small>Код действует 10 минут. После подключения доступ открыт два часа или до ручного отключения. Синхронизации избранного и заметок между браузерами нет.</small></p>'
             '<a href="/">Вернуться на карту</a>')
