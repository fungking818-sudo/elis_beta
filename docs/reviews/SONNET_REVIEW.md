# Gói Review Claude — Elis V7.1 (Vá mục 12: phạm vi `resolveLiveNote` trên nền `4118a79`)

> **Trạng thái:** Chờ review (chưa push — nhánh `codex/elis-study-ui-draft`, nền `4118a79`).
>
> **Khung rà nhanh theo mục 5 kế hoạch:**
> Rà Elis bản vá mục 12 so với `4118a79`, chỉ xét đồng bộ Tổng kết lượt với Sổ ghi chú trong `src/study/learning.js` và ca kiểm mới ở `tests/m2b4_cases.js`. Người học B1 mở rồi đóng Sổ ghi chú ở tab A, tab B sửa Note, sau đó A nộp bài và mở Tổng kết Nghe chép/Ôn tập. Chỉ ra tối đa ba vấn đề ảnh hưởng việc học, xếp theo nguy cơ mất bài, lộ đáp án, sai đoạn rồi mới đến số lần bấm.

## 1. Commit nền & phạm vi thay đổi

- **Commit nền:** `4118a79` (`fix(notes): resolve 4 V7.1 review bugs for slow-save copy/AI, multi-scroll drag cancel, touch pointercancel, and summary warnings`)
- **Tệp sửa trong bản vá mục 12:**
  - `src/study/learning.js`: `resolveLiveNote(note, rerenderTarget)` tra đúng `sessionNotesItems` khi `rerenderTarget === 'summary'` (Tổng kết Nghe chép / Ôn tập) và `notesItems` khi `rerenderTarget === 'notes'` (Sổ ghi chú Xem hiểu), áp dụng cho chọn từ, kéo chọn, đổi mục đích, bỏ cụm `×` và `Cả đoạn`; xóa banner lỗi cũ khi bấm **Tải lại ghi chú**.
  - `tests/m2b4_cases.js`: thêm ca hồi quy `Đợt 2b.4 V7.1 mục 12` kiểm cả Tổng kết Nghe chép lẫn Tổng kết Ôn tập, xung đột thật từ tab B sau khi mở Tổng kết và khôi phục bằng **Tải lại ghi chú**.
- **Không đụng tới:** CSS (`public/study.css` giữ nguyên từ `b4661b9`), HTML, storage schema, manifest, CSP, quyền mạng, Google AI, lịch ôn (`★`), ba script kiểm thử của Codex và 4 tệp kế hoạch ngoài phạm vi.

## 2. Tiêu chí nghiệm thu đã đối chiếu

- [x] `resolveLiveNote` lấy đúng Note theo bảng đang thao tác (`notesItems` cho Xem hiểu, `sessionNotesItems` cho Tổng kết Nghe chép và Ôn tập).
- [x] Giữ nguyên kiểm tra `expectedRevision` trong giao dịch để chặn ghi đè và chép cũ khi tab khác sửa thật sau khi đã mở Tổng kết.
- [x] Bấm **Tải lại ghi chú** nạp bản mới nhất và cho phép sửa tiếp bình thường.
- [x] Cả 3 script độc lập nguyên bản của Codex đạt **15/15 PASS** trên Brave, Chrome và Edge.

## 3. Tóm tắt kiểm thử trên bản build cuối (`dist/`, 55 tệp)

- `python scripts/build.py`: **PASS** (`55 files`).
- Ba script độc lập nguyên bản của Codex (**15/15 PASS** mỗi trình duyệt):
  - `artifacts/local/verification/review_v71_summary.py`: **1/1 PASS** (Brave, Chrome, Edge)
  - `artifacts/local/verification/review_v71_codex.py`: **8/8 PASS** (Brave, Chrome, Edge)
  - `artifacts/local/verification/review_v7_codex.py`: **6/6 PASS** (Brave, Chrome, Edge)
- Hồi quy đầy đủ `artifacts/local/verification/ui_checks_local.py all --dist` (**299 ca**, +1 ca mới `mục 12`):
  - **Brave:** `299 passed, 0 failed`
  - **Chrome:** `299 passed, 0 failed`
  - **Edge:** `299 passed, 0 failed`
- `git diff --check`: **PASS**.
- **Phần chưa xác minh:** Chưa chạy lại YouTube thật, Gemini API thật hoặc chạm tay vật lý trên thiết bị cảm ứng (bản vá chỉ thu hẹp phạm vi tra mảng Note trong `learning.js` và thêm regression test).

