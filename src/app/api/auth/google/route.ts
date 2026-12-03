import { handleGoogleAuthStart } from "@/lib/auth/handlers";
import { resolveProductionAuthRepository } from "@/lib/auth/repository";

export async function GET(request: Request) {
  return handleGoogleAuthStart(request, {
    getRepo: resolveProductionAuthRepository,
  });
}
