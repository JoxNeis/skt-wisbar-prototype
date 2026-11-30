// Every failure carries a dotted message code, the same way the backend does
// (e.g. "Incoming.DeliveryNote.AlreadyReceived"); MessageManager turns the code into Indonesian text.
export class AppError extends Error {
  readonly code: string;
  readonly data: unknown;
  /** HTTP status when the error came from the API; 0 for errors raised in the browser. */
  readonly httpStatus: number;

  constructor(code: string, data?: unknown, httpStatus = 0) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.data = data ?? null;
    this.httpStatus = httpStatus;
  }

  static of(e: unknown): AppError {
    if (e instanceof AppError) return e;
    return new AppError('Server.UnhandledError', { message: e instanceof Error ? e.message : String(e) });
  }
}
