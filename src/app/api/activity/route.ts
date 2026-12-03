import { handleActivityGet } from "@/lib/api/handlers/settings-and-activity";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleActivityGet(request, await getNextCmsDeps());
}
