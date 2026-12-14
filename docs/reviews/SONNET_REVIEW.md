# Gói Review Claude — Elis: Vá hai ca tua video mục 9.78

- **Trạng thái:** Chờ review (đã commit local, chưa push).
- **Commit nền:** `82739b6`.
- **Tài liệu đối chiếu:** `docs/superpowers/plans/2026-12-06-de-xuat-luong-hoc-gon.md` (mục `9.78`, `9.79`) và `docs/Bugreport.md` (mục `12`).
- **Phạm vi sửa:** `src/study/learning.js`, `tests/m2a_cases.js`, `tests/m2b2_cases.js`, cập nhật kế hoạch mục `9.79`, `Bugreport.md` mục `12` và gói review này. Không sửa `review_977.py`, `review_974.py`, ghép câu, CC hay toàn màn hình.

```text
src/study/learning.js | 80 ++++++++++++++++++++++++++++++++++++++-----
 tests/m2a_cases.js    | 94 +++++++++++++++++++++++++++++++++++++++++++++++++++
 tests/m2b2_cases.js   |  4 ++-
 3 files changed, 168 insertions(+), 10 deletions(-)
```

## 1. Tóm tắt 2 bản vá theo mục 9.78

1. **Chờ xác nhận đích khi mở vị trí đã lưu (`restoreSavedPosition`):**
   - Dùng chung cơ chế `armSeek` / `clearSeekPending` / `watchSeekRetry` như `dispatchConfirmedNoteSeek`, bổ sung `finishSavedPositionSeekStatus` (`activeSavedPositionSeek` / `retrySavedPositionSeek`).
   - Khi đang ở `2.5s` và bấm `Mở vị trí đã lưu` tại `4.0s`: khóa `Luyện đoạn này` và `📌 Note`, hiển thị `Đang mở vị trí đã lưu…`, không báo `Đã mở` sớm và giữ khóa khi còn phản hồi cũ (`2.6s`).
   - Khi xác nhận `4.0s`: cập nhật `watchOffsetFloorMs = 4000`, chữ (`Second.`), `Luyện đoạn này` (`2 / 3`) và `📌 Note` cùng trỏ câu 2, báo `Đã mở vị trí đã lưu`.
   - Đã ở đúng đích thì báo ngay không khóa; quá hạn hiển thị nút Thử lại và khôi phục được; đổi video hủy hẹn giờ sạch. Cập nhật `tests/m2b2_cases.js` bổ sung mẫu xác nhận đích `4.4s` trước khi đòi báo `Đã mở`.
2. **Tua ngắn trên YouTube khi đang tạm dừng (`observe`):**
   - Bổ sung nhánh `pausedSeek = !seekPending && previousMs !== null && previousState === 2 && event.playerState === 2 && sampleMs !== previousMs` để cập nhật `watchOffsetFloorMs = sampleMs` khi người học tua ngắn lúc video đang tạm dừng (ví dụ `3.1s → 4.0s`), giúp hiện `Second.` và vào `2 / 3`, phát tiếp không nhảy ngược câu 1.
   - Không ảnh hưởng trường hợp vừa bấm dừng ở ranh giới phát liên tục (`previousState === 1 → 2`), phản hồi cũ trong lúc `seekPending`, mức bù `500 ms` khi phát liên tục hay nguồn SRT chính xác.

## 2. Kết quả kiểm chứng

| Hạng mục | Kết quả | Chi tiết |
| --- | --- | --- |
| `python scripts/build.py` | **PASS** | `Built and validated 49 files in C:\Elis_Beta\dist` |
| `git diff --check` | **PASS** | Sạch, không có lỗi khoảng trắng/xung đột. |
| `python -X utf8 artifacts/local/verification/review_977.py` (Chrome / Edge) | **5/5 PASS** mỗi trình duyệt | Đạt đủ 5/5 trên Chrome và 5/5 trên Edge. |
| `python -X utf8 artifacts/local/verification/review_974.py` (Chrome / Edge) | **6/6 PASS** mỗi trình duyệt | Giữ vững 6/6 trên Chrome và 6/6 trên Edge. |
| Hồi quy đầy đủ **Chrome** (bản build cuối, hạn chờ cục bộ 90s) | **262/262 PASS** | `33.06s` (gồm ca chính thức `Vá 9.78` trong `tests/m2a_cases.js`). |
| Hồi quy đầy đủ **Edge** (bản build cuối, hạn chờ cục bộ 90s) | **262/262 PASS** | `35.05s`. |

