import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fxIngestAuth } from "@/lib/fx-ingest";
import { fxIngestSchema, fxWritePlan, utcDate } from "@/lib/fx-upsert";

export async function POST(request: Request) {
  const auth = fxIngestAuth(request.headers.get("authorization"));
  if (auth === "unset") {
    return NextResponse.json({ error: "El ingreso de cotizaciones no está habilitado." }, { status: 503 });
  }
  if (auth === "rejected") {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const data = fxIngestSchema.parse(await request.json());
    const fecha = utcDate(data.fecha);
    const plan = fxWritePlan(null, data);
    const saved = await prisma.fxRate.upsert({
      where: { fecha },
      create: { fecha, ...plan.create },
      update: { ...plan.update, createdAt: new Date() },
    });
    return NextResponse.json({ ok: true, fecha: saved.fecha.toISOString().slice(0, 10) });
  } catch (error) {
    return apiError(error);
  }
}
