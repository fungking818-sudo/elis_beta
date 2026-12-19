# Gói Review Claude — Elis V7.1 (Vá 4 lỗi mục 10 trên nền `b4661b9`)

> **Trạng thái:** Chờ review (chưa push — nhánh `codex/elis-study-ui-draft`, nền bản vá `b4661b9`, nền tổng V7.0.1→V7.1 `fd05eef`).
>
> **Khung rà nhanh theo mục 5 kế hoạch:**
> Rà Elis bản vá mục 10 so với `b4661b9` (và toàn bộ CSS V7.1 so với `fd05eef`), chỉ xét Sổ Note và Tổng kết lượt: chép/xem trước AI khi đang lưu chậm, cuộn nhiều lần hủy kéo, `pointercancel` cảm ứng xóa điểm đầu, và giữ thông báo chồng lấn ở Tổng kết Nghe chép/Ôn tập. Người học B1 đang thao tác ở `1366×768`, `844×390`, `360×768` (thường & toàn màn hình Brave). Chỉ ra tối đa ba vấn đề ảnh hưởng việc học, xếp theo nguy cơ mất bài, lộ đáp án, sai đoạn rồi mới đến số lần bấm.

## 1. Commit nền & phạm vi bản vá

- **Commit nền bản vá:** `b4661b9` (`feat(notes): upgrade V7.1 brush selection, drag/2-tap, whole-segment, disclosure, and sticky bar`)
- **Commit trước đó:** `2ee7aa5` (V7.0.1) trên nền `fd05eef`
- **Tệp sửa trong bản vá mục 10:**
  - `src/study/learning.js` (+70/-46)
  - `src/study/note-analysis.js` (+26/-1)
  - `src/study/note-prompt.js` (+16/-8)
  - `src/study/note-selection.js` (+1/-0)
  - `tests/m2b4_cases.js` (+238/-0)
  - `public/study.css`: không thay đổi so với `b4661b9` (đính kèm diff thực tế đầy đủ của V7.1 từ `fd05eef..b4661b9` ở mục 4.2 để Claude rà trọn bộ JS + CSS + test).
- **Không đụng tới:** thiết kế V7.1 hiện có, hai script kiểm thử của Codex (`review_v7_codex.py`, `review_v71_codex.py`), IndexedDB schema, manifest, CSP, quyền mạng, khóa API, lịch ôn (`★`) và 4 tệp kế hoạch khác.

## 2. Tiêu chí nghiệm thu đã đối chiếu

- [x] **Lỗi 1 — Chép & xem trước Google AI khi đang lưu chậm:** Tách `revision` khỏi khóa bảng Sổ ghi chú (`notes-panel:${scope}:${notesPanelSessionId}`), chỉ chấp nhận `revision` tự tiến từ lượt ghi hợp lệ cùng tab khi bảng, nguồn, lựa chọn và mục đích không đổi (`entriesContentSig` / `buildContentSig`), giữ `copyBtn.disabled = copying || !evaluated.ok`, kiểm lại kho `verifyNotesSnapshot` trước khi chép hoặc hiện ô chép tay, và bổ sung `resolveLiveNote(note)` tránh đọc `revision` cũ từ closure sau khi lưu xong cùng tab. Xem trước Google AI giữ mở khi ghi chậm và chỉ gửi sau khi xác nhận.
- [x] **Lỗi 2 — Cuộn nhiều lần vẫn hủy nét kéo:** Tách `cancelActiveV7Drags()` (hủy nét kéo đang dở mà giữ danh sách đăng ký) khỏi `disposeV7SelectorCleanups()` (chỉ dọn khi dựng lại/đóng bảng). Cuộn nhiều lần vẫn hủy kéo với 0 lần ghi; kéo mới hợp lệ vẫn ghi 1 lần.
- [x] **Lỗi 3 — Cảm ứng `pointercancel` xóa điểm đầu:** `pointercancel` gọi `onTouchAnchorChange?.(null)` kèm `cancelActiveDrag()`, xóa sạch điểm đầu tạm và xem trước để lần chạm sau mở lựa chọn mới.
- [x] **Lỗi 4 — Giữ thông báo chồng lấn ở Tổng kết lượt:** `setV7NoteStatus(statusTarget, message)` đồng bộ `lastSessionNoteError` để `renderSessionSummary()` giữ nguyên lời báo chồng lấn ở cả Nghe chép lẫn Ôn tập và xóa sạch ở thao tác hợp lệ kế tiếp.

## 3. Tóm tắt kiểm thử trên bản build cuối (`dist/`, 55 tệp)

- `python scripts/build.py`: **PASS** (`55 files`).
- `artifacts/local/verification/review_v71_codex.py` (nguyên bản):
  - **Brave:** `8/8 PASS`
  - **Chrome:** `8/8 PASS`
  - **Edge:** `8/8 PASS`
- `artifacts/local/verification/review_v7_codex.py` (nguyên bản):
  - **Brave:** `6/6 PASS`
  - **Chrome:** `6/6 PASS`
  - **Edge:** `6/6 PASS`
- Hồi quy đầy đủ `artifacts/local/verification/ui_checks_local.py all --dist` (**298 ca**, +1 ca mới `V7.1 vá`):
  - **Brave:** `298 passed, 0 failed`
  - **Chrome:** `298 passed, 0 failed`
  - **Edge:** `298 passed, 0 failed`
- `git diff --check`: **PASS**.
- **Phần chưa xác minh:** Chưa thử chạm ngón tay vật lý trên màn hình cảm ứng thật, chưa chạy lại YouTube thật và Gemini API thật trên bản vá (không thay đổi cầu nối API, quyền mạng, CSS hay bộ phát video; đo bố cục 3 kích thước thường/toàn màn hình trên Brave đã đạt 6/6 ở `b4661b9` với cùng CSS).

## 4. Diff thực tế đầy đủ

### 4.1. Diff JS & Test của bản vá (`git diff b4661b9 -- src/ tests/`)

