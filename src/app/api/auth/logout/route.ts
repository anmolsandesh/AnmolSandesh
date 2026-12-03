import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { handleLogoutPost } from "@/lib/auth/handlers";
import { resolveProductionAuthRepository } from "@/lib/auth/repository";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return handleLogoutPost(
    request,
    { getRepo: resolveProductionAuthRepository },
    token,
  );
}
