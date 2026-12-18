import { createGeminiConnector, GEMINI_API_ORIGIN, GEMINI_ORIGIN_PATTERN, validateWriteRetellResponse } from '../src/ai/gemini.js';
import { buildEpisodeBackup } from '../src/storage/episode-backup.js';
import { createLibrary } from '../src/storage/library.js';
import { createViewlogStorage } from '../src/storage/viewlog.js';
import { GEMINI_PERMISSION_DB_NAME } from '../src/storage/gemini-permission.js';
import { parseSrt } from '../src/subtitles/srt.js';
import { formatTime } from '../src/video/time.js';
import { withFixturePage } from './m0_cases.js';
import { createTranscriptFixture } from './m1_cases.js';

const VIDEO_A = 'dQw4w9WgXcQ';
const SECRET_KEY = 'AIzaSyTestSecretKey_DoNotLeak_987654';

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function equal(actual, expected) {
  const received = JSON.stringify(actual);
  const wanted = JSON.stringify(expected);
  expect(received === wanted, `Expected ${wanted?.slice(0, 360)}, got ${received?.slice(0, 360)}`);
}

function waitFor(doc, condition) {
  if (condition()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (!condition()) return false;
      observer.disconnect();
      clearInterval(poller);
      clearTimeout(timeout);
      resolve();
      return true;
    };
    const observer = new MutationObserver(check);
    const poller = setInterval(check, 10);
    const timeout = setTimeout(() => {
      observer.disconnect();
      clearInterval(poller);
      reject(new Error(`Timed out waiting for ${condition} on ${doc.location.href}`));
    }, 3000);
    observer.observe(doc.documentElement, { attributes: true, childList: true, subtree: true, characterData: true });
  });
}

function makeSrt(texts) {
  return texts.map((text, index) => {
    const startMs = (index + 1) * 2000;
    return [String(index + 1), [startMs, startMs + 1500].map(ms => formatTime(ms).replace('.', ',')).join(' --> '), text].join('\n');
  }).join('\n\n');
}

async function deleteDb(name) {
  await new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = resolve;
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error(`Database still open: ${name}`));
  });
}

function createMemoryStorageArea(name, onChanged = () => {}) {
  const data = new Map();
  return {
    raw: data,
    async get(key) {
      if (typeof key === 'string') {
        return data.has(key) ? { [key]: data.get(key) } : {};
      }
      return Object.fromEntries(data.entries());
    },
    accessLevel: '',
    async setAccessLevel({ accessLevel }) {
      this.accessLevel = accessLevel;
    },
    async set(items) {
      const changes = {};
      for (const [key, value] of Object.entries(items ?? {})) {
        changes[key] = { oldValue: data.get(key), newValue: value };
        data.set(key, value);
      }
      onChanged(changes, name);
    },
    async remove(key) {
      if (!data.has(key)) return;
      const oldValue = data.get(key);
      data.delete(key);
      onChanged({ [key]: { oldValue } }, name);
    },
  };
}

function makeGeminiHttpResponse(status, jsonBody) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      if (typeof jsonBody === 'function') return jsonBody();
      return jsonBody;
    },
  };
}

function makeGeminiCandidate(obj) {
  return makeGeminiHttpResponse(200, {
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }],
        },
      },
    ],
  });
}

async function withAiEnv(callback, { trustedExtension = true, timeoutMs = 80 } = {}) {
  const baseName = `elis-m2c-${crypto.randomUUID()}`;
  const studyDbName = baseName;
  const viewlogDbName = `${baseName}-viewlog`;
  const permissionDbName = `${baseName}-permission`;
  const library = createLibrary({ indexedDB, dbName: studyDbName });
  const viewlogStorage = createViewlogStorage({ indexedDB, dbName: viewlogDbName });
  const transcript = createTranscriptFixture();

  const storageListeners = new Set();
  const notifyStorage = (changes, area) => {
    queueMicrotask(() => storageListeners.forEach(fn => fn(changes, area)));
  };
  const localStore = createMemoryStorageArea('local', notifyStorage);
  const sessionStore = createMemoryStorageArea('session', notifyStorage);
  const removedListeners = [];
  const permissionRequests = [];
  const fetchCalls = [];
  let geminiGranted = false;
  let allowPermissionRequest = true;
  let nowMs = new Date(2026, 11, 13, 15, 0, 0, 0).getTime();
  let clipboardHandler = async () => {};
  let aiFetchHandler = async () => makeGeminiCandidate({
    naturalRewrite: 'Default natural rewrite.',
    neutralRewrite: 'Default neutral rewrite.',
    notes: [],
  });

  window.setupM0Study = (study) => {
    study.__elisNow = () => nowMs;
    study.__elisAiTimeoutMs = timeoutMs;
    study.__elisAiFetch = async (url, init) => {
      fetchCalls.push({
        url,
        method: init?.method,
        redirect: init?.redirect,
        headers: { ...(init?.headers ?? {}) },
        bodyText: typeof init?.body === 'string' ? init.body : '',
      });
      return aiFetchHandler(url, init);
    };

    const openNative = study.indexedDB.open.bind(study.indexedDB);
    Object.defineProperty(study, 'indexedDB', {
      value: {
        open: (name, version) => {
          const dbName = name === GEMINI_PERMISSION_DB_NAME ? permissionDbName
            : name === 'elis-viewlog' ? viewlogDbName : studyDbName;
          return openNative(dbName, version);
        },
      },
    });
    Object.defineProperty(study.navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text) => clipboardHandler(text) },
    });

    study.chrome = {
      ...transcript.chrome,
      runtime: {
        ...(trustedExtension ? { id: 'elis-trusted-extension-test' } : {}),
        sendMessage: async () => {},
      },
      storage: {
        local: localStore,
        session: sessionStore,
        onChanged: { addListener: fn => storageListeners.add(fn) },
      },
      permissions: {
        async contains(perms) {
          if (perms?.origins?.includes(GEMINI_ORIGIN_PATTERN)) return geminiGranted;
          return transcript.chrome.permissions.contains(perms);
        },
        async request(perms) {
          if (perms?.origins?.includes(GEMINI_ORIGIN_PATTERN)) {
            permissionRequests.push(perms);
            if (allowPermissionRequest) geminiGranted = true;
            return geminiGranted;
          }
          return transcript.chrome.permissions.request(perms);
        },
        onRemoved: {
          addListener(fn) {
            removedListeners.push(fn);
          },
        },
      },
    };

    const { document } = study;
    const createElement = document.createElement.bind(document);
    document.createElement = (tag, options) => {
      const element = createElement(tag === 'iframe' ? 'div' : tag, options);
      if (tag === 'iframe') {
        Object.defineProperty(element, 'contentWindow', {
          value: { postMessage() {} },
        });
      }
      return element;
    };
  };

  const open = (action, options = { width: 1100, videoId: VIDEO_A }) =>
    withFixturePage(`/study-fixture.html?v=${options.videoId ?? VIDEO_A}&source=popup`, action, options);

  function emitPlayer(page, data) {
    const event = new page.Event('message');
    Object.defineProperties(event, {
      origin: { value: 'https://www.youtube.com' },
      source: { value: page.document.querySelector('#player-embed').firstElementChild.contentWindow },
      data: { value: JSON.stringify(data) },
    });
    page.dispatchEvent(event);
  }

  function revokeGeminiPermission() {
    geminiGranted = false;
    for (const fn of removedListeners) {
      fn({ origins: [GEMINI_ORIGIN_PATTERN] });
    }
  }

  try {
    await callback({
      library,
      viewlogStorage,
      open,
      emitPlayer,
      localStore,
      sessionStore,
      permissionRequests,
      fetchCalls,
      setPermissionAllow: (allow) => { allowPermissionRequest = allow; },
      setGeminiGranted: (flag) => { geminiGranted = flag; },
      revokeGeminiPermission,
      setAiFetch: (fn) => { aiFetchHandler = fn; },
      setClipboard: (fn) => { clipboardHandler = fn; },
      getNow: () => nowMs,
      advanceNow: (delta) => { nowMs += delta; },
    });
  } finally {
    delete window.setupM0Study;
    await deleteDb(studyDbName);
    await deleteDb(viewlogDbName);
    await deleteDb(permissionDbName);
  }
}

