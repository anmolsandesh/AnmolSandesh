import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { AuthorizationError } from "@/lib/auth/rbac";
import { AuthConfigurationError } from "@/lib/auth/repository";

export const CMS_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
} as const;

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export class ApiDomainError extends Error {
  constructor(
    public readonly httpStatus: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 500 | 503,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ field: string; issue: string }>,
  ) {
    super(message);
    this.name = "ApiDomainError";
  }
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  totalItems: number,
): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  return {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

export function apiOk<T>(
  data: T,
  status: 200 | 201 = 200,
  headers: Record<string, string> = CMS_NO_STORE_HEADERS,
): NextResponse {
  return NextResponse.json(
    {
      ok: true,
      data,
      meta: {
        requestId: `req_${crypto.randomUUID().slice(0, 12)}`,
        timestamp: new Date().toISOString(),
      },
    },
    { status, headers },
  );
}

export function apiPaginated<T>(
  items: T[],
  pagination: PaginationMeta,
  headers: Record<string, string> = CMS_NO_STORE_HEADERS,
): NextResponse {
  return NextResponse.json(
    {
      ok: true,
      data: items,
      pagination,
      meta: {
        requestId: `req_${crypto.randomUUID().slice(0, 12)}`,
        timestamp: new Date().toISOString(),
      },
    },
    { status: 200, headers },
  );
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: Array<{ field: string; issue: string }>,
  headers: Record<string, string> = CMS_NO_STORE_HEADERS,
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
      meta: {
        requestId: `req_${crypto.randomUUID().slice(0, 12)}`,
        timestamp: new Date().toISOString(),
      },
    },
    { status, headers },
  );
}

/**
 * Translates domain, RBAC, DB configuration, and MySQL errors safely into HTTP responses
 * without ever exposing connection strings, table/column internals, or stack traces.
 */
export function handleApiFailure(error: unknown): NextResponse {
  if (error instanceof ApiDomainError) {
    return apiError(error.httpStatus, error.code, error.message, error.details);
  }
  if (error instanceof AuthorizationError) {
    return apiError(error.httpStatus, error.code, error.message);
  }
  if (error instanceof AuthConfigurationError) {
    return apiError(
      503,
      "SERVICE_UNAVAILABLE",
      "डेटाबेस या प्रमाणीकरण सेवा वर्तमान में कॉन्फ़िगर नहीं है।",
    );
  }

  const rawCause =
    typeof error === "object" && error !== null && "cause" in error
      ? (error as { cause?: unknown }).cause
      : undefined;
  const errObj =
    rawCause && typeof rawCause === "object"
      ? (rawCause as Record<string, unknown>)
      : typeof error === "object" && error !== null
        ? (error as Record<string, unknown>)
        : null;

  const mysqlCode =
    errObj && "code" in errObj && errObj.code ? String(errObj.code) : "";

  if (mysqlCode === "ER_DUP_ENTRY") {
    return apiError(
      409,
      "DUPLICATE_RESOURCE",
      "यह स्लग या रिकॉर्ड पहले से मौजूद है। कृपया अद्वितीय मान दर्ज करें।",
    );
  }
  if (
    mysqlCode === "ECONNREFUSED" ||
    mysqlCode === "ETIMEDOUT" ||
    mysqlCode === "ENOTFOUND" ||
    mysqlCode === "PROTOCOL_CONNECTION_LOST"
  ) {
    return apiError(
      503,
      "DATABASE_UNREACHABLE",
      "डेटाबेस सर्वर से संपर्क नहीं हो पा रहा है। कृपया कुछ समय बाद प्रयास करें।",
    );
  }

  console.error("[API_INTERNAL_ERROR]", {
    code: mysqlCode || undefined,
    errno: errObj?.errno,
    sqlState: errObj?.sqlState,
    sqlMessage:
      typeof errObj?.sqlMessage === "string"
        ? errObj.sqlMessage.slice(0, 240)
        : undefined,
    message:
      error instanceof Error ? error.message.slice(0, 160) : String(error).slice(0, 160),
  });

  return apiError(
    500,
    "INTERNAL_ERROR",
    "अनुरोध संसाधित करते समय एक आंतरिक त्रुटि हुई।",
  );
}

/**
 * Safely triggers Next.js cache tag revalidation when running inside Next.js runtime;
 * becomes a no-op inside standalone Node test runners.
 */
export async function safeRevalidateTags(tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  try {
    const cacheMod = await import("next/cache");
    if (typeof cacheMod.revalidateTag === "function") {
      for (const tag of tags) {
        cacheMod.revalidateTag(tag, "max");
      }
    }
  } catch {
    // Ignore outside Next.js AsyncLocalStorage request context (e.g. unit tests)
  }
}
