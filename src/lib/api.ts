export interface ApiErrorResult {
  ok: false;
  status: number;
  error: string;
}

export interface ApiSuccessResult<T> {
  ok: true;
  status: number;
  data: T;
}

export type ApiResult<T> = ApiSuccessResult<T> | ApiErrorResult;

let inMemoryAuthToken: string | null = null;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<ApiResult<T>> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'MathTricks',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryAuthToken) {
    headers['Authorization'] = `Bearer ${inMemoryAuthToken}`;
  }

  try {
    const res = await fetch(path, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? ((await res.json()) as Record<string, unknown>) : null;

    if (!res.ok) {
      const message =
        payload && typeof payload['error'] === 'string'
          ? payload['error']
          : `Request failed (${res.status})`;
      return { ok: false, status: res.status, error: message };
    }

    if (!isJson || payload === null) {
      return {
        ok: false,
        status: res.status,
        error: 'Backend API endpoint is unreachable. Please verify server deployment.',
      };
    }

    return { ok: true, status: res.status, data: payload as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error occurred.',
    };
  }
}