```diff
diff --git a/src/study/learning.js b/src/study/learning.js
index b8988c1..dba6592 100644
--- a/src/study/learning.js
+++ b/src/study/learning.js
@@ -327,6 +327,7 @@ export function createLearningView({
   let sessionNotesItems = [];
   let otherEpisodeNotesCount = 0;
   let sessionFinishToken = 0;
+  let notesPanelSessionId = 0;
   const pendingNoteSaves = new Set();
   let lastSessionNoteError = '';
   const v7Brush = { pronunciation: false, usage: false };
@@ -663,15 +664,19 @@ export function createLearningView({
     }
   }

-  function clearV7SelectorCleanups() {
+  function cancelActiveV7Drags() {
     for (const fn of v7SelectorCleanups) {
       try { fn(); } catch { /* ignore */ }
     }
+  }
+
+  function disposeV7SelectorCleanups() {
+    cancelActiveV7Drags();
     v7SelectorCleanups.clear();
   }

   function cancelV7TransientSelection(rerenderTarget = null) {
-    clearV7SelectorCleanups();
+    cancelActiveV7Drags();
     if (!v7PendingAnchor) return false;
     v7PendingAnchor = null;
     if (rerenderTarget === 'notes' && mode === 'understand' && notesOpen) renderNotesPanel();
@@ -681,10 +686,22 @@ export function createLearningView({
     return true;
   }

+  function setV7NoteStatus(statusTarget, message) {
+    if (statusTarget === sessionNotesStatus) {
+      lastSessionNoteError = message;
+    }
+    if (statusTarget) {
+      statusTarget.textContent = message;
+      statusTarget.hidden = !message;
+    }
+  }
+
   function hideNotesPanel(restoreFocus = false, { cancelOpen = false } = {}) {
     const wasOpen = notesOpen;
     notesOpen = false;
-    cancelV7TransientSelection();
+    notesPanelSessionId++;
+    disposeV7SelectorCleanups();
+    v7PendingAnchor = null;
     activePracticeNoteId = null;
     practiceMeaningRevealed = false;
     pendingDeleteNote = null;
@@ -944,12 +961,12 @@ export function createLearningView({
             latestEntry.conflict = error.message;
           }
         }
-        if (statusTarget) {
-          statusTarget.textContent = error?.code === 'NOTE_CONFLICT'
+        setV7NoteStatus(
+          statusTarget,
+          error?.code === 'NOTE_CONFLICT'
             ? `${error.message} Lựa chọn hiện tại vẫn được giữ.`
-            : 'Chưa lưu được lựa chọn từ. Hãy thử lại.';
-          statusTarget.hidden = false;
-        }
+            : 'Chưa lưu được lựa chọn từ. Hãy thử lại.',
+        );
         onNoteSelectionsChanged();
       }
     });
@@ -985,6 +1002,12 @@ export function createLearningView({
     host.replaceChildren(bar);
   }

+  function resolveLiveNote(note) {
+    return notesItems.find((n) => n.id === note.id)
+      ?? sessionNotesItems.find((n) => n.id === note.id)
+      ?? note;
+  }
+
   function buildInteractiveNoteSelector(note, { statusTarget, rerender, rerenderTarget }) {
     const state = getSelectionStateForNote(note);
     return buildNoteSelectionFragment({
@@ -995,11 +1018,13 @@ export function createLearningView({
       anchorWordIndex: v7PendingAnchor?.noteId === note.id ? v7PendingAnchor.wordIndex : null,
       registerCleanup: (fn) => { v7SelectorCleanups.add(fn); },
       onWordClick: (wordIndex) => {
+        const targetNote = resolveLiveNote(note);
         v7PendingAnchor = null;
-        const current = getSelectionStateForNote(note);
+        setV7NoteStatus(statusTarget, '');
+        const current = getSelectionStateForNote(targetNote);
         const next = toggleWordInState(current, wordIndex);
-        note.selections = serializeSelections(next);
-        queueNoteSelectionPersist(note, next, statusTarget);
+        targetNote.selections = serializeSelections(next);
+        queueNoteSelectionPersist(targetNote, next, statusTarget);
         onNoteSelectionsChanged();
         rerender();
       },
@@ -1008,42 +1033,41 @@ export function createLearningView({
         rerender();
       },
       onRangeApply: (startIndex, endIndex) => {
+        const targetNote = resolveLiveNote(note);
         v7PendingAnchor = null;
-        const current = getSelectionStateForNote(note);
+        const current = getSelectionStateForNote(targetNote);
         const res = applyRangeInState(current, startIndex, endIndex, v7Brush);
         if (res.status === 'overlap') {
-          if (statusTarget) {
-            statusTarget.textContent = res.message;
-            statusTarget.hidden = false;
-          }
+          setV7NoteStatus(statusTarget, res.message);
           rerender();
           return;
         }
         if (res.changed) {
-          if (statusTarget && statusTarget.textContent?.includes('giao với cụm đã có')) {
-            statusTarget.textContent = '';
-            statusTarget.hidden = true;
-          }
-          note.selections = serializeSelections(res.state);
-          queueNoteSelectionPersist(note, res.state, statusTarget);
+          setV7NoteStatus(statusTarget, '');
+          targetNote.selections = serializeSelections(res.state);
+          queueNoteSelectionPersist(targetNote, res.state, statusTarget);
           onNoteSelectionsChanged();
         }
         rerender();
       },
       onGoalClick: (itemId, goal) => {
-        const current = getSelectionStateForNote(note);
+        const targetNote = resolveLiveNote(note);
+        setV7NoteStatus(statusTarget, '');
+        const current = getSelectionStateForNote(targetNote);
         const next = toggleGoalInState(current, itemId, goal);
-        note.selections = serializeSelections(next);
-        queueNoteSelectionPersist(note, next, statusTarget);
+        targetNote.selections = serializeSelections(next);
+        queueNoteSelectionPersist(targetNote, next, statusTarget);
         onNoteSelectionsChanged();
         rerender();
       },
       onRemoveSelection: (itemId) => {
-        if (v7PendingAnchor?.noteId === note.id) v7PendingAnchor = null;
-        const current = getSelectionStateForNote(note);
+        const targetNote = resolveLiveNote(note);
+        if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
+        setV7NoteStatus(statusTarget, '');
+        const current = getSelectionStateForNote(targetNote);
         const next = removeSelectionInState(current, itemId);
-        note.selections = serializeSelections(next);
-        queueNoteSelectionPersist(note, next, statusTarget);
+        targetNote.selections = serializeSelections(next);
+        queueNoteSelectionPersist(targetNote, next, statusTarget);
         onNoteSelectionsChanged();
         rerender();
       },
@@ -1051,24 +1075,19 @@ export function createLearningView({
   }

   function applyWholeNoteSelection(note, { statusTarget, rerender }) {
-    if (v7PendingAnchor?.noteId === note.id) v7PendingAnchor = null;
-    const current = getSelectionStateForNote(note);
+    const targetNote = resolveLiveNote(note);
+    if (v7PendingAnchor?.noteId === targetNote.id) v7PendingAnchor = null;
+    const current = getSelectionStateForNote(targetNote);
     const res = selectWholeNoteInState(current, v7Brush);
     if (res.status === 'overlap') {
-      if (statusTarget) {
-        statusTarget.textContent = res.message;
-        statusTarget.hidden = false;
-      }
+      setV7NoteStatus(statusTarget, res.message);
       rerender();
       return;
     }
     if (res.changed) {
-      if (statusTarget && statusTarget.textContent?.includes('cụm riêng')) {
-        statusTarget.textContent = '';
-        statusTarget.hidden = true;
-      }
-      note.selections = serializeSelections(res.state);
-      queueNoteSelectionPersist(note, res.state, statusTarget);
+      setV7NoteStatus(statusTarget, '');
+      targetNote.selections = serializeSelections(res.state);
+      queueNoteSelectionPersist(targetNote, res.state, statusTarget);
       onNoteSelectionsChanged();
     }
     rerender();
@@ -1103,7 +1122,7 @@ export function createLearningView({
         const { notes, conflictMessage } = resolveNotesForV7Prompt(notesItems);
         return {
           host: v7NotesPromptHost,
-          key: `notes-panel:${scope}:${notes.map((n) => `${n.id}@${n.revision ?? ''}`).join(',')}`,
+          key: `notes-panel:${scope}:${notesPanelSessionId}`,
           notes,
           videosById: noteVideosCache,
           conflictMessage,
@@ -1120,6 +1139,7 @@ export function createLearningView({
         await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
         renderSessionSummary();
       } else if (mode === 'understand' && notesOpen) {
+        notesPanelSessionId++;
         await refreshNotesList();
         renderNotesPanel();
       }
@@ -1139,6 +1159,7 @@ export function createLearningView({
         await refreshSessionNotes('review', new Set(reviewAnswers.keys()));
         renderSessionSummary();
       } else if (mode === 'understand' && notesOpen) {
+        notesPanelSessionId++;
         await refreshNotesList();
         renderNotesPanel();
       }
@@ -1169,7 +1190,7 @@ export function createLearningView({
     notesPracticeView.hidden = true;
     notesListView.hidden = false;
     notesEmpty.hidden = notesItems.length > 0;
-    clearV7SelectorCleanups();
+    disposeV7SelectorCleanups();
     renderV7BrushBar(v7NotesBrushHost, 'notes');
     const savedFocus = captureNoteListFocus(notesList);
     notesList.replaceChildren(...notesItems.map((note, noteIndex) => {
@@ -1445,6 +1466,7 @@ export function createLearningView({
     if (retellOpen) hideRetellSurface(false);
     cancelPendingNoteOpen();
     notesOpen = true;
+    notesPanelSessionId++;
     notesOpener = opener ?? notesOpenButton;
     activePracticeNoteId = null;
     practiceMeaningRevealed = false;
@@ -1957,7 +1979,9 @@ export function createLearningView({
     const visible = showDictation || showReview;
     sessionSummaryBox.hidden = !visible;
     if (!visible) {
-      cancelV7TransientSelection();
+      disposeV7SelectorCleanups();
+      v7PendingAnchor = null;
+      lastSessionNoteError = '';
       renderV7BrushBar(v7SessionBrushHost, 'summary');
       if (sessionOtherNotesRow) sessionOtherNotesRow.hidden = true;
       syncV7Panels();
@@ -1988,7 +2012,7 @@ export function createLearningView({
       sessionNotesStatus.hidden = !lastSessionNoteError;
     }
     if (sessionNotesEmpty) sessionNotesEmpty.hidden = sessionNotesItems.length > 0;
-    clearV7SelectorCleanups();
+    disposeV7SelectorCleanups();
     renderV7BrushBar(v7SessionBrushHost, 'summary');
     if (sessionNotesList) {
       const savedFocus = captureNoteListFocus(sessionNotesList);
@@ -2189,7 +2213,7 @@ export function createLearningView({
   ])) {
     el?.addEventListener('scroll', () => {
       if (v7PendingAnchor) cancelV7TransientSelection(target);
-      else clearV7SelectorCleanups();
+      else cancelActiveV7Drags();
     }, { passive: true });
     el?.addEventListener('keydown', (event) => {
       if (event.key === 'Escape' && !event.isComposing && v7PendingAnchor) {
diff --git a/src/study/note-analysis.js b/src/study/note-analysis.js
index 1e0dac9..4b62091 100644
--- a/src/study/note-analysis.js
+++ b/src/study/note-analysis.js
@@ -317,7 +317,15 @@ export function createV7NoteAnalysis({ document, gemini, noteStore, promptPanel,
     return JSON.stringify([
       epoch,
       snap.key,
-      snap.entries.map((e) => [e.note.id, e.note.revision ?? null, e.sourceMatched, e.items]),
+      snap.entries.map((e) => [e.note.id, e.note.revision ?? null, e.note.en, e.note.startMs, e.note.endMs, e.note.srtVersion, e.sourceMatched, e.items]),
+    ]);
+  }
+
+  function buildContentSig(epoch, snap) {
+    return JSON.stringify([
+      epoch,
+      snap.key,
+      snap.entries.map((e) => [e.note.id, e.note.en, e.note.startMs, e.note.endMs, e.note.srtVersion, e.sourceMatched, e.items]),
     ]);
   }

@@ -329,15 +337,25 @@ export function createV7NoteAnalysis({ document, gemini, noteStore, promptPanel,
       return;
     }
     const sig = buildSig(status.sessionEpoch, snap);
+    const contentSig = buildContentSig(status.sessionEpoch, snap);
     if (context?.sig === sig) {
       box.hidden = false;
       return;
     }
+    // Preserve open preview or in-flight pre-send check when ONLY same-tab revision advanced
+    // on the exact same panel, source, selections and goals.
+    if (context && context.contentSig === contentSig && (!confirmBox.hidden || active)) {
+      context.sig = sig;
+      context.entries = snap.entries;
+      box.hidden = false;
+      return;
+    }
     clear();
     const payload = buildV7NoteApiPayload(snap.entries);
     const userText = JSON.stringify(payload, null, 2);
     context = {
       sig,
+      contentSig,
       key: snap.key,
       epoch: status.sessionEpoch,
       entries: snap.entries,
@@ -391,6 +409,13 @@ export function createV7NoteAnalysis({ document, gemini, noteStore, promptPanel,
     if (promptPanel.waitForPending) {
       await promptPanel.waitForPending(snapshot.entries);
       if (active !== controller || ticket !== generation || !isCurrent(snapshot)) return;
+      const refreshedSnap = promptPanel.getSnapshot();
+      const status = gemini?.getStatus?.();
+      if (!refreshedSnap || !status?.ready || buildContentSig(status.sessionEpoch, refreshedSnap) !== snapshot.contentSig) {
+        return;
+      }
+      snapshot.entries = refreshedSnap.entries;
+      snapshot.sig = buildSig(status.sessionEpoch, refreshedSnap);
     }

     const preCheck = await verifyNotesSnapshot(snapshot.entries, noteStore);
diff --git a/src/study/note-prompt.js b/src/study/note-prompt.js
index 1152387..7e5eca6 100644
--- a/src/study/note-prompt.js
+++ b/src/study/note-prompt.js
@@ -383,11 +383,19 @@ export function createV7NotePromptPanel({ document, noteStore, getState, onReloa
   /** @type {{key: string, entries: V7PromptNoteEntry[], evaluated: ReturnType<typeof buildV7NotePrompt>} | null} */
   let current = null;
   let copying = false;
-  /** @type {{key: string, itemsSig: string} | null} */
+  /** @type {{key: string, contentSig: string} | null} */
   let awaitingPendingCopy = null;

-  function entriesItemsSig(entries) {
-    return JSON.stringify(entries.map((e) => [e.note.id, e.items]));
+  function entriesContentSig(entries) {
+    return JSON.stringify(entries.map((e) => [
+      e.note.id,
+      e.note.en,
+      e.note.startMs,
+      e.note.endMs,
+      e.note.srtVersion,
+      e.sourceMatched,
+      e.items,
+    ]));
   }

   function clearFeedback() {
@@ -450,7 +458,7 @@ export function createV7NotePromptPanel({ document, noteStore, getState, onReloa

     const samePendingCopy = awaitingPendingCopy
       && awaitingPendingCopy.key === state.key
-      && awaitingPendingCopy.itemsSig === entriesItemsSig(entries);
+      && awaitingPendingCopy.contentSig === entriesContentSig(entries);
     if (!samePendingCopy) {
       generation++;
       copying = false;
@@ -474,7 +482,7 @@ export function createV7NotePromptPanel({ document, noteStore, getState, onReloa
     if (usageCount) parts.push(`${usageCount} sử dụng`);
     meta.textContent = parts.join(' · ');
     copyBtn.textContent = `Sao chép prompt (${totalItems} mục)`;
-    copyBtn.disabled = !evaluated.ok;
+    copyBtn.disabled = copying || !evaluated.ok;
     if (!evaluated.ok) {
       status.textContent = evaluated.message;
       status.hidden = false;
@@ -556,8 +564,8 @@ export function createV7NotePromptPanel({ document, noteStore, getState, onReloa
     clearFeedback();
     try {
       if (waitForPending) {
-        const expectedItemsSig = entriesItemsSig(snap.entries);
-        awaitingPendingCopy = { key: snap.key, itemsSig: expectedItemsSig };
+        const expectedContentSig = entriesContentSig(snap.entries);
+        awaitingPendingCopy = { key: snap.key, contentSig: expectedContentSig };
         await waitForPending(snap.entries);
         awaitingPendingCopy = null;
         if (ticket !== generation) return;
@@ -570,7 +578,7 @@ export function createV7NotePromptPanel({ document, noteStore, getState, onReloa
         // Rebuild entries with freshly persisted revisions if same-tab writes just finished.
         const freshEntries = collectV7NoteEntries(freshState.notes, freshState.videosById);
         const freshEval = buildV7NotePrompt({ entries: freshEntries });
-        if (!freshEntries.length || !freshEval.ok || entriesItemsSig(freshEntries) !== expectedItemsSig) {
+        if (!freshEntries.length || !freshEval.ok || entriesContentSig(freshEntries) !== expectedContentSig) {
           sync();
           return;
         }
diff --git a/src/study/note-selection.js b/src/study/note-selection.js
index 01b112e..b25c741 100644
--- a/src/study/note-selection.js
+++ b/src/study/note-selection.js
@@ -782,6 +782,7 @@ export function buildNoteSelectionFragment({
     btn.addEventListener('pointercancel', () => {
       touchStart = null;
       cancelActiveDrag();
+      onTouchAnchorChange?.(null);
     });

     btn.addEventListener('pointerup', (event) => {
diff --git a/tests/m2b4_cases.js b/tests/m2b4_cases.js
index c8cc65a..6fd28c7 100644
--- a/tests/m2b4_cases.js
+++ b/tests/m2b4_cases.js
@@ -1432,3 +1432,241 @@ test('Đợt 2b.4 V7.1: bút tô đầu danh sách không dấu ✓, kéo chuộ
     }, { width: 360, height: 768 });
   });
 });
+
+test('Đợt 2b.4 V7.1 vá: chép/xem trước AI khi đang lưu chậm, cuộn nhiều lần hủy kéo, pointercancel cảm ứng và báo chồng lấn ở Tổng kết Nghe chép/Ôn tập', async () => {
+  // 1. Copy during slow IndexedDB write + clipboard reject fallback + scroll twice cancels drag + touch pointercancel.
+  await withStudy(async ({ library, open, emitPlayer, setClipboard }) => {
+    const srt = parseSrt(
+      '1\n00:00:02,000 --> 00:00:05,000\nAre your parents struggling to pay for your toys?\n\n'
+      + '2\n00:00:05,000 --> 00:00:08,000\nMake them apply for the gold card today.\n',
+    );
+    await library.upsertVideo(VIDEO_A, { title: 'V71 Fix Video' });
+    await library.saveVideoSrt(VIDEO_A, srt);
+    const ep = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
+    const epId = ep.activeEpisodeId;
+    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-1' });
+    await library.saveNote(VIDEO_A, { episodeId: epId, srtVersion: 1, cueId: 'cue-2' });
+    await library.saveStudyProgress(VIDEO_A, {
+      mode: 'understand',
+      review: {
+        cards: {
+          'cue-2': {
+            cueId: 'cue-2',
+            starred: true,
+            dueDate: '2020-01-01',
+            intervalDays: 1,
+            attempts: 1,
+            lastOutcome: 'wrong',
+          },
+        },
+      },
+    });
+
+    await open(async (page) => {
+      const { document: doc } = page;
+      const byId = id => doc.getElementById(id);
+      await waitFor(doc, () => !byId('watch-bar').hidden && byId('player-embed').firstElementChild);
+      emitPlayer(page, { event: 'onReady' });
+      emitPlayer(page, { event: 'infoDelivery', info: { currentTime: 2.5, duration: 20, playerState: 2, videoData: { video_id: VIDEO_A } } });
+
+      byId('watch-more-toggle').click();
+      byId('notes-open').click();
+      await waitFor(doc, () => !byId('notes-panel').hidden && byId('notes-list').querySelectorAll('.notes-item').length === 2);
+
+      // 1a. Activate usage brush -> scroll multiple times (both scrollTop & event) -> drag + scroll cancels with 0 writes!
+      byId('v7-notes-brush-host').querySelector('[data-brush-goal="usage"]').click();
+      const panel = byId('notes-panel');
+      const word = (i) => byId('notes-list').querySelector(`.v7-word-btn[data-word-index="${i}"]`);
+      const mousePtr = (type, i) => word(i).dispatchEvent(new page.PointerEvent(type, { pointerId: 31, pointerType: 'mouse', button: 0, bubbles: true }));
+      panel.scrollTop = 40;
+      panel.dispatchEvent(new page.Event('scroll'));
+      await new Promise((r) => setTimeout(r, 40));
+      mousePtr('pointerdown', 2);
+      panel.scrollTop = 0;
+      panel.dispatchEvent(new page.Event('scroll'));
+      await new Promise((r) => setTimeout(r, 40));
+      mousePtr('pointerup', 2);
+      await new Promise((r) => setTimeout(r, 120));
+      equal(Object.values((await library.getVideo(VIDEO_A)).notes).flatMap((n) => n.selections ?? []), []);
+
+      // 1b. Touch pointercancel on 2nd touch clears first anchor; next tap starts clean new anchor.
+      const touchPtr = (type, i, id) => word(i).dispatchEvent(new page.PointerEvent(type, { pointerId: id, pointerType: 'touch', button: 0, bubbles: true }));
+      touchPtr('pointerdown', 1, 41);
+      touchPtr('pointerup', 1, 41);
+      equal(word(1).dataset.anchor, 'true');
+      touchPtr('pointerdown', 3, 42);
+      touchPtr('pointercancel', 3, 42);
+      equal(word(1).dataset.anchor ?? null, null);
+      touchPtr('pointerdown', 4, 43);
+      touchPtr('pointerup', 4, 43);
+      equal(word(4).dataset.anchor, 'true');
+      byId('v7-notes-brush-host').querySelector('.v7-anchor-cancel').click();
+      equal(word(4).dataset.anchor ?? null, null);
+
+      // 1c. Copy during slow IndexedDB write (180ms lag): 1 click -> 1 clipboard write + exact status!
+      let writes = [];
+      setClipboard(async (text) => { writes.push(text); });
+      const txProto = page.IDBTransaction.prototype;
+      const origAdd = txProto.addEventListener;
+      const origDesc = Object.getOwnPropertyDescriptor(txProto, 'oncomplete');
+      let lagMs = 180;
+      txProto.addEventListener = function (type, handler, ...args) {
+        if (lagMs > 0 && type === 'complete' && this.mode === 'readwrite') {
+          return origAdd.call(this, type, (...ev) => setTimeout(() => handler.apply(this, ev), lagMs), ...args);
+        }
+        return origAdd.call(this, type, handler, ...args);
+      };
+      Object.defineProperty(txProto, 'oncomplete', {
+        ...origDesc,
+        set(handler) {
+          return origDesc.set.call(
+            this,
+            lagMs > 0 && this.mode === 'readwrite' && handler
+              ? (...ev) => setTimeout(() => handler.apply(this, ev), lagMs)
+              : handler,
+          );
+        },
+      });
+      try {
+        byId('notes-list').querySelector('[data-note-action="select-whole"]').click();
+        await new Promise((r) => setTimeout(r, 60));
+        byId('v7-note-prompt-copy').click();
+        await waitFor(doc, () => writes.length === 1 && byId('v7-note-prompt-status').textContent === 'Đã sao chép prompt ghi chú.');
+        equal(writes.length, 1);
+
+        // Clipboard rejection during slow write -> reveals manual copy fallback after verifying DB!
+        setClipboard(async () => { throw new Error('denied'); });
+        byId('notes-list').querySelector('.v7-phrase-remove').click();
+        await new Promise((r) => setTimeout(r, 260));
+        byId('notes-list').querySelector('[data-note-action="select-whole"]').click();
+        await new Promise((r) => setTimeout(r, 60));
+        byId('v7-note-prompt-copy').click();
+        await new Promise((r) => setTimeout(r, 450));
+        expect(
+          !byId('v7-note-prompt-manual').hidden && byId('v7-note-prompt-manual').value.includes('"totalSelectedItems": 1'),
+          `Manual copy missing: hidden=${byId('v7-note-prompt-manual').hidden}, status=${byId('v7-note-prompt-status').textContent}, panelHidden=${byId('v7-note-prompt-panel').hidden}, disabled=${byId('v7-note-prompt-copy').disabled}`,
+        );
+      } finally {
+        lagMs = 0;
+        txProto.addEventListener = origAdd;
+        Object.defineProperty(txProto, 'oncomplete', origDesc);
+      }
+
+      // 1d. Overlap warning in Tổng kết lượt (Nghe chép) persists and clears after valid action!
+      byId('notes-close').click();
+      byId('mode-dictation').click();
+      await waitFor(doc, () => !byId('learning-drawer').hidden);
+      byId('learning-next').click();
+      byId('dictation-confirm-yes').click();
+      await waitFor(doc, () => byId('learning-position').textContent.includes('2 / 2'));
+      byId('learning-draft').value = 'Make them apply for the gold card today.';
+      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
+      await waitFor(doc, () => !byId('dictation-feedback').hidden);
+      byId('sidebar-more-toggle').click();
+      byId('sidebar-finish-session').click();
+      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-notes-list').querySelectorAll('.notes-item').length === 1);
+
+      // Clear previous whole-note selection first, select 1 word, then click Cả đoạn -> warning must stay visible!
+      const sList = byId('session-notes-list');
+      sList.querySelector('.v7-phrase-remove')?.click();
+      // Turn off brush so clicking word 2 selects single word "apply"
+      byId('v7-session-brush-host').querySelector('[data-brush-goal="usage"]').click();
+      sList.querySelector('.v7-word-btn[data-word-index="2"]').click();
+      sList.querySelector('[data-note-action="select-whole"]').click();
+      equal(byId('session-notes-status').hidden, false);
+      expect(byId('session-notes-status').textContent.includes('cụm riêng'), byId('session-notes-status').textContent);
+      // Next valid action (remove phrase) clears the overlap warning!
+      sList.querySelector('.v7-phrase-remove').click();
+      equal(byId('session-notes-status').hidden, true);
+
+      // 1e. Same overlap warning check in Tổng kết lượt (Ôn tập)!
+      byId('mode-review').click();
+      await waitFor(doc, () => !byId('review-listen-box').hidden || !byId('dictation-input-wrap').hidden);
+      if (!byId('review-listen-box').hidden) byId('review-ready-input').click();
+      byId('learning-draft').value = 'Make them apply for the gold card today.';
+      byId('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
+      await waitFor(doc, () => !byId('dictation-feedback').hidden);
+      byId('sidebar-more-toggle').click();
+      byId('sidebar-finish-session').click();
+      await waitFor(doc, () => !byId('session-summary').hidden && byId('session-summary-heading').textContent.includes('Ôn tập') && byId('session-notes-list').querySelectorAll('.notes-item').length === 1);
+      byId('session-notes-list').querySelector('.v7-word-btn[data-word-index="2"]').click();
+      byId('session-notes-list').querySelector('[data-note-action="select-whole"]').click();
+      equal(byId('session-notes-status').hidden, false);
+      expect(byId('session-notes-status').textContent.includes('cụm riêng'), byId('session-notes-status').textContent);
+      byId('session-notes-list').querySelector('.v7-phrase-remove').click();
+      equal(byId('session-notes-status').hidden, true);
+    }, { width: 360, height: 768 });
+  });
+
+  // 2. Google AI preview & send survive same-tab slow-save revision advance, never auto-sending before confirm.
+  const frame = document.createElement('iframe');
+  document.body.append(frame);
+  try {
+    const win = frame.contentWindow;
+    const doc = win.document;
+    const host = doc.createElement('div');
+    doc.body.append(host);
+    let rev = 'rev-1';
+    let resolvePendingSave = null;
+    const pendingPromise = new Promise((r) => { resolvePendingSave = r; });
+    const makeNote = (r) => ({
+      id: `${VIDEO_A}/ep-1/1/cue-1`,
+      noteKey: 'ep-1/1/cue-1',
+      revision: r,
+      videoId: VIDEO_A,
+      episodeId: 'ep-1',
+      srtVersion: 1,
+      cueId: 'cue-1',
+      startMs: 1000,
+      endMs: 4000,
+      en: 'I was supposed to pick him up.',
+      selections: [{ id: 'sel-1', startIndex: 2, endIndex: 3, text: 'supposed to', pronunciation: true, usage: false, locked: true }],
+    });
+    const noteStore = {
+      getVideo: async () => ({ videoId: VIDEO_A, notes: { 'ep-1/1/cue-1': makeNote(rev) } }),
+    };
+    const sent = [];
+    const gemini = {
+      getStatus: () => ({ ready: true, sessionEpoch: 1 }),
+      subscribe: () => () => {},
+      sendStructured: async (req) => {
+        sent.push(req);
+        return {
+          ok: true,
+          data: new Map([['n1-1', { partOfSpeech: 'cấu trúc', commonality: 'thông dụng', contextNote: 'dự định', practiceFocus: 'nghe lại' }]]),
+        };
+      },
+    };
+    const promptPanel = createV7NotePromptPanel({
+      document: doc,
+      noteStore,
+      waitForPending: async () => { await pendingPromise; },
+      getState: () => ({ host, key: 'notes-panel:ep-1:1', notes: [makeNote(rev)] }),
+    });
+    const analysisPanel = createV7NoteAnalysis({ document: doc, gemini, noteStore, promptPanel });
+    promptPanel.sync();
+    analysisPanel.sync();
+
+    // Open preview while save is still pending -> 0 API calls!
+    doc.getElementById('v7-analysis-preview').click();
+    equal(doc.getElementById('v7-analysis-confirmation').hidden, false);
+    equal(sent.length, 0);
+
+    // Same-tab save finishes and advances revision from rev-1 -> rev-2 while preview is open!
+    rev = 'rev-2';
+    promptPanel.sync();
+    analysisPanel.sync();
+    // Preview MUST stay open and STILL 0 API calls until user clicks confirm!
+    equal(doc.getElementById('v7-analysis-confirmation').hidden, false);
+    equal(sent.length, 0);
+
+    // Now user explicitly clicks confirm -> awaits pending, verifies rev-2 in DB, sends 1 API call!
+    resolvePendingSave();
+    doc.getElementById('v7-analysis-send').click();
+    await new Promise((r) => setTimeout(r, 40));
+    equal(sent.length, 1);
+    equal(doc.getElementById('v7-analysis-result').hidden, false);
+  } finally {
+    frame.remove();
+  }
+});
```

