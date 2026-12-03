import {
  handleBreakingNewsGet,
  handleBreakingNewsPost,
} from "@/lib/api/handlers/breaking-news";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleBreakingNewsGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleBreakingNewsPost(request, await getNextCmsDeps());
}
