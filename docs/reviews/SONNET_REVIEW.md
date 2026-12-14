# Gói Review Claude — Elis: 5 phần mục 9.74 (Xem hiểu, Toàn màn hình, Bỏ ±5s, CC YouTube thật, Fix 02)

- **Trạng thái:** Chờ review (đã commit local từng phần, chưa push).
- **Commit nền:** `ba3b1fe`.
- **Các commit mã & kiểm thử trong lượt:**
```text
d438606 feat(study): add Fix 02 conservative dictation grouping with 2b.1/2b.2 and legacy compatibility
472bd5b refactor(study): remove redundant -5s/+5s seek buttons while preserving practice navigation
4649e97 fix(study): make fullscreen icon button directly visible and clickable at top edge
6b79fb2 fix(study): compensate whole-second YouTube transcript floor in Watch captions
```
- **Tài liệu đối chiếu:** `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục 9.66, 9.67, 9.74, 9.75) và `docs/Bugreport.md` (mục 7, 12).
- **Thống kê diff mã & test (`ba3b1fe..HEAD`):**
```text
public/study.css              |  68 +++----
 public/study.html             |  14 +-
 src/storage/library.js        |   8 +-
 src/study.js                  |   2 +-
 src/study/dictation-groups.js | 263 ++++++++++++++++++++++++
 src/study/frame-controls.js   |  23 ++-
 src/study/learning.js         | 120 ++++++-----
 tests/m2a_cases.js            | 457 ++++++++++++++++++++++++++----------------
 tests/m2b4_cases.js           |   7 +-
 9 files changed, 679 insertions(+), 283 deletions(-)
```

## 1. Tóm tắt từng phần và tiêu chí nghiệm thu

### Phần 1 · [2a.2] Phụ đề Xem hiểu đổi câu sớm (`6b79fb2`)
- **Nguyên nhân đã đo:** Trên YouTube thật (`M7lc1UVf-VE`), bảng chép lời (`transcript-segment-view-model`) chỉ có mốc làm tròn xuống theo giây nguyên (`0:10`, `0:19`, `0:24`..., `dataStartMs: null`, `timedtext` trả rỗng), nên mốc nguồn sớm hơn lời nói trung bình ~500 ms (`0..999 ms`).
- **Thay đổi (`src/study/learning.js`):** Thêm `resolveWatchCaptionCue(cues, currentMs, fileName)` chỉ bù `500 ms` ở lớp hiển thị Xem hiểu khi `fileName === YOUTUBE_TRANSCRIPT_LABEL` và toàn bộ mốc là giây nguyên (`startMs % 1000 <= 1`), kẹp tại `cues[0].startMs` ở đầu tập. Không sửa dữ liệu lưu, `cue.id`, bản dịch hay SRT mili-giây chính xác; khoảng nghỉ vẫn tắt sạch chữ sau `endMs + 500 ms`.

### Phần 2 · [2a.4] Nút vào/thoát toàn màn hình dễ thấy và bấm ngay (`4649e97`)
- **Thay đổi (`public/study.html`, `public/study.css`, `src/study/frame-controls.js`, `src/study.js`):** Tách `#learning-fullscreen` (biểu tượng SVG 4 góc mở/thu `36×36 px`) khỏi panel `inert` sang `.frame-dock-bar` hiển thị và bấm trực tiếp 1 chạm ở giữa cạnh trên `.video-card` (cả cửa sổ thường và toàn màn hình), cách xa bánh răng YouTube. Giữ tự ẩn gọn cho `#fullscreen-controls-toggle` (`Tùy chọn học`) trong toàn màn hình, vẫn ghim khi mở bảng hoặc dùng bàn phím (`Tab`/`Esc`).

### Phần 3 · [2a.2] Bỏ `−5s / +5s`, bảo toàn điều hướng luyện tập (`472bd5b`)
- **Thay đổi (`public/study.html`, `src/study/learning.js`, `tests/m2a_cases.js`, `tests/m2b4_cases.js`):** Gỡ `#seek-back`, `#seek-forward` và `seekBy()`. Giữ nguyên cơ chế `armSeek` / `watch-seek-retry` cho `returnToWatch`, `Sổ Note → Mở đoạn`, `Mở vị trí đã lưu`, giữ `Trước / Sau` theo câu trong Nghe chép và giữ phím mũi tên trong `#learning-draft`.

### Phần 4 · [2a.2] Kiểm chứng CC YouTube thật (chốt giữ `ba3b1fe`)
- Đã kiểm trên bản `dist/` 49 tệp cài dưới `chrome-extension://` (Edge) với video YouTube thật `M7lc1UVf-VE`:
  - Cửa sổ thường & toàn màn hình API thật: nút CC gốc YouTube (`ytmClosedCaptioningButtonButton`) bật/tắt sạch (`ccText: ""` khi tắt, hiện lại đầy đủ khi bật), phụ đề Elis rõ khi CC gốc tắt.
  - Nghe chép: chuyển sang Nghe chép ngay sau khi bật CC gốc thì `player.hideCaptions()` tự tắt CC gốc (`ytCcTextInDictation: ""`), không lộ đáp án.
  - **Kết luận:** Giữ nguyên bản gỡ nút CC trùng `ba3b1fe`, không cần khôi phục nút CC dự phòng.

### Phần 5 · [2a.3] Fix 02 — Ghép đoạn Nghe chép trọn ý (`d438606`)
- **Thay đổi (`src/study/dictation-groups.js` mới, `src/storage/library.js`, `src/study/learning.js`, `tests/m2a_cases.js`):**
  - Module thuần hàm `src/study/dictation-groups.js` ghép bảo thủ tối đa `3` cue liên tiếp, `<= 18` từ, `<= 8.500 ms`, không vượt khoảng nghỉ `> 600 ms`, dấu kết câu, đổi lượt/tên nhân vật (cả bản gốc và bản dịch) hoặc `[Music]`; giữ nguyên chữ lặp; khi không chắc thì giữ câu đơn.
  - Dùng khóa riêng `grp:v<srtVersion>:<cue1>+<cue2>+...` (không dùng chung khóa với cue đơn).
  - Bảo toàn dữ liệu cũ: bất kỳ cue nào đã có nháp/lịch sử `dictation` hoặc thẻ `review.cards` đơn cũ đều vào `protectedCueIds` để giữ nguyên phạm vi đáp án gốc.
  - Mở lại, bấm `Luyện đoạn này` hoặc `Mở vị trí đã lưu` trên cue giữa nhóm ánh xạ về đúng nhóm; `Lưu vị trí` và `📌 Note` vẫn neo vào `anchorCueId` nguồn để giữ nguyên schema. Tương thích đầy đủ 2b.1 (Enter, 💡, 👁, `firstResult`, `attempts`, `Làm lại`) và 2b.2 (lịch ôn, trần 5 mới / 10 ôn, đánh sao, nghi sai).

## 2. Kết quả build, kiểm thử và YouTube thật

| Hạng mục | Kết quả | Chi tiết |
| --- | --- | --- |
| `python scripts/build.py` | **PASS** | `Built and validated 49 files in C:\Elis_Beta\dist` |
| `git diff --check` | **PASS** | Không có lỗi khoảng trắng/xung đột. |
| Ca riêng từng phần (Chrome) | **PASS** | Phần 1: `3/3`; Phần 2: `7/7`; Phần 3 (`m2a`+`m2b2`+`m2b4`): `21/21`; Phần 5 (`Fix 02`+`Fix 01`+`2b.1`+`2b.2`): `12/12`. |
| Hồi quy đầy đủ **Chrome** (bản build cuối, hạn chờ cục bộ) | **260/260 PASS** | `34.06s` (261 cũ − 4 ca riêng `−5s/+5s` + 1 ca Phần 1 + 2 ca Phần 5). |
| Hồi quy đầy đủ **Edge** (bản build cuối, hạn chờ cục bộ) | **260/260 PASS** | `34.42s`. |
| **YouTube thật (`M7lc1UVf-VE`)** trên bản `dist/` 49 tệp cuối (Edge, `chrome-extension://`) | **PASS** | Bấm trực tiếp 1 chạm `#learning-fullscreen` vào & thoát toàn màn hình API thật (`enteredRealFullscreenDirectly: true`, `exitedRealFullscreenDirectly: true`). Nút CC gốc bật/tắt sạch ở cửa sổ thường (`1014..1062 × 0..48`) và toàn màn hình (`1416..1464 × 0..48`), phụ đề Elis rõ khi CC tắt, vào Nghe chép ẩn sạch CC (`ytCcTextInDictation: ""`). |

### Phần chưa xác minh
1. Chưa đo bằng tai người trên đúng đoạn video người học gặp lỗi đổi chữ sớm ở mục 12 (chưa có URL/mốc giây video đó); Phần 1 dựa trên cấu trúc làm tròn giây đo trực tiếp từ `M7lc1UVf-VE`.
2. Chưa nghe đối chiếu bằng tai trên một tập phim dài có nhiều nhóm ghép Fix 02 trên YouTube thật (đã kiểm kỹ bằng unit test mẫu nên ghép / phải tách và fixture tích hợp 2a.3 + 2b.1 + 2b.2).
3. Chưa thử thao tác chạm tay trên màn hình cảm ứng vật lý; lệnh trần `python -X utf8 scripts/test_m0.py` vẫn chạm hạn cứng 30s của harness (~34s cho 260 ca trên máy hiện tại).

## 3. Câu hỏi cụ thể nhờ Claude rà soát

1. Ở Phần 1 (`resolveWatchCaptionCue`), việc bù cố định `500 ms` cho `YOUTUBE_TRANSCRIPT_LABEL` mốc giây nguyên có điểm mù nào khi một cue YouTube thật sự bắt đầu tại `x.050s` (gần đầu giây nguyên → hiển thị trễ ~450 ms) không, hay đây là đánh đổi tốt nhất khi bảng chép lời chỉ có độ phân giải 1 giây?
2. Ở Phần 5 (`src/study/dictation-groups.js`), khi người học đang luyện giữa chừng một tập mới (chưa làm `cue-1..cue-3`) rồi quay lại mở trên máy khác hoặc khi bản dịch được nhập **sau** khi đã làm `grp:v1:cue-1+cue-2` (bản dịch mới tiết lộ 2 nhân vật khác nhau khiến `buildDictationGroups` tách lại thành `cue-1`, `cue-2`), dữ liệu cũ dưới khóa `grp:v1:cue-1+cue-2` sẽ không bị ghi đè nhưng tạm ẩn khỏi `dictationItems`. Có nên giữ cách này cho bản đầu hay thêm bước kiểm tra sự tồn tại của khóa `grp:` đã lưu trong `resume.dictation`/`resume.review.cards` để giữ nhóm ổn định sau khi nhập bản dịch?
3. Ở Phần 2 (`public/study.css`), đặt `#learning-fullscreen` trực tiếp tại `top: 4px` (cửa sổ thường) và `top: 6px` (toàn màn hình) giữa cạnh trên có gây đè lên dòng tiêu đề giữa video nào hoặc cần thêm độ trong suốt thấp hơn khi đang xem ở toàn màn hình không?

## 4. Diff đầy đủ mã nguồn và kiểm thử (`ba3b1fe..HEAD`)

