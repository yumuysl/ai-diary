import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/StateViews';

export function NotFoundPage() {
  return (
    <div>
      <PageHeader eyebrow="ERR//404" title="页面走丢了" description="信号在这一页中断了。" />
      <EmptyState
        title="404 · 未找到页面"
        description="你访问的地址不存在，或者已经被移动。"
        action={
          <Link to="/" className="btn btn-primary btn-sm">
            <Home size={16} aria-hidden="true" />
            回到今日首页
          </Link>
        }
      />
    </div>
  );
}
