import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import Icon from "../../../../components/Icon";
import { uploadTaskImage } from "../../../../api/projectService";

const RechtextEditor = ({
    value = "",
    onChange,
    placeholder = "Write something...",
    minHeight = 220,
    maxHeight = "350px",
    onImageUploaded = null,
    showImageButton = true,
    allowFullscreen = true,
    className = "",
}) => {
    const editorRef = useRef(null);
    const canvasRef = useRef(null);
    const selectionRef = useRef(null);
    const imageInputRef = useRef(null);

    const [activeCommands, setActiveCommands] = useState({});
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isUploadingImage, setIsUploadingImage] = useState(false);
    const [stats, setStats] = useState({ words: 0, chars: 0 });

    /* ---------------------------------------------------------
       Update Word & Character Counts
    --------------------------------------------------------- */
    const updateStats = useCallback(() => {
        const editor = editorRef.current;
        if (!editor) return;
        const text = (editor.innerText || "").replace(/\u200B/g, "").trim();
        const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
        const chars = text.length;
        setStats({ words, chars });
    }, []);

    /* ---------------------------------------------------------
       Sync value from parent and across portal toggles
    --------------------------------------------------------- */
    const syncEditorContent = useCallback(() => {
        const editor = editorRef.current;
        if (!editor) return;

        const nextValue = value || "";
        if (editor.innerHTML !== nextValue) {
            editor.innerHTML = nextValue;
        }
        updateStats();
    }, [value, updateStats]);

    useLayoutEffect(() => {
        syncEditorContent();
    }, [syncEditorContent, isFullscreen]);

    useEffect(() => {
        syncEditorContent();
    }, [syncEditorContent]);

    /* ---------------------------------------------------------
       Lock Body Scroll & Listen to ESC in Fullscreen Mode
    --------------------------------------------------------- */
    useEffect(() => {
        if (!isFullscreen) return;

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDownGlobal = (event) => {
            if (event.key === "Escape") {
                if (editorRef.current && onChange) {
                    onChange(editorRef.current.innerHTML);
                }
                setIsFullscreen(false);
            }
        };

        window.addEventListener("keydown", handleKeyDownGlobal);

        return () => {
            document.body.style.overflow = originalOverflow;
            window.removeEventListener("keydown", handleKeyDownGlobal);
        };
    }, [isFullscreen, onChange]);

    /* ---------------------------------------------------------
       Save current selection
    --------------------------------------------------------- */
    const saveSelection = () => {
        const editor = editorRef.current;
        const selection = window.getSelection();

        if (!editor || !selection || selection.rangeCount === 0) {
            return;
        }

        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) {
            return;
        }

        selectionRef.current = range.cloneRange();
    };

    /* ---------------------------------------------------------
       Restore previous selection
    --------------------------------------------------------- */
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
       Check active toolbar commands
    --------------------------------------------------------- */
    const updateActiveCommands = () => {
        const editor = editorRef.current;
        if (!editor) return;

        if (!editor.contains(document.activeElement)) {
            return;
        }

        const state = {};
        const commands = [
            "bold",
            "italic",
            "underline",
            "strikeThrough",
            "insertUnorderedList",
            "insertOrderedList",
            "justifyLeft",
            "justifyCenter",
            "justifyRight",
        ];

        commands.forEach((command) => {
            try {
                state[command] = document.queryCommandState(command);
            } catch {
                state[command] = false;
            }
        });

        /* Heading state */
        try {
            const block = document
                .queryCommandValue("formatBlock")
                .replace(/[<>]/g, "")
                .toLowerCase();

            state["formatBlock:h1"] = block === "h1";
            state["formatBlock:h2"] = block === "h2";
        } catch {
            state["formatBlock:h1"] = false;
            state["formatBlock:h2"] = false;
        }

        setActiveCommands(state);
    };

    /* ---------------------------------------------------------
       Selection change listener
    --------------------------------------------------------- */
    useEffect(() => {
        const handleSelectionChange = () => {
            updateActiveCommands();
        };

        document.addEventListener("selectionchange", handleSelectionChange);
        return () => {
            document.removeEventListener("selectionchange", handleSelectionChange);
        };
    }, []);

    /* ---------------------------------------------------------
       Editor input
    --------------------------------------------------------- */
    const handleInput = () => {
        const editor = editorRef.current;
        if (!editor) return;

        const html = editor.innerHTML;
        if (onChange) {
            onChange(html);
        }

        saveSelection();
        updateActiveCommands();
        updateStats();
    };

    /* ---------------------------------------------------------
       Execute editor command
    --------------------------------------------------------- */
    const applyCommand = (command, commandValue = null) => {
        const editor = editorRef.current;
        if (!editor) return;

        editor.focus();
        restoreSelection();

        try {
            const executed = document.execCommand(command, false, commandValue);

            if (
                !executed &&
                (command === "insertUnorderedList" || command === "insertOrderedList")
            ) {
                const listTag = command === "insertOrderedList" ? "ol" : "ul";
                document.execCommand(
                    "insertHTML",
                    false,
                    `<${listTag}><li><br></li></${listTag}>`
                );
            }
        } catch (error) {
            console.error(`Failed to execute ${command}`, error);
        }

        saveSelection();
        handleInput();

        requestAnimationFrame(() => {
            updateActiveCommands();
        });
    };

    /* ---------------------------------------------------------
       Image Upload and Insertion
    --------------------------------------------------------- */
    const uploadAndInsertImage = async (file) => {
        if (!file) return;
        try {
            setIsUploadingImage(true);
            const res = await uploadTaskImage(file);
            if (res && res.success && res.url) {
                const fullUrl = res.url.startsWith("http")
                    ? res.url
                    : `${import.meta.env.VITE_IMAGE_URL || "http://localhost:5000"}${res.url}`;

                editorRef.current?.focus();
                restoreSelection();

                const imgHtml = `<p><img src="${fullUrl}" data-relative-url="${res.url}" alt="Task image" style="max-width: 100%; max-height: 400px; object-fit: contain; border-radius: 8px; margin: 8px 0; display: block;" /></p><p><br></p>`;
                let executed = false;
                try {
                    executed = document.execCommand("insertHTML", false, imgHtml);
                } catch {
                    executed = false;
                }

                if (!executed && editorRef.current) {
                    editorRef.current.innerHTML = (editorRef.current.innerHTML || "") + imgHtml;
                }

                saveSelection();
                handleInput();
                if (onImageUploaded) {
                    onImageUploaded(res.url);
                }
            }
        } catch (err) {
            console.error("Failed to upload image in editor:", err);
        } finally {
            setIsUploadingImage(false);
        }
    };

    const handleImageFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (file) {
            await uploadAndInsertImage(file);
        }
        e.target.value = "";
    };

    const handlePaste = async (event) => {
        const items = event.clipboardData?.items;
        if (!items) return;

        for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.indexOf("image") !== -1) {
                event.preventDefault();
                event.stopPropagation();
                const file = items[i].getAsFile();
                if (file) {
                    await uploadAndInsertImage(file);
                }
                return;
            }
        }
    };

    /* ---------------------------------------------------------
       Keyboard shortcuts
    --------------------------------------------------------- */
    const handleKeyDown = (event) => {
        const modifier = event.ctrlKey || event.metaKey;
        const key = event.key.toLowerCase();
        const isShift = event.shiftKey;
        const isAlt = event.altKey;

        /* Tab / Shift+Tab for Indent / Outdent */
        if (event.key === "Tab") {
            event.preventDefault();
            if (isShift) {
                applyCommand("outdent");
            } else {
                applyCommand("indent");
            }
            return;
        }

        /* F11 or Ctrl/Cmd + Shift + F for Fullscreen */
        if (
            allowFullscreen &&
            (event.key === "F11" || (modifier && isShift && key === "f"))
        ) {
            event.preventDefault();
            toggleFullscreen();
            return;
        }

        /* -----------------------------------------------
           Alignment Shortcuts: Left, Center, Right
        ----------------------------------------------- */
        /* Align Left: Ctrl+Shift+L or Ctrl+L */
        if (modifier && (key === "l" || (isShift && key === "l"))) {
            event.preventDefault();
            applyCommand("justifyLeft");
            return;
        }

        /* Align Center: Ctrl+Shift+E or Ctrl+E */
        if (modifier && (key === "e" || (isShift && key === "e"))) {
            event.preventDefault();
            applyCommand("justifyCenter");
            return;
        }

        /* Align Right: Ctrl+Shift+R or Ctrl+R */
        if (modifier && (key === "r" || (isShift && key === "r"))) {
            event.preventDefault();
            applyCommand("justifyRight");
            return;
        }

        /* -----------------------------------------------
           Formatting Shortcuts: Bold, Italic, Underline, Strikethrough
        ----------------------------------------------- */
        /* Bold: Ctrl/Cmd + B */
        if (modifier && !isShift && !isAlt && key === "b") {
            event.preventDefault();
            applyCommand("bold");
            return;
        }

        /* Italic: Ctrl/Cmd + I */
        if (modifier && !isShift && !isAlt && key === "i") {
            event.preventDefault();
            applyCommand("italic");
            return;
        }

        /* Underline: Ctrl/Cmd + U */
        if (modifier && !isShift && !isAlt && key === "u") {
            event.preventDefault();
            applyCommand("underline");
            return;
        }

        /* Strikethrough: Ctrl+Shift+X or Ctrl+Shift+S or Alt+Shift+5 */
        if (
            (modifier && isShift && (key === "x" || key === "s")) ||
            (isAlt && isShift && event.key === "5")
        ) {
            event.preventDefault();
            applyCommand("strikeThrough");
            return;
        }

        /* -----------------------------------------------
           Heading Shortcuts: H1, H2, Paragraph
        ----------------------------------------------- */
        /* Heading 1: Ctrl+Alt+1 or Ctrl+Shift+1 */
        if (
            (modifier && isAlt && event.key === "1") ||
            (modifier && isShift && (event.key === "1" || event.key === "!"))
        ) {
            event.preventDefault();
            applyCommand("formatBlock", "h1");
            return;
        }

        /* Heading 2: Ctrl+Alt+2 or Ctrl+Shift+2 */
        if (
            (modifier && isAlt && event.key === "2") ||
            (modifier && isShift && (event.key === "2" || event.key === "@"))
        ) {
            event.preventDefault();
            applyCommand("formatBlock", "h2");
            return;
        }

        /* Normal Paragraph: Ctrl+Alt+0 or Ctrl+Shift+0 */
        if (
            (modifier && isAlt && event.key === "0") ||
            (modifier && isShift && (event.key === "0" || event.key === ")"))
        ) {
            event.preventDefault();
            applyCommand("formatBlock", "p");
            return;
        }

        /* -----------------------------------------------
           List Shortcuts: Bullet List, Numbered List
        ----------------------------------------------- */
        /* Bulleted list: Ctrl+Shift+8 or Ctrl+Shift+B */
        if (
            modifier &&
            isShift &&
            (event.key === "8" || event.key === "*" || key === "b")
        ) {
            event.preventDefault();
            applyCommand("insertUnorderedList");
            return;
        }

        /* Numbered list: Ctrl+Shift+7 or Ctrl+Shift+N */
        if (
            modifier &&
            isShift &&
            (event.key === "7" || event.key === "&" || key === "n")
        ) {
            event.preventDefault();
            applyCommand("insertOrderedList");
            return;
        }

        /* -----------------------------------------------
           Clear Formatting: Ctrl+\ or Ctrl+Shift+C
        ----------------------------------------------- */
        if (
            (modifier && event.key === "\\") ||
            (modifier && isShift && key === "c")
        ) {
            event.preventDefault();
            applyCommand("removeFormat");
            return;
        }
    };

    /* ---------------------------------------------------------
       Toggle Fullscreen
    --------------------------------------------------------- */
    const toggleFullscreen = () => {
        if (!allowFullscreen && !isFullscreen) return;
        if (editorRef.current && onChange) {
            onChange(editorRef.current.innerHTML);
        }
        setIsFullscreen((prev) => !prev);
        setTimeout(() => {
            if (editorRef.current) {
                if (value && editorRef.current.innerHTML !== value) {
                    editorRef.current.innerHTML = value;
                }
                editorRef.current.focus();
            }
        }, 50);
    };

    /* ---------------------------------------------------------
       Toolbar Button Groups
    --------------------------------------------------------- */
    const buttonGroups = [
        {
            id: "formatting",
            buttons: [
                { icon: "format_bold", label: "Bold (Ctrl+B)", command: "bold" },
                { icon: "format_italic", label: "Italic (Ctrl+I)", command: "italic" },
                { icon: "format_underlined", label: "Underline (Ctrl+U)", command: "underline" },
                { icon: "format_strikethrough", label: "Strikethrough (Ctrl+Shift+X)", command: "strikeThrough" },
            ],
        },
        {
            id: "headings",
            buttons: [
                { icon: "looks_one", label: "Heading 1 (Ctrl+Alt+1)", command: "formatBlock", value: "h1" },
                { icon: "looks_two", label: "Heading 2 (Ctrl+Alt+2)", command: "formatBlock", value: "h2" },
            ],
        },
        {
            id: "lists",
            buttons: [
                { icon: "format_list_bulleted", label: "Bulleted list (Ctrl+Shift+8)", command: "insertUnorderedList" },
                { icon: "format_list_numbered", label: "Numbered list (Ctrl+Shift+7)", command: "insertOrderedList" },
            ],
        },
        {
            id: "align",
            buttons: [
                { icon: "format_align_left", label: "Align left (Ctrl+Shift+L / Ctrl+L)", command: "justifyLeft" },
                { icon: "format_align_center", label: "Align center (Ctrl+Shift+E / Ctrl+E)", command: "justifyCenter" },
                { icon: "format_align_right", label: "Align right (Ctrl+Shift+R / Ctrl+R)", command: "justifyRight" },
            ],
        },
        {
            id: "tools",
            buttons: [
                { icon: "format_clear", label: "Clear formatting (Ctrl+\\)", command: "removeFormat" },
            ],
        },
        ...(showImageButton
            ? [
                  {
                      id: "media",
                      buttons: [
                          {
                              icon: "image",
                              label: "Insert Image",
                              isCustom: true,
                              onClick: () => imageInputRef.current?.click(),
                          },
                      ],
                  },
              ]
            : []),
    ];

    const renderToolbarButton = (button) => {
        if (button.isCustom) {
            return (
                <button
                    key={`${button.id || button.label}`}
                    type="button"
                    title={button.label}
                    aria-label={button.label}
                    disabled={isUploadingImage}
                    onClick={button.onClick}
                    className="flex h-7 sm:h-8 min-w-[28px] sm:min-w-[32px] cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-gray-700 hover:border-gray-300 hover:bg-white hover:text-gray-900 px-1.5 sm:px-2 transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
                >
                    {isUploadingImage ? (
                        <Icon name="schedule" size={16} className="animate-spin text-primary" />
                    ) : (
                        <Icon name={button.icon} size={16} />
                    )}
                </button>
            );
        }

        const commandKey = button.command + (button.value ? `:${button.value}` : "");
        const isActive = !!activeCommands[commandKey];

        return (
            <button
                key={`${button.command}-${button.label}`}
                type="button"
                title={button.label}
                aria-label={button.label}
                aria-pressed={isActive}
                onMouseDown={(event) => {
                    event.preventDefault();
                    saveSelection();
                }}
                onClick={() => {
                    applyCommand(button.command, button.value || null);
                }}
                className={`
                    flex h-7 sm:h-8 min-w-[28px] sm:min-w-[32px]
                    cursor-pointer
                    items-center
                    justify-center
                    rounded-md
                    border
                    px-1.5 sm:px-2
                    transition-all
                    duration-150
                    focus:outline-none
                    focus:ring-2
                    focus:ring-primary/30
                    ${
                        isActive
                            ? "border-primary bg-primary text-white shadow-xs"
                            : "border-transparent bg-transparent text-gray-700 hover:border-gray-300 hover:bg-white hover:text-gray-900"
                    }
                `}
            >
                <Icon name={button.icon} size={16} />
            </button>
        );
    };

    /* ---------------------------------------------------------
       FULLSCREEN MODE: Exact Admin Document Page Experience
    --------------------------------------------------------- */
    if (isFullscreen) {
        return createPortal(
            <div className="fixed inset-0 z-[99999] flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
                {/* TOOLBAR */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-300 bg-white/95 px-6 py-2.5 select-none sticky top-0 z-20 backdrop-blur-xs shadow-sm">
                    {/* Formatting Tools */}
                    <div className="flex flex-wrap items-center gap-1">
                        {buttonGroups.map((group, groupIdx) => (
                            <React.Fragment key={group.id}>
                                {groupIdx > 0 && (
                                    <div className="h-5 w-[1px] bg-gray-300 mx-1 self-center" />
                                )}
                                <div className="flex items-center gap-0.5">
                                    {group.buttons.map(renderToolbarButton)}
                                </div>
                            </React.Fragment>
                        ))}
                    </div>

                    {/* Right side: Word Count & Fullscreen Button */}
                    <div className="flex items-center gap-2 ml-auto">
                        <div className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-gray-500 bg-gray-100 px-2.5 py-1 rounded-md border border-gray-200">
                            <span>{stats.words} {stats.words === 1 ? "word" : "words"}</span>
                            <span className="text-gray-300">•</span>
                            <span>{stats.chars} {stats.chars === 1 ? "char" : "chars"}</span>
                        </div>

                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            title="Exit Fullscreen (Esc)"
                            aria-label="Exit Fullscreen"
                            className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold transition-all duration-150 cursor-pointer shadow-2xs group bg-primary text-white border-primary hover:brightness-110"
                        >
                            <Icon
                                name="fullscreen_exit"
                                size={18}
                                className="transition-transform group-hover:scale-110"
                            />
                            <span className="hidden sm:inline">Exit Fullscreen</span>
                            <kbd className="hidden md:inline-block ml-0.5 px-1 py-0.2 text-[10px] font-mono bg-white/20 rounded border border-white/30 text-white">
                                Esc
                            </kbd>
                        </button>
                    </div>
                </div>

                {/* SCROLLABLE DOCUMENT CANVAS */}
                <div
                    ref={canvasRef}
                    onClick={(event) => {
                        if (
                            event.target === canvasRef.current ||
                            event.target?.dataset?.canvas === "true"
                        ) {
                            editorRef.current?.focus();
                        }
                    }}
                    className="relative flex-1 w-full overflow-y-auto overscroll-contain cursor-text transition-colors bg-slate-200/90 py-8 px-4 sm:px-8 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-400/50 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400/80"
                    style={{
                        height: "100%",
                        maxHeight: "none",
                        overscrollBehavior: "contain",
                    }}
                >
                    <div
                        data-canvas="true"
                        className="flex justify-center w-full min-h-full pb-6"
                    >
                        <div
                            ref={editorRef}
                            contentEditable
                            suppressContentEditableWarning
                            role="textbox"
                            aria-multiline="true"
                            aria-label="Rich text editor"
                            spellCheck={true}
                            data-placeholder={placeholder}
                            onInput={handleInput}
                            onKeyDown={handleKeyDown}
                            onPaste={handlePaste}
                            onKeyUp={saveSelection}
                            onMouseUp={saveSelection}
                            onFocus={() => {
                                saveSelection();
                                updateActiveCommands();
                            }}
                            onBlur={saveSelection}
                            className="w-full bg-white text-gray-800 shadow-xl outline-none cursor-text transition-all rounded-sm border border-gray-300/80 max-w-[850px] min-h-[960px] px-8 sm:px-14 py-10 sm:py-14 text-base leading-8 empty:before:content-[attr(data-placeholder)] empty:before:pointer-events-none empty:before:text-gray-400 [&_h1]:mb-3 [&_h1]:mt-4 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:leading-tight [&_h1]:text-gray-900 [&_h2]:mb-2 [&_h2]:mt-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:leading-tight [&_h2]:text-gray-900 [&_p]:my-1.5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/50 [&_blockquote]:bg-primary/5 [&_blockquote]:py-1.5 [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:rounded-r [&_strong]:font-bold [&_em]:italic"
                            style={{
                                minHeight: "960px",
                                overflowWrap: "anywhere",
                                whiteSpace: "normal",
                            }}
                        />
                    </div>
                </div>

                {/* FOOTER STATUS BAR (Fullscreen Mode) */}
                <div className="flex items-center justify-between border-t border-gray-300 bg-white px-6 py-2 text-xs text-gray-500 select-none">
                    <span className="flex items-center gap-2">
                        <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="font-medium text-gray-700">Document Mode (Fullscreen)</span>
                    </span>
                    <span className="flex items-center gap-3">
                        <span>{stats.words} words</span>
                        <span>{stats.chars} characters</span>
                        <span className="text-gray-400">|</span>
                        <span className="text-gray-500">Press <kbd className="px-1 py-0.5 rounded bg-gray-100 border text-[11px] font-mono">Esc</kbd> to exit</span>
                    </span>
                </div>

                {/* Hidden image input */}
                <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageFileSelect}
                />
            </div>,
            document.body
        );
    }

    /* ---------------------------------------------------------
       INLINE / IN-MODAL MODE: Clean, responsive embedded editor
    --------------------------------------------------------- */
    return (
        <div
            className={`
                relative flex flex-col w-full h-full rounded-xl border border-outline-variant/30 bg-white overflow-hidden shadow-2xs
                focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-all
                ${className}
            `}
            style={{
                minHeight: `${minHeight}px`,
            }}
        >
            {/* =================================================
                INLINE TOOLBAR
            ================================================= */}
            <div className="flex flex-wrap items-center justify-between gap-1 border-b border-outline-variant/20 bg-slate-50/90 px-2 py-1.5 select-none shrink-0 backdrop-blur-xs">
                {/* Formatting Tools */}
                <div className="flex flex-wrap items-center gap-0.5">
                    {buttonGroups.map((group, groupIdx) => (
                        <React.Fragment key={group.id}>
                            {groupIdx > 0 && (
                                <div className="h-4 w-[1px] bg-gray-300 mx-1 self-center" />
                            )}
                            <div className="flex items-center gap-0.5">
                                {group.buttons.map(renderToolbarButton)}
                            </div>
                        </React.Fragment>
                    ))}
                </div>

                {/* Right side: Word Count & Fullscreen Toggle (Only if allowFullscreen is true) */}
                {allowFullscreen && (
                    <div className="flex items-center gap-1.5 ml-auto">
                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            title="Open in Fullscreen (F11 / Ctrl+Shift+F)"
                            aria-label="Fullscreen"
                            className="flex items-center gap-1 h-7 sm:h-8 px-2 rounded-md border border-slate-300/80 bg-white text-slate-700 hover:border-primary/50 hover:bg-primary/5 hover:text-primary text-xs font-semibold transition-all duration-150 cursor-pointer shadow-2xs group"
                        >
                            <Icon name="fullscreen" size={16} className="text-slate-600 group-hover:text-primary transition-transform group-hover:scale-110" />
                            <span className="text-[11px] font-bold">Fullscreen</span>
                        </button>
                    </div>
                )}
            </div>

            {/* =================================================
                INLINE EDITABLE CONTENT AREA
            ================================================= */}
            <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label="Rich text editor"
                spellCheck={true}
                data-placeholder={placeholder}
                onInput={handleInput}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                onKeyUp={saveSelection}
                onMouseUp={saveSelection}
                onFocus={() => {
                    saveSelection();
                    updateActiveCommands();
                }}
                onBlur={saveSelection}
                className="w-full flex-1 p-3.5 bg-white text-slate-800 text-sm leading-6 outline-none overflow-y-auto cursor-text empty:before:content-[attr(data-placeholder)] empty:before:pointer-events-none empty:before:text-gray-400 [&_h1]:mb-2 [&_h1]:mt-2.5 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-gray-900 [&_h2]:mb-1.5 [&_h2]:mt-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-gray-900 [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5 [&_a]:text-primary [&_a]:underline [&_blockquote]:my-2 [&_blockquote]:border-l-4 [&_blockquote]:border-primary/50 [&_blockquote]:bg-primary/5 [&_blockquote]:py-1 [&_blockquote]:pl-3 [&_blockquote]:italic [&_strong]:font-bold [&_em]:italic [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-gray-300 hover:[&::-webkit-scrollbar-thumb]:bg-gray-400"
                style={{
                    minHeight: `${Math.max(minHeight - 44, 150)}px`,
                    maxHeight: maxHeight || "350px",
                    overflowWrap: "anywhere",
                    whiteSpace: "normal",
                }}
            />

            {/* Hidden image input */}
            <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileSelect}
            />
        </div>
    );
};

export default RechtextEditor;
