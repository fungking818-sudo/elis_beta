Hãy review trọn gói triển khai **Đợt 2a (2a.1 → 2a.4)** trên nền `d9e911a` dưới đây và **trả lời ngắn gọn ngay trong chat (KHÔNG tạo artifact)**.
Nếu còn lỗi chặn, ghi mỗi lỗi 1 dòng theo mẫu: `vị trí · tác động · cách kiểm tra`. Nếu 0 lỗi chặn, xác nhận chốt để người dùng duyệt push.

# Elis — Gói review: Triển khai Đợt 2a.1 → 2a.4 (nền `d9e911a`)

**Trạng thái:** Đang chờ review Claude (đã commit local, chưa push). Không thêm quyền manifest, giữ nguyên prompt dịch, schema, Character Registry, Patch Mode và dữ liệu cũ. Chưa triển khai 2b, 2c hay đề xuất mục 9.4.

## 1. Tóm tắt thay đổi theo phạm vi (mục 4 phần 2a, 9.1, 9.5)
- **2a.1 — Tạo tập mặc định độc lập với độ dài prompt:**
  - `src/storage/library.js`: thêm `onlyIfNoEpisodes` kiểm tra `video.episodes.length > 0` ngay trong giao dịch `saveEpisode`.
  - `src/study.js`: gỡ giới hạn độ dài prompt trong `saveDefaultYouTubeEpisode`, gọi cả khi mở lại video đã có SRT nhưng chưa có tập (`loadLibrary`); khi tạo tập mới mà chưa có `studyProgress` thì lưu `{ mode: 'understand' }`.
- **2a.2 — Engsub mặc định, Song ngữ, tua ±5s, link BBC, ẩn Tự dịch & Shadowing:**
  - `src/study/view-controls.js` (mới): tách `SUBTITLE_DISPLAY_KEY`, `clampSeekTarget`, `isPracticeHereAvailable`, `setupSubtitleDisplay` (lưu kiểu phụ đề tách khỏi `studyProgress`).
  - `src/study/captions.js`: hỗ trợ `language: 'bilingual'` (`.caption-en` trên, `.caption-vi` dưới, giữ màu tên nhân vật và không bịa tên khi thiếu bằng chứng; thiếu bản Việt vẫn hiện Anh).
  - `public/study.html` & `public/study.css`: thêm `#watch-bar` sát dưới `#player` (`-5s`, `+5s`, nút icon `#toggle-bilingual`, `#practice-here`), thêm `#link-bbc-ipa`, ẩn `#mode-translate` và `#mode-shadowing`.
  - `src/study/learning.js`: chuẩn hóa mode `translate` cũ về `understand` không xóa `drafts`.
- **2a.3 — Tách `Luyện đoạn này` khỏi `Tiếp tục`:**
  - `src/study/drawer.js`: xuất thêm `setOpen` và `isOpen`.
  - `src/study/learning.js`: `practiceHere()` chốt câu đang phát (`playing`), tự mở bảng, ẩn phụ đề Elis và link tra, phát 1 lượt rồi dừng qua `SegmentPlayback`; `returnToWatch()` tiếp tục phát từ `endMs` của câu vừa luyện; `#mode-dictation` (Tiếp tục) lấy câu đã lưu; khóa `#practice-here` khi quảng cáo, đang chờ telemetry sau tua (`seekPending`), ngoài tập hoặc câu không có lời thoại; khi `videoChanged` ở `setContext` chỉ hủy playback cũ mà không gọi `pauseForNavigation()` lên video mới.
