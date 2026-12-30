import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { getMarkdownExcerpt, type EntryDto } from '@ai-diary/shared';
import { formatDateLabel } from '../lib/format';

interface EntryCardProps {
  entry: EntryDto;
}

export function EntryCard({ entry }: EntryCardProps) {
  const excerpt = getMarkdownExcerpt(entry.content, 130);
  const fallbackTitle =
    entry.title?.trim() || (excerpt ? getMarkdownExcerpt(entry.content, 22) : '无题日记');
  const style = { '--cat-color': entry.category.color } as CSSProperties;

  return (
    <article className="entry-card" style={style}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="category-badge">
          <span className="category-dot" aria-hidden="true" />
          {entry.category.name}
        </span>
        <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-dim)' }}>
          <CalendarDays size={13} aria-hidden="true" />
          {formatDateLabel(entry.entryDate)}
        </span>
        <span className="text-xs" style={{ color: 'var(--text-dim)' }}>
          {entry.wordCount} 字
        </span>
      </div>

      <Link to={`/diary/${entry.id}`} className="entry-card-title">
        {fallbackTitle}
      </Link>

      {excerpt && <p className="entry-card-excerpt">{excerpt}</p>}

      {entry.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {entry.tags.map((tag) => (
            <span key={tag} className="tag-chip">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