```diff
diff --git a/public/study.css b/public/study.css
index df10fec..c9d32cd 100644
--- a/public/study.css
+++ b/public/study.css
@@ -113,7 +113,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .learning-frame-dock {
   position: absolute;
   z-index: 6;
-  inset: 0 auto auto 50%;
+  inset: 4px auto auto 50%;
   transform: translateX(-50%);
   display: flex;
   flex-direction: column;
@@ -125,27 +125,37 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   pointer-events: none;
 }
 .learning-frame-dock[data-available="false"] * { pointer-events: none; }
+.frame-dock-bar {
+  display: inline-flex;
+  align-items: center;
+  gap: 6px;
+  pointer-events: none;
+}
+.frame-dock-bar > :not([hidden]) {
+  pointer-events: auto;
+}
 .frame-actions-handle {
   display: inline-flex;
   align-items: center;
   justify-content: center;
-  width: 56px;
-  min-width: 56px;
-  height: 12px;
-  min-height: 12px;
+  width: 40px;
+  min-width: 40px;
+  height: 36px;
+  min-height: 36px;
   padding: 0;
-  border: 0;
-  border-radius: 0 0 8px 8px;
-  background: rgb(15 23 42 / 34%);
-  opacity: .55;
+  border: 1px solid rgb(255 255 255 / 35%);
+  border-radius: 8px;
+  background: rgb(15 23 42 / 78%);
+  opacity: .84;
   cursor: pointer;
-  pointer-events: auto;
-  transition: opacity 160ms ease, background-color 160ms ease;
+  box-shadow: 0 2px 8px rgb(0 0 0 / 35%);
+  transition: opacity 160ms ease, background-color 160ms ease, border-color 160ms ease;
 }
 .frame-actions-handle:is(:hover, :focus-visible),
 .learning-frame-dock[data-open="true"] .frame-actions-handle {
-  opacity: .92;
-  background: rgb(15 23 42 / 78%);
+  opacity: 1;
+  background: rgb(15 23 42 / 94%);
+  border-color: rgb(255 255 255 / 65%);
 }
 .frame-actions-handle:focus-visible {
   outline: 2px solid var(--focus);
@@ -153,18 +163,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 .frame-actions-pill {
   display: block;
-  width: 26px;
-  height: 3px;
+  width: 18px;
+  height: 2.5px;
   border-radius: 999px;
-  background: rgb(248 250 252 / 82%);
-}
-@media (pointer: coarse) {
-  .frame-actions-handle {
-    width: 68px;
-    min-width: 68px;
-    height: 24px;
-    min-height: 24px;
-  }
+  background: #F8FAFC;
+  box-shadow: 0 -5px 0 #F8FAFC, 0 5px 0 #F8FAFC;
 }
 .learning-frame-actions {
   display: flex;
@@ -174,13 +177,16 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   padding: 4px 6px;
   border: 1px solid rgb(255 255 255 / 26%);
   border-radius: 10px;
-  background: rgb(15 23 42 / 82%);
+  background: rgb(15 23 42 / 86%);
   box-shadow: 0 4px 14px rgb(0 0 0 / 35%);
   opacity: 0;
   transform: translateY(-6px);
   pointer-events: none;
   transition: opacity 180ms ease, transform 180ms ease;
 }
+.learning-frame-dock[data-has-actions="false"] .learning-frame-actions {
+  display: none;
+}
 .learning-frame-dock[data-open="false"] .learning-frame-actions,
 .learning-frame-dock[data-open="false"] .learning-frame-actions * {
   pointer-events: none;
@@ -707,8 +713,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #study-workspace:fullscreen > :not(.video-card),
 #study-workspace:fullscreen :is(#player-status, #mode-prepare) { display: none; }
 #study-workspace:fullscreen .video-card {
-  --frame-handle-height: 14px;
-  --study-options-top: calc(var(--frame-handle-height) + 54px);
+  --study-options-top: 98px;
   position: relative;
   display: grid;
   grid-template-columns: minmax(0, 1fr);
@@ -762,13 +767,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   margin-inline-start: auto;
   box-shadow: 0 8px 24px #0008;
 }
-#study-workspace:fullscreen .frame-actions-handle {
-  height: var(--frame-handle-height);
-  min-height: var(--frame-handle-height);
-  background: rgb(15 23 42 / 52%);
-}
-@media (pointer: coarse) {
-  #study-workspace:fullscreen .video-card { --frame-handle-height: 24px; }
+#study-workspace:fullscreen .learning-frame-dock {
+  inset-block-start: 6px;
 }
 #study-workspace:fullscreen #learning-caption[data-placement="high"] { inset-block-start: max(62px, 4%); }
 #study-workspace:fullscreen #learning-drawer { inset-block-start: max(54px, 6%); }
diff --git a/public/study.html b/public/study.html
index 2c8bc7a..3e3113c 100644
--- a/public/study.html
+++ b/public/study.html
@@ -135,11 +135,10 @@
     <div id="study-workspace" class="workspace">
       <section class="card video-card" aria-label="Video YouTube">
         <div id="learning-frame-dock" class="learning-frame-dock" data-available="false" data-open="false">
-          <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled aria-label="Điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Điều khiển khung video">
-            <span class="frame-actions-pill" aria-hidden="true"></span>
-          </button>
-          <div id="learning-frame-actions" class="learning-frame-actions" inert>
-            <button id="fullscreen-controls-toggle" type="button" aria-expanded="false" aria-controls="video-controls" hidden>Tùy chọn học</button>
+          <div class="frame-dock-bar">
+            <button id="frame-actions-handle" class="frame-actions-handle" type="button" disabled hidden aria-label="Điều khiển khung video" aria-expanded="false" aria-controls="learning-frame-actions" title="Mở Tùy chọn học">
+              <span class="frame-actions-pill" aria-hidden="true"></span>
+            </button>
             <button id="learning-fullscreen" class="frame-icon-button" type="button" disabled aria-label="Toàn màn hình học" title="Toàn màn hình học" data-fullscreen-state="off">
               <svg class="ui-icon icon-fullscreen-enter" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                 <path d="M3.5 7.5V3.5h4"/>
@@ -155,6 +154,9 @@
               </svg>
             </button>
           </div>
+          <div id="learning-frame-actions" class="learning-frame-actions" inert>
+            <button id="fullscreen-controls-toggle" type="button" aria-expanded="false" aria-controls="video-controls" hidden>Tùy chọn học</button>
+          </div>
         </div>
         <div id="player" class="player">
           <p id="empty-guide">Mở popup Elis để nạp video</p>
@@ -310,8 +312,6 @@
         </div>
         <div id="watch-bar" class="watch-bar" role="toolbar" aria-label="Điều khiển khi xem" hidden>
           <div class="watch-bar-group">
-            <button id="seek-back" class="watch-button" type="button" aria-label="Tua lùi 5 giây" title="Tua lùi 5 giây" disabled>-5s</button>
-            <button id="seek-forward" class="watch-button" type="button" aria-label="Tua tới 5 giây" title="Tua tới 5 giây" disabled>+5s</button>
             <button id="toggle-bilingual" class="watch-button watch-icon-button" type="button" aria-pressed="false" aria-label="Bật phụ đề song ngữ (Anh trên, Việt dưới)" title="Bật phụ đề song ngữ (Anh trên, Việt dưới)">
               <svg class="ui-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                 <rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/>
diff --git a/src/storage/library.js b/src/storage/library.js
index 2979011..22bb6f5 100644
--- a/src/storage/library.js
+++ b/src/storage/library.js
@@ -1,6 +1,7 @@
 // @ts-check

 import { validateEpisodeSelection } from '../subtitles/episodes.js';
+import { isValidDictationKey } from '../study/dictation-groups.js';
 import { readCharacterRegistry } from '../translation/characters.js';
 import { inspectTranslationImport } from '../translation/import.js';
 import { buildV121Prompt, MAX_V121_PROMPT_CHARS, protectedPromptProfile } from '../translation/prompt-v121.js';
@@ -516,17 +517,18 @@ export function createLibrary({ indexedDB = globalThis.indexedDB, dbName = 'elis
       }
       const range = validateEpisodeSelection(srt, episode);
       const hasCue = (id) => typeof id === 'string' && range.cues.some((cue) => cue.id === id);
+      const hasDictationKey = (id) => isValidDictationKey(id, range.cues, srt.version);
       const needsCueId = cueId !== undefined || draft !== undefined
         || (!watched && dictationCueId === undefined && dictationAttempt === undefined && reviewUpdate === undefined);
       if (!range.ok || (needsCueId && !hasCue(cueId))) {
         throw new Error('Câu đã chọn nằm ngoài phạm vi tập.');
       }
       if (draft !== undefined && typeof draft !== 'string') throw new Error('Bản nháp phải là văn bản.');
-      if (dictationCueId !== undefined && !hasCue(dictationCueId)) {
+      if (dictationCueId !== undefined && !hasDictationKey(dictationCueId)) {
         throw new Error('Câu nghe chép đã chọn nằm ngoài phạm vi tập.');
       }
       if (reviewUpdate !== undefined) {
-        if (!isPlainRecord(reviewUpdate) || !hasCue(reviewUpdate.cueId)) {
+        if (!isPlainRecord(reviewUpdate) || !hasDictationKey(reviewUpdate.cueId)) {
           throw new Error('Dữ liệu ôn tập không hợp lệ hoặc nằm ngoài phạm vi tập.');
         }
         if ((reviewUpdate.starred !== undefined && typeof reviewUpdate.starred !== 'boolean')
@@ -538,7 +540,7 @@ export function createLibrary({ indexedDB = globalThis.indexedDB, dbName = 'elis
         }
       }
       if (dictationAttempt !== undefined) {
-        if (!dictationAttempt || typeof dictationAttempt !== 'object' || Array.isArray(dictationAttempt) || !hasCue(dictationAttempt.cueId)) {
+        if (!dictationAttempt || typeof dictationAttempt !== 'object' || Array.isArray(dictationAttempt) || !hasDictationKey(dictationAttempt.cueId)) {
           throw new Error('Dữ liệu nghe chép không hợp lệ hoặc nằm ngoài phạm vi tập.');
         }
         const isNonNegInt = (v) => Number.isSafeInteger(v) && v >= 0;
diff --git a/src/study.js b/src/study.js
index 075b948..ce580b6 100644
--- a/src/study.js
+++ b/src/study.js
@@ -235,7 +235,7 @@ function syncLearningFullscreen() {
   if (enterIcon instanceof SVGElement) enterIcon.toggleAttribute('hidden', active);
   if (exitIcon instanceof SVGElement) exitIcon.toggleAttribute('hidden', !active);
   learningFullscreen.disabled = !active && (!document.fullscreenEnabled || !player.ready);
-  frameControls.setAvailable(active || !learningFullscreen.disabled);
+  frameControls.setAvailable(active || !learningFullscreen.disabled, { actions: active });
   if (fullscreenControlsToggle.hidden === active) {
     fullscreenControlsToggle.hidden = !active;
     setFullscreenControlsOpen(false);
diff --git a/src/study/dictation-groups.js b/src/study/dictation-groups.js
new file mode 100644
index 0000000..df22949
--- /dev/null
+++ b/src/study/dictation-groups.js
@@ -0,0 +1,263 @@
+// @ts-check
+
+import { checkDictation } from './dictation.js';
+import { normalizeSubtitleSpeakerLabels } from '../translation/characters.js';
+import { parseSubtitleTurns } from '../translation/subtitle-turns.js';
+
+export const MAX_GROUP_CUES = 3;
+export const MAX_GROUP_WORDS = 18;
+export const MAX_GROUP_DURATION_MS = 8500;
+export const MAX_MERGE_GAP_MS = 600;
+
+const GROUP_ID_PATTERN = /^grp:v(\d+):([^+]+(?:\+[^+]+)+)$/;
+const TERMINAL_PUNCTUATION = /[.!?…]["'”’)\]]*$/u;
+const DIALOGUE_MARKER = /^(?:>>|--?|[–—])[ \t]+(?=\S)/u;
+const SPEAKER_PREFIX = /^[\p{L}\p{N}_ .-]{1,24}:[ \t]+\S/u;
+const NEW_TURN_STARTER = /^(?:hey|wait|whoa|oh|well|yeah|yep|yes|no|nope|nah|okay|ok|sorry|excuse|listen|look|actually|anyway)\b/iu;
+const SUBORDINATOR_START = /^(?:if|when|whenever|while|because|although|though|since|unless|until|before|after|whether)\b/iu;
+const CLAUSE_SUBJECT_START = /^(?:i|i'm|i've|i'll|i'd|you|you're|you've|you'll|you'd|we|we're|we've|we'll|we'd|they|they're|they've|they'll|they'd|he|he's|he'd|he'll|she|she's|she'd|she'll|it|it's|it'll|there|there's|that|this|these|those)\b/iu;
+const DANGLING_END_WORDS = new Set([
+  'a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
+  'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'onto', 'over', 'under',
+  'through', 'without', 'between', 'before', 'after', 'during', 'against', 'around', 'toward', 'towards',
+  'and', 'or', 'but', 'so', 'because', 'although', 'though', 'while', 'if', 'when', 'whenever', 'where',
+  'whether', 'unless', 'until', 'since', 'as', 'than', 'which', 'who', 'whom', 'whose', 'what', 'how', 'why',
+  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
+  'will', 'would', 'could', 'should', 'can', 'may', 'might', 'must',
+  "don't", "doesn't", "didn't", "won't", "wouldn't", "couldn't", "shouldn't", "can't",
+  "haven't", "hasn't", "hadn't", "isn't", "aren't", "wasn't", "weren't",
+  "i'm", "you're", "we're", "they're", "he's", "she's", "it's",
+  "i've", "you've", "we've", "they've", "i'll", "you'll", "we'll", "they'll",
+  "i'd", "you'd", "we'd", "they'd",
+  'very', 'really', 'just', 'not', 'also', 'even', 'still', 'only', 'never', 'always', 'like',
+]);
+
+/**
+ * @typedef {{
+ *   id: string,
+ *   index: number,
+ *   anchorCueId: string,
+ *   cueIds: string[],
+ *   isGroup: boolean,
+ *   startMs: number,
+ *   endMs: number,
+ *   text: string,
+ * }} DictationItem
+ */
+
+/**
+ * Parse a dictation group ID (`grp:v<srtVersion>:<cueId1>+<cueId2>+...`).
+ * @param {unknown} value
+ * @returns {{srtVersion: number, cueIds: string[]} | null}
+ */
+export function parseDictationGroupId(value) {
+  if (typeof value !== 'string') return null;
+  const match = GROUP_ID_PATTERN.exec(value);
+  if (!match) return null;
+  const srtVersion = Number(match[1]);
+  const cueIds = match[2].split('+');
+  if (!Number.isSafeInteger(srtVersion) || srtVersion < 1 || cueIds.length < 2) return null;
+  if (new Set(cueIds).size !== cueIds.length) return null;
+  return { srtVersion, cueIds };
+}
+
+/**
+ * Validate whether a key refers to either a single cue in `rangeCues`
+ * or a valid consecutive multi-cue group matching `srtVersion`.
+ * @param {unknown} key
+ * @param {Array<{id: string}>} rangeCues
+ * @param {number} srtVersion
+ */
+export function isValidDictationKey(key, rangeCues, srtVersion) {
+  if (typeof key !== 'string' || !Array.isArray(rangeCues) || !rangeCues.length) return false;
+  if (rangeCues.some(cue => cue.id === key)) return true;
+  const parsed = parseDictationGroupId(key);
+  if (!parsed || parsed.srtVersion !== srtVersion || parsed.cueIds.length > MAX_GROUP_CUES) return false;
+  const firstIndex = rangeCues.findIndex(cue => cue.id === parsed.cueIds[0]);
+  if (firstIndex < 0 || firstIndex + parsed.cueIds.length > rangeCues.length) return false;
+  for (let i = 0; i < parsed.cueIds.length; i++) {
+    if (rangeCues[firstIndex + i].id !== parsed.cueIds[i]) return false;
+  }
+  return true;
+}
+
+/** @param {string} text */
+function normalizeText(text) {
+  return typeof text === 'string' ? text.replace(/[ \t]+/gu, ' ').trim() : '';
+}
+
+/** @param {string} text */
+function countWords(text) {
+  return checkDictation(text, '').expectedCount;
+}
+
+/** @param {string} text */
+function lastWordLower(text) {
+  const cleaned = text.replace(/["'”’)\],;:—–-]+$/gu, '').trim();
+  const match = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*$/u.exec(cleaned);
+  return match ? match[0].replace(/’/gu, "'").toLowerCase() : '';
+}
+
+/** @param {string} text */
+function hasSpeakerOrTurnBreak(text) {
+  if (/[\r\n]/u.test(text)) return true;
+  if (DIALOGUE_MARKER.test(text)) return true;
+  if (SPEAKER_PREFIX.test(text)) return true;
+  if (/\s>>\s/u.test(text)) return true;
+  return false;
+}
+
+/**
+ * Extract normalized speaker names from an optional translation entry if available.
+ * @param {string | undefined} viText
+ * @param {Record<string, unknown> | undefined} registry
+ */
+function translationSpeakersForCue(viText, registry) {
+  if (typeof viText !== 'string' || !viText.trim()) return [];
+  const turns = parseSubtitleTurns(normalizeSubtitleSpeakerLabels(viText), registry ?? {});
+  return turns.map(t => t.speaker).filter(Boolean);
+}
+
+/**
+ * Decide conservatively whether `nextCue` clearly continues the same sentence and speaker turn
+ * after the accumulated `groupCues` (`prevCue = groupCues.at(-1)`).
+ * When uncertain, returns `false` to preserve single-cue dictation.
+ *
+ * @param {import('../subtitles/srt.js').Cue[]} groupCues
+ * @param {import('../subtitles/srt.js').Cue} nextCue
+ * @param {{
+ *   protectedCueIds?: Set<string>,
+ *   translations?: {lines?: Record<string, {vi?: string}>, characterRegistry?: Record<string, unknown>},
+ * }} [options]
+ */
+export function shouldMergeDictationCues(groupCues, nextCue, options = {}) {
+  if (!groupCues.length || !nextCue) return false;
+  if (groupCues.length >= MAX_GROUP_CUES) return false;
+
+  const prevCue = groupCues[groupCues.length - 1];
+  const protectedIds = options.protectedCueIds;
+  if (protectedIds?.has(nextCue.id) || groupCues.some(c => protectedIds?.has(c.id))) return false;
+
+  const prevText = normalizeText(prevCue.text);
+  const nextText = normalizeText(nextCue.text);
+  if (!prevText || !nextText) return false;
+
+  const prevWords = countWords(prevText);
+  const nextWords = countWords(nextText);
+  if (!prevWords || !nextWords) return false;
+
+  // Never merge across speaker markers, multi-line turns, or different speakers in translations.
+  if (hasSpeakerOrTurnBreak(prevText) || hasSpeakerOrTurnBreak(nextText)) return false;
+  if (options.translations?.lines) {
+    const prevSpeakers = translationSpeakersForCue(options.translations.lines[prevCue.id]?.vi, options.translations.characterRegistry);
+    const nextSpeakers = translationSpeakersForCue(options.translations.lines[nextCue.id]?.vi, options.translations.characterRegistry);
+    if (prevSpeakers.length > 1 || nextSpeakers.length > 1) return false;
+    if (prevSpeakers.length === 1 && nextSpeakers.length === 1 && prevSpeakers[0] !== nextSpeakers[0]) return false;
+    if (prevSpeakers.length !== nextSpeakers.length && (prevSpeakers.length > 0 || nextSpeakers.length > 0)) return false;
+  }
+
+  // Respect clear silence gaps when present in reliable timestamps.
+  const gapMs = nextCue.startMs - prevCue.endMs;
+  if (!Number.isFinite(gapMs) || gapMs < -200 || gapMs > MAX_MERGE_GAP_MS) return false;
+
+  // Enforce strict length & duration caps so exercises stay manageable.
+  const groupText = groupCues.map(c => normalizeText(c.text)).join(' ');
+  const combinedWords = countWords(groupText) + nextWords;
+  if (combinedWords > MAX_GROUP_WORDS) return false;
+  const combinedDurationMs = nextCue.endMs - groupCues[0].startMs;
+  if (!Number.isFinite(combinedDurationMs) || combinedDurationMs <= 0 || combinedDurationMs > MAX_GROUP_DURATION_MS) return false;
+
+  // Never merge after terminal punctuation or trailing dash pause.
+  if (TERMINAL_PUNCTUATION.test(prevText) || /(?:--|—)$/u.test(prevText)) return false;
+
+  const endsWithPauseComma = /[,;:]$/u.test(prevText);
+  const tailWord = lastWordLower(prevText);
+  const danglingTail = DANGLING_END_WORDS.has(tailWord);
+  const nextStartsLower = /^\p{Ll}/u.test(nextText);
+  const nextStartsNewTurn = NEW_TURN_STARTER.test(nextText);
+
+  if (nextStartsNewTurn && !danglingTail && !endsWithPauseComma) return false;
+
+  // Signal 1: Explicit continuation comma/semicolon or dangling function/clause word (preposition/article/conjunction/auxiliary).
+  if (endsWithPauseComma || danglingTail) {
+    if (nextStartsLower || CLAUSE_SUBJECT_START.test(nextText)) return true;
+    // Allow dangling determiner/preposition/conjunction before a proper noun (e.g. "in" + "New York.").
+    if (danglingTail && prevWords <= 9) return true;
+  }
+
+  // Signal 2: Short incomplete fragment continuing into lowercase next line (e.g. "I don't know" + "what to say.").
+  if (nextStartsLower && prevWords <= 7) {
+    return true;
+  }
+
+  // Signal 3: Leading subordinate clause ("If I had known you were coming") continuing into its main clause ("I would have waited for you.").
+  if (SUBORDINATOR_START.test(groupText) && countWords(groupText) <= 8 && CLAUSE_SUBJECT_START.test(nextText)) {
+    return true;
+  }
+
+  return false;
+}
+
+/**
+ * Build temporary dictation practice items for an episode without modifying source cues,
+ * cue IDs, translations, or legacy progress.
+ *
+ * @param {import('../subtitles/srt.js').Cue[]} cues
+ * @param {{
+ *   srtVersion?: number,
+ *   protectedCueIds?: Iterable<string>,
+ *   translations?: {lines?: Record<string, {vi?: string}>, characterRegistry?: Record<string, unknown>},
+ * }} [options]
+ * @returns {DictationItem[]}
+ */
+export function buildDictationGroups(cues, options = {}) {
+  if (!Array.isArray(cues) || !cues.length) return [];
+  const srtVersion = Number.isSafeInteger(options.srtVersion) && options.srtVersion >= 1 ? options.srtVersion : 1;
+  const protectedCueIds = options.protectedCueIds ? new Set(options.protectedCueIds) : new Set();
+
+  /** @type {DictationItem[]} */
+  const items = [];
+  let i = 0;
+  while (i < cues.length) {
+    const groupCues = [cues[i]];
+    while (i + groupCues.length < cues.length) {
+      const candidate = cues[i + groupCues.length];
+      if (!shouldMergeDictationCues(groupCues, candidate, { protectedCueIds, translations: options.translations })) {
+        break;
+      }
+      groupCues.push(candidate);
+    }
+    const first = groupCues[0];
+    const last = groupCues[groupCues.length - 1];
+    const cueIds = groupCues.map(c => c.id);
+    const isGroup = groupCues.length > 1;
+    // Preserve repeated words verbatim per 9.66 (cannot distinguish true speech repetition from ASR duplicate from text alone).
+    const text = isGroup
+      ? groupCues.map(c => normalizeText(c.text)).join(' ')
+      : first.text;
+    items.push({
+      id: isGroup ? `grp:v${srtVersion}:${cueIds.join('+')}` : first.id,
+      index: items.length + 1,
+      anchorCueId: first.id,
+      cueIds,
+      isGroup,
+      startMs: first.startMs,
+      endMs: last.endMs,
+      text,
+    });
+    i += groupCues.length;
+  }
+  return items;
+}
+
+/**
+ * Find the dictation item corresponding to either a group ID or any source cue ID inside a group.
+ * @param {DictationItem[]} items
+ * @param {string | null | undefined} cueOrGroupId
+ */
+export function findDictationItem(items, cueOrGroupId) {
+  if (!cueOrGroupId || !Array.isArray(items) || !items.length) return null;
+  return items.find(item => item.id === cueOrGroupId)
+    ?? items.find(item => item.cueIds.includes(cueOrGroupId))
+    ?? null;
+}
diff --git a/src/study/frame-controls.js b/src/study/frame-controls.js
index 14219da..078af50 100644
--- a/src/study/frame-controls.js
+++ b/src/study/frame-controls.js
@@ -41,6 +41,7 @@ export function createFrameControls({
   const safeLeaveDelay = Number.isFinite(leaveDelayMs) && leaveDelayMs >= 0 ? leaveDelayMs : DEFAULT_LEAVE_DELAY_MS;

   let available = false;
+  let hasActions = false;
   let open = false;
   let pinned = false;
   let pointerInside = false;
@@ -65,17 +66,20 @@ export function createFrameControls({
   }

   function render() {
-    const effectiveOpen = available && (open || pinned || keyboardActive);
+    const canOpen = available && hasActions;
+    const effectiveOpen = canOpen && (open || pinned || keyboardActive);
     dock.dataset.available = String(available);
+    dock.dataset.hasActions = String(canOpen);
     dock.dataset.open = String(effectiveOpen);
-    handle.disabled = !available;
+    handle.hidden = !canOpen;
+    handle.disabled = !canOpen;
     panel.inert = !effectiveOpen;
     handle.setAttribute('aria-expanded', String(effectiveOpen));
   }

   function scheduleHide(delay) {
     clearTimer();
-    if (destroyed || !available || !open || pinned || keyboardActive || hoveringActions) return;
+    if (destroyed || !available || !hasActions || !open || pinned || keyboardActive || hoveringActions) return;
     if (!win) return;
     hideTimer = win.setTimeout(() => {
       hideTimer = null;
@@ -87,7 +91,7 @@ export function createFrameControls({
   }

   function show({ autoHide = true } = {}) {
-    if (destroyed || !available) return;
+    if (destroyed || !available || !hasActions) return;
     open = true;
     render();
     if (autoHide && !pinned && !keyboardActive) scheduleHide(safeHideDelay);
@@ -107,9 +111,10 @@ export function createFrameControls({
     render();
   }

-  function setAvailable(next) {
+  function setAvailable(next, { actions = Boolean(next) } = {}) {
     available = Boolean(next);
-    if (!available) {
+    hasActions = available && Boolean(actions);
+    if (!hasActions) {
       clearTimer();
       open = false;
       pinned = false;
@@ -184,7 +189,7 @@ export function createFrameControls({
   }

   /** @param {MouseEvent} event */
-  function onHandleMouseDown(event) {
+  function onDockMouseDown(event) {
     if (document.activeElement instanceof HtmlElementCtor && document.activeElement.id === 'learning-draft') {
       event.preventDefault();
     }
@@ -269,7 +274,7 @@ export function createFrameControls({
   dock.addEventListener('keydown', onDockKeyDown);
   videoControls.addEventListener('focusin', onFocusIn);
   videoControls.addEventListener('focusout', onFocusOut);
-  handle.addEventListener('mousedown', onHandleMouseDown);
+  dock.addEventListener('mousedown', onDockMouseDown);
   handle.addEventListener('click', onHandleClick);
   document.addEventListener('pointerdown', onDocumentPointerDown, true);
   document.addEventListener('keydown', onDocumentKeyDown, true);
@@ -293,7 +298,7 @@ export function createFrameControls({
       dock.removeEventListener('keydown', onDockKeyDown);
       videoControls.removeEventListener('focusin', onFocusIn);
       videoControls.removeEventListener('focusout', onFocusOut);
-      handle.removeEventListener('mousedown', onHandleMouseDown);
+      dock.removeEventListener('mousedown', onDockMouseDown);
       handle.removeEventListener('click', onHandleClick);
       document.removeEventListener('pointerdown', onDocumentPointerDown, true);
       document.removeEventListener('keydown', onDocumentKeyDown, true);
diff --git a/src/study/learning.js b/src/study/learning.js
index 80e6ffa..8163cd6 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -4,6 +4,7 @@ import { formatTime } from '../video/time.js';
 import { normalizeYouTubeTitle } from '../video/url.js';
 import { renderLearningCaption, setupCaptionSettings } from './captions.js';
 import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
+import { buildDictationGroups, findDictationItem } from './dictation-groups.js';
 import { createPracticeDrawer } from './drawer.js';
 import {
   applyAiReviewSuggestion, auditReviewSuggestion, buildReviewQueue, classifyReviewOutcome,
@@ -22,7 +23,7 @@ import {
 } from './notes.js';
 import { resolveViewlogActivity } from './viewlog.js';
 import {
-  clampSeekTarget, isPracticeHereAvailable, isSeekConfirmed, SEEK_CONFIRM_TIMEOUT_MS, SEEK_STEP_MS, setupSubtitleDisplay,
+  isPracticeHereAvailable, isSeekConfirmed, SEEK_CONFIRM_TIMEOUT_MS, setupSubtitleDisplay,
 } from './view-controls.js';

 /** @typedef {import('../subtitles/srt.js').Cue} Cue */
@@ -33,6 +34,7 @@ import {

 const DICTATION_YT_LEAD_PAD_MS = 300;
 const DICTATION_YT_TAIL_PAD_MS = 500;
+const WATCH_YT_CAPTION_OFFSET_MS = 500;
 const SPEED_CONFIRM_TIMEOUT_MS = 2500;

 function formatPlaybackRate(rate) {
@@ -54,6 +56,25 @@ export function cueAt(cues, currentMs) {
   return null;
 }

+function hasWholeSecondYouTubeTimestamps(cues, fileName) {
+  if (fileName !== YOUTUBE_TRANSCRIPT_LABEL || !Array.isArray(cues) || !cues.length) return false;
+  return cues.every(cue => cue.startMs % 1000 <= 1);
+}
+
+/**
+ * Compensate for whole-second floor truncation in YouTube transcript timestamps
+ * during Watch mode so captions do not jump to the next line before speech finishes.
+ */
+export function resolveWatchCaptionCue(cues, currentMs, fileName) {
+  if (currentMs === null || !Array.isArray(cues) || !cues.length) return null;
+  if (!hasWholeSecondYouTubeTimestamps(cues, fileName)) return cueAt(cues, currentMs);
+  const firstStart = cues[0].startMs;
+  const shiftedMs = currentMs >= firstStart
+    ? Math.max(firstStart, currentMs - WATCH_YT_CAPTION_OFFSET_MS)
+    : currentMs;
+  return cueAt(cues, shiftedMs);
+}
+
 export function buildExternalLookupUrls(rawQuery) {
   const text = typeof rawQuery === 'string' ? rawQuery.replace(/\s+/gu, ' ').trim() : '';
   if (!text) return null;
@@ -90,8 +111,6 @@ export function createLearningView({
   const watchSeekStatus = byId('watch-seek-status');
   const watchSeekMessage = byId('watch-seek-message');
   const watchSeekRetry = byId('watch-seek-retry');
-  const seekBackButton = byId('seek-back');
-  const seekForwardButton = byId('seek-forward');
   const bilingualButton = byId('toggle-bilingual');
   const captionVisibilityButton = byId('toggle-caption-visibility');
   const captionVisibilityLabel = byId('toggle-caption-visibility-label');
@@ -344,8 +363,10 @@ export function createLearningView({
   const speedSelects = [watchSpeedSelect, learningSpeedSelect].filter(Boolean);
   /** @type {'next' | 'finish' | null} */
   let pendingConfirmAction = null;
+  let dictationItems = [];
   let spokenCues = [];
   let spokenSet = new Set();
+  let spokenSourceSet = new Set();
   let watched = false;
   let lastPlayerState = null;
   let navigationPausePending = false;
@@ -1101,7 +1122,7 @@ export function createLearningView({
     const targetVideoId = video.videoId;
     const targetEpisodeId = episode.id;
     const targetSrtVersion = episode.srtVersion;
-    const targetCueId = targetCue.id;
+    const targetCueId = targetCue.anchorCueId ?? targetCue.id;
     const targetScope = scope;
     const token = ++noteSaveToken;
     const statusEl = isWatch ? noteQuickStatus : sidebarNoteStatus;
@@ -1552,9 +1573,9 @@ export function createLearningView({
   }

   function refreshReviewSnapshot() {
-    reviewSnapshot = cues.length
+    reviewSnapshot = dictationItems.length
       ? buildReviewQueue({
-        cues,
+        cues: dictationItems,
         dictation: dictationRecordForReview(),
         review: currentReviewState(),
         today: getTodayKey(),
@@ -1621,9 +1642,9 @@ export function createLearningView({
   }

   function currentReviewCandidateBatch() {
-    if (!cues.length) return null;
+    if (!dictationItems.length) return null;
     return collectReviewCandidateBatch({
-      cues,
+      cues: dictationItems,
       dictation: dictationRecordForReview(),
       review: currentReviewState(),
       today: getTodayKey(),
@@ -2048,7 +2069,7 @@ export function createLearningView({
   function showCaption() {
     if (currentMs !== renderedTime) {
       renderedTime = currentMs;
-      playing = currentMs === null ? null : cueAt(cues, currentMs);
+      playing = currentMs === null ? null : resolveWatchCaptionCue(cues, currentMs, video?.srt?.fileName);
     }
     const translation = episode && video?.translations?.[episode.id];
     const bilingual = subtitleDisplay.isBilingual();
@@ -2086,11 +2107,8 @@ export function createLearningView({
         watchSeekMessage.textContent = 'Chưa nhận được vị trí mới sau khi tua. Hãy thử lại.';
       }
     }
-    const canSeek = watching && canShowVideo && player.ready && player.isAd !== true && currentMs !== null;
-    seekBackButton.disabled = !canSeek;
-    seekForwardButton.disabled = !canSeek;
     practiceHereButton.disabled = !isPracticeHereAvailable({
-      mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet,
+      mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet: spokenSourceSet,
     });
     if (retellOpenButton) retellOpenButton.disabled = !watching;
     renderSavedPositionControls();
@@ -2163,7 +2181,7 @@ export function createLearningView({
     if (mode === 'dictation' && selected) dictationPositions.set(scope, selected.id);
     cuePosition.textContent = mode === 'review'
       ? (selected && reviewQueue.length ? `${reviewIndex + 1} / ${reviewQueue.length}` : '0 / 0')
-      : (selected ? `${cues.indexOf(selected) + 1} / ${cues.length}` : '');
+      : (selected ? `${dictationItems.indexOf(selected) + 1} / ${dictationItems.length}` : '');
     renderCueClock(0);
     renderEditor();
     showCaption();
@@ -2264,8 +2282,8 @@ export function createLearningView({
       replayButton.disabled = !player.ready || player.isAd === true || !hasItem;
       return;
     }
-    const index = cues.indexOf(selected);
-    const isLast = index >= 0 && index >= cues.length - 1;
+    const index = dictationItems.indexOf(selected);
+    const isLast = index >= 0 && index >= dictationItems.length - 1;
     previousButton.disabled = index <= 0;
     redoButton.disabled = !selected || !dictating;
     nextButton.disabled = index < 0;
@@ -2427,17 +2445,31 @@ export function createLearningView({
       if (!videoChanged && cancelPlayback('scope-change')) pauseForNavigation();
       cues = nextCues;
       syncRetellRangeOptions();
-      spokenCues = cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id);
-      spokenSet = new Set(spokenCues);
       renderedTime = undefined;
       playing = null;
       const saved = video?.studyProgress?.episodes?.[episode?.id];
       const resume = saved?.srtVersion === episode?.srtVersion ? saved : undefined;
       watched = !!resume?.watchedRange && resume.watchedRange === `${episode.startCueId}:${episode.endCueId}`;
       draftWrites.clear();
+      const sourceCueIds = new Set(cues.map(cue => cue.id));
+      const protectedCueIds = new Set();
+      for (const id of Object.keys(resume?.dictation ?? {})) {
+        if (sourceCueIds.has(id)) protectedCueIds.add(id);
+      }
+      for (const id of Object.keys(resume?.review?.cards ?? {})) {
+        if (sourceCueIds.has(id)) protectedCueIds.add(id);
+      }
+      dictationItems = buildDictationGroups(cues, {
+        srtVersion: episode?.srtVersion ?? 1,
+        protectedCueIds,
+        translations: episode ? video?.translations?.[episode.id] : undefined,
+      });
+      spokenSourceSet = new Set(cues.filter(cue => checkDictation(cue.text, '').expectedCount).map(cue => cue.id));
+      spokenCues = dictationItems.filter(item => checkDictation(item.text, '').expectedCount).map(item => item.id);
+      spokenSet = new Set(spokenCues);
       const restoredDictation = new Map();
       for (const [id, item] of Object.entries(resume?.dictation ?? {})) {
-        const cue = cues.find(entry => entry.id === id);
+        const cue = dictationItems.find(entry => entry.id === id);
         if (!cue || !item) continue;
         const checkedValue = item.checkedValue;
         const result = checkedValue !== undefined ? checkDictation(cue.text, checkedValue) : undefined;
@@ -2456,7 +2488,7 @@ export function createLearningView({
       dictationAttempts.set(scope, restoredDictation);
       const restoredCards = {};
       for (const [id, card] of Object.entries(resume?.review?.cards ?? {})) {
-        if (!cues.some(entry => entry.id === id) || !card) continue;
+        if (!dictationItems.some(entry => entry.id === id) || !card) continue;
         restoredCards[id] = { ...card };
       }
       const restoredDaily = {};
@@ -2470,7 +2502,7 @@ export function createLearningView({
         loadReviewQueue(false);
       } else {
         const cueId = dictationPositions.get(scope);
-        renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
+        renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
       }
     }
     if (video?.srt) {
@@ -2562,11 +2594,12 @@ export function createLearningView({
     if (!episode || !video || !cues.length) return;
     const targetCue = (mode === 'understand' ? playing : selected) ?? cues[0];
     if (!targetCue) return;
+    const sourceCueId = targetCue.anchorCueId ?? targetCue.id;
     const timeMs = mode === 'understand' && currentMs !== null ? currentMs : targetCue.startMs;
     savedPosition = {
       episodeId: episode.id,
       srtVersion: episode.srtVersion,
-      cueId: targetCue.id,
+      cueId: sourceCueId,
       timeMs,
       savedAt: Date.now(),
     };
@@ -2574,13 +2607,13 @@ export function createLearningView({
       savedPosition: {
         episodeId: episode.id,
         srtVersion: episode.srtVersion,
-        cueId: targetCue.id,
+        cueId: sourceCueId,
         timeMs,
       },
     });
     renderSavedPositionControls();
     if (savedPositionStatus) {
-      savedPositionStatus.textContent = `Đã lưu vị trí: ${episode.title} · Câu ${cues.indexOf(targetCue) + 1}.`;
+      savedPositionStatus.textContent = `Đã lưu vị trí: ${episode.title} · Câu ${cues.findIndex(c => c.id === sourceCueId) + 1}.`;
       savedPositionStatus.hidden = false;
     }
   }
@@ -2608,7 +2641,7 @@ export function createLearningView({
     }
     const seekMs = savedPosition.timeMs ?? targetCue.startMs;
     if (!player.ready || player.isAd === true || !player.seekTo(seekMs / 1000)) return;
-    renderSelected(targetCue);
+    renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
     if (savedPositionStatus) {
       savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${episode?.title ?? ''} · Câu ${cues.indexOf(targetCue) + 1}.`;
       savedPositionStatus.hidden = false;
