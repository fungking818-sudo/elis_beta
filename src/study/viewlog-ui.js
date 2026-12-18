// @ts-check

import { buildViewlogAiPayload, validateViewlogFeedbackResponse } from '../ai/gemini.js';
import { addDays, isValidDateKey, localDateKey } from './review.js';
import {
  buildDailySummaryPayload, buildDailySummaryPrompt, createViewlogTracker, FLUSH_INTERVAL_MS, formatDurationVi,
  VIEWLOG_ACTIVITIES, VIEWLOG_ACTIVITY_LABELS, VIEWLOG_NOTE_MAX_CHARS,
} from './viewlog.js';

const TICK_INTERVAL_MS = 5_000;

/**
 * Controller for Viewlog lifecycle, periodic flushing, and "Nhật ký học" panel UI (Đợt 2b.5).
 *
 * @param {{
 *   document: Document,
 *   storage: {
 *     writeDayBatches: (dayBatches: Map<string, import('./viewlog.js').ViewlogBatch>) => Promise<void>,
 *     getDaySummary: (day: string) => Promise<ReturnType<import('./viewlog.js').aggregateViewlogDay>>,
 *   },
 * }} input
 */
export function createViewlogController({ document, storage, gemini }) {
  const win = document.defaultView;
  const byId = (id) => document.getElementById(id);

  const toggleButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-toggle'));
  const panel = byId('viewlog-panel');
  const prevDayButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-prev-day'));
  const dateInput = /** @type {HTMLInputElement | null} */ (byId('viewlog-date'));
  const nextDayButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-next-day'));
  const todayButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-today'));
  const syncWarning = byId('viewlog-sync-warning');
  const errorBox = byId('viewlog-error');
  const emptyBox = byId('viewlog-empty');
  const metricsBox = byId('viewlog-metrics');
  const totalTimeEl = byId('viewlog-total-time');
  const dictationCount = byId('viewlog-dictation-count');
  const reviewCount = byId('viewlog-review-count');
  const activitiesList = byId('viewlog-activities');
  const statsList = byId('viewlog-stats');
  const noteInput = /** @type {HTMLTextAreaElement | null} */ (byId('viewlog-note'));
  const noteCountEl = byId('viewlog-note-count');
  const copyButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-copy'));
  const aiPreviewButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-ai-preview-btn'));
  const aiPreviewBox = byId('viewlog-ai-preview-box');
  const aiPreviewMeta = byId('viewlog-ai-preview-meta');
  const aiPreviewText = /** @type {HTMLTextAreaElement | null} */ (byId('viewlog-ai-preview-text'));
  const aiSendButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-ai-send'));
  const aiCancelButton = /** @type {HTMLButtonElement | null} */ (byId('viewlog-ai-cancel'));
  const aiStatusEl = byId('viewlog-ai-status');
  const aiResultBox = byId('viewlog-ai-result');
  const aiObservationEl = byId('viewlog-ai-observation');
  const aiCaveatEl = byId('viewlog-ai-caveat');
  const aiNextDrillEl = byId('viewlog-ai-next-drill');
  const copyStatus = byId('viewlog-copy-status');
  const fallbackBox = byId('viewlog-fallback-box');
  const fallbackText = /** @type {HTMLTextAreaElement | null} */ (byId('viewlog-fallback-text'));

  function getNowMs() {
    const customNow = /** @type {any} */ (win)?.__elisNow;
    return typeof customNow === 'function' ? customNow() : Date.now();
  }

  function getTodayKey() {
    const override = /** @type {any} */ (win)?.__elisToday;
    if (isValidDateKey(override)) return override;
    return localDateKey(new Date(getNowMs()));
  }

  let selectedDay = getTodayKey();
  let lastFlushedAtMs = getNowMs();
  let lastTickDay = selectedDay;
  let loadToken = 0;
  let copyToken = 0;
  let aiToken = 0;
  let noteVersion = 0;
  /** @type {AbortController | null} */
  let aiAbort = null;
  let aiState = {
    previewOpen: false,
    previewKey: '',
    previewEpoch: -1,
    previewText: '',
    payload: /** @type {Record<string, unknown> | null} */ (null),
    sending: false,
    statusText: '',
    statusError: false,
    result: /** @type {{dataObservationVi: string, insufficientEvidenceVi: string, nextDrillVi: string} | null} */ (null),
  };
  let hasWriteError = false;
  let currentSummary = null;
  let listenersBound = false;
  /** In-memory only per-day notes for prompt copy (never persisted to IndexedDB). @type {Map<string, string>} */
  const dayNotes = new Map();

  const tracker = createViewlogTracker({
    getNow: getNowMs,
    onBatchReady: async (batches) => {
      await storage.writeDayBatches(batches);
    },
  });

  function renderSyncWarning() {
    if (!syncWarning) return;
    syncWarning.hidden = !hasWriteError;
    syncWarning.textContent = hasWriteError
      ? 'Dữ liệu Nhật ký học chưa lưu đủ vào máy; hệ thống sẽ thử lại khi có thể. Việc học và lưu bài không bị ảnh hưởng.'
      : '';
  }

  async function flushNow() {
    const now = getNowMs();
    lastFlushedAtMs = now;
    const res = await tracker.flush(now);
    hasWriteError = !res.ok;
    renderSyncWarning();
    return res;
  }

  function viewlogAiKey(day, note) {
    return `${day}::${noteVersion}::${note}`;
  }

  function renderViewlogAi() {
    const canPreview = Boolean(currentSummary) && !aiState.sending;
    if (aiPreviewButton) aiPreviewButton.disabled = !canPreview;
    if (aiPreviewBox) {
      const showPreview = aiState.previewOpen && Boolean(currentSummary);
      aiPreviewBox.hidden = !showPreview;
      if (showPreview) {
        const st = gemini?.getStatus?.();
        if (aiPreviewMeta) {
          aiPreviewMeta.textContent = st?.storageMessage || (st?.ready && st.sessionEpoch !== aiState.previewEpoch
            ? 'Cài đặt AI đã đổi. Hãy bấm Xem trước lại.'
            : st?.ready
            ? `Model: ${st.model} · Chỉ gửi số liệu ngày ${selectedDay} và ghi chú (nếu có).`
            : 'Chưa bật hoặc chưa nhập khóa Google AI — bạn có thể bật ở mục Google AI (tùy chọn) hoặc dùng Sao chép prompt tổng kết.');
        }
        if (aiPreviewText && aiPreviewText.value !== aiState.previewText) {
          aiPreviewText.value = aiState.previewText;
        }
        if (aiSendButton) aiSendButton.disabled = aiState.sending;
      }
    }
    if (aiStatusEl) {
      const showStatus = Boolean(aiState.statusText);
      aiStatusEl.hidden = !showStatus;
      aiStatusEl.textContent = showStatus ? aiState.statusText : '';
      aiStatusEl.classList.toggle('error', Boolean(showStatus && aiState.statusError));
      aiStatusEl.classList.toggle('secondary', !aiState.statusError);
    }
    if (aiResultBox) {
      const showResult = Boolean(aiState.result);
      aiResultBox.hidden = !showResult;
      if (showResult && aiState.result) {
        if (aiObservationEl) aiObservationEl.textContent = aiState.result.dataObservationVi;
        if (aiCaveatEl) aiCaveatEl.textContent = aiState.result.insufficientEvidenceVi;
        if (aiNextDrillEl) aiNextDrillEl.textContent = aiState.result.nextDrillVi;
      }
    }
  }

  function invalidateViewlogAi({ clearResult = true, closePreview = true, statusText = '', isError = false } = {}) {
    aiToken += 1;
    if (aiAbort) {
      try {
        aiAbort.abort();
      } catch {
        // Ignore already-aborted controller.
      }
      aiAbort = null;
    }
    aiState.sending = false;
    if (closePreview) {
      aiState.previewOpen = false;
      aiState.previewKey = '';
      aiState.previewText = '';
      aiState.payload = null;
    }
    if (clearResult) {
      aiState.result = null;
    }
    aiState.statusText = statusText;
    aiState.statusError = isError;
    renderViewlogAi();
  }

  async function openViewlogAiPreview() {
    if (!panel || panel.hidden || aiState.sending) return;
    const targetDay = selectedDay;
    const summary = currentSummary ?? await loadSelectedDay({ flushFirst: true, preserveCopyToken: true });
    if (!summary || targetDay !== selectedDay || panel.hidden) return;
    const note = dayNotes.get(targetDay) ?? '';
    const dailyPayload = buildDailySummaryPayload({ summary, note });
    const built = buildViewlogAiPayload(dailyPayload);
    aiState.previewOpen = true;
    aiState.previewEpoch = gemini?.getStatus().sessionEpoch ?? -1;
    aiState.previewKey = viewlogAiKey(targetDay, note);
    aiState.previewText = built.previewText;
    aiState.payload = dailyPayload;
    aiState.statusText = '';
    aiState.statusError = false;
    renderViewlogAi();
  }

  async function sendViewlogAi() {
    if (!panel || panel.hidden || aiState.sending || aiAbort) return;
    const targetDay = selectedDay;
    const note = dayNotes.get(targetDay) ?? '';
    const snapKey = viewlogAiKey(targetDay, note);
    if (!aiState.previewOpen || aiState.previewKey !== snapKey || !aiState.payload) {
      aiState.statusText = 'Hãy bấm Xem trước gửi Google AI để kiểm tra số liệu ngày đã chọn trước khi gửi.';
      aiState.statusError = true;
      renderViewlogAi();
      return;
    }
    if (!gemini) {
      aiState.statusText = 'Chưa cấu hình Google AI. Bạn vẫn có thể dùng Sao chép prompt tổng kết.';
      aiState.statusError = true;
      renderViewlogAi();
      return;
    }
    const built = buildViewlogAiPayload(aiState.payload);
    const token = ++aiToken;
    const capturedNoteVersion = noteVersion;
    const controller = new AbortController();
    aiAbort = controller;
    aiState.sending = true;
    aiState.statusText = 'Đang gửi số liệu ngày đã chọn tới Google AI…';
    aiState.statusError = false;
    renderViewlogAi();

    const res = await gemini.sendStructured({
      systemInstruction: built.systemInstruction,
      userText: built.userText,
      responseSchema: built.responseSchema,
      validate: validateViewlogFeedbackResponse,
      expectedEpoch: aiState.previewEpoch,
      signal: controller.signal,
    });

    if (aiAbort === controller) aiAbort = null;
    if (token !== aiToken || panel.hidden || targetDay !== selectedDay || capturedNoteVersion !== noteVersion) {
      return;
    }
    aiState.sending = false;
    if (res.ok) {
      aiState.result = res.data;
      aiState.previewOpen = false;
      aiState.statusText = `Đã nhận nhận xét ngày ${targetDay} từ Google AI (${res.model}).`;
      aiState.statusError = false;
    } else if (res.stale) {
      aiState.statusText = 'Đã hủy phiên gửi Google AI do thay đổi khóa, quyền hoặc cấu hình.';
      aiState.statusError = true;
    } else {
      aiState.statusText = res.message;
      aiState.statusError = true;
    }
    renderViewlogAi();
  }

  function clearCopyFeedback() {
    copyToken++;
    if (copyStatus) {
      copyStatus.hidden = true;
      copyStatus.textContent = '';
    }
    if (fallbackBox) fallbackBox.hidden = true;
    if (fallbackText) fallbackText.value = '';
  }

  function syncNoteField() {
    if (!noteInput) return;
    const value = dayNotes.get(selectedDay) ?? '';
    if (noteInput.value !== value) noteInput.value = value;
    if (noteCountEl) noteCountEl.textContent = `${value.length} / ${VIEWLOG_NOTE_MAX_CHARS}`;
  }

  function syncDateControls() {
    const today = getTodayKey();
    if (dateInput) {
      dateInput.max = today;
      if (dateInput.value !== selectedDay) dateInput.value = selectedDay;
    }
    if (nextDayButton) nextDayButton.disabled = selectedDay >= today;
    if (todayButton) todayButton.disabled = selectedDay === today;
    syncNoteField();
  }

  /** @param {ReturnType<import('./viewlog.js').aggregateViewlogDay>} summary */
  function renderSummary(summary) {
    currentSummary = summary;
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = '';
    }
    if (!summary.hasActivity) {
      if (emptyBox) emptyBox.hidden = false;
      if (metricsBox) metricsBox.hidden = true;
      if (copyButton) copyButton.disabled = false;
      renderViewlogAi();
      return;
    }
    if (emptyBox) emptyBox.hidden = true;
    if (metricsBox) metricsBox.hidden = false;
    if (totalTimeEl) totalTimeEl.textContent = formatDurationVi(summary.totalMs);
    if (dictationCount) dictationCount.textContent = String(summary.dictationCues);
    if (reviewCount) reviewCount.textContent = String(summary.reviewCues);
    if (activitiesList) {
      activitiesList.hidden = !summary.totalMs;
      activitiesList.replaceChildren(...VIEWLOG_ACTIVITIES.map((act) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = VIEWLOG_ACTIVITY_LABELS[act];
        const value = document.createElement('strong');
        value.textContent = formatDurationVi(summary.byActivityMs[act] ?? 0);
        const bar = document.createElement('progress');
        bar.max = summary.totalMs || 1;
        bar.value = summary.byActivityMs[act] ?? 0;
        bar.setAttribute('aria-hidden', 'true');
        li.append(name, bar, value);
        li.hidden = !bar.value;
        return li;
      }));
    }
    if (statsList) {
      const items = [
        ['Lượt hé chữ', String(summary.letterHints)],
        ['Lượt hiện từ', String(summary.wordHints)],
        ['Lần rời tab khi đang học', String(summary.tabLeaves)],
        ['Lần nghỉ quá 60 giây', String(summary.idleTimeouts)],
      ];
      statsList.replaceChildren(...items.map(([label, value]) => {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = label;
        const strong = document.createElement('strong');
        strong.textContent = value;
        li.append(span, strong);
        return li;
      }));
    }
    if (copyButton) copyButton.disabled = false;
    renderViewlogAi();
  }

  function enterDayLoadingState({ preserveCopyToken = false } = {}) {
    currentSummary = null;
    if (!preserveCopyToken) clearCopyFeedback();
    if (metricsBox) metricsBox.hidden = true;
    if (emptyBox) emptyBox.hidden = true;
    if (errorBox) {
      errorBox.hidden = true;
      errorBox.textContent = '';
    }
    if (copyButton) copyButton.disabled = true;
    if (aiPreviewButton) aiPreviewButton.disabled = true;
  }

  async function loadSelectedDay({ flushFirst = true, preserveCopyToken = false } = {}) {
    if (!panel) return null;
    const targetDay = selectedDay;
    const token = ++loadToken;
    syncDateControls();
    enterDayLoadingState({ preserveCopyToken });
    if (flushFirst) await flushNow();
    if (token !== loadToken || targetDay !== selectedDay) return null;
    try {
      const summary = await storage.getDaySummary(targetDay);
      if (token !== loadToken || targetDay !== selectedDay) return null;
      renderSummary(summary);
      return summary;
    } catch {
      if (token !== loadToken || targetDay !== selectedDay) return null;
      currentSummary = null;
      if (emptyBox) emptyBox.hidden = true;
      if (metricsBox) metricsBox.hidden = true;
      if (errorBox) {
        errorBox.textContent = 'Không đọc được Nhật ký học. Dữ liệu thư viện và bài học vẫn an toàn.';
        errorBox.hidden = false;
      }
      if (copyButton) copyButton.disabled = true;
      renderViewlogAi();
      return null;
    }
  }

  function setOpen(open) {
    if (!panel || !toggleButton) return;
    panel.hidden = !open;
    toggleButton.setAttribute('aria-expanded', String(open));
    clearCopyFeedback();
    invalidateViewlogAi({ clearResult: !open, closePreview: true });
    if (open) {
      if (!isValidDateKey(selectedDay)) selectedDay = getTodayKey();
      void loadSelectedDay({ flushFirst: true });
    }
  }

  function selectDay(day) {
    const today = getTodayKey();
    if (!isValidDateKey(day) || day > today) return;
    selectedDay = day;
    invalidateViewlogAi({ clearResult: true, closePreview: true });
    enterDayLoadingState();
    if (panel && !panel.hidden) {
      void loadSelectedDay({ flushFirst: true });
    } else {
      syncDateControls();
    }
  }

  async function copySummaryPrompt() {
    if (!panel || panel.hidden) return;
    const targetDay = selectedDay;
    const token = ++copyToken;
    if (fallbackBox) fallbackBox.hidden = true;
    if (fallbackText) fallbackText.value = '';
    const summary = await loadSelectedDay({ flushFirst: true, preserveCopyToken: true });
    if (token !== copyToken || targetDay !== selectedDay || !summary || panel.hidden) return;
    const note = dayNotes.get(targetDay) ?? '';
    const prompt = buildDailySummaryPrompt({ summary, note });
    try {
      const clipboard = win?.navigator?.clipboard;
      if (!clipboard || typeof clipboard.writeText !== 'function') {
        throw new Error('Clipboard unavailable');
      }
      await clipboard.writeText(prompt);
      if (token !== copyToken || targetDay !== selectedDay || panel.hidden) return;
      if (copyStatus) {
        copyStatus.textContent = `Đã sao chép prompt tổng kết ngày ${targetDay}.`;
        copyStatus.hidden = false;
      }
    } catch {
      if (token !== copyToken || targetDay !== selectedDay || panel.hidden) return;
      if (copyStatus) {
        copyStatus.textContent = 'Không thể tự sao chép vào clipboard. Hãy chọn và sao chép thủ công bên dưới.';
        copyStatus.hidden = false;
      }
      if (fallbackText) fallbackText.value = prompt;
      if (fallbackBox) fallbackBox.hidden = false;
    }
  }

  function onHeartbeat() {
    const now = getNowMs();
    const expired = tracker.tick(now);
    const currentDay = localDateKey(new Date(now));
    const dayRolled = currentDay !== lastTickDay;
    if (dayRolled) lastTickDay = currentDay;
    const st = tracker.getState();
    const periodicDue = st.activeStartMs !== null && now - lastFlushedAtMs >= FLUSH_INTERVAL_MS;
    if (expired || dayRolled || periodicDue || (hasWriteError && st.pendingDays > 0)) {
      void flushNow();
    }
  }

  function handleVisibilityChange() {
    const visible = document.visibilityState === 'visible';
    const leftWhileActive = tracker.setVisible(visible, getNowMs());
    if (!visible || leftWhileActive) {
      void flushNow();
    }
  }

  function handlePageHide() {
    tracker.setVisible(false, getNowMs());
    void flushNow();
  }

  function handlePageShow() {
    tracker.setVisible(document.visibilityState === 'visible', getNowMs());
  }

  if (!listenersBound) {
    listenersBound = true;
    tracker.setVisible(document.visibilityState === 'visible', getNowMs());
    document.addEventListener('visibilitychange', handleVisibilityChange);
    win?.addEventListener('pagehide', handlePageHide);
    win?.addEventListener('pageshow', handlePageShow);
    win?.setInterval(onHeartbeat, TICK_INTERVAL_MS);

    toggleButton?.addEventListener('click', () => setOpen(Boolean(panel?.hidden)));
    prevDayButton?.addEventListener('click', () => selectDay(addDays(selectedDay, -1)));
    nextDayButton?.addEventListener('click', () => {
      const next = addDays(selectedDay, 1);
      if (next <= getTodayKey()) selectDay(next);
    });
    todayButton?.addEventListener('click', () => selectDay(getTodayKey()));
    dateInput?.addEventListener('change', () => {
      if (dateInput.value) selectDay(dateInput.value);
    });
    noteInput?.addEventListener('input', () => {
      const value = noteInput.value.slice(0, VIEWLOG_NOTE_MAX_CHARS);
      if (noteInput.value !== value) noteInput.value = value;
      if (value) dayNotes.set(selectedDay, value);
      else dayNotes.delete(selectedDay);
      if (noteCountEl) noteCountEl.textContent = `${value.length} / ${VIEWLOG_NOTE_MAX_CHARS}`;
      noteVersion += 1;
      invalidateViewlogAi({ clearResult: true, closePreview: true });
      clearCopyFeedback();
    });
    copyButton?.addEventListener('click', () => { void copySummaryPrompt(); });
    aiPreviewButton?.addEventListener('click', () => { void openViewlogAiPreview(); });
    aiSendButton?.addEventListener('click', () => { void sendViewlogAi(); });
    aiCancelButton?.addEventListener('click', () => {
      invalidateViewlogAi({ clearResult: false, closePreview: true });
    });
    gemini?.subscribe?.(() => {
      if (panel && !panel.hidden) renderViewlogAi();
    });
    syncDateControls();
  }

  return {
    syncActivity({ activity, sourceKey }) {
      const changed = tracker.setContext({ activity, sourceKey }, getNowMs());
      if (changed) void flushNow();
    },
    resetPlayback() {
      const stopped = tracker.resetPlayback(getNowMs());
      if (stopped) void flushNow();
    },
    observePlayer(ev) {
      const transitioned = tracker.observePlayer(ev, getNowMs());
      if (transitioned) void flushNow();
    },
    recordInteraction() {
      tracker.recordInteraction(getNowMs());
    },
    recordCheckedCue(ref) {
      tracker.recordCheckedCue(ref, getNowMs());
      void flushNow();
    },
    recordHint(kind) {
      tracker.recordHint(kind, getNowMs());
      void flushNow();
    },
    flushNow,
    tickNow: onHeartbeat,
    refresh() {
      if (panel && !panel.hidden) void loadSelectedDay({ flushFirst: true });
    },
    getSelectedDay: () => selectedDay,
    getSummary: () => currentSummary,
  };
}
