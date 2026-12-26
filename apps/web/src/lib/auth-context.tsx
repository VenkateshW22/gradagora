'use client';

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
import type {
  AccessTokenResponse,
  ApiError,
  UserProfileResponse,
  UserRole,
} from '@gradagora/contracts';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

interface AuthContextValue {
  user: UserProfileResponse | null;
  accessToken: string | null;
  isLoading: boolean;
  loginWithDevRole: (role: UserRole) => Promise<void>;
  refreshSession: () => Promise<string | null>;
  logout: () => Promise<void>;
  apiFetch: <T>(path: string, init?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export class ApiClientError extends Error {
  constructor(public readonly apiError: ApiError) {
    super(apiError.message);
    this.name = 'ApiClientError';
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfileResponse | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const refreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const setSession = useCallback((token: string | null, profile: UserProfileResponse | null) => {
    tokenRef.current = token;
    setAccessToken(token);
    setUser(profile);
  }, []);

  const refreshSession = useCallback(async (): Promise<string | null> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const promise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) {
          setSession(null, null);
          return null;
        }
        const data = (await res.json()) as AccessTokenResponse;
        setSession(data.accessToken, data.user);
        return data.accessToken;
      } catch {
        setSession(null, null);
        return null;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = promise;
    return promise;
  }, [setSession]);

  useEffect(() => {
    void refreshSession().finally(() => setIsLoading(false));
  }, [refreshSession]);

  const loginWithDevRole = useCallback(
    async (role: UserRole): Promise<void> => {
      const res = await fetch(`${API_BASE_URL}/auth/sso/dev-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({
          statusCode: res.status,
          error: 'LOGIN_FAILED',
          message: 'Dev SSO login failed',
          correlationId: 'unknown',
        }))) as ApiError;
        throw new ApiClientError(err);
      }

      const data = (await res.json()) as AccessTokenResponse;
      setSession(data.accessToken, data.user);
    },
    [setSession],
  );

  const logout = useCallback(async (): Promise<void> => {
    const token = tokenRef.current;
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
    } catch {
      // Clear local session even if the network request fails.
    } finally {
      setSession(null, null);
    }
  }, [setSession]);

  const apiFetch = useCallback(
    async <T,>(path: string, init: RequestInit = {}): Promise<T> => {
      const doRequest = (token: string | null) => {
        const headers = new Headers(init.headers);
        if (init.body && !headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        return fetch(`${API_BASE_URL}${path}`, {
          ...init,
          headers,
          credentials: 'include',
        });
      };

      let res = await doRequest(tokenRef.current);
      if (res.status === 401 && path !== '/auth/refresh') {
        const newToken = await refreshSession();
        if (newToken) {
          res = await doRequest(newToken);
        }
      }

      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({
          statusCode: res.status,
          error: 'HTTP_ERROR',
          message: res.statusText || 'Request failed',
          correlationId: res.headers.get('x-correlation-id') ?? 'unknown',
        }))) as ApiError;
        throw new ApiClientError(errBody);
      }

      if (res.status === 204) {
        return undefined as T;
      }
      return (await res.json()) as T;
    },
    [refreshSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isLoading,
      loginWithDevRole,
      refreshSession,
      logout,
      apiFetch,
    }),
    [user, accessToken, isLoading, loginWithDevRole, refreshSession, logout, apiFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}
