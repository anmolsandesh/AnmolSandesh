import {
  handleSubcategoryDelete,
  handleSubcategoryPatch,
} from "@/lib/api/handlers/categories";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; subId: string }> },
) {
  const { id, subId } = await context.params;
  return handleSubcategoryPatch(request, id, subId, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; subId: string }> },
) {
  const { id, subId } = await context.params;
  return handleSubcategoryDelete(request, id, subId, await getNextCmsDeps());
}
