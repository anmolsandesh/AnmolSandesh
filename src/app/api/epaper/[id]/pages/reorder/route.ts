import { handleEpaperPagesReorder } from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperPagesReorder(request, id, await getNextCmsDeps());
}
