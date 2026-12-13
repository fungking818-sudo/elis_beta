# Gói Review Claude — Vá 2b.5 & Đợt 2c.1–2c.3 (Google AI tùy chọn)

**Trạng thái:** Chờ review Claude & Codex rà soát trước khi push  
**Nền:** `790345e`  
**Chuỗi commit local:**
- `8f57e52` — `fix(study): patch Viewlog sleep, source guard, priority, repeat hints and day switch (2b.5)`
- `67c33ea` — `feat(ai): add optional Gemini connector and Write retell feedback (2c.1)`
- `c99bbc7` — `feat(ai): add optional Gemini feedback for Note sentence practice (2c.2)`
- `7de919a` — `feat(ai): add optional Gemini review ranking and Viewlog feedback (2c.3)`

---

## 1. Tiêu chí nghiệm thu đã bám theo (`9.43` & `9.44`)

1. **Vá 5 lỗi Viewlog (`9.43`):**
   - Khoảng ngủ khi tạm dừng/sau tương tác không cộng tràn 60s; giữ đúng thời gian có heartbeat (`5s`), sau khi thức chỉ đếm lại khi có hoạt động mới.
   - Quảng cáo hoặc lệch video khóa nguồn (`sourceIneligible`) khiến gõ/bấm cộng `0` cho đến khi có tín hiệu nguồn hợp lệ xác nhận; `resetPlayback` xóa bằng chứng phát; tín hiệu `state=1` thiếu `videoConfirmed` không tự khởi động bộ đếm.
   - Tương tác học chủ động (`interactionMs > 0`) luôn ưu tiên hơn phát thụ động (`interactionMs = 0`) trên đoạn giao nhiều cửa sổ, giữ nguyên kết quả `60s/30s` cho ca A xem 0–90s + B gõ 30–60s.
   - `applyHint` chỉ ghi `recordHint` khi `!prevEntry?.revealed && nextLetters > prevLetters`.
   - `selectDay` / `loadSelectedDay` ẩn đồng bộ số liệu/lỗi/trạng thái sao chép cũ và khóa nút sao chép trong lúc đọc IndexedDB.
2. **Đợt 2c.1 (Kết nối Gemini + Kể lại – Viết):**
   - `optional_host_permissions` chỉ chứa đúng `https://generativelanguage.googleapis.com/*`; đồng bộ `public/manifest.json`, `scripts/build.py`, `scripts/test_m0.py`; giữ nguyên `EXTENSION_CSP`.
   - Mục **Google AI (tùy chọn)** mặc định tắt; bấm `Bật Google AI` mới xin quyền; khóa mặc định lưu `chrome.storage.session`, chỉ lưu `chrome.storage.local` khi chủ động bật `Nhớ khóa trên máy này` trong ngữ cảnh extension tin cậy; có nút kiểm tra quyền, đổi 2 cấu hình model (`gemini-2.5-flash` / `gemini-2.5-pro`) và `Xóa khóa`.
   - Origin cố định, `redirect: 'error'`, khóa gửi qua header `x-goog-api-key`, 0 request trước khi bấm `Gửi Google AI`, 1 xác nhận = 1 yêu cầu (chặn bấm kép), phân biệt `400`/`401`/`403`/`429`/mạng/timeout/trống-bị chặn/sai schema, render bằng `textContent`.
   - Kể lại – Viết: xem trước dữ liệu gửi, trả bản tự nhiên + trung tính + tối đa 3 nhận xét lỗi có căn cứ (ưu tiên trật tự từ), bỏ phản hồi muộn khi sửa nháp/đổi tập/đóng bảng/thu hồi quyền, giữ nguyên nháp gốc + đồng hồ + nút sao chép prompt.
3. **Đợt 2c.2 (Sổ Note – Luyện đặt câu):**
   - Gửi đúng câu gốc, nghĩa Việt (nếu có), cụm (nếu có) và câu người học mới viết; khi không có cụm không tự đoán cụm đích.
   - Kiểm tra `noteId`, `revision` (đọc lại IndexedDB trước khi hiển thị), phạm vi và phiên bản nháp để chặn phản hồi cũ khi sửa nháp, đổi Note, đóng sổ hoặc tab khác sửa/xóa Note.
4. **Đợt 2c.3 (Ôn tập & Nhật ký học):**
   - Ôn tập: gửi lô hữu hạn ứng viên hợp lệ với ID tạm `c1..cN` (không gửi `videoId`/`cueId`/câu nghi sai); chặn ID lạ hoặc trùng; đối chiếu song song với thứ tự tại máy và nêu rõ điểm có căn cứ vs. thiếu căn cứ; khi áp dụng chỉ đổi thứ tự trong phiên hiện tại trong tầng được phép, giữ trần `5` mới / `10` ôn, đánh sao, lịch đến hạn và SRS tại máy.
   - Nhật ký học: dùng chung `buildDailySummaryPayload` cho ngày đã chọn và ghi chú tùy chọn; trả 3 mục ngắn (nhận xét có số liệu, điểm chưa đủ bằng chứng, bài buổi sau); bỏ phản hồi muộn khi đổi ngày hoặc sửa ghi chú; giữ nút sao chép và không trộn phút tự khai ngoài Elis vào số đo.

