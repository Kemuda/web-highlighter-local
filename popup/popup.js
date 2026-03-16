/**
 * Popup script — shows current page highlight count, links to dashboard
 */

document.addEventListener('DOMContentLoaded', async () => {
  const countEl = document.getElementById('count');

  // Get the active tab URL
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (tab && tab.url) {
    // Ask service worker for highlight count
    chrome.runtime.sendMessage(
      { type: 'get-highlight-count', url: tab.url },
      response => {
        if (response && typeof response.count === 'number') {
          countEl.textContent = response.count === 0
            ? 'No highlights on this page'
            : `${response.count} highlight${response.count > 1 ? 's' : ''} on this page`;
        } else {
          countEl.textContent = 'No highlights on this page';
        }
      }
    );
  } else {
    countEl.textContent = 'Cannot access this page';
  }

  // Dashboard button
  document.getElementById('dashboard-btn').addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'open-dashboard' });
    window.close();
  });
});
