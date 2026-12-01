const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getAuthToken(): string | null {
  return localStorage.getItem('khelpalat_token');
}

export function setAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem('khelpalat_token', token);
  } else {
    localStorage.removeItem('khelpalat_token');
  }
}

interface RequestOptions extends RequestInit {
  body?: BodyInit | null;
  json?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let body = options.body;
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.json);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body,
  });

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    const errMsg = data?.error?.message || data?.message || `Request failed (${res.status})`;
    const errCode = data?.error?.code || 'API_ERROR';
    throw new ApiError(errMsg, res.status, errCode, data?.error?.details);
  }

  return data as T;
}
