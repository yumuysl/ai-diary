import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore, type ToastKind } from '../stores/toast-store';

function ToastIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'success') return <CheckCircle2 style={{ color: 'var(--success)' }} />;
  if (kind === 'error') return <XCircle style={{ color: 'var(--danger)' }} />;
  return <Info style={{ color: 'var(--accent)' }} />;
}

export function ToastViewport() {
  const toasts = useToastStore((state) => state.toasts);
  const dismiss = useToastStore((state) => state.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((item) => (
        <div
          key={item.id}
          className={`toast-item ${item.kind}`}
          role={item.kind === 'error' ? 'alert' : 'status'}
        >
          <ToastIcon kind={item.kind} />
          <div className="toast-body">
            <div className="toast-title">{item.title}</div>
            {item.description && <div className="toast-desc">{item.description}</div>}
          </div>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 34, height: 34, border: '0', background: 'transparent' }}
            aria-label="关闭提示"
            onClick={() => dismiss(item.id)}
          >
            <X />
          </button>
        </div>
      ))}
    </div>
  );
}