- **2a.4 — Thanh `Trước / Làm lại / Sau (Kết thúc)` + xác nhận `Are you sure?` + đồng bộ toàn màn hình:**
  - Bỏ `#dictation-skip`; tách `#learning-replay` (nghe lại giữ nguyên chữ đã gõ) khỏi `#learning-redo` (`Làm lại` xóa duy nhất câu hiện tại và ẩn đáp án/link tra, giữ nguyên câu khác, bản dịch và hồ sơ nhân vật).
  - Câu cuối `#learning-next` đổi nhãn `Kết thúc` (`data-action="finish"`); bấm `Sau` hoặc `Kết thúc` khi câu chưa xong hiện `#dictation-confirm` (`Are you sure?` + `Yes` / `No`, `Escape` hủy xác nhận mà không thoát toàn màn hình); `Yes` ghi `skipped: true` riêng với câu đúng.
  - `#watch-bar` đặt ngay dưới `#player` trong `.video-card`, đồng bộ cùng DOM ở cửa sổ thường và `#study-workspace:fullscreen`.

## 2. Thống kê & Diff cốt lõi để review độc lập

```text
 public/study.css         |  86 +++++++++++-
 public/study.html        |  56 ++++++--
 scripts/test_m0.py       |   2 +-
 src/storage/library.js   |   5 +-
 src/study.js             |  41 +++---
 src/study/captions.js    |  17 ++-
 src/study/drawer.js      |   2 +-
 src/study/learning.js    | 360 +++++++++++++++++++++++++++++++++++--------------
 src/study/view-controls.js (mới, 89 dòng)
 tests/m1_cases.js        |  21 +--
 tests/m1_dot2_cases.js   | 270 ++++++++++++++++++++-----------------
 tests/m2a_cases.js       (mới, 336 dòng)
```

### Diff `src/storage/library.js`, `src/study.js`, `src/study/captions.js`, `src/study/drawer.js`
```diff
--- a/src/storage/library.js
+++ b/src/storage/library.js
@@ -384,13 +384,14 @@ export function createLibrary({ indexedDB = globalThis.indexedDB, dbName = 'elis
-  function saveEpisode(videoId, input, { onlyIfNoCurrentEpisode = false, isCurrent } = {}) {
+  function saveEpisode(videoId, input, { onlyIfNoCurrentEpisode = false, onlyIfNoEpisodes = false, isCurrent } = {}) {
     return changeSavedVideo(videoId, (video) => {
       if (isCurrent?.() === false) return;
       const srt = video.srt;
       if (!srt) throw new Error('Nạp phụ đề SRT tiếng Anh trước khi chọn tập.');
+      if (onlyIfNoEpisodes && video.episodes.length > 0) return;
       if (onlyIfNoCurrentEpisode && video.episodes.some(({ id, srtVersion }) =>
         id === video.activeEpisodeId && srtVersion === srt.version)) return;

--- a/src/study.js
+++ b/src/study.js
@@ -1107,11 +1107,21 @@ async function loadLibrary(request, id) {
-    const video = id ? await upsertVideo(`https://www.youtube.com/watch?v=${id}`).catch((error) => {
+    let video = id ? await upsertVideo(`https://www.youtube.com/watch?v=${id}`).catch((error) => {
       openError = error instanceof Error ? error.message : 'Không thể lưu video. Hãy thử lại.';
       return null;
     }) : null;
     if (request !== openRequest) return;
