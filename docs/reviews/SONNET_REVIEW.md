# SONNET REVIEW — Elis 0.2 (English UI + UX Polish on branch `elis-0.2`)

- **Trạng thái:** Chờ review
- **Commit nền:** `f0fbe3f` → nhánh mới `elis-0.2` tại `C:\Elis_Beta\Elis_0.2_Anti`
- **Mục kế hoạch:** Mục 15 trong `docs/superpowers/plans/2026-12-15-elis-giao-dien-hoc.md`
- **Phạm vi sửa:** Đổi tên thành **Elis 0.2** (`0.2.0`), chuyển toàn bộ giao diện extension (`public/`, `src/`) sang tiếng Anh gọn, chuyên nghiệp, đồng bộ lại `scripts/build.py` và chuỗi kiểm thử `tests/`. Giữ nguyên toàn bộ logic học, IndexedDB, CSP, quyền extension và hỗ trợ dịch Vietsub/Bilingual.

## Tiêu chí nghiệm thu

1. `manifest.json` mang tên `Elis 0.2` (`0.2.0`), `build.py` xác nhận đủ 55 file hợp lệ.
2. Toàn bộ giao diện người dùng (Popup, Study Room, Watch Bar, Dictation, Review, Notebook, Retell, Progress, Settings, Technical) hiển thị tiếng Anh mạch lạc, thống nhất.
3. Không tràn ngang, giữ nguyên toàn bộ tương tác V7.1, nhóm Subtitle (`Vietsub / Engsub / Bilingual`) và giao diện anime/painterly.
4. Hồi quy đầy đủ **299/299 PASS** trên Brave, Chrome và Edge.

## Tóm tắt kiểm thử (trên `Elis_0.2_Anti\dist`)

- `python scripts/build.py`: **55/55 file hợp lệ**.
- Full regression (`run_tests_02.py --dist`): **299/299 PASS** trên **Brave**, **Chrome** và **Edge**.
- **Chưa xác minh:** Thao tác kiểm tay trực tiếp trên bản cài `Elis_0.2_Anti\dist` với video YouTube thật.

## Câu hỏi cần review

1. Nhãn tiếng Anh trên thanh Watch Bar (`Practice clip`, `Subtitles: Vietsub | Engsub | Bilingual`, `Save spot`, `More`) và bảng Dictation có đủ ngắn gọn và tự nhiên khi dùng hằng ngày không?
2. Có cần chuyển cả phần hướng dẫn bên trong prompt AI (hiện vẫn giữ giải thích tiếng Việt cho người Việt học tiếng Anh) sang tiếng Anh ở đợt kế tiếp không?

## Thống kê thay đổi (so với `f0fbe3f`)

```text
 public/manifest.json           |   8 +-
 public/popup.html              |   8 +-
 public/study.html              | 596 ++++++++++++++++++++---------------------
 scripts/build.py               |   6 +-
 src/ai/gemini.js               | 106 ++++----
 src/extension/embed-referer.js |   2 +-
 src/extension/study-tabs.js    |   2 +-
 src/popup.js                   |   2 +-
 src/study.js                   | 192 ++++++-------
 src/study/ai-settings.js       |  28 +-
 src/study/captions.js          |   2 +-
 src/study/character-manager.js |  66 ++---
 src/study/drawer.js            |   2 +-
 src/study/learning.js          | 306 ++++++++++-----------
 src/study/lesson-analysis.js   |  14 +-
 src/study/note-analysis.js     |  28 +-
 src/study/note-prompt.js       |  42 +--
 src/study/note-selection.js    |  32 +--
 src/study/notes.js             |  22 +-
 src/study/quick-edit.js        |  10 +-
 src/study/retell.js            |   4 +-
 src/study/review.js            |   4 +-
 src/study/viewlog-ui.js        |  16 +-
 src/study/viewlog.js           |  20 +-
 src/subtitles/episodes.js      |   8 +-
 src/subtitles/export.js        |   4 +-
 src/subtitles/srt.js           |  22 +-
 src/subtitles/youtube.js       |  18 +-
 src/video/errors.js            |  12 +-
 src/video/player.js            |   4 +-
 src/video/time.js              |  18 +-
 src/video/url.js               |  14 +-
 tests/m0_cases.js              |  16 +-
 tests/m1_cases.js              |  74 ++---
 tests/m1_dot2_cases.js         | 108 ++++----
 tests/m2a_cases.js             |  52 ++--
 tests/m2b1_cases.js            |  16 +-
 tests/m2b2_cases.js            |  34 +--
 tests/m2b3_cases.js            |   8 +-
 tests/m2b4_cases.js            |  86 +++---
 tests/m2b5_cases.js            |   6 +-
 tests/m2c_cases.js             |   8 +-
 42 files changed, 1013 insertions(+), 1013 deletions(-)
```