## 4. Diff thực tế đầy đủ (`git diff 4118a79 -- src/ tests/`)

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index dba6592..8a17f72 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -1002,10 +1002,9 @@ export function createLearningView({
     host.replaceChildren(bar);
   }

-  function resolveLiveNote(note) {
-    return notesItems.find((n) => n.id === note.id)
-      ?? sessionNotesItems.find((n) => n.id === note.id)
-      ?? note;
+  function resolveLiveNote(note, rerenderTarget) {
+    const list = rerenderTarget === 'summary' ? sessionNotesItems : notesItems;
+    return list.find((n) => n.id === note.id) ?? note;
   }

   function buildInteractiveNoteSelector(note, { statusTarget, rerender, rerenderTarget }) {
@@ -1018,7 +1017,7 @@ export function createLearningView({
       anchorWordIndex: v7PendingAnchor?.noteId === note.id ? v7PendingAnchor.wordIndex : null,
       registerCleanup: (fn) => { v7SelectorCleanups.add(fn); },
       onWordClick: (wordIndex) => {
-        const targetNote = resolveLiveNote(note);
+        const targetNote = resolveLiveNote(note, rerenderTarget);
         v7PendingAnchor = null;
         setV7NoteStatus(statusTarget, '');
         const current = getSelectionStateForNote(targetNote);
@@ -1033,7 +1032,7 @@ export function createLearningView({
         rerender();
       },
       onRangeApply: (startIndex, endIndex) => {
-        const targetNote = resolveLiveNote(note);
+        const targetNote = resolveLiveNote(note, rerenderTarget);
         v7PendingAnchor = null;
         const current = getSelectionStateForNote(targetNote);
         const res = applyRangeInState(current, startIndex, endIndex, v7Brush);
@@ -1051,7 +1050,7 @@ export function createLearningView({
         rerender();
       },
       onGoalClick: (itemId, goal) => {
-        const targetNote = resolveLiveNote(note);
+        const targetNote = resolveLiveNote(note, rerenderTarget);
         setV7NoteStatus(statusTarget, '');
         const current = getSelectionStateForNote(targetNote);
         const next = toggleGoalInState(current, itemId, goal);
@@ -1061,7 +1060,7 @@ export function createLearningView({
         rerender();
       },
       onRemoveSelection: (itemId) => {
-        const targetNote = resolveLiveNote(note);
+        const targetNote = resolveLiveNote(note, rerenderTarget);
         if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
         setV7NoteStatus(statusTarget, '');
         const current = getSelectionStateForNote(targetNote);
@@ -1074,8 +1073,8 @@ export function createLearningView({
     });
   }

-  function applyWholeNoteSelection(note, { statusTarget, rerender }) {
-    const targetNote = resolveLiveNote(note);
+  function applyWholeNoteSelection(note, { statusTarget, rerender, rerenderTarget }) {
+    const targetNote = resolveLiveNote(note, rerenderTarget);
     if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
     const current = getSelectionStateForNote(targetNote);
     const res = selectWholeNoteInState(current, v7Brush);
@@ -1133,13 +1132,16 @@ export function createLearningView({
     onReload: async () => {
       noteSelectionDrafts.clear();
       if (mode === 'dictation' && dictationFinished) {
+        lastSessionNoteError = '';
         await refreshSessionNotes('dictation', new Set(dictationSessionSubmitted.keys()));
         renderSessionSummary();
       } else if (mode === 'review' && reviewFinished) {
+        lastSessionNoteError = '';
         await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
         renderSessionSummary();
       } else if (mode === 'understand' && notesOpen) {
         notesPanelSessionId++;
+        setNotesBanner('');
         await refreshNotesList();
         renderNotesPanel();
       }
@@ -1153,13 +1155,16 @@ export function createLearningView({
     onReload: async () => {
       noteSelectionDrafts.clear();
       if (mode === 'dictation' && dictationFinished) {
+        lastSessionNoteError = '';
         await refreshSessionNotes('dictation', new Set(dictationSessionSubmitted.keys()));
         renderSessionSummary();
       } else if (mode === 'review' && reviewFinished) {
+        lastSessionNoteError = '';
         await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
         renderSessionSummary();
       } else if (mode === 'understand' && notesOpen) {
         notesPanelSessionId++;
+        setNotesBanner('');
         await refreshNotesList();
         renderNotesPanel();
       }
@@ -1224,7 +1229,11 @@ export function createLearningView({
       wholeBtn.dataset.noteAction = 'select-whole';
       wholeBtn.textContent = 'Cả đoạn';
       wholeBtn.addEventListener('click', () => {
-        applyWholeNoteSelection(note, { statusTarget: notesStatus, rerender: () => renderNotesPanel() });
+        applyWholeNoteSelection(note, {
+          statusTarget: notesStatus,
+          rerender: () => renderNotesPanel(),
+          rerenderTarget: 'notes',
+        });
       });
       const replayBtn = document.createElement('button');
       replayBtn.type = 'button';
@@ -2039,7 +2048,11 @@ export function createLearningView({
         wholeBtn.dataset.noteAction = 'select-whole';
         wholeBtn.textContent = 'Cả đoạn';
         wholeBtn.addEventListener('click', () => {
-          applyWholeNoteSelection(note, { statusTarget: sessionNotesStatus, rerender: () => renderSessionSummary() });
+          applyWholeNoteSelection(note, {
+            statusTarget: sessionNotesStatus,
+            rerender: () => renderSessionSummary(),
+            rerenderTarget: 'summary',
+          });
         });
         const playBtn = document.createElement('button');
         playBtn.type = 'button';
diff --git a/tests/m2b4_cases.js b/tests/m2b4_cases.js
index 6fd28c7..c9a9ff1 100644
--- a/tests/m2b4_cases.js
+++ b/tests/m2b4_cases.js
@@ -1446,21 +1446,7 @@ test('Đợt 2b.4 V7.1 vá: chép/xem trước AI khi đang lưu chậm, cuộn
     const epId = ep.activeEpisodeId;
     await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
     await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
-    await library.saveStudyProgress(VIDEO_A, {
-      mode: 'understand',
-      review: {
-        cards: {
-          'cue-2': {
-            cueId: 'cue-2',
-            starred: true,
-            dueDate: '2020-01-01',
-            intervalDays: 1,
-            attempts: 1,
-            lastOutcome: 'wrong',
-          },
-        },
-      },
-    });
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

     await open(async (page) => {
       const { document: doc } = page;
@@ -1562,6 +1548,7 @@ test('Đợt 2b.4 V7.1 vá: chép/xem trước AI khi đang lưu chậm, cuộn
       byId('learning-draft').value = 'Make them apply for the gold card today.';
       byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
       await waitFor(doc, () => !byId('dictation-feedback').hidden);
+      byId('cue-star-toggle').click();
       byId('sidebar-more-toggle').click();
       byId('sidebar-finish-session').click();
       await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelectorAll('.notes-item').length === 1);
@@ -1670,3 +1657,125 @@ test('Đợt 2b.4 V7.1 vá: chép/xem trước AI khi đang lưu chậm, cuộn
     frame.remove();
   }
 });
+
+test('Đợt 2b.4 V7.1 mục 12: Tổng kết Nghe chép và Ôn tập dùng đúng sessionNotesItems sau khi Sổ đóng và tab khác đổi Note', async () => {
+  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
+    const srt = parseSrt(
+      '1\n00:00:02,000 --> 00:00:05,000\nAre your parents struggling to pay for your toys?\n\n'
+      + '2\n00:00:05,000 --> 00:00:08,000\nMake them apply for the gold card today.\n',
+    );
+    await library.upsertVideo(VIDEO_A, { title: 'V71 Summary Sync Video' });
+    await library.saveVideoSrt(VIDEO_A, srt);
+    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
+    const epId = ep.activeEpisodeId;
+    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
+    const savedCue2 = await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
+    const noteKey = savedCue2.note.noteKey;
+    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
+
+      // 1. Open and close Sổ ghi chú (populates stale notesItems with initial revision).
+      byId('watch-more-toggle').click();
+      byId('notes-open').click();
+      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelectorAll('.notes-item').length === 2);
+      byId('notes-close').click();
+
+      // 2. Tab B edits cue-2 Note to "apply" (pronunciation: true) BEFORE A finishes Dictation.
+      const beforeDict = (await library.getVideo(VIDEO_A)).notes[noteKey];
+      await library.updateNoteSelections(VIDEO_A, {
+        noteKey,
+        expectedRevision: beforeDict.revision,
+        selections: [{ id: 'sel-b1', startIndex: 2, endIndex: 2, text: 'apply', pronunciation: true, usage: false, locked: true }],
+      });
+
+      // 3. Dictation Summary: first click on usage succeeds, saves both goals & copies 1 exact prompt.
+      byId('mode-dictation').click();
+      await waitFor(doc, () => !byId('learning-drawer').hidden);
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      await waitFor(doc, () => byId('learning-position').textContent.includes('2 / 2'));
+      byId('learning-draft').value = 'Make them apply for the gold card today.';
+      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
+      await waitFor(doc, () => !byId('dictation-feedback').hidden);
+      byId('cue-star-toggle').click();
+      byId('sidebar-more-toggle').click();
+      byId('sidebar-finish-session').click();
+      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelector('.v7-phrase-label')?.textContent === 'apply');
+
+      const sList = byId('session-notes-list');
+      sList.querySelector('[data-goal="usage"]').click();
+      let live = null;
+      for (let i = 0; i < 60; i++) {
+        await new Promise((r) => setTimeout(r, 15));
+        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
+        if (live.selections?.[0]?.usage === true) break;
+      }
+      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['apply', true, true]]);
+      equal(byId('session-notes-status').hidden, true);
+
+      let writes = [];
+      setClipboard(async (text) => { writes.push(text); });
+      byId('v7-note-prompt-copy').click();
+      await waitFor(doc, () => writes.length === 1);
+      expect(writes[0].includes('"text": "apply"') && writes[0].includes('"pronunciation"') && writes[0].includes('"usage"'), 'Dictation summary prompt mismatch');
+
+      // 4. Real Tab B conflict AFTER Dictation Summary opened -> blocks overwrite & stale copy; Reload allows editing new version!
+      await library.updateNoteSelections(VIDEO_A, {
+        noteKey,
+        expectedRevision: live.revision,
+        selections: [{ ...live.selections[0], text: 'them', startIndex: 1, endIndex: 1, pronunciation: true, usage: false }],
+      });
+      sList.querySelector('[data-goal="usage"]').click();
+      await waitFor(doc, () => !byId('v7-note-prompt-reload').hidden);
+      byId('v7-note-prompt-copy').click();
+      equal(writes.length, 1);
+      equal((await library.getVideo(VIDEO_A)).notes[noteKey].selections[0].text, 'them');
+
+      // Reload resolves conflict and lets user toggle usage on "them"!
+      byId('v7-note-prompt-reload').click();
+      await waitFor(doc, () => sList.querySelector('.v7-phrase-label')?.textContent === 'them' && byId('v7-note-prompt-reload').hidden);
+      sList.querySelector('[data-goal="usage"]').click();
+      for (let i = 0; i < 60; i++) {
+        await new Promise((r) => setTimeout(r, 15));
+        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
+        if (live.selections?.[0]?.usage === true) break;
+      }
+      await new Promise((r) => setTimeout(r, 40));
+      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['them', true, true]]);
+
+      // 5. Same check in Review (Ôn tập) Summary after Tab B edits again before Finish!
+      await library.updateNoteSelections(VIDEO_A, {
+        noteKey,
+        expectedRevision: live.revision,
+        selections: [{ id: 'sel-b2', startIndex: 5, endIndex: 6, text: 'gold card', pronunciation: true, usage: false, locked: true }],
+      });
+      byId('mode-review').click();
+      await waitFor(doc, () => !byId('review-listen-box').hidden || !byId('dictation-input-wrap').hidden);
+      if (!byId('review-listen-box').hidden) byId('review-ready-input').click();
+      byId('learning-draft').value = 'Make them apply for the gold card today.';
+      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
+      await waitFor(doc, () => !byId('dictation-feedback').hidden);
+      byId('sidebar-more-toggle').click();
+      byId('sidebar-finish-session').click();
+      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-summary-heading').textContent.includes('Ôn tập') && sList.querySelectorAll('.notes-item').length === 1);
+      equal(sList.querySelector('.v7-phrase-label')?.textContent, 'gold card');
+
+      sList.querySelector('[data-goal="usage"]').click();
+      for (let i = 0; i < 60; i++) {
+        await new Promise((r) => setTimeout(r, 15));
+        live = (await library.getVideo(VIDEO_A)).notes[noteKey];
+        if (live.selections?.[0]?.usage === true) break;
+      }
+      equal(live.selections.map((s) => [s.text, s.pronunciation, s.usage]), [['gold card', true, true]]);
+      byId('v7-note-prompt-copy').click();
+      await waitFor(doc, () => writes.length === 2);
+      expect(writes[1].includes('"text": "gold card"') && writes[1].includes('"usage"'), 'Review summary prompt mismatch');
+    }, { width: 360, height: 768 });
+  });
+});
```

## 5. Câu hỏi cụ thể cho Claude

1. Còn chỗ nào khác trong `src/study/learning.js` đọc nhầm giữa `notesItems` và `sessionNotesItems` khi người học chuyển qua lại giữa Sổ ghi chú (Xem hiểu) và Tổng kết lượt (Nghe chép / Ôn tập) không?
2. Khi người học bấm **Tải lại ghi chú** trong Tổng kết lượt, việc xóa `lastSessionNoteError` trước `await refreshSessionNotes(...)` có bỏ sót trường hợp `refreshSessionNotes` gặp lỗi đọc kho không? (Lưu ý nhánh `catch` của `refreshSessionNotes` vẫn gán lại `lastSessionNoteError`.)
