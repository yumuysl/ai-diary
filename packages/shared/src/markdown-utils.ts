/**
 * 将 Markdown 粗略转为纯文本，用于摘要、字数统计与列表预览。
 * 不追求完整解析 Markdown，只移除常见标记并保留可读文本。
 */
export function markdownToPlainText(markdown: string): string {
  if (!markdown) return '';
  return markdown
    .replace(/^\s*---\s*\n[\s\S]*?\n---\s*\n?/, '')
    .replace(/\[!(NOTE|TIP|WARNING|IMPORTANT)\]/gi, ' ')
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/~~~[^\n]*\n?/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/gm, ' ')
    .replace(/[*_~]/g, '')
    .replace(/\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getMarkdownExcerpt(markdown: string, maxLength = 120): string {
  const text = markdownToPlainText(markdown);
  const characters = Array.from(text);
  if (characters.length <= maxLength) return text;
  return `${characters.slice(0, maxLength).join('').trimEnd()}…`;
}

/** 去除 Markdown 标记和空白后的字符数（中文按字计）。 */
export function computeWordCount(markdown: string): number {
  const plain = markdownToPlainText(markdown);
  const compact = plain.replace(/\s+/g, '');
  return Array.from(compact).length;
}
