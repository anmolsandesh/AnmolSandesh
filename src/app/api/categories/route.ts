import { handleCategoriesGet, handleCategoriesPost } from "@/lib/api/handlers/categories";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleCategoriesGet(request, await getNextCmsDeps());
}

export async function POST(request: Request) {
  return handleCategoriesPost(request, await getNextCmsDeps());
}
