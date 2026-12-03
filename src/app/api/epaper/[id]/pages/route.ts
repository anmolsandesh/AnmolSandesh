import {
  handleEpaperPagesPatch,
  handleEpaperPagesPost,
} from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperPagesPost(request, id, await getNextCmsDeps());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperPagesPatch(request, id, await getNextCmsDeps());
}
