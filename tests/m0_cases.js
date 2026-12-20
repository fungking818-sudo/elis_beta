// @ts-check

import { classifyPlayerError } from '../src/video/errors.js';
import { SegmentPlayback } from '../src/video/playback.js';
import { YouTubePlayer } from '../src/video/player.js';
import { formatTime, parseTime, validateRanges } from '../src/video/time.js';
import { isVideoId, parseVideoInput } from '../src/video/url.js';
import { openVideo } from '../src/study.js';

const VIDEO_ID = 'M7lc1UVf-VE';
const ORIGIN = 'https://www.youtube.com';
const PRIVACY_ORIGIN = 'https://www.youtube-nocookie.com';
const EXTENSION_ID = 'abcdefghijklmnopabcdefghijklmnop';
const OTHER_VIDEO_ID = 'dQw4w9WgXcQ';
const STORED_INPUT = 'elis:lastSubmittedInput';
const STUDY_URL = `chrome-extension://${EXTENSION_ID}/study.html`;

function equal(actual, expected) {
  if (!Object.is(actual, expected)) {
    throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function sequence(actual, expected) {
  equal(JSON.stringify(actual), JSON.stringify(expected));
}

function deferred() {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
}

export async function withFixturePage(path, callback, { scheme, width = 360, height = 640 } = {}) {
  const frame = document.createElement('iframe');
  frame.width = String(width);
  frame.height = String(height);
  if (scheme) frame.style.colorScheme = scheme;
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  frame.src = path;
  document.body.append(frame);
  try {
    await loaded;
    await callback(frame.contentWindow);
  } finally {
    frame.remove();
  }
}

async function withPopup(chrome, callback) {
  let closed = 0;
  window.setupM0Popup = (popup) => {
    popup.chrome = chrome;
    popup.close = () => { closed++; };
  };
  try {
    await withFixturePage('/popup-fixture.html', async (popup) => {
      const input = popup.document.getElementById('video-input');
      const button = popup.document.getElementById('open-study');
      const form = popup.document.getElementById('popup-form');
      const error = popup.document.getElementById('link-error');
      await callback({ popup, input, button, form, error, closed: () => closed });
    });
  } finally {
    delete window.setupM0Popup;
  }
}

function popupApis({ activeUrl, storedInput } = {}) {
  return {
    tabs: { query: async (options) => {
      sequence(options, { active: true, currentWindow: true });
      return [{ url: activeUrl }];
    } },
    storage: { local: { get: async (key) => {
      equal(key, STORED_INPUT);
      return { [STORED_INPUT]: storedInput };
    } } },
  };
}

function editPopupInput(popup, input, value) {
  input.value = value;
  input.dispatchEvent(new popup.Event('input', { bubbles: true }));
}

test('Popup: leaves an empty field on non-video, unreadable and unrelated tabs', async () => {
  const storedInput = `youtu.be/${VIDEO_ID}`;
  const activeUrls = [
    STUDY_URL,
    'https://example.invalid/',
    `https://example.invalid/watch?v=${VIDEO_ID}`,
    'https://www.youtube.com/',
    'https://www.youtube.com/feed/subscriptions',
    undefined,
  ];
  for (const activeUrl of activeUrls) {
    const apis = popupApis({ activeUrl, storedInput });
    const messages = [];
    apis.runtime = { sendMessage: async (message) => { messages.push(message); return { ok: true }; } };
    await withPopup(apis, async ({ popup, input, button, form, closed }) => {
      await nextTask();
      equal(input.value, '');
      equal(input.readOnly, false);
      equal(input.form, form);
      equal(button.type, 'submit');
      equal(button.textContent.trim(), 'Open Study Room');
      equal(popup.document.querySelector('label[for="video-input"]').textContent.trim(), 'YouTube video link or ID');
      equal(messages.length, 0);
      equal(closed(), 0);
    });
  }
});

test('Popup: opens the current watch, Shorts, live or short link with one click and reuses its study tab', async () => {
  await withWorker(async ({ open, calls, tabs, liveStates }) => {
    const urls = [`https://www.youtube.com/watch?t=60&v=${VIDEO_ID}`,
      `https://www.youtube.com/shorts/${VIDEO_ID}`, `https://www.youtube.com/live/${VIDEO_ID}`,
      `https://youtu.be/${VIDEO_ID}`, `https://www.youtube.com/watch?v=${OTHER_VIDEO_ID}`];
    for (const [index, rawInput] of urls.entries()) {
      const messages = [];
      const response = deferred();
      const apis = popupApis({ activeUrl: rawInput, storedInput: 'stale link' });
      apis.runtime = { sendMessage: (message) => {
        messages.push(message);
        return response.promise.then(() => open(message.rawInput));
      } };
      await withPopup(apis, async ({ input, button, form, error, closed }) => {
        await nextTask();
        equal(input.value, '');
        equal(button.disabled, true);
        equal(closed(), 0);
        form.requestSubmit();
        sequence(messages, [{ type: 'elis:open-study', rawInput }]);
        response.resolve();
        await nextTask();
        equal(error.hidden, true);
        equal(closed(), 1);
        equal(tabs.length, 1);
        equal(tabs[0].url, `${STUDY_URL}?v=${index === urls.length - 1 ? OTHER_VIDEO_ID : VIDEO_ID}&source=popup`);
        if (index < urls.length - 1) liveStates.set(tabs[0].id, { videoId: VIDEO_ID, currentTime: 71, playing: false });
      });
    }
    equal(calls.filter(([type]) => type === 'create').length, 1);
    const activations = calls.filter(([type]) => type === 'activate');
    sequence(activations.slice(0, -1), urls.slice(1, -1).map(() => ['activate', tabs[0].id, { active: true }]));
    sequence(activations.at(-1), ['activate', tabs[0].id,
      { active: true, url: `${STUDY_URL}?v=${OTHER_VIDEO_ID}&source=popup` }]);
  });
});

test('Popup: a failed automatic open leaves an empty form and accepts a pasted retry', async () => {
  const activeUrl = `https://www.youtube.com/watch?v=${VIDEO_ID}`;
  const apis = popupApis({ activeUrl, storedInput: `https://youtu.be/${OTHER_VIDEO_ID}` });
  const messages = [];
  apis.runtime = { sendMessage: async ({ rawInput }) => {
    messages.push(rawInput);
    if (messages.length === 1) throw new Error('Open failed');
    return { ok: true };
  } };
  await withPopup(apis, async ({ popup, input, button, form, error, closed }) => {
    await nextTask();
    equal(input.value, '');
    equal(button.disabled, false);
    equal(error.hidden, false);
    equal(closed(), 0);
    const pasted = `https://youtu.be/${OTHER_VIDEO_ID}`;
    editPopupInput(popup, input, pasted);
    form.requestSubmit();
    await nextTask();
    sequence(messages, [activeUrl, pasted]);
    equal(closed(), 1);
  });
});

test('Popup: a late tab lookup respects manual input, even if cleared, and a failed lookup keeps the form usable', async () => {
  for (const rejected of [false, true]) {
    const lookup = deferred();
    const apis = popupApis();
    const messages = [];
    apis.tabs.query = async () => {
      await lookup.promise;
      if (rejected) throw new Error('Tab not accessible');
      return [{ url: `https://www.youtube.com/watch?v=${VIDEO_ID}` }];
    };
    apis.runtime = { sendMessage: async ({ rawInput }) => { messages.push(rawInput); return { ok: true }; } };
    await withPopup(apis, async ({ popup, input, button, form, error, closed }) => {
      if (!rejected) {
        editPopupInput(popup, input, 'some input');
        editPopupInput(popup, input, '');
      }
      lookup.resolve();
      await nextTask();
      equal(button.disabled, false);
      equal(input.value, '');
      equal(error.hidden, true);
      equal(closed(), 0);
      equal(messages.length, 0);
      editPopupInput(popup, input, OTHER_VIDEO_ID);
      form.requestSubmit();
      await nextTask();
      sequence(messages, [OTHER_VIDEO_ID]);
      equal(closed(), 1);
    });
  }
});

function studyTab(id, videoId, fields = {}) {
  return {
    id,
    windowId: 1,
    url: videoId ? `${STUDY_URL}?v=${videoId}&source=popup` : STUDY_URL,
    ...fields,
  };
}

async function withWorker(callback, { storedInput, initialTabs = [], initialStates = [], initialSessionTabs } = {}) {
  const chrome = window.chrome;
  const tabs = [...initialTabs];
  const liveStates = new Map(initialStates);
  const sessionData = initialSessionTabs ? { 'elis:studyTabs': structuredClone(initialSessionTabs) } : {};
  const calls = [];
  let nextTabId = 100;
  let stored = storedInput;
  const api = {
    runtime: {
      id: EXTENSION_ID,
      getURL: (path) => `chrome-extension://${EXTENSION_ID}/${path}`,
    },
    tabs: {
      query: async (options) => {
        sequence(options, {});
        calls.push(['query']);
        return [...tabs];
      },
      sendMessage: async (id, message) => {
        sequence(message, { type: 'elis:get-study-state' });
        calls.push(['state', id]);
        if (!liveStates.has(id)) throw new Error('Tab has no receiver');
        return liveStates.get(id);
      },
      create: async ({ url }) => {
        calls.push(['create', url]);
        const tab = studyTab(nextTabId++, null, { url });
        tabs.push(tab);
        return tab;
      },
      update: async (id, changes) => {
        calls.push(['activate', id, changes]);
        const tab = tabs.find((candidate) => candidate.id === id);
        if (changes.url && tab) {
          tab.url = changes.url;
          delete tab.pendingUrl;
          liveStates.delete(id);
        }
        return tab;
      },
    },
    windows: {
      update: async (id, changes) => {
        calls.push(['focus', id, changes]);
        return { id };
      },
    },
    declarativeNetRequest: {
      updateDynamicRules: async () => { calls.push(['dnr']); },
    },
    storage: {
      local: {
        get: async () => ({ [STORED_INPUT]: stored }),
        set: async (changes) => {
          sequence(Object.keys(changes), [STORED_INPUT]);
          stored = changes[STORED_INPUT];
          calls.push(['store', stored]);
        },
      },
      session: {
        get: async (key) => (typeof key === 'string'
          ? { [key]: sessionData[key] === undefined ? undefined : structuredClone(sessionData[key]) }
          : structuredClone(sessionData)),
        set: async (changes) => {
          for (const [key, value] of Object.entries(changes)) {
            sessionData[key] = structuredClone(value);
          }
        },
      },
    },
  };
  try {
    window.chrome = api;
    const { openOrReuseStudyTab } = await import('../src/extension/study-tabs.js');
    await callback({
      api, open: openOrReuseStudyTab, tabs, liveStates, calls,
      stored: () => stored, session: sessionData,
    });
  } finally {
    window.chrome = chrome;
  }
}

test('Popup: invalid input stays open, preserves both inputs and focuses the field with a Vietnamese alert', async () => {
  await withWorker(async ({ api, open, calls, stored }) => {
    const apis = popupApis();
    apis.storage = api.storage;
    apis.runtime = { sendMessage: ({ type, rawInput }) => {
      equal(type, 'elis:open-study');
      return open(rawInput);
    } };
    await withPopup(apis, async ({ popup, input, button, error, closed }) => {
      for (const value of ['   ', 'https://example.invalid/video', 'ID-ngan']) {
        editPopupInput(popup, input, value);
        button.click();
        await nextTask();
        const parsed = parseVideoInput(value);
        equal(error.getAttribute('role'), 'alert');
        equal(error.hidden, false);
        equal(error.textContent, !parsed.ok && parsed.message);
        equal(input.value, value);
        equal(input.getAttribute('aria-invalid'), 'true');
        equal(popup.document.activeElement, input);
        equal(button.disabled, false);
        equal(closed(), 0);
        equal(stored(), OTHER_VIDEO_ID);
        equal(calls.length, 0);
      }
    });
  }, { storedInput: OTHER_VIDEO_ID });
});

test('Popup: submitting a pasted link through the Enter path opens the correct video in one study tab', async () => {
  await withWorker(async ({ open, calls, tabs, stored }) => {
    for (const videoId of [VIDEO_ID, OTHER_VIDEO_ID]) {
      const rawInput = ` youtu.be/${videoId} `;
      const apis = popupApis({ activeUrl: 'https://www.youtube.com/', storedInput: stored() });
      apis.runtime = { sendMessage: (message) => {
        sequence(message, { type: 'elis:open-study', rawInput });
        return open(message.rawInput);
      } };
      await withPopup(apis, async ({ popup, input, form, error, closed }) => {
        await nextTask();
        equal(input.value, '');
        editPopupInput(popup, input, rawInput);
        input.focus();
        // requestSubmit exercises the form submission the browser performs on Enter.
        form.requestSubmit();
        await nextTask();
        equal(tabs.length, 1);
        equal(tabs[0].url, `${STUDY_URL}?v=${videoId}&source=popup`);
        equal(stored(), rawInput.trim());
        equal(input.value, '');
        equal(error.hidden, true);
        equal(closed(), 1);
      });
    }
    equal(calls.filter(([type]) => type === 'create').length, 1);
  });
});

test('Popup: a rejected open keeps the link focused and allows a retry', async () => {
  const apis = popupApis();
  const rawInput = `youtu.be/${VIDEO_ID}`;
  let attempts = 0;
  apis.runtime = { sendMessage: async (message) => {
    sequence(message, { type: 'elis:open-study', rawInput });
    if (++attempts === 1) throw new Error('Message failed');
    return { ok: true };
  } };
  await withPopup(apis, async ({ popup, input, button, form, error, closed }) => {
    editPopupInput(popup, input, rawInput);
    form.requestSubmit();
    await nextTask();
    equal(input.value, rawInput);
    equal(popup.document.activeElement, input);
    equal(input.getAttribute('aria-invalid'), 'true');
    equal(error.hidden, false);
    equal(button.disabled, false);
    equal(closed(), 0);

    form.requestSubmit();
    await nextTask();
    equal(input.value, '');
    equal(error.hidden, true);
    equal(input.hasAttribute('aria-invalid'), false);
    equal(closed(), 1);
  });
});

test('Popup: disables submit and ignores repeated submissions while opening', async () => {
  const response = deferred();
  const apis = popupApis();
  const messages = [];
  apis.runtime = { sendMessage: (message) => { messages.push(message); return response.promise; } };
  await withPopup(apis, async ({ popup, input, button, form, closed }) => {
    editPopupInput(popup, input, VIDEO_ID);
    button.click();
    equal(button.disabled, true);
    form.requestSubmit();
    sequence(messages, [{ type: 'elis:open-study', rawInput: VIDEO_ID }]);
    equal(closed(), 0);
    response.resolve({ ok: true });
    await nextTask();
    equal(closed(), 1);
  });
});

test('Popup: keeps submit disabled and ignores repeated Enter after response.ok closes the popup', async () => {
  const apis = popupApis();
  const messages = [];
  apis.runtime = { sendMessage: async (message) => { messages.push(message); return { ok: true }; } };
  await withPopup(apis, async ({ popup, input, button, form, closed }) => {
    editPopupInput(popup, input, VIDEO_ID);
    form.requestSubmit();
    await nextTask();
    equal(closed(), 1);
    equal(button.disabled, true);
    equal(input.value, '');
    form.requestSubmit();
    button.click();
    await nextTask();
    sequence(messages, [{ type: 'elis:open-study', rawInput: VIDEO_ID }]);
  });
});

test('Study tabs: repeated A and a different B reuse one tab across windows', async () => {
  await withWorker(async ({ calls, open, tabs, stored }) => {
    equal((await open(` https://www.youtube.com/watch?v=${VIDEO_ID} `)).ok, true);
    tabs[0].windowId = 9;
    tabs[0].pendingUrl = tabs[0].url;
    delete tabs[0].url;
    equal((await open(` youtu.be/${VIDEO_ID} `)).ok, true);
    equal(stored(), `youtu.be/${VIDEO_ID}`);
    sequence(calls.slice(-3), [
      ['focus', 9, { focused: true }], ['activate', 100, { active: true }], ['store', `youtu.be/${VIDEO_ID}`],
    ]);
    equal((await open(OTHER_VIDEO_ID)).ok, true);
    equal(stored(), OTHER_VIDEO_ID);
    equal(tabs.length, 1);
    sequence(calls.filter(([type]) => type === 'create'), [
      ['create', `${STUDY_URL}?v=${VIDEO_ID}&source=popup`],
    ]);
    sequence(calls.filter(([type]) => type === 'activate').at(-1), [
      'activate', 100, { active: true, url: `${STUDY_URL}?v=${OTHER_VIDEO_ID}&source=popup` },
    ]);
  });
});

test('Study tabs: requests for different videos share the same opening queue', async () => {
  await withWorker(async ({ api, calls, open, tabs, stored }) => {
    const readiness = deferred();
    const create = api.tabs.create;
    api.tabs.create = async (options) => {
      await readiness.promise;
      return create(options);
    };
    const first = open(VIDEO_ID);
    const second = open(OTHER_VIDEO_ID);
    await nextTask();
    readiness.resolve();
    sequence(await Promise.all([first, second]), [{ ok: true }, { ok: true }]);
    equal(calls.filter(([type]) => type === 'create').length, 1);
    equal(tabs[0].url, `${STUDY_URL}?v=${OTHER_VIDEO_ID}&source=popup`);
    equal(stored(), OTHER_VIDEO_ID);
  });
});

test('Study tabs: reuses a loading tab whose URL is empty on repeated submits', async () => {
  await withWorker(async ({ calls, open, tabs }) => {
    sequence(await open(VIDEO_ID), { ok: true });
    sequence(await open(`youtu.be/${VIDEO_ID}`), { ok: true });
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [
      ['activate', 1, { active: true }], ['activate', 1, { active: true }],
    ]);
    equal(tabs.length, 1);
  }, { initialTabs: [studyTab(1, null, { url: '', pendingUrl: `${STUDY_URL}?v=${VIDEO_ID}` })] });
});

test('Study tabs: ignores a malformed URL when checking for a matching tab', async () => {
  await withWorker(async ({ calls, open }) => {
    sequence(await open(VIDEO_ID), { ok: true });
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [
      ['activate', 2, { active: true }],
    ]);
  }, { initialTabs: [studyTab(1, null, { url: 'https://[' }), studyTab(2, VIDEO_ID)] });
});

