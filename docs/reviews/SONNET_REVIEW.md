# SONNET_REVIEW — Vá ba vấn đề Đợt 2b.3 mục 9.29 (trên nền `eb0031f`)

**Trạng thái:** Chờ review (đã commit local, chưa push — Codex rà và push).  
**Phạm vi:** Vá đúng 3 vấn đề ở mục `9.29` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`. Giữ nguyên logic tiến độ 2a (`watched`), dữ liệu IndexedDB, prompt dịch, lịch ôn và phạm vi 2b.3.

---

## 1. Diff thực tế của bản vá (`public/study.css`, `src/study/learning.js`)

```diff
diff --git a/public/study.css b/public/study.css
index 0934701..920fddf 100644
--- a/public/study.css
+++ b/public/study.css
@@ -420,8 +420,8 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 #study-workspace:fullscreen #retell-nudge {
   position: absolute;
-  z-index: 6;
-  inset: auto 12px 64px auto;
+  z-index: 4;
+  inset: auto 12px calc(var(--watch-bar-height, 64px) + 8px) auto;
   max-width: min(460px, calc(100% - 24px));
   margin-top: 0;
   background: var(--background-secondary);
@@ -429,11 +429,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 #study-workspace:fullscreen #retell-panel {
   position: absolute;
-  z-index: 6;
-  inset: auto 12px 64px 12px;
+  z-index: 4;
+  inset: auto 12px calc(var(--watch-bar-height, 64px) + 8px) 12px;
   width: min(520px, calc(100% - 24px));
   margin: 0 0 0 auto;
-  max-height: min(64vh, calc(100% - 130px));
+  max-height: calc(100% - var(--watch-bar-height, 64px) - 72px);
   background: var(--background-secondary);
   box-shadow: 0 8px 24px #0008;
 }
diff --git a/src/study/learning.js b/src/study/learning.js
index 4562dd4..ebc4944 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -1,5 +1,6 @@
 import { SegmentPlayback } from '../video/playback.js';
 import { formatTime } from '../video/time.js';
+import { normalizeYouTubeTitle } from '../video/url.js';
 import { renderLearningCaption, setupCaptionSettings } from './captions.js';
 import { analyzeDictation, checkDictation, nextDictationHint } from './dictation.js';
 import { createPracticeDrawer } from './drawer.js';
@@ -215,6 +216,12 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     showCaption();
   } });
   new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);
+  function syncWatchBarHeight() {
+    if (!watchBar || !workspace) return;
+    const height = watchBar.hidden ? 0 : Math.ceil(watchBar.getBoundingClientRect().height);
+    workspace.style.setProperty('--watch-bar-height', `${height}px`);
+  }
+  if (watchBar) new document.defaultView.ResizeObserver(syncWatchBarHeight).observe(watchBar);
 
   const practicesCue = () => mode === 'dictation' || mode === 'review';
 
@@ -306,8 +313,21 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     renderRetell();
   }
 