### Phần chưa xác minh
- Hai ca tua kiểm trên trình phát mô phỏng trong fixture; chưa đo tần suất xảy ra phản hồi cũ/tua ngắn khi tạm dừng trên YouTube thật và chưa đo độ lệch âm thanh thực trên video cụ thể của người học.

## 3. Câu hỏi cụ thể nhờ Claude rà soát

1. Trong `src/study/learning.js` (`restoreSavedPosition`), nếu người học bấm `Mở vị trí đã lưu` khi đang ở chế độ `Nghe chép` (`mode !== 'understand'`), `renderSelected` vẫn chọn ngay câu đích còn `armSeek` khóa `Luyện`/`Note` khi ở Xem hiểu. Có cần kiểm thêm tình huống người học chuyển chế độ trong lúc `activeSavedPositionSeek` đang chờ không? (Lưu ý: chuyển chế độ gọi `clearSeekPending()`, vốn gọi `finishSavedPositionSeekStatus('cancelled')` để dọn sạch trạng thái chờ.)
2. Điều kiện `pausedSeek` hiện kiểm `previousState === 2 && event.playerState === 2`. Có tình huống nào YouTube nhúng báo tạm thời `playerState === 3` (buffering) giữa cú tua ngắn lúc đang dừng khiến `previousState` chuyển sang `3` trước khi quay về `2` không?

