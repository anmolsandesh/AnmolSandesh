import { handleUserItemPatch } from "@/lib/api/handlers/users";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleUserItemPatch(request, id, await getNextCmsDeps());
}
