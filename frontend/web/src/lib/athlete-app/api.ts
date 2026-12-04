import { API_BASE_URL } from './config';

export class ApiError extends Error {
  status: number;
  /** true when the server could not be reached at all (offline, DNS, timeout) */
  offline: boolean;
  constructor(message: string, status: number, offline = false) {
    super(message);
    this.status = status;
    this.offline = offline;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  /** Per attempt. Weak venue networks are slow, so the default is generous. */
  timeoutMs?: number;
  /**
   * Extra attempts after a network failure / timeout / gateway error, with a growing pause.
   * Default: 2 for GET (always safe to repeat), 0 otherwise — pass it only for requests that are
   * safe to send twice (login, push registration), never for changes like a reserve swap.
   */
  retries?: number;
};

const OFFLINE_MSG = 'No connection to the AURA server. Check your internet and try again.';
const BACKOFF_MS = [1200, 3000, 6000];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const knownOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function attempt<T>(path: string, method: string, body: unknown, token: string | null | undefined, timeoutMs: number): Promise<T> {
  // The phone already knows it has no network: fail at once, so the saved copy shows straight away
  if (knownOffline()) throw new ApiError(OFFLINE_MSG, 0, true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(OFFLINE_MSG, 0, true);
  } finally {
    clearTimeout(timer);
  }

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON response (or the connection dropped mid-body)
    if (res.ok) throw new ApiError(OFFLINE_MSG, 0, true);
  }
  if (!res.ok) {
    // The proxy answers 5xx with an HTML page when the API cannot be reached
    if (res.status >= 502 && res.status <= 504 && !data) throw new ApiError(OFFLINE_MSG, 0, true);
    throw new ApiError(data?.error || `Server error (${res.status}). Please try again.`, res.status);
  }
  return data as T;
}

export async function api<T>(path: string, { method = 'GET', body, token, timeoutMs = 20000, retries }: Options = {}): Promise<T> {
  const tries = 1 + Math.max(0, retries ?? (method === 'GET' ? 2 : 0));
  let last: unknown;
  for (let i = 0; i < tries; i += 1) {
    try {
      return await attempt<T>(path, method, body, token, timeoutMs);
    } catch (e) {
      last = e;
      // Only a lost / slow connection is worth repeating; a real answer from the server is final
      if (!(e instanceof ApiError && e.offline) || i === tries - 1 || knownOffline()) throw e;
      await sleep(BACKOFF_MS[Math.min(i, BACKOFF_MS.length - 1)]);
    }
  }
  throw last;
}
