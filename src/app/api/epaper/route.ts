import { handleEpaperGet, handleEpaperPost } from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleEpaperGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleEpaperPost(request, await getNextCmsDeps());
}
