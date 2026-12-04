import type { PredictionHistoryPage, PredictionResponse, TelcoCustomerInput } from './telcoTypes';

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');

function assertSafeBasicAuthTransport(apiBaseUrl: string): void {
  let url: URL;
  try {
    url = new URL(apiBaseUrl);
  } catch {
    throw new ApiClientError('Set VITE_API_BASE_URL to a valid backend URL.', 'invalid_api_url', 0);
  }
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHosts.has(url.hostname))) {
    throw new ApiClientError('Basic sign-in is allowed only over HTTPS or on this computer during development.', 'insecure_auth_transport', 0);
  }
}

/** Build a UTF-8 Basic header; callers keep it in memory only and clear it on sign-out. */
export function createBasicAuthorization(username: string, password: string, apiBaseUrl = API_BASE_URL): string {
  assertSafeBasicAuthTransport(apiBaseUrl);
  if (!username.trim() || !password) {
    throw new ApiClientError('Enter both a username and password.', 'missing_credentials', 0);
  }
  if (username.includes(':')) {
    throw new ApiClientError('Usernames cannot contain a colon with HTTP Basic authentication.', 'invalid_username', 0);
  }
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return `Basic ${btoa(binary)}`;
}

function errorFromResponse(status: number, body: unknown): ApiClientError {
  const data = body as { error?: { code?: string; message?: string }; detail?: string } | null;
  const backendCode = data?.error?.code;
  if (status === 401) return new ApiClientError('Sign-in is required or the credentials were not accepted. Sign in again.', 'authentication_required', status);
  if (backendCode === 'model_unavailable') return new ApiClientError('The churn model is unavailable. Ask the backend administrator to check the model artifact.', backendCode, status);
  if (backendCode === 'database_unavailable') return new ApiClientError('Prediction history is temporarily unavailable because the database could not be reached.', backendCode, status);
  if (backendCode === 'validation_error' || status === 400) return new ApiClientError('Check the highlighted form fields and try again.', 'validation_error', status);
  if (status >= 500) return new ApiClientError('The backend could not complete the request. Try again in a moment.', backendCode ?? 'backend_unavailable', status);
  return new ApiClientError(data?.error?.message ?? data?.detail ?? 'The request could not be completed.', backendCode ?? 'request_failed', status);
}

async function requestJson<T>(
  url: string,
  authorization: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: authorization,
        ...init.headers,
      },
    });
  } catch {
    throw new ApiClientError('Cannot reach the Django API. Check that it is running and try again.', 'network_error', 0);
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // A proxy/server may return an empty or non-JSON error body.
  }
  if (!response.ok) throw errorFromResponse(response.status, body);
  return body as T;
}

/** Verify Basic credentials against the authenticated history endpoint. */
export async function signIn(username: string, password: string, apiBaseUrl = API_BASE_URL): Promise<string> {
  const authorization = createBasicAuthorization(username, password, apiBaseUrl);
  await requestJson<PredictionHistoryPage>(`${apiBaseUrl}/api/predictions/?page_size=1`, authorization);
  return authorization;
}

export function predictCustomer(
  payload: TelcoCustomerInput,
  authorization: string,
  apiBaseUrl = API_BASE_URL,
): Promise<PredictionResponse> {
  return requestJson<PredictionResponse>(`${apiBaseUrl}/api/predict/`, authorization, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getPredictionHistory(
  page: number,
  authorization: string,
  apiBaseUrl = API_BASE_URL,
): Promise<PredictionHistoryPage> {
  const params = new URLSearchParams({ page: String(page), page_size: '20' });
  return requestJson<PredictionHistoryPage>(`${apiBaseUrl}/api/predictions/?${params}`, authorization);
}
