import { handleLoginPost } from "@/lib/auth/handlers";
import { resolveProductionAuthRepository } from "@/lib/auth/repository";

export async function POST(request: Request) {
  return handleLoginPost(request, {
    getRepo: resolveProductionAuthRepository,
  });
}
