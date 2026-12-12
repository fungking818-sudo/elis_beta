# SONNET_REVIEW — Vá bố cục CSS Grid toàn màn hình Đợt 2b.3 mục 9.31 (trên nền `64863ed`)

**Trạng thái** — Codex đã nghiệm thu `f072349` trên nền `64863ed`. Chờ phản hồi Claude.
**Phạm vi:** Áp dụng giải pháp CSS Grid mục `9.31` trong `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md`, bỏ phép đo `--watch-bar-height` thừa và chuyển test sang kiểm tra hành vi thực tế.

---

## 1. Diff thực tế (`public/study.css`, `src/study/learning.js`)

```diff
diff --git a/public/study.css b/public/study.css
index 920fddf..091d326 100644
--- a/public/study.css
+++ b/public/study.css
@@ -402,8 +402,25 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 #study-workspace:fullscreen > :not(.video-card),
 #study-workspace:fullscreen :is(#player-status, #mode-prepare) { display: none; }
-#study-workspace:fullscreen .video-card { position: relative; align-self: stretch; padding: 0; border: 0; border-radius: 0; background: #000; }
-#study-workspace:fullscreen #player { flex: 1; min-height: 0; aspect-ratio: auto; border-radius: 0; background: #000; }
+#study-workspace:fullscreen .video-card {
+  position: relative;
+  display: grid;
+  grid-template-columns: minmax(0, 1fr);
+  grid-template-rows: minmax(0, 1fr);
+  grid-auto-rows: auto;
+  align-self: stretch;
+  padding: 0;
+  border: 0;
+  border-radius: 0;
+  background: #000;
+}
+#study-workspace:fullscreen #player {
+  grid-area: 1 / 1 / 2 / 2;
+  min-height: 0;
+  aspect-ratio: auto;
+  border-radius: 0;
+  background: #000;
+}
 #study-workspace:fullscreen #watch-bar {
   margin-top: 0;
   border-width: 1px 0 0;
@@ -418,23 +435,25 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   padding: 6px 12px;
   background: var(--background-secondary);
 }
-#study-workspace:fullscreen #retell-nudge {
+#study-workspace:fullscreen :is(#retell-panel, #retell-nudge) {
+  grid-area: 1 / 1 / 2 / 2;
   position: absolute;
   z-index: 4;
-  inset: auto 12px calc(var(--watch-bar-height, 64px) + 8px) auto;
-  max-width: min(460px, calc(100% - 24px));
+  bottom: 8px;
+  max-height: calc(100% - 72px);
+  overflow-y: auto;
   margin-top: 0;
   background: var(--background-secondary);
+}
+#study-workspace:fullscreen #retell-nudge {
+  inset-inline: auto 12px;
+  max-width: min(460px, calc(100% - 24px));
   box-shadow: 0 6px 18px #0006;
 }
 #study-workspace:fullscreen #retell-panel {
-  position: absolute;
-  z-index: 4;
-  inset: auto 12px calc(var(--watch-bar-height, 64px) + 8px) 12px;
+  inset-inline: 12px;
   width: min(520px, calc(100% - 24px));
-  margin: 0 0 0 auto;
-  max-height: calc(100% - var(--watch-bar-height, 64px) - 72px);
-  background: var(--background-secondary);
+  margin-inline-start: auto;
   box-shadow: 0 8px 24px #0008;
 }
 #study-workspace:fullscreen #learning-caption[data-placement="high"] { inset-block-start: max(58px, 4%); }
diff --git a/src/study/learning.js b/src/study/learning.js
index ebc4944..d852080 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -216,12 +216,6 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
     showCaption();
   } });
   new document.defaultView.ResizeObserver(updateCaptionOverflow).observe(caption);
-  function syncWatchBarHeight() {
-    if (!watchBar || !workspace) return;
-    const height = watchBar.hidden ? 0 : Math.ceil(watchBar.getBoundingClientRect().height);
-    workspace.style.setProperty('--watch-bar-height', `${height}px`);
-  }
-  if (watchBar) new document.defaultView.ResizeObserver(syncWatchBarHeight).observe(watchBar);

   const practicesCue = () => mode === 'dictation' || mode === 'review';

@@ -327,7 +321,6 @@ export function createLearningView({ document, player, saveProgress, selectEpiso

   function renderRetell() {
     if (!retellPanel) return;
-    syncWatchBarHeight();
     const available = mode === 'understand' && Boolean(episode) && cues.length > 0;
     if (retellOpenButton) retellOpenButton.disabled = !available;
     if (!available) {
@@ -601,7 +594,6 @@ export function createLearningView({ document, player, saveProgress, selectEpiso
       mode, cues, playing, canShowVideo: canShowVideo && player.ready, isAd: player.isAd, seekPending, spokenSet,
     });
     if (retellOpenButton) retellOpenButton.disabled = !watching;
-    syncWatchBarHeight();
     renderSavedPositionControls();
   }
```

---

## 2. Kết quả kiểm thử

| Kiểm tra | Kết quả | Thời gian |
|---|---|---|
| `python -X utf8 artifacts/local/verification/review_2b3.py` | **9/9 PASS** | `2.66s` |
| `python scripts/build.py` | **Exit 0** (`40` tệp trong `dist/`) | `0.75s` |
| Hồi quy Chrome (`python -X utf8 scripts/test_m0.py`) | **226 passed, 0 failed** | `26.49s` |
| Hồi quy Edge (`M0_CHROME=...\msedge.exe`) | **226 passed, 0 failed** | `27.53s` |

- **Kiểm tra bổ sung của Codex trên `f072349`** — Dist khớp nguồn, 9/9 ca đạt. Đã chạy trực tiếp bằng Node và Chrome với Fullscreen API và trình phát mô phỏng. Bảng Viết và gợi ý cuối tập cách thanh xem 8 px khi cùng hiện hai thông báo ở 1366×768, 360×768 và 844×390. Ở hai khung nhỏ, menu mở che nút Đóng của bảng Viết cho đến khi đóng menu. Chưa thử YouTube thật hay giọng nói với AI bên ngoài.

---

## 3. Câu hỏi cần Claude rà nhanh

1. Với `.video-card` ở chế độ toàn màn hình dùng CSS Grid (`grid-template-rows: minmax(0, 1fr); grid-auto-rows: auto;`), khi các thông báo `#watch-seek-status` và `#saved-position-status` cùng xuất hiện bên dưới `#watch-bar`, ô hàng đầu (`#player`, `#retell-panel`, `#retell-nudge`) tự co lại còn `1fr` — còn phần tử con nào khác của `.video-card` có nguy cơ tạo hàng thừa hoặc lệch vị trí ở toàn màn hình không?