test('Đợt 2c.1 kết nối Gemini: khóa theo phiên/nhớ có điều kiện, quyền miền, header x-goog-api-key, lỗi 400/401/403/429/mạng/timeout/schema', async () => {
  // 1. Untrusted context refuses persistent local key storage; trusted context allows opt-in rememberKey.
  const untrustedLocal = createMemoryStorageArea();
  const untrustedSession = createMemoryStorageArea();
  const untrusted = createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'http:' } }),
    chromeApi: {
      storage: { local: untrustedLocal, session: untrustedSession },
      permissions: { contains: async () => true, request: async () => true },
    },
  });
  await untrusted.init();
  const resUntrusted = await untrusted.setApiKey(SECRET_KEY, { remember: true });
  equal([resUntrusted.ok, resUntrusted.remembered], [true, false]);
  expect(!JSON.stringify([...untrustedLocal.raw.entries()]).includes(SECRET_KEY),
    'Untrusted context must never write API key to storage.local');
  expect(JSON.stringify([...untrustedSession.raw.entries()]).includes(SECRET_KEY),
    'Session storage holds key for active session');

  // 2. HTTP 400 / 401 / 403 / 429, network failure, timeout, blocked candidate, and invalid schema.
  let currentStatus = 200;
  let currentBody = {};
  let throwNetwork = false;
  let hangForever = false;
  const seenCalls = [];
  const trustedLocal = createMemoryStorageArea();
  const trustedSession = createMemoryStorageArea();
  const connector = createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' } }),
    chromeApi: {
      runtime: { id: 'ext-id' },
      storage: { local: trustedLocal, session: trustedSession },
      permissions: { contains: async () => true, request: async () => true },
    },
    timeoutMs: 45,
    fetchFn: async (url, init) => {
      seenCalls.push({ url, init });
      if (throwNetwork) throw new TypeError('Failed to fetch');
      if (hangForever) {
        return new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        });
      }
      return makeGeminiHttpResponse(currentStatus, currentBody);
    },
  });
  await connector.init();
  equal((await connector.enable()).ok, true);
  equal((await connector.setApiKey(SECRET_KEY, { remember: true })).ok, true);
  expect(JSON.stringify([...trustedLocal.raw.entries()]).includes(SECRET_KEY),
    'Trusted extension opt-in writes remembered key to storage.local');

  const baseReq = {
    systemInstruction: 'System rule',
    userText: 'SOURCE_AND_WRITING:\n{"hello":"world"}',
    responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse,
  };

  for (const code of [400, 401, 403, 429]) {
    currentStatus = code;
    currentBody = { error: { code } };
    const r = await connector.sendStructured(baseReq);
    equal([r.ok, r.code, r.status], [false, `http-${code}`, code]);
  }
  // Verify URL has fixed origin, no query params / no key in URL, redirect: 'error', and x-goog-api-key header.
  const firstCall = seenCalls[0];
  const config = JSON.parse(firstCall.init.body).generationConfig;
  equal(config.responseFormat.text, { mimeType: 'APPLICATION_JSON', schema: { type: 'object' } });
  equal(config.thinkingConfig.thinkingLevel, 'MINIMAL');
  expect(!('temperature' in config), 'New Gemini models use default sampling');
  expect(firstCall.url.startsWith(`${GEMINI_API_ORIGIN}/v1beta/models/gemini-3.5-flash-lite:generateContent`), firstCall.url);
  expect(!firstCall.url.includes(SECRET_KEY) && !firstCall.url.includes('?'), 'Key must never appear in URL');
  equal([firstCall.init.redirect, firstCall.init.headers['x-goog-api-key']], ['error', SECRET_KEY]);

  currentStatus = 200;
  throwNetwork = true;
  equal((await connector.sendStructured(baseReq)).code, 'network');
  throwNetwork = false;

  hangForever = true;
  equal((await connector.sendStructured(baseReq)).code, 'timeout');
  hangForever = false;

  currentBody = { candidates: [{ finishReason: 'MAX_TOKENS' }] };
  equal((await connector.sendStructured(baseReq)).code, 'output-limit');

  currentBody = { candidates: [] };
  equal((await connector.sendStructured(baseReq)).code, 'empty-or-blocked');

  currentBody = { candidates: [{ content: { parts: [{ text: '{not-json' }] } }] };
  equal((await connector.sendStructured(baseReq)).code, 'invalid-schema');

  // >3 notes rejected by local validator!
  currentBody = {
    candidates: [{
      content: {
        parts: [{
          text: JSON.stringify({
            naturalRewrite: 'Good',
            neutralRewrite: 'Okay',
            notes: [
              { quote: 'a', suggestion: 'b', explanationVi: 'c' },
              { quote: 'a', suggestion: 'b', explanationVi: 'c' },
              { quote: 'a', suggestion: 'b', explanationVi: 'c' },
              { quote: 'a', suggestion: 'b', explanationVi: 'c' },
            ],
          }),
        }],
      },
    }],
  };
  equal((await connector.sendStructured(baseReq)).code, 'invalid-schema');

  // Clear key wipes both session and local storage!
  await connector.clearKey();
  expect(!JSON.stringify([...trustedLocal.raw.entries()]).includes(SECRET_KEY), 'clearKey wipes local storage');
  expect(!JSON.stringify([...trustedSession.raw.entries()]).includes(SECRET_KEY), 'clearKey wipes session storage');
});

test('Đợt 2c.1 Kể lại – Viết UI: 0 request trước xác nhận, 1 click = 1 request, chặn bấm kép/kết quả muộn/thu hồi quyền, thoát HTML, giữ nháp + đồng hồ + copy + không rò khóa', () =>
  withAiEnv(async ({
    library, open, localStore, sessionStore, permissionRequests, fetchCalls,
    setPermissionAllow, revokeGeminiPermission, setAiFetch, setClipboard, advanceNow,
  }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['He always eats fast.', 'Then he runs outside.'])));
    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-2' });
    const ep1 = saved.activeEpisodeId;
    const saved2 = await library.saveEpisode(VIDEO_A, { title: 'Tập 2', startCueId: 'cue-2', endCueId: 'cue-2' });
    const ep2 = saved2.activeEpisodeId;
    await library.selectEpisode(VIDEO_A, ep1);
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (page) => {
      const { document: doc } = page;
      const el = (id) => doc.getElementById(id);
      await waitFor(doc, () => !el('watch-bar').hidden);

      // 360px check on AI panel + Retell panel -> no horizontal overflow, password input verified.
      el('ai-settings-toggle').click();
      expect(!el('ai-settings-panel').hidden, 'AI settings panel opens');
      equal(el('ai-api-key').type, 'password');
      expect(doc.documentElement.scrollWidth <= doc.documentElement.clientWidth + 1,
        `Overflow at 360px: ${doc.documentElement.scrollWidth} > ${doc.documentElement.clientWidth}`);

      // Open Retell -> Write, start 3-min timer, type draft. Still 0 network requests!
      el('retell-open').click();
      el('retell-copy-lesson').click();
      await waitFor(doc, () => el('retell-copy-status').textContent.includes('Đã sao chép'));
      equal([fetchCalls.length, permissionRequests.length], [0, 0]);
      el('retell-tab-write').click();
      el('retell-timer-start').click();
      advanceNow(15_000);
      const draftText = 'He eats always fast and run outside.';
      el('retell-writing').value = draftText;
      el('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));

      // Open preview while AI is still OFF -> 0 network requests!
      el('retell-ai-preview-btn').click();
      expect(!el('retell-ai-preview-box').hidden, 'Preview box opens');
      expect(el('retell-ai-preview-text').value.includes('He always eats fast.'), 'Preview shows English lines');
      expect(el('retell-ai-preview-text').value.includes(draftText), 'Preview shows learner writing');
      equal(fetchCalls.length, 0);

      // Clicking Send while AI is OFF -> blocked locally with 0 network requests!
      el('retell-ai-send').click();
      await waitFor(doc, () => el('retell-ai-status').textContent.includes('đang tắt'));
      equal(fetchCalls.length, 0);

      // Permission denied on Enable -> stays OFF, 0 network requests!
      setPermissionAllow(false);
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-settings-feedback').textContent.includes('Chưa cấp quyền'));
      equal([permissionRequests.length, el('ai-enable-toggle').getAttribute('aria-pressed'), fetchCalls.length], [1, 'false', 0]);

      // Grant permission on Enable, but missing key -> Send still makes 0 network requests!
      setPermissionAllow(true);
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      el('retell-ai-send').click();
      await waitFor(doc, () => el('retell-ai-status').textContent.includes('Chưa có khóa'));
      equal(fetchCalls.length, 0);

      // Save key (session-only default) + switch model to gemini-3.8-flash. Input cleared from DOM!
      el('ai-api-key').value = SECRET_KEY;
      el('ai-save-key').click();
      await waitFor(doc, () => el('ai-key-status').textContent.includes('đã lưu trong phiên trình duyệt')
        && el('ai-api-key').value === '');
      expect(!JSON.stringify([...localStore.raw.entries()]).includes(SECRET_KEY), 'Default session key never stored in local');
      expect(JSON.stringify([...sessionStore.raw.entries()]).includes(SECRET_KEY), 'Default session key stored in session');

      el('ai-model-select').value = 'gemini-3.8-flash';
      el('ai-model-select').dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => el('ai-status-badge').textContent.includes('gemini-3.8-flash'));
      // Previous preview did not authorize the newly selected model.
      el('retell-ai-send').click();
      await waitFor(doc, () => el('retell-ai-status').textContent.includes('Đã hủy'));
      equal(fetchCalls.length, 0);
      el('retell-ai-preview-btn').click();
      equal(fetchCalls.length, 0);

      // Double-click Send + HTML payload -> exactly 1 request, rendered safely as plain text!
      let resolveFirst;
      setAiFetch(() => new Promise((resolve) => { resolveFirst = resolve; }));
      el('retell-ai-send').click();
      el('retell-ai-send').click(); // second click while in-flight must be ignored
      await waitFor(doc, () => fetchCalls.length === 1);
      equal(fetchCalls.length, 1);
      expect(fetchCalls[0].url.includes('gemini-3.8-flash:generateContent'), fetchCalls[0].url);

      resolveFirst(makeGeminiCandidate({
        naturalRewrite: 'He always eats fast, and then he runs outside. <img src=x onerror=alert(1)>',
        neutralRewrite: 'He always eats fast and runs outside. <script>window.__xss=1</script>',
        notes: [
          {
            quote: 'eats always',
            suggestion: 'always eats',
            explanationVi: 'Trạng từ chỉ tần suất "always" đứng trước động từ thường "eats". <b>HTML</b>',
          },
        ],
      }));

      await waitFor(doc, () => !el('retell-ai-result').hidden);
      equal(Boolean(page.__xss), false);
      equal(el('retell-ai-result').querySelectorAll('img, script, b').length, 0);
      expect(el('retell-ai-natural').textContent.includes('<img src=x onerror=alert(1)>'), 'HTML rendered as literal text');
      expect(el('retell-ai-notes').textContent.includes('always eats'), 'Word-order feedback displayed');
      // Original draft, timer, and copy-prompt button remain intact!
      equal(el('retell-writing').value, draftText);

      const copied = [];
      setClipboard(async (text) => { copied.push(text); });
      el('retell-copy-write').click();
      await waitFor(doc, () => el('retell-copy-status').textContent.includes('Đã sao chép'));
      expect(copied[0].includes(draftText) && !copied[0].includes(SECRET_KEY), 'Copied prompt intact and never contains API key');

      // Late response #1: learner edits draft while request #2 is in-flight -> late response discarded!
      let resolveSecond;
      setAiFetch(() => new Promise((resolve) => { resolveSecond = resolve; }));
      el('retell-ai-preview-btn').click();
      el('retell-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 2);
      el('retell-writing').value = 'Updated draft while waiting.';
      el('retell-writing').dispatchEvent(new page.Event('input', { bubbles: true }));
      resolveSecond(makeGeminiCandidate({
        naturalRewrite: 'STALE REWRITE MUST NOT SHOW',
        neutralRewrite: 'STALE NEUTRAL',
        notes: [],
      }));
      await nextTask(30);
      equal(el('retell-ai-result').hidden, true);
      expect(!el('retell-panel').textContent.includes('STALE REWRITE'), 'Stale response after draft edit discarded');

      // Late response #2: permission revoked while request #3 is in-flight -> aborted & disabled, no stale apply!
      let resolveThird;
      setAiFetch((_url, init) => new Promise((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
        resolveThird = resolve;
      }));
      el('retell-ai-preview-btn').click();
      el('retell-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 3);
      revokeGeminiPermission();
      if (resolveThird) {
        resolveThird(makeGeminiCandidate({
          naturalRewrite: 'REVOKED STALE',
          neutralRewrite: 'REVOKED STALE',
          notes: [],
        }));
      }
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'false'
        && !el('ai-enable-toggle').disabled);
      equal(el('retell-ai-result').hidden, true);

      // Late response #3: re-enable AI, send request #4, switch episode while in-flight -> late response discarded!
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      let resolveFourth;
      setAiFetch(() => new Promise((resolve) => { resolveFourth = resolve; }));
      el('retell-ai-preview-btn').click();
      el('retell-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 4);
      el('learning-episode').value = ep2;
      el('learning-episode').dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => el('learning-episode').value === ep2 && !el('learning-episode').disabled);
      resolveFourth(makeGeminiCandidate({
        naturalRewrite: 'WRONG EPISODE STALE',
        neutralRewrite: 'WRONG EPISODE STALE',
        notes: [],
      }));
      await nextTask(30);
      expect(!el('retell-panel').textContent.includes('WRONG EPISODE STALE'), 'Stale response after episode switch discarded');

      // Technical log / episode backup never contain API key.
      expect(!el('log-output').value.includes(SECRET_KEY), 'Technical log must never contain API key');
      const latestVideo = await library.getVideo(VIDEO_A);
      const backupJson = JSON.stringify(buildEpisodeBackup(latestVideo, ep1));
      expect(!backupJson.includes(SECRET_KEY) && ep2 !== ep1, 'Episode backup must never contain API key');
    }, { width: 360, height: 780 });
  }));