## Diff mẫu (`manifest.json`, `popup.html`, `build.py`)

```diff
diff --git a/public/manifest.json b/public/manifest.json
index 57c91fc..cf027e4 100644
--- a/public/manifest.json
+++ b/public/manifest.json
@@ -1,8 +1,8 @@
 {
   "manifest_version": 3,
-  "name": "Elis",
-  "version": "0.1.0",
-  "description": "Lưu video YouTube, tự lấy phụ đề tiếng Anh và học theo tập trên Trang học Elis.",
+  "name": "Elis 0.2",
+  "version": "0.2.0",
+  "description": "Save YouTube videos, fetch English subtitles, and practice listening, dictation, and review in Elis 0.2.",
   "permissions": ["activeTab", "declarativeNetRequestWithHostAccess", "storage"],
   "host_permissions": ["https://www.youtube.com/embed/*", "https://www.youtube-nocookie.com/embed/*"],
   "optional_permissions": ["scripting"],
@@ -12,7 +12,7 @@
     "type": "module"
   },
   "action": {
-    "default_title": "Mở trang học Elis",
+    "default_title": "Open Elis 0.2",
     "default_popup": "popup.html"
   },
   "content_security_policy": {
diff --git a/public/popup.html b/public/popup.html
index 803dae4..3f9fc9c 100644
--- a/public/popup.html
+++ b/public/popup.html
@@ -1,9 +1,9 @@
 <!doctype html>
-<html lang="vi">
+<html lang="en">
 <head>
   <meta charset="utf-8">
   <meta name="viewport" content="width=device-width, initial-scale=1">
-  <title>Mở trang học Elis</title>
+  <title>Open Elis 0.2</title>
   <link rel="stylesheet" href="theme.css">
   <link rel="stylesheet" href="popup.css">
   <script type="module" src="src/popup.js"></script>
@@ -11,10 +11,10 @@
 <body>
   <main>
     <form id="popup-form" class="card" novalidate>
-      <label for="video-input">Link hoặc ID video YouTube</label>
+      <label for="video-input">YouTube video link or ID</label>
       <input id="video-input" type="text" placeholder="https://youtu.be/…" autocomplete="off" spellcheck="false" aria-describedby="link-error" autofocus>
       <p id="link-error" class="error" role="alert" hidden></p>
-      <button id="open-study" class="primary" type="submit">Mở trang học</button>
+      <button id="open-study" class="primary" type="submit">Open Study Room</button>
     </form>
   </main>
 </body>
diff --git a/scripts/build.py b/scripts/build.py
index f84f674..847ce41 100644
--- a/scripts/build.py
+++ b/scripts/build.py
@@ -99,7 +99,7 @@ def check_package(package):
     package = package.resolve()
     manifest = json.loads((package / "manifest.json").read_text(encoding="utf-8"))
     require(manifest.get("manifest_version") == 3, "Expected a Manifest V3 extension")
-    require(manifest.get("name") == "Elis", "Manifest name must be Elis")
+    require(manifest.get("name") == "Elis 0.2", "Manifest name must be Elis 0.2")
     require(manifest.get("permissions") == ["activeTab", "declarativeNetRequestWithHostAccess", "storage"],
             "Manifest permissions must be exactly activeTab, declarativeNetRequestWithHostAccess and storage")
     require(manifest.get("host_permissions") == [
@@ -111,8 +111,8 @@ def check_package(package):
     require(manifest.get("optional_host_permissions") == ["https://generativelanguage.googleapis.com/*"],
             "Manifest optional_host_permissions must be exactly https://generativelanguage.googleapis.com/*")
     action = manifest.get("action")
-    require(action == {"default_title": "Mở trang học Elis", "default_popup": "popup.html"},
-            "Manifest action must open popup.html with the Elis title")
+    require(action == {"default_title": "Open Elis 0.2", "default_popup": "popup.html"},
+            "Manifest action must open popup.html with the Elis 0.2 title")
     background = manifest.get("background", {})
     require(background.get("type") == "module" and background.get("service_worker") == WORKER,
             f"Expected the MV3 module service worker at {WORKER}")
```