+    if (video?.srt && video.episodes.length === 0 && requestedVideoId === video.videoId) {
+      const isCurrent = () => request === openRequest && requestedVideoId === video.videoId;
+      try {
+        video = await saveDefaultYouTubeEpisode(video, isCurrent);
+      } catch (error) {
+        if (isCurrent()) showInlineError('episode-error', error instanceof Error ? error.message : 'Chưa thể tạo tập mặc định.');
+        video = await getVideo(video.videoId).catch(() => null) ?? video;
+      }
+      if (request !== openRequest) return;
+    }
@@ -1168,27 +1178,16 @@ async function saveDefaultYouTubeEpisode(video, isCurrent) {
-function saveDefaultYouTubeEpisode(video, isCurrent) {
+async function saveDefaultYouTubeEpisode(video, isCurrent) {
   const { srt } = video;
-  const active = activeEpisode(video);
-  if (!srt || srt.fileName !== YOUTUBE_TRANSCRIPT_LABEL || active?.srtVersion === srt.version) return video;
+  if (!srt?.cues.length || video.episodes.length > 0) return video;
   const { cues } = srt;
-  // (removed prompt char limit check)
-  return saveEpisode(video.videoId, {
+  const saved = await saveEpisode(video.videoId, {
     title: FULL_VIDEO_EPISODE_TITLE, startCueId: cues[0].id, endCueId: cues[cues.length - 1].id,
     srtVersion: srt.version,
-  }, { onlyIfNoCurrentEpisode: true, isCurrent });
+  }, { onlyIfNoEpisodes: true, isCurrent });
+  if (!isCurrent() || saved.episodes.length === 0 || saved.studyProgress) return saved;
+  return saveStudyProgress(video.videoId, { mode: 'understand' }, { isCurrent });
 }

--- a/src/study/captions.js
+++ b/src/study/captions.js
@@ -98,6 +98,21 @@ export function renderLearningCaption(target, { language, text, vi = '', registr
 export function renderLearningCaption(target, { language, text, vi = '', registry = {}, colorNames = true }) {
   target.replaceChildren();
+  if (language === 'bilingual') {
+    if (text.trim()) {
+      const englishLine = target.ownerDocument.createElement('span');
+      englishLine.className = 'caption-line caption-en';
+      renderLearningCaption(englishLine, { language: 'en', text, vi, registry, colorNames });
+      target.append(englishLine);
+    }
+    if (vi.trim()) {
+      const vietnameseLine = target.ownerDocument.createElement('span');
+      vietnameseLine.className = 'caption-line caption-vi';
+      appendSubtitle(vietnameseLine, vi, registry, colorNames, false);
+      target.append(vietnameseLine);
+    }
+    return;
+  }

--- a/src/study/drawer.js
+++ b/src/study/drawer.js
-  return { setAvailable };
+  return { setAvailable, setOpen, isOpen: () => !panel.hidden };
```

### Logic cốt lõi mới trong `src/study/view-controls.js` và `src/study/learning.js`
- `view-controls.js`: `clampSeekTarget(currentMs, deltaMs, durationMs)` kẹp `[0, durationMs]`; `isPracticeHereAvailable(...)` yêu cầu `mode === 'understand' && cues.length > 0 && canShowVideo && isAd !== true && !seekPending && playing && spokenSet.has(playing.id)`; `setupSubtitleDisplay` lưu `'en' | 'bilingual'` vào `localStorage['elis:subtitle-display:1']`.
- `learning.js`:
  - `setContext`: chuẩn hóa `translate -> understand`; nếu `videoChanged` thì `cancelPlayback('video-change')`, đặt `navigationPausePending = false`, `clearSeekPending()`, không gọi `pauseForNavigation()`; nếu `cues` chuyển từ `0 -> >0` khi `mode === 'prepare'` và `studyProgress.mode === 'understand'` thì vào thẳng `understand`.
  - `practiceHere()`: lấy `playing`, gọi `renderSelected(targetCue)`, `renderMode()`, `drawer.setOpen(true)`, `startPractice()`, `input.focus()`, `persist({ mode: 'dictation', dictationCueId: targetCue.id })`.
  - `returnToWatch(resumeCue)`: chuyển về `understand`, `cancelPlayback('mode-change')`, gọi `player.playSegment(Math.min(resumeCue.endMs, durationMs) / 1000)` và đặt `seekPending` chờ telemetry mới.
  - `observe`: khi `seekPending`, chỉ mở khóa khi `sampleMs` gần `seekTargetMs` hoặc đã dịch về phía `seekTargetMs` (tránh telemetry cũ trước tua mở khóa sớm).
  - `redoButton`: xóa `dictationAttempts.get(scope).delete(cueId)` và gửi `persistDictationAttempt(cueId, { value: '', skipped: false })` để `library.js` xóa riêng entry của câu hiện tại.
  - `nextButton` / `confirmBox`: kiểm tra `isCueCompleted(selected)`; chưa xong mở `#dictation-confirm` (`Are you sure?` + `Yes` / `No`, focus `No`, `Escape` gọi `event.preventDefault()` để không thoát fullscreen).

## 3. Kết quả kiểm thử & Phần chưa xác minh
- **Build bản cuối (`python scripts/build.py`):** Exit `0` (`Built and validated 38 files in C:\Elis_Beta\dist`, `0.6s`). Manifest permissions/CSP không đổi.
- **Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`):** Exit `0` — **`207 passed, 0 failed`** (`21.15s`), gồm 4 ca mới trong `tests/m2a_cases.js` (đã đăng ký `CASE_FILES`).
- **Hồi quy Edge (`M0_CHROME=...\msedge.exe`):** Exit `0` — **`207 passed, 0 failed`** (`21.57s`).
- **Cập nhật kỳ vọng ca cũ:** 11 ca (`tests/m1_cases.js`: 2 ca; `tests/m1_dot2_cases.js`: 9 ca) theo thay đổi Đợt 2a (video dài tự tạo tập mặc định, Engsub mặc định + Song ngữ, ẩn Tự dịch/Shadowing, bỏ Skip sang Trước/Làm lại/Sau/Kết thúc + xác nhận).
- **Kiểm tra Chrome thật với YouTube thật (`M7lc1UVf-VE`, từ `dist/` qua loopback HTTP, không chụp ảnh):** Đạt nhúng YouTube thật (`onReady`, `00:22:24.000`), tự tạo tập mặc định + `Engsub`, vào `requestFullscreen()` thật (`watchBarBelowPlayer: true`, `overflowX: false`), `Song ngữ`, mở bảng `Nghe chép`, `Escape` hủy `Are you sure?` không thoát toàn màn hình, `Quay lại xem` và thoát toàn màn hình.
- **Chưa xác minh:**
  1. Chrome CLI bỏ `--load-extension` nên chưa kiểm tra live dưới origin `chrome-extension://` (cần người dùng tự **Load unpacked** từ `dist/` để kiểm `declarativeNetRequest` Referer và `chrome.scripting` lấy phụ đề YouTube thật).
  2. Hồ sơ trắng không đăng nhập giữ trình phát YouTube ở trạng thái `Đã nạp` (`CUED`) nên chưa quan sát trực tiếp khi video đang phát thật: CC gốc của YouTube có còn hiện sau lệnh tắt CC best-effort hay không và độ khớp mốc cuối ước tính của transcript YouTube.

## 4. Câu hỏi cần Claude rà kỹ
1. Trong `learning.js`, khi `practiceHere()` vào `dictation` tại câu 42 và lưu `dictationCueId: 'cue-42'` (để tải lại trang giữ đúng câu đang dở), rồi người học quay lại `Xem hiểu` và sau đó bấm nút `Nghe chép` (`Tiếp tục`), vị trí lúc đó sẽ là `cue-42` thay vì `cue-5` trước đó — hành vi này có hợp lý với mục 9.1 hay nên tách riêng `lastDictationCueId` khỏi `practiceHere`?
2. Cơ chế lọc telemetry cũ khi `seekPending` trong `observe()` (`nearTarget || movedTowardTarget`) có trường hợp nào bị kẹt khóa `#practice-here` khi YouTube tự nhảy keyframe xa hoặc người học bấm `-5s` khi đang ở sát `0:00` rồi kéo thanh tua YouTube bằng tay không?
3. Việc `saveDefaultYouTubeEpisode` ghi `studyProgress: { mode: 'understand', episodes: {} }` chỉ khi `!saved.studyProgress` có khe hở nào với luồng mở video đã có `studyProgress.mode === 'translate'` (cũ) hoặc luồng mở 2 tab cùng lúc không?