@@ -2704,24 +2737,9 @@ export function createLearningView({
     return true;
   }

-  function seekBy(deltaMs) {
-    if (mode !== 'understand' || !canShowVideo || !player.ready || player.isAd === true || currentMs === null) return;
-    const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
-    const baseMs = seekPending && !seekTimedOut && seekTargetMs !== null ? seekTargetMs : currentMs;
-    const targetMs = clampSeekTarget(baseMs, deltaMs, durationMs);
-    if (targetMs === null) return;
-    if (!player.seekTo(targetMs / 1000)) return;
-    if (targetMs !== currentMs) {
-      armSeek(seekPending ? seekOriginMs : currentMs, targetMs, false);
-    } else if (seekPending) {
-      // A reversed seek returning to the current position must still wait for any in-flight earlier seek to settle.
-      armSeek(seekOriginMs ?? currentMs, targetMs, true);
-    }
-  }
-
   function practiceHere() {
-    if (practiceHereButton.disabled || !playing || !spokenSet.has(playing.id)) return;
-    const targetCue = playing;
+    if (practiceHereButton.disabled || !playing || !spokenSourceSet.has(playing.id)) return;
+    const targetCue = findDictationItem(dictationItems, playing.id) ?? playing;
     closeConfirm();
     clearSeekPending();
     mode = 'dictation';
@@ -2770,7 +2788,7 @@ export function createLearningView({
     if (mode !== 'prepare') player.hideCaptions();
     if (mode === 'dictation') {
       const cueId = dictationPositions.get(scope);
-      renderSelected(cues.find(cue => cue.id === cueId) ?? cues[0]);
+      renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
     } else if (mode === 'review') {
       loadReviewQueue(true);
       drawer.setOpen(true);
@@ -2784,8 +2802,6 @@ export function createLearningView({
     }
   });

-  seekBackButton.addEventListener('click', () => seekBy(-SEEK_STEP_MS));
-  seekForwardButton.addEventListener('click', () => seekBy(SEEK_STEP_MS));
   watchSeekRetry?.addEventListener('click', () => {
     if (mode !== 'understand' || !seekPending || seekTargetMs === null || !player.ready || player.isAd === true) return;
     const retryLabel = retryNoteSeekLabel;
@@ -3034,7 +3050,7 @@ export function createLearningView({
       if (reviewIndex > 0) enterReviewItem(reviewIndex - 1, true);
       return;
     }
-    selectCue(cues[cues.indexOf(selected) - 1]);
+    selectCue(dictationItems[dictationItems.indexOf(selected) - 1]);
   });
   replayButton.addEventListener('click', () => {
     closeConfirm();
@@ -3115,12 +3131,12 @@ export function createLearningView({
       return;
     }
     if (mode !== 'dictation' || !selected) return;
-    const index = cues.indexOf(selected);
-    const isLast = index >= cues.length - 1;
+    const index = dictationItems.indexOf(selected);
+    const isLast = index >= dictationItems.length - 1;
     if (isCueCompleted(selected)) {
       closeConfirm();
       if (isLast) returnToWatch(selected);
-      else selectCue(cues[index + 1]);
+      else selectCue(dictationItems[index + 1]);
       return;
     }
     openConfirm(isLast ? 'finish' : 'next');
@@ -3131,15 +3147,15 @@ export function createLearningView({
     closeConfirm();
     if (mode !== 'dictation' || !selected || !action) return;
     const skippedCue = selected;
-    const index = cues.indexOf(skippedCue);
+    const index = dictationItems.indexOf(skippedCue);
     if (spokenSet.has(skippedCue.id)) {
       updateAttempt({ skipped: true, revealed: false });
       persistDictationDelta(skippedCue.id, { skipped: true });
     }
     renderTasks();
     renderDictationControls();
-    if (action === 'finish' || index >= cues.length - 1) returnToWatch(skippedCue);
-    else selectCue(cues[index + 1]);
+    if (action === 'finish' || index >= dictationItems.length - 1) returnToWatch(skippedCue);
+    else selectCue(dictationItems[index + 1]);
   });
   confirmBox.addEventListener('keydown', event => {
     if (event.key === 'Escape' && !event.isComposing) {
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index cce5150..56c759b 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1,6 +1,7 @@
 import { createLibrary } from '../src/storage/library.js';
+import { buildDictationGroups, findDictationItem, isValidDictationKey, parseDictationGroupId } from '../src/study/dictation-groups.js';
 import { createFrameControls } from '../src/study/frame-controls.js';
-import { createLearningView } from '../src/study/learning.js';
+import { createLearningView, resolveWatchCaptionCue } from '../src/study/learning.js';
 import { clampSeekTarget, SUBTITLE_DISPLAY_KEY } from '../src/study/view-controls.js';
 import { parseSrt } from '../src/subtitles/srt.js';
 import { YOUTUBE_TRANSCRIPT_LABEL } from '../src/subtitles/youtube.js';
@@ -163,26 +164,14 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
         emitPlayer(page, { event: 'onReady' });
         emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
         equal([byId('watch-bar').hidden, byId('toggle-bilingual').getAttribute('aria-pressed')], [false, 'false']);
+        equal([byId('seek-back'), byId('seek-forward')], [null, null]);
         equal([byId('learning-caption').textContent, byId('learning-caption').querySelectorAll('.subtitle-speaker').length], ['Hello world.', 0]);

-        // Seek -5s at 2.5s clamps to 0 and locks practice-here until fresh telemetry arrives.
-        const fromBack = commands.length;
-        byId('seek-back').click();
-        equal(commands.slice(fromBack).find(c => c.func === 'seekTo')?.args, [0, true]);
-        equal(byId('practice-here').disabled, true);
-        // Stale pre-seek telemetry keeps practice-here locked.
-        emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.6, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
-        equal(byId('practice-here').disabled, true);
-        // Fresh telemetry at 2.1s (or 0.2s -> gap) updates state; move to 4.5s to verify +5s clamps to duration 6s.
+        // Native YouTube seek updates caption and practice-here target cleanly without -5s/+5s buttons.
         emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0.2, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
         equal(byId('practice-here').disabled, true); // gap before cue-1
         emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.5, duration: 6, playerState: 1, videoData: { video_id: VIDEO_A } } });
-        equal(byId('practice-here').disabled, false);
-
-        const fromForward = commands.length;
-        byId('seek-forward').click();
-        equal(commands.slice(fromForward).find(c => c.func === 'seekTo')?.args, [6, true]);
-        equal(byId('practice-here').disabled, true);
+        equal([byId('practice-here').disabled, byId('learning-caption').textContent], [false, 'Second line.']);

         // Toggle bilingual -> persists in localStorage independently of IndexedDB.
         byId('toggle-bilingual').click();
@@ -399,26 +388,35 @@ test('Đợt 2a vá: forward seek waits for destination, does not mark watched o
         currentTime, duration: 30, playerState: 1, videoData: { video_id: VIDEO_A },
       } });

-      // 1. Forward seek from 3.2s to 8.2s stays locked on stale 4.3s telemetry and unlocks on 8.2s (cue 4/4).
+      // 1. Native YouTube seek from 3.2s to 8.2s unlocks practice-here on cue 4/4, and returnToWatch seeks to cue end (9.5s) without marking watch done.
+      equal([byId('seek-back'), byId('seek-forward')], [null, null]);
       time(3.2);
-      byId('seek-forward').click();
-      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [8.2, true]);
-      equal(byId('practice-here').disabled, true);
-      time(4.3);
-      equal(byId('practice-here').disabled, true);
+      equal(byId('practice-here').disabled, false);
       time(8.2);
       equal(byId('practice-here').disabled, false);
       byId('practice-here').click();
       equal(byId('learning-position').textContent, '4 / 4');

-      // Return to watch via mode-understand and verify forward seek past episode end (9.5s) does NOT mark watch task done.
+      // Arrow keys inside dictation input are not intercepted, and Trước/Sau still step cues cleanly.
+      const draft = byId('learning-draft');
+      draft.focus();
+      draft.value = 'Destination';
+      const arrowEvent = new page.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true });
+      draft.dispatchEvent(arrowEvent);
+      equal(arrowEvent.defaultPrevented, false);
+      byId('learning-previous').click();
+      equal(byId('learning-position').textContent, '3 / 4');
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      equal(byId('learning-position').textContent, '4 / 4');
+
+      // Return to watch via mode-understand seeks to cue end (9.5s), stays locked on stale 8.4s, and does NOT mark watch task done on arrival.
       byId('mode-understand').click();
+      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [9.5, true]);
+      equal(byId('practice-here').disabled, true);
+      time(8.4);
+      equal(byId('practice-here').disabled, true);
       time(9.5);
-      time(4.6);
-      equal(byId('mode-understand').dataset.taskState, 'active');
-      byId('seek-forward').click();
-      equal(commands.filter(c => c.func === 'seekTo').at(-1).args, [9.6, true]);
-      time(9.6);
       equal(byId('mode-understand').dataset.taskState, 'active');

       // Continuous playback crossing episode end (9.2s -> 9.6s) DOES mark watch task done.
@@ -428,9 +426,9 @@ test('Đợt 2a vá: forward seek waits for destination, does not mark watched o
     });
   }));

