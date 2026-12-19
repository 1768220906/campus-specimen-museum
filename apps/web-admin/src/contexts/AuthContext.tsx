import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  clearStoredSession,
  getApiErrorMessage,
  getStoredToken,
  setStoredToken,
} from '../lib/http';
import {
  adminApi,
  type AdminRole,
  type CurrentAdmin,
} from '../services/adminApi';

export type AuthStatus = 'restoring' | 'authenticated' | 'anonymous' | 'error';

export interface AuthContextValue {
  admin: CurrentAdmin | null;
  roles: AdminRole[];
  permissions: string[];
  token: string | null;
  status: AuthStatus;
  restoreError: string | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
  login: (username: string, password: string, rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<CurrentAdmin>;
  retryRestore: () => void;
  hasPermission: (code: string) => boolean;
  hasAnyPermission: (codes: string[]) => boolean;
}

interface AuthState {
  admin: CurrentAdmin | null;
  roles: AdminRole[];
  permissions: string[];
  token: string | null;
  status: AuthStatus;
  restoreError: string | null;
}

const ANONYMOUS_STATE: AuthState = {
  admin: null,
  roles: [],
  permissions: [],
  token: null,
  status: 'anonymous',
  restoreError: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isUnauthorizedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.isUnauthorized || error.code === 40101 || error.code === 40102 || error.status === 401)
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() => {
    const token = getStoredToken();
    return token
      ? { ...ANONYMOUS_STATE, token, status: 'restoring' }
      : ANONYMOUS_STATE;
  });
  const restoreStartedRef = useRef(false);

  const applyCurrentAdmin = useCallback((me: CurrentAdmin, token: string) => {
    setState({
      admin: me,
      roles: me.roles ?? [],
      permissions: me.permissions ?? [],
      token,
      status: 'authenticated',
      restoreError: null,
    });
  }, []);

  const refreshMe = useCallback(async (): Promise<CurrentAdmin> => {
    const me = await adminApi.auth.me();
    const token = getStoredToken() ?? state.token ?? '';
    applyCurrentAdmin(me, token);
    return me;
  }, [applyCurrentAdmin, state.token]);

  const restoreSession = useCallback(async () => {
    const stored = getStoredToken();
    if (!stored) {
      setState(ANONYMOUS_STATE);
      return;
    }

    setState((prev) => ({
      ...prev,
      token: stored,
      status: 'restoring',
      restoreError: null,
    }));

    try {
      const me = await adminApi.auth.me();
      applyCurrentAdmin(me, stored);
    } catch (error) {
      if (isUnauthorizedError(error)) {
        clearStoredSession();
        setState(ANONYMOUS_STATE);
      } else {
        setState((prev) => ({
          ...prev,
          status: 'error',
          restoreError: getApiErrorMessage(error, '会话恢复失败，请检查网络后重试'),
        }));
      }
    }
  }, [applyCurrentAdmin]);

  useEffect(() => {
    if (restoreStartedRef.current) {
      return;
    }
    restoreStartedRef.current = true;
    void restoreSession();
  }, [restoreSession]);

  const retryRestore = useCallback(() => {
    void restoreSession();
  }, [restoreSession]);

  const login = useCallback(
    async (username: string, password: string, rememberMe: boolean) => {
      const result = await adminApi.auth.login({
        username: username.trim(),
        password,
      });

      setStoredToken(result.token, rememberMe);
      queryClient.clear();

      const initialAdmin: CurrentAdmin = {
        id: result.admin.id,
        username: result.admin.username,
        name: result.admin.name,
        must_change_password: result.admin.must_change_password,
        roles: result.roles ?? [],
        permissions: result.permissions ?? [],
      };

      setState({
        admin: initialAdmin,
        roles: result.roles ?? [],
        permissions: result.permissions ?? [],
        token: result.token,
        status: 'authenticated',
        restoreError: null,
      });

      // Confirm latest profile/permissions from the server; keep login payload on network blips.
      try {
        const me = await adminApi.auth.me();
        applyCurrentAdmin(me, result.token);
      } catch (error) {
        if (isUnauthorizedError(error)) {
          clearStoredSession();
          setState(ANONYMOUS_STATE);
          throw error;
        }
      }
    },
    [applyCurrentAdmin, queryClient],
  );

  const logout = useCallback(async () => {
    try {
      await adminApi.auth.logout();
    } catch {
      // Even if the logout request fails or the token is already invalid, clear local state.
    } finally {
      clearStoredSession();
      queryClient.clear();
      setState(ANONYMOUS_STATE);
    }
  }, [queryClient]);

  const isSuperAdmin = useMemo(
    () => state.roles.some((role) => role.code === 'super_admin'),
    [state.roles],
  );

  const hasPermission = useCallback(
    (code: string): boolean => {
      if (!code) return true;
      if (isSuperAdmin) return true;
      return state.permissions.includes(code);
    },
    [isSuperAdmin, state.permissions],
  );

  const hasAnyPermission = useCallback(
    (codes: string[]): boolean => {
      if (!codes || codes.length === 0) return true;
      return codes.some((code) => hasPermission(code));
    },
    [hasPermission],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      admin: state.admin,
      roles: state.roles,
      permissions: state.permissions,
      token: state.token,
      status: state.status,
      restoreError: state.restoreError,
      isAuthenticated: state.status === 'authenticated' && Boolean(state.admin),
      isSuperAdmin,
      mustChangePassword: Boolean(state.admin?.must_change_password),
      login,
      logout,
      refreshMe,
      retryRestore,
      hasPermission,
      hasAnyPermission,
    }),
    [
      state,
      isSuperAdmin,
      login,
      logout,
      refreshMe,
      retryRestore,
      hasPermission,
      hasAnyPermission,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth 必须在 AuthProvider 内使用');
  }
  return context;
}

export default AuthContext;
