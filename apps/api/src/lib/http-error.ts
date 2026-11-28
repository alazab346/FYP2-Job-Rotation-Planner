/** An error with an HTTP status; the error handler turns it into a JSON response. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** For 429 answers: whole seconds until the client may try again (sent as `retryAfterSeconds` and `Retry-After`). */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
