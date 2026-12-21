import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { fetchLiveBinanceQuote, resolveBinanceLiveQuote } from "@/lib/binance-p2p";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 10;
/** São Paulo y Frankfurt: iad1 a veces recibe 451/403 de Binance P2P. */
export const preferredRegion = ["gru1", "fra1"];

export async function GET() {
  try {
    await requireAdmin();
    const latest = await prisma.fxRate.findFirst({
      orderBy: { fecha: "desc" },
      select: { binanceCompra: true, binanceVenta: true, createdAt: true },
    });
    const saved = {
      binanceCompra: latest?.binanceCompra === null || latest?.binanceCompra === undefined ? null : Number(latest.binanceCompra),
      binanceVenta: latest?.binanceVenta === null || latest?.binanceVenta === undefined ? null : Number(latest.binanceVenta),
      savedAt: latest?.createdAt.toISOString() ?? null,
    };
    const live = await fetchLiveBinanceQuote();
    const quote = resolveBinanceLiveQuote(live, saved);
    return NextResponse.json(quote, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