---

## 2. Tóm tắt kiểm thử trên bản cuối (`7de919a`, `dist/` 46 tệp)

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python scripts/build.py` | PASS (`46` tệp trong `dist/`) | `< 1s` |
| `scripts/test_m0.py` trên **Chrome** | **242 passed, 0 failed** (gồm `14` build, `5` `m2b5`, `5` `m2c`) | `31.93s` |
| `scripts/test_m0.py` trên **Edge** | **242 passed, 0 failed** | `31.84s` |
| `artifacts/local/verification/review_2b5.py` (Chrome & Edge) | **6/6 PASS** mỗi trình duyệt | — |

**Phần chưa xác minh:**
- Chưa gọi Gemini API thật vì chưa có khóa API thử được cấp trong phiên này (toàn bộ hợp đồng HTTP/JSON/lỗi/timeout/hủy đã kiểm chứng bằng fixture mô phỏng).
- Chưa chạy `node artifacts/local/verification/review_2b5.mjs` do máy không có `node` trên `PATH` (4 ca logic tương đương đã chạy và đạt trong `tests/m2b5_cases.js` — `Vá 2b.5`).
- Chưa kiểm tra trực quan tay bản `dist/` trên trình duyệt mở với YouTube thật và hộp thoại quyền Chrome thật.

---

## 3. Diff thực tế tóm lược (`790345e..7de919a`)

```text
 public/manifest.json     |    1 +
 public/study.css         |   40 +-
 public/study.html        |  149 ++++++-
 scripts/build.py         |    4 +-
 scripts/test_m0.py       |    7 +-
 src/ai/gemini.js         | 1056 ++++++++++++++++++++++++++++++++++++++++++++++
 src/study.js             |   22 +-
 src/study/ai-settings.js |  166 ++++++++
 src/study/learning.js    |  781 +++++++++++++++++++++++++++++++++-
 src/study/review.js      |  278 ++++++++++++
 src/study/viewlog-ui.js  |  207 ++++++++-
 src/study/viewlog.js     |  171 +++++---
 tests/m2b5_cases.js      |  153 ++++++-
 tests/m2c_cases.js       |  948 +++++++++++++++++++++++++++++++++++++++++
 14 files changed, 3902 insertions(+), 81 deletions(-)
```

### 3.1. Manifest, Build & Quyền (`8f57e52..7de919a`)

```diff
diff --git a/public/manifest.json b/public/manifest.json
--- a/public/manifest.json
+++ b/public/manifest.json
@@ -6,6 +6,7 @@
   "permissions": ["activeTab", "declarativeNetRequestWithHostAccess", "storage"],
   "host_permissions": ["https://www.youtube.com/embed/*", "https://www.youtube-nocookie.com/embed/*"],
   "optional_permissions": ["scripting"],
