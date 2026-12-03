import { cookies } from "next/headers";
import { OAUTH_TX_COOKIE_NAME } from "@/lib/auth/constants";
import { handleGoogleAuthCallback } from "@/lib/auth/handlers";
import { resolveProductionAuthRepository } from "@/lib/auth/repository";

export async function GET(request: Request) {
  const cookieStore = await cookies();
  return handleGoogleAuthCallback(request, {
    getRepo: resolveProductionAuthRepository,
    explicitTxCookie: cookieStore.get(OAUTH_TX_COOKIE_NAME)?.value,
  });
}
