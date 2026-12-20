"""Package and validate the unpacked Elis extension using Python 3.12."""

import json
import re
import shutil
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from uuid import uuid4


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
DIST = ROOT / "dist"
WORKER = "src/extension/action.js"
THEME_STYLE = "theme.css"
PAGE_ASSETS = {
    "popup.html": ("src/popup.js", "popup.css"),
    "study.html": ("src/study.js", "study.css"),
}
EXTENSION_CSP = (
    "script-src 'self'; object-src 'self'; "
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com;"
)
MODULE_IMPORT = re.compile(
    r"^\s*(?:import\s+(?:[^;\"']+?\s+from\s+)?|"
    r"export\s+(?:\*|\{[^}]*\})\s+from\s+)[\"']([^\"']+)[\"']",
    re.MULTILINE,
)
JS_TRIVIA = r"(?:\s|//[^\r\n\u2028\u2029]*|/\*[\s\S]*?\*/)*"
DYNAMIC_IMPORT = re.compile(rf"\bimport{JS_TRIVIA}\({JS_TRIVIA}")
DYNAMIC_MODULE = re.compile(rf"""(['"])([^'"\\\r\n]+)\1{JS_TRIVIA}(?=[,)])""")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def local_file(package, parent, reference):
    browser_reference = re.sub(r"[\t\n\r]", "", reference).lstrip()
    url = urlsplit(reference)
    require(not browser_reference.startswith("//") and not url.scheme and not url.netloc and bool(url.path),
            f"Expected a packaged resource, found {reference!r}")
    path = unquote(url.path)
    base = package if path.startswith("/") else parent
    target = (base / path.lstrip("/")).resolve()
    require(target.is_relative_to(package) and target.is_file(),
            f"Missing packaged resource {reference!r} from {parent.relative_to(package)}")
    return target


class PageResources(HTMLParser):
    """Collect loadable resources and enforce local, external script tags."""

    def __init__(self, package, page):
        super().__init__()
        self.package = package
        self.page = page
        self.scripts = set()
        self.stylesheets = set()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if self.page.name == "study.html" and attrs.get("id") in {
            "video-form", "video-input", "srt-paste", "srt-file", "save-pasted-srt", "srt-paste-form",
        }:
            raise ValueError(f"study.html must not contain #{attrs['id']}")
        require(not any(name.startswith("on") for name in attrs),
                f"Inline event handler in <{tag}>")
        require(not any((attrs.get(name) or "").strip().lower().startswith("javascript:")
                        for name in ("src", "href", "action", "formaction")),
                f"Inline JavaScript URL in <{tag}>")
        if tag == "script":
            require(attrs.get("type") == "module" and bool(attrs.get("src")),
                    f"Scripts in {self.page.name} must be packaged ES modules with a src")
            self.scripts.add(local_file(self.package, self.page.parent, attrs["src"]))
        elif tag == "link" and "href" in attrs:
            link = local_file(self.package, self.page.parent, attrs["href"])
            if "stylesheet" in (attrs.get("rel") or "").lower().split():
                self.stylesheets.add(link)
        elif tag in {"img", "source", "audio", "video", "track"} and "src" in attrs:
            local_file(self.package, self.page.parent, attrs["src"])


def check_page(package, name, script, style):
    page = local_file(package, package, name)
    resources = PageResources(package, page)
    resources.feed(page.read_text(encoding="utf-8"))
    resources.close()
    require((package / script).resolve() in resources.scripts, f"{name} must load {script}")
    for stylesheet in (THEME_STYLE, style):
        require((package / stylesheet).resolve() in resources.stylesheets,
                f"{name} must load {stylesheet}")


