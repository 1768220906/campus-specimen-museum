import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Save, ShieldCheck, Users } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateView';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../lib/http';
import { cn } from '../lib/utils';
import {
  adminApi,
  type PermissionItem,
  type RoleDetail,
  type RoleItem,
} from '../services/adminApi';

const RESTRICTED_PERMISSION_CODES = new Set(['admin_user.create', 'role.update_permission']);

const MODULE_LABELS: Record<string, string> = {
  admin_user: '管理员账号',
  role: '角色权限',
  user: '小程序用户',
  system_setting: '系统设置',
  specimen_category: '标本分类',
  specimen: '标本管理',
  inventory: '库存管理',
  visit_reservation: '参观预约',
  visit_slot: '参观时间段',
  visit_closed_date: '特殊闭馆日期',
  borrowing: '标本借用',
  article_category: '科普文章分类',
  article: '科普文章',
  activity: '科普活动',
  activity_registration: '活动报名',
  announcement: '通知公告',
  banner: '首页轮播',
  notification: '消息通知',
  operation_log: '操作日志',
  dashboard: '数据看板',
  statistics: '数据统计',
};

function moduleLabel(module: string): string {
  return MODULE_LABELS[module] ?? (module || '其他权限');
}

function sameIdSet(a: Set<number>, b: Set<number>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) {
    if (!b.has(id)) return false;
  }
  return true;
}

