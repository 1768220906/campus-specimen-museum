import { useEffect, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  History,
  PackagePlus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Wrench,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminApi,
  type AdjustmentType,
  type AnomalyStatus,
  type AnomalyType,
  type BalanceType,
  type InventoryAdjustPayload,
  type InventoryAnomalyItem,
  type InventoryInboundPayload,
  type InventoryItem,
} from '../services/adminApi';
import { ApiError, getApiErrorMessage, getApiFieldErrors } from '../lib/http';
import {
  cn,
  formatDateTime,
  formatNumber,
  generateIdempotencyKey,
} from '../lib/utils';
import { Badge, type BadgeVariant } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Pagination } from '../components/ui/Pagination';
import {
  EmptyState,
  ErrorState,
  ForbiddenState,
  LoadingState,
} from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';

type InventoryTab = 'ledger' | 'logs' | 'anomalies';

const INVENTORY_TABS: Array<{ key: InventoryTab; label: string; icon: LucideIcon }> = [
  { key: 'ledger', label: '当前库存台账', icon: Boxes },
  { key: 'logs', label: '库存变动流水', icon: History },
  { key: 'anomalies', label: '异常损坏/丢失记录', icon: AlertTriangle },
];

const BALANCE_TYPE_LABEL: Record<string, string> = {
  total: '馆藏总数',
  available: '可借库存',
  borrowed: '当前借出',
  abnormal_pending: '异常待处理',
};

const CHANGE_TYPE_LABEL: Record<string, string> = {
  inbound: '入库',
  create_initial: '建账初始入库',
  adjustment_increase: '调整增加',
  adjustment_decrease: '调整减少',
  increase: '增加',
  decrease: '减少',
  transfer_to_abnormal: '转入异常',
  repair_complete: '修复完成',
  scrap_writeoff: '报废核销',
  borrow_lend: '借出',
  borrow_return_good: '归还入库',
  borrow_return_damaged: '归还损坏',
  borrow_return_lost: '归还丢失',
};

const ANOMALY_TYPE_META: Record<AnomalyType, { label: string; variant: BadgeVariant }> = {
  damaged: { label: '损坏', variant: 'warning' },
  lost: { label: '丢失', variant: 'danger' },
};

const ANOMALY_STATUS_META: Record<AnomalyStatus, { label: string; variant: BadgeVariant }> = {
  pending_repair: { label: '待处理', variant: 'warning' },
  repaired: { label: '已修复', variant: 'success' },
  scrapped: { label: '已核销', variant: 'neutral' },
  registered: { label: '已登记', variant: 'primary' },
};

const SOURCE_TYPE_LABEL: Record<string, string> = {
  borrow_return: '借用归还',
  inventory_adjustment: '库存调整',
};

const ADJUSTMENT_OPTIONS: Array<{
  value: AdjustmentType;
  label: string;
  hint: string;
}> = [
  { value: 'increase', label: '增加库存', hint: '增加馆藏总数与可借库存' },
  { value: 'decrease', label: '减少库存', hint: '减少馆藏总数与可借库存' },
  {
    value: 'transfer_to_abnormal',
    label: '转入异常待处理',
    hint: '从可借库存转入异常待处理，并生成异常记录',
  },
];

function mapApiFieldErrors(error: unknown): Record<string, string> {
  const raw = getApiFieldErrors(error);
  const mapped: Record<string, string> = {};
  Object.entries(raw).forEach(([key, messages]) => {
    if (messages && messages[0]) {
      mapped[key] = messages[0];
    }
  });
  return mapped;
}