def check_package(package):
    package = package.resolve()
    manifest = json.loads((package / "manifest.json").read_text(encoding="utf-8"))
    require(manifest.get("manifest_version") == 3, "Expected a Manifest V3 extension")
    require(manifest.get("name") == "Elis 0.2", "Manifest name must be Elis 0.2")
    require(manifest.get("permissions") == ["activeTab", "declarativeNetRequestWithHostAccess", "storage"],
            "Manifest permissions must be exactly activeTab, declarativeNetRequestWithHostAccess and storage")
    require(manifest.get("host_permissions") == [
        "https://www.youtube.com/embed/*",
        "https://www.youtube-nocookie.com/embed/*",
    ], "Manifest host_permissions must be exactly the two YouTube /embed/* patterns")
    require(manifest.get("optional_permissions") == ["scripting"],
            "Manifest optional_permissions must be exactly scripting")
    require(manifest.get("optional_host_permissions") == ["https://generativelanguage.googleapis.com/*"],
            "Manifest optional_host_permissions must be exactly https://generativelanguage.googleapis.com/*")
    action = manifest.get("action")
    require(action == {"default_title": "Open Elis 0.2", "default_popup": "popup.html"},
            "Manifest action must open popup.html with the Elis 0.2 title")
    background = manifest.get("background", {})
    require(background.get("type") == "module" and background.get("service_worker") == WORKER,
            f"Expected the MV3 module service worker at {WORKER}")
    local_file(package, package, WORKER)
    policy = manifest.get("content_security_policy")
    require(isinstance(policy, dict) and policy.get("extension_pages") == EXTENSION_CSP,
            f"Extension CSP must be exactly {EXTENSION_CSP}")

    for name, (script, style) in PAGE_ASSETS.items():
        check_page(package, name, script, style)
    for module in package.rglob("*.js"):
        code = module.read_text(encoding="utf-8")
        relative = module.relative_to(package)
        require("youtube.com/iframe_api" not in code,
                f"Remote YouTube API script URL in {relative}")
        references = MODULE_IMPORT.findall(code)
        for call in DYNAMIC_IMPORT.finditer(code):
            match = DYNAMIC_MODULE.match(code, call.end())
            require(match, f"Dynamic module import must use a packaged string literal in {relative}")
            references.append(match[2])
        for reference in references:
            require(reference.startswith(("./", "../", "/")),
                    f"Unexpected module reference {reference!r} in {relative}")
            local_file(package, module.parent, reference)


def package_files():
    yield PUBLIC / "manifest.json", Path("manifest.json")
    yield PUBLIC / THEME_STYLE, Path(THEME_STYLE)
    for name, (_, style) in PAGE_ASSETS.items():
        yield PUBLIC / name, Path(name)
        yield PUBLIC / style, Path(style)
    for source in sorted((ROOT / "src").rglob("*.js")):
        yield source, source.relative_to(ROOT)


def build():
    require(DIST.resolve() == DIST and not DIST.is_symlink() and not DIST.is_junction(),
            f"Output must be a directory in the workspace: {DIST}")
    if DIST.exists():
        require(DIST.is_dir(), f"Output is not a directory: {DIST}")
        require(not any(DIST.iterdir()) or (DIST / "manifest.json").is_file(),
                f"Refusing to replace an unrelated directory: {DIST}")

    # The directory published as dist must inherit the workspace ACL.
    temp = ROOT / f".m0-build-{uuid4().hex}"
    temp.mkdir()
    staging = temp / "package"
    previous = temp / "previous"
    published = False
    try:
        count = 0
        for source, relative in package_files():
            require(source.resolve().is_relative_to(ROOT) and source.is_file(),
                    f"Missing source file {source.relative_to(ROOT)}")
            target = staging / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
            count += 1
        check_package(staging)
        try:
            if DIST.exists():
                DIST.rename(previous)
            staging.rename(DIST)
            published = True
        except OSError:
            if previous.exists():
                try:
                    previous.rename(DIST)
                except OSError as error:
                    raise OSError(f"Could not restore {DIST}; previous build retained at {previous}: {error}") from error
            raise
    finally:
        # Keep the backup if a second filesystem error prevented rollback.
        if published or not previous.exists():
            shutil.rmtree(temp)
    return count


if __name__ == "__main__":
    try:
        count = build()
    except (OSError, ValueError) as error:
        print(f"Elis build failed: {error}", file=sys.stderr)
        raise SystemExit(1)
    print(f"Built and validated {count} files in {DIST}")
