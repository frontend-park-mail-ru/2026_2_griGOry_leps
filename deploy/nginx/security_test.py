import http.client
import os
from pathlib import Path
import re
import socket
import subprocess
import tempfile
import time
import unittest


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def local_config(root, port, public):
    site = Path(__file__).with_name("goget.conf").read_text()
    site = site.replace("listen 80;", f"listen 127.0.0.1:{free_port()};")
    site = site.replace("listen 127.0.0.1:8089;", f"listen 127.0.0.1:{port};")
    site = re.sub(r"^    (?:listen .*ssl|listen \[::\]:80|http2 on|ssl_.*);$", "", site, flags=re.M)
    site = site.replace("/opt/goget/frontend/current", str(public))
    site = site.replace("/var/log/nginx/access.log", str(root / "access.log"))
    site = site.replace("include /etc/nginx/goget/goget-api.conf;",
                        "location /api/ { return 404; }")
    return f"""
daemon off;
pid {root}/nginx.pid;
error_log {root}/error.log;
events {{}}
http {{
    types {{ text/html html; text/css css; application/javascript js; image/svg+xml svg; }}
    client_body_temp_path {root}/body;
    proxy_temp_path {root}/proxy;
    fastcgi_temp_path {root}/fastcgi;
    scgi_temp_path {root}/scgi;
    uwsgi_temp_path {root}/uwsgi;
    {site}
}}
"""


class SecurityTest(unittest.TestCase):
    def test_headers_cache_and_safe_access_log(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            port = free_port()
            public = root / "public"
            for name in ("index.html", "admin/index.html", "serv_work.js", "offline.html",
                         "assets/index-Abcd_123.js", "img/photo.png", "demo/index.html"):
                path = public / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("test")
            config = root / "nginx.conf"
            config.write_text(local_config(root, port, public))
            command = [os.environ.get("NGINX_BINARY", "nginx"), "-p", tmp, "-e", "stderr", "-c", str(config)]
            subprocess.run(command + ["-t"], check=True)
            server = subprocess.Popen(command)
            try:
                for _ in range(100):
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=1):
                            break
                    except ConnectionRefusedError:
                        time.sleep(0.02)

                for path in ("/", "/reset-password", "/verify-email", "/listing/123",
                             "/admin/", "/offline.html", "/serv_work.js", "/img/photo.png",
                             "/assets/index-Abcd_123.js", "/assets/missing.js", "/api/missing"):
                    with self.subTest(path=path):
                        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                        conn.request("GET", path + "?token=private-query", headers={
                            "Referer": "https://example.test/?token=private-referrer",
                        })
                        response = conn.getresponse()
                        response.read()
                        conn.close()
                        self.assertEqual(response.status, 404 if "missing" in path else 200)
                        self.assertEqual(response.getheader("X-Frame-Options"), "DENY")
                        self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")
                        csp = response.getheader("Content-Security-Policy").split("; ")
                        self.assertIn("frame-ancestors 'none'", csp)
                        self.assertIn("script-src 'self'", csp)
                        if path in ("/reset-password", "/verify-email"):
                            self.assertEqual(response.getheader("Referrer-Policy"), "no-referrer")
                        cache = response.getheader("Cache-Control")
                        if path.startswith("/api/"):
                            self.assertIsNone(cache)
                        elif path.endswith("Abcd_123.js"):
                            self.assertIn("immutable", cache)
                        else:
                            self.assertEqual(cache, "no-cache")

                with self.subTest(path="/demo"):
                    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                    conn.request("GET", "/demo")
                    response = conn.getresponse()
                    response.read()
                    conn.close()
                    self.assertEqual(response.status, 200)
                    self.assertEqual(response.getheader("Content-Type"), "text/html; charset=utf-8")
                    self.assertEqual(response.getheader("X-Frame-Options"), "DENY")
                    self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")
                    self.assertEqual(response.getheader("Cache-Control"), "no-cache")
                    csp = response.getheader("Content-Security-Policy").split("; ")
                    self.assertIn("default-src 'none'", csp)
                    self.assertIn("frame-ancestors 'none'", csp)
                    script = next(item for item in csp if item.startswith("script-src "))
                    self.assertNotIn("'unsafe-inline'", script)

                for path in ("/demo/", "/demo/index.html"):
                    with self.subTest(path=path):
                        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                        conn.request("GET", path)
                        response = conn.getresponse()
                        response.read()
                        conn.close()
                        self.assertEqual(response.status, 308)
                        self.assertEqual(response.getheader("Location"), f"http://127.0.0.1:{port}/demo")
            finally:
                server.terminate()
                server.wait(timeout=5)
            access = (root / "access.log").read_text()
            self.assertIn("GET 200", access)
            self.assertNotIn("private-", access)
            self.assertNotIn("private-", (root / "error.log").read_text())


if __name__ == "__main__":
    unittest.main()
