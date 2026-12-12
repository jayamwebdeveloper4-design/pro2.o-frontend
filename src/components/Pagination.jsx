import React from "react";
import Icon from "./Icon";

/**
 * Reusable Pagination Component
 *
 * @param {number} currentPage - The current active page (1-based index)
 * @param {number} totalPages - Total number of pages
 * @param {number} [totalItems] - Total count of items/records across all pages
 * @param {number} [pageSize=20] - Number of items displayed per page
 * @param {function} onPageChange - Callback invoked when a page is selected: (page: number) => void
 * @param {string} [itemLabel="items"] - Plural label for items (e.g. "projects", "employees", "records")
 * @param {boolean} [isLoading=false] - Whether data is currently loading (disables buttons)
 * @param {boolean} [showInfo=true] - Whether to show the "Showing X to Y of Z" text
 * @param {number} [maxVisiblePages=5] - Maximum number of numeric page buttons to display
 * @param {string} [className=""] - Additional class names for outer container
 */
const Pagination = ({
  currentPage = 1,
  totalPages = 1,
  totalItems,
  pageSize = 20,
  onPageChange,
  itemLabel = "items",
  isLoading = false,
  showInfo = true,
  maxVisiblePages = 5,
  className = "",
}) => {
  const safeCurrentPage = Math.max(1, Math.min(currentPage || 1, Math.max(1, totalPages || 1)));
  const safeTotalPages = Math.max(1, totalPages || 1);

  const startItem = totalItems !== undefined
    ? totalItems === 0
      ? 0
      : (safeCurrentPage - 1) * pageSize + 1
    : (safeCurrentPage - 1) * pageSize + 1;

  const endItem = totalItems !== undefined
    ? Math.min(safeCurrentPage * pageSize, totalItems)
    : safeCurrentPage * pageSize;

  const handlePageClick = (page) => {
    if (page === safeCurrentPage || page < 1 || page > safeTotalPages || isLoading) return;
    if (typeof onPageChange === "function") {
      onPageChange(page);
    }
  };

  // Build pagination number range with ellipsis
  const getPageNumbers = () => {
    const pages = [];
    let start = Math.max(1, safeCurrentPage - Math.floor(maxVisiblePages / 2));
    let end = Math.min(safeTotalPages, start + maxVisiblePages - 1);

    if (end - start < maxVisiblePages - 1) {
      start = Math.max(1, end - maxVisiblePages + 1);
    }

    if (start > 1) {
      pages.push(1);
      if (start > 2) {
        pages.push("dots-start");
      }
    }

    for (let p = start; p <= end; p++) {
      pages.push(p);
    }

    if (end < safeTotalPages) {
      if (end < safeTotalPages - 1) {
        pages.push("dots-end");
      }
      pages.push(safeTotalPages);
    }

    return pages;
  };

  // If there are no items and only 1 page, don't show controls, but optionally show info if totalItems is 0
  if (safeTotalPages <= 1 && (totalItems === 0 || totalItems === undefined)) {
    if (!showInfo || totalItems === undefined) return null;
  }

  return (
    <div
      className={`px-6 py-4 bg-surface-container/20 border-t border-outline-variant/20 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-on-surface-variant ${className}`}
    >
      {/* Item Summary Info */}
      {showInfo && (
        <div>
          {totalItems !== undefined ? (
            <>
              Showing <span className="font-bold text-on-surface">{startItem}</span> to{" "}
              <span className="font-bold text-on-surface">{endItem}</span> of{" "}
              <span className="font-bold text-on-surface">{totalItems}</span> {itemLabel}
            </>
          ) : (
            <>
              Page <span className="font-bold text-on-surface">{safeCurrentPage}</span> of{" "}
              <span className="font-bold text-on-surface">{safeTotalPages}</span>
            </>
          )}
        </div>
      )}

      {/* Pagination Controls */}
      {safeTotalPages > 1 && (
        <div className="flex items-center gap-1.5 ml-auto sm:ml-0">
          {/* Previous Page Button */}
          <button
            type="button"
            disabled={safeCurrentPage <= 1 || isLoading}
            onClick={() => handlePageClick(safeCurrentPage - 1)}
            className="px-3 py-1.5 rounded-lg border border-outline-variant/30 hover:bg-surface-container text-on-surface disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-semibold transition-colors cursor-pointer select-none"
            title="Previous Page"
            aria-label="Previous Page"
          >
            <Icon name="chevron_left" size={16} />
            <span>Previous</span>
          </button>

          {/* Page Numbers */}
          <div className="flex items-center gap-1">
            {getPageNumbers().map((item, index) => {
              if (item === "dots-start" || item === "dots-end") {
                return (
                  <span
                    key={`dots-${index}`}
                    className="px-1 text-on-surface-variant/50 select-none"
                  >
                    ...
                  </span>
                );
              }

              const isCurrent = item === safeCurrentPage;
              return (
                <button
                  key={item}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handlePageClick(item)}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer select-none ${
                    isCurrent
                      ? "bg-primary text-white shadow-sm"
                      : "hover:bg-surface-container text-on-surface border border-outline-variant/20"
                  }`}
                  aria-label={`Go to page ${item}`}
                  aria-current={isCurrent ? "page" : undefined}
                >
                  {item}
                </button>
              );
            })}
          </div>

          {/* Next Page Button */}
          <button
            type="button"
            disabled={safeCurrentPage >= safeTotalPages || isLoading}
            onClick={() => handlePageClick(safeCurrentPage + 1)}
            className="px-3 py-1.5 rounded-lg border border-outline-variant/30 hover:bg-surface-container text-on-surface disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 font-semibold transition-colors cursor-pointer select-none"
            title="Next Page"
            aria-label="Next Page"
          >
            <span>Next</span>
            <Icon name="chevron_right" size={16} />
          </button>
        </div>
      )}
    </div>
  );
};

export default Pagination;