+  "optional_host_permissions": ["https://generativelanguage.googleapis.com/*"],
   "background": {
     "service_worker": "src/extension/action.js",
     "type": "module"

diff --git a/scripts/build.py b/scripts/build.py
--- a/scripts/build.py
+++ b/scripts/build.py
@@ -108,8 +108,8 @@ def check_package(package):
     require(manifest.get("optional_permissions") == ["scripting"],
             "Manifest optional_permissions must be exactly scripting")
-    require("optional_host_permissions" not in manifest,
-            "Manifest must not duplicate required YouTube hosts in optional_host_permissions")
+    require(manifest.get("optional_host_permissions") == ["https://generativelanguage.googleapis.com/*"],
+            "Manifest optional_host_permissions must be exactly https://generativelanguage.googleapis.com/*")
```

### 3.2. Vá 2b.5 (`790345e..8f57e52`)

```diff
diff --git a/src/study.js b/src/study.js
--- a/src/study.js
+++ b/src/study.js
@@ -1413,7 +1413,13 @@ function onPlayerEvent(event) {
-  learning.observe(event, !reportedAnotherVideo && (event.type !== 'telemetry' || event.videoId === requestedVideoId));
+  const matchesVideo = !reportedAnotherVideo && (event.type !== 'telemetry' || event.videoId === requestedVideoId);
+  const videoConfirmed = !reportedAnotherVideo && (
+    event.type === 'telemetry'
+      ? event.videoId === requestedVideoId
+      : Boolean(reportedVideoId) && reportedVideoId === requestedVideoId
+  );
+  learning.observe(event, matchesVideo, videoConfirmed);

diff --git a/src/study/learning.js b/src/study/learning.js
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -2044,12 +2044,18 @@
+    const prevEntry = prevHints?.[String(hint.wordIndex)];
+    const prevLetters = Number.isInteger(prevEntry?.letters) && prevEntry.letters > 0 ? prevEntry.letters : 0;
+    const nextLetters = Number.isInteger(hint.entry?.letters) && hint.entry.letters > 0 ? hint.entry.letters : 0;
+    const revealedNewInfo = !prevEntry?.revealed && nextLetters > prevLetters;
     ...
     viewlog?.recordInteraction();
-    viewlog?.recordHint(kind);
+    if (revealedNewInfo) {
+      viewlog?.recordHint(kind);
+    }
@@ -2263,6 +2269,7 @@
   function resetPlayback() {
+    viewlog?.resetPlayback?.();
```

- `src/study/viewlog.js`: bổ sung `lastHeartbeatWallMs`, `sourceIneligible`, `activeInteractionMs` (`interactionMs` trong `ViewlogSegment`, `compactSegments`, `aggregateViewlogDay`), `resetPlayback()`, và chặn `playerState === 1` khởi động bộ đếm khi `videoConfirmed === false`.
- `src/study/viewlog-ui.js`: thêm `enterDayLoadingState({ preserveCopyToken })` ẩn ngay `metricsBox`/`emptyBox`/`errorBox` và khóa `copyButton` khi đổi ngày hoặc đang tải.

### 3.3. Kiến trúc 2c (`8f57e52..7de919a`)

- `src/ai/gemini.js`: `createGeminiConnector` (quản lý quyền, lưu khóa theo phiên / opt-in cục bộ trong ngữ cảnh extension tin cậy, `sessionEpoch` + `activeControllers`, `sendStructured` với `redirect: 'error'` và header `x-goog-api-key`) cùng 4 cặp builder/validator: `WriteRetell`, `NotePractice`, `ReviewSuggestion`, `ViewlogFeedback`.
- `src/study/ai-settings.js`: điều khiển gọn khối **Google AI (tùy chọn)**, xóa ngay chuỗi khóa khỏi DOM sau khi lưu.
- `src/study/review.js`: `collectReviewCandidateBatch`, `applyAiReviewSuggestion`, `auditReviewSuggestion`.
- `src/study/learning.js` & `src/study/viewlog-ui.js`: tích hợp luồng **Xem trước → Gửi Google AI**, khóa bấm kép, hủy `AbortController` và bỏ phản hồi muộn trên cả 4 điểm chạm (`Kể lại – Viết`, `Sổ Note`, `Ôn tập`, `Nhật ký học`).

---

## 4. Câu hỏi rà soát cho Claude

1. **Số đo Viewlog (`2b.5` + `2c.3`):**
   - Cách phân xử `interactionMs > 0` ưu tiên hơn phát thụ động (`interactionMs = 0`) trong `aggregateViewlogDay` có còn trường hợp biên nào khi 1 tab có tương tác sớm rồi để phim chạy nền rất lâu trong lúc tab kia chỉ mở xem thụ động không?
   - Kiểm tra `lastHeartbeatWallMs > MAX_PLAYING_GAP_MS` (`15s`) khi tạm dừng/sau tương tác đã chặn cộng tràn khi máy ngủ; liệu có tình huống tab bị trình duyệt throttle timer >15s khi tab đang hiển thị cần lưu ý không?
2. **Dữ liệu gửi tới Google AI (`2c.1–2c.3`):**
   - Trong `2c.1` (Viết), `2c.2` (Note), `2c.3` (Ôn tập chỉ ID tạm `c1..cN` + thống kê lỗi, Nhật ký học chỉ số liệu ngày đã chọn), có trường nào thừa hoặc tiềm ẩn rò thông tin nội bộ / khóa API không?
   - Trong `src/ai/gemini.js`, điều kiện `isTrustedExtensionContext` (`protocol === 'chrome-extension:' || Boolean(chromeApi?.runtime?.id)`) đã đủ chặt để chỉ cho phép `Nhớ khóa trên máy này` trong trang extension tin cậy chưa?
3. **Lỗi đến muộn & phản hồi cũ:**
   - Trong `2c.2` (Sổ Note), khi tab khác xóa Note trong lúc đang chờ Google AI, Elis hiện giữ lại `#notes-practice-view` cùng câu người học đã viết và hiển thị thông báo bỏ phản hồi cũ thay vì tự đóng về danh sách. Hành vi này có ổn hay có nguy cơ nếu người học bấm `Xem trước gửi Google AI` lần nữa trên Note đã xóa?
   - Trong `2c.3` (Ôn tập), nếu người học đang mở kết quả gợi ý AI rồi trả lời xong 1 câu ôn trước khi bấm `Áp dụng thứ tự cho phiên này`, kiểm tra `freshBatch.signature !== suggestion.batch.signature` sẽ hủy áp dụng cũ và yêu cầu gợi ý lại — điều này đã đủ an toàn cho trần `5` mới / `10` ôn chưa?
