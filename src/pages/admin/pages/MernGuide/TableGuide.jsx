import React, { useState, useEffect } from "react";
import Icon from "../../../../components/Icon";
import { useToast } from "../../../../context/ToastContext";
import { useConfirmation } from "../../../../context/ConfirmationContext";
import { updateGuide, savePortGuide, getGuideByCategory } from "../../../../api/guideService";
import DynamicTable from "./Components/DynamicTable";

export const normalizeColumn = (col) => {
  if (typeof col === "string") {
    const isStatus = col.toLowerCase().includes("status");
    return {
      name: col,
      type: isStatus ? "select" : "text",
      options: isStatus ? ["Active", "Inactive"] : [],
    };
  }
  if (typeof col === "object" && col !== null) {
    const name = col.name || col.title || col.key || "Column";
    const isStatus = name.toLowerCase().includes("status");
    const type = col.type || (isStatus ? "select" : "text");
    let options = Array.isArray(col.options) ? col.options : [];
    if (type === "select" && options.length === 0) {
      options = ["Active", "Inactive"];
    }
    return {
      name,
      type,
      options,
    };
  }
  return { name: String(col), type: "text", options: [] };
};

const DEFAULT_COLUMNS = [
  { name: "Port No.", type: "text", options: [] },
  { name: "Project file name", type: "text", options: [] },
  { name: "User", type: "text", options: [] },
  { name: "Status", type: "select", options: ["Active", "Inactive"] },
  { name: "Notes", type: "text", options: [] },
];

