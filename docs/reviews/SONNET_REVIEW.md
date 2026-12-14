# Review Claude · Bỏ nút Tắt CC trùng YouTube

Nền 032f716. Chờ review. Nhật ký ở mục 9.72 của docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md.

- Gỡ nút **Tắt CC** và thông báo đi kèm khỏi Elis. Điều khiển thủ công dùng nút CC của YouTube. Chức năng **Ẩn chữ / Hiện chữ** điều khiển phụ đề Elis. Giữ lệnh của chế độ học dùng để hạn chế hai lớp chữ và tránh lộ đáp án.
- Khi mở **Tùy chọn học** ở toàn màn hình, tiêu điểm vào tác vụ đang chọn hoặc mục **Phụ đề Elis** nếu chưa có tác vụ.
- Ca liên quan 9/9, build 48 tệp, hồi quy Chrome và Edge 261/261 mỗi trình duyệt với hạn chờ cục bộ 90 giây. Ca kiểm tra thay đổi nút và tiêu điểm dùng fixture. Chưa thử lại với YouTube thật.

## Câu hỏi review

Có đường nào còn phụ thuộc nút cũ, hoặc mở Tùy chọn học mà tiêu điểm không vào được một điều khiển hiển thị? Nếu có, ghi cách tái hiện.

## Diff mã và test so với 032f716

