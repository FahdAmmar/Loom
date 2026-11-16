/**
 * The one error shape every `src/api/` module throws, so UI code never has
 * to branch on what kind of failure it received. There is no HTTP client
 * here on purpose: the app makes no network calls. The day a real backend
 * exists, its client (and error mapping into `ApiError`) is added in this file.
 */
export class ApiError extends Error {
  status?: number;
  cause?: unknown;

  constructor(message: string, status?: number, cause?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.cause = cause;
  }
}