test('Study tabs: a frozen listener falls back to the pending URL and releases the opening', async () => {
  const videoId = 'YQHsXMglC9A';
  const newest = `youtu.be/${videoId}`;
  await withWorker(async ({ calls, open, tabs }) => {
    const first = open(videoId);
    await nextTask();
    sequence(calls, [['query'], ['state', 1]]);
    const second = open(newest);
    const results = await Promise.race([
      Promise.all([first, second]),
      nextTask(2000).then(() => { throw new Error('Frozen listener blocked the study tab opening'); }),
    ]);
    sequence(results, [{ ok: true }, { ok: true }]);
    sequence(calls, [
      ['query'], ['state', 1], ['focus', 1, { focused: true }], ['activate', 1, { active: true }],
      ['store', newest],
    ]);

    tabs.pop();
    calls.length = 0;
    sequence(await open(videoId), { ok: true });
    sequence(calls, [
      ['query'], ['dnr'], ['create', `${STUDY_URL}?v=${videoId}&source=popup`], ['store', videoId],
    ]);
  }, {
    initialTabs: [studyTab(1, null, { url: '', pendingUrl: `${STUDY_URL}?v=${videoId}` })],
    initialStates: [[1, new Promise(() => {})]],
  });
});

test('Study tabs: reuse the most recent legacy tab and reload when its live video is empty', async () => {
  await withWorker(async ({ calls, open }) => {
    equal((await open(VIDEO_ID)).ok, true);
    sequence(calls.filter(([type]) => type === 'state').map(([, id]) => id).sort(), [1, 2, 3]);
    sequence(calls.filter(([type]) => type === 'activate'), [
      ['activate', 3, { active: true, url: `${STUDY_URL}?v=${VIDEO_ID}&source=popup` }],
    ]);
    equal(calls.some(([type]) => type === 'create'), false);
  }, {
    initialTabs: [
      studyTab(1, VIDEO_ID, { lastAccessed: 100 }),
      studyTab(2, OTHER_VIDEO_ID, { lastAccessed: 20 }),
      studyTab(3, VIDEO_ID, { lastAccessed: 200 }),
    ],
    initialStates: [
      [1, { videoId: OTHER_VIDEO_ID, lastVisibleAt: 100 }],
      [2, { videoId: VIDEO_ID, lastVisibleAt: 20 }],
      [3, { videoId: '', lastVisibleAt: 200 }],
    ],
  });
});

test('Study tabs: selection uses lastAccessed, lastVisibleAt, active and tab ID in order', async () => {
  const candidates = [
    [{ lastAccessed: 300 }, { lastAccessed: 330 }, 900, 200, 2],
    [{}, { lastAccessed: 0 }, 500, 400, 1],
    [{ active: true }, {}, 500, 500, 1],
    [{ active: true }, { active: true }, 500, 500, 2],
  ];
  for (const [first, second, firstVisible, secondVisible, winner] of candidates) {
    await withWorker(async ({ calls, open }) => {
      equal((await open(VIDEO_ID)).ok, true);
      sequence(calls.filter(([type]) => type === 'activate'), [['activate', winner, { active: true }]]);
      equal(calls.some(([type]) => type === 'create'), false);
    }, {
      initialTabs: [studyTab(1, VIDEO_ID, first), studyTab(2, VIDEO_ID, second)],
      initialStates: [
        [1, { videoId: VIDEO_ID, lastVisibleAt: firstVisible }],
        [2, { videoId: VIDEO_ID, lastVisibleAt: secondVisible }],
      ],
    });
  }
});