-test('Đợt 2a vá: seek timeout offers retry without using stale position, handles second seek/scrub/video switch, and onlyIfMissing protects concurrent mode', () =>
+test('Đợt 2a vá: returnToWatch seek timeout offers retry without using stale position, handles video switch, and onlyIfMissing protects concurrent mode', () =>
   withLibrary(async (library) => {
-    const srtA = parseSrt(makeSrt(['Alpha one.', 'Alpha two.', 'Alpha three.', 'Alpha four.']));
+    const srtA = parseSrt(makeSrt(['Alpha one.', 'Alpha two.', 'Alpha three.', 'Destination.']));
     const srtB = parseSrt(makeSrt(['Beta one.', 'Beta two.']));
     await library.upsertVideo(VIDEO_A);
     await library.saveVideoSrt(VIDEO_A, srtA);
@@ -450,7 +448,7 @@ test('Đợt 2a vá: seek timeout offers retry without using stale position, han
         ready: true, isAd: false, playerState: 1, duration: 30,
         hideCaptions() {}, pause() { return true; },
         seekTo(s) { seeks.push(s); return true; },
-        playSegment() { return true; },
+        playSegment(s) { seeks.push(s); return true; },
       };
       const learning = createLearningView({
         document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {},
@@ -464,25 +462,35 @@ test('Đợt 2a vá: seek timeout offers retry without using stale position, han
       }, true);
       const byId = id => doc.getElementById(id);

-      emit(3.2);
+      emit(2.5);
       equal(byId('practice-here').disabled, false);
-      byId('seek-forward').click();
-      equal([seeks.at(-1), byId('practice-here').disabled, byId('watch-seek-status').hidden], [8.2, true, true]);
+      byId('practice-here').click();
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      // Return to watch from cue-3 (endMs = 7.5s) arms pending seek from 2.5s -> 7.5s.
+      byId('mode-understand').click();
+      equal([seeks.at(-1), byId('practice-here').disabled, byId('watch-seek-status').hidden], [7.5, true, true]);

-      // Timeout expires without iframe confirmation -> shows retry, keeps practice-here locked (does not use stale 3.2s).
+      // Timeout expires without iframe confirmation -> shows retry, keeps practice-here locked (does not use stale 2.5s).
       await new Promise(resolve => setTimeout(resolve, 65));
       equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
+      // Unconfirmed intermediate telemetry (5.0s) keeps Retry visible and practice-here locked.
+      emit(5.0);
+      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);

-      // Retry seeks to 8.2s again and hides timeout banner until confirmed.
+      // Retry seeks to 7.5s again and hides timeout banner until confirmed.
       byId('watch-seek-retry').click();
-      equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [8.2, true, true]);
+      equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [7.5, true, true]);
+      emit(7.5);
+      equal(byId('watch-seek-status').hidden, true);
       emit(8.2);
       equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);

-      // Rapid double +5s chains target (8.2 -> 13.2 -> 18.2); switching video clears pending seek timer cleanly.
-      byId('seek-forward').click();
-      byId('seek-forward').click();
-      equal(seeks.slice(-2), [13.2, 18.2]);
+      // Switching video while a seek is pending clears pending seek timer cleanly.
+      byId('practice-here').click();
+      byId('mode-understand').click();
       learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: srtB.cues }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, srtB.cues);
       await new Promise(resolve => setTimeout(resolve, 65));
       equal(byId('watch-seek-status').hidden, true);
