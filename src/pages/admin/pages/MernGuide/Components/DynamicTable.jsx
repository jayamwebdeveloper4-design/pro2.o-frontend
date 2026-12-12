import React, { useState, useEffect, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import Icon from "../../../../../components/Icon";

// Helper functions for column objects or strings
export const getColName = (col) =>
  typeof col === "object" && col !== null ? col.name : String(col);

export const getColType = (col) => {
  if (typeof col === "object" && col !== null && col.type) return col.type;
  return String(getColName(col)).toLowerCase().includes("status") ? "select" : "text";
};

export const getColOptions = (col) => {
  if (typeof col === "object" && col !== null && Array.isArray(col.options) && col.options.length > 0) {
    return col.options;
  }
  return getColType(col) === "select" ? ["Active", "Inactive"] : [];
};

// Preset options for quick selection
const PRESET_OPTIONS = [
  { label: "Active / Inactive", options: ["Active", "Inactive"] },
  { label: "Complete / Incomplete", options: ["Complete", "Incomplete"] },
  { label: "Pending / In Progress / Done", options: ["Pending", "In Progress", "Done"] },
  { label: "High / Medium / Low", options: ["High", "Medium", "Low"] },
];

// Determine badge color styling based on value text
export const getBadgeColorClass = (val) => {
  const lower = String(val || "").toLowerCase().trim();

  // Emerald / Green group (Complete, Active, Success, etc.)
  if (["active", "complete", "completed", "done", "success", "approved", "yes", "passed"].includes(lower)) {
    return "bg-emerald-500/10 text-emerald-700 border-emerald-500/20";
  }

  // Rose / Red group (Incomplete, Inactive, Failed, etc.)
  if (["inactive", "incomplete", "failed", "rejected", "blocked", "no", "cancelled", "error"].includes(lower)) {
    return "bg-rose-500/10 text-rose-700 border-rose-500/20";
  }

  // Amber / Yellow group (Pending, In Progress, etc.)
  if (["pending", "in progress", "progress", "review", "in review", "processing", "waiting", "hold", "medium"].includes(lower)) {
    return "bg-amber-500/10 text-amber-700 border-amber-500/20";
  }

  // Sky / Blue group (Info, Open, High, etc.)
  if (["info", "open", "new", "draft", "testing", "high", "primary"].includes(lower)) {
    return "bg-sky-500/10 text-sky-700 border-sky-500/20";
  }

  // Default violet / neutral badge
  return "bg-primary/10 text-primary border-primary/20";
};

const DynamicTable = ({
  columns = [],
  rows = [],
  isAdmin = true,
  isLoading = false,
  onAddRow,
  onEditRow,
  onDeleteRow,
  onAddColumn,
  onEditColumn,
  onDeleteColumn,
  onMoveColumn,
  onImportExcel,
  onCopy,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [sortColumn, setSortColumn] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc"); // "asc" | "desc"
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // Column management modal
  const [isColumnModalOpen, setIsColumnModalOpen] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColType, setNewColType] = useState("text"); // "text" | "select"
  const [newColOptions, setNewColOptions] = useState(["Complete", "Incomplete"]);
  const [customOptionInput, setCustomOptionInput] = useState("");

  // Edit Column Modal State
  const [editingColIndex, setEditingColIndex] = useState(null);
  const [editColName, setEditColName] = useState("");
  const [editColType, setEditColType] = useState("text");
  const [editColOptions, setEditColOptions] = useState([]);
  const [editOptionInput, setEditOptionInput] = useState("");

  // Excel Import State
  const fileInputRef = useRef(null);
  const [importPreviewData, setImportPreviewData] = useState(null); // { fileName, sheetName, columns, rows }
  const [importMode, setImportMode] = useState("replace"); // "replace" | "append"
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  // Filter rows based on search across all column values
  const filteredRows = useMemo(() => {
    if (!searchTerm.trim()) return rows;
    const term = searchTerm.toLowerCase().trim();

    return rows.filter((row) => {
      return columns.some((col) => {
        const colName = getColName(col);
        const val = row[colName];
        if (val === undefined || val === null) return false;
        return String(val).toLowerCase().includes(term);
      });
    });
  }, [rows, columns, searchTerm]);

  // Sort rows
  const sortedRows = useMemo(() => {
    if (!sortColumn) return filteredRows;

    const list = [...filteredRows];
    list.sort((a, b) => {
      const valA = a[sortColumn] ?? "";
      const valB = b[sortColumn] ?? "";

      const numA = Number(valA);
      const numB = Number(valB);

      if (!isNaN(numA) && !isNaN(numB) && valA !== "" && valB !== "") {
        return sortDirection === "asc" ? numA - numB : numB - numA;
      }

      return sortDirection === "asc"
        ? String(valA).localeCompare(String(valB))
        : String(valB).localeCompare(String(valA));
    });

    return list;
  }, [filteredRows, sortColumn, sortDirection]);

  // Pagination
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, rowsPerPage]);

  const totalItems = sortedRows.length;
  const totalPages =
    rowsPerPage === "all"
      ? 1
      : Math.max(1, Math.ceil(totalItems / Number(rowsPerPage)));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRows = useMemo(() => {
    if (rowsPerPage === "all") return sortedRows;
    const size = Number(rowsPerPage);
    const start = (safeCurrentPage - 1) * size;
    return sortedRows.slice(start, start + size);
  }, [sortedRows, safeCurrentPage, rowsPerPage]);

  const startIndex =
    rowsPerPage === "all" ? 0 : (safeCurrentPage - 1) * Number(rowsPerPage);
  const endIndex =
    rowsPerPage === "all"
      ? totalItems
      : Math.min(startIndex + Number(rowsPerPage), totalItems);

  const handleSort = (colName) => {
    if (sortColumn === colName) {
      if (sortDirection === "asc") {
        setSortDirection("desc");
      } else {
        setSortColumn(null);
        setSortDirection("asc");
      }
    } else {
      setSortColumn(colName);
      setSortDirection("asc");
    }
  };

  // Add Option tag to new column
  const handleAddOptionToNew = (e) => {
    e?.preventDefault();
    const trimmed = customOptionInput.trim();
    if (!trimmed) return;
    if (!newColOptions.includes(trimmed)) {
      setNewColOptions([...newColOptions, trimmed]);
    }
    setCustomOptionInput("");
  };

  // Remove Option tag from new column
  const handleRemoveOptionFromNew = (optToRemove) => {
    setNewColOptions(newColOptions.filter((o) => o !== optToRemove));
  };

  // Handle Add Column Submit
  const handleSaveNewColumn = (e) => {
    e.preventDefault();
    if (!newColName.trim()) return;

    if (onAddColumn) {
      onAddColumn({
        name: newColName.trim(),
        type: newColType,
        options: newColType === "select" ? (newColOptions.length > 0 ? newColOptions : ["Active", "Inactive"]) : [],
      });
    }

    setNewColName("");
    setNewColType("text");
    setNewColOptions(["Complete", "Incomplete"]);
    setCustomOptionInput("");
    setIsColumnModalOpen(false);
  };

  // Open Edit Column Modal
  const handleOpenEditColumn = (cIdx) => {
    const col = columns[cIdx];
    setEditingColIndex(cIdx);
    setEditColName(getColName(col));
    setEditColType(getColType(col));
    setEditColOptions(getColOptions(col));
    setEditOptionInput("");
  };

  // Add Option to Edit Column
  const handleAddOptionToEdit = (e) => {
    e?.preventDefault();
    const trimmed = editOptionInput.trim();
    if (!trimmed) return;
    if (!editColOptions.includes(trimmed)) {
      setEditColOptions([...editColOptions, trimmed]);
    }
    setEditOptionInput("");
  };

  // Remove Option from Edit Column
  const handleRemoveOptionFromEdit = (optToRemove) => {
    setEditColOptions(editColOptions.filter((o) => o !== optToRemove));
  };

  // Save Edit Column
  const handleSaveEditColumn = (e) => {
    e.preventDefault();
    if (!editColName.trim() || editingColIndex === null) return;

    if (onEditColumn) {
      onEditColumn(editingColIndex, {
        name: editColName.trim(),
        type: editColType,
        options: editColType === "select" ? (editColOptions.length > 0 ? editColOptions : ["Active", "Inactive"]) : [],
      });
    }

    setEditingColIndex(null);
  };

  // Handle Excel File Upload & Parsing
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const workbook = XLSX.read(bstr, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rawJson = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

        if (!rawJson || rawJson.length === 0) {
          alert("The uploaded Excel file contains no readable data rows.");
          return;
        }

        // Extract column headers from keys
        const colSet = new Set();
        rawJson.forEach((row) => {
          Object.keys(row).forEach((k) => {
            const trimmed = k.trim();
            if (trimmed && trimmed !== "__EMPTY" && trimmed !== "id" && trimmed !== "_id") {
              colSet.add(trimmed);
            }
          });
        });

        const detectedCols = Array.from(colSet).map((cName) => {
          // Check if column might be status or selection based on name or row sample values
          const isStatus = cName.toLowerCase().includes("status");
          const uniqueVals = new Set(
            rawJson.map((r) => String(r[cName] ?? "").trim()).filter(Boolean)
          );

          if (isStatus || (uniqueVals.size > 0 && uniqueVals.size <= 4)) {
            return {
              name: cName,
              type: "select",
              options: Array.from(uniqueVals).length > 0 ? Array.from(uniqueVals) : ["Active", "Inactive"],
            };
          }
          return {
            name: cName,
            type: "text",
            options: [],
          };
        });

        // Format rows with id
        const mappedRows = rawJson.map((r, idx) => ({
          id: `excel-${Date.now()}-${idx}`,
          ...r,
        }));

        setImportPreviewData({
          fileName: file.name,
          sheetName,
          columns: detectedCols,
          rows: mappedRows,
        });
        setIsImportModalOpen(true);
      } catch (err) {
        console.error("Excel parsing error:", err);
        alert("Failed to parse Excel file. Please ensure it is a valid .xlsx, .xls, or .csv file.");
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    };

    reader.readAsBinaryString(file);
  };

  // Confirm Excel Import
  const handleConfirmImport = () => {
    if (!importPreviewData) return;
    if (onImportExcel) {
      onImportExcel({
        importedColumns: importPreviewData.columns,
        importedRows: importPreviewData.rows,
        mode: importMode,
      });
    }
    setIsImportModalOpen(false);
    setImportPreviewData(null);
  };

  // Export current table to Excel file
  const handleExportExcel = () => {
    if (rows.length === 0) {
      alert("No data available to export.");
      return;
    }

    try {
      const exportData = rows.map((r, idx) => {
        const item = { "#": idx + 1 };
        columns.forEach((col) => {
          const cName = getColName(col);
          item[cName] = r[cName] ?? "";
        });
        return item;
      });

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "TableData");
      XLSX.writeFile(workbook, `table_export_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      console.error("Excel export error:", err);
      alert("Failed to export Excel file.");
    }
  };

  // Download Sample Excel Format / Template
  const handleDownloadExcelFormat = () => {
    try {
      if (columns.length === 0) {
        alert("No columns defined to create format template.");
        return;
      }

      // Create a sample template row with headers and placeholder data
      const sampleItem = { "#": 1 };
      columns.forEach((col) => {
        const cName = getColName(col);
        const cType = getColType(col);
        const cOpts = getColOptions(col);
        if (cType === "select" && cOpts.length > 0) {
          sampleItem[cName] = cOpts[0];
        } else {
          sampleItem[cName] = `Sample ${cName}`;
        }
      });

      const worksheet = XLSX.utils.json_to_sheet([sampleItem]);

      // Set column widths
      worksheet["!cols"] = [{ wch: 6 }, ...columns.map((col) => {
        const cName = getColName(col);
        return { wch: Math.max(18, cName.length + 6) };
      })];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "FormatTemplate");
      XLSX.writeFile(workbook, `table_format_template_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      console.error("Excel format download error:", err);
      alert("Failed to download Excel format template.");
    }
  };

  return (
    <div className="space-y-4 w-full">
      {/* Hidden File Input for Excel Import */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept=".xlsx, .xls, .csv"
        className="hidden"
      />

      {/* Top Toolbar: Search, RowsPerPage, Column Manager, Excel Import/Export, Add Row */}
      <div className="w-full bg-white p-4 rounded-xl border border-outline-variant/30 shadow-xs flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-3">
        {/* Search */}
        <div className="relative w-full lg:w-[280px] flex-shrink-0">
          <Icon
            name="search"
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search all columns..."
            className="w-full h-10 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-9 pr-9 text-xs text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Rows per page */}
          <div className="flex items-center gap-1.5 text-xs text-on-surface-variant">
            <span className="hidden sm:inline">Rows:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(e.target.value)}
              className="h-10 px-2.5 bg-surface-container/20 border border-outline-variant/30 rounded-lg text-xs font-semibold text-on-surface focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="10">10</option>
              <option value="25">25</option>
              <option value="50">50</option>
              <option value="all">All ({rows.length})</option>
            </select>
          </div>

          {/* Excel Format Template Button */}
          <button
            type="button"
            onClick={handleDownloadExcelFormat}
            className="h-10 px-3 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
            title="Download sample Excel format / template with column headers"
          >
            <Icon name="table_chart" size={16} />
            <span>Excel Format</span>
          </button>

          {/* Excel Import Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-10 px-3 rounded-lg text-xs font-semibold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Import columns & rows from Excel file (.xlsx, .xls, .csv)"
            >
              <Icon name="upload" size={16} />
              <span>Import Excel</span>
            </button>
          )}

          {/* Admin Column Manager Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsColumnModalOpen(true)}
              className="h-10 px-3.5 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/30 transition-all flex items-center gap-1.5 cursor-pointer"
              title="Configure, reorder, or customize table columns"
            >
              <Icon name="view_module" size={16} />
              <span>Columns ({columns.length})</span>
            </button>
          )}

          {/* Admin Add Row Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={onAddRow}
              className="h-10 px-4 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Icon name="add" size={16} />
              <span>Add Row</span>
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Data Table */}
      <div className="w-full bg-white rounded-xl shadow-xs border border-outline-variant/30 overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-surface-container/40 border-b border-outline-variant/20">
                <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-[60px]">
                  #
                </th>

                {columns.map((col, cIdx) => {
                  const cName = getColName(col);
                  const cType = getColType(col);
                  const isSorted = sortColumn === cName;

                  return (
                    <th
                      key={cIdx}
                      className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider select-none group"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSort(cName)}
                            className="flex items-center gap-1 hover:text-primary transition-colors cursor-pointer font-bold"
                            title={`Sort by ${cName}`}
                          >
                            <span>{cName}</span>
                            <Icon
                              name={
                                isSorted
                                  ? sortDirection === "asc"
                                    ? "arrow_upward"
                                    : "arrow_downward"
                                  : "sort"
                              }
                              size={14}
                              className={
                                isSorted
                                  ? "text-primary"
                                  : "opacity-30 group-hover:opacity-70"
                              }
                            />
                          </button>
                          {cType === "select" && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-primary/10 text-primary font-normal uppercase">
                              Status
                            </span>
                          )}
                        </div>

                        {/* Admin Column Position Reordering & Actions */}
                        {isAdmin && (
                          <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 transition-opacity bg-white/90 px-1 py-0.5 rounded shadow-xs border border-outline-variant/20">
                            {/* Move Left */}
                            <button
                              type="button"
                              disabled={cIdx === 0}
                              onClick={() => onMoveColumn && onMoveColumn(cIdx, cIdx - 1)}
                              className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move column left"
                            >
                              <Icon name="chevron_left" size={14} />
                            </button>

                            {/* Move Right */}
                            <button
                              type="button"
                              disabled={cIdx === columns.length - 1}
                              onClick={() => onMoveColumn && onMoveColumn(cIdx, cIdx + 1)}
                              className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                              title="Move column right"
                            >
                              <Icon name="chevron_right" size={14} />
                            </button>

                            {/* Quick Edit Column */}
                            <button
                              type="button"
                              onClick={() => handleOpenEditColumn(cIdx)}
                              className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary cursor-pointer"
                              title="Edit column settings"
                            >
                              <Icon name="edit" size={13} />
                            </button>

                            {/* Quick Delete Column */}
                            {columns.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeleteColumn && onDeleteColumn(cIdx)}
                                className="p-1 rounded hover:bg-error/10 text-on-surface-variant hover:text-error cursor-pointer"
                                title="Delete column"
                              >
                                <Icon name="delete" size={13} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </th>
                  );
                })}

                {isAdmin && (
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center w-[110px]">
                    Actions
                  </th>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/20">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={`skel-${idx}`} className="animate-pulse">
                    <td className="py-4 px-4">
                      <div className="h-4 w-5 bg-surface-container-high rounded" />
                    </td>
                    {columns.map((_, cIdx) => (
                      <td key={cIdx} className="py-4 px-4">
                        <div className="h-4 bg-surface-container-high rounded w-3/4" />
                      </td>
                    ))}
                    {isAdmin && (
                      <td className="py-4 px-4">
                        <div className="h-6 w-16 bg-surface-container-high rounded mx-auto" />
                      </td>
                    )}
                  </tr>
                ))
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (isAdmin ? 2 : 1)}
                    className="py-12 text-center text-on-surface-variant"
                  >
                    <div className="flex flex-col items-center justify-center gap-3 w-full max-w-[400px] mx-auto">
                      <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant/60">
                        <Icon name="table_chart" size={24} />
                      </div>
                      <p className="text-sm font-semibold text-on-surface">
                        No records found
                      </p>
                      <p className="text-xs text-on-surface-variant text-center">
                        {searchTerm
                          ? "No matching records found for your search query."
                          : "Get started by adding rows or importing an Excel file."}
                      </p>
                      {isAdmin && (
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={onAddRow}
                            className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary/90 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
                          >
                            <Icon name="add" size={15} />
                            <span>Add First Row</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleDownloadExcelFormat}
                            className="px-3.5 py-2 bg-emerald-50 text-emerald-700 rounded-lg text-xs font-semibold hover:bg-emerald-100 border border-emerald-300 transition-all cursor-pointer flex items-center gap-1.5"
                            title="Download sample Excel format template"
                          >
                            <Icon name="table_chart" size={15} />
                            <span>Excel Format</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-3.5 py-2 bg-surface-container text-on-surface rounded-lg text-xs font-semibold hover:bg-surface-container-high border border-outline-variant/30 transition-all cursor-pointer flex items-center gap-1.5"
                          >
                            <Icon name="upload" size={15} />
                            <span>Import Excel</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row, rIdx) => {
                  const sNo = startIndex + rIdx + 1;

                  return (
                    <tr
                      key={row.id || rIdx}
                      className="hover:bg-surface-container/30 transition-colors group"
                    >
                      <td className="py-3 px-4 text-xs font-medium text-on-surface-variant">
                        {sNo}
                      </td>

                      {columns.map((col, cIdx) => {
                        const cName = getColName(col);
                        const cType = getColType(col);
                        const cellVal = row[cName] ?? "—";
                        const isSelection = cType === "select";

                        return (
                          <td key={cIdx} className="py-3 px-4 text-xs text-on-surface">
                            {isSelection && cellVal !== "—" ? (
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border inline-flex items-center gap-1 ${getBadgeColorClass(
                                    cellVal
                                  )}`}
                                >
                                  <span>{cellVal}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onCopy && onCopy(cellVal, cName)}
                                  title={`Copy ${cName}`}
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary transition-opacity cursor-pointer flex-shrink-0"
                                >
                                  <Icon name="content_copy" size={12} />
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 group/cell">
                                <span className="font-medium whitespace-pre-wrap select-all">
                                  {cellVal}
                                </span>
                                {cellVal !== "—" && (
                                  <button
                                    type="button"
                                    onClick={() => onCopy && onCopy(cellVal, cName)}
                                    title={`Copy ${cName}`}
                                    className="opacity-0 group-hover/cell:opacity-100 p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary transition-opacity cursor-pointer flex-shrink-0"
                                  >
                                    <Icon name="content_copy" size={12} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}

                      {isAdmin && (
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditRow && onEditRow(row)}
                              className="p-1.5 rounded-lg text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                              title="Edit row"
                            >
                              <Icon name="edit" size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRow && onDeleteRow(row)}
                              className="p-1.5 rounded-lg text-error hover:bg-error/10 transition-colors cursor-pointer"
                              title="Delete row"
                            >
                              <Icon name="delete" size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer: Item summary & Pagination */}
        <div className="px-4 py-3 bg-surface-container/20 border-t border-outline-variant/20 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs text-on-surface-variant">
          <div>
            Showing <span className="font-semibold text-on-surface">{totalItems === 0 ? 0 : startIndex + 1}</span> to{" "}
            <span className="font-semibold text-on-surface">{endIndex}</span> of{" "}
            <span className="font-semibold text-on-surface">{totalItems}</span> rows
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeCurrentPage <= 1}
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface disabled:opacity-30 cursor-pointer"
              >
                <Icon name="chevron_left" size={16} />
              </button>

              <span className="px-3 py-1 font-semibold text-on-surface">
                Page {safeCurrentPage} of {totalPages}
              </span>

              <button
                type="button"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface disabled:opacity-30 cursor-pointer"
              >
                <Icon name="chevron_right" size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Column Manager Modal */}
      {isColumnModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-[560px] max-h-[88vh] flex flex-col p-5 sm:p-6 shadow-2xl border border-outline-variant/30 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Icon name="view_module" size={18} className="text-primary" />
                <span>Configure & Reorder Table Columns</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsColumnModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="overflow-y-auto pr-1 flex-1 space-y-4">
              {/* Columns List with Reordering */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-on-surface">
                    Columns Position Order ({columns.length})
                  </label>
                  <span className="text-[11px] text-on-surface-variant">
                    Use Up/Down arrows to change position
                  </span>
                </div>

                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {columns.map((col, idx) => {
                    const cName = getColName(col);
                    const cType = getColType(col);
                    const cOpts = getColOptions(col);

                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-surface-container/30 border border-outline-variant/20 text-xs hover:border-primary/30 transition-all"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-surface-container-high text-[10px] font-bold flex items-center justify-center text-on-surface-variant flex-shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface truncate">{cName}</p>
                            <p className="text-[10px] text-on-surface-variant truncate">
                              {cType === "select"
                                ? `Dropdown: ${cOpts.slice(0, 3).join(", ")}${cOpts.length > 3 ? "..." : ""}`
                                : "Data (Text)"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          {/* Reorder Up */}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveColumn && onMoveColumn(idx, idx - 1)}
                            className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                            title="Move column earlier"
                          >
                            <Icon name="keyboard_arrow_up" size={16} />
                          </button>

                          {/* Reorder Down */}
                          <button
                            type="button"
                            disabled={idx === columns.length - 1}
                            onClick={() => onMoveColumn && onMoveColumn(idx, idx + 1)}
                            className="p-1 rounded hover:bg-surface-container text-on-surface-variant hover:text-primary disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed"
                            title="Move column later"
                          >
                            <Icon name="keyboard_arrow_down" size={16} />
                          </button>

                          {/* Edit Column */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditColumn(idx)}
                            className="p-1 rounded hover:bg-primary/10 text-on-surface-variant hover:text-primary cursor-pointer"
                            title="Edit Column & Options"
                          >
                            <Icon name="edit" size={15} />
                          </button>

                          {/* Delete Column */}
                          {columns.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onDeleteColumn && onDeleteColumn(idx)}
                              className="p-1 rounded text-error hover:bg-error/10 cursor-pointer"
                              title="Delete Column"
                            >
                              <Icon name="delete" size={15} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add New Column Form */}
              <form onSubmit={handleSaveNewColumn} className="pt-3 border-t border-outline-variant/20 space-y-3">
                <label className="block text-xs font-bold text-on-surface">
                  Add New Column
                </label>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="Column Name (e.g., Status, Priority, Assigned To)..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                    required
                  />

                  {/* Column Type Picker */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-on-surface-variant font-medium">Type:</span>
                    <button
                      type="button"
                      onClick={() => setNewColType("text")}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${newColType === "text"
                          ? "bg-primary text-white border-primary"
                          : "bg-surface-container text-on-surface-variant border-outline-variant/30"
                        }`}
                    >
                      Data (Text)
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewColType("select")}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${newColType === "select"
                          ? "bg-primary text-white border-primary"
                          : "bg-surface-container text-on-surface-variant border-outline-variant/30"
                        }`}
                    >
                      Selection (Dropdown / Status)
                    </button>
                  </div>

                  {/* If Selection: Options Editor */}
                  {newColType === "select" && (
                    <div className="p-3 rounded-xl bg-surface-container/20 border border-outline-variant/20 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-on-surface">
                          Dropdown Choices / Options
                        </span>
                        <span className="text-[10px] text-on-surface-variant">
                          Click preset or add custom
                        </span>
                      </div>

                      {/* Presets */}
                      <div className="flex flex-wrap gap-1.5">
                        {PRESET_OPTIONS.map((preset, pIdx) => (
                          <button
                            key={pIdx}
                            type="button"
                            onClick={() => setNewColOptions([...preset.options])}
                            className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-surface-container border border-outline-variant/30 hover:border-primary text-on-surface-variant hover:text-primary transition-all cursor-pointer"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>

                      {/* Current Tags */}
                      <div className="flex flex-wrap gap-1.5 min-h-[28px] items-center">
                        {newColOptions.map((opt, oIdx) => (
                          <span
                            key={oIdx}
                            className={`px-2 py-0.5 rounded-full text-xs font-bold border flex items-center gap-1 ${getBadgeColorClass(
                              opt
                            )}`}
                          >
                            <span>{opt}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveOptionFromNew(opt)}
                              className="hover:opacity-75 cursor-pointer ml-0.5"
                            >
                              <Icon name="close" size={12} />
                            </button>
                          </span>
                        ))}
                      </div>

                      {/* Add Custom Option Input */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={customOptionInput}
                          onChange={(e) => setCustomOptionInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddOptionToNew();
                            }
                          }}
                          placeholder="Type option name (e.g. Complete, Pending) and click Add..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddOptionToNew}
                          className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface rounded-lg border border-outline-variant/30 cursor-pointer"
                        >
                          Add Option
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Icon name="add" size={16} />
                    <span>Add Column</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit Column Modal */}
      {editingColIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-[500px] p-5 sm:p-6 shadow-2xl border border-outline-variant/30 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Icon name="edit" size={18} className="text-primary" />
                <span>Edit Column & Configuration</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingColIndex(null)}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditColumn} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                  Column Name
                </label>
                <input
                  type="text"
                  value={editColName}
                  onChange={(e) => setEditColName(e.target.value)}
                  placeholder="Column Name"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                  required
                />
              </div>

              {/* Type Switcher */}
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Column Type
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditColType("text")}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${editColType === "text"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface-container text-on-surface-variant border-outline-variant/30"
                      }`}
                  >
                    Data (Text)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditColType("select");
                      if (editColOptions.length === 0) {
                        setEditColOptions(["Complete", "Incomplete"]);
                      }
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${editColType === "select"
                        ? "bg-primary text-white border-primary"
                        : "bg-surface-container text-on-surface-variant border-outline-variant/30"
                      }`}
                  >
                    Selection (Dropdown / Status)
                  </button>
                </div>
              </div>

              {/* Selection Options Editor */}
              {editColType === "select" && (
                <div className="p-3 rounded-xl bg-surface-container/20 border border-outline-variant/20 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-on-surface">
                      Customizable Options
                    </span>
                  </div>

                  {/* Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_OPTIONS.map((preset, pIdx) => (
                      <button
                        key={pIdx}
                        type="button"
                        onClick={() => setEditColOptions([...preset.options])}
                        className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-surface-container border border-outline-variant/30 hover:border-primary text-on-surface-variant hover:text-primary transition-all cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5 min-h-[28px] items-center">
                    {editColOptions.map((opt, oIdx) => (
                      <span
                        key={oIdx}
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border flex items-center gap-1 ${getBadgeColorClass(
                          opt
                        )}`}
                      >
                        <span>{opt}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveOptionFromEdit(opt)}
                          className="hover:opacity-75 cursor-pointer ml-0.5"
                        >
                          <Icon name="close" size={12} />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Add option */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={editOptionInput}
                      onChange={(e) => setEditOptionInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddOptionToEdit();
                        }
                      }}
                      placeholder="Type option name (e.g. Complete, Incomplete)..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddOptionToEdit}
                      className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface rounded-lg border border-outline-variant/30 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={() => setEditingColIndex(null)}
                  className="px-4 py-2 text-xs text-on-surface-variant hover:bg-surface-container rounded-lg font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary/90 flex items-center gap-1.5"
                >
                  <Icon name="save" size={15} />
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Preview Modal */}
      {isImportModalOpen && importPreviewData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-[650px] max-h-[88vh] flex flex-col p-5 sm:p-6 shadow-2xl border border-outline-variant/30 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Icon name="upload" size={18} className="text-emerald-600" />
                <span>Confirm Excel Data Import</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportPreviewData(null);
                }}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1">
              {/* File Info */}
              <div className="p-3 bg-emerald-500/5 rounded-xl border border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-on-surface-variant">File: </span>
                  <span className="font-semibold text-on-surface">{importPreviewData.fileName}</span>
                  <span className="text-on-surface-variant ml-2">({importPreviewData.sheetName})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-700">
                    {importPreviewData.columns.length} Columns
                  </span>
                  <span className="font-semibold text-emerald-700">
                    {importPreviewData.rows.length} Rows
                  </span>
                </div>
              </div>

              {/* Detected Columns */}
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Detected Columns:
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {importPreviewData.columns.map((c, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-surface-container border border-outline-variant/30 text-xs font-medium text-on-surface flex items-center gap-1"
                    >
                      <span>{c.name}</span>
                      {c.type === "select" && (
                        <span className="text-[10px] text-primary font-bold">(Status)</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Import Mode: Replace vs Append */}
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Import Action:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label
                    onClick={() => setImportMode("replace")}
                    className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition-all ${importMode === "replace"
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-outline-variant/30 bg-surface-container/20 text-on-surface"
                      }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === "replace"}
                        onChange={() => setImportMode("replace")}
                        className="text-primary"
                      />
                      <span>Replace Current Table</span>
                    </div>
                    <span className="text-[11px] text-on-surface-variant pl-5">
                      Replaces existing columns and rows with this file's data.
                    </span>
                  </label>

                  <label
                    onClick={() => setImportMode("append")}
                    className={`p-3 rounded-xl border cursor-pointer flex flex-col gap-1 transition-all ${importMode === "append"
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-outline-variant/30 bg-surface-container/20 text-on-surface"
                      }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs">
                      <input
                        type="radio"
                        name="importMode"
                        checked={importMode === "append"}
                        onChange={() => setImportMode("append")}
                        className="text-primary"
                      />
                      <span>Append to Current Table</span>
                    </div>
                    <span className="text-[11px] text-on-surface-variant pl-5">
                      Keeps existing rows and adds these new records.
                    </span>
                  </label>
                </div>
              </div>

              {/* Preview First 3 Rows */}
              <div>
                <label className="block text-xs font-semibold text-on-surface mb-1.5">
                  Data Preview (First {Math.min(3, importPreviewData.rows.length)} rows):
                </label>
                <div className="overflow-x-auto border border-outline-variant/30 rounded-lg max-h-[140px]">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-surface-container/40">
                      <tr>
                        {importPreviewData.columns.map((c, i) => (
                          <th key={i} className="py-1.5 px-2 font-bold text-on-surface-variant">
                            {c.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/20">
                      {importPreviewData.rows.slice(0, 3).map((r, rI) => (
                        <tr key={rI}>
                          {importPreviewData.columns.map((c, cI) => (
                            <td key={cI} className="py-1 px-2 text-on-surface truncate max-w-[140px]">
                              {String(r[c.name] ?? "—")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  setImportPreviewData(null);
                }}
                className="px-4 py-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Icon name="check" size={16} />
                <span>Import {importPreviewData.rows.length} Rows</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DynamicTable;