test('Study tabs: opens a new tab after the study tab has closed', async () => {
  await withWorker(async ({ calls, open, tabs }) => {
    equal((await open(VIDEO_ID)).ok, true);
    tabs.splice(0, 1);
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    sequence(calls, [
      ['query'], ['dnr'], ['create', `${STUDY_URL}?v=${VIDEO_ID}&source=popup`], ['store', VIDEO_ID],
    ]);
    equal(tabs.length, 1);
    equal(tabs[0].id, 100);
  }, { initialTabs: [studyTab(1, VIDEO_ID)] });
});

test('Study tabs: concurrent forms share one opening and save the newest valid input', async () => {
  await withWorker(async ({ api, calls, open, stored }) => {
    const pending = deferred();
    const originalCreate = api.tabs.create;
    let openings = 0;
    api.tabs.create = async (options) => {
      openings++;
      await pending.promise;
      return originalCreate(options);
    };
    const first = open(VIDEO_ID);
    await nextTask();
    equal(openings, 1);
    const newest = `youtu.be/${VIDEO_ID}`;
    const second = open(` ${newest} `);
    equal((await open('')).ok, false);
    await nextTask();
    equal(stored(), OTHER_VIDEO_ID);
    equal(openings, 1);
    pending.resolve();
    const results = await Promise.all([first, second]);
    sequence(results.map(({ ok }) => ok), [true, true]);
    sequence(calls, [
      ['query'], ['dnr'], ['create', `${STUDY_URL}?v=${VIDEO_ID}&source=popup`], ['store', newest],
    ]);
  }, { storedInput: OTHER_VIDEO_ID });
});

test('Study tabs: a repeated submission during storage still updates the remembered input', async () => {
  await withWorker(async ({ api, calls, open, stored }) => {
    const release = deferred();
    const set = api.storage.local.set;
    let saving = false;
    api.storage.local.set = async (changes) => {
      saving = true;
      await release.promise;
      await set(changes);
    };
    const first = open(VIDEO_ID);
    await nextTask();
    equal(saving, true);
    const newest = `youtu.be/${VIDEO_ID}`;
    const second = open(newest);
    release.resolve();
    sequence((await Promise.all([first, second])).map(({ ok }) => ok), [true, true]);
    sequence(calls.filter(([type]) => type === 'query' || type === 'create'), [
      ['query'], ['create', `${STUDY_URL}?v=${VIDEO_ID}&source=popup`],
    ]);
    equal(stored(), newest);
  });
});

test('Study tabs: a failed opening leaves the last successful input available for retry', async () => {
  await withWorker(async ({ api, open, stored }) => {
    const create = api.tabs.create;
    api.tabs.create = async () => { throw new Error('Test tab creation failed'); };
    equal((await open(VIDEO_ID)).ok, false);
    equal(stored(), OTHER_VIDEO_ID);
    api.tabs.create = create;
    equal((await open(VIDEO_ID)).ok, true);
    equal(stored(), VIDEO_ID);
  }, { storedInput: OTHER_VIDEO_ID });
});

test('Study tabs: a failed storage write leaves a successful opening successful', async () => {
  const warn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    await withWorker(async ({ api, calls, open, stored }) => {
      api.storage.local.set = async () => {
        calls.push(['store failed']);
        throw new Error('Test storage write failed');
      };
      sequence(await open(VIDEO_ID), { ok: true });
      sequence(calls, [
        ['query'], ['dnr'], ['create', `${STUDY_URL}?v=${VIDEO_ID}&source=popup`], ['store failed'],
      ]);
      equal(stored(), OTHER_VIDEO_ID);
      equal(warnings.some((message) => message.includes('Test storage write failed')), true);
    }, { storedInput: OTHER_VIDEO_ID });
  } finally {
    console.warn = warn;
  }
});

test('Worker: retains startup hooks and answers the popup through onMessage', async () => {
  await withWorker(async ({ api, calls }) => {
    const listeners = new Map();
    for (const name of ['onInstalled', 'onStartup', 'onMessage']) {
      api.runtime[name] = { addListener: (listener) => listeners.set(name, listener) };
    }
    await import('../src/extension/action.js');
    await listeners.get('onInstalled')();
    await listeners.get('onStartup')();
    sequence(calls, [['dnr'], ['dnr']]);
    const onMessage = listeners.get('onMessage');
    equal(onMessage({ type: 'elis:get-study-state' }, {}, () => {}), undefined);
    const reply = deferred();
    equal(onMessage({ type: 'elis:open-study', rawInput: VIDEO_ID }, {}, reply.resolve), true);
    equal((await reply.promise).ok, true);
  });
});

test('Study tabs: reuses existing study tab via runtime.getContexts + tabs.query({}) even when tab.url/pendingUrl are stripped', async () => {
  await withWorker(async ({ api, calls, open, tabs, liveStates }) => {
    api.runtime.getContexts = async (filter) => {
      sequence(filter, { contextTypes: ['TAB'] });
      return [{ tabId: 1, documentUrl: `${STUDY_URL}?v=${VIDEO_ID}&source=popup` }];
    };

    equal((await open(VIDEO_ID)).ok, true);
    equal(tabs.length, 1);
    sequence(calls, [
      ['query'], ['state', 1], ['focus', 4, { focused: true }], ['activate', 1, { active: true }],
      ['store', VIDEO_ID],
    ]);

    // With no current video, reload the existing study tab.
    calls.length = 0;
    liveStates.set(1, { videoId: '', lastVisibleAt: 900 });
    equal((await open(VIDEO_ID)).ok, true);
    equal(tabs.length, 1);
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [
      ['activate', 1, { active: true, url: `${STUDY_URL}?v=${VIDEO_ID}&source=popup` }],
    ]);
  }, {
    initialTabs: [{ id: 1, windowId: 4, status: 'complete' }],
    initialStates: [[1, { videoId: VIDEO_ID, lastVisibleAt: 500 }]],
  });
});

test('Study tabs: reuses discarded/loading study tab via session registry, prunes closed/navigated tabs, reopens after close', async () => {
  await withWorker(async ({ api, calls, open, tabs, session }) => {
    let nextId = 100;
    api.tabs.create = async ({ url }) => {
      calls.push(['create', url]);
      const tab = { id: nextId++, windowId: 2, status: 'loading' };
      tabs.push(tab);
      return tab;
    };

    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['100']?.videoId, VIDEO_ID);
    equal(session['elis:studyTabs']['999'], undefined);

    // Discarded tab without URL/pendingUrl/getContexts is reused via session registry.
    tabs[0] = { id: 100, windowId: 2, discarded: true, status: 'unloaded' };
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    sequence(calls, [
      ['query'], ['state', 100], ['focus', 2, { focused: true }], ['activate', 100, { active: true }],
      ['store', VIDEO_ID],
    ]);

    // Loading tab without URL/pendingUrl/getContexts is also reused via session registry.
    tabs[0] = { id: 100, windowId: 2, discarded: false, status: 'loading' };
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type]) => type === 'create'), false);

    // Complete tab with stripped URL and failed get-study-state MUST stay in registry and be reused.
    tabs[0] = { id: 100, windowId: 2, discarded: false, status: 'complete' };
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['100']?.videoId, VIDEO_ID);
    equal(calls.some(([type]) => type === 'create'), false);

    // Tab with positive evidence of navigation away from study.html is pruned and opens a new tab.
    tabs[0] = { id: 100, windowId: 2, discarded: false, status: 'complete', url: 'https://example.invalid/' };
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['100'], undefined);
    equal(session['elis:studyTabs']['101']?.videoId, VIDEO_ID);
    equal(calls.some(([type]) => type === 'create'), true);

    // Closed tab is pruned and reopens on next request.
    tabs.splice(1, 1);
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['101'], undefined);
    equal(session['elis:studyTabs']['102']?.videoId, VIDEO_ID);
    equal(calls.some(([type]) => type === 'create'), true);
  }, {
    initialSessionTabs: { '999': { videoId: VIDEO_ID } },
  });
});

test('Study tabs: reproduces complete stripped tab with failed/timed-out get-study-state without creating a duplicate', async () => {
  await withWorker(async ({ calls, open, tabs, session }) => {
    // Case 1: complete, not discarded, stripped URL/pendingUrl, sendMessage throws (no receiver).
    equal((await open(VIDEO_ID)).ok, true);
    equal(tabs.length, 1);
    equal(session['elis:studyTabs']['42']?.videoId, VIDEO_ID);
    sequence(calls, [
      ['query'], ['state', 42], ['focus', 7, { focused: true }], ['activate', 42, { active: true }],
      ['store', VIDEO_ID],
    ]);
  }, {
    initialTabs: [{ id: 42, windowId: 7, status: 'complete', discarded: false }],
    initialSessionTabs: { '42': { videoId: VIDEO_ID, lastVisibleAt: 1000 } },
  });

  // Case 2: complete, stripped URL/pendingUrl, sendMessage times out once.
  await withWorker(async ({ calls, open, tabs, session }) => {
    equal((await open(VIDEO_ID)).ok, true);
    equal(tabs.length, 1);
    equal(session['elis:studyTabs']['43']?.videoId, VIDEO_ID);
    sequence(calls, [
      ['query'], ['state', 43], ['focus', 8, { focused: true }], ['activate', 43, { active: true }],
      ['store', VIDEO_ID],
    ]);
  }, {
    initialTabs: [{ id: 43, windowId: 8, status: 'complete', discarded: false }],
    initialStates: [[43, new Promise(() => {})]],
    initialSessionTabs: { '43': { videoId: VIDEO_ID, lastVisibleAt: 2000 } },
  });
});

function studySender(id, videoId, documentId = `document-${id}`) {
  return { tab: { id }, frameId: 0, documentId, url: studyTab(id, videoId).url };
}

test('M1 Worker: validates the current study URL when Chromium reports the original sender URL', async () => {
  await withWorker(async ({ api, session }) => {
    let receive;
    api.runtime.onInstalled = api.runtime.onStartup = { addListener() {} };
    api.runtime.onMessage = { addListener: (listener) => { receive = listener; } };
    await import('../src/extension/action.js?test=libraryUrl');
    const sender = studySender(42, VIDEO_ID);
    const report = (pageUrl) => receive({ type: 'elis:register-study-tab', videoId: OTHER_VIDEO_ID, pageUrl }, sender);
    report(`https://example.invalid/study.html?v=${OTHER_VIDEO_ID}`);
    report(`${STUDY_URL}?v=${VIDEO_ID}`);
    await nextTask();
    equal(session['elis:studyTabs']?.['42'], undefined);
    report(`${STUDY_URL}?v=${OTHER_VIDEO_ID}&source=library`);
    await nextTask();
    equal(session['elis:studyTabs']['42']?.videoId, OTHER_VIDEO_ID);
    equal(session['elis:studyTabs']['42']?.documentId, sender.documentId);
    receive({ type: 'elis:register-study-tab', videoId: '', pageUrl: `${STUDY_URL}?v=${OTHER_VIDEO_ID}&source=library` }, sender);
    await nextTask();
    equal(session['elis:studyTabs']['42']?.videoId, '');
  });
});

