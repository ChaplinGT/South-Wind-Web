import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api";
import { prisma } from "@/lib/db";
import { fxIngestAuth } from "@/lib/fx-ingest";

const rate = z.union([z.number(), z.string()]).transform((value, ctx) => {
  const parsed = typeof value === "number" ? value : Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1000) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tipo de cambio no válido." });
    return z.NEVER;
  }
  return parsed.toFixed(4);
});

const bodySchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe ser AAAA-MM-DD."),
  tco: rate,
  binanceCompra: rate,
  binanceVenta: rate,
  okxCompra: rate,
  okxVenta: rate,
});

export async function POST(request: Request) {
  const auth = fxIngestAuth(request.headers.get("authorization"));
  if (auth === "unset") {
    return NextResponse.json({ error: "El ingreso de cotizaciones no está habilitado." }, { status: 503 });
  }
  if (auth === "rejected") {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const data = bodySchema.parse(await request.json());
    const [year, month, day] = data.fecha.split("-").map(Number);
    const fecha = new Date(Date.UTC(year, month - 1, day));
    const saved = await prisma.fxRate.upsert({
      where: { fecha },
      create: {
        fecha,
        tco: data.tco,
        binanceCompra: data.binanceCompra,
        binanceVenta: data.binanceVenta,
        okxCompra: data.okxCompra,
        okxVenta: data.okxVenta,
      },
      update: {
        tco: data.tco,
        binanceCompra: data.binanceCompra,
        binanceVenta: data.binanceVenta,
        okxCompra: data.okxCompra,
        okxVenta: data.okxVenta,
        createdAt: new Date(),
      },
    });
    return NextResponse.json({ ok: true, fecha: saved.fecha.toISOString().slice(0, 10) });
  } catch (error) {
    return apiError(error);
  }
}