+  function retellPromptInput(kind, state) {
+    return {
+      kind,
+      cues,
+      videoTitle: normalizeYouTubeTitle(video?.title, video?.videoId ?? ''),
+      episodeTitle: episode?.title ?? '',
+      startCueId: state.startCueId,
+      endCueId: state.endCueId,
+      writing: state.writing,
+    };
+  }
+
   function renderRetell() {
     if (!retellPanel) return;
+    syncWatchBarHeight();
     const available = mode === 'understand' && Boolean(episode) && cues.length > 0;
     if (retellOpenButton) retellOpenButton.disabled = !available;
     if (!available) {
@@ -347,15 +367,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     if (retellStartSelect.value !== activeStartId) retellStartSelect.value = activeStartId;
     if (retellEndSelect.value !== activeEndId) retellEndSelect.value = activeEndId;
 
-    const evalResult = evaluateRetellPrompt({
-      kind: state.tab,
-      cues,
-      videoTitle: video?.title ?? '',
-      episodeTitle: episode?.title ?? '',
-      startCueId: state.startCueId,
-      endCueId: state.endCueId,
-      writing: state.writing,
-    });
+    const evalResult = evaluateRetellPrompt(retellPromptInput(state.tab, state));
     if (evalResult.reason === 'too-long' || evalResult.reason === 'reversed' || evalResult.reason === 'out-of-range') {
       state.rangeOpen = true;
     }
@@ -388,15 +400,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
   async function copyRetellPrompt(kind) {
     if (!retellOpen || mode !== 'understand' || !episode || !cues.length) return;
     const state = currentRetellState();
-    const evalResult = evaluateRetellPrompt({
-      kind,
-      cues,
-      videoTitle: video?.title ?? '',
-      episodeTitle: episode?.title ?? '',
-      startCueId: state.startCueId,
-      endCueId: state.endCueId,
-      writing: state.writing,
-    });
+    const evalResult = evaluateRetellPrompt(retellPromptInput(kind, state));
     if (!evalResult.ok || !evalResult.prompt) {
       if (evalResult.reason === 'too-long') state.rangeOpen = true;
       clearRetellCopyFeedback();
@@ -597,6 +601,7 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
       mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet,
     });
     if (retellOpenButton) retellOpenButton.disabled = !watching;
+    syncWatchBarHeight();
     renderSavedPositionControls();
   }
 
@@ -1639,7 +1644,8 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
       watched = true;
       renderTasks();
       void persist({ watched: true });
-      if (retellNudge && !retellNudgedScopes.has(scope) && !retellOpen) {
+      const naturalEndStep = event.playerState === 1 && sampleMs - previousMs <= 5000;
+      if (naturalEndStep && retellNudge && !retellNudgedScopes.has(scope) && !retellOpen) {
         retellNudgedScopes.add(scope);
         retellNudge.hidden = false;
       }
```

---

## 2. Kết quả kiểm thử

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| `python -X utf8 artifacts/local/verification/review_2b3.py` | **9/9 PASS** | Trước vá `6 PASS, 2 FAIL`; sau vá `EXIT_BASE=0`. |
| Toàn màn hình thật (`Fullscreen API` + `elementFromPoint`, 3 kích thước) | **3/3 PASS** | Chạy bằng Python CDP tương đương `review_2b3.cjs` (do máy thiếu `node.exe` trên PATH): `1366×768`, `360×768` (`bar=[0,655,360,113]`, `panel=[12,134,336,513]`), `844×390` (`bar=[0,329,844,61]`, `panel=[312,64,520,257]`); `blocked: []`, mở menu không che `#mode-dictation`, `#learning-episode`, `#learning-fullscreen`. |
| `python scripts/build.py` | **Exit 0** | `40` tệp trong `dist/` (`0.77s`). |
| Hồi quy Chrome (`scripts/test_m0.py`) | **226 passed, 0 failed** | `27.07s` (đã thêm `Đợt 2b.3 vá` vào `tests/m2b3_cases.js`). |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **226 passed, 0 failed** | `27.48s`. |

- **Chưa xác minh:** Chưa chạy trực tiếp `review_2b3.py --fullscreen` qua `node.exe` (thiếu Node trên PATH), chưa kiểm tra chuỗi sự kiện tua trên YouTube thật và chưa thử nói thật với AI ngoài Elis.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Ngưỡng `naturalEndStep = event.playerState === 1 && sampleMs - previousMs <= 5000` giữ nguyên `watched` của 2a và chặn nhảy xa lúc buffering (`2.1 → 110s`, `state=3`). Với trường hợp người dùng đổi tốc độ phát `2x` trên YouTube (bước telemetry ~`1–2s`), ngưỡng `<= 5000ms` có đủ rộng mà vẫn chặn được tua tay không?
2. Ở chế độ toàn màn hình, `#retell-panel` có `z-index: 4` nằm dưới `#video-controls` (`z-index: 5`) và trên `#learning-caption` (`z-index: 3`). Thứ tự này có cạnh biên nào khi cả `#retell-nudge` lẫn `#watch-seek-status` cùng xuất hiện ở `360×768` không?
