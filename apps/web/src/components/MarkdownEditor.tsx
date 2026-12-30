import { useMemo, useRef, useState } from 'react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { computeWordCount } from '@ai-diary/shared';
import { useResolvedTheme } from '../lib/hooks';
import { cn } from '../lib/cn';
import { MarkdownView } from './MarkdownView';

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
}

type MobileView = 'edit' | 'preview';

export function MarkdownEditor({ value, onChange }: MarkdownEditorProps) {
  const editorRef = useRef<ReactCodeMirrorRef>(null);
  const [mobileView, setMobileView] = useState<MobileView>('edit');
  const resolvedTheme = useResolvedTheme();
  const wordCount = useMemo(() => computeWordCount(value), [value]);
  const extensions = useMemo(() => [markdown()], []);

  const insertInline = (before: string, after: string, placeholder: string) => {
    const view = editorRef.current?.view;
    if (!view) {
      onChange(`${value}${before}${placeholder}${after}`);
      return;
    }
    const { from, to } = view.state.selection.main;
    const selected = view.state.sliceDoc(from, to) || placeholder;
    const insert = `${before}${selected}${after}`;
    view.dispatch({
      changes: { from, to, insert },
      selection: {
        anchor: from + before.length,
        head: from + before.length + selected.length,
      },
    });
    view.focus();
  };

  const prefixLines = (prefix: string) => {
    const view = editorRef.current?.view;
    if (!view) {
      onChange(`${prefix}${value}`);
      return;
    }
    const { from, to } = view.state.selection.main;
    const startLine = view.state.doc.lineAt(from).number;
    const endLine = view.state.doc.lineAt(to).number;
    const changes: { from: number; insert: string }[] = [];
    for (let lineNumber = startLine; lineNumber <= endLine; lineNumber += 1) {
      const line = view.state.doc.line(lineNumber);
      changes.push({ from: line.from, insert: prefix });
    }
    view.dispatch({ changes });
    view.focus();
  };

  const insertBlock = (block: string) => {
    const view = editorRef.current?.view;
    if (!view) {
      onChange(`${value}\n\n${block}\n`);
      return;
    }
    const { from, to } = view.state.selection.main;
    const beforeText = from > 0 ? '\n\n' : '';
    const afterText = '\n\n';
    const insert = `${beforeText}${block}${afterText}`;
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + insert.length },
    });
    view.focus();
  };

  const tools: { label: string; title: string; onClick: () => void }[] = [
    { label: 'H2', title: '二级标题', onClick: () => prefixLines('## ') },
    { label: 'B', title: '加粗', onClick: () => insertInline('**', '**', '加粗文字') },
    { label: 'I', title: '斜体', onClick: () => insertInline('*', '*', '斜体文字') },
    { label: '列表', title: '无序列表', onClick: () => prefixLines('- ') },
    { label: '任务', title: '任务列表', onClick: () => prefixLines('- [ ] ') },
    { label: '引用', title: '引用块', onClick: () => prefixLines('> ') },
    {
      label: '代码',
      title: '代码块',
      onClick: () => insertBlock('```\n在这里输入代码\n```'),
    },
    {
      label: '链接',
      title: '插入链接',
      onClick: () => insertInline('[', '](https://)', '链接文字'),
    },
    {
      label: '表格',
      title: '插入表格',
      onClick: () =>
        insertBlock('| 列 1 | 列 2 |\n| --- | --- |\n| 内容 | 内容 |'),
    },
    { label: '公式', title: '插入数学公式', onClick: () => insertInline('$', '$', 'E = mc^2') },
    {
      label: '提示',
      title: '插入提示块',
      onClick: () => insertBlock('> [!NOTE]\n> 在这里输入提示内容'),
    },
  ];

  return (
    <div className="editor-shell">
      <div
        className={cn('editor-toolbar', mobileView === 'preview' && 'editor-toolbar-concealed')}
        role="toolbar"
        aria-label="Markdown 编辑工具栏"
      >
        {tools.map((tool) => (
          <button
            key={tool.label}
            type="button"
            className="editor-tool-btn"
            title={tool.title}
            aria-label={tool.title}
            onClick={tool.onClick}
          >
            {tool.label}
          </button>
        ))}
      </div>

      <div className="editor-mobile-tabs" role="tablist" aria-label="编辑与预览切换">
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'edit'}
          className={cn('editor-tab-btn', mobileView === 'edit' && 'active')}
          onClick={() => setMobileView('edit')}
        >
          编辑
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'preview'}
          className={cn('editor-tab-btn', mobileView === 'preview' && 'active')}
          onClick={() => setMobileView('preview')}
        >
          预览
        </button>
      </div>

      <div className="grid md:grid-cols-2">
        <div className={cn('editor-pane min-w-0', mobileView === 'preview' && 'hidden md:block')}>
          <div className="editor-cm-wrap">
            <CodeMirror
              ref={editorRef}
              value={value}
              onChange={onChange}
              extensions={extensions}
              theme={resolvedTheme}
              height="380px"
              basicSetup={{
                lineNumbers: false,
                foldGutter: false,
                autocompletion: false,
                highlightActiveLine: true,
                highlightActiveLineGutter: false,
              }}
              placeholder="写下今天发生的事、此刻的想法，或输入 Markdown……"
              aria-label="日记正文 Markdown 编辑器"
            />
          </div>
        </div>
        <div
          className={cn(
            'editor-pane editor-preview-pane min-w-0 md:border-l md:border-[color:var(--border)]',
            mobileView === 'edit' && 'hidden md:block',
          )}
          aria-label="Markdown 预览"
        >
          {value.trim().length > 0 ? (
            <MarkdownView content={value} />
          ) : (
            <p className="dim m-0 text-sm">预览区会在这里显示渲染后的 Markdown 内容。</p>
          )}
        </div>
      </div>

      <div className="editor-status-bar">
        <span>Markdown · {wordCount} 字</span>
        <span className="hidden sm:inline">支持 GFM / 公式 / 代码高亮 / 提示块</span>
      </div>
    </div>
  );
}
