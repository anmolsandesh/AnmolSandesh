import { handleMediaGet, handleMediaPost } from "@/lib/api/handlers/media";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleMediaGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleMediaPost(request, await getNextCmsDeps());
}
