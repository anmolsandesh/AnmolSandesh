import { handleNewsGet, handleNewsPost } from "@/lib/api/handlers/news";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleNewsGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleNewsPost(request, await getNextCmsDeps());
}
