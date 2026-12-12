import React, { useState } from 'react';
import Icon from './Icon';

/**
 * Normalizes raw HTML or text description, preserving line breaks
 * and decoding common HTML entities.
 */
export const normalizeDescription = (raw) => {
  if (!raw || typeof raw !== 'string') return '';

  let str = raw;

  // Convert HTML line breaks and block elements to newlines
  str = str
    .replace(/<img[^>]*>/gi, '')
    .replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    // Collapse horizontal whitespace (spaces, tabs) but preserve newlines
    .replace(/[^\S\r\n]+/g, ' ');

  // If text has numbers collapsed by single spaces (e.g. "...functionality. 2. **About Us Page:**..."),
  // split them onto separate lines.
  str = str.replace(/(?<=\S)\s+(?=(?:(?:\d+[\.\)])|(?:[•\-\*]))\s+)/g, '\n');

  // Normalize excessive consecutive newlines
  return str.replace(/\n{3,}/g, '\n\n').trim();
};

/**
 * Converts any description into clean formatted plain text with newlines.
 * Ideal for copy-to-clipboard or WhatsApp/Email messaging.
 */
export const formatDescriptionToText = (raw) => {
  const normalized = normalizeDescription(raw);
  return normalized;
};

/**
 * Checks if a description contains actual text content.
 */
export const hasMeaningfulDescription = (raw) => {
  if (!raw || typeof raw !== 'string') return false;
  const cleaned = raw.replace(/<[^>]*>/g, '').trim();
  return cleaned.length > 0;
};

/**
 * Renders inline markdown bold (**bold**) and italic (*italic*) tokens.
 */
export const renderMarkdownInline = (text) => {
  if (!text) return null;

  // Match **bold** or *italic*
  const parts = text.split(/(\*\*[\s\S]*?\*\*|\*[\s\S]*?\*)/g);

  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={index} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return (
        <em key={index} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={index}>{part}</span>;
  });
};

/**
 * Parses normalized text into structured items:
 * - Numbered items (1. Item...)
 * - Bullet items (- Item or • Item)
 * - Plain text / paragraph blocks
 */
export const parseDescriptionItems = (text) => {
  if (!text) return [];

  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items = [];

  rawLines.forEach((line) => {
    // Numbered item: e.g. "1. Fix active menu" or "1) Fix active menu"
    const numberMatch = line.match(/^(\d+)[\.\)]\s*(.*)$/);
    if (numberMatch) {
      items.push({
        type: 'number',
        num: numberMatch[1],
        text: numberMatch[2] || ''
      });
      return;
    }

    // Bullet item: e.g. "- Fix active menu" or "• Fix active menu" or "* Fix active menu"
    const bulletMatch = line.match(/^[•\-\*]\s+(.*)$/);
    if (bulletMatch) {
      items.push({
        type: 'bullet',
        text: bulletMatch[1] || ''
      });
      return;
    }

    // Regular line / paragraph
    items.push({
      type: 'text',
      text: line
    });
  });

  return items;
};

/**
 * Reusable component to render task descriptions cleanly with proper
 * ordering, numbered pills, inline markdown bolding, and copy functionality.
 */
const FormattedTaskDescription = ({
  content,
  emptyText = 'No additional task description provided.',
  className = '',
  showCopyButton = true
}) => {
  const [copied, setCopied] = useState(false);
  const normalized = normalizeDescription(content);

  if (!normalized) {
    return (
      <div className={`text-slate-400 italic text-xs ${className}`}>
        {emptyText}
      </div>
    );
  }

  const items = parseDescriptionItems(normalized);
  const hasNumberedItems = items.some((item) => item.type === 'number');

  const handleCopy = (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(normalized).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className={`relative group/desc ${className}`}>
      {showCopyButton && (
        <div className="absolute top-2 right-2 z-10 opacity-80 group-hover/desc:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 bg-white/90 hover:bg-white text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md text-[11px] font-medium shadow-2xs backdrop-blur-xs transition-all cursor-pointer"
            title="Copy formatted description"
          >
            <Icon name={copied ? 'check' : 'content_copy'} size={12} className={copied ? 'text-emerald-600' : 'text-slate-400'} />
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      )}

      {hasNumberedItems ? (
        <ol className="space-y-2 list-none p-0 m-0">
          {items.map((item, idx) => {
            if (item.type === 'number') {
              return (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-white/80 transition-colors border border-transparent hover:border-slate-200/60"
                >
                  <span className="shrink-0 min-w-[24px] h-[24px] px-1.5 rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700 font-bold text-xs flex items-center justify-center mt-0.5 select-none shadow-2xs">
                    {item.num}
                  </span>
                  <div className="flex-1 min-w-0 text-xs text-slate-700 leading-relaxed pt-0.5 break-words">
                    {renderMarkdownInline(item.text)}
                  </div>
                </li>
              );
            }

            if (item.type === 'bullet') {
              return (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-white/80 transition-colors border border-transparent hover:border-slate-200/60"
                >
                  <span className="shrink-0 w-2 h-2 rounded-full bg-indigo-500 mt-2 ml-2" />
                  <div className="flex-1 min-w-0 text-xs text-slate-700 leading-relaxed break-words">
                    {renderMarkdownInline(item.text)}
                  </div>
                </li>
              );
            }

            return (
              <li key={idx} className="p-1 text-xs text-slate-700 leading-relaxed break-words">
                {renderMarkdownInline(item.text)}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
          {items.map((item, idx) => (
            <p key={idx} className="break-words">
              {renderMarkdownInline(item.text)}
            </p>
          ))}
        </div>
      )}
    </div>
  );
};

export default FormattedTaskDescription;
