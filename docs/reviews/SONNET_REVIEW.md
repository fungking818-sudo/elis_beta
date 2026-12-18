# Elis · V3a · Bài dở và điểm quay lại

**Chờ Claude review** · Nền `fbf87de` · Nhánh `codex/elis-study-ui-draft`. Đọc gói này và chỉ báo lỗi có đường tái hiện, tác động và cách kiểm tra. Phân biệt nhận định từ diff với kiểm thử đã chạy.

## Điều kiện và bằng chứng

**V3a trên nền `fbf87de`**. `src/study/learning.js` tách luyện lẻ khỏi vị trí tuần tự, giữ điểm quay về từ ôn theo tập và nguồn, đợi kết quả ghi Lưu vị trí trước khi báo thành công. Không đổi định dạng dữ liệu. Các ca mới nằm trong `tests/m2a_cases.js`, `tests/m2b1_cases.js`, `tests/m2b2_cases.js`. Cập nhật `tests/m1_dot2_cases.js` để đi từ đoạn tuần tự đầu đến cuối sau luyện lẻ. Thay chờ cố định 60 ms của ca bỏ qua bằng kiểm tra bản ghi đã lưu.

**Kiểm tra**. 7/7 ca liên quan đạt. Build 50 tệp, Chrome và Edge 273/273 mỗi trình duyệt trên dữ liệu mô phỏng, hạn chờ cục bộ 240 giây. Chưa đối chiếu trên YouTube thật, đặc biệt khi quảng cáo xen lúc rời ôn. Không gửi lệnh tua vào quảng cáo. Chưa kiểm tay hai cửa sổ cùng lưu một mốc.

Kiểm tra bài dở ở 5, luyện lẻ 42 rồi kiểm tra và mở lại phải về 5. Nháp nhóm chưa nộp vẫn mở lại từ nhóm đó. Rời ôn phải về đúng bài hoặc đúng mốc và trạng thái phim. Mốc lưu lỗi giữ bản tốt trước, kết quả muộn không được theo sang tập mới.

## Câu hỏi

1. Còn đường ghi nào khi luyện lẻ cập nhật con trỏ tuần tự không?
2. Khi đổi nguồn lúc đang lưu hoặc đang ôn, có thể báo thành công nhầm hay tua sai video không? Dùng `artifacts/local/verification/ui_checks_local.py all` do vượt hạn của bộ chạy chuẩn. Edge chạy lại với kết nối nội bộ dùng lại được và tắt giới hạn chạy nền.

