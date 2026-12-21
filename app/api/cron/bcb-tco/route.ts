import { NextResponse } from "next/server";
import { BCB_TCO_URL, laPazDate, parseBcbTcoPage } from "@/lib/bcb-tco";
import { prisma } from "@/lib/db";
import { cronAuth } from "@/lib/fx-ingest";
import { utcDate } from "@/lib/fx-upsert";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  if (cronAuth(request.headers.get("authorization")) !== "ok") {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  const fecha = laPazDate();
  let html: string;
  try {
    const response = await fetch(BCB_TCO_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: { "User-Agent": "SouthWindPortal/1.0", Accept: "text/html" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    html = await response.text();
  } catch (error) {
    console.error("No se pudo leer el TCO del BCB.", error instanceof Error ? error.message : "error");
    return NextResponse.json({ error: "No se pudo leer el TCO del BCB." }, { status: 502 });
  }
  const parsed = parseBcbTcoPage(html, fecha);
  if (!parsed.ok) {
    console.error("TCO del BCB no utilizable.", parsed.error);
    return NextResponse.json({ error: parsed.error }, { status: 422 });
  }
  await prisma.fxRate.upsert({
    where: { fecha: utcDate(fecha) },
    create: {
      fecha: utcDate(fecha),
      tco: parsed.tco,
      binanceCompra: null,
      binanceVenta: null,
      okxCompra: null,
      okxVenta: null,
    },
    update: { tco: parsed.tco },
  });
  return NextResponse.json({ ok: true, fecha, tco: parsed.tco });
}