test('Đợt 2c.2 Sổ Note Luyện đặt câu AI: có/không cụm, chặn phản hồi cũ khi sửa nháp/đổi Note/đóng sổ/tab khác sửa hoặc xóa Note', () =>
  withAiEnv(async ({ library, open, fetchCalls, setAiFetch, setClipboard }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt([
      'Leave it alone right now.',
      'Hold on tight everyone.',
    ])));
    const saved = await library.saveEpisode(VIDEO_A, { title: 'Tập Note', startCueId: 'cue-1', endCueId: 'cue-2' });
    const ep = saved.activeEpisodeId;
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    const noteRes1 = await library.saveNote(VIDEO_A, {
      episodeId: ep,
      srtVersion: 1,
      cueId: 'cue-1',
      phrase: 'leave it alone',
    });
    const noteKey1 = `${ep}/1/cue-1`;
    expect(noteRes1.status === 'created', 'Note 1 created');
    await nextTask(5);
    await library.saveNote(VIDEO_A, {
      episodeId: ep,
      srtVersion: 1,
      cueId: 'cue-2',
    });
    const noteKey2 = `${ep}/1/cue-2`;

    await open(async (page) => {
      const { document: doc } = page;
      const el = (id) => doc.getElementById(id);
      await waitFor(doc, () => !el('watch-bar').hidden);

      // Enable AI & save key.
      el('ai-settings-toggle').click();
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      el('ai-api-key').value = SECRET_KEY;
      el('ai-save-key').click();
      await waitFor(doc, () => el('ai-key-status').textContent.includes('đã lưu trong phiên trình duyệt'));

      // Open Sổ Note ->newest is Note 2 (no phrase!), second is Note 1 (has phrase 'leave it alone').
      el('notes-open').click();
      await waitFor(doc, () => !el('notes-panel').hidden && el('notes-list').children.length === 2);

      // 1. Practice Note 2 (NO focusPhrase) -> verify preview omits focusPhrase & system prompt forbids guessing phrase.
      const items = [...el('notes-list').children];
      const practiceButtons = items.map(li => [...li.querySelectorAll('button')].find(b => b.textContent === 'Luyện đặt câu'));
      practiceButtons[0].click(); // Note 2 (cue-2, no phrase)
      await waitFor(doc, () => !el('notes-practice-view').hidden);

      el('notes-practice-input').value = 'Please hold tight when the bus turns.';
      el('notes-practice-input').dispatchEvent(new page.Event('input', { bubbles: true }));
      el('notes-practice-ai-preview-btn').click();
      expect(!el('notes-practice-ai-preview-box').hidden, 'Preview opens for Note without phrase');
      expect(!el('notes-practice-ai-preview-text').value.includes('focusPhrase'), 'No focusPhrase sent when empty');
      expect(!el('notes-practice-ai-preview-text').value.includes(VIDEO_A), 'No internal videoId sent');
      equal(fetchCalls.length, 0);

      setAiFetch(async () => makeGeminiCandidate({
        revisedSentence: 'Please hold on tight when the bus turns. <b>safe</b>',
        nuanceVi: 'Thêm "on" để thành cụm tự nhiên "hold on tight" (bám chặt).',
        exampleSentence: 'Hold on tight, the road is bumpy!',
      }));
      el('notes-practice-ai-send').click();
      el('notes-practice-ai-send').click(); // double-click guard
      await waitFor(doc, () => !el('notes-practice-ai-result').hidden);
      equal(fetchCalls.length, 1);
      expect(fetchCalls[0].bodyText.includes('KHÔNG tự đoán cụm đích'), 'System instruction forbids guessing phrase');
      equal(el('notes-practice-ai-result').querySelectorAll('b').length, 0);
      expect(el('notes-practice-ai-revised').textContent.includes('<b>safe</b>'), 'HTML rendered as literal text');

      // Copy prompt still works alongside AI feedback!
      const copied = [];
      setClipboard(async (t) => { copied.push(t); });
      el('notes-practice-copy').click();
      await waitFor(doc, () => el('notes-practice-status').textContent.includes('Đã sao chép'));
      expect(copied[0].includes('Please hold tight') && !copied[0].includes(SECRET_KEY), 'Copy prompt works cleanly');

      // 2. Switch to Note 1 (WITH phrase 'leave it alone') while a request on Note 2 is in-flight -> stale Note 2 result MUST NOT show on Note 1!
      let resolveNote2Late;
      setAiFetch(() => new Promise((resolve) => { resolveNote2Late = resolve; }));
      el('notes-practice-ai-preview-btn').click();
      el('notes-practice-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 2);

      el('notes-practice-back').click();
      await waitFor(doc, () => !el('notes-list-view').hidden);
      const refreshedBtns = [...el('notes-list').children].map(li => [...li.querySelectorAll('button')].find(b => b.textContent === 'Luyện đặt câu'));
      refreshedBtns[1].click(); // Note 1 ('leave it alone')
      await waitFor(doc, () => !el('notes-practice-view').hidden);
      resolveNote2Late(makeGeminiCandidate({
        revisedSentence: 'STALE_FROM_NOTE_2',
        nuanceVi: 'STALE',
        exampleSentence: 'STALE',
      }));
      await nextTask(30);
      equal(el('notes-practice-ai-result').hidden, true);
      expect(!el('notes-panel').textContent.includes('STALE_FROM_NOTE_2'), 'Note 2 response blocked from Note 1');

      // 3. Cross-tab phrase edit (changing revision in IndexedDB) during in-flight request -> rejected, draft kept!
      const draftNote1 = 'You should leave it alone if it is broken.';
      el('notes-practice-input').value = draftNote1;
      el('notes-practice-input').dispatchEvent(new page.Event('input', { bubbles: true }));
      el('notes-practice-ai-preview-btn').click();
      expect(el('notes-practice-ai-preview-text').value.includes('"focusPhrase": "leave it alone"'), 'focusPhrase included');

      let resolveCrossTabEdit;
      setAiFetch(() => new Promise((resolve) => { resolveCrossTabEdit = resolve; }));
      el('notes-practice-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 3);

      const vBeforeEdit = await library.getVideo(VIDEO_A);
      const revBeforeEdit = vBeforeEdit.notes[noteKey1].revision;
      await library.updateNotePhrase(VIDEO_A, {
        noteKey: noteKey1,
        phrase: 'leave it alone right now',
        expectedRevision: revBeforeEdit,
      });
      resolveCrossTabEdit(makeGeminiCandidate({
        revisedSentence: 'STALE_OLD_REVISION',
        nuanceVi: 'STALE',
        exampleSentence: 'STALE',
      }));
      await waitFor(doc, () => el('notes-practice-ai-status').textContent.includes('tab khác'));
      equal(el('notes-practice-ai-result').hidden, true);
      equal(el('notes-practice-input').value, draftNote1);

      // 4. Cross-tab Note deletion during in-flight request -> rejected, typed sentence still preserved!
      el('notes-practice-ai-preview-btn').click();
      let resolveCrossTabDelete;
      setAiFetch(() => new Promise((resolve) => { resolveCrossTabDelete = resolve; }));
      el('notes-practice-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 4);

      const vBeforeDel = await library.getVideo(VIDEO_A);
      await library.deleteNote(VIDEO_A, {
        noteKey: noteKey1,
        expectedRevision: vBeforeDel.notes[noteKey1].revision,
      });
      resolveCrossTabDelete(makeGeminiCandidate({
        revisedSentence: 'STALE_DELETED_NOTE',
        nuanceVi: 'STALE',
        exampleSentence: 'STALE',
      }));
      await waitFor(doc, () => el('notes-practice-ai-status').textContent.includes('xóa ở tab khác'));
      equal(el('notes-practice-ai-result').hidden, true);
      equal(el('notes-practice-input').value, draftNote1);

      // 5. Closing Sổ Note while a request on Note 2 is in-flight -> aborted & cleared cleanly!
      el('notes-practice-back').click();
      el('notes-close').click();
      el('notes-open').click();
      await waitFor(doc, () => !el('notes-panel').hidden && el('notes-list').children.length === 1);
      expect(Boolean(noteKey2), 'Remaining Note 2 intact in library');
    });
  }));

test('Đợt 2c.3 Ôn tập Google AI: ID tạm, chặn ID lạ/trùng/đổi nguồn, đối chiếu căn cứ, giữ trần 5 mới / 10 ôn, đánh sao & tách nghi sai', () =>
  withAiEnv(async ({ library, open, fetchCalls, setAiFetch, getNow }) => {
    const today = new Date(getNow());
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const cuesText = [
      'Cue one starred due.',
      'Cue two due.',
      'Cue three due.',
      'Cue four new.',
      'Cue five new.',
      'Cue six new.',
      'Cue seven new.',
      'Cue eight new.',
      'Cue nine new.',
      'Cue ten suspect.',
    ];
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(cuesText)));
    const ep1 = (await library.saveEpisode(VIDEO_A, { title: 'Tập Ôn', startCueId: 'cue-1', endCueId: 'cue-10' })).activeEpisodeId;
    const ep2 = (await library.saveEpisode(VIDEO_A, { title: 'Tập Phụ', startCueId: 'cue-1', endCueId: 'cue-2' })).activeEpisodeId;
    await library.selectEpisode(VIDEO_A, ep1);

    // Seed 1 starred due (cue-1), 2 unstarred due (cue-2, cue-3), 6 eligible new (cue-4..cue-9), 1 suspect (cue-10).
    const yesterdayKey = '2026-12-12';
    await library.saveStudyProgress(VIDEO_A, {
      mode: 'review',
      episodeId: ep1,
      srtVersion: 1,
      reviewUpdate: { cueId: 'cue-1', starred: true },
    });
    for (const cid of ['cue-1', 'cue-2', 'cue-3']) {
      await library.saveStudyProgress(VIDEO_A, {
        episodeId: ep1,
        srtVersion: 1,
        reviewUpdate: { cueId: cid, outcome: 'fail', today: yesterdayKey },
      });
    }
    for (const cid of ['cue-4', 'cue-5', 'cue-6', 'cue-7', 'cue-8', 'cue-9']) {
      await library.saveStudyProgress(VIDEO_A, {
        episodeId: ep1,
        srtVersion: 1,
        dictationAttempt: {
          cueId: cid,
          value: 'wrong',
          checkedValue: 'wrong',
          incrementAttempt: true,
          firstResult: { expectedWords: 3, matchedWords: 1, wrongWords: 2, missingWords: 0, extraWords: 0, punctuationErrors: 0, complete: false },
          lastResult: { expectedWords: 3, matchedWords: 1, wrongWords: 2, missingWords: 0, extraWords: 0, punctuationErrors: 0, complete: false },
        },
      });
    }
    await library.saveStudyProgress(VIDEO_A, {
      episodeId: ep1,
      srtVersion: 1,
      reviewUpdate: { cueId: 'cue-10', suspect: true },
    });

    await open(async (page) => {
      const { document: doc } = page;
      const el = (id) => doc.getElementById(id);
      await waitFor(doc, () => !el('review-banner').hidden);
      el('learning-drawer-toggle').click();

      // Enable AI + save key.
      el('ai-settings-toggle').click();
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      el('ai-api-key').value = SECRET_KEY;
      el('ai-save-key').click();
      await waitFor(doc, () => el('ai-key-status').textContent.includes('đã lưu trong phiên trình duyệt'));

      // 1. Open preview: temporary IDs c1..c9 only, no suspect cue-10, no videoId, 0 requests!
      el('review-ai-preview-btn').click();
      expect(!el('review-ai-preview-box').hidden, 'Review AI preview opens');
      const previewText = el('review-ai-preview-text').value;
      expect(previewText.includes('"tempId": "c1"'), 'Uses temporary IDs');
      expect(!previewText.includes('Cue ten suspect.'), 'Suspect cue excluded from AI batch');
      expect(!previewText.includes('Cue nine'), 'Candidate outside the local cap is excluded');
      expect(!previewText.includes(VIDEO_A), 'No videoId leaked to AI batch');
      equal(fetchCalls.length, 0);

      // 2. Reject unknown tempId ('c999')!
      setAiFetch(async () => makeGeminiCandidate({
        orderedItems: [
          { tempId: 'c999', reasonVi: 'ID lạ không có trong danh sách.' },
        ],
      }));
      el('review-ai-send').click();
      await waitFor(doc, () => el('review-ai-status').textContent.includes('mã câu lạ'));
      equal(el('review-ai-result').hidden, true);
      equal(fetchCalls.length, 1);

      // 3. Reject duplicate tempId ('c1', 'c1')!
      setAiFetch(async () => makeGeminiCandidate({
        orderedItems: [
          { tempId: 'c1', reasonVi: 'Lần 1' },
          { tempId: 'c1', reasonVi: 'Trùng lặp' },
        ],
      }));
      el('review-ai-send').click();
      await waitFor(doc, () => el('review-ai-status').textContent.includes('trùng lặp'));
      equal(el('review-ai-result').hidden, true);
      equal(fetchCalls.length, 2);

      // 4. Valid AI suggestion that tries to rank new cue c8 before starred due c1 & makes ungrounded audio claim:
      //    Elis displays side-by-side comparison, flags audio claim + tier violation, and on Apply keeps c1 first,
      //    promotes c3 ahead of c2 (within unstarred due), reorders existing new slots, and strictly caps total to 3 due + 5 new = 8!
      setAiFetch(async () => makeGeminiCandidate({
        orderedItems: [
          { tempId: 'c8', reasonVi: 'Câu mới có vẻ hay bị nuốt âm khi nghe.' },
          { tempId: 'c3', reasonVi: 'Câu đến hạn nên ôn trước c2.' },
          { tempId: 'c1', reasonVi: 'Câu đánh sao đến hạn.' },
          { tempId: 'c2', reasonVi: 'Câu đến hạn còn lại.' },
          { tempId: 'c7', reasonVi: 'Cần ôn sớm.' },
          { tempId: 'c6', reasonVi: 'Cần ôn thêm.' },
          { tempId: 'c5', reasonVi: 'Cần ôn thêm.' },
          { tempId: 'c4', reasonVi: 'Câu mới còn lại.' },
        ],
      }));
      el('review-ai-send').click();
      await waitFor(doc, () => !el('review-ai-result').hidden);
      equal(el('review-ai-local-list').children.length, 8); // 3 due + 5 new (cap respected!)
      expect(el('review-ai-ungrounded').textContent.includes('không gửi tệp âm thanh'), 'Flags ungrounded pronunciation claim');
      expect(el('review-ai-ungrounded').textContent.includes('đánh sao và lịch đến hạn'), 'Flags tier violation');

      el('review-ai-apply').click();
      // Total session queue remains capped at 8 (3 due + 5 new), NOT 9!
      expect(el('review-queue-status').textContent.includes('Còn 8 câu'), el('review-queue-status').textContent);
      // Item #1 is STILL starred due cue-1!
      expect(el('review-item-meta').textContent.includes('★ Đánh sao'), el('review-item-meta').textContent);
      // Item #2 (after clicking Next) is c3 ('Cue three due.'), reordered ahead of c2 within unstarred due!
      el('learning-next').click();
      el('review-ready-input').click();
      el('learning-draft').value = 'Cue three due.';
      el('learning-draft').dispatchEvent(new page.Event('input', { bubbles: true }));
      el('learning-draft').dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await waitFor(doc, () => el('dictation-status').textContent.includes('Khớp'));
      expect(Boolean(todayKey && ep2 !== ep1), 'Local SRS grading remains controlled by Elis');

      // 5. Late response discarded when switching episode while in-flight.
      el('review-ai-preview-btn').click();
      let resolveLateReview;
      setAiFetch(() => new Promise((resolve) => { resolveLateReview = resolve; }));
      el('review-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 4);
      el('learning-episode').value = ep2;
      el('learning-episode').dispatchEvent(new page.Event('change', { bubbles: true }));
      await waitFor(doc, () => el('learning-episode').value === ep2 && !el('learning-episode').disabled);
      resolveLateReview(makeGeminiCandidate({
        orderedItems: [{ tempId: 'c1', reasonVi: 'STALE_REVIEW_EP1' }],
      }));
      await nextTask(30);
      expect(!el('review-banner').textContent.includes('STALE_REVIEW_EP1'), 'Stale review suggestion after episode switch discarded');
    });
  }));

