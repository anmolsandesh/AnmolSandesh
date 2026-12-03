import { handleEpaperPdfAttach } from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperPdfAttach(request, id, await getNextCmsDeps());
}
