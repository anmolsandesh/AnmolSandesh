import {
  handleNewsItemDelete,
  handleNewsItemGet,
  handleNewsItemPatch,
} from "@/lib/api/handlers/news";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleNewsItemGet(request, id, await getNextCmsDeps());
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleNewsItemPatch(request, id, await getNextCmsDeps());
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return handleNewsItemDelete(request, id, await getNextCmsDeps());
}