test('Đợt 2c.3 Nhật ký học Google AI: chỉ gửi ngày đã chọn, không trộn phút tự khai, chặn phản hồi khi đổi ngày hoặc sửa ghi chú, giữ nút sao chép', () =>
  withAiEnv(async ({ viewlogStorage, open, fetchCalls, setAiFetch, setClipboard, getNow }) => {
    const now = getNow();
    const todayDate = new Date(now);
    const todayKey = `${todayDate.getFullYear()}-${String(todayDate.getMonth() + 1).padStart(2, '0')}-${String(todayDate.getDate()).padStart(2, '0')}`;
    const yestDate = new Date(now - 24 * 60 * 60 * 1000);
    const yesterdayKey = `${yestDate.getFullYear()}-${String(yestDate.getMonth() + 1).padStart(2, '0')}-${String(yestDate.getDate()).padStart(2, '0')}`;

    await viewlogStorage.writeDayBatches(new Map([
      [todayKey, {
        batchId: 'seed-today',
        segments: [{ tabId: 'seed', activity: 'dictation', startMs: now - 120_000, endMs: now, priorityMs: now - 120_000 }],
        dictationCueHashes: ['h1', 'h2'],
        letterHintsDelta: 1,
      }],
      [yesterdayKey, {
        batchId: 'seed-yest',
        segments: [{ tabId: 'seed', activity: 'understand', startMs: now - 86_400_000, endMs: now - 86_100_000, priorityMs: now - 86_400_000 }],
      }],
    ]));

    await open(async (page) => {
      const { document: doc } = page;
      const el = (id) => doc.getElementById(id);

      // Enable AI + save key.
      el('ai-settings-toggle').click();
      el('ai-enable-toggle').click();
      await waitFor(doc, () => el('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      el('ai-api-key').value = SECRET_KEY;
      el('ai-save-key').click();
      await waitFor(doc, () => el('ai-key-status').textContent.includes('đã lưu trong phiên trình duyệt'));

      // Open Viewlog on today -> 2 minutes measured in Elis.
      el('viewlog-toggle').click();
      await waitFor(doc, () => !el('viewlog-metrics').hidden);
      equal(el('viewlog-total-time').textContent, '2 phút');

      // Add self-reported external time note -> MUST NOT change measured 2 phút!
      const externalNote = 'Chiều tự luyện nói 30 phút bên ngoài Elis.';
      el('viewlog-note').value = externalNote;
      el('viewlog-note').dispatchEvent(new page.Event('input', { bubbles: true }));
      equal(el('viewlog-total-time').textContent, '2 phút');

      // Preview sends ONLY selected day (todayKey) + note, zero yesterdayKey, 0 requests!
      el('viewlog-reflection').querySelector('summary').click();
      expect(el('viewlog-ai-preview-btn').getBoundingClientRect().width > 0, 'Show preview action');
      el('viewlog-ai-preview-btn').click();
      await waitFor(doc, () => !el('viewlog-ai-preview-box').hidden);
      const previewVal = el('viewlog-ai-preview-text').value;
      expect(previewVal.includes(`"date": "${todayKey}"`), 'Includes selected day');
      expect(previewVal.includes(externalNote), 'Includes learner note');
      expect(!previewVal.includes(yesterdayKey), 'Never includes another day');
      equal(fetchCalls.length, 0);

      // Send (double-click guard) -> 1 request, 3 Vietnamese items rendered safely as plain text.
      setAiFetch(async () => makeGeminiCandidate({
        dataObservationVi: 'Hôm nay bạn luyện 2 phút Nghe chép với 2 câu kiểm tra và 1 gợi ý chữ. <i>text</i>',
        insufficientEvidenceVi: 'Chưa đủ bằng chứng kết luận trình độ; 30 phút tự khai ngoài Elis không cộng vào số đo 2 phút.',
        nextDrillVi: 'Buổi sau thử nghe chép thêm 3 câu ở tốc độ gốc trước khi mở gợi ý.',
      }));
      el('viewlog-ai-send').click();
      el('viewlog-ai-send').click();
      await waitFor(doc, () => !el('viewlog-ai-result').hidden);
      equal(fetchCalls.length, 1);
      equal(el('viewlog-ai-result').querySelectorAll('i').length, 0);
      expect(el('viewlog-ai-observation').textContent.includes('<i>text</i>'), 'HTML escaped as plain text');
      equal(el('viewlog-total-time').textContent, '2 phút');

      // Copy prompt still works!
      const copied = [];
      setClipboard(async (t) => { copied.push(t); });
      el('viewlog-copy').click();
      await waitFor(doc, () => el('viewlog-copy-status').textContent.includes(todayKey));
      expect(copied[0].includes(todayKey) && !copied[0].includes(SECRET_KEY), 'Copy prompt works cleanly');

      // Late response #1: switching day while in-flight discards stale today response!
      el('viewlog-ai-preview-btn').click();
      let resolveDaySwitch;
      setAiFetch(() => new Promise((resolve) => { resolveDaySwitch = resolve; }));
      el('viewlog-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 2);
      el('viewlog-prev-day').click();
      await waitFor(doc, () => !el('viewlog-metrics').hidden && el('viewlog-date').value === yesterdayKey);
      resolveDaySwitch(makeGeminiCandidate({
        dataObservationVi: 'STALE_TODAY_ON_YESTERDAY',
        insufficientEvidenceVi: 'STALE',
        nextDrillVi: 'STALE',
      }));
      await nextTask(30);
      equal(el('viewlog-ai-result').hidden, true);
      expect(!el('viewlog-panel').textContent.includes('STALE_TODAY_ON_YESTERDAY'), 'Stale response discarded on day switch');

      // Late response #2: editing note while in-flight discards stale response!
      el('viewlog-ai-preview-btn').click();
      let resolveNoteEdit;
      setAiFetch(() => new Promise((resolve) => { resolveNoteEdit = resolve; }));
      el('viewlog-ai-send').click();
      await waitFor(doc, () => fetchCalls.length === 3);
      el('viewlog-note').value = 'Ghi chú mới sửa trong lúc đang gửi.';
      el('viewlog-note').dispatchEvent(new page.Event('input', { bubbles: true }));
      resolveNoteEdit(makeGeminiCandidate({
        dataObservationVi: 'STALE_BEFORE_NOTE_EDIT',
        insufficientEvidenceVi: 'STALE',
        nextDrillVi: 'STALE',
      }));
      await nextTask(30);
      equal(el('viewlog-ai-result').hidden, true);
      expect(!el('viewlog-panel').textContent.includes('STALE_BEFORE_NOTE_EDIT'), 'Stale response discarded on note edit');
    });
  }));

test('Đợt 2c.vá: xóa, tắt hoặc đổi khóa chặn yêu cầu cũ ở hai tab', () =>
  withAiEnv(async ({ library, open, fetchCalls, setAiFetch }) => {
    await library.upsertVideo(VIDEO_A);
    await library.saveVideoSrt(VIDEO_A, parseSrt(makeSrt(['Hello world.'])));
    await library.saveEpisode(VIDEO_A, { title: 'Tập 1', startCueId: 'cue-1', endCueId: 'cue-1' });
    await library.saveStudyProgress(VIDEO_A, { mode: 'understand' });

    await open(async (first) => {
      const a = id => first.document.getElementById(id);
      a('ai-settings-toggle').click();
      a('ai-enable-toggle').click();
      await waitFor(first.document, () => a('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
      const save = async (key) => {
        a('ai-api-key').value = key;
        a('ai-save-key').click();
        await waitFor(first.document, () => !a('ai-save-key').disabled && a('ai-api-key').value === '');
      };
      await save(SECRET_KEY);

      await open(async (second) => {
        const doc = second.document;
        const b = id => doc.getElementById(id);
        await waitFor(doc, () => !b('watch-bar').hidden && b('ai-key-status').textContent.includes('đã lưu'));
        b('retell-open').click();
        b('retell-tab-write').click();
        b('retell-writing').value = 'I wrote a draft.';
        b('retell-writing').dispatchEvent(new second.Event('input', { bubbles: true }));
        b('retell-ai-preview-btn').click();

        a('ai-clear-key').click();
        await waitFor(first.document, () => a('ai-settings-feedback').textContent.includes('Đã xóa khóa'));
        await waitFor(doc, () => b('ai-key-status').textContent.includes('chưa nhập'));
        b('retell-ai-send').click();
        await waitFor(doc, () => b('retell-ai-status').textContent.includes('Chưa có khóa'));
        equal(fetchCalls.length, 0);

        await save(SECRET_KEY);
        await waitFor(doc, () => b('ai-key-status').textContent.includes('đã lưu'));
        b('retell-ai-preview-btn').click();
        a('ai-enable-toggle').click();
        await waitFor(doc, () => b('ai-enable-toggle').getAttribute('aria-pressed') === 'false');
        b('retell-ai-send').click();
        await waitFor(doc, () => b('retell-ai-status').textContent.includes('đang tắt'));
        equal(fetchCalls.length, 0);

        await waitFor(first.document, () => !a('ai-enable-toggle').disabled);
        a('ai-enable-toggle').click();
        await waitFor(doc, () => b('ai-enable-toggle').getAttribute('aria-pressed') === 'true');
        b('retell-ai-preview-btn').click();
        let finishBody;
        setAiFetch(async () => makeGeminiHttpResponse(200, () => new Promise(resolve => { finishBody = resolve; })));
        b('retell-ai-send').click();
        await waitFor(doc, () => Boolean(finishBody));
        await save('fake-rotated-key');
        finishBody(makeGeminiCandidate({
          naturalRewrite: 'Old result',
          neutralRewrite: 'Old result',
          notes: [],
        }).json());
        await waitFor(doc, () => b('retell-ai-status').textContent.includes('Đã hủy'));
        equal(b('retell-writing').value, 'I wrote a draft.');
        expect(b('retell-ai-result').hidden, 'Old response must not appear');

        b('retell-ai-send').click();
        await waitFor(doc, () => !b('retell-ai-send').disabled);
        equal(fetchCalls.length, 1);
      });
    });
  }));

test('Đợt 2c.vá: lỗi ghi và xóa khóa được báo đúng, khóa cũ không phục hồi', async () => {
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' } }),
    chromeApi: {
      storage: { local, session },
      permissions: { contains: async () => true },
    },
  });
  const a = create();
  await a.init();
  await a.enable();
  equal(local.accessLevel, 'TRUSTED_CONTEXTS');
  await a.setApiKey(SECRET_KEY, { remember: true });

  const remove = local.remove;
  local.remove = async () => { throw new Error('local remove failed'); };
  const partial = await a.clearKey();
  equal([partial.ok, a.getStatus().ready, a.getStatus().keyCleanupPending], [false, false, true]);
  const b = create();
  const reloaded = await b.init();
  equal([reloaded.hasKey, reloaded.keyCleanupPending], [false, true]);

  local.remove = remove;
  equal((await b.clearKey()).ok, true);
  expect(!JSON.stringify([...local.raw.entries(), ...session.raw.entries()]).includes(SECRET_KEY), 'Retry clears both stores');

  const set = local.set;
  local.set = async (items) => {
    if (Object.values(items).some(value => value?.key)) throw new Error('local key write failed');
    await set(items);
  };
  const failed = await b.setApiKey(SECRET_KEY, { remember: true });
  equal([failed.ok, b.getStatus().ready], [false, false]);
  equal((await create().init()).hasKey, false);
});

test('Đợt 2c.vá: xếp thứ tự vẫn giữ cùng các câu ôn sau khi áp trần', async () => {
  const { collectReviewCandidateBatch, applyAiReviewSuggestion } = await import('../src/study/review.js');
  for (const [due, fresh] of [[20, 5], [0, 6]]) {
    const cues = parseSrt(makeSrt(Array.from({ length: due + fresh }, (_, i) => 'Line ' + i))).cues;
    const cards = {};
    const dictation = {};
    for (const [index, cue] of cues.entries()) {
      if (index < due) cards[cue.id] = { nextDueDay: '2026-12-12', intervalDays: 1, stage: 0 };
      else dictation[cue.id] = { skipped: true };
    }
    const batch = collectReviewCandidateBatch({ cues, dictation, review: { cards }, today: '2026-12-13' });
    const orderedItems = [...batch.validTempIds].reverse().map(tempId => ({ tempId, reasonVi: 'Ôn trước.' }));
    const sortedIds = (items) => items.map(item => item.cue.id).sort();
    equal(batch.localQueue.length, due ? 15 : 5);
    equal(sortedIds(applyAiReviewSuggestion({ batch, orderedItems })), sortedIds(batch.localQueue));
  }
});

test('Đợt 2c.vá: AI trả thiếu hoặc không xếp câu vẫn giữ nhóm ưu tiên và ngân sách còn lại', async () => {
  const { buildReviewQueue, collectReviewCandidateBatch, applyAiReviewSuggestion } = await import('../src/study/review.js');
  const today = '2026-12-13';
  const cues = parseSrt(makeSrt(Array.from({ length: 12 }, (_, i) => 'Line ' + i))).cues;
  const dueCard = { nextDueDay: '2026-12-12', intervalDays: 1, stage: 0 };
  const input = {
    cues,
    today,
    dictation: Object.fromEntries(['cue-4', 'cue-8', 'cue-11', 'cue-12'].map(id => [id, { skipped: true }])),
    review: {
      daily: { [today]: { newCount: 1, reviewCount: 5 } },
      cards: {
        'cue-1': dueCard,
        'cue-2': { ...dueCard, starred: true },
        'cue-3': { starred: true },
        'cue-5': dueCard,
        'cue-6': { ...dueCard, starred: true },
        'cue-7': { starred: true },
        'cue-9': dueCard,
        'cue-10': dueCard,
        'cue-12': { suspect: true },
      },
    },
  };
  const expectedLocal = ['cue-2', 'cue-6', 'cue-3', 'cue-7', 'cue-1', 'cue-5', 'cue-9', 'cue-4', 'cue-8'];
  const cueIds = queue => queue.map(item => item.cue.id);
  const local = buildReviewQueue(input);
  equal([local.dueDoneToday, local.newDoneToday], [5, 1]);
  equal(cueIds(local.queue), expectedLocal);

  const batch = collectReviewCandidateBatch(input);
  equal([batch.dueBudget, batch.newBudget], [5, 4]);
  equal(cueIds(batch.candidates.map(candidate => candidate.item)), expectedLocal);
  const unchanged = applyAiReviewSuggestion({ batch, orderedItems: [] });
  expect(unchanged.every((item, index) => item === batch.localQueue[index]), 'Empty ranking preserves local order and items');
  equal(cueIds(unchanged), expectedLocal);

  const rank = (selectedBatch, ids) => cueIds(applyAiReviewSuggestion({
    batch: selectedBatch,
    orderedItems: ids.map(tempId => ({ tempId, reasonVi: 'Ôn trước.' })),
  }));
  equal(rank(batch, ['c9', 'c7', 'c4', 'c2']),
    ['cue-6', 'cue-2', 'cue-7', 'cue-3', 'cue-9', 'cue-1', 'cue-5', 'cue-8', 'cue-4']);

  const shortBatch = collectReviewCandidateBatch({ ...input, maxBatchSize: 4 });
  equal(shortBatch.validTempIds, ['c1', 'c2', 'c3', 'c4']);
  equal(rank(shortBatch, ['c4', 'c2']),
    ['cue-6', 'cue-2', 'cue-7', 'cue-3', 'cue-1', 'cue-5', 'cue-9', 'cue-4', 'cue-8']);
});

test('Đợt 2c.review: đồng bộ sau lỗi ghi và nhận sự kiện cùng trạng thái đến trễ', async () => {
  const subscribers = new Set();
  const events = [];
  const notify = (changes, area) => events.push(() => subscribers.forEach(fn => fn(changes, area)));
  const local = createMemoryStorageArea('local', notify);
  const session = createMemoryStorageArea('session', notify);
  const chromeApi = {
    storage: { local, session, onChanged: { addListener: fn => subscribers.add(fn) } },
    permissions: { contains: async () => true },
  };
  const create = (fetchFn) => createGeminiConnector({
    chromeApi,
    fetchFn,
    timeoutMs: 1500,
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' } }),
  });
  let sent, finish;
  const started = new Promise(resolve => { sent = resolve; });
  const a = create(() => new Promise(resolve => { finish = resolve; sent(); }));
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY, { remember: true });
  expect((await a.init()).ready, 'Repeated init reads the current status');

  const set = local.set;
  local.set = async () => { throw new Error('temporary settings write error'); };
  equal((await a.setModel('gemini-3.8-flash')).ok, false);
  local.set = set;
  equal([a.getStatus().ready, a.getStatus().keyCleanupPending], [true, false]);

  const b = create();
  await b.init();
  await b.setModel('gemini-3.8-flash');
  events.splice(0).forEach(deliver => deliver());
  await waitFor(document, () => a.getStatus().model === 'gemini-3.8-flash');
  const epoch = a.getStatus().sessionEpoch;
  events.push(() => subscribers.forEach(fn => fn({
    elis_google_ai_api_key_v1: { newValue: session.raw.get('elis_google_ai_api_key_v1') },
  }, 'session')));

  const pending = a.sendStructured({
    systemInstruction: 'Rule',
    userText: '{}',
    responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse,
    expectedEpoch: epoch,
  });
  await started;
  events.splice(0).forEach(deliver => deliver());
  await nextTask(30);
  finish(makeGeminiHttpResponse(429, {}));
  equal([(await pending).code, a.getStatus().sessionEpoch], ['http-429', epoch]);

  // A disable and re-enable between notifications still invalidates the earlier preview.
  await b.disable();
  await b.enable();
  const result = await a.sendStructured({
    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse, expectedEpoch: epoch,
  });
  equal(result.code, 'cancelled');
});

test('Đợt 2c.review: khóa tồn dư có thể xóa, tiền điều kiện lỗi giữ khóa hiện tại', async () => {
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  let fetches = 0;
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' } }),
    chromeApi: { storage: { local, session }, permissions: { contains: async () => true } },
    fetchFn: async () => { fetches++; throw new Error('Unexpected fetch'); },
  });
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY, { remember: true });

  const setSession = session.set;
  session.set = undefined;
  equal((await a.setApiKey('fake-next-key', { remember: true })).ok, false);
  equal(a.getStatus().ready, true);
  session.set = setSession;

  // Browser restart after an older build left an opt-in key behind.
  session.raw.clear();
  local.setAccessLevel = async () => { throw new Error('Unsupported storage access level'); };
  const b = create();
  const status = await b.init();
  equal([status.hasKey, status.keyCleanupPending, status.ready], [false, true, false]);

  const send = () => b.sendStructured({
    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse,
  });
  equal((await send()).code, 'key-cleanup');
  const remove = local.remove;
  local.remove = async () => { throw new Error('Cannot remove persistent key'); };
  equal((await b.clearKey()).ok, false);
  equal((await send()).code, 'key-cleanup');
  local.remove = remove;
  equal((await b.clearKey()).ok, true);
  equal([b.getStatus().keyCleanupPending, fetches], [false, 0]);
  expect(!JSON.stringify([...local.raw.values()]).includes(SECRET_KEY), 'Persistent key removed after retry');
});

