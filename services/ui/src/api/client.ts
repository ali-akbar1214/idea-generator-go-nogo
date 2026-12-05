import type { ZodType, ZodTypeDef } from "zod";
import { buildApiUrl } from "./config";
import {
  ApiError,
  ForbiddenError,
  NotFoundError,
  OfflineError,
  RateLimitError,
  SchemaMismatchError,
  ServerError,
  UnauthorizedError,
  ValidationError,
} from "./errors";

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function parseRetryAfter(headerValue: string | null): number {
  if (!headerValue) return 30;
  const trimmed = headerValue.trim();
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.max(1, Math.ceil(numeric));
  }
  const targetMs = Date.parse(trimmed);
  if (!Number.isNaN(targetMs)) {
    const diffSec = Math.ceil((targetMs - Date.now()) / 1000);
    return Math.max(1, diffSec);
  }
  return 30;
}

function extractFieldErrors(payload: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  if (!payload || typeof payload !== "object") return fields;

  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.detail)) {
    for (const item of obj.detail) {
      if (item && typeof item === "object") {
        const entry = item as Record<string, unknown>;
        const loc = Array.isArray(entry.loc) ? entry.loc : [];
        const fieldName = loc
          .filter((part) => part !== "body" && typeof part === "string")
          .join(".");
        const msg = typeof entry.msg === "string" ? entry.msg : "Invalid value";
        if (fieldName) {
          fields[fieldName] = msg;
        }
      }
    }
  } else if (obj.errors && typeof obj.errors === "object") {
    for (const [k, v] of Object.entries(
      obj.errors as Record<string, unknown>,
    )) {
      if (typeof v === "string") {
        fields[k] = v;
      }
    }
  }
  return fields;
}

function extractErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.detail === "string") return obj.detail;
  if (typeof obj.message === "string") return obj.message;
  if (typeof obj.error === "string") return obj.error;
  return undefined;
}

async function readResponseSafe(res: Response): Promise<unknown> {
  const contentType = res.headers.get("content-type") ?? "";
  const text = await res.text();
  if (!text) return null;
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  skipAuthRedirect?: boolean;
}

export async function apiFetch<T>(
  path: string,
  schema: ZodType<T, ZodTypeDef, unknown>,
  options: ApiRequestOptions = {},
): Promise<T> {
  const url = buildApiUrl(path);
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options.headers,
  };

  let bodyString: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyString = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      body: bodyString,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new OfflineError();
  }

  if (!response.ok) {
    const payload = await readResponseSafe(response);
    const detailMessage = extractErrorMessage(payload);

    if (response.status === 401) {
      if (!options.skipAuthRedirect && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new UnauthorizedError(detailMessage);
    }
    if (response.status === 403) {
      throw new ForbiddenError(detailMessage);
    }
    if (response.status === 404) {
      throw new NotFoundError(detailMessage);
    }
    if (response.status === 422) {
      throw new ValidationError(
        detailMessage,
        extractFieldErrors(payload),
      );
    }
    if (response.status === 429) {
      const retryAfter = parseRetryAfter(
        response.headers.get("Retry-After"),
      );
      throw new RateLimitError(retryAfter, detailMessage);
    }
    if (response.status >= 500) {
      throw new ServerError(response.status, detailMessage);
    }
    throw new ApiError(
      response.status,
      "HTTP_ERROR",
      detailMessage ?? `Request failed with status ${response.status}.`,
    );
  }

  const data = await readResponseSafe(response);
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new SchemaMismatchError();
  }
  return parsed.data;
}

export async function apiFetchText(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ contentType: string; body: string }> {
  const url = buildApiUrl(path);
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: options.headers,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new OfflineError();
  }

  if (!response.ok) {
    const payload = await readResponseSafe(response);
    const msg = extractErrorMessage(payload);
    if (response.status === 401) {
      if (!options.skipAuthRedirect && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new UnauthorizedError(msg);
    }
    if (response.status === 429) {
      throw new RateLimitError(
        parseRetryAfter(response.headers.get("Retry-After")),
        msg,
      );
    }
    if (response.status >= 500) {
      throw new ServerError(response.status, msg);
    }
    throw new ApiError(
      response.status,
      "HTTP_ERROR",
      msg ?? `Request failed with status ${response.status}.`,
    );
  }

  const body = await response.text();
  return {
    contentType: response.headers.get("content-type") ?? "text/plain",
    body,
  };
}
