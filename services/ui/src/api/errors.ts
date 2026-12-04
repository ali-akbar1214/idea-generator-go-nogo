export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message = "Authentication required. Please sign in again.") {
    super(401, "UNAUTHORIZED", message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends ApiError {
  constructor(message = "You do not have permission to access this resource.") {
    super(403, "FORBIDDEN", message);
    this.name = "ForbiddenError";
  }
}

export class NotFoundError extends ApiError {
  constructor(message = "The requested record was not found.") {
    super(404, "NOT_FOUND", message);
    this.name = "NotFoundError";
  }
}

export class ValidationError extends ApiError {
  readonly fieldErrors: Record<string, string>;

  constructor(
    message = "One or more fields failed validation.",
    fieldErrors: Record<string, string> = {},
  ) {
    super(422, "VALIDATION_ERROR", message);
    this.name = "ValidationError";
    this.fieldErrors = fieldErrors;
  }
}

export class RateLimitError extends ApiError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, message?: string) {
    super(
      429,
      "RATE_LIMITED",
      message ??
        `Rate limit reached. Try again in ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}.`,
    );
    this.name = "RateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ServerError extends ApiError {
  constructor(status: number, message = "The gateway returned a server error.") {
    super(status, "SERVER_ERROR", message);
    this.name = "ServerError";
  }
}

export class OfflineError extends ApiError {
  constructor(
    message = "Network unavailable. Check your connection and try again.",
  ) {
    super(0, "OFFLINE", message);
    this.name = "OfflineError";
  }
}

export class SchemaMismatchError extends ApiError {
  constructor(
    message = "The gateway returned a response that does not match the expected contract.",
  ) {
    super(502, "SCHEMA_MISMATCH", message);
    this.name = "SchemaMismatchError";
  }
}
