# SONNET REVIEW — Nâng cấp giao diện tổng thể phong cách anime / painterly

- **Trạng thái:** Chờ review
- **Commit nền:** `b6f7aae` (nhánh `codex/elis-study-ui-draft`)
- **Mục kế hoạch:** Mục 13 trong `docs/superpowers/plans/2026-12-15-elis-giao-dien-hoc.md`
- **Phạm vi sửa:** Thuần CSS giao diện chung (`public/theme.css`, `public/popup.css`, `public/study.css`) và cập nhật bảng màu kỳ vọng trong `tests/m0_cases.js`. Không đổi logic JS, DOM ID, IndexedDB, manifest, CSP hay quyền extension.

## Tiêu chí nghiệm thu

1. Thẩm mỹ anime/painterly (*Shinkai Twilight Dusk* cho tối/toàn màn hình, *Ghibli Morning Sky & Washi Paper* cho sáng) đồng bộ trên cả Popup và Trang học, thuần CSS cục bộ (không font/CDN ngoài, giữ CSP `style-src 'self'`).
2. Toàn màn hình luôn giữ nền/điều khiển tối (bảo toàn `:root:not(:has(#study-workspace:fullscreen))`) và video edge-to-edge không viền thừa.
3. Đạt tương phản WCAG AA (`>= 4.5:1`) ở cả chế độ sáng và tối; nút chính `>= 44px`; không tràn ngang ở `1366×768`, `844×390`, `360×768` (thường + toàn màn hình thật); giữ toàn bộ video + `#watch-bar` trong màn hình `1366×768`.
4. Tôn trọng `prefers-reduced-motion: reduce`; không làm hỏng V7.1 sticky bar, cuộn Sổ Note hay bất kỳ ca hồi quy nào.

## Tóm tắt kiểm thử (trên `dist/` cuối)

- `python scripts/build.py`: **55/55 file hợp lệ**.
- `verify_v71_layout.mjs` (Brave): **6/6 PASS** (`1366×768`, `844×390`, `360×768`, thường + toàn màn hình thật).
- Bộ kiểm chứng V7 của Codex (`review_v71_summary.py`, `review_v71_codex.py`, `review_v7_codex.py`): **15/15 PASS**.
- `ui_checks_local.py all --dist`: **299/299 PASS** trên **Brave**, **Chrome** và **Edge**.
- **Chưa xác minh:** Cảm nhận thị giác trực tiếp trên video YouTube đang phát (cần người học mở bản `dist/` trên Brave kiểm tay).

## Câu hỏi cần review

1. Bảng màu *Shinkai Twilight* (tối) và *Ghibli Morning Sky* (sáng) cùng lớp nền `--canvas-atmosphere` có gây rối mắt hoặc làm giảm độ nổi bật của video/phụ đề khi học lâu không?
2. Việc dùng `backdrop-filter: blur(...)` trên `.page-header`, `#learning-caption` và `.popover-menu` có rủi ro hiệu năng hoặc độ đọc ở cảnh phim sáng/chuyển động nhanh không?
3. Có chi tiết CSS nào còn xung đột đặc hiệu (specificity) hoặc có thể gây giật bố cục khi chuyển chế độ Xem hiểu / Nghe chép / Ôn tập / Toàn màn hình không?

## Diff thực tế (so với `b6f7aae`)

