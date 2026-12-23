import { useAuthStore } from '@/stores/auth.store';
import { ZodType } from 'zod';
import { ApiError } from './api-error';
import { toast } from 'sonner';
import { requestTokenRefresh, withSessionCookieLock } from './refresh-request';
import { getSessionSignal } from './session-boundary';
import { fetchWithUploadProgress, type UploadProgressHandler } from './xhr-upload';

/** Public configuration for API requests */
export type ApiRequestConfig<T = unknown> = Omit<RequestInit, 'body'> & {
  body?: unknown;
  zodSchema?: ZodType<T>;
  /** Whether to attempt a token refresh on 401. Defaults to true. */
  allowRefresh?: boolean;
  /** Measures how much of the body was sent; the request then goes through XHR. */
  onUploadProgress?: UploadProgressHandler;
};

const cookieChangingEndpoints = new Set(['auth/login', 'auth/logout', 'auth/verify-email']);

class ApiClient {
  private refreshes = new WeakMap<AbortSignal, Promise<void>>();

  constructor(private baseUrl: string) {}

  private refresh(session: AbortSignal): Promise<void> {
    const pending = this.refreshes.get(session);
    if (pending) return pending;

    const refresh = this.refreshAccessToken(session).finally(() => this.refreshes.delete(session));
    this.refreshes.set(session, refresh);
    return refresh;
  }

  private async refreshAccessToken(session: AbortSignal) {
    let rejected = false;
    try {
      const response = await requestTokenRefresh(this.baseUrl, session);
      session.throwIfAborted();
      rejected = response.status === 401 || response.status === 403;

      if (!response.ok) throw new Error('Session expired');

      const data = await response.json();
      session.throwIfAborted();
      const accessToken = data.data?.accessToken;
      if (!accessToken) throw new Error('Refresh token response missing access token');
      useAuthStore.getState().updateAccessToken(accessToken);
    } catch (error) {
      session.throwIfAborted();
      const refreshError =
        error instanceof ApiError
          ? error
          : new ApiError(401, 'Unauthorized', {
              error: { message: error instanceof Error ? error.message : 'Session expired' },
            });
      // A server error or outage must not sign the other tabs out.
      useAuthStore.getState().logout({ announce: rejected });
      toast.error(refreshError.message);
      throw refreshError;
    }
  }

  request<T>(endpoint: string, options: ApiRequestConfig<T> = {}): Promise<T> {
    const session = getSessionSignal();
    const cookieChanging = cookieChangingEndpoints.has(endpoint);
    const send = () => this.send<T>(endpoint, options, session, cookieChanging);
    return cookieChanging ? withSessionCookieLock(send) : send();
  }

  private async send<T>(
    endpoint: string,
    options: ApiRequestConfig<T>,
    session: AbortSignal,
    cookieChanging: boolean,
    isRetry = false,
  ): Promise<T> {
    session.throwIfAborted();
    const {
      body,
      zodSchema,
      allowRefresh = true,
      signal,
      onUploadProgress,
      ...customConfig
    } = options;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };

    const token = useAuthStore.getState().accessToken;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const config: RequestInit = {
      method: body ? 'POST' : 'GET',
      credentials: 'include',
      ...customConfig,
      signal: cookieChanging ? signal : signal ? AbortSignal.any([session, signal]) : session,
      headers: {
        ...headers,
        ...customConfig.headers,
      },
    };

    if (body) {
      if (body instanceof FormData) {
        config.body = body;
        delete (config.headers as Record<string, string>)['Content-Type'];
      } else {
        config.body = JSON.stringify(body);
      }
    }

    const url = `${this.baseUrl}/${endpoint}`;
    const response = onUploadProgress
      ? await fetchWithUploadProgress(url, config, onUploadProgress)
      : await fetch(url, config);
    session.throwIfAborted();

    if (response.ok) {
      if (response.status === 204) return {} as T;

      const data = await response.json();
      session.throwIfAborted();
      return zodSchema ? zodSchema.parse(data) : data;
    }

    if (
      response.status === 401 &&
      !isRetry &&
      allowRefresh &&
      !cookieChanging &&
      useAuthStore.getState().isAuthenticated
    ) {
      if (token === useAuthStore.getState().accessToken) {
        await this.refresh(session);
      }
      return this.send<T>(endpoint, options, session, cookieChanging, true);
    }

    const errorData = await response.json().catch(() => ({}));
    session.throwIfAborted();
    throw new ApiError(response.status, response.statusText, errorData);
  }
}

export const api = new ApiClient(import.meta.env.VITE_API_URL || 'http://localhost:8000');

/**
 * Global API client for making network requests.
 */
export const apiClient = <T>(endpoint: string, options?: ApiRequestConfig<T>) => {
  return api.request<T>(endpoint, options);
};
