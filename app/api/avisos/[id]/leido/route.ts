import { apiError, apiOk } from "@/lib/api";
import { markNoticeRead } from "@/lib/operations/service";
import { requireClient } from "@/lib/session";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireClient();
    const { id } = await context.params;
    await markNoticeRead(id, session.companyId);
    return apiOk({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
