/**
 * Storage utility — wraps chrome.storage.local operations
 * Key format: highlights_{md5-like hash of URL} → array of highlight objects
 */

const HighlightStorage = (() => {
  // Simple hash function for URLs
  function hashURL(url) {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      const char = url.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0; // Convert to 32-bit integer
    }
    return 'highlights_' + Math.abs(hash).toString(36);
  }

  // Generate a UUID v4
  function generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  // Get all highlights for a specific URL
  async function getByURL(url) {
    const key = hashURL(url);
    const result = await chrome.storage.local.get(key);
    return result[key] || [];
  }

  // Save a new highlight
  async function save(highlightData) {
    const url = highlightData.url;
    const key = hashURL(url);
    const highlights = await getByURL(url);

    const record = {
      id: generateId(),
      url: url,
      pageTitle: highlightData.pageTitle || document.title,
      text: highlightData.text,
      color: highlightData.color || 'yellow',
      note: '',
      createdAt: new Date().toISOString(),
      xpath: highlightData.xpath,
      startOffset: highlightData.startOffset,
      endOffset: highlightData.endOffset,
      endXPath: highlightData.endXPath
    };

    highlights.push(record);
    await chrome.storage.local.set({ [key]: highlights });

    // Also maintain an index of all URLs for dashboard
    await _addToIndex(url, highlightData.pageTitle || document.title);

    return record;
  }

  // Remove a highlight by ID
  async function remove(url, highlightId) {
    const key = hashURL(url);
    let highlights = await getByURL(url);
    highlights = highlights.filter(h => h.id !== highlightId);

    if (highlights.length === 0) {
      await chrome.storage.local.remove(key);
      await _removeFromIndex(url);
    } else {
      await chrome.storage.local.set({ [key]: highlights });
    }
  }

  // Get all highlights across all URLs (for dashboard)
  async function getAll() {
    const index = await _getIndex();
    const allHighlights = [];

    for (const entry of index) {
      const highlights = await getByURL(entry.url);
      allHighlights.push(...highlights);
    }

    return allHighlights;
  }

  // Get the URL index
  async function _getIndex() {
    const result = await chrome.storage.local.get('_highlights_index');
    return result['_highlights_index'] || [];
  }

  // Add a URL to the index
  async function _addToIndex(url, title) {
    const index = await _getIndex();
    if (!index.find(e => e.url === url)) {
      index.push({ url, title });
      await chrome.storage.local.set({ '_highlights_index': index });
    }
  }

  // Remove a URL from the index
  async function _removeFromIndex(url) {
    let index = await _getIndex();
    index = index.filter(e => e.url !== url);
    await chrome.storage.local.set({ '_highlights_index': index });
  }

  // Export all data as JSON
  async function exportJSON() {
    const allHighlights = await getAll();
    return JSON.stringify(allHighlights, null, 2);
  }

  // Export all data as Markdown
  async function exportMarkdown() {
    const allHighlights = await getAll();
    const grouped = {};

    for (const h of allHighlights) {
      if (!grouped[h.url]) {
        grouped[h.url] = { title: h.pageTitle, highlights: [] };
      }
      grouped[h.url].highlights.push(h);
    }

    let md = '# Web Highlights Export\n\n';
    for (const [url, group] of Object.entries(grouped)) {
      md += `## ${group.title}\n`;
      md += `> ${url}\n\n`;
      for (const h of group.highlights) {
        const date = new Date(h.createdAt).toLocaleString();
        md += `- **[${h.color}]** ${h.text} _(${date})_\n`;
        if (h.note) {
          md += `  - Note: ${h.note}\n`;
        }
      }
      md += '\n';
    }

    return md;
  }

  return {
    hashURL,
    generateId,
    getByURL,
    save,
    remove,
    getAll,
    exportJSON,
    exportMarkdown
  };
})();
