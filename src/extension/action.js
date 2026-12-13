// @ts-check

import { registerGeminiPermissionRevocation } from '../ai/gemini.js';
import { ensureEmbedRefererRules } from './embed-referer.js';
import { isVideoId } from '../video/url.js';
import { forgetStudyTab, isStudyUrl, openOrReuseStudyTab, registerStudyTab } from './study-tabs.js';

chrome.runtime.onInstalled.addListener(ensureEmbedRefererRules);
chrome.runtime.onStartup.addListener(ensureEmbedRefererRules);
registerGeminiPermissionRevocation(chrome);
chrome.tabs?.onRemoved?.addListener((tabId) => {
  void forgetStudyTab(tabId);
});
chrome.tabs?.onUpdated?.addListener((tabId, changeInfo) => {
  if (changeInfo.url && !isStudyUrl(changeInfo.url)) {
    void forgetStudyTab(tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'elis:open-study') {
    void openOrReuseStudyTab(message.rawInput).then(sendResponse);
    return true;
  }
  const tabId = sender.tab?.id;
  const { documentId, url } = sender;
  if (typeof tabId !== 'number' || typeof documentId !== 'string' || !url || !isStudyUrl(url)
    || (sender.frameId !== undefined && sender.frameId !== 0)) return;
  if (message?.type === 'elis:register-study-tab' && (message.videoId === '' || isVideoId(message.videoId))) {
    // Chromium can keep the original document URL in sender.url after replaceState.
    const pageUrl = message.pageUrl ?? url;
    if (!isStudyUrl(pageUrl)) return;
    const pageVideoId = new URL(pageUrl).searchParams.get('v');
    if (message.videoId && message.videoId !== pageVideoId) return;
    void registerStudyTab(tabId, {
      videoId: message.videoId,
      lastVisibleAt: message.lastVisibleAt,
      documentId,
    }, pageVideoId);
  }
  if (message?.type === 'elis:unregister-study-tab') {
    void forgetStudyTab(tabId, documentId);
  }
});