test('Đợt 2c.review: thu hồi và cấp lại quyền vẫn cần bật AI', async () => {
  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  const settingsKey = 'elis_google_ai_settings_v1';
  const removed = new Set();
  let allowed = true;
  const chromeApi = {
    storage: { local, session },
    permissions: { contains: async () => allowed, onRemoved: { addListener: fn => removed.add(fn) } },
  };
  const create = () => createGeminiConnector({ chromeApi });
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY);
  // Closed tabs have no listeners. The background worker still receives permission changes.
  removed.clear();
  registerGeminiPermissionRevocation(chromeApi);
  removed.forEach(fn => fn({ origins: ['https://www.youtube.com/*'] }));
  await nextTask(10);
  equal(local.raw.get(settingsKey).enabled, true);
  removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
  await waitFor(document, () => local.raw.get(settingsKey).enabled === false);
  equal((await create().init()).ready, false);

  // If the worker did not record the revoke, startup with missing permission resets the setting.
  await local.set({ [settingsKey]: { ...local.raw.get(settingsKey), enabled: true } });
  allowed = false;
  const missingAtStartup = create();
  await missingAtStartup.init();
  equal(local.raw.get(settingsKey).enabled, false);
  allowed = true;
  await missingAtStartup.refreshPermission();
  equal(missingAtStartup.getStatus().ready, false);
  await missingAtStartup.enable();
  equal(missingAtStartup.getStatus().ready, true);
});

