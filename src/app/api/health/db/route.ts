import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/db/health";

function isAuthorizedProductionHealthRequest(request: Request): boolean {
  const configuredToken = process.env.HEALTH_CHECK_TOKEN?.trim();
  if (!configuredToken) return false;

  const providedToken = request.headers.get("x-health-token")?.trim();
  if (!providedToken) return false;

  const expected = Buffer.from(configuredToken, "utf8");
  const actual = Buffer.from(providedToken, "utf8");
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function GET(request: Request): Promise<NextResponse> {
  if (
    process.env.NODE_ENV === "production" &&
    !isAuthorizedProductionHealthRequest(request)
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "FORBIDDEN",
          message: "Database diagnostics endpoint is restricted in production.",
        },
      },
      {
        status: 403,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }

  const health = await checkDatabaseHealth();
  const httpStatus = health.ok ? 200 : health.configured ? 503 : 200;

  return NextResponse.json(
    {
      ok: health.ok,
      data: health,
    },
    {
      status: httpStatus,
      headers: { "Cache-Control": "no-store, private" },
    },
  );
}