export function RbacRolesPage() {
  const { isSuperAdmin } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState<string | null>(null);

  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [permissionsLoading, setPermissionsLoading] = useState(true);
  const [permissionsError, setPermissionsError] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [roleDetail, setRoleDetail] = useState<RoleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailReloadKey, setDetailReloadKey] = useState(0);

  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());
  const [baselineIds, setBaselineIds] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const loadRoles = useCallback(async () => {
    setRolesLoading(true);
    setRolesError(null);
    try {
      const result = await adminApi.rbac.listRoles();
      setRoles(result.items ?? []);
    } catch (error) {
      setRolesError(getApiErrorMessage(error, '角色列表加载失败，请稍后重试'));
    } finally {
      setRolesLoading(false);
    }
  }, []);

  const loadPermissions = useCallback(async () => {
    setPermissionsLoading(true);
    setPermissionsError(null);
    try {
      const result = await adminApi.rbac.listPermissions();
      setPermissions(result.items ?? []);
    } catch (error) {
      setPermissionsError(getApiErrorMessage(error, '权限列表加载失败，请稍后重试'));
    } finally {
      setPermissionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoles();
    void loadPermissions();
  }, [loadRoles, loadPermissions]);

  useEffect(() => {
    if (roles.length === 0) {
      setSelectedRoleId(null);
      return;
    }
    setSelectedRoleId((previous) => {
      if (previous !== null && roles.some((role) => role.id === previous)) {
        return previous;
      }
      return roles[0].id;
    });
  }, [roles]);

  useEffect(() => {
    if (selectedRoleId === null) {
      setRoleDetail(null);
      setDetailError(null);
      setCheckedIds(new Set());
      setBaselineIds(new Set());
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    setSaveError(null);

    adminApi.rbac
      .getRole(selectedRoleId)
      .then((detail) => {
        if (cancelled) return;
        setRoleDetail(detail);
        const next = new Set<number>();
        if (detail.code !== 'super_admin') {
          for (const permission of detail.permissions ?? []) {
            if (!RESTRICTED_PERMISSION_CODES.has(permission.code)) {
              next.add(permission.id);
            }
          }
        }
        setCheckedIds(next);
        setBaselineIds(new Set(next));
      })
      .catch((error) => {
        if (cancelled) return;
        setRoleDetail(null);
        setCheckedIds(new Set());
        setBaselineIds(new Set());
        setDetailError(getApiErrorMessage(error, '角色详情加载失败，请稍后重试'));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRoleId, detailReloadKey]);

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const isSuperRole = (roleDetail?.code ?? selectedRole?.code) === 'super_admin';

  const restrictedPermissionIds = useMemo(() => {
    const ids = new Set<number>();
    for (const permission of permissions) {
      if (RESTRICTED_PERMISSION_CODES.has(permission.code)) {
        ids.add(permission.id);
      }
    }
    return ids;
  }, [permissions]);

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, PermissionItem[]>();
    for (const permission of permissions) {
      const key = permission.module || 'other';
      const existing = groups.get(key);
      if (existing) {
        existing.push(permission);
      } else {
        groups.set(key, [permission]);
      }
    }
    return Array.from(groups.entries()).map(([module, items]) => ({
      module,
      label: moduleLabel(module),
      items: [...items].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)),
    }));
  }, [permissions]);

  const dirty = useMemo(() => {
    if (!roleDetail || isSuperRole) return false;
    return !sameIdSet(checkedIds, baselineIds);
  }, [checkedIds, baselineIds, roleDetail, isSuperRole]);

  const isPermissionChecked = (permission: PermissionItem): boolean => {
    if (isSuperRole) return true;
    return checkedIds.has(permission.id);
  };

  const isPermissionDisabled = (permission: PermissionItem): boolean => {
    if (!isSuperAdmin) return true;
    if (isSuperRole) return true;
    if (RESTRICTED_PERMISSION_CODES.has(permission.code)) return true;
    if (detailLoading || saving) return true;
    return false;
  };

  const togglePermission = (permission: PermissionItem) => {
    if (isPermissionDisabled(permission)) return;
    if (RESTRICTED_PERMISSION_CODES.has(permission.code) && !isSuperRole) return;
    setCheckedIds((previous) => {
      const next = new Set(previous);
      if (next.has(permission.id)) {
        next.delete(permission.id);
      } else {
        next.add(permission.id);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!isSuperAdmin || !roleDetail || isSuperRole || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const permissionIds = Array.from(checkedIds).filter(
        (id) => !restrictedPermissionIds.has(id),
      );
      const result = await adminApi.rbac.updateRolePermissions(roleDetail.id, {
        permission_ids: permissionIds,
      });
      const saved = new Set(permissionIds);
      setCheckedIds(saved);
      setBaselineIds(new Set(saved));
      toastSuccess(
        '权限已更新',
        `已为「${roleDetail.name}」保存 ${result.permission_count ?? permissionIds.length} 项权限`,
      );
      void loadRoles();
    } catch (error) {
      const message = getApiErrorMessage(error, '权限保存失败，请稍后重试');
      setSaveError(message);
      toastError('权限保存失败', message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-foreground">角色与权限</h1>
        </div>
        <p className="mt-1 text-xs leading-[18px] text-muted-foreground">
          系统内置 5 个固定角色，可查看角色详情与按模块分组的权限矩阵。
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              角色列表
            </CardTitle>
            <CardDescription>角色为系统内置固定配置，不可新增、删除或改名。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 p-3 pt-4">
            {rolesLoading ? (
              <LoadingState compact title="正在加载角色…" />
            ) : rolesError ? (
              <ErrorState compact description={rolesError} onRetry={() => void loadRoles()} />
            ) : roles.length === 0 ? (
              <EmptyState compact description="暂无可展示的角色。" />
            ) : (
              roles.map((role) => {
                const active = role.id === selectedRoleId;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    aria-pressed={active}
                    className={cn(
                      'w-full rounded-md border px-3 py-3 text-left transition-state focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary bg-primary/8 shadow-card'
                        : 'border-outline-variant bg-surface-low hover:border-outline hover:bg-surface-container',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground">
                        {role.name}
                      </span>
                      {role.code === 'super_admin' ? (
                        <Badge variant="primary" size="sm">
                          超级管理员
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="font-mono">{role.code}</span>
                      <span>成员 {role.member_count ?? 0}</span>
                      <span>权限 {role.permission_count ?? 0}</span>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          {rolesLoading || (selectedRoleId !== null && detailLoading && !roleDetail) ? (
            <LoadingState title="正在加载角色详情…" />
          ) : rolesError ? (
            <ErrorState description={rolesError} onRetry={() => void loadRoles()} />
          ) : selectedRoleId === null ? (
            <EmptyState title="请选择角色" description="从左侧固定角色列表中选择一个角色查看权限。" />
          ) : detailLoading && !roleDetail ? (
            <LoadingState title="正在加载角色详情…" />
          ) : detailError ? (
            <ErrorState
              title="角色详情加载失败"
              description={detailError}
              onRetry={() => setDetailReloadKey((key) => key + 1)}
            />
          ) : !roleDetail ? (
            <EmptyState title="请选择角色" description="从左侧固定角色列表中选择一个角色查看权限。" />
          ) : (
            <>
              <Card>
                <CardHeader className="gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>{roleDetail.name}</CardTitle>
                        <Badge variant="outline" size="sm">
                          <span className="font-mono">{roleDetail.code}</span>
                        </Badge>
                        {roleDetail.is_protected_core ? (
                          <Badge variant="warning" size="sm">
                            核心保护角色
                          </Badge>
                        ) : null}
                      </div>
                      <CardDescription>
                        {roleDetail.description || '系统内置角色'}
                      </CardDescription>
                    </div>

                    {isSuperAdmin && !isSuperRole ? (
                      <Button
                        leftIcon={<Save className="h-4 w-4" />}
                        loading={saving}
                        disabled={!dirty || detailLoading}
                        onClick={() => void handleSave()}
                      >
                        保存权限变更
                      </Button>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral" size="sm">
                      成员 {roleDetail.member_count ?? selectedRole?.member_count ?? 0}
                    </Badge>
                    <Badge variant="primary" size="sm">
                      已选权限 {isSuperRole ? permissions.length : checkedIds.size}
                    </Badge>
                    {isSuperAdmin && !isSuperRole && dirty ? (
                      <Badge variant="warning" size="sm" dot>
                        有未保存的变更
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  {isSuperRole ? (
                    <div className="flex items-start gap-2 rounded-md border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs leading-5 text-foreground">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      <span>
                        超级管理员默认拥有全部权限，权限矩阵为只读状态，不可取消勾选或修改。
                      </span>
                    </div>
                  ) : !isSuperAdmin ? (
                    <div className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low px-3 py-2.5 text-xs leading-5 text-muted-foreground">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-outline" aria-hidden="true" />
                      <span>仅超级管理员可以保存角色权限变更，当前账号为只读查看。</span>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 rounded-md border border-outline-variant bg-surface-low px-3 py-2.5 text-xs leading-5 text-muted-foreground">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-outline" aria-hidden="true" />
                      <span>
                        <span className="font-medium text-foreground">admin_user.create</span> 与{' '}
                        <span className="font-medium text-foreground">role.update_permission</span>{' '}
                        为超级管理员专属权限，在非超级管理员角色下不可分配。
                      </span>
                    </div>
                  )}

                  {saveError ? (
                    <div
                      role="alert"
                      className="mt-3 rounded-md border border-destructive/30 bg-destructive-container px-3 py-2.5 text-xs leading-5 text-on-destructive-container"
                    >
                      {saveError}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>权限矩阵</CardTitle>
                  <CardDescription>
                    权限按业务模块分组展示；菜单权限控制页面入口，操作权限控制具体操作。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-4">
                  {permissionsLoading ? (
                    <LoadingState compact title="正在加载权限矩阵…" />
                  ) : permissionsError ? (
                    <ErrorState
                      compact
                      description={permissionsError}
                      onRetry={() => void loadPermissions()}
                    />
                  ) : groupedPermissions.length === 0 ? (
                    <EmptyState compact description="暂无可配置的权限项。" />
                  ) : (
                    groupedPermissions.map((group) => (
                      <section
                        key={group.module}
                        className="overflow-hidden rounded-md border border-outline-variant"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant bg-surface-low px-4 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-foreground">
                              {group.label}
                            </h3>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {group.module}
                            </span>
                          </div>
                          <Badge variant="neutral" size="sm">
                            {group.items.length} 项
                          </Badge>
                        </div>

                        <div className="grid gap-2 p-3 sm:grid-cols-2">
                          {group.items.map((permission) => {
                            const restrictedLocked =
                              RESTRICTED_PERMISSION_CODES.has(permission.code) && !isSuperRole;
                            const disabled = isPermissionDisabled(permission);
                            const checked = isPermissionChecked(permission);
                            return (
                              <label
                                key={permission.id}
                                className={cn(
                                  'flex items-start gap-2.5 rounded-md border p-3 transition-state',
                                  checked
                                    ? 'border-primary/40 bg-primary/5'
                                    : 'border-outline-variant bg-surface-low',
                                  disabled ? 'cursor-not-allowed opacity-75' : 'cursor-pointer hover:border-outline',
                                )}
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 shrink-0 accent-primary disabled:cursor-not-allowed"
                                  checked={checked}
                                  disabled={disabled}
                                  onChange={() => togglePermission(permission)}
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-sm font-medium text-foreground">
                                      {permission.name}
                                    </span>
                                    <Badge
                                      variant={permission.permission_type === 'menu' ? 'primary' : 'neutral'}
                                      size="sm"
                                    >
                                      {permission.permission_type === 'menu' ? '菜单' : '操作'}
                                    </Badge>
                                    {restrictedLocked ? (
                                      <Badge variant="warning" size="sm">
                                        仅超级管理员可分配
                                      </Badge>
                                    ) : null}
                                  </span>
                                  <span className="mt-1 block break-all font-mono text-[11px] text-muted-foreground">
                                    {permission.code}
                                  </span>
                                  {permission.description ? (
                                    <span className="mt-1 block text-xs leading-[18px] text-muted-foreground">
                                      {permission.description}
                                    </span>
                                  ) : null}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </section>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default RbacRolesPage;
