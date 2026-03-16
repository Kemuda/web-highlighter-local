/**
 * Content script — injected into every page
 * Handles: selection menu, highlight creation, highlight deletion, restore on load
 */

(() => {
  const COLORS = ['yellow', 'green', 'blue', 'pink'];
  let currentMenu = null;

  // --- Selection Menu ---

  function showSelectionMenu(x, y) {
    removeMenu();

    const menu = document.createElement('div');
    menu.className = 'whl-menu';

    COLORS.forEach(color => {
      const btn = document.createElement('button');
      btn.className = `whl-menu-btn whl-btn-${color}`;
      btn.title = color;
      btn.addEventListener('mousedown', e => {
        e.preventDefault();
        e.stopPropagation();
        highlightSelection(color);
      });
      menu.appendChild(btn);
    });

    document.body.appendChild(menu);
    currentMenu = menu;

    // Position the menu above the selection
    const menuRect = menu.getBoundingClientRect();
    let left = x - menuRect.width / 2;
    let top = y - menuRect.height - 8;

    // Keep within viewport
    left = Math.max(4, Math.min(left, window.innerWidth - menuRect.width - 4));
    if (top < 4) top = y + 20; // Below if no room above

    menu.style.left = (left + window.scrollX) + 'px';
    menu.style.top = (top + window.scrollY) + 'px';
  }

  function removeMenu() {
    if (currentMenu) {
      currentMenu.remove();
      currentMenu = null;
    }
    // Also remove any delete menus
    document.querySelectorAll('.whl-delete-menu').forEach(m => m.remove());
  }

  // --- Highlight Creation ---

  async function highlightSelection(color) {
    const selection = window.getSelection();
    const serialized = HighlightEngine.serializeSelection(selection);

    if (!serialized) {
      removeMenu();
      return;
    }

    // Save to storage
    const record = await HighlightStorage.save({
      url: window.location.href,
      pageTitle: document.title,
      text: serialized.text,
      color: color,
      xpath: serialized.xpath,
      startOffset: serialized.startOffset,
      endOffset: serialized.endOffset,
      endXPath: serialized.endXPath
    });

    // Apply visual highlight
    HighlightEngine.applyHighlight(serialized, color, record.id);

    // Clear selection and menu
    selection.removeAllRanges();
    removeMenu();
  }

  // --- Highlight Deletion (click on existing highlight) ---

  function showDeleteMenu(mark, x, y) {
    removeMenu();

    const highlightId = mark.getAttribute(HighlightEngine.HIGHLIGHT_ATTR);
    if (!highlightId) return;

    const menu = document.createElement('div');
    menu.className = 'whl-delete-menu';

    const btn = document.createElement('button');
    btn.className = 'whl-delete-btn';
    btn.textContent = '\u2715 Remove highlight';
    btn.addEventListener('click', async e => {
      e.preventDefault();
      e.stopPropagation();

      // Remove from storage
      await HighlightStorage.remove(window.location.href, highlightId);
      // Remove from DOM
      HighlightEngine.removeHighlight(highlightId);
      removeMenu();
    });

    menu.appendChild(btn);
    document.body.appendChild(menu);
    currentMenu = menu;

    // Position
    menu.style.left = (x + window.scrollX) + 'px';
    menu.style.top = (y + window.scrollY + 8) + 'px';
  }

  // --- Event Listeners ---

  document.addEventListener('mouseup', e => {
    // Ignore clicks on our own menus
    if (e.target.closest('.whl-menu') || e.target.closest('.whl-delete-menu')) return;

    // Check if clicked on an existing highlight
    const mark = e.target.closest('.' + HighlightEngine.HIGHLIGHT_CLASS);
    if (mark && window.getSelection().toString().trim() === '') {
      showDeleteMenu(mark, e.clientX, e.clientY);
      return;
    }

    // Check for text selection
    const selection = window.getSelection();
    const text = selection.toString().trim();

    if (text.length > 0) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      showSelectionMenu(rect.left + rect.width / 2, rect.top);
    } else {
      removeMenu();
    }
  });

  // Close menu on scroll or click elsewhere
  document.addEventListener('mousedown', e => {
    if (!e.target.closest('.whl-menu') && !e.target.closest('.whl-delete-menu')) {
      removeMenu();
    }
  });

  // --- Restore highlights on page load ---
  HighlightEngine.restoreHighlights();
})();
