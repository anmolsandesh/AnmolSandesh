import {
  handleSubcategoriesGet,
  handleSubcategoriesPost,
} from "@/lib/api/handlers/categories";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleSubcategoriesGet(request, id, await getNextCmsDeps());
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleSubcategoriesPost(request, id, await getNextCmsDeps());
}
