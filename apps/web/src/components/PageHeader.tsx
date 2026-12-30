import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  backLink?: { to: string; label: string };
}

export function PageHeader({ eyebrow, title, description, actions, backLink }: PageHeaderProps) {
  return (
    <header className="mb-5 flex flex-col gap-3 sm:mb-6">
      {backLink && (
        <Link
          to={backLink.to}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-bold no-underline"
          style={{ color: 'var(--text-muted)' }}
        >
          <ArrowLeft size={16} />
          {backLink.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
          <h1 className="glitch-title page-title" data-text={title}>
            {title}
          </h1>
          {description && (
            <p className="muted mt-1.5 mb-0 max-w-3xl text-sm leading-relaxed sm:text-base">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
