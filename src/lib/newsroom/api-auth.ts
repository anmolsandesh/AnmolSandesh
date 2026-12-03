import { assertCsrfOrigin, requireAuthenticatedCmsActor, type CmsApiDeps } from "@/lib/api/context";
import { ApiDomainError } from "@/lib/api/response";
import { hasPermission } from "@/lib/admin/permissions";
import type { ActorContext } from "@/lib/repositories/cms-backend";
import type { AdminPermission } from "@/types/admin";

export async function requireNewsroomActor(
  request: Request,
  permission: AdminPermission,
  mutate: boolean,
  deps: CmsApiDeps = {},
): Promise<ActorContext> {
  if (mutate) {
    assertCsrfOrigin(request);
  }
  const { actor } = await requireAuthenticatedCmsActor(request, deps);
  if (!hasPermission(actor.role, permission)) {
    throw new ApiDomainError(
      403,
      "FORBIDDEN",
      "आपको AI न्यूज़ रूम की इस क्रिया की अनुमति नहीं है।",
    );
  }
  return actor;
}

export async function parseJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiDomainError(400, "INVALID_JSON", "अमान्य JSON अनुरोध सामग्री।");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiDomainError(400, "VALIDATION_ERROR", "JSON ऑब्जेक्ट अपेक्षित है।");
  }
  return body as Record<string, unknown>;
}
