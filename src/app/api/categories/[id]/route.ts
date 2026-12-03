import {
  handleCategoryItemDelete,
  handleCategoryItemGet,
  handleCategoryItemPatch,
} from "@/lib/api/handlers/categories";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleCategoryItemGet(request, id, await getNextCmsDeps());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleCategoryItemPatch(request, id, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleCategoryItemDelete(request, id, await getNextCmsDeps());
}
