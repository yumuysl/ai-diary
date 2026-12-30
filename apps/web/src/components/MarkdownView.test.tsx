import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownView } from './MarkdownView';

const SAMPLE_MARKDOWN = `# 日记标题

> [!NOTE]
> 这是一条提示块内容。

> [!WARNING]
> 这是一条警告块内容。

- [x] 已完成的任务
- [ ] 未完成的任务

| 列 1 | 列 2 |
| --- | --- |
| A | B |

这是行内公式 $E=mc^2$。

$$
a^2 + b^2 = c^2
$$

\`\`\`ts
const ok: boolean = true;
\`\`\`

[外部链接](https://example.com/docs) 与 [危险链接](javascript:alert(1))。

<script>window.__xss = 1</script>
<img src="x" onerror="window.__xss = 2" />
`;

describe('MarkdownView', () => {
  it('renders Markdown extensions: GFM, KaTeX, highlight and callouts', () => {
    const { container } = render(<MarkdownView content={SAMPLE_MARKDOWN} />);

    expect(container.querySelector('.callout-note')).not.toBeNull();
    expect(container.querySelector('.callout-warning')).not.toBeNull();
    expect(container.textContent).toContain('这是一条提示块内容');
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelectorAll('input[type="checkbox"]')).toHaveLength(2);
    expect(container.querySelector('input[type="checkbox"]')).toBeChecked();
    expect(container.querySelector('.katex')).not.toBeNull();
    expect(container.querySelector('.hljs-keyword')).not.toBeNull();
  });

  it('sanitizes raw HTML, event handlers and javascript URLs', () => {
    const { container } = render(<MarkdownView content={SAMPLE_MARKDOWN} />);

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('[onerror]')).toBeNull();
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.innerHTML).not.toContain('javascript:alert');
    expect(container.innerHTML).not.toContain('<script');

    const links = Array.from(container.querySelectorAll('a'));
    const external = links.find((link) => link.textContent === '外部链接');
    expect(external).toBeDefined();
    expect(external).toHaveAttribute('href', 'https://example.com/docs');
    expect(external).toHaveAttribute('target', '_blank');
    expect(external?.getAttribute('rel')).toContain('noopener');
  });

  it('renders an empty container safely for empty content', () => {
    const { container } = render(<MarkdownView content="" />);
    expect(container.querySelector('.markdown-body')).not.toBeNull();
    expect(container.textContent).toBe('');
  });
});
