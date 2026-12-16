import createClient from 'openapi-fetch';
import { readonly, shallowRef } from 'vue';

import type { paths } from './schema';

type LoginBody = paths['/v1/auth/login']['post']['requestBody']['content']['application/json'];

type SessionErrorReason =
  | 'credentials'
  | 'invalid-input'
  | 'forbidden'
  | 'rate-limit'
  | 'unavailable'
  | 'transition';

export class SessionError extends Error {
  constructor(readonly reason: SessionErrorReason) {
    super(reason);
    this.name = 'SessionError';
  }
}

const loginPath = '/v1/auth/login';
const refreshPath = '/v1/auth/refresh';
const logoutPath = '/v1/auth/logout';
const cookieExchangePaths = [loginPath, refreshPath, logoutPath];

function readAccessToken(data?: { error: boolean; data?: { token: string } }) {
  const token = data?.data?.token;
  if (data?.error !== false || typeof token !== 'string' || !token) {
    throw new SessionError('unavailable');
  }
  return token;
}

function discard(body: ReadableStream | null) {
  void body?.cancel().catch(() => undefined);
}

// Cancel just this caller's wait, not the shared cookie rotation.
function waitForRefresh(task: Promise<void>, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    void task.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export function createApiSession(
  baseUrl: string,
  pageUrl: string,
  fetchRequest: (request: Request) => Promise<Response> = globalThis.fetch,
) {
  const apiOrigin = new URL(baseUrl, pageUrl).origin;
  const options = { baseUrl, credentials: 'include' } as const;
  const publicApi = createClient<paths>({ ...options, fetch: fetchRequest });
  const authApi = createClient<paths>({
    ...options,
    redirect: 'error',
    cache: 'no-store',
    fetch: fetchRequest,
  });
  const isAuthenticated = shallowRef(false);
  const restoreFailed = shallowRef(false);
  // Object identity marks a rotation even if the server returns the same JWT string.
  let access: { token: string } | undefined;
  let generation = 0;
  let transitions = 0;
  let cookieQueue = Promise.resolve();
  let refreshTask: Promise<void> | undefined;
  let restoreTask: Promise<void> | undefined;

  function setAccess(token?: string) {
    access = token ? { token } : undefined;
    isAuthenticated.value = access !== undefined;
  }

  // Login, refresh and logout all mutate the browser cookie; don't let their
  // responses arrive out of order. Errors must not jam the queue.
  function exchange<T>(run: () => Promise<T>) {
    const task = cookieQueue.then(async () => {
      try {
        return await run();
      } catch (error) {
        throw error instanceof SessionError ? error : new SessionError('unavailable');
      }
    });
    cookieQueue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  function changeIdentity(run: () => Promise<void>) {
    generation++;
    transitions++;
    return exchange(run).finally(() => transitions--);
  }

  function refresh() {
    if (refreshTask) return refreshTask;
    const startedIn = generation;
    refreshTask = exchange(async () => {
      const { response, data } = await authApi.POST(refreshPath);
      if (generation !== startedIn) return;
      if (response.status === 401) {
        setAccess();
        return;
      }
      if (!response.ok) throw new SessionError('unavailable');
      setAccess(readAccessToken(data));
    }).finally(() => {
      refreshTask = undefined;
    });
    return refreshTask;
  }

  function restore() {
    if (!restoreTask) {
      const startedIn = generation;
      restoreTask =
        access || startedIn !== 0
          ? Promise.resolve()
          : refresh().catch(() => {
              if (generation === startedIn) restoreFailed.value = true;
            });
    }
    return restoreTask;
  }

  function login(body: LoginBody) {
    return changeIdentity(async () => {
      const { response, data } = await authApi.POST(loginPath, { body });
      if (response.status === 401) throw new SessionError('credentials');
      if (response.status === 400) throw new SessionError('invalid-input');
      if (response.status === 403) throw new SessionError('forbidden');
      if (response.status === 429) throw new SessionError('rate-limit');
      if (!response.ok) throw new SessionError('unavailable');
      setAccess(readAccessToken(data));
      restoreFailed.value = false;
    });
  }

  function logout() {
    return changeIdentity(async () => {
      const { response, data } = await authApi.POST(logoutPath);
      if (!response.ok || data?.error !== false) throw new SessionError('unavailable');
      restoreFailed.value = false;
      setAccess();
    });
  }

  const api = createClient<paths>({
    ...options,
    async fetch(request) {
      const { origin, pathname } = new URL(request.url);
      // Auth endpoints and per-request cross-origin overrides never get our bearer.
      const path = pathname.replace(/\/$/, '');
      if (origin !== apiOrigin || cookieExchangePaths.some((exchange) => path.endsWith(exchange))) {
        return fetchRequest(request);
      }
      if (transitions) throw new SessionError('transition');
      const sentAccess = access;
      if (!sentAccess) return fetchRequest(request);

      const sentIn = generation;
      const retry = request.clone();
      request.headers.set('Authorization', `Bearer ${sentAccess.token}`);
      try {
        const response = await fetchRequest(request);
        if (response.status !== 401 || generation !== sentIn || !access) return response;
        try {
          request.signal.throwIfAborted();
          if (refreshTask || access === sentAccess) {
            await waitForRefresh(refresh(), request.signal);
          }
          request.signal.throwIfAborted();
        } catch (error) {
          discard(response.body);
          throw error;
        }
        if (generation !== sentIn || !access) return response;
        discard(response.body);
        retry.headers.set('Authorization', `Bearer ${access.token}`);
        return await fetchRequest(retry);
      } finally {
        discard(retry.body);
      }
    },
  });

  return {
    api,
    publicApi,
    session: {
      isAuthenticated: readonly(isAuthenticated),
      restoreFailed: readonly(restoreFailed),
      restore,
      login,
      logout,
    },
  };
}
