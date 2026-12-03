import { handleNewsWorkflowAction } from "@/lib/api/handlers/news";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; action: string }> },
) {
  const { id, action } = await context.params;
  return handleNewsWorkflowAction(request, id, action, await getNextCmsDeps());
}
