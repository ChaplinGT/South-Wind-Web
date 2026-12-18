import { apiError, apiOk } from "@/lib/api";
import { clientIp } from "@/lib/audit";
import { setOperationStage } from "@/lib/operations/service";
import { isOperationStage } from "@/lib/operations/stages";
import { AppError } from "@/lib/errors";
import { requireAdmin } from "@/lib/session";
import { z } from "zod";

const schema = z.object({
  stage: z.string(),
});

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAdmin();
    const { id } = await context.params;
    const data = schema.parse(await request.json());
    if (!isOperationStage(data.stage)) throw new AppError("Elija una etapa válida.", 422);
    await setOperationStage({ id, stage: data.stage, actorId: session.sub, ip: clientIp(request) });
    return apiOk({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
