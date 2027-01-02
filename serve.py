"""Локальная карта. Дополнительный доступ в Wi-Fi включается на компьютере вручную."""
import http.server
from tools.phone import Pairing
from pathlib import Path
import sys
import urllib.request
import urllib.parse
from functools import partial
import argparse
import webbrowser
import json,os

root=Path(__file__).resolve().parent
assets=(root/'web').resolve()
ap=argparse.ArgumentParser()
ap.add_argument('--open',action='store_true',help='Открыть карту в браузере')
ap.add_argument('--port',type=int,default=8459)
ap.add_argument('--print-url',action='store_true',help='Вывести только адрес запущенного сервера')
ap.add_argument('--phone',action='store_true',help='Открыть на этом компьютере страницу подключения телефона')
args=ap.parse_args()
phone=Pairing('/')
addr=('127.0.0.1',args.port)
url='http://%s:%d/'%addr
class Local(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.pbf':'application/x-protobuf','.woff2':'font/woff2','.webp':'image/webp','.bin':'application/octet-stream','.js':'text/javascript; charset=utf-8'}
    server_version='LandViewer'
    sys_version=''
    is_reader=False
    def log_message(self,format,*arguments):
        if len(arguments)>1 and str(arguments[1])[0]=='5':print('Ошибка при загрузке локального файла',flush=True)
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','same-origin' if self.path=='/phone' or self.path.startswith('/join/') else 'no-referrer')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('X-Frame-Options','SAMEORIGIN')
        self.send_header('Cache-Control','no-store' if self.is_reader or self.path=='/phone' or self.path.split('?')[0].endswith(('/','.js','.html','.css','.svg')) else 'private, max-age=3600')
        self.send_header('X-Local-Map','terrain-atlas')
        super().end_headers()
    def list_directory(self,path):
        self.send_error(404)
    def allowed(self):
        return self.headers.get('Host') in (f'127.0.0.1:{args.port}',f'localhost:{args.port}')
    def do_POST(self):
        if not self.allowed() or self.is_reader or self.path!='/phone':
            self.send_error(403)
            return
        phone.handle(self,Server,Local,assets)
    def send_head(self):
        if not self.allowed():
            self.send_error(403)
            return
        if self.path=='/phone' and not self.is_reader:
            phone.handle(self,Server,Local,assets)
            return
        path=Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(assets) or any(x.startswith('.') for x in path.relative_to(assets).parts) or (path.is_dir() and path!=assets):
            self.send_error(404)
            return
        return super().send_head()
class Server(http.server.ThreadingHTTPServer):
    request_queue_size=64
    daemon_threads=True
    allow_reuse_address=True
def same_server():
    try:
        op=urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with op.open(urllib.request.Request(url,method='HEAD'),timeout=2) as r:
            return r.status==200 and r.headers.get('X-Local-Map')=='terrain-atlas'
    except OSError:return False
if __name__=='__main__':
    try: httpd=Server(addr,partial(Local,directory=str(assets)))
    except OSError:
        if not args.print_url and same_server():
            if args.open or args.phone:webbrowser.open(url+('phone' if args.phone else ''))
            print('Карта уже открыта на этом компьютере',url)
            sys.exit(0)
        print('Адрес занят другой программой. Карта не запущена.')
        sys.exit(1)
    with httpd:
        args.port=httpd.server_port
        url=f'http://127.0.0.1:{args.port}/'
        if args.print_url:
            print(url,flush=True)
        else:
            print('Дубровицы · демонстрационная карта',url,flush=True)
            print('Чтобы остановить локальный сайт, нажмите Control + C в этом окне.',flush=True)
        if args.open or args.phone:webbrowser.open(url+('phone' if args.phone else ''))
        try:httpd.serve_forever()
        except KeyboardInterrupt:pass
        finally:phone.stop()