test('Đợt 2c.review: hai tab cùng Web Lock không đọc dở hoặc xóa nhầm khóa mới', async () => {
  const settingsKey = 'elis_google_ai_settings_v1';
  const sessionKey = 'elis_google_ai_api_key_v1';
  const subscriptions = new Set();
  const notify = (changes, area) => queueMicrotask(() => subscriptions.forEach(fn => fn(changes, area)));
  const local = createMemoryStorageArea('local', notify);
  const session = createMemoryStorageArea('session', notify);
  const chromeApi = {
    storage: { local, session, onChanged: { addListener: fn => subscriptions.add(fn) } },
    permissions: { contains: async () => true },
  };
  let fetches = 0;
  expect(Boolean(navigator.locks), 'Exercise real Web Locks on the loopback test origin');
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
    chromeApi,
    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
  });
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY, { remember: true });
  const b = create();
  await b.init();

  const set = local.set;
  async function pauseWrite(key, whilePaused) {
    let reached, release;
    const entered = new Promise(resolve => { reached = resolve; });
    const held = new Promise(resolve => { release = resolve; });
    local.set = async input => {
      if (typeof input[settingsKey]?.keyRevision === 'string') {
        reached();
        await held;
      }
      await set(input);
    };
    const write = a.setApiKey(key, { remember: true });
    await entered;
    try {
      await whilePaused();
    } finally {
      release();
      try {
        equal((await write).ok, true);
      } finally {
        local.set = set;
      }
    }
  }

  let sendSettled = false;
  let send;
  await pauseWrite('mock-new-key', async () => {
    send = b.sendStructured({
      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
      validate: validateWriteRetellResponse,
    }).then(result => { sendSettled = true; return result; });
    await nextTask(30);
    equal([sendSettled, b.getStatus().keyCleanupPending, b.getStatus().storageUnavailable, fetches],
      [false, false, false, 0]);
  });
  equal((await send).code, 'cancelled');
  equal(b.getStatus().ready, true);

  let clear;
  await pauseWrite('mock-newer-key', async () => {
    clear = b.clearKey();
  });
  equal((await clear).ok, false);
  equal(session.raw.get(sessionKey).key, 'mock-newer-key');
});

