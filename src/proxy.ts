import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { evaluateAdminRouteGate } from "@/lib/auth/route-guard";
import { isStagingNoindexEnabled } from "@/lib/seo";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const decision = evaluateAdminRouteGate(pathname, search, rawToken);
  const noindexStaging = isStagingNoindexEnabled();

  if (decision.action === "redirect_login") {
    const redirectUrl = new URL(decision.redirectTo, request.url);
    const redirectRes = NextResponse.redirect(redirectUrl);
    if (noindexStaging) {
      redirectRes.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    }
    return redirectRes;
  }

  const requestHeaders = new Headers(request.headers);
  if (decision.isAdminRoute) {
    requestHeaders.set("x-admin-pathname", pathname);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  if (decision.isAdminRoute || decision.isPrivatePortalRoute) {
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  } else if (noindexStaging) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