## 4. Diff đầy đủ mã nguồn và kiểm thử so với `82739b6`

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index 3ec2332..cd4f3e1 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -348,6 +348,10 @@ export function createLearningView({
   let pendingNoteSeek = null;
   let activeNoteSeekLabel = null;
   let retryNoteSeekLabel = null;
+  /** @type {{label: string, targetCueId: string, targetMs: number} | null} */
+  let activeSavedPositionSeek = null;
+  /** @type {{label: string, targetCueId: string, targetMs: number} | null} */
+  let retrySavedPositionSeek = null;
   let watchOffsetFloorMs = null;
   let renderedTime;
   let currentMs = null;
@@ -602,6 +606,36 @@ export function createLearningView({
     }
   }

+  function finishSavedPositionSeekStatus(kind) {
+    if (!activeSavedPositionSeek) {
+      if (kind !== 'timeout') retrySavedPositionSeek = null;
+      return;
+    }
+    const pending = activeSavedPositionSeek;
+    const pendingText = `Đang mở vị trí đã lưu: ${pending.label}…`;
+    activeSavedPositionSeek = null;
+    if (kind === 'timeout') {
+      retrySavedPositionSeek = pending;
+    } else {
+      retrySavedPositionSeek = null;
+    }
+    if (kind === 'arrived') {
+      watchOffsetFloorMs = pending.targetMs;
+      renderedTime = undefined;
+      const targetItem = findDictationItem(dictationItems, pending.targetCueId) ?? cues.find(c => c.id === pending.targetCueId);
+      if (targetItem && mode !== 'understand') renderSelected(targetItem);
+      if (savedPositionStatus && savedPositionStatus.textContent === pendingText) {
+        savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${pending.label}.`;
+        savedPositionStatus.hidden = false;
+      }
+      return;
+    }
+    if (savedPositionStatus && savedPositionStatus.textContent === pendingText) {
+      savedPositionStatus.textContent = '';
+      savedPositionStatus.hidden = true;
+    }
+  }
+
   function notePracticeSnapshotKey(note, sentence) {
     if (!note) return '';
     return `${scope}::${note.id}::${note.revision ?? ''}::${notePracticeDraftVersion}::${sentence}`;
@@ -1914,6 +1948,7 @@ export function createLearningView({

   function armSeek(originMs, targetMs, mustLeaveOrigin = false) {
     finishNoteSeekStatus('cancelled');
+    finishSavedPositionSeekStatus('cancelled');
     document.defaultView.clearTimeout(seekTimer);
     seekPending = true;
     seekTimedOut = false;
@@ -1925,6 +1960,7 @@ export function createLearningView({
       if (!seekPending) return;
       seekTimedOut = true;
       finishNoteSeekStatus('timeout');
+      finishSavedPositionSeekStatus('timeout');
       renderWatchBar();
     }, seekTimeoutMs);
     renderWatchBar();
@@ -2066,6 +2102,7 @@ export function createLearningView({

   function clearSeekPending(reason = 'cancelled') {
     finishNoteSeekStatus(reason === 'arrived' ? 'arrived' : 'cancelled');
+    finishSavedPositionSeekStatus(reason === 'arrived' ? 'arrived' : 'cancelled');
     document.defaultView.clearTimeout(seekTimer);
     seekTimer = null;
     seekPending = false;
@@ -2686,11 +2723,27 @@ export function createLearningView({
     }
     const seekMs = savedPosition.timeMs ?? targetCue.startMs;
     if (!player.ready || player.isAd === true || !player.seekTo(seekMs / 1000)) return;
-    watchOffsetFloorMs = seekMs;
-    renderedTime = undefined;
-    renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
+    const label = `${episode?.title ?? ''} · Câu ${cues.indexOf(targetCue) + 1}`;
+    if (currentMs !== null && seekMs === currentMs) {
+      activeSavedPositionSeek = null;
+      retrySavedPositionSeek = null;
+      watchOffsetFloorMs = seekMs;
+      renderedTime = undefined;
+      renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
+      if (savedPositionStatus) {
+        savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${label}.`;
+        savedPositionStatus.hidden = false;
+      }
+      return;
+    }
+    armSeek(currentMs, seekMs, false);
+    activeSavedPositionSeek = { label, targetCueId: targetCue.id, targetMs: seekMs };
+    retrySavedPositionSeek = null;
+    if (mode !== 'understand') {
+      renderSelected(findDictationItem(dictationItems, targetCue.id) ?? targetCue);
+    }
     if (savedPositionStatus) {
-      savedPositionStatus.textContent = `Đã mở vị trí đã lưu: ${episode?.title ?? ''} · Câu ${cues.indexOf(targetCue) + 1}.`;
+      savedPositionStatus.textContent = `Đang mở vị trí đã lưu: ${label}…`;
       savedPositionStatus.hidden = false;
     }
   }
@@ -2853,15 +2906,22 @@ export function createLearningView({

   watchSeekRetry?.addEventListener('click', () => {
     if (mode !== 'understand' || !seekPending || seekTargetMs === null || !player.ready || player.isAd === true) return;
-    const retryLabel = retryNoteSeekLabel;
+    const retryNoteLabel = retryNoteSeekLabel;
+    const retrySaved = retrySavedPositionSeek;
     if (player.seekTo(seekTargetMs / 1000)) {
       armSeek(seekOriginMs, seekTargetMs, false);
-      if (retryLabel) {
-        activeNoteSeekLabel = retryLabel;
+      if (retryNoteLabel) {
+        activeNoteSeekLabel = retryNoteLabel;
         if (noteQuickStatus) {
-          noteQuickStatus.textContent = `Đang mở đoạn: ${retryLabel}…`;
+          noteQuickStatus.textContent = `Đang mở đoạn: ${retryNoteLabel}…`;
           noteQuickStatus.hidden = false;
         }
+      } else if (retrySaved) {
+        activeSavedPositionSeek = retrySaved;
+        if (savedPositionStatus) {
+          savedPositionStatus.textContent = `Đang mở vị trí đã lưu: ${retrySaved.label}…`;
+          savedPositionStatus.hidden = false;
+        }
       }
     }
   });
@@ -3401,7 +3461,9 @@ export function createLearningView({
       watchOffsetFloorMs = null;
     } else if (sampleMs !== null) {
       currentMs = sampleMs;
-      if (previousMs === null || previousMs - sampleMs >= 300 || sampleMs - previousMs > 1500) {
+      const pausedSeek = !seekPending && previousMs !== null && previousState === 2
+        && event.playerState === 2 && sampleMs !== previousMs;
+      if (previousMs === null || pausedSeek || (!seekPending && (previousMs - sampleMs >= 300 || sampleMs - previousMs > 1500))) {
         watchOffsetFloorMs = sampleMs;
       }
       if (seekPending) {
diff --git a/tests/m2a_cases.js b/tests/m2a_cases.js
index dabb5ae..8ee974b 100644
--- a/tests/m2a_cases.js
+++ b/tests/m2a_cases.js
@@ -1739,3 +1739,97 @@ test('Vá 9.76: siết điều kiện ghép câu, bảo toàn nhóm đã học k
     const savedNotes = (await library.getVideo(VIDEO_B)).notes ?? {};
     expect(Boolean(savedNotes[`${epB}/1/cue-2`]), 'Quick Note at confirmed seek 4.0s must save cue-2');
   }));
+
+test('Vá 9.78: mở vị trí chờ xác nhận đích (khóa Luyện/Note, đã ở đích, quá hạn/thử lại/đổi video) và tua ngắn khi tạm dừng trên YouTube', () =>
+  withLibrary(async (library) => {
+    const ytAdjacent = parseSrt([
+      '1\n00:00:02,000 --> 00:00:04,000\nFirst.',
+      '2\n00:00:04,000 --> 00:00:06,000\nSecond.',
+      '3\n00:00:06,000 --> 00:00:08,000\nThird.',
+    ].join('\n\n'));
+    await library.upsertVideo(VIDEO_A);
+    await library.saveVideoSrt(VIDEO_A, ytAdjacent, { fileName: YOUTUBE_TRANSCRIPT_LABEL });
+    const savedA = await library.saveEpisode(VIDEO_A, { title: 'Tua 978', startCueId: 'cue-1', endCueId: 'cue-3' });
+    const epA = savedA.episodes[0];
+
+    const frame = document.createElement('iframe');
+    document.body.append(frame);
+    try {
+      const doc = frame.contentWindow.document;
+      doc.body.append(doc.importNode(document.getElementById('study-workspace'), true));
+      const byId = id => doc.getElementById(id);
+      const seeks = [];
+      const stubPlayer = {
+        ready: true, isAd: false, playerState: 2, duration: 10,
+        hideCaptions() {}, pause() { return true; },
+        seekTo(s) { seeks.push(s); return true; },
+        playSegment(s) { seeks.push(s); return true; },
+      };
+      const learning = createLearningView({
+        document: doc, player: stubPlayer, saveProgress: async () => {}, selectEpisode: async () => {},
+        seekTimeoutMs: 35,
+      });
+      const videoA = {
+        videoId: VIDEO_A,
+        srt: { version: 1, fileName: YOUTUBE_TRANSCRIPT_LABEL, cues: ytAdjacent.cues },
+        episodes: [epA],
+        studyProgress: {
+          mode: 'understand',
+          savedPosition: { episodeId: epA.id, srtVersion: 1, cueId: 'cue-2', timeMs: 4000 },
+          episodes: {},
+        },
+      };
+      learning.setContext(videoA, epA, ytAdjacent.cues);
+      const emit = (currentTime, playerState = 2) => learning.observe({
+        type: 'telemetry', currentTime, duration: 10, playerState, videoId: VIDEO_A, isAd: false,
+      }, true);
+
+      // 1. Stale 2.6s after restore-position (4.0s) keeps Luyện/Note locked and does not report "Đã mở" yet.
+      emit(2.5, 2);
+      byId('restore-position').click();
+      equal(seeks.at(-1), 4);
+      expect(byId('saved-position-status').textContent.includes('Đang mở'), byId('saved-position-status').textContent);
+      equal([byId('practice-here').disabled, byId('note-quick-save').disabled], [true, true]);
+      emit(2.6, 2);
+      equal([byId('practice-here').disabled, byId('note-quick-save').disabled], [true, true]);
+
+      // Timeout shows Retry; clicking Retry re-sends seekTo(4) and confirming 4.0s unlocks & reports "Đã mở".
+      await new Promise(resolve => setTimeout(resolve, 55));
+      equal([byId('watch-seek-status').hidden, byId('practice-here').disabled], [false, true]);
+      byId('watch-seek-retry').click();
+      equal([seeks.at(-1), byId('watch-seek-status').hidden], [4, true]);
+      emit(4.0, 2);
+      equal([byId('learning-caption').textContent, byId('practice-here').disabled], ['Second.', false]);
+      expect(byId('saved-position-status').textContent.includes('Đã mở'), byId('saved-position-status').textContent);
+
+      // Already at destination (4.0s) reports "Đã mở" immediately without locking.
+      byId('restore-position').click();
+      equal(byId('practice-here').disabled, false);
+      expect(byId('saved-position-status').textContent.includes('Đã mở'), byId('saved-position-status').textContent);
+
+      // 2. Short paused seek on YouTube (3.1s -> 4.0s) shows "Second." and playing forward never jumps back to "First.".
+      emit(2.5, 2);
+      emit(3.1, 2);
+      emit(4.0, 2);
+      equal(byId('learning-caption').textContent, 'Second.');
+      emit(4.2, 1);
+      equal(byId('learning-caption').textContent, 'Second.');
+
+      // Pausing right at continuous boundary (3.8s playing -> 4.2s paused) keeps "First." (does not flicker forward).
+      emit(2.5, 2);
+      emit(3.8, 1);
+      emit(4.2, 2);
+      equal(byId('learning-caption').textContent, 'First.');
+
+      // Switching video while restore seek is pending cancels timeout cleanly.
+      emit(2.5, 2);
+      byId('restore-position').click();
+      const cuesB = [{ id: 'cue-1', startMs: 1000, endMs: 3000, text: 'Beta.' }];
+      const epB = { id: 'ep-b', title: 'B', startCueId: 'cue-1', endCueId: 'cue-1', startMs: 1000, endMs: 3000, srtVersion: 1 };
+      learning.setContext({ videoId: VIDEO_B, srt: { version: 1, cues: cuesB }, episodes: [epB], studyProgress: { mode: 'understand', episodes: {} } }, epB, cuesB);
+      await new Promise(resolve => setTimeout(resolve, 55));
+      equal(byId('watch-seek-status').hidden, true);
+    } finally {
+      frame.remove();
+    }
+  }));
diff --git a/tests/m2b2_cases.js b/tests/m2b2_cases.js
index 4bd8d36..1fcea61 100644
--- a/tests/m2b2_cases.js
+++ b/tests/m2b2_cases.js
@@ -444,7 +444,9 @@ test('Đợt 2b.2 vá: giữ lịch lần nộp đầu trong ngày, khóa trần
       emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 0, duration: 40, playerState: 5, videoData: { video_id: VIDEO_A } } });
       equal(restore.disabled, false);
       restore.click();
-      await waitFor(page.document, () => byId('saved-position-status').textContent.includes('Đã mở'));
       expect(commands.some(c => c.func === 'seekTo' && c.args?.[0] === 4.4), 'Expected seekTo(4.4) on restore');
+      expect(!byId('saved-position-status').textContent.includes('Đã mở'), 'Must wait for seek confirmation before reporting opened');
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 4.4, duration: 40, playerState: 2, videoData: { video_id: VIDEO_A } } });
+      await waitFor(page.document, () => byId('saved-position-status').textContent.includes('Đã mở'));
     }, { width: 1100, today: TODAY });
   }));
```