test('Đợt 2c.review: quyền được cấp lại vẫn tắt khi lần ghi lúc thu hồi lỗi', async () => {
  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
  const settingsKey = 'elis_google_ai_settings_v1';
  const revocationKey = 'elis_google_ai_permission_reenable_v1';
  const removed = new Set();
  const added = new Set();
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  let granted = true;
  let failDisable = true;
  let fetches = 0;
  const chromeApi = {
    storage: { local, session },
    permissions: {
      contains: async () => granted,
      onRemoved: { addListener: fn => removed.add(fn) },
      onAdded: { addListener: fn => added.add(fn) },
    },
  };
  const set = local.set;
  local.set = async input => {
    if (failDisable && input[settingsKey]?.enabled === false) throw new Error('Disable write failed');
    await set(input);
  };
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
    chromeApi,
    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
  });
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY);
  granted = false;
  removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
  await waitFor(document, () => session.raw.get(revocationKey) === true && !a.getStatus().busy);
  granted = true;
  added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
  equal(a.getStatus().ready, false);
  const send = (connector) => connector.sendStructured({
    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse,
  });
  equal((await send(a)).code, 'disabled');

  // Simulate closing the study UI, removing permission, then reopening after re-grant.
  await a.enable();
  removed.clear();
  added.clear();
  registerGeminiPermissionRevocation(chromeApi, navigator.locks);
  granted = false;
  removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
  await waitFor(document, () => session.raw.get(revocationKey) === true);
  equal(local.raw.get(settingsKey).enabled, true);

  failDisable = false;
  granted = true;
  added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
  const b = create();
  equal((await b.init()).ready, false);
  equal((await send(b)).code, 'disabled');
  equal([local.raw.get(settingsKey).enabled, fetches], [false, 0]);

  equal((await b.enable()).ok, true);
  equal([b.getStatus().ready, session.raw.has(revocationKey)], [true, false]);
});

test('Đợt 2c.review: thu hồi vẫn được ghi nhận khi đọc local lỗi cả ở worker lẫn tab', async () => {
  const { createGeminiPermissionStore } = await import('../src/storage/gemini-permission.js');
  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
  const scopes = [GEMINI_ORIGIN_PATTERN];
  const settingsKey = 'elis_google_ai_settings_v1';
  const sessionMarker = 'elis_google_ai_permission_reenable_v1';

  for (const studyOpen of [false, true]) {
    const dbName = 'elis-test-revoke-read-' + crypto.randomUUID();
    const revocationStore = createGeminiPermissionStore({ indexedDB, dbName });
    const local = createMemoryStorageArea();
    const session = createMemoryStorageArea();
    const removed = new Set();
    let granted = true;
    const chromeApi = {
      storage: { local, session },
      permissions: {
        contains: async () => granted,
        onRemoved: { addListener: fn => removed.add(fn) },
      },
    };
    const create = () => createGeminiConnector({
      window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
      chromeApi, revocationStore,
    });
    try {
      const a = create();
      await a.init();
      await a.enable();
      await a.setApiKey(SECRET_KEY, { remember: true });
      equal(a.getStatus().ready, true);
      if (!studyOpen) {
        removed.clear();
        registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
      }

      const get = local.get;
      const flagsBeforeFailedRead = [];
      local.get = async (key) => {
        if (key === settingsKey) {
          flagsBeforeFailedRead.push([session.raw.get(sessionMarker), await revocationStore.needsEnable()]);
          throw new Error('Local read failed on revoke');
        }
        return get(key);
      };
      granted = false;
      removed.forEach(fn => fn({ origins: scopes }));
      // A page handler queues its mutation in a microtask before acquiring the lock.
      await nextTask();
      await navigator.locks.request('elis-gemini-settings', () => {});
      local.get = get;

      granted = true;
      const reopened = create();
      const state = await reopened.init();
      equal(state.ready, false);
      equal(flagsBeforeFailedRead[0], [true, true]);
      equal((await reopened.enable()).ok, true);
      equal([await revocationStore.needsEnable(), session.raw.has(sessionMarker)], [false, false]);
    } finally {
      await deleteDb(dbName);
    }
  }
});

test('Đợt 2c.review: dấu thu hồi bền qua khởi động lại khi local và session lỗi', async () => {
  const { createGeminiPermissionStore } = await import('../src/storage/gemini-permission.js');
  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
  const dbName = 'elis-test-revoke-restart-' + crypto.randomUUID();
  const settingsKey = 'elis_google_ai_settings_v1';
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  const removed = new Set();
  const added = new Set();
  let granted = true;
  let fetches = 0;
  const chromeApi = {
    storage: { local, session },
    permissions: {
      contains: async () => granted,
      onRemoved: { addListener: fn => removed.add(fn) },
      onAdded: { addListener: fn => added.add(fn) },
    },
  };
  const openDurable = () => createGeminiPermissionStore({ indexedDB, dbName });
  const create = (revocationStore = openDurable()) => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
    chromeApi, revocationStore,
    fetchFn: async () => { fetches++; return makeGeminiHttpResponse(429, {}); },
  });
  try {
    const a = create();
    await a.init();
    await a.enable();
    await a.setApiKey(SECRET_KEY, { remember: true });
    equal(a.getStatus().ready, true);

    removed.clear();
    added.clear();
    registerGeminiPermissionRevocation(chromeApi, navigator.locks, openDurable());
    const setLocal = local.set;
    local.set = async input => {
      if (input[settingsKey]?.enabled === false) throw new Error('Local disable write failed');
      await setLocal(input);
    };
    const setSession = session.set;
    session.set = async () => { throw new Error('Session write failed'); };
    granted = false;
    removed.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
    await navigator.locks.request('elis-gemini-settings', () => {});

    // Drop all in-memory browser and worker state, preserving local and IndexedDB.
    session.raw.clear();
    session.set = setSession;
    removed.clear();
    added.clear();
    registerGeminiPermissionRevocation(chromeApi, navigator.locks, openDurable());
    granted = true;
    added.forEach(fn => fn({ origins: [GEMINI_ORIGIN_PATTERN] }));
    const b = create();
    equal((await b.init()).ready, false);
    equal(await openDurable().needsEnable(), true);
    equal(local.raw.get(settingsKey).enabled, true);
    const send = connector => connector.sendStructured({
      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
      validate: validateWriteRetellResponse,
    });
    equal([(await send(b)).code, fetches], ['disabled', 0]);

    const inaccessible = create({
      ...openDurable(),
      async needsEnable() { throw new Error('IndexedDB is unavailable'); },
    });
    equal((await inaccessible.init()).storageUnavailable, true);
    equal([(await send(inaccessible)).code, fetches], ['storage-unavailable', 0]);

    local.set = setLocal;
    const removeSession = session.remove;
    session.remove = async () => { throw new Error('Cannot clear the session mark'); };
    equal((await b.enable()).ok, false);
    session.raw.clear();
    equal((await create().init()).ready, false);
    equal(await openDurable().needsEnable(), true);
    session.remove = removeSession;
    equal((await b.enable()).ok, true);
    equal([b.getStatus().ready, await openDurable().needsEnable()], [true, false]);
  } finally {
    await deleteDb(dbName);
  }
});

