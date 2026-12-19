import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages?: number;
  onChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  showPageSize?: boolean;
  className?: string;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildPageTokens(current: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  if (current <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-right', totalPages];
  }

  if (current >= totalPages - 3) {
    return [
      1,
      'ellipsis-left',
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [1, 'ellipsis-left', current - 1, current, current + 1, 'ellipsis-right', totalPages];
}

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  showPageSize = true,
  className,
}: PaginationProps) {
  const resolvedTotalPages = Math.max(1, totalPages ?? Math.ceil(total / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), resolvedTotalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);
  const tokens = buildPageTokens(safePage, resolvedTotalPages);

  const navButtonClass =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-xs font-medium transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40';

  return (
    <nav
      aria-label="分页导航"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant px-4 py-3',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="numeric-tabular">
          第 {start}-{end} 条 / 共 {total} 条
        </span>
        {showPageSize && onPageSizeChange ? (
          <label className="inline-flex items-center gap-1.5">
            <span>每页</span>
            <select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className="h-8 rounded-md border border-outline-variant bg-surface-low px-2 text-xs text-foreground transition-state focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              aria-label="每页显示条数"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option} 条
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(safePage - 1)}
          disabled={safePage <= 1}
          className={cn(
            navButtonClass,
            'border-outline-variant bg-card text-foreground hover:bg-surface-low',
          )}
          aria-label="上一页"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {tokens.map((token) =>
          typeof token === 'number' ? (
            <button
              key={token}
              type="button"
              onClick={() => {
                if (token !== safePage) onChange(token);
              }}
              aria-current={token === safePage ? 'page' : undefined}
              className={cn(
                navButtonClass,
                token === safePage
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-outline-variant bg-card text-foreground hover:bg-surface-low',
              )}
            >
              {token}
            </button>
          ) : (
            <span
              key={token}
              className="inline-flex h-8 w-6 items-center justify-center text-xs text-outline"
              aria-hidden="true"
            >
              ···
            </span>
          ),
        )}

        <button
          type="button"
          onClick={() => onChange(safePage + 1)}
          disabled={safePage >= resolvedTotalPages}
          className={cn(
            navButtonClass,
            'border-outline-variant bg-card text-foreground hover:bg-surface-low',
          )}
          aria-label="下一页"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