### 4.2. Diff CSS đầy đủ của V7.1 (`git diff fd05eef -- public/study.css`; `b4661b9..HEAD` không đổi CSS)

```diff
diff --git a/public/study.css b/public/study.css
index 993745a..232b723 100644
--- a/public/study.css
+++ b/public/study.css
@@ -727,24 +727,112 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 .session-summary-header h3 { margin: 0; font-size: .95rem; }
 .session-summary-actions { justify-content: flex-start; flex-wrap: wrap; gap: 8px; }
-.v7-notes-list {
+.v7-brush-host {
   display: grid;
+  min-width: 0;
+}
+.v7-brush-host[hidden] { display: none; }
+.v7-brush-bar {
+  display: grid;
+  gap: 6px;
+  padding: 8px 10px;
+  border: 1px solid var(--card-border);
+  border-radius: 10px;
+  background: var(--background-secondary);
+  min-width: 0;
+}
+.v7-brush-controls {
+  display: grid;
+  grid-template-columns: repeat(2, minmax(0, 1fr));
   gap: 8px;
+}
+.v7-brush-btn {
+  display: flex;
+  align-items: center;
+  justify-content: center;
+  width: 100%;
+  min-width: 44px;
+  min-height: 44px;
+  padding: 8px 10px;
+  border: 1.5px solid var(--card-border);
+  border-radius: 8px;
+  background: var(--background-primary);
+  color: var(--text-primary);
+  font-size: .84rem;
+  font-weight: 650;
+  line-height: 1.25;
+  text-align: center;
+  cursor: pointer;
+  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease, box-shadow 120ms ease;
+}
+.v7-brush-btn:hover { border-color: var(--focus); }
+.v7-brush-btn:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
+.v7-brush-btn[data-brush-goal="pronunciation"][aria-pressed="true"] {
+  background: #0369A1;
+  border-color: #0369A1;
+  color: #FFFFFF;
+}
+.v7-brush-btn[data-brush-goal="usage"][aria-pressed="true"] {
+  background: #047857;
+  border-color: #047857;
+  color: #FFFFFF;
+}
+.v7-brush-hint-row {
+  display: flex;
+  flex-wrap: wrap;
+  align-items: center;
+  justify-content: space-between;
+  gap: 6px 8px;
+}
+.v7-brush-hint {
+  margin: 0;
+  font-size: .8rem;
+  line-height: 1.35;
+  flex: 1 1 160px;
+}
+.v7-anchor-cancel {
+  min-height: 36px;
+  padding: 4px 10px;
+  font-size: .8rem;
+  border-radius: 6px;
+}
+.v7-notes-list {
+  display: grid;
+  gap: 10px;
   list-style: none;
   margin: 0;
-  padding: 0;
+  padding: 0 0 8px;
 }
 .v7-notes-list:empty { display: none; }
+.v7-other-notes-row {
+  display: flex;
+  flex-wrap: wrap;
+  align-items: center;
+  justify-content: space-between;
+  gap: 8px;
+  padding: 8px 10px;
+  border: 1px dashed var(--card-border);
+  border-radius: 8px;
+  background: var(--background-secondary);
+  font-size: .82rem;
+}
+.v7-other-notes-row[hidden] { display: none; }
+.v7-other-notes-row button { min-height: 44px; padding: 6px 12px; }
 .v7-selector {
   display: grid;
   gap: 8px;
   min-width: 0;
 }
 .v7-sentence {
-  line-height: 1.75;
+  line-height: 1.8;
   font-size: .95rem;
   overflow-wrap: break-word;
   word-break: normal;
+  touch-action: pan-y;
+}
+.v7-selector[data-brush-active="true"] .v7-sentence {
+  user-select: none;
+  -webkit-user-select: none;
 }
 .v7-word-btn {
   display: inline;
@@ -759,7 +847,7 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   font: inherit;
   line-height: 1.4;
   cursor: pointer;
-  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
+  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
 }
 .v7-word-btn:hover {
   background: rgb(148 163 184 / 16%);
@@ -769,63 +857,125 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   outline-offset: 1px;
 }
 .v7-word-btn[data-selected="true"] {
-  color: #047857;
   font-weight: 650;
-  background: rgb(16 185 129 / 12%);
-  border-color: rgb(16 185 129 / 55%);
+  color: #334155;
+  background: rgb(100 116 139 / 12%);
+  border-color: rgb(100 116 139 / 55%);
+  border-style: dashed;
+}
+.v7-word-btn[data-selected="true"][data-goals="pronunciation"] {
+  color: #0369A1;
+  background: rgb(2 132 199 / 14%);
+  border-color: rgb(2 132 199 / 60%);
+  border-style: solid;
+  box-shadow: inset 0 -2px 0 #0284C7;
+}
+.v7-word-btn[data-selected="true"][data-goals="usage"] {
+  color: #047857;
+  background: rgb(5 150 105 / 14%);
+  border-color: rgb(5 150 105 / 60%);
+  border-style: solid;
 }
-.v7-word-btn[data-selected="true"][data-group-slot="1"] {
-  border-color: rgb(5 150 105 / 72%);
+.v7-word-btn[data-selected="true"][data-goals="both"] {
+  color: #4338CA;
+  background: rgb(99 102 241 / 14%);
+  border-color: #059669;
+  border-style: solid;
+  box-shadow: inset 0 -2px 0 #0284C7;
+}
+.v7-word-btn[data-selected="true"][data-group-slot="1"] { border-style: dashed; }
+.v7-word-btn[data-selected="true"][data-group-slot="3"] { border-style: dotted; }
+.v7-word-btn[data-drag-preview="pronunciation"] {
+  background: rgb(2 132 199 / 22%);
+  border-color: #0284C7;
   border-style: dashed;
 }
-.v7-word-btn[data-selected="true"][data-group-slot="2"] {
-  border-color: rgb(16 185 129 / 85%);
-  box-shadow: inset 0 -2px 0 rgb(16 185 129 / 65%);
+.v7-word-btn[data-drag-preview="usage"] {
+  background: rgb(5 150 105 / 22%);
+  border-color: #059669;
+  border-style: dashed;
 }
-.v7-word-btn[data-selected="true"][data-group-slot="3"] {
-  border-style: dotted;
-  border-color: rgb(4 120 87 / 80%);
+.v7-word-btn[data-drag-preview="both"] {
+  background: rgb(99 102 241 / 22%);
+  border-color: #4F46E5;
+  border-style: dashed;
+}
+.v7-word-btn[data-anchor="true"] {
+  outline: 2px solid var(--focus);
+  outline-offset: 1px;
+  background: rgb(59 130 246 / 18%);
 }
 .v7-phrases {
   display: grid;
-  gap: 6px;
+  gap: 8px;
 }
 .v7-phrase-row {
   display: grid;
   gap: 6px;
-  padding: 6px 8px;
-  border: 1px solid rgb(16 185 129 / 35%);
+  padding: 8px;
+  border: 1px solid var(--card-border);
   border-radius: 8px;
   background: var(--background-secondary);
   min-width: 0;
 }
-.v7-phrase-row[data-group-slot="1"] { border-style: dashed; }
+.v7-phrase-row[data-goals="pronunciation"] { border-color: rgb(2 132 199 / 50%); }
+.v7-phrase-row[data-goals="usage"] { border-color: rgb(5 150 105 / 50%); }
+.v7-phrase-row[data-goals="both"] { border-color: rgb(79 70 229 / 50%); }
+.v7-phrase-head {
+  display: flex;
+  align-items: center;
+  justify-content: space-between;
+  gap: 8px;
+  min-width: 0;
+}
 .v7-phrase-label {
+  flex: 1 1 auto;
+  min-width: 0;
   font-size: .88rem;
   font-weight: 650;
-  color: #047857;
+  color: var(--text-primary);
   overflow-wrap: anywhere;
 }
+.v7-phrase-row[data-goals="pronunciation"] .v7-phrase-label { color: #0369A1; }
+.v7-phrase-row[data-goals="usage"] .v7-phrase-label { color: #047857; }
+.v7-phrase-row[data-goals="both"] .v7-phrase-label { color: #4338CA; }
+.v7-phrase-remove {
+  flex: 0 0 auto;
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  min-width: 44px;
+  min-height: 44px;
+  padding: 0;
+  border: 1px solid var(--card-border);
+  border-radius: 8px;
+  background: var(--background-primary);
+  color: var(--text-secondary);
+  font-size: 1.1rem;
+  line-height: 1;
+  cursor: pointer;
+}
+.v7-phrase-remove:hover { border-color: var(--focus); color: var(--text-primary); }
+.v7-phrase-remove:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
 .v7-goal-boxes {
   display: grid;
   grid-template-columns: repeat(2, minmax(0, 1fr));
-  gap: 6px;
+  gap: 8px;
 }
 .v7-goal-box {
   display: flex;
   align-items: center;
   justify-content: center;
-  gap: 6px;
   width: 100%;
   min-width: 44px;
   min-height: 44px;
   padding: 6px 8px;
-  border: 1px solid var(--card-border);
+  border: 1.5px solid var(--card-border);
   border-radius: 8px;
   background: var(--background-primary);
   color: var(--text-primary);
   font-size: .82rem;
-  font-weight: 600;
+  font-weight: 650;
   text-align: center;
   line-height: 1.25;
   cursor: pointer;
@@ -833,48 +983,129 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 }
 .v7-goal-box:hover { border-color: var(--focus); }
 .v7-goal-box:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
-.v7-goal-box[aria-pressed="true"] {
-  border-color: #059669;
-  background: rgb(16 185 129 / 18%);
-  color: #047857;
+.v7-goal-box[data-goal="pronunciation"][aria-pressed="true"] {
+  border-color: #0369A1;
+  background: #0369A1;
+  color: #FFFFFF;
 }
-.v7-goal-check {
-  display: inline-block;
-  min-width: 1em;
+.v7-goal-box[data-goal="usage"][aria-pressed="true"] {
+  border-color: #047857;
+  background: #047857;
+  color: #FFFFFF;
+}
+.notes-more-disclosure {
+  border-top: 1px solid var(--card-border);
+  padding-top: 6px;
+}
+.notes-more-summary {
+  display: inline-flex;
+  align-items: center;
+  justify-content: center;
+  min-width: 44px;
+  min-height: 44px;
+  padding: 0 12px;
+  border: 1px solid var(--card-border);
+  border-radius: 8px;
+  background: var(--background-secondary);
+  color: var(--text-primary);
   font-weight: 700;
+  cursor: pointer;
+  list-style: none;
 }
+.notes-more-summary::-webkit-details-marker { display: none; }
+.notes-more-summary:hover { border-color: var(--focus); }
+.notes-more-summary:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
+.notes-more-body {
+  display: grid;
+  gap: 8px;
+  margin-top: 8px;
+}
+.notes-more-actions {
+  display: flex;
+  flex-wrap: wrap;
+  gap: 8px;
+}
+.notes-more-actions button { min-height: 44px; }
+.notes-item-actions button { min-height: 44px; }
 .v7-prompt-host {
+  position: sticky;
+  bottom: 0;
+  z-index: 4;
   display: grid;
   gap: 8px;
   min-width: 0;
+  padding: 6px 0 10px;
+  background: var(--background-primary);
 }
 .v7-prompt-panel {
   display: grid;
   gap: 6px;
-  padding: 8px 10px;
+  padding: 10px;
   border: 1px solid var(--card-border);
-  border-radius: 8px;
+  border-radius: 10px;
   background: var(--background-secondary);
+  box-shadow: 0 -4px 12px rgb(15 23 42 / 10%);
   min-width: 0;
 }
 .v7-prompt-panel[hidden] { display: none; }
-.v7-prompt-actions { flex-wrap: wrap; gap: 6px; }
+.v7-prompt-actions { flex-wrap: wrap; gap: 8px; }
+.v7-prompt-actions button { min-height: 44px; }
 .v7-prompt-panel p { margin: 0; font-size: .84rem; }
+.v7-prompt-meta { font-size: .82rem; font-weight: 600; }
 .v7-analysis-slot { display: grid; gap: 6px; min-width: 0; }
+.v7-analysis-panel button { min-height: 44px; }
+@media (prefers-reduced-motion: reduce) {
+  .v7-brush-btn, .v7-word-btn, .v7-goal-box { transition: none; }
+}
 @media (prefers-color-scheme: dark) {
+  .v7-brush-btn[data-brush-goal="pronunciation"][aria-pressed="true"] {
+    background: #0284C7;
+    border-color: #38BDF8;
+    color: #F8FAFC;
+  }
+  .v7-brush-btn[data-brush-goal="usage"][aria-pressed="true"] {
+    background: #059669;
+    border-color: #4ADE80;
+    color: #F8FAFC;
+  }
   .v7-word-btn { color: #F8FAFC; }
   .v7-word-btn:hover { background: rgb(255 255 255 / 12%); }
   .v7-word-btn[data-selected="true"] {
+    color: #CBD5E1;
+    background: rgb(148 163 184 / 16%);
+    border-color: rgb(148 163 184 / 55%);
+  }
+  .v7-word-btn[data-selected="true"][data-goals="pronunciation"] {
+    color: #38BDF8;
+    background: rgb(56 189 248 / 16%);
+    border-color: rgb(56 189 248 / 60%);
+    box-shadow: inset 0 -2px 0 #38BDF8;
+  }
+  .v7-word-btn[data-selected="true"][data-goals="usage"] {
     color: #4ADE80;
-    background: rgb(34 197 94 / 16%);
-    border-color: rgb(74 222 128 / 55%);
+    background: rgb(74 222 128 / 16%);
+    border-color: rgb(74 222 128 / 60%);
+  }
+  .v7-word-btn[data-selected="true"][data-goals="both"] {
+    color: #C4B5FD;
+    background: rgb(139 92 246 / 20%);
+    border-color: #4ADE80;
+    box-shadow: inset 0 -2px 0 #38BDF8;
+  }
+  .v7-phrase-row[data-goals="pronunciation"] .v7-phrase-label { color: #38BDF8; }
+  .v7-phrase-row[data-goals="usage"] .v7-phrase-label { color: #4ADE80; }
+  .v7-phrase-row[data-goals="both"] .v7-phrase-label { color: #C4B5FD; }
+  .v7-goal-box[data-goal="pronunciation"][aria-pressed="true"] {
+    border-color: #38BDF8;
+    background: #0284C7;
+    color: #F8FAFC;
   }
-  .v7-phrase-label { color: #4ADE80; }
-  .v7-goal-box[aria-pressed="true"] {
-    border-color: #22C55E;
-    background: rgb(34 197 94 / 22%);
-    color: #86EFAC;
+  .v7-goal-box[data-goal="usage"][aria-pressed="true"] {
+    border-color: #4ADE80;
+    background: #059669;
+    color: #F8FAFC;
   }
+  .v7-prompt-panel { box-shadow: 0 -4px 16px rgb(0 0 0 / 40%); }
 }
 .popover-wrap { position: relative; display: inline-flex; }
 .popover-menu {
@@ -1020,25 +1251,25 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
 #note-quick-status { margin-top: 4px; font-size: .88rem; }
 .notes-panel {
   margin-top: 10px;
-  padding: 12px;
+  padding: 12px 12px 0;
   border: 1px solid var(--card-border);
   border-radius: 10px;
   background: var(--background-primary);
   display: grid;
   gap: 10px;
-  max-height: min(62vh, 520px);
+  max-height: min(72vh, 620px);
   overflow-y: auto;
+  overscroll-behavior: contain;
+  scroll-padding-bottom: 108px;
   min-width: 0;
 }
 .notes-panel[hidden] { display: none; }
 .notes-list {
   display: grid;
-  gap: 8px;
+  gap: 10px;
   list-style: none;
   margin: 0;
-  padding: 0;
-  max-height: min(44vh, 360px);
-  overflow-y: auto;
+  padding: 0 0 8px;
 }
 .notes-item {
   display: grid;
@@ -1305,11 +1536,14 @@ summary:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
   position: absolute;
   z-index: 4;
   bottom: 8px;
-  max-height: calc(100% - 72px);
+  max-height: calc(100% - 56px);
   overflow-y: auto;
   margin-top: 0;
   background: var(--background-secondary);
 }
+#study-workspace:fullscreen #notes-panel .v7-prompt-host {
+  background: var(--background-secondary);
+}
 #study-workspace:fullscreen #retell-nudge {
   inset-inline: auto 12px;
   max-width: min(460px, calc(100% - 24px));
```

## 5. Câu hỏi cụ thể cho Claude

1. Với `resolveLiveNote(note)` + `notesPanelSessionId` + `entriesContentSig` / `buildContentSig`, còn đường đua nào giữa hai tab hoặc giữa `Lưu cụm` và chọn từ khiến UI và bản ghi IndexedDB lệch nhau trước khi chép hoặc gửi Google AI không?
2. Khi `cancelActiveV7Drags()` giữ nguyên `v7SelectorCleanups` cho đến lần `disposeV7SelectorCleanups()` kế tiếp, có nhánh chuyển chế độ hoặc ẩn bảng nào có thể để sót listener `window` (`pointermove`/`pointerup`) không?
3. Trong `setV7NoteStatus(statusTarget, message)`, việc xóa `lastSessionNoteError` ở thao tác hợp lệ kế tiếp và khi ẩn `sessionSummaryBox` có trường hợp nào vô tình ẩn cảnh báo xung đột hai tab còn cần người học đọc không?
