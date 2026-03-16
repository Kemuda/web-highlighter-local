/**
 * Background service worker (MV3)
 * Handles extension lifecycle and message passing
 */

// Open dashboard when extension icon is clicked (if no popup)
chrome.runtime.onInstalled.addListener(() => {
  console.log('[WHL] Web Highlighter Local installed');
});

// Listen for messages from content scripts or popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'open-dashboard') {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/dashboard.html') });
  }

  if (message.type === 'get-highlight-count') {
    // Get highlights for the requesting tab's URL
    const url = message.url;
    const key = 'highlights_' + hashURL(url);
    chrome.storage.local.get(key, result => {
      const highlights = result[key] || [];
      sendResponse({ count: highlights.length });
    });
    return true; // Keep message channel open for async response
  }
});

function hashURL(url) {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    const char = url.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}
