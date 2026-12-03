import {
  handleMediaItemDelete,
  handleMediaItemGet,
  handleMediaItemPatch,
} from "@/lib/api/handlers/media";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMediaItemGet(request, id, await getNextCmsDeps());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMediaItemPatch(request, id, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleMediaItemDelete(request, id, await getNextCmsDeps());
}
