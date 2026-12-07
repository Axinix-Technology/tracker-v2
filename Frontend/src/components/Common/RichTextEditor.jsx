import React, { useEffect, useRef } from 'react';
import {
  Bold, Italic, Underline, Strikethrough,
  List, ListOrdered, Quote, Code, Link2, RemoveFormatting
} from 'lucide-react';

export default function RichTextEditor({ value = '', onChange, placeholder = 'Write something…', className = '' }) {
  const editorRef = useRef(null);
  const lastHtmlRef = useRef(value || '');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if ((value || '') !== lastHtmlRef.current && el.innerHTML !== (value || '')) {
      el.innerHTML = value || '';
      lastHtmlRef.current = value || '';
    }
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML === '<br>' ? '' : el.innerHTML;
    lastHtmlRef.current = html;
    onChange?.(html);
  };

  const exec = (cmd, arg = null) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, arg);
    emitChange();
  };

  const handleLink = () => {
    const url = window.prompt('Enter URL (https://...)');
    if (url && /^https?:\/\//i.test(url.trim())) {
      exec('createLink', url.trim());
    }
  };

  const toolbarButtons = [
    { icon: Bold, title: 'Bold', onClick: () => exec('bold') },
    { icon: Italic, title: 'Italic', onClick: () => exec('italic') },
    { icon: Underline, title: 'Underline', onClick: () => exec('underline') },
    { icon: Strikethrough, title: 'Strikethrough', onClick: () => exec('strikeThrough') },
    { icon: ListOrdered, title: 'Numbered List', onClick: () => exec('insertOrderedList') },
    { icon: List, title: 'Bullet List', onClick: () => exec('insertUnorderedList') },
    { icon: Quote, title: 'Quote', onClick: () => exec('formatBlock', 'blockquote') },
    { icon: Code, title: 'Code Block', onClick: () => exec('formatBlock', 'pre') },
    { icon: Link2, title: 'Insert Link', onClick: handleLink },
    { icon: RemoveFormatting, title: 'Clear Formatting', onClick: () => exec('removeFormat') },
  ];

  const isEmpty = !value || value === '<p><br></p>' || value === '<br>';

  return (
    <div className={`rounded-xl border border-[var(--tracker-border)] bg-[var(--tracker-surface)] overflow-hidden ${className}`}>
      <div className="relative">
        {isEmpty && (
          <div className="pointer-events-none absolute top-3 left-3.5 text-sm text-[var(--tracker-ink-subtle)] select-none">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          className="min-h-[110px] max-h-[280px] overflow-y-auto px-3.5 py-3 text-sm text-[var(--tracker-ink)] outline-none prose prose-sm max-w-none"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 border-t border-[var(--tracker-border-soft)] bg-[var(--tracker-surface-1)]">
        {toolbarButtons.map(({ icon: Icon, title, onClick }) => (
          <button
            key={title}
            type="button"
            title={title}
            onMouseDown={(e) => { e.preventDefault(); onClick(); }}
            className="p-1.5 rounded-md text-[var(--tracker-ink-muted)] hover:text-[var(--tracker-ink)] hover:bg-[var(--tracker-surface-2)] transition-colors cursor-pointer"
          >
            <Icon size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}
