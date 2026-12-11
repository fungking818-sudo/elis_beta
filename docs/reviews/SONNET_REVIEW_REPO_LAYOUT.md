# Rà soát Elis · Sắp xếp cấu trúc dự án

Nền `a14e965`. Trạng thái chờ review độc lập.

Rà soát bốn điểm và trả lời ngắn trong chat. Với lỗi xác minh được, ghi vị trí, tác động và cách kiểm tra.

1. `public/` chứa manifest, hai trang HTML và ba tệp CSS. Build giữ nguyên đường dẫn của gói `dist/`.
2. `tests/` chứa ba bộ ca JavaScript. Runner vẫn ở `scripts/test_m0.py` và đọc tài nguyên qua danh sách build.
3. Gói review cũ được chuyển nguyên vẹn vào `docs/reviews/`. Tệp cục bộ nằm trong `artifacts/local/` và được Git bỏ qua cùng `dist/` và `__pycache__/`.
4. Xem đường dẫn cần thiết từ README và AGENTS. Các mốc lịch sử có thể dùng đường dẫn của commit cũ.

Kiểm chứng trên bản sửa gồm 37 đường dẫn và SHA-256 trùng bản nền, Chrome và Edge đạt 203/203. Edge chạy lại với 90 giây chờ fixture. Không có sửa đổi trong các tệp đóng gói.

## Diff của build và runner

```diff
diff --git a/scripts/build.py b/scripts/build.py
index 061e48b..933ac1b 100644
--- a/scripts/build.py
+++ b/scripts/build.py
@@ -11,6 +11,7 @@ from uuid import uuid4


 ROOT = Path(__file__).resolve().parents[1]
+PUBLIC = ROOT / "public"
 DIST = ROOT / "dist"
 WORKER = "src/extension/action.js"
 THEME_STYLE = "theme.css"
@@ -139,11 +140,11 @@ def check_package(package):


 def package_files():
-    yield ROOT / "public/manifest.json", Path("manifest.json")
-    yield ROOT / THEME_STYLE, Path(THEME_STYLE)
+    yield PUBLIC / "manifest.json", Path("manifest.json")
+    yield PUBLIC / THEME_STYLE, Path(THEME_STYLE)
     for name, (_, style) in PAGE_ASSETS.items():
-        yield ROOT / name, Path(name)
-        yield ROOT / style, Path(style)
+        yield PUBLIC / name, Path(name)
+        yield PUBLIC / style, Path(style)
     for source in sorted((ROOT / "src").rglob("*.js")):
         yield source, source.relative_to(ROOT)

diff --git a/scripts/test_m0.py b/scripts/test_m0.py
index 12ca877..2d718d5 100644
--- a/scripts/test_m0.py
+++ b/scripts/test_m0.py
@@ -23,7 +23,7 @@ from build import DIST, check_package, package_files


 ROOT = Path(__file__).resolve().parents[1]
-CASE_FILES = [ROOT / f"scripts/{name}_cases.js" for name in ("m0", "m1", "m1_dot2")]
+CASE_FILES = [ROOT / f"tests/{name}_cases.js" for name in ("m0", "m1", "m1_dot2")]
 STUDY_ASSETS = re.compile(r"<script\b[^>]*>.*?</script>|<link\b[^>]*>", re.IGNORECASE | re.DOTALL)
 TEST_SCRIPTS = """<script src="/bootstrap.js"></script>
 <script type="module" src="/run.js"></script>
@@ -50,11 +50,10 @@ window.finishM0Tests = async () => {
     await submit({cases});
 };
 """
-RUN_MODULE = """import "/scripts/m0_cases.js";
-import "/scripts/m1_cases.js";
-import "/scripts/m1_dot2_cases.js";
-await window.finishM0Tests();
-"""
+RUN_MODULE = "\n".join([
+    *(f'import "/{file.relative_to(ROOT).as_posix()}";' for file in CASE_FILES),
+    "await window.finishM0Tests();",
+])


 def find_chrome():
@@ -77,10 +76,11 @@ def find_chrome():


 def fixture_server():
-    study = (ROOT / "study.html").read_text(encoding="utf-8")
+    packaged = {relative.as_posix(): source for source, relative in package_files()}
+    study = packaged["study.html"].read_text(encoding="utf-8")
     page = STUDY_ASSETS.sub("", study).replace("</body>", TEST_SCRIPTS + "</body>", 1)
     study_fixture = study.replace("<head>", '<head>\n<script src="/study-bootstrap.js"></script>', 1)
-    popup = (ROOT / "popup.html").read_text(encoding="utf-8")
+    popup = packaged["popup.html"].read_text(encoding="utf-8")
     popup_fixture = popup.replace("<head>", '<head>\n<script src="/popup-bootstrap.js"></script>', 1)
     resources = {
         "/": ("text/html", page.encode("utf-8")),
@@ -93,9 +93,11 @@ def fixture_server():
         "/popup-fixture.html": ("text/html", popup_fixture.encode("utf-8")),
         "/popup-bootstrap.js": ("text/javascript", b"parent.setupM0Popup(window);"),
     }
-    for name in ("theme.css", "popup.css", "study.css"):
-        resources["/" + name] = ("text/css", (ROOT / name).read_bytes())
-    for source in [*CASE_FILES, *sorted((ROOT / "src").rglob("*.js"))]:
+    types = {".css": "text/css", ".js": "text/javascript"}
+    for path, source in packaged.items():
+        if source.suffix in types:
+            resources["/" + path] = (types[source.suffix], source.read_bytes())
+    for source in CASE_FILES:
         path = "/" + source.relative_to(ROOT).as_posix()
         resources[path] = ("text/javascript", source.read_bytes())

```