@@ -491,115 +499,6 @@ test('Đợt 2a vá: seek timeout offers retry without using stale position, han
     }
   }));

-function withSeekHarness(callback, texts = ['First line.', 'Second line.', 'Third line.', 'Destination.']) {
-  const frame = document.createElement('iframe');
-  document.body.append(frame);
-  try {
-    const doc = frame.contentWindow.document;
-    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
-    const byId = id => doc.getElementById(id);
-    const seeks = [];
-    const player = {
-      ready: true, isAd: false, playerState: 1, duration: 30,
-      hideCaptions() {}, pause() { return true; },
-      seekTo(seconds) { seeks.push(seconds); return true; },
-      playSegment() { return true; },
-    };
-    const view = createLearningView({
-      document: doc, player, saveProgress: async () => {}, selectEpisode: async () => {}, seekTimeoutMs: 40,
-    });
-    const srt = parseSrt(makeSrt(texts));
-    const last = srt.cues.at(-1);
-    const episode = {
-      id: 'ep-1', title: 'A', startCueId: 'cue-1', endCueId: last.id,
-      startMs: 2000, endMs: last.endMs, srtVersion: 1,
-    };
-    view.setContext({
-      videoId: VIDEO_A, srt: { version: 1, cues: srt.cues }, episodes: [episode],
-      studyProgress: { mode: 'understand', episodes: {} },
-    }, episode, srt.cues);
-    const time = currentTime => view.observe({
-      type: 'telemetry', currentTime, duration: 30, playerState: 1, videoId: VIDEO_A, isAd: false,
-    }, true);
-    return Promise.resolve().then(() => callback({ byId, seeks, time })).finally(() => frame.remove());
-  } catch (error) {
-    frame.remove();
-    throw error;
-  }
-}
-
-test('Đợt 2a vá 2: reversing a pending seek (+5s then -5s) stays locked on stale 3.2s and earlier 8.2s until return to 3.2s', () =>
-  withSeekHarness(({ byId, seeks, time }) => {
-    time(3.2);
-    byId('seek-forward').click();
-    byId('seek-back').click();
-    equal(seeks, [8.2, 3.2]);
-    // Stale 3.2s before first seek lands stays locked.
-    time(3.2);
-    equal(byId('practice-here').disabled, true);
-    // Earlier 8.2s response stays locked.
-    time(8.2);
-    equal(byId('practice-here').disabled, true);
-    // Confirmed return to 3.2s unlocks and opens cue 1 / 4.
-    time(3.2);
-    equal(byId('practice-here').disabled, false);
-    byId('practice-here').click();
-    equal(byId('learning-position').textContent, '1 / 4');
-  }));
-
-test('Đợt 2a vá 2: unconfirmed movement after timeout keeps Retry visible and practice-here locked until destination confirms', () =>
-  withSeekHarness(async ({ byId, seeks, time }) => {
-    time(3.2);
-    byId('seek-forward').click();
-    equal(seeks, [8.2]);
-    await new Promise(resolve => setTimeout(resolve, 65));
-    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
-    // Unconfirmed 6.1s sample after timeout keeps Retry visible and practice-here locked.
-    time(6.1);
-    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
-    byId('watch-seek-retry').click();
-    equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [8.2, true, true]);
-    time(8.2);
-    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);
-  }));
-
-test('Đợt 2a vá 2: double forward seek (+5s twice) ignores intermediate 8.2s and allows continuous play completion', () =>
-  withSeekHarness(({ byId, seeks, time }) => {
-    time(3.2);
-    byId('seek-forward').click();
-    byId('seek-forward').click();
-    equal(seeks, [8.2, 13.2]);
-    time(4.3);
-    equal(byId('practice-here').disabled, true);
-    time(8.2);
-    equal(byId('practice-here').disabled, true);
-    time(13.2);
-    equal([byId('practice-here').disabled, byId('mode-understand').dataset.taskState], [false, 'active']);
-    time(13.6);
-    equal(byId('mode-understand').dataset.taskState, 'done');
-  }, ['First line.', 'Second line.', 'Third line.', 'Intermediate.', 'Fifth line.', 'Final destination.']));
-
-test('Đợt 2a vá 3: retry recovers on final target (3.3s) after coalesced +5s/-5s while still rejecting late 8.2s', () =>
-  withSeekHarness(async ({ byId, seeks, time }) => {
-    time(3.2);
-    byId('seek-forward').click();
-    byId('seek-back').click();
-    equal(seeks, [8.2, 3.2]);
-    // Player coalesces and only reports 3.2s, then times out.
-    time(3.2);
-    await new Promise(resolve => setTimeout(resolve, 65));
-    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
-    // Retry re-sends 3.2s; late 8.2s from earlier seek still stays locked; 3.3s confirms and unlocks.
-    byId('watch-seek-retry').click();
-    equal([seeks.at(-1), byId('watch-seek-status').hidden, byId('practice-here').disabled], [3.2, true, true]);
-    time(8.2);
-    equal(byId('practice-here').disabled, true);
-    time(3.3);
-    equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [true, false]);
-    byId('practice-here').click();
-    equal(byId('learning-position').textContent, '1 / 4');
-  }));
-
 test('Fix 01: Nghe chép phụ đề YouTube ước tính nới đệm -300ms/+500ms, chặn biên, giữ đồng hồ/đáp án/nháp, không ảnh hưởng Ôn tập hay nguồn khác', () => {
   function runDictationHarness({ fileName, mode = 'dictation', duration = 30, cueRanges, initialPlayerState = 2 }, callback) {
     const frame = document.createElement('iframe');
@@ -1351,31 +1250,30 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       const caption = byId('learning-caption');
       const captionToggle = byId('toggle-caption-visibility');

-      // 1 & 2. Hidden controls must not block pointer events (elementFromPoint passes through to player/iframe).
-      equal([dock.dataset.available, dock.dataset.open], ['true', 'false']);
-      equal(page.getComputedStyle(actions).pointerEvents, 'none');
-      equal(page.getComputedStyle(fsBtn).pointerEvents, 'none');
+      // 1 & 2. Fullscreen icon button is immediately visible and directly clickable in normal window, clear of YouTube gear.
+      equal([dock.dataset.available, dock.dataset.hasActions, dock.dataset.open, handle.hidden], ['true', 'false', 'false', true]);
+      equal(page.getComputedStyle(fsBtn).pointerEvents, 'auto');
       const playerHeightHidden = player.getBoundingClientRect().height;
-      const hiddenFsRect = fsBtn.getBoundingClientRect();
-      const hitWhenHidden = doc.elementFromPoint(hiddenFsRect.left + hiddenFsRect.width / 2, hiddenFsRect.top + hiddenFsRect.height / 2);
-      expect(!actions.contains(hitWhenHidden), `Hidden fullscreen button must not intercept pointer: got #${hitWhenHidden?.id}`);
-
-      // Faint edge handle sits in outer top border of .video-card in normal mode, completely outside YouTube top-right gear.
-      const handleRect = handle.getBoundingClientRect();
+      const fsRectNormal = fsBtn.getBoundingClientRect();
+      const hitFsNormal = doc.elementFromPoint(fsRectNormal.left + fsRectNormal.width / 2, fsRectNormal.top + fsRectNormal.height / 2);
+      expect(fsBtn.contains(hitFsNormal), `Fullscreen button must be directly clickable in normal mode: got #${hitFsNormal?.id}`);
       const playerRect = player.getBoundingClientRect();
-      expect(handleRect.bottom <= playerRect.top + 2, `Idle handle should stay in outer border: handle.bottom=${handleRect.bottom}, player.top=${playerRect.top}`);
-      expect(handleRect.right < playerRect.right - 100, `Idle handle must stay away from top-right gear: handle.right=${handleRect.right}, player.right=${playerRect.right}`);
+      expect(fsRectNormal.right < playerRect.right - 200,
+        `Fullscreen button must stay clear of YouTube top-right gear at 1366px: fs.right=${fsRectNormal.right}, player.right=${playerRect.right}`);
+      expect(fsRectNormal.bottom < playerRect.bottom - 100,
+        `Fullscreen button must stay clear of YouTube bottom-right menu: fs.bottom=${fsRectNormal.bottom}, player.bottom=${playerRect.bottom}`);

-      // Hovering dock reveals controls smoothly without changing player height, and stays clear of YouTube gear/menu.
+      // Entering fullscreen reveals handle for Study Options while keeping exit-fullscreen icon directly clickable; hidden Study Options does not block pointer.
+      fsBtn.click();
+      equal([doc.fullscreenElement === workspace, dock.dataset.hasActions, dock.dataset.open, handle.hidden], [true, 'true', 'false', false]);
+      equal(page.getComputedStyle(actions).pointerEvents, 'none');
+      const hiddenActionsRect = actions.getBoundingClientRect();
+      const hitHiddenActions = doc.elementFromPoint(hiddenActionsRect.left + hiddenActionsRect.width / 2, hiddenActionsRect.top + hiddenActionsRect.height / 2);
+      expect(!actions.contains(hitHiddenActions), `Hidden Study Options actions must not intercept pointer: got #${hitHiddenActions?.id}`);
       dock.dispatchEvent(new page.PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false }));
-      equal(dock.dataset.open, 'true');
-      equal(page.getComputedStyle(actions).pointerEvents, 'auto');
-      equal(Math.round(player.getBoundingClientRect().height), Math.round(playerHeightHidden));
-      const openActionsRect = actions.getBoundingClientRect();
-      expect(openActionsRect.right < playerRect.right - 200,
-        `Revealed actions must stay clear of YouTube top-right gear at 1366px: actions.right=${openActionsRect.right}, player.right=${playerRect.right}`);
-      expect(openActionsRect.bottom < playerRect.bottom - 100,
-        `Revealed actions must stay clear of YouTube bottom-right menu: actions.bottom=${openActionsRect.bottom}, player.bottom=${playerRect.bottom}`);
+      equal([dock.dataset.open, page.getComputedStyle(actions).pointerEvents], ['true', 'auto']);
+      fsBtn.click();
+      equal([doc.fullscreenElement, Math.round(player.getBoundingClientRect().height)], [null, Math.round(playerHeightHidden)]);

       // Short English caption shrinks tightly to content and does not block clicks anywhere.
       emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 3.0, playerState: 1, videoData: { video_id: VIDEO_A } } });
