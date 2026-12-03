import "server-only";

import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import type { CmsApiDeps } from "./context";

export async function getNextCmsDeps(): Promise<CmsApiDeps> {
  const cookieStore = await cookies();
  return {
    explicitSessionToken: cookieStore.get(SESSION_COOKIE_NAME)?.value,
  };
}
