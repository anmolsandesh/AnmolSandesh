import {
  handleEpaperItemDelete,
  handleEpaperItemGet,
  handleEpaperItemPatch,
} from "@/lib/api/handlers/epaper";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperItemGet(request, id, await getNextCmsDeps());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperItemPatch(request, id, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleEpaperItemDelete(request, id, await getNextCmsDeps());
}
