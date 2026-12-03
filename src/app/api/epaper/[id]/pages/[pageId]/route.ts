import { handleEpaperPageDelete } from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; pageId: string }> },
) {
  const { id, pageId } = await context.params;
  return handleEpaperPageDelete(request, id, pageId, await getNextCmsDeps());
}
