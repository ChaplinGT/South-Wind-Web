import { apiError, apiOk } from "@/lib/api";
import { markAllNoticesRead } from "@/lib/operations/service";
import { requireClient } from "@/lib/session";

export async function POST() {
  try {
    const session = await requireClient();
    await markAllNoticesRead(session.companyId);
    return apiOk({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