test('M1 Study tabs: trusts registered same-document video over stale context URL after live timeout', async () => {
  const id = 42;
  const documentId = 'library-document';
  await withWorker(async ({ api, calls, open, session }) => {
    api.runtime.getContexts = async () => [{ tabId: id, documentId, documentUrl: studyTab(id, VIDEO_ID).url }];
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type, tabId]) => type === 'state' && tabId === id), true);
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'),
      [['activate', id, { active: true, url: studyTab(id, VIDEO_ID).url }]]);
    equal(typeof session['elis:studyTabs'][id].pendingAt, 'number');
  }, {
    initialTabs: [{ id, windowId: 1, status: 'complete' }],
    initialStates: [[id, new Promise(() => {})]],
    initialSessionTabs: { [id]: { videoId: OTHER_VIDEO_ID, documentId } },
  });
});

test('M1 Study tabs: focuses the same-document library video after live timeout without navigating', async () => {
  const id = 42;
  const documentId = 'library-document';
  await withWorker(async ({ api, calls, open }) => {
    api.runtime.getContexts = async () => [{ tabId: id, documentId, documentUrl: studyTab(id, VIDEO_ID).url }];
    equal((await open(OTHER_VIDEO_ID)).ok, true);
    sequence(calls.filter(([type]) => ['state', 'focus', 'activate', 'create'].includes(type)),
      [['state', id], ['focus', 1, { focused: true }], ['activate', id, { active: true }]]);
  }, {
    initialTabs: [{ id, windowId: 1, status: 'complete' }],
    initialStates: [[id, new Promise(() => {})]],
    initialSessionTabs: { [id]: { videoId: OTHER_VIDEO_ID, documentId } },
  });
});

test('M1 Study tabs: prunes a missing study document but keeps a discarded tab with the same registry entry', async () => {
  const id = 42;
  const entry = { videoId: VIDEO_ID, documentId: 'doc-study' };
  for (const [discarded, videoId, live] of [
    [false, VIDEO_ID, new Promise(() => {})],
    [false, OTHER_VIDEO_ID, null],
    [true, VIDEO_ID, null],
  ]) {
    await withWorker(async ({ api, calls, open, session }) => {
      api.runtime.getContexts = async () => [];
      equal((await open(videoId)).ok, true);
      equal(calls.some(([type, tabId]) => type === 'state' && tabId === id), true);
      const tabCalls = calls.filter(([type]) => ['focus', 'activate', 'create'].includes(type));
      if (discarded) {
        sequence(tabCalls, [['focus', 1, { focused: true }], ['activate', id, { active: true }]]);
        sequence(session['elis:studyTabs'][id], entry);
      } else {
        sequence(tabCalls, [['create', studyTab(id, videoId).url]]);
        equal(session['elis:studyTabs'][id], undefined);
      }
    }, {
      initialTabs: [{ id, windowId: 1, status: 'complete', discarded }],
      initialStates: [[id, live]],
      initialSessionTabs: { [id]: entry },
    });
  }
});

test('M1 Study tabs: explicit tab URLs take precedence and contexts recover tabs without a registry', async () => {
  const id = 42;
  const documentId = 'context-document';
  for (const options of [
    { initialTabs: [studyTab(id, OTHER_VIDEO_ID)], initialSessionTabs: { [id]: { videoId: VIDEO_ID, documentId } } },
    { initialTabs: [{ id, windowId: 1, status: 'complete' }] },
  ]) {
    const contextId = options.initialSessionTabs ? VIDEO_ID : OTHER_VIDEO_ID;
    await withWorker(async ({ api, open, calls }) => {
      api.runtime.getContexts = async () => [{ tabId: id, documentId, documentUrl: studyTab(id, contextId).url }];
      equal((await open(OTHER_VIDEO_ID)).ok, true);
      sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [['activate', id, { active: true }]]);
    }, options);
  }
});

test('M1 Study tabs: expired pending reads live state, clears pending and accepts the current document', async () => {
  const expired = { videoId: OTHER_VIDEO_ID, documentId: 'expired-document', pending: true, pendingAt: Date.now() - 15001 };
  const id = 42;
  await withWorker(async ({ calls, open, session }) => {
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type, tabId]) => type === 'state' && tabId === id), true);
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [['activate', id, { active: true }]]);
    equal(session['elis:studyTabs'][id].videoId, VIDEO_ID);
    equal(session['elis:studyTabs'][id].pendingAt, undefined);
    equal(session['elis:studyTabs'][id].pending, undefined);
  }, {
    initialTabs: [studyTab(id, VIDEO_ID)],
    initialStates: [[id, { videoId: VIDEO_ID, lastVisibleAt: 123 }]],
    initialSessionTabs: { [id]: expired },
  });
  await withWorker(async ({ session }) => {
    const { registerStudyTab, forgetStudyTab } = await import('../src/extension/study-tabs.js');
    const state = { videoId: VIDEO_ID, documentId: expired.documentId };
    await registerStudyTab(id, state, VIDEO_ID);
    sequence(session['elis:studyTabs'][id], state);
    await forgetStudyTab(43, expired.documentId);
    equal(session['elis:studyTabs'][43], undefined);
  }, { initialSessionTabs: { [id]: expired, 43: expired } });
});

test('Study tabs: prune the registry when the tab or its current study document leaves', async () => {
  await withWorker(async ({ api, calls, open, tabs, session }) => {
    const listeners = new Map();
    for (const name of ['onInstalled', 'onStartup', 'onMessage']) {
      api.runtime[name] = { addListener: (fn) => listeners.set(name, fn) };
    }
    api.tabs.onRemoved = { addListener: (fn) => listeners.set('onRemoved', fn) };
    api.tabs.onUpdated = { addListener: (fn) => listeners.set('onUpdated', fn) };
    await import('../src/extension/action.js?test=positivePrune');

    const onMessage = listeners.get('onMessage');
    const onRemoved = listeners.get('onRemoved');
    const onUpdated = listeners.get('onUpdated');

    // Register tab 10 via message, then verify onUpdated inside study.html keeps it.
    tabs.push({ id: 10, windowId: 1, status: 'complete' });
    onMessage({ type: 'elis:register-study-tab', videoId: VIDEO_ID, lastVisibleAt: 100 }, studySender(10, VIDEO_ID));
    await nextTask();
    equal(session['elis:studyTabs']['10']?.videoId, VIDEO_ID);

    onUpdated(10, { url: `${STUDY_URL}?v=${VIDEO_ID}&source=popup` });
    await nextTask();
    equal(session['elis:studyTabs']['10']?.videoId, VIDEO_ID);

    // 1) onUpdated to non-study URL prunes tab 10 and next open creates a new tab.
    onUpdated(10, { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
    await nextTask();
    equal(session['elis:studyTabs']['10'], undefined);
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type]) => type === 'create'), true);
    tabs.pop();

    // 2) unregister-study-tab prunes tab 11 and next open creates a new tab.
    tabs.push({ id: 11, windowId: 1, status: 'complete' });
    onMessage({ type: 'elis:register-study-tab', videoId: VIDEO_ID, lastVisibleAt: 200 }, studySender(11, VIDEO_ID));
    await nextTask();
    onMessage({ type: 'elis:unregister-study-tab' }, studySender(11, VIDEO_ID));
    await nextTask();
    equal(session['elis:studyTabs']['11'], undefined);
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type]) => type === 'create'), true);
    tabs.pop();

    // 3) onRemoved prunes tab 12 and next open creates a new tab.
    tabs.push({ id: 12, windowId: 1, status: 'complete' });
    onMessage({ type: 'elis:register-study-tab', videoId: VIDEO_ID, lastVisibleAt: 250 }, studySender(12, VIDEO_ID));
    await nextTask();
    onRemoved(12);
    await nextTask();
    equal(session['elis:studyTabs']['12'], undefined);
    calls.length = 0;
    equal((await open(VIDEO_ID)).ok, true);
    equal(calls.some(([type]) => type === 'create'), true);
  });

  // 4) getContexts showing a non-study extension page prunes tab 13 and opens a new tab.
  await withWorker(async ({ api, calls, open, session }) => {
    api.runtime.getContexts = async () => [{ tabId: 13, documentUrl: `chrome-extension://${EXTENSION_ID}/popup.html` }];
    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['13'], undefined);
    equal(calls.some(([type]) => type === 'create'), true);
  }, {
    initialTabs: [{ id: 13, windowId: 1, status: 'complete' }],
    initialSessionTabs: { '13': { videoId: VIDEO_ID } },
  });

  // 5) A confirmed study document without a video can still be reused.
  await withWorker(async ({ calls, open, session }) => {
    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['14']?.videoId, VIDEO_ID);
    sequence(calls.filter(([type]) => type === 'activate' || type === 'create'), [
      ['activate', 14, { active: true, url: `${STUDY_URL}?v=${VIDEO_ID}&source=popup` }],
    ]);
  }, {
    initialTabs: [{ id: 14, windowId: 1, status: 'complete' }],
    initialStates: [[14, { videoId: '', lastVisibleAt: 300 }]],
    initialSessionTabs: { '14': { videoId: VIDEO_ID } },
  });
});

test('Study tabs: old page events cannot remove the tab when a new video is loading', async () => {
  await withWorker(async ({ api, calls, open, tabs, session }) => {
    const listeners = new Map();
    for (const name of ['onInstalled', 'onStartup', 'onMessage']) {
      api.runtime[name] = { addListener: (listener) => listeners.set(name, listener) };
    }
    await import('../src/extension/action.js?test=latePagehide');
    const message = listeners.get('onMessage');
    const oldPage = studySender(42, VIDEO_ID, 'old-document');
    const newPage = studySender(42, OTHER_VIDEO_ID, 'new-document');
    message({ type: 'elis:register-study-tab', videoId: VIDEO_ID }, oldPage);
    await nextTask();

    equal((await open(OTHER_VIDEO_ID)).ok, true);
    message({ type: 'elis:unregister-study-tab' }, oldPage);
    message({ type: 'elis:register-study-tab', videoId: VIDEO_ID }, oldPage);
    await nextTask();
    equal(session['elis:studyTabs']['42']?.videoId, OTHER_VIDEO_ID);

    // A temporarily unobservable tab still has an established identity.
    delete tabs[0].url;
    equal((await open(`youtu.be/${OTHER_VIDEO_ID}`)).ok, true);
    message({ type: 'elis:register-study-tab', videoId: OTHER_VIDEO_ID }, newPage);
    message({ type: 'elis:unregister-study-tab' }, oldPage);
    await nextTask();
    sequence(session['elis:studyTabs']['42'], { videoId: OTHER_VIDEO_ID, documentId: 'new-document' });
    equal(calls.some(([type]) => type === 'create'), false);
  }, { initialTabs: [studyTab(42, VIDEO_ID)] });
});