function StockSnapshot({ item }: { item: InventoryItem }) {
  const counters = [
    { label: '馆藏总数', value: item.total_quantity, valueClass: 'text-foreground' },
    { label: '可借库存', value: item.available_quantity, valueClass: 'text-success' },
    { label: '当前借出', value: item.borrowed_quantity, valueClass: 'text-foreground' },
    {
      label: '异常待处理',
      value: item.abnormal_pending_quantity,
      valueClass:
        item.abnormal_pending_quantity > 0 ? 'text-destructive' : 'text-muted-foreground',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 rounded-md border border-outline-variant bg-surface-low/70 p-3 sm:grid-cols-4">
      {counters.map((counter) => (
        <div key={counter.label} className="flex flex-col gap-0.5">
          <span className="text-[11px] leading-4 text-muted-foreground">{counter.label}</span>
          <span
            className={cn(
              'numeric-tabular font-mono text-sm font-semibold',
              counter.valueClass,
            )}
          >
            {formatNumber(counter.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function InventoryPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<InventoryTab>('ledger');

  /* Ledger tab state */
  const [ledgerKeywordInput, setLedgerKeywordInput] = useState('');
  const [ledgerKeyword, setLedgerKeyword] = useState('');
  const [ledgerCategoryId, setLedgerCategoryId] = useState('');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState(10);

  /* Logs tab state */
  const [logsBalanceType, setLogsBalanceType] = useState<'all' | BalanceType>('all');
  const [logsOperationNoInput, setLogsOperationNoInput] = useState('');
  const [logsOperationNo, setLogsOperationNo] = useState('');
  const [logsPage, setLogsPage] = useState(1);
  const [logsPageSize, setLogsPageSize] = useState(10);

  /* Anomalies tab state */
  const [anomalyType, setAnomalyType] = useState<'all' | AnomalyType>('all');
  const [anomalyStatus, setAnomalyStatus] = useState<'all' | AnomalyStatus>('all');
  const [anomaliesPage, setAnomaliesPage] = useState(1);
  const [anomaliesPageSize, setAnomaliesPageSize] = useState(10);

  /* Inbound modal state */
  const [inboundOpen, setInboundOpen] = useState(false);
  const [inboundForm, setInboundForm] = useState({
    specimen_id: '',
    quantity: '',
    reason: '',
  });
  const [inboundErrors, setInboundErrors] = useState<Record<string, string>>({});
  const inboundKeyRef = useRef('');

  /* Adjustment modal state */
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState<{
    specimen_id: string;
    adjustment_type: AdjustmentType;
    quantity: string;
    reason: string;
  }>({
    specimen_id: '',
    adjustment_type: 'increase',
    quantity: '',
    reason: '',
  });
  const [adjustErrors, setAdjustErrors] = useState<Record<string, string>>({});
  const adjustKeyRef = useRef('');

  /* Anomaly processing modal state */
  const [anomalyTarget, setAnomalyTarget] = useState<InventoryAnomalyItem | null>(null);
  const [anomalyNote, setAnomalyNote] = useState('');
  const [anomalyErrors, setAnomalyErrors] = useState<Record<string, string>>({});
  const anomalyKeysRef = useRef({ repair: '', scrap: '' });

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLedgerKeyword(ledgerKeywordInput.trim());
      setLedgerPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [ledgerKeywordInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLogsOperationNo(logsOperationNoInput.trim());
      setLogsPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [logsOperationNoInput]);

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'specimen-categories', 'options'],
    queryFn: () => adminApi.specimenCategories.list({ page: 1, page_size: 100 }),
    staleTime: 60_000,
  });

  const ledgerQuery = useQuery({
    queryKey: [
      'admin',
      'inventory',
      'list',
      { ledgerPage, ledgerPageSize, ledgerKeyword, ledgerCategoryId },
    ],
    queryFn: () =>
      adminApi.inventory.list({
        page: ledgerPage,
        page_size: ledgerPageSize,
        keyword: ledgerKeyword || undefined,
        category_id: ledgerCategoryId ? Number(ledgerCategoryId) : undefined,
      }),
    placeholderData: keepPreviousData,
  });

  const logsQuery = useQuery({
    queryKey: [
      'admin',
      'inventory',
      'logs',
      { logsPage, logsPageSize, logsBalanceType, logsOperationNo },
    ],
    queryFn: () =>
      adminApi.inventory.logs({
        page: logsPage,
        page_size: logsPageSize,
        balance_type: logsBalanceType === 'all' ? undefined : logsBalanceType,
        operation_no: logsOperationNo || undefined,
      }),
    enabled: activeTab === 'logs',
    placeholderData: keepPreviousData,
  });

  const anomaliesQuery = useQuery({
    queryKey: [
      'admin',
      'inventory',
      'anomalies',
      { anomaliesPage, anomaliesPageSize, anomalyType, anomalyStatus },
    ],
    queryFn: () =>
      adminApi.inventory.anomalies({
        page: anomaliesPage,
        page_size: anomaliesPageSize,
        anomaly_type: anomalyType === 'all' ? undefined : anomalyType,
        status: anomalyStatus === 'all' ? undefined : anomalyStatus,
      }),
    enabled: activeTab === 'anomalies',
    placeholderData: keepPreviousData,
  });

  const specimenOptionsQuery = useQuery({
    queryKey: ['admin', 'inventory', 'specimen-options'],
    queryFn: () => adminApi.inventory.list({ page: 1, page_size: 100 }),
    enabled: inboundOpen || adjustOpen,
    staleTime: 0,
  });

  const invalidateInventory = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'specimens'] });
    void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
  };

  const inboundMutation = useMutation({
    mutationFn: (payload: InventoryInboundPayload) =>
      adminApi.inventory.inbound(payload, inboundKeyRef.current || undefined),
    onSuccess: (result) => {
      toast.success(
        '入库登记成功',
        `操作单号 ${result.operation_no}，当前可借库存 ${result.available_quantity} 件。`,
      );
      setInboundOpen(false);
      invalidateInventory();
    },
    onError: (error) => {
      setInboundErrors(mapApiFieldErrors(error));
      toast.error('入库登记失败', getApiErrorMessage(error));
    },
  });

  const adjustMutation = useMutation({
    mutationFn: (payload: InventoryAdjustPayload) =>
      adminApi.inventory.adjust(payload, adjustKeyRef.current || undefined),
    onSuccess: (result) => {
      const anomalyPart = result.anomaly_no ? `，异常单号 ${result.anomaly_no}` : '';
      toast.success(
        '库存调整成功',
        `操作单号 ${result.operation_no}${anomalyPart}。`,
      );
      setAdjustOpen(false);
      invalidateInventory();
    },
    onError: (error) => {
      setAdjustErrors(mapApiFieldErrors(error));
      toast.error('库存调整失败', getApiErrorMessage(error));
    },
  });

  const anomalyMutation = useMutation({
    mutationFn: ({
      action,
      anomalyId,
      note,
    }: {
      action: 'repair' | 'scrap';
      anomalyId: number;
      note: string;
    }) => {
      const payload = { processing_note: note };
      return action === 'repair'
        ? adminApi.inventory.repairAnomaly(
            anomalyId,
            payload,
            anomalyKeysRef.current.repair,
          )
        : adminApi.inventory.scrapAnomaly(
            anomalyId,
            payload,
            anomalyKeysRef.current.scrap,
          );
    },
    onSuccess: (result, variables) => {
      toast.success(
        variables.action === 'repair' ? '异常已修复完成' : '异常已报废核销',
        `操作单号 ${result.operation_no}，当前可借库存 ${result.available_quantity} 件。`,
      );
      setAnomalyTarget(null);
      setAnomalyNote('');
      invalidateInventory();
    },
    onError: (error) => {
      setAnomalyErrors(mapApiFieldErrors(error));
      toast.error('异常处理失败', getApiErrorMessage(error));
    },
  });

  const openInboundModal = () => {
    setInboundForm({ specimen_id: '', quantity: '', reason: '' });
    setInboundErrors({});
    inboundKeyRef.current = generateIdempotencyKey('inv-inbound');
    setInboundOpen(true);
  };

  const openAdjustModal = () => {
    setAdjustForm({
      specimen_id: '',
      adjustment_type: 'increase',
      quantity: '',
      reason: '',
    });
    setAdjustErrors({});
    adjustKeyRef.current = generateIdempotencyKey('inv-adjust');
    setAdjustOpen(true);
  };

  const openAnomalyModal = (anomaly: InventoryAnomalyItem) => {
    setAnomalyTarget(anomaly);
    setAnomalyNote('');
    setAnomalyErrors({});
    anomalyKeysRef.current = {
      repair: generateIdempotencyKey('inv-repair'),
      scrap: generateIdempotencyKey('inv-scrap'),
    };
  };

  const submitInbound = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    const specimenId = Number(inboundForm.specimen_id);
    if (!inboundForm.specimen_id || !Number.isFinite(specimenId)) {
      errors.specimen_id = '请选择标本';
    }
    const quantity = Number(inboundForm.quantity);
    if (
      inboundForm.quantity.trim() === '' ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      errors.quantity = '请输入大于 0 的整数数量';
    }
    if (!inboundForm.reason.trim()) {
      errors.reason = '请输入入库原因';
    }
    setInboundErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    inboundMutation.mutate({
      specimen_id: specimenId,
      quantity,
      reason: inboundForm.reason.trim(),
    });
  };

  const submitAdjust = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: Record<string, string> = {};
    const specimenId = Number(adjustForm.specimen_id);
    if (!adjustForm.specimen_id || !Number.isFinite(specimenId)) {
      errors.specimen_id = '请选择标本';
    }
    const quantity = Number(adjustForm.quantity);
    if (
      adjustForm.quantity.trim() === '' ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      errors.quantity = '请输入大于 0 的整数数量';
    }
    if (!adjustForm.reason.trim()) {
      errors.reason = '请输入调整原因';
    }
    if (
      !errors.quantity &&
      adjustSelected &&
      adjustForm.adjustment_type !== 'increase' &&
      quantity > adjustSelected.available_quantity
    ) {
      errors.quantity = `数量不能超过当前可借库存（${adjustSelected.available_quantity}）`;
    }
    setAdjustErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }
    adjustMutation.mutate({
      specimen_id: specimenId,
      adjustment_type: adjustForm.adjustment_type,
      quantity,
      reason: adjustForm.reason.trim(),
    });
  };

  const submitAnomaly = (action: 'repair' | 'scrap') => {
    if (!anomalyTarget) {
      return;
    }
    const note = anomalyNote.trim();
    if (!note) {
      setAnomalyErrors({ processing_note: '请填写处理说明' });
      return;
    }
    setAnomalyErrors({});
    anomalyMutation.mutate({
      action,
      anomalyId: anomalyTarget.id,
      note,
    });
  };

  const resetLedgerFilters = () => {
    setLedgerKeywordInput('');
    setLedgerKeyword('');
    setLedgerCategoryId('');
    setLedgerPage(1);
  };

  const resetLogsFilters = () => {
    setLogsBalanceType('all');
    setLogsOperationNoInput('');
    setLogsOperationNo('');
    setLogsPage(1);
  };

  const resetAnomalyFilters = () => {
    setAnomalyType('all');
    setAnomalyStatus('all');
    setAnomaliesPage(1);
  };

  const categories = categoriesQuery.data?.items ?? [];
  const specimenOptions = specimenOptionsQuery.data?.items ?? [];
  const inboundSelected = specimenOptions.find(
    (item) => String(item.specimen_id) === inboundForm.specimen_id,
  );
  const adjustSelected = specimenOptions.find(
    (item) => String(item.specimen_id) === adjustForm.specimen_id,
  );

  const summary = ledgerQuery.data?.summary;
  const counterCards = [
    {
      label: '馆藏总数',
      value: summary?.total,
      icon: Boxes,
      iconClass: 'bg-primary/10 text-primary',
      valueClass: 'text-foreground',
    },
    {
      label: '可借库存',
      value: summary?.available,
      icon: CheckCircle2,
      iconClass: 'bg-success-container text-success',
      valueClass: 'text-success',
    },
    {
      label: '当前借出',
      value: summary?.borrowed,
      icon: ArrowLeftRight,
      iconClass: 'bg-secondary-container/50 text-secondary',
      valueClass: 'text-foreground',
    },
    {
      label: '异常待处理',
      value: summary?.abnormal_pending,
      icon: AlertTriangle,
      iconClass: 'bg-destructive-container text-destructive',
      valueClass:
        summary && summary.abnormal_pending > 0
          ? 'text-destructive'
          : 'text-foreground',
    },
  ];

  const activeRefreshing =
    activeTab === 'ledger'
      ? ledgerQuery.isFetching
      : activeTab === 'logs'
        ? logsQuery.isFetching
        : anomaliesQuery.isFetching;

  const refreshActiveTab = () => {
    if (activeTab === 'ledger') {
      void ledgerQuery.refetch();
    } else if (activeTab === 'logs') {
      void logsQuery.refetch();
    } else {
      void anomaliesQuery.refetch();
    }
  };

  const renderLedgerContent = () => {
    if (ledgerQuery.isPending) {
      return (
        <LoadingState
          className="rounded-none border-0 shadow-none"
          title="正在加载库存台账…"
          description="正在获取当前标本四计数库存明细。"
        />
      );
    }
    if (ledgerQuery.isError) {
      if (ledgerQuery.error instanceof ApiError && ledgerQuery.error.isForbidden) {
        return (
          <ForbiddenState
            className="rounded-none border-0 shadow-none"
            description="当前账号无权查看库存台账，请联系超级管理员开通 inventory.view 权限。"
          />
        );
      }
      return (
        <ErrorState
          className="rounded-none border-0 shadow-none"
          description={getApiErrorMessage(ledgerQuery.error, '库存台账加载失败，请稍后重试。')}
          onRetry={() => void ledgerQuery.refetch()}
        />
      );
    }
    const items = ledgerQuery.data?.items ?? [];
    const pagination = ledgerQuery.data?.pagination;
    if (items.length === 0) {
      return (
        <EmptyState
          className="rounded-none border-0 shadow-none"
          title="暂无库存台账数据"
          description="当前筛选条件下没有匹配的标本库存记录。"
        />
      );
    }

    return (
      <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">标本编码</th>
                <th className="px-4 py-3 font-medium">标本名称</th>
                <th className="px-4 py-3 font-medium">分类</th>
                <th className="px-4 py-3 font-medium">存放位置</th>
                <th className="px-4 py-3 font-medium">馆藏总数</th>
                <th className="px-4 py-3 font-medium">可借库存</th>
                <th className="px-4 py-3 font-medium">当前借出</th>
                <th className="px-4 py-3 font-medium">异常待处理</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={item.specimen_id}
                  className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                >
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-foreground">
                      {item.specimen_code}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-foreground">{item.name}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {item.category_name || '—'}
                  </td>
                  <td className="max-w-[160px] truncate px-4 py-3 text-xs text-muted-foreground">
                    {item.storage_location || '—'}
                  </td>
                  <td className="numeric-tabular px-4 py-3 font-mono text-xs font-semibold text-foreground">
                    {formatNumber(item.total_quantity)}
                  </td>
                  <td className="numeric-tabular px-4 py-3 font-mono text-xs font-semibold text-success">
                    {formatNumber(item.available_quantity)}
                  </td>
                  <td className="numeric-tabular px-4 py-3 font-mono text-xs text-foreground">
                    {formatNumber(item.borrowed_quantity)}
                  </td>
                  <td
                    className={cn(
                      'numeric-tabular px-4 py-3 font-mono text-xs font-semibold',
                      item.abnormal_pending_quantity > 0
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(item.abnormal_pending_quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pagination ? (
          <Pagination
            page={ledgerPage}
            pageSize={ledgerPageSize}
            total={pagination.total}
            totalPages={pagination.total_pages}
            onChange={setLedgerPage}
            onPageSizeChange={(nextSize) => {
              setLedgerPageSize(nextSize);
              setLedgerPage(1);
            }}
          />
        ) : null}
      </>
    );
  };

  const renderLogsContent = () => {
    if (logsQuery.isPending) {
      return (
        <LoadingState
          className="rounded-none border-0 shadow-none"
          title="正在加载库存变动流水…"
          description="正在获取入库、调整、借还与异常处理流水记录。"
        />
      );
    }
    if (logsQuery.isError) {
      if (logsQuery.error instanceof ApiError && logsQuery.error.isForbidden) {
        return (
          <ForbiddenState
            className="rounded-none border-0 shadow-none"
            description="当前账号无权查看库存变动流水。"
          />
        );
      }
      return (
        <ErrorState
          className="rounded-none border-0 shadow-none"
          description={getApiErrorMessage(logsQuery.error, '库存流水加载失败，请稍后重试。')}
          onRetry={() => void logsQuery.refetch()}
        />
      );
    }
    const items = logsQuery.data?.items ?? [];
    const pagination = logsQuery.data?.pagination;
    if (items.length === 0) {
      return (
        <EmptyState
          className="rounded-none border-0 shadow-none"
          title="暂无库存变动流水"
          description="当前筛选条件下没有库存变动记录。"
        />
      );
    }

    return (
      <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">操作单号</th>
                <th className="px-4 py-3 font-medium">标本</th>
                <th className="px-4 py-3 font-medium">账本类型</th>
                <th className="px-4 py-3 font-medium">变动类型</th>
                <th className="px-4 py-3 font-medium">变动数量</th>
                <th className="px-4 py-3 font-medium">变动前 → 变动后</th>
                <th className="px-4 py-3 font-medium">操作人</th>
                <th className="px-4 py-3 font-medium">发生时间</th>
              </tr>
            </thead>
            <tbody>
              {items.map((log, index) => {
                const delta = log.quantity_delta ?? 0;
                const balanceLabel =
                  BALANCE_TYPE_LABEL[log.balance_type] ?? log.balance_type;
                const changeLabel =
                  CHANGE_TYPE_LABEL[log.change_type ?? ''] ?? log.change_type ?? '—';
                return (
                  <tr
                    key={log.id ?? `${log.operation_no}-${index}`}
                    className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs text-foreground">
                        {log.operation_no}
                      </span>
                    </td>
                    <td className="max-w-[200px] px-4 py-3">
                      <p className="truncate text-xs font-medium text-foreground">
                        {log.specimen_name || '—'}
                      </p>
                      {log.specimen_code ? (
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {log.specimen_code}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="outline" size="sm">
                        {balanceLabel}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {changeLabel}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'numeric-tabular font-mono text-xs font-semibold',
                          delta > 0
                            ? 'text-success'
                            : delta < 0
                              ? 'text-destructive'
                              : 'text-muted-foreground',
                        )}
                      >
                        {delta > 0 ? '+' : ''}
                        {formatNumber(delta)}
                      </span>
                    </td>
                    <td className="numeric-tabular px-4 py-3 font-mono text-xs text-foreground">
                      {log.before_quantity !== undefined && log.before_quantity !== null
                        ? formatNumber(log.before_quantity)
                        : '—'}
                      <span className="mx-1 text-outline">→</span>
                      {log.after_quantity !== undefined && log.after_quantity !== null
                        ? formatNumber(log.after_quantity)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {log.operator_name || '—'}
                    </td>
                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {formatDateTime(log.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pagination ? (
          <Pagination
            page={logsPage}
            pageSize={logsPageSize}
            total={pagination.total}
            totalPages={pagination.total_pages}
            onChange={setLogsPage}
            onPageSizeChange={(nextSize) => {
              setLogsPageSize(nextSize);
              setLogsPage(1);
            }}
          />
        ) : null}
      </>
    );
  };

  const renderAnomaliesContent = () => {
    if (anomaliesQuery.isPending) {
      return (
        <LoadingState
          className="rounded-none border-0 shadow-none"
          title="正在加载异常记录…"
          description="正在获取异常损坏与丢失记录。"
        />
      );
    }
    if (anomaliesQuery.isError) {
      if (anomaliesQuery.error instanceof ApiError && anomaliesQuery.error.isForbidden) {
        return (
          <ForbiddenState
            className="rounded-none border-0 shadow-none"
            description="当前账号无权查看库存异常记录。"
          />
        );
      }
      return (
        <ErrorState
          className="rounded-none border-0 shadow-none"
          description={getApiErrorMessage(
            anomaliesQuery.error,
            '异常记录加载失败，请稍后重试。',
          )}
          onRetry={() => void anomaliesQuery.refetch()}
        />
      );
    }
    const items = anomaliesQuery.data?.items ?? [];
    const pagination = anomaliesQuery.data?.pagination;
    if (items.length === 0) {
      return (
        <EmptyState
          className="rounded-none border-0 shadow-none"
          title="暂无异常记录"
          description="当前筛选条件下没有损坏或丢失异常记录。"
        />
      );
    }

    return (
      <>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-low text-xs text-muted-foreground">
                <th className="px-4 py-3 font-medium">异常单号</th>
                <th className="px-4 py-3 font-medium">标本</th>
                <th className="px-4 py-3 font-medium">类型</th>
                <th className="px-4 py-3 font-medium">数量</th>
                <th className="px-4 py-3 font-medium">原因</th>
                <th className="px-4 py-3 font-medium">状态</th>
                <th className="px-4 py-3 font-medium">来源</th>
                <th className="px-4 py-3 font-medium">登记 / 处理时间</th>
                <th className="px-4 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((anomaly) => {
                const typeMeta = ANOMALY_TYPE_META[anomaly.anomaly_type] ?? {
                  label: anomaly.anomaly_type,
                  variant: 'neutral' as BadgeVariant,
                };
                const statusMeta = ANOMALY_STATUS_META[anomaly.status] ?? {
                  label: anomaly.status_label ?? anomaly.status,
                  variant: 'neutral' as BadgeVariant,
                };
                const isLost = anomaly.anomaly_type === 'lost';
                const canProcess =
                  anomaly.anomaly_type === 'damaged' &&
                  anomaly.status === 'pending_repair' &&
                  hasPermission('inventory.anomaly_process');

                return (
                  <tr
                    key={anomaly.id}
                    className="border-b border-outline-variant/60 transition-colors last:border-b-0 hover:bg-surface-low/60"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs text-foreground">
                        {anomaly.anomaly_no}
                      </span>
                    </td>
                    <td className="max-w-[200px] px-4 py-3">
                      <p className="truncate text-xs font-medium text-foreground">
                        {anomaly.specimen_name || '—'}
                      </p>
                      {anomaly.specimen_code ? (
                        <p className="truncate font-mono text-[11px] text-muted-foreground">
                          {anomaly.specimen_code}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={typeMeta.variant} size="sm">
                        {typeMeta.label}
                      </Badge>
                    </td>
                    <td className="numeric-tabular px-4 py-3 font-mono text-xs font-semibold text-foreground">
                      {formatNumber(anomaly.quantity)}
                    </td>
                    <td
                      className="max-w-[200px] truncate px-4 py-3 text-xs text-muted-foreground"
                      title={anomaly.reason}
                    >
                      {anomaly.reason || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusMeta.variant} size="sm" dot>
                        {anomaly.status_label ?? statusMeta.label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {anomaly.source_type
                        ? SOURCE_TYPE_LABEL[anomaly.source_type] ?? anomaly.source_type
                        : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      <p className="numeric-tabular">{formatDateTime(anomaly.created_at)}</p>
                      {anomaly.processed_at ? (
                        <p className="numeric-tabular text-[11px]">
                          处理 {formatDateTime(anomaly.processed_at)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end">
                        {canProcess ? (
                          <Button
                            variant="outline"
                            size="sm"
                            leftIcon={<Wrench className="h-3.5 w-3.5" />}
                            onClick={() => openAnomalyModal(anomaly)}
                          >
                            处理
                          </Button>
                        ) : isLost ? (
                          <Badge variant="outline" size="sm">
                            只读
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {pagination ? (
          <Pagination
            page={anomaliesPage}
            pageSize={anomaliesPageSize}
            total={pagination.total}
            totalPages={pagination.total_pages}
            onChange={setAnomaliesPage}
            onPageSizeChange={(nextSize) => {
              setAnomaliesPageSize(nextSize);
              setAnomaliesPage(1);
            }}
          />
        ) : null}
      </>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Heading */}
      <section className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-medium uppercase tracking-[0.18em] text-secondary">
            Inventory Ledger · 库存台账
          </span>
          <h2 className="font-display text-[28px] font-semibold leading-9 tracking-[-0.25px] text-foreground sm:text-[32px] sm:leading-10">
            库存管理
          </h2>
          <p className="text-xs leading-[18px] text-muted-foreground">
            查看当前库存台账、库存变动流水与异常损坏/丢失记录，并办理入库、库存调整与异常处理。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('inventory.adjust') ? (
            <Button
              variant="outline"
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
              onClick={openAdjustModal}
            >
              库存调整
            </Button>
          ) : null}
          {hasPermission('inventory.inbound') ? (
            <Button
              leftIcon={<PackagePlus className="h-4 w-4" />}
              onClick={openInboundModal}
            >
              入库登记
            </Button>
          ) : null}
        </div>
      </section>

      {/* Four-counter overview */}
      <section aria-label="库存四计数总览" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {counterCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium leading-5 text-muted-foreground">
                  {card.label}
                </span>
                <span
                  className={cn(
                    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                    card.iconClass,
                  )}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p
                className={cn(
                  'numeric-tabular font-mono text-[30px] font-semibold leading-9 tracking-tight',
                  card.valueClass,
                )}
              >
                {formatNumber(card.value, '—')}
              </p>
            </Card>
          );
        })}
      </section>

      {/* Tabs + tab content */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant px-4 py-2">
          <div role="tablist" aria-label="库存视图切换" className="flex flex-wrap items-center gap-1">
            {INVENTORY_TABS.map((tab) => {
              const TabIcon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-state',
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-surface-container hover:text-foreground',
                  )}
                >
                  <TabIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <Button
            variant="ghost"
            size="sm"
            loading={activeRefreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={refreshActiveTab}
          >
            刷新
          </Button>
        </div>

        {/* Ledger tab */}
        {activeTab === 'ledger' ? (
          <>
            <div className="border-b border-outline-variant bg-surface-low/40 px-4 py-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Input
                  label="搜索标本"
                  leftIcon={Search}
                  placeholder="输入标本名称、编码或存放位置"
                  value={ledgerKeywordInput}
                  onChange={(event) => setLedgerKeywordInput(event.target.value)}
                  containerClassName="xl:col-span-2"
                />
                <Select
                  label="标本分类"
                  value={ledgerCategoryId}
                  onChange={(event) => {
                    setLedgerCategoryId(event.target.value);
                    setLedgerPage(1);
                  }}
                >
                  <option value="">全部分类</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
                <div className="flex items-end justify-end">
                  <Button variant="ghost" size="sm" onClick={resetLedgerFilters}>
                    重置筛选
                  </Button>
                </div>
              </div>
            </div>
            {renderLedgerContent()}
          </>
        ) : null}

        {/* Logs tab */}
        {activeTab === 'logs' ? (
          <>
            <div className="border-b border-outline-variant bg-surface-low/40 px-4 py-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Input
                  label="操作单号"
                  leftIcon={Search}
                  placeholder="输入操作单号查询"
                  value={logsOperationNoInput}
                  onChange={(event) => setLogsOperationNoInput(event.target.value)}
                  containerClassName="xl:col-span-2"
                />
                <Select
                  label="账本类型"
                  value={logsBalanceType}
                  onChange={(event) => {
                    setLogsBalanceType(event.target.value as 'all' | BalanceType);
                    setLogsPage(1);
                  }}
                >
                  <option value="all">全部账本类型</option>
                  <option value="total">馆藏总数</option>
                  <option value="available">可借库存</option>
                  <option value="borrowed">当前借出</option>
                  <option value="abnormal_pending">异常待处理</option>
                </Select>
                <div className="flex items-end justify-end">
                  <Button variant="ghost" size="sm" onClick={resetLogsFilters}>
                    重置筛选
                  </Button>
                </div>
              </div>
            </div>
            {renderLogsContent()}
          </>
        ) : null}

        {/* Anomalies tab */}
        {activeTab === 'anomalies' ? (
          <>
            <div className="border-b border-outline-variant bg-surface-low/40 px-4 py-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Select
                  label="异常类型"
                  value={anomalyType}
                  onChange={(event) => {
                    setAnomalyType(event.target.value as 'all' | AnomalyType);
                    setAnomaliesPage(1);
                  }}
                >
                  <option value="all">全部类型</option>
                  <option value="damaged">损坏</option>
                  <option value="lost">丢失</option>
                </Select>
                <Select
                  label="处理状态"
                  value={anomalyStatus}
                  onChange={(event) => {
                    setAnomalyStatus(event.target.value as 'all' | AnomalyStatus);
                    setAnomaliesPage(1);
                  }}
                >
                  <option value="all">全部状态</option>
                  <option value="pending_repair">待处理</option>
                  <option value="repaired">已修复</option>
                  <option value="scrapped">已核销</option>
                  <option value="registered">已登记</option>
                </Select>
                <div className="flex items-end justify-end md:col-span-2">
                  <Button variant="ghost" size="sm" onClick={resetAnomalyFilters}>
                    重置筛选
                  </Button>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-4 text-muted-foreground">
                仅「损坏 + 待处理」的异常可执行修复完成或报废核销；丢失记录仅支持只读查看。
              </p>
            </div>
            {renderAnomaliesContent()}
          </>
        ) : null}
      </Card>

      {/* Inbound modal (A-INV-03) */}
      <Modal
        open={inboundOpen}
        onClose={() => {
          if (!inboundMutation.isPending) {
            setInboundOpen(false);
          }
        }}
        title="入库登记"
        description="为指定标本增加库存并生成入库流水，提交具备幂等保护。"
        size="md"
        dismissible={!inboundMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={inboundMutation.isPending}
              onClick={() => setInboundOpen(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="inventory-inbound-form"
              loading={inboundMutation.isPending}
              leftIcon={<PackagePlus className="h-4 w-4" />}
            >
              确认入库
            </Button>
          </>
        }
      >
        <form
          id="inventory-inbound-form"
          onSubmit={submitInbound}
          noValidate
          className="flex flex-col gap-4"
        >
          <Select
            label="选择标本"
            required
            value={inboundForm.specimen_id}
            error={inboundErrors.specimen_id}
            onChange={(event) => {
              setInboundForm((prev) => ({
                ...prev,
                specimen_id: event.target.value,
              }));
              setInboundErrors((prev) => {
                if (!prev.specimen_id) {
                  return prev;
                }
                const next = { ...prev };
                delete next.specimen_id;
                return next;
              });
            }}
          >
            <option value="">
              {specimenOptionsQuery.isPending
                ? '正在加载标本…'
                : specimenOptionsQuery.isError
                  ? '标本加载失败'
                  : '请选择标本'}
            </option>
            {specimenOptions.map((item) => (
              <option key={item.specimen_id} value={item.specimen_id}>
                {item.specimen_code} · {item.name}（可借 {item.available_quantity}）
              </option>
            ))}
          </Select>

          {inboundSelected ? <StockSnapshot item={inboundSelected} /> : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="入库数量"
              required
              type="number"
              min={1}
              step={1}
              value={inboundForm.quantity}
              placeholder="请输入正整数"
              error={inboundErrors.quantity}
              onChange={(event) => {
                setInboundForm((prev) => ({
                  ...prev,
                  quantity: event.target.value,
                }));
                setInboundErrors((prev) => {
                  if (!prev.quantity) {
                    return prev;
                  }
                  const next = { ...prev };
                  delete next.quantity;
                  return next;
                });
              }}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-foreground">当前可借库存</span>
              <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 font-mono text-sm text-muted-foreground">
                {inboundSelected ? formatNumber(inboundSelected.available_quantity) : '—'}
              </div>
            </div>
          </div>

          <Textarea
            label="入库原因"
            required
            rows={3}
            value={inboundForm.reason}
            placeholder="例如：新征集标本入库、盘点补录入库"
            error={inboundErrors.reason}
            onChange={(event) => {
              setInboundForm((prev) => ({ ...prev, reason: event.target.value }));
              setInboundErrors((prev) => {
                if (!prev.reason) {
                  return prev;
                }
                const next = { ...prev };
                delete next.reason;
                return next;
              });
            }}
          />
        </form>
      </Modal>

      {/* Adjustment modal (A-INV-04) */}
      <Modal
        open={adjustOpen}
        onClose={() => {
          if (!adjustMutation.isPending) {
            setAdjustOpen(false);
          }
        }}
        title="库存调整"
        description="增加、减少库存或转入异常待处理，提交具备幂等保护。"
        size="md"
        dismissible={!adjustMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={adjustMutation.isPending}
              onClick={() => setAdjustOpen(false)}
            >
              取消
            </Button>
            <Button
              type="submit"
              form="inventory-adjust-form"
              loading={adjustMutation.isPending}
              leftIcon={<SlidersHorizontal className="h-4 w-4" />}
            >
              确认调整
            </Button>
          </>
        }
      >
        <form
          id="inventory-adjust-form"
          onSubmit={submitAdjust}
          noValidate
          className="flex flex-col gap-4"
        >
          <Select
            label="选择标本"
            required
            value={adjustForm.specimen_id}
            error={adjustErrors.specimen_id}
            onChange={(event) => {
              setAdjustForm((prev) => ({
                ...prev,
                specimen_id: event.target.value,
              }));
              setAdjustErrors((prev) => {
                if (!prev.specimen_id) {
                  return prev;
                }
                const next = { ...prev };
                delete next.specimen_id;
                return next;
              });
            }}
          >
            <option value="">
              {specimenOptionsQuery.isPending
                ? '正在加载标本…'
                : specimenOptionsQuery.isError
                  ? '标本加载失败'
                  : '请选择标本'}
            </option>
            {specimenOptions.map((item) => (
              <option key={item.specimen_id} value={item.specimen_id}>
                {item.specimen_code} · {item.name}（可借 {item.available_quantity}）
              </option>
            ))}
          </Select>

          {adjustSelected ? <StockSnapshot item={adjustSelected} /> : null}

          <Select
            label="调整类型"
            required
            value={adjustForm.adjustment_type}
            error={adjustErrors.adjustment_type}
            hint={
              ADJUSTMENT_OPTIONS.find(
                (option) => option.value === adjustForm.adjustment_type,
              )?.hint
            }
            onChange={(event) => {
              setAdjustForm((prev) => ({
                ...prev,
                adjustment_type: event.target.value as AdjustmentType,
              }));
              setAdjustErrors((prev) => {
                if (!prev.adjustment_type) {
                  return prev;
                }
                const next = { ...prev };
                delete next.adjustment_type;
                return next;
              });
            }}
          >
            {ADJUSTMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="调整数量"
              required
              type="number"
              min={1}
              step={1}
              value={adjustForm.quantity}
              placeholder="请输入正整数"
              error={adjustErrors.quantity}
              hint={
                adjustSelected && adjustForm.adjustment_type !== 'increase'
                  ? `当前可借库存 ${adjustSelected.available_quantity} 件`
                  : undefined
              }
              onChange={(event) => {
                setAdjustForm((prev) => ({
                  ...prev,
                  quantity: event.target.value,
                }));
                setAdjustErrors((prev) => {
                  if (!prev.quantity) {
                    return prev;
                  }
                  const next = { ...prev };
                  delete next.quantity;
                  return next;
                });
              }}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-foreground">当前可借库存</span>
              <div className="flex h-10 items-center rounded-md border border-outline-variant bg-surface-container px-3 font-mono text-sm text-muted-foreground">
                {adjustSelected ? formatNumber(adjustSelected.available_quantity) : '—'}
              </div>
            </div>
          </div>

          <Textarea
            label="调整原因"
            required
            rows={3}
            value={adjustForm.reason}
            placeholder="例如：盘点盈亏调整、标本损坏转入异常"
            error={adjustErrors.reason}
            onChange={(event) => {
              setAdjustForm((prev) => ({ ...prev, reason: event.target.value }));
              setAdjustErrors((prev) => {
                if (!prev.reason) {
                  return prev;
                }
                const next = { ...prev };
                delete next.reason;
                return next;
              });
            }}
          />
        </form>
      </Modal>

      {/* Anomaly processing modal (A-INV-08 / A-INV-09) */}
      <Modal
        open={Boolean(anomalyTarget)}
        onClose={() => {
          if (!anomalyMutation.isPending) {
            setAnomalyTarget(null);
          }
        }}
        title="处理库存异常"
        description="仅「损坏 + 待处理」的异常可执行修复完成或报废核销。"
        size="md"
        dismissible={!anomalyMutation.isPending}
        footer={
          <>
            <Button
              variant="outline"
              disabled={anomalyMutation.isPending}
              onClick={() => setAnomalyTarget(null)}
            >
              取消
            </Button>
            <Button
              variant="danger"
              disabled={anomalyMutation.isPending}
              loading={
                anomalyMutation.isPending && anomalyMutation.variables?.action === 'scrap'
              }
              leftIcon={<XCircle className="h-4 w-4" />}
              onClick={() => submitAnomaly('scrap')}
            >
              报废核销
            </Button>
            <Button
              disabled={anomalyMutation.isPending}
              loading={
                anomalyMutation.isPending && anomalyMutation.variables?.action === 'repair'
              }
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() => submitAnomaly('repair')}
            >
              修复完成
            </Button>
          </>
        }
      >
        {anomalyTarget ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-outline-variant bg-surface-low/70 p-3 text-xs sm:grid-cols-4">
              <div className="min-w-0">
                <p className="text-muted-foreground">异常单号</p>
                <p className="mt-0.5 break-all font-mono font-medium text-foreground">
                  {anomalyTarget.anomaly_no}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-muted-foreground">标本</p>
                <p className="mt-0.5 truncate font-medium text-foreground">
                  {anomalyTarget.specimen_name || '—'}
                </p>
                {anomalyTarget.specimen_code ? (
                  <p className="truncate font-mono text-[11px] text-muted-foreground">
                    {anomalyTarget.specimen_code}
                  </p>
                ) : null}
              </div>
              <div>
                <p className="text-muted-foreground">异常类型</p>
                <div className="mt-1">
                  <Badge
                    variant={
                      (ANOMALY_TYPE_META[anomalyTarget.anomaly_type] ?? {
                        variant: 'neutral' as BadgeVariant,
                      }).variant
                    }
                    size="sm"
                  >
                    {ANOMALY_TYPE_META[anomalyTarget.anomaly_type]?.label ??
                      anomalyTarget.anomaly_type}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-muted-foreground">异常数量</p>
                <p className="numeric-tabular mt-0.5 font-mono font-medium text-foreground">
                  {formatNumber(anomalyTarget.quantity)}
                </p>
              </div>
            </div>

            <div className="rounded-md border border-outline-variant bg-surface-low/50 px-3 py-2.5 text-xs leading-5">
              <span className="text-muted-foreground">异常原因：</span>
              <span className="text-foreground">{anomalyTarget.reason || '—'}</span>
            </div>

            <Textarea
              label="处理说明"
              required
              rows={3}
              value={anomalyNote}
              placeholder="请填写修复情况或报废核销依据"
              error={anomalyErrors.processing_note}
              onChange={(event) => {
                setAnomalyNote(event.target.value);
                setAnomalyErrors((prev) => {
                  if (!prev.processing_note) {
                    return prev;
                  }
                  const next = { ...prev };
                  delete next.processing_note;
                  return next;
                });
              }}
            />

            <p className="text-[11px] leading-4 text-muted-foreground">
              修复完成：异常数量恢复为可借库存；报废核销：异常数量从馆藏总数中扣减。操作提交后不可重复生效。
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default InventoryPage;
