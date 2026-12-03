import {
  handleSettingsGet,
  handleSettingsPatch,
} from "@/lib/api/handlers/settings-and-activity";
import { getNextCmsDeps } from "@/lib/api/next-deps";

export async function GET(request: Request) {
  return handleSettingsGet(request, await getNextCmsDeps());
}

export async function PATCH(request: Request) {
  return handleSettingsPatch(request, await getNextCmsDeps());
}