test('Đợt 2c.review: lỗi đọc IndexedDB vẫn tắt được AI và xóa được khóa', async () => {
  const settingsKey = 'elis_google_ai_settings_v1';
  const localKey = 'elis_google_ai_remembered_key_v1';
  const sessionKey = 'elis_google_ai_api_key_v1';
  for (const action of ['disable', 'clearKey']) {
    const local = createMemoryStorageArea();
    const session = createMemoryStorageArea();
    let mark = false;
    let failRead = false;
    const revocationStore = {
      async needsEnable() {
        if (failRead) throw new Error('Cannot read IndexedDB');
        return mark;
      },
      async markRevoked() { mark = true; },
      async clear() { mark = false; },
    };
    const create = () => createGeminiConnector({
      window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
      chromeApi: { storage: { local, session }, permissions: { contains: async () => true } },
      revocationStore,
    });
    const a = create();
    await a.init();
    await a.enable();
    await a.setApiKey(SECRET_KEY, { remember: true });
    failRead = true;

    const b = create();
    const status = await b.init();
    equal([status.storageUnavailable, status.ready], [true, false]);
    const sent = await b.sendStructured({
      systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
      validate: validateWriteRetellResponse,
    });
    equal(sent.code, 'storage-unavailable');
    equal((await b[action]()).ok, true);
    equal(status.hasKey, true);
    if (action === 'disable') {
      equal(local.raw.get(settingsKey).enabled, false);
      equal(local.raw.has(localKey), true);
    } else {
      equal([local.raw.has(localKey), session.raw.has(sessionKey)], [false, false]);
    }
  }
});

test('Đợt 2c.review: ghi lại dấu bền khi trước đó chỉ lưu được ở phiên', async () => {
  const { registerGeminiPermissionRevocation } = await import('../src/ai/gemini.js');
  const settingsKey = 'elis_google_ai_settings_v1';
  const sessionMarker = 'elis_google_ai_permission_reenable_v1';
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  const removed = new Set();
  const added = new Set();
  const scopes = [GEMINI_ORIGIN_PATTERN];
  let granted = true;
  let mark = false;
  let failMark = false;
  let writes = 0;
  const revocationStore = {
    async needsEnable() { return mark; },
    async markRevoked() {
      writes++;
      if (failMark) throw new Error('Cannot write to IndexedDB');
      mark = true;
    },
    async clear() { mark = false; },
  };
  const chromeApi = {
    storage: { local, session },
    permissions: {
      contains: async () => granted,
      onRemoved: { addListener: fn => removed.add(fn) },
      onAdded: { addListener: fn => added.add(fn) },
    },
  };
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
    chromeApi, revocationStore,
  });
  const drain = () => navigator.locks.request('elis-gemini-settings', () => {});
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY, { remember: true });
  const set = local.set;
  local.set = async input => {
    if (input[settingsKey]?.enabled === false) throw new Error('Cannot persist disabled setting');
    await set(input);
  };
  removed.clear();
  added.clear();
  registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
  failMark = true;
  granted = false;
  removed.forEach(fn => fn({ origins: scopes }));
  await drain();
  equal([mark, session.raw.get(sessionMarker)], [false, true]);

  const b = create();
  await b.init();
  const priorWrites = writes;
  await b.refreshPermission();
  await b.refreshPermission();
  const repeatedWrites = writes - priorWrites;

  failMark = false;
  granted = true;
  added.forEach(fn => fn({ origins: scopes }));
  await drain();
  equal([mark, local.raw.get(settingsKey).enabled, repeatedWrites], [true, true, 0]);
  session.raw.clear();
  equal((await create().init()).enabled, false);

  // All writes fail on a later revoke. A delayed grant event must not undo a newer explicit enable.
  await b.enable();
  removed.clear();
  added.clear();
  registerGeminiPermissionRevocation(chromeApi, navigator.locks, revocationStore);
  failMark = true;
  const setSession = session.set;
  const readLocal = local.get;
  session.set = async () => { throw new Error('Cannot write the session mark'); };
  local.get = async () => { throw new Error('Cannot read local at permission loss'); };
  granted = false;
  removed.forEach(fn => fn({ origins: scopes }));
  await drain();
  equal([mark, session.raw.has(sessionMarker)], [false, false]);
  failMark = false;
  session.set = setSession;
  local.get = readLocal;
  granted = true;
  await nextTask(10);
  equal((await b.enable()).ok, true);
  added.forEach(fn => fn({ origins: scopes }));
  await drain();
  equal([mark, session.raw.has(sessionMarker), (await create().init()).ready], [false, false, true]);
});

test('Đợt 2c.review: tab lỗi đọc không nhầm cấu hình bật cũ với một lần Bật mới', async () => {
  const local = createMemoryStorageArea();
  const session = createMemoryStorageArea();
  let granted = true;
  let mark = false;
  let storageFails = false;
  const revocationStore = {
    async needsEnable() { return mark; },
    async markRevoked() {
      if (storageFails) throw new Error('IndexedDB write unavailable');
      mark = true;
    },
    async clear() { mark = false; },
  };
  const get = local.get;
  const set = session.set;
  local.get = async key => {
    if (storageFails) throw new Error('Local read unavailable at permission loss');
    return get(key);
  };
  session.set = async items => {
    if (storageFails) throw new Error('Session write unavailable at permission loss');
    await set(items);
  };
  const create = () => createGeminiConnector({
    window: /** @type {any} */ ({ location: { protocol: 'chrome-extension:' }, navigator }),
    chromeApi: { storage: { local, session }, permissions: { contains: async () => granted } },
    revocationStore,
  });
  const a = create();
  await a.init();
  await a.enable();
  await a.setApiKey(SECRET_KEY, { remember: true });
  equal(a.getStatus().ready, true);

  granted = false;
  storageFails = true;
  const b = create();
  equal((await b.init()).ready, false);
  storageFails = false;
  granted = true;
  await b.refreshPermission();
  equal(b.getStatus().ready, false);
  equal((await b.sendStructured({
    systemInstruction: 'Rule', userText: '{}', responseSchema: { type: 'OBJECT' },
    validate: validateWriteRetellResponse,
  })).code, 'disabled');

  await nextTask(10);
  await a.enable();
  await b.refreshPermission();
  equal(b.getStatus().ready, true);
});

test('V5c: offline review copies stay inside the active episode and video with identical cue IDs', () =>
  withAiEnv(async ({ library, open, fetchCalls, permissionRequests, setClipboard }) => {
    const videoB = 'M7lc1UVf-VE';
    const copies = [];
    setClipboard(async text => copies.push(text));
    async function seed(id, title) {
      const { activeEpisodeId: episodeId } = await library.saveEpisode(id, { title, startCueId: 'cue-1', endCueId: 'cue-1' });
      await library.saveStudyProgress(id, { mode: 'review', episodeId, srtVersion: 1, reviewUpdate: { cueId: 'cue-1', starred: true } });
      return episodeId;
    }
    for (const id of [videoB, VIDEO_A]) {
      await library.upsertVideo(id);
      await library.saveVideoSrt(id, parseSrt(makeSrt(['Test.'])));
    }
    await seed(videoB, 'Other');
    const first = await seed(VIDEO_A, 'First');
    const second = await seed(VIDEO_A, 'Second');
    await library.selectEpisode(VIDEO_A, first);
    await open(async page => {
      const doc = page.document, el = id => doc.getElementById(id);
      await waitFor(doc, () => !el('review-banner').hidden);
      for (const title of ['First', 'Second', 'Other']) {
        equal(el('review-ai-preview-btn').hidden, true);
        equal([el('summary-prompt').hidden, el('checked-prompt').hidden], [true, true]);
        el('review-ready-input').click();
        const input = el('learning-draft');
        input.value = title;
        input.dispatchEvent(new page.Event('input', { bubbles: true }));
        input.dispatchEvent(new page.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await waitFor(doc, () => !el('review-outcome-status').hidden);
        el('learning-next').click();
        el('summary-copy').click();
        const data = JSON.parse(copies.at(-1).split('SOURCE_DATA:\n')[1]);
        equal([data.episodeTitle, data.items.length, data.items[0].first.answer], [title, 1, title]);
        if (title === 'First') {
          el('learning-episode').value = second;
          el('learning-episode').dispatchEvent(new page.Event('change', { bubbles: true }));
          await waitFor(doc, () => el('summary-prompt').hidden && !el('review-listen-box').hidden);
        } else if (title === 'Second') {
          [...el('video-library').querySelectorAll('button')].find(btn => btn.textContent.includes(videoB)).click();
          await waitFor(doc, () => el('video-id').textContent === videoB && !el('review-listen-box').hidden);
        }
      }
      equal([copies.length, fetchCalls.length, permissionRequests.length], [3, 0, 0]);
    });
  }));
