# Gói Review Claude — Fix 01: Khắc phục Nghe chép bị cắt âm đầu/cuối

**Trạng thái:** Chờ review Claude & Codex rà soát trước khi push  
**Nền:** `0356c6f`  
**Phạm vi sửa:** `src/study/learning.js`, `tests/m2a_cases.js`, `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`, `docs/reviews/SONNET_REVIEW.md`  
**Tài liệu đối chiếu:** `docs/Bugreport.md` (mục 5) và `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục `9.57`–`9.58`)

---

## 1. Tiêu chí nghiệm thu đã bám theo

- Chỉ áp dụng khoảng phát tạm (`-300 ms` đầu / `+500 ms` cuối) khi `mode === 'dictation'` và `video?.srt?.fileName === YOUTUBE_TRANSCRIPT_LABEL`.
- Chặn trong biên tập (`episode.startMs`..`episode.endMs`) và thời lượng video (`player.duration`); fallback về mốc gốc `{ startMs: cue.startMs, endMs: cue.endMs }` nếu thiếu dữ liệu hoặc khoảng không hợp lệ.
- Không sửa `selected.startMs`, `selected.endMs`, `cueId`, đáp án hoặc thuật toán chấm bài; không cộng dồn khi replay nhiều lần.
- Dùng cùng khoảng phát cho cả đường phát trực tiếp (`player.playSegment`) lẫn đường đang phát (`pause → seek-ready → playSegment`).
- Đồng hồ tiến độ (`renderCueClock`) vẫn theo câu gốc: đứng ở `0` trong đệm đầu và đứng ở mức hoàn thành trong đệm cuối.
- Giữ nguyên hành vi Trước/Sau (`selectCue`), Ôn tập (`mode === 'review'`), nguồn phụ đề khác, và không làm mất nội dung đang gõ khi replay hay dừng nhầm video mới khi đổi video.
- Không sửa `playback.js`, `player.js`, `youtube.js`, `dictation.js`, `storage/`, `translation/`, `public/`, manifest hay CSP.

---

## 2. Kết quả kiểm thử (bản build cuối `dist/`, 47 tệp)

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| Tái hiện trước vá (`Fix 01` trên `0356c6f`) | FAIL đúng như kỳ vọng (`got seconds: 10`, expected `9.7`) | — |
| Nhóm riêng `Đợt 2a` + `Fix 01` (`tests/m2a_cases.js`) | **12/12 PASS** | — |
| `python scripts/build.py` | **PASS** (`47` tệp trong `C:\Elis_Beta\dist`) | `< 1s` |
| Hồi quy **Chrome** (`python -X utf8 scripts/test_m0.py`) | **257 passed, 0 failed** (256 ca cũ + 1 ca `Fix 01`) | `27.34s` |
| Hồi quy **Edge** (`M0_CHROME=...\msedge.exe`) | **257 passed, 0 failed** | `26.90s` |

**Phần chưa xác minh & nguy cơ thực tế:**
- Chưa thử trên âm thanh video YouTube thật trong trình duyệt mở nên **không kết luận hết lỗi cắt âm** từ kiểm thử giả lập.
- Với hội thoại nói nhanh, sát nhau, đệm `-300 ms / +500 ms` có nguy cơ nghe lẫn âm/từ của câu liền kề khiến người học gõ thừa; cần kiểm trên đoạn YouTube thật theo mục 5 của `docs/Bugreport.md` trước khi chốt thông số.

---

## 3. Diff thực tế (`src/study/learning.js`)

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index e249894..d57df51 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -1,3 +1,4 @@
+import { YOUTUBE_TRANSCRIPT_LABEL } from '../subtitles/youtube.js';
 import { SegmentPlayback } from '../video/playback.js';
 import { formatTime } from '../video/time.js';
 import { normalizeYouTubeTitle } from '../video/url.js';
@@ -30,6 +31,9 @@ import {
 /** @typedef {import('../video/player.js').PlayerEvent} PlayerEvent */
 /** @typedef {'prepare' | 'understand' | 'dictation' | 'review'} Mode */
 
+const DICTATION_YT_LEAD_PAD_MS = 300;
+const DICTATION_YT_TAIL_PAD_MS = 500;
+
 /** The most recently started active cue wins if source cues overlap. */
 export function cueAt(cues, currentMs) {
   let start = 0;
@@ -2480,13 +2484,32 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }
   }
 
+  function resolvePracticePlaybackRange(cue) {
+    const fallback = { startMs: cue.startMs, endMs: cue.endMs };
+    if (mode !== 'dictation' || video?.srt?.fileName !== YOUTUBE_TRANSCRIPT_LABEL) return fallback;
+    if (!Number.isFinite(cue.startMs) || !Number.isFinite(cue.endMs) || cue.endMs <= cue.startMs) return fallback;
+    if (!episode || !Number.isFinite(episode.startMs) || !Number.isFinite(episode.endMs) || episode.endMs <= episode.startMs) {
+      return fallback;
+    }
+    const minStartMs = Math.max(0, episode.startMs);
+    const durationMs = Number.isFinite(player.duration) && player.duration > 0
+      ? Math.round(player.duration * 1000)
+      : null;
+    const maxEndMs = durationMs !== null ? Math.min(episode.endMs, durationMs) : episode.endMs;
+    const startMs = Math.max(minStartMs, cue.startMs - DICTATION_YT_LEAD_PAD_MS);
+    const endMs = Math.min(maxEndMs, cue.endMs + DICTATION_YT_TAIL_PAD_MS);
+    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return fallback;
+    return { startMs, endMs };
+  }
+
   function startPractice() {
     if (!practicesCue() || !selected || !player.ready || player.isAd) return false;
     const pausing = navigationPausePending || [1, 3].includes(player.playerState);
     navigationPausePending = false;
     cancelPlayback('replaced');
-    const { playbackToken } = playback.begin('sentence', selected, currentMs, performance.now(), pausing);
-    const sent = pausing ? player.pause() : player.playSegment(selected.startMs / 1000);
+    const range = resolvePracticePlaybackRange(selected);
+    const { playbackToken } = playback.begin('sentence', range, currentMs, performance.now(), pausing);
+    const sent = pausing ? player.pause() : player.playSegment(range.startMs / 1000);
     if (!sent) {
       cancelPlayback('start-failed');
       return false;
@@ -3113,9 +3136,13 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     }, performance.now()));
     if (practicesCue() && selected && !event.isAd && !waitingForCueStart && sampleMs !== null) {
       const { startMs, endMs } = selected;
-      const crossedEnd = previousMs !== null && previousMs >= startMs && previousMs <= endMs && sampleMs > endMs;
-      if ((sampleMs >= startMs && sampleMs <= endMs) || crossedEnd) {
-        renderCueClock(Math.min(sampleMs, endMs) - startMs);
+      const activeRange = playback.range;
+      const windowStartMs = activeRange ? Math.min(startMs, activeRange.startMs) : startMs;
+      const windowEndMs = activeRange ? Math.max(endMs, activeRange.endMs) : endMs;
+      const inWindow = sampleMs >= windowStartMs && sampleMs <= windowEndMs;
+      const crossedEnd = previousMs !== null && previousMs >= windowStartMs && previousMs <= windowEndMs && sampleMs > windowEndMs;
+      if (inWindow || crossedEnd) {
+        renderCueClock(Math.max(0, Math.min(sampleMs, endMs) - startMs));
       }
     }
     showCaption();
```

---

## 4. Câu hỏi rà soát cho Claude

1. Trong `resolvePracticePlaybackRange(cue)`, khi `player.duration` chưa có (`null`) lúc mới mở trang trước telemetry đầu tiên, hàm chỉ chặn theo `episode.endMs`. Có tình huống nào `episode.endMs` vượt quá thời lượng video thật và cần xử lý thêm không, hay `SegmentPlayback` xử lý `ENDED` đã đủ an toàn?
2. Trong `observe()`, khi đệm cuối kết thúc (`stop-requested` ở `14.5s` rồi chuyển sang `PAUSED`), `playback.range` bị xóa ở `PAUSED` (`run = null`). Nếu một mẫu telemetry tới ngay sau `PAUSED` nằm trong khoảng `14.0s..14.5s`, đồng hồ vẫn giữ mức đầy từ lần cập nhật trước — có trường hợp biên nào làm đồng hồ nhảy ngược hoặc không chạm mức đầy không?
3. Với thông số thử `-300 ms / +500 ms`, có trường hợp nào hai dòng YouTube cách nhau `< 500 ms` nên cân nhắc chặn đệm theo nửa khoảng trống hoặc chỉ bật đệm khi bấm Nghe lại sau khi thử trên video thật không?