test('Worker: registers tabs.onRemoved to forget closed study tabs', async () => {
  await withWorker(async ({ api, open, tabs, session }) => {
    let onRemoved;
    for (const name of ['onInstalled', 'onStartup', 'onMessage']) {
      api.runtime[name] = { addListener: () => {} };
    }
    api.tabs.onRemoved = { addListener: (listener) => { onRemoved = listener; } };
    await import('../src/extension/action.js?test=onRemoved');
    equal(typeof onRemoved, 'function');

    equal((await open(VIDEO_ID)).ok, true);
    equal(session['elis:studyTabs']['100']?.videoId, VIDEO_ID);

    onRemoved(100);
    await nextTask();
    equal(session['elis:studyTabs']['100'], undefined);

    tabs.pop();
    equal((await open(VIDEO_ID)).ok, true);
    equal(tabs.length, 1);
    equal(tabs[0].id, 101);
  });
});

test('Popup CSS: stays 360px wide even inside a narrow 160px container and handles 220+ char links without overflow', async () => {
  await withFixturePage('/popup.html', (popup) => {
    const { body, documentElement } = popup.document;
    const input = popup.document.getElementById('video-input');
    const button = popup.document.getElementById('open-study');
    const form = popup.document.getElementById('popup-form');
    const longUrl = `https://www.youtube.com/watch?v=${VIDEO_ID}&tracking=${'x'.repeat(220)}`;
    input.value = longUrl;

    equal(popup.getComputedStyle(documentElement).width, '360px');
    equal(popup.getComputedStyle(body).width, '360px');
    equal(documentElement.getBoundingClientRect().width, 360);
    equal(body.getBoundingClientRect().width, 360);
    equal(body.scrollWidth, 360);
    equal(form.scrollWidth <= 360, true);
    equal(input.getBoundingClientRect().right <= 360, true);
    equal(button.getBoundingClientRect().right <= 360, true);
  }, { width: 160 });
});

test('Theme: popup fits a 360px viewport with a YouTube link over 200 characters', async () => {
  await withFixturePage('/popup.html', (popup) => {
    const { body, documentElement } = popup.document;
    const input = popup.document.getElementById('video-input');
    const form = input.form;
    const longUrl = `https://www.youtube.com/watch?v=${VIDEO_ID}&tracking=${'x'.repeat(220)}`;
    input.value = longUrl;
    const viewport = documentElement.clientWidth;
    equal(viewport, 360);
    equal(input.value, longUrl);
    equal(body.getBoundingClientRect().width, 360);
    equal(Math.max(body.scrollWidth, documentElement.scrollWidth, form.scrollWidth), viewport);
    equal(input.getBoundingClientRect().right <= viewport, true);
  });
});

const PALETTES = {
  light: ['#EFF5FC', '#FCFDFE', '#17213A', '#485776', '#1D5BD6', '#FFFFFF',
    '#1D5BD6', '#146C43', '#9A5508', '#C01E38'],
  dark: ['#0D1224', '#151C34', '#F4F7FC', '#B5C4E0', '#7CC4FF', '#0A1426',
    '#7CC4FF', '#7AE8B4', '#FBD36B', '#FF94A8'],
};
const THEME_TOKENS = ['background-primary', 'background-secondary', 'text-primary', 'text-secondary',
  'action-primary', 'action-text', 'focus', 'status-success', 'status-warning', 'status-error'];

function rgb(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => Number.parseInt(channel, 16));
  return `rgb(${channels.join(', ')})`;
}

function relativeLuminance(color) {
  const rgb = color.match(/[\d.]+/g).slice(0, 3).map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function checkContrast(foreground, background, minimum = 4.5) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)];
  const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
  if (ratio < minimum) throw new Error(`Expected contrast ≥ ${minimum}:1 for ${foreground} on ${background}, got ${ratio}`);
}

function visibleBackground(page, element) {
  for (let node = element; node; node = node.parentElement) {
    const color = page.getComputedStyle(node).backgroundColor;
    if (color !== 'rgba(0, 0, 0, 0)') return color;
  }
  throw new Error('No opaque background for contrast measurement');
}

function checkTheme(page, scheme, hex) {
  const { document } = page;
  const root = page.getComputedStyle(document.documentElement);
  equal(page.matchMedia('(prefers-color-scheme: dark)').matches, scheme === 'dark');
  sequence(THEME_TOKENS.map((token) => root.getPropertyValue(`--${token}`).trim().toUpperCase()), hex);

  const primaryButton = document.querySelector('button.primary');
  const wasDisabled = primaryButton.disabled;
  primaryButton.disabled = false;
  const button = page.getComputedStyle(primaryButton);
  equal(button.backgroundColor, rgb(hex[4]));
  equal(button.color, rgb(hex[5]));
  checkContrast(button.color, button.backgroundColor);
  primaryButton.disabled = wasDisabled;

  const input = document.getElementById('video-input') ?? document.getElementById('log-output');
  const detailsPanel = input.closest('details');
  if (detailsPanel) detailsPanel.open = true;
  input.focus();
  const focusStyle = page.getComputedStyle(input);
  equal(input.matches(':focus-visible'), true);
  equal(focusStyle.outlineColor, rgb(hex[6]));
  checkContrast(focusStyle.outlineColor, visibleBackground(page, input.parentElement), 3);
  for (const text of [hex[2], hex[3], hex[7], hex[8], hex[9]]) {
    for (const surface of hex.slice(0, 2)) checkContrast(rgb(text), rgb(surface));
  }

  const error = document.getElementById('link-error') ?? document.getElementById('player-error');
  document.getElementById('player-error-box')?.removeAttribute('hidden');
  error.hidden = false;
  const success = document.createElement('p');
  success.className = 'success';
  error.after(success);
  const warning = document.createElement('p');
  warning.className = 'warning';
  error.after(warning);
  for (const [element, foreground, marker] of [
    [success, hex[2], hex[7]],
    [warning, hex[2], hex[8]],
    [error, hex[9], hex[9]],
  ]) {
    const style = page.getComputedStyle(element);
    equal(style.color, rgb(foreground));
    equal(style.borderInlineStartColor, rgb(marker));
    equal(Number.parseFloat(style.borderInlineStartWidth) > 0, true);
    checkContrast(style.color, visibleBackground(page, element));
  }
}

for (const [scheme, hex] of Object.entries(PALETTES)) {
  test(`Theme: ${scheme} tokens, focus and text contrast hold in popup and study`, async () => {
    await withFixturePage('/popup.html', (page) => checkTheme(page, scheme, hex), { scheme });
    await withFixturePage('/study.html', (page) => checkTheme(page, scheme, hex), { scheme, width: 1100 });
  });
}

test('URL: extracts watch, short, Shorts, live, embed and raw ID inputs', () => {
  for (const input of [
    `https://www.youtube.com/watch?t=75&v=${VIDEO_ID}`,
    `https://youtu.be/${VIDEO_ID}?si=example`,
    `https://m.youtube.com/shorts/${VIDEO_ID}`,
    `https://www.youtube.com/live/${VIDEO_ID}?si=example`,
    `https://www.youtube.com/embed/${VIDEO_ID}`,
    `${PRIVACY_ORIGIN}/embed/${VIDEO_ID}`,
    `youtube.com/watch?v=${VIDEO_ID}`,
    ` ${VIDEO_ID} `,
  ]) {
    const video = parseVideoInput(input);
    equal(video.ok && video.videoId, VIDEO_ID);
  }
});

test('URL: describes the live link format when a YouTube route is unsupported', () => {
  const result = parseVideoInput('https://www.youtube.com/feed/subscriptions');
  equal(!result.ok && result.message.includes('/live/'), true);
  equal(parseVideoInput('https://www.youtube.com/live/short').ok, false);
});

test('URL: gives an actionable error for missing, duplicate or malformed IDs', () => {
  for (const input of ['', 'youtu.be/short', 'https://youtube.com/watch',
    `https://youtube.com/watch?v=${VIDEO_ID}&v=dQw4w9WgXcQ`, 'https://youtube.com/feed/subscriptions']) {
    const video = parseVideoInput(input);
    equal(!video.ok && video.message.length > 10, true);
  }
  equal(isVideoId('M7lc1UVf-VE/'), false);
});

test('URL: rejects lookalike hosts, credentials, alternate ports and non-web schemes', () => {
  for (const input of [
    `https://youtube.com.example.org/watch?v=${VIDEO_ID}`,
    `https://example.org/youtube.com/watch?v=${VIDEO_ID}`,
    `https://example.org@youtube.com/watch?v=${VIDEO_ID}`,
    `https://youtube.com:143/watch?v=${VIDEO_ID}`,
    `javascript:alert('${VIDEO_ID}')`,
    `ftp://youtube.com/watch?v=${VIDEO_ID}`,
  ]) equal(parseVideoInput(input).ok, false);
});

test('Time: preserves absolute hours, extended minutes and millisecond precision', () => {
  equal(parseTime(' 00:40 '), 40000);
  equal(parseTime('01:04:23.031'), 3863031);
  equal(parseTime('64:23.03'), 3863030);
  equal(formatTime(3863031), '01:04:23.031');
  equal(formatTime(0), '00:00:00.000');
});

test('Time: rejects invalid fields, negative values, excessive precision and overflow', () => {
  for (const value of ['', '5', '00:60', '00:60:05', '00:00:60', '0:7', '-01:00', '00:01.0001', '999999999999:00:00']) {
    equal(parseTime(value), null);
  }
});

test('Ranges: allows coincident boundaries and timestamps past one hour', () => {
  const episode = { start: '01:00:01', end: '01:00:04' };
  const result = validateRanges(episode, episode, 3604000);
  equal(result.ok && result.ranges.sentence.endMs, 3604000);
});

test('Ranges: rejects start equal to or above end for each pair', () => {
  const episode = { start: '00:10', end: '00:20' };
  for (const range of [{ start: '00:17', end: '00:17' }, { start: '00:17', end: '00:16' }]) {
    const invalidEpisode = validateRanges(range, episode, null);
    equal(!invalidEpisode.ok && invalidEpisode.field, 'episode-end');
    const invalidSentence = validateRanges(episode, range, null);
    equal(!invalidSentence.ok && invalidSentence.field, 'sentence-end');
  }
});

test('Ranges: checks the nested sentence and the known duration', () => {
  const episode = { start: '00:10', end: '00:20' };
  const invalidStart = validateRanges(episode, { start: '00:01', end: '00:15' }, null);
  const invalidEnd = validateRanges(episode, { start: '00:15', end: '00:21' }, null);
  const unknownDuration = validateRanges(episode, episode, null);
  const knownDuration = validateRanges(episode, episode, 19000);
  equal(!invalidStart.ok && invalidStart.field, 'sentence-start');
  equal(!invalidEnd.ok && invalidEnd.field, 'sentence-end');
  equal(unknownDuration.ok, true);
  equal(!knownDuration.ok && knownDuration.field, 'episode-end');
});