## Diff mã và kiểm thử

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index 89117a0..88dc374 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -282,6 +282,10 @@ export function createLearningView({
   const draftWrites = new Map();
   const dictationAttempts = new Map();
   const dictationPositions = new Map();
+  // A one-off exercise shares the answer store, never the sequential cursor.
+  let quickPractice = false;
+  let reviewOrigin = null;
+  let positionWrite = 0;
   const reviewStates = new Map();
   const retellStates = new Map();
   const retellNudgedScopes = new Set();
@@ -2303,7 +2307,7 @@ export function createLearningView({
     clearHintOutput();
     selectedAnswerWord = '';
     selected = cue ?? null;
-    if (mode === 'dictation' && selected) dictationPositions.set(scope, selected.id);
+    if (mode === 'dictation' && !quickPractice && selected) dictationPositions.set(scope, selected.id);
     cuePosition.textContent = mode === 'review'
       ? (selected && reviewQueue.length ? `${reviewIndex + 1} / ${reviewQueue.length}` : '0 / 0')
       : (selected ? `${dictationItems.indexOf(selected) + 1} / ${dictationItems.length}` : '');
@@ -2588,7 +2592,10 @@ export function createLearningView({
     }
     video = nextVideo;
     episode = nextEpisode;
-    savedPosition = nextVideo?.studyProgress?.savedPosition ?? null;
+    const storedPosition = nextVideo?.studyProgress?.savedPosition ?? null;
+    if (videoChanged || !savedPosition || !storedPosition || storedPosition.savedAt >= savedPosition.savedAt) {
+      savedPosition = storedPosition;
+    }
     const key = nextCues.length ? `${video.videoId}/${episode.id}/${episode.srtVersion}/${episode.startCueId}/${episode.endCueId}` : '';
     if (videoChanged) {
       watchMoreMenu.close();
@@ -2620,6 +2627,10 @@ export function createLearningView({
       }
     }
     if (key !== scope) {
+      quickPractice = false;
+      reviewOrigin = null;
+      positionWrite++;
+      if (savedPositionStatus) savedPositionStatus.hidden = true;
       watchMoreMenu.close();
       sidebarMoreMenu.close();
       invalidateRetellAi({ clearResult: false, closePreview: true });
@@ -2745,7 +2756,7 @@ export function createLearningView({
     renderMode();
   }

-  async function persist(change, trackKey = null) {
+  async function persist(change, trackKey = null, isCurrent = undefined) {
     if (!video) return;
     const targetVideoId = video.videoId;
     const targetScope = scope;
@@ -2758,10 +2769,7 @@ export function createLearningView({
       renderSaveStatus();
     }
     try {
-      const write = writeQueue.then(
-        () => saveProgress(targetVideoId, payload),
-        () => saveProgress(targetVideoId, payload),
-      );
+      const write = writeQueue.then(() => saveProgress(targetVideoId, payload, { isCurrent }));
       writeQueue = write.catch(() => {});
       const saved = await write;
       if (attempt) attempt.status = 'Đã lưu';
@@ -2781,7 +2789,7 @@ export function createLearningView({
   function persistDictationDelta(cueId, delta) {
     if (!episode || !video) return;
     void persist({
-      dictationCueId: cueId,
+      ...(!quickPractice ? { dictationCueId: cueId } : {}),
       dictationAttempt: { cueId, ...delta },
     }, `dictation:${cueId}`);
   }
@@ -2820,27 +2828,34 @@ export function createLearningView({
     renderTasks();
   }

-  function saveCurrentPosition() {
+  async function saveCurrentPosition() {
     if (!episode || !video || !cues.length) return;
     const targetCue = (mode === 'understand' ? playing : selected) ?? cues[0];
     if (!targetCue) return;
     const sourceCueId = targetCue.anchorCueId ?? targetCue.id;
     const timeMs = mode === 'understand' && currentMs !== null ? currentMs : targetCue.startMs;
-    savedPosition = {
+    const request = ++positionWrite;
+    const targetScope = scope;
+    const isCurrent = () => request === positionWrite && scope === targetScope;
+    const position = {
       episodeId: episode.id,
       srtVersion: episode.srtVersion,
       cueId: sourceCueId,
       timeMs,
-      savedAt: Date.now(),
     };
-    void persist({
-      savedPosition: {
-        episodeId: episode.id,
-        srtVersion: episode.srtVersion,
-        cueId: sourceCueId,
-        timeMs,
-      },
-    });
+    if (savedPositionStatus) {
+      savedPositionStatus.textContent = 'Đang lưu vị trí…';
+      savedPositionStatus.hidden = false;
+    }
+    const saved = await persist({ savedPosition: position }, null, isCurrent);
+    if (!isCurrent()) return;
+    const confirmed = saved?.studyProgress?.savedPosition;
+    if (!confirmed || saved.videoId !== video.videoId ||
+        !Object.entries(position).every(([key, value]) => confirmed[key] === value)) {
+      if (savedPositionStatus) savedPositionStatus.textContent = 'Chưa lưu được vị trí. Hãy thử lại.';
+      return;
+    }
+    savedPosition = confirmed;
     renderSavedPositionControls();
     if (savedPositionStatus) {
       savedPositionStatus.textContent = `Đã lưu vị trí: ${episode.title} · Câu ${cues.findIndex(c => c.id === sourceCueId) + 1}.`;
@@ -2903,7 +2918,7 @@ export function createLearningView({
     if (running || [1, 3].includes(player.playerState)) pauseForNavigation();
     renderSelected(cue);
     if (player.ready && !player.isAd) player.seekTo(cue.startMs / 1000);
-    if (mode === 'dictation') void persist({ dictationCueId: cue.id });
+    if (mode === 'dictation' && !quickPractice) void persist({ dictationCueId: cue.id });
   }

   function replay() {
@@ -2990,6 +3005,7 @@ export function createLearningView({
     const targetCue = findDictationItem(dictationItems, playing.id) ?? playing;
     closeConfirm();
     clearSeekPending();
+    quickPractice = true;
     mode = 'dictation';
     cancelPlayback('mode-change');
     player.hideCaptions();
@@ -2998,20 +3014,32 @@ export function createLearningView({
     drawer.setOpen(true);
     startPractice();
     input.focus({ preventScroll: true });
-    void persist({ mode: 'dictation', dictationCueId: targetCue.id });
+    void persist({ mode: 'dictation' });
   }

   function returnToWatch(resumeCue = selected) {
     closeConfirm();
     clearSeekPending();
     const wasDictating = mode === 'dictation';
+    const origin = mode === 'review' ? reviewOrigin : null;
+    reviewOrigin = null;
+    quickPractice = false;
     mode = 'understand';
     cancelPlayback('mode-change');
     navigationPausePending = false;
     player.hideCaptions();
     renderMode();
     void persist({ mode: 'understand' });
-    if (wasDictating && resumeCue && player.ready && !player.isAd) {
+    if (origin?.timeMs != null && player.ready && !player.isAd) {
+      if (!origin.playing) pauseForNavigation();
+      const sent = origin.playing ? player.playSegment(origin.timeMs / 1000) : player.seekTo(origin.timeMs / 1000);
+      if (sent) {
+        watchOffsetFloorMs = origin.timeMs;
+        renderedTime = undefined;
+        if (origin.timeMs !== currentMs) armSeek(currentMs, origin.timeMs);
+        else showCaption();
+      }
+    } else if (wasDictating && resumeCue && player.ready && !player.isAd) {
       const durationMs = player.duration !== null && player.duration > 0 ? Math.round(player.duration * 1000) : null;
       const resumeMs = durationMs ? Math.min(resumeCue.endMs, durationMs) : resumeCue.endMs;
       watchOffsetFloorMs = resumeMs;
@@ -3032,19 +3060,28 @@ export function createLearningView({
     closeConfirm();
     clearSeekPending();
     const wasPracticing = practicesCue();
+    const fromReview = mode === 'review' ? reviewOrigin : null;
+    reviewOrigin = value === 'review' ? {
+      cueId: mode === 'dictation' ? selected?.id : null,
+      quick: quickPractice,
+      timeMs: mode === 'understand' && !player.isAd ? currentMs : null,
+      playing: lastPlayerState === 1,
+    } : null;
     mode = value;
     const running = cancelPlayback('mode-change');
     if (running || (wasPracticing || practicesCue()) && [1, 3].includes(player.playerState)) pauseForNavigation();
     if (mode !== 'prepare') player.hideCaptions();
     if (mode === 'dictation') {
-      const cueId = dictationPositions.get(scope);
+      quickPractice = Boolean(fromReview?.quick);
+      const cueId = fromReview?.cueId ?? dictationPositions.get(scope);
       renderSelected(findDictationItem(dictationItems, cueId) ?? dictationItems[0]);
+      if (fromReview?.cueId) drawer.setOpen(true);
     } else if (mode === 'review') {
       loadReviewQueue(true);
       drawer.setOpen(true);
     }
     renderMode();
-    if (mode === 'dictation') {
+    if (mode === 'dictation' && !quickPractice) {
       const targetId = dictationPositions.get(scope) ?? selected?.id;
       void persist(targetId ? { mode, dictationCueId: targetId } : { mode });
     } else {
diff --git a/tests/m1_dot2_cases.js b/tests/m1_dot2_cases.js
index ac37c01..c6e71df 100644
--- a/tests/m1_dot2_cases.js
+++ b/tests/m1_dot2_cases.js
@@ -354,6 +354,12 @@ test('Study corrections: switching watch and dictation in fullscreen keeps capti
       expect(replay.compareDocumentPosition(input) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Replay must precede the editor');
       expect(input.compareDocumentPosition(previous) & page.Node.DOCUMENT_POSITION_FOLLOWING, 'Navigation must follow the editor');
       equal([input.placeholder, byId('learning-enter-hint').hidden, replay.classList.contains('primary')], ['Gõ những gì bạn nghe được…', false, true]);
+      // Practising the second cue from the film did not advance the sequential exercise.
+      equal(byId('learning-position').textContent, '1 / 3');
+      byId('learning-next').click();
+      equal(byId('dictation-confirm').hidden, false);
+      byId('dictation-confirm-yes').click();
+      equal(byId('learning-position').textContent, '2 / 3');
       byId('learning-next').click();
       equal(byId('dictation-confirm').hidden, false);
       byId('dictation-confirm-yes').click();
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index 1e7e825..71b0076 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -199,6 +199,90 @@ test('Đợt 2a.2: ±5s seek clamps to video bounds, bilingual toggle persists i
     }
   }));

+test('V3a: delayed saves report only the latest request and never follow an episode or video switch', async () => {
+  const frame = document.createElement('iframe');
+  document.body.append(frame);
+  try {
+    const doc = frame.contentWindow.document;
+    doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+    const el = id => doc.getElementById(id);
+    const writes = [];
+    const learning = createLearningView({
+      document: doc, player: { ready: true, isAd: false, playerState: 2, hideCaptions() {} },
+      saveProgress: (videoId, payload) => new Promise(resolve => writes.push(() => resolve({
+        videoId, studyProgress: { savedPosition: { ...payload.savedPosition, savedAt: Date.now() } },
+      }))), selectEpisode: async () => {},
+    });
+    const { cues } = parseSrt(makeSrt(['First.', 'Second.']));
+    const context = (videoId, id) => {
+      const ep = { id, title: id, startCueId: 'cue-1', endCueId: 'cue-2', startMs: 2000, endMs: 5500, srtVersion: 1 };
+      learning.setContext({ videoId, srt: { version: 1, cues }, episodes: [ep],
+        studyProgress: { mode: 'understand', episodes: {} } }, ep, cues);
+    };
+    const press = currentTime => {
+      learning.observe({type: 'telemetry', currentTime, playerState: 2, videoId: VIDEO_A, isAd: false}, true);
+      el('save-position').click();
+    };
+    const status = el('saved-position-status');
+    const tick = () => new Promise(resolve => setTimeout(resolve, 0));
+    context(VIDEO_A, 'ep-1');
+    press(2.25);
+    await tick();
+    press(4.2);
+    writes.shift()();
+    await tick();
+    expect(!status.textContent.includes('Đã lưu'), 'Old write reported success');
+    writes.shift()();
+    await tick();
+    expect(status.textContent.includes('Câu 2'), status.textContent);
+    for (const [id, ep] of [[VIDEO_A, 'ep-2'], [VIDEO_B, 'ep-1']]) {
+      press(2.3);
+      await tick();
+      context(id, ep);
+      writes.shift()();
+      await tick();
+      equal([status.hidden, el('restore-position').hidden], [true, true]);
+    }
+  } finally { frame.remove(); }
+});
+
+test('V3a: return from review to a quick practice group without losing the sequential position', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Start here.', "I don't know", 'what to say.', 'Review me.'])), { fileName: YOUTUBE_TRANSCRIPT_LABEL });
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Groups', startCueId: 'cue-1', endCueId: 'cue-4' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId, srtVersion: 1, dictationCueId: 'cue-1',
+      reviewUpdate: { cueId: 'cue-4', starred: true } });
+    await open(async page => {
+      const el = id => page.document.getElementById(id);
+      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { videoData: { video_id: VIDEO_A }, currentTime: 6.7, duration: 20, playerState: 2 } });
+      el('practice-here').click();
+      equal(el('learning-position').textContent, '2 / 3');
+      el('learning-draft').value = 'I dont know';
+      el('learning-draft').dispatchEvent(new page.Event('input', { bubbles: true }));
+      el('mode-review').click();
+      equal(el('learning-position').textContent, '1 / 1');
+      el('mode-dictation').click();
+      equal([el('learning-position').textContent, el('learning-draft').value], ['2 / 3', 'I dont know']);
+      el('mode-understand').click();
+      el('mode-dictation').click();
+      equal(el('learning-position').textContent, '1 / 3');
+      equal(el('learning-draft').value, '');
+      for (let i = 0; i < 60; i++) {
+        const saved = (await library.getVideo(VIDEO_A)).studyProgress;
+        const progress = saved.episodes[episodeId];
+        if (saved.mode === 'dictation' && progress.dictation?.['grp:v1:cue-2+cue-3']?.value === 'I dont know') {
+          equal(progress.dictationCueId, 'cue-1');
+          return;
+        }
+        await new Promise(resolve => setTimeout(resolve, 20));
+      }
+      throw new Error('Missing unsent group draft');
+    });
+  }));
+
 test('Đợt 2a.3: Luyện đoạn này opens cue 42 while Tiếp tục keeps cue 5, plays one pass then stops, returns to end of 42 and protects video switch', () =>
   withStudy(async ({ library, open, emitPlayer, commands }) => {
     const lines = Array.from({ length: 45 }, (_, i) => i === 40 ? '[Music]' : `Cue number ${i + 1} line.`);
@@ -371,7 +455,14 @@ test('Đợt 2a.4: Làm lại clears only current cue without affecting translat
       byId('learning-next').click();
       byId('dictation-confirm-yes').click();
       equal([byId('mode-understand').getAttribute('aria-pressed'), byId('watch-bar').hidden], ['true', false]);
-      await new Promise(resolve => setTimeout(resolve, 60));
+      // Keep the frame alive until both queued writes (skip, then return) have committed.
+      const deadline = performance.now() + 4000;
+      for (;;) {
+        const { studyProgress } = await library.getVideo(VIDEO_A);
+        if (studyProgress?.mode === 'understand' && studyProgress.episodes[episodeId]?.dictation?.['cue-2']?.skipped) break;
+        if (performance.now() > deadline) throw new Error('Skip and return did not finish saving');
+        await new Promise(resolve => setTimeout(resolve, 20));
+      }
     });

     const after = await library.getVideo(VIDEO_A);
diff --git a/tests/m2b1_cases.js b/tests/m2b1_cases.js
index 1793538..c48082e 100644
--- a/tests/m2b1_cases.js
+++ b/tests/m2b1_cases.js
@@ -116,6 +116,43 @@ async function waitForSaved(library, videoId, check, timeoutMs = 2000) {
   throw new Error(`Timed out waiting for saved state on ${videoId}`);
 }

+test('V3a: quick practice and Enter at 42 preserve sequential draft 5 in memory and after reload', () =>
+  withStudy(async ({ library, open, emitPlayer }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(Array.from({ length: 45 }, (_, i) => 'Line number ' + (i + 1) + '.'))));
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Draft', startCueId: 'cue-1', endCueId: 'cue-45' });
+    await library.saveStudyProgress(VIDEO_A, {
+      mode: 'understand', episodeId, srtVersion: 1, dictationCueId: 'cue-5',
+      dictationAttempt: { cueId: 'cue-5', value: 'Line five' },
+    });
+    for (const firstVisit of [true, false]) await open(async page => {
+      const el = id => page.document.getElementById(id);
+      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      if (firstVisit) {
+        emitPlayer(page, { event: 'infoDelivery', info: {
+          videoData: { video_id: VIDEO_A }, currentTime: 84.3, duration: 120, playerState: 2,
+        } });
+        el('practice-here').click();
+        equal(el('learning-position').textContent, '42 / 45');
+        const input = el('learning-draft');
+        input.value = 'Line number';
+        input.dispatchEvent(new page.Event('input', { bubbles: true }));
+        el('dictation-hint-letter').click();
+        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
+        el('mode-understand').click();
+        const saved = await waitForSaved(library, VIDEO_A, v => v.studyProgress?.mode === 'understand'
+          && v.studyProgress.episodes[episodeId].dictation['cue-42']?.checkedValue === 'Line number');
+        equal(saved.studyProgress.episodes[episodeId].dictationCueId, 'cue-5');
+      }
+      el('mode-dictation').click();
+      equal([el('learning-position').textContent, el('learning-draft').value], ['5 / 45', 'Line five']);
+      await waitForSaved(library, VIDEO_A, v => v.studyProgress.mode === 'dictation');
+      el('mode-understand').click();
+      await waitForSaved(library, VIDEO_A, v => v.studyProgress.mode === 'understand');
+    });
+  }));
+
 test('Đợt 2b.1 dictation analysis: classifies wrong, missing, extra words and punctuation without leaking next word', () => {
   // 1. Missing period is a punctuation error, NEVER a wrong spoken word, and never leaks next word.
   const missingPeriod = analyzeDictation('I am fine. You are right.', 'i am fine you are right.');
diff --git a/tests/m2b2_cases.js b/tests/m2b2_cases.js
index 1fcea61..5eb9c45 100644
--- a/tests/m2b2_cases.js
+++ b/tests/m2b2_cases.js
@@ -131,6 +131,62 @@ const okSummary = () => ({
   missingWords: 0, extraWords: 0, punctuationErrors: 0, complete: true,
 });

+test('V3a: review returns to the original paused or playing time, independent of the manual bookmark', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['One.', 'Two.', 'Three.'])));
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Review', startCueId: 'cue-1', endCueId: 'cue-3' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', episodeId, srtVersion: 1, reviewUpdate: { cueId: 'cue-3', starred: true },
+      savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-2', timeMs: 4200 } });
+    await open(async page => {
+      const el = id => page.document.getElementById(id);
+      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      const tick = (currentTime, playerState) => emitPlayer(page, { event: 'infoDelivery', info: {
+        videoData: { video_id: VIDEO_A }, currentTime, duration: 30, playerState,
+      } });
+      for (const state of [2, 1]) {
+        tick(2.35, state);
+        el('mode-review').click();
+        tick(6.1, 1);
+        const from = commands.length;
+        el('mode-understand').click();
+        const returned = commands.slice(from);
+        equal(returned.find(c => c.func === 'seekTo')?.args, [2.35, true]);
+        equal(returned.some(c => c.func === 'playVideo'), state === 1);
+        if (state === 2) expect(returned.some(c => c.func === 'pauseVideo'), 'Pause when restoring paused film');
+        equal(el('practice-here').disabled, true);
+        tick(2.35, state);
+        equal(el('practice-here').disabled, false);
+      }
+      const saved = await library.getVideo(VIDEO_A);
+      equal(saved.studyProgress.savedPosition.timeMs, 4200);
+      equal(saved.studyProgress.episodes[episodeId].review.cards['cue-3'].nextDueDay, undefined);
+    });
+  }));
+
+test('V3a: a rejected bookmark write keeps the confirmed position after another tab replaces the source', () =>
+  withStudy(async ({ library, open, emitPlayer, commands }) => {
+    const srt = parseSrt(makeSrt(['One.', 'Two.']));
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, srt);
+    const { activeEpisodeId: episodeId } = await library.saveEpisode(VIDEO_A, { title: 'Bookmark', startCueId: 'cue-1', endCueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand', savedPosition: { episodeId, srtVersion: 1, cueId: 'cue-1', timeMs: 2100 } });
+    await open(async page => {
+      const el = id => page.document.getElementById(id);
+      await waitFor(page.document, () => !el('watch-bar').hidden && el('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: {videoData: {video_id: VIDEO_A}, currentTime: 4.3, duration: 10, playerState: 2} });
+      await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Changed.'])));
+      const status = el('saved-position-status');
+      el('save-position').click();
+      expect(!status.textContent.includes('Đã lưu'), 'Premature success before commit');
+      await waitFor(page.document, () => status.textContent.includes('Chưa lưu'));
+      el('restore-position').click();
+      equal(commands.filter(c => c.func === 'seekTo').at(-1)?.args, [2.1, true]);
+    });
+  }));
+
 test('Đợt 2b.2 scheduler: ưu tiên sao/đến hạn/mới, trần 5 mới 10 ôn, giãn ngày khi đúng độc lập, ôn sớm khi sai/👁, tách nghi sai', () => {
   equal([MAX_NEW_PER_DAY, MAX_REVIEW_PER_DAY, REVIEW_INTERVAL_DAYS], [5, 10, [1, 3, 7, 14, 30]]);
   equal(addDays('2026-12-30', 3), '2027-01-02');
```
