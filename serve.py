#!/usr/bin/env python3
"""把 web/ 目录用 HTTP 提供出来，方便手机在同一局域网里试玩。

默认只监听 127.0.0.1。要让手机访问，加 --host 0.0.0.0，
并确认当前网络可信（同网段的人都能打开这个页面）。
"""
import argparse
import http.server
import os
import socketserver
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    ap = argparse.ArgumentParser(description="Serve web/ over HTTP for local play.")
    ap.add_argument("--host", default="127.0.0.1", help="监听地址，默认只监听本机")
    ap.add_argument("--port", type=int, default=8080)
    args = ap.parse_args()

    if args.host not in ("127.0.0.1", "localhost", "::1"):
        print("警告：正在监听非本机地址，同网段的人都能访问。", file=sys.stderr)

    with Server((args.host, args.port), Handler) as srv:
        print(f"http://{args.host}:{args.port}/  （Ctrl+C 退出）", flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
