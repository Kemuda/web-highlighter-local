/**
 * Highlight Engine — core logic for creating and restoring highlights
 * Uses Range API + XPath for serialization/deserialization
 */

const HighlightEngine = (() => {
  const HIGHLIGHT_CLASS = 'whl-highlight';
  const HIGHLIGHT_ATTR = 'data-whl-id';

  /**
   * Get XPath for a text node
   */
  function getXPath(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const parent = node.parentNode;
      const siblings = Array.from(parent.childNodes).filter(n => n.nodeType === Node.TEXT_NODE);
      const textIndex = siblings.indexOf(node) + 1;
      return getXPath(parent) + '/text()[' + textIndex + ']';
    }

    if (node === document.body) return '/html/body';
    if (node === document.documentElement) return '/html';

    const parent = node.parentNode;
    if (!parent) return '';

    const siblings = Array.from(parent.children).filter(n => n.tagName === node.tagName);
    const index = siblings.indexOf(node) + 1;
    const tagName = node.tagName.toLowerCase();

    return getXPath(parent) + '/' + tagName + '[' + index + ']';
  }

  /**
   * Resolve an XPath to a node
   */
  function resolveXPath(xpath) {
    try {
      const result = document.evaluate(
        xpath, document, null,
        XPathResult.FIRST_ORDERED_NODE_TYPE, null
      );
      return result.singleNodeValue;
    } catch (e) {
      return null;
    }
  }

  /**
   * Serialize the current selection into storable data
   */
  function serializeSelection(selection) {
    if (!selection || selection.rangeCount === 0) return null;

    const range = selection.getRangeAt(0);
    const text = range.toString().trim();
    if (!text) return null;

    // Get the text node boundaries
    let startContainer = range.startContainer;
    let endContainer = range.endContainer;
    let startOffset = range.startOffset;
    let endOffset = range.endOffset;

    // Ensure we're working with text nodes.
    // If the container is an element, range.offset is a child-node index, NOT a
    // character offset — so we must reset the offset after switching to a text node.
    if (startContainer.nodeType !== Node.TEXT_NODE) {
      startContainer = getFirstTextNode(startContainer);
      if (!startContainer) return null;
      startOffset = 0;
    }
    if (endContainer.nodeType !== Node.TEXT_NODE) {
      endContainer = getLastTextNode(endContainer);
      if (!endContainer) return null;
      endOffset = endContainer.textContent.length;
    }

    return {
      text: text,
      xpath: getXPath(startContainer),
      startOffset: startOffset,
      endOffset: endOffset,
      endXPath: getXPath(endContainer)
    };
  }

  function getFirstTextNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return node;
    for (const child of node.childNodes) {
      const result = getFirstTextNode(child);
      if (result) return result;
    }
    return null;
  }

  function getLastTextNode(node) {
    if (node.nodeType === Node.TEXT_NODE) return node;
    for (let i = node.childNodes.length - 1; i >= 0; i--) {
      const result = getLastTextNode(node.childNodes[i]);
      if (result) return result;
    }
    return null;
  }

  /**
   * Apply a highlight to the current page (wrap text in <mark>)
   */
  function applyHighlight(serializedData, color, highlightId) {
    const startNode = resolveXPath(serializedData.xpath);
    if (!startNode) return false;

    const endXPath = serializedData.endXPath || serializedData.xpath;
    const endNode = resolveXPath(endXPath);
    if (!endNode) return false;

    try {
      const range = document.createRange();
      range.setStart(startNode, serializedData.startOffset);
      range.setEnd(endNode, serializedData.endOffset);

      // Handle the case where the range spans multiple nodes
      wrapRange(range, color, highlightId);
      return true;
    } catch (e) {
      console.warn('[WHL] Failed to apply highlight:', e);
      return false;
    }
  }

  /**
   * Wrap a range with <mark> elements, handling text nodes that span elements
   */
  function wrapRange(range, color, highlightId) {
    // For simple single-node selections
    if (range.startContainer === range.endContainer &&
        range.startContainer.nodeType === Node.TEXT_NODE) {
      const mark = createMark(color, highlightId);
      range.surroundContents(mark);
      return;
    }

    // For multi-node selections, collect all text nodes in the range
    const textNodes = getTextNodesInRange(range);

    for (let i = 0; i < textNodes.length; i++) {
      const textNode = textNodes[i];
      let startOffset = 0;
      let endOffset = textNode.textContent.length;

      if (textNode === range.startContainer) {
        startOffset = range.startOffset;
      }
      if (textNode === range.endContainer) {
        endOffset = range.endOffset;
      }

      // Skip empty text
      if (startOffset >= endOffset) continue;
      const text = textNode.textContent.substring(startOffset, endOffset).trim();
      if (!text) continue;

      const nodeRange = document.createRange();
      nodeRange.setStart(textNode, startOffset);
      nodeRange.setEnd(textNode, endOffset);

      const mark = createMark(color, highlightId);
      nodeRange.surroundContents(mark);
    }
  }

  /**
   * Get all text nodes within a range
   */
  function getTextNodesInRange(range) {
    const textNodes = [];
    const walker = document.createTreeWalker(
      range.commonAncestorContainer,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: node => {
          const nodeRange = document.createRange();
          nodeRange.selectNodeContents(node);
          // Reject if node ends before range starts, or starts after range ends
          if (nodeRange.compareBoundaryPoints(Range.END_TO_START, range) <= 0 ||
              nodeRange.compareBoundaryPoints(Range.START_TO_END, range) >= 0) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let node;
    while (node = walker.nextNode()) {
      textNodes.push(node);
    }
    return textNodes;
  }

  /**
   * Create a <mark> element for highlighting
   */
  function createMark(color, highlightId) {
    const mark = document.createElement('mark');
    mark.className = HIGHLIGHT_CLASS + ' whl-' + color;
    mark.setAttribute(HIGHLIGHT_ATTR, highlightId);
    return mark;
  }

  /**
   * Remove a highlight from the page by ID
   */
  function removeHighlight(highlightId) {
    const marks = document.querySelectorAll(`[${HIGHLIGHT_ATTR}="${highlightId}"]`);
    marks.forEach(mark => {
      const parent = mark.parentNode;
      while (mark.firstChild) {
        parent.insertBefore(mark.firstChild, mark);
      }
      parent.removeChild(mark);
      parent.normalize(); // Merge adjacent text nodes
    });
  }

  /**
   * Restore all highlights for the current page
   */
  async function restoreHighlights() {
    const url = window.location.href;
    const highlights = await HighlightStorage.getByURL(url);

    let restored = 0;
    for (const h of highlights) {
      const success = applyHighlight({
        xpath: h.xpath,
        startOffset: h.startOffset,
        endOffset: h.endOffset,
        endXPath: h.endXPath
      }, h.color, h.id);
      if (success) restored++;
    }

    if (highlights.length > 0) {
      console.log(`[WHL] Restored ${restored}/${highlights.length} highlights`);
    }
  }

  return {
    HIGHLIGHT_CLASS,
    HIGHLIGHT_ATTR,
    getXPath,
    serializeSelection,
    applyHighlight,
    removeHighlight,
    restoreHighlights
  };
})();
