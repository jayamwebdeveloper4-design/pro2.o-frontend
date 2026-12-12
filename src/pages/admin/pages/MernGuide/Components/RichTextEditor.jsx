import React, { useEffect, useRef, useState, useCallback } from 'react';
import Icon from '../../../../../components/Icon';

const RichTextEditor = ({
  value = '',
  onChange,
  placeholder = 'Write guideline content, instructions, procedures, or tables...',
  minHeight = 350,
}) => {
  const editorRef = useRef(null);
  const selectionRef = useRef(null);
  const isInternalChange = useRef(false);

  const [activeCommands, setActiveCommands] = useState({});
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [stats, setStats] = useState({ words: 0, chars: 0 });

  /* ---------------------------------------------------------
     Word & Character Statistics
  --------------------------------------------------------- */
  const updateStats = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const text = (editor.innerText || '').replace(/\u200B/g, '').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const chars = text.length;
    setStats({ words, chars });
  }, []);

  /* ---------------------------------------------------------
     Sync value from parent
  --------------------------------------------------------- */
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;

    const nextValue = value || '';
    if (editor.innerHTML !== nextValue && !isInternalChange.current) {
      editor.innerHTML = nextValue;
      updateStats();
    }
    isInternalChange.current = false;
  }, [value, updateStats]);

  /* ---------------------------------------------------------
     Fullscreen ESC handling & scroll lock
  --------------------------------------------------------- */
  useEffect(() => {
    if (!isFullscreen) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDownGlobal = (e) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDownGlobal);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDownGlobal);
    };
  }, [isFullscreen]);

  /* ---------------------------------------------------------
     Selection Management
  --------------------------------------------------------- */
  const saveSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return;

    selectionRef.current = range.cloneRange();
  };

  const restoreSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection) return;

    let range = selectionRef.current;
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }

    selection.removeAllRanges();
    selection.addRange(range);
  };

  /* ---------------------------------------------------------
     Update Active Toolbar Commands
  --------------------------------------------------------- */
  const updateActiveCommands = () => {
    const editor = editorRef.current;
    if (!editor || !editor.contains(document.activeElement)) return;

    const commands = ['bold', 'italic', 'underline', 'strikeThrough', 'justifyLeft', 'justifyCenter', 'justifyRight', 'insertUnorderedList', 'insertOrderedList'];
    const state = {};

    commands.forEach((cmd) => {
      try {
        state[cmd] = document.queryCommandState(cmd);
      } catch {
        state[cmd] = false;
      }
    });

    try {
      const block = (document.queryCommandValue('formatBlock') || '').toLowerCase();
      if (block.includes('h1')) state['formatBlock:h1'] = true;
      if (block.includes('h2')) state['formatBlock:h2'] = true;
    } catch {
      // ignore
    }

    setActiveCommands(state);
  };

  /* ---------------------------------------------------------
     Handle Editor Input
  --------------------------------------------------------- */
  const handleInput = () => {
    if (!editorRef.current) return;
    isInternalChange.current = true;
    const html = editorRef.current.innerHTML;
    if (onChange) {
      onChange(html);
    }
    updateStats();
  };

  /* ---------------------------------------------------------
     Execute Command
  --------------------------------------------------------- */
  const applyCommand = (command, value = null) => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    restoreSelection();

    try {
      document.execCommand(command, false, value);
    } catch (err) {
      console.error(`Failed to execute ${command}`, err);
    }

    saveSelection();
    handleInput();
    requestAnimationFrame(updateActiveCommands);
  };

  /* ---------------------------------------------------------
     Insert Table
  --------------------------------------------------------- */
  const handleInsertTable = () => {
    const editor = editorRef.current;
    if (!editor) return;

    editor.focus();
    restoreSelection();

    const tableHTML = `
      <table class="guideline-table" style="width:100%; border-collapse:collapse; margin: 16px 0; border: 1px solid #e2e8f0; font-size: 13px;">
        <thead>
          <tr style="background-color: #f8fafc; border-bottom: 2px solid #cbd5e1;">
            <th style="border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; font-weight: 600; color: #1e293b;">Header 1</th>
            <th style="border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; font-weight: 600; color: #1e293b;">Header 2</th>
            <th style="border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; font-weight: 600; color: #1e293b;">Header 3</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 1 Col 1</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 1 Col 2</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 1 Col 3</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; background-color: #fafafa;">
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 2 Col 1</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 2 Col 2</td>
            <td style="border: 1px solid #cbd5e1; padding: 8px 12px; color: #334155;">Row 2 Col 3</td>
          </tr>
        </tbody>
      </table>
      <p><br></p>
    `;

    try {
      document.execCommand('insertHTML', false, tableHTML);
    } catch {
      // Fallback
      const range = selectionRef.current || window.getSelection()?.getRangeAt(0);
      if (range) {
        range.deleteContents();
        const div = document.createElement('div');
        div.innerHTML = tableHTML;
        range.insertNode(div);
      }
    }

    saveSelection();
    handleInput();
  };

  /* ---------------------------------------------------------
     Keyboard Shortcuts
  --------------------------------------------------------- */
  const handleKeyDown = (e) => {
    const modifier = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (e.key === 'Tab') {
      e.preventDefault();
      applyCommand(e.shiftKey ? 'outdent' : 'indent');
      return;
    }

    if (e.key === 'F11' || (modifier && e.shiftKey && key === 'f')) {
      e.preventDefault();
      setIsFullscreen((prev) => !prev);
      return;
    }

    if (modifier && !e.shiftKey && key === 'b') {
      e.preventDefault();
      applyCommand('bold');
      return;
    }
    if (modifier && !e.shiftKey && key === 'i') {
      e.preventDefault();
      applyCommand('italic');
      return;
    }
    if (modifier && !e.shiftKey && key === 'u') {
      e.preventDefault();
      applyCommand('underline');
      return;
    }
  };

  /* ---------------------------------------------------------
     Toolbar Groups
  --------------------------------------------------------- */
  const buttonGroups = [
    {
      id: 'history',
      buttons: [
        { icon: 'undo', label: 'Undo (Ctrl+Z)', command: 'undo' },
        { icon: 'redo', label: 'Redo (Ctrl+Y)', command: 'redo' },
      ],
    },
    {
      id: 'formatting',
      buttons: [
        { icon: 'format_bold', label: 'Bold (Ctrl+B)', command: 'bold' },
        { icon: 'format_italic', label: 'Italic (Ctrl+I)', command: 'italic' },
        { icon: 'format_underlined', label: 'Underline (Ctrl+U)', command: 'underline' },
        { icon: 'format_strikethrough', label: 'Strikethrough', command: 'strikeThrough' },
      ],
    },
    {
      id: 'headings',
      buttons: [
        { icon: 'looks_one', label: 'Heading 1', command: 'formatBlock', value: 'h1' },
        { icon: 'looks_two', label: 'Heading 2', command: 'formatBlock', value: 'h2' },
      ],
    },
    {
      id: 'lists',
      buttons: [
        { icon: 'format_list_bulleted', label: 'Bullet List', command: 'insertUnorderedList' },
        { icon: 'format_list_numbered', label: 'Numbered List', command: 'insertOrderedList' },
      ],
    },
    {
      id: 'align',
      buttons: [
        { icon: 'format_align_left', label: 'Align Left', command: 'justifyLeft' },
        { icon: 'format_align_center', label: 'Align Center', command: 'justifyCenter' },
        { icon: 'format_align_right', label: 'Align Right', command: 'justifyRight' },
      ],
    },
    {
      id: 'tools',
      buttons: [
        { icon: 'format_clear', label: 'Clear Formatting', command: 'removeFormat' },
      ],
    },
  ];

  return (
    <div
      className={`w-full transition-all duration-200 ${isFullscreen
          ? 'fixed inset-0 z-[9999] flex h-screen w-screen flex-col overflow-hidden bg-slate-100'
          : 'relative flex flex-col w-full overflow-hidden rounded-xl border border-outline-variant/40 bg-white shadow-2xs'
        }`}
    >
      {/* TOOLBAR */}
      <div
        className={`flex flex-wrap items-center justify-between gap-1.5 border-b border-outline-variant/30 bg-surface-container/20 px-3 py-2 select-none sticky top-0 z-20 backdrop-blur-xs ${isFullscreen ? 'px-6 py-2.5 shadow-xs' : ''
          }`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {buttonGroups.map((group, gIdx) => (
            <React.Fragment key={group.id}>
              {gIdx > 0 && <div className="h-4 w-[1px] bg-outline-variant/40 mx-1 self-center" />}
              <div className="flex items-center gap-0.5">
                {group.buttons.map((btn) => {
                  const cmdKey = btn.command + (btn.value ? `:${btn.value}` : '');
                  const isActive = !!activeCommands[cmdKey];
                  return (
                    <button
                      key={btn.label}
                      type="button"
                      title={btn.label}
                      aria-label={btn.label}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        saveSelection();
                      }}
                      onClick={() => applyCommand(btn.command, btn.value || null)}
                      className={`flex h-7.5 min-w-[30px] cursor-pointer items-center justify-center rounded-md border px-1.5 transition-all text-xs focus:outline-none ${isActive
                          ? 'border-primary bg-primary text-white shadow-2xs'
                          : 'border-transparent bg-transparent text-on-surface-variant hover:border-outline-variant/40 hover:bg-white hover:text-on-surface'
                        }`}
                    >
                      <Icon name={btn.icon} size={16} />
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}

          {/* Insert Table Button */}
          <div className="h-4 w-[1px] bg-outline-variant/40 mx-1 self-center" />
          <button
            type="button"
            title="Insert Table"
            aria-label="Insert Table"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={handleInsertTable}
            className="flex h-7.5 cursor-pointer items-center gap-1.5 rounded-md border border-outline-variant/40 bg-white px-2.5 transition-all text-xs font-medium text-on-surface hover:bg-primary/10 hover:text-primary hover:border-primary/40"
          >
            <Icon name="table_chart" size={16} className="text-primary" />
            <span>Table</span>
          </button>
        </div>

        {/* Word Count & Fullscreen Button */}
        <div className="flex items-center gap-2 ml-auto">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-on-surface-variant/80 bg-surface-container/60 px-2 py-0.5 rounded border border-outline-variant/20">
            <span>{stats.words} words</span>
            <span className="text-outline-variant">•</span>
            <span>{stats.chars} chars</span>
          </div>

          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Fullscreen'}
            className="flex items-center gap-1 h-7.5 px-2 rounded-md border border-outline-variant/40 bg-white text-xs text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all cursor-pointer"
          >
            <Icon name={isFullscreen ? 'fullscreen_exit' : 'fullscreen'} size={16} />
            <span className="hidden md:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* DOCUMENT CANVAS */}
      <div
        onClick={() => editorRef.current?.focus()}
        className={`relative flex-1 w-full overflow-y-auto cursor-text transition-colors ${isFullscreen ? 'bg-slate-200/90 py-8 px-4 sm:px-8' : 'bg-surface-container/10 p-4'
          }`}
        style={{
          minHeight: isFullscreen ? '100%' : `${minHeight}px`,
          maxHeight: isFullscreen ? 'none' : '520px',
        }}
      >
        <div className="flex justify-center w-full min-h-full">
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Guideline text editor"
            spellCheck={true}
            data-placeholder={placeholder}
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onKeyUp={saveSelection}
            onMouseUp={saveSelection}
            onFocus={() => {
              saveSelection();
              updateActiveCommands();
            }}
            onBlur={saveSelection}
            className={`w-full bg-white text-on-surface shadow-xs outline-none cursor-text transition-all rounded-lg border border-outline-variant/30 p-5 sm:p-7 text-sm leading-relaxed ${isFullscreen ? 'max-w-4xl min-h-[900px] shadow-lg' : 'min-h-[300px]'
              }
              /* Placeholder */
              empty:before:content-[attr(data-placeholder)]
              empty:before:pointer-events-none
              empty:before:text-on-surface-variant/50

              /* Typography Styles */
              [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-on-surface [&_h1]:my-3
              [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-on-surface [&_h2]:my-2.5
              [&_p]:my-2 [&_p]:leading-relaxed
              [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2
              [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2
              [&_li]:my-1
              [&_strong]:font-bold [&_em]:italic
              [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:bg-primary/5 [&_blockquote]:py-1.5 [&_blockquote]:pl-4 [&_blockquote]:my-3 [&_blockquote]:italic
              [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_table]:border [&_table]:border-outline-variant/40
              [&_th]:border [&_th]:border-outline-variant/40 [&_th]:bg-surface-container/50 [&_th]:p-2.5 [&_th]:text-left [&_th]:font-semibold
              [&_td]:border [&_td]:border-outline-variant/40 [&_td]:p-2.5
            `}
          />
        </div>
      </div>
    </div>
  );
};

export default RichTextEditor;