```diff
diff --git a/public/popup.css b/public/popup.css
index 51bafcb..8b7697a 100644
--- a/public/popup.css
+++ b/public/popup.css
@@ -1,19 +1,41 @@
 html, body {
   width: 360px;
   min-width: 360px;
+  min-height: 0;
   overflow-x: hidden;
 }

 body {
-  padding: 12px;
+  padding: 14px;
+  background-attachment: scroll;
 }

 #popup-form {
   display: grid;
   grid-template-columns: minmax(0, 1fr);
-  gap: 10px;
+  gap: 11px;
+  padding: 16px;
+  border-radius: var(--radius-lg);
+  border: 1px solid color-mix(in srgb, var(--action-primary) 24%, var(--card-border));
+}
+
+#popup-form label {
+  font-size: .95rem;
+  letter-spacing: -.01em;
+}
+
+#video-input {
+  width: 100%;
+  min-width: 0;
+  min-height: 44px;
+  border-radius: 10px;
 }

-#video-input { width: 100%; min-width: 0; }
 #link-error { font-size: .875rem; }
-#open-study { margin-top: 2px; width: 100%; }
+
+#open-study {
+  margin-top: 2px;
+  width: 100%;
+  min-height: 44px;
+  border-radius: 10px;
+}
diff --git a/public/study.css b/public/study.css
index 232b723..4cec149 100644
--- a/public/study.css
+++ b/public/study.css
@@ -1,15 +1,42 @@
 main {
   width: min(100% - 32px, 1280px);
-  margin: 16px auto;
+  margin: 8px auto 16px;
 }

-.page-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
-h1 { font-size: clamp(1.4rem, 2.4vw, 1.85rem); line-height: 1.2; }
-h2 { font-size: 1.2rem; }
-h3 { font-size: .9rem; }
+.page-header {
+  display: flex;
+  flex-wrap: wrap;
+  align-items: center;
+  justify-content: space-between;
+  gap: 8px 16px;
+  padding: 4px 12px;
+  border: 1px solid var(--card-border);
+  border-radius: var(--radius-md);
+  background: var(--surface-glass);
+  backdrop-filter: blur(12px);
+  box-shadow: var(--card-highlight), var(--shadow-card);
+}
+h1 {
+  font-size: clamp(1.3rem, 2.2vw, 1.65rem);
+  line-height: 1.2;
+  letter-spacing: -.02em;
+  background: linear-gradient(115deg, var(--text-primary) 28%, var(--action-primary) 100%);
+  -webkit-background-clip: text;
+  background-clip: text;
+  color: transparent;
+}
+@supports not (background-clip: text) {
+  h1 { color: var(--text-primary); }
+}
+h2 { font-size: 1.15rem; letter-spacing: -.015em; }
+h3 { font-size: .92rem; letter-spacing: -.005em; }

-#library-panel, #viewlog-panel, .workspace, .log { margin-top: 12px; }
+#library-panel, #viewlog-panel, .workspace, .log { margin-top: 8px; }
 .header-actions { gap: 8px; }
+.header-actions > button, .header-actions > .button {
+  border-radius: 999px;
+  padding-inline: 14px;
+}
 .viewlog-header {
   display: flex;
   flex-wrap: wrap;
@@ -42,8 +69,11 @@ h3 { font-size: .9rem; }
   grid-template-columns: 1.4fr 1fr 1fr;
   margin: 0;
   padding-block: 16px;
-  border-radius: 10px;
-  background: color-mix(in srgb, var(--action-primary) 8%, var(--background-secondary));
+  border: 1px solid color-mix(in srgb, var(--action-primary) 22%, var(--card-border));
+  border-radius: var(--radius-md);
+  background:
+    radial-gradient(90% 120% at 8% 0%, color-mix(in srgb, var(--action-primary) 16%, transparent) 0%, transparent 65%),
+    color-mix(in srgb, var(--action-primary) 6%, var(--surface-elevated));
   font-variant-numeric: tabular-nums;
 }
 .viewlog-totals > div { padding-inline: clamp(12px, 2vw, 24px); }
@@ -159,10 +189,12 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   width: 100%;
   min-width: 0;
   min-height: 180px;
-  border-radius: 8px;
+  border: 1px solid color-mix(in srgb, var(--action-primary) 24%, var(--card-border));
+  border-radius: 12px;
   overflow: hidden;
-  background: var(--background-primary);
+  background: #070B16;
   color: var(--text-primary);
+  box-shadow: 0 10px 28px rgb(4 9 24 / 32%);
 }

 .player > p { padding: 12px; text-align: center; }
@@ -297,10 +329,25 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .video-card { position: relative; display: flex; flex-direction: column; }
 #video-controls { display: grid; gap: 8px; margin-top: 8px; }

-.learning-modes { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
+.learning-modes {
+  display: flex;
+  justify-content: space-between;
+  flex-wrap: wrap;
+  gap: 8px;
+  margin-bottom: 12px;
+}
 .learning-modes label { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-width: 0; }
 .learning-modes select { max-width: min(100%, 220px); }
-.learning-modes [aria-pressed="true"] { border-color: var(--focus); box-shadow: inset 0 -2px var(--focus); font-weight: 600; }
+.learning-modes button {
+  border-radius: 10px;
+}
+.learning-modes [aria-pressed="true"] {
+  border-color: var(--focus);
+  background: var(--accent-soft);
+  color: var(--text-primary);
+  box-shadow: inset 0 -2px 0 var(--focus);
+  font-weight: 650;
+}
 .workspace[data-learning-mode="prepare"] .learning-modes label { display: none; }
 .workspace[data-learning-mode]:not([data-learning-mode="prepare"]) >
   :is(.study-tools, #cue-card, #character-card, #episode-quality, #episode-export) { display: none; }
@@ -314,12 +361,15 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   margin-inline: auto;
   max-height: min(68%, calc(100% - 64px));
   overflow-y: auto;
-  padding: .25em .55em;
-  border-radius: 4px;
-  background: rgb(0 0 0 / var(--caption-opacity, .78));
-  color: #F5F5F5;
+  padding: .3em .65em;
+  border: 1px solid rgb(255 255 255 / 14%);
+  border-radius: 8px;
+  background: rgb(8 13 28 / var(--caption-opacity, .8));
+  backdrop-filter: blur(4px);
+  color: #F8FAFC;
+  text-shadow: 0 1px 2px rgb(0 0 0 / 55%);
   font-size: calc(clamp(15px, 2.2vw, 20px) * var(--caption-scale, 1));
-  line-height: 1.35;
+  line-height: 1.38;
   white-space: pre-line;
   pointer-events: none;
 }
@@ -353,8 +403,9 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   margin-top: 8px;
   padding: 6px 8px;
   border: 1px solid var(--card-border);
-  border-radius: 8px;
-  background: var(--background-primary);
+  border-radius: 12px;
+  background: color-mix(in srgb, var(--surface-elevated) 88%, var(--background-secondary));
+  box-shadow: var(--card-highlight);
 }
 .watch-button {
   display: inline-flex;
@@ -363,15 +414,22 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   gap: 6px;
   min-width: 44px;
   min-height: 44px;
-  padding: 6px 10px;
+  padding: 6px 11px;
+  border-radius: 10px;
   font-size: .9rem;
   font-variant-numeric: tabular-nums;
 }
 .watch-icon-button[aria-pressed="true"] {
-  background: var(--action-primary);
+  background-color: var(--action-primary);
+  background-image: linear-gradient(
+    180deg,
+    rgb(255 255 255 / 14%) 0%,
+    rgb(255 255 255 / 0%) 100%
+  );
   color: var(--action-text);
   border-color: var(--action-primary);
-  font-weight: 600;
+  font-weight: 650;
+  box-shadow: 0 2px 10px color-mix(in srgb, var(--action-primary) 26%, transparent);
 }
 .watch-seek-status {
   justify-content: space-between;
@@ -618,9 +676,15 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   field-sizing: content;
   min-height: 5.5rem;
   max-height: 9rem;
-  padding: 11px;
-  line-height: 1.45;
-  border-radius: 10px;
+  padding: 11px 12px;
+  line-height: 1.48;
+  border-radius: 12px;
+  border-color: color-mix(in srgb, var(--action-primary) 26%, var(--control-border));
+  box-shadow: inset 0 1px 3px rgb(0 0 0 / 12%);
+}
+#learning-draft:focus-visible {
+  border-color: var(--focus);
+  box-shadow: 0 0 0 3px var(--accent-soft);
 }
 .dictation-hint-output {
   padding: 4px 8px;
@@ -1120,10 +1184,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   display: grid;
   gap: 4px;
   padding: 6px;
-  border: 1px solid var(--card-border);
-  border-radius: 10px;
-  background: var(--background-secondary);
-  box-shadow: 0 8px 20px rgb(0 0 0 / 22%);
+  border: 1px solid color-mix(in srgb, var(--action-primary) 22%, var(--card-border));
+  border-radius: 12px;
+  background: var(--surface-glass);
+  backdrop-filter: blur(14px);
+  box-shadow: var(--card-highlight), var(--shadow-popover);
   transform: translateX(var(--popover-shift-x, 0px));
 }
 .popover-menu[hidden] { display: none; }
@@ -1189,10 +1254,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .retell-nudge span { font-weight: 600; font-size: .9rem; }
 .retell-panel {
   margin-top: 10px;
-  padding: 12px;
-  border: 1px solid var(--card-border);
-  border-radius: 10px;
-  background: var(--background-primary);
+  padding: 14px;
+  border: 1px solid color-mix(in srgb, var(--action-primary) 20%, var(--card-border));
+  border-radius: 14px;
+  background: var(--surface-elevated);
+  box-shadow: var(--card-highlight);
   display: grid;
   gap: 10px;
   max-height: min(62vh, 520px);
@@ -1251,10 +1317,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #note-quick-status { margin-top: 4px; font-size: .88rem; }
 .notes-panel {
   margin-top: 10px;
-  padding: 12px 12px 0;
-  border: 1px solid var(--card-border);
-  border-radius: 10px;
-  background: var(--background-primary);
+  padding: 14px 14px 0;
+  border: 1px solid color-mix(in srgb, var(--action-primary) 20%, var(--card-border));
+  border-radius: 14px;
+  background: var(--surface-elevated);
+  box-shadow: var(--card-highlight);
   display: grid;
   gap: 10px;
   max-height: min(72vh, 620px);
@@ -1274,10 +1341,11 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 .notes-item {
   display: grid;
   gap: 6px;
-  padding: 8px 10px;
+  padding: 10px 12px;
   border: 1px solid var(--card-border);
-  border-radius: 8px;
+  border-radius: 11px;
   background: var(--background-secondary);
+  box-shadow: var(--card-highlight);
   min-width: 0;
 }
 .notes-item p { margin: 0; overflow-wrap: anywhere; }
@@ -1348,8 +1416,10 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   grid-area: 1 / 1 / 2 / 2;
   min-height: 0;
   aspect-ratio: auto;
+  border: 0;
   border-radius: 0;
   background: #000;
+  box-shadow: none;
 }
 /* Single watch row. Its empty bounds never intercept the embedded player. */
 .watch-bar {
diff --git a/public/theme.css b/public/theme.css
index 4106798..3be1db8 100644
--- a/public/theme.css
+++ b/public/theme.css
@@ -1,63 +1,112 @@
 :root {
   color-scheme: dark;
-  --background-primary: #11151C;
-  --background-secondary: #1B222D;
-  --text-primary: #F1F5F9;
-  --text-secondary: #B6C2D3;
-  --action-primary: #93B9FF;
-  --action-text: #101827;
+  --background-primary: #0D1224;
+  --background-secondary: #151C34;
+  --surface-elevated: #1C2645;
+  --surface-glass: rgb(15 22 43 / 84%);
+  --canvas-atmosphere:
+    radial-gradient(120% 78% at 14% -8%, rgb(96 165 250 / 20%) 0%, transparent 56%),
+    radial-gradient(88% 64% at 92% 4%, rgb(244 143 177 / 14%) 0%, transparent 52%),
+    radial-gradient(96% 70% at 50% 108%, rgb(56 189 248 / 12%) 0%, transparent 58%),
+    linear-gradient(180deg, #0C1226 0%, #101730 52%, #0D1325 100%);
+  --text-primary: #F4F7FC;
+  --text-secondary: #B5C4E0;
+  --action-primary: #7CC4FF;
+  --action-primary-hover: #9AD4FF;
+  --action-text: #0A1426;
+  --accent-soft: rgb(124 196 255 / 15%);
+  --accent-sakura: #F9A8D4;
   --focus: var(--action-primary);
-  --status-success: #86EFAC;
-  --status-warning: #FCD34D;
-  --status-error: #FDA4AF;
-  --control-border: #78818C;
-  --card-border: color-mix(in srgb, var(--text-secondary) 27%, transparent);
+  --status-success: #7AE8B4;
+  --status-warning: #FBD36B;
+  --status-error: #FF94A8;
+  --control-border: #4B5D86;
+  --card-border: color-mix(in srgb, #9CC0F5 22%, transparent);
+  --card-highlight: inset 0 1px 0 rgb(255 255 255 / 7%);
+  --shadow-card: 0 10px 28px rgb(4 8 20 / 34%);
+  --shadow-popover: 0 14px 32px rgb(3 7 18 / 48%);
+  --radius-sm: 8px;
+  --radius-md: 12px;
+  --radius-lg: 16px;
+  --motion-fast: 150ms cubic-bezier(.22, 1, .36, 1);
   color: var(--text-primary);
   background: var(--background-primary);
-  font: 16px/1.5 system-ui, "Segoe UI", sans-serif;
+  font: 16px/1.52 system-ui, "Segoe UI", "Hiragino Sans", "Meiryo", sans-serif;
+  -webkit-font-smoothing: antialiased;
 }

 /* Keep controls dark against the movie, including on light desktops. */
 @media (prefers-color-scheme: light) {
   :root:not(:has(#study-workspace:fullscreen)) {
     color-scheme: light;
-    --background-primary: #F6F8FB;
-    --background-secondary: #FFFFFF;
-    --text-primary: #172033;
-    --text-secondary: #475569;
-    --action-primary: #1D4ED8;
+    --background-primary: #EFF5FC;
+    --background-secondary: #FCFDFE;
+    --surface-elevated: #F4F8FE;
+    --surface-glass: rgb(252 253 254 / 88%);
+    --canvas-atmosphere:
+      radial-gradient(110% 72% at 12% -6%, rgb(125 211 252 / 34%) 0%, transparent 56%),
+      radial-gradient(84% 60% at 92% 0%, rgb(251 207 232 / 26%) 0%, transparent 50%),
+      radial-gradient(90% 66% at 50% 108%, rgb(191 219 254 / 28%) 0%, transparent 58%),
+      linear-gradient(180deg, #EAF3FD 0%, #F4F8FD 48%, #EEF4FC 100%);
+    --text-primary: #17213A;
+    --text-secondary: #485776;
+    --action-primary: #1D5BD6;
+    --action-primary-hover: #174CB8;
     --action-text: #FFFFFF;
-    --status-success: #166534;
-    --status-warning: #92400E;
-    --status-error: #B91C1C;
-    --control-border: #7E8893;
+    --accent-soft: rgb(29 91 214 / 10%);
+    --accent-sakura: #DB2777;
+    --status-success: #146C43;
+    --status-warning: #9A5508;
+    --status-error: #C01E38;
+    --control-border: #8A9BB8;
+    --card-border: color-mix(in srgb, #2B4A84 16%, transparent);
+    --card-highlight: inset 0 1px 0 rgb(255 255 255 / 92%);
+    --shadow-card: 0 8px 24px rgb(22 44 92 / 8%), 0 1px 2px rgb(22 44 92 / 5%);
+    --shadow-popover: 0 14px 32px rgb(20 40 84 / 16%);
   }
 }

 * { box-sizing: border-box; }
 [hidden] { display: none !important; }
 body, h1, h2, h3, p { margin: 0; }
+body {
+  min-height: 100dvh;
+  background: var(--canvas-atmosphere);
+  background-color: var(--background-primary);
+  background-attachment: fixed;
+}
 label, legend { font-weight: 600; }

 .card {
   padding: 18px;
   min-width: 0;
   border: 1px solid var(--card-border);
-  border-radius: 12px;
+  border-radius: var(--radius-lg);
   background: var(--background-secondary);
+  box-shadow: var(--card-highlight), var(--shadow-card);
 }

 input, textarea, select, button, .button {
   min-width: 0;
   border: 1px solid var(--control-border);
-  border-radius: 6px;
+  border-radius: var(--radius-sm);
   font: inherit;
   color: inherit;
+  transition:
+    background-color var(--motion-fast),
+    border-color var(--motion-fast),
+    color var(--motion-fast),
+    box-shadow var(--motion-fast),
+    transform var(--motion-fast);
 }

 input, textarea, select {
-  padding: 8px 10px;
-  background: var(--background-primary);
+  padding: 8px 11px;
+  background: var(--surface-elevated);
+}
+
+input:hover:not(:disabled), textarea:hover:not(:disabled), select:hover:not(:disabled) {
+  border-color: color-mix(in srgb, var(--focus) 65%, var(--control-border));
 }

 input::placeholder, textarea::placeholder { color: var(--text-secondary); }
@@ -65,21 +114,44 @@ input[type="checkbox"] { accent-color: var(--action-primary); }

 button, .button {
   display: inline-block;
-  padding: 8px 12px;
-  background: var(--background-primary);
+  padding: 8px 13px;
+  background: var(--surface-elevated);
   cursor: pointer;
   text-decoration: none;
+  font-weight: 500;
 }

 .primary {
-  background: var(--action-primary);
+  background-color: var(--action-primary);
+  background-image: linear-gradient(
+    180deg,
+    rgb(255 255 255 / 14%) 0%,
+    rgb(255 255 255 / 0%) 100%
+  );
   color: var(--action-text);
-  border-color: var(--action-primary);
-  font-weight: 600;
+  border-color: color-mix(in srgb, var(--action-primary) 82%, transparent);
+  font-weight: 650;
+  box-shadow: 0 2px 10px color-mix(in srgb, var(--action-primary) 28%, transparent);
 }

-button:hover:not(:disabled), .button:hover { border-color: var(--focus); }
-.primary:hover:not(:disabled) { text-decoration: underline; }
+button:hover:not(:disabled), .button:hover {
+  border-color: var(--focus);
+  background: color-mix(in srgb, var(--focus) 10%, var(--surface-elevated));
+}
+button:active:not(:disabled), .button:active {
+  transform: translateY(1px);
+}
+.primary:hover:not(:disabled) {
+  background-color: var(--action-primary-hover);
+  background-image: linear-gradient(
+    180deg,
+    rgb(255 255 255 / 18%) 0%,
+    rgb(255 255 255 / 0%) 100%
+  );
+  border-color: var(--action-primary-hover);
+  box-shadow: 0 4px 14px color-mix(in srgb, var(--action-primary) 36%, transparent);
+  text-decoration: none;
+}
 button:disabled { cursor: default; opacity: .54; }
 :focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 [aria-invalid="true"] { border-color: var(--status-error); }
@@ -93,3 +165,8 @@ button:disabled { cursor: default; opacity: .54; }
 .success { --status-accent: var(--status-success); color: var(--text-primary); }
 .warning { --status-accent: var(--status-warning); color: var(--text-primary); }
 .error { --status-accent: var(--status-error); color: var(--status-error); }
+
+@media (prefers-reduced-motion: reduce) {
+  input, textarea, select, button, .button { transition: none; }
+  button:active:not(:disabled), .button:active { transform: none; }
+}
diff --git a/tests/m0_cases.js b/tests/m0_cases.js
index dffa703..211081f 100644
--- a/tests/m0_cases.js
+++ b/tests/m0_cases.js
@@ -1089,10 +1089,10 @@ test('Theme: popup fits a 360px viewport with a YouTube link over 200 characters
 });

 const PALETTES = {
-  light: ['#F6F8FB', '#FFFFFF', '#172033', '#475569', '#1D4ED8', '#FFFFFF',
-    '#1D4ED8', '#166534', '#92400E', '#B91C1C'],
-  dark: ['#11151C', '#1B222D', '#F1F5F9', '#B6C2D3', '#93B9FF', '#101827',
-    '#93B9FF', '#86EFAC', '#FCD34D', '#FDA4AF'],
+  light: ['#EFF5FC', '#FCFDFE', '#17213A', '#485776', '#1D5BD6', '#FFFFFF',
+    '#1D5BD6', '#146C43', '#9A5508', '#C01E38'],
+  dark: ['#0D1224', '#151C34', '#F4F7FC', '#B5C4E0', '#7CC4FF', '#0A1426',
+    '#7CC4FF', '#7AE8B4', '#FBD36B', '#FF94A8'],
 };
 const THEME_TOKENS = ['background-primary', 'background-secondary', 'text-primary', 'text-secondary',
   'action-primary', 'action-text', 'focus', 'status-success', 'status-warning', 'status-error'];
```