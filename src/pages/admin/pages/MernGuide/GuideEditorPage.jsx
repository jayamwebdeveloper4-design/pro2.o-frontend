import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import * as XLSX from 'xlsx';
import Icon from '../../../../components/Icon';
import { useToast } from '../../../../context/ToastContext';
import { getGuideById, createGuide, updateGuide } from '../../../../api/guideService';
import RichTextEditor from './Components/RichTextEditor';
import { normalizeColumn } from './TableGuide';

const DEFAULT_TABLE_COLUMNS = [
  { name: 'Port No.', type: 'text', options: [] },
  { name: 'Project file name', type: 'text', options: [] },
  { name: 'User', type: 'text', options: [] },
  { name: 'Status', type: 'select', options: ['Active', 'Inactive'] },
  { name: 'Notes', type: 'text', options: [] },
];

const PRESET_OPTIONS = [
  { label: 'Active / Inactive', options: ['Active', 'Inactive'] },
  { label: 'Complete / Incomplete', options: ['Complete', 'Incomplete'] },
  { label: 'Pending / In Progress / Done', options: ['Pending', 'In Progress', 'Done'] },
  { label: 'High / Medium / Low', options: ['High', 'Medium', 'Low'] },
];

const GuideEditorPage = ({ isAdmin = true }) => {
  const navigate = useNavigate();
  const { guideId } = useParams();
  const location = useLocation();
  const toast = useToast();

  const isEditing = Boolean(guideId);
  const backUrl = isAdmin ? '/admin/guidelines' : '/employees/guidelines';

  useEffect(() => {
    if (!isAdmin && !isEditing) {
      toast.error('Only administrators can create new guidelines.');
      navigate(backUrl, { replace: true });
    }
  }, [isAdmin, isEditing, backUrl, navigate, toast]);

  // Form State
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState('text'); // 'text' | 'table'

  // Text Content State
  const [content, setContent] = useState('');

  // Dynamic Table State
  const [tableColumns, setTableColumns] = useState(DEFAULT_TABLE_COLUMNS);
  const [existingRows, setExistingRows] = useState([]);
  const [newColName, setNewColName] = useState('');
  const [newColType, setNewColType] = useState('text');
  const [newColOptionsStr, setNewColOptionsStr] = useState('Active, Inactive');

  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const populateForm = (guideData) => {
    setTitle(guideData.title || '');
    const type = guideData.contentType === 'table' ? 'table' : 'text';
    setContentType(type);

    if (type === 'table') {
      if (guideData.content && typeof guideData.content === 'object') {
        const rawCols = Array.isArray(guideData.content.columns)
          ? guideData.content.columns
          : DEFAULT_TABLE_COLUMNS;
        setTableColumns(rawCols.map(normalizeColumn));
        setExistingRows(Array.isArray(guideData.content.rows) ? guideData.content.rows : []);
      }
    } else {
      if (typeof guideData.content === 'string') {
        setContent(guideData.content);
      } else if (guideData.content?.sections) {
        let html = '';
        guideData.content.sections.forEach((sec) => {
          if (sec.title) html += `<h2>${sec.title}</h2>`;
          if (sec.note) html += `<blockquote>${sec.note}</blockquote>`;
          if (sec.content) html += `<div>${sec.content}</div>`;
        });
        setContent(html);
      }
    }
  };

  useEffect(() => {
    if (isEditing) {
      const initialGuide = location.state?.guide;
      if (initialGuide && initialGuide._id === guideId) {
        populateForm(initialGuide);
        setIsLoading(false);
      } else {
        const fetchGuideData = async () => {
          try {
            setIsLoading(true);
            const res = await getGuideById(guideId);
            const data = res.data || res.guide;
            if (data) {
              populateForm(data);
            }
          } catch (err) {
            console.error('Error loading guide:', err);
            toast.error('Failed to load guide details.');
          } finally {
            setIsLoading(false);
          }
        };
        fetchGuideData();
      }
    }
  }, [guideId]);

  // Add Column to Dynamic Table
  const handleAddColumn = () => {
    const name = newColName.trim();
    if (!name) {
      toast.error('Column name is required.');
      return;
    }
    if (tableColumns.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast.error(`Column "${name}" already exists.`);
      return;
    }

    let options = [];
    if (newColType === 'select') {
      options = newColOptionsStr
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (options.length === 0) {
        options = ['Active', 'Inactive'];
      }
    }

    setTableColumns([...tableColumns, { name, type: newColType, options }]);
    setNewColName('');
    setNewColType('text');
    setNewColOptionsStr('Active, Inactive');
    toast.success(`Column "${name}" added.`);
  };

  // Remove Column
  const handleRemoveColumn = (indexToRemove) => {
    if (tableColumns.length <= 1) {
      toast.error('Table must have at least one column.');
      return;
    }
    const removedName = tableColumns[indexToRemove].name;
    setTableColumns(tableColumns.filter((_, idx) => idx !== indexToRemove));
    toast.info(`Column "${removedName}" removed.`);
  };

  // Move Column Position
  const handleMoveColumn = (fromIdx, direction) => {
    const toIdx = direction === 'left' ? fromIdx - 1 : fromIdx + 1;
    if (toIdx < 0 || toIdx >= tableColumns.length) return;
    const nextCols = [...tableColumns];
    const temp = nextCols[fromIdx];
    nextCols[fromIdx] = nextCols[toIdx];
    nextCols[toIdx] = temp;
    setTableColumns(nextCols);
  };

  const excelFileInputRef = useRef(null);

  // Download Sample Excel Format Template
  const handleDownloadExcelFormat = () => {
    try {
      if (tableColumns.length === 0) {
        toast.error('No columns configured to export template.');
        return;
      }

      const sampleItem = { '#': 1 };
      tableColumns.forEach((col) => {
        if (col.type === 'select' && Array.isArray(col.options) && col.options.length > 0) {
          sampleItem[col.name] = col.options[0];
        } else {
          sampleItem[col.name] = `Sample ${col.name}`;
        }
      });

      const ws = XLSX.utils.json_to_sheet([sampleItem]);
      ws['!cols'] = [{ wch: 6 }, ...tableColumns.map((c) => ({ wch: Math.max(18, c.name.length + 6) }))];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'FormatTemplate');
      const safeTitle = (title.trim() || 'guideline').replace(/[^a-zA-Z0-9_-]/g, '_');
      XLSX.writeFile(wb, `${safeTitle}_format_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success('Excel format template downloaded.');
    } catch (err) {
      console.error('Excel format download error:', err);
      toast.error('Failed to download Excel format template.');
    }
  };

  // Handle Excel File Upload in Editor
  const handleImportExcelFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        const sheet = wb.Sheets[sheetName];
        const rowsArray = XLSX.utils.sheet_to_json(sheet, { defval: '' });

        if (!rowsArray || rowsArray.length === 0) {
          toast.error('Uploaded Excel file contains no data rows.');
          return;
        }

        // Extract column names from first row
        const detectedHeaders = Object.keys(rowsArray[0]).filter((h) => h !== '#' && h !== '__rowNum__');
        if (detectedHeaders.length === 0) {
          toast.error('No valid columns found in Excel file.');
          return;
        }

        const newCols = detectedHeaders.map((header) => {
          const isStatus = header.toLowerCase().includes('status');
          const uniqueVals = Array.from(new Set(rowsArray.map((r) => String(r[header] || '').trim()))).filter(Boolean);
          const isSelect = isStatus || (uniqueVals.length > 0 && uniqueVals.length <= 5);
          return {
            name: header,
            type: isSelect ? 'select' : 'text',
            options: isSelect ? (uniqueVals.length > 0 ? uniqueVals : ['Active', 'Inactive']) : [],
          };
        });

        const parsedRows = rowsArray.map((r, idx) => {
          const rowObj = { id: `row-${Date.now()}-${idx}` };
          detectedHeaders.forEach((h) => {
            rowObj[h] = r[h] !== undefined ? String(r[h]) : '';
          });
          return rowObj;
        });

        setTableColumns(newCols);
        setExistingRows(parsedRows);
        toast.success(`Imported ${newCols.length} columns and ${parsedRows.length} rows from Excel!`);
      } catch (err) {
        console.error('Excel parse error:', err);
        toast.error('Failed to parse Excel file. Ensure it is a valid .xlsx, .xls, or .csv.');
      } finally {
        if (excelFileInputRef.current) {
          excelFileInputRef.current.value = '';
        }
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error('Guideline Title is required.');
      return;
    }

    let payloadContent;
    if (contentType === 'table') {
      if (tableColumns.length === 0) {
        toast.error('Please configure at least one column for the dynamic table.');
        return;
      }
      payloadContent = {
        columns: tableColumns,
        rows: existingRows || [],
      };
    } else {
      const cleanContent = content.trim();
      if (!cleanContent || cleanContent === '<p><br></p>') {
        toast.error('Guideline content cannot be empty.');
        return;
      }
      payloadContent = cleanContent;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        title: cleanTitle,
        category: 'general',
        contentType,
        content: payloadContent,
        status: 'active',
      };

      if (isEditing) {
        await updateGuide(guideId, payload);
        toast.success(`Guideline "${cleanTitle}" updated successfully!`);
      } else {
        await createGuide(payload);
        toast.success(`Guideline "${cleanTitle}" created successfully!`);
      }

      navigate(backUrl);
    } catch (err) {
      console.error('Error saving guideline:', err);
      toast.error(err?.response?.data?.message || 'Failed to save guideline.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-3">
        <Icon name="sync" size={32} className="animate-spin text-primary" />
        <p className="text-sm font-semibold text-on-surface-variant">Loading Guideline details...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1080px] mx-auto space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-outline-variant/30">
        <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => navigate(backUrl)}
            className="p-2 rounded-xl bg-white border border-outline-variant/30 text-on-surface hover:bg-surface-container transition-all cursor-pointer shadow-2xs flex items-center gap-1.5 text-xs font-semibold flex-shrink-0"
          >
            <Icon name="arrow_back" size={16} />
            <span>Back</span>
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-2xl font-bold text-on-surface flex items-center gap-2">
              <Icon name={isEditing ? 'edit_note' : 'add_box'} size={24} className="text-primary flex-shrink-0" />
              <span className="truncate">{isEditing ? `Edit: ${title || 'Guideline'}` : 'Create Guideline'}</span>
            </h1>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Choose between Text Document or Dynamic Table configuration.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <button
            type="button"
            onClick={() => navigate(backUrl)}
            className="flex-1 sm:flex-initial px-4 py-2 text-xs font-medium rounded-lg text-on-surface-variant hover:bg-surface-container transition-all cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex-1 sm:flex-initial px-5 py-2 text-xs font-semibold bg-primary text-white rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            {isSubmitting ? (
              <>
                <Icon name="sync" size={16} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Icon name="save" size={16} />
                <span>{isEditing ? 'Update Guideline' : 'Save Guideline'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Guideline Form */}
      <div className="bg-white rounded-xl border border-outline-variant/30 p-5 sm:p-6 shadow-xs space-y-6">
        {/* Title & Type Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Title */}
          <div className="md:col-span-8 space-y-1.5">
            <label className="block text-xs font-bold text-on-surface">
              Guideline Title <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. MERN Architecture or Port & Server Registry"
              className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          {/* Type Switcher */}
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-bold text-on-surface">
              Guideline Format
            </label>
            <div className="flex h-11 p-1 bg-surface-container/40 rounded-lg border border-outline-variant/30">
              <button
                type="button"
                onClick={() => setContentType('text')}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  contentType === 'text'
                    ? 'bg-white text-primary shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Icon name="article" size={16} />
                <span>Text</span>
              </button>
              <button
                type="button"
                onClick={() => setContentType('table')}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                  contentType === 'table'
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <Icon name="table_chart" size={16} />
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Table Column Configuration */}
        {contentType === 'table' ? (
          <div className="space-y-4 pt-2 border-t border-outline-variant/20">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
                  <Icon name="view_column" size={18} className="text-primary" />
                  <span>Dynamic Table Columns ({tableColumns.length})</span>
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Configure columns, reorder positions, and set data types (text or selection dropdowns).
                </p>
              </div>

              {/* Excel Format & Import Actions */}
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  ref={excelFileInputRef}
                  onChange={handleImportExcelFile}
                  accept=".xlsx, .xls, .csv"
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={handleDownloadExcelFormat}
                  className="h-9 px-3 rounded-lg text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-300 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Download template in Excel format with current column headers"
                >
                  <Icon name="table_chart" size={15} />
                  <span>Excel Format</span>
                </button>

                <button
                  type="button"
                  onClick={() => excelFileInputRef.current?.click()}
                  className="h-9 px-3 rounded-lg text-xs font-semibold bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/30 transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  title="Import columns & rows from an Excel file (.xlsx, .xls, .csv)"
                >
                  <Icon name="upload" size={15} />
                  <span>Import Excel</span>
                </button>
              </div>
            </div>

            {/* Current Columns List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {tableColumns.map((col, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 rounded-xl bg-surface-container/20 border border-outline-variant/30 hover:border-primary/40 transition-colors shadow-2xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs text-on-surface truncate">
                        {col.name}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded font-semibold uppercase ${
                          col.type === 'select'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {col.type}
                      </span>
                    </div>
                    {col.type === 'select' && Array.isArray(col.options) && (
                      <p className="text-[10px] text-on-surface-variant/70 truncate mt-0.5">
                        {col.options.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 ml-2 flex-shrink-0">
                    {/* Move Left */}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveColumn(idx, 'left')}
                      className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-20 cursor-pointer"
                      title="Move Left"
                    >
                      <Icon name="arrow_back" size={14} />
                    </button>
                    {/* Move Right */}
                    <button
                      type="button"
                      disabled={idx === tableColumns.length - 1}
                      onClick={() => handleMoveColumn(idx, 'right')}
                      className="p-1 text-on-surface-variant hover:text-on-surface disabled:opacity-20 cursor-pointer"
                      title="Move Right"
                    >
                      <Icon name="arrow_forward" size={14} />
                    </button>
                    {/* Remove Column */}
                    <button
                      type="button"
                      onClick={() => handleRemoveColumn(idx)}
                      className="p-1 text-error/70 hover:text-error hover:bg-error/10 rounded cursor-pointer"
                      title="Remove column"
                    >
                      <Icon name="close" size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Column Box */}
            <div className="p-4 rounded-xl border border-dashed border-outline-variant/40 bg-surface-container/10 space-y-3">
              <h4 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                Add New Column
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5 space-y-1">
                  <label className="text-[11px] font-semibold text-on-surface-variant">
                    Column Name
                  </label>
                  <input
                    type="text"
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="e.g. Environment, Port No, Status"
                    className="w-full h-9 bg-white border border-outline-variant/30 rounded-lg px-3 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[11px] font-semibold text-on-surface-variant">
                    Column Type
                  </label>
                  <select
                    value={newColType}
                    onChange={(e) => setNewColType(e.target.value)}
                    className="w-full h-9 bg-white border border-outline-variant/30 rounded-lg px-2.5 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary font-medium"
                  >
                    <option value="text">Text Field</option>
                    <option value="select">Dropdown Selection</option>
                  </select>
                </div>

                {newColType === 'select' && (
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] font-semibold text-on-surface-variant">
                      Options (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={newColOptionsStr}
                      onChange={(e) => setNewColOptionsStr(e.target.value)}
                      placeholder="Active, Inactive"
                      className="w-full h-9 bg-white border border-outline-variant/30 rounded-lg px-3 text-xs text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                  </div>
                )}

                <div className="sm:col-span-12 flex items-center justify-between gap-2 pt-1">
                  {newColType === 'select' && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
                      <span>Presets:</span>
                      {PRESET_OPTIONS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setNewColOptionsStr(p.options.join(', '))}
                          className="px-2 py-0.5 rounded bg-white border border-outline-variant/30 hover:border-primary text-xs cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddColumn}
                    className="ml-auto px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    <Icon name="add" size={16} />
                    <span>Add Column</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Text Editor Mode */
          <div className="space-y-1.5 pt-2 border-t border-outline-variant/20">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-on-surface">
                Guideline Content (Text Editor) <span className="text-error">*</span>
              </label>
              <span className="text-[11px] text-on-surface-variant">
                Format text, headings, bullet lists, or click "Table" to insert an editable table.
              </span>
            </div>

            <RichTextEditor
              value={content}
              onChange={setContent}
              placeholder="Write guideline content, instructions, coding standards, or insert tables..."
              minHeight={380}
            />
          </div>
        )}

        {/* Form Bottom Actions */}
        <div className="flex justify-end items-center gap-3 pt-4 border-t border-outline-variant/20">
          <button
            type="button"
            onClick={() => navigate(backUrl)}
            className="px-5 py-2.5 text-xs font-semibold rounded-lg text-on-surface-variant hover:bg-surface-container transition-all cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-xs shadow-md shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Icon name="sync" size={16} className="animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Icon name="save" size={16} />
                <span>{isEditing ? 'Update Guideline' : 'Save Guideline'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default GuideEditorPage;