@@ -1441,9 +1339,9 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
           expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
             `Horizontal overflow at ${width}x${height}: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);
           const pRect = player.getBoundingClientRect();
-          const aRect = actions.getBoundingClientRect();
-          expect(aRect.right < pRect.right - 56,
-            `Actions must stay clear of right gear at ${width}x${height}: actions.right=${aRect.right}, player.right=${pRect.right}`);
+          const fRect = fsBtn.getBoundingClientRect();
+          expect(fRect.width >= 32 && fRect.right < pRect.right - 56,
+            `Fullscreen button must be visible and clear of right gear at ${width}x${height}: fs.right=${fRect.right}, player.right=${pRect.right}`);
           expect(Math.abs(center(caption.getBoundingClientRect()) - center(pRect)) <= 1,
             `Caption must be centered at ${width}x${height}`);
           if (width === 360) {
@@ -1516,3 +1414,214 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       equal([captionToggle.getAttribute('aria-label'), dock.dataset.open], ['Ẩn chữ phụ đề Elis', 'false']);
     }, { width: 1366, height: 768 });
   }));
+
+test('2a.2 Xem hiểu: bù mốc làm tròn giây bản chép lời YouTube để không đổi câu sớm, giữ sạch khoảng nghỉ và giữ nguyên nguồn SRT chính xác', () => {
+  const ytAdjacent = [
+    { id: 'cue-1', startMs: 10000, endMs: 14000, text: "Today I'm very happy." },
+    { id: 'cue-2', startMs: 14000, endMs: 18000, text: 'Let us keep going.' },
+    { id: 'cue-3', startMs: 22000, endMs: 25000, text: 'After a silence gap.' },
+  ];
+  equal(resolveWatchCaptionCue(ytAdjacent, 10000, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
+  equal(resolveWatchCaptionCue(ytAdjacent, 14000, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
+  equal(resolveWatchCaptionCue(ytAdjacent, 14450, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-1');
+  equal(resolveWatchCaptionCue(ytAdjacent, 14500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
+  equal(resolveWatchCaptionCue(ytAdjacent, 18450, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
+  equal(resolveWatchCaptionCue(ytAdjacent, 18500, YOUTUBE_TRANSCRIPT_LABEL), null);
+  equal(resolveWatchCaptionCue(ytAdjacent, 21900, YOUTUBE_TRANSCRIPT_LABEL), null);
+  equal(resolveWatchCaptionCue(ytAdjacent, 22500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-3');
+
+  // Non-YouTube SRT and sub-second YouTube transcripts keep exact cueAt boundaries.
+  equal(resolveWatchCaptionCue(ytAdjacent, 14000, 'manual.srt')?.id, 'cue-2');
+  const preciseYt = [
+    { id: 'cue-1', startMs: 10250, endMs: 14120, text: 'Precise one.' },
+    { id: 'cue-2', startMs: 14120, endMs: 18000, text: 'Precise two.' },
+  ];
+  equal(resolveWatchCaptionCue(preciseYt, 14120, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
+
+  // Same-second collision (+1ms from buildTranscriptSrt) still recognized as whole-second YouTube transcript.
+  const sameSecond = [
+    { id: 'cue-1', startMs: 1000, endMs: 3000, text: 'First.' },
+    { id: 'cue-2', startMs: 1001, endMs: 3000, text: 'Second.' },
+    { id: 'cue-3', startMs: 3000, endMs: 6000, text: 'Third.' },
+  ];
+  equal(resolveWatchCaptionCue(sameSecond, 3200, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-2');
+  equal(resolveWatchCaptionCue(sameSecond, 3500, YOUTUBE_TRANSCRIPT_LABEL)?.id, 'cue-3');
+});
+
+test('Fix 02 logic: ghép câu dở cùng lượt nói, tách khi đổi vai/dấu kết/nghỉ/quá dài/nghi ngờ, giữ từ lặp và bảo vệ cue cũ', () => {
+  const cue = (id, startMs, endMs, text) => ({ id, index: Number(id.split('-')[1]), startMs, endMs, text });
+
+  // 1. Merge incomplete 3-cue conditional & 2-cue clause, keep repeated word verbatim, separate complete sentences & Q&A.
+  const mixed = [
+    cue('cue-1', 1000, 3000, 'If I had known'),
+    cue('cue-2', 3000, 5000, 'you were coming'),
+    cue('cue-3', 5000, 7200, 'I would have waited for you.'),
+    cue('cue-4', 7200, 9000, "I don't know"),
+    cue('cue-5', 9000, 11000, 'what to say.'),
+    cue('cue-6', 11000, 13000, 'Are you ready?'),
+    cue('cue-7', 13000, 15000, "Yes, let's go."),
+    cue('cue-8', 15000, 17000, 'And if I did have'),
+    cue('cue-9', 17000, 19000, 'have something to tell.'),
+  ];
+  const groups = buildDictationGroups(mixed, { srtVersion: 2 });
+  equal(groups.map(g => [g.id, g.cueIds, g.startMs, g.endMs, g.text]), [
+    ['grp:v2:cue-1+cue-2+cue-3', ['cue-1', 'cue-2', 'cue-3'], 1000, 7200, 'If I had known you were coming I would have waited for you.'],
+    ['grp:v2:cue-4+cue-5', ['cue-4', 'cue-5'], 7200, 11000, "I don't know what to say."],
+    ['cue-6', ['cue-6'], 11000, 13000, 'Are you ready?'],
+    ['cue-7', ['cue-7'], 13000, 15000, "Yes, let's go."],
+    ['grp:v2:cue-8+cue-9', ['cue-8', 'cue-9'], 15000, 19000, 'And if I did have have something to tell.'],
+  ]);
+  // Lookup maps both group ID and any member cue ID back to its group.
+  equal(findDictationItem(groups, 'cue-2')?.id, 'grp:v2:cue-1+cue-2+cue-3');
+  equal(findDictationItem(groups, 'grp:v2:cue-4+cue-5')?.anchorCueId, 'cue-4');
+
+  // 2. Must-split samples: speaker markers, translation speaker change, silence gap > 600ms, sound-only, long cues, unpunctuated long auto-caption.
+  const mustSplit = [
+    cue('cue-1', 1000, 3000, 'Anais: Wait a second'),
+    cue('cue-2', 3000, 5000, 'Darwin: what happened'),
+    cue('cue-3', 5000, 7000, '- Hold on'),
+    cue('cue-4', 7000, 9000, '- no way'),
+    cue('cue-5', 9000, 11000, "I don't know"),
+    cue('cue-6', 12000, 14000, 'what to say.'), // 1000ms silence gap -> split
+    cue('cue-7', 14000, 16000, '[Music]'),
+    cue('cue-8', 16000, 18000, 'and then we walked away'),
+    cue('cue-9', 18000, 27000, 'these guys are fully grown adults and they drive cars around town every single morning'),
+    cue('cue-10', 27000, 29000, 'while everyone watches from home'),
+  ];
+  const splitGroups = buildDictationGroups(mustSplit, { srtVersion: 1 });
+  equal(splitGroups.every(g => !g.isGroup), true);
+
+  // Translation speaker change prevents merging even when English lines lack labels.
+  const twoSpeakers = [
+    cue('cue-1', 1000, 3000, "I don't know"),
+    cue('cue-2', 3000, 5000, 'what to say.'),
+  ];
+  const speakerSplit = buildDictationGroups(twoSpeakers, {
+    srtVersion: 1,
+    translations: { lines: { 'cue-1': { vi: '**Anais**: Em không biết' }, 'cue-2': { vi: '**Darwin**: nói gì nữa.' } } },
+  });
+  equal(speakerSplit.map(g => g.id), ['cue-1', 'cue-2']);
+
+  // 3. Legacy protected cues stay ungrouped so old drafts and review cards keep original single-cue scope.
+  const protectedGroups = buildDictationGroups(mixed.slice(0, 5), { srtVersion: 2, protectedCueIds: ['cue-2'] });
+  equal(protectedGroups.map(g => g.id), ['cue-1', 'cue-2', 'cue-3', 'grp:v2:cue-4+cue-5']);
+
+  // 4. Key parser & validator accept valid consecutive group keys and reject bad versions/gaps/duplicates.
+  equal(parseDictationGroupId('grp:v2:cue-1+cue-2'), { srtVersion: 2, cueIds: ['cue-1', 'cue-2'] });
+  equal(parseDictationGroupId('grp:v2:cue-1'), null);
+  equal(parseDictationGroupId('grp:v2:cue-1+cue-1'), null);
+  equal(isValidDictationKey('grp:v2:cue-1+cue-2+cue-3', mixed, 2), true);
+  equal(isValidDictationKey('grp:v1:cue-1+cue-2+cue-3', mixed, 2), false);
+  equal(isValidDictationKey('grp:v2:cue-1+cue-3', mixed, 2), false);
+});
+
+test('Fix 02 tích hợp 2a.3 + 2b.1 + 2b.2: phát trọn đoạn, Enter/💡/👁 chấm đúng, Sau nhảy qua nhóm, lưu tách khóa, ôn tập & bảo toàn dữ liệu cũ', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    const srt = parseSrt([
+      '1\n00:00:02,000 --> 00:00:04,000\nIf I had known',
+      '2\n00:00:04,000 --> 00:00:06,000\nyou were coming',
+      '3\n00:00:06,000 --> 00:00:08,000\nI would have waited for you.',
+      '4\n00:00:08,000 --> 00:00:10,000\nNext standalone sentence.',
+    ].join('\n\n'));
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, srt, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
+    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tập Fix 02', startCueId: 'cue-1', endCueId: 'cue-4' });
+    const epA = savedA.activeEpisodeId;
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId: epA, srtVersion: 1, cueId: 'cue-1' });
+
+    // Video B has legacy single-cue dictation progress + review card on cue-2 -> must stay ungrouped!
+    await library.upsertVideo(VIDEO_B);
+    await library.saveVideoSrt(VIDEO_B, srt);
+    const savedB = await library.saveEpisode(VIDEO_B, { title: 'Tập Legacy', startCueId: 'cue-1', endCueId: 'cue-4' });
+    const epB = savedB.activeEpisodeId;
+    await library.saveStudyProgress(VIDEO_B, {
+      mode: 'dictation',
+      episodeId: epB,
+      srtVersion: 1,
+      dictationCueId: 'cue-2',
+      dictationAttempt: {
+        cueId: 'cue-2',
+        value: 'you were',
+        checkedValue: 'you were',
+        incrementAttempt: true,
+        firstResult: { expectedWords: 3, matchedWords: 2, wrongWords: 0, missingWords: 1, extraWords: 0, punctuationErrors: 0, complete: false },
+        lastResult: { expectedWords: 3, matchedWords: 2, wrongWords: 0, missingWords: 1, extraWords: 0, punctuationErrors: 0, complete: false },
+      },
+      reviewUpdate: { cueId: 'cue-2', starred: true },
+    });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      // Watch at 5.0s -> inside cue-2 (middle of group 1..3), click Luyện đoạn này -> opens merged group (1 / 2)!
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 5.0, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
+      const beforePractice = commands.length;
+      byId('practice-here').click();
+      equal(byId('learning-position').textContent, '1 / 2');
+      // Replay range spans cue-1..cue-3 (2.0s..8.0s) with Fix 01 padding -> 2.0s (clamped to ep start) .. 8.5s.
+      equal(commands.slice(beforePractice).find(c => c.func === 'seekTo')?.args, [2, true]);
+
+      // 2b.1 hint (💡) and Enter grading work on full merged sentence, persisting under distinct group key.
+      const draft = byId('learning-draft');
+      draft.value = 'If I had known you were';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      byId('dictation-hint-letter').click();
+      expect(byId('dictation-hint-output').textContent.includes('c_____'), `Expected letter hint for "coming", got ${byId('dictation-hint-output').textContent}`);
+      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      equal(byId('dictation-feedback').hidden, false);
+
+      // Complete the merged sentence -> Sau jumps directly to cue-4 (position 2 / 2)!
+      draft.value = 'If I had known you were coming I would have waited for you.';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      byId('learning-next').click();
+      equal(byId('learning-position').textContent, '2 / 2');
+
+      // 2b.2 review queue includes the missed/hinted merged group and plays its full range.
+      byId('mode-review').click();
+      equal(byId('learning-position').textContent, '1 / 1');
+      const beforeRev = commands.length;
+      byId('learning-replay').click();
+      equal(commands.slice(beforeRev).find(c => c.func === 'seekTo')?.args, [2, true]);
+      byId('review-ready-input').click();
+      draft.value = 'If I had known you were coming I would have waited for you.';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      await waitFor(doc, () => !byId('review-outcome-status').hidden);
+      expect(!byId('review-outcome-status').hidden, 'Review outcome must appear for merged group');
+    });
+
+    // Verify stored progress uses distinct group key (never shared with single-cue 'cue-1'), and source cues/IDs are untouched.
+    const storedA = await library.getVideo(VIDEO_A);
+    equal(storedA.srt.cues.map(c => c.id), ['cue-1', 'cue-2', 'cue-3', 'cue-4']);
+    const epData = storedA.studyProgress.episodes[epA];
+    const groupKey = 'grp:v1:cue-1+cue-2+cue-3';
+    expect(Boolean(epData.dictation[groupKey]), 'Merged group progress must persist under grp:v1:cue-1+cue-2+cue-3');
+    equal(epData.dictation['cue-1'], undefined);
+    expect(Boolean(epData.review?.cards?.[groupKey]?.nextDueDay), 'Merged group review card must be scheduled under group key');
+
+    // Reopen VIDEO_B (legacy single-cue progress on cue-2): must stay ungrouped (4 items) and preserve legacy draft + single-cue review!
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('learning-modes').hidden && byId('player-embed').firstElementChild);
+      byId('library-toggle').click();
+      const btnB = [...byId('video-library').querySelectorAll('button')].find(b => b.textContent.includes(VIDEO_B));
+      btnB.click();
+      await waitFor(doc, () => byId('video-id').textContent === VIDEO_B && !byId('learning-drawer').hidden);
+      if (byId('learning-sidebar').hidden) byId('learning-drawer-toggle').click();
+      equal([byId('learning-position').textContent, byId('learning-draft').value], ['2 / 4', 'you were']);
+      byId('mode-review').click();
+      equal(byId('learning-position').textContent, '1 / 1');
+      byId('review-ready-input').click();
+      const draft = byId('learning-draft');
+      draft.value = 'you were coming';
+      draft.dispatchEvent(new page.Event('input', { bubbles: true }));
+      draft.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
+      await waitFor(doc, () => !byId('review-outcome-status').hidden);
+      expect(byId('review-outcome-status').textContent.includes('3 ngày') || byId('review-outcome-status').textContent.includes('Đạt'),
+        `Legacy single-cue review must still grade against original cue-2 text: got "${byId('review-outcome-status').textContent}"`);
+    });
+  }));
diff --git a/tests/m2b4_cases.js b/tests/m2b4_cases.js
index 99ca7b2..67c5085 100644
--- a/tests/m2b4_cases.js
+++ b/tests/m2b4_cases.js
@@ -185,10 +185,11 @@ test('Đợt 2b.4 ghi dấu một chạm & chống lộ đáp án: Xem hiểu (p
       time(2.5, 1, { isAdPlaying: true });
       equal(byId('note-quick-save').disabled, true);
       time(2.5, 1, { isAdPlaying: false });
-      byId('seek-forward').click();
+      // Return to watch from dictation cue-1 (endMs = 3.5s) arms pending seek -> disables quick-save until confirmed.
+      byId('mode-dictation').click();
+      byId('mode-understand').click();
       equal(byId('note-quick-save').disabled, true);
-      time(2.5, 1); // settle back on cue-1 (7.5s not reached, clear by emitting 7.5 then 2.5)
-      time(7.5, 1);
+      time(3.5, 1);
       time(2.5, 1);
       equal(byId('note-quick-save').disabled, false);

```
