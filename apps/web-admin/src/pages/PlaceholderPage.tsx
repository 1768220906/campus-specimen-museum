import { Link } from 'react-router-dom';
import { ArrowLeft, Blocks, Construction, ShieldCheck } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';

export interface PlaceholderPageProps {
  title: string;
  prototype: string;
  batch: string;
  description: string;
  permissions: string[];
}

export function PlaceholderPage({
  title,
  prototype,
  batch,
  description,
  permissions,
}: PlaceholderPageProps) {
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-1.5">
        <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
          {batch} · {prototype}
        </span>
        <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground">
          {title}
        </h2>
        <p className="text-sm leading-[22px] text-muted-foreground">{description}</p>
      </section>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <Construction className="h-4 w-4 text-primary" aria-hidden="true" />
              页面占位 · 待后续批次实现
            </CardTitle>
            <CardDescription>
              WA-1 已完成登录认证、RBAC 权限框架、AppShell 布局与数据仪表盘；本模块将在后续批次（{batch}）中替换为完整业务页面。
            </CardDescription>
          </div>
          <Badge variant="secondary" size="sm" dot>
            {prototype}
          </Badge>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 pt-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-low/70 p-4">
              <Blocks className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-foreground">后续批次范围</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  将接入对应模块 API 服务、TanStack Query 查询、列表筛选、表单与审核弹窗。
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-low/70 p-4">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-foreground">访问所需权限码</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {permissions.map((code) => (
                    <code
                      key={code}
                      className="rounded-sm border border-outline-variant bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                    >
                      {code}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div>
            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-outline-variant bg-card px-4 text-sm font-medium text-foreground shadow-card transition-state hover:bg-surface-low"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              返回数据仪表盘
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default PlaceholderPage;