const TableGuide = ({ guide = null, isAdmin = true, onGuideUpdated }) => {
  const toast = useToast();
  const confirm = useConfirmation();

  // Dynamic columns and rows
  const [columns, setColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Modal State for Add / Edit Row
  const [isRowModalOpen, setIsRowModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [rowFormData, setRowFormData] = useState({});

  // Helper to normalize content from various formats
  const extractColumnsAndRows = (guideObj) => {
    if (!guideObj?.content) {
      return { columns: DEFAULT_COLUMNS, rows: [] };
    }

    const content = guideObj.content;

    // Format 1: { columns: [...], rows: [...] }
    if (content && typeof content === "object" && !Array.isArray(content)) {
      const rawCols = Array.isArray(content.columns) && content.columns.length > 0
        ? content.columns
        : DEFAULT_COLUMNS;
      const cols = rawCols.map(normalizeColumn);
      const rList = Array.isArray(content.rows) ? content.rows : [];
      return { columns: cols, rows: rList };
    }

    // Format 2: Array of objects (legacy port registry)
    if (Array.isArray(content)) {
      if (content.length === 0) {
        return { columns: DEFAULT_COLUMNS, rows: [] };
      }

      // Check if legacy port array [{ portNumber, projectFileName, ... }]
      const sample = content[0];
      if (sample && ("portNumber" in sample || "projectFileName" in sample)) {
        const mappedRows = content.map((p, idx) => ({
          id: p.id || `row-${idx}`,
          "Port No.": String(p.portNumber || ""),
          "Project file name": p.projectFileName || "",
          "User": p.user || "",
          "Status": p.status || "Active",
          "Notes": p.notes || "",
        }));
        return { columns: DEFAULT_COLUMNS, rows: mappedRows };
      }

      // Generic array of objects: extract keys
      const allKeys = new Set();
      content.forEach((item) => {
        if (typeof item === "object" && item !== null) {
          Object.keys(item).forEach((k) => {
            if (k !== "id" && k !== "_id") allKeys.add(k);
          });
        }
      });
      const extractedCols = allKeys.size > 0
        ? Array.from(allKeys).map(normalizeColumn)
        : DEFAULT_COLUMNS;
      return { columns: extractedCols, rows: content };
    }

    return { columns: DEFAULT_COLUMNS, rows: [] };
  };

  // Sync with prop guide
  useEffect(() => {
    if (guide) {
      const { columns: cols, rows: rList } = extractColumnsAndRows(guide);
      setColumns(cols);
      setRows(rList);
    } else {
      // Standalone load
      const fetchDefaultGuide = async () => {
        try {
          setIsLoading(true);
          const res = await getGuideByCategory("ports");
          if (res?.guide) {
            const { columns: cols, rows: rList } = extractColumnsAndRows(res.guide);
            setColumns(cols);
            setRows(rList);
          } else {
            setColumns(DEFAULT_COLUMNS);
            setRows([]);
          }
        } catch (err) {
          console.warn("TableGuide: error fetching ports:", err?.message);
          setColumns(DEFAULT_COLUMNS);
          setRows([]);
        } finally {
          setIsLoading(false);
        }
      };
      fetchDefaultGuide();
    }
  }, [guide]);

  // Persist changes to MongoDB
  const persistChanges = async (newColumns, newRows) => {
    try {
      setIsSaving(true);
      const payloadContent = {
        columns: newColumns.map(normalizeColumn),
        rows: newRows,
      };

      if (guide && guide._id) {
        await updateGuide(guide._id, { content: payloadContent });
      } else {
        await savePortGuide(payloadContent);
      }

      if (onGuideUpdated) onGuideUpdated();
    } catch (err) {
      console.error("Failed to save table guide to database:", err);
      toast.error("Saved locally, but database sync failed.");
    } finally {
      setIsSaving(false);
    }
  };

  // Open Modal to Add Row
  const handleOpenAddRow = () => {
    if (!isAdmin) return;
    setEditingRow(null);
    const initial = {};
    columns.forEach((col) => {
      const colObj = normalizeColumn(col);
      initial[colObj.name] = colObj.type === "select" && colObj.options.length > 0
        ? colObj.options[0]
        : "";
    });
    setRowFormData(initial);
    setIsRowModalOpen(true);
  };

  // Open Modal to Edit Row
  const handleOpenEditRow = (row) => {
    if (!isAdmin) return;
    setEditingRow(row);
    const initial = {};
    columns.forEach((col) => {
      const colObj = normalizeColumn(col);
      const val = row[colObj.name];
      if (val !== undefined && val !== null) {
        initial[colObj.name] = val;
      } else if (colObj.type === "select" && colObj.options.length > 0) {
        initial[colObj.name] = colObj.options[0];
      } else {
        initial[colObj.name] = "";
      }
    });
    setRowFormData(initial);
    setIsRowModalOpen(true);
  };

  // Submit Row (Add or Edit)
  const handleSubmitRow = async (e) => {
    e.preventDefault();
    if (!isAdmin) return;

    let updatedRows;
    if (editingRow) {
      updatedRows = rows.map((r) =>
        r.id === editingRow.id ? { ...r, ...rowFormData } : r
      );
    } else {
      const newRow = {
        id: "row-" + Date.now(),
        ...rowFormData,
      };
      updatedRows = [...rows, newRow];
    }

    setRows(updatedRows);
    setIsRowModalOpen(false);
    setEditingRow(null);

    await persistChanges(columns, updatedRows);
    toast.success(editingRow ? "Row updated successfully!" : "Row added successfully!");
  };

  // Delete Row
  const handleDeleteRow = (row) => {
    if (!isAdmin) return;

    confirm({
      title: "Delete Table Row",
      message: "Are you sure you want to remove this row?",
      confirmText: "Delete",
      type: "danger",
      onConfirm: async () => {
        const updatedRows = rows.filter((r) => r.id !== row.id);
        setRows(updatedRows);
        await persistChanges(columns, updatedRows);
        toast.success("Row deleted.");
      },
    });
  };

  // Add Dynamic Column
  const handleAddColumn = async (columnInput) => {
    if (!isAdmin) return;
    const colObj = normalizeColumn(columnInput);
    const trimmed = colObj.name.trim();
    if (!trimmed) return;

    if (columns.some((c) => normalizeColumn(c).name.toLowerCase() === trimmed.toLowerCase())) {
      toast.error(`Column "${trimmed}" already exists.`);
      return;
    }

    const updatedColObj = {
      ...colObj,
      name: trimmed,
    };

    const updatedColumns = [...columns, updatedColObj];
    const defaultVal = updatedColObj.type === "select" && updatedColObj.options.length > 0
      ? updatedColObj.options[0]
      : "";

    // Add default value for this column to all existing rows
    const updatedRows = rows.map((r) => ({
      ...r,
      [trimmed]: defaultVal,
    }));

    setColumns(updatedColumns);
    setRows(updatedRows);
    await persistChanges(updatedColumns, updatedRows);
    toast.success(`Column "${trimmed}" added!`);
  };

  // Move / Reorder Column Position
  const handleMoveColumn = async (fromIndex, toIndex) => {
    if (!isAdmin) return;
    if (
      fromIndex < 0 ||
      fromIndex >= columns.length ||
      toIndex < 0 ||
      toIndex >= columns.length ||
      fromIndex === toIndex
    ) {
      return;
    }

    const updatedColumns = [...columns];
    const [movedCol] = updatedColumns.splice(fromIndex, 1);
    updatedColumns.splice(toIndex, 0, movedCol);

    setColumns(updatedColumns);
    await persistChanges(updatedColumns, rows);
    toast.success("Column order updated!");
  };

  // Edit / Rename Dynamic Column and its Type/Options
  const handleEditColumn = async (colIndex, updatedColData) => {
    if (!isAdmin || !updatedColData) return;
    const oldCol = normalizeColumn(columns[colIndex]);
    const incoming = normalizeColumn(updatedColData);
    const trimmedName = incoming.name.trim();

    if (!trimmedName) return;

    if (
      trimmedName.toLowerCase() !== oldCol.name.toLowerCase() &&
      columns.some((c, i) => i !== colIndex && normalizeColumn(c).name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      toast.error(`Column "${trimmedName}" already exists.`);
      return;
    }

    const updatedColumns = [...columns];
    updatedColumns[colIndex] = incoming;

    // Migrate row values if column name changed
    let updatedRows = rows;
    if (oldCol.name !== trimmedName) {
      updatedRows = rows.map((r) => {
        const newR = { ...r };
        newR[trimmedName] = newR[oldCol.name] ?? "";
        delete newR[oldCol.name];
        return newR;
      });
    }

    // If type is select and existing row values are blank, backfill with first option
    if (incoming.type === "select" && incoming.options.length > 0) {
      updatedRows = updatedRows.map((r) => {
        const current = r[trimmedName];
        if (!current || String(current).trim() === "") {
          return { ...r, [trimmedName]: incoming.options[0] };
        }
        return r;
      });
    }

    setColumns(updatedColumns);
    setRows(updatedRows);
    await persistChanges(updatedColumns, updatedRows);
    toast.success(`Column "${trimmedName}" updated!`);
  };

  // Delete Dynamic Column
  const handleDeleteColumn = async (colIndex) => {
    if (!isAdmin) return;
    if (columns.length <= 1) {
      toast.error("Table must have at least one column.");
      return;
    }

    const colToDelete = normalizeColumn(columns[colIndex]).name;

    confirm({
      title: `Delete Column "${colToDelete}"`,
      message: `Are you sure? All data under column "${colToDelete}" will be permanently removed from all rows.`,
      confirmText: "Delete Column",
      type: "danger",
      onConfirm: async () => {
        const updatedColumns = columns.filter((_, i) => i !== colIndex);
        const updatedRows = rows.map((r) => {
          const newR = { ...r };
          delete newR[colToDelete];
          return newR;
        });

        setColumns(updatedColumns);
        setRows(updatedRows);
        await persistChanges(updatedColumns, updatedRows);
        toast.success(`Column "${colToDelete}" deleted.`);
      },
    });
  };

  // Excel Import Handler
  const handleImportExcel = async ({ importedColumns, importedRows, mode = "replace" }) => {
    if (!isAdmin) return;

    if (!importedColumns || importedColumns.length === 0) {
      toast.error("No valid columns detected in Excel file.");
      return;
    }

    const normalizedImportedCols = importedColumns.map(normalizeColumn);

    if (mode === "replace") {
      setColumns(normalizedImportedCols);
      setRows(importedRows);
      await persistChanges(normalizedImportedCols, importedRows);
      toast.success(`Table replaced! Imported ${importedRows.length} rows and ${normalizedImportedCols.length} columns.`);
    } else {
      // Append mode: merge any new columns into existing columns
      const existingNames = new Set(columns.map((c) => normalizeColumn(c).name.toLowerCase()));
      const mergedCols = [...columns];

      normalizedImportedCols.forEach((newCol) => {
        if (!existingNames.has(newCol.name.toLowerCase())) {
          mergedCols.push(newCol);
          existingNames.add(newCol.name.toLowerCase());
        }
      });

      const mergedRows = [...rows, ...importedRows];

      setColumns(mergedCols);
      setRows(mergedRows);
      await persistChanges(mergedCols, mergedRows);
      toast.success(`Appended ${importedRows.length} rows to the table.`);
    }
  };

  const handleCopy = (text, colName = "Cell") => {
    if (!text || text === "—") return;
    navigator.clipboard.writeText(String(text));
    toast.success(`${colName} copied!`);
  };

  return (
    <div className="space-y-5 w-full">
      {/* Dynamic Data Table Component */}
      <DynamicTable
        columns={columns}
        rows={rows}
        isAdmin={isAdmin}
        isLoading={isLoading || isSaving}
        onAddRow={handleOpenAddRow}
        onEditRow={handleOpenEditRow}
        onDeleteRow={handleDeleteRow}
        onAddColumn={handleAddColumn}
        onEditColumn={handleEditColumn}
        onDeleteColumn={handleDeleteColumn}
        onMoveColumn={handleMoveColumn}
        onImportExcel={handleImportExcel}
        onCopy={handleCopy}
      />

      {/* Dynamic Add / Edit Row Modal */}
      {isRowModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl w-full max-w-[540px] max-h-[88vh] flex flex-col p-5 sm:p-6 shadow-2xl border border-outline-variant/30 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/20">
              <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
                <Icon name={editingRow ? "edit" : "add"} size={18} className="text-primary" />
                <span>{editingRow ? "Edit Row Record" : "Add New Table Record"}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsRowModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant cursor-pointer"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitRow} className="flex flex-col flex-1 overflow-hidden">
              <div className="space-y-3.5 overflow-y-auto pr-1 flex-1 py-1">
                {columns.map((col, idx) => {
                  const colObj = normalizeColumn(col);
                  const isSelect = colObj.type === "select";
                  const isNotes =
                    colObj.name.toLowerCase().includes("note") ||
                    colObj.name.toLowerCase().includes("desc");
                  const currentVal = rowFormData[colObj.name] ?? "";

                  return (
                    <div key={idx}>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-on-surface">
                          {colObj.name}
                        </label>
                        {isSelect && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                            Dropdown
                          </span>
                        )}
                      </div>

                      {isSelect ? (
                        <select
                          value={currentVal || (colObj.options[0] || "")}
                          onChange={(e) =>
                            setRowFormData({ ...rowFormData, [colObj.name]: e.target.value })
                          }
                          className="w-full px-3 py-2 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none bg-surface-container-lowest"
                        >
                          {colObj.options.map((opt, oIdx) => (
                            <option key={oIdx} value={opt}>
                              {opt}
                            </option>
                          ))}
                          {/* If current value is custom/not in options list, show it too */}
                          {currentVal && !colObj.options.includes(currentVal) && (
                            <option value={currentVal}>{currentVal}</option>
                          )}
                        </select>
                      ) : isNotes ? (
                        <textarea
                          value={currentVal}
                          onChange={(e) =>
                            setRowFormData({ ...rowFormData, [colObj.name]: e.target.value })
                          }
                          placeholder={`Enter ${colObj.name}...`}
                          rows={3}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                        />
                      ) : (
                        <input
                          type="text"
                          value={currentVal}
                          onChange={(e) =>
                            setRowFormData({ ...rowFormData, [colObj.name]: e.target.value })
                          }
                          placeholder={`Enter ${colObj.name}...`}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-outline-variant/30 focus:border-primary focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Action buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-outline-variant/20 mt-4">
                <button
                  type="button"
                  onClick={() => setIsRowModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium rounded-lg text-on-surface-variant hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-2 text-xs font-semibold bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Icon name="save" size={15} />
                  <span>{isSaving ? "Saving..." : editingRow ? "Save Changes" : "Add Row"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TableGuide;
