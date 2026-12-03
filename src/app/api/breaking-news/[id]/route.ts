import {
  handleBreakingNewsDelete,
  handleBreakingNewsPatch,
} from "@/lib/api/handlers/breaking-news";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleBreakingNewsPatch(request, id, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleBreakingNewsDelete(request, id, await getNextCmsDeps());
}