test('Errors: treats 101 and 150 as embed blocking and 153 as integration', () => {
  equal(classifyPlayerError(101).kind, 'embed-blocked');
  equal(classifyPlayerError(150).kind, 'embed-blocked');
  equal(classifyPlayerError(153).kind, 'integration');
  equal(classifyPlayerError(153).message.includes('Referer'), true);
});

test('Errors: separates invalid parameters, HTML5 and unavailable videos', () => {
  equal(classifyPlayerError(2).kind, 'invalid-parameter');
  equal(classifyPlayerError(5).kind, 'html5');
  equal(classifyPlayerError(100).kind, 'unavailable');
  equal(classifyPlayerError(null).kind, 'unknown');
});

test('Playback: stops from content time and confirms the actual paused position', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('sentence', { startMs: 3600500, endMs: 3606500 }, 1100, 100);
  const observe = (currentMs, state, now) => run.observe(playbackToken, { currentMs, state }, now);
  equal(observe(1100, 1, 200).length, 0);
  const [started] = observe(3600600, 1, 550);
  equal(started.type, 'started');
  equal(started.deltaMs, 100);
  equal(started.waitMs, 450);
  equal(observe(3606499, 1, 300000).length, 0);
  equal(observe(3606500, 1, 300001)[0].type, 'stop-requested');
  equal(observe(3606620, 1, 300002).length, 0);
  const [stopped] = observe(3606750, 2, 300003);
  equal(stopped.type, 'stopped');
  equal(stopped.deltaMs, 250);
  equal(observe(3606750, 2, 300004).length, 0);
});

test('Playback: PAUSED and ENDED confirm a pending stop with the last content sample', () => {
  for (const state of [2, 0]) {
    const run = new SegmentPlayback();
    const { playbackToken } = run.begin('sentence', { startMs: 2000, endMs: 4000 }, null, 0);
    const observe = (currentMs, sampleState, isAd = false) => run.observe(playbackToken, { currentMs, state: sampleState, isAd }, 0);
    equal(observe(2000, 1)[0].type, 'started');
    equal(observe(4000, 1)[0].type, 'stop-requested');
    equal(observe(4100, 1).length, 0);
    equal(observe(9000, state, true).length, 0);
    const [stopped] = observe(null, state);
    equal(stopped.type, 'stopped');
    equal(stopped.currentMs, 4100);
    equal(run.range, null);
    equal(run.transportLocked, false);
  }
});

test('Playback: pause and resume keep the original content-time boundary', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('episode', { startMs: 10000, endMs: 20000 }, null, 0);
  const observe = (currentMs, state, now) => run.observe(playbackToken, { currentMs, state }, now);
  equal(observe(10000, 1, 500)[0].type, 'started');
  run.requestTransport('pause');
  equal(observe(13000, 2, 3500)[0].type, 'paused');
  equal(observe(13000, 2, 300000).length, 0);
  run.requestTransport('resume');
  equal(observe(13010, 1, 300200)[0].type, 'resumed');
  equal(observe(20100, 1, 307290)[0].type, 'stop-requested');
});

test('Playback: switching segments invalidates the old token and distant seek samples', () => {
  const run = new SegmentPlayback();
  const first = run.begin('episode', { startMs: 10000, endMs: 20000 }, null, 0);
  run.observe(first.playbackToken, { currentMs: 10000, state: 1 }, 200);
  const second = run.begin('sentence', { startMs: 12000, endMs: 15000 }, 19500, 9800);
  equal(second.events[0].type, 'cancelled');
  equal(second.events[0].playbackToken, first.playbackToken);
  equal(first.playbackToken === second.playbackToken, false);
  equal(run.observe(first.playbackToken, { currentMs: 20100, state: 1 }, 9900).length, 0);
  equal(run.observe(second.playbackToken, { currentMs: 20100, state: 1 }, 9901).length, 0);
  equal(run.observe(second.playbackToken, { currentMs: 12100, state: 1 }, 9902)[0].type, 'started');
  equal(run.observe(second.playbackToken, { currentMs: 15100, state: 1 }, 12902)[0].type, 'stop-requested');
});

test('Playback: a late first sample inside the cue can establish a bounded run', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('sentence', { startMs: 2000, endMs: 6200 }, 0, 0);
  equal(run.observe(playbackToken, { currentMs: 4100, state: 1 }, 500)[0]?.type, 'started');
  equal(run.observe(playbackToken, { currentMs: 6200, state: 1 }, 2600)[0]?.type, 'stop-requested');
});

test('Playback: a fresh first sample past the cue requests a stop without starting the next cue', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('sentence', { startMs: 2000, endMs: 2600 }, 7200, 0);
  equal(run.observe(playbackToken, { currentMs: 7190, state: 1 }, 200).length, 0);
  const events = run.observe(playbackToken, { currentMs: 3800, state: 1 }, 1800);
  sequence(events.map(({ type }) => type), ['stop-requested']);
  equal(events[0].currentMs, 3800);
  equal(run.observe(playbackToken, { currentMs: null, state: 2 }, 1850)[0]?.type, 'stopped');
});

test('Playback: a missing seek confirmation issues a fail-closed stop', () => {
  const run = new SegmentPlayback();
  const range = { startMs: 2000, endMs: 3000 };
  const { playbackToken } = run.begin('sentence', range, 18000, 100);
  equal(run.checkTimeout(playbackToken, 1000).length, 0);
  equal(run.observe(playbackToken, { currentMs: 18000, state: 1 }, 1100).length, 0);
  const [stop] = run.checkTimeout(playbackToken, 4000);
  equal(stop.type, 'stop-requested');
  equal(stop.reason, 'seek-timeout');
  equal(run.checkTimeout(playbackToken, 4100).length, 0);
  equal(run.observe(playbackToken, { currentMs: null, state: 2 }, 4200)[0]?.type, 'stopped');
  equal(run.range, null);
});

test('Playback: missing running telemetry stops safely and retries an unacknowledged pause', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('sentence', { startMs: 2000, endMs: 6200 }, null, 0);
  const observe = (currentMs, state, now) => run.observe(playbackToken, { currentMs, state }, now);
  equal(observe(2100, 1, 100)[0]?.type, 'started');
  observe(null, 2, 500);
  equal(run.checkTimeout(playbackToken, 4500).length, 0);
  observe(2500, 1, 4600);
  equal(run.checkTimeout(playbackToken, 7600)[0]?.reason, 'telemetry-timeout');
  equal(observe(7800, 1, 7700).length, 0);
  equal(observe(7900, 1, 8350)[0]?.reason, 'pause-not-acknowledged');
  equal(observe(null, 2, 8500)[0]?.currentMs, 7900);
});

test('Playback: switching while playing waits for pause before accepting a nearby seek', () => {
  const run = new SegmentPlayback();
  const first = run.begin('episode', { startMs: 10000, endMs: 20000 }, null, 0);
  run.observe(first.playbackToken, { currentMs: 10000, state: 1 }, 200);
  const next = run.begin('sentence', { startMs: 18000, endMs: 19000 }, 19400, 9600, true);
  equal(run.transportLocked, true);
  equal(run.observe(next.playbackToken, { currentMs: 19450, state: 1 }, 9650).length, 0);
  equal(run.observe(first.playbackToken, { currentMs: null, state: 2 }, 9700).length, 0);
  equal(run.observe(next.playbackToken, { currentMs: null, state: 2 }, 9700)[0].type, 'seek-ready');
  equal(run.transportLocked, false);
  const [started] = run.observe(next.playbackToken, { currentMs: 18100, state: 1 }, 9950);
  equal(started.type, 'started');
  equal(started.waitMs, 250);
});

test('Playback: ad data and buffering cannot trigger a stop', () => {
  const run = new SegmentPlayback();
  const { playbackToken } = run.begin('sentence', { startMs: 2000, endMs: 4000 }, null, 0);
  equal(run.observe(playbackToken, { currentMs: 2100, state: 1, isAd: true }, 100).length, 0);
  run.observe(playbackToken, { currentMs: 2100, state: 1 }, 200);
  equal(run.observe(playbackToken, { currentMs: 4100, state: 1, isAd: true }, 2200).length, 0);
  equal(run.observe(playbackToken, { currentMs: 4100, state: 3 }, 2300).length, 0);
  equal(run.observe(playbackToken, { currentMs: 4100, state: 1 }, 2400)[0].type, 'stop-requested');
});

test('Playback: records natural media end and invalidates on video or error cancellation', () => {
  const run = new SegmentPlayback();
  const range = { startMs: 2000, endMs: 5000 };
  let { playbackToken } = run.begin('episode', range, null, 0);
  run.observe(playbackToken, { currentMs: 2000, state: 1 }, 100);
  const [ended] = run.observe(playbackToken, { currentMs: 5000, state: 0 }, 3100);
  equal(ended.type, 'ended');
  equal(ended.deltaMs, 0);
  ({ playbackToken } = run.begin('episode', range, null, 0));
  equal(run.cancel('video-changed')?.reason, 'video-changed');
  equal(run.observe(playbackToken, { currentMs: 5000, state: 1 }, 5000).length, 0);
});

async function withFrame(callback) {
  const outbound = [];
  const frame = document.createElement('div');
  const frameWindow = { postMessage: (data, origin) => outbound.push({ origin, ...JSON.parse(data) }) };
  Object.defineProperty(frame, 'contentWindow', { value: frameWindow });
  const createElement = document.createElement;
  let frameCount = 0;
  document.createElement = (tag, options) => {
    if (tag !== 'iframe') return createElement.call(document, tag, options);
    frameCount++;
    return frame;
  };
  const receive = (message, origin = ORIGIN, source = frameWindow) => {
    const event = new Event('message');
    Object.defineProperties(event, {
      origin: { value: origin }, source: { value: source }, data: { value: JSON.stringify(message) },
    });
    window.dispatchEvent(event);
  };
  try {
    await callback({ frame, outbound, receive, frameCount: () => frameCount,
      load: () => frame.dispatchEvent(new Event('load')) });
  } finally {
    document.createElement = createElement;
  }
}

function withPlayer(callback) {
  return withFrame((fixture) => {
    const events = [];
    const player = new YouTubePlayer(document.createElement('div'), (event) => events.push(event));
    try {
      callback({ ...fixture, player, events });
    } finally {
      player.destroy();
    }
  });
}

test('Bridge: embeds locally controlled frames and sends ordered, origin-scoped commands', () => {
  return withPlayer(({ player, frame, outbound, receive, load }) => {
    player.open(VIDEO_ID, { privacyEnhanced: true });
    equal(frame.src, `${PRIVACY_ORIGIN}/embed/${VIDEO_ID}?enablejsapi=1&playsinline=1&rel=0&cc_load_policy=0&fs=0`);
    equal(Boolean(frame.allowFullscreen), false);
    equal(frame.referrerPolicy, 'strict-origin-when-cross-origin');
    equal(frame.allow, 'autoplay; encrypted-media; picture-in-picture');
    load();
    const [listening] = outbound;
    equal(listening.event, 'listening');
    equal(listening.channel, 'widget');
    equal(listening.origin, PRIVACY_ORIGIN);
    receive({ event: 'onReady', id: listening.id, channel: 'widget' }, ORIGIN);
    equal(player.ready, false);
    receive({ event: 'onReady', id: listening.id, channel: 'widget' }, PRIVACY_ORIGIN);
    equal(player.playSegment(3600.125), true);
    player.hideCaptions();
    const [seek, play, cc] = outbound.slice(-3);
    equal(seek.func, 'seekTo');
    equal(seek.args[0], 3600.125);
    equal(play.func, 'playVideo');
    equal(cc.func, 'setOption');
    equal(cc.origin, PRIVACY_ORIGIN);
  });
});

