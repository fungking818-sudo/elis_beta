"""Run M0 and M1 cases against the ES modules in Chromium.

Python 3.12 starts a fixture-only loopback server. No Node or YouTube access
is needed. Set M0_CHROME to an alternate chrome.exe if it is not in a standard
location. M0_CHROME_NO_SANDBOX=1 is available for isolated automation accounts
whose Chrome sandbox cannot launch. The normal test run keeps it enabled.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from build import DIST, check_package, package_files


ROOT = Path(__file__).resolve().parents[1]
CASE_FILES = [ROOT / f"tests/{name}_cases.js" for name in ("m0", "m1", "m1_dot2", "m2a", "m2b1", "m2b2", "m2b3", "m2b4", "m2b5", "m2c")]
STUDY_ASSETS = re.compile(r"<script\b[^>]*>.*?</script>|<link\b[^>]*>", re.IGNORECASE | re.DOTALL)
TEST_SCRIPTS = """<script src="/bootstrap.js"></script>
<script type="module" src="/run.js"></script>
"""
BOOTSTRAP = """const tests = [];
const submit = (report) => fetch("/results", {method: "POST", body: JSON.stringify(report)});
const scheduleTask = window.setTimeout.bind(window);
window.nextTask = (delay = 0) => new Promise((resolve) => scheduleTask(resolve, delay));
window.chrome ??= {};
window.chrome.runtime = {onMessage: {addListener(callback) { window.studyMessage = callback; }}};
window.addEventListener("error", (event) => { if (event.message) void submit({error: event.message}); });
window.addEventListener("unhandledrejection", (event) => { void submit({error: String(event.reason)}); });
window.test = (name, callback) => { tests.push({name, callback}); };
window.finishM0Tests = async () => {
    const cases = [];
    for (const {name, callback} of tests) {
        try {
            await callback();
            cases.push({name, ok: true});
        } catch (error) {
            cases.push({name, ok: false, error: String(error?.stack ?? error)});
        }
    }
    await submit({cases});
};
"""
RUN_MODULE = "\n".join([
    *(f'import "/{file.relative_to(ROOT).as_posix()}";' for file in CASE_FILES),
    "await window.finishM0Tests();",
])


def find_chrome():
    override = os.environ.get("M0_CHROME")
    if override:
        chrome = Path(override)
        if not chrome.is_file():
            raise ValueError(f"M0_CHROME does not point to chrome.exe: {chrome}")
        return chrome
    located = shutil.which("chrome")
    if located:
        return Path(located)
    for name in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        base = os.environ.get(name)
        if base:
            chrome = Path(base) / "Google/Chrome/Application/chrome.exe"
            if chrome.is_file():
                return chrome
    raise ValueError("Chrome was not found. Set M0_CHROME to its executable path.")


def fixture_server():
    packaged = {relative.as_posix(): source for source, relative in package_files()}
    study = packaged["study.html"].read_text(encoding="utf-8")
    page = STUDY_ASSETS.sub("", study).replace("</body>", TEST_SCRIPTS + "</body>", 1)
    study_fixture = study.replace("<head>", '<head>\n<script src="/study-bootstrap.js"></script>', 1)
    popup = packaged["popup.html"].read_text(encoding="utf-8")
    popup_fixture = popup.replace("<head>", '<head>\n<script src="/popup-bootstrap.js"></script>', 1)
    resources = {
        "/": ("text/html", page.encode("utf-8")),
        "/bootstrap.js": ("text/javascript", BOOTSTRAP.encode("utf-8")),
        "/run.js": ("text/javascript", RUN_MODULE.encode("utf-8")),
        "/study.html": ("text/html", study.encode("utf-8")),
        "/study-fixture.html": ("text/html", study_fixture.encode("utf-8")),
        "/study-bootstrap.js": ("text/javascript", b"parent.setupM0Study?.(window);"),
        "/popup.html": ("text/html", popup.encode("utf-8")),
        "/popup-fixture.html": ("text/html", popup_fixture.encode("utf-8")),
        "/popup-bootstrap.js": ("text/javascript", b"parent.setupM0Popup(window);"),
    }
    types = {".css": "text/css", ".js": "text/javascript"}
    for path, source in packaged.items():
        if source.suffix in types:
            resources["/" + path] = (types[source.suffix], source.read_bytes())
    for source in CASE_FILES:
        path = "/" + source.relative_to(ROOT).as_posix()
        resources[path] = ("text/javascript", source.read_bytes())

    received = threading.Event()
    reports = []

    class FixtureHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            if path not in resources:
                self.send_error(404)
                return
            mime_type, body = resources[path]
            self.send_response(200)
            self.send_header("Content-Type", mime_type + "; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Content-Security-Policy",
                             "default-src 'none'; script-src 'self'; style-src 'self'; "
                             "frame-src 'self'; connect-src 'self'")
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            size = int(self.headers.get("Content-Length", "0"))
            if self.path != "/results" or not 0 < size <= 1024 * 1024:
                self.send_error(400)
                return
            reports.append(self.rfile.read(size))
            self.send_response(204)
            self.end_headers()
            received.set()

        def log_message(self, _format, *_args):
            pass

    return ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler), received, reports


def run_cases():
    chrome = find_chrome()
    server, received, reports = fixture_server()
    with server, tempfile.TemporaryDirectory(prefix="elis-test-") as profile:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            # IndexedDB uses real I/O. Wait for a report from the page before closing Chromium.
            args = [str(chrome), "--headless", "--no-first-run", "--disable-background-networking",
                    "--disable-extensions", "--disable-gpu", "--disable-software-rasterizer",
                    "--in-process-gpu", "--no-proxy-server", f"--user-data-dir={profile}"]
            if os.environ.get("M0_CHROME_NO_SANDBOX") == "1":
                args.append("--no-sandbox")
            args.append(f"http://127.0.0.1:{server.server_port}/")
            with tempfile.TemporaryFile(mode="w+b") as stderr:
                with subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=stderr) as browser:
                    deadline = time.monotonic() + 30
                    try:
                        while not received.wait(0.1) and browser.poll() is None and time.monotonic() < deadline:
                            pass
                        if not received.is_set():
                            stderr.seek(0)
                            diagnostic = stderr.read().decode("utf-8", errors="replace").strip()
                            reason = "timeout" if browser.returncode is None else f"exit {browser.returncode}"
                            raise ValueError(f"Chromium did not report fixture results ({reason}).\n{diagnostic}")
                    finally:
                        if browser.poll() is None:
                            browser.terminate()
        finally:
            server.shutdown()
            thread.join()

    report = json.loads(reports[0])
    if report.get("error"):
        raise ValueError(f"M0/M1 fixture could not load: {report['error']}")
    if not report.get("cases"):
        raise ValueError("M0/M1 fixture registered no tests.")
    return report["cases"]


def check_dist():
    check_package(DIST)
    for source, relative in package_files():
        if (DIST / relative).read_bytes() != source.read_bytes():
            raise ValueError(f"dist/{relative.as_posix()} differs from its source. Run python scripts/build.py.")


def require_rejection(package, diagnostic, description):
    try:
        check_package(package)
    except ValueError as error:
        if diagnostic not in str(error):
            raise
    else:
        raise ValueError(f"Build validation accepted {description}")


def check_manifest_restriction(package, field, invalid_values, *, diagnostic=None):
    path = package / "manifest.json"
    original = path.read_text(encoding="utf-8")
    manifest = json.loads(original)
    try:
        for value in invalid_values:
            manifest[field] = value
            path.write_text(json.dumps(manifest), encoding="utf-8")
            require_rejection(package, diagnostic or field, f"{field}={value!r}")
    finally:
        path.write_text(original, encoding="utf-8")


def check_frame_policy(package):
    path = package / "manifest.json"
    original = path.read_text(encoding="utf-8")
    manifest = json.loads(original)
    policy = manifest["content_security_policy"]
    base = "script-src 'self'; object-src 'self'; "
    try:
        for directive in ("", "frame-src https://www.youtube.com;",
                          "frame-src https://www.youtube-nocookie.com;",
                          "frame-src https://www.youtube.com https://www.youtube-nocookie.com https:;"):
            policy["extension_pages"] = base + directive
            path.write_text(json.dumps(manifest), encoding="utf-8")
            require_rejection(package, "frame-src", directive or "a missing frame-src")
    finally:
        path.write_text(original, encoding="utf-8")


def check_packaged_pages(package):
    for name in ("popup.html", "popup.css", "src/popup.js", "study.html", "study.css", "theme.css"):
        path = package / name
        original = path.read_bytes()
        path.unlink()
        try:
            require_rejection(package, name, f"missing {name}")
        finally:
            path.write_bytes(original)


def check_page_stylesheets(package):
    for name in ("popup.html", "study.html"):
        path = package / name
        original = path.read_text(encoding="utf-8")
        without_theme = re.sub(r"<link\b[^>]*\btheme\.css\b[^>]*>", "", original, flags=re.IGNORECASE)
        try:
            for html, diagnostic, description in (
                (without_theme, f"{name} must load theme.css", "missing theme link"),
                (original.replace("theme.css", "https://example.invalid/theme.css"),
                 "Expected a packaged resource", "remote stylesheet link"),
            ):
                path.write_text(html, encoding="utf-8")
                require_rejection(package, diagnostic, f"{description} in {name}")
        finally:
            path.write_text(original, encoding="utf-8")


def check_study_controls_removed(package, ids):
    path = package / "study.html"
    original = path.read_text(encoding="utf-8")
    try:
        for element_id in ids:
            snippet = f'<div id="{element_id}"></div>'
            path.write_text(original.replace("</body>", f"{snippet}</body>", 1), encoding="utf-8")
            require_rejection(package, f"study.html must not contain #{element_id}", snippet)
    finally:
        path.write_text(original, encoding="utf-8")


def check_dynamic_imports(package):
    path = package / "src/study.js"
    original = path.read_text(encoding="utf-8")
    path.write_text(original + "\nvoid import('./video/url.js');\n", encoding="utf-8")
    check_package(package)
    for statement, diagnostic in (
        ('void import("https://example.invalid/module.js");', "Unexpected module reference"),
        ("void import /* lazy */ ('//example.invalid/module.js');", "Expected a packaged resource"),
        ("void import('///src/study.js');", "Expected a packaged resource"),
        ('void import("https://" + "example.invalid/module.js");', "Dynamic module import"),
    ):
        path.write_text(f"{original}\n{statement}\n", encoding="utf-8")
        require_rejection(package, diagnostic, statement)


def run_build_cases():
    cases = []

    def record(name, check):
        try:
            check()
        except (OSError, ValueError) as error:
            cases.append({"name": name, "ok": False, "error": str(error)})
        else:
            cases.append({"name": name, "ok": True})

    record("Build: dist exists and every packaged file is readable and current", check_dist)
    with tempfile.TemporaryDirectory(prefix="elis-m0-build-test-") as directory:
        package = Path(directory)
        for source, relative in package_files():
            target = package / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        record("Build: rejects missing or additional extension permissions", lambda: check_manifest_restriction(
            package, "permissions", (
                ["activeTab"],
                ["activeTab", "declarativeNetRequestWithHostAccess"],
                ["activeTab", "declarativeNetRequestWithHostAccess", "storage", "tabs"],
                ["storage", "activeTab", "declarativeNetRequestWithHostAccess"],
                ["activeTab", "declarativeNetRequest"],
            )))
        record("Build: rejects host permissions outside the two embed paths", lambda: check_manifest_restriction(
            package, "host_permissions", (
                ["https://www.youtube.com/*", "https://www.youtube-nocookie.com/embed/*"],
                ["https://www.youtube.com/embed/*", "https://www.youtube-nocookie.com/*"],
                ["https://www.youtube.com/embed/*", "https://www.youtube-nocookie.com/embed/*", "<all_urls>"],
                ["*://*.youtube.com/*", "https://www.youtube-nocookie.com/embed/*"],
            )))
        record("Build: requires scripting as the only optional permission", lambda: check_manifest_restriction(
            package, "optional_permissions", (None, [], ["tabs"], ["scripting", "tabs"], ["scripting", "scripting"])))
        record("Build: allows only generativelanguage.googleapis.com in optional_host_permissions", lambda: check_manifest_restriction(
            package, "optional_host_permissions", (
                None,
                [],
                ["https://www.youtube.com/*"],
                ["<all_urls>"],
                ["*://*.youtube.com/*"],
                ["https://*/*"],
                ["https://www.youtube.com/embed/*"],
                ["https://www.youtube.com/*", "https://www.youtube-nocookie.com/*"],
                ["http://generativelanguage.googleapis.com/*"],
                ["https://generativelanguage.googleapis.com/*", "https://www.youtube.com/*"],
            )))
        record("Build: frame-src allows exactly the two YouTube origins", lambda: check_frame_policy(package))
        record("Build: script-src and object-src are restricted to self", lambda: check_manifest_restriction(
            package, "content_security_policy", (
                {},
                {"extension_pages": "script-src 'self'; frame-src https://www.youtube.com https://www.youtube-nocookie.com;"},
                {"extension_pages": "script-src 'unsafe-eval'; object-src 'self'; frame-src https://www.youtube.com https://www.youtube-nocookie.com;"},
            ), diagnostic="Extension CSP"))
        record("Build: requires popup.html as the manifest default popup", lambda: check_manifest_restriction(
            package, "action", (None, {}, {"default_popup": ""}, {"default_popup": "study.html"})))
        record("M1 Build: requires Elis as the manifest name", lambda: check_manifest_restriction(
            package, "name", ("", "Elis — Thử trình phát YouTube")))
        record("Build: requires both HTML pages and their packaged resources", lambda: check_packaged_pages(package))
        record("Build: requires a local theme.css stylesheet on both pages", lambda: check_page_stylesheets(package))
        record("Build: rejects video-form and video-input in study.html", lambda: check_study_controls_removed(
            package, ("video-form", "video-input")))
        record("Build: rejects manual SRT controls in study.html", lambda: check_study_controls_removed(
            package, ("srt-paste", "srt-file", "save-pasted-srt", "srt-paste-form")))
        record("Build: rejects remote and unverifiable dynamic imports", lambda: check_dynamic_imports(package))
    return cases


def main():
    try:
        cases = run_build_cases() + run_cases()
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        print(f"M0/M1 tests could not run: {error}", file=sys.stderr)
        return 1
    for case in cases:
        result = "PASS" if case["ok"] else "FAIL"
        print(f"{result} {case['name']}")
        if not case["ok"]:
            print(case["error"])
    failed = sum(not case["ok"] for case in cases)
    print(f"{len(cases) - failed} passed, {failed} failed ({len(cases)} unit tests)")
    return int(failed != 0)


if __name__ == "__main__":
    raise SystemExit(main())
