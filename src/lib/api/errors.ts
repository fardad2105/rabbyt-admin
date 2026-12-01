/** Error raised for any failed backend call, with enough context to debug it. */
export class ApiError extends Error {
  readonly status: number;
  readonly path: string;
  readonly details?: unknown;

  constructor(message: string, opts: { status: number; path: string; details?: unknown }) {
    super(message);
    this.name = "ApiError";
    this.status = opts.status;
    this.path = opts.path;
    this.details = opts.details;
  }

  get isNotFound() {
    return this.status === 404;
  }
}
