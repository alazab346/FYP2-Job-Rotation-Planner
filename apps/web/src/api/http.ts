// Fetch wrapper for the real API. Sends the httpOnly session cookie and turns
// the API's `{ error }` bodies into Error messages.
const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api";

export class ApiError extends Error {
  readonly status: number;
  /** For 429 answers: seconds the server says to wait (the sign-in cooldown). */
  readonly retryAfterSeconds?: number;
  constructor(status: number, message: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function apiRequest<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method ?? "GET",
      credentials: "include",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Is the API running?");
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const body = data as { error?: string; retryAfterSeconds?: number } | null;
    const message = body?.error ?? `Request failed (${response.status}).`;
    throw new ApiError(response.status, message, typeof body?.retryAfterSeconds === "number" ? body.retryAfterSeconds : undefined);
  }
  return data as T;
}
