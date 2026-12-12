/**
 * Global Table Drag-to-Scroll (Swipe) Utility
 *
 * Enables horizontal mouse drag-to-scroll on any .overflow-x-auto container with a table:
 * - Holding the RIGHT mouse button (or LEFT mouse button on non-interactive areas)
 *   and dragging Left to Right / Right to Left scrolls the table horizontally.
 * - Suppresses browser contextmenu if the right mouse button was dragged.
 * - Disables text selection across all tables during dragging to prevent unwanted highlighting.
 */

export function initGlobalTableDragScroll() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  let activeContainer = null;
  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let hasDragged = false;
  let draggedButton = null;

  const onMouseDown = (e) => {
    // Only handle right click (2) or left click (0)
    if (e.button !== 2 && e.button !== 0) return;

    // Check if clicked inside a scrollable table container
    const container = e.target.closest('.overflow-x-auto, [data-drag-scroll="true"], .table-responsive');
    if (!container) return;

    // Ensure it contains a table or has scrollable width
    const hasTable = container.querySelector('table');
    if (!hasTable && container.scrollWidth <= container.clientWidth) return;

    // If left click, don't drag if clicking interactive elements (buttons, links, inputs, selects, etc.)
    if (
      e.button === 0 &&
      e.target.closest('button, a, input, select, textarea, [role="button"], label, [contenteditable="true"]')
    ) {
      return;
    }

    activeContainer = container;
    isDown = true;
    hasDragged = false;
    draggedButton = e.button;
    startX = e.clientX;
    scrollLeft = container.scrollLeft;

    // Set cursor feedback
    document.body.style.cursor = 'grabbing';
    container.style.cursor = 'grabbing';

    window.addEventListener('mousemove', onMouseMove, { passive: false });
    window.addEventListener('mouseup', onMouseUp);
  };

  const onMouseMove = (e) => {
    if (!isDown || !activeContainer) return;

    const dx = e.clientX - startX;
    if (Math.abs(dx) > 3) {
      hasDragged = true;
    }

    // Scroll container
    activeContainer.scrollLeft = scrollLeft - dx;
  };

  const onMouseUp = () => {
    if (activeContainer) {
      activeContainer.style.cursor = '';
    }
    document.body.style.cursor = '';
    isDown = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };

  const onContextMenu = (e) => {
    // If the user dragged with the right mouse button, prevent the context menu
    if (hasDragged && draggedButton === 2) {
      e.preventDefault();
      hasDragged = false;
    }
  };

  const onDragStart = (e) => {
    // Prevent native drag of links, images, or text inside table containers
    if (e.target.closest('.overflow-x-auto, [data-drag-scroll="true"], .table-responsive')) {
      e.preventDefault();
    }
  };

  document.addEventListener('mousedown', onMouseDown, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('dragstart', onDragStart, true);

  return () => {
    document.removeEventListener('mousedown', onMouseDown, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('dragstart', onDragStart, true);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };
}
