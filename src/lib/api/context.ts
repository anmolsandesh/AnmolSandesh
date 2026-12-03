import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { validateAuthMutationRequest } from "@/lib/auth/csrf";
import { extractClientIp } from "@/lib/auth/rate-limit";
import {
  resolveProductionAuthRepository,
  type AuthRepository,
} from "@/lib/auth/repository";
import { validateSessionToken } from "@/lib/auth/service";
import type { AuthenticatedUserDTO } from "@/lib/auth/types";
import type { CmsBackend, ActorContext } from "@/lib/repositories/cms-backend";
import {
  resolveCmsBackendForProtectedOps,
  resolveCmsBackendForPublicRead,
} from "@/lib/repositories/cms-resolver";
import {
  createLocalDiskStorageProvider,
  type MediaStorageProvider,
} from "@/lib/storage/provider";
import { ApiDomainError } from "./response";

export interface CmsApiDeps {
  getAuthRepo?: () => AuthRepository;
  getProtectedBackend?: () => CmsBackend;
  getPublicBackend?: () => CmsBackend;
  getStorageProvider?: () => MediaStorageProvider;
  explicitSessionToken?: string;
}

function readCookieFromHeader(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export function assertCsrfOrigin(request: Request, allowMultipart = false): void {
  const ct = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (allowMultipart && ct.includes("multipart/form-data")) {
    const originHeader = request.headers.get("origin")?.trim();
    const refererHeader = request.headers.get("referer")?.trim();
    if (!originHeader && !refererHeader) {
      throw new ApiDomainError(403, "CSRF_ORIGIN_MISMATCH", "अमान्य अनुरोध स्रोत।");
    }
    const reqOrigin = new URL(request.url).origin;
    const allowedOrigin = process.env.APP_ORIGIN?.trim()
      ? new URL(process.env.APP_ORIGIN.trim()).origin
      : reqOrigin;
    const candidate = originHeader
      ? new URL(originHeader).origin
      : new URL(refererHeader!).origin;
    if (candidate !== reqOrigin && candidate !== allowedOrigin) {
      throw new ApiDomainError(403, "CSRF_ORIGIN_MISMATCH", "अमान्य अनुरोध स्रोत।");
    }
    return;
  }

  const check = validateAuthMutationRequest(request);
  if (!check.ok) {
    throw new ApiDomainError(
      403,
      check.code ?? "CSRF_ORIGIN_MISMATCH",
      check.code === "INVALID_CONTENT_TYPE"
        ? "अनुरोध सामग्री प्रकार application/json होना आवश्यक है।"
        : "अमान्य अनुरोध स्रोत (CSRF सुरक्षा जांच विफल)।",
    );
  }
}

export async function requireAuthenticatedCmsActor(
  request: Request,
  deps: CmsApiDeps = {},
): Promise<{ user: AuthenticatedUserDTO; actor: ActorContext }> {
  const token =
    deps.explicitSessionToken ??
    readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);

  if (!token) {
    throw new ApiDomainError(401, "UNAUTHENTICATED", "प्रमाणीकरण आवश्यक है।");
  }

  const getRepo = deps.getAuthRepo ?? resolveProductionAuthRepository;
  const authRepo = getRepo();
  const validation = await validateSessionToken(authRepo, token);

  if (!validation.valid) {
    throw new ApiDomainError(
      401,
      "UNAUTHENTICATED",
      "सत्र अमान्य या समाप्त हो चुका है। कृपया पुनः लॉगिन करें।",
    );
  }

  return {
    user: validation.user,
    actor: {
      userId: validation.user.id,
      name: validation.user.name,
      role: validation.user.role,
      ipAddress: extractClientIp(request),
      userAgent: request.headers.get("user-agent"),
    },
  };
}

export function getProtectedBackend(deps: CmsApiDeps = {}): CmsBackend {
  return (deps.getProtectedBackend ?? resolveCmsBackendForProtectedOps)();
}

export function getPublicBackend(deps: CmsApiDeps = {}): CmsBackend {
  return (deps.getPublicBackend ?? resolveCmsBackendForPublicRead)();
}

export function getStorageProvider(deps: CmsApiDeps = {}): MediaStorageProvider {
  return (deps.getStorageProvider ?? (() => createLocalDiskStorageProvider()))();
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiDomainError(400, "INVALID_JSON", "अमान्य JSON अनुरोध।");
  }
}
