import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Card } from '../components/ui/Card';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-8">
      <Card className="surface-enter flex w-full max-w-lg flex-col items-center gap-4 px-6 py-10 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-muted-foreground">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-xs font-medium tracking-[0.18em] text-secondary">404</p>
          <h2 className="font-display text-2xl font-semibold leading-8 text-foreground">
            页面不存在
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            您访问的页面可能已被移动或不存在，请检查地址或返回管理后台首页。
          </p>
        </div>
        <Link
          to="/dashboard"
          className="mt-2 inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card transition-state hover:bg-primary-hover"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回数据仪表盘
        </Link>
      </Card>
    </div>
  );
}

export default NotFoundPage;