test('Bridge: rejects wrong origin, source, channel and widget identity', () => {
  return withPlayer(({ player, receive, outbound, load }) => {
    player.open(VIDEO_ID);
    load();
    receive({ event: 'onReady' }, PRIVACY_ORIGIN);
    receive({ event: 'onReady' }, ORIGIN, {});
    receive({ event: 'onReady', id: outbound[0].id + 1 });
    receive({ event: 'onReady', channel: 'unexpected' });
    equal(player.ready, false);
    receive({ event: 'onReady', id: String(outbound[0].id), channel: 'widget' });
    equal(player.ready, true);
  });
});

test('Bridge: accepts titles only from content telemetry carrying a video ID', () => withPlayer(({ player, receive, events }) => {
  player.open(VIDEO_ID);
  receive({ event: 'initialDelivery', info: { videoData: { video_id: VIDEO_ID, title: ' The Downer ' } } });
  equal(events.at(-1).videoTitle, 'The Downer');
  receive({ event: 'infoDelivery', info: { videoData: { title: 'Unpaired title' } } });
  equal(events.at(-1).videoTitle, undefined);
  receive({ event: 'infoDelivery', info: { isAd: true, videoData: { video_id: VIDEO_ID, title: 'Ad title' } } });
  equal(events.at(-1).videoTitle, undefined);
  receive({ event: 'infoDelivery', info: { isAd: false, videoData: { video_id: VIDEO_ID, title: ' YouTube ' } } });
  equal(events.at(-1).videoTitle, undefined);
}));

test('Bridge: distinguishes fresh telemetry from cached state time and preserves raw error codes', () => {
  return withPlayer(({ player, receive, events }) => {
    player.open(VIDEO_ID);
    receive({ event: 'onReady' });
    receive({ event: 'infoDelivery', info: { currentTime: 42, duration: 60, playerState: 1, videoData: { video_id: VIDEO_ID } } });
    equal(events.at(-1).currentTime, 42);
    equal(events.at(-1).videoId, VIDEO_ID);
    receive({ event: 'infoDelivery', info: { playerState: 3 } });
    equal(events.at(-1).currentTime, null);
    equal(player.currentTime, 42);
    receive({ event: 'onStateChange', info: 2 });
    equal(events.at(-1).type, 'state');
    equal(events.at(-1).currentTime, 42);
    receive({ event: 'onError', info: 153 });
    equal(events.at(-1).type, 'error');
    equal(events.at(-1).code, 153);
  });
});

test('Bridge: emits raw 101 and 150 via onError for embed blocking', async () => {
  for (const [info, code] of [[101, 101], [{ code: '150' }, 150]]) {
    await withPlayer(({ player, receive, events }) => {
      player.open(VIDEO_ID);
      receive({ event: 'onReady' });
      receive({ event: 'onError', info });
      equal(events.at(-1).type, 'error');
      equal(events.at(-1).reason, 'youtube');
      equal(events.at(-1).code, code);
      equal(classifyPlayerError(events.at(-1).code).kind, 'embed-blocked');
      equal(player.ready, false);
    });
  }
});

test('Bridge: keeps playability diagnostics separate and accepts a later numeric error', () => {
  return withPlayer(({ player, receive, events }) => {
    player.open(VIDEO_ID);
    receive({ event: 'initialDelivery', info: { playabilityStatus: { status: 'UNPLAYABLE', reason: 'Unavailable' } } });
    equal(events.at(-1).type, 'error');
    equal(events.at(-1).reason, 'playability');
    equal(events.at(-1).code, null);
    equal(events.at(-1).detail, 'Unavailable');
    equal(player.ready, false);
    receive({ event: 'onError', info: 150 });
    equal(events.at(-1).reason, 'youtube');
    equal(events.at(-1).code, 150);
  });
});

test('Bridge: state events carry the current ad flag and keep cached content time', () => {
  return withPlayer(({ player, receive, events }) => {
    player.open(VIDEO_ID);
    receive({ event: 'initialDelivery', info: { currentTime: 42, isAd: false } });
    receive({ event: 'infoDelivery', info: { currentTime: 88, isAdPlaying: true } });
    equal(player.isAd, true);
    equal(events.at(-1).currentTime, null);
    receive({ event: 'onStateChange', info: 2 });
    equal(events.at(-1).isAd, true);
    equal(player.currentTime, 42);
    receive({ event: 'infoDelivery', info: { isAdPlaying: false } });
    receive({ event: 'onStateChange', info: 0 });
    equal(events.at(-1).isAd, false);
    equal(events.at(-1).currentTime, 42);
  });
});

test('Bridge: synchronizes playback rates two-way, validates commands, ignores ads and resets on video switch', () => {
  return withPlayer(({ player, outbound, receive, events, load }) => {
    player.open(VIDEO_ID);
    load();
    equal(player.playbackRate, null);
    equal(player.availablePlaybackRates, null);
    // Cannot set rate before player is ready.
    equal(player.setPlaybackRate(0.75), false);

    receive({ event: 'onReady', id: outbound[0].id, channel: 'widget' });
    equal(outbound.some(c => c.func === 'addEventListener' && c.args?.[0] === 'onPlaybackRateChange'), true);

    receive({
      event: 'initialDelivery',
      id: outbound[0].id,
      channel: 'widget',
      info: {
        videoData: { video_id: VIDEO_ID },
        playbackRate: 1,
        availablePlaybackRates: [2, 0.5, 1, 0.75, 1.5, 0.25, 1.25, 1.75, 'bad', 1],
      },
    });
    equal(player.playbackRate, 1);
    sequence(player.availablePlaybackRates, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);

    // Unsupported rate is rejected; valid rate sends ONLY setPlaybackRate without optimistic mutation or play/pause.
    equal(player.setPlaybackRate(1.1), false);
    const beforeSet = outbound.length;
    equal(player.setPlaybackRate(0.75), true);
    sequence(outbound.slice(beforeSet).map(c => [c.func, c.args]), [['setPlaybackRate', [0.75]]]);
    equal(player.playbackRate, 1);

    // Wrong origin / widget ID onPlaybackRateChange is ignored; matching event confirms rate.
    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id }, PRIVACY_ORIGIN);
    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id + 1 });
    equal(player.playbackRate, 1);
    receive({ event: 'onPlaybackRateChange', info: 0.75, id: outbound[0].id, channel: 'widget' });
    equal(player.playbackRate, 0.75);
    equal(events.at(-1).type, 'playbackRate');
    equal(events.at(-1).playbackRate, 0.75);

    // Ad blocks setPlaybackRate and does not overwrite confirmed content speed or available rates.
    receive({ event: 'infoDelivery', info: { isAdPlaying: true, playbackRate: 2, availablePlaybackRates: [1] } });
    equal(player.isAd, true);
    equal(player.playbackRate, 0.75);
    sequence(player.availablePlaybackRates, [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
    equal(player.setPlaybackRate(1), false);
    receive({ event: 'onPlaybackRateChange', info: 2 });
    equal(player.playbackRate, 0.75);

    // Opening a new video resets playback rate state completely.
    player.open(OTHER_VIDEO_ID);
    equal(player.playbackRate, null);
    equal(player.availablePlaybackRates, null);
  });
});

test('Study: has no video-form and shows "Mở popup Elis để nạp video" when empty', async () => {
  await withFixturePage('/study.html', (study) => {
    const doc = study.document;
    equal(doc.getElementById('video-form'), null);
    equal(doc.getElementById('video-input'), null);
    equal(doc.querySelector('.timing'), null);
    equal(doc.getElementById('mark-hardsubs'), null);
    equal(doc.getElementById('hardsubs-warning'), null);
    equal(doc.querySelector('#player p')?.textContent.trim(), 'Open the Elis 0.2 popup to load a video');
    equal(doc.getElementById('player-status')?.textContent.trim(), 'Open the Elis 0.2 popup to load a video');
    equal(doc.getElementById('player-status')?.classList.contains('warning'), false);
    equal(doc.getElementById('hide-captions'), null);
  }, { width: 1100 });

  await withFixturePage('/study.html?v=%20%20', (study) => {
    equal(study.document.getElementById('player-status')?.textContent.trim(), 'Open the Elis 0.2 popup to load a video');
    equal(study.document.getElementById('player-status')?.classList.contains('warning'), false);
  }, { width: 1100 });

  await withFixturePage('/study.html?v=bad-id', (study) => {
    const status = study.document.getElementById('player-status');
    equal(status?.textContent.startsWith('Open the Elis 0.2 popup to load a video ('), true);
    equal(status?.classList.contains('warning'), true);
    const entries = JSON.parse(study.document.getElementById('log-output').value);
    equal(entries.at(-1)?.type, 'invalid-link');
  }, { width: 1100 });
});

test('Study: manual changes synchronize the URL and live state without navigation', async () => {
  const previousUrl = location.href;
  try {
    await withFrame(async ({ frameCount, receive }) => {
      for (const id of [VIDEO_ID, OTHER_VIDEO_ID]) {
        void openVideo(id, 'popup');
        const query = new URL(location.href).searchParams;
        equal(query.get('v'), id);
        equal(query.get('source'), 'popup');
        equal(getStudyState().videoId, id);
        await nextTask();
        receive({ event: 'onError', info: 100 });
      }
      equal(frameCount(), 2);
      equal(new URL(location.href).pathname, new URL(previousUrl).pathname);
    });
  } finally {
    history.replaceState(null, '', previousUrl);
  }
});

function getStudyState() {
  let result;
  window.studyMessage({ type: 'elis:get-study-state' }, {}, (state) => { result = state; });
  if (!result) throw new Error('Study state was not returned synchronously');
  return result;
}