```diff
diff --git a/public/study.html b/public/study.html
index c638790..2c8bc7a 100644
--- a/public/study.html
+++ b/public/study.html
@@ -520,9 +520,7 @@
           </div>
           <div class="row captions">
             <button id="mode-prepare" type="button" aria-pressed="true">Chuẩn bị nội dung</button>
-            <button id="hide-captions" type="button" disabled>Tắt CC</button>
             <a id="link-bbc-ipa" class="button" href="https://www.bbc.co.uk/learningenglish/english/features/pronunciation" target="_blank" rel="noopener noreferrer">Học IPA (BBC)</a>
-            <p id="captions-status" role="status"></p>
             <details id="caption-settings">
               <summary>Phụ đề Elis</summary>
               <div class="tool-form">
diff --git a/src/study.js b/src/study.js
index 846b435..075b948 100644
--- a/src/study.js
+++ b/src/study.js
@@ -57,7 +57,6 @@ const stepSrt = details('step-srt');
 const stepEpisode = details('step-episode');
 const stepTranslate = details('step-translate');
 const original = /** @type {HTMLAnchorElement} */ (element('open-original'));
-const captionsButton = /** @type {HTMLButtonElement} */ (element('hide-captions'));
 const learningFullscreen = button('learning-fullscreen');
 const fullscreenControlsToggle = button('fullscreen-controls-toggle');
 const videoControls = element('video-controls');
@@ -73,7 +72,6 @@ const frameControls = createFrameControls({
 });
 const logOutput = /** @type {HTMLTextAreaElement} */ (element('log-output'));
 const playerStatus = element('player-status');
-const captionsStatus = element('captions-status');
 const playerEmbed = element('player-embed');
 const player = new YouTubePlayer(playerEmbed, onPlayerEvent);
 const gemini = createGeminiConnector({
@@ -215,7 +213,6 @@ function record(event) {
 }

 function renderTransport() {
-  captionsButton.disabled = !player.ready;
   syncLearningFullscreen();
   const canReplay = player.ready && !reportedAnotherVideo;
   if (canReplayCue !== canReplay) {
@@ -258,7 +255,8 @@ fullscreenControlsToggle.addEventListener('click', () => {
   setFullscreenControlsOpen(open);
   if (open) {
     const activeTask = videoControls.querySelector('#learning-modes:not([hidden]) [aria-pressed="true"]:not([hidden])');
-    (activeTask instanceof HTMLElement ? activeTask : captionsButton).focus({ preventScroll: true });
+    const focusTarget = activeTask ?? videoControls.querySelector('#caption-settings > summary');
+    if (focusTarget instanceof HTMLElement) focusTarget.focus({ preventScroll: true });
   }
 });
 videoControls.addEventListener('click', (event) => {
@@ -1384,7 +1382,6 @@ export async function openVideo(id, source, privacy = false) {
   reportedVideoId = '';
   reportedAnotherVideo = false;
   showStatus(playerStatus, 'Đang kết nối với trình phát YouTube…');
-  showStatus(captionsStatus, '');
   element('player-error-box').hidden = true;
   original.hidden = true;
   original.removeAttribute('href');
@@ -1629,11 +1626,6 @@ element('retry-privacy').addEventListener('click', () => {
   void openVideo(requestedVideoId, launchSource, true);
 });
 original.addEventListener('click', () => record({ type: 'open-original', url: original.href }));
-captionsButton.addEventListener('click', () => {
-  if (!player.hideCaptions()) return;
-  showStatus(captionsStatus, 'Đã gửi lệnh tắt CC.');
-  record({ type: 'hide-captions-requested', currentMs: toMilliseconds(player.currentTime) });
-});
 element('copy-log').addEventListener('click', async () => {
   const status = element('copy-status');
   try {
diff --git a/tests/m0_cases.js b/tests/m0_cases.js
index eae4e6e..15fde36 100644
--- a/tests/m0_cases.js
+++ b/tests/m0_cases.js
@@ -1644,9 +1644,7 @@ test('Study: has no video-form and shows "Mở popup Elis để nạp video" whe
     equal(doc.querySelector('#player p')?.textContent.trim(), 'Mở popup Elis để nạp video');
     equal(doc.getElementById('player-status')?.textContent.trim(), 'Mở popup Elis để nạp video');
     equal(doc.getElementById('player-status')?.classList.contains('warning'), false);
-    const captions = doc.getElementById('hide-captions');
-    equal(captions.textContent.trim(), 'Tắt CC');
-    equal(captions.disabled, true);
+    equal(doc.getElementById('hide-captions'), null);
   }, { width: 1100 });

   await withFixturePage('/study.html?v=%20%20', (study) => {
@@ -1943,23 +1941,17 @@ function studyLog() {
   return JSON.parse(document.getElementById('log-output').value);
 }

-test('Study: Tắt CC sends only a caption command and leaves video playback continuous', () => {
+test('Study: uses YouTube CC without a second button when playback is ready', () => {
   return withStudyPlayer(({ outbound, receive }) => {
-    const captions = document.getElementById('hide-captions');
-    equal(captions.textContent.trim(), 'Tắt CC');
-    equal(captions.disabled, false);
+    equal(document.getElementById('hide-captions'), null);
+    equal(document.getElementById('captions-status'), null);
     receive({ event: 'infoDelivery', info: { currentTime: 50, playerState: 1 } });
     const sent = outbound.length;
-    captions.click();
     receive({ event: 'infoDelivery', info: { currentTime: 56, playerState: 1 } });
     receive({ event: 'infoDelivery', info: { currentTime: 72, playerState: 1 } });
-    sequence(outbound.slice(sent).map(({ func, args }) => [func, args]), [
-      ['setOption', ['captions', 'track', {}]],
-    ]);
+    equal(outbound.slice(sent).some(({ func }) => ['pauseVideo', 'seekTo'].includes(func)), false);
     equal(document.getElementById('position').textContent, formatTime(72000));
     equal(document.getElementById('transport-state').textContent, 'Đang phát');
-    equal(studyLog().at(-1).type, 'hide-captions-requested');
-    equal(studyLog().at(-1).currentMs, 50000);
   });
 });

diff --git a/tests/m1_cases.js b/tests/m1_cases.js
index 9cc33a4..547ec9c 100644
--- a/tests/m1_cases.js
+++ b/tests/m1_cases.js
@@ -845,7 +845,6 @@ test('M1 Study: requests permission on click, preserves saved data on denial and
     equal([transcript.permissions.length, transcript.injections.length], [1, 0]);
     playerEvent(page, { event: 'onReady' });
     equal(doc.querySelector('#player-error-box').hidden, true);
-    equal(doc.querySelector('#hide-captions').disabled, false);
     equal((await library.getVideo(VIDEO_A)).srt, null);
     equal(await library.getVideo(VIDEO_B), old);
     equal(doc.querySelector(MANUAL_SRT), null);
@@ -884,7 +883,6 @@ test('M1 Study: retries missing English captions, an empty transcript and a load
     equal(/tiếng Anh/i.test(error.textContent), true);
     await waitFor(doc, () => doc.querySelector('#player-embed').firstElementChild);
     playerEvent(page, { event: 'onReady' });
-    equal(doc.querySelector('#hide-captions').disabled, false);

     transcript.meta = englishMetadata;
     transcript.read = (id) => ({ id, rows: [] });
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index b15b57e..1f66465 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -669,8 +669,7 @@ test('M1 Đợt 2 study: opens the current step and preserves drafts and preview
       await waitFor(doc, () => !grant.hidden && !grant.disabled);
       equal(openSteps(), [true, false, false]);
       equal(summaries(), ['Chưa nạp', 'Cần lấy phụ đề trước', 'Cần có phụ đề và chọn tập trước']);
-      equal([cueCard.hidden, byId('log-details').open, byId('hide-captions').classList.contains('primary')],
-        [true, false, false]);
+      equal([cueCard.hidden, byId('log-details').open], [true, false]);
       equal(byId('copy-log').textContent, 'Sao chép log kỹ thuật');
       equal(grant.textContent, 'Lấy phụ đề');
       equal(fetchSubtitles.disabled, true);
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 3bb8bd6..cce5150 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1472,6 +1472,11 @@ test('Fix 03 DOM & phụ đề: không che bánh răng YouTube, ẩn không ch
       // Fullscreen enter, Study Options pinned open, Escape closes menu then exits fullscreen cleanly.
       fsBtn.click();
       equal([doc.fullscreenElement === workspace, controlsToggle.hidden], [true, false]);
+      byId('learning-modes').hidden = true;
+      controlsToggle.click();
+      equal(doc.activeElement === doc.querySelector('#caption-settings > summary'), true);
+      controlsToggle.click();
+      byId('learning-modes').hidden = false;
       controlsToggle.click();
       equal([videoControls.hidden, dock.dataset.open], [false, 'true']);
       workspace.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
```