test('Study: proactively registers on open, visibility/focus, different-video, pagehide and empty startup', async () => {
  const sent = [];
  window.setupM0Study = (study) => {
    study.chrome = { runtime: { sendMessage: async (message) => { sent.push(message); } } };
  };
  try {
    await withFixturePage('/study-fixture.html', async () => {
      await nextTask();
      sequence(sent.map(({ type, videoId }) => [type, videoId]), [['elis:register-study-tab', '']]);
    }, { width: 1100 });

    sent.length = 0;
    await withFixturePage('/study-fixture.html?v=bad-id', async () => {
      await nextTask();
      sequence(sent.map(({ type, videoId }) => [type, videoId]), [['elis:register-study-tab', '']]);
    }, { width: 1100 });
  } finally {
    delete window.setupM0Study;
  }

  const previousUrl = location.href;
  const chrome = window.chrome;
  const now = Date.now;
  const hidden = Object.getOwnPropertyDescriptor(document, 'hidden');
  const runtimeMessages = [];
  let time = 5000;
  Date.now = () => time;
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  window.chrome = {
    ...chrome,
    runtime: {
      ...chrome.runtime,
      sendMessage: async (message) => { runtimeMessages.push(message); },
    },
  };
  try {
    await withFrame(async ({ receive }) => {
      void openVideo(VIDEO_ID, 'popup');
      equal(runtimeMessages.length, 1);
      const pageUrl = location.href;
      sequence(runtimeMessages[0], { type: 'elis:register-study-tab', videoId: VIDEO_ID, pageUrl, lastVisibleAt: 5000 });

      time = 6000;
      document.dispatchEvent(new Event('visibilitychange'));
      equal(runtimeMessages.length, 2);
      sequence(runtimeMessages[1], { type: 'elis:register-study-tab', videoId: VIDEO_ID, pageUrl, lastVisibleAt: 6000 });

      time = 7000;
      window.dispatchEvent(new Event('focus'));
      equal(runtimeMessages.length, 3);
      sequence(runtimeMessages[2], { type: 'elis:register-study-tab', videoId: VIDEO_ID, pageUrl, lastVisibleAt: 7000 });

      await nextTask();
      receive({ event: 'onReady' });
      receive({ event: 'infoDelivery', info: { videoData: { video_id: OTHER_VIDEO_ID } } });
      equal(runtimeMessages.length, 4);
      sequence(runtimeMessages[3], { type: 'elis:register-study-tab', videoId: '', pageUrl, lastVisibleAt: 7000 });

      const persistedHide = new Event('pagehide');
      Object.defineProperty(persistedHide, 'persisted', { value: true });
      window.dispatchEvent(persistedHide);
      equal(runtimeMessages.length, 4);

      const unloadHide = new Event('pagehide');
      Object.defineProperty(unloadHide, 'persisted', { value: false });
      window.dispatchEvent(unloadHide);
      equal(runtimeMessages.length, 5);
      sequence(runtimeMessages[4], { type: 'elis:unregister-study-tab' });

      receive({ event: 'onError', info: 100 });
    });
  } finally {
    Date.now = now;
    if (hidden) Object.defineProperty(document, 'hidden', hidden);
    else delete document.hidden;
    window.chrome = chrome;
    history.replaceState(null, '', previousUrl);
  }
});

test('Study: updates visibility recency on visible events and window focus', () => {
  const now = Date.now;
  const hidden = Object.getOwnPropertyDescriptor(document, 'hidden');
  let time = now();
  const initial = getStudyState().lastVisibleAt;
  if (!document.hidden) equal(initial > 0, true);
  try {
    Date.now = () => time;
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    equal(getStudyState().lastVisibleAt, initial);
    time++;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    equal(getStudyState().lastVisibleAt, time);
    time++;
    window.dispatchEvent(new Event('focus'));
    equal(getStudyState().lastVisibleAt, time);
  } finally {
    Date.now = now;
    if (hidden) Object.defineProperty(document, 'hidden', hidden);
    else delete document.hidden;
  }
});

async function withDnr(updateDynamicRules, callback) {
  const chrome = window.chrome;
  const fakeChrome = { runtime: { id: EXTENSION_ID }, declarativeNetRequest: { updateDynamicRules } };
  try {
    window.chrome = fakeChrome;
    await callback();
  } finally {
    window.chrome = chrome;
  }
}

test('DNR: replaces two fixed rules that only set the extension Referer on its embed subframes', async () => {
  const { ensureEmbedRefererRules } = await import('../src/extension/embed-referer.js');
  const updates = [];
  await withDnr(async (update) => { updates.push(update); }, async () => {
    await ensureEmbedRefererRules();
    await ensureEmbedRefererRules();
  });
  equal(updates.length, 2);
  for (const { addRules, removeRuleIds } of updates) {
    equal(JSON.stringify(removeRuleIds), '[1,2]');
    equal(addRules.length, 2);
    for (const [index, filter] of [
      [0, '|https://www.youtube.com/embed/'],
      [1, '|https://www.youtube-nocookie.com/embed/'],
    ]) {
      const rule = addRules[index];
      equal(rule.id, index + 1);
      equal(rule.condition.urlFilter, filter);
      equal(rule.condition.isUrlFilterCaseSensitive, true);
      equal(JSON.stringify(rule.condition.resourceTypes), '["sub_frame"]');
      equal(JSON.stringify(rule.condition.initiatorDomains), JSON.stringify([EXTENSION_ID]));
      equal(rule.action.type, 'modifyHeaders');
      equal(rule.action.responseHeaders, undefined);
      equal(rule.action.requestHeaders.length, 1);
      const [header] = rule.action.requestHeaders;
      equal(header.header, 'Referer');
      equal(header.operation, 'set');
      equal(header.value, `https://${EXTENSION_ID}.chromiumapp.org/`);
    }
  }
});

test('DNR: concurrent requests share one update and both report registration', async () => {
  const { ensureEmbedRefererRules } = await import('../src/extension/embed-referer.js');
  let register;
  const pending = new Promise((resolve) => { register = resolve; });
  let updates = 0;
  await withDnr(() => { updates++; return pending; }, async () => {
    const first = ensureEmbedRefererRules();
    const second = ensureEmbedRefererRules();
    register();
    const results = await Promise.all([first, second]);
    equal(updates, 1);
    for (const result of results) equal(result?.status, 'registered');
  });
});

test('Study: waits for DNR registration before creating the iframe', () => {
  return withFrame(async ({ frame, frameCount, receive }) => {
    let register;
    const pending = new Promise((resolve) => { register = resolve; });
    let updates = 0;
    await withDnr(() => { updates++; return pending; }, async () => {
      void openVideo(VIDEO_ID, 'popup');
      await nextTask();
      equal(frameCount(), 0);
      equal(updates, 1);
      register();
      await nextTask();
      equal(frameCount(), 1);
      equal(new URL(frame.src).pathname, `/embed/${VIDEO_ID}`);
      receive({ event: 'onError', info: 100 });
    });
  });
});

test('Study: opens only the latest video when DNR registration is pending', () => {
  return withFrame(async ({ frame, frameCount, receive }) => {
    let register;
    const pending = new Promise((resolve) => { register = resolve; });
    const nextVideoId = 'dQw4w9WgXcQ';
    await withDnr(() => pending, async () => {
      void openVideo(VIDEO_ID, 'popup');
      void openVideo(nextVideoId, 'popup');
      equal(frameCount(), 0);
      register();
      await nextTask();
      equal(frameCount(), 1);
      equal(new URL(frame.src).pathname, `/embed/${nextVideoId}`);
      receive({ event: 'onError', info: 100 });
    });
  });
});

test('Study: diagnoses a rejected DNR update, opens the player, and retries on the next open', () => {
  return withFrame(async ({ frameCount, receive }) => {
    const warning = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args.map(String).join(' '));
    let updates = 0;
    try {
      await withDnr(async () => {
        if (++updates === 1) throw new Error('test DNR failure');
      }, async () => {
        void openVideo(VIDEO_ID, 'popup');
        await nextTask();
        equal(warnings.some((message) => message.includes('Referer') && message.includes('test DNR failure')), true);
        equal(frameCount(), 1);
        const [dnr, opened] = studyLog().slice(-2);
        equal(dnr.type, 'dnr-status');
        equal(dnr.status, 'failed');
        equal(dnr.error, 'test DNR failure');
        equal(opened.type, 'open');
        receive({ event: 'onError', info: 153 });
        equal(studyLog().at(-1).code, 153);
        void openVideo(VIDEO_ID, 'popup');
        await nextTask();
        equal(updates, 2);
        equal(frameCount(), 2);
        equal(studyLog().at(-2).status, 'registered');
        receive({ event: 'onError', info: 100 });
      });
    } finally {
      console.warn = warning;
    }
  });
});

function withStudyPlayer(callback, { ready = true } = {}) {
  return withFrame(async ({ outbound, receive }) => {
    void openVideo(VIDEO_ID, 'popup');
    // Yield to the asynchronous open, including when the Chrome API is absent.
    await nextTask();
    if (ready) receive({ event: 'onReady' });
    try {
      callback({ outbound, receive });
    } finally {
      receive({ event: 'onError', info: 100 });
    }
  });
}

function studyLog() {
  return JSON.parse(document.getElementById('log-output').value);
}

test('Study: uses YouTube CC without a second button when playback is ready', () => {
  return withStudyPlayer(({ outbound, receive }) => {
    equal(document.getElementById('hide-captions'), null);
    equal(document.getElementById('captions-status'), null);
    receive({ event: 'infoDelivery', info: { currentTime: 50, playerState: 1 } });
    const sent = outbound.length;
    receive({ event: 'infoDelivery', info: { currentTime: 56, playerState: 1 } });
    receive({ event: 'infoDelivery', info: { currentTime: 72, playerState: 1 } });
    equal(outbound.slice(sent).some(({ func }) => ['pauseVideo', 'seekTo'].includes(func)), false);
    equal(document.getElementById('position').textContent, formatTime(72000));
    equal(document.getElementById('transport-state').textContent, 'Playing');
  });
});

test('Study: replies with an empty video ID after YouTube switches videos', () => {
  return withStudyPlayer(({ receive }) => {
    equal(getStudyState().videoId, VIDEO_ID);
    receive({ event: 'infoDelivery', info: { videoData: { video_id: OTHER_VIDEO_ID } } });
    equal(studyLog().at(-1).type, 'different-video');
    equal(getStudyState().videoId, '');
    equal(new URL(location.href).searchParams.get('v'), VIDEO_ID);
  });
});

test('Study: handshake timeout preserves the manual 153 hint and stays separate from T05', async () => {
  const setInterval = window.setInterval;
  const clearInterval = window.clearInterval;
  const now = performance.now;
  let listen;
  let elapsedMs = 0;
  window.setInterval = (callback) => { listen = callback; return 1; };
  window.clearInterval = () => {};
  performance.now = () => elapsedMs;
  try {
    await withStudyPlayer(({ receive }) => {
      elapsedMs = 15000;
      listen();
      const timeout = studyLog().at(-1);
      equal(timeout.reason, 'handshake-timeout');
      equal(timeout.code, null);
      equal(timeout.kind, 'unknown');
      const message = document.getElementById('player-error').textContent;
      for (const hint of ['153', 'Referer', 'Referer integration error', 'error 153']) {
        equal(message.includes(hint), true);
      }
      receive({ event: 'onError', info: 101 });
      equal(studyLog().at(-1).kind, 'embed-blocked');
      equal(studyLog().at(-1).code, 101);
    }, { ready: false });
  } finally {
    performance.now = now;
    window.clearInterval = clearInterval;
    window.setInterval = setInterval;
  }
});
